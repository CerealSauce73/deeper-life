import { LUXURY, fullName, salesTerms, type LuxuryDef } from './luxury'
import { statusExtras } from './hooks'
import { inHouse, withJob } from './perks'
import { WORLD, worldRng, type Rng } from './rng'
import type { Business, GameState, LuxuryItem, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'

// The garage: every car has real specs, a condition and a build sheet. Bolt on real parts,
// swap in a crate engine, keep it serviced, fix what breaks, and buy tired project cars to
// restore. Do the work yourself once you have the tools and the skill, or pay a shop. Your
// own tuning shop does your cars at cost.

// ---------- Specs ----------

export type Drive = 'fwd' | 'rwd' | 'awd'
export type Aspiration = 'na' | 'turbo' | 'super' | 'hybrid' | 'ev' | 'diesel'
export type Body = 'car' | 'suv' | 'truck'

export interface CarSpec {
  hp: number
  lb: number
  drive: Drive
  asp: Aspiration
  body: Body
  /** Model year, when the name gives one (classics). */
  year?: number
  /** Gains value over time: originality matters. */
  collector: boolean
  /** Base handling, 0-100. */
  handling: number
}

const TRUCK = /F-150|F-250|Silverado|Sierra|Tundra|Tacoma|\bRam\b|1500|Raptor|Cybertruck|Hummer|pickup|Gladiator|Ranger|Frontier|Ridgeline|R1T|Lightning|Power Wagon|TRX|Syclone|Typhoon|Lil' Red|Bronco \(|C10|Pickup/i
const SUV =
  /Escalade|Range Rover|Defender|Cullinan|G 63|G63|G-Class|G 550|Urus|Purosangue|Bentayga|DBX|Cayenne|Macan|X5|X7|XM|Wrangler|Bronco|4Runner|Sequoia|Land Cruiser|FJ|\bLX\b|GX|Grand Cherokee|Wagoneer|R1S|RAV4|CR-V|CX-|Pilot|Odyssey|EV9|Model Y|Model X|Outback|Forester|Tahoe|Suburban|Yukon|Navigator|Expedition|Q7|Q8|GLS|GLE|Telluride|Palisade|Highlander|Explorer|Durango|Trackhawk|Levante|Grecale|Lyriq|Escalade IQ|Ioniq 9|Kona|Tucson|Santa Fe|Sportage|Sorento|Rogue|Pathfinder|Armada|Atlas|Tiguan|ID\. Buzz|\bSUV\b/i
const FWD = /front-wheel|FWD|\bCivic\b|GTI|Elantra|Accord|Altima|Prius|Odyssey|Integra|Type R|Corolla(?! GR)|Camry|Sentra|Jetta|Mini|Veloster|Fiesta ST|Focus/i
const AWD = /AWD|4WD|4x4|all-wheel|four-wheel drive|quattro|xDrive|4MATIC|dual[- ]motor|tri[- ]motor|quad[- ]motor|crab walk|Plaid|Nevera|Rimac|GT-R|Skyline|WRX|\bEvo\b|Golf R|Audi RS|\bR8\b|Huracan|Huracán|Aventador|Revuelto|Urus|Purosangue|SF90|Chiron|Veyron|Tourbillon|Taycan|\bTurbo S\b|\b959\b|918 Spyder|Cybertruck|Rivian|R1S|R1T|Hummer/i

/** Modern cars everyone knows are turbocharged, even when the spec line doesn't say. */
const KNOWN_TURBO = /BMW (M2|M3|M4|M5|X5 M|X6 M|M8)|Audi RS|Mercedes-AMG|Porsche 911 Turbo|GT-R|Supra|WRX|Golf R|GTI|Type R|Ferrari (F8|296|SF90|Roma|488|Purosangue)|McLaren (?!F1)|Koenigsegg|Bugatti (Chiron|Veyron)|Ford GT \(20|Raptor|EcoBoost|Maserati MC20|Bentley|Rolls-Royce (Ghost|Cullinan|Phantom)|Cadillac CT5-V(?! Blackwing)|Lamborghini Urus|Aston Martin (DB12|DBX|Vantage)/

/** Model year from names like "Viper GTS (1996)" or "1970 Hemi Cuda". */
export function modelYear(name: string): number | undefined {
  const m = name.match(/\((\d{4})\)/) ?? name.match(/^(\d{4})\b/)
  return m ? Number(m[1]) : undefined
}

/** The car you drive every day: your cheapest (same rule as driving.ts, kept here to avoid an import loop). */
const dailyCar = (s: GameState) => s.lifestyle.items.filter((i) => i.category === 'car').sort((a, b) => a.value - b.value)[0]
const certified = (s: GameState) => s.licenses?.held.auto_mechanic !== undefined

const specCache = new Map<string, CarSpec>()

/** Real-ish specs read from the catalog line: power from the spec text, weight and drive from the type of car. */
export function specOf(kind: string): CarSpec | null {
  const hit = specCache.get(kind)
  if (hit) return hit
  const d: LuxuryDef | undefined = LUXURY[kind]
  if (!d || d.category !== 'car') return null
  const text = `${d.make} ${d.name} ${d.specs}`
  const hpMatch = d.specs.replace(/,/g, '').match(/(\d{2,4})\s*hp/i)
  const ev = /electric|dual[- ]motor|tri[- ]motor|quad[- ]motor|kWh|\bmi range\b|\bEV\b|Plaid|Nevera/i.test(text) && !/hybrid/i.test(d.specs)
  const hp = hpMatch ? Number(hpMatch[1]) : Math.round(Math.min(800, (140 + (d.price / 1000) * 1.6) * (ev ? 1.6 : 1)))
  const asp: Aspiration = ev
    ? 'ev'
    : /diesel|Cummins|Duramax|Power Stroke|TDI/i.test(text)
      ? 'diesel'
      : /hybrid/i.test(d.specs)
        ? 'hybrid'
        : /supercharg|Hellcat|Demon|Trackhawk/i.test(text)
          ? 'super'
          : /turbo/i.test(d.specs) || KNOWN_TURBO.test(`${d.make} ${d.name}`)
            ? 'turbo'
            : 'na'
  const body: Body = TRUCK.test(text) ? 'truck' : SUV.test(`${d.name}`) ? 'suv' : 'car'
  const year = modelYear(d.name)
  const old = year !== undefined && year < 1990
  let lb = body === 'truck' ? 5_300 : body === 'suv' ? (d.price < 50_000 ? 3_800 : 5_200) : d.fast ? (d.price > 1_000_000 ? 3_200 : 3_500) : 3_400
  if (year !== undefined && year < 2000) lb -= 300
  if (/Miata|MX-5|GR86|BRZ|Elise|Exige|Caterham|Ariel|Lotus 7|S2000|Alpine|Boxster|Cayman|Emira/i.test(text)) lb = Math.min(lb, 2_800)
  if (ev) lb += 700
  if (asp === 'hybrid') lb += 300
  const drive: Drive = AWD.test(text) || (ev && hp >= 400) || (body !== 'car' && !/rear-wheel/i.test(text)) ? 'awd' : FWD.test(text) ? 'fwd' : 'rwd'
  const collector = d.drift > 0 || !!salesTerms(kind).classic
  const handling = clamp(
    28 +
      (d.fast ? 18 : 0) +
      Math.max(0, Math.min(26, Math.log10(Math.max(1, d.price / 30_000)) * 16)) +
      (/track|GT3|GT4|RS\b|CSL|NISMO|Cup|ACR|Track|Type R|Spec|Pista|Performante|Speciale|STO|SVJ/i.test(text) ? 8 : 0) -
      (body === 'truck' ? 14 : body === 'suv' ? 8 : 0) -
      (old ? 10 : 0),
  )
  const spec: CarSpec = { hp, lb, drive, asp, body, year, collector, handling }
  specCache.set(kind, spec)
  return spec
}

// ---------- Parts ----------

export type Slot = 'power' | 'spray' | 'internals' | 'fuel' | 'ecu' | 'intake' | 'exhaust' | 'suspension' | 'brakes' | 'wheels' | 'aero' | 'weight' | 'drivetrain' | 'paint' | 'interior'

export const SLOTS: Record<Slot, string> = {
  power: 'Engine tune and power',
  spray: 'Nitrous',
  internals: 'Engine internals',
  fuel: 'Fuel system',
  ecu: 'Engine computer',
  intake: 'Intake',
  exhaust: 'Exhaust',
  suspension: 'Suspension',
  brakes: 'Brakes',
  wheels: 'Wheels and tires',
  aero: 'Aero and body',
  weight: 'Weight reduction',
  drivetrain: 'Drivetrain',
  paint: 'Paint, wrap and film',
  interior: 'Interior and audio',
}

export interface Part {
  slot: Slot
  name: string
  /** Parts price for an everyday car. Pricier cars cost more to modify. */
  cost: number
  /** Shop hours to fit it. */
  hours: number
  /** Skill needed to do it yourself without trouble. */
  skill: number
  /** Power gain as a share, by what the engine breathes through. */
  power?: Partial<Record<Aspiration, number>>
  /** Weight saved (negative) or added. */
  lb?: number
  handling?: number
  /** Knocks time off 0-60 where traction is the limit. */
  launch?: number
  /** Extra condition lost a year: stressed parts wear faster. */
  wear?: number
  looks?: number
  joy?: number
  status?: number
  /** Share of the cost it adds to resale. */
  keep: number
  /** Share of value lost while fitted (more on a collector car). */
  hit?: number
  /** Trucks and SUVs only. */
  offroad?: boolean
  loud?: boolean
  /** Track part: counts double for racing. */
  track?: boolean
  /** Slows yearly paint and wear damage. */
  protect?: boolean
  /** Power the engine's internals can take before they fail. */
  holds?: number
  /** Power the fuel system can feed. */
  feeds?: number
  /** Power the transmission, axles and diff can take. */
  carries?: number
  /** Needs a standalone engine computer to run. */
  needsEcu?: boolean
  /** Standalone engine computer. */
  standalone?: boolean
  /** Yearly rebuilds and refreshes it needs, at its parts price for an everyday car. */
  refresh?: number
  /** Not legal on the street: race fuel, slicks. */
  raceOnly?: boolean
  blurb: string
}

const P = (slot: Slot, name: string, cost: number, hours: number, skill: number, keep: number, blurb: string, o: Partial<Part> = {}): Part => ({ slot, name, cost, hours, skill, keep, blurb, ...o })

export const PARTS: Record<string, Part> = {
  // Power
  stage1: P('power', 'Stage 1 ECU tune (Cobb Accessport)', 750, 1, 5, 0.15, 'A plug-in handheld that reflashes the engine computer. The easiest power there is.', { power: { turbo: 0.14, super: 0.08, na: 0.04, hybrid: 0.06, diesel: 0.2 }, wear: 0.5, joy: 2 }),
  stage2: P('power', 'Stage 2: tune, downpipe and intercooler (Mishimoto)', 3_900, 8, 35, 0.15, 'Lets a turbo engine breathe. Check-engine lights are part of the charm.', { power: { turbo: 0.27, diesel: 0.3 }, wear: 2, joy: 3 }),
  big_turbo: P('power', 'Big turbo kit (Garrett G-Series)', 14_500, 30, 60, 0.2, 'A bigger turbo, injectors, fuel pump and a pro tune on the dyno.', { power: { turbo: 0.6 }, wear: 5, joy: 5, status: 1 }),
  pulley: P('power', 'Pulley, tune and heat exchanger', 3_200, 8, 35, 0.15, 'More boost from a factory supercharger.', { power: { super: 0.18 }, wear: 2, joy: 3 }),
  supercharger: P('power', 'Supercharger kit (Whipple)', 9_800, 25, 55, 0.3, 'A bolt-on blower for an engine that never had one. Instant torque, glorious whine.', { power: { na: 0.45 }, wear: 3, joy: 5, status: 1 }),
  turbo_kit: P('power', 'Twin-turbo kit (Hellion)', 11_500, 35, 65, 0.25, 'Two turbos on a naturally aspirated engine. Huge top end.', { power: { na: 0.6 }, wear: 5, joy: 5, status: 1 }),
  nitrous: P('spray', 'Nitrous kit (Nitrous Express)', 1_300, 6, 30, 0.05, 'A 100-shot of nitrous on a button. Do not hold it too long.', { power: { na: 0.18, turbo: 0.12, super: 0.12 }, wear: 4, joy: 4, hit: 0.03 }),
  race_turbo: P('power', 'Big single turbo at 45 psi (Precision 8880)', 28_000, 60, 80, 0.15, 'A 88mm turbo the size of a dinner plate, custom manifold, wastegates and intercooler. Needs a standalone ECU.', {
    power: { turbo: 1.6, na: 2.0, diesel: 0.8 },
    wear: 6,
    joy: 6,
    status: 2,
    needsEcu: true,
    refresh: 3_000,
  }),
  twin_race: P('power', 'Twin 98mm race turbos at 60 psi (Precision Pro Mod)', 58_000, 90, 92, 0.1, 'Two huge turbos fed by a custom hot-side. The setup behind 3,000 hp radial cars. Needs a standalone ECU.', {
    power: { turbo: 3.2, na: 3.8 },
    wear: 10,
    joy: 8,
    status: 3,
    needsEcu: true,
    refresh: 9_000,
  }),
  race_blower: P('power', 'ProCharger F-3X-143 race supercharger', 19_000, 40, 75, 0.15, 'A gear-driven blower built for Pro Mod. Huge boost, no turbo lag. Needs a standalone ECU.', {
    power: { na: 1.8, super: 1.4 },
    wear: 7,
    joy: 6,
    status: 2,
    needsEcu: true,
    refresh: 2_500,
  }),
  ev_unlock: P('power', 'Acceleration Boost (software unlock)', 2_000, 0, 0, 0.1, 'The factory sells you more power over the air.', { power: { ev: 0.1 }, launch: 0.2, joy: 2 }),
  diesel_tune: P('power', 'Diesel tune, injectors and turbo (Banks)', 6_500, 14, 40, 0.15, 'Big torque for towing, and the occasional cloud of smoke.', { power: { diesel: 0.4 }, wear: 3, joy: 3 }),
  pro_nitrous: P('spray', 'Three-stage plate nitrous (Nitrous Outlet)', 9_500, 20, 70, 0.05, 'Three stages of nitrous that come in as the car gets traction. 500 extra horsepower on a button.', {
    power: { na: 0.55, turbo: 0.35, super: 0.35 },
    wear: 6,
    joy: 6,
    hit: 0.03,
    refresh: 2_000,
  }),
  // Internals
  forged: P('internals', 'Forged pistons and rods (Manley, Carrillo), ARP studs', 9_500, 60, 75, 0.3, 'Forged parts replace the cast ones. Holds about 1,300 hp.', { holds: 1_300, wear: -1 }),
  billet: P('internals', 'Billet block and crank (Bullet Race Engineering)', 48_000, 90, 88, 0.3, 'A block carved from solid aluminum, billet crank and head. Holds about 2,600 hp.', { holds: 2_600, wear: -2, refresh: 8_000, status: 1 }),
  full_race: P('internals', 'Full Pro Mod race engine build (Steve Morris Engines)', 135_000, 120, 95, 0.3, 'A race shop builds the whole engine to order. Holds 4,000 hp and needs a freshen-up every season.', {
    holds: 4_000,
    wear: -3,
    refresh: 25_000,
    status: 2,
  }),
  // Fuel
  e85: P('fuel', 'E85 flex-fuel kit, 1,300cc injectors and twin pumps (Fuelab)', 4_200, 12, 45, 0.2, 'Corn ethanol cools the engine and lets it run more boost. Feeds about 1,500 hp.', { feeds: 1_500, power: { turbo: 0.08, super: 0.06, na: 0.03 } }),
  methanol: P('fuel', 'Methanol system and mechanical pump (Waterman, Weldon)', 11_000, 24, 70, 0.1, 'Race methanol and a belt-driven pump. Feeds 4,000 hp, but it is not street legal and eats fuel.', {
    feeds: 4_000,
    power: { turbo: 0.1, super: 0.08, na: 0.05 },
    raceOnly: true,
    refresh: 4_000,
  }),
  // Engine computer
  haltech: P('ecu', 'Standalone ECU and pro dyno tune (Haltech Elite 2500)', 6_500, 16, 70, 0.2, 'Takes over from the factory computer: boost by gear, launch control, traction control.', { standalone: true, launch: 0.15 }),
  motec: P('ecu', 'MoTeC M150 with data logging and pro tune', 16_000, 20, 80, 0.2, 'What the pros run: every cylinder tuned on its own, and a data logger to find more.', { standalone: true, launch: 0.25, wear: -1, status: 1 }),
  // Intake
  cai: P('intake', 'Cold air intake (K&N)', 450, 2, 10, 0.15, 'A few horsepower and a lot more induction noise.', { power: { na: 0.02, turbo: 0.02, super: 0.02, hybrid: 0.01, diesel: 0.02 }, joy: 1 }),
  carbon_intake: P('intake', 'Carbon fiber intake (Eventuri)', 2_900, 3, 15, 0.3, 'Gorgeous under the hood, and it breathes better too.', { power: { na: 0.03, turbo: 0.03, super: 0.03, hybrid: 0.02 }, joy: 2, status: 1 }),
  // Exhaust
  catback: P('exhaust', 'Cat-back exhaust (Borla)', 1_900, 3, 15, 0.2, 'Deeper sound, legal everywhere.', { power: { na: 0.03, turbo: 0.02, super: 0.02, hybrid: 0.02, diesel: 0.02 }, joy: 3 }),
  titanium: P('exhaust', 'Titanium exhaust (Akrapovič)', 7_800, 4, 20, 0.35, 'Hand-built titanium. Lighter, louder, and it sounds like a race car.', { power: { na: 0.05, turbo: 0.04, super: 0.04, hybrid: 0.03 }, lb: -22, joy: 4, status: 1 }),
  straight: P('exhaust', 'Straight pipes, no cats', 650, 3, 15, 0, 'Removes the catalytic converters. Not legal for the street, and your neighbors will hate you.', { power: { na: 0.06, turbo: 0.05, super: 0.05 }, joy: 4, hit: 0.05, loud: true }),
  // Suspension
  springs: P('suspension', 'Lowering springs (Eibach Pro-Kit)', 450, 4, 20, 0.1, 'An inch lower. Sharper turn-in and a better stance.', { handling: 4, looks: 1 }),
  coilovers: P('suspension', 'Coilovers (KW Variant 3)', 3_400, 6, 30, 0.25, 'Adjustable height, rebound and compression. The street favorite.', { handling: 10, looks: 1 }),
  ohlins: P('suspension', 'Track coilovers (Öhlins TTX)', 9_800, 8, 40, 0.3, 'The dampers race teams use. Stiff on the street, magic on the track.', { handling: 15, track: true }),
  air: P('suspension', 'Air suspension (Air Lift Performance)', 4_600, 10, 35, 0.15, 'Slammed on the ground at shows, raised for speed bumps.', { handling: 2, looks: 3, joy: 3 }),
  lift: P('suspension', 'Lift kit and 35-inch tires (Fox, BFGoodrich KO2)', 8_500, 12, 30, 0.35, 'Three inches up and big tires. Goes anywhere, slower everywhere.', { handling: -3, looks: 2, joy: 4, offroad: true, lb: 180 }),
  // Brakes
  pads: P('brakes', 'Performance pads and fluid (Hawk, Motul)', 380, 2, 10, 0.05, 'No more fade after two hot laps.', { handling: 2 }),
  bbk: P('brakes', 'Big brake kit (StopTech)', 3_600, 5, 25, 0.25, 'Bigger rotors and calipers. Stops shorter, again and again.', { handling: 5 }),
  brembo: P('brakes', 'Brembo GT 6-piston kit', 7_900, 6, 30, 0.3, 'Red calipers behind the spokes, and race-grade stopping.', { handling: 7, looks: 1 }),
  ccb: P('brakes', 'Carbon-ceramic brakes', 16_500, 6, 35, 0.4, 'Lighter, never fade, last for years. Replacements cost a fortune.', { handling: 9, lb: -40, status: 1 }),
  // Wheels and tires
  ps4s: P('wheels', 'Michelin Pilot Sport 4S tires', 1_700, 1, 5, 0.1, 'The best street tire there is.', { handling: 4, launch: 0.1 }),
  cup2: P('wheels', 'Michelin Pilot Sport Cup 2 R track tires', 2_600, 1, 5, 0.05, 'Barely legal race rubber. Useless in the rain, unreal on a dry track.', { handling: 9, launch: 0.2, wear: 1, track: true }),
  drag_radials: P('wheels', 'Drag radials (Mickey Thompson ET Street)', 1_500, 1, 5, 0.05, 'Soft sidewalls that hook hard off the line.', { handling: -2, launch: 0.45 }),
  slicks: P('wheels', 'Drag slicks, beadlocks and wheelie bars (Hoosier, Weld)', 7_500, 8, 40, 0.1, 'Big rear slicks on beadlock wheels, skinnies up front. Hooks 3,000 hp, useless in a corner.', {
    handling: -10,
    launch: 1.1,
    raceOnly: true,
  }),
  bbs: P('wheels', 'Forged wheels (BBS FI-R)', 6_800, 1, 5, 0.5, 'Forged aluminum, light and strong.', { handling: 3, lb: -32, looks: 2 }),
  hre: P('wheels', 'HRE forged monoblock wheels', 13_500, 1, 5, 0.5, 'Custom-made in California, finished in your color.', { handling: 3, lb: -36, looks: 3, status: 1 }),
  // Aero and body
  lip: P('aero', 'Front lip and side skirts (Maxton)', 1_300, 4, 15, 0.1, 'Sits lower and looks meaner.', { looks: 1 }),
  wing: P('aero', 'GT wing and splitter (APR Performance)', 3_300, 8, 25, 0.15, 'Real downforce. It does work, at 100 mph.', { handling: 5, looks: 1, track: true }),
  widebody: P('aero', 'Widebody kit (Liberty Walk)', 22_000, 60, 70, 0.1, 'Cut fenders, riveted flares. A show stopper, but it cuts up the car.', { handling: 3, looks: 4, status: 2, joy: 4, hit: 0.12 }),
  // Weight
  seats: P('weight', 'Bucket seats (Recaro Podium)', 4_300, 3, 15, 0.3, 'Carbon shells that hold you in place.', { lb: -45, handling: 1 }),
  carbon: P('weight', 'Carbon hood, trunk and roof (Seibon)', 5_600, 8, 30, 0.2, 'Shaves weight from up high.', { lb: -60, handling: 2, looks: 1 }),
  strip: P('weight', 'Gutted interior and roll cage (Autopower)', 8_200, 40, 45, 0.05, 'No carpet, no radio, a cage. A track car now.', { lb: -220, handling: 3, track: true, joy: -1, hit: 0.08 }),
  // Drivetrain
  lsd: P('drivetrain', 'Limited-slip differential (Quaife)', 1_950, 8, 45, 0.2, 'Puts the power down out of corners.', { handling: 4, launch: 0.1 }),
  clutch: P('drivetrain', 'Twin-disc clutch and flywheel (South Bend)', 2_400, 10, 50, 0.15, 'Holds the extra torque, so tuned engines break less.', { wear: -2, launch: 0.05, carries: 1_300 }),
  race_trans: P('drivetrain', 'Race transmission, 9-inch rear and Strange axles (TH400, Strange)', 21_000, 40, 75, 0.15, 'A Turbo 400 race automatic with a transbrake, a Ford 9-inch rear and 40-spline axles. Holds 3,500 hp.', {
    carries: 3_500,
    launch: 0.3,
    wear: -1,
  }),
  sequential: P('drivetrain', 'Sequential gearbox (Holinger)', 48_000, 40, 85, 0.25, 'Flat-shift a dog-ring box in milliseconds. Holds 2,000 hp.', { carries: 2_000, launch: 0.2, joy: 4, status: 1, refresh: 3_000 }),
  manual: P('drivetrain', 'Manual transmission swap', 14_000, 50, 70, 0.6, 'Three pedals in a car that never had them. Enthusiasts pay up for it.', { joy: 5, status: 1 }),
  // Paint
  tint: P('paint', 'Ceramic window tint (XPEL Prime XR)', 800, 3, 20, 0.05, 'Cooler cabin, more privacy.', { joy: 1 }),
  wrap: P('paint', 'Color-change wrap (3M 2080)', 5_600, 30, 50, 0.1, 'A new color that peels off when you sell.', { looks: 2, joy: 2 }),
  ppf: P('paint', 'Full paint protection film (XPEL Ultimate Plus)', 7_200, 35, 55, 0.6, 'Invisible armor for the paint. Collectors love it.', { protect: true }),
  paint: P('paint', 'Custom respray (House of Kolor candy)', 18_000, 120, 80, 0.15, 'A deep candy color, bare metal up. Loses originality on a collector car.', { looks: 3, status: 1, joy: 3, hit: 0.04 }),
  // Interior
  audio: P('interior', 'Sound system (Focal, JL Audio subs)', 4_600, 10, 30, 0.1, 'Concert hall on wheels.', { joy: 3, lb: 40 }),
  retrim: P('interior', 'Leather and Alcantara retrim', 8_800, 40, 70, 0.3, 'Hand-stitched in your colors.', { joy: 2, status: 1 }),
  starlight: P('interior', 'Starlight headliner', 3_600, 12, 45, 0.15, 'A thousand fiber-optic stars over your head.', { joy: 2, status: 1 }),
}

/** Parts that work on this car: by engine type, body and age. */
export function partFits(kind: string, partId: string): boolean {
  const sp = specOf(kind)
  const p = PARTS[partId]
  if (!sp || !p) return false
  if (p.power && !Object.prototype.hasOwnProperty.call(p.power, sp.asp)) return false
  if (sp.asp === 'ev' && (p.slot === 'exhaust' || p.slot === 'intake' || partId === 'clutch' || partId === 'manual')) return false
  if (p.offroad && sp.body === 'car') return false
  if (sp.asp === 'ev' && (p.slot === 'internals' || p.slot === 'fuel' || p.slot === 'ecu' || p.slot === 'spray')) return false
  if (partId === 'manual' && sp.year !== undefined && sp.year < 1985) return false
  return true
}

/** Fitted parts and engines cost more on pricier cars: bigger brakes, rarer sizes, pricier labor. */
export function classMult(kind: string): number {
  const p = LUXURY[kind]?.price ?? 50_000
  return p < 60_000 ? 1 : p < 150_000 ? 1.4 : p < 400_000 ? 2.2 : p < 1_500_000 ? 3.5 : 5
}

// ---------- Engines ----------

export type EngineSize = 'small' | 'mid' | 'big'

export interface Engine {
  name: string
  hp: number
  asp: Aspiration
  /** Weight compared with a typical engine. */
  lb: number
  /** Crate or used engine price, before the swap kit. */
  cost: number
  /** Mounts, wiring, cooling, fuel system and a tune. */
  kit: number
  hours: number
  size: EngineSize
  /** Holds extra boost without breaking. */
  stout?: boolean
  wear?: number
  /** A built race engine: the power its internals take. Needs race fuel and a race transmission to use it. */
  holds?: number
  /** Yearly freshen-ups. */
  refresh?: number
  blurb: string
}

const E = (name: string, hp: number, asp: Aspiration, lb: number, cost: number, kit: number, hours: number, size: EngineSize, blurb: string, o: Partial<Engine> = {}): Engine => ({
  name,
  hp,
  asp,
  lb,
  cost,
  kit,
  hours,
  size,
  blurb,
  ...o,
})

/** Real crate and swap engines at roughly 2025 prices. */
export const ENGINES: Record<string, Engine> = {
  k24: E('Honda K24 (K24A2)', 205, 'na', -60, 3_500, 4_500, 40, 'small', 'The cheap, unkillable Honda four. Revs to 7,800 and fits almost anything.'),
  k20c1: E('Honda K20C1 turbo (Civic Type R)', 315, 'turbo', -40, 9_500, 6_500, 45, 'small', 'The Type R engine. Tunes to 400 hp on a stock block.'),
  ej257: E('Subaru EJ257 turbo boxer', 300, 'turbo', -30, 8_500, 6_000, 45, 'small', 'Rally-bred flat four with the famous burble.', { wear: 2 }),
  rotary: E('Mazda 13B-REW twin-turbo rotary', 280, 'turbo', -90, 12_000, 7_000, 50, 'small', 'Tiny, light and screams to 8,000 rpm. Apex seals not included.', { wear: 4 }),
  twojz: E('Toyota 2JZ-GTE twin-turbo six', 320, 'turbo', 40, 19_000, 8_000, 55, 'mid', 'The legend from the Mk4 Supra. Stock internals hold 700 hp.', { stout: true }),
  rb26: E('Nissan RB26DETT twin-turbo six', 300, 'turbo', 50, 24_000, 9_000, 60, 'mid', 'Godzilla’s heart from the Skyline GT-R.', { stout: true }),
  ls3: E('Chevrolet LS3 6.2L crate', 430, 'na', 30, 9_800, 7_500, 45, 'mid', 'The world’s favorite swap. Cheap power that fits anywhere.'),
  lt1: E('Chevrolet LT1 6.2L crate', 460, 'na', 35, 11_500, 8_500, 50, 'mid', 'The modern small block from the C7 Corvette.'),
  ls7: E('Chevrolet LS7 7.0L crate', 505, 'na', 30, 18_000, 8_500, 50, 'mid', 'Hand-built Z06 engine with titanium rods.'),
  lt4: E('Chevrolet LT4 6.2L supercharged crate', 650, 'super', 80, 19_500, 10_000, 60, 'mid', 'The ZL1 and Z06 engine. Supercar power in a box.', { stout: true }),
  coyote: E('Ford Coyote 5.0 Gen 3 crate', 460, 'na', 40, 10_800, 8_000, 50, 'mid', 'Ford Performance’s Mustang V8. Loves to rev.'),
  godzilla: E('Ford 7.3L Godzilla V8', 430, 'na', 150, 9_200, 9_000, 55, 'big', 'A huge, simple pushrod V8 from the Super Duty trucks.', { stout: true }),
  hellcat: E('Mopar Hellcat 6.2L supercharged crate', 707, 'super', 120, 22_000, 11_000, 65, 'big', 'The Hellcat engine, sold by Mopar for swaps.', { wear: 2 }),
  hellephant: E('Mopar Hellephant 426 (1,000 hp)', 1_000, 'super', 140, 33_000, 13_000, 75, 'big', 'An aluminum 426 Hemi with a supercharger. One thousand horsepower.', { wear: 4 }),
  zz632: E('Chevrolet ZZ632/1000 big block', 1_004, 'na', 180, 38_000, 12_000, 75, 'big', 'The most powerful crate engine GM ever sold. Pump gas, 1,004 hp.', { wear: 3 }),
  cummins: E('Cummins 6BT 5.9L diesel', 230, 'diesel', 450, 9_500, 9_000, 70, 'big', 'The tractor-tough diesel. Will run a million miles.', { stout: true }),
  built_2jz: E('Built 2JZ, billet block and big single turbo (Titan Motorsports)', 1_500, 'turbo', 60, 62_000, 10_000, 80, 'mid', 'The famous 3,000 hp Supra recipe, ready to bolt in.', {
    holds: 2_600,
    refresh: 5_000,
    wear: 3,
  }),
  built_ls: E('Built 427 LS twin-turbo (Late Model Engines)', 1_800, 'turbo', 90, 74_000, 15_000, 90, 'mid', 'A forged 7.0L small block with twin turbos, the street-car king of the drag radial world.', {
    holds: 2_400,
    refresh: 6_000,
    wear: 3,
  }),
  promod_hemi: E('Billet 526 Hemi Pro Mod, twin 98mm turbos (Noonan)', 3_000, 'turbo', 160, 190_000, 28_000, 140, 'big', 'A Pro Mod race engine: billet everything, 3,000 hp on methanol. Freshened after every few races.', {
    holds: 4_000,
    refresh: 32_000,
    wear: 8,
  }),
  tesla: E('Tesla drive unit and 85 kWh pack (EV conversion)', 450, 'ev', 350, 48_000, 22_000, 120, 'mid', 'Turns a classic into a silent, 450 hp electric car.'),
  ecrate: E('Chevrolet eCrate (Bolt motor and packs)', 200, 'ev', 250, 26_000, 12_000, 90, 'small', 'GM’s plug-and-play electric swap kit.'),
}

/** Can this engine go in this car? EVs can't go back to gas, and big blocks need a big engine bay. */
export function swapProblem(kind: string, engineId: string): string | null {
  const sp = specOf(kind)
  const e = ENGINES[engineId]
  if (!sp || !e) return 'Pick an engine'
  if (sp.asp === 'ev') return 'An electric car has no engine bay for this'
  if (e.size === 'big' && sp.body === 'car' && (sp.drive === 'fwd' || sp.lb < 3_200)) return 'Too big for this engine bay'
  if (sp.asp === 'hybrid' && e.asp !== 'ev' && (LUXURY[kind]?.price ?? 0) > 500_000) return 'The hybrid system is part of the chassis'
  return null
}

// ---------- Build sheet ----------

export type Resto = 'driver' | 'show' | 'concours' | 'restomod'

export interface CarBuild {
  /** 0-100. New cars start at 100, collectors are judged against a 90 "excellent" car. */
  cond: number
  miles: number
  mods: Partial<Record<Slot, string>>
  /** Engine swapped in, if any. */
  swap?: string
  /** You kept the original engine, so it can go back in. */
  keptOriginal?: boolean
  resto?: Resto
  /** In the shop until this age. */
  busyUntil?: number
  busyWhat?: string
  broken?: { what: string; bill: number }
  /** Share of value lost to the parts on it now (multiplied in). */
  hit?: number
  /** A project you bought cheap. */
  project?: boolean
}

export interface ProjectListing {
  id: string
  kind: string
  cond: number
  price: number
  label: string
  story: string
}

export interface Garage {
  skill: number
  tools: Tools
  projects: ProjectListing[]
  /** Cars you finished for clients at your shop, for the record. */
  builds?: number
  /** SEMA-style show awards for your shop. */
  awards?: string[]
}

export type Tools = 'none' | 'basic' | 'pro' | 'lift'
export const TOOLS: Record<Tools, { label: string; cost: number; max: number; blurb: string }> = {
  none: { label: 'No tools', cost: 0, max: 0, blurb: 'Everything goes to a shop.' },
  basic: { label: 'Basic tool kit (Craftsman)', cost: 1_500, max: 30, blurb: 'Sockets, jack stands and a torque wrench: oil changes, brakes and bolt-ons.' },
  pro: { label: 'Pro tools (Snap-on) and a welder', cost: 28_000, max: 60, blurb: 'Diagnostic scanner, air tools and a MIG welder: suspension, turbos and fabrication.' },
  lift: { label: 'Two-post lift and full shop (BendPak)', cost: 45_000, max: 100, blurb: 'Engine hoist, lift and a paint booth. Swaps and full restorations at home.' },
}
export const TOOL_ORDER: Tools[] = ['none', 'basic', 'pro', 'lift']

export const garageOf = (s: GameState): Garage => (s.garage ??= { skill: startSkill(s), tools: 'none', projects: [] })

function startSkill(s: GameState) {
  return s.job?.careerId === 'mechanic' || s.job?.careerId === 'race_mechanic' ? 30 : 5
}

const isCar = (i: LuxuryItem | undefined): i is LuxuryItem => !!i && i.category === 'car' && !!specOf(i.kind)

/** The car's build sheet, made up on first look for cars bought before the garage existed. */
export function buildOf(i: LuxuryItem): CarBuild {
  if (i.car) return i.car
  const sp = specOf(i.kind)
  const years = 0
  return { cond: sp?.collector ? 90 : 100, miles: years, mods: {} }
}
const ensureBuild = (i: LuxuryItem): CarBuild => (i.car ??= buildOf(i))

/** What condition does to value. Collectors are priced against a 90-point car; everyday cars against new. */
export function condFactor(cond: number, collector: boolean): number {
  const c = Math.max(0, Math.min(100, cond))
  return collector ? 0.3 + 0.7 * Math.pow(c / 90, 1.5) : 0.6 + 0.4 * (c / 100)
}

/** Sets condition and moves the value with it. */
function setCond(i: LuxuryItem, cond: number) {
  const b = ensureBuild(i)
  const sp = specOf(i.kind)!
  const next = clamp(cond)
  i.value = Math.round((i.value * condFactor(next, sp.collector)) / condFactor(b.cond, sp.collector))
  b.cond = next
}

export const condLabel = (c: number, collector = true) => (c >= 97 ? (collector ? 'Concours' : 'Like new') : c >= 88 ? 'Excellent' : c >= 72 ? 'Good' : c >= 55 ? 'Fair' : c >= 35 ? 'Rough' : 'Project')

export interface Perf {
  hp: number
  lb: number
  zeroSixty: number
  quarter: number
  trap: number
  handling: number
  /** 0-100 overall pace on a track. */
  track: number
  looks: number
  joy: number
  status: number
  /** Condition lost per year from stressed parts. */
  wear: number
  loud: boolean
  drive: Drive
  asp: Aspiration
  /** What the parts would make if nothing held them back. */
  potential: number
  /** What holds the power back, if anything. */
  limitedBy?: string
  /** Power the engine internals, fuel system and drivetrain can take. */
  holds: number
  feeds: number
  carries: number
  /** Yearly rebuilds and freshen-ups for race parts. */
  refresh: number
  /** Has race-only parts: trailered to the track, not driven on the street. */
  raceOnly: boolean
}

/** How the car performs with its current engine, parts and condition. */
export function perfOf(i: LuxuryItem): Perf | null {
  const sp = specOf(i.kind)
  if (!sp) return null
  const b = buildOf(i)
  const eng = b.swap ? ENGINES[b.swap] : undefined
  const asp = eng?.asp ?? sp.asp
  let gain = 0
  let lb = sp.lb + (eng?.lb ?? 0)
  let handling = sp.handling
  let launch = 0
  let looks = 0
  let joy = 0
  let status = 0
  let wear = eng?.wear ?? 0
  let loud = false
  let holdsPart = 0
  let feedsPart = 0
  let carriesPart = 0
  let refresh = (eng?.refresh ?? 0) * (b.swap ? 1 : 0)
  let raceOnly = false
  for (const id of Object.values(b.mods)) {
    const p = PARTS[id!]
    if (!p) continue
    holdsPart = Math.max(holdsPart, p.holds ?? 0)
    feedsPart = Math.max(feedsPart, p.feeds ?? 0)
    carriesPart = Math.max(carriesPart, p.carries ?? 0)
    refresh += (p.refresh ?? 0) * Math.sqrt(classMult(i.kind))
    raceOnly ||= !!p.raceOnly
    gain += p.power?.[asp] ?? 0
    lb += p.lb ?? 0
    handling += (p.handling ?? 0) * (p.track ? 1.1 : 1)
    launch += p.launch ?? 0
    looks += p.looks ?? 0
    joy += p.joy ?? 0
    status += p.status ?? 0
    wear += (p.wear ?? 0) * (eng?.stout && p.slot === 'power' ? 0.4 : 1)
    loud ||= !!p.loud
  }
  if (b.resto === 'restomod') {
    handling += 12
    joy += 3
    status += 2
  }
  const base = eng?.hp ?? sp.hp
  // Stock engines take about 70% more than factory power (140% for famously stout ones); pump gas and
  // factory injectors top out near 1,000 hp; factory gearboxes and axles take about half again their power.
  // A built race engine comes with strong internals, but needs race fuel and a race drivetrain.
  const built = !!eng?.holds
  const holds = Math.max(holdsPart, eng?.holds ?? Math.round(base * (eng?.stout ? 2.4 : asp === 'diesel' ? 2 : 1.7)))
  const feeds = Math.max(feedsPart, built ? 1_000 : base >= 1_000 ? Math.round(base * 1.3) : Math.round(Math.min(base * 1.45, Math.max(base, 1_000))))
  const carries = Math.max(carriesPart, built ? 1_000 : Math.round(Math.max(base * 1.5, base + 250)))
  const potential = Math.round(base * (1 + gain))
  const cap = asp === 'ev' ? Infinity : Math.min(holds, feeds)
  const limitedBy = potential > cap ? (holds <= feeds ? 'the engine internals' : 'the fuel system') : undefined
  const hp = Math.round(Math.min(potential, cap) * (0.82 + 0.18 * (Math.min(100, b.cond) / 100)))
  // Too much power for the gearbox and axles: they break.
  if (hp > carries) wear += Math.min(12, ((hp - carries) / carries) * 15)
  const drive = asp === 'ev' && !eng ? sp.drive : sp.drive
  const ratio = lb / Math.max(40, hp)
  const raw = 0.49 * Math.pow(ratio, 0.95)
  // Old bias-ply tires and no traction control: classics can't put the power down.
  const era = sp.year === undefined || b.resto === 'restomod' ? 0 : sp.year < 1975 ? 1.6 : sp.year < 1995 ? 0.8 : 0
  const floor = Math.max(1.0, (drive === 'awd' ? 2.1 : drive === 'rwd' ? 2.7 : 3.0) + era - launch * (drive === 'awd' ? 0.5 : 1) - (asp === 'ev' ? 0.2 : 0))
  const zeroSixty = Math.round(Math.pow(Math.pow(raw, 4) + Math.pow(floor, 4), 0.25) * 10) / 10
  // Hale's formulas for the quarter mile.
  const quarter = Math.round((5.825 * Math.pow(ratio, 1 / 3) + (drive === 'awd' ? 0 : 0.15)) * 100) / 100
  const trap = Math.round(234 * Math.pow(hp / lb, 1 / 3))
  handling = clamp(handling - (b.cond < 60 ? (60 - b.cond) / 3 : 0))
  const power = Math.min(100, Math.max(0, (Math.log2(Math.max(1, 20 / ratio)) / Math.log2(20 / 1.5)) * 100))
  const track = clamp(power * 0.5 + handling * 0.5)
  return { hp, lb: Math.round(lb), zeroSixty, quarter, trap, handling, track, looks, joy, status, wear, loud, drive, asp, potential, limitedBy, holds, feeds, carries, refresh: Math.round(refresh), raceOnly }
}

/** Value now, priced as if in the reference condition: what the market says the car is worth. */
const marketValue = (i: LuxuryItem) => {
  const sp = specOf(i.kind)!
  return i.value / condFactor(buildOf(i).cond, sp.collector)
}

// ---------- Costs ----------

export const LABOR_RATE = 160

/** Your own tuning shop works on your cars: parts at its cost, labor at cost. */
export function ownShop(s: GameState): Business | undefined {
  return inHouse(s, 'auto_shop')
}

export interface Quote {
  parts: number
  labor: number
  total: number
  diy: boolean
  /** Chance a do-it-yourself job goes wrong. */
  risk: number
  problem: string | null
}

/** What a job costs: parts plus a shop's hours, or just parts if you do it yourself. */
export function quote(s: GameState, kind: string, parts: number, hours: number, skillNeed: number, diy: boolean): Quote {
  const g = garageOf(s)
  const shop = ownShop(s)
  const m = classMult(kind)
  const partCost = Math.round(parts * (shop ? 0.85 : 1))
  const labor = diy ? 0 : Math.round(hours * LABOR_RATE * Math.sqrt(m) * (shop ? 0.5 : 1))
  const toolsMax = TOOLS[g.tools].max
  let problem: string | null = null
  if (diy && hours > 0 && toolsMax === 0) problem = 'Buy tools first'
  else if (diy && skillNeed > toolsMax) problem = `Needs ${TOOLS[TOOL_ORDER.find((t) => TOOLS[t].max >= skillNeed) ?? 'lift'].label.toLowerCase()}`
  const risk = diy ? Math.max(0, Math.min(0.6, (skillNeed - g.skill) / 80)) : 0
  const total = partCost + labor
  if (!problem && s.money < total) problem = 'Not enough cash'
  return { parts: partCost, labor, total, diy, risk, problem }
}

export function partQuote(s: GameState, i: LuxuryItem, partId: string, diy: boolean): Quote {
  const p = PARTS[partId]
  const m = classMult(i.kind)
  return quote(s, i.kind, p.cost * m, p.hours, p.skill, diy)
}

export function swapQuote(s: GameState, i: LuxuryItem, engineId: string, diy: boolean): Quote {
  const e = ENGINES[engineId]
  const m = classMult(i.kind)
  return quote(s, i.kind, e.cost + e.kit * Math.sqrt(m), e.hours * (m > 2 ? 1.6 : 1), e.asp === 'ev' ? 85 : 70, diy)
}

function busy(i: LuxuryItem, s: GameState): string | null {
  const b = buildOf(i)
  if (b.busyUntil !== undefined && s.character.age < b.busyUntil) return `In the shop: ${b.busyWhat ?? 'work'} until age ${b.busyUntil}`
  return null
}

/** The car can be driven, raced and shown. */
export const usable = (s: GameState, i: LuxuryItem) => !busy(i, s) && !buildOf(i).broken

/** Skill grows by doing the work. */
function learn(g: GameState, need: number, hours: number) {
  const gar = garageOf(g)
  const gain = Math.max(1, Math.min(8, Math.round(hours / 10 + Math.max(0, need - gar.skill) / 10)))
  gar.skill = clamp(gar.skill + gain)
}

/** A do-it-yourself job that went wrong: the part is in, but something else broke. */
function botch(g: GameState, i: LuxuryItem, rng: Rng, q: Quote, what: string): string {
  if (!q.diy || !rng.chance(q.risk)) return ''
  const x = g.lifestyle.items.find((y) => y.id === i.id)!
  setCond(x, buildOf(x).cond - rng.int(4, 12))
  const fix = Math.round(Math.max(300, q.parts * 0.2))
  g.money -= fix
  return ` It took three tries: you ${rng.pick(['stripped a bolt', 'cracked a fitting', 'scratched the paint', 'cross-threaded a plug', 'dropped a socket into the engine'])} on the ${what}, and fixing it cost ${fmtMoney(fix)}.`
}

// ---------- Actions ----------

export function installProblem(s: GameState, i: LuxuryItem | undefined, partId: string, diy: boolean): string | null {
  if (!isCar(i)) return 'Pick a car'
  if (s.character.age < 16) return 'You need to be 16'
  if (!partFits(i.kind, partId)) return 'Does not fit this car'
  if (buildOf(i).mods[PARTS[partId].slot] === partId) return 'Already fitted'
  if (PARTS[partId].needsEcu && !hasStandalone(i)) return 'Needs a standalone ECU first'
  return busy(i, s) ?? partQuote(s, i, partId, diy).problem
}

export function installPart(s: GameState, rng: Rng, itemId: string, partId: string, diy: boolean): Outcome | null {
  const i = s.lifestyle.items.find((x) => x.id === itemId)
  if (installProblem(s, i, partId, diy)) return null
  const p = PARTS[partId]
  const q = partQuote(s, i!, partId, diy)
  const sp = specOf(i!.kind)!
  const old = buildOf(i!).mods[p.slot]
  return {
    text: `${diy ? 'You fitted' : 'The shop fitted'} ${p.name} to your ${i!.name} for ${fmtMoney(q.total)}${old ? `, replacing the ${PARTS[old]?.name}` : ''}.`,
    tone: 'good',
    money: -q.total,
    stats: { happiness: Math.max(1, Math.round((p.joy ?? 1) / 2) + (diy ? 1 : 0)) },
    apply: (g) => {
      const x = g.lifestyle.items.find((y) => y.id === itemId)!
      const b = ensureBuild(x)
      if (old) removeEffect(x, old)
      b.mods[p.slot] = partId
      const hit = (p.hit ?? 0) * (sp.collector ? 2.5 : 1)
      x.value = Math.round(x.value * (1 - hit) + q.parts * p.keep)
      b.hit = 1 - (1 - (b.hit ?? 0)) * (1 - hit)
      if (diy) learn(g, p.skill, p.hours)
      const extra = botch(g, x, rng, q, p.name)
      if (extra) addLog(g, extra.trim(), 'bad')
    },
  }
}

const hasStandalone = (i: LuxuryItem) => !!PARTS[buildOf(i).mods.ecu ?? '']?.standalone

/** Takes a part's value effect back off: the resale it added and any value it cost. */
function removeEffect(x: LuxuryItem, partId: string) {
  const p = PARTS[partId]
  const b = ensureBuild(x)
  const sp = specOf(x.kind)!
  const hit = (p.hit ?? 0) * (sp.collector ? 2.5 : 1)
  const added = p.cost * classMult(x.kind) * p.keep
  x.value = Math.max(1_000, Math.round((x.value - added) / (1 - hit)))
  b.hit = 1 - (1 - (b.hit ?? 0)) / (1 - hit)
}

/** Back to stock: the part comes off and you sell it used for a quarter of its price. */
export function removePart(s: GameState, itemId: string, slot: Slot): Outcome | null {
  const i = s.lifestyle.items.find((x) => x.id === itemId)
  if (!isCar(i) || busy(i, s)) return null
  const id = buildOf(i).mods[slot]
  if (!id) return null
  // The race turbos can't run on the factory computer.
  if (slot === 'ecu' && Object.values(buildOf(i).mods).some((m) => PARTS[m!]?.needsEcu)) return null
  const p = PARTS[id]
  const back = Math.round(p.cost * classMult(i.kind) * 0.25)
  return {
    text: `You took the ${p.name} off your ${i.name} and sold it used for ${fmtMoney(back)}.`,
    tone: 'neutral',
    money: back,
    apply: (g) => {
      const x = g.lifestyle.items.find((y) => y.id === itemId)!
      removeEffect(x, id)
      delete ensureBuild(x).mods[slot]
    },
  }
}

/** Swap penalty: a collector car loses its matching-numbers premium; an exotic loses its maker's blessing. */
function swapHit(kind: string, resto?: Resto): number {
  const sp = specOf(kind)!
  if (resto === 'restomod') return 0
  if (sp.collector) return 0.3
  if ((LUXURY[kind]?.price ?? 0) > 400_000) return 0.35
  return 0
}

export function swapProblemFor(s: GameState, i: LuxuryItem | undefined, engineId: string, diy: boolean): string | null {
  if (!isCar(i)) return 'Pick a car'
  if (s.character.age < 16) return 'You need to be 16'
  if (buildOf(i).swap === engineId) return 'Already in'
  return swapProblem(i.kind, engineId) ?? busy(i, s) ?? swapQuote(s, i, engineId, diy).problem
}

export function swapEngine(s: GameState, rng: Rng, itemId: string, engineId: string, diy: boolean, keep = true): Outcome | null {
  const i = s.lifestyle.items.find((x) => x.id === itemId)
  if (swapProblemFor(s, i, engineId, diy)) return null
  const e = ENGINES[engineId]
  const q = swapQuote(s, i!, engineId, diy)
  const b0 = buildOf(i!)
  const firstSwap = !b0.swap
  const hit = firstSwap ? swapHit(i!.kind, b0.resto) : 0
  const sp = specOf(i!.kind)!
  // Power parts made for the old engine don't carry over if it breathes differently.
  const lost = Object.entries(b0.mods).filter(([slot, id]) => (slot === 'power' || slot === 'intake' || slot === 'exhaust') && !(PARTS[id!]?.power?.[e.asp] !== undefined))
  return {
    text: `${diy ? 'You and a friend pulled' : 'The shop pulled'} the engine from your ${i!.name} and dropped in a ${e.name} for ${fmtMoney(q.total)}.${hit ? ` Purists will knock ${Math.round(hit * 100)}% off its value${keep && firstSwap ? ', but you kept the original engine on a stand, so it can go back in' : ''}.` : ''}${lost.length ? ` The old ${lost.map(([, id]) => PARTS[id!].name).join(' and ')} came off.` : ''}`,
    tone: 'good',
    money: -q.total,
    stats: { happiness: 6 },
    apply: (g) => {
      const x = g.lifestyle.items.find((y) => y.id === itemId)!
      const b = ensureBuild(x)
      for (const [slot, id] of lost) {
        removeEffect(x, id!)
        delete b.mods[slot as Slot]
      }
      if (firstSwap) b.keptOriginal = keep && sp.asp !== 'ev'
      b.swap = engineId
      x.value = Math.round(x.value * (1 - hit) + q.parts * (sp.collector ? 0.15 : 0.4))
      if (hit) b.hit = 1 - (1 - (b.hit ?? 0)) * (1 - hit)
      if (diy) learn(g, 70, e.hours)
      const extra = botch(g, x, rng, q, 'swap')
      if (extra) addLog(g, extra.trim(), 'bad')
    },
  }
}

/** Puts the original engine back, earning back what purists took off. */
export function restoreEngine(s: GameState, itemId: string, diy: boolean): Outcome | null {
  const i = s.lifestyle.items.find((x) => x.id === itemId)
  if (!isCar(i) || busy(i, s)) return null
  const b = buildOf(i)
  if (!b.swap || !b.keptOriginal) return null
  const e = ENGINES[b.swap]
  const q = quote(s, i.kind, 2_000, e.hours * 0.8, 70, diy)
  if (q.problem) return null
  const hit = swapHit(i.kind, b.resto)
  const resale = Math.round(e.cost * 0.6)
  return {
    text: `Your ${i.name} has its original engine back, and you sold the ${e.name} for ${fmtMoney(resale)}.${hit ? ' Matching numbers again: the value came back.' : ''}`,
    tone: 'good',
    money: resale - q.total,
    apply: (g) => {
      const x = g.lifestyle.items.find((y) => y.id === itemId)!
      const xb = ensureBuild(x)
      if (hit) {
        x.value = Math.round(x.value / (1 - hit))
        xb.hit = 1 - (1 - (xb.hit ?? 0)) / (1 - hit)
      }
      delete xb.swap
      delete xb.keptOriginal
      if (diy) learn(g, 70, e.hours * 0.8)
    },
  }
}

// ---------- Service, repairs and restoration ----------

/** A full service: fluids, belts, tires and a detail. Brings a tired car back to good, not perfect. */
export function serviceQuote(s: GameState, i: LuxuryItem, diy: boolean): Quote {
  const b = buildOf(i)
  const sp = specOf(i.kind)!
  const parts = (300 + (100 - b.cond) * 60) * classMult(i.kind) * (sp.asp === 'ev' ? 0.5 : 1)
  return quote(s, i.kind, parts, 4 + (100 - b.cond) / 6, 20, diy)
}
export const serviceCap = (i: LuxuryItem) => (specOf(i.kind)?.collector ? 85 : 95)

export function serviceProblem(s: GameState, i: LuxuryItem | undefined, diy: boolean): string | null {
  if (!isCar(i)) return 'Pick a car'
  if (buildOf(i).cond >= serviceCap(i) - 1) return 'Nothing to service'
  return busy(i, s) ?? serviceQuote(s, i, diy).problem
}

export function serviceCar(s: GameState, rng: Rng, itemId: string, diy: boolean): Outcome | null {
  const i = s.lifestyle.items.find((x) => x.id === itemId)
  if (serviceProblem(s, i, diy)) return null
  const q = serviceQuote(s, i!, diy)
  const to = Math.min(serviceCap(i!), buildOf(i!).cond + 25)
  return {
    text: `${diy ? 'You spent a weekend servicing' : 'The shop serviced'} your ${i!.name}: fresh fluids, belts, tires and a deep clean, for ${fmtMoney(q.total)}.`,
    tone: 'good',
    money: -q.total,
    stats: { happiness: 2 },
    apply: (g) => {
      const x = g.lifestyle.items.find((y) => y.id === itemId)!
      setCond(x, to)
      if (diy) learn(g, 20, q.labor / LABOR_RATE + 6)
      const extra = botch(g, x, rng, q, 'service')
      if (extra) addLog(g, extra.trim(), 'bad')
    },
  }
}

export function repairQuote(s: GameState, i: LuxuryItem, diy: boolean): Quote {
  const br = buildOf(i).broken
  const bill = br?.bill ?? 0
  return quote(s, i.kind, bill * 0.45, (bill * 0.55) / LABOR_RATE / Math.sqrt(classMult(i.kind)), 45, diy)
}

export function repairCar(s: GameState, rng: Rng, itemId: string, diy: boolean): Outcome | null {
  const i = s.lifestyle.items.find((x) => x.id === itemId)
  if (!isCar(i) || !buildOf(i).broken) return null
  const q = repairQuote(s, i, diy)
  if (q.problem) return null
  const br = buildOf(i).broken!
  return {
    text: `${diy ? 'You fixed' : 'The shop fixed'} the ${br.what} on your ${i.name} for ${fmtMoney(q.total)}.`,
    tone: 'good',
    money: -q.total,
    stats: { happiness: 2 },
    apply: (g) => {
      const x = g.lifestyle.items.find((y) => y.id === itemId)!
      delete ensureBuild(x).broken
      setCond(x, Math.max(buildOf(x).cond, 60))
      if (diy) learn(g, 45, 10)
      const extra = botch(g, x, rng, q, 'repair')
      if (extra) addLog(g, extra.trim(), 'bad')
    },
  }
}

export const RESTOS: Record<Resto, { label: string; target: number; share: number; min: number; years: number; skill: number; blurb: string }> = {
  driver: { label: 'Driver-quality restoration', target: 76, share: 0.12, min: 22_000, years: 1, skill: 50, blurb: 'Mechanically sorted, honest paint. A car you can enjoy without worry.' },
  show: { label: 'Show-quality restoration', target: 92, share: 0.28, min: 70_000, years: 1, skill: 70, blurb: 'Bare-metal paint, rebuilt engine, everything works. Wins local shows.' },
  concours: {
    label: 'Concours nut-and-bolt restoration',
    target: 99,
    share: 0.45,
    min: 160_000,
    years: 2,
    skill: 90,
    blurb: 'Every bolt correct to the factory, by a marque specialist. Better than new.',
  },
  restomod: {
    label: 'Restomod build',
    target: 95,
    share: 0.4,
    min: 250_000,
    years: 2,
    skill: 85,
    blurb: 'Classic looks, modern brakes, suspension and power, in the style of Singer, ICON and Ringbrothers.',
  },
}

/** Restomods sell for more than the original when the car is an old classic, less on modern ones. */
export function restomodPremium(kind: string): number {
  const sp = specOf(kind)
  if (!sp) return 1
  return sp.year !== undefined && sp.year < 1990 ? 1.4 : sp.collector ? 1.05 : 0.85
}

export function restoQuote(s: GameState, i: LuxuryItem, level: Resto, diy: boolean): Quote {
  const r = RESTOS[level]
  const ref = LUXURY[i.kind].price
  const cost = Math.max(r.min, ref * r.share)
  // About 60% of a restoration is labor.
  return quote(s, i.kind, cost * 0.4, (cost * 0.6) / LABOR_RATE / Math.sqrt(classMult(i.kind)), r.skill, diy)
}

export function restoProblem(s: GameState, i: LuxuryItem | undefined, level: Resto, diy: boolean): string | null {
  if (!isCar(i)) return 'Pick a car'
  const sp = specOf(i.kind)!
  if (level === 'concours' && !sp.collector) return 'Only collector cars get concours restorations'
  if (level === 'restomod' && (sp.asp === 'ev' || (sp.year === undefined && !sp.collector))) return 'Restomods are for classics'
  if (level !== 'restomod' && buildOf(i).cond >= RESTOS[level].target) return 'Already in that condition'
  if (level === 'restomod' && buildOf(i).resto === 'restomod') return 'Already a restomod'
  return busy(i, s) ?? restoQuote(s, i, level, diy).problem
}

export function restoreCar(s: GameState, itemId: string, level: Resto, diy: boolean): Outcome | null {
  const i = s.lifestyle.items.find((x) => x.id === itemId)
  if (restoProblem(s, i, level, diy)) return null
  const r = RESTOS[level]
  const q = restoQuote(s, i!, level, diy)
  const years = diy ? r.years + 1 : r.years
  return {
    text: `Your ${i!.name} went ${diy ? 'up on your own lift' : 'to a restoration shop'} for a ${r.label.toLowerCase()}. ${fmtMoney(q.total)}, about ${years} year${years > 1 ? 's' : ''}.`,
    tone: 'good',
    money: -q.total,
    stats: { happiness: 3 },
    apply: (g) => {
      const x = g.lifestyle.items.find((y) => y.id === itemId)!
      const b = ensureBuild(x)
      b.busyUntil = g.character.age + years
      b.busyWhat = r.label.toLowerCase()
      b.resto = level
      delete b.broken
      if (diy) learn(g, r.skill, 60)
    },
  }
}

/** Finished restorations come out of the shop at their new condition and value. */
function finishWork(s: GameState, i: LuxuryItem, rng: Rng) {
  const b = ensureBuild(i)
  if (b.busyUntil === undefined || s.character.age < b.busyUntil) return
  const what = b.busyWhat
  delete b.busyUntil
  delete b.busyWhat
  if (!b.resto) return
  const r = RESTOS[b.resto]
  const sp = specOf(i.kind)!
  const market = marketValue(i)
  const target = Math.min(100, r.target + rng.int(-2, 1))
  b.cond = target
  i.value = Math.round(market * condFactor(target, sp.collector) * (b.resto === 'restomod' ? restomodPremium(i.kind) : 1))
  if (b.resto === 'restomod') {
    delete b.keptOriginal
    b.hit = 0
  }
  b.project = false
  addLog(s, `Your ${i.name} is back from its ${what}: ${condLabel(target).toLowerCase()} condition, now worth about ${fmtMoney(i.value)}.`, 'good')
}

// ---------- Project cars ----------

const PROJECT_STORIES = [
  ['Barn find', 'Sat in a Kansas barn for 30 years. Mice moved in, but it is all there.'],
  ['Estate sale', 'The original owner passed away. It needs everything, and comes with every receipt.'],
  ['Unfinished project', 'Someone started a restoration and gave up. Boxes of parts come with it.'],
  ['Runs and drives', 'Tired but honest. Smokes a little on startup.'],
  ['Rust bucket', 'Floors, rockers and quarters need metal. The engine turns over.'],
  ['Desert car', 'Dry, solid metal from Arizona. Sun-baked interior.'],
  ['Hail damage', 'Dents everywhere from a hailstorm. Mechanically fine.'],
  ['Flood title', 'Came through a flood. Cheap for a reason.'],
] as const

/** This year's project cars: tired collector cars and used enthusiast cars, priced on condition. */
export function projectListings(s: GameState, rng: Rng): ProjectListing[] {
  const kinds = Object.keys(LUXURY).filter((k) => {
    const d = LUXURY[k]
    const sp = d.category === 'car' ? specOf(k) : null
    return !k.startsWith('cy_') && !k.startsWith('gen_') && !!sp && (sp.collector || !!d.fast) && d.price < 4_000_000
  })
  const n = 6
  const out: ProjectListing[] = []
  for (let k = 0; k < n * 3 && out.length < n; k++) {
    const kind = rng.pick(kinds)
    if (out.some((o) => o.kind === kind)) continue
    const sp = specOf(kind)!
    const d = LUXURY[kind]
    const cond = rng.int(12, 58)
    const market = sp.collector ? d.price : d.price * rng.float(0.25, 0.45)
    const price = Math.round((market * condFactor(cond, sp.collector) * (sp.collector ? 1 : 0.85) * rng.float(0.8, 1.1)) / 250) * 250
    const [label, story] = rng.pick(PROJECT_STORIES)
    out.push({ id: newId(s, 'proj'), kind, cond, price, label, story })
  }
  return out.sort((a, b) => a.price - b.price)
}

export function buyProject(s: GameState, id: string): Outcome | null {
  const l = garageOf(s).projects.find((x) => x.id === id)
  if (!l || s.character.age < 16 || s.money < l.price) return null
  const d = LUXURY[l.kind]
  const sp = specOf(l.kind)!
  const name = sp.collector ? fullName(d) : `${s.character.birthYear + s.character.age - 12} ${fullName(d)}`
  return {
    text: `You bought a ${l.label.toLowerCase()} ${name} as a project for ${fmtMoney(l.price)}. ${l.story}`,
    tone: 'good',
    money: -l.price,
    stats: { happiness: 3 },
    apply: (g) => {
      const gar = garageOf(g)
      gar.projects = gar.projects.filter((x) => x.id !== id)
      g.lifestyle.items.push({
        id: newId(g, 'lux'),
        kind: l.kind,
        name,
        category: 'car',
        value: l.price,
        boughtFor: l.price,
        since: g.character.age,
        car: { cond: l.cond, miles: sp.collector ? rng0(l.cond) : 140_000, mods: {}, project: true, ...(l.cond < 30 ? { broken: { what: 'seized engine', bill: Math.round(Math.max(6_000, d.price * 0.06)) } } : {}) },
      })
    },
  }
}
const rng0 = (cond: number) => Math.round((120 - cond) * 1_000)

export function buyTools(s: GameState, tier: Tools): Outcome | null {
  const g = garageOf(s)
  const t = TOOLS[tier]
  if (TOOL_ORDER.indexOf(tier) <= TOOL_ORDER.indexOf(g.tools) || s.money < t.cost || s.character.age < 14) return null
  return {
    text: `You set up your garage with ${t.label.toLowerCase()} for ${fmtMoney(t.cost)}.`,
    tone: 'good',
    money: -t.cost,
    stats: { happiness: 3 },
    apply: (x) => void (garageOf(x).tools = tier),
  }
}

// ---------- Days out ----------

export type Outing = 'meet' | 'track' | 'drag' | 'dyno' | 'drag_race'
export const OUTINGS: Record<Outing, { label: string; fee: number; blurb: string }> = {
  meet: { label: 'Cars and Coffee', fee: 0, blurb: 'Park it, talk shop, make friends.' },
  track: { label: 'Track day (HPDE)', fee: 650, blurb: 'Lapping day with an instructor. Fun, and hard on the car.' },
  drag: { label: 'Drag strip test and tune', fee: 60, blurb: 'Run the quarter mile against the clock.' },
  dyno: { label: 'Dyno pull', fee: 150, blurb: 'See what it really makes at the wheels.' },
  drag_race: { label: 'Drag race for money', fee: 1_500, blurb: 'Enter the fastest class your car runs in, from bracket racing to Radial vs. the World.' },
}

/** Drag racing classes by quarter-mile time, with real-world purses. */
export const DRAG_CLASSES = [
  { name: 'Radial vs. the World at Lights Out', under: 6.2, purse: 100_000, fee: 5_000 },
  { name: 'X275 at the Drag Racing Series', under: 7.6, purse: 25_000, fee: 2_500 },
  { name: 'Drag & Drive week', under: 9.5, purse: 10_000, fee: 1_500 },
  { name: 'Street car shootout', under: 12, purse: 5_000, fee: 750 },
  { name: 'Friday night bracket racing', under: 99, purse: 2_500, fee: 60 },
] as const
export const dragClass = (quarter: number) => DRAG_CLASSES.find((c) => quarter < c.under)!

export function outingProblem(s: GameState, i: LuxuryItem | undefined, kind: Outing): string | null {
  if (!isCar(i)) return 'Pick a car'
  if (s.character.age < 16) return 'You need to be 16'
  if (!usable(s, i)) return busy(i, s) ?? 'Fix it first'
  const fee = kind === 'drag_race' ? dragClass(perfOf(i)!.quarter).fee : OUTINGS[kind].fee
  if (s.money < fee) return 'Not enough cash'
  return null
}

export function carOuting(s: GameState, rng: Rng, itemId: string, kind: Outing): Outcome | null {
  const i = s.lifestyle.items.find((x) => x.id === itemId)
  if (outingProblem(s, i, kind)) return null
  const p = perfOf(i!)!
  const fee = OUTINGS[kind].fee
  if (kind === 'dyno') {
    const wheel = Math.round(p.hp * (p.drive === 'awd' ? 0.8 : 0.85) * rng.float(0.97, 1.03))
    return { text: `Your ${i!.name} made ${wheel} hp at the wheels on the dyno (about ${p.hp} at the crank).`, tone: 'neutral', money: -fee, stats: { happiness: 2 } }
  }
  if (kind === 'drag_race') {
    const c = dragClass(p.quarter)
    const idx = DRAG_CLASSES.indexOf(c)
    const floor = DRAG_CLASSES[idx + 1]?.under ?? 0
    const et = Math.round((p.quarter + rng.float(-0.1, 0.4)) * 100) / 100
    // The quicker you are within your class, the better your odds. The driver matters too.
    const margin = (c.under - et) / Math.max(0.5, c.under - (floor || c.under - 3))
    const odds = Math.max(0.05, Math.min(0.55, 0.08 + margin * 0.35 + garageOf(s).skill / 600))
    if (p.hp > p.carries && rng.chance(0.3)) {
      return {
        text: `Your ${i!.name} left hard in ${c.name} and broke: too much power for the drivetrain. Out in the first round.`,
        tone: 'bad',
        money: -c.fee,
        stats: { happiness: -3 },
        apply: (g) => {
          const x = g.lifestyle.items.find((y) => y.id === itemId)!
          ensureBuild(x).broken = { what: rng.pick(['snapped axle', 'grenaded transmission', 'broken driveshaft']), bill: Math.round(Math.max(4_000, p.carries * 6)) }
        },
      }
    }
    if (et < 7 && rng.chance(0.05)) {
      return {
        text: `Your ${i!.name} got loose at 200 mph in ${c.name} and hit the wall. The parachutes came out too late. You walked away; the car did not.`,
        tone: 'bad',
        money: -c.fee,
        stats: { health: -rng.int(5, 20), happiness: -8 },
        apply: (g) => {
          const x = g.lifestyle.items.find((y) => y.id === itemId)!
          setCond(x, buildOf(x).cond - 40)
          ensureBuild(x).broken = { what: 'wrecked chassis', bill: Math.round(Math.max(40_000, x.value * 0.35)) }
        },
      }
    }
    if (rng.chance(odds)) {
      return {
        text: `You won ${c.name} in your ${i!.name}! Best pass ${et.toFixed(2)} at ${p.trap} mph, and a ${fmtMoney(c.purse)} check.`,
        tone: 'good',
        money: c.purse - c.fee,
        stats: { happiness: 12 },
        apply: (g) => {
          if (idx <= 1) g.renown.fame = clamp(g.renown.fame + (idx === 0 ? 3 : 1))
          const gar = garageOf(g)
          ;(gar.awards ??= []).push(`${i!.name}: won ${c.name} (${et.toFixed(2)})`)
        },
      }
    }
    const rounds = rng.int(1, 3)
    return {
      text: `Your ${i!.name} ran ${et.toFixed(2)} and went ${rounds} round${rounds > 1 ? 's' : ''} in ${c.name} before losing.`,
      tone: 'neutral',
      money: -c.fee,
      stats: { happiness: 4 },
      apply: (g) => {
        const x = g.lifestyle.items.find((y) => y.id === itemId)!
        setCond(x, buildOf(x).cond - 1)
      },
    }
  }
  if (kind === 'drag') {
    const et = Math.round((p.quarter + rng.float(-0.15, 0.35)) * 100) / 100
    const trap = Math.round(p.trap * rng.float(0.97, 1.01))
    return {
      text: `Best pass in your ${i!.name}: ${et.toFixed(2)} at ${trap} mph${et < 10 ? '. NHRA says you need a roll cage for that' : et < 11.5 ? '. The staging lanes went quiet' : ''}.`,
      tone: 'good',
      money: -fee,
      stats: { happiness: 4 },
    }
  }
  if (kind === 'track') {
    const crash = Math.max(0.01, 0.05 - p.handling / 4000 + (s.stats.health < 50 ? 0.02 : 0))
    if (rng.chance(crash)) {
      return {
        text: `You went off at the fast left-hander and hit the tire wall in your ${i!.name}. Bruised ego, crumpled bodywork.`,
        tone: 'bad',
        money: -fee,
        stats: { health: -rng.int(2, 8), happiness: -3 },
        apply: (g) => {
          const x = g.lifestyle.items.find((y) => y.id === itemId)!
          setCond(x, buildOf(x).cond - 25)
          ensureBuild(x).broken = { what: 'crash damage', bill: Math.round(Math.max(5_000, LUXURY[x.kind].price * 0.08)) }
        },
      }
    }
    const lap = Math.round((118 - p.track * 0.4 + rng.float(-1.5, 1.5)) * 10) / 10
    const min = Math.floor(lap / 60)
    return {
      text: `You lapped Laguna Seca in your ${i!.name}. Best lap ${min}:${(lap - min * 60).toFixed(1).padStart(4, '0')}, and a big grin.`,
      tone: 'good',
      money: -fee,
      stats: { happiness: 6 },
      apply: (g) => {
        const x = g.lifestyle.items.find((y) => y.id === itemId)!
        setCond(x, buildOf(x).cond - 2)
        if (garageOf(g).skill < 40) garageOf(g).skill += 1
      },
    }
  }
  const crowd = p.looks * 3 + p.status * 2 + (specOf(i!.kind)!.collector ? 6 : 0) + Math.log10(Math.max(1, i!.value / 10_000)) * 3
  return {
    text:
      crowd >= 14
        ? `A crowd gathered around your ${i!.name} at Cars and Coffee. Someone asked to put it on their channel.`
        : `You brought your ${i!.name} to Cars and Coffee and talked shop for hours.`,
    tone: 'good',
    stats: { happiness: crowd >= 14 ? 5 : 3 },
    addPerson: rng.chance(0.25) ? 'friend' : undefined,
  }
}

// ---------- Your shop ----------

/** Big shows where shops unveil customer builds. */
export const SHOWS = {
  sema: { label: 'SEMA Show, Las Vegas', cost: 180_000, odds: 0.18, rep: 8, fame: 2 },
  grand_national: { label: 'Grand National Roadster Show (America’s Most Beautiful Roadster)', cost: 260_000, odds: 0.12, rep: 10, fame: 3 },
  tokyo: { label: 'Tokyo Auto Salon', cost: 140_000, odds: 0.2, rep: 6, fame: 1 },
} as const
export type ShopShow = keyof typeof SHOWS

export function shopShowProblem(s: GameState, businessId: string, show: ShopShow): string | null {
  const b = s.businesses.find((x) => x.id === businessId && x.type === 'auto_shop')
  if (!b) return 'Pick your shop'
  if (s.money < SHOWS[show].cost) return 'Not enough cash'
  return null
}

/** Build a feature car for a show. A win brings famous clients and pricier work. */
export function shopShow(s: GameState, rng: Rng, businessId: string, show: ShopShow): Outcome | null {
  if (shopShowProblem(s, businessId, show)) return null
  const b = s.businesses.find((x) => x.id === businessId)!
  const e = SHOWS[show]
  const odds = e.odds + Math.max(0, (b.reputation - 50) / 300) + garageOf(s).skill / 1000
  const won = rng.chance(odds)
  return {
    text: won
      ? `${b.name}'s feature build won at the ${e.label}. The phone has not stopped ringing.`
      : `${b.name} showed a build at the ${e.label}. Lots of photos, no trophy.`,
    tone: won ? 'good' : 'neutral',
    money: -e.cost,
    stats: { happiness: won ? 8 : 2 },
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === businessId)!
      x.reputation = clamp(x.reputation + (won ? e.rep : 2))
      if (won) {
        g.renown.fame = clamp(g.renown.fame + e.fame)
        const gar = garageOf(g)
        ;(gar.awards ??= []).push(`${x.name}: ${e.label}`)
      }
    },
  }
}

const CLIENTS = ['an NBA star', 'a rapper', 'a tech founder', 'a YouTube car reviewer', 'a country singer', 'an NFL quarterback', 'a Hollywood actor', 'a Saudi prince', 'an F1 driver']
const CLIENT_BUILDS = ['a 1,000 hp Supra', 'a widebody Porsche 911', 'an LS-swapped Datsun 240Z', 'a lifted Bronco restomod', 'a Hellcat-powered Jeep Gladiator', 'a Tesla-swapped 1960s Beetle', 'a Singer-style 964', 'a twin-turbo Lamborghini']

// ---------- Yearly ----------

const FAILURES: Record<Aspiration, string[]> = {
  na: ['blown head gasket', 'failed water pump', 'worn-out clutch', 'rod knock', 'dead transmission'],
  turbo: ['blown turbo', 'cracked intercooler pipe', 'spun rod bearing', 'failed fuel pump', 'slipping clutch'],
  super: ['shredded supercharger belt', 'failed intercooler pump', 'cracked piston', 'blown differential'],
  hybrid: ['failed hybrid battery', 'inverter fault', 'dead transmission'],
  ev: ['failed battery module', 'drive unit failure', 'coolant leak in the battery pack'],
  diesel: ['clogged DPF', 'failed injectors', 'blown head gasket'],
}

/** Miles, wear, breakdowns and finished work. Returns tickets and race-part rebuilds paid; repairs wait for you. */
export function garageTick(s: GameState, rng: Rng): number {
  const cars = s.lifestyle.items.filter(isCar)
  const g = cars.length || s.garage ? garageOf(s) : undefined
  if (!g) return 0
  let tickets = 0
  const daily = dailyCar(s)
  for (const i of cars) {
    const b = ensureBuild(i)
    finishWork(s, i, rng)
    if (busy(i, s)) continue
    const p = perfOf(i)!
    // Race cars go to the track on a trailer.
    const driven = p.raceOnly ? rng.int(20, 200) : i.id === daily?.id ? rng.int(9_000, 15_000) : rng.int(500, 2_500)
    if (p.refresh) {
      tickets += p.refresh
      addLog(s, `Freshening up the race engine and drivetrain on your ${i.name} cost ${fmtMoney(p.refresh)} this year.`, 'neutral')
    }
    if (!b.broken) b.miles += driven
    const protect = Object.values(b.mods).some((id) => PARTS[id!]?.protect)
    const loss = driven / 3_000 + Math.max(0, p.wear) + (protect ? 0 : 0.5) + (b.cond > 90 && driven < 3_000 ? 0.5 : 0)
    setCond(i, b.cond - loss)
    // Tired, tuned or old cars break.
    const odds = Math.max(0, (65 - b.cond) / 220) + Math.max(0, p.wear) * 0.012 + (b.miles > 150_000 ? 0.04 : 0)
    if (!b.broken && rng.chance(odds)) {
      const what = p.hp > p.carries && rng.chance(0.6) ? rng.pick(['snapped axle', 'grenaded transmission', 'exploded rear end', 'broken driveshaft']) : rng.pick(FAILURES[p.asp])
      const bill = Math.round(Math.max(1_200, LUXURY[i.kind].price * rng.float(0.02, 0.07) * (p.asp === 'ev' ? 1.6 : 1)))
      b.broken = { what, bill }
      addLog(s, `Your ${i.name} broke down: ${what}. A shop quoted ${fmtMoney(bill)} to fix it. It sits until you deal with it.`, 'bad')
    }
    // Loud cars get pulled over.
    if (p.loud && i.id === daily?.id && rng.chance(0.25)) {
      tickets += 500
      addLog(s, `Police wrote you a $500 ticket for the straight-piped exhaust on your ${i.name}.`, 'bad')
    }
  }
  // A car you built yourself is a joy to own, and a sharp one turns heads.
  const flair = buildFlair(s)
  s.stats.happiness = clamp(s.stats.happiness + flair.joy / 2)
  s.stats.looks = clamp(s.stats.looks + flair.looks / 4)
  // Mechanics and race mechanics learn on the job.
  if (s.job?.careerId === 'mechanic') g.skill = clamp(g.skill + 3 + s.job.level)
  if (s.job?.careerId === 'race_mechanic') g.skill = clamp(g.skill + 4 + s.job.level)
  if (certified(s)) g.skill = Math.max(g.skill, 30)
  if (s.character.age >= 16) g.projects = projectListings(s, worldRng(s, WORLD.preowned + 7))
  // Your shop takes on celebrity builds now and then.
  const shop = ownShop(s)
  if (shop && rng.chance(0.15 + shop.reputation / 400)) {
    g.builds = (g.builds ?? 0) + 1
    const fee = Math.round(rng.float(150_000, 900_000) * (1 + shop.reputation / 100))
    shop.reputation = clamp(shop.reputation + 2)
    const build = rng.pick(CLIENT_BUILDS)
    addLog(s, `${shop.name} built ${build} for ${rng.pick(CLIENTS)}. A ${fmtMoney(fee)} job and a lot of free press.`, 'good')
    ;(shop.jobs ??= []).push({ label: `Customer build: ${build}`, left: fee, years: 1 })
  }
  return tickets
}

// ---------- Racing hooks ----------

/** Track pace for races: modified cars can race even if the factory never called them fast. */
export const trackScore = (i: LuxuryItem) => perfOf(i)?.track ?? 0
export const raceReady = (i: LuxuryItem) => (perfOf(i)?.track ?? 0) >= 62

/** Looks and status from your cars' builds, for the yearly look bonus. */
export function buildFlair(s: GameState): { looks: number; status: number; joy: number } {
  let looks = 0
  let status = 0
  let joy = 0
  for (const i of s.lifestyle.items.filter(isCar)) {
    if (!i.car) continue
    const p = perfOf(i)!
    looks += p.looks
    status += p.status
    joy += p.joy
  }
  return { looks: Math.min(4, looks / 4), status, joy: Math.min(6, joy / 3) }
}

statusExtras.push((s) => buildFlair(s).status)

// ---------- Engine hooks ----------

export type GarageAction =
  | { type: 'car_part'; itemId: string; part: string; diy?: boolean }
  | { type: 'car_unpart'; itemId: string; slot: Slot }
  | { type: 'car_swap'; itemId: string; engine: string; diy?: boolean; keep?: boolean }
  | { type: 'car_unswap'; itemId: string; diy?: boolean }
  | { type: 'car_service'; itemId: string; diy?: boolean }
  | { type: 'car_repair'; itemId: string; diy?: boolean }
  | { type: 'car_restore'; itemId: string; level: Resto; diy?: boolean }
  | { type: 'car_project'; listingId: string }
  | { type: 'garage_tools'; tier: Tools }
  | { type: 'car_outing'; itemId: string; kind: Outing }
  | { type: 'shop_show'; businessId: string; show: ShopShow }

export const GARAGE_TYPES: string[] = ['car_part', 'car_unpart', 'car_swap', 'car_unswap', 'car_service', 'car_repair', 'car_restore', 'car_project', 'garage_tools', 'car_outing', 'shop_show']

export function garageKey(a: GarageAction): string | null {
  if (a.type === 'car_outing') return `outing:${a.kind}:${a.itemId}`
  if (a.type === 'shop_show') return `shop_show:${a.businessId}`
  return null
}

/** Work a shop does on your car is booked as revenue at your own shop, if you have one. */
export function garageAction(s: GameState, rng: Rng, a: GarageAction): Outcome | null {
  const o = garageWork(s, rng, a)
  const shopWork = ['car_part', 'car_swap', 'car_unswap', 'car_service', 'car_repair', 'car_restore'].includes(a.type) && !(a as { diy?: boolean }).diy
  const paid = o && shopWork && (o.money ?? 0) < 0 ? -(o.money ?? 0) : 0
  return o && paid && ownShop(s) ? withJob(o, 'auto_shop', paid, 'Work on your own cars') : o
}

function garageWork(s: GameState, rng: Rng, a: GarageAction): Outcome | null {
  switch (a.type) {
    case 'car_part':
      return installPart(s, rng, a.itemId, a.part, !!a.diy)
    case 'car_unpart':
      return removePart(s, a.itemId, a.slot)
    case 'car_swap':
      return swapEngine(s, rng, a.itemId, a.engine, !!a.diy, a.keep ?? true)
    case 'car_unswap':
      return restoreEngine(s, a.itemId, !!a.diy)
    case 'car_service':
      return serviceCar(s, rng, a.itemId, !!a.diy)
    case 'car_repair':
      return repairCar(s, rng, a.itemId, !!a.diy)
    case 'car_restore':
      return restoreCar(s, a.itemId, a.level, !!a.diy)
    case 'car_project':
      return buyProject(s, a.listingId)
    case 'garage_tools':
      return buyTools(s, a.tier)
    case 'car_outing':
      return carOuting(s, rng, a.itemId, a.kind)
    case 'shop_show':
      return shopShow(s, rng, a.businessId, a.show)
  }
}

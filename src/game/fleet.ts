// Yachts and jets in more detail: the crew you keep, real places to take them, charter seasons
// that pay by the week or the hour, and refits that keep them in demand.

import { CREW_LEVELS, LUXURY, type CrewLevel } from './luxury'
import type { Rng } from './rng'
import { billTrip, findCompanyCraft } from './fleetco'
import type { Business, GameState, LuxuryItem, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'

export const isBoat = (i: LuxuryItem) => i.category === 'boat'
export const isAircraft = (i: LuxuryItem) => i.category === 'plane'
const specsOf = (i: LuxuryItem) => LUXURY[i.kind]?.specs ?? ''
export const isHelicopter = (i: LuxuryItem) => isAircraft(i) && /helicopter/i.test(specsOf(i) + (LUXURY[i.kind]?.name ?? ''))

/** Length in feet, read from the specs ("131 ft superyacht"). */
export function lengthFt(i: LuxuryItem): number {
  const m = /([\d,]+)\s*ft/.exec(specsOf(i))
  return m ? Number(m[1].replace(/,/g, '')) : 12
}

/** Range in nautical miles, read from the specs ("Ultra-long-range · 7,750 nm"). */
export function rangeNm(i: LuxuryItem): number {
  const m = /([\d,]+)\s*nm/.exec(specsOf(i))
  return m ? Number(m[1].replace(/,/g, '')) : isHelicopter(i) ? 300 : 1_200
}

export const crewOf = (i: LuxuryItem): CrewLevel => i.crewLevel ?? 'standard'
/** Only boats and aircraft that come with a paid crew can change it. */
export const hasCrew = (i: LuxuryItem) => (LUXURY[i.kind]?.crew ?? 0) > 0

export function setCrew(s: GameState, itemId: string, level: CrewLevel): Outcome | null {
  const i = s.lifestyle.items.find((x) => x.id === itemId)
  if (!i || !hasCrew(i) || !CREW_LEVELS[level] || crewOf(i) === level || s.character.age < 18) return null
  const c = CREW_LEVELS[level]
  const wages = Math.round((LUXURY[i.kind]?.crew ?? 0) * c.cost)
  return {
    text: `${c.label} on your ${i.name}: ${fmtMoney(wages)} a year in wages. ${c.blurb}`,
    tone: 'neutral',
    apply: (g) => {
      const x = g.lifestyle.items.find((y) => y.id === itemId)!
      if (level === 'standard') delete x.crewLevel
      else x.crewLevel = level
    },
  }
}

// ---------- Where to take them ----------

export interface Cruise {
  name: string
  season: string
  /** Shortest boat that can do it safely and comfortably. */
  minFt: number
  weeks: number
  joy: number
  fame: number
  /** Marina and event fees on top of fuel. */
  fees: number
  blurb: string
}

export const CRUISES: Record<string, Cruise> = {
  lake: { name: 'A weekend on the lake', season: 'Summer', minFt: 0, weeks: 0, joy: 3, fame: 0, fees: 500, blurb: 'Tubing, swimming and a cooler of drinks.' },
  keys: { name: 'Florida Keys', season: 'Winter', minFt: 30, weeks: 1, joy: 5, fame: 0, fees: 4_000, blurb: 'Key Largo to Key West, sandbars and conch fritters.' },
  bahamas: { name: 'The Exumas, Bahamas', season: 'Spring', minFt: 40, weeks: 1, joy: 6, fame: 0, fees: 10_000, blurb: 'Swimming pigs, Thunderball Grotto and empty white beaches.' },
  bvi: { name: 'British Virgin Islands', season: 'Winter', minFt: 40, weeks: 1, joy: 6, fame: 0, fees: 12_000, blurb: 'The Baths at Virgin Gorda and a painkiller at the Soggy Dollar.' },
  riviera: { name: 'French Riviera and Monaco', season: 'Summer', minFt: 60, weeks: 2, joy: 7, fame: 1, fees: 80_000, blurb: "Saint-Tropez, Cap d'Antibes and a berth in Port Hercule." },
  greece: { name: 'Greek islands', season: 'Summer', minFt: 60, weeks: 2, joy: 8, fame: 0, fees: 40_000, blurb: 'Mykonos, Santorini and quiet coves in the Cyclades.' },
  amalfi: { name: 'Amalfi Coast and Capri', season: 'Summer', minFt: 60, weeks: 1, joy: 7, fame: 1, fees: 60_000, blurb: 'Positano, Capri and lunch at Da Paolino.' },
  croatia: { name: 'Croatian coast', season: 'Summer', minFt: 50, weeks: 1, joy: 6, fame: 0, fees: 20_000, blurb: 'Hvar, Dubrovnik and a thousand islands.' },
  st_barts: { name: "New Year's in St. Barts", season: 'Winter', minFt: 100, weeks: 1, joy: 8, fame: 3, fees: 150_000, blurb: 'Gustavia harbor, the fireworks and every famous face you know.' },
  monaco_gp: { name: 'The Monaco Grand Prix', season: 'May', minFt: 100, weeks: 1, joy: 7, fame: 4, fees: 400_000, blurb: 'A front-row berth on the harbor while F1 cars scream past.' },
  maldives: { name: 'Maldives and Seychelles', season: 'Winter', minFt: 130, weeks: 3, joy: 9, fame: 1, fees: 120_000, blurb: 'Crossing the Indian Ocean to the bluest water on Earth.' },
  south_pacific: { name: 'Tahiti and Fiji', season: 'Winter', minFt: 150, weeks: 4, joy: 9, fame: 1, fees: 150_000, blurb: "Bora Bora's lagoon, then on to Fiji's outer islands." },
  antarctica: { name: 'Antarctic expedition', season: 'Southern summer', minFt: 200, weeks: 4, joy: 10, fame: 3, fees: 500_000, blurb: 'Penguins, glaciers and a helicopter landing on the ice.' },
}

export interface Route {
  name: string
  /** Great-circle distance in nautical miles. */
  nm: number
  joy: number
  blurb: string
}

export const ROUTES: Record<string, Route> = {
  hamptons: { name: 'Manhattan to the Hamptons', nm: 80, joy: 3, blurb: 'Skip the Long Island Expressway on a summer Friday.' },
  aspen: { name: 'Los Angeles to Aspen', nm: 680, joy: 4, blurb: "Land at one of the trickiest airports in the US, ski by lunch." },
  miami: { name: 'New York to Miami', nm: 950, joy: 3, blurb: 'Art Basel week, or a long weekend on South Beach.' },
  cabo: { name: 'Los Angeles to Cabo San Lucas', nm: 920, joy: 4, blurb: 'Tequila, whales and the arch at Land\'s End.' },
  la_ny: { name: 'New York to Los Angeles', nm: 2_150, joy: 2, blurb: 'Coast to coast for a meeting and home for dinner.' },
  hawaii: { name: 'Los Angeles to Maui', nm: 2_200, joy: 6, blurb: 'Five hours over open ocean to Kapalua.' },
  london: { name: 'New York to London', nm: 3_000, joy: 4, blurb: 'Farnborough, then a car into Mayfair.' },
  nice: { name: 'New York to Nice', nm: 3_400, joy: 6, blurb: 'Straight to the Riviera for the summer.' },
  dubai: { name: 'London to Dubai', nm: 3_000, joy: 4, blurb: 'Desert, deals and the Burj Al Arab.' },
  tokyo: { name: 'Los Angeles to Tokyo', nm: 4_750, joy: 6, blurb: 'Haneda, then omakase in Ginza.' },
  dubai_ny: { name: 'New York to Dubai', nm: 5_950, joy: 4, blurb: 'Nonstop needs a long-range jet.' },
  singapore: { name: 'London to Singapore', nm: 5_900, joy: 5, blurb: 'One of the longest business-jet runs there is.' },
  sydney: { name: 'Los Angeles to Sydney', nm: 6_500, joy: 7, blurb: 'Across the whole Pacific, Bondi by morning.' },
  hong_kong: { name: 'New York to Hong Kong', nm: 7_000, joy: 6, blurb: 'Over the pole, nearly sixteen hours.' },
}

/** Cruising speed in knots: jets, turboprops and pistons, helicopters. */
export function speedKn(i: LuxuryItem) {
  const specs = specsOf(i)
  if (isHelicopter(i)) return 130
  const m = /([\d,]+)\s*knots/.exec(specs)
  if (m) return Number(m[1].replace(/,/g, ''))
  if (/jet|Mach|range|Airliner|Super-midsize/i.test(specs)) return 460
  return /Turboprop|grass/i.test(specs) ? 290 : 180
}

/** Passenger seats, read from the specs. */
export function seatsOf(i: LuxuryItem): number {
  const m = /([\d,]+)(?: VIP)? seats/.exec(specsOf(i))
  return m ? Number(m[1].replace(/,/g, '')) : 4
}

/** Hours and cost of flying your own aircraft some distance and back. */
export function ownFlight(i: LuxuryItem, nm: number) {
  const range = rangeNm(i) * 0.9
  const stops = Math.max(0, Math.ceil(nm / range) - 1)
  const hours = Math.round((nm / speedKn(i) + stops * 1.2) * 10) / 10
  // Fuel, landing fees and handling: roughly a bigger jet burns more an hour.
  const cost = Math.round((hours * (1_500 + i.value * 0.00006) + 3_000 * (stops + 1)) / 100) * 100 * 2
  return { stops, hours, cost }
}

/** How many fuel stops a flight needs, and how long it takes. */
export function flightPlan(i: LuxuryItem, routeId: string) {
  const r = ROUTES[routeId]
  return r ? ownFlight(i, r.nm) : null
}

export function cruiseCost(i: LuxuryItem, cruiseId: string) {
  const c = CRUISES[cruiseId]
  if (!c) return 0
  // Fuel and provisioning run about half a percent of the boat's value a week, plus the fees.
  return Math.round((i.value * 0.005 * Math.max(0.3, c.weeks) + c.fees) / 100) * 100
}

/** One of your own craft, or one of your company's (then the company pays). */
function craftOf(s: GameState, itemId: string): { i: LuxuryItem; biz?: Business } | undefined {
  const i = s.lifestyle.items.find((x) => x.id === itemId)
  if (i) return { i }
  const c = findCompanyCraft(s, itemId)
  return c && { i: c.x, biz: c.b }
}

export function tripProblem(s: GameState, itemId: string, where: string): string | null {
  const c = craftOf(s, itemId)
  const i = c?.i
  const cash = c?.biz ? c.biz.cash : s.money
  if (!i || (!isBoat(i) && !isAircraft(i))) return 'Pick a boat or aircraft.'
  if (s.character.age < 16) return 'Too young.'
  if (isBoat(i)) {
    const c = CRUISES[where]
    if (!c) return 'Pick a cruise.'
    if (lengthFt(i) < c.minFt) return `Needs a boat of at least ${c.minFt} ft.`
    if (cash < cruiseCost(i, where)) return `Needs ${fmtMoney(cruiseCost(i, where))}.`
  } else {
    const p = flightPlan(i, where)
    if (!p) return 'Pick a route.'
    if (isHelicopter(i) && ROUTES[where].nm > rangeNm(i) * 2) return 'Too far for a helicopter.'
    if (cash < p.cost) return `Needs ${fmtMoney(p.cost)}.`
  }
  return null
}

/** Take a boat or aircraft somewhere. Time aboard keeps it off the charter market. */
export function takeTrip(s: GameState, rng: Rng, itemId: string, where: string): Outcome | null {
  if (tripProblem(s, itemId, where)) return null
  const { i, biz } = craftOf(s, itemId)!
  const crew = CREW_LEVELS[crewOf(i)]
  const yours = biz ? `${biz.name}'s` : 'your'
  const payNote = biz ? ` ${biz.name} paid; it counts as your taxable personal use.` : ''
  const use = (g: GameState, cost: number, weeks: number) => {
    if (biz) return billTrip(g, biz.id, cost)
    const x = g.lifestyle.items.find((y) => y.id === itemId)!
    x.usedWeeks = (x.usedWeeks ?? 0) + weeks
  }
  const company = s.family.some((r) => r.alive && (r.relation === 'spouse' || r.relation === 'partner')) ? ' with your partner' : ''
  if (isBoat(i)) {
    const c = CRUISES[where]
    const cost = cruiseCost(i, where)
    const big = lengthFt(i) >= 150
    const rough = rng.chance(0.08 * crew.incident)
    return {
      text: `You took ${yours} ${i.name} to ${c.name}${company}. ${c.blurb}${rough ? ' A storm cut a few days short and the crew earned their pay.' : ''} Fuel, berths and fees: ${fmtMoney(cost)}.${payNote}`,
      tone: rough ? 'neutral' : 'good',
      money: biz ? 0 : -cost,
      stats: { happiness: c.joy + crew.joy - (rough ? 3 : 0), health: 1 },
      apply: (g) => {
        use(g, cost, Math.max(0.3, c.weeks))
        g.renown.fame = clamp(g.renown.fame + c.fame + (big ? 1 : 0))
      },
    }
  }
  const r = ROUTES[where]
  const p = flightPlan(i, where)!
  return {
    text: `You flew ${yours} ${i.name}, ${r.name.toLowerCase()}${company}: ${p.hours} hours${p.stops ? ` with ${p.stops} fuel stop${p.stops > 1 ? 's' : ''}` : ' nonstop'}. ${r.blurb} Fuel and fees, there and back: ${fmtMoney(p.cost)}.${payNote}`,
    tone: 'good',
    money: biz ? 0 : -p.cost,
    stats: { happiness: Math.max(1, r.joy + crew.joy - p.stops) },
    apply: (g) => use(g, p.cost, p.hours / 20),
  }
}

// ---------- Charters ----------

/** Charter guests pay by the week for yachts and by the hour for jets. The broker takes a cut. */
export const BROKER_CUT = 0.2
export const WEEKLY_RATE = 0.009
export const HOURLY_RATE = 0.00022

/** Years since the last refit, or since it was built for you. */
export const sinceRefit = (s: GameState, i: LuxuryItem) => s.character.age - (i.refitAt ?? i.since)

/** How appealing it is to charter guests: crew, upkeep and how recently it was refitted. */
export function charterAppeal(s: GameState, i: LuxuryItem) {
  const age = sinceRefit(s, i)
  return CREW_LEVELS[crewOf(i)].charter * (age <= 3 ? 1.1 : age <= 8 ? 1 : age <= 12 ? 0.85 : 0.7)
}

/** A typical season's bookings: weeks for a yacht, flight hours for a jet. */
export function charterSeason(s: GameState, i: LuxuryItem) {
  const appeal = charterAppeal(s, i)
  const used = i.usedWeeks ?? 0
  if (isBoat(i)) {
    const units = Math.max(0, Math.round((12 * appeal - used * 0.5) * 10) / 10)
    const rate = Math.round(i.value * WEEKLY_RATE)
    return { unit: 'weeks', units, rate, gross: Math.round(units * rate), net: Math.round(units * rate * (1 - BROKER_CUT)) }
  }
  const units = Math.max(0, Math.round(380 * appeal - used * 10))
  const rate = Math.round(i.value * HOURLY_RATE)
  return { unit: 'hours', units, rate, gross: units * rate, net: Math.round(units * rate * (1 - BROKER_CUT)) }
}

/** One year of charters for an item: what you keep, and the wear. */
export function charterYear(s: GameState, rng: Rng, i: LuxuryItem, demand: number) {
  const season = charterSeason(s, i)
  const take = Math.round(season.net * demand * rng.float(0.75, 1.2))
  i.value = Math.round(i.value * (1 - 0.03 * CREW_LEVELS[crewOf(i)].wear))
  return take
}

// ---------- Refits ----------

export const REFIT = { cost: 0.08, lift: 0.06, every: 8 }

export function refitProblem(s: GameState, itemId: string): string | null {
  const i = s.lifestyle.items.find((x) => x.id === itemId)
  if (!i || (!isBoat(i) && !isAircraft(i)) || i.value < 1_000_000) return 'Only yachts and jets get refits.'
  if (sinceRefit(s, i) < 3) return 'Refitted recently.'
  if (s.money < Math.round(i.value * REFIT.cost)) return `Needs ${fmtMoney(Math.round(i.value * REFIT.cost))}.`
  return null
}

/** New interiors, paint and engines: costs about 8% of the value, adds some back and keeps charter guests coming. */
export function refit(s: GameState, itemId: string): Outcome | null {
  if (refitProblem(s, itemId)) return null
  const i = s.lifestyle.items.find((x) => x.id === itemId)!
  const cost = Math.round(i.value * REFIT.cost)
  return {
    text: `Your ${i.name} spent months in the ${isBoat(i) ? 'shipyard' : 'hangar'} for a refit: new interiors, paint and ${isBoat(i) ? 'engines serviced' : 'avionics'}. It cost ${fmtMoney(cost)} and charter guests will love it.`,
    tone: 'good',
    money: -cost,
    stats: { happiness: 2 },
    apply: (g) => {
      const x = g.lifestyle.items.find((y) => y.id === itemId)!
      x.value = Math.round(x.value * (1 + REFIT.lift))
      x.refitAt = g.character.age
    },
  }
}

// ---------- Yearly ----------

/** Crew drama and praise, and a fresh year of use. */
export function fleetTick(s: GameState, rng: Rng) {
  for (const i of s.lifestyle.items) {
    if (!isBoat(i) && !isAircraft(i)) continue
    if (hasCrew(i)) {
      const level = crewOf(i)
      if (level === 'lean' && rng.chance(0.15)) addLog(s, `Half the crew on your ${i.name} quit for better-paid jobs. The rest are run ragged.`, 'bad')
      else if (level === 'lean' && rng.chance(0.06)) {
        s.renown.image = clamp(s.renown.image - 3)
        addLog(s, `A former deckhand on your ${i.name} sold stories about you to a tabloid.`, 'bad')
      } else if (level === 'elite' && rng.chance(0.1)) {
        i.value = Math.round(i.value * 1.02)
        addLog(s, `The crew of your ${i.name} won a best-crew award${isBoat(i) ? ' at the Monaco Yacht Show' : ''}. Charter brokers took note.`, 'good')
      }
    }
    if (!i.charter && sinceRefit(s, i) >= 12 && i.value >= 1_000_000 && rng.chance(0.15)) addLog(s, `Your ${i.name} is showing its age. A refit would freshen it up.`, 'neutral')
    delete i.usedWeeks
  }
}

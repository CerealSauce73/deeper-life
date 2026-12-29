import { statusExtras } from './hooks'
import { bookJob, dealerCut } from './perks'
import { vampireProtection } from './vampire'
import { creditPremium } from './credit'
import { militiaProtection } from './underworld'
import { estateStatus } from './estates'
import { WORLD, worldRng, type Rng } from './rng'
import { netWorth } from './money'
import { comingProblem, makerPerks, noteCustomer, noteSale } from './world'
import { chiefWage } from './chief'
import { branchPerks, hasRealOffice, officeTick, workplace } from './offices'
import type { SecurityTier, ArtLot, PreownedListing, GameState, Lifestyle, LuxuryCategory, LuxuryItem, Outcome, StaffRole } from './types'
import { addLog, annuityPayment, aOrAn, clamp, fmtMoney, newId } from './util'

// ---------- Catalog ----------

export interface LuxuryDef {
  name: string
  /** The maker, shown above the model name. */
  make: string
  category: Exclude<LuxuryCategory, 'art'>
  /** Approximate US list price (MSRP) for a new base model; classics and collectibles use recent market prices. */
  price: number
  /** Headline specs: power, speed, range, seats. */
  specs: string
  blurb: string
  /** Average yearly change in value: cars lose value, classics and rare pieces gain. */
  drift: number
  /** How much the value swings year to year. */
  swing: number
  /** Yearly running cost as a share of value: fuel, docking, hangars, insurance. */
  upkeep: number
  /** Yearly wages for the captain, pilots or crew it needs. */
  crew: number
  /** Status points, which feed paparazzi, parties and the rich list. */
  status: number
  happiness: number
  looks?: number
  /** Fast enough to crash spectacularly. */
  fast?: boolean
}

type Spec = Omit<LuxuryDef, 'category' | 'drift' | 'swing' | 'upkeep' | 'crew'> & Partial<Pick<LuxuryDef, 'drift' | 'swing' | 'upkeep' | 'crew'>>

const car = (d: Spec): LuxuryDef => ({ category: 'car', drift: -0.12, swing: 0.04, upkeep: 0.05, crew: 0, ...d })
const classic = (d: Spec): LuxuryDef => car({ drift: 0.05, swing: 0.1, upkeep: 0.03, ...d })
const boat = (d: Spec): LuxuryDef => ({ category: 'boat', drift: -0.07, swing: 0.05, upkeep: 0.08, crew: 0, ...d })
const plane = (d: Spec): LuxuryDef => ({ category: 'plane', drift: -0.06, swing: 0.04, upkeep: 0.07, crew: 0, ...d })
const watch = (d: Spec): LuxuryDef => ({ category: 'watch', drift: 0.02, swing: 0.06, upkeep: 0.005, crew: 0, ...d })
const jewel = (d: Spec): LuxuryDef => ({ category: 'jewelry', drift: 0.02, swing: 0.06, upkeep: 0.01, crew: 0, ...d })
const wine = (d: Spec): LuxuryDef => ({ category: 'wine', drift: 0.05, swing: 0.08, upkeep: 0.01, crew: 0, ...d })

export const LUXURY: Record<string, LuxuryDef> = {
  // Cars
  toyota_camry: car({
    make: 'Toyota',
    name: 'Camry LE',
    price: 28_400,
    specs: '225 hp hybrid · 51 mpg',
    blurb: 'Reliable, sensible, forgettable.',
    drift: -0.1,
    upkeep: 0.1,
    status: 0,
    happiness: 1,
  }),
  ford_f150: car({
    make: 'Ford',
    name: 'F-150 XLT',
    price: 49_000,
    specs: '400 hp V6 · tows 13,000 lb',
    blurb: "America's best-selling truck.",
    drift: -0.09,
    upkeep: 0.08,
    status: 1,
    happiness: 2,
  }),
  tesla_model_3: car({
    make: 'Tesla',
    name: 'Model 3 Long Range',
    price: 47_500,
    specs: '0-60 in 4.2s · 363 mi range',
    blurb: 'Electric, quick and full of screens.',
    upkeep: 0.04,
    status: 1,
    happiness: 2,
  }),
  bmw_m3: car({
    make: 'BMW',
    name: 'M3 Competition',
    price: 81_000,
    specs: '503 hp · 0-60 in 3.8s',
    blurb: 'A family sedan that thinks it is a race car.',
    status: 3,
    happiness: 4,
    fast: true,
  }),
  escalade: car({
    make: 'Cadillac',
    name: 'Escalade',
    price: 87_000,
    specs: '420 hp V8 · seats 7',
    blurb: 'Big, black and impossible to miss.',
    status: 3,
    happiness: 3,
  }),
  range_rover: car({
    make: 'Land Rover',
    name: 'Range Rover SE',
    price: 109_000,
    specs: '395 hp · air suspension',
    blurb: 'Goes anywhere, mostly to the country club.',
    drift: -0.15,
    status: 4,
    happiness: 3,
  }),
  porsche_911: car({
    make: 'Porsche',
    name: '911 Carrera',
    price: 122_000,
    specs: '388 hp · 0-60 in 3.9s',
    blurb: 'The sports car everyone else is measured against.',
    drift: -0.07,
    status: 5,
    happiness: 5,
    looks: 1,
    fast: true,
  }),
  s_class: car({
    make: 'Mercedes-Benz',
    name: 'S 580 4MATIC',
    price: 128_000,
    specs: '496 hp V8 · massage seats',
    blurb: 'The back seat is the best seat.',
    drift: -0.15,
    status: 4,
    happiness: 3,
  }),
  armored_escalade: car({
    make: 'Cadillac',
    name: 'Armored Escalade (B6)',
    price: 350_000,
    specs: 'Stops rifle rounds · run-flat tires',
    blurb: 'For the nervous billionaire.',
    drift: -0.1,
    upkeep: 0.04,
    status: 4,
    happiness: 1,
  }),
  bentley_gt: car({
    make: 'Bentley',
    name: 'Continental GT Speed',
    price: 300_000,
    specs: '771 hp hybrid V8 · 208 mph',
    blurb: 'Handstitched leather and a wall of torque.',
    status: 7,
    happiness: 5,
    looks: 1,
    fast: true,
  }),
  mclaren_750s: car({
    make: 'McLaren',
    name: '750S',
    price: 330_000,
    specs: '740 hp · 0-60 in 2.7s · 206 mph',
    blurb: 'A carbon-fiber missile.',
    drift: -0.1,
    status: 8,
    happiness: 6,
    looks: 2,
    fast: true,
  }),
  ferrari_296: car({
    make: 'Ferrari',
    name: '296 GTB',
    price: 342_000,
    specs: '819 hp hybrid V6 · 0-60 in 2.9s',
    blurb: 'The prancing horse turns every head.',
    drift: -0.08,
    status: 9,
    happiness: 6,
    looks: 2,
    fast: true,
  }),
  cullinan: car({
    make: 'Rolls-Royce',
    name: 'Cullinan',
    price: 350_000,
    specs: '563 hp V12 · starlight headliner',
    blurb: 'An SUV with a butler built in.',
    drift: -0.12,
    status: 9,
    happiness: 5,
  }),
  phantom: car({
    make: 'Rolls-Royce',
    name: 'Phantom',
    price: 475_000,
    specs: '563 hp V12 · coach doors',
    blurb: 'The most expensive way to arrive quietly.',
    drift: -0.12,
    status: 11,
    happiness: 5,
  }),
  sf90: car({
    make: 'Ferrari',
    name: 'SF90 Stradale',
    price: 524_000,
    specs: '986 hp plug-in hybrid · 211 mph',
    blurb: "Ferrari's most powerful road car of its era.",
    drift: -0.06,
    status: 12,
    happiness: 6,
    looks: 2,
    fast: true,
  }),
  revuelto: car({
    make: 'Lamborghini',
    name: 'Revuelto',
    price: 608_000,
    specs: '1,001 hp V12 hybrid · 217 mph',
    blurb: 'Scissor doors and a V12 howl.',
    drift: -0.06,
    status: 13,
    happiness: 7,
    looks: 2,
    fast: true,
  }),
  utopia: car({
    make: 'Pagani',
    name: 'Utopia',
    price: 2_200_000,
    specs: '852 hp V12 · manual gearbox',
    blurb: 'Hand-built in Italy. Only 99 coupes.',
    drift: 0.03,
    swing: 0.1,
    upkeep: 0.03,
    status: 17,
    happiness: 7,
    looks: 2,
    fast: true,
  }),
  jesko: car({
    make: 'Koenigsegg',
    name: 'Jesko',
    price: 3_000_000,
    specs: '1,600 hp on E85 · 0-60 in 2.5s',
    blurb: 'Swedish engineering at its most unhinged.',
    drift: 0.02,
    swing: 0.1,
    upkeep: 0.03,
    status: 18,
    happiness: 7,
    looks: 2,
    fast: true,
  }),
  tourbillon: car({
    make: 'Bugatti',
    name: 'Tourbillon',
    price: 4_100_000,
    specs: '1,775 hp V16 hybrid · 236 mph',
    blurb: 'A Swiss watch with wheels. 250 will be made.',
    drift: 0.02,
    swing: 0.1,
    upkeep: 0.03,
    status: 20,
    happiness: 8,
    looks: 2,
    fast: true,
  }),
  honda_civic: car({
    make: 'Honda',
    name: 'Civic Sport',
    price: 27_000,
    specs: '180 hp · 36 mpg',
    blurb: 'The first car of a million teenagers.',
    drift: -0.09,
    upkeep: 0.1,
    status: 0,
    happiness: 1,
  }),
  mustang_gt: car({
    make: 'Ford',
    name: 'Mustang GT',
    price: 46_000,
    specs: '480 hp V8 · manual available',
    blurb: 'An American pony car with a big voice.',
    status: 2,
    happiness: 4,
    fast: true,
  }),
  jeep_wrangler: car({
    make: 'Jeep',
    name: 'Wrangler Rubicon',
    price: 50_000,
    specs: '4x4 · removable doors and roof',
    blurb: 'Built for mud, sand and summer.',
    drift: -0.08,
    upkeep: 0.07,
    status: 1,
    happiness: 3,
  }),
  corvette: car({
    make: 'Chevrolet',
    name: 'Corvette Stingray',
    price: 70_000,
    specs: '495 hp V8 · 0-60 in 2.9s',
    blurb: 'Supercar speed at a sports car price.',
    status: 3,
    happiness: 5,
    fast: true,
  }),
  rivian_r1s: car({
    make: 'Rivian',
    name: 'R1S Quad',
    price: 78_000,
    specs: '1,025 hp electric · seats 7',
    blurb: 'An electric SUV that can climb mountains.',
    drift: -0.15,
    upkeep: 0.04,
    status: 2,
    happiness: 3,
  }),
  model_s_plaid: car({
    make: 'Tesla',
    name: 'Model S Plaid',
    price: 95_000,
    specs: '1,020 hp · 0-60 in 2.0s',
    blurb: 'A family sedan that beats supercars off the line.',
    drift: -0.15,
    upkeep: 0.04,
    status: 3,
    happiness: 4,
    fast: true,
  }),
  g63: car({
    make: 'Mercedes-AMG',
    name: 'G 63',
    price: 185_000,
    specs: '577 hp V8 · three locking differentials',
    blurb: 'The boxy icon of rappers and royals.',
    drift: -0.08,
    status: 6,
    happiness: 4,
  }),
  maybach_s680: car({
    make: 'Mercedes-Maybach',
    name: 'S 680',
    price: 230_000,
    specs: '621 hp V12 · reclining rear seats',
    blurb: 'Champagne flutes in the back.',
    drift: -0.16,
    status: 7,
    happiness: 4,
  }),
  urus: car({
    make: 'Lamborghini',
    name: 'Urus SE',
    price: 258_000,
    specs: '789 hp hybrid V8 · 194 mph',
    blurb: 'A Lamborghini you can take to soccer practice.',
    drift: -0.1,
    status: 8,
    happiness: 5,
    looks: 1,
    fast: true,
  }),
  purosangue: car({
    make: 'Ferrari',
    name: 'Purosangue',
    price: 400_000,
    specs: '715 hp V12 · four doors',
    blurb: "Ferrari's first four-door. The waiting list is long.",
    drift: 0,
    status: 11,
    happiness: 6,
    looks: 1,
    fast: true,
  }),
  vanquish: car({
    make: 'Aston Martin',
    name: 'Vanquish',
    price: 420_000,
    specs: '824 hp V12 · 214 mph',
    blurb: 'The car of a certain British spy.',
    drift: -0.1,
    status: 10,
    happiness: 6,
    looks: 2,
    fast: true,
  }),
  mclaren_w1: car({
    make: 'McLaren',
    name: 'W1',
    price: 2_100_000,
    specs: '1,258 hp hybrid · 217 mph · 399 made',
    blurb: "McLaren's hypercar, successor to the P1.",
    drift: 0.03,
    swing: 0.1,
    upkeep: 0.03,
    status: 17,
    happiness: 7,
    looks: 2,
    fast: true,
  }),
  nevera: car({
    make: 'Rimac',
    name: 'Nevera',
    price: 2_200_000,
    specs: '1,914 hp electric · 0-60 in 1.7s',
    blurb: 'The quickest-accelerating production car.',
    drift: -0.03,
    swing: 0.1,
    upkeep: 0.03,
    status: 16,
    happiness: 7,
    looks: 2,
    fast: true,
  }),
  ferrari_f80: car({
    make: 'Ferrari',
    name: 'F80',
    price: 3_900_000,
    specs: '1,184 hp hybrid V6 · 799 made',
    blurb: "Ferrari's flagship hypercar. Offered only to its best customers.",
    drift: 0.04,
    swing: 0.1,
    upkeep: 0.03,
    status: 19,
    happiness: 8,
    looks: 2,
    fast: true,
  }),
  hemi_cuda: classic({
    make: 'Plymouth',
    name: '1970 Hemi Cuda',
    price: 150_000,
    specs: '425 hp 426 Hemi V8 · classic',
    blurb: 'Muscle-car royalty.',
    status: 5,
    happiness: 5,
  }),
  gullwing: classic({
    make: 'Mercedes-Benz',
    name: '1955 300 SL Gullwing',
    price: 1_600_000,
    specs: '215 hp · upward-opening doors',
    blurb: 'The original supercar.',
    status: 14,
    happiness: 6,
  }),
  shelby_gt500: classic({
    make: 'Ford',
    name: '1967 Shelby GT500',
    price: 200_000,
    specs: '355 hp 428 V8 · classic',
    blurb: 'A muscle-car legend. Classics tend to gain value.',
    status: 6,
    happiness: 5,
  }),
  ferrari_250_gto: classic({
    make: 'Ferrari',
    name: '1962 250 GTO',
    price: 50_000_000,
    specs: '296 hp V12 · 36 ever made',
    blurb: 'The most valuable car in the world.',
    status: 30,
    happiness: 8,
  }),
  // Boats
  sea_doo: boat({
    make: 'Sea-Doo',
    name: 'GTX Limited 300',
    price: 22_000,
    specs: '300 hp jet ski · 3 riders',
    blurb: 'Summer fun on the lake.',
    drift: -0.1,
    upkeep: 0.08,
    status: 1,
    happiness: 3,
  }),
  mastercraft_x24: boat({
    make: 'MasterCraft',
    name: 'X24',
    price: 250_000,
    specs: '24 ft wake boat · 16 people',
    blurb: 'Wakeboarding weekends with friends.',
    drift: -0.1,
    status: 3,
    happiness: 5,
  }),
  beneteau_46: boat({
    make: 'Beneteau',
    name: 'Oceanis 46.1',
    price: 600_000,
    specs: '46 ft sailing yacht · 3 cabins',
    blurb: 'Wind, water and quiet.',
    status: 5,
    happiness: 6,
  }),
  boston_whaler: boat({
    make: 'Boston Whaler',
    name: '380 Realm',
    price: 1_200_000,
    specs: '38 ft · triple 350 hp outboards',
    blurb: 'Fast, unsinkable and comfortable offshore.',
    status: 6,
    happiness: 5,
  }),
  sunseeker_68: boat({
    make: 'Sunseeker',
    name: 'Manhattan 68',
    price: 5_000_000,
    specs: '68 ft motor yacht · 4 cabins · captain',
    blurb: 'Weekends in Monaco, a captain at the helm.',
    crew: 300_000,
    status: 12,
    happiness: 7,
  }),
  azimut_grande: boat({
    make: 'Azimut',
    name: 'Grande 27 Metri',
    price: 15_000_000,
    specs: '89 ft · 5 cabins · crew of 5',
    blurb: 'Italian style on the open sea.',
    crew: 900_000,
    status: 18,
    happiness: 7,
  }),
  benetti_oasis: boat({
    make: 'Benetti',
    name: 'Oasis 40M',
    price: 30_000_000,
    specs: '131 ft superyacht · beach club · crew of 9',
    blurb: 'A folding beach club at the stern.',
    crew: 2_000_000,
    status: 25,
    happiness: 8,
  }),
  lurssen_100: boat({
    make: 'Lürssen',
    name: '100m custom superyacht',
    price: 300_000_000,
    specs: '328 ft · helipad · pool · crew of 40',
    blurb: 'A floating palace for the very top of the rich list.',
    crew: 12_000_000,
    upkeep: 0.06,
    status: 45,
    happiness: 10,
  }),
  yamaha_255: boat({
    make: 'Yamaha',
    name: '255 FSH Sport',
    price: 85_000,
    specs: '25 ft · twin jet drives',
    blurb: 'Fishing in the morning, tubing in the afternoon.',
    drift: -0.09,
    status: 2,
    happiness: 4,
  }),
  bennington_qx: boat({
    make: 'Bennington',
    name: '25 QX pontoon',
    price: 130_000,
    specs: '25 ft · 14 people · 450 hp',
    blurb: 'A floating living room for the lake.',
    drift: -0.09,
    status: 2,
    happiness: 5,
  }),
  lagoon_46: boat({
    make: 'Lagoon',
    name: '46 catamaran',
    price: 900_000,
    specs: '46 ft sailing catamaran · 4 cabins',
    blurb: 'Island hopping without the rocking.',
    status: 6,
    happiness: 6,
  }),
  riva_dolceriva: boat({
    make: 'Riva',
    name: 'Dolceriva',
    price: 1_800_000,
    specs: '33 ft mahogany runabout',
    blurb: 'The boat in every Riviera postcard.',
    drift: -0.04,
    status: 9,
    happiness: 6,
    looks: 1,
  }),
  swan_65: boat({
    make: 'Nautor Swan',
    name: 'Swan 65',
    price: 6_000_000,
    specs: '65 ft bluewater sailing yacht · crew of 2',
    blurb: 'Built to race across oceans in comfort.',
    crew: 200_000,
    status: 12,
    happiness: 7,
  }),
  princess_y85: boat({
    make: 'Princess',
    name: 'Y85',
    price: 8_000_000,
    specs: '85 ft motor yacht · 5 cabins · crew of 4',
    blurb: 'British-built, fast and plush.',
    crew: 500_000,
    status: 15,
    happiness: 7,
  }),
  sanlorenzo_sx112: boat({
    make: 'Sanlorenzo',
    name: 'SX112',
    price: 20_000_000,
    specs: '112 ft crossover · huge open stern · crew of 6',
    blurb: 'A loft-style yacht with a beach at the back.',
    crew: 1_200_000,
    status: 21,
    happiness: 8,
  }),
  feadship_75: boat({
    make: 'Feadship',
    name: '75m custom superyacht',
    price: 180_000_000,
    specs: '246 ft · cinema · spa · crew of 28',
    blurb: 'Dutch craftsmanship, built to your plans.',
    crew: 8_000_000,
    upkeep: 0.06,
    status: 40,
    happiness: 9,
  }),
  oceanco_110: boat({
    make: 'Oceanco',
    name: '110m gigayacht',
    price: 450_000_000,
    specs: '361 ft · two helipads · submarine bay · crew of 50',
    blurb: 'One of the largest private yachts on Earth.',
    crew: 16_000_000,
    upkeep: 0.06,
    status: 50,
    happiness: 10,
  }),
  // Planes
  cessna_172: plane({
    make: 'Cessna',
    name: '172 Skyhawk',
    price: 475_000,
    specs: '4 seats · 640 nm range',
    blurb: 'Learn to fly in the plane everyone learns in.',
    upkeep: 0.08,
    status: 3,
    happiness: 4,
  }),
  robinson_r44: plane({
    make: 'Robinson',
    name: 'R44 Raven II',
    price: 550_000,
    specs: '4-seat helicopter · 300 nm range',
    blurb: 'Fly yourself over the traffic.',
    upkeep: 0.1,
    status: 5,
    happiness: 4,
  }),
  cirrus_sr22: plane({
    make: 'Cirrus',
    name: 'SR22T',
    price: 1_000_000,
    specs: '5 seats · 1,000 nm · built-in parachute',
    blurb: 'Flies itself home if you pass out.',
    status: 5,
    happiness: 5,
  }),
  airbus_h130: plane({
    make: 'Airbus',
    name: 'H130 helicopter',
    price: 3_500_000,
    specs: '7 seats · quietest in its class',
    blurb: 'Land on the roof of your office.',
    crew: 250_000,
    status: 10,
    happiness: 4,
  }),
  pilatus_pc12: plane({
    make: 'Pilatus',
    name: 'PC-12 NGX',
    price: 6_000_000,
    specs: '9 seats · 1,800 nm · lands on grass',
    blurb: 'The Swiss army knife of private planes.',
    crew: 300_000,
    status: 10,
    happiness: 5,
  }),
  hondajet: plane({
    make: 'Honda',
    name: 'HondaJet Elite II',
    price: 7_000_000,
    specs: 'Light jet · 6 seats · 1,547 nm',
    blurb: 'Your first private jet.',
    crew: 400_000,
    status: 14,
    happiness: 5,
  }),
  citation_cj4: plane({
    make: 'Cessna',
    name: 'Citation CJ4 Gen2',
    price: 11_000_000,
    specs: 'Light jet · 10 seats · 2,165 nm',
    blurb: 'Coast to coast with one stop.',
    crew: 500_000,
    status: 16,
    happiness: 5,
  }),
  challenger_3500: plane({
    make: 'Bombardier',
    name: 'Challenger 3500',
    price: 27_000_000,
    specs: 'Super-midsize · 10 seats · 3,400 nm',
    blurb: 'New York to Los Angeles nonstop, in a lie-flat seat.',
    crew: 900_000,
    status: 22,
    happiness: 6,
  }),
  g700: plane({
    make: 'Gulfstream',
    name: 'G700',
    price: 78_000_000,
    specs: 'Ultra-long-range · 19 seats · 7,750 nm',
    blurb: 'New York to Tokyo without stopping. A real bedroom.',
    crew: 1_800_000,
    status: 32,
    happiness: 7,
  }),
  global_8000: plane({
    make: 'Bombardier',
    name: 'Global 8000',
    price: 78_000_000,
    specs: 'Mach 0.94 · 19 seats · 8,000 nm',
    blurb: 'The fastest business jet in the sky.',
    crew: 1_800_000,
    status: 32,
    happiness: 7,
  }),
  bbj_max: plane({
    make: 'Boeing',
    name: 'BBJ 737 MAX',
    price: 120_000_000,
    specs: 'Airliner · 50 seats · 7,000 nm · master suite',
    blurb: 'Your own airliner, with a shower.',
    crew: 3_000_000,
    status: 40,
    happiness: 8,
  }),
  bell_505: plane({
    make: 'Bell',
    name: '505 Jet Ranger X',
    price: 1_400_000,
    specs: '5-seat turbine helicopter · 300 nm',
    blurb: 'A modern take on a classic helicopter.',
    upkeep: 0.09,
    status: 6,
    happiness: 4,
  }),
  vision_jet: plane({
    make: 'Cirrus',
    name: 'Vision Jet G2+',
    price: 3_500_000,
    specs: 'Single-engine jet · 7 seats · parachute',
    blurb: 'The jet you can fly yourself.',
    status: 9,
    happiness: 6,
  }),
  piper_m600: plane({
    make: 'Piper',
    name: 'M600/SLS',
    price: 3_800_000,
    specs: 'Turboprop · 6 seats · lands itself in an emergency',
    blurb: 'Pressurized and quick.',
    status: 8,
    happiness: 5,
  }),
  tbm_960: plane({
    make: 'Daher',
    name: 'TBM 960',
    price: 5_000_000,
    specs: '330 knots · 6 seats',
    blurb: 'The fastest single-engine turboprop.',
    status: 10,
    happiness: 6,
  }),
  phenom_300: plane({
    make: 'Embraer',
    name: 'Phenom 300E',
    price: 11_500_000,
    specs: 'Light jet · 10 seats · 2,010 nm',
    blurb: 'The best-selling light jet for years running.',
    crew: 500_000,
    status: 16,
    happiness: 5,
  }),
  aw139: plane({
    make: 'Leonardo',
    name: 'AW139 VIP',
    price: 15_000_000,
    specs: 'Twin-engine helicopter · 8 VIP seats',
    blurb: 'The helicopter heads of state use.',
    crew: 600_000,
    status: 18,
    happiness: 5,
  }),
  praetor_600: plane({
    make: 'Embraer',
    name: 'Praetor 600',
    price: 22_000_000,
    specs: 'Super-midsize · 12 seats · 4,018 nm',
    blurb: 'Coast to coast and then some.',
    crew: 800_000,
    status: 20,
    happiness: 6,
  }),
  g280: plane({
    make: 'Gulfstream',
    name: 'G280',
    price: 25_000_000,
    specs: 'Super-midsize · 10 seats · 3,600 nm',
    blurb: 'An entry ticket to the Gulfstream club.',
    crew: 800_000,
    status: 22,
    happiness: 6,
  }),
  falcon_10x: plane({
    make: 'Dassault',
    name: 'Falcon 10X',
    price: 75_000_000,
    specs: 'Ultra-long-range · widest cabin · 7,500 nm',
    blurb: 'A French flagship with the roomiest cabin of any business jet.',
    crew: 1_800_000,
    status: 32,
    happiness: 7,
  }),
  bbj_787: plane({
    make: 'Boeing',
    name: 'BBJ 787-9',
    price: 250_000_000,
    specs: 'Widebody · 8,000 nm · bedroom, office and lounge',
    blurb: 'A flying mansion. A handful exist.',
    crew: 6_000_000,
    upkeep: 0.05,
    status: 50,
    happiness: 9,
  }),
  // Watches
  speedmaster: watch({
    make: 'Omega',
    name: 'Speedmaster Moonwatch',
    price: 8_000,
    specs: 'Manual-wind chronograph',
    blurb: 'The watch that went to the moon.',
    status: 1,
    happiness: 2,
    looks: 1,
  }),
  submariner: watch({
    make: 'Rolex',
    name: 'Submariner Date',
    price: 11_000,
    specs: 'Steel · 300 m water resistance',
    blurb: 'The classic. Holds its value.',
    drift: 0.03,
    status: 2,
    happiness: 2,
    looks: 1,
  }),
  royal_oak: watch({
    make: 'Audemars Piguet',
    name: 'Royal Oak 15510',
    price: 30_000,
    specs: 'Steel · integrated bracelet',
    blurb: 'The original luxury sports watch.',
    drift: 0.04,
    status: 3,
    happiness: 2,
    looks: 1,
  }),
  nautilus: watch({
    make: 'Patek Philippe',
    name: 'Nautilus 5811',
    price: 70_000,
    specs: 'White gold · automatic',
    blurb: 'The waiting list is years long. Resale is much higher.',
    drift: 0.06,
    swing: 0.1,
    status: 4,
    happiness: 3,
    looks: 1,
  }),
  rm_11: watch({
    make: 'Richard Mille',
    name: 'RM 11-03',
    price: 300_000,
    specs: 'Titanium flyback chronograph',
    blurb: 'Worn by athletes and billionaires.',
    drift: 0.04,
    swing: 0.1,
    status: 6,
    happiness: 3,
    looks: 1,
  }),
  grandmaster: watch({
    make: 'Patek Philippe',
    name: 'Grandmaster Chime',
    price: 3_000_000,
    specs: '20 complications · reversible case',
    blurb: 'One of the most complicated watches ever made.',
    drift: 0.05,
    swing: 0.12,
    status: 12,
    happiness: 3,
    looks: 1,
  }),
  // Jewelry
  love_bracelet: jewel({
    make: 'Cartier',
    name: 'Love bracelet',
    price: 7_000,
    specs: '18k gold · screwdriver included',
    blurb: 'An icon since 1969.',
    status: 1,
    happiness: 2,
    looks: 1,
  }),
  tiffany_necklace: jewel({
    make: 'Tiffany & Co.',
    name: 'Diamond necklace',
    price: 80_000,
    specs: '5 carats · platinum',
    blurb: 'Sparkles in every photo.',
    status: 3,
    happiness: 2,
    looks: 2,
  }),
  pink_diamond: jewel({
    make: 'Rare stone',
    name: 'Pink diamond ring',
    price: 1_500_000,
    specs: '2 carats · fancy vivid pink',
    blurb: 'Fewer than a hundred like it exist.',
    drift: 0.04,
    swing: 0.08,
    status: 8,
    happiness: 2,
    looks: 2,
  }),
  // More watches and jewelry
  seiko_presage: watch({
    make: 'Seiko',
    name: 'Presage Cocktail Time',
    price: 450,
    specs: 'Automatic · textured dial',
    blurb: 'Fine watchmaking for the price of dinner out.',
    drift: -0.02,
    swing: 0.04,
    status: 0,
    happiness: 1,
    looks: 1,
  }),
  seiko_prospex: watch({
    make: 'Seiko',
    name: 'Prospex Alpinist',
    price: 750,
    specs: 'Automatic · compass bezel',
    blurb: 'A cult favorite with hikers.',
    drift: -0.02,
    swing: 0.04,
    status: 0,
    happiness: 1,
    looks: 1,
  }),
  tissot_prx: watch({
    make: 'Tissot',
    name: 'PRX Powermatic 80',
    price: 725,
    specs: 'Steel · 80-hour reserve',
    blurb: 'The budget Royal Oak lookalike everyone owns.',
    drift: -0.03,
    swing: 0.04,
    status: 0,
    happiness: 1,
    looks: 1,
  }),
  tag_carrera: watch({
    make: 'TAG Heuer',
    name: 'Carrera Chronograph',
    price: 6450,
    specs: 'Automatic chronograph · 42 mm',
    blurb: 'Born on the race track.',
    drift: -0.03,
    swing: 0.05,
    status: 1,
    happiness: 2,
    looks: 1,
  }),
  tag_monaco: watch({
    make: 'TAG Heuer',
    name: 'Monaco',
    price: 7750,
    specs: 'Square case · blue dial',
    blurb: 'The watch Steve McQueen wore in Le Mans.',
    drift: 0.0,
    swing: 0.05,
    status: 2,
    happiness: 2,
    looks: 1,
  }),
  tudor_bb58: watch({
    make: 'Tudor',
    name: 'Black Bay 58',
    price: 4200,
    specs: 'Steel · 200 m dive watch',
    blurb: 'Rolex quality at a Tudor price.',
    drift: 0.0,
    swing: 0.05,
    status: 1,
    happiness: 1,
    looks: 1,
  }),
  tudor_pelagos: watch({
    make: 'Tudor',
    name: 'Pelagos 39',
    price: 4900,
    specs: 'Titanium · 200 m',
    blurb: 'Light, tough and understated.',
    drift: 0.0,
    swing: 0.05,
    status: 1,
    happiness: 1,
    looks: 1,
  }),
  omega_seamaster: watch({
    make: 'Omega',
    name: 'Seamaster Diver 300M',
    price: 6000,
    specs: 'Steel · ceramic bezel',
    blurb: "James Bond's watch.",
    drift: 0.0,
    swing: 0.05,
    status: 1,
    happiness: 2,
    looks: 1,
  }),
  omega_aqua_terra: watch({
    make: 'Omega',
    name: 'Seamaster Aqua Terra',
    price: 6900,
    specs: 'Steel · teak dial',
    blurb: 'A dress watch that can swim.',
    drift: 0.0,
    swing: 0.05,
    status: 2,
    happiness: 2,
    looks: 1,
  }),
  omega_constellation: watch({
    make: 'Omega',
    name: 'Constellation Gold',
    price: 29000,
    specs: '18k gold · claws on the bezel',
    blurb: 'Old-school glamour.',
    drift: 0.0,
    swing: 0.05,
    status: 4,
    happiness: 2,
    looks: 1,
  }),
  grand_seiko_snowflake: watch({
    make: 'Grand Seiko',
    name: 'Snowflake SBGA211',
    price: 6200,
    specs: 'Titanium · Spring Drive',
    blurb: 'A dial like fresh snow.',
    drift: 0.01,
    swing: 0.05,
    status: 1,
    happiness: 2,
    looks: 1,
  }),
  breitling_navitimer: watch({
    make: 'Breitling',
    name: 'Navitimer B01',
    price: 9700,
    specs: 'Slide-rule bezel chronograph',
    blurb: "A pilot's calculator on your wrist.",
    drift: -0.01,
    swing: 0.05,
    status: 2,
    happiness: 2,
    looks: 1,
  }),
  iwc_portugieser: watch({
    make: 'IWC',
    name: 'Portugieser Chronograph',
    price: 8900,
    specs: 'Steel · 41 mm',
    blurb: 'Clean, classic, Swiss.',
    drift: 0.0,
    swing: 0.05,
    status: 2,
    happiness: 2,
    looks: 1,
  }),
  iwc_big_pilot: watch({
    make: 'IWC',
    name: "Big Pilot's Watch 43",
    price: 13200,
    specs: 'Steel · onion crown',
    blurb: 'Built for cockpits.',
    drift: 0.0,
    swing: 0.05,
    status: 3,
    happiness: 2,
    looks: 1,
  }),
  cartier_santos: watch({
    make: 'Cartier',
    name: 'Santos de Cartier',
    price: 8000,
    specs: 'Steel · quick-swap bracelet',
    blurb: 'The first wristwatch made for a man, in 1904.',
    drift: 0.02,
    swing: 0.05,
    status: 2,
    happiness: 2,
    looks: 1,
  }),
  cartier_tank: watch({
    make: 'Cartier',
    name: 'Tank Louis Cartier',
    price: 13900,
    specs: '18k gold · leather strap',
    blurb: 'Worn by Jackie Kennedy and Andy Warhol.',
    drift: 0.02,
    swing: 0.05,
    status: 3,
    happiness: 2,
    looks: 1,
  }),
  panerai_luminor: watch({
    make: 'Panerai',
    name: 'Luminor Marina',
    price: 9300,
    specs: 'Steel · crown guard',
    blurb: 'Made for Italian navy divers.',
    drift: -0.01,
    swing: 0.05,
    status: 2,
    happiness: 2,
    looks: 1,
  }),
  rolex_explorer: watch({
    make: 'Rolex',
    name: 'Explorer 36',
    price: 7700,
    specs: 'Steel · 3-6-9 dial',
    blurb: 'The watch that climbed Everest.',
    drift: 0.03,
    swing: 0.05,
    status: 2,
    happiness: 2,
    looks: 1,
  }),
  rolex_datejust: watch({
    make: 'Rolex',
    name: 'Datejust 41',
    price: 10000,
    specs: 'Steel and white gold · fluted bezel',
    blurb: 'The everyday Rolex.',
    drift: 0.02,
    swing: 0.05,
    status: 2,
    happiness: 2,
    looks: 1,
  }),
  rolex_gmt: watch({
    make: 'Rolex',
    name: 'GMT-Master II "Pepsi"',
    price: 11000,
    specs: 'Steel · red-and-blue bezel',
    blurb: 'Two time zones, endless waiting list.',
    drift: 0.04,
    swing: 0.08,
    status: 2,
    happiness: 2,
    looks: 1,
  }),
  rolex_daytona: watch({
    make: 'Rolex',
    name: 'Cosmograph Daytona',
    price: 16000,
    specs: 'Steel · ceramic bezel',
    blurb: 'The hardest Rolex to buy at list price.',
    drift: 0.05,
    swing: 0.1,
    status: 3,
    happiness: 2,
    looks: 1,
  }),
  rolex_day_date: watch({
    make: 'Rolex',
    name: 'Day-Date 40 "President"',
    price: 41000,
    specs: '18k gold · President bracelet',
    blurb: 'The watch of presidents.',
    drift: 0.02,
    swing: 0.06,
    status: 4,
    happiness: 2,
    looks: 1,
  }),
  jlc_reverso: watch({
    make: 'Jaeger-LeCoultre',
    name: 'Reverso Tribute',
    price: 9900,
    specs: 'Flip-over case',
    blurb: 'Designed to survive polo matches.',
    drift: 0.0,
    swing: 0.05,
    status: 2,
    happiness: 2,
    looks: 1,
  }),
  jlc_master: watch({
    make: 'Jaeger-LeCoultre',
    name: 'Master Grande Tradition Tourbillon',
    price: 120000,
    specs: 'Tourbillon · perpetual calendar',
    blurb: "A watchmaker's watchmaker.",
    drift: 0.0,
    swing: 0.06,
    status: 6,
    happiness: 2,
    looks: 1,
  }),
  hublot_big_bang: watch({
    make: 'Hublot',
    name: 'Big Bang Unico',
    price: 23000,
    specs: 'Ceramic · skeleton dial',
    blurb: 'Loud, heavy, unmistakable.',
    drift: -0.03,
    swing: 0.06,
    status: 3,
    happiness: 2,
    looks: 1,
  }),
  vc_overseas: watch({
    make: 'Vacheron Constantin',
    name: 'Overseas',
    price: 28000,
    specs: 'Steel · Maltese cross bracelet',
    blurb: 'One of the holy trinity of watchmakers.',
    drift: 0.03,
    swing: 0.06,
    status: 4,
    happiness: 2,
    looks: 1,
  }),
  vc_patrimony: watch({
    make: 'Vacheron Constantin',
    name: 'Patrimony',
    price: 27000,
    specs: '18k gold · 40 mm',
    blurb: 'Pure, thin elegance.',
    drift: 0.01,
    swing: 0.05,
    status: 4,
    happiness: 2,
    looks: 1,
  }),
  vc_berkley: watch({
    make: 'Vacheron Constantin',
    name: 'Berkley Grand Complication',
    price: 10000000,
    specs: '63 complications · one of a kind',
    blurb: 'The most complicated watch ever made.',
    drift: 0.04,
    swing: 0.12,
    status: 13,
    happiness: 2,
    looks: 1,
  }),
  ap_offshore: watch({
    make: 'Audemars Piguet',
    name: 'Royal Oak Offshore',
    price: 38000,
    specs: 'Steel · 43 mm chronograph',
    blurb: 'The beefy Royal Oak.',
    drift: 0.02,
    swing: 0.06,
    status: 4,
    happiness: 2,
    looks: 1,
  }),
  ap_royal_oak_perpetual: watch({
    make: 'Audemars Piguet',
    name: 'Royal Oak Perpetual Calendar',
    price: 160000,
    specs: 'Black ceramic',
    blurb: 'A full calendar that knows leap years.',
    drift: 0.04,
    swing: 0.08,
    status: 7,
    happiness: 2,
    looks: 1,
  }),
  patek_calatrava: watch({
    make: 'Patek Philippe',
    name: 'Calatrava',
    price: 33000,
    specs: '18k gold · 39 mm',
    blurb: 'The definitive dress watch.',
    drift: 0.02,
    swing: 0.06,
    status: 4,
    happiness: 2,
    looks: 1,
  }),
  patek_aquanaut: watch({
    make: 'Patek Philippe',
    name: 'Aquanaut 5167A',
    price: 24000,
    specs: 'Steel · rubber strap',
    blurb: 'The "entry" Patek that resells for double.',
    drift: 0.06,
    swing: 0.1,
    status: 3,
    happiness: 2,
    looks: 1,
  }),
  patek_ref_5711: watch({
    make: 'Patek Philippe',
    name: 'Nautilus 5711 Tiffany',
    price: 53000,
    specs: 'Steel · Tiffany blue dial · 170 made',
    blurb: 'Sold at auction for $6.5 million.',
    drift: 0.08,
    swing: 0.15,
    status: 5,
    happiness: 2,
    looks: 1,
  }),
  lange_1: watch({
    make: 'A. Lange & Söhne',
    name: 'Lange 1',
    price: 43000,
    specs: '18k gold · off-center dial',
    blurb: "Saxony's finest.",
    drift: 0.02,
    swing: 0.06,
    status: 4,
    happiness: 2,
    looks: 1,
  }),
  lange_datograph: watch({
    make: 'A. Lange & Söhne',
    name: 'Datograph Up/Down',
    price: 110000,
    specs: 'Platinum · flyback chronograph',
    blurb: 'Collectors call it perfect.',
    drift: 0.03,
    swing: 0.07,
    status: 6,
    happiness: 2,
    looks: 1,
  }),
  fp_journe_chronometre: watch({
    make: 'F.P. Journe',
    name: 'Chronomètre Bleu',
    price: 55000,
    specs: 'Tantalum · blue dial',
    blurb: 'Tiny production, huge fan club.',
    drift: 0.08,
    swing: 0.12,
    status: 5,
    happiness: 2,
    looks: 1,
  }),
  rm_035: watch({
    make: 'Richard Mille',
    name: 'RM 35-02 Rafael Nadal',
    price: 220000,
    specs: 'Quartz TPT · skeleton',
    blurb: 'Survived Grand Slam finals.',
    drift: 0.03,
    swing: 0.1,
    status: 7,
    happiness: 2,
    looks: 1,
  }),
  rm_27: watch({
    make: 'Richard Mille',
    name: 'RM 27-04 Tourbillon',
    price: 1050000,
    specs: 'Weighs 30 grams · cable-suspended movement',
    blurb: "Worn on court in Nadal's matches.",
    drift: 0.04,
    swing: 0.12,
    status: 9,
    happiness: 2,
    looks: 1,
  }),
  jacob_billionaire: watch({
    make: 'Jacob & Co.',
    name: 'Billionaire Timeless Treasure',
    price: 20000000,
    specs: '425 yellow diamonds · 216 carats',
    blurb: 'The bling is the point.',
    drift: 0.0,
    swing: 0.1,
    status: 14,
    happiness: 2,
    looks: 2,
  }),
  graff_hallucination: watch({
    make: 'Graff',
    name: 'Hallucination',
    price: 55000000,
    specs: '110 carats of colored diamonds',
    blurb: 'The most expensive watch in the world.',
    drift: 0.02,
    swing: 0.1,
    status: 16,
    happiness: 2,
    looks: 2,
  }),
  pandora_charm: jewel({
    make: 'Pandora',
    name: 'Moments charm bracelet',
    price: 150,
    specs: 'Sterling silver',
    blurb: 'The gift everyone has received.',
    drift: -0.05,
    swing: 0.03,
    status: 0,
    happiness: 1,
    looks: 1,
  }),
  mikimoto_pearls: jewel({
    make: 'Mikimoto',
    name: 'Akoya pearl strand',
    price: 3800,
    specs: '18 inches · 7 mm pearls',
    blurb: 'The inventor of cultured pearls.',
    drift: 0.01,
    swing: 0.04,
    status: 1,
    happiness: 1,
    looks: 1,
  }),
  yurman_cable: jewel({
    make: 'David Yurman',
    name: 'Cable bracelet',
    price: 1100,
    specs: 'Silver and 18k gold',
    blurb: 'American classic.',
    drift: -0.03,
    swing: 0.04,
    status: 1,
    happiness: 1,
    looks: 1,
  }),
  tiffany_t: jewel({
    make: 'Tiffany & Co.',
    name: 'Tiffany T wire bracelet',
    price: 2900,
    specs: '18k rose gold',
    blurb: 'Clean lines, blue box.',
    drift: 0.0,
    swing: 0.04,
    status: 1,
    happiness: 1,
    looks: 1,
  }),
  tiffany_studs: jewel({
    make: 'Tiffany & Co.',
    name: 'Diamond stud earrings',
    price: 9000,
    specs: '1 carat total · platinum',
    blurb: 'Simple sparkle.',
    drift: 0.0,
    swing: 0.04,
    status: 2,
    happiness: 2,
    looks: 1,
  }),
  tiffany_setting: jewel({
    make: 'Tiffany & Co.',
    name: 'Tiffany Setting engagement ring',
    price: 45000,
    specs: '2 carats · platinum',
    blurb: 'The six-prong ring that defined engagement.',
    drift: 0.01,
    swing: 0.05,
    status: 4,
    happiness: 2,
    looks: 2,
  }),
  tiffany_blue_book: jewel({
    make: 'Tiffany & Co.',
    name: 'Blue Book necklace',
    price: 1200000,
    specs: 'Diamonds and sapphires · one of a kind',
    blurb: 'From the high-jewelry collection.',
    drift: 0.02,
    swing: 0.06,
    status: 10,
    happiness: 2,
    looks: 3,
  }),
  cartier_juste: jewel({
    make: 'Cartier',
    name: 'Juste un Clou bracelet',
    price: 8100,
    specs: '18k gold nail',
    blurb: 'A nail, but make it Cartier.',
    drift: 0.02,
    swing: 0.05,
    status: 2,
    happiness: 2,
    looks: 1,
  }),
  cartier_love_diamonds: jewel({
    make: 'Cartier',
    name: 'Love bracelet with 10 diamonds',
    price: 21000,
    specs: '18k gold · 10 diamonds',
    blurb: 'The icon, upgraded.',
    drift: 0.02,
    swing: 0.05,
    status: 3,
    happiness: 2,
    looks: 1,
  }),
  cartier_panthere: jewel({
    make: 'Cartier',
    name: 'Panthère necklace',
    price: 190000,
    specs: 'Emeralds and onyx',
    blurb: "The panther has been Cartier's mascot since 1914.",
    drift: 0.03,
    swing: 0.06,
    status: 7,
    happiness: 2,
    looks: 2,
  }),
  vca_alhambra: jewel({
    make: 'Van Cleef & Arpels',
    name: 'Vintage Alhambra necklace',
    price: 5000,
    specs: 'Mother of pearl · 18k gold',
    blurb: 'The four-leaf clover for luck.',
    drift: 0.02,
    swing: 0.05,
    status: 1,
    happiness: 2,
    looks: 1,
  }),
  vca_alhambra_20: jewel({
    make: 'Van Cleef & Arpels',
    name: 'Alhambra 20-motif necklace',
    price: 25000,
    specs: 'Onyx · 18k gold',
    blurb: 'Long enough to wrap twice.',
    drift: 0.02,
    swing: 0.05,
    status: 4,
    happiness: 2,
    looks: 2,
  }),
  vca_zip: jewel({
    make: 'Van Cleef & Arpels',
    name: 'Zip necklace',
    price: 1500000,
    specs: 'Turns into a bracelet · diamonds',
    blurb: 'A zipper made of diamonds.',
    drift: 0.03,
    swing: 0.06,
    status: 10,
    happiness: 2,
    looks: 3,
  }),
  bulgari_serpenti: jewel({
    make: 'Bulgari',
    name: 'Serpenti bracelet',
    price: 33000,
    specs: '18k gold · pavé diamonds',
    blurb: 'A snake that wraps your wrist.',
    drift: 0.02,
    swing: 0.05,
    status: 4,
    happiness: 2,
    looks: 2,
  }),
  bulgari_bzero: jewel({
    make: 'Bulgari',
    name: 'B.zero1 ring',
    price: 1800,
    specs: '18k gold · spiral',
    blurb: 'Inspired by the Colosseum.',
    drift: -0.01,
    swing: 0.04,
    status: 1,
    happiness: 1,
    looks: 1,
  }),
  chopard_happy: jewel({
    make: 'Chopard',
    name: 'Happy Diamonds pendant',
    price: 6000,
    specs: 'Floating diamonds',
    blurb: 'The diamonds dance.',
    drift: 0.0,
    swing: 0.04,
    status: 1,
    happiness: 2,
    looks: 1,
  }),
  messika_move: jewel({
    make: 'Messika',
    name: 'Move Uno bracelet',
    price: 2900,
    specs: 'Moving diamond',
    blurb: 'A Paris favorite.',
    drift: -0.02,
    swing: 0.04,
    status: 1,
    happiness: 1,
    looks: 1,
  }),
  boucheron_quatre: jewel({
    make: 'Boucheron',
    name: 'Quatre Classique ring',
    price: 5500,
    specs: '18k gold · four bands',
    blurb: 'Place Vendôme since 1893.',
    drift: 0.0,
    swing: 0.04,
    status: 1,
    happiness: 2,
    looks: 1,
  }),
  chaumet_josephine: jewel({
    make: 'Chaumet',
    name: 'Joséphine tiara',
    price: 800000,
    specs: 'Diamonds and pearls',
    blurb: "Crown jeweler to Napoleon's empress.",
    drift: 0.03,
    swing: 0.06,
    status: 9,
    happiness: 2,
    looks: 3,
  }),
  de_beers_solitaire: jewel({
    make: 'De Beers',
    name: 'Classic 3-carat solitaire',
    price: 120000,
    specs: '3 carats · D color',
    blurb: 'A diamond is forever.',
    drift: 0.0,
    swing: 0.05,
    status: 6,
    happiness: 2,
    looks: 2,
  }),
  harry_winston_cluster: jewel({
    make: 'Harry Winston',
    name: 'Cluster necklace',
    price: 350000,
    specs: '60 carats of diamonds',
    blurb: 'The King of Diamonds.',
    drift: 0.02,
    swing: 0.06,
    status: 8,
    happiness: 2,
    looks: 3,
  }),
  harry_winston_emerald: jewel({
    make: 'Harry Winston',
    name: '10-carat emerald-cut ring',
    price: 2500000,
    specs: '10 carats · D flawless',
    blurb: 'Red-carpet loans start here.',
    drift: 0.03,
    swing: 0.06,
    status: 11,
    happiness: 2,
    looks: 3,
  }),
  graff_pear: jewel({
    make: 'Graff',
    name: 'Pear-shaped diamond earrings',
    price: 900000,
    specs: '10 carats total',
    blurb: "London's diamond house.",
    drift: 0.02,
    swing: 0.06,
    status: 9,
    happiness: 2,
    looks: 3,
  }),
  graff_lesedi: jewel({
    make: 'Graff',
    name: 'Lesedi La Rona cut stone',
    price: 53000000,
    specs: '302 carats · largest square emerald-cut diamond',
    blurb: 'Cut from the second-largest diamond ever found.',
    drift: 0.03,
    swing: 0.08,
    status: 16,
    happiness: 2,
    looks: 3,
  }),
  blue_diamond: jewel({
    make: 'Rare stone',
    name: 'Fancy vivid blue diamond',
    price: 20000000,
    specs: "5 carats · Christie's auction",
    blurb: 'Blue diamonds are rarer than pink.',
    drift: 0.05,
    swing: 0.1,
    status: 14,
    happiness: 2,
    looks: 3,
  }),

  // Wine
  margaux_case: wine({
    make: 'Château Margaux',
    name: 'Case of 2015 Margaux',
    price: 10_000,
    specs: '12 bottles · first growth Bordeaux',
    blurb: 'Gets better in the cellar.',
    status: 1,
    happiness: 1,
  }),
  drc_collection: wine({
    make: 'Domaine de la Romanée-Conti',
    name: 'Vertical collection',
    price: 500_000,
    specs: '30 vintages of the rarest Burgundy',
    blurb: 'Vintages most people only read about.',
    status: 5,
    happiness: 2,
  }),
}

/** [id, make, model, price, specs, blurb, status, happiness, options]. f: fast; d: yearly value drift; u: running cost share; l: looks. */
type CarRow = [string, string, string, number, string, string, number, number, { f?: boolean; d?: number; u?: number; l?: number }?]

/** Everyday cars, enthusiast trims and more exotics, at roughly 2025 sticker prices. */
const MORE_CARS: CarRow[] = [
  // Toyota and Lexus
  ['toyota_prius', 'Toyota', 'Prius LE', 29_000, '196 hp hybrid · 57 mpg', 'The car that made hybrids normal.', 0, 1, { d: -0.08, u: 0.1 }],
  ['toyota_rav4', 'Toyota', 'RAV4 Hybrid XLE', 35_000, '219 hp hybrid AWD · 39 mpg', "America's favorite small SUV.", 1, 1, { d: -0.08, u: 0.09 }],
  ['toyota_gr86', 'Toyota', 'GR86', 31_000, '228 hp flat-four · rear-wheel drive', 'A cheap, light, pure sports car.', 1, 4, { f: true, d: -0.08, u: 0.08 }],
  ['toyota_gr_corolla', 'Toyota', 'GR Corolla', 39_000, '300 hp turbo three · AWD · manual', 'A rally car for the school run.', 2, 5, { f: true, d: -0.05, u: 0.08 }],
  ['toyota_tacoma_trd', 'Toyota', 'Tacoma TRD Pro', 66_000, '326 hp hybrid · off-road shocks', 'The truck that goes anywhere and never dies.', 2, 3, { d: -0.06, u: 0.07 }],
  ['toyota_supra', 'Toyota', 'GR Supra 3.0', 58_000, '382 hp turbo six · 0-60 in 3.9s', 'The legend, back with a BMW heart.', 2, 5, { f: true, d: -0.08 }],
  ['land_cruiser', 'Toyota', 'Land Cruiser First Edition', 72_000, '326 hp hybrid · full-time 4WD', 'Built to outlast its owner.', 3, 3, { d: -0.05 }],
  ['lexus_is500', 'Lexus', 'IS 500 F Sport Performance', 65_000, '472 hp V8 · rear-wheel drive', 'A naturally aspirated V8 sedan, one of the last.', 2, 4, { f: true, d: -0.09 }],
  ['lexus_lx', 'Lexus', 'LX 600 Ultra Luxury', 110_000, '409 hp twin-turbo V6 · 4WD', 'A Land Cruiser in a tuxedo.', 4, 3, { d: -0.1 }],
  ['lexus_lc500', 'Lexus', 'LC 500', 101_000, '471 hp V8 · 0-60 in 4.4s', 'One of the best-looking cars on sale.', 4, 5, { f: true, l: 1, d: -0.1 }],
  // Honda and Acura
  ['honda_accord', 'Honda', 'Accord Hybrid Sport', 34_000, '204 hp hybrid · 44 mpg', 'The sensible choice that is quietly great.', 0, 1, { d: -0.09, u: 0.09 }],
  ['honda_crv', 'Honda', 'CR-V EX-L', 37_000, '190 hp turbo · AWD', 'Room for everything, trouble for nothing.', 1, 1, { d: -0.09, u: 0.09 }],
  ['honda_civic_si', 'Honda', 'Civic Si', 30_000, '200 hp turbo · 6-speed manual', 'The fun Civic.', 1, 3, { d: -0.08, u: 0.09 }],
  [
    'honda_civic_type_r',
    'Honda',
    'Civic Type R',
    46_000,
    '315 hp turbo · manual · Nürburgring record holder',
    'The hot hatch everyone wants. Dealers still add markups.',
    3,
    5,
    { f: true, d: -0.03, u: 0.07 },
  ],
  ['acura_integra_type_s', 'Acura', 'Integra Type S', 54_000, '320 hp turbo · 6-speed manual', 'A Type R in a nicer suit.', 2, 4, { f: true, d: -0.07, u: 0.07 }],
  // Nissan
  ['nissan_altima', 'Nissan', 'Altima SV', 30_000, '188 hp · 39 mpg', 'A commuter car with a reputation.', 0, 0, { d: -0.12, u: 0.11 }],
  ['nissan_z', 'Nissan', 'Z Performance', 54_000, '400 hp twin-turbo V6 · rear-wheel drive', 'The Z car, modern and fast.', 2, 5, { f: true, d: -0.08 }],
  ['nissan_z_nismo', 'Nissan', 'Z NISMO', 67_000, '420 hp · track-tuned', 'The sharpest Z yet.', 3, 5, { f: true, d: -0.07 }],
  ['nissan_gtr_nismo', 'Nissan', 'GT-R NISMO', 222_000, '600 hp twin-turbo V6 · AWD', 'Godzilla in its final, angriest form.', 6, 6, { f: true, d: -0.02 }],
  // Subaru, Mazda, Volkswagen, Hyundai, Kia
  ['subaru_outback', 'Subaru', 'Outback Wilderness', 42_000, '260 hp turbo · AWD · 9.5 in ground clearance', 'Made for dirt roads and dogs.', 1, 2, { d: -0.08, u: 0.08 }],
  ['subaru_wrx', 'Subaru', 'WRX tS', 46_000, '271 hp turbo boxer · AWD · manual', 'Rally heritage you can daily.', 2, 4, { f: true, d: -0.08, u: 0.08 }],
  ['mazda_mx5', 'Mazda', 'MX-5 Miata Club', 34_000, '181 hp · 2,300 lb · manual', 'The answer is always Miata.', 1, 5, { d: -0.06, u: 0.08 }],
  ['mazda_cx5', 'Mazda', 'CX-5 Turbo Signature', 40_000, '256 hp turbo · AWD', 'A small SUV with a premium feel.', 1, 2, { d: -0.09, u: 0.08 }],
  ['vw_gti', 'Volkswagen', 'Golf GTI', 33_000, '241 hp turbo · front-wheel drive', 'The original hot hatch.', 1, 4, { f: true, d: -0.09, u: 0.08 }],
  ['vw_golf_r', 'Volkswagen', 'Golf R', 48_000, '328 hp turbo · AWD · 0-60 in 4.5s', 'A sleeper that embarrasses sports cars.', 2, 5, { f: true, d: -0.08 }],
  ['hyundai_elantra_n', 'Hyundai', 'Elantra N', 35_000, '276 hp turbo · manual', 'Pops, bangs and big grins for little money.', 1, 4, { f: true, d: -0.09, u: 0.08 }],
  ['hyundai_ioniq5_n', 'Hyundai', 'Ioniq 5 N', 67_000, '641 hp electric · fake gearshifts', 'The electric car that drives like it has a soul.', 3, 5, { f: true, d: -0.12, u: 0.04 }],
  ['kia_ev9', 'Kia', 'EV9 GT-Line', 75_000, '379 hp electric · 3 rows', 'A big electric family hauler.', 2, 2, { d: -0.14, u: 0.04 }],
  // American
  ['chevy_silverado', 'Chevrolet', 'Silverado 1500 LT', 52_000, '355 hp V8 · tows 13,300 lb', 'A workhorse.', 1, 2, { d: -0.08, u: 0.08 }],
  ['ford_bronco_raptor', 'Ford', 'Bronco Raptor', 92_000, '418 hp twin-turbo V6 · 37-in tires', 'A trophy truck with a removable roof.', 3, 5, { d: -0.08 }],
  ['ford_f150_raptor_r', 'Ford', 'F-150 Raptor R', 110_000, '720 hp supercharged V8', 'The fastest way across a desert.', 4, 6, { f: true, d: -0.08 }],
  ['mustang_dark_horse', 'Ford', 'Mustang Dark Horse', 62_000, '500 hp V8 · track pack', 'The most track-ready Mustang 5.0 ever.', 3, 5, { f: true }],
  ['dodge_charger_daytona', 'Dodge', 'Charger Daytona Scat Pack', 61_000, '670 hp electric · AWD', 'The muscle car, now electric.', 2, 4, { f: true, d: -0.15, u: 0.04 }],
  ['ram_rho', 'Ram', '1500 RHO', 71_000, '540 hp twin-turbo six · desert suspension', 'The TRX spirit, six cylinders.', 3, 5, { d: -0.09 }],
  ['jeep_grand_cherokee', 'Jeep', 'Grand Cherokee Summit', 66_000, '375 hp turbo four · 4x4', 'Luxury with real off-road chops.', 2, 2, { d: -0.13 }],
  ['hummer_ev', 'GMC', 'Hummer EV Pickup', 99_000, '1,000 hp electric · crab walk', 'Nine thousand pounds of party trick.', 4, 4, { f: true, d: -0.16, u: 0.04 }],
  ['ct5v_blackwing', 'Cadillac', 'CT5-V Blackwing', 96_000, '668 hp supercharged V8 · manual', 'The last great American super sedan.', 4, 6, { f: true, d: -0.04 }],
  ['corvette_e_ray', 'Chevrolet', 'Corvette E-Ray', 107_000, '655 hp hybrid · AWD · 0-60 in 2.5s', 'An all-weather Corvette.', 4, 5, { f: true }],
  ['corvette_z06', 'Chevrolet', 'Corvette Z06', 115_000, '670 hp flat-plane V8 · 8,600 rpm', 'Sounds like a Ferrari, costs a third as much.', 5, 6, { f: true, d: -0.06 }],
  ['corvette_zr1', 'Chevrolet', 'Corvette ZR1', 175_000, '1,064 hp twin-turbo V8 · 233 mph', "America's hypercar bargain.", 6, 7, { f: true, d: -0.03 }],
  ['tesla_model_y', 'Tesla', 'Model Y Long Range', 48_000, 'Dual motor · 320 mi range', 'The best-selling car in the world.', 1, 2, { d: -0.14, u: 0.04 }],
  ['cybertruck', 'Tesla', 'Cybertruck Cyberbeast', 100_000, '845 hp · stainless steel', 'People will stare.', 4, 4, { f: true, d: -0.18, u: 0.04 }],
  ['lucid_sapphire', 'Lucid', 'Air Sapphire', 249_000, '1,234 hp electric · 205 mph', 'A luxury sedan faster than hypercars.', 6, 6, { f: true, d: -0.18, u: 0.03 }],
  // Germany
  ['bmw_m2', 'BMW', 'M2', 66_000, '473 hp turbo six · manual', 'Small, angry and rear-wheel drive.', 3, 5, { f: true, d: -0.08 }],
  ['bmw_m4_csl', 'BMW', 'M4 CSL', 140_000, '543 hp · 240 lb lighter', 'A limited run M4 for the track.', 5, 6, { f: true, d: -0.02 }],
  ['bmw_m5', 'BMW', 'M5', 121_000, '717 hp plug-in hybrid V8', 'A family sedan with supercar power.', 4, 5, { f: true, d: -0.14 }],
  ['bmw_x5m', 'BMW', 'X5 M Competition', 128_000, '617 hp V8 · AWD', 'An SUV that laps like a sports car.', 4, 4, { f: true, d: -0.15 }],
  ['audi_rs3', 'Audi', 'RS 3', 64_000, '401 hp five-cylinder · drift mode', 'That five-cylinder warble.', 3, 5, { f: true, d: -0.09 }],
  ['audi_rs6', 'Audi', 'RS 6 Avant Performance', 129_000, '621 hp twin-turbo V8 · wagon', 'The fastest way to carry a dog.', 5, 5, { f: true, d: -0.1 }],
  ['amg_c63', 'Mercedes-AMG', 'C 63 S E Performance', 90_000, '671 hp hybrid four · AWD', 'Big power, controversial engine.', 3, 4, { f: true, d: -0.16 }],
  ['amg_gt63', 'Mercedes-AMG', 'GT 63 Coupe', 180_000, '577 hp V8 · AWD · 2+2', 'Grand touring with a hammer.', 6, 5, { f: true, l: 1, d: -0.13 }],
  ['porsche_macan', 'Porsche', 'Macan 4 Electric', 85_000, '402 hp electric · AWD', 'A Porsche for every day.', 3, 3, { d: -0.13, u: 0.04 }],
  ['porsche_cayenne', 'Porsche', 'Cayenne Turbo E-Hybrid', 150_000, '729 hp hybrid V8 · AWD', 'The SUV that pays for Porsche race cars.', 5, 4, { f: true, d: -0.14 }],
  ['porsche_taycan', 'Porsche', 'Taycan Turbo S', 210_000, '938 hp electric · 0-60 in 2.3s', 'An electric car that feels like a Porsche.', 6, 5, { f: true, l: 1, d: -0.18, u: 0.03 }],
  ['porsche_gt4rs', 'Porsche', '718 Cayman GT4 RS', 162_000, '493 hp flat-six · 9,000 rpm', 'The GT3 engine in a mid-engine Cayman.', 6, 7, { f: true, d: 0, u: 0.04 }],
  ['porsche_gt3', 'Porsche', '911 GT3', 223_000, '502 hp flat-six · manual available', 'A race car with license plates.', 7, 7, { f: true, l: 1, d: -0.02, u: 0.04 }],
  ['porsche_turbo_s', 'Porsche', '911 Turbo S', 272_000, '701 hp hybrid flat-six · 0-60 in 2.4s', 'The everyday supercar.', 7, 6, { f: true, l: 1, d: -0.09 }],
  ['porsche_gt3rs', 'Porsche', '911 GT3 RS', 242_000, '518 hp · 1,895 lb of downforce', 'Allocations go to the best customers only.', 8, 7, { f: true, l: 2, d: 0.02, u: 0.04 }],
  // Britain and Italy
  ['lotus_emira', 'Lotus', 'Emira V6', 107_000, '400 hp supercharged V6 · manual', 'The last gas Lotus.', 4, 6, { f: true, l: 1, d: -0.1 }],
  ['aston_db12', 'Aston Martin', 'DB12 Volante', 265_000, '671 hp twin-turbo V8 · convertible', 'The super tourer, top down.', 7, 6, { f: true, l: 2, d: -0.13 }],
  ['aston_dbx707', 'Aston Martin', 'DBX707', 250_000, '697 hp V8 · AWD', 'The most powerful luxury SUV.', 7, 5, { f: true, d: -0.15 }],
  ['bentley_bentayga', 'Bentley', 'Bentayga EWB Azure', 270_000, 'V8 · airline-grade rear seats', 'A first-class lounge on wheels.', 7, 4, { d: -0.15 }],
  ['rolls_ghost', 'Rolls-Royce', 'Ghost', 350_000, '563 hp V12 · whisper quiet', 'The Rolls you drive yourself.', 9, 5, { d: -0.13 }],
  ['rolls_spectre', 'Rolls-Royce', 'Spectre', 425_000, 'Electric · 2-door coupe', 'The first electric Rolls-Royce.', 10, 6, { l: 1, d: -0.14, u: 0.03 }],
  ['mclaren_artura', 'McLaren', 'Artura', 250_000, '690 hp hybrid V6 · 0-60 in 3.0s', 'The entry-level McLaren.', 7, 6, { f: true, l: 1, d: -0.14 }],
  ['alfa_giulia_qv', 'Alfa Romeo', 'Giulia Quadrifoglio', 87_000, '505 hp Ferrari-derived V6', 'Italian passion, four doors.', 3, 6, { f: true, l: 1, d: -0.14 }],
  ['maserati_mc20', 'Maserati', 'MC20', 240_000, '621 hp twin-turbo V6 · butterfly doors', 'A supercar with a trident.', 7, 6, { f: true, l: 2, d: -0.14 }],
  ['ferrari_roma', 'Ferrari', 'Roma Spider', 270_000, '612 hp twin-turbo V8 · soft top', 'La dolce vita, open air.', 8, 6, { f: true, l: 2, d: -0.1 }],
  ['ferrari_12cilindri', 'Ferrari', '12Cilindri', 423_000, '819 hp V12 · 9,500 rpm', 'Front-engine V12, the old Ferrari formula.', 11, 7, { f: true, l: 2, d: -0.05 }],
  ['lambo_temerario', 'Lamborghini', 'Temerario', 340_000, '907 hp hybrid V8 · 10,000 rpm', 'The new baby Lambo, not so baby.', 9, 7, { f: true, l: 2, d: -0.08 }],
]

for (const [id, make, name, price, specs, blurb, status, happiness, o = {}] of MORE_CARS)
  LUXURY[id] = car({
    make,
    name,
    price,
    specs,
    blurb,
    status,
    happiness,
    ...(o.f ? { fast: true } : {}),
    ...(o.l ? { looks: o.l } : {}),
    ...(o.d !== undefined ? { drift: o.d } : {}),
    ...(o.u !== undefined ? { upkeep: o.u } : {}),
  })

/** Still on sale: trucks, SUVs, family haulers, EVs and a few more exotics. */
const NEW_CARS_2: CarRow[] = [
  ['toyota_4runner', 'Toyota', '4Runner TRD Pro', 68_000, '326 hp hybrid · Fox shocks · 4WD', 'The SUV that never dies, rebuilt for the trail.', 2, 3, { d: -0.05, u: 0.07 }],
  ['toyota_sequoia', 'Toyota', 'Sequoia Capstone', 87_000, '437 hp hybrid V6 · 8 seats', 'A big family hauler with a Tundra heart.', 3, 2, { d: -0.08 }],
  ['toyota_tundra', 'Toyota', 'Tundra TRD Pro', 75_000, '437 hp hybrid · 4WD', 'A full-size truck that lasts forever.', 2, 3, { d: -0.06 }],
  ['honda_odyssey', 'Honda', 'Odyssey Elite', 52_000, '280 hp V6 · 8 seats · built-in vacuum', 'The minivan that makes the school run easy.', 0, 1, { d: -0.09, u: 0.08 }],
  ['honda_pilot', 'Honda', 'Pilot TrailSport', 50_000, '285 hp V6 · AWD', 'Three rows and a bit of mud.', 1, 1, { d: -0.09, u: 0.08 }],
  ['hyundai_ioniq5n', 'Hyundai', 'Ioniq 5 N', 67_000, '641 hp electric · fake gearshifts', 'An EV that drives like a rally car.', 3, 5, { f: true, d: -0.12 }],
  ['kia_telluride', 'Kia', 'Telluride SX-Prestige', 54_000, '291 hp V6 · 8 seats', 'The SUV every parent wanted.', 1, 2, { d: -0.08, u: 0.08 }],
  ['mazda_miata', 'Mazda', 'MX-5 Miata Club', 33_000, '181 hp · 2,400 lb · manual', 'The answer is always Miata.', 1, 5, { d: -0.06, u: 0.08 }],
  ['mazda_cx90', 'Mazda', 'CX-90 Turbo S', 56_000, '340 hp turbo six · AWD', 'A premium SUV at a Mazda price.', 2, 2, { d: -0.09 }],
  ['vw_id_buzz', 'Volkswagen', 'ID. Buzz', 61_000, '282 hp electric · 7 seats', 'The hippie bus, reborn as an EV.', 2, 4, { d: -0.12 }],
  ['ford_maverick', 'Ford', 'Maverick Hybrid', 30_000, '191 hp hybrid · 42 mpg', 'A small, cheap truck people love.', 0, 2, { d: -0.06, u: 0.08 }],
  ['ford_ranger_raptor', 'Ford', 'Ranger Raptor', 57_000, '405 hp twin-turbo V6 · Fox shocks', 'A desert truck you can park.', 2, 4, { f: true, d: -0.07 }],
  ['ford_expedition', 'Ford', 'Expedition Platinum', 85_000, '440 hp twin-turbo V6 · 8 seats', 'Room for the whole team.', 2, 2, { d: -0.11 }],
  ['chevy_tahoe', 'Chevrolet', 'Tahoe High Country', 80_000, '420 hp 6.2L V8 · 4WD', 'The suburban American dream.', 2, 2, { d: -0.1 }],
  ['chevy_suburban', 'Chevrolet', 'Suburban Premier', 78_000, '355 hp V8 · 9 seats', 'The longest-running nameplate in America.', 2, 2, { d: -0.1 }],
  ['gmc_sierra_denali', 'GMC', 'Sierra Denali Ultimate', 92_000, '420 hp V8 · massaging seats', 'A luxury truck that still tows.', 3, 3, { d: -0.09 }],
  ['gmc_yukon_denali', 'GMC', 'Yukon Denali Ultimate', 98_000, '420 hp V8 · 3 rows', 'An executive shuttle on 22-inch wheels.', 3, 2, { d: -0.1 }],
  ['escalade_v', 'Cadillac', 'Escalade-V', 155_000, '682 hp supercharged V8 · 3 rows', 'A three-ton SUV that does 0-60 in 4.4.', 5, 4, { f: true, d: -0.13 }],
  ['cadillac_lyriq', 'Cadillac', 'Lyriq Sport', 64_000, '500 hp electric · AWD', 'Cadillac goes electric, and quiet.', 2, 2, { d: -0.14 }],
  ['cadillac_celestiq', 'Cadillac', 'Celestiq', 340_000, 'Hand-built electric · every one bespoke', 'Ordered by invitation, built one at a time in Detroit.', 10, 5, { d: -0.05 }],
  ['lincoln_navigator', 'Lincoln', 'Navigator Black Label', 112_000, '440 hp twin-turbo V6 · 3 rows', 'Lincoln at its most opulent.', 3, 2, { d: -0.12 }],
  ['jeep_wrangler_392', 'Jeep', 'Wrangler Rubicon 392', 92_000, '470 hp 6.4L V8 · removable roof', 'A V8 Wrangler, the last of its kind.', 3, 5, { f: true, d: -0.04 }],
  ['jeep_wagoneer', 'Jeep', 'Grand Wagoneer Series III', 105_000, '510 hp twin-turbo six · 4WD', 'A wood-paneled legend, reborn.', 3, 2, { d: -0.13 }],
  ['rivian_r1t', 'Rivian', 'R1T Quad', 99_000, '1,025 hp electric · gear tunnel', 'An adventure truck with a camp kitchen.', 3, 4, { f: true, d: -0.13 }],
  ['tesla_model_x', 'Tesla', 'Model X Plaid', 100_000, '1,020 hp electric · falcon-wing doors', 'The family SUV that beats supercars.', 3, 3, { f: true, d: -0.14 }],
  ['polestar_3', 'Polestar', '3 Performance', 74_000, '510 hp electric · AWD', 'Swedish minimalism, very fast.', 2, 2, { d: -0.15 }],
  ['genesis_g90', 'Genesis', 'G90 3.5T e-SC', 100_000, '409 hp · reclining rear seats', 'An S-Class rival for much less.', 3, 2, { d: -0.14 }],
  ['genesis_gv80c', 'Genesis', 'GV80 Coupe', 85_000, '409 hp twin-turbo V6', 'The best-looking SUV under $100k.', 3, 3, { d: -0.13 }],
  ['volvo_xc90', 'Volvo', 'XC90 T8 Ultra', 78_000, '455 hp plug-in hybrid · 7 seats', 'The safest seat on the road.', 2, 1, { d: -0.12 }],
  ['mercedes_eqs', 'Mercedes-Benz', 'EQS 580', 127_000, '516 hp electric · Hyperscreen', 'A spaceship from Stuttgart.', 4, 3, { d: -0.18 }],
  ['maybach_gls', 'Mercedes-Maybach', 'GLS 600', 180_000, '550 hp V8 · champagne flutes', 'An SUV for being driven in.', 6, 3, { d: -0.13 }],
  ['amg_sl63', 'Mercedes-AMG', 'SL 63', 185_000, '577 hp V8 · soft top · AWD', 'The SL, back on its sporting roots.', 5, 6, { f: true, l: 1, d: -0.12 }],
  ['bmw_i7', 'BMW', 'i7 M70', 170_000, '650 hp electric · 31-in theater screen', 'A cinema in the back seat.', 5, 3, { d: -0.17 }],
  ['bmw_xm', 'BMW', 'XM Label', 185_000, '738 hp plug-in hybrid V8', 'The loudest-looking BMW ever made.', 5, 3, { f: true, d: -0.17 }],
  ['audi_rs_etron_gt', 'Audi', 'RS e-tron GT Performance', 170_000, '912 hp electric · 0-60 in 2.4s', 'A Taycan in a nicer coat.', 5, 5, { f: true, d: -0.17 }],
  ['bentley_flying_spur', 'Bentley', 'Flying Spur Speed', 260_000, '771 hp hybrid V8', 'A four-door Continental for the boardroom.', 8, 4, { d: -0.13 }],
  ['bentley_batur', 'Bentley', 'Batur', 2_000_000, '740 hp W12 · 18 built', 'The last and most powerful W12, hand-built by Mulliner.', 22, 8, { d: 0.02 }],
  ['aston_valhalla', 'Aston Martin', 'Valhalla', 800_000, '1,064 hp hybrid V8 · 999 built', 'A road car with F1 aerodynamics.', 18, 8, { f: true, d: -0.02 }],
  ['mclaren_gts', 'McLaren', 'GTS', 205_000, '626 hp twin-turbo V8 · luggage room', 'A McLaren for road trips.', 6, 5, { f: true, d: -0.15 }],
  ['porsche_carrera_t', 'Porsche', '911 Carrera T', 135_000, '388 hp flat-six · manual · light glass', 'The purist 911.', 5, 5, { f: true, d: -0.05 }],
  ['lambo_urus_se', 'Lamborghini', 'Urus SE', 258_000, '789 hp hybrid V8 · AWD', 'The plug-in super SUV.', 8, 5, { f: true, d: -0.12 }],
  ['koenigsegg_gemera', 'Koenigsegg', 'Gemera', 1_700_000, '2,300 hp hybrid V8 · 4 real seats', 'A four-seat hypercar for the family.', 26, 9, { f: true, d: -0.02 }],
  ['venom_f5', 'Hennessey', 'Venom F5', 2_100_000, '1,817 hp twin-turbo V8 · 24 built', 'Built in Texas to beat 300 mph.', 24, 9, { f: true, d: -0.03 }],
  ['lotus_evija', 'Lotus', 'Evija', 2_100_000, '1,973 hp electric · 130 built', 'The most powerful car Lotus ever made.', 24, 8, { f: true, d: -0.05 }],
]

for (const [id, make, name, price, specs, blurb, status, happiness, o = {}] of NEW_CARS_2)
  LUXURY[id] = car({
    make,
    name,
    price,
    specs,
    blurb,
    status,
    happiness,
    ...(o.f ? { fast: true } : {}),
    ...(o.l ? { looks: o.l } : {}),
    ...(o.d !== undefined ? { drift: o.d } : {}),
    ...(o.u !== undefined ? { upkeep: o.u } : {}),
  })

/** No longer made: found used or at auction, at roughly 2025 collector prices. [id, make, name, price, specs, blurb, yearly drift, fast?] */
type ClassicRow = [string, string, string, number, string, string, number, boolean?]
const CLASSIC_CARS: ClassicRow[] = [
  // Dodge Viper and American muscle
  ['viper_rt10', 'Dodge', 'Viper RT/10 (1992)', 70_000, '400 hp 8.0L V10 · no roof, no windows, no ABS', 'The original snake. Terrifying and glorious.', 0.04, true],
  ['viper_gts', 'Dodge', 'Viper GTS (1996)', 85_000, '450 hp V10 · double-bubble roof', 'Blue with white stripes, the poster car of the 90s.', 0.04, true],
  ['viper_acr_2010', 'Dodge', 'Viper ACR (2010)', 160_000, '600 hp V10 · huge wing · Nürburgring record', 'The track Viper that humbled supercars.', 0.04, true],
  ['viper_acr_2017', 'Dodge', 'Viper ACR Extreme (2017)', 250_000, '645 hp V10 · 13 track records', 'The last Viper, and the fastest. Only 31 built in some colors.', 0.06, true],
  ['dodge_demon', 'Dodge', 'Challenger SRT Demon (2018)', 140_000, '840 hp supercharged V8 · drag radials', 'Built to wheelie off the line. 3,300 made.', 0.03, true],
  ['dodge_demon_170', 'Dodge', 'Challenger SRT Demon 170 (2023)', 160_000, '1,025 hp on E85 · 0-60 in 1.66s', 'The last and wildest Hemi muscle car.', 0.03, true],
  ['challenger_redeye', 'Dodge', 'Challenger Hellcat Redeye Jailbreak (2023)', 85_000, '807 hp supercharged V8', 'The end of the Hemi era.', 0.01, true],
  ['charger_hellcat', 'Dodge', 'Charger SRT Hellcat Redeye (2023)', 80_000, '797 hp V8 · four doors', 'A four-door with a 797 hp Hemi.', 0, true],
  ['charger_69', 'Dodge', 'Charger R/T (1969)', 140_000, '375 hp 440 Magnum V8', 'The General Lee and Bullitt villain, a muscle icon.', 0.04, true],
  ['superbird', 'Plymouth', 'Road Runner Superbird (1970)', 250_000, '426 Hemi option · two-foot wing', 'Built to win NASCAR. Beep beep.', 0.05, true],
  ['boss_429', 'Ford', 'Mustang Boss 429 (1969)', 300_000, '375 hp 429 V8 · race homologation', 'A NASCAR engine stuffed into a Mustang.', 0.05, true],
  ['shelby_gt350_65', 'Shelby', 'GT350 (1965)', 500_000, '306 hp 289 V8 · track-ready', "Carroll Shelby's first Mustang.", 0.05, true],
  ['shelby_cobra_427', 'Shelby', 'Cobra 427 (1965)', 2_000_000, '425 hp 427 V8 · 2,500 lb', 'The most famous American sports car.', 0.05, true],
  ['ford_gt40', 'Ford', 'GT40 Mk I (1966)', 9_000_000, '390 hp 289 V8 · Le Mans winner', 'Built to beat Ferrari at Le Mans. It did.', 0.05, true],
  ['ford_gt_2005', 'Ford', 'GT (2005)', 500_000, '550 hp supercharged V8 · manual', 'The GT40 reborn for the 2000s.', 0.04, true],
  ['ford_gt_2017', 'Ford', 'GT (2017)', 1_100_000, '660 hp twin-turbo V6 · carbon body', 'Won Le Mans again, 50 years later. By application only.', 0.03, true],
  ['shelby_gt500_2022', 'Ford', 'Shelby GT500 (2022)', 90_000, '760 hp supercharged V8', 'The most powerful street Ford ever, now out of production.', 0.01, true],
  ['gt350r', 'Ford', 'Mustang Shelby GT350R (2020)', 85_000, '526 hp flat-plane V8 · 8,250 rpm', 'A screaming flat-plane Mustang for the track.', 0.02, true],
  ['corvette_split_window', 'Chevrolet', 'Corvette Sting Ray Split-Window (1963)', 150_000, '360 hp fuel-injected V8', 'The one-year-only split rear window.', 0.04],
  ['corvette_l88', 'Chevrolet', 'Corvette L88 (1967)', 3_000_000, '430 hp (really 560) 427 V8 · 20 built', 'The rarest and most valuable Corvette.', 0.05, true],
  ['corvette_zr1_c6', 'Chevrolet', 'Corvette ZR1 (2012)', 90_000, '638 hp supercharged V8', 'The Blue Devil. A bargain hypercar.', 0.01, true],
  ['chevelle_ls6', 'Chevrolet', 'Chevelle SS 454 LS6 (1970)', 150_000, '450 hp 454 V8', 'The king of the muscle car horsepower wars.', 0.04, true],
  ['camaro_z28_69', 'Chevrolet', 'Camaro Z/28 (1969)', 120_000, '302 V8 · Trans-Am racer', 'Built for road racing, loved on Main Street.', 0.04, true],
  ['camaro_zl1_1le', 'Chevrolet', 'Camaro ZL1 1LE (2023)', 75_000, '650 hp supercharged V8 · manual', 'The last and best Camaro.', 0.01, true],
  ['chevy_ss_sedan', 'Chevrolet', 'SS Sedan (2017)', 45_000, '415 hp V8 · manual · rear-wheel drive', 'A secret Holden muscle sedan. Cult classic.', 0.02],
  ['impala_ss_96', 'Chevrolet', 'Impala SS (1996)', 30_000, '260 hp LT1 V8', 'A blacked-out 90s police-car look.', 0.03],
  ['buick_gnx', 'Buick', 'GNX (1987)', 200_000, '276 hp (really 300+) turbo V6 · 547 built', "Darth Vader's car. Beat Corvettes and Ferraris.", 0.05, true],
  ['grand_national', 'Buick', 'Grand National (1987)', 50_000, '245 hp turbo V6', 'The black turbo Buick that shocked V8 fans.', 0.04, true],
  ['gto_judge', 'Pontiac', 'GTO Judge (1969)', 110_000, '366 hp Ram Air III', 'Here come da Judge.', 0.04, true],
  ['trans_am_77', 'Pontiac', 'Firebird Trans Am (1977)', 70_000, '6.6L V8 · screaming chicken hood', 'Smokey and the Bandit, black and gold.', 0.05],
  ['cts_v_wagon', 'Cadillac', 'CTS-V Sport Wagon (2014)', 75_000, '556 hp supercharged V8 · manual option', 'The ultimate sleeper wagon.', 0.03, true],
  ['ram_trx', 'Ram', '1500 TRX (2024)', 95_000, '702 hp supercharged V8 · 35-in tires', 'The Hellcat-powered desert truck, discontinued.', -0.02, true],
  ['ford_bronco_66', 'Ford', 'Bronco (1966)', 90_000, '289 V8 · removable top', 'The original, now worth more restored than new ones.', 0.05],
  ['delorean', 'DeLorean', 'DMC-12 (1981)', 60_000, 'Stainless steel · gullwing doors', 'Great Scott! The Back to the Future car.', 0.03],
  // Japan
  ['supra_mk4', 'Toyota', 'Supra Turbo (1997)', 120_000, '320 hp 2JZ twin-turbo six · 6-speed', 'The Fast and Furious legend. Tuners make 1,000 hp from it.', 0.05, true],
  ['toyota_2000gt', 'Toyota', '2000GT (1967)', 1_000_000, '150 hp twin-cam six · 351 built', "Japan's first supercar. A Bond car.", 0.05],
  ['fj40', 'Toyota', 'Land Cruiser FJ40 (1978)', 70_000, 'Inline six · 4WD · steel body', 'The tough classic that conquered every continent.', 0.04],
  ['lexus_lfa', 'Lexus', 'LFA (2012)', 1_000_000, '553 hp V10 · 9,000 rpm · 500 built', 'The best-sounding car ever made.', 0.05, true],
  ['skyline_r34', 'Nissan', 'Skyline GT-R V-Spec II (2002)', 350_000, '276 hp (really 330) RB26 twin-turbo · AWD', 'Godzilla. Finally legal to import.', 0.06, true],
  ['skyline_r32', 'Nissan', 'Skyline GT-R (1991)', 60_000, 'RB26 twin-turbo six · AWD', 'The original Godzilla that won everything.', 0.04, true],
  ['datsun_240z', 'Datsun', '240Z (1971)', 50_000, '151 hp straight six', 'The car that made Japan cool in America.', 0.04],
  ['nsx_91', 'Acura', 'NSX (1991)', 110_000, '270 hp V6 · tuned by Ayrton Senna', 'A Japanese Ferrari you could drive every day.', 0.04, true],
  ['nsx_r', 'Honda', 'NSX-R (2002)', 450_000, '290 hp V6 · stripped and stiffened', 'The holy grail for Honda fans.', 0.05, true],
  ['nsx_type_s', 'Acura', 'NSX Type S (2022)', 220_000, '600 hp hybrid V6 · 350 built', 'The last hybrid NSX.', 0.01, true],
  ['s2000_cr', 'Honda', 'S2000 CR (2009)', 85_000, '237 hp · 9,000 rpm · hardtop', 'A high-revving roadster for the track.', 0.04, true],
  ['integra_r_97', 'Acura', 'Integra Type R (1997)', 70_000, '195 hp VTEC · 8,400 rpm', 'Maybe the best front-wheel-drive car ever.', 0.04, true],
  ['rx7_fd', 'Mazda', 'RX-7 R1 (1993)', 55_000, '255 hp twin-turbo rotary', 'Gorgeous, light and a little fragile.', 0.04, true],
  ['evo_ix', 'Mitsubishi', 'Lancer Evolution IX MR (2006)', 55_000, '286 hp turbo four · AWD', 'A rally car with license plates.', 0.04, true],
  ['subaru_22b', 'Subaru', 'Impreza 22B STi (1998)', 300_000, '276 hp boxer · 424 built', 'The ultimate rally Subaru, in blue with gold wheels.', 0.06, true],
  ['kia_stinger_gt2', 'Kia', 'Stinger GT2 (2023)', 40_000, '368 hp twin-turbo V6', 'A sport sedan nobody expected from Kia. Gone too soon.', -0.04],
  // Europe
  ['ferrari_f40', 'Ferrari', 'F40 (1990)', 3_500_000, '471 hp twin-turbo V8 · no power steering', "Enzo's last car. Raw, loud and the poster on every wall.", 0.06, true],
  ['ferrari_f50', 'Ferrari', 'F50 (1995)', 5_000_000, '513 hp V12 from an F1 car · 349 built', 'A Formula 1 engine for the road.', 0.06, true],
  ['ferrari_enzo', 'Ferrari', 'Enzo (2003)', 4_000_000, '651 hp V12 · 400 built', 'Named for the founder. Sold by invitation.', 0.05, true],
  ['laferrari', 'Ferrari', 'LaFerrari (2015)', 4_000_000, '950 hp hybrid V12 · 499 built', "Ferrari's first hybrid hypercar.", 0.04, true],
  ['ferrari_daytona_sp3', 'Ferrari', 'Daytona SP3 (2023)', 2_500_000, '829 hp V12 · 599 built, all sold', 'A modern tribute to the 1967 Daytona win.', 0.03, true],
  ['ferrari_812_comp', 'Ferrari', '812 Competizione (2022)', 1_200_000, '819 hp V12 · 999 built', 'The last pure V12 Ferrari special.', 0.03, true],
  ['ferrari_458_speciale', 'Ferrari', '458 Speciale (2015)', 550_000, '597 hp V8 · 9,000 rpm', 'The last naturally aspirated mid-engine V8 Ferrari.', 0.04, true],
  ['ferrari_testarossa', 'Ferrari', 'Testarossa (1986)', 150_000, '385 hp flat-12 · side strakes', 'Miami Vice in red.', 0.04, true],
  ['ferrari_daytona_71', 'Ferrari', '365 GTB/4 Daytona (1971)', 700_000, '347 hp V12', 'A front-engine V12 grand tourer from the golden age.', 0.04, true],
  ['ferrari_275', 'Ferrari', '275 GTB/4 (1967)', 3_000_000, '300 hp V12 · Steve McQueen owned one', 'Maybe the most beautiful Ferrari ever.', 0.05, true],
  ['countach_25th', 'Lamborghini', 'Countach 25th Anniversary (1989)', 550_000, '449 hp V12 · scissor doors', 'Every kid in the 80s had this poster.', 0.05, true],
  ['miura_sv', 'Lamborghini', 'Miura P400 SV (1971)', 3_000_000, '385 hp V12 · the first supercar', 'The car that invented the supercar.', 0.05, true],
  ['diablo_vt', 'Lamborghini', 'Diablo VT (1996)', 300_000, '492 hp V12 · AWD', 'A 90s wedge with 200 mph on tap.', 0.05, true],
  ['murcielago_sv', 'Lamborghini', 'Murciélago LP670-4 SV (2010)', 600_000, '661 hp V12 · 186 built', 'The last manual-capable V12 Lambo era, at its wildest.', 0.04, true],
  ['aventador_svj', 'Lamborghini', 'Aventador SVJ (2020)', 650_000, '759 hp V12 · Nürburgring record', 'The last pure V12 Lamborghini.', 0.02, true],
  ['huracan_sto', 'Lamborghini', 'Huracán STO (2023)', 380_000, '631 hp V10 · race-car aero', 'The last V10 Lambo, built for the track.', 0.02, true],
  ['porsche_959', 'Porsche', '959 (1987)', 2_000_000, '444 hp twin-turbo flat-six · AWD', 'The most advanced car of the 80s.', 0.05, true],
  ['carrera_gt', 'Porsche', 'Carrera GT (2005)', 1_700_000, '603 hp V10 · manual · ceramic clutch', 'A V10 race engine and a manual gearbox. Legendary, and scary.', 0.06, true],
  ['porsche_918', 'Porsche', '918 Spyder (2015)', 1_800_000, '887 hp hybrid V8 · 918 built', 'The hypercar that proved hybrids could be fun.', 0.04, true],
  ['porsche_993_turbo', 'Porsche', '911 Turbo (993, 1997)', 250_000, '400 hp twin-turbo · last air-cooled Turbo', 'Air-cooled, all-wheel drive, and beautiful.', 0.05, true],
  ['porsche_964_rs', 'Porsche', '911 Carrera RS (964, 1992)', 350_000, '260 hp air-cooled flat-six · lightweight', 'A stripped-out road racer.', 0.05, true],
  ['porsche_gt3_rs_40', 'Porsche', '911 GT3 RS 4.0 (2011)', 500_000, '493 hp · last Mezger engine · 600 built', 'The last of the race-bred Mezger engines.', 0.05, true],
  ['porsche_dakar', 'Porsche', '911 Dakar (2024)', 400_000, '473 hp flat-six · raised · off-road tires', 'A rally 911, 2,500 built and all sold.', 0.03, true],
  ['porsche_st', 'Porsche', '911 S/T (2024)', 550_000, '518 hp GT3 RS engine · manual · 1,963 built', 'The purest modern 911, sold out instantly.', 0.03, true],
  ['mclaren_f1', 'McLaren', 'F1 (1995)', 20_000_000, '618 hp BMW V12 · center seat · 64 road cars', 'The greatest car ever made, many say.', 0.06, true],
  ['mclaren_p1', 'McLaren', 'P1 (2014)', 1_600_000, '903 hp hybrid V8 · 375 built', 'One third of the hypercar holy trinity.', 0.04, true],
  ['mclaren_senna', 'McLaren', 'Senna (2019)', 1_100_000, '789 hp V8 · 1,764 lb of downforce', 'Named for Ayrton. Built only for lap times.', 0.03, true],
  ['amg_one', 'Mercedes-AMG', 'ONE (2023)', 3_200_000, '1,049 hp F1 hybrid engine · 275 built', 'A real Formula 1 engine for the road.', 0.03, true],
  ['slr_mclaren', 'Mercedes-Benz', 'SLR McLaren (2005)', 450_000, '617 hp supercharged V8', 'A front-engine supercar with swing-up doors.', 0.04, true],
  ['sls_black', 'Mercedes-AMG', 'SLS AMG Black Series (2014)', 450_000, '622 hp V8 · gullwing doors', 'The gullwing, turned into a track weapon.', 0.05, true],
  ['bugatti_eb110', 'Bugatti', 'EB110 GT (1993)', 2_500_000, '553 hp quad-turbo V12 · AWD', 'The forgotten Bugatti, finally appreciated.', 0.05, true],
  ['bugatti_veyron', 'Bugatti', 'Veyron 16.4 (2008)', 1_800_000, '1,001 hp W16 · 253 mph', 'The first 1,000 hp road car.', 0.03, true],
  ['bugatti_chiron', 'Bugatti', 'Chiron (2018)', 3_200_000, '1,479 hp quad-turbo W16 · 500 built', 'The last W16 Bugatti before the Tourbillon.', 0.03, true],
  ['zonda_f', 'Pagani', 'Zonda F (2006)', 6_000_000, '641 hp AMG V12 · 25 coupes', "Horacio Pagani's masterpiece.", 0.06, true],
  ['agera_rs', 'Koenigsegg', 'Agera RS (2017)', 4_500_000, '1,341 hp twin-turbo V8 · 277.9 mph record', 'Set the world speed record on a closed Nevada highway.', 0.05, true],
  ['valkyrie', 'Aston Martin', 'Valkyrie (2023)', 3_500_000, '1,139 hp Cosworth V12 · 11,100 rpm · 150 built', "An F1 designer's road car. Sold out years ago.", 0.03, true],
  ['gma_t50', 'Gordon Murray', 'T.50 (2024)', 4_500_000, '654 hp V12 · 12,100 rpm · fan car · 100 built', "The McLaren F1's true successor.", 0.05, true],
  ['ford_gt_mk4', 'Ford', 'GT Mk IV (2023)', 1_700_000, '800+ hp · track only · 67 built', 'The final, most extreme Ford GT.', 0.03, true],
  ['aston_db5', 'Aston Martin', 'DB5 (1964)', 900_000, '282 hp straight six', "James Bond's car.", 0.05],
  ['jaguar_etype', 'Jaguar', 'E-Type Series 1 (1962)', 250_000, '265 hp straight six · 150 mph', 'Enzo Ferrari called it the most beautiful car ever made.', 0.04],
  ['jaguar_xj220', 'Jaguar', 'XJ220 (1993)', 600_000, '542 hp twin-turbo V6 · 213 mph', 'The fastest car in the world, briefly.', 0.05, true],
  ['bmw_m1', 'BMW', 'M1 (1980)', 700_000, '273 hp straight six · Giugiaro design', 'The only mid-engine BMW, and its first M car.', 0.05, true],
  ['bmw_e30_m3', 'BMW', 'M3 (E30, 1988)', 100_000, '192 hp four · box fenders', 'The touring-car champion for the street.', 0.05, true],
  ['bmw_e46_csl', 'BMW', 'M3 CSL (E46, 2004)', 150_000, '355 hp straight six · carbon roof', 'Lightweight, loud and rare in the US.', 0.05, true],
  ['bmw_z8', 'BMW', 'Z8 (2002)', 250_000, '394 hp V8 · retro roadster', 'A 1950s design with M5 power.', 0.04, true],
  ['audi_r8_manual', 'Audi', 'R8 V10 6-speed manual (2012)', 200_000, '525 hp V10 · gated shifter', 'The gated manual that collectors hunt for.', 0.05, true],
  ['lancia_stratos', 'Lancia', 'Stratos HF Stradale (1974)', 600_000, '190 hp Ferrari V6 · rally champion', 'Built to win the World Rally Championship.', 0.05, true],
  ['vw_bus_samba', 'Volkswagen', 'Type 2 Samba Bus (1963)', 120_000, '21 windows · canvas sunroof', 'The surf and festival icon.', 0.05],
  ['vw_beetle_67', 'Volkswagen', 'Beetle (1967)', 20_000, '53 hp air-cooled four', "The people's car.", 0.03],
]

for (const [id, make, name, price, specs, blurb, drift, fast] of CLASSIC_CARS)
  LUXURY[id] = classic({
    make,
    name,
    price,
    specs,
    blurb,
    drift,
    status: Math.max(1, Math.min(40, Math.round(Math.log10(price / 20_000) * 9))),
    happiness: Math.max(3, Math.min(10, Math.round(Math.log10(price / 10_000) * 2.5))),
    ...(fast ? { fast: true } : {}),
  })

/** Fine wine, whiskey and spirits at roughly 2025 auction and merchant prices. [id, maker, name, price, specs, blurb, yearly drift] */
type BottleRow = [string, string, string, number, string, string, number, Drink]
export type Drink = 'wine' | 'whiskey' | 'spirits'
/** What kind of bottle each wine-category item is; the two original wine lots count as wine. */
export const DRINK_TYPE: Record<string, Drink> = {}
const BOTTLES: BottleRow[] = [
  // Wine
  ['dom_perignon', 'Dom Pérignon', 'Vintage 2013, case of 6', 1_700, '6 bottles · Champagne', 'The default celebration bottle.', 0.02, 'wine'],
  ['krug_clos', 'Krug', "Clos d'Ambonnay 2002", 4_000, '1 bottle · single walled vineyard', 'One of the rarest Champagnes made.', 0.04, 'wine'],
  ['cristal_case', 'Louis Roederer', 'Cristal 2015, case of 12', 4_000, '12 bottles · Champagne', 'Made famous by the czars, and later by rappers.', 0.03, 'wine'],
  ['opus_one', 'Opus One', 'Case of 2019', 5_000, '12 bottles · Napa Valley', 'Mondavi and Rothschild, together in Napa.', 0.03, 'wine'],
  ['screaming_eagle', 'Screaming Eagle', 'Cabernet 2019', 4_500, '1 bottle · cult Napa · mailing list only', 'The cult Napa cab. The waiting list takes years.', 0.06, 'wine'],
  ['harlan_estate', 'Harlan Estate', 'Case of 2016', 12_000, '12 bottles · Napa Valley', "Napa's first growth.", 0.05, 'wine'],
  ['sassicaia', 'Tenuta San Guido', 'Sassicaia 2016, case of 12', 6_000, '12 bottles · Bolgheri', 'The original Super Tuscan.', 0.04, 'wine'],
  ['vega_sicilia', 'Vega Sicilia', 'Único 2011, case of 6', 3_500, '6 bottles · Ribera del Duero', "Spain's most legendary red.", 0.04, 'wine'],
  ['penfolds_grange', 'Penfolds', 'Grange 2018, case of 6', 5_000, '6 bottles · South Australia', "Australia's icon wine.", 0.04, 'wine'],
  ['lafite_case', 'Château Lafite Rothschild', 'Case of 2010', 12_000, '12 bottles · first growth Pauillac', 'The first growth that took China by storm.', 0.04, 'wine'],
  ['latour_case', 'Château Latour', 'Case of 2005', 14_000, '12 bottles · first growth Pauillac', 'Built to last a lifetime.', 0.04, 'wine'],
  ['mouton_45', 'Château Mouton Rothschild', '1945 (victory vintage)', 30_000, '1 bottle · V for victory on the label', 'Among the greatest Bordeaux of the century.', 0.05, 'wine'],
  ['petrus_case', 'Pétrus', 'Case of 2010', 55_000, '12 bottles · Pomerol', 'Tiny production, enormous prices.', 0.05, 'wine'],
  ['cheval_blanc_47', 'Château Cheval Blanc', '1947', 45_000, '1 bottle · Saint-Émilion', 'Ratatouille made it famous. Collectors already knew.', 0.05, 'wine'],
  ['yquem_case', "Château d'Yquem", 'Case of 2001', 9_000, '12 half bottles · Sauternes', 'The sweet wine that ages for a century.', 0.04, 'wine'],
  ['yquem_1811', "Château d'Yquem", '1811 Comet vintage', 120_000, '1 bottle · over 200 years old', 'One of the oldest drinkable wines on earth.', 0.05, 'wine'],
  ['leroy_musigny', 'Domaine Leroy', 'Musigny Grand Cru 2015', 35_000, '1 bottle · Burgundy', 'Lalou Bize-Leroy makes tiny amounts of perfection.', 0.06, 'wine'],
  ['drc_la_tache', 'Domaine de la Romanée-Conti', 'La Tâche 2015, case of 6', 40_000, '6 bottles · Burgundy grand cru', 'The second-most famous DRC.', 0.06, 'wine'],
  ['drc_rc_case', 'Domaine de la Romanée-Conti', 'Romanée-Conti 2018, case of 6', 130_000, '6 bottles · 4.5 acres of vines', 'The most expensive wine on earth by the bottle.', 0.06, 'wine'],
  ['jayer_cros', 'Henri Jayer', 'Cros Parantoux 1990', 50_000, '1 bottle · the late master', "Jayer died in 2006. There won't be more.", 0.07, 'wine'],
  ['rousseau_chambertin', 'Armand Rousseau', 'Chambertin 2010, case of 6', 25_000, '6 bottles · Burgundy grand cru', 'The king of Gevrey-Chambertin.', 0.05, 'wine'],
  ['bordeaux_cellar', 'Bordeaux', 'First growth cellar', 1_200_000, '1,000 bottles · 40 vintages · all five first growths', 'A complete first-growth library from 1961 on.', 0.04, 'wine'],
  ['burgundy_cellar', 'Burgundy', 'Grand cru cellar', 2_500_000, '600 bottles · DRC, Leroy, Rousseau, Jayer', 'A cellar the auction houses would fight over.', 0.06, 'wine'],
  // Whiskey
  ['pappy_15', 'Pappy Van Winkle', '15 Year Family Reserve', 2_500, '1 bottle · wheated bourbon', 'The bourbon everyone hunts for.', 0.05, 'whiskey'],
  ['pappy_23', 'Pappy Van Winkle', '23 Year Family Reserve', 5_500, '1 bottle · wheated bourbon', 'The oldest Pappy, and the hardest to find.', 0.06, 'whiskey'],
  ['btac_set', 'Buffalo Trace', 'Antique Collection set', 3_000, '5 bottles · Stagg, Weller, Handy, Eagle Rare, Sazerac', 'The yearly release bourbon fans camp out for.', 0.05, 'whiskey'],
  ['blantons_set', "Blanton's", 'Full horse-and-jockey set', 2_000, '8 bottles · each stopper spells B-L-A-N-T-O-N-S', 'Collect all eight stoppers.', 0.04, 'whiskey'],
  ['old_fitzgerald', 'Old Fitzgerald', 'Bottled-in-Bond 1960s', 8_000, '1 bottle · Stitzel-Weller dusty', 'Dusty bourbon from the legendary distillery.', 0.06, 'whiskey'],
  ['michters_25', "Michter's", '25 Year Bourbon', 6_000, '1 bottle · a few hundred a year', 'Rarely released and gone in minutes.', 0.05, 'whiskey'],
  ['hibiki_30', 'Suntory', 'Hibiki 30', 8_000, '1 bottle · Japanese blend', 'Japanese whisky at its most refined.', 0.05, 'whiskey'],
  ['yamazaki_55', 'Suntory', 'Yamazaki 55', 800_000, '1 bottle · distilled in 1960 · 100 made', "Japan's oldest single malt.", 0.06, 'whiskey'],
  ['karuizawa_1960', 'Karuizawa', '1960 single cask', 350_000, '1 bottle · closed distillery', 'From a distillery that closed in 2000.', 0.07, 'whiskey'],
  ['macallan_25', 'The Macallan', '25 Year Sherry Oak', 3_000, '1 bottle · Speyside', 'The rich, sherried classic.', 0.04, 'whiskey'],
  ['macallan_m', 'The Macallan', 'M Decanter', 12_000, '1 bottle · Lalique crystal', 'Crystal decanter, rare casks.', 0.04, 'whiskey'],
  ['macallan_1926', 'The Macallan', '1926 Fine and Rare 60 Year', 2_700_000, '1 bottle · 40 made · auction record', 'The most expensive bottle of whisky ever sold.', 0.06, 'whiskey'],
  ['dalmore_62', 'The Dalmore', '62 Year', 250_000, '1 bottle · 12 made', 'One of the oldest Highland malts ever bottled.', 0.05, 'whiskey'],
  ['glenfiddich_50', 'Glenfiddich', '50 Year', 40_000, '1 bottle · very small release', 'Half a century in oak.', 0.05, 'whiskey'],
  ['bowmore_black', 'Bowmore', 'Black Bowmore 1964', 25_000, '1 bottle · Islay', 'A cult Islay malt, dark as coffee.', 0.06, 'whiskey'],
  ['port_ellen', 'Port Ellen', '40 Year', 7_000, '1 bottle · ghost distillery', 'Islay smoke from a distillery that closed in 1983.', 0.06, 'whiskey'],
  ['whiskey_cask', 'Scotch', 'Private whisky cask', 60_000, '1 cask · ~250 bottles after 12 years', 'Buy it new, let it age, and bottle it under your own name.', 0.07, 'whiskey'],
  ['bourbon_library', 'Bourbon', 'Allocated bourbon library', 150_000, "120 bottles · Pappy, BTAC, Michter's and dusties", 'A wall of bottles most people only see online.', 0.05, 'whiskey'],
  // Spirits
  ['louis_xiii', 'Rémy Martin', 'Louis XIII', 5_000, '1 bottle · Baccarat crystal · 100-year blend', 'A century of cognac in a crystal decanter.', 0.03, 'spirits'],
  ['louis_xiii_black', 'Rémy Martin', 'Louis XIII Black Pearl', 30_000, '1 bottle · black crystal', 'The rarest Louis XIII.', 0.04, 'spirits'],
  ['hennessy_paradis', 'Hennessy', 'Paradis Impérial', 3_500, '1 bottle · Grande Champagne', "Hennessy's finest blend.", 0.03, 'spirits'],
  ['clos_azteca', 'Clase Azul', 'Ultra Extra Añejo', 2_000, '1 bottle · hand-painted with platinum', 'Tequila in a ceramic decanter.', 0.02, 'spirits'],
  ['herradura_seleccion', 'Patrón', 'En Lalique: Serie 2', 7_500, '1 bottle · Lalique crystal', 'Extra añejo tequila in crystal.', 0.03, 'spirits'],
  ['appleton_50', 'Appleton Estate', '50 Year Jamaica Independence', 4_000, '1 bottle · rum', 'Rum from the year Jamaica became independent.', 0.04, 'spirits'],
  ['caroni_1974', 'Caroni', '1974 rum', 6_000, '1 bottle · closed Trinidad distillery', 'Ghost rum from a distillery that closed in 2002.', 0.06, 'spirits'],
  ['ultimate_bar', 'Spirits', 'Home bar, fully stocked', 60_000, '200 bottles · every great spirit there is', 'A bar that would make a hotel jealous.', 0.01, 'spirits'],
]

for (const [id, make, name, price, specs, blurb, drift, type] of BOTTLES) {
  DRINK_TYPE[id] = type
  LUXURY[id] = wine({
    make,
    name,
    price,
    specs,
    blurb,
    drift,
    status: Math.max(0, Math.min(14, Math.round(Math.log10(price / 1_000) * 3))),
    happiness: Math.max(1, Math.min(5, Math.round(Math.log10(price / 500)))),
  })
}

/** Older saves used generic names; these are the closest real models. */
export const RENAMED: Record<string, string> = {
  used_sedan: 'toyota_camry',
  luxury_sedan: 's_class',
  armored_suv: 'armored_escalade',
  sports_car: 'porsche_911',
  supercar: 'ferrari_296',
  hypercar: 'jesko',
  classic_car: 'shelby_gt500',
  speedboat: 'mastercraft_x24',
  sailboat: 'beneteau_46',
  motor_yacht: 'sunseeker_68',
  superyacht: 'benetti_oasis',
  prop_plane: 'cirrus_sr22',
  helicopter: 'airbus_h130',
  light_jet: 'hondajet',
  long_range_jet: 'g700',
  luxury_watch: 'submariner',
  rare_watch: 'nautilus',
  diamond_necklace: 'tiffany_necklace',
  rare_gem: 'pink_diamond',
  wine_case: 'margaux_case',
  wine_cellar: 'drc_collection',
}

/** Full display name, maker first. */
export const fullName = (d: LuxuryDef) => (d.make === 'Rare stone' ? d.name : `${d.make} ${d.name}`)

export const CATEGORY_NAMES: Record<LuxuryCategory, string> = {
  car: 'Cars',
  boat: 'Boats',
  plane: 'Planes',
  watch: 'Watches',
  jewelry: 'Jewelry',
  wine: 'Wine & spirits',
  art: 'Art',
}

export const STAFF: Record<StaffRole, { title: string; wage: number; blurb: string; duties: string[]; effect: string; needsOffice?: boolean }> = {
  receptionist: {
    title: 'Receptionist',
    wage: 45_000,
    blurb: 'Answers calls and guards your calendar.',
    duties: ['Greets visitors and runs the front desk', 'Screens calls so only the important ones reach you', 'Books rooms, handles mail and couriers'],
    effect: 'Takes 2 points of strain off running your companies.',
    needsOffice: true,
  },
  assistant: {
    title: 'Executive assistant',
    wage: 110_000,
    blurb: 'Runs your days so you can run your companies.',
    duties: ['Manages your email, calendar and meetings', 'Books every flight, hotel and car', 'Preps a brief before each meeting and follows up after', 'Handles errands, gifts and personal bills'],
    effect: 'Takes 5 points of strain off running your companies.',
  },
  chief_of_staff: {
    title: 'Chief of staff',
    wage: 350_000,
    blurb: 'Your fixer. Reaches people you would never cold-call yourself, and negotiates for you.',
    duties: [
      "Quietly approaches owners about things that aren't for sale, starting with sports teams",
      'Makes the opening offer, handles counter-offers and pushes back on price',
      'Keeps talks confidential until there is a deal',
      'Coordinates your lawyer, banker and assistant',
    ],
    effect: "Unlocks private approaches for teams that aren't selling, and takes 3 points of strain off.",
  },
  chauffeur: {
    title: 'Chauffeur',
    wage: 60_000,
    blurb: 'Drives you everywhere.',
    duties: ['Drives you to work, meetings and events', 'Keeps your cars cleaned, fueled and serviced', 'Waits on call, day or night'],
    effect: '+1 happiness a year, and no scares from driving your fast cars yourself.',
  },
  chef: {
    title: 'Private chef',
    wage: 85_000,
    blurb: 'Healthy meals every day.',
    duties: ['Plans and cooks every meal around your health', 'Shops for the best ingredients', 'Cooks for your dinner parties'],
    effect: '+2 health a year.',
  },
  trainer: {
    title: 'Personal trainer',
    wage: 70_000,
    blurb: 'Keeps you fit and looking good.',
    duties: ['Runs your workouts at home or the gym', 'Sets your diet and recovery plan', 'Travels with you when you want'],
    effect: '+2 health and +1 looks a year.',
  },
  butler: {
    title: 'Butler',
    wage: 90_000,
    blurb: 'Runs the house.',
    duties: ['Manages the housekeepers and grounds crew', 'Receives guests, deliveries and repairmen', 'Keeps the wine, the wardrobe and the house in order'],
    effect: '+2 happiness a year.',
  },
  nanny: {
    title: 'Nanny',
    wage: 50_000,
    blurb: 'Helps raise the kids.',
    duties: ['School runs, homework and bedtime', 'Takes the kids to practice and playdates', 'Covers when you travel'],
    effect: 'Your kids under 14 grow closer to you (+2 a year). Moves on once the youngest turns 14.',
  },
}

export const SECURITY: Record<SecurityTier, { title: string; people: number; cost: number; protection: number; status: number; blurb: string }> = {
  bodyguard: { title: 'Bodyguard', people: 1, cost: 130_000, protection: 0.5, status: 2, blurb: 'One close-protection officer who goes where you go.' },
  detail: {
    title: 'Protection detail',
    people: 3,
    cost: 450_000,
    protection: 0.75,
    status: 4,
    blurb: 'Three officers working in shifts, plus an armored car and a trained driver.',
  },
  team: {
    title: 'Full security team',
    people: 10,
    cost: 1_800_000,
    protection: 0.9,
    status: 7,
    blurb: 'Round-the-clock guards at home and on the road, advance teams for every trip, and a control room.',
  },
  firm: {
    title: 'Private security firm',
    people: 40,
    cost: 6_000_000,
    protection: 0.98,
    status: 10,
    blurb: 'Ex-special forces, threat intelligence, cyber security and guards on every home, island and yacht you own.',
  },
}

/** Your security setup. Older saves had a bodyguard on the staff list instead. */
export function securityOf(s: GameState): { tier: SecurityTier; lead: string } | null {
  if (s.lifestyle.security !== undefined) return s.lifestyle.security
  const old = (s.lifestyle.staff as Record<string, string | undefined>).bodyguard
  return old ? { tier: 'bodyguard', lead: old } : null
}

/** Chance your security stops a theft, kidnapping or a visit from a loan shark's men. */
export const protection = (s: GameState) => {
  const sec = securityOf(s)
  return Math.max(sec ? SECURITY[sec.tier].protection : 0, militiaProtection(s), vampireProtection(s))
}

export function setSecurity(s: GameState, rng: Rng, tier: SecurityTier | null): Outcome | null {
  const now = securityOf(s)
  if (s.character.age < 18 || (now?.tier ?? null) === tier) return null
  const lead = now?.lead ?? rng.pick(STAFF_NAMES)
  const d = tier ? SECURITY[tier] : null
  return {
    text: d
      ? d.people === 1
        ? `You hired ${lead} as your bodyguard for ${fmtMoney(d.cost)} a year.`
        : `You now have ${aOrAn(d.title.toLowerCase())} of ${d.people}, led by ${lead}, for ${fmtMoney(d.cost)} a year.`
      : 'You let your security go.',
    tone: d ? 'good' : 'neutral',
    apply: (g) => {
      delete (g.lifestyle.staff as Record<string, string | undefined>).bodyguard
      g.lifestyle.security = tier ? { tier, lead } : null
    },
  }
}

const STAFF_NAMES = ['Alfred', 'Beatriz', 'Carlos', 'Daphne', 'Elliot', 'Fatima', 'Giles', 'Hana', 'Ivan', 'Juno', 'Klaus', 'Lena']

export const newLifestyle = (): Lifestyle => ({ items: [], staff: {}, office: null, auction: [], orders: [], preowned: [] })

// ---------- Numbers ----------

export const itemsValue = (s: GameState) => s.lifestyle.items.reduce((sum, i) => sum + i.value, 0)

const defFor = (i: LuxuryItem): LuxuryDef | undefined => LUXURY[i.kind]

export type CrewLevel = 'lean' | 'standard' | 'elite'
/** How you staff a yacht or jet: wages, charter appeal, accidents, wear and how much you enjoy it. */
export const CREW_LEVELS: Record<CrewLevel, { label: string; cost: number; charter: number; incident: number; wear: number; joy: number; blurb: string }> = {
  lean: { label: 'A lean crew', cost: 0.7, charter: 0.8, incident: 1.8, wear: 1.4, joy: -1, blurb: 'Cheaper, but stretched thin: more breakdowns, more turnover and fewer charter bookings.' },
  standard: { label: 'A standard crew', cost: 1, charter: 1, incident: 1, wear: 1, joy: 0, blurb: 'A solid, professional crew.' },
  elite: {
    label: 'A top crew',
    cost: 1.5,
    charter: 1.25,
    incident: 0.4,
    wear: 0.6,
    joy: 2,
    blurb: 'Michelin-trained chef, veteran captain or pilots: charter guests rebook and the boat stays immaculate.',
  },
}
/** Yearly crew wages for one item, by how you staff it. */
export const itemCrew = (i: LuxuryItem) => Math.round((defFor(i)?.crew ?? 0) * CREW_LEVELS[i.crewLevel ?? 'standard'].cost)

/** What a staff member costs a year. A chief of staff's pay depends on who you hired. */
export const staffWage = (s: GameState, role: StaffRole) => (role === 'chief_of_staff' ? chiefWage(s) : (STAFF[role]?.wage ?? 0))

/** Yearly running costs: upkeep, crews, staff wages and office rent. */
export function lifestyleCosts(s: GameState) {
  const l = s.lifestyle
  const items = l.items.reduce((sum, i) => sum + Math.round(i.value * (defFor(i)?.upkeep ?? 0.01)) + itemCrew(i), 0)
  const sec = securityOf(s)
  const staff = (Object.keys(l.staff) as StaffRole[]).reduce((sum, r) => sum + staffWage(s, r), 0) + (sec ? SECURITY[sec.tier].cost : 0)
  const office = workplace(s).rent + branchPerks(s).rent
  return { items, staff, office, total: items + staff + office }
}

/** Status points: what people see when they look at you. */
export function status(s: GameState): number {
  const l = s.lifestyle
  const items = l.items.reduce((sum, i) => sum + (defFor(i)?.status ?? Math.min(30, Math.round(Math.log10(Math.max(10, i.value)) * 3))), 0)
  return items + statusExtras.reduce((sum, f) => sum + f(s), 0) + prestige(s) * 2 + Object.keys(l.staff).length * 2 + (securityOf(s) ? SECURITY[securityOf(s)!.tier].status : 0) + estateStatus(s)
}

/** How much your office and staff take off the strain of running many things at once. */
export function relief(s: GameState): number {
  const l = s.lifestyle
  return workplace(s).relief + branchPerks(s).relief + (l.staff.receptionist ? 2 : 0) + (l.staff.assistant ? 5 : 0) + (l.staff.chief_of_staff ? 3 : 0)
}

/** Office prestige, 0-10, which helps reputation, pitches and board seats. */
export const prestige = (s: GameState) => Math.min(10, workplace(s).prestige + branchPerks(s).prestige)

/** Your place on the Fortune Ledger 400, the rich list. Null when you're not on it. */
export function richRank(worth: number): number | null {
  const cutoff = 2_900_000_000
  if (worth < cutoff) return null
  return Math.max(1, Math.round(400 * Math.pow(cutoff / worth, 1.35)))
}

// ---------- Buying and selling ----------

// ---------- How you buy it ----------

export interface SalesTerms {
  /** Sold new at dealerships (or authorized dealers and shops). */
  dealer: boolean
  /** Can be ordered straight from the maker. */
  direct: boolean
  /** Years from a factory order to delivery; 0 means it ships right away. */
  lead: number
  /** Dealer price over MSRP for hot models. */
  markup: number
  /** The maker only sells to buyers with at least this net worth. */
  exclusive?: number
  /** The maker only sells to people who already own one of its cars. */
  needsHistory?: boolean
  /** No longer made: only found used or at auction. */
  classic?: boolean
}

const TERMS: Record<string, Partial<SalesTerms>> = {
  ...Object.fromEntries(CLASSIC_CARS.map((r) => [r[0], { classic: true }])),
  cadillac_celestiq: { dealer: false, lead: 1, exclusive: 20e6 },
  bentley_batur: { dealer: false, lead: 2, exclusive: 50e6, needsHistory: true },
  aston_valhalla: { dealer: false, lead: 1, exclusive: 20e6 },
  koenigsegg_gemera: { dealer: false, lead: 3, exclusive: 50e6 },
  venom_f5: { dealer: false, lead: 2, exclusive: 30e6 },
  lotus_evija: { dealer: false, lead: 1, exclusive: 20e6 },
  jeep_wrangler_392: { markup: 1.05 },
  tesla_model_3: { dealer: false, lead: 0 },
  armored_escalade: { dealer: false, lead: 1 },
  porsche_911: { markup: 1.05 },
  ferrari_296: { markup: 1.2 },
  mclaren_750s: { markup: 1.1 },
  sf90: { dealer: false, lead: 1, exclusive: 5e6, needsHistory: true },
  revuelto: { dealer: false, lead: 2, exclusive: 10e6 },
  utopia: { dealer: false, lead: 2, exclusive: 50e6 },
  jesko: { dealer: false, lead: 3, exclusive: 75e6 },
  tourbillon: { dealer: false, lead: 3, exclusive: 100e6 },
  shelby_gt500: { classic: true },
  ferrari_250_gto: { classic: true },
  azimut_grande: { dealer: false, lead: 2, exclusive: 50e6 },
  benetti_oasis: { dealer: false, lead: 2, exclusive: 100e6 },
  lurssen_100: { dealer: false, lead: 4, exclusive: 2e9 },
  airbus_h130: { dealer: false, lead: 1 },
  pilatus_pc12: { dealer: false, lead: 1 },
  hondajet: { dealer: false, lead: 1, exclusive: 20e6 },
  citation_cj4: { dealer: false, lead: 1, exclusive: 30e6 },
  challenger_3500: { dealer: false, lead: 2, exclusive: 100e6 },
  g700: { dealer: false, lead: 2, exclusive: 300e6 },
  global_8000: { dealer: false, lead: 2, exclusive: 300e6 },
  bbj_max: { dealer: false, lead: 3, exclusive: 1e9 },
  submariner: { markup: 1.3 },
  nautilus: { dealer: false, lead: 2, exclusive: 10e6 },
  rm_11: { dealer: false, lead: 1, exclusive: 25e6 },
  grandmaster: { dealer: false, lead: 3, exclusive: 250e6 },
  pink_diamond: { dealer: false, lead: 0, exclusive: 20e6 },
  rivian_r1s: { dealer: false, lead: 0 },
  honda_civic_type_r: { markup: 1.15 },
  toyota_gr_corolla: { markup: 1.1 },
  porsche_gt3: { dealer: false, lead: 1, exclusive: 3e6, needsHistory: true },
  porsche_gt3rs: { dealer: false, lead: 1, exclusive: 5e6, needsHistory: true },
  porsche_gt4rs: { markup: 1.25 },
  bmw_m4_csl: { markup: 1.2 },
  corvette_zr1: { markup: 1.2 },
  nissan_gtr_nismo: { markup: 1.15 },
  ferrari_12cilindri: { dealer: false, lead: 1, exclusive: 10e6, needsHistory: true },
  lambo_temerario: { markup: 1.1, lead: 1 },
  tesla_model_y: { dealer: false, lead: 0 },
  cybertruck: { dealer: false, lead: 0 },
  lucid_sapphire: { dealer: false, lead: 0 },
  model_s_plaid: { dealer: false, lead: 0 },
  g63: { markup: 1.1 },
  urus: { markup: 1.1 },
  purosangue: { dealer: false, lead: 2, exclusive: 10e6, needsHistory: true },
  mclaren_w1: { dealer: false, lead: 2, exclusive: 50e6 },
  nevera: { dealer: false, lead: 1, exclusive: 25e6 },
  ferrari_f80: { dealer: false, lead: 3, exclusive: 75e6, needsHistory: true },
  hemi_cuda: { classic: true },
  gullwing: { classic: true },
  swan_65: { dealer: false, lead: 2 },
  sanlorenzo_sx112: { dealer: false, lead: 2, exclusive: 60e6 },
  feadship_75: { dealer: false, lead: 3, exclusive: 1e9 },
  oceanco_110: { dealer: false, lead: 4, exclusive: 3e9 },
  vision_jet: { dealer: false, lead: 1 },
  tbm_960: { dealer: false, lead: 1 },
  phenom_300: { dealer: false, lead: 1, exclusive: 25e6 },
  aw139: { dealer: false, lead: 1, exclusive: 30e6 },
  praetor_600: { dealer: false, lead: 1, exclusive: 75e6 },
  g280: { dealer: false, lead: 1, exclusive: 75e6 },
  falcon_10x: { dealer: false, lead: 3, exclusive: 300e6 },
  bbj_787: { dealer: false, lead: 4, exclusive: 5e9 },
  rolex_gmt: { markup: 1.6 },
  rolex_daytona: { markup: 1.9 },
  patek_aquanaut: { markup: 2 },
  patek_ref_5711: { dealer: false, lead: 2, exclusive: 50e6 },
  ap_royal_oak_perpetual: { markup: 1.3 },
  fp_journe_chronometre: { dealer: false, lead: 2, exclusive: 5e6 },
  rm_27: { dealer: false, lead: 1, exclusive: 50e6 },
  vc_berkley: { dealer: false, lead: 4, exclusive: 1e9 },
  jacob_billionaire: { dealer: false, lead: 1, exclusive: 200e6 },
  graff_hallucination: { dealer: false, lead: 1, exclusive: 1e9 },
  harry_winston_emerald: { dealer: false, lead: 0, exclusive: 50e6 },
  graff_lesedi: { dealer: false, lead: 0, exclusive: 1e9 },
  blue_diamond: { dealer: false, lead: 0, exclusive: 200e6 },
}

const LEAD: Record<Exclude<LuxuryCategory, 'art'>, number> = { car: 1, boat: 1, plane: 1, watch: 0, jewelry: 0, wine: 0 }

export function salesTerms(kind: string): SalesTerms {
  const d = LUXURY[kind]
  const t = TERMS[kind] ?? {}
  return { dealer: !t.classic, direct: !t.classic, lead: LEAD[d.category], markup: 1, ...t, ...(t.classic ? { dealer: false, direct: false } : {}) }
}

/** What a dealer asks today. */
export const dealerPrice = (kind: string) => {
  const raw = LUXURY[kind].price * salesTerms(kind).markup
  // Cheap pieces keep their exact price; dearer ones round to the nearest $100.
  return raw < 10_000 ? Math.round(raw) : Math.round(raw / 100) * 100
}

export const DEPOSIT = 0.25
export const AUTO_RATE = 0.07
export const AUTO_YEARS = 5
/** Dealers finance cars, boats and small planes, with 20% down. */
export const AUTO_DOWN = 0.2
export const canFinance = (kind: string) => {
  const d = LUXURY[kind]
  return salesTerms(kind).dealer && (d.category === 'car' || d.category === 'boat' || d.category === 'plane') && dealerPrice(kind) <= 2_000_000
}

const ownsMake = (s: GameState, make: string) => s.lifestyle.items.some((i) => LUXURY[i.kind]?.make === make)

/** Why the maker won't sell to you, before anything your relationship with them changes. */
export function directProblemBase(s: GameState, kind: string): string | null {
  const d = LUXURY[kind]
  const t = salesTerms(kind)
  if (!t.direct) return 'No longer made'
  if (t.exclusive && netWorth(s) < t.exclusive) return `By invitation only: ${d.make} sells to buyers worth ${fmtMoney(t.exclusive)}+`
  if (t.needsHistory && !ownsMake(s, d.make)) return `${d.make} only offers this to existing ${d.make} owners`
  return null
}

/** Why the maker won't sell to you, if it won't. Good customers and friends inside get let in sooner. */
export function directProblem(s: GameState, kind: string): string | null {
  const d = LUXURY[kind]
  const perks = makerPerks(s, kind)
  if (perks.access) return null
  const coming = comingProblem(s, kind)
  if (coming) return coming
  const t = salesTerms(kind)
  if (!t.direct) return 'No longer made'
  const bar = t.exclusive ? t.exclusive * perks.wealthCut : 0
  if (bar && netWorth(s) < bar) return `By invitation only: ${d.make} sells to buyers worth ${fmtMoney(bar)}+${perks.wealthCut < 1 ? ' (lowered for you)' : ''}`
  if (t.needsHistory && !ownsMake(s, d.make) && !perks.history) return `${d.make} only offers this to existing ${d.make} owners`
  return null
}

/** The dealer price for you: VIPs pay list. */
export const dealerPriceFor = (s: GameState, kind: string) =>
  Math.round((makerPerks(s, kind).noMarkup ? Math.min(dealerPrice(kind), Math.round(LUXURY[kind].price)) : dealerPrice(kind)) * (LUXURY[kind].category === 'car' ? dealerCut(s) : 1))

/** Factory lead time for you: the inner circle gets theirs a year sooner. */
export const leadFor = (s: GameState, kind: string) => {
  const lead = salesTerms(kind).lead
  return makerPerks(s, kind).faster && !comingProblem(s, kind) ? Math.max(0, lead - 1) : lead
}

/** New models made up during the game go into the catalog alongside the fixed ones. */
export function registerKind(kind: string, def: LuxuryDef, terms: Partial<SalesTerms>) {
  LUXURY[kind] = def
  TERMS[kind] = terms
}
export function unregisterKind(kind: string) {
  delete LUXURY[kind]
  delete TERMS[kind]
}

const addItem = (g: GameState, kind: string, price: number, name = fullName(LUXURY[kind])) => {
  const id = newId(g, 'lux')
  g.lifestyle.items.push({ id, kind, name, category: LUXURY[kind].category, value: price, boughtFor: price, since: g.character.age })
  return id
}

/** Buy today from a dealership, paying cash or financing it. */
export function buyLuxury(s: GameState, kind: string, finance = false): Outcome | null {
  const d = LUXURY[kind]
  if (!d || s.character.age < 16 || !salesTerms(kind).dealer) return null
  const price = dealerPriceFor(s, kind)
  const down = finance ? Math.round(price * AUTO_DOWN) : price
  if ((finance && (!canFinance(kind) || s.character.age < 18)) || s.money < down) return null
  const where = d.category === 'watch' || d.category === 'jewelry' ? 'an authorized dealer' : d.category === 'wine' ? 'a wine merchant' : 'a dealership'
  return {
    text: `You bought ${aOrAn(fullName(d))} from ${where} for ${fmtMoney(price)}${price > d.price ? ` (${fmtMoney(price - d.price)} over MSRP)` : ''}${finance ? `, putting ${fmtMoney(down)} down and financing the rest at ${Math.round(AUTO_RATE * 100)}%` : ''}.`,
    tone: 'good',
    money: -down,
    stats: { happiness: Math.ceil(d.happiness / 2) + 2 },
    apply: (g) => {
      // Your own dealership makes the sale.
      if (d.category === 'car') bookJob(g, 'car_dealership', price, `${fullName(d)} for you`)
      const itemId = addItem(g, kind, price)
      noteCustomer(g, kind, price, 'dealer')
      if (finance) {
        const balance = price - down
        g.loans.push({
          id: newId(g, 'loan'),
          kind: 'auto',
          itemId,
          balance,
          rate: AUTO_RATE + creditPremium(g),
          payment: annuityPayment(balance, AUTO_RATE + creditPremium(g), AUTO_YEARS),
        })
      }
    },
  }
}

/** Order straight from the maker at MSRP. Big-ticket items take a deposit now and the rest on delivery. */
export function orderDirect(s: GameState, kind: string): Outcome | null {
  const d = LUXURY[kind]
  if (!d || s.character.age < 18 || directProblem(s, kind)) return null
  const lead = leadFor(s, kind)
  const deposit = lead ? Math.round(d.price * DEPOSIT) : d.price
  if (s.money < deposit) return null
  if (!lead)
    return {
      text: `You bought ${aOrAn(fullName(d))} straight from ${d.make} for ${fmtMoney(d.price)}.`,
      tone: 'good',
      money: -d.price,
      stats: { happiness: Math.ceil(d.happiness / 2) + 2 },
      apply: (g) => {
        addItem(g, kind, d.price)
        noteCustomer(g, kind, d.price, 'direct')
      },
    }
  return {
    text: `You ordered ${aOrAn(fullName(d))} from ${d.make} for ${fmtMoney(d.price)}, paying a ${fmtMoney(deposit)} deposit. Delivery in about ${lead} year${lead > 1 ? 's' : ''}.`,
    tone: 'good',
    money: -deposit,
    stats: { happiness: 3 },
    apply: (g) => {
      g.lifestyle.orders = [...(g.lifestyle.orders ?? []), { id: newId(g, 'order'), kind, paid: deposit, balance: d.price - deposit, readyAt: g.character.age + lead }]
      noteCustomer(g, kind, d.price, 'direct')
    },
  }
}

/** Walk away from an order. The deposit is not refunded. */
export function cancelOrder(s: GameState, id: string): Outcome | null {
  const o = s.lifestyle.orders?.find((x) => x.id === id)
  if (!o) return null
  return {
    text: `You canceled your ${fullName(LUXURY[o.kind])} order and lost the ${fmtMoney(o.paid)} deposit.`,
    tone: 'bad',
    apply: (g) => void (g.lifestyle.orders = g.lifestyle.orders!.filter((x) => x.id !== id)),
  }
}

export function buyPreowned(s: GameState, listingId: string): Outcome | null {
  const l = s.lifestyle.preowned?.find((x) => x.id === listingId)
  if (!l || s.character.age < 16 || s.money < l.price) return null
  const name = preownedName(s, l)
  return {
    text: `You bought a pre-owned ${name} for ${fmtMoney(l.price)}.`,
    tone: 'good',
    money: -l.price,
    stats: { happiness: Math.ceil(LUXURY[l.kind].happiness / 2) + 1 },
    apply: (g) => {
      g.lifestyle.preowned = g.lifestyle.preowned!.filter((x) => x.id !== listingId)
      addItem(g, l.kind, l.price, name)
      noteCustomer(g, l.kind, l.price, 'used')
    },
  }
}

/** Model year plus maker and model, except for classics whose name already has the year. */
export function preownedName(s: GameState, l: PreownedListing) {
  const d = LUXURY[l.kind]
  return salesTerms(l.kind).classic ? fullName(d) : `${s.character.birthYear + s.character.age - l.years} ${fullName(d)}`
}

/** This year's used market: cheaper for most things, above list price for rare ones. */
function preownedListings(s: GameState, rng: Rng): PreownedListing[] {
  const kinds = Object.keys(LUXURY).filter((k) => !k.startsWith('cy_') && ['car', 'boat', 'plane', 'watch'].includes(LUXURY[k].category))
  // Collector cars that aren't made anymore turn up at auctions and specialist dealers every year.
  const classics = kinds.filter((k) => LUXURY[k].category === 'car' && salesTerms(k).classic)
  const picks = [...Array.from({ length: 10 }, () => rng.pick(kinds)), ...Array.from({ length: 6 }, () => rng.pick(classics))]
  return [...new Set(picks)]
    .map((kind) => {
      const d = LUXURY[kind]
      const t = salesTerms(kind)
      let years: number
      let price: number
      if (t.classic) {
        years = 0
        price = d.price * rng.float(0.85, 1.25)
      } else if (t.exclusive || d.drift > 0) {
        // Flippers resell limited models for more than list.
        years = rng.int(1, 3)
        price = d.price * rng.float(1.2, 2.2)
      } else {
        years = rng.int(1, 8)
        price = Math.max(d.price * 0.25, d.price * Math.pow(1 + d.drift, years) * rng.float(0.9, 1.05))
      }
      const use = d.category === 'car' ? `${(years * rng.int(4, 12) * 1000).toLocaleString('en-US')} miles` : d.category === 'watch' ? undefined : `${years * rng.int(60, 300)} hours`
      const odo = t.classic && d.category === 'car' ? `${(rng.int(2, 60) * 1000).toLocaleString('en-US')} original miles` : undefined
      return { id: newId(s, 'used'), kind, years, miles: years ? use : odo, price: Math.round(price / 500) * 500 }
    })
    .sort((a, b) => a.price - b.price)
}

/** Factory orders arrive; the balance is due on delivery or the deposit is lost. */
function deliverOrders(s: GameState) {
  const l = s.lifestyle
  for (const o of [...(l.orders ?? [])]) {
    if (s.character.age < o.readyAt) continue
    const d = LUXURY[o.kind]
    l.orders = l.orders!.filter((x) => x !== o)
    if (s.money >= o.balance) {
      s.money -= o.balance
      addItem(s, o.kind, d.price)
      s.stats.happiness = clamp(s.stats.happiness + Math.ceil(d.happiness / 2) + 2)
      addLog(s, `Your ${fullName(d)} was delivered! You paid the remaining ${fmtMoney(o.balance)}.`, 'good')
    } else {
      addLog(s, `Your ${fullName(d)} was ready, but you couldn't pay the ${fmtMoney(o.balance)} balance. ${d.make} kept your deposit and sold it to someone else.`, 'bad')
    }
  }
}

export function buyArt(s: GameState, lotId: string): Outcome | null {
  const lot = s.lifestyle.auction.find((x) => x.id === lotId)
  if (!lot || s.character.age < 18 || s.money < lot.price) return null
  return {
    text: `You won "${lot.title}" by ${lot.artist} at auction for ${fmtMoney(lot.price)}.`,
    tone: 'good',
    money: -lot.price,
    stats: { happiness: 4 },
    apply: (g) => {
      g.lifestyle.auction = g.lifestyle.auction.filter((x) => x.id !== lotId)
      g.lifestyle.items.push({
        id: newId(g, 'art'),
        kind: 'art',
        name: `"${lot.title}" by ${lot.artist}`,
        category: 'art',
        value: lot.price,
        boughtFor: lot.price,
        since: g.character.age,
      })
    },
  }
}

/** Sells an item. Art goes to auction, where the hammer price can surprise you. */
export function sellLuxury(s: GameState, rng: Rng, id: string): Outcome | null {
  const item = s.lifestyle.items.find((x) => x.id === id)
  if (!item) return null
  const price = Math.round(item.category === 'art' ? item.value * rng.float(0.7, 1.45) : item.value * 0.92)
  const gain = price - item.boughtFor
  // A financed vehicle pays off its loan from the sale.
  const owed = s.loans.filter((x) => x.itemId === id).reduce((sum, x) => sum + x.balance, 0)
  return {
    text:
      item.category === 'art'
        ? `${item.name} sold at auction for ${fmtMoney(price)}${gain >= 0 ? `, ${fmtMoney(gain)} more than you paid` : `, ${fmtMoney(-gain)} less than you paid`}.`
        : `You sold your ${item.name} for ${fmtMoney(price)}${owed ? `, and ${fmtMoney(owed)} of it paid off the loan` : ''}.`,
    tone: gain >= 0 ? 'good' : 'neutral',
    money: price - owed,
    capitalGain: gain,
    apply: (g) => {
      g.lifestyle.items = g.lifestyle.items.filter((x) => x.id !== id)
      g.loans = g.loans.filter((x) => x.itemId !== id)
      if (item.category !== 'art') noteSale(g, item.kind, item.since)
    },
  }
}

/** Open a bottle from the cellar. */
export function drinkWine(s: GameState, id: string): Outcome | null {
  const item = s.lifestyle.items.find((x) => x.id === id && x.category === 'wine')
  if (!item) return null
  return {
    text: `You opened ${item.kind === 'drc_collection' || /cellar|library|bar,/.test(item.name) ? 'the best bottles from your collection' : `your ${item.name}`} with friends. Worth every penny.`,
    tone: 'good',
    stats: { happiness: Math.max(3, Math.min(14, Math.round(Math.log10(Math.max(1, item.value) / 200) * 3))), health: -1 },
    closeness: { friend: 3, spouse: 3 },
    apply: (g) => void (g.lifestyle.items = g.lifestyle.items.filter((x) => x.id !== id)),
  }
}

export function hireStaff(s: GameState, rng: Rng, role: StaffRole): Outcome | null {
  const def = STAFF[role]
  if (s.character.age < 18 || s.lifestyle.staff[role]) return null
  if (def.needsOffice && !hasRealOffice(s)) return null
  const name = rng.pick(STAFF_NAMES)
  return {
    text: `You hired ${name} as your ${def.title.toLowerCase()} for ${fmtMoney(def.wage)} a year.`,
    tone: 'good',
    stats: { happiness: 2 },
    apply: (g) => void (g.lifestyle.staff[role] = name),
  }
}

export function fireStaff(s: GameState, role: StaffRole): Outcome | null {
  const name = s.lifestyle.staff[role]
  if (!name) return null
  return { text: `You let ${name}, your ${STAFF[role].title.toLowerCase()}, go.`, tone: 'neutral', apply: (g) => void delete g.lifestyle.staff[role] }
}

// ---------- Yearly ----------

const ARTISTS = ['Mara Kessler', 'Jun Takeda', 'Lucien Moreau', 'Ada Okonkwo', 'Viktor Hale', 'Sofia Brandt', 'Teo Alvarez', 'Ines Duarte', 'Rafael Lind', 'Noor Haddad']
const TITLES = ['Untitled (Blue)', 'Harbor at Dusk', 'The Long Table', 'Self-Portrait with Fox', 'Composition No. 7', 'Red Field', 'Girl on a Bicycle', 'Night Garden', 'Broken Clock', 'Study in Gold']

function auctionLots(s: GameState, rng: Rng): ArtLot[] {
  return Array.from({ length: 5 }, () => {
    // Most pieces are modest; a few are museum grade.
    const price = Math.round(Math.pow(10, rng.float(4.5, 7.9)) / 1000) * 1000
    return { id: newId(s, 'lot'), title: rng.pick(TITLES), artist: rng.pick(ARTISTS), price }
  })
}

/** Values drift, bills arrive, staff do their jobs. Returns the year's lifestyle costs. */
export function lifestyleTick(s: GameState, rng: Rng): number {
  const l = s.lifestyle
  deliverOrders(s)
  officeTick(s)
  if (s.character.age >= 16) l.preowned = preownedListings(s, worldRng(s, WORLD.preowned))
  for (const i of l.items) {
    const d = defFor(i)
    // Your own wine ages by its score: great vintages gain, ordinary ones fade.
    // Spirits stop aging in the bottle; only rare old bottlings gain with collectors.
    const spirit = i.kind === 'own_spirit' ? ((i.score ?? 90) >= 95 && (i.aged ?? 0) >= 18 ? 0.06 : 0) + (rng.next() - 0.5) * 0.04 : undefined
    const own = spirit ?? (i.kind === 'own_wine' ? ((i.score ?? 90) >= 95 ? 0.08 : (i.score ?? 90) >= 92 ? 0.04 : -0.04) + (rng.next() - 0.5) * 0.06 : undefined)
    let change = own ?? (d ? d.drift + (rng.next() - 0.5) * 2 * d.swing : 0.03 + (rng.next() - 0.5) * 0.4)
    // Now and then an artist becomes a sensation, or falls out of fashion.
    if (i.category === 'art' && rng.chance(0.04)) {
      change = rng.chance(0.6) ? rng.float(1, 4) : -0.6
      addLog(s, change > 0 ? `The art world fell in love with the artist behind ${i.name}. Its value soared.` : `The artist behind ${i.name} fell out of fashion.`, change > 0 ? 'good' : 'bad')
    }
    // Cars bottom out instead of becoming worthless.
    const floor = d ? d.price * (d.category === 'car' || d.category === 'boat' || d.category === 'plane' ? 0.12 : 0.3) : 0
    i.value = Math.max(floor, Math.round(i.value * (1 + change)))
  }

  // Owning nice things is fun, but the thrill wears off past a point.
  const joy = Math.min(8, new Set(l.items.map((i) => i.category)).size * 2)
  const staff = l.staff
  s.stats.happiness = clamp(s.stats.happiness + joy / 2 + (staff.butler ? 2 : 0) + (staff.chauffeur ? 1 : 0))
  s.stats.health = clamp(s.stats.health + (staff.chef ? 2 : 0) + (staff.trainer ? 2 : 0))
  s.stats.looks = clamp(s.stats.looks + (staff.trainer ? 1 : 0) + Math.min(2, l.items.reduce((sum, i) => sum + (defFor(i)?.looks ?? 0), 0) / 3))
  if (staff.nanny) for (const kid of s.family.filter((r) => r.relation === 'child' && r.alive && r.age < 14)) kid.closeness = clamp(kid.closeness + 2)
  if (staff.nanny && !s.family.some((r) => r.relation === 'child' && r.alive && r.age < 14)) {
    addLog(s, `With the kids grown, ${staff.nanny} the nanny moved on.`, 'neutral')
    delete staff.nanny
  }

  if (s.character.age >= 18) l.auction = auctionLots(s, worldRng(s, WORLD.auction))
  return lifestyleCosts(s).total
}

import { bookJob } from './perks'
import { COMPANY_IDS, REGION_NAMES } from './companies'
import { estatesOf } from './estates'
import { CITIES, priceFactor } from './places'
import { LOCATIONS, landFactor } from './realestate'
import type { Rng } from './rng'
import type { GameState, LocationId, Outcome } from './types'
import { addLog, aOrAn, clamp, fmtMoney, newId } from './util'
import { exclusiveBoost } from './venues'
import { bump, companyOf, holderAt, knownOf, personOf, execTitle, traitMatch, worldOf, type ExecRole } from './world'

// Golf clubs you build and run: a real place, a style and an architect, then members, upgrades,
// staff and events. Each club keeps its own books and shows on the Businesses page.

// ---------- Types ----------

export type GolfPlan = 'nine_hole' | 'public_18' | 'country_club' | 'championship'
/** The five spots from before courses went on real land. */
export type GolfLocation = 'florida' | 'arizona' | 'california' | 'scotland' | 'hawaii'
export type GolfStyle = 'parkland' | 'links' | 'desert' | 'oceanside' | 'mountain'
export type GolfSite = 'suburbs' | 'countryside' | 'beach' | 'mountains'
export type ArchitectId = 'hollis' | 'marsh' | 'fairweather' | 'okafor' | 'ashby' | 'delacroix'
export type GolfUpgrade = 'clubhouse' | 'range' | 'spa' | 'lodge' | 'restaurant' | 'homesites' | 'redesign'
export type GolfPricing = 'accessible' | 'standard' | 'exclusive'
export type StaffLevel = 0 | 1 | 2
export type GolfEvent = 'member_guest' | 'charity_proam' | 'club_championship' | 'bid_tour' | 'bid_major'

export interface Notable {
  name: string
  /** What they do, for the member list. */
  who: string
  /** A real executive from the connected world. */
  personId?: string
  /** Trouble that could follow them into the club. */
  baggage?: string
  since: number
}

export interface GolfBuildJob {
  kind: GolfUpgrade
  yearsLeft: number
  cost: number
}

export interface GolfBooks {
  lines: Record<string, number>
  revenue: number
  costs: number
  profit: number
  rounds: number
}

export interface GolfCourse {
  id: string
  name: string
  plan: GolfPlan
  /** Old courses only. */
  location?: GolfLocation
  city?: string
  site?: GolfSite
  style?: GolfStyle
  architect?: ArchitectId
  /** Design quality, 0-100. */
  quality?: number
  signature?: string
  /** 0-100. Falls each year unless you keep the course up. */
  condition: number
  members: number
  /** People waiting to join a private club. */
  waitlist?: number
  pricing?: GolfPricing
  /** Green fee for one round, before the pricing level. */
  pro?: StaffLevel
  superintendent?: StaffLevel
  upgrades?: GolfUpgrade[]
  building?: GolfBuildJob[]
  redesigns?: number
  /** Homesites along the fairways not sold yet. */
  lotsLeft?: number
  lotsSold?: number
  notables?: Notable[]
  applicants?: Notable[]
  /** A pro event won at bid, played next year. */
  hosting?: 'tour' | 'major'
  majors?: number
  /** What the land cost (zero if it was already yours, or for old courses). */
  land?: number
  yearsLeft: number
  cost: number
  value: number
  since: number
  lastProfit: number
  /** Pro tournaments hosted. */
  hosted: number
  books?: GolfBooks
  /** Each course is held in its own LLC, so trouble at one can't reach the others. */
  llc?: string
  /** Moved under your golf company. */
  held?: boolean
  /** Profit by year, oldest first, up to 6. */
  history?: number[]
}

// ---------- Catalog ----------

export type PlanKind = 'public' | 'private' | 'resort'

export const GOLF_PLANS: Record<
  GolfPlan,
  {
    name: string
    blurb: string
    kind: PlanKind
    holes: 9 | 18
    cost: number
    years: number
    acres: number
    upkeep: number
    rounds: number
    fee: number
    capacity: number
    dues: number
    initiation: number
    quality: number
    status: number
  }
> = {
  nine_hole: {
    name: '9-hole public course',
    blurb: 'A friendly local course. Green fees pay the bills.',
    kind: 'public',
    holes: 9,
    cost: 3_000_000,
    years: 1,
    acres: 60,
    upkeep: 550_000,
    rounds: 24_000,
    fee: 32,
    capacity: 0,
    dues: 0,
    initiation: 0,
    quality: -12,
    status: 2,
  },
  public_18: {
    name: '18-hole public course',
    blurb: 'A full course open to everyone. Rounds and carts pay the bills.',
    kind: 'public',
    holes: 18,
    cost: 10_000_000,
    years: 2,
    acres: 150,
    upkeep: 2_000_000,
    rounds: 34_000,
    fee: 62,
    capacity: 0,
    dues: 0,
    initiation: 0,
    quality: 0,
    status: 4,
  },
  country_club: {
    name: 'Private country club',
    blurb: 'Members only. They pay to join and yearly dues. Comes with a clubhouse.',
    kind: 'private',
    holes: 18,
    cost: 28_000_000,
    years: 2,
    acres: 180,
    upkeep: 5_200_000,
    rounds: 0,
    fee: 0,
    capacity: 450,
    dues: 19_000,
    initiation: 45_000,
    quality: 3,
    status: 8,
  },
  championship: {
    name: 'Championship resort course',
    blurb: 'Built to host pros. A few hundred members, and golfers fly in to pay top dollar for a round. Comes with a clubhouse.',
    kind: 'resort',
    holes: 18,
    cost: 60_000_000,
    years: 3,
    acres: 220,
    upkeep: 7_500_000,
    rounds: 16_000,
    fee: 240,
    capacity: 300,
    dues: 30_000,
    initiation: 150_000,
    quality: 6,
    status: 14,
  },
}

export const GOLF_STYLES: Record<GolfStyle, { name: string; blurb: string; prestige: number; upkeep: number }> = {
  parkland: {
    name: 'Parkland',
    blurb: 'Tree-lined fairways and lush greens. Fits anywhere.',
    prestige: 0,
    upkeep: 1,
  },
  links: {
    name: 'Links',
    blurb: 'Firm, windswept dunes by the sea, the way the game began.',
    prestige: 5,
    upkeep: 0.9,
  },
  desert: {
    name: 'Desert',
    blurb: 'Emerald fairways cut through rock and cactus. Thirsty.',
    prestige: 2,
    upkeep: 1.25,
  },
  oceanside: {
    name: 'Oceanside',
    blurb: 'Holes along the cliffs over the water. The most coveted golf there is.',
    prestige: 8,
    upkeep: 1.15,
  },
  mountain: {
    name: 'Mountain',
    blurb: 'Big drops and big views. Short season, long memories.',
    prestige: 4,
    upkeep: 1.1,
  },
}

export const GOLF_SITES: Record<
  GolfSite,
  {
    name: string
    location: LocationId
    pull: number
    prestige: number
    landShare: number
  }
> = {
  suburbs: {
    name: 'Suburbs',
    location: 'suburbs',
    pull: 1.15,
    prestige: 0,
    landShare: 1,
  },
  countryside: {
    name: 'Countryside',
    location: 'countryside',
    pull: 0.85,
    prestige: 1,
    landShare: 1,
  },
  /** Only a few holes touch the water; most of the land is behind the beach. */
  beach: {
    name: 'Waterfront',
    location: 'beach',
    pull: 1.05,
    prestige: 4,
    landShare: 0.35,
  },
  mountains: {
    name: 'Mountains',
    location: 'mountains',
    pull: 0.9,
    prestige: 3,
    landShare: 0.8,
  },
}

const DESERT_STATES = ['AZ', 'NV', 'NM', 'UT']
const DESERT_COUNTRIES = ['ae', 'sa', 'qa', 'eg', 'ma']

export const ARCHITECTS: Record<
  ArchitectId,
  {
    name: string
    tier: string
    mult: number
    quality: number
    style: GolfStyle
    blurb: string
  }
> = {
  hollis: {
    name: 'Hollis & Crane',
    tier: 'Local firm',
    mult: 0.85,
    quality: 44,
    style: 'parkland',
    blurb: 'Solid, playable courses on a budget.',
  },
  marsh: {
    name: 'Dale Marsh',
    tier: 'Regional designer',
    mult: 1,
    quality: 56,
    style: 'desert',
    blurb: 'Busy all over the Sun Belt. Knows water and sand.',
  },
  fairweather: {
    name: 'Ian Fairweather',
    tier: 'Renowned',
    mult: 1.3,
    quality: 68,
    style: 'links',
    blurb: 'A Scot who moves as little earth as he can.',
  },
  okafor: {
    name: 'Grace Okafor',
    tier: 'Renowned',
    mult: 1.35,
    quality: 70,
    style: 'mountain',
    blurb: 'Bold routing through hard ground. Her courses climb the rankings.',
  },
  ashby: {
    name: 'Martin Ashby',
    tier: 'Star architect',
    mult: 1.7,
    quality: 80,
    style: 'parkland',
    blurb: 'Three of his courses have hosted majors.',
  },
  delacroix: {
    name: 'Céline Delacroix',
    tier: 'Legend',
    mult: 2.2,
    quality: 88,
    style: 'oceanside',
    blurb: 'Her cliffside holes are on every top-ten list. Takes one project a year.',
  },
}

export const GOLF_UPGRADES: Record<
  GolfUpgrade,
  {
    name: string
    blurb: string
    cost: number
    years: number
    upkeep: number
    rating: number
    demand: number
    minPlan?: PlanKind[]
  }
> = {
  clubhouse: {
    name: 'Clubhouse',
    blurb: 'Locker rooms, a bar and a grill room. Members expect one.',
    cost: 0.18,
    years: 1,
    upkeep: 900_000,
    rating: 3,
    demand: 0.1,
  },
  range: {
    name: 'Practice range & short game area',
    blurb: 'Range balls, lessons and a reason to come every day.',
    cost: 0.05,
    years: 1,
    upkeep: 250_000,
    rating: 2,
    demand: 0.05,
  },
  spa: {
    name: 'Spa & fitness center',
    blurb: 'Brings families in. Members renew.',
    cost: 0.12,
    years: 1,
    upkeep: 700_000,
    rating: 1,
    demand: 0.07,
  },
  lodge: {
    name: 'Golf lodge (60 rooms)',
    blurb: 'Golfers stay the weekend. Big for resort courses.',
    cost: 0.4,
    years: 2,
    upkeep: 2_000_000,
    rating: 3,
    demand: 0.05,
  },
  restaurant: {
    name: 'Signature restaurant',
    blurb: 'A real chef. Outsiders book tables, members bring guests.',
    cost: 0.08,
    years: 1,
    upkeep: 1_200_000,
    rating: 1,
    demand: 0.03,
  },
  homesites: {
    name: 'Homesites along the fairways',
    blurb: 'Lay out lots along the holes and sell them off over the years. Owners become members.',
    cost: 0.15,
    years: 1,
    upkeep: 100_000,
    rating: 0,
    demand: 0.06,
  },
  redesign: {
    name: 'Redesign by the architect',
    blurb: 'Bring the architect back to rework holes. Raises the design, up to three times.',
    cost: 0.25,
    years: 1,
    upkeep: 0,
    rating: 0,
    demand: 0,
  },
}

export const PRICING: Record<
  GolfPricing,
  {
    name: string
    price: number
    init: number
    demand: number
    prestige: number
  }
> = {
  accessible: {
    name: 'Accessible',
    price: 0.7,
    init: 0.5,
    demand: 1.35,
    prestige: -3,
  },
  standard: { name: 'Standard', price: 1, init: 1, demand: 1, prestige: 0 },
  exclusive: {
    name: 'Exclusive',
    price: 1.6,
    init: 3,
    demand: 0.6,
    prestige: 6,
  },
}

export const STAFF = {
  pro: [
    { name: 'No head pro', salary: 0 },
    { name: 'Club pro', salary: 160_000 },
    { name: 'Former tour player', salary: 650_000 },
  ],
  superintendent: [
    { name: 'Grounds crew only', salary: 0 },
    { name: 'Superintendent', salary: 130_000 },
    { name: 'Elite superintendent', salary: 320_000 },
  ],
} as const

export const GOLF_EVENTS: Record<GolfEvent, { name: string; blurb: string; cost: number }> = {
  member_guest: {
    name: 'Member-guest tournament',
    blurb: 'Members bring friends. Fewer quit this year, and you meet one of your notable members.',
    cost: 60_000,
  },
  charity_proam: {
    name: 'Charity pro-am',
    blurb: 'Pros, celebrities and execs play for a cause. Good for your image and your network.',
    cost: 600_000,
  },
  club_championship: {
    name: 'Club championship',
    blurb: 'Enter it yourself. Your handicap decides your chances.',
    cost: 25_000,
  },
  bid_tour: {
    name: 'Bid for a pro tour event',
    blurb: 'Host a week on the pro tour next year: tickets, TV and sponsors.',
    cost: 1_500_000,
  },
  bid_major: {
    name: 'Bid for a major',
    blurb: 'The biggest week in golf. Needs a top-30 course built for it.',
    cost: 6_000_000,
  },
}

/** Old spots: Pebble Beach, Scotland and Maui charge more. */
const OLD_SPOTS: Record<GolfLocation, { name: string; mult: number; style: GolfStyle }> = {
  florida: { name: 'Florida', mult: 1, style: 'parkland' },
  arizona: { name: 'Scottsdale, Arizona', mult: 0.9, style: 'desert' },
  california: {
    name: 'Pebble Beach, California',
    mult: 1.6,
    style: 'oceanside',
  },
  scotland: { name: 'Scottish links', mult: 1.2, style: 'links' },
  hawaii: { name: 'Maui, Hawaii', mult: 1.5, style: 'oceanside' },
}

// ---------- Where and what ----------

export const kindOf = (c: GolfCourse) => GOLF_PLANS[c.plan].kind
export const placeName = (c: GolfCourse) => (c.city && CITIES[c.city] ? CITIES[c.city].label : c.location ? OLD_SPOTS[c.location].name : 'Unknown')
export const hasUpgrade = (c: GolfCourse, u: GolfUpgrade) => !!c.upgrades?.includes(u)

/** Styles the land and climate allow in a city. */
export function stylesFor(cityId: string, site: GolfSite): GolfStyle[] {
  const city = CITIES[cityId]
  if (!city) return ['parkland']
  const out: GolfStyle[] = ['parkland']
  if (city.coast && (site === 'beach' || site === 'countryside')) out.push('links')
  if (city.coast && site === 'beach') out.push('oceanside')
  if ((city.state && DESERT_STATES.includes(city.state)) || DESERT_COUNTRIES.includes(city.country)) out.push('desert')
  if (city.mountain && (site === 'mountains' || site === 'countryside')) out.push('mountain')
  return out
}

export function sitesFor(cityId: string): GolfSite[] {
  const city = CITIES[cityId]
  if (!city) return ['countryside']
  return (['suburbs', 'countryside', 'beach', 'mountains'] as GolfSite[]).filter((x) =>
    x === 'beach' ? !!city.coast : x === 'mountains' ? !!city.mountain : x === 'suburbs' ? city.size !== 'town' : true,
  )
}

/** What golfers there can pay, against a typical US city. */
function payFactor(c: GolfCourse) {
  if (c.city && CITIES[c.city]) return CITIES[c.city].wage ** 0.5 * CITIES[c.city].price ** 0.25
  return c.location ? OLD_SPOTS[c.location].mult : 1
}

/** How many golfers live close enough to play. */
function pullOf(c: GolfCourse) {
  const city = c.city ? CITIES[c.city] : undefined
  const size = city ? (city.size === 'metro' ? 1.25 : city.size === 'city' ? 1 : 0.7) : 1
  return size * (c.site ? GOLF_SITES[c.site].pull : 1)
}

/** Big tracts zoned for recreation sell far below house lots, and less so in pricey places. */
const TRACT = 0.35

export function landCost(s: GameState, cityId: string, site: GolfSite, plan: GolfPlan) {
  const g = GOLF_SITES[site]
  const perAcre = LOCATIONS[g.location].land.residential * TRACT * landFactor(cityId, g.location) ** 0.6 * (s.market.index / 100)
  return Math.round((GOLF_PLANS[plan].acres * perAcre * g.landShare) / 100_000) * 100_000
}

export function courseCost(plan: GolfPlan, cityId: string, style: GolfStyle, architect: ArchitectId) {
  const p = GOLF_PLANS[plan]
  return Math.round((p.cost * ARCHITECTS[architect].mult * GOLF_STYLES[style].upkeep * priceFactor(cityId) ** 0.3) / 100_000) * 100_000
}

/** Land you already own in that city that a course fits on. */
export function landFor(s: GameState, cityId: string, plan: GolfPlan) {
  const need = GOLF_PLANS[plan].acres
  return s.properties.filter((p) => p.kind === 'land' && !p.build && !p.sky && !p.campus && p.city === cityId && p.location !== 'downtown' && p.acres >= need && !p.partner)
}

const HOLE_WORDS: Record<GolfStyle, string[]> = {
  parkland: ['an island green ringed by oaks', 'a dogleg around a lake', 'a downhill par 3 over a creek', 'a tree-lined par 5 that rewards two big shots'],
  links: ['a blind par 4 over the dunes', 'a pot bunker in the middle of the green', 'a par 3 straight into the sea wind', 'a long par 5 along the beach'],
  desert: ['a carry over a dry wash', 'a green set into red rock', 'a par 3 over a waste area of cactus and sand', 'a drivable par 4 to a sunken green'],
  oceanside: ['a par 3 across a cove to a cliffside green', 'a fairway that hugs the cliffs', 'a green on a rock point with surf on three sides', 'a finishing hole along the seawall'],
  mountain: ['a tee shot that drops 200 feet', 'a green beside a waterfall', 'a par 3 across a canyon', 'a par 5 with the whole valley behind it'],
}
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th', '13th', '14th', '15th', '16th', '17th', '18th']

function signatureHole(rng: Rng, style: GolfStyle, holes: number) {
  return `The ${ORD[rng.int(2, holes - 1)]}: ${rng.pick(HOLE_WORDS[style])}.`
}

// ---------- Ratings ----------

/** The course itself: architect, style, plan and redesigns. */
export const qualityOf = (c: GolfCourse) => clamp(c.quality ?? 50)

/** Fairway Magazine's rating: design, condition, setting, the clubhouse and what it has hosted. */
export function ratingOf(c: GolfCourse) {
  const setting = (c.style ? GOLF_STYLES[c.style].prestige : 0) + (c.site ? GOLF_SITES[c.site].prestige : 0)
  const amenities = (c.upgrades ?? []).reduce((sum, u) => sum + GOLF_UPGRADES[u].rating, 0)
  const history = Math.min(6, c.hosted + (c.majors ?? 0) * 2)
  return clamp(Math.round(qualityOf(c) * 0.62 + c.condition * 0.22 + setting + amenities + history))
}

/** World ranking: only the very best courses make the Top 100. */
export function rankOf(c: GolfCourse): number | null {
  const r = ratingOf(c)
  if (c.yearsLeft || GOLF_PLANS[c.plan].holes < 18 || r < 80) return null
  return Math.max(1, Math.min(100, Math.round(101 - (r - 80) * 5)))
}

/** How sought-after membership is: rating, notable members, exclusivity and your fame. */
export function prestigeOf(s: GameState, c: GolfCourse) {
  const notables = Math.min(15, (c.notables ?? []).length * 1.5)
  return clamp(Math.round(ratingOf(c) * 0.7 + notables + PRICING[c.pricing ?? 'standard'].prestige + s.renown.fame / 10 + exclusiveBoost(s, c.id)))
}

export const greenFee = (c: GolfCourse) => Math.round(GOLF_PLANS[c.plan].fee * payFactor(c) * (0.55 + ratingOf(c) / 100) * PRICING[c.pricing ?? 'standard'].price)
export const duesOf = (c: GolfCourse) => Math.round((GOLF_PLANS[c.plan].dues * payFactor(c) * (0.55 + ratingOf(c) / 100) * PRICING[c.pricing ?? 'standard'].price) / 500) * 500
export const initiationOf = (c: GolfCourse) => Math.round((GOLF_PLANS[c.plan].initiation * payFactor(c) * (0.55 + ratingOf(c) / 100) * PRICING[c.pricing ?? 'standard'].init) / 5000) * 5000
export const lotPrice = (c: GolfCourse) => {
  const lf = c.city ? landFactor(c.city, c.site ? GOLF_SITES[c.site].location : 'suburbs') : payFactor(c)
  return Math.round((450_000 * lf ** 0.7 * (0.6 + ratingOf(c) / 100) * (c.pricing === 'exclusive' ? 1.3 : 1)) / 10_000) * 10_000
}

/** Rough worth: about 11x operating profit, never below 60% of the build, plus land, unsold lots and a trophy premium for ranked courses. */
export function golfValue(c: GolfCourse) {
  if (c.yearsLeft) return Math.round(c.cost * 0.6 + (c.land ?? 0))
  return c.value
}

function revalue(s: GameState, c: GolfCourse) {
  // One-off money (lot sales, new members' initiation) counts for less than steady income.
  const lumpy = (c.books?.lines['Homesite sales'] ?? 0) + (c.books?.lines['Initiation fees'] ?? 0) * 0.7
  const op = c.books ? c.books.profit - lumpy : c.lastProfit
  const rank = rankOf(c)
  const trophy = rank ? c.cost * (0.15 + (100 - rank) / 100) : 0
  const lots = (c.lotsLeft ?? 0) * lotPrice(c) * 0.5
  c.value = Math.round(Math.max(c.cost * 0.6, op * 11 + c.cost * 0.3) + (c.land ?? 0) + trophy + lots)
  void s
}

/** Fills in fields older courses don't have. */
export function upgradeCourse(c: GolfCourse) {
  const p = GOLF_PLANS[c.plan]
  if (!c.style) c.style = c.location ? OLD_SPOTS[c.location].style : 'parkland'
  if (!c.architect) c.architect = c.plan === 'championship' ? 'ashby' : c.plan === 'country_club' ? 'marsh' : 'hollis'
  if (c.quality === undefined) c.quality = clamp(ARCHITECTS[c.architect].quality + p.quality + (ARCHITECTS[c.architect].style === c.style ? 4 : 0))
  if (!c.signature) c.signature = `The ${ORD[((c.name.length * 7) % (p.holes - 2)) + 2]}: ${HOLE_WORDS[c.style][c.name.length % 4]}.`
  c.pricing ??= 'standard'
  c.pro ??= p.kind === 'public' ? 0 : 1
  c.superintendent ??= 1
  c.upgrades ??= p.kind === 'public' ? [] : ['clubhouse']
  c.building ??= []
  c.notables ??= []
  c.applicants ??= []
  c.history ??= []
  c.waitlist ??= 0
  c.llc ??= `${c.name} LLC`
  return c
}

// ---------- Building ----------

export interface GolfBuild {
  plan: GolfPlan
  cityId: string
  site: GolfSite
  style: GolfStyle
  architect: ArchitectId
  /** Land you already own, instead of buying it. */
  landId?: string
  name: string
}

export function golfQuote(s: GameState, b: GolfBuild) {
  const course = courseCost(b.plan, b.cityId, b.style, b.architect)
  const land = b.landId ? 0 : landCost(s, b.cityId, b.site, b.plan)
  return { course, land, total: course + land }
}

export function golfBuildProblem(s: GameState, b: GolfBuild): string | null {
  if (s.character.age < 21) return 'You need to be 21'
  if (!CITIES[b.cityId]) return 'Pick a city'
  if (!sitesFor(b.cityId).includes(b.site)) return `No ${GOLF_SITES[b.site].name.toLowerCase()} land there`
  if (!stylesFor(b.cityId, b.site).includes(b.style)) return `A ${GOLF_STYLES[b.style].name.toLowerCase()} course doesn't fit there`
  if (b.architect === 'delacroix' && estatesOf(s).golf.some((c) => c.architect === 'delacroix' && c.yearsLeft)) return `${ARCHITECTS.delacroix.name} takes one project at a time`
  if (b.landId && !landFor(s, b.cityId, b.plan).some((p) => p.id === b.landId)) return 'That land is not big enough'
  const q = golfQuote(s, b)
  if (s.money < q.total) return `Needs ${fmtMoney(q.total)}`
  return null
}

export function buildGolf(s: GameState, rng: Rng, b: GolfBuild): Outcome | null {
  if (golfBuildProblem(s, b)) return null
  const p = GOLF_PLANS[b.plan]
  const q = golfQuote(s, b)
  const arch = ARCHITECTS[b.architect]
  const title = b.name.trim() || `${s.character.lastName} ${p.kind === 'private' ? 'Country Club' : p.kind === 'resort' ? 'Golf Links' : 'Golf Club'}`
  const signature = signatureHole(rng, b.style, p.holes)
  const city = CITIES[b.cityId]
  return {
    text: `You broke ground on ${title}, ${aOrAn(GOLF_STYLES[b.style].name.toLowerCase())} ${p.name.toLowerCase()} near ${city.label}, designed by ${arch.name}. ${q.land ? `The land cost ${fmtMoney(q.land)} and the` : 'It goes on your own land. The'} course costs ${fmtMoney(q.course)}. It opens in ${p.years} year${p.years > 1 ? 's' : ''}.`,
    tone: 'good',
    money: -q.total,
    stats: { happiness: 4 },
    apply: (g) => {
      bookJob(g, 'construction', q.course, title, p.years)
      if (b.landId) {
        const lot = g.properties.find((x) => x.id === b.landId)!
        const left = lot.acres - p.acres
        if (left < 1) g.properties = g.properties.filter((x) => x.id !== b.landId)
        else {
          lot.value = Math.round((lot.value * left) / lot.acres)
          lot.acres = Math.round(left * 100) / 100
        }
      }
      const e = (g.estates ??= { islands: [], listings: [], golf: [] })
      e.golf.push(
        upgradeCourse({
          id: newId(g, 'golf'),
          name: title,
          plan: b.plan,
          city: b.cityId,
          site: b.site,
          style: b.style,
          architect: b.architect,
          quality: clamp(arch.quality + p.quality + (arch.style === b.style ? 4 : 0)),
          signature,
          condition: 92,
          members: 0,
          yearsLeft: p.years,
          cost: q.course,
          land: q.land,
          value: q.total,
          since: g.character.age,
          lastProfit: 0,
          hosted: 0,
        }),
      )
    },
  }
}

// ---------- The group ----------

/** The company that runs all your courses. */
export const groupName = (s: GameState) => s.holdings?.golf?.name ?? `${s.character.lastName} Golf Group`
const heldGolf = (s: GameState) => estatesOf(s).golf.filter((c) => c.held)

/** All your courses together: what they earned last year and what they're worth. */
export function groupTotals(s: GameState) {
  const golf = heldGolf(s)
  const lines: Record<string, number> = {}
  for (const c of golf) for (const [k, v] of Object.entries(c.books?.lines ?? {})) lines[k] = (lines[k] ?? 0) + v
  const revenue = golf.reduce((sum, c) => sum + (c.books?.revenue ?? 0), 0)
  const costs = golf.reduce((sum, c) => sum + (c.books?.costs ?? 0), 0)
  const value = golf.reduce((sum, c) => sum + golfValue(c), 0)
  const members = golf.reduce((sum, c) => sum + c.members, 0)
  const rounds = golf.reduce((sum, c) => sum + (c.books?.rounds ?? 0), 0)
  return {
    lines,
    revenue,
    costs,
    profit: revenue - costs,
    value,
    members,
    rounds,
    count: golf.length,
  }
}

/** A buyer pays more for a whole portfolio of courses than for each one alone. */
export const groupPremium = (n: number) => (n >= 5 ? 0.12 : n >= 3 ? 0.08 : n >= 2 ? 0.05 : 0)

export function sellGroup(s: GameState): Outcome | null {
  const t = groupTotals(s)
  if (t.count < 2) return null
  const price = Math.round(t.value * 0.95 * (1 + groupPremium(t.count)))
  const basis = heldGolf(s).reduce((sum, c) => sum + c.cost + (c.land ?? 0), 0)
  return {
    text: `You sold ${groupName(s)}, all ${t.count} courses, to a golf management company for ${fmtMoney(price)}. A portfolio sells for more than the courses one at a time.`,
    tone: 'good',
    money: price,
    capitalGain: price - basis,
    apply: (g) => void (g.estates!.golf = g.estates!.golf.filter((c) => !c.held)),
  }
}

// ---------- Running it ----------

const courseOf = (s: GameState, id: string) => estatesOf(s).golf.find((c) => c.id === id)
const live = (g: GameState, id: string) => upgradeCourse(g.estates!.golf.find((c) => c.id === id)!)

export const RENOVATE_SHARE = 0.08

export function renovateGolf(s: GameState, id: string): Outcome | null {
  const c = courseOf(s, id)
  const cost = c ? Math.round(c.cost * RENOVATE_SHARE) : 0
  if (!c || c.yearsLeft || c.condition >= 95 || s.money < cost) return null
  return {
    text: `You re-grassed the greens and redid the bunkers at ${c.name} for ${fmtMoney(cost)}.`,
    tone: 'good',
    money: -cost,
    apply: (g) => void (live(g, id).condition = 100),
  }
}

export function sellGolf(s: GameState, id: string): Outcome | null {
  const c = courseOf(s, id)
  if (!c) return null
  const price = Math.round(golfValue(c) * 0.95)
  return {
    text: `You sold ${c.name} for ${fmtMoney(price)}.`,
    tone: price >= c.cost + (c.land ?? 0) ? 'good' : 'neutral',
    money: price,
    capitalGain: price - c.cost - (c.land ?? 0),
    apply: (g) => void (g.estates!.golf = g.estates!.golf.filter((x) => x.id !== id)),
  }
}

export const upgradeCost = (c: GolfCourse, u: GolfUpgrade) => Math.round((c.cost * GOLF_UPGRADES[u].cost) / 100_000) * 100_000

export function upgradeProblem(s: GameState, c: GolfCourse | undefined, u: GolfUpgrade): string | null {
  if (!c) return 'No such course'
  if (c.yearsLeft) return 'Wait until it opens'
  if (c.building?.some((b) => b.kind === u)) return 'Already being built'
  if (u === 'redesign') {
    if ((c.redesigns ?? 0) >= 3) return 'Redesigned three times already'
    if (qualityOf(c) >= 100) return 'Already perfect'
  } else if (hasUpgrade(c, u)) return 'Already built'
  if (u === 'homesites' && GOLF_PLANS[c.plan].holes < 18) return 'Needs 18 holes'
  if (u === 'lodge' && kindOf(c) === 'public' && c.plan === 'nine_hole') return 'Too small for a lodge'
  if (s.money < upgradeCost(c, u)) return `Needs ${fmtMoney(upgradeCost(c, u))}`
  return null
}

export function buildUpgrade(s: GameState, id: string, u: GolfUpgrade): Outcome | null {
  const c = courseOf(s, id)
  if (upgradeProblem(s, c, u)) return null
  const d = GOLF_UPGRADES[u]
  const cost = upgradeCost(c!, u)
  return {
    text:
      u === 'redesign'
        ? `${ARCHITECTS[c!.architect ?? 'hollis'].name} is back at ${c!.name} to rework the holes, for ${fmtMoney(cost)}.`
        : `Work started on ${aOrAn(d.name.toLowerCase())} at ${c!.name}, for ${fmtMoney(cost)}. Ready in ${d.years} year${d.years > 1 ? 's' : ''}.`,
    tone: 'good',
    money: -cost,
    apply: (g) => void live(g, id).building!.push({ kind: u, yearsLeft: d.years, cost }),
  }
}

export function setStaff(s: GameState, id: string, role: 'pro' | 'superintendent', level: StaffLevel): Outcome | null {
  const c = courseOf(s, id)
  if (!c || (c[role] ?? 0) === level) return null
  const d = STAFF[role][level]
  return {
    text: level ? `${c.name} hired ${aOrAn(d.name.toLowerCase())} for ${fmtMoney(d.salary)} a year.` : `${c.name} let its ${role === 'pro' ? 'head pro' : 'superintendent'} go.`,
    tone: 'neutral',
    apply: (g) => void (live(g, id)[role] = level),
  }
}

export function setPricing(s: GameState, id: string, pricing: GolfPricing): Outcome | null {
  const c = courseOf(s, id)
  if (!c || (c.pricing ?? 'standard') === pricing) return null
  return {
    text: `${c.name} is now ${PRICING[pricing].name.toLowerCase()}: ${kindOf(c) === 'public' ? `${fmtMoney(greenFee({ ...c, pricing }))} a round` : `${fmtMoney(initiationOf({ ...c, pricing }))} to join and ${fmtMoney(duesOf({ ...c, pricing }))} a year in dues`}.`,
    tone: 'neutral',
    apply: (g) => void (live(g, id).pricing = pricing),
  }
}

// ---------- Members ----------

const CELEB_JOBS = ['actor', 'singer', 'retired quarterback', 'talk show host', 'tech founder', 'hedge fund manager', 'NBA legend', 'film director', 'surgeon', 'senator']
const BAGGAGE = ['under SEC investigation', 'in a messy public divorce', 'known for a temper on the course', 'sued by former partners', 'fresh off a tabloid scandal']
const EXEC_ROLES: ExecRole[] = ['ceo', 'chair', 'cfo', 'coo', 'sales']

function newApplicant(s: GameState, rng: Rng, c: GolfCourse): Notable | null {
  const taken = new Set([...(c.notables ?? []), ...(c.applicants ?? [])].map((n) => n.personId ?? n.name))
  if (rng.chance(0.55)) {
    for (let i = 0; i < 6; i++) {
      const co = companyOf(s, rng.pick(COMPANY_IDS))
      const e = co && holderAt(s, co, rng.pick(EXEC_ROLES))
      if (!co || !e || taken.has(e.id)) continue
      if (e.trait !== 'golfer' && rng.chance(0.4)) continue
      return {
        name: e.name,
        who: `${execTitle(s, co, e)} of ${co.short}`,
        personId: e.id,
        since: s.character.age,
      }
    }
  }
  const pool = REGION_NAMES.us
  const female = rng.chance(0.4)
  const name = `${rng.pick(female ? pool.female : pool.male)} ${rng.pick(pool.last)}`
  if (taken.has(name)) return null
  return {
    name,
    who: aOrAn(rng.pick(CELEB_JOBS)),
    baggage: rng.chance(0.18) ? rng.pick(BAGGAGE) : undefined,
    since: s.character.age,
  }
}

export function answerApplicant(s: GameState, rng: Rng, id: string, index: number, yes: boolean): Outcome | null {
  const c = courseOf(s, id)
  const a = c?.applicants?.[index]
  if (!c || !a) return null
  const p = GOLF_PLANS[c.plan]
  if (yes && c.members >= p.capacity) return null
  const fee = initiationOf(c)
  const scandal = yes && !!a.baggage && rng.chance(0.35)
  return {
    text: yes
      ? `The membership committee approved ${a.name}, ${a.who}, who paid ${fmtMoney(fee)} to join ${c.name}.${scandal ? ` Then the news broke: ${a.name} is ${a.baggage}. A few members quit in protest.` : ''}`
      : `The committee turned down ${a.name}. Word gets around: ${c.name} is hard to get into.`,
    tone: scandal ? 'bad' : yes ? 'good' : 'neutral',
    apply: (g) => {
      const x = live(g, id)
      x.applicants = x.applicants!.filter((_, i) => i !== index)
      if (!yes) {
        if (a.personId) {
          const co = personOf(g, a.personId)?.companyId
          if (co) worldOf(g).goodwill[co] = Math.max(-50, (worldOf(g).goodwill[co] ?? 0) - 2)
        }
        return
      }
      x.notables = [...x.notables!, { ...a, since: g.character.age }].slice(-15)
      x.members += 1
      x.books = x.books ?? {
        lines: {},
        revenue: 0,
        costs: 0,
        profit: 0,
        rounds: 0,
      }
      g.money += fee
      if (scandal) {
        x.members = Math.max(0, x.members - Math.round(p.capacity * 0.04))
        g.renown.image = clamp(g.renown.image - 3)
      }
    },
  }
}

/** A round with one of your notable members. Executives get closer, and some join your circle. */
export function playWith(s: GameState, rng: Rng, id: string, index: number): Outcome | null {
  const c = courseOf(s, id)
  const n = c?.notables?.[index]
  if (!c || !n || c.yearsLeft) return null
  const good = rng.chance(0.55)
  if (n.personId && personOf(s, n.personId)) {
    const e = personOf(s, n.personId)!
    const gain = (knownOf(s, e.id) ? rng.int(8, 14) : rng.int(16, 24)) + (e.trait === 'golfer' ? 6 : 0) + (traitMatch(s, e.trait) ? 2 : 0)
    return {
      text: `You played eighteen at ${c.name} with ${n.name}, ${n.who}.${good ? ' You talked business on the back nine and parted as friends.' : ' Pleasant enough, if a little quiet.'}`,
      tone: 'good',
      stats: { happiness: 3, health: 1 },
      apply: (g) => {
        bump(g, e.id, good ? gain : Math.round(gain / 2))
        const w = worldOf(g)
        w.goodwill[e.companyId] = Math.min(60, (w.goodwill[e.companyId] ?? 0) + 2)
      },
    }
  }
  return {
    text: `You played a round at ${c.name} with ${n.name}, ${n.who}.${good ? ' The photos ended up online, and people noticed.' : ''}`,
    tone: 'good',
    stats: { happiness: 4, health: 1 },
    apply: (g) => {
      if (good) g.renown.fame = clamp(g.renown.fame + 1)
    },
  }
}

// ---------- Events ----------

export function eventProblem(s: GameState, c: GolfCourse | undefined, ev: GolfEvent): string | null {
  if (!c) return 'No such course'
  if (c.yearsLeft) return 'Wait until it opens'
  const cost = GOLF_EVENTS[ev].cost
  if (s.money < cost) return `Needs ${fmtMoney(cost)}`
  if (ev === 'member_guest' && kindOf(c) === 'public') return 'Private and resort clubs only'
  if ((ev === 'bid_tour' || ev === 'bid_major') && c.hosting) return `Already hosting a ${c.hosting === 'major' ? 'major' : 'tour event'} next year`
  if (ev === 'bid_tour' && (GOLF_PLANS[c.plan].holes < 18 || ratingOf(c) < 72)) return 'Needs 18 holes rated 72+'
  if (ev === 'bid_major' && (c.plan !== 'championship' || (rankOf(c) ?? 999) > 30)) return 'Needs a championship course ranked in the top 30'
  return null
}

export const bidOdds = (c: GolfCourse, ev: 'bid_tour' | 'bid_major') =>
  ev === 'bid_tour' ? Math.min(0.9, 0.3 + (ratingOf(c) - 72) / 30) : Math.min(0.7, 0.15 + (30 - (rankOf(c) ?? 30)) / 50 + (c.hosted ? 0.1 : 0))

export function runEvent(s: GameState, rng: Rng, id: string, ev: GolfEvent): Outcome | null {
  const c = courseOf(s, id)
  if (eventProblem(s, c, ev)) return null
  const cost = GOLF_EVENTS[ev].cost
  const base = { money: -cost, tone: 'good' as const }
  if (ev === 'member_guest') {
    const n = c!.notables?.length ? rng.int(0, c!.notables.length - 1) : -1
    const who = n >= 0 ? c!.notables![n] : undefined
    return {
      ...base,
      text: `${c!.name} held its member-guest. ${who ? `You were paired with ${who.name}, ${who.who}.` : 'Everyone stayed late at the bar.'} Members won't be quitting this year.`,
      stats: { happiness: 3 },
      apply: (g) => {
        const x = live(g, id)
        x.waitlist = (x.waitlist ?? 0) + rng.int(5, 20)
        x.books = {
          ...(x.books ?? {
            lines: {},
            revenue: 0,
            costs: 0,
            profit: 0,
            rounds: 0,
          }),
        }
        ;(x as GolfCourse & { loyal?: number }).loyal = g.character.age
        if (who?.personId && personOf(g, who.personId)) bump(g, who.personId, rng.int(6, 10))
      },
    }
  }
  if (ev === 'charity_proam') {
    const raised = Math.round((cost * rng.float(2, 5)) / 10_000) * 10_000
    const met: string[] = []
    return {
      ...base,
      text: `The ${c!.name} Charity Pro-Am raised ${fmtMoney(raised)} for children's hospitals. Pros, celebrities and executives played.`,
      stats: { happiness: 5 },
      apply: (g) => {
        g.renown.image = clamp(g.renown.image + 3)
        g.renown.fame = clamp(g.renown.fame + 1)
        for (let i = 0; i < 2; i++) {
          const co = companyOf(g, rng.pick(COMPANY_IDS))
          const e = co && holderAt(g, co, rng.pick(EXEC_ROLES))
          if (!co || !e) continue
          bump(g, e.id, knownOf(g, e.id) ? rng.int(5, 9) : rng.int(14, 22))
          met.push(`${e.name} (${execTitle(g, co, e)}, ${co.short})`)
        }
        if (met.length) addLog(g, `At the pro-am you got to know ${met.join(' and ')}.`, 'good')
      },
    }
  }
  if (ev === 'club_championship') {
    const h = handicapOf(s)
    const win = rng.chance(Math.max(0.02, Math.min(0.85, (22 - h) / 26)))
    return {
      ...base,
      text: win
        ? `You won the ${c!.name} club championship with a handicap of ${h}! Your name goes on the board in the clubhouse.`
        : `You played the ${c!.name} club championship and finished ${rng.pick(['in the middle of the pack', 'near the bottom', 'in the top ten'])}.`,
      stats: { happiness: win ? 10 : 3, health: 1 },
      apply: (g) => {
        const e = g.estates!
        e.titles = (e.titles ?? 0) + (win ? 1 : 0)
        e.handicap = Math.max(0, Math.round((handicapOf(g) - 0.4) * 10) / 10)
      },
    }
  }
  // Bids for pro events.
  const won = rng.chance(bidOdds(c!, ev))
  const kind = ev === 'bid_major' ? 'major' : 'tour'
  return {
    ...base,
    tone: won ? 'good' : 'bad',
    text: won
      ? `${c!.name} won the bid: it hosts ${kind === 'major' ? 'a major championship' : 'a pro tour event'} next year. The bid cost ${fmtMoney(cost)}.`
      : `${c!.name} lost the bid to host ${kind === 'major' ? 'a major' : 'a pro tour event'}. The ${fmtMoney(cost)} for the bid is gone.`,
    apply: (g) => {
      if (won) live(g, id).hosting = kind
    },
  }
}

// ---------- Your game ----------

export const handicapOf = (s: GameState) => estatesOf(s).handicap ?? 28

/** A round of golf: at your own course if you have one. Lowers your handicap, faster with a pro and a range. */
export function playGolf(s: GameState, rng: Rng, courseId?: string): Outcome | null {
  const own = (courseId ? courseOf(s, courseId) : undefined) ?? estatesOf(s).golf.find((c) => !c.yearsLeft)
  if (!own && s.money < 500) return null
  const good = rng.chance(0.3 + s.stats.health / 300)
  const h = handicapOf(s)
  const floor = Math.max(0, 14 - s.stats.health / 8 + Math.max(0, s.character.age - 50) / 3)
  const lesson = own ? (own.pro ?? 0) * 0.4 + (hasUpgrade(own, 'range') ? 0.3 : 0) : 0
  const next = Math.max(floor, Math.round((h - rng.float(0.2, 0.8) - lesson) * 10) / 10)
  return {
    text:
      (own
        ? `You played a round at ${own.name} with some investors.${good ? ' You shot your best score ever, and closed a deal on the 18th green.' : ''}`
        : `You paid $500 to play a round of golf.${good ? ' You hit a hole in one!' : ''}`) + (next < h ? ` Handicap ${next}.` : ''),
    tone: 'good',
    money: own ? 0 : -500,
    stats: { happiness: good ? 6 : 3, health: 1 },
    closeness: { friend: 2 },
    apply: (g) => {
      const e = (g.estates ??= { islands: [], listings: [], golf: [] })
      e.handicap = Math.min(h, next)
      e.lastRound = g.character.age
      if (own && good) g.flags.investor_rep = clamp((typeof g.flags.investor_rep === 'number' ? g.flags.investor_rep : 50) + 2)
    },
  }
}

// ---------- Yearly ----------

/** Courses under one golf company share buying and crews, and private clubs let each other's members play. */
export function groupPerks(s: GameState, c: GolfCourse) {
  if (!c.held || !s.holdings?.golf) return { upkeep: 1, demand: 1 }
  const held = heldGolf(s)
  const clubs = held.filter((x) => kindOf(x) !== 'public').length
  return {
    upkeep: held.length >= 2 ? 0.96 : 1,
    demand: kindOf(c) !== 'public' && clubs >= 2 ? 1.04 : 1,
  }
}

/** Demand for a private club's memberships, in people. */
export function memberDemand(s: GameState, c: GolfCourse) {
  const p = GOLF_PLANS[c.plan]
  const amen = 1 + (c.upgrades ?? []).reduce((sum, u) => sum + GOLF_UPGRADES[u].demand, 0) + (c.pro ?? 0) * 0.03
  const resort = kindOf(c) === 'resort' ? 1.15 : 1
  return Math.round(p.capacity * pullOf(c) * resort * (prestigeOf(s, c) / 62) * PRICING[c.pricing ?? 'standard'].demand * amen * groupPerks(s, c).demand * (1 + s.stocks.change * 0.5))
}

/** Rounds played by the public in a year. */
export function roundsDemand(s: GameState, c: GolfCourse) {
  const p = GOLF_PLANS[c.plan]
  if (!p.rounds) return 0
  const amen = 1 + (c.upgrades ?? []).reduce((sum, u) => sum + GOLF_UPGRADES[u].demand, 0) * 0.6 + (c.pro ?? 0) * 0.03
  const pull = kindOf(c) === 'resort' ? 0.7 + ratingOf(c) / 140 + (hasUpgrade(c, 'lodge') ? 0.2 : 0) : pullOf(c)
  const price = c.pricing === 'exclusive' ? 0.7 : c.pricing === 'accessible' ? 1.25 : 1
  return Math.round(p.rounds * pull * (0.5 + ratingOf(c) / 100) * (c.condition / 100 + 0.1) * price * amen * (1 + s.stocks.change * 0.4))
}

function finish(s: GameState, c: GolfCourse) {
  for (const b of c.building ?? []) {
    b.yearsLeft -= 1
    if (b.yearsLeft > 0) continue
    if (b.kind === 'redesign') {
      c.redesigns = (c.redesigns ?? 0) + 1
      c.quality = clamp(qualityOf(c) + 6)
      addLog(s, `The redesign at ${c.name} is done. Critics say the course has never played better.`, 'good')
    } else {
      c.upgrades = [...(c.upgrades ?? []), b.kind]
      if (b.kind === 'homesites') c.lotsLeft = GOLF_PLANS[c.plan].holes * 4
      addLog(s, `The ${GOLF_UPGRADES[b.kind].name.toLowerCase()} at ${c.name} opened.`, 'good')
    }
  }
  c.building = (c.building ?? []).filter((b) => b.yearsLeft > 0)
}

/** Runs every course for a year. Returns revenue and running costs; each course keeps its own books. */
export function golfTick(s: GameState, rng: Rng): { income: number; expenses: number } {
  let income = 0
  let expenses = 0
  for (const c of estatesOf(s).golf) {
    upgradeCourse(c)
    const p = GOLF_PLANS[c.plan]
    if (c.land) c.land = Math.round(c.land * (1 + s.market.change))
    if (c.yearsLeft) {
      c.yearsLeft -= 1
      if (!c.yearsLeft) addLog(s, `${c.name} opened! ${p.capacity ? 'Membership applications are pouring in.' : 'Golfers lined up for tee times.'}`, 'good')
      continue
    }
    finish(s, c)
    const decay = [rng.int(5, 9), rng.int(3, 7), rng.int(1, 4)][c.superintendent ?? 0]
    c.condition = clamp(c.condition - decay)
    const lines: Record<string, number> = {}
    const add = (k: string, n: number) => {
      if (Math.round(n)) lines[k] = (lines[k] ?? 0) + Math.round(n)
    }
    const pay = payFactor(c)

    // Public rounds.
    const rounds = roundsDemand(s, c)
    if (rounds) {
      add('Green fees', rounds * greenFee(c))
      add('Carts, shop and snack bar', rounds * 24 * pay ** 0.5)
    }

    // Members.
    let joined = 0
    if (p.capacity) {
      const demand = memberDemand(s, c)
      const loyal = (c as GolfCourse & { loyal?: number }).loyal === s.character.age
      const quit = Math.round(c.members * (loyal ? 0.02 : 0.05) + Math.max(0, c.members - demand) * 0.25)
      c.members = Math.max(0, c.members - quit)
      // A new club fills fast; after that only openings get filled.
      const opening = c.history!.length < 3 ? 0.35 : 0.12
      joined = Math.max(0, Math.min(p.capacity - c.members, demand - c.members, Math.round(p.capacity * opening)))
      c.members += joined
      c.waitlist = Math.max(0, demand - p.capacity)
      add('Member dues', c.members * duesOf(c))
      add('Initiation fees', joined * initiationOf(c))
      add('Guest fees', c.members * 1_800 * pay ** 0.5)
      // A few notable people ask to join each year.
      c.applicants = []
      const asks = c.waitlist > 0 || prestigeOf(s, c) > 60 ? rng.int(1, 3) : rng.int(0, 1)
      for (let i = 0; i < asks; i++) {
        const a = newApplicant(s, rng, c)
        if (a) c.applicants.push(a)
      }
    }
    const people = c.members + rounds / 40

    // Amenities.
    if (hasUpgrade(c, 'clubhouse')) add('Clubhouse dining and bar', (c.members * 1_500 + rounds * 9) * pay ** 0.5)
    if (hasUpgrade(c, 'range')) add('Range and lessons', (people * 300 + (c.pro ?? 0) * 250_000) * pay ** 0.5)
    else if (c.pro) add('Lessons', (c.pro ?? 0) * 150_000 * pay ** 0.5)
    if (hasUpgrade(c, 'spa')) add('Spa', (c.members * 900 + rounds * 6) * pay ** 0.5 + (hasUpgrade(c, 'lodge') ? 900_000 : 0))
    if (hasUpgrade(c, 'restaurant')) add('Restaurant', 2_200_000 * pay ** 0.5 * (0.6 + ratingOf(c) / 100))
    if (hasUpgrade(c, 'lodge')) {
      const occ = Math.min(0.9, 0.45 + ratingOf(c) / 300 + (kindOf(c) === 'resort' ? 0.12 : 0))
      add('Lodge rooms', 60 * 365 * occ * 190 * pay * (0.6 + ratingOf(c) / 100))
    }

    // Homesites.
    if (c.lotsLeft) {
      const sold = Math.min(c.lotsLeft, Math.max(0, Math.round(c.lotsLeft * rng.float(0.1, 0.22) * (1 + s.market.change * 2))))
      if (sold) {
        add('Homesite sales', sold * lotPrice(c))
        c.lotsLeft -= sold
        c.lotsSold = (c.lotsSold ?? 0) + sold
        if (p.capacity) c.waitlist = (c.waitlist ?? 0) + sold
      }
    }

    // Pro events.
    if (c.hosting) {
      const major = c.hosting === 'major'
      add(major ? 'Major championship' : 'Pro tour event', (major ? 26_000_000 : 7_000_000) * pay ** 0.3)
      c.hosted += 1
      if (major) c.majors = (c.majors ?? 0) + 1
      s.renown.fame = clamp(s.renown.fame + (major ? 10 : 4))
      addLog(
        s,
        `${c.name} hosted ${major ? 'a major championship. The whole golf world watched' : 'a pro tour event on TV'}. Tickets and sponsors brought in ${fmtMoney((major ? 26_000_000 : 7_000_000) * pay ** 0.3)}.`,
        'good',
      )
      c.hosting = undefined
    }

    // Costs.
    const style = c.style ? GOLF_STYLES[c.style].upkeep : 1
    const costs: Record<string, number> = {
      'Course upkeep': Math.round(p.upkeep * style * pay ** 0.5 * groupPerks(s, c).upkeep),
      Staff: STAFF.pro[c.pro ?? 0].salary + STAFF.superintendent[c.superintendent ?? 0].salary,
      'Clubhouse and amenities': (c.upgrades ?? []).reduce((sum, u) => sum + GOLF_UPGRADES[u].upkeep, 0),
      'Property tax and insurance': Math.round(((c.land ?? 0) + c.cost) * 0.006),
    }
    const revenue = Object.values(lines).reduce((x, y) => x + y, 0)
    const cost = Object.values(costs).reduce((x, y) => x + y, 0)
    for (const [k, v] of Object.entries(costs)) if (v) lines[k] = -v
    c.books = { lines, revenue, costs: cost, profit: revenue - cost, rounds }
    c.lastProfit = revenue - cost
    c.history = [...(c.history ?? []), c.lastProfit].slice(-6)
    revalue(s, c)
    const rank = rankOf(c)
    if (rank && rank <= 10 && rng.chance(0.3)) addLog(s, `Fairway Magazine ranked ${c.name} #${rank} in the world.`, 'good')
    income += revenue
    expenses += cost
  }
  const e = s.estates
  if (e?.handicap !== undefined && e.lastRound !== undefined && e.lastRound < s.character.age - 1) e.handicap = Math.min(36, Math.round((e.handicap + 0.6) * 10) / 10)
  return { income, expenses }
}

/** Status points from courses, for fame and the rich list. */
export const golfStatus = (c: GolfCourse) => GOLF_PLANS[c.plan].status + ((rankOf(c) ?? 101) <= 100 ? 4 : 0)

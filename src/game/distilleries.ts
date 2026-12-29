import { bookJob, builderCut } from './perks'
import type { Rng } from './rng'
import type { GameState, LuxuryItem, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'
import { EXCLUSIVE_MARKUP, venuesOf } from './venues'
import { pourInto, track } from './vineyards'
import { yearOf } from './world'

// Distilleries: build one for a spirit in the place it's famous for, hire a master distiller and pick
// your casks. White spirits sell the year they're made; whiskey, rum and cognac sit in barrels for
// years, so you split every year's fill between expressions of different ages and wait. Sourced
// barrels keep a young whiskey brand selling in the meantime.

// ---------- Types ----------

export type Spirit = 'bourbon' | 'scotch' | 'japanese' | 'irish' | 'tequila' | 'mezcal' | 'rum' | 'gin' | 'vodka' | 'cognac'
export type StillSize = 'craft' | 'regional' | 'large' | 'giant'
export type Distiller = 'local' | 'seasoned' | 'renowned' | 'legend'
export type CaskProgram = 'standard' | 'sherry' | 'rare'
export type SpiritPricing = 'value' | 'market' | 'premium'
export type DistUpgrade = 'visitor' | 'bottling' | 'cooperage'

/** Spirit in barrels, from one year's fill, set aside for one expression. */
export interface Lot {
  /** The year it went into the barrel. */
  year: number
  /** Index into the spirit's expressions. */
  expr: number
  cases: number
  /** Bought from another distillery. */
  sourced?: boolean
}

export interface Release {
  year: number
  expr: number
  cases: number
  sold: number
  price: number
  rating: number
  /** Where its cases went, by channel or venue (see vineyards.ts track). */
  went?: Record<string, number>
}

export interface DistBooks {
  lines: Record<string, number>
  revenue: number
  costs: number
  profit: number
  cases: number
}

export interface Distillery {
  id: string
  name: string
  spirit: Spirit
  /** Index into the spirit's places. */
  place: number
  size: StillSize
  /** Years left to build; 0 once it runs. */
  yearsLeft: number
  /** Share of capacity you run, 0.25-1. */
  run: number
  distiller: Distiller
  distillerName: string
  /** The year the current master distiller was hired: a change that same year is free. */
  hiredIn?: number
  cask: CaskProgram
  pricing: SpiritPricing
  /** Share of each year's fill for each expression; sums to 1. */
  plan: number[]
  lots: Lot[]
  /** Bottled cases that didn't sell, by expression. */
  unsold: number[]
  releases: Release[]
  rep: number
  awards: number
  upgrades: DistUpgrade[]
  building: { kind: DistUpgrade; yearsLeft: number; cost: number }[]
  /** Venues that pour it, by venue id (see venues.ts). */
  clubs?: string[]
  /** Expressions poured only at some of your venues, by expression index. */
  exclusive?: Record<number, string[]>
  /** Cases of each expression set aside for your own bar every time it's bottled. */
  keep?: Record<number, number>
  land: number
  improvements: number
  boughtFor: number
  since: number
  llc: string
  held?: boolean
  books?: DistBooks
  history: number[]
  lastProfit: number
}

export interface SpiritBook {
  distilleries: Distillery[]
}

// ---------- Catalog ----------

interface Expression {
  name: string
  /** Years in the barrel before it's bottled. */
  age: number
  /** Bottle price against the first expression. */
  price: number
}

interface Place {
  name: string
  /** 0-1: the name on the label sells bottles. */
  prestige: number
  /** Building and land costs against the average. */
  cost: number
  /** Share lost to the angels every year in the barrel. */
  angels: number
}

interface SpiritDef {
  name: string
  /** A 90-point bottle of the first expression, before your reputation. */
  bottle: number
  /** Grain, agave, molasses or grapes, per case. */
  make: number
  expressions: Expression[]
  places: Place[]
  blurb: string
}

export const SPIRITS: Record<Spirit, SpiritDef> = {
  bourbon: {
    name: 'Bourbon',
    bottle: 40,
    make: 18,
    expressions: [
      { name: 'Small batch (4 years)', age: 4, price: 1 },
      { name: 'Single barrel (8 years)', age: 8, price: 1.8 },
      { name: '12-year reserve', age: 12, price: 3.2 },
      { name: '23-year family reserve', age: 23, price: 18 },
    ],
    places: [
      { name: 'Bardstown, Kentucky', prestige: 1, cost: 1, angels: 0.04 },
      { name: 'Louisville, Kentucky', prestige: 0.9, cost: 1.1, angels: 0.04 },
      { name: 'Texas Hill Country', prestige: 0.6, cost: 0.9, angels: 0.08 },
      { name: 'Near home (craft bourbon)', prestige: 0.4, cost: 1, angels: 0.04 },
    ],
    blurb: "America's whiskey: corn, new charred oak and Kentucky summers.",
  },
  scotch: {
    name: 'Scotch whisky',
    bottle: 45,
    make: 30,
    expressions: [
      { name: 'Young single malt (3 years)', age: 3, price: 1 },
      { name: '12 Year', age: 12, price: 1.6 },
      { name: '18 Year', age: 18, price: 3.8 },
      { name: '25 Year', age: 25, price: 12 },
    ],
    places: [
      { name: 'Speyside', prestige: 1, cost: 1.1, angels: 0.02 },
      { name: 'Islay', prestige: 0.95, cost: 1.2, angels: 0.02 },
      { name: 'Highlands', prestige: 0.85, cost: 1, angels: 0.02 },
      { name: 'Campbeltown', prestige: 0.75, cost: 0.9, angels: 0.02 },
    ],
    blurb: 'Malted barley, copper pot stills and a long, cool wait in Scotland.',
  },
  japanese: {
    name: 'Japanese whisky',
    bottle: 70,
    make: 35,
    expressions: [
      { name: "Distiller's reserve (3 years)", age: 3, price: 1 },
      { name: '12 Year', age: 12, price: 2.6 },
      { name: '18 Year', age: 18, price: 7 },
      { name: '25 Year', age: 25, price: 24 },
    ],
    places: [
      { name: 'Osaka hills', prestige: 1, cost: 1.4, angels: 0.03 },
      { name: 'Hokkaido', prestige: 0.85, cost: 1.1, angels: 0.02 },
      { name: 'Japanese Alps', prestige: 0.9, cost: 1.2, angels: 0.02 },
    ],
    blurb: 'Precise, delicate whisky that collectors chase at auction.',
  },
  irish: {
    name: 'Irish whiskey',
    bottle: 35,
    make: 24,
    expressions: [
      { name: 'Triple distilled (3 years)', age: 3, price: 1 },
      { name: '12 Year', age: 12, price: 2 },
      { name: '18 Year', age: 18, price: 4.5 },
    ],
    places: [
      { name: 'County Cork', prestige: 1, cost: 1, angels: 0.02 },
      { name: 'County Antrim', prestige: 0.9, cost: 0.9, angels: 0.02 },
      { name: 'Dublin', prestige: 0.85, cost: 1.2, angels: 0.02 },
    ],
    blurb: 'Smooth, triple-distilled and the fastest-growing whiskey in the world.',
  },
  tequila: {
    name: 'Tequila',
    bottle: 45,
    make: 55,
    expressions: [
      { name: 'Blanco', age: 0, price: 1 },
      { name: 'Reposado', age: 1, price: 1.15 },
      { name: 'Añejo', age: 2, price: 1.45 },
      { name: 'Extra añejo', age: 4, price: 2.6 },
    ],
    places: [
      { name: 'Jalisco highlands', prestige: 1, cost: 1, angels: 0.06 },
      { name: 'Tequila valley, Jalisco', prestige: 0.9, cost: 0.9, angels: 0.06 },
    ],
    blurb: 'Blue agave that takes seven years to grow. Celebrities love launching one.',
  },
  mezcal: {
    name: 'Mezcal',
    bottle: 50,
    make: 70,
    expressions: [
      { name: 'Joven', age: 0, price: 1 },
      { name: 'Reposado', age: 1, price: 1.2 },
      { name: 'Añejo', age: 2, price: 1.5 },
    ],
    places: [{ name: 'Oaxaca', prestige: 1, cost: 0.8, angels: 0.06 }],
    blurb: 'Smoky agave roasted in earthen pits, made by hand in small batches.',
  },
  rum: {
    name: 'Rum',
    bottle: 25,
    make: 22,
    expressions: [
      { name: 'White', age: 0, price: 1 },
      { name: 'Gold (3 years)', age: 3, price: 1.3 },
      { name: '8 Year', age: 8, price: 2.4 },
      { name: '15 Year', age: 15, price: 5.5 },
    ],
    places: [
      { name: 'Barbados', prestige: 1, cost: 1, angels: 0.08 },
      { name: 'Jamaica', prestige: 0.95, cost: 0.9, angels: 0.08 },
      { name: 'Puerto Rico', prestige: 0.8, cost: 0.9, angels: 0.08 },
      { name: 'Guatemala highlands', prestige: 0.85, cost: 0.8, angels: 0.05 },
    ],
    blurb: 'Molasses or cane juice, aged fast in the tropical heat.',
  },
  gin: {
    name: 'Gin',
    bottle: 32,
    make: 22,
    expressions: [
      { name: 'London dry', age: 0, price: 1 },
      { name: 'Barrel-rested', age: 1, price: 1.4 },
    ],
    places: [
      { name: 'London', prestige: 1, cost: 1.3, angels: 0.03 },
      { name: 'Scottish Highlands', prestige: 0.85, cost: 1, angels: 0.02 },
      { name: 'Near home (craft gin)', prestige: 0.6, cost: 1, angels: 0.03 },
    ],
    blurb: 'Juniper and botanicals. No aging, so it pays the bills from day one.',
  },
  vodka: {
    name: 'Vodka',
    bottle: 25,
    make: 18,
    expressions: [
      { name: 'Classic', age: 0, price: 1 },
      { name: 'Ultra-premium', age: 0, price: 1.9 },
    ],
    places: [
      { name: 'Poland', prestige: 1, cost: 0.8, angels: 0 },
      { name: 'Cognac region, France', prestige: 0.95, cost: 1.2, angels: 0 },
      { name: 'Near home', prestige: 0.6, cost: 1, angels: 0 },
    ],
    blurb: 'The best-selling spirit on earth. Marketing matters as much as the liquid.',
  },
  cognac: {
    name: 'Cognac',
    bottle: 45,
    make: 75,
    expressions: [
      { name: 'VS', age: 2, price: 1 },
      { name: 'VSOP', age: 4, price: 1.7 },
      { name: 'XO', age: 10, price: 4 },
      { name: "Hors d'Âge", age: 20, price: 12 },
    ],
    places: [
      { name: 'Grande Champagne', prestige: 1, cost: 1.2, angels: 0.02 },
      { name: 'Petite Champagne', prestige: 0.9, cost: 1, angels: 0.02 },
      { name: 'Fins Bois', prestige: 0.7, cost: 0.8, angels: 0.02 },
    ],
    blurb: 'Grape brandy aged in French oak. The big houses hold casks for a century.',
  },
}
export const SPIRIT_IDS = Object.keys(SPIRITS) as Spirit[]

export const STILLS: Record<StillSize, { name: string; capacity: number; cost: number; years: number; staff: number; blurb: string }> = {
  craft: { name: 'Craft distillery', capacity: 15_000, cost: 4_000_000, years: 1, staff: 400_000, blurb: 'One copper still, a tasting bar and a lot of hand labeling.' },
  regional: {
    name: 'Regional distillery',
    capacity: 120_000,
    cost: 35_000_000,
    years: 2,
    staff: 2_500_000,
    blurb: 'Several stills, a rickhouse or warehouse, and bottles in stores across the country.',
  },
  large: { name: 'Major distillery', capacity: 600_000, cost: 150_000_000, years: 2, staff: 8_000_000, blurb: 'A national brand with column stills and acres of warehouses.' },
  giant: { name: 'Global distillery', capacity: 3_000_000, cost: 600_000_000, years: 3, staff: 28_000_000, blurb: 'A household name poured in every bar on earth.' },
}

export const DISTILLERS: Record<Distiller, { name: string; salary: number; skill: number; names: string[] }> = {
  local: { name: 'A local distiller', salary: 120_000, skill: 0, names: ['Wade Collins', 'Marisol Vega', 'Angus Reid', 'Kenji Mori', 'Tess Doyle'] },
  seasoned: { name: 'A seasoned distiller', salary: 300_000, skill: 2, names: ['Harlan Boone', 'Fiona MacLeod', 'Ricardo Solís', 'Aiko Tanabe'] },
  renowned: { name: 'A renowned master distiller', salary: 800_000, skill: 4, names: ['Elijah Crowe', 'Morag Sinclair', 'Hiroshi Kaneda'] },
  legend: { name: 'A legendary master distiller', salary: 2_000_000, skill: 6, names: ['Jimmy Rusk', 'Isobel Grant'] },
}

export const CASKS: Record<CaskProgram, { name: string; cost: number; rating: number; blurb: string }> = {
  standard: { name: 'Standard casks', cost: 1, rating: 0, blurb: 'Good used or new oak.' },
  sherry: { name: 'Sherry and wine casks', cost: 1.8, rating: 2, blurb: 'Seasoned casks from Spain and Portugal add richness.' },
  rare: { name: 'Rare oak program', cost: 2.8, rating: 3, blurb: 'First-fill, hand-picked and Japanese mizunara oak.' },
}

export const PRICING: Record<SpiritPricing, { name: string; price: number; sell: number }> = {
  value: { name: 'Priced to sell', price: 0.75, sell: 0.15 },
  market: { name: 'Market price', price: 1, sell: 0 },
  premium: { name: 'Priced high', price: 1.4, sell: -0.15 },
}

export const DIST_UPGRADES: Record<DistUpgrade, { name: string; blurb: string; cost: number }> = {
  visitor: { name: 'Visitor center', blurb: 'Tours, tastings and a gift shop. Fans become loyal buyers.', cost: 0.12 },
  bottling: { name: 'Bottling line', blurb: 'Bottle and label in-house: 35% off packaging.', cost: 0.08 },
  cooperage: { name: 'Your own cooperage', blurb: 'Make your own barrels: half the cask cost.', cost: 0.1 },
}

const AWARD = 'World Spirits Cup'
const BOTTLES = 12
/** What the distiller gets from a bottle after distributors and stores take their cut. */
const WHOLESALE = 0.42

// ---------- Numbers ----------

export const spiritsOf = (s: GameState): SpiritBook => (s.spirits ??= { distilleries: [] })
export const distilleryOf = (s: GameState, id: string) => s.spirits?.distilleries.find((d) => d.id === id)
const roundTo = (n: number, step: number) => Math.round(n / step) * step
export const placeOf = (d: Distillery) => SPIRITS[d.spirit].places[d.place]
export const exprOf = (d: Distillery, i: number) => SPIRITS[d.spirit].expressions[i]
export const hasUpgrade = (d: Distillery, u: DistUpgrade) => d.upgrades.includes(u)
const aged = (sp: Spirit) => SPIRITS[sp].expressions.some((e) => e.age > 0)
/** Upgrades held by any distillery in your spirits company count for all of them. */
const shared = (s: GameState, d: Distillery, u: DistUpgrade) => hasUpgrade(d, u) || (!!d.held && heldDistilleries(s).some((x) => hasUpgrade(x, u)))

/** A sensible first plan: most of the fill goes to the youngest bottling. */
export function defaultPlan(sp: Spirit) {
  const n = SPIRITS[sp].expressions.length
  const raw = SPIRITS[sp].expressions.map((_, i) => (i === 0 ? 0.7 : i === n - 1 && n > 2 ? 0.05 : 0.25 / Math.max(1, n - (n > 2 ? 2 : 1))))
  const sum = raw.reduce((a, b) => a + b, 0)
  const pct = raw.map((x) => Math.round((x / sum) * 100))
  pct[0] += 100 - pct.reduce((a, b) => a + b, 0)
  return pct.map((x) => x / 100)
}

export interface DistBuild {
  spirit: Spirit
  place: number
  size: StillSize
  name: string
}

export const buildCost = (s: GameState, b: DistBuild) => roundTo(STILLS[b.size].cost * (SPIRITS[b.spirit].places[b.place]?.cost ?? 1) * (s.market.index / 100) * builderCut(s), 100_000)

export function buildProblem(s: GameState, b: DistBuild): string | null {
  if (s.character.age < 21) return 'You need to be 21'
  if (!SPIRITS[b.spirit]?.places[b.place]) return 'Pick a place'
  if (b.name.trim().length > 40) return 'Shorter name'
  if (s.money < buildCost(s, b)) return `Needs ${fmtMoney(buildCost(s, b))}`
  return null
}

export function buildDistillery(s: GameState, rng: Rng, b: DistBuild): Outcome | null {
  if (buildProblem(s, b)) return null
  const sp = SPIRITS[b.spirit]
  const st = STILLS[b.size]
  const cost = buildCost(s, b)
  const name = b.name.trim() || `${s.character.lastName} ${b.spirit === 'cognac' ? 'Cognac' : b.spirit === 'tequila' || b.spirit === 'mezcal' ? sp.name : 'Distilling Co.'}`
  const who = rng.pick(DISTILLERS.local.names)
  return {
    text: `You broke ground on ${name}, a ${st.name.toLowerCase()} for ${sp.name.toLowerCase()} in ${sp.places[b.place].name}, for ${fmtMoney(cost)}. It opens in ${st.years} year${st.years > 1 ? 's' : ''} with ${who} at the stills.${aged(b.spirit) && sp.expressions[0].age >= 3 ? ` Its first ${sp.name.toLowerCase()} won't be ready for ${sp.expressions[0].age} years after that; you can buy aged barrels to sell under your label meanwhile.` : ''}`,
    tone: 'good',
    money: -cost,
    stats: { happiness: 4 },
    apply: (g) => {
      bookJob(g, 'construction', cost, name, st.years)
      spiritsOf(g).distilleries.push({
        id: newId(g, 'dist'),
        name,
        spirit: b.spirit,
        place: b.place,
        size: b.size,
        yearsLeft: st.years,
        run: 0.5,
        distiller: 'local',
        distillerName: who,
        cask: 'standard',
        pricing: 'market',
        plan: defaultPlan(b.spirit),
        lots: [],
        unsold: sp.expressions.map(() => 0),
        releases: [],
        rep: Math.round(sp.places[b.place].prestige * 25),
        awards: 0,
        upgrades: [],
        building: [],
        land: Math.round(cost * 0.12),
        improvements: Math.round(cost * 0.88),
        boughtFor: cost,
        since: g.character.age,
        llc: `${name} LLC`,
        history: [],
        lastProfit: 0,
      })
    },
  }
}

const compress = (raw: number) => (raw > 94 ? 94 + (raw - 94) * 0.5 : raw)

/** The rating a normal batch of one expression gets. */
export function expectedRating(d: Distillery, expr: number, sourced = false) {
  const e = exprOf(d, expr)
  const raw = 84 + placeOf(d).prestige * 3 + DISTILLERS[d.distiller].skill + (e.age ? CASKS[d.cask].rating : 0) + Math.min(6, e.age * 0.4) + (expr > 0 && !e.age ? 2 : 0) - (sourced ? 2 : 0)
  return Math.round(compress(raw))
}

export function bottlePrice(d: Distillery, expr: number, rating: number) {
  const sp = SPIRITS[d.spirit]
  const raw = sp.bottle * exprOf(d, expr).price * PRICING[d.pricing].price * 1.08 ** (rating - 90) * (0.7 + d.rep / 140) * (0.85 + placeOf(d).prestige * 0.15)
  return Math.max(15, Math.round(raw))
}

/** Cases of new spirit a year at the current run rate. */
export const yearlyFill = (d: Distillery) => (d.yearsLeft ? 0 : Math.round(STILLS[d.size].capacity * d.run))

/** Cases of an expression bottled each year once its barrels come of age, after the angels' share. */
export const expectedBottled = (d: Distillery, expr: number, share = d.plan[expr] ?? 0) => Math.round(STILLS[d.size].capacity * d.run * share * (1 - placeOf(d).angels) ** exprOf(d, expr).age)

/** Barrels by expression: cases waiting and the year the next batch is ready. */
export function cellarOf(s: GameState, d: Distillery) {
  const year = yearOf(s)
  return SPIRITS[d.spirit].expressions.map((e, i) => {
    const lots = d.lots.filter((l) => l.expr === i)
    const next = lots.length ? Math.min(...lots.map((l) => l.year + e.age)) : undefined
    return { e, cases: lots.reduce((a, l) => a + l.cases, 0), next: next && next > year ? next : next ? year : undefined }
  })
}

/** Barrels and bottles are worth something before they're sold. */
function stockValue(s: GameState, d: Distillery) {
  const year = yearOf(s)
  return d.lots.reduce((sum, l) => {
    const e = exprOf(d, l.expr)
    const done = e.age ? Math.min(1, (year - l.year) / e.age) : 1
    return sum + l.cases * BOTTLES * bottlePrice(d, l.expr, expectedRating(d, l.expr)) * WHOLESALE * (0.15 + 0.35 * done)
  }, 0)
}

export function distValue(s: GameState, d: Distillery) {
  const brand = d.history.length ? Math.max(0, d.history.slice(-3).reduce((a, b) => a + b, 0) / Math.min(3, d.history.length)) * 10 : 0
  return Math.round(d.land + d.improvements + stockValue(s, d) + brand)
}

export const spiritsValue = (s: GameState) => (s.spirits?.distilleries ?? []).reduce((sum, d) => sum + distValue(s, d), 0)
export const heldDistilleries = (s: GameState) => (s.spirits?.distilleries ?? []).filter((d) => d.held)
export const looseDistilleries = (s: GameState) => (s.spirits?.distilleries ?? []).filter((d) => !d.held)

export function spiritsTotals(s: GameState) {
  const list = heldDistilleries(s)
  const lines: Record<string, number> = {}
  for (const d of list) for (const [k, x] of Object.entries(d.books?.lines ?? {})) lines[k] = (lines[k] ?? 0) + x
  const sum = (f: (d: Distillery) => number) => list.reduce((a, d) => a + f(d), 0)
  return {
    count: list.length,
    cases: sum((d) => d.books?.cases ?? 0),
    revenue: sum((d) => d.books?.revenue ?? 0),
    costs: sum((d) => d.books?.costs ?? 0),
    profit: sum((d) => d.books?.profit ?? 0),
    value: sum((d) => distValue(s, d)),
    lines,
  }
}

export const clubsFor = (s: GameState, d: Distillery) => venuesOf(s).filter((c) => d.clubs?.includes(c.id))
/** The venues an expression is exclusive to. Empty means it sells everywhere. */
export const exclusiveFor = (s: GameState, d: Distillery, expr: number) => venuesOf(s).filter((c) => d.exclusive?.[expr]?.includes(c.id))

// ---------- Actions ----------

export function hireDistiller(s: GameState, rng: Rng, id: string, tier: Distiller): Outcome | null {
  const d = distilleryOf(s, id)
  if (!d || d.distiller === tier) return null
  const t = DISTILLERS[tier]
  const who = rng.pick(t.names)
  const redo = d.hiredIn === yearOf(s)
  return {
    text: `${who} is now master distiller at ${d.name}, for ${fmtMoney(t.salary)} a year.${redo ? ` ${d.distillerName} hadn't started yet, so the change costs nothing.` : ''}`,
    tone: 'good',
    apply: (g) => {
      const x = distilleryOf(g, id)!
      if (redo && x.distiller === 'legend') x.rep = clamp(x.rep - 5)
      x.hiredIn = yearOf(g)
      x.distiller = tier
      x.distillerName = who
      if (tier === 'legend') x.rep = clamp(x.rep + 5)
    },
  }
}

export const upgradeCost = (d: Distillery, u: DistUpgrade) => roundTo(Math.max(1_000_000, STILLS[d.size].cost * DIST_UPGRADES[u].cost), 100_000)

export function upgradeProblem(s: GameState, d: Distillery | undefined, u: DistUpgrade): string | null {
  if (!d) return 'No such distillery'
  if (hasUpgrade(d, u)) return 'Already built'
  if (d.building.some((b) => b.kind === u)) return 'Already being built'
  if (s.money < upgradeCost(d, u)) return `Needs ${fmtMoney(upgradeCost(d, u))}`
  return null
}

export function buildUpgrade(s: GameState, id: string, u: DistUpgrade): Outcome | null {
  const d = distilleryOf(s, id)
  if (upgradeProblem(s, d, u)) return null
  const cost = upgradeCost(d!, u)
  return {
    text: `Work started on the ${DIST_UPGRADES[u].name.toLowerCase().replace('your own ', '')} at ${d!.name}: ${fmtMoney(cost)}, ready next year.`,
    tone: 'good',
    money: -cost,
    apply: (g) => void distilleryOf(g, id)!.building.push({ kind: u, yearsLeft: 1, cost }),
  }
}

export type DistSetting =
  | { run: number }
  | { cask: CaskProgram }
  | { pricing: SpiritPricing }
  | { plan: number[] }
  | { club: string; on: boolean }
  | { exclusive: number; venue: string; on: boolean }
  | { keep: number; expr: number }
  | { name: string }

export function setDist(s: GameState, id: string, set: DistSetting): Outcome | null {
  const d = distilleryOf(s, id)
  if (!d) return null
  if ('name' in set) {
    const n = set.name.trim()
    if (!n || n.length > 40 || n === d.name) return null
    return { text: `${d.name} is now sold as ${n}.`, tone: 'neutral', apply: (g) => void Object.assign(distilleryOf(g, id)!, { name: n, rep: Math.round(d.rep * 0.85) }) }
  }
  if ('run' in set && ![0.25, 0.5, 0.75, 1].includes(set.run)) return null
  if ('plan' in set) {
    const n = SPIRITS[d.spirit].expressions.length
    const sum = set.plan.reduce((a, b) => a + b, 0)
    if (set.plan.length !== n || set.plan.some((x) => x < 0) || Math.abs(sum - 1) > 0.011) return null
  }
  if ('club' in set && !venuesOf(s).some((c) => c.id === set.club)) return null
  if ('keep' in set) {
    const e = SPIRITS[d.spirit].expressions[set.expr]
    const n = Math.floor(set.keep)
    if (!e || !(n >= 0) || n > 1_000 || n === (d.keep?.[set.expr] ?? 0)) return null
    return {
      text: n ? `${d.name} will set aside ${n} case${n > 1 ? 's' : ''} of ${e.name} for you every time it's bottled.` : `${d.name} stopped setting ${e.name} aside for you.`,
      tone: 'neutral',
      apply: (g) => {
        const x = distilleryOf(g, id)!
        const k = { ...x.keep }
        if (n) k[set.expr] = n
        else delete k[set.expr]
        x.keep = Object.keys(k).length ? k : undefined
      },
    }
  }
  if ('exclusive' in set) {
    const e = SPIRITS[d.spirit].expressions[set.exclusive]
    const venue = venuesOf(s).find((c) => c.id === set.venue)
    const now = d.exclusive?.[set.exclusive] ?? []
    if (!e || !venue || now.includes(set.venue) === set.on) return null
    const left = set.on ? now.length + 1 : now.length - 1
    return {
      text: set.on
        ? `${d.name} ${e.name} is now exclusive to ${venue.name}${left > 1 ? ` and ${left - 1} more of your venues` : ''}. Distributors won't get it.`
        : left
          ? `${venue.name} no longer gets ${d.name} ${e.name}. It stays exclusive to your other ${left === 1 ? 'venue' : `${left} venues`}.`
          : `${d.name} ${e.name} is no longer exclusive. It goes back to distributors.`,
      tone: 'neutral',
      apply: (g) => {
        const x = distilleryOf(g, id)!
        const ids = set.on ? [...now, set.venue] : now.filter((c) => c !== set.venue)
        const ex = { ...x.exclusive }
        if (ids.length) ex[set.exclusive] = ids
        else delete ex[set.exclusive]
        x.exclusive = Object.keys(ex).length ? ex : undefined
      },
    }
  }
  const text =
    'run' in set
      ? `${d.name} now runs at ${Math.round(set.run * 100)}% of capacity.`
      : 'cask' in set
        ? `${d.name} switched to ${CASKS[set.cask].name.toLowerCase()}.`
        : 'pricing' in set
          ? `${d.name} is now ${PRICING[set.pricing].name.toLowerCase()}.`
          : 'plan' in set
            ? `${d.name} changed how it splits each year's fill.`
            : `${venuesOf(s).find((c) => c.id === set.club)!.name} ${set.on ? `now pours ${d.name}` : `stopped pouring ${d.name}`}.`
  return {
    text,
    tone: 'neutral',
    apply: (g) => {
      const x = distilleryOf(g, id)!
      if ('club' in set) x.clubs = set.on ? [...new Set([...(x.clubs ?? []), set.club])] : (x.clubs ?? []).filter((c) => c !== set.club)
      else Object.assign(x, set)
    },
  }
}

/** Aged barrels bought from another distillery, about a third of what they'll sell for. */
export const sourceCost = (d: Distillery, expr: number, cases: number) => roundTo(cases * BOTTLES * bottlePrice(d, expr, expectedRating(d, expr, true)) * WHOLESALE * 0.55, 1_000)
export const SOURCE_SIZES = [1_000, 5_000, 20_000, 100_000]

export function sourceProblem(s: GameState, d: Distillery | undefined, expr: number, cases: number): string | null {
  if (!d) return 'No such distillery'
  const e = SPIRITS[d.spirit].expressions[expr]
  if (!e || !e.age) return 'Only aged spirits'
  if (e.age > 12) return 'Nobody sells barrels that old'
  if (cases > STILLS[d.size].capacity) return `More than ${d.name} could bottle in a year`
  if (s.money < sourceCost(d, expr, cases)) return `Needs ${fmtMoney(sourceCost(d, expr, cases))}`
  return null
}

export function sourceBarrels(s: GameState, id: string, expr: number, cases: number): Outcome | null {
  const d = distilleryOf(s, id)
  if (sourceProblem(s, d, expr, cases)) return null
  const e = exprOf(d!, expr)
  const cost = sourceCost(d!, expr, cases)
  return {
    text: `${d!.name} bought ${cases.toLocaleString('en-US')} cases' worth of ${e.age}-year-old barrels from a big distillery for ${fmtMoney(cost)}. They'll be bottled as ${e.name} this year.`,
    tone: 'neutral',
    money: -cost,
    apply: (g) => void distilleryOf(g, id)!.lots.push({ year: yearOf(g) - e.age, expr, cases, sourced: true }),
  }
}

export function sellDistillery(s: GameState, id: string): Outcome | null {
  const d = distilleryOf(s, id)
  if (!d) return null
  const price = Math.round(distValue(s, d) * 0.95)
  return {
    text: `You sold ${d.name}${d.lots.length ? ', barrels and all,' : ''} for ${fmtMoney(price)}.`,
    tone: price >= d.boughtFor ? 'good' : 'neutral',
    money: price,
    capitalGain: price - d.boughtFor,
    apply: (g) => void (spiritsOf(g).distilleries = spiritsOf(g).distilleries.filter((x) => x.id !== id)),
  }
}

/** Takes cases of a recent release home to your own bar. */
export function cellarSpirit(s: GameState, id: string, expr: number, cases: number): Outcome | null {
  const d = distilleryOf(s, id)
  const r = d && [...d.releases].reverse().find((x) => x.expr === expr)
  if (!d || !r || !(cases >= 1) || (d.unsold[expr] ?? 0) < 1) return null
  const n = Math.min(Math.floor(cases), d.unsold[expr])
  const e = exprOf(d, expr)
  return {
    text: `You took ${n} case${n > 1 ? 's' : ''} of ${d.name} ${e.name} home for your own bar.`,
    tone: 'good',
    stats: { happiness: 2 },
    apply: (g) => {
      const x = distilleryOf(g, id)!
      x.unsold[expr] -= n
      const last = [...x.releases].reverse().find((y) => y.expr === expr)
      if (last) track(last, 'Taken home to your bar', n)
      const item: LuxuryItem = {
        id: newId(g, 'item'),
        kind: 'own_spirit',
        name: `${d.name} ${e.name}, ${n} case${n > 1 ? 's' : ''}`,
        category: 'wine',
        value: n * BOTTLES * r.price,
        boughtFor: 0,
        since: g.character.age,
        score: r.rating,
        aged: e.age,
      }
      g.lifestyle.items.push(item)
    },
  }
}

/** Adds a bottling's owner allocation to your bar. Each expression collects in one entry. */
function keepSpirit(s: GameState, d: Distillery, expr: number, rating: number, price: number, n: number) {
  const e = exprOf(d, expr)
  const name = `${d.name} ${e.name}, your allocation`
  const have = s.lifestyle.items.find((x) => x.kind === 'own_spirit' && x.name === name)
  if (have) {
    have.value += n * BOTTLES * price
    have.score = Math.max(have.score ?? 0, rating)
    return
  }
  s.lifestyle.items.push({ id: newId(s, 'item'), kind: 'own_spirit', name, category: 'wine', value: n * BOTTLES * price, boughtFor: 0, since: s.character.age, score: rating, aged: e.age })
}

// ---------- Yearly ----------

export function distilleryTick(s: GameState, rng: Rng): { income: number; expenses: number } {
  const list = s.spirits?.distilleries ?? []
  let income = 0
  let expenses = 0
  const year = yearOf(s)
  // Each venue's guests drink so many cases of spirits a year, shared by everything it pours.
  const thirst = new Map(venuesOf(s).map((c) => [c.id, c.spirits]))
  for (const d of list) {
    const sp = SPIRITS[d.spirit]
    const lines: Record<string, number> = {}
    const add = (k: string, x: number) => void (lines[k] = (lines[k] ?? 0) + Math.round(x))
    for (const b of d.building) {
      b.yearsLeft -= 1
      if (b.yearsLeft <= 0) {
        d.upgrades.push(b.kind)
        d.improvements += Math.round(b.cost * 0.85)
        addLog(s, `The ${DIST_UPGRADES[b.kind].name.toLowerCase().replace('your own ', '')} at ${d.name} is open.`, 'good')
      }
    }
    d.building = d.building.filter((b) => b.yearsLeft > 0)
    d.land = Math.round(d.land * (1 + s.market.change * 0.6))
    d.improvements = Math.round(d.improvements * 0.985)
    if (d.yearsLeft) {
      d.yearsLeft -= 1
      if (!d.yearsLeft) addLog(s, `${d.name} is open. The stills are running.`, 'good')
      add('Insurance and taxes', -(d.land + d.improvements) * 0.004)
      d.unsold = sp.expressions.map((_, i) => d.unsold[i] ?? 0)
    } else {
      // Fill: this year's spirit, split between expressions by the plan.
      const fill = yearlyFill(d)
      d.plan.forEach((share, i) => {
        const n = Math.round(fill * share)
        if (n) d.lots.push({ year, expr: i, cases: n })
      })
      const caskCases = d.plan.reduce((a, share, i) => a + (exprOf(d, i).age ? fill * share : 0), 0)
      add('Grain, agave, fruit and energy', -fill * sp.make)
      if (caskCases) add('Barrels', -caskCases * 18 * CASKS[d.cask].cost * (shared(s, d, 'cooperage') ? 0.5 : 1))
      add('Staff and plant', -STILLS[d.size].staff * (0.6 + 0.4 * d.run))
      add('Master distiller', -DISTILLERS[d.distiller].salary)
      add('Insurance and taxes', -(d.land + d.improvements) * 0.006)
      add('Warehouses', -d.lots.reduce((a, l) => a + l.cases, 0) * 4)
      if (d.upgrades.length) add('Buildings upkeep', -d.upgrades.reduce((a, u) => a + upgradeCost(d, u), 0) * 0.03)

      // The angels' share, then whatever is old enough gets bottled.
      for (const l of d.lots) if (year > l.year) l.cases = Math.round(l.cases * (1 - placeOf(d).angels))
      const ready = d.lots.filter((l) => year - l.year >= exprOf(d, l.expr).age)
      d.lots = d.lots.filter((l) => !ready.includes(l))
      let bottled = 0
      const clubs = clubsFor(s, d)
      let cheapened = false
      let mystique = false
      sp.expressions.forEach((e, i) => {
        const lots = ready.filter((l) => l.expr === i)
        const cases = lots.reduce((a, l) => a + l.cases, 0)
        const old = d.unsold[i] ?? 0
        if (!cases && !old) return
        const sourcedShare = cases ? lots.filter((l) => l.sourced).reduce((a, l) => a + l.cases, 0) / cases : 0
        const rating = Math.max(70, Math.min(100, Math.round(expectedRating(d, i, sourcedShare > 0.5) + rng.int(-3, 3))))
        const price = bottlePrice(d, i, rating)
        bottled += cases
        // Your own allocation comes off the top of each bottling, before venues or distributors.
        const kept = Math.min(d.keep?.[i] ?? 0, cases)
        if (kept) keepSpirit(s, d, i, rating, price, kept)
        let pool = cases + old - kept
        const went: Record<string, number> = {}
        if (kept) went['Your allocation (your bar)'] = kept
        const only = exclusiveFor(s, d, i)
        if (only.length) {
          // Exclusive: nothing goes to distributors. Bottles the venues don't pour wait in the warehouse (they stop aging once bottled).
          const p = pourInto(only, thirst, pool, price, { went })
          cheapened ||= p.cheap
          if (p.n) add('Exclusive pours', p.n * BOTTLES * price * 0.9 * EXCLUSIVE_MARKUP)
          add('Bottles, labels and packaging', -cases * 18 * (shared(s, d, 'bottling') ? 0.65 : 1))
          d.unsold[i] = pool - p.n
          if (only.reduce((a, c) => a + c.rating, 0) / only.length >= 70 && rating >= 88) mystique = true
          if (cases) d.releases.push({ year, expr: i, cases, sold: p.n, price, rating, went })
          return
        }
        const p = pourInto(clubs, thirst, pool, price, { went })
        const club = p.n
        cheapened ||= p.cheap
        pool -= club
        const base = 0.5 + (rating - 88) / 20 + d.rep / 250 + PRICING[d.pricing].sell + (shared(s, d, 'visitor') ? 0.05 : 0)
        const through = Math.max(0.2, Math.min(1, base)) * (price > 150 ? (150 / price) ** 0.35 : 1)
        const fresh = Math.round(Math.min(cases, pool) * through)
        const back = Math.round(old * 0.5)
        add('Sales to distributors', fresh * BOTTLES * price * WHOLESALE + back * BOTTLES * price * WHOLESALE * 0.6)
        if (club) add('Poured at your venues', club * BOTTLES * price * 0.9)
        add('Bottles, labels and packaging', -cases * 18 * (shared(s, d, 'bottling') ? 0.65 : 1))
        add('Marketing', -(fresh + back) * BOTTLES * price * WHOLESALE * 0.22)
        d.unsold[i] = Math.max(0, pool - fresh - back)
        if (fresh) went['Distributors, bars and liquor stores'] = fresh
        // Older unsold bottles go out cheaper: counted against the last bottling of this expression.
        const prev = [...d.releases].reverse().find((r) => r.expr === i)
        if (back && prev) track(prev, 'Sold off later at a discount', back)
        if (cases) d.releases.push({ year, expr: i, cases, sold: fresh + club, price, rating, went })
        if (cases && rating >= 97 && rng.chance(0.25)) {
          d.awards += 1
          d.rep = clamp(d.rep + 6)
          s.renown.fame = clamp(s.renown.fame + 2)
          addLog(s, `${d.name} ${e.name} was named best in show at the ${AWARD} (${rating} points).`, 'good')
        } else if (cases && rating >= 95 && rng.chance(0.4)) {
          d.awards += 1
          d.rep = clamp(d.rep + 2)
          addLog(s, `${d.name} ${e.name} won double gold at the ${AWARD}.`, 'good')
        }
      })
      d.releases = d.releases.slice(-24)
      if (cheapened) d.rep = clamp(d.rep - 2)
      // A bottle you can only get at fine places builds a little mystique.
      if (mystique) d.rep = clamp(d.rep + 1)
      // Fans grow with good bottles on shelves; a brand with nothing to sell fades.
      const rel = d.releases.filter((r) => r.year === year)
      const avg = rel.length
        ? rel.reduce((a, r) => a + r.rating * r.cases, 0) /
          Math.max(
            1,
            rel.reduce((a, r) => a + r.cases, 0),
          )
        : 0
      d.rep = clamp(Math.round(rel.length ? d.rep + ((avg - 80) * 6 - d.rep) * 0.2 : d.rep - 1))
      if (shared(s, d, 'visitor')) add('Visitors and gift shop', (15_000 + d.rep * 1_200) * 30 * rng.float(0.85, 1.15))
      lines.cases = bottled
    }
    const cases = lines.cases ?? 0
    delete lines.cases
    const revenue = Object.values(lines).reduce((a, x) => a + (x > 0 ? x : 0), 0)
    const costs = -Object.values(lines).reduce((a, x) => a + (x < 0 ? x : 0), 0)
    d.books = { lines, revenue, costs, profit: revenue - costs, cases }
    d.lastProfit = revenue - costs
    d.history = [...d.history, d.lastProfit].slice(-6)
    income += revenue
    expenses += costs
  }
  return { income, expenses }
}

// ---------- Dispatch ----------

export type DistAction =
  | ({ type: 'dist_build' } & DistBuild)
  | { type: 'dist_distiller'; id: string; tier: Distiller }
  | { type: 'dist_upgrade'; id: string; upgrade: DistUpgrade }
  | { type: 'dist_set'; id: string; set: DistSetting }
  | { type: 'dist_source'; id: string; expr: number; cases: number }
  | { type: 'dist_sell'; id: string }
  | { type: 'dist_cellar'; id: string; expr: number; cases: number }
export const DIST_TYPES = ['dist_build', 'dist_distiller', 'dist_upgrade', 'dist_set', 'dist_source', 'dist_sell', 'dist_cellar']

export function distAction(s: GameState, rng: Rng, a: DistAction): Outcome | null {
  switch (a.type) {
    case 'dist_build':
      return buildDistillery(s, rng, a)
    case 'dist_distiller':
      return hireDistiller(s, rng, a.id, a.tier)
    case 'dist_upgrade':
      return buildUpgrade(s, a.id, a.upgrade)
    case 'dist_set':
      return setDist(s, a.id, a.set)
    case 'dist_source':
      return sourceBarrels(s, a.id, a.expr, a.cases)
    case 'dist_sell':
      return sellDistillery(s, a.id)
    case 'dist_cellar':
      return cellarSpirit(s, a.id, a.expr, a.cases)
  }
}

/** Once a year: a new master distiller, and one barrel purchase per expression. */
export const distKey = (a: DistAction): string | null => (a.type === 'dist_source' ? `dist_source:${a.id}:${a.expr}` : null)

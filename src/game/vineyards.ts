import { bookJob } from './perks'
import { estatesOf } from './estates'
import { GOLF_PLANS } from './golf'
import type { Rng } from './rng'
import type { GameState, LuxuryItem, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'
import { EXCLUSIVE_MARKUP, venuesOf, type Venue } from './venues'
import { yearOf } from './world'

// Vineyards and your own wine: buy or plant land in a real wine region, pick the grape and the
// winemaker, and every harvest brings a vintage with its own weather and critic score. You sell
// the bottles, hold some back in the library, put cases in your own cellar or pour them at your clubs.

// ---------- Types ----------

export type WineRegion = 'napa' | 'sonoma' | 'paso_robles' | 'willamette' | 'bordeaux' | 'burgundy' | 'champagne' | 'tuscany' | 'piedmont' | 'rioja' | 'mendoza' | 'barossa' | 'marlborough' | 'mosel'
export type Grape = 'cabernet' | 'merlot' | 'pinot_noir' | 'chardonnay' | 'sauvignon_blanc' | 'zinfandel' | 'syrah' | 'sangiovese' | 'nebbiolo' | 'tempranillo' | 'malbec' | 'riesling' | 'sparkling'
export type SiteTier = 'standard' | 'premier' | 'grand'
export type Winemaker = 'local' | 'rising' | 'acclaimed' | 'legend'
export type WineStyle = 'volume' | 'estate' | 'reserve'
export type Farming = 'conventional' | 'organic' | 'biodynamic'
export type WinePricing = 'value' | 'market' | 'premium'
export type VineUpgrade = 'winery' | 'tasting' | 'caves'

export interface Vintage {
  year: number
  weather: string
  score: number
  cases: number
  /** Release price for one bottle. */
  price: number
  sold: number
  /** Unsold cases still in the warehouse. */
  left: number
  /** Cases held back to sell when they're older. */
  library: number
  /** Cases that went straight to your own cellar. */
  kept?: number
  /** Where every case went, by channel or venue, as it happens (new release and later years). */
  went?: Record<string, number>
}

/** Records cases leaving the warehouse, by where they went. */
export function track(vt: { went?: Record<string, number> }, where: string, n: number) {
  if (n <= 0) return
  vt.went ??= {}
  vt.went[where] = (vt.went[where] ?? 0) + n
}
/** Cases of a vintage still in the warehouse: unsold, plus the library. */
export const inStock = (vt: Vintage) => vt.left + vt.library

/** Which wine can be made exclusive: this year's release or the aged library bottles. */
export type WineLevel = 'release' | 'library'
export const WINE_LEVELS: Record<WineLevel, string> = { release: 'New release', library: 'Library (3+ years in the bottle)' }

export interface VineBooks {
  lines: Record<string, number>
  revenue: number
  costs: number
  profit: number
  cases: number
}

export interface Vineyard {
  id: string
  /** The label on the bottle. */
  name: string
  region: WineRegion
  site: SiteTier
  acres: number
  grape: Grape
  /** Years since the vines went in. No crop for the first three. */
  vineAge: number
  winemaker: Winemaker
  winemakerName: string
  /** The year the current winemaker was hired: a change that same year undoes the hire for free. */
  hiredIn?: number
  style: WineStyle
  farming: Farming
  pricing: WinePricing
  upgrades: VineUpgrade[]
  building: { kind: VineUpgrade; yearsLeft: number; cost: number }[]
  /** 0-100: what collectors and critics think of the label. */
  rep: number
  vintages: Vintage[]
  /** Share of each vintage held back for the library. */
  library: number
  /** Pour it at your own golf clubs. */
  house?: boolean
  /** The venues that pour it as the house wine, by venue id (see venues.ts). */
  clubs?: string[]
  /** Venues that get it only there: the new release, the library (3+ years in the bottle), or both. */
  exclusive?: Partial<Record<WineLevel, string[]>>
  /** Cases of each vintage set aside for your own cellar before any are sold. */
  keep?: number
  land: number
  /** What the vines and buildings are worth on top of the land. */
  improvements: number
  boughtFor: number
  since: number
  llc: string
  /** Owned by your wine company. */
  held?: boolean
  books?: VineBooks
  history: number[]
  lastProfit: number
}

export interface WineBook {
  vineyards: Vineyard[]
}

// ---------- Catalog ----------

interface RegionDef {
  name: string
  country: string
  /** Planted land on an ordinary site, per acre. */
  perAcre: number
  /** 0-1: how much the region's name alone is worth. */
  prestige: number
  /** A 90-point estate bottle from an ordinary site, before your reputation. */
  bottle: number
  grapes: Grape[]
  sites: [string, string, string]
  hazard: { name: string; chance: number; blurb: string }
  blurb: string
}

export const WINE_REGIONS: Record<WineRegion, RegionDef> = {
  napa: {
    name: 'Napa Valley',
    country: 'California',
    perAcre: 350_000,
    prestige: 0.9,
    bottle: 70,
    grapes: ['cabernet', 'chardonnay', 'merlot', 'sauvignon_blanc'],
    sites: ['Valley floor', 'Rutherford bench', 'Oakville hillside'],
    hazard: { name: 'Wildfire smoke', chance: 0.09, blurb: 'smoke from the fires tainted the grapes' },
    blurb: "America's most famous wine valley. Cult cabernet sells for hundreds a bottle.",
  },
  sonoma: {
    name: 'Sonoma County',
    country: 'California',
    perAcre: 120_000,
    prestige: 0.7,
    bottle: 45,
    grapes: ['pinot_noir', 'chardonnay', 'zinfandel', 'cabernet'],
    sites: ['Sonoma Valley', 'Russian River', 'Sonoma Coast ridge'],
    hazard: { name: 'Wildfire smoke', chance: 0.08, blurb: 'smoke from the fires tainted the grapes' },
    blurb: 'Cooler and more relaxed than Napa, with great pinot and chardonnay.',
  },
  paso_robles: {
    name: 'Paso Robles',
    country: 'California',
    perAcre: 45_000,
    prestige: 0.5,
    bottle: 32,
    grapes: ['cabernet', 'zinfandel', 'syrah'],
    sites: ['Estrella plains', 'Adelaida hills', 'Willow Creek'],
    hazard: { name: 'Heat wave', chance: 0.08, blurb: 'a heat wave baked the grapes' },
    blurb: 'Hot days, cool nights and cheap land. Bold reds.',
  },
  willamette: {
    name: 'Willamette Valley',
    country: 'Oregon',
    perAcre: 70_000,
    prestige: 0.65,
    bottle: 42,
    grapes: ['pinot_noir', 'chardonnay'],
    sites: ['Valley floor', 'Eola-Amity Hills', 'Dundee Hills'],
    hazard: { name: 'Harvest rain', chance: 0.1, blurb: 'rain came at harvest and split the grapes' },
    blurb: 'Pinot noir that Burgundians respect.',
  },
  bordeaux: {
    name: 'Bordeaux',
    country: 'France',
    perAcre: 60_000,
    prestige: 0.95,
    bottle: 55,
    grapes: ['cabernet', 'merlot', 'sauvignon_blanc'],
    sites: ['Bordeaux Supérieur', 'Saint-Émilion', 'Pauillac'],
    hazard: { name: 'Hail', chance: 0.07, blurb: 'a hailstorm shredded the vines' },
    blurb: 'Châteaux, first growths and the en primeur trade. Top sites cost a fortune.',
  },
  burgundy: {
    name: 'Burgundy',
    country: 'France',
    perAcre: 400_000,
    prestige: 1,
    bottle: 80,
    grapes: ['pinot_noir', 'chardonnay'],
    sites: ['Village', 'Premier cru', 'Grand cru'],
    hazard: { name: 'Spring frost', chance: 0.11, blurb: 'a spring frost killed the buds' },
    blurb: 'Tiny plots, enormous prices. A grand cru bottle can sell for thousands.',
  },
  champagne: {
    name: 'Champagne',
    country: 'France',
    perAcre: 500_000,
    prestige: 0.9,
    bottle: 60,
    grapes: ['sparkling'],
    sites: ['Côte des Bar', 'Premier cru village', 'Grand cru village'],
    hazard: { name: 'Spring frost', chance: 0.09, blurb: 'a spring frost killed the buds' },
    blurb: 'Only bubbles from here can be called Champagne.',
  },
  tuscany: {
    name: 'Tuscany',
    country: 'Italy',
    perAcre: 80_000,
    prestige: 0.8,
    bottle: 45,
    grapes: ['sangiovese', 'cabernet', 'merlot'],
    sites: ['Chianti', 'Montalcino', 'Bolgheri coast'],
    hazard: { name: 'Hail', chance: 0.06, blurb: 'a hailstorm shredded the vines' },
    blurb: 'Brunello, Chianti and the Super Tuscans, in a villa you will never want to leave.',
  },
  piedmont: {
    name: 'Piedmont',
    country: 'Italy',
    perAcre: 150_000,
    prestige: 0.85,
    bottle: 55,
    grapes: ['nebbiolo'],
    sites: ['Langhe', 'Barbaresco', 'Barolo cru'],
    hazard: { name: 'Hail', chance: 0.08, blurb: 'a hailstorm shredded the vines' },
    blurb: 'Barolo and Barbaresco, the king and queen of Italian wine.',
  },
  rioja: {
    name: 'Rioja',
    country: 'Spain',
    perAcre: 30_000,
    prestige: 0.6,
    bottle: 28,
    grapes: ['tempranillo'],
    sites: ['Rioja Oriental', 'Rioja Alavesa', 'Rioja Alta old vines'],
    hazard: { name: 'Drought', chance: 0.08, blurb: 'a drought shriveled the crop' },
    blurb: "Spain's classic, aged for years in oak before release.",
  },
  mendoza: {
    name: 'Mendoza',
    country: 'Argentina',
    perAcre: 25_000,
    prestige: 0.5,
    bottle: 22,
    grapes: ['malbec', 'cabernet'],
    sites: ['Eastern Mendoza', 'Luján de Cuyo', 'Uco Valley high altitude'],
    hazard: { name: 'Hail', chance: 0.12, blurb: 'a hailstorm shredded the vines' },
    blurb: 'Malbec under the Andes. Big estates for the price of a Napa acre.',
  },
  barossa: {
    name: 'Barossa Valley',
    country: 'Australia',
    perAcre: 40_000,
    prestige: 0.6,
    bottle: 32,
    grapes: ['syrah', 'cabernet'],
    sites: ['Valley floor', 'Eden Valley', 'Ancient-vine block'],
    hazard: { name: 'Heat wave', chance: 0.1, blurb: 'a heat wave baked the grapes' },
    blurb: 'Shiraz from some of the oldest vines on earth.',
  },
  marlborough: {
    name: 'Marlborough',
    country: 'New Zealand',
    perAcre: 35_000,
    prestige: 0.5,
    bottle: 22,
    grapes: ['sauvignon_blanc', 'pinot_noir'],
    sites: ['Wairau plains', 'Southern Valleys', 'Awatere hillside'],
    hazard: { name: 'Spring frost', chance: 0.1, blurb: 'a spring frost killed the buds' },
    blurb: 'Zesty sauvignon blanc the whole world drinks.',
  },
  mosel: {
    name: 'Mosel',
    country: 'Germany',
    perAcre: 40_000,
    prestige: 0.65,
    bottle: 30,
    grapes: ['riesling'],
    sites: ['River flats', 'Bernkastel slopes', 'Steep slate cliffs'],
    hazard: { name: 'Harvest rain', chance: 0.1, blurb: 'rain came at harvest and rotted the grapes' },
    blurb: 'Riesling from slate slopes so steep they are picked by hand.',
  },
}
export const WINE_REGION_IDS = Object.keys(WINE_REGIONS) as WineRegion[]

export const GRAPES: Record<Grape, { name: string; color: 'red' | 'white' | 'sparkling'; tons: number; price: number }> = {
  cabernet: { name: 'Cabernet Sauvignon', color: 'red', tons: 3, price: 1 },
  merlot: { name: 'Merlot', color: 'red', tons: 3.6, price: 0.8 },
  pinot_noir: { name: 'Pinot Noir', color: 'red', tons: 2.4, price: 1.1 },
  chardonnay: { name: 'Chardonnay', color: 'white', tons: 3.6, price: 0.8 },
  sauvignon_blanc: { name: 'Sauvignon Blanc', color: 'white', tons: 4.8, price: 0.55 },
  zinfandel: { name: 'Zinfandel', color: 'red', tons: 3.8, price: 0.6 },
  syrah: { name: 'Syrah', color: 'red', tons: 3.4, price: 0.75 },
  sangiovese: { name: 'Sangiovese', color: 'red', tons: 3.4, price: 0.85 },
  nebbiolo: { name: 'Nebbiolo', color: 'red', tons: 2.4, price: 1.1 },
  tempranillo: { name: 'Tempranillo', color: 'red', tons: 3.8, price: 0.7 },
  malbec: { name: 'Malbec', color: 'red', tons: 4.2, price: 0.6 },
  riesling: { name: 'Riesling', color: 'white', tons: 3.8, price: 0.7 },
  sparkling: { name: 'Champagne (chardonnay and pinot)', color: 'sparkling', tons: 4.4, price: 1 },
}

/** Land cost, quality and bottle price for each kind of site, plus how big a plot you can find. */
export const SITES: Record<SiteTier, { name: string; land: number; quality: number; price: number; crop: number; maxAcres: number }> = {
  standard: { name: 'Ordinary site', land: 1, quality: 0, price: 1, crop: 1, maxAcres: 1000 },
  premier: { name: 'Top site', land: 2.6, quality: 3, price: 1.6, crop: 0.85, maxAcres: 120 },
  grand: { name: 'Legendary site', land: 9, quality: 6, price: 2.5, crop: 0.6, maxAcres: 25 },
}

export const WINEMAKERS: Record<Winemaker, { name: string; salary: number; skill: number; names: string[] }> = {
  local: { name: 'A local winemaker', salary: 90_000, skill: 0, names: ['Dale Hensley', 'Rosa Medina', 'Tom Albrecht', 'Lucía Ferrer', 'Pete Okafor'] },
  rising: { name: 'A rising star', salary: 220_000, skill: 2, names: ['Camille Duret', 'Jonah Reyes', 'Ingrid Sato', 'Matteo Bianchi'] },
  acclaimed: { name: 'An acclaimed consultant', salary: 480_000, skill: 4, names: ['Henri Valcourt', 'Celia Marchetti', 'Rafael Ostrander'] },
  legend: { name: 'A living legend', salary: 1_200_000, skill: 6, names: ['Margaux Delaunay', 'Aurelio Conti'] },
}

export const STYLES: Record<WineStyle, { name: string; yield: number; score: number; price: number; pack: number; crush: number; blurb: string }> = {
  volume: { name: 'Everyday wine', yield: 1.6, score: -4, price: 0.45, pack: 12, crush: 0.45, blurb: 'Big crops, simple wine, sold in every supermarket.' },
  estate: { name: 'Estate wine', yield: 1, score: 0, price: 1, pack: 25, crush: 1, blurb: 'The classic: your own grapes, made with care.' },
  reserve: { name: 'Reserve only', yield: 0.4, score: 2, price: 1.6, pack: 45, crush: 1.6, blurb: 'Thin the crop and keep only the best barrels.' },
}

export const FARMING: Record<Farming, { name: string; cost: number; score: number }> = {
  conventional: { name: 'Conventional', cost: 1, score: 0 },
  organic: { name: 'Organic', cost: 1.15, score: 0.5 },
  biodynamic: { name: 'Biodynamic', cost: 1.3, score: 1 },
}

export const PRICING: Record<WinePricing, { name: string; price: number; sell: number }> = {
  value: { name: 'Priced to sell', price: 0.75, sell: 0.15 },
  market: { name: 'Market price', price: 1, sell: 0 },
  premium: { name: 'Priced high', price: 1.4, sell: -0.15 },
}

export const VINE_UPGRADES: Record<VineUpgrade, { name: string; blurb: string; base: number; perAcre: number; years: number }> = {
  winery: { name: 'Your own winery', blurb: 'Crush and ferment at home instead of paying a custom-crush facility: about half the cost per case.', base: 1_500_000, perAcre: 20_000, years: 2 },
  tasting: { name: 'Tasting room', blurb: 'Visitors pay for tastings and join your mailing list, so more wine sells at full price.', base: 1_500_000, perAcre: 0, years: 1 },
  caves: { name: 'Barrel caves', blurb: 'Wine ages cool and steady underground: a point better every vintage.', base: 2_500_000, perAcre: 10_000, years: 2 },
}

const CRITIC = 'The Wine Ledger'
/** Bottles in a case, and cases a ton of grapes makes. */
const BOTTLES = 12
const CASES_PER_TON = 60

// ---------- Numbers ----------

export const wineOf = (s: GameState): WineBook => (s.wine ??= { vineyards: [] })
export const vineyardOf = (s: GameState, id: string) => s.wine?.vineyards.find((v) => v.id === id)
const marketMult = (s: GameState) => s.market.index / 100
const roundTo = (n: number, step: number) => Math.round(n / step) * step

export const landCost = (s: GameState, region: WineRegion, site: SiteTier, acres: number) => roundTo(WINE_REGIONS[region].perAcre * SITES[site].land * acres * marketMult(s), 10_000)
/** Rootstock, trellis, irrigation and labor to plant one acre. */
export const plantCost = (region: WineRegion, acres: number) => roundTo((25_000 + Math.min(40_000, WINE_REGIONS[region].perAcre * 0.05)) * acres, 10_000)
/** A producing vineyard sells for more than bare land plus planting: you skip three years without a crop. */
const ESTABLISHED = 1.35

export interface VineBuy {
  region: WineRegion
  site: SiteTier
  acres: number
  grape: Grape
  established: boolean
  name: string
}

export function vineQuote(s: GameState, b: VineBuy) {
  const land = landCost(s, b.region, b.site, b.acres)
  const plant = plantCost(b.region, b.acres)
  return b.established ? { land, plant: 0, total: roundTo((land + plant) * ESTABLISHED, 10_000) } : { land, plant, total: land + plant }
}

export function vineBuyProblem(s: GameState, b: VineBuy): string | null {
  if (s.character.age < 21) return 'You need to be 21'
  const r = WINE_REGIONS[b.region]
  if (!r) return 'Pick a region'
  if (!r.grapes.includes(b.grape)) return `${GRAPES[b.grape].name} doesn't grow well there`
  if (!(b.acres >= 2)) return 'At least 2 acres'
  if (b.acres > SITES[b.site].maxAcres) return `Sites like that come in ${SITES[b.site].maxAcres} acres at most`
  if (b.name.trim().length > 50) return 'Shorter name'
  if (s.money < vineQuote(s, b).total) return `Needs ${fmtMoney(vineQuote(s, b).total)}`
  return null
}

const defaultLabel = (s: GameState, region: WineRegion) =>
  WINE_REGIONS[region].country === 'France' ? `Château ${s.character.lastName}` : WINE_REGIONS[region].country === 'Italy' ? `Tenuta ${s.character.lastName}` : `${s.character.lastName} Estate`

export function buyVineyard(s: GameState, rng: Rng, b: VineBuy): Outcome | null {
  if (vineBuyProblem(s, b)) return null
  const r = WINE_REGIONS[b.region]
  const q = vineQuote(s, b)
  const name = b.name.trim() || defaultLabel(s, b.region)
  const age = b.established ? rng.int(12, b.site === 'grand' ? 45 : 30) : 0
  const maker = rng.pick(WINEMAKERS.local.names)
  return {
    text: b.established
      ? `You bought ${b.acres} acres of ${age}-year-old ${GRAPES[b.grape].name} vines in ${r.name} (${r.sites[tierIndex(b.site)]}) for ${fmtMoney(q.total)}. ${name} makes its first vintage this fall, with ${maker} as winemaker.`
      : `You bought ${b.acres} acres in ${r.name} (${r.sites[tierIndex(b.site)]}) and planted ${GRAPES[b.grape].name}, ${fmtMoney(q.total)} in all. The vines need three years before ${name} picks its first crop.`,
    tone: 'good',
    money: -q.total,
    stats: { happiness: 5 },
    apply: (g) => {
      wineOf(g).vineyards.push({
        id: newId(g, 'vine'),
        name,
        region: b.region,
        site: b.site,
        acres: b.acres,
        grape: b.grape,
        vineAge: age,
        winemaker: 'local',
        winemakerName: maker,
        style: 'estate',
        farming: 'conventional',
        pricing: 'market',
        upgrades: [],
        building: [],
        rep: Math.round(r.prestige * 20 + SITES[b.site].quality * 4),
        vintages: [],
        library: 0,
        land: q.land,
        improvements: q.total - q.land,
        boughtFor: q.total,
        since: g.character.age,
        llc: `${name} LLC`,
        history: [],
        lastProfit: 0,
      })
    },
  }
}

const tierIndex = (t: SiteTier) => (t === 'standard' ? 0 : t === 'premier' ? 1 : 2)
export const siteName = (v: Vineyard) => WINE_REGIONS[v.region].sites[tierIndex(v.site)]
export const hasUpgrade = (v: Vineyard, u: VineUpgrade) => v.upgrades.includes(u)
export const producing = (v: Vineyard) => v.vineAge >= 3

/** Vines give their best wine between about 10 and 40 years old. */
const vineAgeScore = (age: number) => (age < 6 ? -3 : age < 10 ? -1 : age < 35 ? 1 : 2)

/** Points get harder to earn near the top: past 94, each step counts half. */
const compress = (raw: number) => (raw > 94 ? 94 + (raw - 94) * 0.5 : raw)

/** The score a normal year would bring, before the weather. */
export const expectedScore = (s: GameState, v: Vineyard) => Math.round(compress(rawScore(s, v)))

function rawScore(s: GameState, v: Vineyard) {
  const r = WINE_REGIONS[v.region]
  const sharedCaves = heldVineyards(s).some((x) => hasUpgrade(x, 'caves')) && v.held
  return (
    80 +
    r.prestige * 4 +
    SITES[v.site].quality +
    WINEMAKERS[v.winemaker].skill +
    vineAgeScore(v.vineAge) +
    FARMING[v.farming].score +
    STYLES[v.style].score +
    (hasUpgrade(v, 'caves') || sharedCaves ? 1 : 0)
  )
}

/** Release price for one bottle at a given score. */
export function bottlePrice(v: Vineyard, score: number) {
  const r = WINE_REGIONS[v.region]
  const raw = r.bottle * GRAPES[v.grape].price * SITES[v.site].price * STYLES[v.style].price * PRICING[v.pricing].price * 1.1 ** (score - 90) * (0.6 + v.rep / 100)
  return Math.max(v.style === 'volume' ? 10 : 15, Math.round(raw))
}

/** Cases a normal year makes. */
export const expectedCases = (v: Vineyard) =>
  producing(v) ? Math.round(v.acres * GRAPES[v.grape].tons * STYLES[v.style].yield * SITES[v.site].crop * CASES_PER_TON * Math.min(1, (v.vineAge - 2) / 3)) : 0

/** Your own winery crushes for every vineyard in the wine company. */
const ownCrush = (s: GameState, v: Vineyard) => hasUpgrade(v, 'winery') || (!!v.held && heldVineyards(s).some((x) => hasUpgrade(x, 'winery')))
const mailingShare = (v: Vineyard) => Math.min(0.85, 0.12 + v.rep / 180 + (hasUpgrade(v, 'tasting') ? 0.15 : 0))

/** What a library bottle sells for now: great wine gains with age, ordinary wine fades. */
export const agedPrice = (vt: Vintage, year: number) => {
  const age = Math.max(0, year - vt.year)
  return Math.round(vt.price * (vt.score >= 95 ? 1 + 0.09 * age : vt.score >= 92 ? 1 + 0.05 * age : Math.max(0.5, 1 - 0.05 * Math.max(0, age - 2))))
}

export function vineValue(s: GameState, v: Vineyard) {
  const brand = Math.max(0, v.history.length ? v.history.slice(-3).reduce((a, b) => a + b, 0) / Math.min(3, v.history.length) : 0) * 7
  const stock = v.vintages.reduce((sum, vt) => sum + (vt.left + vt.library) * BOTTLES * agedPrice(vt, yearOf(s)) * 0.4, 0)
  return Math.round(v.land + v.improvements + brand + stock)
}

export const wineValue = (s: GameState) => (s.wine?.vineyards ?? []).reduce((sum, v) => sum + vineValue(s, v), 0)
export const heldVineyards = (s: GameState) => (s.wine?.vineyards ?? []).filter((v) => v.held)
export const looseVineyards = (s: GameState) => (s.wine?.vineyards ?? []).filter((v) => !v.held)

/** The wine company's combined books. */
export function wineTotals(s: GameState) {
  const list = heldVineyards(s)
  const lines: Record<string, number> = {}
  for (const v of list) for (const [k, x] of Object.entries(v.books?.lines ?? {})) lines[k] = (lines[k] ?? 0) + x
  const sum = (f: (v: Vineyard) => number) => list.reduce((a, v) => a + f(v), 0)
  return {
    count: list.length,
    acres: sum((v) => v.acres),
    cases: sum((v) => v.books?.cases ?? 0),
    revenue: sum((v) => v.books?.revenue ?? 0),
    costs: sum((v) => v.books?.costs ?? 0),
    profit: sum((v) => v.books?.profit ?? 0),
    value: sum((v) => vineValue(s, v)),
    lines,
  }
}

/** Your open golf clubs with members, who drink your wine when it's the house pour. */
export const pourClubs = (s: GameState) => estatesOf(s).golf.filter((c) => !c.yearsLeft && GOLF_PLANS[c.plan].capacity > 0 && c.members > 0)
/** The venues pouring a wine as the house pour. Older saves had one switch for every golf club. */
export const clubsFor = (s: GameState, v: Vineyard) => venuesOf(s).filter((c) => (v.clubs ? v.clubs.includes(c.id) : !!v.house && c.kind === 'golf'))
/** The venues a level of this wine is exclusive to. Empty means it sells everywhere. */
export const exclusiveFor = (s: GameState, v: Vineyard, level: WineLevel) => venuesOf(s).filter((c) => v.exclusive?.[level]?.includes(c.id))

/** Puts a vintage's owner allocation straight into your cellar. */
function keepWine(s: GameState, v: Vineyard, year: number, score: number, price: number, n: number) {
  s.lifestyle.items.push({
    id: newId(s, 'item'),
    kind: 'own_wine',
    name: `${v.name} ${GRAPES[v.grape].name} ${year}, ${n} case${n > 1 ? 's' : ''} (your allocation)`,
    category: 'wine',
    value: n * BOTTLES * price,
    boughtFor: 0,
    since: s.character.age,
    score,
  })
}

/** Pours up to `want` cases into venues, using up what their guests drink. */
export function pourInto(venues: Venue[], thirst: Map<string, number>, want: number, price: number, into?: { went?: Record<string, number> }) {
  let n = 0
  let cheap = false
  for (const c of venues) {
    const k = Math.min(want - n, thirst.get(c.id) ?? 0)
    if (k <= 0) continue
    thirst.set(c.id, (thirst.get(c.id) ?? 0) - k)
    n += k
    if (into) track(into, `Poured at ${c.name}`, k)
    if (price >= PRICEY_BOTTLE && c.rating < CHEAP_CLUB) cheap = true
  }
  return { n, cheap }
}
/** A bottle this pricey at a club rated under 60 cheapens the label a little. */
export const CHEAP_CLUB = 60
export const PRICEY_BOTTLE = 150

// ---------- Actions ----------

export function hireWinemaker(s: GameState, rng: Rng, id: string, tier: Winemaker): Outcome | null {
  const v = vineyardOf(s, id)
  if (!v || v.winemaker === tier) return null
  const d = WINEMAKERS[tier]
  const name = rng.pick(d.names)
  // Changing your mind the same year costs nothing: pay runs yearly, at harvest.
  const redo = v.hiredIn === yearOf(s)
  return {
    text:
      `${name} is now the winemaker at ${v.name}, for ${fmtMoney(d.salary)} a year.${tier === 'legend' ? ' Critics will taste the next vintage with extra interest.' : ''}` +
      (redo ? ` ${v.winemakerName} hadn't started yet, so there's nothing to pay for the change.` : ''),
    tone: 'good',
    apply: (g) => {
      const x = vineyardOf(g, id)!
      if (redo && x.winemaker === 'legend') x.rep = clamp(x.rep - 5)
      x.winemaker = tier
      x.winemakerName = name
      x.hiredIn = yearOf(g)
      if (tier === 'legend') x.rep = clamp(x.rep + 5)
    },
  }
}

export const upgradeCost = (v: Vineyard, u: VineUpgrade) => roundTo(VINE_UPGRADES[u].base + VINE_UPGRADES[u].perAcre * v.acres, 100_000)

export function upgradeProblem(s: GameState, v: Vineyard | undefined, u: VineUpgrade): string | null {
  if (!v) return 'No such vineyard'
  if (hasUpgrade(v, u)) return 'Already built'
  if (v.building.some((b) => b.kind === u)) return 'Already being built'
  if (s.money < upgradeCost(v, u)) return `Needs ${fmtMoney(upgradeCost(v, u))}`
  return null
}

export function buildUpgrade(s: GameState, id: string, u: VineUpgrade): Outcome | null {
  const v = vineyardOf(s, id)
  if (upgradeProblem(s, v, u)) return null
  const d = VINE_UPGRADES[u]
  const cost = upgradeCost(v!, u)
  return {
    text: `Work started on ${d.name.toLowerCase().replace('your own', 'a')} at ${v!.name}: ${fmtMoney(cost)}, ready in ${d.years} year${d.years > 1 ? 's' : ''}.`,
    tone: 'good',
    money: -cost,
    apply: (g) => {
      vineyardOf(g, id)!.building.push({ kind: u, yearsLeft: d.years, cost })
      bookJob(g, 'construction', cost, `${d.name} at ${v!.name}`, d.years)
    },
  }
}

export type VineSetting =
  | { style: WineStyle }
  | { farming: Farming }
  | { pricing: WinePricing }
  | { library: number }
  | { club: string; on: boolean }
  | { exclusive: WineLevel; venue: string; on: boolean }
  | { keep: number }
  | { name: string }

export function setVine(s: GameState, id: string, set: VineSetting): Outcome | null {
  const v = vineyardOf(s, id)
  if (!v) return null
  if ('name' in set) {
    const n = set.name.trim()
    if (!n || n.length > 50 || n === v.name) return null
    return {
      text: `${v.name} is now sold as ${n}. Collectors take a while to learn a new label.`,
      tone: 'neutral',
      apply: (g) => void Object.assign(vineyardOf(g, id)!, { name: n, rep: Math.round(v.rep * 0.85) }),
    }
  }
  if ('club' in set && !venuesOf(s).some((c) => c.id === set.club)) return null
  if ('keep' in set) {
    const n = Math.floor(set.keep)
    if (!(n >= 0) || n > 1_000 || n === (v.keep ?? 0)) return null
    return {
      text: n ? `${v.name} will set aside ${n} case${n > 1 ? 's' : ''} of every vintage for your cellar.` : `${v.name} stopped setting wine aside for you.`,
      tone: 'neutral',
      apply: (g) => void (vineyardOf(g, id)!.keep = n || undefined),
    }
  }
  if ('exclusive' in set) {
    const venue = venuesOf(s).find((c) => c.id === set.venue)
    const now = v.exclusive?.[set.exclusive] ?? []
    if (!venue || now.includes(set.venue) === set.on) return null
    const level = set.exclusive === 'release' ? 'new releases' : 'library bottles'
    const left = set.on ? now.length + 1 : now.length - 1
    return {
      text: set.on
        ? `${v.name} ${level} are now exclusive to ${venue.name}${left > 1 ? ` and ${left - 1} more of your venues` : ''}. Stores and the mailing list won't get them.`
        : left
          ? `${venue.name} no longer gets ${v.name} ${level}. They stay exclusive to your other ${left === 1 ? 'venue' : `${left} venues`}.`
          : `${v.name} ${level} are no longer exclusive. They go back on sale everywhere.`,
      tone: 'neutral',
      apply: (g) => {
        const x = vineyardOf(g, id)!
        const ids = set.on ? [...now, set.venue] : now.filter((c) => c !== set.venue)
        x.exclusive = { ...x.exclusive, [set.exclusive]: ids.length ? ids : undefined }
      },
    }
  }
  if ('library' in set && ![0, 0.05, 0.1, 0.2].includes(set.library)) return null
  const what =
    'style' in set
      ? `${v.name} now makes ${STYLES[set.style].name.toLowerCase()}.`
      : 'farming' in set
        ? `${v.name} is now farmed ${FARMING[set.farming].name.toLowerCase()}.`
        : 'pricing' in set
          ? `${v.name} is now ${PRICING[set.pricing].name.toLowerCase()}.`
          : 'library' in set
            ? set.library
              ? `${v.name} now holds back ${Math.round(set.library * 100)}% of each vintage for the library.`
              : `${v.name} stopped holding wine back for the library.`
            : `${venuesOf(s).find((c) => c.id === set.club)!.name} ${set.on ? `now pours ${v.name} as the house wine` : `stopped pouring ${v.name}`}.`
  return {
    text: what,
    tone: 'neutral',
    apply: (g) => {
      const x = vineyardOf(g, id)!
      if ('club' in set) {
        const now = clubsFor(g, x).map((c) => c.id)
        x.clubs = set.on ? [...new Set([...now, set.club])] : now.filter((c) => c !== set.club)
        x.house = undefined
      } else Object.assign(x, set)
    },
  }
}

const REPLANT = 0.8
export function replant(s: GameState, id: string, grape: Grape): Outcome | null {
  const v = vineyardOf(s, id)
  if (!v || v.grape === grape || !WINE_REGIONS[v.region].grapes.includes(grape)) return null
  const cost = roundTo(plantCost(v.region, v.acres) * REPLANT, 10_000)
  if (s.money < cost) return null
  return {
    text: `You pulled out the ${GRAPES[v.grape].name} at ${v.name} and planted ${GRAPES[grape].name} for ${fmtMoney(cost)}. No crop for three years.`,
    tone: 'neutral',
    money: -cost,
    apply: (g) => void Object.assign(vineyardOf(g, id)!, { grape, vineAge: 0 }),
  }
}
export const replantCost = (v: Vineyard) => roundTo(plantCost(v.region, v.acres) * REPLANT, 10_000)

export function sellVineyard(s: GameState, id: string): Outcome | null {
  const v = vineyardOf(s, id)
  if (!v) return null
  const price = Math.round(vineValue(s, v) * 0.95)
  return {
    text: `You sold ${v.name} for ${fmtMoney(price)}${v.vintages.some((x) => x.left || x.library) ? ', with the wine still in its warehouse' : ''}.`,
    tone: price >= v.boughtFor ? 'good' : 'neutral',
    money: price,
    capitalGain: price - v.boughtFor,
    apply: (g) => {
      wineOf(g).vineyards = wineOf(g).vineyards.filter((x) => x.id !== id)
    },
  }
}

/** Sells every library case at today's aged price. */
export function releaseLibrary(s: GameState, id: string): Outcome | null {
  const v = vineyardOf(s, id)
  if (!v) return null
  const year = yearOf(s)
  const ready = v.vintages.filter((x) => x.library > 0 && year - x.year >= 3)
  if (!ready.length) return null
  const cases = ready.reduce((sum, x) => sum + x.library, 0)
  const money = Math.round(ready.reduce((sum, x) => sum + x.library * BOTTLES * agedPrice(x, year) * 0.85, 0))
  return {
    text: `${v.name} released ${cases.toLocaleString('en-US')} cases of library wine (${ready.map((x) => x.year).join(', ')}) to collectors for ${fmtMoney(money)}.`,
    tone: 'good',
    money,
    apply: (g) => {
      for (const x of vineyardOf(g, id)!.vintages)
        if (ready.some((r) => r.year === x.year)) {
          track(x, `Library release to collectors (${year - x.year} yrs old)`, x.library)
          x.library = 0
        }
    },
  }
}

/** Moves cases of one vintage into your own cellar, where they're yours to drink, gift or sell. */
export function cellarWine(s: GameState, id: string, year: number, cases: number): Outcome | null {
  const v = vineyardOf(s, id)
  const vt = v?.vintages.find((x) => x.year === year)
  if (!v || !vt || !(cases >= 1)) return null
  const have = vt.left + vt.library
  const n = Math.min(Math.floor(cases), have)
  if (!n) return null
  const value = n * BOTTLES * agedPrice(vt, yearOf(s))
  return {
    text: `You took ${n} case${n > 1 ? 's' : ''} of ${v.name} ${year} (${vt.score} points) home for your own cellar.`,
    tone: 'good',
    stats: { happiness: 2 },
    apply: (g) => {
      const x = vineyardOf(g, id)!.vintages.find((y) => y.year === year)!
      const fromLeft = Math.min(x.left, n)
      x.left -= fromLeft
      x.library -= n - fromLeft
      track(x, 'Taken home to your cellar', n)
      const item: LuxuryItem = {
        id: newId(g, 'item'),
        kind: 'own_wine',
        name: `${v.name} ${GRAPES[v.grape].name} ${year}, ${n} case${n > 1 ? 's' : ''}`,
        category: 'wine',
        value,
        boughtFor: 0,
        since: g.character.age,
        score: vt.score,
      }
      g.lifestyle.items.push(item)
    },
  }
}

// ---------- Yearly ----------

const WEATHER: { name: string; chance: number; score: number; crop: number }[] = [
  { name: 'A legendary year', chance: 0.07, score: 4, crop: 0.95 },
  { name: 'A great year', chance: 0.17, score: 2, crop: 1 },
  { name: 'A good, steady year', chance: 0.46, score: 0, crop: 1 },
  { name: 'A cool, rainy year', chance: 0.3, score: -2, crop: 0.9 },
]

function rollWeather(rng: Rng, v: Vineyard) {
  const h = WINE_REGIONS[v.region].hazard
  if (rng.chance(h.chance)) return { name: h.name, score: h.name === 'Wildfire smoke' ? -7 : -4, crop: h.name === 'Wildfire smoke' ? 0.9 : rng.float(0.35, 0.7), bad: h.blurb }
  let roll = rng.next()
  for (const w of WEATHER) {
    if (roll < w.chance) return { ...w, bad: '' }
    roll -= w.chance
  }
  return { ...WEATHER[2], bad: '' }
}

/** Runs every vineyard for a year: construction, the harvest, sales and the books. */
export function vineyardTick(s: GameState, rng: Rng): { income: number; expenses: number } {
  const list = s.wine?.vineyards ?? []
  let income = 0
  let expenses = 0
  const year = yearOf(s)
  const heldCount = heldVineyards(s).length
  // Each venue's guests drink so much wine a year, shared by the wines it pours. Exclusives pour first.
  const thirst = new Map(venuesOf(s).map((c) => [c.id, c.wine]))
  for (const v of list) {
    const r = WINE_REGIONS[v.region]
    const lines: Record<string, number> = {}
    const add = (k: string, x: number) => void (lines[k] = (lines[k] ?? 0) + Math.round(x))
    for (const b of v.building) {
      b.yearsLeft -= 1
      if (b.yearsLeft <= 0) {
        v.upgrades.push(b.kind)
        v.improvements += Math.round(b.cost * 0.85)
        addLog(s, `${VINE_UPGRADES[b.kind].name.replace('Your own winery', 'The new winery')} at ${v.name} is open.`, 'good')
      }
    }
    v.building = v.building.filter((b) => b.yearsLeft > 0)
    v.land = Math.round(v.land * (1 + s.market.change * 0.7 + (rng.next() - 0.5) * 0.04 + (v.rep - 50) / 5000))
    v.vineAge += 1

    // Farming, the winemaker and the buildings cost money with or without a crop.
    const shared = v.held && heldCount >= 2 ? 0.95 : 1
    add('Farming the vines', -v.acres * (4_000 + Math.min(16_000, r.perAcre * 0.02)) * FARMING[v.farming].cost * shared)
    add('Winemaker', -WINEMAKERS[v.winemaker].salary)
    if (v.upgrades.length) add('Buildings upkeep', -v.upgrades.reduce((sum, u) => sum + upgradeCost(v, u), 0) * 0.025)
    add('Insurance and taxes', -(v.land + v.improvements) * 0.006)

    // Older wine still in the warehouse sells off slowly, or waits for the venues it's exclusive to.
    const onlyNew = exclusiveFor(s, v, 'release')
    const onlyOld = exclusiveFor(s, v, 'library')
    let cheapened = false
    for (const vt of v.vintages) {
      if (!vt.left || vt.year === year) continue
      if (onlyNew.length) {
        const p = pourInto(onlyNew, thirst, vt.left, agedPrice(vt, year), vt)
        vt.left -= p.n
        vt.sold += p.n
        cheapened ||= p.cheap
        add('Exclusive pours', p.n * BOTTLES * agedPrice(vt, year) * 0.9 * EXCLUSIVE_MARKUP)
        continue
      }
      const n = Math.ceil(vt.left * 0.45)
      vt.left -= n
      vt.sold += n
      track(vt, 'Sold off later at a discount', n)
      add('Back vintages', n * BOTTLES * agedPrice(vt, year) * 0.5)
    }
    // Library bottles with three years in the bottle pour at the venues they're exclusive to; the rest keeps aging.
    if (onlyOld.length)
      for (const vt of [...v.vintages].sort((a, b) => a.year - b.year)) {
        if (!vt.library || year - vt.year < 3) continue
        const p = pourInto(onlyOld, thirst, vt.library, agedPrice(vt, year), vt)
        vt.library -= p.n
        vt.sold += p.n
        cheapened ||= p.cheap
        add('Exclusive library pours', p.n * BOTTLES * agedPrice(vt, year) * 0.9 * EXCLUSIVE_MARKUP)
      }

    if (producing(v)) {
      const w = rollWeather(rng, v)
      const score = Math.max(72, Math.min(100, Math.round(compress(rawScore(s, v) + w.score + rng.int(-2, 2)))))
      const cases = Math.round(expectedCases(v) * w.crop * rng.float(0.9, 1.1))
      const price = bottlePrice(v, score)
      const library = Math.round(cases * v.library)
      // Your own allocation comes off the top, before the library, the venues and the stores.
      const kept = Math.min(v.keep ?? 0, cases - library)
      if (kept) keepWine(s, v, year, score, price, kept)
      const went: Record<string, number> = {}
      if (kept) went['Your allocation (cellar)'] = kept
      let toSell = cases - library - kept
      let excl = 0
      let club = 0
      if (onlyNew.length) {
        // Exclusive: none goes to stores or the mailing list. What the venues don't drink waits in the warehouse.
        const p = pourInto(onlyNew, thirst, toSell, price, { went })
        excl = p.n
        cheapened ||= p.cheap
        toSell = 0
      } else {
        const p = pourInto(clubsFor(s, v), thirst, toSell, price, { went })
        club = p.n
        cheapened ||= p.cheap
        toSell -= club
      }
      // Supermarket wine sells on price; fine wine sells on its score, and fewer people buy at the very top.
      const base = v.style === 'volume' ? 0.8 + (score - 82) / 40 : 0.55 + (score - 88) / 20 + v.rep / 300
      const sellThrough = Math.max(0.25, Math.min(1, base + PRICING[v.pricing].sell) * (price > 300 ? (300 / price) ** 0.25 : 1))
      const direct = Math.round(toSell * mailingShare(v) * Math.min(1, sellThrough + 0.1))
      const trade = Math.round(toSell * (1 - mailingShare(v)) * sellThrough)
      const left = onlyNew.length ? cases - library - kept - excl : toSell - direct - trade
      if (direct) went['Mailing list and tasting room'] = direct
      if (trade) went['Distributors, shops and restaurants'] = trade
      add('Mailing list and club sales', direct * BOTTLES * price * 0.92)
      add('Distributors and restaurants', trade * BOTTLES * price * 0.5)
      if (club) add('Poured at your venues', club * BOTTLES * price * 0.9)
      if (excl) add('Exclusive pours', excl * BOTTLES * price * 0.9 * EXCLUSIVE_MARKUP)
      add(ownCrush(s, v) ? 'Winemaking (your winery)' : 'Custom crush fees', -cases * (ownCrush(s, v) ? 45 : 85) * STYLES[v.style].crush)
      add('Bottles, corks and labels', -cases * STYLES[v.style].pack)
      add('Marketing', -(direct + trade) * BOTTLES * price * 0.07)
      v.vintages.push({ year, weather: w.bad ? `${w.name}: ${w.bad}` : w.name, score, cases, price, sold: direct + trade + club + excl, left, library, ...(kept ? { kept } : {}), went })
      v.vintages = v.vintages.slice(-15)
      // Critics move the label's name a little every vintage.
      const target = clamp((score - 82) * 6)
      v.rep = clamp(Math.round(v.rep + (target - v.rep) * 0.3 + (v.pricing === 'premium' && score >= 93 ? 2 : 0)))
      if (score >= 98) {
        s.renown.fame = clamp(s.renown.fame + (score === 100 ? 4 : 2))
        addLog(s, `${CRITIC} gave ${v.name} ${year} ${score === 100 ? 'a perfect 100 points. Collectors are fighting over every bottle' : `${score} points, one of the wines of the vintage`}.`, 'good')
      } else if (score >= 96 && rng.chance(0.15)) {
        v.rep = clamp(v.rep + 8)
        s.renown.fame = clamp(s.renown.fame + 2)
        addLog(s, `${CRITIC} named ${v.name} ${year} its Wine of the Year.`, 'good')
      } else if (w.bad) addLog(s, `A hard year at ${v.name}: ${w.bad}. The ${year} scored ${score}.`, 'bad')
      lines.cases = cases
    }
    if (cheapened) v.rep = clamp(v.rep - 2)
    // Being hard to get builds a little mystique, as long as the places pouring it are fine ones.
    const only = [...onlyNew, ...onlyOld]
    if (only.length && only.reduce((a, c) => a + c.rating, 0) / only.length >= 70 && v.rep >= 40) v.rep = clamp(v.rep + 1)
    if (hasUpgrade(v, 'tasting')) add('Tasting room visitors', (6_000 + v.rep * 300) * 45 * rng.float(0.85, 1.15))

    const cases = lines.cases ?? 0
    delete lines.cases
    const revenue = Object.values(lines).reduce((a, x) => a + (x > 0 ? x : 0), 0)
    const costs = -Object.values(lines).reduce((a, x) => a + (x < 0 ? x : 0), 0)
    v.books = { lines, revenue, costs, profit: revenue - costs, cases }
    v.lastProfit = revenue - costs
    v.history = [...v.history, v.lastProfit].slice(-6)
    income += revenue
    expenses += costs
  }
  return { income, expenses }
}

/** Status points for the rich list. */
export const wineStatus = (s: GameState) => (s.wine?.vineyards ?? []).reduce((sum, v) => sum + 2 + Math.round(v.rep / 25) + (v.site === 'grand' ? 3 : 0), 0)

// ---------- Dispatch ----------

export type VineAction =
  | ({ type: 'vine_buy' } & VineBuy)
  | { type: 'vine_winemaker'; id: string; tier: Winemaker }
  | { type: 'vine_build'; id: string; upgrade: VineUpgrade }
  | { type: 'vine_set'; id: string; set: VineSetting }
  | { type: 'vine_replant'; id: string; grape: Grape }
  | { type: 'vine_sell'; id: string }
  | { type: 'vine_release'; id: string }
  | { type: 'vine_cellar'; id: string; year: number; cases: number }
export const VINE_TYPES = ['vine_buy', 'vine_winemaker', 'vine_build', 'vine_set', 'vine_replant', 'vine_sell', 'vine_release', 'vine_cellar']

export function vineAction(s: GameState, rng: Rng, a: VineAction): Outcome | null {
  switch (a.type) {
    case 'vine_buy':
      return buyVineyard(s, rng, a)
    case 'vine_winemaker':
      return hireWinemaker(s, rng, a.id, a.tier)
    case 'vine_build':
      return buildUpgrade(s, a.id, a.upgrade)
    case 'vine_set':
      return setVine(s, a.id, a.set)
    case 'vine_replant':
      return replant(s, a.id, a.grape)
    case 'vine_sell':
      return sellVineyard(s, a.id)
    case 'vine_release':
      return releaseLibrary(s, a.id)
    case 'vine_cellar':
      return cellarWine(s, a.id, a.year, a.cases)
  }
}

/** Once a year: a library release. The winemaker can change any time (and for free the same year you hired one). */
export const vineKey = (a: VineAction): string | null => (a.type === 'vine_release' ? `vine_release:${a.id}` : null)

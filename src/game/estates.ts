import { golfStatus, golfTick, golfValue, type GolfCourse } from './golf'
import { WORLD, worldRng, type Rng } from './rng'
import type { GameState, Outcome } from './types'
import { addLog, aOrAn, clamp, fmtMoney, newId } from './util'

// ---------- Types ----------

export type IslandSize = 'cay' | 'small' | 'medium' | 'large' | 'huge'
export type RegionId = 'bahamas' | 'caribbean' | 'belize' | 'fiji' | 'maldives' | 'seychelles' | 'greece' | 'maine'
export type IslandBuild =
  | 'dock'
  | 'villa'
  | 'staff_quarters'
  | 'utilities'
  | 'helipad'
  | 'beach_club'
  | 'marina'
  | 'airstrip'
  | 'boutique_resort'
  | 'golf_course'
  | 'vineyard'
  | 'eco_reserve'
  | 'mega_resort'
  | 'town'

export interface Development {
  kind: IslandBuild
  /** Years left until it opens; 0 means it's running. */
  yearsLeft: number
  cost: number
}

export interface Island {
  id: string
  name: string
  region: RegionId
  size: IslandSize
  acres: number
  /** Value of the land alone. */
  land: number
  boughtFor: number
  since: number
  builds: Development[]
  /** Festivals thrown here. */
  festivals?: number
  /** Neighbors who bought villa plots and pay a yearly fee. */
  plotsSold?: number
}

export interface IslandListing {
  id: string
  name: string
  region: RegionId
  size: IslandSize
  acres: number
  price: number
  /** Your real estate advisor found it for you, off the market. */
  found?: boolean
}

export interface Estates {
  islands: Island[]
  listings: IslandListing[]
  golf: GolfCourse[]
  /** Your golf handicap, once you've played. */
  handicap?: number
  lastRound?: number
  /** Club championships you've won. */
  titles?: number
}

// ---------- Catalog ----------

export const REGIONS: Record<RegionId, { name: string; perAcre: number; storms: number; blurb: string }> = {
  bahamas: {
    name: 'The Bahamas',
    perAcre: 450_000,
    storms: 0.07,
    blurb: 'Turquoise water, an hour from Miami.',
  },
  caribbean: {
    name: 'British Virgin Islands',
    perAcre: 520_000,
    storms: 0.07,
    blurb: 'Where billionaires have kept islands for decades.',
  },
  belize: {
    name: 'Belize',
    perAcre: 180_000,
    storms: 0.05,
    blurb: 'Next to the second-largest barrier reef in the world.',
  },
  fiji: {
    name: 'Fiji',
    perAcre: 220_000,
    storms: 0.05,
    blurb: 'Remote South Pacific paradise.',
  },
  maldives: {
    name: 'The Maldives',
    perAcre: 700_000,
    storms: 0.01,
    blurb: 'Overwater villas and the clearest water on Earth.',
  },
  seychelles: {
    name: 'Seychelles',
    perAcre: 600_000,
    storms: 0.01,
    blurb: 'Granite boulders and giant tortoises.',
  },
  greece: {
    name: 'Greek Islands',
    perAcre: 400_000,
    storms: 0.01,
    blurb: 'Olive groves above the Aegean.',
  },
  maine: {
    name: 'Coast of Maine',
    perAcre: 90_000,
    storms: 0.02,
    blurb: 'Pine trees, lobster boats and cold water.',
  },
}

export const SIZES: Record<IslandSize, { label: string; acres: [number, number]; scale: number }> = {
  cay: { label: 'Cay', acres: [3, 12], scale: 1.4 },
  small: { label: 'Small island', acres: [15, 80], scale: 1 },
  medium: { label: 'Medium island', acres: [100, 600], scale: 0.6 },
  large: { label: 'Large island', acres: [800, 3_000], scale: 0.35 },
  huge: { label: 'Huge island', acres: [5_000, 20_000], scale: 0.2 },
}

export interface BuildDef {
  name: string
  blurb: string
  acres: number
  cost: number
  years: number
  /** Yearly revenue once open, and yearly running costs. */
  revenue: number
  upkeep: number
  /** How much it adds to the island's value, as a share of its cost. */
  worth: number
  happiness: number
  status: number
  needs?: IslandBuild[]
  /** Smallest island size it fits on, beyond the acres. */
  minSize?: IslandSize
  /** Can only build one. */
  unique?: boolean
}

export const BUILDS: Record<IslandBuild, BuildDef> = {
  dock: {
    name: 'Dock',
    blurb: 'Boats can land. Needed for almost everything else.',
    acres: 1,
    cost: 2_000_000,
    years: 1,
    revenue: 0,
    upkeep: 60_000,
    worth: 0.8,
    happiness: 0,
    status: 1,
    unique: true,
  },
  utilities: {
    name: 'Solar farm & desalination',
    blurb: 'Power and fresh water. Needed for resorts and towns.',
    acres: 3,
    cost: 6_000_000,
    years: 1,
    revenue: 0,
    upkeep: 300_000,
    worth: 0.8,
    happiness: 0,
    status: 0,
    needs: ['dock'],
    unique: true,
  },
  villa: {
    name: 'Private villa',
    blurb: 'Your own home on the beach.',
    acres: 2,
    cost: 12_000_000,
    years: 1,
    revenue: 0,
    upkeep: 400_000,
    worth: 1,
    happiness: 6,
    status: 8,
    needs: ['dock'],
    unique: true,
  },
  staff_quarters: {
    name: 'Staff quarters',
    blurb: 'Housing for the people who keep the island running.',
    acres: 2,
    cost: 3_000_000,
    years: 1,
    revenue: 0,
    upkeep: 150_000,
    worth: 0.6,
    happiness: 1,
    status: 1,
    needs: ['dock'],
    unique: true,
  },
  helipad: {
    name: 'Helipad',
    blurb: 'Fly in from the mainland.',
    acres: 1,
    cost: 1_500_000,
    years: 1,
    revenue: 0,
    upkeep: 50_000,
    worth: 0.7,
    happiness: 1,
    status: 2,
    unique: true,
  },
  beach_club: {
    name: 'Beach club',
    blurb: 'Day guests come by boat for lunch and cocktails.',
    acres: 3,
    cost: 6_000_000,
    years: 1,
    revenue: 1_800_000,
    upkeep: 900_000,
    worth: 1,
    happiness: 2,
    status: 2,
    needs: ['dock'],
  },
  marina: {
    name: 'Marina',
    blurb: 'Slips for 60 yachts, rented by the night.',
    acres: 6,
    cost: 18_000_000,
    years: 2,
    revenue: 3_500_000,
    upkeep: 1_200_000,
    worth: 1.1,
    happiness: 1,
    status: 3,
    needs: ['dock'],
    unique: true,
  },
  eco_reserve: {
    name: 'Nature reserve',
    blurb: 'Protect the reef and wildlife. Your public image will thank you.',
    acres: 10,
    cost: 2_000_000,
    years: 1,
    revenue: 0,
    upkeep: 100_000,
    worth: 0.3,
    happiness: 2,
    status: 2,
  },
  vineyard: {
    name: 'Vineyard',
    blurb: 'Island wine with your name on the label.',
    acres: 40,
    cost: 8_000_000,
    years: 3,
    revenue: 2_200_000,
    upkeep: 1_000_000,
    worth: 1,
    happiness: 2,
    status: 3,
    needs: ['dock'],
    minSize: 'small',
  },
  airstrip: {
    name: 'Private airstrip',
    blurb: 'Land your jet right on the island.',
    acres: 60,
    cost: 25_000_000,
    years: 2,
    revenue: 0,
    upkeep: 800_000,
    worth: 0.9,
    happiness: 2,
    status: 6,
    needs: ['dock'],
    minSize: 'medium',
    unique: true,
  },
  boutique_resort: {
    name: 'Boutique resort',
    blurb: '40 luxury villas at $3,000 a night.',
    acres: 25,
    cost: 60_000_000,
    years: 2,
    revenue: 16_000_000,
    upkeep: 9_000_000,
    worth: 1.2,
    happiness: 2,
    status: 5,
    needs: ['dock', 'utilities', 'staff_quarters'],
    minSize: 'small',
  },
  golf_course: {
    name: 'Championship golf course',
    blurb: '18 holes along the ocean. Resort guests pay to play.',
    acres: 150,
    cost: 40_000_000,
    years: 2,
    revenue: 7_000_000,
    upkeep: 4_500_000,
    worth: 1.1,
    happiness: 4,
    status: 6,
    needs: ['dock', 'utilities'],
    minSize: 'medium',
  },
  mega_resort: {
    name: 'Mega resort & casino',
    blurb: '1,200 rooms, a casino and a water park.',
    acres: 150,
    cost: 400_000_000,
    years: 3,
    revenue: 110_000_000,
    upkeep: 70_000_000,
    worth: 1.2,
    happiness: 1,
    status: 10,
    needs: ['dock', 'utilities', 'staff_quarters', 'airstrip'],
    minSize: 'large',
  },
  town: {
    name: 'Island town',
    blurb: 'Homes, shops, a school and a harbor for 5,000 residents.',
    acres: 600,
    cost: 800_000_000,
    years: 4,
    revenue: 150_000_000,
    upkeep: 85_000_000,
    worth: 1.3,
    happiness: 3,
    status: 12,
    needs: ['dock', 'utilities', 'staff_quarters', 'airstrip'],
    minSize: 'huge',
    unique: true,
  },
}

// ---------- Numbers ----------

export const newEstates = (): Estates => ({
  islands: [],
  listings: [],
  golf: [],
})
/** Older saves have no estates yet. */
export const estatesOf = (s: GameState): Estates => s.estates ?? newEstates()
const ensure = (g: GameState) => (g.estates ??= newEstates())

const SIZE_ORDER: IslandSize[] = ['cay', 'small', 'medium', 'large', 'huge']
export const usedAcres = (i: Island) => i.builds.reduce((sum, b) => sum + BUILDS[b.kind].acres, 0)
export const freeAcres = (i: Island) => i.acres - usedAcres(i)
const opened = (i: Island, kind: IslandBuild) => i.builds.some((b) => b.kind === kind && b.yearsLeft === 0)
const has = (i: Island, kind: IslandBuild) => i.builds.some((b) => b.kind === kind)

export const islandValue = (i: Island) => Math.round(i.land + i.builds.reduce((sum, b) => sum + b.cost * (b.yearsLeft ? 0.6 : BUILDS[b.kind].worth), 0))
export const estatesValue = (s: GameState) => {
  const e = estatesOf(s)
  return e.islands.reduce((sum, i) => sum + islandValue(i), 0) + e.golf.reduce((sum, g) => sum + golfValue(g), 0)
}

/** Status points from islands and courses, for fame and the rich list. */
export const estateStatus = (s: GameState) => {
  const e = estatesOf(s)
  return e.islands.reduce((sum, i) => sum + 6 + i.builds.filter((b) => !b.yearsLeft).reduce((x, b) => x + BUILDS[b.kind].status, 0), 0) + e.golf.reduce((sum, g) => sum + golfStatus(g), 0)
}

// ---------- Islands ----------

const ISLAND_A = ['Coral', 'Pelican', 'Little', 'Palm', 'Turtle', 'Driftwood', 'Sandpiper', 'Mango', 'Hidden', 'Blue', 'Osprey', 'Sapphire']
const ISLAND_B = ['Cay', 'Key', 'Island', 'Isle', 'Atoll', 'Rock']

/** Islands for sale this year. The same ones show up if you age down. */
export function refreshIslands(s: GameState, rng: Rng) {
  const e = ensure(s)
  const count = 4 + (s.money > 500e6 ? 2 : 0)
  e.listings = Array.from({ length: count }, () => {
    const size = rng.weighted<IslandSize>([
      { item: 'cay', weight: 3 },
      { item: 'small', weight: 3 },
      { item: 'medium', weight: 2 },
      { item: 'large', weight: 1 },
      { item: 'huge', weight: 0.5 },
    ])!
    const region = rng.pick(Object.keys(REGIONS) as RegionId[])
    const [lo, hi] = SIZES[size].acres
    const acres = Math.round(Math.exp(rng.float(Math.log(lo), Math.log(hi))))
    const price = Math.round((acres * REGIONS[region].perAcre * SIZES[size].scale * rng.float(0.85, 1.2) * (s.market.index / 100)) / 100_000) * 100_000
    return {
      id: newId(s, 'isle'),
      name: `${rng.pick(ISLAND_A)} ${rng.pick(ISLAND_B)}`,
      region,
      size,
      acres,
      price,
    }
  }).sort((a, b) => a.price - b.price)
}

// ---------- Island search ----------

/** What your real estate advisor charges to hunt for an island. */
export const SEARCH_FEE = { standard: 50_000, elite: 250_000 } as const

/** The cheapest island of that size in that region, at today's prices. */
export function cheapestIsland(s: GameState, region: RegionId, size: IslandSize) {
  return Math.round((SIZES[size].acres[0] * REGIONS[region].perAcre * SIZES[size].scale * 0.85 * (s.market.index / 100)) / 100_000) * 100_000
}

export function islandSearchProblem(s: GameState, region: RegionId, size: IslandSize, budget: number): string | null {
  const pro = s.pros.broker
  if (!pro) return 'Hire a real estate advisor first (Business > Team & boards)'
  if (s.character.age < 21) return 'You need to be 21'
  const fee = SEARCH_FEE[pro.tier]
  if (s.money < fee) return `The search costs ${fmtMoney(fee)}`
  const low = cheapestIsland(s, region, size)
  if (budget < low * (pro.tier === 'elite' ? 0.88 : 0.97)) return `Even the smallest ${SIZES[size].label.toLowerCase()} in ${REGIONS[region].name} runs about ${fmtMoney(low)}`
  return null
}

/**
 * Your advisor goes looking for islands that match: the region, the size and a top price. A local broker turns up one
 * or two at asking; a top advisory firm finds three, some off the market below what they're worth.
 */
export function searchIslands(s: GameState, rng: Rng, region: RegionId, size: IslandSize, budget: number): Outcome | null {
  if (islandSearchProblem(s, region, size, budget)) return null
  const pro = s.pros.broker!
  const elite = pro.tier === 'elite'
  const fee = SEARCH_FEE[pro.tier]
  const [lo, hi] = SIZES[size].acres
  const found: IslandListing[] = []
  const n = elite ? 3 : rng.int(1, 2)
  for (let i = 0; i < n * 4 && found.length < n; i++) {
    const acres = Math.round(Math.exp(rng.float(Math.log(lo), Math.log(hi))))
    const discount = elite ? rng.float(0.82, 0.95) : 1
    const price = Math.round((acres * REGIONS[region].perAcre * SIZES[size].scale * rng.float(0.85, 1.2) * discount * (s.market.index / 100)) / 100_000) * 100_000
    if (price > budget) continue
    found.push({
      id: newId(s, 'isle') + `_${i}`,
      name: `${rng.pick(ISLAND_A)} ${rng.pick(ISLAND_B)}`,
      region,
      size,
      acres,
      price,
      found: true,
    })
  }
  const what = `${SIZES[size].label.toLowerCase()}s in ${REGIONS[region].name} under ${fmtMoney(budget)}`
  return {
    text: found.length
      ? `${pro.name} searched for ${what} and found ${found.length}: ${found.map((l) => `${l.name} (${l.acres.toLocaleString('en-US')} acres, ${fmtMoney(l.price)})`).join(', ')}. They're in your island listings until your next birthday.`
      : `${pro.name} searched for ${what} but nothing fit the budget this time. Try a bit more money or a smaller island.`,
    tone: found.length ? 'good' : 'neutral',
    money: -fee,
    apply: (g) => {
      const e = ensure(g)
      e.listings = [...found, ...e.listings]
    },
  }
}

export function buyIsland(s: GameState, listingId: string): Outcome | null {
  const l = estatesOf(s).listings.find((x) => x.id === listingId)
  if (!l || s.character.age < 21 || s.money < l.price) return null
  return {
    text: `You bought ${l.name}, a ${l.acres.toLocaleString('en-US')}-acre island in ${REGIONS[l.region].name}, for ${fmtMoney(l.price)}.`,
    tone: 'good',
    money: -l.price,
    stats: { happiness: 10 },
    apply: (g) => {
      const e = ensure(g)
      e.listings = e.listings.filter((x) => x.id !== listingId)
      e.islands.push({
        id: l.id,
        name: l.name,
        region: l.region,
        size: l.size,
        acres: l.acres,
        land: l.price,
        boughtFor: l.price,
        since: g.character.age,
        builds: [],
      })
      g.renown.fame = clamp(g.renown.fame + 4)
    },
  }
}

/** Why you can't build this here, if you can't. */
export function buildProblem(s: GameState, i: Island, kind: IslandBuild): string | null {
  const d = BUILDS[kind]
  if (d.unique && has(i, kind)) return 'Already built'
  if (d.minSize && SIZE_ORDER.indexOf(i.size) < SIZE_ORDER.indexOf(d.minSize)) return `Needs ${aOrAn(SIZES[d.minSize].label.toLowerCase())} or bigger`
  if (freeAcres(i) < d.acres) return `Needs ${d.acres} free acres (${freeAcres(i)} left)`
  const missing = (d.needs ?? []).filter((n) => !has(i, n))
  if (missing.length) return `Build ${missing.map((n) => BUILDS[n].name.toLowerCase()).join(', ')} first`
  if (s.money < d.cost) return 'Not enough cash'
  return null
}

export function buildOnIsland(s: GameState, islandId: string, kind: IslandBuild): Outcome | null {
  const i = estatesOf(s).islands.find((x) => x.id === islandId)
  if (!i || buildProblem(s, i, kind)) return null
  const d = BUILDS[kind]
  return {
    text: `Construction started on ${aOrAn(d.name.toLowerCase())} on ${i.name}, costing ${fmtMoney(d.cost)}. It opens in ${d.years} year${d.years > 1 ? 's' : ''}.`,
    tone: 'good',
    money: -d.cost,
    apply: (g) =>
      void ensure(g)
        .islands.find((x) => x.id === islandId)!
        .builds.push({ kind, yearsLeft: d.years, cost: d.cost }),
  }
}

export function sellIsland(s: GameState, islandId: string): Outcome | null {
  const i = estatesOf(s).islands.find((x) => x.id === islandId)
  if (!i) return null
  const price = Math.round(islandValue(i) * 0.95)
  const spent = i.boughtFor + i.builds.reduce((sum, b) => sum + b.cost, 0)
  return {
    text: `You sold ${i.name} for ${fmtMoney(price)}.`,
    tone: price >= spent ? 'good' : 'neutral',
    money: price,
    capitalGain: price - spent,
    stats: { happiness: -4 },
    apply: (g) => void (ensure(g).islands = ensure(g).islands.filter((x) => x.id !== islandId)),
  }
}

/** Visit your island: a holiday with whoever you bring. */
export function visitIsland(s: GameState, islandId: string): Outcome | null {
  const i = estatesOf(s).islands.find((x) => x.id === islandId)
  if (!i) return null
  const villa = opened(i, 'villa')
  return {
    text: villa ? `You spent a month at your villa on ${i.name}. Perfect.` : `You camped on the beach of ${i.name}. Beautiful, if rustic. A villa would help.`,
    tone: 'good',
    stats: { happiness: villa ? 12 : 6, health: villa ? 3 : 1 },
    closeness: { spouse: 6, partner: 6, child: 5 },
  }
}

// ---------- Yearly ----------

/** Construction, income and storms. Returns the year's revenue and running costs. */
export function estatesTick(s: GameState, rng: Rng): { income: number; expenses: number } {
  const e = ensure(s)
  let income = 0
  let expenses = 0
  for (const i of e.islands) {
    // Island land follows the property market, with a bit of its own luck.
    i.land = Math.round(i.land * (1 + s.market.change * 1.3 + (rng.next() - 0.5) * 0.06))
    for (const b of i.builds) {
      if (b.yearsLeft) {
        b.yearsLeft -= 1
        if (!b.yearsLeft) addLog(s, `The ${BUILDS[b.kind].name.toLowerCase()} on ${i.name} is finished.`, 'good')
        continue
      }
      const d = BUILDS[b.kind]
      income += Math.round(d.revenue * (1 + s.stocks.change * 0.8) * rng.float(0.85, 1.15))
      expenses += d.upkeep
    }
    expenses += Math.round(i.land * 0.004)
    const happy = i.builds.filter((b) => !b.yearsLeft).reduce((sum, b) => sum + BUILDS[b.kind].happiness, 0)
    s.stats.happiness = clamp(s.stats.happiness + Math.min(6, happy))
    if (opened(i, 'eco_reserve')) s.renown.image = clamp(s.renown.image + 1)
    if (rng.chance(REGIONS[i.region].storms) && i.builds.length) {
      const repair = Math.round(i.builds.reduce((sum, b) => sum + b.cost, 0) * rng.float(0.03, 0.12))
      expenses += repair
      addLog(s, `A hurricane tore through ${i.name}. Repairs cost ${fmtMoney(repair)}.`, 'bad')
    }
  }
  const golf = golfTick(s, rng)
  income += golf.income
  expenses += golf.expenses
  if (s.character.age >= 21) refreshIslands(s, worldRng(s, WORLD.islands))
  return { income, expenses }
}

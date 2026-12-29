import { capitalSpend } from './accounting'
import { cashFor } from './divisions'
import { CLOUD_CAPEX, cloudFleet } from './datacenter'
import { ADDONS, BUILD_PER_MW, POWER, ensureFleet, type PowerKind, type SiteAddon } from './gpu'
import type { Rng } from './rng'
import type { Business, GameState, Outcome } from './types'
import { addLog, fmtMoney, newId } from './util'

// Cloud campuses the way the big builders do it (Microsoft, Meta, QTS, Crusoe at Abilene):
// 1. Pick a market and buy land. Land is cheap next to the cost of the halls, so builders buy far more
//    than they need today ("land banking") and keep the rest for later phases.
// 2. File for power. The utility studies the request and puts you in its interconnection queue, which
//    can take years in crowded markets (Northern Virginia, Dublin, Singapore). Gas turbines on site are
//    faster but pricier; a nuclear deal needs a big campus. Power rights stay with the land.
// 3. Build halls on the land, each one either regular cloud (CPU servers, storage, databases) or GPU
//    halls for AI. A hall can be finished before its power is: it just sits dark until the queue clears.
// Spare land with power rights is worth a lot more than bare land: you can sell it to another builder.

export type MarketId =
  | 'n_virginia'
  | 'dallas'
  | 'abilene'
  | 'quincy'
  | 'phoenix'
  | 'ohio'
  | 'iowa'
  | 'atlanta'
  | 'reno'
  | 'pennsylvania'
  | 'silicon_valley'
  | 'dublin'
  | 'frankfurt'
  | 'nordics'
  | 'singapore'
  | 'johor'
  | 'abu_dhabi'

export interface Market {
  name: string
  short: string
  region: 'US' | 'Europe' | 'Asia' | 'Middle East'
  /** Land, dollars an acre. */
  land: number
  /** Grid electricity, dollars a kWh. */
  kwh: number
  /** Years in the utility's queue for a grid hookup. */
  queue: number
  /** Most power the utility will grant one campus, MW. */
  maxMw: number
  /** Construction cost against the US average. */
  build: number
  /** Power usage effectiveness: how much extra power cooling takes (hot and humid is worse). */
  pue: number
  /** What customers pay extra (or less) to be here: close to people and networks rents for more. */
  demand: number
  /** Tax breaks on what you build (sales tax on servers, property tax abatements). */
  tax: number
  gas: boolean
  nuclear: boolean
  note: string
}

export const MARKETS: Record<MarketId, Market> = {
  n_virginia: { name: 'Northern Virginia (Ashburn, Loudoun County)', short: 'Ashburn', region: 'US', land: 2_500_000, kwh: 0.085, queue: 5, maxMw: 300, build: 1.1, pue: 1.3, demand: 0.08, tax: 0.05, gas: false, nuclear: false, note: "The world's biggest data center market: most of the internet's traffic passes through. Dominion Energy's queue is years long and land is pricey." },
  dallas: { name: 'Dallas-Fort Worth, Texas', short: 'Dallas', region: 'US', land: 350_000, kwh: 0.065, queue: 3, maxMw: 500, build: 0.95, pue: 1.35, demand: 0.03, tax: 0.06, gas: true, nuclear: true, note: 'Big, central and business-friendly. ERCOT power, Texas sales-tax breaks, Comanche Peak nuclear nearby.' },
  abilene: { name: 'West Texas (Abilene)', short: 'Abilene', region: 'US', land: 30_000, kwh: 0.045, queue: 2, maxMw: 1_500, build: 0.95, pue: 1.3, demand: -0.05, tax: 0.08, gas: true, nuclear: false, note: 'Cheap land, wind power and room for gigawatt campuses (Stargate is here). Far from customers, so hourly rentals fetch a little less.' },
  quincy: { name: 'Central Washington (Quincy)', short: 'Quincy', region: 'US', land: 60_000, kwh: 0.035, queue: 4, maxMw: 300, build: 1, pue: 1.15, demand: -0.03, tax: 0.07, gas: false, nuclear: false, note: 'Columbia River hydropower: the cheapest clean power in the country, and a cool, dry climate. Microsoft and Yahoo built here first.' },
  phoenix: { name: 'Phoenix (Goodyear, Mesa)', short: 'Phoenix', region: 'US', land: 400_000, kwh: 0.075, queue: 3, maxMw: 400, build: 1, pue: 1.45, demand: 0.02, tax: 0.05, gas: true, nuclear: false, note: 'Growing fast, few natural disasters, but desert heat makes cooling expensive and water is tight.' },
  ohio: { name: 'Central Ohio (New Albany)', short: 'New Albany', region: 'US', land: 150_000, kwh: 0.07, queue: 3, maxMw: 400, build: 0.95, pue: 1.25, demand: 0.02, tax: 0.06, gas: true, nuclear: true, note: 'Google, AWS, Meta and Microsoft all built here. AEP now asks big users to pay for most of the power they reserve.' },
  iowa: { name: 'Iowa (Council Bluffs, Des Moines)', short: 'Council Bluffs', region: 'US', land: 25_000, kwh: 0.06, queue: 2, maxMw: 600, build: 0.92, pue: 1.2, demand: -0.03, tax: 0.08, gas: true, nuclear: false, note: 'Cheap land, lots of wind power and generous tax breaks. Google and Meta run huge campuses here.' },
  atlanta: { name: 'Atlanta, Georgia', short: 'Atlanta', region: 'US', land: 300_000, kwh: 0.07, queue: 3, maxMw: 500, build: 0.95, pue: 1.35, demand: 0.03, tax: 0.06, gas: true, nuclear: true, note: "The Southeast's hub, with Georgia Power's new Vogtle nuclear units. Humid summers cost a bit in cooling." },
  reno: { name: 'Reno, Nevada (Tahoe-Reno Industrial Center)', short: 'Reno', region: 'US', land: 120_000, kwh: 0.075, queue: 2, maxMw: 400, build: 1, pue: 1.2, demand: 0, tax: 0.07, gas: true, nuclear: false, note: "Close to the Bay Area, dry and cool at night. Switch's huge campus and Tesla's Gigafactory are here." },
  pennsylvania: { name: 'Pennsylvania (Susquehanna, Three Mile Island)', short: 'Susquehanna', region: 'US', land: 80_000, kwh: 0.065, queue: 3, maxMw: 1_000, build: 1, pue: 1.25, demand: 0.02, tax: 0.05, gas: true, nuclear: true, note: 'Next to nuclear plants: AWS bought a campus beside Susquehanna, and Microsoft is restarting Three Mile Island.' },
  silicon_valley: { name: 'Silicon Valley (Santa Clara)', short: 'Santa Clara', region: 'US', land: 8_000_000, kwh: 0.16, queue: 6, maxMw: 60, build: 1.3, pue: 1.25, demand: 0.12, tax: 0, gas: false, nuclear: false, note: 'Right next to the AI labs and startups, who pay up for it. Land is very expensive and PG&E power is slow to get and pricey.' },
  dublin: { name: 'Dublin, Ireland', short: 'Dublin', region: 'Europe', land: 1_500_000, kwh: 0.18, queue: 8, maxMw: 60, build: 1.2, pue: 1.15, demand: 0.06, tax: 0.03, gas: false, nuclear: false, note: "Europe's cloud capital for US tech, but the grid operator has all but stopped new hookups around Dublin until about 2028." },
  frankfurt: { name: 'Frankfurt, Germany', short: 'Frankfurt', region: 'Europe', land: 1_500_000, kwh: 0.2, queue: 5, maxMw: 150, build: 1.2, pue: 1.2, demand: 0.08, tax: 0, gas: false, nuclear: false, note: "Home of DE-CIX, one of the world's biggest internet exchanges, and Europe's banks. Power is expensive." },
  nordics: { name: 'The Nordics (Luleå, Sweden and Norway)', short: 'Luleå', region: 'Europe', land: 20_000, kwh: 0.04, queue: 2, maxMw: 500, build: 1.1, pue: 1.1, demand: -0.02, tax: 0.03, gas: false, nuclear: false, note: "Cheap hydro and wind power and free cooling from the cold air. Meta's Luleå campus runs on it. Far from most customers." },
  singapore: { name: 'Singapore', short: 'Singapore', region: 'Asia', land: 15_000_000, kwh: 0.2, queue: 6, maxMw: 40, build: 1.3, pue: 1.4, demand: 0.15, tax: 0.02, gas: false, nuclear: false, note: "Asia's network hub. After a moratorium the government now hands out only a little new power, to efficient builds." },
  johor: { name: 'Johor, Malaysia', short: 'Johor', region: 'Asia', land: 200_000, kwh: 0.09, queue: 2, maxMw: 500, build: 0.8, pue: 1.45, demand: 0.05, tax: 0.05, gas: true, nuclear: false, note: "Just across the causeway from Singapore, where Singapore's overflow went. Cheap to build, hot and humid." },
  abu_dhabi: { name: 'Abu Dhabi, UAE', short: 'Abu Dhabi', region: 'Middle East', land: 100_000, kwh: 0.05, queue: 2, maxMw: 1_000, build: 1, pue: 1.5, demand: 0, tax: 0.1, gas: true, nuclear: true, note: "Cheap gas, the Barakah nuclear plant and a government that wants AI campuses (Stargate UAE). Desert heat means heavy cooling." },
}
export const MARKET_IDS = Object.keys(MARKETS) as MarketId[]

/** How densely halls can go on land: about a megawatt and a quarter an acre, roads and substations included. */
export const MW_PER_ACRE = 1.25
/** A megawatt of regular cloud servers can sell about this much computing a year. */
export const CLOUD_PER_MW = 12_000_000
/** Halls take about two years to build. */
const HALL_YEARS = 2
/** Price multiples on each kind of power against the local grid. */
const KIND_KWH: Record<PowerKind, number> = { grid: 1, gas: 1.45, nuclear: 1.3 }
/** Grid interconnection studies and deposits per MW (kept as part of the power rights). */
const GRID_FEE = 120_000
/** Reserving nuclear output under a long contract, per MW. */
const NUCLEAR_FEE = 50_000
/** Land prices rise about this much a year. */
const LAND_GROWTH = 0.04

export interface CampusPower {
  mw: number
  kind: PowerKind
  /** Your age when it's live. */
  ready: number
  /** Fees paid for the rights (gas turbines are equipment instead). */
  paid: number
}
export interface CampusHall {
  id: string
  kind: 'cloud' | 'gpu'
  mw: number
  /** Your age when the building is done (it also needs its power). */
  ready: number
  cost: number
  /** Regular cloud: the computing a year it adds once live. */
  capacity?: number
  /** Its capacity was added to the cloud's. */
  counted?: boolean
}
export interface Campus {
  id: string
  name: string
  market: MarketId
  acres: number
  /** What the land cost, at book. */
  landCost: number
  /** Your age when the first land was bought. */
  since: number
  power: CampusPower[]
  halls: CampusHall[]
  addons?: { kind: SiteAddon; ready: number }[]
  /** The GPU site this campus's GPU halls run as. */
  siteId?: string
}

export const campusesOf = (b: Business) => b.campuses ?? []
export const hallMw = (c: Campus) => c.halls.reduce((a, h) => a + h.mw, 0)
export const powerFiled = (c: Campus) => c.power.reduce((a, p) => a + p.mw, 0)
export const powerLive = (c: Campus, age: number) => c.power.filter((p) => p.ready <= age).reduce((a, p) => a + p.mw, 0)
export const acresUsed = (c: Campus) => Math.ceil(hallMw(c) / MW_PER_ACRE)
export const spareAcres = (c: Campus) => Math.max(0, c.acres - acresUsed(c))
/** Power filed for that no hall uses yet. */
export const sparePower = (c: Campus) => Math.max(0, powerFiled(c) - hallMw(c))
/** Room for more halls: limited by both land and filed power. */
export const hallRoom = (c: Campus) => Math.min(sparePower(c), Math.floor(spareAcres(c) * MW_PER_ACRE))

/** When each hall goes live: built, and the campus has power for it (halls take power in the order they were started). */
export function hallLiveAt(c: Campus): Map<string, number> {
  const steps = [...c.power].sort((x, y) => x.ready - y.ready)
  const out = new Map<string, number>()
  let need = 0
  for (const h of c.halls) {
    need += h.mw
    let acc = 0
    let at = Infinity
    for (const p of steps) {
      acc += p.mw
      if (acc >= need - 1e-6) {
        at = p.ready
        break
      }
    }
    out.set(h.id, Math.max(h.ready, at))
  }
  return out
}
export type HallState = { state: 'building' | 'waiting' | 'live'; at: number }
export function hallState(c: Campus, h: CampusHall, age: number): HallState {
  const at = hallLiveAt(c).get(h.id) ?? Infinity
  if (at <= age) return { state: 'live', at }
  if (h.ready > age) return { state: 'building', at }
  return { state: 'waiting', at }
}

const hasAddon = (c: Campus, k: SiteAddon, age: number) => !!c.addons?.some((a) => a.kind === k && a.ready <= age)
/** Electricity before upgrades: the market's grid price, the mix of power deals, and cooling overhead. */
export function campusBaseKwh(c: Campus, age: number): number {
  const m = MARKETS[c.market]
  const live = c.power.filter((p) => p.ready <= age)
  const use = live.length ? live : c.power
  const mw = use.reduce((a, p) => a + p.mw, 0)
  const mix = mw ? use.reduce((a, p) => a + KIND_KWH[p.kind] * p.mw, 0) / mw : 1
  return Math.round(m.kwh * mix * (m.pue / 1.3) * 10_000) / 10_000
}
/** Electricity after upgrades. */
export const campusKwh = (c: Campus, age: number) =>
  campusBaseKwh(c, age) * (1 - (hasAddon(c, 'substation', age) ? 0.08 : 0) - (hasAddon(c, 'battery', age) ? 0.05 : 0) - (hasAddon(c, 'solar', age) ? 0.15 : 0))

/** What land costs to buy: big parcels a little cheaper an acre; next to land you already hold, the neighbors charge more. */
export const landQuote = (m: MarketId, acres: number, adjacent = false) =>
  Math.round(MARKETS[m].land * acres * (acres >= 500 ? 0.85 : acres >= 200 ? 0.92 : 1) * (adjacent ? 1.15 : 1))
/** What the campus's land is worth today. */
export const landValue = (c: Campus, age: number) => Math.round(c.landCost * (1 + LAND_GROWTH) ** Math.max(0, age - c.since))
/** Campus land and power rights on the books, at cost. */
export const landOf = (b: Business) => campusesOf(b).reduce((a, c) => a + c.landCost + c.power.reduce((x, p) => x + p.paid, 0), 0)

export const powerFee = (kind: PowerKind, mw: number) => Math.round(mw * (kind === 'grid' ? GRID_FEE : kind === 'nuclear' ? NUCLEAR_FEE : POWER.gas.capex))
export const powerReadyIn = (m: MarketId, kind: PowerKind) => (kind === 'grid' ? MARKETS[m].queue : kind === 'gas' ? 1 : 3)
export function hallQuote(m: MarketId, kind: 'cloud' | 'gpu', mw: number) {
  const mk = MARKETS[m]
  const per = kind === 'gpu' ? BUILD_PER_MW : CLOUD_PER_MW * CLOUD_CAPEX
  return {
    cost: Math.round(mw * per * mk.build * (1 - mk.tax)),
    capacity: kind === 'cloud' ? Math.round(mw * CLOUD_PER_MW * (1 + mk.demand)) : 0,
  }
}
export const addonQuote = (c: Campus, k: SiteAddon) => Math.round(ADDONS[k].perMw * Math.max(hallMw(c), powerFiled(c), 10))

/** What spare land sells for. Selling the whole campus with nothing built on it takes its power rights along, which is where the money is. */
export function saleQuote(c: Campus, acres: number, age: number) {
  const basis = Math.round((c.landCost * acres) / Math.max(1, c.acres))
  const land = Math.round((landValue(c, age) * acres) / Math.max(1, c.acres))
  const all = acres >= c.acres && !c.halls.length
  // Powered land: buyers pay for a place in line. Live power fetches the most.
  const rights = all ? c.power.reduce((a, p) => a + p.mw * (p.ready <= age ? 900_000 : 400_000), 0) : 0
  const rightsBasis = all ? c.power.reduce((a, p) => a + p.paid, 0) : 0
  return { price: land + rights, basis: basis + rightsBasis, rights }
}

// ---------- Keeping the GPU fleet and cloud capacity in step ----------

/** Turns older GPU campuses into campuses: the same power, halls and upgrades, on land that came with them. */
function migrate(s: GameState, b: Business) {
  const f = b.gpu
  if (!f) return
  for (const x of f.sites) {
    if (x.kind !== 'build' || x.campus) continue
    const market: MarketId = x.power === 'nuclear' ? 'pennsylvania' : x.power === 'gas' ? 'abilene' : 'dallas'
    const total = x.mw + (x.phases ?? []).reduce((a, p) => a + p.mw, 0)
    const c: Campus = {
      id: newId(s, 'camp'),
      name: x.name,
      market,
      acres: Math.ceil(total / MW_PER_ACRE),
      landCost: 0,
      since: s.character.age,
      power: [{ mw: x.mw, kind: x.power, ready: x.ready, paid: 0 }, ...(x.phases ?? []).map((p) => ({ mw: p.mw, kind: x.power, ready: p.ready, paid: 0 }))],
      halls: [{ id: newId(s, 'hall'), kind: 'gpu', mw: x.mw, ready: x.ready, cost: 0 }, ...(x.phases ?? []).map((p) => ({ id: newId(s, 'hall'), kind: 'gpu' as const, mw: p.mw, ready: p.ready, cost: 0 }))],
      addons: x.addons,
      siteId: x.id,
    }
    x.campus = c.id
    ;(b.campuses ??= []).push(c)
  }
}

/**
 * Brings the GPU fleet and the regular cloud in line with the campuses: GPU halls run as a site whose phases
 * go live when built and powered; regular halls add to the cloud's capacity once live.
 */
export function syncCampuses(s: GameState, b: Business) {
  if (b.type !== 'cloud') return
  migrate(s, b)
  const age = s.character.age
  for (const c of campusesOf(b)) {
    const live = hallLiveAt(c)
    const gpuHalls = c.halls.filter((h) => h.kind === 'gpu')
    if (gpuHalls.length) {
      const f = ensureFleet(b)
      let site = f.sites.find((x) => x.id === c.siteId) ?? f.sites.find((x) => x.campus === c.id)
      if (!site) {
        site = { id: newId(s, 'site'), kind: 'build', name: c.name, mw: 0, power: 'grid', ready: age, campus: c.id }
        f.sites.push(site)
      }
      c.siteId = site.id
      const kinds = [...c.power].sort((x, y) => y.mw - x.mw)
      site.kind = 'build'
      site.campus = c.id
      site.name = c.name
      site.mw = 0
      site.ready = Math.min(...gpuHalls.map((h) => live.get(h.id) ?? 999), 999)
      site.power = kinds[0]?.kind ?? 'grid'
      site.phases = gpuHalls.map((h) => ({ mw: h.mw, ready: Math.min(999, live.get(h.id) ?? 999) }))
      site.kwh = campusBaseKwh(c, age)
      site.lift = 1 + MARKETS[c.market].demand
      site.addons = c.addons
    }
    for (const h of c.halls) {
      if (h.kind !== 'cloud' || h.counted || (live.get(h.id) ?? Infinity) > age) continue
      const d = cloudFleet(s, b)
      d.capacity += h.capacity ?? 0
      h.counted = true
      addLog(s, `${b.name}'s new ${h.mw} MW hall at ${c.name} went live: +${fmtMoney(h.capacity ?? 0)} a year of cloud capacity.`, 'good')
    }
  }
}

/** Electricity for regular cloud halls against an average site (already in the cloud's costs): cheap power saves, dear power costs. */
export function campusPowerDelta(s: GameState, b: Business): number {
  const age = s.character.age
  let out = 0
  for (const c of campusesOf(b)) {
    const live = hallLiveAt(c)
    const mw = c.halls.filter((h) => h.kind === 'cloud' && (live.get(h.id) ?? Infinity) <= age).reduce((a, h) => a + h.mw, 0)
    // Servers run at about 60% of their rated power on average.
    out += mw * 1000 * 8760 * 0.6 * (campusKwh(c, age) - 0.075)
  }
  return Math.round(out)
}

/** For a cloud set to build on its own: a regular hall on the campus with the most room, when the servers run past 85% full. */
export function campusAuto(s: GameState, b: Business): boolean {
  const d = b.dc
  if (!d?.auto || !campusesOf(b).length) return false
  const age = s.character.age
  const full = (d.last?.served ?? 0) / Math.max(1, d.capacity)
  const building = campusesOf(b).some((c) => c.halls.some((h) => h.kind === 'cloud' && !h.counted))
  if (full <= 0.85 || building) return true
  const c = [...campusesOf(b)].sort((x, y) => hallRoom(y) - hallRoom(x))[0]
  const want = Math.ceil((d.capacity * 0.5) / CLOUD_PER_MW)
  let mw = Math.min(hallRoom(c), want)
  while (mw > 0 && b.cash < hallQuote(c.market, 'cloud', mw).cost * 1.2) mw = Math.floor(mw / 2)
  if (mw <= 0) {
    addLog(s, `${b.name}'s servers are ${Math.round(full * 100)}% full and none of its campuses has spare land and power (or the cash) to build on. Buy land and file for power.`, 'bad')
    return true
  }
  const q = hallQuote(c.market, 'cloud', mw)
  capitalSpend(b, q.cost)
  d.book += q.cost
  c.halls.push({ id: newId(s, 'hall'), kind: 'cloud', mw, ready: age + HALL_YEARS, cost: q.cost, capacity: q.capacity })
  addLog(s, `${b.name}'s servers are ${Math.round(full * 100)}% full, so it started a ${mw} MW regular cloud hall at ${c.name} for ${fmtMoney(q.cost)}.`, 'neutral')
  return true
}

// ---------- Actions ----------

export type CampusAction =
  | { type: 'camp_land'; id: string; market: MarketId; acres: number; name?: string; campus?: string }
  | { type: 'camp_power'; id: string; campus: string; kind: PowerKind; mw: number }
  | { type: 'camp_hall'; id: string; campus: string; kind: 'cloud' | 'gpu'; mw: number }
  | { type: 'camp_addon'; id: string; campus: string; addon: SiteAddon }
  | { type: 'camp_name'; id: string; campus: string; name: string }
  | { type: 'camp_sell'; id: string; campus: string; acres: number }
export const CAMPUS_TYPES = ['camp_land', 'camp_power', 'camp_hall', 'camp_addon', 'camp_name', 'camp_sell']

const cloudCo = (s: GameState, id: string) => s.businesses.find((b) => b.id === id && b.type === 'cloud')
const campusIn = (b: Business | undefined, id: string) => b?.campuses?.find((c) => c.id === id)

export function landProblem(s: GameState, b: Business | undefined, market: MarketId, acres: number, campus?: Campus): string | null {
  if (!b) return 'Only cloud companies build campuses'
  if (!MARKETS[market]) return 'Pick a market'
  if (!(acres >= 10)) return 'Buy at least 10 acres'
  if (acres > 5_000) return 'Parcels top out around 5,000 acres'
  const cost = landQuote(market, acres, !!campus)
  if (cashFor(s, b) < cost) return `It costs ${fmtMoney(cost)}`
  return null
}
export function powerProblem(s: GameState, b: Business | undefined, c: Campus | undefined, kind: PowerKind, mw: number): string | null {
  if (!b || !c) return 'Pick a campus'
  const m = MARKETS[c.market]
  if (!(mw > 0)) return 'Pick how many MW'
  if (kind === 'gas' && !m.gas) return `${m.short} won't permit gas turbines for data centers`
  if (kind === 'nuclear' && !m.nuclear) return `No nuclear plant to deal with near ${m.short}`
  if (kind === 'nuclear' && mw < POWER.nuclear.min) return `A nuclear deal needs ${POWER.nuclear.min} MW or more`
  if (powerFiled(c) + mw > m.maxMw) return `The utility will grant one campus in ${m.short} at most ${m.maxMw.toLocaleString('en-US')} MW (${Math.max(0, m.maxMw - powerFiled(c))} MW left)`
  if (powerFiled(c) + mw > c.acres * MW_PER_ACRE) return `Not enough land: ${c.acres.toLocaleString('en-US')} acres hold about ${Math.floor(c.acres * MW_PER_ACRE)} MW (buy more land first)`
  const fee = powerFee(kind, mw)
  if (cashFor(s, b) < fee) return `It costs ${fmtMoney(fee)}`
  return null
}
export function hallProblem(s: GameState, b: Business | undefined, c: Campus | undefined, kind: 'cloud' | 'gpu', mw: number): string | null {
  if (!b || !c) return 'Pick a campus'
  if (!(mw > 0)) return 'Pick how many MW'
  if (mw > Math.floor(spareAcres(c) * MW_PER_ACRE)) return `Only room for ${Math.floor(spareAcres(c) * MW_PER_ACRE)} MW more on this land`
  if (mw > sparePower(c)) return `Only ${sparePower(c)} MW of power filed and not spoken for (file for more power)`
  const q = hallQuote(c.market, kind, mw)
  if (cashFor(s, b) < q.cost) return `It costs ${fmtMoney(q.cost)}`
  return null
}

export function campusAction(s: GameState, _rng: Rng, a: CampusAction): Outcome | null {
  const b = cloudCo(s, a.id)
  if (!b) return null
  const age = s.character.age
  switch (a.type) {
    case 'camp_land': {
      const c = a.campus ? campusIn(b, a.campus) : undefined
      if (a.campus && !c) return null
      const market = c ? c.market : a.market
      const acres = Math.round(a.acres)
      if (landProblem(s, b, market, acres, c)) return null
      const cost = landQuote(market, acres, !!c)
      const m = MARKETS[market]
      const name = (a.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) || `${b.name} ${m.short} Campus`
      return {
        text: c
          ? `${b.name} bought ${acres.toLocaleString('en-US')} more acres next to ${c.name} for ${fmtMoney(cost)}.`
          : `${b.name} bought ${acres.toLocaleString('en-US')} acres in ${m.name} for ${fmtMoney(cost)}: ${name}. Room for about ${Math.floor(acres * MW_PER_ACRE).toLocaleString('en-US')} MW of halls. Next, file for power.`,
        tone: 'good',
        apply: (g) => {
          const x = cloudCo(g, a.id)!
          capitalSpend(x, cost)
          if (c) {
            const y = campusIn(x, c.id)!
            y.acres += acres
            y.landCost += cost
          } else (x.campuses ??= []).push({ id: newId(g, 'camp'), name, market, acres, landCost: cost, since: g.character.age, power: [], halls: [] })
        },
      }
    }
    case 'camp_power': {
      const c = campusIn(b, a.campus)
      if (!c || powerProblem(s, b, c, a.kind, a.mw)) return null
      const fee = powerFee(a.kind, a.mw)
      const ready = age + powerReadyIn(c.market, a.kind)
      const m = MARKETS[c.market]
      return {
        text:
          a.kind === 'grid'
            ? `${b.name} filed with the utility for ${a.mw} MW at ${c.name} and paid ${fmtMoney(fee)} in studies and deposits. ${m.short}'s queue is about ${m.queue} years: live at ${ready}.`
            : a.kind === 'gas'
              ? `${b.name} ordered ${a.mw} MW of gas turbines for ${c.name}: ${fmtMoney(fee)}, running at ${ready}. Power costs more than the grid.`
              : `${b.name} signed a 20-year nuclear power deal for ${a.mw} MW at ${c.name}: ${fmtMoney(fee)} to reserve it, live at ${ready}.`,
        tone: 'good',
        apply: (g) => {
          const x = cloudCo(g, a.id)!
          // Turbines are equipment; grid and nuclear rights stay with the land, at cost.
          capitalSpend(x, fee)
          campusIn(x, c.id)!.power.push({ mw: a.mw, kind: a.kind, ready, paid: a.kind === 'gas' ? 0 : fee })
          syncCampuses(g, x)
        },
      }
    }
    case 'camp_hall': {
      const c = campusIn(b, a.campus)
      if (!c || hallProblem(s, b, c, a.kind, a.mw)) return null
      const q = hallQuote(c.market, a.kind, a.mw)
      const ready = age + HALL_YEARS
      // When will it have power? Work it out with the hall added.
      const probe: Campus = { ...c, halls: [...c.halls, { id: '_new', kind: a.kind, mw: a.mw, ready, cost: q.cost }] }
      const live = hallLiveAt(probe).get('_new') ?? Infinity
      return {
        text:
          `${b.name} started a ${a.mw} MW ${a.kind === 'gpu' ? 'GPU hall' : 'regular cloud hall'} at ${c.name} for ${fmtMoney(q.cost)}. ` +
          (a.kind === 'cloud' ? `It adds about ${fmtMoney(q.capacity)} a year of capacity. ` : `It runs about ${Math.round(a.mw * 500).toLocaleString('en-US')}+ GPUs once you buy them. `) +
          (live > ready ? `The building is done at ${ready} but sits dark until its power arrives${Number.isFinite(live) ? ` at ${live}` : ''}.` : `Live at ${ready}.`),
        tone: 'good',
        apply: (g) => {
          const x = cloudCo(g, a.id)!
          capitalSpend(x, q.cost)
          if (a.kind === 'cloud') cloudFleet(g, x).book += q.cost
          campusIn(x, c.id)!.halls.push({ id: newId(g, 'hall'), kind: a.kind, mw: a.mw, ready, cost: q.cost, ...(a.kind === 'cloud' ? { capacity: q.capacity } : {}) })
          syncCampuses(g, x)
        },
      }
    }
    case 'camp_addon': {
      const c = campusIn(b, a.campus)
      if (!c || !ADDONS[a.addon] || c.addons?.some((x) => x.kind === a.addon)) return null
      if (a.addon === 'solar' && c.power.some((p) => p.kind === 'nuclear')) return null
      const cost = addonQuote(c, a.addon)
      if (cashFor(s, b) < cost) return null
      return {
        text: `${b.name} is adding ${ADDONS[a.addon].name.toLowerCase()} to ${c.name} for ${fmtMoney(cost)}, ready next year. ${ADDONS[a.addon].blurb}`,
        tone: 'good',
        apply: (g) => {
          const x = cloudCo(g, a.id)!
          capitalSpend(x, cost)
          ;(campusIn(x, c.id)!.addons ??= []).push({ kind: a.addon, ready: g.character.age + 1 })
          syncCampuses(g, x)
        },
      }
    }
    case 'camp_name': {
      const c = campusIn(b, a.campus)
      const name = a.name.replace(/\s+/g, ' ').trim().slice(0, 60)
      if (!c || name.length < 2) return null
      return {
        text: `${c.name} is now ${name}.`,
        tone: 'neutral',
        apply: (g) => {
          const x = cloudCo(g, a.id)!
          campusIn(x, c.id)!.name = name
          syncCampuses(g, x)
        },
      }
    }
    case 'camp_sell': {
      const c = campusIn(b, a.campus)
      const acres = Math.round(a.acres)
      if (!c || !(acres > 0) || acres > spareAcres(c)) return null
      const q = saleQuote(c, acres, age)
      const all = acres >= c.acres && !c.halls.length
      return {
        text: all
          ? `${b.name} sold ${c.name}, ${acres.toLocaleString('en-US')} acres${powerFiled(c) ? ` with ${powerFiled(c)} MW of power rights` : ''}, to another builder for ${fmtMoney(q.price)}.`
          : `${b.name} sold ${acres.toLocaleString('en-US')} spare acres at ${c.name} for ${fmtMoney(q.price)}.`,
        tone: q.price >= q.basis ? 'good' : 'neutral',
        apply: (g) => {
          const x = cloudCo(g, a.id)!
          const y = campusIn(x, c.id)!
          x.cash += q.price
          x.period.capex -= q.price
          x.equipment = Math.max(0, x.equipment - q.basis)
          // The difference from what was paid is a gain (or loss) on the sale.
          x.period.fleetGain = (x.period.fleetGain ?? 0) + q.price - q.basis
          if (all) x.campuses = campusesOf(x).filter((z) => z.id !== y.id)
          else {
            y.landCost -= Math.round((y.landCost * acres) / y.acres)
            y.acres -= acres
          }
        },
      }
    }
  }
}

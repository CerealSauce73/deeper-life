import { bookJob } from './perks'
// Company sites beyond the head office, and what each industry actually needs.
//
// Real companies spread out in different ways: a chain's stores are its locations, run from a few regional
// offices and supplied from distribution centers; a tech company or a bank opens offices in the cities where the
// talent or the clients are; a drugmaker runs research labs. Everything here is a count per zone or city, so a
// chain of 40,000 stores still has a handful of rows, and the company can manage its own sites.

import { BUSINESSES, reserve } from './business'
import { capitalSpend } from './accounting'
import { REGIONS, deskHeavy, hasRegions, headquarters, hqNeed } from './hq'
import { officeRent, suiteSqft } from './offices'
import { CITIES, residenceOf } from './places'
import { coOffices, coUpkeep } from './cobuild'
import { askingRent, myShare } from './realestate'
import { anchorFloors } from './skyscraper'
import { companySuites, officeSuitesFor, setSuites, suitesFor } from './tenancy'
import type { Business, BusinessType, GameState, Outcome, Property } from './types'
import { addLog, fmtMoney } from './util'

export type SiteKind = 'regional' | 'dc' | 'office' | 'lab'

export interface Sites {
  /** Regional offices by zone. */
  regional: Record<string, number>
  /** Distribution centers by zone. */
  dc: Record<string, number>
  /** Offices by city. */
  office: Record<string, number>
  /** Research labs by city. */
  lab: Record<string, number>
  /** The company opens what it needs on its own. */
  auto: boolean
}

// ---------- Zones ----------

const US_ZONES: Record<string, string[]> = {
  'us-ne': ['CT', 'ME', 'MA', 'NH', 'RI', 'VT', 'NJ', 'NY', 'PA'],
  'us-mw': ['IL', 'IN', 'MI', 'OH', 'WI', 'IA', 'KS', 'MN', 'MO', 'NE', 'ND', 'SD'],
  'us-s': ['DE', 'FL', 'GA', 'MD', 'NC', 'SC', 'VA', 'DC', 'WV', 'AL', 'KY', 'MS', 'TN', 'AR', 'LA', 'OK', 'TX'],
  'us-w': ['AZ', 'CO', 'ID', 'MT', 'NV', 'NM', 'UT', 'WY', 'AK', 'CA', 'HI', 'OR', 'WA'],
}
const ZONE_NAMES: Record<string, string> = { 'us-ne': 'US Northeast', 'us-mw': 'US Midwest', 'us-s': 'US South', 'us-w': 'US West' }
const STATE_ZONE: Record<string, string> = Object.fromEntries(Object.entries(US_ZONES).flatMap(([z, states]) => states.map((st) => [st, z])))

/** The zone a region (a US state or a country) belongs to: four for the US, one per country elsewhere. */
export const zoneOf = (regionKey: string) => STATE_ZONE[regionKey] ?? regionKey
export const zoneName = (zone: string) => ZONE_NAMES[zone] ?? REGIONS[zone]?.name ?? zone
const isForeign = (zone: string) => !zone.startsWith('us-')

/** Locations in each zone. */
export function storesByZone(b: Business): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [key, n] of Object.entries(b.regions ?? {})) if (n > 0) out[zoneOf(key)] = (out[zoneOf(key)] ?? 0) + n
  return out
}

// ---------- What each industry gets ----------

const GOODS: BusinessType[] = ['coffee_shop', 'restaurant', 'retail_store', 'franchise', 'bar', 'factory']
const OFFICE_TYPES: BusinessType[] = [
  'tech_startup',
  'pharma',
  'film_studio',
  'record_label',
  'hedge_fund',
  'private_equity',
  'bank',
  'airline',
  'game_studio',
  'insurance',
  'oil_gas',
  'automaker',
  'telecom',
  'defense',
  'cloud',
]
const LAB_TYPES: BusinessType[] = ['pharma', 'tech_startup', 'automaker', 'defense']

/** Which kinds of site make sense for this company. */
export function siteKinds(b: Business): SiteKind[] {
  const out: SiteKind[] = []
  if (hasRegions(b) && b.type !== 'law_firm') out.push('regional')
  if (hasRegions(b) && GOODS.includes(b.type)) out.push('dc')
  if (OFFICE_TYPES.includes(b.type)) out.push('office')
  if (LAB_TYPES.includes(b.type)) out.push('lab')
  return out
}

/** How each industry names its sites. */
export function siteLabel(b: Business, kind: SiteKind): string {
  if (kind === 'regional') return b.type === 'construction' ? 'Regional branch and yard' : b.type === 'trucking' ? 'Terminal and regional office' : 'Regional office'
  if (kind === 'dc') return b.type === 'factory' ? 'Warehouse and shipping hub' : 'Distribution center'
  if (kind === 'office') return b.type === 'film_studio' || b.type === 'record_label' ? 'Studio office' : b.type === 'airline' ? 'Sales and crew base' : 'Office'
  return b.type === 'pharma' ? 'Research lab' : b.type === 'automaker' ? 'Design and engineering center' : b.type === 'defense' ? 'Advanced programs lab' : 'R&D lab'
}

export const SITE_BLURB: Record<SiteKind, string> = {
  regional: 'Managers who look after the stores in one part of the map. Big chains without them run loose; with them, stores run tighter.',
  dc: 'Warehouses that buy in bulk and truck goods to the stores. They cut what the stores pay for supplies.',
  office: 'A second office in another city: more people to hire from, room for corporate staff, and new clients or deals nearby.',
  lab: 'Research labs in a science hub. More programs, better odds.',
}

/** Locations one regional office can look after. Builders and truckers need managers closer to the work. */
const perRegional = (b: Business) => (b.type === 'construction' || b.type === 'trucking' ? 150 : 400)
/** Goods one distribution center can handle in a year. */
const DC_GOODS = 400e6
/** Office space in each satellite office, for staff who'd otherwise crowd the head office. */
export const OFFICE_SQFT = 60_000
/** Foreign countries need a regional office before a chain grows past this many locations there. */
export const FOREIGN_CAP = 25

/** What the stores in a zone spend on goods each year, roughly. */
const goodsIn = (b: Business, stores: number) => stores * BUSINESSES[b.type].revenue * BUSINESSES[b.type].cogs

const regionalRun = (zone: string) => Math.round(5e6 * Math.sqrt(REGIONS[zone]?.rent ?? 1))
const dcBuild = (zone: string) => Math.round(40e6 * Math.sqrt(REGIONS[zone]?.rent ?? 1))
const DC_RUN = 8e6
const labBuild = (b: Business) => (b.type === 'pharma' ? 60e6 : 30e6)
const labRun = (b: Business) => (b.type === 'pharma' ? 20e6 : 10e6)
const officeRunAt = (s: GameState, city: string) => Math.round(officeRent('downtown', 'class_a', city, s.market.index) * OFFICE_SQFT)

/** What one more site costs to open, and then each year. */
export function siteCost(s: GameState, b: Business, kind: SiteKind, key: string): { build: number; yearly: number } {
  if (kind === 'regional') return { build: 0, yearly: regionalRun(key) }
  if (kind === 'dc') return { build: dcBuild(key), yearly: DC_RUN }
  if (kind === 'office') return { build: 0, yearly: officeRunAt(s, key) }
  return { build: labBuild(b), yearly: labRun(b) }
}

export const sitesOf = (b: Business): Sites => (b.sites ??= { regional: {}, dc: {}, office: {}, lab: {}, auto: true })
const count = (m: Record<string, number> | undefined) => Object.values(m ?? {}).reduce((sum, n) => sum + n, 0)
export const siteCount = (b: Business, kind: SiteKind) => count(b.sites?.[kind])

// ---------- Effects ----------

/** Share of locations, by count, that a regional office looks after. */
export function regionalCoverage(b: Business): number {
  const zones = storesByZone(b)
  const total = count(zones)
  if (!total) return 1
  let covered = 0
  for (const [z, n] of Object.entries(zones)) covered += Math.min(n, (b.sites?.regional[z] ?? 0) * perRegional(b))
  return covered / total
}

/** Big chains need regional management: up to 5% of sales lost without it, 2% gained with full coverage. */
export function regionalLift(b: Business): number {
  if (!siteKinds(b).includes('regional') || b.locations < 150) return 1
  return 0.95 + 0.07 * regionalCoverage(b)
}

/** Share of the chain's goods that come through its own distribution centers. */
export function dcCoverage(b: Business): number {
  const zones = storesByZone(b)
  let need = 0
  let covered = 0
  for (const [z, n] of Object.entries(zones)) {
    const goods = goodsIn(b, n)
    need += goods
    covered += Math.min(goods, (b.sites?.dc[z] ?? 0) * DC_GOODS)
  }
  return need ? covered / need : 0
}

/** Multiplier on what the stores pay for goods. */
export const dcSaving = (b: Business) => (siteKinds(b).includes('dc') ? 1 - 0.04 * dcCoverage(b) : 1)

const OFFICE_LIFT: Partial<Record<BusinessType, [number, number]>> = {
  bank: [0.02, 0.1],
  hedge_fund: [0.01, 0.04],
  private_equity: [0.01, 0.04],
  tech_startup: [0.01, 0.05],
  film_studio: [0.015, 0.045],
  record_label: [0.015, 0.045],
  airline: [0.005, 0.02],
  pharma: [0.005, 0.02],
  game_studio: [0.01, 0.04],
  insurance: [0.01, 0.04],
  oil_gas: [0.005, 0.015],
  automaker: [0.005, 0.02],
  telecom: [0.005, 0.015],
  cloud: [0.01, 0.03],
  defense: [0.01, 0.03],
}

/** Cities with at least one office, not counting the head office's city. */
const officeCities = (s: GameState, b: Business) => {
  const hq = headquarters(s, b).city
  const rented = Object.keys(b.sites?.office ?? {}).filter((c) => (b.sites!.office[c] ?? 0) > 0)
  return [...new Set([...rented, ...ownOffices(s, b).map((o) => o.city), ...coOffices(b).map((o) => o.city)])].filter((c) => c !== hq)
}

/** Second offices in buildings you own: a tower or campus in another city, on top of the head office. */
export function ownOffices(s: GameState, b: Business) {
  return s.properties
    .filter((p) => officeSuitesFor(p, b.id) > 0)
    .map((p) => {
      const suites = officeSuitesFor(p, b.id)
      return { property: p, suites, city: p.city ?? residenceOf(s).city, sqft: suiteSqft(p) * suites, rent: Math.round(askingRent(p) * suites) }
    })
}

/** Office buildings you own that could take a second office for this company. */
export const ownOfficeOptions = (s: GameState, b: Business) =>
  s.properties.filter((p) => p.kind === 'office' && !p.build && (!p.sky || p.sky.stage === 'open') && myShare(p) > 0 && !suitesFor(p, b.id))

/** Suites still free in a building for this company's second office. */
export const freeSuitesFor = (p: Property, b: Business) => p.units - (p.selfUse ?? 0) - (companySuites(p) - officeSuitesFor(p, b.id)) - anchorFloors(p)

/** New clients, deals and talent from offices in other cities. */
export function officeLift(s: GameState, b: Business): number {
  const [per, cap] = OFFICE_LIFT[b.type] ?? [0, 0]
  return 1 + Math.min(cap, officeCities(s, b).length * per)
}

/** Room for corporate staff outside the head office. */
export const officeSpace = (s: GameState, b: Business) => siteCount(b, 'office') * OFFICE_SQFT + ownOffices(s, b).reduce((a, o) => a + o.sqft, 0) + coOffices(b).reduce((a, o) => a + o.sqft, 0)

/** Executives like a company with offices in the big cities. */
export const officeTalent = (s: GameState, b: Business) => Math.min(4, officeCities(s, b).length)

/** Extra odds on each drug trial, or growth for a tech company. */
export const labBoost = (b: Business) => Math.min(4, siteCount(b, 'lab')) * 0.01

/** What all the sites cost to run this year. */
export function sitesYearly(s: GameState, b: Business): number {
  const st = b.sites
  let sum = 0
  for (const o of ownOffices(s, b)) sum += o.rent
  for (const o of coOffices(b)) sum += coUpkeep(o)
  if (!st) return Math.round(sum)
  for (const [z, n] of Object.entries(st.regional)) sum += n * regionalRun(z)
  sum += count(st.dc) * DC_RUN
  for (const [c, n] of Object.entries(st.office)) sum += n * officeRunAt(s, c)
  sum += count(st.lab) * labRun(b)
  return Math.round(sum)
}

/** How many more locations a chain can open in a country before it needs a regional office there. */
export function foreignRoom(b: Business, regionKey: string, have: number): number {
  const z = zoneOf(regionKey)
  if (!isForeign(z) || !siteKinds(b).includes('regional') || (b.sites?.regional[z] ?? 0) > 0) return Infinity
  return Math.max(0, FOREIGN_CAP - have)
}

// ---------- Planning ----------

/** Talent and client hubs for each kind of company, best first. */
const HUBS: Partial<Record<BusinessType, string[]>> = {
  tech_startup: ['us/ca/san-francisco', 'us/wa/seattle', 'us/ny/new-york-city', 'us/tx/austin', 'us/ma/boston', 'gb/london', 'in/bangalore', 'us/ca/los-angeles', 'ca/toronto', 'de/berlin'],
  pharma: ['us/ma/boston', 'us/ca/san-francisco', 'us/ca/san-diego', 'us/nj/newark', 'us/nc/raleigh', 'gb/london', 'ch/basel', 'us/md/baltimore'],
  film_studio: ['us/ca/los-angeles', 'us/ny/new-york-city', 'gb/london', 'us/ga/atlanta', 'ca/vancouver', 'ca/toronto'],
  record_label: ['us/ca/los-angeles', 'us/ny/new-york-city', 'us/tn/nashville', 'gb/london', 'us/ga/atlanta', 'kr/seoul'],
  hedge_fund: ['us/ny/new-york-city', 'gb/london', 'us/ct/greenwich', 'hk/hong-kong', 'sg/singapore', 'us/fl/miami', 'us/ca/san-francisco'],
  private_equity: ['us/ny/new-york-city', 'gb/london', 'us/ca/san-francisco', 'us/ma/boston', 'us/il/chicago', 'hk/hong-kong', 'us/tx/dallas'],
  bank: ['us/ny/new-york-city', 'us/il/chicago', 'us/ca/los-angeles', 'us/tx/dallas', 'us/nc/charlotte', 'gb/london', 'us/fl/miami', 'us/ca/san-francisco', 'hk/hong-kong', 'sg/singapore'],
  airline: ['us/ny/new-york-city', 'us/ga/atlanta', 'us/il/chicago', 'us/tx/dallas', 'us/co/denver', 'us/ca/los-angeles', 'gb/london'],
  game_studio: ['us/ca/los-angeles', 'us/wa/seattle', 'us/ca/san-francisco', 'us/tx/austin', 'ca/montreal', 'jp/tokyo', 'gb/london', 'se/stockholm'],
  insurance: ['us/ct/hartford', 'us/ny/new-york-city', 'us/il/chicago', 'us/ne/omaha', 'us/oh/columbus', 'gb/london', 'ch/zurich'],
  oil_gas: ['us/tx/houston', 'us/tx/midland', 'us/ok/oklahoma-city', 'us/co/denver', 'ca/calgary', 'gb/london'],
  automaker: ['us/mi/detroit', 'us/tn/nashville', 'us/sc/greenville', 'us/ca/san-francisco', 'de/munich', 'jp/tokyo'],
  telecom: ['us/ny/new-york-city', 'us/tx/dallas', 'us/co/denver', 'us/wa/seattle', 'us/ga/atlanta'],
  cloud: ['us/wa/seattle', 'us/va/arlington', 'us/tx/dallas', 'us/ca/san-francisco', 'us/or/portland', 'gb/london', 'de/frankfurt'],
  defense: ['us/va/arlington', 'us/dc/washington', 'us/al/huntsville', 'us/tx/fort-worth', 'us/ca/los-angeles', 'us/co/colorado-springs'],
}
const LAB_HUBS: Partial<Record<BusinessType, string[]>> = {
  pharma: ['us/ma/boston', 'us/ca/san-francisco', 'us/ca/san-diego', 'gb/london', 'ch/basel'],
  tech_startup: ['us/ca/san-francisco', 'us/wa/seattle', 'us/ma/boston', 'gb/london'],
  automaker: ['us/mi/detroit', 'us/ca/los-angeles', 'de/munich', 'jp/tokyo'],
  defense: ['us/al/huntsville', 'us/ca/los-angeles', 'us/co/colorado-springs'],
}
const hubsFor = (b: Business, kind: 'office' | 'lab') => ((kind === 'lab' ? LAB_HUBS : HUBS)[b.type] ?? []).filter((c) => CITIES[c])

/** Where an office or lab can go: the industry's hubs first, then any big city. */
export function siteCities(b: Business, kind: 'office' | 'lab'): string[] {
  const hubs = hubsFor(b, kind)
  const metros = Object.keys(CITIES).filter((c) => CITIES[c].size === 'metro' && !hubs.includes(c))
  return [...hubs, ...metros]
}

/** How many offices or labs a company of this size would normally have. */
export function sizeTarget(b: Business, kind: 'office' | 'lab'): number {
  const rev = b.lastYear.revenue
  if (kind === 'lab') return rev < 100e6 ? 0 : Math.min(4, Math.floor(Math.log10(rev / 100e6)) + 1)
  return rev < 50e6 ? 0 : rev < 250e6 ? 1 : rev < 1e9 ? 2 : rev < 5e9 ? 3 : rev < 20e9 ? 4 : rev < 100e9 ? 6 : 8
}

/** For each zone: its locations and how many regional offices and distribution centers it should have. */
export function zoneNeeds(b: Business) {
  const kinds = siteKinds(b)
  return Object.entries(storesByZone(b))
    .map(([zone, stores]) => {
      const goods = goodsIn(b, stores)
      return {
        zone,
        stores,
        regional: kinds.includes('regional') && stores >= (isForeign(zone) ? 20 : 40) ? Math.ceil(stores / perRegional(b)) : 0,
        // Only worth it once the savings beat the running cost comfortably.
        dc: kinds.includes('dc') && goods >= 260e6 ? Math.ceil(goods / DC_GOODS) : 0,
      }
    })
    .sort((x, y) => y.stores - x.stores)
}

/** What the company would open on its own: the sites it needs and hasn't got. */
export function sitePlan(s: GameState, b: Business): { kind: SiteKind; key: string; n: number }[] {
  const kinds = siteKinds(b)
  const out: { kind: SiteKind; key: string; n: number }[] = []
  for (const z of zoneNeeds(b))
    for (const kind of ['regional', 'dc'] as const) {
      const have = b.sites?.[kind][z.zone] ?? 0
      if (z[kind] > have) out.push({ kind, key: z.zone, n: z[kind] - have })
    }
  for (const kind of ['office', 'lab'] as const) {
    if (!kinds.includes(kind)) continue
    const own = kind === 'office' ? [...ownOffices(s, b), ...coOffices(b)].map((o) => o.city) : []
    const have = [...new Set([...Object.keys(b.sites?.[kind] ?? {}).filter((c) => (b.sites![kind][c] ?? 0) > 0), ...own])]
    let want = sizeTarget(b, kind) - have.length
    for (const c of siteCities(b, kind)) {
      if (want <= 0) break
      if (have.includes(c) || (kind === 'office' && c === headquarters(s, b).city)) continue
      out.push({ kind, key: c, n: 1 })
      want -= 1
    }
  }
  // Desk-heavy companies also add offices until everyone has a desk, in the cities they're already in.
  if (kinds.includes('office') && deskHeavy(b)) {
    const planned = out.filter((p) => p.kind === 'office')
    const short = hqNeed(b) - headquarters(s, b).sqft - officeSpace(s, b) - planned.length * OFFICE_SQFT
    const n = short >= OFFICE_SQFT / 2 ? Math.round(short / OFFICE_SQFT) : 0
    const cities = [...new Set([...Object.keys(b.sites?.office ?? {}).filter((c) => (b.sites!.office[c] ?? 0) > 0), ...planned.map((p) => p.key)])]
    if (!cities.length) cities.push(headquarters(s, b).city)
    for (let i = 0; i < n; i++) {
      const key = cities[i % cities.length]
      const row = out.find((p) => p.kind === 'office' && p.key === key)
      if (row) row.n += 1
      else out.push({ kind: 'office', key, n: 1 })
    }
  }
  return out
}

/** Yearly, when the company runs its own sites: opens what it needs if the cash is there, and closes regional sites where it has no stores left. */
export function sitesTick(s: GameState, b: Business) {
  if (!siteKinds(b).length) return
  const st = sitesOf(b)
  const zones = storesByZone(b)
  for (const kind of ['regional', 'dc'] as const)
    for (const z of Object.keys(st[kind]))
      if (!zones[z]) {
        delete st[kind][z]
      }
  if (!st.auto) return
  // Staff shrank: give back spare overflow offices, keeping one in each city.
  if (deskHeavy(b)) {
    let spare = headquarters(s, b).sqft + officeSpace(s, b) - hqNeed(b)
    for (const c of Object.keys(st.office))
      while (spare >= OFFICE_SQFT * 1.5 && (st.office[c] ?? 0) > 1) {
        st.office[c] -= 1
        spare -= OFFICE_SQFT
      }
  }
  const opened: Partial<Record<SiteKind, number>> = {}
  for (const p of sitePlan(s, b)) {
    const { build } = siteCost(s, b, p.kind, p.key)
    let n = p.n
    if (build) n = Math.min(n, Math.floor((b.cash - reserve(b) * 2) / build))
    if (n <= 0) continue
    if (build) {
      capitalSpend(b, build * n)
      bookJob(s, 'construction', build * n * 0.7, `${siteLabel(b, p.kind)}s for ${b.name}`, 1, b.id)
    }
    st[p.kind][p.key] = (st[p.kind][p.key] ?? 0) + n
    opened[p.kind] = (opened[p.kind] ?? 0) + n
  }
  const parts = (Object.entries(opened) as [SiteKind, number][]).map(([k, n]) => `${n} ${siteLabel(b, k).toLowerCase()}${n === 1 ? '' : 's'}`)
  if (parts.length) addLog(s, `${b.name} opened ${parts.join(', ')}.`, 'neutral')
}

// ---------- Actions ----------

export type SiteAction =
  | { type: 'site_open'; businessId: string; kind: SiteKind; key: string; n: number }
  | { type: 'site_close'; businessId: string; kind: SiteKind; key: string; n: number }
  | { type: 'site_auto'; businessId: string; on: boolean }
  | { type: 'site_own'; businessId: string; propertyId: string; suites: number }
export const SITE_TYPES = ['site_open', 'site_close', 'site_auto', 'site_own']

const bizOf = (s: GameState, id: string) => s.businesses.find((x) => x.id === id)

export function siteProblem(s: GameState, b: Business | undefined, kind: SiteKind, key: string, n: number): string | null {
  if (!b) return 'No such company.'
  if (!siteKinds(b).includes(kind)) return `${b.name} doesn't need those.`
  if (n < 1) return 'Pick how many.'
  if (n > 200) return 'Up to 200 at a time.'
  if ((kind === 'regional' || kind === 'dc') && !storesByZone(b)[key]) return 'No locations there yet.'
  if ((kind === 'office' || kind === 'lab') && !CITIES[key]) return 'Pick a city.'
  const { build } = siteCost(s, b, kind, key)
  if (build * n > b.cash) return `${b.name} needs ${fmtMoney(build * n)} in the bank to build that.`
  return null
}

export function ownOfficeProblem(s: GameState, b: Business | undefined, p: Property | undefined, suites: number): string | null {
  if (!b || !b.ceo) return 'Only the CEO can open offices'
  if (!p || !ownOfficeOptions(s, b).includes(p)) return 'Pick an office building you own'
  if (suites === 0) return officeSuitesFor(p, b.id) ? null : 'No office there'
  const free = freeSuitesFor(p, b)
  if (suites < 1 || suites > free || !Number.isInteger(suites)) return `Only ${free} ${p.sky ? 'floors' : 'suites'} are free`
  if (officeSuitesFor(p, b.id) === suites) return 'Already there'
  return null
}

/** Opens, resizes or (with 0) closes a company's second office in a building you own. It pays you market rent. */
export function openOwnOffice(s: GameState, id: string, propertyId: string, suites: number): Outcome | null {
  const b = bizOf(s, id)
  const p = s.properties.find((x) => x.id === propertyId)
  if (ownOfficeProblem(s, b, p, suites)) return null
  const where = p!.label ?? p!.address
  const city = CITIES[p!.city ?? '']?.label
  const unit = p!.sky ? 'floors' : 'suites'
  return {
    text: suites
      ? `${b!.name} has an office in ${suites >= p!.units ? 'all' : suites} ${unit} of ${where}${city ? `, ${city}` : ''}. The head office stays where it is. It pays you ${fmtMoney(askingRent(p!) * suites)} a year in rent.`
      : `${b!.name} moved out of its office at ${where}.`,
    tone: suites ? 'good' : 'neutral',
    apply: (g) => {
      const q = g.properties.find((y) => y.id === propertyId)!
      setSuites(q, id, suites, true)
      q.occupied = Math.min(q.occupied, q.units - companySuites(q) - (q.selfUse ?? 0))
    },
  }
}

export function siteAction(s: GameState, a: SiteAction): Outcome | null {
  const b = bizOf(s, a.businessId)
  if (!b) return null
  if (a.type === 'site_own') return openOwnOffice(s, b.id, a.propertyId, a.suites)
  if (a.type === 'site_auto')
    return {
      text: a.on ? `${b.name} will open the sites it needs on its own.` : `You'll manage ${b.name}'s sites yourself.`,
      tone: 'neutral',
      apply: (g) => void (sitesOf(bizOf(g, b.id)!).auto = a.on),
    }
  const label = siteLabel(b, a.kind).toLowerCase()
  const where = a.kind === 'regional' || a.kind === 'dc' ? zoneName(a.key) : (CITIES[a.key]?.label ?? a.key)
  const plural = a.n === 1 ? label : `${a.n} ${label}s`
  if (a.type === 'site_close') {
    const have = b.sites?.[a.kind][a.key] ?? 0
    if (have < a.n) return null
    return {
      text: `${b.name} closed ${a.n === 1 ? `a ${label}` : plural} in ${where}.`,
      tone: 'neutral',
      apply: (g) => {
        const m = sitesOf(bizOf(g, b.id)!)[a.kind]
        m[a.key] -= a.n
        if (m[a.key] <= 0) delete m[a.key]
      },
    }
  }
  if (siteProblem(s, b, a.kind, a.key, a.n)) return null
  const { build, yearly } = siteCost(s, b, a.kind, a.key)
  return {
    text: `${b.name} opened ${a.n === 1 ? `a ${label}` : plural} in ${where}${build ? ` for ${fmtMoney(build * a.n)}` : ''}. Running ${a.n === 1 ? 'it' : 'them'}: ${fmtMoney(yearly * a.n)} a year.`,
    tone: 'good',
    apply: (g) => {
      const x = bizOf(g, b.id)!
      if (build) {
        capitalSpend(x, build * a.n)
        bookJob(g, 'construction', build * a.n * 0.7, `${siteLabel(x, a.kind)}s for ${x.name}`, 1, x.id)
      }
      const m = sitesOf(x)[a.kind]
      m[a.key] = (m[a.key] ?? 0) + a.n
    },
  }
}

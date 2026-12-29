import { BUSINESSES, isChain, staffCount } from './business'
import { mail } from './inbox'
import { LEASE_TERMS, OFFICE_GRADES, breakFee, leaseRent, officeRent, suiteSqft } from './offices'
import { anchorFloors } from './skyscraper'
import { companySuites, setSuites, suitesFor } from './tenancy'
import { campusPrestige } from './campus'
import { foreignRoom, officeSpace, officeTalent } from './sites'
import { coHq, coLift, coPrestige, coUpkeep } from './cobuild'
import { CITIES, CITY_IDS, residenceOf } from './places'
import { COUNTRIES, US_STATES, type CityDef } from './placesData'
import { askingRent, myShare, streetAddress } from './realestate'
import type { Rng } from './rng'
import type { Business, BusinessType, GameState, OfficeGrade, OfficeLease, Outcome, Property } from './types'
import { addLog, fmtMoney } from './util'
import { cashFor } from './divisions'

// ---------- Regions: where a chain's locations are ----------

/** People in each state, in millions (about 2020). */
const STATE_POP: Record<string, number> = {
  CA: 39.5,
  TX: 29.1,
  FL: 21.5,
  NY: 20.2,
  PA: 13,
  IL: 12.8,
  OH: 11.8,
  GA: 10.7,
  NC: 10.4,
  MI: 10.1,
  NJ: 9.3,
  VA: 8.6,
  WA: 7.7,
  AZ: 7.2,
  MA: 7,
  TN: 6.9,
  IN: 6.8,
  MD: 6.2,
  MO: 6.2,
  WI: 5.9,
  CO: 5.8,
  MN: 5.7,
  SC: 5.1,
  AL: 5,
  LA: 4.7,
  KY: 4.5,
  OR: 4.2,
  OK: 4,
  CT: 3.6,
  UT: 3.3,
  IA: 3.2,
  NV: 3.1,
  AR: 3,
  MS: 3,
  KS: 2.9,
  NM: 2.1,
  NE: 2,
  ID: 1.8,
  WV: 1.8,
  HI: 1.5,
  NH: 1.4,
  ME: 1.4,
  MT: 1.1,
  RI: 1.1,
  DE: 1,
  SD: 0.9,
  ND: 0.8,
  AK: 0.7,
  DC: 0.7,
  VT: 0.6,
  WY: 0.6,
}
/** How big each country is as a market, in US-shopper equivalents (millions). */
const COUNTRY_MARKET: Record<string, number> = {
  ca: 34,
  mx: 38,
  gb: 57,
  ie: 5,
  fr: 54,
  de: 71,
  it: 41,
  es: 31,
  pt: 5,
  ch: 12,
  mc: 0.2,
  nl: 16,
  se: 9,
  no: 6,
  gr: 5,
  ae: 8,
  sg: 7,
  hk: 7,
  jp: 88,
  kr: 34,
  cn: 150,
  in: 85,
  th: 14,
  au: 25,
  nz: 4,
  br: 43,
  ar: 9,
  za: 9,
  bs: 0.5,
  ky: 0.2,
}
/** Chains that sell to shoppers anywhere. The rest stay at home. */
const GLOBAL_TYPES = new Set(['coffee_shop', 'restaurant', 'retail_store', 'franchise', 'hotel', 'factory', 'gym', 'salon', 'bar'])

export interface Region {
  key: string
  name: string
  /** Country code. */
  country: string
  /** Market size, for how many locations it can hold. */
  weight: number
  /** Spending per location against a typical US one. */
  revenue: number
  rent: number
  wage: number
}

function averages(cities: CityDef[]) {
  const w = (c: CityDef) => (c.size === 'metro' ? 3 : c.size === 'city' ? 2 : 1)
  const total = cities.reduce((sum, c) => sum + w(c), 0) || 1
  const avg = (f: (c: CityDef) => number) => cities.reduce((sum, c) => sum + f(c) * w(c), 0) / total
  const price = avg((c) => c.price)
  const wage = avg((c) => c.wage)
  return { revenue: 0.7 * wage + 0.3 * Math.sqrt(price), rent: price ** 0.7, wage }
}

export const REGIONS: Record<string, Region> = {}
for (const st of US_STATES) REGIONS[st.abbr] = { key: st.abbr, name: st.name, country: 'us', weight: STATE_POP[st.abbr] ?? 1, ...averages(st.cities) }
for (const [code, c] of Object.entries(COUNTRIES)) {
  if (code === 'us' || !c.cities.length) continue
  REGIONS[code] = { key: code, name: c.name, country: code, weight: COUNTRY_MARKET[code] ?? 3, ...averages(c.cities) }
}

/** Chains whose locations are real places: stores, branches, clinics, yards. */
export const hasRegions = (b: Business) => isChain(b) && BUSINESSES[b.type].kind === 'steady' && b.type !== 'airline'

/** Where a company is from: its HQ city, or where you lived when it opened. */
function homeKey(s: GameState, b: Business): string {
  const city = CITIES[b.hq?.city ?? residenceOf(s).city]
  return city?.country === 'us' ? city.state! : (city?.country ?? 'us')
}

/** The places this chain can open in. */
export function regionsFor(s: GameState, b: Business): Region[] {
  const home = homeKey(s, b)
  const homeCountry = REGIONS[home]?.country ?? 'us'
  return Object.values(REGIONS).filter((r) => GLOBAL_TYPES.has(b.type) || r.country === homeCountry)
}

/** How many locations a region can hold before stores start stealing each other's customers. */
export function capacity(s: GameState, b: Business, r: Region): number {
  const all = regionsFor(s, b)
  const total = all.reduce((sum, x) => sum + x.weight, 0)
  return Math.max(1, (BUSINESSES[b.type].maxLocations * r.weight * 2) / total)
}

/** Sales per location: a fresh market does a little better, a crowded one much worse. */
export const saturation = (count: number, cap: number) => Math.max(0.4, Math.min(1.05, 1.06 / (1 + 0.5 * (count / cap) ** 1.5)))

/** Rough yearly profit of one more location in a region, used to pick where to open. */
function score(s: GameState, b: Business, r: Region, count: number, home: string): number {
  const def = BUSINESSES[b.type]
  const sat = saturation(count + 1, capacity(s, b, r))
  const foreign = r.country !== (REGIONS[home]?.country ?? 'us') && count < 5 ? 0.9 : 1
  const homeBonus = r.key === home ? 1.08 : 1
  return def.revenue * r.revenue * sat * foreign * homeBonus * (1 - def.cogs) - def.staff * def.wage * r.wage - def.rent * r.rent
}

/** Opens n locations in the best regions, a batch at a time. */
function place(s: GameState, b: Business, n: number) {
  const regions = b.regions!
  const home = homeKey(s, b)
  const options = regionsFor(s, b)
  const batch = Math.max(1, Math.floor(n / 40))
  let left = n
  while (left > 0) {
    let best = REGIONS[home] ?? options[0]
    let top = -Infinity
    for (const r of options) {
      // Abroad, a chain needs a regional office before it grows past a handful of stores.
      if (foreignRoom(b, r.key, regions[r.key] ?? 0) <= 0) continue
      const v = score(s, b, r, regions[r.key] ?? 0, home)
      if (v > top) {
        top = v
        best = r
      }
    }
    // Small markets take a few at a time, so one batch can't swamp them.
    const k = Math.min(batch, left, Math.max(1, Math.ceil(capacity(s, b, best) * 0.05)), foreignRoom(b, best.key, regions[best.key] ?? 0) || Infinity)
    regions[best.key] = (regions[best.key] ?? 0) + k
    left -= k
  }
}

/** Keeps the region counts in step with the location count, however locations changed. */
export function syncRegions(s: GameState, b: Business) {
  if (!hasRegions(b)) return
  if (!b.regions) {
    b.regions = { [homeKey(s, b)]: 1 }
  }
  let total = Object.values(b.regions).reduce((sum, n) => sum + n, 0)
  if (total < b.locations) place(s, b, b.locations - total)
  while (total > b.locations) {
    // Close where the stores are most crowded first.
    const [key] = Object.entries(b.regions)
      .filter(([, n]) => n > 0)
      .sort((x, y) => x[1] / capacity(s, b, REGIONS[x[0]] ?? REGIONS.TX) - y[1] / capacity(s, b, REGIONS[y[0]] ?? REGIONS.TX))
      .pop()!
    const k = Math.min(b.regions[key], total - b.locations)
    b.regions[key] -= k
    if (!b.regions[key]) delete b.regions[key]
    total -= k
  }
}

/** Opens locations in one chosen region, inside the expand outcome. */
export function openIn(b: Business, key: string, n: number) {
  if (!b.regions || !REGIONS[key]) return
  b.regions[key] = (b.regions[key] ?? 0) + n
}

/** Revenue, rent and wage multipliers from where the locations are. */
export function regionFactors(s: GameState, b: Business) {
  if (!hasRegions(b) || !b.regions || !b.locations) return { revenue: 1, rent: 1, wage: 1 }
  let rev = 0
  let rent = 0
  let wage = 0
  let n = 0
  for (const [key, count] of Object.entries(b.regions)) {
    const r = REGIONS[key]
    if (!r || !count) continue
    rev += count * r.revenue * saturation(count, capacity(s, b, r))
    rent += count * r.rent
    wage += count * r.wage
    n += count
  }
  return n ? { revenue: rev / n, rent: rent / n, wage: wage / n } : { revenue: 1, rent: 1, wage: 1 }
}

/** A chain's regions, biggest first, with how full each is. */
export function regionRows(s: GameState, b: Business) {
  return Object.entries(b.regions ?? {})
    .filter(([key, n]) => n > 0 && REGIONS[key])
    .map(([key, count]) => {
      const r = REGIONS[key]
      const cap = capacity(s, b, r)
      return { region: r, count, fill: count / cap, sales: r.revenue * saturation(count, cap), rent: r.rent }
    })
    .sort((a, b) => b.count - a.count)
}

/** Where opening one more location pays best right now. */
export function bestRegions(s: GameState, b: Business, n = 5) {
  const home = homeKey(s, b)
  return regionsFor(s, b)
    .map((r) => ({ region: r, score: score(s, b, r, b.regions?.[r.key] ?? 0, home) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
}

// ---------- Headquarters ----------

export const HQ_SIZES = [
  { sqft: 1_500, name: 'Small suite' },
  { sqft: 4_000, name: 'Office suite' },
  { sqft: 12_000, name: 'Half floor' },
  { sqft: 25_000, name: 'Full floor' },
  { sqft: 60_000, name: 'Several floors' },
  { sqft: 150_000, name: 'Office building' },
  { sqft: 400_000, name: 'Headquarters tower' },
  { sqft: 1_000_000, name: 'Corporate campus' },
  { sqft: 2_500_000, name: 'Mega campus' },
]
const SQFT_PER_PERSON = 180

/** Corporate staff: finance, legal, marketing, IT and the executives. */
export const hqStaff = (b: Business) => Math.round(staffCount(b) * (hasRegions(b) ? 0.012 : 0.1)) + Object.keys(b.execs).length * 4
/** Companies where nearly everyone works at a desk, not in stores, plants or the field. */
const DESK_TYPES: BusinessType[] = ['tech_startup', 'hedge_fund', 'private_equity', 'law_firm', 'accounting_firm', 'real_estate_firm', 'game_studio', 'insurance']
export const deskHeavy = (b: Business) => DESK_TYPES.includes(b.type) && !hasRegions(b)
/** People who need a desk in an office: everyone at a desk-heavy company (labs have their own buildings), else the corporate staff. */
export function deskStaff(b: Business): number {
  if (!deskHeavy(b)) return hqStaff(b)
  const labs = Object.values(b.sites?.lab ?? {}).reduce((a, n) => a + n, 0) * 150
  return Math.max(hqStaff(b), staffCount(b) - labs + Object.keys(b.execs).length * 4)
}
/** Office space the company needs. Small companies run out of a back room. */
export const hqNeed = (b: Business) => deskStaff(b) * SQFT_PER_PERSON
const BACK_ROOM = 1_500

/** The suites your company rents in a building you own. */
export const hqBuilding = (s: GameState, b: Business) => s.properties.find((p) => suitesFor(p, b.id) > 0)

export interface Headquarters {
  kind: 'back_room' | 'lease' | 'owned' | 'company'
  city: string
  name: string
  sqft: number
  rent: number
  lease?: OfficeLease
  property?: Property
}

export function headquarters(s: GameState, b: Business): Headquarters {
  const city = b.hq?.city ?? residenceOf(s).city
  const own = coHq(b)
  if (own) return { kind: 'company', city: own.city, name: `${own.name}, owned by the company`, sqft: own.sqft, rent: coUpkeep(own) }
  const p = hqBuilding(s, b)
  if (p) {
    const suites = suitesFor(p, b.id)
    return {
      kind: 'owned',
      city: p.city ?? city,
      name: `${suites >= p.units ? 'All' : suites} of ${p.units} ${p.sky ? 'office floors' : 'suites'} at ${p.label ?? p.address}`,
      sqft: suiteSqft(p) * suites,
      rent: Math.round(askingRent(p) * suites),
      property: p,
    }
  }
  if (b.hq?.lease) {
    const l = b.hq.lease
    return { kind: 'lease', city, name: `${OFFICE_GRADES[l.grade].name} office at ${l.address}`, sqft: l.sqft, rent: leaseRent(l), lease: l }
  }
  return { kind: 'back_room', city, name: 'A back office at your first location', sqft: BACK_ROOM, rent: 0 }
}

/** How short of space the company is, 0 (fine) to 1 (badly squeezed). */
export function crowding(s: GameState, b: Business): number {
  const need = hqNeed(b)
  if (need <= BACK_ROOM) return 0
  // Offices in other cities take some of the corporate staff.
  const have = headquarters(s, b).sqft + officeSpace(s, b)
  return have >= need ? 0 : Math.min(1, (need - have) / need)
}

/** A cramped head office slows everyone down. */
export const hqRevenue = (s: GameState, b: Business) => 1 - 0.06 * crowding(s, b) + campusLift(s, b)

/** People work better on a good campus: about 1% more, plus a bit per amenity. */
export function campusLift(s: GameState, b: Business) {
  const own = coHq(b)
  if (own) return coLift(own)
  const p = hqBuilding(s, b)
  return p?.campus && !p.campus.yearsLeft ? 0.01 + p.campus.amenities.length * 0.004 : 0
}

/** Prestige of the head office, 0-10: grade, the building, the city. */
export function hqPrestige(s: GameState, b: Business): number {
  const h = headquarters(s, b)
  const c = CITIES[h.city]
  const city = c?.size === 'metro' ? 2 : c?.size === 'city' ? 1 : 0
  if (h.kind === 'company') return Math.min(10, 4 + city + 2 + coPrestige(coHq(b)!))
  if (h.kind === 'owned') {
    const p = h.property!
    const tower = p.sky ? (p.sky.tier === 'supertall' ? 2 : 1) + (p.sky.builtFor === b.id ? 2 : 0) : 0
    return Math.min(10, 4 + city + (suitesFor(p, b.id) >= p.units ? 3 : 1) + tower + campusPrestige(p))
  }
  if (h.kind === 'lease') return Math.min(10, OFFICE_GRADES[h.lease!.grade].prestige + city + (h.sqft >= 150_000 ? 2 : h.sqft >= 25_000 ? 1 : 0))
  return 0
}

/** Executives want to work in big cities and impressive buildings. */
export const talentBonus = (s: GameState, b: Business) => Math.round(hqPrestige(s, b) * 0.8) + officeTalent(s, b)

/** What moving out of the current head office costs. */
export const hqLeaving = (b: Business) => (b.hq?.lease ? breakFee(b.hq.lease) : 0)
/** Packing up staff and records for a move to another city. */
export const relocationCost = (b: Business) => hqStaff(b) * 12_000

const TERM_DISCOUNT: Record<number, number> = { 3: 1, 5: 0.95, 10: 0.9 }
const ALLOWANCE: Record<number, number> = { 3: 0.3, 5: 0.55, 10: 0.8 }

export function hqQuote(s: GameState, b: Business, cityId: string, grade: OfficeGrade, sqft: number, term: number) {
  const city = CITIES[cityId]
  const location = city?.size === 'town' ? 'small_town' : 'downtown'
  const perSqft = Math.round(officeRent(location, grade, cityId, s.market.index) * (TERM_DISCOUNT[term] ?? 1) * 100) / 100
  const rent = Math.round(perSqft * sqft)
  const moveIn = Math.round((sqft * 60 * (1 - (ALLOWANCE[term] ?? 0)) * (city?.price ?? 1)) / 1000) * 1000
  const moving = cityId !== headquarters(s, b).city ? relocationCost(b) : 0
  const incentive = b.hqOffer && b.hqOffer.city === cityId && b.hqOffer.until >= s.character.age ? b.hqOffer.amount : 0
  const leaving = hqLeaving(b)
  return { location, perSqft, rent, moveIn, moving, leaving, incentive, total: moveIn + moving + leaving }
}

export function hqProblem(s: GameState, b: Business | undefined, cityId: string, grade: OfficeGrade, sqft: number, term: number): string | null {
  if (!b || !b.ceo) return 'Only the CEO can move the head office'
  if (!CITIES[cityId]) return 'Pick a city'
  const q = hqQuote(s, b, cityId, grade, sqft, term)
  if (!OFFICE_GRADES[grade].places.includes(q.location as 'downtown')) return `No ${OFFICE_GRADES[grade].name} space there`
  if (!HQ_SIZES.some((x) => x.sqft === sqft) || !(LEASE_TERMS as readonly number[]).includes(term)) return 'Not offered'
  if (cashFor(s, b) < q.total) return `The company needs ${fmtMoney(q.total)} in cash`
  return null
}

function settleMove(g: GameState, x: Business, cityId: string, incentive: number) {
  for (const p of g.properties) {
    if (suitesFor(p, x.id)) setSuites(p, x.id, 0)
    if (p.sky?.pledges) p.sky.pledges = p.sky.pledges.filter((u) => u.businessId !== x.id)
  }
  // The company's own head office building stays as a second office.
  for (const y of x.buildings ?? []) if (y.role === 'hq') y.role = 'office'
  x.hq = { city: cityId }
  if (incentive) {
    x.cash += incentive
    x.hqOffer = undefined
  }
}

export function leaseHq(s: GameState, rng: Rng, id: string, cityId: string, grade: OfficeGrade, sqft: number, term: number): Outcome | null {
  const b = s.businesses.find((x) => x.id === id)
  if (hqProblem(s, b, cityId, grade, sqft, term)) return null
  const q = hqQuote(s, b!, cityId, grade, sqft, term)
  const lease: OfficeLease = { address: streetAddress(rng), location: q.location as OfficeLease['location'], city: cityId, sqft, grade, rentPerSqft: q.perSqft, term, yearsLeft: term }
  const city = CITIES[cityId]
  return {
    text:
      `${b!.name} signed a ${term}-year lease on ${sqft.toLocaleString('en-US')} sq ft of ${OFFICE_GRADES[grade].name} space at ${lease.address}, ${city.label}, for ${fmtMoney(q.rent)} a year.` +
      (q.moving ? ` Moving staff there cost ${fmtMoney(q.moving)}.` : '') +
      (q.incentive ? ` ${city.state ? `The state` : 'The government'} paid ${fmtMoney(q.incentive)} in incentives for the move.` : ''),
    tone: 'good',
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === id)!
      x.cash -= q.total
      settleMove(g, x, cityId, q.incentive)
      x.hq!.lease = lease
    },
  }
}

export function ownHqProblem(s: GameState, b: Business | undefined, p: Property | undefined, suites: number): string | null {
  if (!b || !b.ceo) return 'Only the CEO can move the head office'
  if (!p || p.kind !== 'office' || p.build || (p.sky && p.sky.stage !== 'open') || myShare(p) <= 0) return 'Pick an office building you own'
  const free = p.units - (p.selfUse ?? 0) - (companySuites(p) - suitesFor(p, b.id)) - anchorFloors(p)
  if (suites < 1 || suites > free || !Number.isInteger(suites)) return `Only ${free} suites are free`
  if (suitesFor(p, b.id) === suites) return 'Already there'
  const moving = p.city && p.city !== headquarters(s, b).city ? relocationCost(b) : 0
  if (cashFor(s, b) < moving + hqLeaving(b)) return `The company needs ${fmtMoney(moving + hqLeaving(b))} in cash`
  return null
}

/** Moves the head office into suites of a building you own. The company pays you market rent. */
export function moveHqToOwn(s: GameState, id: string, propertyId: string, suites: number): Outcome | null {
  const b = s.businesses.find((x) => x.id === id)
  const p = s.properties.find((x) => x.id === propertyId)
  if (ownHqProblem(s, b, p, suites)) return null
  const city = p!.city ?? residenceOf(s).city
  const moving = city !== headquarters(s, b!).city ? relocationCost(b!) : 0
  const leaving = hqLeaving(b!)
  const incentive = b!.hqOffer && b!.hqOffer.city === city && b!.hqOffer.until >= s.character.age ? b!.hqOffer.amount : 0
  const whole = suites >= p!.units
  return {
    text: `${b!.name} moved its head office into ${whole ? 'your whole building' : `${suites} suites of your building`} at ${p!.address}. It pays you ${fmtMoney(askingRent(p!) * suites)} a year in rent.${moving ? ` Moving staff cost ${fmtMoney(moving)}.` : ''}${incentive ? ` Incentives of ${fmtMoney(incentive)} came with the move.` : ''}`,
    tone: 'good',
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === id)!
      x.cash -= moving + leaving
      settleMove(g, x, city, incentive)
      const q = g.properties.find((y) => y.id === propertyId)!
      setSuites(q, id, 0, true)
      setSuites(q, id, suites)
      q.occupied = Math.min(q.occupied, q.units - companySuites(q) - (q.selfUse ?? 0))
    },
  }
}

/** Rent the company pays for its head office this year. */
export const hqRent = (s: GameState, b: Business) => headquarters(s, b).rent

/** Yearly: counts down the lease, renews it, and now and then a state courts the company. */
export function hqTick(s: GameState, b: Business, rng: Rng) {
  syncRegions(s, b)
  const l = b.hq?.lease
  if (l) {
    l.yearsLeft -= 1
    if (l.yearsLeft <= 0) {
      l.rentPerSqft = Math.round(officeRent(l.location, l.grade, l.city, s.market.index) * (TERM_DISCOUNT[l.term] ?? 1) * 100) / 100
      l.yearsLeft = l.term
      addLog(s, `${b.name}'s head office lease renewed for ${l.term} years at $${l.rentPerSqft.toFixed(2)} a square foot.`, 'neutral')
    }
  }
  if (b.hqOffer && b.hqOffer.until < s.character.age) b.hqOffer = undefined
  if (!b.hqOffer && b.lastYear.revenue >= 250e6 && rng.chance(0.2)) {
    const here = CITIES[headquarters(s, b).city]
    const options = CITY_IDS.filter((id) => CITIES[id].country === 'us' && CITIES[id].size === 'metro' && CITIES[id].state !== here?.state)
    const city = CITIES[rng.pick(options)]
    const amount = Math.round(Math.min(750e6, b.lastYear.revenue * 0.01 * (0.5 + rng.next())) / 1e6) * 1e6
    b.hqOffer = { city: city.id, amount, until: s.character.age + 1 }
    const state = US_STATES.find((x) => x.abbr === city.state)?.name ?? city.name
    mail(
      s,
      `${state} Economic Development`,
      `${fmtMoney(amount)} to move ${b.name} to ${city.name}`,
      `${state} would like ${b.name}'s headquarters in ${city.name}. Move it there before your next birthday and the state pays ${fmtMoney(amount)} in tax credits and grants. Open the company's HQ & locations tab to move.`,
      'good',
    )
  }
}

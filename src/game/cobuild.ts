import { bookJob, builderCut } from './perks'
// Buildings a company builds and owns itself, the way Apple owns Apple Park and Microsoft owns Redmond.
// The company pays from its own cash, owns the building outright and pays no rent, only upkeep. The building
// is on the company's books and adds to what it's worth. It can be the head office or a second office.

import { CAMPUS_AMENITIES, CAMPUS_SIZES, campusBuildCost, campusLandCost, type CampusAmenity, type CampusSite, type CampusSize } from './campus'
import { headquarters, hqLeaving, hqNeed, relocationCost } from './hq'
import { CITIES, priceFactor } from './places'
import { LOCATIONS, landFactor } from './realestate'
import { SKY_TIERS, type SkyTier } from './skyscraper'
import { setSuites, suitesFor } from './tenancy'
import type { Business, GameState, Outcome } from './types'
import { addLog, fmtMoney, newId } from './util'
import type { Rng } from './rng'
import { cashFor } from './divisions'

export type CoKind = CampusSize | SkyTier
export type CoRole = 'hq' | 'office'

export interface CoBuilding {
  id: string
  name: string
  city: string
  kind: CoKind
  amenities: CampusAmenity[]
  sqft: number
  /** Years left to build; 0 once it's open. */
  yearsLeft: number
  cost: number
  value: number
  role: CoRole
  /** Your age when it opened. */
  opened?: number
}

export const isTower = (k: CoKind): k is SkyTier => k in SKY_TIERS
export const coKindName = (k: CoKind) => (isTower(k) ? SKY_TIERS[k].name : CAMPUS_SIZES[k].name)
const sqftOf = (k: CoKind) => (isTower(k) ? SKY_TIERS[k].sqft : CAMPUS_SIZES[k].sqft)
const yearsOf = (k: CoKind) => (isTower(k) ? SKY_TIERS[k].years : CAMPUS_SIZES[k].years)
const roundTo = (n: number, step: number) => Math.round(n / step) * step

/** Property tax, insurance, cleaning, security and repairs: about 2% of the building's value a year. */
export const UPKEEP = 0.02

export interface CoPlan {
  businessId: string
  kind: CoKind
  cityId: string
  /** Campuses only. */
  site?: CampusSite
  amenities: CampusAmenity[]
  role: CoRole
}

/** Land and buildings. Towers go downtown on a small lot; campuses go on big cheap tracts. */
const buyerOf = (s: GameState, c: CoPlan) => s.businesses.find((x) => x.id === c.businessId)

export function coQuote(s: GameState, c: CoPlan) {
  if (isTower(c.kind)) {
    const t = SKY_TIERS[c.kind]
    const build = roundTo(
      t.sqft * t.costPerSqft * priceFactor(c.cityId) ** 0.8 * (s.market.index / 100) * (1 + c.amenities.reduce((a, x) => a + CAMPUS_AMENITIES[x].cost, 0) * 0.5) * builderCut(s, buyerOf(s, c)),
      1_000_000,
    )
    const land = roundTo(t.acres * LOCATIONS.downtown.land.commercial * landFactor(c.cityId, 'downtown') * (s.market.index / 100), 100_000)
    return { build, land, total: build + land }
  }
  const build = campusBuildCost(s, c.cityId, c.kind, c.amenities, buyerOf(s, c))
  const land = campusLandCost(s, c.cityId, c.site ?? 'suburbs', c.kind)
  return { build, land, total: build + land }
}

export const coBuildings = (b: Business) => b.buildings ?? []
const open = (b: Business) => coBuildings(b).filter((x) => !x.yearsLeft)
/** The company's own building it runs as its head office. */
export const coHq = (b: Business) => open(b).find((x) => x.role === 'hq')
/** Its own buildings used as second offices. */
export const coOffices = (b: Business) => open(b).filter((x) => x.role === 'office')
export const coValue = (b: Business) => coBuildings(b).reduce((a, x) => a + x.value, 0)
export const coUpkeep = (x: CoBuilding) => Math.round(x.value * UPKEEP)

/** Head office prestige points from the company's own building. */
export function coPrestige(x: CoBuilding) {
  const amen = x.amenities.reduce((a, m) => a + CAMPUS_AMENITIES[m].prestige, 0)
  return isTower(x.kind) ? (x.kind === 'supertall' ? 4 : 3) + Math.min(2, amen) : 2 + amen
}

/** People work better on a good campus. */
export const coLift = (x: CoBuilding) => (isTower(x.kind) ? 0.005 : 0.01) + x.amenities.length * 0.004

export function coProblem(s: GameState, c: CoPlan): string | null {
  const b = s.businesses.find((x) => x.id === c.businessId)
  if (!b || !b.ceo) return 'Only for a company you run'
  // Several can go up at once, but only one of them can be the new head office.
  if (c.role === 'hq' && coBuildings(b).some((x) => x.yearsLeft > 0 && x.role === 'hq')) return `${b.name} already has a new head office going up. Make this one a second office.`
  const city = CITIES[c.cityId]
  if (!city) return 'Pick a city'
  if (isTower(c.kind)) {
    const t = SKY_TIERS[c.kind]
    if (t.metroOnly ? city.size !== 'metro' : city.size === 'town') return t.metroOnly ? 'Only in big cities' : 'Not in small towns'
    if (priceFactor(c.cityId) < t.minPrice) return `Rents here are too low for a ${t.name.toLowerCase()}`
  } else if (c.site === 'small_town' ? city.size !== 'town' : city.size === 'town' && c.site === 'suburbs') return c.site === 'small_town' ? 'Only in small towns' : 'No suburbs there'
  const q = coQuote(s, c)
  if (cashFor(s, b) < q.total) return `${b.name} needs ${fmtMoney(q.total)} in cash`
  return null
}

/** The company breaks ground on its own campus or tower, paid in cash. */
export function buildCo(s: GameState, rng: Rng, c: CoPlan): Outcome | null {
  if (coProblem(s, c)) return null
  const b = s.businesses.find((x) => x.id === c.businessId)!
  const q = coQuote(s, c)
  const tower = isTower(c.kind)
  const base = tower ? `${b.name} Tower` : `${b.name} ${c.kind === 'office_park' ? 'Park' : 'Campus'}`
  const taken = coBuildings(b).filter((x) => x.name.startsWith(base)).length
  const name = taken ? `${base} ${['II', 'III', 'IV', 'V'][taken - 1] ?? taken + 1}` : base
  const city = CITIES[c.cityId]
  const years = yearsOf(c.kind)
  void rng
  return {
    text: `${b.name} broke ground on ${name}, its own ${coKindName(c.kind).toLowerCase()} in ${city.label}: ${sqftOf(c.kind).toLocaleString('en-US')} sq ft for ${fmtMoney(q.total)} of the company's cash (land ${fmtMoney(q.land)}). It opens in about ${years} years as ${c.role === 'hq' ? 'the head office' : 'a second office'}. The company owns it, so there's no rent, only upkeep.`,
    tone: 'good',
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === b.id)!
      x.cash -= q.total
      x.period.capex += q.total
      bookJob(g, 'construction', q.build, `${name} for ${b.name}`, years, b.id)
      x.buildings = [
        ...coBuildings(x),
        { id: newId(g, 'cob'), name, city: c.cityId, kind: c.kind, amenities: c.amenities, sqft: sqftOf(c.kind), yearsLeft: years, cost: q.total, value: q.land, role: c.role },
      ]
    },
  }
}

/** Makes an open building the head office, or a second office. The old head office building becomes an office. */
export function setCoRole(s: GameState, businessId: string, id: string, role: CoRole): Outcome | null {
  const b = s.businesses.find((x) => x.id === businessId)
  const x = b && open(b).find((y) => y.id === id)
  if (!b || !b.ceo || !x || x.role === role) return null
  // To stop using a building as the head office, move the head office somewhere else.
  if (role === 'office') return null
  const moving = x.city !== headquarters(s, b).city ? relocationCost(b) : 0
  const leaving = hqLeaving(b)
  if (cashFor(s, b) < moving + leaving) return null
  return {
    text: `${b.name} moved its head office into ${x.name}.${moving ? ` Moving staff cost ${fmtMoney(moving)}.` : ''}${leaving ? ` Breaking the old lease cost ${fmtMoney(leaving)}.` : ''}`,
    tone: 'good',
    apply: (g) => makeHq(g, g.businesses.find((y) => y.id === businessId)!, id, moving + leaving),
  }
}

function makeHq(g: GameState, b: Business, id: string, cost: number) {
  const x = coBuildings(b).find((y) => y.id === id)!
  b.cash -= cost
  for (const p of g.properties) if (suitesFor(p, b.id)) setSuites(p, b.id, 0)
  for (const y of coBuildings(b)) if (y.role === 'hq' && y.id !== id) y.role = 'office'
  x.role = 'hq'
  b.hq = { city: x.city }
}

/** Sells a building the company owns. The head office can't be sold out from under the staff. */
export function sellCo(s: GameState, businessId: string, id: string): Outcome | null {
  const b = s.businesses.find((x) => x.id === businessId)
  const x = b && coBuildings(b).find((y) => y.id === id)
  if (!b || !b.ceo || !x || x.yearsLeft || x.role === 'hq') return null
  const price = Math.round(x.value * 0.95)
  return {
    text: `${b.name} sold ${x.name} for ${fmtMoney(price)}.`,
    tone: 'neutral',
    apply: (g) => {
      const y = g.businesses.find((z) => z.id === businessId)!
      y.cash += price
      y.period.capex -= price
      y.buildings = coBuildings(y).filter((z) => z.id !== id)
    },
  }
}

/** Yearly: construction, opening day, and what the buildings are worth. */
export function coTick(s: GameState, b: Business, rng: Rng) {
  for (const x of coBuildings(b)) {
    if (x.yearsLeft) {
      if (rng.chance(0.08)) {
        addLog(s, `Permits and contractors held up ${x.name} another year.`, 'bad')
        continue
      }
      x.yearsLeft -= 1
      if (x.yearsLeft) continue
      x.value = Math.round(x.value + (x.cost - x.value) * 1.05)
      x.opened = s.character.age
      s.renown.fame = Math.min(100, s.renown.fame + (x.sqft >= 2_500_000 ? 4 : 2))
      if (x.amenities.includes('green')) s.renown.image = Math.min(100, s.renown.image + 2)
      if (x.role === 'hq') {
        const cost = (x.city !== headquarters(s, b).city ? relocationCost(b) : 0) + hqLeaving(b)
        makeHq(s, b, x.id, cost)
        addLog(s, `${x.name} opened, and ${b.name} moved its head office in.`, 'good')
      } else addLog(s, `${x.name} opened as a second office for ${b.name}.`, 'good')
      continue
    }
    x.value = Math.round(x.value * (1 + s.market.change * 0.5 - 0.005))
  }
}

/** How much more room the company's own buildings give than it needs, for the planner. */
export const coRoom = (b: Business, kind: CoKind) => sqftOf(kind) - hqNeed(b)

export type CoAction = ({ type: 'co_build' } & CoPlan) | { type: 'co_role'; businessId: string; id: string; role: CoRole } | { type: 'co_sell'; businessId: string; id: string }
export const CO_TYPES = ['co_build', 'co_role', 'co_sell']

export function coAction(s: GameState, rng: Rng, a: CoAction): Outcome | null {
  if (a.type === 'co_build') {
    const { type: _t, ...plan } = a
    void _t
    return buildCo(s, rng, plan)
  }
  if (a.type === 'co_role') return setCoRole(s, a.businessId, a.id, a.role)
  return sellCo(s, a.businessId, a.id)
}

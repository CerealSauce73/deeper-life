import { bookJob, builderCut } from './perks'
import { CITIES, priceFactor } from './places'
import { BUILT_YEAR, LOCATIONS, appraise, landFactor } from './realestate'
import { officeRent } from './offices'
import type { Rng } from './rng'
import type { GameState, Outcome, Property } from './types'
import { addLog, annuityPayment, clamp, fmtMoney, newId } from './util'
import { COMPANIES, COMPANY_IDS } from './companies'
import { hqNeed, moveHqToOwn } from './hq'
import { openOwnOffice } from './sites'
import { companySuites, usesOf, type CompanyUse } from './tenancy'
import { relOf, worldOf } from './world'

// Skyscrapers: a multi-year project on downtown land in a big city. Approval, groundbreaking,
// construction, lease-up, then a stabilized tower whose value is its income over a cap rate.

export type SkyTier = 'high_rise' | 'skyscraper' | 'supertall'
export type SkyMix = 'office' | 'residential' | 'condo' | 'mixed'
export type SkyUse = 'retail' | 'office' | 'hotel' | 'residential' | 'condo'
export type SkyStage = 'approval' | 'denied' | 'approved' | 'construction' | 'open'

export interface Anchor {
  name: string
  floors: number
  /** Yearly rent per square foot, fixed for the lease. */
  rent: number
  yearsLeft: number
  /** Their name is on the building. */
  naming?: boolean
  /** A real company from the stock market. */
  companyId?: string
  /** What the tower would be called with their name on it. */
  brand?: string
}

export interface AnchorOffer extends Anchor {
  /** Extra yearly rent they pay for their name on top. */
  namingFee?: number
  /** What you have already asked them for. */
  asked?: SkyAsk[]
  /** They said no once and won't budge on anything else. */
  firm?: boolean
}

export type SkyAsk = 'no_name' | 'more_rent' | 'bigger_fee'
export const SKY_ASKS: Record<SkyAsk, string> = {
  no_name: 'Lease without the name',
  more_rent: 'Ask for 6% more rent',
  bigger_fee: 'Ask 50% more for the name',
}

export interface Skyscraper {
  name: string
  tier: SkyTier
  mix: SkyMix
  floors: number
  sqft: number
  stage: SkyStage
  /** Years in the current stage, or left in construction. */
  years: number
  cost: number
  /** Public plaza at street level: better odds at the zoning board. */
  plaza?: boolean
  /** Floors at the top kept as your own penthouse. */
  penthouse: number
  /** Floors by use. Penthouse floors are not counted here. */
  uses: Partial<Record<SkyUse, number>>
  anchors: Anchor[]
  offers: AnchorOffer[]
  /** Share of the rest of the office and retail space leased to small tenants. */
  smallOcc: number
  resOcc: number
  hotelOcc: number
  condosLeft: number
  /** Last year's numbers. */
  last?: { gross: number; noi: number; condoSales: number }
  partner?: boolean
  /** Paid to rush this year: no strike can delay it. */
  rushed?: boolean
  /** Going office rent per square foot at the last birthday. */
  officeRent?: number
  /** Your companies promised floors here: they move their head office in when it opens. */
  pledges?: CompanyUse[]
  /** Built as the head office tower of one of your companies, with its name on it. */
  builtFor?: string
}

export const SKY_TIERS: Record<
  SkyTier,
  {
    name: string
    floors: number
    sqft: number
    costPerSqft: number
    years: number
    acres: number
    grade: number
    minPrice: number
    metroOnly: boolean
  }
> = {
  high_rise: {
    name: 'High-rise',
    floors: 32,
    sqft: 600_000,
    costPerSqft: 400,
    years: 3,
    acres: 1,
    grade: 1,
    minPrice: 0.75,
    metroOnly: false,
  },
  skyscraper: {
    name: 'Skyscraper',
    floors: 55,
    sqft: 1_200_000,
    costPerSqft: 485,
    years: 4,
    acres: 1.5,
    grade: 1.15,
    minPrice: 0.85,
    metroOnly: true,
  },
  supertall: {
    name: 'Supertall',
    floors: 90,
    sqft: 2_500_000,
    costPerSqft: 645,
    years: 5,
    acres: 2,
    grade: 1.5,
    minPrice: 1.5,
    metroOnly: true,
  },
}

export const SKY_MIXES: Record<SkyMix, { name: string; blurb: string; uses: Partial<Record<SkyUse, number>> }> = {
  office: {
    name: 'Office tower',
    blurb: 'Floors of offices over a lobby with shops. Big companies sign long leases.',
    uses: { retail: 0.05, office: 0.95 },
  },
  residential: {
    name: 'Luxury rentals',
    blurb: 'High-end apartments for rent, with a doorman and amenities.',
    uses: { retail: 0.05, residential: 0.95 },
  },
  condo: {
    name: 'Condo tower',
    blurb: 'Sell the apartments one by one as they finish. Fast money, nothing left to rent.',
    uses: { retail: 0.05, condo: 0.95 },
  },
  mixed: {
    name: 'Mixed use',
    blurb: 'Shops, offices, a hotel and apartments on top, the way the biggest towers are built.',
    uses: { retail: 0.05, office: 0.45, hotel: 0.2, residential: 0.3 },
  },
}

export const USE_NAMES: Record<SkyUse, string> = {
  retail: 'Shops',
  office: 'Offices',
  hotel: 'Hotel',
  residential: 'Apartments',
  condo: 'Condos',
}

/** What each use keeps after running costs, and the cap rate buyers value its income at. */
const USE_ECON: Record<SkyUse, { margin: number; cap: number }> = {
  retail: { margin: 0.85, cap: 0.065 },
  office: { margin: 0.6, cap: 0.06 },
  hotel: { margin: 0.3, cap: 0.07 },
  residential: { margin: 0.65, cap: 0.05 },
  condo: { margin: 1, cap: 1 },
}
/** Entitlement: lawyers, studies and fees to apply. */
const APPROVAL_FEE = 0.01
const PLAZA_COST = 0.02
const LOAN = { share: 0.65, rate: 0.065, years: 25 }
/** A pension fund puts in most of the equity for half the tower. */
const PARTNER = { covers: 0.7, share: 0.5 }
const PRELEASE_NEEDED = 0.3

const OFFICE_TENANTS = [
  'Halcyon Bank',
  'Vireo Software',
  'Marlow & Pike LLP',
  'Northstar Insurance',
  'Atlas Media Group',
  'Kestrel Pharmaceuticals',
  'Crestline Consulting',
  'Bluewater Capital',
  'Orchid Health',
  'Granite Telecom',
  'Sable Energy',
  'Pioneer Aerospace',
  'Lumen Advertising',
  'Copperfield Partners',
]
const OWN_NAMES = ['One Meridian', 'The Spire', 'Centrepoint Tower', 'Halston Tower', 'Arcadia Tower', 'The Beacon', 'Monarch Tower', 'Summit Plaza']

/** Like clamp, without rounding to a whole number: for shares and odds. */
const within = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const roundTo = (n: number, step: number) => Math.round(n / step) * step
export const floorSqft = (k: Skyscraper) => Math.round(k.sqft / k.floors)

/** Where skyscrapers can go up, and which tiers. */
export function skyProblem(s: GameState, p: Property, tier: SkyTier): string | null {
  const t = SKY_TIERS[tier]
  const city = p.city ? CITIES[p.city] : undefined
  if (p.kind !== 'land' || p.build || p.sky || p.campus) return 'Needs empty land'
  if (p.location !== 'downtown') return 'Only downtown'
  if (p.zoning !== 'commercial') return 'Needs commercial zoning'
  if (!city || (t.metroOnly ? city.size !== 'metro' : city.size === 'town')) return t.metroOnly ? 'Only in big cities' : 'Not in small towns'
  if (priceFactor(p.city) < t.minPrice) return `Rents here are too low for a ${t.name.toLowerCase()}`
  if (s.character.age < 18) return 'You need to be 18'
  return null
}

/** Air rights from neighbors stand in for land you don't have: about 60% of what the land would cost. */
export function airRights(p: Property, tier: SkyTier) {
  const short = Math.max(0, SKY_TIERS[tier].acres - p.acres)
  const perAcre = p.acres > 0 ? p.value / p.acres : 0
  return {
    acres: Math.round(short * 100) / 100,
    cost: roundTo(short * perAcre * 0.6, 10_000),
  }
}

export function skyCost(s: GameState, p: Property, tier: SkyTier) {
  const t = SKY_TIERS[tier]
  return roundTo(t.sqft * t.costPerSqft * priceFactor(p.city) ** 0.8 * (s.market.index / 100) * builderCut(s), 1_000_000)
}

/** Splits the floors by use, keeping penthouse floors at the top. */
function floorPlan(tier: SkyTier, mix: SkyMix, penthouse: number) {
  const floors = SKY_TIERS[tier].floors
  const usable = floors - penthouse
  const uses: Partial<Record<SkyUse, number>> = {}
  let left = usable
  const entries = Object.entries(SKY_MIXES[mix].uses) as [SkyUse, number][]
  entries.forEach(([use, share], i) => {
    const n = i === entries.length - 1 ? left : Math.max(1, Math.round(usable * share))
    uses[use] = n
    left -= n
  })
  return uses
}

// ---------- Money ----------

/** Yearly rent per square foot for each use, at full price. */
export function marketRents(s: GameState, p: Property, tier: SkyTier) {
  const pf = priceFactor(p.city)
  const loc = LOCATIONS[p.location]
  const grade = SKY_TIERS[tier].grade
  return {
    office: Math.round(officeRent(p.location, 'class_a', p.city, s.market.index) * grade * 100) / 100,
    retail: Math.round(70 * pf * (s.market.index / 100)),
    residential: Math.round(loc.pricePerSqft * pf * 0.065 * 1.1 * grade * (s.market.index / 100)),
    /** Per room per night. */
    hotel: Math.round(180 * pf ** 0.8 * grade),
    /** Sale price per square foot. */
    condo: Math.round(loc.pricePerSqft * pf * (tier === 'supertall' ? 1.55 : tier === 'skyscraper' ? 1.12 : 0.9) * (s.market.index / 100)),
  }
}

/** A year's numbers for a tower at given occupancies. */
function yearNumbers(s: GameState, p: Property, k: Skyscraper, occ: { small: number; res: number; hotel: number }) {
  const rents = marketRents(s, p, k.tier)
  const fs = floorSqft(k)
  const anchorFloors = k.anchors.reduce((sum, a) => sum + a.floors, 0)
  const own = (p.selfUse ?? 0) + companySuites(p)
  const lines: Record<SkyUse, { gross: number; noi: number; value: number }> = {
    retail: { gross: 0, noi: 0, value: 0 },
    office: { gross: 0, noi: 0, value: 0 },
    hotel: { gross: 0, noi: 0, value: 0 },
    residential: { gross: 0, noi: 0, value: 0 },
    condo: { gross: 0, noi: 0, value: 0 },
  }
  const put = (use: SkyUse, gross: number) => {
    const e = USE_ECON[use]
    lines[use].gross += gross
    lines[use].noi += gross * e.margin
    lines[use].value += (gross * e.margin) / e.cap
  }
  const office = k.uses.office ?? 0
  if (office) {
    put(
      'office',
      k.anchors.reduce((sum, a) => sum + a.floors * fs * a.rent, 0),
    )
    // Your company pays market rent; your own office pays none.
    put('office', companySuites(p) * fs * rents.office)
    put('office', Math.max(0, office - anchorFloors - own) * fs * rents.office * occ.small)
  }
  if (k.uses.retail) put('retail', k.uses.retail * fs * rents.retail * occ.small)
  if (k.uses.residential) put('residential', k.uses.residential * fs * rents.residential * occ.res)
  if (k.uses.hotel) put('hotel', ((k.uses.hotel * fs) / 650) * rents.hotel * 365 * occ.hotel)
  const gross = Object.values(lines).reduce((sum, l) => sum + l.gross, 0)
  const noi = Object.values(lines).reduce((sum, l) => sum + l.noi, 0)
  const condoValue = k.condosLeft * fs * rents.condo
  const value = Object.values(lines).reduce((sum, l) => sum + l.value, 0) + condoValue
  return { lines, gross, noi, value, condoValue, rents }
}

/** What the finished, mostly full tower should look like: for the plan before you build. */
export function skyPlan(s: GameState, p: Property, tier: SkyTier, mix: SkyMix, penthouse: number, plaza = false) {
  const t = SKY_TIERS[tier]
  const cost = skyCost(s, p, tier)
  const air = airRights(p, tier)
  const k = draft(tier, mix, penthouse, cost, 'Plan', plaza)
  k.condosLeft = k.uses.condo ?? 0
  const stable = yearNumbers(s, p, k, { small: 0.9, res: 0.95, hotel: 0.75 })
  const condoSales = (k.uses.condo ?? 0) * floorSqft(k) * stable.rents.condo
  const fees = Math.round(cost * (APPROVAL_FEE + (plaza ? PLAZA_COST : 0)))
  const total = cost + air.cost + fees
  const value = stable.value - stable.condoValue
  const penthouseValue = penthouse ? appraise(penthouseHome(p, k), s.market.index) : 0
  return {
    tier: t,
    cost,
    air,
    fees,
    total,
    lines: stable.lines,
    rents: stable.rents,
    gross: stable.gross,
    noi: stable.noi,
    value,
    condoSales,
    penthouseValue,
    /** Profit once it's built and leased: value plus condo sales plus your penthouse, less all costs and the land. */
    profit: value + condoSales + penthouseValue - total - p.value,
    yieldOnCost: total ? stable.noi / total : 0,
  }
}

function draft(tier: SkyTier, mix: SkyMix, penthouse: number, cost: number, name: string, plaza: boolean): Skyscraper {
  const t = SKY_TIERS[tier]
  return {
    name,
    tier,
    mix,
    floors: t.floors,
    sqft: t.sqft,
    stage: 'approval',
    years: 0,
    cost,
    plaza: plaza || undefined,
    penthouse,
    uses: floorPlan(tier, mix, penthouse),
    anchors: [],
    offers: [],
    smallOcc: 0,
    resOcc: 0,
    hotelOcc: 0,
    condosLeft: 0,
  }
}

/** Your penthouse: the top floors, as a home of its own. */
function penthouseHome(p: Property, k: Skyscraper): Property {
  const sqft = Math.min(30_000, floorSqft(k) * k.penthouse)
  const tier = k.tier === 'supertall' ? 'landmark' : 'luxury'
  return {
    ...p,
    id: 'penthouse',
    kind: 'home',
    style: 'penthouse',
    label: undefined,
    beds: clamp(Math.round(sqft / 1500), 3, 10),
    baths: clamp(Math.round(sqft / 1500), 3, 10) + 1,
    sqft,
    acres: 0,
    units: 1,
    amenities: ['view', 'rooftop_deck', 'hot_tub', 'doorman', 'home_theater', 'smart_home', 'wine_cellar', 'home_gym'],
    condition: 100,
    zoning: undefined,
    use: 'vacant',
    occupied: 0,
    tower: {
      name: k.name,
      tier,
      floor: k.floors,
      floors: k.floors,
      crown: k.tier === 'supertall' || undefined,
    },
    sky: undefined,
    llc: undefined,
    partner: undefined,
  }
}

// ---------- Actions ----------

export function proposeProblem(s: GameState, p: Property | undefined, tier: SkyTier, plaza: boolean): string | null {
  if (!p) return 'Not yours'
  const why = skyProblem(s, p, tier)
  if (why) return why
  const cost = skyCost(s, p, tier)
  const upfront = Math.round(cost * (APPROVAL_FEE + (plaza ? PLAZA_COST : 0))) + airRights(p, tier).cost
  if (s.money < upfront) return `Need ${fmtMoney(upfront)} for the application${airRights(p, tier).cost ? ' and air rights' : ''}`
  return null
}

/** Files plans with the city: pays for the application, any air rights and the plaza design. */
export function proposeTower(
  s: GameState,
  rng: Rng,
  id: string,
  tier: SkyTier,
  mix: SkyMix,
  penthouse: number,
  ownName: boolean,
  plaza: boolean,
  forBusiness?: string,
  asOffice?: boolean,
): Outcome | null {
  const p = s.properties.find((x) => x.id === id)
  if (proposeProblem(s, p, tier, plaza)) return null
  const cost = skyCost(s, p!, tier)
  const air = airRights(p!, tier)
  const fees = Math.round(cost * (APPROVAL_FEE + (plaza ? PLAZA_COST : 0)))
  const owner = forBusiness ? s.businesses.find((b) => b.id === forBusiness && b.ceo) : undefined
  if (forBusiness && (!owner || mix === 'residential' || mix === 'condo')) return null
  const base = owner ? `${owner.name} Tower` : ownName ? `${s.character.lastName} Tower` : rng.pick(OWN_NAMES)
  const taken = s.properties.filter((x) => x.sky?.name.startsWith(base)).length
  const name = taken ? `${base} ${['II', 'III', 'IV', 'V', 'VI'][taken - 1] ?? taken + 1}` : base
  const k = draft(tier, mix, clamp(Math.round(penthouse), 0, 3), cost, name, plaza)
  if (owner) {
    // The company takes the floors it needs (you can change that later), and the rest is leased out.
    // As a second office it takes about a third of what a head office would.
    const office = k.uses.office ?? 0
    k.builtFor = owner.id
    const floors = Math.max(1, Math.min(office, Math.ceil((hqNeed(owner) * (asOffice ? 0.35 : 1)) / floorSqft(k))))
    k.pledges = [asOffice ? { businessId: owner.id, suites: floors, office: true } : { businessId: owner.id, suites: floors }]
  }
  return {
    text: `You filed plans for ${name}${owner ? (asOffice ? `, a second office for ${owner.name}` : `, the new head office of ${owner.name}`) : ''}, a ${SKY_TIERS[tier].floors}-story ${SKY_MIXES[mix].name.toLowerCase()} at ${p!.address}, and paid ${fmtMoney(fees)} for the application${air.cost ? ` and ${fmtMoney(air.cost)} for ${air.acres} acres of air rights` : ''}. The zoning board will decide over the next few years.`,
    tone: 'good',
    money: -(fees + air.cost),
    apply: (g) => {
      const q = g.properties.find((x) => x.id === id)!
      q.sky = k
      q.label = name
      q.value += air.cost
      // Every tower sits in its own LLC.
      if (!q.llc) q.llc = { name: `${name} LLC`, formed: g.character.age }
    },
  }
}

export function reapply(s: GameState, id: string): Outcome | null {
  const p = s.properties.find((x) => x.id === id)
  const k = p?.sky
  if (!k || k.stage !== 'denied') return null
  const fee = Math.round(k.cost * APPROVAL_FEE * 0.5)
  if (s.money < fee) return null
  return {
    text: `You revised the plans for ${k.name} and applied again for ${fmtMoney(fee)}.`,
    tone: 'neutral',
    money: -fee,
    apply: (g) => {
      const q = g.properties.find((x) => x.id === id)!.sky!
      q.stage = 'approval'
      q.years = 0
    },
  }
}

export function abandonTower(s: GameState, id: string): Outcome | null {
  const p = s.properties.find((x) => x.id === id)
  if (!p?.sky || p.sky.stage === 'construction' || p.sky.stage === 'open') return null
  return {
    text: `You dropped the plans for ${p.sky.name}. The land is still yours.`,
    tone: 'neutral',
    apply: (g) => {
      const q = g.properties.find((x) => x.id === id)!
      q.sky = undefined
      q.label = undefined
    },
  }
}

export type SkyFinancing = 'cash' | 'loan' | 'partner'

/** Share of office space signed before construction. */
export function preleased(k: Skyscraper) {
  const office = k.uses.office ?? 0
  return office ? (k.anchors.reduce((sum, a) => sum + a.floors, 0) + pledgedFloors(k)) / office : 1
}
export const pledgedFloors = (k: Skyscraper) => (k.pledges ?? []).reduce((sum, u) => sum + u.suites, 0)

/** Office floors nobody has taken or promised yet. */
export function freeFloors(p: Property) {
  const k = p.sky!
  return Math.max(0, (k.uses.office ?? 0) - anchorFloors(p) - pledgedFloors(k) - (p.selfUse ?? 0) - companySuites(p))
}

/**
 * Head offices of your companies make the tower an address: other firms follow them in.
 * Each adds a few points of occupancy, a big company more.
 */
export function hqDraw(s: GameState, p: Property) {
  const ids = [...usesOf(p), ...(p.sky?.pledges ?? [])].map((u) => u.businessId)
  let draw = 0
  for (const id of new Set(ids)) {
    const b = s.businesses.find((x) => x.id === id)
    if (b) draw += b.lastYear.revenue >= 1e9 ? 0.05 : 0.03
  }
  return Math.min(0.1, draw)
}
/** Lenders want tenants signed before they fund an office tower. */
export const needsPrelease = (k: Skyscraper) => (k.uses.office ?? 0) / Math.max(1, k.floors) >= 0.4

export function equityNeeded(k: Skyscraper, f: SkyFinancing) {
  const equity = f === 'cash' ? k.cost : k.cost * (1 - LOAN.share)
  return Math.round(f === 'partner' ? equity * (1 - PARTNER.covers) : equity)
}

export function groundbreakProblem(s: GameState, p: Property | undefined, f: SkyFinancing): string | null {
  const k = p?.sky
  if (!k || k.stage !== 'approved') return 'Needs approval first'
  if (f !== 'cash' && needsPrelease(k) && preleased(k) < PRELEASE_NEEDED) return `Lenders want ${Math.round(PRELEASE_NEEDED * 100)}% of the offices pre-leased (now ${Math.round(preleased(k) * 100)}%)`
  if (f === 'partner' && p!.partner) return 'Already has a partner'
  if (s.money < equityNeeded(k, f)) return `Need ${fmtMoney(equityNeeded(k, f))}`
  return null
}

export function breakGround(s: GameState, id: string, f: SkyFinancing): Outcome | null {
  const p = s.properties.find((x) => x.id === id)
  if (groundbreakProblem(s, p, f)) return null
  const k = p!.sky!
  const own = equityNeeded(k, f)
  const loan = f === 'cash' ? 0 : Math.round(k.cost * LOAN.share)
  return {
    text: `You broke ground on ${k.name}. You put in ${fmtMoney(own)}${loan ? `, the bank lends ${fmtMoney(loan)}` : ''}${f === 'partner' ? `, and Summit Pension Trust covers most of the rest for ${PARTNER.share * 100}% of the tower` : ''}. It takes about ${SKY_TIERS[k.tier].years} years.`,
    tone: 'good',
    money: -own,
    stats: { happiness: 6 },
    apply: (g) => {
      const q = g.properties.find((x) => x.id === id)!
      const t = q.sky!
      bookJob(g, 'construction', k.cost, k.name, SKY_TIERS[t.tier].years)
      t.stage = 'construction'
      t.years = SKY_TIERS[t.tier].years
      t.partner = f === 'partner' || undefined
      if (f === 'partner')
        q.partner = {
          name: 'Summit Pension Trust',
          kind: 'investor',
          share: PARTNER.share,
          invested: Math.round(k.cost * (1 - LOAN.share) * PARTNER.covers),
        }
      if (loan)
        g.loans.push({
          id: newId(g, 'loan'),
          kind: 'construction',
          propertyId: id,
          balance: loan,
          rate: LOAN.rate,
          payment: 0,
        })
    },
  }
}

/** Signs a big tenant from this year's offers. */
export function signAnchor(s: GameState, id: string, index: number): Outcome | null {
  const p = s.properties.find((x) => x.id === id)
  const k = p?.sky
  const o = k?.offers[index]
  if (!k || !o) return null
  const free = freeFloors(p!)
  if (o.floors > free) return null
  return {
    text: `${o.name} signed a ${o.yearsLeft}-year lease on ${o.floors} floors of ${k.name} at $${o.rent.toFixed(2)} a square foot${o.naming ? `, and the tower takes their name` : ''}.`,
    tone: 'good',
    apply: (g) => {
      const t = g.properties.find((x) => x.id === id)!.sky!
      const rent = o.rent + (o.namingFee ? o.namingFee / Math.max(1, o.floors * floorSqft(t)) : 0)
      t.anchors.push({
        name: o.name,
        floors: o.floors,
        rent: Math.round(rent * 100) / 100,
        yearsLeft: o.yearsLeft,
        naming: o.naming,
        companyId: o.companyId,
        brand: o.brand,
      })
      t.offers.splice(index, 1)
      if (o.companyId) {
        const w = worldOf(g)
        w.goodwill[o.companyId] = Math.min(60, (w.goodwill[o.companyId] ?? 0) + (o.naming ? 6 : 3))
      }
      if (o.naming) {
        t.name = o.brand ?? `${o.name.split(' ')[0]} Tower`
        g.properties.find((x) => x.id === id)!.label = t.name
        for (const a of t.anchors) if (a !== t.anchors[t.anchors.length - 1]) a.naming = undefined
      }
    },
  }
}

/** Their odds of saying yes to an ask: a grander tower and a fuller one give you leverage. */
export function haggleOdds(s: GameState, p: Property, o: AnchorOffer, ask: SkyAsk) {
  const k = p.sky!
  let odds = ask === 'no_name' ? 0.55 - Math.max(0, o.floors - 10) * 0.015 : ask === 'more_rent' ? 0.45 : 0.4
  odds += k.tier === 'supertall' ? 0.12 : k.tier === 'skyscraper' ? 0.06 : 0
  odds += within((preleased(k) - 0.3) * 0.3, -0.05, 0.15)
  odds += s.renown.fame / 600
  if (o.companyId) odds += (relOf(s, o.companyId) - 30) / 300
  if (usesOf(p).length || k.pledges?.length) odds += 0.04
  return within(odds, 0.1, 0.9)
}

export function haggleProblem(p: Property | undefined, index: number, ask: SkyAsk): string | null {
  const o = p?.sky?.offers[index]
  if (!o) return 'That offer is gone'
  if (o.firm) return 'They won’t budge'
  if (o.asked?.includes(ask)) return 'Already asked'
  if ((ask === 'no_name' || ask === 'bigger_fee') && !o.naming) return 'They aren’t asking for the name'
  return null
}

/** Pushes back on an offer: lease without the name, more rent, or more for the name. They may walk. */
export function haggleAnchor(s: GameState, rng: Rng, id: string, index: number, ask: SkyAsk): Outcome | null {
  const p = s.properties.find((x) => x.id === id)
  if (haggleProblem(p, index, ask)) return null
  const k = p!.sky!
  const o = k.offers[index]
  const yes = rng.chance(haggleOdds(s, p!, o, ask))
  const walk = !yes && rng.chance(ask === 'no_name' ? 0.5 : 0.4)
  const cut = ask === 'no_name' && yes && rng.chance(0.5)
  const update = (g: GameState, f: (x: AnchorOffer) => void) => {
    const t = g.properties.find((x) => x.id === id)!.sky!
    const x = t.offers[index]
    x.asked = [...(x.asked ?? []), ask]
    f(x)
  }
  const goodwill = (g: GameState, n: number) => {
    if (!o.companyId) return
    const w = worldOf(g)
    w.goodwill[o.companyId] = clamp((w.goodwill[o.companyId] ?? 0) + n, -50, 60)
  }
  if (walk)
    return {
      text: `${o.name} wouldn't take that and pulled their offer for ${k.name}.${ask === 'no_name' ? ' Having their name on the skyline was the point for them.' : ''}`,
      tone: 'bad',
      apply: (g) => {
        g.properties.find((x) => x.id === id)!.sky!.offers.splice(index, 1)
        goodwill(g, -2)
      },
    }
  if (!yes)
    return {
      text: `${o.name} said no, but the offer still stands as it was.`,
      tone: 'neutral',
      apply: (g) => update(g, (x) => (x.firm = true)),
    }
  if (ask === 'no_name')
    return {
      text: cut
        ? `${o.name} agreed to lease without their name on the tower if you take 3% off the rent. ${k.name} keeps its name.`
        : `${o.name} agreed to lease without their name on the tower. ${k.name} keeps its name.`,
      tone: 'good',
      apply: (g) =>
        update(g, (x) => {
          x.naming = undefined
          x.namingFee = undefined
          if (cut) x.rent = Math.round(x.rent * 0.97 * 100) / 100
        }),
    }
  if (ask === 'more_rent')
    return {
      text: `${o.name} agreed to pay 6% more, $${(o.rent * 1.06).toFixed(2)} a square foot.`,
      tone: 'good',
      apply: (g) => update(g, (x) => (x.rent = Math.round(x.rent * 1.06 * 100) / 100)),
    }
  return {
    text: `${o.name} agreed to pay ${fmtMoney(roundTo((o.namingFee ?? 0) * 1.5, 100_000))} a year for their name on the tower.`,
    tone: 'good',
    apply: (g) => update(g, (x) => (x.namingFee = roundTo((x.namingFee ?? 0) * 1.5, 100_000))),
  }
}

export function pledgeProblem(s: GameState, p: Property | undefined, businessId: string, floors: number): string | null {
  const b = s.businesses.find((x) => x.id === businessId)
  const k = p?.sky
  if (!b || !b.ceo) return 'Only the CEO can move the head office'
  if (!k || !['approval', 'approved', 'construction'].includes(k.stage)) return 'Only before the tower opens'
  if (!(k.uses.office ?? 0)) return 'The tower has no offices'
  const mine = k.pledges?.find((u) => u.businessId === businessId)?.suites ?? 0
  if (floors === 0) return mine ? null : 'Not pledged'
  const free = freeFloors(p!) + mine
  if (floors < 1 || floors > free || !Number.isInteger(floors)) return `Only ${free} floors are free`
  if (mine === floors) return 'Already pledged'
  return null
}

/** One of your companies promises to take floors when the tower opens. Lenders count it as pre-leased. */
export function pledgeHq(s: GameState, id: string, businessId: string, floors: number): Outcome | null {
  const p = s.properties.find((x) => x.id === id)
  if (pledgeProblem(s, p, businessId, floors)) return null
  const b = s.businesses.find((x) => x.id === businessId)!
  const k = p!.sky!
  return {
    text: floors
      ? `${b.name} signed up to move ${k.pledges?.find((u) => u.businessId === businessId)?.office ? 'a second office' : 'its head office'} into ${floors} floors of ${k.name} when it opens. It will pay market rent, and other firms like to follow a big name in.`
      : `${b.name} dropped its plans to move into ${k.name}.`,
    tone: floors ? 'good' : 'neutral',
    apply: (g) => {
      const t = g.properties.find((x) => x.id === id)!.sky!
      const was = t.pledges?.find((u) => u.businessId === businessId)
      const rest = (t.pledges ?? []).filter((u) => u.businessId !== businessId)
      t.pledges = floors ? [...rest, was?.office ? { businessId, suites: floors, office: true } : { businessId, suites: floors }] : rest.length ? rest : undefined
    },
  }
}

// ---------- Yearly ----------

function offers(s: GameState, p: Property, k: Skyscraper, rng: Rng) {
  k.offers = []
  const office = k.uses.office ?? 0
  const free = freeFloors(p)
  if (free < 3) return
  const market = marketRents(s, p, k.tier).office
  const draw = hqDraw(s, p) > 0
  const n = rng.int(k.stage === 'open' && !draw ? 0 : 1, draw ? 3 : 2)
  for (let i = 0; i < n; i++) {
    const floors = Math.min(free - k.offers.reduce((sum, o) => sum + o.floors, 0), rng.int(3, Math.max(3, Math.min(20, Math.round(office * 0.35)))))
    if (floors < 3) break
    const big = floors >= 10
    const naming = big && !k.builtFor && !k.anchors.some((a) => a.naming) && rng.chance(0.35)
    const taken = (name: string) => k.anchors.some((a) => a.name === name) || k.offers.some((o) => o.name === name)
    // Some are real companies off the stock market, opening a regional office.
    const real = rng.chance(0.4) ? rng.pick(COMPANY_IDS.filter((c) => !taken(COMPANIES[c].name))) : undefined
    const name = real ? COMPANIES[real].name : rng.pick(OFFICE_TENANTS.filter((t) => !taken(t)))
    k.offers.push({
      name,
      companyId: real,
      brand: `${real ? COMPANIES[real].short : name.split(' ')[0]} Tower`,
      floors,
      rent: Math.round(market * (0.82 + rng.next() * 0.16) * 100) / 100,
      yearsLeft: rng.pick([10, 15, 20]),
      naming: naming || undefined,
      namingFee: naming ? roundTo(market * floors * floorSqft(k) * 0.08, 100_000) : undefined,
    })
  }
}

/** Runs every tower for a year. Returns rent income and costs, already in your share. */
export function skyTick(s: GameState, rng: Rng): { income: number; expenses: number } {
  let income = 0
  let expenses = 0
  for (const p of [...s.properties]) {
    const k = p.sky
    if (!k) continue
    const share = 1 - (p.partner?.share ?? 0)
    if (k.stage === 'approval') {
      k.years += 1
      const politics = s.politics.office ? 0.1 : 0
      const odds = 0.4 + (k.plaza ? 0.15 : 0) + politics + (k.years >= 3 ? 1 : 0)
      if (rng.chance(0.08) && k.years < 3) {
        k.stage = 'denied'
        addLog(s, `The zoning board turned down ${k.name}. You can revise the plans and apply again.`, 'bad')
      } else if (rng.chance(odds)) {
        k.stage = 'approved'
        addLog(s, `The city approved ${k.name}. Line up tenants and financing, then break ground.`, 'good')
      } else {
        addLog(s, `${k.name} is still waiting on the zoning board.`, 'neutral')
      }
      offers(s, p, k, rng)
      continue
    }
    if (k.stage === 'approved' || k.stage === 'denied') {
      offers(s, p, k, rng)
      continue
    }
    if (k.stage === 'construction') {
      if (rng.chance(0.15)) {
        const extra = roundTo(k.cost * (0.03 + rng.next() * 0.07), 1_000_000)
        const loan = s.loans.find((l) => l.propertyId === p.id && l.kind === 'construction')
        if (loan) loan.balance += extra
        else expenses += Math.round(extra * share)
        k.cost += extra
        addLog(s, `Construction of ${k.name} ran ${fmtMoney(extra)} over budget.`, 'bad')
      }
      const rushed = k.rushed
      k.rushed = undefined
      if (!rushed && rng.chance(0.08)) {
        addLog(s, `A strike stopped work on ${k.name} for months. It's a year behind.`, 'bad')
      } else {
        k.years -= 1
        if (k.years === 1) addLog(s, `${k.name} topped out: the last beam went up ${k.floors} floors above the street.`, 'good')
      }
      offers(s, p, k, rng)
      if (k.years <= 0) openTower(s, p)
      continue
    }

    // Open: tenants come and go, condos sell, and the tower earns.
    const target = 0.88 + s.market.change * 0.5 + hqDraw(s, p)
    k.smallOcc = within(k.smallOcc + (target - k.smallOcc) * 0.45 + (rng.next() - 0.5) * 0.06, 0.2, 0.98)
    k.resOcc = within(k.resOcc + (0.95 - k.resOcc) * 0.5 + (rng.next() - 0.5) * 0.04, 0.3, 0.99)
    k.hotelOcc = within(k.hotelOcc + (0.75 + s.market.change - k.hotelOcc) * 0.5 + (rng.next() - 0.5) * 0.06, 0.3, 0.92)
    for (const a of [...k.anchors]) {
      a.yearsLeft -= 1
      if (a.yearsLeft > 0) continue
      if (rng.chance(0.7)) {
        a.rent = marketRents(s, p, k.tier).office
        a.yearsLeft = rng.pick([5, 10, 15])
        addLog(s, `${a.name} renewed its lease at ${k.name} for ${a.yearsLeft} years.`, 'good')
      } else {
        k.anchors = k.anchors.filter((x) => x !== a)
        addLog(s, `${a.name} moved out of ${k.name}, leaving ${a.floors} floors to fill.`, 'bad')
      }
    }
    const y = yearNumbers(s, p, k, {
      small: k.smallOcc,
      res: k.resOcc,
      hotel: k.hotelOcc,
    })
    let condoSales = 0
    if (k.condosLeft > 0) {
      const sold = Math.min(k.condosLeft, Math.max(1, Math.round(k.condosLeft * (0.3 + rng.next() * 0.25))))
      condoSales = Math.round(sold * floorSqft(k) * y.rents.condo * 0.94)
      k.condosLeft -= sold
      addLog(s, `${k.name} sold ${sold} floor${sold === 1 ? '' : 's'} of condos for ${fmtMoney(condoSales)}.`, 'good')
    }
    k.last = { gross: Math.round(y.gross), noi: Math.round(y.noi), condoSales }
    k.officeRent = y.rents.office
    income += Math.round((y.gross + condoSales) * share)
    expenses += Math.round((y.gross - y.noi) * share)
    p.value = Math.round(y.value + p.acres * LOCATIONS[p.location].land.commercial * landFactor(p.city, p.location) * (s.market.index / 100))
    offers(s, p, k, rng)
  }
  return { income, expenses }
}

/** The tower opens: the loan becomes a mortgage, the penthouse becomes a home, and leasing starts. */
function openTower(s: GameState, p: Property) {
  const k = p.sky!
  k.stage = 'open'
  k.years = 0
  k.smallOcc = Math.max(0.25, preleased(k) * 0.5) + hqDraw(s, p) * 2
  k.resOcc = 0.45
  k.hotelOcc = 0.5
  k.condosLeft = k.uses.condo ?? 0
  k.officeRent = marketRents(s, p, k.tier).office
  p.kind = (k.uses.office ?? 0) > 0 ? 'office' : 'multifamily'
  p.units = k.uses.office || k.floors
  p.sqft = k.sqft
  p.condition = 100
  p.use = 'rental'
  p.label = k.name
  p.yearBuilt = BUILT_YEAR + s.character.age
  for (const l of s.loans) {
    if (l.propertyId === p.id && l.kind === 'construction') {
      l.kind = 'mortgage'
      l.payment = annuityPayment(l.balance, l.rate, LOAN.years)
    }
  }
  if (k.penthouse) {
    const home = penthouseHome(p, k)
    const unit = Math.round(10 + (p.address.length % 80))
    s.properties.push({
      ...home,
      id: newId(s, 'prop'),
      address: `Penthouse ${unit}${k.floors}, ${p.address}`,
      value: appraise(home, s.market.index),
      boughtFor: 0,
      yearBuilt: p.yearBuilt,
    })
  }
  for (const u of k.pledges ?? []) {
    const move = u.office ? openOwnOffice(s, u.businessId, p.id, u.suites) : moveHqToOwn(s, u.businessId, p.id, u.suites)
    if (move) {
      addLog(s, move.text, 'good')
      move.apply?.(s)
    } else {
      const b = s.businesses.find((x) => x.id === u.businessId)
      if (b) addLog(s, `${b.name} couldn't move into ${k.name} after all. Its floors are open for lease.`, 'bad')
    }
  }
  k.pledges = undefined
  addLog(
    s,
    `${k.name} opened. ${k.anchors.length ? `${k.anchors.map((a) => a.name).join(', ')} moved in, and leasing` : 'Leasing'} the rest begins.${k.penthouse ? ' Your penthouse on the top floor is ready.' : ''}`,
    'good',
  )
  s.renown.fame = Math.min(100, s.renown.fame + (k.tier === 'supertall' ? 8 : k.tier === 'skyscraper' ? 4 : 2))
}

/** Numbers for the tower panel. */
export function skyNumbers(s: GameState, p: Property) {
  const k = p.sky!
  return yearNumbers(s, p, k, k.stage === 'open' ? { small: k.smallOcc, res: k.resOcc, hotel: k.hotelOcc } : { small: 0.9, res: 0.95, hotel: 0.75 })
}

/** Yearly office rent for one floor: what your company pays, and what your own office gives up. */
export const floorRent = (s: GameState, p: Property) => Math.round(marketRents(s, p, p.sky!.tier).office * floorSqft(p.sky!))
/** Same, at the rent the tower was valued at last (for places with no game state at hand). */
export const floorRentAt = (p: Property) => Math.round((p.sky!.officeRent ?? officeRent(p.location, 'class_a', p.city, 100) * SKY_TIERS[p.sky!.tier].grade) * floorSqft(p.sky!))

/** Office floors already leased to big tenants. */
export const anchorFloors = (p: Property) => p.sky?.anchors.reduce((sum, a) => sum + a.floors, 0) ?? 0

/** Paying crews for overtime: a year off the schedule, or no strike this year near the end. */
export const skyRushCost = (k: Skyscraper) => roundTo(k.cost * (k.years >= 2 ? 0.25 : 0.08), 1_000_000)

export function rushTower(s: GameState, id: string): Outcome | null {
  const p = s.properties.find((x) => x.id === id)
  const k = p?.sky
  if (!k || k.stage !== 'construction' || k.rushed) return null
  const cost = Math.round(skyRushCost(k) * (1 - (p!.partner?.share ?? 0)))
  if (s.money < cost) return null
  return {
    text:
      k.years >= 2
        ? `You paid ${fmtMoney(cost)} for extra crews and night shifts on ${k.name}. It will open a year sooner.`
        : `You paid ${fmtMoney(cost)} to keep ${k.name} on schedule. No strike or delay can hold it up this year.`,
    tone: 'good',
    money: -cost,
    apply: (g) => {
      const t = g.properties.find((x) => x.id === id)!.sky!
      if (t.years >= 2) t.years -= 1
      t.rushed = true
    },
  }
}

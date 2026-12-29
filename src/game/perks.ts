import type { Business, BusinessType, GameState, Outcome } from './types'

// Perks one of your companies gives you and your other companies. A perk works only while you
// control the company (own more than half of it), and each one is capped so owning several
// companies helps without breaking the game.

export const CONTROL = 0.5

/** You own more than half of a company of this type (other than `except`). */
export const controls = (s: GameState, type: BusinessType, except?: string) => s.businesses.some((b) => b.type === type && b.ownership > CONTROL && b.id !== except)
/** You chose not to use your own company of this type for your work. */
export const optedOut = (s: GameState, type: BusinessType) => !!s.inHouseOff?.includes(type)
/** You control a company of this type and use it for your own work. */
export const uses = (s: GameState, type: BusinessType, except?: string) => controls(s, type, except) && !optedOut(s, type)

/**
 * Your own builder does the work: buildings, towers, campuses and distilleries cost less.
 * Only between private companies: a public builder, or a public company paying, must deal at market prices.
 */
export function builderCut(s: GameState, buyer?: Business): number {
  const b = inHouse(s, 'construction', buyer?.id)
  return b && !b.listing && !buyer?.listing ? 0.85 : 1
}
/** Your own bank lends to you and your companies a point cheaper. */
export const bankDiscount = (s: GameState) => (uses(s, 'bank') ? 0.01 : 0)
/** A discount from your own company to you: only while it's private, since a public company must charge you market prices. */
const insiderDeal = (s: GameState, type: BusinessType) => {
  const b = inHouse(s, type)
  return !!b && !b.listing
}
/** Dealer invoice instead of sticker price. */
export const dealerCut = (s: GameState) => (insiderDeal(s, 'car_dealership') ? 0.92 : 1)
/** Staff fares on your own airline. */
export const fareCut = (s: GameState) => (insiderDeal(s, 'airline') ? 0.75 : 1)
/** Friends-and-family room rate at your own hotel company. */
export const roomCut = (s: GameState) => (insiderDeal(s, 'hotel') ? 0.6 : 1)
/** Your real estate firm sells your property for a 1% fee instead of 6%. */
export const ownBroker = (s: GameState) => insiderDeal(s, 'real_estate_firm')
/** Half-price care at your own clinic. */
export const careCut = (s: GameState) => (insiderDeal(s, 'medical_clinic') || insiderDeal(s, 'pharma') ? 0.5 : 1)
/** Your own doctors: cheaper, better care. */
export const ownCare = (s: GameState) => controls(s, 'medical_clinic') || controls(s, 'pharma')
/** Your own studio or label pushes your music and acting career. */
export const showbizBoost = (s: GameState) => (controls(s, 'film_studio') || controls(s, 'record_label') ? 1.25 : 1)

const FOOD: BusinessType[] = ['food_truck', 'coffee_shop', 'restaurant', 'bar', 'hotel', 'franchise']
const SHIPS: BusinessType[] = ['coffee_shop', 'restaurant', 'retail_store', 'franchise', 'factory', 'bar', 'car_dealership']

/** Cost of goods for a company, after your farm and trucking company help out. */
export function supplyCut(s: GameState, type: BusinessType, id: string): number {
  let m = 1
  if (FOOD.includes(type) && uses(s, 'farm', id)) m *= 0.97
  if (SHIPS.includes(type) && uses(s, 'trucking', id)) m *= 0.985
  return m
}

export interface PerkRow {
  type: BusinessType
  label: string
  active: boolean
  /** You can choose whether to use it: off means you hire outsiders instead. */
  optional: boolean
  off: boolean
}

/** Perks that are work your company does for you, which you can turn off. */
const OPTIONAL: BusinessType[] = ['construction', 'real_estate_firm', 'bank', 'trucking', 'farm', 'airline', 'car_dealership', 'auto_shop', 'medical_clinic', 'pharma', 'law_firm', 'cloud']

export const PERKS: [BusinessType, string][] = [
  ['construction', 'It builds everything you and your companies build, and books the revenue. 15% off while both sides are private; public companies deal at market price'],
  ['real_estate_firm', 'Sells your property and earns the commission: 1% instead of 6% while it is private, 4% once public'],
  ['bank', 'Lends to your companies a point cheaper and earns the interest'],
  ['trucking', 'Carries freight for your chains, stores, factories and dealerships: they pay 1.5% less, it earns the business'],
  ['farm', 'Grows food for your restaurants, bars, hotels and franchises: they pay 3% less, it earns the business'],
  ['airline', 'Flies you on trips and earns the fare: 25% off while it is private'],
  ['car_dealership', 'Sells you your cars and earns the sale: dealer invoice, 8% under sticker, while it is private'],
  ['auto_shop', 'Works on your cars and bills for it: parts 15% off and labor at half price'],
  ['medical_clinic', 'Treats you and bills for it: half price while it is private, and treatment works more often'],
  ['pharma', 'Your own doctors: treatment costs half and works more often'],
  ['film_studio', 'Your music and acting careers gain 25% more fans'],
  ['record_label', 'Your music and acting careers gain 25% more fans'],
  ['law_firm', 'Defends your other companies (25% smaller payouts) and bills them for the work'],
  ['cloud', 'Hosts your other companies’ computing and earns the bill: 8% under market while both sides are private'],
  ['accounting_firm', 'Your other companies cost 3% less to run; it can audit your private companies for a fee, but never your public ones'],
]

export const perkRows = (s: GameState): PerkRow[] =>
  PERKS.filter(([t]) => s.businesses.some((b) => b.type === t)).map(([type, label]) => ({ type, label, active: controls(s, type), optional: OPTIONAL.includes(type), off: optedOut(s, type) }))

/** Turn using your own company of this type for your work on or off. */
export function setInHouse(s: GameState, type: BusinessType, on: boolean): Outcome | null {
  if (!OPTIONAL.includes(type) || on === !optedOut(s, type)) return null
  return {
    text: on ? `You'll use your own ${type.replace('_', ' ')} company for your work again.` : `You'll hire outside firms instead of your own ${type.replace('_', ' ')} company.`,
    tone: 'neutral',
    apply: (g) => {
      const off = new Set(g.inHouseOff ?? [])
      if (on) off.delete(type)
      else off.add(type)
      g.inHouseOff = off.size ? [...off] : undefined
    },
  }
}

// ---------- In-house work ----------
// When you control a company, you and your other companies hire it instead of an outsider: your
// builder builds your towers, your airline flies you, your bank lends to your companies. The money
// you pay becomes its revenue, earned as the work gets done (a build over its construction years).

export interface Job {
  label: string
  /** Revenue still to come. */
  left: number
  /** Years to spread it over. */
  years: number
}

/** What the work costs the company doing it, as a share of the price: the rest is its margin. */
const COST_SHARE: Partial<Record<BusinessType, number>> = {
  construction: 0.85,
  car_dealership: 0.9,
  auto_shop: 0.75,
  airline: 0.8,
  real_estate_firm: 0.35,
  medical_clinic: 0.6,
  pharma: 0.6,
  bank: 0.45,
  farm: 0.8,
  trucking: 0.85,
  law_firm: 0.5,
  cloud: 0.55,
}

/** The company that gets the work: your biggest controlled company of this type. */
export function inHouse(s: GameState, type: BusinessType, except?: string): Business | undefined {
  if (optedOut(s, type)) return undefined
  return s.businesses.filter((b) => b.type === type && b.ownership > CONTROL && b.id !== except).sort((x, y) => y.lastYear.revenue - x.lastYear.revenue)[0]
}

/** Gives a job to your own company of this type, if you have one. Returns it. */
export function bookJob(g: GameState, type: BusinessType, amount: number, label: string, years = 1, except?: string): Business | undefined {
  const b = inHouse(g, type, except)
  if (!b || amount <= 0) return undefined
  ;(b.jobs ??= []).push({ label, left: Math.round(amount), years: Math.max(1, Math.round(years)) })
  return b
}

/** Building work you pay for goes to your construction company, if you run one: most of the bill becomes its revenue. */
export function asBuild(o: Outcome | null, label: string, years = 1, amount?: number): Outcome | null {
  const bill = amount ?? -(o?.money ?? 0)
  if (!o || bill < 1_000_000) return o
  return withJob(o, 'construction', bill * 0.8, label, years)
}

/** Adds the job to an outcome, so it is booked when the outcome happens. */
export function withJob(o: Outcome, type: BusinessType, amount: number, label: string, years = 1, except?: string): Outcome {
  const apply = o.apply
  return {
    ...o,
    apply: (g) => {
      apply?.(g)
      bookJob(g, type, amount, label, years, except)
    },
  }
}

/** Yearly: the share of each job done this year, as revenue, and what doing it cost. */
export function jobsYear(b: Business): { revenue: number; cost: number } {
  const items = new Map<string, number>()
  let revenue = 0
  for (const j of b.jobs ?? []) {
    const take = j.years <= 1 ? j.left : Math.round(j.left / j.years)
    j.left -= take
    j.years -= 1
    revenue += take
    items.set(j.label, (items.get(j.label) ?? 0) + take)
  }
  b.jobs = (b.jobs ?? []).filter((j) => j.left > 0 && j.years > 0)
  if (!b.jobs.length) delete b.jobs
  if (revenue) b.inHouse = { total: revenue, items: [...items].map(([label, amount]) => ({ label, amount })).sort((x, y) => y.amount - x.amount) }
  else delete b.inHouse
  return { revenue, cost: Math.round(revenue * (COST_SHARE[b.type] ?? 0.7)) }
}

/** Work still booked for the years ahead. */
export const backlogOf = (b: Business) => (b.jobs ?? []).reduce((sum, j) => sum + j.left, 0)

/** Your farm grows some of your restaurants' food and your trucks carry your stores' goods. */
// A supplier can only take on so much: about half again its own outside business, across all your companies.
export function supplyJobs(s: GameState, b: Business, cogs: number) {
  const room = (type: BusinessType) => {
    const x = inHouse(s, type, b.id)
    if (!x) return 0
    const outside = Math.max(0, x.lastYear.revenue - (x.inHouse?.total ?? 0))
    return Math.max(0, outside * 0.5 - backlogOf(x))
  }
  if (FOOD.includes(b.type)) bookJob(s, 'farm', Math.min(cogs * 0.2, room('farm')), `Food for ${b.name}`, 1, b.id)
  if (SHIPS.includes(b.type)) bookJob(s, 'trucking', Math.min(cogs * 0.06, room('trucking')), `Freight for ${b.name}`, 1, b.id)
}

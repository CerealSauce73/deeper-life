import { staffCount } from './business'
import { leverOf } from './industry'
import type { Business, BusinessType } from './types'

// How much computing a company needs, from what actually runs on servers, the way an IT budget is
// built in real life: every employee's email, laptops and internal apps; the systems in every store
// and site; and, for digital businesses, the product itself: each user, player, subscriber,
// account or policy costs a little to serve, store and analyze. Priced at cloud-vendor rates.
// Charging more doesn't add computing: fewer customers pay more each.

export interface ComputePart {
  label: string
  /** How many of the thing, when it's counted. */
  count?: number
  /** Cost per one, a year. */
  each?: number
  amount: number
}

/** Office IT per employee a year: desk-heavy companies run far more software per head. */
const PER_STAFF = 1_200
const PER_DESK = 2_500
const DESK: BusinessType[] = ['tech_startup', 'game_studio', 'bank', 'insurance', 'law_firm', 'accounting_firm', 'real_estate_firm', 'media_company', 'telecom', 'pharma', 'defense']

/** Point-of-sale, booking and site systems per location a year. */
const PER_SITE: Partial<Record<BusinessType, number>> = {
  food_truck: 1_500,
  coffee_shop: 4_000,
  restaurant: 5_000,
  bar: 3_000,
  retail_store: 6_000,
  salon: 2_500,
  gym: 4_000,
  franchise: 5_000,
  hotel: 25_000,
  car_dealership: 12_000,
  medical_clinic: 15_000,
  farm: 2_000,
  trucking: 3_000,
  construction: 4_000,
  brewery: 8_000,
}

/** The product's own computing: who the customers are, what one is worth a year, and what serving one costs. */
interface Customers {
  label: string
  /** Revenue per customer a year at standard prices. */
  arpu: number
  /** Computing per customer a year. */
  each: number
}

function customers(b: Business): Customers | null {
  switch (b.type) {
    case 'tech_startup': {
      const v = leverOf(b)
      if (v === 'enterprise') return { label: 'Business customers', arpu: 25_000, each: 1_500 }
      if (v === 'ads') return { label: 'Users (free, ad-supported)', arpu: 25, each: 2.5 }
      return { label: 'Paying users', arpu: 150, each: 9 }
    }
    case 'game_studio': {
      const v = leverOf(b)
      return { label: 'Players', arpu: 40, each: v === 'aaa' ? 1.6 : v === 'indie' ? 0.7 : 1.2 }
    }
    case 'telecom':
      return { label: 'Subscribers (billing and network systems)', arpu: 600, each: 12 }
    case 'media_company':
      return { label: 'Viewers, readers and streamers', arpu: 25, each: 0.6 }
    case 'bank':
      return { label: 'Accounts (core banking, apps, fraud checks)', arpu: 500, each: 9 }
    case 'insurance':
      return { label: 'Policies (claims, pricing models)', arpu: 1_400, each: 10 }
    case 'logistics':
      return { label: 'Packages tracked and routed', arpu: 12, each: 0.03 }
    case 'airline':
      return { label: 'Passengers (booking, check-in, ops)', arpu: 220, each: 1.5 }
    case 'retail_store':
      return { label: 'Online orders', arpu: 300, each: 2.5 }
    case 'automaker':
      return { label: 'Connected cars sold', arpu: 42_000, each: 15 }
    case 'record_label':
      return { label: 'Tracks and royalty statements processed', arpu: 4, each: 0.02 }
    default:
      return null
  }
}

/** Heavy one-off computing tied to the work itself: simulations, rendering, drug research. */
function workloads(b: Business): ComputePart | null {
  switch (b.type) {
    case 'pharma': {
      const programs = Math.max(1, b.model?.pipeline?.length ?? b.locations)
      return { label: 'Drug discovery and trial data', count: programs, each: 1_500_000, amount: programs * 1_500_000 }
    }
    case 'automaker':
      return { label: 'Engineering simulation per plant', count: b.locations, each: 2_500_000, amount: b.locations * 2_500_000 }
    case 'defense':
      return { label: 'Secure simulation and design per plant', count: b.locations, each: 2_000_000, amount: b.locations * 2_000_000 }
    case 'film_studio':
      return { label: 'Rendering and effects', count: b.locations, each: 1_200_000, amount: b.locations * 1_200_000 }
    case 'oil_gas':
      return { label: 'Seismic imaging per field', count: b.locations, each: 1_000_000, amount: b.locations * 1_000_000 }
    case 'hedge_fund':
      return null
    default:
      return null
  }
}

const PRICE_MULT: Record<string, number> = { budget: 0.82, standard: 1, premium: 1.3 }

/** What the company's computing would cost a year from a cloud vendor, part by part. */
export function computeParts(b: Business, revenue: number): ComputePart[] {
  if (b.type === 'cloud' || b.type === 'hedge_fund' || b.type === 'private_equity') return []
  const parts: ComputePart[] = []
  const staff = staffCount(b)
  const perStaff = DESK.includes(b.type) ? PER_DESK : PER_STAFF
  parts.push({ label: 'Office IT: email, laptops and internal apps', count: staff, each: perStaff, amount: staff * perStaff })
  const site = PER_SITE[b.type]
  if (site) parts.push({ label: 'Store and site systems', count: b.locations, each: site, amount: b.locations * site })
  const c = customers(b)
  if (c && revenue > 0) {
    const n = Math.round(revenue / (c.arpu * (PRICE_MULT[b.price] ?? 1)))
    parts.push({ label: c.label, count: n, each: c.each, amount: n * c.each })
  }
  const w = workloads(b)
  if (w) parts.push(w)
  // Storing and analyzing all of it.
  const base = parts.reduce((sum, p) => sum + p.amount, 0)
  parts.push({ label: 'Data storage and analytics', amount: base * 0.15 })
  return parts.map((p) => ({ ...p, amount: Math.round(p.amount) }))
}

export const computeNeed = (b: Business, revenue: number) => computeParts(b, revenue).reduce((sum, p) => sum + p.amount, 0)

// How each city's rental market behaves. Real markets differ a lot: cheap Midwest and Southern cities
// rent for much more against the price than the coasts, while pricey coastal cities make up for it in
// growth. Property taxes swing by state, a few cities control rents, and shrinking cities struggle to
// fill units.

import { CITIES } from './places'

export type RentControl = 'none' | 'cap' | 'strict'

export interface RentalMarket {
  /** Rent against a typical city at the same home price. Above 1 rents well for what it costs. */
  rentYield: number
  /** Extra yearly appreciation on top of the national market. */
  growth: number
  /** Yearly property tax as a share of value. */
  propertyTax: number
  /** How easily you find tenants, around 1. */
  demand: number
  rentControl: RentControl
  /** Short words on what drives this market. */
  notes: string[]
}

/** Effective property tax by state, roughly what owners pay against value. */
const STATE_TAX: Record<string, number> = {
  NJ: 0.022, IL: 0.02, NH: 0.018, CT: 0.018, VT: 0.017, TX: 0.016, NE: 0.015, WI: 0.015, OH: 0.014, IA: 0.014, PA: 0.014, RI: 0.014, NY: 0.014,
  KS: 0.013, MI: 0.013, MA: 0.011, ME: 0.011, SD: 0.011, MN: 0.01, AK: 0.01, ND: 0.01, MD: 0.01, MO: 0.009, WA: 0.009, OR: 0.009, GA: 0.008,
  FL: 0.008, KY: 0.008, VA: 0.008, IN: 0.008, OK: 0.008, NM: 0.007, MT: 0.007, NC: 0.007, MS: 0.007, CA: 0.007, ID: 0.006, AZ: 0.006, TN: 0.006,
  AR: 0.006, DC: 0.006, UT: 0.005, LA: 0.005, SC: 0.005, DE: 0.005, WY: 0.005, NV: 0.005, CO: 0.005, WV: 0.005, AL: 0.004, HI: 0.003,
}
/** A few cities tax well below their state. */
const CITY_TAX: Record<string, number> = { 'us/ny/new-york-city': 0.009 }
const ABROAD_TAX = 0.005

/** Fast-growing Sun Belt and Mountain West cities. */
const BOOM = new Set(
  [
    'tx/austin', 'tx/dallas', 'tx/houston', 'tx/san-antonio', 'tn/nashville', 'az/phoenix', 'nc/raleigh', 'nc/charlotte', 'fl/tampa', 'fl/orlando', 'fl/jacksonville', 'fl/miami',
    'id/boise', 'ut/salt-lake-city', 'ut/provo', 'ga/atlanta', 'nv/las-vegas', 'co/denver', 'sc/charleston', 'sc/greenville', 'al/huntsville',
  ].map((x) => `us/${x}`),
)
/** Cities that have lost people for decades. */
const SHRINKING = new Set(['mi/detroit', 'oh/cleveland', 'ny/buffalo', 'tn/memphis', 'ms/jackson', 'il/springfield', 'wv/charleston', 'pa/pittsburgh', 'mo/st-louis'].map((x) => `us/${x}`))
/** Rent stabilization: many units can't be raised past small yearly amounts. */
const STRICT = new Set(['us/ny/new-york-city', 'us/ca/san-francisco', 'us/ca/los-angeles', 'us/dc/washington', 'us/mn/st-paul', 'us/nj/newark', 'us/nj/jersey-city', 'de/berlin', 'fr/paris', 'nl/amsterdam', 'se/stockholm'])
/** Statewide caps on yearly raises. */
const CAPPED_STATES = new Set(['CA', 'OR', 'WA'])

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const round = (n: number, d = 4) => Math.round(n * 10 ** d) / 10 ** d

const cache = new Map<string, RentalMarket>()

export function rentalMarket(cityId?: string): RentalMarket {
  const c = cityId ? CITIES[cityId] : undefined
  if (!c) return { rentYield: 1, growth: 0, propertyTax: 0.009, demand: 1, rentControl: 'none', notes: [] }
  const hit = cache.get(c.id)
  if (hit) return hit
  const us = c.country === 'us'
  const notes: string[] = []
  // Rents follow local pay, and prices run ahead of pay where land is scarce.
  const rentYield = round(us ? clamp((c.wage / c.price) ** 0.4, 0.8, 1.4) : clamp(c.price ** -0.2, 0.8, 1.2), 3)
  const boom = BOOM.has(c.id)
  const shrinking = SHRINKING.has(c.id)
  const growth = round(clamp(0.008 * Math.log(c.price) + (boom ? 0.006 : 0) - (shrinking ? 0.003 : 0), -0.012, 0.015))
  const demand = round(clamp(1 + (boom ? 0.04 : 0) - (shrinking ? 0.07 : 0) + (c.size === 'metro' ? 0.02 : c.size === 'town' ? -0.03 : 0), 0.85, 1.08), 3)
  const rentControl: RentControl = STRICT.has(c.id) ? 'strict' : us && CAPPED_STATES.has(c.state ?? '') ? 'cap' : 'none'
  const propertyTax = CITY_TAX[c.id] ?? (us ? (STATE_TAX[c.state ?? ''] ?? 0.009) : ABROAD_TAX)
  if (rentYield >= 1.2) notes.push('Rents high for the price')
  if (rentYield <= 0.75) notes.push('Rents low for the price')
  if (boom) notes.push('Fast-growing')
  if (shrinking) notes.push('Shrinking, hard to fill')
  if (growth >= 0.008 && !boom) notes.push('Prices climb')
  if (propertyTax >= 0.015) notes.push('High property tax')
  if (propertyTax <= 0.005) notes.push('Low property tax')
  if (rentControl === 'strict') notes.push('Rent control')
  if (rentControl === 'cap') notes.push('Rent increase cap')
  const m = { rentYield, growth, propertyTax, demand, rentControl, notes }
  cache.set(c.id, m)
  return m
}

/** Most of what rent control touches is homes and apartments; shops and offices sign free-market leases. */
export const controlsRent = (kind: string, cityId?: string) => (kind === 'home' || kind === 'multifamily') && rentalMarket(cityId).rentControl !== 'none'

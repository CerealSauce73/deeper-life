// Your real estate advisor: ranks cities by what a rental there should earn, and (at the top tier)
// brings you deals that never hit the open market.

import { rentalMarket, type RentControl } from './markets'
import { CITIES, neighborhoods } from './places'
import { BUILT_YEAR, LOCATIONS, appraise, askingRent, completedBuilding, generateHome, generateLand, rentalMetrics } from './realestate'
import { Rng, mixSeed } from './rng'
import { newId } from './util'
import type { GameState, Listing, LocationId, Property, StyleId } from './types'

export interface MarketRow {
  city: string
  /** The neighborhood the sample rentals sit in. */
  location: LocationId
  housePrice: number
  /** Monthly rent on that house at market rate. */
  houseRent: number
  /** Net yearly income against price, after vacancy, the manager, taxes and upkeep. */
  houseCap: number
  aptPrice: number
  aptCap: number
  /** Yearly appreciation on top of the national market. */
  growth: number
  /** Net yield (the average of the two rentals) plus growth. */
  total: number
  fill: number
  propertyTax: number
  rentControl: RentControl
  notes: string[]
}

const HOUSE_STYLE: Partial<Record<LocationId, StyleId>> = { downtown: 'townhouse', suburbs: 'ranch', small_town: 'bungalow', beach: 'bungalow', mountains: 'cabin', countryside: 'farmhouse' }

/** Where an investor would buy rentals in this city: the suburbs of a city, the town itself otherwise. */
function rentalArea(city: string): LocationId {
  const here = neighborhoods(city)
  return here.includes('suburbs') ? 'suburbs' : here.includes('small_town') ? 'small_town' : here[0]
}

const memo = new Map<string, MarketRow>()

/** The true numbers for a typical rental house and apartment complex in a city, at today's market. */
export function marketRow(s: GameState, city: string): MarketRow {
  const key = `${city}:${s.market.index}`
  const hit = memo.get(key)
  if (hit) return hit
  // A scratch copy so sample properties don't use up ids.
  const scratch = { ...s, nextId: 0 } as GameState
  const rng = new Rng(mixSeed(7, city.length, city.charCodeAt(3) || 1))
  const location = rentalArea(city)
  const style = HOUSE_STYLE[location] ?? 'ranch'
  const house: Property = { ...generateHome(scratch, rng, location, style, city), sqft: 1_800, beds: 3, baths: 2, condition: 80, amenities: [], use: 'rental', rentLevel: 'market' }
  house.acres = Math.min(house.acres, LOCATIONS[location].lot[1])
  house.value = appraise(house, s.market.index)
  const lot: Property = { ...generateLand(scratch, rng, location, city), zoning: 'residential', acres: 2 }
  const apt: Property = { ...completedBuilding(lot, 'apartment_complex', s.market.index), use: 'rental', rentLevel: 'market', condition: 90 }
  apt.value = appraise(apt, s.market.index)
  const h = rentalMetrics(house)
  const a = rentalMetrics(apt)
  const m = rentalMarket(city)
  const growth = LOCATIONS[location].trend + m.growth
  const houseCap = h.capRate
  const aptCap = a.capRate
  const row: MarketRow = {
    city,
    location,
    housePrice: house.value,
    houseRent: Math.round(askingRent(house) / 12),
    houseCap,
    aptPrice: apt.value,
    aptCap,
    growth,
    total: (houseCap + aptCap) / 2 + growth,
    fill: h.fill,
    propertyTax: m.propertyTax,
    rentControl: m.rentControl,
    notes: m.notes,
  }
  if (memo.size > 2000) memo.clear()
  memo.set(key, row)
  return row
}

/** How far off an advisor's read can be on yields and growth. */
const MISS = { standard: 0.012, elite: 0.003 }

/** A fixed per-year wobble for an advisor's read on one city, from -1 to 1. */
function wobble(s: GameState, city: string, salt: number) {
  let h = 0
  for (const ch of city) h = (h * 31 + ch.charCodeAt(0)) | 0
  return new Rng(mixSeed(s.worldSeed, s.character.birthYear + s.character.age, h, salt)).next() * 2 - 1
}

/** Your advisor's report: every city they cover, best expected return first. Empty without an advisor. */
export function marketReport(s: GameState, countries: 'us' | 'world' = 'us'): MarketRow[] {
  const pro = s.pros.broker
  if (!pro) return []
  const miss = MISS[pro.tier]
  return Object.values(CITIES)
    .filter((c) => (countries === 'us' ? c.country === 'us' : c.country !== 'us'))
    .map((c) => {
      const r = marketRow(s, c.id)
      const houseCap = r.houseCap + miss * wobble(s, c.id, 1)
      const aptCap = r.aptCap + miss * wobble(s, c.id, 2)
      const growth = r.growth + miss * 0.5 * wobble(s, c.id, 3)
      return { ...r, houseCap, aptCap, growth, total: (houseCap + aptCap) / 2 + growth }
    })
    .sort((a, b) => b.total - a.total)
}

const round = (n: number, step: number) => Math.round(n / step) * step

/**
 * Deals your advisor brings you this year, below what the place is worth. A local broker finds a house now
 * and then; a top advisory firm brings a house and a whole apartment complex in the best markets.
 */
export function advisorDeals(s: GameState, rng: Rng): Listing[] {
  const pro = s.pros.broker
  if (!pro || s.character.age < 18) return []
  const best = Object.values(CITIES)
    .filter((c) => c.country === 'us')
    .map((c) => marketRow(s, c.id))
    .sort((a, b) => b.total - a.total)
    .slice(0, 8)
  const deals: Listing[] = []
  const elite = pro.tier === 'elite'
  if (elite || rng.chance(0.6)) {
    const r = rng.pick(best)
    const p = generateHome(s, rng, r.location, HOUSE_STYLE[r.location] ?? 'ranch', r.city)
    deals.push({ id: newId(s, 'deal'), type: 'sale', property: p, price: round(p.value * (elite ? rng.float(0.84, 0.9) : rng.float(0.92, 0.96)), 1000), offMarket: true })
  }
  if (elite) {
    const r = rng.pick(best)
    const lot = { ...generateLand(s, rng, r.location, r.city), zoning: 'residential' as const, acres: 2 }
    const p: Property = { ...completedBuilding(lot, 'apartment_complex', s.market.index), condition: rng.int(70, 95), yearBuilt: BUILT_YEAR + s.character.age - rng.int(5, 40) }
    p.value = appraise(p, s.market.index)
    deals.push({ id: newId(s, 'deal'), type: 'sale', property: p, price: round(p.value * rng.float(0.86, 0.92), 10_000), offMarket: true })
  }
  return deals
}

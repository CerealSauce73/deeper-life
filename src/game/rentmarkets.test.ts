import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { rentalMarket } from './markets'
import { TYPICAL_CITY } from './places'
import { askingRent, generateHome, rentLevelProblem, upkeep } from './realestate'
import { Rng } from './rng'
import { marketReport, marketRow } from './scout'
import type { GameState } from './types'

function adult(money = 50_000_000): GameState {
  const s = newGame({ seed: 5, firstName: 'Test', gender: 'female', city: TYPICAL_CITY })
  s.character.age = 40
  s.log = []
  s.pending = []
  s.money = money
  return s
}

const NYC = 'us/ny/new-york-city'
const SF = 'us/ca/san-francisco'
const CLEVELAND = 'us/oh/cleveland'
const BIRMINGHAM = 'us/al/birmingham'
const AUSTIN = 'us/tx/austin'

describe('city rental markets', () => {
  it('cheap cities rent high for the price, pricey coastal cities rent low but grow faster', () => {
    expect(rentalMarket(BIRMINGHAM).rentYield).toBeGreaterThan(1.1)
    expect(rentalMarket(NYC).rentYield).toBeLessThan(0.85)
    expect(rentalMarket(SF).growth).toBeGreaterThan(rentalMarket(BIRMINGHAM).growth + 0.01)
    expect(rentalMarket(AUSTIN).notes).toContain('Fast-growing')
    expect(rentalMarket(CLEVELAND).demand).toBeLessThan(rentalMarket(AUSTIN).demand)
  })

  it('property tax follows the state, and upkeep bills it', () => {
    expect(rentalMarket('us/nj/princeton').propertyTax).toBeGreaterThan(0.02)
    expect(rentalMarket('us/hi/honolulu').propertyTax).toBeLessThan(0.005)
    const s = adult()
    const nj = { ...generateHome(s, new Rng(2), 'suburbs', 'ranch', 'us/nj/newark'), value: 1_000_000, condition: 80 }
    const al = { ...nj, city: BIRMINGHAM }
    expect(upkeep(nj) - upkeep(al)).toBe(Math.round(1_000_000 * (0.022 - 0.004)))
  })

  it('rent control holds rents down and rules out above-market rent; shops are free to charge', () => {
    const s = adult()
    const p = { ...generateHome(s, new Rng(3), 'downtown', 'condo', NYC), use: 'rental' as const }
    expect(rentLevelProblem(p, 'high')).toMatch(/Rent control/)
    expect(rentLevelProblem({ ...p, kind: 'retail' }, 'high')).toBeNull()
    expect(rentLevelProblem({ ...p, city: 'us/ca/fresno' }, 'high')).toBeNull()
    expect(askingRent({ ...p, city: 'us/ca/fresno', rentLevel: 'high' })).toBeLessThan(askingRent({ ...p, city: 'us/ca/fresno' }) * 1.08)
  })

  it('cheap Southern and Midwest cities out-earn the coasts on rent, before growth', () => {
    const s = adult()
    expect(marketRow(s, BIRMINGHAM).houseCap).toBeGreaterThan(marketRow(s, NYC).houseCap + 0.02)
    expect(marketRow(s, BIRMINGHAM).aptCap).toBeGreaterThan(marketRow(s, SF).aptCap + 0.02)
    expect(marketRow(s, SF).growth).toBeGreaterThan(marketRow(s, BIRMINGHAM).growth)
  })
})

describe('real estate advisor', () => {
  it('reports nothing until hired; the elite read is closer to the truth', () => {
    let s = adult()
    expect(marketReport(s)).toEqual([])
    s = act(s, { type: 'hire_pro', role: 'broker', tier: 'standard' })
    const rough = marketReport(s)
    expect(rough.length).toBeGreaterThan(150)
    expect(rough[0].total).toBeGreaterThanOrEqual(rough[1].total)
    s = act(s, { type: 'hire_pro', role: 'broker', tier: 'elite' })
    const sharp = marketReport(s)
    const miss = (rows: typeof sharp) => rows.reduce((sum, r) => sum + Math.abs(r.houseCap - marketRow(s, r.city).houseCap), 0) / rows.length
    expect(miss(sharp)).toBeLessThan(miss(rough))
    expect(marketReport(s, 'world').every((r) => !r.city.startsWith('us/'))).toBe(true)
  })

  it('an elite advisor brings a house and an apartment complex under value each year, and you can buy them', () => {
    let s = adult(100_000_000)
    s = act(s, { type: 'hire_pro', role: 'broker', tier: 'elite' })
    s = ageUp(s)
    s.pending = []
    const deals = s.market.deals ?? []
    expect(deals.map((d) => d.property.kind).sort()).toEqual(['home', 'multifamily'])
    for (const d of deals) {
      expect(d.offMarket).toBe(true)
      expect(d.price).toBeLessThan(d.property.value * 0.93)
    }
    const apt = deals.find((d) => d.property.kind === 'multifamily')!
    const before = s.properties.length
    s = act(s, { type: 'buy_property', listingId: apt.id, financing: 'cash' })
    expect(s.properties.length).toBe(before + 1)
    expect(s.market.deals!.some((d) => d.id === apt.id)).toBe(false)
  })
})

describe('rental returns', () => {
  it('apartment complexes earn real-world cap rates: about 4-5% on the coasts, 6% in a typical city, 8-9% in cheap ones', () => {
    const s = adult()
    expect(marketRow(s, NYC).aptCap).toBeGreaterThan(0.04)
    expect(marketRow(s, TYPICAL_CITY).aptCap).toBeGreaterThan(0.055)
    expect(marketRow(s, BIRMINGHAM).aptCap).toBeGreaterThan(0.08)
    expect(marketRow(s, BIRMINGHAM).aptCap).toBeLessThan(0.1)
  })

  it('insurance and repairs are billed on the building, not the land under it', () => {
    const s = adult()
    const beach = { ...generateHome(s, new Rng(4), 'beach', 'modern', NYC), condition: 80 }
    const tax = Math.round(beach.value * rentalMarket(NYC).propertyTax)
    expect(upkeep(beach) - tax).toBeLessThan(beach.value * 0.009 * 0.8)
  })
})

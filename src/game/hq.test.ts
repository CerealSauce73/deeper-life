import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { crowding, headquarters, hqNeed, hqQuote, REGIONS, regionFactors, syncRegions } from './hq'
import { CITIES, TYPICAL_CITY, residenceOf } from './places'
import { completedBuilding, generateLand } from './realestate'
import { Rng } from './rng'
import type { Business, GameState } from './types'

function owner(locations = 1): { s: GameState; b: Business } {
  let s = newGame({ seed: 12, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = 35
  s.log = []
  s.pending = []
  s.money = 1e9
  s = act(s, { type: 'start_business', bizType: 'coffee_shop', structure: 'llc', name: 'Beanco' })
  const b = s.businesses[0]
  b.locations = locations
  b.cash = 5e9
  return { s, b }
}

const sum = (b: Business) => Object.values(b.regions ?? {}).reduce((x, y) => x + y, 0)

describe('locations by state', () => {
  it('starts at home and spreads out as the chain grows', () => {
    const { s, b } = owner(1)
    syncRegions(s, b)
    const home = CITIES[residenceOf(s).city].state!
    expect(b.regions).toEqual({ [home]: 1 })
    b.locations = 2_000
    syncRegions(s, b)
    expect(sum(b)).toBe(2_000)
    expect(Object.keys(b.regions!).length).toBeGreaterThan(10)
    b.locations = 500
    syncRegions(s, b)
    expect(sum(b)).toBe(500)
  })

  it('opens in a chosen state, and crowding one state cuts sales per store', () => {
    let { s } = owner(10)
    syncRegions(s, s.businesses[0])
    s = act(s, { type: 'biz_expand', businessId: s.businesses[0].id, count: 3, region: 'TX' })
    const b = s.businesses[0]
    expect(sum(b)).toBe(13)
    expect(b.regions!.TX).toBeGreaterThanOrEqual(3)
    const spread = regionFactors(s, b).revenue
    b.locations = 8_000
    b.regions = { WY: 8_000 }
    expect(regionFactors(s, b).revenue).toBeLessThan(spread * 0.8)
    expect(REGIONS.WY.name).toBe('Wyoming')
  })
})

describe('head office', () => {
  it('a big chain outgrows its back room, and a lease that fits fixes it', () => {
    const o = owner(3_000)
    let s = o.s
    const b = o.b
    expect(hqNeed(b)).toBeGreaterThan(25_000)
    expect(crowding(s, b)).toBeGreaterThan(0.5)
    const city = residenceOf(s).city
    s = act(s, { type: 'hq_lease', businessId: b.id, cityId: city, grade: 'class_a', sqft: 150_000, term: 10 })
    const x = s.businesses[0]
    expect(headquarters(s, x).kind).toBe('lease')
    expect(crowding(s, x)).toBe(0)
    s = ageUp(s)
    expect(s.businesses[0].books.slice(-1)[0].rent).toBeGreaterThan(headquarters(s, s.businesses[0]).rent)
  })

  it('state incentives pay the company when it moves there', () => {
    const { s, b } = owner(100)
    const target = Object.keys(CITIES).find((id) => CITIES[id].name === 'Dallas')!
    b.hqOffer = { city: target, amount: 50e6, until: s.character.age + 1 }
    const q = hqQuote(s, b, target, 'class_a', 12_000, 5)
    expect(q.incentive).toBe(50e6)
    expect(q.moving).toBeGreaterThan(0)
    const before = b.cash
    const n = act(s, { type: 'hq_lease', businessId: b.id, cityId: target, grade: 'class_a', sqft: 12_000, term: 5 })
    expect(n.businesses[0].cash).toBe(before - q.total + 50e6)
    expect(n.businesses[0].hq!.city).toBe(target)
  })

  it('a head office in your own building pays you rent', () => {
    const o = owner(500)
    let s = o.s
    const b = o.b
    const lot = { ...generateLand(s, new Rng(1), 'downtown'), zoning: 'commercial' as const, acres: 1 }
    s.properties.push({ ...completedBuilding(lot, 'office_building', s.market.index), id: 'tower1', use: 'rental', boughtFor: 1 })
    s = act(s, { type: 'hq_own', businessId: b.id, propertyId: 'tower1', suites: 6 })
    expect(headquarters(s, s.businesses[0]).kind).toBe('owned')
    s = ageUp(s)
    expect(s.properties.find((p) => p.id === 'tower1')!.occupied).toBeGreaterThanOrEqual(6)
  })
})

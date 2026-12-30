import { TYPICAL_CITY } from './places'
import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { refreshMarket } from './realestate'
import { Rng } from './rng'
import { BRANDS, franchiseProblem, franchiseStartup, stageOf } from './shopfront'
import type { Business, GameState } from './types'

function adult(seed = 41): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = 30
  s.log = []
  s.stats = { health: 80, happiness: 80, smarts: 80, looks: 80 }
  s.money = 3_000_000
  refreshMarket(s, new Rng(seed))
  return s
}
function quietYear(s: GameState): GameState {
  const next = ageUp({ ...s, pending: [] })
  return { ...next, pending: [], dead: false, character: { ...next.character, alive: true } }
}
const only = (s: GameState): Business => s.businesses[0]

describe('local shops, chains and franchises', () => {
  it('opens a coffee shop as an independent or as a franchise of a brand', () => {
    const own = act(adult(), { type: 'start_business', bizType: 'coffee_shop', structure: 'llc', name: '' })
    expect(stageOf(only(own))).toBe('local')
    expect(only(own).reputation).toBe(40)
    const fr = act(adult(), { type: 'start_business', bizType: 'coffee_shop', structure: 'llc', name: '', franchise: true })
    const b = only(fr)
    expect(stageOf(b)).toBe('franchisee')
    expect(b.reputation).toBe(BRANDS.coffee_shop!.rep)
    expect(b.name).toMatch(/^Daily Grind Coffee #/)
    expect(fr.money).toBe(3_000_000 - franchiseStartup('coffee_shop') - 1_500)
  })

  it('locks a franchisee out of prices, marketing and the menu, and charges royalties and the ad fund', () => {
    let s = act(adult(), { type: 'start_business', bizType: 'coffee_shop', structure: 'llc', name: '', franchise: true })
    const id = only(s).id
    expect(act(s, { type: 'biz_settings', businessId: id, settings: { price: 'premium' } }).businesses[0].price).toBe('standard')
    s = quietYear(s)
    const y = only(s).books.slice(-1)[0]
    expect(y.royalties).toBeGreaterThan(0)
    expect(Math.round((y.royalties / only(s).lastYear.revenue) * 100)).toBe(6)
  })

  it('builds regulars when you work the counter, and lets you buy your building', () => {
    let s = act(adult(), { type: 'start_business', bizType: 'coffee_shop', structure: 'llc', name: '' })
    const id = only(s).id
    let away = s
    s = act(s, { type: 'shop_floor', businessId: id, on: true })
    expect(only(s).shop?.floor).toBe(true)
    for (let i = 0; i < 6; i++) {
      s = quietYear(s)
      away = quietYear(away)
    }
    expect(only(s).shop!.regulars).toBeGreaterThan(only(away).shop!.regulars + 8)
    only(s).cash = 2_000_000
    const rentBefore = only(s).books.slice(-1)[0].rent
    s = act(s, { type: 'shop_buy_building', businessId: id })
    expect(only(s).shop?.owned).toBe(1)
    s = quietYear(s)
    expect(only(s).books.slice(-1)[0].rent).toBeLessThan(rentBefore)
  })

  it('becomes a chain past three locations and can franchise once proven', () => {
    let s = act(adult(), { type: 'start_business', bizType: 'coffee_shop', structure: 'llc', name: '' })
    const b = only(s)
    b.locations = 12
    b.reputation = 70
    b.cash = 5_000_000
    b.history = [100_000, 200_000, 300_000]
    expect(stageOf(b)).toBe('chain')
    expect(franchiseProblem(b)).toBeNull()
    s = act(s, { type: 'shop_franchise', businessId: b.id })
    expect(only(s).shop?.fr?.units).toBe(0)
    s = act(s, { type: 'shop_refranchise', businessId: b.id, share: 0.25 })
    expect(only(s).locations).toBe(9)
    expect(only(s).shop?.fr?.units).toBe(3)
    s = quietYear(s)
    const fr = only(s).shop!.fr!
    expect(fr.last!.royalties).toBeGreaterThan(0)
  })

  it('lets a franchisee go independent', () => {
    let s = act(adult(), { type: 'start_business', bizType: 'gym', structure: 'llc', name: '', franchise: true })
    s = quietYear(s)
    only(s).cash = 1_000_000
    s = act(s, { type: 'shop_leave_brand', businessId: only(s).id })
    expect(stageOf(only(s))).toBe('local')
    expect(only(s).reputation).toBeLessThanOrEqual(42)
  })
})

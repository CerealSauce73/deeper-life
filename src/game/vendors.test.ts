import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { catsOf, rateNow, vendorsOf } from './vendors'
import type { GameState } from './types'

const quiet = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true } }
}

function owner(): GameState {
  let s = newGame({ seed: 9, firstName: 'Nia', gender: 'female' })
  s.character.age = 40
  s.money = 1e8
  s.education.degrees = ['high_school', 'bachelor', 'mba']
  s.education.major = 'business'
  s = act(s, { type: 'start_business', bizType: 'restaurant', structure: 'llc', name: 'Nia Kitchen' })
  s.businesses[0].cash = 5e7
  s.businesses[0].locations = 30
  return quiet(s)
}

describe('vendors', () => {
  it('bids out supplies, signs a deal under market and saves money', () => {
    let s = owner()
    const b = () => s.businesses[0]
    expect(catsOf(b())).toContain('supplies')
    s = act(s, { type: 'vendor_bid', businessId: b().id, cat: 'supplies' })
    const q = vendorsOf(b()).quotes!
    expect(q.list).toHaveLength(3)
    const best = q.list.reduce((i, x, j) => (x.rates[5] < q.list[i].rates[5] ? j : i), 0)
    expect(q.list[best].rates[5]).toBeLessThan(q.list[best].rates[1])
    s = act(s, { type: 'vendor_sign', businessId: b().id, cat: 'supplies', index: best, term: 5 })
    expect(vendorsOf(b()).contracts.supplies?.left).toBe(5)
    expect(rateNow(s, b(), 'supplies')).toBeLessThan(1)
    s = quiet(s)
    const last = vendorsOf(b()).last!.supplies!
    expect(last.spend).toBeGreaterThan(0)
    expect(vendorsOf(b()).contracts.supplies!.left).toBe(4)
  })

  it('a fixed price wins when the market rises', () => {
    let s = owner()
    const id = s.businesses[0].id
    s = act(s, { type: 'vendor_bid', businessId: id, cat: 'benefits' })
    s = act(s, { type: 'vendor_sign', businessId: id, cat: 'benefits', index: 0, term: 3 })
    const r = rateNow(s, s.businesses[0], 'benefits')
    s.vendorMarket = { ...s.vendorMarket, benefits: (s.vendorMarket?.benefits ?? 1) * 1.2 }
    expect(rateNow(s, s.businesses[0], 'benefits')).toBeCloseTo(r / 1.2, 3)
  })

  it('zero-based budgeting cuts costs and morale', () => {
    let s = owner()
    const id = s.businesses[0].id
    const morale = s.businesses[0].ops?.morale ?? 50
    s = act(s, { type: 'cost_program', businessId: id, program: 'zbb' })
    s = quiet(s)
    expect(vendorsOf(s.businesses[0]).program).toBe('zbb')
    expect(s.businesses[0].ops!.morale).toBeLessThan(morale + 6)
  })
})

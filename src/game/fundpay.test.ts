import { describe, expect, it } from 'vitest'
import { fairOwnerPay, maxOwnerPay } from './business'
import { act, newGame } from './engine'
import type { GameState } from './types'

function owner(type: 'coffee_shop'): GameState {
  let s = newGame({ seed: 12, firstName: 'Test', gender: 'male' })
  s.character.age = 30
  s.education.degrees = ['high_school', 'bachelor', 'mba']
  s.education.major = 'business'
  s.money = 5_000_000
  s = act(s, { type: 'start_business', bizType: type, structure: 'llc', name: 'Testco' })
  s.pending = []
  return s
}

describe('owner salary', () => {
  it('goes up to about twice what a hired CEO would make', () => {
    const s = owner('coffee_shop')
    const b = s.businesses[0]
    expect(maxOwnerPay(b)).toBeGreaterThanOrEqual(200_000)
    b.lastYear.revenue = 1e9
    expect(fairOwnerPay(b)).toBeGreaterThan(3_000_000)
    expect(act(s, { type: 'biz_settings', businessId: b.id, settings: { ownerPay: 10_000_000 } }).businesses[0].ownerPay).toBe(10_000_000)
    b.lastYear.revenue = 1e6
    expect(act(s, { type: 'biz_settings', businessId: b.id, settings: { ownerPay: 10_000_000 } })).toBe(s)
  })
})

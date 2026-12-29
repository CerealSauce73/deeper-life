import { describe, expect, it } from 'vitest'
import { act, newGame } from './engine'
import { groups, groupsTick } from './groups'
import { builderCut, controls, dealerCut, fareCut, perkRows, supplyCut } from './perks'
import { sellFee } from './realestate'
import { refreshMarket } from './realestate'
import { creditPremium } from './credit'
import { Rng } from './rng'
import type { BusinessType, GameState } from './types'

function owner(...types: BusinessType[]): GameState {
  let s = newGame({ seed: 11, firstName: 'Test', gender: 'male' })
  s.character.age = 35
  s.education.degrees = ['high_school', 'bachelor', 'mba', 'law', 'medicine']
  s.education.major = 'business'
  s.money = 500_000_000
  refreshMarket(s, new Rng(11))
  for (const t of types) s = act(s, { type: 'start_business', bizType: t, structure: 'llc', name: `Co ${t}` })
  return s
}

describe('company perks', () => {
  it('need more than half of the company', () => {
    const s = owner('construction')
    expect(controls(s, 'construction')).toBe(true)
    expect(builderCut(s)).toBe(0.85)
    s.businesses[0].ownership = 0.5
    expect(controls(s, 'construction')).toBe(false)
    expect(builderCut(s)).toBe(1)
    expect(perkRows(s)[0].active).toBe(false)
  })

  it('cover selling, lending, cars, flights and supplies', () => {
    const none = owner()
    const s = owner('real_estate_firm', 'bank', 'car_dealership', 'airline', 'farm', 'trucking')
    expect(sellFee(s)).toBeLessThan(sellFee(none))
    expect(creditPremium(s)).toBeLessThan(creditPremium(none))
    expect(dealerCut(s)).toBeLessThan(1)
    expect(fareCut(s)).toBeLessThan(1)
    expect(supplyCut(s, 'restaurant', 'x')).toBeLessThan(supplyCut(none, 'restaurant', 'x'))
  })
})

describe('the consolidated view', () => {
  it('lists casinos and media next to your businesses and keeps their yearly totals', () => {
    const s = owner('restaurant')
    s.casinos = {
      owned: [{ id: 'c1', name: 'Lucky', city: 'us/nv/las-vegas', kind: 'card_room', value: 5e6, boughtFor: 5e6, since: 30, rating: 50, edge: 'normal', whales: false, show: 'none', lastYear: { revenue: 2e6, costs: 1e6, profit: 1e6 } }],
      gambling: { wagered: 0, net: 0 },
    } as unknown as GameState['casinos']
    const rows = groups(s)
    expect(rows.find((r) => r.kind === 'casino')?.value).toBe(5e6)
    groupsTick(s)
    expect(s.groupBooks?.casino?.length).toBe(1)
  })
})

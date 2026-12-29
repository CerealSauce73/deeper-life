import { describe, expect, it } from 'vitest'
import { act, newGame } from './engine'
import { casinosOf, type Casino } from './casino'
import { holdcoTick, listingOf, marketCap } from './holdco'
import { balanceSheet, netWorth } from './money'
import { Rng } from './rng'
import type { GameState } from './types'

const casino = (id: string, value: number, profit: number): Casino => ({
  id,
  name: `Casino ${id}`,
  city: 'las_vegas',
  kind: 'resort',
  value,
  boughtFor: value,
  since: 30,
  rating: 70,
  edge: 'standard',
  whales: false,
  show: 'none',
  lastYear: { revenue: profit * 4, costs: profit * 3, profit },
})

function tycoon(): GameState {
  const s = newGame({ seed: 5, firstName: 'Max', lastName: 'Stone', gender: 'male' })
  s.character.age = 50
  s.money = 2e9
  s.casinos = { owned: [casino('a', 1e9, 90e6), casino('b', 600e6, 50e6)], gambling: casinosOf(s).gambling }
  return s
}

describe('public holding companies', () => {
  it('lists the casino company, sells a stake and makes every casino a subsidiary', () => {
    let s = tycoon()
    const cash = s.money
    s = act(s, { type: 'hold_ipo', kind: 'casino', float: 0.3 })
    const l = listingOf(s, 'casino')!
    expect(l).toBeTruthy()
    expect(l.ownership).toBeCloseTo(0.7)
    expect(s.money).toBeGreaterThan(cash + 200e6)
    expect(casinosOf(s).owned.every((c) => c.held)).toBe(true)
    expect(s.holdings!.casino!.name).toBe('Stone Resorts')
  })

  it('pays outside shareholders their part, corporate tax and listing costs', () => {
    let s = tycoon()
    s = act(s, { type: 'hold_ipo', kind: 'casino', float: 0.3 })
    const r = holdcoTick(s, new Rng(1))
    const l = listingOf(s, 'casino')!.last!
    expect(l.tax).toBeGreaterThan(20e6)
    expect(l.outside).toBeCloseTo((140e6 - l.costs - l.tax) * 0.3, -2)
    expect(r.expenses).toBe(l.costs + l.tax + l.outside)
  })

  it('counts only your share on the balance sheet', () => {
    let s = tycoon()
    s = act(s, { type: 'hold_ipo', kind: 'casino', float: 0.4 })
    const l = listingOf(s, 'casino')!
    const sheet = balanceSheet(s)
    expect(sheet.debts.some((d) => d.label.includes('Outside shareholders'))).toBe(true)
    const casinos = sheet.assets.find((a) => a.label === 'Casinos')!.value
    const outside = sheet.debts.find((d) => d.label.includes('Outside shareholders'))!.value
    expect(outside).toBeCloseTo(casinos * 0.4, -3)
    expect(netWorth(s)).toBeGreaterThan(0)
    void l
  })

  it('pays a special dividend when a subsidiary is sold, and issues shares for new ones', () => {
    let s = tycoon()
    s = act(s, { type: 'hold_ipo', kind: 'casino', float: 0.3 })
    s.casinos!.owned = s.casinos!.owned.filter((c) => c.id !== 'b')
    holdcoTick(s, new Rng(2))
    expect(listingOf(s, 'casino')!.last!.special).toBe(Math.round(600e6 * 0.3))
    s.casinos!.owned.push(casino('c', 500e6, 40e6))
    const before = listingOf(s, 'casino')!.ownership
    s = act(s, { type: 'hold_move', kind: 'casino' })
    expect(listingOf(s, 'casino')!.ownership).toBeGreaterThan(before)
    expect(s.casinos!.owned.find((c) => c.id === 'c')!.held).toBe(true)
  })

  it('takes the company private at a premium', () => {
    let s = tycoon()
    s = act(s, { type: 'hold_ipo', kind: 'casino', float: 0.2 })
    const l = listingOf(s, 'casino')!
    const cost = marketCap(l) * 0.2 * 1.3
    const cash = s.money
    s = act(s, { type: 'hold_private', kind: 'casino' })
    expect(listingOf(s, 'casino')).toBeUndefined()
    expect(cash - s.money).toBeCloseTo(cost, -3)
  })
})

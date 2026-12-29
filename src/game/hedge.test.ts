import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { hedgeOf, hedgeYear, outside } from './hedge'
import { netWorth } from './money'
import { refreshMarket } from './realestate'
import { Rng } from './rng'
import type { GameState } from './types'

function founder(seed = 3): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'male' })
  s.character.age = 30
  s.stats = { health: 90, happiness: 80, smarts: 85, looks: 70 }
  s.education.degrees = ['high_school', 'bachelor', 'mba']
  s.education.major = 'business'
  s.money = 50_000_000
  refreshMarket(s, new Rng(seed))
  return act(s, { type: 'start_business', bizType: 'hedge_fund', structure: 'llc', name: 'Ridge' })
}
const fund = (s: GameState) => s.businesses[0]
const year = (s: GameState) => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true } }
}

describe('hedge funds', () => {
  it('start with your own book, seed money and 2 and 20', () => {
    const h = fund(founder()).hedge!
    expect(h.aum).toBe(50_000_000)
    expect(h.pms).toHaveLength(1)
    expect(h.pms[0].self).toBe(true)
    expect(h.mgmt).toBe(0.02)
    expect(h.perf).toBe(0.2)
  })

  it('charges a performance fee only above the high-water mark', () => {
    const s = founder()
    const b = fund(s)
    const h = b.hedge!
    h.hwm = 200
    h.nav = 100
    s.stocks.change = 0.3
    const r = hedgeYear(s, b, new Rng(1), 70)
    // Far below the old high, so only the management fee is earned.
    expect(r.revenue).toBeLessThanOrEqual(Math.round(50_000_000 * 0.02) + 1)
  })

  it('pays PMs only after they earn back their losses', () => {
    const s = founder()
    s.businesses[0].hedge!.candidates[0].guarantee = 0
    const t = act(s, { type: 'hf', businessId: fund(s).id, hf: { op: 'hire', index: 0 } })
    const b = fund(t)
    const pm = b.hedge!.pms.find((p) => !p.self)!
    pm.capital = 10_000_000
    pm.deficit = 1e12
    hedgeYear(t, b, new Rng(5), 70)
    expect(pm.lastPay).toBe(0)
  })

  it('loses investors after a disaster, and a lockup slows the exit', () => {
    const run = (lockup: number) => {
      const s = founder()
      const b = fund(s)
      const h = b.hedge!
      h.lockup = lockup
      h.aum = 1e9
      h.pms[0].capital = 9e8
      h.leverage = 'max'
      h.stop = 'none'
      s.stocks.change = -0.4
      hedgeYear(s, b, new Rng(9), 20)
      return h.aum
    }
    expect(run(0)).toBeLessThan(6e8)
    expect(run(3)).toBeGreaterThan(run(0))
  })

  it('keeps your own money fee-free and gives it back when the fund closes', () => {
    let s = founder()
    s = act(s, { type: 'hf', businessId: fund(s).id, hf: { op: 'invest', amount: 10_000_000 } })
    expect(fund(s).hedge!.own).toBe(10_000_000)
    expect(outside(fund(s).hedge!)).toBe(50_000_000)
    const before = netWorth(s)
    expect(before).toBeGreaterThan(0)
    const money = s.money
    s = act(s, { type: 'biz_sell', businessId: fund(s).id })
    expect(s.money).toBeGreaterThanOrEqual(money + 10_000_000)
  })

  it('gives an old one-pile fund PMs to run the money', () => {
    const s = founder()
    const b = fund(s)
    delete b.hedge
    b.scale = 500 // $10B in the old units
    const h = hedgeOf(s, b)
    expect(h.model).toBe('multi')
    expect(h.pms.length).toBeGreaterThan(5)
    expect(h.pms.reduce((sum, p) => sum + p.capital, 0)).toBeLessThanOrEqual(h.aum)
  })

  it('runs for decades without breaking', () => {
    let s = founder(7)
    for (let i = 0; i < 25 && fund(s); i++) {
      s = act(s, { type: 'hf', businessId: fund(s).id, hf: { op: 'raise' } })
      s = year(s)
    }
    const b = fund(s)
    if (b) {
      expect(Number.isFinite(b.hedge!.aum)).toBe(true)
      expect(b.hedge!.history.length).toBeGreaterThan(5)
    }
  })
})

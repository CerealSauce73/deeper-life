import { describe, expect, it } from 'vitest'
import { SECONDARY_DISCOUNT, angelValue, refreshDeals } from './angel'
import { act, ageDown, ageUp, canAgeDown, newGame } from './engine'
import { migrate } from './migrate'
import { netWorth } from './money'
import { refreshMarket } from './realestate'
import { Rng } from './rng'
import type { GameState } from './types'

function adult(tweak: (s: GameState) => void = () => {}, seed = 91): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'male' })
  s.character.age = 40
  s.log = []
  s.stats = { health: 80, happiness: 80, smarts: 80, looks: 80 }
  refreshMarket(s, new Rng(seed))
  refreshDeals(s, new Rng(seed))
  tweak(s)
  return s
}

const quietYear = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true } }
}

describe('angel investing', () => {
  it('buys a slice of a startup at its valuation and can sell it at a discount', () => {
    let s = adult((x) => (x.money = 10_000_000))
    const d = s.angel.deals[0]
    const worth = netWorth(s)
    s = act(s, { type: 'angel_invest', dealId: d.id, amount: d.minCheck })
    expect(s.angel.stakes).toHaveLength(1)
    expect(s.angel.stakes[0].stake).toBeCloseTo(d.minCheck / d.valuation)
    expect(s.angel.deals.some((x) => x.id === d.id)).toBe(false)
    expect(netWorth(s)).toBeCloseTo(worth, -1)
    // Too big a check is refused.
    const e = s.angel.deals[0]
    expect(act(s, { type: 'angel_invest', dealId: e.id, amount: e.maxCheck + 5_000 })).toBe(s)
    const before = s.money
    s = act(s, { type: 'angel_sell', stakeId: d.id })
    expect(s.angel.stakes).toHaveLength(0)
    expect(s.money).toBeCloseTo(before + d.minCheck * SECONDARY_DISCOUNT, -1)
  })

  it('startups live, raise, sell or die over the years', () => {
    let s = adult((x) => (x.money = 50_000_000))
    for (let y = 0; y < 3; y++) {
      for (const d of [...s.angel.deals]) s = act(s, { type: 'angel_invest', dealId: d.id, amount: d.minCheck })
      s = quietYear(s)
    }
    for (let y = 0; y < 12; y++) s = quietYear(s)
    const a = s.angel
    expect(a.invested).toBeGreaterThan(0)
    expect(a.exits + a.failures + a.stakes.length).toBeGreaterThanOrEqual(9)
    expect(angelValue(s)).toBeGreaterThanOrEqual(0)
  })
})

describe('age down', () => {
  it('goes back a year, trimming the log', () => {
    const s0 = adult((x) => (x.money = 1_000_000))
    expect(canAgeDown(s0)).toBe(false)
    const s1 = quietYear(s0)
    expect(canAgeDown(s1)).toBe(true)
    const back = ageDown(s1)
    expect(back.character.age).toBe(40)
    expect(back.money).toBe(1_000_000)
    expect(back.log).toHaveLength(s0.log.length)
    expect(back.past).toHaveLength(0)
    expect(back.rewinds).toBe(1)
  })

  it('replays the same markets and deals, but rerolls your own luck', () => {
    const s0 = adult((x) => (x.money = 1_000_000))
    const first = quietYear(s0)
    const again = quietYear(ageDown(first))
    const prices = (s: GameState) => s.stocks.stocks.map((x) => `${x.ticker}:${x.price}`)
    expect(prices(again)).toEqual(prices(first))
    expect(again.market.index).toBe(first.market.index)
    expect(again.angel.deals.map((d) => d.name)).toEqual(first.angel.deals.map((d) => d.name))
    expect(again.rngState).not.toBe(first.rngState)
  })

  it('remembers only the last ten years', () => {
    let s = adult()
    for (let i = 0; i < 14; i++) s = quietYear(s)
    expect(s.past).toHaveLength(10)
    for (let i = 0; i < 10; i++) s = ageDown(s)
    expect(s.character.age).toBe(44)
    expect(ageDown(s)).toBe(s)
  })
})

describe('saves', () => {
  it('renames generic luxury items to real models in a version 7 save', () => {
    const s = adult() as unknown as Record<string, unknown> & GameState
    s.lifestyle.items.push({ id: 'l1', kind: 'motor_yacht', name: 'Motor yacht', category: 'boat', value: 2_000_000, boughtFor: 2_500_000, since: 39 })
    const raw = { ...s, version: 7 } as Record<string, unknown>
    for (const k of ['angel', 'worldSeed', 'past', 'rewinds']) delete raw[k]
    const m = migrate(raw)!
    expect(m.version).toBe(10)
    expect(m.lifestyle.items[0]).toMatchObject({ kind: 'sunseeker_68', name: 'Sunseeker Manhattan 68', value: 2_000_000 })
    expect(m.angel.stakes).toEqual([])
    expect(m.past).toEqual([])
  })
})

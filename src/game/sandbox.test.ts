import { describe, expect, it } from 'vitest'
import { CAREERS, missingRequirement } from './careers'
import { act, ageDown, ageUp, cheat, choose, newGame } from './engine'
import { migrate } from './migrate'
import { turn } from './vampire'
import type { GameState } from './types'

function sandboxAt(age: number, seed = 5): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'male', sandbox: true })
  s.character.age = age
  s.log = []
  return s
}

/** Ages up, always taking the first choice. */
function years(s: GameState, n: number): GameState {
  for (let i = 0; i < n && !s.dead; i++) {
    while (s.pending.length && !s.dead) s = choose(s, 0)
    s = ageUp(s)
  }
  return s
}

describe('sandbox', () => {
  it('is off for normal lives and can be turned on mid-life', () => {
    const s = newGame({ seed: 1 })
    expect(s.sandbox).toBeNull()
    expect(cheat(s, { type: 'add_cash', amount: 1000 })).toBe(s)
    const on = cheat(s, { type: 'enable' })
    expect(on.sandbox).not.toBeNull()
    expect(cheat(on, { type: 'add_cash', amount: 1000 }).money).toBe(on.money + 1000)
  })

  it('adds and sets cash, and pays a yearly allowance', () => {
    let s = sandboxAt(30)
    s = cheat(s, { type: 'set_cash', amount: 5_000_000 })
    expect(s.money).toBe(5_000_000)
    s = cheat(s, { type: 'yearly_cash', amount: 1_000_000 })
    const before = s.money
    s = ageUp(s)
    expect(s.log.some((e) => e.text.includes('yearly allowance'))).toBe(true)
    expect(s.lastYear.income).toBeGreaterThanOrEqual(1_000_000)
    expect(s.money).toBeGreaterThan(before)
  })

  it('wipes debt', () => {
    let s = sandboxAt(30)
    s.loans.push({ id: 'l1', kind: 'student', balance: 40_000, rate: 0.05, payment: 5000 })
    s.money = -10_000
    s = cheat(s, { type: 'clear_debt' })
    expect(s.loans).toHaveLength(0)
    expect(s.money).toBe(0)
  })

  it('keeps vampire hunters from staking you', () => {
    let s = sandboxAt(40)
    turn(s, 'a stranger')
    s = cheat(s, { type: 'toggle', key: 'noStaking', on: true })
    for (let i = 0; i < 40; i++) {
      s.vampire!.exposure = 90
      s = cheat(s, { type: 'force_event', eventId: 'vampire_hunters' })
      while (s.pending.length) s = choose(s, 0)
      expect(s.dead).toBeFalsy()
    }
    expect(s.log.some((e) => e.text.includes('splintered'))).toBe(true)
  })

  it('locks stats and keeps an immortal character alive', () => {
    let s = sandboxAt(40)
    s = cheat(s, { type: 'max_stats' })
    s = cheat(s, { type: 'lock_stats', on: true })
    s = cheat(s, { type: 'toggle', key: 'immortal', on: true })
    s = years(s, 100)
    expect(s.dead).toBe(false)
    expect(s.character.age).toBe(140)
    expect(Object.values(s.stats).every((v) => v === 100)).toBe(true)
  })

  it('forces the stock and housing market for one year', () => {
    let s = sandboxAt(30)
    s = cheat(s, { type: 'stock_move', change: -0.4 })
    s = cheat(s, { type: 'housing_move', change: 0.25 })
    const idx = s.stocks.stocks.find((x) => x.ticker === 'IDX')!.price
    s = ageUp(s)
    expect(s.stocks.change).toBe(-0.4)
    expect(s.stocks.stocks.find((x) => x.ticker === 'IDX')!.price).toBeCloseTo(idx * 0.6, 1)
    expect(s.market.change).toBe(0.25)
    expect(s.sandbox!.stockMove).toBeNull()
    s = ageUp({ ...s, pending: [] })
    expect(s.stocks.change).not.toBe(-0.4)
  })

  it('sets a stock price', () => {
    const s = cheat(sandboxAt(30), { type: 'set_price', ticker: 'IDX', price: 777 })
    expect(s.stocks.stocks.find((x) => x.ticker === 'IDX')!.price).toBe(777)
  })

  it('forces events now and queues them for next year', () => {
    let s = sandboxAt(50)
    s = cheat(s, { type: 'force_event', eventId: 'heart_attack' })
    expect(s.log.length + s.pending.length).toBeGreaterThan(0)
    s = sandboxAt(50)
    s = cheat(s, { type: 'toggle', key: 'noRandomEvents', on: true })
    s = cheat(s, { type: 'queue_event', eventId: 'heart_attack' })
    expect(s.sandbox!.queued).toEqual(['heart_attack'])
    s = ageUp(s)
    expect(s.sandbox!.queued).toEqual([])
    expect(s.seen.heart_attack).toBe(51)
  })

  it('refuses events that do not fit this life', () => {
    const s = sandboxAt(30)
    // Needs a partner to cheat on.
    expect(cheat(s, { type: 'force_event', eventId: 'cheating_temptation' })).toBe(s)
  })

  it('skips a pending event', () => {
    let s = sandboxAt(50)
    s.pending = [{ eventId: 'cheating_temptation', text: 'x' }]
    s = cheat(s, { type: 'skip_event' })
    expect(s.pending).toHaveLength(0)
  })

  it('always succeeds at applications when asked', () => {
    const career = CAREERS.filter((c) => c.difficulty >= 0.4 && !c.minStats).find((c) => !missingRequirement(sandboxAt(30), c))
    for (let seed = 1; seed <= 30; seed++) {
      let s = sandboxAt(30, seed)
      s.stats.smarts = 5
      s.stats.looks = 5
      s.stats.happiness = 5
      s = cheat(s, { type: 'toggle', key: 'alwaysSucceed', on: true })
      if (career) {
        // Full-time jobs go through an interview and an offer.
        let h = act(s, { type: 'apply_job', careerId: career.id })
        while (h.pending.length) h = choose(h, 0)
        expect(h.job?.careerId).toBe(career.id)
      }
      expect(choose(act(s, { type: 'find_date' }), 0).family.some((r) => r.relation === 'partner')).toBe(true)
    }
  })

  it('hands out jobs, promotions, degrees and people', () => {
    let s = sandboxAt(30)
    s = cheat(s, { type: 'get_job', careerId: 'fast_food', level: 0 })
    expect(s.job?.careerId).toBe('fast_food')
    s = cheat(s, { type: 'promote' })
    expect(s.job?.level).toBe(1)
    s = cheat(s, { type: 'grant_degree', degree: 'law' })
    expect(s.education.degrees).toEqual(expect.arrayContaining(['high_school', 'bachelor', 'law']))
    s = cheat(s, { type: 'add_person', relation: 'partner' })
    s = cheat(s, { type: 'marry' })
    expect(s.family.some((r) => r.relation === 'spouse')).toBe(true)
    s = cheat(s, { type: 'add_person', relation: 'child' })
    expect(s.family.some((r) => r.relation === 'child' && r.age === 0)).toBe(true)
  })

  it('gets you out of prison and brings you back to life', () => {
    let s = sandboxAt(40)
    s.flags.prison_until = 50
    s.flags.convicted = 'fraud'
    s = cheat(s, { type: 'free_from_prison' })
    expect(s.flags.prison_until).toBeUndefined()
    s = cheat(s, { type: 'clear_record' })
    expect(s.flags.convicted).toBeUndefined()
    s = { ...s, dead: true, causeOfDeath: 'test' }
    expect(cheat(s, { type: 'add_cash', amount: 1 })).toBe(s)
    s = cheat(s, { type: 'revive' })
    expect(s.dead).toBe(false)
    expect(ageUp(s).character.age).toBe(41)
  })

  it('keeps sandbox settings through an Age Down', () => {
    let s = newGame({ seed: 3 })
    s = years(s, 3)
    s = cheat(s, { type: 'enable' })
    s = cheat(s, { type: 'yearly_cash', amount: 500 })
    s = ageDown(s)
    expect(s.sandbox?.yearlyCash).toBe(500)
  })

  it('upgrades version 8 saves as normal lives', () => {
    const v8 = { ...newGame({ seed: 2 }), version: 8 } as Record<string, unknown>
    delete v8.sandbox
    const s = migrate(v8)!
    expect(s.version).toBe(10)
    expect(s.sandbox).toBeNull()
  })
})

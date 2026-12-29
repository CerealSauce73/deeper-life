import { describe, expect, it } from 'vitest'
import { incomeStatement } from './accounting'
import { act, ageUp, cheat, choose, newGame } from './engine'
import { EVENTS_BY_ID } from './events'
import { inboxOf } from './inbox'
import { health, loanLimit, opsOf } from './ops'
import { TYPICAL_CITY } from './places'
import type { Business, GameState } from './types'

function owner(type: 'restaurant' | 'tech_startup' | 'coffee_shop' = 'restaurant', seed = 7): GameState {
  let s = newGame({ seed, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = 30
  s.money = 10_000_000
  s.stats = { health: 80, happiness: 80, smarts: 80, looks: 80 }
  s.pending = []
  s = act(s, { type: 'start_business', bizType: type, structure: 'llc', name: 'Testco' })
  return s
}
const year = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true } }
}
const b = (s: GameState): Business => s.businesses[0]

describe('business performance', () => {
  it('tracks customers, staff, rivals and a health grade after a year', () => {
    const s = year(owner())
    const o = b(s).ops!
    expect(o.rivals.length).toBeGreaterThanOrEqual(2)
    expect(o.share).toBeGreaterThan(0)
    expect(o.share).toBeLessThan(1)
    expect(o.history.length).toBe(1)
    expect(health(b(s)).grade).toMatch(/^[A-F]$/)
    expect(inboxOf(s).some((m) => m.subject === 'Testco: year in review')).toBe(true)
  })

  it('better pay and benefits lift morale but cost more', () => {
    let cheap = year(owner())
    let rich = act(cheap, { type: 'biz_ops', businessId: b(cheap).id, set: { wages: 'high', benefits: 'great' } })
    cheap = act(cheap, { type: 'biz_ops', businessId: b(cheap).id, set: { wages: 'low', benefits: 'none' } })
    for (let i = 0; i < 3; i++) {
      cheap = year(cheap)
      rich = year(rich)
    }
    expect(b(rich).ops!.morale).toBeGreaterThan(b(cheap).ops!.morale + 15)
    const books = b(rich).books[b(rich).books.length - 1]
    expect(books.benefits).toBeGreaterThan(0)
    expect(incomeStatement(books).some((l) => l.label === 'Employee benefits')).toBe(true)
  })

  it('R&D shows up as a cost and builds innovation', () => {
    let s = year(owner('tech_startup'))
    s = act(s, { type: 'biz_ops', businessId: b(s).id, set: { rnd: 0.15 } })
    s = year(s)
    expect(b(s).books[b(s).books.length - 1].rnd).toBeGreaterThan(0)
    expect(b(s).ops!.innovation).toBeGreaterThan(10)
  })

  it('borrows and repays a business loan, which the books carry', () => {
    let s = year(owner())
    const id = b(s).id
    s = act(s, { type: 'biz_borrow', businessId: id, amount: 100_000 })
    expect(b(s).ops!.debt).toBe(100_000)
    expect(act(s, { type: 'biz_borrow', businessId: id, amount: loanLimit(b(s)) })).toBe(s)
    s = year(s)
    const y = b(s).books[b(s).books.length - 1]
    expect(y.interest).toBe(8_000)
    expect(y.debt).toBe(100_000)
    expect(y.borrowed).toBe(100_000)
    s = act({ ...s, businesses: [{ ...b(s), cash: 1_000_000 }] }, { type: 'biz_repay', businessId: id })
    expect(b(s).ops!.debt).toBe(0)
  })

  it('pays dividends to you from profit', () => {
    let s = year(owner('coffee_shop'))
    s.businesses[0].cash = 1_000_000
    s = act(s, { type: 'biz_ops', businessId: b(s).id, set: { dividends: 'most' } })
    let paid = false
    for (let i = 0; i < 5 && !paid; i++) {
      const before = b(s).cash
      s = year(s)
      if (b(s).lastYear.profit > 0) paid = b(s).books[b(s).books.length - 1].distributions > 0
      void before
    }
    expect(paid).toBe(true)
  })

  it('layoffs cut staff and morale', () => {
    const s = year(owner())
    const after = act(s, { type: 'biz_layoffs', businessId: b(s).id })
    expect(b(after).staffing).toBe('lean')
    expect(b(after).ops!.morale).toBeLessThan(b(s).ops!.morale)
  })

  it('buys out a rival', () => {
    let s = year(owner())
    s.businesses[0].cash = 50_000_000
    const rival = b(s).ops!.rivals[0]
    s = act(s, { type: 'biz_acquire', businessId: b(s).id, rival: rival.name })
    expect(b(s).ops!.rivals.some((r) => r.name === rival.name)).toBe(false)
    expect(b(s).locations).toBeGreaterThan(1)
  })
})

describe('executives', () => {
  it('can get a raise and a bonus in the same year, and you can set their pay', () => {
    let s = year(owner())
    s = act(s, { type: 'biz_hire', businessId: b(s).id, role: 'cfo' })
    b(s).cash = 10_000_000
    const start = b(s).execs.cfo!.salary
    s = act(s, { type: 'exec_review', businessId: b(s).id, role: 'cfo', kind: 'raise' })
    s = act({ ...s, pending: [] }, { type: 'exec_review', businessId: b(s).id, role: 'cfo', kind: 'bonus' })
    expect(b(s).execs.cfo!.salary).toBe(Math.round(start * 1.1))
    expect(b(s).cash).toBeLessThan(10_000_000)
    const target = b(s).execs.cfo!.salary * 2
    s = act({ ...s, pending: [] }, { type: 'exec_pay', businessId: b(s).id, role: 'cfo', salary: target })
    expect(b(s).execs.cfo!.salary).toBe(target)
  })

  it('get traits, grades and reviews, and their skill shows after a year', () => {
    let s = year(owner())
    s = act(s, { type: 'biz_hire', businessId: b(s).id, role: 'cfo' })
    const e = b(s).execs.cfo!
    expect(e.trait).toBeTruthy()
    expect(e.since).toBe(31)
    s = year(s)
    const graded = b(s).execs.cfo
    if (graded) {
      expect(graded.grade).toMatch(/^[A-F]$/)
      expect(graded.review).toBeTruthy()
    }
  })

  it('headhunts a star for a signing bonus, and firing costs severance', () => {
    let s = year(owner())
    s.businesses[0].cash = 5_000_000
    s = act(s, { type: 'exec_headhunt', businessId: b(s).id, role: 'cmo' })
    const star = b(s).execs.cmo!
    expect(star.skill).toBeGreaterThanOrEqual(80)
    const cash = b(s).cash
    s = act(s, { type: 'biz_fire', businessId: b(s).id, role: 'cmo' })
    expect(b(s).cash).toBe(cash - Math.round(star.salary * 0.5))
  })

  it('a poaching popup can keep a star with a raise', () => {
    let s = year(owner())
    s.businesses[0].cash = 5_000_000
    s = act(s, { type: 'exec_headhunt', businessId: b(s).id, role: 'coo' })
    const salary = b(s).execs.coo!.salary
    s.flags.ops_biz = b(s).id
    s.flags.ops_role = 'coo'
    s.pending = [{ eventId: 'exec_poached', text: EVENTS_BY_ID.exec_poached.text(s) }]
    s = choose(s, 0)
    expect(b(s).execs.coo!.salary).toBe(Math.round(salary * 1.35))
  })
})

describe('sandbox business cheats', () => {
  it('a booming company grows every year', () => {
    let s = year(owner())
    s = cheat(s, { type: 'enable' })
    s = cheat(s, { type: 'biz_performance', businessId: b(s).id, level: 3 })
    const start = b(s).scale
    s = year(year(s))
    expect(b(s).scale).toBeGreaterThan(start * 4)
    s = cheat(s, { type: 'biz_performance', businessId: b(s).id, level: 0 })
    expect(opsOf(b(s)).forced).toBeUndefined()
  })

  it('sets numbers, stars and the board', () => {
    let s = year(owner())
    s = cheat(s, { type: 'enable' })
    const id = b(s).id
    s = cheat(s, { type: 'biz_set', businessId: id, satisfaction: 95, morale: 10, revenue: 5_000_000 })
    expect(b(s).ops!.satisfaction).toBe(95)
    expect(b(s).ops!.morale).toBe(10)
    expect(b(s).lastYear.revenue).toBe(5_000_000)
    s = cheat(s, { type: 'biz_set', businessId: id, share: 0.6 })
    expect(b(s).ops!.share).toBeGreaterThan(0.5)
    s = cheat(s, { type: 'biz_star_execs', businessId: id })
    expect(b(s).execs.cfo!.skill).toBe(98)
    expect(b(s).execs.ceo).toBeUndefined()
    s = cheat(s, { type: 'biz_board_lock', businessId: id, on: true })
    expect(b(s).ops!.boardLocked).toBe(true)
  })
})

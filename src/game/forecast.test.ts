import { describe, expect, it } from 'vitest'
import { newGame } from './engine'
import { forecast } from './forecast'
import { financeTick } from './money'
import { TYPICAL_CITY } from './places'
import { Rng } from './rng'

describe('next-year forecast', () => {
  it('knows salary and loan payments exactly, and the real year lands in the range', () => {
    const s = newGame({ seed: 4, firstName: 'Fay', gender: 'female', city: TYPICAL_CITY })
    s.character.age = 35
    s.money = 200_000
    s.job = { careerId: 'teacher', level: 1, salary: 120_000, performance: 60, yearsAtLevel: 1, yearsInCareer: 5 }
    s.loans.push({ id: 'l1', kind: 'auto', balance: 30_000, rate: 0.08, payment: 7_000 })
    const f = forecast(s)
    const salary = f.lines.find((l) => l.label === 'Salary')!
    expect(salary.fixed).toBe(true)
    const loans = f.lines.find((l) => l.label === 'Loan payments')!
    expect(loans).toMatchObject({ fixed: true, low: -7_000, high: -7_000 })
    // The forecast doesn't change the game.
    expect(s.money).toBe(200_000)
    for (const seed of [1, 2, 3]) {
      const g = structuredClone(s)
      g.books = []
      financeTick(g, new Rng(seed))
      const change = g.money - 200_000
      expect(change).toBeGreaterThanOrEqual(f.low)
      expect(change).toBeLessThanOrEqual(f.high)
      expect(g.books![g.books!.length - 1].lines.Salary).toBe(salary.low)
    }
  })
})

describe('income statement detail', () => {
  it('breaks lines into parts that add up', () => {
    const s = newGame({ seed: 4, firstName: 'Fay', gender: 'female', city: TYPICAL_CITY })
    s.character.age = 35
    s.money = 200_000
    s.job = { careerId: 'teacher', level: 1, salary: 120_000, performance: 60, yearsAtLevel: 1, yearsInCareer: 5 }
    s.loans.push({ id: 'l1', kind: 'auto', balance: 30_000, rate: 0.08, payment: 7_000 })
    s.lifestyle.staff = { butler: 'Jeeves' } as typeof s.lifestyle.staff
    financeTick(s, new Rng(1))
    const y = s.books![s.books!.length - 1]
    expect(y.detail!['Loan payments']).toEqual({ 'Auto loan': -7_000 })
    expect(Object.keys(y.detail!['Toys, staff, security and offices'])).toContain('Staff: Butler')
    for (const [label, parts] of Object.entries(y.detail!)) expect(Object.values(parts).reduce((a, b) => a + b, 0)).toBeCloseTo(y.lines[label], 0)
  })
})

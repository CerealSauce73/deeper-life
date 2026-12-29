import { describe, expect, it } from 'vitest'
import { newGame } from './engine'
import { bankIncome, loanProblem } from './realestate'

describe('bank income', () => {
  it('counts sports pay and sponsors from the last two years', () => {
    const s = newGame({ seed: 4, firstName: 'Ray', gender: 'male' })
    s.character.age = 28
    expect(loanProblem(s, 11_000_000, 0.065, 25)).toBe('Income too low for the payments')
    s.books = [
      { age: 26, lines: { 'Sports contracts and sponsors': 50_000_000 }, endCash: 0, worth: 0 },
      { age: 27, lines: { 'Sports contracts and sponsors': 70_000_000, 'Underworld': 9e9 }, endCash: 0, worth: 0 },
    ]
    expect(bankIncome(s)).toBeGreaterThanOrEqual(60_000_000)
    expect(bankIncome(s)).toBeLessThan(61_000_000)
    expect(loanProblem(s, 11_000_000, 0.065, 25)).toBeNull()
  })
})

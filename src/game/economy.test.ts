import { describe, expect, it } from 'vitest'
import { ageUp, newGame } from './engine'
import { PHASES, economyTick, layoffFactor, loanShift, mortgageRate } from './economy'
import { refiOffer, refinance } from './realestate'
import type { GameState } from './types'

function grow(seed: number, years: number): GameState {
  let s = newGame({ seed })
  for (let i = 0; i < years; i++) {
    s = { ...s, pending: [] }
    s = ageUp(s)
  }
  return s
}

describe('economy', () => {
  it('runs a business cycle with recessions every decade or so', () => {
    const s = newGame({ seed: 11 })
    const seen: Record<string, number> = {}
    let starts = 0
    let prev = 'expansion'
    for (let y = 0; y < 2000; y++) {
      s.character.age = y % 100
      s.character.birthYear = 1900 + Math.floor(y / 100) * 100
      economyTick(s)
      const p = s.economy!.phase
      seen[p] = (seen[p] ?? 0) + 1
      if (p === 'recession' && prev !== 'recession') starts++
      prev = p
    }
    expect(Object.keys(seen).sort()).toEqual(Object.keys(PHASES).sort())
    expect(2000 / starts).toBeGreaterThan(7)
    expect(2000 / starts).toBeLessThan(18)
    expect(s.economy!.history.length).toBe(40)
  })

  it('cuts rates in a recession and raises them in a boom', () => {
    const s = newGame({ seed: 12 })
    s.stocks.rate = 0.04
    for (let i = 0; i < 3; i++) economyTick(s, 'recession')
    expect(s.stocks.rate).toBeLessThan(0.02)
    expect(s.economy!.unemployment).toBeGreaterThan(0.07)
    expect(layoffFactor(s)).toBeGreaterThan(2)
    expect(mortgageRate(s)).toBeLessThan(0.05)
    for (let i = 0; i < 3; i++) economyTick(s, 'boom')
    expect(s.stocks.rate).toBeGreaterThan(0.045)
    expect(loanShift(s)).toBeGreaterThan(0)
  })

  it('replays the same after Age Down because it runs on world luck', () => {
    const a = grow(21, 40)
    const b = grow(21, 40)
    expect(a.economy).toEqual(b.economy)
    expect(a.economy!.history[a.economy!.history.length - 1].stocks).toBe(a.stocks.change)
  })

  it('offers a refinance when rates fall far enough', () => {
    const s = grow(5, 30)
    s.properties.push({ id: 'p1', kind: 'home', value: 400_000 } as never)
    s.loans.push({ id: 'L1', kind: 'mortgage', propertyId: 'p1', balance: 300_000, rate: 0.08, payment: 26_000 })
    s.money = 50_000
    s.stocks.rate = 0.01
    const o = refiOffer(s, 'L1')
    expect(o).not.toBeNull()
    expect(o!.rate).toBeLessThan(0.07)
    const out = refinance(s, 'L1')
    expect(out?.money).toBe(-3000)
    s.stocks.rate = 0.09
    expect(refiOffer(s, 'L1')).toBeNull()
  })
})

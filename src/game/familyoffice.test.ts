import { describe, expect, it } from 'vitest'
import { act, newGame } from './engine'
import { bankRate, relationshipDiscount } from './credit'
import { MAIN, cioMix, cioRebalance } from './wealth'
import { Rng } from './rng'
import { officeTrustee } from './heirs'
import type { GameState } from './types'

const rich = (): GameState => {
  const s = newGame({ seed: 77, firstName: 'Ava', gender: 'female' })
  s.character.age = 45
  s.money = 2e9
  return s
}

describe('family office, CIO and private bank', () => {
  it('lets the CIO move money in and out of the main account and fund new managers from it', () => {
    let s = rich()
    s = act(s, { type: 'family_office', tier: 'single' })
    s = act(s, { type: 'wm_hire', firm: 'jpm' })
    expect(s.pros.advisor?.firm).toBe('jpm')
    s = act(s, { type: 'managed_deposit', amount: 500e6 })
    s = act(s, { type: 'wealth_cio', hire: true })
    expect(s.wealth?.cio).toBeTruthy()
    const before = s.managed.balance
    expect(before).toBeGreaterThan(400e6)
    {
      const cash = s.money
      s = act(s, { type: 'wealth_hire', firm: 'goldman', mandate: 'balanced', amount: 100e6, fromMain: true })
      expect(s.money).toBe(cash)
      expect(Math.round(s.managed.balance)).toBe(Math.round(before - 100e6))
      const slice = s.wealth!.slices[0]
      s = act(s, { type: 'wealth_move', from: slice.id, to: MAIN, amount: 50e6 })
      expect(Math.round(s.managed.balance)).toBe(Math.round(before - 50e6))
      s = act(s, { type: 'wealth_move', from: MAIN, to: slice.id, amount: 25e6 })
      expect(Math.round(s.wealth!.slices[0].balance)).toBe(75e6)
      expect(relationshipDiscount(s)).toBeGreaterThan(0.005)
      const base = bankRate({ ...s, pros: { ...s.pros, advisor: undefined } })
      expect(bankRate(s)).toBeLessThan(base)
    }
  })

  it('the CIO rebalances to the target mix and pulls money from laggards', () => {
    let s = rich()
    s = act(s, { type: 'family_office', tier: 'single' })
    expect(officeTrustee(s)).toBe(true)
    s = act(s, { type: 'wm_hire', firm: 'jpm' })
    s = act(s, { type: 'managed_deposit', amount: 1e9 })
    s = act(s, { type: 'wealth_cio', hire: true })
    s = act(s, { type: 'wealth_hire', firm: 'goldman', mandate: 'balanced', amount: 100e6, fromMain: true })
    s = act(s, { type: 'wealth_hire', firm: 'cio', mandate: 'balanced', amount: 100e6, fromMain: true })
    s = act(s, { type: 'wealth_policy', policy: { main: 0.4, inhouse: 0.3, cut: false } })
    cioRebalance(s, new Rng(1))
    const m = cioMix(s)
    for (const k of ['main', 'inhouse', 'outside'] as const) expect(Math.abs(m.now[k] - m.target[k])).toBeLessThan(m.total * 0.04)
    // An outside manager who has trailed for three years loses the money.
    const out = s.wealth!.slices.find((x) => x.firm !== 'cio')!
    out.history = [-0.1, -0.1, -0.1]
    s.wealth!.bench = [0.08, 0.08, 0.08]
    s.wealth!.policy = { main: 0.4, inhouse: 0.3, cut: true }
    s.wealth!.cio!.skill = 100
    cioRebalance(s, new Rng(2))
    expect(s.wealth!.slices.some((x) => x.id === out.id)).toBe(false)
  })
})

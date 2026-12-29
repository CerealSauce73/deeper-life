import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { calendarOf, galaProblem, wayIn } from './calendar'
import { netWorth } from './money'
import { RULES, RULE_IDS, billImpact, passChance, regulationOf, regulationYear } from './regulation'
import type { GameState } from './types'

const quiet = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true } }
}

function owner(type: 'pharma' | 'restaurant' = 'pharma'): GameState {
  let s = newGame({ seed: 21, firstName: 'Ray', gender: 'male' })
  s.character.age = 45
  s.money = 2e9
  s.education.degrees = ['high_school', 'bachelor', 'mba']
  s.education.major = 'biology'
  s = act(s, { type: 'start_business', bizType: type, structure: 'llc', name: 'Ray Co' })
  s.businesses[0].cash = 5e8
  return quiet(s)
}

describe('regulation', () => {
  it('every rule touches at least one industry with a real effect', () => {
    for (const id of RULE_IDS) {
      expect(RULES[id].effects.length).toBeGreaterThan(0)
      for (const e of RULES[id].effects) expect(e.revenue ?? e.cogs ?? e.wages ?? e.compliance).toBeDefined()
    }
  })

  it('a rule in force changes the books of the industries it touches', () => {
    const s = owner()
    const b = s.businesses[0]
    const lines = { revenue: 1e9, cogs: 3e8, wages: 2e8, rent: 1e7, marketing: 0, royalties: 0, execPay: 0, ownerPay: 0 }
    expect(regulationYear(s, b, { ...lines })).toBe(0)
    s.regulation = { rules: ['drug_pricing'], bills: [], past: [], spentTotal: 0 }
    const l2 = { ...lines }
    regulationYear(s, b, l2)
    expect(l2.revenue).toBe(9.2e8)
  })

  it('bills come up each year, lobbying moves the odds, and the vote happens next birthday', () => {
    let s = owner()
    const reg = regulationOf(s)
    expect(reg.bills.length).toBeGreaterThanOrEqual(2)
    const bill = reg.bills[0]
    const before = passChance(s, bill)
    s = act(s, { type: 'reg_lobby', rule: bill.rule, amount: 5_000_000, pass: true })
    const after = regulationOf(s).bills.find((b) => b.rule === bill.rule)!
    expect(after.spent).toBe(5_000_000)
    expect(passChance(s, after)).toBeGreaterThan(before)
    // Once per bill a year.
    const again = act(s, { type: 'reg_lobby', rule: bill.rule, amount: 1_000_000, pass: true })
    expect(regulationOf(again).bills.find((b) => b.rule === bill.rule)!.spent).toBe(5_000_000)
    s = quiet(s)
    expect(regulationOf(s).past.some((p) => p.rule === bill.rule && p.spent === 5_000_000)).toBe(true)
  })

  it('your own bill needs influence and lands on the floor', () => {
    let s = owner()
    s.politics.influence = 40
    const target = RULE_IDS.find((id) => !regulationOf(s).bills.some((b) => b.rule === id))!
    s = act(s, { type: 'reg_propose', rule: target })
    const b = regulationOf(s).bills.find((x) => x.rule === target)!
    expect(b.yours).toBe(true)
    expect(b.enact).toBe(true)
  })

  it('a bill that hurts your company shows a negative impact', () => {
    const s = owner()
    s.regulation = { rules: [], bills: [{ rule: 'drug_pricing', enact: true, spent: 0, shift: 0 }], past: [], spentTotal: 0 }
    expect(billImpact(s, s.regulation.bills[0])).toBeLessThan(0)
  })
})

describe('social calendar', () => {
  it('buying in, tying in and invitations each open doors', () => {
    const s = owner('restaurant')
    const worth = netWorth(s)
    expect('why' in wayIn(s, 'sun_valley', worth)).toBe(true)
    expect(wayIn(s, 'coachella', worth)).toMatchObject({ way: 'buy' })
    s.passions = { horses: [{ id: 'h1' } as never], lots: [], flights: [], trophies: [] }
    expect(wayIn(s, 'derby', worth)).toMatchObject({ way: 'tie' })
    s.calendar = { invites: ['wimbledon'], went: {} }
    expect(wayIn(s, 'wimbledon', worth)).toMatchObject({ way: 'invite' })
  })

  it('going costs money, adds people you met and only works once a year', () => {
    let s = owner('restaurant')
    const before = s.money
    const contacts = s.network?.contacts.length ?? 0
    s = act(s, { type: 'gala_go', gala: 'burning_man' })
    expect(s.money).toBeLessThan(before)
    expect(calendarOf(s).went.burning_man).toBe(1)
    expect(s.network!.contacts.length).toBeGreaterThanOrEqual(contacts)
    expect(galaProblem(s, 'burning_man', netWorth(s))).toMatch(/already/)
  })
})

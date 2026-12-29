import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { pledgeProgress } from './giving'
import { giftTax, trustFor } from './heirs'
import { DRINK_TYPE, LUXURY, salesTerms } from './luxury'
import { TYPICAL_CITY } from './places'
import type { GameState } from './types'

function rich(money = 2_000_000_000): GameState {
  const s = newGame({ seed: 9, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = 50
  s.log = []
  s.pending = []
  s.money = money
  s.family.push({ id: 'kid', firstName: 'Ava', lastName: 'Test', gender: 'female', age: 22, alive: true, relation: 'child', closeness: 70, since: 28 })
  return s
}

describe('heirs', () => {
  it('a trust leaves your cash, grows, and gift tax only starts past the exemption', () => {
    let s = rich()
    expect(giftTax(s, 1_000_000)).toBe(0)
    s = act(s, { type: 'trust_create', personId: 'kid', amount: 10_000_000, terms: 'staged' })
    expect(trustFor(s, 'kid')!.balance).toBe(10_000_000)
    expect(s.money).toBe(2_000_000_000 - 10_000_000)
    expect(giftTax(s, 100_000_000)).toBeGreaterThan(0)
  })

  it('mentoring builds readiness and you can name a successor', () => {
    let s = rich()
    s = act(s, { type: 'heir_mentor', personId: 'kid' })
    expect(s.family.find((r) => r.id === 'kid')!.groom ?? 0).toBeGreaterThan(0)
    s = act(s, { type: 'heir_successor', personId: 'kid' })
    expect(s.successor).toBe('kid')
  })
})

describe('giving', () => {
  it('a naming gift puts your name on a building and counts toward giving', () => {
    let s = rich()
    s = act(s, { type: 'naming_gift', institution: 'university', tier: 0, pledge: false })
    expect(s.named.length).toBeGreaterThan(0)
    expect(s.givenTotal ?? 0).toBeGreaterThan(0)
  })

  it('billionaires can sign the Giving Pledge', () => {
    let s = rich()
    s = act(s, { type: 'giving_pledge' })
    expect(s.givingPledge).toBeTruthy()
    expect(pledgeProgress(s).share).toBeGreaterThanOrEqual(0)
  })
})

describe('year in review', () => {
  it('builds a recap after a birthday', () => {
    const s = ageUp(ageUp(rich()))
    expect(s.recap).toBeTruthy()
    expect(s.recap!.to).toBe(s.character.age)
  })
})

describe('vehicles and bottles', () => {
  it('has discontinued collector cars sold only used', () => {
    for (const id of ['viper_rt10', 'viper_acr_2017', 'lexus_lfa', 'mclaren_f1', 'supra_mk4', 'buick_gnx']) {
      expect(LUXURY[id]?.category).toBe('car')
      expect(salesTerms(id).classic).toBe(true)
      expect(salesTerms(id).dealer).toBe(false)
    }
    expect(LUXURY.mclaren_f1.price).toBeGreaterThan(LUXURY.viper_rt10.price)
  })

  it('classics show up on the pre-owned market every year', () => {
    const s = ageUp(rich())
    const used = s.lifestyle.preowned ?? []
    expect(used.some((l) => salesTerms(l.kind).classic)).toBe(true)
  })

  it('has wine, whiskey and spirits', () => {
    const types = new Set(Object.values(DRINK_TYPE))
    expect([...types].sort()).toEqual(['spirits', 'whiskey', 'wine'])
    expect(LUXURY.pappy_23.category).toBe('wine')
    expect(LUXURY.macallan_1926.price).toBeGreaterThan(1_000_000)
  })
})

describe('favor requests', () => {
  it('contacts email asks, and helping banks a favor', async () => {
    const { favorsTick, openAsks } = await import('./favors')
    const { Rng } = await import('./rng')
    const s = rich()
    s.network = { contacts: [], invites: [], clubs: [], hostRep: 0, attended: 0, bets: [] }
    for (let i = 0; i < 20; i++)
      s.network.contacts.push({ id: `c${i}`, name: `Pat Lee${i}`, gender: 'male', age: 50, circle: 'politics', title: 'senator', worth: 5e7, closeness: 90, met: 'a gala', since: 40, seen: 50, owes: 0 })
    favorsTick(s, new Rng(3))
    const asks = openAsks(s)
    expect(asks.length).toBeGreaterThan(0)
    expect(asks.length).toBeLessThanOrEqual(3)
    const m = asks[0]
    const after = act(s, { type: 'favor_reply', mailId: m.id, yes: true })
    const c = after.network!.contacts.find((x) => x.id === m.ask!.contact)!
    expect(c.owes).toBeGreaterThan(0)
    expect(after.inbox!.find((x) => x.id === m.id)!.ask!.answer).toBe('yes')
  })
})

describe('gifts', () => {
  it('bigger gifts mean more, and a house changes hands', () => {
    let s = rich()
    const before = s.family.find((r) => r.id === 'kid')!.closeness
    s = act(s, { type: 'give_gift', personId: 'kid', gift: { kind: 'store', id: 'flowers' } })
    const mid = s.family.find((r) => r.id === 'kid')!.closeness
    expect(mid).toBeGreaterThan(before)
    s = act(s, { type: 'give_gift', personId: 'kid', gift: { kind: 'boutique', id: 'margaux_case' } })
    expect(s.family.find((r) => r.id === 'kid')!.gifts!.length).toBe(2)
    s.properties.push({ ...(s.properties[0] ?? {}), id: 'house1', kind: 'home', use: 'vacant', address: '1 Gift Ln', value: 2_000_000, boughtFor: 2_000_000 } as never)
    s = act(s, { type: 'give_gift', personId: 'kid', gift: { kind: 'property', id: 'house1' } })
    expect(s.properties.some((q) => q.id === 'house1')).toBe(false)
    expect(s.giftsGiven).toBeGreaterThan(1_900_000)
  })
})

describe('chief of staff hunts', () => {
  it('finds a rare car and you can buy it privately', async () => {
    const { huntTargets, chiefDeals } = await import('./chief')
    let s = rich()
    s = act(s, { type: 'hire_chief', tier: 'elite' })
    expect(huntTargets('car')).toContain('viper_rt10')
    let found = false
    for (let i = 0; i < 6 && !found; i++) {
      s = act({ ...s, rngState: s.rngState + i }, { type: 'cos_hunt', kind: 'viper_rt10' })
      found = chiefDeals(s).length > 0
    }
    expect(found).toBe(true)
    const d = chiefDeals(s)[0]
    s = act(s, { type: 'cos_accept', dealId: d.id })
    expect(s.lifestyle.items.some((i) => i.kind === 'viper_rt10')).toBe(true)
  })
})

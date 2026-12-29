import { describe, expect, it } from 'vitest'
import { act, ageUp, choose, continueAs, newGame } from './engine'
import { planEstate, successors } from './legacy'
import { migrate } from './migrate'
import { netWorth } from './money'
import { Rng } from './rng'
import { refreshMarket } from './realestate'
import type { GameState } from './types'
import { createPerson } from './util'

/** A 60-year-old with a spouse, a grown son and a young daughter. */
function family(tweak: (s: GameState) => void = () => {}, seed = 12): GameState {
  const s = newGame({ seed, firstName: 'Rich', lastName: 'Vale', gender: 'male' })
  s.character.age = 60
  s.log = []
  s.stats = { health: 80, happiness: 80, smarts: 90, looks: 70 }
  const rng = new Rng(seed)
  refreshMarket(s, rng)
  for (const p of s.family) p.alive = false
  createPerson(s, rng, 'spouse', { gender: 'female', age: 58, lastName: 'Vale' })
  const son = createPerson(s, rng, 'child', { gender: 'male', age: 30, lastName: 'Vale', closeness: 70 })
  son.firstName = 'Sam'
  const girl = createPerson(s, rng, 'child', { gender: 'female', age: 9, lastName: 'Vale', closeness: 90 })
  girl.firstName = 'Ivy'
  s.money = 40_000_000
  tweak(s)
  return s
}

const kid = (s: GameState, name: string) => s.family.find((r) => r.firstName === name)!

function dead(s: GameState): GameState {
  return { ...s, dead: true, causeOfDeath: 'old age', character: { ...s.character, alive: false }, pending: [] }
}

describe('estate planning', () => {
  it("doesn't pass your debts on to your heirs", () => {
    const s = family((g) => {
      g.money = -5_000
      g.loans.push({ id: 'c1', kind: 'collections', balance: 2_000_000, rate: 0, payment: 0 })
    })
    const plan = planEstate(s)
    expect(plan.shortfall).toBe(0)
    expect(plan.heirs.every((h) => h.owes === 0)).toBe(true)
    const next = continueAs(dead(s), kid(s, 'Sam').id)
    expect(next.loans.some((l) => l.kind === 'estate')).toBe(false)
  })

  it('splits cash with no will: half to the spouse, the rest to the kids', () => {
    const plan = planEstate(family())
    expect(plan.gross).toBe(40_000_000)
    expect(plan.tax).toBe(Math.round((40_000_000 - 13_000_000) * 0.4))
    expect(plan.probate).toBe(Math.round(40_000_000 * 0.05))
    const byName = Object.fromEntries(plan.heirs.map((h) => [h.name.split(' ')[0], h.share]))
    expect(byName.Sam).toBe(0.25)
    expect(byName.Ivy).toBe(0.25)
    expect(plan.heirs.reduce((sum, h) => sum + h.cash, 0)).toBeCloseTo(plan.residue, -1)
  })

  it('writes a will that names a main heir and leaves money to charity', () => {
    let s = family()
    s = act(s, { type: 'write_will', will: { mainHeir: kid(s, 'Ivy').id, split: 'main', charity: 0.25 } })
    expect(s.will).toMatchObject({ split: 'main', charity: 0.25, written: 60 })
    const plan = planEstate(s)
    expect(plan.charity).toBe(Math.round(s.money * 0.25 + 0))
    expect(plan.heirs.find((h) => h.id === kid(s, 'Ivy').id)!.share).toBe(1)
    // Charity comes off before the tax, and a will makes probate cheaper.
    expect(plan.tax).toBeLessThan(planEstate(family()).tax)
  })

  it('a trust skips probate and cuts the tax', () => {
    const plan = planEstate(family((s) => (s.trust = true)))
    expect(plan.probate).toBe(0)
    expect(plan.tax).toBe(Math.round((40_000_000 - 13_000_000) * 0.4 * 0.4))
  })
})

describe('playing as your child', () => {
  it('offers only living children after death', () => {
    const s = family()
    expect(successors(s)).toHaveLength(0)
    expect(successors(dead(s)).map((r) => r.firstName)).toEqual(['Sam', 'Ivy'])
  })

  it('carries on as the main heir with the house, the company and the cash', () => {
    let s = family()
    s = act(s, { type: 'start_business', bizType: 'salon', structure: 'llc', name: 'Vale Salons' })
    const listing = s.market.listings.find((l) => l.type === 'sale')!
    s = act(s, { type: 'buy_property', listingId: listing.id, financing: 'cash' })
    s = act(s, { type: 'move_in', propertyId: s.properties[0].id })
    s = act(s, { type: 'write_will', will: { mainHeir: kid(s, 'Sam').id, split: 'equal', charity: 0 } })
    const before = dead(s)
    const plan = planEstate(before)
    const sam = plan.heirs.find((h) => h.name.startsWith('Sam'))!
    const next = continueAs(before, kid(s, 'Sam').id)
    expect(next).not.toBe(before)
    expect(next.dead).toBe(false)
    expect(next.character).toMatchObject({ firstName: 'Sam', age: 30, birthYear: before.character.birthYear + 30 })
    expect(next.character.birthYear + next.character.age).toBe(before.character.birthYear + before.character.age)
    expect(next.businesses.map((b) => b.name)).toEqual(['Vale Salons'])
    expect(next.businesses[0].ceo).toBe(true)
    expect(next.home.kind).toBe('owned')
    expect(next.money).toBe(sam.cash)
    expect(next.legacy.generation).toBe(2)
    expect(next.legacy.ancestors[0]).toMatchObject({ name: 'Rich Vale', age: 60 })
    expect(next.family.find((r) => r.relation === 'father')).toMatchObject({ firstName: 'Rich', alive: false })
    expect(next.family.find((r) => r.relation === 'mother')?.alive).toBe(true)
    expect(next.family.find((r) => r.relation === 'sibling')?.firstName).toBe('Ivy')
    expect(next.education.degrees).toContain('high_school')
    expect(Math.abs(netWorth(next) - sam.total)).toBeLessThan(sam.total * 0.02 + 1000)
    // The new life keeps going.
    let t = next
    for (let i = 0; i < 5 && !t.dead; i++) {
      while (t.pending.length) t = choose(t, 0)
      t = ageUp(t)
    }
    expect(t.character.age).toBeGreaterThan(30)
  })

  it('a young heir lives with the surviving parent and gets hired CEOs', () => {
    let s = family()
    s = act(s, { type: 'start_business', bizType: 'salon', structure: 'llc', name: 'Vale Salons' })
    s = act(s, { type: 'write_will', will: { mainHeir: kid(s, 'Ivy').id, split: 'main', charity: 0 } })
    const next = continueAs(dead(s), kid(s, 'Ivy').id)
    expect(next.character.age).toBe(9)
    expect(next.home.kind).toBe('parents')
    expect(next.education.stage).toBe('elementary')
    expect(next.businesses[0].ceo).toBe(false)
    expect(next.businesses[0].execs.ceo).toBeTruthy()
    expect(next.money).toBeGreaterThan(10_000_000)
  })

  it('an orphan gets a guardian', () => {
    const s = family((x) => (x.family.find((r) => r.relation === 'spouse')!.alive = false))
    const next = continueAs(dead(s), kid(s, 'Ivy').id)
    expect(next.family.some((r) => r.relation === 'guardian' && r.alive)).toBe(true)
  })

  it('a child who is not the main heir gets only their cash', () => {
    let s = family()
    s = act(s, { type: 'start_business', bizType: 'salon', structure: 'llc', name: 'Vale Salons' })
    s = act(s, { type: 'write_will', will: { mainHeir: kid(s, 'Sam').id, split: 'main', charity: 0 } })
    const next = continueAs(dead(s), kid(s, 'Ivy').id)
    expect(next.businesses).toHaveLength(0)
    expect(next.money).toBe(0)
    expect(next.log.some((e) => e.text.includes('inherited nothing'))).toBe(true)
  })

  it('leaves an estate tax plan when the cash cannot cover the tax', () => {
    let s = family((x) => (x.money = 1_000_000))
    s.money = 60_000_000
    s = act(s, { type: 'start_business', bizType: 'salon', structure: 'llc', name: 'Vale Salons' })
    s.businesses[0].value = 200_000_000
    s.money = 0
    s = act(s, { type: 'write_will', will: { mainHeir: kid(s, 'Sam').id, split: 'main', charity: 0 } })
    const next = continueAs(dead(s), kid(s, 'Sam').id)
    expect(next.loans.some((l) => l.kind === 'estate' && l.balance > 50_000_000)).toBe(true)
  })

  it('upgrades version 9 saves', () => {
    const raw = { ...newGame({ seed: 3 }), version: 9 } as Record<string, unknown>
    delete raw.will
    delete raw.legacy
    const m = migrate(raw)!
    expect(m.version).toBe(10)
    expect(m.legacy.generation).toBe(1)
    expect(m.will).toBeNull()
  })
})

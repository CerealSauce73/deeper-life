import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { HOBBIES, hobbiesOf, petsOf } from './everyday'
import { CONDITIONS, catchCondition, conditionsOf, healthTick, knownConditions, managedConditions, medsCost } from './health'
import { Rng } from './rng'
import type { GameState } from './types'

function adult(seed: number): GameState {
  const s = newGame({ seed })
  s.character.age = 30
  s.money = 1_000_000
  return s
}
const next = (s: GameState) => ageUp({ ...s, pending: [] })

describe('pets', () => {
  it('adopts, bonds, ages and eventually dies, leaving a memory', () => {
    let s = adult(1)
    s = act(s, { type: 'pet_adopt', kind: 'hamster', source: 'shelter', name: 'Nibbles' })
    expect(petsOf(s)[0].name).toBe('Nibbles')
    expect(act(s, { type: 'pet_adopt', kind: 'dog', source: 'shelter' })).toBe(s) // once a year
    s = act(s, { type: 'pet_care', petId: petsOf(s)[0].id, what: 'play' })
    expect(petsOf(s)[0].bond).toBeGreaterThan(35)
    for (let i = 0; i < 6; i++) s = next(s)
    expect(petsOf(s)).toHaveLength(0)
    expect(s.petMemorial?.[0]).toContain('Nibbles')
  })

  it('charges yearly costs to adults and lets kids ask their parents', () => {
    const s = adult(2)
    const a = act(s, { type: 'pet_adopt', kind: 'horse', source: 'breeder' })
    expect(a.money).toBe(1_000_000 - 25_000)
    const kid = newGame({ seed: 3 })
    kid.character.age = 9
    const k = act(kid, { type: 'pet_adopt', kind: 'fish', source: 'shelter' })
    expect(k).not.toBe(kid)
    expect(k.money).toBe(kid.money)
  })
})

describe('hobbies', () => {
  it('levels up with practice, hits milestones and pays at expert level', () => {
    let s = adult(4)
    s.stats.smarts = 80
    s = act(s, { type: 'hobby_start', id: 'writing' })
    for (let i = 0; i < 25; i++) {
      s = act({ ...s, pending: [] }, { type: 'hobby_practice', id: 'writing', lessons: true })
      s = next(s)
      s.money = 1_000_000
      if (s.dead) break
    }
    const h = hobbiesOf(s)[0]
    expect(h.skill).toBeGreaterThanOrEqual(75)
    expect(h.done.length).toBeGreaterThanOrEqual(3)
    s = { ...s, pending: [] }
    const sold = act(s, { type: 'hobby_sell', id: 'writing' })
    expect(sold.money).toBeGreaterThan(s.money)
    expect(Object.keys(HOBBIES).length).toBe(16)
  })

  it('gets rusty when neglected', () => {
    let s = adult(5)
    s = act(s, { type: 'hobby_start', id: 'piano' })
    s.hobbies![0].skill = 50
    for (let i = 0; i < 4; i++) s = next(s)
    expect(hobbiesOf(s)[0].skill).toBeLessThan(50)
  })
})

describe('long-term illness', () => {
  it('keeps chronic illnesses on the list as managed, with a yearly bill', () => {
    let s = adult(6)
    catchCondition(s, 'diabetes')
    const id = conditionsOf(s)[0].id
    s = act(s, { type: 'treat', conditionId: id, tier: 'specialist' })
    expect(knownConditions(s)).toHaveLength(0)
    expect(managedConditions(s)).toHaveLength(1)
    expect(medsCost(s)).toBe(Math.round(CONDITIONS.diabetes.cost * 0.4))
  })

  it('moves old managed flags onto the list', () => {
    const s = adult(7)
    s.flags.managed_asthma = true
    healthTick(s, new Rng(1))
    expect(s.flags.managed_asthma).toBeUndefined()
    expect(managedConditions(s).some((c) => c.kind === 'asthma')).toBe(true)
  })

  it('needs a recovery after big treatment, and cancer goes into remission', () => {
    let s: GameState = adult(8)
    catchCondition(s, 'cancer')
    conditionsOf(s)[0].found = true
    for (let tries = 0; tries < 20 && conditionsOf(s).some((c) => c.kind === 'cancer'); tries++) {
      const id = conditionsOf(s).find((c) => c.kind === 'cancer')!.id
      const t = act(s, { type: 'treat', conditionId: id, tier: 'best' })
      s = t === s ? { ...s, actionsThisYear: [] } : t
    }
    expect(s.recovery?.years).toBe(2)
    expect(s.remission?.since).toBe(30)
    s = act(s, { type: 'recovery_plan', plan: 'rehab' })
    expect(s.recovery?.plan).toBe('rehab')
  })
})

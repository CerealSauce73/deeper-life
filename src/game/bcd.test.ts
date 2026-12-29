import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { acquireRival, antitrustRisk, stockDeal } from './mergers'
import { opsOf } from './ops'
import { contestRisk, dynastyTick, estateCut } from './dynasty'
import { planEstate } from './legacy'
import { horseValue, passionsOf, passionsTick, studFeeFor, type Horse } from './passions'
import { Rng } from './rng'
import type { GameState } from './types'
import { createPerson } from './util'

const quiet = (s: GameState) => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true } }
}

function owner(): GameState {
  let s = newGame({ seed: 7, firstName: 'Ava', gender: 'female' })
  s.character.age = 45
  s.money = 5e9
  s.education.degrees = ['high_school', 'bachelor', 'mba']
  s.education.major = 'business'
  s = act(s, { type: 'start_business', bizType: 'coffee_shop', structure: 'llc', name: 'Bean Co' })
  s.businesses[0].cash = 5e9
  return s
}

function family(): GameState {
  const s = owner()
  const rng = new Rng(3)
  for (const p of s.family) p.alive = false
  createPerson(s, rng, 'child', { gender: 'male', age: 25, closeness: 70 })
  createPerson(s, rng, 'child', { gender: 'female', age: 22, closeness: 70 })
  return s
}

describe('mergers', () => {
  it('buys a rival for cash and starts an integration', () => {
    const s = quiet(owner())
    const b = s.businesses[0]
    const r = opsOf(b).rivals[0]
    const out = acquireRival(s, new Rng(1), b.id, r.name, 'cash')!
    expect(out).toBeTruthy()
    out.apply!(s)
    expect(opsOf(b).rivals.some((x) => x.name === r.name)).toBe(false)
    expect(b.integration?.name).toBe(r.name)
  })

  it('only reviews big deals in concentrated markets, and stock deals dilute', () => {
    const s = quiet(owner())
    const b = s.businesses[0]
    expect(antitrustRisk(b, opsOf(b).rivals[0]).review).toBe(false)
    expect(stockDeal(b, 1e6)).toBeNull()
    b.listing = { shares: 1_000_000, price: 100 } as never
    const d = stockDeal(b, 50_000_000)!
    expect(d.shares).toBe(500_000)
    expect(d.ownershipAfter).toBeCloseTo(b.ownership / 1.5)
  })
})

describe('family dynasty', () => {
  it('a family office cuts estate tax and costs money each year', () => {
    let s = family()
    const tax = planEstate(s).tax
    s = act(s, { type: 'family_office', tier: 'single' })
    expect(estateCut(s)).toBe(0.12)
    expect(planEstate(s).tax).toBeLessThan(tax)
    const cost = dynastyTick(s)
    expect(cost).toBeGreaterThan(2_500_000)
  })

  it('an unequal will strains harmony and risks a contest; councils help', () => {
    let s = family()
    s.will = { split: 'main', charity: 0 } as never
    const before = s.dynasty?.harmony ?? 60
    dynastyTick(s)
    expect(s.dynasty!.harmony).toBeLessThan(before)
    const risk = contestRisk(s)
    expect(risk.odds).toBeGreaterThan(0.1)
    expect(planEstate(s).contest).toBeGreaterThan(0)
    const h = s.dynasty!.harmony
    s = act(s, { type: 'family_council', agenda: 'values' })
    expect(s.dynasty!.harmony).toBeGreaterThan(h)
    s = act(s, { type: 'family_constitution' })
    expect(s.dynasty!.constitution).toBe(true)
    expect(contestRisk(s).odds).toBeLessThan(risk.odds)
  })
})

describe('passions', () => {
  it('lists horse sales, buys one, and races it for purses against training bills', () => {
    let s: GameState = quiet(owner())
    const lots = passionsOf(s).lots
    expect(lots.length).toBeGreaterThan(5)
    s = act(s, { type: 'horse_buy', lotId: lots[lots.length - 1].id })
    expect(passionsOf(s).horses).toHaveLength(1)
    for (let i = 0; i < 3; i++) s = quiet(s)
    const h = passionsOf(s).horses[0]
    expect(h.starts).toBeGreaterThan(0)
    expect(h.rating).toBeDefined()
  })

  it('a champion colt earns big stud fees', () => {
    const s = owner()
    const champ: Horse = {
      id: 'h',
      name: 'X',
      sex: 'colt',
      sire: 'Curlin',
      born: s.character.age - 4,
      talent: 95,
      pedigree: 90,
      trainer: 'hall',
      status: 'stud',
      boughtFor: 1e6,
      value: 0,
      starts: 10,
      wins: 7,
      g1: 3,
      earnings: 9e6,
      titles: [],
      rating: 95,
    }
    champ.studFee = studFeeFor(champ)
    expect(champ.studFee).toBeGreaterThanOrEqual(150_000)
    s.passions = { horses: [champ], lots: [], flights: [], trophies: [] }
    const r = passionsTick(s, new Rng(2))
    expect(r.income).toBeGreaterThan(10_000_000)
    expect(horseValue(s, champ)).toBeGreaterThan(50_000_000)
  })

  it('books a space flight once a year, if you pass the medical', () => {
    let s = owner()
    s.stats.health = 90
    s = act(s, { type: 'space_flight', flight: 'galactic' })
    const flew = passionsOf(s).flights.length
    s = act(s, { type: 'space_flight', flight: 'shepard' })
    expect(passionsOf(s).flights.length).toBe(flew)
  })
})

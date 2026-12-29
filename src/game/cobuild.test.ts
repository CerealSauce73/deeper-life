import { describe, expect, it } from 'vitest'
import { act, newGame } from './engine'
import { privateValue } from './business'
import { coBuildings, coTick } from './cobuild'
import { headquarters, hqPrestige } from './hq'
import { TYPICAL_CITY } from './places'
import { Rng } from './rng'
import { officeLift, officeSpace } from './sites'
import { officeSuitesFor, setSuites, suitesFor } from './tenancy'
import type { GameState, Property } from './types'

function tech(): GameState {
  let s = newGame({ seed: 12, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = 35
  s.pending = []
  s.money = 1e9
  s = act(s, { type: 'start_business', bizType: 'coffee_shop', structure: 'llc', name: 'Co' })
  const b = s.businesses[0]
  b.type = 'tech_startup'
  b.cash = 20e9
  b.lastYear = { revenue: 8e9, costs: 6e9, profit: 2e9 }
  return s
}
const finish = (s: GameState) => {
  const rng = new Rng(3)
  for (let i = 0; i < 12 && coBuildings(s.businesses[0]).some((x) => x.yearsLeft); i++) coTick(s, s.businesses[0], rng)
}

describe('company-owned buildings', () => {
  it('builds its own campus with its own cash, moves in and pays upkeep instead of rent', () => {
    let s = tech()
    const before = s.businesses[0].cash
    const worth = privateValue(s.businesses[0])
    const mine = s.money
    s = act(s, { type: 'co_build', businessId: s.businesses[0].id, kind: 'campus', cityId: 'us/wa/seattle', site: 'suburbs', amenities: ['dining'], role: 'hq' })
    const b = s.businesses[0]
    expect(b.cash).toBeLessThan(before)
    expect(s.money).toBe(mine)
    finish(s)
    const h = headquarters(s, b)
    expect(h.kind).toBe('company')
    expect(h.city).toBe('us/wa/seattle')
    expect(h.rent).toBe(Math.round(coBuildings(b)[0].value * 0.02))
    expect(hqPrestige(s, b)).toBeGreaterThanOrEqual(8)
    // The building is on the books, so the company isn't worth less for having built it.
    expect(privateValue(b)).toBeGreaterThan(worth - (before - b.cash) * 0.1)
  })

  it('adds a tower in another city as a second office and keeps the campus as head office', () => {
    let s = tech()
    const id = s.businesses[0].id
    s = act(s, { type: 'co_build', businessId: id, kind: 'campus', cityId: 'us/wa/seattle', site: 'suburbs', amenities: [], role: 'hq' })
    finish(s)
    const space = officeSpace(s, s.businesses[0])
    s = act(s, { type: 'co_build', businessId: id, kind: 'skyscraper', cityId: 'us/ny/new-york-city', amenities: [], role: 'office' })
    finish(s)
    const b = s.businesses[0]
    expect(headquarters(s, b).city).toBe('us/wa/seattle')
    expect(officeSpace(s, b)).toBe(space + 1_200_000)
    expect(officeLift(s, b)).toBeGreaterThan(1)
    // Swap: the tower becomes head office and the campus a second office.
    const tower = coBuildings(b).find((x) => x.kind === 'skyscraper')!
    s = act(s, { type: 'co_role', businessId: id, id: tower.id, role: 'hq' })
    expect(headquarters(s, s.businesses[0]).city).toBe('us/ny/new-york-city')
    expect(coBuildings(s.businesses[0]).find((x) => x.kind === 'campus')!.role).toBe('office')
  })

  it('keeps a head office and a second office apart in a building you own', () => {
    const p = { companies: undefined } as unknown as Property
    setSuites(p, 'a', 10)
    setSuites(p, 'b', 4, true)
    setSuites(p, 'a', 3, true)
    expect(suitesFor(p, 'a')).toBe(10)
    expect(officeSuitesFor(p, 'a')).toBe(3)
    expect(suitesFor(p, 'b')).toBe(0)
    setSuites(p, 'a', 0)
    expect(officeSuitesFor(p, 'a')).toBe(3)
  })
})

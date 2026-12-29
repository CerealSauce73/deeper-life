import { describe, expect, it } from 'vitest'
import { act, newGame } from './engine'
import { crowding, syncRegions } from './hq'
import { TYPICAL_CITY } from './places'
import { sitesTick } from './sites'
import type { BusinessType, GameState } from './types'
import { workforce } from './workforce'

function company(type: BusinessType, locations: number, scale = 1): GameState {
  let s = newGame({ seed: 12, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = 35
  s.pending = []
  s.money = 1e9
  s = act(s, { type: 'start_business', bizType: 'coffee_shop', structure: 'llc', name: 'Co' })
  const b = s.businesses[0]
  b.type = type
  b.locations = locations
  b.scale = scale
  b.cash = 5e9
  b.lastYear = { revenue: 8e9, costs: 6e9, profit: 2e9 }
  b.sites = { regional: {}, dc: {}, office: {}, lab: {}, auto: true }
  syncRegions(s, b)
  sitesTick(s, b)
  return s
}
const sum = (rows: { people: number }[]) => rows.reduce((a, r) => a + r.people, 0)

describe('workforce', () => {
  it('splits a big chain by job and by where the stores are', () => {
    const s = company('coffee_shop', 20_000)
    const w = workforce(s, s.businesses[0])
    expect(sum(w.roles)).toBe(w.total)
    expect(Math.abs(sum(w.places) - w.total)).toBeLessThan(w.total * 0.01)
    expect(w.roles[0].label).toContain('Baristas')
    expect(w.places.some((p) => p.label.startsWith('Locations in'))).toBe(true)
    expect(w.regions.length).toBeGreaterThan(5)
  })

  it('gives everyone at a tech company a desk in its offices', () => {
    const s = company('tech_startup', 1, 400)
    const w = workforce(s, s.businesses[0])
    expect(sum(w.roles)).toBe(w.total)
    expect(Math.abs(sum(w.places) - w.total)).toBeLessThan(10)
    expect(w.places.some((p) => p.label.startsWith('Office,'))).toBe(true)
  })

  it('opens enough offices for every desk at a big tech company, and gives spares back', () => {
    const s = company('tech_startup', 1, 3000)
    const b = s.businesses[0]
    expect(crowding(s, b)).toBe(0)
    expect(workforce(s, b).places.some((p) => p.label.startsWith('Remote'))).toBe(false)
    const before = Object.values(b.sites!.office).reduce((a, n) => a + n, 0)
    b.scale = 300
    sitesTick(s, b)
    expect(Object.values(b.sites!.office).reduce((a, n) => a + n, 0)).toBeLessThan(before)
  })
})

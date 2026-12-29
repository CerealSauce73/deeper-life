import { describe, expect, it } from 'vitest'
import { act, newGame } from './engine'
import { businessTick } from './business'
import { crowding, syncRegions } from './hq'
import { TYPICAL_CITY } from './places'
import { Rng } from './rng'
import { FOREIGN_CAP, dcSaving, regionalLift, siteCount, siteKinds, sitesTick, storesByZone, zoneOf } from './sites'
import type { Business, BusinessType, GameState } from './types'

function company(type: BusinessType, locations: number, auto = true): { s: GameState; b: Business } {
  let s = newGame({ seed: 12, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = 35
  s.pending = []
  s.money = 1e9
  s = act(s, { type: 'start_business', bizType: 'coffee_shop', structure: 'llc', name: 'Co' })
  const b = s.businesses[0]
  b.type = type
  b.locations = locations
  b.cash = 5e9
  b.sites = { regional: {}, dc: {}, office: {}, lab: {}, auto }
  syncRegions(s, b)
  return { s, b }
}

describe('company sites', () => {
  it('gives each industry the sites it really uses', () => {
    expect(siteKinds(company('coffee_shop', 10).b)).toEqual(['regional', 'dc'])
    expect(siteKinds(company('construction', 10).b)).toEqual(['regional'])
    expect(siteKinds(company('tech_startup', 1).b)).toEqual(['office', 'lab'])
    expect(siteKinds(company('law_firm', 10).b)).toEqual([])
    expect(zoneOf('TX')).toBe('us-s')
    expect(zoneOf('gb')).toBe('gb')
  })

  it('a huge chain is a handful of rows, and runs its own sites', () => {
    const { s, b } = company('coffee_shop', 20_000)
    expect(Object.keys(storesByZone(b)).length).toBeLessThan(40)
    const before = regionalLift(b)
    sitesTick(s, b)
    expect(siteCount(b, 'regional')).toBeGreaterThan(20)
    expect(siteCount(b, 'dc')).toBeGreaterThan(0)
    expect(regionalLift(b)).toBeGreaterThan(before)
    expect(regionalLift(b)).toBeCloseTo(1.02, 2)
    expect(dcSaving(b)).toBeLessThan(1)
  })

  it('left alone, the company does nothing; you can open and close sites yourself', () => {
    const { s, b } = company('coffee_shop', 3_000, false)
    sitesTick(s, b)
    expect(siteCount(b, 'regional')).toBe(0)
    expect(regionalLift(b)).toBeCloseTo(0.95, 2)
    const z = Object.keys(storesByZone(b))[0]
    let g = act(s, { type: 'site_open', businessId: b.id, kind: 'regional', key: z, n: 2 })
    expect(g.businesses[0].sites!.regional[z]).toBe(2)
    g = act(g, { type: 'site_close', businessId: b.id, kind: 'regional', key: z, n: 1 })
    expect(g.businesses[0].sites!.regional[z]).toBe(1)
    // Nothing to manage in a zone with no stores.
    expect(act(g, { type: 'site_open', businessId: b.id, kind: 'regional', key: 'jp', n: 1 })).toBe(g)
  })

  it('stops growing abroad past a few stores without a regional office there', () => {
    const { s, b } = company('coffee_shop', 40_000, false)
    for (const [key, n] of Object.entries(b.regions!)) if (zoneOf(key) === key) expect(n).toBeLessThanOrEqual(FOREIGN_CAP)
    void s
  })

  it('offices elsewhere ease a crowded head office and bring in business', () => {
    const { s, b } = company('bank', 200)
    b.scale = 100
    const rng = new Rng(2)
    businessTick(s, rng)
    businessTick(s, rng)
    const squeeze = crowding(s, b)
    const offices = siteCount(b, 'office')
    expect(offices).toBeGreaterThan(0)
    b.sites!.office = {}
    expect(crowding(s, b)).toBeGreaterThanOrEqual(squeeze)
  })
})

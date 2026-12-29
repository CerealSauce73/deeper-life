import { describe, expect, it } from 'vitest'
import { act, newGame } from './engine'
import { headquarters } from './hq'
import { migrate } from './migrate'
import { generateLand } from './realestate'
import { Rng } from './rng'
import { haggleOdds, hqDraw, preleased, skyTick, type AnchorOffer } from './skyscraper'
import { companySuites, suitesFor } from './tenancy'
import type { GameState, Property } from './types'
import { worldOf } from './world'

const NYC = 'us/ny/new-york-city'

/** An approved office tower in NYC, and two companies you run. */
function setup(): GameState {
  let s = newGame({ seed: 4, firstName: 'Test', gender: 'male', city: NYC })
  s.character.age = 45
  s.log = []
  s.pending = []
  s.money = 3e9
  s.properties.push({
    ...generateLand(s, new Rng(2), 'downtown', NYC),
    id: 'lot1',
    zoning: 'commercial' as const,
    acres: 1.5,
    boughtFor: 1,
  })
  s = act(s, {
    type: 'sky_propose',
    propertyId: 'lot1',
    tier: 'skyscraper',
    mix: 'office',
    penthouse: 1,
    ownName: true,
    plaza: true,
  })
  s.properties.find((x) => x.id === 'lot1')!.sky!.stage = 'approved'
  for (const name of ['Alpha Co', 'Beta Co']) {
    s = act(s, {
      type: 'start_business',
      bizType: 'coffee_shop',
      structure: 'llc',
      name,
    })
    s.businesses[s.businesses.length - 1].cash = 1e9
  }
  s.actionsThisYear = []
  return s
}

const tower = (s: GameState) => s.properties.find((x) => x.id === 'lot1')!
const naming = (): AnchorOffer => ({
  name: 'Halcyon Bank',
  brand: 'Halcyon Tower',
  floors: 12,
  rent: 80,
  yearsLeft: 15,
  naming: true,
  namingFee: 5_000_000,
})

describe('naming rights', () => {
  it('lets you keep your name on the tower', () => {
    let s = setup()
    s.sandbox = {
      ...(s.sandbox ?? ({} as never)),
      alwaysSucceed: true,
    } as never
    const p = tower(s)
    p.sky!.offers = [naming()]
    const name = p.sky!.name
    s = act(s, {
      type: 'sky_haggle',
      propertyId: 'lot1',
      index: 0,
      ask: 'no_name',
    })
    const o = tower(s).sky!.offers[0]
    expect(o.naming).toBeFalsy()
    expect(o.namingFee).toBeUndefined()
    s = act(s, { type: 'sky_sign', propertyId: 'lot1', index: 0 })
    expect(tower(s).sky!.name).toBe(name)
    expect(tower(s).sky!.anchors[0].naming).toBeFalsy()
  })

  it('asks once each, and some tenants walk', () => {
    const s = setup()
    const p = tower(s)
    p.sky!.offers = [naming()]
    const odds = haggleOdds(s, p, p.sky!.offers[0], 'no_name')
    expect(odds).toBeGreaterThan(0.1)
    expect(odds).toBeLessThan(0.9)
    let walked = 0
    for (let seed = 1; seed < 30; seed++) {
      const t = structuredClone(s)
      t.rngState = seed
      const after = act(t, {
        type: 'sky_haggle',
        propertyId: 'lot1',
        index: 0,
        ask: 'bigger_fee',
      })
      const o = tower(after).sky!.offers[0]
      if (!o) walked++
      else {
        expect(o.asked).toContain('bigger_fee')
        expect(
          act(after, {
            type: 'sky_haggle',
            propertyId: 'lot1',
            index: 0,
            ask: 'bigger_fee',
          }),
        ).toBe(after)
      }
    }
    expect(walked).toBeGreaterThan(0)
    expect(walked).toBeLessThan(29)
  })

  it('real companies lease floors, and signing them helps your standing', () => {
    let s = setup()
    const p = tower(s)
    p.sky!.offers = [
      {
        ...naming(),
        name: COMPANY_NAME,
        companyId: 'ferrari',
        brand: 'Ferrari Tower',
      },
    ]
    s = act(s, { type: 'sky_sign', propertyId: 'lot1', index: 0 })
    expect(tower(s).sky!.name).toBe('Ferrari Tower')
    expect(worldOf(s).goodwill.ferrari).toBeGreaterThan(0)
  })
})
const COMPANY_NAME = 'Ferrari N.V.'

describe('your companies in your tower', () => {
  it('pledged head offices count as pre-leased, move in at opening and draw tenants', () => {
    let s = setup()
    const [a, b] = s.businesses
    expect(preleased(tower(s).sky!)).toBe(0)
    s = act(s, {
      type: 'sky_pledge',
      propertyId: 'lot1',
      businessId: a.id,
      floors: 4,
    })
    s = act(s, {
      type: 'sky_pledge',
      propertyId: 'lot1',
      businessId: b.id,
      floors: 3,
    })
    const k = tower(s).sky!
    expect(k.pledges?.length).toBe(2)
    expect(preleased(k)).toBeGreaterThan(0.1)
    expect(hqDraw(s, tower(s))).toBeCloseTo(0.06)
    k.stage = 'construction'
    k.years = 1
    k.rushed = true
    skyTick(s, new Rng(3))
    const p = tower(s)
    expect(p.sky!.stage).toBe('open')
    expect(suitesFor(p, a.id)).toBe(4)
    expect(suitesFor(p, b.id)).toBe(3)
    expect(companySuites(p)).toBe(7)
    expect(headquarters(s, s.businesses[0]).kind).toBe('owned')
    expect(hqDraw(s, p)).toBeCloseTo(0.06)
    expect(p.sky!.smallOcc).toBeGreaterThan(0.3)
  })

  it('upgrades old saves with one company per building', () => {
    const s = setup()
    const p = tower(s)
    const old = JSON.parse(JSON.stringify(s))
    const q = old.properties.find((x: Property) => x.id === p.id)
    q.companyUse = { businessId: s.businesses[0].id, suites: 2 }
    const up = migrate(old)!
    expect(suitesFor(tower(up), s.businesses[0].id)).toBe(2)
  })
})

import { describe, expect, it } from 'vitest'
import { campusFit, campusProblem, campusQuote, type CampusPlan } from './campus'
import { act, ageUp, newGame } from './engine'
import { headquarters, hqPrestige, hqRevenue } from './hq'
import { generateLand, projectProblem } from './realestate'
import { Rng } from './rng'
import { skyTick } from './skyscraper'
import type { GameState } from './types'

const SEA = 'us/wa/seattle'

function owner(): GameState {
  let s = newGame({ seed: 5, firstName: 'Test', gender: 'male', city: SEA })
  s.character.age = 45
  s.log = []
  s.pending = []
  s.money = 20e9
  s = act(s, { type: 'start_business', bizType: 'coffee_shop', structure: 'llc', name: 'Beanco' })
  const b = s.businesses[0]
  b.locations = 2000
  b.cash = 5e9
  s.actionsThisYear = []
  return s
}

describe('corporate campus', () => {
  it('you build it, the company moves in on opening day, and it lifts the head office', () => {
    let s = owner()
    const b = s.businesses[0]
    const plan: CampusPlan = { businessId: b.id, cityId: SEA, site: 'suburbs', size: 'mega', amenities: ['dining', 'fitness', 'labs'] }
    const q = campusQuote(s, plan)
    expect(q.build).toBeGreaterThan(1e9)
    expect(q.land).toBeGreaterThan(10e6)
    expect(campusProblem(s, plan)).toBeNull()
    const before = hqPrestige(s, b)
    s = act(s, { type: 'build_campus', ...plan })
    expect(s.properties.some((p) => p.campus?.businessId === b.id)).toBe(true)
    expect(campusProblem(s, plan)).toMatch(/already/)
    for (let i = 0; i < 8 && headquarters(s, s.businesses[0]).kind !== 'owned'; i++) {
      s = ageUp(s)
      s.pending = []
    }
    const h = headquarters(s, s.businesses[0])
    expect(h.kind).toBe('owned')
    expect(h.property?.campus).toBeTruthy()
    expect(h.sqft).toBeGreaterThanOrEqual(8_000_000)
    expect(hqPrestige(s, s.businesses[0])).toBeGreaterThan(before)
    expect(hqRevenue(s, s.businesses[0])).toBeGreaterThan(1)
    expect(campusFit(s.businesses[0])).toBeTruthy()
  })

  it('a tower can be built as a company headquarters with its name on it', () => {
    let s = owner()
    const b = s.businesses[0]
    s.properties.push({ ...generateLand(s, new Rng(2), 'downtown', SEA), id: 'lot1', zoning: 'commercial' as const, acres: 1.5, boughtFor: 1 })
    s = act(s, { type: 'sky_propose', propertyId: 'lot1', tier: 'skyscraper', mix: 'office', penthouse: 0, ownName: false, plaza: true, forBusiness: b.id })
    const k = s.properties.find((p) => p.id === 'lot1')!.sky!
    expect(k.name).toBe('Beanco Tower')
    expect(k.builtFor).toBe(b.id)
    expect(k.pledges?.[0].businessId).toBe(b.id)
    k.stage = 'construction'
    k.years = 1
    k.rushed = true
    skyTick(s, new Rng(4))
    expect(headquarters(s, s.businesses[0]).property?.id).toBe('lot1')
    expect(k.offers.every((o) => !o.naming)).toBe(true)
  })
})

describe('palaces', () => {
  it('builds up to the largest home on Earth', () => {
    let s = owner()
    const lot = { ...generateLand(s, new Rng(1), 'countryside', SEA), id: 'big', acres: 600, zoning: 'residential' as const, boughtFor: 1 }
    s.properties.push(lot)
    expect(projectProblem(s, lot, 'imperial_palace', 'cash')).toBeNull()
    s = act(s, { type: 'develop', propertyId: 'big', project: 'imperial_palace', financing: 'cash' })
    for (let i = 0; i < 14 && !s.properties.some((p) => p.sqft === 2_150_000); i++) {
      s = ageUp(s)
      s.pending = []
    }
    const home = s.properties.find((p) => p.sqft === 2_150_000)!
    expect(home).toBeTruthy()
    expect(home.value).toBeGreaterThan(1e9)
  })
})

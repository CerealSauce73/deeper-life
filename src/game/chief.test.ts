import { describe, expect, it } from 'vitest'
import {
  CHIEF_TIERS,
  allocationTargets,
  assemblyQuote,
  assemblyTargets,
  buyableTypes,
  chiefDeals,
  chiefOf,
  dealOdds,
  missionsLeft,
  underperformers,
} from './chief'
import { act, ageUp, newGame } from './engine'
import { lifestyleCosts } from './luxury'
import { TYPICAL_CITY } from './places'
import { generateLand } from './realestate'
import { Rng } from './rng'
import type { GameState } from './types'

function mogul(seed = 9): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = 45
  s.log = []
  s.pending = []
  s.money = 5_000_000_000
  return s
}
const withChief = (tier: 'standard' | 'pro' | 'elite' = 'elite', seed = 9) => act(mogul(seed), { type: 'hire_chief', tier })

describe('chief of staff tiers', () => {
  it('pricier tiers are more skilled, run more errands and cost more', () => {
    for (const tier of ['standard', 'pro', 'elite'] as const) {
      const s = withChief(tier)
      const c = chiefOf(s)!
      expect(c.skill).toBeGreaterThanOrEqual(CHIEF_TIERS[tier].skill[0])
      expect(c.skill).toBeLessThanOrEqual(CHIEF_TIERS[tier].skill[1])
      expect(missionsLeft(s)).toBe(CHIEF_TIERS[tier].missions)
      expect(lifestyleCosts(s).staff).toBe(CHIEF_TIERS[tier].wage)
    }
    expect(dealOdds(0.5, 0.25, 90, 50).yes).toBeGreaterThan(dealOdds(0.5, 0.25, 45, 50).yes)
  })

  it('hiring the old way still gives a standard chief', () => {
    const s = act(mogul(), { type: 'hire_staff', role: 'chief_of_staff' })
    expect(chiefOf(s)?.tier).toBe('standard')
  })
})

describe('errands', () => {
  it('finds off-market homes and buildings, using an errand each time', () => {
    let s = withChief()
    let found = 0
    for (let i = 0; i < 5 && missionsLeft(s) > 0; i++) {
      const before = (s.market.deals ?? []).length
      s = act({ ...s, rngState: s.rngState + i * 13 }, { type: 'cos_home', cityId: 'us/oh/columbus', location: 'suburbs', target: 'apartment_complex', premium: 0.25 })
      if ((s.market.deals ?? []).length > before) found++
    }
    expect(missionsLeft(s)).toBe(0)
    expect(found).toBeGreaterThan(0)
    const d = s.market.deals!.find((x) => x.property.kind === 'multifamily')!
    const n = s.properties.length
    s = act(s, { type: 'buy_property', listingId: d.id, financing: 'cash' })
    expect(s.properties.length).toBe(n + 1)
  })

  it('buys a private company with its management team in place', () => {
    let deal
    let s = withChief()
    for (let i = 0; i < 5 && !deal; i++) {
      s = act({ ...s, rngState: s.rngState + i * 31 }, { type: 'cos_company', businessType: buyableTypes(s)[0], size: 'mid', premium: 0.5 })
      deal = chiefDeals(s).find((d) => d.kind === 'company')
    }
    expect(deal).toBeDefined()
    expect(deal!.business!.locations).toBeGreaterThan(10)
    expect(deal!.business!.lastYear.revenue).toBeGreaterThan(0)
    const cash = s.money
    s = act(s, { type: 'cos_accept', dealId: deal!.id })
    expect(s.businesses).toHaveLength(1)
    expect(s.businesses[0].ceo).toBe(false)
    expect(s.businesses[0].execs.ceo).toBeDefined()
    expect(cash - s.money).toBe(deal!.price)
  })

  it('chases allocations, finds private art, and the deals lapse at the birthday', () => {
    let s = withChief()
    s.money = 50_000_000
    const kind = allocationTargets(s).find((k) => k === 'porsche_gt3rs' || k === 'ferrari_f80')!
    expect(kind).toBeDefined()
    s = act(s, { type: 'cos_art', budget: 10_000_000 })
    expect(chiefDeals(s).some((d) => d.kind === 'art')).toBe(true)
    const art = chiefDeals(s).find((d) => d.kind === 'art')!
    s = act(s, { type: 'cos_accept', dealId: art.id })
    expect(s.lifestyle.items.some((i) => i.category === 'art')).toBe(true)
    s = act(s, { type: 'cos_art', budget: 1_000_000 })
    expect(chiefDeals(s)).toHaveLength(1)
    s = ageUp(s)
    s.pending = []
    expect(chiefDeals(s)).toHaveLength(0)
  })

  it('assembles land more cheaply than a broker and grows the lot', () => {
    let s = withChief()
    const lot = { ...generateLand(s, new Rng(2), 'countryside', TYPICAL_CITY), acres: 20, id: 'lot1', boughtFor: 1, zoning: 'residential' as const }
    s.properties.push(lot)
    expect(assemblyTargets(s).map((p) => p.id)).toContain('lot1')
    const q = assemblyQuote(s, 'lot1', 50)!
    expect(q.total).toBeLessThan(q.normal)
    s = act(s, { type: 'cos_assemble', propertyId: 'lot1', acres: 50 })
    expect(s.properties.find((p) => p.id === 'lot1')!.acres).toBeGreaterThan(20)
  })

  it('introductions add a closer contact than a party would', () => {
    let s = withChief()
    for (let i = 0; i < 4 && !(s.network?.contacts.length ?? 0); i++) s = act({ ...s, rngState: s.rngState + i * 17 }, { type: 'cos_intro', circle: 'finance', tier: 2 })
    const c = s.network!.contacts[0]
    expect(c.closeness).toBeGreaterThanOrEqual(40)
    expect(c.circle).toBe('finance')
  })

  it('flags weak executives and replaces them, and wins back some image after a bad year', () => {
    let s = withChief()
    let deal
    for (let i = 0; i < 5 && !deal; i++) {
      s = act({ ...s, rngState: s.rngState + i * 31 }, { type: 'cos_company', businessType: buyableTypes(s)[0], size: 'small', premium: 0.5 })
      deal = chiefDeals(s).find((d) => d.kind === 'company')
    }
    s = act(s, { type: 'cos_accept', dealId: deal!.id })
    s = ageUp(s)
    s.pending = []
    s.businesses[0].execs.cfo = { ...s.businesses[0].execs.cfo!, skill: 30, grade: 'F' }
    expect(underperformers(s).some((u) => u.role === 'cfo')).toBe(true)
    s = act(s, { type: 'cos_shakeup', businessId: s.businesses[0].id })
    expect(s.businesses[0].execs.cfo!.skill).toBeGreaterThanOrEqual(55)
    s.lifestyle.chief!.image = 70
    s.renown.image = 40
    s = ageUp(s)
    expect(s.renown.image).toBeGreaterThan(40)
  })
})

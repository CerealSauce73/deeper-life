import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { lifestyleCosts, prestige, relief } from './luxury'
import { migrate } from './migrate'
import { branchOffices, branchPerks, breakFee, leaseQuote, leaseProblem, officeTick, workplace } from './offices'
import { CITIES, TYPICAL_CITY } from './places'
import { generateLand, completedBuilding, rentalMetrics } from './realestate'
import { Rng } from './rng'
import type { GameState, Property } from './types'

function adult(money = 5_000_000): GameState {
  const s = newGame({ seed: 5, firstName: 'Test', gender: 'female', city: TYPICAL_CITY })
  s.character.age = 40
  s.log = []
  s.pending = []
  s.money = money
  return s
}

function officeBuilding(s: GameState): Property {
  const lot = { ...generateLand(s, new Rng(1), 'downtown'), zoning: 'commercial' as const, acres: 1 }
  const b = { ...completedBuilding(lot, 'office_building', s.market.index), id: 'own1', use: 'rental' as const, boughtFor: 1 }
  s.properties.push(b)
  return b
}

describe('leases', () => {
  it('longer leases cost less a foot and less to build out; trophy space is only in the best areas', () => {
    const s = adult()
    const short = leaseQuote(s, 'downtown', 'class_a', 12_000, 3)
    const long = leaseQuote(s, 'downtown', 'class_a', 12_000, 10)
    expect(long.perSqft).toBeLessThan(short.perSqft)
    expect(long.moveIn).toBeLessThan(short.moveIn)
    expect(leaseQuote(s, 'downtown', 'trophy', 12_000, 5).perSqft).toBeGreaterThan(short.perSqft)
    expect(leaseProblem(s, 'small_town', 'trophy', 12_000, 5)).toMatch(/No Trophy/)
  })

  it('signing charges the build-out, rent shows up every year, and the lease renews at the going rate', () => {
    let s = adult()
    const q = leaseQuote(s, 'downtown', 'trophy', 25_000, 3)
    s = act(s, { type: 'office_lease', location: 'downtown', grade: 'trophy', sqft: 25_000, term: 3 })
    expect(s.money).toBe(5_000_000 - q.moveIn)
    expect(lifestyleCosts(s).office).toBe(q.rent)
    expect(workplace(s).kind).toBe('lease')
    expect(prestige(s)).toBe(4 + 1 + 1)
    for (let i = 0; i < 3; i++) officeTick(s)
    expect(s.lifestyle.lease!.yearsLeft).toBe(3)
    expect(s.log.some((l) => l.text.includes('renewed'))).toBe(true)
  })

  it('moving out early costs half the rent left', () => {
    let s = adult()
    s = act(s, { type: 'office_lease', location: 'suburbs', grade: 'class_b', sqft: 4_000, term: 10 })
    const fee = breakFee(s.lifestyle.lease!)
    const before = s.money
    s = act(s, { type: 'set_office', office: 'coworking' })
    expect(s.money).toBe(before - fee)
    expect(s.lifestyle.lease).toBeNull()
    expect(workplace(s).kind).toBe('coworking')
  })
})

describe('your own building', () => {
  it('suites you use stop earning rent, and the whole building gives the most prestige', () => {
    let s = adult()
    const b = officeBuilding(s)
    const full = rentalMetrics(b).full
    s = act(s, { type: 'office_own', propertyId: b.id, suites: 3 })
    const mine = s.properties.find((p) => p.id === b.id)!
    expect(mine.selfUse).toBe(3)
    expect(rentalMetrics(mine).full).toBeCloseTo((full * (b.units - 3)) / b.units)
    expect(lifestyleCosts(s).office).toBe(0)
    const part = prestige(s)
    s = act(s, { type: 'office_own', propertyId: b.id, suites: b.units })
    expect(prestige(s)).toBeGreaterThan(part + 3)
    expect(relief(s)).toBeGreaterThan(0)
    s = ageUp(s)
    expect(s.properties.find((p) => p.id === b.id)!.occupied).toBe(0)
  })
})

describe('old saves', () => {
  it('turn a flat-priced floor into a lease and the tower into a building you own', () => {
    const floor = adult()
    ;(floor.lifestyle as { office: string }).office = 'floor'
    const a = migrate(JSON.parse(JSON.stringify(floor)))!
    expect(a.lifestyle.lease?.sqft).toBe(25_000)
    expect(lifestyleCosts(a).office).toBe(600_000)
    const tower = adult()
    ;(tower.lifestyle as { office: string }).office = 'tower'
    const b = migrate(JSON.parse(JSON.stringify(tower)))!
    expect(b.lifestyle.office).toBeNull()
    expect(workplace(b).kind).toBe('owned')
    expect(prestige(b)).toBe(10)
  })
})

describe('offices in other cities', () => {
  const metros = () => Object.keys(CITIES).filter((id) => id !== TYPICAL_CITY && id.startsWith('us/') && CITIES[id].size === 'metro')

  it('keeps your main office, adds rent, relief and prestige, and allows one per city', () => {
    let s = adult(50_000_000)
    s = act(s, { type: 'office_lease', location: 'downtown', grade: 'class_a', sqft: 4_000, term: 5 })
    const main = s.lifestyle.lease!
    const base = { cost: lifestyleCosts(s).office, relief: relief(s), prestige: prestige(s) }
    const [a, b] = metros()
    expect(leaseProblem(s, 'downtown', 'class_a', 4_000, 5, TYPICAL_CITY, true)).toMatch(/main office is already here/)
    s = act(s, { type: 'office_lease', location: 'downtown', grade: 'trophy', sqft: 4_000, term: 5, cityId: a, extra: true })
    s = act(s, { type: 'office_lease', location: 'downtown', grade: 'class_b', sqft: 1_500, term: 3, cityId: b, extra: true })
    expect(s.lifestyle.lease).toEqual(main)
    expect(branchOffices(s).map((l) => l.city)).toEqual([a, b])
    expect(lifestyleCosts(s).office).toBe(base.cost + branchPerks(s).rent)
    expect(relief(s)).toBe(base.relief + 2)
    expect(prestige(s)).toBeGreaterThan(base.prestige)
    expect(leaseProblem(s, 'downtown', 'class_a', 4_000, 5, a, true)).toMatch(/already have an office here/)
  })

  it('swaps the main office, closes offices for the break fee, and renews every lease', () => {
    let s = adult(50_000_000)
    s = act(s, { type: 'office_lease', location: 'downtown', grade: 'class_a', sqft: 4_000, term: 3 })
    const [a] = metros()
    s = act(s, { type: 'office_lease', location: 'downtown', grade: 'class_a', sqft: 4_000, term: 3, cityId: a, extra: true })
    const away = branchOffices(s)[0]
    s = act(s, { type: 'office_main', address: away.address })
    expect(s.lifestyle.lease!.city).toBe(a)
    expect(branchOffices(s).map((l) => l.city)).toEqual([TYPICAL_CITY])
    for (let i = 0; i < 3; i++) officeTick(s)
    expect(branchOffices(s)[0].yearsLeft).toBe(3)
    const home = branchOffices(s)[0]
    const money = s.money
    s = act(s, { type: 'office_close', address: home.address })
    expect(branchOffices(s)).toEqual([])
    expect(s.money).toBe(money - breakFee(home))
  })

  it('a main office from a coworking desk swaps cleanly, and old saves have no other offices', () => {
    let s = adult(50_000_000)
    s = act(s, { type: 'set_office', office: 'coworking' })
    const [a] = metros()
    s = act(s, { type: 'office_lease', location: 'suburbs', grade: 'class_a', sqft: 1_500, term: 5, cityId: a, extra: true })
    s = act(s, { type: 'office_main', address: branchOffices(s)[0].address })
    expect(workplace(s).kind).toBe('lease')
    expect(s.lifestyle.office).toBeNull()
    expect(branchOffices(s)).toEqual([])
    const old = migrate(JSON.parse(JSON.stringify({ ...s, lifestyle: { ...s.lifestyle, branches: undefined } })))
    expect(branchPerks(old!).rent).toBe(0)
  })
})

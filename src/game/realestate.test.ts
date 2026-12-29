import { CITIES } from './places'
import { TYPICAL_CITY } from './places'
import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { migrate } from './migrate'
import { netWorth } from './money'
import {
  AMENITIES,
  LOCATIONS,
  PROJECTS,
  STYLES,
  appraise,
  askingRent,
  completedBuilding,
  generateHome,
  generateLand,
  landBreakdown,
  projectPlan,
  rentalMetrics,
  projectCost,
  projectProblem,
  purchaseProblem,
  refreshMarket,
} from './realestate'
import { Rng } from './rng'
import type { GameState, Listing, LocationId, Property, ProjectId } from './types'

function adult(tweak: (s: GameState) => void = () => {}, seed = 21): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'female', city: TYPICAL_CITY })
  s.character.age = 30
  s.log = []
  refreshMarket(s, new Rng(seed))
  tweak(s)
  return s
}

const withJob = (salary: number) => (s: GameState) => {
  s.job = { careerId: 'teacher', level: 1, salary, performance: 60, yearsAtLevel: 1, yearsInCareer: 5 }
}

/** Adds a listing for a given home or land so tests don't depend on what the market rolled. */
function list(s: GameState, p: Property, type: Listing['type'] = 'sale', price = p.value): Listing {
  const l = { id: `test-${s.market.listings.length}`, type, property: p, price }
  s.market.listings.push(l)
  return l
}

/** Ages up with no events or deaths getting in the way of what's being measured. */
function quietYear(s: GameState): GameState {
  const next = ageUp({ ...s, pending: [] })
  return { ...next, pending: [], dead: false, character: { ...next.character, alive: true } }
}

describe('real estate catalog', () => {
  it('every location offers styles that exist and every style lists real amenities', () => {
    for (const loc of Object.values(LOCATIONS)) for (const st of loc.styles) expect(STYLES[st]).toBeTruthy()
    for (const st of Object.values(STYLES)) for (const a of st.amenities) expect(AMENITIES[a]).toBeTruthy()
  })

  it('generates believable homes', () => {
    const s = adult()
    const rng = new Rng(5)
    for (let i = 0; i < 300; i++) {
      const p = generateHome(s, rng)
      const st = STYLES[p.style!]
      expect(p.beds).toBeGreaterThanOrEqual(st.beds[0])
      expect(p.beds).toBeLessThanOrEqual(st.beds[1])
      expect(p.baths).toBeGreaterThanOrEqual(1)
      expect(p.value).toBeGreaterThan(50_000)
      expect(p.value).toBeLessThan(15_000_000)
      for (const a of p.amenities) expect(st.amenities).toContain(a)
      if (st.apartment) expect(p.acres).toBe(0)
    }
  })

  it('location matters: a downtown home costs more than the same one in a small town', () => {
    const s = adult()
    const home = generateHome(s, new Rng(1), 'suburbs', 'craftsman')
    const town = appraise({ ...home, location: 'small_town' }, 100)
    const city = appraise({ ...home, location: 'downtown' }, 100)
    expect(city).toBeGreaterThan(town * 2)
  })

  it('the market lists homes for sale, rentals and land every year from 16', () => {
    let s = newGame({ seed: 3, city: TYPICAL_CITY })
    s = { ...s, character: { ...s.character, age: 15 } }
    s = quietYear(s)
    const types = new Set(s.market.listings.map((l) => l.type))
    expect([...types].sort()).toEqual(['land', 'rent', 'sale'])
  })
})

describe('buying, living, renting out', () => {
  it('rents a place to live and pays rent yearly', () => {
    let s = adult((x) => (x.money = 40_000))
    const rental = s.market.listings.find((l) => l.type === 'rent')!
    s = act(s, { type: 'rent_place', listingId: rental.id })
    expect(s.home.kind).toBe('renting')
    expect(s.home.rent).toBe(rental.price)
    s = quietYear(s)
    expect(s.lastYear.expenses).toBeGreaterThanOrEqual(rental.price)
  })

  it('buys a home with a mortgage, moves in, and sells it for the equity', () => {
    let s = adult((x) => {
      x.money = 150_000
      withJob(150_000)(x)
    })
    const home = generateHome(s, new Rng(9), 'suburbs', 'colonial')
    const l = list(s, home, 'sale', 500_000)
    expect(purchaseProblem(s, l, 'cash')).toBe('Not enough cash')
    expect(purchaseProblem(s, l, 'loan')).toBeNull()
    s = act(s, { type: 'buy_property', listingId: l.id, financing: 'loan' })
    expect(s.properties).toHaveLength(1)
    const p = s.properties[0]
    expect(s.home).toEqual({ kind: 'owned', propertyId: p.id })
    expect(p.use).toBe('residence')
    expect(s.money).toBe(50_000)
    const loan = s.loans.find((x) => x.propertyId === p.id)!
    expect(loan).toMatchObject({ kind: 'mortgage', balance: 400_000 })

    s = quietYear(s)
    expect(s.loans.find((x) => x.propertyId === p.id)!.balance).toBeLessThan(400_000)

    const worth = netWorth(s)
    const value = s.properties[0].value
    s = act(s, { type: 'sell_property', propertyId: p.id })
    expect(s.properties).toHaveLength(0)
    expect(s.loans.some((x) => x.propertyId === p.id)).toBe(false)
    expect(s.home.kind).toBe('parents')
    // Selling costs the agent's fee, plus capital gains tax on any gain above the $250k home exemption.
    const tax = Math.round(Math.max(0, value - p.boughtFor - 250_000) * 0.2)
    expect(netWorth(s)).toBeCloseTo(worth - 0.06 * value - tax, -1)
  })

  it('a bank turns down a mortgage you cannot afford', () => {
    const s = adult((x) => {
      x.money = 400_000
      withJob(30_000)(x)
    })
    const l = list(s, generateHome(s, new Rng(2), 'beach', 'mansion'), 'sale', 5_000_000)
    expect(purchaseProblem(s, l, 'loan')).toMatch(/Need|Income/)
    expect(act(s, { type: 'buy_property', listingId: l.id, financing: 'loan' })).toBe(s)
  })

  it('rents out a second home and collects rent', () => {
    let s = adult((x) => (x.money = 2_000_000))
    const a = list(s, generateHome(s, new Rng(3), 'suburbs', 'ranch'))
    const b = list(s, generateHome(s, new Rng(4), 'small_town', 'craftsman'))
    s = act(s, { type: 'buy_property', listingId: a.id, financing: 'cash' })
    s = act(s, { type: 'buy_property', listingId: b.id, financing: 'cash' })
    const [home, second] = s.properties
    expect(home.use).toBe('residence')
    expect(second.use).toBe('vacant')
    expect(act(s, { type: 'rent_out', propertyId: home.id })).toBe(s) // can't rent out where you live

    s = act(s, { type: 'rent_out', propertyId: second.id })
    expect(s.properties[1].use).toBe('rental')
    let collected = 0
    for (let i = 0; i < 5; i++) {
      s = quietYear(s)
      collected += s.properties.find((p) => p.id === second.id)?.occupied ?? 0
    }
    expect(collected).toBeGreaterThanOrEqual(3)
    expect(s.books!.reduce((sum, y) => sum + (y.lines['Rent collected'] ?? 0), 0)).toBeGreaterThan(0)
  })

  it('higher rent means more empty years', () => {
    const s = adult()
    const p = generateHome(s, new Rng(6), 'suburbs', 'ranch')
    const high = { ...p, rentLevel: 'high' as const }
    const low = { ...p, rentLevel: 'low' as const }
    expect(askingRent(high)).toBeGreaterThan(askingRent(low))
  })

  it('renovating restores condition and value; amenities add value', () => {
    let s = adult((x) => (x.money = 2_000_000))
    const home = { ...generateHome(s, new Rng(7), 'suburbs', 'colonial'), condition: 30, amenities: [] }
    home.value = appraise(home, 100)
    s = act(s, { type: 'buy_property', listingId: list(s, home).id, financing: 'cash' })
    const id = s.properties[0].id
    const before = s.properties[0].value
    s = act(s, { type: 'renovate', propertyId: id })
    expect(s.properties[0].condition).toBe(100)
    expect(s.properties[0].value).toBeGreaterThan(before)
    expect(act(s, { type: 'renovate', propertyId: id })).toBe(s) // once a year, and it's already new

    const v = s.properties[0].value
    s = act(s, { type: 'add_amenity', propertyId: id, amenity: 'pool' })
    expect(s.properties[0].amenities).toContain('pool')
    expect(s.properties[0].value).toBe(v + 45_000)
    expect(act(s, { type: 'add_amenity', propertyId: id, amenity: 'view' })).toBe(s) // can't build a view
  })

  it('borrows against equity', () => {
    let s = adult((x) => {
      x.money = 1_000_000
      withJob(300_000)(x)
    })
    s = act(s, { type: 'buy_property', listingId: list(s, generateHome(s, new Rng(8), 'suburbs', 'ranch'), 'sale', 500_000).id, financing: 'cash' })
    const id = s.properties[0].id
    const value = s.properties[0].value
    const cash = s.money
    s = act(s, { type: 'borrow', propertyId: id })
    const loan = s.loans.find((l) => l.kind === 'equity')!
    expect(loan.balance).toBeLessThanOrEqual(value * 0.7)
    expect(s.money).toBe(cash + loan.balance)
  })
})

describe('land development', () => {
  function landDeal(location: LocationId, zoning: 'residential' | 'commercial', acres: number, cash = 50_000_000) {
    let s = adult((x) => {
      x.money = cash
      withJob(200_000)(x)
    })
    const land = { ...generateLand(s, new Rng(1), location), zoning, acres }
    land.value = appraise(land, 100)
    s = act(s, { type: 'buy_property', listingId: list(s, land).id, financing: 'cash' })
    return s
  }

  it('checks zoning and lot size', () => {
    const s = landDeal('suburbs', 'residential', 0.5)
    const id = s.properties[0].id
    expect(act(s, { type: 'develop', propertyId: id, project: 'strip_mall', financing: 'cash' })).toBe(s)
    expect(act(s, { type: 'develop', propertyId: id, project: 'apartment_complex', financing: 'cash' })).toBe(s)
    expect(act(s, { type: 'develop', propertyId: id, project: 'duplex', financing: 'cash' })).not.toBe(s)
  })

  it('builds an apartment complex on a construction loan and starts renting it out', () => {
    let s = landDeal('suburbs', 'residential', 2, 3_000_000)
    s.job!.salary = 900_000
    const id = s.properties[0].id
    const cost = projectCost(s.properties[0], 'apartment_complex', s.market.index)
    s = act(s, { type: 'develop', propertyId: id, project: 'apartment_complex', financing: 'loan' })
    expect(s.properties[0].use).toBe('construction')
    const loan = s.loans.find((l) => l.kind === 'construction')!
    expect(loan.balance).toBe(Math.round(cost * 0.75))
    expect(loan.payment).toBe(0)

    for (let i = 0; i < 6 && s.properties[0]?.build; i++) s = quietYear(s)
    const p = s.properties.find((x) => x.id === id)!
    expect(p.build).toBeUndefined()
    expect(p).toMatchObject({ kind: 'multifamily', units: 36, label: 'Apartment Complex', use: 'rental' })
    expect(s.loans.find((l) => l.propertyId === id)!.payment).toBeGreaterThan(0)
    s = quietYear(s)
    expect(s.properties.find((x) => x.id === id)!.occupied).toBeGreaterThan(20)
  })

  it('every project is worth more than it costs in a cheap area, but not by double', () => {
    const s = adult()
    for (const project of Object.keys(PROJECTS) as ProjectId[]) {
      const def = PROJECTS[project]
      const land = { ...generateLand(s, new Rng(2), 'small_town'), zoning: def.zoning, acres: Math.max(def.minAcres, 1) }
      land.value = appraise(land, 100)
      const done = completedBuilding(land, project, 100)
      const total = projectCost(land, project, 100) + land.value
      expect(done.value).toBeGreaterThan(total)
      expect(done.value).toBeLessThan(total * 1.6)
    }
  })
})

describe('saves', () => {
  it('upgrades version 2 saves with an owned house and mortgage', () => {
    const v2 = {
      ...adult(),
      version: 2,
      home: { homeId: 'house', owned: true, value: 450_000 },
      loans: [{ id: 'loan1', kind: 'mortgage', balance: 300_000, rate: 0.055, payment: 21_000 }],
    } as Record<string, unknown>
    delete v2.properties
    delete v2.market
    const s = migrate(v2)!
    expect(s.version).toBe(10)
    expect(s.properties).toHaveLength(1)
    expect(s.properties[0]).toMatchObject({ style: 'colonial', value: 450_000, use: 'residence' })
    expect(s.home).toEqual({ kind: 'owned', propertyId: s.properties[0].id })
    expect(s.loans[0].propertyId).toBe(s.properties[0].id)
    expect(ageUp(s).character.age).toBe(31)
  })
})

describe('phased development', () => {
  it('a big lot holds several buildings, each on its own schedule', () => {
    let s = newGame({ seed: 4, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
    s.character.age = 35
    s.money = 50_000_000
    s.pending = []
    const lot = generateLand(s, new Rng(1), 'suburbs')
    lot.acres = 10
    lot.zoning = 'residential'
    lot.value = appraise(lot, s.market.index)
    lot.boughtFor = lot.value
    s.properties = [lot]
    const value = lot.value
    s = act(s, { type: 'develop', propertyId: lot.id, project: 'apartment_complex', financing: 'cash' })
    expect(s.properties).toHaveLength(2)
    const rest = s.properties.find((x) => x.id === lot.id)!
    const site = s.properties.find((x) => x.id !== lot.id)!
    expect(rest.kind).toBe('land')
    expect(rest.acres).toBe(8)
    expect(site.acres).toBe(2)
    expect(site.build?.project).toBe('apartment_complex')
    expect(rest.value + site.value).toBe(value)
    // The rest of the lot can start another building right away.
    s = act(s, { type: 'develop', propertyId: lot.id, project: 'apartment_complex', financing: 'cash' })
    expect(s.properties.filter((x) => x.build)).toHaveLength(2)
    expect(s.properties.find((x) => x.id === lot.id)!.acres).toBe(6)
    for (let i = 0; i < 6; i++) s = { ...ageUp(s), pending: [] }
    const built = s.properties.filter((x) => x.kind === 'multifamily')
    expect(built).toHaveLength(2)
    expect(built.map((x) => x.address)).toEqual([`${lot.address}, Phase 1`, `${lot.address}, Phase 2`])
    expect(built.every((x) => x.units === 36 && x.use === 'rental')).toBe(true)
  })

  it('a lot too small to split is built on whole', () => {
    let s = newGame({ seed: 4, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
    s.character.age = 35
    s.money = 50_000_000
    s.pending = []
    const lot = generateLand(s, new Rng(1), 'suburbs')
    lot.acres = 2.1
    lot.zoning = 'residential'
    s.properties = [lot]
    s = act(s, { type: 'develop', propertyId: lot.id, project: 'apartment_complex', financing: 'cash' })
    expect(s.properties).toHaveLength(1)
    expect(s.properties[0].build).toBeDefined()
  })

  it('spare acres around an old building can be split off and built on', () => {
    let s = newGame({ seed: 4, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
    s.character.age = 35
    s.money = 50_000_000
    s.pending = []
    const lot = generateLand(s, new Rng(1), 'suburbs')
    lot.acres = 10
    lot.zoning = 'residential'
    // Built before phases existed: the complex sits on the whole lot.
    const old = completedBuilding({ ...lot, acres: 2 }, 'apartment_complex', s.market.index)
    old.acres = 10
    old.value = appraise(old, s.market.index)
    s.properties = [old]
    const total = old.value
    s = act(s, { type: 'split_land', propertyId: old.id })
    expect(s.properties).toHaveLength(2)
    const land = s.properties.find((x) => x.kind === 'land')!
    expect(land.acres).toBe(8)
    expect(s.properties.find((x) => x.id === old.id)!.acres).toBe(2)
    expect(land.value + s.properties.find((x) => x.id === old.id)!.value).toBe(total)
    s = act({ ...s, pending: [] }, { type: 'develop', propertyId: land.id, project: 'apartment_complex', financing: 'cash' })
    expect(s.properties.filter((x) => x.build)).toHaveLength(1)
    // Nothing left to split.
    expect(act({ ...s, pending: [] }, { type: 'split_land', propertyId: old.id }).properties).toHaveLength(3)
  })

  it('rushing costs extra and takes a year off', () => {
    let s = newGame({ seed: 4, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
    s.character.age = 35
    s.money = 50_000_000
    s.pending = []
    const lot = generateLand(s, new Rng(1), 'suburbs')
    lot.acres = 2
    lot.zoning = 'residential'
    s.properties = [lot]
    s = act(s, { type: 'develop', propertyId: lot.id, project: 'apartment_complex', financing: 'cash' })
    const cost = s.properties[0].build!.cost
    const before = s.money
    s = act({ ...s, pending: [] }, { type: 'rush_build', propertyId: lot.id })
    expect(s.properties[0].build!.yearsLeft).toBe(1)
    expect(s.money).toBe(before - Math.round((cost * 0.25) / 1000) * 1000)
    // Once a year, and it finishes at the next birthday.
    expect(act({ ...s, pending: [] }, { type: 'rush_build', propertyId: lot.id }).money).toBe(s.money)
    s = { ...ageUp(s), pending: [] }
    expect(s.properties[0].kind).toBe('multifamily')
  })
})

describe('metrics', () => {
  it('land price breakdown adds up to its value', () => {
    const s = adult()
    const lot = { ...generateLand(s, new Rng(3), 'downtown'), zoning: 'commercial' as const, acres: 4 }
    const w = landBreakdown(lot, s.market.index)
    expect(w.total).toBeCloseTo(w.perAcre * 4)
    expect(w.base).toBe(LOCATIONS.downtown.land.commercial)
  })

  it('rental numbers and a build plan make sense', () => {
    const s = adult()
    const lot = { ...generateLand(s, new Rng(1), 'suburbs'), zoning: 'residential' as const, acres: 10 }
    const project = (Object.keys(PROJECTS) as ProjectId[]).find((id) => PROJECTS[id].kind === 'multifamily' && PROJECTS[id].minAcres <= 5)!
    const plan = projectPlan(s, lot, project)
    expect(plan.fit).toBeGreaterThanOrEqual(2)
    expect(plan.rent!.noi).toBeLessThan(plan.rent!.expected)
    expect(plan.yieldOnCost).toBeGreaterThan(0)
    const done = completedBuilding(lot, project, s.market.index)
    const m = rentalMetrics({ ...done, use: 'rental' })
    expect(m.full).toBeCloseTo(askingRent(done) * done.units)
    expect(m.capRate).toBeGreaterThan(0)
  })
})

describe('luxury tower', () => {
  it('only goes up in cities, rents for more per foot and costs more to run', () => {
    const s = adult()
    const country = { ...generateLand(s, new Rng(1), 'countryside'), zoning: 'residential' as const, acres: 5 }
    expect(projectProblem({ ...s, money: Infinity }, country, 'luxury_tower', 'cash')).toMatch(/Only/)
    const lot = { ...generateLand(s, new Rng(1), 'downtown'), zoning: 'residential' as const, acres: 3 }
    expect(projectProblem({ ...s, money: Infinity }, lot, 'luxury_tower', 'cash')).toBeNull()
    const tower = { ...completedBuilding(lot, 'luxury_tower', s.market.index), use: 'rental' as const }
    const plain = { ...completedBuilding(lot, 'apartment_complex', s.market.index), use: 'rental' as const }
    expect(tower.grade).toBe('luxury')
    expect((askingRent(tower) * tower.units) / tower.sqft).toBeGreaterThan(((askingRent(plain) * plain.units) / plain.sqft) * 1.05)
    const t = rentalMetrics(tower)
    const m = rentalMetrics(plain)
    expect(t.operating / t.expected).toBeGreaterThan(m.operating / m.expected)
    expect(t.noi / t.expected).toBeGreaterThan(0.4)
    expect(t.noi / t.expected).toBeLessThan(0.65)
  })
})

describe('penthouses', () => {
  it('range from a few million to supertall crowns in New York, and stay modest in small cities', () => {
    const s = adult()
    const nyc = Object.keys(CITIES).find((id) => CITIES[id].name === 'New York City')!
    const small = Object.keys(CITIES).find((id) => CITIES[id].name === 'Buffalo')!
    const rng = new Rng(4)
    const prices = Array.from({ length: 200 }, () => generateHome(s, rng, 'downtown', 'penthouse', nyc))
    const values = prices.map((p) => p.value).sort((a, b) => a - b)
    expect(values[0]).toBeLessThan(8e6)
    expect(values[values.length - 1]).toBeGreaterThan(40e6)
    expect(new Set(prices.map((p) => p.tower!.tier)).size).toBe(3)
    const buffalo = Array.from({ length: 100 }, () => generateHome(s, rng, 'downtown', 'penthouse', small))
    expect(buffalo.every((p) => p.tower!.tier !== 'landmark')).toBe(true)
  })
})

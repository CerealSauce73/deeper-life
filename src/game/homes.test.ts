import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { CITIES, TYPICAL_CITY } from './places'
import { MEGA_STYLES, STYLES, appraise, generateHome, generateLand, projectProblem, refreshMarket, trophyHomes, vacationJoy, VACATION_CAP } from './realestate'
import { Rng } from './rng'
import type { GameState, Property } from './types'

function rich(seed = 5): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'female', city: TYPICAL_CITY })
  s.character.age = 40
  s.log = []
  s.money = 3_000_000_000
  s.job = { careerId: 'teacher', level: 1, salary: 5_000_000, performance: 60, yearsAtLevel: 1, yearsInCareer: 5 }
  refreshMarket(s, new Rng(seed))
  return s
}
const quiet = (s: GameState) => {
  const next = ageUp({ ...s, pending: [] })
  return { ...next, pending: [], dead: false, character: { ...next.character, alive: true } }
}
function own(s: GameState, p: Property) {
  const id = `test-${s.market.listings.length}`
  s.market.listings.push({ id, type: p.kind === 'land' ? 'land' : 'sale', property: p, price: p.value })
  return act(s, { type: 'buy_property', listingId: id, financing: 'cash' })
}

describe('mega homes', () => {
  it('trophy estates and palaces have huge floor plans and grounds', () => {
    const s = rich()
    const estate = generateHome(s, new Rng(1), 'countryside', 'estate')
    expect(estate.sqft).toBeGreaterThanOrEqual(18_000)
    expect(estate.acres).toBeGreaterThanOrEqual(5)
    const palace = generateHome(s, new Rng(2), 'countryside', 'palace')
    expect(palace.sqft).toBeGreaterThanOrEqual(80_000)
    expect(palace.acres).toBeGreaterThanOrEqual(40)
    expect(palace.value).toBeGreaterThan(estate.value)
    // Every year at least one trophy home is on the market where there's room for one.
    expect(trophyHomes(s, new Rng(3), TYPICAL_CITY).length).toBeGreaterThan(0)
    for (const st of MEGA_STYLES) expect(STYLES[st].comfort).toBeGreaterThan(STYLES.mansion.comfort)
  })

  it('big land parcels come up in the countryside, and a palace can be built on them', () => {
    let s = rich()
    const sizes = new Set(Array.from({ length: 60 }, (_, i) => generateLand(s, new Rng(i), 'countryside').acres))
    expect(Math.max(...sizes)).toBeGreaterThanOrEqual(250)
    const land = { ...generateLand(s, new Rng(1), 'countryside'), zoning: 'residential' as const, acres: 100 }
    land.value = appraise(land, 100)
    s = own(s, land)
    const lot = s.properties[0]
    expect(projectProblem(s, lot, 'palace', 'cash')).toBeNull()
    expect(projectProblem(s, lot, 'sky_mansion', 'cash')).not.toBeNull()
    s = act(s, { type: 'develop', propertyId: lot.id, project: 'palace', financing: 'cash' })
    for (let i = 0; i < 7 && s.properties.some((p) => p.build); i++) s = quiet(s)
    const palace = s.properties.find((p) => p.style === 'palace')!
    expect(palace.sqft).toBe(150_000)
    expect(palace.amenities).toContain('ballroom')
  })
})

describe('main and vacation homes', () => {
  it('makes a home the main one, keeps the old one as a vacation home, and vacation homes add joy', () => {
    let s = rich()
    const a = generateHome(s, new Rng(1), 'suburbs', 'colonial')
    const b = generateHome(s, new Rng(2), 'suburbs', 'modern')
    s = own(s, a)
    s = own(s, b)
    const [pa, pb] = s.properties
    s = act(s, { type: 'main_home', propertyId: pa.id })
    expect(s.home).toMatchObject({ kind: 'owned', propertyId: pa.id })
    s = act(s, { type: 'main_home', propertyId: pb.id })
    expect(s.home).toMatchObject({ kind: 'owned', propertyId: pb.id })
    expect(s.properties.find((p) => p.id === pa.id)!.vacation).toBe(true)
    expect(vacationJoy(s)).toBeGreaterThan(0)
    expect(vacationJoy(s)).toBeLessThanOrEqual(VACATION_CAP)
    s = act(s, { type: 'vacation_home', propertyId: pa.id, on: false })
    expect(s.properties.find((p) => p.id === pa.id)!.vacation).toBeUndefined()
    s = act(s, { type: 'vacation_home', propertyId: pa.id, on: true })
    s = act(s, { type: 'rent_out', propertyId: pa.id })
    expect(s.properties.find((p) => p.id === pa.id)!.vacation).toBeUndefined()
  })

  it('a home in another city becomes the main home by moving there', () => {
    let s = rich()
    const other = Object.keys(CITIES).find((id) => id !== TYPICAL_CITY && id.startsWith('us/') && CITIES[id].size === 'metro')!
    const here = generateHome(s, new Rng(1), undefined, undefined, TYPICAL_CITY)
    const away = generateHome(s, new Rng(2), undefined, undefined, other)
    s = own(s, here)
    s = act(s, { type: 'main_home', propertyId: s.properties[0].id })
    s = own(s, away)
    const awayId = s.properties[1].id
    s = act(s, { type: 'main_home', propertyId: awayId })
    expect(s.home).toMatchObject({ kind: 'owned', propertyId: awayId })
    expect(s.properties[0].vacation).toBe(true)
  })
})

describe('requesting land', () => {
  it('limits acres by how built up the city is, and charges more for bigger assemblies', async () => {
    const { landLimit, landQuote } = await import('./realestate')
    expect(landLimit('us/ny/new-york-city', 'downtown')).toBeLessThanOrEqual(2)
    expect(landLimit('us/ny/new-york-city', 'suburbs')).toBeLessThan(50)
    expect(landLimit('us/nj/princeton', 'countryside')).toBeGreaterThan(1000)
    const s = rich()
    expect(landQuote(s, 'us/ny/new-york-city', 'suburbs', 1000, 'residential').problem).toMatch(/open land/)
    const small = landQuote(s, 'us/nj/princeton', 'countryside', 10, 'residential')
    const big = landQuote(s, 'us/nj/princeton', 'countryside', 1000, 'residential')
    expect(big.premium).toBeGreaterThan(small.premium)
    expect(big.problem).toBeNull()
  })

  it('buys the parcel, sometimes short when owners hold out, as often as you like', () => {
    let s = rich()
    const before = s.money
    s = act(s, { type: 'request_land', cityId: 'us/nj/princeton', location: 'countryside', acres: 1000, zoning: 'residential' })
    const lot = s.properties.find((p) => p.kind === 'land')!
    expect(lot.city).toBe('us/nj/princeton')
    expect(lot.acres).toBeGreaterThan(600)
    expect(lot.acres).toBeLessThanOrEqual(1000)
    expect(before - s.money).toBe(lot.boughtFor)
    // Land isn't limited to once a year anymore.
    const again = act(s, { type: 'request_land', cityId: 'us/nj/princeton', location: 'countryside', acres: 5, zoning: 'residential' })
    expect(again).not.toBe(s)
  })
})

describe('land prices', () => {
  it('pricey cities have far pricier land, and rents do not balloon with it', async () => {
    const { landQuote, generateHome, askingRent } = await import('./realestate')
    const s = rich()
    const nyc = landQuote(s, 'us/ny/new-york-city', 'downtown', 1, 'residential').perAcre
    const columbus = landQuote(s, 'us/oh/columbus', 'downtown', 1, 'residential').perAcre
    expect(nyc).toBeGreaterThan(20e6)
    expect(columbus).toBeLessThan(1.5e6)
    const home = generateHome(s, new Rng(4), 'downtown', 'townhouse', 'us/ny/new-york-city')
    // Rent stays under 5% of a downtown New York townhouse's price.
    expect(askingRent(home)).toBeLessThan(home.value * 0.05)
  })
})

describe('penthouses', () => {
  it('New York lists all three penthouse levels, at home or when browsing from elsewhere', async () => {
    const { awayListings, refreshMarket } = await import('./realestate')
    const tiers = (ls: { property: Property }[]) => new Set(ls.filter((l) => l.property.style === 'penthouse').map((l) => l.property.tower!.tier))
    const s = rich()
    expect([...tiers(awayListings(s, new Rng(2), 'us/ny/new-york-city'))].sort()).toEqual(['classic', 'landmark', 'luxury'])
    const ny = newGame({ seed: 3, firstName: 'N', gender: 'male', city: 'us/ny/new-york-city' })
    ny.character.age = 30
    refreshMarket(ny, new Rng(4))
    expect(tiers(ny.market.listings).size).toBe(3)
  })
})

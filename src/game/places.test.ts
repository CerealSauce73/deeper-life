import { describe, expect, it } from 'vitest'
import { act, ageUp, continueAs, newGame } from './engine'
import { migrate } from './migrate'
import { CITIES, CITY_IDS, COUNTRIES, US_STATES, capitalGainsRate, cityOf, incomeTaxRate, residenceOf } from './places'
import { campaignProblem } from './politics'
import { REAL_TEAMS, sportsOf } from './sports'
import { Rng } from './rng'
import { capitalGainsTax } from './tax'
import type { GameState } from './types'
import { createPerson } from './util'

function adult(city: string, tweak: (s: GameState) => void = () => {}): GameState {
  const s = newGame({ seed: 5, firstName: 'Sam', gender: 'male', city })
  s.character.age = 30
  s.money = 5_000_000
  tweak(s)
  return s
}
const quiet = (s: GameState) => {
  const n = ageUp({ ...s, pending: [], scheduled: [] })
  return { ...n, pending: [], scheduled: [] }
}

describe('places', () => {
  it('has every US state and DC, each with cities, plus other countries', () => {
    expect(US_STATES).toHaveLength(51)
    for (const st of US_STATES) expect(st.cities.length, st.name).toBeGreaterThanOrEqual(1)
    expect(Object.keys(COUNTRIES).length).toBeGreaterThanOrEqual(25)
    expect(new Set(CITY_IDS).size).toBe(CITY_IDS.length)
    expect(CITIES['us/tx/austin'].label).toBe('Austin, TX')
  })

  it('you are born somewhere, usually in the US, and the log says where', () => {
    const born = Array.from({ length: 60 }, (_, i) => newGame({ seed: i + 1 }))
    expect(born.filter((s) => cityOf(s).country === 'us').length).toBeGreaterThan(40)
    const s = newGame({ seed: 1, city: 'us/fl/miami' })
    expect(s.log[0].text).toContain('Miami, Florida')
    expect(residenceOf(s).citizen).toEqual(['us'])
  })

  it('older saves get a hometown that stays the same', () => {
    const s = newGame({ seed: 3 })
    delete s.place
    const a = cityOf(s).id
    expect(cityOf(migrate(JSON.parse(JSON.stringify(s)))!).id).toBe(a)
  })

  it('state taxes: Texas has none, California does', () => {
    expect(incomeTaxRate(adult('us/tx/austin'))).toBeCloseTo(0.24)
    expect(incomeTaxRate(adult('us/ca/los-angeles'))).toBeCloseTo(0.333)
    expect(capitalGainsRate(adult('us/ca/los-angeles'))).toBeCloseTo(0.293)
    expect(capitalGainsTax(adult('us/fl/miami'), 100_000)).toBe(20_000)
  })

  it('pay and house prices follow the city', () => {
    const sf = adult('us/ca/san-francisco')
    const ms = adult('us/ms/jackson')
    const home = (s: GameState) => s.market.listings.filter((l) => l.type === 'sale').reduce((sum, l) => sum + l.price, 0)
    const a = quiet(sf)
    const b = quiet(ms)
    expect(home(a)).toBeGreaterThan(home(b) * 3)
    const hire = (s: GameState) => act({ ...s, education: { ...s.education, degrees: ['bachelor'] } as GameState['education'] }, { type: 'apply_job', careerId: 'retail' })
    const ja = hire(sf).job
    const jb = hire(ms).job
    if (ja && jb) expect(ja.salary).toBeGreaterThan(jb.salary)
  })

  it('moves within the US, leaving the job and renting in the new city', () => {
    let s = adult('us/oh/columbus')
    s.job = { careerId: 'retail', level: 0, salary: 30_000, performance: 50, yearsAtLevel: 0, yearsInCareer: 0 }
    s = act(s, { type: 'move', cityId: 'us/tx/austin' })
    expect(cityOf(s).id).toBe('us/tx/austin')
    expect(s.job).toBeNull()
    expect(s.home.kind).toBe('renting')
    expect(s.home.rental!.city).toBe('us/tx/austin')
    expect(s.market.listings.every((l) => l.property.city === 'us/tx/austin')).toBe(true)
  })

  it('abroad needs a visa: a degree or enough money', () => {
    const broke = adult('us/tx/austin', (x) => (x.money = 50_000))
    expect(act(broke, { type: 'move', cityId: 'fr/paris' })).toBe(broke)
    const grad = adult('us/tx/austin', (x) => (x.education.degrees = ['bachelor'] as never))
    const moved = act(grad, { type: 'move', cityId: 'fr/paris' })
    expect(cityOf(moved).country).toBe('fr')
    const rich = adult('us/tx/austin', (x) => (x.money = 50_000_000))
    expect(cityOf(act(rich, { type: 'move', cityId: 'mc/monte-carlo' })).id).toBe('mc/monte-carlo')
  })

  it('Americans abroad still pay US tax until they renounce, and citizenship takes years', () => {
    let s = adult('us/tx/austin', (x) => (x.money = 50_000_000))
    s = act(s, { type: 'move', cityId: 'ae/dubai' })
    expect(incomeTaxRate(s)).toBeCloseTo(0.24)
    expect(act(s, { type: 'renounce_us' })).toBe(s)
    s = act({ ...s, actionsThisYear: [] }, { type: 'move', cityId: 'bs/nassau' })
    s.character.age += 10
    s = act(s, { type: 'naturalize' })
    expect(residenceOf(s).citizen).toContain('bs')
    s = act(s, { type: 'renounce_us' })
    expect(residenceOf(s).citizen).toEqual(['bs'])
    expect(incomeTaxRate(s)).toBe(0)
    expect(capitalGainsRate(s)).toBe(0)
  })

  it('the flat tax for rich newcomers replaces income tax', () => {
    let s = adult('us/tx/austin', (x) => (x.money = 50_000_000))
    s.place!.citizen = ['gb']
    s = act(s, { type: 'move', cityId: 'it/milan' })
    expect(incomeTaxRate(s)).toBeCloseTo(0.43)
    s = act(s, { type: 'flat_tax', on: true })
    expect(incomeTaxRate(s)).toBe(0)
    s.job = { careerId: 'retail', level: 0, salary: 5_000_000, performance: 50, yearsAtLevel: 0, yearsInCareer: 0 }
    expect(quiet(s).lastYear.taxes).toBeGreaterThanOrEqual(220_000)
  })

  it('heirs grow up where the parent lived', () => {
    const s = adult('pt/lisbon')
    createPerson(s, new Rng(1), 'child', { age: 20, lastName: s.character.lastName })
    const kid = s.family.find((r) => r.relation === 'child')!
    const next = continueAs({ ...s, dead: true, causeOfDeath: 'old age' }, kid.id)
    expect(cityOf(next).id).toBe('pt/lisbon')
    expect(residenceOf(next).citizen).toContain('pt')
  })

  it('only US citizens living in the US can run for office', () => {
    const s = adult('fr/paris', (x) => (x.renown.fame = 90))
    expect(campaignProblem(s, 'mayor')).toMatch(/US/)
    expect(campaignProblem(adult('us/tx/austin', (x) => (x.renown.fame = 90)), 'mayor')).toBeNull()
  })

  it('buys property in another city without moving, and moves into it later', () => {
    let s = adult('us/tx/austin')
    s = act(s, { type: 'browse_city', cityId: 'us/fl/miami' })
    const l = s.market.away!.listings.find((x) => x.type === 'sale' && x.price < 4_000_000)!
    expect(l.property.city).toBe('us/fl/miami')
    s = act(s, { type: 'buy_property', listingId: l.id, financing: 'cash' })
    const p = s.properties[0]
    expect(p.city).toBe('us/fl/miami')
    expect(p.use).toBe('vacant')
    expect(act(s, { type: 'move_in', propertyId: p.id })).toBe(s)
    s = act(s, { type: 'rent_out', propertyId: p.id })
    s = act({ ...s, actionsThisYear: [] }, { type: 'move', cityId: 'us/fl/miami' })
    expect(s.home.kind).toBe('owned')
    expect(s.home.propertyId).toBe(p.id)
  })

  it('sports teams play in real cities, and old made-up cities are renamed', () => {
    for (const t of REAL_TEAMS) if (t.city) expect(CITIES[t.city]).toBeTruthy()
    expect(REAL_TEAMS.filter((t) => t.city).length).toBeGreaterThan(130)
    const old = newGame({ seed: 2 })
    old.sports = { teams: [], listings: [{ id: 'x', name: 'Bay City Rovers', sport: 'soccer', division: 3, price: 1, roster: 50, fans: 50 }] }
    const m = migrate(JSON.parse(JSON.stringify(old)))!
    expect(sportsOf(m).listings[0].name).toBe('San Francisco Rovers')
    expect(sportsOf(m).listings[0].city).toBe('us/ca/san-francisco')
  })
})

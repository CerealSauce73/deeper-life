import { describe, expect, it } from 'vitest'
import { DILIGENCE, diligenceCost, refreshDeals } from './angel'
import { act, ageUp, newGame } from './engine'
import { BUILDS, buildProblem, estatesOf, estatesValue, refreshIslands } from './estates'
import { AUTO_DOWN, LUXURY, SECURITY, dealerPrice, directProblem, lifestyleCosts, protection, salesTerms, securityOf } from './luxury'
import { netWorth } from './money'
import { refreshMarket } from './realestate'
import { Rng } from './rng'
import type { GameState } from './types'

function adult(tweak: (s: GameState) => void = () => {}, seed = 55): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'male' })
  s.character.age = 40
  s.log = []
  s.stats = { health: 80, happiness: 80, smarts: 80, looks: 80 }
  refreshMarket(s, new Rng(seed))
  refreshDeals(s, new Rng(seed))
  refreshIslands(s, new Rng(seed))
  tweak(s)
  return s
}

const quietYear = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true } }
}

describe('buying vehicles', () => {
  it('every vehicle can be bought somehow, and makers and specs are filled in', () => {
    for (const [kind, d] of Object.entries(LUXURY)) {
      const t = salesTerms(kind)
      expect(t.dealer || t.direct || t.classic, kind).toBeTruthy()
      expect(d.make && d.specs, kind).toBeTruthy()
    }
  })

  it('a dealer finances a car with 20% down and selling it pays off the loan', () => {
    let s = adult((x) => (x.money = 100_000))
    const price = dealerPrice('porsche_911')
    expect(price).toBeGreaterThan(LUXURY.porsche_911.price)
    s = act(s, { type: 'buy_luxury', kind: 'porsche_911', finance: true })
    expect(s.money).toBe(100_000 - Math.round(price * AUTO_DOWN))
    const loan = s.loans.find((l) => l.kind === 'auto')!
    expect(loan.balance).toBe(price - Math.round(price * AUTO_DOWN))
    s = act(s, { type: 'sell_luxury', itemId: s.lifestyle.items[0].id })
    expect(s.loans.some((l) => l.kind === 'auto')).toBe(false)
  })

  it('hypercars are by invitation only, and orders arrive after the wait', () => {
    let s = adult((x) => (x.money = 10_000_000))
    expect(directProblem(s, 'tourbillon')).toMatch(/invitation/)
    expect(act(s, { type: 'buy_luxury', kind: 'tourbillon' })).toBe(s)
    s.money = 200_000_000
    expect(directProblem(s, 'tourbillon')).toBeNull()
    // Ferrari wants you to own a Ferrari first.
    expect(directProblem(s, 'sf90')).toMatch(/owners/)
    s = act(s, { type: 'order_direct', kind: 'tourbillon' })
    expect(s.lifestyle.orders).toHaveLength(1)
    expect(s.money).toBe(200_000_000 - LUXURY.tourbillon.price * 0.25)
    for (let i = 0; i < salesTerms('tourbillon').lead; i++) s = quietYear(s)
    expect(s.lifestyle.orders).toHaveLength(0)
    expect(s.lifestyle.items.some((i) => i.kind === 'tourbillon')).toBe(true)
  })

  it('lists pre-owned vehicles you can buy outright', () => {
    let s = quietYear(adult((x) => (x.money = 1e9)))
    const l = s.lifestyle.preowned![0]
    s = act(s, { type: 'buy_preowned', listingId: l.id })
    expect(s.lifestyle.items.some((i) => i.kind === l.kind && i.boughtFor === l.price)).toBe(true)
  })
})

describe('due diligence', () => {
  it('a full review costs more, sharpens the read and lists findings', () => {
    let s = adult((x) => (x.money = 10_000_000))
    const d = s.angel.deals[0]
    expect(diligenceCost(s, d, 'full')).toBeGreaterThan(diligenceCost(s, d, 'quick'))
    s = act(s, { type: 'angel_diligence', dealId: d.id, level: 'full' })
    const checked = s.angel.deals.find((x) => x.id === d.id)!
    expect(checked.checked).toBe('full')
    expect(checked.findings).toHaveLength(DILIGENCE.full.topics)
    expect(Math.abs(checked.read - d.quality)).toBeLessThanOrEqual(DILIGENCE.full.noise + 1e-9)
  })
})

describe('islands and golf', () => {
  it('buys an island, builds by size and earns from a resort', () => {
    let s = adult((x) => (x.money = 2e9))
    const listing = estatesOf(s).listings[0]
    s = act(s, { type: 'buy_island', listingId: listing.id })
    const isle = estatesOf(s).islands[0]
    expect(netWorth(s)).toBeCloseTo(2e9, -2)
    expect(buildProblem(s, isle, 'villa')).toMatch(/dock/)
    s = act(s, { type: 'build_island', islandId: isle.id, build: 'dock' })
    expect(buildProblem(s, estatesOf(s).islands[0], 'villa')).toBeNull()
    // A tiny cay can't take a golf course or an airstrip.
    const tiny = { ...isle, size: 'cay' as const, acres: 5, builds: [] }
    expect(buildProblem(s, tiny, 'airstrip')).toMatch(/medium/)
    expect(estatesValue(s)).toBeGreaterThan(0)
    expect(BUILDS.mega_resort.minSize).toBe('large')
  })

  it('a country club fills up with members and makes money', () => {
    let s = adult((x) => (x.money = 300_000_000))
    s = act(s, { type: 'build_golf', plan: 'country_club', cityId: 'us/fl/tampa', site: 'suburbs', style: 'parkland', architect: 'marsh', name: 'Test Club' })
    expect(estatesOf(s).golf.length).toBe(1)
    for (let i = 0; i < 5; i++) s = quietYear(s)
    const c = estatesOf(s).golf[0]
    expect(c.yearsLeft).toBe(0)
    expect(c.members).toBeGreaterThan(100)
    expect(c.lastProfit).toBeGreaterThan(0)
  })
})

describe('security', () => {
  it('hires anything from a bodyguard to a security firm, and an old bodyguard still counts', () => {
    let s = adult((x) => (x.money = 50_000_000))
    expect(protection(s)).toBe(0)
    s = act(s, { type: 'set_security', tier: 'bodyguard' })
    expect(protection(s)).toBe(SECURITY.bodyguard.protection)
    s = act(s, { type: 'set_security', tier: 'firm' })
    expect(securityOf(s)!.tier).toBe('firm')
    expect(lifestyleCosts(s).staff).toBe(SECURITY.firm.cost)
    const old = adult()
    ;(old.lifestyle.staff as Record<string, string>).bodyguard = 'Giles'
    expect(securityOf(old)).toEqual({ tier: 'bodyguard', lead: 'Giles' })
  })
})

import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { refreshMarket } from './realestate'
import { Rng } from './rng'
import { clawback, fairValue, priceFor, saleProblem } from './sale'
import type { GameState } from './types'

function owner(seed = 4, profit = 20e6): GameState {
  let s = newGame({ seed, firstName: 'Test', gender: 'male' })
  s.character.age = 40
  s.education.degrees = ['high_school', 'bachelor']
  s.education.major = 'computer_science'
  s.money = 20_000_000
  refreshMarket(s, new Rng(seed))
  s = act(s, { type: 'start_business', bizType: 'tech_startup', structure: 'llc', name: 'Byte' })
  const b = s.businesses[0]
  b.lastYear = { revenue: profit * 5, costs: profit * 4, profit }
  b.history = [profit * 0.8, profit * 0.9, profit]
  b.scale = 20
  b.reputation = 70
  return s
}
const year = (s: GameState) => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true } }
}

/** Runs a sale to a signed deal, trying seeds until diligence doesn't kill it. */
function signed(ncYears = 5) {
  for (let seed = 1; seed < 40; seed++) {
    let s = owner(seed)
    const id = s.businesses[0].id
    s = act(s, { type: 'sale_start', businessId: id, banker: 'boutique', style: 'auction' })
    const p = s.businesses[0].sale!
    expect(p.bids.length).toBeGreaterThanOrEqual(2)
    s = act(s, { type: 'sale_shortlist', businessId: id, keep: p.bids.map((x) => x.id) })
    const o = s.businesses[0].sale!.offers[0]
    s = act(s, { type: 'sale_sign', businessId: id, offerId: o.id, ncYears, ncScope: 'industry', ncGeo: 'world', stay: 1 })
    if (s.businesses[0]?.sale?.stage === 'signed') return { s, id }
  }
  throw new Error('never signed')
}

describe('selling a company', () => {
  it('runs banker, bids, final offers, signing and closing', () => {
    const { s: s0, id } = signed()
    const before = s0.money
    const price = s0.businesses[0].sale!.signed!.price
    const s = act(s0, { type: 'sale_close', businessId: id })
    expect(s.businesses.find((b) => b.id === id)).toBeUndefined()
    expect(s.money).toBeGreaterThan(before + price * 0.25)
    expect(s.nonCompetes?.[0]?.type).toBe('tech_startup')
    expect(s.saleTail?.some((t) => t.kind === 'escrow')).toBe(true)
    expect(s.saleTail?.some((t) => t.kind === 'salary')).toBe(true)
  })

  it('pays a lower price for a narrower non-compete', () => {
    const { s } = signed()
    const o = s.businesses[0].sale!.signed!
    expect(priceFor(o, { ncYears: 2, ncScope: 'products', ncGeo: 'country', stay: o.stay })).toBeLessThan(priceFor(o, { ncYears: 5, ncScope: 'industry', ncGeo: 'world', stay: o.stay }))
  })

  it('sues you for starting a rival during the non-compete', () => {
    const { s: s0, id } = signed()
    let s = act(s0, { type: 'sale_close', businessId: id })
    const nc = s.nonCompetes![0]
    s.money += 10_000_000
    const before = s.money
    s = act(s, { type: 'start_business', bizType: 'tech_startup', structure: 'llc', name: 'Byte 2' })
    expect(before - s.money).toBeGreaterThanOrEqual(clawback(nc))
    expect(s.nonCompetes).toHaveLength(0)
  })

  it('pays escrow and salary over the next years, and the non-compete runs out', () => {
    const { s: s0, id } = signed(1)
    let s = act(s0, { type: 'sale_close', businessId: id })
    for (let i = 0; i < 6; i++) s = year(s)
    expect(s.saleTail).toHaveLength(0)
    expect(s.nonCompetes).toHaveLength(0)
  })

  it('finds no buyer for a company too big for anyone to afford', () => {
    const s = owner(4, 200e9)
    expect(fairValue(s.businesses[0])).toBeGreaterThan(1e12)
    expect(saleProblem(s, s.businesses[0], 'bulge')).toMatch(/No buyer/)
  })

  it('still offers a quick sale at a discount', () => {
    const s0 = owner()
    const s = act(s0, { type: 'biz_sell', businessId: s0.businesses[0].id })
    expect(s.businesses).toHaveLength(0)
    expect(s.nonCompetes ?? []).toHaveLength(0)
  })
})

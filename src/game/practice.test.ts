import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { FIRM_TIERS, MAX_PARTNERS, capacity, ensurePractice, partnerCount, salariedCap, salariedPartners, tierOf } from './practice'
import { refreshMarket } from './realestate'
import { Rng } from './rng'
import type { GameState } from './types'

function founder(seed = 7): GameState {
  let s = newGame({ seed, firstName: 'Test', gender: 'male' })
  s.character.age = 25
  s.log = []
  s.stats = { health: 80, happiness: 80, smarts: 75, looks: 70 }
  s.education.degrees = ['high_school', 'bachelor', 'mba']
  s.education.major = 'business'
  s.money = 300_000
  refreshMarket(s, new Rng(seed))
  s = act(s, { type: 'start_business', bizType: 'accounting_firm', structure: 'llc', name: 'Ledgerline' })
  return s
}

function year(s: GameState): GameState {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true } }
}

const firmOf = (s: GameState) => s.businesses[0]
const owned = (s: GameState) => firmOf(s).ownership + firmOf(s).shareholders.reduce((sum, h) => sum + h.share, 0)

describe('accounting firm partnerships', () => {
  it('a solo practice fills up, turns clients away, and pays its owner at year end', () => {
    let s = founder()
    for (let i = 0; i < 6; i++) s = year(s)
    const b = firmOf(s)
    expect(partnerCount(b)).toBe(1)
    expect(b.practice!.clients).toBe(capacity(b))
    expect(b.practice!.turnedAway).toBeGreaterThan(0)
    expect(b.practice!.payout!.mine).toBeGreaterThan(100_000)
    expect(s.log.some((l) => /year-end profits/.test(l.text))).toBe(true)
  })

  it('a new partner pays in, takes a share, and adds room for clients', () => {
    let s = founder()
    s = year(s)
    s = year(s)
    const before = firmOf(s)
    const c = before.practice!.candidates[0]
    expect(c).toBeTruthy()
    s = act(s, { type: 'firm_admit', businessId: before.id, index: 0, salaried: false })
    const b = firmOf(s)
    expect(partnerCount(b)).toBe(2)
    expect(b.cash).toBe(before.cash + c.buyIn * c.count)
    expect(b.ownership).toBeLessThan(1)
    expect(b.ownership).toBeGreaterThanOrEqual(0.5)
    expect(owned(s)).toBeCloseTo(1, 6)
    expect(capacity(b)).toBeGreaterThan(capacity(before))
    expect(b.board).toBeUndefined()
  })

  it('salaried partners take no stake, and laterals only join for equity', () => {
    let s = founder()
    s = year(s)
    const id = firmOf(s).id
    s = act(s, { type: 'firm_admit', businessId: id, index: 0, salaried: true })
    expect(firmOf(s).ownership).toBe(1)
    expect(salariedPartners(firmOf(s))).toBe(1)
    expect(salariedCap(firmOf(s))).toBe(2)
    const p = ensurePractice(firmOf(s))
    p.candidates = [{ name: 'Pat Lee (from Mercer Pike)', count: 1, lateral: true, skill: 70, age: 45, book: 10, buyIn: 100_000 }]
    expect(act(s, { type: 'firm_admit', businessId: id, index: 0, salaried: true })).toBe(s)
  })

  it('mergers bring partners, clients and offices', () => {
    let s = founder()
    s = year(s)
    const b = firmOf(s)
    const p = ensurePractice(b)
    p.merger = { name: 'Hale & Brandt', partners: 30, clients: 600, offices: 2, share: 0.4, skill: 60 }
    const clients = p.clients
    s = act(s, { type: 'firm_merge', businessId: b.id, accept: true })
    const x = firmOf(s)
    expect(partnerCount(x)).toBe(31)
    expect(x.practice!.clients).toBe(clients + 600)
    expect(x.locations).toBe(b.locations + 2)
    expect(x.ownership).toBeCloseTo(0.6, 6)
    expect(tierOf(x).name).toBe('National firm')
  })

  it('can grow to Big Four size by bringing in partners every year', () => {
    let s = founder(3)
    const id = firmOf(s).id
    for (let i = 0; i < 45; i++) {
      s = year(s)
      for (let k = 0; k < 3; k++) {
        const next = act(s, { type: 'firm_admit', businessId: id, index: 0, salaried: false })
        if (next === s) break
        s = next
      }
      if (firmOf(s).practice?.merger) s = act(s, { type: 'firm_merge', businessId: id, accept: true })
      expect(owned(s)).toBeCloseTo(1, 6)
    }
    const b = firmOf(s)
    expect(partnerCount(b)).toBeGreaterThanOrEqual(FIRM_TIERS[FIRM_TIERS.length - 1].min)
    expect(partnerCount(b)).toBeLessThanOrEqual(MAX_PARTNERS)
    expect(b.lastYear.revenue).toBeGreaterThan(20_000_000_000)
    expect(b.lastYear.profit).toBeGreaterThan(0)
    expect(s.log.some((l) => /Big Four/.test(l.text))).toBe(true)
  })

  it('firms from older saves turn their extra offices into salaried partners', () => {
    const s = founder()
    const b = firmOf(s)
    b.locations = 8
    const p = ensurePractice(b)
    expect(salariedPartners(b)).toBe(7)
    expect(p.clients).toBeGreaterThan(100)
    expect(p.clients).toBeLessThanOrEqual(capacity(b))
  })
  it('partners draw monthly and settle up at year end', () => {
    let s = founder()
    s = year(s)
    s = act(s, { type: 'firm_admit', businessId: firmOf(s).id, index: 0, salaried: false })
    s = year(s)
    s = year(s)
    const p = firmOf(s).practice!
    expect(p.payout!.draw).toBeGreaterThan(0)
    expect(s.log.some((l) => /monthly draws/.test(l.text))).toBe(true)
  })

  it('national firms can build a network of member firms abroad that pay fees', () => {
    let s = founder()
    const b = firmOf(s)
    b.shareholders.push({ name: 'Partner class', kind: 'firm_partner', share: 0, invested: 0, count: 40, skill: 60, age: 45, salaried: true })
    b.cash = 50_000_000
    const p = ensurePractice(b)
    p.network = { members: [], offer: { name: 'Mori & Co', country: 'Japan', partners: 20, revenue: 30_000_000, joined: 2030 } }
    s = act(s, { type: 'firm_network', businessId: b.id, accept: true })
    expect(firmOf(s).practice!.network!.members[0].name).toBe('Ledgerline Japan')
    expect(firmOf(s).ownership).toBe(1)
    const before = firmOf(s).practice!.network!.members[0].revenue
    s = year(s)
    // Fees are 2% of member revenue on top of the firm's own billing.
    expect(firmOf(s).practice!.network!.members[0].revenue).not.toBe(before)
  })
})

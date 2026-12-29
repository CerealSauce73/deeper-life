import { describe, expect, it } from 'vitest'
import { ratios } from './accounting'
import { act, newGame } from './engine'
import { valuation } from './business'
import { PRIVATE_UNITS, capTable } from './captable'
import { TYPICAL_CITY } from './places'
import type { FinancialYear, GameState } from './types'

function company(): GameState {
  let s = newGame({ seed: 12, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = 35
  s.pending = []
  s.money = 1e9
  s = act(s, { type: 'start_business', bizType: 'coffee_shop', structure: 'llc', name: 'Co' })
  const b = s.businesses[0]
  b.lastYear = { revenue: 8e6, costs: 6e6, profit: 2e6 }
  return s
}

describe('cap table', () => {
  it('splits a private company into units that add up to the whole', () => {
    const s = company()
    const b = s.businesses[0]
    b.ownership = 0.7
    b.shareholders = [{ name: 'Seed Fund', kind: 'investor', share: 0.3, invested: 500_000 }]
    const t = capTable(s, b)
    expect(t.shares).toBe(PRIVATE_UNITS)
    expect(t.rows.map((r) => r.kind)).toEqual(['you', 'investor'])
    expect(t.rows.reduce((a, r) => a + r.shares, 0)).toBe(PRIVATE_UNITS)
    expect(t.rows[1].value).toBe(Math.round(valuation(b) * 0.3))
    expect(t.control).toBe(true)
  })

  it('lists the activist and the public float for a listed company', () => {
    const s = company()
    const b = s.businesses[0]
    b.ownership = 0.4
    b.shareholders = []
    b.listing = { ticker: 'CO', shares: 100_000_000, price: 10, ipoPrice: 8, ipoAge: 30 }
    b.activist = { name: 'Raider Capital', stake: 0.06, since: 34 }
    const t = capTable(s, b)
    expect(t.rows.map((r) => r.kind)).toEqual(['you', 'activist', 'public'])
    expect(t.rows.reduce((a, r) => a + r.share, 0)).toBeCloseTo(1, 6)
    expect(t.pricePerShare).toBeCloseTo(10, 6)
    expect(t.control).toBe(false)
  })

  it('reports growth and operating margin against the year before', () => {
    const y = (revenue: number): FinancialYear => ({
      age: 40,
      revenue,
      cogs: revenue * 0.3,
      wages: revenue * 0.3,
      rent: 0,
      marketing: 0,
      royalties: 0,
      execPay: 0,
      ownerPay: 0,
      consulting: 0,
      depreciation: 0,
      other: 0,
      netIncome: revenue * 0.4,
      cash: 1e6,
      equipment: 0,
      paidIn: 0,
      startCash: 0,
      contributions: 0,
      distributions: 0,
      capex: 0,
    })
    const r = Object.fromEntries(ratios(y(1.2e6), y(1e6)).map((x) => [x.label, x.value]))
    expect(r['Revenue growth']).toBe('20.0%')
    expect(r['Operating margin']).toBe('40.0%')
  })
})

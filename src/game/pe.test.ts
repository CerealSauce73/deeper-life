import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { CALL_SHARE, activeFund, aum, carryDue, dealTerms, dealValue, lpOf, peOf, peYear, type PeDeal, type PeFund } from './pe'
import { refreshMarket } from './realestate'
import { Rng } from './rng'
import type { GameState } from './types'

function financier(seed = 1, money = 8_000_000): GameState {
  let s = newGame({ seed, firstName: 'Test', gender: 'male' })
  s.character.age = 30
  s.log = []
  s.stats = { health: 80, happiness: 80, smarts: 80, looks: 70 }
  s.education.degrees = ['high_school', 'bachelor', 'mba']
  s.education.major = 'business'
  s.money = money
  refreshMarket(s, new Rng(seed))
  s = act(s, { type: 'start_business', bizType: 'private_equity', structure: 'llc', name: 'Apex' })
  return s
}

function year(s: GameState): GameState {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true } }
}

const firm = (s: GameState) => s.businesses[0]

/** Keeps pitching until a fund closes. */
function withFund(s: GameState): GameState {
  for (let i = 0; i < 8 && !peOf(firm(s)).funds.length; i++) {
    s = act(s, { type: 'pe_raise', businessId: firm(s).id })
    if (!peOf(firm(s)).funds.length) s = year(s)
  }
  expect(peOf(firm(s)).funds.length).toBe(1)
  return s
}

describe('private equity', () => {
  it('needs a fund before it can buy anything', () => {
    const s = financier()
    expect(peOf(firm(s)).pipeline).toEqual([])
    expect(activeFund(s, peOf(firm(s)))).toBeUndefined()
  })

  it('a fund buys a company with its own money plus debt', () => {
    let s = withFund(financier())
    const pe = peOf(firm(s))
    const t = pe.pipeline[0]
    const terms = dealTerms(t, 'mid')
    expect(terms.debt).toBeLessThanOrEqual(terms.price * 0.8)
    s = act(s, { type: 'pe_buy', businessId: firm(s).id, index: 0, leverage: 'mid' })
    const after = peOf(firm(s))
    expect(after.deals).toHaveLength(1)
    expect(after.funds[0].called).toBe(terms.equity)
    expect(after.deals[0].debt).toBe(terms.debt)
  })

  it('carry is paid only once the fund has paid its investors back', () => {
    let s = withFund(financier())
    const b = firm(s)
    const pe = peOf(b)
    const f = pe.funds[0]
    const deal = (name: string, ebitda: number, equity: number): PeDeal => ({ id: name, name, sector: 'Software', fundId: f.id, ebitda, price: equity * 2, debt: 0, equity, returned: 0, bought: 2000, multiple: 10, plan: 'hold' })
    pe.deals = [deal('Loser', 1_000_000, 40_000_000), deal('Winner', 9_000_000, 20_000_000)]
    f.called = 60_000_000
    s = act(s, { type: 'pe_sell', businessId: b.id, dealId: 'Loser' })
    expect(peOf(firm(s)).funds[0].carryPaid).toBe(0)
    s = act(s, { type: 'pe_sell', businessId: b.id, dealId: 'Winner' })
    const fund = peOf(firm(s)).funds[0]
    // $100M back on $60M in: 20% of the $40M profit.
    expect(fund.distributed).toBe(100_000_000)
    expect(fund.carryPaid).toBe(8_000_000)
    expect(peOf(firm(s)).pending).toBeGreaterThanOrEqual(8_000_000)
  })

  it('a company buried in debt can go bankrupt and wipe out the fund stake', () => {
    const s = withFund(financier())
    const b = firm(s)
    const pe = peOf(b)
    pe.deals = [{ id: 'd', name: 'Overloaded', sector: 'Retail', fundId: pe.funds[0].id, ebitda: 1_000_000, price: 20_000_000, debt: 30_000_000, equity: 5_000_000, returned: 0, bought: 2000, multiple: 8, plan: 'hold' }]
    let gone = false
    for (let seed = 1; seed < 20 && !gone; seed++) {
      const copy = structuredClone(s)
      peYear(copy, copy.businesses[0], new Rng(seed), 50)
      gone = !peOf(copy.businesses[0]).deals.length
      if (gone) expect(peOf(copy.businesses[0]).funds[0].gain).toBe(-5_000_000)
    }
    expect(gone).toBe(true)
  })

  it('a good firm can grow its funds into the billions', () => {
    let s = financier(1)
    const id = firm(s).id
    for (let y = 0; y < 30; y++) {
      s = act(s, { type: 'pe_raise', businessId: id })
      for (let k = 0; k < 3; k++) {
        const pe = peOf(firm(s))
        const f = activeFund(s, pe)
        const i = pe.pipeline.findIndex((t) => f && dealTerms(t, 'mid').equity <= f.size - f.called)
        if (i < 0) break
        s = act(s, { type: 'pe_buy', businessId: id, index: i, leverage: 'mid' })
      }
      for (const d of [...peOf(firm(s)).deals]) if (s.character.birthYear + s.character.age - d.bought >= 5) s = act(s, { type: 'pe_sell', businessId: id, dealId: d.id })
      s = year(s)
    }
    expect(aum(firm(s))).toBeGreaterThan(2_000_000_000)
    expect(firm(s).value).toBeGreaterThan(500_000_000)
    for (const d of peOf(firm(s)).deals) expect(dealValue(d)).toBeGreaterThanOrEqual(0)
  })

  it('LP stakes need a big net worth, lock money up, and pay back within ten years', () => {
    let s = year(financier(2, 20_000_000))
    const offers = lpOf(s).offers
    expect(offers.length).toBe(2)
    const amount = offers[0].minimum
    const cash = s.money
    s = act(s, { type: 'lp_commit', index: 0, amount })
    expect(s.money).toBe(cash - amount * CALL_SHARE)
    expect(lpOf(s).stakes).toHaveLength(1)
    s = year(s)
    expect(lpOf(s).stakes[0].called).toBe(amount * CALL_SHARE * 2)
    for (let i = 0; i < 11; i++) s = year(s)
    expect(lpOf(s).stakes).toHaveLength(0)
    expect(s.log.some((l) => /wound up\. The /.test(l.text))).toBe(true)

    let poor = year(financier(3, 1_500_000))
    poor.money = 1_500_000
    poor = act(poor, { type: 'lp_commit', index: 0, amount: lpOf(poor).offers[0].minimum })
    expect(lpOf(poor).stakes).toHaveLength(0)
  })
  it('carry waits for the 8% hurdle, then catches up to 20%', () => {
    const f: PeFund = { id: 'f', name: 'F', size: 100, vintage: 2000, called: 100_000_000, distributed: 0, gain: 0, carryPaid: 0 }
    // Five years in, investors are owed about 47% on top of their money.
    f.distributed = 140_000_000
    expect(carryDue(f, 2006)).toBe(0)
    f.distributed = 150_000_000
    expect(carryDue(f, 2006)).toBe(Math.round(50_000_000 - 100_000_000 * (1.08 ** 5 - 1)))
    f.distributed = 300_000_000
    expect(carryDue(f, 2006)).toBe(40_000_000)
  })

  it('an IPO sells part of the company now and the rest over the next few years', () => {
    let s = withFund(financier())
    const b = firm(s)
    const pe = peOf(b)
    pe.deals = [{ id: 'big', name: 'Bigco', sector: 'Software', fundId: pe.funds[0].id, ebitda: 150_000_000, price: 1_000_000_000, debt: 500_000_000, equity: 500_000_000, returned: 0, bought: 2000, multiple: 10, plan: 'hold' }]
    s = act(s, { type: 'pe_ipo', businessId: b.id, dealId: 'big' })
    let d = peOf(firm(s)).deals[0]
    expect(d.listed).toBe(true)
    expect(d.held).toBeCloseTo(0.7)
    expect(d.returned).toBeGreaterThan(0)
    for (let i = 0; i < 4 && peOf(firm(s)).deals.length; i++) s = year(s)
    expect(peOf(firm(s)).deals.find((x) => x.id === 'big')).toBeUndefined()
    expect(peOf(firm(s)).exits.some((e) => e.name === 'Bigco')).toBe(true)
    d = peOf(firm(s)).deals[0]
    expect(d?.id).not.toBe('big')
  })
})

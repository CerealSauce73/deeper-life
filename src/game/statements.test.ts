import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { balanceSheet, cashFlow, groupYear, incomeStatement, totals } from './accounting'
import type { FinancialYear, GameState } from './types'

const quiet = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
}

function owner(): GameState {
  let s = newGame({ seed: 33, firstName: 'Ana', gender: 'female' })
  s.character.age = 35
  s.money = 1e9
  s.education.degrees = ['high_school', 'bachelor', 'mba']
  s.education.major = 'computer_science'
  s = act(s, { type: 'start_business', bizType: 'tech_startup', structure: 'llc', name: 'Ana Labs' })
  s.businesses[0].scale = 300
  s.businesses[0].cash = 5e8
  return quiet(s)
}

const line = (ls: { label: string; value: number }[], label: string) => ls.find((l) => l.label === label)!.value
const last = (s: GameState, id: string): FinancialYear => {
  const b = s.businesses.find((x) => x.id === id)!
  return b.books[b.books.length - 1]
}

describe('financial statements', () => {
  it('cash flow ties out and the balance sheet balances, parent and subsidiary alike', () => {
    let s = owner()
    const p = s.businesses[0]
    s = act(s, { type: 'div_open', parentId: p.id, bizType: 'cloud', how: 'build', name: 'Ana Cloud' })
    const d = s.businesses.find((x) => x.parentId === p.id)!
    for (let i = 0; i < 3; i++) s = quiet(s)
    for (const id of [p.id, d.id]) {
      const y = last(s, id)
      const cf = cashFlow(y)
      expect(line(cf, 'Net change in cash')).toBeCloseTo(y.cash - y.startCash, -1)
      const bs = balanceSheet(y)
      expect(line(bs, 'Total assets')).toBeCloseTo(line(bs, 'Total liabilities and equity'), -1)
    }
    // Same rows every year, so years line up side by side.
    expect(balanceSheet(last(s, p.id)).length).toBe(balanceSheet(s.businesses[0].books[0]).length)
  })

  it("a parent's money shows on both sets of books, and the group view nets it out", () => {
    let s = owner()
    const p = s.businesses[0]
    s = act(s, { type: 'div_open', parentId: p.id, bizType: 'cloud', how: 'build', name: 'Ana Cloud' })
    const d = s.businesses.find((x) => x.parentId === p.id)!
    s = quiet(s)
    const py = last(s, p.id)
    const dy = last(s, d.id)
    expect(py.toSubs).toBeGreaterThan(0)
    expect(dy.fromParent).toBe(py.toSubs)
    expect(dy.sub).toBe(true)
    expect(line(balanceSheet(dy), 'Capital contributed by parent')).toBeGreaterThan(0)
    expect(line(cashFlow(py), 'Investments in subsidiaries')).toBe(-py.toSubs!)
    expect(line(cashFlow(dy), 'Capital contributions from parent')).toBe(dy.fromParent)
    expect(py.subs).toBeGreaterThan(0)
    expect(py.subsIncome).toBe(dy.netIncome)
    s = quiet(s)
    // The division's spare cash went up to the parent.
    expect(last(s, d.id).toParent).toBeGreaterThan(0)
    expect(last(s, p.id).fromSubs).toBe(last(s, d.id).toParent)
    const pp = s.businesses.find((x) => x.id === p.id)!
    const g = groupYear(pp, [s.businesses.find((x) => x.id === d.id)!], last(s, p.id).age)!
    expect(g.revenue).toBe(last(s, p.id).revenue + last(s, d.id).revenue)
    expect(g.subs).toBe(0)
    expect(line(cashFlow(g), 'Net change in cash')).toBeCloseTo(g.cash - g.startCash, -1)
    expect(totals(g).assets).toBeGreaterThan(0)
  })

  it('company jets are assets with running costs, and personal use is taxed as your income', () => {
    let s = owner()
    const id = s.businesses[0].id
    const before = s.businesses[0].cash
    s = act(s, { type: 'cfa_buy', businessId: id, kind: 'hondajet' })
    const b = s.businesses[0]
    expect(b.fleet).toHaveLength(1)
    expect(b.cash).toBeLessThan(before)
    s = act(s, { type: 'cfa_personal', businessId: id, id: b.fleet![0].id, share: 0.5 })
    s = quiet(s)
    const y = last(s, id)
    expect(y.fleet).toBeGreaterThan(0)
    expect(y.fleetCost).toBeGreaterThan(0)
    expect(line(incomeStatement(y), 'Corporate aircraft, vessels and vehicles')).toBe(-y.fleetCost!)
    expect(line(balanceSheet(y), 'Aircraft, vessels, vehicles and fine art, net')).toBe(y.fleet)
    expect(s.businesses[0].perkIncome).toBeGreaterThan(0)
    // Buy it back yourself at what it's worth.
    const money = s.money
    const jet = s.businesses[0].fleet![0]
    s = act(s, { type: 'cfa_sell', businessId: id, id: jet.id, toMe: true })
    expect(s.money).toBe(money - jet.value)
    expect(s.lifestyle.items.some((i) => i.kind === 'hondajet')).toBe(true)
    // And sell it to the company again.
    const item = s.lifestyle.items.find((i) => i.kind === 'hondajet')!
    s = act(s, { type: 'cfa_transfer', businessId: id, itemId: item.id })
    expect(s.businesses[0].fleet).toHaveLength(1)
    expect(s.lifestyle.items.some((i) => i.id === item.id)).toBe(false)
  })

  it('company jets are carried at cost less straight-line depreciation, with sub-accounts and a gain on sale', () => {
    let s = owner()
    const id = s.businesses[0].id
    s = act(s, { type: 'cfa_buy', businessId: id, kind: 'hondajet' })
    const cost = s.businesses[0].fleet![0].boughtFor
    s = quiet(s)
    const y = last(s, id)
    const dep = Math.round((cost * 0.8) / 15)
    expect(y.fleet).toBe(cost - dep)
    expect(y.fleetAccDep).toBe(dep)
    expect(y.detail!.depreciation.some((d) => d.label.includes('straight-line') && d.value === dep)).toBe(true)
    const bs = balanceSheet(y)
    expect(bs.find((l) => l.key === 'fleet')!.detail![0].value).toBe(cost - dep)
    expect(bs.find((l) => l.key === 'receivables')!.label).toBe('Accounts receivable')
    const jet = s.businesses[0].fleet![0]
    jet.value = cost
    s = act(s, { type: 'cfa_sell', businessId: id, id: jet.id, toMe: false })
    expect(s.businesses[0].period.fleetGain).toBe(Math.round(cost * 0.95) - (cost - dep))
  })
})

describe('statement rows and vendor accounts', () => {
  it('every year has the same balance sheet rows, with or without company aircraft', () => {
    const base = { age: 30, revenue: 0, cogs: 0, wages: 0, rent: 0, marketing: 0, royalties: 0, execPay: 0, ownerPay: 0, consulting: 0, depreciation: 0, other: 0, netIncome: 0, cash: 0, equipment: 0, paidIn: 0, startCash: 0, contributions: 0, distributions: 0, capex: 0 } as unknown as FinancialYear
    expect(balanceSheet(base).length).toBe(balanceSheet({ ...base, fleetGross: 5e7, fleetAccDep: 1e6, fleet: 4.9e7 }).length)
  })

  it('files insurance and software under their own accounts', () => {
    let s = newGame({ seed: 8, firstName: 'Ana', gender: 'female' })
    s.character.age = 30
    s.money = 1e9
    s = act(s, { type: 'start_business', bizType: 'tech_startup', structure: 'llc', name: 'Ana Soft' })
    s.businesses[0].scale = 50
    s.businesses[0].cash = 1e8
    s = ageUp({ ...s, pending: [] })
    const y = s.businesses[0].books[s.businesses[0].books.length - 1]
    expect(y.software ?? 0).toBeGreaterThan(0)
    expect(y.insurance ?? 0).toBeGreaterThan(0)
    expect((y.detail?.software ?? []).length).toBeGreaterThan(0)
    expect((y.detail?.wages ?? []).some((r) => /software/i.test(r.label))).toBe(false)
  })
})

describe('plant, equipment and depreciation', () => {
  it('a business gets the plant its industry carries, depreciated over its useful life, and net income stays near cash profit', () => {
    let s = newGame({ seed: 8, firstName: 'Ana', gender: 'female' })
    s.character.age = 30
    s.money = 1e9
    s = act(s, { type: 'start_business', bizType: 'restaurant', structure: 'llc', name: 'Ana Eats' })
    s.businesses[0].locations = 40
    for (let i = 0; i < 3; i++) s = ageUp({ ...s, pending: [] })
    const b = s.businesses[0]
    const y = b.books[b.books.length - 1]
    expect(y.equipment).toBeGreaterThan(y.revenue * 0.2)
    expect(y.equipment).toBeLessThan(y.revenue * 0.8)
    // Ten-year life: about a tenth of the plant a year, never more than the plant itself.
    expect(y.depreciation).toBeLessThan(y.equipment * 0.2)
    expect(Math.abs(y.netIncome - b.lastYear.profit)).toBeLessThan(Math.max(1e5, y.depreciation))
  })
})

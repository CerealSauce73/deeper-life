import { COMPANIES, companyByTicker } from './companies'
import { describe, expect, it } from 'vitest'
import { balanceSheet, cashFlow, incomeStatement } from './accounting'
import { BUSINESSES, TAKEOVER_STAKE, fundAssets, requirementProblem, stakeIn, valuation } from './business'
import { exposeBooks, inPrison } from './crime'
import { act, ageUp, newGame } from './engine'
import { migrate } from './migrate'
import { netWorth } from './money'
import { refreshMarket } from './realestate'
import { Rng } from './rng'
import { accountEquity, bondValue, marginCall, securitiesTick } from './securities'
import { stockOf, stockTick } from './stocks'
import type { BusinessType, GameState } from './types'

function adult(tweak: (s: GameState) => void = () => {}, seed = 31): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'male' })
  s.character.age = 30
  s.log = []
  s.stats = { health: 80, happiness: 80, smarts: 80, looks: 80 }
  s.education.degrees = ['high_school', 'bachelor', 'law', 'medicine', 'mba']
  s.education.major = 'engineering'
  refreshMarket(s, new Rng(seed))
  tweak(s)
  return s
}

function quietYear(s: GameState): GameState {
  const next = ageUp({ ...s, pending: [] })
  return { ...next, pending: [], dead: false, character: { ...next.character, alive: true } }
}

const start = (s: GameState, type: BusinessType) => act(s, { type: 'start_business', bizType: type, structure: 'llc', name: 'Testco' })
const sum = (lines: { label: string; value: number }[], label: string) => lines.find((l) => l.label === label)!.value

describe('financial statements', () => {
  it('balance, reconcile cash and tie net income across all three statements', () => {
    let s = start(
      adult((x) => (x.money = 5_000_000)),
      'restaurant',
    )
    const id = s.businesses[0].id
    s = act(s, { type: 'biz_invest', businessId: id, amount: 100_000 })
    for (let i = 0; i < 4; i++) {
      s = quietYear(s)
      if (!s.businesses.length) break
      s = act(s, { type: 'biz_profits', businessId: id })
    }
    const b = s.businesses[0]
    expect(b.books.length).toBeGreaterThanOrEqual(3)
    for (const y of b.books) {
      const is = incomeStatement(y)
      const bs = balanceSheet(y)
      const cf = cashFlow(y)
      expect(sum(is, 'Net income')).toBe(y.netIncome)
      expect(sum(bs, 'Total assets')).toBe(sum(bs, 'Total liabilities and equity'))
      expect(sum(cf, 'Net change in cash')).toBe(y.cash - y.startCash)
      // Each year opens with last year's closing cash.
      const prev = b.books[b.books.indexOf(y) - 1]
      if (prev) expect(y.startCash).toBe(prev.cash)
    }
    // The founding year shows the money put in and the fit-out.
    expect(b.books.some((y) => y.contributions > 0)).toBe(true)
  })

  it('cooked books report revenue that never existed and raise the valuation', () => {
    let s = start(
      adult((x) => (x.money = 2_000_000)),
      'coffee_shop',
    )
    const id = s.businesses[0].id
    s = quietYear(s)
    const honest = valuation(s.businesses[0])
    s = act(s, { type: 'biz_settings', businessId: id, settings: { cooking: 0.25 } })
    expect(valuation({ ...s.businesses[0], listing: undefined })).toBeGreaterThan(honest)
    s = quietYear(s)
    const b = s.businesses.find((x) => x.id === id)
    if (b && b.fakeProfit > 0) expect(b.books[b.books.length - 1].reported!.revenue).toBeGreaterThan(b.books[b.books.length - 1].revenue)
  })

  it('skimming shows up as consulting fees', () => {
    let s = start(
      adult((x) => (x.money = 2_000_000)),
      'law_firm',
    )
    const id = s.businesses[0].id
    const before = s.money
    s = act(s, { type: 'biz_skim', businessId: id })
    expect(s.money).toBeGreaterThan(before)
    s = quietYear(s)
    const b = s.businesses.find((x) => x.id === id)!
    expect(b.books[b.books.length - 1].consulting).toBeGreaterThan(0)
  })
})

describe('fraud and prison', () => {
  it('exposed fraud at a public company fines you, costs you the CEO job and can send you to prison', () => {
    let jailed = 0
    for (let seed = 1; seed <= 20; seed++) {
      const s = start(
        adult((x) => (x.money = 10_000_000), seed),
        'factory',
      )
      const b = s.businesses[0]
      b.listing = { ticker: 'TST', shares: 10_000_000, price: 10, ipoPrice: 10, ipoAge: 30 }
      b.board = { seats: 7, confidence: 60 }
      b.ownership = 0.4
      b.fakeProfit = 5_000_000
      exposeBooks(s, b, new Rng(seed))
      expect(b.ceo).toBe(false)
      expect(b.fakeProfit).toBe(0)
      expect(s.money).toBeLessThan(10_000_000)
      if (inPrison(s)) jailed++
    }
    expect(jailed).toBeGreaterThan(4)
    expect(jailed).toBeLessThan(20)
  })

  it('prison blocks actions until release', () => {
    let s = adult((x) => {
      x.money = 100_000
      x.flags.prison_until = 32
    })
    expect(act(s, { type: 'buy_stock', ticker: 'IDX', dollars: 1_000 })).toBe(s)
    s = quietYear(quietYear(s))
    expect(inPrison(s)).toBe(false)
    expect(act(s, { type: 'buy_stock', ticker: 'IDX', dollars: 1_000 })).not.toBe(s)
  })
})

describe('new business types', () => {
  it('professional firms need the right degree', () => {
    const s = adult()
    s.education.degrees = ['high_school', 'bachelor']
    s.education.major = 'arts'
    expect(requirementProblem(s, 'law_firm')).toMatch(/law degree/)
    expect(requirementProblem(s, 'medical_clinic')).toMatch(/medical/)
    expect(requirementProblem(s, 'accounting_firm')).toMatch(/business/)
    expect(requirementProblem(s, 'coffee_shop')).toBeNull()
  })

  it('every type can be founded and survives a year of trading', () => {
    for (const type of Object.keys(BUSINESSES) as BusinessType[]) {
      if (BUSINESSES[type].buyOnly) continue
      let s = start(
        adult((x) => (x.money = 1_000_000_000)),
        type,
      )
      expect(s.businesses[0]?.type, type).toBe(type)
      s = quietYear(s)
      expect(Number.isFinite(s.businesses[0]?.cash ?? 0), type).toBe(true)
    }
  })

  it('a hedge fund earns fees on the money it manages', () => {
    let s = start(
      adult((x) => (x.money = 5_000_000)),
      'hedge_fund',
    )
    s = quietYear(s)
    const b = s.businesses[0]
    expect(b.lastYear.revenue).toBeGreaterThan(0)
    expect(fundAssets(b)).toBeGreaterThan(0)
  })
})

describe('securities', () => {
  it('bonds pay interest and return their face value at maturity', () => {
    let s = adult((x) => (x.money = 100_000))
    s = act(s, { type: 'buy_bond', kind: 'treasury_2', dollars: 50_000 })
    expect(s.stocks.bonds).toHaveLength(1)
    const b = s.stocks.bonds[0]
    expect(bondValue(s, b)).toBe(50_000)
    const income = securitiesTick(s, new Rng(1)) + securitiesTick(s, new Rng(2))
    expect(income).toBe(Math.round(50_000 * b.coupon) * 2 + 50_000)
    expect(s.stocks.bonds).toHaveLength(0)
  })

  it('a short makes money when the price falls and loses when it rises', () => {
    let s = adult((x) => (x.money = 100_000))
    s = act(s, { type: 'short_stock', ticker: 'NOVA', dollars: 18_000 })
    const shares = s.stocks.shorts.NOVA.shares
    expect(shares).toBe(100)
    stockOf(s, 'NOVA')!.price = 90
    const before = s.money
    s = act(s, { type: 'cover_short', ticker: 'NOVA' })
    expect(s.money - before).toBe(-9_000) // sold at 180, bought back at 90
    expect(s.stocks.shorts.NOVA).toBeUndefined()
  })

  it('a margin call sells everything when the account runs too thin', () => {
    let s = adult((x) => (x.money = 100_000))
    s = act(s, { type: 'buy_stock', ticker: 'PIXL', dollars: 100_000 })
    s = act(s, { type: 'margin_borrow', amount: 45_000 })
    s = act(s, { type: 'buy_stock', ticker: 'PIXL', dollars: Math.floor(s.money) })
    stockOf(s, 'PIXL')!.price *= 0.3
    expect(accountEquity(s)).toBeLessThan(0.25 * 100_000)
    marginCall(s)
    expect(s.stocks.holdings).toEqual({})
    expect(s.stocks.marginDebt).toBe(0)
    expect(s.flags.margin_called).toBe(true)
  })

  it('options pay the difference past the strike, or nothing', () => {
    let s = adult((x) => (x.money = 100_000))
    s = act(s, { type: 'buy_option', ticker: 'HELX', kind: 'call', moneyness: 'atm', dollars: 10_000 })
    s = act(s, { type: 'buy_option', ticker: 'CARE', kind: 'put', moneyness: 'atm', dollars: 10_000 })
    const [call, put] = s.stocks.options
    s.character.age = call.expiresAt
    stockOf(s, 'HELX')!.price = call.strike + 10
    stockOf(s, 'CARE')!.price = put.strike + 10
    expect(securitiesTick(s, new Rng(1))).toBe(call.shares * 10)
    expect(s.stocks.options).toHaveLength(0)
  })

  it('a controlling stake lets you take over a company and run it', () => {
    let s = adult((x) => (x.money = 2_000_000_000))
    s = act(s, { type: 'buy_stock', ticker: 'CARE', dollars: 1_000_000_000 })
    expect(stakeIn(s, 'CARE')).toBeGreaterThanOrEqual(TAKEOVER_STAKE)
    const worth = netWorth(s)
    s = act(s, { type: 'take_over', ticker: 'CARE' })
    const b = s.businesses[0]
    expect(b.listing?.ticker).toBe('CARE')
    expect(b.ownership).toBeGreaterThanOrEqual(TAKEOVER_STAKE)
    expect(s.stocks.holdings.CARE).toBeUndefined()
    // Fundamentals were sized to the market price, so wealth barely moves.
    expect(Math.abs(netWorth(s) - worth) / worth).toBeLessThan(0.1)
    s = quietYear(s)
    expect(s.businesses[0].listing!.price).toBeGreaterThan(0)
  })

  it('the market stays sane over a lifetime: IPOs, splits, failures, crypto', () => {
    const s = adult()
    const rng = new Rng(9)
    const idx0 = stockOf(s, 'IDX')!.price
    for (let i = 0; i < 60; i++) {
      s.character.age++
      stockTick(s, rng)
    }
    // Made-up companies come and go; the real makers stay listed.
    expect(s.stocks.stocks.filter((x) => !companyByTicker(x.ticker)).length).toBeLessThanOrEqual(26)
    expect(s.stocks.stocks.filter((x) => companyByTicker(x.ticker)).length).toBe(Object.values(COMPANIES).filter((c) => c.ticker).length)
    expect(s.stocks.stocks.some((x) => x.listedAt !== undefined)).toBe(true)
    expect(stockOf(s, 'IDX')!.price).toBeGreaterThan(idx0)
    for (const st of s.stocks.stocks) expect(Number.isFinite(st.price) && st.price > 0).toBe(true)
    expect(s.stocks.rate).toBeGreaterThan(0)
  })
})

describe('saves', () => {
  it('upgrades version 4 saves with businesses and stocks', () => {
    let s = start(
      adult((x) => (x.money = 1_000_000)),
      'salon',
    )
    const v4 = JSON.parse(JSON.stringify(s)) as Record<string, unknown> & { businesses: Record<string, unknown>[]; stocks: Record<string, unknown> & { stocks: Record<string, unknown>[] } }
    v4.version = 4
    for (const k of ['equipment', 'paidIn', 'period', 'books', 'cooking', 'fakeProfit', 'skimmed']) delete v4.businesses[0][k]
    for (const k of ['rate', 'bonds', 'shorts', 'options', 'marginDebt']) delete v4.stocks[k]
    v4.stocks.stocks = v4.stocks.stocks.filter((x) => x.ticker !== 'MOON').map((x) => ({ ...x, shares: undefined }))
    s = migrate(v4)!
    expect(s.version).toBe(10)
    expect(s.businesses[0].books).toEqual([])
    expect(s.stocks.bonds).toEqual([])
    expect(stockOf(s, 'MOON')).toBeDefined()
    expect(stockOf(s, 'NOVA')!.shares).toBe(50_000_000)
    s = quietYear(s)
    expect(s.businesses[0].books).toHaveLength(1)
  })
})

import { describe, expect, it } from 'vitest'
import { act, ageUp, continueAs, newGame } from './engine'
import { EVENTS_BY_ID } from './events'
import { MIN_SCORE, bankLimit, bankLoan, creditOf, creditPremium, newCredit } from './credit'
import { netWorth } from './money'
import { Rng } from './rng'
import { RICH_LIST_SIZE, richList, rivalsOf, rivalsTick } from './rivals'
import { refreshMarket } from './realestate'
import type { GameState } from './types'
import { createPerson } from './util'

function rich(tweak: (s: GameState) => void = () => {}, seed = 5): GameState {
  const s = newGame({ seed, firstName: 'Ada', gender: 'female' })
  s.character.age = 50
  s.log = []
  s.money = 50_000_000
  s.stats = { health: 90, happiness: 70, smarts: 70, looks: 60 }
  tweak(s)
  return s
}
const quiet = (s: GameState) => {
  const next = ageUp({ ...s, pending: [] })
  return { ...next, pending: [], dead: false, character: { ...next.character, alive: true } }
}

describe('credit score', () => {
  it('falls when you miss payments and rises when you pay', () => {
    let s = rich((x) => (x.money = -100_000))
    s.credit = newCredit()
    s = quiet(s)
    expect(creditOf(s).missed).toBe(1)
    expect(creditOf(s).score).toBeLessThan(680)
    let good = rich((x) => (x.credit = { score: 600, missed: 0, lastMissed: null, foreclosedAt: null }))
    for (let i = 0; i < 4; i++) good = quiet(good)
    expect(creditOf(good).score).toBeGreaterThan(700)
  })

  it('moves loan rates and blocks loans when it is poor', () => {
    const s = rich((x) => (x.credit = { score: 820, missed: 0, lastMissed: null, foreclosedAt: null }))
    expect(creditPremium(s)).toBeLessThan(0)
    const poor = rich((x) => {
      x.credit = { score: MIN_SCORE - 10, missed: 3, lastMissed: 49, foreclosedAt: null }
      x.money = 1_000_000
      refreshMarket(x, new Rng(2))
    })
    expect(creditPremium(poor)).toBeGreaterThan(0.05)
    const l = poor.market.listings.find((x) => x.type === 'sale')!
    expect(act(poor, { type: 'buy_property', listingId: l.id, financing: 'loan' })).toBe(poor)
  })
})

describe('private bank', () => {
  function investor() {
    let s = rich((x) => (x.credit = { score: 760, missed: 0, lastMissed: null, foreclosedAt: null }))
    s = act(s, { type: 'buy_stock', ticker: s.stocks.stocks[0].ticker, dollars: 10_000_000 })
    s = act(s, { type: 'buy_stock', ticker: s.stocks.stocks[1].ticker, dollars: 10_000_000 })
    return s
  }

  it('lends against stocks with no payments, and interest builds up', () => {
    let s = investor()
    expect(bankLimit(s)).toBeGreaterThan(9_000_000)
    const cash = s.money
    s = act(s, { type: 'pb_borrow', amount: 1_000_000 })
    expect(s.money).toBe(cash + 1_000_000)
    expect(bankLoan(s)!.payment).toBe(0)
    expect(s.lastYear.taxes ?? 0).toBe(0)
    expect(act(s, { type: 'pb_borrow', amount: 100_000_000 })).toBe(s)
    const next = quiet(s)
    expect(bankLoan(next)!.balance).toBeGreaterThan(1_000_000)
  })

  it('sells stocks when the loan grows past its limit', () => {
    let s = investor()
    s = act(s, { type: 'pb_borrow', amount: 9_000_000 })
    for (const st of s.stocks.stocks) st.price = st.price * 0.3
    const shares = Object.values(s.stocks.holdings).reduce((a, b) => a + b, 0)
    s = quiet(s)
    expect(Object.values(s.stocks.holdings).reduce((a, b) => a + b, 0)).toBeLessThan(shares)
    expect(s.log.some((e) => e.text.includes('called in its loan'))).toBe(true)
  })

  it('needs $10M and good credit', () => {
    const s = rich((x) => (x.money = 1_000_000))
    expect(act(s, { type: 'pb_borrow', amount: 1_000_000 })).toBe(s)
  })

  it('heirs get a fresh cost basis on inherited stock', () => {
    let s = investor()
    s.stocks.costBasis[s.stocks.stocks[0].ticker] = 1
    createPerson(s, new Rng(1), 'child', { age: 25, lastName: s.character.lastName })
    const kid = s.family.find((r) => r.relation === 'child')!
    s = act(s, { type: 'write_will', will: { mainHeir: kid.id, split: 'main', charity: 0 } })
    const next = continueAs({ ...s, dead: true, causeOfDeath: 'old age' }, kid.id)
    const t = s.stocks.stocks[0].ticker
    expect(next.stocks.costBasis[t]).toBeCloseTo(next.stocks.holdings[t] * s.stocks.stocks[0].price, -2)
  })
})

describe('rival billionaires', () => {
  it('appear at 18, grow with the market and pass on to heirs', () => {
    const s = rich()
    rivalsTick(s)
    expect(rivalsOf(s).length).toBe(RICH_LIST_SIZE)
    const before = rivalsOf(s).map((r) => r.name).join()
    for (let i = 0; i < 40; i++) {
      s.character.age += 1
      rivalsTick(s)
    }
    expect(rivalsOf(s).map((r) => r.name).join()).not.toBe(before)
    expect(rivalsOf(s).some((r) => r.generation > 1)).toBe(true)
    const list = richList(s, netWorth(s))
    expect(list.some((x) => x.you)).toBe(true)
    expect(list[0].worth).toBeGreaterThanOrEqual(list[list.length - 1].worth)
  })

  it('taunting builds a feud and making nice calms it', () => {
    let s = rich()
    rivalsTick(s)
    const id = rivalsOf(s)[0].id
    s = act(s, { type: 'rival_taunt', rivalId: id })
    expect(rivalsOf(s)[0].feud).toBe(15)
    expect(act(s, { type: 'rival_peace', rivalId: id })).toBe(s)
    s = { ...s, actionsThisYear: [] }
    s = act(s, { type: 'rival_peace', rivalId: id })
    expect(rivalsOf(s)[0].feud).toBe(0)
  })

  it('every rival event can run', () => {
    let s = rich((x) => (x.money = 2_000_000_000))
    rivalsTick(s)
    s.rivals![0].feud = 60
    s = quiet(s)
    s.lifestyle.auction = [{ id: 'a1', title: 'Blue Hour', artist: 'M. Lune', price: 5_000_000 }]
    s.estates = { islands: [], golf: [], listings: [{ id: 'i1', name: 'Coral Cay', region: 'bahamas', size: 'small', acres: 40, price: 20_000_000 }] }
    s = act(s, { type: 'start_business', bizType: 'tech_startup', structure: 'llc', name: 'Ada Labs' })
    s.businesses[0].listing = { ticker: 'ADA', shares: 1e7, price: 30, ipoPrice: 20, ipoAge: 45 }
    s.businesses[0].ownership = 0.3
    s.businesses[0].value = 300_000_000
    s.businesses[0].execs.cfo = { name: 'Mo Lee', skill: 70, salary: 300_000 }
    s.flags.rival_deal = 10_000_000
    for (const id of ['rival_island_war', 'rival_art_war', 'rival_takeover', 'rival_feud', 'rival_poach', 'rival_deal_result']) {
      const e = EVENTS_BY_ID[id]
      if (e.when) expect(e.when(s), id).toBe(true)
      e.text(s)
      for (const c of e.choices ?? []) {
        const o = c.resolve(s, new Rng(3))
        o.apply?.(structuredClone(s))
      }
      if (e.resolve) e.resolve(s, new Rng(3)).apply?.(structuredClone(s))
    }
  })
})

import { TYPICAL_CITY } from './places'
import { describe, expect, it } from 'vitest'
import { BUSINESSES, IPO_MIN_VALUE, investorRep, ipoProblem, valuation } from './business'
import { act, ageUp, choose, newGame } from './engine'
import { EVENTS_BY_ID } from './events'
import { migrate } from './migrate'
import { netWorth } from './money'
import { appraise, generateLand, investorTerms, myProjectCost, projectCost, refreshMarket } from './realestate'
import { Rng } from './rng'
import { portfolioValue } from './stocks'
import type { Business, BusinessType, GameState } from './types'

function adult(tweak: (s: GameState) => void = () => {}, seed = 31): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = 30
  s.log = []
  s.stats = { health: 80, happiness: 80, smarts: 80, looks: 80 }
  refreshMarket(s, new Rng(seed))
  tweak(s)
  return s
}

/** Ages up with no events or deaths getting in the way. */
function quietYear(s: GameState): GameState {
  const next = ageUp({ ...s, pending: [] })
  return { ...next, pending: [], dead: false, character: { ...next.character, alive: true } }
}

function start(s: GameState, type: BusinessType, structure: 'sole' | 'llc' = 'llc') {
  return act(s, { type: 'start_business', bizType: type, structure, name: 'Testco' })
}

const only = (s: GameState): Business => s.businesses[0]

describe('starting a business', () => {
  it('founds an LLC and charges the startup cost plus the fee', () => {
    let s = adult((x) => (x.money = 500_000))
    s = start(s, 'salon')
    expect(only(s)).toMatchObject({ name: 'Testco', type: 'salon', structure: 'llc', ownership: 1, ceo: true, locations: 1 })
    expect(s.money).toBe(500_000 - BUSINESSES.salon.startup - 1_500)
  })

  it('needs the money and an adult founder', () => {
    expect(start(adult((x) => (x.money = 1_000)), 'restaurant').businesses).toHaveLength(0)
    const kid = adult((x) => {
      x.money = 1_000_000
      x.character.age = 16
    })
    expect(start(kid, 'salon').businesses).toHaveLength(0)
  })

  it('a partnership splits the cost and the ownership with a close friend', () => {
    let s = adult((x) => (x.money = 200_000))
    s.family.push({ id: 'pal', firstName: 'Sam', lastName: 'Lee', gender: 'female', age: 30, alive: true, relation: 'friend', closeness: 100, since: 20 })
    for (let i = 0; i < 20 && !s.businesses.length; i++) {
      s = act({ ...s, rngState: s.rngState + i }, { type: 'start_business', bizType: 'food_truck', structure: 'partnership', name: 'Tacos', partnerId: 'pal' })
    }
    const b = only(s)
    expect(b.ownership).toBe(0.5)
    expect(b.shareholders[0]).toMatchObject({ kind: 'partner', personId: 'pal', share: 0.5 })
  })
})

describe('running a business', () => {
  it('earns money over the years and pays out profits by ownership', () => {
    let s = start(adult((x) => (x.money = 500_000)), 'salon')
    for (let i = 0; i < 5; i++) s = quietYear(s)
    const b = only(s)
    expect(b.lastYear.revenue).toBeGreaterThan(100_000)
    expect(b.history.length).toBe(5)
    const before = s.money
    s = act(s, { type: 'biz_profits', businessId: b.id })
    if (b.cash - 50_000 > 1000) expect(s.money).toBeGreaterThan(before)
  })

  it('premium prices and heavy marketing change the numbers', () => {
    let s = start(adult((x) => (x.money = 500_000)), 'restaurant')
    const id = only(s).id
    s = act(s, { type: 'biz_settings', businessId: id, settings: { price: 'premium', marketing: 'heavy', staffing: 'generous' } })
    expect(only(s)).toMatchObject({ price: 'premium', marketing: 'heavy', staffing: 'generous' })
  })

  it('expanding opens another location using business cash', () => {
    let s = start(adult((x) => (x.money = 1_000_000)), 'food_truck')
    const id = only(s).id
    s = act(s, { type: 'biz_invest', businessId: id, amount: 100_000 })
    s = act(s, { type: 'biz_expand', businessId: id })
    expect(only(s).locations).toBe(2)
    expect(act(s, { type: 'biz_expand', businessId: id })).toBe(s) // once a year
  })

  it('a sole proprietor eats the debts of a failed business; an LLC does not', () => {
    const fail = (structure: 'sole' | 'llc') => {
      let s = start(adult((x) => (x.money = 2_000_000)), 'restaurant', structure)
      s.businesses[0].cash = -BUSINESSES.restaurant.startup * 3 // deep in the red already
      const before = s.money
      s = quietYear(s)
      return { s, lost: before - s.money }
    }
    const sole = fail('sole')
    const llc = fail('llc')
    expect(sole.s.businesses).toHaveLength(0)
    expect(llc.s.businesses).toHaveLength(0)
    expect(sole.lost).toBeGreaterThan(llc.lost + 100_000)
  })

  it('pitching investors trades a 20% stake for cash and forms a board once outsiders own enough', () => {
    let s = start(adult((x) => (x.money = 500_000)), 'tech_startup')
    const id = only(s).id
    for (let i = 0; i < 30 && only(s).ownership === 1; i++) s = act({ ...s, rngState: s.rngState + i, actionsThisYear: [] }, { type: 'biz_pitch', businessId: id })
    expect(only(s).ownership).toBeCloseTo(0.8)
    expect(only(s).shareholders[0].kind).toBe('investor')
    s = { ...s, actionsThisYear: [] }
    for (let i = 0; i < 30 && only(s).ownership > 0.7; i++) s = act({ ...s, rngState: s.rngState + i, actionsThisYear: [] }, { type: 'biz_pitch', businessId: id })
    s = act(s, { type: 'biz_invest', businessId: id, amount: 300_000 })
    s = quietYear(s)
    expect(only(s)?.board).toBeTruthy()
  })

  it('names an heir', () => {
    let s = start(adult((x) => (x.money = 500_000)), 'gym')
    s.family.push({ id: 'kid', firstName: 'Ava', lastName: 'Test', gender: 'female', age: 5, alive: true, relation: 'child', closeness: 90, since: 25 })
    s = act(s, { type: 'biz_heir', businessId: only(s).id, personId: 'kid' })
    expect(only(s).heirId).toBe('kid')
  })
})

describe('executives, IPO and the board', () => {
  function bigCompany(): GameState {
    let s = start(adult((x) => (x.money = 2_000_000)), 'retail_store')
    const b = only(s)
    Object.assign(b, { locations: 30, reputation: 90, founded: 20, cash: 3_000_000, lastYear: { revenue: 25_000_000, costs: 20_000_000, profit: 5_000_000 } })
    b.value = valuation(b)
    s = { ...s }
    return s
  }

  it('hires a CFO who costs a salary', () => {
    let s = bigCompany()
    s = act(s, { type: 'biz_hire', businessId: only(s).id, role: 'cfo' })
    expect(only(s).execs.cfo?.salary).toBeGreaterThan(100_000)
    expect(act(s, { type: 'biz_hire', businessId: only(s).id, role: 'cfo' })).toBe(s)
  })

  it('hiring a CEO moves you to chairman; firing them brings you back', () => {
    let s = bigCompany()
    const id = only(s).id
    s = act(s, { type: 'biz_hire', businessId: id, role: 'ceo' })
    expect(only(s).ceo).toBe(false)
    expect(act(s, { type: 'biz_settings', businessId: id, settings: { price: 'budget' } })).toBe(s) // the CEO runs it now
    s = act(s, { type: 'biz_fire', businessId: id, role: 'ceo' })
    expect(only(s).ceo).toBe(true)
  })

  it('goes public, lists on the stock market, and lets you sell shares', () => {
    let s = bigCompany()
    const id = only(s).id
    expect(ipoProblem(s, only(s))).toBeNull()
    s = act(s, { type: 'biz_ipo', businessId: id })
    const b = only(s)
    expect(b.listing?.shares).toBe(10_000_000)
    expect(b.ownership).toBeCloseTo(0.8)
    expect(b.board?.seats).toBe(7)
    expect(s.stocks.stocks.some((x) => x.businessId === id)).toBe(true)

    const cash = s.money
    s = act(s, { type: 'biz_trade', businessId: id, slice: -0.1 })
    expect(only(s).ownership).toBeCloseTo(0.7)
    expect(s.money).toBeGreaterThan(cash)
  })

  it('small companies cannot IPO', () => {
    const s = start(adult((x) => (x.money = 500_000)), 'salon')
    expect(ipoProblem(s, only(s))).toMatch(/years|worth/)
    expect(IPO_MIN_VALUE).toBeGreaterThan(1_000_000)
  })

  it('a board that loses faith removes a CEO without a majority', () => {
    let s = bigCompany()
    const id = only(s).id
    s = act(s, { type: 'biz_ipo', businessId: id })
    s.businesses[0].ownership = 0.3
    let ousted = false
    for (let i = 0; i < 10 && !ousted; i++) {
      s.businesses[0].board!.confidence = 0
      s.businesses[0].lastYear.profit = -1
      s = quietYear(s)
      ousted = !s.businesses[0]?.ceo
    }
    expect(ousted).toBe(true)
    expect(s.businesses[0].execs.ceo).toBeTruthy()
  })
})

describe('stock market', () => {
  it('buys and sells shares and counts them in net worth', () => {
    let s = adult((x) => (x.money = 100_000))
    s = act(s, { type: 'buy_stock', ticker: 'IDX', dollars: 10_000 })
    expect(s.stocks.holdings.IDX).toBe(100)
    expect(portfolioValue(s)).toBe(10_000)
    expect(netWorth(s)).toBe(100_000)
    s = act(s, { type: 'sell_stock', ticker: 'IDX', dollars: 'all' })
    expect(s.stocks.holdings.IDX).toBeUndefined()
    expect(s.money).toBe(100_000)
  })

  it('prices move each year and stay positive over a long time', () => {
    let s = adult((x) => (x.money = 100_000))
    s = act(s, { type: 'buy_stock', ticker: 'IDX', dollars: 50_000 })
    for (let i = 0; i < 40; i++) s = quietYear(s)
    for (const st of s.stocks.stocks) expect(st.price).toBeGreaterThan(0)
    expect(s.stocks.stocks[0].history.length).toBe(10)
  })
})

describe('development financing', () => {
  function land(cash: number) {
    let s = adult((x) => {
      x.money = cash
      x.job = { careerId: 'teacher', level: 1, salary: 60_000, performance: 60, yearsAtLevel: 1, yearsInCareer: 5 }
    })
    const lot = { ...generateLand(s, new Rng(3), 'suburbs'), zoning: 'residential' as const, acres: 2 }
    lot.value = appraise(lot, 100)
    s.market.listings.push({ id: 'lot', type: 'land', property: lot, price: lot.value })
    s = act(s, { type: 'buy_property', listingId: 'lot', financing: 'cash' })
    return s
  }

  it('an investor funds most of the build for a share of the property', () => {
    let s = land(2_100_000)
    const p = s.properties[0]
    const cost = myProjectCost(s, p, 'apartment_complex')
    s = act(s, { type: 'develop', propertyId: p.id, project: 'apartment_complex', financing: 'investor' })
    const q = s.properties[0]
    expect(q.partner).toMatchObject({ kind: 'investor', share: investorTerms(s).share })
    expect(q.partner!.invested).toBe(Math.round(cost * 0.75))
    expect(s.loans).toHaveLength(0)
  })

  it('a joint venture pays for everything and takes half', () => {
    let s = land(1_000_000)
    const p = s.properties[0]
    const cash = s.money
    s = act(s, { type: 'develop', propertyId: p.id, project: 'townhomes', financing: 'joint_venture' })
    expect(s.properties.find((x) => x.build)!.partner).toMatchObject({ kind: 'joint_venture', share: 0.5 })
    expect(s.money).toBe(cash)
  })

  it('pre-leasing lets the bank lend 90%', () => {
    let s = land(2_000_000)
    const id = s.properties[0].id
    for (let i = 0; i < 20 && !s.properties[0].preLeased; i++) s = act({ ...s, rngState: s.rngState + i, actionsThisYear: [] }, { type: 'pre_lease', propertyId: id, project: 'strip_mall' })
    expect(s.properties[0].preLeased).toBe(true)
  })

  it('your own construction company makes building cheaper', () => {
    let s = land(3_000_000)
    const p = s.properties[0]
    expect(myProjectCost(s, p, 'duplex')).toBe(projectCost(p, 'duplex', s.market.index))
    s = start(s, 'construction')
    expect(myProjectCost(s, p, 'duplex')).toBeLessThan(projectCost(p, 'duplex', s.market.index))
  })

  it('investor reputation starts in the middle', () => {
    expect(investorRep(adult())).toBe(50)
  })
})

describe('loan sharks', () => {
  it('lends fast and sends people when you fall behind', () => {
    let s = adult((x) => (x.money = 0))
    s = act(s, { type: 'loan_shark', amount: 50_000 })
    expect(s.money).toBe(50_000)
    expect(s.loans[0].kind).toBe('shark')
    s.money = -20_000
    s = ageUp(s)
    expect(s.pending.some((p) => p.eventId === 'shark_visit')).toBe(true)
    while (s.pending.length) s = choose(s, s.pending[0].eventId === 'shark_visit' ? 2 : 0)
    expect(EVENTS_BY_ID.shark_visit.scheduledOnly).toBe(true)
  })
})

describe('saves', () => {
  it('upgrades version 3 saves', () => {
    const v3 = { ...adult(), version: 3 } as Record<string, unknown>
    delete v3.businesses
    delete v3.stocks
    const s = migrate(v3)!
    expect(s.version).toBe(10)
    expect(s.businesses).toEqual([])
    expect(s.stocks.stocks.length).toBeGreaterThan(5)
  })
})

describe('chains at real-world scale', () => {
  it('opens many locations in a year, up to about 30% growth', () => {
    let s = start(adult((g) => (g.money = 5_000_000)), 'coffee_shop')
    const b = only(s)
    b.locations = 100
    b.cash = 1e9
    s = act(s, { type: 'biz_expand', businessId: b.id, count: 500 })
    expect(only(s).locations).toBe(130)
    // Once a year.
    expect(act({ ...s, pending: [] }, { type: 'biz_expand', businessId: b.id, count: 5 }).businesses[0].locations).toBe(130)
  })

  it('a big chain pays for head office, and a hired CEO keeps expanding', () => {
    let s = start(adult((g) => (g.money = 5_000_000)), 'coffee_shop')
    const b = only(s)
    b.locations = 2_000
    b.cash = 2e9
    b.reputation = 70
    s = act(s, { type: 'biz_hire', businessId: b.id, role: 'coo' })
    s = act({ ...s, pending: [] }, { type: 'biz_hire', businessId: b.id, role: 'cfo' })
    s = act({ ...s, pending: [] }, { type: 'biz_hire', businessId: b.id, role: 'ceo' })
    s = quietYear(s)
    const x = only(s)
    expect(x.books[x.books.length - 1].overhead).toBeGreaterThan(0)
    expect(x.locations).toBeGreaterThan(2_000)
    expect(x.lastYear.profit / x.lastYear.revenue).toBeLessThan(0.3)
  })

  it('airlines can grow their fleet', () => {
    expect(BUSINESSES.airline.maxLocations).toBeGreaterThan(100)
    expect(BUSINESSES.coffee_shop.maxLocations).toBeGreaterThanOrEqual(30_000)
  })
})

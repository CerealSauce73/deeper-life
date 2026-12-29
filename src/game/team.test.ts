import { describe, expect, it } from 'vitest'
import { busyPenalty } from './business'
import { act, ageUp, newGame } from './engine'
import { financeTick } from './money'
import { refreshMarket } from './realestate'
import { Rng } from './rng'
import { convertManaged, legalShield, managedHoldings, managedStocks, seatChance, taxSaving } from './team'
import { companyByTicker } from './companies'
import { stockOf } from './stocks'
import type { GameState } from './types'

function adult(tweak: (s: GameState) => void = () => {}, seed = 31): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'male' })
  s.character.age = 40
  s.log = []
  s.stats = { health: 80, happiness: 80, smarts: 80, looks: 80 }
  s.money = 5_000_000
  refreshMarket(s, new Rng(seed))
  tweak(s)
  return s
}

const quietYear = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true } }
}

describe('your team', () => {
  it('an accountant cuts the tax on your pay', () => {
    const job = { careerId: 'software', level: 3, salary: 1_000_000, performance: 60, yearsAtLevel: 0, yearsInCareer: 5 }
    const base = adult((x) => ((x.money = 2_000_000), (x.job = job)))
    let taxed = adult((x) => ((x.money = 2_000_000), (x.job = job)))
    taxed = act(taxed, { type: 'hire_pro', role: 'accountant', tier: 'elite' })
    expect(taxSaving(taxed)).toBe(0.35)
    financeTick(base, new Rng(5))
    financeTick(taxed, new Rng(5))
    // On a $1M salary the saving is bigger than the elite fee.
    expect(taxed.money).toBeGreaterThan(base.money)
  })

  it('a lawyer shrinks damages and prison odds', () => {
    let s = adult((x) => (x.money = 1_000_000))
    expect(legalShield(s).damages).toBe(1)
    s = act(s, { type: 'hire_pro', role: 'lawyer', tier: 'elite' })
    expect(legalShield(s)).toMatchObject({ damages: 0.5, jail: 0.4 })
    s = act(s, { type: 'fire_pro', role: 'lawyer' })
    expect(s.pros.lawyer).toBeUndefined()
  })

  it('a financial advisor invests your money and sweeps spare cash in', () => {
    let s = adult((x) => (x.money = 1_000_000))
    expect(act(s, { type: 'managed_deposit', amount: 100_000 })).toBe(s) // no advisor yet
    s = act(s, { type: 'hire_pro', role: 'advisor', tier: 'standard' })
    s = act(s, { type: 'managed_deposit', amount: 500_000 })
    s = act(s, { type: 'managed_set', settings: { sweep: true, keep: 100_000, strategy: 'aggressive' } })
    expect(s.managed.balance).toBe(500_000)
    s = quietYear(s)
    expect(s.money).toBeLessThanOrEqual(100_000 + 5_000)
    expect(s.managed.balance).toBeGreaterThan(0)
    expect(s.managed.contributed).toBeGreaterThan(500_000)
    const before = s.money
    s = act(s, { type: 'managed_withdraw', amount: 'all' })
    expect(s.managed.balance).toBe(0)
    expect(s.money).toBeGreaterThan(before)
  })
})

describe('board seats', () => {
  it('owning shares and a track record make a seat likely; seats pay fees', () => {
    let s = adult((x) => {
      x.money = 500_000_000
      x.flags.ipo = true
    })
    const cold = seatChance(s, 'CARE')
    s = act(s, { type: 'buy_stock', ticker: 'CARE', dollars: 50_000_000 })
    expect(seatChance(s, 'CARE')).toBeGreaterThan(cold)
    for (let i = 0; i < 10 && !s.boardSeats.length; i++) {
      s = act({ ...s, actionsThisYear: [], rngState: s.rngState + i }, { type: 'seek_seat', ticker: 'CARE' })
    }
    expect(s.boardSeats[0]).toMatchObject({ ticker: 'CARE' })
    expect(s.boardSeats[0].fee).toBeGreaterThanOrEqual(80_000)
    s = quietYear(s)
    expect(s.lastYear.income).toBeGreaterThan(s.boardSeats.length ? 50_000 : 0)
    expect(seatChance(s, 'IDX')).toBe(0)
  })

  it('running many companies, a job and boards splits your attention', () => {
    const s = adult()
    expect(busyPenalty(s)).toBe(0)
    s.job = { careerId: 'software', level: 0, salary: 60_000, performance: 50, yearsAtLevel: 0, yearsInCareer: 0 }
    s.boardSeats = [{ ticker: 'CARE', company: 'CarePoint Health', fee: 100_000, since: 40 }]
    expect(busyPenalty(s)).toBe(10)
  })
})

describe('advisor holdings and real firms', () => {
  it('buys real stocks and bonds in the mix the strategy calls for', () => {
    let s = adult((x) => (x.money = 20e6))
    s = act(s, { type: 'hire_pro', role: 'advisor', tier: 'elite' })
    s = act(s, { type: 'managed_deposit', amount: 10e6 })
    const rows = managedHoldings(s)
    expect(rows.length).toBe(15)
    for (const r of rows) expect(companyByTicker(r.ticker)).toBeDefined()
    expect(managedStocks(s) / s.managed.balance).toBeCloseTo(0.6, 2)
    expect(managedStocks(s) + (s.managed.bonds ?? 0)).toBeCloseTo(10e6, -2)
    // Switching to aggressive sells the bonds.
    s = act(s, { type: 'managed_set', settings: { strategy: 'aggressive' } })
    expect(s.managed.bonds).toBe(0)
    // A year later the account is worth what its shares are worth, less the fee, and it has new picks.
    const before = { ...s.managed.positions }
    s = quietYear(s)
    expect(s.managed.balance).toBeGreaterThan(0)
    expect(Math.abs(managedStocks(s) + (s.managed.bonds ?? 0) - s.managed.balance)).toBeLessThan(5)
    expect(s.managed.positions).not.toEqual(before)
    // Taking half out sells half of everything.
    const half = Math.round(s.managed.balance / 2)
    const t = Object.keys(s.managed.positions!)[0]
    const n = s.managed.positions![t]
    s = act(s, { type: 'managed_withdraw', amount: half })
    expect(s.managed.positions![t]).toBeCloseTo(n / 2, 1)
  })

  it('turns an old one-number account into real holdings', () => {
    const s = adult((x) => {
      x.pros.advisor = { name: 'A', tier: 'standard', fee: 2000, skill: 60 }
      x.managed = { ...x.managed, balance: 3e6, contributed: 2e6 }
    })
    expect(convertManaged(s)).toBe(15)
    expect(managedStocks(s) + (s.managed.bonds ?? 0)).toBeCloseTo(3e6, -2)
    expect(convertManaged(s)).toBe(0)
    for (const [t, n] of Object.entries(s.managed.positions!)) expect(n * stockOf(s, t)!.price).toBeGreaterThan(0)
  })

  it('top firms cost more and do more', () => {
    const local = act(adult(), { type: 'hire_pro', role: 'lawyer', tier: 'standard', firm: 'local_law' })
    const top = act(adult(), { type: 'hire_pro', role: 'lawyer', tier: 'elite', firm: 'wachtell' })
    expect(top.pros.lawyer!.fee).toBeGreaterThan(local.pros.lawyer!.fee * 10)
    expect(legalShield(top).damages).toBeLessThan(legalShield(local).damages)
    expect(legalShield(top).damages).toBeLessThan(0.5)
    const deloitte = act(adult(), { type: 'hire_pro', role: 'accountant', tier: 'elite', firm: 'deloitte' })
    const kpmg = act(adult(), { type: 'hire_pro', role: 'accountant', tier: 'elite', firm: 'kpmg' })
    expect(taxSaving(deloitte)).toBeGreaterThan(taxSaving(kpmg))
    expect(deloitte.world?.goodwill.deloitte).toBeGreaterThan(0)
    // A lawyer firm can't be hired as an accountant.
    const s = adult()
    expect(act(s, { type: 'hire_pro', role: 'accountant', tier: 'elite', firm: 'kirkland' })).toBe(s)
  })
})

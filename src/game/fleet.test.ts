import { describe, expect, it } from 'vitest'
import { act, newGame } from './engine'
import { charterSeason, flightPlan, lengthFt, rangeNm, seatsOf } from './fleet'
import { lifestyleCosts } from './luxury'
import { networkOf } from './network'
import { TYPICAL_CITY } from './places'
import { closingPlan, leagueDebt, marketOf, proofOfFunds, refreshTeams, stakeProblem } from './sports'
import type { GameState, LuxuryItem } from './types'
import { travelOptions, planTrip, distanceNm } from './vacations'

function rich(money = 500_000_000): GameState {
  const s = newGame({ seed: 4, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = 45
  s.log = []
  s.pending = []
  s.money = money
  return s
}
const own = (s: GameState, kind: string, value: number): LuxuryItem => {
  const i: LuxuryItem = { id: `it-${kind}`, kind, name: kind, category: kind.includes('jet') || kind === 'g700' ? 'plane' : 'boat', value, boughtFor: value, since: s.character.age }
  s.lifestyle.items.push(i)
  return i
}

describe('yachts and jets', () => {
  it('reads length, range and seats from the specs', () => {
    const s = rich()
    expect(lengthFt(own(s, 'benetti_oasis', 30e6))).toBe(131)
    const jet = own(s, 'hondajet', 7e6)
    expect(rangeNm(jet)).toBe(1547)
    expect(seatsOf(jet)).toBe(6)
    // A light jet needs fuel stops across the Atlantic.
    expect(flightPlan(jet, 'london')!.stops).toBeGreaterThan(0)
  })

  it('a top crew costs more but books more charter weeks', () => {
    let s = rich()
    own(s, 'benetti_oasis', 30e6)
    const before = lifestyleCosts(s).items
    const weeks = charterSeason(s, s.lifestyle.items[0]).units
    s = act(s, { type: 'set_crew', itemId: 'it-benetti_oasis', level: 'elite' })
    expect(lifestyleCosts(s).items).toBeGreaterThan(before)
    expect(charterSeason(s, s.lifestyle.items[0]).units).toBeGreaterThan(weeks)
  })

  it('trips cost fuel and fees, and a small boat cannot cross oceans', () => {
    let s = rich()
    own(s, 'beneteau_46', 600_000)
    expect(act(s, { type: 'fleet_trip', itemId: 'it-beneteau_46', where: 'south_pacific' })).toBe(s)
    const money = s.money
    s = act(s, { type: 'fleet_trip', itemId: 'it-beneteau_46', where: 'bahamas' })
    expect(s.money).toBeLessThan(money)
  })
})

describe('vacations', () => {
  it('measures real distances', () => {
    // New York to London is about 3,000 nautical miles.
    expect(distanceNm([40.7, -74], [51.5, -0.1])).toBeGreaterThan(2_900)
    expect(distanceNm([40.7, -74], [51.5, -0.1])).toBeLessThan(3_100)
  })

  it('offers your own jet, and first class costs more than economy', () => {
    const s = rich()
    own(s, 'g700', 75e6)
    const opts = travelOptions(s, 'paris', 'partner')
    expect(opts.find((o) => o.id === 'own_jet')).toBeTruthy()
    const eco = planTrip(s, 'paris', 'alone', 'comfort', 7, 'economy')!
    const first = planTrip(s, 'paris', 'alone', 'comfort', 7, 'first')!
    expect(first.total).toBeGreaterThan(eco.total)
    expect(first.joy).toBeGreaterThanOrEqual(eco.joy)
    const ultra = planTrip(s, 'paris', 'alone', 'ultra', 14, 'economy')!
    expect(ultra.lodging).toBeGreaterThan(eco.lodging * 10)
  })
})

describe('executives in your network', () => {
  it('a hired exec joins your contacts', () => {
    let s = rich()
    s = act(s, { type: 'start_business', bizType: 'restaurant', structure: 'llc', name: 'Test Eats' })
    const b = s.businesses[0]
    expect(b).toBeTruthy()
    s = act(s, { type: 'biz_hire', businessId: b.id, role: 'cfo' })
    const e = s.businesses[0].execs.cfo!
    expect(e).toBeTruthy()
    const c = networkOf(s).contacts.find((x) => x.name === e.name)
    expect(c?.title).toContain('CFO')
  })
})

describe('paying for a team', () => {
  it('counts investments and league debt as proof of funds, and borrows to close', () => {
    const s = rich(1_000_000_000)
    refreshTeams(s)
    const id = 'dallas-cowboys'
    const e = marketOf(s)[id]
    expect(e).toBeTruthy()
    const debt = leagueDebt(id, e.value, true)
    expect(debt).toBe(1_250_000_000)
    const f = proofOfFunds(s, id, e.value, true)
    expect(f.total).toBe(f.cash + f.investments + debt)
    const plan = closingPlan(s, id, 2_000_000_000, true)
    expect(plan.cash).toBe(1_000_000_000)
    expect(plan.teamLoan).toBe(1_000_000_000)
    s.sports!.market![id] = { ...e, offer: { stake: 1, control: true }, price: 2_000_000_000, deal: 'agreed' }
    expect(stakeProblem(s, id, 1)).toBeNull()
    const after = act(s, { type: 'buy_team', teamId: id, stake: 1 })
    expect(after.loans.some((l) => l.kind === 'team')).toBe(true)
    const t = after.sports!.teams[0]
    const sold = act({ ...after, actionsThisYear: [] }, { type: 'sell_team', teamId: t.id })
    expect(sold.loans.some((l) => l.kind === 'team')).toBe(false)
  })
})

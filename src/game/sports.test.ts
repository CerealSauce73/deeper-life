import { describe, expect, it } from 'vitest'
import { act, ageUp, continueAs, newGame } from './engine'
import { EVENTS_BY_ID } from './events'
import { netWorth } from './money'
import { planEstate } from './legacy'
import { Rng } from './rng'
import { FAN_OWNED, LEAGUES, PARTNER_DISCOUNT, REAL_BY_ID, REAL_TEAMS, marketOf, ownValue, refreshTeams, sportsOf, stakeProblem, sportsTick } from './sports'
import type { GameState } from './types'
import { createPerson } from './util'

function owner(tweak: (s: GameState) => void = () => {}, seed = 8): GameState {
  const s = newGame({ seed, firstName: 'Jerry', gender: 'male' })
  s.character.age = 45
  s.log = []
  s.money = 100_000_000_000
  s.stats = { health: 90, happiness: 70, smarts: 70, looks: 60 }
  tweak(s)
  return s
}

const quiet = (s: GameState) => {
  const next = ageUp({ ...s, pending: [] })
  return { ...next, pending: [], dead: false, character: { ...next.character, alive: true } }
}

/** Puts a stake of a real team up for sale this year. */
function forSale(s: GameState, id: string, stake = 1, control = true, roster = 60) {
  refreshTeams(s)
  const sp = s.sports!
  sp.market![id] = { ...sp.market![id], roster, offer: { stake, control } }
}
const buy = (s: GameState, id: string, stake = 1) => act(s, { type: 'buy_team', teamId: id, stake })

describe('sports teams', () => {
  it('lists every real team in seven leagues, with stakes for sale every year', () => {
    const count = (sport: string, division = 1) => REAL_TEAMS.filter((t) => t.sport === sport && t.division === division).length
    expect([count('football'), count('basketball'), count('baseball'), count('hockey'), count('soccer', 1), count('soccer', 2), count('soccer', 3)]).toEqual([32, 30, 30, 32, 20, 24, 24])
    expect(new Set(REAL_TEAMS.map((t) => t.id)).size).toBe(REAL_TEAMS.length)
    expect(REAL_BY_ID['dallas-cowboys'].city).toBe('us/tx/dallas')
    expect(REAL_BY_ID['arsenal'].city).toBe('gb/london')
    const s = owner()
    const m = marketOf(s)
    const offers = REAL_TEAMS.filter((t) => m[t.id].offer)
    expect(offers.length).toBeGreaterThan(50)
    expect(offers.some((t) => !m[t.id].offer!.control)).toBe(true)
    // The same world every replay, and the Packers never sell.
    expect(marketOf(s)).toEqual(m)
    for (let i = 0; i < 20; i++) {
      s.character.age += 1
      for (const id of FAN_OWNED) expect(marketOf(s)[id].offer).toBeNull()
    }
    // Values grow from the 2025 estimates.
    expect(marketOf(s)['dallas-cowboys'].value).toBeGreaterThan(13e9)
  })

  it('a partner stake costs less per share and gives no say', () => {
    let s = owner()
    forSale(s, 'chicago-bulls', 0.1, false)
    const price = marketOf(s)['chicago-bulls'].value * 0.05 * PARTNER_DISCOUNT
    const money = s.money
    s = buy(s, 'chicago-bulls', 0.05)
    expect(money - s.money).toBe(Math.round(price))
    const t = sportsOf(s).teams[0]
    expect(t.stake).toBe(0.05)
    expect(t.control).toBe(false)
    expect(ownValue(t)).toBe(Math.round(price))
    // The rest is still for sale, but the partner can't set the payroll.
    expect(marketOf(s)['chicago-bulls'].offer).toEqual({ stake: 0.05, control: false })
    const same = act(s, { type: 'team_payroll', teamId: t.id, payroll: 'all_in' })
    expect(sportsOf(same).teams[0].payroll).toBe('average')
    // Profits come in at the partner's share.
    const r = sportsTick(structuredClone(s), new Rng(3))
    expect(r.income).toBeLessThan(t.value * 0.05)
    // One team per league in the US.
    forSale(s, 'boston-celtics', 1, true)
    expect(stakeProblem(s, 'boston-celtics', 1)).toContain('only one team')
    forSale(s, 'boston-red-sox', 0.05, false)
    expect(stakeProblem(s, 'boston-red-sox', 0.05)).toBeNull()
  })

  it('a partner can buy control when the owner sells', () => {
    let s = owner()
    forSale(s, 'tampa-bay-rays', 0.1, false)
    s = buy(s, 'tampa-bay-rays', 0.1)
    forSale(s, 'tampa-bay-rays', 1, true)
    expect(marketOf(s)['tampa-bay-rays'].offer!.stake).toBe(1)
    s.sports!.market!['tampa-bay-rays'].offer = { stake: 0.9, control: true }
    s = buy(s, 'tampa-bay-rays', 0.9)
    const t = sportsOf(s).teams[0]
    expect(t.stake).toBe(1)
    expect(t.control).toBe(true)
  })

  it('soccer owners can control only one club per division', () => {
    let s = owner()
    forSale(s, 'burnley')
    s = buy(s, 'burnley')
    forSale(s, 'sunderland')
    expect(stakeProblem(s, 'sunderland', 1)).toContain('same division')
    forSale(s, 'luton-town')
    expect(stakeProblem(s, 'luton-town', 1)).toBeNull()
  })

  it('the Packers can never be bought', () => {
    const s = owner()
    forSale(s, 'green-bay-packers')
    expect(stakeProblem(s, 'green-bay-packers', 1)).toContain('fans')
  })

  it('buys a team, plays a season and counts it in net worth', () => {
    let s = owner((x) => forSale(x, 'kansas-city-chiefs'))
    const before = netWorth(s)
    s = buy(s, 'kansas-city-chiefs')
    expect(sportsOf(s).teams).toHaveLength(1)
    expect(netWorth(s)).toBe(before)
    s = quiet(s)
    const t = sportsOf(s).teams[0]
    expect(t.season).not.toBeNull()
    expect(t.season!.wins + t.season!.losses).toBe(LEAGUES.football.games)
    expect(t.lastYear.revenue).toBeGreaterThan(LEAGUES.football.tv)
    expect(s.log.some((e) => e.text.includes('Kansas City Chiefs'))).toBe(true)
  })

  it('soccer clubs get promoted and their value jumps', () => {
    let s = owner((x) => forSale(x, 'luton-town', 1, true, 100))
    s = buy(s, 'luton-town')
    s = act(s, { type: 'team_payroll', teamId: sportsOf(s).teams[0].id, payroll: 'all_in' })
    let promoted = false
    for (let i = 0; i < 6 && !promoted; i++) {
      s.sports!.teams[0].roster = 100
      s.sports!.teams[0].coach.skill = 100
      s = quiet(s)
      promoted = sportsOf(s).teams[0].division < 3
    }
    expect(promoted).toBe(true)
  })

  it('signs stars, hires coaches and builds a stadium named after you', () => {
    let s = owner((x) => forSale(x, 'columbus-blue-jackets'))
    s = buy(s, 'columbus-blue-jackets')
    const id = sportsOf(s).teams[0].id
    expect(act(s, { type: 'team_star', teamId: id })).toBe(s)
    delete s.sports!.teams[0].fo
    s = act(s, { type: 'team_star', teamId: id })
    expect(sportsOf(s).teams[0].stars).toHaveLength(1)
    s = act(s, { type: 'team_coach', teamId: id })
    s = act(s, { type: 'team_stadium', teamId: id, plan: 'new', askCity: false })
    expect(sportsOf(s).teams[0].stadium.build?.yearsLeft).toBe(3)
    for (let i = 0; i < 3; i++) s = quiet(s)
    expect(sportsOf(s).teams[0].stadium.build).toBeUndefined()
    expect(s.named).toContain(`${s.character.lastName} Center`)
  })

  it('every sports event can run', () => {
    let s = owner((x) => forSale(x, 'memphis-grizzlies'))
    s = buy(s, 'memphis-grizzlies')
    s = act(s, { type: 'team_star', teamId: sportsOf(s).teams[0].id })
    s = quiet(s)
    s.sports!.teams[0].tickets = 'high'
    s.sports!.teams[0].season = { wins: 10, losses: 72, place: 30, playoffs: false, champion: false }
    for (const id of ['star_scandal', 'fans_protest', 'relocation_offer']) {
      const e = EVENTS_BY_ID[id]
      expect(e.when!(s), id).toBe(true)
      e.text(s)
      for (const c of e.choices!) {
        const o = c.resolve(s, new Rng(2))
        o.apply?.(structuredClone(s))
      }
    }
  })

  it('the team passes to the main heir', () => {
    let s = owner((x) => forSale(x, 'kansas-city-royals'))
    s = buy(s, 'kansas-city-royals')
    createPerson(s, new Rng(1), 'child', { age: 20, lastName: s.character.lastName })
    const kid = s.family.find((r) => r.relation === 'child')!
    expect(planEstate(s).heirs[0].bequests.join()).toContain('Kansas City Royals')
    const next = continueAs({ ...s, dead: true, causeOfDeath: 'old age' }, kid.id)
    expect(sportsOf(next).teams[0].name).toBe('Kansas City Royals')
  })
})

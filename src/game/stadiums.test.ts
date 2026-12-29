import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { refreshTeams, sportsOf } from './sports'
import { capacityOf, defaultDesign, designCost, gateMult, projectOf, venueOf, type Design, type Funding } from './stadiums'
import { coachCandidates, interviewed } from './hiring'
import { LEAGUES } from './sports'
import type { GameState } from './types'

function owner(id: string): GameState {
  let s = newGame({ seed: 8, firstName: 'Jerry', gender: 'male' })
  s.character.age = 45
  s.money = 100e9
  s.stats = { health: 90, happiness: 70, smarts: 70, looks: 60 }
  refreshTeams(s)
  s.sports!.market![id] = { ...s.sports!.market![id], roster: 60, offer: { stake: 1, control: true } }
  s = act(s, { type: 'buy_team', teamId: id, stake: 1 })
  return s
}
const quiet = (s: GameState) => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true } }
}

describe('stadiums', () => {
  it('a typical design costs about the league price and sells typical tickets', () => {
    const t = { sport: 'football' as const, division: 1 }
    const d = defaultDesign(t)
    expect(capacityOf(d)).toBeGreaterThan(65000)
    const s = owner('dallas-cowboys')
    const team = sportsOf(s).teams[0]
    expect(designCost(team, defaultDesign(team))).toBeGreaterThan(LEAGUES.football.stadium * 0.9)
    expect(gateMult(team, defaultDesign(team))).toBeGreaterThan(0.95)
    // More premium seats earn more, up to what the market can fill.
    const rich: Design = { ...defaultDesign(team), suites: 250, club: 9000 }
    expect(gateMult(team, rich)).toBeGreaterThan(gateMult(team, defaultDesign(team)))
  })

  it('builds with a funding stack, then opens with debt, naming and extras', () => {
    let s = owner('dallas-cowboys')
    const t = sportsOf(s).teams[0]
    const d: Design = { ...defaultDesign(t), site: 'suburb', roof: 'retractable', board: 2, features: ['pool_deck', 'tunnel_club'] }
    const f: Funding = { city: 0, naming: 'brand', partners: 2, psl: true, leagueLoan: true, bonds: 0.15, builder: 'team' }
    const money = s.money
    s = act(s, { type: 'std_build', teamId: t.id, design: d, funding: f })
    const p = projectOf(sportsOf(s).teams[0])!
    expect(p).toBeTruthy()
    expect(p.raised.some((r) => r.label === 'Personal seat licenses')).toBe(true)
    expect(money - s.money).toBeLessThan(p.cost)
    for (let i = 0; i < 4; i++) s = quiet(s)
    const after = sportsOf(s).teams[0]
    expect(projectOf(after)).toBeUndefined()
    const v = venueOf(after)
    expect(v.roof).toBe('retractable')
    expect(v.features).toContain('tunnel_club')
    expect(v.loans.length).toBe(2)
    expect(after.fo?.naming).toBeTruthy()
    expect(after.stadium.name).toContain(after.fo!.naming!.brand)
  })

  it('your company can build and own it, leasing it to the team', () => {
    let s = owner('chicago-bulls')
    s = act(s, { type: 'start_business', bizType: 'construction', structure: 'llc', name: 'Jerry Holdings' })
    const biz = s.businesses[0]
    expect(biz).toBeTruthy()
    biz.cash = 5e9
    const t = sportsOf(s).teams[0]
    s = act(s, { type: 'std_build', teamId: t.id, design: { ...defaultDesign(t), site: 'downtown' }, funding: { city: 0, naming: biz.id, partners: 0, psl: false, leagueLoan: false, bonds: 0, builder: biz.id } })
    expect(s.businesses[0].cash).toBeLessThan(5e9)
    for (let i = 0; i < 4; i++) s = quiet(s)
    const v = venueOf(sportsOf(s).teams[0])
    expect(v.owner?.bizId).toBe(biz.id)
    expect((s.sponsorships ?? []).some((x) => x.payer === biz.id && x.kind === 'naming')).toBe(true)
  })

  it('renovates and bids to host', () => {
    let s = owner('dallas-cowboys')
    const id = sportsOf(s).teams[0].id
    s = act(s, { type: 'std_reno', teamId: id, kind: 'feature', feature: 'hall_of_fame' })
    expect(venueOf(sportsOf(s).teams[0]).features).toContain('hall_of_fame')
    expect(act(s, { type: 'std_reno', teamId: id, kind: 'refresh' })).toBe(s)
    s = act(s, { type: 'std_host', teamId: id, event: 'world_cup' })
    expect((sportsOf(s).teams[0].stadium as { bidAt?: number }).bidAt).toBe(45)
  })
})

describe('coach and GM hiring', () => {
  it('interviews show real ability and hiring sets a contract', () => {
    let s = owner('dallas-cowboys')
    const t = sportsOf(s).teams[0]
    const list = coachCandidates(s, t)
    expect(list).toHaveLength(5)
    s = act(s, { type: 'hire_interview', teamId: t.id, kind: 'coach', i: 0 })
    expect(interviewed(s, sportsOf(s).teams[0], 'coach', 0)).toBe(true)
    s = act(s, { type: 'hire_pick', teamId: t.id, kind: 'coach', i: 0 })
    const c = sportsOf(s).teams[0].coach
    expect(c.name).toBe(list[0].name)
    expect(c.years).toBe(list[0].years)
    s = quiet(s)
    const c2 = sportsOf(s).teams[0].coach
    expect((c2.wins ?? 0) + (c2.losses ?? 0)).toBeGreaterThan(0)
  })
})

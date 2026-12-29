import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { ROUTES } from './fleet'
import { fleetOf } from './fleetco'
import { normalGrowth } from './ops'
import { asBuild } from './perks'
import { unitsOf } from './holdings'
import type { GameState, Outcome } from './types'

const quiet = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
}
function owner(type = 'tech_startup'): GameState {
  let s = newGame({ seed: 33, firstName: 'Ana', gender: 'female' })
  s.character.age = 35
  s.money = 1e10
  s.education.degrees = ['high_school', 'bachelor', 'mba']
  s.education.major = 'computer_science'
  s = act(s, { type: 'start_business', bizType: type as never, structure: 'llc', name: 'Ana Co' })
  s.businesses[0].cash = 5e8
  return s
}

describe('audit fixes', () => {
  it('changing staffing carries the layoff and hiring effects', () => {
    let s = owner('restaurant')
    const id = s.businesses[0].id
    s = quiet(s)
    const cash = s.businesses[0].cash
    s = act(s, { type: 'biz_settings', businessId: id, settings: { staffing: 'generous' } })
    expect(s.businesses[0].staffing).toBe('generous')
    expect(s.businesses[0].cash).toBeLessThan(cash)
    const rep = s.businesses[0].reputation
    s = act(s, { type: 'biz_settings', businessId: id, settings: { staffing: 'lean' } })
    expect(s.businesses[0].staffing).toBe('lean')
    expect(s.businesses[0].reputation).toBeLessThan(rep)
  })

  it('building work goes to your construction company', () => {
    const s = owner('construction')
    const o: Outcome = { text: 'x', money: -10e6, apply: () => {} }
    const g = structuredClone(s)
    asBuild(o, 'A casino', 2)!.apply!(g)
    expect(g.businesses[0].jobs?.[0].left).toBe(8e6)
  })

  it('company jets fly you on vacation; the company pays and it is taxed as yours', () => {
    let s = owner()
    const id = s.businesses[0].id
    s = act(s, { type: 'cfa_buy', businessId: id, kind: 'hondajet' })
    const jet = fleetOf(s.businesses[0])[0]
    const money = s.money
    s = act(s, { type: 'fleet_trip', itemId: jet.id, where: Object.keys(ROUTES)[0] })
    expect(s.money).toBe(money)
    expect(s.businesses[0].tripUse).toBeGreaterThan(0)
    s = quiet(s)
    expect(s.businesses[0].perkIncome).toBeGreaterThan(0)
  })

  it('a giant growing 5% is normal; a small shop needs more', () => {
    const s = owner()
    const b = s.businesses[0]
    b.lastYear.revenue = 100e9
    const big = normalGrowth(b)
    b.lastYear.revenue = 1e6
    expect(normalGrowth(b)).toBeGreaterThan(big)
  })

  it('a sports group can hold NBA teams but not NFL teams', () => {
    const s = owner()
    s.sports = { teams: [], listings: [] } as unknown as GameState['sports']
    const mk = (id: string, sport: string) => ({ id, name: id, sport, division: 1, stake: 1, control: true, value: 1e9, lastYear: { revenue: 1, costs: 1, profit: 0 } })
    s.sports!.teams.push(mk('a', 'basketball') as never, mk('b', 'football') as never)
    expect(unitsOf(s, 'sports').map((u) => u.id)).toEqual(['a'])
  })
})

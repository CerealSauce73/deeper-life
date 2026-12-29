import { describe, expect, it } from 'vitest'
import { SIM } from './proleague'

// These tests play the full leagues and the college game under them.
SIM.fullLeagues = true
import { act, ageUp, newGame } from './engine'
import { PROGRAMS, yoursIn } from './college'
import { kidSportOf } from './youth'
import type { GameState, Relative } from './types'

const quiet = (s: GameState) => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
}

describe('college and high school', () => {
  it('real programs play seasons, sign recruiting classes and feed the pro drafts; your kid is ranked and drafted', () => {
    let s = newGame({ seed: 31, firstName: 'Dale', gender: 'male' })
    s.character.age = 45
    s.character.birthYear = 2026 - 45
    s.money = 1e9
    s.stats = { health: 90, happiness: 70, smarts: 70, looks: 60 }
    const kid = { id: 'k1', relation: 'child', firstName: 'Max', lastName: 'Test', gender: 'male', age: 15, alive: true, closeness: 70, drive: 90 } as Relative
    s.family.push(kid)
    s = act(s, { type: 'kid_sport', personId: 'k1', sport: 'basketball' })
    for (let i = 0; i < 3; i++) s = quiet(s)
    const w = s.sportsWorld!
    const C = w.college!.basketball!
    const fb = w.college!.football!
    expect(Object.keys(fb.polls).length).toBeGreaterThan(0)
    const poll = fb.polls[w.year]
    expect(poll).toHaveLength(25)
    const names = new Set(PROGRAMS.football.map((p) => p[0]))
    expect(poll.every((r) => names.has(r.name))).toBe(true)
    expect(w.history['college:football'][0].champion).toBe(poll[0].name)
    expect(fb.awards.some((a) => a.award === 'Heisman Trophy')).toBe(true)
    expect(Object.keys(C.classes).length).toBeGreaterThan(0)
    expect(C.pros.some((p) => p.sch)).toBe(true)
    // Pro drafts take real college players.
    const nba = w.pro!.basketball!
    const last = nba.drafts[w.year]
    expect(last.some((d) => PROGRAMS.basketball.some((p) => p[0] === d.from))).toBe(true)
    // Your kid shows up next to the prospects.
    expect(yoursIn(s, 'basketball').some((y) => y.kidId === 'k1')).toBe(true)
    // A declared kid is drafted into the real league.
    const ks = kidSportOf(s, 'k1')!
    ks.skill = 95
    kid.age = 19
    const k = s.family.find((p) => p.id === 'k1')!
    k.age = 19
    ks.stage = 'college'
    ks.declared = s.character.birthYear + s.character.age + 1
    s = quiet(s)
    const after = kidSportOf(s, 'k1')!
    expect(after.stage).toBe('pro')
    expect(s.sportsWorld!.pro!.basketball!.players.some((p) => p.kid === 'k1')).toBe(true)
  }, 300_000)
})

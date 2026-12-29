import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { leagueOf, programMoney, programsOf, targetRating } from './programs'
import { youthOf } from './youth'
import type { GameState } from './types'

const quiet = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
}

function rich(): GameState {
  const s = newGame({ seed: 41, firstName: 'Lee', gender: 'male' })
  s.character.age = 40
  s.money = 2e9
  return s
}

describe('youth sports programs', () => {
  it('a travel club grows into an academy and a boarding academy', () => {
    let s = rich()
    s = act(s, { type: 'pg_found', sport: 'basketball', name: 'Lee Elite' })
    const id = programsOf(s)[0].id
    expect(programsOf(s)[0].tier).toBe('club')
    s = act(s, { type: 'pg_set', id, coaches: 3, scholarships: 0.25 })
    s = act(s, { type: 'pg_facility', id, level: 1 })
    s = act(s, { type: 'pg_facility', id, level: 2 })
    expect(targetRating(programsOf(s)[0])).toBeGreaterThan(72)
    for (let i = 0; i < 5; i++) s = quiet(s)
    expect(programsOf(s)[0].seasons.length).toBe(5)
    s = act(s, { type: 'pg_upgrade', id })
    expect(programsOf(s)[0].tier).toBe('academy')
    for (let i = 0; i < 4; i++) s = quiet(s)
    s = act(s, { type: 'pg_upgrade', id })
    const p = programsOf(s)[0]
    expect(p.tier).toBe('boarding')
    // A good boarding academy pays for itself with tuition and sponsors.
    expect(programMoney(p).revenue).toBeGreaterThan(programMoney(p).costs)
    s = quiet(s)
    expect(programsOf(s)[0].commits).toBeGreaterThan(20)
  })

  it('old clubs and leagues carry over, and the league is a deductible nonprofit', () => {
    let s = rich()
    s = act(s, { type: 'youth_found_club', sport: 'soccer', name: '' })
    s = act(s, { type: 'youth_league', on: true })
    expect(programsOf(s)[0].tier).toBe('club')
    expect(leagueOf(s)?.sports?.length).toBe(3)
    s = act(s, { type: 'lg_set', sport: 'hockey', on: true })
    s = act(s, { type: 'lg_set', camps: true })
    const m = s.money
    s = act(s, { type: 'lg_fields', level: 1 })
    expect(m - s.money).toBe(3.5e6)
    s = quiet(s)
    expect(leagueOf(s)!.lastKids).toBeGreaterThan(1000)
    const line = s.books?.[(s.books?.length ?? 0) - 1]?.lines?.['Community league, after the tax deduction']
    if (line !== undefined) expect(line).toBeLessThan(0)
  })

  it('hosts events once a year and gives to programs', () => {
    let s = rich()
    s = act(s, { type: 'pg_found', sport: 'football', name: '' })
    s = act(s, { type: 'ev_host', kind: 'camp' })
    expect(youthOf(s).giving.hosted?.camp).toBe(40)
    const again = act(s, { type: 'ev_host', kind: 'camp' })
    expect(again).toBe(s)
    s = act(s, { type: 'pg_gift', school: 'Alabama', sport: 'football', kind: 'naming', amount: 25e6 })
    expect(youthOf(s).giving.gifts?.[0].name).toContain(s.character.lastName)
  })

  it('a pro team only backs the division in its own sport', () => {
    let s = rich()
    s = act(s, { type: 'lg_found', name: '', sports: ['soccer', 'baseball'] })
    s.sports = { teams: [{ id: 't1', name: 'Test Knicks', sport: 'basketball' } as never], listings: [] } as never
    expect(act(s, { type: 'lg_set', partner: 't1' })).toBe(s)
    s = act(s, { type: 'lg_set', sport: 'basketball', on: true })
    s = act(s, { type: 'lg_set', partner: 't1' })
    expect(leagueOf(s)!.partner).toBe('t1')
    s = act(s, { type: 'lg_set', sport: 'basketball', on: false })
    expect(leagueOf(s)!.partner).toBeUndefined()
  })
})

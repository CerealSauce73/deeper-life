import { describe, expect, it } from 'vitest'
import { ageUp, newGame } from './engine'
import { rankings, sportsWorldTick, TOUR_KEYS } from './sportsworld'
import type { GameState } from './types'

const quiet = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
}

describe('sports world', () => {
  it('every league crowns a champion each year, and soccer keeps its division sizes', () => {
    let s = newGame({ seed: 7, firstName: 'Kai', gender: 'male' })
    s.character.age = 30
    for (let i = 0; i < 4; i++) s = quiet(s)
    const w = s.sportsWorld!
    for (const l of Object.values(w.leagues)) {
      expect(l!.champion).toBeTruthy()
      expect(l!.runnerUp).not.toBe(l!.champion)
    }
    expect(w.leagues.football!.table.length).toBe(32)
    expect([1, 2, 3].map((d) => Object.values(w.division).filter((x) => x === d).length)).toEqual([20, 24, 24])
    expect(w.history.basketball.length).toBeGreaterThanOrEqual(4)
    for (const k of TOUR_KEYS) expect(rankings(s, k).length).toBe(10)
    expect(w.results.atp!.length).toBe(4)
  })

  it('agrees with the season of the team you play for', () => {
    for (const champ of [true, false]) {
      const s = newGame({ seed: 9, firstName: 'Derek', gender: 'male' })
      s.character.age = 27
      sportsWorldTick(s)
      s.character.age = 28
      s.athlete = {
        sport: 'baseball', skill: 90, stage: 'pro', seasons: 6, titles: 0, allStars: 0, mvps: 0, endorsements: 0, team: 'Seattle Mariners',
        proHistory: [{ age: 28, team: 'Seattle Mariners', record: champ ? '101-61' : '70-92', finish: champ ? 'Won the championship' : 'Missed the playoffs', awards: [], pay: 1 }],
      }
      sportsWorldTick(s)
      const lg = s.sportsWorld!.leagues.baseball!
      const row = lg.table.find((r) => r.name === 'Seattle Mariners')!
      expect(row.w).toBe(champ ? 101 : 70)
      if (champ) expect(lg.champion).toBe('Seattle Mariners')
      else expect(lg.champion).not.toBe('Seattle Mariners')
    }
  })
})

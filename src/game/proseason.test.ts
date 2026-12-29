import { describe, expect, it } from 'vitest'
import { ageUp, newGame } from './engine'
import { Rng } from './rng'
import type { GameState } from './types'
import { POSITIONS, proSeason } from './youth'

describe('pro season lines', () => {
  it('prints believable pro stats', () => {
    const rng = new Rng(5)
    for (const sport of Object.keys(POSITIONS) as (keyof typeof POSITIONS)[])
      for (const pos of Object.keys(POSITIONS[sport])) {
        const r = proSeason(sport, pos, 85, false, rng)!
        expect(r.w + r.l).toBeGreaterThan(10)
      }
    expect(proSeason('tennis', undefined, 80, false, rng)).toBeNull()
  })

  it('keeps a line for every pro season', () => {
    let s: GameState = newGame({ seed: 31, firstName: 'Max', gender: 'male' })
    for (let i = 0; i < 24; i++) s = ageUp({ ...s, pending: [] })
    s = { ...s, pending: [], dead: false, character: { ...s.character, alive: true } }
    s.athlete = { sport: 'basketball', skill: 88, stage: 'pro', seasons: 0, titles: 0, allStars: 0, mvps: 0, endorsements: 0, team: 'Test City Hawks', contract: { salary: 20_000_000, yearsLeft: 4 } }
    for (let i = 0; i < 3; i++) {
      const n = ageUp({ ...s, pending: [] })
      s = { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
    }
    const h = s.athlete!.proHistory!
    expect(h.length).toBe(3)
    expect(h.every((x) => x.team && x.finish)).toBe(true)
  })
})

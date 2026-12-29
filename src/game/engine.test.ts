import { describe, expect, it } from 'vitest'
import { ageUp, choose, doActivity, newGame } from './engine'
import { EVENTS_BY_ID } from './events'
import type { GameState } from './types'

/** Plays a full life, always picking the first choice. */
function playLife(seed: number, maxYears = 130): GameState {
  let s = newGame({ seed })
  for (let i = 0; i < maxYears && !s.dead; i++) {
    while (s.pending.length && !s.dead) s = choose(s, 0)
    s = ageUp(s)
  }
  return s
}

describe('engine', () => {
  it('creates a newborn with parents and in-range stats', () => {
    const s = newGame({ seed: 1, firstName: 'Steven', gender: 'male' })
    expect(s.character.age).toBe(0)
    expect(s.character.firstName).toBe('Steven')
    expect(s.family.slice(0, 2).map((r) => r.relation)).toEqual(['mother', 'father'])
    for (const v of Object.values(s.stats)) expect(v).toBeGreaterThanOrEqual(0)
  })

  it('is deterministic for the same seed', () => {
    expect(playLife(42)).toEqual(playLife(42))
  })

  it('every life ends in death and stats stay in 0-100', { timeout: 300_000 }, () => {
    for (let seed = 1; seed <= 200; seed++) {
      const s = playLife(seed)
      // Vampires don't age, so they're the one exception.
      if (s.vampire) continue
      expect(s.dead).toBe(true)
      expect(s.character.age).toBeLessThan(130)
      for (const v of Object.values(s.stats)) {
        expect(v).toBeGreaterThanOrEqual(0)
        expect(v).toBeLessThanOrEqual(100)
      }
    }
  })

  it('average lifespan is realistic', { timeout: 360_000 }, () => {
    // Mortals only: always taking the first choice says yes to every vampire.
    let total = 0
    let n = 0
    for (let seed = 1; seed <= 300; seed++) {
      const s = playLife(seed)
      if (s.vampire) continue
      total += s.character.age
      n++
    }
    const avg = total / n
    expect(avg).toBeGreaterThan(55)
    expect(avg).toBeLessThan(90)
  })

  it('blocks Age Up until a pending choice is made', () => {
    let s = newGame({ seed: 7 })
    s = { ...s, pending: [{ eventId: 'lonely_kid', text: 'x' }] }
    expect(ageUp(s)).toBe(s)
    s = choose(s, 0)
    expect(s.pending).toHaveLength(0)
    expect(s.flags.befriended_lonely_kid).toBe(true)
    expect(s.scheduled[0].eventId).toBe('lonely_kid_returns')
  })

  it('fires scheduled consequences when their age arrives', () => {
    let s = newGame({ seed: 3 })
    s = { ...s, scheduled: [{ eventId: 'friend_repays', atAge: 1 }] }
    const before = s.money
    s = ageUp(s)
    expect(s.money).toBeGreaterThanOrEqual(before + 1500)
    expect(s.log.some((l) => l.text.includes('paid back'))).toBe(true)
  })

  it('allows each activity once per year', () => {
    let s = newGame({ seed: 5 })
    s = { ...s, character: { ...s.character, age: 10 } }
    const once = doActivity(s, 'study')
    expect(once.actionsThisYear).toEqual(['study'])
    expect(doActivity(once, 'study')).toBe(once)
  })

  it('every scheduled event id exists', () => {
    // Scheduled-only events must be reachable by id.
    for (const id of ['lonely_kid_returns', 'cheat_caught', 'friend_repays', 'friend_ghosts', 'heart_attack']) {
      expect(EVENTS_BY_ID[id]?.scheduledOnly).toBe(true)
    }
  })
})

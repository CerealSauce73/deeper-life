import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame, type Action } from './engine'
import { memoryScore, npcTick, phaseOf, remember, talkOdds, topicsFor } from './bonds'
import { TYPICAL_CITY } from './places'
import { Rng } from './rng'
import type { GameState } from './types'
import { createPerson, people } from './util'

function at(age: number, seed = 5): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = age
  s.log = []
  s.money = 50_000
  s.pending = []
  return s
}

describe('conversations', () => {
  it('offers topics that fit the person', () => {
    const s = at(30)
    const friend = createPerson(s, new Rng(1), 'friend', { age: 30, closeness: 60 })
    const partner = createPerson(s, new Rng(2), 'partner', { age: 29, closeness: 40, gender: 'female' })
    partner.since = 25
    expect(topicsFor(s, friend)).toContain('deep_talk')
    expect(topicsFor(s, friend)).not.toContain('date_night')
    expect(topicsFor(s, partner)).toContain('date_night')
    expect(topicsFor(s, partner)).toContain('couples_therapy')
    expect(phaseOf(s, partner)).toBe('rocky')
  })

  it('each topic is once a year per person', () => {
    const s = at(30)
    const friend = createPerson(s, new Rng(1), 'friend', { age: 30, closeness: 60 })
    const a: Action = { type: 'talk', personId: friend.id, topic: 'chat' }
    const once = act(s, a)
    expect(once.log.length).toBe(1)
    expect(act(once, a)).toBe(once)
  })

  it('traits change the odds', () => {
    const s = at(30)
    const funny = createPerson(s, new Rng(1), 'friend', { age: 30, closeness: 50 })
    funny.trait = 'funny'
    const mean = createPerson(s, new Rng(2), 'friend', { age: 30, closeness: 50 })
    mean.trait = 'mean'
    expect(talkOdds(funny, 'joke')).toBeGreaterThan(talkOdds(mean, 'joke') + 0.3)
  })
})

describe('memories', () => {
  it('break-ups are remembered and grudges fade slowly', () => {
    let s = at(25)
    const p = createPerson(s, new Rng(1), 'partner', { age: 25, closeness: 50, gender: 'female' })
    s = act(s, { type: 'interact', personId: p.id, kind: 'break_up' })
    const ex = s.family.find((r) => r.id === p.id)!
    expect(ex.memories?.[0].text).toBe('You broke up with me')
    expect(memoryScore(ex)).toBe(-3)
    for (let i = 0; i < 3; i++) s = ageUp({ ...s, pending: [] })
    const later = s.family.find((r) => r.id === p.id)!
    expect(memoryScore(later)).toBeLessThan(-2)
  })

  it('keeps only the five biggest', () => {
    const s = at(30)
    const p = createPerson(s, new Rng(1), 'friend', { age: 30, closeness: 50 })
    for (let i = 1; i <= 7; i++) remember(s, p.id, `m${i}`, i % 2 ? i : -i)
    expect(p.memories!.length).toBe(5)
    expect(p.memories!.map((m) => m.text)).not.toContain('m1')
  })

  it('deepens a repeated memory instead of copying it', () => {
    const s = at(30)
    const p = createPerson(s, new Rng(1), 'friend', { age: 30, closeness: 50 })
    for (let i = 0; i < 4; i++) remember(s, p.id, 'You insulted me', -1)
    expect(p.memories!.length).toBe(1)
    expect(p.memories![0].weight).toBe(-2.5)
  })
})

describe('npc lives', () => {
  it('people you know get jobs, marry and send news', () => {
    const s = at(30)
    for (let i = 0; i < 4; i++) createPerson(s, new Rng(i), 'friend', { age: 28, closeness: 70 })
    const rng = new Rng(9)
    for (let y = 0; y < 15; y++) {
      for (const p of s.family) p.age += 1
      npcTick(s, rng)
    }
    const lives = people(s, 'friend').map((p) => p.life)
    expect(lives.some((l) => l?.job)).toBe(true)
    expect((s.inbox ?? []).length).toBeGreaterThan(3)
  })
})

describe('parent care', () => {
  it('a care home costs money every year', () => {
    let s = at(50)
    const mom = people(s, 'mother')[0]
    mom.age = 80
    s = act(s, { type: 'parent_care', personId: mom.id, care: 'home' })
    expect(s.family.find((r) => r.id === mom.id)!.care).toBe('home')
    const next = ageUp({ ...s, pending: [] })
    expect(next.books![next.books!.length - 1].lines['Parent care']).toBe(-60_000)
  })
})

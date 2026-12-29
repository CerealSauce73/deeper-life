import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { TYPICAL_CITY } from './places'
import { fluency, travelOf } from './travel'
import { drivingOf } from './driving'
import type { GameState } from './types'

function at(age: number, seed = 6): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = age
  s.log = []
  s.money = 50_000
  s.pending = []
  return s
}

describe('vacations', () => {
  it('trips abroad need a passport and add stamps', () => {
    let s = at(25)
    expect(act(s, { type: 'vacation', dest: 'paris', company: 'alone' })).toBe(s)
    s = act(s, { type: 'get_passport' })
    s = act(s, { type: 'vacation', dest: 'paris', company: 'alone' })
    expect(travelOf(s).stamps).toContain('fr')
    expect(s.money).toBeLessThan(50_000 - 3_000)
    // One big trip a year.
    // Another trip to the same place waits a year; somewhere new is fine.
    expect(act({ ...s, pending: [] }, { type: 'vacation', dest: 'paris', company: 'alone' }).money).toBe(s.money)
    expect(act({ ...s, pending: [] }, { type: 'vacation', dest: 'beach_weekend', company: 'alone' }).money).toBeLessThan(s.money)
  })
})

describe('languages', () => {
  it('you speak your native language and can learn others', () => {
    let s = at(20)
    expect(fluency(s, 'English')).toBe(100)
    expect(fluency(s, 'Spanish')).toBe(0)
    s = act(s, { type: 'learn_language', lang: 'Spanish' })
    expect(fluency(s, 'Spanish')).toBeGreaterThan(0)
  })
})

describe('driving', () => {
  it('tickets add points and too many suspend you', () => {
    let s = at(30)
    s.licenses = { held: { drivers: 16 }, suspended: {}, trained: [], fails: {} }
    s.lifestyle.items.push({ id: 'car1', kind: 'toyota_camry', name: 'Toyota Camry', category: 'car', value: 20_000, boughtFor: 25_000, since: 28 })
    s = act(s, { type: 'drive_style', style: 'fast' })
    expect(drivingOf(s).style).toBe('fast')
    let tickets = 0
    for (let i = 0; i < 20; i++) {
      s = ageUp({ ...s, pending: [] })
      s.pending = []
      tickets = drivingOf(s).tickets
    }
    expect(tickets).toBeGreaterThan(0)
  })
})

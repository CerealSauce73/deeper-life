import { describe, expect, it } from 'vitest'
import { act, ageUp, choose, newGame, type Action } from './engine'
import { inPrison } from './crime'
import { streetOf } from './streetcrime'
import { TYPICAL_CITY } from './places'
import type { GameState } from './types'

function at(age: number, seed = 8): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = age
  s.log = []
  s.money = 50_000
  s.pending = []
  return s
}
function until(s: GameState, a: Action, ok: (s: GameState) => boolean, tries = 200): GameState {
  for (let i = 0; i < tries; i++) {
    const next = act({ ...s, rngState: s.rngState + i * 7919 }, a)
    if (ok(next)) return next
  }
  throw new Error(`action ${a.type} never got there`)
}

describe('street crime', () => {
  it('needs gear for some crimes', () => {
    const s = at(20)
    expect(act(s, { type: 'street_crime', crime: 'armed_robbery' })).toBe(s)
    const armed = act(s, { type: 'buy_gear', gear: 'gun' })
    expect(streetOf(armed).gear).toContain('gun')
    expect(act(armed, { type: 'street_crime', crime: 'armed_robbery' })).not.toBe(armed)
  })

  it('success pays and builds skill and heat', () => {
    const s = at(20)
    const done = until(s, { type: 'street_crime', crime: 'pickpocket' }, (n) => n.money > s.money)
    expect(streetOf(done).skills.stealth).toBeGreaterThan(0)
    expect(streetOf(done).heat).toBeGreaterThan(0)
  })

  it('getting caught leads to a plea, and prison', () => {
    const s = at(20)
    const caught = until(s, { type: 'street_crime', crime: 'burglary' }, (n) => !!n.street?.charge && n.street.charge.years >= 2)
    expect(caught.pending[0].eventId).toBe('street_charged')
    const plea = choose(caught, 0)
    expect(inPrison(plea)).toBe(true)
    expect(plea.flags.criminal_record).toBe(true)
    expect(streetOf(plea).prison).toBeDefined()
    // You can act from a cell, but only prison moves.
    const gym = act(plea, { type: 'prison', move: 'gym' })
    expect(gym).not.toBe(plea)
    expect(act(plea, { type: 'activity', id: 'gym' })).toBe(plea)
  })

  it('release puts you on parole with check-ins', () => {
    let s = at(20)
    s = until(s, { type: 'street_crime', crime: 'burglary' }, (n) => !!n.street?.charge && n.street.charge.years >= 2)
    s = choose(s, 0)
    for (let i = 0; i < 8 && inPrison(s); i++) {
      s = ageUp({ ...s, pending: [] })
      s.pending = []
    }
    expect(inPrison(s)).toBe(false)
    expect(streetOf(s).parole).toBeDefined()
    expect(streetOf(s).released).toBeDefined()
  })
})

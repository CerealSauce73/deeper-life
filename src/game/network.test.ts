import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { netWorth } from './money'
import { CLUBS, contactBoost, inheritNetwork, networkOf, standingOf, type Contact } from './network'
import { TYPICAL_CITY } from './places'
import type { GameState } from './types'

function at(age: number, money = 50_000, seed = 9): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'female', city: TYPICAL_CITY })
  s.character.age = age
  s.log = []
  s.money = money
  s.pending = []
  return s
}

const friend = (s: GameState, o: Partial<Contact> = {}): Contact => {
  const c: Contact = { id: `c${s.nextId++}`, name: 'Dana Pierce', gender: 'female', age: 50, circle: 'finance', title: 'hedge fund manager', worth: 200e6, closeness: 70, met: 'a gala', since: 30, seen: s.character.age, owes: 0, ...o }
  networkOf(s).contacts.push(c)
  return c
}

describe('standing', () => {
  it('grows with money and fame', () => {
    const poor = at(30, 5_000)
    const rich = at(30, 500e6)
    rich.renown.fame = 50
    expect(standingOf(poor, netWorth(poor))).toBeLessThan(10)
    expect(standingOf(rich, netWorth(rich))).toBeGreaterThan(45)
  })

  it('brings invitations at the birthday', () => {
    let s = at(40, 2e9)
    s.renown.fame = 60
    s = ageUp(s)
    expect(networkOf(s).invites.length).toBeGreaterThan(2)
    expect(s.inbox?.some((m) => m.subject.includes('invitation'))).toBe(true)
  })
})

describe('events', () => {
  it('anyone can go to a mixer once a year; invite-only events need an invitation', () => {
    let s = at(25)
    const before = s.money
    s = act(s, { type: 'net_attend', event: 'mixer' })
    expect(s.money).toBe(before - 40)
    s.pending = []
    expect(act(s, { type: 'net_attend', event: 'mixer' }).money).toBe(s.money)
    expect(act(s, { type: 'net_attend', event: 'charity_gala' })).toBe(s)
  })

  it('an invitation lets you in and you meet people', () => {
    let s = at(40, 1e6)
    networkOf(s).invites.push({ event: 'charity_gala' })
    s = act(s, { type: 'net_attend', event: 'charity_gala' })
    s.pending = []
    expect(networkOf(s).invites.length).toBe(0)
    expect(networkOf(s).attended).toBe(1)
    expect(s.money).toBeLessThan(1e6)
  })
})

describe('clubs and parties', () => {
  it('clubs check requirements and charge dues every year', () => {
    let s = at(40, 2e6)
    expect(act(s, { type: 'net_club', club: 'yacht_club', join: true })).toBe(s)
    s = act(s, { type: 'net_club', club: 'country_club', join: true })
    expect(networkOf(s).clubs).toContain('country_club')
    s = ageUp(s)
    expect(s.books?.slice(-1)[0]?.lines['Club dues']).toBe(-CLUBS.country_club.dues)
  })

  it('hosting brings your contacts closer', () => {
    let s = at(40, 100_000)
    s.home = { kind: 'renting', rental: s.home.kind === 'renting' ? s.home.rental : (undefined as never), rent: 1000 }
    const c = friend(s, { closeness: 40 })
    s = act(s, { type: 'net_host', size: 'dinner' })
    s.pending = []
    expect(networkOf(s).contacts.find((x) => x.id === c.id)!.closeness).toBeGreaterThan(40)
    expect(networkOf(s).hostRep).toBeGreaterThan(0)
  })
})

describe('contacts', () => {
  it('fade without contact and drift away', () => {
    let s = at(30)
    const c = friend(s, { closeness: 4, seen: 20, age: 40 })
    s = ageUp(s)
    expect(networkOf(s).contacts.some((x) => x.id === c.id)).toBe(false)
  })

  it('favors need closeness, and cost it', () => {
    let s = at(30)
    const far = friend(s, { closeness: 20, circle: 'celebrity', title: 'pop star' })
    expect(act(s, { type: 'net_favor', contactId: far.id, favor: 'publicity' })).toBe(s)
    const near = friend(s, { closeness: 90, circle: 'celebrity', title: 'pop star' })
    s = act(s, { type: 'net_favor', contactId: near.id, favor: 'publicity' })
    const after = networkOf(s).contacts.find((x) => x.id === near.id)!
    expect(after.closeness).toBeLessThan(90)
  })

  it('a client from a contact lifts next year revenue only for that business', () => {
    const s = at(40)
    s.businesses = [{ id: 'b1' } as never, { id: 'b2' } as never]
    networkOf(s).boost = { businessId: 'b1', mult: 1.2, age: 40 }
    expect(contactBoost(s, s.businesses[0])).toBeCloseTo(1.2)
    expect(contactBoost(s, s.businesses[1])).toBe(1)
  })

  it('the main heir keeps close family friends and clubs', () => {
    const s = at(70)
    friend(s, { closeness: 80 })
    friend(s, { closeness: 20 })
    networkOf(s).clubs.push('yacht_club')
    const heir = inheritNetwork(s, true)!
    expect(heir.contacts.length).toBe(1)
    expect(heir.contacts[0].closeness).toBe(40)
    expect(heir.clubs).toContain('yacht_club')
    expect(inheritNetwork(s, false)).toBeUndefined()
  })
})

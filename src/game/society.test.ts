import { describe, expect, it } from 'vitest'
import { act, ageUp, continueAs, newGame } from './engine'
import { EVENTS_BY_ID } from './events'
import { Rng } from './rng'
import { rivalsTick } from './rivals'
import { circleInvite, circleOf, circleTick, newCircle, tithe } from './society'
import type { GameState } from './types'
import { createPerson } from './util'

function elite(tweak: (s: GameState) => void = () => {}, seed = 12): GameState {
  const s = newGame({ seed, firstName: 'Ada', gender: 'female' })
  s.character.age = 40
  s.log = []
  s.money = 500_000_000
  s.renown.fame = 60
  s.stats = { health: 90, happiness: 70, smarts: 70, looks: 60 }
  tweak(s)
  return s
}
const quiet = (s: GameState) => {
  const next = ageUp({ ...s, pending: [], scheduled: [] })
  return { ...next, pending: [], scheduled: [], dead: false, character: { ...next.character, alive: true } }
}
function member(s: GameState, rank = 0, standing = 50) {
  s.circle = { ...newCircle(s, new Rng(5)), status: 'member', rank, standing, since: 35 }
  return s
}
const run = (s: GameState, id: string, choice = 0) => {
  const e = EVENTS_BY_ID[id]
  const o = e.choices![choice].resolve(s, new Rng(1))
  const g = structuredClone(s)
  if (o.money) g.money += o.money
  o.apply?.(g)
  return { o, g }
}

describe('the Obsidian Circle', () => {
  it('invites the rich and famous, sooner or later', () => {
    const s = elite()
    let invited = false
    for (let i = 0; i < 15 && !invited; i++) {
      s.character.age += 1
      circleInvite(s, 500_000_000)
      invited = !!s.circle
    }
    expect(invited).toBe(true)
    expect(s.scheduled.some((x) => x.eventId === 'circle_invitation')).toBe(true)
    const poor = elite((x) => (x.renown.fame = 5))
    for (let i = 0; i < 15; i++) circleInvite(poor, 500_000_000)
    expect(poor.circle).toBeUndefined()
  })

  it('membership is random per game, with some vampires and some not', () => {
    const counts = [1, 2, 3, 4, 5, 6].map((seed) => newCircle(elite(undefined, seed), new Rng(seed * 7)).members.filter((m) => m.vampire).length)
    expect(counts.every((n) => n >= 1)).toBe(true)
    const a = newCircle(elite(), new Rng(1)).members.map((m) => `${m.name}${m.vampire}`).join()
    const b = newCircle(elite(), new Rng(2)).members.map((m) => `${m.name}${m.vampire}`).join()
    expect(a).not.toBe(b)
    for (const seed of [1, 2, 3]) {
      const c = newCircle(elite(), new Rng(seed))
      expect(c.members.some((m) => !m.vampire)).toBe(true)
    }
  })

  it('the trial takes a tithe and makes you an Initiate', () => {
    const s = elite()
    s.circle = newCircle(s, new Rng(3))
    s.flags.circle_worth = 500_000_000
    const { g } = run(s, 'circle_trial')
    expect(circleOf(g)!.status).toBe('member')
    expect(g.money).toBe(s.money - tithe(500_000_000))
  })

  it('climbs the ranks and learns who the vampires are', () => {
    let s = member(elite(), 2, 100)
    for (let i = 0; i < 6 && circleOf(s)!.rank < 3; i++) {
      s = { ...s, actionsThisYear: [] }
      s.circle!.standing = 100
      s = act(s, { type: 'circle_rank' })
    }
    expect(circleOf(s)!.rank).toBe(3)
    expect(circleOf(s)!.members.every((m) => m.revealed)).toBe(true)
  })

  it('perks cost standing and need rank', () => {
    let s = member(elite(), 0, 50)
    expect(act(s, { type: 'circle_perk', perk: 'cleanup' })).toBe(s)
    const cash = s.money
    s = act(s, { type: 'circle_perk', perk: 'tip' })
    expect(s.money).toBeGreaterThan(cash)
    expect(circleOf(s)!.standing).toBe(35)
    let high = member(elite(), 2, 60)
    high.flags.fraud = true
    high = act(high, { type: 'circle_perk', perk: 'cleanup' })
    expect(high.flags.fraud).toBeUndefined()
  })

  it('charges dues, expels you when standing runs out, and frees Inner Circle members from prison', () => {
    const s = member(elite(), 1, 50)
    expect(circleTick(s)).toBe(500_000)
    const out = member(elite(), 0, 3)
    circleTick(out)
    expect(circleOf(out)!.status).toBe('expelled')
    expect(out.scheduled.some((x) => x.eventId === 'circle_revenge')).toBe(true)
    const jailed = member(elite(), 3, 80)
    jailed.flags.prison_until = 50
    circleTick(jailed)
    expect(jailed.flags.prison_until).toBeUndefined()
    let gm = member(elite(), 4, 80)
    const before = gm.money
    gm = quiet(gm)
    expect(gm.lastYear.income).toBeGreaterThan(0)
    expect(gm.money).toBeGreaterThan(before - 50_000_000)
  })

  it('leaking brings fame and revenge', () => {
    let s = member(elite(), 3, 50)
    s = act(s, { type: 'circle_leave', leak: true })
    expect(circleOf(s)!.status).toBe('leaked')
    expect(s.scheduled.filter((x) => x.eventId === 'circle_revenge')).toHaveLength(2)
  })

  it('the seat passes to the main heir, two ranks lower', () => {
    const s = member(elite(), 3, 80)
    createPerson(s, new Rng(1), 'child', { age: 22, lastName: s.character.lastName })
    const kid = s.family.find((r) => r.relation === 'child')!
    const next = continueAs({ ...s, dead: true, causeOfDeath: 'old age' }, kid.id)
    expect(circleOf(next)!.rank).toBe(1)
  })

  it('every Circle event can run', () => {
    const s = member(elite(), 2, 50)
    rivalsTick(s)
    s.circle!.members[2].vampire = true
    s.circle!.members[2].revealed = true
    s.businesses = []
    for (const id of ['circle_invitation', 'circle_trial', 'circle_favor', 'circle_take_the_fall', 'circle_vampire_secret']) {
      const e = EVENTS_BY_ID[id]
      if (e.when) expect(e.when(s), id).toBe(true)
      e.text(s)
      for (let i = 0; i < e.choices!.length; i++) run(s, id, i)
    }
    for (let i = 0; i < 5; i++) EVENTS_BY_ID.circle_revenge.resolve!(s, new Rng(i))
  })
})

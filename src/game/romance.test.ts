import { describe, expect, it } from 'vitest'
import { act, choose, newGame, type Action } from './engine'
import { EVENTS_BY_ID } from './events'
import { TYPICAL_CITY } from './places'
import { interactionsFor } from './relationships'
import { appProblem, datesOf, orientationLabel, orientations } from './romance'
import type { GameState, Relative } from './types'
import { createPerson } from './util'
import { Rng } from './rng'

function at(age: number, tweak: (s: GameState) => void = () => {}, seed = 12): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = age
  s.log = []
  s.money = 50_000
  s.pending = []
  tweak(s)
  return s
}
function until(s: GameState, a: Action, ok: (s: GameState) => boolean, tries = 80): GameState {
  for (let i = 0; i < tries; i++) {
    const next = act({ ...s, rngState: s.rngState + i * 7919 }, a)
    if (ok(next)) return next
  }
  throw new Error(`action ${a.type} never succeeded`)
}
const withEx = (s: GameState, o: Partial<Relative> = {}) => {
  const p = createPerson(s, new Rng(3), 'ex', { gender: 'female', age: s.character.age, closeness: 50 })
  Object.assign(p, o)
  return p
}

describe('sexuality', () => {
  it('labels orientations for each gender', () => {
    expect(orientationLabel('male', 'female')).toBe('Straight')
    expect(orientationLabel('female', 'female')).toBe('Lesbian')
    expect(orientationLabel('male', 'male')).toBe('Gay')
    expect(orientationLabel('male', 'any')).toBe('Bisexual')
    expect(orientations('female').map((o) => o.label)).toEqual(['Straight', 'Lesbian', 'Bisexual'])
  })

  it('changing it asks about coming out, once', () => {
    let s = act(at(16), { type: 'set_orientation', dates: 'male' })
    expect(datesOf(s)).toBe('male')
    expect(s.pending[0]?.eventId).toBe('coming_out')
    s = choose(s, 0)
    expect(s.flags.came_out).toBe(true)
    s = act({ ...s, actionsThisYear: [] }, { type: 'set_orientation', dates: 'any' })
    expect(datesOf(s)).toBe('any')
    expect(s.pending.length).toBe(0)
  })

  it('kids are too young to pick', () => {
    const s = at(10)
    expect(act(s, { type: 'set_orientation', dates: 'male' })).toBe(s)
  })
})

describe('dating apps', () => {
  it('each app is for the right people', () => {
    const straight = at(25)
    expect(appProblem(straight, 'sparkr')).toBeNull()
    expect(appProblem(straight, 'rainbo')).toMatch(/gay/)
    const gay = at(25, (x) => (x.flags.dates = 'male'))
    expect(appProblem(gay, 'sparkr')).toMatch(/straight/)
    expect(appProblem(gay, 'rainbo')).toBeNull()
    const bi = at(25, (x) => (x.flags.dates = 'any'))
    expect(appProblem(bi, 'sparkr')).toBeNull()
    expect(appProblem(bi, 'rainbo')).toBeNull()
  })

  it('the gay app only shows the same gender', () => {
    const s = act(at(25, (x) => (x.flags.dates = 'any')), { type: 'dating_app', app: 'rainbo' })
    expect(s.pending[0]?.eventId).toBe('meet_date')
    expect(s.meeting?.gender).toBe('male')
    expect(s.meeting?.where).toBe('on Rainbo')
  })

  it('the rich app needs money or looks, charges a fee and finds rich matches', () => {
    const poor = at(25, (x) => (x.stats.looks = 50))
    expect(appProblem(poor, 'velvet')).toBe('Application denied')
    const hot = at(25, (x) => (x.stats.looks = 95))
    expect(appProblem(hot, 'velvet')).toBeNull()
    const s = act(hot, { type: 'dating_app', app: 'velvet' })
    expect(s.money).toBe(hot.money - 2_500)
    expect(s.meeting!.income!).toBeGreaterThanOrEqual(250_000)
    expect(appProblem(at(25, (x) => (x.money = 2_000_000)), 'velvet')).toBeNull()
  })

  it('apps are closed when you are taken', () => {
    const s = at(25)
    createPerson(s, new Rng(1), 'partner', { gender: 'female', age: 25 })
    expect(appProblem(s, 'sparkr')).toBe("You're taken")
  })
})

describe('exes', () => {
  it('breaking up makes an ex you can still reach', () => {
    let s = at(25)
    const p = createPerson(s, new Rng(1), 'partner', { gender: 'female', age: 25, closeness: 50 })
    s = act(s, { type: 'interact', personId: p.id, kind: 'break_up' })
    const ex = s.family.find((r) => r.id === p.id)!
    expect(ex.relation).toBe('ex')
    expect(ex.exWas).toBe('partner')
    expect(interactionsFor(s, ex)).toEqual(['text_ex', 'get_back', 'hook_up', 'block'])
  })

  it('can get back together', () => {
    let s = at(25)
    const p = withEx(s, { closeness: 70 })
    s = until(s, { type: 'interact', personId: p.id, kind: 'get_back' }, (x) => x.family.find((r) => r.id === p.id)!.relation === 'partner')
    expect(s.family.find((r) => r.id === p.id)!.exWas).toBeUndefined()
  })

  it('hooking up with an ex while taken is cheating', () => {
    let s = at(25)
    createPerson(s, new Rng(1), 'partner', { gender: 'female', age: 25 })
    const p = withEx(s, { closeness: 80 })
    expect(interactionsFor(s, p)).not.toContain('get_back')
    s = until(s, { type: 'interact', personId: p.id, kind: 'hook_up' }, (x) => !!x.flags.cheated_on_partner)
  })

  it('blocked exes stop reaching out', () => {
    let s = at(25)
    const p = withEx(s)
    expect(EVENTS_BY_ID.ex_late_text.when!(s)).toBe(true)
    s = act(s, { type: 'interact', personId: p.id, kind: 'block' })
    expect(EVENTS_BY_ID.ex_late_text.when!(s)).toBe(false)
    expect(interactionsFor(s, s.family.find((r) => r.id === p.id)!)).toEqual(['unblock'])
  })

  it('an ex asking to get back together can work', () => {
    let s = at(25)
    const p = withEx(s, { closeness: 60 })
    s.flags.focus = p.id
    s.pending = [{ eventId: 'ex_wants_back', text: '' }]
    s = choose(s, 0)
    expect(s.family.find((r) => r.id === p.id)!.relation).toBe('partner')
  })
})

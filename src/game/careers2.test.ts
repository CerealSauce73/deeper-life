import { describe, expect, it } from 'vitest'
import { athleteTick, proSalary } from './athlete'
import { casinoTick, casinoValue, casinosOf } from './casino'
import { act, ageUp, choose, newGame, type Action } from './engine'
import { EVENTS_BY_ID } from './events'
import { inboxOf, mail, markRead, unreadCount } from './inbox'
import { netWorth } from './money'
import { TYPICAL_CITY } from './places'
import { Rng } from './rng'
import { admissionChance } from './school'
import { careerOf } from './showbiz'
import type { GameState } from './types'

function at(age: number, tweak: (s: GameState) => void = () => {}, seed = 21): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'female', city: TYPICAL_CITY })
  s.character.age = age
  s.log = []
  tweak(s)
  return s
}

/** Repeats an action with different luck until it changes the state in the wanted way. */
function until(s: GameState, a: Action, ok: (s: GameState) => boolean, tries = 80): GameState {
  for (let i = 0; i < tries; i++) {
    const next = act({ ...s, rngState: s.rngState + i * 7919 }, a)
    if (ok(next)) return next
  }
  throw new Error(`action ${a.type} never succeeded`)
}
const quiet = (s: GameState) => ({ ...ageUp({ ...s, pending: [] }), pending: [] })

describe('inbox', () => {
  it('collects mail, counts unread and marks it read', () => {
    const s = at(20)
    mail(s, 'Bank', 'Hello', 'Body')
    mail(s, 'Bank', 'Again', 'Body')
    expect(unreadCount(s)).toBe(2)
    const one = markRead(s, [inboxOf(s)[0].id])
    expect(unreadCount(one)).toBe(1)
    expect(unreadCount(markRead(one, 'all'))).toBe(0)
  })

  it('sends a year-end bank statement to adults', () => {
    const s = quiet(at(30, (x) => (x.job = { careerId: 'teacher', level: 1, salary: 52_000, performance: 60, yearsAtLevel: 1, yearsInCareer: 2 })))
    expect(inboxOf(s).some((m) => m.subject.startsWith('Year-end statement'))).toBe(true)
  })
})

describe('school', () => {
  it('lets students join clubs, up to a limit', () => {
    let s = at(14, (x) => (x.education = { stage: 'high', grades: 70, yearsInStage: 0, degrees: [] }))
    for (const club of ['drama', 'choir', 'debate'] as const) s = act(s, { type: 'join_club', club })
    expect(s.education.clubs).toEqual(['drama', 'choir', 'debate'])
    expect(act(s, { type: 'join_club', club: 'chess' })).toBe(s)
    // Drama and choir are practice for acting and singing.
    s = quiet(s)
    expect(careerOf(s, 'acting')?.skill).toBeGreaterThan(0)
    expect(careerOf(s, 'music')?.skill).toBeGreaterThan(0)
    expect(inboxOf(s).some((m) => m.subject === 'Report card')).toBe(true)
  })

  it('scores the SAT and uses it for admissions', () => {
    const base = at(17, (x) => (x.education = { stage: 'high', grades: 80, yearsInStage: 3, degrees: [] }))
    const s = act(base, { type: 'sat' })
    expect(s.education.sat).toBeGreaterThanOrEqual(400)
    expect(s.education.sat).toBeLessThanOrEqual(1600)
    const high = { ...base, education: { ...base.education, sat: 1580 } }
    expect(admissionChance(high, 'elite')).toBeGreaterThan(admissionChance(base, 'elite'))
    expect(admissionChance(base, 'elite')).toBeLessThan(admissionChance(base, 'state'))
  })

  it('goes from community college to a university as a transfer', () => {
    let s = at(18, (x) => (x.education = { stage: null, grades: 60, yearsInStage: 0, degrees: ['high_school'] }))
    s = act(s, { type: 'apply_university', tier: 'community' })
    expect(s.pending[0]?.eventId).toBe('pick_major')
    s = choose(s, EVENTS_BY_ID.pick_major.choices!.findIndex((c) => c.label === 'Business and money'))
    expect(s.pending[0]?.eventId).toBe('pick_major_business')
    s = choose(s, EVENTS_BY_ID.pick_major_business.choices!.findIndex((c) => c.label === 'Business'))
    s = choose(s, EVENTS_BY_ID.pay_tuition.choices!.findIndex((c) => c.label === 'Take out student loans'))
    expect(s.education.college).toBe('community')
    expect(s.loans[0].balance).toBe(4_000)
    s = quiet(quiet(s))
    expect(s.education.degrees).toContain('associate')
    s = until(s, { type: 'apply_university', tier: 'state' }, (x) => x.pending[0]?.eventId === 'pick_major')
    s = choose(s, 0)
    s = choose(s, 0)
    s = choose(s, EVENTS_BY_ID.pay_tuition.choices!.findIndex((c) => c.label === 'Take out student loans'))
    expect(s.education.yearsInStage).toBe(2)
    s = quiet(quiet(s))
    expect(s.education.degrees).toContain('bachelor')
  })

  it('expels after three suspensions', () => {
    let s = at(19, (x) => (x.education = { stage: 'high', grades: 50, yearsInStage: 3, degrees: [], suspensions: 2 }))
    s = until(s, { type: 'cheat_test' }, (x) => x.education.stage === null)
    expect(s.flags.expelled).toBe(true)
  })
})

describe('showbiz', () => {
  it('records music and builds fans and royalties', () => {
    let s = at(20, (x) => (x.money = 1_000_000))
    s = act(s, { type: 'sb_practice', craft: 'music' })
    s.showbiz!.music!.skill = 80
    s = act(s, { type: 'sb_release', kind: 'album' })
    const c = careerOf(s, 'music')!
    expect(c.credits).toHaveLength(1)
    expect(c.fans).toBeGreaterThan(0)
    expect(c.royalties).toBeGreaterThan(0)
    expect(s.money).toBeLessThan(1_000_000 + c.credits[0].earned)
  })

  it('casts actors, with a TV series paying every season', () => {
    let s = at(25, (x) => (x.stats.looks = 90))
    s.showbiz = { acting: { skill: 90, fans: 100_000, buzz: 50, agent: 'small', credits: [], royalties: 0, awards: [] } }
    s = until(s, { type: 'sb_audition', role: 'tv_series' }, (x) => !!careerOf(x, 'acting')?.series)
    const pay = careerOf(s, 'acting')!.series!.pay
    const before = s.money
    s = quiet(s)
    expect(s.money - before).toBeGreaterThan(pay * 0.3)
  })
})

describe('sports careers', () => {
  it('goes from the school team to the pros through the draft', () => {
    let s = at(15, (x) => {
      x.education = { stage: 'high', grades: 70, yearsInStage: 1, degrees: [] }
      x.stats.health = 95
    })
    s = until(s, { type: 'try_out', sport: 'basketball' }, (x) => !!x.athlete)
    expect(s.athlete!.stage).toBe('school')
    s.athlete!.skill = 85
    s.character.age = 22
    s.education = { stage: null, grades: 70, yearsInStage: 0, degrees: ['high_school'] }
    s.athlete!.stage = 'amateur'
    s = until(s, { type: 'enter_draft' }, (x) => x.athlete?.stage === 'pro')
    expect(s.athlete!.contract!.salary).toBeGreaterThan(1_000_000)
    expect(s.athlete!.team).toBeTruthy()
    expect(athleteTick(s, new Rng(1))).toBeGreaterThan(0)
  })

  it('pays stars far more than bench players', () => {
    expect(proSalary('basketball', 95)).toBeGreaterThan(proSalary('basketball', 70) * 8)
  })
})

describe('casinos', () => {
  it('gambles with house odds and tracks VIP status', () => {
    let s = at(30, (x) => (x.money = 10_000_000))
    for (let i = 0; i < 40; i++) s = act(s, { type: 'gamble', game: 'roulette_red', bet: 10_000 })
    expect(casinosOf(s).gambling.wagered).toBe(400_000)
    expect(casinosOf(s).gambling.vip).toBe(1)
    expect(act(at(19, (x) => (x.money = 1000)), { type: 'gamble', game: 'slots', bet: 10 }).casinos).toBeUndefined()
  })

  it('builds a casino in Las Vegas that earns money', () => {
    let s = at(40, (x) => (x.money = 10_000_000))
    s = until(s, { type: 'build_casino', kind: 'card_room', cityId: 'us/nv/las-vegas', name: 'Lucky Seven' }, (x) => casinosOf(x).owned.length === 1)
    expect(casinosOf(s).owned[0].name).toBe('Lucky Seven')
    expect(netWorth(s)).toBeGreaterThan(s.money)
    expect(casinoValue(s)).toBeGreaterThan(0)
    const r = casinoTick(s, new Rng(3))
    expect(r.income).toBeGreaterThan(r.expenses)
  })
})

describe('health', () => {
  it('pops up a notice for an injury and a doctor can treat it', async () => {
    const { catchCondition, knownConditions, noticesOf } = await import('./health')
    let s = at(30, (x) => {
      x.money = 100_000
      x.job = { careerId: 'teacher', level: 1, salary: 52_000, performance: 60, yearsAtLevel: 1, yearsInCareer: 2 }
    })
    catchCondition(s, 'broken_leg')
    expect(noticesOf(s)[0].doctor).toBe(true)
    const id = knownConditions(s)[0].id
    s = until(s, { type: 'treat', conditionId: id, tier: 'specialist' }, (x) => knownConditions(x).length === 0)
    // Insurance from work paid most of it.
    expect(s.money).toBeGreaterThan(100_000 - 6_000)
  })

  it('finds hidden illnesses at a checkup', async () => {
    const { catchCondition, knownConditions, conditionsOf } = await import('./health')
    let s = at(50, (x) => (x.money = 10_000))
    catchCondition(s, 'cancer')
    expect(conditionsOf(s)).toHaveLength(1)
    expect(knownConditions(s)).toHaveLength(0)
    s = act(s, { type: 'checkup' })
    expect(knownConditions(s)).toHaveLength(1)
  })
})

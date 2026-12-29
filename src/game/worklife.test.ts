import { describe, expect, it } from 'vitest'
import { act, ageUp, choose, newGame, type Action } from './engine'
import { TYPICAL_CITY } from './places'
import { paidSalary } from './worklife'
import type { GameState } from './types'

function at(age: number, seed = 3): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'female', city: TYPICAL_CITY })
  s.character.age = age
  s.log = []
  s.money = 50_000
  s.pending = []
  s.education.degrees = ['high_school']
  s.stats.smarts = 80
  s.stats.health = 80
  return s
}
function until(s: GameState, a: Action, ok: (s: GameState) => boolean, tries = 120): GameState {
  for (let i = 0; i < tries; i++) {
    let next = act({ ...s, rngState: s.rngState + i * 7919 }, a)
    while (next.pending.length) next = choose(next, 0)
    if (ok(next)) return next
  }
  throw new Error(`action ${a.type} never got there`)
}

describe('job screen', () => {
  it('full-time jobs go through an interview and an offer', () => {
    const s = at(25)
    const applied = act(s, { type: 'apply_job', careerId: 'warehouse' })
    expect(applied.pending[0].eventId).toBe('job_interview')
    const hired = until(s, { type: 'apply_job', careerId: 'warehouse' }, (x) => !!x.job)
    expect(hired.job!.careerId).toBe('warehouse')
  })

  it('hours change pay', () => {
    const s = at(25)
    s.job = { careerId: 'warehouse', level: 0, salary: 40_000, performance: 50, yearsAtLevel: 0, yearsInCareer: 0 }
    expect(paidSalary(s)).toBe(40_000)
    const part = act(s, { type: 'job_hours', hours: 'part' })
    expect(paidSalary(part)).toBe(24_000)
    const ot = act(s, { type: 'job_hours', hours: 'overtime' })
    expect(paidSalary(ot)).toBe(46_000)
  })

  it('you get a boss and reviews', () => {
    let s = at(25)
    s.job = { careerId: 'warehouse', level: 0, salary: 40_000, performance: 60, yearsAtLevel: 0, yearsInCareer: 0 }
    s = ageUp(s)
    expect(s.job?.boss?.name).toBeTruthy()
    expect(s.pending.some((p) => p.eventId === 'perf_review')).toBe(true)
  })

  it('freelancers have no boss and swinging pay', () => {
    let s = at(30)
    s.job = { careerId: 'warehouse', level: 1, salary: 40_000, performance: 60, yearsAtLevel: 0, yearsInCareer: 5 }
    s = act(s, { type: 'work_move', move: 'freelance' })
    expect(s.job!.freelance).toBe(true)
    s = ageUp({ ...s, pending: [] })
    if (s.job) {
      expect(s.job.boss).toBeUndefined()
      expect(s.job.salary).not.toBe(36_000)
    }
  })
})

describe('side hustles', () => {
  it('earn money each year, two at a time', () => {
    let s = at(20)
    s = act(s, { type: 'start_hustle', hustle: 'dog_walking' })
    s = act(s, { type: 'start_hustle', hustle: 'crafts' })
    expect(act(s, { type: 'start_hustle', hustle: 'reselling' })).toBe(s)
    const next = ageUp({ ...s, pending: [] })
    expect(next.books![next.books!.length - 1].lines['Side hustles']).toBeGreaterThan(0)
  })
})

describe('school subjects', () => {
  it('kids get subjects and teachers, and studying helps', () => {
    let s = newGame({ seed: 4, firstName: 'Kid', gender: 'male', city: TYPICAL_CITY })
    for (let i = 0; i < 7; i++) s = ageUp({ ...s, pending: [] })
    expect(s.classes?.grades.math).toBeGreaterThanOrEqual(0)
    expect(s.classes?.teachers.math.name).toBeTruthy()
    const before = s.classes!.grades.math
    const after = act({ ...s, pending: [] }, { type: 'study_subject', subject: 'math' })
    expect(after.classes!.grades.math).toBeGreaterThan(before)
  })
})

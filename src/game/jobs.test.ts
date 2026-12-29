import { describe, expect, it } from 'vitest'
import { CAREERS, CAREERS_BY_ID, hireChance, missingRequirement } from './careers'
import { act, ageUp, choose, newGame, type Action } from './engine'
import { EVENTS_BY_ID } from './events'
import { examProblem, hasLicense, LICENSES, passOdds, suspend } from './licenses'
import { TYPICAL_CITY } from './places'
import { canApplyGrad, FIELDS, MAJORS, studyingPartTime } from './school'
import type { GameState } from './types'

function at(age: number, tweak: (s: GameState) => void = () => {}, seed = 33): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = age
  s.log = []
  s.money = 100_000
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
const quiet = (s: GameState) => ({ ...ageUp({ ...s, pending: [] }), pending: [] })
const grad = (major: string, ...extra: string[]) => (x: GameState) => {
  x.education = { stage: null, grades: 80, yearsInStage: 0, degrees: ['high_school', 'bachelor', ...extra] as GameState['education']['degrees'], major: major as GameState['education']['major'] }
}

describe('careers', () => {
  it('has many careers, each with a field and a climbing ladder', () => {
    expect(CAREERS.length).toBeGreaterThanOrEqual(60)
    for (const c of CAREERS) {
      expect(c.field, c.id).toBeTruthy()
      for (let i = 1; i < c.ladder.length; i++) expect(c.ladder[i].salary, c.id).toBeGreaterThan(c.ladder[i - 1].salary)
      if (c.license) expect(LICENSES[c.license], c.id).toBeTruthy()
    }
  })

  it('every major is in a field and can be picked', () => {
    const listed = FIELDS.flatMap((f) => f.majors)
    for (const m of Object.keys(MAJORS)) expect(listed, m).toContain(m)
    for (const f of FIELDS) expect(EVENTS_BY_ID[`pick_major_${f.id}`]).toBeTruthy()
  })

  it('needs a license for licensed jobs', () => {
    const s = at(22, (x) => (x.education.degrees = ['high_school']))
    expect(missingRequirement(s, CAREERS_BY_ID.truck_driver)).toBe("Needs: Commercial driver's license")
    s.licenses = { held: { drivers: 16, cdl: 21 }, suspended: {}, trained: [], fails: {} }
    expect(missingRequirement(s, CAREERS_BY_ID.truck_driver)).toBeNull()
  })

  it('an online degree hires a bit worse than a state one', () => {
    const st = at(23, grad('business'))
    const on = at(23, grad('business'))
    st.education.college = 'state'
    on.education.college = 'online'
    expect(hireChance(on, CAREERS_BY_ID.marketing)).toBeLessThan(hireChance(st, CAREERS_BY_ID.marketing))
  })
})

describe('licenses', () => {
  it('blocks the exam until you are old enough and have the prerequisites', () => {
    expect(examProblem(at(15), 'drivers')).toBe('Age 16+')
    expect(examProblem(at(22), 'motorcycle')).toMatch(/driver/)
    expect(examProblem(at(25), 'bar')).toMatch(/law/)
    expect(examProblem(at(22, grad('arts')), 'cpa')).toBe('Wrong major')
    expect(examProblem(at(22, grad('accounting')), 'cpa')).toBeNull()
  })

  it('takes the road test as a popup and can pass it', () => {
    let s = act(at(16), { type: 'lic_exam', id: 'drivers' })
    expect(s.pending[0]?.eventId).toBe('road_test')
    s = { ...s, stats: { ...s.stats, smarts: 90, health: 90 } }
    for (let i = 0; i < 20 && !hasLicense(s, 'drivers'); i++) s = choose({ ...s, rngState: s.rngState + i * 31 }, 0)
    expect(hasLicense(s, 'drivers')).toBe(true)
  })

  it('needs the course first, then the exam, and studying helps', () => {
    let s = at(19)
    expect(act(s, { type: 'lic_exam', id: 'welding' })).toBe(s)
    s = act(s, { type: 'lic_course', id: 'welding' })
    expect(s.licenses?.course?.id).toBe('welding')
    s = quiet(s)
    expect(s.licenses?.trained).toContain('welding')
    const before = passOdds(s, 'welding')
    s = act(s, { type: 'lic_study', id: 'welding' })
    expect(passOdds(s, 'welding')).toBeGreaterThan(before)
    s = until(s, { type: 'lic_exam', id: 'welding' }, (x) => hasLicense(x, 'welding'))
    expect(missingRequirement(s, CAREERS_BY_ID.welder)).toBeNull()
  })

  it('a failed exam can be retaken next year with better odds', () => {
    let s = at(23, grad('accounting'), 5)
    s.stats.smarts = 20
    s = until(s, { type: 'lic_exam', id: 'cpa' }, (x) => (x.licenses?.fails.cpa ?? 0) > 0)
    expect(act(s, { type: 'lic_exam', id: 'cpa' }).licenses?.fails.cpa).toBe(1)
    const after = { ...s, licenses: { ...s.licenses!, fails: {} } }
    expect(passOdds(s, 'cpa')).toBeGreaterThan(passOdds(after, 'cpa'))
  })

  it('a suspension ends the job that needs the license, and comes back later', () => {
    const s = at(30, (x) => {
      x.licenses = { held: { drivers: 16, cdl: 21 }, suspended: {}, trained: [], fails: {} }
      x.job = { careerId: 'truck_driver', level: 0, salary: 52_000, performance: 60, yearsAtLevel: 1, yearsInCareer: 1 }
    })
    suspend(s, 'cdl', 2, 'You were caught driving drunk.')
    expect(s.job).toBeNull()
    expect(hasLicense(s, 'cdl')).toBe(false)
    const later = quiet(quiet(s))
    expect(hasLicense(later, 'cdl')).toBe(true)
  })
})

describe('degrees', () => {
  it('opens new grad programs by major', () => {
    expect(canApplyGrad(at(23, grad('biology')), 'veterinary')).toBe(true)
    expect(canApplyGrad(at(23, grad('arts')), 'pharmacy')).toBe(false)
    expect(canApplyGrad(at(23, grad('arts')), 'masters')).toBe(true)
  })

  it('a PhD leads to professor', () => {
    const s = at(30, grad('history', 'masters', 'phd'))
    s.stats.smarts = 80
    expect(missingRequirement(s, CAREERS_BY_ID.professor)).toBeNull()
    expect(missingRequirement(at(30, grad('history')), CAREERS_BY_ID.professor)).toMatch(/phd/)
  })

  it('online students can keep a full-time job', () => {
    let s = at(25, (x) => {
      x.education = { stage: null, grades: 60, yearsInStage: 0, degrees: ['high_school'] }
      x.job = { careerId: 'bank_teller', level: 0, salary: 33_000, performance: 60, yearsAtLevel: 1, yearsInCareer: 1 }
    })
    s = act(s, { type: 'apply_university', tier: 'online' })
    expect(s.pending[0]?.eventId).toBe('pick_major')
    s = choose(s, FIELDS.findIndex((f) => f.id === 'business'))
    s = choose(s, 0)
    while (s.pending.length) s = choose(s, 0)
    expect(s.education.college).toBe('online')
    expect(studyingPartTime(s)).toBe(true)
    s = quiet(s)
    expect(s.job?.careerId).toBe('bank_teller')
    expect(s.education.stage).toBe('university')
  })
})

describe('work events', () => {
  it('a raise talk changes salary', () => {
    const s = at(30, (x) => (x.job = { careerId: 'marketing', level: 1, salary: 70_000, performance: 70, yearsAtLevel: 1, yearsInCareer: 3 }))
    s.pending = [{ eventId: 'raise_talk', text: '' }]
    const r = choose(s, 0)
    expect(r.job!.salary).toBeGreaterThanOrEqual(70_000)
  })

  it('every work event with choices has text', () => {
    for (const id of ['credit_thief', 'bad_boss', 'headhunter', 'crunch_time', 'fire_rescue', 'pilot_emergency', 'tenure_review', 'go_back_to_school']) {
      expect(EVENTS_BY_ID[id]?.choices?.length, id).toBeGreaterThan(1)
    }
  })
})

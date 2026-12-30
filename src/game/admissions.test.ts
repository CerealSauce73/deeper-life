import { describe, expect, it } from 'vitest'
import { accepted, aidAt, gradRate, infoOf, kidCollegeTick, kidOdds, kidPlanProblem, oddsAt, programProblem, seasonOf, stickerFor, tierOfSchool } from './admissions'
import { collegeBill } from './family'
import { newGradLife } from './gradschool'
import { athleteTick } from './athlete'
import { fullName, sameSchool, schoolInfo } from './collegedata'
import { act, ageUp, choose, newGame } from './engine'
import { EVENTS_BY_ID } from './events'
import { Rng } from './rng'
import type { GameState } from './types'
import { collegeRole, commit, enterPortal, newCareer } from './youth'

const senior = (seed = 3, grades = 92, sat = 1500): GameState => {
  const s = newGame({ seed, firstName: 'Riley', gender: 'female' })
  s.character.age = 17
  s.education = { ...s.education, stage: 'high', grades, yearsInStage: 3, sat, clubs: ['debate', 'robotics'] }
  s.pending = []
  s.scheduled = []
  return s
}

describe('college catalog', () => {
  it('knows schools by their sports names and keeps look-alikes apart', () => {
    expect(schoolInfo('Duke')?.name).toBe('Duke University')
    expect(fullName('Johns Hopkins (D3)')).toBe('Johns Hopkins University')
    expect(schoolInfo('Miami University')?.name).toBe('Miami University')
    expect(schoolInfo('Miami')?.name).toBe('University of Miami')
    expect(sameSchool('Boston College', 'Boston University')).toBe(false)
    expect(sameSchool('Ohio State', 'Ohio State University')).toBe(true)
    expect(tierOfSchool('Harvard University')).toBe('elite')
    expect(tierOfSchool('University of Iowa')).toBe('state')
  })
})

describe('admission odds', () => {
  it('grades, test scores, early decision and hooks all move the odds', () => {
    const strong = senior()
    const weak = senior(3, 70, 1150)
    const h = 'Harvard University'
    expect(oddsAt(strong, h).p).toBeGreaterThan(oddsAt(weak, h).p * 3)
    expect(oddsAt(strong, h).p).toBeLessThan(0.5)
    expect(oddsAt(strong, h, 'ed').p).toBeGreaterThan(oddsAt(strong, h, 'rd').p)
    expect(oddsAt(weak, 'University of Iowa').p).toBeGreaterThan(0.6)
    // Legacy and a big gift.
    const legacy = senior()
    legacy.legacy.ancestors.push({ name: 'Old Riley', gender: 'male', born: 1950, died: 2020, age: 70, cause: 'old age', occupation: 'Banker', netWorth: 5e7, fame: 10, school: 'Harvard University' })
    expect(oddsAt(legacy, h).p).toBeGreaterThan(oddsAt(strong, h).p)
    expect(oddsAt(legacy, h).notes).toContain('Legacy')
  })

  it('a recruited athlete is all but in', () => {
    const s = senior(4, 70, 1200)
    s.athlete = { sport: 'football', skill: 70, stage: 'school', seasons: 3, titles: 0, allStars: 0, mvps: 0, endorsements: 0, youth: newCareer(new Rng(1), 'football', 'Austin') }
    s.athlete.youth!.offers = [{ school: 'Stanford', tier: 'blue', nil: 100_000 }]
    expect(oddsAt(s, 'Stanford University').p).toBeGreaterThan(0.85)
    expect(aidAt(s, 'Stanford University').net).toBe(0)
  })
})

describe('financial aid', () => {
  it('elite private schools meet need; publics charge out-of-state more', () => {
    const s = senior()
    const harvard = aidAt(s, 'Harvard University')
    expect(harvard.sticker).toBe(59_000)
    expect(harvard.merit).toBe(0)
    const rich = senior()
    rich.money = 50_000_000
    expect(aidAt(rich, 'Harvard University').net).toBe(59_000)
    const iowa = schoolInfo('University of Iowa')!
    expect(aidAt(s, 'University of Iowa').sticker === iowa.tuition || aidAt(s, 'University of Iowa').sticker === iowa.outState).toBe(true)
  })
})

describe('application season', () => {
  it('list, essay, regular round, decision day, then enroll with the aid package', () => {
    let s = senior(11, 95, 1550)
    for (const school of ['University of Iowa', 'Arizona State University', 'University of Kansas']) s = act(s, { type: 'adm_add', school })
    expect(seasonOf(s)?.list.length).toBe(3)
    s = act(s, { type: 'adm_essay', help: 'self' })
    expect(seasonOf(s)?.essay).toBeGreaterThan(0)
    s = act(s, { type: 'adm_submit', early: false })
    expect(seasonOf(s)?.regularDue).toBe(18)
    s = ageUp(s)
    expect(seasonOf(s)?.list.every((a) => a.status !== 'submitted')).toBe(true)
    const yes = accepted(s)
    expect(yes.length).toBeGreaterThan(0)
    while (s.pending.length && s.pending[0].eventId !== 'after_high_school') s = choose(s, 0)
    expect(s.pending[0]?.eventId).toBe('after_high_school')
    const ev = EVENTS_BY_ID.after_high_school
    const idx = ev.choices!.findIndex((c) => c.label === 'Enroll at accepted school 1')
    expect(ev.choices![idx].hidden?.(s)).toBe(false)
    const school = yes[0].school
    const net = yes[0].aid!.net
    s = choose(s, idx)
    expect(s.pending[0]?.eventId).toBe('pick_major')
    s = choose(s, 0)
    if (s.pending[0]?.eventId?.startsWith('pick_major_')) s = choose(s, 0)
    if (s.pending[0]?.eventId === 'pay_tuition') s = choose(s, 2)
    expect(s.education.stage).toBe('university')
    expect(s.education.school).toBe(school)
    expect(s.education.tuition).toBe(net)
    expect(seasonOf(s)).toBeUndefined()
    expect(s.education.admits?.[0]).toContain(school)
  })

  it('an early decision acceptance is binding and withdraws the rest', () => {
    for (let seed = 1; seed < 40; seed++) {
      let s = senior(seed, 96, 1580)
      s = act(s, { type: 'adm_add', school: 'University of Iowa' })
      s = act(s, { type: 'adm_add', school: 'Northwestern University' })
      s = act(s, { type: 'adm_round', school: 'University of Iowa', round: 'ed' })
      s = act(s, { type: 'adm_submit', early: true })
      const sea = seasonOf(s)!
      if (!sea.bound) continue
      expect(sea.bound).toBe('University of Iowa')
      expect(sea.list.find((a) => a.school === 'Northwestern University')!.status).toBe('withdrawn')
      expect(accepted(s).map((a) => a.school)).toEqual(['University of Iowa'])
      return
    }
    throw new Error('never got in early')
  })

  it('transfer students can apply out and move', () => {
    let s = senior(21, 90, 1400)
    s.character.age = 19
    s.education = { ...s.education, stage: 'university', college: 'state', school: 'University of Iowa', yearsInStage: 1, degrees: ['high_school'], major: 'business' }
    s = act(s, { type: 'adm_add', school: 'Arizona State University' })
    expect(seasonOf(s)?.transfer).toBe(true)
    s = act(s, { type: 'adm_submit', early: false })
    s = ageUp(s)
    if (accepted(s).length) {
      s = act({ ...s, pending: [] }, { type: 'adm_enroll', school: 'Arizona State University' })
      expect(s.education.school).toBe('Arizona State University')
      expect(s.education.stage).toBe('university')
    }
  })
})

describe('kids applying to college', () => {
  it('a dream school, admissions help and a gift raise the odds; at 18 they get in somewhere', () => {
    let s = newGame({ seed: 8, firstName: 'Pat', gender: 'male' })
    s.character.age = 45
    s.money = 200_000_000
    s.family.push({ id: 'kid1', firstName: 'Sam', lastName: 'X', gender: 'female', age: 17, alive: true, relation: 'child', closeness: 80, kid: { school: 'private', grades: 93, allowance: 0, spoiled: 20, hobbies: [] } })
    s = act(s, { type: 'kid_college_plan', personId: 'kid1', dream: 'Yale University' })
    const before = kidOdds(s, s.family.find((r) => r.id === 'kid1')!, 'Yale University')
    s = act(s, { type: 'kid_college_plan', personId: 'kid1', help: 'boutique' })
    s = act(s, { type: 'kid_college_plan', personId: 'kid1', gift: { school: 'Yale University', amount: 25_000_000 } })
    const after = kidOdds(s, s.family.find((r) => r.id === 'kid1')!, 'Yale University')
    expect(after).toBeGreaterThan(before + 0.2)
    const k = s.family.find((r) => r.id === 'kid1')!
    k.age = 18
    kidCollegeTick(s, new Rng(5))
    expect(k.college).toBeTruthy()
  })

  it('paying for college charges the real price of the school they got into', () => {
    const s = newGame({ seed: 8, firstName: 'Pat', gender: 'male' })
    s.character.age = 45
    s.money = 2_000_000
    s.family.push({ id: 'kid2', firstName: 'Lee', lastName: 'X', gender: 'male', age: 18, alive: true, relation: 'child', closeness: 80, college: 'Yale University' })
    const k = s.family.find((r) => r.id === 'kid2')!
    const bill = collegeBill(s, k)!
    expect(bill).toBe(Math.round((stickerFor(s, infoOf('Yale University')) * 4) / 1000) * 1000)
    const after = act(s, { type: 'kid_college', personId: 'kid2' })
    expect(after.money).toBe(s.money - bill)
    expect(collegeBill(after, after.family.find((r) => r.id === 'kid2')!)).toBeNull()
    k.college = 'Springfield Community College'
    expect(collegeBill(s, k)).toBe(8_000)
    s.youth = { kids: [{ personId: 'kid3', y: { college: { name: 'Duke', tier: 'blue', strength: 80 } } }] } as unknown as GameState['youth']
    s.family.push({ id: 'kid3', firstName: 'Ash', lastName: 'X', gender: 'male', age: 16, alive: true, relation: 'child', closeness: 80, kid: { school: 'public', grades: 80, allowance: 0, spoiled: 20, hobbies: [] } })
    expect(kidPlanProblem(s, 'kid3')).toMatch(/^Committed to/)
    const k3 = s.family.find((r) => r.id === 'kid3')!
    k3.age = 18
    expect(collegeBill(s, k3)).toBeNull()
  })
})

describe('college sports', () => {
  const collegeAthlete = (skill: number): GameState => {
    const s = newGame({ seed: 9, firstName: 'Jo', gender: 'male' })
    s.character.age = 19
    s.education = { ...s.education, stage: 'university', college: 'state', school: 'Ohio State University', yearsInStage: 1, degrees: ['high_school'] }
    const y = newCareer(new Rng(2), 'football', 'Columbus')
    y.position = 'QB'
    y.college = { name: 'Ohio State', tier: 'blue', strength: 88 }
    s.athlete = { sport: 'football', skill, stage: 'college', seasons: 1, titles: 0, allStars: 0, mvps: 0, endorsements: 0, scholarship: true, youth: y }
    return s
  }

  it('the depth chart bar rises with the program', () => {
    expect(collegeRole(62, 'blue', 1)).toBe('rotation')
    expect(collegeRole(62, 'mid', 1)).toBe('starter')
    expect(collegeRole(90, 'blue', 1)).toBe('star')
    expect(collegeRole(30, 'power', 1)).toBe('bench')
  })

  it('a redshirt year keeps eligibility and adds a fifth year', () => {
    let s = collegeAthlete(60)
    s = act(s, { type: 'youth_redshirt' })
    expect(s.athlete!.youth!.redshirt).toBe('planned')
    s.athlete!.injured = undefined
    athleteTick(s, new Rng(4))
    expect(s.athlete!.youth!.redshirt).toBe('used')
    expect(s.athlete!.youth!.elig ?? 0).toBe(0)
    expect(s.education.extraYear).toBe(1)
    expect(s.athlete!.youth!.history[s.athlete!.youth!.history.length - 1].role).toBe('redshirt')
  })

  it('the transfer portal brings offers and a transfer moves your school', () => {
    const s = collegeAthlete(72)
    s.athlete!.youth!.history.push({ age: 18, level: 'college', team: 'Ohio State', finish: '', stats: '', awards: ['All-Conference'], starter: true })
    let found = false
    for (let seed = 1; seed < 20 && !found; seed++) {
      const out = enterPortal(s, new Rng(seed))!
      const g = structuredClone(s)
      out.apply!(g)
      if (!g.athlete!.youth!.offers!.length) continue
      found = true
      const target = g.athlete!.youth!.offers![0].school
      const t = commit(g, new Rng(1), target)!
      t.apply!(g)
      expect(sameSchool(g.education.school, target)).toBe(true)
      expect(g.athlete!.youth!.portal).toBeUndefined()
    }
    expect(found).toBe(true)
  })
})

describe('graduate school', () => {
  const grad = (seed = 5): GameState => {
    const s = newGame({ seed, firstName: 'Ana', gender: 'female' })
    s.character.age = 22
    s.education = { stage: null, grades: 92, yearsInStage: 0, degrees: ['high_school', 'bachelor'], major: 'biology', majors: ['biology'], college: 'state', school: 'University of Iowa' }
    s.stats.smarts = 90
    s.pending = []
    s.scheduled = []
    return s
  }

  it('applications use real schools, program rates and majors', () => {
    const s = grad()
    expect(programProblem(s, 'medicine')).toBeNull()
    s.education.majors = ['business']
    expect(programProblem(s, 'medicine')).toMatch(/major/)
    expect(gradRate('Harvard University', 'medicine')).toBeLessThan(5)
    expect(gradRate('Harvard University', 'law')).toBeGreaterThan(5)
  })

  it('apply, hear back, start a funded PhD, and finish with papers and a job offer', () => {
    let s = grad()
    for (const school of ['University of Iowa', 'Iowa State University', 'University of Kansas', 'University of Nebraska']) s = act(s, { type: 'adm_add', school, program: 'phd' })
    expect(seasonOf(s)?.grad).toBe(true)
    s = act(s, { type: 'adm_essay', help: 'self' })
    s = act(s, { type: 'adm_submit', early: false })
    s = ageUp(s)
    expect(accepted(s).length).toBeGreaterThan(0)
    while (s.pending.length && s.pending[0].eventId !== 'grad_decision') s = choose(s, 0)
    expect(s.pending[0]?.eventId).toBe('grad_decision')
    const idx = EVENTS_BY_ID.grad_decision.choices!.findIndex((c) => c.label === 'Enroll at accepted school 1')
    s = choose(s, idx)
    expect(s.education.stage).toBe('grad_school')
    expect(s.education.grad?.program).toBe('phd')
    expect(s.education.grad?.tuition).toBe(0)
    const money = s.money
    s = act(s, { type: 'grad_advisor', kind: 'rising' })
    for (let i = 0; i < 9 && s.education.stage === 'grad_school'; i++) {
      s = { ...s, pending: [], stats: { ...s.stats, smarts: 90, happiness: 80, health: 100 } }
      s = ageUp(s)
    }
    expect(s.education.stage).toBeNull()
    expect(s.education.degrees.includes('phd') || s.education.degrees.includes('masters')).toBe(true)
    expect(s.money).toBeGreaterThan(money)
    if (s.education.degrees.includes('phd')) {
      expect(s.education.grad?.offer).toBeTruthy()
      s = act({ ...s, pending: [] }, { type: 'grad_accept' })
      expect(['professor', 'scientist']).toContain(s.job?.careerId)
    }
  })

  it('law school: class rank in year one, then the degree', () => {
    let s = grad(7)
    s.education.stage = 'grad_school'
    s.education.gradProgram = 'law'
    s.education.grad = newGradLife(s, 'law', 'University of Iowa', 20_000)
    for (let i = 0; i < 3; i++) s = ageUp({ ...s, pending: [] })
    expect(s.education.grad!.rank).toBeGreaterThan(0)
    expect(s.education.degrees).toContain('law')
    expect(s.education.grad!.done).toBe(true)
  })
})

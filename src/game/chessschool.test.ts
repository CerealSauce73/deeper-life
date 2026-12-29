import { describe, expect, it } from 'vitest'
import { newGame } from './engine'
import { LIFE_EVENTS } from './lifeEvents'
import { Rng } from './rng'
import { applyToUniversity, startUniversity } from './school'
import { schoolFor } from './schoolnames'
import { chessCollegeYear, commit, joinChessTeam, newCareer, offerLabel, openOffer } from './youth'
import type { GameState } from './types'

const chessPro = (seed: number, skill: number): GameState => {
  const s = newGame({ seed, firstName: 'Dana', gender: 'female' })
  s.athlete = { sport: 'chess', skill, stage: 'pro', seasons: 0, titles: 0, allStars: 0, mvps: 0, endorsements: 0, youth: newCareer(new Rng(3), 'chess', 'Austin') }
  return s
}

describe('college names', () => {
  it('applications name a real school', () => {
    const s = newGame({ seed: 5, firstName: 'Ana', gender: 'female' })
    s.character.age = 18
    s.education.degrees.push('high_school')
    const o = applyToUniversity(s, new Rng(1), 'elite')!
    expect(o.text).not.toMatch(/elite university/i)
    expect(o.text).toContain(schoolFor(s, 'elite'))
    const ev = LIFE_EVENTS.find((e) => e.id === 'after_high_school')!
    const shown = ev.choices!.filter((c) => !c.hidden?.(s)).map((c) => c.text?.(s) ?? c.label)
    expect(shown.some((l) => /elite university/i.test(l))).toBe(false)
    s.flags.college_offer = 'state'
    s.flags.college_school = 'Ohio State University'
    startUniversity(s, 'business')
    expect(s.education.school).toBe('Ohio State University')
  })
})

describe('chess scholarships', () => {
  it('a 2450+ chess pro gets offers from the top programs and can sign one after high school', () => {
    const s = chessPro(7, 92)
    s.character.age = 17
    chessCollegeYear(s, new Rng(2), 70)
    const schools = s.athlete!.youth!.offers!.map((o) => o.school)
    expect(schools).toEqual(expect.arrayContaining(['Saint Louis University', 'Webster University', 'UT Rio Grande Valley']))
    s.character.age = 18
    s.education.degrees.push('high_school')
    expect(openOffer(s, 0)).toBeTruthy()
    expect(offerLabel(s, 0)).toContain('chess scholarship')
    const ev = LIFE_EVENTS.find((e) => e.id === 'after_high_school')!
    const sign = ev.choices!.find((c) => c.label === 'Sign scholarship offer 1')!.resolve(s, new Rng(4))
    sign.apply!(s)
    expect(s.flags.college_school).toBe(s.athlete!.youth!.college!.name)
    const major = LIFE_EVENTS.find((e) => e.id === 'pick_major_business')!.choices![0].resolve(s, new Rng(1))
    major.apply!(s)
    expect(s.education.tuitionPlan).toBe('scholarship')
    expect(s.athlete!.stage).toBe('pro')
    const r = chessCollegeYear(s, new Rng(5), 70)
    expect(r.line?.level).toBe('college')
  })

  it('a pro already enrolled can join the team and transfer to a program on scholarship', () => {
    const s = chessPro(9, 90)
    s.character.age = 19
    s.education.degrees.push('high_school')
    s.education.stage = 'university'
    s.education.college = 'state'
    s.education.school = 'Ohio State University'
    s.education.tuitionPlan = 'loans'
    joinChessTeam(s, new Rng(1))!.apply!(s)
    expect(s.athlete!.youth!.college!.name).toBe('Ohio State University')
    chessCollegeYear(s, new Rng(2), 70)
    const best = s.athlete!.youth!.offers![0]
    expect(best.tier).toBe('blue')
    commit(s, new Rng(3), best.school)!.apply!(s)
    expect(s.education.school).toBe(best.school)
    expect(s.education.tuitionPlan).toBe('scholarship')
  })

  it('weak players get no chess offers', () => {
    const s = chessPro(11, 40)
    s.character.age = 17
    chessCollegeYear(s, new Rng(2), 50)
    expect(s.athlete!.youth!.offers ?? []).toHaveLength(0)
  })

  it('an older save with no school name can join, and hears from programs right away', () => {
    const s = chessPro(13, 90)
    s.character.age = 20
    s.education.degrees.push('high_school')
    s.education.stage = 'university'
    s.education.college = 'state'
    joinChessTeam(s, new Rng(1))!.apply!(s)
    expect(s.education.school).toBeTruthy()
    expect(s.athlete!.youth!.college!.name).toBe(s.education.school)
    expect((s.athlete!.youth!.offers ?? []).length).toBeGreaterThan(0)
  })

  it('grad students can play college chess', () => {
    const s = chessPro(15, 88)
    s.character.age = 23
    s.education.degrees.push('high_school', 'bachelor')
    s.education.stage = 'grad_school'
    s.education.school = 'Webster University'
    joinChessTeam(s, new Rng(1))!.apply!(s)
    expect(s.athlete!.youth!.college!.tier).toBe('blue')
    expect(chessCollegeYear(s, new Rng(2), 70).line?.level).toBe('college')
  })
})

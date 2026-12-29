import { describe, expect, it } from 'vitest'
import { newGame } from './engine'
import { LIFE_EVENTS } from './lifeEvents'
import { Rng } from './rng'
import { applyToUniversity } from './school'
import { newCareer } from './youth'

describe('committed recruits', () => {
  it('get in and have tuition covered without the scholarship gamble', () => {
    const s = newGame({ seed: 21, firstName: 'Cam', gender: 'male' })
    s.character.age = 18
    s.education.degrees.push('high_school')
    s.education.grades = 20
    s.athlete = { sport: 'football', skill: 75, stage: 'school', seasons: 0, titles: 0, allStars: 0, mvps: 0, endorsements: 0, youth: newCareer(new Rng(3), 'football', 'Austin'), scholarship: true }
    s.athlete.youth!.college = { name: 'Alabama', tier: 'blue', strength: 90 }
    for (let i = 0; i < 20; i++) {
      const o = applyToUniversity(s, new Rng(i), 'elite')!
      expect(o.tone).toBe('good')
      expect(o.next).toBe('pick_major')
    }
    applyToUniversity(s, new Rng(1), 'state')!.apply!(s)
    const major = LIFE_EVENTS.find((e) => e.id === 'pick_major_business')!.choices![0]
    const out = major.resolve(s, new Rng(1))
    expect(out.next).toBeUndefined()
    out.apply!(s)
    expect(s.education.stage).toBe('university')
    expect(s.education.tuitionPlan).toBe('scholarship')
    expect(s.athlete.stage).toBe('college')
  })
})

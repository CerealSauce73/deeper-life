import { expect, it } from 'vitest'
import { ageUp, newGame } from './engine'
import { hasMajor, heldMajors, startUniversity } from './school'
it('second bachelor', () => {
  let s = newGame({ seed: 3, firstName: 'A', gender: 'male' })
  s.character.age = 26
  s.education.degrees = ['high_school', 'bachelor']
  s.education.major = 'business'
  s.education.stage = null
  s.flags.college_offer = 'state'
  startUniversity(s, 'computer_science')
  expect(s.education.yearsInStage).toBe(2)
  expect(heldMajors(s)).toEqual(['business'])
  for (let i = 0; i < 3 && s.education.stage; i++) {
    s.education.grades = 90
    s = { ...ageUp({ ...s, pending: [] }), pending: [] }
  }
  expect(s.education.stage).toBeNull()
  expect(hasMajor(s, 'computer_science')).toBe(true)
  expect(hasMajor(s, 'business')).toBe(true)
  expect(s.education.degrees.filter((d) => d === 'bachelor').length).toBe(1)
})

import { describe, expect, it } from 'vitest'
import { newGame } from './engine'
import { CAREERS, missingRequirement } from './careers'

describe('chess pros can work', () => {
  it('a pro chess player can take a full-time job; a pro footballer cannot', () => {
    const s = newGame({ seed: 4, firstName: 'Ann', gender: 'female' })
    s.character.age = 30
    const c = { ...CAREERS.find((x) => !x.partTime)!, degree: undefined, majors: undefined, license: undefined, minStats: undefined, minAge: 18 } as (typeof CAREERS)[number]
    s.athlete = { sport: 'chess', skill: 80, stage: 'pro', seasons: 3 } as never
    expect(missingRequirement(s, c)).not.toBe('Playing pro sports')
    s.athlete = { sport: 'football', skill: 80, stage: 'pro', seasons: 3 } as never
    expect(missingRequirement(s, c)).toBe('Playing pro sports')
  })
})

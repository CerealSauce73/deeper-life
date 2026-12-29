import { describe, expect, it } from 'vitest'
import { act, newGame } from './engine'
import { nameIdea, type NameKind } from './nameIdeas'
import { businessNameIdea } from './bizNames'

describe('renaming and name ideas', () => {
  it('renames a company you control', () => {
    let s = newGame({ seed: 3, firstName: 'Ana', gender: 'female' })
    s.character.age = 30
    s.money = 1e7
    s = act(s, { type: 'start_business', bizType: 'restaurant', structure: 'llc', name: 'Old Name' })
    const id = s.businesses[0].id
    s = act(s, { type: 'rename', kind: 'business', id, name: '  Brand   New Co ' })
    expect(s.businesses[0].name).toBe('Brand New Co')
  })

  it('has lots of different ideas for each kind', () => {
    let seed = 1
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (const k of ['venue', 'team', 'nonprofit', 'pet', 'horse', 'plane', 'program', 'league', 'holding', 'golf_club', 'yacht'] as NameKind[]) {
      const set = new Set(Array.from({ length: 200 }, () => nameIdea(k, { last: 'Silva', city: 'Miami' }, rand)))
      expect(set.size).toBeGreaterThan(40)
      for (const n of set) expect(n).not.toMatch(/[{}]/)
    }
    const cos = new Set(Array.from({ length: 200 }, () => businessNameIdea('tech_startup', 'Silva', 'Miami', rand)))
    expect(cos.size).toBeGreaterThan(100)
  })
})

import { describe, expect, it } from 'vitest'
import { nameIdea, randomFirst, randomLast, type NameKind } from './nameIdeas'

describe('name ideas', () => {
  it('gives a clean name for every kind', () => {
    const kinds: [NameKind, string | undefined][] = [
      ['golf_club', undefined],
      ['golf_group', undefined],
      ['realty', undefined],
      ['wine_group', undefined],
      ['wine_label', 'France'],
      ['wine_label', 'Italy'],
      ['wine_label', 'California'],
      ['casino', undefined],
      ['museum', undefined],
      ['outlet', 'streaming'],
      ['outlet', 'newspaper'],
      ['company', 'restaurant'],
    ]
    for (const [k, extra] of kinds)
      for (let i = 0; i < 30; i++) {
        const n = nameIdea(k, { last: 'Silva', city: 'Tampa', extra })
        expect(n.length).toBeGreaterThan(2)
        expect(n.length).toBeLessThanOrEqual(40)
        expect(n).not.toMatch(/[{}]|\s{2}/)
      }
    expect(randomFirst('female').length).toBeGreaterThan(1)
    expect(randomLast().length).toBeGreaterThan(1)
  })
})

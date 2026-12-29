import { describe, expect, it } from 'vitest'
import { BUSINESSES } from './business'
import { businessNameIdea } from './bizNames'
import { Rng } from './rng'
import type { BusinessType } from './types'

describe('business name ideas', () => {
  it('gives every business type varied names that fit the name box', () => {
    const rng = new Rng(3)
    for (const type of Object.keys(BUSINESSES) as BusinessType[]) {
      const names = new Set(Array.from({ length: 20 }, () => businessNameIdea(type, 'Rossi', 'Boston', () => rng.next())))
      expect(names.size, type).toBeGreaterThan(5)
      for (const n of names) {
        expect(n.length).toBeLessThanOrEqual(30)
        expect(n).not.toMatch(/[{}]/)
      }
    }
  })
})

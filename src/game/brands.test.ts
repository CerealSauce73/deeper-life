import { describe, expect, it } from 'vitest'
import { LUXURY, salesTerms } from './luxury'

describe('luxury brands', () => {
  it('has a deep catalog of watches and jewelry from many makers', () => {
    const of = (cat: string) => Object.values(LUXURY).filter((d) => d.category === cat)
    expect(of('watch').length).toBeGreaterThanOrEqual(40)
    expect(of('jewelry').length).toBeGreaterThanOrEqual(25)
    expect(new Set(of('watch').map((d) => d.make)).size).toBeGreaterThanOrEqual(15)
    expect(new Set(of('jewelry').map((d) => d.make)).size).toBeGreaterThanOrEqual(12)
    for (const kind of Object.keys(LUXURY)) expect(salesTerms(kind)).toBeTruthy()
  })
})

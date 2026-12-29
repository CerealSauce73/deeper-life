import { describe, expect, it } from 'vitest'
import { ageUp, newGame } from './engine'
import { decodeShared, encodeShared } from './sharedjson'

describe('shared JSON for saves', () => {
  it('round-trips exactly and stores shared pieces once', () => {
    const shared = { big: 'x'.repeat(1000) }
    const v = { a: [shared, shared, { n: 1, u: undefined, f: NaN }], b: shared, c: null, d: [undefined, 2] }
    const enc = encodeShared(v)
    expect(JSON.stringify(decodeShared(JSON.parse(JSON.stringify(enc))))).toBe(JSON.stringify(v))
    expect(JSON.stringify(enc).length).toBeLessThan(1300)
    const back = decodeShared(JSON.parse(JSON.stringify(enc))) as typeof v
    expect(back.a[0]).toBe(back.b)
    expect(decodeShared({ plain: 1 })).toEqual({ plain: 1 })
  })

  it('a played life with Age Down years round-trips and shrinks', () => {
    let s = newGame({ seed: 5, firstName: 'Sam', gender: 'male' })
    s.character.age = 30
    for (let i = 0; i < 8; i++) {
      const n = ageUp({ ...s, pending: [] })
      s = { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
    }
    const plain = JSON.stringify({ state: s })
    const packed = JSON.stringify(encodeShared({ state: s }))
    expect(JSON.stringify(decodeShared(JSON.parse(packed)))).toBe(plain)
    expect(packed.length).toBeLessThan(plain.length)
  })
})

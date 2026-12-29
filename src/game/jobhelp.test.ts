import { describe, expect, it } from 'vitest'
import { act, newGame } from './engine'
import { clout, findWorkOdds } from './jobhelp'
import { interactionsFor } from './relationships'
import type { GameState, Relative } from './types'

function withFriend(): { s: GameState; f: Relative } {
  const s = newGame({ seed: 21, firstName: 'Test', gender: 'female' })
  s.character.age = 35
  s.pending = []
  const f: Relative = { id: 'pal', firstName: 'Dana', lastName: 'Lee', gender: 'female', age: 34, alive: true, relation: 'friend', closeness: 60, life: {} }
  s.family.push(f)
  return { s, f }
}

describe('helping people find work', () => {
  it('is offered for friends and family out of work', () => {
    const { s, f } = withFriend()
    expect(interactionsFor(s, f)).toContain('find_work')
    f.life = { job: 'Cashier' }
    expect(interactionsFor(s, f)).not.toContain('find_work')
  })

  it('works better the more pull you have, and gets them hired', () => {
    const { s } = withFriend()
    const low = findWorkOdds(s)
    s.renown.fame = 90
    expect(clout(s)).toBeGreaterThan(0.2)
    expect(findWorkOdds(s)).toBeGreaterThan(low)
    let hired = false
    for (let seed = 0; seed < 20 && !hired; seed++) {
      const t = withFriend().s
      t.renown.fame = 90
      t.rngState = seed + 1
      const n = act(t, { type: 'interact', personId: 'pal', kind: 'find_work' })
      hired = !!n.family.find((r) => r.id === 'pal')!.life?.job
    }
    expect(hired).toBe(true)
  })
})

import { describe, expect, it } from 'vitest'
import { buildCost, cellarOf, spiritsOf, spiritsTotals } from './distilleries'
import { act, ageUp, newGame } from './engine'
import { holdingOf } from './holdings'
import { migrate } from './migrate'
import { nameIdea } from './nameIdeas'
import type { GameState } from './types'

function rich(money = 2e9): GameState {
  const s = newGame({ seed: 13, firstName: 'Test', gender: 'male', city: 'us/fl/tampa' })
  s.character.age = 40
  s.log = []
  s.pending = []
  s.money = money
  return s
}
const year = (s: GameState) => {
  s = ageUp(s)
  s.pending = []
  s.actionsThisYear = []
  return s
}
const dist = (s: GameState) => spiritsOf(s).distilleries[0]

describe('distilleries', () => {
  it('builds a gin distillery that sells from its first year open', () => {
    let s = rich()
    const b = { spirit: 'gin', place: 0, size: 'craft', name: 'Test Gin' } as const
    const cost = buildCost(s, b)
    s = act(s, { type: 'dist_build', ...b })
    expect(s.money).toBe(2e9 - cost)
    expect(dist(s).yearsLeft).toBe(1)
    s = year(s)
    s = year(s)
    expect(dist(s).releases.length).toBeGreaterThan(0)
    expect(dist(s).books!.revenue).toBeGreaterThan(0)
  })

  it('ages bourbon in barrels and bottles each lot when it is old enough', () => {
    let s = rich()
    s = act(s, { type: 'dist_build', spirit: 'bourbon', place: 0, size: 'craft', name: '' })
    const id = dist(s).id
    s = year(s)
    s = act(s, { type: 'dist_set', id, set: { plan: [0.5, 0.5, 0, 0] } })
    for (let i = 0; i < 4; i++) s = year(s)
    expect(dist(s).releases.length).toBe(0)
    expect(cellarOf(s, dist(s))[0].cases).toBeGreaterThan(0)
    s = year(s)
    expect(dist(s).releases.some((r) => r.expr === 0)).toBe(true)
    expect(dist(s).releases.some((r) => r.expr === 1)).toBe(false)
  })

  it('buys aged barrels to sell right away and takes cases home', () => {
    let s = rich()
    s = act(s, { type: 'dist_build', spirit: 'scotch', place: 0, size: 'regional', name: 'Glentest' })
    const id = dist(s).id
    s = year(s)
    s = year(s)
    s = act(s, { type: 'dist_source', id, expr: 1, cases: 5_000 })
    expect(dist(s).lots.some((l) => l.sourced)).toBe(true)
    s = year(s)
    const r = dist(s).releases.find((x) => x.expr === 1)!
    expect(r.cases).toBeGreaterThan(4000)
    if (dist(s).unsold[1] > 0) {
      s = act(s, { type: 'dist_cellar', id, expr: 1, cases: 2 })
      expect(s.lifestyle.items.some((i) => i.kind === 'own_spirit')).toBe(true)
    }
  })

  it('rejects a split that does not add up', () => {
    let s = rich()
    s = act(s, { type: 'dist_build', spirit: 'rum', place: 0, size: 'craft', name: '' })
    const id = dist(s).id
    const before = dist(s).plan
    s = act(s, { type: 'dist_set', id, set: { plan: [0.5, 0.5, 0.5, 0] } })
    expect(dist(s).plan).toEqual(before)
  })

  it('moves distilleries under a spirits company and survives a save', () => {
    let s = rich()
    s = act(s, { type: 'dist_build', spirit: 'vodka', place: 0, size: 'craft', name: '' })
    s = act(s, { type: 'dist_build', spirit: 'tequila', place: 0, size: 'craft', name: '' })
    s = act(s, { type: 'hold_form', kind: 'spirits', name: 'Test Spirits' })
    s = act(s, { type: 'hold_move', kind: 'spirits' })
    expect(holdingOf(s, 'spirits')?.name).toBe('Test Spirits')
    expect(spiritsOf(s).distilleries.every((d) => d.held)).toBe(true)
    s = year(s)
    s = year(s)
    expect(spiritsTotals(s).count).toBe(2)
    expect(migrate(JSON.parse(JSON.stringify(s)))!.spirits?.distilleries.length).toBe(2)
  })

  it('names distilleries the way each spirit does', () => {
    for (const sp of ['bourbon', 'scotch', 'tequila', 'cognac']) expect(nameIdea('distillery', { last: 'Lopez', city: 'Tampa', extra: sp }).length).toBeGreaterThan(2)
  })
})

describe('default plans', () => {
  it('add up to exactly 100%', async () => {
    const { defaultPlan, SPIRIT_IDS } = await import('./distilleries')
    for (const sp of SPIRIT_IDS) expect(Math.round(defaultPlan(sp).reduce((a, b) => a + b, 0) * 100)).toBe(100)
  })
})

import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { LUXURY } from './luxury'
import { syncProducts } from './world'
import { builds, kindOf, quoteYacht, unregisterAll } from './yachtyard'
import type { GameState } from './types'

function rich(): GameState {
  const s = newGame({ seed: 11, firstName: 'Test', gender: 'male', city: 'us/fl/tampa' })
  s.character.age = 40
  s.log = []
  s.pending = []
  s.money = 5e9
  return s
}
const year = (s: GameState) => {
  s = ageUp(s)
  s.pending = []
  s.actionsThisYear = []
  return s
}

describe('custom yachts', () => {
  it('prices big custom builds like the real ones', () => {
    const q100 = quoteYacht({ name: 'A', yard: 'lurssen', meters: 100, designer: 'house', features: [] })
    const q180 = quoteYacht({ name: 'A', yard: 'lurssen', meters: 180, designer: 'house', features: [] })
    expect(q100.price).toBeGreaterThan(200e6)
    expect(q100.price).toBeLessThan(400e6)
    expect(q180.price).toBeGreaterThan(800e6)
    expect(q180.years).toBeGreaterThan(q100.years)
  })

  it('commissions, pays in stages and delivers a yacht that joins the fleet', () => {
    let s = rich()
    const plan = { name: 'Halcyon', yard: 'feadship', meters: 80, designer: 'winch', features: ['helipad', 'beach_club', 'submarine'] } as const
    const q = quoteYacht({ ...plan, features: [...plan.features] })
    s = act(s, { type: 'yacht_commission', ...plan, features: [...plan.features] })
    expect(s.money).toBe(5e9 - q.deposit)
    const b = builds(s)[0]
    expect(LUXURY[kindOf(b)].category).toBe('boat')
    for (let i = 0; i < 15 && builds(s)[0].yearsLeft; i++) s = year(s)
    const done = builds(s)[0]
    expect(done.yearsLeft).toBe(0)
    expect(done.paid).toBe(done.price)
    const item = s.lifestyle.items.find((i) => i.kind === kindOf(done))!
    expect(item.name).toContain('Halcyon')
    expect(LUXURY[item.kind].specs).toContain('ft')
    expect(LUXURY[item.kind].crew).toBeGreaterThan(0)
  })

  it('survives a save and reload', () => {
    let s = rich()
    s = act(s, { type: 'yacht_commission', name: 'Polaris', yard: 'lurssen', meters: 190, designer: 'oino', features: ['helipad', 'two_helipads'] })
    const kind = kindOf(builds(s)[0])
    unregisterAll()
    expect(LUXURY[kind]).toBeUndefined()
    const back = JSON.parse(JSON.stringify(s)) as GameState
    syncProducts(back)
    expect(LUXURY[kind].name).toContain('Polaris')
    expect(LUXURY[kind].blurb).toContain('largest private yacht')
  })
})

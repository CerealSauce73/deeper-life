import { describe, expect, it } from 'vitest'
import { f1Honors, type SportsWorld } from './sportsworld'

describe('F1 past champions', () => {
  it('lists the real champions before the game began, then the game’s own', () => {
    const w = { history: { 'f1:World Constructors’ Championship': [{ year: 2027, champion: 'Ferrari' }] } } as unknown as SportsWorld
    const list = f1Honors(w, 'World Constructors’ Championship', 2028)
    expect(list[0]).toMatchObject({ year: 2027, champion: 'Ferrari' })
    expect(list[1]).toMatchObject({ year: 2025, champion: 'McLaren' })
    expect(f1Honors(w, 'World Drivers’ Championship', 2026)[0]).toMatchObject({ year: 2025, champion: 'Lando Norris' })
  })
})

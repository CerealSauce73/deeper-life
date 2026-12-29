import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { kpis } from './industry'
import type { BusinessType, GameState } from './types'

const quiet = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
}

const SEED = 21
const TYPES: BusinessType[] = ['insurance', 'logistics', 'oil_gas', 'game_studio', 'automaker', 'telecom', 'brewery', 'defense']

describe('new business types', () => {
  for (const type of TYPES)
    it(`${type} starts, runs ten years and stays sane`, () => {
      let s = newGame({ seed: SEED, firstName: 'Kai', gender: 'male' })
      s.character.age = 35
      s.money = 1e9
      s.education.degrees = ['high_school', 'bachelor', 'mba']
      s.education.major = 'engineering'
      s = act(s, { type: 'start_business', bizType: type, structure: 'llc', name: `Test ${type}` })
      expect(s.businesses).toHaveLength(1)
      const id = s.businesses[0].id
      const margins: number[] = []
      for (let i = 0; i < 10; i++) {
        s = quiet(s)
        const b = s.businesses.find((x) => x.id === id)
        if (!b) break
        expect(Number.isFinite(b.lastYear.revenue)).toBe(true)
        expect(Number.isFinite(b.cash)).toBe(true)
        if (b.lastYear.revenue) margins.push(b.lastYear.profit / b.lastYear.revenue)
        for (const k of kpis(s, b)) expect(String(k.value)).not.toMatch(/NaN|Infinity/)
      }
      expect(margins.length).toBeGreaterThan(0)
      const avg = margins.reduce((a, b) => a + b, 0) / margins.length
      console.log(type, 'avg margin', avg.toFixed(3), 'last rev', s.businesses.find((x) => x.id === id)?.lastYear.revenue)
      expect(avg).toBeGreaterThan(-0.5)
      expect(avg).toBeLessThan(0.6)
    })
})

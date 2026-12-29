import { describe, expect, it } from 'vitest'
import { act, newGame } from './engine'
import { approachOdds, approachProblem, approachStakes, attachment, marketOf, offerPrice, ownedReal, sportsOf } from './sports'
import { STAFF, relief } from './luxury'
import { TYPICAL_CITY } from './places'
import type { GameState } from './types'

function mogul(): GameState {
  const s = newGame({ seed: 9, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = 45
  s.log = []
  s.pending = []
  s.money = 100_000_000_000
  return s
}
const TEAM = 'dallas-cowboys'

describe('chief of staff', () => {
  it('every staff role explains its duties and what it does in the game', () => {
    for (const d of Object.values(STAFF)) {
      expect(d.duties.length).toBeGreaterThan(1)
      expect(d.effect.length).toBeGreaterThan(5)
    }
  })

  it('is needed to approach owners, and takes strain off', () => {
    let s = mogul()
    const ask = approachStakes(s, TEAM).find((x) => x.control)!
    expect(approachProblem(s, TEAM, ask.stake, true)).toMatch(/chief of staff/)
    const before = relief(s)
    s = act(s, { type: 'hire_staff', role: 'chief_of_staff' })
    expect(relief(s)).toBe(before + 3)
    expect(approachProblem(s, TEAM, ask.stake, true)).toBeNull()
    expect(approachProblem(s, 'green-bay-packers', 0.3, true)).toMatch(/fans/)
  })

  it('bigger premiums raise the odds, control is harder than a partner slice', () => {
    const lo = approachOdds(TEAM, true, 0, 50)
    const hi = approachOdds(TEAM, true, 0.5, 50)
    expect(hi.yes).toBeGreaterThan(lo.yes)
    expect(approachOdds(TEAM, false, 0.15, 50).yes).toBeGreaterThan(approachOdds(TEAM, true, 0.15, 50).yes)
    expect(attachment(TEAM)).toBeGreaterThanOrEqual(0)
  })

  it('a yes or a counter puts a private deal on the table you can close; once a year per team', () => {
    let deals = 0
    let refusals = 0
    for (let seed = 0; seed < 40; seed++) {
      let s = mogul()
      s.rngState = seed * 7919 + 1
      s = act(s, { type: 'hire_staff', role: 'chief_of_staff' })
      const ask = approachStakes(s, TEAM).find((x) => x.control && x.stake === 1)!
      s = act(s, { type: 'team_approach', teamId: TEAM, stake: ask.stake, control: true, premium: 0.5 })
      expect(sportsOf(s).approached?.[TEAM]).toBeDefined()
      expect(approachProblem(s, TEAM, ask.stake, true)).not.toBeNull()
      const e = marketOf(s)[TEAM]
      if (!e.deal) {
        refusals++
        continue
      }
      deals++
      expect(e.price!).toBeGreaterThanOrEqual(offerPrice(e.value, 1, true) * 1.5 - 1e5)
      if (e.deal === 'counter') s = act(s, { type: 'team_haggle', teamId: TEAM })
      const now = marketOf(s)[TEAM]
      if (!now.offer) continue
      const cash = s.money
      s = act(s, { type: 'buy_team', teamId: TEAM, stake: now.offer.stake })
      expect(ownedReal(s, TEAM)?.control).toBe(true)
      expect(cash - s.money).toBe(now.price)
    }
    expect(deals).toBeGreaterThan(0)
    expect(refusals).toBeGreaterThan(0)
  })
})

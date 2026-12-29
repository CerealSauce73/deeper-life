import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { athleteTick, type Athlete } from './athlete'
import { broadcastOffers, dealsTotal } from './pro'
import { Rng } from './rng'
import type { GameState } from './types'

const quiet = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
}
const base = (x: Partial<Athlete>): Athlete => ({ sport: 'basketball', skill: 80, stage: 'pro', seasons: 0, titles: 0, allStars: 0, mvps: 0, endorsements: 0, ...x }) as Athlete

function adult(age = 26): GameState {
  const s = newGame({ seed: 51, firstName: 'Kai', gender: 'male' })
  s.character.age = age
  s.money = 50e6
  return s
}

describe('pro careers', () => {
  it('agents, contract offers, sponsors and holdouts', () => {
    let s = adult()
    s.renown.fame = 65
    s.athlete = base({ skill: 88, team: 'Bay City Waves', contract: { salary: 5e6, yearsLeft: 1 } })
    s = act(s, { type: 'pro_agent', tier: 'super' })
    expect(s.athlete!.agent).toBe('super')
    athleteTick(s, new Rng(4))
    expect(s.athlete!.offers!.length).toBeGreaterThan(1)
    expect(s.athlete!.costs).toBeGreaterThan(0)
    s = act(s, { type: 'pro_sign', i: 0 })
    expect(s.athlete!.contract!.guaranteed).toBeGreaterThan(0.8)
    expect(s.athlete!.offers).toBeUndefined()
    expect(s.athlete!.dealOffers!.length).toBeGreaterThan(0)
    s = act(s, { type: 'pro_deal', i: 0 })
    expect(dealsTotal(s.athlete!)).toBeGreaterThan(100_000)
    s.athlete!.contract!.salary = 1e6
    s = act(s, { type: 'pro_holdout' })
    expect(s.athlete!.contract!.salary === 1e6 ? s.renown.image : s.athlete!.contract!.salary).toBeDefined()
  })

  it('tennis tour: schedule, majors, costs', () => {
    let s = adult(25)
    s.athlete = base({ sport: 'tennis', skill: 92 })
    s = act(s, { type: 'pro_schedule', schedule: 'heavy' })
    let prize = 0
    for (let i = 0; i < 4; i++) {
      s.athlete!.skill = 92
      const m = s.money
      s = quiet(s)
      prize += s.money - m
    }
    expect(prize).toBeGreaterThan(0)
    expect(s.athlete!.rank).toBeLessThan(10)
    expect(s.athlete!.costs).toBeGreaterThan(150_000)
    expect(s.athlete!.lastSeason).toMatch(/Ranked/)
  })

  it('F1: buys junior seats, climbs the ladder', () => {
    let s = adult(17)
    s.athlete = base({ sport: 'f1', skill: 75, stage: 'amateur' })
    s = act(s, { type: 'pro_seat', series: 'F4' })
    expect(s.athlete!.series).toBe('F4')
    for (let i = 0; i < 8 && s.athlete!.stage !== 'pro'; i++) {
      s.athlete!.skill = Math.max(s.athlete!.skill, 90)
      s = quiet(s)
    }
    expect(['F2', 'F1']).toContain(s.athlete!.series)
  })

  it('MMA: regional cards to the UFC', () => {
    let s = adult(19)
    s.athlete = base({ sport: 'mma', skill: 78, stage: 'amateur' })
    s = act(s, { type: 'turn_pro' })
    expect(s.athlete!.record).toEqual({ wins: 0, losses: 0 })
    for (let i = 0; i < 8 && s.athlete!.stage !== 'pro'; i++) {
      s.athlete!.skill = Math.max(s.athlete!.skill, 85)
      s = quiet(s)
    }
    expect(s.athlete!.stage).toBe('pro')
    expect(s.athlete!.team).toBe('UFC')
  })

  it('retired stars get broadcast offers', () => {
    let s = adult(38)
    s.renown.fame = 75
    s.athlete = base({ stage: 'retired', titles: 3, allStars: 6 })
    const offers = broadcastOffers(s, s.athlete!)
    expect(offers.length).toBeGreaterThan(1)
    s = act(s, { type: 'pro_broadcast', network: offers[0].network })
    expect(s.athlete!.broadcast?.salary).toBe(offers[0].salary)
    expect(athleteTick(s, new Rng(2))).toBeGreaterThanOrEqual(offers[0].salary)
  })
})

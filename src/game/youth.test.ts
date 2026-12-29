import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { Rng } from './rng'
import { elo, kidSportOf, nationalRank, newCareer, recruitScore, starsFor, youthOf } from './youth'
import type { GameState, Relative } from './types'

const quiet = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
}

describe('youth sports', () => {
  it('ranks recruits the way the services do', () => {
    expect(starsFor(nationalRank(recruitScore(92, 17, 4)))).toBe(5)
    expect(starsFor(nationalRank(recruitScore(70, 17, 2)))).toBeGreaterThanOrEqual(3)
    expect(starsFor(nationalRank(recruitScore(40, 17, 0)))).toBe(0)
    expect(elo(85)).toBe(2500)
  })

  it('plays seasons through middle school and high school, earns awards, stars and offers', () => {
    let s = newGame({ seed: 12, firstName: 'Jay', gender: 'male' })
    for (let i = 0; i < 12; i++) s = quiet(s)
    expect(s.character.age).toBe(12)
    s.athlete = { sport: 'basketball', skill: 60, stage: 'school', seasons: 0, titles: 0, allStars: 0, mvps: 0, endorsements: 0, youth: newCareer(new Rng(3), 'basketball', 'Austin') }
    s = act(s, { type: 'youth_position', position: 'PG' })
    expect(s.athlete!.youth!.position).toBe('PG')
    for (let i = 0; i < 5; i++) {
      s.athlete!.skill = Math.max(s.athlete!.skill, 70 + i * 4)
      s = quiet(s)
    }
    const y = s.athlete!.youth!
    expect(y.history.length).toBeGreaterThanOrEqual(5)
    expect(y.history.some((h) => h.level === 'middle')).toBe(true)
    expect(y.history.some((h) => h.level === 'varsity')).toBe(true)
    expect(y.history[y.history.length - 1].stats).toMatch(/points/)
    expect(y.awards.length).toBeGreaterThan(0)
    expect(y.stars).toBeGreaterThanOrEqual(4)
    expect(y.offers!.length).toBeGreaterThan(2)
    s = act(s, { type: 'youth_commit', school: y.offers![0].school })
    expect(s.athlete!.youth!.college?.name).toBe(y.offers![0].school)
    expect(s.athlete!.scholarship).toBe(true)
  })

  it('chess players climb from CM to GM with norms', () => {
    let s = newGame({ seed: 13, firstName: 'Bea', gender: 'female' })
    s.character.age = 19
    s.athlete = { sport: 'chess', skill: 80, stage: 'amateur', seasons: 0, titles: 0, allStars: 0, mvps: 0, endorsements: 0 }
    for (let i = 0; i < 10; i++) {
      s.athlete!.skill = Math.max(s.athlete!.skill, 88)
      s = quiet(s)
    }
    expect(s.athlete!.chessTitle).toBe('GM')
  })
})

describe('your kids and youth giving', () => {
  it('pays for coaches and clubs, boosts the program, runs a club and a league', () => {
    let s = newGame({ seed: 14, firstName: 'Rich', gender: 'male' })
    s.character.age = 40
    s.money = 500e6
    const kid = { id: 'k1', relation: 'child', firstName: 'Max', lastName: 'Test', gender: 'male', age: 8, alive: true, closeness: 70, drive: 80 } as Relative
    s.family.push(kid)
    s = act(s, { type: 'kid_sport', personId: 'k1', sport: 'football' })
    expect(kidSportOf(s, 'k1')?.sport).toBe('football')
    s = act(s, { type: 'kid_set', personId: 'k1', coach: 'legend' })
    s = act(s, { type: 'youth_found_club', sport: 'football', name: '' })
    s = act(s, { type: 'youth_league', on: true })
    expect(youthOf(s).giving.clubs).toHaveLength(1)
    const m = s.money
    s = quiet(s)
    expect(s.money).toBeLessThan(m - 1e6)
    for (let i = 0; i < 6; i++) s = quiet(s)
    const ks = kidSportOf(s, 'k1')!
    expect(ks.y.club).toBe('elite')
    expect(ks.y.history.length).toBeGreaterThanOrEqual(6)
    const before = ks.y.school.strength
    s = act(s, { type: 'kid_booster', personId: 'k1', amount: 10e6 })
    expect(kidSportOf(s, 'k1')!.y.school.strength).toBeGreaterThan(before)
    for (let i = 0; i < 10; i++) s = quiet(s)
    expect(['college', 'pro', 'quit']).toContain(kidSportOf(s, 'k1')!.stage)
  })
})

describe('chess pros in college', () => {
  it('turning pro in chess keeps you enrolled at university', () => {
    let s = newGame({ seed: 15, firstName: 'Ana', gender: 'female' })
    s.character.age = 18
    s.education.stage = 'university'
    s.athlete = { sport: 'chess', skill: 75, stage: 'college', seasons: 0, titles: 0, allStars: 0, mvps: 0, endorsements: 0 }
    s = act(s, { type: 'turn_pro' } as never)
    expect(s.athlete!.stage).toBe('pro')
    expect(s.education.stage).toBe('university')
    s = quiet(s)
    expect(s.athlete!.stage).toBe('pro')
    expect(s.education.stage).toBe('university')
  })
})

describe('chess world rank, Candidates and record book', () => {
  it('ranks you on the live list, qualifies the top players for the Candidates and keeps records', () => {
    let s = newGame({ seed: 16, firstName: 'Ana', gender: 'female' })
    s.character.age = 24
    s.athlete = { sport: 'chess', skill: 99, stage: 'pro', seasons: 0, titles: 0, allStars: 0, mvps: 0, endorsements: 0 }
    for (let i = 0; i < 6; i++) {
      s.athlete!.skill = 99
      s = quiet(s)
    }
    const w = s.sportsWorld!
    const a = s.athlete!
    // Your world rank is your place on the same list the Candidates uses.
    const higher = w.chessList ? Object.keys(w.chessList).length : 0
    expect(higher).toBeGreaterThan(0)
    expect(a.rank).toBeGreaterThan(0)
    expect(s.log.some((l) => /Candidates/.test(l.text))).toBe(true)
    expect(Object.keys(w.chessRec!.peaks).length).toBeGreaterThan(0)
  }, 120_000)
})

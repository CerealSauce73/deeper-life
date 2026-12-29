import { describe, expect, it } from 'vitest'
import { Rng } from './rng'
import { awardCounts, careerLines, parseStats, rings, seasonAwards } from './proawards'
import type { Athlete } from './athlete'

describe('pro awards and career stats', () => {
  it('baseball gives Cy Youngs to pitchers and Silver Sluggers and Gold Gloves by position', () => {
    const rng = new Rng(3)
    const all: string[] = []
    for (let i = 0; i < 200; i++) all.push(...seasonAwards('baseball', 'P', 95, false, false, rng))
    expect(all).toContain('Cy Young Award')
    expect(all.some((x) => x.startsWith('Silver Slugger'))).toBe(false)
    const ss: string[] = []
    for (let i = 0; i < 200; i++) ss.push(...seasonAwards('baseball', 'SS', 95, true, false, rng))
    expect(ss).toContain('Silver Slugger (SS)')
    expect(ss).toContain('Gold Glove (SS)')
    expect(ss).not.toContain('Cy Young Award')
  })

  it('adds up career totals, rings and award counts, also from old stat lines', () => {
    const a = {
      sport: 'baseball',
      proHistory: [
        { age: 23, team: 'Tampa Bay Rays', finish: 'Won the championship', stats: '.300 average, 30 HR, 90 RBI', awards: ['All-Star', 'Silver Slugger (SS)'], pay: 1 },
        { age: 24, team: 'Tampa Bay Rays', finish: 'Missed the playoffs', stats: '.250 average, 20 HR, 70 RBI', nums: { ab: 500, h: 125, hr: 20, rbi: 70 }, awards: ['All-Star'], pay: 1 },
      ],
    } as unknown as Athlete
    expect(parseStats('baseball', '.300 average, 30 HR, 90 RBI').hr).toBe(30)
    const lines = careerLines(a)
    expect(lines.find((l) => l.label === 'Hitting')!.value).toContain('50 HR')
    expect(rings(a)).toHaveLength(1)
    expect(awardCounts(a)[0]).toEqual({ award: 'All-Star', count: 2 })
  })
})

describe('F1 career numbers', () => {
  it('adds up wins, podiums and poles, and counts world titles', () => {
    const a = {
      sport: 'f1',
      proHistory: [
        { age: 24, team: 'McLaren', finish: 'Finished 1st in the championship for McLaren with 9 wins. World Champion!', stats: 'x', nums: { races: 24, wins: 9, podiums: 15, poles: 7, points: 410 }, awards: ['Pirelli Pole Position Award'], pay: 1 },
        { age: 25, team: 'McLaren', finish: 'Finished 3rd', stats: 'x', nums: { races: 24, wins: 3, podiums: 10, poles: 2, points: 300 }, awards: [], pay: 1 },
      ],
    } as unknown as Athlete
    const lines = careerLines(a)
    expect(lines.find((l) => l.label === 'Wins and podiums')!.value).toBe('12 wins, 25 podiums, 9 poles')
    expect(rings(a).length).toBe(1)
  })
})

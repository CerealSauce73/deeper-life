import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { RACES, myF1, worldOf } from './f1'
import { netWorth } from './money'
import { tourTeamsOf } from './tourteams'
import type { GameState } from './types'

const quiet = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
}
function rich(seed = 7): GameState {
  const s = newGame({ seed, firstName: 'Max', gender: 'male' })
  s.character.age = 45
  s.money = 5e9
  s.education.degrees = ['high_school', 'bachelor', 'mba']
  s.education.major = 'engineering'
  return s
}

describe('Formula 1', () => {
  it('buys a team that is for sale, not one that isn’t', () => {
    let s = rich()
    const before = s.money
    s = act(s, { type: 'f1_buy', teamId: 'ferrari', payer: 'me', inhouse: false })
    expect(myF1(s)).toHaveLength(0)
    s = act(s, { type: 'f1_buy', teamId: 'haas', payer: 'me', inhouse: false })
    expect(myF1(s)).toHaveLength(1)
    expect(s.money).toBeLessThan(before - 1.5e9)
    expect(myF1(s)[0].f1!.drivers).toHaveLength(2)
  })

  it('runs seasons: standings, prize money, a value that grows', () => {
    let s = rich()
    s = act(s, { type: 'f1_buy', teamId: 'williams', payer: 'me', inhouse: false })
    const id = myF1(s)[0].id
    const v0 = myF1(s)[0].f1!.value
    const rows: string[] = []
    for (let i = 0; i < 10; i++) {
      s = quiet(s)
      const b = s.businesses.find((x) => x.id === id)!
      const f = b.f1!
      expect(worldOf(s).standings.length).toBe(11)
      rows.push(`P${f.last?.pos} car ${f.car} rev ${Math.round(b.lastYear.revenue / 1e6)}M profit ${Math.round(b.lastYear.profit / 1e6)}M value ${(f.value / 1e9).toFixed(2)}B`)
    }
    console.log(rows.join('\n'))
    const f = s.businesses.find((x) => x.id === id)!.f1!
    expect(f.history.length).toBe(10)
    expect(f.value).toBeGreaterThan(v0)
  })

  it('a company buy makes a subsidiary; an automaker can keep it in-house and build its own engine', () => {
    let s = rich()
    s = act(s, { type: 'start_business', bizType: 'automaker', structure: 'llc', name: 'Volt Motors' })
    const auto = s.businesses.find((b) => b.type === 'automaker')
    if (!auto) return
    auto.cash = 5e9
    s = act(s, { type: 'f1_buy', teamId: 'haas', payer: auto.id, inhouse: true })
    const t = myF1(s)[0]
    expect(t.parentId).toBe(auto.id)
    expect(t.f1!.inhouse).toBe(true)
    s = act(s, { type: 'f1_pu', id: t.id })
    expect(myF1(s)[0].f1!.pu).toBeDefined()
    for (let i = 0; i < 4; i++) s = quiet(s)
    expect(myF1(s)[0].f1!.engine).toBe('own')
  })

  it('takes a minority stake in a team that won’t sell control', () => {
    let s = rich()
    s = act(s, { type: 'f1_stake', teamId: 'mclaren' })
    expect(s.f1Stakes).toHaveLength(1)
    const nw = netWorth(s)
    s = act(s, { type: 'f1_stake_sell', teamId: 'mclaren' })
    expect(s.f1Stakes).toHaveLength(0)
    expect(netWorth(s)).toBeGreaterThan(nw * 0.9)
  })

  it('a new entry needs approval and two years to build', () => {
    let s = rich()
    s.renown.fame = 100
    for (let i = 0; i < 8 && !myF1(s).length; i++) {
      s = act(s, { type: 'f1_apply', payer: 'me', name: 'Max Racing', inhouse: false })
      if (!myF1(s).length) s = quiet(s)
    }
    const t = myF1(s)[0]
    if (!t) return
    expect(t.f1!.firstRace).toBe(s.character.age + 2)
    s = quiet(s)
    expect(worldOf(s).standings.some((x) => x.id === t.id)).toBe(false)
    s = quiet(s)
    s = quiet(s)
    expect(worldOf(s).standings.some((x) => x.id === t.id)).toBe(true)
  })
})

describe('Tour teams', () => {
  it('buys a LIV team, signs a star and plays seasons', () => {
    let s = rich()
    s = act(s, { type: 'tour_buy', league: 'liv', name: 'Crushers GC' })
    expect(tourTeamsOf(s)).toHaveLength(1)
    const t = tourTeamsOf(s)[0]
    const rows: string[] = []
    for (let i = 0; i < 6; i++) {
      s = quiet(s)
      const x = tourTeamsOf(s)[0]
      rows.push(`place ${x.last?.place} net ${Math.round((x.last?.net ?? 0) / 1e6)}M value ${Math.round(x.value / 1e6)}M`)
    }
    console.log(rows.join('\n'))
    expect(tourTeamsOf(s)[0].history).toHaveLength(6)
    s = act(s, { type: 'tour_sell', id: t.id })
    expect(tourTeamsOf(s)).toHaveLength(0)
  })
})

describe('F1 race calendar', () => {
  it('runs every Grand Prix, and a bought team keeps its drivers and races in it', () => {
    let s = newGame({ seed: 9, firstName: 'Kai', gender: 'male' })
    s.character.age = 40
    s.money = 1e10
    s = quiet(s)
    const w = s.f1World!
    expect(w.races!.length).toBe(RACES.length)
    expect(w.driverStandings!.length).toBe(22)
    const williams = w.drivers!.williams.map((d) => d.name)
    s = act(s, { type: 'f1_buy', teamId: 'williams', payer: 'me', inhouse: false, mine: 1 })
    const b = s.businesses.find((x) => x.f1)!
    expect(b.f1!.drivers.map((d) => d.name)).toEqual(williams)
    s = quiet(s)
    const races = s.f1World!.races!
    expect(races.every((r) => r.yours?.length === 2)).toBe(true)
    expect(s.f1World!.standings.some((t) => t.you)).toBe(true)
    const before = s.money
    s = act(s, { type: 'f1_race', race: 7, host: true })
    expect(s.money).toBeLessThan(before)
  })
})

import { describe, expect, it } from 'vitest'
import { Rng } from './rng'
import { DIVISIONS, playPostseason, slotOf, type Entrant, type UsSport } from './postseason'
import { REAL_TEAMS } from './sports'
import { sportsWorldTick } from './sportsworld'
import { newGame } from './engine'

const field = (sport: UsSport, rng: Rng): Entrant[] =>
  REAL_TEAMS.filter((t) => t.sport === sport).map((t) => {
    const w = rng.int(20, 60)
    return { id: t.id, name: t.name, w, l: 82 - w, str: rng.int(40, 80), ...slotOf(sport, t.id) }
  })

describe('real divisions and playoff formats', () => {
  it('every real team has a division', () => {
    for (const sport of Object.keys(DIVISIONS) as UsSport[]) {
      const ids = DIVISIONS[sport].flatMap((d) => d.ids)
      const real = REAL_TEAMS.filter((t) => t.sport === sport).map((t) => t.id)
      expect(new Set(ids).size).toBe(ids.length)
      expect([...real].sort()).toEqual([...ids].sort())
    }
  })

  it('takes the right number of teams per league', () => {
    const rng = new Rng(4)
    const want = { football: 14, basketball: 20, baseball: 12, hockey: 16 }
    for (const sport of Object.keys(want) as UsSport[]) {
      const b = playPostseason(sport, field(sport, rng), rng, (t) => Math.exp(t.str / 10))
      expect(b.seeds.length).toBe(want[sport])
      expect(b.champion).not.toBe(b.runnerUp)
      expect(b.seeds.find((t) => t.name === b.champion)!.went).toBe('champ')
      // Every division winner makes it in football and baseball.
      if (sport === 'football' || sport === 'baseball')
        for (const d of DIVISIONS[sport]) {
          const inDiv = b.seeds.filter((t) => t.conf === d.conf && t.div === d.div)
          expect(inDiv.length).toBeGreaterThan(0)
        }
    }
    const nfl = playPostseason('football', field('football', rng), rng, () => 1)
    expect(nfl.rounds.map((r) => r.name)).toEqual(['Wild Card round', 'Divisional round', 'AFC Championship', 'NFC Championship', 'Super Bowl'])
    expect(nfl.rounds[0].games.length).toBe(6)
  })

  it('forced results hold: a champion wins it all, a team that missed stays out', () => {
    const rng = new Rng(11)
    for (let i = 0; i < 20; i++) {
      const f = field('hockey', rng)
      f[5].force = { champ: true }
      f[6].force = { out: true }
      f[6].w = 70
      f[7].force = { in: true, noTitle: true }
      f[7].w = 5
      const b = playPostseason('hockey', f, rng, (t) => Math.exp(t.str / 10))
      expect(b.champion).toBe(f[5].name)
      expect(b.seeds.some((t) => t.id === f[6].id)).toBe(false)
      expect(b.seeds.some((t) => t.id === f[7].id)).toBe(true)
    }
  })

  it('rewrites your season line with the round your team went out in', () => {
    const s = newGame({ seed: 9, firstName: 'Derek', gender: 'male' })
    s.character.age = 27
    sportsWorldTick(s)
    s.character.age = 28
    s.athlete = {
      sport: 'basketball', skill: 90, stage: 'pro', seasons: 6, titles: 0, allStars: 0, mvps: 0, endorsements: 0, team: 'Boston Celtics',
      proHistory: [{ age: 28, team: 'Boston Celtics', record: '60-22', finish: 'Lost in the first round', awards: [], pay: 1 }],
    }
    sportsWorldTick(s)
    const lg = s.sportsWorld!.leagues.basketball!
    const row = lg.table.find((r) => r.name === 'Boston Celtics')!
    expect(row.conf).toBe('East')
    expect(row.playoffs).toBe(true)
    expect(s.athlete.proHistory![0].finish).toBe(row.went)
    expect(lg.champion).not.toBe('Boston Celtics')
  })
})

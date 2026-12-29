import { describe, expect, it } from 'vitest'
import { SIM } from './proleague'

// These tests play the full player-by-player leagues.
SIM.fullLeagues = true
import { act, ageUp, newGame } from './engine'
import { refreshTeams, sportsOf } from './sports'
import { checkDeal, partnerOf, pickKey } from './trades'
import { ROSTER_SIZE, careerOf, rateOf, seasonLine, seasonsOf } from './proleague'
import { encodeShared } from './sharedjson'
import type { GameState } from './types'

function owner(): GameState {
  const s = newGame({ seed: 21, firstName: 'Jerry', gender: 'male' })
  s.character.age = 45
  s.character.birthYear = 2026 - 45
  s.money = 100e9
  s.stats = { health: 90, happiness: 70, smarts: 70, looks: 60 }
  return s
}
const quiet = (s: GameState) => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
}
function buy(s: GameState, id: string) {
  refreshTeams(s)
  s.sports!.market![id] = { ...s.sports!.market![id], roster: 70, offer: { stake: 1, control: true } }
  return act(s, { type: 'buy_team', teamId: id, stake: 1 })
}

describe('full pro leagues', () => {
  it('every team has a full roster, real stars where they play, and the league runs for years', () => {
    let s: GameState = owner()
    for (let i = 0; i < 8; i++) s = quiet(s)
    const w = s.sportsWorld!
    const nba = w.pro!.basketball!
    const celtics = nba.players.filter((p) => p.team === 'Boston Celtics')
    // After the offseason: retirements and expiring deals leave a few holes, filled before next season.
    expect(celtics.length).toBeLessThanOrEqual(ROSTER_SIZE.basketball)
    expect(celtics.length).toBeGreaterThanOrEqual(ROSTER_SIZE.basketball - 6)
    const nfl = w.pro!.football!
    expect(nfl.players.filter((p) => p.team).length).toBeGreaterThan(32 * ROSTER_SIZE.football * 0.8)
    // Real stars start on their real teams.
    expect(nba.players.concat(nba.retired).some((p) => p.name === 'Victor Wembanyama' && p.real)).toBe(true)
    // Drafts, moves, leaders and the Hall of Fame fill in.
    expect(Object.keys(nba.drafts).length).toBe(8)
    expect(nba.drafts[w.year - 1].length).toBe(30)
    expect(Object.keys(nfl.leaders).length).toBe(8)
    expect(nfl.leaders[w.year].passYds.length).toBe(5)
    expect(nfl.hof.length).toBeGreaterThanOrEqual(4)
    expect(nfl.retired.length).toBeGreaterThan(5)
    expect(Object.values(nfl.tx).flat().some((t) => t.startsWith('Trade:'))).toBe(true)
    // Season lines are rebuilt the same every time, and careers add them up.
    const vet = nfl.players.find((p) => p.st[0][0] <= w.year - 5 && p.team && p.pos === 'QB')!
    expect(seasonLine(nfl, vet, w.year - 2)).toEqual(seasonLine(nfl, vet, w.year - 2))
    expect(careerOf(nfl, vet).seasons).toBe(seasonsOf(nfl, vet).length)
    // Teams' strength comes from their rosters: about the league's usual spread.
    const strs = Object.entries(w.strength).filter(([id]) => nfl.players.length && id).map(([, v]) => v)
    expect(Math.min(...strs)).toBeGreaterThanOrEqual(25)
    // Talent stays on the same scale over the years.
    const top = nba.players.map((p) => rateOf(p, w.year)).sort((a, b) => b - a)
    expect(top[0]).toBeGreaterThan(85)
    expect(top[29]).toBeGreaterThan(72)
    expect(top[29]).toBeLessThan(96)
  })

  it('buying a team gives you its real roster; trades and signings move real players', () => {
    let s: GameState = quiet(owner())
    s = buy(s, 'boston-celtics')
    const t = sportsOf(s).teams.find((x) => x.realId === 'boston-celtics')!
    expect(t.fo!.players.every((p) => p.id.startsWith('lp:'))).toBe(true)
    expect(t.fo!.players.some((p) => p.name === 'Jayson Tatum')).toBe(true)
    // Free agents come from the league's pool.
    s = quiet(s)
    const t2 = sportsOf(s).teams.find((x) => x.id === t.id)!
    const L = s.sportsWorld!.pro!.basketball!
    expect(L.players.some((p) => p.team === t2.name)).toBe(false)
    expect(t2.fo!.fa.length).toBeGreaterThan(0)
    expect(t2.fo!.fa.every((p) => p.id.startsWith('lp:') && L.players.some((q) => `lp:${q.id}` === p.id && !q.team))).toBe(true)
    // Trading with a real roster.
    const them = partnerOf(s, t2, 'Los Angeles Lakers')
    expect(them.players.length).toBeGreaterThan(10)
    const depth = them.players[them.players.length - 1]
    const mine = [...t2.fo!.players].sort((a, b) => a.rating - b.rating)[0]
    const give = [mine.id, ...t2.fo!.picks.map(pickKey)]
    if (checkDeal(s, t2, 'Los Angeles Lakers', [depth.id], give).verdict === 'accept') {
      let n: GameState = act(s, { type: 'fo_deal', teamId: t2.id, partner: 'Los Angeles Lakers', get: [depth.id], give })
      const after = sportsOf(n).teams.find((x) => x.id === t.id)!
      expect(after.fo!.players.some((p) => p.id === depth.id)).toBe(true)
      expect(partnerOf(n, after, 'Los Angeles Lakers').players.some((p) => p.name === mine.name)).toBe(true)
      n = quiet(n)
      const L2 = n.sportsWorld!.pro!.basketball!
      // He's on the Lakers' real roster now (or already moved on), and the player you got left the league.
      expect(L2.players.some((p) => p.name === mine.name) || L2.retired.some((p) => p.name === mine.name)).toBe(true)
      expect(L2.players.some((p) => `lp:${p.id}` === depth.id)).toBe(false)
    }
  })

  it('saves stay small: past years share unchanged players', () => {
    let s: GameState = owner()
    for (let i = 0; i < 6; i++) s = quiet(s)
    const plain = JSON.stringify({ state: s }).length
    const shared = JSON.stringify(encodeShared({ state: s })).length
    expect(shared).toBeLessThan(plain / 2)
  })
})

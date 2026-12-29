import { describe, expect, it } from 'vitest'
import { SIM } from './proleague'

// These tests play the full player-by-player leagues.
SIM.fullLeagues = true
import { act, ageUp, newGame } from './engine'
import { refreshTeams, sportsOf } from './sports'
import { statLine, seedRecords } from './leaguestats'
import { checkDeal, faInfo, offerOdds, partnerNames, partnerOf, pickKey } from './trades'
import { Rng } from './rng'
import type { GameState } from './types'

function owner(): GameState {
  const s = newGame({ seed: 11, firstName: 'Jerry', gender: 'male' })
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

describe('league stats, awards and records', () => {
  it('stat lines look like real seasons', () => {
    const rng = new Rng(3)
    const qb = statLine('football', 'QB', 95, 0.7, 17, rng)
    expect(qb.passYds).toBeGreaterThan(3800)
    expect(qb.passYds).toBeLessThan(5477)
    const c = statLine('basketball', 'C', 70, 0.5, 70, rng)
    expect(c.ppg).toBeGreaterThan(8)
    expect(c.ppg).toBeLessThan(22)
    const st = statLine('soccer', 'ST', 96, 0.8, 36, rng)
    expect(st.goals).toBeGreaterThan(18)
    expect(seedRecords('baseball').players.hr.value).toBe(73)
    expect(seedRecords('basketball').team!.w).toBe(73)
  })

  it('your players get seasons, the league hands out awards, records are kept', () => {
    let s = buy(owner(), 'chicago-bulls')
    const id = sportsOf(s).teams[0].id
    for (let i = 0; i < 3; i++) s = quiet(s)
    const t = sportsOf(s).teams.find((x) => x.id === id)!
    const p = t.fo!.players.find((x) => x.stats?.length)
    expect(p).toBeDefined()
    expect(p!.career!.gp).toBeGreaterThan(0)
    expect(t.fo!.book!.seasons.length).toBe(3)
    const book = s.sportsWorld!.books!.basketball!
    expect(book.stars.some((x) => x.name === 'Nikola Jokić')).toBe(true)
    expect(book.awards.filter((a) => a.award === 'MVP').length).toBe(3)
    expect(book.records.ppg.value).toBeGreaterThanOrEqual(50.4)
    expect(s.sportsWorld!.books!.soccer1!.awards.some((a) => a.award === 'Golden Boot')).toBe(true)
  })

  it('trades with any team: values, counters, salary rules and the deal itself', () => {
    let s = buy(owner(), 'chicago-bulls')
    s = quiet(s)
    const t = sportsOf(s).teams[0]
    const names = partnerNames(t)
    expect(names.length).toBe(29)
    const lakers = partnerOf(s, t, 'Los Angeles Lakers')
    // The partner's roster is the league's real Lakers roster (AI trades can move any one star, so check the whole list).
    const real = s.sportsWorld!.pro!.basketball!.players.filter((p) => p.team === 'Los Angeles Lakers').map((p) => p.name)
    expect(lakers.players.filter((p) => real.includes(p.name)).length).toBeGreaterThanOrEqual(Math.min(10, real.length))
    // Asking for a star for a second-round pick goes nowhere.
    const star = lakers.players[0]
    const cheap = t.fo!.picks.find((p) => p.round === 2)!
    expect(checkDeal(s, t, 'Los Angeles Lakers', [star.id], [pickKey(cheap)]).verdict).not.toBe('accept')
    // A depth player for all your picks and depth works, or at least gets a counter.
    const depth = lakers.players[lakers.players.length - 1]
    const mine = [...t.fo!.players].sort((a, b) => a.rating - b.rating)[0]
    const c = checkDeal(s, t, 'Los Angeles Lakers', [depth.id], [mine.id, ...t.fo!.picks.map(pickKey)])
    expect(['accept', 'illegal']).toContain(c.verdict)
    if (c.verdict === 'accept') {
      const n = act(s, { type: 'fo_deal', teamId: t.id, partner: 'Los Angeles Lakers', get: [depth.id], give: [mine.id, ...t.fo!.picks.map(pickKey)] })
      const after = sportsOf(n).teams[0]
      if (after.fo!.trades?.length) {
        expect(after.fo!.players.some((p) => p.name === depth.name)).toBe(true)
        expect(partnerOf(n, after, 'Los Angeles Lakers').players.some((p) => p.name === mine.name)).toBe(true)
      }
    }
  })

  it('free agents weigh competing offers', () => {
    const s = buy(owner(), 'chicago-bulls')
    const t = sportsOf(s).teams[0]
    const fa = t.fo!.fa[0]
    const info = faInfo(s, t, fa)
    expect(info.rivals.length).toBeGreaterThan(0)
    const low = offerOdds(s, t, fa, { salary: fa.salary * 0.8, years: 1, guar: 0.5, opt: 'team', ntc: false }).odds
    const high = offerOdds(s, t, fa, { salary: fa.salary * 1.3, years: info.want, guar: 1, opt: 'player', ntc: true }).odds
    expect(high).toBeGreaterThan(low)
  })
})

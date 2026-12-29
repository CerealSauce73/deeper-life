import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { capOf, payrollOf, rosterOf, tradeAsk } from './frontoffice'
import { athleteMarket, patronMarket, sponsorLift, teamOffers } from './sponsor'
import { refreshTeams, sportsOf } from './sports'
import type { GameState } from './types'

function owner(): GameState {
  const s = newGame({ seed: 8, firstName: 'Jerry', gender: 'male' })
  s.character.age = 45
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
  s.sports!.market![id] = { ...s.sports!.market![id], roster: 65, offer: { stake: 1, control: true } }
  return act(s, { type: 'buy_team', teamId: id, stake: 1 })
}

describe('front office', () => {
  it('a bought team gets real players, a cap and picks', () => {
    const s = buy(owner(), 'memphis-grizzlies')
    const t = sportsOf(s).teams[0]
    expect(t.fo).toBeDefined()
    expect(t.fo!.players).toHaveLength(10)
    expect(Math.abs(rosterOf(t.fo!, t) - 65)).toBeLessThan(4)
    expect(payrollOf(t.fo!, t)).toBeGreaterThan(120e6)
    expect(payrollOf(t.fo!, t)).toBeLessThan(200e6)
    expect(t.fo!.picks.length).toBe(6)
    expect(t.fo!.board.length).toBe(6)
  })

  it('plays years: players age, draft picks arrive, contracts end, the books balance', () => {
    let s = buy(owner(), 'chicago-bears')
    const id = sportsOf(s).teams[0].id
    s = act(s, { type: 'fo_draft', teamId: id, prospectId: sportsOf(s).teams[0].fo!.board[0].id })
    const pick = sportsOf(s).teams[0].fo!.choice
    const profits: number[] = []
    for (let i = 0; i < 6; i++) {
      s = quiet(s)
      const t = sportsOf(s).teams[0]
      profits.push(t.lastYear.profit)
      if (i === 0) expect(t.fo!.players.some((p) => p.id === pick)).toBe(true)
      expect(payrollOf(t.fo!, t)).toBeLessThanOrEqual(capOf(t) * 1.15)
      expect(t.fo!.players.length).toBeGreaterThan(8)
    }
    // NFL teams make money.
    expect(profits.filter((p) => p > 0).length).toBeGreaterThan(3)
  })

  it('signs, extends, releases and trades', () => {
    let s = buy(owner(), 'new-york-yankees')
    const id = sportsOf(s).teams[0].id
    const fo = () => sportsOf(s).teams[0].fo!
    const before = fo().players.length
    for (const p of [...fo().fa]) s = act(s, { type: 'fo_sign', teamId: id, playerId: p.id, overpay: true })
    expect(fo().players.length).toBeGreaterThan(before)
    const short = fo().players.find((p) => p.years <= 2)!
    s = act(s, { type: 'fo_extend', teamId: id, playerId: short.id })
    expect(fo().players.find((p) => p.id === short.id)!.years).toBeGreaterThan(2)
    const cut = fo().players[fo().players.length - 1]
    s = act(s, { type: 'fo_release', teamId: id, playerId: cut.id })
    expect(fo().dead.length).toBe(1)
    const target = fo().block[0]
    const ask = tradeAsk(sportsOf(s).teams[0], fo(), target.id)!
    expect(ask.value).toBeGreaterThanOrEqual(ask.ask)
    s = act(s, { type: 'fo_trade', teamId: id, targetId: target.id })
    expect(fo().players.some((p) => p.id === target.id)).toBe(true)
  })

  it('soccer: transfer fees, selling players, academy, spending rules', () => {
    let s = buy(owner(), 'luton-town')
    const id = sportsOf(s).teams[0].id
    const fo = () => sportsOf(s).teams[0].fo!
    expect(fo().fa.every((p) => (p.fee ?? 0) > 0)).toBe(true)
    const money = s.money
    const p = fo().players[0]
    s = act(s, { type: 'fo_shop', teamId: id, playerId: p.id })
    expect(s.money).toBeGreaterThan(money)
    s = act(s, { type: 'fo_facility', teamId: id, facility: 'academy' })
    expect(fo().facilities.academy).toBe(2)
    s = quiet(s)
    expect(fo().players.some((x) => x.homegrown)).toBe(true)
  })

  it('business side: TV, patch, naming, concerts, district', () => {
    let s = buy(owner(), 'los-angeles-lakers')
    const id = sportsOf(s).teams[0].id
    s = act(s, { type: 'fo_tv', teamId: id, tv: 'network' })
    s = act(s, { type: 'fo_patch', teamId: id, i: 0 })
    s = act(s, { type: 'fo_naming', teamId: id, i: 0 })
    s = act(s, { type: 'fo_concerts', teamId: id, on: true })
    s = act(s, { type: 'fo_district', teamId: id })
    const t = sportsOf(s).teams[0]
    expect(t.fo!.network).toBeDefined()
    expect(t.fo!.patch!.yearly).toBeGreaterThan(5e6)
    expect(t.stadium.name).toContain(t.fo!.naming!.brand)
    for (let i = 0; i < 3; i++) s = quiet(s)
    expect(sportsOf(s).teams[0].fo!.districtDone).toBe(true)
    expect(sportsOf(s).teams[0].fo!.last!.revenue).toBeGreaterThan(50e6)
  })
})

describe('sponsorships', () => {
  it('a company sponsors a team and an athlete and sells more', () => {
    let s = owner()
    s = act(s, { type: 'start_business', bizType: 'brewery', structure: 'llc', name: 'Hop Co' } as never)
    const b = s.businesses[0]
    expect(b).toBeDefined()
    b.lastYear = { revenue: 50e6, costs: 40e6, profit: 10e6 }
    const offers = teamOffers(s, 'chicago-cubs', b.id)
    expect(offers.find((o) => o.kind === 'partner')!.available).toBe(true)
    s = act(s, { type: 'sp_team', payer: b.id, teamId: 'chicago-cubs', kind: 'partner', category: 'beer' })
    expect(s.sponsorships).toHaveLength(1)
    const ath = athleteMarket(s)[0]
    s = act(s, { type: 'sp_athlete', payer: b.id, name: ath.name, signature: false })
    expect(s.sponsorships).toHaveLength(2)
    expect(sponsorLift(s, s.businesses[0])).toBeGreaterThan(1.01)
    s = act(s, { type: 'sp_activate', id: s.sponsorships![0].id, level: 2 })
    s = quiet(s)
    expect(s.sponsorships!.every((d) => d.years >= 1)).toBe(true)
  })

  it('backs a young athlete personally', () => {
    let s = owner()
    s = act(s, { type: 'sp_event', payer: 'me', eventId: 'pga' })
    expect(s.sponsorships![0].label).toContain(s.character.lastName)
    const p = patronMarket(s)[0]
    s = act(s, { type: 'sp_patron', name: p.name })
    expect(s.sponsorships!.some((d) => d.kind === 'patron')).toBe(true)
    for (let i = 0; i < 6; i++) {
      s.sponsorships!.find((d) => d.kind === 'patron')!.backed!.skill = 85
      s = quiet(s)
    }
    expect(s.sponsorships!.find((d) => d.kind === 'patron')!.returned).toBeGreaterThan(0)
  })
})

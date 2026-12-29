import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { localTv } from './frontoffice'
import { PACKAGES, bidProblem, dealEnds, holderOf, isUp, mediacoOf, networksOf, packageOf, rightsFee } from './mediaco'
import { refreshTeams, sportsOf } from './sports'
import type { GameState } from './types'

function mogul(): GameState {
  let s = newGame({ seed: 8, firstName: 'Rupert', gender: 'male' })
  s.character.age = 45
  s.money = 100e9
  s.stats = { health: 90, happiness: 70, smarts: 70, looks: 60 }
  s.education.degrees = ['high_school', 'bachelor']
  s.media = {
    outlets: [],
    followers: 0,
    growth: 0,
    listings: [
      {
        id: 'm1',
        name: 'Atlas Network',
        kind: 'tv',
        price: 2e9,
        audience: 70,
        quality: 60,
      },
    ],
  }
  s = act(s, {
    type: 'start_business',
    bizType: 'media_company',
    structure: 'llc',
    name: 'Atlas Media',
  })
  s.businesses[0].cash = 20e9
  return s
}
const quiet = (s: GameState) => {
  const n = ageUp({ ...s, pending: [] })
  return {
    ...n,
    pending: [],
    dead: false,
    character: { ...n.character, alive: true },
    stats: { ...n.stats, health: 90 },
  }
}
function buy(s: GameState, id: string) {
  refreshTeams(s)
  s.sports!.market![id] = {
    ...s.sports!.market![id],
    roster: 65,
    offer: { stake: 1, control: true },
  }
  return act(s, { type: 'buy_team', teamId: id, stake: 1 })
}
const team = (s: GameState, realId: string) => sportsOf(s).teams.find((t) => t.realId === realId)!
const biz = (s: GameState) => s.businesses.find((b) => b.type === 'media_company')!

describe('media company depth', () => {
  it('buys a team’s own network: you get your share, the team gets a rights fee, the company runs the channel', () => {
    let s = buy(mogul(), 'new-york-yankees')
    const id = team(s, 'new-york-yankees').id
    s = act(s, { type: 'fo_tv', teamId: id, tv: 'network' })
    expect(team(s, 'new-york-yankees').fo!.network).toBeDefined()
    const value = team(s, 'new-york-yankees').value
    const money = s.money
    s = act(s, { type: 'network_move', teamId: id, businessId: biz(s).id })
    const t = team(s, 'new-york-yankees')
    expect(t.fo!.network!.outletId).toBeDefined()
    expect(t.value).toBeLessThan(value)
    expect(s.money).toBeGreaterThan(money)
    const net = networksOf(s)[0].o
    expect(net.teams).toEqual([id])
    expect(net.carriage).toBeDefined()

    // The Knicks are in the same state: they can join.
    s = buy(s, 'new-york-knicks')
    const k = team(s, 'new-york-knicks').id
    s = act(s, { type: 'network_carry', outletId: net.id, teamId: k })
    expect(networksOf(s)[0].o.teams).toEqual([id, k])
    expect(team(s, 'new-york-knicks').fo!.tv).toBe('network')

    s = quiet(s)
    const o = networksOf(s)[0].o
    expect(o.lastYear.revenue).toBeGreaterThan(0)
    expect(o.lastYear.costs).toBeGreaterThan(rightsFee(team(s, 'new-york-yankees')))
    // The team's front office books the fee.
    expect(team(s, 'new-york-yankees').fo!.last!.revenue).toBeGreaterThanOrEqual(Math.round(localTv(team(s, 'new-york-yankees')) * 1.5))

    // Leaving the network for a plain cable deal ends the rights deal.
    s = act(s, { type: 'fo_tv', teamId: k, tv: 'local' })
    expect(networksOf(s)[0].o.teams).toEqual([id])
    expect(team(s, 'new-york-knicks').fo!.network).toBeUndefined()
  })

  it('launches a network for a team with company cash', () => {
    let s = buy(mogul(), 'los-angeles-dodgers')
    const id = team(s, 'los-angeles-dodgers').id
    const money = s.money
    const cash = biz(s).cash
    s = act(s, {
      type: 'network_launch',
      teamId: id,
      businessId: biz(s).id,
      name: 'Blue Channel',
    })
    expect(s.money).toBe(money)
    expect(biz(s).cash).toBeLessThan(cash)
    expect(team(s, 'los-angeles-dodgers').fo!.tv).toBe('network')
    expect(networksOf(s)[0].o.name).toBe('Blue Channel')
  })

  it('orders shows that premiere the next year and build a library', () => {
    let s = mogul()
    s = act(s, { type: 'buy_outlet', listingId: 'm1', businessId: biz(s).id })
    const o = biz(s).outlets![0]
    for (const tier of ['reality', 'comedy', 'drama', 'franchise'] as const)
      s = act(s, {
        type: 'show_order',
        businessId: biz(s).id,
        outletId: o.id,
        tier,
      })
    expect(mediacoOf(biz(s)).shows).toHaveLength(4)
    s = quiet(s)
    expect(mediacoOf(biz(s)).last!.content).toBe(8e6 + 40e6 + 120e6 + 300e6)
    s = quiet(s)
    const m = mediacoOf(biz(s))
    expect(m.library).toBeGreaterThan(0)
    expect(m.shows.every((x) => x.result && x.result !== 'flop')).toBe(true)
    expect(biz(s).value).toBeGreaterThan(m.library)
  })

  it('rolls rights deals over on the real schedule', () => {
    const mnf = packageOf('nfl_mnf')!
    expect(dealEnds(mnf, 2026)).toBe(2033)
    expect(isUp(mnf, 2033)).toBe(true)
    expect(dealEnds(mnf, 2034)).toBe(2044)
    expect(dealEnds(mnf, 2000)).toBe(2000)
    expect(PACKAGES.filter((p) => isUp(p, 2030)).length).toBeGreaterThan(0)
  })

  it('keeps national packages off regional sports networks', () => {
    let s = buy(mogul(), 'los-angeles-dodgers')
    s = act(s, { type: 'network_launch', teamId: team(s, 'los-angeles-dodgers').id, businessId: biz(s).id })
    const p = packageOf('mlb_fox')!
    s.character.age = dealEnds(p, s.character.birthYear + s.character.age) - s.character.birthYear
    const net = networksOf(s)[0].o
    expect(bidProblem(s, biz(s).id, p.id, net.id, holderOf(s, p).fee * 2)).toMatch(/regional network/)
  })

  it('bids for a package that is up: wins it or the league goes elsewhere', () => {
    let s = mogul()
    s = act(s, { type: 'buy_outlet', listingId: 'm1', businessId: biz(s).id })
    const p = packageOf('mlb_fox')!
    s.character.age = dealEnds(p, s.character.birthYear + s.character.age) - s.character.birthYear
    const o = biz(s).outlets![0]
    const ask = holderOf(s, p).fee * 1.3
    s = act(s, {
      type: 'rights_bid',
      businessId: biz(s).id,
      pkg: p.id,
      outletId: o.id,
      bid: Math.round(ask * 1.5),
    })
    const won = mediacoOf(biz(s)).rights.some((r) => r.pkg === p.id)
    expect(won || s.mediaRights?.[p.id]).toBeTruthy()
    expect(mediacoOf(biz(s)).bids[p.id]).toBe(s.character.birthYear + s.character.age)
    // One bid per cycle.
    const again = act(s, {
      type: 'rights_bid',
      businessId: biz(s).id,
      pkg: p.id,
      outletId: o.id,
      bid: Math.round(ask * 2),
    })
    expect(again.log.length).toBe(s.log.length)
    if (won) {
      s = quiet(s)
      expect(mediacoOf(biz(s)).last!.rights).toBeGreaterThan(0)
      expect(mediacoOf(biz(s)).last!.rightsAds).toBeGreaterThan(0)
    }
  })

  it('renews carriage deals at a raise', () => {
    let s = mogul()
    s = act(s, { type: 'buy_outlet', listingId: 'm1', businessId: biz(s).id })
    s = quiet(s)
    const o = biz(s).outlets![0]
    expect(o.carriage).toBeDefined()
    o.carriage!.until = s.character.birthYear + s.character.age
    s = act(s, {
      type: 'carriage_renew',
      businessId: biz(s).id,
      outletId: o.id,
      ask: 'take',
    })
    const c = biz(s).outlets![0].carriage!
    expect(c.rate).toBeCloseTo(1.03)
    expect(c.until).toBeGreaterThan(s.character.birthYear + s.character.age)
  })
})

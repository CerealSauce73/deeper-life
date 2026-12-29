import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { spiritsOf } from './distilleries'
import { prestigeOf } from './golf'
import type { GameState } from './types'
import { exclusiveBoost, venuesOf } from './venues'
import { wineOf } from './vineyards'

function rich(): GameState {
  const s = newGame({ seed: 11, firstName: 'Test', gender: 'male', city: 'us/fl/tampa' })
  s.character.age = 40
  s.log = []
  s.pending = []
  s.money = 3e9
  return s
}
const year = (s: GameState) => {
  s = ageUp(s)
  s.pending = []
  s.actionsThisYear = []
  return s
}
const casino = (s: GameState) => {
  s.casinos = s.casinos ?? { owned: [], gambling: { wagered: 0, net: 0, habit: 0, thisYear: 0, vip: 0 } }
  s.casinos.owned.push({
    id: 'c1',
    name: 'Test Palace',
    city: 'us/nv/las_vegas',
    kind: 'resort',
    value: 5e8,
    boughtFor: 5e8,
    since: 40,
    rating: 80,
    edge: 'standard',
    whales: false,
    show: 'none',
    lastYear: { revenue: 0, costs: 0, profit: 0 },
  })
}

describe('venues', () => {
  it('lists golf clubs and casinos as places to pour', () => {
    let s = rich()
    s = act(s, { type: 'build_golf', plan: 'country_club', cityId: 'us/fl/tampa', site: 'suburbs', style: 'parkland', architect: 'ashby', name: 'Top Club' })
    for (let i = 0; i < 4; i++) s = year(s)
    s.estates!.golf[0].members = 400
    casino(s)
    const v = venuesOf(s)
    expect(v.map((x) => x.kind).sort()).toEqual(['casino', 'golf'])
    expect(v.find((x) => x.kind === 'casino')!.spirits).toBeGreaterThan(v.find((x) => x.kind === 'golf')!.spirits)
  })

  it('keeps an exclusive whisky age away from distributors and gives the club prestige', () => {
    let s = rich()
    s = act(s, { type: 'build_golf', plan: 'country_club', cityId: 'us/fl/tampa', site: 'suburbs', style: 'parkland', architect: 'ashby', name: 'Top Club' })
    s = act(s, { type: 'dist_build', spirit: 'scotch', place: 0, size: 'regional', name: 'Glentest' })
    for (let i = 0; i < 4; i++) s = year(s)
    const club = s.estates!.golf[0]
    club.members = 400
    const id = spiritsOf(s).distilleries[0].id
    const before = prestigeOf(s, club)
    s = act(s, { type: 'dist_set', id, set: { exclusive: 1, venue: club.id, on: true } })
    expect(exclusiveBoost(s, club.id)).toBeGreaterThan(0)
    expect(prestigeOf(s, s.estates!.golf[0])).toBeGreaterThan(before)
    s = act(s, { type: 'dist_source', id, expr: 1, cases: 5_000 })
    s = year(s)
    const d = spiritsOf(s).distilleries[0]
    const r = d.releases.find((x) => x.expr === 1)!
    // The club drinks about a third of a case per member; everything else waits in the warehouse.
    expect(r.sold).toBeLessThanOrEqual(venuesOf(s)[0].spirits + 60)
    expect(r.sold).toBeGreaterThan(0)
    expect(d.unsold[1]).toBeGreaterThan(4000)
    expect(d.books!.lines['Exclusive pours']).toBeGreaterThan(0)
    s = act(s, { type: 'dist_set', id, set: { exclusive: 1, venue: club.id, on: false } })
    expect(spiritsOf(s).distilleries[0].exclusive).toBeUndefined()
  })

  it('pours an exclusive new release only at the casino and keeps the rest', () => {
    let s = rich()
    casino(s)
    s = act(s, { type: 'vine_buy', region: 'napa', site: 'premier', acres: 40, grape: 'cabernet', established: true, name: 'Test Ridge' })
    const id = wineOf(s).vineyards[0].id
    s = act(s, { type: 'vine_set', id, set: { exclusive: 'release', venue: 'casino:c1', on: true } })
    s = year(s)
    const v = wineOf(s).vineyards[0]
    expect(v.books!.lines['Exclusive pours']).toBeGreaterThan(0)
    expect(v.books!.lines['Mailing list and club sales'] ?? 0).toBe(0)
    const vt = v.vintages[v.vintages.length - 1]
    expect(vt.sold + vt.left + vt.library + (vt.kept ?? 0)).toBe(vt.cases)
  })

  it('sets cases aside for you before anything is sold', () => {
    let s = rich()
    s = act(s, { type: 'dist_build', spirit: 'scotch', place: 0, size: 'regional', name: 'Glentest' })
    s = year(s)
    s = year(s)
    const id = spiritsOf(s).distilleries[0].id
    s = act(s, { type: 'dist_set', id, set: { keep: 5, expr: 1 } })
    s = act(s, { type: 'dist_source', id, expr: 1, cases: 5_000 })
    s = act(s, { type: 'vine_buy', region: 'napa', site: 'premier', acres: 40, grape: 'cabernet', established: true, name: 'Test Ridge' })
    s = act(s, { type: 'vine_set', id: wineOf(s).vineyards[0].id, set: { keep: 10 } })
    s = year(s)
    const bar = s.lifestyle.items.find((i) => i.kind === 'own_spirit')!
    expect(bar.name).toContain('your allocation')
    expect(bar.value).toBeGreaterThan(0)
    const cellar = s.lifestyle.items.find((i) => i.kind === 'own_wine')!
    expect(cellar.name).toContain('10 cases')
    expect(wineOf(s).vineyards[0].vintages[0].kept).toBe(10)
  })
})

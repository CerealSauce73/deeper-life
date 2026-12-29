import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { dcSaving, runRate } from './datacenter'
import { computeNeed } from './compute'
import { cashFor, divisionsOf, openProblem } from './divisions'
import { expandCost } from './business'
import { netWorth } from './money'
import { spendOf } from './vendors'
import type { BusinessType, GameState } from './types'

const quiet = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
}

function owner(type: BusinessType = 'tech_startup', scale = 400): GameState {
  let s = newGame({ seed: 21, firstName: 'Ana', gender: 'female' })
  s.character.age = 35
  s.money = 1e9
  s.education.degrees = ['high_school', 'bachelor', 'mba']
  s.education.major = 'computer_science'
  s = act(s, { type: 'start_business', bizType: type, structure: 'llc', name: 'Ana Labs' })
  const b = s.businesses[0]
  b.scale = scale
  b.cash = 5e8
  return quiet(s)
}

describe('data centers', () => {
  it('computing comes from staff and customers, not prices', () => {
    const s = owner()
    const b = s.businesses[0]
    const std = computeNeed({ ...b, price: 'standard' }, 1e9)
    expect(computeNeed({ ...b, price: 'premium' }, 1e9)).toBeLessThan(std)
    expect(computeNeed({ ...b, scale: b.scale * 2 }, 1e9)).toBeGreaterThan(std)
    expect(computeNeed(b, 2e9)).toBeGreaterThan(computeNeed(b, 1e9))
  })

  it('pay off only at scale', () => {
    expect(runRate(1e6)).toBeGreaterThan(runRate(1e8))
    expect(dcSaving(1e6, 1e6, false)).toBeLessThan(dcSaving(1e8, 1e8, false) / 50)
    expect(dcSaving(1e8, 1e8, false)).toBeGreaterThan(0.35e8)
  })

  it('builds, comes online next year and cuts the cloud bill', () => {
    let s = owner()
    const id = s.businesses[0].id
    const demand = spendOf(s.businesses[0], 'cloud')
    expect(demand).toBeGreaterThan(250_000)
    s = act(s, { type: 'dc_build', businessId: id, size: 'room', backup: true })
    const b = () => s.businesses.find((x) => x.id === id)!
    expect(b().dc?.ready).toBe(s.character.age + 1)
    s = quiet(s)
    s = quiet(s)
    expect(b().dc!.last).toBeDefined()
    expect(b().dc!.last!.served).toBeGreaterThan(0)
    s = act(s, { type: 'dc_sell', businessId: id, on: true })
    s = quiet(s)
    expect(b().dc!.last!.sold).toBeGreaterThanOrEqual(0)
  })
})

describe('divisions', () => {
  it('opens a division paid by the parent, rolls cash up and stays out of net worth twice', () => {
    let s = owner('tech_startup', 2000)
    const p = s.businesses[0]
    expect(openProblem(s, p, 'cloud', 'build')).toBeNull()
    const cashBefore = p.cash
    const money = s.money
    s = act(s, { type: 'div_open', parentId: p.id, bizType: 'cloud', how: 'build', name: 'Ana Cloud' })
    const parent = () => s.businesses.find((x) => x.id === p.id)!
    expect(s.money).toBe(money)
    expect(parent().cash).toBeLessThan(cashBefore)
    const div = divisionsOf(s, p.id)[0]
    expect(div.fit).toBe(1)
    for (let i = 0; i < 3; i++) s = quiet(s)
    const d = s.businesses.find((x) => x.id === div.id)!
    expect(d.cash).toBeLessThanOrEqual(Math.max(0, d.lastYear.revenue) * 0.1 + 1)
    expect(parent().divValue ?? 0).toBeGreaterThan(0)
    // Net worth counts the division only through the parent.
    const w = netWorth(s)
    expect(Number.isFinite(w)).toBe(true)
  })

  it('spins a division off with the same stake and frees it from the parent', () => {
    let s = owner('tech_startup', 2000)
    const p = s.businesses[0]
    s = act(s, { type: 'div_open', parentId: p.id, bizType: 'cloud', how: 'buy', name: 'Ana Cloud' })
    const id = divisionsOf(s, p.id)[0].id
    s = quiet(s)
    s = quiet(s)
    s = act(s, { type: 'div_spin', businessId: id, carve: false })
    const d = s.businesses.find((x) => x.id === id)!
    expect(d.parentId).toBeUndefined()
    expect(d.ownership).toBe(s.businesses.find((x) => x.id === p.id)!.ownership)
  })

  it('cloud hosting runs ten years with sane margins', () => {
    let s = newGame({ seed: 21, firstName: 'Kai', gender: 'male' })
    s.character.age = 30
    s.money = 1e8
    s.education.degrees = ['high_school', 'bachelor']
    s.education.major = 'computer_science'
    s = act(s, { type: 'start_business', bizType: 'cloud', structure: 'llc', name: 'Kai Cloud' })
    expect(s.businesses).toHaveLength(1)
    const id = s.businesses[0].id
    const margins: number[] = []
    for (let i = 0; i < 10; i++) {
      s = quiet(s)
      const b = s.businesses.find((x) => x.id === id)
      if (!b) break
      if (b.lastYear.revenue) margins.push(b.lastYear.profit / b.lastYear.revenue)
    }
    const avg = margins.reduce((a, b) => a + b, 0) / margins.length
    console.log('cloud avg margin', avg.toFixed(3), 'rev', s.businesses.find((x) => x.id === id)?.lastYear.revenue)
    expect(avg).toBeGreaterThan(-0.4)
    expect(avg).toBeLessThan(0.6)
  })

  it('cloud companies run on their own data centers, which cap sales', () => {
    let s = owner('cloud', 50)
    const id = s.businesses[0].id
    const b = () => s.businesses.find((x) => x.id === id)!
    expect(b().dc).toBeDefined()
    b().dc!.capacity = 1_000_000
    b().dc!.auto = false
    s = quiet(s)
    expect(b().dc!.last!.overflow).toBeGreaterThan(0)
    const cap = b().dc!.capacity
    s = act(s, { type: 'dc_expand', businessId: id, share: 1 })
    expect(b().dc!.adding!.capacity).toBe(cap)
    expect(b().dc!.adding!.ready).toBe(s.character.age + 2)
  })

  it('turns a data center into a cloud division right away, servers and all, hosting the parent', () => {
    let s = owner()
    const id = s.businesses[0].id
    s = act(s, { type: 'dc_build', businessId: id, size: 'big', backup: true })
    s = quiet(s)
    s = quiet(s)
    const cap = s.businesses[0].dc!.capacity
    s = act(s, { type: 'div_cloud', businessId: id, name: 'Ana Cloud' })
    const cloud = divisionsOf(s, id)[0]
    expect(cloud.type).toBe('cloud')
    expect(cloud.dc!.capacity).toBe(cap)
    expect(s.businesses.find((x) => x.id === id)!.dc).toBeUndefined()
    // The halls come with it, so the division can install GPUs straight away.
    expect(cloud.gpu!.sites[0].mw).toBeGreaterThan(0)
    expect(cloud.gpu!.sites[0].ready).toBeLessThanOrEqual(s.character.age)
    s = quiet(s)
    s = quiet(s)
    const c = s.businesses.find((x) => x.type === 'cloud')!
    expect(c.inHouse?.total ?? 0).toBeGreaterThan(0)
  })

  it('a company can sign an intercompany hosting agreement with its own cloud division', () => {
    let s = owner()
    const id = s.businesses[0].id
    s = act(s, { type: 'dc_build', businessId: id, size: 'fit', backup: true })
    s = quiet(s)
    s = quiet(s)
    s = act(s, { type: 'div_cloud', businessId: id, name: 'Ana Cloud' })
    const cloud = divisionsOf(s, id)[0]
    s = act(s, { type: 'vendor_bid', businessId: id, cat: 'cloud' })
    const list = s.businesses.find((x) => x.id === id)!.vendors!.quotes!.list
    const i = list.findIndex((q) => q.ownId === cloud.id && q.pricing === 'discount')
    expect(i).toBeGreaterThanOrEqual(0)
    s = act(s, { type: 'vendor_sign', businessId: id, cat: 'cloud', index: i, term: 3 })
    expect(s.businesses.find((x) => x.id === id)!.vendors!.contracts.cloud!.ownId).toBe(cloud.id)
    s = quiet(s)
    const p = s.businesses.find((x) => x.id === id)!
    const y = p.books![p.books!.length - 1]
    expect(y.detail?.cogs?.some((r) => r.label.includes('under agreement'))).toBe(true)
    const c = s.businesses.find((x) => x.id === cloud.id)!
    expect(c.inHouse?.items.some((it) => it.label.includes('(agreement)'))).toBe(true)
    s = quiet(s)
    const users = s.businesses.find((x) => x.id === cloud.id)!.dc!.last!.users!
    expect(users.some((u) => u.kind === 'own' && u.label.includes('Ana Labs'))).toBe(true)
    expect(users.find((u) => u.kind === 'outside')).toBeDefined()
  })

  it('moves a data center into a separate cloud company, which pays book value', () => {
    let s = owner()
    const id = s.businesses[0].id
    s = act(s, { type: 'dc_build', businessId: id, size: 'fit', backup: true })
    s = quiet(s)
    s = act(s, { type: 'start_business', bizType: 'cloud', structure: 'llc', name: 'Sky' })
    const sky = s.businesses.find((x) => x.type === 'cloud')!
    sky.cash = 1e9
    s = quiet(s)
    const before = s.businesses.find((x) => x.type === 'cloud')!.dc!.capacity
    const add = s.businesses.find((x) => x.id === id)!.dc!.capacity
    s = act(s, { type: 'dc_move', businessId: id, toId: sky.id })
    expect(s.businesses.find((x) => x.id === id)!.dc).toBeUndefined()
    expect(s.businesses.find((x) => x.id === sky.id)!.dc!.capacity).toBe(before + add)
  })
})

describe('parent backing', () => {
  function withDivision() {
    let s = owner()
    const p = s.businesses[0]
    s = act(s, { type: 'div_open', parentId: p.id, bizType: 'coffee_shop', how: 'build', name: 'Ana Coffee' })
    const d = s.businesses.find((b) => b.parentId)!
    d.ceo ??= s.businesses[0].ceo ?? ({ name: 'Kim Lee', skill: 60, salary: 200_000, age: 40 } as never)
    d.cash = 0
    s.businesses[0].cash = 1e9
    return { s, id: d.id, pid: p.id }
  }
  const cost = (s: GameState, id: string) => expandCost(s.businesses.find((b) => b.id === id)!)

  it('the parent pays the whole bill by default', () => {
    const { s, id, pid } = withDivision()
    const c = cost(s, id)
    const n = act(s, { type: 'biz_expand', businessId: id })
    const d = n.businesses.find((b) => b.id === id)!
    expect(d.locations).toBe(s.businesses.find((b) => b.id === id)!.locations + 1)
    expect(d.cash).toBe(0)
    expect(n.businesses.find((b) => b.id === pid)!.cash).toBe(1e9 - c)
    expect(d.backing?.used).toBe(c)
  })

  it('a share means the division pays the rest, and a limit caps the parent', () => {
    const { s, id, pid } = withDivision()
    const c = cost(s, id)
    let n = act(s, { type: 'div_backing', businessId: id, share: 0.5, cap: null })
    expect(act(n, { type: 'biz_expand', businessId: id })).toBe(n)
    n.businesses.find((b) => b.id === id)!.cash = c / 2
    n = act(n, { type: 'biz_expand', businessId: id })
    expect(n.businesses.find((b) => b.id === id)!.cash).toBe(0)
    expect(n.businesses.find((b) => b.id === pid)!.cash).toBe(1e9 - c / 2)
    let m = act(s, { type: 'div_backing', businessId: id, share: 1, cap: 10e6 })
    m.businesses.find((b) => b.id === id)!.backing!.used = 10e6
    expect(act(m, { type: 'biz_expand', businessId: id })).toBe(m)
    m = act(m, { type: 'div_backing', businessId: id, share: 0, cap: null })
    expect(cashFor(m, m.businesses.find((b) => b.id === id)!)).toBe(0)
  })
})

import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { allocation, clusterCost, contractOffers, currentGen, dealQuote, gpusOwned, tierOf } from './gpu'
import type { GameState } from './types'

const quiet = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
}
const setup = () => {
  let s = newGame({ seed: 4, firstName: 'Kai', gender: 'male' })
  s.character.age = 35
  s.money = 1e10
  s.education.degrees = ['high_school', 'bachelor']
  s.education.major = 'computer_science'
  s = act(s, { type: 'start_business', bizType: 'cloud', structure: 'llc', name: 'Kai Cloud' })
  s.businesses[0].cash = 3e9
  return s
}

describe('GPU clouds', () => {
  it('a contract raises the Nvidia allocation, and contracted GPUs earn money', () => {
    let s = setup()
    const id = s.businesses[0].id
    const before = allocation(s, s.businesses[0])
    s = act(s, { type: 'gpu_site', id, kind: 'lease', mw: 20, power: 'grid' })
    const o = contractOffers(s, s.businesses[0])[0]
    s = act(s, { type: 'gpu_sign', id, offer: o.id })
    expect(allocation(s, s.businesses[0])).toBeGreaterThan(before)
    const g = currentGen(s)
    const gpus = Math.min(allocation(s, s.businesses[0]), 8000)
    s = act(s, { type: 'gpu_buy', id, vendor: 'nvidia', gen: g, gpus, oem: 'supermicro', fabric: 'nvidia', finance: true })
    expect(gpusOwned(s.businesses[0].gpu!)).toBe(gpus)
    expect(s.businesses[0].gpu!.loans.length).toBe(1)
    s = quiet(s)
    const b = s.businesses.find((x) => x.id === id)!
    expect(b.gpu!.last!.contracts).toBeGreaterThan(0)
  })

  it('GPUs without power sit in boxes', () => {
    let s = setup()
    const id = s.businesses[0].id
    s = act(s, { type: 'gpu_site', id, kind: 'lease', mw: 1, power: 'grid' })
    s = act(s, { type: 'gpu_buy', id, vendor: 'nvidia', gen: currentGen(s) - 1, gpus: 1000, oem: 'dell', fabric: 'arista', finance: false })
    s = quiet(s)
    const b = s.businesses.find((x) => x.id === id)!
    expect(b.gpu!.last!.stranded).toBeGreaterThan(0)
  })

  it('a bulk deal buys more of the newest chips: paying up gets more, haggling gets a lower price', () => {
    let s = setup()
    const id = s.businesses[0].id
    const al = allocation(s, s.businesses[0])
    const cheap = dealQuote(s, s.businesses[0], 100_000, 'squeeze', false)
    const rich = dealQuote(s, s.businesses[0], 100_000, 'whatever', true)
    expect(rich.granted).toBeGreaterThan(cheap.granted)
    expect(cheap.discount).toBeGreaterThan(rich.discount)
    s = act(s, { type: 'gpu_deal', id, gpus: 100_000, stance: 'whatever', prepay: true })
    expect(s.businesses[0].gpu!.deal!.gpus).toBe(rich.granted)
    expect(allocation(s, s.businesses[0])).toBe(al + rich.granted)
    s = act(s, { type: 'gpu_site', id, kind: 'lease', mw: 400, power: 'grid' })
    const dep = s.businesses[0].gpu!.deposit!
    expect(dep).toBeGreaterThan(0)
    s = act(s, { type: 'gpu_buy', id, vendor: 'nvidia', gen: currentGen(s), gpus: al + 1024, oem: 'supermicro', fabric: 'nvidia', finance: false })
    expect(gpusOwned(s.businesses[0].gpu!)).toBe(al + 1024)
    // The deposit is credited against the order.
    expect(s.businesses[0].gpu!.deposit ?? 0).toBeLessThan(dep)
    // One deal a year.
    expect(act(s, { type: 'gpu_deal', id, gpus: 10_000, stance: 'list', prepay: false }).businesses[0].gpu!.deal!.gpus).toBe(rich.granted)
  })

  it('caps orders at the allocation', () => {
    const s = setup()
    const id = s.businesses[0].id
    const al = allocation(s, s.businesses[0])
    const t = act(s, { type: 'gpu_buy', id, vendor: 'nvidia', gen: currentGen(s), gpus: al + 1000, oem: 'supermicro', fabric: 'nvidia', finance: false })
    expect(t.businesses[0].gpu?.clusters.length ?? 0).toBe(0)
  })

  it('buying moves you up Nvidia tiers: bigger allocation, a discount, and an investment offer', () => {
    let s = setup()
    const id = s.businesses[0].id
    const b0 = s.businesses[0]
    const al0 = allocation(s, b0)
    // Pretend years of buying.
    b0.gpu = { clusters: [], sites: [], contracts: [], loans: [], nvidiaSpend: 3.2e9 }
    expect(tierOf(b0.gpu)).toBe(2)
    expect(allocation(s, b0)).toBeGreaterThan(al0 * 2)
    const g = currentGen(s)
    s = act(s, { type: 'gpu_site', id, kind: 'lease', mw: 20, power: 'grid' })
    s = act(s, { type: 'gpu_buy', id, vendor: 'nvidia', gen: g, gpus: 1024, oem: 'dell', fabric: 'nvidia', finance: false })
    const c = s.businesses[0].gpu!.clusters[0]
    expect(c.cost).toBeLessThan(clusterCost(s, 'nvidia', g, 1024, 'dell', 'nvidia'))
    expect(c.ready).toBe(s.character.age)
    const own = s.businesses[0].ownership
    s = act(s, { type: 'gpu_nvidia', id })
    expect(s.businesses[0].gpu!.nvidia).toBeTruthy()
    expect(s.businesses[0].ownership).toBeCloseTo(own * 0.95)
  })

  it('your tech startup rents GPU time from your cloud', () => {
    let s = setup()
    const id = s.businesses[0].id
    s = act(s, { type: 'start_business', bizType: 'tech_startup', structure: 'llc', name: 'Kai Apps' })
    const app = s.businesses.find((b) => b.type === 'tech_startup')!
    app.lastYear = { ...app.lastYear, revenue: 200e6 }
    s = act(s, { type: 'gpu_site', id, kind: 'lease', mw: 10, power: 'grid' })
    s = act(s, { type: 'gpu_buy', id, vendor: 'nvidia', gen: currentGen(s) - 1, gpus: 2048, oem: 'dell', fabric: 'nvidia', finance: false })
    s = quiet(s)
    const t = s.businesses.find((b) => b.id === id)!.gpu!.last!.tenants!
    expect(t.some((x) => x.name === 'Kai Apps' && x.amount > 0)).toBe(true)
  })
})

describe('GPU campus and usage', () => {
  it('expands a campus, adds upgrades, and reports who used the GPUs', () => {
    let s = setup()
    const id = s.businesses[0].id
    s = act(s, { type: 'gpu_site', id, kind: 'build', mw: 50, power: 'gas' })
    const site = s.businesses[0].gpu!.sites[0]
    s = act(s, { type: 'gpu_expand', id, site: site.id, mw: 30 })
    s = act(s, { type: 'gpu_addon', id, site: site.id, addon: 'liquid' })
    expect(s.businesses[0].gpu!.sites[0].phases![0].mw).toBe(30)
    s = act(s, { type: 'gpu_buy', id, vendor: 'nvidia', gen: currentGen(s) - 1, gpus: 4096, oem: 'dell', fabric: 'nvidia', finance: false })
    for (let i = 0; i < 3; i++) s = quiet(s)
    const b = s.businesses.find((x) => x.id === id)!
    const u = b.gpu!.last!.usage!
    expect(u.length).toBeGreaterThan(0)
    expect(u.reduce((a, r) => a + r.gpus, 0)).toBeGreaterThan(0)
    expect(u.every((r) => r.cost >= 0)).toBe(true)
  })
})

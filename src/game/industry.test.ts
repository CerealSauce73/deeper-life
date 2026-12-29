import { describe, expect, it } from 'vitest'
import { BUSINESSES, execTitle, reserve } from './business'
import { act, ageUp, newGame } from './engine'
import { INDUSTRIES, bankCapitalNeed, drugPatients, drugRevenue, kpis, orgChart, pharmaYear } from './industry'
import { refreshMarket } from './realestate'
import { Rng } from './rng'
import type { BusinessType, GameState } from './types'

function owner(type: BusinessType, seed = 4): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'female' })
  s.character.age = 32
  s.stats = { health: 90, happiness: 80, smarts: 80, looks: 70 }
  s.education.degrees = ['high_school', 'bachelor', 'mba', 'law', 'medicine']
  s.education.major = 'engineering'
  s.money = 200_000_000
  refreshMarket(s, new Rng(seed))
  return act(s, { type: 'start_business', bizType: type, structure: 'llc', name: 'Testco' })
}
const year = (s: GameState) => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true } }
}

describe('how each industry works', () => {
  it('gives every type an org chart, a key hire and real numbers', () => {
    for (const type of Object.keys(BUSINESSES) as BusinessType[]) {
      if (BUSINESSES[type].buyOnly) continue
      const def = INDUSTRIES[type]
      const total = def.roles.reduce((sum, [, share]) => sum + share, 0)
      expect(Math.abs(total - 1), type).toBeLessThan(0.02)
      expect(def.lead.title.length, type).toBeGreaterThan(2)
      let s = owner(type)
      expect(s.businesses.length, type).toBe(1)
      s = year(year(s))
      const b = s.businesses[0]
      if (!b) continue
      for (const k of kpis(s, b)) expect(k.value, `${type} ${k.label}`).not.toMatch(/NaN|Infinity/)
      expect(orgChart(b, 100).length).toBe(def.roles.length)
      expect(execTitle(b, 'lead')).toBe(def.lead.title)
    }
  })

  it('makes the lever change the money', () => {
    const run = (value: string) => {
      let s = owner('retail_store', 9)
      s = act(s, { type: 'biz_lever', businessId: s.businesses[0].id, value })
      return year(s).businesses[0].lastYear.revenue
    }
    expect(run('deep')).toBeGreaterThan(run('lean'))
  })

  it('keeps a bank above its capital requirement', () => {
    const s = owner('bank')
    const b = s.businesses[0]
    b.lastYear.revenue = 50_000_000
    expect(reserve(b)).toBeGreaterThanOrEqual(bankCapitalNeed(b))
  })

  it('lets drug patents run out', () => {
    const s = owner('pharma')
    const b = s.businesses[0]
    b.model = { drugs: [{ name: 'Testa', peak: 100, sales: 100, years: 9, patent: 1 }], pipeline: [] }
    b.scale = 101
    const rng = new Rng(2)
    pharmaYear(s, b, rng, 50, 0)
    pharmaYear(s, b, rng, 50, 0)
    const d = b.model.drugs!.find((x) => x.name === 'Testa')!
    expect(d.sales).toBeLessThan(30)
  })

  it('prices a cancer drug at cost: far less revenue, many more patients, a big image boost', () => {
    let s = owner('pharma')
    const b = s.businesses[0]
    b.model = { drugs: [{ name: 'Curamab', peak: 300, sales: 300, years: 3, patent: 7, area: 'Cancer immunotherapy' }], pipeline: [] }
    b.scale = 301
    const image = s.renown.image
    const before = drugPatients(b.model.drugs![0])
    s = act(s, { type: 'drug_price', businessId: b.id, drug: 'Curamab', price: 'cost' })
    const d = s.businesses[0].model!.drugs![0]
    expect(d.price).toBe('cost')
    expect(s.renown.image).toBeGreaterThan(image + 10)
    expect(drugPatients(d)).toBeGreaterThan(before)
    expect(drugRevenue(d)).toBeLessThan(100)
    const x = s.businesses[0]
    const img = s.renown.image
    pharmaYear(s, x, new Rng(3), 50, 0)
    expect(x.scale).toBeLessThan(120)
    expect(s.renown.image).toBeGreaterThan(img)
    s = act(s, { type: 'drug_price', businessId: x.id, drug: 'Curamab', price: 'list' })
    expect(s.renown.image).toBeLessThan(img)
  })

  it('lets you hire the industry lead', () => {
    let s = owner('restaurant')
    s = act(s, { type: 'biz_hire', businessId: s.businesses[0].id, role: 'lead' })
    expect(s.businesses[0].execs.lead).toBeTruthy()
    expect(s.log.some((l) => l.text.includes('Executive chef'))).toBe(true)
  })
})

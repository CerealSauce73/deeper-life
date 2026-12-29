import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { holdingOf } from './holdings'
import { migrate } from './migrate'
import type { GameState } from './types'
import { bottlePrice, clubsFor, expectedScore, vineQuote, vineValue, wineOf, wineTotals, type VineBuy } from './vineyards'

function rich(money = 2e9): GameState {
  const s = newGame({ seed: 11, firstName: 'Test', gender: 'male', city: 'us/fl/tampa' })
  s.character.age = 40
  s.log = []
  s.pending = []
  s.money = money
  return s
}
const year = (s: GameState) => {
  s = ageUp(s)
  s.pending = []
  s.actionsThisYear = []
  return s
}
const napa: VineBuy = { region: 'napa', site: 'premier', acres: 40, grape: 'cabernet', established: true, name: 'Test Ridge' }

describe('vineyards', () => {
  it('buys a producing Napa vineyard that makes a scored vintage every year', () => {
    let s = rich()
    const q = vineQuote(s, napa)
    s = act(s, { type: 'vine_buy', ...napa })
    const v = wineOf(s).vineyards[0]
    expect(v.name).toBe('Test Ridge')
    expect(s.money).toBe(2e9 - q.total)
    for (let i = 0; i < 4; i++) s = year(s)
    const x = wineOf(s).vineyards[0]
    expect(x.vintages.length).toBe(4)
    for (const vt of x.vintages) {
      expect(vt.score).toBeGreaterThanOrEqual(72)
      expect(vt.score).toBeLessThanOrEqual(100)
      expect(vt.cases).toBeGreaterThan(1000)
    }
    expect(x.books!.revenue).toBeGreaterThan(0)
    expect(vineValue(s, x)).toBeGreaterThan(q.land * 0.8)
  })

  it('needs three years before bare land gives a crop', () => {
    let s = rich()
    s = act(s, { type: 'vine_buy', ...napa, established: false })
    s = year(s)
    s = year(s)
    expect(wineOf(s).vineyards[0].vintages.length).toBe(0)
    s = year(s)
    expect(wineOf(s).vineyards[0].vintages.length).toBe(1)
  })

  it('scores better with a legend, caves and a reserve style, and prices up with it', () => {
    let s = rich()
    s = act(s, { type: 'vine_buy', ...napa, region: 'burgundy', site: 'grand', acres: 5, grape: 'pinot_noir' })
    const id = wineOf(s).vineyards[0].id
    const before = expectedScore(s, wineOf(s).vineyards[0])
    s = act(s, { type: 'vine_winemaker', id, tier: 'legend' })
    s = act(s, { type: 'vine_set', id, set: { style: 'reserve' } })
    s = act(s, { type: 'vine_build', id, upgrade: 'caves' })
    s = year(s)
    s = year(s)
    const v = wineOf(s).vineyards[0]
    expect(v.upgrades).toContain('caves')
    expect(expectedScore(s, v)).toBeGreaterThanOrEqual(before + 4)
    expect(bottlePrice(v, 98)).toBeGreaterThan(500)
  })

  it('takes cases home to the cellar and drinks them', () => {
    let s = rich()
    s = act(s, { type: 'vine_buy', ...napa, acres: 10 })
    const id = wineOf(s).vineyards[0].id
    s = act(s, { type: 'vine_set', id, set: { library: 0.2 } })
    s = year(s)
    const vt = wineOf(s).vineyards[0].vintages[0]
    expect(vt.library).toBeGreaterThan(0)
    s = act(s, { type: 'vine_cellar', id, year: vt.year, cases: 5 })
    const item = s.lifestyle.items.find((i) => i.kind === 'own_wine')!
    expect(item.category).toBe('wine')
    expect(item.score).toBe(vt.score)
    s = act(s, { type: 'drink_wine', itemId: item.id })
    expect(s.lifestyle.items.some((i) => i.kind === 'own_wine')).toBe(false)
  })

  it('moves vineyards under a wine company with combined books', () => {
    let s = rich()
    s = act(s, { type: 'vine_buy', ...napa })
    s = act(s, { type: 'vine_buy', ...napa, region: 'sonoma', grape: 'pinot_noir', name: 'Coast' })
    s = act(s, { type: 'hold_form', kind: 'wine', name: 'Test Wine Estates' })
    s = act(s, { type: 'hold_move', kind: 'wine' })
    expect(holdingOf(s, 'wine')?.name).toBe('Test Wine Estates')
    expect(wineOf(s).vineyards.every((v) => v.held)).toBe(true)
    s = year(s)
    const t = wineTotals(s)
    expect(t.count).toBe(2)
    expect(t.revenue).toBeGreaterThan(0)
    expect(migrate(JSON.parse(JSON.stringify(s)))!.wine?.vineyards.length).toBe(2)
  })

  it('makes a reasonable living from good land', () => {
    let s = rich()
    s = act(s, { type: 'vine_buy', ...napa })
    let profit = 0
    for (let i = 0; i < 8; i++) {
      s = year(s)
      profit += wineOf(s).vineyards[0].lastProfit
    }
    const v = wineOf(s).vineyards[0]
    const yieldOnCost = profit / 8 / v.boughtFor
    expect(yieldOnCost).toBeGreaterThan(0)
    expect(yieldOnCost).toBeLessThan(0.25)
  })
})

describe('house wine', () => {
  it('pours only at the clubs you pick', () => {
    let s = rich()
    const club = { plan: 'country_club', cityId: 'us/fl/tampa', site: 'suburbs', style: 'parkland', architect: 'ashby' } as const
    s = act(s, { type: 'build_golf', ...club, name: 'Top Club' })
    s = act(s, { type: 'build_golf', ...club, architect: 'hollis', name: 'Small Club' })
    for (let i = 0; i < 4; i++) s = year(s)
    const [top, small] = s.estates!.golf
    top.members = small.members = 400
    s = act(s, { type: 'vine_buy', ...napa })
    const id = wineOf(s).vineyards[0].id
    s = act(s, { type: 'vine_set', id, set: { club: top.id, on: true } })
    expect(clubsFor(s, wineOf(s).vineyards[0]).map((c) => c.name)).toEqual(['Top Club'])
    s = year(s)
    expect(wineOf(s).vineyards[0].books!.lines['Poured at your venues']).toBeGreaterThan(0)
    s = act(s, { type: 'vine_set', id, set: { club: top.id, on: false } })
    expect(clubsFor(s, wineOf(s).vineyards[0])).toEqual([])
  })

  it('lets you change a winemaker hired by mistake the same year, for free', () => {
    let s = rich()
    s = act(s, { type: 'vine_buy', ...napa, acres: 5 })
    const id = wineOf(s).vineyards[0].id
    const rep = wineOf(s).vineyards[0].rep
    s = act(s, { type: 'vine_winemaker', id, tier: 'legend' })
    s = act(s, { type: 'vine_winemaker', id, tier: 'rising' })
    expect(wineOf(s).vineyards[0].winemaker).toBe('rising')
    expect(wineOf(s).vineyards[0].rep).toBe(rep)
  })

  it('records where every case of a vintage went', () => {
    let s = rich()
    s = act(s, { type: 'vine_buy', ...napa })
    for (let i = 0; i < 3; i++) s = year(s)
    const vt = wineOf(s).vineyards[0].vintages[0]
    const went = Object.values(vt.went ?? {}).reduce((a, b) => a + b, 0)
    expect(went).toBeGreaterThan(0)
    expect(went + vt.left + vt.library).toBe(vt.cases)
  })
})

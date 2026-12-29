import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { netWorth } from './money'
import { nonprofitsOf, orgOf, thinkTankPull } from './nonprofit'
import { moonOf, moonValue, nextMilestone } from './moonshot'
import { valuation } from './business'
import type { GameState } from './types'

const quiet = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
}

function rich(money = 5e9): GameState {
  const s = newGame({ seed: 41, firstName: 'Ada', gender: 'female' })
  s.character.age = 45
  s.money = money
  s.lastYear.income = 100e6
  return s
}

describe('nonprofits', () => {
  it('founds an institute, runs programs to breakthroughs, licenses and sells royalties', () => {
    let s = rich()
    const worth = netWorth(s)
    s = act(s, { type: 'np_found', npType: 'research_institute', name: 'Ada Institute', amount: 1e9, field: 'immunotherapy' })
    const o = nonprofitsOf(s).orgs[0]
    expect(o.endowment).toBe(1e9)
    // The gift leaves your net worth; the deduction gives some back.
    expect(netWorth(s)).toBeLessThan(worth - 1e9 + 30e6)
    expect(s.money).toBeGreaterThan(5e9 - 1e9)
    s = act(s, { type: 'np_program', id: o.id, field: 'gene_therapy' })
    s = act(s, { type: 'np_program', id: o.id, field: 'climate_tech' })
    expect(orgOf(s, o.id)!.programs).toHaveLength(3)
    // A museum can't run labs.
    expect(act(s, { type: 'np_found', npType: 'museum', name: 'M', amount: 30e6, field: 'alzheimers' }).nonprofits!.orgs).toHaveLength(1)
    s = act(s, { type: 'np_set', id: o.id, spending: 'bold' })
    for (let i = 0; i < 15; i++) s = quiet(s)
    const x = orgOf(s, o.id)!
    expect(x.lastYear.spent).toBeGreaterThan(0)
    expect(x.programs.reduce((n, p) => n + p.breakthroughs, 0)).toBeGreaterThan(0)
    const drug = x.assets.find((a) => a.kind === 'drug' && a.status === 'open')
    if (drug) {
      s = act(s, { type: 'np_license', id: o.id, assetId: drug.id, to: 'pharma' })
      expect(orgOf(s, o.id)!.assets.find((a) => a.id === drug.id)!.status).toBe('licensed')
      const before = orgOf(s, o.id)!.endowment
      s = act(s, { type: 'np_sell_royalty', id: o.id, assetId: drug.id })
      expect(orgOf(s, o.id)!.endowment).toBeGreaterThan(before)
    }
  })

  it('licenses a breakthrough to your own drug company', () => {
    let s = rich()
    s.education.degrees.push('bachelor')
    s.education.major = 'biology'
    s = act(s, { type: 'start_business', bizType: 'pharma', structure: 'llc', name: 'Ada Pharma' })
    const b = s.businesses[0]
    b.cash = 1e9
    s = act(s, { type: 'np_found', npType: 'disease_foundation', name: 'Cure Fund', amount: 10e6, field: 'rare_disease' })
    const o = nonprofitsOf(s).orgs[0]
    s.nonprofits!.orgs[0].assets.push({ id: 'a1', name: 'CUR-101', field: 'rare_disease', kind: 'drug', peak: 2e9, status: 'open' })
    const pipe = (b.model?.pipeline ?? []).length
    s = act(s, { type: 'np_license', id: o.id, assetId: 'a1', to: b.id })
    expect(s.businesses[0].model!.pipeline!.some((p) => p.name === 'CUR-101' && p.phase === 3)).toBe(true)
    expect(s.businesses[0].model!.pipeline!.length).toBeGreaterThan(pipe)
    expect(s.businesses[0].cash).toBe(1e9 - 60e6)
    expect(orgOf(s, o.id)!.assets[0].licensee).toBe('Ada Pharma')
  })

  it('think tanks add pull, self-dealing gets caught, prizes pay out or expire', () => {
    let s = rich()
    s = act(s, { type: 'np_found', npType: 'think_tank', name: 'Policy Shop', amount: 50e6 })
    expect(thinkTankPull(s)).toBeGreaterThan(0)
    const id = nonprofitsOf(s).orgs[0].id
    s = act(s, { type: 'np_perks', id })
    expect(nonprofitsOf(s).orgs[0].perks).toBeGreaterThan(0)
    s = act(s, { type: 'np_prize', challenge: 'ocean' })
    s = act(s, { type: 'np_prize', challenge: 'lunar' })
    expect(nonprofitsOf(s).prizes).toHaveLength(2)
    for (let i = 0; i < 12; i++) s = quiet(s)
    expect(nonprofitsOf(s).prizes).toHaveLength(0)
    expect(nonprofitsOf(s).orgs[0].perks ?? 0).toBe(0)
  })
})

describe('moonshots', () => {
  it('burns money chasing milestones, re-prices on success and raises rounds', () => {
    let s = rich()
    s.education.degrees.push('bachelor')
    s.education.major = 'engineering'
    s = act(s, { type: 'start_business', bizType: 'space', structure: 'llc', name: 'Ada Space' })
    const id = s.businesses[0].id
    expect(nextMilestone(s.businesses[0])!.id).toBe('engine')
    s = act(s, { type: 'moon_burn', id, burn: 'all_in' })
    s = act(s, { type: 'moon_raise', id, stake: 0.2 })
    s = quiet(s)
    expect(s.businesses[0].lastYear.costs).toBeGreaterThan(s.businesses[0].lastYear.revenue * 5)
    for (let i = 0; i < 12; i++) {
      s.businesses[0].cash = Math.max(s.businesses[0].cash, 5e9)
      s = quiet(s)
    }
    const b = s.businesses[0]
    expect(moonOf(b).done.length).toBeGreaterThan(0)
    expect(moonValue(b)).toBeGreaterThan(300e6)
    expect(valuation(b)).toBeGreaterThanOrEqual(moonValue(b))
  })
})

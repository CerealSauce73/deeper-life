import { describe, expect, it } from 'vitest'
import { act, newGame } from './engine'
import { generateLand } from './realestate'
import { Rng } from './rng'
import { equityNeeded, groundbreakProblem, skyPlan, skyProblem, skyTick } from './skyscraper'
import type { GameState, Property } from './types'

const NYC = 'us/ny/new-york-city'

function developer(): { s: GameState; p: Property } {
  const s = newGame({ seed: 4, firstName: 'Test', gender: 'male', city: NYC })
  s.character.age = 45
  s.log = []
  s.pending = []
  s.money = 3_000_000_000
  const p = { ...generateLand(s, new Rng(2), 'downtown', NYC), id: 'lot1', zoning: 'commercial' as const, acres: 1.5, boughtFor: 1 }
  s.properties.push(p)
  return { s, p }
}

/** No luck either way: approval waits for the third year, and no strikes or overruns. */
const lucky = () => ({ chance: (x: number) => x >= 1, next: () => 0.5, int: (a: number) => a, pick: <T>(a: T[]) => a[0] }) as unknown as Rng

describe('skyscrapers', () => {
  it('only goes on downtown commercial land in big cities, and pencils out in NYC', () => {
    const { s, p } = developer()
    expect(skyProblem(s, p, 'supertall')).toBeNull()
    expect(skyProblem(s, { ...p, location: 'suburbs' }, 'high_rise')).toBe('Only downtown')
    expect(skyProblem(s, { ...p, zoning: 'residential' }, 'high_rise')).toBe('Needs commercial zoning')
    const plan = skyPlan(s, p, 'skyscraper', 'office', 1)
    expect(plan.cost).toBeGreaterThan(400_000_000)
    expect(plan.cost).toBeLessThan(1_500_000_000)
    expect(plan.profit).toBeGreaterThan(0)
    expect(plan.yieldOnCost).toBeGreaterThan(0.04)
    expect(plan.yieldOnCost).toBeLessThan(0.12)
  })

  it('goes from plans to an open tower with named tenants and your own penthouse', () => {
    const d = developer()
    let s = act(d.s, { type: 'sky_propose', propertyId: 'lot1', tier: 'skyscraper', mix: 'office', penthouse: 1, ownName: true, plaza: true })
    let p = s.properties.find((x) => x.id === 'lot1')!
    expect(p.sky?.stage).toBe('approval')
    expect(p.sky?.name).toBe(`${s.character.lastName} Tower`)
    expect(p.llc).toBeTruthy()

    // Approval always comes by the third year.
    for (let i = 0; i < 3 && p.sky!.stage === 'approval'; i++) skyTick(s, lucky())
    expect(p.sky!.stage).toBe('approved')

    // Sign anchors until the bank is happy, then break ground with a loan.
    for (let i = 0; i < 10 && groundbreakProblem(s, p, 'loan'); i++) {
      skyTick(s, new Rng(10 + i))
      while (p.sky!.offers.length) {
        s.pending = []
        const next = act(s, { type: 'sky_sign', propertyId: 'lot1', index: 0 })
        if (next === s) break
        s = next
        p = s.properties.find((x) => x.id === 'lot1')!
      }
    }
    expect(p.sky!.anchors.length).toBeGreaterThan(0)
    const before = s.money
    s.pending = []
    s = act(s, { type: 'sky_break', propertyId: 'lot1', financing: 'loan' })
    p = s.properties.find((x) => x.id === 'lot1')!
    expect(p.sky!.stage).toBe('construction')
    expect(before - s.money).toBe(equityNeeded({ ...p.sky!, cost: p.sky!.cost }, 'loan'))
    expect(s.loans.some((l) => l.propertyId === 'lot1' && l.kind === 'construction')).toBe(true)

    for (let i = 0; i < 8 && p.sky!.stage !== 'open'; i++) skyTick(s, lucky())
    expect(p.sky!.stage).toBe('open')
    expect(p.kind).toBe('office')
    expect(s.loans.some((l) => l.propertyId === 'lot1' && l.kind === 'mortgage')).toBe(true)
    const home = s.properties.find((x) => x.address.startsWith('Penthouse'))
    expect(home).toBeTruthy()
    expect(home!.value).toBeGreaterThan(5_000_000)

    // A year open: one occupancy for the small tenants, rent comes in.
    const y = skyTick(s, lucky())
    expect(p.sky!.smallOcc).toBeGreaterThan(0.25)
    expect(y.income).toBeGreaterThan(0)
    expect(p.value).toBeGreaterThan(p.sky!.cost * 0.6)
  })

  it('abandoning plans keeps the land', () => {
    const d = developer()
    let s = act(d.s, { type: 'sky_propose', propertyId: 'lot1', tier: 'high_rise', mix: 'residential', penthouse: 0, ownName: false, plaza: false })
    s.pending = []
    s = act(s, { type: 'sky_abandon', propertyId: 'lot1' })
    const p = s.properties.find((x) => x.id === 'lot1')!
    expect(p.sky).toBeUndefined()
    expect(p.kind).toBe('land')
  })
})

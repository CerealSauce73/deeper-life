import { describe, expect, it } from 'vitest'
import { act, newGame } from './engine'
import { INSURANCE_LIMIT, LLC_YEARLY, liabilityTick, llcCost, stakePrice } from './llc'
import { TYPICAL_CITY } from './places'
import { completedBuilding, generateLand, myShare, realEstateTick } from './realestate'
import { Rng } from './rng'
import type { GameState, Property } from './types'

function landlord(): { s: GameState; p: Property } {
  const s = newGame({ seed: 8, firstName: 'Test', gender: 'female', city: TYPICAL_CITY })
  s.character.age = 40
  s.log = []
  s.pending = []
  s.money = 1_000_000
  const lot = { ...generateLand(s, new Rng(1), 'suburbs'), zoning: 'residential' as const, acres: 2 }
  const p = { ...completedBuilding(lot, 'apartment_complex', s.market.index), id: 'apt1', use: 'rental' as const, boughtFor: 1 }
  s.properties.push(p)
  return { s, p }
}

/** An Rng that always hits: every chance passes and every roll is the top of its range. */
const sure = () => ({ chance: () => true, next: () => 0.99, int: (_a: number, b: number) => b, pick: <T>(a: T[]) => a[0] }) as unknown as Rng

describe('property LLCs', () => {
  it('forming one costs a filing fee plus title work, and charges yearly fees', () => {
    const l = landlord()
    let s = l.s
    const p = l.p
    const cost = llcCost(p)
    s = act(s, { type: 'llc_form', propertyId: p.id })
    expect(s.money).toBe(1_000_000 - cost)
    expect(s.properties[0].llc?.name).toMatch(/LLC$/)
    const { expenses } = realEstateTick(s, new Rng(3))
    expect(expenses).toBeGreaterThanOrEqual(LLC_YEARLY)
  })

  it("your home stays in your name", () => {
    const { s } = landlord()
    s.properties[0].use = 'residence'
    expect(act(s, { type: 'llc_form', propertyId: 'apt1' })).toBe(s)
  })

  it('a big lawsuit takes your own money without an LLC, and only the building with one', () => {
    const a = landlord()
    liabilityTick(a.s, sure())
    expect(a.s.money).toBe(1_000_000 - (15_000_000 - INSURANCE_LIMIT))

    const b = landlord()
    b.s.properties[0].llc = { name: 'Oak Road Holdings LLC', formed: 40 }
    liabilityTick(b.s, sure())
    expect(b.s.money).toBe(1_000_000)
    expect(b.s.properties).toHaveLength(0)
    expect(b.s.log.some((l) => l.text.includes('went bankrupt'))).toBe(true)
  })

  it('selling a stake brings in cash and shares the rent', () => {
    const l = landlord()
    let s = l.s
    const p = l.p
    s.properties[0].llc = { name: 'Oak Road Holdings LLC', formed: 40 }
    const price = stakePrice(p, 0.25)
    s = act(s, { type: 'llc_sell_stake', propertyId: p.id, share: 0.25 })
    expect(s.money).toBe(1_000_000 + price)
    expect(myShare(s.properties[0])).toBeCloseTo(0.75)
    s.pending = []
    s = act(s, { type: 'llc_sell_stake', propertyId: p.id, share: 0.25 })
    expect(myShare(s.properties[0])).toBeCloseTo(0.75)
  })
})

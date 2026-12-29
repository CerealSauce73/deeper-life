import { TYPICAL_CITY } from './places'
import { describe, expect, it } from 'vitest'
import { busyPenalty } from './business'
import { act, ageUp, newGame } from './engine'
import { NAMING_GIFT } from './fame'
import { lifestyleCosts, relief, richRank, status } from './luxury'
import { migrate } from './migrate'
import { netWorth } from './money'
import { campaignProblem, politicsTick, winChance } from './politics'
import { refreshMarket } from './realestate'
import { Rng } from './rng'
import { ESTATE_EXEMPTION, settleEstate } from './tax'
import type { GameState } from './types'

function adult(tweak: (s: GameState) => void = () => {}, seed = 77): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = 40
  s.log = []
  s.stats = { health: 80, happiness: 80, smarts: 80, looks: 80 }
  refreshMarket(s, new Rng(seed))
  tweak(s)
  return s
}

const quietYear = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true } }
}

describe('luxury', () => {
  it('buys a yacht, counts it in net worth and charges crew and upkeep', () => {
    let s = adult((x) => (x.money = 5_000_000))
    const worth = netWorth(s)
    s = act(s, { type: 'buy_luxury', kind: 'sunseeker_68' })
    expect(s.lifestyle.items).toHaveLength(1)
    expect(s.money).toBe(0)
    expect(netWorth(s)).toBe(worth)
    expect(lifestyleCosts(s).items).toBe(Math.round(5_000_000 * 0.08) + 300_000)
    expect(status(s)).toBeGreaterThan(0)
    s = quietYear(s)
    expect(s.lastYear.expenses).toBeGreaterThan(400_000)
  })

  it('a receptionist needs a real office, and office and staff ease a busy schedule', () => {
    let s = adult((x) => (x.money = 2_000_000))
    expect(act(s, { type: 'hire_staff', role: 'receptionist' })).toBe(s)
    s = act(s, { type: 'office_lease', location: 'downtown', grade: 'class_a', sqft: 1_500, term: 3 })
    s = act(s, { type: 'hire_staff', role: 'receptionist' })
    s = act(s, { type: 'hire_staff', role: 'assistant' })
    expect(s.lifestyle.staff.receptionist).toBeTruthy()
    expect(relief(s)).toBe(3 + 2 + 5)
    // Moving home sends the receptionist away.
    s = act(s, { type: 'set_office', office: 'home' })
    expect(s.lifestyle.staff.receptionist).toBeUndefined()
    // Running four companies with a job is a strain; relief takes some of it off.
    for (let i = 0; i < 4; i++) s = act(s, { type: 'start_business', bizType: 'food_truck', structure: 'llc', name: `Co ${i}` })
    s.job = { careerId: 'software', level: 1, salary: 80_000, performance: 50, yearsAtLevel: 0, yearsInCareer: 1 }
    expect(busyPenalty(s)).toBe(4 * 2 + 8 - relief(s))
  })

  it('sells at a gain and pays capital gains tax', () => {
    let s = adult((x) => (x.money = 1_000_000))
    s = act(s, { type: 'buy_luxury', kind: 'royal_oak' })
    s.lifestyle.items[0].value = 500_000
    const before = s.money
    s = act(s, { type: 'sell_luxury', itemId: s.lifestyle.items[0].id })
    const gain = 500_000 * 0.92 - 30_000
    expect(s.money).toBe(before + 460_000 - Math.round(gain * 0.2))
    expect(s.lastYear.taxes).toBe(Math.round(gain * 0.2))
  })

  it('ranks the very rich', () => {
    expect(richRank(1_000_000_000)).toBeNull()
    expect(richRank(2_900_000_000)).toBe(400)
    expect(richRank(300_000_000_000)).toBeLessThan(5)
  })
})

describe('giving and fame', () => {
  it('a big gift names a building and helps your image', () => {
    let s = adult((x) => (x.money = 20_000_000))
    const image = s.renown.image
    s = act(s, { type: 'donate', cause: 'hospital', amount: NAMING_GIFT })
    expect(s.named[0]).toContain(s.character.lastName)
    expect(s.renown.image).toBeGreaterThan(image)
    // A quarter comes back as a deduction.
    expect(s.money).toBe(20_000_000 - NAMING_GIFT * 0.75)
  })

  it('a foundation gives money away every year', () => {
    let s = adult((x) => (x.money = 5_000_000))
    s = act(s, { type: 'start_foundation', amount: 2_000_000 })
    expect(s.foundation?.endowment).toBe(2_000_000)
    s = quietYear(s)
    expect(s.foundation!.granted).toBeGreaterThan(0)
  })
})

describe('taxes and estates', () => {
  it('estate tax only hits wealth above the exemption, and a trust cuts it', () => {
    expect(settleEstate(ESTATE_EXEMPTION, false, 0).tax).toBe(0)
    const plain = settleEstate(100_000_000, false, 0)
    const trust = settleEstate(100_000_000, true, 0)
    expect(plain.tax).toBe(Math.round((100_000_000 - ESTATE_EXEMPTION) * 0.4))
    expect(trust.tax).toBeLessThan(plain.tax)
    expect(plain.heirs).toBe(100_000_000 - plain.tax)
  })

  it('offshore money counts in net worth and routing income cuts tax', () => {
    const job = { careerId: 'software', level: 3, salary: 1_000_000, performance: 60, yearsAtLevel: 0, yearsInCareer: 5 }
    let s = adult((x) => ((x.money = 2_000_000), (x.job = job)))
    const worth = netWorth(s)
    s = act(s, { type: 'move_offshore', amount: 1_000_000 })
    expect(netWorth(s)).toBe(worth)
    let routed = act(s, { type: 'set_routing', on: true })
    expect(routed.offshore.routing).toBe(true)
    s = quietYear(s)
    routed = quietYear(routed)
    expect(routed.lastYear.taxes!).toBeLessThan(s.lastYear.taxes!)
  })
})

describe('politics', () => {
  it('needs fame to run, and a campaign is decided at the next birthday', () => {
    let s = adult((x) => (x.money = 5_000_000))
    expect(campaignProblem(s, 'mayor')).toMatch(/famous/)
    s.renown.fame = 45
    expect(campaignProblem(s, 'governor')).toMatch(/office first/)
    s = act(s, { type: 'join_party', party: 'unity' })
    s = act(s, { type: 'run_for_office', office: 'mayor', budget: 1_000_000 })
    expect(s.politics.campaign).toEqual({ kind: 'mayor', budget: 1_000_000 })
    expect(winChance(s, 'mayor', 1_000_000)).toBeGreaterThan(0.3)
    // Find a seed where the vote goes our way.
    let won = false
    for (let seed = 1; seed < 40 && !won; seed++) {
      const t = structuredClone(s)
      politicsTick(t, new Rng(seed))
      won = !!t.politics.office
      if (won) {
        expect(t.politics.office!.kind).toBe('mayor')
        expect(t.job).toBeNull()
      }
    }
    expect(won).toBe(true)
  })
})

describe('saves', () => {
  it('upgrades a version 6 save', () => {
    const s = adult() as unknown as Record<string, unknown>
    for (const k of ['lifestyle', 'renown', 'foundation', 'named', 'offshore', 'trust', 'politics']) delete s[k]
    const m = migrate({ ...s, version: 6 })!
    expect(m.version).toBe(10)
    expect(m.lifestyle.items).toEqual([])
    expect(m.renown.image).toBe(50)
    expect(m.politics.held).toEqual([])
    expect(netWorth(m)).toBeTypeOf('number')
  })
})

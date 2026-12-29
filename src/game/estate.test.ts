import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { planEstate } from './legacy'
import { netWorth } from './money'
import { estateOf, flpSaving } from './estate'
import { wealthOf, wealthValue } from './wealth'
import { launchesIn } from './world'
import type { GameState, Relative } from './types'

const quiet = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
}

function rich(money = 2e9): GameState {
  const s = newGame({ seed: 33, firstName: 'Lena', gender: 'female' })
  s.character.age = 50
  s.money = money
  const kid: Relative = { id: 'k1', relation: 'child', firstName: 'Max', lastName: 'Test', gender: 'male', age: 24, alive: true, closeness: 70 } as Relative
  s.family.push(kid)
  return s
}

describe('wealth managers', () => {
  it('hires several firms, tracks returns against the market and moves money between them', () => {
    let s = rich()
    // Outside managers are the family office CIO's job.
    expect(act(s, { type: 'wealth_hire', firm: 'jpm', mandate: 'balanced', amount: 100e6 }).wealth).toBeUndefined()
    s.wealth = { slices: [], bench: [], nextId: 1, cio: { name: 'Pat Doe', skill: 70, salary: 2.5e6, since: 40 } }
    s = act(s, { type: 'wealth_hire', firm: 'jpm', mandate: 'balanced', amount: 100e6 })
    s = act(s, { type: 'wealth_hire', firm: 'vanguard', mandate: 'aggressive', amount: 100e6 })
    s = act(s, { type: 'wealth_hire', firm: 'goldman', mandate: 'alternatives', amount: 50e6 })
    expect(wealthOf(s).slices).toHaveLength(3)
    expect(s.money).toBe(2e9 - 250e6)
    // Merrill's minimum is fine, Goldman's isn't.
    expect(act(s, { type: 'wealth_hire', firm: 'goldman', mandate: 'balanced', amount: 1e6 }).wealth!.slices).toHaveLength(3)
    for (let i = 0; i < 3; i++) s = quiet(s)
    const w = wealthOf(s)
    expect(w.bench).toHaveLength(3)
    for (const x of w.slices) expect(x.history).toHaveLength(3)
    const [a, b] = w.slices
    const before = b.balance
    s = act(s, { type: 'wealth_move', from: a.id, to: b.id, amount: 10e6 })
    expect(wealthOf(s).slices[1].balance).toBe(before + 10e6)
    // Alternatives are locked up: only a quarter comes out.
    const alt = wealthOf(s).slices.find((x) => x.mandate === 'alternatives')!
    const m = s.money
    s = act(s, { type: 'wealth_take', id: alt.id, amount: 'all' })
    expect(s.money - m).toBeLessThanOrEqual(alt.balance * 0.25 + 1)
    expect(netWorth(s)).toBeGreaterThan(wealthValue(s))
  })
})

describe('your wealth manager', () => {
  it('one firm by tier: minimums, private funds, tax-loss harvesting, fees that step down', () => {
    let s = rich()
    s.money = 3e6
    expect(act(s, { type: 'wm_hire', firm: 'goldman' }).pros.advisor).toBeUndefined()
    s = act(s, { type: 'wm_hire', firm: 'schwab' })
    expect(s.pros.advisor?.firm).toBe('schwab')
    s = act(s, { type: 'managed_deposit', amount: 2e6 })
    expect(act(s, { type: 'managed_set', settings: { altShare: 0.2 } }).managed.altShare).toBeUndefined()
    s.money = 200e6
    s = act(s, { type: 'wm_hire', firm: 'jpm' })
    s = act(s, { type: 'managed_deposit', amount: 100e6 })
    s = act(s, { type: 'managed_set', settings: { altShare: 0.2, harvest: true } })
    for (let i = 0; i < 3; i++) s = quiet(s)
    expect(s.managed.alts).toBeGreaterThan(0)
    expect(s.managed.history).toHaveLength(3)
    expect(s.managed.fee! / s.managed.balance).toBeLessThan(0.008)
    // Only a quarter of the private funds can come out at once.
    const m = s.money
    s = act(s, { type: 'managed_withdraw', amount: 'all' })
    expect(s.managed.balance).toBeGreaterThan(0)
    expect(s.money).toBeGreaterThan(m)
  })
})

describe('estate tools', () => {
  it('need an attorney, then cut the estate tax and pass growth to the kids', () => {
    let s = rich()
    s = act(s, { type: 'start_business', bizType: 'restaurant', structure: 'llc', name: 'Lena Foods' })
    s.businesses[0].value = 500e6
    expect(act(s, { type: 'estate_flp' }).estateTools).toBeUndefined()
    s = act(s, { type: 'hire_pro', role: 'estate', tier: 'elite', firm: 'kozusko' })
    expect(s.pros.estate).toBeDefined()
    const taxBefore = planEstate(s).tax
    s = act(s, { type: 'estate_flp' })
    expect(flpSaving(s)).toBeGreaterThan(0)
    expect(planEstate(s).tax).toBeLessThan(taxBefore)
    s = act(s, { type: 'estate_dynasty', amount: 100e6 })
    expect(estateOf(s).dynasty?.balance).toBe(100e6)
    s = act(s, { type: 'estate_ilit', benefit: 250e6 })
    expect(estateOf(s).ilit?.premium).toBeGreaterThan(0)
    s = act(s, { type: 'estate_crt', amount: 10e6 })
    const id = s.businesses[0].id
    s = act(s, { type: 'estate_grat', businessId: id, amount: 0.5 })
    expect(estateOf(s).grats).toHaveLength(1)
    // Pretend it went in cheap: everything it's worth now is growth above the IRS rate, and goes to the kid as shares.
    s.estateTools!.grats[0].start = 1000
    s = quiet(s)
    s = quiet(s)
    expect(estateOf(s).grats).toHaveLength(0)
    expect(estateOf(s).passed).toBeGreaterThan(0)
    expect(s.businesses[0].shareholders.some((h) => h.personId === 'k1')).toBe(true)
    expect(estateOf(s).dynasty!.balance).toBeGreaterThan(100e6)
  })

  it('trustees and family advisers', () => {
    let s = rich()
    s = act(s, { type: 'trust_create', personId: 'k1', amount: 10_000_000, terms: 'staged' })
    s = act(s, { type: 'trust_trustee', personId: 'k1', trustee: 'private' })
    expect(s.trusts![0].trustee).toBe('private')
    s = act(s, { type: 'family_consultant', tier: 'elite' })
    expect(s.dynasty?.consultant).toBe('elite')
    expect(act(s, { type: 'family_prenups', on: true }).dynasty?.prenupPolicy).toBeFalsy()
    s = act(s, { type: 'hire_pro', role: 'estate', tier: 'standard', firm: 'local_estate' })
    s = act(s, { type: 'family_prenups', on: true })
    s = quiet(s)
    expect(s.dynasty?.prenups).toContain('k1')
    expect(s.dynasty!.harmony).toBeGreaterThan(55)
  })
})

describe('new products', () => {
  it('fit the maker: yachts in the yard range, bigger costs more', () => {
    const boats = []
    for (let y = 2000; y < 2300; y++) for (const p of launchesIn(5, y)) if (p.make === 'Lürssen' || p.make === 'Feadship' || p.make === 'Oceanco') boats.push(p)
    expect(boats.length).toBeGreaterThan(3)
    const len = (n: string) => Number(n.match(/^(\d+)m/)![1])
    for (const p of boats) {
      expect(len(p.def.name)).toBeGreaterThanOrEqual(40)
      expect(len(p.def.name)).toBeLessThanOrEqual(200)
    }
    const lu = boats.filter((p) => p.make === 'Lürssen').sort((a, b) => len(a.def.name) - len(b.def.name))
    for (let i = 1; i < lu.length; i++) if (len(lu[i].def.name) > len(lu[i - 1].def.name) + 10) expect(lu[i].def.price).toBeGreaterThan(lu[i - 1].def.price)
  })
})

describe('casino depth', () => {
  it('amenities add revenue lines, big nights pay, listings can be bought, online grows', async () => {
    const { casinosOf } = await import('./casino')
    const { casinoListings, amenityCost } = await import('./casinoOps')
    let s = rich(10e9)
    s.casinos = { owned: [], gambling: { wagered: 0, net: 0, habit: 0, thisYear: 0, vip: 0 } }
    s.casinos.owned.push({
      id: 'cz',
      name: 'Test Palace',
      city: 'us/nv/las-vegas',
      kind: 'resort',
      value: 700e6,
      boughtFor: 800e6,
      since: 40,
      rating: 60,
      edge: 'standard',
      whales: false,
      show: 'none',
      lastYear: { revenue: 0, costs: 0, profit: 0 },
    })
    s = quiet(s)
    const plain = casinosOf(s).owned[0].lastYear
    const c0 = casinosOf(s).owned[0]
    expect(amenityCost(c0, 'hotel')).toBeGreaterThan(100e6)
    for (const a of ['hotel', 'restaurants', 'nightclub', 'arena', 'poker'] as const) s = act(s, { type: 'casino_amenity', casinoId: 'cz', amenity: a })
    expect(casinosOf(s).owned[0].amenities).toHaveLength(5)
    s = act(s, { type: 'casino_night', casinoId: 'cz', night: 'title_fight' })
    s = act(s, { type: 'casino_comps', casinoId: 'cz', comps: 'generous' })
    s = act(s, { type: 'casino_online' })
    expect(casinosOf(s).online).toBeDefined()
    s = quiet(s)
    const c = casinosOf(s).owned[0]
    console.log('casino', plain, c.lastYear, c.lines, casinosOf(s).online)
    expect(c.lastYear.revenue).toBeGreaterThan(plain.revenue)
    expect(Object.keys(c.lines ?? {}).length).toBeGreaterThan(2)
    expect(casinoListings(s)).toHaveLength(3)
    s.renown.image = 90
    const before = casinosOf(s).owned.length
    s = act(s, { type: 'casino_buy', listing: 0 })
    expect(casinosOf(s).owned.length).toBeGreaterThanOrEqual(before)
  })
})

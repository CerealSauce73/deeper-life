import { describe, expect, it } from 'vitest'
import { act, ageUp, continueAs, newGame } from './engine'
import { EVENTS_BY_ID } from './events'
import { fullName, LUXURY } from './luxury'
import { netWorth } from './money'
import { Rng } from './rng'
import { MUSEUM, festivalCost, museumValue, plotAcres } from './toys'
import type { GameState } from './types'
import { createPerson } from './util'

function rich(tweak: (s: GameState) => void = () => {}, seed = 3): GameState {
  const s = newGame({ seed, firstName: 'Lena', gender: 'female' })
  s.character.age = 40
  s.log = []
  s.money = 1_000_000_000
  s.stats = { health: 90, happiness: 70, smarts: 80, looks: 60 }
  tweak(s)
  return s
}
const quiet = (s: GameState) => {
  const next = ageUp({ ...s, pending: [] })
  return { ...next, pending: [], dead: false, character: { ...next.character, alive: true } }
}
const buy = (s: GameState, kind: string) => {
  const d = LUXURY[kind]
  s.lifestyle.items.push({ id: `it${s.lifestyle.items.length}`, kind, name: fullName(d), category: d.category, value: d.price, boughtFor: d.price, since: s.character.age })
  return s
}
const fresh = (s: GameState) => ({ ...s, actionsThisYear: [] })
function island(s: GameState, builds: string[]) {
  s.estates = {
    listings: [],
    golf: [],
    islands: [
      {
        id: 'is1',
        name: 'Coral Cay',
        region: 'bahamas',
        size: 'small',
        acres: 60,
        land: 30_000_000,
        boughtFor: 30_000_000,
        since: 35,
        builds: builds.map((kind) => ({ kind: kind as never, yearsLeft: 0, cost: 2_000_000 })),
      },
    ],
  }
}

describe('toys that earn money', () => {
  it('charters a yacht for income and extra wear', () => {
    let s = buy(rich(), 'sunseeker_68')
    const id = s.lifestyle.items[0].id
    s = act(s, { type: 'set_charter', itemId: id, on: true })
    expect(s.lifestyle.items[0].charter).toBe(true)
    let idle = act(s, { type: 'set_charter', itemId: id, on: false })
    s = quiet(s)
    idle = quiet(idle)
    expect(s.lastYear.income).toBeGreaterThan(idle.lastYear.income + 200_000)
    // A jet ski is too small to charter.
    const ski = buy(rich(), 'sea_doo')
    expect(act(ski, { type: 'set_charter', itemId: ski.lifestyle.items[0].id, on: true })).toBe(ski)
  })

  it('races fast cars and shows classics, once a year each', () => {
    let s = buy(buy(rich(), 'ferrari_296'), 'gullwing')
    const [fast, classic] = s.lifestyle.items
    expect(act(s, { type: 'race_car', itemId: classic.id, mode: 'race' })).toBe(s)
    s = act(s, { type: 'race_car', itemId: fast.id, mode: 'race' })
    expect(s.log[s.log.length - 1].text).toMatch(/Ferrari|turn 9|podium|mid-pack|Grand Prix/)
    expect(act(s, { type: 'race_car', itemId: fast.id, mode: 'race' })).toBe(s)
    s = act(s, { type: 'race_car', itemId: classic.id, mode: 'show' })
    expect(s.actionsThisYear).toContain('race:show')
    // Over many tries, someone wins.
    let wins = 0
    for (let i = 0; i < 30; i++) {
      s = fresh(s)
      const before = s.money
      s = act(s, { type: 'race_car', itemId: fast.id, mode: 'race' })
      if (s.money > before) wins++
    }
    expect(wins).toBeGreaterThan(0)
  })

  it('opens a car museum that earns, lifts car values and passes to the heir', () => {
    let s = rich()
    for (const k of ['porsche_911', 'corvette', 'bmw_m3', 'g63', 'hemi_cuda']) s = buy(s, k)
    const worth = netWorth(s)
    s = act(s, { type: 'open_museum', name: '' })
    expect(s.lifestyle.museum!.name).toBe(`The ${s.character.lastName} Collection`)
    expect(netWorth(s)).toBe(worth - MUSEUM.cost + museumValue(s))
    s = quiet(s)
    expect(s.lifestyle.museum!.visitors).toBeGreaterThan(10_000)
    createPerson(s, new Rng(1), 'child', { age: 22, lastName: s.character.lastName })
    const kid = s.family.find((r) => r.relation === 'child')!
    const next = continueAs({ ...s, dead: true, causeOfDeath: 'old age' }, kid.id)
    expect(next.lifestyle.museum?.name).toBe(s.lifestyle.museum!.name)
    expect(act(rich(), { type: 'open_museum', name: 'Too soon' }).lifestyle.museum).toBeUndefined()
  })

  it('throws island festivals and sells villa plots', () => {
    let s = rich((x) => island(x, ['dock', 'utilities', 'beach_club', 'villa']))
    const cash = s.money
    s = act(s, { type: 'island_festival', islandId: 'is1' })
    expect(s.money).not.toBe(cash)
    expect(festivalCost(s.estates!.islands[0])).toBeGreaterThan(1_000_000)
    const acres = plotAcres(s.estates!.islands[0])
    const before = s.money
    s = act(s, { type: 'sell_plots', islandId: 'is1' })
    const i = s.estates!.islands[0]
    expect(i.acres).toBe(60 - acres)
    expect(i.plotsSold).toBeGreaterThan(0)
    expect(s.money).toBeGreaterThan(before)
    expect(act(s, { type: 'sell_plots', islandId: 'is1' })).toBe(s)
    // No dock, no guests; no utilities, no buyers.
    const bare = rich((x) => island(x, []))
    expect(act(bare, { type: 'island_festival', islandId: 'is1' })).toBe(bare)
    expect(act(bare, { type: 'sell_plots', islandId: 'is1' })).toBe(bare)
  })

  it('every toy event can run', () => {
    let s = rich((x) => island(x, ['dock', 'utilities']))
    for (const k of ['benetti_oasis', 'jesko', 'porsche_911', 'corvette']) s = buy(s, k)
    s = act(s, { type: 'set_charter', itemId: s.lifestyle.items[0].id, on: true })
    s = act(s, { type: 'sell_plots', islandId: 'is1' })
    for (const id of ['charter_celebrity', 'museum_loan', 'island_neighbors']) {
      const e = EVENTS_BY_ID[id]
      expect(e.when!(s), id).toBe(true)
      e.text(s)
      for (const c of e.choices!) c.resolve(s, new Rng(2)).apply?.(structuredClone(s))
    }
  })
})

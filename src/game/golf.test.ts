import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { cheapestIsland, estatesOf, islandSearchProblem } from './estates'
import { golfQuote, golfValue, groupTotals, handicapOf, ratingOf, stylesFor, type GolfBuild } from './golf'
import { heldProperties, holdingOf, realtyBooks } from './holdings'
import { migrate } from './migrate'
import { generateHome } from './realestate'
import { Rng } from './rng'
import type { GameState } from './types'
import { knownOf } from './world'

const TAMPA = 'us/fl/tampa'

function rich(money = 2e9): GameState {
  const s = newGame({
    seed: 7,
    firstName: 'Test',
    gender: 'male',
    city: TAMPA,
  })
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
const club: GolfBuild = {
  plan: 'country_club',
  cityId: TAMPA,
  site: 'suburbs',
  style: 'parkland',
  architect: 'ashby',
  name: 'Bayshore Club',
}

describe('building a course', () => {
  it('goes on real land with a style the place allows, and an architect who matters', () => {
    const s = rich()
    expect(stylesFor(TAMPA, 'beach')).toContain('oceanside')
    expect(stylesFor('us/az/phoenix', 'countryside')).toContain('desert')
    expect(stylesFor(TAMPA, 'suburbs')).not.toContain('desert')
    const cheap = golfQuote(s, { ...club, architect: 'hollis' })
    const star = golfQuote(s, club)
    expect(star.course).toBeGreaterThan(cheap.course)
    expect(star.land).toBeGreaterThan(5e6)
    const a = act(s, { type: 'build_golf', ...club })
    const b = act(s, { type: 'build_golf', ...club, architect: 'hollis' })
    expect(ratingOf(estatesOf(a).golf[0])).toBeGreaterThan(ratingOf(estatesOf(b).golf[0]))
    expect(estatesOf(a).golf[0].llc).toBe('Bayshore Club LLC')
    expect(estatesOf(a).golf[0].signature).toMatch(/^The \d+(st|nd|rd|th):/)
  })

  it('a country club fills, takes applicants, keeps books and pays', () => {
    let s = act(rich(), { type: 'build_golf', ...club })
    for (let i = 0; i < 5; i++) s = year(s)
    const c = estatesOf(s).golf[0]
    expect(c.members).toBeGreaterThan(300)
    expect(c.books!.lines['Member dues']).toBeGreaterThan(5e6)
    expect(c.books!.profit).toBeGreaterThan(0)
    expect(golfValue(c)).toBeGreaterThan(c.cost)
    // Approve someone, then play a round with them.
    let tries = 0
    while (!c.applicants?.length && tries++ < 5) s = year(s)
    const k = estatesOf(s).golf[0]
    if (k.members >= 450) k.members = 440
    const a = k.applicants![0]
    s = act(s, { type: 'golf_applicant', courseId: k.id, index: 0, yes: true })
    const n = estatesOf(s).golf[0].notables!.find((x) => x.name === a.name)!
    expect(n).toBeTruthy()
    const idx = estatesOf(s).golf[0].notables!.indexOf(n)
    s = act(s, {
      type: 'golf_play_with',
      courseId: k.id,
      index: idx,
      personKey: n.personId ?? n.name,
    })
    if (n.personId) expect(knownOf(s, n.personId)).toBeTruthy()
  })

  it('upgrades, staff, events and your handicap', () => {
    let s = act(rich(), { type: 'build_golf', ...club, plan: 'championship' })
    for (let i = 0; i < 3; i++) s = year(s)
    const id = estatesOf(s).golf[0].id
    s = act(s, { type: 'golf_upgrade', courseId: id, upgrade: 'homesites' })
    s = act(s, { type: 'golf_upgrade', courseId: id, upgrade: 'range' })
    s = act(s, { type: 'golf_staff', courseId: id, role: 'pro', level: 2 })
    s = year(s)
    s = year(s)
    const c = estatesOf(s).golf[0]
    expect(c.upgrades).toContain('range')
    expect(c.lotsSold).toBeGreaterThan(0)
    expect(c.books!.lines['Homesite sales']).toBeGreaterThan(0)
    const h0 = handicapOf(s)
    s = act(s, { type: 'play_golf', courseId: id })
    expect(handicapOf(s)).toBeLessThan(h0)
    s = act(s, { type: 'golf_event', courseId: id, event: 'charity_proam' })
    expect(Object.keys(s.world?.known ?? {}).length).toBeGreaterThan(0)
  })
})

describe('holding companies', () => {
  it('courses join the golf company only after you form it and move them', () => {
    let s = act(rich(), { type: 'build_golf', ...club })
    s = act(s, {
      type: 'build_golf',
      ...club,
      name: 'Second Club',
      plan: 'public_18',
    })
    expect(act(s, { type: 'hold_move', kind: 'golf' })).toBe(s)
    s = act(s, { type: 'hold_form', kind: 'golf', name: 'Test Golf Group' })
    expect(groupTotals(s).count).toBe(0)
    s = act(s, { type: 'hold_move', kind: 'golf' })
    expect(groupTotals(s).count).toBe(2)
    for (let i = 0; i < 3; i++) s = year(s)
    expect(groupTotals(s).revenue).toBeGreaterThan(0)
    const before = s.money
    s = act(s, { type: 'golf_sell_group' })
    expect(estatesOf(s).golf.length).toBe(0)
    expect(s.money).toBeGreaterThan(before)
  })

  it('a real estate company owns property LLCs and can run them itself', () => {
    let s = rich()
    for (let i = 0; i < 3; i++)
      s.properties.push({
        ...generateHome(s, new Rng(i + 1), 'suburbs', 'ranch', TAMPA),
        id: `h${i}`,
        use: 'rental',
        boughtFor: 1,
      })
    s = act(s, { type: 'llc_form_all' })
    s = act(s, { type: 'hold_form', kind: 'realty', name: 'Test Properties' })
    expect(holdingOf(s, 'realty')?.name).toBe('Test Properties')
    s = act(s, { type: 'hold_move', kind: 'realty' })
    expect(heldProperties(s).length).toBe(3)
    s = act(s, { type: 'mgmt_start' })
    expect(s.holdings?.realty?.mgmt).toBeTruthy()
    s = year(s)
    const b = realtyBooks(s)
    expect(b.rows.length).toBe(3)
    expect(b.mgmt?.saved).toBeGreaterThan(0)
  })
})

describe('island search', () => {
  it('needs an advisor and a real budget, and finds matching islands', () => {
    let s = rich()
    expect(islandSearchProblem(s, 'bahamas', 'small', 50e6)).toMatch(/advisor/)
    s.pros.broker = {
      name: 'Dana Lee',
      tier: 'elite',
      fee: 150_000,
      skill: 80,
    } as never
    expect(islandSearchProblem(s, 'maldives', 'huge', 1e6)).toMatch(/smallest/)
    const budget = cheapestIsland(s, 'bahamas', 'small') * 3
    s = act(s, {
      type: 'island_search',
      region: 'bahamas',
      size: 'small',
      budget,
    })
    const found = estatesOf(s).listings.filter((l) => l.found)
    expect(found.length).toBeGreaterThan(0)
    for (const l of found) {
      expect(l.region).toBe('bahamas')
      expect(l.size).toBe('small')
      expect(l.price).toBeLessThanOrEqual(budget)
    }
  })
})

describe('older saves', () => {
  it('fills in old courses', () => {
    const s = rich()
    const old = JSON.parse(JSON.stringify(s))
    old.estates = {
      islands: [],
      listings: [],
      golf: [
        {
          id: 'g1',
          name: 'Old Club',
          plan: 'country_club',
          location: 'scotland',
          condition: 80,
          members: 300,
          yearsLeft: 0,
          cost: 45e6,
          value: 50e6,
          since: 30,
          lastProfit: 1e6,
          hosted: 0,
        },
      ],
    }
    const up = migrate(old)!
    const c = estatesOf(up).golf[0]
    expect(c.style).toBe('links')
    expect(c.llc).toBe('Old Club LLC')
    expect(ratingOf(c)).toBeGreaterThan(0)
  })
})

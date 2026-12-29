import { describe, expect, it } from 'vitest'
import { act, ageUp, choose, continueAs, newGame } from './engine'
import { EVENTS_BY_ID } from './events'
import { inPrison } from './crime'
import { netWorth } from './money'
import { protection } from './luxury'
import type { GameState } from './types'
import { MILITIA, crewSize, goodPrice, newUnderworld, raid, uwOf } from './underworld'
import { Rng } from './rng'
import { createPerson } from './util'

function adult(tweak: (s: GameState) => void = () => {}, seed = 21): GameState {
  const s = newGame({ seed, firstName: 'Vic', gender: 'male' })
  s.character.age = 30
  s.log = []
  s.stats = { health: 90, happiness: 70, smarts: 60, looks: 60 }
  s.underworld = newUnderworld()
  tweak(s)
  return s
}

/** Tries an action under many seeds and returns the first result where `ok` holds. */
function find(base: (seed: number) => GameState, run: (s: GameState) => GameState, ok: (s: GameState, before: GameState) => boolean): GameState {
  for (let seed = 1; seed < 400; seed++) {
    const s = base(seed)
    const next = run(s)
    if (ok(next, s)) return next
  }
  throw new Error('never happened')
}

const quiet = (s: GameState) => {
  const next = ageUp({ ...s, pending: [] })
  return { ...next, pending: [], dead: false, character: { ...next.character, alive: true } }
}

describe('black market', () => {
  it('buys contraband with dirty money first, and sells it for dirty cash', () => {
    const s = adult((x) => {
      x.money = 100_000
      x.underworld!.dirty = 20_000
    })
    const price = goodPrice(s, 'electronics')
    const bought = find(
      () => s,
      (x) => act({ ...x, rngState: x.rngState + 1 }, { type: 'bm_buy', good: 'electronics', lots: 1 }),
      (x) => uwOf(x).stash.electronics === 1,
    )
    expect(uwOf(bought).dirty).toBe(Math.max(0, 20_000 - price))
    expect(bought.money).toBe(100_000 - Math.max(0, price - 20_000))
    const sold = find(
      (seed) => ({ ...bought, rngState: seed }),
      (x) => act(x, { type: 'bm_sell', good: 'electronics', lots: 'all' }),
      (x) => !uwOf(x).stash.electronics && !inPrison(x),
    )
    expect(uwOf(sold).dirty).toBeGreaterThan(uwOf(bought).dirty)
  })

  it('counts dirty cash and stash in net worth, and a raid takes them', () => {
    const s = adult((x) => {
      x.underworld!.dirty = 500_000
      x.underworld!.stash = { guns: 3 }
    })
    expect(netWorth(s)).toBe(500_000 + 3 * goodPrice(s, 'guns'))
    const r = structuredClone(s)
    raid(r, new Rng(3))
    expect(uwOf(r).stash).toEqual({})
    expect(uwOf(r).dirty).toBe(200_000)
  })

  it('sells stolen luxury goods cheap, and the police take them back in a raid', () => {
    let s = adult((x) => (x.money = 2_000_000))
    s = quiet(s)
    const l = uwOf(s).hot[0]
    expect(l).toBeTruthy()
    s = act(s, { type: 'bm_hot', listingId: l.id })
    expect(s.lifestyle.items.some((i) => i.hot)).toBe(true)
    raid(s, new Rng(1))
    expect(s.lifestyle.items.some((i) => i.hot)).toBe(false)
  })
})

describe('gangs and the mafia', () => {
  it('joins a gang, goes through initiation and does jobs', () => {
    const s = find(
      (seed) => adult((x) => (x.rngState = seed)),
      (x) => act(x, { type: 'join_org', org: 'street_gang' }),
      (x) => !!uwOf(x).org,
    )
    expect(uwOf(s).org).toMatchObject({ org: 'street_gang', rank: 0 })
    expect(s.pending[0].eventId).toBe('gang_initiation')
    const done = choose(s, 0)
    expect(done.pending.length === 0 || done.pending[0].eventId === 'fbi_deal').toBe(true)
  })

  it('needs street cred for the mafia', () => {
    const s = adult()
    expect(act(s, { type: 'join_org', org: 'mafia' })).toBe(s)
    const known = adult((x) => (x.underworld!.cred = 50))
    expect(act(known, { type: 'join_org', org: 'mafia' })).not.toBe(known)
  })

  it('pays out a job in dirty cash, or ends in arrest', () => {
    const base = (seed: number) => adult((x) => ((x.rngState = seed), (x.underworld!.org = { org: 'mafia', rank: 2, respect: 50, loyalty: 70, since: 25 })))
    const paid = find(base, (x) => act(x, { type: 'crime_job', job: 'heist' }), (x) => uwOf(x).dirty > 0)
    expect(uwOf(paid).jobs).toBe(1)
    expect(uwOf(paid).heat).toBeGreaterThan(0)
    const caught = find(base, (x) => act(x, { type: 'crime_job', job: 'heist' }), (x) => x.pending[0]?.eventId === 'fbi_deal')
    expect(caught.flags.pending_sentence).toBeGreaterThan(0)
    // Keeping quiet means prison, but more respect.
    const silent = choose(caught, 0)
    expect(inPrison(silent)).toBe(true)
    expect(uwOf(silent).org!.respect).toBeGreaterThan(uwOf(caught).org!.respect)
    // Testifying means freedom, no organization, and someone coming for you.
    const rat = choose(caught, 1)
    expect(inPrison(rat)).toBe(false)
    expect(uwOf(rat).org).toBeNull()
    expect(rat.scheduled.some((x) => x.eventId === 'org_revenge')).toBe(true)
  })

  it('an outsider goes straight to prison when caught', () => {
    const caught = find(
      (seed) => adult((x) => ((x.rngState = seed), (x.underworld!.heat = 80))),
      (x) => act(x, { type: 'crime_job', job: 'rob_store' }),
      (x) => inPrison(x),
    )
    expect(caught.pending).toHaveLength(0)
  })

  it('is promoted once it has the respect', () => {
    const base = (seed: number) => adult((x) => ((x.rngState = seed), (x.underworld!.org = { org: 'biker_club', rank: 0, respect: 30, loyalty: 70, since: 25 })))
    const up = find(base, (x) => act(x, { type: 'org_promotion' }), (x) => uwOf(x).org!.rank === 1)
    expect(up.log[up.log.length - 1].text).toContain('Patched member'.toLowerCase())
  })
})

describe('crews and the militia', () => {
  it('hires a crew up to the limit and earns from it every year', () => {
    let s = adult((x) => (x.money = 1_000_000))
    s = act(s, { type: 'hire_crew', role: 'thieves', count: 5 })
    expect(crewSize(s)).toBe(5)
    expect(act(s, { type: 'hire_crew', role: 'thieves', count: 1 })).toBe(s)
    const next = quiet(s)
    expect(uwOf(next).lastYear.dirty).toBeGreaterThan(0)
    expect(uwOf(next).lastYear.costs).toBe(150_000)
  })

  it('sends the crew on a job when there are enough of them', () => {
    let s = adult((x) => ((x.money = 1_000_000), (x.underworld!.org = { org: 'cartel', rank: 1, respect: 30, loyalty: 70, since: 25 })))
    expect(act(s, { type: 'crime_job', job: 'smuggle', delegate: true })).toBe(s)
    s = act(s, { type: 'hire_crew', role: 'smugglers', count: 4 })
    expect(act(s, { type: 'crime_job', job: 'smuggle', delegate: true })).not.toBe(s)
  })

  it('a militia guards you, costs money every year and can work as contractors', () => {
    let s = adult((x) => (x.money = 50_000_000))
    expect(protection(s)).toBe(0)
    s = act(s, { type: 'set_militia', tier: 'squad' })
    expect(protection(s)).toBe(MILITIA.squad.protection)
    const year = quiet(s)
    expect(year.lastYear.expenses).toBeGreaterThanOrEqual(MILITIA.squad.cost)
    s = act(s, { type: 'militia_mission', mission: 'contract' })
    expect(protection(s)).toBe(0)
    const paid = quiet(s)
    expect(paid.lastYear.income).toBeGreaterThan(MILITIA.squad.cost)
    // Big militias need somewhere to live.
    expect(act({ ...s, money: 1e9 }, { type: 'set_militia', tier: 'army' }).underworld!.militia!.tier).toBe('squad')
  })

  it('launders dirty money through a cash business', () => {
    let s = adult((x) => (x.money = 2_000_000))
    s = act(s, { type: 'start_business', bizType: 'bar', structure: 'llc', name: 'The Office' })
    s.businesses[0].lastYear.revenue = 1_000_000
    s.underworld!.dirty = 200_000
    const before = s.money
    s = act(s, { type: 'launder', via: 'business' })
    expect(uwOf(s).dirty).toBe(0)
    expect(s.money).toBe(before + 170_000)
  })

  it('every crime event can run without breaking', () => {
    const s = adult((x) => {
      x.money = 10_000_000
      x.underworld!.org = { org: 'mafia', rank: 2, respect: 50, loyalty: 70, since: 25 }
      x.underworld!.crew = { enforcers: 6 }
      x.underworld!.turf = 3
      x.underworld!.militia = { tier: 'squad', mission: 'contract', commander: 'Colonel Reyes' }
      x.flags.pending_sentence = 4
      x.flags.pending_crime = 'extortion'
    })
    for (const id of ['gang_recruit', 'mafia_invite', 'gang_initiation', 'boss_favor', 'turf_war', 'crew_arrested', 'fbi_deal', 'org_revenge', 'militia_scandal']) {
      const e = EVENTS_BY_ID[id]
      expect(e, id).toBeTruthy()
      e.text(s)
      for (const c of e.choices ?? []) for (let seed = 0; seed < 5; seed++) c.resolve(structuredClone(s), new Rng(seed))
      if (e.resolve) e.resolve(s, new Rng(1))
    }
  })

  it('crime stays with the parent: the heir starts clean', () => {
    const s = adult((x) => {
      x.underworld!.dirty = 1_000_000
      x.underworld!.org = { org: 'mafia', rank: 4, respect: 95, loyalty: 90, since: 25 }
      x.underworld!.crew = { enforcers: 10 }
      createPerson(x, new Rng(1), 'child', { age: 20, lastName: x.character.lastName })
    })
    const kid = s.family.find((r) => r.relation === 'child')!
    const next = continueAs({ ...s, dead: true, causeOfDeath: 'a gunshot wound' }, kid.id)
    expect(uwOf(next).org).toBeNull()
    expect(crewSize(next)).toBe(0)
    expect(next.money).toBeGreaterThan(0)
  })
})

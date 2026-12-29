import { describe, expect, it } from 'vitest'
import { caseById, openCases, sueOptions } from './courts'
import { act, ageUp, choose, newGame, type Action } from './engine'
import { EVENTS_BY_ID } from './events'
import { kidCosts } from './family'
import { feedOf, totalFollowers } from './feed'
import { onActiveDuty } from './military'
import { balanceSheet, booksOf, netWorth } from './money'
import { TYPICAL_CITY, incomeTaxRate } from './places'
import { Rng } from './rng'
import { retirementOf } from './retirement'
import type { GameState } from './types'
import { createPerson } from './util'

function at(age: number, tweak: (s: GameState) => void = () => {}, seed = 31): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'female', city: TYPICAL_CITY })
  s.character.age = age
  s.log = []
  tweak(s)
  return s
}
function until(s: GameState, a: Action, ok: (s: GameState) => boolean, tries = 80): GameState {
  for (let i = 0; i < tries; i++) {
    const next = act({ ...s, rngState: s.rngState + i * 7919 }, a)
    if (ok(next)) return next
  }
  throw new Error(`action ${a.type} never succeeded`)
}
/** Ages up, answering any popups with their first choice. */
const year = (s: GameState) => {
  let g = ageUp({ ...s, pending: [] })
  while (g.pending.length && !g.dead) g = choose(g, 0)
  return g
}
const pick = (s: GameState, eventId: string, label: string) => {
  expect(s.pending[0]?.eventId).toBe(eventId)
  return choose(
    s,
    EVENTS_BY_ID[eventId].choices!.findIndex((c) => c.label === label),
  )
}
const job = { careerId: 'teacher', level: 1, salary: 60_000, performance: 60, yearsAtLevel: 1, yearsInCareer: 2 }

describe('personal books', () => {
  it('keeps a statement whose lines add up to the change in cash', () => {
    let s = at(30, (x) => {
      x.job = { ...job }
      x.money = 20_000
    })
    s = year(s)
    const before = s.money
    s = ageUp({ ...s, pending: [] })
    const y = booksOf(s)[booksOf(s).length - 1]
    expect(y.lines.Salary).toBeGreaterThan(0)
    expect(y.lines['Income tax']).toBeLessThan(0)
    // Events after the close move cash too, so compare against the close itself.
    const sum = Object.values(y.lines).reduce((a, b) => a + b, 0)
    expect(y.endCash - before).toBe(sum)
  })

  it('has a balance sheet that adds up to net worth', () => {
    const s = at(40, (x) => {
      x.money = 50_000
      x.loans.push({ id: 'l1', kind: 'student', balance: 12_000, rate: 0.05, payment: 0 })
      x.retirement = { ...retirementOf(x), balance: 30_000 }
    })
    const b = balanceSheet(s)
    const total = b.assets.reduce((a, x) => a + x.value, 0) - b.debts.reduce((a, x) => a + x.value, 0)
    expect(total).toBe(netWorth(s))
    expect(netWorth(s)).toBe(50_000 + 30_000 - 12_000)
  })
})

describe('social media', () => {
  it('opens accounts, gains followers and keeps the media count in step', () => {
    let s = at(16)
    expect(act(at(12), { type: 'feed_join', platform: 'cliptok' }).feed).toBeUndefined()
    s = act(s, { type: 'feed_join', platform: 'cliptok' })
    const start = totalFollowers(s)
    s = act(s, { type: 'feed_post', platform: 'cliptok', kind: 'dance' })
    expect(totalFollowers(s)).toBeGreaterThan(start)
    expect(s.media?.followers).toBe(totalFollowers(s))
    // Once a year per platform.
    expect(act(s, { type: 'feed_post', platform: 'cliptok', kind: 'meme' })).toBe(s)
  })

  it('moves followers from older saves onto Chirp', () => {
    let s = at(25, (x) => (x.media = { outlets: [], listings: [], followers: 40_000, growth: 0 }))
    s = year(s)
    expect(feedOf(s)?.accounts.chirp?.followers).toBeGreaterThan(20_000)
  })
})

describe('courts', () => {
  it('sues a neighbor, takes it to trial and closes the case', () => {
    let s = at(35, (x) => {
      x.money = 100_000
      x.home = { kind: 'renting', rent: 12_000 }
      createPerson(x, new Rng(1), 'neighbor', { age: 50 })
    })
    const o = sueOptions(s).find((x) => x.kind === 'neighbor')!
    s = act(s, { type: 'sue', kind: 'neighbor', personId: o.personId })
    const id = openCases(s)[0].id
    for (let i = 0; i < 4 && caseById(s, id)?.stage !== 'closed'; i++) {
      s = ageUp({ ...s, pending: s.pending.filter((p) => p.eventId === 'court_trial') })
      while (s.pending.length && !s.dead) s = choose(s, 0)
    }
    expect(caseById(s, id)?.stage).toBe('closed')
    expect(caseById(s, id)?.result).toBeTruthy()
  })
})

describe('military', () => {
  it('enlists, gets paid and is asked to reenlist when the contract ends', () => {
    let s = at(18, (x) => (x.education = { stage: null, grades: 60, yearsInStage: 0, degrees: ['high_school'] }))
    s.stats.health = 80
    s = until(s, { type: 'enlist', branch: 'coast_guard', officer: false }, onActiveDuty)
    let reenlist = false
    for (let i = 0; i < 4; i++) {
      s = ageUp({ ...s, pending: [] })
      reenlist ||= s.pending.some((p) => p.eventId === 'mil_reenlist')
      if (s.dead) return
    }
    expect(booksOf(s).some((y) => (y.lines['Military pay'] ?? 0) > 20_000)).toBe(true)
    expect(reenlist).toBe(true)
  })
})

describe('family', () => {
  it('splits money in a divorce, unless there is a prenup', () => {
    const married = (prenup: boolean) => {
      const s = at(40, (x) => (x.money = 1_000_000))
      const sp = createPerson(s, new Rng(2), 'spouse', { age: 40, closeness: 60 })
      sp.since = 30
      if (prenup) s.flags[`prenup_${sp.id}`] = true
      let g = act(s, { type: 'interact', personId: sp.id, kind: 'divorce' })
      g = pick(g, 'divorce_terms', 'Split things fairly')
      return g
    }
    const without = married(false)
    const withPrenup = married(true)
    expect(without.money).toBeLessThanOrEqual(500_000)
    expect(withPrenup.money).toBeGreaterThan(850_000)
    expect(without.flags.divorcing).toBeUndefined()
  })

  it('charges more for private school', () => {
    let s = at(40, (x) => (x.money = 100_000))
    const kid = createPerson(s, new Rng(3), 'child', { age: 8 })
    const base = kidCosts(s)
    s = act(s, { type: 'kid_school', personId: kid.id, school: 'private' })
    expect(kidCosts(s)).toBe(base + 25_000)
  })
})

describe('retirement', () => {
  it('saves with an employer match and pays Social Security', () => {
    let s = at(30, (x) => (x.job = { ...job }))
    s = act(s, { type: 'save_rate', rate: 0.06 })
    s = ageUp({ ...s, pending: [] })
    // 6% saved plus a 5% match on a $60k salary, give or take the market.
    expect(retirementOf(s).balance).toBeGreaterThan(5_500)
    s.retirement!.workYears = 35
    s.retirement!.earnings = 35 * 60_000
    s.character.age = 67
    s = act({ ...s, pending: [] }, { type: 'claim_ss' })
    expect(retirementOf(s).benefit).toBeGreaterThan(15_000)
  })
})

describe('politics', () => {
  it('passes a tax cut that lowers income tax', () => {
    const s = at(40, (x) => {
      x.politics.office = { kind: 'congress', until: 42, terms: 1 }
      x.politics.held = ['congress']
    })
    const before = incomeTaxRate(s)
    const after = until(s, { type: 'pass_law', law: 'tax_cut' }, (x) => !!x.govern?.laws.includes('tax_cut'))
    expect(incomeTaxRate(after)).toBeCloseTo(before - 0.03, 5)
  })
})

describe('whole lives', () => {
  it('plays many random lives without errors or empty popups', () => {
    for (let seed = 1; seed <= 12; seed++) {
      let s = newGame({ seed, city: TYPICAL_CITY })
      const rng = new Rng(seed * 97)
      for (let i = 0; i < 95 && !s.dead; i++) {
        while (s.pending.length && !s.dead) {
          const p = s.pending[0]
          expect(p.text.trim(), p.eventId).not.toBe('')
          s = choose(s, rng.int(0, EVENTS_BY_ID[p.eventId].choices!.length - 1))
        }
        // Do a few of the new things along the way.
        const age = s.character.age
        if (age === 14) s = act(s, { type: 'feed_join', platform: 'pixly' })
        if (age >= 14) s = act(s, { type: 'feed_post', platform: 'pixly', kind: 'selfie' })
        if (age === 25) s = act(s, { type: 'save_rate', rate: 0.1 })
        if (age === 19 && s.education.degrees.includes('high_school') && seed % 3 === 0) s = act(s, { type: 'enlist', branch: 'army', officer: false })
        if (age >= 50) s = act(s, { type: 'bucket', id: 'memoir' })
        if (s.pending.length) continue
        s = ageUp(s)
      }
      expect(booksOf(s).length).toBeGreaterThan(5)
    }
  }, 30_000)
})

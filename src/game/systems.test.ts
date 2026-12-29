import { TYPICAL_CITY } from './places'
import { describe, expect, it } from 'vitest'
import { CAREERS, CAREERS_BY_ID, missingRequirement } from './careers'
import { act, ageUp, choose, newGame, type Action } from './engine'
import { EVENTS_BY_ID } from './events'
import { migrate } from './migrate'
import { afterTax } from './money'
import { interactionsFor } from './relationships'
import type { GameState } from './types'

/** A fresh life fast-forwarded to `age` with chosen tweaks, skipping the years in between. */
function at(age: number, tweak: (s: GameState) => void = () => {}, seed = 11): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'male', city: TYPICAL_CITY })
  s.character.age = age
  s.log = []
  tweak(s)
  return s
}

/** Repeats an action with different luck until it changes the state in the wanted way. */
function until(s: GameState, a: Action, ok: (s: GameState) => boolean, tries = 60): GameState {
  for (let i = 0; i < tries; i++) {
    const next = act({ ...s, rngState: s.rngState + i * 7919 }, a)
    if (ok(next)) return next
  }
  throw new Error(`action ${a.type} never succeeded`)
}

/** Meets people and asks them out until someone says yes. */
function dateSomeone(s: GameState): GameState {
  for (let i = 0; i < 60; i++) {
    const met = act({ ...s, rngState: s.rngState + i * 7919 }, { type: 'find_date' })
    const next = choose(met, 0)
    if (next.family.some((r) => r.relation === 'partner')) return next
  }
  throw new Error('nobody said yes')
}

const pick = (s: GameState, eventId: string, label: string) => {
  expect(s.pending[0]?.eventId).toBe(eventId)
  const idx = EVENTS_BY_ID[eventId].choices!.findIndex((c) => c.label === label)
  return choose(s, idx)
}

describe('school', () => {
  it('moves through school by age and graduates good students', () => {
    let s = at(4, (x) => {
      x.stats.smarts = 90
      x.stats.happiness = 90
    })
    for (let i = 0; i < 14; i++) {
      while (s.pending.length) s = choose(s, s.pending[0].eventId === 'skip_school_temptation' ? 1 : 0)
      if (s.character.age === 4) expect(s.education.stage).toBeNull()
      if (s.character.age === 12) expect(s.education.stage).toBe('middle')
      if (s.character.age === 15) expect(s.education.stage).toBe('high')
      s = ageUp(s)
      if (s.dead) return // rare early death; nothing to check
    }
    expect(s.character.age).toBe(18)
    expect(s.education.degrees).toContain('high_school')
    expect(s.education.stage).toBeNull()
    expect(s.pending.some((p) => p.eventId === 'after_high_school')).toBe(true)
  })

  it('fails students with very low grades, who can take the GED later', () => {
    let s = at(17, (x) => {
      x.education = { stage: 'high', grades: 5, yearsInStage: 3, degrees: [] }
      x.stats.smarts = 5
      x.stats.happiness = 5
    })
    s = ageUp(s)
    expect(s.education.degrees).not.toContain('high_school')
    s = { ...s, pending: [], stats: { ...s.stats, smarts: 100 } }
    s = until(s, { type: 'ged' }, (x) => x.education.degrees.includes('high_school'))
    expect(s.education.degrees).toContain('high_school')
  })

  it('goes to university on student loans and graduates with debt', () => {
    let s = at(18, (x) => {
      x.education = { stage: 'high', grades: 90, yearsInStage: 3, degrees: [], sat: 1350 }
      x.character.age = 17
      x.stats.smarts = 90
      x.stats.health = 100
      x.pending = []
      x.scheduled = []
    })
    // Senior year: apply to colleges, hear back on decision day, then pick one after graduation.
    for (const school of ['University of Iowa', 'Iowa State University', 'University of Kansas']) s = act(s, { type: 'adm_add', school })
    s = act(s, { type: 'adm_submit', early: false })
    s = ageUp(s)
    // Clear any random events that slipped in ahead of the school decision.
    while (s.pending.length && s.pending[0].eventId !== 'after_high_school') s = choose(s, 0)
    s = pick(s, 'after_high_school', 'Enroll at accepted school 1')
    s = pick(s, 'pick_major', 'Science, tech and math')
    s = pick(s, 'pick_major_stem', 'Computer Science')
    s = pick(s, 'pay_tuition', 'Take out student loans')
    expect(s.education.stage).toBe('university')
    // The real school's price for this student, after any aid.
    const yearly = s.education.tuition!
    expect(yearly).toBeGreaterThan(0)
    expect(s.loans[0]).toMatchObject({ kind: 'student', balance: yearly })

    for (let i = 0; i < 4; i++) {
      s = { ...s, pending: [], stats: { ...s.stats, smarts: 90, happiness: 90, health: 100 } }
      s = ageUp(s)
    }
    expect(s.education.degrees).toContain('bachelor')
    expect(s.education.major).toBe('computer_science')
    expect(s.education.stage).toBeNull()
    // Four years of tuition plus interest, and repayment hasn't started yet.
    expect(s.loans[0].balance).toBeGreaterThan(yearly * 4)
  })
})

describe('careers', () => {
  it('lists why a career is locked', () => {
    const teen = at(15)
    expect(missingRequirement(teen, CAREERS_BY_ID.fast_food)).toBeNull()
    expect(missingRequirement(teen, CAREERS_BY_ID.software)).toBe('Must be 18+')
    const grad = at(23, (x) => (x.education.degrees = ['high_school', 'bachelor']))
    grad.education.major = 'arts'
    expect(missingRequirement(grad, CAREERS_BY_ID.software)).toMatch(/Computer Science/)
    expect(missingRequirement(grad, CAREERS_BY_ID.teacher)).toBe('Needs: Teaching certificate')
    grad.licenses = { held: { teaching: 23 }, suspended: {}, trained: [], fails: {} }
    expect(missingRequirement(grad, CAREERS_BY_ID.teacher)).toBeNull()
  })

  it('every career ladder climbs in pay', () => {
    for (const c of CAREERS) {
      for (let i = 1; i < c.ladder.length; i++) expect(c.ladder[i].salary).toBeGreaterThan(c.ladder[i - 1].salary)
    }
  })

  it('gets hired, gets paid on Age Up, and can be promoted', () => {
    let s = at(25, (x) => {
      x.education.degrees = ['high_school']
      x.stats.health = 90
      x.stats.smarts = 90
      x.home = { kind: 'parents' }
    })
    // Full-time jobs go through an interview and an offer.
    s = until(s, { type: 'apply_job', careerId: 'warehouse' }, (x) => {
      let y = x
      while (y.pending.length) y = choose(y, 0)
      return !!y.job
    })
    while (s.pending.length) s = choose(s, 0)
    expect(s.job).toMatchObject({ careerId: 'warehouse', level: 0, salary: 32_000 })
    expect(act(s, { type: 'apply_job', careerId: 'warehouse' })).toBe(s)

    const before = s.money
    s = ageUp(s)
    if (s.job) expect(s.money - before).toBeGreaterThanOrEqual(afterTax(32_000) - 20_000)
    expect(s.lastYear.income).toBeGreaterThan(0)

    s = { ...s, pending: [], job: { careerId: 'warehouse', level: 0, salary: 32_000, performance: 100, yearsAtLevel: 4, yearsInCareer: 4 } }
    s = until(s, { type: 'promotion' }, (x) => x.job!.level === 1)
    expect(s.job!.salary).toBe(39_000)
  })

  it('fires people who stop showing up', () => {
    let s = at(30, (x) => {
      x.job = { careerId: 'warehouse', level: 0, salary: 32_000, performance: 0, yearsAtLevel: 1, yearsInCareer: 1 }
      x.stats.smarts = 0
      x.stats.happiness = 0
    })
    let fired = false
    for (let i = 0; i < 10 && !fired; i++) {
      s = ageUp({ ...s, pending: [], job: s.job ? { ...s.job, performance: 0 } : s.job })
      fired = !s.job
    }
    expect(fired).toBe(true)
  })

  it('retires with a pension', () => {
    let s = at(62, (x) => (x.job = { careerId: 'teacher', level: 3, salary: 100_000, performance: 60, yearsAtLevel: 5, yearsInCareer: 30 }))
    s = act(s, { type: 'retire' })
    expect(s.job).toBeNull()
    expect(s.pension).toBe(40_000)
  })
})

describe('relationships', () => {
  it('dates, marries, and has a baby', () => {
    let s = at(26, (x) => {
      x.stats.looks = 100
      x.money = 50_000
    })
    s = dateSomeone(s)
    const partner = s.family.find((r) => r.relation === 'partner')!
    expect(partner.gender).toBe('female')
    expect(interactionsFor(s, partner)).toContain('propose')

    s = { ...s, family: s.family.map((r) => (r.id === partner.id ? { ...r, closeness: 100, age: 26, since: 20 } : r)) }
    s = until(s, { type: 'interact', personId: partner.id, kind: 'propose' }, (x) => x.family.some((r) => r.relation === 'spouse'))
    s = pick(s, 'wedding', 'A small wedding ($5,000)')
    expect(s.family.find((r) => r.id === partner.id)!.relation).toBe('spouse')

    s = until(s, { type: 'interact', personId: partner.id, kind: 'baby' }, (x) => x.family.some((r) => r.relation === 'child'))
    const baby = s.family.find((r) => r.relation === 'child')!
    expect(baby).toMatchObject({ age: 0, lastName: s.character.lastName })

    s = ageUp(s)
    expect(s.lastYear.expenses).toBeGreaterThanOrEqual(8_000)
  })

  it('one interaction of each kind per person per year', () => {
    const s = at(10)
    const mom = s.family[0]
    const once = act(s, { type: 'interact', personId: mom.id, kind: 'time' })
    expect(once).not.toBe(s)
    expect(act(once, { type: 'interact', personId: mom.id, kind: 'time' })).toBe(once)
  })

  it('neglected partners leave', () => {
    let s = at(25)
    s.family.push({ id: 'px', firstName: 'Sam', lastName: 'X', gender: 'female', age: 25, alive: true, relation: 'partner', closeness: 16, since: 24 })
    for (let i = 0; i < 5; i++) s = ageUp({ ...s, pending: [] })
    expect(s.family.find((r) => r.id === 'px')?.relation).not.toBe('partner')
  })

  it('respects who the player dates', () => {
    let s = newGame({ seed: 4, gender: 'male', dates: 'male' })
    s = { ...s, character: { ...s.character, age: 25 }, stats: { ...s.stats, looks: 100 } }
    s = dateSomeone(s)
    expect(s.family.find((r) => r.relation === 'partner')!.gender).toBe('male')
  })
})

describe('saves', () => {
  it('upgrades version 1 saves', () => {
    const v1 = { ...at(30), version: 1 } as Record<string, unknown>
    for (const k of ['education', 'job', 'pension', 'home', 'loans', 'lastYear', 'nextId']) delete v1[k]
    const s = migrate(v1)!
    expect(s.version).toBe(10)
    expect(s.education.degrees).toContain('high_school')
    expect(s.home.kind).toBe('renting')
    expect(s.market.listings.length).toBeGreaterThan(0)
    expect(ageUp(s).character.age).toBe(31)
  })

  it('rejects junk', () => {
    expect(migrate(null)).toBeNull()
    expect(migrate({ version: 99, character: {} })).toBeNull()
  })
})

describe('whole lives with an active player', () => {
  /** A simple player who studies, works, rents, and dates. */
  function activeLife(seed: number): GameState {
    let s = newGame({ seed })
    for (let i = 0; i < 130 && !s.dead; i++) {
      while (s.pending.length && !s.dead) s = choose(s, (seed + i) % EVENTS_BY_ID[s.pending[0].eventId].choices!.length)
      const age = s.character.age
      if (age >= 6) s = act(s, { type: 'activity', id: 'study' })
      if (age >= 18 && s.home.kind === 'parents' && s.money > 2000) {
        const cheapest = s.market.listings.filter((l) => l.type === 'rent').sort((a, b) => a.price - b.price)[0]
        if (cheapest) s = act(s, { type: 'rent_place', listingId: cheapest.id })
      }
      if (!s.job && age >= 18) {
        for (const c of CAREERS) if (!missingRequirement(s, c)) s = act(s, { type: 'apply_job', careerId: c.id })
      }
      if (s.job) s = act(s, { type: 'work_hard' })
      if (age >= 20) s = act(s, { type: 'find_date' })
      if (age >= 61) s = act(s, { type: 'retire' })
      while (s.pending.length && !s.dead) s = choose(s, 0)
      s = ageUp(s)
    }
    return s
  }

  it('money and stats stay sane across many lives', { timeout: 150_000 }, () => {
    let employed = 0
    let graduates = 0
    for (let seed = 1; seed <= 120; seed++) {
      const s = activeLife(seed)
      expect(s.dead).toBe(true)
      expect(Number.isFinite(s.money)).toBe(true)
      for (const l of s.loans) expect(Number.isFinite(l.balance)).toBe(true)
      for (const v of Object.values(s.stats)) expect(v).toBeGreaterThanOrEqual(0)
      if (s.flags.work_ethic || s.pension || s.log.some((l) => l.text.startsWith('You were hired'))) employed++
      if (s.education.degrees.includes('bachelor')) graduates++
    }
    expect(employed).toBeGreaterThan(80)
    expect(graduates).toBeGreaterThan(5)
  })
})

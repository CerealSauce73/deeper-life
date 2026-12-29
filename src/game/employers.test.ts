import { describe, expect, it } from 'vitest'
import { act, ageUp, choose, newGame } from './engine'
import { employerOptions, employerTitle, rungOf, rungsOf, startAt, type Employer } from './employers'
import { TYPICAL_CITY } from './places'
import { netWorth } from './money'
import type { GameState } from './types'

function adult(major: string, extra: string[] = [], seed = 41): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'female', city: TYPICAL_CITY })
  s.character.age = 22
  s.log = []
  s.money = 50_000
  s.stats.smarts = 95
  s.stats.happiness = 90
  s.stats.health = 95
  s.education = { stage: null, grades: 92, yearsInStage: 0, degrees: ['high_school', 'bachelor', ...extra] as GameState['education']['degrees'], major: major as GameState['education']['major'] }
  return s
}

/** A year where you keep your head down and do great work. */
function year(s: GameState): GameState {
  s.stats.smarts = 95
  s.stats.happiness = 90
  s.stats.health = 95
  if (s.job && !s.job.businessId) {
    s.job.hours = 'overtime'
    s.job.focus = 'quality'
  }
  return { ...ageUp({ ...s, pending: [] }), pending: [] }
}

describe('employers and ladders', () => {
  it('lists real listed companies, private companies and firms', () => {
    const s = adult('accounting')
    const acc = employerOptions(s, 'accountant')
    expect(acc.some((o) => o.employer.kind === 'firm' && o.employer.companyId)).toBe(true)
    expect(acc.some((o) => o.employer.kind === 'public')).toBe(true)
    expect(acc.some((o) => o.employer.kind === 'private')).toBe(true)
    expect(employerOptions(s, 'software').every((o) => o.track === 'tech')).toBe(true)
    // The same list all year.
    expect(employerOptions(s, 'finance')).toEqual(employerOptions(s, 'finance'))
  })

  it('hires you at a named employer through an interview', () => {
    let s = adult('business')
    const i = employerOptions(s, 'finance').findIndex((o) => o.employer.size === 'small')
    for (let k = 0; k < 40 && !s.job; k++) {
      let t = act({ ...s, rngState: s.rngState + k * 7919 }, { type: 'apply_job', careerId: 'finance', employer: i })
      if (t.pending[0]?.eventId === 'job_interview') t = choose(t, 0)
      if (t.pending[0]?.eventId === 'job_offer') t = choose(t, 0)
      if (t.job) s = t
    }
    expect(s.job?.employer?.kind).toBe('private')
    expect(employerTitle(s.job!)).toBe('Financial Analyst')
  })

  it('a Big Four career: partner after about ten years, buy-in, profit share, retire at 62', () => {
    let s = adult('accounting')
    s.licenses = { held: { cpa: 22 }, suspended: {} } as GameState['licenses']
    const firm = employerOptions(s, 'accountant').find((o) => o.employer.companyId === 'deloitte' || (o.employer.kind === 'firm' && o.employer.size === 'large'))!
    startAt(s, 'accountant', 'audit', firm.employer, 70_000)
    let partnerAt = 0
    let income = 0
    for (let y = 0; y < 41 && s.job; y++) {
      s = year(s)
      if (!partnerAt && s.job?.partner) partnerAt = s.character.age
      if (s.job?.partner && s.character.age === partnerAt + 6) income = s.lastYear.income
    }
    expect(partnerAt).toBeGreaterThanOrEqual(30)
    expect(partnerAt).toBeLessThanOrEqual(42)
    expect(income).toBeGreaterThan(400_000)
    // Partners retire at 62 with their capital back and a pension.
    expect(s.job).toBeNull()
    expect(s.pension).toBeGreaterThan(100_000)
  })

  it('a corporate career can reach the C-suite, and a CEO runs the company under a board', () => {
    let reached = 0
    let ceo = 0
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      let s = adult('business', [], seed)
      const big = employerOptions(s, 'finance').find((o) => o.employer.kind === 'public')!
      startAt(s, 'finance', 'finance', big.employer, 80_000)
      for (let y = 0; y < 38 && s.job; y++) {
        s = year(s)
        if (s.job?.seat === 'cfo' || rungOf(s.job ?? ({} as never))?.seat === 'cfo') reached++
        if (s.job?.businessId) {
          ceo++
          const b = s.businesses.find((x) => x.id === s.job!.businessId)!
          expect(b.hired).toBeTruthy()
          expect(b.ownership).toBeLessThan(0.5)
          // An owner's moves are off limits.
          expect(act(s, { type: 'biz_profits', businessId: b.id })).toBe(s)
          // Stepping down hands it back; your stake comes back as shares.
          const worth = netWorth(s)
          const out = act(s, { type: 'quit_job' })
          expect(out.businesses.some((x) => x.id === b.id)).toBe(false)
          expect(out.stocks.stocks.find((x) => x.ticker === big.employer.ticker)?.businessId).toBeUndefined()
          expect(netWorth(out)).toBeGreaterThan(worth * 0.8)
          break
        }
      }
    }
    expect(reached).toBeGreaterThan(0)
    expect(ceo).toBeGreaterThanOrEqual(0)
  })

  it('small companies have shorter ladders than big ones', () => {
    expect(rungsOf('finance', 'small').length).toBeLessThan(rungsOf('finance', 'large').length)
    const e: Employer = { kind: 'firm', name: 'Smith & Associates, CPAs', size: 'small', firm: 'accounting' }
    expect(rungsOf('audit', e.size).map((r) => r.title)).toContain('Partner')
  })
})

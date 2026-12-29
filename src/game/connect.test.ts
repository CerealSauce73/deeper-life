import { describe, expect, it } from 'vitest'
import { FICTIONAL } from './companies'
import { act, ageUp, newGame } from './engine'
import { applyEntry } from './f1'
import { newOps } from './ops'
import { TYPICAL_CITY } from './places'
import { Rng } from './rng'
import { RICH_LIST_SIZE, rivalsOf, rivalsTick } from './rivals'
import { newCircle } from './society'
import { REAL_TEAMS, approachTeam } from './sports'
import { isFamilyTeam, meetOwner, ownerOf, ownerPull, syncTeamOwners } from './teamOwners'
import type { Business, GameState } from './types'
import { bump, companyOf, execTitle, execWorth, holderAt, leadership, worldBillionaires, yearOf } from './world'

function at(age: number, seed = 9): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'female', city: TYPICAL_CITY })
  s.character.age = age
  s.log = []
  s.pending = []
  return s
}

describe('founders and families stay in charge', () => {
  it('keeps a family company chaired by one family into old age', () => {
    const s = at(30)
    const c = companyOf(s, 'loreal')!
    const chairs = [1990, 2010, 2030, 2050, 2070, 2090].map((y) => holderAt(s, c, 'chair', y)!)
    const surname = chairs[0].name.split(' ').slice(1).join(' ')
    for (const e of chairs) {
      expect(e.kin).toBe(true)
      expect(e.name.endsWith(surname)).toBe(true)
    }
    // Each head of the family holds the job for decades and hands over late in life.
    const first = chairs[0]
    expect(first.until - first.born).toBeGreaterThanOrEqual(76)
  })

  it('puts the founder of a younger company at the top from the founding year', () => {
    const s = at(30)
    const c = companyOf(s, 'amazon')!
    const f = holderAt(s, c, 'chair', c.founded)!
    expect(f.founder).toBe(true)
    expect(f.since).toBe(c.founded)
    expect(execTitle(s, c, f, c.founded)).toMatch(/^Founder/)
    // A founder who is also CEO shows up once in the boardroom.
    const ids = leadership(s, c, c.founded + 1).map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('leaves ordinary companies with board churn', () => {
    const s = at(30)
    const c = companyOf(s, 'jpm')!
    expect(holderAt(s, c, 'chair')!.kin).toBeUndefined()
    expect(holderAt(s, c, 'chair')!.founder).toBeUndefined()
  })

  it('gives every family its own surname', () => {
    const s = at(30, 4)
    const seen = new Map<string, string>()
    for (const b of worldBillionaires(s)) {
      if (!b.exec.kin || b.exec.role !== 'chair') continue
      const sur = b.exec.name.split(' ').slice(1).join(' ')
      expect(seen.get(sur) ?? b.company.id).toBe(b.company.id)
      seen.set(sur, b.company.id)
    }
  })
})

describe('the rich list', () => {
  it('is made of the world’s founders and families, richest first', () => {
    const s = at(18)
    rivalsTick(s)
    const list = rivalsOf(s)
    expect(list.length).toBe(RICH_LIST_SIZE)
    for (const r of list) {
      expect(r.personId).toBeTruthy()
      expect(companyOf(s, r.companyId!)).toBeTruthy()
      expect(r.worth).toBeGreaterThanOrEqual(1e9)
    }
    expect(list.filter((r) => /Founder|family/.test(r.title ?? '')).length).toBeGreaterThan(RICH_LIST_SIZE / 2)
  })

  it('replaces the old made-up tycoons and keeps feuds with real people', () => {
    const s = at(30)
    s.rivals = [{ id: 'victor-kane', name: 'Victor Kane', gender: 'male', age: 61, industry: 'Energy', worth: 38e9, feud: 40, generation: 1 }]
    rivalsTick(s)
    expect(rivalsOf(s).some((r) => r.name === 'Victor Kane')).toBe(false)
    const r = rivalsOf(s)[0]
    r.feud = 60
    r.worth *= 1.5
    s.character.age += 1
    rivalsTick(s)
    const again = rivalsOf(s).find((x) => x.id === r.id)
    expect(again?.feud).toBe(57)
  })

  it('works through a few real years', () => {
    let s = at(17)
    s.money = 1e8
    for (let i = 0; i < 4; i++) s = { ...ageUp({ ...s, pending: [] }), pending: [] }
    expect(rivalsOf(s).length).toBeGreaterThanOrEqual(RICH_LIST_SIZE)
    expect(s.sports?.owners && Object.keys(s.sports.owners).length).toBeGreaterThan(100)
  })
})

// The biggest NFL team owned by a businessperson, and one held by an old sports family.
const bizTeam = REAL_TEAMS.find((t) => t.sport === 'football' && !isFamilyTeam(t.id))!.id
const famTeam = REAL_TEAMS.find((t) => t.sport === 'football' && isFamilyTeam(t.id))!.id

describe('team owners', () => {
  it('gives each real team an owner from the world, one per league', () => {
    const s = at(30)
    syncTeamOwners(s)
    const owners = s.sports!.owners!
    const families = REAL_TEAMS.filter((t) => isFamilyTeam(t.id)).length
    expect(families).toBeGreaterThan(REAL_TEAMS.length * 0.2)
    expect(families).toBeLessThan(REAL_TEAMS.length * 0.45)
    expect(Object.keys(owners).length).toBeGreaterThan((REAL_TEAMS.length - families) * 0.9)
    const perLeague = new Set<string>()
    for (const [id, o] of Object.entries(owners)) {
      const r = REAL_TEAMS.find((t) => t.id === id)!
      const key = `${o.personId}|${r.sport}`
      expect(perLeague.has(key)).toBe(false)
      perLeague.add(key)
    }
    const big = ownerOf(s, bizTeam)!
    expect(big.worth).toBeGreaterThanOrEqual(1e9)
    expect(execWorth(s, big.exec!)).toBe(big.worth)
  })

  it('keeps owners from year to year, and knowing them helps a deal', () => {
    const s = at(30)
    syncTeamOwners(s)
    const before = s.sports!.owners![bizTeam].personId
    s.character.age += 1
    syncTeamOwners(s)
    expect(s.sports!.owners![bizTeam].personId).toBe(before)
    const o = ownerOf(s, bizTeam)!
    expect(ownerPull(s, bizTeam).points).toBe(0)
    bump(s, o.exec!.id, 60)
    expect(ownerPull(s, bizTeam).points).toBeGreaterThan(0.1)
  })

  it('names the owner when your chief of staff approaches', () => {
    const s = at(40)
    s.money = 50e9
    s.lifestyle.staff.chief_of_staff = 'Pat Doe'
    syncTeamOwners(s)
    const out = approachTeam(s, new Rng(1), bizTeam, 0.05, false, 0, 50)
    expect(out?.text).toContain(ownerOf(s, bizTeam)!.name)
  })

  it('lets you meet an owner in their box', () => {
    let s = at(40)
    s.money = 1e9
    s.lifestyle.staff.chief_of_staff = 'Pat Doe'
    syncTeamOwners(s)
    const o = ownerOf(s, bizTeam)!
    s = act(s, { type: 'team_owner_meet', teamId: bizTeam })
    expect(s.world?.known[o.exec!.id]?.closeness).toBeGreaterThan(10)
  })

  it('leaves about a third of teams with old sports families you can still get to know', () => {
    const s = at(40)
    s.lifestyle.staff.chief_of_staff = 'Pat Doe'
    const a = ownerOf(s, famTeam)!
    expect(a.family).toBe(true)
    expect(a.exec).toBeUndefined()
    expect(a.title).toMatch(/generation owner/)
    // The family passes the team down, keeping the surname.
    s.character.age += 60
    const b = ownerOf(s, famTeam)!
    expect(b.name.split(' ').pop()).toBe(a.name.split(' ').pop())
    s.character.age -= 60
    const out = meetOwner(s, new Rng(1), famTeam)!
    out.apply!(s)
    expect(ownerPull(s, famTeam).points).toBeGreaterThan(0)
  })
})

describe('the rest of the world', () => {
  it('pits big companies against real and made-up companies in their industry', () => {
    const s = at(30)
    const b = { type: 'airline', locations: 1, scale: 1, reputation: 50, value: 5e8, listing: undefined } as unknown as Business
    const o = newOps(b, new Rng(3))
    expect(o.rivals.every((r) => r.companyId)).toBe(true)
    expect(o.rivals.every((r) => ['delta', 'united', 'southwest', 'x:SKYW'].includes(r.companyId!))).toBe(true)
    void s
  })

  it('keeps neighborhood shops up against mostly local rivals', () => {
    const b = { type: 'salon', locations: 1, scale: 1, reputation: 50, value: 2e5 } as unknown as Business
    expect(newOps(b, new Rng(3)).rivals.some((r) => r.companyId)).toBe(false)
  })

  it('gives the made-up listed companies real headquarters and leaders', () => {
    const s = at(30)
    const c = companyOf(s, 'x:NOVA')!
    expect(c.hq).toBe(FICTIONAL.NOVA.hq)
    expect(c.fictional).toBe(true)
    expect(holderAt(s, c, 'chair')).toBeTruthy()
    expect(s.stocks.stocks.some((x) => x.ticker === 'VLMT')).toBe(true)
    expect(yearOf(s)).toBeGreaterThan(c.founded)
  })

  it('fills the Obsidian Circle with the world’s billionaires and bosses', () => {
    const s = at(40)
    rivalsTick(s)
    const c = newCircle(s, new Rng(5))
    expect(c.members.length).toBeGreaterThanOrEqual(9)
    expect(c.members.every((m) => m.personId)).toBe(true)
    expect(c.members.some((m) => m.vampire)).toBe(true)
  })

  it('lets you apply for an F1 entry again in the same year', () => {
    const s = at(40)
    s.money = 5e9
    s.flags.f1_applied = yearOf(s)
    s.flags.f1_tries = 1
    expect(applyEntry(s, new Rng(2), 'me', 'Test Racing', false)).not.toBeNull()
  })
})

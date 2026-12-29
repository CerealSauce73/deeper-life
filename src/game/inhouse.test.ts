import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { auditFee, auditorProblem } from './audit'
import { bookJob, builderCut } from './perks'
import type { GameState } from './types'

const quiet = (s: GameState) => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true } }
}
function owner(): GameState {
  let s = newGame({ seed: 4, firstName: 'Ava', gender: 'female' })
  s.character.age = 40
  s.money = 5e9
  s.education.degrees = ['high_school', 'bachelor', 'mba']
  s.education.major = 'business'
  for (const name of ['Stonebridge Builders', 'Byteforge', 'Ledger & Co']) s = act(s, { type: 'start_business', bizType: 'coffee_shop', structure: 'llc', name })
  s.businesses[0].type = 'construction'
  s.businesses[2].type = 'accounting_firm'
  for (const b of s.businesses) b.cash = 1e9
  return s
}

describe('in-house work', () => {
  it('books your builds to your own builder and spreads the revenue over the build', () => {
    const s = owner()
    const builder = s.businesses[0]
    bookJob(s, 'construction', 90_000_000, 'Byteforge Campus', 3, s.businesses[1].id)
    expect(builder.jobs).toHaveLength(1)
    const before = builder.cash
    const next = quiet(s)
    const b = next.businesses.find((x) => x.id === builder.id)!
    expect(b.inHouse?.total).toBe(30_000_000)
    expect(b.jobs?.[0].left).toBe(60_000_000)
    expect(b.lastYear.revenue).toBeGreaterThan(30_000_000)
    expect(b.cash).toBeGreaterThan(before)
  })

  it('gives the builder discount only between private companies', () => {
    const s = owner()
    expect(builderCut(s)).toBe(0.85)
    expect(builderCut(s, s.businesses[1])).toBe(0.85)
    s.businesses[1].listing = { ticker: 'BYTE', shares: 1e7, price: 10, ipoPrice: 10, ipoAge: 38 }
    expect(builderCut(s, s.businesses[1])).toBe(1)
    s.businesses[0].listing = { ticker: 'STON', shares: 1e7, price: 10, ipoPrice: 10, ipoAge: 38 }
    expect(builderCut(s)).toBe(1)
  })

  it('makes public companies pay an independent auditor, never your own firm', () => {
    let s = owner()
    const tech = s.businesses[1]
    expect(auditorProblem(s, tech, 'own')).toBeNull()
    s = act(s, { type: 'biz_auditor', businessId: tech.id, kind: 'own' })
    expect(s.businesses.find((x) => x.id === tech.id)!.audit?.kind).toBe('own')
    s.businesses[1].listing = { ticker: 'BYTE', shares: 1e7, price: 10, ipoPrice: 10, ipoAge: 38 }
    expect(auditorProblem(s, s.businesses[1], 'own')).toContain('independent')
    s = quiet(s)
    const t = s.businesses.find((x) => x.id === tech.id)!
    expect(t.audit?.kind).toBe('big4')
    expect(t.books[t.books.length - 1].audit).toBe(auditFee(t, 'big4') || t.books[t.books.length - 1].audit)
  })
})

describe('choosing in-house', () => {
  it('lets you turn off using your own company, and hired CEOs use it too', () => {
    let s = owner()
    s = act(s, { type: 'in_house', bizType: 'construction', on: false })
    expect(builderCut(s)).toBe(1)
    expect(bookJob(s, 'construction', 1e6, 'x')).toBeUndefined()
    s = act(s, { type: 'in_house', bizType: 'construction', on: true })
    expect(builderCut(s)).toBe(0.85)
    // A chain run by a hired CEO opens locations; the fit-out goes to your builder.
    const chain = s.businesses[1]
    chain.ceo = false
    chain.execs.ceo = { name: 'Dana Reyes', skill: 80, salary: 500_000 } as never
    chain.cash = 5e9
    chain.locations = 40
    chain.lastYear = { revenue: 5e7, costs: 4e7, profit: 1e7 }
    s = quiet(s)
    const builder = s.businesses[0]
    expect((builder.jobs ?? []).some((j) => j.label.includes('Byteforge')) || (builder.inHouse?.items ?? []).some((i) => i.label.includes('Byteforge'))).toBe(true)
  })
})

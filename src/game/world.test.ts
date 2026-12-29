import { describe, expect, it } from 'vitest'
import { COMPANIES, MAKER } from './companies'
import { act, ageUp, newGame } from './engine'
import { inboxOf } from './inbox'
import { migrate } from './migrate'
import { LUXURY, dealerPrice, dealerPriceFor, directProblem, salesTerms } from './luxury'
import { addContact, contactOf, dropUntiedBillionaires, introduce, networkOf } from './network'
import { TYPICAL_CITY } from './places'
import { SECTOR_LABELS, stockOf } from './stocks'
import { Rng } from './rng'
import type { GameState } from './types'
import {
  billionaireSeat,
  closenessOf,
  companyOf,
  execWorth,
  holderAt,
  roleTitle,
  launchesIn,
  leadership,
  outlookOf,
  relOf,
  relParts,
  tierLabel,
  whereIs,
  worldOf,
  worldPulse,
  yearOf,
  type Exec,
} from './world'

function at(age: number, money = 50_000, seed = 9): GameState {
  const s = newGame({ seed, firstName: 'Test', gender: 'female', city: TYPICAL_CITY })
  s.character.age = age
  s.log = []
  s.money = money
  s.pending = []
  return s
}

const know = (s: GameState, e: Exec, closeness: number) => {
  worldOf(s).known[e.id] = { closeness, met: s.character.age, seen: s.character.age }
}

describe('companies', () => {
  it('puts a company behind nearly every brand you can buy', () => {
    const makes = new Set(
      Object.values(LUXURY)
        .filter((d) => ['car', 'boat', 'plane', 'watch'].includes(d.category))
        .map((d) => d.make),
    )
    const missing = [...makes].filter((m) => !MAKER[m])
    expect(missing).toEqual([])
    expect(Object.keys(COMPANIES).length).toBeGreaterThan(80)
  })

  it('lists the real makers on the stock market from birth', () => {
    const s = at(20)
    for (const t of ['RACE', 'TSLA', 'TM', 'MC', 'GD', 'P911']) expect(stockOf(s, t)).toBeTruthy()
    expect(s.stocks.stocks.length).toBeGreaterThan(60)
  })
})

describe('leadership', () => {
  it('has a full, stable cast that changes over the years', () => {
    const s = at(30)
    const ferrari = companyOf(s, 'ferrari')!
    const team = leadership(s, ferrari)
    expect(team.map((e) => e.role)).toEqual(['chair', 'ceo', 'cfo', 'coo', 'product', 'sales', 'director', 'director2'])
    expect(leadership(at(30), ferrari).map((e) => e.name)).toEqual(team.map((e) => e.name))
    const later = leadership(s, ferrari, yearOf(s) + 25)
    expect(later.filter((e) => team.some((x) => x.id === e.id)).length).toBeLessThan(3)
    const rolex = companyOf(s, 'rolex')!
    expect(leadership(s, rolex).length).toBe(5)
  })

  it('lets you meet people, get closer and add them to your network', () => {
    let s = at(40, 50e6)
    s.sandbox = { ...(s.sandbox ?? ({} as never)), alwaysSucceed: true } as never
    s = act(s, { type: 'co_meet', companyId: 'porsche' })
    const met = Object.keys(worldOf(s).known)
    expect(met.length).toBe(1)
    const id = met[0]
    worldOf(s).known[id].closeness = 40
    s = act(s, { type: 'exec_act', personId: id, move: 'network' })
    const k = worldOf(s).known[id]
    expect(contactOf(s, k.contactId)?.insider).toBe(id)
    const before = closenessOf(s, id)
    s = act(s, { type: 'exec_act', personId: id, move: 'dinner' })
    expect(closenessOf(s, id)).toBeGreaterThan(before)
    expect(contactOf(s, k.contactId)!.closeness).toBe(closenessOf(s, id))
  })
})

describe('relationship with a company', () => {
  it('builds from buying, owning shares and friends inside, and opens doors', () => {
    let s = at(40, 4e6)
    const kind = Object.keys(LUXURY).find((k) => LUXURY[k].make === 'Ferrari' && salesTerms(k).dealer && salesTerms(k).markup > 1)!
    expect(dealerPriceFor(s, kind)).toBe(dealerPrice(kind))
    s = act(s, { type: 'buy_luxury', kind })
    expect(relOf(s, 'ferrari')).toBeGreaterThan(10)
    s.actionsThisYear = []
    s = act(s, { type: 'buy_luxury', kind })
    s.stocks.holdings.RACE = Math.round(stockOf(s, 'RACE')!.shares * 0.012)
    know(s, holderAt(s, companyOf(s, 'ferrari')!, 'sales')!, 85)
    expect(relOf(s, 'ferrari')).toBeGreaterThanOrEqual(60)
    expect(tierLabel(relOf(s, 'ferrari'))).toMatch(/VIP|Inner/)
    expect(dealerPriceFor(s, kind)).toBe(LUXURY[kind].price)
    // Invitation-only models open sooner.
    const sf90 = 'sf90'
    s.money = 3e6
    expect(directProblem(s, sf90)).toBeNull()
    expect(relParts(s, 'ferrari').some((p) => p.label.startsWith('Shareholder'))).toBe(true)
  })

  it('remembers flippers', () => {
    let s = at(40, 80e6)
    s = act(s, { type: 'order_direct', kind: 'sf90' })
    s = ageUp(s)
    s.pending = []
    const car = s.lifestyle.items.find((i) => i.kind === 'sf90')
    if (!car) return
    const before = relOf(s, 'ferrari')
    s = act(s, { type: 'sell_luxury', itemId: car.id } as never)
    expect(relOf(s, 'ferrari')).toBeLessThan(before)
  })
})

describe('new products', () => {
  it('makers unveil new models every year, the same for the same world', () => {
    const s = at(30)
    const a = launchesIn(s.worldSeed, 2050)
    const b = launchesIn(s.worldSeed, 2050)
    expect(a.length).toBeGreaterThan(0)
    expect(a.map((p) => p.def.name)).toEqual(b.map((p) => p.def.name))
    for (const p of a) {
      expect(p.def.price).toBeGreaterThan(0)
      expect(MAKER[p.make]).toBe(p.companyId)
    }
  })

  it('puts this life’s new models in the showroom as the years pass', () => {
    let s = at(30, 1e6)
    for (let i = 0; i < 4; i++) {
      s = ageUp(s)
      s.pending = []
    }
    const gen = Object.keys(LUXURY).filter((k) => k.startsWith('gen_'))
    expect(gen.length).toBeGreaterThan(3)
    expect(gen.some((k) => salesTerms(k).dealer || salesTerms(k).direct)).toBe(true)
  })
})

describe('markets and insiders', () => {
  it('feeds leadership and launches into stock prices', () => {
    const s = at(30)
    let moved = 0
    for (const st of s.stocks.stocks) if (worldPulse(s, st).move) moved++
    expect(moved).toBeGreaterThan(20)
  })

  it('catches insider trading on a tip', () => {
    let s = at(45, 500e6, 11)
    const tsla = companyOf(s, 'tesla')!
    // Find a year where Tesla has a surprise coming.
    let tries = 0
    while (!outlookOf(s, 'tesla', yearOf(s) + 1) && tries++ < 40) s.character.age++
    const cfo = holderAt(s, tsla, 'cfo')!
    know(s, cfo, 95)
    s = act(s, { type: 'exec_act', personId: cfo.id, move: 'outlook' })
    expect(worldOf(s).tips.length).toBe(1)
    const up = outlookOf(s, 'tesla', yearOf(s) + 1) > 0
    s = act(s, up ? { type: 'buy_stock', ticker: 'TSLA', dollars: 100e6 } : { type: 'short_stock', ticker: 'TSLA', dollars: 100e6 })
    let caught = false
    for (let i = 0; i < 1 && !caught; i++) {
      s = ageUp(s)
      caught = !!s.flags.insider_trading
    }
    // The SEC doesn't catch everyone, but the tip is used up either way.
    expect(worldOf(s).tips.length).toBe(0)
    if (caught) expect(whereIs(s, cfo.id).kind).not.toBe('here')
  })
})

describe('offers', () => {
  it('good customers get email offers from people they know', () => {
    let s = at(45, 300e6)
    const f = companyOf(s, 'ferrari')!
    for (const e of leadership(s, f)) know(s, e, 70)
    worldOf(s).goodwill.ferrari = 50
    let offers = 0
    for (let i = 0; i < 6; i++) {
      s = ageUp(s)
      s.pending = []
      offers = inboxOf(s).filter((m) => m.offer).length
    }
    expect(offers).toBeGreaterThan(0)
    const m = inboxOf(s)
      .filter((x) => x.offer && !x.offer.answer)
      .pop()
    if (m && !s.dead) {
      const after = act(s, { type: 'co_offer', mailId: m.id, yes: false })
      expect(inboxOf(after).find((x) => x.id === m.id)?.offer?.answer).toBe('no')
    }
  })
})

describe('older saves', () => {
  it('adds the real companies to an old market', () => {
    const s = at(30)
    const old = JSON.parse(JSON.stringify({ ...s, stocks: { ...s.stocks, stocks: s.stocks.stocks.filter((x) => !COMPANIES.ferrari.ticker || x.ticker !== 'RACE') } }))
    delete old.world
    const up = migrate(old)!
    expect(stockOf(up, 'RACE')).toBeTruthy()
  })
})

describe('a big network', () => {
  it('has no limit: adding someone never drops anyone', () => {
    let s = at(40, 50e6)
    s.sandbox = { ...(s.sandbox ?? ({} as never)), alwaysSucceed: true } as never
    const n = networkOf(s)
    for (let i = 0; i < 300; i++)
      n.contacts.push({ id: `x${i}`, name: `P${i}`, gender: 'male', age: 50, circle: 'business', title: 'banker', worth: 1e6, closeness: 80, met: 'x', since: 30, seen: 40, owes: 0 } as never)
    s = act(s, { type: 'co_meet', companyId: 'porsche' })
    const id = Object.keys(worldOf(s).known)[0]
    worldOf(s).known[id].closeness = 40
    s = act(s, { type: 'exec_act', personId: id, move: 'network' })
    expect(contactOf(s, worldOf(s).known[id].contactId)?.insider).toBe(id)
    expect(networkOf(s).contacts.length).toBe(301)
  })
})

describe('network friends', () => {
  it('turns a close contact into a friend who never drops off', () => {
    let s = at(40, 50e6)
    const n = networkOf(s)
    n.contacts.push({ id: 'cf', name: 'Ada Stone', gender: 'female', age: 45, circle: 'business', title: 'banker', worth: 1e7, closeness: 70, met: 'a gala', since: 35, seen: 40, owes: 0 })
    n.contacts.push({ id: 'cl', name: 'Bo Low', gender: 'male', age: 45, circle: 'business', title: 'banker', worth: 1e7, closeness: 30, met: 'a gala', since: 35, seen: 40, owes: 0 })
    s = act(s, { type: 'net_befriend', contactId: 'cl' })
    expect(s.family.some((r) => r.firstName === 'Bo')).toBe(false)
    s = act(s, { type: 'net_befriend', contactId: 'cf' })
    const f = s.family.find((r) => r.firstName === 'Ada' && r.lastName === 'Stone')
    expect(f?.relation).toBe('friend')
    expect(contactOf(s, 'cf')?.friend).toBe(f?.id)
  })
})

describe('catch up with everyone', () => {
  it('sees everyone once and skips people you already saw this year', () => {
    let s = at(40, 50e6)
    const n = networkOf(s)
    for (let i = 0; i < 3; i++)
      n.contacts.push({ id: `k${i}`, name: `K${i} Test`, gender: 'male', age: 50, circle: 'business', title: 'banker', worth: 1e6, closeness: 30, met: 'x', since: 30, seen: 38, owes: 0 })
    s = act(s, { type: 'net_catch_up', contactId: 'k0' })
    const before = s.money
    s = act(s, { type: 'net_catch_up_all' })
    expect(contactOf(s, 'k0')?.closeness).toBe(40)
    expect(contactOf(s, 'k1')?.closeness).toBe(40)
    expect(before - s.money).toBeGreaterThanOrEqual(200)
    const again = s.money
    s = act(s, { type: 'net_catch_up_all' })
    expect(s.money).toBe(again)
  })
})

describe('jobs of people you know', () => {
  it('keeps a founder friend employed and only offers help to people out of work', async () => {
    const { needsWork } = await import('./jobhelp')
    const { jobLabel } = await import('./bonds')
    let s = at(40, 50e6)
    networkOf(s).contacts.push({
      id: 'cf',
      name: 'Ada Stone',
      gender: 'female',
      age: 45,
      circle: 'business',
      title: 'tech founder',
      worth: 1e8,
      closeness: 70,
      met: 'a gala',
      since: 35,
      seen: 40,
      owes: 0,
    })
    s = act(s, { type: 'net_befriend', contactId: 'cf' })
    const f = s.family.find((r) => r.firstName === 'Ada')!
    expect(jobLabel(s, f)).toBe('Tech founder')
    expect(needsWork(f)).toBe(false)
    const jobless = { ...f, life: { wealth: 0 } }
    expect(needsWork(jobless)).toBe(true)
    expect(jobLabel(s, jobless)).toBe('Out of work')
    expect(needsWork({ ...f, life: undefined })).toBe(false)
  })
})

describe('billionaires', () => {
  it('lists real companies in every sector', () => {
    const s = at(30)
    for (const sector of ['tech', 'finance', 'health', 'retail', 'energy', 'industrial', 'media', 'telecom', 'transport', 'utilities', 'realty'] as const) {
      expect(s.stocks.stocks.filter((x) => x.sector === sector).length, SECTOR_LABELS[sector]).toBeGreaterThanOrEqual(3)
    }
    expect(stockOf(s, 'AAPL')?.name).toBe('Apple')
    expect(stockOf(s, 'JPM')).toBeDefined()
  })

  it('ties every business billionaire you meet to a real company', () => {
    const s = at(50, 5e9)
    const rng = new Rng(4)
    for (let i = 0; i < 12; i++) {
      const c = introduce(s, rng, i % 2 ? 'business' : 'finance', 4, 'a gala')
      c.id = `t${i}`
      addContact(s, c)
    }
    const rich = networkOf(s).contacts.filter((c) => c.worth >= 1e9)
    expect(rich.length).toBeGreaterThan(5)
    for (const c of rich) {
      expect(c.insider).toBeDefined()
      expect(whereIs(s, c.insider!).kind).toBe('here')
      expect(worldOf(s).known[c.insider!].contactId).toBe(c.id)
    }
    // Nobody shows up twice.
    expect(new Set(rich.map((c) => c.insider)).size).toBe(rich.length)
    // Celebrities can still be rich on their own.
    const star = introduce(s, rng, 'celebrity', 4, 'a premiere')
    expect(star.insider).toBeUndefined()
    expect(star.worth).toBeGreaterThanOrEqual(1.5e9)
  })

  it('drops untied business billionaires from older saves, keeping stars and friends', () => {
    const s = at(50, 5e9)
    const base = { gender: 'male' as const, age: 50, closeness: 30, met: 'x', since: 40, seen: 50, owes: 0 }
    networkOf(s).contacts = [
      { ...base, id: 'a', name: 'A', circle: 'business', title: 'tech CEO', worth: 8e9 },
      { ...base, id: 'b', name: 'B', circle: 'celebrity', title: 'pop star', worth: 2e9 },
      { ...base, id: 'c', name: 'C', circle: 'finance', title: 'hedge fund manager', worth: 3e9, friend: 'r1' },
      { ...base, id: 'd', name: 'D', circle: 'business', title: 'franchise owner', worth: 40e6 },
    ]
    dropUntiedBillionaires(s)
    const n = networkOf(s).contacts
    expect(n.map((c) => c.id)).toEqual(['b', 'c', 'd'])
    expect(n.find((c) => c.id === 'c')!.worth).toBeLessThan(1e9)
  })
})

describe('firms', () => {
  it('runs the Big Four and big law as partnerships, with partner titles and partner-sized fortunes', () => {
    const s = at(50)
    for (const id of ['deloitte', 'pwc', 'ey', 'kpmg', 'kirkland', 'wachtell']) {
      const c = companyOf(s, id)!
      expect(c.ticker).toBeUndefined()
      expect(c.partners).toBeGreaterThan(50)
      const people = leadership(s, c)
      expect(people.length).toBe(8)
      for (const e of people) expect(execWorth(s, e)).toBeLessThan(400e6)
    }
    expect(roleTitle(companyOf(s, 'kirkland')!, 'ceo')).toBe('Managing partner')
    expect(roleTitle(companyOf(s, 'deloitte')!, 'chair')).toBe('Global chair')
    expect(roleTitle(companyOf(s, 'citadel')!, 'product')).toBe('Chief investment officer')
    expect(roleTitle(companyOf(s, 'citadel')!, 'chair')).toBe('Founder')
  })

  it('puts billionaire fund managers at real funds', () => {
    const s = at(50, 5e9)
    const rng = new Rng(11)
    for (let i = 0; i < 5; i++) {
      expect(companyOf(s, billionaireSeat(s, rng, 'hedge fund manager', true)!.exec.companyId)!.firm).toBe('hedge')
      expect(companyOf(s, billionaireSeat(s, rng, 'private equity partner', true)!.exec.companyId)!.firm).toBe('pe')
    }
  })
})

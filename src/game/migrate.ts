import { CITIES } from './places'
import { openPeriod } from './accounting'
import { BUSINESSES } from './business'
import { newRenown } from './fame'
import { LUXURY, RENAMED, fullName, newLifestyle } from './luxury'
import { newPolitics } from './politics'
import { appraise, askingRent, fallbackHome, refreshMarket } from './realestate'
import { Rng, mixSeed } from './rng'
import { newAngel } from './angel'
import { newLegacy } from './legacy'
import { upgradeOffices } from './offices'
import { newStockMarket } from './stocks'
import { upgradeCompanyUse } from './tenancy'
import { upgradeCourse } from './golf'
import { ensureWorld } from './world'
import { syncTeamOwners } from './teamOwners'
import { hedgeOf } from './hedge'
import { defOf } from './f1'
import { convertManaged, newManagedAccount } from './team'
import { dropUntiedBillionaires } from './network'
import type { Business, GameState, LocationId, Property, SchoolStage, Stock, StockMarket, StyleId } from './types'
import { addLog, datingDefault, fmtMoney, newId } from './util'

type AnySave = Record<string, unknown> & { version: number }

/** Brings a save from an older version up to the current one, or returns null if it can't be read. */
export function migrate(raw: unknown): GameState | null {
  if (!raw || typeof raw !== 'object') return null
  let s = raw as AnySave
  if (!s.character || typeof s.version !== 'number') return null
  if (s.version < 1 || s.version > 10) return null
  if (s.version === 1) s = fromV1(s)
  if (s.version === 2) s = fromV2(s)
  if (s.version === 3) s = { ...s, version: 4, businesses: [], stocks: newStockMarket() }
  if (s.version === 4) s = fromV4(s)
  if (s.version === 5) s = { ...s, version: 6, pros: {}, managed: newManagedAccount(), boardSeats: [] }
  if (s.version === 6)
    s = {
      ...s,
      version: 7,
      lifestyle: newLifestyle(),
      renown: newRenown(),
      foundation: null,
      named: [],
      offshore: { balance: 0, routing: false },
      trust: false,
      politics: newPolitics(),
    }
  if (s.version === 7) s = fromV7(s)
  if (s.version === 8) s = { ...s, version: 9, sandbox: null }
  if (s.version === 9) s = { ...s, version: 10, will: null, legacy: newLegacy() }
  const g = realCities(s as unknown as GameState)
  upgradeOffices(g)
  ensureWorld(g)
  dropUntiedBillionaires(g)
  // An older bug could list the same person twice on the rich list.
  if (g.rivals) g.rivals = g.rivals.filter((r, i, all) => all.findIndex((x) => x.id === r.id) === i)
  if (g.character.age >= 18 && !g.sports?.owners && (g.money >= 25e6 || (g.sports?.teams.length ?? 0) > 0)) syncTeamOwners(g)
  // The advisor account used to be one number; now it holds real shares.
  if (convertManaged(g))
    addLog(
      g,
      `${g.pros.advisor!.name} turned your managed account into real holdings: ${Object.keys(g.managed.positions ?? {}).length} stocks plus bonds, worth ${fmtMoney(g.managed.balance)}.`,
      'neutral',
    )
  // F1 team values used to compound about 10% a year; pull runaway ones back to a real-life range.
  for (const [id, x] of Object.entries(g.f1World?.teams ?? {})) {
    const cap = (defOf(id)?.value ?? x.value) * 1.04 ** Math.max(0, g.character.birthYear + g.character.age - 2025) * 1.5
    if (x.value > cap) x.value = Math.round(cap)
  }
  for (const p of g.properties) upgradeCompanyUse(p)
  for (const c of g.estates?.golf ?? []) upgradeCourse(c)
  // Hedge funds used to be one pile of money; now they have books and PMs.
  for (const b of g.businesses) if (b.type === 'hedge_fund' && !b.hedge) hedgeOf(g, b)
  for (const snap of g.past ?? []) for (const p of snap.properties ?? []) upgradeCompanyUse(p)
  // Friends made from your network before their work came with them.
  for (const c of g.network?.contacts ?? []) {
    const f = c.friend && g.family.find((r) => r.id === c.friend)
    if (f && !f.life) f.life = { job: c.title.charAt(0).toUpperCase() + c.title.slice(1), wealth: c.worth }
  }
  return g
}

/** Made-up cities from before the real map, and the real cities that took their place. */
const OLD_CITIES: Record<string, string> = {
  'Bay City': 'us/ca/san-francisco',
  Riverton: 'us/oh/cincinnati',
  Lakeshore: 'us/il/chicago',
  'Port Haven': 'us/md/baltimore',
  'Granite Falls': 'us/ut/salt-lake-city',
  'Sierra Vista': 'us/ca/sacramento',
  Kingsbridge: 'us/ny/new-york-city',
  Northfield: 'us/mn/minneapolis',
  Westport: 'us/or/portland',
  'Capital City': 'us/dc/washington',
  Ironwood: 'us/pa/pittsburgh',
  'Silver Lake': 'us/ca/los-angeles',
}

/** Teams, papers and vampire haunts in older saves move to the real cities. */
function realCities(s: GameState): GameState {
  const swap = <T>(x: T): T => {
    if (x === undefined) return x
    let json = JSON.stringify(x)
    for (const [old, id] of Object.entries(OLD_CITIES)) json = json.split(old).join(CITIES[id].name)
    return JSON.parse(json) as T
  }
  if (s.sports) {
    s.sports = swap(s.sports)
    for (const t of [...s.sports.teams, ...s.sports.listings]) {
      if (t.city) continue
      const city = Object.values(OLD_CITIES).find((id) => t.name.startsWith(`${CITIES[id].name} `))
      if (city) t.city = city
    }
  }
  if (s.media) s.media = swap(s.media)
  if (s.vampire) s.vampire = swap(s.vampire)
  return s
}

/** Version 1 had no school, work, housing or relationships beyond parents. */
function fromV1(v1: AnySave): AnySave {
  const s = v1 as unknown as GameState
  const age = s.character.age
  const stage: SchoolStage | null = age < 5 ? null : age < 11 ? 'elementary' : age < 14 ? 'middle' : age < 18 ? 'high' : null
  return {
    ...v1,
    version: 2,
    flags: { dates: datingDefault(s.character.gender), ...s.flags },
    education: { stage, grades: s.stats.smarts, yearsInStage: 0, degrees: age >= 18 ? ['high_school'] : [] },
    job: null,
    pension: 0,
    home: { homeId: age >= 18 ? 'studio' : 'parents', owned: false, value: 0 },
    loans: [],
    lastYear: { income: 0, expenses: 0 },
    nextId: 0,
  }
}

/** Version 2 had a fixed list of homes; version 3 has a real estate market. */
const V2_HOMES: Record<string, { style: StyleId; location: LocationId; beds: number; sqft: number; owned: boolean }> = {
  studio: { style: 'studio', location: 'suburbs', beds: 0, sqft: 500, owned: false },
  apartment: { style: 'condo', location: 'suburbs', beds: 2, sqft: 1000, owned: false },
  rental_house: { style: 'ranch', location: 'suburbs', beds: 3, sqft: 1600, owned: false },
  condo: { style: 'condo', location: 'suburbs', beds: 2, sqft: 1100, owned: true },
  house: { style: 'colonial', location: 'suburbs', beds: 4, sqft: 2400, owned: true },
  luxury: { style: 'modern', location: 'beach', beds: 4, sqft: 3200, owned: true },
  mansion: { style: 'mansion', location: 'suburbs', beds: 7, sqft: 12000, owned: true },
}

function fromV2(v2: AnySave): AnySave {
  const old = v2.home as { homeId: string; owned: boolean; value: number }
  const s = { ...v2, version: 3, home: { kind: 'parents' }, properties: [], market: { listings: [], index: 100, change: 0 } } as unknown as GameState
  const def = V2_HOMES[old?.homeId]
  if (def) {
    const p: Property = {
      id: newId(s, 'prop'),
      address: '1 Elm Street',
      kind: 'home',
      style: def.style,
      location: def.location,
      beds: def.beds,
      baths: Math.max(1, Math.ceil(def.beds * 0.75)),
      sqft: def.sqft,
      acres: def.style === 'studio' || def.style === 'condo' ? 0 : 0.3,
      units: 1,
      amenities: [],
      condition: 80,
      yearBuilt: 2000,
      value: 0,
      boughtFor: 0,
      use: 'residence',
      rentLevel: 'market',
      occupied: 0,
    }
    p.value = def.owned && old.value ? old.value : appraise(p, 100)
    p.boughtFor = p.value
    if (def.owned) {
      s.properties.push(p)
      s.home = { kind: 'owned', propertyId: p.id }
      for (const l of s.loans) if (l.kind === 'mortgage') l.propertyId = p.id
    } else {
      s.home = { kind: 'renting', rental: p, rent: Math.round(askingRent(p) / 120) * 120 }
    }
  } else if (s.character.age >= 18 && old?.homeId !== 'parents') {
    fallbackHome(s)
  }
  if (s.character.age >= 16) refreshMarket(s, new Rng(s.rngState ^ 0x5eed))
  return s as unknown as AnySave
}

/** Version 4 had no financial statements, fraud or bonds, shorts and options. */
function fromV4(v4: AnySave): AnySave {
  const s = { ...v4, version: 5 } as unknown as GameState
  for (const b of s.businesses as (Business & Partial<Business>)[]) {
    const def = BUSINESSES[b.type]
    b.equipment ??= Math.round(def.startup * 0.5 + (b.locations - 1) * def.expand * 0.7)
    b.paidIn ??= Math.round(b.invested + b.shareholders.reduce((sum, h) => sum + h.invested, 0))
    b.period ??= openPeriod(b.cash)
    b.books ??= []
    b.cooking ??= 0
    b.fakeProfit ??= 0
    b.skimmed ??= 0
  }
  const fresh = newStockMarket()
  const old = s.stocks as StockMarket & Partial<StockMarket>
  for (const st of old.stocks as (Stock & Partial<Stock>)[]) {
    const seed = fresh.stocks.find((x) => x.ticker === st.ticker)
    const own = s.businesses.find((b) => b.id === st.businessId)
    st.shares ??= own?.listing?.shares ?? (seed?.shares || 10_000_000)
  }
  for (const seed of fresh.stocks) if (!old.stocks.some((x) => x.ticker === seed.ticker)) old.stocks.push(seed)
  old.rate ??= fresh.rate
  old.bonds ??= []
  old.shorts ??= {}
  old.options ??= []
  old.marginDebt ??= 0
  return s as unknown as AnySave
}

/** Version 7 had generic luxury models and no angel investing or Age Down. */
function fromV7(v7: AnySave): AnySave {
  const s = { ...v7, version: 8, angel: newAngel(), worldSeed: mixSeed(Number(v7.rngState) || 0, 0x3017d), past: [], rewinds: 0 } as unknown as GameState
  for (const i of s.lifestyle.items) {
    const kind = RENAMED[i.kind]
    if (!kind) continue
    i.kind = kind
    i.name = fullName(LUXURY[kind])
  }
  return s as unknown as AnySave
}

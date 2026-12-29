// A connected world: the companies behind the brands, the people who run them, and what knowing them gets you.
//
// Leadership and new products are worked out from the world seed and the year rather than stored, so a save
// stays small and an Age Down replays the same boardroom news. Only what's personal is stored: who you've met,
// how close you are, goodwill with each company, tips you were given and offers you got.

import {
  COMPANIES,
  COMPANY_IDS,
  FAMILY_NAMES,
  FICTIONAL,
  MAKER,
  MODEL_WORDS,
  PRIVATE_VALUE,
  REGION_NAMES,
  companyByTicker,
  isPartnership,
  type CompanyDef,
  type Firm,
  type NameStyle,
  type Region,
} from './companies'
import { inboxOf, mail } from './inbox'
import { jetName, planProduct } from './newProducts'
import { isCustomYacht, syncYachts } from './yachtyard'
import { LUXURY, directProblemBase, fullName, orderDirect, registerKind, salesTerms, unregisterKind, type LuxuryDef, type SalesTerms } from './luxury'
import { netWorth } from './money'
import { addContact, contactOf, networkOf, standingOf } from './network'
import { MAX_SEATS, directorFee } from './team'
import { Rng, mixSeed } from './rng'
import { isCompany, marketCap, stockOf } from './stocks'
import type { GameState, Gender, LuxuryCategory, Outcome, Sector, Stock, Tone } from './types'
import { addLog, aOrAn, clamp, fmtMoney } from './util'

// ---------- Types ----------

export type ExecRole = 'chair' | 'ceo' | 'cfo' | 'coo' | 'product' | 'sales' | 'director' | 'director2'
export type Trait = 'car_nut' | 'golfer' | 'wine_lover' | 'art_lover' | 'sailor' | 'foodie' | 'giver' | 'by_the_book'
export type ExecMove = 'lunch' | 'dinner' | 'outing' | 'network' | 'outlook' | 'allocation' | 'pitch'

/** Someone you've met. Everything else about them comes from the world seed. */
export interface Known {
  closeness: number
  met: number
  seen: number
  /** Their card in your network, once you add them. */
  contactId?: string
  /** The year they were forced out early. */
  cut?: number
  /** A job they took at another company after leaving. */
  moved?: { companyId: string; role: ExecRole; from: number; until: number }
}

/** What an executive told you about next year, and where you stood when they said it. */
export interface Tip {
  companyId: string
  ticker: string
  personId: string
  /** The year the tip is about. */
  year: number
  held: number
  short: number
  price: number
}

export interface World {
  known: Record<string, Known>
  /** Built by buying from a company, lost by flipping its cars or attacking it. */
  goodwill: Record<string, number>
  tips: Tip[]
  /** Models a company agreed to sell you ahead of the queue. */
  access: string[]
  /** When each company last made you an offer. */
  lastOffer: Record<string, number>
  /** Hostile bids you launched, by company. */
  hostile: Record<string, number>
  /** What each company offered last, so they don't send the same thing every year. */
  lastKind?: Record<string, OfferKind>
}

export interface Exec {
  id: string
  companyId: string
  role: ExecRole
  name: string
  gender: Gender
  born: number
  /** Year they took this job. */
  since: number
  /** Year they leave it, if the world already knows. */
  until: number
  skill: number
  trait: Trait
  /** Started the company. */
  founder?: boolean
  /** One of the family that owns the company. */
  kin?: boolean
}

export type OfferKind = 'early_access' | 'allocation' | 'preview' | 'placement' | 'board' | 'buyback' | 'partnership'

export interface CoOffer {
  kind: OfferKind
  companyId: string
  personId: string
  item?: string
  itemId?: string
  amount?: number
  price?: number
  mult?: number
  businessId?: string
  answer?: 'yes' | 'no' | 'ignored'
}

/** Anyone at a company, whatever the catalog says about it. Fictional listed companies get one made from their stock. */
export interface CompanyInfo extends CompanyDef {
  id: string
}

// ---------- Small helpers ----------

export const yearOf = (s: GameState) => s.character.birthYear + s.character.age
const hash = (t: string) => [...t].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 7)
const roundTo = (n: number, to: number) => Math.round(n / to) * to
const roundWorth = (n: number) => {
  const step = Math.pow(10, Math.max(4, Math.floor(Math.log10(Math.max(1, n))) - 1))
  return Math.round(n / step) * step
}

export const worldOf = (s: GameState): World => (s.world ??= { known: {}, goodwill: {}, tips: [], access: [], lastOffer: {}, hostile: {} })

/** The company behind a listed stock, if it's one people work at. */
export function companyIdOf(st: Stock): string | undefined {
  if (!isCompany(st)) return undefined
  return companyByTicker(st.ticker) ?? (st.businessId ? undefined : `x:${st.ticker}`)
}

export function companyOf(s: GameState, id: string): CompanyInfo | undefined {
  const c = COMPANIES[id]
  if (c) return { ...c, id }
  if (!id.startsWith('x:')) return undefined
  const st = stockOf(s, id.slice(2))
  if (!st || st.businessId) return undefined
  const f = FICTIONAL[st.ticker]
  if (f) return { ...f, id }
  // Companies that listed during your life: founded from the ticker so their founders stay the same on every replay.
  return {
    id,
    name: st.name,
    short: st.name,
    region: 'us',
    hq: 'New York',
    founded: 1975 + (hash(st.ticker) % 30),
    sector: st.sector,
    makes: [],
    style: 'word',
    blurb: 'A young listed company, still run by its founder.',
    ticker: st.ticker,
    fictional: true,
  }
}

/** Every company you can look up: the catalog plus other listed companies. */
export function allCompanies(s: GameState): CompanyInfo[] {
  const extra = s.stocks.stocks.filter((st) => isCompany(st) && !st.businessId && !companyByTicker(st.ticker)).map((st) => companyOf(s, `x:${st.ticker}`)!)
  return [...COMPANY_IDS.map((id) => ({ ...COMPANIES[id], id })), ...extra]
}

export const stockFor = (s: GameState, c: CompanyInfo) => (c.ticker ? stockOf(s, c.ticker) : undefined)

/** Your company now, after a takeover. */
export const ownedBusiness = (s: GameState, c: CompanyInfo) => (c.ticker ? s.businesses.find((b) => b.listing?.ticker === c.ticker && stockOf(s, c.ticker!)?.businessId === b.id) : undefined)

/** Roughly what the company is worth. */
export function companyValue(s: GameState, c: CompanyInfo): number {
  const st = stockFor(s, c)
  if (st) return marketCap(st)
  return (PRIVATE_VALUE[c.id] ?? 1) * 1e9
}

// ---------- Leadership ----------

export const ROLE_TITLE: Record<ExecRole, string> = {
  chair: 'Chair',
  ceo: 'CEO',
  cfo: 'CFO',
  coo: 'COO',
  product: 'Head of design',
  sales: 'Head of sales',
  director: 'Director',
  director2: 'Director',
}
const PUBLIC_ROLES: ExecRole[] = ['chair', 'ceo', 'cfo', 'coo', 'product', 'sales', 'director', 'director2']
const PRIVATE_ROLES: ExecRole[] = ['chair', 'ceo', 'cfo', 'product', 'sales']
// Partnerships elect a management committee, so they have the full slate even though nobody can buy a share.
export const rolesOf = (c: CompanyInfo) => (c.ticker || isPartnership(c) ? PUBLIC_ROLES : PRIVATE_ROLES)

const FIRM_TITLES: Record<Firm, Partial<Record<ExecRole, string>>> = {
  accounting: { chair: 'Global chair', ceo: 'Global CEO', product: 'Head of audit', sales: 'Head of tax and advisory', director: 'Board partner', director2: 'Board partner' },
  law: {
    chair: 'Chair',
    ceo: 'Managing partner',
    coo: 'Chief operating officer',
    product: 'Head of litigation',
    sales: 'Head of corporate and M&A',
    director: 'Executive committee partner',
    director2: 'Executive committee partner',
  },
  pe: { product: 'Chief investment officer', sales: 'Head of investor relations' },
  hedge: { product: 'Chief investment officer', sales: 'Head of investor relations' },
  asset: { product: 'Chief investment officer', sales: 'Head of distribution' },
}

export function roleTitle(c: CompanyInfo, role: ExecRole): string {
  if (c.firm) {
    if (role === 'chair' && c.family) return c.firm === 'hedge' ? 'Founder' : 'Cofounder and chair'
    const t = FIRM_TITLES[c.firm][role]
    if (t) return t
  }
  if (role === 'chair') return c.ticker ? (c.family ? 'Chair (founding family)' : 'Chair') : c.family ? 'Owner and chair' : 'Chair'
  if (role === 'product') {
    if (c.sector === 'auto') return 'Chief designer'
    if (c.sector === 'luxury') return 'Creative director'
    if (c.sector === 'food') return 'Master blender'
    if (c.sector === 'tech') return 'CTO'
    if (c.sector === 'aerospace' || c.sector === 'leisure') return 'Chief engineer'
    return 'Head of product'
  }
  if (role === 'sales') return c.makes.length ? 'Head of client relations' : 'Head of sales'
  return ROLE_TITLE[role]
}

const TRAITS: Trait[] = ['car_nut', 'golfer', 'wine_lover', 'art_lover', 'sailor', 'foodie', 'giver', 'by_the_book']
export const TRAIT_LABEL: Record<Trait, string> = {
  car_nut: 'Lives for cars',
  golfer: 'Plays golf every weekend',
  wine_lover: 'Serious about wine',
  art_lover: 'Collects art',
  sailor: 'Races sailboats',
  foodie: 'Knows every chef in town',
  giver: 'Big on charity',
  by_the_book: 'Strictly by the book',
}

const SPAN: Record<ExecRole, { age: [number, number]; years: [number, number]; women: number }> = {
  chair: { age: [52, 66], years: [5, 14], women: 0.22 },
  ceo: { age: [44, 58], years: [4, 11], women: 0.22 },
  cfo: { age: [40, 54], years: [3, 9], women: 0.35 },
  coo: { age: [40, 55], years: [3, 9], women: 0.3 },
  product: { age: [36, 52], years: [3, 10], women: 0.35 },
  sales: { age: [36, 52], years: [3, 9], women: 0.4 },
  director: { age: [50, 64], years: [4, 10], women: 0.4 },
  director2: { age: [48, 62], years: [4, 10], women: 0.4 },
}
const CHAIN_START = 1985

interface Holder {
  idx: number
  name: string
  gender: Gender
  born: number
  start: number
  end: number
  skill: number
  trait: Trait
  /** Started the company. */
  founder?: boolean
  /** Belongs to the family that owns the company. */
  kin?: boolean
  /** The chair who also runs the company as CEO: the CEO seat points at them instead of a second person. */
  alias?: number
}

interface Chain {
  holders: Holder[]
  rng: Rng
  y: number
  /** How the seat passes on: inside one family, from the founder, or through ordinary board churn. */
  mode: 'family' | 'normal'
  surname?: string
  /** A separate stream for founders and family heirs, so ordinary hires draw the same as before. */
  top: Rng
}

const chains = new Map<string, Chain>()
const chainSeeds: number[] = []

/** Companies started after this are still run by their founders (or were, until they handed over). */
export const FOUNDER_ERA = 1970
export type LeadMode = 'family' | 'founder' | 'normal'
/** Who controls the top of a company: an owning family, its founder, or a hired board. */
export function leadMode(c: { founded: number; family?: boolean; firm?: Firm }): LeadMode {
  if (isPartnership(c)) return 'normal'
  if (c.founded >= FOUNDER_ERA) return 'founder'
  return c.family ? 'family' : 'normal'
}

const surnameMaps = new Map<number, Record<string, string>>()
/** Each founding family gets its own surname, different from every other dynasty in this world. */
function familyName(seed: number, c: CompanyInfo): string {
  let map = surnameMaps.get(seed)
  if (!map) {
    map = {}
    const all = [...COMPANY_IDS.map((id) => ({ id, c: COMPANIES[id] })), ...Object.keys(FICTIONAL).map((t) => ({ id: `x:${t}`, c: FICTIONAL[t] }))]
      .filter((x) => leadMode(x.c) !== 'normal')
      .map((x) => ({ ...x, order: mixSeed(seed, hash(x.id), 77) }))
      .sort((a, b) => a.order - b.order)
    const used = new Set<string>()
    for (const x of all) {
      const pool = FAMILY_NAMES[x.c.region] ?? FAMILY_NAMES.us
      let free = pool.filter((n) => !used.has(n))
      if (!free.length) free = FAMILY_NAMES.us.filter((n) => !used.has(n))
      const name = free.length ? free[x.order % free.length] : `${pool[x.order % pool.length]}-${FAMILY_NAMES.us[(x.order >>> 8) % FAMILY_NAMES.us.length]}`
      used.add(name)
      map[x.id] = name
    }
    surnameMaps.set(seed, map)
  }
  if (map[c.id]) return map[c.id]
  const pool = FAMILY_NAMES[c.region] ?? FAMILY_NAMES.us
  return pool[mixSeed(seed, hash(c.id)) % pool.length]
}

/** How long a family chair or founder keeps the job: into old age, usually until they die. */
const lastYear = (rng: Rng, born: number, start: number) => Math.max(start + 3, born + rng.int(76, 90))

function pushHolder(ch: Chain, h: Omit<Holder, 'idx'>) {
  ch.holders.push({ ...h, idx: ch.holders.length })
  ch.y = h.end
}

/** Everyone who will ever hold a role, in order: the same for every replay of a world. Built only as far as it's needed. */
function chainOf(seed: number, c: CompanyInfo, role: ExecRole, upTo: number): Holder[] {
  const key = `${seed}|${c.id}|${role}`
  let ch = chains.get(key)
  if (!ch && !chainSeeds.includes(seed)) {
    // Each new life is a new world: forget old worlds so a long session doesn't pile them up.
    chainSeeds.push(seed)
    if (chainSeeds.length > 4) {
      chains.clear()
      chainSeeds.splice(0, chainSeeds.length - 1)
    }
  }
  const span = SPAN[role]
  const pool = REGION_NAMES[c.region as Region] ?? REGION_NAMES.us
  const mode = leadMode(c)
  if (!ch) {
    const rng = new Rng(mixSeed(seed, hash(c.id), hash(role)))
    const start = CHAIN_START - rng.int(0, 8)
    // Founders and owning families sit at the top. Their own random stream keeps everyone else's draws as they were.
    const top = new Rng(mixSeed(seed, hash(c.id), hash(`${role}|top`)))
    ch = { holders: [], rng, y: start, mode: 'normal', top }
    chains.set(key, ch)
    const gender: Gender = top.chance(0.12) ? 'female' : 'male'
    const first = () => top.pick(gender === 'female' ? pool.female : pool.male)
    if (role === 'chair' && mode === 'founder') {
      const born = c.founded - top.int(22, 40)
      const end = c.family ? lastYear(top, born, c.founded) : Math.min(born + top.int(70, 85), c.founded + top.int(12, 35))
      const surname = familyName(seed, c)
      pushHolder(ch, { name: `${first()} ${surname}`, gender, born, start: c.founded, end, skill: top.int(70, 96), trait: top.pick(TRAITS), founder: true, kin: !!c.family })
      // A founder's family usually keeps hold of a company it still controls.
      if (c.family && top.chance(0.6)) {
        ch.mode = 'family'
        ch.surname = surname
      }
    } else if (role === 'chair' && mode === 'family') {
      const surname = familyName(seed, c)
      const born = start - top.int(48, 72)
      pushHolder(ch, { name: `${first()} ${surname}`, gender, born, start, end: lastYear(top, born, start + 1), skill: top.int(40, 90), trait: top.pick(TRAITS), kin: true })
      ch.mode = 'family'
      ch.surname = surname
    } else if (role === 'ceo' && mode === 'founder') {
      // Most founders run the company too, then hand the CEO job to someone else while they stay chair.
      const f = chainOf(seed, c, 'chair', c.founded)[0]
      if (top.chance(c.family ? 0.8 : 0.6)) {
        const end = Math.min(f.end, f.born + top.int(55, 72))
        pushHolder(ch, { ...f, start: c.founded, end: Math.max(c.founded + 3, end), alias: f.idx })
      } else ch.y = c.founded + top.int(0, 3)
    }
  }
  const top = ch.top
  while (ch.y <= upTo) {
    const y = ch.y
    if (role === 'chair' && ch.mode === 'family') {
      // A son or daughter takes over, in their thirties or forties.
      const gender: Gender = top.chance(0.3) ? 'female' : 'male'
      const born = y - top.int(30, 50)
      const parent = ch.holders[ch.holders.length - 1]?.name.split(' ')[0]
      pushHolder(ch, {
        name: `${top.pick((gender === 'female' ? pool.female : pool.male).filter((n) => n !== parent))} ${ch.surname}`,
        gender,
        born,
        start: y,
        end: lastYear(top, born, y),
        skill: top.int(30, 90),
        trait: top.pick(TRAITS),
        kin: true,
      })
      continue
    }
    if (role === 'ceo' && mode !== 'normal' && c.family && top.chance(0.3)) {
      // Now and then the family puts one of its own in charge of the business, too.
      const head = chainOf(seed, c, 'chair', y).find((h) => h.start <= y && y < h.end && h.kin)
      const surname = head?.name.split(' ').slice(1).join(' ')
      if (surname) {
        const gender: Gender = top.chance(0.3) ? 'female' : 'male'
        const born = y - top.int(36, 52)
        const firsts = (gender === 'female' ? pool.female : pool.male).filter((n) => n !== head!.name.split(' ')[0])
        pushHolder(ch, { name: `${top.pick(firsts)} ${surname}`, gender, born, start: y, end: y + top.int(6, 15), skill: top.int(35, 90), trait: top.pick(TRAITS), kin: true })
        continue
      }
    }
    const rng = ch.rng
    // Boards are international; everyone else is mostly local.
    const local = role.startsWith('director') && rng.chance(0.4) ? REGION_NAMES.us : pool
    const gender: Gender = rng.chance(span.women) ? 'female' : 'male'
    const name = `${rng.pick(gender === 'female' ? local.female : local.male)} ${rng.pick(local.last)}`
    const age = rng.int(span.age[0], span.age[1])
    const years = rng.int(span.years[0], span.years[1])
    pushHolder(ch, { name, gender, born: y - age, start: y, end: y + years, skill: rng.int(25, 92), trait: rng.pick(TRAITS) })
  }
  return ch.holders
}

const personId = (companyId: string, role: ExecRole, idx: number) => `${companyId}|${role}|${idx}`
function parseId(id: string): { companyId: string; role: ExecRole; idx: number } | null {
  const [companyId, role, idx] = id.split('|')
  if (!companyId || !role || idx === undefined) return null
  return { companyId, role: role as ExecRole, idx: Number(idx) }
}

/** The chain with early exits applied: whoever follows someone forced out starts sooner. */
function tenures(s: GameState, c: CompanyInfo, role: ExecRole, upTo = yearOf(s) + 30): Holder[] {
  const base = chainOf(s.worldSeed, c, role, upTo)
  const known = s.world?.known ?? {}
  if (!Object.keys(known).some((k) => (known[k].cut !== undefined || known[k].moved) && k.startsWith(`${c.id}|${role}|`))) return base
  const out: Holder[] = []
  let prevEnd = base[0].start
  for (const h of base) {
    const start = out.length ? prevEnd : h.start
    let end = start + (h.end - h.start)
    const k = known[h.alias !== undefined ? personId(c.id, 'chair', h.alias) : personId(c.id, role, h.idx)]
    const leave = k?.cut ?? k?.moved?.from
    if (leave !== undefined && leave >= start && leave < end) end = Math.max(start + 1, leave)
    out.push({ ...h, start, end })
    prevEnd = end
  }
  return out
}

const toExec = (c: CompanyInfo, role: ExecRole, h: Holder): Exec => ({
  id: h.alias !== undefined ? personId(c.id, 'chair', h.alias) : personId(c.id, role, h.idx),
  companyId: c.id,
  role,
  name: h.name,
  gender: h.gender,
  born: h.born,
  since: h.start,
  until: h.end,
  skill: h.skill,
  trait: h.trait,
  ...(h.founder ? { founder: true } : {}),
  ...(h.kin ? { kin: true } : {}),
})

/** Who holds a role in a given year, including friends of yours who moved in from elsewhere. */
export function holderAt(s: GameState, c: CompanyInfo, role: ExecRole, year = yearOf(s)): Exec | undefined {
  // You, if you climbed into this seat.
  const j = s.job
  if (j?.seat === role && j.employer?.companyId === c.id && year >= yearOf(s) - j.yearsAtLevel) {
    const me = s.character
    return {
      id: 'you',
      companyId: c.id,
      role,
      name: `${me.firstName} ${me.lastName}`,
      gender: me.gender,
      born: me.birthYear,
      since: yearOf(s) - j.yearsAtLevel,
      until: yearOf(s) + 1,
      skill: j.performance,
      trait: 'by_the_book',
    }
  }
  for (const [id, k] of s.world ? Object.entries(s.world.known) : []) {
    const m = k.moved
    if (m && m.companyId === c.id && m.role === role && m.from <= year && year < m.until) {
      const p = personOf(s, id)
      if (p) return { ...p, companyId: c.id, role, since: m.from, until: m.until }
    }
  }
  const h = tenures(s, c, role, Math.max(year, yearOf(s)) + 30).find((x) => x.start <= year && year < x.end)
  return h ? toExec(c, role, h) : undefined
}

/** Everyone at the top this year. A founder who is chair and CEO at once shows up once, as chair. */
export function leadership(s: GameState, c: CompanyInfo, year = yearOf(s)): Exec[] {
  const out: Exec[] = []
  for (const r of rolesOf(c)) {
    const e = holderAt(s, c, r, year)
    if (e && !out.some((x) => x.id === e.id)) out.push(e)
  }
  return out
}

/** Which generation of the owning family someone is: founders are the first. */
export function generationOf(c: CompanyInfo, e: Exec): number {
  if (!e.kin || e.founder) return 1
  const idx = Number(e.id.split('|')[2]) || 0
  // Old family firms were already a few generations in when the records start.
  const before = leadMode(c) === 'family' ? Math.max(1, Math.round((CHAIN_START - c.founded) / 28)) : 0
  return e.role === 'chair' ? idx + 1 + before : 2 + before
}

/** Whether a chair also runs the company day to day. */
export const alsoCeo = (s: GameState, c: CompanyInfo, e: Exec, year = yearOf(s)) => e.role === 'chair' && holderAt(s, c, 'ceo', year)?.id === e.id

/** A person's title at a company, with founders and family named as such. */
export function execTitle(s: GameState, c: CompanyInfo, e: Exec, year = yearOf(s)): string {
  const base = roleTitle(c, e.role)
  const both = alsoCeo(s, c, e, year)
  if (e.founder) {
    if (e.role === 'ceo') return 'Founder and CEO'
    if (e.role === 'chair') return c.firm === 'hedge' ? 'Founder' : both ? 'Founder, chair and CEO' : 'Founder and chair'
  }
  if (e.kin && e.role === 'chair') return both ? 'Chair and CEO (owning family)' : c.ticker ? 'Chair (founding family)' : 'Owner and chair'
  if (e.kin && e.role === 'ceo') return 'CEO (owning family)'
  return both ? `${base} and CEO` : base
}

/** A person by id, as they were in their first job here. */
export function personOf(s: GameState, id: string): Exec | undefined {
  const p = parseId(id)
  if (!p) return undefined
  const c = companyOf(s, p.companyId)
  if (!c) return undefined
  const h = tenures(s, c, p.role).find((x) => x.idx === p.idx)
  return h ? toExec(c, p.role, h) : undefined
}

export type Where = { kind: 'here'; companyId: string; role: ExecRole } | { kind: 'retired' } | { kind: 'left' } | { kind: 'not_yet' }

/** Where someone is now. */
export function whereIs(s: GameState, id: string, year = yearOf(s)): Where {
  const p = personOf(s, id)
  if (!p) return { kind: 'left' }
  const m = s.world?.known[id]?.moved
  if (m && m.from <= year && year < m.until) return { kind: 'here', companyId: m.companyId, role: m.role }
  if (year < p.since) return { kind: 'not_yet' }
  if (year < p.until) return { kind: 'here', companyId: p.companyId, role: p.role }
  const endAge = (m ? m.until : p.until) - p.born
  return endAge >= 63 ? { kind: 'retired' } : { kind: 'left' }
}

export const ageOf = (s: GameState, e: Exec) => yearOf(s) - e.born

export function titleOf(s: GameState, id: string): string {
  const p = personOf(s, id)
  if (!p) return 'executive'
  const w = whereIs(s, id)
  const firstCo = companyOf(s, p.companyId)
  if (w.kind === 'here') {
    const c = companyOf(s, w.companyId)
    const now = c && holderAt(s, c, w.role)
    return c ? `${now && now.id === id ? execTitle(s, c, now) : roleTitle(c, w.role)} of ${c.short}` : 'executive'
  }
  const last = s.world?.known[id]?.moved
  const lastCo = last ? companyOf(s, last.companyId) : firstCo
  const lastRole = last ? last.role : p.role
  return lastCo ? `${w.kind === 'retired' ? 'retired' : 'former'} ${roleTitle(lastCo, lastRole)} of ${lastCo.short}` : 'retired executive'
}

/** What a person is worth: big paychecks and stock at big companies, family fortunes at the top of family firms. */
export function execWorth(s: GameState, e: Exec): number {
  const c = companyOf(s, e.companyId)
  if (!c) return 1_000_000
  return worthAt(c, e, companyValue(s, c), yearOf(s))
}

function worthAt(c: CompanyInfo, e: Exec, value: number, year: number): number {
  const years = Math.max(1, year - e.since)
  const h = (hash(e.id) % 100) / 100
  let w: number
  // Partners own the firm together, so even the top people get rich from years of profit shares, not from a stake.
  if (isPartnership(c)) {
    const share = (value / (c.partners ?? 1000)) * 0.5
    return roundWorth(Math.max(1_500_000, e.role === 'chair' || e.role === 'ceo' ? share * (8 + years) * (1 + h) : share * (4 + years) * (0.5 + h)))
  }
  // Owning families and founders hold big stakes; everyone else is paid.
  if (e.kin && (e.role === 'chair' || e.founder)) w = value * (0.01 + h * 0.15)
  else if (e.founder) w = value * (0.003 + h * 0.04)
  else if (e.kin) w = value * (0.002 + h * 0.02)
  else if (e.role === 'ceo') w = Math.min(3e9, value * 0.0012 * (0.5 + h)) + years * 3e6
  else if (e.role === 'chair' || e.role.startsWith('director')) w = 8e6 + value * 0.00008 * (0.5 + h * 3)
  else if (e.role === 'cfo' || e.role === 'coo') w = Math.min(4e8, value * 0.00008 * (0.5 + h)) + years * 8e5
  else w = Math.min(1.2e8, value * 0.00003 * (0.5 + h)) + years * 4e5
  return roundWorth(Math.max(1_500_000, w))
}

// ---------- Billionaires ----------

/** The kind of company a business title points to. */
/** Finance titles that point to a kind of firm. */
const SEAT_FIRMS: Record<string, Firm[]> = {
  'hedge fund manager': ['hedge'],
  'private equity partner': ['pe'],
  'family office head': ['asset', 'hedge'],
}

const SEAT_SECTORS: Record<string, Sector[]> = {
  'restaurant group owner': ['food'],
  'software founder': ['tech'],
  'franchise owner': ['food', 'retail'],
  'logistics CEO': ['transport', 'industrial'],
  'retail chain owner': ['retail'],
  'tech CEO': ['tech'],
  'car dealership owner': ['auto'],
  'real estate developer': ['realty'],
  'biotech founder': ['health'],
  'hotel chain owner': ['leisure'],
}

/** Nobody gets to be a billionaire in business without a company to show for it: the chair or CEO of a real one big enough to make them that rich. */
export function billionaireSeat(s: GameState, rng: Rng, title: string, finance: boolean): { exec: Exec; worth: number } | undefined {
  const taken = new Set<string>()
  for (const c of s.network?.contacts ?? []) if (c.insider) taken.add(c.insider)
  for (const [id, k] of Object.entries(s.world?.known ?? {})) if (k.contactId) taken.add(id)
  const want = SEAT_SECTORS[title] ?? (finance ? ['finance'] : [])
  const firms = SEAT_FIRMS[title]
  const fits = (c: CompanyInfo) => (firms ? !!c.firm && firms.includes(c.firm) : want.includes(c.sector))
  const seats: { exec: Exec; worth: number; fit: boolean }[] = []
  for (const c of allCompanies(s)) {
    if (ownedBusiness(s, c)) continue
    for (const role of ['chair', 'ceo'] as ExecRole[]) {
      const e = holderAt(s, c, role)
      if (!e || taken.has(e.id) || whereIs(s, e.id).kind !== 'here') continue
      taken.add(e.id)
      const worth = execWorth(s, e)
      if (worth >= 1e9) seats.push({ exec: e, worth, fit: fits(c) })
    }
  }
  const fit = seats.filter((x) => x.fit)
  const pool = fit.length ? fit : seats
  return pool.length ? rng.pick(pool) : undefined
}

export interface Billionaire {
  exec: Exec
  company: CompanyInfo
  worth: number
}

/** The richest people in the world right now: founders, owning families and the best-paid bosses, richest first. */
export function worldBillionaires(s: GameState, min = 1e9): Billionaire[] {
  // The yearly ticks ask more than once; the answer only changes with the year and the market.
  const key = `${s.worldSeed}|${yearOf(s)}|${s.stocks.change}|${s.businesses.length}`
  if (richCache?.key !== key || richCache.state !== s.stocks) richCache = { key, state: s.stocks, list: findRich(s) }
  return richCache.list.filter((b) => b.worth >= min)
}
let richCache: { key: string; state: unknown; list: Billionaire[] } | undefined
/** Everyone worth $200M or more, richest first. */
function findRich(s: GameState): Billionaire[] {
  const out: Billionaire[] = []
  const seen = new Set<string>()
  const known = s.world?.known ?? {}
  const year = yearOf(s)
  const byTicker = new Map(s.stocks.stocks.map((st) => [st.ticker, st]))
  for (const c of allCompanies(s)) {
    const st = c.ticker ? byTicker.get(c.ticker) : undefined
    if (st?.businessId) continue
    const value = st ? marketCap(st) : (PRIVATE_VALUE[c.id] ?? 1) * 1e9
    // Hired bosses of mid-sized companies never get this rich, so only owners' companies and giants are worth a look.
    if (leadMode(c) === 'normal' && value < 40e9) continue
    for (const role of ['chair', 'ceo'] as ExecRole[]) {
      const e = holderAt(s, c, role)
      if (!e || seen.has(e.id)) continue
      const k = known[e.id]
      if ((k?.moved || k?.cut !== undefined) && whereIs(s, e.id).kind !== 'here') continue
      seen.add(e.id)
      // A friend who moved here is worth what their new job makes them.
      const worth = e.companyId === c.id ? worthAt(c, e, value, year) : execWorth(s, e)
      if (worth >= 2e8) out.push({ exec: e, company: c, worth })
    }
  }
  return out.sort((a, b) => b.worth - a.worth)
}

// ---------- Knowing people ----------

export const knownOf = (s: GameState, id: string): Known | undefined => s.world?.known[id]

export function closenessOf(s: GameState, id: string): number {
  const k = knownOf(s, id)
  if (!k) return 0
  const c = k.contactId ? contactOf(s, k.contactId) : undefined
  return c ? c.closeness : k.closeness
}

/** Raises (or lowers) how close you are, keeping their network card in step. */
export function bump(s: GameState, id: string, by: number) {
  const w = worldOf(s)
  const year = yearOf(s)
  const k = (w.known[id] ??= { closeness: 0, met: s.character.age, seen: s.character.age })
  const c = k.contactId ? contactOf(s, k.contactId) : undefined
  k.closeness = clamp((c?.closeness ?? k.closeness) + by)
  k.seen = s.character.age
  if (c) {
    c.closeness = k.closeness
    c.seen = s.character.age
  }
  void year
}

const firstName = (e: Exec) => e.name.split(' ')[0]

/** Things you have or do that line up with what they love. */
export function traitMatch(s: GameState, t: Trait): boolean {
  const items = s.lifestyle.items
  switch (t) {
    case 'car_nut':
      return items.filter((i) => i.category === 'car').length >= 3 || items.some((i) => LUXURY[i.kind]?.fast)
    case 'golfer':
      return !!s.network?.clubs.some((c) => c === 'country_club' || c === 'national_golf')
    case 'wine_lover':
      return items.some((i) => i.category === 'wine')
    case 'art_lover':
      return items.some((i) => i.category === 'art')
    case 'sailor':
      return items.some((i) => i.category === 'boat') || !!s.network?.clubs.includes('yacht_club')
    case 'foodie':
      return s.stats.happiness >= 60 || !!s.network?.clubs.includes('members_club')
    case 'giver':
      return !!s.foundation
    case 'by_the_book':
      return !s.flags.fraud && !s.flags.convicted
  }
}

// ---------- Relationship with a company ----------

export interface RelPart {
  label: string
  points: number
}

export const TIERS = [
  { min: 80, label: 'Inner circle' },
  { min: 60, label: 'VIP' },
  { min: 35, label: 'Valued client' },
  { min: 15, label: 'Customer' },
  { min: 0, label: 'Unknown' },
] as const
export const tierLabel = (n: number) => TIERS.find((t) => n >= t.min)!.label

export const TIER_PERKS: { min: number; label: string; perks: string[] }[] = [
  { min: 35, label: 'Valued client', perks: ['Invitations to client events', 'Meetings with their design and sales heads'] },
  {
    min: 60,
    label: 'VIP',
    perks: [
      'Buy at list price, with no dealer markup',
      'Invitation-only models open at half the usual net worth',
      'No ownership history needed',
      'Early access to new models',
      'Meetings with the CEO',
    ],
  },
  { min: 80, label: 'Inner circle', perks: ['Invitation-only models open at a fifth of the usual net worth', 'Factory orders arrive a year sooner', 'First call on everything new'] },
]

const itemsOf = (s: GameState, companyId: string) => s.lifestyle.items.filter((i) => LUXURY[i.kind] && MAKER[LUXURY[i.kind].make] === companyId)

export function relParts(s: GameState, companyId: string): RelPart[] {
  const c = companyOf(s, companyId)
  if (!c) return []
  if (ownedBusiness(s, c)) return [{ label: 'You control the company', points: 100 }]
  const parts: RelPart[] = []
  const gw = Math.round(s.world?.goodwill[companyId] ?? 0)
  if (gw) parts.push({ label: gw > 0 ? 'Goodwill from what you bought' : 'Bad blood', points: gw })
  const owned = itemsOf(s, companyId).length
  if (owned) parts.push({ label: `You own ${owned} of their ${owned === 1 ? 'products' : 'products'}`, points: Math.min(20, 4 + owned * 3) })
  const st = stockFor(s, c)
  if (st?.shares) {
    const stake = (s.stocks.holdings[st.ticker] ?? 0) / st.shares
    const pts = stake >= 0.05 ? 25 : stake >= 0.01 ? 18 : stake >= 0.001 ? 8 : stake > 0 ? 3 : 0
    if (pts) parts.push({ label: stake >= 0.001 ? `Shareholder (${(stake * 100).toFixed(stake >= 0.01 ? 1 : 2)}%)` : 'Shareholder', points: pts })
    if (s.stocks.shorts[st.ticker]) parts.push({ label: 'You are shorting their stock', points: -12 })
  }
  if (c.ticker && s.boardSeats.some((x) => x.ticker === c.ticker)) parts.push({ label: 'You sit on their board', points: 15 })
  const best = Math.max(0, ...leadership(s, c).map((e) => closenessOf(s, e.id)))
  if (best >= 10) parts.push({ label: 'Friends inside', points: Math.round(Math.min(30, best * 0.3)) })
  const fame = Math.round(Math.min(5, s.renown.fame / 20))
  if (fame && owned) parts.push({ label: 'A famous customer', points: fame })
  const hostile = s.world?.hostile[companyId]
  if (hostile !== undefined && s.character.age - hostile < 10) parts.push({ label: 'You tried a hostile takeover', points: -30 })
  return parts
}

export const relOf = (s: GameState, companyId: string) => clamp(relParts(s, companyId).reduce((sum, p) => sum + p.points, 0))
export const relOfMake = (s: GameState, make: string) => (MAKER[make] ? relOf(s, MAKER[make]) : 0)

/** How a company treats you when you buy. */
export function makerPerks(s: GameState, kind: string): { access: boolean; wealthCut: number; history: boolean; noMarkup: boolean; faster: boolean } {
  const d = LUXURY[kind]
  const rel = d ? relOfMake(s, d.make) : 0
  return {
    access: !!s.world?.access.includes(kind),
    wealthCut: rel >= 80 ? 0.2 : rel >= 60 ? 0.5 : 1,
    history: rel >= 60,
    noMarkup: rel >= 60,
    faster: rel >= 80,
  }
}

/** Buying new from a maker earns goodwill; flipping limited models loses it. */
export function noteCustomer(s: GameState, kind: string, price: number, how: 'dealer' | 'direct' | 'used') {
  const d = LUXURY[kind]
  const id = d && MAKER[d.make]
  if (!id) return
  const w = worldOf(s)
  const gain = how === 'used' ? 1 : clamp(Math.round(3 + 4 * Math.log10(Math.max(1, price / 20_000))) + (how === 'direct' ? 1 : 0), 1, 16)
  w.goodwill[id] = Math.min(60, (w.goodwill[id] ?? 0) + gain)
  w.access = w.access.filter((k) => k !== kind)
}

export function noteSale(s: GameState, kind: string, since: number) {
  const d = LUXURY[kind]
  const id = d && MAKER[d.make]
  if (!id || s.character.age - since > 2) return
  const t = salesTerms(kind)
  const limited = !!t.exclusive || (!!t.needsHistory && d.category === 'car')
  const w = worldOf(s)
  w.goodwill[id] = Math.max(-50, (w.goodwill[id] ?? 0) - (limited ? 18 : 2))
  if (limited) addLog(s, `${d.make} noticed you flipped your ${d.name} within ${s.character.age - since <= 1 ? 'a year' : 'two years'}. They don't forget that.`, 'bad')
}

export const noteHostile = (s: GameState, ticker: string) => {
  const id = companyByTicker(ticker) ?? `x:${ticker}`
  worldOf(s).hostile[id] = s.character.age
}

// ---------- New products ----------

const GEN_CATS: Exclude<LuxuryCategory, 'art'>[] = ['car', 'watch', 'jewelry', 'plane', 'boat', 'wine']
const CAT_WEIGHT: Record<string, number> = { car: 6, watch: 3, jewelry: 1.5, plane: 1.2, boat: 1.2, wine: 1 }
const RELEASE_LAG: Record<string, number> = { car: 1, watch: 1, jewelry: 1, wine: 1, plane: 2, boat: 2 }

let lines: { make: string; category: Exclude<LuxuryCategory, 'art'>; models: string[] }[] | null = null
/** Makers and what they make, from the fixed catalog only. */
function productLines() {
  if (lines) return lines
  const map = new Map<string, { make: string; category: Exclude<LuxuryCategory, 'art'>; models: string[] }>()
  for (const [kind, d] of Object.entries(LUXURY)) {
    if (kind.startsWith('gen_') || isCustomYacht(kind) || !MAKER[d.make] || !GEN_CATS.includes(d.category) || salesTerms(kind).classic) continue
    const key = `${d.make}|${d.category}`
    const entry = map.get(key) ?? { make: d.make, category: d.category, models: [] }
    entry.models.push(kind)
    map.set(key, entry)
  }
  lines = [...map.values()]
  const perCat: Record<string, number> = {}
  for (const l of lines) perCat[l.category] = (perCat[l.category] ?? 0) + 1
  lineWeights = lines.map((item) => ({ item, weight: CAT_WEIGHT[item.category] / Math.sqrt(1 + perCat[item.category] / 8) }))
  return lines
}
let lineWeights: { item: { make: string; category: Exclude<LuxuryCategory, 'art'>; models: string[] }; weight: number }[] = []

const nearCache = new Map<string, LuxuryDef[]>()
/** The fixed catalog's models in a category, for borrowing status and joy from the nearest price. */
function catalogIn(cat: string): LuxuryDef[] {
  let list = nearCache.get(cat)
  if (!list) {
    list = Object.entries(LUXURY)
      .filter(([k, d]) => d.category === cat && !isGenKind(k) && !isCustomYacht(k))
      .map(([, d]) => d)
    nearCache.set(cat, list)
  }
  return list
}

export type Verdict = 'hit' | 'solid' | 'flop'
export type Tier = 'halo' | 'core' | 'entry'

export interface Product {
  kind: string
  companyId: string
  make: string
  tier: Tier
  announced: number
  release: number
  /** Last year it's made. */
  end: number
  verdict: Verdict
  /** Limited run, for halo models. */
  units?: number
  def: LuxuryDef
  terms: Partial<SalesTerms>
}

const genKind = (seed: number, year: number, n: number) => `gen_${(seed >>> 0).toString(36)}_${year}_${n}`
export const isGenKind = (kind: string) => kind.startsWith('gen_')

const products = new Map<string, Product[]>()

/** What the makers unveil in a year. Same seed, same year, same cars. */
export function launchesIn(seed: number, year: number): Product[] {
  const key = `${seed}|${year}`
  const hit = products.get(key)
  if (hit) return hit
  const rng = new Rng(mixSeed(seed, year, 0x9e11))
  productLines()
  const count = rng.weighted([
    { item: 1, weight: 2 },
    { item: 2, weight: 4 },
    { item: 3, weight: 3 },
    { item: 4, weight: 1 },
  ])!
  const out: Product[] = []
  const used = new Set<string>()
  for (let n = 0; n < count; n++) {
    const line = rng.weighted(lineWeights)!
    if (used.has(line.make)) continue
    used.add(line.make)
    out.push(makeProduct(seed, year, n, line, rng))
  }
  products.set(key, out)
  return out
}

function makeProduct(seed: number, year: number, n: number, line: { make: string; category: Exclude<LuxuryCategory, 'art'>; models: string[] }, rng: Rng): Product {
  const companyId = MAKER[line.make]
  const c = COMPANIES[companyId]
  const models = line.models.map((k) => LUXURY[k]).sort((a, b) => a.price - b.price)
  const tier: Tier = rng.weighted([
    { item: 'halo' as Tier, weight: line.category === 'wine' ? 1 : 1.6 },
    { item: 'core' as Tier, weight: 6 },
    { item: 'entry' as Tier, weight: models.length > 1 ? 2.5 : 0.5 },
  ])!
  // Priced and sized the way this maker would, from its own models.
  const plan = planProduct(line.category, line.make, models, tier, rng)
  const { price, base } = plan
  const style: NameStyle =
    line.category === 'watch' ? 'watch' : line.category === 'jewelry' ? 'jewel' : line.category === 'plane' ? 'jet' : line.category === 'boat' ? 'yacht' : line.category === 'wine' ? 'bottle' : c.style
  const words = MODEL_WORDS[style]
  const word = rng.pick(words.words)
  const suffix = rng.pick(words.suffix)
  let name: string
  if (style === 'yacht') name = plan.meters ? `${plan.meters}m ${word}${suffix ? ` ${suffix}` : ''}` : `${word}${suffix && suffix !== 'Flybridge' ? ` ${suffix}` : ''}`
  else if (style === 'jet') name = jetName(plan.base, price / plan.base.price, rng)
  else if (style === 'watch' || style === 'jewel' || style === 'bottle') name = `${word} ${suffix}`
  else name = `${word}${suffix ? ` ${suffix}` : ''}`
  if (tier === 'halo' && line.category === 'car' && !/Limited|Edition|Speciale|Competizione/.test(name)) name += rng.pick([' Edizione', ' Limited', ' Launch Edition', ''])
  // Status, joy and looks come from the closest-priced thing anyone makes in the category.
  const near = catalogIn(line.category).reduce((best, d) => (Math.abs(Math.log(d.price / price)) < Math.abs(Math.log(best.price / price)) ? d : best))
  const verdictRoll = rng.next()
  const hitOdds = 0.3 + (rng.int(25, 92) - 50) / 250
  const verdict: Verdict = verdictRoll < hitOdds ? 'hit' : verdictRoll < hitOdds + 0.5 ? 'solid' : 'flop'
  // Big yachts are one-offs; jets come in small batches; cars and watches in numbered runs.
  const units =
    tier !== 'halo'
      ? undefined
      : line.category === 'boat' && price >= 20e6
        ? rng.pick([1, 1, 2, 3])
        : line.category === 'plane'
          ? rng.pick([25, 50, 75, 100, 150])
          : rng.pick([99, 150, 250, 300, 400, 499, 799, 999])
  const announced = year
  const release = year + RELEASE_LAG[line.category]
  const end = tier === 'halo' ? release + 1 : release + rng.int(5, 9)
  const drift = tier === 'halo' ? (verdict === 'hit' ? 0.08 : verdict === 'flop' ? -0.02 : 0.04) : verdict === 'flop' ? Math.min(base.drift, 0) - 0.06 : base.drift
  const def: LuxuryDef = {
    name,
    make: line.make,
    category: line.category,
    price,
    specs: `${plan.specs}${units === 1 ? ' · one-off' : units ? ` · ${units} made` : ''}`,
    blurb: blurbFor(line, tier, rng),
    drift,
    swing: base.swing,
    upkeep: base.upkeep,
    crew: Math.round((base.crew * price) / Math.max(1, base.price) / 1000) * 1000,
    status: Math.max(near.status, tier === 'halo' ? near.status + 1 : near.status),
    happiness: near.happiness,
    ...(near.looks ? { looks: near.looks } : {}),
    ...(line.category === 'car' && price >= 150_000 ? { fast: true } : {}),
  }
  const terms: Partial<SalesTerms> =
    tier === 'halo'
      ? { dealer: false, lead: RELEASE_LAG[line.category] + rng.int(0, 1), exclusive: Math.min(5e9, Math.max(3e6, roundTo(price * rng.float(12, 30), 1e6))), needsHistory: rng.chance(0.5) }
      : verdict === 'hit' && line.category !== 'wine'
        ? { markup: rng.pick([1.1, 1.15, 1.25]) }
        : {}
  return { kind: genKind(seed, year, n), companyId, make: line.make, tier, announced, release, end, verdict, units, def, terms }
}

function blurbFor(line: { make: string; category: string }, tier: Tier, rng: Rng): string {
  const what: Record<string, string[]> = {
    car: ['a new flagship', 'a sharper sports model', 'its answer to the competition', 'a grand tourer for long drives', 'a lighter, angrier take on the formula'],
    watch: ['a new complication', 'a reworked classic', 'a thinner movement', 'a sports watch for the boutique list'],
    jewelry: ['a new high jewelry set', 'a signature collection piece', 'a one-off for a big client'],
    plane: ['a longer-range jet', 'a quieter, roomier cabin', 'a new flagship'],
    boat: ['a new flagship hull', 'an explorer yacht', 'a faster sport cruiser'],
    wine: ['a rare release from old stocks', 'an anniversary bottling', 'a single-cask release'],
  }
  const lead = tier === 'halo' ? 'A limited run' : tier === 'entry' ? 'A more affordable way in' : 'The new model'
  return `${lead} from ${line.make}: ${rng.pick(what[line.category] ?? what.car)}.`
}

/** Unveiled, on sale, or out of production, from this year's point of view. */
export type Phase = 'coming' | 'on_sale' | 'ended'
export const phaseOf = (p: Product, year: number): Phase => (year < p.release ? 'coming' : year <= p.end ? 'on_sale' : 'ended')

const LOOKBACK = 14

/** Products launched recently, newest first. */
export function recentProducts(s: GameState, years = LOOKBACK): Product[] {
  const now = yearOf(s)
  const out: Product[] = []
  for (let y = now; y > now - years; y--) out.push(...launchesIn(s.worldSeed, y))
  return out
}

export function productOf(_s: GameState, kind: string): Product | undefined {
  if (!isGenKind(kind)) return undefined
  const [, seed36, y, n] = kind.split('_')
  const seed = parseInt(seed36, 36)
  return launchesIn(seed, Number(y)).find((p) => p.kind === kind) ?? launchesIn(seed, Number(y))[Number(n)]
}

function termsNow(p: Product, year: number): Partial<SalesTerms> {
  const phase = phaseOf(p, year)
  if (phase === 'coming') return { ...p.terms, dealer: false, direct: false, lead: Math.max(1, p.release - year) }
  if (phase === 'ended') return { classic: true }
  return p.terms
}

/** Puts this life's new models into the catalog and takes out anyone else's. */
export function syncProducts(s: GameState) {
  const year = yearOf(s)
  const want = new Map<string, Product>()
  for (const p of recentProducts(s)) want.set(p.kind, p)
  const refs = [
    ...s.lifestyle.items.map((i) => i.kind),
    ...(s.lifestyle.orders ?? []).map((o) => o.kind),
    ...(s.lifestyle.preowned ?? []).map((l) => l.kind),
    ...(s.world?.access ?? []),
    ...(s.lifestyle.chief?.deals ?? []).map((d) => d.item ?? ''),
  ]
  for (const k of refs) {
    if (!isGenKind(k) || want.has(k)) continue
    const p = productOf(s, k)
    if (p) want.set(k, p)
  }
  for (const k of Object.keys(LUXURY)) if (isGenKind(k) && !want.has(k)) unregisterKind(k)
  for (const p of want.values()) registerKind(p.kind, p.def, termsNow(p, year))
  syncYachts(s)
}

/** Why you can't order a model that hasn't come out yet, or null if you can. */
export function comingProblem(s: GameState, kind: string): string | null {
  const p = productOf(s, kind)
  if (!p || phaseOf(p, yearOf(s)) !== 'coming') return null
  return `Unveiled, on sale at age ${s.character.age + (p.release - yearOf(s))}`
}

// ---------- The market ----------

const pulseRng = (s: GameState, companyId: string, year: number, salt: number) => new Rng(mixSeed(s.worldSeed, year, hash(companyId), salt))

/** The surprise a company has coming in a given year: what an insider might hint at. */
export function outlookOf(s: GameState, companyId: string, year: number): number {
  const rng = pulseRng(s, companyId, year, 0x0071)
  const roll = rng.next()
  if (roll < 0.11) return -rng.float(0.08, 0.3)
  if (roll < 0.24) return rng.float(0.08, 0.3)
  return 0
}

/** How this year's people and products move a stock, with the headline if there is one. */
export function worldPulse(s: GameState, st: Stock): { move: number; news?: string } {
  const id = companyIdOf(st)
  const c = id ? companyOf(s, id) : undefined
  if (!c) return { move: 0 }
  const year = yearOf(s)
  let move = 0
  let news: string | undefined
  const ceo = holderAt(s, c, 'ceo', year)
  if (ceo) {
    move += (ceo.skill - 50) / 1200
    if (ceo.since === year) {
      const before = holderAt(s, c, 'ceo', year - 1)
      if (before && before.id !== ceo.id) {
        move += (ceo.skill - before.skill) / 500
        news = `${c.short} named ${ceo.name} CEO, replacing ${before.name}.`
      }
    }
  }
  const surprise = outlookOf(s, c.id, year)
  if (surprise) {
    move += surprise
    news = surprise > 0 ? `${c.short} raised its forecast after a blowout year.` : `${c.short} warned that profits would fall well short.`
  }
  const weight = 1 / Math.sqrt(Math.max(1, c.makes.length))
  for (const p of releasesIn(s.worldSeed, year)) {
    if (p.companyId !== c.id) continue
    const lift = p.verdict === 'hit' ? 0.08 : p.verdict === 'flop' ? -0.08 : 0.01
    move += lift * weight * (p.tier === 'halo' ? 1.3 : 1)
    if (p.verdict !== 'solid') news = `The ${fullName(p.def)} ${p.verdict === 'hit' ? 'is a hit; orders are sold out' : 'flopped with buyers and critics'}.`
  }
  return { move, news }
}

const releases = new Map<string, Product[]>()
/** Products that go on sale in a year. */
function releasesIn(seed: number, year: number): Product[] {
  const key = `${seed}|${year}`
  let list = releases.get(key)
  if (!list) {
    list = [1, 2, 3].flatMap((back) => launchesIn(seed, year - back)).filter((p) => p.release === year)
    releases.set(key, list)
  }
  return list
}

/** Headlines about a company over the last few years, newest first. */
export function companyNews(s: GameState, companyId: string, years = 6): { year: number; text: string; tone: Tone }[] {
  const c = companyOf(s, companyId)
  if (!c) return []
  const now = yearOf(s)
  const out: { year: number; text: string; tone: Tone }[] = []
  for (let y = now; y > now - years; y--) {
    for (const r of rolesOf(c)) {
      const h = holderAt(s, c, r, y)
      const before = holderAt(s, c, r, y - 1)
      if (h && before && h.id !== before.id && (r === 'ceo' || r === 'chair' || r === 'cfo' || r === 'product'))
        out.push({ year: y, text: `${h.name} became ${roleTitle(c, r)}${before ? `, taking over from ${before.name}` : ''}.`, tone: 'neutral' })
    }
    if (c.ticker) {
      const o = outlookOf(s, companyId, y)
      if (o && y < now + 1 && y > now - years && y <= now) out.push({ year: y, text: o > 0 ? 'Beat its forecast by a mile.' : 'Missed its forecast badly.', tone: o > 0 ? 'good' : 'bad' })
    }
    for (const p of launchesIn(s.worldSeed, y)) if (p.companyId === companyId) out.push({ year: y, text: `Unveiled the ${fullName(p.def)} (${fmtMoney(p.def.price)}).`, tone: 'neutral' })
    for (const p of recentProducts(s, years + 2))
      if (p.companyId === companyId && p.release === y && y <= now)
        out.push({
          year: y,
          text: `The ${fullName(p.def)} went on sale: ${p.verdict === 'hit' ? 'a hit' : p.verdict === 'flop' ? 'a flop' : 'solid reviews'}.`,
          tone: p.verdict === 'hit' ? 'good' : p.verdict === 'flop' ? 'bad' : 'neutral',
        })
  }
  return out
}

// ---------- Meeting people ----------

const ADULT = 18

export function meetProblem(s: GameState, companyId: string): string | null {
  if (s.character.age < ADULT) return 'You need to be 18'
  return companyOf(s, companyId) ? null : 'Not a company'
}

/** Who'd take a meeting with you, given where you stand. */
function meetTargets(s: GameState, c: CompanyInfo): ExecRole[] {
  const rel = relOf(s, c.id)
  const st = stockFor(s, c)
  const stake = st?.shares ? (s.stocks.holdings[st.ticker] ?? 0) / st.shares : 0
  if (rel >= 60 || stake >= 0.01 || s.boardSeats.some((x) => x.ticker === c.ticker)) return ['ceo', 'cfo', 'chair', 'coo']
  if (rel >= 35 || stake >= 0.001) return ['coo', 'product', 'sales', 'cfo']
  return ['sales']
}

export function meetOdds(s: GameState, companyId: string): number {
  const c = companyOf(s, companyId)
  if (!c) return 0
  const worth = netWorth(s)
  const rel = relOf(s, companyId)
  const insider = leadership(s, c).some((e) => closenessOf(s, e.id) >= 30)
  const size = Math.log10(Math.max(1e8, companyValue(s, c))) - 8
  return Math.round(Math.max(0.05, Math.min(0.95, 0.35 + rel / 140 + standingOf(s, worth) / 300 + Math.min(0.25, worth / 4e9) + s.renown.fame / 400 + (insider ? 0.2 : 0) - size * 0.06)) * 100) / 100
}

function meet(s: GameState, rng: Rng, companyId: string): Outcome | null {
  const c = companyOf(s, companyId)
  if (!c || meetProblem(s, companyId)) return null
  const roles = meetTargets(s, c)
  const people = roles.map((r) => holderAt(s, c, r)).filter((x): x is Exec => !!x)
  const fresh = people.filter((p) => !knownOf(s, p.id))
  const who = fresh[0] ?? people.sort((a, b) => closenessOf(s, a.id) - closenessOf(s, b.id))[0]
  if (!who) return null
  const title = roleTitle(c, who.role)
  if (!rng.chance(meetOdds(s, companyId))) return { text: `You asked for a meeting at ${c.short}. ${who.name}'s office said the calendar is full this year.`, tone: 'bad' }
  const known = !!knownOf(s, who.id)
  const gain = known ? rng.int(6, 12) : rng.int(18, 28) + (traitMatch(s, who.trait) ? 8 : 0)
  return {
    text: known ? `You caught up with ${who.name}, ${title} of ${c.short}, over coffee at their office.` : `You met ${who.name}, ${title} of ${c.short}. ${firstName(who)} ${TRAIT_LINE[who.trait]}`,
    tone: 'good',
    stats: { happiness: 2 },
    apply: (g) => {
      bump(g, who.id, gain)
      const w = worldOf(g)
      w.goodwill[c.id] = Math.min(60, (w.goodwill[c.id] ?? 0) + 2)
    },
  }
}

const TRAIT_LINE: Record<Trait, string> = {
  car_nut: 'spent half the meeting talking about cars.',
  golfer: 'asked if you play golf.',
  wine_lover: 'had strong opinions about the wine list.',
  art_lover: 'kept glancing at the art on the walls.',
  sailor: 'mentioned a regatta next month.',
  foodie: 'knew the chef by name.',
  giver: 'talked about the charity they chair.',
  by_the_book: 'had a lawyer sit in, just in case.',
}

export function agmProblem(s: GameState, companyId: string): string | null {
  const c = companyOf(s, companyId)
  const st = c && stockFor(s, c)
  if (!st) return 'Only for listed companies'
  if (!(s.stocks.holdings[st.ticker] > 0)) return 'Own at least one share to attend'
  return s.character.age < ADULT ? 'You need to be 18' : null
}

function attendAgm(s: GameState, rng: Rng, companyId: string): Outcome | null {
  const c = companyOf(s, companyId)
  if (!c || agmProblem(s, companyId)) return null
  const ceo = holderAt(s, c, 'ceo')
  const cfo = holderAt(s, c, 'cfo')
  const met = [ceo, cfo].filter((x): x is Exec => !!x)
  return {
    text: `You went to the ${c.short} annual meeting and asked a question from the floor. Afterwards you shook hands with ${met.map((e) => `${e.name} (${ROLE_TITLE[e.role]})`).join(' and ')}.`,
    tone: 'good',
    apply: (g) => {
      for (const e of met) bump(g, e.id, knownOf(g, e.id) ? rng.int(2, 5) : rng.int(10, 16))
    },
  }
}

const EVENT_NAME: Record<string, string> = {
  auto: 'a track day at the factory',
  luxury: 'a private salon at their workshop',
  aerospace: 'a demo flight',
  leisure: 'a shipyard tour',
  food: 'a private tasting at the distillery',
  industrial: 'a site visit',
}

export function eventProblem(s: GameState, companyId: string): string | null {
  if (s.character.age < ADULT) return 'You need to be 18'
  const c = companyOf(s, companyId)
  if (!c?.makes.length) return 'They make nothing you can buy'
  return relOf(s, companyId) >= 35 || itemsOf(s, companyId).length ? null : 'For customers only: buy something of theirs first'
}

export const eventCost = (s: GameState) => roundTo(Math.max(2_000, Math.min(40_000, netWorth(s) * 0.0004)), 500)

function clientEvent(s: GameState, rng: Rng, companyId: string): Outcome | null {
  const c = companyOf(s, companyId)
  if (!c || eventProblem(s, companyId)) return null
  const cost = eventCost(s)
  if (s.money < cost) return null
  const hosts = (['product', 'sales'] as ExecRole[]).map((r) => holderAt(s, c, r)).filter((x): x is Exec => !!x)
  return {
    text: `${c.short} invited you to ${EVENT_NAME[c.sector] ?? 'a client evening'}. ${hosts.map((e) => e.name).join(' and ')} showed you around. Travel and hotels came to ${fmtMoney(cost)}.`,
    tone: 'good',
    money: -cost,
    stats: { happiness: 4 },
    apply: (g) => {
      for (const e of hosts) bump(g, e.id, knownOf(g, e.id) ? rng.int(5, 10) : rng.int(15, 24) + (traitMatch(g, e.trait) ? 6 : 0))
      const w = worldOf(g)
      w.goodwill[c.id] = Math.min(60, (w.goodwill[c.id] ?? 0) + 4)
    },
  }
}

// ---------- Moves with someone you know ----------

export const MOVES: Record<ExecMove, { label: string; need: number; blurb: string }> = {
  lunch: { label: 'Lunch', need: 0, blurb: 'Keeps you in touch.' },
  dinner: { label: 'Take to dinner', need: 20, blurb: 'Somewhere good, on you.' },
  outing: { label: 'Do their thing together', need: 25, blurb: 'Works best if you share their passion.' },
  network: { label: 'Add to your network', need: 30, blurb: 'They join your contacts and count toward your standing.' },
  outlook: { label: 'Ask how next year looks', need: 55, blurb: 'CEOs, CFOs and COOs know. Trading on it is insider trading.' },
  allocation: { label: 'Ask for an allocation', need: 50, blurb: 'Gets you an invitation-only or upcoming model, skipping the queue.' },
  pitch: { label: 'Pitch a deal for your company', need: 45, blurb: 'A supply or fleet deal lifts your company next year.' },
}

const OUTING: Record<Trait, string> = {
  car_nut: 'went for a drive through the canyons',
  golfer: 'played eighteen holes',
  wine_lover: 'went to a wine auction together',
  art_lover: 'toured a gallery opening',
  sailor: 'went sailing',
  foodie: 'tried a new tasting menu',
  giver: 'volunteered at their charity',
  by_the_book: 'sat through a governance seminar together',
}

const controlled = (s: GameState) => s.businesses.filter((b) => b.ownership >= 0.5).sort((a, b) => b.value - a.value)[0]

/** Why a move isn't possible right now, or null. */
export function moveProblem(s: GameState, id: string, m: ExecMove, item?: string): string | null {
  const p = personOf(s, id)
  if (!p || !knownOf(s, id)) return 'You have not met them'
  const close = closenessOf(s, id)
  if (close < MOVES[m].need) return `Needs closeness ${MOVES[m].need}+`
  const w = whereIs(s, id)
  const c = w.kind === 'here' ? companyOf(s, w.companyId) : undefined
  if (m === 'network') return knownOf(s, id)!.contactId && contactOf(s, knownOf(s, id)!.contactId) ? 'Already in your network' : null
  if (m === 'outlook') {
    if (!c || !c.ticker || (w.kind === 'here' && !['ceo', 'cfo', 'coo'].includes(w.role))) return 'Only a CEO, CFO or COO of a listed company knows'
    if (s.world?.tips.some((t) => t.companyId === c.id && t.year === yearOf(s) + 1)) return 'They already told you'
  }
  if (m === 'allocation') {
    if (!c?.makes.length || (w.kind === 'here' && !['ceo', 'sales', 'chair'].includes(w.role))) return 'Ask a CEO, chair or head of client relations at a maker'
    if (!item) return 'Pick a model'
    const d = LUXURY[item]
    if (!d || MAKER[d.make] !== c.id) return 'Not one of theirs'
    if (s.world?.access.includes(item)) return 'Already promised to you'
    if (salesTerms(item).classic) return 'No longer made'
  }
  if (m === 'pitch') {
    if (!c) return 'They need to be working somewhere'
    if (!controlled(s)) return 'You need a company you control'
  }
  return null
}

/** Models you could ask a maker for: invitation-only ones you can't get yourself, and upcoming ones. */
export function allocationTargets(s: GameState, companyId: string): string[] {
  const c = companyOf(s, companyId)
  if (!c) return []
  return Object.keys(LUXURY).filter((k) => {
    const d = LUXURY[k]
    if (isCustomYacht(k) || MAKER[d.make] !== companyId || s.world?.access.includes(k)) return false
    const t = salesTerms(k)
    if (t.classic) return false
    return !!comingProblem(s, k) || (t.direct && !!directProblemBase(s, k))
  })
}

function execMove(s: GameState, rng: Rng, id: string, m: ExecMove, item?: string): Outcome | null {
  if (moveProblem(s, id, m, item)) return null
  const p = personOf(s, id)!
  const w = whereIs(s, id)
  const c = w.kind === 'here' ? companyOf(s, w.companyId) : companyOf(s, p.companyId)
  const name = p.name
  const first = firstName(p)
  const close = closenessOf(s, id)
  switch (m) {
    case 'lunch': {
      const cost = roundTo(Math.max(150, Math.min(2_500, netWorth(s) * 0.00003)), 50)
      if (s.money < cost) return null
      return { text: `You had lunch with ${name}. ${first} picked the place; you picked up the ${fmtMoney(cost)} check.`, tone: 'good', money: -cost, apply: (g) => bump(g, id, rng.int(5, 10)) }
    }
    case 'dinner': {
      const cost = roundTo(Math.max(800, Math.min(30_000, netWorth(s) * 0.0002)), 100)
      if (s.money < cost) return null
      const match = traitMatch(s, p.trait)
      return {
        text: `You took ${name} to dinner (${fmtMoney(cost)}). ${match ? `You talked ${p.trait === 'wine_lover' ? 'wine' : p.trait === 'car_nut' ? 'cars' : 'about what they love'} until closing.` : 'Pleasant, if a little stiff.'}`,
        tone: 'good',
        money: -cost,
        stats: { happiness: 2 },
        apply: (g) => bump(g, id, rng.int(8, 14) + (match ? 6 : 0)),
      }
    }
    case 'outing': {
      const match = traitMatch(s, p.trait)
      return {
        text: match
          ? `You and ${first} ${OUTING[p.trait]}. You have more in common than you thought.`
          : `You and ${first} ${OUTING[p.trait]}. You tried, and ${first} noticed you were out of your depth.`,
        tone: match ? 'good' : 'neutral',
        stats: { happiness: match ? 4 : 1 },
        apply: (g) => bump(g, id, match ? rng.int(12, 20) : rng.int(2, 6)),
      }
    }
    case 'network': {
      return {
        text: `You and ${name} swapped personal numbers. ${first} is in your network now.`,
        tone: 'good',
        apply: (g) => {
          const k = worldOf(g).known[id]
          const contact = {
            id: `c${g.nextId++}`,
            name,
            gender: p.gender,
            age: yearOf(g) - p.born,
            circle: 'business' as const,
            title: titleOf(g, id),
            worth: execWorth(g, p),
            closeness: closenessOf(g, id),
            met: c ? `meeting them at ${c.short}` : 'business',
            since: k.met,
            seen: g.character.age,
            owes: 0,
            insider: id,
          }
          addContact(g, contact)
          k.contactId = contact.id
        },
      }
    }
    case 'outlook': {
      const year = yearOf(s) + 1
      const st = c && stockFor(s, c)
      if (!c || !st) return null
      if (p.trait === 'by_the_book' && close < 85) return { text: `${first} smiled and said you'd hear it with everyone else, at the earnings call.`, tone: 'neutral' }
      const o = outlookOf(s, c.id, year)
      const hint =
        o > 0.15
          ? 'Off the record: next year is going to be huge. Bigger than anyone expects.'
          : o > 0
            ? 'Between us, we are going to beat the numbers next year.'
            : o < -0.15
              ? 'Honestly? Next year will be ugly. Brace yourself.'
              : o < 0
                ? 'Between us, next year will come in short of what the market thinks.'
                : 'Nothing dramatic. Next year looks like the market expects.'
      return {
        text: `You asked ${name} how ${c.short} looks for next year. "${hint}" Trading ${st.ticker} on that would be insider trading.`,
        tone: 'neutral',
        apply: (g) => {
          worldOf(g).tips.push({ companyId: c.id, ticker: st.ticker, personId: id, year, held: g.stocks.holdings[st.ticker] ?? 0, short: g.stocks.shorts[st.ticker]?.shares ?? 0, price: st.price })
        },
      }
    }
    case 'allocation': {
      const d = LUXURY[item!]
      const odds = Math.min(0.95, close / 110 + relOf(s, c!.id) / 250)
      if (!rng.chance(odds)) return { text: `${first} said the ${fullName(d)} list is closed, even for friends. Maybe next year.`, tone: 'bad', apply: (g) => bump(g, id, -2) }
      return {
        text: `${first} made a call. ${d.make} will sell you the ${fullName(d)}. Order it from the showroom whenever you're ready.`,
        tone: 'good',
        stats: { happiness: 4 },
        apply: (g) => {
          worldOf(g).access.push(item!)
          bump(g, id, -3)
        },
      }
    }
    case 'pitch': {
      const b = controlled(s)!
      const odds = Math.min(0.9, 0.25 + close / 160 + (c ? relOf(s, c.id) / 300 : 0))
      if (!rng.chance(odds)) return { text: `You pitched ${name} on a deal with ${b.name}. ${first} liked it but said the timing was wrong.`, tone: 'neutral', apply: (g) => bump(g, id, 1) }
      const mult = Math.round(rng.float(1.06, 1.15) * 100) / 100
      return {
        text: `${c?.short ?? first} signed a deal with ${b.name}. Expect about ${Math.round((mult - 1) * 100)}% more revenue next year.`,
        tone: 'good',
        stats: { happiness: 4 },
        apply: (g) => {
          networkOf(g).boost = { businessId: b.id, mult, age: g.character.age + 1 }
          bump(g, id, 2)
        },
      }
    }
  }
}

// ---------- Offers ----------

const OFFER_FROM = (s: GameState, id: string) => {
  const p = personOf(s, id)!
  return `${p.name}, ${titleOf(s, id)}`
}

function offerCandidates(s: GameState, rng: Rng): { offer: CoOffer; weight: number }[] {
  const year = yearOf(s)
  const worth = netWorth(s)
  const out: { offer: CoOffer; weight: number }[] = []
  const launches = launchesIn(s.worldSeed, year)
  for (const c of tiedCompanies(s)) {
    const rel = relOf(s, c.id)
    const staff = leadership(s, c)
    const best = staff.reduce<Exec | undefined>((a, e) => (closenessOf(s, e.id) > (a ? closenessOf(s, a.id) : -1) ? e : a), undefined)
    const close = best ? closenessOf(s, best.id) : 0
    if (rel < 35 && close < 40) continue
    if (s.world?.lastOffer[c.id] === s.character.age) continue
    const sales = holderAt(s, c, 'sales') ?? best
    const ceo = holderAt(s, c, 'ceo') ?? best
    const cfo = holderAt(s, c, 'cfo') ?? best
    if (!sales || !ceo || !cfo) continue
    const salesClose = closenessOf(s, sales.id)
    for (const p of launches)
      if (p.companyId === c.id && (rel >= 60 || salesClose >= 50 || closenessOf(s, ceo.id) >= 50) && !s.world?.access.includes(p.kind))
        out.push({ offer: { kind: 'early_access', companyId: c.id, personId: salesClose >= 50 ? sales.id : rel >= 60 ? sales.id : ceo.id, item: p.kind }, weight: 8 })
    if (rel >= 60) {
      const targets = allocationTargets(s, c.id).filter((k) => !comingProblem(s, k) && LUXURY[k].price < s.money * 2)
      if (targets.length) out.push({ offer: { kind: 'allocation', companyId: c.id, personId: sales.id, item: rng.pick(targets) }, weight: 2 })
    }
    if (c.makes.length && rel >= 35) out.push({ offer: { kind: 'preview', companyId: c.id, personId: sales.id }, weight: 1.5 })
    const st = stockFor(s, c)
    if (st && !st.businessId) {
      const stake = st.shares ? (s.stocks.holdings[st.ticker] ?? 0) / st.shares : 0
      if ((closenessOf(s, cfo.id) >= 45 || stake >= 0.005) && worth > 2e6) {
        const amount = roundTo(Math.min(marketCap(st) * 0.02, Math.max(250_000, worth * 0.03)), 50_000)
        out.push({ offer: { kind: 'placement', companyId: c.id, personId: cfo.id, amount, price: Math.round(st.price * 0.93 * 100) / 100 }, weight: 1.2 })
      }
      if ((stake >= 0.01 || (rel >= 80 && closenessOf(s, ceo.id) >= 55)) && s.character.age >= 25 && s.boardSeats.length < MAX_SEATS && !s.boardSeats.some((x) => x.ticker === st.ticker))
        out.push({ offer: { kind: 'board', companyId: c.id, personId: holderAt(s, c, 'chair')?.id ?? ceo.id, amount: directorFee(marketCap(st)) }, weight: 1.5 })
    }
    const heirloom = itemsOf(s, c.id).filter((i) => i.value >= 100_000 && s.character.age - i.since >= 5 && i.value > i.boughtFor)
    if (heirloom.length) {
      const it = rng.pick(heirloom)
      out.push({ offer: { kind: 'buyback', companyId: c.id, personId: ceo.id, itemId: it.id, amount: roundTo(it.value * rng.float(1.15, 1.35), 1_000) }, weight: 0.8 })
    }
    const b = controlled(s)
    if (b && close >= 45 && best && ['ceo', 'coo', 'sales'].includes(best.role))
      out.push({ offer: { kind: 'partnership', companyId: c.id, personId: best.id, businessId: b.id, mult: Math.round(rng.float(1.05, 1.12) * 100) / 100 }, weight: 1 })
  }
  return out
}

/** Companies you have any link to: goodwill, people, shares, a board seat or their products. */
function tiedCompanies(s: GameState): CompanyInfo[] {
  const ids = new Set<string>(Object.keys(s.world?.goodwill ?? {}))
  for (const [id, k] of Object.entries(s.world?.known ?? {})) {
    ids.add(id.split('|')[0])
    if (k.moved) ids.add(k.moved.companyId)
  }
  for (const t of [...Object.keys(s.stocks.holdings), ...s.boardSeats.map((b) => b.ticker)]) ids.add(companyByTicker(t) ?? `x:${t}`)
  for (const i of s.lifestyle.items) if (LUXURY[i.kind] && MAKER[LUXURY[i.kind].make]) ids.add(MAKER[LUXURY[i.kind].make])
  return [...ids].map((id) => companyOf(s, id)).filter((c): c is CompanyInfo => !!c)
}

function offerMail(s: GameState, o: CoOffer): { subject: string; body: string } {
  const c = companyOf(s, o.companyId)!
  const p = personOf(s, o.personId)!
  const sign = `\n${p.name}\n${titleOf(s, o.personId)}`
  const year = yearOf(s)
  switch (o.kind) {
    case 'early_access': {
      const pr = productOf(s, o.item!)!
      const d = pr.def
      return {
        subject: `Before anyone else: the ${fullName(d)}`,
        body: `We unveil the ${fullName(d)} to the press next month. ${pr.units ? `Only ${pr.units} will be built. ` : ''}It lists at ${fmtMoney(d.price)}, and deliveries start in about ${pr.release - year} year${pr.release - year > 1 ? 's' : ''}.\nI'd like you to have one of the first. Say yes and I'll put your name on build slot one with a ${fmtMoney(Math.round(d.price * 0.25))} deposit.${sign}`,
      }
    }
    case 'allocation': {
      const d = LUXURY[o.item!]
      return {
        subject: `An allocation for you`,
        body: `A ${fullName(d)} build slot opened up, and I thought of you first. It's ${fmtMoney(d.price)} at list. If you want it, it's yours; I can hold it until your next birthday.${sign}`,
      }
    }
    case 'preview':
      return {
        subject: `An invitation from ${c.short}`,
        body: `We're hosting a small group of our best clients for ${EVENT_NAME[c.sector] ?? 'an evening'} and a look at what's coming next. We'd love to have you there. We'll take care of the evening; you just need to get there.${sign}`,
      }
    case 'placement':
      return {
        subject: `${c.short}: a private placement`,
        body: `We're raising capital from a handful of long-term investors before we announce it. You can take ${fmtMoney(o.amount!)} of ${c.ticker} at ${fmtMoney(o.price!)} a share, about 7% under the market.${sign}`,
      }
    case 'board':
      return {
        subject: `A seat on our board`,
        body: `The board of ${c.name} would like you to stand for election as a director. The seat pays ${fmtMoney(o.amount!)} a year and takes four meetings. We think you'd be good for the company.${sign}`,
      }
    case 'buyback': {
      const it = s.lifestyle.items.find((i) => i.id === o.itemId)
      return {
        subject: `Your ${it?.name ?? 'piece'}`,
        body: `We're building out our heritage collection, and your ${it?.name ?? 'piece'} is one of the finest still around. We'd pay ${fmtMoney(o.amount!)} for it, well above what the market would.${sign}`,
      }
    }
    case 'partnership': {
      const b = s.businesses.find((x) => x.id === o.businessId)
      return {
        subject: `${c.short} x ${b?.name ?? 'your company'}`,
        body: `I've been thinking about what we said. ${c.short} could put real volume through ${b?.name ?? 'your company'}: a supply deal that should lift your revenue around ${Math.round((o.mult! - 1) * 100)}% next year. Shall I get the lawyers started?${sign}`,
      }
    }
  }
}

function sendOffers(s: GameState, rng: Rng) {
  if (s.character.age < ADULT) return
  const w = worldOf(s)
  // Unanswered offers lapse at the next birthday.
  for (const m of inboxOf(s)) if (m.offer && !m.offer.answer && m.age < s.character.age) m.offer.answer = 'ignored'
  const pool = offerCandidates(s, rng)
  const max = pool.some((x) => relOf(s, x.offer.companyId) >= 80) ? 3 : 2
  const picked = new Set<string>()
  for (let i = 0; i < max && pool.length; i++) {
    const pick = rng.weighted(pool.filter((x) => !picked.has(x.offer.companyId)).map((x) => ({ item: x, weight: x.weight * (w.lastKind?.[x.offer.companyId] === x.offer.kind ? 0.15 : 1) })))
    if (!pick) break
    picked.add(pick.offer.companyId)
    if (i > 0 && !rng.chance(0.6)) break
    const { subject, body } = offerMail(s, pick.offer)
    mail(s, OFFER_FROM(s, pick.offer.personId), subject, body, 'good')
    const box = inboxOf(s)
    box[box.length - 1].offer = pick.offer
    w.lastOffer[pick.offer.companyId] = s.character.age
    ;(w.lastKind ??= {})[pick.offer.companyId] = pick.offer.kind
    // Reaching out counts as an introduction.
    if (!w.known[pick.offer.personId]) w.known[pick.offer.personId] = { closeness: 12, met: s.character.age, seen: s.character.age }
  }
}

export function offerProblem(s: GameState, o: CoOffer): string | null {
  if (o.answer) return 'Answered'
  switch (o.kind) {
    case 'early_access':
      return s.money < Math.round(LUXURY[o.item!]?.price * 0.25) ? 'Not enough cash for the deposit' : null
    case 'allocation': {
      const d = LUXURY[o.item!]
      const lead = salesTerms(o.item!).lead
      return s.money < (lead ? Math.round(d.price * 0.25) : d.price) ? 'Not enough cash' : null
    }
    case 'placement':
      return s.money < o.amount! ? 'Not enough cash' : stockOf(s, companyOf(s, o.companyId)?.ticker ?? '') ? null : 'The company is no longer listed'
    case 'board':
      return s.boardSeats.length >= MAX_SEATS ? `You already sit on ${MAX_SEATS} boards` : null
    case 'buyback':
      return s.lifestyle.items.some((i) => i.id === o.itemId) ? null : 'You no longer own it'
    default:
      return null
  }
}

export function offerYesLabel(s: GameState, o: CoOffer): string {
  switch (o.kind) {
    case 'early_access':
      return `Reserve it (${fmtMoney(Math.round(LUXURY[o.item!].price * 0.25))} deposit)`
    case 'allocation':
      return `Take it (${fmtMoney(LUXURY[o.item!].price)})`
    case 'preview':
      return `Go (about ${fmtMoney(Math.round(eventCost(s) / 2))} to get there)`
    case 'placement':
      return `Invest ${fmtMoney(o.amount!)}`
    case 'board':
      return 'Join the board'
    case 'buyback':
      return `Sell for ${fmtMoney(o.amount!)}`
    case 'partnership':
      return 'Sign the deal'
  }
}

function replyOffer(s: GameState, rng: Rng, mailId: string, yes: boolean): Outcome | null {
  const m = inboxOf(s).find((x) => x.id === mailId)
  const o = m?.offer
  if (!m || !o || o.answer) return null
  const c = companyOf(s, o.companyId)
  const p = personOf(s, o.personId)
  if (!c || !p) return null
  const answer = (g: GameState, a: 'yes' | 'no') => {
    const mm = inboxOf(g).find((x) => x.id === mailId)
    if (mm?.offer) mm.offer.answer = a
  }
  if (!yes)
    return {
      text: `You thanked ${p.name} and passed on the ${c.short} offer.`,
      tone: 'neutral',
      apply: (g) => {
        answer(g, 'no')
        if (o.kind === 'early_access' || o.kind === 'allocation') bump(g, o.personId, -2)
      },
    }
  if (offerProblem(s, o)) return null
  switch (o.kind) {
    case 'early_access':
    case 'allocation': {
      const kind = o.item!
      const before = s.world?.access ?? []
      const test = { ...s, world: { ...worldOf(s), access: [...before, kind] } } as GameState
      const order = orderDirect(test, kind)
      if (!order) return null
      return {
        ...order,
        text: `You told ${p.name} yes. ${order.text}`,
        apply: (g) => {
          answer(g, 'yes')
          worldOf(g).access.push(kind)
          order.apply?.(g)
          noteCustomer(g, kind, LUXURY[kind].price, 'direct')
          bump(g, o.personId, 6)
        },
      }
    }
    case 'preview': {
      const cost = Math.round(eventCost(s) / 2)
      const extra = leadership(s, c).find((e) => !knownOf(s, e.id) && (e.role === 'ceo' || e.role === 'product' || e.role === 'chair'))
      return {
        text: `You went to the ${c.short} preview and saw what's coming next before the press did.${extra ? ` You were seated next to ${extra.name}, ${roleTitle(c, extra.role)}.` : ''} Getting there cost ${fmtMoney(cost)}.`,
        tone: 'good',
        money: -cost,
        stats: { happiness: 5 },
        apply: (g) => {
          answer(g, 'yes')
          bump(g, o.personId, 6)
          if (extra) bump(g, extra.id, rng.int(15, 22))
          const w = worldOf(g)
          w.goodwill[c.id] = Math.min(60, (w.goodwill[c.id] ?? 0) + 5)
        },
      }
    }
    case 'placement': {
      const st = stockOf(s, c.ticker!)!
      const shares = Math.floor(o.amount! / o.price!)
      const cost = Math.round(shares * o.price! * 100) / 100
      return {
        text: `You bought ${shares.toLocaleString('en-US')} new shares of ${st.ticker} at ${fmtMoney(o.price!)} in a private placement, ${fmtMoney(cost)} in all.`,
        tone: 'good',
        money: -cost,
        apply: (g) => {
          answer(g, 'yes')
          g.stocks.holdings[st.ticker] = (g.stocks.holdings[st.ticker] ?? 0) + shares
          g.stocks.costBasis[st.ticker] = (g.stocks.costBasis[st.ticker] ?? 0) + cost
          const x = stockOf(g, st.ticker)!
          x.shares += shares
          bump(g, o.personId, 5)
        },
      }
    }
    case 'board':
      return {
        text: `You joined the board of ${c.name}. The seat pays ${fmtMoney(o.amount!)} a year.`,
        tone: 'good',
        stats: { happiness: 6 },
        apply: (g) => {
          answer(g, 'yes')
          g.boardSeats.push({ ticker: c.ticker!, company: c.name, fee: o.amount!, since: g.character.age })
          bump(g, o.personId, 8)
        },
      }
    case 'buyback': {
      const it = s.lifestyle.items.find((i) => i.id === o.itemId)!
      return {
        text: `You sold your ${it.name} back to ${c.short} for ${fmtMoney(o.amount!)}. It goes on display in their museum.`,
        tone: 'good',
        money: o.amount!,
        capitalGain: o.amount! - it.boughtFor,
        apply: (g) => {
          answer(g, 'yes')
          g.lifestyle.items = g.lifestyle.items.filter((x) => x.id !== it.id)
          g.loans = g.loans.filter((x) => x.itemId !== it.id)
          const w = worldOf(g)
          w.goodwill[c.id] = Math.min(60, (w.goodwill[c.id] ?? 0) + 10)
          bump(g, o.personId, 6)
        },
      }
    }
    case 'partnership': {
      const b = s.businesses.find((x) => x.id === o.businessId)
      if (!b) return null
      return {
        text: `${b.name} signed a supply deal with ${c.short}. Revenue should be up about ${Math.round((o.mult! - 1) * 100)}% next year.`,
        tone: 'good',
        apply: (g) => {
          answer(g, 'yes')
          networkOf(g).boost = { businessId: b.id, mult: o.mult!, age: g.character.age + 1 }
          bump(g, o.personId, 5)
        },
      }
    }
  }
}

// ---------- Yearly ----------

/** Insider trades get caught; people you know change jobs; boards you sit on keep you in the room; offers arrive. */
export function worldTick(s: GameState, rng: Rng) {
  const w = s.world
  const year = yearOf(s)
  if (w) {
    catchInsiders(s, rng, year)
    w.tips = w.tips.filter((t) => t.year > year)
    for (const [id, gw] of Object.entries(w.goodwill)) {
      const next = gw > 0 ? gw * 0.93 : Math.min(0, gw + 3)
      if (Math.abs(next) < 0.5) delete w.goodwill[id]
      else w.goodwill[id] = Math.round(next * 10) / 10
    }
    for (const [id, k] of Object.entries(w.known)) {
      if (k.contactId && !contactOf(s, k.contactId)) delete k.contactId
      if (!k.contactId) k.closeness = clamp(k.closeness - (s.character.age - k.seen > 1 ? 4 : 1))
      careerNews(s, rng, id, k, year)
      const c = k.contactId ? contactOf(s, k.contactId) : undefined
      if (c) {
        c.title = titleOf(s, id)
        const p = personOf(s, id)
        if (p) c.age = year - p.born
      }
    }
    for (const seat of s.boardSeats) {
      const id = companyByTicker(seat.ticker) ?? `x:${seat.ticker}`
      const c = companyOf(s, id)
      if (!c) continue
      for (const e of leadership(s, c)) if (e.role === 'chair' || e.role === 'ceo' || e.role.startsWith('director')) bump(s, e.id, knownOf(s, e.id) ? 3 : 25)
    }
  }
  sendOffers(s, rng)
  syncProducts(s)
}

/** A friend's job changes are news to you, and when they leave early they may land somewhere else. */
function careerNews(s: GameState, rng: Rng, id: string, k: Known, year: number) {
  const p = personOf(s, id)
  if (!p) return
  const close = k.contactId ? (contactOf(s, k.contactId)?.closeness ?? k.closeness) : k.closeness
  const was = whereIs(s, id, year - 1)
  const now = whereIs(s, id, year)
  if (was.kind !== 'here' || (now.kind === 'here' && now.companyId === was.companyId && now.role === was.role)) return
  const from = companyOf(s, was.companyId)
  if (!from) return
  if (now.kind === 'retired') {
    if (close >= 25) addLog(s, `${p.name} retired as ${roleTitle(from, was.role)} of ${from.short}.`, 'neutral')
    return
  }
  // Leaving before retirement age: a friend may land a bigger job elsewhere.
  if (close >= 30 && !k.moved && rng.chance(0.55)) {
    const options = allCompanies(s).filter((c) => c.id !== from.id && (c.sector === from.sector || rng.chance(0.2)))
    const to = options.length ? rng.pick(options) : undefined
    if (to) {
      const role: ExecRole = was.role === 'cfo' || was.role === 'coo' ? (rng.chance(0.35) ? 'ceo' : was.role) : was.role.startsWith('director') ? 'chair' : was.role
      k.moved = { companyId: to.id, role, from: year, until: year + rng.int(3, 8) }
      addLog(s, `${p.name}, your friend from ${from.short}, is the new ${roleTitle(to, role)} of ${to.short}.`, 'good')
      return
    }
  }
  if (close >= 25) addLog(s, `${p.name} left ${from.short}${k.cut === year ? ' under a cloud' : ''}.`, 'neutral')
}

function catchInsiders(s: GameState, rng: Rng, year: number) {
  const w = worldOf(s)
  for (const t of w.tips.filter((x) => x.year === year)) {
    const st = stockOf(s, t.ticker)
    if (!st) continue
    const dHeld = (s.stocks.holdings[t.ticker] ?? 0) - t.held
    const dShort = (s.stocks.shorts[t.ticker]?.shares ?? 0) - t.short
    const gain = Math.round((dHeld - dShort) * (st.price - t.price))
    if (gain < 25_000 || !rng.chance(0.3)) continue
    const p = personOf(s, t.personId)
    const fine = gain * 3
    s.money -= fine
    s.renown.image = clamp(s.renown.image - 15)
    s.flags.insider_trading = true
    w.goodwill[t.companyId] = Math.max(-50, (w.goodwill[t.companyId] ?? 0) - 40)
    const k = w.known[t.personId]
    if (k) {
      k.cut = year
      k.closeness = 0
      const c = k.contactId ? contactOf(s, k.contactId) : undefined
      if (c) c.closeness = Math.max(0, c.closeness - 60)
    }
    addLog(s, `The SEC spotted your well-timed ${t.ticker} trades. You settled insider trading charges for ${fmtMoney(fine)}, three times what you made. ${p?.name ?? 'Your source'} was fired.`, 'bad')
  }
}

/** The heir knows the family's friends, from a distance. */
export function inheritWorld(old: GameState): World | undefined {
  const w = old.world
  if (!w) return undefined
  const known: Record<string, Known> = {}
  for (const [id, k] of Object.entries(w.known)) if (k.closeness >= 40 || k.contactId) known[id] = { ...k, closeness: Math.round(k.closeness / 2), contactId: undefined }
  return { known, goodwill: Object.fromEntries(Object.entries(w.goodwill).map(([id, g]) => [id, Math.round(g / 2)])), tips: [], access: [], lastOffer: {}, hostile: { ...w.hostile } }
}

// ---------- Setup ----------

/** Adds the real companies to an older market and syncs the new models. Safe to call any time. */
export function ensureWorld(s: GameState) {
  const m = s.stocks
  for (const c of [...Object.values(COMPANIES), ...Object.values(FICTIONAL)]) {
    if (!c.ticker || m.stocks.some((x) => x.ticker === c.ticker) || s.flags[`dead_${c.ticker}`]) continue
    m.stocks.push(listingFor(c))
  }
  syncProducts(s)
}

export const listingFor = (c: CompanyDef): Stock => ({
  ticker: c.ticker!,
  name: c.name,
  sector: c.sector,
  price: c.price!,
  history: [c.price!],
  dividend: c.dividend ?? 0,
  beta: c.beta ?? 1,
  shares: Math.round((c.shares ?? 100) * 1_000_000),
})

// ---------- Actions ----------

export type WorldAction =
  | { type: 'co_meet'; companyId: string }
  | { type: 'co_agm'; companyId: string }
  | { type: 'co_event'; companyId: string }
  | { type: 'exec_act'; personId: string; move: ExecMove; item?: string }
  | { type: 'co_offer'; mailId: string; yes: boolean }
export const WORLD_TYPES = ['co_meet', 'co_agm', 'co_event', 'exec_act', 'co_offer']

export function worldAction(s: GameState, rng: Rng, a: WorldAction): Outcome | null {
  switch (a.type) {
    case 'co_meet':
      return meet(s, rng, a.companyId)
    case 'co_agm':
      return attendAgm(s, rng, a.companyId)
    case 'co_event':
      return clientEvent(s, rng, a.companyId)
    case 'exec_act':
      return execMove(s, rng, a.personId, a.move, a.item)
    case 'co_offer':
      return replyOffer(s, rng, a.mailId, a.yes)
  }
}

export const worldKey = (a: WorldAction): string | null =>
  a.type === 'co_offer' ? null : a.type === 'exec_act' ? (a.move === 'network' ? null : `exec_${a.move}:${a.personId}`) : `${a.type}:${a.companyId}`

/** For the people screen: how someone you know is doing. */
export function knownPeople(s: GameState): Exec[] {
  return Object.keys(s.world?.known ?? {})
    .map((id) => personOf(s, id))
    .filter((x): x is Exec => !!x)
    .sort((a, b) => closenessOf(s, b.id) - closenessOf(s, a.id))
}

export const execLine = (s: GameState, e: Exec) => `${e.name}, ${aOrAn(titleOf(s, e.id))}`

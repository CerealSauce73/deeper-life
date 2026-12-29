import { BUSINESSES, SECTOR_BUSINESS, execSalary, privateValue, steadyYear } from './business'
import { businessNameIdea } from './bizNames'
import { CAREERS_BY_ID } from './careers'
import { COMPANIES } from './companies'
import { mail } from './inbox'
import { randomLastName } from './names'
import { cityOf, wageFactor } from './places'
import { Rng, mixSeed } from './rng'
import { isCompany, marketCap, stockOf } from './stocks'
import { openPeriod } from './accounting'
import type { GameEvent } from './events'
import type { Business, BusinessType, GameState, Job, Sector } from './types'
import { addLog, aOrAn, clamp, fmtMoney, newId } from './util'
import { companyIdOf, holderAt, yearOf, type ExecRole as WorldRole } from './world'

// Real employers and real ladders. Most office careers are now at a company: a big listed one
// from the market, a made-up private one, or a professional firm (the Big Four, big law). Each
// has its own ladder, from analyst or associate up through the C-suite or the partnership, and
// the top seats open only when the person in them leaves.

export type TrackId = 'finance' | 'tech' | 'marketing' | 'ops' | 'legal' | 'audit' | 'law'
export type Size = 'small' | 'mid' | 'large'
export type Seat = 'cfo' | 'coo' | 'cto' | 'cmo' | 'gc' | 'ceo'

export interface Employer {
  kind: 'public' | 'private' | 'firm'
  name: string
  size: Size
  /** Listed companies. */
  ticker?: string
  /** Real companies and firms from the catalog. */
  companyId?: string
  /** Private companies: what kind of business it is, and what it's worth. */
  bizType?: BusinessType
  value?: number
  /** Firms: accounting or law. */
  firm?: 'accounting' | 'law'
}

interface Rung {
  title: string
  /** Title at a small company or firm, when it differs. */
  small?: string
  /** Title at a mid-size company or firm, when it differs. */
  mid?: string
  /** Pay as a multiple of the entry salary (seats and partners are paid differently). */
  mult: number
  /** Years in the rung below before you can move up. */
  years: number
  sizes?: Size[]
  seat?: Seat
  /** Firms: equity partners own the firm; salaried ones are partners in name. */
  partner?: 'equity' | 'salaried'
  /** Firm leadership: office or group heads, and the elected top job. */
  lead?: boolean
  elected?: boolean
}

const ML: Size[] = ['mid', 'large']
const L: Size[] = ['large']

export const TRACKS: Record<TrackId, { label: string; rungs: Rung[] }> = {
  finance: {
    label: 'Finance',
    rungs: [
      { title: 'Financial Analyst', mult: 1, years: 0 },
      { title: 'Senior Financial Analyst', mult: 1.25, years: 2, sizes: ML },
      { title: 'Finance Manager', mult: 1.6, years: 2 },
      { title: 'Director of Finance', small: 'Controller', mult: 2.2, years: 3 },
      { title: 'Vice President of Finance', mult: 3.1, years: 3, sizes: ML },
      { title: 'Senior Vice President and Controller', mult: 4.3, years: 3, sizes: L },
      { title: 'Chief Financial Officer', mult: 0, years: 2, seat: 'cfo' },
      { title: 'Chief Executive Officer', mult: 0, years: 2, seat: 'ceo' },
    ],
  },
  tech: {
    label: 'Engineering',
    rungs: [
      { title: 'Software Engineer', mult: 1, years: 0 },
      { title: 'Senior Software Engineer', mult: 1.35, years: 2 },
      { title: 'Engineering Manager', mult: 1.7, years: 2 },
      { title: 'Director of Engineering', mult: 2.3, years: 3, sizes: ML },
      { title: 'Vice President of Engineering', mult: 3.1, years: 3 },
      { title: 'Senior Vice President of Engineering', mult: 4.3, years: 3, sizes: L },
      { title: 'Chief Technology Officer', mult: 0, years: 2, seat: 'cto' },
      { title: 'Chief Executive Officer', mult: 0, years: 2, seat: 'ceo' },
    ],
  },
  marketing: {
    label: 'Marketing',
    rungs: [
      { title: 'Marketing Coordinator', mult: 1, years: 0 },
      { title: 'Marketing Manager', mult: 1.45, years: 2 },
      { title: 'Senior Marketing Manager', mult: 1.8, years: 2, sizes: ML },
      { title: 'Director of Marketing', mult: 2.5, years: 3 },
      { title: 'Vice President of Marketing', mult: 3.5, years: 3, sizes: ML },
      { title: 'Senior Vice President of Marketing', mult: 4.8, years: 3, sizes: L },
      { title: 'Chief Marketing Officer', mult: 0, years: 2, seat: 'cmo' },
      { title: 'Chief Executive Officer', mult: 0, years: 3, seat: 'ceo' },
    ],
  },
  ops: {
    label: 'Operations',
    rungs: [
      { title: 'Operations Manager', mult: 1, years: 0 },
      { title: 'Senior Operations Manager', mult: 1.25, years: 2, sizes: ML },
      { title: 'Director of Operations', mult: 1.55, years: 2 },
      { title: 'Vice President of Operations', mult: 2.2, years: 3 },
      { title: 'Senior Vice President of Operations', mult: 3.1, years: 3, sizes: L },
      { title: 'Chief Operating Officer', mult: 0, years: 2, seat: 'coo' },
      { title: 'Chief Executive Officer', mult: 0, years: 2, seat: 'ceo' },
    ],
  },
  legal: {
    label: 'In-house legal',
    rungs: [
      { title: 'Corporate Counsel', mult: 1, years: 0 },
      { title: 'Senior Counsel', mult: 1.35, years: 2, sizes: ML },
      { title: 'Associate General Counsel', mult: 1.8, years: 3 },
      { title: 'Deputy General Counsel', mult: 2.6, years: 3, sizes: L },
      { title: 'General Counsel and Chief Legal Officer', small: 'General Counsel', mult: 0, years: 3, seat: 'gc' },
      { title: 'Chief Executive Officer', mult: 0, years: 3, seat: 'ceo' },
    ],
  },
  audit: {
    label: 'Public accounting',
    rungs: [
      { title: 'Audit Associate', small: 'Staff Accountant', mult: 1, years: 0 },
      { title: 'Senior Associate', small: 'Senior Accountant', mult: 1.3, years: 2 },
      { title: 'Manager', mult: 1.75, years: 3 },
      { title: 'Senior Manager', mult: 2.3, years: 2, sizes: ML },
      { title: 'Director', mult: 3, years: 2, sizes: L, partner: 'salaried' },
      { title: 'Partner', mult: 0, years: 2, partner: 'equity' },
      { title: 'Office Managing Partner', mult: 0, years: 5, sizes: ML, partner: 'equity', lead: true },
      { title: 'Vice Chair', mult: 0, years: 3, sizes: L, partner: 'equity', lead: true },
      { title: 'Global Chair and CEO', mid: 'Chair and CEO', small: 'Managing Partner', mult: 0, years: 3, partner: 'equity', elected: true },
    ],
  },
  law: {
    label: 'Law firm',
    rungs: [
      { title: 'Associate', mult: 1, years: 0 },
      { title: 'Mid-level Associate', mult: 1.2, years: 3, sizes: ML },
      { title: 'Senior Associate', mult: 1.45, years: 2 },
      { title: 'Counsel', mult: 1.8, years: 2, sizes: L, partner: 'salaried' },
      { title: 'Non-equity Partner', mult: 2.3, years: 2, sizes: ML, partner: 'salaried' },
      { title: 'Equity Partner', small: 'Partner', mult: 0, years: 2, partner: 'equity' },
      { title: 'Practice Group Leader', mult: 0, years: 5, sizes: ML, partner: 'equity', lead: true },
      { title: 'Chair and Managing Partner', small: 'Managing Partner', mult: 0, years: 3, partner: 'equity', elected: true },
    ],
  },
}

/** Which ladders each career can climb, and at what kind of employer. */
const CAREER_TRACKS: Record<string, { track: TrackId; kinds: Employer['kind'][] }[]> = {
  finance: [{ track: 'finance', kinds: ['public', 'private'] }],
  accountant: [
    { track: 'audit', kinds: ['firm'] },
    { track: 'finance', kinds: ['public', 'private'] },
  ],
  lawyer: [
    { track: 'law', kinds: ['firm'] },
    { track: 'legal', kinds: ['public', 'private'] },
  ],
  marketing: [{ track: 'marketing', kinds: ['public', 'private'] }],
  software: [{ track: 'tech', kinds: ['public', 'private'] }],
  engineer: [{ track: 'tech', kinds: ['public', 'private'] }],
  data_scientist: [{ track: 'tech', kinds: ['public', 'private'] }],
  game_dev: [{ track: 'tech', kinds: ['public', 'private'] }],
  executive: [{ track: 'ops', kinds: ['public', 'private'] }],
}

export const hasEmployers = (careerId: string) => !!CAREER_TRACKS[careerId]

export function rungsOf(track: TrackId, size: Size): Rung[] {
  return TRACKS[track].rungs.filter((r) => !r.sizes || r.sizes.includes(size))
}

export const rungOf = (job: Job): Rung | undefined => (job.employer && job.track ? rungsOf(job.track, job.employer.size)[job.level] : undefined)
export const rungTitle = (r: Rung, size: Size) => (size === 'small' && r.small ? r.small : size === 'mid' && r.mid ? r.mid : r.title)
export const employerTitle = (job: Job) => {
  const r = rungOf(job)
  return r ? rungTitle(r, job.employer!.size) : undefined
}
export const topRung = (job: Job) => job.level >= rungsOf(job.track!, job.employer!.size).length - 1
export const isPartner = (job: Job) => rungOf(job)?.partner === 'equity'

// ---------- Who's hiring ----------

const hash = (t: string) => [...t].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)
const sizeOfCap = (cap: number): Size => (cap >= 20e9 ? 'large' : cap >= 2e9 ? 'mid' : 'small')

const TRACK_SECTORS: Partial<Record<TrackId, Sector[]>> = {
  tech: ['tech', 'telecom', 'media', 'auto', 'aerospace'],
  marketing: ['retail', 'food', 'luxury', 'auto', 'leisure', 'media'],
}

const PRIVATE_TYPES: Record<TrackId, BusinessType[]> = {
  finance: ['factory', 'logistics', 'retail_store', 'hotel', 'construction', 'insurance', 'trucking'],
  ops: ['factory', 'logistics', 'trucking', 'hotel', 'construction', 'retail_store', 'medical_clinic'],
  legal: ['insurance', 'factory', 'logistics', 'tech_startup', 'pharma'],
  tech: ['tech_startup', 'game_studio', 'cloud', 'telecom'],
  marketing: ['retail_store', 'restaurant', 'brewery', 'hotel', 'franchise', 'game_studio'],
  audit: [],
  law: [],
}

/** Big law profits per equity partner, by firm (about 2025). */
const BIGLAW_PPP: Record<string, number> = { kirkland: 9_000_000, wachtell: 8_500_000, cravath: 6_500_000, sullcrom: 6_500_000, latham: 5_800_000, skadden: 5_000_000 }

/** What an equity partner takes home in a normal year at full share. */
export function pppOf(e: Employer): number {
  if (e.firm === 'law') return e.companyId ? (BIGLAW_PPP[e.companyId] ?? 3_500_000) : e.size === 'mid' ? 1_300_000 : 450_000
  return e.size === 'large' ? 950_000 : e.size === 'mid' ? 600_000 : 260_000
}

/** Who's hiring this year for a career: a few real companies, a couple of private ones, and firms where they apply. */
export function employerOptions(s: GameState, careerId: string): { track: TrackId; employer: Employer }[] {
  const tracks = CAREER_TRACKS[careerId]
  if (!tracks) return []
  const rng = new Rng(mixSeed(s.worldSeed, yearOf(s), 23, hash(careerId)))
  const out: { track: TrackId; employer: Employer }[] = []
  for (const t of tracks) {
    if (t.kinds.includes('firm')) {
      const firm: 'accounting' | 'law' = t.track === 'audit' ? 'accounting' : 'law'
      const real = Object.entries(COMPANIES).filter(([, c]) => c.firm === firm)
      const picks = [...real].sort(() => rng.next() - 0.5).slice(0, firm === 'law' ? 3 : 2)
      for (const [id, c] of picks) out.push({ track: t.track, employer: { kind: 'firm', name: c.short, size: 'large', companyId: id, firm } })
      for (const size of ['mid', 'small'] as Size[]) {
        const a = randomLastName(rng)
        const b = randomLastName(rng)
        const name = firm === 'accounting' ? (size === 'mid' ? `${a} ${b} LLP` : `${a} & Associates, CPAs`) : size === 'mid' ? `${a}, ${b} & ${randomLastName(rng)} LLP` : `${a} Law Group`
        out.push({ track: t.track, employer: { kind: 'firm', name, size, firm } })
      }
    }
    if (t.kinds.includes('public')) {
      const sectors = TRACK_SECTORS[t.track]
      const pool = s.stocks.stocks.filter((st) => isCompany(st) && !st.businessId && st.shares && companyIdOf(st) && (!sectors || sectors.includes(st.sector)))
      const picks = [...pool].sort(() => rng.next() - 0.5).slice(0, 3)
      for (const st of picks) out.push({ track: t.track, employer: { kind: 'public', name: st.name, size: sizeOfCap(marketCap(st)), ticker: st.ticker, companyId: companyIdOf(st) } })
    }
    if (t.kinds.includes('private')) {
      for (const size of ['mid', 'small'] as Size[]) {
        const bizType = rng.pick(PRIVATE_TYPES[t.track])
        const name = businessNameIdea(bizType, randomLastName(rng), cityOf(s).name, () => rng.next())
        const value = Math.round(size === 'mid' ? rng.float(300e6, 2e9) : rng.float(20e6, 150e6))
        out.push({ track: t.track, employer: { kind: 'private', name, size, bizType, value } })
      }
    }
  }
  return out
}

const SIZE_PAY: Record<Size, number> = { small: 0.88, mid: 1, large: 1.12 }

/** First-year pay at this employer. Big law pays first-years the Cravath scale. */
export function entryPay(s: GameState, careerId: string, track: TrackId, e: Employer): number {
  const base = track === 'law' ? (e.size === 'large' ? 225_000 : e.size === 'mid' ? 150_000 : 85_000) : track === 'ops' ? 115_000 : CAREERS_BY_ID[careerId].ladder[0].salary
  const elite = s.education.college === 'elite' ? 1.08 : 1
  return Math.round(base * (track === 'law' ? 1 : SIZE_PAY[e.size]) * wageFactor(s) * elite)
}

export const ENTRY_DIFFICULTY: Record<Size, number> = { large: 0.12, mid: 0, small: -0.12 }

export function startAt(g: GameState, careerId: string, track: TrackId, employer: Employer, salary: number, remote = false) {
  g.job = { careerId, level: 0, salary, performance: 50, yearsAtLevel: 0, yearsInCareer: 0, employer, track, ...(remote ? { remote: true } : {}) }
}

// ---------- What the top jobs pay ----------

/** What the company is worth: market value for listed ones, an estimate for private ones. */
export function companyValue(s: GameState, e: Employer): number {
  if (e.ticker) {
    const st = stockOf(s, e.ticker)
    if (st) return marketCap(st)
  }
  return e.value ?? 100e6
}

/** A CEO's whole yearly package, by company value: about $1M at $50M, $4M at $1B, $9M at $10B, $34M at $1T. */
export function ceoPackage(value: number): number {
  const b = value / 1e9
  return Math.round(3.8e6 * (b >= 1 ? b ** 0.33 : b ** 0.5))
}
const SEAT_SHARE: Record<Seat, number> = { ceo: 1, coo: 0.42, cfo: 0.38, cto: 0.34, cmo: 0.28, gc: 0.28 }
export const SEAT_WORLD: Partial<Record<Seat, WorldRole>> = { ceo: 'ceo', cfo: 'cfo', coo: 'coo', cto: 'product', cmo: 'sales' }

/** Salary, bonus target and yearly stock for a seat. */
export function seatPay(s: GameState, e: Employer, seat: Seat) {
  const total = ceoPackage(companyValue(s, e)) * SEAT_SHARE[seat]
  const salary = Math.round(Math.min(1_500_000, 150_000 + total * 0.15))
  return { salary, bonus: Math.round(total * 0.22), stock: Math.round(Math.max(0, total - salary - total * 0.22)) }
}

/** An equity partner's share: new partners start on a part share and build up to a full one. */
export function partnerUnits(job: Job, s: GameState): number {
  const r = rungOf(job)
  const years = job.partner ? s.character.age - job.partner.since : 0
  const base = Math.min(1.35, 0.55 + years * 0.1)
  // Big Four leaders sit far above the average partner; law firm leaders less so, since top rainmakers already earn near them.
  const law = job.employer?.firm === 'law'
  return base * (r?.elected ? (law ? 1.5 : 2.4) : r?.lead ? (law ? 1.15 : 1.4) : 1)
}

/** What a rung pays as salary (partners draw on profits instead). */
export function rungSalary(s: GameState, job: Job): number {
  const r = rungOf(job)!
  const e = job.employer!
  if (r.seat) return seatPay(s, e, r.seat).salary
  if (r.partner === 'equity') return Math.round(pppOf(e) * partnerUnits(job, s) * 0.8)
  return Math.round(entryPay(s, job.careerId, job.track!, e) * r.mult)
}

/** Bonus and stock targets for the rung you're on. */
function extras(s: GameState, job: Job): { bonus: number; stock: number } {
  const r = rungOf(job)!
  const e = job.employer!
  if (r.seat) {
    const p = seatPay(s, e, r.seat)
    return { bonus: p.bonus, stock: e.kind === 'public' ? p.stock : Math.round(p.stock * 0.4) }
  }
  if (r.partner) return { bonus: 0, stock: 0 }
  const rungs = rungsOf(job.track!, e.size)
  const share = job.level / Math.max(1, rungs.length - 1)
  const bonus = Math.round(job.salary * (0.05 + share * 0.3))
  const stock = e.kind === 'public' && share >= 0.4 ? Math.round(job.salary * share * 0.8) : 0
  return { bonus, stock }
}

/**
 * The year's bonus, stock grant and partner profit share. Stock in a listed company arrives as
 * real shares, after tax; private companies grant equity you keep while you stay. Returns the
 * cash and stock values for the books.
 */
export function compTick(s: GameState, rng: Rng): { bonus: number; stock: number; profits: number } {
  const job = s.job
  if (!job?.employer || job.businessId) return { bonus: 0, stock: 0, profits: 0 }
  const r = rungOf(job)
  if (!r) return { bonus: 0, stock: 0, profits: 0 }
  const e = job.employer
  if (r.partner === 'equity') {
    // A partner's income is their share of the firm's profit, which swings with the year.
    const year = pppOf(e) * partnerUnits(job, s) * (1 + s.stocks.change * 0.4 + rng.float(-0.12, 0.12)) * (0.85 + job.performance / 400)
    let profits = Math.max(0, Math.round(year - job.salary))
    // New partners fund their capital account out of their first draws.
    const p = job.partner!
    if (p.owed > 0) {
      const take = Math.min(p.owed, Math.round(profits * 0.5))
      p.owed -= take
      p.capital += take
      profits -= take
    }
    job.lastComp = { bonus: profits, stock: 0 }
    return { bonus: 0, stock: 0, profits }
  }
  const t = extras(s, job)
  const perf = clamp((job.performance - 20) / 50, 0, 2)
  const bonus = Math.round(t.bonus * perf)
  let stock = 0
  if (t.stock) {
    stock = t.stock
    if (e.kind === 'public' && e.ticker) {
      const st = stockOf(s, e.ticker)
      if (st && !st.businessId) {
        // Shares vest after tax: the company sells some to cover it.
        const net = stock * 0.6
        s.stocks.holdings[st.ticker] = (s.stocks.holdings[st.ticker] ?? 0) + net / st.price
        s.stocks.costBasis[st.ticker] = (s.stocks.costBasis[st.ticker] ?? 0) + net
      } else stock = 0
    } else {
      job.equity = (job.equity ?? 0) + stock / companyValue(s, e)
    }
  }
  job.lastComp = { bonus, stock }
  return { bonus, stock, profits: 0 }
}

// ---------- Moving up ----------

/** What it takes to reach the next rung, for the job card. */
export function nextStep(job: Job): string | null {
  if (!job.employer || topRung(job)) return null
  const next = rungsOf(job.track!, job.employer.size)[job.level + 1]
  const title = rungTitle(next, job.employer.size)
  const need = needPerf(next)
  const parts = [`${next.years} yr in this role (you have ${job.yearsAtLevel})`, `${need}+ performance`]
  if (next.seat) parts.push(next.seat === 'ceo' ? 'the CEO steps down and the board picks you' : 'the seat opens up')
  if (next.partner === 'equity' && !isPartner(job)) parts.push(`${firmYears(next)} years at the firm, then a partner vote and a capital buy-in`)
  if (next.elected) parts.push('the partners elect you')
  return `Next: ${title}. Needs ${parts.join(', ')}.`
}

const needPerf = (r: Rung) => (r.seat || r.elected ? 75 : r.partner === 'equity' || r.lead ? 72 : 62)
const firmYears = (r: Rung) => (r.lead ? 0 : 8)

/** The person in a top seat at a listed company, and when they leave. */
export function seatHolder(s: GameState, e: Employer, seat: Seat) {
  const role = SEAT_WORLD[seat]
  if (!e.companyId || !role) return undefined
  const c = COMPANIES[e.companyId] ? { ...COMPANIES[e.companyId], id: e.companyId } : undefined
  if (!c) return undefined
  return holderAt(s, c, role)
}

/** Yearly promotions at an employer. Called from careerTick after performance moves. */
export function employerTick(s: GameState, rng: Rng) {
  const job = s.job
  if (!job?.employer || job.businessId) return
  const e = job.employer
  const rungs = rungsOf(job.track!, e.size)
  const r = rungs[job.level]
  // Private companies grow or shrink; nobody quotes them.
  if (e.kind === 'private' && e.value) e.value = Math.round(e.value * (1 + s.stocks.change * 0.6 + rng.float(-0.06, 0.08)))

  // Elected firm leaders serve terms.
  if (r.elected && job.term !== undefined && s.character.age >= job.term) {
    if (job.performance >= 65 && rng.chance(0.65)) {
      job.term = s.character.age + 4
      addLog(s, `The partners of ${e.name} re-elected you for another four years.`, 'good')
    } else {
      job.level = rungs.findIndex((x) => x.partner === 'equity')
      delete job.term
      addLog(s, `Your term leading ${e.name} ended and the partners chose someone new. You're back to being a partner.`, 'neutral')
    }
    return
  }

  // Firms: partners retire at 62 at the big accounting firms.
  if (r.partner === 'equity' && e.firm === 'accounting' && e.size !== 'small' && s.character.age >= 62) {
    const capital = job.partner?.capital ?? 0
    const pension = Math.round(Math.min(250_000, pppOf(e) * 0.25))
    s.money += capital
    s.pension = pension
    addLog(s, `You reached ${e.name}'s retirement age for partners. Your ${fmtMoney(capital)} capital came back to you, and the partner retirement plan pays ${fmtMoney(pension)} a year.`, 'good')
    s.job = null
    return
  }

  if (topRung(job)) return
  const next = rungs[job.level + 1]
  if (job.yearsAtLevel < next.years || job.performance < needPerf(next)) {
    upOrOut(s, rng, job, rungs)
    return
  }

  if (next.seat) {
    const holder = seatHolder(s, e, next.seat)
    const open = holder ? holder.until <= yearOf(s) + 1 : rng.chance(next.seat === 'ceo' ? 0.12 : 0.16)
    if (!open) return
    const insider = next.seat === 'ceo' ? (r.seat === 'coo' || r.seat === 'cfo' ? 0.12 : r.seat ? 0.05 : -0.1) : 0
    const p = clamp(0.3 + (job.performance - 75) / 50 + ((job.boss?.mood ?? 50) - 50) / 200 + insider, 0.05, 0.85)
    const title = rungTitle(next, e.size)
    if (!rng.chance(p)) {
      addLog(s, `${e.name} needed a new ${title}. The board looked at you but went with ${next.seat === 'ceo' ? 'an outside candidate' : 'someone else'}.`, 'bad')
      s.stats.happiness = clamp(s.stats.happiness - 4)
      return
    }
    if (next.seat === 'ceo') return becomeCeo(s, rng)
    climb(s, job, rungs)
    addLog(s, `The board named you ${title} of ${e.name}.`, 'good')
    mail(
      s,
      `${e.name} board of directors`,
      `Appointment: ${title}`,
      `The board is pleased to appoint you ${title}. Your package: ${fmtMoney(job.salary)} salary, plus a bonus and ${e.kind === 'public' ? 'stock' : 'equity'} each year.`,
      'good',
    )
    return
  }

  if (next.partner === 'equity' && !isPartner(job)) {
    // Making partner: years at the firm, a sponsor, and a vote. Then you buy in.
    if (job.yearsInCareer < firmYears(next) || !rng.chance(0.45)) return upOrOut(s, rng, job, rungs)
    const buyIn = Math.round(Math.min(1_500_000, pppOf(e) * 0.3))
    climb(s, job, rungs)
    const paid = Math.min(buyIn, Math.max(0, s.money))
    s.money -= paid
    job.partner = { since: s.character.age, capital: paid, owed: buyIn - paid }
    addLog(
      s,
      `The partners of ${e.name} voted you in as ${rungTitle(next, e.size)}. You bought in with ${fmtMoney(buyIn)} of capital${buyIn > paid ? `, ${fmtMoney(buyIn - paid)} of it out of your first draws` : ''}. From now on you share in the firm's profits instead of drawing a salary.`,
      'good',
    )
    s.stats.happiness = clamp(s.stats.happiness + 15)
    return
  }

  if (next.elected) {
    // The top job opens every few years; partners elect one of their own.
    const years = job.partner ? s.character.age - job.partner.since : 0
    if (years < 8 || !rng.chance(0.18)) return
    if (!rng.chance(clamp(0.25 + (job.performance - 75) / 40, 0.05, 0.7))) {
      addLog(s, `You ran to lead ${e.name}, but the partners elected someone else.`, 'neutral')
      return
    }
    climb(s, job, rungs)
    job.term = s.character.age + 4
    addLog(s, `The partners elected you ${rungTitle(next, e.size)} of ${e.name} for a four-year term.`, 'good')
    s.stats.happiness = clamp(s.stats.happiness + 12)
    return
  }

  // Ordinary promotions: fewer openings the higher you go.
  const share = job.level / Math.max(1, rungs.length - 1)
  if (rng.chance(clamp(0.55 - share * 0.35 + (job.performance - 70) / 100, 0.08, 0.7))) {
    climb(s, job, rungs)
    addLog(s, `You were promoted to ${rungTitle(next, e.size)} at ${e.name}!`, 'good')
    mail(s, 'Human Resources', `Promotion: ${rungTitle(next, e.size)}`, `Congratulations! Your new salary is ${fmtMoney(job.salary)} a year.`, 'good')
    s.stats.happiness = clamp(s.stats.happiness + 8)
  }
}

function climb(s: GameState, job: Job, rungs: Rung[]) {
  job.level += 1
  const seat = rungs[job.level].seat
  if (seat && SEAT_WORLD[seat]) job.seat = SEAT_WORLD[seat]
  else delete job.seat
  job.yearsAtLevel = 0
  job.performance = clamp(job.performance - 10)
  job.salary = Math.max(rungs[job.level].partner === 'equity' || rungs[job.level].seat ? 0 : job.salary, rungSalary(s, job))
}

/** Firms are up or out: senior people who won't make partner are moved along, usually to a client. */
function upOrOut(s: GameState, rng: Rng, job: Job, rungs: Rung[]) {
  const e = job.employer!
  if (e.kind !== 'firm' || isPartner(job)) return
  const r = rungs[job.level]
  const next = rungs[job.level + 1]
  if (!next || job.yearsAtLevel < 4 || !(next.partner || r.partner === 'salaried') || job.performance >= 72) return
  if (!rng.chance(0.5)) return
  // The firm finds you a soft landing at a client, a rung or two up in their in-house team.
  const track: TrackId = e.firm === 'accounting' ? 'finance' : 'legal'
  const clients = s.stocks.stocks.filter((st) => isCompany(st) && !st.businessId && st.shares && companyIdOf(st))
  const st = rng.pick(clients)
  const employer: Employer = { kind: 'public', name: st.name, size: sizeOfCap(marketCap(st)), ticker: st.ticker, companyId: companyIdOf(st) }
  const level = Math.min(rungsOf(track, employer.size).length - 3, track === 'finance' ? 3 : 2)
  const old = jobTitle0(job)
  const moved: Job = { ...job, employer, track, level, yearsAtLevel: 0, performance: 55 }
  delete moved.partner
  moved.salary = Math.max(job.salary, rungSalary(s, moved))
  s.job = moved
  addLog(s, `${e.name} told you you won't make partner. They placed you at a client instead: you left as ${aOrAn(old)} and joined ${st.name} as ${employerTitle(moved)}.`, 'neutral')
}

const jobTitle0 = (job: Job) => employerTitle(job) ?? 'employee'

// ---------- The corner office ----------

/** Named CEO. A listed company (or a private one) becomes a company you run, with the stake you've built and a board that can fire you. */
export function becomeCeo(s: GameState, rng: Rng) {
  const job = s.job!
  const e = job.employer!
  const rungs = rungsOf(job.track!, e.size)
  climb(s, job, rungs)
  const pay = seatPay(s, e, 'ceo')
  const st = e.ticker ? stockOf(s, e.ticker) : undefined
  const type = st ? SECTOR_BUSINESS[st.sector] : e.bizType
  addLog(s, `The board named you Chief Executive Officer of ${e.name}. You start with a ${fmtMoney(pay.salary)} salary, a bonus and stock every year.`, 'good')
  mail(
    s,
    `${e.name} board of directors`,
    'Appointment: Chief Executive Officer',
    `The board is pleased to name you CEO. You now run ${e.name}. The board will judge you on results, and can replace you if they lose faith.`,
    'good',
  )
  s.stats.happiness = clamp(s.stats.happiness + 15)
  s.flags.became_ceo = true
  if (!type) return
  const value = companyValue(s, e)
  const shares = st ? (s.stocks.holdings[st.ticker] ?? 0) : 0
  const ownership = st ? shares / Math.max(1, st.shares ?? 1) : Math.min(0.1, job.equity ?? 0)
  const b: Business = {
    id: newId(s, 'biz'),
    name: e.name,
    type,
    structure: 'llc',
    founded: s.character.age,
    ownership,
    shareholders: st
      ? []
      : [{ name: rng.pick(['the founding family', 'its private equity owners', 'its investors']), kind: 'investor', share: 1 - ownership, invested: Math.round(value * (1 - ownership)) }],
    cash: Math.round(value * 0.05),
    invested: st ? Math.round(s.stocks.costBasis[st.ticker] ?? 0) : 0,
    locations: 1,
    scale: 1,
    reputation: 60,
    price: 'standard',
    staffing: 'normal',
    marketing: 'some',
    ownerPay: pay.salary,
    lastYear: { revenue: 0, costs: 0, profit: 0 },
    value,
    ceo: true,
    execs: {},
    history: [],
    equipment: 0, // set from its sales when the first books close (assets.ts)
    paidIn: Math.round(value * 0.15),
    period: openPeriod(Math.round(value * 0.05)),
    books: [],
    cooking: 0,
    fakeProfit: 0,
    skimmed: 0,
    board: { seats: 9, confidence: 62 },
    hired: { since: s.character.age, sector: st?.sector, value },
    ...(st ? { listing: { ticker: st.ticker, shares: st.shares!, price: st.price, ipoPrice: st.price, ipoAge: s.character.age } } : {}),
  }
  // Size the company so its fundamentals match what it's worth.
  let lo = 0.05
  let hi = 100_000
  for (let i = 0; i < 60; i++) {
    b.scale = Math.sqrt(lo * hi)
    b.lastYear = steadyYear(b)
    if (privateValue(b) < value) lo = b.scale
    else hi = b.scale
  }
  b.history = [b.lastYear.profit]
  // The rest of the team the company already had.
  for (const role of ['cfo', 'coo'] as const) {
    const skill = rng.int(55, 80)
    b.execs[role] = { name: `${rng.pick(['Alex', 'Jordan', 'Morgan', 'Taylor', 'Casey', 'Riley'])} ${randomLastName(rng)}`, skill, salary: execSalary(b, skill) }
  }
  if (st) {
    delete s.stocks.holdings[st.ticker]
    delete s.stocks.costBasis[st.ticker]
    st.businessId = b.id
  }
  s.businesses.push(b)
  job.businessId = b.id
  job.salary = 0
  delete job.equity
}

/** Leaving a CEO job you were hired into: the company goes back to the market and your stake back to you as shares or cash. */
export function leaveCeo(s: GameState, why: string) {
  const job = s.job
  const b = job?.businessId ? s.businesses.find((x) => x.id === job.businessId) : undefined
  if (b?.hired) {
    const st = s.stocks.stocks.find((x) => x.businessId === b.id)
    if (st && b.listing) {
      st.price = b.listing.price
      st.shares = b.listing.shares
      if (b.hired.sector) st.sector = b.hired.sector
      delete st.businessId
      const mine = b.ownership * b.listing.shares
      if (mine > 0) {
        s.stocks.holdings[st.ticker] = (s.stocks.holdings[st.ticker] ?? 0) + mine
        s.stocks.costBasis[st.ticker] = (s.stocks.costBasis[st.ticker] ?? 0) + Math.round(b.invested)
      }
    } else {
      // Private owners buy back your equity at what the company's worth.
      const out = Math.round(b.ownership * Math.max(0, b.value))
      if (out > 0) {
        s.money += out
        addLog(s, `The owners of ${b.name} bought back your ${Math.round(b.ownership * 1000) / 10}% for ${fmtMoney(out)}.`, 'good')
      }
    }
    s.businesses = s.businesses.filter((x) => x.id !== b.id && x.parentId !== b.id)
  }
  if (job) addLog(s, why, 'neutral')
  s.job = null
}

/** Each year as a hired CEO: the board pays a bonus and stock on results, or shows you the door. */
export function hiredCeoTick(s: GameState, rng: Rng): { bonus: number; stock: number } {
  const job = s.job
  if (!job?.businessId) return { bonus: 0, stock: 0 }
  const b = s.businesses.find((x) => x.id === job.businessId)
  if (!b) {
    // Sold or merged away under you.
    addLog(s, `${job.employer?.name ?? 'Your company'} was sold, and your job as CEO went with it.`, 'neutral')
    s.job = null
    return { bonus: 0, stock: 0 }
  }
  if (!b.ceo) {
    // The board replaced you (corporateTick does the vote).
    leaveCeo(s, `You left ${b.name} after the board replaced you as CEO.`)
    return { bonus: 0, stock: 0 }
  }
  const e = job.employer!
  e.value = b.value
  const pay = seatPay(s, { ...e, ticker: undefined, value: Math.max(1, b.value) }, 'ceo')
  b.ownerPay = pay.salary
  const conf = b.board?.confidence ?? 50
  const bonus = Math.round(pay.bonus * clamp((conf - 20) / 40, 0, 2))
  // Stock grants add to your stake in the company.
  const stock = Math.round(pay.stock * (b.listing ? 1 : 0.4))
  if (b.value > 0) b.ownership = Math.min(0.49, b.ownership + (stock * 0.6) / b.value)
  job.lastComp = { bonus, stock }
  job.performance = clamp(Math.round(conf))
  void rng
  return { bonus, stock }
}

/** Actions only an owner can take, not a CEO the board hired. */
export const OWNER_ONLY = new Set([
  'biz_invest',
  'biz_profits',
  'biz_sell',
  'biz_close',
  'biz_buyout',
  'biz_heir',
  'biz_pitch',
  'biz_ipo',
  'biz_trade',
  'biz_collateral',
  'sale_start',
  'sale_sign',
  'sale_close',
  'div_spin',
  'div_sell',
  'hc_ipo',
])

export const hiredProblem = (b: Business | undefined) => (b?.hired ? `You run ${b.name} for its shareholders; only its owners can do that.` : null)

export const businessTypeLabel = (t: BusinessType) => BUSINESSES[t].name

// ---------- Moments on the way up ----------

const onLadder = (s: GameState) => !!s.job?.employer && !s.job.businessId

/** The same job one rung up somewhere else, a lateral partner move, or for a C-suite officer, the top job at a smaller company. */
export function poachOffer(s: GameState): { track: TrackId; employer: Employer; level: number; salary: number; ceo: boolean } | undefined {
  const job = s.job
  if (!job?.employer || !job.track) return undefined
  const rng = new Rng(mixSeed(s.worldSeed, yearOf(s), 24))
  const r = rungOf(job)!
  const cur = job.employer
  if (r.partner === 'equity') {
    if (r.elected) return undefined
    const firm = cur.firm!
    const pool = Object.entries(COMPANIES).filter(([id, c]) => c.firm === firm && id !== cur.companyId)
    const [id, c] = rng.pick(pool)
    const employer: Employer = { kind: 'firm', name: c.short, size: 'large', companyId: id, firm }
    const level = rungsOf(job.track, 'large').findIndex((x) => x.partner === 'equity')
    return { track: job.track, employer, level, salary: Math.round(pppOf(employer) * 0.8), ceo: false }
  }
  const pool = s.stocks.stocks.filter((st) => isCompany(st) && !st.businessId && st.shares && companyIdOf(st) && st.ticker !== cur.ticker)
  if (r.seat && r.seat !== 'ceo') {
    // Officers get asked to run something smaller.
    const smaller = pool.filter((st) => marketCap(st) < companyValue(s, cur) * 0.6)
    if (!smaller.length) return undefined
    const st = rng.pick(smaller)
    const employer: Employer = { kind: 'public', name: st.name, size: sizeOfCap(marketCap(st)), ticker: st.ticker, companyId: companyIdOf(st) }
    const rungs = rungsOf(job.track, employer.size)
    return { track: job.track, employer, level: rungs.length - 1, salary: seatPay(s, employer, 'ceo').salary, ceo: true }
  }
  if (r.seat || r.partner) return undefined
  const st = rng.pick(pool)
  const employer: Employer = { kind: 'public', name: st.name, size: sizeOfCap(marketCap(st)), ticker: st.ticker, companyId: companyIdOf(st) }
  const rungs = rungsOf(job.track, employer.size)
  // Same seniority there, one step up: find the rung that matches where you are by share of the ladder.
  const here = job.level / Math.max(1, rungsOf(job.track, cur.size).length - 1)
  let level = Math.min(rungs.length - 1, Math.round(here * (rungs.length - 1)) + 1)
  if (rungs[level].seat) level = Math.max(0, level - 1)
  if (rungs[level].seat) return undefined
  const probe: Job = { ...job, employer, level }
  return { track: job.track, employer, level, salary: Math.max(Math.round(job.salary * 1.15), rungSalary(s, probe)), ceo: false }
}

function takePoach(g: GameState) {
  const o = poachOffer(g)
  const job = g.job
  if (!o || !job) return
  const capital = job.partner?.capital ?? 0
  const equity = job.equity && job.employer?.value ? Math.round(job.equity * job.employer.value) : 0
  g.money += capital + equity
  const moved: Job = { ...job, employer: o.employer, track: o.track, level: o.ceo ? o.level - 1 : o.level, yearsAtLevel: 0, performance: 60, salary: o.salary }
  delete moved.equity
  delete moved.term
  if (moved.partner) moved.partner = { since: job.partner!.since, capital: 0, owed: Math.round(Math.min(1_500_000, pppOf(o.employer) * 0.3)) }
  delete moved.boss
  const seat = rungsOf(o.track, o.employer.size)[moved.level].seat
  if (seat && SEAT_WORLD[seat]) moved.seat = SEAT_WORLD[seat]
  else delete moved.seat
  g.job = moved
  if (o.ceo) becomeCeo(g, new Rng(mixSeed(g.worldSeed, yearOf(g), 25)))
}

const poachText = (s: GameState) => {
  const o = poachOffer(s)!
  const title = rungTitle(rungsOf(o.track, o.employer.size)[o.level], o.employer.size)
  if (o.ceo) return `A search firm calls: the board of ${o.employer.name} wants you as its next CEO. The package starts at ${fmtMoney(o.salary)} a year plus bonus and stock.`
  if (rungOf(s.job!)?.partner === 'equity')
    return `${o.employer.name} wants you as a lateral partner. Their partners average about ${fmtMoney(pppOf(o.employer))} a year, and you'd bring your clients.`
  return `A recruiter offers you a job as ${title} at ${o.employer.name} for ${fmtMoney(o.salary)} a year.`
}

export const EMPLOYER_EVENTS: GameEvent[] = [
  {
    id: 'ladder_poach',
    minAge: 24,
    cooldown: 3,
    weight: 1.5,
    when: (s) => onLadder(s) && s.job!.performance >= 62 && s.job!.yearsAtLevel >= 2 && !!poachOffer(s),
    text: poachText,
    choices: [
      { label: 'Take it', resolve: (s) => ({ text: `You said yes to ${poachOffer(s)!.employer.name}.`, tone: 'good', stats: { happiness: 6 }, apply: takePoach }) },
      {
        label: 'Use it to get more here',
        resolve: (s, rng) =>
          rungOf(s.job!)?.seat || rungOf(s.job!)?.partner
            ? {
                text: 'Your company knows. They gave you a retention grant and a warm speech.',
                tone: 'good',
                performance: 4,
                apply: (g) => void (g.job!.boss && (g.job!.boss.mood = clamp(g.job!.boss.mood + 5))),
              }
            : rng.chance(0.55)
              ? { text: 'They matched part of it with a 10% raise.', tone: 'good', apply: (g) => void (g.job!.salary = Math.round(g.job!.salary * 1.1)) }
              : { text: 'They told you to take it. You did.', tone: 'neutral', apply: takePoach },
      },
      { label: 'Stay put', resolve: () => ({ text: 'You turned it down. Loyalty gets noticed.', tone: 'neutral', performance: 3 }) },
    ],
  },
  {
    id: 'csuite_bet',
    minAge: 30,
    cooldown: 3,
    when: (s) => onLadder(s) && !!rungOf(s.job!)?.seat,
    text: (s) => `The CEO of ${s.job!.employer!.name} wants to make a big bet: a large acquisition. As ${employerTitle(s.job!)}, you're asked where you stand.`,
    choices: [
      {
        label: 'Back it and lead the deal',
        resolve: (_s, rng) =>
          rng.chance(0.55)
            ? { text: 'The deal worked. The board gave you a lot of the credit.', tone: 'good', performance: 12 }
            : { text: 'The deal went badly, and your name was on it.', tone: 'bad', performance: -14 },
      },
      {
        label: 'Push back in the boardroom',
        resolve: (_s, rng) =>
          rng.chance(0.5)
            ? { text: 'The board sided with you. The CEO did not enjoy it.', tone: 'neutral', performance: 6, apply: (g) => void (g.job!.boss && (g.job!.boss.mood = clamp(g.job!.boss.mood - 15))) }
            : { text: 'You lost the argument and some standing.', tone: 'bad', performance: -6 },
      },
      { label: 'Stay quiet', resolve: () => ({ text: 'You kept your head down.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'partner_pitch',
    minAge: 30,
    cooldown: 2,
    when: (s) => onLadder(s) && !!rungOf(s.job!)?.partner,
    text: (s) =>
      `A big ${s.job!.employer!.firm === 'law' ? 'company wants a firm for a bet-the-company case' : 'company is putting its audit out to bid'}. Do you lead the pitch for ${s.job!.employer!.name}?`,
    choices: [
      {
        label: 'Go all in on the pitch',
        resolve: (s, rng) =>
          rng.chance(0.35 + s.stats.smarts / 300)
            ? { text: 'You won the client. Your book of business just grew, and so will your share.', tone: 'good', performance: 15, stats: { happiness: 5 } }
            : { text: 'They went with another firm.', tone: 'bad', performance: -4 },
      },
      { label: 'Let a younger partner lead', resolve: () => ({ text: 'You coached from the side. The partners noticed you building the bench.', tone: 'neutral', performance: 4 }) },
    ],
  },
]

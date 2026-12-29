import { Rng, mixSeed } from './rng'
import { STOCK_SHARE, addToManaged, rebalanceAccount, resizeManaged, withdrawLimit } from './team'
import { stockOf } from './stocks'
import type { AdvisorStrategy, GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'
import { worldOf, yearOf } from './world'

// A team of wealth managers, the way rich families really spread their money: a few big private
// banks each run a slice, each with a mandate, a minimum and a fee that shrinks as the slice grows.
// Every year you see how each did against the market, and move money from the laggards to the
// winners. With a single-family office you can hire your own chief investment officer, who costs
// a salary instead of a percentage.

export type Mandate = AdvisorStrategy | 'alternatives'

export const MANDATES: Record<Mandate, { label: string; blurb: string }> = {
  conservative: { label: 'Conservative', blurb: 'Mostly bonds. Small, steady gains.' },
  balanced: { label: 'Balanced', blurb: 'About 60% stocks, the rest bonds.' },
  aggressive: { label: 'Aggressive', blurb: 'All stocks. Big swings.' },
  alternatives: { label: 'Alternatives', blurb: 'Private equity, hedge funds and private credit. Higher returns, locked up: you can take out a quarter a year.' },
}

export interface WealthFirm {
  name: string
  /** Smallest account they take. */
  min: number
  /** Yearly fee on the first $10M; it steps down above that. */
  fee: number
  skill: [number, number]
  /** Can run an alternatives slice. */
  alts: boolean
  /** Only picks index funds: no stock picking, the market's return less a tiny fee. */
  index?: boolean
  companyId?: string
  blurb: string
}

export const WEALTH_FIRMS: Record<string, WealthFirm> = {
  edward_jones: { name: 'Edward Jones', min: 0, fee: 0.0135, skill: [35, 60], alts: false, blurb: 'A local advisor in a strip-mall office who knows your kids’ names. Expensive for what you get.' },
  vanguard: {
    name: 'Vanguard Personal Advisor',
    min: 50_000,
    fee: 0.003,
    skill: [50, 50],
    alts: false,
    index: true,
    companyId: 'vanguard',
    blurb: 'Index funds and a planner. Cheap, and you get the market.',
  },
  schwab: { name: 'Schwab Wealth Advisory', min: 500_000, fee: 0.008, skill: [45, 62], alts: false, blurb: 'A team at a big custodian. Mostly funds, sensible and fairly cheap.' },
  merrill: { name: 'Merrill Lynch', min: 250_000, fee: 0.01, skill: [42, 68], alts: false, companyId: 'bofa', blurb: 'A big-brokerage advisor with a branch in every town.' },
  ubs: { name: 'UBS Global Wealth Management', min: 5_000_000, fee: 0.009, skill: [52, 78], alts: true, companyId: 'ubs', blurb: 'The largest wealth manager in the world, strong abroad.' },
  morgan: {
    name: 'Morgan Stanley Private Wealth',
    min: 10_000_000,
    fee: 0.009,
    skill: [55, 80],
    alts: true,
    companyId: 'morganstanley',
    blurb: 'A huge platform with access to its own private funds.',
  },
  northern: { name: 'Northern Trust Wealth', min: 10_000_000, fee: 0.006, skill: [50, 74], alts: true, blurb: 'Old-money custody and steady hands. Lower fees.' },
  bessemer: { name: 'Bessemer Trust', min: 10_000_000, fee: 0.009, skill: [55, 80], alts: true, blurb: 'Started as the Phipps family office. Built for multigenerational families.' },
  jpm: { name: 'J.P. Morgan Private Bank', min: 10_000_000, fee: 0.008, skill: [58, 84], alts: true, companyId: 'jpm', blurb: 'The private bank of choice for American billionaires.' },
  goldman: { name: 'Goldman Sachs Private Wealth', min: 25_000_000, fee: 0.009, skill: [62, 88], alts: true, companyId: 'goldman', blurb: "Sharp, expensive, and a direct line into Goldman's deals." },
}

/** Your own chief investment officer, for a single-family office or bigger. */
export const CIO_SALARY = 2_500_000
export const CIO_MIN = 250_000_000

export interface Slice {
  id: string
  firm: string
  manager: string
  skill: number
  mandate: Mandate
  balance: number
  contributed: number
  positions?: Record<string, number>
  bonds?: number
  basis?: Record<string, number>
  /** Yearly returns after fees, oldest first, up to ten. */
  history: number[]
  /** Fee paid last year. */
  fee: number
  since: number
}

export interface Wealth {
  slices: Slice[]
  /** Market return each year since the first hire, oldest first, up to ten. */
  bench: number[]
  cio?: { name: string; skill: number; salary: number; since: number }
  nextId: number
  /** The CIO's target mix, rebalanced every year: share in your main account and run in-house; the rest goes to outside managers. */
  policy?: CioPolicy
}

export interface CioPolicy {
  main: number
  inhouse: number
  /** Pull money from outside managers who trail the market three years running. */
  cut: boolean
}
export const POLICY_SHARES = [0, 0.1, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 1]
const nearest = (x: number, max = 1) => POLICY_SHARES.filter((v) => v <= max + 1e-9).reduce((a, v) => (Math.abs(v - x) < Math.abs(a - x) ? v : a), 0)
/** Until you set one, the CIO keeps the mix you already have. */
export function policyOf(s: GameState): CioPolicy {
  if (s.wealth?.policy) return s.wealth.policy
  const main = mainUnderCio(s) ? s.managed.balance : 0
  const inhouse = (s.wealth?.slices ?? []).filter((x) => x.firm === 'cio').reduce((a, x) => a + x.balance, 0)
  const total = main + wealthValue(s)
  if (total <= 0) return { main: 0.5, inhouse: 0.2, cut: true }
  const m = nearest(main / total)
  return { main: m, inhouse: nearest(inhouse / total, 1 - m), cut: true }
}
export const fitPolicy = (main: number, inhouse: number) => nearest(inhouse, 1 - main)

const NAMES = [
  'Catherine Lowell',
  'James Whitaker',
  'Priya Raman',
  'Edward Sato',
  'Margaret Doyle',
  'Victor Adeyemi',
  'Lauren Kessler',
  'Hugo Lindqvist',
  'Sofia Marchetti',
  'Daniel Cho',
  'Amara Nwosu',
  'Philip Arden',
]

export const wealthOf = (s: GameState): Wealth => s.wealth ?? { slices: [], bench: [], nextId: 1 }
const ensure = (g: GameState) => (g.wealth ??= { slices: [], bench: [], nextId: 1 })
export const wealthValue = (s: GameState) => (s.wealth?.slices ?? []).reduce((sum, x) => sum + x.balance, 0)
export const sliceOf = (s: GameState, id: string) => s.wealth?.slices.find((x) => x.id === id)

/** The CIO as a pretend firm, so a slice they run reads like the rest. */
const CIO_FIRM: WealthFirm = { name: 'Your family office', min: 0, fee: 0, skill: [0, 0], alts: true, blurb: 'Run in-house by your chief investment officer.' }
export const firmOf = (id: string): WealthFirm => (id === 'cio' ? CIO_FIRM : WEALTH_FIRMS[id])

/** Fee schedule: the full rate on the first $10M, 70% of it to $50M, half to $500M, a quarter above. Billionaires pay a few tenths of a percent. */
export function feeOn(firm: WealthFirm, balance: number, mandate: Mandate) {
  const r = firm.fee * (mandate === 'alternatives' ? 1.6 : 1)
  const a = Math.min(balance, 10e6)
  const b = Math.min(Math.max(0, balance - 10e6), 40e6)
  const c = Math.min(Math.max(0, balance - 50e6), 450e6)
  const d = Math.max(0, balance - 500e6)
  return Math.round(a * r + b * r * 0.7 + c * r * 0.5 + d * r * 0.25)
}

export const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
/** Average yearly return over the last few years, and the market's over the same years. */
export function record(s: GameState, x: Slice, years = 3) {
  const mine = x.history.slice(-years)
  const bench = wealthOf(s).bench.slice(-mine.length)
  return { mine: avg(mine), bench: avg(bench), years: mine.length }
}

export function hireProblem(s: GameState, firm: string, mandate: Mandate, amount: number, fromMain = false): string | null {
  const f = firm === 'cio' ? CIO_FIRM : WEALTH_FIRMS[firm]
  if (!f || !MANDATES[mandate]) return 'Pick a firm and a mandate.'
  if (s.character.age < 18) return 'You need to be 18.'
  if (!wealthOf(s).cio) return 'Splitting money across outside managers is your family office CIO’s job. Hire one first.'
  if (mandate === 'alternatives' && !f.alts) return `${f.name} doesn't run alternatives.`
  if (mandate === 'alternatives' && amount < 5e6) return 'Alternatives need $5M or more.'
  if (amount < f.min) return `${f.name} takes accounts of ${fmtMoney(f.min)} or more.`
  if (fromMain && !mainUnderCio(s)) return 'Needs a wealth manager and a CIO.'
  if (fromMain && withdrawLimit(s) < amount) return `Your main account can free up ${fmtMoney(Math.max(0, withdrawLimit(s)))} right now.`
  if (!fromMain && s.money < amount) return `You need ${fmtMoney(amount)} in the bank.`
  if (wealthOf(s).slices.some((x) => x.firm === firm && x.mandate === mandate)) return 'They already run that mandate for you. Add to it instead.'
  return null
}

const rngFor = (s: GameState, salt: number) => new Rng(mixSeed(s.character.birthYear, yearOf(s), 0x5ea1, salt))

function invest(s: GameState, x: Slice, total: number, salt: number) {
  if (x.mandate === 'alternatives') {
    // Funds, not stocks: the slice is one number.
    x.positions = {}
    x.bonds = 0
    x.balance = Math.round(total)
    return
  }
  const f = firmOf(x.firm)
  if (f.index) {
    const idx = stockOf(s, 'IDX')
    const inStocks = total * STOCK_SHARE[x.mandate]
    x.positions = idx ? { IDX: inStocks / idx.price } : {}
    x.basis = idx ? { IDX: idx.price } : {}
    x.bonds = Math.round(total - (idx ? inStocks : 0))
    x.balance = Math.round(total)
    return
  }
  rebalanceAccount(s, rngFor(s, salt), x, x.mandate, x.skill, total)
}

export function hireWealth(s: GameState, rng: Rng, firm: string, mandate: Mandate, amount: number, fromMain = false): Outcome | null {
  if (hireProblem(s, firm, mandate, amount, fromMain)) return null
  const f = firmOf(firm)
  const w = wealthOf(s)
  const manager = firm === 'cio' ? w.cio!.name : rng.pick(NAMES)
  const skill = firm === 'cio' ? w.cio!.skill : rng.int(f.skill[0], f.skill[1])
  return {
    text: `${firm === 'cio' ? `Your chief investment officer, ${manager},` : `${manager} at ${f.name}`} now runs ${fmtMoney(amount)} for you, ${MANDATES[mandate].label.toLowerCase()}.`,
    tone: 'neutral',
    money: fromMain ? 0 : -amount,
    apply: (g) => {
      if (fromMain) {
        const left = g.managed.balance - amount
        const liquid = g.managed.balance - (g.managed.alts ?? 0)
        if (amount > liquid) g.managed.alts = Math.max(0, (g.managed.alts ?? 0) - (amount - liquid))
        if (left <= 0) g.managed = { ...g.managed, balance: 0, positions: {}, basis: {}, bonds: 0, alts: undefined }
        else resizeManaged(g, left)
        g.managed.contributed = Math.max(0, g.managed.contributed - amount)
      }
      const ww = ensure(g)
      const x: Slice = { id: `w${ww.nextId++}`, firm, manager, skill, mandate, balance: 0, contributed: amount, history: [], fee: 0, since: g.character.age }
      invest(g, x, amount, ww.nextId)
      ww.slices.push(x)
      // Becoming a client is a start with the bank itself.
      if (f.companyId) {
        const wo = worldOf(g)
        wo.goodwill[f.companyId] = Math.min(60, (wo.goodwill[f.companyId] ?? 0) + 10)
      }
    },
  }
}

function resizeSlice(s: GameState, x: Slice, total: number) {
  const now = x.balance
  if (x.mandate === 'alternatives' || !x.positions || !Object.keys(x.positions).length || now <= 0) return invest(s, x, total, 7)
  const k = total / now
  for (const t of Object.keys(x.positions)) x.positions[t] *= k
  x.bonds = Math.round((x.bonds ?? 0) * k)
  x.balance = Math.round(total)
}

export function addToSlice(s: GameState, id: string, amount: number): Outcome | null {
  const x = sliceOf(s, id)
  if (!x || amount <= 0 || s.money < amount) return null
  return {
    text: `You added ${fmtMoney(amount)} to the account ${x.manager} runs.`,
    tone: 'neutral',
    money: -amount,
    apply: (g) => {
      const y = sliceOf(g, id)!
      resizeSlice(g, y, y.balance + amount)
      y.contributed += amount
    },
  }
}

/** How much can come out this year: alternatives are locked up. */
export const takeLimit = (x: Slice) => (x.mandate === 'alternatives' ? Math.round(x.balance * 0.25) : x.balance)

export function takeFromSlice(s: GameState, id: string, amount: number | 'all'): Outcome | null {
  const x = sliceOf(s, id)
  if (!x) return null
  const all = amount === 'all'
  const want = all ? x.balance : Math.min(amount, x.balance)
  const take = Math.round(Math.min(want, takeLimit(x)))
  if (take <= 0) return null
  const closes = take >= x.balance
  return {
    text: closes
      ? `You closed the account with ${x.manager}. ${fmtMoney(take)} came back to your bank.`
      : `${x.manager} sent ${fmtMoney(take)} back to your bank.${x.mandate === 'alternatives' && all ? ' The rest is locked in funds; you can take another quarter next year.' : ''}`,
    tone: 'neutral',
    money: take,
    apply: (g) => {
      const ww = ensure(g)
      const y = sliceOf(g, id)!
      if (closes) ww.slices = ww.slices.filter((z) => z.id !== id)
      else resizeSlice(g, y, y.balance - take)
      y.contributed = Math.max(0, y.contributed - take)
    },
  }
}

/** Moves money from one manager to another, the yearly review's usual outcome. */
/** Your main account with your private bank, as the CIO sees it: one of the managers they oversee. */
export const MAIN = 'main'
export const mainUnderCio = (s: GameState) => !!s.wealth?.cio && !!s.pros.advisor

/** The CIO moving money into or out of your main account with your private bank. */
function moveMain(s: GameState, from: string, to: string, amount: number): Outcome | null {
  if (!mainUnderCio(s) || from === to) return null
  const bank = s.pros.advisor!
  const bankName = WEALTH_FIRMS[bank.firm ?? '']?.name ?? 'your wealth manager'
  if (from === MAIN) {
    const y = sliceOf(s, to)
    if (!y) return null
    const take = Math.round(Math.min(amount, s.managed.balance, withdrawLimit(s)))
    if (take <= 0) return null
    return {
      text: `Your CIO moved ${fmtMoney(take)} from your main account at ${bankName} to ${y.manager} (${firmOf(y.firm).name}).`,
      tone: 'neutral',
      apply: (g) => {
        const left = g.managed.balance - take
        const liquid = g.managed.balance - (g.managed.alts ?? 0)
        if (take > liquid) g.managed.alts = Math.max(0, (g.managed.alts ?? 0) - (take - liquid))
        if (left <= 0) g.managed = { ...g.managed, balance: 0, positions: {}, basis: {}, bonds: 0, alts: undefined }
        else resizeManaged(g, left)
        g.managed.contributed = Math.max(0, g.managed.contributed - take)
        const z = sliceOf(g, to)!
        resizeSlice(g, z, z.balance + take)
        z.contributed += take
      },
    }
  }
  const x = sliceOf(s, from)
  if (!x || to !== MAIN) return null
  const take = Math.round(Math.min(amount, takeLimit(x)))
  if (take <= 0) return null
  return {
    text: `Your CIO moved ${fmtMoney(take)} from ${x.manager} (${firmOf(x.firm).name}) to your main account at ${bankName}.`,
    tone: 'neutral',
    apply: (g) => {
      const ww = ensure(g)
      const z = sliceOf(g, from)!
      if (take >= z.balance) ww.slices = ww.slices.filter((q) => q.id !== from)
      else resizeSlice(g, z, z.balance - take)
      z.contributed = Math.max(0, z.contributed - take)
      addToManaged(g, take)
    },
  }
}

export function moveBetween(s: GameState, from: string, to: string, amount: number): Outcome | null {
  if (from === MAIN || to === MAIN) return moveMain(s, from, to, amount)
  const a = sliceOf(s, from)
  const b = sliceOf(s, to)
  if (!a || !b || from === to) return null
  const take = Math.round(Math.min(amount, takeLimit(a)))
  if (take <= 0) return null
  return {
    text: `You moved ${fmtMoney(take)} from ${a.manager} (${firmOf(a.firm).name}) to ${b.manager} (${firmOf(b.firm).name}).`,
    tone: 'neutral',
    apply: (g) => {
      const ww = ensure(g)
      const x = sliceOf(g, from)!
      const y = sliceOf(g, to)!
      if (take >= x.balance) ww.slices = ww.slices.filter((z) => z.id !== from)
      else resizeSlice(g, x, x.balance - take)
      x.contributed = Math.max(0, x.contributed - take)
      resizeSlice(g, y, y.balance + take)
      y.contributed += take
    },
  }
}

/** Moves an outside manager's account into your main wealth manager's, the way most families keep it. */
export function foldSlice(s: GameState, id: string): Outcome | null {
  const x = sliceOf(s, id)
  if (!x || !s.pros.advisor) return null
  const take = Math.round(takeLimit(x))
  if (take <= 0) return null
  const closes = take >= x.balance
  return {
    text: `You moved ${fmtMoney(take)} from ${x.manager} at ${firmOf(x.firm).name} into your main account with ${s.pros.advisor.name}.${closes ? '' : ' The rest is locked in private funds; move another quarter next year.'}`,
    tone: 'neutral',
    apply: (g) => {
      const ww = ensure(g)
      const y = sliceOf(g, id)!
      if (closes) ww.slices = ww.slices.filter((z) => z.id !== id)
      else resizeSlice(g, y, y.balance - take)
      y.contributed = Math.max(0, y.contributed - take)
      addToManaged(g, take)
    },
  }
}

export function cioProblem(s: GameState): string | null {
  const tier = s.dynasty?.office?.tier
  if (tier !== 'single' && tier !== 'elite') return 'Needs a single-family office (Family tab).'
  if (wealthValue(s) + s.money + s.managed.balance < CIO_MIN) return `Worth it from about ${fmtMoney(CIO_MIN)} to invest.`
  return null
}

export function hireCio(s: GameState, rng: Rng): Outcome | null {
  if (cioProblem(s) || wealthOf(s).cio) return null
  const name = rng.pick(NAMES)
  const skill = rng.int(60, 92)
  return {
    text: `You hired ${name}, a former endowment portfolio manager, as your family office's chief investment officer for ${fmtMoney(CIO_SALARY)} a year plus a bonus when they beat the market.`,
    tone: 'good',
    apply: (g) => void (ensure(g).cio = { name, skill, salary: CIO_SALARY, since: g.character.age }),
  }
}

export function fireCio(s: GameState): Outcome | null {
  const c = wealthOf(s).cio
  if (!c) return null
  const run = wealthOf(s)
    .slices.filter((x) => x.firm === 'cio')
    .reduce((sum, x) => sum + x.balance, 0)
  return {
    text: `You let ${c.name} go.${run ? ` The ${fmtMoney(run)} they ran came back to your bank.` : ''}`,
    tone: 'neutral',
    money: run,
    apply: (g) => {
      const ww = ensure(g)
      delete ww.cio
      ww.slices = ww.slices.filter((x) => x.firm !== 'cio')
    },
  }
}

/**
 * A year for every slice, after the market moved. Stock slices mark their real holdings; alternatives
 * earn a premium over a muted market with their own swings. Skill above 50 adds a little; fees come out.
 * Returns what the CIO cost, for the books.
 */
export function wealthTick(s: GameState, rng: Rng): number {
  const w = s.wealth
  if (!w || (!w.slices.length && !w.cio)) return 0
  const market = s.stocks.change + 0.015
  w.bench = [...w.bench, market].slice(-10)
  let cioCost = 0
  const lines: string[] = []
  for (const x of w.slices) {
    const before = x.balance
    if (before <= 0) continue
    let gross: number
    if (x.mandate === 'alternatives') {
      const r = 0.6 * s.stocks.change + 0.035 + (x.skill - 50) / 600 + rng.float(-0.06, 0.06)
      gross = before * (1 + r)
    } else {
      const held = Object.entries(x.positions ?? {})
      const stocks = held.reduce((sum, [t, n]) => sum + n * (stockOf(s, t)?.price ?? 0), 0)
      const divs = held.reduce((sum, [t, n]) => sum + n * (stockOf(s, t)?.price ?? 0) * (stockOf(s, t)?.dividend ?? 0), 0)
      const bonds = (x.bonds ?? 0) * (1 + s.stocks.rate + (x.mandate === 'conservative' ? 0.005 : 0))
      gross = stocks + divs + bonds
    }
    const f = firmOf(x.firm)
    const fee = x.firm === 'cio' ? 0 : feeOn(f, gross, x.mandate)
    const net = Math.max(0, gross - fee)
    const r = net / before - 1
    x.fee = fee
    x.history = [...x.history, Math.round(r * 1000) / 1000].slice(-10)
    invest(s, x, net, x.history.length)
    lines.push(`${f.name} ${(r * 100).toFixed(1)}%`)
  }
  if (w.cio) {
    // A bonus of 10% of what the in-house slices beat the market by, capped at three salaries.
    const run = w.slices.filter((x) => x.firm === 'cio')
    const beat = run.reduce((sum, x) => sum + x.balance * ((x.history[x.history.length - 1] ?? 0) - market), 0)
    cioCost = w.cio.salary + Math.round(clamp(beat * 0.1, 0, w.cio.salary * 3))
  }
  if (lines.length) addLog(s, `Your wealth managers' year (the market did ${(market * 100).toFixed(1)}%): ${lines.join(', ')}.`, 'neutral')
  if (w.cio) cioRebalance(s, rng)
  return cioCost
}

type Bucket = 'main' | 'inhouse' | 'outside'
const bucketOf = (x: Slice): Bucket => (x.firm === 'cio' ? 'inhouse' : 'outside')

/** Where each part of the money sits now, and where the CIO's policy wants it. */
export function cioMix(s: GameState) {
  const w = wealthOf(s)
  const p = policyOf(s)
  const main = mainUnderCio(s) ? s.managed.balance : 0
  const inhouse = w.slices.filter((x) => x.firm === 'cio').reduce((a, x) => a + x.balance, 0)
  const outside = w.slices.filter((x) => x.firm !== 'cio').reduce((a, x) => a + x.balance, 0)
  const total = main + inhouse + outside
  const has = { main: mainUnderCio(s), inhouse: w.slices.some((x) => x.firm === 'cio'), outside: w.slices.some((x) => x.firm !== 'cio') }
  // A bucket with no account yet can't take money: its share stays where it is.
  let tIn = has.inhouse ? p.inhouse : 0
  let tOut = has.outside ? Math.max(0, 1 - p.main - p.inhouse) : 0
  let tMain = has.main ? 1 - tIn - tOut : 0
  const sum = tIn + tOut + tMain
  if (sum > 0) {
    tIn /= sum
    tOut /= sum
    tMain /= sum
  }
  return { total, now: { main, inhouse, outside }, target: { main: total * tMain, inhouse: total * tIn, outside: total * tOut } }
}

/**
 * The CIO's yearly review: pull money from outside managers who've trailed the market for three
 * years (a better CIO spots them more reliably), then move money back to the target mix.
 */
export function cioRebalance(s: GameState, rng: Rng) {
  const w = s.wealth
  if (!w?.cio) return
  const p = (w.policy ??= policyOf(s))
  const notes: string[] = []
  if (p.cut) {
    for (const x of [...w.slices]) {
      if (x.firm === 'cio' || x.history.length < 3) continue
      const r = record(s, x)
      if (r.mine >= r.bench - 0.02 || !rng.chance(0.4 + w.cio.skill / 170)) continue
      const best = w.slices.filter((y) => y.id !== x.id && y.firm !== 'cio').sort((a, b) => record(s, b).mine - record(s, a).mine)[0]
      const to = best && record(s, best).mine >= record(s, best).bench - 0.02 ? best.id : mainUnderCio(s) ? MAIN : best?.id
      if (!to) continue
      const o = moveBetween(s, x.id, to, x.balance)
      if (!o) continue
      o.apply?.(s)
      notes.push(`pulled ${fmtMoney(x.balance)} from ${x.manager} at ${firmOf(x.firm).name}, who trailed the market by ${((r.bench - r.mine) * 100).toFixed(1)} points a year`)
    }
  }
  for (let i = 0; i < 4; i++) {
    const m = cioMix(s)
    if (m.total <= 0) break
    const gap = (k: Bucket) => m.now[k] - m.target[k]
    const keys: Bucket[] = ['main', 'inhouse', 'outside']
    const over = keys.sort((a, b) => gap(b) - gap(a))[0]
    const under = [...keys].sort((a, b) => gap(a) - gap(b))[0]
    const amount = Math.min(gap(over), -gap(under))
    if (amount < m.total * 0.03) break
    const pick = (k: Bucket, biggest: boolean) => {
      if (k === 'main') return MAIN
      const xs = wealthOf(s).slices.filter((x) => bucketOf(x) === k)
      return (biggest ? xs.sort((a, b) => b.balance - a.balance) : xs.sort((a, b) => record(s, b).mine - record(s, a).mine))[0]?.id
    }
    const from = pick(over, true)
    const to = pick(under, false)
    if (!from || !to) break
    const o = moveBetween(s, from, to, amount)
    if (!o) break
    o.apply?.(s)
    notes.push(`moved ${fmtMoney(amount)} from ${LABEL[over]} to ${LABEL[under]}`)
  }
  if (notes.length) addLog(s, `Your CIO, ${w.cio.name}, reviewed the family's money: ${notes.join('; ')}.`, 'neutral')
}
const LABEL: Record<Bucket, string> = { main: 'your main account', inhouse: 'the in-house fund', outside: 'outside managers' }

export function setPolicy(s: GameState, policy: CioPolicy): Outcome | null {
  if (!wealthOf(s).cio) return null
  if (!POLICY_SHARES.includes(policy.main) || !POLICY_SHARES.includes(policy.inhouse) || policy.main + policy.inhouse > 1.0001) return null
  return { text: '', apply: (g) => void (ensure(g).policy = { ...policy }) }
}

/** Splits every slice to an heir's share, for passing money down. */
export function scaleWealth(w: Wealth | undefined, k: number): Wealth | undefined {
  if (!w) return undefined
  const slices = w.slices
    .map((x) => ({
      ...x,
      balance: Math.round(x.balance * k),
      contributed: Math.round(x.contributed * k),
      bonds: x.bonds === undefined ? undefined : Math.round(x.bonds * k),
      positions: x.positions ? Object.fromEntries(Object.entries(x.positions).map(([t, n]) => [t, n * k])) : undefined,
    }))
    .filter((x) => x.balance > 0 && x.firm !== 'cio')
  return { ...w, slices, cio: undefined }
}

export type WealthAction =
  | { type: 'wealth_hire'; firm: string; mandate: Mandate; amount: number; fromMain?: boolean }
  | { type: 'wealth_add'; id: string; amount: number }
  | { type: 'wealth_take'; id: string; amount: number | 'all' }
  | { type: 'wealth_move'; from: string; to: string; amount: number }
  | { type: 'wealth_cio'; hire: boolean }
  | { type: 'wealth_fold'; id: string }
  | { type: 'wealth_policy'; policy: CioPolicy }

export const WEALTH_TYPES = ['wealth_hire', 'wealth_add', 'wealth_take', 'wealth_move', 'wealth_cio', 'wealth_fold', 'wealth_policy']

export function wealthAction(s: GameState, rng: Rng, a: WealthAction): Outcome | null {
  switch (a.type) {
    case 'wealth_hire':
      return hireWealth(s, rng, a.firm, a.mandate, a.amount, !!a.fromMain)
    case 'wealth_add':
      return addToSlice(s, a.id, a.amount)
    case 'wealth_take':
      return takeFromSlice(s, a.id, a.amount)
    case 'wealth_move':
      return moveBetween(s, a.from, a.to, a.amount)
    case 'wealth_cio':
      return a.hire ? hireCio(s, rng) : fireCio(s)
    case 'wealth_fold':
      return foldSlice(s, a.id)
    case 'wealth_policy':
      return setPolicy(s, a.policy)
  }
}

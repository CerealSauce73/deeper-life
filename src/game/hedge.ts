import { Rng } from './rng'
import type { Business, GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'
import { cashFor } from './divisions'

// A hedge fund run the way real ones are. You are the founder and chief investment officer (CIO):
// you pick the strategy, run your own book, and hand the rest of the money to portfolio managers
// (PMs), each with a book, a style, a staff of analysts and traders, and a cut of what they make.
// A head of risk enforces limits. The firm earns a management fee on what it manages and a
// performance fee on gains above the high-water mark. Investors pour in after good years and
// pull out after bad ones.

export type HfStyle = 'equity_ls' | 'macro' | 'quant' | 'credit' | 'event' | 'activist'
export type HfModel = 'single' | 'multi'
export type HfLeverage = 'low' | 'normal' | 'high' | 'max'
export type HfStop = 'none' | 'loose' | 'tight'

export interface StyleDef {
  label: string
  blurb: string
  /** How much of the stock market's move comes through. */
  beta: number
  /** Yearly swing, before leverage. */
  vol: number
  /** Return a top PM adds over the market, before leverage. */
  edge: number
  /** Money one book can run before the edge fades. */
  capacity: number
  /** Analysts and traders a book needs. */
  analysts: number
  traders: number
  /** Data and computers per book, a year. */
  tech: number
}

export const STYLES: Record<HfStyle, StyleDef> = {
  equity_ls: {
    label: 'Equity long/short',
    blurb: "Buy the stocks you like, short the ones you don't. Lives on stock picking.",
    beta: 0.35,
    vol: 0.09,
    edge: 0.1,
    capacity: 1.5e9,
    analysts: 4,
    traders: 1,
    tech: 1e6,
  },
  macro: {
    label: 'Global macro',
    blurb: 'Bets on rates, currencies and countries. Big swings, little tie to stocks.',
    beta: 0.05,
    vol: 0.13,
    edge: 0.12,
    capacity: 6e9,
    analysts: 3,
    traders: 2,
    tech: 1.5e6,
  },
  quant: {
    label: 'Quant',
    blurb: 'Computer models trading thousands of positions. Steady, but data and computers are expensive.',
    beta: 0.05,
    vol: 0.06,
    edge: 0.09,
    capacity: 4e9,
    analysts: 6,
    traders: 1,
    tech: 12e6,
  },
  credit: {
    label: 'Credit',
    blurb: 'Bonds and loans, including distressed ones. Quiet until a crash.',
    beta: 0.25,
    vol: 0.06,
    edge: 0.07,
    capacity: 4e9,
    analysts: 4,
    traders: 2,
    tech: 1e6,
  },
  event: {
    label: 'Event-driven',
    blurb: 'Mergers, spinoffs and bankruptcies. Wins when deals close.',
    beta: 0.3,
    vol: 0.1,
    edge: 0.1,
    capacity: 2e9,
    analysts: 4,
    traders: 1,
    tech: 1e6,
  },
  activist: {
    label: 'Activist',
    blurb: 'Buy big stakes and push boards for change. Slow, loud and tied to the market.',
    beta: 0.7,
    vol: 0.16,
    edge: 0.1,
    capacity: 8e9,
    analysts: 5,
    traders: 1,
    tech: 1e6,
  },
}
export const STYLE_IDS = Object.keys(STYLES) as HfStyle[]

export const MODELS: Record<HfModel, { label: string; blurb: string }> = {
  single: {
    label: 'Single strategy',
    blurb: 'You run the main book yourself. A few PMs can help, all in your style.',
  },
  multi: {
    label: 'Multi-manager platform',
    blurb: 'Many PMs in many styles, strict risk limits, and investors who may agree to pay all costs.',
  },
}

export const LEVERAGE: Record<HfLeverage, { label: string; times: number }> = {
  low: { label: 'Low (0.6x)', times: 0.6 },
  normal: { label: 'Normal (1x)', times: 1 },
  high: { label: 'High (1.5x)', times: 1.5 },
  max: { label: 'Very high (2.2x)', times: 2.2 },
}

/** Drawdown from a book's peak that halves its money, and the one that stops it out. */
export const STOPS: Record<HfStop, { label: string; cut: number; fire: number }> = {
  none: { label: 'No hard stops', cut: 1, fire: 1 },
  loose: { label: 'Loose: cut at -10%, stop at -20%', cut: 0.1, fire: 0.2 },
  tight: { label: 'Tight: cut at -5%, stop at -7.5%', cut: 0.05, fire: 0.075 },
}

export const MGMT_FEES = [0.01, 0.015, 0.02]
export const PERF_FEES = [0.1, 0.15, 0.2, 0.25, 0.3]
export const LOCKUPS = [0, 1, 3]
const CASH_RATE = 0.04
const MIN_BOOK = 25_000_000
const ANALYST_PAY = 250_000
const TRADER_PAY = 220_000
const OPS_PAY = 160_000
const RISK_PAY = 200_000

export interface Pm {
  id: string
  name: string
  style: HfStyle
  /** True talent, 0-100. You only see results. */
  skill: number
  capital: number
  /** Share of the book's profit paid to the PM. */
  payout: number
  analysts: number
  traders: number
  /** Calendar year hired. */
  since: number
  /** Yearly returns of the book, newest last. */
  record: number[]
  /** Growth of $1 since the book started, and its best level, for drawdowns. */
  index: number
  peak: number
  /** Losses the PM has to earn back before being paid again. */
  deficit: number
  lastPnl: number
  lastPay: number
  from?: string
  /** Your own book (or the CIO's, once you hire a CEO). */
  self?: boolean
  /** Lost half its money to a risk cut this year. */
  cut?: boolean
}

export interface HfCandidate {
  name: string
  style: HfStyle
  skill: number
  /** Average yearly return at their last job, as they tell it. */
  shown: number
  years: number
  payout: number
  /** First-year pay they want guaranteed. */
  guarantee: number
  wants: number
  from: string
}

export interface HfYear {
  year: number
  gross: number
  net: number
  market: number
  peers: number
  aum: number
  flows: number
  fees: number
  payouts: number
}

export interface HedgeFund {
  model: HfModel
  strategy: HfStyle
  pms: Pm[]
  candidates: HfCandidate[]
  risk?: { name: string; skill: number; salary: number }
  leverage: HfLeverage
  stop: HfStop
  mgmt: number
  perf: number
  /** Investors pay every cost (PM payouts, staff, data) on top of the performance fee. Only the best funds get away with it. */
  passThrough: boolean
  lockup: number
  /** Everything the fund manages, your own money included. */
  aum: number
  /** Your own money in the fund. It pays no fees. */
  own: number
  /** Value of one unit for outside investors, and its best level. */
  nav: number
  hwm: number
  /** Returned all outside money: a family office that manages only yours. */
  familyOffice?: boolean
  /** Let the CIO office allocate money and hire and fire PMs. */
  auto: boolean
  history: HfYear[]
  lastRaise?: number
  /** This year's costs, filled in by hedgeYear for the books. */
  costs: { payroll: number; payouts: number; tech: number }
}

const year = (s: GameState) => s.character.birthYear + s.character.age
const FUND_UNIT = 20_000_000
export const isHedge = (b: Business) => b.type === 'hedge_fund'
export const outside = (h: HedgeFund) => Math.max(0, h.aum - h.own)
export const allocated = (h: HedgeFund) => h.pms.reduce((sum, p) => sum + p.capital, 0)
export const unallocated = (h: HedgeFund) => Math.max(0, h.aum - allocated(h))
export const bookCapacity = (h: HedgeFund) => h.pms.reduce((sum, p) => sum + STYLES[p.style].capacity, 0)
export const drawdown = (h: HedgeFund) => (h.hwm > 0 ? Math.max(0, 1 - h.nav / h.hwm) : 0)
export const pmDrawdown = (p: Pm) => (p.peak > 0 ? Math.max(0, 1 - p.index / p.peak) : 0)
export const avgReturn = (r: number[], n = 3) => {
  const xs = r.slice(-n)
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0
}

// ---------- Names ----------

const FIRST = [
  'Adam',
  'Bea',
  'Chen',
  'Dmitri',
  'Elif',
  'Farah',
  'Gus',
  'Hana',
  'Ivan',
  'Jae',
  'Kara',
  'Luis',
  'Maya',
  'Nikhil',
  'Olu',
  'Petra',
  'Quinn',
  'Rohan',
  'Sofia',
  'Tariq',
  'Uma',
  'Viktor',
  'Wen',
  'Yara',
  'Zane',
]
const LAST = [
  'Abrams',
  'Bhatt',
  'Calloway',
  'Dimas',
  'Eriksen',
  'Fong',
  'Garber',
  'Holt',
  'Iqbal',
  'Jensen',
  'Kaplan',
  'Lowry',
  'Mendes',
  'Nakamura',
  'Osei',
  'Pryce',
  'Rahman',
  'Sato',
  'Tovar',
  'Ueda',
  'Varga',
  'Whelan',
  'Xu',
  'Yilmaz',
  'Zeller',
]
/** Where PMs come from. Real firms, made-up people. */
const FROM = [
  'Millennium',
  'Citadel',
  'Point72',
  'Balyasny',
  'D. E. Shaw',
  'Two Sigma',
  'a Goldman Sachs trading desk',
  'a JPMorgan prop desk',
  'Fidelity',
  'a long-only mutual fund',
  'Elliott',
  'Bridgewater',
  'a rival multi-manager',
  'a family office',
]
const pmName = (rng: Rng) => `${rng.pick(FIRST)} ${rng.pick(LAST)}`

/** What a PM of this skill gets elsewhere. */
export const marketPayout = (skill: number) => Math.min(0.25, Math.max(0.1, 0.1 + (skill - 45) / 360))

function newCandidates(h: HedgeFund, rng: Rng): HfCandidate[] {
  const out: HfCandidate[] = []
  for (let i = 0; i < 4; i++) {
    const style = h.model === 'single' && rng.chance(0.75) ? h.strategy : rng.pick(STYLE_IDS)
    const skill = clamp(rng.float(30, 85) + rng.float(-8, 8), 15, 95)
    const st = STYLES[style]
    const years = rng.int(3, 12)
    // What they made at their last job: real skill plus a lot of luck.
    const shown = st.edge * ((skill - 45) / 55) + rng.float(-0.05, 0.06) + 0.04
    const payout = Math.round(marketPayout(skill) * 100) / 100
    const wants = Math.round(Math.min(st.capacity, 1e8 + (skill / 100) * st.capacity * rng.float(0.3, 0.8)) / 1e6) * 1e6
    const guarantee = skill >= 70 ? Math.round((wants * Math.max(0.03, shown) * payout) / 1e5) * 1e5 : 0
    out.push({
      name: pmName(rng),
      style,
      skill,
      shown: Math.round(shown * 1000) / 1000,
      years,
      payout,
      guarantee,
      wants,
      from: rng.pick(FROM),
    })
  }
  return out
}

/** A book for a PM with the given style and skill. */
function newPm(s: GameState, _h: HedgeFund, rng: Rng, o: Partial<Pm> & { style: HfStyle; skill: number }, size = STYLES[o.style].capacity / 2): Pm {
  const st = STYLES[o.style]
  const fit = Math.sqrt(Math.min(1, size / st.capacity))
  return {
    id: newId(s, 'pm'),
    name: o.name ?? pmName(rng),
    capital: 0,
    payout: marketPayout(o.skill),
    analysts: Math.max(1, Math.round(st.analysts * fit)),
    traders: Math.max(size >= 2e8 ? 1 : 0, Math.round(st.traders * fit)),
    since: year(s),
    record: [],
    index: 1,
    peak: 1,
    deficit: 0,
    lastPnl: 0,
    lastPay: 0,
    ...o,
  }
}

// ---------- Setup and old saves ----------

/** Sets up the fund the first time it's needed. Old saves with one big blob of money get a few PMs so the money has somewhere to go. */
export function hedgeOf(s: GameState, b: Business, rng?: Rng): HedgeFund {
  if (b.hedge) return b.hedge
  const aum = Math.round(b.scale * FUND_UNIT)
  const h: HedgeFund = {
    model: aum > 3e9 ? 'multi' : 'single',
    strategy: 'equity_ls',
    pms: [],
    candidates: [],
    leverage: 'normal',
    stop: 'loose',
    mgmt: 0.02,
    perf: 0.2,
    passThrough: false,
    lockup: 1,
    aum,
    own: 0,
    nav: 100,
    hwm: 100,
    auto: true,
    history: [],
    costs: { payroll: 0, payouts: 0, tech: 0 },
  }
  b.hedge = h
  const r = rng ?? new Rng(7919 + b.id.length * 31 + b.founded)
  h.pms.push(
    newPm(
      s,
      h,
      r,
      {
        name: 'Your book',
        style: h.strategy,
        skill: 55,
        self: true,
        payout: 0,
      },
      Math.min(aum, 1.5e9),
    ),
  )
  // Old big funds: hire enough PMs to run the money.
  const extra = Math.max(0, Math.ceil(aum / 1.5e9) - 1)
  for (let i = 0; i < Math.min(40, extra); i++) {
    const style = h.model === 'single' ? h.strategy : STYLE_IDS[i % STYLE_IDS.length]
    h.pms.push(
      newPm(s, h, r, {
        style,
        skill: 50 + ((i * 7) % 20),
        from: FROM[i % FROM.length],
      }),
    )
  }
  allocate(h)
  h.candidates = newCandidates(h, r)
  return h
}

/** Spreads the money over the books by capacity and recent results, keeping 5% in cash. */
export function allocate(h: HedgeFund) {
  const want = h.pms.map((p) => {
    const w = Math.max(0.3, Math.min(2, 1 + avgReturn(p.record) * 5 - pmDrawdown(p) * 3))
    return STYLES[p.style].capacity * w
  })
  const total = want.reduce((a, b) => a + b, 0)
  if (!total) return
  const deploy = Math.min(h.aum * 0.95, total)
  h.pms.forEach((p, i) => (p.capital = Math.round((want[i] * deploy) / total)))
}

/** If the fund shrank, every book shrinks with it. */
function fitBooks(h: HedgeFund) {
  const a = allocated(h)
  if (a <= h.aum || a <= 0) return
  const k = h.aum / a
  for (const p of h.pms) p.capital = Math.round(p.capital * k)
}

// ---------- Staff and costs ----------

export const investStaff = (h: HedgeFund) => h.pms.reduce((sum, p) => sum + (p.self ? 0 : 1) + p.analysts + p.traders, 0)
export const opsStaff = (h: HedgeFund) => 1 + Math.ceil(investStaff(h) * 0.3)
export const riskStaff = (h: HedgeFund) => (h.risk ? 1 + Math.ceil(h.pms.length / 4) : 0)
export const hedgeStaff = (h: HedgeFund) => investStaff(h) + opsStaff(h) + riskStaff(h)
export const pmBase = (p: Pm) => (p.self ? 0 : Math.round(Math.min(2_000_000, 400_000 + p.capital * 0.0005)))
export const riskSalary = (skill: number) => Math.round((800_000 + skill * 30_000) / 10_000) * 10_000

export function payroll(h: HedgeFund): number {
  return h.pms.reduce((sum, p) => sum + pmBase(p) + p.analysts * ANALYST_PAY + p.traders * TRADER_PAY, 0) + opsStaff(h) * OPS_PAY + (h.risk ? h.risk.salary + (riskStaff(h) - 1) * RISK_PAY : 0)
}
export const techCost = (h: HedgeFund) => 200_000 + h.pms.reduce((sum, p) => sum + STYLES[p.style].tech * Math.max(0.1, Math.min(2, p.capital / STYLES[p.style].capacity)), 0)

/** The analysts and traders a book of this size needs: a small book runs on a skeleton crew. */
export function needs(p: Pm): { analysts: number; traders: number } {
  const st = STYLES[p.style]
  const fit = Math.sqrt(Math.min(1, Math.max(0, p.capital) / st.capacity))
  return {
    analysts: Math.max(1, Math.round(st.analysts * fit)),
    traders: p.capital >= 2e8 ? Math.max(1, Math.round(st.traders * fit)) : 0,
  }
}

// ---------- The year ----------

/** Roughly bell-shaped noise with a spread of about 1. */
const noise = (rng: Rng) => (rng.next() + rng.next() + rng.next() - 1.5) * 2

/** Whether the risk team actually enforces the limits this year. */
const enforced = (h: HedgeFund, rng: Rng) => rng.chance(h.risk ? 0.6 + h.risk.skill / 250 : 0.35)

/** A book's return for the year, before the PM's cut. */
function bookReturn(h: HedgeFund, p: Pm, market: number, cio: number, rng: Rng, enforce: boolean): number {
  const st = STYLES[p.style]
  const lev = LEVERAGE[h.leverage].times
  let edge = st.edge * ((p.skill - 45) / 55) + (cio - 50) / 2000
  // Analysts find the ideas; a thin team misses them, a big one finds a few more.
  const need = needs(p)
  const team = p.analysts / need.analysts
  edge *= Math.min(1.3, 0.6 + 0.4 * Math.min(1, team) + 0.05 * Math.max(0, p.analysts - need.analysts))
  if (edge > 0 && p.capital > st.capacity) edge *= Math.sqrt(st.capacity / p.capital)
  // Without traders, every trade costs a bit more.
  const slippage = need.traders ? 0.006 * Math.max(0, 1 - p.traders / need.traders) : 0
  let r = lev * (edge + st.beta * market + st.vol * noise(rng)) - slippage
  // Blowups: a crowded trade goes wrong. More leverage, more often; a good risk head sees it coming.
  const tail = 0.02 * lev * lev * (1 - (h.risk?.skill ?? 0) / 150) * (h.stop === 'none' ? 1.5 : 1)
  if (rng.chance(tail)) r -= st.vol * lev * rng.float(2, 4)
  // A stop that's enforced closes the book before it loses much more.
  if (enforce && h.stop !== 'none') r = Math.max(r, -STOPS[h.stop].fire * 1.3)
  return r
}

export interface HedgeResult {
  revenue: number
  /** Share of the firm's other costs (rent, benefits, execs) that investors or your own money pay back. */
  costShare: number
  ownShare: number
  payroll: number
  payouts: number
  tech: number
}

/** Runs the fund's year. Returns the firm's revenue and costs. */
export function hedgeYear(s: GameState, b: Business, rng: Rng, cioSkill: number): HedgeResult {
  const h = hedgeOf(s, b, rng)
  const market = s.stocks.change
  const enforce = enforced(h, rng)
  const self = h.pms.find((p) => p.self)
  if (self) {
    self.skill = clamp(cioSkill, 5, 100)
    self.style = h.strategy
    self.name = b.ceo ? 'Your book' : 'CIO book'
  }
  fitBooks(h)
  const start = h.aum
  let pnl = unallocated(h) * CASH_RATE
  let payouts = 0
  for (const p of h.pms) {
    // A good head of data and technology sharpens every book a little.
    const r = bookReturn(h, p, market, cioSkill + (b.execs.cto?.skill ?? 0) / 4, rng, enforce)
    const made = p.capital * r
    pnl += made
    p.lastPnl = Math.round(made)
    p.record = [...p.record, Math.round(r * 1000) / 1000].slice(-8)
    p.index *= 1 + r
    p.peak = Math.max(p.peak, p.index)
    p.cut = false
    // PMs are paid a cut of profit above any losses they still owe back.
    p.lastPay = 0
    if (made < 0) p.deficit += -made
    else if (!p.self) {
      const net = made - p.deficit
      p.deficit = Math.max(0, p.deficit - made)
      if (net > 0) p.lastPay = Math.round(net * p.payout)
    }
    payouts += p.lastPay
  }
  const pay = payroll(h)
  const tech = techCost(h)
  const gross = start > 0 ? pnl / start : 0
  const costs = pay + payouts + tech

  // Fees come from outside money only. With pass-through, investors also pay every cost.
  const fee = outside(h)
  // Your own money pays no fees but does pay its share of the running costs, like a real founder's.
  const ownShare = start > 0 ? Math.min(1, h.own / start) : 0
  const passed = h.passThrough && !h.familyOffice ? costs : costs * ownShare
  const mgmt = h.familyOffice || h.passThrough ? 0 : fee * h.mgmt
  // Outside investors' return before the performance fee.
  const pre = fee > 0 ? (gross * fee - mgmt - (h.passThrough && !h.familyOffice ? costs * (fee / start) : 0)) / fee : gross
  const base = Math.max(h.hwm, h.nav)
  const navPre = h.nav * (1 + pre)
  const perfRate = h.familyOffice ? 0 : h.perf
  const perf = navPre > base ? ((navPre - base) / h.nav) * fee * perfRate : 0
  const net = fee > 0 ? pre - perf / fee : pre
  h.nav = Math.max(1, h.nav * (1 + net))
  h.hwm = Math.max(h.hwm, h.nav)
  h.own = Math.max(0, Math.round(h.own * (1 + gross) - costs * ownShare))
  const outsideAfter = Math.max(0, fee * (1 + net))

  // Investors compare you with other hedge funds.
  const peers = 0.45 * market + 0.025 + noise(rng) * 0.02
  const flows = h.familyOffice ? 0 : investorFlows(s, b, h, outsideAfter, net, peers, rng)
  h.aum = Math.max(0, Math.round(h.own + outsideAfter + flows))
  fitBooks(h)

  b.scale = Math.max(0.2, h.aum / FUND_UNIT)
  b.reputation = clamp(b.reputation + (net - peers) * 60 - (drawdown(h) > 0.2 ? 5 : 0))
  s.flags[`fund_return_${b.id}`] = Math.round(net * 1000) / 1000
  const revenue = Math.round(mgmt + perf + passed)
  h.history = [
    ...h.history,
    {
      year: year(s),
      gross: round3(gross),
      net: round3(net),
      market: round3(market),
      peers: round3(peers),
      aum: h.aum,
      flows: Math.round(flows),
      fees: revenue,
      payouts: Math.round(payouts),
    },
  ].slice(-10)
  h.costs = {
    payroll: Math.round(pay),
    payouts: Math.round(payouts),
    tech: Math.round(tech),
  }
  addLog(
    s,
    `${b.name} returned ${(net * 100).toFixed(1)}% after fees (${(gross * 100).toFixed(1)}% before) against ${(peers * 100).toFixed(1)}% for hedge funds and ${(market * 100).toFixed(1)}% for stocks.${flows > 1e6 ? ` Investors added ${fmtMoney(flows)}.` : flows < -1e6 ? ` Investors pulled ${fmtMoney(-flows)}.` : ''} It now manages ${fmtMoney(h.aum)}.`,
    net >= peers ? 'good' : 'bad',
  )

  afterYear(s, b, h, rng, enforce)
  return {
    revenue,
    costShare: h.passThrough && !h.familyOffice ? 1 : ownShare,
    ownShare,
    payroll: Math.round(pay),
    payouts: Math.round(payouts),
    tech: Math.round(tech),
  }
}

const round3 = (n: number) => Math.round(n * 1000) / 1000

/** Investors trust a pass-through fee only from a fund with a long, strong record. */
export function passThroughOk(b: Business, h: HedgeFund): boolean {
  const beat = h.history.slice(-5).reduce((sum, y) => sum + (y.net - y.peers), 0)
  return h.model === 'multi' && b.reputation >= 70 && h.history.length >= 5 && beat > 0.1
}

function investorFlows(s: GameState, b: Business, h: HedgeFund, money: number, net: number, peers: number, rng: Rng): number {
  if (money <= 0 && net <= 0) return 0
  const recent = h.history.slice(-2)
  const beat = net - peers
  const lagging = recent.length >= 1 && recent.every((y) => y.net < y.peers) && beat < 0
  const track = recent.length ? recent.reduce((sum, y) => sum + (y.net - y.peers), 0) / recent.length : 0
  let rate = beat * 2 + track * 1.5 + (b.reputation - 50) / 500
  // A head of investor relations keeps money coming in.
  rate += (b.execs.lead?.skill ?? 0) / 1000
  // Pricey fees put investors off unless you're worth it.
  rate -= (h.perf - 0.2) * 0.8 + (h.mgmt - 0.02) * 4
  if (h.passThrough && !passThroughOk(b, h)) rate -= 0.15
  let flow = 0
  if (rate > 0) {
    // New money needs books to go into: a fund too big for its PMs closes to new money.
    const room = Math.max(0, bookCapacity(h) * 1.3 - h.aum)
    flow = Math.min(money * Math.min(0.8, rate) + (h.aum < 2e8 ? 2e7 : 0), room)
  }
  // Bad years bring redemptions; a lockup slows them down.
  const dd = drawdown(h)
  if (net < -0.05 || lagging || dd > 0.15) {
    let out = 0.1 + Math.max(0, -net) * 1.5 + dd + (lagging ? 0.1 : 0)
    if (dd > 0.3) out += 0.3
    out *= h.lockup >= 3 ? 0.35 : h.lockup >= 1 ? 0.65 : 1
    if (h.lockup > 0) out = Math.min(out, 0.25 + (dd > 0.3 ? 0.25 : 0))
    out = Math.min(0.9, out * rng.float(0.8, 1.2))
    flow = -money * out
    if (out > 0.2) addLog(s, `Investors are leaving ${b.name}: ${Math.round(out * 100)}% of outside money asked to be paid back.`, 'bad')
  }
  return flow
}

/** Risk cuts, PMs leaving for rivals, hiring by the CIO office, and next year's candidates. */
function afterYear(s: GameState, b: Business, h: HedgeFund, rng: Rng, enforce: boolean) {
  const stop = STOPS[h.stop]
  for (const p of [...h.pms]) {
    if (p.self) continue
    const dd = pmDrawdown(p)
    if (h.stop !== 'none' && enforce && dd >= stop.fire) {
      addLog(s, `${b.name}'s risk team stopped out ${p.name} after a ${Math.round(dd * 100)}% drop. Their book was closed.`, 'bad')
      h.pms = h.pms.filter((x) => x !== p)
      continue
    }
    if (h.stop !== 'none' && enforce && dd >= stop.cut && !p.cut) {
      p.capital = Math.round(p.capital / 2)
      p.cut = true
    }
    // Stars who are underpaid get poached.
    if (avgReturn(p.record) > 0.1 && p.payout < marketPayout(p.skill) + 0.03 && rng.chance(0.15)) {
      addLog(s, `${p.name}, one of ${b.name}'s best PMs, left for ${rng.pick(FROM.slice(0, 6))} for a bigger cut.`, 'bad')
      h.pms = h.pms.filter((x) => x !== p)
    }
  }
  if (h.auto || !b.ceo) autoRun(s, h, rng)
  h.candidates = newCandidates(h, rng)
}

/** The CIO office's habits: fire chronic losers, hire when money sits idle, rebalance. */
function autoRun(s: GameState, h: HedgeFund, rng: Rng) {
  h.pms = h.pms.filter((p) => p.self || p.record.length < 3 || avgReturn(p.record) > -0.03)
  let room = h.aum * 0.95 - bookCapacity(h)
  const pool = [...h.candidates].sort((a, b) => b.shown - a.shown)
  while (room > MIN_BOOK * 4 && pool.length) {
    const c = pool.shift()!
    if (c.shown < 0.06) break
    h.pms.push(
      newPm(
        s,
        h,
        rng,
        {
          name: c.name,
          style: c.style,
          skill: c.skill,
          payout: c.payout,
          from: c.from,
        },
        c.wants,
      ),
    )
    room -= STYLES[c.style].capacity
  }
  allocate(h)
  // Staff each book for its size.
  for (const p of h.pms) Object.assign(p, needs(p))
}

/** Charges the fund's other running costs to whoever pays costs: your own money, and with pass-through, investors too. */
export function chargeCosts(b: Business, r: HedgeResult, other: number): number {
  const h = b.hedge
  if (!h || other <= 0 || r.costShare <= 0) return 0
  const paid = Math.round(other * r.costShare)
  const mine = Math.min(h.own, Math.round(other * r.ownShare))
  h.own -= mine
  h.aum = Math.max(0, h.aum - paid)
  return paid
}

/** Your own money in the fund, across all your funds. */
export const hedgeOwnValue = (s: GameState) => s.businesses.reduce((sum, b) => sum + (b.hedge?.own ?? 0), 0)

/** When the fund closes or is sold, your own money comes back to you. */
export function releaseOwn(s: GameState, b: Business) {
  const own = b.hedge?.own ?? 0
  if (!own) return
  s.money += own
  b.hedge!.aum = Math.max(0, b.hedge!.aum - own)
  b.hedge!.own = 0
}

// ---------- Actions ----------

export type HfOp =
  | { op: 'strategy'; style: HfStyle }
  | { op: 'model'; model: HfModel }
  | {
      op: 'fees'
      mgmt: number
      perf: number
      passThrough: boolean
      lockup: number
    }
  | { op: 'limits'; leverage: HfLeverage; stop: HfStop }
  | { op: 'risk_hire' }
  | { op: 'risk_fire' }
  | { op: 'hire'; index: number }
  | { op: 'fire'; pmId: string }
  | { op: 'capital'; pmId: string; amount: number }
  | { op: 'team'; pmId: string; analysts: number; traders: number }
  | { op: 'payout'; pmId: string; payout: number }
  | { op: 'auto'; on: boolean }
  | { op: 'raise' }
  | { op: 'invest'; amount: number }
  | { op: 'withdraw'; amount: number }
  | { op: 'family_office'; on: boolean }

export function riskCandidate(b: Business, s: GameState) {
  // One candidate a year, the same until next year.
  const skill = 45 + ((year(s) * 37 + b.id.length * 11) % 50)
  return {
    name: `${FIRST[(year(s) + 3) % FIRST.length]} ${LAST[(year(s) * 7) % LAST.length]}`,
    skill,
    salary: riskSalary(skill),
  }
}

export function raiseProblem(s: GameState, b: Business, h: HedgeFund): string | null {
  if (!b.ceo) return 'Only the CEO can go out to investors'
  if (h.familyOffice) return 'A family office takes no outside money'
  if (h.lastRaise === year(s)) return 'You already met investors this year'
  if (bookCapacity(h) * 1.3 <= h.aum) return 'Hire more PMs first: the books are full'
  return null
}

const find = (h: HedgeFund, id: string) => h.pms.find((p) => p.id === id)

export function hedgeAction(s: GameState, rng: Rng, b: Business, a: HfOp): Outcome | null {
  const h = hedgeOf(s, b, rng)
  const id = b.id
  const on = (f: (h: HedgeFund, b: Business, st: GameState) => void) => (st: GameState) => {
    const bb = st.businesses.find((x) => x.id === id)
    if (bb?.hedge) f(bb.hedge, bb, st)
  }
  // The owner as chairman can still put money in or take it out.
  if (!b.ceo && a.op !== 'invest' && a.op !== 'withdraw') return null
  switch (a.op) {
    case 'strategy':
      if (!STYLES[a.style] || a.style === h.strategy) return null
      return {
        text: `${b.name} now runs ${STYLES[a.style].label.toLowerCase()} as its main strategy.`,
        tone: 'neutral',
        apply: on((h) => void (h.strategy = a.style)),
      }
    case 'model':
      if (!MODELS[a.model] || a.model === h.model) return null
      return {
        text: a.model === 'multi' ? `${b.name} is becoming a multi-manager platform: many PMs, many styles, strict risk limits.` : `${b.name} is going back to a single strategy run by you.`,
        tone: 'neutral',
        apply: on((h) => {
          h.model = a.model
          if (a.model === 'single') h.passThrough = false
          if (a.model === 'multi' && h.stop === 'none') h.stop = 'tight'
        }),
      }
    case 'fees': {
      if (!MGMT_FEES.includes(a.mgmt) || !PERF_FEES.includes(a.perf) || !LOCKUPS.includes(a.lockup)) return null
      if (a.passThrough && h.model !== 'multi') return null
      return {
        text: `${b.name}'s terms are now ${a.passThrough ? 'pass-through costs' : `${a.mgmt * 100}% a year`} and ${a.perf * 100}% of gains${a.lockup ? `, with a ${a.lockup}-year lockup` : ', with no lockup'}.`,
        tone: 'neutral',
        apply: on((h) =>
          Object.assign(h, {
            mgmt: a.mgmt,
            perf: a.perf,
            passThrough: a.passThrough,
            lockup: a.lockup,
          }),
        ),
      }
    }
    case 'limits':
      if (!LEVERAGE[a.leverage] || !STOPS[a.stop]) return null
      return {
        text: `${b.name} now runs ${LEVERAGE[a.leverage].label.toLowerCase()} leverage with ${STOPS[a.stop].label.toLowerCase()}.`,
        tone: 'neutral',
        apply: on((h) => Object.assign(h, { leverage: a.leverage, stop: a.stop })),
      }
    case 'risk_hire': {
      if (h.risk) return null
      const c = riskCandidate(b, s)
      return {
        text: `${b.name} hired ${c.name} as head of risk for ${fmtMoney(c.salary)} a year. Their record is ${c.skill >= 75 ? 'excellent' : c.skill >= 60 ? 'solid' : 'mixed'}.`,
        tone: 'good',
        apply: on((h) => void (h.risk = c)),
      }
    }
    case 'risk_fire':
      if (!h.risk) return null
      return {
        text: `${b.name} let ${h.risk.name}, its head of risk, go. Nobody is watching the limits closely now.`,
        tone: 'neutral',
        apply: on((h) => void delete h.risk),
      }
    case 'hire': {
      const c = h.candidates[a.index]
      if (!c) return null
      if (cashFor(s, b) < c.guarantee) return null
      return {
        text: `${b.name} hired ${c.name} from ${c.from} to run a ${STYLES[c.style].label.toLowerCase()} book for ${Math.round(c.payout * 100)}% of profits${c.guarantee ? `, with ${fmtMoney(c.guarantee)} guaranteed for the first year` : ''}.`,
        tone: 'good',
        apply: on((h, bb, st) => {
          const p = newPm(
            st,
            h,
            rng,
            {
              name: c.name,
              style: c.style,
              skill: c.skill,
              payout: c.payout,
              from: c.from,
            },
            c.wants,
          )
          p.capital = Math.min(c.wants, Math.round(unallocated(h)))
          h.pms.push(p)
          h.candidates = h.candidates.filter((x) => x !== c)
          bb.cash -= c.guarantee
        }),
      }
    }
    case 'fire': {
      const p = find(h, a.pmId)
      if (!p || p.self) return null
      return {
        text: `${b.name} closed ${p.name}'s book and let ${p.analysts + p.traders} analysts and traders go with them.`,
        tone: 'neutral',
        apply: on((h) => void (h.pms = h.pms.filter((x) => x.id !== a.pmId))),
      }
    }
    case 'capital': {
      const p = find(h, a.pmId)
      if (!p) return null
      const room = unallocated(h) + p.capital
      const amount = Math.max(0, Math.min(room, Math.round(a.amount)))
      if (amount === p.capital) return null
      return {
        text: `${p.name} now runs ${fmtMoney(amount)} at ${b.name}.`,
        tone: 'neutral',
        apply: on((h) => void (find(h, a.pmId)!.capital = amount)),
      }
    }
    case 'team': {
      const p = find(h, a.pmId)
      if (!p || a.analysts < 0 || a.traders < 0 || a.analysts > 20 || a.traders > 8) return null
      return {
        text: `${p.name}'s team is now ${a.analysts} analysts and ${a.traders} traders.`,
        tone: 'neutral',
        apply: on((h) =>
          Object.assign(find(h, a.pmId)!, {
            analysts: a.analysts,
            traders: a.traders,
          }),
        ),
      }
    }
    case 'payout': {
      const p = find(h, a.pmId)
      if (!p || p.self || a.payout < 0.05 || a.payout > 0.35) return null
      return {
        text: `${p.name} now keeps ${Math.round(a.payout * 100)}% of what their book makes.`,
        tone: 'neutral',
        apply: on((h) => void (find(h, a.pmId)!.payout = a.payout)),
      }
    }
    case 'auto':
      return {
        text: a.on ? `${b.name}'s CIO office will allocate money and hire and fire PMs.` : `You'll allocate money at ${b.name} yourself.`,
        tone: 'neutral',
        apply: on((h) => void (h.auto = a.on)),
      }
    case 'raise': {
      if (raiseProblem(s, b, h)) return null
      const record = h.history.slice(-3).reduce((sum, y) => sum + (y.net - y.peers), 0)
      const odds = Math.min(0.9, Math.max(0.1, 0.3 + (b.reputation - 50) / 150 + record * 3))
      const room = Math.max(0, bookCapacity(h) * 1.3 - h.aum)
      if (!rng.chance(odds))
        return {
          text: `You pitched pension funds and endowments for ${b.name}. They liked you but want to see another year of results.`,
          tone: 'bad',
          apply: on((h) => void (h.lastRaise = year(s))),
        }
      const amount = Math.round(Math.min(room, Math.max(2e7, outside(h) * rng.float(0.05, 0.2)) * (0.5 + b.reputation / 100)) / 1e6) * 1e6
      return {
        text: `Your roadshow worked: investors put ${fmtMoney(amount)} into ${b.name}.`,
        tone: 'good',
        apply: on((h) => {
          h.lastRaise = year(s)
          h.aum += amount
          if (h.auto) allocate(h)
        }),
      }
    }
    case 'invest': {
      const amount = Math.round(a.amount)
      if (amount <= 0 || s.money < amount) return null
      return {
        text: `You put ${fmtMoney(amount)} of your own money into ${b.name}. It pays no fees and rides with the fund.`,
        tone: 'neutral',
        money: -amount,
        apply: on((h) => {
          h.own += amount
          h.aum += amount
          if (h.auto) allocate(h)
        }),
      }
    }
    case 'withdraw': {
      const amount = Math.min(h.own, Math.round(a.amount))
      if (amount <= 0) return null
      return {
        text: `You took ${fmtMoney(amount)} of your own money out of ${b.name}.`,
        tone: 'neutral',
        money: amount,
        apply: on((h) => {
          h.own -= amount
          h.aum -= amount
          fitBooks(h)
        }),
      }
    }
    case 'family_office': {
      if (a.on === !!h.familyOffice) return null
      if (a.on) {
        const back = outside(h)
        return {
          text: `${b.name} returned ${fmtMoney(back)} to its investors and became a family office that manages only your money.`,
          tone: 'neutral',
          apply: on((h) => {
            h.familyOffice = true
            h.aum = h.own
            fitBooks(h)
          }),
        }
      }
      return {
        text: `${b.name} is open to outside investors again.`,
        tone: 'neutral',
        apply: on((h) => void (h.familyOffice = false)),
      }
    }
  }
}

import { contribute } from './accounting'
import { investorRep } from './business'
import { WORLD, worldRng, type Rng } from './rng'
import type { Business, GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'

// Private equity: raise funds from outside investors (LPs), buy companies with borrowed money,
// make them worth more, and sell them. The firm earns a yearly management fee on each fund and
// 20% of the profits (carried interest) once the fund's investors have their money back.
// Players can also invest in other firms' buyout funds as an LP.

export interface PeFund {
  id: string
  name: string
  size: number
  /** Calendar year the fund closed. */
  vintage: number
  /** Money put into deals so far. */
  called: number
  /** Money paid back to the fund's investors. */
  distributed: number
  /** Profit and loss on deals that have been sold or gone bust. */
  gain: number
  carryPaid: number
  closed?: boolean
}

export type DealPlan = 'grow' | 'lean' | 'hold'
export type Leverage = 'low' | 'mid' | 'high'

export interface PeDeal {
  id: string
  name: string
  sector: string
  fundId: string
  ebitda: number
  /** Price paid for the whole company. */
  price: number
  debt: number
  /** Fund money put in. */
  equity: number
  /** Cash already sent back to the fund by recaps and share sales. */
  returned: number
  /** Share of the company the fund still holds. Missing means all of it. */
  held?: number
  /** Listed on the stock market after an IPO; the fund sells down over a few years. */
  listed?: boolean
  bought: number
  /** What buyers pay per dollar of yearly earnings (EBITDA). */
  multiple: number
  plan: DealPlan
}

export interface PeTarget {
  name: string
  sector: string
  ebitda: number
  multiple: number
}

export interface PeFirm {
  funds: PeFund[]
  deals: PeDeal[]
  pipeline: PeTarget[]
  exits: { name: string; moic: number; year: number }[]
  /** Carry and the firm's own share of exits since last Age Up, counted as revenue then. */
  pending: number
  /** Last fundraising try, so it's once a year. */
  lastRaise?: number
}

export const LEVERAGE: Record<Leverage, { label: string; times: number }> = {
  low: { label: 'Light debt (3x)', times: 3 },
  mid: { label: 'Normal debt (5x)', times: 5 },
  high: { label: 'Heavy debt (6.5x)', times: 6.5 },
}

export const PLANS: Record<DealPlan, { label: string; blurb: string }> = {
  grow: { label: 'Grow it', blurb: 'Invest in new products and buy smaller rivals. Earnings grow faster but less cash pays down debt.' },
  lean: { label: 'Cut costs', blurb: 'Layoffs and tighter budgets. Earnings jump at first, then growth slows. Bad press.' },
  hold: { label: 'Steady', blurb: 'Leave management to it and pay down debt.' },
}

const RATE = 0.08
/** Fund investors get 8% a year before the firm earns any carry. */
export const HURDLE = 0.08
/** The firm puts in 2% of every fund itself. */
export const GP_COMMIT = 0.02
const FUND_LIFE = 10
const INVEST_YEARS = 5
const FIRST_FUND = 100_000_000
const MAX_FUND = 30_000_000_000

const year = (s: GameState) => s.character.birthYear + s.character.age
export const isPe = (b: Business) => b.type === 'private_equity'
export const peOf = (b: Business): PeFirm => (b.pe ??= { funds: [], deals: [], pipeline: [], exits: [], pending: 0 })

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX']
export const numeral = (n: number) => ROMAN[n - 1] ?? String(n)

export const dealValue = (d: PeDeal) => Math.max(0, Math.round((d.ebitda * d.multiple - d.debt) * (d.held ?? 1)))
export const dryPowder = (f: PeFund) => Math.max(0, f.size - f.called)
const fundDeals = (pe: PeFirm, f: PeFund) => pe.deals.filter((d) => d.fundId === f.id)
/** Fund value so far per dollar put in: paid back plus what's still held. */
export function moic(pe: PeFirm, f: PeFund): number {
  if (!f.called) return 1
  return (f.distributed + fundDeals(pe, f).reduce((sum, d) => sum + dealValue(d), 0)) / f.called
}
export const aum = (b: Business) => peOf(b).funds.filter((f) => !f.closed).reduce((sum, f) => sum + f.size, 0)
/** The fund new deals come out of: the newest one still investing. */
export const activeFund = (s: GameState, pe: PeFirm) => [...pe.funds].reverse().find((f) => !f.closed && year(s) - f.vintage < INVEST_YEARS && dryPowder(f) > 0)

// ---------- Fundraising ----------

/** What investors judge you on: funds old enough to show results, or the latest one if none are. */
export function trackRecord(s: GameState, b: Business): number | null {
  const pe = peOf(b)
  if (!pe.funds.length) return null
  const seasoned = pe.funds.filter((f) => year(s) - f.vintage >= 4 && f.called > 0)
  const judged = seasoned.length ? seasoned.slice(-3) : pe.funds.slice(-1)
  const called = judged.reduce((sum, f) => sum + f.called, 0)
  return called ? judged.reduce((sum, f) => sum + moic(pe, f) * f.called, 0) / called : 1
}

export function nextFundSize(s: GameState, b: Business): number {
  const pe = peOf(b)
  const last = pe.funds[pe.funds.length - 1]
  if (!last) return FIRST_FUND
  const m = trackRecord(s, b) ?? 1
  const grow = m >= 2 ? 2.5 : m >= 1.6 ? 1.8 : m >= 1.25 ? 1.3 : m >= 1 ? 0.9 : 0.5
  return Math.min(MAX_FUND, Math.round((last.size * grow) / 1e6) * 1e6)
}

export function raiseProblem(s: GameState, b: Business): string | null {
  if (!b.ceo) return 'Only the CEO can raise a fund'
  const pe = peOf(b)
  if (pe.lastRaise === year(s)) return 'You already went out to investors this year'
  const last = pe.funds[pe.funds.length - 1]
  if (last && last.called / last.size < 0.7 && year(s) - last.vintage < INVEST_YEARS) return `Put at least 70% of ${last.name} to work first`
  const commit = Math.round(nextFundSize(s, b) * GP_COMMIT)
  if (Math.max(0, b.cash) + Math.max(0, s.money) < commit) return `The firm (or you) must put in ${fmtMoney(commit)}, 2% of the fund`
  return null
}

export function raiseOdds(s: GameState, b: Business, skill: number): number {
  // First-time funds are a hard sell, but LPs like backing new managers with a good story.
  const m = trackRecord(s, b)
  const record = m === null ? 0.1 : (m - 1.2) * 0.4
  return Math.max(0.1, Math.min(0.92, 0.35 + (skill - 50) / 150 + (investorRep(s) - 50) / 200 + (b.reputation - 50) / 250 + record))
}

export function raiseFund(s: GameState, rng: Rng, id: string, skill: number): Outcome | null {
  const b = s.businesses.find((x) => x.id === id && isPe(x))
  if (!b || raiseProblem(s, b)) return null
  const pe = peOf(b)
  const size = nextFundSize(s, b)
  const name = `${b.name} Fund ${numeral(pe.funds.length + 1)}`
  if (!rng.chance(raiseOdds(s, b, skill))) {
    return { text: `You pitched ${name} to pension funds and endowments. Not enough of them signed up, so the fund didn't close.`, tone: 'bad', stats: { happiness: -4 }, apply: (st) => void (peOf(st.businesses.find((x) => x.id === id)!).lastRaise = year(st)) }
  }
  const commit = Math.round(size * GP_COMMIT)
  // When the firm is short, you put the rest of the 2% in yourself.
  const fromYou = Math.max(0, commit - Math.max(0, b.cash))
  return {
    text: `${name} closed at ${fmtMoney(size)}. The firm put in ${fmtMoney(commit)}${fromYou ? `, ${fmtMoney(fromYou)} of it from your own pocket,` : ''} and earns 2% a year on the fund while it invests.`,
    tone: 'good',
    stats: { happiness: 8 },
    money: -fromYou,
    apply: (st) => {
      const x = st.businesses.find((y) => y.id === id)!
      const p = peOf(x)
      p.lastRaise = year(st)
      if (fromYou) contribute(x, fromYou)
      x.cash -= commit
      x.fundInvest = (x.fundInvest ?? 0) + commit
      x.period.capex += commit
      p.funds.push({ id: newId(st, 'fund'), name, size, vintage: year(st), called: 0, distributed: 0, gain: 0, carryPaid: 0 })
      p.pipeline = newPipeline(st, rng, p)
    },
  }
}

// ---------- Deals ----------

const PREFIX = ['Northwind', 'Summit', 'Bluewater', 'Ironclad', 'Cedar', 'Harbor', 'Keystone', 'Pinnacle', 'Redwood', 'Silverline', 'Granite', 'Evergreen', 'Atlas', 'Beacon', 'Meridian', 'Copperfield']
const SECTORS: { sector: string; words: string[]; growth: number }[] = [
  { sector: 'Software', words: ['Software', 'Systems', 'Data'], growth: 0.06 },
  { sector: 'Healthcare', words: ['Health', 'Dental Group', 'Clinics'], growth: 0.04 },
  { sector: 'Industrial', words: ['Industries', 'Manufacturing', 'Components'], growth: 0.015 },
  { sector: 'Consumer', words: ['Brands', 'Foods', 'Outfitters'], growth: 0.02 },
  { sector: 'Services', words: ['Logistics', 'Services', 'Facilities'], growth: 0.03 },
  { sector: 'Retail', words: ['Stores', 'Retail', 'Markets'], growth: -0.01 },
]

function newPipeline(s: GameState, rng: Rng, pe: PeFirm): PeTarget[] {
  const f = activeFund(s, pe)
  if (!f) return []
  const out: PeTarget[] = []
  for (let i = 0; i < 3; i++) {
    const sec = rng.pick(SECTORS)
    const multiple = Math.round(Math.max(5, Math.min(16, rng.float(7, 12) * (1 + s.stocks.change * 0.6) + sec.growth * 30)) * 10) / 10
    const price = f.size * rng.float(0.05, 0.25)
    out.push({ name: `${rng.pick(PREFIX)} ${rng.pick(sec.words)}`, sector: sec.sector, ebitda: Math.round(price / multiple / 1000) * 1000, multiple })
  }
  return out
}

/** Equity needed: the price less the debt, plus 2% in deal fees. */
export function dealTerms(t: PeTarget, lev: Leverage) {
  const price = Math.round(t.ebitda * t.multiple)
  const debt = Math.round(Math.min(price * 0.8, t.ebitda * LEVERAGE[lev].times))
  return { price, debt, equity: price - debt + Math.round(price * 0.02) }
}

export function buyProblem(s: GameState, b: Business, t: PeTarget, lev: Leverage): string | null {
  if (!b.ceo) return 'Only the CEO can do deals'
  const f = activeFund(s, peOf(b))
  if (!f) return 'Raise a fund first'
  const { equity } = dealTerms(t, lev)
  if (equity > dryPowder(f)) return `${f.name} has only ${fmtMoney(dryPowder(f))} left to invest`
  return null
}

export function buyCompany(s: GameState, id: string, index: number, lev: Leverage): Outcome | null {
  const b = s.businesses.find((x) => x.id === id && isPe(x))
  const t = b && peOf(b).pipeline[index]
  if (!b || !t || buyProblem(s, b, t, lev)) return null
  const f = activeFund(s, peOf(b))!
  const { price, debt, equity } = dealTerms(t, lev)
  return {
    text: `${f.name} bought ${t.name} for ${fmtMoney(price)}: ${fmtMoney(equity)} from the fund and ${fmtMoney(debt)} borrowed against the company.`,
    tone: 'good',
    stats: { happiness: 4 },
    apply: (st) => {
      const x = st.businesses.find((y) => y.id === id)!
      const p = peOf(x)
      const fund = p.funds.find((y) => y.id === f.id)!
      fund.called += equity
      p.deals.push({ id: newId(st, 'deal'), name: t.name, sector: t.sector, fundId: f.id, ebitda: t.ebitda, price, debt, equity, returned: 0, bought: year(st), multiple: t.multiple, plan: 'hold' })
      p.pipeline.splice(index, 1)
    },
  }
}

/**
 * The usual waterfall: investors first get back everything they put in plus 8% a year.
 * Then the firm "catches up" until it has 20% of the profit, and after that profits split 80/20.
 */
export function carryDue(f: PeFund, now: number): number {
  const profit = f.distributed - f.called
  const t = Math.max(1, Math.min(FUND_LIFE, now - f.vintage - 1))
  const pref = f.called * (Math.pow(1 + HURDLE, t) - 1)
  if (profit <= pref) return 0
  return Math.round(Math.min(profit * 0.2, profit - pref))
}

/** Sends money back to a fund's investors, and books the firm's carry and its own 2% share. */
function payFund(s: GameState, b: Business, f: PeFund, amount: number): number {
  const pe = peOf(b)
  f.distributed += amount
  const carry = Math.max(0, carryDue(f, year(s)) - f.carryPaid)
  f.carryPaid += carry
  pe.pending += carry + Math.round(amount * GP_COMMIT)
  return carry
}

/** Selling pays the fund. Once its investors have their money back plus 8% a year, the firm takes 20% of the profit. */
function exit(s: GameState, b: Business, d: PeDeal, proceeds: number) {
  const pe = peOf(b)
  const f = pe.funds.find((x) => x.id === d.fundId)!
  f.gain += proceeds + d.returned - d.equity
  const carry = payFund(s, b, f, proceeds)
  pe.deals = pe.deals.filter((x) => x !== d)
  const m = (proceeds + d.returned) / Math.max(1, d.equity)
  pe.exits = [...pe.exits, { name: d.name, moic: Math.round(m * 100) / 100, year: year(s) }].slice(-12)
  b.reputation = clamp(b.reputation + Math.max(-6, Math.min(6, (m - 2) * 4)))
  return { carry, m }
}

export function sellCompany(s: GameState, id: string, dealId: string): Outcome | null {
  const b = s.businesses.find((x) => x.id === id && isPe(x))
  const d = b && peOf(b).deals.find((x) => x.id === dealId)
  if (!b || !b.ceo || !d) return null
  if (d.listed) {
    // Selling a big block of shares at once means a small discount.
    const proceeds = Math.round(dealValue(d) * 0.95)
    const m = (proceeds + d.returned) / Math.max(1, d.equity)
    return {
      text: `The fund sold its last ${Math.round((d.held ?? 1) * 100)}% of ${d.name} in one block for ${fmtMoney(proceeds)}. In all it made ${m.toFixed(1)}x its money.`,
      tone: m >= 1 ? 'good' : 'bad',
      stats: { happiness: m >= 2 ? 6 : 2 },
      apply: (st) => {
        const x = st.businesses.find((y) => y.id === id)!
        const { carry } = exit(st, x, peOf(x).deals.find((y) => y.id === dealId)!, proceeds)
        if (carry > 0) addLog(st, `${x.name} earned ${fmtMoney(carry)} in carried interest on the sale.`, 'good')
      },
    }
  }
  const proceeds = dealValue(d)
  const m = (proceeds + d.returned) / Math.max(1, d.equity)
  const buyer = d.ebitda * d.multiple > 500_000_000 && d.plan !== 'lean' ? 'another private equity firm' : `a bigger ${d.sector.toLowerCase()} company`
  return {
    text: `You sold ${d.name} to ${buyer} for ${fmtMoney(Math.round(d.ebitda * d.multiple))}. After paying off ${fmtMoney(d.debt)} of debt, the fund got ${fmtMoney(proceeds)}, ${m.toFixed(1)}x its money.`,
    tone: m >= 1 ? 'good' : 'bad',
    stats: { happiness: m >= 2 ? 8 : m >= 1 ? 3 : -5 },
    apply: (st) => {
      const x = st.businesses.find((y) => y.id === id)!
      const deal = peOf(x).deals.find((y) => y.id === dealId)!
      const { carry } = exit(st, x, deal, proceeds)
      if (carry > 0) addLog(st, `${x.name} earned ${fmtMoney(carry)} in carried interest on the sale.`, 'good')
    },
  }
}

/** Borrow more against a company and pay it out to the fund. */
export const recapAmount = (d: PeDeal) => Math.max(0, Math.round(d.ebitda * 6 - d.debt))

export function recap(s: GameState, id: string, dealId: string): Outcome | null {
  const b = s.businesses.find((x) => x.id === id && isPe(x))
  const d = b && peOf(b).deals.find((x) => x.id === dealId)
  if (!b || !b.ceo || !d) return null
  const amount = recapAmount(d)
  if (amount < d.equity * 0.1) return null
  return {
    text: `${d.name} borrowed ${fmtMoney(amount)} and paid it to the fund as a special dividend. The company is now much deeper in debt.`,
    tone: 'neutral',
    apply: (st) => {
      const x = st.businesses.find((y) => y.id === id)!
      const p = peOf(x)
      const deal = p.deals.find((y) => y.id === dealId)!
      deal.debt += amount
      deal.returned += amount
      payFund(st, x, p.funds.find((f) => f.id === deal.fundId)!, amount)
    },
  }
}

// ---------- IPOs ----------

export const IPO_MIN = 1_000_000_000
/** Share of the company sold in the IPO itself; the rest is sold over the next few years. */
const IPO_SLICE = 0.3

export function peIpoProblem(b: Business, d: PeDeal): string | null {
  if (!b.ceo) return 'Only the CEO can take a company public'
  if (d.listed) return 'Already public'
  if (d.ebitda * d.multiple < IPO_MIN) return `Too small to go public: needs to be worth ${fmtMoney(IPO_MIN)}`
  return null
}

export function ipoCompany(s: GameState, id: string, dealId: string): Outcome | null {
  const b = s.businesses.find((x) => x.id === id && isPe(x))
  const d = b && peOf(b).deals.find((x) => x.id === dealId)
  if (!b || !d || peIpoProblem(b, d)) return null
  // Public markets usually pay a bit more than private buyers.
  const multiple = Math.round(d.multiple * 1.1 * 10) / 10
  const proceeds = Math.max(0, Math.round((d.ebitda * multiple - d.debt) * IPO_SLICE))
  return {
    text: `${d.name} went public at a ${fmtMoney(Math.round(d.ebitda * multiple))} valuation. The fund sold ${IPO_SLICE * 100}% of the company for ${fmtMoney(proceeds)} and will sell the rest over the next few years.`,
    tone: 'good',
    stats: { happiness: 8 },
    apply: (st) => {
      const x = st.businesses.find((y) => y.id === id)!
      const p = peOf(x)
      const deal = p.deals.find((y) => y.id === dealId)!
      deal.multiple = multiple
      deal.listed = true
      deal.held = 1 - IPO_SLICE
      deal.returned += proceeds
      const carry = payFund(st, x, p.funds.find((f) => f.id === deal.fundId)!, proceeds)
      x.reputation = clamp(x.reputation + 3)
      if (carry > 0) addLog(st, `${x.name} earned ${fmtMoney(carry)} in carried interest from the IPO.`, 'good')
    },
  }
}

export function setPlan(s: GameState, id: string, dealId: string, plan: DealPlan): Outcome | null {
  const b = s.businesses.find((x) => x.id === id && isPe(x))
  if (!b || !b.ceo || !peOf(b).deals.some((d) => d.id === dealId) || !PLANS[plan]) return null
  return { text: '', apply: (st) => void (peOf(st.businesses.find((y) => y.id === id)!).deals.find((d) => d.id === dealId)!.plan = plan) }
}

// ---------- Yearly ----------

/** Runs the portfolio for a year. Returns the firm's revenue: fees, carry and its share of exits. */
export function peYear(s: GameState, b: Business, rng: Rng, skill: number): number {
  const pe = peOf(b)
  const now = year(s)
  for (const d of [...pe.deals]) {
    const sec = SECTORS.find((x) => x.sector === d.sector)
    const held = now - d.bought
    const plan = d.plan === 'grow' ? 0.05 : d.plan === 'lean' ? (held <= 2 ? 0.07 : -0.01) : 0
    // Operating partners help portfolio companies earn more.
    const growth = (sec?.growth ?? 0.03) + s.market.change * 1.2 + plan + (skill - 55) / 600 + (b.execs.lead?.skill ?? 0) / 1500 + rng.float(-0.12, 0.12)
    d.ebitda = Math.round(d.ebitda * (1 + growth))
    // Leftover cash pays down debt. Growing companies spend more of it on themselves.
    // After taxes and upkeep, about two thirds of earnings is left to pay interest and debt.
    const cash = d.ebitda * (d.plan === 'grow' ? 0.45 : 0.65) - d.debt * RATE
    d.debt = Math.max(0, Math.round(d.debt - cash))
    // Buyers' prices follow the stock market and drift back toward normal.
    d.multiple = Math.round(Math.max(4, Math.min(18, d.multiple * (1 + s.stocks.change * 0.3) + (9.5 - d.multiple) * 0.1 + rng.float(-0.3, 0.3))) * 10) / 10
    if (d.plan === 'lean' && rng.chance(0.15)) {
      addLog(s, `Layoffs at ${d.name} made the news. Critics blamed its private equity owner, ${b.name}.`, 'bad')
      b.reputation = clamp(b.reputation - 3)
    }
    // Too much debt for what the company earns: it may go bust and the fund loses everything it put in.
    if ((d.ebitda <= 0 || d.debt > d.ebitda * 8) && rng.chance(0.4)) {
      const f = pe.funds.find((x) => x.id === d.fundId)!
      f.gain -= d.equity - d.returned
      pe.deals = pe.deals.filter((x) => x !== d)
      pe.exits = [...pe.exits, { name: d.name, moic: Math.round((d.returned / Math.max(1, d.equity)) * 100) / 100, year: now }].slice(-12)
      b.reputation = clamp(b.reputation - 8)
      addLog(s, `${d.name} couldn't pay its debts and went bankrupt. ${f.name} lost its ${fmtMoney(d.equity)} stake.`, 'bad')
      continue
    }
    const f = pe.funds.find((x) => x.id === d.fundId)!
    // After an IPO the fund sells shares a slice at a time.
    if (d.listed && now - f.vintage < FUND_LIFE) {
      const slice = Math.min(d.held ?? 1, 0.25)
      const part = Math.max(0, Math.round((d.ebitda * d.multiple - d.debt) * slice))
      d.held = (d.held ?? 1) - slice
      if (d.held <= 0.001) {
        const { m } = exit(s, b, d, part)
        addLog(s, `${f.name} sold its last shares of ${d.name}, ${m.toFixed(1)}x its money in all.`, m >= 1 ? 'good' : 'bad')
      } else {
        d.returned += part
        payFund(s, b, f, part)
      }
      continue
    }
    // Funds have to sell everything by the end of their life.
    if (now - f.vintage >= FUND_LIFE) {
      const { m } = exit(s, b, d, dealValue(d))
      addLog(s, `${f.name} reached the end of its life and sold ${d.name} at ${m.toFixed(1)}x.`, m >= 1 ? 'neutral' : 'bad')
    }
  }
  let fees = 0
  for (const f of pe.funds) {
    if (f.closed) continue
    const age = now - f.vintage
    if (age >= FUND_LIFE && !fundDeals(pe, f).length) {
      f.closed = true
      addLog(s, `${f.name} wound up. It returned ${(f.distributed / Math.max(1, f.called)).toFixed(2)}x its investors' money.`, f.distributed >= f.called ? 'good' : 'bad')
      continue
    }
    // 2% of the fund while it invests, then 1.25% of what's still invested.
    fees += age < INVEST_YEARS ? f.size * 0.02 : fundDeals(pe, f).reduce((sum, d) => sum + d.equity, 0) * 0.0125
  }
  const revenue = Math.round(fees + pe.pending)
  pe.pending = 0
  // Until the first fund closes it's just you and an analyst.
  b.scale = pe.funds.length ? Math.max(1, aum(b) / 250_000_000) : 0.34
  pe.pipeline = newPipeline(s, rng, pe)
  return revenue
}

/** What the firm's own 2% stakes in its funds are worth. */
export const gpStakeValue = (b: Business) => {
  const pe = peOf(b)
  return Math.round(pe.deals.reduce((sum, d) => sum + dealValue(d), 0) * GP_COMMIT)
}

// ---------- Investing in other firms' funds ----------

export interface LpStake {
  id: string
  fund: string
  committed: number
  /** How much of the commitment the fund has asked for so far. Missing in older saves means all of it. */
  called?: number
  /** Missed a capital call: no more calls, and half the stake was forfeited. */
  defaulted?: boolean
  /** What the stake is worth now. */
  nav: number
  paidOut: number
  year: number
  /** How good the managers really are: added to every year's return. */
  edge: number
}

export interface LpOffer {
  fund: string
  minimum: number
  /** Top-quartile, average or weak managers, as far as you can tell. */
  record: 'top' | 'solid' | 'unproven'
  edge: number
}

export interface LpBook {
  stakes: LpStake[]
  offers: LpOffer[]
}

const LP_FIRMS = ['Blackridge Capital', 'Carlyle Point', 'Kestrel Partners', 'Vantage Peak', 'Oakmont Equity', 'Sterling Bridge', 'Halvorsen Partners', 'Torrent Capital']
export const LP_RECORD: Record<LpOffer['record'], string> = { top: 'Top-quartile track record', solid: 'Solid track record', unproven: 'First-time fund' }
export const LP_MIN_WORTH = 5_000_000

export const lpOf = (s: GameState): LpBook => (s.lp ??= { stakes: [], offers: [] })
export const lpValue = (s: GameState) => Math.round((s.lp?.stakes ?? []).reduce((sum, x) => sum + x.nav, 0))

function lpOffers(rng: Rng): LpOffer[] {
  return [0, 1].map(() => {
    const record = rng.pick(['top', 'solid', 'solid', 'unproven'] as const)
    // Track records are only a hint: managers' real edge varies.
    const edge = (record === 'top' ? 0.05 : record === 'solid' ? 0.015 : -0.01) + rng.float(-0.05, 0.05)
    return { fund: `${rng.pick(LP_FIRMS)} ${numeral(rng.int(3, 14))}`, minimum: rng.pick([1_000_000, 2_000_000, 5_000_000]), record, edge }
  })
}

/** Funds ask for a quarter of your commitment up front and the rest over the next three years. */
export const CALL_SHARE = 0.25
export const calledOf = (x: LpStake) => x.called ?? x.committed
export const unfunded = (s: GameState) => (s.lp?.stakes ?? []).reduce((sum, x) => sum + (x.defaulted ? 0 : x.committed - calledOf(x)), 0)

export function commitProblem(s: GameState, o: LpOffer, amount: number): string | null {
  if (s.character.age < 21) return 'Must be 21+'
  if (amount < o.minimum) return `The minimum is ${fmtMoney(o.minimum)}`
  const first = Math.round(amount * CALL_SHARE)
  if (s.money < first) return `Need ${fmtMoney(first)} in cash for the first capital call`
  return null
}

export function commitToFund(s: GameState, index: number, amount: number, worth: number): Outcome | null {
  const o = s.lp?.offers[index]
  if (!o || commitProblem(s, o, amount)) return null
  if (worth < LP_MIN_WORTH) return { text: `${o.fund} only takes investors worth at least ${fmtMoney(LP_MIN_WORTH)}.`, tone: 'bad' }
  return {
    text: `You committed ${fmtMoney(amount)} to ${o.fund}, a buyout fund, and paid the first capital call of ${fmtMoney(Math.round(amount * CALL_SHARE))}. The fund will ask for the rest over the next three years, and your money is locked up for about ten.`,
    tone: 'neutral',
    money: -Math.round(amount * CALL_SHARE),
    apply: (st) => {
      const lp = lpOf(st)
      const first = Math.round(amount * CALL_SHARE)
      lp.stakes.push({ id: newId(st, 'lp'), fund: o.fund, committed: amount, called: first, nav: first, paidOut: 0, year: year(st), edge: o.edge })
      lp.offers.splice(index, 1)
    },
  }
}

/** Fund stakes take capital calls, grow with the market and the managers' skill, then pay out from year five. */
export function lpTick(s: GameState, rng: Rng): { paid: number; calls: number } {
  if (s.character.age < 21) return { paid: 0, calls: 0 }
  const lp = lpOf(s)
  let paid = 0
  let calls = 0
  for (const x of [...lp.stakes]) {
    const age = year(s) - x.year
    x.nav = Math.max(0, Math.round(x.nav * (1 + 0.1 + x.edge + s.stocks.change * 0.8 + rng.float(-0.08, 0.08))))
    const left = x.defaulted ? 0 : x.committed - calledOf(x)
    if (left > 0) {
      const call = Math.min(left, Math.round(x.committed * CALL_SHARE))
      if (s.money - calls >= call) {
        calls += call
        x.called = calledOf(x) + call
        x.nav += call
      } else {
        // Missing a call is serious: funds take a big cut of what you already put in.
        x.defaulted = true
        x.nav = Math.round(x.nav / 2)
        addLog(s, `You couldn't pay a ${fmtMoney(call)} capital call from ${x.fund}. You defaulted, and the fund took half your stake as a penalty.`, 'bad')
      }
    }
    if (age >= 5) {
      const left = Math.max(1, FUND_LIFE - age + 1)
      const out = age >= FUND_LIFE ? x.nav : Math.round(x.nav / left)
      x.nav -= out
      x.paidOut += out
      paid += out
    }
    if (age >= FUND_LIFE) {
      lp.stakes = lp.stakes.filter((y) => y !== x)
      const inn = calledOf(x)
      addLog(s, `${x.fund} wound up. The ${fmtMoney(inn)} you put in came back as ${fmtMoney(x.paidOut)} (${(x.paidOut / Math.max(1, inn)).toFixed(1)}x).`, x.paidOut >= inn ? 'good' : 'bad')
    }
  }
  // Which funds are raising money is world luck, so it doesn't shift your own.
  lp.offers = lpOffers(worldRng(s, WORLD.funds))
  return { paid, calls }
}

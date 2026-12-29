import { BUSINESSES, changeInvestorRep, valuation } from './business'
import { COMPANIES } from './companies'
import { releaseOwn } from './hedge'
import { CITIES, cityOf } from './places'
import type { Rng } from './rng'
import { delistCompany, stockOf } from './stocks'
import { capitalGainsTax, recordTax } from './tax'
import type { Business, BusinessType, GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'

// Selling a company the way it really happens: hire a banker, get the books checked, collect first-round
// bids from real buyers, shortlist, compare final offers and their terms, negotiate the non-compete, sign
// and go exclusive, survive due diligence (and the retrade), get through antitrust, then close. Cash comes
// at closing; escrow, earnouts, rolled equity and a consulting salary pay out over the next few years.

export type Banker = 'broker' | 'boutique' | 'bulge'
export type SaleStyle = 'auction' | 'targeted' | 'single'
export type NcScope = 'products' | 'industry'
export type NcGeo = 'country' | 'world'

export const BANKERS: Record<Banker, { label: string; firms: string; fee: number; minFee: number; retainer: number; reach: number; premium: number; min: number; max: number; blurb: string }> = {
  broker: {
    label: 'Business broker',
    firms: 'a local business broker',
    fee: 0.08,
    minFee: 25_000,
    retainer: 10_000,
    reach: 3,
    premium: 0.96,
    min: 0,
    max: 50e6,
    blurb: 'Lists the business and calls local buyers. Takes a big cut of a small deal.',
  },
  boutique: {
    label: 'Boutique investment bank',
    firms: 'a boutique bank like Houlihan Lokey or Evercore',
    fee: 0.02,
    minFee: 1e6,
    retainer: 150_000,
    reach: 5,
    premium: 1,
    min: 10e6,
    max: 20e9,
    blurb: 'Runs a proper process with the buyers who matter in your industry.',
  },
  bulge: {
    label: 'Bulge-bracket bank',
    firms: 'Goldman Sachs or Morgan Stanley',
    fee: 0.008,
    minFee: 10e6,
    retainer: 1e6,
    reach: 7,
    premium: 1.04,
    min: 500e6,
    max: Infinity,
    blurb: 'Calls every giant on earth. Worth it only on very big deals.',
  },
}
export const STYLES: Record<SaleStyle, { label: string; reach: number; push: number; leak: number; blurb: string }> = {
  auction: { label: 'Broad auction', reach: 1, push: 1.06, leak: 0.45, blurb: 'Every plausible buyer bids against the others. The best price, but word gets out to staff, customers and rivals.' },
  targeted: { label: 'Targeted process', reach: 0.6, push: 1.02, leak: 0.12, blurb: 'A handful of the most likely buyers, quietly.' },
  single: { label: 'One buyer', reach: 0, push: 0.92, leak: 0.02, blurb: 'Talk to the single best buyer. Fast and secret, but nobody pushes the price up.' },
}

export interface Bid {
  id: string
  buyer: string
  kind: 'strategic' | 'pe'
  ticker?: string
  low: number
  high: number
}

export interface Terms {
  price: number
  /** Shares of the price: cash at closing, buyer stock, earnout later. What's left is rolled equity. */
  cash: number
  stock: number
  earnout: number
  rollover: number
  /** Years you stay on to run it. */
  stay: number
  escrow: number
  ncYears: number
  ncScope: NcScope
  ncGeo: NcGeo
}

export interface Offer extends Terms {
  id: string
  buyer: string
  kind: 'strategic' | 'pe'
  ticker?: string
}

export interface SaleProcess {
  stage: 'bids' | 'final' | 'signed' | 'review'
  banker: Banker
  style: SaleStyle
  bids: Bid[]
  offers: Offer[]
  /** The offer you signed, with the terms you negotiated. */
  signed?: Offer
  /** What the quality-of-earnings review found. */
  issues: string[]
  /** Earnings the buyers will believe, as a share of what the books say. */
  qoe: number
  /** The buyer cut the price after diligence: the old price, for the card. */
  retraded?: number
  leaked?: boolean
  started: number
}

/** Money still coming from a sale: escrow, earnouts, rolled equity and a consulting salary. */
export interface SaleTail {
  kind: 'escrow' | 'earnout' | 'rollover' | 'salary'
  label: string
  amount: number
  /** Your age when it pays (escrow, rollover), or the last year it pays (earnout, salary). */
  at: number
  odds?: number
}

export interface NonCompete {
  type: BusinessType
  name: string
  scope: NcScope
  geo: NcGeo
  country: string
  until: number
  /** What you were paid, for the clawback if you break it. */
  paid: number
}

export const saleOf = (b: Business) => b.sale

// ---------- Buyers ----------

/** The going rate before the process: what the company is worth, with a takeover premium for a public one. */
export const fairValue = (b: Business) => Math.max(0, Math.round(valuation(b) * (b.listing ? 1.3 : 1)))

interface Buyer {
  name: string
  kind: 'strategic' | 'pe'
  ticker?: string
  capacity: number
  fit: number
}

/** Who could buy it: listed companies in the same sector that can afford it, and buyout firms big enough to write the check. */
export function buyersFor(s: GameState, b: Business, price = fairValue(b)): Buyer[] {
  const sector = BUSINESSES[b.type].sector
  const out: Buyer[] = []
  for (const [, c] of Object.entries(COMPANIES)) {
    if (c.firm === 'pe' && c.aum) {
      out.push({ name: c.name, kind: 'pe', capacity: c.aum * 1e9 * 0.35, fit: 0.95 })
      continue
    }
    if (c.firm || c.sector !== sector || !c.ticker) continue
    const st = stockOf(s, c.ticker)
    if (!st || st.businessId) continue
    const cap = st.price * (st.shares ?? 0)
    out.push({ name: c.name, kind: 'strategic', ticker: c.ticker, capacity: cap * 0.35, fit: 1 })
  }
  // Buyout firms don't buy money-losers.
  const losing = b.lastYear.profit <= 0
  return out.filter((x) => x.capacity >= price && !(losing && x.kind === 'pe')).sort((a, c) => c.capacity - a.capacity)
}

/** Small companies sell to local buyers: competitors, managers, a family looking for a business. */
const LOCAL = ['A local competitor', 'Your general manager and a bank loan', 'A family moving to town', 'A regional chain', 'A search fund', 'A small private equity firm']

function issuesOf(s: GameState, b: Business): { issues: string[]; qoe: number } {
  const issues: string[] = []
  let qoe = 1
  if (b.cooking > 0 || b.fakeProfit > 0) {
    issues.push('Revenue in the books doesn’t match the bank statements')
    qoe -= Math.min(0.5, b.cooking * 2 + 0.15)
  }
  const h = b.history.slice(-4)
  if (h.length >= 3) {
    const avg = h.reduce((x, y) => x + y, 0) / h.length
    const swing = Math.max(...h) - Math.min(...h)
    if (avg > 0 && swing > avg * 1.5) {
      issues.push('Profits swing hard from year to year')
      qoe -= 0.06
    }
  }
  const jobs = b.inHouse?.total ?? 0
  if (b.lastYear.revenue > 0 && jobs / b.lastYear.revenue > 0.3) {
    issues.push('Much of the revenue comes from your own other companies')
    qoe -= 0.08
  }
  if (b.lastYear.profit <= 0) issues.push('It loses money: buyers pay for revenue and hope')
  if (s.flags.fraud) {
    issues.push('Your own fraud record makes buyers nervous')
    qoe -= 0.05
  }
  if (!issues.length) issues.push('Clean books: nothing to worry a buyer')
  return { issues, qoe: Math.max(0.4, qoe) }
}

// ---------- Steps ----------

export function saleProblem(s: GameState, b: Business | undefined, banker: Banker): string | null {
  if (!b) return 'Unknown company'
  if (b.parentId) return 'Divisions are sold from their parent'
  if (b.sale) return 'Already for sale'
  if (b.listing ? b.ownership < 0.15 : b.ownership < 0.5) return b.listing ? 'You need at least 15% to push a public company into a sale' : 'You need control (50%) to sell the company'
  const v = fairValue(b)
  const bk = BANKERS[banker]
  if (v < bk.min) return `${bk.label}s want deals of ${fmtMoney(bk.min)} or more`
  if (v > bk.max) return `Too big for ${bk.firms}`
  if (s.money < bk.retainer) return `The retainer is ${fmtMoney(bk.retainer)}`
  if (v >= 25e6 && !buyersFor(s, b).length) return `No buyer on earth can afford ${fmtMoney(v)}. Founders of companies this big sell shares over time or borrow against them instead`
  return null
}

const nid = (b: Business, n: number) => `${b.id}-o${n}`

export function startSale(s: GameState, rng: Rng, id: string, banker: Banker, style: SaleStyle): Outcome | null {
  const b = s.businesses.find((x) => x.id === id)
  if (saleProblem(s, b, banker)) return null
  const bk = BANKERS[banker]
  const st = STYLES[style]
  const { issues, qoe } = issuesOf(s, b!)
  const base = fairValue(b!) * qoe * bk.premium
  // Giants don't bother with small deals: under about $25M the buyers are local competitors, managers and small funds.
  const local: Buyer[] = LOCAL.map((name, i) => ({ name, kind: i === 4 || i === 5 ? 'pe' : 'strategic', capacity: Infinity, fit: 1 }))
  const pool: Buyer[] = base >= 25e6 ? buyersFor(s, b!, base) : local
  const n = style === 'single' ? 1 : Math.max(2, Math.round(bk.reach * st.reach))
  // The best fits first, with plenty of luck in who's hungry for a deal this year.
  const picked = pool
    .map((x) => ({ x, k: x.fit + rng.next() * 0.8 }))
    .sort((a, c) => c.k - a.k)
    .slice(0, n)
    .map((y) => y.x)
  const bids: Bid[] = picked.map((x, i) => {
    const mid = base * (x.kind === 'pe' ? rng.float(0.85, 1.02) : rng.float(0.95, 1.3)) * (style === 'single' ? 0.95 : 1)
    return { id: nid(b!, i), buyer: x.name, kind: x.kind, ticker: x.ticker, low: Math.round(mid * 0.92), high: Math.round(mid * 1.08) }
  })
  const leaked = rng.chance(st.leak)
  return {
    text:
      `You hired ${bk.firms} to sell ${b!.name} (${fmtMoney(bk.retainer)} retainer, ${(bk.fee * 100).toFixed(1)}% when it sells). The accountants' quality-of-earnings review found: ${issues.join('; ').toLowerCase()}. ` +
      `${bids.length} buyer${bids.length === 1 ? '' : 's'} sent first-round bids.` +
      (leaked ? ' Word of the sale leaked: some staff started looking for jobs and a few customers got nervous.' : ''),
    tone: 'neutral',
    money: -bk.retainer,
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === id)!
      x.sale = { stage: 'bids', banker, style, bids, offers: [], issues, qoe, leaked: leaked || undefined, started: g.character.age }
      if (leaked) x.reputation = clamp(x.reputation - 4)
    },
  }
}

/** Default terms each kind of buyer asks for. Buyout firms want you to roll equity and stay; strategics pay more cash. */
function termsFor(rng: Rng, kind: 'strategic' | 'pe', listedBuyer: boolean, price: number): Terms {
  const earnout = rng.chance(0.5) ? Math.round(rng.float(0.05, 0.2) * 100) / 100 : 0
  const rollover = kind === 'pe' ? Math.round(rng.float(0.1, 0.2) * 100) / 100 : 0
  const stock = kind === 'strategic' && listedBuyer && rng.chance(0.4) ? Math.round(rng.float(0.2, 0.5) * 100) / 100 : 0
  return {
    price,
    cash: Math.max(0, Math.round((1 - earnout - rollover - stock) * 100) / 100),
    stock,
    earnout,
    rollover,
    stay: kind === 'pe' ? rng.int(2, 3) : rng.int(1, 2),
    escrow: 0.1,
    ncYears: 5,
    ncScope: 'industry',
    ncGeo: 'world',
  }
}

export function shortlist(s: GameState, rng: Rng, id: string, keep: string[]): Outcome | null {
  const b = s.businesses.find((x) => x.id === id)
  const p = b?.sale
  if (!b || !p || p.stage !== 'bids') return null
  const chosen = p.bids.filter((x) => keep.includes(x.id))
  if (!chosen.length) return null
  // More bidders in the final round push everyone's price up.
  const push = STYLES[p.style].push + 0.03 * (chosen.length - 1)
  const offers: Offer[] = chosen.map((x) => {
    const mid = (x.low + x.high) / 2
    const price = Math.round(mid * push * rng.float(0.96, 1.05))
    return { id: x.id, buyer: x.buyer, kind: x.kind, ticker: x.ticker, ...termsFor(rng, x.kind, !!x.ticker, price) }
  })
  return {
    text: `${offers.length} final offer${offers.length === 1 ? '' : 's'} came in for ${b.name}, from ${fmtMoney(Math.min(...offers.map((o) => o.price)))} to ${fmtMoney(Math.max(...offers.map((o) => o.price)))}. Compare the terms, not just the price.`,
    tone: 'good',
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === id)!.sale!
      x.stage = 'final'
      x.offers = offers
      x.bids = []
    },
  }
}

/** What your changes to the terms do to the price. A narrower, shorter non-compete and less time staying on cost you. */
export function priceFor(o: Offer, t: Pick<Terms, 'ncYears' | 'ncScope' | 'ncGeo' | 'stay'>) {
  const k = 1 - (5 - t.ncYears) * 0.015 - (t.ncScope === 'products' ? 0.03 : 0) - (t.ncGeo === 'country' ? 0.02 : 0) + (t.stay - o.stay) * (t.stay < o.stay ? 0.025 : 0.01)
  return Math.round(o.price * k)
}

export function signOffer(s: GameState, rng: Rng, id: string, offerId: string, t: Pick<Terms, 'ncYears' | 'ncScope' | 'ncGeo' | 'stay'>): Outcome | null {
  const b = s.businesses.find((x) => x.id === id)
  const p = b?.sale
  const o = p?.offers.find((x) => x.id === offerId)
  if (!b || !p || !o || p.stage !== 'final' || t.ncYears < 1 || t.ncYears > 5 || t.stay < 0 || t.stay > 4) return null
  const price = priceFor(o, t)
  const signed: Offer = { ...o, ...t, price }
  // Due diligence: the buyer's accountants and lawyers go through everything.
  const risk = (1 - p.qoe) * 1.6 + (p.issues.length > 1 ? 0.05 : 0)
  const roll = rng.next()
  const walks = roll < risk * 0.35
  const retrade = !walks && roll < risk + 0.08
  if (walks) {
    const rest = p.offers.filter((x) => x.id !== offerId)
    return {
      text: `You signed a letter of intent with ${o.buyer} and gave them exclusivity. In due diligence they found ${p.issues[0].toLowerCase()}, and walked away.${rest.length ? ' The other bidders are still there, a little warier.' : ' Nobody else is left: the sale is off.'}`,
      tone: 'bad',
      apply: (g) => {
        const x = g.businesses.find((y) => y.id === id)!
        if (!rest.length) {
          delete x.sale
          x.reputation = clamp(x.reputation - 5)
          return
        }
        x.sale!.offers = rest.map((r) => ({ ...r, price: Math.round(r.price * 0.95) }))
      },
    }
  }
  const cut = retrade ? Math.round(price * rng.float(0.05, 0.15)) : 0
  return {
    text: retrade
      ? `You signed with ${o.buyer} and went exclusive. Diligence turned up ${p.issues[0].toLowerCase()}, and they cut the price by ${fmtMoney(cut)} to ${fmtMoney(price - cut)}. Close at the new price, or walk away.`
      : `You signed with ${o.buyer} at ${fmtMoney(price)} and went exclusive. Due diligence came back clean. Ready to close.`,
    tone: retrade ? 'bad' : 'good',
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === id)!.sale!
      x.stage = 'signed'
      x.signed = { ...signed, price: price - cut }
      if (cut) x.retraded = price
    },
  }
}

/** Big deals between rivals go to the antitrust regulators first. */
export const needsReview = (b: Business, o: Offer) => o.kind === 'strategic' && b.lastYear.revenue >= 1e9

export function closeSale(s: GameState, rng: Rng, id: string): Outcome | null {
  const b = s.businesses.find((x) => x.id === id)
  const p = b?.sale
  if (!b || !p?.signed || p.stage !== 'signed') return null
  if (needsReview(b, p.signed)) {
    return {
      text: `${p.signed.buyer} filed the deal with the antitrust regulators. A big deal between two companies in the same industry takes months of review: you'll hear by next year.`,
      tone: 'neutral',
      apply: (g) => void (g.businesses.find((y) => y.id === id)!.sale!.stage = 'review'),
    }
  }
  // Public companies need their shareholders to vote yes.
  if (b.listing && b.ownership < 0.5 && !rng.chance(0.6 + b.ownership)) {
    return {
      text: `Shareholders voted down the sale of ${b.name} to ${p.signed.buyer}: too cheap, the big funds said.`,
      tone: 'bad',
      apply: (g) => void delete g.businesses.find((y) => y.id === id)!.sale,
    }
  }
  return finish(s, b, p)
}

function finish(s: GameState, b: Business, p: SaleProcess, cityPaid = 0): Outcome {
  const o = p.signed!
  const bk = BANKERS[p.banker]
  const price = o.price - cityPaid
  const fee = Math.max(bk.minFee, Math.round(price * bk.fee))
  const share = b.ownership
  const mine = Math.round((price - fee) * share)
  const escrow = Math.round(mine * o.escrow)
  const stockPart = Math.round(mine * o.stock)
  const st = o.ticker ? stockOf(s, o.ticker) : undefined
  const cashNow = Math.round(mine * o.cash) - escrow + (st ? 0 : stockPart)
  // The share of the price put on the non-compete is taxed as income, not as a capital gain.
  const ncPart = Math.round(mine * 0.01 * o.ncYears)
  const extraTax = Math.round(ncPart * 0.17)
  const gain = cashNow - b.invested * (o.cash || 1)
  const country = CITIES[b.hq?.city ?? '']?.country ?? cityOf(s).country
  const salary = o.stay ? Math.min(5e6, Math.max(250_000, Math.round(price * 0.001))) : 0
  const tail: SaleTail[] = []
  if (escrow) tail.push({ kind: 'escrow', label: `${b.name} escrow`, amount: escrow, at: s.character.age + 2 })
  if (o.earnout) tail.push({ kind: 'earnout', label: `${b.name} earnout`, amount: Math.round(mine * o.earnout), at: s.character.age + 3, odds: clamp(0.45 + b.reputation / 300, 0.3, 0.8) })
  if (o.rollover) tail.push({ kind: 'rollover', label: `${b.name} stake rolled into ${o.buyer}`, amount: Math.round(mine * o.rollover), at: s.character.age + 5 })
  if (salary) tail.push({ kind: 'salary', label: `Running ${b.name} for ${o.buyer}`, amount: salary, at: s.character.age + o.stay })
  const parts = [
    `${fmtMoney(cashNow)} in cash now`,
    st && stockPart ? `${fmtMoney(stockPart)} in ${o.buyer} stock` : '',
    escrow ? `${fmtMoney(escrow)} held in escrow for two years` : '',
    o.earnout ? `up to ${fmtMoney(Math.round(mine * o.earnout))} more if it hits its targets` : '',
    o.rollover ? `a ${fmtMoney(Math.round(mine * o.rollover))} stake in the new owner's company` : '',
  ].filter(Boolean)
  return {
    text:
      `The sale of ${b.name} to ${o.buyer} closed at ${fmtMoney(price)}. After the banker's ${fmtMoney(fee)} fee, your ${Math.round(share * 100)}% comes to ${parts.join(', ')}.` +
      ` You signed a ${o.ncYears}-year non-compete${o.ncScope === 'products' ? ' covering what it sells' : ` covering the whole ${BUSINESSES[b.type].name.toLowerCase()} business`}${o.ncGeo === 'country' ? ' in this country' : ' worldwide'}` +
      `${o.stay ? `, and you'll run it for them for ${o.stay} year${o.stay === 1 ? '' : 's'} at ${fmtMoney(salary)} a year` : ''}.` +
      (extraTax ? ` The ${fmtMoney(ncPart)} put on the non-compete is taxed as income: ${fmtMoney(extraTax)} more tax.` : ''),
    tone: 'good',
    stats: { happiness: 10 },
    money: cashNow - extraTax,
    capitalGain: Math.max(0, gain - ncPart),
    apply: (g) => {
      const hadInvestors = b.shareholders.some((h) => h.kind === 'investor')
      if (hadInvestors) changeInvestorRep(g, b.shareholders.every((h) => price * h.share >= h.invested) ? 12 : -8)
      if (st && stockPart) g.stocks.holdings[st.ticker] = (g.stocks.holdings[st.ticker] ?? 0) + stockPart / st.price
      ;(g.saleTail ??= []).push(...tail)
      ;(g.nonCompetes ??= []).push({ type: b.type, name: b.name, scope: o.ncScope, geo: o.ncGeo, country, until: g.character.age + o.ncYears, paid: mine })
      g.flags.sold_company = true
      const sold = g.businesses.find((x) => x.id === b.id)
      if (sold) releaseOwn(g, sold)
      g.businesses = g.businesses.filter((x) => x.id !== b.id && x.parentId !== b.id)
      delistCompany(g, b.id)
    },
  }
}

export function cancelSale(s: GameState, id: string): Outcome | null {
  const b = s.businesses.find((x) => x.id === id)
  if (!b?.sale) return null
  const broken = b.sale.stage === 'signed'
  return {
    text: `You pulled ${b.name} off the market.${b.sale.leaked ? ' Everyone already knew it was for sale; it will take a while for staff to settle down.' : ''}${broken ? ' Walking away after signing hurt your name with buyers.' : ''}`,
    tone: 'neutral',
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === id)!
      if (x.sale?.leaked) x.reputation = clamp(x.reputation - 2)
      if (broken) changeInvestorRep(g, -5)
      delete x.sale
    },
  }
}

// ---------- Later ----------

/** Antitrust decisions, escrow releases, earnouts, rolled equity paying out and the consulting salary.
 *  income is taxed as pay (salary); proceeds already had capital gains tax taken off. */
export function saleTick(s: GameState, rng: Rng): { income: number; proceeds: number } {
  let income = 0
  let gains = 0
  let proceeds = 0
  for (const b of [...s.businesses]) {
    const p = b.sale
    if (p?.stage !== 'review' || !p.signed) continue
    const roll = rng.next()
    if (roll < 0.12) {
      const fee = Math.round(p.signed.price * 0.03 * b.ownership)
      proceeds += fee
      gains += fee
      delete b.sale
      addLog(s, `Regulators blocked the sale of ${b.name} to ${p.signed.buyer}. The buyer paid you a ${fmtMoney(fee)} breakup fee.`, 'bad')
      continue
    }
    if (roll < 0.35) {
      addLog(s, `Regulators approved the sale of ${b.name} on condition that some of it is sold off first, cutting the price by 5%.`, 'neutral')
      p.signed.price = Math.round(p.signed.price * 0.95)
    } else addLog(s, `Regulators approved the sale of ${b.name} to ${p.signed.buyer}.`, 'good')
    p.stage = 'signed'
    const o = finish(s, b, p)
    proceeds += o.money ?? 0
    gains += o.capitalGain ?? 0
    addLog(s, o.text, 'good')
    o.apply?.(s)
  }
  const tail = s.saleTail
  if (tail?.length) {
    const age = s.character.age
    const keep: SaleTail[] = []
    for (const t of tail) {
      if (t.kind === 'salary') {
        income += t.amount
        if (age < t.at) keep.push(t)
      } else if (t.kind === 'earnout') {
        // Paid in thirds, each year the business hits its numbers.
        const part = Math.round(t.amount / 3)
        if (rng.chance(t.odds ?? 0.5)) {
          proceeds += part
          gains += part
          addLog(s, `${t.label}: it hit this year's target, paying you ${fmtMoney(part)}.`, 'good')
        } else addLog(s, `${t.label}: it missed this year's target. Nothing this year.`, 'bad')
        if (age < t.at) keep.push(t)
      } else if (age >= t.at) {
        const amount = t.kind === 'rollover' ? Math.round(t.amount * rng.float(0.6, 3)) : rng.chance(0.15) ? Math.round(t.amount * 0.6) : t.amount
        proceeds += amount
        gains += amount
        addLog(
          s,
          t.kind === 'rollover'
            ? `${t.label}: the new owner sold the company, and your rolled stake paid ${fmtMoney(amount)}.`
            : `${t.label} released: ${fmtMoney(amount)}${amount < t.amount ? " after the buyer's claims" : ''}.`,
          'good',
        )
      } else keep.push(t)
    }
    s.saleTail = keep
  }
  if (s.nonCompetes?.length) {
    for (const n of s.nonCompetes.filter((x) => x.until <= s.character.age)) addLog(s, `Your non-compete from selling ${n.name} ran out. You can compete again.`, 'neutral')
    s.nonCompetes = s.nonCompetes.filter((x) => x.until > s.character.age)
  }
  const tax = gains > 0 ? capitalGainsTax(s, gains) : 0
  if (tax) {
    recordTax(s, tax)
    addLog(s, `Capital gains tax on sale money that came in this year: ${fmtMoney(tax)}.`, 'neutral')
  }
  return { income, proceeds: proceeds - tax }
}

/** The non-compete a new company would break, if any. */
export function nonCompeteFor(s: GameState, type: BusinessType): NonCompete | undefined {
  const here = cityOf(s).country
  return (s.nonCompetes ?? []).find(
    (n) => n.until > s.character.age && (n.scope === 'products' ? n.type === type : BUSINESSES[n.type].sector === BUSINESSES[type].sector) && (n.geo === 'world' || n.country === here),
  )
}
/** Breaking it: the buyer sues and wins back part of what they paid. */
export const clawback = (n: NonCompete) => Math.round(n.paid * 0.25)

// ---------- Actions ----------

export type SaleAction =
  | { type: 'sale_start'; businessId: string; banker: Banker; style: SaleStyle }
  | { type: 'sale_shortlist'; businessId: string; keep: string[] }
  | { type: 'sale_sign'; businessId: string; offerId: string; ncYears: number; ncScope: NcScope; ncGeo: NcGeo; stay: number }
  | { type: 'sale_close'; businessId: string }
  | { type: 'sale_cancel'; businessId: string }

export const SALE_TYPES: string[] = ['sale_start', 'sale_shortlist', 'sale_sign', 'sale_close', 'sale_cancel']

export function saleAction(s: GameState, rng: Rng, a: SaleAction): Outcome | null {
  switch (a.type) {
    case 'sale_start':
      return startSale(s, rng, a.businessId, a.banker, a.style)
    case 'sale_shortlist':
      return shortlist(s, rng, a.businessId, a.keep)
    case 'sale_sign':
      return signOffer(s, rng, a.businessId, a.offerId, a)
    case 'sale_close':
      return closeSale(s, rng, a.businessId)
    case 'sale_cancel':
      return cancelSale(s, a.businessId)
  }
}

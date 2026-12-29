import { casinosOf } from './casino'
import { ownValue, shareOf, sportsOf } from './sports'
import { distValue } from './distilleries'
import { golfValue } from './golf'
import { heldCourses, heldProperties, holdingOf, mgmtValue, realtyBooks, type HoldKind } from './holdings'
import type { Rng } from './rng'
import type { GameState, Outcome } from './types'
import { addLog, fmtMoney } from './util'
import { vineValue } from './vineyards'

// Taking a holding company public, the way it works in real life:
// - The parent lists on the stock market and each LLC under it becomes a subsidiary of the listed company.
// - You sell part of your stake in the IPO (a secondary sale) and keep control with the rest.
// - From then on outside shareholders own their slice of every profit and every asset.
// - Real estate lists as a REIT: no corporate tax as long as it pays out 90% of its income.
//   Everything else is a regular corporation and pays 21% corporate tax before dividends.
// - A public company pays for audits, an exchange listing, a board and investor relations.
// - Moving an asset in issues you new shares at the market price. Taking one back out means
//   buying the outside shareholders' part at fair value, signed off by independent directors.
// - Selling a subsidiary pays the outside shareholders their share as a special dividend.

export interface HoldListing {
  ticker: string
  shares: number
  price: number
  /** Your share of the company. */
  ownership: number
  ipoAge: number
  reit: boolean
  /** Each subsidiary's value at the last count, to catch sales. */
  units: Record<string, number>
  history: { year: number; price: number }[]
  last?: { profit: number; outside: number; costs: number; tax: number; special: number }
}

export const IPO_MIN = 150e6
export const FLOATS = [0.2, 0.3, 0.4]
export const UNDERWRITING = 0.065
export const OFFER_PRICE = 20
export const CORP_TAX = 0.21
/** Price-to-profit multiples the market pays, roughly what listed peers trade at. */
const MULTIPLE: Record<HoldKind, number> = { golf: 12, realty: 16, wine: 16, spirits: 18, casino: 9, sports: 25 }

export const KIND_LABEL: Record<HoldKind, string> = { golf: 'golf', realty: 'real estate', wine: 'wine', spirits: 'spirits', casino: 'casino', sports: 'sports' }

interface Unit {
  id: string
  value: number
  profit: number
  revenue: number
}

/** The subsidiaries under a holding company, with what each is worth and earned last year. */
export function heldUnits(s: GameState, kind: HoldKind): Unit[] {
  if (kind === 'golf') return heldCourses(s).map((c) => ({ id: c.id, value: golfValue(c), profit: c.books?.profit ?? c.lastProfit, revenue: c.books?.revenue ?? 0 }))
  if (kind === 'wine') return (s.wine?.vineyards ?? []).filter((v) => v.held).map((v) => ({ id: v.id, value: vineValue(s, v), profit: v.lastProfit, revenue: v.books?.revenue ?? 0 }))
  if (kind === 'spirits') return (s.spirits?.distilleries ?? []).filter((d) => d.held).map((d) => ({ id: d.id, value: distValue(s, d), profit: d.lastProfit, revenue: d.books?.revenue ?? 0 }))
  // Before a casino company exists, every casino you own would go into it.
  if (kind === 'casino')
    return casinosOf(s)
      .owned.filter((c) => c.held || !holdingOf(s, 'casino'))
      .map((c) => ({ id: c.id, value: c.value, profit: c.lastYear.profit, revenue: c.lastYear.revenue }))
  if (kind === 'sports')
    return sportsOf(s)
      .teams.filter((t) => t.held)
      .map((t) => ({ id: t.id, value: ownValue(t), profit: Math.round(t.lastYear.profit * shareOf(t)), revenue: Math.round(t.lastYear.revenue * shareOf(t)) }))
  const ids = new Set(heldProperties(s).map((p) => p.id))
  const rows = realtyBooks(s).rows.filter((r) => ids.has(r.p.id))
  const units = rows.map((r) => ({ id: r.p.id, value: Math.round(r.equity), profit: Math.round(r.cashFlow), revenue: Math.round(r.rent) }))
  const m = s.holdings?.realty?.mgmt?.last
  if (m) units.push({ id: 'mgmt', value: mgmtValue(s), profit: m.fees - m.overhead, revenue: m.fees })
  return units
}

const sum = (u: Unit[], k: 'value' | 'profit' | 'revenue') => u.reduce((x, y) => x + y[k], 0)

/** Net asset value: what the subsidiaries are worth, after their debts for real estate. */
export const navOf = (s: GameState, kind: HoldKind) => Math.max(0, sum(heldUnits(s, kind), 'value'))

/** What the market would pay for the whole company: half on its assets, half on its profits. */
export function fairValue(s: GameState, kind: HoldKind): number {
  const u = heldUnits(s, kind)
  const nav = Math.max(0, sum(u, 'value'))
  const profit = Math.max(0, sum(u, 'profit')) * (kind === 'realty' ? 1 : 1 - CORP_TAX)
  // REITs trade close to their property values; operating companies on earnings.
  if (kind === 'realty') return Math.round(nav * 0.7 + profit * MULTIPLE.realty * 0.3)
  return Math.round(Math.max(nav * 0.7, nav * 0.5 + profit * MULTIPLE[kind] * 0.5))
}

export const listingOf = (s: GameState, kind: HoldKind) => s.holdings?.[kind]?.listing
export const marketCap = (l: HoldListing) => Math.round(l.shares * l.price)
export const listedKinds = (s: GameState) => (Object.keys(s.holdings ?? {}) as HoldKind[]).filter((k) => !!listingOf(s, k))

function tickerFor(s: GameState, name: string): string {
  const words = name
    .toUpperCase()
    .replace(/[^A-Z ]/g, '')
    .split(/\s+/)
    .filter(Boolean)
  let t =
    words.length >= 2
      ? words
          .map((w) => w[0])
          .join('')
          .slice(0, 4)
      : (words[0] ?? 'HOLD').slice(0, 4)
  const taken = new Set(listedKinds(s).map((k) => listingOf(s, k)!.ticker))
  while (taken.has(t)) t = `${t.slice(0, 3)}${String.fromCharCode(65 + taken.size)}`
  return t
}

// ---------- IPO ----------

export function ipoProblem(s: GameState, kind: HoldKind, float: number): string | null {
  if (!FLOATS.includes(float)) return 'Pick how much to sell'
  if (kind !== 'casino' && !holdingOf(s, kind)) return 'Form the holding company first'
  if (listingOf(s, kind)) return 'Already public'
  const units = heldUnits(s, kind).length
  if (!units) return 'Nothing under the company yet'
  const fair = fairValue(s, kind)
  if (fair < IPO_MIN) return `Exchanges and underwriters want a company worth ${fmtMoney(IPO_MIN)}+`
  return null
}

/** What an IPO would look like today. */
export function ipoQuote(s: GameState, kind: HoldKind, float: number) {
  const value = fairValue(s, kind)
  const raised = Math.round(value * float)
  const fees = Math.round(raised * UNDERWRITING + 3_000_000)
  return { value, raised, fees, proceeds: raised - fees }
}

export function goPublic(s: GameState, rng: Rng, kind: HoldKind, float: number): Outcome | null {
  if (ipoProblem(s, kind, float)) return null
  const q = ipoQuote(s, kind, float)
  const name = holdingOf(s, kind)?.name ?? `${s.character.lastName} Resorts`
  const ticker = tickerFor(s, name)
  const pop = rng.float(0.92, 1.25)
  const reit = kind === 'realty'
  return {
    text: `${name} rang the opening bell as ${ticker}. You sold ${Math.round(float * 100)}% at ${fmtMoney(OFFER_PRICE)} a share, raising ${fmtMoney(q.raised)} (${fmtMoney(q.proceeds)} to you after the banks' ${Math.round(UNDERWRITING * 1000) / 10}% and lawyers). The stock ${pop >= 1.05 ? `jumped ${Math.round((pop - 1) * 100)}%` : pop < 0.98 ? `slipped ${Math.round((1 - pop) * 100)}%` : 'held steady'} on its first day. Every LLC under it is now a subsidiary of a public company${reit ? ', listed as a REIT' : ''}.`,
    tone: 'good',
    money: q.proceeds,
    // You're selling shares you built up: the gain over roughly what you put in is taxed.
    capitalGain: Math.round(q.proceeds * 0.6),
    stats: { happiness: 10 },
    apply: (g) => {
      const hs = (g.holdings ??= {})
      if (!hs[kind]) hs[kind] = { name, formed: g.character.age }
      if (kind === 'casino') for (const c of casinosOf(g).owned) c.held = true
      const shares = Math.round(q.value / OFFER_PRICE)
      const units = Object.fromEntries(heldUnits(g, kind).map((u) => [u.id, u.value]))
      hs[kind]!.listing = {
        ticker,
        shares,
        price: Math.round(OFFER_PRICE * pop * 100) / 100,
        ownership: 1 - float,
        ipoAge: g.character.age,
        reit,
        units,
        history: [{ year: g.character.birthYear + g.character.age, price: Math.round(OFFER_PRICE * pop * 100) / 100 }],
      }
      g.renown.fame = Math.min(100, g.renown.fame + 2)
    },
  }
}

// ---------- Trading your stake ----------

export const TRADE_STEPS = [0.05, 0.1]

export function tradeProblem(s: GameState, kind: HoldKind, delta: number): string | null {
  const l = listingOf(s, kind)
  if (!l) return 'Not public'
  if (!TRADE_STEPS.includes(Math.abs(delta))) return 'Pick an amount'
  if (delta < 0 && l.ownership + delta < 0.0001) return "You don't own that much"
  if (delta > 0 && l.ownership + delta > 1.0001) return 'There aren’t that many shares out there'
  if (delta > 0 && s.money < marketCap(l) * delta * 1.03) return 'Not enough cash'
  return null
}

/** Sells shares in a block trade (a small discount) or buys them on the market (a small premium). */
export function tradeStake(s: GameState, kind: HoldKind, delta: number): Outcome | null {
  if (tradeProblem(s, kind, delta)) return null
  const l = listingOf(s, kind)!
  const name = holdingOf(s, kind)!.name
  const amount = Math.round(marketCap(l) * Math.abs(delta) * (delta < 0 ? 0.97 : 1.03))
  const after = Math.min(1, Math.max(0, l.ownership + delta))
  const lost = l.ownership > 0.5 && after <= 0.5
  return {
    text:
      delta < 0
        ? `You sold ${Math.round(-delta * 100)}% of ${name} in a block trade for ${fmtMoney(amount)}. You now own ${Math.round(after * 100)}%.${lost ? ' You no longer control the company: the board answers to all shareholders now.' : ''}`
        : `You bought ${Math.round(delta * 100)}% more of ${name} on the market for ${fmtMoney(amount)}. You now own ${Math.round(after * 100)}%.`,
    tone: 'neutral',
    money: delta < 0 ? amount : -amount,
    capitalGain: delta < 0 ? Math.round(amount * 0.6) : undefined,
    apply: (g) => {
      const x = g.holdings![kind]!.listing!
      x.ownership = after
      if (after >= 0.9999) delete g.holdings![kind]!.listing
    },
  }
}

export const PRIVATE_PREMIUM = 0.3

export function privateProblem(s: GameState, kind: HoldKind): string | null {
  const l = listingOf(s, kind)
  if (!l) return 'Not public'
  if (l.ownership < 0.5) return 'You need control (over 50%) to make a take-private offer'
  if (s.money < marketCap(l) * (1 - l.ownership) * (1 + PRIVATE_PREMIUM)) return 'Not enough cash'
  return null
}

/** Buys out every outside shareholder at a premium and delists. */
export function takePrivate(s: GameState, kind: HoldKind): Outcome | null {
  if (privateProblem(s, kind)) return null
  const l = listingOf(s, kind)!
  const cost = Math.round(marketCap(l) * (1 - l.ownership) * (1 + PRIVATE_PREMIUM))
  const name = holdingOf(s, kind)!.name
  return {
    text: `You bought out ${name}'s outside shareholders at a ${Math.round(PRIVATE_PREMIUM * 100)}% premium for ${fmtMoney(cost)}. ${l.ticker} is delisted and the company is all yours again.`,
    tone: 'good',
    money: -cost,
    apply: (g) => void delete g.holdings![kind]!.listing,
  }
}

// ---------- Moving assets in and out of a public company ----------

/** Moving an asset in: the company pays you in new shares at today's price. */
export function contributeShares(s: GameState, kind: HoldKind, value: number) {
  const l = listingOf(s, kind)
  if (!l) return null
  const shares = Math.round(value / Math.max(0.01, l.price))
  const mine = l.ownership * l.shares + shares
  return { shares, ownershipAfter: mine / (l.shares + shares) }
}

export function issueFor(g: GameState, kind: HoldKind, value: number) {
  const l = listingOf(g, kind)
  const c = contributeShares(g, kind, value)
  if (!l || !c) return
  l.shares += c.shares
  l.ownership = c.ownershipAfter
}

/** Taking an asset back out: you pay the outside shareholders their part of what it's worth. */
export function buyBackCost(s: GameState, kind: HoldKind, id: string): number {
  const l = listingOf(s, kind)
  if (!l) return 0
  const u = heldUnits(s, kind).find((x) => x.id === id)
  return u ? Math.round(Math.max(0, u.value) * (1 - l.ownership)) : 0
}

export function unitValue(s: GameState, kind: HoldKind, id: string): number {
  return Math.max(0, heldUnits(s, kind).find((x) => x.id === id)?.value ?? 0)
}

// ---------- Yearly ----------

/** Public company overhead: audit, exchange fees, the board and investor relations. */
export const publicCosts = (s: GameState, kind: HoldKind) => {
  const l = listingOf(s, kind)
  if (!l) return 0
  const revenue = sum(heldUnits(s, kind), 'revenue')
  const audit = Math.min(20e6, Math.max(400_000, 300_000 + Math.sqrt(Math.max(0, revenue)) * 120))
  return Math.round(audit + Math.min(10e6, 1_500_000 + marketCap(l) * 0.0005))
}

/**
 * Yearly, after every holding has booked its year: the outside shareholders' share of the profit
 * (they bear their share of losses too), corporate tax, public company costs, special dividends
 * for subsidiaries sold, and the share price.
 */
export function holdcoTick(s: GameState, rng: Rng): { income: number; expenses: number } {
  let income = 0
  let expenses = 0
  for (const kind of listedKinds(s)) {
    const l = listingOf(s, kind)!
    const name = holdingOf(s, kind)!.name
    const units = heldUnits(s, kind)
    const profit = sum(units, 'profit')
    const costs = publicCosts(s, kind)
    const tax = l.reit ? 0 : Math.max(0, Math.round((profit - costs) * CORP_TAX))
    const out = 1 - l.ownership
    // You already took in every subsidiary's whole profit. The company pays its overhead and tax,
    // and the outside shareholders get their part of what's left (or carry their part of a loss).
    const outside = Math.round((profit - costs - tax) * out)
    // Subsidiaries sold since last year: the outside shareholders get their cut as a special dividend.
    const now = new Set(units.map((u) => u.id))
    let special = 0
    for (const [id, v] of Object.entries(l.units)) if (!now.has(id)) special += Math.round(Math.max(0, v) * out)
    if (special) addLog(s, `${name} paid its outside shareholders ${fmtMoney(special)} from subsidiaries it sold.`, 'neutral')
    l.units = Object.fromEntries(units.map((u) => [u.id, u.value]))
    if (outside > 0) expenses += outside
    else income += -outside
    expenses += costs + tax + special
    l.last = { profit, outside, costs, tax, special }
    // The share price drifts toward fair value with the market and some noise.
    const fair = fairValue(s, kind) / Math.max(1, l.shares)
    const market = 1 + (s.stocks.change ?? 0) * 0.8
    l.price = Math.max(0.5, Math.round((l.price + (fair - l.price) * 0.4) * market * rng.float(0.92, 1.08) * 100) / 100)
    l.history = [...l.history, { year: s.character.birthYear + s.character.age, price: l.price }].slice(-10)
  }
  return { income, expenses }
}

/** For the balance sheet: outside shareholders' part of the assets, and the market's premium (or discount) on your shares. */
export function listedAdjustments(s: GameState): { label: string; value: number }[] {
  const out: { label: string; value: number }[] = []
  for (const kind of listedKinds(s)) {
    const l = listingOf(s, kind)!
    const nav = navOf(s, kind)
    out.push({ label: `Outside shareholders' part of ${holdingOf(s, kind)!.name}`, value: -Math.round(nav * (1 - l.ownership)) })
    out.push({ label: `Market ${marketCap(l) >= nav ? 'premium' : 'discount'} on your ${l.ticker} shares`, value: Math.round((marketCap(l) - nav) * l.ownership) })
  }
  return out
}

export type HoldcoAction = { type: 'hold_ipo'; kind: HoldKind; float: number } | { type: 'hold_trade'; kind: HoldKind; delta: number } | { type: 'hold_private'; kind: HoldKind }
export const HOLDCO_TYPES = ['hold_ipo', 'hold_trade', 'hold_private']

export function holdcoAction(s: GameState, rng: Rng, a: HoldcoAction): Outcome | null {
  if (a.type === 'hold_ipo') return goPublic(s, rng, a.kind, a.float)
  if (a.type === 'hold_trade') return tradeStake(s, a.kind, a.delta)
  return takePrivate(s, a.kind)
}

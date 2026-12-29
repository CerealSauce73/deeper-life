import { creditPremium } from './credit'
import type { Rng } from './rng'
import { fmtShares, isCompany, portfolioValue, stockOf } from './stocks'
import type { Bond, BondKind, GameState, OptionContract, Outcome, Stock } from './types'
import { addLog, fmtMoney, newId } from './util'

// ---------- Bonds ----------

export const BONDS: Record<BondKind, { name: string; years: number; spread: number; blurb: string; defaultRisk: number }> = {
  treasury_2: { name: '2-year Treasury', years: 2, spread: 0, defaultRisk: 0, blurb: 'Lend to the government. As safe as it gets.' },
  treasury_10: { name: '10-year Treasury', years: 10, spread: 0.008, defaultRisk: 0, blurb: 'A bit more interest, but its price swings when rates move.' },
  corporate: { name: 'Corporate bond', years: 7, spread: 0.018, defaultRisk: 0.005, blurb: 'Lend to big, solid companies.' },
  junk: { name: 'Junk bond', years: 5, spread: 0.05, defaultRisk: 0.04, blurb: 'High interest from shaky companies. Some never pay you back.' },
}

/** "Junk bond" in the middle of a sentence; Treasury keeps its capital. */
const inSentence = (name: string) => name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())

export const bondYield = (s: GameState, kind: BondKind) => Math.round((s.stocks.rate + BONDS[kind].spread) * 10_000) / 10_000

/** What a bond would sell for today: when rates rise, old bonds are worth less. */
export function bondValue(s: GameState, b: Bond): number {
  const now = bondYield(s, b.kind)
  const duration = Math.min(b.yearsLeft, 8) * 0.9
  return Math.max(0, Math.round(b.face * (1 + (b.coupon - now) * duration)))
}

export const bondsValue = (s: GameState) => s.stocks.bonds.reduce((sum, b) => sum + bondValue(s, b), 0)

export function buyBond(s: GameState, kind: BondKind, dollars: number): Outcome | null {
  if (s.character.age < 18 || dollars < 1000 || s.money < dollars) return null
  const def = BONDS[kind]
  const coupon = bondYield(s, kind)
  return {
    text: `You bought a ${fmtMoney(dollars)} ${inSentence(def.name)} paying ${(coupon * 100).toFixed(2)}% a year for ${def.years} years.`,
    tone: 'neutral',
    money: -dollars,
    apply: (g) => void g.stocks.bonds.push({ id: newId(g, 'bond'), kind, face: dollars, coupon, yearsLeft: def.years, cost: dollars }),
  }
}

export function sellBond(s: GameState, id: string): Outcome | null {
  const b = s.stocks.bonds.find((x) => x.id === id)
  if (!b) return null
  const value = bondValue(s, b)
  return {
    text: `You sold your ${inSentence(BONDS[b.kind].name)} for ${fmtMoney(value)}.`,
    tone: value >= b.cost ? 'good' : 'neutral',
    money: value,
    apply: (g) => void (g.stocks.bonds = g.stocks.bonds.filter((x) => x.id !== id)),
  }
}

// ---------- Shorts ----------

/** What it would cost to buy back every share you've shorted. */
export const shortLiability = (s: GameState) => Object.entries(s.stocks.shorts).reduce((sum, [t, p]) => sum + (stockOf(s, t)?.price ?? 0) * p.shares, 0)

const shortable = (st: Stock | undefined): st is Stock => !!st && !st.businessId && st.sector !== 'index'

/** Borrow shares and sell them now, hoping to buy them back cheaper. Your broker wants half the value as collateral. */
export function shortStock(s: GameState, ticker: string, dollars: number): Outcome | null {
  const st = stockOf(s, ticker)
  if (!shortable(st) || s.character.age < 18 || dollars <= 0) return null
  if (accountEquity(s) < (shortLiability(s) + dollars) * 0.5) return null
  const shares = st.sector === 'crypto' ? Math.floor((dollars / st.price) * 10_000) / 10_000 : Math.floor(dollars / st.price)
  if (shares <= 0) return null
  const proceeds = Math.round(shares * st.price * 100) / 100
  return {
    text: `You shorted ${fmtShares(shares)} ${st.ticker} at ${fmtMoney(st.price)}, collecting ${fmtMoney(proceeds)}. If it rises, you lose.`,
    tone: 'neutral',
    money: proceeds,
    apply: (g) => {
      const p = g.stocks.shorts[ticker] ?? { shares: 0, entry: 0 }
      p.entry = (p.entry * p.shares + st.price * shares) / (p.shares + shares)
      p.shares += shares
      g.stocks.shorts[ticker] = p
    },
  }
}

export function coverShort(s: GameState, ticker: string): Outcome | null {
  const st = stockOf(s, ticker)
  const p = s.stocks.shorts[ticker]
  if (!st || !p) return null
  const cost = Math.round(p.shares * st.price * 100) / 100
  const gain = (p.entry - st.price) * p.shares
  return {
    text: `You bought back ${fmtShares(p.shares)} ${ticker} to close your short for ${fmtMoney(cost)}: ${gain >= 0 ? 'a profit' : 'a loss'} of ${fmtMoney(Math.abs(gain))}.`,
    tone: gain >= 0 ? 'good' : 'bad',
    money: -cost,
    apply: (g) => void delete g.stocks.shorts[ticker],
  }
}

// ---------- Margin ----------

export const marginRate = (s: GameState) => Math.max(0.01, s.stocks.rate + 0.025 + creditPremium(s) / 2)
/** Your broker lends up to half of what your stocks are worth. */
export const marginLimit = (s: GameState) => Math.max(0, Math.floor((portfolioValue(s) * 0.5 - s.stocks.marginDebt) / 1000) * 1000)

/** Cash, stocks and bonds, minus what you owe your broker. */
export function accountEquity(s: GameState): number {
  return s.money + portfolioValue(s) + bondsValue(s) - s.stocks.marginDebt - shortLiability(s)
}

export function borrowMargin(s: GameState, amount: number): Outcome | null {
  if (amount <= 0 || amount > marginLimit(s)) return null
  return {
    text: `You borrowed ${fmtMoney(amount)} from your broker against your stocks at ${(marginRate(s) * 100).toFixed(1)}%.`,
    tone: 'neutral',
    money: amount,
    apply: (g) => void (g.stocks.marginDebt += amount),
  }
}

export function repayMargin(s: GameState): Outcome | null {
  const debt = s.stocks.marginDebt
  if (debt <= 0) return null
  const pay = Math.min(debt, Math.max(0, s.money))
  if (pay <= 0) return null
  return {
    text: pay === debt ? `You paid off your ${fmtMoney(debt)} margin loan.` : `You paid ${fmtMoney(pay)} toward your margin loan.`,
    tone: 'neutral',
    money: -pay,
    apply: (g) => void (g.stocks.marginDebt -= pay),
  }
}

// ---------- Options ----------

export type Moneyness = 'atm' | 'otm'

const volatility = (st: Stock) => (st.sector === 'crypto' ? 0.9 : st.sector === 'index' ? 0.16 : 0.15 + st.beta * 0.12)

/** A rough one-year option price: about 40% of a year's expected swing, less when the strike is further away. */
export function optionQuote(st: Stock, kind: 'call' | 'put', moneyness: Moneyness) {
  const strike = Math.round(st.price * (moneyness === 'atm' ? 1 : kind === 'call' ? 1.15 : 0.85) * 100) / 100
  const premium = Math.max(0.01, Math.round(st.price * volatility(st) * 0.4 * (moneyness === 'atm' ? 1 : 0.5) * 100) / 100)
  return { strike, premium }
}

export function buyOption(s: GameState, ticker: string, kind: 'call' | 'put', moneyness: Moneyness, dollars: number): Outcome | null {
  const st = stockOf(s, ticker)
  if (!st || st.businessId || s.character.age < 18 || dollars <= 0 || s.money < dollars) return null
  const q = optionQuote(st, kind, moneyness)
  // Contracts cover 100 shares, except coins, which trade in fractions.
  const lot = st.sector === 'crypto' ? 0.01 : 100
  const shares = Math.floor(dollars / (q.premium * lot)) * lot
  if (shares <= 0) return null
  const cost = Math.round(shares * q.premium * 100) / 100
  return {
    text: `You bought ${kind}s on ${fmtShares(shares)} ${ticker} at a ${fmtMoney(q.strike)} strike for ${fmtMoney(cost)}. They pay off if ${ticker} ends the year ${kind === 'call' ? 'above' : 'below'} ${fmtMoney(q.strike)}.`,
    tone: 'neutral',
    money: -cost,
    apply: (g) => void g.stocks.options.push({ id: newId(g, 'opt'), ticker, kind, strike: q.strike, shares, premium: cost, expiresAt: g.character.age + 1 }),
  }
}

export const optionPayoff = (o: OptionContract, price: number) => Math.round((o.kind === 'call' ? Math.max(0, price - o.strike) : Math.max(0, o.strike - price)) * o.shares)

// ---------- Yearly ----------

/** Coupons, maturities, defaults, option settlement and margin. Runs after prices move. Returns income. */
export function securitiesTick(s: GameState, rng: Rng): number {
  const m = s.stocks
  let income = 0
  const crash = m.change < -0.15
  for (const b of [...m.bonds]) {
    const def = BONDS[b.kind]
    if (def.defaultRisk && rng.chance(def.defaultRisk * (crash ? 3 : 1))) {
      const recovered = Math.round(b.face * 0.35)
      income += recovered
      addLog(s, `A ${inSentence(def.name)} you held defaulted. You got back ${fmtMoney(recovered)} of ${fmtMoney(b.face)}.`, 'bad')
      m.bonds = m.bonds.filter((x) => x !== b)
      continue
    }
    income += Math.round(b.face * b.coupon)
    b.yearsLeft -= 1
    if (b.yearsLeft <= 0) {
      income += b.face
      addLog(s, `A ${inSentence(def.name)} matured and paid back ${fmtMoney(b.face)}.`, 'neutral')
      m.bonds = m.bonds.filter((x) => x !== b)
    }
  }

  for (const o of m.options.filter((x) => x.expiresAt <= s.character.age)) {
    const st = stockOf(s, o.ticker)
    const pay = st ? optionPayoff(o, st.price) : 0
    income += pay
    const net = pay - o.premium
    addLog(
      s,
      pay > 0
        ? `Your ${o.ticker} ${o.kind}s paid ${fmtMoney(pay)}${net >= 0 ? `, a ${fmtMoney(net)} profit` : `, ${fmtMoney(-net)} less than you paid`}.`
        : `Your ${o.ticker} ${o.kind}s expired worthless. You lost the ${fmtMoney(o.premium)} you paid.`,
      net >= 0 ? 'good' : 'bad',
    )
  }
  m.options = m.options.filter((x) => x.expiresAt > s.character.age)

  if (m.marginDebt > 0) m.marginDebt = Math.round(m.marginDebt * (1 + marginRate(s)))
  return income
}

/**
 * When your account falls below a quarter of what you've got riding on the market,
 * the broker sells your stocks and buys back your shorts to get its money. Runs after income lands.
 */
export function marginCall(s: GameState) {
  const m = s.stocks
  const exposure = portfolioValue(s) + shortLiability(s)
  if (!(m.marginDebt > 0 || Object.keys(m.shorts).length) || exposure <= 0) return
  if (accountEquity(s) >= exposure * 0.25) return
  // Forced sales happen at bad prices.
  let cash = portfolioValue(s) * 0.95 - shortLiability(s) * 1.05 - m.marginDebt
  for (const t of Object.keys(m.holdings)) {
    const st = stockOf(s, t)
    if (st && isCompany(st)) st.price = Math.max(0.01, Math.round(st.price * 0.97 * 100) / 100)
  }
  cash = Math.round(cash)
  m.holdings = {}
  m.costBasis = {}
  m.shorts = {}
  m.marginDebt = 0
  s.money += cash
  s.flags.margin_called = true
  s.stats.happiness = Math.max(0, s.stats.happiness - 12)
  addLog(s, `MARGIN CALL. Your broker sold everything and closed your shorts${cash < 0 ? `, leaving you ${fmtMoney(-cash)} in the hole` : ''}.`, 'bad')
}

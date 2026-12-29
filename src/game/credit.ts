import { bankDiscount } from './perks'
import { bondsValue } from './securities'
import { portfolioValue, stockOf } from './stocks'
import { capitalGainsTax, recordTax } from './tax'
import type { Business, GameState, Loan, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'
import { wealthValue } from './wealth'

// ---------- Credit score ----------

export interface Credit {
  score: number
  /** Years you couldn't pay your bills. */
  missed: number
  lastMissed: number | null
  foreclosedAt: number | null
}

export const START_SCORE = 680
export const newCredit = (): Credit => ({ score: START_SCORE, missed: 0, lastMissed: null, foreclosedAt: null })
/** Older saves have no credit history yet. */
export const creditOf = (s: GameState): Credit => s.credit ?? newCredit()
const ensure = (g: GameState) => (g.credit ??= newCredit())

export const creditLabel = (n: number) => (n >= 800 ? 'Exceptional' : n >= 740 ? 'Very good' : n >= 670 ? 'Good' : n >= 580 ? 'Fair' : 'Poor')

/** Extra interest a lender charges for your score. Great credit gets a discount. */
export function creditPremium(s: GameState): number {
  if (s.character.age < 18) return 0
  const n = creditOf(s).score
  return (n >= 800 ? -0.01 : n >= 740 ? 0 : n >= 670 ? 0.01 : n >= 580 ? 0.03 : 0.06) - bankDiscount(s)
}
/** Banks won't lend at all below this. */
export const MIN_SCORE = 560

const totalDebt = (s: GameState) => s.loans.reduce((sum, l) => sum + l.balance, 0) + s.stocks.marginDebt

/** Where the score is heading, from what lenders can see. */
export function targetScore(s: GameState, worth: number): number {
  const c = creditOf(s)
  const age = s.character.age
  let n = 640 + Math.min(60, (age - 18) * 3)
  if (c.lastMissed !== null && age - c.lastMissed < 7) n -= 50 + 25 * Math.min(3, c.missed)
  const bankrupt = typeof s.flags.bankrupt === 'number' ? age - Number(s.flags.bankrupt) : null
  if (bankrupt !== null && bankrupt < 10) n -= 220 - bankrupt * 15
  if (c.foreclosedAt !== null && age - c.foreclosedAt < 7) n -= 100
  const debt = totalDebt(s)
  const assets = Math.max(1, worth + debt)
  const use = debt / assets
  n += use > 0.8 ? -50 : use > 0.5 ? -25 : use < 0.2 ? 25 : 0
  // A long record of paying loans on time.
  if (s.loans.length && (c.lastMissed === null || age - c.lastMissed >= 7)) n += 25
  if (worth > 10_000_000) n += 25
  return Math.max(300, Math.min(850, Math.round(n)))
}

/** Once a year, after the bills: did you pay, and how much do you owe? */
export function creditTick(s: GameState, worth: number) {
  if (s.character.age < 18) return
  const c = ensure(s)
  if (s.money < 0) {
    c.missed += 1
    c.lastMissed = s.character.age
  }
  if (s.flags.foreclosed && c.foreclosedAt === null) c.foreclosedAt = s.character.age
  const before = c.score
  const target = targetScore(s, worth)
  c.score = Math.round(c.score + (target - c.score) * (target < c.score ? 0.7 : 0.35))
  if (creditLabel(before) !== creditLabel(c.score) && s.character.age > 18) {
    addLog(s, `Your credit score ${c.score > before ? 'rose' : 'fell'} to ${c.score} (${creditLabel(c.score).toLowerCase()}).`, c.score > before ? 'good' : 'bad')
  }
}

// ---------- Private bank ----------

/** Rich clients borrow against their stocks and art instead of selling: no sale, no capital gains tax. */
export const PRIVATE_BANK = { minWorth: 10_000_000, minScore: 700, stockLtv: 0.5, artLtv: 0.3, companyLtv: 0.2, spread: 0.015, call: 0.7 }
/** The bank sells once the loan grows this far past what it would lend today. */
const CALL_OVER = PRIVATE_BANK.call / PRIVATE_BANK.stockLtv

const artValue = (s: GameState) => s.lifestyle.items.filter((i) => i.category === 'art').reduce((sum, i) => sum + i.value, 0)
/** Your public companies, at today's share price. */
export const listedStakes = (s: GameState): Business[] => s.businesses.filter((b) => b.listing && b.ownership > 0)
export const stakeValue = (b: Business) => (b.listing ? b.value * b.ownership : 0)
/** Founders pledge their own shares too, but one stock is riskier than a spread, so banks lend less against it. */
export const companyValue = (s: GameState) => listedStakes(s).reduce((sum, b) => sum + stakeValue(b), 0)
/** What the bank holds as security. */
export const pledged = (s: GameState) => portfolioValue(s) + bondsValue(s) + s.managed.balance + wealthValue(s) + artValue(s) + companyValue(s)
/** What the bank would lend against everything, before any margin loan. */
const lendingValue = (s: GameState) =>
  (portfolioValue(s) + bondsValue(s) + s.managed.balance + wealthValue(s)) * PRIVATE_BANK.stockLtv + artValue(s) * PRIVATE_BANK.artLtv + companyValue(s) * PRIVATE_BANK.companyLtv
/** Past this the bank starts selling. */
export const callLevel = (s: GameState) => Math.round(lendingValue(s) * CALL_OVER)
export const bankLoan = (s: GameState): Loan | undefined => s.loans.find((l) => l.kind === 'pledged')
export const bankRate = (s: GameState) => Math.max(0.01, Math.round((s.stocks.rate + PRIVATE_BANK.spread + creditPremium(s) / 2 - relationshipDiscount(s)) * 1000) / 1000)

/** Banks that both manage money and lend against it. Index shops and brokers don't lend this way. */
const LENDING_BANKS: Record<string, string> = {
  jpm: 'J.P. Morgan Private Bank',
  goldman: 'Goldman Sachs Private Wealth',
  morgan: 'Morgan Stanley Private Bank',
  ubs: 'UBS Global Wealth Management',
  merrill: 'Bank of America Private Bank',
  northern: 'Northern Trust',
  bessemer: 'Bessemer Trust',
  schwab: 'Charles Schwab Bank',
}
/** Money a lending bank manages for you: your main account, plus any slices it runs for your CIO. */
export function bankManaged(s: GameState): number {
  const firm = s.pros.advisor?.firm
  if (!firm || !LENDING_BANKS[firm]) return 0
  return s.managed.balance + (s.wealth?.slices ?? []).filter((x) => x.firm === firm).reduce((a, x) => a + x.balance, 0)
}
/** The bank lending to you: the private bank that manages your money, or a generic one. */
export const lenderName = (s: GameState) => LENDING_BANKS[s.pros.advisor?.firm ?? ''] ?? 'Your private bank'
/** The more of your money a bank manages, the cheaper it lends: up to 0.75 points off from $10M managed. */
export function relationshipDiscount(s: GameState): number {
  const m = bankManaged(s)
  if (m < 10e6) return 0
  return Math.min(0.0075, 0.0025 + 0.0025 * Math.log10(m / 10e6))
}

/** Most you can have borrowed. */
export function bankLimit(s: GameState): number {
  const raw = lendingValue(s) - s.stocks.marginDebt
  return Math.max(0, Math.floor(raw / 10_000) * 10_000)
}

export function bankProblem(s: GameState, worth: number): string | null {
  if (worth < PRIVATE_BANK.minWorth) return `Private banking starts at ${fmtMoney(PRIVATE_BANK.minWorth)} net worth.`
  if (creditOf(s).score < PRIVATE_BANK.minScore) return `Needs a credit score of ${PRIVATE_BANK.minScore}+.`
  return null
}

export function bankBorrow(s: GameState, worth: number, amount: number): Outcome | null {
  const owed = bankLoan(s)?.balance ?? 0
  if (bankProblem(s, worth) || amount <= 0 || owed + amount > bankLimit(s)) return null
  const rate = bankRate(s)
  return {
    text: `Your private bank lent you ${fmtMoney(amount)} against your portfolio at ${(rate * 100).toFixed(1)}%. You didn't sell a thing, so there's no tax to pay.`,
    tone: 'good',
    money: amount,
    apply: (g) => {
      const l = bankLoan(g)
      if (l) {
        l.balance += amount
        l.rate = rate
      } else g.loans.push({ id: newId(g, 'loan'), kind: 'pledged', balance: amount, rate, payment: 0 })
    },
  }
}

export function bankRepay(s: GameState, amount: number | 'all'): Outcome | null {
  const l = bankLoan(s)
  if (!l) return null
  const pay = Math.min(l.balance, amount === 'all' ? l.balance : amount, Math.max(0, s.money))
  if (pay <= 0) return null
  return {
    text: `You paid ${fmtMoney(pay)} back to your private bank.`,
    tone: 'neutral',
    money: -pay,
    apply: (g) => {
      const x = bankLoan(g)!
      x.balance -= pay
      if (x.balance <= 0) g.loans = g.loans.filter((y) => y !== x)
    },
  }
}

/**
 * Interest just builds up on the line; nobody makes you pay it. But if the markets fall far enough,
 * the bank sells your stocks to get back under its limit, and then you owe tax on the gains.
 */
export function bankTick(s: GameState) {
  const l = bankLoan(s)
  if (!l) return
  l.rate = bankRate(s)
  if (l.balance <= callLevel(s)) return
  const need = l.balance - lendingValue(s)
  let raised = 0
  let gains = 0
  for (const [ticker, shares] of Object.entries(s.stocks.holdings)) {
    if (raised >= need) break
    const st = stockOf(s, ticker)
    if (!st || shares <= 0) continue
    const value = shares * st.price
    const sell = Math.min(1, (need - raised) / value)
    const basis = (s.stocks.costBasis[ticker] ?? 0) * sell
    raised += value * sell
    gains += value * sell - basis
    s.stocks.holdings[ticker] = shares * (1 - sell)
    s.stocks.costBasis[ticker] = (s.stocks.costBasis[ticker] ?? 0) - basis
    if (s.stocks.holdings[ticker] <= 1e-6) {
      delete s.stocks.holdings[ticker]
      delete s.stocks.costBasis[ticker]
    }
  }
  // Then your own company's shares, which can cost you control.
  const sold: string[] = []
  for (const b of listedStakes(s)) {
    if (raised >= need) break
    const value = stakeValue(b) * 0.95
    const sell = Math.min(1, (need - raised) / value)
    raised += value * sell
    gains += value * sell
    b.ownership *= 1 - sell
    b.listing!.price = Math.round(b.listing!.price * (1 - 0.08 * sell - 0.03) * 100) / 100
    b.value = Math.round(b.listing!.price * b.listing!.shares)
    if (b.board) b.board.confidence = clamp(b.board.confidence - 10)
    sold.push(b.listing!.ticker)
  }
  raised = Math.round(raised)
  l.balance -= Math.min(raised, l.balance)
  if (l.balance > 0 && raised < need) {
    // Not enough stock: the bank takes cash for the rest.
    const rest = Math.min(l.balance, Math.round(need - raised))
    s.money -= rest
    l.balance -= rest
  }
  if (l.balance <= 0) s.loans = s.loans.filter((x) => x !== l)
  const tax = capitalGainsTax(s, gains)
  if (tax) {
    s.money -= tax
    recordTax(s, tax)
  }
  s.stats.happiness = clamp(s.stats.happiness - 5)
  addLog(s, `The markets fell and your private bank called in its loan. It sold ${fmtMoney(raised)} of your stocks${sold.length ? `, including your own ${sold.join(' and ')} shares` : ''}${tax ? `, leaving you ${fmtMoney(tax)} in capital gains tax` : ''}.`, 'bad')
}

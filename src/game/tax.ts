import { capitalGainsRate } from './places'
import { imprison } from './crime'
import type { Rng } from './rng'
import { legalShield, proTier, taxSaving } from './team'
import type { GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'

export const CAPITAL_GAINS = 0.2
export const ESTATE_EXEMPTION = 13_000_000
export const ESTATE_RATE = 0.4
export const TRUST_COST = 75_000
/** Offshore shells cut income tax a lot more than any accountant. */
export const OFFSHORE_SAVING = 0.45

/** Share of income tax you avoid: your accountant, plus offshore shells if you're routing income. */
export const incomeTaxSaving = (s: GameState) => Math.min(0.85, taxSaving(s) + (s.offshore.routing && s.offshore.balance > 0 ? OFFSHORE_SAVING : 0))

/** Tax owed on a profitable sale. */
export function capitalGainsTax(s: GameState, gain: number): number {
  if (gain <= 0) return 0
  return Math.round(gain * capitalGainsRate(s) * (1 - incomeTaxSaving(s)))
}

export const recordTax = (s: GameState, amount: number) => void (s.lastYear.taxes = (s.lastYear.taxes ?? 0) + amount)

// ---------- Offshore ----------

export function moveOffshore(s: GameState, amount: number): Outcome | null {
  if (s.character.age < 21 || amount <= 0 || s.money < amount) return null
  return {
    text: `You wired ${fmtMoney(amount)} to a numbered account in the Cayman Islands.`,
    tone: 'neutral',
    money: -amount,
    apply: (g) => void (g.offshore.balance += amount),
  }
}

export function bringHome(s: GameState): Outcome | null {
  const b = s.offshore.balance
  if (b <= 0) return null
  const fee = Math.round(b * 0.02)
  return {
    text: `You brought ${fmtMoney(b - fee)} back from offshore, after ${fmtMoney(fee)} in fees.`,
    tone: 'neutral',
    money: b - fee,
    apply: (g) => void (g.offshore = { balance: 0, routing: false }),
  }
}

export function setRouting(s: GameState, on: boolean): Outcome | null {
  if (s.offshore.routing === on || (on && s.offshore.balance <= 0)) return null
  return {
    text: on ? 'Your income now flows through a web of shell companies. Your tax bill shrinks. So does your margin for error.' : 'You stopped routing income offshore.',
    tone: 'neutral',
    apply: (g) => void (g.offshore.routing = on),
  }
}

/** Yearly odds the IRS unravels your offshore setup. */
export function irsOdds(s: GameState): number {
  if (s.offshore.balance <= 0) return 0
  const big = Math.min(0.08, s.offshore.balance / 500_000_000)
  return Math.max(0.01, (s.offshore.routing ? 0.09 : 0.03) + big - proTier(s, 'accountant') * 0.015)
}

/** Interest on offshore money and the risk of getting caught. */
export function offshoreTick(s: GameState, rng: Rng) {
  const o = s.offshore
  if (o.balance <= 0) return
  o.balance = Math.round(o.balance * (1.03 + (rng.next() - 0.5) * 0.04))
  if (!rng.chance(irsOdds(s))) return
  const seized = Math.round(o.balance * 0.5)
  const penalty = Math.round(seized * 0.6 * legalShield(s).fines)
  s.money -= penalty
  o.balance = 0
  o.routing = false
  s.renown.image = clamp(s.renown.image - 20)
  s.renown.fame = clamp(s.renown.fame + 10)
  s.flags.tax_evasion = true
  addLog(s, `The IRS uncovered your offshore accounts. They seized ${fmtMoney(seized)} and fined you ${fmtMoney(penalty)}. It was all over the news.`, 'bad')
  if (seized > 2_000_000 && rng.chance(0.35 * legalShield(s).jail)) imprison(s, rng, 3, 'tax evasion')
}

// ---------- Estate ----------

export function setUpTrust(s: GameState): Outcome | null {
  if (s.trust || s.character.age < 21 || s.money < TRUST_COST) return null
  return {
    text: `Your lawyers set up a family trust for ${fmtMoney(TRUST_COST)}. Your heirs will pay far less estate tax.`,
    tone: 'good',
    money: -TRUST_COST,
    apply: (g) => void (g.trust = true),
  }
}

/** Splits a fortune at death between the tax collector, your foundation and your heirs. */
export function settleEstate(gross: number, trust: boolean, foundation: number) {
  const taxable = Math.max(0, gross - ESTATE_EXEMPTION)
  const tax = Math.round(taxable * ESTATE_RATE * (trust ? 0.4 : 1))
  return { gross, tax, charity: foundation, heirs: Math.max(0, gross - tax) }
}

import type { Action } from '../game/engine'
import type { GameState } from '../game/types'
import { fmtMoney } from '../game/util'

/** What every Business & Investing screen gets. */
export interface ScreenProps {
  game: GameState
  run: (a: Action) => void
  locked: boolean
}

export const pct = (n: number, digits = 0) => `${(n * 100).toFixed(digits)}%`

/** $950, $12.3K style money for tight spaces; millions and billions get a suffix. */
export const compact = (n: number) => {
  const sign = n < 0 ? '-' : ''
  const a = Math.abs(n)
  if (a >= 1e12) return `${sign}$${(a / 1e12).toFixed(a >= 1e13 ? 0 : 1)}T`
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(1)}B`
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(1)}M`
  return fmtMoney(n)
}

/** Accounting style: losses in parentheses. */
export const ledger = (n: number) => (n < 0 ? `(${fmtMoney(-n)})` : n === 0 ? '-' : fmtMoney(n))

/** Share prices keep their cents, which matters for penny stocks and coins. */
export const fmtPrice = (n: number) => (Math.abs(n) < 100 ? `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : fmtMoney(n))

/** 1.2M, 45K style counts for fans and followers. */
export const count = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}K` : Math.round(n).toLocaleString('en-US'))

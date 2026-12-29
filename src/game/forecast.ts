import { booksOf, financeTick } from './money'
import { Rng } from './rng'
import type { GameState } from './types'

/** Lines you set yourself or sign up for: these are known in advance when they come out the same in every trial. */
const KNOWABLE = new Set([
  'Salary',
  'Salary from your companies',
  'Saved for retirement',
  'Pension',
  'Social Security',
  'Military pay',
  "Spouse's pay",
  'Alimony and child support',
  'Flat tax',
  "Directors' fees",
  'Lawyer, accountant and advisor',
  'Toys, staff, security and offices',
  'Club dues',
  'Government salary',
  'Lobbying',
  'Circle dues',
  'Food, bills and transport',
  'Retirement home',
  'Housing and property costs',
  'Raising kids',
  'Parent care',
  'Loan payments',
])

export interface ForecastLine {
  label: string
  low: number
  high: number
  /** Known in advance: salaries, loan payments, staff, dues, upkeep. */
  fixed: boolean
  /** What it came to last year, if it showed up. */
  last?: number
  /** Its parts, each as a low-high range. */
  parts?: Record<string, [number, number]>
}

export interface Forecast {
  lines: ForecastLine[]
  /** Change in cash over the year, from worst to best case. */
  low: number
  high: number
  /** Just the known lines, added up. */
  fixedNet: number
}

/** Trials run to see how much each line can swing. */
export const FORECAST_RUNS = 7
/** Lines driven by markets and the world vary more than a handful of trials shows. */
const MIN_SPREAD = 0.15

/**
 * Next year's money in and out, found by playing the year's finances forward on copies of the game.
 * Anything the same in every trial and under your control is shown as a fixed amount; the rest as a range.
 */
export function forecast(s: GameState, runs = FORECAST_RUNS): Forecast {
  const results: Record<string, number>[] = []
  const details: Record<string, Record<string, number>>[] = []
  const totals: number[] = []
  for (let i = 0; i < runs; i++) {
    const g = structuredClone(s)
    // Leave out what already happened this year: the forecast is only the year-end money.
    g.books = []
    g.pending = []
    const start = g.money
    financeTick(g, new Rng(9_001 + i * 7_919))
    const year = g.books![g.books!.length - 1]
    results.push(year?.lines ?? {})
    details.push(year?.detail ?? {})
    totals.push(g.money - start)
  }
  const books = booksOf(s)
  const last = books[books.length - 1]?.lines ?? {}
  const labels = [...new Set(results.flatMap((r) => Object.keys(r)))]
  const lines = labels.map((label): ForecastLine => {
    const values = results.map((r) => r[label] ?? 0)
    let low = Math.min(...values)
    let high = Math.max(...values)
    const fixed = KNOWABLE.has(label) && low === high
    if (!fixed) {
      const mid = (low + high) / 2
      const pad = Math.abs(mid) * MIN_SPREAD
      if (high - low < pad * 2) {
        low = Math.round(mid - pad)
        high = Math.round(mid + pad)
      }
    }
    const subs = [...new Set(details.flatMap((d) => Object.keys(d[label] ?? {})))]
    const parts = subs.length
      ? Object.fromEntries(
          subs.map((k): [string, [number, number]] => {
            const v = details.map((d) => d[label]?.[k] ?? 0)
            return [k, [Math.min(...v), Math.max(...v)]]
          }),
        )
      : undefined
    return { label, low, high, fixed, last: last[label], parts }
  })
  // Money in first, biggest first; then money out.
  lines.sort((a, b) => Number(b.high > 0) - Number(a.high > 0) || Math.abs(b.high + b.low) - Math.abs(a.high + a.low))
  const fixedNet = lines.filter((l) => l.fixed).reduce((sum, l) => sum + l.low, 0)
  const spread = lines.filter((l) => !l.fixed).reduce((sum, l) => sum + (l.high - l.low), 0)
  const mid = totals.reduce((a, b) => a + b, 0) / totals.length
  return { lines, low: Math.round(Math.min(...totals, mid - spread / 2)), high: Math.round(Math.max(...totals, mid + spread / 2)), fixedNet }
}

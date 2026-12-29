import { addLog } from './util'
import { Rng, WORLD, worldRng } from './rng'
import type { GameState } from './types'

// ---------- The economy ----------
// One business cycle the whole world shares: booms, slowdowns, recessions and recoveries. It sets the
// central bank's rate, unemployment and growth, and those reach your job, your home's value, the rate on
// new loans, your companies' sales and the stock market. It runs on world luck, so an Age Down replays it.

export type EconPhase = 'boom' | 'expansion' | 'slowdown' | 'recession' | 'recovery'

export interface EconYear {
  year: number
  phase: EconPhase
  /** Real GDP growth, e.g. 0.025. */
  growth: number
  unemployment: number
  /** The central bank's rate. */
  rate: number
  /** Home prices and stocks that year, filled in as they move. */
  housing?: number
  stocks?: number
}

export interface Economy {
  phase: EconPhase
  /** Years in the current phase. */
  years: number
  growth: number
  unemployment: number
  /** Last 40 years, oldest first. */
  history: EconYear[]
}

export const PHASES: Record<EconPhase, { label: string; growth: number; jobless: number; rate: number; stocks: number; housing: number; layoffs: number; hiring: number; raise: number; blurb: string }> = {
  boom: { label: 'Boom', growth: 0.042, jobless: 0.036, rate: 0.055, stocks: 0.05, housing: 0.05, layoffs: 0.6, hiring: 0.06, raise: 0.035, blurb: 'Everyone is hiring and spending. Prices run hot, and the central bank is raising rates to cool things down.' },
  expansion: { label: 'Steady growth', growth: 0.026, jobless: 0.042, rate: 0.042, stocks: 0.02, housing: 0.01, layoffs: 0.85, hiring: 0.02, raise: 0.025, blurb: 'A normal, healthy economy: jobs are there for people who look, and pay creeps up.' },
  slowdown: { label: 'Slowdown', growth: 0.011, jobless: 0.048, rate: 0.038, stocks: -0.06, housing: -0.015, layoffs: 1.3, hiring: -0.03, raise: 0.015, blurb: "Growth is stalling. Companies freeze hiring and investors get nervous. It may pass, or it may tip into a recession." },
  recession: { label: 'Recession', growth: -0.024, jobless: 0.085, rate: 0.012, stocks: -0.17, housing: -0.05, layoffs: 3, hiring: -0.12, raise: 0, blurb: 'The economy is shrinking. Layoffs are everywhere, raises are frozen, home prices sag and banks are careful. Rates are cut to the bone, so it is a good time to borrow if you can.' },
  recovery: { label: 'Recovery', growth: 0.03, jobless: 0.066, rate: 0.018, stocks: 0.1, housing: 0.02, layoffs: 1.4, hiring: -0.05, raise: 0.01, blurb: 'Things are getting better. Stocks usually lead the way back, while jobs come back slowly. Rates are still low.' },
}

/** Where the cycle goes next, by phase: chance of each next phase. */
const NEXT: Record<EconPhase, [EconPhase, number][]> = {
  expansion: [['expansion', 0.7], ['boom', 0.12], ['slowdown', 0.18]],
  boom: [['boom', 0.5], ['slowdown', 0.32], ['recession', 0.18]],
  slowdown: [['recession', 0.5], ['expansion', 0.5]],
  recession: [['recession', 0.28], ['recovery', 0.72]],
  recovery: [['recovery', 0.25], ['expansion', 0.75]],
}

export function economyOf(s: GameState): Economy {
  if (!s.economy) {
    s.economy = { phase: 'expansion', years: 3, growth: 0.025, unemployment: 0.042, history: [] }
  }
  return s.economy
}

/** Read-only: the phase now, without creating anything (old saves start in steady growth). */
export const phaseOf = (s: GameState): EconPhase => s.economy?.phase ?? 'expansion'
export const phaseInfo = (s: GameState) => PHASES[phaseOf(s)]

const round = (x: number, d = 1000) => Math.round(x * d) / d

/** Moves the cycle a year. Runs before jobs and money, so this year's numbers count everywhere. */
export function economyTick(s: GameState, forced?: EconPhase | null): void {
  const e = economyOf(s)
  const w: Rng = worldRng(s, WORLD.economy)
  const before = e.phase
  let next = before
  if (forced) next = forced
  else {
    // Recessions rarely last past two years; booms can't run forever.
    let r = w.next()
    for (const [p, odds] of NEXT[before]) {
      let o = odds
      if (before === 'recession' && p === 'recession' && e.years >= 2) o = 0.08
      if (before === 'boom' && p === 'boom' && e.years >= 3) o = 0.2
      if (r < o) {
        next = p
        break
      }
      r -= o
    }
  }
  e.years = next === before ? e.years + 1 : 1
  e.phase = next
  const ph = PHASES[next]
  e.growth = round(ph.growth + (w.next() - 0.5) * 0.014)
  e.unemployment = round(Math.max(0.03, e.unemployment + (ph.jobless - e.unemployment) * 0.6 + (w.next() - 0.5) * 0.006))
  // The central bank moves toward where it wants rates, a step at a time (cuts come faster than hikes).
  const m = s.stocks
  const step = ph.rate < m.rate ? 0.75 : 0.45
  m.rate = round(Math.max(0.0025, Math.min(0.1, m.rate + (ph.rate - m.rate) * step + (w.next() - 0.5) * 0.004)))
  e.history.push({ year: s.character.birthYear + s.character.age, phase: next, growth: e.growth, unemployment: e.unemployment, rate: m.rate })
  if (e.history.length > 40) e.history.splice(0, e.history.length - 40)
  if (next !== before && s.character.age >= 14) {
    const pct = (x: number) => `${(x * 100).toFixed(1)}%`
    const news: Partial<Record<EconPhase, [string, 'good' | 'bad' | 'neutral']>> = {
      recession: [`📉 The economy has fallen into a recession. Unemployment is ${pct(e.unemployment)} and the central bank cut rates to ${pct(m.rate)}.`, 'bad'],
      slowdown: [`The economy is slowing down. Companies are freezing hiring.`, 'neutral'],
      boom: [`📈 The economy is booming. Unemployment is down to ${pct(e.unemployment)}, and rates are rising to ${pct(m.rate)}.`, 'good'],
      recovery: [`The recession is over. The economy is starting to recover.`, 'good'],
    }
    const n = news[next]
    if (n) addLog(s, n[0], n[1])
  }
}

/** Records how stocks and homes did this year in the history row. */
export function noteMarkets(s: GameState) {
  const row = s.economy?.history[s.economy.history.length - 1]
  if (!row) return
  row.stocks = s.stocks.change
  row.housing = s.market.change
}

/** Shift to the stock market's year from the cycle. */
export const stockTilt = (s: GameState) => phaseInfo(s).stocks
/** Shift to home prices from the cycle. */
export const housingTilt = (s: GameState) => phaseInfo(s).housing
/** How much more (or less) likely layoffs are than usual. */
export const layoffFactor = (s: GameState) => phaseInfo(s).layoffs
/** Added to the odds of getting hired. */
export const hiringShift = (s: GameState) => phaseInfo(s).hiring
/** Yearly cost-of-living raise. */
export const yearlyRaise = (s: GameState) => phaseInfo(s).raise
/**
 * How strong demand is for businesses: about +3% in a normal year, double digits down in a deep recession.
 * A company multiplies this by how cyclical it is.
 */
export const demandSwing = (s: GameState) => (s.economy ? round(0.03 + (s.economy.growth - 0.026) * 2.5) : 0.03)
/** What new loans cost on top of their usual rate: they follow the central bank. Loans already taken keep their rate. */
export const loanShift = (s: GameState) => round(Math.max(-0.025, Math.min(0.04, (s.stocks.rate - 0.04) * 0.8)), 10000)
/** A typical 30-year mortgage rate right now. */
export const mortgageRate = (s: GameState) => round(0.055 + loanShift(s), 10000)

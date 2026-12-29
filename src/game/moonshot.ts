import { contribute } from './accounting'
import type { Rng } from './rng'
import type { Business, BusinessType, GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'

// Moonshot companies: SpaceX, Commonwealth Fusion, OpenAI, IonQ, Moderna in its early years. They earn
// almost nothing for years and burn hundreds of millions chasing milestones. Each milestone is a bet:
// spend enough to try, and it works or it doesn't (a failed launch costs you part of the work). Hit one
// and investors re-price the whole company, and some open a real business line.

export type MoonType = 'space' | 'fusion' | 'ai_lab' | 'quantum' | 'biotech'
export const MOON_TYPES: MoonType[] = ['space', 'fusion', 'ai_lab', 'quantum', 'biotech']
export const isMoon = (t: BusinessType): t is MoonType => (MOON_TYPES as string[]).includes(t)

export interface Milestone {
  id: string
  label: string
  /** Total spend it takes to be ready to try. */
  cost: number
  odds: number
  /** What investors think the company is worth once it's done. */
  value: number
  /** A business line it opens: starts at the first number and can grow to the second. */
  stream?: { label: string; start: number; cap: number }
  blurb: string
}

const m = (id: string, label: string, cost: number, odds: number, value: number, blurb: string, stream?: Milestone['stream']): Milestone => ({ id, label, cost, odds, value, blurb, stream })

export const MILESTONES: Record<MoonType, Milestone[]> = {
  space: [
    m('engine', 'Engine test fire', 60e6, 0.8, 300e6, 'Fire your own rocket engine on a test stand.'),
    m('orbit', 'Reach orbit', 250e6, 0.55, 1.5e9, 'SpaceX failed three times before Falcon 1 made it.', { label: 'Small satellite launches', start: 50e6, cap: 400e6 }),
    m('cargo', 'NASA cargo contract', 400e6, 0.7, 4e9, 'Fly supplies to the space station for NASA.', { label: 'NASA contracts', start: 300e6, cap: 1.5e9 }),
    m('landing', 'Land and reuse a booster', 600e6, 0.5, 15e9, 'Fly the same rocket again and launch costs fall by most of the way.', { label: 'Commercial launches', start: 500e6, cap: 4e9 }),
    m('crew', 'Fly astronauts', 1.5e9, 0.7, 40e9, 'Carry people to orbit and back.', { label: 'Crew flights', start: 300e6, cap: 1.5e9 }),
    m('internet', 'Satellite internet', 5e9, 0.75, 120e9, 'Thousands of satellites selling internet to the whole planet, like Starlink.', { label: 'Satellite internet', start: 1e9, cap: 15e9 }),
    m('heavy', 'Super-heavy rocket', 8e9, 0.45, 150e9, 'The biggest rocket ever flown, fully reusable.'),
    m('mars', 'Land on Mars', 15e9, 0.35, 200e9, 'Put a ship on Mars. History books will have your name.'),
  ],
  fusion: [
    m('magnet', 'High-field magnet', 80e6, 0.7, 500e6, 'A superconducting magnet strong enough to hold a star.'),
    m('plasma', 'Plasma record', 300e6, 0.6, 2e9, 'Hotter, longer plasma than anyone has held.'),
    m('net', 'Net energy gain', 1.2e9, 0.35, 15e9, 'More energy out than the plasma took in, which the government lab NIF did first in 2022.', {
      label: 'Government research deals',
      start: 100e6,
      cap: 400e6,
    }),
    m('pilot', 'Pilot power plant', 4e9, 0.5, 40e9, 'A plant that puts real power on the grid.', { label: 'Power sales', start: 300e6, cap: 1.5e9 }),
    m('fleet', 'Plants on the grid', 15e9, 0.7, 200e9, 'Utilities order your plants by the dozen.', { label: 'Fusion plant sales', start: 2e9, cap: 30e9 }),
  ],
  ai_lab: [
    m('model', 'First model', 50e6, 0.85, 400e6, 'Train a model good enough that developers pay for it.', { label: 'API customers', start: 20e6, cap: 200e6 }),
    m('frontier', 'Frontier model', 1e9, 0.6, 30e9, 'Match the best labs in the world.', { label: 'Enterprise deals', start: 500e6, cap: 5e9 }),
    m('app', 'App with 100M users', 2e9, 0.55, 90e9, 'A chat app that the whole world uses.', { label: 'Subscriptions', start: 2e9, cap: 20e9 }),
    m('agents', 'Agents that do real work', 6e9, 0.5, 250e9, 'AI that writes the code, files the papers and runs the errands.', { label: 'AI agents', start: 5e9, cap: 60e9 }),
    m('agi', 'AGI', 30e9, 0.2, 2e12, 'An AI as capable as a person at almost everything.'),
  ],
  quantum: [
    m('q50', '50-qubit chip', 60e6, 0.7, 500e6, 'A working chip with fifty qubits.', { label: 'Cloud access for labs', start: 10e6, cap: 80e6 }),
    m('logical', 'Logical qubit', 400e6, 0.45, 5e9, 'Error correction that actually corrects errors.', { label: 'Government contracts', start: 100e6, cap: 500e6 }),
    m('advantage', 'Useful quantum advantage', 1.5e9, 0.4, 30e9, 'Solve a real chemistry or finance problem no supercomputer can.', {
      label: 'Chemistry and finance customers',
      start: 500e6,
      cap: 5e9,
    }),
    m('fault', 'Fault-tolerant computer', 6e9, 0.35, 150e9, 'A big, reliable quantum computer. Encryption everywhere needs replacing.', { label: 'Quantum computing', start: 3e9, cap: 40e9 }),
  ],
  biotech: [
    m('animal', 'Works in animals', 40e6, 0.6, 300e6, 'Your platform (mRNA, gene editing, cell therapy) works in mice and monkeys.'),
    m('patient', 'First patient dosed', 120e6, 0.7, 1.2e9, 'The FDA lets you start human trials.'),
    m('p2', 'Phase 2 success', 300e6, 0.35, 6e9, 'It works in patients. Big pharma wants a partnership.', { label: 'Pharma partnership', start: 100e6, cap: 300e6 }),
    m('approval', 'FDA approval', 800e6, 0.6, 25e9, 'Your first drug goes on sale.', { label: 'Drug sales', start: 500e6, cap: 5e9 }),
    m('platform', 'Second drug from the platform', 1.5e9, 0.5, 60e9, "Proof it wasn't luck: the platform makes drugs, like Moderna after its vaccine.", { label: 'Second drug', start: 1e9, cap: 8e9 }),
  ],
}

export type Burn = 'lean' | 'steady' | 'all_in'
export const BURNS: Record<Burn, { label: string; mult: number; blurb: string }> = {
  lean: { label: 'Lean', mult: 0.5, blurb: 'Stretch the money. Milestones take twice as long.' },
  steady: { label: 'Steady', mult: 1, blurb: 'About three years per milestone.' },
  all_in: { label: 'All in', mult: 2, blurb: 'Spend like Musk. Twice as fast, and you will need to raise money.' },
}

export interface MoonStream {
  label: string
  revenue: number
  cap: number
}

export interface Moon {
  done: string[]
  /** Spent toward the next milestone. */
  spent: number
  burn: Burn
  streams: MoonStream[]
  /** Failed tries at the current milestone. */
  fails: number
  /** Age you last raised money. */
  raised?: number
}

export const moonOf = (b: Business): Moon => (b.moon ??= { done: [], spent: 0, burn: 'steady', streams: [], fails: 0 })
export const nextMilestone = (b: Business): Milestone | undefined => (isMoon(b.type) ? MILESTONES[b.type].find((x) => !moonOf(b).done.includes(x.id)) : undefined)
const lastDone = (b: Business) => (isMoon(b.type) ? [...MILESTONES[b.type]].reverse().find((x) => b.moon?.done.includes(x.id)) : undefined)

/** Research spending this year: about 30% of the next milestone's cost at a steady pace. */
export function moonBurn(b: Business) {
  if (!isMoon(b.type)) return 0
  const next = nextMilestone(b)
  // After the last milestone the lab keeps going at a tenth of what it used to spend.
  const base = next ? next.cost * 0.3 : (lastDone(b)?.cost ?? 0) * 0.1
  return Math.round(base * BURNS[moonOf(b).burn].mult)
}

/** What investors pay for the story: the last milestone's value plus a share of the next one, by how close you are. */
export function moonValue(b: Business) {
  if (!isMoon(b.type)) return 0
  const done = lastDone(b)?.value ?? 0
  const next = nextMilestone(b)
  const close = next ? Math.min(1, moonOf(b).spent / next.cost) : 0
  return Math.round(done + (next ? (next.value - done) * next.odds * close * 0.3 : 0))
}

/** Runs the year: spending, milestone tries and the business lines. Sets the company's size from its sales. */
export function moonshotYear(s: GameState, b: Business, rng: Rng, sk: number, boost: number) {
  const mo = moonOf(b)
  const next = nextMilestone(b)
  if (next) {
    mo.spent += moonBurn(b)
    if (mo.spent >= next.cost) {
      const odds = Math.min(0.95, next.odds + (sk - 50) / 300 + boost + mo.fails * 0.08)
      if (rng.chance(odds)) {
        mo.done.push(next.id)
        mo.spent = 0
        mo.fails = 0
        b.reputation = clamp(b.reputation + 12)
        s.renown.fame = clamp(s.renown.fame + (next.value >= 50e9 ? 6 : next.value >= 5e9 ? 3 : 1))
        s.stats.happiness = clamp(s.stats.happiness + 8)
        if (next.stream) mo.streams.push({ label: next.stream.label, revenue: next.stream.start, cap: next.stream.cap })
        addLog(
          s,
          `${b.name} did it: ${next.label.toLowerCase()}. Investors now value it around ${fmtMoney(next.value)}.${next.stream ? ` It opens a new business: ${next.stream.label}.` : ''}`,
          'good',
        )
      } else {
        mo.spent = Math.round(mo.spent * 0.6)
        mo.fails += 1
        b.reputation = clamp(b.reputation - 6)
        s.stats.happiness = clamp(s.stats.happiness - 6)
        addLog(
          s,
          `${b.name}'s try at "${next.label.toLowerCase()}" failed. ${b.type === 'space' ? 'The rocket blew up on the pad.' : 'Months of work were lost.'} It'll take more money to try again.`,
          'bad',
        )
      }
    }
  }
  for (const x of mo.streams) x.revenue = Math.round(Math.min(x.cap, x.revenue * rng.float(1.2, 1.6)))
  const revenue = mo.streams.reduce((sum, x) => sum + x.revenue, 0)
  b.scale = Math.max(1, 1 + revenue / 1e6)
}

/** Venture investors who back each kind of moonshot. */
const VCS: Record<MoonType, string[]> = {
  space: ['Founders Fund', 'Andreessen Horowitz', 'Fidelity', 'Valor Equity Partners'],
  fusion: ['Breakthrough Energy Ventures', 'Google Ventures', 'Khosla Ventures', 'Tiger Global'],
  ai_lab: ['Sequoia Capital', 'Andreessen Horowitz', 'Thrive Capital', 'Microsoft', 'Nvidia'],
  quantum: ['Lux Capital', 'Khosla Ventures', 'In-Q-Tel', 'Google Ventures'],
  biotech: ['ARCH Venture Partners', 'Flagship Pioneering', 'Third Rock Ventures', 'RA Capital'],
}

export const RAISE_STAKES = [0.1, 0.2] as const

export function raiseProblem(s: GameState, id: string): string | null {
  const b = s.businesses.find((x) => x.id === id)
  if (!b || !isMoon(b.type)) return 'Not a moonshot.'
  if (b.listing) return 'It is public: sell shares on the market instead.'
  if (b.ownership < 0.15) return "You'd lose control: you own too little to sell more."
  if (b.moon?.raised === s.character.age) return 'You already raised this year.'
  return null
}

export const raiseOdds = (b: Business) => Math.min(0.92, 0.45 + moonOf(b).done.length * 0.1 + (b.reputation - 50) / 200 - moonOf(b).fails * 0.05)

export function raiseRound(s: GameState, rng: Rng, id: string, stake: number): Outcome | null {
  if (raiseProblem(s, id) || !RAISE_STAKES.includes(stake as 0.1)) return null
  const b = s.businesses.find((x) => x.id === id)!
  const type = b.type as MoonType
  if (!rng.chance(raiseOdds(b)))
    return {
      text: `You pitched ${b.name} up and down Sand Hill Road. Nobody would lead the round this year.`,
      tone: 'bad',
      stats: { happiness: -4 },
      apply: (g) => void (moonOf(g.businesses.find((x) => x.id === id)!).raised = g.character.age),
    }
  const pre = Math.max(moonValue(b), b.lastYear.revenue * 10, 50e6) + Math.max(0, b.cash)
  const cash = Math.round((pre * stake) / (1 - stake) / 1e5) * 1e5
  const lead = rng.pick(VCS[type])
  return {
    text: `${lead} led a ${fmtMoney(cash)} round in ${b.name} at a ${fmtMoney(pre)} valuation, for ${stake * 100}% of the company.`,
    tone: 'good',
    stats: { happiness: 5 },
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === id)!
      x.ownership *= 1 - stake
      for (const h of x.shareholders) h.share *= 1 - stake
      x.shareholders.push({ name: lead, kind: 'investor', share: stake, invested: cash })
      contribute(x, cash)
      moonOf(x).raised = g.character.age
    },
  }
}

export function setBurn(s: GameState, id: string, burn: Burn): Outcome | null {
  const b = s.businesses.find((x) => x.id === id)
  if (!b || !isMoon(b.type) || !BURNS[burn]) return null
  return { text: '', apply: (g) => void (moonOf(g.businesses.find((x) => x.id === id)!).burn = burn) }
}

export type MoonAction = { type: 'moon_burn'; id: string; burn: Burn } | { type: 'moon_raise'; id: string; stake: number }
export const MOON_ACTIONS = ['moon_burn', 'moon_raise']
export const moonAction = (s: GameState, rng: Rng, a: MoonAction) => (a.type === 'moon_burn' ? setBurn(s, a.id, a.burn) : raiseRound(s, rng, a.id, a.stake))

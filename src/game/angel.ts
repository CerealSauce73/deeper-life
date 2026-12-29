import { investorRep } from './business'
import { proTier } from './team'
import { Rng, mixSeed } from './rng'
import { capitalGainsTax, recordTax } from './tax'
import type { Angel, AngelDeal, GameState, Outcome, Sector, StartupStage } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'

interface StageDef {
  label: string
  valuation: [number, number]
  check: [number, number]
  /** Yearly odds before quality adjusts them. */
  fail: number
  raise: number
  exit: number
  next: StartupStage | null
}

export const STAGES: Record<StartupStage, StageDef> = {
  pre_seed: { label: 'Pre-seed', valuation: [2e6, 8e6], check: [10_000, 100_000], fail: 0.15, raise: 0.36, exit: 0.03, next: 'seed' },
  seed: { label: 'Seed', valuation: [8e6, 25e6], check: [25_000, 500_000], fail: 0.12, raise: 0.34, exit: 0.05, next: 'series_a' },
  series_a: { label: 'Series A', valuation: [30e6, 100e6], check: [250_000, 5e6], fail: 0.09, raise: 0.3, exit: 0.08, next: 'series_b' },
  series_b: { label: 'Series B', valuation: [100e6, 400e6], check: [1e6, 20e6], fail: 0.07, raise: 0.28, exit: 0.1, next: 'series_c' },
  series_c: { label: 'Series C', valuation: [400e6, 1.5e9], check: [5e6, 50e6], fail: 0.05, raise: 0.24, exit: 0.14, next: 'late' },
  late: { label: 'Late stage', valuation: [1.5e9, 10e9], check: [10e6, 100e6], fail: 0.03, raise: 0.1, exit: 0.22, next: null },
}

const SECTORS: Sector[] = ['tech', 'tech', 'tech', 'health', 'finance', 'energy', 'retail', 'food', 'media', 'industrial']
const NAME_A = [
  'Nimbus',
  'Brightwave',
  'Kinetic',
  'Lumen',
  'Parallel',
  'Orbit',
  'Sprout',
  'Cobalt',
  'Juniper',
  'Atlas',
  'Ember',
  'Quill',
  'Harbor',
  'Pixel',
  'Vela',
  'Stride',
]
const NAME_B: Record<string, string[]> = {
  tech: ['AI', 'Labs', 'Cloud', 'Robotics', 'Data', 'Security'],
  health: ['Bio', 'Health', 'Therapeutics', 'Diagnostics'],
  finance: ['Pay', 'Capital', 'Ledger', 'Money'],
  energy: ['Power', 'Solar', 'Grid', 'Fusion'],
  retail: ['Goods', 'Shop', 'Supply'],
  food: ['Kitchen', 'Foods', 'Farms'],
  media: ['Studios', 'Media', 'Stream'],
  industrial: ['Works', 'Dynamics', 'Systems'],
}
const PITCHES: Record<string, string[]> = {
  tech: [
    'AI that writes legal contracts',
    'Software for small restaurants',
    'Delivery robots for apartment buildings',
    'Cybersecurity for hospitals',
    'A coding assistant for kids',
  ],
  health: ['A blood test that spots cancer early', 'Weight-loss pills with fewer side effects', 'Telehealth for rural towns', 'Gene therapy for blindness'],
  finance: ['A bank for gig workers', 'Instant payments for small businesses', 'Investing app for teenagers', 'Insurance priced by AI'],
  energy: ['Cheap home batteries', 'A small fusion reactor', 'Solar roof tiles', 'EV charging in parking lots'],
  retail: ['Rental clothes by subscription', 'A grocery app with 15-minute delivery', 'Secondhand sneakers marketplace'],
  food: ['Lab-grown chicken', 'Vertical farms in old warehouses', 'Healthy frozen meals for kids'],
  media: ['A streaming service for anime', 'A podcast network', 'Video games made by AI'],
  industrial: ['3D-printed houses', 'Drones that inspect bridges', 'Self-driving trucks'],
}

export const newAngel = (): Angel => ({ deals: [], stakes: [], invested: 0, returned: 0, exits: 0, failures: 0 })

export const READ_LABELS = ['Weak', 'Shaky', 'Okay', 'Promising', 'Hot'] as const
export const readLabel = (r: number) => READ_LABELS[Math.max(0, Math.min(4, Math.floor(r * 5)))]

/** How fuzzy your read on a founder is: smarts, an MBA, a good advisor and past exits all sharpen it. */
export function readNoise(s: GameState): number {
  const sharp =
    (s.stats.smarts - 50) / 400 + (s.education.degrees.includes('mba') ? 0.05 : 0) + proTier(s, 'advisor') * 0.06 + Math.min(0.1, s.angel.exits * 0.02)
  return Math.max(0.05, 0.35 - sharp)
}

export const angelValue = (s: GameState) => s.angel.stakes.reduce((sum, x) => sum + x.stake * x.valuation, 0)

/** Keeps a 0-1 score in range without rounding it (unlike clamp, which works in whole points). */
const unit = (n: number) => Math.max(0, Math.min(0.999, n))
const round = (n: number, to: number) => Math.round(n / to) * to
const between = (rng: Rng, [lo, hi]: [number, number]) => Math.exp(rng.float(Math.log(lo), Math.log(hi)))

/** This year's startups looking for money. The same deals show up if you age down and come back. */
export function refreshDeals(s: GameState, rng: Rng) {
  const worth = s.money + angelValue(s)
  const count = 3 + (worth > 10e6 ? 1 : 0) + (s.renown.fame > 40 ? 1 : 0) + (s.angel.exits >= 2 ? 1 : 0)
  const noise = readNoise(s)
  s.angel.deals = Array.from({ length: count }, () => makeDeal(s, rng, worth, noise))
}

/** A round a friend gets you into: better companies, bigger checks. */
export function exclusiveDeal(s: GameState, rng: Rng) {
  s.angel.deals.push(makeDeal(s, rng, (s.money + angelValue(s)) * 3, readNoise(s), 0.45))
}

function makeDeal(s: GameState, rng: Rng, worth: number, noise: number, floor = 0): AngelDeal {
  const stage = rng.weighted<StartupStage>([
    { item: 'pre_seed', weight: 3 },
    { item: 'seed', weight: 3 },
    { item: 'series_a', weight: 2 },
    { item: 'series_b', weight: worth > 20e6 ? 2 : 0.5 },
    { item: 'series_c', weight: worth > 100e6 ? 1.5 : 0.2 },
    { item: 'late', weight: worth > 500e6 ? 1 : 0.1 },
  ])!
  const def = STAGES[stage]
  const sector = rng.pick(SECTORS)
  // Most startups are average; a few are great.
  const quality = floor + (1 - floor) * Math.pow(rng.next(), 1.4)
  const valuation = round(between(rng, def.valuation) * (0.8 + quality * 0.4), 100_000)
  const minCheck = def.check[0]
  const maxCheck = round(Math.min(valuation * 0.1, between(rng, [def.check[0] * 3, def.check[1]])), 5_000)
  const read = unit(quality + (rng.next() - 0.5) * 2 * noise)
  const deal: AngelDeal = {
    id: newId(s, 'deal'),
    name: `${rng.pick(NAME_A)} ${rng.pick(NAME_B[sector])}`,
    sector,
    pitch: rng.pick(PITCHES[sector]),
    stage,
    valuation,
    minCheck,
    maxCheck: Math.max(minCheck, maxCheck),
    quality,
    read,
  }
  return deal
}

export function investAngel(s: GameState, dealId: string, amount: number): Outcome | null {
  const d = s.angel.deals.find((x) => x.id === dealId)
  if (!d || s.character.age < 18 || amount < d.minCheck || amount > d.maxCheck || s.money < amount) return null
  const stake = amount / d.valuation
  return {
    text: `You invested ${fmtMoney(amount)} in ${d.name} at a ${fmtMoney(d.valuation)} valuation, for ${(stake * 100).toFixed(stake < 0.01 ? 2 : 1)}% of the company.`,
    tone: 'good',
    money: -amount,
    apply: (g) => {
      g.angel.deals = g.angel.deals.filter((x) => x.id !== dealId)
      g.angel.invested += amount
      g.angel.stakes.push({
        id: d.id,
        name: d.name,
        sector: d.sector,
        pitch: d.pitch,
        stage: d.stage,
        stake,
        valuation: d.valuation,
        invested: amount,
        since: g.character.age,
        quality: d.quality,
      })
    },
  }
}

// ---------- Due diligence ----------

export const DILIGENCE = {
  quick: { label: 'Quick check', noise: 0.15, rate: 0.02, min: 2_000, max: 100_000, topics: 2, blurb: 'A few calls and a look at the numbers.' },
  full: { label: 'Full due diligence', noise: 0.05, rate: 0.08, min: 10_000, max: 1_000_000,
    topics: 5,
    blurb: 'Lawyers, accountants and industry experts go through everything.',
  },
} as const
export type DiligenceLevel = keyof typeof DILIGENCE

const TOPICS: [good: string, okay: string, bad: string][] = [
  ['Revenue is growing fast, about 3x a year.', 'Sales are growing, but slowly.', 'Almost no paying customers yet.'],
  ['The founders built and sold a company before.', 'First-time founders, but sharp.', "The cofounders are fighting over who's in charge."],
  ['Two years of cash left even without this round.', 'About a year of cash left.', "They'll run out of money in a few months."],
  ['Few competitors and a huge market.', 'A crowded market, but they stand out.', 'Two giant companies are building the same thing.'],
  ['Clean books and strong patents.', 'Nothing unusual in the paperwork.', 'A former employee is suing them.'],
]

/** A fee that scales with the most you could invest. A financial advisor gets you a better rate. */
export function diligenceCost(s: GameState, d: AngelDeal, level: DiligenceLevel): number {
  const x = DILIGENCE[level]
  const base = Math.min(x.max, Math.max(x.min, d.maxCheck * x.rate))
  return round(base * (s.pros.advisor ? 0.6 : 1), 1000)
}

const idSeed = (id: string) => mixSeed(...Array.from(id, (c) => c.charCodeAt(0)))

/** Hire a team to look into a startup. Sharpens your read and lists what they found. */
export function runDiligence(s: GameState, dealId: string, level: DiligenceLevel): Outcome | null {
  const d = s.angel.deals.find((x) => x.id === dealId)
  if (!d || s.character.age < 18 || d.checked === 'full' || d.checked === level) return null
  const cost = diligenceCost(s, d, level)
  if (s.money < cost) return null
  const x = DILIGENCE[level]
  // Seeded by the deal, so checking the same startup again after an Age Down finds the same things.
  const rng = new Rng(mixSeed(idSeed(d.id), s.worldSeed, level === 'full' ? 2 : 1))
  const read = unit(d.quality + (rng.next() - 0.5) * 2 * x.noise)
  const findings = TOPICS.slice(0, x.topics).map(([good, okay, bad]) => {
    const score = d.quality + (rng.next() - 0.5) * 2 * (x.noise + 0.1)
    return score > 0.6 ? good : score > 0.3 ? okay : bad
  })
  return {
    text: `You paid ${fmtMoney(cost)} for ${level === 'full' ? 'full due diligence' : 'a quick check'} on ${d.name}. Their verdict: ${readLabel(read).toLowerCase()}.`,
    tone: 'neutral',
    money: -cost,
    apply: (g) => {
      const deal = g.angel.deals.find((y) => y.id === dealId)
      if (!deal) return
      deal.read = read
      deal.checked = level
      deal.findings = findings
    },
  }
}

/** Selling on the secondary market means taking a discount to the last round. */
export const SECONDARY_DISCOUNT = 0.7

export function sellStake(s: GameState, id: string): Outcome | null {
  const x = s.angel.stakes.find((y) => y.id === id)
  if (!x) return null
  const price = Math.round(x.stake * x.valuation * SECONDARY_DISCOUNT)
  return {
    text: `You sold your stake in ${x.name} to another investor for ${fmtMoney(price)}.`,
    tone: price >= x.invested ? 'good' : 'neutral',
    money: price,
    capitalGain: price - x.invested,
    apply: (g) => {
      g.angel.stakes = g.angel.stakes.filter((y) => y.id !== id)
      g.angel.returned += price
    },
  }
}

/** Each startup you backed either dies, raises again, sells, or treads water. */
export function angelTick(s: GameState, rng: Rng) {
  const a = s.angel
  const crash = s.stocks.change < -0.15
  for (const x of [...a.stakes]) {
    const def = STAGES[x.stage]
    const q = x.quality
    const fail = def.fail * (1.7 - q * 1.3) * (crash ? 1.5 : 1)
    const raise = def.next ? def.raise * (0.4 + q) * (crash ? 0.5 : 1) : 0
    const exit = def.exit * (0.6 + q)
    const roll = rng.next()
    if (roll < fail) {
      a.stakes = a.stakes.filter((y) => y !== x)
      a.failures += 1
      addLog(s, `${x.name} ran out of money and shut down. The ${fmtMoney(x.invested)} you put in is gone.`, 'bad')
    } else if (roll < fail + exit) {
      // A great company can sell for many times its last round; most sell for about what they were worth.
      const mult = rng.chance(q * 0.15) ? rng.float(3, 10) : rng.float(0.4, 1.4 + q)
      const pay = Math.round(x.stake * x.valuation * mult)
      const tax = capitalGainsTax(s, pay - x.invested)
      s.money += pay - tax
      recordTax(s, tax)
      a.stakes = a.stakes.filter((y) => y !== x)
      a.exits += 1
      a.returned += pay
      const multiple = pay / x.invested
      const how = x.stage === 'late' || (x.valuation * mult > 1e9 && rng.chance(0.5)) ? 'went public' : 'was bought by a bigger company'
      addLog(s, `${x.name} ${how}! Your ${fmtMoney(x.invested)} turned into ${fmtMoney(pay)} (${multiple.toFixed(1)}x).`, multiple >= 1 ? 'good' : 'neutral')
      if (multiple >= 10) {
        s.flags.investor_rep = clamp(investorRep(s) + 8)
        s.renown.fame = clamp(s.renown.fame + 4)
      }
    } else if (roll < fail + exit + raise) {
      const step = rng.float(1.4, 2 + q * 2.2)
      x.valuation = round(x.valuation * step, 100_000)
      x.stake *= rng.float(0.75, 0.85)
      x.stage = def.next!
      addLog(
        s,
        `${x.name} raised a ${STAGES[x.stage].label} round at ${fmtMoney(x.valuation)}. Your stake is now worth ${fmtMoney(x.stake * x.valuation)}.`,
        'good',
      )
    } else if (rng.chance(0.15 * (1.2 - q))) {
      x.valuation = round(x.valuation * 0.6, 100_000)
      x.stake *= 0.9
      addLog(s, `${x.name} had to raise money at a lower valuation (a down round).`, 'bad')
    }
  }
}

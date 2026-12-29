import { imprison, inPrison } from './crime'
import { LUXURY, fullName } from './luxury'
import { WORLD, worldRng, type Rng } from './rng'
import { legalShield, proTier } from './team'
import type { GameState, LuxuryItem, Outcome } from './types'
import { addLog, aOrAn, clamp, fmtMoney, newId } from './util'

// ---------- Types ----------

export type OrgId = 'street_gang' | 'biker_club' | 'cartel' | 'mafia' | 'bratva'
export type GoodId = 'cigarettes' | 'liquor' | 'counterfeits' | 'electronics' | 'pills' | 'guns' | 'diamonds' | 'antiquities'
export type JobId = 'rob_store' | 'boost_car' | 'run_package' | 'collect' | 'hijack' | 'smuggle' | 'heist' | 'casino' | 'arms'
export type CrewRole = 'thieves' | 'smugglers' | 'enforcers' | 'hackers'
export type Posture = 'low' | 'steady' | 'aggressive'
export type MilitiaTier = 'squad' | 'company' | 'battalion' | 'army'
export type Mission = 'guard' | 'enforce' | 'contract'
export type LaunderVia = 'business' | 'shell' | 'fixer'

export interface Membership {
  org: OrgId
  /** 0 is the bottom rung, 4 runs the whole thing. */
  rank: number
  /** 0-100: what the organization thinks of you. Earns promotions. */
  respect: number
  /** 0-100: how much the bosses trust you. */
  loyalty: number
  since: number
}

export interface HotListing {
  id: string
  kind: string
  price: number
}

export interface Underworld {
  /** 0-100: your name on the street. */
  cred: number
  /** 0-100: police attention. High heat brings raids. */
  heat: number
  /** Cash from crime that can't go in the bank until it's laundered. */
  dirty: number
  org: Membership | null
  /** Organizations you've walked out on or betrayed. */
  burned: OrgId[]
  /** Contraband you're holding, in lots. */
  stash: Partial<Record<GoodId, number>>
  /** What you paid for the stash, by good. */
  paid: Partial<Record<GoodId, number>>
  /** This year's black market prices, as a multiple of each good's usual price. */
  prices: Record<GoodId, number>
  /** Stolen cars, watches and jewels for sale this year. */
  hot: HotListing[]
  crew: Partial<Record<CrewRole, number>>
  posture: Posture
  militia: { tier: MilitiaTier; mission: Mission; commander: string } | null
  /** City blocks your people control. Each one pays protection money. */
  turf: number
  lastYear: { dirty: number; clean: number; costs: number }
  jobs: number
}

// ---------- Catalog ----------

export const ORGS: Record<OrgId, { name: string; kind: string; minAge: number; ranks: string[]; scale: number; joinOdds: number; cred: number; blurb: string }> = {
  street_gang: {
    name: 'the Southside Kings',
    kind: 'Street gang',
    minAge: 14,
    ranks: ['Lookout', 'Runner', 'Soldier', 'Lieutenant', 'Shot caller'],
    scale: 0.6,
    joinOdds: 0.8,
    cred: 0,
    blurb: 'Corners, stolen goods and protection on a few city blocks. Easy to get in, hard to get rich.',
  },
  biker_club: {
    name: 'the Iron Saints MC',
    kind: 'Biker club',
    minAge: 18,
    ranks: ['Prospect', 'Patched member', 'Road captain', 'Sergeant at arms', 'President'],
    scale: 1,
    joinOdds: 0.6,
    cred: 10,
    blurb: 'Guns, stolen bikes and long-haul smuggling. They look after their own.',
  },
  cartel: {
    name: 'Los Halcones',
    kind: 'Cartel',
    minAge: 18,
    ranks: ['Lookout', 'Courier', 'Plaza boss', 'Lieutenant', 'Jefe'],
    scale: 2,
    joinOdds: 0.45,
    cred: 25,
    blurb: 'Huge money moving across borders. The most dangerous people you will ever work for.',
  },
  mafia: {
    name: 'the Moretti family',
    kind: 'Mafia family',
    minAge: 21,
    ranks: ['Associate', 'Soldier', 'Capo', 'Underboss', 'Don'],
    scale: 1.5,
    joinOdds: 0.35,
    cred: 35,
    blurb: 'Unions, construction, casinos and politicians. Old-school rules: respect, tribute and silence.',
  },
  bratva: {
    name: 'the Volkov Bratva',
    kind: 'Russian syndicate',
    minAge: 21,
    ranks: ['Shestyorka', 'Boyevik', 'Brigadier', 'Obshchak keeper', 'Pakhan'],
    scale: 1.7,
    joinOdds: 0.3,
    cred: 40,
    blurb: 'Arms, hacking and money laundering on a global scale.',
  },
}

/** Respect needed to reach each rank. */
export const RANK_RESPECT = [0, 20, 40, 65, 90]
/** Your yearly cut of the organization's money, by rank, before its scale. */
export const RANK_CUT = [0, 30_000, 150_000, 800_000, 5_000_000]

export const GOODS: Record<GoodId, { name: string; price: number; swing: number; heat: number; minAge: number }> = {
  cigarettes: { name: 'Untaxed cigarettes', price: 5_000, swing: 0.2, heat: 0.3, minAge: 14 },
  liquor: { name: 'Bootleg liquor', price: 8_000, swing: 0.25, heat: 0.4, minAge: 16 },
  counterfeits: { name: 'Counterfeit designer goods', price: 12_000, swing: 0.3, heat: 0.5, minAge: 16 },
  electronics: { name: 'Stolen electronics', price: 20_000, swing: 0.3, heat: 0.8, minAge: 16 },
  pills: { name: 'Prescription pills', price: 30_000, swing: 0.45, heat: 1.5, minAge: 18 },
  guns: { name: 'Untraceable guns', price: 50_000, swing: 0.35, heat: 2.5, minAge: 18 },
  diamonds: { name: 'Conflict diamonds', price: 250_000, swing: 0.3, heat: 2, minAge: 21 },
  antiquities: { name: 'Looted antiquities', price: 500_000, swing: 0.4, heat: 1.5, minAge: 21 },
}
export const LOT_SIZES = [1, 5, 25, 100]

export const JOBS: Record<
  JobId,
  { name: string; minRank: number; pay: [number, number]; respect: number; cred: number; heat: number; arrest: number; sentence: [number, number]; crew: number }
> = {
  rob_store: { name: 'Rob a convenience store', minRank: -1, pay: [500, 5_000], respect: 2, cred: 4, heat: 10, arrest: 0.2, sentence: [2, 4], crew: 1 },
  boost_car: { name: 'Steal a car', minRank: -1, pay: [3_000, 15_000], respect: 3, cred: 3, heat: 6, arrest: 0.12, sentence: [1, 2], crew: 1 },
  run_package: { name: 'Run a package across town', minRank: -1, pay: [2_000, 10_000], respect: 3, cred: 2, heat: 4, arrest: 0.08, sentence: [1, 3], crew: 1 },
  collect: { name: 'Collect protection money', minRank: 0, pay: [10_000, 40_000], respect: 5, cred: 4, heat: 5, arrest: 0.06, sentence: [1, 3], crew: 2 },
  hijack: { name: 'Hijack a truck', minRank: 1, pay: [40_000, 200_000], respect: 7, cred: 6, heat: 10, arrest: 0.14, sentence: [3, 6], crew: 3 },
  smuggle: { name: 'Smuggle a shipment', minRank: 1, pay: [100_000, 500_000], respect: 7, cred: 5, heat: 8, arrest: 0.1, sentence: [4, 8], crew: 4 },
  heist: { name: 'Pull a bank heist', minRank: 2, pay: [500_000, 3_000_000], respect: 12, cred: 12, heat: 25, arrest: 0.25, sentence: [8, 15], crew: 6 },
  casino: { name: 'Skim a casino', minRank: 3, pay: [1_000_000, 6_000_000], respect: 10, cred: 6, heat: 12, arrest: 0.1, sentence: [5, 10], crew: 4 },
  arms: { name: 'Broker an arms deal', minRank: 3, pay: [3_000_000, 15_000_000], respect: 12, cred: 8, heat: 20, arrest: 0.15, sentence: [10, 20], crew: 8 },
}

export const CREW: Record<CrewRole, { title: string; wage: number; take: number; heat: number; blurb: string }> = {
  thieves: { title: 'Thieves', wage: 30_000, take: 70_000, heat: 0.6, blurb: 'Steal cars and cargo, and fence what they find.' },
  smugglers: { title: 'Smugglers', wage: 50_000, take: 110_000, heat: 0.5, blurb: 'Move contraband. Earn more if you own boats or planes.' },
  enforcers: { title: 'Enforcers', wage: 40_000, take: 50_000, heat: 0.4, blurb: 'Run protection rackets, take and hold turf, deal with problems.' },
  hackers: { title: 'Hackers', wage: 80_000, take: 180_000, heat: 0.3, blurb: 'Ransomware and card fraud. Quiet, but the feds hunt them hard.' },
}
export const POSTURES: Record<Posture, { label: string; take: number; heat: number }> = {
  low: { label: 'Lay low', take: 0.5, heat: 0.3 },
  steady: { label: 'Steady', take: 1, heat: 1 },
  aggressive: { label: 'Aggressive', take: 1.7, heat: 2.2 },
}
/** Most people you can keep on the payroll, by rank. On your own you can run a small crew. */
export const CREW_LIMIT = [4, 12, 30, 80, 250]
export const FREELANCE_CREW = 5

export const MILITIA: Record<MilitiaTier, { title: string; men: number; cost: number; strength: number; protection: number; blurb: string }> = {
  squad: { title: 'Armed squad', men: 12, cost: 2_500_000, strength: 15, protection: 0.9, blurb: 'A dozen ex-soldiers with rifles and trucks.' },
  company: { title: 'Private company', men: 120, cost: 20_000_000, strength: 60, protection: 0.96, blurb: 'Armored vehicles, a training camp and a chain of command.' },
  battalion: { title: 'Mercenary battalion', men: 600, cost: 90_000_000, strength: 200, protection: 0.99, blurb: 'Helicopters, boats and its own intelligence unit.' },
  army: { title: 'Private army', men: 2_500, cost: 350_000_000, strength: 600, protection: 0.995, blurb: 'More firepower than some countries. Governments notice.' },
}
export const MISSIONS: Record<Mission, { label: string; blurb: string }> = {
  guard: { label: 'Guard me and my property', blurb: 'Nobody gets near you, your islands or your turf.' },
  enforce: { label: 'Back up my crews', blurb: 'Your crews earn more and take turf, but the feds take a close interest.' },
  contract: { label: 'Hire out as contractors', blurb: 'Governments and companies pay for security work abroad. Clean money, with risks.' },
}

export const LAUNDER: Record<LaunderVia, { label: string; fee: number; heat: number; blurb: string }> = {
  business: { label: 'Through your businesses', fee: 0.15, heat: 3, blurb: 'Mix it into the takings of a cash business you own. Limited by how much they sell.' },
  shell: { label: 'Through shell companies', fee: 0.25, heat: 2, blurb: 'Your money goes offshore and comes back as "consulting fees". Needs an accountant.' },
  fixer: { label: 'Through a fixer', fee: 0.35, heat: 6, blurb: 'A guy who knows a guy. Expensive and he talks too much.' },
}
const CASH_BUSINESSES = ['food_truck', 'coffee_shop', 'restaurant', 'bar', 'retail_store', 'salon', 'gym', 'car_dealership', 'hotel', 'franchise']

export const BRIBE_BASE = 50_000

// ---------- State ----------

const GOOD_IDS = Object.keys(GOODS) as GoodId[]

export const newUnderworld = (): Underworld => ({
  cred: 0,
  heat: 0,
  dirty: 0,
  org: null,
  burned: [],
  stash: {},
  paid: {},
  prices: Object.fromEntries(GOOD_IDS.map((g) => [g, 1])) as Record<GoodId, number>,
  hot: [],
  crew: {},
  posture: 'steady',
  militia: null,
  turf: 0,
  lastYear: { dirty: 0, clean: 0, costs: 0 },
  jobs: 0,
})

/** Older saves have no underworld yet. */
export const uwOf = (s: GameState): Underworld => s.underworld ?? newUnderworld()
const ensure = (g: GameState) => (g.underworld ??= newUnderworld())

export const goodPrice = (s: GameState, g: GoodId) => Math.round(GOODS[g].price * uwOf(s).prices[g])
export const stashValue = (s: GameState) => GOOD_IDS.reduce((sum, g) => sum + (uwOf(s).stash[g] ?? 0) * goodPrice(s, g), 0)
/** Dirty cash and contraband, for net worth. */
export const underworldValue = (s: GameState) => uwOf(s).dirty + stashValue(s)
export const crewSize = (s: GameState) => Object.values(uwOf(s).crew).reduce((sum, n) => sum + (n ?? 0), 0)
export const crewLimit = (s: GameState) => (uwOf(s).org ? CREW_LIMIT[uwOf(s).org!.rank] : FREELANCE_CREW)
export const orgOf = (s: GameState) => uwOf(s).org
export const rankTitle = (m: Membership) => ORGS[m.org].ranks[m.rank]
export const heatLabel = (h: number) => (h >= 75 ? 'The feds are building a case' : h >= 50 ? 'Under investigation' : h >= 25 ? 'On the radar' : h >= 10 ? 'Noticed' : 'Clean')

export function militiaProtection(s: GameState): number {
  const m = s.underworld?.militia
  return m && m.mission === 'guard' ? MILITIA[m.tier].protection : 0
}
export function strength(s: GameState): number {
  const u = uwOf(s)
  return (u.crew.enforcers ?? 0) * 1 + (u.militia ? MILITIA[u.militia.tier].strength * (u.militia.mission === 'contract' ? 0.2 : 1) : 0) + (u.org ? u.org.rank * 5 : 0)
}

/** Spends dirty money first, then clean. */
function pay(g: GameState, amount: number) {
  const u = ensure(g)
  const fromDirty = Math.min(Math.max(0, u.dirty), amount)
  u.dirty -= fromDirty
  g.money -= amount - fromDirty
}
const canPay = (s: GameState, amount: number) => Math.max(0, uwOf(s).dirty) + s.money >= amount

const heatUp = (g: GameState, n: number) => void (ensure(g).heat = clamp(ensure(g).heat + n))
const credUp = (g: GameState, n: number) => void (ensure(g).cred = clamp(ensure(g).cred + n))

/** Odds of getting caught on a job, after your heat, your name and your wits. */
export function arrestOdds(s: GameState, base: number): number {
  const u = uwOf(s)
  return Math.min(0.9, base * (1 + u.heat / 100) * (1 - Math.min(0.5, u.cred / 200)) * (s.stats.smarts >= 70 ? 0.8 : 1))
}

/** Years inside for a crime: a good lawyer shortens it, and bosses get the book thrown at them. */
function sentenceFor(s: GameState, rng: Rng, range: [number, number]): number {
  const m = uwOf(s).org
  return Math.max(1, Math.round(rng.int(range[0], range[1]) * legalShield(s).jail + (m && m.rank >= 3 ? 5 : 0)))
}

/**
 * Caught. Members of an organization get a visit from the FBI with a deal (the `fbi_deal` event);
 * everyone else goes straight to prison.
 */
export function arrest(g: GameState, rng: Rng, years: number, crime: string) {
  const u = ensure(g)
  u.heat = clamp(u.heat - 30)
  if (u.org) {
    g.flags.pending_sentence = years
    g.flags.pending_crime = crime
    return
  }
  imprison(g, rng, years, crime)
  credUp(g, 5)
}

function caught(s: GameState, rng: Rng, range: [number, number], crime: string, text: string, extra?: (g: GameState) => void): Outcome {
  const years = sentenceFor(s, rng, range)
  return {
    text,
    tone: 'bad',
    stats: { happiness: -10 },
    next: uwOf(s).org ? 'fbi_deal' : undefined,
    apply: (g) => {
      extra?.(g)
      arrest(g, rng, years, crime)
    },
  }
}

// ---------- Organizations ----------

export function joinProblem(s: GameState, org: OrgId): string | null {
  const u = uwOf(s)
  const def = ORGS[org]
  if (u.org) return `You're already with ${ORGS[u.org.org].name}.`
  if (s.character.age < def.minAge) return `Must be ${def.minAge}+.`
  if (u.burned.includes(org)) return 'They will never trust you again.'
  if (u.cred < def.cred) return `Needs ${def.cred} street cred.`
  return null
}

export function joinOrg(s: GameState, rng: Rng, org: OrgId): Outcome | null {
  if (joinProblem(s, org) || inPrison(s)) return null
  const def = ORGS[org]
  if (!rng.chance(Math.min(0.95, def.joinOdds + uwOf(s).cred / 200))) {
    return { text: `You asked around about joining ${def.name}. Nobody would vouch for you.`, tone: 'bad', apply: (g) => credUp(g, 1) }
  }
  return {
    text: `You're in. ${def.name.charAt(0).toUpperCase() + def.name.slice(1)} took you on as ${aOrAn(def.ranks[0].toLowerCase())}.`,
    tone: 'neutral',
    stats: { happiness: 3 },
    next: 'gang_initiation',
    apply: (g) => {
      const u = ensure(g)
      u.org = { org, rank: 0, respect: 5, loyalty: 60, since: g.character.age }
      credUp(g, 5)
    },
  }
}

export function leaveOrg(s: GameState, rng: Rng): Outcome | null {
  const m = uwOf(s).org
  if (!m) return null
  const revenge = m.rank >= 2 || rng.chance(0.3)
  return {
    text: `You walked away from ${ORGS[m.org].name}.${revenge ? ' Word is they took it personally.' : ' They let you go.'}`,
    tone: revenge ? 'bad' : 'neutral',
    schedule: revenge ? [{ eventId: 'org_revenge', inYears: [1, 4] }] : undefined,
    apply: (g) => {
      const u = ensure(g)
      u.burned = [...new Set([...u.burned, m.org])]
      u.org = null
      // Without an organization behind you, you can only keep a small crew.
      trimCrew(g, FREELANCE_CREW)
    },
  }
}

function trimCrew(g: GameState, limit: number) {
  const u = ensure(g)
  let over = crewSize(g) - limit
  for (const r of ['enforcers', 'thieves', 'smugglers', 'hackers'] as CrewRole[]) {
    if (over <= 0) break
    const cut = Math.min(over, u.crew[r] ?? 0)
    u.crew[r] = (u.crew[r] ?? 0) - cut
    over -= cut
  }
}

export function seekPromotion(s: GameState, rng: Rng): Outcome | null {
  const m = uwOf(s).org
  if (!m || m.rank >= 4 || inPrison(s)) return null
  const need = RANK_RESPECT[m.rank + 1]
  const def = ORGS[m.org]
  if (m.respect < need) return { text: `You asked to move up. They told you to earn it first.`, tone: 'bad', apply: (g) => void (ensure(g).org!.loyalty = clamp(m.loyalty - 2)) }
  const odds = Math.min(0.9, 0.5 + (m.respect - need) / 60) * (m.loyalty < 40 ? 0.5 : 1) * (m.rank === 3 ? 0.5 : 1)
  if (!rng.chance(odds)) return { text: `The bosses passed you over this year.`, tone: 'bad', stats: { happiness: -3 } }
  const next = def.ranks[m.rank + 1]
  return {
    text:
      m.rank === 3
        ? `The old boss of ${def.name} went to prison for life. The others made you the new ${next.toLowerCase()}.`
        : `You were made ${next.toLowerCase()} in ${def.name}.`,
    tone: 'good',
    stats: { happiness: 8 },
    apply: (g) => {
      const o = ensure(g).org!
      o.rank += 1
      credUp(g, 8)
      heatUp(g, 5)
    },
  }
}

// ---------- Jobs ----------

export function jobProblem(s: GameState, job: JobId, delegate: boolean): string | null {
  const j = JOBS[job]
  const u = uwOf(s)
  if (s.character.age < 14) return 'Too young.'
  if (j.minRank >= 0 && (!u.org || u.org.rank < j.minRank)) return j.minRank === 0 ? 'Needs an organization.' : `Needs rank ${j.minRank + 1} in an organization.`
  if (delegate && crewSize(s) < j.crew) return `Needs a crew of ${j.crew}.`
  return null
}

export function doJob(s: GameState, rng: Rng, job: JobId, delegate = false): Outcome | null {
  if (jobProblem(s, job, delegate) || inPrison(s)) return null
  const j = JOBS[job]
  const u = uwOf(s)
  const scale = u.org ? ORGS[u.org.org].scale : 0.7
  const take = Math.round((rng.int(j.pay[0], j.pay[1]) * scale * (delegate ? 0.7 : 1) * (u.org ? 0.8 : 1)) / 100) * 100
  const busted = rng.chance(arrestOdds(s, j.arrest) * (delegate ? 0.35 : 1))
  const after = (g: GameState) => {
    const v = ensure(g)
    v.jobs += 1
    credUp(g, Math.round(j.cred * (delegate ? 0.5 : 1)))
    heatUp(g, Math.round(j.heat * (delegate ? 0.6 : 1)))
    if (v.org) v.org.respect = clamp(v.org.respect + Math.round(j.respect * (delegate ? 0.6 : 1)))
  }
  if (busted) {
    return caught(
      s,
      rng,
      j.sentence,
      CRIME_NAMES[job],
      delegate ? 'The job went wrong. One of your crew was picked up, and he gave them your name.' : 'The job went wrong and the police were waiting.',
      after,
    )
  }
  if (rng.chance(0.12)) return { text: `${delegate ? 'Your crew' : 'You'} tried to ${j.name.toLowerCase()}, but it fell apart. Nobody got paid.`, tone: 'bad', apply: after }
  return {
    text: `${delegate ? 'Your crew' : 'You'} ${pastTense(job)} and came away with ${fmtMoney(take)} in dirty cash${u.org ? ' after the bosses took their cut' : ''}.`,
    tone: 'good',
    stats: { happiness: delegate ? 0 : 3 },
    apply: (g) => {
      after(g)
      ensure(g).dirty += take
    },
  }
}

const PAST: Record<JobId, string> = {
  rob_store: 'robbed a convenience store',
  boost_car: 'stole a car',
  run_package: 'ran a package across town',
  collect: 'collected protection money',
  hijack: 'hijacked a truck',
  smuggle: 'smuggled a shipment through',
  heist: 'pulled off a bank heist',
  casino: 'skimmed a casino',
  arms: 'brokered an arms deal',
}
const pastTense = (j: JobId) => PAST[j]
const CRIME_NAMES: Record<JobId, string> = {
  rob_store: 'armed robbery',
  boost_car: 'car theft',
  run_package: 'trafficking',
  collect: 'extortion',
  hijack: 'hijacking',
  smuggle: 'smuggling',
  heist: 'bank robbery',
  casino: 'fraud and racketeering',
  arms: 'arms trafficking',
}

// ---------- Black market ----------

export function buyGoods(s: GameState, rng: Rng, good: GoodId, lots: number): Outcome | null {
  const d = GOODS[good]
  const cost = goodPrice(s, good) * lots
  if (s.character.age < d.minAge || lots <= 0 || !canPay(s, cost) || inPrison(s)) return null
  if (rng.chance(Math.min(0.4, (0.01 + uwOf(s).heat / 1500) * Math.sqrt(lots)))) {
    return caught(s, rng, [1, 4], `possession of ${d.name.toLowerCase()}`, `The seller was an undercover cop. You were arrested buying ${d.name.toLowerCase()}.`, (g) => pay(g, cost))
  }
  return {
    text: `You bought ${lots} lot${lots > 1 ? 's' : ''} of ${d.name.toLowerCase()} for ${fmtMoney(cost)}.`,
    tone: 'neutral',
    apply: (g) => {
      pay(g, cost)
      const u = ensure(g)
      u.stash[good] = (u.stash[good] ?? 0) + lots
      u.paid[good] = (u.paid[good] ?? 0) + cost
      heatUp(g, Math.ceil(d.heat * Math.sqrt(lots)))
    },
  }
}

export function sellGoods(s: GameState, rng: Rng, good: GoodId, lots: number | 'all'): Outcome | null {
  const u = uwOf(s)
  const have = u.stash[good] ?? 0
  const n = lots === 'all' ? have : Math.min(lots, have)
  if (n <= 0 || inPrison(s)) return null
  const d = GOODS[good]
  const price = Math.round(goodPrice(s, good) * 0.9)
  const total = price * n
  const basis = Math.round(((u.paid[good] ?? 0) * n) / have)
  const take = (g: GameState) => {
    const v = ensure(g)
    v.stash[good] = have - n
    v.paid[good] = (v.paid[good] ?? 0) - basis
    if (!v.stash[good]) {
      delete v.stash[good]
      delete v.paid[good]
    }
  }
  if (rng.chance(Math.min(0.4, (0.02 + u.heat / 800 - u.cred / 3000) * Math.sqrt(n)))) {
    return caught(s, rng, [2, 6], `dealing ${d.name.toLowerCase()}`, `Your buyer was working with the police. They seized the ${d.name.toLowerCase()} and arrested you.`, take)
  }
  const gain = total - basis
  return {
    text: `You sold ${n} lot${n > 1 ? 's' : ''} of ${d.name.toLowerCase()} for ${fmtMoney(total)} in cash${gain >= 0 ? `, ${fmtMoney(gain)} more than you paid` : `, ${fmtMoney(-gain)} less than you paid`}.`,
    tone: gain >= 0 ? 'good' : 'bad',
    apply: (g) => {
      take(g)
      ensure(g).dirty += total
      heatUp(g, Math.ceil(d.heat * Math.sqrt(n)))
      credUp(g, 1)
    },
  }
}

export const hotName = (l: HotListing) => fullName(LUXURY[l.kind])

export function buyHot(s: GameState, listingId: string): Outcome | null {
  const u = uwOf(s)
  const l = u.hot.find((x) => x.id === listingId)
  if (!l || s.character.age < 16 || !canPay(s, l.price) || inPrison(s)) return null
  const def = LUXURY[l.kind]
  return {
    text: `You paid ${fmtMoney(l.price)} in cash for a stolen ${hotName(l)}. No paperwork, no questions.`,
    tone: 'neutral',
    stats: { happiness: 4 },
    apply: (g) => {
      pay(g, l.price)
      const v = ensure(g)
      v.hot = v.hot.filter((x) => x.id !== listingId)
      const item: LuxuryItem = { id: newId(g, 'lux'), kind: l.kind, name: hotName(l), category: def.category, value: def.price, boughtFor: l.price, since: g.character.age, hot: true }
      g.lifestyle.items.push(item)
      heatUp(g, 4)
    },
  }
}

// ---------- Money ----------

export function launderLimit(s: GameState, via: LaunderVia): number {
  const u = uwOf(s)
  if (u.dirty <= 0) return 0
  if (via === 'business') {
    const room = s.businesses.filter((b) => CASH_BUSINESSES.includes(b.type)).reduce((sum, b) => sum + b.lastYear.revenue * 0.3, 0)
    return Math.round(Math.min(u.dirty, room))
  }
  if (via === 'shell') return proTier(s, 'accountant') ? u.dirty : 0
  return Math.min(u.dirty, 2_000_000)
}

export function launder(s: GameState, rng: Rng, via: LaunderVia): Outcome | null {
  const amount = launderLimit(s, via)
  if (amount <= 0 || inPrison(s)) return null
  const d = LAUNDER[via]
  const clean = Math.round(amount * (1 - d.fee))
  if (via === 'fixer' && rng.chance(0.08 + uwOf(s).heat / 500)) {
    return {
      text: `Your fixer was arrested and kept ${fmtMoney(amount)} of your money. Now the police know your name.`,
      tone: 'bad',
      apply: (g) => {
        ensure(g).dirty -= amount
        heatUp(g, 20)
      },
    }
  }
  return {
    text: `You laundered ${fmtMoney(amount)} ${via === 'business' ? 'through your businesses' : via === 'shell' ? 'through shell companies' : 'through a fixer'}. ${fmtMoney(clean)} came out clean.`,
    tone: 'good',
    money: clean,
    apply: (g) => {
      ensure(g).dirty -= amount
      heatUp(g, d.heat + Math.round(Math.log10(Math.max(10, amount)) - 4))
    },
  }
}

export const bribeCost = (s: GameState) => Math.round((BRIBE_BASE * (1 + uwOf(s).heat / 10) * (uwOf(s).org ? 1 + uwOf(s).org!.rank : 1)) / 1000) * 1000

export function bribePolice(s: GameState, rng: Rng): Outcome | null {
  const u = uwOf(s)
  const cost = bribeCost(s)
  if (u.heat < 5 || !canPay(s, cost) || inPrison(s)) return null
  if (rng.chance(0.08)) {
    return caught(s, rng, [1, 3], 'bribing a police officer', 'The detective you tried to pay off was wearing a wire.', (g) => {
      pay(g, cost)
      heatUp(g, 15)
    })
  }
  return {
    text: `You put ${fmtMoney(cost)} in an envelope for a detective. Some files went missing.`,
    tone: 'good',
    apply: (g) => {
      pay(g, cost)
      ensure(g).heat = clamp(ensure(g).heat - 30)
    },
  }
}

// ---------- Crews ----------

export function hireCrew(s: GameState, role: CrewRole, count: number): Outcome | null {
  if (s.character.age < 16 || count <= 0 || crewSize(s) + count > crewLimit(s) || inPrison(s)) return null
  const d = CREW[role]
  return {
    text: `You brought ${count} ${count === 1 ? d.title.toLowerCase().replace(/s$/, '') : d.title.toLowerCase()} onto your crew for ${fmtMoney(d.wage * count)} a year.`,
    tone: 'neutral',
    apply: (g) => {
      const u = ensure(g)
      u.crew[role] = (u.crew[role] ?? 0) + count
    },
  }
}

export function fireCrew(s: GameState, role: CrewRole): Outcome | null {
  const n = uwOf(s).crew[role] ?? 0
  if (!n) return null
  return {
    text: `You let your ${CREW[role].title.toLowerCase()} go.`,
    tone: 'neutral',
    apply: (g) => void delete ensure(g).crew[role],
  }
}

export function setPosture(s: GameState, posture: Posture): Outcome | null {
  if (uwOf(s).posture === posture) return null
  return { text: `You told your crew: ${POSTURES[posture].label.toLowerCase()}.`, tone: 'neutral', apply: (g) => void (ensure(g).posture = posture) }
}

// ---------- Militia ----------

export function militiaProblem(s: GameState, tier: MilitiaTier): string | null {
  if (s.character.age < 21) return 'Must be 21+.'
  if (s.money < MILITIA[tier].cost) return `Needs ${fmtMoney(MILITIA[tier].cost)} for the first year.`
  if ((tier === 'battalion' || tier === 'army') && !(s.estates?.islands.length || s.properties.some((p) => p.acres >= 50))) return 'Needs an island or 50+ acres for a base.'
  return null
}

const COMMANDERS = ['Colonel Reyes', 'Major Thorne', 'Captain Vasquez', 'Commander Okafor', 'General Strand', 'Colonel Mbeki']

export function setMilitia(s: GameState, rng: Rng, tier: MilitiaTier | null): Outcome | null {
  const now = uwOf(s).militia
  if ((now?.tier ?? null) === tier || inPrison(s)) return null
  if (tier && militiaProblem(s, tier)) return null
  const d = tier ? MILITIA[tier] : null
  const commander = now?.commander ?? rng.pick(COMMANDERS)
  return {
    text: d ? `${commander} now commands your ${d.title.toLowerCase()} of ${d.men.toLocaleString('en-US')}, for ${fmtMoney(d.cost)} a year.` : 'You disbanded your militia.',
    tone: 'neutral',
    apply: (g) => {
      ensure(g).militia = tier ? { tier, mission: now?.mission ?? 'guard', commander } : null
      if (tier) heatUp(g, 5)
    },
  }
}

export function setMission(s: GameState, mission: Mission): Outcome | null {
  const m = uwOf(s).militia
  if (!m || m.mission === mission) return null
  return { text: `Your militia's new orders: ${MISSIONS[mission].label.toLowerCase()}.`, tone: 'neutral', apply: (g) => void (ensure(g).militia!.mission = mission) }
}

/** Your yearly militia contract revenue, which is clean. Better with friends in power. */
export const contractRevenue = (s: GameState) => {
  const m = uwOf(s).militia
  if (!m || m.mission !== 'contract') return 0
  return Math.round(MILITIA[m.tier].cost * (1.25 + Math.min(0.5, s.politics.influence / 100)))
}

// ---------- Turf ----------

/** Odds of winning a fight for more of the city. */
export const turfOdds = (s: GameState) => {
  const mine = strength(s)
  return mine / (mine + 15 + uwOf(s).turf * 3)
}

export function takeTurf(s: GameState, rng: Rng): Outcome | null {
  if (strength(s) < 3 || inPrison(s)) return null
  const won = rng.chance(turfOdds(s))
  if (won) {
    const blocks = rng.int(1, 3)
    return {
      text: `Your people pushed a rival crew out of ${blocks} more block${blocks > 1 ? 's' : ''}. The businesses there pay you now.`,
      tone: 'good',
      apply: (g) => {
        const u = ensure(g)
        u.turf += blocks
        if (u.org) u.org.respect = clamp(u.org.respect + 6)
        credUp(g, 5)
        heatUp(g, 12)
      },
    }
  }
  const lost = Math.min(uwOf(s).crew.enforcers ?? 0, rng.int(1, 3))
  return {
    text: `The fight for new turf went badly.${lost ? ` You lost ${lost} enforcer${lost > 1 ? 's' : ''}.` : ''}`,
    tone: 'bad',
    stats: { happiness: -5 },
    apply: (g) => {
      const u = ensure(g)
      if (lost) u.crew.enforcers = (u.crew.enforcers ?? 0) - lost
      heatUp(g, 10)
    },
  }
}

// ---------- Yearly ----------

/** New black market prices and stolen goods each year. The same for everyone, so they replay after an Age Down. */
export function refreshBlackMarket(s: GameState) {
  if (s.character.age < 14) return
  const rng = worldRng(s, WORLD.blackmarket)
  const u = ensure(s)
  for (const g of GOOD_IDS) {
    const move = Math.exp((rng.next() - 0.5) * 2 * GOODS[g].swing)
    const pull = Math.pow(1 / u.prices[g], 0.25)
    u.prices[g] = Math.round(Math.min(3, Math.max(0.35, u.prices[g] * move * pull)) * 100) / 100
  }
  const pool = Object.keys(LUXURY).filter((k) => ['car', 'watch', 'jewelry'].includes(LUXURY[k].category) && LUXURY[k].price >= 20_000)
  u.hot = Array.from({ length: rng.int(2, 4) }, () => {
    const kind = rng.pick(pool)
    return { id: `hot${s.character.age}-${kind}`, kind, price: Math.round((LUXURY[kind].price * rng.float(0.3, 0.55)) / 100) * 100 }
  }).filter((l, i, all) => all.findIndex((x) => x.id === l.id) === i)
}

/** Owning boats or planes makes smuggling pay. */
const fleetBonus = (s: GameState) => (s.lifestyle.items.some((i) => i.category === 'boat' || i.category === 'plane') ? 1.3 : 1)

/** Crews earn, wages get paid, the police close in. Returns clean money in and out for the year's books. */
export function underworldTick(s: GameState, rng: Rng): { income: number; expenses: number } {
  const u = s.underworld
  if (!u) return { income: 0, expenses: 0 }
  let dirtyIn = 0
  let wages = 0
  const prison = inPrison(s)
  const scale = u.org ? ORGS[u.org.org].scale : 0.7
  const posture = POSTURES[u.posture]
  const enforce = u.militia?.mission === 'enforce' ? 1.4 : 1

  // Crews.
  for (const role of Object.keys(u.crew) as CrewRole[]) {
    const n = u.crew[role] ?? 0
    if (!n) continue
    const d = CREW[role]
    wages += d.wage * n
    // While you're inside, your crew keeps working at half pace for whoever's minding things.
    dirtyIn += Math.round(d.take * n * scale * posture.take * enforce * (role === 'smugglers' ? fleetBonus(s) : 1) * rng.float(0.7, 1.3) * (prison ? 0.5 : 1))
    if (prison) continue
    u.heat = clamp(u.heat + d.heat * n * posture.heat * (role === 'hackers' ? 1.2 : 1) / Math.max(1, Math.sqrt(n) / 2))
  }
  // Turf pays protection money; enforcers and an enforcing militia take a little more each year.
  if (u.turf) dirtyIn += Math.round(u.turf * 40_000 * scale)
  if (!prison && ((u.crew.enforcers ?? 0) >= 5 || u.militia?.mission === 'enforce')) {
    const gain = rng.chance(0.4) ? 1 : 0
    if (gain) {
      u.turf += gain
      addLog(s, 'Your people took over another city block.', 'neutral')
    }
  }
  // Your cut from the organization.
  if (u.org && !prison) {
    dirtyIn += Math.round(RANK_CUT[u.org.rank] * scale * rng.float(0.8, 1.2))
    u.org.respect = clamp(u.org.respect + 1)
    u.heat = clamp(u.heat + u.org.rank * 2)
  }
  // The militia.
  let clean = 0
  let costs = wages
  if (u.militia) {
    const d = MILITIA[u.militia.tier]
    costs += d.cost
    if (u.militia.mission === 'contract') clean = contractRevenue(s)
    if (u.militia.mission === 'enforce') u.heat = clamp(u.heat + 8 + u.militia.tier.length)
  }
  u.dirty += dirtyIn
  // A crew you can't pay walks.
  if (wages && u.dirty + Math.max(0, s.money) < costs) {
    u.crew = {}
    costs -= wages
    addLog(s, `You couldn't make payroll, so your crew walked.`, 'bad')
  }
  // Wages come out of dirty money first, then the bank.
  const fromDirty = Math.min(Math.max(0, u.dirty), costs)
  u.dirty -= fromDirty
  const cleanCosts = costs - fromDirty
  u.lastYear = { dirty: dirtyIn, clean, costs }
  if (dirtyIn) addLog(s, `Your rackets brought in ${fmtMoney(dirtyIn)} in dirty cash this year${costs ? `, and payroll cost ${fmtMoney(costs)}` : ''}.`, 'neutral')

  // Street cred fades if you go quiet; prison earns it.
  if (prison) u.cred = clamp(u.cred + 3)
  else if (!u.org && !crewSize(s)) u.cred = clamp(u.cred - 2)

  // Heat cools off, faster with a good lawyer.
  u.heat = clamp(u.heat - 8 - proTier(s, 'lawyer') * 3)

  // Raids.
  if (!prison && rng.chance(Math.max(0, u.heat - 20) / 150)) raid(s, rng)

  // A crew member gets picked up and might talk.
  if (!prison && crewSize(s) && rng.chance(Math.min(0.5, (u.heat / 300) * Math.min(1, crewSize(s) / 8))) && !s.scheduled.some((x) => x.eventId === 'crew_arrested')) {
    s.scheduled.push({ eventId: 'crew_arrested', atAge: s.character.age })
  }
  return { income: clean, expenses: cleanCosts }
}

/** The police come through the door. */
export function raid(s: GameState, rng: Rng) {
  const u = ensure(s)
  const seized = Math.round(Math.max(0, u.dirty) * 0.6)
  const goods = stashValue(s)
  const hot = s.lifestyle.items.filter((i) => i.hot)
  u.dirty -= seized
  u.stash = {}
  u.paid = {}
  s.lifestyle.items = s.lifestyle.items.filter((i) => !i.hot)
  const lost = [seized && `${fmtMoney(seized)} in cash`, goods && `${fmtMoney(goods)} of contraband`, hot.length && `${hot.length} stolen item${hot.length > 1 ? 's' : ''}`].filter(Boolean)
  addLog(s, `The police raided your places${lost.length ? ` and seized ${lost.join(', ')}` : ''}.`, 'bad')
  s.stats.happiness = clamp(s.stats.happiness - 8)
  if (rng.chance((0.3 + (u.org?.rank ?? 0) * 0.1) * legalShield(s).jail)) {
    const rico = u.org && u.org.rank >= 2
    arrest(s, rng, sentenceFor(s, rng, rico ? [6, 15] : [2, 6]), rico ? 'racketeering' : 'organized crime')
    if (u.org) s.scheduled.push({ eventId: 'fbi_deal', atAge: s.character.age })
  } else {
    addLog(s, `They didn't have enough to charge you. This time.`, 'neutral')
    u.heat = clamp(u.heat - 15)
  }
}

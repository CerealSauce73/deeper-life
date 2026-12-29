// Philanthropy in depth: naming gifts at real price points, pledges paid over years, a foundation
// with a focus, staff and a payout rate, and the Giving Pledge.

import { adultKids, driveOf } from './heirs'
import { netWorth } from './money'
import { cityOf } from './places'
import type { Rng } from './rng'
import type { Foundation, GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'

// ---------- Naming gifts ----------

export type Institution = 'university' | 'hospital' | 'museum' | 'arts' | 'library' | 'zoo'

export interface NamingTier {
  /** What gets your name, with {name} and {city}. */
  what: string
  cost: number
  image: number
  fame: number
}

/** Rough real-world prices for putting a name on things. */
export const NAMING: Record<Institution, { label: string; tiers: NamingTier[] }> = {
  university: {
    label: 'A university',
    tiers: [
      { what: 'The {name} Scholarship at {city} University', cost: 1_000_000, image: 2, fame: 0 },
      { what: 'The {name} Endowed Chair at {city} University', cost: 3_000_000, image: 3, fame: 0 },
      { what: '{name} Hall at {city} University', cost: 30_000_000, image: 5, fame: 2 },
      { what: 'The {name} School of Business at {city} University', cost: 150_000_000, image: 8, fame: 5 },
      { what: '{name} University (formerly {city} University)', cost: 1_000_000_000, image: 12, fame: 12 },
    ],
  },
  hospital: {
    label: 'A hospital',
    tiers: [
      { what: 'The {name} Family Patient Lounge at {city} General', cost: 500_000, image: 2, fame: 0 },
      { what: 'The {name} Wing at {city} Children\'s Hospital', cost: 15_000_000, image: 6, fame: 1 },
      { what: 'The {name} Cancer Research Center', cost: 75_000_000, image: 9, fame: 4 },
      { what: '{name} Medical Center (formerly {city} General)', cost: 300_000_000, image: 12, fame: 8 },
    ],
  },
  museum: {
    label: 'An art museum',
    tiers: [
      { what: 'The {name} Gallery at the {city} Museum of Art', cost: 5_000_000, image: 3, fame: 1 },
      { what: 'The {name} Wing at the {city} Museum of Art', cost: 50_000_000, image: 6, fame: 4 },
      { what: 'The {name} Museum of Art', cost: 400_000_000, image: 10, fame: 10 },
    ],
  },
  arts: {
    label: 'The symphony and opera',
    tiers: [
      { what: 'A seat with your name in the {city} Symphony Hall', cost: 25_000, image: 0, fame: 0 },
      { what: 'The {name} Stage at the {city} Opera', cost: 10_000_000, image: 4, fame: 2 },
      { what: '{name} Concert Hall, home of the {city} Symphony', cost: 100_000_000, image: 8, fame: 6 },
    ],
  },
  library: {
    label: 'The public library',
    tiers: [
      { what: 'The {name} Children\'s Reading Room', cost: 2_000_000, image: 3, fame: 0 },
      { what: 'The {name} Library, {city}', cost: 25_000_000, image: 6, fame: 2 },
    ],
  },
  zoo: {
    label: 'The zoo and parks',
    tiers: [
      { what: 'The {name} Gorilla Forest at the {city} Zoo', cost: 3_000_000, image: 3, fame: 0 },
      { what: '{name} Park, {city}', cost: 50_000_000, image: 6, fame: 3 },
    ],
  },
}

export const namedFor = (s: GameState, t: NamingTier) =>
  t.what.replace('{name}', s.character.lastName).replace(/\{city\}/g, cityOf(s).name)

/** Pay now, or pledge it over five years the way most big gifts are paid. */
export const PLEDGE_YEARS = 5

export interface Pledge {
  name: string
  yearly: number
  yearsLeft: number
}

export const pledgesOf = (s: GameState): Pledge[] => s.pledges ?? []

export function namingProblem(s: GameState, inst: Institution, tier: number, pledge: boolean): string | null {
  const t = NAMING[inst]?.tiers[tier]
  if (!t) return 'Pick a gift.'
  if (s.character.age < 18) return 'Must be 18+.'
  const name = namedFor(s, t)
  if (s.named.includes(name)) return 'Already named for you.'
  const due = pledge ? Math.round(t.cost / PLEDGE_YEARS) : t.cost
  if (s.money < due) return `Needs ${fmtMoney(due)}${pledge ? ' for the first year' : ''}.`
  return null
}

/** About a quarter of a gift comes back off your taxes. */
const DEDUCTION = 0.25

export function namingGift(s: GameState, inst: Institution, tier: number, pledge: boolean): Outcome | null {
  if (namingProblem(s, inst, tier, pledge)) return null
  const t = NAMING[inst].tiers[tier]
  const name = namedFor(s, t)
  const first = pledge ? Math.round(t.cost / PLEDGE_YEARS) : t.cost
  return {
    text: `You ${pledge ? `pledged ${fmtMoney(t.cost)} over ${PLEDGE_YEARS} years` : `gave ${fmtMoney(t.cost)}`} to ${NAMING[inst].label.toLowerCase()}. In thanks, it will be ${name}. About a quarter comes back as a tax deduction.`,
    tone: 'good',
    money: -first + Math.round(first * DEDUCTION),
    stats: { happiness: Math.min(12, 3 + t.image) },
    apply: (g) => {
      if (!g.named.includes(name)) g.named.push(name)
      g.renown.image = clamp(g.renown.image + t.image)
      g.renown.fame = clamp(g.renown.fame + t.fame)
      g.givenTotal = (g.givenTotal ?? 0) + first
      if (pledge) g.pledges = [...pledgesOf(g), { name, yearly: first, yearsLeft: PLEDGE_YEARS - 1 }]
    },
  }
}

// ---------- The foundation ----------

export type Focus = 'education' | 'health' | 'climate' | 'arts' | 'poverty' | 'science'
export const FOCUSES: Record<Focus, { label: string; unit: string; per: number; blurb: string }> = {
  education: { label: 'Education', unit: 'students given scholarships', per: 25_000, blurb: 'Scholarships, charter schools and teacher pay.' },
  health: { label: 'Global health', unit: 'lives saved', per: 5_000, blurb: 'Bed nets, vaccines and clean water. The most good per dollar.' },
  climate: { label: 'Climate', unit: 'tons of CO2 avoided', per: 20, blurb: 'Clean energy research and forest protection.' },
  arts: { label: 'The arts', unit: 'artists and musicians funded', per: 60_000, blurb: 'Museums, orchestras and grants to artists.' },
  poverty: { label: 'Poverty', unit: 'families lifted out of poverty', per: 15_000, blurb: 'Direct cash, job training and housing.' },
  science: { label: 'Medical research', unit: 'research grants made', per: 750_000, blurb: 'Cures for cancer, Alzheimer\'s and rare diseases.' },
}

export const PAYOUT_RATES = [0.05, 0.07, 0.1]

export const STAFFING = {
  none: { label: 'Run it yourself', cost: 0, impact: 0.7 },
  small: { label: 'A small staff', cost: 0.004, impact: 1 },
  pro: { label: 'A professional team, like Gates or Ford', cost: 0.008, impact: 1.35 },
} as const
export type FoundationStaff = keyof typeof STAFFING

export const focusOf = (f: Foundation): Focus => f.focus ?? 'education'
export const staffOf = (f: Foundation): FoundationStaff => f.staff ?? 'none'
export const payoutOf = (f: Foundation) => f.payout ?? 0.05

export function setFoundation(s: GameState, change: { focus?: Focus; payout?: number; staff?: FoundationStaff }): Outcome | null {
  const f = s.foundation
  if (!f) return null
  if (change.focus && !FOCUSES[change.focus]) return null
  if (change.payout !== undefined && !PAYOUT_RATES.includes(change.payout)) return null
  if (change.staff && !STAFFING[change.staff]) return null
  const what = change.focus ? `now focuses on ${FOCUSES[change.focus].label.toLowerCase()}` : change.payout !== undefined ? `will give away ${Math.round(change.payout * 100)}% a year` : `is now run by ${STAFFING[change.staff!].label.toLowerCase()}`
  return {
    text: `${f.name} ${what}.`,
    tone: 'neutral',
    apply: (g) => void Object.assign(g.foundation!, change),
  }
}

/** Puts a grown child on the foundation's board: good training, and it gives them purpose. */
export function foundationBoard(s: GameState, childId: string): Outcome | null {
  const f = s.foundation
  const c = adultKids(s).find((k) => k.id === childId)
  if (!f || !c || (f.board ?? []).includes(childId)) return null
  return {
    text: `${c.firstName} joined the board of ${f.name}.${driveOf(c) < 40 ? ' It might give them something to care about.' : ''}`,
    tone: 'good',
    closenessById: { [childId]: 5 },
    apply: (g) => void (g.foundation!.board = [...(g.foundation!.board ?? []), childId]),
  }
}

/** A year of the foundation: it invests, pays its staff, gives grants and does real good. */
export function foundationYear(s: GameState, rng: Rng) {
  const f = s.foundation
  if (!f) return
  f.endowment = Math.round(f.endowment * (1 + 0.6 * s.stocks.change + 0.02 + (rng.next() - 0.5) * 0.04))
  const overhead = Math.round(f.endowment * STAFFING[staffOf(f)].cost)
  const grant = Math.round(f.endowment * payoutOf(f))
  f.endowment -= grant + overhead
  f.granted += grant
  const focus = FOCUSES[focusOf(f)]
  const done = Math.round((grant / focus.per) * STAFFING[staffOf(f)].impact)
  f.impact = (f.impact ?? 0) + done
  const goodwill = Math.ceil(Math.max(1, Math.round(Math.log10(Math.max(1_000, grant) / 1_000) * 3)) / 3) + (payoutOf(f) >= 0.1 ? 1 : 0)
  s.renown.image = clamp(s.renown.image + goodwill)
  s.stats.happiness = clamp(s.stats.happiness + 1)
  if (done > 0 && rng.chance(0.35)) addLog(s, `${f.name} gave ${fmtMoney(grant)} for ${focus.label.toLowerCase()} this year: about ${done.toLocaleString('en-US')} ${focus.unit}.`, 'good')
  // Family on the board find purpose in it.
  for (const id of f.board ?? []) {
    const k = s.family.find((r) => r.id === id && r.alive)
    if (k) k.drive = clamp(driveOf(k) + 2)
  }
  f.board = (f.board ?? []).filter((id) => s.family.some((r) => r.id === id && r.alive))
}

// ---------- The Giving Pledge ----------

export const PLEDGE_MIN = 1_000_000_000

export function givingPledgeProblem(s: GameState): string | null {
  if (s.givingPledge) return 'You already signed it.'
  if (netWorth(s) < PLEDGE_MIN) return `Open to billionaires: ${fmtMoney(PLEDGE_MIN)} net worth.`
  return null
}

/** A public promise to give away most of your wealth, in life or in your will. */
export function signGivingPledge(s: GameState): Outcome | null {
  if (givingPledgeProblem(s)) return null
  return {
    text: `You signed the Giving Pledge, promising to give away most of your fortune. Your letter was published, and the press loved it. Now you have to follow through.`,
    tone: 'good',
    stats: { happiness: 5 },
    apply: (g) => {
      g.givingPledge = { age: g.character.age, worth: netWorth(g) }
      g.renown.image = clamp(g.renown.image + 8)
      g.renown.fame = clamp(g.renown.fame + 5)
    },
  }
}

/** Share of your fortune given away since you signed, counting foundation money and your will. */
export function pledgeProgress(s: GameState) {
  const given = s.givenTotal ?? 0
  const worth = Math.max(1, netWorth(s))
  const will = s.will?.charity ?? 0
  const share = given / (given + worth)
  return { given, share, will, onTrack: share + will >= 0.5 || share >= Math.min(0.5, 0.01 * (s.character.age - (s.givingPledge?.age ?? s.character.age))) }
}

// ---------- Yearly ----------

export function givingTick(s: GameState, rng: Rng): number {
  let paid = 0
  for (const p of pledgesOf(s)) {
    if (s.money >= p.yearly) {
      paid += p.yearly
      p.yearsLeft -= 1
      s.givenTotal = (s.givenTotal ?? 0) + p.yearly
    } else {
      s.renown.image = clamp(s.renown.image - 6)
      s.named = s.named.filter((n) => n !== p.name)
      addLog(s, `You missed a payment on your pledge, so they took your name off ${p.name}. The story made the papers.`, 'bad')
      p.yearsLeft = 0
    }
  }
  s.pledges = pledgesOf(s).filter((p) => p.yearsLeft > 0)
  if (!s.pledges.length) delete s.pledges
  foundationYear(s, rng)
  // Every five years the press checks on Giving Pledge signers.
  const gp = s.givingPledge
  if (gp && s.character.age > gp.age && (s.character.age - gp.age) % 5 === 0) {
    const p = pledgeProgress(s)
    if (p.onTrack) {
      s.renown.image = clamp(s.renown.image + 2)
      addLog(s, `A magazine profiled Giving Pledge signers. You've given ${fmtMoney(p.given)} so far and came off well.`, 'good')
    } else {
      s.renown.image = clamp(s.renown.image - 5)
      addLog(s, `A newspaper investigation found you've given only ${fmtMoney(p.given)} since signing the Giving Pledge. Critics called it a PR stunt.`, 'bad')
    }
  }
  // A deduction on what you paid this year.
  return Math.round(paid * (1 - DEDUCTION))
}

// ---------- Actions ----------

export type GivingAction =
  | { type: 'naming_gift'; institution: Institution; tier: number; pledge: boolean }
  | { type: 'foundation_set'; focus?: Focus; payout?: number; staff?: FoundationStaff }
  | { type: 'foundation_board'; personId: string }
  | { type: 'giving_pledge' }
export const GIVING_TYPES = ['naming_gift', 'foundation_set', 'foundation_board', 'giving_pledge']

export function givingAction(s: GameState, a: GivingAction): Outcome | null {
  switch (a.type) {
    case 'naming_gift':
      return namingGift(s, a.institution, a.tier, a.pledge)
    case 'foundation_set':
      return setFoundation(s, a)
    case 'foundation_board':
      return foundationBoard(s, a.personId)
    case 'giving_pledge':
      return signGivingPledge(s)
  }
}

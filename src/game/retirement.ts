import { HOBBIES, hobbiesOf, startHobby, type HobbyId } from './everyday'
import type { GameEvent } from './events'
import type { Rng } from './rng'
import type { GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney, people } from './util'

// ---------- Retirement savings ----------

export type HomeChoice = 'own_home' | 'community' | 'luxury_resort' | 'nursing_home' | 'with_kids'

export interface Retirement {
  /** 401(k)-style account. */
  balance: number
  /** Share of salary saved each year, before tax. */
  rate: number
  /** Last year's return. */
  lastReturn: number
  /** Lifetime earnings from work, for Social Security. */
  earnings: number
  /** Years you earned a paycheck. */
  workYears: number
  /** Age you started Social Security, once claimed. */
  claimedAt?: number
  /** Yearly Social Security benefit once claimed. */
  benefit?: number
  home?: HomeChoice
  bucket: string[]
}

export const SAVE_RATES = [0, 0.03, 0.06, 0.1, 0.15]
/** Employers match what you save, up to this share of salary. */
export const MATCH_LIMIT = 0.05
export const SS_EARLY = 62
export const SS_FULL = 67
export const SS_LATE = 70
/** Before this age, taking money out costs a 10% penalty. */
export const PENALTY_AGE = 59

export const newRetirement = (): Retirement => ({ balance: 0, rate: 0, lastReturn: 0, earnings: 0, workYears: 0, bucket: [] })
export const retirementOf = (s: GameState): Retirement => s.retirement ?? newRetirement()
export const retirementValue = (s: GameState) => s.retirement?.balance ?? 0

/** The slice of your salary that goes into the account this year (taken before tax). */
export function retirementContribution(s: GameState): number {
  const r = s.retirement
  if (!r || !s.job || !r.rate) return 0
  return Math.round(s.job.salary * r.rate)
}

/** Social Security paid this year. */
export const socialSecurity = (s: GameState) => s.retirement?.benefit ?? 0

/** What Social Security would pay if you claimed at `age`. */
export function benefitAt(s: GameState, age: number): number {
  const r = retirementOf(s)
  if (r.workYears < 10) return 0
  const avg = r.earnings / Math.max(35, r.workYears)
  const full = Math.min(48_000, Math.round(avg * 0.42 + 6_000))
  const factor = age < SS_FULL ? 1 - (SS_FULL - age) * 0.06 : 1 + (Math.min(age, SS_LATE) - SS_FULL) * 0.08
  return Math.round(full * factor)
}

export const HOMES: Record<HomeChoice, { label: string; cost: number; blurb: string; health: number; happiness: number }> = {
  own_home: { label: 'Stay in your own home', cost: 0, blurb: 'Familiar, but harder as you get older.', health: 0, happiness: 0 },
  community: { label: 'A retirement community', cost: 45_000, blurb: 'Golf, pickleball and neighbors your age.', health: 1, happiness: 3 },
  luxury_resort: { label: 'A luxury senior resort', cost: 180_000, blurb: 'Chefs, a spa and nurses on call.', health: 3, happiness: 5 },
  nursing_home: { label: 'A nursing home', cost: 110_000, blurb: 'Round-the-clock care when you need it.', health: 4, happiness: -2 },
  with_kids: { label: 'Move in with your kids', cost: 0, blurb: 'Free, and you see the grandkids every day.', health: 1, happiness: 2 },
}

export const retirementHomeCost = (s: GameState) => HOMES[s.retirement?.home ?? 'own_home'].cost

export const BUCKET: Record<string, { label: string; cost: number; minAge: number; happiness: number; health?: number; risky?: boolean }> = {
  northern_lights: { label: 'See the Northern Lights', cost: 6_000, minAge: 40, happiness: 8 },
  safari: { label: 'Go on an African safari', cost: 15_000, minAge: 40, happiness: 10 },
  skydive: { label: 'Go skydiving', cost: 400, minAge: 40, happiness: 10, risky: true },
  paris: { label: 'Spend a month in Paris', cost: 12_000, minAge: 40, happiness: 9 },
  marathon: { label: 'Run a marathon', cost: 200, minAge: 40, happiness: 9, health: 4 },
  memoir: { label: 'Write your memoir', cost: 0, minAge: 50, happiness: 7 },
  piano: { label: 'Learn the piano', cost: 2_000, minAge: 50, happiness: 6 },
  continents: { label: 'Visit every continent', cost: 80_000, minAge: 50, happiness: 14 },
  balloon: { label: 'Ride a hot-air balloon', cost: 500, minAge: 40, happiness: 6 },
  space: { label: 'Fly to space', cost: 450_000, minAge: 40, happiness: 20, risky: true },
  old_friend: { label: 'Look up a long-lost friend', cost: 0, minAge: 55, happiness: 7 },
  family_trip: { label: 'Take the whole family on a big trip', cost: 40_000, minAge: 55, happiness: 12 },
}

// ---------- Actions ----------

export function setSaveRate(s: GameState, rate: number): Outcome | null {
  if (!SAVE_RATES.includes(rate) || retirementOf(s).rate === rate || s.character.age < 16) return null
  return {
    text: rate ? `You now save ${Math.round(rate * 100)}% of your salary for retirement${rate >= MATCH_LIMIT ? ', and your employer matches up to 5%' : ''}.` : 'You stopped saving for retirement.',
    tone: 'neutral',
    apply: (g) => void ((g.retirement ??= newRetirement()).rate = rate),
  }
}

export function withdraw(s: GameState, amount: number | 'all'): Outcome | null {
  const r = s.retirement
  if (!r || r.balance <= 0) return null
  const take = amount === 'all' ? r.balance : Math.min(amount, r.balance)
  const penalty = s.character.age < PENALTY_AGE ? Math.round(take * 0.1) : 0
  const tax = Math.round(take * 0.2)
  return {
    text: `You took ${fmtMoney(take)} out of your retirement account. After ${penalty ? `the 10% penalty and ` : ''}taxes you got ${fmtMoney(take - penalty - tax)}.`,
    tone: penalty ? 'bad' : 'neutral',
    money: take - penalty - tax,
    apply: (g) => {
      g.retirement!.balance -= take
      g.lastYear.taxes = (g.lastYear.taxes ?? 0) + tax + penalty
    },
  }
}

export function claimSocialSecurity(s: GameState): Outcome | null {
  const r = retirementOf(s)
  const age = s.character.age
  if (age < SS_EARLY || r.claimedAt !== undefined) return null
  const benefit = benefitAt(s, age)
  if (!benefit) return { text: "You haven't worked the 10 years it takes to get Social Security.", tone: 'bad' }
  return {
    text: `You started Social Security at ${age}. It pays ${fmtMoney(benefit)} a year for life.`,
    tone: 'good',
    stats: { happiness: 3 },
    apply: (g) => {
      const x = (g.retirement ??= newRetirement())
      x.claimedAt = age
      x.benefit = benefit
    },
  }
}

export function chooseHome(s: GameState, home: HomeChoice): Outcome | null {
  const age = s.character.age
  if (age < 60 || (s.retirement?.home ?? 'own_home') === home) return null
  if (home === 'with_kids' && !people(s, 'child').some((c) => c.age >= 25 && c.closeness >= 50)) return null
  const h = HOMES[home]
  return {
    text: home === 'own_home' ? 'You decided to stay in your own home.' : `You moved to ${h.label.toLowerCase().replace(/^an? /, 'a ')}${h.cost ? ` (${fmtMoney(h.cost)} a year)` : ''}.`,
    tone: 'neutral',
    closeness: home === 'with_kids' ? { child: 6, grandchild: 8 } : undefined,
    apply: (g) => void ((g.retirement ??= newRetirement()).home = home),
  }
}

export function doBucket(s: GameState, rng: Rng, id: string): Outcome | null {
  const b = BUCKET[id]
  if (!b || s.character.age < b.minAge || retirementOf(s).bucket.includes(id) || s.money < b.cost) return null
  if (b.risky && rng.chance(id === 'space' ? 0.02 : 0.01)) return { text: `You tried to ${b.label.toLowerCase()}. It was the last thing you ever did.`, tone: 'bad', money: -b.cost, death: id === 'space' ? 'a spaceflight accident' : 'a skydiving accident' }
  const done = retirementOf(s).bucket.length + 1
  return {
    text: `You crossed it off your bucket list: ${b.label.toLowerCase()}. ${done >= 6 ? "You've lived a full life." : ''}`.trim(),
    tone: 'good',
    money: -b.cost,
    stats: { happiness: b.happiness, health: b.health ?? 0 },
    closeness: id === 'family_trip' ? { child: 10, grandchild: 10, spouse: 8 } : undefined,
    addPerson: id === 'old_friend' ? 'friend' : undefined,
    apply: (g) => void (g.retirement ??= newRetirement()).bucket.push(id),
  }
}

export type RetirementAction =
  | { type: 'save_rate'; rate: number }
  | { type: 'retire_withdraw'; amount: number | 'all' }
  | { type: 'claim_ss' }
  | { type: 'retire_home'; home: HomeChoice }
  | { type: 'bucket'; id: string }

export function retirementAction(s: GameState, rng: Rng, a: RetirementAction): Outcome | null {
  switch (a.type) {
    case 'save_rate':
      return setSaveRate(s, a.rate)
    case 'retire_withdraw':
      return withdraw(s, a.amount)
    case 'claim_ss':
      return claimSocialSecurity(s)
    case 'retire_home':
      return chooseHome(s, a.home)
    case 'bucket':
      return doBucket(s, rng, a.id)
  }
}

export const retirementKey = (a: RetirementAction): string | null => (a.type === 'retire_home' ? a.type : null)

// ---------- Yearly ----------

/** The account grows with the market and your employer's match. Work years count toward Social Security. Returns required withdrawals. */
export function retirementTick(s: GameState, rng: Rng): number {
  const r = s.retirement
  const pay = s.job?.salary ?? 0
  if (pay || s.military?.status === 'active') {
    const x = (s.retirement ??= newRetirement())
    x.earnings += pay
    x.workYears += 1
  }
  if (!r) return 0
  let out = 0
  const ret = 0.6 * s.stocks.change + 0.025 + (rng.next() - 0.5) * 0.02
  r.lastReturn = ret
  r.balance = Math.max(0, Math.round(r.balance * (1 + ret)))
  if (s.job && r.rate) {
    const mine = Math.round(s.job.salary * r.rate)
    const match = Math.round(s.job.salary * Math.min(r.rate, MATCH_LIMIT))
    r.balance += mine + match
  }
  // At 73 the government makes you start taking money out.
  if (s.character.age >= 73 && r.balance > 0) {
    const take = Math.round(r.balance / Math.max(10, 100 - s.character.age))
    r.balance -= take
    out = take
  }
  // Social Security starts on its own at 70 if you never claimed.
  if (s.character.age >= SS_LATE && r.claimedAt === undefined && r.workYears >= 10) {
    r.claimedAt = s.character.age
    r.benefit = benefitAt(s, s.character.age)
    addLog(s, `Your Social Security started at ${fmtMoney(r.benefit)} a year.`, 'good')
  }
  const h = HOMES[r.home ?? 'own_home']
  if (h.health) s.stats.health = clamp(s.stats.health + h.health)
  if (h.happiness) s.stats.happiness = clamp(s.stats.happiness + h.happiness / 2)
  return out
}

// ---------- Events ----------

export const RETIREMENT_EVENTS: GameEvent[] = [
  {
    id: 'retire_party',
    minAge: 60,
    once: true,
    when: (s) => !s.job && s.pension > 0,
    text: () => 'Your old coworkers threw you a retirement party. What will you do with all this free time?',
    choices: [
      { label: 'Travel the world', resolve: () => ({ text: "You bought a map and started circling places you've always wanted to see.", tone: 'good', stats: { happiness: 8 } }) },
      {
        label: 'Pick up a hobby',
        resolve: (s, rng) => {
          const id = rng.pick((['gardening', 'woodworking', 'painting', 'fishing', 'cooking', 'yoga'] as HobbyId[]).filter((h) => !hobbiesOf(s).some((x) => x.id === h))) ?? 'gardening'
          const start = startHobby(s, id)
          return { text: `You took up ${HOBBIES[id].label.toLowerCase()}. You're hooked (Life > Hobbies).`, tone: 'good', stats: { happiness: 6, health: 2 }, apply: start?.apply }
        },
      },
      { label: 'Volunteer', resolve: () => ({ text: 'You started volunteering at the library. You feel useful.', tone: 'good', stats: { happiness: 7 }, apply: (g) => void (g.renown.image = clamp(g.renown.image + 2)) }) },
    ],
  },
  {
    id: 'senior_moment',
    minAge: 72,
    cooldown: 4,
    text: () => 'You keep forgetting where you put your keys. Today you found them in the fridge.',
    choices: [
      { label: 'Do crosswords every day', resolve: () => ({ text: 'You started doing crosswords. Your mind feels sharper.', tone: 'good', stats: { smarts: 2 } }) },
      { label: 'See a doctor', resolve: () => ({ text: "The doctor says it's normal aging. Nothing to worry about yet.", tone: 'neutral', money: -300 }) },
      { label: 'Laugh it off', resolve: () => ({ text: 'You laughed it off. You still can\'t find your glasses.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'downsize',
    minAge: 65,
    cooldown: 15,
    when: (s) => s.home.kind === 'owned' && people(s, 'child').every((c) => c.age >= 18),
    text: () => 'The house feels big and empty now that the kids are gone.',
    choices: [
      { label: 'Keep it for when the family visits', resolve: () => ({ text: 'You kept the house. The grandkids love it at the holidays.', tone: 'good', closeness: { grandchild: 4 } }) },
      { label: 'Think about downsizing', resolve: () => ({ text: 'You started looking at smaller places. You can sell from the Real Estate screen.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'scam_call',
    minAge: 65,
    cooldown: 6,
    when: (s) => s.money >= 5_000,
    text: () => 'A caller says your grandson is in jail overseas and needs $5,000 in gift cards right now.',
    choices: [
      { label: 'Buy the gift cards', resolve: () => ({ text: 'It was a scam. The money is gone.', tone: 'bad', money: -5_000, stats: { happiness: -8 } }) },
      { label: 'Hang up and call your family', resolve: () => ({ text: 'Your grandson was fine, at home playing video games. Nice try, scammers.', tone: 'good' }) },
    ],
  },
  {
    id: 'old_friend_passes',
    minAge: 70,
    cooldown: 5,
    when: (s) => people(s, 'friend').some((f) => f.age >= 65),
    focus: (s, rng) => rng.pick(people(s, 'friend').filter((f) => f.age >= 65)).id,
    text: (s) => `${s.family.find((r) => r.id === s.flags.focus)?.firstName ?? 'An old friend'} is in the hospital and might not make it.`,
    choices: [
      { label: 'Visit every day', resolve: (s) => ({ text: 'You sat by their bed and talked about the old days. It meant everything to both of you.', tone: 'good', stats: { happiness: 2 }, closenessById: { [s.flags.focus as string]: 20 } }) },
      { label: "Call, it's too hard to see them", resolve: () => ({ text: 'You called. You wish you had gone.', tone: 'neutral', stats: { happiness: -3 } }) },
    ],
  },
]

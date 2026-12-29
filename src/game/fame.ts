import { mediaFame } from './media'
import { richRank, status } from './luxury'
import { sportsOf } from './sports'
import { careerOf } from './showbiz'
import type { GameEvent } from './events'
import { people, spouseOrPartner } from './util'
import type { Rng } from './rng'
import type { GameState, Outcome, Renown } from './types'
import { addLog, clamp, fmtMoney } from './util'

export const newRenown = (): Renown => ({ fame: 0, image: 50 })

export const fameLabel = (f: number) => (f >= 85 ? 'A household name' : f >= 60 ? 'Famous' : f >= 35 ? 'Well known' : f >= 15 ? 'Known locally' : 'Unknown')
export const imageLabel = (i: number) => (i >= 80 ? 'Beloved' : i >= 62 ? 'Admired' : i >= 40 ? 'Mixed' : i >= 22 ? 'Disliked' : 'Despised')

// ---------- Giving ----------

export const CAUSES = {
  local: { name: 'Local food bank', building: null },
  hospital: { name: "Children's hospital", building: 'Wing at City Children\'s Hospital' },
  university: { name: 'Your old university', building: 'Hall at State University' },
  arts: { name: 'The art museum', building: 'Gallery at the City Museum of Art' },
  environment: { name: 'Ocean cleanup', building: null },
  scholarships: { name: 'Scholarships for poor kids', building: 'Scholarship Fund' },
} as const
export type Cause = keyof typeof CAUSES

export const GIFT_AMOUNTS = [10_000, 100_000, 1_000_000, 10_000_000, 100_000_000]
/** Gifts this size or bigger to a cause with a building get your name on it. */
export const NAMING_GIFT = 10_000_000

/** Bigger gifts help your image, but each extra zero counts for less. */
const goodwill = (amount: number) => Math.max(1, Math.round(Math.log10(amount / 1_000) * 3))

export function donate(s: GameState, cause: Cause, amount: number): Outcome | null {
  if (s.character.age < 16 || amount <= 0 || s.money < amount) return null
  const c = CAUSES[cause]
  const named = amount >= NAMING_GIFT && c.building ? `The ${s.character.lastName} ${c.building}` : null
  const g = goodwill(amount)
  // Donations are deductible: about a quarter comes back off your taxes.
  const refund = Math.round(amount * 0.25)
  return {
    text: `You gave ${fmtMoney(amount)} to the ${c.name.toLowerCase()}.${named ? ` In thanks, they named it ${named}.` : ''} About ${fmtMoney(refund)} comes back as a tax deduction.`,
    tone: 'good',
    money: -amount + refund,
    stats: { happiness: Math.min(12, g) },
    apply: (st) => {
      st.givenTotal = (st.givenTotal ?? 0) + amount
      st.renown.image = clamp(st.renown.image + g)
      st.renown.fame = clamp(st.renown.fame + Math.floor(g / 3))
      if (named && !st.named.includes(named)) st.named.push(named)
    },
  }
}

export function startFoundation(s: GameState, amount: number): Outcome | null {
  if (s.foundation || s.character.age < 21 || amount < 1_000_000 || s.money < amount) return null
  const name = `The ${s.character.lastName} Family Foundation`
  return {
    text: `You created ${name} with ${fmtMoney(amount)}. It will give money to good causes every year, forever.`,
    tone: 'good',
    money: -amount + Math.round(amount * 0.25),
    stats: { happiness: 8 },
    apply: (g) => {
      g.foundation = { name, endowment: amount, granted: 0 }
      g.givenTotal = (g.givenTotal ?? 0) + amount
      g.renown.image = clamp(g.renown.image + 6)
      g.renown.fame = clamp(g.renown.fame + 4)
    },
  }
}

export function fundFoundation(s: GameState, amount: number): Outcome | null {
  if (!s.foundation || amount <= 0 || s.money < amount) return null
  return {
    text: `You gave ${fmtMoney(amount)} more to your foundation.`,
    tone: 'good',
    money: -amount + Math.round(amount * 0.25),
    apply: (g) => {
      g.foundation!.endowment += amount
      g.givenTotal = (g.givenTotal ?? 0) + amount
    },
  }
}

// ---------- Yearly ----------

/** Fame follows what you own, run and give; it fades if you go quiet. Image drifts back toward neutral. */
export function fameTick(s: GameState, _rng: Rng, worth: number) {
  const r = s.renown
  const floor = Math.min(95, fameSources(s, worth).reduce((sum, x) => sum + x.points, 0))
  const rank = richRank(worth)
  r.fame = clamp(r.fame < floor ? r.fame + Math.ceil((floor - r.fame) / 3) : r.fame - 2)
  r.image = clamp(r.image + (r.image < 50 ? 1 : r.image > 50 ? -1 : 0))
  if (rank && !s.flags.rich_list) {
    s.flags.rich_list = true
    addLog(s, `You made the Fortune Ledger 400 list of the richest people, at number ${rank}.`, 'good')
  }
}

/** Where your fame comes from. Fame drifts up toward the total, and fades when the sources go quiet. */
export function fameSources(s: GameState, worth: number): { label: string; points: number }[] {
  const rank = richRank(worth)
  const fans = Math.max(careerOf(s, 'music')?.fans ?? 0, careerOf(s, 'acting')?.fans ?? 0)
  const a = s.athlete
  const list = [
    { label: 'Rich list', points: rank ? 40 + (400 - rank) / 8 : 0 },
    { label: 'Luxury and status', points: Math.min(25, status(s) / 4) },
    { label: 'Running a public company', points: s.businesses.some((b) => b.listing && b.ceo) ? 15 : 0 },
    { label: 'Buildings with your name', points: s.named.length * 3 },
    { label: 'Public office', points: s.politics.office ? (s.politics.office.kind === 'president' ? 60 : ['governor', 'senator'].includes(s.politics.office.kind) ? 35 : 15) : 0 },
    { label: 'Sports teams you own', points: teamFame(s) },
    { label: 'Media and followers', points: mediaFame(s) },
    { label: 'Music and acting fans', points: fans > 1000 ? Math.min(45, (Math.log10(fans) - 3) * 10) : 0 },
    { label: 'Playing pro sports', points: a?.stage === 'pro' ? Math.min(45, 10 + (a.skill - 60) + a.allStars * 2 + a.titles * 4) : a?.stage === 'retired' && a.seasons > 5 ? 10 : 0 },
    { label: 'War hero', points: s.military?.medals.includes('Medal of Honor') ? 30 : (s.military?.medals.length ?? 0) * 2 },
    { label: 'Famous trials', points: Math.min(20, (s.cases ?? []).filter((c) => c.famous).length * 5) },
  ]
  return list.filter((x) => x.points > 0).map((x) => ({ ...x, points: Math.round(x.points) }))
}

/** Owning a big-league team makes you famous; a small soccer club, a little. */
const teamFame = (s: GameState) => Math.min(30, sportsOf(s).teams.reduce((sum, t) => sum + (t.control === false ? 4 : t.sport === 'soccer' && t.division > 1 ? 5 : 20), 0))

// ---------- Fame events ----------

const famous = (min: number) => (s: GameState) => s.renown.fame >= min

export const FAME_EVENTS: GameEvent[] = [
  {
    id: 'fame_recognized',
    minAge: 10,
    cooldown: 2,
    when: famous(30),
    text: () => 'A group of fans recognized you at the grocery store and asked for selfies.',
    choices: [
      { label: 'Smile and pose', resolve: () => ({ text: 'You posed for every picture. The fans were thrilled.', tone: 'good', stats: { happiness: 3 }, apply: (g) => void (g.renown.image = clamp(g.renown.image + 2)) }) },
      { label: 'Sign autographs too', resolve: () => ({ text: 'You signed autographs for twenty minutes. Your ice cream melted.', tone: 'good', apply: (g) => void (g.renown.image = clamp(g.renown.image + 3)) }) },
      { label: 'Say no and walk off', resolve: () => ({ text: 'You brushed them off. Someone posted that you were rude.', tone: 'bad', apply: (g) => void (g.renown.image = clamp(g.renown.image - 4)) }) },
    ],
  },
  {
    id: 'fame_paparazzi',
    minAge: 16,
    cooldown: 2,
    when: famous(45),
    text: () => 'Paparazzi are camped outside your home and follow you everywhere.',
    choices: [
      { label: 'Give them a wave', resolve: () => ({ text: 'You waved and smiled. The photos were flattering.', tone: 'good', apply: (g) => void (g.renown.image = clamp(g.renown.image + 1)) }) },
      {
        label: 'Smash a camera',
        resolve: (_s, rng) => ({
          text: 'You grabbed a camera and smashed it. The video was everywhere by dinner.',
          tone: 'bad',
          stats: { happiness: 2 },
          apply: (g) => {
            g.renown.image = clamp(g.renown.image - 8)
            g.renown.fame = clamp(g.renown.fame + 2)
          },
          schedule: rng.chance(0.6) ? [{ eventId: 'sued_by_photographer', inYears: 1 }] : [],
        }),
      },
      { label: 'Hide inside', resolve: () => ({ text: 'You stayed inside for a week. It was lonely.', tone: 'neutral', stats: { happiness: -4 } }) },
    ],
  },
  {
    id: 'fame_tabloid',
    minAge: 16,
    cooldown: 3,
    when: famous(40),
    text: (s) => (spouseOrPartner(s) ? `A tabloid claims ${spouseOrPartner(s)!.firstName} is cheating on you. It's not true.` : 'A tabloid claims you secretly had plastic surgery.'),
    choices: [
      { label: 'Ignore it', resolve: () => ({ text: 'You ignored the story. It blew over.', tone: 'neutral' }) },
      { label: 'Sue the tabloid', resolve: () => ({ text: 'You told your lawyers to sue for libel.', tone: 'neutral', apply: (g) => void (g.flags.sue_tabloid = true), next: 'file_libel' }) },
      { label: 'Laugh about it on a talk show', resolve: () => ({ text: 'You joked about it on late-night TV. People loved it.', tone: 'good', apply: (g) => void (g.renown.image = clamp(g.renown.image + 3)) }) },
    ],
  },
  {
    id: 'fame_stalker',
    minAge: 16,
    cooldown: 8,
    weight: 0.5,
    when: famous(55),
    text: () => 'A fan has been showing up at your house and sending creepy letters. They know your schedule.',
    choices: [
      { label: 'Get a restraining order', resolve: () => ({ text: 'A judge granted a restraining order. The letters stopped.', tone: 'good', money: -3_000 }) },
      { label: 'Hire more security', resolve: () => ({ text: 'You hired a security team. You feel safer.', tone: 'good', money: -50_000, stats: { happiness: 2 } }) },
      {
        label: 'Ignore it',
        resolve: (_s, rng) =>
          rng.chance(0.7) ? { text: 'The fan eventually lost interest.', tone: 'neutral', stats: { happiness: -4 } } : { text: 'The stalker broke into your house. You were shaken for months.', tone: 'bad', stats: { happiness: -18, health: -5 } },
      },
    ],
  },
  {
    id: 'fame_talk_show',
    minAge: 14,
    cooldown: 3,
    when: famous(35),
    text: () => 'A late-night talk show invited you on as a guest.',
    choices: [
      {
        label: 'Go and be charming',
        resolve: (s, rng) =>
          rng.chance(0.4 + s.stats.happiness / 250 + s.stats.looks / 400)
            ? { text: 'You killed it. Clips of your interview went everywhere.', tone: 'good', stats: { happiness: 6 }, apply: (g) => { g.renown.fame = clamp(g.renown.fame + 3); g.renown.image = clamp(g.renown.image + 3) } }
            : { text: 'You froze up and gave one-word answers. Awkward.', tone: 'bad', stats: { happiness: -4 } },
      },
      { label: 'Say no', resolve: () => ({ text: 'You turned down the talk show.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'fame_freebies',
    minAge: 16,
    cooldown: 3,
    when: famous(50),
    text: () => '',
    resolve: (_s, rng) => {
      const gift = rng.pick(['a designer wardrobe', 'a luxury watch', 'a week at a five-star resort', 'a new phone before it launched', 'a case of rare champagne'])
      return { text: `A brand sent you ${gift} for free, hoping you'd be seen with it.`, tone: 'good', stats: { happiness: 4 } }
    },
  },
  {
    id: 'fame_family_spotlight',
    minAge: 20,
    cooldown: 6,
    when: (s) => famous(50)(s) && people(s, 'child').some((c) => c.age >= 6 && c.age < 18),
    text: () => 'Photographers have started following your kids to school.',
    choices: [
      { label: 'Publicly ask for privacy', resolve: () => ({ text: 'Your statement asking for privacy earned respect.', tone: 'good', apply: (g) => void (g.renown.image = clamp(g.renown.image + 2)) }) },
      { label: 'Move them to a private school', resolve: () => ({ text: 'You moved the kids to a private school with tight security.', tone: 'neutral', money: -40_000, closeness: { child: 3 } }) },
      { label: 'Put the kids in the spotlight too', resolve: () => ({ text: 'Your kids started their own accounts. They love it; you hope it lasts.', tone: 'neutral', closeness: { child: 5 }, apply: (g) => void (g.renown.fame = clamp(g.renown.fame + 1)) }) },
    ],
  },
]

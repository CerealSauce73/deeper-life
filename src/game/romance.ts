import type { GameEvent } from './events'
import { netWorth } from './money'
import { datingPool } from './relationships'
import type { Rng } from './rng'
import { meetSomeone, who } from './social'
import type { GameState, Gender, Outcome, Relative } from './types'
import { clamp, datingDefault, fmtMoney, spouseOrPartner } from './util'

// ---------- Sexuality ----------

/** Who you date: one gender, or both. Stored in `flags.dates`. */
export type Dates = Gender | 'any'

export const datesOf = (s: GameState): Dates => {
  const d = s.flags.dates
  return d === 'male' || d === 'female' || d === 'any' ? d : datingDefault(s.character.gender)
}

export function orientationLabel(gender: Gender, dates: Dates): string {
  if (dates === 'any') return 'Bisexual'
  if (dates !== gender) return 'Straight'
  return gender === 'female' ? 'Lesbian' : 'Gay'
}

/** The choices shown to a player of this gender. */
export const orientations = (gender: Gender): { dates: Dates; label: string }[] =>
  ([datingDefault(gender), gender, 'any'] as Dates[]).map((dates) => ({ dates, label: orientationLabel(gender, dates) }))

const straight = (g: Gender, d: Dates) => d === datingDefault(g)

/** Coming to terms with who you are. Coming out is a popup when it's news to your family. */
export function setOrientation(s: GameState, dates: Dates): Outcome | null {
  if (s.character.age < 12 || datesOf(s) === dates) return null
  const label = orientationLabel(s.character.gender, dates).toLowerCase()
  const news = !straight(s.character.gender, dates) && !s.flags.came_out
  return {
    text: `You realized you're ${label}.`,
    tone: 'neutral',
    apply: (g) => void (g.flags.dates = dates),
    next: news ? 'coming_out' : undefined,
  }
}

// ---------- Dating apps ----------

export type DatingAppId = 'sparkr' | 'rainbo' | 'velvet'

export const VELVET_FEE = 2_500
export const VELVET_WORTH = 1_000_000
export const VELVET_LOOKS = 85

export const DATING_APPS: Record<DatingAppId, { label: string; blurb: string }> = {
  sparkr: { label: 'Sparkr', blurb: 'The big swipe app for straight singles.' },
  rainbo: { label: 'Rainbo', blurb: 'For gay, lesbian and bi singles.' },
  velvet: { label: 'Velvet', blurb: `Invite-only, for the rich. Get in with ${fmtMoney(VELVET_WORTH)} net worth or stunning looks. ${fmtMoney(VELVET_FEE)} a year.` },
}

const opposite = (g: Gender): Gender => (g === 'male' ? 'female' : 'male')

/** Who the app will show you: the people you date that the app is for. */
function appPool(s: GameState, app: DatingAppId): Gender[] {
  const me = s.character.gender
  const pool = datingPool(s)
  if (app === 'sparkr') return pool.filter((g) => g === opposite(me))
  if (app === 'rainbo') return pool.filter((g) => g === me)
  return pool
}

/** Why you can't use this app right now. */
export function appProblem(s: GameState, app: DatingAppId): string | null {
  if (s.character.age < 18) return 'Age 18+'
  if (spouseOrPartner(s)) return "You're taken"
  if (!appPool(s, app).length) return app === 'sparkr' ? 'For straight and bi singles' : 'For gay, lesbian and bi singles'
  if (app === 'velvet') {
    if (netWorth(s) < VELVET_WORTH && s.stats.looks < VELVET_LOOKS) return 'Application denied'
    if (s.money < VELVET_FEE) return `Costs ${fmtMoney(VELVET_FEE)}`
  }
  return null
}

/** Swipe on a dating app: someone new shows up in a popup. */
export function datingApp(s: GameState, rng: Rng, app: DatingAppId): Outcome | null {
  if (appProblem(s, app)) return null
  const o = meetSomeone(s, rng, 'date', { gender: appPool(s, app), where: `on ${DATING_APPS[app].label}`, rich: app === 'velvet' })
  if (!o) return null
  return app === 'velvet' ? { ...o, money: -VELVET_FEE } : o
}

export type RomanceAction = { type: 'set_orientation'; dates: Dates } | { type: 'dating_app'; app?: DatingAppId }

export function romanceAction(s: GameState, rng: Rng, a: RomanceAction): Outcome | null {
  switch (a.type) {
    case 'set_orientation':
      return setOrientation(s, a.dates)
    case 'dating_app':
      return datingApp(s, rng, a.app ?? (appPool(s, 'sparkr').length ? 'sparkr' : 'rainbo'))
  }
}

export const romanceKey = (a: RomanceAction): string => (a.type === 'dating_app' ? `dating_app:${a.app ?? 'sparkr'}` : a.type)

// ---------- Events ----------

const EX = ['ex'] as const
const reachable = (s: GameState) => (r: Relative) => r.alive && r.relation === 'ex' && !r.blocked && r.age >= 16 && s.character.age >= 16
const anyEx = (test: (r: Relative) => boolean = () => true) => (s: GameState) => s.family.some((r) => reachable(s)(r) && test(r))
const pickEx = (test: (r: Relative) => boolean = () => true) => (s: GameState, rng: Rng) => {
  const list = s.family.filter((r) => reachable(s)(r) && test(r))
  return list.length ? rng.pick(list).id : undefined
}
const ex = (s: GameState) => who(s, [...EX])
const exName = (s: GameState) => ex(s)?.firstName ?? 'Your ex'
const toEx = (s: GameState, d: number) => ({ [ex(s)!.id]: d })
const single = (s: GameState) => !spouseOrPartner(s)
const canDate = (s: GameState) => single(s) && !!ex(s) && datingPool(s).includes(ex(s)!.gender)

/** You and your ex are back on. */
function rekindle(s: GameState): Outcome['apply'] {
  const id = ex(s)!.id
  return (g) => {
    const q = g.family.find((r) => r.id === id)
    if (!q) return
    q.relation = 'partner'
    q.closeness = Math.max(q.closeness, 60)
    q.since = g.character.age
    delete q.exWas
  }
}
const block = (s: GameState): Outcome['apply'] => {
  const id = ex(s)!.id
  return (g) => void (g.family.find((r) => r.id === id)!.blocked = true)
}
/** Cheating on whoever you're with now. */
const cheat = (rng: Rng): Partial<Outcome> => ({ flags: { cheated_on_partner: true }, schedule: rng.chance(0.6) ? [{ eventId: 'affair_discovered', inYears: [1, 3] }] : [] })

export const ROMANCE_EVENTS: GameEvent[] = [
  {
    id: 'questioning',
    minAge: 13,
    maxAge: 17,
    once: true,
    weight: 0.6,
    text: () => "You've been thinking a lot about who you're really attracted to.",
    choices: [
      ...(['straight', 'gay', 'bi'] as const).map((k) => ({
        label: k === 'straight' ? "I'm straight" : k === 'gay' ? "I'm gay" : "I'm bi",
        resolve: (s: GameState): Outcome => {
          const me = s.character.gender
          const dates: Dates = k === 'straight' ? opposite(me) : k === 'gay' ? me : 'any'
          if (datesOf(s) === dates) return { text: `You're ${orientationLabel(me, dates).toLowerCase()}, and you're at peace with it.`, tone: 'good', stats: { happiness: 3 } }
          return setOrientation(s, dates)!
        },
      })),
      { label: "I'm still figuring it out", resolve: () => ({ text: "You decided there's no rush to figure it out.", tone: 'neutral' }) },
    ],
  },
  {
    id: 'coming_out',
    scheduledOnly: true,
    text: (s) => `You're ${orientationLabel(s.character.gender, datesOf(s)).toLowerCase()}. Do you tell people?`,
    choices: [
      {
        label: 'Tell your family',
        resolve: (s, rng) => {
          const parents = s.family.filter((r) => r.alive && (r.relation === 'mother' || r.relation === 'father' || r.relation === 'guardian'))
          const ok = parents.filter(() => rng.chance(0.75))
          const bad = parents.filter((p) => !ok.includes(p))
          const by: Record<string, number> = {}
          for (const p of ok) by[p.id] = 6
          for (const p of bad) by[p.id] = -20
          return {
            text: !parents.length
              ? 'You told your family. They love you just the same.'
              : !bad.length
                ? 'You came out to your family. They hugged you and said they love you, no matter what.'
                : `You came out to your family. ${bad.map((p) => p.firstName).join(' and ')} didn't take it well.`,
            tone: bad.length ? 'neutral' : 'good',
            stats: { happiness: bad.length ? 2 : 10 },
            closenessById: by,
            flags: { came_out: true },
          }
        },
      },
      { label: 'Tell your friends first', resolve: () => ({ text: 'You told your closest friends. They had your back.', tone: 'good', stats: { happiness: 6 }, closeness: { friend: 6 } }) },
      { label: 'Keep it to yourself for now', resolve: () => ({ text: 'You kept it to yourself for now.', tone: 'neutral', stats: { happiness: -3 } }) },
    ],
  },
  {
    id: 'ex_late_text',
    minAge: 16,
    cooldown: 3,
    when: anyEx(),
    focus: pickEx(),
    text: (s) => `It's 1 a.m. Your phone buzzes. It's ${exName(s)}: "u up?"`,
    choices: [
      {
        label: 'Go over',
        resolve: (s, rng) => {
          const taken = spouseOrPartner(s)
          if (taken) return { text: `You snuck out to see ${exName(s)} behind ${taken.firstName}'s back.`, tone: 'neutral', stats: { happiness: 4 }, closenessById: toEx(s, 8), ...cheat(rng) }
          if (canDate(s) && rng.chance(0.35)) return { text: `One night with ${exName(s)} turned into getting back together.`, tone: 'good', stats: { happiness: 8 }, apply: rekindle(s) }
          return { text: `You went over to ${exName(s)}'s. You both pretended it didn't mean anything.`, tone: 'neutral', stats: { happiness: 4 }, closenessById: toEx(s, 6) }
        },
      },
      { label: 'Leave them on read', resolve: (s) => ({ text: `You left ${exName(s)} on read and went back to sleep.`, tone: 'good', stats: { happiness: 2 } }) },
      { label: 'Block them', resolve: (s) => ({ text: `You blocked ${exName(s)}. Peace at last.`, tone: 'neutral', apply: block(s) }) },
    ],
  },
  {
    id: 'ex_wants_back',
    minAge: 16,
    cooldown: 5,
    when: (s) => single(s) && anyEx((r) => r.closeness >= 25 && datingPool(s).includes(r.gender))(s),
    focus: (s, rng) => pickEx((r) => r.closeness >= 25 && datingPool(s).includes(r.gender))(s, rng),
    text: (s) => `${exName(s)} sends you a long message: "I've been doing a lot of thinking. I miss us. Can we try again?"`,
    choices: [
      { label: 'Get back together', resolve: (s) => ({ text: `You and ${exName(s)} are back together.`, tone: 'good', stats: { happiness: 8 }, apply: rekindle(s) }) },
      {
        label: 'Just be friends',
        resolve: (s) => {
          const id = ex(s)!.id
          return {
            text: `You told ${exName(s)} you'd rather be friends. They took it well.`,
            tone: 'neutral',
            apply: (g) => {
              const q = g.family.find((r) => r.id === id)!
              q.relation = 'friend'
              q.closeness = Math.max(q.closeness, 45)
            },
          }
        },
      },
      { label: 'No. It ended for a reason', resolve: (s) => ({ text: `You told ${exName(s)} it's over for good.`, tone: 'neutral', closenessById: toEx(s, -10) }) },
    ],
  },
  {
    id: 'ex_jealous',
    minAge: 18,
    cooldown: 6,
    weight: 0.7,
    when: (s) => !single(s) && anyEx((r) => r.age >= 18)(s),
    focus: pickEx((r) => r.age >= 18),
    text: (s) => `${exName(s)} shows up drunk at your door, crying that ${spouseOrPartner(s)!.firstName} will never love you like they did.`,
    choices: [
      { label: 'Call them a ride home', resolve: (s) => ({ text: `You put ${exName(s)} in a cab. ${spouseOrPartner(s)!.firstName} appreciated how you handled it.`, tone: 'good', closeness: { spouse: 4, partner: 4 } }) },
      {
        label: 'Let them in to talk',
        resolve: (s, rng) =>
          rng.chance(0.5)
            ? { text: `You talked with ${exName(s)} until sunrise. ${spouseOrPartner(s)!.firstName} is NOT happy about it.`, tone: 'bad', closeness: { spouse: -12, partner: -15 }, closenessById: toEx(s, 8) }
            : { text: `You and ${exName(s)} talked, and it ended with a kiss.`, tone: 'neutral', closenessById: toEx(s, 12), ...cheat(rng) },
      },
      { label: 'Get a restraining order', resolve: (s) => ({ text: `You got a restraining order against ${exName(s)}.`, tone: 'neutral', money: -1_500, apply: block(s) }) },
    ],
  },
  {
    id: 'ex_new_partner',
    minAge: 16,
    cooldown: 4,
    when: anyEx(),
    focus: pickEx(),
    text: (s) => `You run into ${exName(s)} at the grocery store. They're holding hands with someone new.`,
    choices: [
      { label: 'Act like you are thriving', resolve: (s, rng) => (rng.chance(s.stats.happiness / 100) ? { text: "You pulled it off. You've never looked better.", tone: 'good', stats: { happiness: 4 } } : { text: 'You knocked over a pyramid of cans. Not the look.', tone: 'bad', stats: { happiness: -5 } }) },
      { label: 'Be happy for them', resolve: (s) => ({ text: `You congratulated ${exName(s)}. It felt like closure.`, tone: 'good', stats: { happiness: 3 }, closenessById: toEx(s, 6) }) },
      { label: 'Hide behind the cereal', resolve: () => ({ text: 'You hid in the cereal aisle for 20 minutes.', tone: 'neutral', stats: { happiness: -2 } }) },
    ],
  },
  {
    id: 'ex_wedding',
    minAge: 20,
    cooldown: 10,
    weight: 0.6,
    when: anyEx((r) => r.age >= 20),
    focus: pickEx((r) => r.age >= 20),
    text: (s) => `${exName(s)} is getting married, and you got an invitation.`,
    choices: [
      { label: 'Go and wish them well', resolve: (s) => ({ text: `You went to ${exName(s)}'s wedding. Mature of you.`, tone: 'good', money: -200, closenessById: toEx(s, 8) }) },
      {
        label: 'Object during the ceremony',
        resolve: (s, rng) => {
          const name = exName(s)
          const id = ex(s)!.id
          if (canDate(s) && rng.chance(Math.max(0.05, (ex(s)!.closeness - 30) / 120))) {
            return { text: `You stood up and objected. ${name} ran down the aisle... into your arms. The guests were stunned.`, tone: 'good', stats: { happiness: 15 }, apply: rekindle(s) }
          }
          return {
            text: `You objected. Security dragged you out, and the video went viral.`,
            tone: 'bad',
            stats: { happiness: -10 },
            apply: (g) => {
              g.renown.image = clamp(g.renown.image - 3)
              const q = g.family.find((r) => r.id === id)
              if (q) {
                q.closeness = clamp(q.closeness - 30)
                q.blocked = true
              }
            },
          }
        },
      },
      { label: 'Skip it', resolve: () => ({ text: 'You skipped the wedding.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'ex_needs_money',
    minAge: 22,
    cooldown: 8,
    weight: 0.6,
    when: (s) => s.money >= 3_000 && anyEx((r) => r.age >= 20)(s),
    focus: pickEx((r) => r.age >= 20),
    text: (s) => `Out of nowhere, ${exName(s)} reaches out. They're in trouble and need $3,000.`,
    choices: [
      { label: 'Send it', resolve: (s, rng) => ({ text: rng.chance(0.4) ? `${exName(s)} actually paid you back. Huh.` : `${exName(s)} thanked you. You'll never see that money again.`, tone: 'neutral', money: rng.chance(0.4) ? 0 : -3_000, closenessById: toEx(s, 12) }) },
      { label: 'Say no', resolve: (s) => ({ text: `You told ${exName(s)} you couldn't help.`, tone: 'neutral', closenessById: toEx(s, -6) }) },
    ],
  },
  {
    id: 'ex_post',
    minAge: 14,
    cooldown: 5,
    when: (s) => anyEx((r) => r.closeness < 30)(s) && !!s.feed,
    focus: pickEx((r) => r.closeness < 30),
    text: (s) => `${exName(s)} posted a long, passive-aggressive rant about you. Your friends are sending you screenshots.`,
    choices: [
      { label: 'Post a reply', resolve: (_s, rng) => (rng.chance(0.5) ? { text: 'Your reply was devastating. The internet declared you the winner.', tone: 'good', stats: { happiness: 5 } } : { text: 'The flame war got ugly. Everyone looks bad.', tone: 'bad', stats: { happiness: -6 }, apply: (g) => void (g.renown.image = clamp(g.renown.image - 2)) }) },
      { label: 'Stay classy and ignore it', resolve: () => ({ text: "You didn't take the bait.", tone: 'good', stats: { happiness: 2 } }) },
      { label: 'Block them', resolve: (s) => ({ text: `You blocked ${exName(s)}.`, tone: 'neutral', apply: block(s) }) },
    ],
  },
]


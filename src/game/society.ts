import { inPrison } from './crime'
import type { GameEvent } from './events'
import { protection } from './luxury'
import { mixSeed, Rng } from './rng'
import { rivalsOf } from './rivals'
import { allCompanies, companyValue, holderAt, personOf, titleOf, worldBillionaires, type Exec, type ExecRole } from './world'
import { portfolioValue } from './stocks'
import type { GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'

// The Obsidian Circle: a secret society of the rich and powerful. Some members are secretly vampires.

// ---------- Types ----------

export type CircleStatus = 'invited' | 'member' | 'refused' | 'expelled' | 'left' | 'leaked'
export type Perk = 'tip' | 'scandal' | 'board' | 'politics' | 'cleanup'

export interface CircleMember {
  id: string
  name: string
  /** What they are in public. */
  title: string
  rank: number
  /** Secretly a vampire. Decided at random for each game. */
  vampire: boolean
  /** You've found out what they are. */
  revealed: boolean
  /** Rival billionaire, if they're one of yours. */
  rivalId?: string
  /** Who they are in the world: a founder, family head or executive at a real (or listed) company. */
  personId?: string
}

export interface Circle {
  status: CircleStatus
  rank: number
  /** 0-100: how the Circle sees you. Favors raise it; asking for perks spends it. */
  standing: number
  since: number | null
  members: CircleMember[]
  /** Favors you've done for the Circle. */
  favors: number
}

// ---------- Catalog ----------

export const RANKS = ['Initiate', 'Adept', 'Keeper', 'Inner Circle', 'Grand Master']
/** Yearly dues by rank. */
export const DUES = [100_000, 500_000, 2_000_000, 8_000_000, 0]
/** Standing needed to be raised to the next rank. */
export const PROMOTION_STANDING = [40, 55, 70, 85]
export const INVITE = { worth: 50_000_000, fame: 30, age: 25 }
export const TITHE = { share: 0.02, min: 1_000_000 }

export const PERKS: Record<Perk, { label: string; blurb: string; rank: number; cost: number }> = {
  tip: { label: 'A market tip', blurb: 'A word from a member about a deal before it is announced.', rank: 0, cost: 15 },
  scandal: { label: 'Bury a scandal', blurb: 'Editors and producers suddenly lose interest in your bad news.', rank: 1, cost: 15 },
  board: { label: 'Rig a board vote', blurb: 'Members on the right boards favor your biggest company. Its value jumps.', rank: 1, cost: 20 },
  politics: { label: 'Friends in government', blurb: 'Senators and ministers take your calls.', rank: 2, cost: 15 },
  cleanup: { label: 'Make it go away', blurb: 'Fraud investigations, pending charges and police attention quietly disappear.', rank: 2, cost: 30 },
}

const FIRST = ['Augustin', 'Celeste', 'Lord Edmund', 'Isolde', 'Damian', 'Vivienne', 'Cornelius', 'Seraphina', 'Lucan', 'Ottoline', 'Magnus', 'Lady Theodora', 'Silas', 'Ravenna']
const LAST = ['Ashcombe', 'Vantreight', 'Morrow', 'Blackwood', 'Delacroix', 'Thorne', 'Valcourt', 'Sinclair', 'Crane', 'Harrowgate', 'Lisle', 'Draven']
const TITLES = [
  'Supreme Court justice',
  'Senate majority leader',
  'central bank governor',
  'media heiress',
  'oil baron',
  'four-star general',
  'archbishop',
  'hedge fund titan',
  'shipping magnate',
  'tech founder',
  'European royal',
  'film studio head',
]

// ---------- State ----------

/** Older saves, and most lives, have no Circle. */
export const circleOf = (s: GameState): Circle | null => s.circle ?? null
export const isMember = (s: GameState) => s.circle?.status === 'member'
export const rankName = (c: Circle) => RANKS[c.rank]
/** From the Inner Circle up, you know who the vampires are. */
export const seesVampires = (c: Circle) => c.rank >= 3

/** People from the world for the Circle: mostly billionaires, plus the chairs, CEOs and board members of the biggest companies. */
function worldPeople(s: GameState, rng: Rng, n: number, taken: Set<string>): Exec[] {
  const out: Exec[] = []
  const rich = worldBillionaires(s).filter((b) => !taken.has(b.exec.id))
  const big = allCompanies(s).filter((c) => companyValue(s, c) >= 50e9)
  for (let i = 0; i < n * 6 && out.length < n; i++) {
    let e: Exec | undefined
    // Two in three are on the rich list; the rest sit at the top of a big company.
    if (rich.length && (i % 3 !== 2 || !big.length)) e = rng.pick(rich.slice(0, out.length === 0 ? 10 : 60)).exec
    else if (big.length) {
      const c = rng.pick(big)
      e = holderAt(s, c, rng.pick(['chair', 'ceo', 'cfo', 'director', 'director2'] as ExecRole[]))
    }
    if (!e || taken.has(e.id)) continue
    taken.add(e.id)
    out.push(e)
  }
  return out
}

const memberFor = (s: GameState, e: Exec, id: string, rank: number, vampire: boolean): CircleMember => ({
  id,
  name: e.name,
  title: titleOf(s, e.id),
  rank,
  vampire,
  revealed: false,
  personId: e.id,
  ...(rivalsOf(s).some((r) => r.id === e.id) ? { rivalId: e.id } : {}),
})

/** Membership drawn fresh for each game: who sits in the Circle, and which of them are vampires. */
export function newCircle(s: GameState, rng: Rng): Circle {
  const members: CircleMember[] = []
  const taken = new Set<string>()
  // A couple of your rival billionaires are members too.
  const rivals = rivalsOf(s).filter((r) => r.personId && rng.chance(0.3)).slice(0, 2)
  for (const r of rivals) taken.add(r.personId!)
  const people = worldPeople(s, rng, 9, taken)
  people.forEach((e, i) => members.push(memberFor(s, e, `cm${i}`, i === 0 ? 4 : rng.int(1, 3), rng.chance(0.35))))
  for (const r of rivals) {
    const e = personOf(s, r.personId!)
    if (e) members.push(memberFor(s, e, `cm_${r.id}`, rng.int(1, 3), rng.chance(0.35)))
  }
  // A world too small to fill the Circle falls back on old money nobody has heard of.
  const used = new Set(members.map((m) => m.name))
  for (let i = members.length; i < 9; i++) {
    let name = ''
    do name = `${rng.pick(FIRST)} ${rng.pick(LAST)}`
    while (used.has(name))
    used.add(name)
    members.push({ id: `cm${i}`, name, title: rng.pick(TITLES), rank: i === 0 ? 4 : rng.int(1, 3), vampire: rng.chance(0.35), revealed: false })
  }
  // There's always at least one.
  if (!members.some((m) => m.vampire)) members[rng.int(1, members.length - 1)].vampire = true
  return { status: 'invited', rank: 0, standing: 0, since: null, members, favors: 0 }
}

const ensure = (g: GameState) => g.circle!

export const tithe = (worth: number) => Math.max(TITHE.min, Math.round((worth * TITHE.share) / 100_000) * 100_000)

// ---------- Actions ----------

export function attendProblem(s: GameState): string | null {
  return isMember(s) ? null : 'Only members attend.'
}

/** The yearly gathering at a country estate: robes, candles and very good wine. */
export function attendGathering(s: GameState, rng: Rng): Outcome | null {
  const c = circleOf(s)
  if (!c || attendProblem(s)) return null
  const hidden = c.members.filter((m) => m.vampire && !m.revealed)
  const glimpse = hidden.length > 0 && rng.chance(0.15 + c.rank * 0.05)
  const who = glimpse ? rng.pick(hidden) : null
  return {
    text: who
      ? `At the gathering you caught ${who.name}, the ${who.title}, in a candlelit hallway. They have no reflection in the mirror, and there was blood on their collar. They smiled at you. "Our secret."`
      : `You spent a weekend at the Circle's estate. Masks, oaths and quiet conversations with people who run the world.`,
    tone: 'neutral',
    stats: { happiness: 4 },
    apply: (g) => {
      const x = ensure(g)
      x.standing = clamp(x.standing + 8)
      if (who) x.members.find((m) => m.id === who.id)!.revealed = true
    },
  }
}

export function promotionProblem(s: GameState): string | null {
  const c = circleOf(s)
  if (!c || !isMember(s)) return 'Only members can rise.'
  if (c.rank >= RANKS.length - 1) return 'You lead the Circle.'
  if (c.standing < PROMOTION_STANDING[c.rank]) return `Needs standing ${PROMOTION_STANDING[c.rank]}.`
  return null
}

export function seekRank(s: GameState, rng: Rng): Outcome | null {
  const c = circleOf(s)
  if (!c || promotionProblem(s)) return null
  const next = c.rank + 1
  const odds = 0.5 + (c.standing - PROMOTION_STANDING[c.rank]) / 50 + c.favors * 0.03
  if (!rng.chance(Math.min(0.9, odds))) {
    return { text: `The elders weighed you for ${RANKS[next]} and said: not yet.`, tone: 'neutral', apply: (g) => void (ensure(g).standing = clamp(ensure(g).standing - 5)) }
  }
  const top = next === RANKS.length - 1
  return {
    text: top
      ? `The old Grand Master stepped aside, and the Circle knelt to you. You are Grand Master of the Obsidian Circle.`
      : next === 3
        ? `You were raised to the Inner Circle. In the vault beneath the estate, the elders told you the truth: some of them are not human.`
        : `You were raised to ${RANKS[next]} of the Obsidian Circle.`,
    tone: 'good',
    stats: { happiness: 10 },
    apply: (g) => {
      const x = ensure(g)
      x.rank = next
      x.standing = clamp(x.standing - 15)
      if (next >= 3) for (const m of x.members) m.revealed = true
      if (top) for (const m of x.members) if (m.rank === 4) m.rank = 3
    },
  }
}

export function perkProblem(s: GameState, perk: Perk): string | null {
  const c = circleOf(s)
  if (!c || !isMember(s)) return 'Only members can ask.'
  const p = PERKS[perk]
  if (c.rank < p.rank) return `Needs rank ${RANKS[p.rank]}.`
  if (c.standing < p.cost) return `Costs ${p.cost} standing.`
  if (perk === 'board' && !s.businesses.length) return 'You have no company to help.'
  return null
}

export function askPerk(s: GameState, perk: Perk): Outcome | null {
  const c = circleOf(s)
  if (!c || perkProblem(s, perk)) return null
  const spend = (g: GameState) => void (ensure(g).standing = clamp(ensure(g).standing - PERKS[perk].cost))
  switch (perk) {
    case 'tip': {
      const gain = Math.round(Math.max(500_000, portfolioValue(s) * 0.08) * (1 + c.rank * 0.5))
      const m = c.members.find((x) => x.personId && x.rank >= 1) ?? c.members[1]
      return {
        text: `${m ? `${m.name}, ${m.title},` : 'A member'} mentioned a merger a week before it was announced. You made ${fmtMoney(gain)} and nobody asked how.`,
        tone: 'good',
        money: gain,
        apply: spend,
      }
    }
    case 'scandal':
      return {
        text: 'The stories about you stopped running. Reporters were reassigned; one took a job abroad.',
        tone: 'good',
        apply: (g) => {
          spend(g)
          g.renown.image = clamp(g.renown.image + 15)
        },
      }
    case 'board': {
      const b = [...s.businesses].sort((x, y) => y.value * y.ownership - x.value * x.ownership)[0]
      return {
        text: `Friendly directors steered a contract to ${b.name}. Its value jumped 15%.`,
        tone: 'good',
        apply: (g) => {
          spend(g)
          const x = g.businesses.find((y) => y.id === b.id)
          if (x) x.value = Math.round(x.value * 1.15)
        },
      }
    }
    case 'politics':
      return {
        text: 'A dinner with the right people. The capital is very open to your ideas now.',
        tone: 'good',
        apply: (g) => {
          spend(g)
          g.politics.influence = clamp(g.politics.influence + 25)
        },
      }
    case 'cleanup':
      return {
        text: 'Files went missing. A prosecutor retired early. Whatever was hanging over you is gone.',
        tone: 'good',
        apply: (g) => {
          spend(g)
          delete g.flags.fraud
          delete g.flags.pending_sentence
          delete g.flags.pending_crime
          if (g.underworld) g.underworld.heat = 0
        },
      }
  }
}

export function leaveCircle(s: GameState, leak: boolean): Outcome | null {
  const c = circleOf(s)
  if (!c || !isMember(s)) return null
  if (leak) {
    const book = 5_000_000 + c.rank * 5_000_000
    return {
      text: `You told the world everything: the rituals, the names, the rigged votes${c.rank >= 3 ? ', and what some of them really are' : ''}. The book deal paid ${fmtMoney(book)}. You'd better watch your back.`,
      tone: 'neutral',
      money: book,
      stats: { happiness: -5 },
      schedule: [
        { eventId: 'circle_revenge', inYears: [1, 3] },
        { eventId: 'circle_revenge', inYears: [4, 8] },
      ],
      apply: (g) => {
        ensure(g).status = 'leaked'
        g.renown.fame = clamp(g.renown.fame + 30)
        g.renown.image = clamp(g.renown.image + 10)
      },
    }
  }
  return {
    text: 'You returned your ring and walked out of the Circle. Nobody leaves. They let you go anyway, for now.',
    tone: 'neutral',
    schedule: c.rank >= 2 ? [{ eventId: 'circle_revenge', inYears: [2, 6] }] : [],
    apply: (g) => void (ensure(g).status = 'left'),
  }
}

// ---------- Yearly ----------

/** Members' public titles follow their careers. Older saves had made-up members: the world's people take their seats, keeping rank and secrets. */
export function syncCircleMembers(s: GameState) {
  const c = s.circle
  if (!c) return
  const taken = new Set(c.members.map((m) => m.personId).filter((x): x is string => !!x))
  const rng = new Rng(mixSeed(s.worldSeed, s.character.birthYear, 79))
  for (const m of c.members) {
    if (m.personId) {
      m.title = titleOf(s, m.personId)
      if (rivalsOf(s).some((r) => r.id === m.personId)) m.rivalId = m.personId
      continue
    }
    if (m.rivalId && rivalsOf(s).some((r) => r.id === m.rivalId)) continue
    const e = worldPeople(s, rng, 1, taken)[0]
    if (!e) continue
    Object.assign(m, { name: e.name, title: titleOf(s, e.id), personId: e.id, rivalId: rivalsOf(s).some((r) => r.id === e.id) ? e.id : undefined })
  }
}

/** Dues, fading standing, and the Circle's quiet help. Returns dues paid. */
export function circleTick(s: GameState): number {
  const c = s.circle
  if (!c) return 0
  syncCircleMembers(s)
  // An invitation not taken up lapses after a year.
  if (c.status !== 'member') return 0
  const dues = DUES[c.rank]
  c.standing = clamp(c.standing - 5)
  if (c.standing <= 0) {
    c.status = 'expelled'
    addLog(s, 'The Obsidian Circle expelled you. Your ring was returned in a black envelope, with no note.', 'bad')
    s.scheduled.push({ eventId: 'circle_revenge', atAge: s.character.age + 1 })
    return 0
  }
  // The highest ranks can get a member out of prison.
  if (inPrison(s) && c.rank >= 3 && c.standing >= 40) {
    c.standing = clamp(c.standing - 30)
    delete s.flags.prison_until
    addLog(s, 'A judge reviewed your case overnight and set you free. The Circle takes care of its own.', 'good')
  }
  // The Grand Master keeps a share of everyone's dues.
  return c.rank === RANKS.length - 1 ? -10_000_000 : dues
}

/** Once you're rich and famous enough, the invitation comes within a few years. Membership is drawn fresh for each game. */
export function circleInvite(s: GameState, worth: number) {
  if (!circleInviteReady(s, worth)) return
  if (new Rng(mixSeed(s.worldSeed, s.character.age, 78)).next() > 0.35) return
  s.circle = newCircle(s, new Rng(mixSeed(s.worldSeed, s.character.birthYear, 77)))
  s.flags.circle_worth = worth
  s.scheduled.push({ eventId: 'circle_invitation', atAge: s.character.age })
}

// ---------- Events ----------

const eligible = (s: GameState, worth: number) => worth >= INVITE.worth && s.renown.fame >= INVITE.fame && s.character.age >= INVITE.age
export const circleInviteReady = (s: GameState, worth: number) => !s.circle && eligible(s, worth)

const vampireMember = (s: GameState) => circleOf(s)?.members.find((m) => m.vampire && m.revealed)

export const SOCIETY_EVENTS: GameEvent[] = [
  {
    id: 'circle_invitation',
    scheduledOnly: true,
    text: () =>
      'A black envelope sealed with obsidian wax was waiting on your pillow. Inside: "You have been noticed. Come alone to the address below, at midnight, masked." Nobody saw who left it.',
    choices: [
      {
        label: 'Go',
        resolve: () => ({ text: 'You went. Candles, masks, and a voice from the dark: "There will be tests."', tone: 'neutral', next: 'circle_trial' }),
      },
      {
        label: 'Burn the letter',
        resolve: () => ({ text: 'You burned it. Some nights you wonder what you missed.', tone: 'neutral', apply: (g) => void (g.circle && (g.circle.status = 'refused')) }),
      },
    ],
  },
  {
    id: 'circle_trial',
    scheduledOnly: true,
    text: (s) =>
      `The first test is the tithe: ${fmtMoney(tithe(Number(s.flags.circle_worth ?? INVITE.worth)))}, paid in cash, no questions. The second is loyalty: they want proof you'll put the Circle before anyone, even a friend. The third is silence, forever.`,
    choices: [
      {
        label: 'Pay and swear the oath',
        resolve: (s) => {
          const cost = tithe(Number(s.flags.circle_worth ?? INVITE.worth))
          if (s.money < cost) return { text: "You couldn't raise the tithe. The candles went out, and the door closed behind you.", tone: 'bad', apply: (g) => void (g.circle!.status = 'refused') }
          return {
            text: 'You paid, swore on an old book, and cut ties with a friend who asked too many questions. You are an Initiate of the Obsidian Circle.',
            tone: 'good',
            money: -cost,
            stats: { happiness: 6 },
            closeness: { friend: -15 },
            apply: (g) => {
              const c = g.circle!
              c.status = 'member'
              c.rank = 0
              c.standing = 30
              c.since = g.character.age
              delete g.flags.circle_worth
            },
          }
        },
      },
      {
        label: 'Walk away',
        resolve: () => ({ text: 'You walked away. A car followed you home, then turned off.', tone: 'neutral', apply: (g) => void (g.circle!.status = 'refused') }),
      },
    ],
  },
  {
    id: 'circle_favor',
    minAge: 25,
    cooldown: 2,
    weight: 1.5,
    when: (s) => isMember(s),
    text: (s) => {
      const r = rivalsOf(s).find((x) => !circleOf(s)!.members.some((m) => m.rivalId === x.id))
      return r
        ? `The Circle sends word: ${r.name} has crossed them. Use whatever you have to hurt their business.`
        : 'The Circle sends word: they need a large, quiet donation to a candidate you have never met.'
    },
    choices: [
      {
        label: 'Do it',
        resolve: (s) => {
          const r = rivalsOf(s).find((x) => !circleOf(s)!.members.some((m) => m.rivalId === x.id))
          const cost = Math.min(Math.max(0, s.money), 2_000_000 * (circleOf(s)!.rank + 1))
          return {
            text: r ? `You leaned on ${r.name}'s suppliers and bankers until it hurt. The Circle noticed.` : `You sent ${fmtMoney(cost)} where they asked. The Circle noticed.`,
            tone: 'neutral',
            money: r ? -Math.round(cost / 2) : -cost,
            apply: (g) => {
              const c = ensure(g)
              c.standing = clamp(c.standing + 15)
              c.favors += 1
              const x = r && rivalsOf(g).find((y) => y.id === r.id)
              if (x) {
                x.worth = Math.round(x.worth * 0.9)
                x.feud = clamp(x.feud + 20)
              }
            },
          }
        },
      },
      {
        label: 'Refuse',
        resolve: () => ({ text: 'You said no. A long silence on the line, then a click.', tone: 'bad', apply: (g) => void (ensure(g).standing = clamp(ensure(g).standing - 25)) }),
      },
    ],
  },
  {
    id: 'circle_take_the_fall',
    minAge: 25,
    cooldown: 8,
    weight: 0.5,
    when: (s) => isMember(s) && circleOf(s)!.rank >= 1,
    text: (s) => `A prosecutor is closing in on ${circleOf(s)!.members[1].name}. The Circle asks you to take the blame for a "paperwork error" worth a fine and some bad press.`,
    choices: [
      {
        label: 'Take the fall',
        resolve: (s) => ({
          text: 'You took the fine and the headlines. The Circle owes you now.',
          tone: 'neutral',
          money: -Math.min(Math.max(0, s.money), 5_000_000),
          apply: (g) => {
            const c = ensure(g)
            c.standing = clamp(c.standing + 25)
            c.favors += 2
            g.renown.image = clamp(g.renown.image - 10)
          },
        }),
      },
      { label: 'Let them sink', resolve: () => ({ text: 'You let them handle it. The elders remember.', tone: 'bad', apply: (g) => void (ensure(g).standing = clamp(ensure(g).standing - 20)) }) },
    ],
  },
  {
    id: 'circle_vampire_secret',
    minAge: 25,
    cooldown: 10,
    weight: 0.6,
    when: (s) => isMember(s) && !!vampireMember(s) && !s.vampire && !s.flags.vampire_offer,
    text: (s) => {
      const v = vampireMember(s)!
      return `${v.name} took you aside after midnight. "You know what I am. I could make you like me: no more aging, and centuries to grow your fortune. Or you could forget we spoke."`
    },
    choices: [
      {
        label: 'Ask to be turned',
        resolve: (s) => ({
          text: `${vampireMember(s)!.name} smiled. "Next year, at midnight. Be sure." Your heart was racing.`,
          tone: 'neutral',
          schedule: [{ eventId: 'vampire_turning', inYears: 1 }],
          apply: (g) => {
            ensure(g).standing = clamp(ensure(g).standing + 5)
            g.flags.vampire_offer = vampireMember(s)!.name
          },
        }),
      },
      { label: 'Forget it', resolve: () => ({ text: 'You told no one. Some secrets keep you alive.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'circle_revenge',
    scheduledOnly: true,
    text: () => '',
    resolve: (s, rng) => {
      if (protection(s) > 0 && new Rng(mixSeed(s.worldSeed, s.character.age, s.rewinds, 31)).next() < protection(s))
        return { text: 'A car with no plates ran a red light toward you. Your security got you clear. The Circle does not forget.', tone: 'good', stats: { happiness: -6 } }
      if (rng.chance(0.25)) return { text: 'The Circle settled its account.', tone: 'bad', death: 'an accident nobody could explain' }
      if (s.businesses.length && rng.chance(0.5)) {
        const b = s.businesses[0]
        return {
          text: `Contracts vanished, banks called in loans and auditors arrived at ${b.name}, all in the same week. Its value collapsed.`,
          tone: 'bad',
          apply: (g) => {
            const x = g.businesses.find((y) => y.id === b.id)
            if (x) x.value = Math.round(x.value * 0.5)
          },
        }
      }
      return { text: 'Your brakes failed on a mountain road. You survived, barely.', tone: 'bad', stats: { health: -35, happiness: -15 } }
    },
  },
]


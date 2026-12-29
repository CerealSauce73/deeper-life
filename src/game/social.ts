import type { GameEvent } from './events'
import { randomFirstName, randomLastName } from './names'
import { datingPool } from './relationships'
import type { Rng } from './rng'
import { remember } from './bonds'
import type { GameState, Gender, Meeting, Outcome, Relative, RelationType, Trait } from './types'
import { addLog, aOrAn, clamp, createPerson, fmtMoney, people, spouseOrPartner } from './util'

// ---------- Personalities ----------

export const TRAITS: Record<Trait, { label: string; /** How easy they are to get along with. */ warmth: number; blurb: string }> = {
  kind: { label: 'Kind', warmth: 0.15, blurb: 'always looking out for others' },
  funny: { label: 'Funny', warmth: 0.1, blurb: 'the class clown' },
  popular: { label: 'Popular', warmth: -0.05, blurb: 'knows everyone' },
  nerdy: { label: 'Nerdy', warmth: 0.05, blurb: 'into books, games and science' },
  athletic: { label: 'Athletic', warmth: 0, blurb: 'always at practice' },
  shy: { label: 'Shy', warmth: -0.05, blurb: 'quiet until you get to know them' },
  rebellious: { label: 'Rebellious', warmth: -0.05, blurb: 'breaks every rule' },
  mean: { label: 'Mean', warmth: -0.25, blurb: 'has a cruel streak' },
  ambitious: { label: 'Ambitious', warmth: -0.05, blurb: 'wants to win at everything' },
  artsy: { label: 'Artsy', warmth: 0.05, blurb: 'draws, paints and plays guitar' },
  gossip: { label: 'Gossip', warmth: 0, blurb: 'knows everyone\'s secrets' },
  loyal: { label: 'Loyal', warmth: 0.1, blurb: 'sticks by their friends' },
}
const TRAIT_IDS = Object.keys(TRAITS) as Trait[]
const randomTrait = (rng: Rng) => rng.pick(TRAIT_IDS)

const JOBS = ['nurse', 'teacher', 'chef', 'software developer', 'firefighter', 'lawyer', 'graphic designer', 'bartender', 'accountant', 'musician', 'personal trainer', 'architect', 'vet', 'journalist', 'pilot', 'barista']

const RICH_JOBS = ['hedge fund manager', 'tech founder', 'surgeon', 'heir to a shipping fortune', 'private equity partner', 'real estate developer', 'pro athlete', 'movie producer', 'oil heiress', 'venture capitalist', 'restaurant mogul', 'fashion designer']

/** People you know from somewhere, but who aren't family. */
export const ACQUAINTANCES: RelationType[] = ['classmate', 'coworker', 'neighbor', 'enemy']
export const isAcquaintance = (r: Relative) => ACQUAINTANCES.includes(r.relation)

const inK12 = (s: GameState) => s.education.stage === 'elementary' || s.education.stage === 'middle' || s.education.stage === 'high'
const schoolName = (s: GameState) => (s.education.stage === 'university' || s.education.stage === 'grad_school' ? 'college' : 'school')

/** Someone new joins your world. */
export function addPerson(s: GameState, rng: Rng, relation: RelationType, met: string, opts: { age?: number; closeness?: number; gender?: Gender } = {}): Relative {
  const p = createPerson(s, rng, relation, { age: opts.age, closeness: opts.closeness ?? rng.int(30, 55), gender: opts.gender })
  p.trait = randomTrait(rng)
  p.met = met
  return p
}

const classmateAge = (s: GameState, rng: Rng) => (inK12(s) ? s.character.age : Math.max(18, s.character.age + rng.int(-2, 4)))

// ---------- Who's around ----------

/** Classmates come with school, coworkers with a job. Friends stay when you move on; the rest fade. */
export function socialTick(s: GameState, rng: Rng) {
  const age = s.character.age
  const stage = s.education.stage
  const lastStage = s.flags.social_stage as string | undefined
  // A new school means a new class.
  if (stage !== lastStage) {
    s.family = s.family.filter((r) => r.relation !== 'classmate')
    if (stage) s.flags.social_stage = stage
    else delete s.flags.social_stage
  }
  if (stage && age >= 5) {
    const target = stage === 'university' || stage === 'grad_school' ? 5 : 6
    const have = s.family.filter((r) => r.alive && r.relation === 'classmate').length
    for (let i = have; i < target; i++) addPerson(s, rng, 'classmate', schoolName(s), { age: classmateAge(s, rng) })
  }
  // Coworkers come with the job.
  const job = s.job?.careerId ?? (s.athlete?.stage === 'pro' ? 'athlete' : undefined)
  if (job !== s.flags.social_job) {
    s.family = s.family.filter((r) => r.relation !== 'coworker')
    if (job) s.flags.social_job = job
    else delete s.flags.social_job
  }
  if (job && age >= 14) {
    const have = s.family.filter((r) => r.alive && r.relation === 'coworker').length
    for (let i = have; i < 4; i++) addPerson(s, rng, 'coworker', 'work', { age: job === 'athlete' ? rng.int(20, 34) : rng.int(Math.max(16, age - 10), Math.max(25, age + 15)) })
  }
  // Neighbors once you have your own place.
  const neighbors = s.family.filter((r) => r.alive && r.relation === 'neighbor')
  if (s.home.kind === 'parents') s.family = s.family.filter((r) => r.relation !== 'neighbor')
  else if (neighbors.length < 2 && age >= 18) addPerson(s, rng, 'neighbor', 'your street', { age: rng.int(25, 75) })
  // Grudges fade.
  for (const r of s.family) if (r.relation === 'enemy' && r.alive && rng.chance(0.15)) r.closeness = clamp(r.closeness + 6)
  s.family = s.family.filter((r) => !(r.relation === 'enemy' && r.closeness >= 40))
}

// ---------- Meeting new people ----------

const PLACES = {
  kid: ['on the playground', 'at the park', 'at a birthday party', 'at summer camp'],
  teen: ['at a party', 'at the mall', 'at the skate park', 'at summer camp', 'online'],
  adult: ['at the gym', 'at a coffee shop', "at a friend's party", 'at a concert', 'at the dog park', 'in a cooking class', 'at a bar', 'on a hiking trail'],
  date: ['on a dating app', 'at a bar', "at a friend's party", 'at the gym', 'at a wedding', 'in line at the grocery store', 'at a concert'],
}

/** You run into someone. What happens next is your call (see the meet_someone and meet_date events). */
export function meetSomeone(s: GameState, rng: Rng, purpose: 'friend' | 'date', opts: { gender?: Gender[]; where?: string; rich?: boolean } = {}): Outcome | null {
  const age = s.character.age
  if (purpose === 'friend' && age < 5) return null
  if (purpose === 'date' && (age < 15 || spouseOrPartner(s))) return null
  const gender = purpose === 'date' ? rng.pick(opts.gender ?? datingPool(s)) : rng.pick<Gender>(['male', 'female'])
  const theirAge = purpose === 'date' ? Math.max(age >= 18 ? 18 : 15, age + rng.int(opts.rich ? -8 : -4, opts.rich ? 10 : 4)) : Math.max(5, age + rng.int(-3, 3))
  const where = opts.where ?? (purpose === 'date' ? rng.pick(age < 18 ? PLACES.teen : PLACES.date) : rng.pick(age < 13 ? PLACES.kid : age < 18 ? PLACES.teen : PLACES.adult))
  const m: Meeting = {
    firstName: randomFirstName(rng, gender),
    lastName: randomLastName(rng),
    gender,
    age: theirAge,
    trait: randomTrait(rng),
    where,
    purpose,
    job: opts.rich ? rng.pick(RICH_JOBS) : theirAge >= 22 ? rng.pick(JOBS) : undefined,
    income: opts.rich ? rng.int(25, 400) * 10_000 : theirAge >= 22 ? rng.int(20, 110) * 1000 : undefined,
  }
  return { text: '', apply: (g) => void (g.meeting = m), next: purpose === 'date' ? 'meet_date' : 'meet_someone' }
}

const describe = (m: Meeting) =>
  `${m.firstName} ${m.lastName}, ${m.age}${m.job ? `, ${aOrAn(TRAITS[m.trait].label.toLowerCase())} ${m.job}` : `, who is ${TRAITS[m.trait].blurb}`}${m.income && m.income >= 250_000 ? ` who makes ${fmtMoney(m.income)} a year` : ''}`

function befriendMet(rng: Rng, odds: number, how: string): Outcome {
  return {
    text: '',
    apply: (g) => {
      const m = g.meeting
      delete g.meeting
      if (!m) return
      if (!rng.chance(odds)) {
        addLog(g, `${how} ${m.firstName} was polite, but it didn't turn into a friendship.`, 'neutral')
        return
      }
      const p = createPerson(g, rng, 'friend', { gender: m.gender, age: m.age, closeness: rng.int(50, 70) })
      Object.assign(p, { firstName: m.firstName, lastName: m.lastName, trait: m.trait, met: m.where.replace(/^(at|on|in) (the |a |an )?/, '') })
      addLog(g, `${how} You and ${m.firstName} became friends.`, 'good')
      g.stats.happiness = clamp(g.stats.happiness + 4)
    },
  }
}

function dateMet(rng: Rng, odds: number, how: string, closeness: [number, number]): Outcome {
  return {
    text: '',
    apply: (g) => {
      const m = g.meeting
      delete g.meeting
      if (!m) return
      if (!rng.chance(odds)) {
        addLog(g, `${how} ${m.firstName} wasn't interested.`, 'bad')
        g.stats.happiness = clamp(g.stats.happiness - 3)
        return
      }
      const p = createPerson(g, rng, 'partner', { gender: m.gender, age: m.age, income: m.income ?? 0, closeness: rng.int(closeness[0], closeness[1]) })
      Object.assign(p, { firstName: m.firstName, lastName: m.lastName, trait: m.trait, met: m.where.replace(/^(at|on|in) (the |a |an )?/, '') })
      addLog(g, `${how} You started dating ${m.firstName}.`, 'good')
      g.stats.happiness = clamp(g.stats.happiness + 8)
    },
  }
}

const warmth = (s: GameState) => TRAITS[s.meeting?.trait ?? 'kind'].warmth

// ---------- Helpers for social events ----------

/** The person this event is about: the one picked when it started, or the first who fits. */
export function who(s: GameState, relations: RelationType[]): Relative | undefined {
  const f = s.flags.focus
  return s.family.find((r) => r.id === f && r.alive) ?? s.family.find((r) => r.alive && relations.includes(r.relation))
}
const pick = (relations: RelationType[], test: (r: Relative) => boolean = () => true) => (s: GameState, rng: Rng) => {
  const list = s.family.filter((r) => r.alive && relations.includes(r.relation) && test(r))
  return list.length ? rng.pick(list).id : undefined
}
const any = (relations: RelationType[], test: (r: Relative) => boolean = () => true) => (s: GameState) => s.family.some((r) => r.alive && relations.includes(r.relation) && test(r))

/** Turns someone into a friend, an enemy, or nudges how much they like you. */
function become(id: string, relation: RelationType, closeness?: number) {
  return (g: GameState) => {
    const r = g.family.find((x) => x.id === id)
    if (!r) return
    r.relation = relation
    if (closeness !== undefined) r.closeness = closeness
    r.since = g.character.age
  }
}
const like = (id: string, d: number) => ({ [id]: d })
const pop = (d: number) => (g: GameState) => {
  if (g.education.stage) g.education.popularity = clamp((g.education.popularity ?? 40) + d)
}
const name = (r: Relative | undefined) => r?.firstName ?? 'Someone'
const trait = (r: Relative | undefined) => (r?.trait ? TRAITS[r.trait] : undefined)
const odds = (r: Relative | undefined, base: number) => Math.max(0.05, Math.min(0.95, base + (trait(r)?.warmth ?? 0)))

const CLASS: RelationType[] = ['classmate']
const FRIEND: RelationType[] = ['friend']
const WORK: RelationType[] = ['coworker']

// ---------- Events ----------

export const SOCIAL_EVENTS: GameEvent[] = [
  {
    id: 'meet_someone',
    scheduledOnly: true,
    when: (s) => !!s.meeting,
    text: (s) => `${s.meeting!.where.replace(/^\w/, (c) => c.toUpperCase())} you meet ${describe(s.meeting!)}. What do you do?`,
    choices: [
      { label: 'Invite them to hang out', resolve: (s, rng) => befriendMet(rng, 0.45 + warmth(s) + s.stats.happiness / 300, 'You asked if they wanted to hang out.') },
      { label: 'Bond over something you both like', resolve: (s, rng) => befriendMet(rng, 0.35 + warmth(s) + s.stats.smarts / 250, 'You found something you both love.') },
      { label: 'Make them laugh', resolve: (s, rng) => befriendMet(rng, 0.3 + warmth(s) + s.stats.looks / 300 + (s.meeting?.trait === 'funny' ? 0.15 : 0), 'You cracked a joke.') },
      { label: 'Say hi and move on', resolve: () => ({ text: '', apply: (g) => void delete g.meeting }) },
    ],
  },
  {
    id: 'meet_date',
    scheduledOnly: true,
    when: (s) => !!s.meeting,
    text: (s) => `${s.meeting!.where.replace(/^\w/, (c) => c.toUpperCase())} you meet ${describe(s.meeting!)}. ${s.meeting!.gender === 'male' ? 'He' : 'She'} keeps smiling at you.`,
    choices: [
      { label: 'Ask them out', resolve: (s, rng) => dateMet(rng, 0.3 + s.stats.looks / 200 + warmth(s), 'You asked them out.', [45, 65]) },
      { label: 'Flirt and play it cool', resolve: (s, rng) => dateMet(rng, 0.2 + s.stats.looks / 160 + warmth(s), 'You flirted and let them come to you.', [60, 80]) },
      { label: 'Get their number and text later', resolve: (s, rng) => dateMet(rng, 0.35 + s.stats.happiness / 300 + warmth(s), 'You texted the next day.', [40, 60]) },
      { label: 'Not my type', resolve: () => ({ text: '', apply: (g) => void delete g.meeting }) },
    ],
  },

  // ---------- School ----------
  {
    id: 'new_kid',
    minAge: 6,
    maxAge: 18,
    cooldown: 2,
    weight: 1.5,
    when: (s) => inK12(s),
    text: () => 'A new kid joins your class and sits next to you. They look nervous.',
    choices: [
      {
        label: 'Introduce yourself',
        resolve: (s, rng) => ({
          text: '',
          apply: (g) => {
            const p = addPerson(g, rng, 'classmate', 'school', { age: g.character.age })
            if (rng.chance(0.7)) {
              p.relation = 'friend'
              p.closeness = rng.int(55, 70)
              addLog(g, `You introduced yourself to ${p.firstName}. You've been friends ever since.`, 'good')
            } else addLog(g, `You introduced yourself to ${p.firstName}. They're nice, if a little ${TRAITS[p.trait!].label.toLowerCase()}.`, 'neutral')
            pop(1)(g)
            void s
          },
        }),
      },
      { label: 'Ignore them', resolve: (_s, rng) => ({ text: '', apply: (g) => void addLog(g, `You ignored the new kid, ${addPerson(g, rng, 'classmate', 'school', { age: g.character.age, closeness: 30 }).firstName}.`, 'neutral') }) },
      {
        label: 'Make fun of them',
        resolve: (_s, rng) => ({
          text: '',
          apply: (g) => {
            const p = addPerson(g, rng, 'enemy', 'school', { age: g.character.age, closeness: 5 })
            addLog(g, `You made fun of the new kid, ${p.firstName}. The popular kids laughed. ${p.firstName} won't forget it.`, 'bad')
            pop(3)(g)
          },
        }),
      },
    ],
  },
  {
    id: 'birthday_invite',
    minAge: 5,
    maxAge: 17,
    cooldown: 2,
    weight: 1.2,
    when: any(CLASS),
    focus: pick(CLASS),
    text: (s) => `${name(who(s, CLASS))} invited you to their birthday party.`,
    choices: [
      { label: 'Go and bring a great gift', resolve: (s) => ({ text: `You went to ${name(who(s, CLASS))}'s party. They loved your gift.`, tone: 'good', stats: { happiness: 5 }, closenessById: like(who(s, CLASS)!.id, 15), apply: pop(2) }) },
      { label: 'Go', resolve: (s) => ({ text: `You had fun at ${name(who(s, CLASS))}'s party.`, tone: 'good', stats: { happiness: 4 }, closenessById: like(who(s, CLASS)!.id, 8) }) },
      { label: "Don't go", resolve: (s) => ({ text: `You skipped ${name(who(s, CLASS))}'s party.`, tone: 'neutral', closenessById: like(who(s, CLASS)!.id, -8) }) },
    ],
  },
  {
    id: 'copy_homework',
    minAge: 9,
    maxAge: 22,
    cooldown: 2,
    when: (s) => !!s.education.stage && any(CLASS)(s),
    focus: pick(CLASS),
    text: (s) => `${name(who(s, CLASS))} begs to copy your homework before class.`,
    choices: [
      {
        label: 'Let them',
        resolve: (s, rng) => {
          const p = who(s, CLASS)!
          return rng.chance(0.2)
            ? { text: `The teacher noticed you and ${p.firstName} had the same answers. You both got zeros.`, tone: 'bad', grades: -5, closenessById: like(p.id, 5) }
            : { text: `You let ${p.firstName} copy. They owe you one.`, tone: 'good', closenessById: like(p.id, 12) }
        },
      },
      { label: 'Offer to help them study instead', resolve: (s) => ({ text: `You helped ${name(who(s, CLASS))} study. You both did better.`, tone: 'good', grades: 2, closenessById: like(who(s, CLASS)!.id, 8) }) },
      { label: 'Say no', resolve: (s) => ({ text: `You told ${name(who(s, CLASS))} to do their own homework.`, tone: 'neutral', closenessById: like(who(s, CLASS)!.id, -10) }) },
    ],
  },
  {
    id: 'lunch_table',
    minAge: 8,
    maxAge: 18,
    cooldown: 3,
    when: (s) => inK12(s) && any(CLASS, (r) => r.trait === 'popular')(s),
    focus: pick(CLASS, (r) => r.trait === 'popular'),
    text: (s) => `${name(who(s, CLASS))}, one of the popular kids, waves you over to sit at their lunch table.`,
    choices: [
      { label: 'Sit with them', resolve: (s) => ({ text: `You sat with ${name(who(s, CLASS))}'s crowd. Everyone noticed.`, tone: 'good', stats: { happiness: 4 }, closenessById: like(who(s, CLASS)!.id, 10), apply: pop(8) }) },
      { label: 'Stay with your friends', resolve: () => ({ text: 'You stayed with your own friends. They appreciated it.', tone: 'good', closeness: { friend: 5 } }) },
    ],
  },
  {
    id: 'rumor',
    minAge: 10,
    maxAge: 22,
    cooldown: 3,
    when: (s) => !!s.education.stage && any(['classmate', 'enemy'], (r) => r.trait === 'gossip' || r.trait === 'mean' || r.relation === 'enemy')(s),
    focus: pick(['classmate', 'enemy'], (r) => r.trait === 'gossip' || r.trait === 'mean' || r.relation === 'enemy'),
    text: (s) => `${name(who(s, ['classmate', 'enemy']))} is spreading a nasty rumor about you around ${schoolName(s)}.`,
    choices: [
      {
        label: 'Confront them',
        resolve: (s, rng) => {
          const p = who(s, ['classmate', 'enemy'])!
          return rng.chance(0.5)
            ? { text: `You confronted ${p.firstName} in front of everyone. They backed down.`, tone: 'good', apply: pop(4) }
            : { text: `You confronted ${p.firstName} and it turned into a screaming match. Now you're enemies.`, tone: 'bad', apply: (g) => void (become(p.id, 'enemy', 5)(g), pop(-3)(g)) }
        },
      },
      { label: 'Spread a worse rumor about them', resolve: (s) => ({ text: `You fired back with a rumor about ${name(who(s, ['classmate', 'enemy']))}. It's war now.`, tone: 'neutral', apply: (g) => void (become(who(s, ['classmate', 'enemy'])!.id, 'enemy', 0)(g), pop(2)(g)) }) },
      { label: 'Ignore it', resolve: () => ({ text: 'You ignored the rumor. It died down, eventually.', tone: 'neutral', stats: { happiness: -4 }, apply: pop(-3) }) },
      { label: 'Tell a teacher', resolve: (s) => ({ text: `The teacher talked to ${name(who(s, ['classmate', 'enemy']))}. It stopped, but some kids called you a snitch.`, tone: 'neutral', apply: pop(-2) }) },
    ],
  },
  {
    id: 'group_project',
    minAge: 10,
    maxAge: 24,
    cooldown: 2,
    when: (s) => !!s.education.stage && s.family.filter((r) => r.alive && r.relation === 'classmate').length >= 2,
    focus: pick(CLASS),
    text: (s) => `You got paired with ${name(who(s, CLASS))} for a big group project. They're ${trait(who(s, CLASS))?.blurb ?? 'hard to read'}.`,
    choices: [
      {
        label: 'Split the work fairly',
        resolve: (s, rng) => {
          const p = who(s, CLASS)!
          return p.trait === 'rebellious' || (p.trait === 'popular' && rng.chance(0.5))
            ? { text: `${p.firstName} didn't do their half. You got a C.`, tone: 'bad', grades: -3, closenessById: like(p.id, -5) }
            : { text: `You and ${p.firstName} made a great team and got an A.`, tone: 'good', grades: 4, closenessById: like(p.id, 12) }
        },
      },
      { label: 'Do it all yourself', resolve: (s) => ({ text: `You did the whole project. ${name(who(s, CLASS))} got the same A.`, tone: 'neutral', grades: 3, stats: { happiness: -3 }, closenessById: like(who(s, CLASS)!.id, 6) }) },
      { label: 'Let them do it all', resolve: (s, rng) => (rng.chance(0.5) ? { text: `${name(who(s, CLASS))} carried you. Nice.`, tone: 'good', grades: 1, closenessById: like(who(s, CLASS)!.id, -8) } : { text: `${name(who(s, CLASS))} told the teacher you did nothing.`, tone: 'bad', grades: -6, closenessById: like(who(s, CLASS)!.id, -10) }) },
    ],
  },
  {
    id: 'sleepover',
    minAge: 7,
    maxAge: 14,
    cooldown: 3,
    when: any(['friend', 'classmate']),
    focus: pick(['friend', 'classmate']),
    text: (s) => `${name(who(s, ['friend', 'classmate']))} wants to have a sleepover at your place.`,
    choices: [
      { label: 'Ask your parents', resolve: (s, rng) => (rng.chance(0.65) ? { text: `You stayed up all night with ${name(who(s, ['friend', 'classmate']))} telling ghost stories.`, tone: 'good', stats: { happiness: 6 }, closenessById: like(who(s, ['friend', 'classmate'])!.id, 12) } : { text: 'Your parents said no.', tone: 'neutral' }) },
      { label: 'Go to their house instead', resolve: (s) => ({ text: `You slept over at ${name(who(s, ['friend', 'classmate']))}'s house. Their family is wild.`, tone: 'good', stats: { happiness: 5 }, closenessById: like(who(s, ['friend', 'classmate'])!.id, 10) }) },
      { label: 'Say no', resolve: () => ({ text: 'You said no to the sleepover.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'enemy_ambush',
    minAge: 8,
    maxAge: 30,
    cooldown: 3,
    when: any(['enemy']),
    focus: pick(['enemy']),
    text: (s) => `${name(who(s, ['enemy']))} has it out for you. Today they ${s.character.age < 18 ? 'tripped you in the hallway' : 'trashed you to everyone you know'}.`,
    choices: [
      { label: 'Get revenge', resolve: (_s, rng) => (rng.chance(0.5) ? { text: 'Your revenge was perfect. Everyone was talking about it.', tone: 'good', stats: { happiness: 5 }, apply: pop(3) } : { text: 'Your revenge backfired and you got in trouble.', tone: 'bad', grades: -4, stats: { happiness: -4 } }) },
      { label: 'Try to make peace', resolve: (s, rng) => (rng.chance(odds(who(s, ['enemy']), 0.4)) ? { text: `You talked it out with ${name(who(s, ['enemy']))}. You're not friends, but it's over.`, tone: 'good', apply: become(who(s, ['enemy'])!.id, s.education.stage ? 'classmate' : 'neighbor', 45) } : { text: `${name(who(s, ['enemy']))} laughed in your face.`, tone: 'bad', stats: { happiness: -4 } }) },
      { label: 'Ignore them', resolve: () => ({ text: 'You walked away. It still stung.', tone: 'neutral', stats: { happiness: -3 } }) },
    ],
  },
  {
    id: 'classmate_friend',
    minAge: 6,
    cooldown: 2,
    weight: 1.3,
    when: any(['classmate', 'coworker', 'neighbor'], (r) => r.closeness >= 50),
    focus: pick(['classmate', 'coworker', 'neighbor'], (r) => r.closeness >= 50),
    text: (s) => {
      const p = who(s, ['classmate', 'coworker', 'neighbor'])
      return `${name(p)}, your ${p?.relation ?? 'classmate'}, asks if you want to hang out this weekend.`
    },
    choices: [
      { label: 'Sure!', resolve: (s) => ({ text: `You hung out with ${name(who(s, ['classmate', 'coworker', 'neighbor']))}. You're real friends now.`, tone: 'good', stats: { happiness: 4 }, apply: become(who(s, ['classmate', 'coworker', 'neighbor'])!.id, 'friend', 62) }) },
      { label: 'Maybe another time', resolve: (s) => ({ text: `You told ${name(who(s, ['classmate', 'coworker', 'neighbor']))} maybe another time.`, tone: 'neutral', closenessById: like(who(s, ['classmate', 'coworker', 'neighbor'])!.id, -6) }) },
    ],
  },

  // ---------- Friends ----------
  {
    id: 'friend_hard_time',
    minAge: 10,
    cooldown: 3,
    when: any(FRIEND),
    focus: pick(FRIEND),
    text: (s) => `Your friend ${name(who(s, FRIEND))} is going through a rough time${s.character.age >= 18 ? ' after a breakup' : ' at home'} and calls you late at night.`,
    choices: [
      { label: 'Listen for as long as they need', resolve: (s) => ({ text: `You stayed on the phone with ${name(who(s, FRIEND))} until 3 a.m. They won't forget it.`, tone: 'good', closenessById: like(who(s, FRIEND)!.id, 15), stats: { health: -1 } }) },
      { label: 'Give them advice', resolve: (s, rng) => (rng.chance(0.6) ? { text: `Your advice really helped ${name(who(s, FRIEND))}.`, tone: 'good', closenessById: like(who(s, FRIEND)!.id, 8) } : { text: `${name(who(s, FRIEND))} didn't want advice. They wanted you to listen.`, tone: 'bad', closenessById: like(who(s, FRIEND)!.id, -5) }) },
      { label: "Say you're too busy", resolve: (s) => ({ text: `You told ${name(who(s, FRIEND))} you were too busy.`, tone: 'bad', closenessById: like(who(s, FRIEND)!.id, -15) }) },
    ],
  },
  {
    id: 'friends_fight',
    minAge: 10,
    cooldown: 4,
    when: (s) => s.family.filter((r) => r.alive && r.relation === 'friend').length >= 2,
    text: (s) => {
      const [a, b] = s.family.filter((r) => r.alive && r.relation === 'friend')
      return `Your friends ${a.firstName} and ${b.firstName} had a huge fight. Both want you on their side.`
    },
    choices: [
      {
        label: 'Side with the first',
        resolve: (s) => {
          const [a, b] = s.family.filter((r) => r.alive && r.relation === 'friend')
          return { text: `You sided with ${a.firstName}. ${b.firstName} stopped talking to you.`, tone: 'neutral', closenessById: { [a.id]: 12, [b.id]: -30 } }
        },
      },
      {
        label: 'Side with the second',
        resolve: (s) => {
          const [a, b] = s.family.filter((r) => r.alive && r.relation === 'friend')
          return { text: `You sided with ${b.firstName}. ${a.firstName} stopped talking to you.`, tone: 'neutral', closenessById: { [b.id]: 12, [a.id]: -30 } }
        },
      },
      {
        label: 'Get them to make up',
        resolve: (s, rng) => {
          const [a, b] = s.family.filter((r) => r.alive && r.relation === 'friend')
          return rng.chance(0.5)
            ? { text: `You got ${a.firstName} and ${b.firstName} to hug it out. Peacemaker.`, tone: 'good', closenessById: { [a.id]: 8, [b.id]: 8 } }
            : { text: 'They both got mad at you for meddling.', tone: 'bad', closenessById: { [a.id]: -8, [b.id]: -8 } }
        },
      },
    ],
  },
  {
    id: 'friend_trip',
    minAge: 16,
    cooldown: 3,
    when: (s) => any(FRIEND, (r) => r.age >= 16)(s) && s.money >= 1_000,
    focus: pick(FRIEND, (r) => r.age >= 16),
    text: (s) => `${name(who(s, FRIEND))} wants to go on a road trip with you. It'll cost about $1,000.`,
    choices: [
      { label: "Let's go!", resolve: (s, rng) => ({ text: rng.chance(0.15) ? `The car broke down in the desert, but you and ${name(who(s, FRIEND))} still laugh about it.` : `You and ${name(who(s, FRIEND))} had the trip of a lifetime.`, tone: 'good', money: -1_000, stats: { happiness: 10 }, closenessById: like(who(s, FRIEND)!.id, 15) }) },
      { label: "Can't afford it", resolve: (s) => ({ text: `You told ${name(who(s, FRIEND))} you couldn't go.`, tone: 'neutral', closenessById: like(who(s, FRIEND)!.id, -4) }) },
    ],
  },
  {
    id: 'best_friend',
    minAge: 8,
    cooldown: 5,
    when: (s) => any(FRIEND, (r) => r.closeness >= 85 && !r.best)(s) && !s.family.some((r) => r.best && r.alive),
    focus: pick(FRIEND, (r) => r.closeness >= 85 && !r.best),
    text: (s) => `${name(who(s, FRIEND))} says you're their best friend in the whole world.`,
    choices: [
      { label: "You're mine too", resolve: (s) => ({ text: `You and ${name(who(s, FRIEND))} are best friends.`, tone: 'good', stats: { happiness: 8 }, apply: (g) => void (g.family.find((r) => r.id === who(s, FRIEND)!.id)!.best = true) }) },
      { label: 'Laugh it off', resolve: (s) => ({ text: `You laughed it off. ${name(who(s, FRIEND))} looked a little hurt.`, tone: 'neutral', closenessById: like(who(s, FRIEND)!.id, -8) }) },
    ],
  },
  {
    id: 'friend_wedding',
    minAge: 22,
    maxAge: 60,
    cooldown: 4,
    when: any(FRIEND, (r) => r.age >= 22),
    focus: pick(FRIEND, (r) => r.age >= 22),
    text: (s) => `${name(who(s, FRIEND))} is getting married and wants you there.`,
    choices: [
      { label: 'Give a toast and dance all night', resolve: (s, rng) => (rng.chance(0.8) ? { text: `Your toast at ${name(who(s, FRIEND))}'s wedding made everyone cry.`, tone: 'good', money: -300, stats: { happiness: 6 }, closenessById: like(who(s, FRIEND)!.id, 12) } : { text: 'You had a few too many and your toast went off the rails.', tone: 'bad', money: -300, closenessById: like(who(s, FRIEND)!.id, -10) }) },
      { label: 'Go and bring a gift', resolve: (s) => ({ text: `You went to ${name(who(s, FRIEND))}'s wedding.`, tone: 'good', money: -300, closenessById: like(who(s, FRIEND)!.id, 6), apply: (g) => remember(g, who(s, FRIEND)!.id, 'You came to my wedding', 1) }) },
      { label: 'Skip it', resolve: (s) => ({ text: `You missed ${name(who(s, FRIEND))}'s wedding.`, tone: 'bad', closenessById: like(who(s, FRIEND)!.id, -20), apply: (g) => remember(g, who(s, FRIEND)!.id, 'You skipped my wedding', -3) }) },
    ],
  },
  {
    id: 'old_friend_calls',
    minAge: 25,
    cooldown: 6,
    weight: 0.7,
    when: (s) => s.family.filter((r) => r.alive && r.relation === 'friend').length < 3,
    text: () => 'An old friend you lost touch with sends you a message: "Hey stranger. Coffee sometime?"',
    choices: [
      { label: 'Meet up', resolve: () => ({ text: "You met up and it was like no time had passed.", tone: 'good', stats: { happiness: 6 }, addPerson: 'friend' }) },
      { label: 'Leave them on read', resolve: () => ({ text: "You didn't answer.", tone: 'neutral' }) },
    ],
  },

  // ---------- Work and home ----------
  {
    id: 'coworker_lunch',
    minAge: 16,
    cooldown: 2,
    weight: 1.2,
    when: any(WORK),
    focus: pick(WORK),
    text: (s) => `${name(who(s, WORK))} from work asks if you want to grab lunch.`,
    choices: [
      { label: 'Go', resolve: (s, rng) => (rng.chance(odds(who(s, WORK), 0.6)) ? { text: `Lunch with ${name(who(s, WORK))} turned into a weekly thing. You're friends now.`, tone: 'good', apply: become(who(s, WORK)!.id, 'friend', 60) } : { text: `Lunch with ${name(who(s, WORK))} was awkward. Lots of talk about spreadsheets.`, tone: 'neutral', closenessById: like(who(s, WORK)!.id, 3) }) },
      { label: 'Eat at your desk', resolve: () => ({ text: 'You ate at your desk and got ahead on work.', tone: 'neutral', performance: 2 }) },
    ],
  },
  {
    id: 'office_gossip',
    minAge: 18,
    cooldown: 3,
    when: any(WORK, (r) => r.trait === 'gossip' || r.trait === 'mean'),
    focus: pick(WORK, (r) => r.trait === 'gossip' || r.trait === 'mean'),
    text: (s) => `${name(who(s, WORK))} pulls you aside to trash-talk the boss.`,
    choices: [
      { label: 'Join in', resolve: (s, rng) => (rng.chance(0.25) ? { text: 'The boss overheard everything.', tone: 'bad', performance: -15, closenessById: like(who(s, WORK)!.id, 8) } : { text: `You and ${name(who(s, WORK))} bonded over complaining.`, tone: 'neutral', closenessById: like(who(s, WORK)!.id, 10) }) },
      { label: 'Walk away', resolve: () => ({ text: 'You walked away from the gossip.', tone: 'neutral' }) },
      { label: 'Tell the boss', resolve: (s) => ({ text: `You told the boss what ${name(who(s, WORK))} said. The boss was grateful; ${name(who(s, WORK))} was not.`, tone: 'neutral', performance: 8, apply: become(who(s, WORK)!.id, 'enemy', 5) }) },
    ],
  },
  {
    id: 'office_romance',
    minAge: 20,
    cooldown: 5,
    when: (s) => !spouseOrPartner(s) && any(WORK, (r) => r.age >= 18 && datingPool(s).includes(r.gender))(s),
    focus: (s, rng) => pick(WORK, (r) => r.age >= 18 && datingPool(s).includes(r.gender))(s, rng),
    text: (s) => `At the office party, ${name(who(s, WORK))} from work flirts with you all night.`,
    choices: [
      {
        label: 'Ask them out',
        resolve: (s, rng) =>
          rng.chance(0.6)
            ? { text: `You and ${name(who(s, WORK))} started dating. You're keeping it quiet at work.`, tone: 'good', stats: { happiness: 8 }, apply: become(who(s, WORK)!.id, 'partner', 65) }
            : { text: `${name(who(s, WORK))} said they don't date coworkers.`, tone: 'bad', stats: { happiness: -4 } },
      },
      { label: 'Keep it professional', resolve: () => ({ text: 'You kept it professional.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'new_neighbors',
    minAge: 18,
    cooldown: 5,
    when: (s) => s.home.kind !== 'parents',
    text: () => 'New neighbors moved in next door.',
    choices: [
      { label: 'Bring over cookies', resolve: (_s, rng) => ({ text: '', apply: (g) => void addLog(g, `You brought cookies to ${addPerson(g, rng, 'neighbor', 'your street', { age: rng.int(25, 70), closeness: 65 }).firstName} next door. They were thrilled.`, 'good') }) },
      { label: 'Wave from the porch', resolve: (_s, rng) => ({ text: '', apply: (g) => void addLog(g, `You waved to your new neighbor, ${addPerson(g, rng, 'neighbor', 'your street', { age: rng.int(25, 70) }).firstName}.`, 'neutral') }) },
      { label: 'Complain about their moving truck', resolve: (_s, rng) => ({ text: '', apply: (g) => void addLog(g, `You yelled at your new neighbor, ${addPerson(g, rng, 'enemy', 'your street', { age: rng.int(25, 70), closeness: 10 }).firstName}, about the moving truck. Off to a great start.`, 'bad') }) },
    ],
  },
  {
    id: 'neighbor_noise',
    minAge: 18,
    cooldown: 4,
    when: any(['neighbor']),
    focus: pick(['neighbor']),
    text: (s) => `Your neighbor ${name(who(s, ['neighbor']))} has been blasting music at 2 a.m.`,
    choices: [
      { label: 'Knock and ask nicely', resolve: (s, rng) => (rng.chance(odds(who(s, ['neighbor']), 0.65)) ? { text: `${name(who(s, ['neighbor']))} apologized and turned it down.`, tone: 'good', closenessById: like(who(s, ['neighbor'])!.id, 5) } : { text: `${name(who(s, ['neighbor']))} slammed the door in your face.`, tone: 'bad', apply: become(who(s, ['neighbor'])!.id, 'enemy', 10) }) },
      { label: 'Call the police', resolve: (s) => ({ text: `The police came. ${name(who(s, ['neighbor']))} knows it was you.`, tone: 'neutral', apply: become(who(s, ['neighbor'])!.id, 'enemy', 10) }) },
      { label: 'Join the party', resolve: (s) => ({ text: `You went over and joined the party. ${name(who(s, ['neighbor']))} is your new friend.`, tone: 'good', stats: { happiness: 5, health: -2 }, apply: become(who(s, ['neighbor'])!.id, 'friend', 60) }) },
    ],
  },
  {
    id: 'reunion',
    minAge: 28,
    maxAge: 60,
    cooldown: 10,
    weight: 0.8,
    when: (s) => s.education.degrees.includes('high_school') && [28, 38, 48, 58].some((a) => Math.abs(s.character.age - a) <= 1),
    text: (s) => `It's your ${Math.round((s.character.age - 18) / 10) * 10}-year high school reunion.`,
    choices: [
      {
        label: 'Go and show off',
        resolve: (s, rng) => {
          const rich = s.money >= 1_000_000 || s.renown.fame >= 40
          return rich
            ? { text: 'You pulled up in style. Your old classmates could not stop asking about your life.', tone: 'good', stats: { happiness: 10 } }
            : rng.chance(0.5)
              ? { text: 'You reconnected with an old classmate and swapped numbers.', tone: 'good', stats: { happiness: 5 }, addPerson: 'friend' }
              : { text: 'Your old high school rival is doing better than you. Ouch.', tone: 'bad', stats: { happiness: -6 } }
        },
      },
      { label: 'Go and catch up', resolve: () => ({ text: 'You caught up with old friends and laughed about the old days.', tone: 'good', stats: { happiness: 6 }, addPerson: 'friend' }) },
      { label: 'Skip it', resolve: () => ({ text: 'You skipped the reunion.', tone: 'neutral' }) },
    ],
  },
]

/** Lines for the sidebar and People tab: "Funny · met at school". */
export function personLine(r: Relative): string {
  return [r.trait && TRAITS[r.trait].label, r.met && `met at ${r.met}`, r.best && 'best friend'].filter(Boolean).join(' · ')
}

/** Acquaintances who drift down to nothing just fade out of your life. */
export function forgetStrangers(s: GameState) {
  s.family = s.family.filter((r) => !(isAcquaintance(r) && (!r.alive || (r.relation !== 'enemy' && r.closeness <= 5))))
}

export { people }

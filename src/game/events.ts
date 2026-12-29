import { CRIME_EVENTS } from './crimeEvents'
import { LIFE_EVENTS } from './lifeEvents'
import { LIFESTYLE_EVENTS } from './lifestyleEvents'
import { UNDERWORLD_EVENTS } from './underworldEvents'
import { SPORTS_EVENTS } from './sports'
import { RIVAL_EVENTS } from './rivals'
import { TOY_EVENTS } from './toys'
import { HEIR_EVENTS } from './heirs'
import { CORP_EVENTS } from './corp'
import { CORP_LIFE_EVENTS } from './corpLife'
import { DYNASTY_EVENTS } from './dynasty'
import { REGULATION_EVENTS } from './regulation'
import { MEDIA_EVENTS } from './media'
import { SOCIETY_EVENTS } from './society'
import { VAMPIRE_EVENTS } from './vampire'
import { SHOWBIZ_EVENTS } from './showbiz'
import { ATHLETE_EVENTS } from './athlete'
import { CASINO_EVENTS } from './casino'
import { PARENT_EVENTS } from './parents'
import { SOCIAL_EVENTS } from './social'
import { FEED_EVENTS } from './feed'
import { COURT_EVENTS } from './courts'
import { MILITARY_EVENTS } from './military'
import { FAMILY_EVENTS } from './family'
import { RETIREMENT_EVENTS } from './retirement'
import { POLITICS_EVENTS } from './politics'
import { FAME_EVENTS } from './fame'
import { LICENSE_EVENTS } from './licenses'
import { WORK_EVENTS } from './workEvents'
import { EMPLOYER_EVENTS } from './employers'
import { ROMANCE_EVENTS } from './romance'
import { BOND_EVENTS } from './bonds'
import { STREET_EVENTS } from './streetcrime'
import { WORKLIFE_EVENTS } from './worklife'
import { CLASS_EVENTS } from './classes'
import { TRAVEL_EVENTS } from './travel'
import { NETWORK_EVENTS } from './network'
import { DRIVING_EVENTS } from './driving'
import { OPS_EVENTS } from './ops'
import type { GameState, Outcome } from './types'
import { catchCondition } from './health'
import type { Rng } from './rng'

export interface Choice {
  label: string
  /** Shown instead of `label` when the wording depends on this life (say, a real college's name). */
  text?: (s: GameState) => string
  /** Hidden from the player when it doesn't apply. The choice keeps its index. */
  hidden?: (s: GameState) => boolean
  /** Listed before the other choices. */
  top?: boolean
  resolve: (s: GameState, rng: Rng) => Outcome
}

export interface GameEvent {
  id: string
  minAge?: number
  maxAge?: number
  /** Relative chance of being picked among eligible events. Default 1. */
  weight?: number
  /** Can only happen once per life. */
  once?: boolean
  /** Years before it can happen again. */
  cooldown?: number
  /** Never picked at random; only happens when scheduled by an earlier choice. */
  scheduledOnly?: boolean
  /** Scheduled events normally skip `when`; set this to drop them when it no longer holds. */
  checkWhen?: boolean
  when?: (s: GameState) => boolean
  /** Picks the person the event is about. Their id is in `s.flags.focus` while the event runs. */
  focus?: (s: GameState, rng: Rng) => string | undefined
  /** Shown to the player. For events without choices this is ignored in favour of the outcome text. */
  text: (s: GameState) => string
  choices?: Choice[]
  resolve?: (s: GameState, rng: Rng) => Outcome
}

const mom = (s: GameState) => s.family.find((r) => r.relation === 'mother')

const BASE_EVENTS: GameEvent[] = [
  // ---------- Early childhood (0-5) ----------
  {
    id: 'first_word',
    minAge: 1,
    maxAge: 2,
    once: true,
    weight: 4,
    text: () => '',
    resolve: (_s, rng) => {
      const word = rng.pick(['"mama"', '"dada"', '"no"', '"doggy"', '"cookie"'])
      return { text: `You said your first word: ${word}.`, tone: 'good', stats: { happiness: 3 } }
    },
  },
  {
    id: 'fever',
    minAge: 0,
    maxAge: 5,
    cooldown: 3,
    text: () => '',
    resolve: () => ({ text: '', apply: (g) => void catchCondition(g, 'fever') }),
  },
  {
    id: 'tantrum',
    minAge: 2,
    maxAge: 5,
    once: true,
    text: (s) => `You want a toy at the store, but ${mom(s)?.firstName ?? 'your mom'} said no.`,
    choices: [
      {
        label: 'Throw a tantrum',
        resolve: (_s, rng) =>
          rng.chance(0.4)
            ? { text: 'You screamed until you got the toy. It worked... this time.', tone: 'good', stats: { happiness: 5 }, closeness: { mother: -5 } }
            : { text: 'You screamed, got nothing, and were sent to your room.', tone: 'bad', stats: { happiness: -4 }, closeness: { mother: -3 } },
      },
      {
        label: 'Accept it',
        resolve: () => ({ text: 'You let it go. Your mom was proud of you.', tone: 'good', closeness: { mother: 5 } }),
      },
    ],
  },

  // ---------- Childhood (6-12) ----------
  {
    id: 'bully',
    minAge: 6,
    maxAge: 13,
    cooldown: 4,
    text: () => 'A kid at school keeps pushing you around at recess.',
    choices: [
      {
        label: 'Fight back',
        resolve: (_s, rng) =>
          rng.chance(0.5)
            ? { text: 'You fought back and won. Nobody bothers you anymore.', tone: 'good', stats: { happiness: 6, health: -2 }, flags: { tough: true } }
            : { text: 'You fought back and lost badly.', tone: 'bad', stats: { health: -8, happiness: -6 } },
      },
      {
        label: 'Tell a teacher',
        resolve: () => ({ text: 'The teacher stepped in and the bullying stopped.', tone: 'good', stats: { happiness: 3 } }),
      },
      {
        label: 'Ignore it',
        resolve: () => ({ text: 'You ignored it. It kept happening for months.', tone: 'bad', stats: { happiness: -7 } }),
      },
    ],
  },
  {
    id: 'lonely_kid',
    minAge: 6,
    maxAge: 12,
    once: true,
    text: () => 'A new kid sits alone at lunch every day.',
    choices: [
      {
        label: 'Sit with them',
        resolve: () => ({
          text: 'You sat with the new kid and became friends.',
          tone: 'good',
          stats: { happiness: 4 },
          addPerson: 'friend',
          flags: { befriended_lonely_kid: true },
          schedule: [{ eventId: 'lonely_kid_returns', inYears: [12, 25] }],
        }),
      },
      {
        label: 'Join the others laughing',
        resolve: () => ({ text: 'You laughed along with everyone else.', tone: 'neutral', flags: { mocked_lonely_kid: true } }),
      },
      { label: 'Do nothing', resolve: () => ({ text: 'You kept eating your lunch.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'lonely_kid_returns',
    scheduledOnly: true,
    text: () => '',
    resolve: () => ({
      text: 'The kid you befriended at lunch years ago tracked you down. They run a business now and sent you a thank-you gift.',
      tone: 'good',
      stats: { happiness: 10 },
      money: 5000,
    }),
  },
  {
    id: 'test_cheat',
    minAge: 9,
    maxAge: 17,
    once: true,
    text: () => 'You have a big test tomorrow and someone is selling the answers.',
    choices: [
      {
        label: 'Buy the answers',
        resolve: (_s, rng) => ({
          text: 'You aced the test. Nobody suspects a thing... yet.',
          tone: 'neutral',
          grades: 6,
          stats: { happiness: 3 },
          money: -20,
          flags: { cheated: true },
          schedule: rng.chance(0.6) ? [{ eventId: 'cheat_caught', inYears: [1, 4] }] : [],
        }),
      },
      { label: 'Study all night', resolve: () => ({ text: 'You studied hard and earned a B+.', tone: 'good', stats: { smarts: 5, health: -2 }, grades: 4 }) },
      { label: 'Wing it', resolve: () => ({ text: 'You winged it and barely passed.', tone: 'neutral', stats: { happiness: -2 }, grades: -4 }) },
    ],
  },
  {
    id: 'cheat_caught',
    scheduledOnly: true,
    text: () => '',
    resolve: () => ({
      text: 'The answer seller got caught and named everyone who bought from them, including you. You got suspended and your parents found out.',
      tone: 'bad',
      stats: { happiness: -12, smarts: -3 },
      closeness: { mother: -10, father: -10 },
      flags: { suspended: true },
      grades: -15,
    }),
  },
  {
    id: 'found_money',
    minAge: 6,
    weight: 0.6,
    cooldown: 5,
    text: () => 'You found a wallet with $40 inside on the sidewalk.',
    choices: [
      { label: 'Keep it', resolve: () => ({ text: 'You kept the $40.', tone: 'neutral', money: 40 }) },
      {
        label: 'Return it',
        resolve: (_s, rng) =>
          rng.chance(0.5)
            ? { text: 'You returned the wallet. The owner gave you $100 as a reward!', tone: 'good', money: 100, stats: { happiness: 5 } }
            : { text: 'You returned the wallet. The owner thanked you warmly.', tone: 'good', stats: { happiness: 4 } },
      },
    ],
  },
  {
    id: 'science_fair',
    minAge: 8,
    maxAge: 13,
    once: true,
    text: () => 'Your school is holding a science fair.',
    choices: [
      {
        label: 'Build something ambitious',
        resolve: (s, rng) =>
          rng.chance(s.stats.smarts / 120)
            ? { text: 'Your project won first place!', tone: 'good', stats: { smarts: 6, happiness: 8 } }
            : { text: 'Your project exploded on stage. Everyone laughed.', tone: 'bad', stats: { happiness: -6, smarts: 2 } },
      },
      { label: 'Do a simple volcano', resolve: () => ({ text: 'Your baking-soda volcano got a participation ribbon.', tone: 'neutral', stats: { smarts: 1 } }) },
      { label: 'Skip it', resolve: () => ({ text: 'You skipped the science fair.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'broken_arm',
    minAge: 5,
    maxAge: 15,
    once: true,
    weight: 0.6,
    text: () => '',
    resolve: () => ({ text: '', apply: (g) => void catchCondition(g, 'broken_arm', 'You fell off the monkey bars and broke your arm.') }),
  },

  // ---------- Teens (13-17) ----------
  {
    id: 'party',
    minAge: 14,
    maxAge: 19,
    cooldown: 2,
    text: () => 'You were invited to a party where there will be drinking.',
    choices: [
      {
        label: 'Go and drink',
        resolve: (_s, rng) =>
          rng.chance(0.3)
            ? { text: 'You drank too much and woke up in the hospital.', tone: 'bad', stats: { health: -12, happiness: -5 }, closeness: { mother: -8, father: -8 } }
            : { text: 'You had a wild night and a pounding headache.', tone: 'neutral', stats: { happiness: 6, health: -3 } },
      },
      { label: 'Go but stay sober', resolve: () => ({ text: 'You had fun and remembered all of it.', tone: 'good', stats: { happiness: 5 } }) },
      { label: 'Stay home', resolve: () => ({ text: 'You stayed home and watched movies.', tone: 'neutral', stats: { happiness: -1 } }) },
    ],
  },
  {
    id: 'crush',
    minAge: 13,
    maxAge: 17,
    once: true,
    text: () => 'You have a huge crush on someone in your class.',
    choices: [
      {
        label: 'Ask them out',
        resolve: (s, rng) =>
          rng.chance(0.25 + s.stats.looks / 200)
            ? { text: 'They said yes! You went to the movies together.', tone: 'good', stats: { happiness: 12 }, addPerson: 'partner' }
            : { text: 'They said no in front of everyone.', tone: 'bad', stats: { happiness: -10 } },
      },
      { label: 'Keep it secret', resolve: () => ({ text: 'You admired them from afar.', tone: 'neutral', stats: { happiness: -2 } }) },
    ],
  },
  {
    id: 'part_time_job',
    minAge: 15,
    maxAge: 17,
    once: true,
    when: (s) => !s.job,
    text: () => 'The local diner is hiring teenagers for weekend shifts.',
    choices: [
      {
        label: 'Take the job',
        resolve: () => ({
          text: 'You took a weekend job at the diner.',
          tone: 'good',
          stats: { happiness: -2 },
          flags: { work_ethic: true },
          apply: (st) => void (st.job = { careerId: 'fast_food', level: 0, salary: 11_000, performance: 55, yearsAtLevel: 0, yearsInCareer: 0 }),
        }),
      },
      { label: 'Enjoy your weekends', resolve: () => ({ text: 'You kept your weekends free.', tone: 'neutral', stats: { happiness: 3 } }) },
    ],
  },
  {
    id: 'acne',
    minAge: 12,
    maxAge: 17,
    once: true,
    text: () => '',
    resolve: () => ({ text: 'You had a terrible breakout of acne.', tone: 'bad', stats: { looks: -5, happiness: -4 } }),
  },
  {
    id: 'drivers_test',
    minAge: 16,
    maxAge: 18,
    once: true,
    weight: 3,
    text: () => "You're old enough to take your driving test.",
    choices: [
      {
        label: 'Take the test',
        resolve: (s, rng) =>
          rng.chance(0.5 + s.stats.smarts / 200)
            ? { text: 'You passed your driving test!', tone: 'good', stats: { happiness: 8 }, flags: { license: true } }
            : { text: 'You failed your driving test.', tone: 'bad', stats: { happiness: -5 } },
      },
      { label: 'Not yet', resolve: () => ({ text: 'You decided to wait on driving.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'exam_season',
    minAge: 17,
    maxAge: 17,
    once: true,
    weight: 3,
    when: (s) => s.education.stage === 'high',
    text: () => 'Senior year finals are coming up, and colleges will see these grades.',
    choices: [
      { label: 'Study hard', resolve: () => ({ text: 'You studied every night and aced your finals.', tone: 'good', stats: { smarts: 6, health: -2 }, grades: 15, flags: { honors: true } }) },
      { label: 'Do the minimum', resolve: () => ({ text: 'You did just enough to get by.', tone: 'neutral', grades: -3 }) },
      { label: 'Skip finals week', resolve: () => ({ text: 'You skipped finals week to hang out with friends.', tone: 'bad', stats: { happiness: 5 }, grades: -25 }) },
    ],
  },

  // ---------- Adulthood (18+) ----------
  {
    id: 'lottery',
    minAge: 18,
    weight: 0.5,
    cooldown: 6,
    text: () => 'A gas station clerk asks if you want a lottery ticket for $5.',
    choices: [
      {
        label: 'Buy one',
        resolve: (_s, rng) => {
          const roll = rng.next()
          if (roll < 0.002) return { text: 'You won the jackpot: $1,000,000!', tone: 'good', money: 1_000_000, stats: { happiness: 30 } }
          if (roll < 0.08) return { text: 'You won $50 on a scratch-off.', tone: 'good', money: 45, stats: { happiness: 3 } }
          return { text: 'You lost $5 on a lottery ticket.', tone: 'neutral', money: -5 }
        },
      },
      { label: 'No thanks', resolve: () => ({ text: 'You passed on the lottery.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'flu',
    minAge: 18,
    cooldown: 3,
    text: () => '',
    resolve: () => ({ text: 'You caught the flu and spent a week in bed.', tone: 'bad', stats: { health: -2, happiness: -3 } }),
  },
  {
    id: 'mugged',
    minAge: 18,
    weight: 0.4,
    cooldown: 10,
    text: () => 'A stranger in an alley demands your wallet.',
    choices: [
      { label: 'Hand it over', resolve: (s) => ({ text: 'You handed over your wallet.', tone: 'bad', money: -Math.min(200, Math.max(0, s.money)), stats: { happiness: -5 } }) },
      {
        label: 'Fight',
        resolve: (s, rng) =>
          rng.chance(s.flags.tough ? 0.6 : 0.35)
            ? { text: 'You fought off the mugger!', tone: 'good', stats: { happiness: 6, health: -4 } }
            : { text: 'The mugger beat you up and took your wallet anyway.', tone: 'bad', stats: { health: -18, happiness: -8 }, money: -Math.min(200, Math.max(0, s.money)) },
      },
      {
        label: 'Run',
        resolve: (_s, rng) => (rng.chance(0.6) ? { text: 'You got away!', tone: 'good' } : { text: 'You tripped and they caught you.', tone: 'bad', stats: { health: -6 }, money: -100 }),
      },
    ],
  },
  {
    id: 'old_friend_debt',
    minAge: 20,
    weight: 0.5,
    once: true,
    text: () => 'An old friend asks to borrow $1,000 to get back on their feet.',
    when: (s) => s.money >= 1000,
    choices: [
      {
        label: 'Lend it',
        resolve: (_s, rng) => ({
          text: 'You lent your friend $1,000.',
          tone: 'neutral',
          money: -1000,
          schedule: [{ eventId: rng.chance(0.55) ? 'friend_repays' : 'friend_ghosts', inYears: [1, 5] }],
        }),
      },
      { label: 'Refuse', resolve: () => ({ text: "You told your friend you couldn't help.", tone: 'neutral', stats: { happiness: -2 } }) },
    ],
  },
  {
    id: 'friend_repays',
    scheduledOnly: true,
    text: () => '',
    resolve: () => ({ text: 'Your old friend paid back the $1,000 they borrowed, plus $500 extra for trusting them.', tone: 'good', money: 1500, stats: { happiness: 6 } }),
  },
  {
    id: 'friend_ghosts',
    scheduledOnly: true,
    text: () => '',
    resolve: () => ({ text: 'The friend who borrowed $1,000 stopped answering your calls. That money is gone.', tone: 'bad', stats: { happiness: -6 } }),
  },
  {
    id: 'inheritance',
    minAge: 25,
    weight: 0.25,
    once: true,
    text: () => '',
    resolve: (_s, rng) => {
      const amount = rng.int(5, 60) * 1000
      return { text: `A distant relative you barely knew left you $${amount.toLocaleString()}.`, tone: 'good', money: amount, stats: { happiness: 5 } }
    },
  },
  {
    id: 'midlife',
    minAge: 40,
    maxAge: 55,
    once: true,
    text: () => "You're feeling restless. Is this all life has to offer?",
    choices: [
      {
        label: 'Buy a sports car',
        resolve: (s) =>
          s.money >= 40000
            ? { text: 'You bought a shiny red sports car.', tone: 'good', money: -40000, stats: { happiness: 12, looks: 2 } }
            : { text: "You looked at sports cars but couldn't afford one.", tone: 'bad', stats: { happiness: -4 } },
      },
      { label: 'Take up painting', resolve: () => ({ text: 'You took up painting and found real peace.', tone: 'good', stats: { happiness: 8, smarts: 2 } }) },
      { label: 'Ignore it', resolve: () => ({ text: 'You pushed the feeling down.', tone: 'neutral', stats: { happiness: -5 } }) },
    ],
  },
  {
    id: 'health_scare',
    minAge: 45,
    cooldown: 8,
    text: () => "You've had chest pains for weeks.",
    choices: [
      {
        label: 'See a doctor ($500)',
        resolve: () => ({ text: 'The doctor caught a heart problem early and treated it.', tone: 'good', money: -500, stats: { health: 8 } }),
      },
      {
        label: 'Ignore it',
        resolve: (_s, rng) =>
          rng.chance(0.06)
            ? { text: 'You had a massive heart attack.', tone: 'bad', death: 'a heart attack' }
            : { text: 'The pain went away... for now.', tone: 'bad', stats: { health: -12 }, schedule: [{ eventId: 'heart_attack', inYears: [2, 8] }] },
      },
    ],
  },
  {
    id: 'heart_attack',
    scheduledOnly: true,
    text: () => '',
    resolve: (s, rng) =>
      rng.chance(0.35 + s.stats.health / 160)
        ? { text: 'The chest pains you ignored came back as a heart attack. You survived, barely.', tone: 'bad', stats: { health: -25, happiness: -10 }, money: -3000 }
        : { text: 'The chest pains you ignored came back as a fatal heart attack.', tone: 'bad', death: 'a heart attack' },
  },
  {
    id: 'random_kindness',
    minAge: 10,
    weight: 0.5,
    cooldown: 4,
    text: () => '',
    resolve: () => ({ text: 'A stranger paid for your coffee. It made your whole day.', tone: 'good', stats: { happiness: 4 } }),
  },

  // ---------- Old age (65+) ----------
  {
    id: 'fall',
    minAge: 65,
    cooldown: 4,
    text: () => '',
    resolve: () => ({ text: 'You slipped in the bathroom and hurt your hip.', tone: 'bad', stats: { health: -6, happiness: -4 } }),
  },
  {
    id: 'reflection',
    minAge: 70,
    once: true,
    text: () => 'You find an old photo album in the attic.',
    choices: [
      { label: 'Look through it', resolve: () => ({ text: 'You spent the afternoon reliving old memories.', tone: 'good', stats: { happiness: 8 } }) },
      { label: 'Put it away', resolve: () => ({ text: 'Some things are better left in the past.', tone: 'neutral' }) },
    ],
  },
]

export const EVENTS: GameEvent[] = [
  ...BASE_EVENTS,
  ...LIFE_EVENTS,
  ...CRIME_EVENTS,
  ...LIFESTYLE_EVENTS,
  ...UNDERWORLD_EVENTS,
  ...SPORTS_EVENTS,
  ...RIVAL_EVENTS,
  ...TOY_EVENTS,
  ...MEDIA_EVENTS,
  ...SOCIETY_EVENTS,
  ...VAMPIRE_EVENTS,
  ...SHOWBIZ_EVENTS,
  ...ATHLETE_EVENTS,
  ...CASINO_EVENTS,
  ...PARENT_EVENTS,
  ...SOCIAL_EVENTS,
  ...FEED_EVENTS,
  ...COURT_EVENTS,
  ...MILITARY_EVENTS,
  ...FAMILY_EVENTS,
  ...RETIREMENT_EVENTS,
  ...POLITICS_EVENTS,
  ...FAME_EVENTS,
  ...LICENSE_EVENTS,
  ...WORK_EVENTS,
  ...EMPLOYER_EVENTS,
  ...ROMANCE_EVENTS,
  ...OPS_EVENTS,
  ...BOND_EVENTS,
  ...STREET_EVENTS,
  ...WORKLIFE_EVENTS,
  ...CLASS_EVENTS,
  ...TRAVEL_EVENTS,
  ...DRIVING_EVENTS,
  ...NETWORK_EVENTS,
  ...HEIR_EVENTS,
  ...CORP_EVENTS,
  ...CORP_LIFE_EVENTS,
  ...DYNASTY_EVENTS,
  ...REGULATION_EVENTS,
]

export const EVENTS_BY_ID: Record<string, GameEvent> = Object.fromEntries(EVENTS.map((e) => [e.id, e]))

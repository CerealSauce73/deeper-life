import { tryOut } from './athlete'
import type { GameEvent } from './events'
import { mixSeed, type Rng } from './rng'
import { askPrivateSchool, getTutor } from './school'
import { takeLessons } from './showbiz'
import { hireCoachYouth, joinClub, showcase } from './youth'
import type { GameState, Outcome, Relative } from './types'
import { people } from './util'

/** Things kids have to ask their parents to pay for. */
export type Ask =
  | 'music_lessons'
  | 'acting_lessons'
  | 'tutor'
  | 'private_school'
  | 'tennis'
  | 'golf'
  | 'boxing'
  | 'chess'
  | 'f1'
  | 'mma'
  | 'travel_team'
  | 'elite_club'
  | 'private_coach'
  | 'elite_trainer'
  | 'showcase'

export const ASKS: Record<Ask, { label: string; cost: number; /** Extra pushback on top of the cost. */ worry?: number; run: (s: GameState, rng: Rng) => Outcome | null }> = {
  music_lessons: { label: 'singing lessons', cost: 2_000, run: (s, rng) => takeLessons(s, rng, 'music', true) },
  acting_lessons: { label: 'acting classes', cost: 2_000, run: (s, rng) => takeLessons(s, rng, 'acting', true) },
  tutor: { label: 'a tutor', cost: 3_000, run: (s, rng) => getTutor(s, rng, true) },
  private_school: { label: 'private school', cost: 25_000, run: (s, rng) => askPrivateSchool(s, rng, true) },
  tennis: { label: 'tennis lessons at the club', cost: 4_000, run: (s, rng) => tryOut(s, rng, 'tennis', true) },
  golf: { label: 'a junior golf membership', cost: 5_000, run: (s, rng) => tryOut(s, rng, 'golf', true) },
  boxing: { label: 'boxing lessons', cost: 1_500, worry: 0.15, run: (s, rng) => tryOut(s, rng, 'boxing', true) },
  chess: { label: 'the chess club', cost: 500, run: (s, rng) => tryOut(s, rng, 'chess', true) },
  f1: { label: 'go-kart racing', cost: 12_000, worry: 0.1, run: (s, rng) => tryOut(s, rng, 'f1', true) },
  mma: { label: 'wrestling and jiu-jitsu classes', cost: 1_800, worry: 0.1, run: (s, rng) => tryOut(s, rng, 'mma', true) },
  travel_team: { label: 'a travel team', cost: 6_000, run: (s) => joinClub(s, 'travel') },
  elite_club: { label: 'an elite club team', cost: 18_000, run: (s) => joinClub(s, 'elite') },
  private_coach: { label: 'a private coach', cost: 5_000, run: (s) => hireCoachYouth(s, 'local') },
  elite_trainer: { label: 'an elite trainer', cost: 30_000, run: (s) => hireCoachYouth(s, 'elite') },
  showcase: { label: 'a showcase camp', cost: 1_500, run: (s, rng) => showcase(s, rng) },
}

/** Kids with a parent around have to ask first. */
export const mustAsk = (s: GameState) => s.character.age < 18 && people(s, 'mother', 'father', 'guardian').length > 0

/** The parent you'd ask: whoever you're closest to. */
export const askee = (s: GameState): Relative | undefined => [...people(s, 'mother', 'father', 'guardian')].sort((a, b) => b.closeness - a.closeness)[0]

/** How well off the family is, 0-1. Fixed for a whole childhood. */
export const familyMeans = (s: GameState) => ((mixSeed(s.worldSeed, s.character.birthYear, 777) % 1000) / 1000) * 0.8 + (s.legacy.generation > 1 ? 0.2 : 0)
export const meansLabel = (s: GameState) => (familyMeans(s) >= 0.7 ? 'well off' : familyMeans(s) >= 0.35 ? 'getting by' : 'tight on money')

export function askParents(_s: GameState, ask: Ask): Outcome {
  return { text: '', apply: (g) => void (g.flags.ask = ask), next: 'ask_parents' }
}

/** Chance a parent says yes. */
export function yesChance(s: GameState, ask: Ask, bonus = 0): number {
  const a = ASKS[ask]
  const p = askee(s)
  const afford = familyMeans(s) - Math.log10(a.cost / 1_000) * 0.15
  return Math.max(0.03, Math.min(0.95, 0.2 + (p?.closeness ?? 50) / 200 + afford * 0.5 - (a.worry ?? 0) + bonus))
}

function decide(s: GameState, rng: Rng, bonus: number, how: string, after: Partial<Outcome> = {}): Outcome {
  const ask = s.flags.ask as Ask
  const a = ASKS[ask]
  const p = askee(s)
  const who = p ? `Your ${p.relation === 'guardian' ? 'guardian' : p.relation === 'mother' ? 'mom' : 'dad'}` : 'Your parents'
  if (!rng.chance(yesChance(s, ask, bonus))) {
    return {
      text: `${how} ${who} said no to ${a.label}${familyMeans(s) < 0.35 ? '. "We just can\'t afford it right now."' : '.'}`,
      tone: 'bad',
      stats: { happiness: -3 },
      ...after,
      apply: (g) => void delete g.flags.ask,
    }
  }
  const result = a.run({ ...s, flags: { ...s.flags } }, rng)
  return {
    ...(result ?? { text: '' }),
    text: `${how} ${who} said yes to ${a.label}! ${result?.text ?? ''}`.trim(),
    tone: 'good',
    closeness: after.closeness,
    apply: (g) => {
      delete g.flags.ask
      result?.apply?.(g)
    },
  }
}

export const PARENT_EVENTS: GameEvent[] = [
  {
    id: 'ask_parents',
    scheduledOnly: true,
    when: (s) => !!s.flags.ask,
    text: (s) => {
      const a = ASKS[s.flags.ask as Ask]
      const p = askee(s)
      return `You want ${a.label}. It costs about $${a.cost.toLocaleString('en-US')} a year, and your family is ${meansLabel(s)}. How do you ask ${p ? p.firstName : 'your parents'}?`
    },
    choices: [
      { label: 'Ask nicely', resolve: (s, rng) => decide(s, rng, 0, 'You asked nicely.') },
      { label: 'Promise to do extra chores', resolve: (s, rng) => decide(s, rng, 0.15, 'You promised to do the dishes for a year.', { stats: { happiness: -2 } }) },
      {
        label: 'Show them your report card',
        resolve: (s, rng) => decide(s, rng, (s.education.grades - 65) / 100, `You showed them your ${s.education.grades >= 80 ? 'great' : s.education.grades >= 60 ? 'decent' : 'bad'} grades.`),
      },
      { label: 'Throw a fit', resolve: (s, rng) => decide(s, rng, -0.2, 'You threw a fit.', { closeness: { mother: -4, father: -4 } }) },
      { label: 'Never mind', resolve: () => ({ text: '', apply: (g) => void delete g.flags.ask }) },
    ],
  },
]

import type { GameState, Outcome } from './types'
import type { Rng } from './rng'

export interface Activity {
  id: string
  label: string
  description: string
  minAge: number
  maxAge?: number
  cost?: number
  resolve: (s: GameState, rng: Rng) => Outcome
}

/** Things the player can do once per year between Age Ups. */
export const ACTIVITIES: Activity[] = [
  {
    id: 'play',
    label: 'Play outside',
    description: 'Run around and have fun.',
    minAge: 2,
    maxAge: 12,
    resolve: (_s, rng) => ({ text: 'You played outside until the streetlights came on.', tone: 'good', stats: { happiness: rng.int(3, 6), health: 1 } }),
  },
  {
    id: 'study',
    label: 'Study',
    description: 'Hit the books.',
    minAge: 6,
    resolve: (_s, rng) => ({ text: 'You spent extra hours studying.', tone: 'good', stats: { smarts: rng.int(2, 5), happiness: -1 }, grades: rng.int(3, 7) }),
  },
  {
    id: 'read',
    label: 'Read a book',
    description: 'A little smarter, a little happier.',
    minAge: 6,
    resolve: (_s, rng) => ({ text: 'You read a great book.', tone: 'good', stats: { smarts: rng.int(1, 3), happiness: rng.int(1, 2) } }),
  },
  {
    id: 'gym',
    label: 'Work out',
    description: 'Get healthier and look better.',
    minAge: 13,
    resolve: (s, rng) =>
      s.character.age > 70 && rng.chance(0.15)
        ? { text: 'You pulled a muscle at the gym.', tone: 'bad', stats: { health: -4 } }
        : { text: 'You had a solid workout.', tone: 'good', stats: { health: rng.int(3, 6), looks: rng.int(1, 3) } },
  },
  {
    id: 'meditate',
    label: 'Meditate',
    description: 'Calm your mind.',
    minAge: 10,
    resolve: (_s, rng) => ({ text: 'You meditated and felt at peace.', tone: 'good', stats: { happiness: rng.int(3, 6) } }),
  },
]

export const ACTIVITIES_BY_ID: Record<string, Activity> = Object.fromEntries(ACTIVITIES.map((a) => [a.id, a]))

export function availableActivities(s: GameState): Activity[] {
  const age = s.character.age
  return ACTIVITIES.filter((a) => age >= a.minAge && (a.maxAge === undefined || age <= a.maxAge))
}

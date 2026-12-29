import type { GameState } from './types'

/**
 * Small seeded random number generator (mulberry32). Its state lives in the
 * save file, so a loaded game continues exactly as it would have.
 */
export class Rng {
  state: number

  constructor(seed: number) {
    this.state = seed >>> 0
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0
    let t = this.state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1))
  }

  /** Number in [min, max). */
  float(min: number, max: number): number {
    return min + this.next() * (max - min)
  }

  chance(p: number): boolean {
    return this.next() < p
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)]
  }

  weighted<T>(items: readonly { item: T; weight: number }[]): T | undefined {
    const total = items.reduce((sum, i) => sum + Math.max(0, i.weight), 0)
    if (total <= 0) return undefined
    let roll = this.next() * total
    for (const i of items) {
      roll -= Math.max(0, i.weight)
      if (roll < 0) return i.item
    }
    return items[items.length - 1].item
  }
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 32)
}

/** Mixes numbers into a well-spread 32-bit seed. */
export function mixSeed(...parts: number[]): number {
  let h = 0x811c9dc5
  for (const p of parts) {
    h = Math.imul(h ^ (p >>> 0), 0x01000193)
    h ^= h >>> 15
    h = Math.imul(h, 0x2c1b3c6d)
    h ^= h >>> 12
  }
  return h >>> 0
}

/** Salts that keep each kind of world luck on its own stream. */
export const WORLD = { stocks: 1, housing: 2, listings: 3, election: 4, auction: 5, deals: 6, preowned: 7, islands: 8, blackmarket: 9, teams: 10, rivals: 11, media: 12, funds: 13, horses: 14, vendors: 15, regulation: 16, calendar: 17, sponsors: 18, f1: 19, tour: 20, gpu: 21, sportsworld: 22, economy: 23 } as const

/** Randomness for the world (markets, elections, deal flow): the same on every replay of a year, so an Age Down doesn't change it. */
export const worldRng = (s: GameState, salt: number) => new Rng(mixSeed(s.worldSeed, s.character.birthYear + s.character.age, salt))

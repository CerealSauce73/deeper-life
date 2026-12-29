// The year in review: what changed between one birthday and the next.

import { richRank } from './luxury'
import { booksOf, netWorth } from './money'
import type { GameState, LogEntry, StatKey } from './types'

/** Where things stood at the start of a year. */
export interface YearMark {
  age: number
  worth: number
  cash: number
  fame: number
  image: number
  stats: Record<StatKey, number>
  logLength: number
  companies: Record<string, { name: string; value: number }>
  properties: number
  items: number
  family: number
  contacts: number
}

export interface Recap {
  /** The age the year began and ended at. */
  from: number
  to: number
  worth: [number, number]
  cash: [number, number]
  rank: [number | null, number | null]
  fame: [number, number]
  image: [number, number]
  stats: Record<StatKey, [number, number]>
  income: number
  spending: number
  /** Biggest lines in and out of last year's statement. */
  topIn: [string, number][]
  topOut: [string, number][]
  companies: { name: string; from: number; to: number }[]
  properties: [number, number]
  items: [number, number]
  family: [number, number]
  contacts: [number, number]
  good: string[]
  bad: string[]
}

export function markYear(s: GameState): YearMark {
  return {
    age: s.character.age,
    worth: netWorth(s),
    cash: s.money,
    fame: s.renown.fame,
    image: s.renown.image,
    stats: { ...s.stats },
    logLength: s.log.length,
    companies: Object.fromEntries(s.businesses.map((b) => [b.id, { name: b.name, value: Math.round(b.value * b.ownership) }])),
    properties: s.properties.length,
    items: s.lifestyle.items.length,
    family: s.family.filter((r) => r.alive).length,
    contacts: s.network?.contacts.length ?? 0,
  }
}

const pick = (entries: LogEntry[], tone: 'good' | 'bad', n: number) =>
  entries
    .filter((e) => e.tone === tone)
    .map((e) => e.text)
    .slice(0, n)

/** Compares the start of the year with now, after the birthday. */
export function buildRecap(start: YearMark, s: GameState): Recap {
  const end = markYear(s)
  const books = booksOf(s)
  const book = books[books.length - 1]
  const lines: [string, number][] = Object.entries(book?.lines ?? {})
  const entries = s.log.slice(Math.min(start.logLength, s.log.length))
  const ids = new Set([...Object.keys(start.companies), ...Object.keys(end.companies)])
  const companies = [...ids]
    .map((id) => ({ name: end.companies[id]?.name ?? start.companies[id].name, from: start.companies[id]?.value ?? 0, to: end.companies[id]?.value ?? 0 }))
    .sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from))
    .slice(0, 5)
  const stats = Object.fromEntries((Object.keys(end.stats) as StatKey[]).map((k) => [k, [start.stats[k] ?? end.stats[k], end.stats[k]]])) as Record<StatKey, [number, number]>
  return {
    from: start.age,
    to: end.age,
    worth: [start.worth, end.worth],
    cash: [start.cash, end.cash],
    rank: [richRank(start.worth), richRank(end.worth)],
    fame: [start.fame, end.fame],
    image: [start.image, end.image],
    stats,
    income: lines.filter(([, v]) => v > 0).reduce((sum, [, v]) => sum + v, 0),
    spending: -lines.filter(([, v]) => v < 0).reduce((sum, [, v]) => sum + v, 0),
    topIn: lines.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 4),
    topOut: lines.filter(([, v]) => v < 0).sort((a, b) => a[1] - b[1]).slice(0, 4),
    companies,
    properties: [start.properties, end.properties],
    items: [start.items, end.items],
    family: [start.family, end.family],
    contacts: [start.contacts, end.contacts],
    good: pick(entries, 'good', 5),
    bad: pick(entries, 'bad', 4),
  }
}

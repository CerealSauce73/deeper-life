import type { Ask } from './favors'
import type { GameState, Tone } from './types'

/** An email. Statements, letters and offers land here instead of crowding the timeline. */
export interface Mail {
  id: string
  /** Your age when it arrived. */
  age: number
  from: string
  subject: string
  body: string
  tone: Tone
  read: boolean
  /** A contact asking you for a favor; answered from the inbox. */
  ask?: Ask
  /** A company offering you something; answered from the inbox. */
  offer?: import('./world').CoOffer
}

/** Oldest mail is deleted past this. */
export const INBOX_LIMIT = 150

export const inboxOf = (s: GameState): Mail[] => s.inbox ?? []
/** Unread mail from this year and last, plus anything still waiting on an answer. Years-old report cards don't count. */
export const unreadCount = (s: GameState) => inboxOf(s).filter((m) => !m.read && (m.age >= s.character.age - 1 || m.ask || m.offer)).length

/** Sends an email to the player. Children don't have an inbox yet. */
export function mail(s: GameState, from: string, subject: string, body: string, tone: Tone = 'neutral') {
  if (s.character.age < 10) return
  const box = (s.inbox ??= [])
  box.push({ id: `mail${s.nextId++}`, age: s.character.age, from, subject, body, tone, read: false })
  if (box.length > INBOX_LIMIT) box.splice(0, box.length - INBOX_LIMIT)
}

/** Marking mail read is bookkeeping, not a move, so it skips the action system. */
export function markRead(s: GameState, ids: string[] | 'all'): GameState {
  const box = inboxOf(s)
  if (!box.some((m) => !m.read && (ids === 'all' || ids.includes(m.id)))) return s
  return { ...s, inbox: box.map((m) => (!m.read && (ids === 'all' || ids.includes(m.id)) ? { ...m, read: true } : m)) }
}

export function deleteMail(s: GameState, id: string): GameState {
  return { ...s, inbox: inboxOf(s).filter((m) => m.id !== id) }
}

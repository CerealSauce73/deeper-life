import { mortality } from './mortality'
import { meetSomeone } from './social'
import { beginDivorce } from './family'
import { netWorth } from './money'
import { remember } from './bonds'
import { helpFindWork, hireThem, hiringBusinesses, needsWork } from './jobhelp'
import type { Rng } from './rng'
import type { GameState, Gender, Outcome, Relative, RelationType } from './types'
import { addLog, clamp, createPerson, datingDefault, fmtMoney, spouseOrPartner } from './util'

export type Interaction = 'time' | 'gift' | 'ask_money' | 'propose' | 'break_up' | 'divorce' | 'baby' | 'end_friendship' | 'befriend' | 'insult' | 'make_peace' | 'ask_out' | 'text_ex' | 'get_back' | 'hook_up' | 'block' | 'unblock' | 'find_work' | 'hire'

export const INTERACTION_LABELS: Record<Interaction, string> = {
  time: 'Spend time',
  gift: 'Give a gift ($300)',
  ask_money: 'Ask for money',
  propose: 'Propose',
  break_up: 'Break up',
  divorce: 'Divorce',
  baby: 'Try for a baby',
  end_friendship: 'End friendship',
  befriend: 'Try to be friends',
  insult: 'Insult',
  make_peace: 'Make peace',
  ask_out: 'Ask out',
  text_ex: 'Text them',
  get_back: 'Ask to get back together',
  hook_up: 'Hook up',
  block: 'Block',
  unblock: 'Unblock',
  find_work: 'Help them find a job',
  hire: 'Hire them at your company',
}

export const RELATION_LABELS: Record<RelationType, string> = {
  mother: 'Mother',
  father: 'Father',
  sibling: 'Sibling',
  friend: 'Friend',
  partner: 'Partner',
  spouse: 'Spouse',
  ex: 'Ex',
  child: 'Child',
  grandparent: 'Grandparent',
  aunt_uncle: 'Aunt/Uncle',
  guardian: 'Guardian',
  classmate: 'Classmate',
  coworker: 'Coworker',
  neighbor: 'Neighbor',
  enemy: 'Enemy',
  grandchild: 'Grandchild',
}

const GIFT_COST = 300

/** Who the player dates. Set on the New Life screen; defaults to the opposite gender. */
export function datingPool(s: GameState): Gender[] {
  const pref = s.flags.dates
  if (pref === 'male' || pref === 'female') return [pref]
  if (pref === 'any') return ['male', 'female']
  return [datingDefault(s.character.gender)]
}

/** Interactions that make sense for this person right now. */
export function interactionsFor(s: GameState, p: Relative): Interaction[] {
  if (!p.alive) return []
  if (p.relation === 'ex') return exInteractions(s, p)
  const adult = s.character.age >= 18
  if (p.relation === 'enemy') return ['make_peace', 'insult']
  if (p.relation === 'classmate' || p.relation === 'coworker' || p.relation === 'neighbor') {
    const list: Interaction[] = ['time', 'befriend', 'insult']
    if (!spouseOrPartner(s) && s.character.age >= 13 && Math.abs(p.age - s.character.age) <= 6 && datingPool(s).includes(p.gender)) list.push('ask_out')
    return list
  }
  const list: Interaction[] = ['time']
  if (s.character.age >= 12) list.push('gift')
  if ((p.relation === 'mother' || p.relation === 'father') && s.character.age >= 6) list.push('ask_money')
  if (p.relation === 'partner') {
    if (adult && p.age >= 18) list.push('propose')
    list.push('break_up')
  }
  if (p.relation === 'spouse') list.push('divorce')
  if ((p.relation === 'spouse' || p.relation === 'partner') && adult && p.age >= 18) list.push('baby')
  if (p.relation === 'friend') list.push('end_friendship')
  if (needsWork(p) && adult) {
    list.push('find_work')
    if (hiringBusinesses(s).length) list.push('hire')
  }
  return list
}

function exInteractions(s: GameState, p: Relative): Interaction[] {
  if (s.character.age < 13) return []
  if (p.blocked) return ['unblock']
  const list: Interaction[] = ['text_ex']
  if (!spouseOrPartner(s) && datingPool(s).includes(p.gender)) list.push('get_back')
  if (s.character.age >= 18 && p.age >= 18) list.push('hook_up')
  list.push('block')
  return list
}

/** Someone you dated becomes an ex. */
export function makeEx(st: GameState, id: string, closenessDrop = 0) {
  const q = st.family.find((r) => r.id === id)
  if (!q) return
  q.exWas = q.relation === 'spouse' ? 'spouse' : 'partner'
  q.relation = 'ex'
  q.since = st.character.age
  q.closeness = clamp(q.closeness - closenessDrop)
}

/** You meet someone new and decide what to do in a popup. */
export function findDate(s: GameState, rng: Rng): Outcome | null {
  return meetSomeone(s, rng, 'date')
}

export function makeFriend(s: GameState, rng: Rng): Outcome | null {
  return meetSomeone(s, rng, 'friend')
}

export function interact(s: GameState, rng: Rng, personId: string, kind: Interaction): Outcome | null {
  const p = s.family.find((r) => r.id === personId)
  if (!p || !interactionsFor(s, p).includes(kind)) return null
  const name = p.firstName
  const close = (d: number) => ({ [p.id]: d })

  switch (kind) {
    case 'find_work':
      return helpFindWork(s, rng, p)
    case 'hire':
      return hireThem(s, p)
    case 'time': {
      const what =
        p.relation === 'child' && p.age < 10
          ? 'played games with'
          : rng.pick(['spent the afternoon with', 'went for a long walk with', 'had dinner with', 'watched a movie with'])
      return { text: `You ${what} ${name}.`, tone: 'good', closenessById: close(rng.int(4, 10)), stats: { happiness: 2 } }
    }
    case 'gift':
      if (s.money < GIFT_COST) return null
      return { text: `You gave ${name} a thoughtful gift.`, tone: 'good', money: -GIFT_COST, closenessById: close(rng.int(8, 14)) }
    case 'ask_money': {
      if (!rng.chance((p.closeness - 30) / 80)) {
        return { text: `You asked ${name} for money. They said no.`, tone: 'bad', closenessById: close(-4) }
      }
      const amount = s.character.age < 18 ? rng.int(1, 5) * 10 : rng.int(5, 40) * 100
      return { text: `${name} gave you ${fmtMoney(amount)}.`, tone: 'good', money: amount, closenessById: close(-2) }
    }
    case 'propose': {
      const yearsTogether = s.character.age - (p.since ?? s.character.age)
      const odds = (p.closeness - 35) / 50 + Math.min(yearsTogether, 3) * 0.08
      if (!rng.chance(Math.min(0.95, Math.max(0.02, odds)))) {
        return { text: `You proposed to ${name}. They said they're not ready.`, tone: 'bad', stats: { happiness: -10 }, closenessById: close(-10) }
      }
      return {
        text: `You proposed to ${name} and they said yes!`,
        tone: 'good',
        stats: { happiness: 15 },
        closenessById: close(10),
        next: netWorth(s) >= 100_000 ? 'prenup_talk' : 'wedding',
        apply: (st) => {
          const q = st.family.find((r) => r.id === p.id)!
          q.relation = 'spouse'
          q.since = st.character.age
          remember(st, p.id, 'The day you proposed', 3)
        },
      }
    }
    case 'break_up':
      return {
        text: `You broke up with ${name}.`,
        tone: 'neutral',
        stats: { happiness: -6 },
        apply: (st) => {
          makeEx(st, p.id, 10)
          remember(st, p.id, 'You broke up with me', -3)
        },
      }
    case 'divorce':
      return divorce(s, p, `You divorced ${name}.`)
    case 'baby':
      return tryForBaby(s, rng, p)
    case 'befriend': {
      const warm = p.trait === 'kind' || p.trait === 'loyal' || p.trait === 'funny' ? 0.15 : p.trait === 'mean' ? -0.25 : 0
      if (!rng.chance(Math.max(0.05, Math.min(0.9, (p.closeness - 20) / 60 + warm)))) {
        return { text: `You tried to get closer to ${name}, but they kept their distance.`, tone: 'neutral', closenessById: close(3) }
      }
      return {
        text: `You and ${name} became friends.`,
        tone: 'good',
        stats: { happiness: 4 },
        apply: (st) => {
          const q = st.family.find((r) => r.id === p.id)!
          q.relation = 'friend'
          q.closeness = Math.max(q.closeness, 55)
          q.since = st.character.age
        },
      }
    }
    case 'insult':
      return {
        text: p.relation === 'enemy' ? `You insulted ${name} again. They're plotting something.` : `You insulted ${name}. They won't forget it.`,
        tone: 'bad',
        stats: { happiness: 1 },
        apply: (st) => {
          const q = st.family.find((r) => r.id === p.id)!
          q.relation = 'enemy'
          q.closeness = Math.min(q.closeness, 10)
          remember(st, p.id, 'You insulted me', -2)
        },
      }
    case 'make_peace': {
      if (!rng.chance(Math.max(0.1, 0.35 + (p.trait === 'kind' ? 0.2 : p.trait === 'mean' ? -0.2 : 0)))) {
        return { text: `You offered ${name} a truce. They told you where to go.`, tone: 'bad', stats: { happiness: -3 } }
      }
      return {
        text: `You and ${name} buried the hatchet.`,
        tone: 'good',
        apply: (st) => {
          const q = st.family.find((r) => r.id === p.id)!
          q.relation = st.education.stage ? 'classmate' : st.job ? 'coworker' : 'neighbor'
          q.closeness = 45
        },
      }
    }
    case 'ask_out': {
      if (!rng.chance(Math.max(0.05, Math.min(0.85, (p.closeness - 30) / 70 + s.stats.looks / 250)))) {
        return { text: `You asked ${name} out. They said no.`, tone: 'bad', stats: { happiness: -5 }, closenessById: close(-3) }
      }
      return {
        text: `You asked ${name} out and they said yes!`,
        tone: 'good',
        stats: { happiness: 8 },
        apply: (st) => {
          const q = st.family.find((r) => r.id === p.id)!
          q.relation = 'partner'
          q.closeness = Math.max(q.closeness, 60)
          q.since = st.character.age
        },
      }
    }
    case 'text_ex':
      return textEx(rng, p)
    case 'get_back': {
      const was = p.exWas === 'spouse' ? 'your ex-husband or ex-wife' : 'your ex'
      if (!rng.chance(Math.max(0.05, Math.min(0.8, (p.closeness - 25) / 60 + s.stats.looks / 400)))) {
        return { text: `You asked ${name} to give it another shot. They said there's a reason it ended.`, tone: 'bad', stats: { happiness: -6 }, closenessById: close(-5) }
      }
      return {
        text: `You and ${name} are back together. Everyone who warned you about getting back with ${was} is rolling their eyes.`,
        tone: 'good',
        stats: { happiness: 8 },
        apply: (st) => {
          const q = st.family.find((r) => r.id === p.id)!
          q.relation = 'partner'
          q.closeness = Math.max(q.closeness, 55)
          q.since = st.character.age
          delete q.exWas
        },
      }
    }
    case 'hook_up': {
      if (!rng.chance(Math.max(0.1, Math.min(0.85, (p.closeness - 15) / 50 + s.stats.looks / 300)))) {
        return { text: `You asked ${name} to come over. "We broke up for a reason."`, tone: 'bad', stats: { happiness: -4 }, closenessById: close(-4) }
      }
      const taken = spouseOrPartner(s)
      return {
        text: taken ? `You hooked up with ${name} behind ${taken.firstName}'s back.` : `You hooked up with ${name}. Old habits.`,
        tone: 'neutral',
        stats: { happiness: 5 },
        closenessById: close(6),
        flags: taken ? { cheated_on_partner: true } : undefined,
        schedule: taken && rng.chance(0.6) ? [{ eventId: 'affair_discovered', inYears: [1, 3] }] : undefined,
      }
    }
    case 'block':
      return { text: `You blocked ${name} everywhere.`, tone: 'neutral', apply: (st) => void (st.family.find((r) => r.id === p.id)!.blocked = true) }
    case 'unblock':
      return { text: `You unblocked ${name}.`, tone: 'neutral', apply: (st) => void delete st.family.find((r) => r.id === p.id)!.blocked }
    case 'end_friendship':
      return {
        text: `You ended your friendship with ${name}.`,
        tone: 'neutral',
        apply: (st) => void (st.family = st.family.filter((r) => r.id !== p.id)),
      }
  }
}

function textEx(rng: Rng, p: Relative): Outcome {
  const name = p.firstName
  const roll = rng.next()
  const warm = (p.closeness - 20) / 80
  if (roll < 0.25 - warm / 2) return { text: `You texted ${name}. Left on read.`, tone: 'bad', stats: { happiness: -3 } }
  if (roll < 0.4) return { text: `You texted ${name} "hey". They replied "who is this?"`, tone: 'bad', stats: { happiness: -5 }, closenessById: { [p.id]: -3 } }
  if (roll < 0.75) return { text: `You and ${name} texted for hours about old times.`, tone: 'good', stats: { happiness: 3 }, closenessById: { [p.id]: rng.int(5, 10) } }
  return { text: `${name} texted back "I was literally just thinking about you."`, tone: 'good', stats: { happiness: 5 }, closenessById: { [p.id]: rng.int(10, 16) } }
}

function divorce(s: GameState, p: Relative, text: string, later = false): Outcome {
  return {
    next: later ? undefined : 'divorce_terms',
    text,
    tone: 'bad',
    stats: { happiness: -15 },
    flags: { divorced: ((s.flags.divorced as number) || 0) + 1 },
    apply: (st) => {
      makeEx(st, p.id, 30)
      remember(st, p.id, later ? 'Our divorce' : 'You divorced me', -4)
      beginDivorce(st, st.family.find((r) => r.id === p.id)!, later)
    },
  }
}

function tryForBaby(s: GameState, rng: Rng, p: Relative): Outcome {
  const couple = [
    { gender: s.character.gender, age: s.character.age },
    { gender: p.gender, age: p.age },
  ]
  const mother = couple.find((x) => x.gender === 'female' && x.age <= 45)
  const adopt = !couple.some((x) => x.gender === 'female')
  if (!adopt && !mother) return { text: `You and ${p.firstName} tried for a baby, but it's too late to conceive.`, tone: 'bad', stats: { happiness: -5 } }
  const odds = adopt ? 0.6 : Math.max(0.1, 0.65 - Math.max(0, mother!.age - 30) * 0.03)
  if (!rng.chance(odds)) {
    return {
      text: adopt ? `You and ${p.firstName} applied to adopt, but are still waiting for a match.` : `You and ${p.firstName} tried for a baby. No luck this year.`,
      tone: 'neutral',
      closenessById: { [p.id]: 3 },
    }
  }
  return {
    text: '',
    money: adopt ? -10_000 : 0,
    apply: (st) => {
      const kid = createPerson(st, rng, 'child', { age: 0, lastName: st.character.lastName, closeness: 85 })
      const pronoun = kid.gender === 'male' ? 'son' : 'daughter'
      addLog(st, adopt ? `You and ${p.firstName} adopted a baby ${pronoun}, ${kid.firstName}!` : `You and ${p.firstName} welcomed a baby ${pronoun}, ${kid.firstName}!`, 'good')
      st.stats.happiness = clamp(st.stats.happiness + 15)
      const q = st.family.find((r) => r.id === p.id)
      if (q) q.closeness = clamp(q.closeness + 8)
    },
  }
}

const GRIEF: Partial<Record<RelationType, number>> = { mother: 15, father: 15, grandparent: 6, guardian: 12, grandchild: 20, aunt_uncle: 4, spouse: 25, child: 30, sibling: 10, partner: 15, friend: 5 }

/** Yearly: everyone ages, may die, and relationships drift unless you invest in them. */
export function relationshipTick(s: GameState, rng: Rng) {
  const player = s.character.age
  for (const r of s.family) {
    if (!r.alive) continue
    r.age += 1
    const known = r.relation === 'classmate' || r.relation === 'coworker' || r.relation === 'neighbor' || r.relation === 'enemy'
    if (rng.chance(mortality(r.age, 60))) {
      r.alive = false
      if (known) continue
      const label = r.relation === 'ex' ? 'ex' : RELATION_LABELS[r.relation].toLowerCase()
      addLog(s, `Your ${label}, ${r.firstName}, passed away at age ${r.age}.`, 'bad')
      s.stats.happiness = clamp(s.stats.happiness - (GRIEF[r.relation] ?? 0))
      if ((r.relation === 'mother' || r.relation === 'father') && r.closeness >= 50 && rng.chance(0.5)) {
        const amount = rng.int(5, 80) * 1000
        s.money += amount
        addLog(s, `${r.firstName} left you ${fmtMoney(amount)} in their will.`, 'good')
      }
      continue
    }

    const drift: Partial<Record<RelationType, [number, number]>> = {
      friend: [1, 5],
      classmate: [0, 3],
      coworker: [0, 3],
      neighbor: [0, 2],
      ex: [0, 2],
      partner: [1, 5],
      spouse: [1, 4],
      sibling: [0, 2],
      child: r.age >= 13 ? [0, 3] : [0, 1],
      mother: player >= 18 ? [0, 2] : [0, 1],
      father: player >= 18 ? [0, 2] : [0, 1],
    }
    const d = drift[r.relation]
    if (d) r.closeness = clamp(r.closeness - rng.int(d[0], d[1]))
    if (r.income) r.income = Math.round(r.income * 1.02)
    if ((r.relation === 'partner' || r.relation === 'spouse') && r.age === 22 && !r.income) r.income = rng.int(25, 90) * 1000

    if (r.relation === 'child' && r.age === 18) addLog(s, `Your ${r.gender === 'male' ? 'son' : 'daughter'} ${r.firstName} turned 18 and moved out.`, 'neutral')
    if (r.relation === 'spouse' && r.closeness >= 60) s.stats.happiness = clamp(s.stats.happiness + 2)
  }

  // Relationships that fell apart.
  for (const r of s.family) {
    if (!r.alive) continue
    if (r.relation === 'friend' && r.closeness <= 10) {
      addLog(s, `You and your friend ${r.firstName} drifted apart.`, 'neutral')
      r.alive = false // removed below
    } else if (r.relation === 'partner' && r.closeness <= 15) {
      addLog(s, `${r.firstName} broke up with you.`, 'bad')
      makeEx(s, r.id)
      s.stats.happiness = clamp(s.stats.happiness - 10)
    } else if (r.relation === 'spouse' && r.closeness <= 10) {
      const o = divorce(s, r, `${r.firstName} filed for divorce.`, true)
      addLog(s, o.text, 'bad')
      s.stats.happiness = clamp(s.stats.happiness - 15)
      s.flags.divorced = o.flags!.divorced
      o.apply!(s)
    }
  }
  // Friends you drifted from leave the list; everyone else stays, even after death.
  s.family = s.family.filter((r) => !(r.relation === 'friend' && !r.alive))
}

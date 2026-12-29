// Favors your contacts ask of you, by email. Helping banks a favor they owe you; saying no or ignoring it costs closeness.

import { isAircraft } from './fleet'
import { inboxOf, mail, type Mail } from './inbox'
import { netWorth } from './money'
import { contactLine, contactOf, networkOf, type Contact } from './network'
import type { Rng } from './rng'
import type { GameState, Outcome } from './types'
import { clamp, fmtMoney } from './util'

export type AskKind = 'loan' | 'job_kid' | 'intro' | 'gala' | 'campaign' | 'jet' | 'villa' | 'reference' | 'speak' | 'press'

/** A favor request riding on an email. */
export interface Ask {
  kind: AskKind
  contact: string
  amount?: number
  /** Another contact, for introductions. */
  other?: string
  /** Your company, for a job. */
  businessId?: string
  answer?: 'yes' | 'no' | 'ignored'
}

const first = (c: Contact) => c.name.split(' ')[0]
const kidWord = (c: Contact) => (c.name.length % 2 ? 'daughter' : 'son')
const round = (n: number, to = 5_000) => Math.max(to, Math.round(n / to) * to)

const controlled = (s: GameState) => s.businesses.filter((b) => b.ownership >= 0.5).sort((a, b) => b.value - a.value)[0]
const jet = (s: GameState) => s.lifestyle.items.find(isAircraft)
const vacationHome = (s: GameState) => s.properties.find((p) => p.vacation)
const introTarget = (s: GameState, c: Contact) =>
  networkOf(s)
    .contacts.filter((x) => x.id !== c.id && x.closeness >= 45 && !x.bust && x.worth > c.worth)
    .sort((a, b) => b.worth - a.worth)[0]

interface AskDef {
  /** Relative odds this is what they ask for. */
  weight: (s: GameState, c: Contact) => number
  build: (s: GameState, c: Contact) => Omit<Ask, 'kind' | 'contact'>
  subject: (c: Contact, a: Ask, s: GameState) => string
  body: (c: Contact, a: Ask, s: GameState) => string
  /** What saying yes costs you, shown on the button. */
  cost: (a: Ask) => string
  /** Closeness gained, favors banked. */
  gain: number
  owes: number
  /** Closeness lost on a no. */
  sting: number
}

export const ASKS: Record<AskKind, AskDef> = {
  loan: {
    weight: (s, c) => (c.bust ? 6 : 1.5) * (s.money > 100_000 ? 1 : 0),
    build: (s, c) => ({ amount: round(Math.min(5e6, s.money * 0.03, Math.max(10_000, c.bust ? 250_000 : c.worth * 0.002))) }),
    subject: () => 'A bit awkward to ask',
    body: (c, a) =>
      `${c.bust ? "Things have been rough since everything fell apart." : "I'm in a tight spot with a deal that's closing late."} Could you lend me ${fmtMoney(a.amount!)}? I'd pay you back in two or three years, with a little on top. I wouldn't ask if I had anyone else.\n${c.name}`,
    cost: (a) => `Lend ${fmtMoney(a.amount!)}`,
    gain: 12,
    owes: 1,
    sting: 8,
  },
  job_kid: {
    weight: (s) => (controlled(s) ? 2.5 : 0),
    build: (s) => ({ businessId: controlled(s)!.id }),
    subject: (c) => `My ${kidWord(c)}`,
    body: (c, a, s) =>
      `My ${kidWord(c)} just finished school and is smart, hardworking, and a little lost. Would there be a spot at ${s.businesses.find((b) => b.id === a.businessId)?.name ?? 'your company'}? Even an internship. I'd owe you one.\n${c.name}`,
    cost: () => 'Find them a job (about $90,000 a year on payroll)',
    gain: 14,
    owes: 1,
    sting: 8,
  },
  intro: {
    weight: (s, c) => (introTarget(s, c) ? 2 : 0),
    build: (s, c) => ({ other: introTarget(s, c)!.id }),
    subject: () => 'Quick intro?',
    body: (c, a, s) => {
      const o = contactOf(s, a.other)
      return `I know you're close with ${o ? contactLine(o) : 'someone I need to meet'}. Would you introduce us? Ten minutes on the phone would change my year.\n${c.name}`
    },
    cost: () => 'Make the intro (spends a little goodwill with them)',
    gain: 10,
    owes: 1,
    sting: 5,
  },
  gala: {
    weight: (s, c) => (c.circle === 'old_money' || c.circle === 'arts' || c.circle === 'celebrity' ? 3 : 1) * (s.money > 50_000 ? 1 : 0),
    build: (s) => ({ amount: round(Math.min(1e6, Math.max(10_000, netWorth(s) * 0.0004))) }),
    subject: () => 'Will you take a table?',
    body: (c, a) => `I'm chairing the gala this year for a cause close to my heart. A table is ${fmtMoney(a.amount!)}, and it would mean so much to see your name on the program.\n${c.name}`,
    cost: (a) => `Buy a table (${fmtMoney(a.amount!)})`,
    gain: 8,
    owes: 1,
    sting: 4,
  },
  campaign: {
    weight: (s, c) => (c.circle === 'politics' && s.money > 100_000 ? 5 : 0),
    build: (s) => ({ amount: round(Math.min(5e6, Math.max(25_000, netWorth(s) * 0.0005))) }),
    subject: () => 'Can I count on you?',
    body: (c, a) => `The race is tight. A ${fmtMoney(a.amount!)} gift to the super PAC backing me would make a real difference, and I never forget who stood with me.\n${c.name}`,
    cost: (a) => `Give ${fmtMoney(a.amount!)}`,
    gain: 12,
    owes: 2,
    sting: 6,
  },
  jet: {
    weight: (s) => (jet(s) ? 2.5 : 0),
    build: () => ({ amount: 45_000 }),
    subject: () => 'Borrow the plane?',
    body: (c, _a, s) => `My ${kidWord(c)} is getting married abroad and the airlines are a nightmare for 12 people. Any chance we could use your ${jet(s)?.name ?? 'jet'} for the weekend? We'll cover the champagne.\n${c.name}`,
    cost: (a) => `Lend the jet (about ${fmtMoney(a.amount!)} in fuel and crew)`,
    gain: 12,
    owes: 1,
    sting: 6,
  },
  villa: {
    weight: (s) => (vacationHome(s) ? 2.5 : 0),
    build: () => ({ amount: 8_000 }),
    subject: () => 'Your place, for a week?',
    body: (c) => `We need a getaway badly. Would you let us use your vacation home for a week this summer? We'll leave it spotless, promise.\n${c.name}`,
    cost: () => 'Lend the house (cleaning, and a small chance of damage)',
    gain: 10,
    owes: 1,
    sting: 5,
  },
  reference: {
    weight: () => 2,
    build: () => ({}),
    subject: () => 'Would you vouch for me?',
    body: (c) => `I'm up for a board seat and a club membership, and a word from you would carry it. Would you write a letter?\n${c.name}`,
    cost: () => 'Vouch for them (your name is on the line)',
    gain: 8,
    owes: 1,
    sting: 5,
  },
  speak: {
    weight: (s) => (s.renown.fame >= 20 ? 2 : 0.5),
    build: () => ({}),
    subject: () => 'Speak at our event?',
    body: (c) => `We'd love you as keynote at our ${c.circle === 'arts' ? 'arts benefit' : c.circle === 'finance' ? 'investor summit' : 'leadership conference'}. Thirty minutes, any topic you like.\n${c.name}`,
    cost: () => 'Give the talk (a long day)',
    gain: 6,
    owes: 1,
    sting: 3,
  },
  press: {
    weight: (_s, c) => (c.bust ? 3 : 0.3),
    build: () => ({}),
    subject: () => 'I need a friend right now',
    body: (c) => `Reporters are tearing me apart. If you said something kind on the record, people would listen. I know it's a lot to ask.\n${c.name}`,
    cost: () => 'Defend them publicly (your image takes a hit)',
    gain: 16,
    owes: 2,
    sting: 10,
  },
}

/** Most asks a year, so the inbox doesn't drown. */
const MAX_ASKS = 3

export const openAsks = (s: GameState) => inboxOf(s).filter((m) => m.ask && !m.ask.answer)

/** Last year's unanswered asks lapse; then a few contacts write in. */
export function favorsTick(s: GameState, rng: Rng) {
  for (const m of inboxOf(s)) {
    if (!m.ask || m.ask.answer || m.age >= s.character.age) continue
    m.ask.answer = 'ignored'
    const c = contactOf(s, m.ask.contact)
    if (c) c.closeness = clamp(c.closeness - Math.ceil(ASKS[m.ask.kind].sting / 2))
  }
  if (s.character.age < 21 || !s.network) return
  let sent = 0
  for (const c of s.network.contacts.map((c) => ({ c, r: rng.next() })).sort((a, b) => a.r - b.r).map((x) => x.c)) {
    if (sent >= MAX_ASKS) break
    if (c.exec || c.closeness < 30 || !rng.chance(0.06 + c.closeness / 900)) continue
    const kinds = (Object.keys(ASKS) as AskKind[]).map((k) => ({ item: k, weight: ASKS[k].weight(s, c) })).filter((x) => x.weight > 0)
    const kind = rng.weighted(kinds)
    if (!kind) continue
    const ask: Ask = { kind, contact: c.id, ...ASKS[kind].build(s, c) }
    const def = ASKS[kind]
    mail(s, c.name, def.subject(c, ask, s), def.body(c, ask, s))
    const box = inboxOf(s)
    box[box.length - 1].ask = ask
    sent++
  }
}

export function askProblem(s: GameState, m: Mail | undefined): string | null {
  const a = m?.ask
  if (!a) return 'No such request.'
  if (a.answer) return 'Already answered.'
  if (!contactOf(s, a.contact)) return "They're not in your network anymore."
  if (a.amount && s.money < a.amount) return `Needs ${fmtMoney(a.amount)}.`
  if (a.kind === 'job_kid' && !s.businesses.some((b) => b.id === a.businessId)) return "You don't own that company anymore."
  if (a.kind === 'jet' && !jet(s)) return 'You sold the jet.'
  if (a.kind === 'villa' && !vacationHome(s)) return 'You sold the house.'
  return null
}

export function replyFavor(s: GameState, rng: Rng, mailId: string, yes: boolean): Outcome | null {
  const m = inboxOf(s).find((x) => x.id === mailId)
  const a = m?.ask
  if (!m || !a || a.answer) return null
  const c = contactOf(s, a.contact)
  if (!c) return null
  const def = ASKS[a.kind]
  const name = first(c)
  const mark = (g: GameState, answer: 'yes' | 'no') => {
    const x = inboxOf(g).find((y) => y.id === mailId)
    if (x?.ask) x.ask.answer = answer
    if (x) x.read = true
  }
  if (!yes)
    return {
      text: `You told ${name} no. ${def.sting >= 8 ? "They won't forget it." : "They said they understood, mostly."}`,
      tone: 'neutral',
      apply: (g) => {
        mark(g, 'no')
        const x = contactOf(g, a.contact)
        if (x) x.closeness = clamp(x.closeness - def.sting)
      },
    }
  if (askProblem(s, m)) return null
  const thank = (g: GameState) => {
    mark(g, 'yes')
    const x = contactOf(g, a.contact)
    if (!x) return
    x.closeness = clamp(x.closeness + def.gain)
    x.owes += def.owes
    x.seen = g.character.age
  }
  const owed = `${name} owes you ${def.owes > 1 ? 'big' : 'one'}.`
  switch (a.kind) {
    case 'loan':
      return {
        text: `You lent ${name} ${fmtMoney(a.amount!)}. ${owed}`,
        tone: 'good',
        money: -a.amount!,
        apply: (g) => {
          thank(g)
          networkOf(g).bets.push({ kind: 'loan', contact: c.id, name: c.name, amount: a.amount!, due: g.character.age + rng.int(2, 3) })
        },
      }
    case 'job_kid': {
      const b = s.businesses.find((x) => x.id === a.businessId)!
      return {
        text: `${name}'s ${kidWord(c)} started at ${b.name}. ${owed}`,
        tone: 'good',
        apply: (g) => {
          thank(g)
          const gb = g.businesses.find((x) => x.id === b.id)
          if (gb) gb.cash -= 90_000
        },
      }
    }
    case 'intro': {
      const o = contactOf(s, a.other)
      return {
        text: `You introduced ${name} to ${o?.name ?? 'your friend'}. ${owed}`,
        tone: 'good',
        apply: (g) => {
          thank(g)
          const x = contactOf(g, a.other)
          if (x) x.closeness = clamp(x.closeness - 3)
        },
      }
    }
    case 'gala':
    case 'campaign':
      return {
        text:
          a.kind === 'gala'
            ? `You took a table at ${name}'s gala for ${fmtMoney(a.amount!)}. Your name was on the program. ${owed}`
            : `You gave ${fmtMoney(a.amount!)} to back ${name}. ${owed}`,
        tone: 'good',
        money: -a.amount!,
        stats: { happiness: 1 },
        apply: (g) => {
          thank(g)
          if (a.kind === 'gala') {
            g.renown.image = clamp(g.renown.image + 1)
            g.givenTotal = (g.givenTotal ?? 0) + a.amount!
          }
        },
      }
    case 'jet':
      return { text: `You lent ${name} your jet for the wedding. ${owed}`, tone: 'good', money: -a.amount!, apply: thank }
    case 'villa': {
      const wrecked = rng.chance(0.1)
      return {
        text: wrecked ? `You lent ${name} your vacation home. Their kids threw a party; repairs ran $60,000. Still, ${owed.toLowerCase()}` : `You lent ${name} your vacation home for a week. ${owed}`,
        tone: wrecked ? 'neutral' : 'good',
        money: -a.amount! - (wrecked ? 60_000 : 0),
        apply: thank,
      }
    }
    case 'reference': {
      const shady = rng.chance(0.12)
      return {
        text: shady ? `You vouched for ${name}. Months later it came out they'd been padding their résumé, and your name was on the letter.` : `You vouched for ${name}, and they got the seat. ${owed}`,
        tone: shady ? 'bad' : 'good',
        apply: (g) => {
          thank(g)
          if (shady) g.renown.image = clamp(g.renown.image - 3)
        },
      }
    }
    case 'speak':
      return {
        text: `You gave the keynote at ${name}'s event. The room loved it. ${owed}`,
        tone: 'good',
        stats: { happiness: -1 },
        apply: (g) => {
          thank(g)
          g.renown.fame = clamp(g.renown.fame + 1)
        },
      }
    case 'press':
      return {
        text: `You stood up for ${name} on the record. Some people raised eyebrows, but ${name} will never forget it.`,
        tone: 'neutral',
        apply: (g) => {
          thank(g)
          g.renown.image = clamp(g.renown.image - 2)
        },
      }
  }
}

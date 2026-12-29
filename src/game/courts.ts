import type { GameEvent } from './events'
import { mail } from './inbox'
import { proTier } from './team'
import { remember } from './bonds'
import { drives } from './driving'
import type { Rng } from './rng'
import type { GameState, Outcome, Relative } from './types'
import { addLog, clamp, fmtMoney, newId, people } from './util'

// ---------- Cases ----------

export type CaseKind =
  | 'car_accident'
  | 'slip_and_fall'
  | 'neighbor'
  | 'unpaid_loan'
  | 'wrongful_firing'
  | 'injury'
  | 'libel'
  | 'photographer'
  | 'fans'
  | 'employee'
  | 'patent'
  | 'contract'
export type LawyerTier = 'self' | 'contingency' | 'cheap' | 'firm' | 'elite'
export type CaseStage = 'filed' | 'trial' | 'closed'

export interface Case {
  id: string
  kind: CaseKind
  /** Suing (plaintiff) or being sued (defendant). */
  side: 'plaintiff' | 'defendant'
  /** Who's on the other side. */
  other: string
  /** The person on the other side, if they're in your life. */
  personId?: string
  /** What the plaintiff asks for. */
  claim: number
  /** 0-100: how strong your side really is. */
  merit: number
  lawyer: LawyerTier
  stage: CaseStage
  opened: number
  /** Legal fees paid so far. */
  fees: number
  /** A settlement on the table this year. */
  offer?: number
  /** Covered by the papers: wins and losses move your image. */
  famous?: boolean
  result?: string
  won?: boolean
  /** Money that changed hands at the end: positive came to you. */
  paid?: number
}

export const CASE_NAMES: Record<CaseKind, string> = {
  car_accident: 'Car accident',
  slip_and_fall: 'Slip and fall',
  neighbor: 'Property line dispute',
  unpaid_loan: 'Unpaid loan',
  wrongful_firing: 'Wrongful firing',
  injury: 'Personal injury',
  libel: 'Libel',
  photographer: 'Assault on a photographer',
  fans: 'Fans who lost money',
  employee: 'Employee lawsuit',
  patent: 'Patent infringement',
  contract: 'Breach of contract',
}

export const LAWYERS: Record<LawyerTier, { label: string; /** Yearly fee while the case is open. */ fee: number; edge: number; blurb: string }> = {
  self: { label: 'Represent yourself', fee: 0, edge: -0.15, blurb: 'Free. Judges are patient, juries less so.' },
  contingency: { label: 'Lawyer on contingency', fee: 0, edge: 0.05, blurb: 'Takes a third of what you win and nothing if you lose. Only when you are suing.' },
  cheap: { label: 'Strip-mall lawyer', fee: 6_000, edge: 0, blurb: 'Cheap and gets the paperwork in on time.' },
  firm: { label: 'Law firm', fee: 60_000, edge: 0.1, blurb: 'Solid lawyers who do this every day.' },
  elite: { label: 'Elite trial team', fee: 350_000, edge: 0.22, blurb: 'The people billionaires call.' },
}

export const casesOf = (s: GameState): Case[] => s.cases ?? []
export const openCases = (s: GameState) => casesOf(s).filter((c) => c.stage !== 'closed')
export const caseById = (s: GameState, id: string | undefined) => casesOf(s).find((c) => c.id === id)

/** A lawyer on retainer handles your cases for free. */
export const retainedTier = (s: GameState): LawyerTier | null => (proTier(s, 'lawyer') === 2 ? 'elite' : proTier(s, 'lawyer') === 1 ? 'firm' : null)

export function lawyerFee(s: GameState, c: Case): number {
  if (retainedTier(s) && (c.lawyer === retainedTier(s) || (c.lawyer === 'firm' && retainedTier(s) === 'elite'))) return 0
  return LAWYERS[c.lawyer].fee
}

/** Odds that you win at trial. */
export function winOdds(s: GameState, c: Case, bonus = 0): number {
  return Math.max(0.03, Math.min(0.95, c.merit / 100 + LAWYERS[c.lawyer].edge + bonus + (s.stats.smarts - 50) / 500))
}

/** Opens a case. Used by events and by suing someone yourself. */
export function openCase(g: GameState, rng: Rng, c: Omit<Case, 'id' | 'stage' | 'opened' | 'fees' | 'lawyer'> & { lawyer?: LawyerTier }): Case {
  const full: Case = { ...c, id: newId(g, 'case'), stage: 'filed', opened: g.character.age, fees: 0, lawyer: c.lawyer ?? retainedTier(g) ?? (c.side === 'plaintiff' ? 'contingency' : 'cheap') }
  if (g.renown.fame >= 40) full.famous = true
  g.cases = [...casesOf(g), full]
  g.flags.case = full.id
  mail(
    g,
    c.side === 'defendant' ? 'County Court' : 'Clerk of Court',
    c.side === 'defendant' ? `You are being sued: ${CASE_NAMES[c.kind]}` : `Case filed: ${CASE_NAMES[c.kind]}`,
    c.side === 'defendant'
      ? `${c.other} has filed a lawsuit against you asking for ${fmtMoney(c.claim)}. You must respond. See the Legal tab.`
      : `Your lawsuit against ${c.other} for ${fmtMoney(c.claim)} has been filed.`,
    c.side === 'defendant' ? 'bad' : 'neutral',
  )
  void rng
  return full
}

/** Damages people ask for go up with how rich you look. */
export const deepPockets = (s: GameState, base: number) => Math.round(base * (1 + Math.min(20, Math.max(0, s.money) / 2_000_000)))

// ---------- Suing someone ----------

export interface SueOption {
  kind: CaseKind
  label: string
  personId?: string
  other: string
  claim: number
  merit: number
}

/** Lawsuits you could file right now. */
export function sueOptions(s: GameState): SueOption[] {
  if (s.character.age < 18) return []
  const list: SueOption[] = []
  const busy = new Set(openCases(s).map((c) => c.personId ?? c.kind))
  for (const r of people(s, 'neighbor', 'enemy')) {
    if (busy.has(r.id)) continue
    list.push({ kind: 'neighbor', label: `Sue ${r.firstName} ${r.lastName} over a property line`, personId: r.id, other: `${r.firstName} ${r.lastName}`, claim: 15_000, merit: 40 + (r.relation === 'enemy' ? 10 : 0) })
  }
  for (const r of people(s, 'friend', 'ex', 'sibling')) {
    if (busy.has(r.id) || !s.flags[`lent_${r.id}`]) continue
    list.push({ kind: 'unpaid_loan', label: `Sue ${r.firstName} for the money they owe you`, personId: r.id, other: `${r.firstName} ${r.lastName}`, claim: Number(s.flags[`lent_${r.id}`]), merit: 70 })
  }
  if (s.flags.fired && !busy.has('wrongful_firing') && !s.flags.sued_employer) list.push({ kind: 'wrongful_firing', label: 'Sue your old employer for firing you', other: 'Your old employer', claim: 150_000, merit: 30 })
  if ((s.conditions ?? []).some((c) => ['broken_leg', 'broken_arm', 'concussion', 'torn_acl', 'back_pain'].includes(c.kind)) && !busy.has('injury'))
    list.push({ kind: 'injury', label: 'Sue whoever is to blame for your injury', other: 'An insurance company', claim: 250_000, merit: 45 })
  if (s.renown.fame >= 30 && !busy.has('libel')) list.push({ kind: 'libel', label: 'Sue a tabloid for libel', other: 'The Daily Glare', claim: 2_000_000, merit: 35 })
  return list
}

export function sue(s: GameState, rng: Rng, kind: CaseKind, personId?: string): Outcome | null {
  const o = sueOptions(s).find((x) => x.kind === kind && x.personId === personId)
  if (!o) return null
  return {
    text: `You sued ${o.other} for ${fmtMoney(o.claim)}.`,
    tone: 'neutral',
    stats: { happiness: -2 },
    money: -400,
    apply: (g) => {
      openCase(g, rng, { kind, side: 'plaintiff', other: o.other, personId, claim: o.claim, merit: clamp(o.merit + rng.int(-15, 15)) })
      if (kind === 'wrongful_firing') g.flags.sued_employer = true
      const p = personId && g.family.find((r) => r.id === personId)
      if (p) p.closeness = clamp(p.closeness - 30)
    },
  }
}

// ---------- Running a case ----------

export function setLawyer(s: GameState, id: string, tier: LawyerTier): Outcome | null {
  const c = caseById(s, id)
  if (!c || c.stage === 'closed' || c.lawyer === tier) return null
  if (tier === 'contingency' && c.side !== 'plaintiff') return null
  return { text: `${LAWYERS[tier].label} now handles your ${CASE_NAMES[c.kind].toLowerCase()} case.`, tone: 'neutral', apply: (g) => void (caseById(g, id)!.lawyer = tier) }
}

/** What it takes to settle today. */
export function settleAmount(s: GameState, c: Case): number {
  if (c.offer) return c.offer
  const odds = winOdds(s, c)
  return Math.round(c.claim * (c.side === 'defendant' ? 0.25 + (1 - odds) * 0.5 : 0.1 + odds * 0.4))
}

export function settle(s: GameState, id: string): Outcome | null {
  const c = caseById(s, id)
  if (!c || c.stage === 'closed') return null
  const amount = settleAmount(s, c)
  if (c.side === 'defendant' && s.money < amount) return null
  return close(c, c.side === 'defendant' ? -amount : amount, c.side === 'defendant' ? `You settled with ${c.other} for ${fmtMoney(amount)}.` : `${c.other} paid you ${fmtMoney(amount)} to settle.`, 'neutral', undefined)
}

export function dropCase(s: GameState, id: string): Outcome | null {
  const c = caseById(s, id)
  if (!c || c.stage === 'closed' || c.side !== 'plaintiff') return null
  return close(c, 0, `You dropped your lawsuit against ${c.other}.`, 'neutral', false)
}

/** Ends a case. `paid` is money to you (negative when you pay). Contingency lawyers take their third. */
function close(c: Case, paid: number, text: string, tone: 'good' | 'bad' | 'neutral', won: boolean | undefined): Outcome {
  const cut = paid > 0 && c.lawyer === 'contingency' ? Math.round(paid / 3) : 0
  return {
    text: cut ? `${text} Your lawyer took ${fmtMoney(cut)}.` : text,
    tone,
    money: paid - cut,
    apply: (g) => {
      const x = caseById(g, c.id)!
      x.stage = 'closed'
      x.paid = paid - cut
      x.result = text
      if (won !== undefined) x.won = won
      delete x.offer
      if (x.famous && won !== undefined) g.renown.image = clamp(g.renown.image + (won ? 3 : -5))
    },
  }
}

/** The verdict. `bonus` comes from how you handled the trial. */
export function verdict(s: GameState, rng: Rng, id: string, bonus: number): Outcome {
  const c = caseById(s, id)
  if (!c) return { text: 'The case was thrown out.', tone: 'neutral' }
  const won = rng.chance(winOdds(s, c, bonus))
  const award = Math.round(c.claim * rng.float(0.5, 1.3))
  if (c.side === 'plaintiff')
    return won
      ? { ...close(c, award, `The jury found for you! ${c.other} owes you ${fmtMoney(award)}.`, 'good', true), stats: { happiness: 12 } }
      : { ...close(c, 0, `You lost your case against ${c.other}.`, 'bad', false), stats: { happiness: -8 } }
  return won
    ? { ...close(c, 0, `The jury sided with you. ${c.other}'s lawsuit was thrown out.`, 'good', true), stats: { happiness: 10 } }
    : { ...close(c, -award, `You lost the lawsuit. The court ordered you to pay ${c.other} ${fmtMoney(award)}.`, 'bad', false), stats: { happiness: -12 } }
}

export type CourtAction =
  | { type: 'sue'; kind: CaseKind; personId?: string }
  | { type: 'case_lawyer'; caseId: string; tier: LawyerTier }
  | { type: 'case_settle'; caseId: string }
  | { type: 'case_drop'; caseId: string }

export function courtAction(s: GameState, rng: Rng, a: CourtAction): Outcome | null {
  switch (a.type) {
    case 'sue':
      return sue(s, rng, a.kind, a.personId)
    case 'case_lawyer':
      return setLawyer(s, a.caseId, a.tier)
    case 'case_settle':
      return settle(s, a.caseId)
    case 'case_drop':
      return dropCase(s, a.caseId)
  }
}

export const courtKey = (a: CourtAction): string | null => (a.type === 'sue' ? `sue:${a.kind}:${a.personId ?? ''}` : null)

// ---------- Yearly ----------

/** Lawyers bill, cases move toward trial, and the other side makes offers. Returns legal fees. */
export function courtsTick(s: GameState, rng: Rng): number {
  // Closed cases older than 30 years drop off the list.
  if (s.cases) s.cases = s.cases.filter((c) => c.stage !== 'closed' || s.character.age - c.opened < 30)
  let fees = 0
  let trial = false
  for (const c of openCases(s)) {
    const fee = lawyerFee(s, c)
    c.fees += fee
    fees += fee
    delete c.offer
    const years = s.character.age - c.opened
    if (c.stage === 'filed' && years >= 1 && rng.chance(0.5)) {
      // The other side blinks first sometimes.
      c.offer = Math.round(settleAmount(s, c) * rng.float(0.8, 1.2))
      mail(s, 'Opposing counsel', `Settlement offer: ${CASE_NAMES[c.kind]}`, c.side === 'defendant' ? `${c.other} will drop the case if you pay ${fmtMoney(c.offer)}.` : `${c.other} offers ${fmtMoney(c.offer)} to make this go away.`)
    }
    if (c.stage === 'filed' && years >= 2) c.stage = 'trial'
    if (c.stage === 'trial' && !trial) {
      trial = true
      s.scheduled.push({ eventId: 'court_trial', atAge: s.character.age })
    }
  }
  return fees
}

// ---------- Events ----------

const trialCase = (s: GameState) => openCases(s).find((c) => c.stage === 'trial')
const famousTrial = (s: GameState) => {
  const c = caseById(s, s.flags.focus as string)
  return c?.famous ? ' Reporters pack the courtroom.' : ''
}
const otherPerson = (s: GameState): Relative | undefined => s.family.find((r) => r.alive && r.relation === 'neighbor')

export const COURT_EVENTS: GameEvent[] = [
  {
    id: 'court_trial',
    scheduledOnly: true,
    when: (s) => !!trialCase(s),
    focus: (s) => trialCase(s)?.id,
    text: (s) => {
      const c = caseById(s, s.flags.focus as string) ?? trialCase(s)!
      return `Your ${CASE_NAMES[c.kind].toLowerCase()} case against ${c.other} goes to trial. ${c.side === 'plaintiff' ? `You're asking for ${fmtMoney(c.claim)}.` : `They want ${fmtMoney(c.claim)}.`}${famousTrial(s)} How do you play it?`
    },
    choices: [
      { label: 'Let your lawyer do the talking', resolve: (s, rng) => verdict(s, rng, (s.flags.focus as string) ?? trialCase(s)!.id, 0.03) },
      { label: 'Take the stand yourself', resolve: (s, rng) => verdict(s, rng, (s.flags.focus as string) ?? trialCase(s)!.id, (s.stats.smarts + s.stats.looks - 100) / 300) },
      { label: 'Go after their witnesses hard', resolve: (s, rng) => verdict(s, rng, (s.flags.focus as string) ?? trialCase(s)!.id, rng.chance(0.5) ? 0.15 : -0.12) },
      {
        label: 'Settle on the courthouse steps',
        resolve: (s, rng) => {
          const c = caseById(s, s.flags.focus as string) ?? trialCase(s)!
          const deal = settle(s, c.id)
          if (deal) return deal
          const v = verdict(s, rng, c.id, -0.05)
          return { ...v, text: `You couldn't afford their price, so the trial went on. ${v.text}` }
        },
      },
    ],
  },
  {
    id: 'sued_car_accident',
    minAge: 17,
    cooldown: 12,
    weight: 0.5,
    when: drives,
    text: () => 'You rear-ended someone at a red light. They say their neck hurts and they have a lawyer.',
    choices: [
      { label: 'Let your insurance handle it', resolve: () => ({ text: 'Your insurance company settled it. Your rates went up.', tone: 'neutral', money: -1_500 }) },
      { label: 'Fight it in court', resolve: (s, rng) => ({ text: 'You refused to pay. They sued.', tone: 'bad', apply: (g) => void openCase(g, rng, { kind: 'car_accident', side: 'defendant', other: 'The other driver', claim: deepPockets(s, 80_000), merit: rng.int(35, 70) }) }) },
    ],
  },
  {
    id: 'sued_slip_fall',
    minAge: 21,
    cooldown: 8,
    weight: 0.6,
    when: (s) => s.properties.some((p) => p.use === 'rental' || p.kind === 'retail'),
    text: () => 'A tenant slipped on ice outside one of your buildings and is suing you.',
    choices: [
      { label: 'Fight it', resolve: (s, rng) => ({ text: 'You told your lawyer to fight the lawsuit.', tone: 'neutral', apply: (g) => void openCase(g, rng, { kind: 'slip_and_fall', side: 'defendant', other: 'A tenant', claim: deepPockets(s, 120_000), merit: rng.int(30, 65) }) }) },
      { label: 'Pay their medical bills ($8,000)', resolve: () => ({ text: 'You paid their bills and they dropped it.', tone: 'neutral', money: -8_000 }) },
    ],
  },
  {
    id: 'sued_by_neighbor',
    minAge: 21,
    cooldown: 10,
    weight: 0.5,
    when: (s) => !!otherPerson(s) && s.home.kind === 'owned',
    text: (s) => `${otherPerson(s)!.firstName}, your neighbor, says your fence is on their land and wants it gone.`,
    choices: [
      { label: 'Move the fence ($4,000)', resolve: (s) => ({ text: 'You moved the fence. Peace returned.', tone: 'neutral', money: -4_000, closenessById: { [otherPerson(s)!.id]: 5 } }) },
      {
        label: 'Tell them to sue',
        resolve: (s, rng) => {
          const n = otherPerson(s)!
          return { text: `${n.firstName} sued.`, tone: 'bad', closenessById: { [n.id]: -30 }, apply: (g) => void openCase(g, rng, { kind: 'neighbor', side: 'defendant', other: `${n.firstName} ${n.lastName}`, personId: n.id, claim: 25_000, merit: rng.int(30, 70) }) }
        },
      },
    ],
  },
  {
    id: 'sued_by_employee',
    minAge: 21,
    cooldown: 6,
    weight: 0.6,
    when: (s) => s.businesses.some((b) => b.ceo),
    text: (s) => `A former employee of ${s.businesses.find((b) => b.ceo)!.name} is suing you personally for unpaid overtime.`,
    choices: [
      { label: 'Pay them what they say they are owed', resolve: (s) => ({ text: 'You paid the back wages.', tone: 'neutral', money: -Math.min(60_000, deepPockets(s, 20_000)) }) },
      { label: 'See them in court', resolve: (s, rng) => ({ text: 'You refused to pay. The case is headed to court.', tone: 'neutral', apply: (g) => void openCase(g, rng, { kind: 'employee', side: 'defendant', other: 'A former employee', claim: deepPockets(s, 90_000), merit: rng.int(35, 75) }) }) },
    ],
  },
  {
    id: 'sued_patent_troll',
    minAge: 22,
    cooldown: 10,
    weight: 0.4,
    when: (s) => s.businesses.some((b) => b.type === 'tech_startup'),
    text: () => 'A company that makes nothing says your app steals its patent for "a button".',
    choices: [
      { label: 'Pay them to go away ($250,000)', resolve: () => ({ text: 'You paid the patent troll.', tone: 'bad', money: -250_000 }) },
      { label: 'Fight it', resolve: (s, rng) => ({ text: 'You refused to pay the troll.', tone: 'neutral', apply: (g) => void openCase(g, rng, { kind: 'patent', side: 'defendant', other: 'Innovation Holdings LLC', claim: deepPockets(s, 5_000_000), merit: rng.int(55, 85) }) }) },
    ],
  },
  {
    id: 'sued_by_photographer',
    scheduledOnly: true,
    text: () => 'The photographer whose camera you smashed is suing you.',
    choices: [
      { label: 'Settle quietly ($150,000)', resolve: () => ({ text: 'You paid the photographer to drop it.', tone: 'neutral', money: -150_000 }) },
      { label: 'Fight it', resolve: (s, rng) => ({ text: 'You decided to fight the photographer in court.', tone: 'neutral', apply: (g) => void openCase(g, rng, { kind: 'photographer', side: 'defendant', other: 'A paparazzo', claim: deepPockets(s, 400_000), merit: rng.int(15, 45) }) }) },
    ],
  },
  {
    id: 'sued_by_fans',
    scheduledOnly: true,
    text: () => 'Fans who lost money on the coin you promoted filed a class action against you.',
    choices: [
      { label: 'Settle and refund them', resolve: (s) => ({ text: 'You paid to settle the class action.', tone: 'bad', money: -deepPockets(s, 300_000), apply: (g) => void (g.renown.image = clamp(g.renown.image + 3)) }) },
      { label: 'Fight it', resolve: (s, rng) => ({ text: 'You lawyered up against your own fans.', tone: 'bad', apply: (g) => void openCase(g, rng, { kind: 'fans', side: 'defendant', other: 'Your former fans', claim: deepPockets(s, 1_500_000), merit: rng.int(20, 50) }) }) },
    ],
  },
  {
    id: 'file_libel',
    scheduledOnly: true,
    text: () => 'Your lawyer says the tabloid case is shaky but could pay big. File it?',
    choices: [
      { label: 'File the lawsuit', resolve: (_s, rng) => ({ text: 'You sued the tabloid for libel.', tone: 'neutral', apply: (g) => void openCase(g, rng, { kind: 'libel', side: 'plaintiff', other: 'The Daily Glare', claim: 5_000_000, merit: rng.int(25, 60) }) }) },
      { label: 'Let it go', resolve: () => ({ text: 'You let the story go.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'injured_at_store',
    minAge: 18,
    cooldown: 15,
    weight: 0.4,
    text: () => 'You slipped on a wet floor at a big-box store with no warning sign. Your back is killing you.',
    choices: [
      { label: 'Sue the store', resolve: (_s, rng) => ({ text: 'You found a lawyer who works on contingency and sued.', tone: 'neutral', stats: { health: -4 }, apply: (g) => void openCase(g, rng, { kind: 'injury', side: 'plaintiff', other: 'MegaMart', claim: rng.chance(0.1) ? rng.int(15, 40) * 10_000 : rng.int(3, 15) * 5_000, merit: rng.int(40, 75), lawyer: 'contingency' }) }) },
      { label: 'Walk it off', resolve: () => ({ text: 'You walked it off. Mostly.', tone: 'neutral', stats: { health: -4 } }) },
    ],
  },
  {
    id: 'friend_borrows',
    minAge: 20,
    cooldown: 6,
    weight: 0.7,
    when: (s) => people(s, 'friend', 'sibling').length > 0 && s.money >= 5_000,
    focus: (s, rng) => rng.pick(people(s, 'friend', 'sibling')).id,
    text: (s) => `${s.family.find((r) => r.id === s.flags.focus)?.firstName ?? 'A friend'} asks to borrow ${fmtMoney(loanAsk(s))}. They swear they'll pay you back.`,
    choices: [
      {
        label: 'Lend it',
        resolve: (s, rng) => {
          const id = s.flags.focus as string
          const amount = loanAsk(s)
          const repays = rng.chance(0.55)
          return {
            text: repays ? `You lent the money. A year later it came back with a thank-you card.` : `You lent ${s.family.find((r) => r.id === id)?.firstName ?? 'them'} the money.`,
            tone: repays ? 'good' : 'neutral',
            money: repays ? 0 : -amount,
            closenessById: { [id]: 8 },
            apply: (g) => {
              remember(g, id, `You lent me ${fmtMoney(amount)}`, 2)
              if (!repays) {
                g.flags[`lent_${id}`] = amount
                addLog(g, "Months went by and you still haven't been paid back. You could take them to court.", 'bad')
              }
            },
          }
        },
      },
      { label: 'Say no', resolve: (s) => ({ text: "You said no. It's awkward now.", tone: 'neutral', closenessById: { [s.flags.focus as string]: -8 }, apply: (g) => remember(g, s.flags.focus as string, "You wouldn't lend me money", -1) }) },
    ],
  },
  {
    id: 'jury_duty',
    minAge: 18,
    cooldown: 8,
    text: () => 'You got a summons for jury duty.',
    choices: [
      {
        label: 'Serve',
        resolve: (_s, rng) =>
          rng.chance(0.5)
            ? { text: 'You served on a jury in a fascinating fraud trial. You learned a lot.', tone: 'good', stats: { smarts: 2 }, money: 200 }
            : { text: 'You sat in a waiting room for three days and were never picked.', tone: 'neutral', stats: { happiness: -2 } },
      },
      { label: 'Try to get out of it', resolve: (_s, rng) => (rng.chance(0.6) ? { text: 'You told the judge you could never be impartial. Dismissed.', tone: 'neutral' } : { text: "The judge didn't buy your excuse. You served anyway, grumbling.", tone: 'neutral', stats: { happiness: -3 } }) },
    ],
  },
]

const loanAsk = (s: GameState) => Math.min(50_000, Math.max(1_000, Math.round(s.money * 0.05 / 500) * 500))

/** One-line status for the Legal tab. */
export function caseLine(s: GameState, c: Case): string {
  if (c.stage === 'closed') return c.result ?? 'Closed'
  return `${c.stage === 'trial' ? 'Going to trial' : 'Filed'} · ${LAWYERS[c.lawyer].label.toLowerCase()} · your odds about ${Math.round(winOdds(s, c) * 100)}%${c.fees ? ` · ${fmtMoney(c.fees)} in fees so far` : ''}`
}

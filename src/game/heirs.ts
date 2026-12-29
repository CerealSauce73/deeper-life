import { dynastyTick, trustBoost } from './dynasty'
// Your children as heirs: how driven or spoiled they turn out, trust funds that shape them,
// bringing them into the family business, and naming the one who takes over.

import { EXEC_ROLES, execSalary, execTitle } from './business'
import type { GameEvent } from './events'
import { netWorth } from './money'
import { estateRate } from './places'
import type { Rng } from './rng'
import { ESTATE_EXEMPTION } from './tax'
import type { ExecRole, GameState, Outcome, Relative } from './types'
import { addLog, clamp, fmtMoney, newId, people } from './util'

// ---------- Drive ----------

const hashOf = (t: string) => [...t].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 10_000, 3)

/** 0-100: how hard they push themselves. Spoiled kids grow into adults who coast. */
export const driveOf = (r: Relative) => r.drive ?? clamp(35 + (hashOf(r.id) % 40))

export const driveLabel = (n: number) => (n >= 75 ? 'Driven' : n >= 55 ? 'Hard-working' : n >= 35 ? 'Easygoing' : n >= 20 ? 'Coasting' : 'Spoiled')

/** At 18, how they were raised sets how driven they are. */
export function driveAt18(r: Relative): number {
  const k = r.kid
  const trait = r.trait === 'ambitious' ? 12 : r.trait === 'rebellious' ? -6 : 0
  return clamp(70 - (k?.spoiled ?? 30) * 0.7 + ((k?.grades ?? 60) - 60) / 2 + trait + (hashOf(r.id) % 15) - 7)
}

export const adultKids = (s: GameState) => people(s, 'child').filter((c) => c.alive && c.age >= 18)
const kidOf = (s: GameState, id: string) => s.family.find((r) => r.id === id && r.relation === 'child' && r.alive)
const fullName = (r: Relative) => `${r.firstName} ${r.lastName}`

// ---------- Trust funds ----------

export type TrustTerms = 'lump' | 'staged' | 'incentive' | 'allowance'
export const TRUST_TERMS: Record<TrustTerms, { label: string; blurb: string }> = {
  lump: { label: 'All of it at 25', blurb: 'Simple, and the classic recipe for a trust-fund kid.' },
  staged: { label: 'A third at 25, 30 and 35', blurb: 'Time to grow up between payouts.' },
  incentive: { label: 'Matches what they earn, the rest at 40', blurb: 'Pays out only while they work. Builds drive.' },
  allowance: { label: '4% a year from 21', blurb: 'A comfortable income for life. They may never need a job.' },
}
export const TRUST_AMOUNTS = [1_000_000, 10_000_000, 100_000_000, 1_000_000_000]
/** What the trust earns after the trustee's fee. */
export const TRUST_RETURN = 0.05

export interface Trust {
  id: string
  childId: string
  balance: number
  terms: TrustTerms
  paidOut: number
  /** Your age when you set it up. */
  since: number
  /** Who runs it. A bank if missing. */
  trustee?: TrusteeKind
}

export type TrusteeKind = 'bank' | 'family' | 'private'
/** Who runs a child's trust: what it earns, what it costs, and whether they'll say no to a spoiled heir. */
export const TRUSTEES: Record<TrusteeKind, { label: string; blurb: string; ret: number; fee: number; guard: boolean }> = {
  bank: { label: 'A bank trust department', blurb: 'Northern Trust or similar. Safe and by the book; pays out exactly as written.', ret: TRUST_RETURN, fee: 0, guard: false },
  family: { label: 'A family member', blurb: "Free, and keeps it in the family, but relatives aren't investors and find it hard to say no.", ret: 0.04, fee: 0, guard: false },
  private: {
    label: 'A private trust company',
    blurb: 'An independent trustee who invests well and can hold back payouts from an heir who is going off the rails.',
    ret: 0.055,
    fee: 50_000,
    guard: true,
  },
}

/** A single-family or elite office sets up its own private trust company and acts as trustee, with no outside fee. */
export const officeTrustee = (s: GameState) => s.dynasty?.office?.tier === 'single' || s.dynasty?.office?.tier === 'elite'

export const trustsOf = (s: GameState): Trust[] => s.trusts ?? []
export const trustFor = (s: GameState, childId: string) => trustsOf(s).find((t) => t.childId === childId)

/** Gift tax above the lifetime exemption: money you give away in life counts against the same exemption as your estate. */
export function giftTax(s: GameState, amount: number) {
  const used = s.giftsGiven ?? 0
  const over = Math.max(0, used + amount - ESTATE_EXEMPTION) - Math.max(0, used - ESTATE_EXEMPTION)
  return Math.round(over * estateRate(s))
}

export function trustProblem(s: GameState, childId: string, amount: number): string | null {
  const c = kidOf(s, childId)
  if (!c) return 'Pick a child.'
  if (s.character.age < 21) return 'Must be 21+.'
  if (trustFor(s, childId)) return 'They already have a trust. Add to it instead.'
  if (!(amount >= 100_000)) return 'Put in at least $100k.'
  if (s.money < amount + giftTax(s, amount)) return `Needs ${fmtMoney(amount + giftTax(s, amount))}.`
  return null
}

/** Moves money into a trust for a child. It leaves your estate and grows there, tax-free when you die. */
export function setUpTrust(s: GameState, childId: string, amount: number, terms: TrustTerms): Outcome | null {
  if (trustProblem(s, childId, amount) || !TRUST_TERMS[terms]) return null
  const c = kidOf(s, childId)!
  const tax = giftTax(s, amount)
  return {
    text: `You set up a ${fmtMoney(amount)} trust for ${c.firstName}: ${TRUST_TERMS[terms].label.toLowerCase()}. It's out of your estate now and grows for them.${tax ? ` Gift tax over your lifetime exemption: ${fmtMoney(tax)}.` : ''}`,
    tone: 'good',
    money: -amount - tax,
    closenessById: { [childId]: 5 },
    apply: (g) => {
      g.trusts = [...trustsOf(g), { id: newId(g, 'trust'), childId, balance: amount, terms, paidOut: 0, since: g.character.age }]
      g.giftsGiven = (g.giftsGiven ?? 0) + amount
    },
  }
}

export function addToTrust(s: GameState, childId: string, amount: number): Outcome | null {
  const t = trustFor(s, childId)
  const c = kidOf(s, childId)
  if (!t || !c || amount <= 0 || s.money < amount + giftTax(s, amount)) return null
  const tax = giftTax(s, amount)
  return {
    text: `You added ${fmtMoney(amount)} to ${c.firstName}'s trust.${tax ? ` Gift tax: ${fmtMoney(tax)}.` : ''}`,
    tone: 'good',
    money: -amount - tax,
    apply: (g) => {
      trustFor(g, childId)!.balance += amount
      g.giftsGiven = (g.giftsGiven ?? 0) + amount
    },
  }
}

/** One year of a trust: it grows, pays out by its terms, and shapes the child. */
function trustYear(s: GameState, t: Trust) {
  const c = kidOf(s, t.childId)
  if (!c) return
  const who = TRUSTEES[t.trustee ?? 'bank']
  const fee = t.trustee === 'private' && officeTrustee(s) ? 0 : who.fee
  t.balance = Math.max(0, Math.round(t.balance * (1 + who.ret + trustBoost(s)) - fee))
  let pay = 0
  const age = c.age
  if (t.terms === 'lump' && age === 25) pay = t.balance
  if (t.terms === 'staged' && (age === 25 || age === 30 || age === 35)) pay = Math.round(t.balance / (age === 25 ? 3 : age === 30 ? 2 : 1))
  if (t.terms === 'allowance' && age >= 21) pay = Math.round(t.balance * 0.04)
  if (t.terms === 'incentive' && age >= 22) {
    const working = driveOf(c) >= 45 || !!c.workAt
    if (working) pay = Math.min(t.balance, 60_000 + driveOf(c) * 2_000)
    if (age === 40) pay = t.balance
    if (age < 40) c.drive = clamp(driveOf(c) + 2)
  }
  if (!pay) return
  // A discretionary trustee holds back a big check from an heir with no drive, and pays it later.
  if (who.guard && driveOf(c) < 30 && (t.terms === 'lump' || t.terms === 'staged') && pay >= 1_000_000) {
    addLog(s, `${c.firstName}'s trustee held back the ${fmtMoney(pay)} payout until ${c.firstName} shows they can handle it.`, 'neutral')
    if (t.terms === 'lump') t.terms = 'incentive'
    c.drive = clamp(driveOf(c) + 3)
    return
  }
  t.balance -= pay
  t.paidOut += pay
  c.life = { ...(c.life ?? {}), wealth: (c.life?.wealth ?? 0) + pay }
  const big = pay >= 5_000_000
  if (t.terms === 'lump' || (t.terms === 'staged' && big)) c.drive = clamp(driveOf(c) - (driveOf(c) < 60 ? 12 : 4))
  if (t.terms === 'allowance') c.drive = clamp(driveOf(c) - 1)
  if (t.terms !== 'allowance' && t.terms !== 'incentive') addLog(s, `${c.firstName}'s trust paid out ${fmtMoney(pay)}.${driveOf(c) < 30 ? ' They celebrated in Vegas.' : ''}`, 'neutral')
}

// ---------- The family business ----------

export const READY = 60
export const groomOf = (r: Relative) => r.groom ?? 0

/** Their skill as an executive: training plus how hard they work. */
export const heirSkill = (r: Relative) => clamp(25 + groomOf(r) / 2 + driveOf(r) / 4)

export function jobProblem(s: GameState, childId: string, businessId: string, role: ExecRole): string | null {
  const c = kidOf(s, childId)
  if (!c || c.age < 21) return 'They need to be 21+.'
  if (c.workAt) return 'They already work at one of your companies.'
  const b = s.businesses.find((x) => x.id === businessId)
  if (!b) return 'Pick a company.'
  if (!EXEC_ROLES[role]) return 'Pick a role.'
  if (b.execs[role]) return `${b.name} already has a ${execTitle(b, role)}.`
  if (b.board && b.ownership < 0.5) return "The board won't let you hire family."
  if (role === 'ceo' && groomOf(c) < READY) return `Not ready to be CEO (readiness ${groomOf(c)}/${READY}).`
  return null
}

/** Gives a grown child an executive job at one of your companies. */
export function hireHeir(s: GameState, childId: string, businessId: string, role: ExecRole): Outcome | null {
  if (jobProblem(s, childId, businessId, role)) return null
  const c = kidOf(s, childId)!
  const b = s.businesses.find((x) => x.id === businessId)!
  const skill = heirSkill(c)
  return {
    text: `${c.firstName} joined ${b.name} as ${execTitle(b, role)}.${skill < 45 ? ' The staff are polite about it.' : ' They seem to know what they are doing.'}`,
    tone: 'good',
    closenessById: { [childId]: 6 },
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === businessId)!
      x.execs[role] = { name: fullName(c), skill, salary: execSalary(x, skill), trait: 'loyal', since: g.character.age }
      if (role === 'ceo') {
        x.ceo = false
        x.ownerPay = 0
      }
      kidOf(g, childId)!.workAt = { businessId, role }
    },
  }
}

/** A year of lunches, board meetings and hard lessons. */
export function mentor(s: GameState, childId: string): Outcome | null {
  const c = kidOf(s, childId)
  if (!c || c.age < 16 || s.character.age < 30) return null
  const gain = 5 + Math.round(driveOf(c) / 10)
  return {
    text: `You spent the year mentoring ${c.firstName}: board meetings, deal calls and long dinners. ${driveOf(c) >= 55 ? 'They soaked it up.' : 'Some of it sank in.'}`,
    tone: 'good',
    stats: { happiness: 2 },
    closenessById: { [childId]: 6 },
    apply: (g) => {
      const k = kidOf(g, childId)!
      k.groom = clamp(groomOf(k) + gain)
      k.drive = clamp(driveOf(k) + 2)
    },
  }
}

/** Names who takes over the companies and the family's place when you're gone. */
export function nameSuccessor(s: GameState, childId: string): Outcome | null {
  const c = kidOf(s, childId)
  if (!c || c.age < 18 || s.successor === childId) return null
  const passed = adultKids(s).filter((k) => k.id !== childId)
  return {
    text: `You named ${c.firstName} your successor. ${groomOf(c) >= READY ? 'Your boards and partners approve.' : 'People wonder if they are ready.'}${passed.length ? ` ${passed.map((k) => k.firstName).join(' and ')} took it hard.` : ''}`,
    tone: 'neutral',
    closenessById: Object.fromEntries([[childId, 10], ...passed.map((k) => [k.id, -8])]),
    apply: (g) => {
      g.successor = childId
      if (g.will) g.will.mainHeir = childId
    },
  }
}

// ---------- Yearly ----------

export function heirsTick(s: GameState) {
  const office = dynastyTick(s)
  if (office) {
    s.money -= office
    s.lastYear.expenses += office
  }
  for (const t of trustsOf(s)) trustYear(s, t)
  if (s.trusts) s.trusts = s.trusts.filter((t) => t.balance > 0 && kidOf(s, t.childId))
  for (const c of adultKids(s)) {
    if (!c.workAt) continue
    const b = s.businesses.find((x) => x.id === c.workAt!.businessId)
    const e = b?.execs[c.workAt.role]
    if (!b || !e || e.name !== fullName(c)) {
      delete c.workAt
      continue
    }
    // Working there is the best training there is.
    c.groom = clamp(groomOf(c) + 4 + Math.round(driveOf(c) / 15))
    e.skill = Math.max(e.skill, heirSkill(c))
  }
  if (s.successor && !kidOf(s, s.successor)) delete s.successor
}

/** What the heir brings into their own life: their trust, and their training. */
export function heirStart(prev: GameState, childId: string) {
  const c = kidOf(prev, childId)
  const t = trustFor(prev, childId)
  return { trust: t?.balance ?? 0, paid: c?.life?.wealth ?? 0, groom: c ? groomOf(c) : 0, drive: c ? driveOf(c) : 50, chosen: prev.successor === childId }
}

// ---------- Events ----------

const focused = (s: GameState) => s.family.find((r) => r.id === s.flags.focus)
const name = (s: GameState) => focused(s)?.firstName ?? 'Your kid'
const sonDaughter = (s: GameState) => (focused(s)?.gender === 'female' ? 'daughter' : 'son')
const pickKid = (test: (r: Relative) => boolean) => (s: GameState, rng: Rng) => {
  const list = adultKids(s).filter((c) => c.age <= 45 && test(c))
  return list.length ? rng.pick(list).id : undefined
}
const anyKid = (test: (r: Relative) => boolean) => (s: GameState) => adultKids(s).some((c) => c.age <= 45 && test(c))
const coasting = (r: Relative) => driveOf(r) < 35
const driven = (r: Relative) => driveOf(r) >= 65
/** A bill sized to the family's money. */
const billFor = (s: GameState) => Math.max(20_000, Math.min(5_000_000, Math.round((netWorth(s) * 0.0005) / 1000) * 1000))
const adjust = (id: string, drive: number) => (g: GameState) => {
  const k = g.family.find((r) => r.id === id)
  if (k) k.drive = clamp(driveOf(k) + drive)
}

export const HEIR_EVENTS: GameEvent[] = [
  {
    id: 'heir_bailout',
    minAge: 38,
    cooldown: 3,
    when: anyKid(coasting),
    focus: pickKid(coasting),
    text: (s) => `Your ${sonDaughter(s)} ${name(s)} ran up ${fmtMoney(billFor(s))} in debts: a nightclub tab, a leased Lamborghini and a "business idea". They want you to cover it.`,
    choices: [
      {
        label: 'Pay it, no questions',
        resolve: (s) => ({
          text: `You paid ${name(s)}'s debts. They hugged you and went straight back to the club.`,
          tone: 'neutral',
          money: -billFor(s),
          closenessById: { [s.flags.focus as string]: 6 },
          apply: adjust(s.flags.focus as string, -6),
        }),
      },
      {
        label: 'Pay it if they take a real job',
        resolve: (s, rng) =>
          rng.chance(0.6)
            ? {
                text: `${name(s)} grumbled, then took the job. Six months in, they're actually good at it.`,
                tone: 'good',
                money: -billFor(s),
                closenessById: { [s.flags.focus as string]: 2 },
                apply: adjust(s.flags.focus as string, 12),
              }
            : { text: `${name(s)} quit the job in a week. You'd already paid.`, tone: 'bad', money: -billFor(s), apply: adjust(s.flags.focus as string, -2) },
      },
      {
        label: "Refuse. They're an adult",
        resolve: (s) => ({
          text: `You said no. ${name(s)} didn't speak to you for months, then sold the car and got a job.`,
          tone: 'neutral',
          closenessById: { [s.flags.focus as string]: -12 },
          apply: adjust(s.flags.focus as string, 10),
        }),
      },
    ],
  },
  {
    id: 'heir_tabloid',
    minAge: 38,
    cooldown: 4,
    when: (s) => anyKid(coasting)(s) && s.renown.fame >= 30,
    focus: pickKid(coasting),
    text: (s) => `The tabloids caught ${name(s)} wrecking a supercar after a party. "Billionaire's ${sonDaughter(s)} in late-night crash" is everywhere.`,
    choices: [
      {
        label: 'Pay to make it go away',
        resolve: (s) => ({
          text: 'Your lawyers and a PR firm buried the story. Mostly.',
          tone: 'neutral',
          money: -Math.round(billFor(s) * 2),
          stats: { happiness: -2 },
          apply: (g) => void (g.renown.image = clamp(g.renown.image - 1)),
        }),
      },
      {
        label: 'Let them face it',
        resolve: (s) => ({
          text: `${name(s)} paid the fine and did community service. It was humiliating, and it worked.`,
          tone: 'neutral',
          closenessById: { [s.flags.focus as string]: -5 },
          apply: (g) => {
            g.renown.image = clamp(g.renown.image - 3)
            adjust(s.flags.focus as string, 8)(g)
          },
        }),
      },
    ],
  },
  {
    id: 'heir_venture',
    minAge: 40,
    cooldown: 4,
    when: anyKid(driven),
    focus: pickKid(driven),
    text: (s) => `${name(s)} wants to start a company without your name on it, and asks if you'd invest ${fmtMoney(billFor(s) * 4)} for a stake.`,
    choices: [
      {
        label: 'Invest',
        resolve: (s, rng) => {
          const amount = billFor(s) * 4
          const id = s.flags.focus as string
          const hit = rng.chance(0.3 + driveOf(focused(s)!) / 300)
          return hit
            ? {
                text: `${name(s)}'s company took off. Your stake is now worth ${fmtMoney(amount * 4)}, and they did it their way.`,
                tone: 'good',
                money: amount * 3,
                stats: { happiness: 8 },
                closenessById: { [id]: 10 },
                apply: (g) => {
                  adjust(id, 5)(g)
                  const k = g.family.find((r) => r.id === id)
                  if (k) k.groom = clamp(groomOf(k) + 10)
                },
              }
            : {
                text: `${name(s)}'s company folded after two hard years. They learned more than any MBA would teach.`,
                tone: 'neutral',
                money: -amount,
                closenessById: { [id]: 6 },
                apply: (g) => {
                  const k = g.family.find((r) => r.id === id)
                  if (k) k.groom = clamp(groomOf(k) + 8)
                },
              }
        },
      },
      {
        label: 'Tell them to raise it elsewhere',
        resolve: (s) => ({
          text: `${name(s)} raised the money from strangers. They're proud of that.`,
          tone: 'neutral',
          closenessById: { [s.flags.focus as string]: -3 },
          apply: adjust(s.flags.focus as string, 4),
        }),
      },
    ],
  },
  {
    id: 'heir_rivalry',
    minAge: 50,
    cooldown: 5,
    when: (s) => !!s.successor && adultKids(s).length >= 2,
    focus: (s, rng) => {
      const list = adultKids(s).filter((c) => c.id !== s.successor)
      return list.length ? rng.pick(list).id : undefined
    },
    text: (s) => `${name(s)} is furious that ${s.family.find((r) => r.id === s.successor)?.firstName ?? 'their sibling'} will take over the family business. Things got heated at Thanksgiving.`,
    choices: [
      {
        label: 'Give them a company of their own to run',
        resolve: (s) => ({
          text: `You promised ${name(s)} a company of their own. Peace, for now.`,
          tone: 'good',
          closenessById: { [s.flags.focus as string]: 8 },
          apply: adjust(s.flags.focus as string, 4),
        }),
      },
      {
        label: 'Stand by your choice',
        resolve: (s) => ({ text: `You held firm. ${name(s)} is barely speaking to the family.`, tone: 'bad', closenessById: { [s.flags.focus as string]: -15 }, stats: { happiness: -4 } }),
      },
    ],
  },
]

// ---------- Actions ----------

export type HeirAction =
  | { type: 'trust_create'; personId: string; amount: number; terms: TrustTerms }
  | { type: 'trust_add'; personId: string; amount: number }
  | { type: 'heir_job'; personId: string; businessId: string; role: ExecRole }
  | { type: 'heir_mentor'; personId: string }
  | { type: 'heir_successor'; personId: string }
  | { type: 'trust_trustee'; personId: string; trustee: TrusteeKind }
export const HEIR_TYPES = ['trust_create', 'trust_add', 'heir_job', 'heir_mentor', 'heir_successor', 'trust_trustee']

export function setTrustee(s: GameState, childId: string, trustee: TrusteeKind): Outcome | null {
  const t = trustFor(s, childId)
  const c = kidOf(s, childId)
  if (!t || !c || !TRUSTEES[trustee] || (t.trustee ?? 'bank') === trustee) return null
  return {
    text: `${TRUSTEES[trustee].label} now runs ${c.firstName}'s trust.${trustee === 'private' ? ` Fee: ${fmtMoney(TRUSTEES.private.fee)} a year.` : ''}`,
    tone: 'neutral',
    apply: (g) => {
      trustFor(g, childId)!.trustee = trustee
      if (trustee === 'family' && g.dynasty) g.dynasty.harmony = clamp(g.dynasty.harmony + 2)
    },
  }
}

export function heirAction(s: GameState, a: HeirAction): Outcome | null {
  switch (a.type) {
    case 'trust_create':
      return setUpTrust(s, a.personId, a.amount, a.terms)
    case 'trust_add':
      return addToTrust(s, a.personId, a.amount)
    case 'heir_job':
      return hireHeir(s, a.personId, a.businessId, a.role)
    case 'heir_mentor':
      return mentor(s, a.personId)
    case 'heir_successor':
      return nameSuccessor(s, a.personId)
    case 'trust_trustee':
      return setTrustee(s, a.personId, a.trustee)
  }
}

export const heirKey = (a: HeirAction): string | null => (a.type === 'heir_mentor' ? `heir_mentor:${a.personId}` : null)

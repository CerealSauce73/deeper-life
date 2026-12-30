import type { GameEvent } from './events'
import { CHILD_COST, netWorth } from './money'
import { TRAITS } from './social'
import { remember, type Care } from './bonds'
import { driveAt18 } from './heirs'
import { infoOf, stickerFor } from './admissions'
import type { Rng } from './rng'
import type { GameState, Outcome, Relative, Trait } from './types'
import { addLog, clamp, createPerson, fmtMoney, hisHer, people, yearsText } from './util'

// ---------- Raising kids ----------

export type KidSchool = 'public' | 'private' | 'boarding'

/** How you're raising a child under 18. Lives on the child's Relative entry. */
export interface KidLife {
  school: KidSchool
  /** 0-100 how they're doing in school. */
  grades: number
  /** Weekly allowance. */
  allowance: number
  /** 0-100: how much they get their way. Spoiled kids are happy now and trouble later. */
  spoiled: number
  /** Who they live with after a divorce. */
  custody?: 'you' | 'shared' | 'ex'
  /** Things they're into: piano, soccer, coding... */
  hobbies: string[]
}

export const KID_SCHOOLS: Record<KidSchool, { label: string; cost: number; grades: number }> = {
  public: { label: 'Public school', cost: 0, grades: 0 },
  private: { label: 'Private school', cost: 25_000, grades: 8 },
  boarding: { label: 'Boarding school', cost: 60_000, grades: 12 },
}
export const ALLOWANCES = [0, 10, 25, 50, 100]

export const kidLife = (r: Relative): KidLife => r.kid ?? { school: 'public', grades: 60, allowance: 0, spoiled: 30, hobbies: [] }
const kids = (s: GameState) => people(s, 'child').filter((c) => c.age < 18)

/** Yearly cost of the kids still at home: basics, school and allowance. */
export function kidCosts(s: GameState): number {
  return kids(s).reduce((sum, c) => {
    const k = kidLife(c)
    if (k.custody === 'ex') return sum
    const share = k.custody === 'shared' ? 0.5 : 1
    return sum + Math.round((CHILD_COST + KID_SCHOOLS[k.school].cost + k.allowance * 52) * share)
  }, 0)
}

function kidOf(g: GameState, id: string): Relative | undefined {
  const c = g.family.find((r) => r.id === id && r.relation === 'child' && r.alive && r.age < 18)
  if (c) c.kid ??= kidLife(c)
  return c
}

export function setKidSchool(s: GameState, id: string, school: KidSchool): Outcome | null {
  const c = s.family.find((r) => r.id === id)
  if (!c || c.relation !== 'child' || c.age < 5 || c.age >= 18 || kidLife(c).school === school || kidLife(c).custody === 'ex') return null
  return {
    text: `You moved ${c.firstName} to ${KID_SCHOOLS[school].label.toLowerCase()}${KID_SCHOOLS[school].cost ? ` (${fmtMoney(KID_SCHOOLS[school].cost)} a year)` : ''}.`,
    tone: 'neutral',
    closenessById: { [id]: school === 'boarding' ? -8 : 0 },
    apply: (g) => void (kidOf(g, id)!.kid!.school = school),
  }
}

export function setAllowance(s: GameState, id: string, amount: number): Outcome | null {
  const c = s.family.find((r) => r.id === id)
  if (!c || c.relation !== 'child' || c.age < 5 || c.age >= 18 || kidLife(c).allowance === amount || !ALLOWANCES.includes(amount)) return null
  const more = amount > kidLife(c).allowance
  return {
    text: amount ? `${c.firstName}'s allowance is now ${fmtMoney(amount)} a week.` : `You stopped ${c.firstName}'s allowance.`,
    tone: 'neutral',
    closenessById: { [id]: more ? 5 : -6 },
    apply: (g) => {
      const k = kidOf(g, id)!.kid!
      k.allowance = amount
      k.spoiled = clamp(k.spoiled + (more ? 5 : -5))
    },
  }
}

export function helpHomework(s: GameState, rng: Rng, id: string): Outcome | null {
  const c = s.family.find((r) => r.id === id)
  if (!c || c.relation !== 'child' || c.age < 6 || c.age >= 18) return null
  const good = rng.chance(0.4 + s.stats.smarts / 200)
  return {
    text: good ? `You helped ${c.firstName} with homework. It finally clicked for them.` : `You tried to help ${c.firstName} with math and got it all wrong.`,
    tone: good ? 'good' : 'neutral',
    closenessById: { [id]: good ? 5 : 2 },
    apply: (g) => void (kidOf(g, id)!.kid!.grades = clamp(kidOf(g, id)!.kid!.grades + (good ? 8 : 1))),
  }
}

export function ground(s: GameState, id: string): Outcome | null {
  const c = s.family.find((r) => r.id === id)
  if (!c || c.relation !== 'child' || c.age < 8 || c.age >= 18) return null
  return {
    text: `You grounded ${c.firstName} for two weeks.`,
    tone: 'neutral',
    closenessById: { [id]: -6 },
    apply: (g) => {
      const k = kidOf(g, id)!.kid!
      k.spoiled = clamp(k.spoiled - 10)
      k.grades = clamp(k.grades + 2)
    },
  }
}

/** What paying for a kid's whole degree costs: the real price of the school they got into. Null when there's nothing to pay. */
export function collegeBill(s: GameState, c: Relative): number | null {
  if (c.relation !== 'child' || !c.alive || c.age < 18 || c.age > 22 || s.flags[`college_paid_${c.id}`]) return null
  const recruit = s.youth?.kids.find((k) => k.personId === c.id)?.y.college
  // Recruits at real programs are on athletic scholarships already.
  if (recruit && recruit.tier !== 'small') return null
  // Kids grown before colleges were real have no school on file: the old flat price.
  if (!c.college) return 120_000
  const inf = infoOf(c.college)
  const years = /community/i.test(c.college) ? 2 : 4
  return Math.round((stickerFor(s, inf) * years) / 1000) * 1000
}

export function payForCollege(s: GameState, id: string): Outcome | null {
  const c = s.family.find((r) => r.id === id)
  const cost = c ? collegeBill(s, c) : null
  if (!c || cost === null || s.money < cost) return null
  return {
    text: `You paid for ${c.firstName}'s college${c.college ? ` at ${c.college}` : ''} (${fmtMoney(cost)}). They graduate debt-free.`,
    tone: 'good',
    money: -cost,
    stats: { happiness: 6 },
    closenessById: { [id]: 15 },
    flags: { [`college_paid_${id}`]: true },
    apply: (g) => remember(g, id, 'You paid for my college', 4),
  }
}

// ---------- Weddings and divorce ----------

export interface Support {
  personId: string
  name: string
  kind: 'alimony' | 'child_support'
  /** Positive comes to you; negative you pay. */
  yearly: number
  yearsLeft: number
}

export const supportOf = (s: GameState): Support[] => s.support ?? []

/** Alimony and child support moving each year. Positive is money in. */
export function supportTick(s: GameState): number {
  let total = 0
  for (const x of supportOf(s)) {
    total += x.yearly
    x.yearsLeft -= 1
  }
  if (s.support) s.support = s.support.filter((x) => x.yearsLeft > 0)
  return total
}

/** You earn this much a year, roughly, for alimony math. */
const yourIncome = (s: GameState) => (s.job?.salary ?? 0) + (s.athlete?.contract?.salary ?? 0) + s.businesses.reduce((sum, b) => sum + Math.max(0, b.ownerPay), 0)

/** Starts the divorce popups. Called when either of you files. */
export function beginDivorce(g: GameState, ex: Relative, later = false) {
  g.flags.divorcing = ex.id
  g.flags.divorce_years = g.character.age - (ex.since ?? g.character.age)
  if (later) g.scheduled.push({ eventId: 'divorce_terms', atAge: g.character.age })
}

function settleDivorce(g: GameState, share: number, alimonyShare: number) {
  const ex = g.family.find((r) => r.id === g.flags.divorcing)
  if (!ex) return
  const prenup = !!g.flags[`prenup_${ex.id}`]
  const cash = Math.max(0, g.money)
  // Without a prenup, they also get part of what you built together.
  const assets = prenup ? 0 : Math.max(0, netWorth(g) - cash) * 0.15 * share * 2
  const take = Math.round(cash * (prenup ? Math.min(share, 0.1) : share) + assets)
  g.money -= take
  const years = Number(g.flags.divorce_years) || 0
  const gap = yourIncome(g) - (ex.income ?? 0)
  const support = g.support ?? []
  if (gap > 0 && years >= 3 && !prenup) support.push({ personId: ex.id, name: ex.firstName, kind: 'alimony', yearly: -Math.round(gap * alimonyShare), yearsLeft: Math.min(12, Math.ceil(years / 2)) })
  else if (gap < 0 && years >= 3) support.push({ personId: ex.id, name: ex.firstName, kind: 'alimony', yearly: Math.round(-gap * 0.2), yearsLeft: Math.min(12, Math.ceil(years / 2)) })
  g.support = support
  addLog(g, take ? `${ex.firstName} got ${fmtMoney(take)} in the divorce.${prenup ? ' Your prenup protected the rest.' : ''}` : `You split up without fighting over money.`, take ? 'bad' : 'neutral')
}

function custody(g: GameState, who: 'you' | 'shared' | 'ex') {
  const ex = g.family.find((r) => r.id === g.flags.divorcing)
  for (const c of kids(g)) {
    c.kid = { ...kidLife(c), custody: who }
    if (who !== 'you' && ex) {
      const pay = Math.round(Math.max(8_000, yourIncome(g) * (who === 'ex' ? 0.12 : 0.05)))
      ;(g.support ??= []).push({ personId: ex.id, name: ex.firstName, kind: 'child_support', yearly: -pay, yearsLeft: 18 - c.age })
    }
  }
  delete g.flags.divorcing
  delete g.flags.divorce_years
}

/** With kids, custody comes next; without, the divorce is done. */
function afterSettle(s: GameState, o: Outcome): Outcome {
  if (kids(s).length) return { ...o, next: 'custody_battle' }
  return { ...o, apply: (g) => { o.apply?.(g); custody(g, 'you') } }
}

// ---------- Yearly ----------

/** Kids grow up and get personalities; grown kids have kids of their own; the old need care. */
export function familyTick(s: GameState, rng: Rng) {
  for (const c of people(s, 'child')) {
    if (c.age >= 3 && !c.trait) c.trait = rng.pick(Object.keys(TRAITS) as Trait[])
    if (c.age < 18 && c.age >= 5) {
      const k = (c.kid ??= kidLife(c))
      // Grades follow the school, your attention and the luck of the draw.
      k.grades = clamp(k.grades + (60 + KID_SCHOOLS[k.school].grades + (c.closeness - 50) / 5 - k.spoiled / 10 - k.grades) * 0.3 + rng.int(-6, 6))
      if (k.custody === 'ex') c.closeness = clamp(c.closeness - rng.int(1, 4))
      if (rng.chance(0.25)) s.scheduled.push({ eventId: 'kid_asks', atAge: s.character.age })
    }
    if (c.age === 18) {
      c.drive ??= driveAt18(c)
      delete c.kid
    }
    // Grown kids start families. Their children are your grandchildren.
    if (c.age >= 24 && c.age <= 42 && rng.chance(0.12)) {
      const g = createPerson(s, rng, 'grandchild', { age: 0, lastName: c.lastName, closeness: rng.int(55, 85) })
      g.parentId = c.id
      addLog(s, `${c.firstName} had a baby! Say hello to your grandchild, ${g.firstName}.`, 'good')
      s.stats.happiness = clamp(s.stats.happiness + 8)
    }
  }
}

function setCare(g: GameState, id: string, care: Care, memory: string, weight: number) {
  const p = g.family.find((r) => r.id === id)
  if (!p) return
  p.care = care
  remember(g, id, memory, weight)
}

// ---------- Events ----------

const kidFocus = (min: number, max: number) => (s: GameState, rng: Rng) => {
  const list = kids(s).filter((c) => c.age >= min && c.age <= max && kidLife(c).custody !== 'ex')
  return list.length ? rng.pick(list).id : undefined
}
const hasKid = (min: number, max: number) => (s: GameState) => kids(s).some((c) => c.age >= min && c.age <= max && kidLife(c).custody !== 'ex')
const focused = (s: GameState) => s.family.find((r) => r.id === s.flags.focus)
const kidName = (s: GameState) => focused(s)?.firstName ?? 'Your kid'
const spoil = (id: string, d: number) => (g: GameState) => {
  const c = kidOf(g, id)
  if (c) c.kid!.spoiled = clamp(c.kid!.spoiled + d)
}
const hobby = (id: string, h: string) => (g: GameState) => {
  const c = kidOf(g, id)
  if (c && !c.kid!.hobbies.includes(h)) c.kid!.hobbies.push(h)
}

/** What a kid this age might ask for. Depends on the kid's id so the text and the choices agree. */
function askFor(s: GameState): { what: string; cost: number; hobby?: string } {
  const c = focused(s)
  const age = c?.age ?? 8
  const seed = [...(c?.id ?? 'x')].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) + s.character.age
  const options =
    age < 10
      ? [{ what: 'a puppy', cost: 1_500 }, { what: 'piano lessons', cost: 2_000, hobby: 'piano' }, { what: 'soccer camp', cost: 800, hobby: 'soccer' }, { what: 'a huge birthday party', cost: 1_200 }, { what: 'a video game console', cost: 500, hobby: 'gaming' }]
      : age < 16
        ? [{ what: 'a phone', cost: 900 }, { what: 'coding camp', cost: 2_500, hobby: 'coding' }, { what: 'guitar lessons', cost: 1_800, hobby: 'guitar' }, { what: 'designer sneakers', cost: 400 }, { what: 'a school trip to Europe', cost: 4_000 }, { what: 'travel soccer', cost: 3_000, hobby: 'soccer' }]
        : [{ what: 'a car', cost: 18_000 }, { what: 'concert tickets', cost: 600 }, { what: 'SAT tutoring', cost: 2_000 }, { what: 'a spring break trip', cost: 2_500 }, { what: 'a new laptop', cost: 1_500 }]
  return options[seed % options.length]
}

export const FAMILY_EVENTS: GameEvent[] = [
  {
    id: 'kid_asks',
    scheduledOnly: true,
    when: hasKid(5, 17),
    focus: kidFocus(5, 17),
    text: (s) => `${kidName(s)} (${focused(s)?.age}) begs you for ${askFor(s).what}. It would cost ${fmtMoney(askFor(s).cost)}.`,
    choices: [
      {
        label: 'Say yes',
        resolve: (s) => {
          const a = askFor(s)
          const id = s.flags.focus as string
          return { text: `You got ${kidName(s)} ${a.what}. They were over the moon.`, tone: 'good', money: -a.cost, closenessById: { [id]: 8 }, apply: (g) => { spoil(id, 6)(g); if (a.hobby) hobby(id, a.hobby)(g) } }
        },
      },
      {
        label: 'Make them earn it with chores',
        resolve: (s, rng) => {
          const a = askFor(s)
          const id = s.flags.focus as string
          return rng.chance(0.6)
            ? { text: `${kidName(s)} did chores for months and earned ${a.what}. You're proud.`, tone: 'good', money: -a.cost, closenessById: { [id]: 4 }, apply: (g) => { spoil(id, -6)(g); if (a.hobby) hobby(id, a.hobby)(g) } }
            : { text: `${kidName(s)} gave up on the chores after a week.`, tone: 'neutral', closenessById: { [id]: -1 } }
        },
      },
      { label: 'Say no', resolve: (s) => ({ text: `You told ${kidName(s)} no. Cue the slammed door.`, tone: 'neutral', closenessById: { [s.flags.focus as string]: -6 }, apply: spoil(s.flags.focus as string, -4) }) },
    ],
  },
  {
    id: 'kid_tantrum',
    minAge: 18,
    cooldown: 3,
    when: hasKid(2, 5),
    focus: kidFocus(2, 5),
    text: (s) => `${kidName(s)} is throwing a screaming tantrum in the middle of the grocery store.`,
    choices: [
      { label: 'Stay calm and wait it out', resolve: (s) => ({ text: 'You waited calmly. The tantrum passed and you both survived.', tone: 'good', closenessById: { [s.flags.focus as string]: 2 } }) },
      { label: 'Give them candy to stop', resolve: (s) => ({ text: 'The candy worked instantly. You may regret this.', tone: 'neutral', closenessById: { [s.flags.focus as string]: 3 }, apply: spoil(s.flags.focus as string, 8) }) },
      { label: 'Leave the cart and go home', resolve: () => ({ text: 'You abandoned the cart and carried them out.', tone: 'neutral', stats: { happiness: -3 } }) },
    ],
  },
  {
    id: 'kid_report_card',
    minAge: 18,
    cooldown: 2,
    when: hasKid(6, 17),
    focus: kidFocus(6, 17),
    text: (s) => {
      const g = kidLife(focused(s)!).grades
      return `${kidName(s)} brought home a report card full of ${g >= 75 ? "A's" : g >= 55 ? "B's and C's" : "D's and F's"}.`
    },
    choices: [
      { label: 'Praise them', resolve: (s) => ({ text: `You told ${kidName(s)} how proud you are.`, tone: 'good', closenessById: { [s.flags.focus as string]: 5 } }) },
      { label: 'Hire a tutor ($2,000)', resolve: (s) => ({ text: `You hired a tutor for ${kidName(s)}.`, tone: 'neutral', money: -2_000, apply: (g) => void (kidOf(g, s.flags.focus as string)!.kid!.grades = clamp(kidOf(g, s.flags.focus as string)!.kid!.grades + 10)) }) },
      { label: 'Take away their phone', resolve: (s) => ({ text: `You took ${kidName(s)}'s phone until the grades come up.`, tone: 'neutral', closenessById: { [s.flags.focus as string]: -6 }, apply: (g) => { const k = kidOf(g, s.flags.focus as string)!.kid!; k.grades = clamp(k.grades + 5); k.spoiled = clamp(k.spoiled - 5) } }) },
    ],
  },
  {
    id: 'kid_trouble',
    minAge: 18,
    cooldown: 3,
    when: hasKid(13, 17),
    focus: kidFocus(13, 17),
    text: (s) => `The police brought ${kidName(s)} home at 2 a.m. They were caught ${['drinking at a party', 'sneaking into a closed pool', 'spray-painting a bridge', 'joyriding in a friend\'s car'][(focused(s)?.age ?? 0) % 4]}.`,
    choices: [
      { label: 'Ground them for a month', resolve: (s) => ({ text: 'You grounded them. They hate you this week.', tone: 'neutral', closenessById: { [s.flags.focus as string]: -8 }, apply: spoil(s.flags.focus as string, -10) }) },
      { label: 'Have a long, honest talk', resolve: (s, rng) => (rng.chance(0.6) ? { text: 'You talked until sunrise. Something got through.', tone: 'good', closenessById: { [s.flags.focus as string]: 8 } } : { text: 'They rolled their eyes through the whole talk.', tone: 'neutral' }) },
      { label: 'Laugh it off', resolve: (s) => ({ text: 'You laughed it off. They think you are the cool parent.', tone: 'neutral', closenessById: { [s.flags.focus as string]: 5 }, apply: spoil(s.flags.focus as string, 12) }) },
    ],
  },
  {
    id: 'kid_bullied',
    minAge: 18,
    cooldown: 4,
    when: hasKid(6, 15),
    focus: kidFocus(6, 15),
    text: (s) => `${kidName(s)} came home crying. Kids at school are bullying them.`,
    choices: [
      { label: 'Call the principal', resolve: (s) => ({ text: 'The school stepped in and the bullying stopped.', tone: 'good', closenessById: { [s.flags.focus as string]: 6 } }) },
      { label: 'Teach them to stand up for themselves', resolve: (s, rng) => (rng.chance(0.6) ? { text: `${kidName(s)} stood up to the bully. It worked.`, tone: 'good', closenessById: { [s.flags.focus as string]: 6 } } : { text: `${kidName(s)} got into a fight and was suspended.`, tone: 'bad', closenessById: { [s.flags.focus as string]: -3 } }) },
      { label: 'Switch schools', resolve: (s) => ({ text: `You moved ${kidName(s)} to a new school.`, tone: 'neutral', apply: (g) => void (kidOf(g, s.flags.focus as string)!.kid!.school = 'private') }) },
    ],
  },
  {
    id: 'kid_talent',
    minAge: 18,
    cooldown: 6,
    when: hasKid(6, 16),
    focus: kidFocus(6, 16),
    text: (s) => `${kidName(s)}'s teacher says they have a real gift for ${focused(s)?.trait === 'athletic' ? 'sports' : focused(s)?.trait === 'nerdy' ? 'science' : focused(s)?.trait === 'artsy' ? 'art' : 'music'}.`,
    choices: [
      { label: 'Pay for serious training ($5,000)', resolve: (s) => ({ text: `You signed ${kidName(s)} up for serious training. They light up every time they go.`, tone: 'good', money: -5_000, closenessById: { [s.flags.focus as string]: 8 }, apply: hobby(s.flags.focus as string, 'training') }) },
      { label: 'Let them figure it out', resolve: () => ({ text: 'You let them explore at their own pace.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'adult_kid_money',
    minAge: 40,
    cooldown: 5,
    when: (s) => people(s, 'child').some((c) => c.age >= 20) && s.money >= 10_000,
    focus: (s, rng) => rng.pick(people(s, 'child').filter((c) => c.age >= 20)).id,
    text: (s) => `${kidName(s)} wants ${fmtMoney(Math.min(100_000, Math.round(s.money * 0.1)))} for a down payment on a house.`,
    choices: [
      { label: 'Give it to them', resolve: (s) => ({ text: `You helped ${kidName(s)} buy their first home.`, tone: 'good', money: -Math.min(100_000, Math.round(s.money * 0.1)), closenessById: { [s.flags.focus as string]: 12 } }) },
      { label: 'Lend it, to be paid back', resolve: (s) => ({ text: `You lent ${kidName(s)} the money.`, tone: 'neutral', money: -Math.min(100_000, Math.round(s.money * 0.1)), closenessById: { [s.flags.focus as string]: 5 }, flags: { [`lent_${s.flags.focus}`]: Math.min(100_000, Math.round(s.money * 0.1)) } }) },
      { label: 'Tell them to save up', resolve: (s) => ({ text: `You told ${kidName(s)} to save like you did.`, tone: 'neutral', closenessById: { [s.flags.focus as string]: -8 } }) },
    ],
  },
  {
    id: 'kid_moves_back',
    minAge: 40,
    cooldown: 10,
    weight: 0.6,
    when: (s) => people(s, 'child').some((c) => c.age >= 22 && c.age <= 35) && s.home.kind !== 'parents',
    focus: (s, rng) => rng.pick(people(s, 'child').filter((c) => c.age >= 22 && c.age <= 35)).id,
    text: (s) => `${kidName(s)} lost ${focused(s) ? hisHer(focused(s)!) : 'their'} job and asks to move back home for a while.`,
    choices: [
      { label: 'Of course', resolve: (s) => ({ text: `${kidName(s)} moved back into their old room.`, tone: 'good', money: -5_000, closenessById: { [s.flags.focus as string]: 10 } }) },
      { label: 'One year, and they pay rent', resolve: (s) => ({ text: 'You set ground rules. It worked out.', tone: 'neutral', closenessById: { [s.flags.focus as string]: 3 } }) },
      { label: "Say no, it's time to grow up", resolve: (s) => ({ text: `You said no. ${kidName(s)} was hurt.`, tone: 'bad', closenessById: { [s.flags.focus as string]: -15 } }) },
    ],
  },
  {
    id: 'grandkid_visit',
    minAge: 45,
    cooldown: 2,
    when: (s) => people(s, 'grandchild').length > 0,
    focus: (s, rng) => rng.pick(people(s, 'grandchild')).id,
    text: (s) => `Your grandchild ${kidName(s)} is coming over for the weekend.`,
    choices: [
      { label: 'Spoil them rotten', resolve: (s) => ({ text: `You fed ${kidName(s)} ice cream for breakfast. Best weekend ever.`, tone: 'good', money: -300, stats: { happiness: 6 }, closenessById: { [s.flags.focus as string]: 10 } }) },
      { label: 'Teach them something', resolve: (s) => ({ text: `You taught ${kidName(s)} to fish. They want to come back next weekend.`, tone: 'good', stats: { happiness: 5 }, closenessById: { [s.flags.focus as string]: 7 } }) },
      { label: "Say you're too tired", resolve: (s) => ({ text: 'You canceled the visit.', tone: 'neutral', closenessById: { [s.flags.focus as string]: -6 } }) },
    ],
  },

  // ---------- Weddings ----------
  {
    id: 'prenup_talk',
    scheduledOnly: true,
    when: (s) => people(s, 'spouse').length > 0,
    text: (s) => `You're engaged to ${people(s, 'spouse')[0].firstName}! You have ${fmtMoney(netWorth(s))} to your name. Ask for a prenup?`,
    choices: [
      {
        label: 'Ask for a prenup',
        resolve: (s, rng) => {
          const p = people(s, 'spouse')[0]
          return rng.chance(0.7 + (p.closeness - 60) / 200)
            ? { text: `${p.firstName} signed the prenup. It stung a little.`, tone: 'neutral', closenessById: { [p.id]: -5 }, flags: { [`prenup_${p.id}`]: true }, next: 'wedding' }
            : { text: `${p.firstName} was hurt you'd even ask, but agreed in the end.`, tone: 'bad', closenessById: { [p.id]: -15 }, flags: { [`prenup_${p.id}`]: true }, next: 'wedding' }
        },
      },
      { label: "Trust each other, no prenup", resolve: (s) => ({ text: 'You decided you don\'t need a prenup.', tone: 'good', closenessById: { [people(s, 'spouse')[0].id]: 4 }, next: 'wedding' }) },
    ],
  },
  {
    id: 'in_laws',
    minAge: 20,
    cooldown: 5,
    when: (s) => people(s, 'spouse').length > 0,
    text: (s) => `${people(s, 'spouse')[0].firstName}'s mother keeps criticizing your cooking, your job and your house.`,
    choices: [
      { label: 'Kill her with kindness', resolve: () => ({ text: 'You smiled through it all. She softened, a little.', tone: 'good', closeness: { spouse: 3 } }) },
      { label: 'Tell her off', resolve: () => ({ text: 'You told her exactly what you think. Thanksgiving will be tense.', tone: 'bad', stats: { happiness: 3 }, closeness: { spouse: -8 } }) },
      { label: 'Ask your spouse to deal with it', resolve: (_s, rng) => (rng.chance(0.6) ? { text: 'Your spouse had a word with her. Things got better.', tone: 'good', closeness: { spouse: 2 } } : { text: 'Your spouse took their mother\'s side.', tone: 'bad', closeness: { spouse: -10 } }) },
    ],
  },
  {
    id: 'anniversary',
    minAge: 21,
    cooldown: 5,
    when: (s) => people(s, 'spouse').some((p) => s.character.age - (p.since ?? s.character.age) >= 5),
    text: (s) => `It's your ${s.character.age - (people(s, 'spouse')[0].since ?? s.character.age)}th wedding anniversary with ${people(s, 'spouse')[0].firstName}.`,
    choices: [
      { label: 'Plan a big trip ($8,000)', resolve: () => ({ text: 'You flew to Italy. It felt like the honeymoon all over again.', tone: 'good', money: -8_000, stats: { happiness: 8 }, closeness: { spouse: 12 } }) },
      { label: 'Cook a nice dinner at home', resolve: () => ({ text: 'You cooked their favorite meal. Sweet and simple.', tone: 'good', money: -100, closeness: { spouse: 6 } }) },
      { label: 'Forget it entirely', resolve: () => ({ text: 'You forgot your anniversary. Oops.', tone: 'bad', closeness: { spouse: -15 } }) },
    ],
  },

  // ---------- Divorce ----------
  {
    id: 'divorce_terms',
    scheduledOnly: true,
    when: (s) => !!s.flags.divorcing,
    text: (s) => {
      const ex = s.family.find((r) => r.id === s.flags.divorcing)
      const prenup = ex && s.flags[`prenup_${ex.id}`]
      return `Your divorce from ${ex?.firstName ?? 'your spouse'} is being finalized after ${yearsText(Number(s.flags.divorce_years) || 0)} of marriage. ${prenup ? 'You have a prenup.' : 'There is no prenup, so they want half.'} How do you handle it?`
    },
    choices: [
      { label: 'Split things fairly', resolve: (s) => afterSettle(s, { text: '', tone: 'neutral', apply: (g) => settleDivorce(g, 0.5, 0.3) }) },
      {
        label: 'Hire a shark lawyer and fight ($60,000)',
        resolve: (s, rng) =>
          afterSettle(
            s,
            rng.chance(0.5 + (s.flags[`prenup_${s.flags.divorcing}`] ? 0.2 : 0))
              ? { text: 'Your lawyer tore their case apart.', tone: 'good', money: -60_000, apply: (g) => settleDivorce(g, 0.25, 0.15) }
              : { text: 'The judge was not impressed with your tactics.', tone: 'bad', money: -60_000, apply: (g) => settleDivorce(g, 0.6, 0.4) },
          ),
      },
      { label: 'Give them what they want', resolve: (s) => afterSettle(s, { text: 'You let them have what they asked for. At least it was quick.', tone: 'neutral', closenessById: { [s.flags.divorcing as string]: 20 }, closeness: { child: 5 }, apply: (g) => settleDivorce(g, 0.6, 0.35) }) },
    ],
  },
  {
    id: 'custody_battle',
    scheduledOnly: true,
    text: (s) => `Who will ${kids(s).length > 1 ? 'the kids' : kids(s)[0]?.firstName ?? 'your child'} live with?`,
    choices: [
      {
        label: 'Fight for full custody',
        resolve: (s, rng) => {
          const odds = 0.4 + (people(s, 'child').reduce((sum, c) => sum + c.closeness, 0) / Math.max(1, people(s, 'child').length) - 50) / 150
          return rng.chance(odds)
            ? { text: 'The judge gave you full custody.', tone: 'good', money: -20_000, closeness: { child: 5 }, apply: (g) => custody(g, 'you') }
            : { text: 'The judge gave your ex custody. You get every other weekend.', tone: 'bad', money: -20_000, stats: { happiness: -12 }, apply: (g) => custody(g, 'ex') }
        },
      },
      { label: 'Share custody', resolve: () => ({ text: 'You agreed to share custody, week on, week off.', tone: 'neutral', apply: (g) => custody(g, 'shared') }) },
      { label: 'Let them live with your ex', resolve: () => ({ text: 'The kids will live with your ex.', tone: 'bad', closeness: { child: -10 }, apply: (g) => custody(g, 'ex') }) },
    ],
  },

  // ---------- Family drama ----------
  {
    id: 'sibling_rivalry',
    minAge: 8,
    cooldown: 5,
    when: (s) => people(s, 'sibling').length > 0,
    focus: (s, rng) => rng.pick(people(s, 'sibling')).id,
    text: (s) => `${kidName(s)} has been bragging that they're the favorite and you're the family disappointment.`,
    choices: [
      { label: 'Laugh it off', resolve: (s) => ({ text: `You laughed. ${kidName(s)} looked annoyed it didn't work.`, tone: 'good', closenessById: { [s.flags.focus as string]: 2 } }) },
      { label: 'Fire back', resolve: (s) => ({ text: `You and ${kidName(s)} had a screaming match at dinner.`, tone: 'bad', closenessById: { [s.flags.focus as string]: -12 } }) },
      { label: 'Talk it out', resolve: (s, rng) => (rng.chance(0.6) ? { text: `You and ${kidName(s)} talked it through. You're closer now.`, tone: 'good', closenessById: { [s.flags.focus as string]: 10 } } : { text: 'The talk went nowhere.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'will_dispute',
    minAge: 25,
    cooldown: 20,
    weight: 0.6,
    when: (s) => people(s, 'sibling').length > 0 && s.family.some((r) => !r.alive && (r.relation === 'mother' || r.relation === 'father')),
    focus: (s, rng) => rng.pick(people(s, 'sibling')).id,
    text: (s) => `${kidName(s)} is contesting your late parent's will. They say the house should have gone to them.`,
    choices: [
      { label: 'Split it with them', resolve: (s) => ({ text: `You split the inheritance with ${kidName(s)}.`, tone: 'neutral', money: -15_000, closenessById: { [s.flags.focus as string]: 10 } }) },
      { label: 'Fight it in court', resolve: (s, rng) => (rng.chance(0.55) ? { text: 'The court upheld the will. You won, but lost a sibling.', tone: 'neutral', money: -8_000, closenessById: { [s.flags.focus as string]: -30 } } : { text: `The court sided with ${kidName(s)}.`, tone: 'bad', money: -30_000, closenessById: { [s.flags.focus as string]: -20 } }) },
      { label: 'Give them everything', resolve: (s) => ({ text: `You let ${kidName(s)} have it. Family matters more.`, tone: 'good', money: -25_000, closenessById: { [s.flags.focus as string]: 15 } }) },
    ],
  },
  {
    id: 'parent_needs_care',
    minAge: 35,
    cooldown: 8,
    when: (s) => people(s, 'mother', 'father').some((p) => p.age >= 75 && !p.care),
    focus: (s, rng) => rng.pick(people(s, 'mother', 'father').filter((p) => p.age >= 75 && !p.care)).id,
    text: (s) => `${kidName(s)} can't live alone anymore. What do you do?`,
    choices: [
      { label: 'Move them in with you', resolve: (s) => ({ text: `${kidName(s)} moved in. It's a lot, but you're glad they're close.`, tone: 'good', stats: { happiness: -3 }, closenessById: { [s.flags.focus as string]: 15 }, closeness: { spouse: -4 }, apply: (g) => setCare(g, s.flags.focus as string, 'with_you', 'You took me in', 2.5) }) },
      { label: 'A good care home ($60,000/yr)', resolve: (s) => ({ text: `You found ${kidName(s)} a lovely care home. It costs $60,000 a year; you can change this from the Family tab.`, tone: 'good', closenessById: { [s.flags.focus as string]: 5 }, apply: (g) => setCare(g, s.flags.focus as string, 'home', 'You found me a good home', 1) }) },
      { label: 'Leave it to your siblings', resolve: (s) => ({ text: 'You left it to the rest of the family.', tone: 'bad', closenessById: { [s.flags.focus as string]: -15 }, closeness: { sibling: -10 }, apply: (g) => remember(g, s.flags.focus as string, 'You left me to the others', -3) }) },
    ],
  },
  {
    id: 'family_reunion',
    minAge: 10,
    cooldown: 6,
    when: (s) => people(s, 'sibling', 'aunt_uncle', 'grandparent', 'child').length >= 2,
    text: () => 'The whole family is getting together for a reunion.',
    choices: [
      { label: 'Go and have fun', resolve: () => ({ text: 'You had a great time catching up with everyone.', tone: 'good', stats: { happiness: 5 }, closeness: { sibling: 5, aunt_uncle: 5, grandparent: 5, child: 3 } }) },
      { label: 'Bring up old drama', resolve: () => ({ text: 'You brought up who ruined Christmas in 2031. Chaos.', tone: 'bad', closeness: { sibling: -6, aunt_uncle: -4 } }) },
      { label: 'Skip it', resolve: () => ({ text: 'You skipped the reunion.', tone: 'neutral', closeness: { sibling: -2, grandparent: -3 } }) },
    ],
  },
  {
    id: 'black_sheep',
    minAge: 20,
    cooldown: 10,
    weight: 0.5,
    when: (s) => people(s, 'sibling', 'aunt_uncle').length > 0 && s.money >= 5_000,
    focus: (s, rng) => rng.pick(people(s, 'sibling', 'aunt_uncle')).id,
    text: (s) => `${kidName(s)} got arrested and calls you from jail for bail money ($5,000).`,
    choices: [
      { label: 'Bail them out', resolve: (s) => ({ text: `You bailed ${kidName(s)} out. Again.`, tone: 'neutral', money: -5_000, closenessById: { [s.flags.focus as string]: 10 }, apply: (g) => remember(g, s.flags.focus as string, 'You bailed me out of jail', 2) }) },
      { label: 'Let them sit there', resolve: (s) => ({ text: `You let ${kidName(s)} spend the night. Maybe they'll learn.`, tone: 'neutral', closenessById: { [s.flags.focus as string]: -10 }, apply: (g) => remember(g, s.flags.focus as string, 'You left me in jail', -2) }) },
    ],
  },
]

export type FamilyAction =
  | { type: 'kid_school'; personId: string; school: KidSchool }
  | { type: 'kid_allowance'; personId: string; amount: number }
  | { type: 'kid_homework'; personId: string }
  | { type: 'kid_ground'; personId: string }
  | { type: 'kid_college'; personId: string }

export function familyAction(s: GameState, rng: Rng, a: FamilyAction): Outcome | null {
  switch (a.type) {
    case 'kid_school':
      return setKidSchool(s, a.personId, a.school)
    case 'kid_allowance':
      return setAllowance(s, a.personId, a.amount)
    case 'kid_homework':
      return helpHomework(s, rng, a.personId)
    case 'kid_ground':
      return ground(s, a.personId)
    case 'kid_college':
      return payForCollege(s, a.personId)
  }
}

export const familyKey = (a: FamilyAction): string | null => (a.type === 'kid_homework' || a.type === 'kid_ground' ? `${a.type}:${a.personId}` : null)

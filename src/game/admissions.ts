// College admissions: a real application season. Build a list of real schools, pick early decision, early action or
// regular decision, write the essay (or pay someone to help), visit and interview, then wait for decision day.
// Acceptances come with a financial aid package, and you choose where to go.
import { IVY, SCHOOLS, fullName, sameSchool, schoolInfo, type SchoolInfo } from './collegedata'
import { mail } from './inbox'
import { netWorth } from './money'
import { cityOf } from './places'
import type { Rng } from './rng'
import type { CollegeTier, GameState, GradProgram, Outcome, Relative } from './types'
import { GRAD_PROGRAMS } from './school'
import { newGradLife } from './gradschool'
import { COLLEGES as PROGRAMS, commitProblem, signOffer } from './youth'
import { addLog, clamp, fmtMoney, people } from './util'

export type Round = 'ed' | 'ea' | 'rd'
export type AppStatus = 'draft' | 'submitted' | 'accepted' | 'deferred' | 'waitlisted' | 'rejected' | 'withdrawn' | 'rescinded'
export type EssayHelp = 'self' | 'coach' | 'consultant' | 'boutique'

export interface Aid {
  sticker: number
  /** Need-based grants. */
  grant: number
  /** Merit scholarship. */
  merit: number
  /** A full athletic scholarship covers it all. */
  athletic: boolean
  /** What you'd pay a year. */
  net: number
}

export interface Application {
  school: string
  round: Round
  status: AppStatus
  visited?: boolean
  /** 0-100 alumni interview. */
  interview?: number
  /** Letter of continued interest, for the waitlist. */
  loci?: boolean
  aid?: Aid
  /** Graduate school: the program you're applying to. */
  program?: GradProgram
}

export interface AppSeason {
  /** Your age when the season opened. */
  age: number
  /** Applying to transfer from the college you're at. */
  transfer?: boolean
  /** Applying to graduate programs. */
  grad?: boolean
  list: Application[]
  /** 0-100 essay quality. */
  essay?: number
  help?: EssayHelp
  /** The early round has gone out (results came back right away, in December). */
  earlyDone?: boolean
  /** Regular decisions arrive at this age (the next Age Up). */
  regularDue?: number
  /** An early decision acceptance: binding. */
  bound?: string
  /** Gifts to schools while applying: the development office notices. */
  gifts?: Record<string, number>
  closed?: boolean
}

/** Kids' college plans, set by you while they're in high school. */
export interface KidCollegePlan {
  dream?: string
  help?: EssayHelp
  gifts?: Record<string, number>
}

export const MAX_APPS = 20
export const MAX_EARLY_ACTION = 6
export const ROUND_LABELS: Record<Round, string> = { ed: 'Early decision (binding)', ea: 'Early action', rd: 'Regular decision' }
export const STATUS_LABELS: Record<AppStatus, string> = {
  draft: 'Not sent yet',
  submitted: 'Waiting to hear',
  accepted: 'Accepted',
  deferred: 'Deferred to regular',
  waitlisted: 'Waitlisted',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
  rescinded: 'Offer rescinded',
}
export const ESSAY_HELP: Record<EssayHelp, { label: string; cost: number; boost: number; strategy: number; blurb: string }> = {
  self: { label: 'Write it yourself', cost: 0, boost: 0, strategy: 0, blurb: 'Free. Good if you can write.' },
  coach: { label: 'Hire an essay coach', cost: 2_500, boost: 14, strategy: 0.05, blurb: 'A few sessions on your personal statement.' },
  consultant: { label: 'Hire an admissions consultant', cost: 25_000, boost: 24, strategy: 0.15, blurb: 'Essays, school list, interview prep and strategy.' },
  boutique: { label: 'Hire a boutique Ivy counselor', cost: 150_000, boost: 32, strategy: 0.3, blurb: 'The firms that start with rich families in ninth grade.' },
}
export const GIFTS = [250_000, 1_000_000, 5_000_000, 25_000_000, 100_000_000]
export const VISIT_COST = 1_500

const logit = (p: number) => Math.log(p / (1 - p))
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))
const fclamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
const clampZ = (z: number) => Math.max(-3, Math.min(1.5, z))
const round500 = (n: number) => Math.round(n / 500) * 500
const hash = (str: string) => {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619)
  return h >>> 0
}

/** A school the catalog doesn't know, like a local community college. */
function fallback(name: string): SchoolInfo {
  const c = /community|online|global|governors|southern new hampshire/i.test(name)
  return { name, aka: [], rate: c ? 100 : 65, tuition: c ? 4_000 : 25_000, outState: c ? 4_000 : 38_000, sat: c ? 0 : 1150, where: '', country: 'us', private: false }
}
export const infoOf = (name: string) => schoolInfo(name) ?? fallback(name)

/** Schools that take under a fifth of applicants count as elite for jobs and grad schools. */
export const tierOfSchool = (name: string): CollegeTier => (infoOf(name).rate < 20 ? 'elite' : 'state')

const INTL: Record<string, number> = { gb: 42_000, ca: 38_000, au: 32_000 }
const home = (s: GameState, inf: SchoolInfo) => {
  const c = cityOf(s)
  return inf.country === c.country && (inf.country !== 'us' || inf.where === c.state || !inf.where)
}
const foreign = (s: GameState, inf: SchoolInfo) => inf.country !== cityOf(s).country

/** Sticker tuition for you: in-state or out-of-state at a public school, the international rate abroad. */
export function stickerFor(s: GameState, inf: SchoolInfo) {
  if (inf.private) return inf.tuition
  if (home(s, inf)) return inf.tuition
  if (inf.country === 'us') return inf.outState ?? inf.tuition
  return foreign(s, inf) ? (INTL[inf.country] ?? inf.tuition) : inf.tuition
}

// ---------- Family money, for financial aid ----------

const INCOMES = [22_000, 38_000, 55_000, 75_000, 95_000, 130_000, 180_000, 260_000, 450_000, 900_000]

/** Household income and assets that financial aid offices look at. Independent once you're 24, married or on your own. */
export function familyMeans(s: GameState): { income: number; assets: number; independent: boolean } {
  const c = s.character
  const parents = people(s, 'mother', 'father', 'guardian')
  const independent = c.age >= 24 || people(s, 'spouse').length > 0 || parents.length === 0
  const own = Math.max(0, netWorth(s))
  if (independent) return { income: (s.job?.salary ?? 0) + (people(s, 'spouse')[0]?.income ?? 0), assets: own, independent }
  let income = INCOMES[hash(`${c.firstName}${c.lastName}${c.birthYear}`) % INCOMES.length]
  if (s.flags.private_school) income = Math.max(income, 180_000)
  const anc = s.legacy?.ancestors?.[s.legacy.ancestors.length - 1]
  const family = anc ? Math.max(0, anc.netWorth) : 0
  if (family) income = Math.max(income, family * 0.03)
  return { income, assets: own + family * 0.1 + income * 1.5, independent }
}

/** What the family is expected to pay a year (a rough federal methodology). */
export const familyShare = (s: GameState) => {
  const m = familyMeans(s)
  return Math.round(Math.max(0, (m.income - 75_000) * 0.22) + m.assets * 0.05)
}

// ---------- Your profile ----------

const ed = (s: GameState) => s.education
/** Open seasons only. */
export const seasonOf = (s: GameState): AppSeason | undefined => (ed(s).apps && !ed(s).apps!.closed ? ed(s).apps : undefined)

function gradesFor(s: GameState) {
  const e = ed(s)
  // Adults coming back to school are judged on what they can do now.
  return s.character.age >= 20 && !e.stage ? Math.max(e.grades, s.stats.smarts - 10) : e.grades
}
const gradeNeed = (rate: number) => 55 + 40 * (1 - rate / 100) ** 2

/** Your athletic recruitment at a school: a scholarship offer, or a coach who wants you on the roster. */
function athleteHook(s: GameState, school: string): 'recruit' | 'coach' | undefined {
  const a = s.athlete
  const y = a?.youth
  if (!a || !y || a.stage === 'retired') return undefined
  if ((a.stage === 'pro' && a.sport !== 'chess') || a.stage === 'amateur') return undefined
  if ((y.college && sameSchool(y.college.name, school)) || y.offers?.some((o) => sameSchool(o.school, school))) return 'recruit'
  const key = a.sport === 'chess' ? 'chess' : (a.sport as keyof typeof PROGRAMS)
  const list = PROGRAMS[key]
  if (!list) return undefined
  const good = a.sport === 'chess' ? (a.cw?.c ?? 0) >= 2100 : y.stars >= 3
  return good && Object.values(list).some((names) => names.some((n) => sameSchool(n, school))) ? 'coach' : undefined
}

/** A parent or grandparent went there. */
export const isLegacy = (s: GameState, school: string) => (s.legacy?.ancestors ?? []).some((a) => sameSchool(a.school, school))

function giftBoost(rate: number, gift: number) {
  if (!gift) return 0
  const unit = rate < 10 ? 1_000_000 : rate < 30 ? 300_000 : 100_000
  return fclamp(Math.log10(gift / unit) * 1.2 + 0.6, 0, 4)
}

function activities(s: GameState) {
  const e = ed(s)
  const y = s.athlete?.youth
  const athlete = !!y && (y.stars >= 3 || y.awards.some((a) => /All-State|All-American|Player of the Year/.test(a)) || y.trophies.length > 0)
  return Math.min(
    1.4,
    Math.min(3, e.clubs?.length ?? 0) * 0.15 +
      (s.flags.class_president ? 0.35 : 0) +
      (s.flags.science_fair ? 0.3 : 0) +
      (e.honors?.includes('valedictorian') ? 0.3 : 0) +
      (athlete ? 0.3 : 0) +
      (s.renown.fame >= 30 ? 0.3 : 0) +
      Math.min(2, e.internships ?? 0) * 0.15,
  )
}

export interface Odds {
  p: number
  /** What helps and what hurts, for the screen. */
  notes: string[]
}

// ---------- Graduate school ----------

/** How a program's admit rate compares with the school's undergrad rate, and its ceiling. */
const GRAD_RATE: Record<GradProgram, { mult: number; min: number; max: number }> = {
  law: { mult: 2.6, min: 6, max: 60 },
  medicine: { mult: 0.9, min: 2, max: 35 },
  mba: { mult: 3, min: 8, max: 70 },
  masters: { mult: 5, min: 12, max: 90 },
  phd: { mult: 2.2, min: 5, max: 50 },
  dentistry: { mult: 1.6, min: 4, max: 40 },
  pharmacy: { mult: 4, min: 10, max: 80 },
  veterinary: { mult: 1.5, min: 4, max: 30 },
  physical_therapy: { mult: 3, min: 8, max: 50 },
}
export const gradRate = (school: string, p: GradProgram) => {
  const r = GRAD_RATE[p]
  return Math.max(r.min, Math.min(r.max, infoOf(school).rate * r.mult))
}
const EXAM: Record<GradProgram, string> = { law: 'LSAT', medicine: 'MCAT', mba: 'GMAT', masters: 'GRE', phd: 'GRE', dentistry: 'DAT', pharmacy: 'PCAT', veterinary: 'GRE', physical_therapy: 'GRE' }
export const examFor = (p: GradProgram) => EXAM[p]

/** Undergrad majors a program requires, and whether you have the degree already. */
export function programProblem(s: GameState, p: GradProgram): string | null {
  const prog = GRAD_PROGRAMS[p]
  if (ed(s).degrees.includes(prog.degree)) return 'You already have this degree.'
  if (prog.majors && !prog.majors.some((m) => (ed(s).majors ?? (ed(s).major ? [ed(s).major!] : [])).includes(m))) return `Needs a ${prog.majors.join(' or ').replace(/_/g, ' ')} major.`
  return null
}

function gradOdds(s: GameState, school: string, p: GradProgram, season?: AppSeason): Odds {
  const inf = infoOf(school)
  const prog = GRAD_PROGRAMS[p]
  const rate = gradRate(school, p) / 100
  const notes: string[] = []
  const e = ed(s)
  const basis = e.grades * 0.6 + s.stats.smarts * 0.4
  const need = prog.minGrades + 25 * (1 - rate) ** 2
  const z = clampZ((basis - need) / 8)
  let x = logit(rate) + 0.6 + z
  if (z >= 0.6) notes.push(`Strong GPA and ${EXAM[p]}`)
  else if (z <= -1) notes.push(`GPA and ${EXAM[p]} below their usual`)
  if (e.college === 'elite') {
    x += 0.4
    notes.push('Elite undergrad')
  }
  x += Math.min(0.45, (e.internships ?? 0) * 0.15)
  if (p === 'phd' || p === 'masters') {
    if (s.flags.mentor) {
      x += 0.5
      notes.push('Research with a professor')
    }
    if (e.honors?.some((h) => h.includes('summa'))) x += 0.3
  }
  if (p === 'mba') {
    const yrs = s.job?.yearsInCareer ?? 0
    x += yrs ? Math.min(0.6, yrs * 0.15) : -0.4
    notes.push(yrs ? `${yrs} years of work experience` : 'No work experience')
  }
  const essay = season?.essay
  x += (((essay ?? 35) - 55) / 45) * 0.6 + (season?.help ? ESSAY_HELP[season.help].strategy : 0)
  if (essay === undefined) notes.push('No personal statement yet')
  const app = season?.list.find((a) => sameSchool(a.school, school) && a.program === p)
  if (app?.interview !== undefined) x += (app.interview - 50) / 100
  if (isLegacy(s, school)) {
    x += 0.5
    notes.push('Legacy')
  }
  const gift = season?.gifts?.[inf.name] ?? 0
  if (gift) {
    x += giftBoost(inf.rate, gift) * 0.6
    notes.push(`Donor (${fmtMoney(gift)})`)
  }
  if (s.renown.fame >= 60) x += 0.3
  if (s.flags.expelled) x -= 1
  return { p: Math.max(0.003, Math.min(0.97, sigmoid(x))), notes }
}

/** Your chance at a school in a round. */
export function oddsAt(s: GameState, school: string, round: Round = 'rd', season = seasonOf(s), program?: GradProgram): Odds {
  const prog = program ?? season?.list.find((a) => sameSchool(a.school, school))?.program
  if (prog) return gradOdds(s, school, prog, season)
  const inf = infoOf(school)
  const notes: string[] = []
  if (inf.rate >= 100) return { p: 1, notes: ['Open admission'] }
  const r = inf.rate / 100
  const e = ed(s)
  const transfer = !!season?.transfer || e.stage === 'university'
  let x = logit(Math.min(0.97, r)) + 0.6
  // Grades and test scores.
  const g = gradesFor(s)
  const gz = clampZ((g - gradeNeed(inf.rate)) / 9)
  if (inf.sat) {
    const sz = e.sat ? clampZ((e.sat - inf.sat) / 110) : s.character.age >= 21 || transfer ? 0 : -0.35
    x += 0.75 * gz + 0.55 * sz
    if (!e.sat && !transfer && s.character.age < 21) notes.push('No SAT score (test-optional, but it hurts)')
    else if (e.sat && e.sat >= inf.sat + 40) notes.push('SAT above their middle')
    else if (e.sat && e.sat < inf.sat - 100) notes.push('SAT well below their middle')
  } else x += 0.9 * Math.min(1, gz)
  if (gz >= 0.6) notes.push(transfer ? 'Strong college GPA' : 'Strong grades')
  else if (gz <= -1) notes.push('Grades below what they take')
  const selective = r < 0.3
  // Everything else on the application. Universities abroad mostly go on grades and exams.
  const abroad = inf.country !== 'us'
  const act = activities(s) * (abroad ? 0.3 : selective ? 1 : 0.5)
  x += act
  if (act >= 0.6) notes.push('Standout activities')
  const essay = season?.essay
  x += (((essay ?? 35) - 55) / 45) * (abroad ? 0.3 : selective ? 1 : 0.4)
  if (essay === undefined) notes.push('No essay written yet')
  else if (essay >= 80) notes.push('Great essay')
  x += season?.help ? ESSAY_HELP[season.help].strategy : 0
  const app = season?.list.find((a) => sameSchool(a.school, school))
  if (app?.interview !== undefined) {
    x += (app.interview - 50) / 100
    notes.push(app.interview >= 65 ? 'Great interview' : app.interview < 40 ? 'Rough interview' : 'Fine interview')
  }
  if (app?.visited || s.athlete?.youth?.visits?.some((v) => sameSchool(v, school))) {
    x += r >= 0.15 ? 0.3 : 0.05
    if (r >= 0.15) notes.push('Visited campus')
  }
  if (app?.loci) x += 0.2
  // Where you're from.
  if (!inf.private && inf.country === 'us' && cityOf(s).country === 'us' && r < 0.5) {
    x += home(s, inf) ? 0.45 : -0.35
    notes.push(home(s, inf) ? 'In-state' : 'Out-of-state')
  }
  if (foreign(s, inf)) {
    x -= 0.3
    notes.push('International applicant')
  }
  // Rounds.
  if (round === 'ed') {
    x += r < 0.4 ? 0.75 : 0.4
    notes.push('Early decision boost')
  } else if (round === 'ea') x += 0.25
  // Hooks.
  const hook = athleteHook(s, school)
  if (hook === 'recruit') {
    x += 4.5
    notes.push('Recruited athlete')
  } else if (hook === 'coach') {
    x += 1.5
    notes.push('The coach wants you')
  }
  if (isLegacy(s, school)) {
    x += inf.private || selective ? 1.2 : 0.3
    notes.push('Legacy')
  }
  const gift = season?.gifts?.[inf.name] ?? 0
  if (gift) {
    x += giftBoost(inf.rate, gift)
    notes.push(`Donor (${fmtMoney(gift)})`)
  }
  if (s.renown.fame >= 60) {
    x += selective ? 0.8 : 0.3
    notes.push('Famous applicant')
  }
  // Transfers and returning students.
  if (transfer) {
    x += r < 0.15 ? -1 : -0.2
    if (collegeOfName(s) === 'community' || e.degrees.includes('associate')) {
      x += !inf.private && home(s, inf) ? 1.2 : 0.5
      notes.push('Community college transfer')
    }
  } else if (e.degrees.includes('associate')) {
    x += 0.6
    notes.push("Associate's degree")
  }
  // Trouble.
  if (e.suspensions) x -= 0.35 * e.suspensions
  if (s.flags.expelled) {
    x -= 1
    notes.push('Expulsion on your record')
  }
  let p = sigmoid(x)
  const hooked = hook === 'recruit' || gift >= 5_000_000
  if (!hooked) p = Math.min(p, r < 0.1 ? 0.8 : 0.95)
  if (inf.rate >= 90 && g >= 35) p = Math.max(p, 0.6)
  // Coaches get their recruits in as long as the grades clear the athletic department's floor.
  if (hook === 'recruit') p = Math.max(p, g >= 55 ? 0.92 : 0.6)
  return { p: Math.max(0.003, Math.min(0.995, p)), notes }
}
const collegeOfName = (s: GameState) => ed(s).college

export const chanceLabel = (p: number) => (p >= 0.85 ? 'Safety' : p >= 0.55 ? 'Likely' : p >= 0.25 ? 'Target' : p >= 0.08 ? 'Reach' : 'Long shot')

// ---------- Financial aid ----------

/** What a school would charge you after need-based grants, merit money and any athletic scholarship. */
export function aidAt(s: GameState, school: string, program?: GradProgram): Aid {
  const inf = infoOf(school)
  if (program) return gradAid(s, school, program)
  const sticker = stickerFor(s, inf)
  const y = s.athlete?.youth
  const offer = y?.offers?.find((o) => sameSchool(o.school, school))
  const committed = y?.college && sameSchool(y.college.name, school)
  const full = (committed ? !!s.athlete?.scholarship : !!offer && (s.athlete?.sport === 'chess' || offer.tier !== 'small')) && !IVY.includes(inf.name)
  if (full) return { sticker, grant: 0, merit: 0, athletic: true, net: 0 }
  const m = familyMeans(s)
  const efc = familyShare(s)
  let grant = 0
  if (inf.country !== 'us' && !foreign(s, inf)) grant = 0
  else if (inf.private && inf.rate < 25) grant = Math.max(0, sticker - efc)
  else if (inf.private) grant = Math.max(0, sticker - efc) * 0.6
  else if (home(s, inf)) grant = m.income < 70_000 ? Math.min(sticker, 7_400 + (70_000 - m.income) * 0.12) : 0
  else grant = m.income < 60_000 ? 7_400 : 0
  if (foreign(s, inf) && inf.country === 'us' && !inf.private) grant = 0
  grant = Math.min(sticker, round500(grant))
  // Merit money goes to students well above a school's usual admit. The most selective schools give none.
  let merit = 0
  const e = ed(s)
  if (inf.rate >= 20 && inf.country === 'us') {
    const score = Math.max(e.sat && inf.sat ? (e.sat - inf.sat) / 100 : -9, (gradesFor(s) - gradeNeed(inf.rate)) / 8)
    if (score >= 0.8) merit = round500(Math.min(sticker - grant, sticker * fclamp(0.25 + (score - 0.8) * 0.4, 0.25, 1) * (inf.private ? 1 : 0.8)))
  }
  return { sticker, grant, merit, athletic: false, net: Math.max(0, Math.round((sticker - grant - merit) / 100) * 100) }
}

/** Grad school: PhDs are funded; law and MBA programs below the very top buy strong students with merit money. */
export function gradAid(s: GameState, school: string, p: GradProgram): Aid {
  const inf = infoOf(school)
  const base = GRAD_PROGRAMS[p].tuition || 0
  const sticker = Math.round((inf.country !== 'us' ? base * 0.5 : inf.private ? base * 1.25 : home(s, inf) ? base * 0.6 : base) / 500) * 500
  if (p === 'phd') return { sticker, grant: sticker, merit: 0, athletic: false, net: 0 }
  let merit = 0
  const basis = ed(s).grades * 0.6 + s.stats.smarts * 0.4
  const need = GRAD_PROGRAMS[p].minGrades + 25 * (1 - gradRate(school, p) / 100) ** 2
  if ((p === 'law' || p === 'mba') && inf.rate >= 15 && basis >= need + 6) merit = round500(sticker * (basis >= need + 14 ? 1 : 0.5))
  return { sticker, grant: 0, merit, athletic: false, net: Math.max(0, sticker - merit) }
}

export const aidText = (a: Aid) =>
  a.athletic
    ? 'full athletic scholarship'
    : a.net === 0
      ? 'full ride: grants cover tuition'
      : `${fmtMoney(a.net)}/yr after ${a.grant || a.merit ? [a.grant ? `${fmtMoney(a.grant)} in grants` : '', a.merit ? `${fmtMoney(a.merit)} merit` : ''].filter(Boolean).join(' and ') : 'no aid'}`

// ---------- The season ----------

/** Why you can't apply right now, or null. */
export function seasonProblem(s: GameState): string | null {
  const e = ed(s)
  const age = s.character.age
  if (e.stage === 'high') return age >= 17 ? null : 'Applications open in your senior year (age 17).'
  if (e.stage === 'university') {
    if (seasonKind(s) === 'grad') return null
    if (e.college === 'online') return 'Online students can enroll anywhere; transfers are for campus students.'
    if (e.degrees.includes('bachelor')) return 'Finish your degree here first.'
    return e.yearsInStage <= 2 ? null : 'Transfers are for first and second-year students. Seniors apply to grad school.'
  }
  if (e.stage) return 'Finish your current program first.'
  if (!e.degrees.includes('high_school')) return 'You need a high school diploma or GED.'
  if (age < 17) return 'Too young.'
  return null
}

/** What kind of applications you'd send now: to college, to transfer, or to grad school. */
export function seasonKind(s: GameState): 'college' | 'transfer' | 'grad' {
  const sea = seasonOf(s)
  if (sea) return sea.grad ? 'grad' : sea.transfer ? 'transfer' : 'college'
  const e = ed(s)
  if (e.stage === 'university') {
    const years = (e.college === 'community' ? 2 : e.college === 'online' ? 4 : 4) + (e.extraYear ?? 0)
    // Seniors at a four-year school apply to grad school.
    return e.college !== 'community' && !e.degrees.includes('bachelor') && e.yearsInStage >= years - 1 ? 'grad' : 'transfer'
  }
  return !e.stage && e.degrees.includes('bachelor') ? 'grad' : 'college'
}

function season(s: GameState): AppSeason {
  const e = ed(s)
  if (!seasonOf(s)) {
    const kind = seasonKind(s)
    e.apps = { age: s.character.age, transfer: kind === 'transfer' || undefined, grad: kind === 'grad' || undefined, list: [] }
  }
  return e.apps!
}

const findApp = (s: GameState, school: string) => seasonOf(s)?.list.find((a) => sameSchool(a.school, school))
export const waiting = (s: GameState) => !!seasonOf(s)?.regularDue

/** Every school you could apply to: your country first, then the rest. */
export function catalogFor(s: GameState): SchoolInfo[] {
  const c = cityOf(s).country
  return [...SCHOOLS].sort((a, b) => Number(b.country === c) - Number(a.country === c) || a.rate - b.rate)
}

export function addApp(s: GameState, school: string, round: Round = 'rd', program?: GradProgram): Outcome | null {
  const why = seasonProblem(s)
  if (why) return null
  const sea = seasonOf(s)
  const name = fullName(school)
  const grad = seasonKind(s) === 'grad'
  if (grad && (!program || programProblem(s, program))) return null
  if (!grad) program = undefined
  if (sea?.list.some((a) => sameSchool(a.school, name))) return null
  if ((sea?.list.length ?? 0) >= MAX_APPS) return null
  if (sea?.bound) return null
  if (!grad && sameSchool(ed(s).school, name) && ed(s).stage === 'university') return null
  return {
    text: `You added ${program ? `${GRAD_PROGRAMS[program].label} at ` : ''}${name} to your list.`,
    tone: 'neutral',
    apply: (g) => {
      const x = season(g)
      x.list.push({ school: name, round: x.transfer || x.grad || (x.earlyDone && round !== 'rd') ? 'rd' : round, status: 'draft', program })
    },
  }
}

export function removeApp(s: GameState, school: string): Outcome | null {
  const a = findApp(s, school)
  if (!a || a.status !== 'draft') return null
  return { text: `You took ${a.school} off your list.`, tone: 'neutral', apply: (g) => void (seasonOf(g)!.list = seasonOf(g)!.list.filter((x) => x !== findApp(g, school))) }
}

export function roundProblem(s: GameState, school: string, round: Round): string | null {
  const sea = seasonOf(s)
  const a = findApp(s, school)
  if (!sea || !a || a.status !== 'draft') return 'Already sent.'
  if (round === 'rd') return null
  if (sea.transfer) return 'Transfers apply in one round.'
  if (sea.grad) return 'Graduate programs have one round.'
  if (infoOf(a.school).country !== 'us') return 'Universities abroad have one deadline.'
  if (sea.earlyDone) return 'The early deadlines have passed.'
  if (round === 'ed' && sea.list.some((x) => x !== a && x.round === 'ed')) return 'Only one early decision school.'
  if (round === 'ea' && sea.list.filter((x) => x !== a && x.round === 'ea').length >= MAX_EARLY_ACTION) return `${MAX_EARLY_ACTION} early action schools at most.`
  return null
}

export function setRound(s: GameState, school: string, round: Round): Outcome | null {
  if (roundProblem(s, school, round)) return null
  return { text: `${findApp(s, school)!.school}: ${ROUND_LABELS[round].toLowerCase()}.`, tone: 'neutral', apply: (g) => void (findApp(g, school)!.round = round) }
}

/** Who pays: you, or your parents while you're a teen and they can afford it. */
function payer(s: GameState, cost: number): 'you' | 'parents' | null {
  if (!cost || s.money >= cost) return 'you'
  if (!familyMeans(s).independent && familyMeans(s).income >= cost * 4) return 'parents'
  return null
}

export function essayProblem(s: GameState, help: EssayHelp): string | null {
  const sea = seasonOf(s)
  if (seasonProblem(s)) return seasonProblem(s)
  if (sea?.help === help && help !== 'self') return 'Already working with them.'
  if (sea && sea.list.length && sea.list.every((a) => a.status !== 'draft')) return 'Every application is sent.'
  if (!payer(s, ESSAY_HELP[help].cost)) return `Costs ${fmtMoney(ESSAY_HELP[help].cost)}.`
  return null
}

export function writeEssay(s: GameState, rng: Rng, help: EssayHelp): Outcome | null {
  if (essayProblem(s, help)) return null
  const h = ESSAY_HELP[help]
  const who = payer(s, h.cost)
  const base = s.stats.smarts * 0.45 + rng.int(10, 45)
  const score = clamp(Math.round(base + h.boost))
  const best = Math.max(score, seasonOf(s)?.essay ?? 0)
  return {
    text:
      help === 'self'
        ? `You wrote your personal statement. ${score >= 80 ? 'It is genuinely moving.' : score >= 60 ? 'It is solid.' : 'It reads like a list of things you did.'}`
        : `${h.label.replace('Hire', 'You hired')}${who === 'parents' ? ' (your parents paid)' : ''}. ${score >= 85 ? 'Your essay is now the best thing an admissions officer will read this week.' : 'Your essay got a lot better.'}`,
    tone: score >= 60 ? 'good' : 'neutral',
    money: who === 'you' ? -h.cost : 0,
    apply: (g) => {
      const x = season(g)
      x.essay = best
      if (help !== 'self') x.help = help
    },
  }
}

export function visitProblem(s: GameState, school: string): string | null {
  const a = findApp(s, school)
  if (!a) return 'Add it to your list first.'
  if (a.visited) return 'Already visited.'
  const cost = home(s, infoOf(school)) ? 0 : VISIT_COST
  if (!payer(s, cost)) return `A trip costs ${fmtMoney(cost)}.`
  return null
}

export function visit(s: GameState, rng: Rng, school: string): Outcome | null {
  if (visitProblem(s, school)) return null
  const inf = infoOf(school)
  const cost = home(s, inf) ? 0 : VISIT_COST
  const loved = rng.chance(0.6)
  return {
    text: `You toured ${inf.name}${inf.rate >= 15 ? ' and signed in at admissions, so they know you came' : ''}. ${loved ? 'You could see yourself there.' : "It wasn't what you pictured."}`,
    tone: loved ? 'good' : 'neutral',
    money: payer(s, cost) === 'you' ? -cost : 0,
    stats: { happiness: loved ? 3 : 0 },
    apply: (g) => void (findApp(g, school)!.visited = true),
  }
}

export const interviews = (school: string) => infoOf(school).rate < 25 && infoOf(school).country === 'us'
export function interviewProblem(s: GameState, school: string): string | null {
  const a = findApp(s, school)
  if (!a) return 'Add it to your list first.'
  if (!interviews(school)) return 'They don’t interview.'
  if (a.interview !== undefined) return 'Already interviewed.'
  return null
}

export function interview(s: GameState, rng: Rng, school: string): Outcome | null {
  if (interviewProblem(s, school)) return null
  const prep = seasonOf(s)?.help && seasonOf(s)!.help !== 'self' && seasonOf(s)!.help !== 'coach' ? 15 : 0
  const score = clamp(Math.round(s.stats.smarts * 0.35 + (s.education.popularity ?? 40) * 0.25 + s.stats.happiness * 0.1 + prep + rng.int(0, 35)))
  return {
    text:
      score >= 65
        ? `Your alumni interview for ${infoOf(school).name} ran an hour over. The interviewer said they'd write you a strong report.`
        : score < 40
          ? `Your ${infoOf(school).name} interview was awkward. You blanked on why you want to go there.`
          : `Your ${infoOf(school).name} interview went fine.`,
    tone: score >= 65 ? 'good' : score < 40 ? 'bad' : 'neutral',
    apply: (g) => void (findApp(g, school)!.interview = score),
  }
}

export function donateProblem(s: GameState, school: string, amount: number): string | null {
  if (!findApp(s, school)) return 'Add it to your list first.'
  if (!GIFTS.includes(amount)) return 'Pick an amount.'
  if (s.money < amount) return `You need ${fmtMoney(amount)} in cash.`
  return null
}

/** A big gift while you (or your kid) apply: the development office flags the file. Not a guarantee. */
export function donate(s: GameState, school: string, amount: number): Outcome | null {
  if (donateProblem(s, school, amount)) return null
  const name = infoOf(school).name
  return {
    text:
      amount >= 25_000_000
        ? `You pledged ${fmtMoney(amount)} to ${name}. There's talk of a building with your name on it. The admissions dean sent a handwritten note.`
        : `You gave ${fmtMoney(amount)} to ${name}. The development office called to say thank you.`,
    tone: 'neutral',
    money: -amount,
    apply: (g) => {
      const x = season(g)
      x.gifts = { ...x.gifts, [name]: (x.gifts?.[name] ?? 0) + amount }
    },
  }
}

/** Send applications. Early ones come back right away (mid-December); regular ones at the next Age Up (late March). */
export function submitProblem(s: GameState, early: boolean): string | null {
  const sea = seasonOf(s)
  if (seasonProblem(s)) return seasonProblem(s)
  if (!sea?.list.length) return 'Add schools to your list first.'
  if (sea.regularDue) return 'Already sent. Decisions come at your next birthday.'
  if (early && sea.earlyDone) return 'The early round is over.'
  const drafts = sea.list.filter((a) => a.status === 'draft' && (early ? a.round !== 'rd' : true))
  if (!drafts.length) return early ? 'Mark schools early decision or early action first.' : 'Nothing left to send.'
  if (!early && sea.bound) return 'You are bound to your early decision school.'
  const fees = drafts.reduce((t, a) => t + appFee(s, a.school), 0)
  if (!payer(s, fees)) return `Application fees come to ${fmtMoney(fees)}.`
  return null
}

export const appFee = (s: GameState, school: string) => (familyMeans(s).income < 60_000 ? 0 : infoOf(school).private || infoOf(school).rate < 20 ? 90 : 70)

export function submit(s: GameState, rng: Rng, early: boolean): Outcome | null {
  if (submitProblem(s, early)) return null
  const sea = seasonOf(s)!
  const drafts = sea.list.filter((a) => a.status === 'draft' && (early ? a.round !== 'rd' : true))
  const fees = drafts.reduce((t, a) => t + appFee(s, a.school), 0)
  const who = payer(s, fees)
  if (!early) {
    return {
      text: `You sent ${drafts.length} application${drafts.length === 1 ? '' : 's'}${fees ? ` (${fmtMoney(fees)} in fees${who === 'parents' ? ', paid by your parents' : ''})` : ' (fee waivers)'}. Decisions arrive at your next birthday.`,
      tone: 'neutral',
      money: who === 'you' ? -fees : 0,
      apply: (g) => {
        const x = seasonOf(g)!
        for (const a of x.list) if (a.status === 'draft') a.status = 'submitted'
        x.regularDue = g.character.age + 1
        x.earlyDone = true
      },
    }
  }
  // Early round: decide now.
  const results: { school: string; status: AppStatus }[] = []
  for (const a of drafts) {
    const p = oddsAt(s, a.school, a.round, sea, a.program).p
    const u = rng.float(0, 1)
    results.push({ school: a.school, status: u < p ? 'accepted' : u < p + (1 - p) * (p > 0.04 ? 0.45 : 0.15) ? 'deferred' : 'rejected' })
  }
  const ed0 = results.find((r) => drafts.find((d) => d.school === r.school)!.round === 'ed' && r.status === 'accepted')
  const yes = results.filter((r) => r.status === 'accepted').map((r) => r.school)
  return {
    text: ed0
      ? `December 15th: you got into ${ed0.school} early decision! It's binding: your other applications are withdrawn.`
      : `Early results are in. ${yes.length ? `Accepted: ${yes.join(', ')}.` : 'No early acceptances.'} ${results.filter((r) => r.status === 'deferred').length ? `Deferred: ${results.filter((r) => r.status === 'deferred').map((r) => r.school).join(', ')}.` : ''}`.trim(),
    tone: yes.length ? 'good' : 'bad',
    stats: { happiness: ed0 ? 15 : yes.length ? 8 : -6 },
    money: who === 'you' ? -fees : 0,
    apply: (g) => {
      const x = seasonOf(g)!
      x.earlyDone = true
      for (const r of results) {
        const a = x.list.find((y) => y.school === r.school)!
        a.status = r.status
        if (r.status === 'accepted') a.aid = aidAt(g, a.school, a.program)
      }
      if (ed0) {
        x.bound = ed0.school
        for (const a of x.list) if (a.school !== ed0.school && a.status !== 'rejected') a.status = 'withdrawn'
      }
      for (const r of results)
        mail(
          g,
          `${r.school} Admissions`,
          r.status === 'accepted' ? 'Congratulations!' : r.status === 'deferred' ? 'Your early application' : 'Your application',
          r.status === 'accepted'
            ? `You've been admitted to the Class of ${g.character.birthYear + 22}. ${aidText(x.list.find((y) => y.school === r.school)!.aid!)}.`
            : r.status === 'deferred'
              ? "We've deferred your application to the regular round, where it will get a fresh look."
              : 'After careful review we are unable to offer you admission.',
          r.status === 'accepted' ? 'good' : r.status === 'deferred' ? 'neutral' : 'bad',
        )
    },
  }
}

export function lociProblem(s: GameState, school: string): string | null {
  const a = findApp(s, school)
  if (!a || a.status !== 'waitlisted') return 'Only for waitlists.'
  if (a.loci) return 'Already sent.'
  return null
}

export function sendLoci(s: GameState, school: string): Outcome | null {
  if (lociProblem(s, school)) return null
  return { text: `You wrote ${findApp(s, school)!.school} a letter: you'd come if they took you.`, tone: 'neutral', apply: (g) => void (findApp(g, school)!.loci = true) }
}

/** Decision day: every regular application and every deferral. */
function decideRegular(s: GameState, rng: Rng) {
  const sea = seasonOf(s)!
  const lines: string[] = []
  for (const a of sea.list) {
    if (a.status !== 'submitted' && a.status !== 'deferred') continue
    const deferred = a.status === 'deferred'
    const p = Math.max(0.002, oddsAt(s, a.school, 'rd', sea, a.program).p - (deferred ? 0.08 : 0))
    const u = rng.float(0, 1)
    const r = a.program ? gradRate(a.school, a.program) : infoOf(a.school).rate
    a.status = u < p ? 'accepted' : r < 40 && rng.chance(p > 0.05 ? 0.35 : 0.1) ? 'waitlisted' : 'rejected'
    if (a.status === 'accepted') a.aid = aidAt(s, a.school, a.program)
    lines.push(`${appName(a)}: ${STATUS_LABELS[a.status]}${a.aid && a.status === 'accepted' ? ` (${aidText(a.aid)})` : ''}`)
  }
  sea.regularDue = undefined
  const yes = sea.list.filter((a) => a.status === 'accepted')
  mail(s, 'Decision day', yes.length ? `You got into ${yes.length} school${yes.length === 1 ? '' : 's'}` : 'Decisions are in', lines.join('\n'), yes.length ? 'good' : 'bad')
  addLog(s, yes.length ? `Decision day: accepted at ${yes.map((a) => a.school).join(', ')}.` : 'Decision day: no acceptances this year.', yes.length ? 'good' : 'bad')
  s.stats.happiness = clamp(s.stats.happiness + (yes.some((a) => infoOf(a.school).rate < 15) ? 12 : yes.length ? 5 : -10))
}

export const appName = (a: Application) => (a.program ? `${GRAD_PROGRAMS[a.program].label}, ${a.school}` : a.school)

/** A short record of how the season went, kept on your transcript. */
export const closeSeason = (s: GameState, chosen?: string) => void (seasonOf(s) && record(s, chosen))
function record(s: GameState, chosen?: string) {
  const sea = ed(s).apps
  if (!sea) return
  const by = (st: AppStatus) => sea.list.filter((a) => a.status === st).map(appName)
  const parts = [
    by('accepted').length ? `accepted at ${by('accepted').join(', ')}` : '',
    by('waitlisted').length ? `waitlisted at ${by('waitlisted').join(', ')}` : '',
    by('rejected').length ? `rejected by ${by('rejected').join(', ')}` : '',
  ].filter(Boolean)
  if (parts.length) ed(s).admits = [...(ed(s).admits ?? []), `Age ${sea.age}${sea.transfer ? ' (transfer)' : sea.grad ? ' (grad school)' : ''}: ${parts.join('; ')}${chosen ? `. Chose ${chosen}` : ''}.`]
  sea.closed = true
}

/** Called at the top of every Age Up's school step. */
export function admissionsTick(s: GameState, rng: Rng) {
  const sea = seasonOf(s)
  if (!sea) return
  const age = s.character.age
  if (sea.regularDue && age >= sea.regularDue) {
    decideRegular(s, rng)
    // High school seniors decide after graduation; everyone else gets the decision now.
    if (ed(s).stage !== 'high' && accepted(s).concat(waitlisted(s)).length) s.scheduled.push({ eventId: sea.grad ? 'grad_decision' : 'college_decision', atAge: age })
  }
  if (!sea.regularDue && age > sea.age + 1) record(s)
}

/** Seniors who don't graduate lose their offers. */
export function rescind(s: GameState) {
  const sea = seasonOf(s)
  if (!sea) return
  const lost = sea.list.filter((a) => a.status === 'accepted' || a.status === 'waitlisted')
  for (const a of lost) a.status = 'rescinded'
  if (lost.length) mail(s, `${lost[0].school} Admissions`, 'Your offer of admission', 'Admission was conditional on graduating from high school. We have had to rescind our offer.', 'bad')
}

const RATE = (a: Application) => infoOf(a.school).rate
export const accepted = (s: GameState) => {
  const sea = seasonOf(s)
  if (!sea) return []
  const list = sea.list.filter((a) => a.status === 'accepted')
  return sea.bound ? list.filter((a) => a.school === sea.bound) : list.sort((a, b) => RATE(a) - RATE(b))
}
export const waitlisted = (s: GameState) => (seasonOf(s)?.list ?? []).filter((a) => a.status === 'waitlisted').sort((a, b) => RATE(a) - RATE(b))

/** Start a graduate program you got into. */
function startGrad(p: GradProgram, school: string, aid: Aid): Outcome {
  const prog = GRAD_PROGRAMS[p]
  return {
    text: `You accepted ${school}'s offer: ${prog.label}. ${p === 'phd' ? 'Tuition is waived and you get a stipend.' : aid.net ? `Tuition is ${fmtMoney(aid.net)} a year${aid.merit ? ` after a ${fmtMoney(aid.merit)} scholarship` : ''}.` : 'A full scholarship covers tuition.'}`,
    tone: 'good',
    stats: { happiness: 10 },
    apply: (g) => {
      const e = ed(g)
      if (e.stage) return void addLog(g, `Finish your current program before starting ${prog.label}.`, 'bad')
      record(g, `${prog.label} at ${school}`)
      e.gradProgram = p
      e.stage = 'grad_school'
      e.yearsInStage = 0
      e.clubs = []
      e.suspensions = 0
      e.grad = newGradLife(g, p, school, aid.net)
      e.tuitionPlan = aid.net === 0 ? 'scholarship' : g.money >= aid.net * prog.years ? 'self' : 'loans'
      if (aid.net) {
        if (e.tuitionPlan === 'self') {
          g.money -= aid.net
          g.lastYear.expenses += aid.net
        } else {
          const loan = g.loans.find((l) => l.kind === 'student')
          if (loan) loan.balance += aid.net
          else g.loans.push({ id: `loan${g.loans.length + 1}g${g.character.age}`, kind: 'student', balance: aid.net, rate: 0.05, payment: 0 })
        }
      }
    },
  }
}

/** Accept an offer of admission. A transfer moves you there; grad school starts; anyone else picks a major next. */
export function enroll(s: GameState, rng: Rng, school: string, program?: GradProgram): Outcome | null {
  const app = accepted(s).find((a) => sameSchool(a.school, school) && (!program || a.program === program))
  if (!app) return null
  const name = infoOf(app.school).name
  const aid = app.aid ?? aidAt(s, name, app.program)
  const tier = tierOfSchool(name)
  if (app.program) return startGrad(app.program, name, aid)
  if (ed(s).stage === 'university') {
    return {
      text: `You transferred to ${name}. Your credits came with you. ${aid.net ? `Tuition is ${fmtMoney(aid.net)} a year.` : 'Your aid covers tuition.'}`,
      tone: 'good',
      stats: { happiness: 8 },
      apply: (g) => {
        const e = ed(g)
        const a = g.athlete
        if (a?.youth?.college && !sameSchool(a.youth.college.name, name)) {
          addLog(g, `You left ${a.youth.college.name}'s team.`, 'neutral')
          delete a.youth.college
          a.scholarship = false
        }
        e.school = name
        e.college = tier
        e.tuition = aid.net
        e.tuitionPlan = aid.net === 0 ? 'scholarship' : e.tuitionPlan === 'scholarship' ? 'loans' : e.tuitionPlan
        record(g, name)
      },
    }
  }
  // An athletic offer at this school: sign it too.
  const y = s.athlete?.youth
  const offer = y?.offers?.find((o) => sameSchool(o.school, name))
  if (offer && !commitProblem(s, offer.school)) {
    const out = signOffer(s, rng, offer.school)
    if (out) {
      const inner = out.apply
      return {
        ...out,
        apply: (g) => {
          inner?.(g)
          g.flags.college_school = name
          g.flags.college_net = aidAt(g, name).net
          record(g, name)
        },
      }
    }
  }
  return {
    text: `You accepted ${name}'s offer of admission and sent your deposit! ${aid.athletic ? 'Your athletic scholarship covers tuition.' : aid.net ? `With aid, tuition comes to ${fmtMoney(aid.net)} a year.` : 'Your financial aid covers all of tuition.'}`,
    tone: 'good',
    stats: { happiness: 10 },
    apply: (g) => {
      // Going somewhere else means giving up a commitment to another program.
      const a = g.athlete
      if (a?.youth?.college && !sameSchool(a.youth.college.name, name)) {
        addLog(g, `You decommitted from ${a.youth.college.name}.`, 'neutral')
        delete a.youth.college
        a.scholarship = false
      }
      g.flags.college_offer = tier
      g.flags.college_school = name
      g.flags.college_net = aid.net
      record(g, name)
    },
    next: 'pick_major',
  }
}

/** Hold out for a waitlist: you might get in; if not you take your best other offer (or nothing). */
export function holdOut(s: GameState, rng: Rng, school: string): Outcome | null {
  const a = waitlisted(s).find((x) => sameSchool(x.school, school))
  if (!a) return null
  const p = Math.min(0.5, 0.08 + (a.loci ? 0.07 : 0) + oddsAt(s, a.school, 'rd').p * 0.6)
  if (rng.chance(p)) {
    const name = a.school
    return {
      text: `May 20th: ${name} called. You're off the waitlist!`,
      tone: 'good',
      stats: { happiness: 14 },
      apply: (g) => {
        const x = findApp(g, name)!
        x.status = 'accepted'
        x.aid = aidAt(g, name)
      },
      next: seasonOf(s)?.grad ? 'grad_decision' : 'college_decision',
    }
  }
  const fall = accepted(s)[0]
  return {
    text: `${a.school} never came off the waitlist.${fall ? ` You're going to ${fall.school}.` : ''}`,
    tone: 'bad',
    stats: { happiness: -6 },
    apply: (g) => void (findApp(g, a.school)!.status = 'rejected'),
    next: fall ? (seasonOf(s)?.grad ? 'grad_decision' : 'college_decision') : undefined,
  }
}

export const enrollLabel = (s: GameState, i: number) => {
  const a = accepted(s)[i]
  if (!a) return ''
  const aid = a.aid ?? aidAt(s, a.school, a.program)
  if (a.program) return `Start ${GRAD_PROGRAMS[a.program].label} at ${a.school} (${a.program === 'phd' ? 'funded, with a stipend' : aidText(aid)})`
  return `${ed(s).stage === 'university' ? 'Transfer to' : 'Enroll at'} ${a.school} (${seasonOf(s)?.bound === a.school ? 'early decision, ' : ''}${aidText(aid)})`
}

// ---------- Your kids ----------

const planOf = (c: Relative): KidCollegePlan => c.collegePlan ?? {}

export function kidPlanProblem(s: GameState, id: string): string | null {
  const c = s.family.find((r) => r.id === id && r.alive && r.relation === 'child')
  if (!c) return 'Not your kid.'
  if (c.age < 14 || c.age > 17) return 'For kids in high school.'
  if (c.kid?.custody === 'ex') return 'They live with your ex.'
  const recruit = s.youth?.kids.find((k) => k.personId === id)?.y.college
  if (recruit) return `Committed to ${fullName(recruit.name)} to play.`
  return null
}

export function kidCollege(s: GameState, a: { personId: string; dream?: string; help?: EssayHelp; gift?: { school: string; amount: number } }): Outcome | null {
  if (kidPlanProblem(s, a.personId)) return null
  const c = s.family.find((r) => r.id === a.personId)!
  if (a.dream !== undefined) {
    const dream = a.dream ? fullName(a.dream) : undefined
    return { text: dream ? `${c.firstName} has their heart set on ${dream}.` : `${c.firstName} will keep their options open.`, tone: 'neutral', apply: (g) => void (kidRef(g, c.id).collegePlan = { ...planOf(kidRef(g, c.id)), dream }) }
  }
  if (a.help) {
    const h = ESSAY_HELP[a.help]
    if (planOf(c).help === a.help || s.money < h.cost) return null
    return {
      text: `${h.label.replace('Hire', 'You hired')} for ${c.firstName}.`,
      tone: 'good',
      money: -h.cost,
      apply: (g) => void (kidRef(g, c.id).collegePlan = { ...planOf(kidRef(g, c.id)), help: a.help }),
    }
  }
  if (a.gift) {
    const name = fullName(a.gift.school)
    if (!GIFTS.includes(a.gift.amount) || s.money < a.gift.amount || !schoolInfo(name)) return null
    return {
      text: `You gave ${fmtMoney(a.gift.amount)} to ${name}. ${c.firstName}'s application will get a careful read.`,
      tone: 'neutral',
      money: -a.gift.amount,
      apply: (g) => {
        const k = kidRef(g, c.id)
        const p = planOf(k)
        k.collegePlan = { ...p, gifts: { ...p.gifts, [name]: (p.gifts?.[name] ?? 0) + a.gift!.amount } }
      },
    }
  }
  return null
}
const kidRef = (g: GameState, id: string) => g.family.find((r) => r.id === id)!

/** The schools your kid applies to: their dream, your old school, and reaches, targets and safeties by grades. */
function kidList(s: GameState, c: Relative, grades: number): string[] {
  const out = new Set<string>()
  const p = planOf(c)
  if (p.dream) out.add(p.dream)
  for (const g of Object.keys(p.gifts ?? {})) out.add(g)
  if (s.education.school && schoolInfo(s.education.school)) out.add(fullName(s.education.school))
  const c0 = cityOf(s).country
  const pool = SCHOOLS.filter((x) => x.country === c0 || x.rate < 10)
  const pick = (f: (x: SchoolInfo) => boolean, n: number) => {
    const list = pool.filter(f)
    for (let i = 0; i < n && list.length; i++) out.add(list[hash(`${c.id}${i}${list.length}`) % list.length].name)
  }
  pick((x) => x.rate < 10, grades >= 85 ? 3 : 1)
  pick((x) => x.rate >= 10 && x.rate < 40, 2)
  pick((x) => x.rate >= 40 && x.rate < 75, 2)
  pick((x) => x.rate >= 75 && (x.country !== 'us' || x.where === cityOf(s).state || x.private), 2)
  return [...out]
}

/** Your kid's chance at a school. */
export function kidOdds(s: GameState, c: Relative, school: string): number {
  const inf = infoOf(school)
  const r = inf.rate / 100
  const grades = c.kid?.grades ?? 60
  const p = planOf(c)
  let x = logit(Math.min(0.97, r)) + 0.8 + 1.3 * clampZ((grades - gradeNeed(inf.rate)) / 9)
  const essay = 50 + (p.help ? ESSAY_HELP[p.help].boost : 0)
  x += ((essay - 55) / 45) * (r < 0.3 ? 1 : 0.4) + (p.help ? ESSAY_HELP[p.help].strategy : 0)
  const legacy = sameSchool(s.education.school, school) || (s.legacy?.ancestors ?? []).some((a) => sameSchool(a.school, school))
  if (legacy) x += inf.private || r < 0.3 ? 1.2 : 0.3
  x += giftBoost(inf.rate, p.gifts?.[inf.name] ?? 0)
  if (s.renown.fame >= 60) x += r < 0.3 ? 0.8 : 0.3
  if (c.kid && c.kid.school !== 'public') x += 0.3
  const ks = s.youth?.kids.find((k) => k.personId === c.id)
  if (ks?.y.offers?.some((o) => sameSchool(o.school, school))) x += 4.5
  else if (ks && ks.y.stars >= 3) x += 0.4
  return Math.max(0.003, Math.min(0.99, sigmoid(x)))
}

/** Kids turning 18 hear back from colleges. Runs right after everyone ages up. */
export function kidCollegeTick(s: GameState, rng: Rng) {
  for (const c of people(s, 'child')) {
    if (c.age !== 18 || c.college || !c.kid || c.kid.custody === 'ex') continue
    const grades = c.kid.grades
    const ks = s.youth?.kids.find((k) => k.personId === c.id)
    if (ks?.y.college) {
      c.college = fullName(ks.y.college.name)
      continue
    }
    if (grades < 35) continue
    const list = kidList(s, c, grades)
    const yes = list.filter((school) => rng.chance(kidOdds(s, c, school)))
    const dream = planOf(c).dream
    const best = (dream && yes.find((x) => sameSchool(x, dream))) ?? [...yes].sort((a, b) => infoOf(a).rate - infoOf(b).rate)[0]
    c.college = best ?? `${cityOf(s).label.split(',')[0]} Community College`
    mail(
      s,
      c.firstName,
      best ? `I got into ${best}!` : 'College decisions',
      `${list.map((x) => `${x}: ${yes.includes(x) ? 'accepted' : 'rejected'}`).join('\n')}\n\n${best ? `${c.firstName} is going to ${best}.` : `${c.firstName} will start at community college.`}`,
      best ? 'good' : 'bad',
    )
    if (best) addLog(s, `${c.firstName} got into ${best}${dream && sameSchool(best, dream) ? ', their dream school' : ''}!`, 'good')
  }
}

// ---------- Actions ----------

export type AdmAction =
  | { type: 'adm_add'; school: string; round?: Round; program?: GradProgram }
  | { type: 'adm_remove'; school: string }
  | { type: 'adm_round'; school: string; round: Round }
  | { type: 'adm_essay'; help: EssayHelp }
  | { type: 'adm_visit'; school: string }
  | { type: 'adm_interview'; school: string }
  | { type: 'adm_donate'; school: string; amount: number }
  | { type: 'adm_submit'; early: boolean }
  | { type: 'adm_loci'; school: string }
  | { type: 'adm_enroll'; school: string; program?: GradProgram }
  | { type: 'kid_college_plan'; personId: string; dream?: string; help?: EssayHelp; gift?: { school: string; amount: number } }

export const ADM_TYPES: string[] = ['adm_add', 'adm_remove', 'adm_round', 'adm_essay', 'adm_visit', 'adm_interview', 'adm_donate', 'adm_submit', 'adm_loci', 'adm_enroll', 'kid_college_plan']

export function admAction(s: GameState, rng: Rng, a: AdmAction): Outcome | null {
  switch (a.type) {
    case 'adm_add':
      return addApp(s, a.school, a.round, a.program)
    case 'adm_remove':
      return removeApp(s, a.school)
    case 'adm_round':
      return setRound(s, a.school, a.round)
    case 'adm_essay':
      return writeEssay(s, rng, a.help)
    case 'adm_visit':
      return visit(s, rng, a.school)
    case 'adm_interview':
      return interview(s, rng, a.school)
    case 'adm_donate':
      return donate(s, a.school, a.amount)
    case 'adm_submit':
      return submit(s, rng, a.early)
    case 'adm_loci':
      return sendLoci(s, a.school)
    case 'adm_enroll':
      return enrollProblem(s) ? null : enroll(s, rng, a.school, a.program)
    case 'kid_college_plan':
      return kidCollege(s, a)
  }
}

/** Seniors still in high school choose after graduation; everyone else can accept right away. */
export const enrollProblem = (s: GameState) => (ed(s).stage === 'high' || (seasonOf(s)?.grad && ed(s).stage) ? 'You choose after you graduate.' : null)

/** Essays (self-written) once a year; early and regular submission once. */
export const admKey = (a: AdmAction): string | null => (a.type === 'adm_essay' && a.help === 'self' ? 'adm_essay_self' : null)

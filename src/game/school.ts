import { lawOn } from './laws'
import { classesTick, subjectLines } from './classes'
import { mail } from './inbox'
import type { Rng } from './rng'
import { trainSkill } from './showbiz'
import { askParents, mustAsk } from './parents'
import type { Club, CollegeTier, Degree, GameState, GradProgram, Major, Outcome, SchoolStage, TuitionPlan } from './types'
import { schoolFor, stableSchool } from './schoolnames'
import { admissionsTick, aidAt, aidText, closeSeason, oddsAt, rescind } from './admissions'
import { schoolInfo } from './collegedata'
import { gradYear } from './gradschool'
import { addLog, aOrAn, clamp, createPerson, fmtMoney, newId, people, spouseOrPartner } from './util'

export const MAJORS: Record<Major, string> = {
  computer_science: 'Computer Science',
  business: 'Business',
  biology: 'Biology',
  engineering: 'Engineering',
  arts: 'Fine Arts',
  education: 'Education',
  theater: 'Theater',
  music: 'Music',
  communications: 'Communications',
  political_science: 'Political Science',
  psychology: 'Psychology',
  kinesiology: 'Sports Science',
  nursing: 'Nursing',
  accounting: 'Accounting',
  economics: 'Economics',
  architecture: 'Architecture',
  journalism: 'Journalism',
  criminal_justice: 'Criminal Justice',
  aviation: 'Aviation',
  chemistry: 'Chemistry',
  mathematics: 'Mathematics',
  english: 'English',
  history: 'History',
}

/** Majors grouped by field, for picking one in two steps. */
export const FIELDS: { id: string; label: string; majors: Major[] }[] = [
  { id: 'stem', label: 'Science, tech and math', majors: ['computer_science', 'engineering', 'mathematics', 'chemistry', 'biology', 'aviation'] },
  { id: 'health', label: 'Health', majors: ['nursing', 'biology', 'kinesiology', 'psychology'] },
  { id: 'business', label: 'Business and money', majors: ['business', 'accounting', 'economics'] },
  { id: 'arts', label: 'Arts and media', majors: ['arts', 'theater', 'music', 'communications', 'journalism', 'architecture'] },
  { id: 'public', label: 'Public service and the humanities', majors: ['education', 'political_science', 'criminal_justice', 'english', 'history'] },
]

export const GRAD_PROGRAMS: Record<GradProgram, { label: string; years: number; tuition: number; degree: Degree; minGrades: number; majors?: Major[] }> = {
  law: { label: 'Law School', years: 3, tuition: 50_000, degree: 'law', minGrades: 60 },
  medicine: { label: 'Medical School', years: 4, tuition: 60_000, degree: 'medicine', minGrades: 70, majors: ['biology', 'chemistry', 'nursing'] },
  mba: { label: 'MBA', years: 2, tuition: 60_000, degree: 'mba', minGrades: 50 },
  masters: { label: "Master's program", years: 2, tuition: 30_000, degree: 'masters', minGrades: 50 },
  phd: { label: 'PhD program', years: 5, tuition: 0, degree: 'phd', minGrades: 75 },
  dentistry: { label: 'Dental School', years: 4, tuition: 65_000, degree: 'dentistry', minGrades: 70, majors: ['biology', 'chemistry'] },
  pharmacy: { label: 'Pharmacy School', years: 4, tuition: 50_000, degree: 'pharmacy', minGrades: 60, majors: ['biology', 'chemistry'] },
  veterinary: { label: 'Veterinary School', years: 4, tuition: 55_000, degree: 'veterinary', minGrades: 70, majors: ['biology', 'chemistry'] },
  physical_therapy: { label: 'Physical Therapy School', years: 3, tuition: 40_000, degree: 'physical_therapy', minGrades: 55, majors: ['kinesiology', 'biology'] },
}

export const STAGE_LABELS: Record<SchoolStage, string> = {
  elementary: 'Elementary School',
  middle: 'Middle School',
  high: 'High School',
  university: 'University',
  grad_school: 'Graduate School',
}

export const DEGREE_LABELS: Record<Degree, string> = {
  high_school: 'High school diploma',
  associate: "Associate's degree",
  bachelor: "Bachelor's degree",
  law: 'Law degree (JD)',
  medicine: 'Medical degree (MD)',
  mba: 'MBA',
  masters: "Master's degree",
  phd: 'PhD',
  dentistry: 'Dental degree (DDS)',
  pharmacy: 'Pharmacy degree (PharmD)',
  veterinary: 'Veterinary degree (DVM)',
  physical_therapy: 'Physical therapy degree (DPT)',
}

export const UNIVERSITY_YEARS = 4
export const UNIVERSITY_TUITION = 25_000
export const STUDENT_LOAN_RATE = 0.05

export const COLLEGES: Record<CollegeTier, { label: string; years: number; tuition: number; blurb: string }> = {
  community: { label: 'Community college', years: 2, tuition: 4_000, blurb: "Cheap, open to everyone. Earn an associate's degree, then transfer to a university." },
  state: { label: 'State university', years: 4, tuition: 25_000, blurb: 'A solid four-year degree.' },
  elite: { label: 'Elite university', years: 4, tuition: 62_000, blurb: 'Hard to get in and expensive. Employers love it.' },
  online: { label: 'Online university', years: 4, tuition: 9_000, blurb: 'Study at night and keep your job. Anyone can enroll; employers are less impressed.' },
}

/** Online college and a master's can be done part-time while you keep working. */
export const studyingPartTime = (s: GameState) => (s.education.stage === 'university' && collegeOf(s) === 'online') || (s.education.stage === 'grad_school' && s.education.gradProgram === 'masters')
export const collegeOf = (s: GameState): CollegeTier => s.education.college ?? 'state'
/** The name of the college you go to (or went to): the real name when the save has one. */
export const collegeName = (s: GameState) => s.education.school ?? (s.education.stage === 'university' ? stableSchool(s, collegeOf(s)) : COLLEGES[collegeOf(s)].label)
/** A chess player who turned pro still plays for their university: real college teams are full of titled pros. */
export const chessPro = (s: GameState) => s.athlete?.sport === 'chess' && s.athlete.stage === 'pro'
/** Tuition for the college you're at (or applying to). */
export const tuitionOf = (s: GameState, tier?: CollegeTier) => (tier ? COLLEGES[tier].tuition : (s.education.tuition ?? COLLEGES[collegeOf(s)].tuition))

export const CLUBS: Record<Club, { label: string; blurb: string }> = {
  drama: { label: 'Drama club', blurb: 'Acting practice, and a shot at the school play.' },
  choir: { label: 'Choir', blurb: 'Singing practice.' },
  band: { label: 'Band', blurb: 'Music practice.' },
  debate: { label: 'Debate team', blurb: 'Sharper mind, better college applications.' },
  robotics: { label: 'Robotics club', blurb: 'Smarts, and engineering schools notice.' },
  chess: { label: 'Chess club', blurb: 'Smarts.' },
  council: { label: 'Student council', blurb: 'Popularity and leadership.' },
  newspaper: { label: 'School newspaper', blurb: 'Writing and a nose for news.' },
  art: { label: 'Art club', blurb: 'Creativity and calm.' },
}
export const MAX_CLUBS = 3
export const CLUB_MIN_AGE = 9

export const inSchool = (s: GameState) => !!s.education.stage
const inK12 = (s: GameState) => s.education.stage === 'elementary' || s.education.stage === 'middle' || s.education.stage === 'high'
export const popularityOf = (s: GameState) => s.education.popularity ?? clamp(30 + s.stats.looks / 4)
const pop = (g: GameState, d: number) => void (g.education.popularity = clamp(popularityOf(g) + d))
/** GPA on a 4.0 scale. */
export const gpa = (grades: number) => Math.max(0, Math.min(4, Math.round(((grades - 45) / 12) * 10) / 10))

export const hasDegree = (s: GameState, d: Degree) => s.education.degrees.includes(d)
/** Majors you've finished a bachelor's in. */
export const heldMajors = (s: GameState): Major[] => s.education.majors ?? (hasDegree(s, 'bachelor') && s.education.major ? [s.education.major] : [])
export const hasMajor = (s: GameState, m: Major) => heldMajors(s).includes(m)

export function gradeLetter(g: number): string {
  return g >= 90 ? 'A' : g >= 80 ? 'B' : g >= 65 ? 'C' : g >= 50 ? 'D' : 'F'
}

function enroll(s: GameState, stage: SchoolStage, startGrades?: number) {
  const ed = s.education
  // Clubs and discipline records stay in middle and high school, but college is a fresh start.
  if (stage === 'university' || stage === 'grad_school' || stage === 'elementary') {
    ed.clubs = []
    ed.suspensions = 0
  }
  if (stage === 'high') ed.suspensions = 0
  ed.stage = stage
  ed.yearsInStage = 0
  if (startGrades !== undefined) ed.grades = clamp(startGrades)
}

/** Third strike and you're out. */
function suspend(g: GameState, why: string): string {
  const ed = g.education
  ed.suspensions = (ed.suspensions ?? 0) + 1
  if (ed.suspensions >= 3 && ed.stage) {
    const where = STAGE_LABELS[ed.stage].toLowerCase()
    expel(g)
    return `${why} It was your third strike: you were expelled from ${where}.`
  }
  ed.grades = clamp(ed.grades - 5)
  return `${why} You were suspended.`
}

function expel(g: GameState) {
  const ed = g.education
  const k12 = ed.stage === 'elementary' || ed.stage === 'middle' || ed.stage === 'high'
  g.flags.expelled = true
  if (k12 && g.character.age < 16) {
    // Kids get sent to another school instead of the street.
    ed.suspensions = 0
    ed.grades = clamp(ed.grades - 10)
    ed.clubs = []
    pop(g, -15)
    return
  }
  ed.stage = null
  ed.gradProgram = undefined
  ed.tuitionPlan = undefined
  ed.clubs = []
}

const HONORS: [number, string][] = [
  [93, 'summa cum laude'],
  [87, 'magna cum laude'],
  [80, 'cum laude'],
]
const honorFor = (grades: number) => HONORS.find(([g]) => grades >= g)?.[1]

/** End-of-year letter home. */
function reportCard(s: GameState) {
  const ed = s.education
  if (!ed.stage) return
  const lines = [
    `Grades: ${gradeLetter(ed.grades)} (GPA ${gpa(ed.grades).toFixed(1)})`,
    ...subjectLines(s),
    `Popularity: ${popularityOf(s)}/100`,
    ed.clubs?.length ? `Activities: ${ed.clubs.map((c) => CLUBS[c].label).join(', ')}` : 'Activities: none',
    ed.suspensions ? `Suspensions: ${ed.suspensions} (three means expulsion)` : null,
    s.athlete && (s.athlete.stage === 'school' || s.athlete.stage === 'college') && s.athlete.lastSeason ? `Sports: ${s.athlete.lastSeason}` : null,
  ].filter(Boolean)
  const from = ed.stage === 'university' || ed.stage === 'grad_school' ? 'Registrar' : `${STAGE_LABELS[ed.stage]} office`
  mail(s, from, ed.stage === 'university' || ed.stage === 'grad_school' ? 'Your transcript' : 'Report card', lines.join('\n'), ed.grades >= 80 ? 'good' : ed.grades < 50 ? 'bad' : 'neutral')
}

/** What clubs do for you each year. */
function clubsTick(s: GameState, rng: Rng) {
  for (const c of s.education.clubs ?? []) {
    if (c === 'drama') trainSkill(s, 'acting', rng.int(2, 4))
    else if (c === 'choir' || c === 'band') trainSkill(s, 'music', rng.int(2, 4))
    else if (c === 'debate' || c === 'robotics' || c === 'chess') s.stats.smarts = clamp(s.stats.smarts + rng.int(1, 2))
    else if (c === 'council') pop(s, 3)
    else if (c === 'newspaper') s.stats.smarts = clamp(s.stats.smarts + 1)
    else if (c === 'art') s.stats.happiness = clamp(s.stats.happiness + 2)
  }
  // Popular kids are good-looking and happy; too many clubs wears you out.
  const target = s.stats.looks * 0.5 + s.stats.happiness * 0.3 + (s.education.clubs?.length ?? 0) * 4
  pop(s, (target - popularityOf(s)) * 0.15 + rng.int(-3, 3))
  if ((s.education.clubs?.length ?? 0) >= MAX_CLUBS) s.education.grades = clamp(s.education.grades - 2)
}

/** Adds tuition to the student loan, creating it if needed. */
export function borrowForSchool(s: GameState, amount: number) {
  let loan = s.loans.find((l) => l.kind === 'student')
  if (!loan) {
    loan = { id: newId(s, 'loan'), kind: 'student', balance: 0, rate: STUDENT_LOAN_RATE, payment: 0 }
    s.loans.push(loan)
  }
  loan.balance += amount
}

/** Pays one year of tuition according to the chosen plan. */
function payTuition(s: GameState, amount: number) {
  const plan = s.education.tuitionPlan
  if (plan === 'parents' || plan === 'scholarship') return
  if (plan === 'self' && s.money >= amount) {
    s.money -= amount
    s.lastYear.expenses += amount
    return
  }
  borrowForSchool(s, amount)
}

/** Called once per Age Up, before events. May queue school events for this year. */
export function schoolTick(s: GameState, rng: Rng) {
  const age = s.character.age
  const ed = s.education
  // Decision day comes before graduation, so seniors know where they got in.
  admissionsTick(s, rng)

  if (ed.stage) {
    ed.yearsInStage += 1
    // Grades drift toward what your smarts can support, with some luck.
    const target = s.stats.smarts * 0.8 + s.stats.happiness * 0.2 + (s.flags.private_school && inK12(s) ? 8 : 0) + (lawOn(s, 'schools') && inK12(s) ? 4 : 0)
    ed.grades = clamp(ed.grades + (target - ed.grades) * 0.3 + rng.int(-6, 6))
    clubsTick(s, rng)
    classesTick(s, rng)
    reportCard(s)
  }

  // Compulsory school runs on age.
  if (age === 5 && !ed.stage) {
    enroll(s, 'elementary', s.stats.smarts)
    addLog(s, 'You started kindergarten.', 'neutral')
  } else if (age === 11 && ed.stage === 'elementary') {
    enroll(s, 'middle')
    addLog(s, `You started middle school with ${gradeLetter(ed.grades)} grades.`, 'neutral')
  } else if (age === 14 && ed.stage === 'middle') {
    enroll(s, 'high')
    addLog(s, 'You started high school.', 'neutral')
  } else if (age === 18 && ed.stage === 'high') {
    ed.stage = null
    if (ed.grades >= 35) {
      ed.degrees.push('high_school')
      const valedictorian = ed.grades >= 95
      if (valedictorian) (ed.honors ??= []).push('valedictorian')
      addLog(s, valedictorian ? 'You graduated from high school as valedictorian and gave the speech!' : `You graduated from high school with ${gradeLetter(ed.grades)} grades.`, 'good')
      ed.clubs = []
      s.stats.happiness = clamp(s.stats.happiness + 5)
      s.scheduled.push({ eventId: 'after_high_school', atAge: age })
    } else {
      addLog(s, 'Your grades were too low to graduate from high school. You can still earn a GED later.', 'bad')
      rescind(s)
      s.stats.happiness = clamp(s.stats.happiness - 8)
    }
  }

  if (ed.stage === 'university') {
    const col = COLLEGES[collegeOf(s)]
    // A redshirt year adds a fifth year.
    const years = col.years + (ed.extraYear ?? 0)
    if (ed.yearsInStage < years) payTuition(s, tuitionOf(s))
    if (ed.yearsInStage >= years) {
      ed.stage = null
      delete ed.extraYear
      delete ed.tuition
      ed.clubs = []
      ed.greek = undefined
      if (ed.grades >= 30) {
        const community = collegeOf(s) === 'community'
        const second = !community && hasDegree(s, 'bachelor')
        if (!community) ed.majors = [...new Set([...heldMajors(s), ...(ed.major ? [ed.major] : [])])]
        if (!second) ed.degrees.push(community ? 'associate' : 'bachelor')
        const honor = community ? undefined : honorFor(ed.grades)
        if (honor) (ed.honors ??= []).push(honor)
        addLog(
          s,
          community
            ? `You earned an associate's degree in ${MAJORS[ed.major ?? 'arts']}. You can transfer to a university to finish a bachelor's.`
            : `You graduated from ${col.label.toLowerCase()} with ${second ? 'a second bachelor’s, ' : 'a degree '}in ${MAJORS[ed.major ?? 'arts']}${honor ? `, ${honor}` : ''}!`,
          'good',
        )
        s.stats.happiness = clamp(s.stats.happiness + 10)
        // A theater or music degree is years of practice.
        if (!community && ed.major === 'theater') trainSkill(s, 'acting', 12)
        if (!community && ed.major === 'music') trainSkill(s, 'music', 12)
        if (!community && ed.major === 'kinesiology') s.stats.health = clamp(s.stats.health + 5)
      } else {
        addLog(s, 'You flunked out of university without a degree.', 'bad')
        rescind(s)
        s.stats.happiness = clamp(s.stats.happiness - 10)
      }
      ed.tuitionPlan = undefined
    }
  } else if (ed.stage === 'grad_school' && ed.gradProgram) {
    const prog = GRAD_PROGRAMS[ed.gradProgram]
    const g = ed.grad && !ed.grad.done && ed.grad.program === ed.gradProgram ? ed.grad : undefined
    const result = g ? gradYear(s, rng, g) : ed.yearsInStage >= prog.years ? 'done' : null
    if (result === null && ed.yearsInStage < (g ? 8 : prog.years)) payTuition(s, g ? g.tuition : prog.tuition)
    if (result === 'out') {
      if (!ed.degrees.includes('masters')) ed.degrees.push('masters')
      if (g) g.done = true
      ed.stage = null
      ed.gradProgram = undefined
      ed.tuitionPlan = undefined
    } else if (result === 'done') {
      ed.stage = null
      if (ed.grades >= 35 || g) {
        ed.degrees.push(prog.degree)
        if (g) g.done = true
        addLog(s, `You graduated from ${g ? `${g.school}: ` : ''}${prog.label}!`, 'good')
        s.stats.happiness = clamp(s.stats.happiness + 10)
      } else {
        addLog(s, `You failed out of ${prog.label}.`, 'bad')
        s.stats.happiness = clamp(s.stats.happiness - 10)
      }
      ed.gradProgram = undefined
      ed.tuitionPlan = undefined
    }
  }
}

// ---------- Player actions ----------

export const canApplyUniversity = (s: GameState) => s.character.age >= 18 && hasDegree(s, 'high_school') && !s.education.stage

/** Admission chance from grades (or smarts, for adults returning to school), test scores and everything else on the application. */
export function admissionChance(s: GameState, tier: CollegeTier = 'state'): number {
  if (tier === 'community' || tier === 'online') return 1
  const ed = s.education
  const basis = Math.max(ed.grades, s.stats.smarts - 10)
  const sat = ed.sat ? (ed.sat - 1050) / 20 : 0
  const extras =
    Math.min(3, ed.clubs?.length ?? 0) * 2 +
    (s.flags.class_president ? 5 : 0) +
    (ed.honors?.includes('valedictorian') ? 8 : 0) +
    (s.athlete?.scholarship ? 15 : 0) +
    (hasDegree(s, 'associate') ? 10 : 0) -
    (s.flags.expelled ? 10 : 0)
  const score = basis + sat + extras
  return tier === 'elite' ? Math.min(0.8, Math.max(0.01, (score - 78) / 45)) : Math.min(0.95, Math.max(0.1, (score - 20) / 60))
}

export function applyToUniversity(s: GameState, rng: Rng, tier: CollegeTier = 'state', school?: string): Outcome | null {
  if (!canApplyUniversity(s) || (tier === 'community' && (hasDegree(s, 'associate') || hasDegree(s, 'bachelor')))) return null
  const col = COLLEGES[tier]
  const name = school ?? schoolFor(s, tier)
  if (tier === 'community' || tier === 'online') {
    return {
      text: tier === 'online' ? `You enrolled online at ${name}. Classes are at night.` : `You signed up for classes at ${name}.`,
      tone: 'neutral',
      apply: (g) => {
        g.flags.college_offer = tier
        g.flags.college_school = name
      },
      next: 'pick_major',
    }
  }
  // A recruit who committed to a program gets in through athletics: no admissions gamble. Chess pros still play college chess.
  const recruit = s.athlete?.youth?.college
  if (recruit && (!school || school === recruit.name) && !hasDegree(s, 'bachelor') && ((s.athlete!.stage !== 'pro' && s.athlete!.stage !== 'retired') || chessPro(s))) {
    const full = !!s.athlete!.scholarship
    const chess = s.athlete!.sport === 'chess'
    return {
      text: `${recruit.name} admitted you as a recruited ${chess ? 'chess player' : 'athlete'}${full ? `, on a full ${chess ? 'chess' : 'athletic'} scholarship` : ''}!`,
      tone: 'good',
      stats: { happiness: 10 },
      apply: (g) => {
        g.flags.college_offer = tier
        g.flags.college_school = recruit.name
        mail(g, `${recruit.name} Athletics`, 'Welcome to the team', `Your admission as a recruited athlete is confirmed.${full ? ' Your scholarship covers tuition, room and board.' : ''}`, 'good')
      },
      next: 'pick_major',
    }
  }
  const known = !!schoolInfo(name)
  const aid = known ? aidAt(s, name) : undefined
  return rng.chance(known ? oddsAt(s, name, 'rd').p : admissionChance(s, tier))
    ? {
        text: `You were accepted to ${name}!`,
        tone: 'good',
        stats: { happiness: tier === 'elite' ? 12 : 6 },
        apply: (g) => {
          g.flags.college_offer = tier
          g.flags.college_school = name
          if (aid) g.flags.college_net = aid.net
          closeSeason(g, name)
          mail(g, `${name} Admissions`, 'Congratulations!', `We are delighted to offer you a place at ${name}. ${aid ? `Tuition is ${fmtMoney(aid.sticker)} a year; ${aidText(aid)}.` : `Tuition is ${fmtMoney(col.tuition)} a year.`}`, 'good')
        },
        next: 'pick_major',
      }
    : {
        text: `${name} rejected your application.`,
        tone: 'bad',
        stats: { happiness: -6 },
        apply: (g) => mail(g, `${name} Admissions`, 'Your application', 'Thank you for applying. After careful review, we are unable to offer you a place this year.', 'bad'),
      }
}

/** Enrolls at the college that accepted you, with the chosen major. Tuition is decided by the next event. */
export function startUniversity(s: GameState, major: Major) {
  const tier = (s.flags.college_offer as CollegeTier) || 'state'
  const name = typeof s.flags.college_school === 'string' ? s.flags.college_school : schoolFor(s, tier)
  const net = s.flags.college_net
  delete s.flags.college_offer
  delete s.flags.college_school
  delete s.flags.college_net
  s.education.tuition = typeof net === 'number' ? net : tier === 'community' || tier === 'online' ? undefined : schoolInfo(name) ? aidAt(s, name).net : undefined
  delete s.education.extraYear
  closeSeason(s, name)
  // A second bachelor's: your first degree's general classes count, so it takes about two years.
  const second = hasDegree(s, 'bachelor')
  if (second) s.education.majors = heldMajors(s)
  s.education.major = major
  s.education.college = tier
  s.education.school = name
  enroll(s, 'university', Math.max(s.education.grades, s.stats.smarts - 5))
  // Transfers from community college skip the first two years.
  if (tier !== 'community' && (second || hasDegree(s, 'associate'))) s.education.yearsInStage = 2
  if (tier !== 'online' && s.athlete && s.athlete.stage !== 'pro' && s.athlete.stage !== 'retired') s.athlete.stage = 'college'
}

/** Parents pay if they're close to you and can afford it. */
export function parentsWillPay(s: GameState, rng: Rng): boolean {
  const parents = people(s, 'mother', 'father')
  if (!parents.length) return false
  const best = Math.max(...parents.map((p) => p.closeness))
  return rng.chance(Math.max(0, (best - 40) / 80))
}

export function setTuition(s: GameState, plan: TuitionPlan, firstYear: number) {
  s.education.tuitionPlan = plan
  payTuition(s, firstYear)
}

export function canApplyGrad(s: GameState, p: GradProgram) {
  const prog = GRAD_PROGRAMS[p]
  return hasDegree(s, 'bachelor') && !hasDegree(s, prog.degree) && !s.education.stage && (!prog.majors || prog.majors.some((m) => hasMajor(s, m)))
}

export function applyToGradSchool(s: GameState, rng: Rng, p: GradProgram): Outcome | null {
  if (!canApplyGrad(s, p)) return null
  const prog = GRAD_PROGRAMS[p]
  const basis = (s.education.grades + s.stats.smarts) / 2
  if (!rng.chance(Math.min(0.9, Math.max(0.05, (basis - prog.minGrades + 30) / 60)))) {
    return { text: `${prog.label} rejected your application.`, tone: 'bad', stats: { happiness: -5 } }
  }
  return {
    text: `You were accepted to ${prog.label}. ${s.money >= prog.tuition * prog.years ? `You'll pay the ${prog.years} years of tuition yourself.` : `Student loans will cover the ${prog.years} years of tuition.`}`,
    tone: 'good',
    stats: { happiness: 8 },
    apply: (st) => {
      st.education.gradProgram = p
      enroll(st, 'grad_school', basis)
      st.education.tuitionPlan = st.money >= prog.tuition * prog.years ? 'self' : 'loans'
      payTuition(st, prog.tuition)
    },
  }
}

export function dropOut(s: GameState): Outcome | null {
  const stage = s.education.stage
  if (!stage || stage === 'elementary' || stage === 'middle' || (stage === 'high' && s.character.age < 16)) return null
  return {
    text: `You dropped out of ${STAGE_LABELS[stage].toLowerCase()}.`,
    tone: 'bad',
    stats: { happiness: 2 },
    closeness: { mother: -8, father: -8 },
    flags: { dropout: true },
    apply: (st) => {
      st.education.stage = null
      st.education.gradProgram = undefined
      st.education.tuitionPlan = undefined
      delete st.education.tuition
      delete st.education.extraYear
    },
  }
}

export const canTakeGed = (s: GameState) => s.character.age >= 18 && !hasDegree(s, 'high_school') && !s.education.stage

export function takeGed(s: GameState, rng: Rng): Outcome | null {
  if (!canTakeGed(s)) return null
  return rng.chance(0.3 + s.stats.smarts / 140)
    ? {
        text: 'You passed the GED and earned your high school diploma.',
        tone: 'good',
        stats: { happiness: 8 },
        apply: (st) => void st.education.degrees.push('high_school'),
      }
    : { text: 'You failed the GED exam. You can try again next year.', tone: 'bad', stats: { happiness: -4 } }
}

// ---------- School life ----------

export function clubProblem(s: GameState, club: Club): string | null {
  const ed = s.education
  if (!ed.stage) return 'Not in school'
  if (s.character.age < CLUB_MIN_AGE) return `Must be ${CLUB_MIN_AGE}+`
  if (ed.clubs?.includes(club)) return 'Already a member'
  if ((ed.clubs?.length ?? 0) >= MAX_CLUBS) return `${MAX_CLUBS} clubs at most`
  return null
}

export function joinClub(s: GameState, club: Club): Outcome | null {
  if (clubProblem(s, club)) return null
  return { text: `You joined the ${CLUBS[club].label.toLowerCase()}.`, tone: 'good', stats: { happiness: 2 }, apply: (g) => void (g.education.clubs = [...(g.education.clubs ?? []), club]) }
}

export function quitClub(s: GameState, club: Club): Outcome | null {
  if (!s.education.clubs?.includes(club)) return null
  return { text: `You quit the ${CLUBS[club].label.toLowerCase()}.`, tone: 'neutral', apply: (g) => void (g.education.clubs = g.education.clubs!.filter((c) => c !== club)) }
}

export function skipClass(s: GameState, rng: Rng): Outcome | null {
  if (!inSchool(s) || s.character.age < 8) return null
  if (rng.chance(inK12(s) ? 0.3 : 0.1)) {
    const k12 = inK12(s)
    return {
      text: k12 ? 'You got caught skipping class.' : 'You skipped so many lectures that you failed a quiz.',
      tone: 'bad',
      grades: -6,
      closeness: k12 ? { mother: -4, father: -4 } : undefined,
      apply: (g) => {
        if (k12 && rng.chance(0.4)) addLog(g, suspend(g, 'The principal had had enough.'), 'bad')
      },
    }
  }
  return { text: 'You skipped class and had a great day.', tone: 'good', grades: -3, stats: { happiness: 5 }, apply: (g) => pop(g, 2) }
}

export function cheatOnTest(s: GameState, rng: Rng): Outcome | null {
  if (!inSchool(s) || s.character.age < 8) return null
  if (rng.chance(0.25)) {
    return {
      text: 'You got caught cheating on a test.',
      tone: 'bad',
      grades: -8,
      stats: { happiness: -5 },
      flags: { cheated_on_test: true },
      apply: (g) => {
        // Universities don't hand out second chances for cheating.
        if (g.education.stage === 'university' || g.education.stage === 'grad_school') {
          if (rng.chance(0.4)) {
            const where = STAGE_LABELS[g.education.stage].toLowerCase()
            expel(g)
            addLog(g, `The honor board expelled you from ${where}.`, 'bad')
          }
        } else addLog(g, suspend(g, 'Your parents got a call from the principal.'), 'bad')
      },
    }
  }
  return { text: 'You cheated on a big test and aced it.', tone: 'neutral', grades: rng.int(6, 12), flags: { cheated_on_test: true } }
}

export function getTutor(s: GameState, rng: Rng, approved = false): Outcome | null {
  if (!inSchool(s)) return null
  if (!approved && mustAsk(s)) return askParents(s, 'tutor')
  const minor = s.character.age < 18
  const cost = minor ? 0 : 3_000
  if (s.money < cost) return null
  return {
    text: minor ? 'A tutor started coming over twice a week.' : `You hired a tutor for ${fmtMoney(cost)}.`,
    tone: 'good',
    money: -cost,
    grades: rng.int(6, 11),
    stats: { smarts: rng.int(1, 3) },
    flags: { sat_prep: true },
  }
}

export function hangOut(s: GameState, rng: Rng): Outcome | null {
  if (!inSchool(s) || s.character.age < 6) return null
  const p = popularityOf(s)
  if (rng.chance(0.15)) return { text: 'You tried to sit with the popular kids. They laughed you away.', tone: 'bad', stats: { happiness: -5 }, apply: (g) => pop(g, -3) }
  return {
    text: p >= 70 ? 'You were the center of attention at lunch, as usual.' : 'You hung out with classmates and made a good impression.',
    tone: 'good',
    stats: { happiness: 3 },
    grades: -1,
    addPerson: rng.chance(0.35) ? 'friend' : undefined,
    apply: (g) => pop(g, rng.int(4, 8)),
  }
}

export function runForPresident(s: GameState, rng: Rng): Outcome | null {
  const ed = s.education
  if (!ed.stage || s.character.age < 11 || s.flags.class_president === s.character.age) return null
  const p = 0.15 + popularityOf(s) / 130 + (ed.clubs?.includes('council') ? 0.15 : 0)
  if (!rng.chance(Math.min(0.85, p))) return { text: 'You ran for class president and lost by a landslide.', tone: 'bad', stats: { happiness: -5 } }
  return {
    text: ed.stage === 'university' ? 'You were elected student body president!' : 'You were elected class president!',
    tone: 'good',
    stats: { happiness: 8 },
    flags: { class_president: s.character.age },
    apply: (g) => pop(g, 6),
  }
}

export const canGoToProm = (s: GameState) => s.education.stage === 'high' && s.character.age >= 16

export function goToProm(s: GameState, rng: Rng): Outcome | null {
  if (!canGoToProm(s)) return null
  const date = spouseOrPartner(s)
  const crowned = rng.chance(Math.max(0, (popularityOf(s) - 60) / 80))
  if (date) {
    return {
      text: `You went to prom with ${date.firstName}.${crowned ? ' You were crowned prom royalty!' : ''}`,
      tone: 'good',
      stats: { happiness: crowned ? 14 : 8 },
      closenessById: { [date.id]: 10 },
      apply: (g) => pop(g, crowned ? 10 : 3),
    }
  }
  if (rng.chance(0.3 + popularityOf(s) / 200 + s.stats.looks / 300)) {
    return {
      text: `You asked someone to prom and they said yes!${crowned ? ' You were crowned prom royalty!' : ''}`,
      tone: 'good',
      stats: { happiness: crowned ? 14 : 8 },
      apply: (g) => {
        pop(g, crowned ? 10 : 3)
        const p = createPerson(g, rng, 'partner', { age: g.character.age, gender: (g.flags.dates as 'male' | 'female') || undefined })
        addLog(g, `You're now dating ${p.firstName}.`, 'good')
      },
    }
  }
  return { text: 'You asked someone to prom and got turned down. You went with friends instead.', tone: 'neutral', stats: { happiness: -2 } }
}

export const canTakeSat = (s: GameState) => s.character.age >= 16 && s.character.age <= 25 && !hasDegree(s, 'bachelor') && s.education.stage !== 'university'

export function takeSat(s: GameState, rng: Rng): Outcome | null {
  if (!canTakeSat(s)) return null
  const prep = s.flags.sat_prep ? 60 : 0
  const score = Math.max(400, Math.min(1600, Math.round((600 + s.stats.smarts * 6 + s.education.grades * 2.5 + prep + rng.int(-120, 120)) / 10) * 10))
  const best = Math.max(score, s.education.sat ?? 0)
  return {
    text: `You took the SAT and scored ${score}${s.education.sat ? ` (your best is ${best})` : ''}.`,
    tone: score >= 1400 ? 'good' : score < 1000 ? 'bad' : 'neutral',
    stats: { happiness: score >= 1400 ? 6 : score < 1000 ? -4 : 0 },
    apply: (g) => {
      g.education.sat = best
      mail(
        g,
        'College Board',
        'Your SAT scores are ready',
        `Total score: ${score}. ${score >= 1500 ? "That's in the top 1%." : score >= 1300 ? 'Well above average.' : score >= 1050 ? 'Around average.' : 'Below average. You can retake it.'}`,
        score >= 1300 ? 'good' : 'neutral',
      )
    },
  }
}

export const canIntern = (s: GameState) => s.education.stage === 'university' && collegeOf(s) !== 'community' && s.education.yearsInStage >= 1

export function doInternship(s: GameState, rng: Rng): Outcome | null {
  if (!canIntern(s)) return null
  const p = 0.35 + s.education.grades / 200 + (collegeOf(s) === 'elite' ? 0.15 : 0)
  if (!rng.chance(Math.min(0.9, p))) return { text: 'You applied for summer internships but got none.', tone: 'bad', stats: { happiness: -3 } }
  const pay = rng.int(3, 12) * 1000
  return {
    text: `You landed a summer internship and earned ${fmtMoney(pay)}. It'll look great on your resume.`,
    tone: 'good',
    money: pay,
    stats: { smarts: 2 },
    apply: (g) => void (g.education.internships = (g.education.internships ?? 0) + 1),
  }
}

export function joinGreek(s: GameState, rng: Rng): Outcome | null {
  if (s.education.stage !== 'university' || s.education.greek || collegeOf(s) === 'community') return null
  const house = s.character.gender === 'male' ? 'fraternity' : 'sorority'
  if (!rng.chance(0.3 + popularityOf(s) / 150)) return { text: `You rushed ${aOrAn(house)} but didn't get a bid.`, tone: 'bad', stats: { happiness: -5 } }
  return {
    text: `You joined ${aOrAn(house)}! The parties are wild and the connections will last a lifetime.`,
    tone: 'good',
    stats: { happiness: 8 },
    grades: -4,
    addPerson: 'friend',
    apply: (g) => {
      g.education.greek = true
      pop(g, 10)
    },
  }
}

export const STUDY_ABROAD_COST = 15_000

export function studyAbroad(s: GameState, rng: Rng): Outcome | null {
  if (s.education.stage !== 'university' || s.money < STUDY_ABROAD_COST) return null
  const where = rng.pick(['Florence', 'Barcelona', 'Tokyo', 'Paris', 'Buenos Aires', 'Cape Town', 'Seoul', 'Dublin'])
  return {
    text: `You spent a semester studying in ${where}. It changed how you see the world.`,
    tone: 'good',
    money: -STUDY_ABROAD_COST,
    stats: { happiness: rng.int(8, 14), smarts: rng.int(2, 4) },
    addPerson: rng.chance(0.4) ? 'friend' : undefined,
  }
}

/** Kids can ask to change schools. Private school costs the family but lifts grades. */
export function askPrivateSchool(s: GameState, _rng: Rng, approved = false): Outcome | null {
  if (!inK12(s) || s.flags.private_school) return null
  if (!approved) return mustAsk(s) ? askParents(s, 'private_school') : null
  return {
    text: 'You transferred to an expensive private school.',
    tone: 'good',
    grades: 6,
    flags: { private_school: true },
    apply: (g) => pop(g, -5),
  }
}

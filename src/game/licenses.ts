import type { GameEvent } from './events'
import { mail } from './inbox'
import { hasDegree, hasMajor } from './school'
import type { Rng } from './rng'
import type { Degree, GameState, Major, Outcome } from './types'
import { addLog, aOrAn, fmtMoney } from './util'

// ---------- Credentials ----------

export type LicenseId =
  | 'drivers'
  | 'motorcycle'
  | 'cdl'
  | 'pilot'
  | 'culinary'
  | 'cosmetology'
  | 'welding'
  | 'hvac'
  | 'auto_mechanic'
  | 'emt'
  | 'firefighter'
  | 'real_estate'
  | 'insurance'
  | 'teaching'
  | 'nursing'
  | 'bar'
  | 'medical'
  | 'cpa'
  | 'series7'
  | 'pharmacist'
  | 'dental'
  | 'vet'
  | 'architect'
  | 'pt'
  | 'counselor'
  | 'foreign_service'

/** How you earn it: pass a test, or finish a course first and then pass. */
export interface LicenseDef {
  label: string
  kind: 'driving' | 'trade' | 'professional'
  blurb: string
  minAge: number
  /** Exam fee. */
  fee: number
  /** A course you finish before the exam: years and cost. */
  course?: { years: number; cost: number; label: string }
  degree?: Degree
  majors?: Major[]
  needs?: LicenseId
  /** 0-1: how hard the exam is. */
  difficulty: number
  /** Expires and must be renewed? No: some can be taken away, which `revocable` marks. */
  revocable?: boolean
}

export const LICENSES: Record<LicenseId, LicenseDef> = {
  drivers: { label: "Driver's license", kind: 'driving', blurb: 'A written test, then a road test with an examiner.', minAge: 16, fee: 100, difficulty: 0.2, revocable: true },
  motorcycle: { label: 'Motorcycle license', kind: 'driving', blurb: 'For bikes. Needs a driver\'s license.', minAge: 16, fee: 150, needs: 'drivers', difficulty: 0.25, revocable: true },
  cdl: { label: "Commercial driver's license", kind: 'driving', blurb: 'Drive big rigs and buses.', minAge: 21, fee: 300, needs: 'drivers', course: { years: 0, cost: 5_000, label: 'Truck driving school' }, difficulty: 0.3, revocable: true },
  pilot: { label: "Pilot's license", kind: 'driving', blurb: 'Fly planes. Airlines need a lot of flight hours on top.', minAge: 17, fee: 1_000, course: { years: 1, cost: 15_000, label: 'Flight school' }, difficulty: 0.35, revocable: true },
  culinary: { label: 'Culinary certificate', kind: 'trade', blurb: 'Knife skills, sauces and kitchen discipline.', minAge: 17, fee: 200, course: { years: 1, cost: 18_000, label: 'Culinary school' }, difficulty: 0.15 },
  cosmetology: { label: 'Cosmetology license', kind: 'trade', blurb: 'Cut, color and style hair.', minAge: 17, fee: 150, course: { years: 1, cost: 12_000, label: 'Beauty school' }, difficulty: 0.2 },
  welding: { label: 'Welding certificate', kind: 'trade', blurb: 'Steady hands and good pay.', minAge: 18, fee: 300, course: { years: 1, cost: 9_000, label: 'Welding school' }, difficulty: 0.2 },
  hvac: { label: 'HVAC certification', kind: 'trade', blurb: 'Heating and air conditioning: always in demand.', minAge: 18, fee: 250, course: { years: 1, cost: 11_000, label: 'HVAC program' }, difficulty: 0.25 },
  auto_mechanic: { label: 'Mechanic certification', kind: 'trade', blurb: 'Fix cars for a living.', minAge: 18, fee: 200, course: { years: 1, cost: 10_000, label: 'Auto tech school' }, difficulty: 0.2 },
  emt: { label: 'EMT certification', kind: 'trade', blurb: 'Emergency medicine. The first step to paramedic and firefighter.', minAge: 18, fee: 100, course: { years: 0, cost: 1_500, label: 'EMT course' }, difficulty: 0.3 },
  firefighter: { label: 'Firefighter certification', kind: 'trade', blurb: 'The fire academy. Brutal and physical.', minAge: 18, fee: 0, needs: 'emt', course: { years: 0, cost: 3_000, label: 'Fire academy' }, difficulty: 0.35 },
  real_estate: { label: 'Real estate license', kind: 'professional', blurb: 'Sell homes for a commission.', minAge: 18, fee: 300, course: { years: 0, cost: 800, label: 'Pre-licensing course' }, difficulty: 0.3, revocable: true },
  insurance: { label: 'Insurance license', kind: 'professional', blurb: 'Sell insurance policies.', minAge: 18, fee: 150, difficulty: 0.25 },
  teaching: { label: 'Teaching certificate', kind: 'professional', blurb: 'Needed to teach in public schools.', minAge: 21, fee: 200, degree: 'bachelor', difficulty: 0.25, revocable: true },
  nursing: { label: 'Nursing license (NCLEX)', kind: 'professional', blurb: 'The exam every new nurse has to pass.', minAge: 21, fee: 300, degree: 'bachelor', majors: ['nursing', 'biology'], difficulty: 0.35, revocable: true },
  bar: { label: 'Bar exam', kind: 'professional', blurb: 'Two brutal days. Pass it to practice law.', minAge: 24, fee: 1_000, degree: 'law', difficulty: 0.45, revocable: true },
  medical: { label: 'Medical boards', kind: 'professional', blurb: 'The licensing exams for doctors.', minAge: 25, fee: 3_000, degree: 'medicine', difficulty: 0.35, revocable: true },
  cpa: { label: 'CPA exam', kind: 'professional', blurb: 'Four sections, famously hard. Makes you a certified accountant.', minAge: 22, fee: 1_500, degree: 'bachelor', majors: ['accounting', 'business', 'economics'], difficulty: 0.5, revocable: true },
  series7: { label: 'Series 7 license', kind: 'professional', blurb: 'Lets you trade securities for clients.', minAge: 18, fee: 300, difficulty: 0.4, revocable: true },
  pharmacist: { label: 'Pharmacist license', kind: 'professional', blurb: 'The board exam for pharmacists.', minAge: 24, fee: 600, degree: 'pharmacy', difficulty: 0.3, revocable: true },
  dental: { label: 'Dental boards', kind: 'professional', blurb: 'The licensing exam for dentists.', minAge: 25, fee: 1_000, degree: 'dentistry', difficulty: 0.3, revocable: true },
  vet: { label: 'Veterinary license', kind: 'professional', blurb: 'The licensing exam for vets.', minAge: 25, fee: 700, degree: 'veterinary', difficulty: 0.3, revocable: true },
  architect: { label: 'Architect license', kind: 'professional', blurb: 'Seven exams. Lets you sign off on buildings.', minAge: 24, fee: 1_500, degree: 'bachelor', majors: ['architecture'], difficulty: 0.45, revocable: true },
  pt: { label: 'Physical therapy license', kind: 'professional', blurb: 'The board exam for physical therapists.', minAge: 24, fee: 500, degree: 'physical_therapy', difficulty: 0.3, revocable: true },
  counselor: { label: 'Counseling license', kind: 'professional', blurb: 'Lets you see therapy clients on your own.', minAge: 24, fee: 400, degree: 'masters', majors: ['psychology'], difficulty: 0.3, revocable: true },
  foreign_service: { label: 'Foreign Service exam', kind: 'professional', blurb: 'The test to become a diplomat.', minAge: 21, fee: 0, degree: 'bachelor', difficulty: 0.6 },
}

export interface Licenses {
  /** Licenses you hold, with the age you earned each. */
  held: Partial<Record<LicenseId, number>>
  /** Taken away, until this age. */
  suspended: Partial<Record<LicenseId, number>>
  /** A course you're in. */
  course?: { id: LicenseId; yearsLeft: number }
  /** Courses you've finished, so the exam is open. */
  trained: LicenseId[]
  /** Failed attempts, by license. */
  fails: Partial<Record<LicenseId, number>>
  /** Studying this year makes the next exam easier. */
  studied?: LicenseId
}

export const newLicenses = (): Licenses => ({ held: {}, suspended: {}, trained: [], fails: {} })
export const licensesOf = (s: GameState): Licenses => s.licenses ?? newLicenses()
const ensure = (g: GameState) => (g.licenses ??= newLicenses())

/** You hold it and it isn't suspended. */
export function hasLicense(s: GameState, id: LicenseId): boolean {
  const l = s.licenses
  if (!l || l.held[id] === undefined) return false
  const until = l.suspended[id]
  return until === undefined || s.character.age >= until
}

/** Why you can't sit the exam (or start the course) right now. */
export function examProblem(s: GameState, id: LicenseId): string | null {
  const d = LICENSES[id]
  const l = licensesOf(s)
  if (l.held[id] !== undefined && hasLicense(s, id)) return 'Already licensed'
  if (l.suspended[id] !== undefined && s.character.age < l.suspended[id]!) return `Suspended until ${l.suspended[id]}`
  if (s.character.age < d.minAge) return `Age ${d.minAge}+`
  if (d.needs && !hasLicense(s, d.needs)) return `Needs ${aOrAn(LICENSES[d.needs].label.toLowerCase())}`
  if (d.degree && !hasDegree(s, d.degree)) return `Needs ${aOrAn(d.degree === 'bachelor' ? "bachelor's" : d.degree === 'law' ? 'law' : d.degree === 'medicine' ? 'medical' : d.degree.replace('_', ' '))} degree`
  if (d.majors && d.degree === 'bachelor' && !d.majors.some((m) => hasMajor(s, m))) return 'Wrong major'
  if (s.flags.convicted && d.kind === 'professional' && (id === 'bar' || id === 'series7' || id === 'teaching')) return 'Felony record'
  return null
}

export const needsCourse = (s: GameState, id: LicenseId) => !!LICENSES[id].course && !licensesOf(s).trained.includes(id)

/** Chance to pass the exam today. */
export function passOdds(s: GameState, id: LicenseId): number {
  const d = LICENSES[id]
  const l = licensesOf(s)
  const study = l.studied === id ? 0.15 : 0
  const retry = Math.min(0.15, (l.fails[id] ?? 0) * 0.05)
  const stat = d.kind === 'driving' ? (s.stats.smarts - 50) / 400 + (s.stats.health - 50) / 400 : (s.stats.smarts - 50) / 150
  const grades = d.kind === 'professional' ? (s.education.grades - 50) / 300 : 0
  return Math.max(0.05, Math.min(0.97, 0.85 - d.difficulty + stat + grades + study + retry))
}

// ---------- Actions ----------

export function startCourse(s: GameState, id: LicenseId): Outcome | null {
  const d = LICENSES[id]
  if (!d.course || examProblem(s, id) || !needsCourse(s, id) || s.licenses?.course || s.money < d.course.cost) return null
  if (s.education.stage === 'university' || s.education.stage === 'grad_school') return null
  const instant = d.course.years === 0
  return {
    text: instant ? `You finished the ${d.course.label.toLowerCase()} (${fmtMoney(d.course.cost)}). Time for the exam.` : `You enrolled in ${d.course.label.toLowerCase()} for ${fmtMoney(d.course.cost)}. It takes a year.`,
    tone: 'good',
    money: -d.course.cost,
    stats: { smarts: 1 },
    apply: (g) => {
      const l = ensure(g)
      if (instant) l.trained.push(id)
      else l.course = { id, yearsLeft: d.course!.years }
    },
  }
}

export function study(s: GameState, id: LicenseId): Outcome | null {
  if (examProblem(s, id) || needsCourse(s, id)) return null
  return { text: `You studied hard for the ${LICENSES[id].label.toLowerCase()}.`, tone: 'good', stats: { smarts: 1, happiness: -2 }, apply: (g) => void (ensure(g).studied = id) }
}

/** Parents pay a teen's driving test. */
export const examFee = (s: GameState, id: LicenseId) => (s.character.age < 18 && LICENSES[id].kind === 'driving' ? 0 : LICENSES[id].fee)

export function takeExam(s: GameState, rng: Rng, id: LicenseId): Outcome | null {
  const fee = examFee(s, id)
  if (examProblem(s, id) || needsCourse(s, id) || s.money < fee) return null
  // The driving test is a popup with the examiner.
  if (id === 'drivers' || id === 'motorcycle') return { text: '', money: -fee, apply: (g) => void (g.flags.road_test = id), next: 'road_test' }
  return rng.chance(passOdds(s, id)) ? grant(id, fee) : fail(id, fee)
}

function grant(id: LicenseId, fee: number, text?: string): Outcome {
  const d = LICENSES[id]
  return {
    text: text ?? `You passed! You now have your ${d.label.toLowerCase().replace(/ exam$/, '')}${id === 'bar' ? ' admission and can practice law' : ''}.`,
    tone: 'good',
    money: -fee,
    stats: { happiness: id === 'bar' || id === 'medical' || id === 'cpa' ? 12 : 6 },
    apply: (g) => {
      const l = ensure(g)
      l.held[id] = g.character.age
      delete l.suspended[id]
      if (l.studied === id) delete l.studied
      if (d.kind === 'professional') mail(g, 'State Licensing Board', `Welcome: ${d.label}`, `Congratulations. Your ${d.label.toLowerCase()} is now active.`, 'good')
    },
  }
}

function fail(id: LicenseId, fee: number, text?: string): Outcome {
  return {
    text: text ?? `You failed the ${LICENSES[id].label.toLowerCase()}. You can try again next year.`,
    tone: 'bad',
    money: -fee,
    stats: { happiness: -5 },
    apply: (g) => {
      const l = ensure(g)
      l.fails[id] = (l.fails[id] ?? 0) + 1
      if (l.studied === id) delete l.studied
    },
  }
}

/** Takes a license away for some years. */
export function suspend(g: GameState, id: LicenseId, years: number, why: string) {
  const l = ensure(g)
  if (l.held[id] === undefined) return
  l.suspended[id] = g.character.age + years
  addLog(g, `${why} Your ${LICENSES[id].label.toLowerCase().replace(/ exam$/, ' license')} was ${years >= 50 ? 'revoked for good' : `suspended for ${years === 1 ? 'a year' : `${years} years`}`}.`, 'bad')
  // Jobs that need it go with it.
  const need = LICENSE_FOR_JOB[g.job?.careerId ?? '']
  if (need === id && g.job) {
    addLog(g, 'Without it, you lost your job.', 'bad')
    g.job = null
  }
}

/** Filled in by careers.ts so a suspension can end the job that needs it. */
export const LICENSE_FOR_JOB: Record<string, LicenseId> = {}

export type LicenseAction = { type: 'lic_course'; id: LicenseId } | { type: 'lic_study'; id: LicenseId } | { type: 'lic_exam'; id: LicenseId }

export function licenseAction(s: GameState, rng: Rng, a: LicenseAction): Outcome | null {
  switch (a.type) {
    case 'lic_course':
      return startCourse(s, a.id)
    case 'lic_study':
      return study(s, a.id)
    case 'lic_exam':
      return takeExam(s, rng, a.id)
  }
}

export const licenseKey = (a: LicenseAction): string | null => (a.type === 'lic_exam' ? `exam:${a.id}` : a.type === 'lic_study' ? 'lic_study' : null)

// ---------- Yearly ----------

export function licensesTick(s: GameState) {
  const l = s.licenses
  if (!l) return
  delete l.studied
  for (const [id, until] of Object.entries(l.suspended) as [LicenseId, number][]) {
    if (s.character.age >= until) {
      delete l.suspended[id]
      addLog(s, `Your ${LICENSES[id].label.toLowerCase()} was reinstated.`, 'good')
    }
  }
  if (l.course) {
    l.course.yearsLeft -= 1
    if (l.course.yearsLeft <= 0) {
      const d = LICENSES[l.course.id]
      l.trained.push(l.course.id)
      addLog(s, `You finished ${d.course!.label.toLowerCase()}. You can take the ${d.label.toLowerCase()} exam now.`, 'good')
      delete l.course
    }
  }
}

// ---------- Events ----------

const testing = (s: GameState) => (s.flags.road_test === 'motorcycle' ? 'motorcycle' : 'drivers') as LicenseId

/** Points on your driving record (see driving.ts). */
const points = (n: number) => (g: GameState) => void (g.driving && (g.driving.points += n))

export const LICENSE_EVENTS: GameEvent[] = [
  {
    id: 'road_test',
    scheduledOnly: true,
    text: (s) => `The ${testing(s) === 'motorcycle' ? 'motorcycle' : 'road'} test. The examiner clicks her pen and tells you to pull out. A car is blocking half the lane.`,
    choices: [
      {
        label: 'Signal, check your mirrors, go slow',
        resolve: (s, rng) => (rng.chance(0.75 + (s.stats.smarts - 50) / 300) ? grant(testing(s), 0, 'You drove like a textbook. You passed!') : fail(testing(s), 0, 'You were so careful you rolled through a stop sign. Failed.')),
      },
      {
        label: 'Gun it around the car',
        resolve: (s, rng) => (rng.chance(0.3) ? grant(testing(s), 0, 'The examiner gripped the dashboard, but you passed.') : fail(testing(s), 0, 'The examiner ended the test right there. Failed.')),
      },
      {
        label: 'Ask the examiner what to do',
        resolve: (s, rng) => (rng.chance(0.55) ? grant(testing(s), 0, 'She appreciated the question. You passed!') : fail(testing(s), 0, '"You have to make that call." You froze, and failed.')),
      },
    ],
  },
  {
    id: 'dui_stop',
    minAge: 18,
    cooldown: 8,
    weight: 0.5,
    when: (s) => hasLicense(s, 'drivers') && s.stats.happiness < 60,
    text: () => "You had a few drinks at a party. It's late and your car is outside.",
    choices: [
      { label: 'Call a ride', resolve: () => ({ text: 'You took a ride home. Smart.', tone: 'good', money: -40 }) },
      {
        label: 'Drive yourself home',
        resolve: (_s, rng) =>
          rng.chance(0.35)
            ? { text: 'The police pulled you over. DUI.', tone: 'bad', money: -8_000, stats: { happiness: -10 }, flags: { dui: true }, apply: (g) => suspend(g, 'drivers', 2, 'You were convicted of drunk driving.') }
            : { text: 'You made it home. You were lucky.', tone: 'neutral' },
      },
    ],
  },
  {
    id: 'speeding_ticket',
    minAge: 16,
    cooldown: 3,
    // Careful drivers don't get pulled over for speeding.
    when: (s) => hasLicense(s, 'drivers') && s.driving?.style !== 'careful',
    text: () => 'Blue lights in your mirror. You were going 20 over.',
    choices: [
      { label: 'Pay the ticket ($250)', resolve: () => ({ text: 'You paid the ticket. Your insurance went up and you got 2 points on your license.', tone: 'bad', money: -250, apply: points(2) }) },
      { label: 'Fight it in traffic court', resolve: (_s, rng) => (rng.chance(0.4) ? { text: 'The officer didn\'t show. Ticket dismissed!', tone: 'good' } : { text: 'You lost and paid court costs too.', tone: 'bad', money: -450, apply: points(2) }) },
      { label: 'Talk your way out of it', resolve: (s, rng) => (rng.chance(0.15 + s.stats.looks / 300) ? { text: 'You got off with a warning.', tone: 'good' } : { text: 'The officer was not charmed. Ticket plus a lecture.', tone: 'bad', money: -250, apply: points(2) }) },
      { label: 'Floor it', resolve: (_s, rng) => (rng.chance(0.2) ? { text: 'You lost them. Your heart is pounding.', tone: 'neutral', stats: { happiness: 4 } } : { text: 'You were caught after a short chase. License suspended and a night in jail.', tone: 'bad', money: -2_500, stats: { happiness: -10 }, flags: { criminal_record: true }, apply: (g) => suspend(g, 'drivers', 2, 'You fled from the police.') }) },
    ],
  },
  {
    id: 'malpractice',
    minAge: 26,
    cooldown: 10,
    weight: 0.5,
    when: (s) => ['doctor', 'surgeon', 'dentist', 'pharmacist', 'nurse', 'vet'].includes(s.job?.careerId ?? ''),
    text: () => 'A patient took a turn for the worse after your care. Their family is asking hard questions.',
    choices: [
      { label: 'Be honest and apologize', resolve: (_s, rng) => (rng.chance(0.75) ? { text: 'Your honesty kept it out of court.', tone: 'neutral', performance: -5 } : { text: 'The family sued anyway. Your insurance paid, but it stung.', tone: 'bad', performance: -10, stats: { happiness: -6 } }) },
      {
        label: 'Change the chart',
        resolve: (s, rng) =>
          rng.chance(0.4)
            ? { text: 'The altered chart was found. The board came down hard.', tone: 'bad', apply: (g) => suspend(g, licenseForJob(s) ?? 'medical', 5, 'You falsified medical records.') }
            : { text: 'Nobody noticed. You feel sick about it.', tone: 'neutral', stats: { happiness: -8 } },
      },
    ],
  },
  {
    id: 'ethics_complaint',
    minAge: 25,
    cooldown: 10,
    weight: 0.4,
    when: (s) => ['lawyer', 'accountant', 'stockbroker', 'judge'].includes(s.job?.careerId ?? ''),
    text: () => 'A client offers you a fat bonus to look the other way on something shady.',
    choices: [
      { label: 'Refuse and report it', resolve: () => ({ text: 'You reported it. Your firm respects you for it.', tone: 'good', performance: 8 }) },
      {
        label: 'Take the bonus',
        resolve: (s, rng) =>
          rng.chance(0.35)
            ? { text: 'It came out. The board pulled your license.', tone: 'bad', money: 25_000, apply: (g) => suspend(g, licenseForJob(s) ?? 'bar', 50, 'You broke professional ethics rules.') }
            : { text: 'You pocketed the bonus. Nobody found out.', tone: 'neutral', money: 25_000 },
      },
    ],
  },
]

const licenseForJob = (s: GameState) => LICENSE_FOR_JOB[s.job?.careerId ?? '']

/** Licenses grouped for the screen. */
export const LICENSE_GROUPS: { label: string; kind: LicenseDef['kind'] }[] = [
  { label: 'Driving and flying', kind: 'driving' },
  { label: 'Trade school and certificates', kind: 'trade' },
  { label: 'Professional exams', kind: 'professional' },
]


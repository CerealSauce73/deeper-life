// Graduate school as its own life: a real school, then what each program actually puts you through.
// PhD: an advisor, qualifying exams, papers, a dissertation and the academic job market (5 to 8 years, funded).
// Law: class rank, law review, a summer at a firm, clerkships. Medicine: Step 1, Step 2, a specialty and the Match.
// MBA: the summer internship and the offer. Everything else: a thesis or boards.
import { CAREERS_BY_ID, startingPay } from './careers'
import { infoOf } from './admissions'
import { mail } from './inbox'
import type { Rng } from './rng'
import type { GameState, GradProgram, Outcome } from './types'
import { addLog, aOrAn, clamp, fmtMoney } from './util'

export type AdvisorKind = 'famous' | 'rising' | 'handsoff'
export type Specialty = 'dermatology' | 'neurosurgery' | 'orthopedics' | 'plastic' | 'radiology' | 'anesthesiology' | 'emergency' | 'internal' | 'pediatrics' | 'psychiatry' | 'family'

export interface GradLife {
  program: GradProgram
  school: string
  /** Tuition a year after aid. PhDs pay none. */
  tuition: number
  /** PhD stipend a year. */
  stipend?: number
  startAge: number
  advisor?: { kind: AdvisorKind; name: string }
  quals?: 'passed' | 'failed'
  pubs?: number
  /** 0-100 dissertation progress. */
  dissertation?: number
  /** Law: class rank as a top percentage (5 = top 5%). */
  rank?: number
  /** Law and MBA: the summer job. */
  summer?: string
  /** Medicine. */
  step1?: 'pass' | 'fail'
  step2?: number
  specialty?: Specialty
  match?: string
  /** What the program led to: a tenure-track offer, a firm, a residency. */
  offer?: { kind: 'tenure' | 'postdoc' | 'industry'; where: string }
  /** Milestones that help when you look for work. */
  honors: string[]
  log: string[]
  /** This year's choices. */
  push?: boolean
  done?: boolean
}

export const ADVISORS: Record<AdvisorKind, { label: string; pubs: number; happiness: number; blurb: string }> = {
  famous: { label: 'A famous lab', pubs: 1.1, happiness: -3, blurb: 'A Nobel-track professor. Long hours, big papers, a name that opens doors.' },
  rising: { label: 'A rising star', pubs: 0.85, happiness: 0, blurb: 'A young professor who needs you to succeed.' },
  handsoff: { label: 'A hands-off advisor', pubs: 0.5, happiness: 3, blurb: 'Freedom and sleep, fewer papers.' },
}

export const SPECIALTIES: Record<Specialty, { label: string; need: number }> = {
  dermatology: { label: 'Dermatology', need: 255 },
  neurosurgery: { label: 'Neurosurgery', need: 255 },
  plastic: { label: 'Plastic surgery', need: 255 },
  orthopedics: { label: 'Orthopedic surgery', need: 250 },
  radiology: { label: 'Radiology', need: 245 },
  anesthesiology: { label: 'Anesthesiology', need: 240 },
  emergency: { label: 'Emergency medicine', need: 235 },
  internal: { label: 'Internal medicine', need: 230 },
  psychiatry: { label: 'Psychiatry', need: 230 },
  pediatrics: { label: 'Pediatrics', need: 225 },
  family: { label: 'Family medicine', need: 215 },
}

const BIG_LAW = ['Cravath', 'Wachtell Lipton', 'Skadden', 'Sullivan & Cromwell', 'Kirkland & Ellis', 'Latham & Watkins', 'Davis Polk', 'Paul Weiss']
const MID_LAW = ['a regional firm', 'the district attorney’s office', 'a public defender’s office', 'a boutique litigation firm']
const MBA_TOP = ['McKinsey', 'Boston Consulting Group', 'Bain', 'Goldman Sachs', 'Morgan Stanley', 'Google', 'Amazon']
const MBA_MID = ['Deloitte', 'a Fortune 500 company', 'a regional bank', 'a growth-stage startup']
const PROFS = ['Chen', 'Okafor', 'Lindqvist', 'Ramirez', 'Novak', 'Haddad', 'Brennan', 'Iyer', 'Sato', 'Moreau']

/** Years a program takes. PhDs finish when the dissertation does (4 at the earliest, 8 at the latest). */
export const GRAD_YEARS: Record<GradProgram, number> = { law: 3, medicine: 4, mba: 2, masters: 2, phd: 5, dentistry: 4, pharmacy: 4, veterinary: 4, physical_therapy: 3 }
export const PHD_STIPEND = 38_000
export const TA_PAY = 6_000

const elite = (g: GradLife) => infoOf(g.school).rate < 20
const basis = (s: GameState) => (s.education.grades * 0.6 + s.stats.smarts * 0.4)

export function newGradLife(s: GameState, program: GradProgram, school: string, tuition: number): GradLife {
  const g: GradLife = { program, school, tuition, startAge: s.character.age, honors: [], log: [`${s.character.age}: started at ${school}`] }
  if (program === 'phd') {
    g.stipend = Math.round((PHD_STIPEND * (elite(g) ? 1.15 : 1)) / 1000) * 1000
    g.pubs = 0
    g.dissertation = 0
  }
  return g
}

const note = (s: GameState, g: GradLife, text: string, tone: 'good' | 'bad' | 'neutral' = 'neutral') => {
  g.log.push(`${s.character.age}: ${text}`)
  addLog(s, text, tone)
}

/** One year of grad school. Returns 'done' when you graduate, 'out' when you leave with a master's, otherwise null. */
export function gradYear(s: GameState, rng: Rng, g: GradLife): 'done' | 'out' | null {
  const y = s.education.yearsInStage
  const b = basis(s)
  switch (g.program) {
    case 'phd': {
      if (g.stipend) {
        s.money += g.stipend
        s.lastYear.income += g.stipend
      }
      if (y >= 2 && !g.advisor) g.advisor = { kind: 'rising', name: `Professor ${rng.pick(PROFS)}` }
      if (y === 2 || (y === 3 && g.quals === 'failed')) {
        const pass = rng.chance(Math.min(0.97, 0.4 + s.stats.smarts / 160 + s.education.grades / 400))
        if (pass) {
          g.quals = 'passed'
          note(s, g, 'You passed your PhD qualifying exams. You are now a PhD candidate.', 'good')
        } else if (g.quals === 'failed') {
          note(s, g, 'You failed your qualifying exams a second time and had to leave with a master’s.', 'bad')
          return 'out'
        } else {
          g.quals = 'failed'
          note(s, g, 'You failed your qualifying exams. You get one more try next year.', 'bad')
        }
      }
      if (y >= 2 && g.advisor) {
        const a = ADVISORS[g.advisor.kind]
        s.stats.happiness = clamp(s.stats.happiness + a.happiness - (g.push ? 6 : 0))
        const papers = Math.max(0, Math.round(rng.float(0, 1.3) * a.pubs * (s.stats.smarts / 70) + (g.push ? 1 : 0)))
        if (papers) {
          g.pubs = (g.pubs ?? 0) + papers
          if (rng.chance(0.15 * a.pubs)) {
            const venue = rng.pick(['Nature', 'Science', 'Cell', 'PNAS', 'a top conference'])
            note(s, g, `Your paper was accepted in ${venue}!`, 'good')
            if (!g.honors.includes(`Paper in ${venue}`)) g.honors.push(`Paper in ${venue}`)
            s.renown.fame = clamp(s.renown.fame + 1)
          }
        }
        if (g.quals === 'passed') g.dissertation = Math.min(100, (g.dissertation ?? 0) + Math.round(14 + s.stats.smarts / 6 + rng.int(0, 10) + (g.push ? 10 : 0)))
      }
      if (g.quals === 'passed' && (g.dissertation ?? 0) >= 100 && y >= 4) {
        note(s, g, `You defended your dissertation with ${g.pubs} paper${g.pubs === 1 ? '' : 's'}. Dr. ${s.character.lastName}!`, 'good')
        jobMarket(s, rng, g)
        return 'done'
      }
      if (y >= 8) {
        note(s, g, 'Eight years in, your funding ran out. You left with a master’s degree.', 'bad')
        return 'out'
      }
      break
    }
    case 'law': {
      if (y === 1) {
        g.rank = clamp(Math.round(100 - (b - 50) * 1.8 + rng.int(-15, 15)), 1, 99)
        note(s, g, `First-year grades are in: you're in the top ${g.rank}% of your class.`, g.rank <= 25 ? 'good' : 'neutral')
        if (g.rank <= 10) {
          g.honors.push('Law review')
          note(s, g, 'You made law review.', 'good')
        }
      }
      if (y === 2) {
        const big = (g.rank ?? 50) <= (elite(g) ? 50 : 15)
        g.summer = big ? rng.pick(BIG_LAW) : rng.pick(MID_LAW)
        note(s, g, `You spent the summer at ${g.summer}${big ? ' as a summer associate, at $4,000 a week' : ''}.`, big ? 'good' : 'neutral')
        if (big) {
          s.money += 40_000
          s.lastYear.income += 40_000
        }
      }
      if (y >= GRAD_YEARS.law) {
        if (g.summer && BIG_LAW.includes(g.summer)) g.honors.push(`Offer from ${g.summer}`)
        if ((g.rank ?? 50) <= (elite(g) ? 10 : 3)) {
          g.honors.push('Federal clerkship')
          note(s, g, 'A federal judge picked you as a law clerk.', 'good')
        }
        return 'done'
      }
      break
    }
    case 'medicine': {
      if (y === 2 || (y === 3 && g.step1 === 'fail')) {
        const pass = rng.chance(Math.min(0.98, 0.7 + s.stats.smarts / 300))
        g.step1 = pass ? 'pass' : 'fail'
        if (!pass) {
          s.education.yearsInStage -= 1
          note(s, g, 'You failed USMLE Step 1 and have to repeat the year.', 'bad')
          break
        }
        note(s, g, 'You passed USMLE Step 1.', 'good')
      }
      if (y === 3 && g.step1 === 'pass' && !g.step2) {
        g.step2 = clamp(Math.round(200 + b * 0.6 + rng.int(-12, 12)), 190, 280)
        note(s, g, `You scored ${g.step2} on USMLE Step 2 CK.`, g.step2 >= 250 ? 'good' : 'neutral')
      }
      if (y >= GRAD_YEARS.medicine) {
        g.specialty ??= 'internal'
        const sp = SPECIALTIES[g.specialty]
        const score = (g.step2 ?? 230) + (elite(g) ? 6 : 0) + rng.int(-8, 8)
        if (score >= sp.need) {
          const where = score >= sp.need + 12 ? rng.pick(['Johns Hopkins', 'Mass General', 'UCSF', 'Mayo Clinic', 'NewYork-Presbyterian', 'Stanford']) : rng.pick(['a university hospital', 'a strong regional program', 'a county hospital'])
          g.match = `${sp.label} at ${where}`
          g.honors.push(`Matched: ${g.match}`)
          note(s, g, `Match Day: you matched into ${g.match}!`, 'good')
        } else {
          g.match = 'Internal medicine (fallback)'
          note(s, g, `Match Day: you didn't match into ${sp.label.toLowerCase()}. You scrambled into internal medicine.`, 'bad')
        }
        return 'done'
      }
      break
    }
    case 'mba': {
      if (y === 1) {
        const top = elite(g) ? b >= 55 : b >= 80
        g.summer = top ? rng.pick(MBA_TOP) : rng.pick(MBA_MID)
        s.money += top ? 35_000 : 15_000
        s.lastYear.income += top ? 35_000 : 15_000
        note(s, g, `You spent the MBA summer at ${g.summer}.`, top ? 'good' : 'neutral')
      }
      if (y >= GRAD_YEARS.mba) {
        if (g.summer && rng.chance(0.7)) {
          g.honors.push(`Offer from ${g.summer}`)
          note(s, g, `${g.summer} made you a full-time offer.`, 'good')
        }
        return 'done'
      }
      break
    }
    default: {
      if (y >= GRAD_YEARS[g.program]) {
        const boards: Partial<Record<GradProgram, string>> = { dentistry: 'Dental boards (INBDE)', pharmacy: 'Pharmacy boards (NAPLEX)', veterinary: 'Veterinary boards (NAVLE)', physical_therapy: 'PT boards (NPTE)' }
        if (boards[g.program]) {
          if (rng.chance(0.75 + s.stats.smarts / 400)) {
            g.honors.push(`Passed the ${boards[g.program]}`)
            note(s, g, `You passed the ${boards[g.program]}.`, 'good')
          } else note(s, g, `You failed the ${boards[g.program]} the first time. You'll pass on the retake.`, 'bad')
        } else if (s.education.grades >= 85) {
          g.honors.push('Thesis with distinction')
          note(s, g, 'Your master’s thesis earned distinction.', 'good')
        }
        return 'done'
      }
    }
  }
  delete g.push
  return null
}

/** The academic job market after a PhD. */
function jobMarket(s: GameState, rng: Rng, g: GradLife) {
  const score = (g.pubs ?? 0) * 8 + (g.advisor?.kind === 'famous' ? 15 : 0) + (elite(g) ? 15 : 0) + g.honors.length * 5 + rng.int(-10, 10)
  const top = ['Harvard University', 'Stanford University', 'MIT', 'Princeton University', 'University of Chicago', 'UC Berkeley', 'Yale University']
  const good = ['University of Michigan', 'University of Wisconsin', 'University of Illinois', 'Ohio State University', 'University of Washington', 'Purdue University', 'UC Davis']
  g.offer =
    score >= 70
      ? { kind: 'tenure', where: rng.pick(top) }
      : score >= 42
        ? { kind: 'tenure', where: rng.pick(good) }
        : score >= 22
          ? { kind: 'postdoc', where: rng.pick([...top, ...good]) }
          : { kind: 'industry', where: rng.pick(['a pharma company', 'a tech company', 'a national lab', 'a research institute']) }
  const what = g.offer.kind === 'tenure' ? `a tenure-track assistant professor job at ${g.offer.where}` : g.offer.kind === 'postdoc' ? `a postdoc at ${g.offer.where}` : `a research scientist job at ${g.offer.where}`
  mail(s, 'Academic job market', 'You have an offer', `After interviews and job talks, you got ${what}. Accept it from the School tab.`, 'good')
}

// ---------- Actions ----------

const live = (s: GameState) => (s.education.stage === 'grad_school' ? s.education.grad : undefined)

export function pickAdvisor(s: GameState, rng: Rng, kind: AdvisorKind): Outcome | null {
  const g = live(s)
  if (!g || g.program !== 'phd' || g.advisor) return null
  const name = `Professor ${rng.pick(PROFS)}`
  const ok = kind !== 'famous' || rng.chance(0.35 + s.stats.smarts / 200 + (elite(g) ? 0 : -0.1))
  if (!ok) return { text: `${name}'s famous lab had no room for you this year. Try again, or pick someone else.`, tone: 'bad' }
  return { text: `You joined ${name}'s lab. ${ADVISORS[kind].blurb}`, tone: 'good', apply: (st) => void (st.education.grad!.advisor = { kind, name }) }
}

export function pushResearch(s: GameState): Outcome | null {
  const g = live(s)
  if (!g || g.program !== 'phd' || g.push) return null
  return { text: 'You lived in the lab this year: nights, weekends, holidays.', tone: 'neutral', stats: { happiness: -4, health: -2 }, apply: (st) => void (st.education.grad!.push = true) }
}

export function teach(s: GameState): Outcome | null {
  const g = live(s)
  if (!g) return null
  return { text: `You taught a section of undergrads for ${fmtMoney(TA_PAY)}.`, tone: 'good', money: TA_PAY, grades: -2 }
}

export function specialtyProblem(s: GameState): string | null {
  const g = live(s)
  if (!g || g.program !== 'medicine') return 'Medical students only.'
  if (s.education.yearsInStage >= GRAD_YEARS.medicine) return 'Too late.'
  return null
}

export function chooseSpecialty(s: GameState, sp: Specialty): Outcome | null {
  if (specialtyProblem(s) || !SPECIALTIES[sp]) return null
  return { text: `You're aiming for ${SPECIALTIES[sp].label.toLowerCase()}.`, tone: 'neutral', apply: (st) => void (st.education.grad!.specialty = sp) }
}

export const canMasterOut = (s: GameState) => !!live(s) && live(s)!.program === 'phd' && s.education.yearsInStage >= 2

export function masterOut(s: GameState): Outcome | null {
  if (!canMasterOut(s)) return null
  return {
    text: 'You left your PhD program with a master’s degree.',
    tone: 'neutral',
    apply: (st) => {
      const e = st.education
      if (!e.degrees.includes('masters')) e.degrees.push('masters')
      e.grad!.done = true
      e.grad!.log.push(`${st.character.age}: left with a master’s`)
      e.stage = null
      e.gradProgram = undefined
      e.tuitionPlan = undefined
    },
  }
}

/** Take the job the PhD job market gave you. */
export function acceptOffer(s: GameState): Outcome | null {
  const g = s.education.grad
  if (!g?.offer || !g.done || s.education.stage) return null
  const careerId = g.offer.kind === 'tenure' ? 'professor' : 'scientist'
  const c = CAREERS_BY_ID[careerId]
  if (!c) return null
  const level = g.offer.kind === 'tenure' ? 1 : 0
  const salary = Math.round(c.ladder[level].salary * (startingPay(s, c) / c.ladder[0].salary))
  const title = c.ladder[level].title
  return {
    text: `You took the job: ${aOrAn(title)}${g.offer.kind === 'industry' ? '' : ` at ${g.offer.where}`}, ${fmtMoney(salary)} a year.`,
    tone: 'good',
    stats: { happiness: 8 },
    apply: (st) => {
      st.job = { careerId, level, salary, performance: 60, yearsAtLevel: 0, yearsInCareer: 0 }
      delete st.education.grad!.offer
    },
  }
}

export type GradAction =
  | { type: 'grad_advisor'; kind: AdvisorKind }
  | { type: 'grad_push' }
  | { type: 'grad_teach' }
  | { type: 'grad_specialty'; specialty: Specialty }
  | { type: 'grad_master_out' }
  | { type: 'grad_accept' }

export const GRAD_TYPES: string[] = ['grad_advisor', 'grad_push', 'grad_teach', 'grad_specialty', 'grad_master_out', 'grad_accept']

export function gradAction(s: GameState, rng: Rng, a: GradAction): Outcome | null {
  switch (a.type) {
    case 'grad_advisor':
      return pickAdvisor(s, rng, a.kind)
    case 'grad_push':
      return pushResearch(s)
    case 'grad_teach':
      return teach(s)
    case 'grad_specialty':
      return chooseSpecialty(s, a.specialty)
    case 'grad_master_out':
      return masterOut(s)
    case 'grad_accept':
      return acceptOffer(s)
  }
}

export const gradKey = (a: GradAction): string | null => (a.type === 'grad_teach' || a.type === 'grad_advisor' ? a.type : null)

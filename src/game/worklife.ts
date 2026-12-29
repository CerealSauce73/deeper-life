import { ENTRY_DIFFICULTY, employerOptions, entryPay, hasEmployers, rungTitle, rungsOf, startAt, type Employer, type TrackId } from './employers'
import { CAREERS_BY_ID, leaveJob, applyForJob, hireChance, jobTitle, missingRequirement, payCap, promote, startingPay } from './careers'
import type { GameEvent } from './events'
import { mail } from './inbox'
import { hasLicense } from './licenses'
import { randomFirstName, randomLastName } from './names'
import { wageFactor } from './places'
import type { Rng } from './rng'
import type { GameState, Job, Outcome } from './types'
import { addLog, aOrAn, clamp, fmtMoney } from './util'

// ---------- How you work ----------

export type Hours = 'part' | 'normal' | 'overtime'
export type Focus = 'quality' | 'speed' | 'politics'

export const HOURS: Record<Hours, { label: string; pay: number; blurb: string }> = {
  part: { label: 'Part-time', pay: 0.6, blurb: '60% pay. More free time, slower career.' },
  normal: { label: 'Normal hours', pay: 1, blurb: 'A regular week.' },
  overtime: { label: 'Overtime', pay: 1.15, blurb: '15% more pay and faster progress, but it wears on your health and mood.' },
}
export const FOCUS: Record<Focus, { label: string; blurb: string }> = {
  quality: { label: 'Do great work', blurb: 'Steady performance, and your boss notices.' },
  speed: { label: 'Move fast', blurb: 'Gets more done, with the odd costly mistake.' },
  politics: { label: 'Office politics', blurb: 'Win over your boss. Less real work.' },
}

export interface Boss {
  name: string
  /** 0-100: how they feel about you. */
  mood: number
}

export const hoursOf = (j: Job): Hours => j.hours ?? 'normal'
export const focusOf = (j: Job): Focus => j.focus ?? 'quality'
/** What you're actually paid this year, after hours. */
export const paidSalary = (s: GameState) => (s.job ? Math.round(s.job.salary * HOURS[hoursOf(s.job)].pay) : 0)

function ensureBoss(rng: Rng, j: Job): Boss | undefined {
  if (j.freelance) return undefined
  return (j.boss ??= { name: `${randomFirstName(rng, rng.pick(['male', 'female']))} ${randomLastName(rng)}`, mood: rng.int(40, 65) })
}

export const bossMood = (m: number) => (m >= 80 ? 'loves you' : m >= 60 ? 'likes you' : m >= 40 ? 'is neutral on you' : m >= 20 ? 'is annoyed with you' : "can't stand you")

/** Yearly: hours, focus and your boss shape how the year goes. */
export function workTick(s: GameState, rng: Rng) {
  const j = s.job
  if (!j || j.businessId) return
  const c = CAREERS_BY_ID[j.careerId]
  const hours = hoursOf(j)
  if (hours === 'part') {
    j.performance = clamp(j.performance - 3)
    s.stats.happiness = clamp(s.stats.happiness + 3)
  } else if (hours === 'overtime') {
    j.performance = clamp(j.performance + 7)
    s.stats.happiness = clamp(s.stats.happiness - 4)
    s.stats.health = clamp(s.stats.health - 2)
  }
  if (j.remote) s.stats.happiness = clamp(s.stats.happiness + 3)
  if (j.freelance) {
    // Feast or famine.
    const base = j.freelanceBase ?? j.salary
    j.freelanceBase = base
    j.salary = Math.round(base * rng.float(0.5, 1.5))
    return
  }
  const boss = ensureBoss(rng, j)!
  const focus = focusOf(j)
  if (focus === 'quality') j.performance = clamp(j.performance + 2)
  if (focus === 'speed') {
    j.performance = clamp(j.performance + 4)
    if (rng.chance(0.12)) {
      j.performance = clamp(j.performance - 12)
      addLog(s, 'You rushed a big project and made a costly mistake.', 'bad')
    }
  }
  boss.mood = clamp(boss.mood + (j.performance - 55) / 10 + (focus === 'politics' ? 7 : focus === 'quality' ? 2 : 0) - (j.remote ? 2 : 0) + rng.int(-5, 5))
  if (boss.mood < 20) j.performance = clamp(j.performance - 5)
  // A boss in your corner pushes for you.
  if (!c.partTime && !j.employer && boss.mood >= 80 && j.performance >= 60 && j.yearsAtLevel >= 2 && j.level < c.ladder.length - 1 && rng.chance(0.25)) {
    promote(j, wageFactor(s))
    addLog(s, `${boss.name} pushed for you, and you were promoted to ${jobTitle(j)}!`, 'good')
    mail(s, 'Human Resources', `Promotion: ${jobTitle(j)}`, `Congratulations! Your new salary is ${fmtMoney(j.salary)} a year.`, 'good')
  }
  // Reviews every other year, once you're past your first.
  if (!c.partTime && s.character.age >= 18 && j.yearsInCareer >= 1 && j.yearsInCareer % 2 === 1) s.scheduled.push({ eventId: 'perf_review', atAge: s.character.age })
  // A new boss now and then.
  if (rng.chance(0.06)) {
    const old = boss.name
    delete j.boss
    const next = ensureBoss(rng, j)!
    addLog(s, `${old} left the company. Your new boss is ${next.name}.`, 'neutral')
  }
}

export function rating(j: Job): { label: string; reason: string; good: boolean } {
  const boss = j.boss?.mood ?? 50
  const score = j.performance * 0.7 + boss * 0.3
  const why = [
    hoursOf(j) === 'overtime' ? 'you put in the hours' : hoursOf(j) === 'part' ? 'you are only part-time' : null,
    focusOf(j) === 'quality' ? 'your work is careful' : focusOf(j) === 'speed' ? 'you get a lot done, if a little sloppily' : 'you know how to work the room',
    j.remote ? 'they rarely see you in person' : null,
    boss >= 70 ? 'your boss is a fan' : boss < 30 ? 'your boss has doubts about you' : null,
  ].filter(Boolean)
  const label = score >= 75 ? 'Exceeds expectations' : score >= 50 ? 'Meets expectations' : 'Needs improvement'
  return { label, reason: why.join(', '), good: score >= 75 }
}

// ---------- Side moves ----------

export type WorkMove = 'course' | 'project' | 'mentor' | 'remote' | 'freelance' | 'office'

export const WORK_MOVES: Record<WorkMove, { label: string; blurb: string }> = {
  course: { label: 'Take a course ($1,500)', blurb: 'Sharpen your skills. Performance and smarts up.' },
  project: { label: 'Ask for a big project', blurb: 'A chance to shine, or to fall on your face.' },
  mentor: { label: 'Mentor someone', blurb: 'Help a junior coworker. Bosses like leaders.' },
  remote: { label: 'Ask to work remote', blurb: 'Happier, no commute, but out of sight.' },
  office: { label: 'Go back to the office', blurb: "Back in the building, back in the boss's view." },
  freelance: { label: 'Go freelance', blurb: 'Be your own boss. Pay swings every year.' },
}

export function workMoves(s: GameState): WorkMove[] {
  const j = s.job
  if (!j) return []
  const c = CAREERS_BY_ID[j.careerId]
  const list: WorkMove[] = []
  if (s.character.age >= 18) list.push('course')
  if (!j.freelance) list.push('project', 'mentor')
  if (!j.freelance && !c.partTime) list.push(j.remote ? 'office' : 'remote')
  if (!j.freelance && !c.partTime && j.yearsInCareer >= 3) list.push('freelance')
  return list
}

function workMove(s: GameState, rng: Rng, move: WorkMove): Outcome | null {
  if (!workMoves(s).includes(move)) return null
  const j = s.job!
  const boss = (d: number) => (g: GameState) => void (g.job?.boss && (g.job.boss.mood = clamp(g.job.boss.mood + d)))
  switch (move) {
    case 'course':
      if (s.money < 1_500) return null
      return {
        text: `You took a course in ${rng.pick(['leadership', 'Excel', 'public speaking', 'project management', 'negotiation'])}.`,
        tone: 'good',
        money: -1_500,
        performance: 6,
        stats: { smarts: 2 },
      }
    case 'project':
      return rng.chance(0.35 + j.performance / 200)
        ? { text: 'You asked for a big project and nailed it. Leadership noticed.', tone: 'good', performance: 14, stats: { happiness: 4 }, apply: boss(10) }
        : { text: 'You took on a big project and it went sideways.', tone: 'bad', performance: -10, stats: { happiness: -4 }, apply: boss(-8) }
    case 'mentor':
      return { text: 'You took a new hire under your wing.', tone: 'good', stats: { happiness: 3 }, performance: 2, apply: boss(5) }
    case 'remote':
      return rng.chance(0.3 + j.performance / 200)
        ? { text: 'Your boss approved working from home. Goodbye, commute.', tone: 'good', stats: { happiness: 4 }, apply: (g) => void (g.job && (g.job.remote = true)) }
        : { text: "Your boss said remote work isn't an option.", tone: 'bad', stats: { happiness: -2 } }
    case 'office':
      return { text: 'You went back to working in the office.', tone: 'neutral', apply: (g) => void (g.job && delete g.job.remote) }
    case 'freelance':
      return {
        text: `You left your employer to freelance as ${aOrAn(jobTitle(j))}. No boss, no guaranteed paycheck.`,
        tone: 'neutral',
        stats: { happiness: 5 },
        apply: (g) => {
          const x = g.job!
          x.freelance = true
          x.freelanceBase = Math.round(x.salary * 0.9)
          delete x.boss
          delete x.remote
        },
      }
  }
}

// ---------- Interviews and offers ----------

const QUESTIONS = [
  'Tell me about a time you failed.',
  'Why do you want to work here?',
  'Where do you see yourself in five years?',
  'What is your biggest weakness?',
  'How do you handle a difficult coworker?',
  'Walk me through a tough problem you solved.',
]

/** Full-time jobs go through an interview popup; part-time jobs and teens don't. */
export function applyWithInterview(s: GameState, rng: Rng, careerId: string, employer?: number): Outcome | null {
  const c = CAREERS_BY_ID[careerId]
  if (!c || c.partTime || s.character.age < 18) return applyForJob(s, rng, careerId)
  if (missingRequirement(s, c) || s.military?.status === 'active') return null
  // Office careers are at a named company or firm.
  const pick = employer !== undefined ? employerOptions(s, careerId)[employer] : undefined
  if (hasEmployers(careerId) && !pick) return null
  const emp: Record<string, string> = { interview_emp: pick ? JSON.stringify(pick) : '' }
  const title = pick ? rungTitle(rungsOf(pick.track, pick.employer.size)[0], pick.employer.size) : c.ladder[0].title
  return {
    text: `You landed an interview for ${title}${pick ? ` at ${pick.employer.name}` : ''}.`,
    tone: 'neutral',
    next: 'job_interview',
    flags: { interview: careerId, interview_q: rng.int(0, QUESTIONS.length - 1), ...emp },
  }
}

const interviewCareer = (s: GameState) => CAREERS_BY_ID[String(s.flags.interview ?? '')]
const interviewEmp = (s: GameState): { track: TrackId; employer: Employer } | undefined =>
  typeof s.flags.interview_emp === 'string' && s.flags.interview_emp ? JSON.parse(s.flags.interview_emp) : undefined
/** The job you're interviewing for, and where. */
const offerTitle = (s: GameState) => {
  const e = interviewEmp(s)
  if (e) return `${rungTitle(rungsOf(e.track, e.employer.size)[0], e.employer.size)} at ${e.employer.name}`
  return interviewCareer(s)?.ladder[0].title ?? 'the job'
}

function answer(s: GameState, rng: Rng, bonus: number): Outcome {
  const c = interviewCareer(s)
  if (!c) return { text: 'The interview was canceled.', tone: 'neutral' }
  const emp = interviewEmp(s)
  const p = Math.max(0.03, Math.min(0.95, hireChance(s, c) + bonus - (emp ? ENTRY_DIFFICULTY[emp.employer.size] : 0)))
  if (!rng.chance(p))
    return { text: `They went with someone else for the ${offerTitle(s)} job.`, tone: 'bad', stats: { happiness: -3 }, apply: (g) => void (delete g.flags.interview, delete g.flags.interview_emp) }
  return { text: 'They called back with an offer!', tone: 'good', next: 'job_offer', flags: { offer_salary: emp ? entryPay(s, c.id, emp.track, emp.employer) : startingPay(s, c) } }
}

function takeOffer(g: GameState, salary: number, remote = false) {
  const c = interviewCareer(g)
  if (!c) return
  const title = offerTitle(g)
  const emp = interviewEmp(g)
  if (g.job) leaveJob(g)
  if (emp) startAt(g, c.id, emp.track, emp.employer, salary, remote)
  else g.job = { careerId: c.id, level: 0, salary, performance: 50, yearsAtLevel: 0, yearsInCareer: 0, ...(remote ? { remote: true } : {}) }
  mail(
    g,
    emp ? `${emp.employer.name} Human Resources` : 'Human Resources',
    `Offer letter: ${title}`,
    `We're pleased to offer you the position of ${title} at a starting salary of ${fmtMoney(salary)} a year. Welcome aboard!`,
    'good',
  )
  delete g.flags.interview
  delete g.flags.interview_emp
  delete g.flags.offer_salary
  delete g.flags.interview_q
}

// ---------- Side hustles ----------

export type HustleId = 'dog_walking' | 'crafts' | 'reselling' | 'tutoring' | 'freelance_gigs' | 'rideshare' | 'delivery'

export interface Hustle {
  id: HustleId
  /** 0-100: how established it is. */
  level: number
  since: number
}

export const HUSTLES: Record<HustleId, { label: string; blurb: string; minAge: number; pay: [number, number]; start?: number; needs?: 'drivers' | 'smarts' }> = {
  dog_walking: { label: 'Dog walking', blurb: "Walk the neighbors' dogs.", minAge: 10, pay: [400, 4_000] },
  crafts: { label: 'Sell crafts online', blurb: 'Candles, jewelry, prints.', minAge: 12, pay: [300, 12_000], start: 200 },
  reselling: { label: 'Reselling', blurb: 'Flip thrift-store finds and sneakers.', minAge: 14, pay: [-1_000, 18_000], start: 500 },
  tutoring: { label: 'Tutoring', blurb: 'Help kids with homework. Needs good smarts.', minAge: 16, pay: [1_500, 14_000], needs: 'smarts' },
  freelance_gigs: { label: 'Freelance gigs', blurb: 'Design, writing, coding jobs online.', minAge: 16, pay: [1_000, 30_000], needs: 'smarts' },
  delivery: { label: 'Food delivery', blurb: 'Deliver takeout on your own schedule.', minAge: 18, pay: [3_000, 14_000], needs: 'drivers' },
  rideshare: { label: 'Rideshare driving', blurb: 'Drive people around at night.', minAge: 21, pay: [4_000, 20_000], needs: 'drivers' },
}
export const MAX_HUSTLES = 2

export const hustlesOf = (s: GameState): Hustle[] => s.hustles ?? []

export function hustleProblem(s: GameState, id: HustleId): string | null {
  const h = HUSTLES[id]
  if (s.character.age < h.minAge) return `Age ${h.minAge}+`
  if (hustlesOf(s).some((x) => x.id === id)) return 'Already doing it'
  if (hustlesOf(s).length >= MAX_HUSTLES) return `Two at a time`
  if (h.needs === 'drivers' && !hasLicense(s, 'drivers')) return "Needs a driver's license"
  if (h.needs === 'smarts' && s.stats.smarts < 60) return 'Needs 60+ smarts'
  if (h.start && s.money < h.start) return `Costs ${fmtMoney(h.start)} to start`
  return null
}

/** Yearly hustle income. Each one costs a little free time. */
export function hustleTick(s: GameState, rng: Rng): number {
  let total = 0
  for (const x of hustlesOf(s)) {
    const h = HUSTLES[x.id]
    x.level = clamp(x.level + rng.int(3, 9) + (h.needs === 'smarts' ? Math.round((s.stats.smarts - 60) / 10) : 0))
    const base = h.pay[0] + (h.pay[1] - h.pay[0]) * (x.level / 100)
    total += Math.round(base * rng.float(0.7, 1.2))
    s.stats.happiness = clamp(s.stats.happiness - 1)
  }
  return total
}

// ---------- Events ----------

export const WORKLIFE_EVENTS: GameEvent[] = [
  {
    id: 'job_interview',
    scheduledOnly: true,
    checkWhen: true,
    when: (s) => !!interviewCareer(s),
    text: (s) => `Interview for ${offerTitle(s)}. They ask: "${QUESTIONS[Number(s.flags.interview_q) || 0]}"`,
    choices: [
      { label: 'Tell a great story', resolve: (s, rng) => answer(s, rng, (s.stats.smarts - 50) / 200 + (s.stats.happiness - 50) / 300) },
      { label: 'Be honest and humble', resolve: (s, rng) => answer(s, rng, 0.03) },
      { label: 'Turn on the charm', resolve: (s, rng) => answer(s, rng, (s.stats.looks - 50) / 160) },
      { label: 'Wing it', resolve: (s, rng) => answer(s, rng, rng.chance(0.5) ? 0.12 : -0.15) },
    ],
  },
  {
    id: 'job_offer',
    scheduledOnly: true,
    checkWhen: true,
    when: (s) => !!interviewCareer(s) && typeof s.flags.offer_salary === 'number',
    text: (s) => `They offer you ${fmtMoney(Number(s.flags.offer_salary))} a year to start as ${aOrAn(offerTitle(s))}.`,
    choices: [
      {
        label: 'Accept',
        resolve: (s) => ({
          text: `You were hired as ${aOrAn(offerTitle(s))}, earning ${fmtMoney(Number(s.flags.offer_salary))} a year.`,
          tone: 'good',
          stats: { happiness: 6 },
          apply: (g) => takeOffer(g, Number(s.flags.offer_salary)),
        }),
      },
      {
        label: 'Negotiate for more',
        resolve: (s, rng) => {
          const pay = Number(s.flags.offer_salary)
          const roll = rng.next()
          if (roll < 0.15)
            return {
              text: 'They pulled the offer. Ouch.',
              tone: 'bad',
              stats: { happiness: -8 },
              apply: (g) => {
                delete g.flags.interview
                delete g.flags.offer_salary
                delete g.flags.interview_emp
              },
            }
          const more = roll < 0.6 + s.stats.smarts / 500 ? Math.round(pay * rng.float(1.05, 1.15)) : pay
          return {
            text: more > pay ? `They came up to ${fmtMoney(more)}. You took it.` : `They held firm at ${fmtMoney(pay)}. You took it anyway.`,
            tone: 'good',
            stats: { happiness: 6 },
            apply: (g) => takeOffer(g, more),
          }
        },
      },
      {
        label: 'Ask to work remote',
        resolve: (s, rng) =>
          rng.chance(0.5)
            ? { text: 'They agreed to let you work remote. You signed.', tone: 'good', stats: { happiness: 8 }, apply: (g) => takeOffer(g, Number(s.flags.offer_salary), true) }
            : { text: 'Remote was a no, but you took the job.', tone: 'neutral', stats: { happiness: 4 }, apply: (g) => takeOffer(g, Number(s.flags.offer_salary)) },
      },
      {
        label: 'Turn it down',
        resolve: () => ({
          text: 'You turned the offer down.',
          tone: 'neutral',
          apply: (g) => {
            delete g.flags.interview
            delete g.flags.offer_salary
            delete g.flags.interview_emp
          },
        }),
      },
    ],
  },
  {
    id: 'perf_review',
    scheduledOnly: true,
    checkWhen: true,
    when: (s) => !!s.job && !s.job.freelance,
    text: (s) => {
      if (!s.job) return 'Performance review.'
      const r = rating(s.job)
      return `Performance review with ${s.job!.boss?.name ?? 'your boss'}: "${r.label}." The reasons: ${r.reason}.`
    },
    choices: [
      {
        label: 'Thank them',
        resolve: (s) => ({
          text: 'You thanked your boss for the feedback.',
          tone: 'neutral',
          apply: (g) => void (g.job?.boss && (g.job.boss.mood = clamp(g.job.boss.mood + 3))),
          performance: rating(s.job!).good ? 2 : 0,
        }),
      },
      {
        label: 'Ask for a raise',
        resolve: (s, rng) => {
          const r = rating(s.job!)
          const cap = payCap(s, s.job!)
          if (s.job!.salary >= cap) return { text: "Your boss said you're already at the top of the pay band.", tone: 'neutral' }
          if (r.good && rng.chance(0.7))
            return { text: 'You got an 8% raise.', tone: 'good', stats: { happiness: 5 }, apply: (g) => void (g.job && (g.job.salary = Math.min(cap, Math.round(g.job.salary * 1.08)))) }
          return { text: 'Your boss said not this year.', tone: 'bad', stats: { happiness: -3 }, apply: (g) => void (g.job?.boss && (g.job.boss.mood = clamp(g.job.boss.mood - 4))) }
        },
      },
      {
        label: 'Push back on the rating',
        resolve: (_s, rng) =>
          rng.chance(0.3)
            ? { text: 'Your boss reconsidered and bumped your rating.', tone: 'good', performance: 6 }
            : { text: 'Your boss did not like being challenged.', tone: 'bad', apply: (g) => void (g.job?.boss && (g.job.boss.mood = clamp(g.job.boss.mood - 10))) },
      },
    ],
  },
  {
    id: 'hustle_moment',
    minAge: 12,
    cooldown: 3,
    weight: 0.8,
    when: (s) => hustlesOf(s).length > 0,
    text: (s) => `Your ${HUSTLES[hustlesOf(s)[0].id].label.toLowerCase()} side hustle is taking off. A customer wants a big order.`,
    choices: [
      {
        label: 'Take it on',
        resolve: (s, rng) =>
          rng.chance(0.7)
            ? { text: 'You pulled it off and earned a great review.', tone: 'good', money: rng.int(5, 30) * 100, apply: (g) => void (hustlesOf(g)[0].level = clamp(hustlesOf(g)[0].level + 10)) }
            : { text: 'You overpromised and had to refund them.', tone: 'bad', stats: { happiness: -4 }, performance: s.job ? -3 : undefined },
      },
      { label: 'Say you are booked', resolve: () => ({ text: 'You passed on it.', tone: 'neutral' }) },
    ],
  },
]

// ---------- Actions ----------

export type WorkAction =
  | { type: 'job_hours'; hours: Hours }
  | { type: 'job_focus'; focus: Focus }
  | { type: 'work_move'; move: WorkMove }
  | { type: 'start_hustle'; hustle: HustleId }
  | { type: 'stop_hustle'; hustle: HustleId }
export const WORK_TYPES = ['job_hours', 'job_focus', 'work_move', 'start_hustle', 'stop_hustle']

export function workAction(s: GameState, rng: Rng, a: WorkAction): Outcome | null {
  const j = s.job
  switch (a.type) {
    case 'job_hours':
      if (!j || hoursOf(j) === a.hours) return null
      return { text: `You switched to ${HOURS[a.hours].label.toLowerCase()}.`, tone: 'neutral', apply: (g) => void (g.job!.hours = a.hours) }
    case 'job_focus':
      if (!j || focusOf(j) === a.focus || j.freelance) return null
      return { text: `This year at work you'll focus on: ${FOCUS[a.focus].label.toLowerCase()}.`, tone: 'neutral', apply: (g) => void (g.job!.focus = a.focus) }
    case 'work_move':
      return workMove(s, rng, a.move)
    case 'start_hustle': {
      if (hustleProblem(s, a.hustle)) return null
      const h = HUSTLES[a.hustle]
      return {
        text: `You started a side hustle: ${h.label.toLowerCase()}.`,
        tone: 'good',
        money: -(h.start ?? 0),
        apply: (g) => void (g.hustles = [...hustlesOf(g), { id: a.hustle, level: 5, since: g.character.age }]),
      }
    }
    case 'stop_hustle':
      if (!hustlesOf(s).some((x) => x.id === a.hustle)) return null
      return { text: `You gave up ${HUSTLES[a.hustle].label.toLowerCase()}.`, tone: 'neutral', apply: (g) => void (g.hustles = hustlesOf(g).filter((x) => x.id !== a.hustle)) }
  }
}

export const workKey = (a: WorkAction): string | null => (a.type === 'work_move' ? `work:${a.move}` : a.type === 'start_hustle' || a.type === 'stop_hustle' ? `hustle:${a.hustle}` : null)

// Helping the people you know find work: a referral, a call to someone you know, or a job at your own company.
import { remember } from './bonds'
import { CAREERS } from './careers'
import type { Rng } from './rng'
import type { Business, GameState, Outcome, Relative } from './types'
import { aOrAn, fmtMoney } from './util'

/** People whose jobs the game keeps track of. */
const TRACKED = ['mother', 'father', 'sibling', 'friend', 'child', 'aunt_uncle', 'grandparent', 'partner', 'spouse']

const careerById = (id: string) => CAREERS.find((c) => c.id === id)
const hasPartnerIncome = (p: Relative) => p.relation === 'partner' || p.relation === 'spouse'

/** Out of work and of working age. */
export function needsWork(p: Relative) {
  if (!p.alive || p.age < 18 || p.age >= 65 || !TRACKED.includes(p.relation)) return false
  if (hasPartnerIncome(p)) return !p.income
  // Someone whose life the game hasn't filled in yet isn't known to be out of work.
  return !!p.life && !p.life.job && !p.life.retired
}

/** Companies you run that could take someone on. */
export const hiringBusinesses = (s: GameState): Business[] => s.businesses.filter((b) => b.ceo && b.lastYear.revenue > 0)

/**
 * How much pull you have: a good job, a company of your own, people with money and pull in your contacts, and fame.
 * 0 means you can't really help; 1 is a phone call that gets anyone hired.
 */
export function clout(s: GameState) {
  if (s.character.age < 18) return 0
  const job = s.job ? careerById(s.job.careerId) : undefined
  const rung = job && s.job ? (s.job.level + 1) / job.ladder.length : 0
  const owner = hiringBusinesses(s).length ? 0.25 : 0
  const contacts = Math.min(0.25, (s.network?.contacts.length ?? 0) / 40)
  const fame = Math.min(0.25, s.renown.fame / 300)
  return Math.min(1, rung * 0.35 + owner + contacts + fame)
}

export const findWorkOdds = (s: GameState) => Math.min(0.95, 0.2 + clout(s) * 0.75)

function pickCareer(s: GameState, rng: Rng, pull: number) {
  // Someone you know can open doors in your own field first.
  const mine = s.job ? careerById(s.job.careerId) : undefined
  const open = CAREERS.filter((c) => !c.hidden && !c.partTime && !c.license && !c.degree && c.difficulty <= 0.4 + pull * 0.5)
  const career = mine && !mine.license && rng.chance(0.5) ? mine : rng.pick(open.length ? open : CAREERS.filter((c) => !c.hidden && !c.partTime))
  const rung = Math.min(career.ladder.length - 1, pull >= 0.7 ? 2 : pull >= 0.4 ? 1 : 0)
  return career.ladder[rung]
}

/** Make some calls and put in a word for them. */
export function helpFindWork(s: GameState, rng: Rng, p: Relative): Outcome | null {
  if (!needsWork(p) || s.character.age < 18) return null
  const pull = clout(s)
  if (!rng.chance(findWorkOdds(s))) {
    return {
      text: `You made some calls for ${p.firstName}, but nothing came of it this year. ${p.firstName} was grateful you tried.`,
      tone: 'neutral',
      closenessById: { [p.id]: 3 },
    }
  }
  const job = pickCareer(s, rng, pull)
  const salary = Math.round(job.salary * (0.95 + rng.next() * 0.15))
  return {
    text: `You put in a word for ${p.firstName}, and it worked: ${p.firstName} was hired as ${aOrAn(job.title)}${hasPartnerIncome(p) ? `, making ${fmtMoney(salary)} a year` : ''}.`,
    tone: 'good',
    stats: { happiness: 4 },
    closenessById: { [p.id]: 12 },
    apply: (g) => {
      const q = g.family.find((r) => r.id === p.id)!
      if (hasPartnerIncome(q)) q.income = salary
      else q.life = { ...q.life, job: job.title }
      remember(g, q.id, 'You got me a job when I needed one', 3)
    },
  }
}

/** A job at your own company. Nepotism is legal, but the staff notice. */
export function hireThem(s: GameState, p: Relative): Outcome | null {
  const b = [...hiringBusinesses(s)].sort((x, y) => y.lastYear.revenue - x.lastYear.revenue)[0]
  if (!b || !needsWork(p) || s.character.age < 18) return null
  const senior = p.age >= 30 && p.closeness >= 60
  const title = `${senior ? 'manager' : 'staff member'} at ${b.name}`
  const salary = senior ? 70_000 : 40_000
  return {
    text: `You gave ${p.firstName} a job as ${aOrAn(title)}. ${b.name} pays ${p.firstName} ${fmtMoney(salary)} a year.`,
    tone: 'good',
    closenessById: { [p.id]: 15 },
    apply: (g) => {
      const q = g.family.find((r) => r.id === p.id)!
      if (hasPartnerIncome(q)) q.income = salary
      else q.life = { ...q.life, job: title }
      remember(g, q.id, 'You gave me a job at your company', 3)
      const x = g.businesses.find((y) => y.id === b.id)!
      x.reputation = Math.max(0, x.reputation - (senior ? 2 : 1))
    },
  }
}

import { gmSalary, seedFor } from './frontoffice'
import { randomFirst, randomLast } from './nameIdeas'
import { leagueOf, sportsOf, type Team } from './sports'
import type { Rng } from './rng'
import type { GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'

// Hiring a head coach or GM the way teams really do it: a short list of real types of candidates
// (hot coordinators, retreads, college winners, former stars, analytics people), each with a style,
// a track record and an asking price. Their true ability only shows once you interview them or
// they've coached a season for you. Contracts have years; firing someone early pays out the rest.

export type CoachStyle = 'tactician' | 'developer' | 'motivator' | 'players' | 'disciplinarian'
export type GmStyle = 'scout' | 'dealmaker' | 'cap' | 'recruiter' | 'analytics'

export const COACH_STYLES: Record<CoachStyle, { label: string; blurb: string }> = {
  tactician: { label: 'Tactician', blurb: 'Out-schemes opponents: a couple of extra wins a year.' },
  developer: { label: 'Developer', blurb: 'Young players improve faster.' },
  motivator: { label: 'Motivator', blurb: 'Teams play above themselves in the playoffs.' },
  players: { label: "Players' coach", blurb: 'Stars love playing for them; fans warm up too.' },
  disciplinarian: { label: 'Disciplinarian', blurb: 'Fewer mistakes and off-field problems. A steady edge.' },
}
export const GM_STYLES: Record<GmStyle, { label: string; blurb: string }> = {
  scout: { label: 'Scout', blurb: 'Finds talent in the draft.' },
  dealmaker: { label: 'Dealmaker', blurb: 'Wins trades: rivals ask less.' },
  cap: { label: 'Capologist', blurb: 'Keeps stars signed and the cap clean.' },
  recruiter: { label: 'Recruiter', blurb: 'Free agents want to sign.' },
  analytics: { label: 'Analytics', blurb: 'Data edge on game day and in roster building.' },
}

const COACH_BACKGROUNDS: { label: string; skill: [number, number]; noise: number; styles: CoachStyle[]; record: boolean }[] = [
  { label: 'Hot young coordinator', skill: [55, 92], noise: 14, styles: ['tactician', 'developer'], record: false },
  { label: 'Former head coach, fired last year', skill: [50, 82], noise: 5, styles: ['disciplinarian', 'tactician', 'motivator'], record: true },
  { label: 'College champion', skill: [55, 90], noise: 10, styles: ['motivator', 'developer', 'players'], record: false },
  { label: 'Former star player', skill: [40, 85], noise: 15, styles: ['players', 'motivator'], record: false },
  { label: 'Proven winner, between jobs', skill: [78, 97], noise: 3, styles: ['tactician', 'disciplinarian', 'motivator'], record: true },
  { label: 'Assistant on a title team', skill: [50, 85], noise: 10, styles: ['developer', 'tactician', 'players'], record: false },
]
const GM_BACKGROUNDS: { label: string; skill: [number, number]; noise: number; styles: GmStyle[] }[] = [
  { label: 'Rising assistant GM', skill: [55, 88], noise: 12, styles: ['scout', 'analytics'] },
  { label: 'Veteran GM', skill: [60, 92], noise: 4, styles: ['dealmaker', 'cap', 'recruiter'] },
  { label: 'Analytics director', skill: [55, 90], noise: 10, styles: ['analytics', 'cap'] },
  { label: 'Former agent', skill: [50, 85], noise: 10, styles: ['recruiter', 'dealmaker'] },
  { label: 'Head of scouting', skill: [55, 88], noise: 10, styles: ['scout'] },
]

export interface Candidate {
  name: string
  age: number
  background: string
  /** True ability; the list shows a range until you interview. */
  skill: number
  low: number
  high: number
  style: CoachStyle | GmStyle
  /** A head coach's past record, or a GM's playoff runs. */
  record?: string
  salary: number
  years: number
}

interface HiringState {
  /** Candidates interviewed this year, by kind and index. */
  interviewed?: { age: number; keys: string[] }
}
const hiringOf = (t: Team) => ((t as unknown as { hiring?: HiringState }).hiring ??= {})

function candidates(s: GameState, t: Team, kind: 'coach' | 'gm'): Candidate[] {
  const rng = seedFor(t, s, kind === 'coach' ? 711 : 733)
  const lg = leagueOf(t)
  const out: Candidate[] = []
  for (let i = 0; i < 5; i++) {
    const bg = kind === 'coach' ? rng.pick(COACH_BACKGROUNDS) : rng.pick(GM_BACKGROUNDS)
    const skill = rng.int(bg.skill[0], bg.skill[1])
    const seen = skill + rng.int(-bg.noise, bg.noise)
    const name = `${randomFirst(rng.chance(0.85) ? 'male' : 'female', () => rng.next())} ${randomLast(() => rng.next())}`
    const style = rng.pick(bg.styles as string[]) as CoachStyle | GmStyle
    // The market prices what it can see.
    const salary = kind === 'coach' ? Math.round(lg.coach * (0.5 + clamp(seen, 30, 99) / 90)) : gmSalary(t, clamp(seen, 30, 99))
    let record: string | undefined
    if (kind === 'coach' && 'record' in bg && bg.record) {
      const games = lg.games * rng.int(3, 9)
      const w = Math.round(games * Math.min(0.75, Math.max(0.3, 0.5 + (skill - 70) / 100 + rng.float(-0.08, 0.08))))
      const titles = skill >= 85 && rng.chance(0.5) ? rng.int(1, 3) : 0
      record = `${w}-${games - w}${titles ? `, ${titles} title${titles > 1 ? 's' : ''}` : ''}`
    } else if (kind === 'gm' && bg.label === 'Veteran GM') record = `${rng.int(2, 9)} playoff runs`
    out.push({ name, age: rng.int(kind === 'coach' ? 34 : 32, 66), background: bg.label, skill, low: clamp(seen - bg.noise), high: clamp(seen + bg.noise), style, record, salary, years: rng.int(3, 5) })
  }
  return out
}
export const coachCandidates = (s: GameState, t: Team) => candidates(s, t, 'coach')
export const gmCandidates = (s: GameState, t: Team) => candidates(s, t, 'gm')

export function interviewed(s: GameState, t: Team, kind: 'coach' | 'gm', i: number) {
  const h = (t as unknown as { hiring?: HiringState }).hiring?.interviewed
  return !!h && h.age === s.character.age && h.keys.includes(`${kind}${i}`)
}

/** What firing the current one costs: the rest of their contract. */
export const coachBuyout = (t: Team) => Math.round(t.coach.salary * (t.coach.years ?? 1))
export const gmBuyout = (t: Team) => (t.fo && t.fo.gm.skill ? Math.round(t.fo.gm.salary * (t.fo.gm.years ?? 1)) : 0)
const share = (t: Team) => t.stake ?? 1

function runsIt(t: Team) {
  return t.stake === undefined || t.control !== false
}

export function interview(s: GameState, teamId: string, kind: 'coach' | 'gm', i: number): Outcome | null {
  const t = sportsOf(s).teams.find((x) => x.id === teamId)
  if (!t || !runsIt(t) || interviewed(s, t, kind, i)) return null
  const c = (kind === 'coach' ? coachCandidates(s, t) : gmCandidates(s, t))[i]
  if (!c) return null
  const used = (t as unknown as { hiring?: HiringState }).hiring?.interviewed
  if (used && used.age === s.character.age && used.keys.length >= 3) return null
  const read = c.skill >= 85 ? 'You came away convinced: this is the one.' : c.skill >= 70 ? 'Smart, prepared, a real plan.' : c.skill >= 55 ? 'Fine, but nothing special.' : 'They talked a great game and had no plan.'
  return {
    text: `You interviewed ${c.name} (${c.background.toLowerCase()}). ${read}`,
    tone: 'neutral',
    apply: (g) => {
      const x = sportsOf(g).teams.find((y) => y.id === teamId)!
      const h = hiringOf(x)
      if (!h.interviewed || h.interviewed.age !== g.character.age) h.interviewed = { age: g.character.age, keys: [] }
      h.interviewed.keys.push(`${kind}${i}`)
    },
  }
}

export function hireProblem(s: GameState, t: Team, kind: 'coach' | 'gm', i: number): string | null {
  if (!runsIt(t)) return 'Only the controlling owner hires.'
  if (kind === 'gm' && !t.fo) return 'Open the front office first.'
  const c = (kind === 'coach' ? coachCandidates(s, t) : gmCandidates(s, t))[i]
  if (!c) return 'Pick a candidate.'
  if ((kind === 'coach' ? t.coach.name : t.fo?.gm.name) === c.name) return 'Already yours.'
  const fee = Math.round((kind === 'coach' ? coachBuyout(t) : gmBuyout(t)) * share(t))
  if (s.money < fee) return `Firing the current one costs ${fmtMoney(fee)}.`
  return null
}

export function hire(s: GameState, teamId: string, kind: 'coach' | 'gm', i: number): Outcome | null {
  const t = sportsOf(s).teams.find((x) => x.id === teamId)
  if (!t || hireProblem(s, t, kind, i)) return null
  const c = (kind === 'coach' ? coachCandidates(s, t) : gmCandidates(s, t))[i]
  const fee = Math.round((kind === 'coach' ? coachBuyout(t) : gmBuyout(t)) * share(t))
  const old = kind === 'coach' ? t.coach.name : t.fo!.gm.name
  const style = kind === 'coach' ? COACH_STYLES[c.style as CoachStyle].label : GM_STYLES[c.style as GmStyle].label
  return {
    text: `You hired ${c.name} (${style.toLowerCase()}, ${c.background.toLowerCase()}) as ${kind === 'coach' ? 'head coach' : 'general manager'} of the ${t.name}: ${c.years} years at ${fmtMoney(c.salary)} a year.${old ? ` ${old} is out${fee ? `, with ${fmtMoney(fee)} left on the contract paid out` : ''}.` : ''}`,
    tone: 'good',
    money: -fee,
    apply: (g) => {
      const x = sportsOf(g).teams.find((y) => y.id === teamId)!
      if (kind === 'coach') x.coach = { name: c.name, skill: c.skill, salary: c.salary, style: c.style as CoachStyle, years: c.years, wins: 0, losses: 0, titles: 0 }
      else x.fo!.gm = { name: c.name, skill: c.skill, salary: c.salary, style: c.style as GmStyle, years: c.years }
    },
  }
}

export const extendCost = (t: Team) => Math.round(t.coach.salary * 1.15)
export function extendCoach(s: GameState, teamId: string): Outcome | null {
  const t = sportsOf(s).teams.find((x) => x.id === teamId)
  if (!t || !runsIt(t) || (t.coach.years ?? 0) > 2) return null
  return {
    text: `You gave ${t.coach.name} a 4-year extension at ${fmtMoney(extendCost(t))} a year.`,
    tone: 'good',
    apply: (g) => {
      const x = sportsOf(g).teams.find((y) => y.id === teamId)!
      x.coach = { ...x.coach, years: 4, salary: extendCost(t) }
    },
  }
}

/** A coach's style on the field. */
export function coachEdge(t: Team) {
  const st = t.coach.style
  return st === 'tactician' ? 2 : st === 'disciplinarian' ? 1 : 0
}

/** After the season: the record under you, the contract runs down, and the true skill shows. */
export function coachYear(s: GameState, t: Team, wins: number, losses: number, champion: boolean) {
  const c = t.coach
  c.wins = (c.wins ?? 0) + wins
  c.losses = (c.losses ?? 0) + losses
  if (champion) c.titles = (c.titles ?? 0) + 1
  if (c.style === 'players') t.fans = clamp(t.fans + 1)
  if (c.years !== undefined) {
    c.years -= 1
    if (c.years <= 0) {
      c.years = 1
      c.salary = Math.round(c.salary * 1.1)
      if (t.stake === undefined || t.control !== false) addLog(s, `${c.name}'s contract with the ${t.name} ran out; they're on a one-year deal at ${fmtMoney(c.salary)} until you extend or replace them.`, 'neutral')
    }
  }
  const gm = t.fo?.gm
  if (gm?.years !== undefined) gm.years = Math.max(1, gm.years - 1)
}

// ---------- Actions ----------

export type HiringAction =
  | { type: 'hire_interview'; teamId: string; kind: 'coach' | 'gm'; i: number }
  | { type: 'hire_pick'; teamId: string; kind: 'coach' | 'gm'; i: number }
  | { type: 'coach_extend'; teamId: string }
export const HIRING_TYPES = ['hire_interview', 'hire_pick', 'coach_extend']

export function hiringAction(s: GameState, _rng: Rng, a: HiringAction): Outcome | null {
  switch (a.type) {
    case 'hire_interview':
      return interview(s, a.teamId, a.kind, a.i)
    case 'hire_pick':
      return hire(s, a.teamId, a.kind, a.i)
    case 'coach_extend':
      return extendCoach(s, a.teamId)
  }
}

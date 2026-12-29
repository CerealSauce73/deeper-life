import { imprison, inPrison } from './crime'
import type { GameEvent } from './events'
import { mail } from './inbox'
import { canTakeGed } from './school'
import { legalShield } from './team'
import type { Rng } from './rng'
import type { GameState, Outcome } from './types'
import { aOrAn, addLog, clamp, fmtMoney, people, spouseOrPartner, yearsText } from './util'

// ---------- State ----------

export type Skill = 'stealth' | 'muscle' | 'tech'
export type GearId = 'lockpicks' | 'burner' | 'laptop' | 'gun'
export type CrimeId = 'shoplift' | 'pickpocket' | 'burglary' | 'steal_car' | 'scam' | 'sell_drugs' | 'hack' | 'armed_robbery'
export type PrisonJob = 'none' | 'kitchen' | 'laundry' | 'library' | 'workshop'
export type PrisonCrew = 'none' | 'old_heads' | 'ironside' | 'south_block'

export interface RecordEntry {
  crime: string
  age: number
  outcome: string
}

export interface PrisonLife {
  respect: number
  /** 0-100. High enough and the parole board lets you out early. */
  behavior: number
  job: PrisonJob
  crew: PrisonCrew
  /** Years left in solitary. */
  solitary?: number
  /** Contraband money stashed inside. */
  stash: number
  escapes: number
}

export interface Parole {
  until: number
  strikes: number
}

export interface Street {
  heat: number
  skills: Record<Skill, number>
  gear: GearId[]
  record: RecordEntry[]
  /** A charge waiting for you to decide: plea, trial, or a lawyer. */
  charge?: { crime: CrimeId; years: number }
  prison?: PrisonLife
  parole?: Parole
  /** Age you got out, for expungement. */
  released?: number
  /** Escaped and on the run. */
  fugitive?: boolean
  /** Total taken, for the record. */
  earned: number
}

export const streetOf = (s: GameState): Street => (s.street ??= { heat: 0, skills: { stealth: 0, muscle: 0, tech: 0 }, gear: [], record: [], earned: 0 })

// ---------- Crimes ----------

export interface CrimeDef {
  /** What you're charged with, as a noun. */
  charge: string
  label: string
  blurb: string
  minAge: number
  skill: Skill
  /** Base chance it works. */
  odds: number
  pay: [number, number]
  heat: number
  /** Prison years if convicted. 0 means a fine and probation. */
  years: [number, number]
  gear?: GearId
  /** Gear you can't do it without. */
  needs?: GearId
  violent?: boolean
}

export const STREET_CRIMES: Record<CrimeId, CrimeDef> = {
  shoplift: { charge: 'shoplifting', label: 'Shoplift', blurb: 'Pocket something small from a big store.', minAge: 10, skill: 'stealth', odds: 0.7, pay: [20, 300], heat: 4, years: [0, 0] },
  pickpocket: { charge: 'pickpocketing', label: 'Pickpocket', blurb: 'Lift a wallet on a crowded train.', minAge: 12, skill: 'stealth', odds: 0.55, pay: [40, 600], heat: 6, years: [0, 1] },
  sell_drugs: { charge: 'drug dealing', label: 'Sell drugs', blurb: 'Move product on a street corner.', minAge: 15, skill: 'muscle', odds: 0.6, pay: [500, 6_000], heat: 12, years: [1, 4], gear: 'burner' },
  burglary: { charge: 'burglary', label: 'Burgle a house', blurb: 'Break in while the owners are away.', minAge: 16, skill: 'stealth', odds: 0.5, pay: [800, 12_000], heat: 14, years: [1, 5], gear: 'lockpicks' },
  steal_car: { charge: 'car theft', label: 'Steal a car', blurb: 'Hot-wire it and sell it to a chop shop.', minAge: 16, skill: 'tech', odds: 0.45, pay: [2_000, 15_000], heat: 15, years: [1, 4], gear: 'lockpicks' },
  scam: { charge: 'fraud', label: 'Run a scam', blurb: 'Fake charities, phone scams, romance cons.', minAge: 18, skill: 'tech', odds: 0.5, pay: [1_000, 25_000], heat: 10, years: [1, 4], gear: 'burner' },
  hack: { charge: 'computer hacking', label: 'Hack a company', blurb: 'Break in, take the data, ask for ransom.', minAge: 16, skill: 'tech', odds: 0.3, pay: [10_000, 150_000], heat: 18, years: [2, 8], gear: 'laptop', needs: 'laptop' },
  armed_robbery: { charge: 'armed robbery', label: 'Armed robbery', blurb: 'Hold up a store or an armored truck.', minAge: 18, skill: 'muscle', odds: 0.4, pay: [5_000, 60_000], heat: 30, years: [4, 12], needs: 'gun', violent: true },
}

export const GEAR: Record<GearId, { label: string; cost: number; blurb: string }> = {
  lockpicks: { label: 'Lockpick set', cost: 200, blurb: 'Better odds breaking into houses and cars.' },
  burner: { label: 'Burner phones', cost: 150, blurb: 'Harder to trace. Helps scams and dealing.' },
  laptop: { label: 'Hacking rig', cost: 2_500, blurb: 'Needed to hack. Helps scams too.' },
  gun: { label: 'Unregistered gun', cost: 800, blurb: 'Needed for armed robbery. Adds years if you are caught with it.' },
}

export const SKILL_LABELS: Record<Skill, string> = { stealth: 'Stealth', muscle: 'Muscle', tech: 'Tech' }

export function crimeProblem(s: GameState, id: CrimeId): string | null {
  const d = STREET_CRIMES[id]
  const st = streetOf(s)
  if (s.character.age < d.minAge) return `Age ${d.minAge}+`
  if (inPrison(s)) return 'In prison'
  if (st.charge) return 'Deal with your charge first'
  if (d.needs && !st.gear.includes(d.needs)) return `Needs: ${GEAR[d.needs].label}`
  return null
}

export function crimeOdds(s: GameState, id: CrimeId): number {
  const d = STREET_CRIMES[id]
  const st = streetOf(s)
  const gear = (d.gear && st.gear.includes(d.gear)) || (id === 'scam' && st.gear.includes('laptop')) ? 0.12 : 0
  const parole = st.parole ? 0.1 : 0
  return Math.max(0.05, Math.min(0.92, d.odds + st.skills[d.skill] / 220 + gear - st.heat / 250 - parole))
}

function commit(s: GameState, rng: Rng, id: CrimeId): Outcome | null {
  if (crimeProblem(s, id)) return null
  const d = STREET_CRIMES[id]
  const st = streetOf(s)
  const practice = (g: GameState) => {
    const x = streetOf(g)
    x.skills[d.skill] = clamp(x.skills[d.skill] + rng.int(2, 5))
    x.heat = clamp(x.heat + d.heat)
  }
  if (rng.chance(crimeOdds(s, id))) {
    const take = rng.int(d.pay[0], d.pay[1])
    return {
      text: `${d.label}: it worked. You walked away with ${fmtMoney(take)}.`,
      tone: 'good',
      money: take,
      stats: { happiness: 3 },
      apply: (g) => {
        practice(g)
        streetOf(g).earned += take
      },
    }
  }
  // Failed. Sometimes you just get away; on parole or with heat, less often.
  const caught = rng.chance(0.45 + st.heat / 200 + (st.parole ? 0.25 : 0))
  if (!caught) return { text: `${d.label}: it went wrong, but you got away.`, tone: 'neutral', stats: { happiness: -2 }, apply: practice }
  const years = rng.int(d.years[0], d.years[1]) + (st.gear.includes('gun') && d.violent ? 1 : 0) + Math.min(3, st.record.length)
  return {
    text: `${d.label}: you were caught by the police and charged.`,
    tone: 'bad',
    stats: { happiness: -8 },
    next: 'street_charged',
    apply: (g) => {
      practice(g)
      streetOf(g).charge = { crime: id, years }
    },
  }
}

// ---------- Charges ----------

const charge = (s: GameState) => streetOf(s).charge
const crimeName = (s: GameState) => STREET_CRIMES[charge(s)?.crime ?? 'shoplift'].charge
export const LAWYER_FEE = 15_000

function sentence(g: GameState, rng: Rng, years: number, how: string) {
  const st = streetOf(g)
  const c = st.charge
  if (!c) return
  delete st.charge
  g.flags.criminal_record = true
  // Parole broken by a new crime sends you back.
  if (st.parole) {
    years += 1
    delete st.parole
  }
  st.record.push({ crime: STREET_CRIMES[c.crime].label, age: g.character.age, outcome: years ? `${years} year${years > 1 ? 's' : ''} in prison (${how})` : `fine and probation (${how})` })
  if (years <= 0) {
    const fine = 500 * (st.record.length + 1)
    g.money -= fine
    addLog(g, `You were fined ${fmtMoney(fine)} and put on probation.`, 'bad')
    st.parole = { until: g.character.age + 1, strikes: 0 }
    return
  }
  imprison(g, rng, years, STREET_CRIMES[c.crime].charge)
  st.heat = 0
  st.prison = { respect: 10, behavior: 50, job: 'none', crew: 'none', stash: 0, escapes: 0 }
}

function clear(g: GameState, how: string) {
  const st = streetOf(g)
  const c = st.charge
  if (!c) return
  delete st.charge
  st.record.push({ crime: STREET_CRIMES[c.crime].label, age: g.character.age, outcome: how })
  st.heat = clamp(st.heat - 10)
}

// ---------- Prison life ----------

export const PRISON_JOBS: Record<PrisonJob, { label: string; pay: number; behavior: number; blurb: string }> = {
  none: { label: 'No job', pay: 0, behavior: 0, blurb: 'Just do your time.' },
  kitchen: { label: 'Kitchen', pay: 300, behavior: 4, blurb: 'Hot, busy, and you hear everything.' },
  laundry: { label: 'Laundry', pay: 250, behavior: 5, blurb: 'Quiet and steady.' },
  library: { label: 'Library', pay: 200, behavior: 6, blurb: 'Smarts go up. Guards like library workers.' },
  workshop: { label: 'Workshop', pay: 500, behavior: 4, blurb: 'Build furniture, learn a trade.' },
}

export const CREWS: Record<PrisonCrew, { label: string; blurb: string }> = {
  none: { label: 'No crew', blurb: 'Nobody has your back, but nobody owns you.' },
  old_heads: { label: 'The Old Heads', blurb: 'Lifers who keep the peace. Calm, respected.' },
  ironside: { label: 'Ironside', blurb: 'Muscle. Protection, but they expect you to fight.' },
  south_block: { label: 'South Block', blurb: 'They run the contraband. Money, and trouble.' },
}

const prisonOf = (s: GameState): PrisonLife => (streetOf(s).prison ??= { respect: 10, behavior: 50, job: 'none', crew: 'none', stash: 0, escapes: 0 })
const inSolitary = (s: GameState) => (streetOf(s).prison?.solitary ?? 0) > 0

export type PrisonMove = 'job' | 'gym' | 'library' | 'study' | 'crew' | 'contraband' | 'fight' | 'snitch' | 'escape' | 'appeal'

export const PRISON_MOVES: Record<PrisonMove, { label: string; blurb: string }> = {
  job: { label: 'Change prison job', blurb: 'Work keeps you out of trouble.' },
  gym: { label: 'Hit the yard gym', blurb: 'Health and muscle. Others notice.' },
  library: { label: 'Read in the library', blurb: 'Smarts up, quiet time.' },
  study: { label: 'Study for your GED', blurb: 'Earn a diploma behind bars.' },
  crew: { label: 'Join a crew', blurb: 'Protection and respect, with strings.' },
  contraband: { label: 'Run contraband', blurb: 'Phones, cigarettes, snacks. Profitable and risky.' },
  fight: { label: 'Start a fight', blurb: 'Earn respect the hard way.' },
  snitch: { label: 'Snitch to the guards', blurb: 'The parole board loves it. The yard does not.' },
  escape: { label: 'Try to escape', blurb: 'Over the wall. If it fails, more years and solitary.' },
  appeal: { label: `File an appeal (${fmtMoney(LAWYER_FEE)})`, blurb: 'A lawyer looks for mistakes in your trial.' },
}

export function prisonMoves(s: GameState): PrisonMove[] {
  if (!inPrison(s) || inSolitary(s)) return []
  const list: PrisonMove[] = ['job', 'gym', 'library']
  if (canTakeGedInside(s)) list.push('study')
  list.push('crew', 'contraband', 'fight', 'snitch', 'escape')
  if (s.money >= LAWYER_FEE) list.push('appeal')
  return list
}

const canTakeGedInside = (s: GameState) => s.character.age >= 16 && !s.education.degrees.includes('high_school')
void canTakeGed

function prisonMove(s: GameState, rng: Rng, a: { move: PrisonMove; job?: PrisonJob; crew?: PrisonCrew }): Outcome | null {
  if (!prisonMoves(s).includes(a.move)) return null
  const p = prisonOf(s)
  const upd = (f: (x: PrisonLife) => void) => (g: GameState) => f(prisonOf(g))
  switch (a.move) {
    case 'job': {
      const job = a.job ?? 'none'
      if (job === p.job) return null
      return { text: job === 'none' ? 'You quit your prison job.' : `You started working in the prison ${PRISON_JOBS[job].label.toLowerCase()}.`, tone: 'neutral', apply: upd((x) => void (x.job = job)) }
    }
    case 'gym':
      return { text: rng.pick(['You did push-ups in the yard until your arms gave out.', 'You worked the bench with the regulars.']), tone: 'good', stats: { health: 4, happiness: 2 }, apply: (g) => { streetOf(g).skills.muscle = clamp(streetOf(g).skills.muscle + 3); prisonOf(g).respect = clamp(prisonOf(g).respect + 2) } }
    case 'library':
      return { text: `You read ${rng.pick(['three novels', 'a law book cover to cover', 'a history of the Roman Empire', 'everything on business'])} this year.`, tone: 'good', stats: { smarts: 4, happiness: 2 }, apply: upd((x) => void (x.behavior = clamp(x.behavior + 3))) }
    case 'study':
      return rng.chance(0.35 + s.stats.smarts / 160)
        ? { text: 'You passed the GED in prison and earned your high school diploma.', tone: 'good', stats: { happiness: 8 }, apply: (g) => { g.education.degrees.push('high_school'); prisonOf(g).behavior = clamp(prisonOf(g).behavior + 8) } }
        : { text: 'You studied for the GED. Not ready yet.', tone: 'neutral', stats: { smarts: 2 } }
    case 'crew': {
      const crew = a.crew ?? 'old_heads'
      if (crew === p.crew) return null
      if (crew === 'none') return { text: 'You walked away from your crew. They won\'t forget it.', tone: 'bad', apply: upd((x) => { x.crew = 'none'; x.respect = clamp(x.respect - 10) }) }
      const ok = rng.chance(0.4 + p.respect / 120)
      return ok
        ? { text: `${CREWS[crew].label} took you in.`, tone: 'good', apply: upd((x) => { x.crew = crew; x.respect = clamp(x.respect + 10) }) }
        : { text: `${CREWS[crew].label} said you haven't earned it yet.`, tone: 'bad', stats: { happiness: -3 } }
    }
    case 'contraband': {
      const crewBonus = p.crew === 'south_block' ? 0.15 : 0
      if (rng.chance(0.65 + crewBonus)) {
        const take = rng.int(5, 40) * 100 * (p.crew === 'south_block' ? 2 : 1)
        return { text: `You moved phones and cigarettes through the block. ${fmtMoney(take)} stashed.`, tone: 'good', apply: upd((x) => { x.stash += take; x.respect = clamp(x.respect + 4); x.behavior = clamp(x.behavior - 4) }) }
      }
      return { text: 'A guard found your contraband. A month in solitary and a mark on your file.', tone: 'bad', stats: { happiness: -10 }, apply: upd((x) => { x.behavior = clamp(x.behavior - 20); x.stash = 0; x.solitary = 1 }) }
    }
    case 'fight': {
      const win = rng.chance(0.3 + streetOf(s).skills.muscle / 200 + (p.crew === 'ironside' ? 0.15 : 0))
      return win
        ? { text: 'You beat down the biggest guy on the block. Nobody messes with you now.', tone: 'good', stats: { health: -4, happiness: 3 }, apply: upd((x) => { x.respect = clamp(x.respect + 15); x.behavior = clamp(x.behavior - 12) }) }
        : { text: 'You picked a fight and lost. Badly.', tone: 'bad', stats: { health: -14, happiness: -6 }, apply: upd((x) => { x.respect = clamp(x.respect - 8); x.behavior = clamp(x.behavior - 10) }) }
    }
    case 'snitch': {
      const caught = rng.chance(0.35 - (p.crew === 'old_heads' ? 0.1 : 0))
      return {
        text: caught ? 'You gave the guards a name. The yard found out. You got jumped in the showers.' : 'You quietly gave the guards what they wanted. The warden noticed.',
        tone: caught ? 'bad' : 'good',
        stats: caught ? { health: -18, happiness: -8 } : { happiness: 1 },
        apply: upd((x) => {
          x.behavior = clamp(x.behavior + 20)
          if (caught) {
            x.respect = 0
            x.crew = 'none'
          }
        }),
      }
    }
    case 'escape': {
      const odds = 0.08 + streetOf(s).skills.stealth / 400 + (p.crew !== 'none' ? 0.05 : 0) + p.respect / 600
      if (rng.chance(odds)) {
        return {
          text: 'You went over the wall at 3am. You are free, and every cop in the state is looking for you.',
          tone: 'good',
          stats: { happiness: 15 },
          apply: (g) => {
            const st = streetOf(g)
            delete g.flags.prison_until
            st.fugitive = true
            st.heat = 100
            g.money += st.prison?.stash ?? 0
            delete st.prison
            st.record.push({ crime: 'Escape', age: g.character.age, outcome: 'on the run' })
          },
        }
      }
      return {
        text: 'You were caught halfway through the fence. Two more years and solitary.',
        tone: 'bad',
        stats: { happiness: -12, health: -4 },
        apply: (g) => {
          g.flags.prison_until = Number(g.flags.prison_until) + 2
          const x = prisonOf(g)
          x.escapes += 1
          x.solitary = 1
          x.behavior = 0
        },
      }
    }
    case 'appeal': {
      const good = rng.chance(0.2 + (legalShield(s).jail < 0.5 ? 0.15 : 0))
      return good
        ? { text: 'The appeals court found errors in your trial. Your sentence was cut by two years.', tone: 'good', money: -LAWYER_FEE, stats: { happiness: 12 }, apply: (g) => void (g.flags.prison_until = Math.max(g.character.age + 1, Number(g.flags.prison_until) - 2)) }
        : { text: 'Your appeal was denied.', tone: 'bad', money: -LAWYER_FEE, stats: { happiness: -5 } }
    }
  }
}

/** Yearly life inside: wages, behavior, parole board, solitary, a prison event. */
export function prisonLifeTick(s: GameState, rng: Rng) {
  const st = s.street
  if (!st) return
  st.heat = clamp(st.heat - 15)
  if (st.fugitive && rng.chance(0.25 + st.heat / 400)) {
    addLog(s, 'The marshals caught up with you. You were sent back to prison with three more years.', 'bad')
    delete st.fugitive
    imprison(s, rng, 3 + Math.round((st.record.length || 1) / 2), 'escaping prison')
    st.prison = { respect: 20, behavior: 20, job: 'none', crew: 'none', stash: 0, escapes: 1 }
    return
  }
  if (!inPrison(s)) {
    paroleTick(s, rng)
    return
  }
  const p = prisonOf(s)
  if (p.solitary) {
    p.solitary -= 1
    s.stats.happiness = clamp(s.stats.happiness - 8)
    addLog(s, 'You spent months in solitary confinement.', 'bad')
    if (!p.solitary) delete p.solitary
    return
  }
  const job = PRISON_JOBS[p.job]
  if (job.pay) s.money += job.pay
  p.behavior = clamp(p.behavior + job.behavior + (p.crew === 'south_block' ? -3 : 0))
  if (p.job === 'library') s.stats.smarts = clamp(s.stats.smarts + 1)
  // Crews protect you; going alone with no respect gets you hurt.
  if (p.crew === 'none' && p.respect < 25 && rng.chance(0.3)) {
    s.stats.health = clamp(s.stats.health - 6)
    addLog(s, 'Someone took your commissary and your dignity. Nobody had your back.', 'bad')
  }
  // The parole board.
  const left = Number(s.flags.prison_until) - s.character.age
  if (left >= 2 && p.behavior >= 75 && rng.chance(0.35 + (p.behavior - 75) / 50)) {
    s.flags.prison_until = s.character.age + 1
    st.parole = { until: s.character.age + 1 + left, strikes: 0 }
    addLog(s, 'The parole board granted you early release for good behavior. You get out next year, on parole.', 'good')
  }
  const events = ['prison_riot', 'prison_visit', 'prison_offer', 'prison_challenge', 'prison_conjugal']
  if (rng.chance(0.75)) s.scheduled.push({ eventId: rng.pick(events), atAge: s.character.age })
}

/** Called the year you walk out. */
export function onRelease(s: GameState) {
  const st = s.street
  if (!st) return
  if (st.prison?.stash) {
    s.money += st.prison.stash
    addLog(s, `You collected ${fmtMoney(st.prison.stash)} you'd stashed inside.`, 'neutral')
  }
  delete st.prison
  st.released = s.character.age
  st.parole ??= { until: s.character.age + 2, strikes: 0 }
  if (s.money < 5_000) {
    s.flags.halfway_house = s.character.age
    addLog(s, 'You moved into a halfway house. They help with job applications and a place to sleep.', 'neutral')
  }
  mail(s, 'State Parole Office', 'Your parole terms', `You are on parole until age ${st.parole.until}. Check in every year, keep curfew, and stay out of trouble. Two missed check-ins or any new arrest sends you back.`, 'neutral')
}

function paroleTick(s: GameState, rng: Rng) {
  const st = streetOf(s)
  if (!st.parole) return
  if (s.character.age >= st.parole.until) {
    addLog(s, 'You finished your parole. You are completely free.', 'good')
    delete st.parole
    return
  }
  s.scheduled.push({ eventId: 'parole_checkin', atAge: s.character.age })
  void rng
}

// ---------- After prison ----------

export function canExpunge(s: GameState): string | null {
  const st = s.street
  if (!s.flags.criminal_record && !s.flags.convicted) return 'No record to clear'
  if (st?.record.some((r) => /robbery|escape/i.test(r.crime))) return 'Violent records and escapes can\'t be cleared'
  if (st?.parole || inPrison(s)) return 'Finish your sentence and parole first'
  const since = st?.released ?? st?.record[st.record.length - 1]?.age ?? 0
  if (s.character.age - since < 5) return `Stay clean ${5 - (s.character.age - since)} more year${5 - (s.character.age - since) === 1 ? '' : 's'}`
  if (s.money < 2_500) return 'Costs $2,500'
  return null
}

// ---------- Actions ----------

export type StreetAction =
  | { type: 'street_crime'; crime: CrimeId }
  | { type: 'buy_gear'; gear: GearId }
  | { type: 'lay_low' }
  | { type: 'prison'; move: PrisonMove; job?: PrisonJob; crew?: PrisonCrew }
  | { type: 'expunge' }
export const STREET_TYPES = ['street_crime', 'buy_gear', 'lay_low', 'prison', 'expunge']
/** Actions you can take from a cell. */
export const PRISON_TYPES = ['prison']

export function streetAction(s: GameState, rng: Rng, a: StreetAction): Outcome | null {
  switch (a.type) {
    case 'street_crime':
      return commit(s, rng, a.crime)
    case 'buy_gear': {
      const g = GEAR[a.gear]
      if (streetOf(s).gear.includes(a.gear) || s.money < g.cost || s.character.age < 14) return null
      return { text: `You bought ${a.gear === 'burner' ? 'some burner phones' : aOrAn(g.label.toLowerCase())}.`, tone: 'neutral', money: -g.cost, apply: (x) => void streetOf(x).gear.push(a.gear) }
    }
    case 'lay_low': {
      const st = streetOf(s)
      if (st.heat <= 0) return null
      return { text: 'You stayed home, kept your head down and stayed off the streets.', tone: 'neutral', stats: { happiness: -2 }, apply: (x) => void (streetOf(x).heat = clamp(streetOf(x).heat - 25)) }
    }
    case 'prison':
      return prisonMove(s, rng, a)
    case 'expunge':
      if (canExpunge(s)) return null
      return {
        text: 'A judge sealed your criminal record. Employers won\'t see it anymore.',
        tone: 'good',
        money: -2_500,
        stats: { happiness: 10 },
        apply: (g) => {
          delete g.flags.criminal_record
          delete g.flags.convicted
          const st = streetOf(g)
          st.record.push({ crime: 'Record', age: g.character.age, outcome: 'expunged' })
        },
      }
  }
}

export function streetKey(a: StreetAction): string | null {
  switch (a.type) {
    case 'street_crime':
      return `street:${a.crime}`
    case 'lay_low':
    case 'expunge':
      return a.type
    case 'prison':
      // You can change jobs or crews once a year each; everything else once a year.
      return `prison:${a.move}`
    default:
      return null
  }
}

// ---------- Events ----------

const prisonEvent = (e: Omit<GameEvent, 'scheduledOnly'>): GameEvent => ({ ...e, scheduledOnly: true, checkWhen: true, when: (s) => inPrison(s) && !inSolitary(s) && (e.when ? e.when(s) : true) })
const visitor = (s: GameState) => spouseOrPartner(s) ?? people(s, 'mother', 'father', 'sibling', 'friend', 'child').sort((a, b) => b.closeness - a.closeness)[0]

export const STREET_EVENTS: GameEvent[] = [
  {
    id: 'street_charged',
    scheduledOnly: true,
    checkWhen: true,
    when: (s) => !!charge(s),
    text: (s) => `You're charged with ${crimeName(s)}. The prosecutor offers a plea deal: plead guilty for ${Math.ceil((charge(s)?.years ?? 1) / 2)} year${Math.ceil((charge(s)?.years ?? 1) / 2) === 1 ? '' : 's'}${charge(s)?.years ? '' : ' (a fine)'}, or take your chances at trial, where it's ${charge(s)?.years ? yearsText(charge(s)!.years) : 'a fine'} if you lose.`,
    choices: [
      { label: 'Take the plea deal', resolve: (_s, rng) => ({ text: 'You pleaded guilty.', tone: 'bad', apply: (g) => sentence(g, rng, Math.ceil((charge(g)?.years ?? 0) / 2), 'plea deal') }) },
      {
        label: 'Trial with a public defender',
        resolve: (s, rng) => {
          const win = rng.chance(0.25 + s.stats.smarts / 400)
          return win
            ? { text: 'Your overworked public defender pulled it off. Not guilty!', tone: 'good', stats: { happiness: 12 }, apply: (g) => clear(g, 'not guilty at trial') }
            : { text: 'The jury found you guilty.', tone: 'bad', stats: { happiness: -6 }, apply: (g) => sentence(g, rng, charge(g)?.years ?? 1, 'trial') }
        },
      },
      {
        label: `Hire a real lawyer (${fmtMoney(LAWYER_FEE)})`,
        resolve: (s, rng) => {
          const retained = legalShield(s).jail < 0.5
          if (!retained && s.money < LAWYER_FEE) return { text: "You couldn't afford a lawyer, so you got a public defender anyway. Guilty.", tone: 'bad', apply: (g) => sentence(g, rng, charge(g)?.years ?? 1, 'trial') }
          const win = rng.chance(0.5 + s.stats.smarts / 500)
          const fee = retained ? 0 : -LAWYER_FEE
          return win
            ? { text: 'Your lawyer tore the case apart. Not guilty!', tone: 'good', money: fee, stats: { happiness: 12 }, apply: (g) => clear(g, 'not guilty, hired lawyer') }
            : { text: 'Your lawyer got the sentence cut, but you were found guilty.', tone: 'bad', money: fee, apply: (g) => sentence(g, rng, Math.max(0, (charge(g)?.years ?? 1) - 1), 'trial with lawyer') }
        },
      },
    ],
  },
  prisonEvent({
    id: 'prison_riot',
    text: () => 'A riot breaks out in your cell block. Smoke, screaming, guards in riot gear.',
    choices: [
      { label: 'Join in', resolve: (_s, rng) => (rng.chance(0.5) ? { text: 'You took part in the riot. The yard respects you; the warden does not.', tone: 'neutral', stats: { health: -6 }, apply: (g) => { const p = prisonOf(g); p.respect = clamp(p.respect + 12); p.behavior = clamp(p.behavior - 20) } } : { text: 'You got caught in the riot and thrown in solitary.', tone: 'bad', stats: { health: -8 }, apply: (g) => { const p = prisonOf(g); p.solitary = 1; p.behavior = clamp(p.behavior - 25) } }) },
      { label: 'Protect a guard', resolve: () => ({ text: 'You shielded a guard from the mob. The warden wrote a letter to the parole board.', tone: 'good', stats: { health: -4 }, apply: (g) => { const p = prisonOf(g); p.behavior = clamp(p.behavior + 25); p.respect = clamp(p.respect - 15) } }) },
      { label: 'Hide in your cell', resolve: () => ({ text: 'You barricaded yourself in your cell until it was over.', tone: 'neutral', stats: { happiness: -3 } }) },
    ],
  }),
  prisonEvent({
    id: 'prison_visit',
    when: (s) => !!visitor(s),
    text: (s) => `${visitor(s)?.firstName ?? 'Someone'} came to visit you.`,
    choices: [
      { label: 'Talk for the whole hour', resolve: (s) => ({ text: `You and ${visitor(s)!.firstName} talked through the glass for an hour.`, tone: 'good', stats: { happiness: 8 }, closenessById: { [visitor(s)!.id]: 8 } }) },
      { label: 'Ask them to put money on your books', resolve: (s, rng) => (rng.chance(0.6) ? { text: `${visitor(s)!.firstName} put $300 on your commissary.`, tone: 'good', money: 300, closenessById: { [visitor(s)!.id]: -2 } } : { text: `${visitor(s)!.firstName} said they're broke too.`, tone: 'neutral', closenessById: { [visitor(s)!.id]: -4 } }) },
      { label: 'Refuse to see them', resolve: (s) => ({ text: "You didn't want them to see you like this.", tone: 'bad', stats: { happiness: -4 }, closenessById: { [visitor(s)!.id]: -8 } }) },
    ],
  }),
  prisonEvent({
    id: 'prison_conjugal',
    when: (s) => people(s, 'spouse').length > 0,
    text: (s) => `You've been approved for a conjugal visit with ${people(s, 'spouse')[0].firstName}.`,
    choices: [
      { label: 'Make the most of it', resolve: (s) => ({ text: 'A private trailer, a few hours, and a reminder of life outside.', tone: 'good', stats: { happiness: 12 }, closenessById: { [people(s, 'spouse')[0].id]: 10 } }) },
      { label: 'Just talk', resolve: (s) => ({ text: 'You held hands and talked about the future.', tone: 'good', stats: { happiness: 6 }, closenessById: { [people(s, 'spouse')[0].id]: 6 } }) },
    ],
  }),
  prisonEvent({
    id: 'prison_offer',
    text: () => 'A guy from South Block offers you a cut if you hide a phone in your cell.',
    choices: [
      { label: 'Do it', resolve: (_s, rng) => (rng.chance(0.7) ? { text: 'You hid the phone. You got your cut.', tone: 'good', apply: (g) => { const p = prisonOf(g); p.stash += 800; p.respect = clamp(p.respect + 5) } } : { text: 'A cell search turned up the phone. Solitary.', tone: 'bad', apply: (g) => { const p = prisonOf(g); p.solitary = 1; p.behavior = clamp(p.behavior - 15) } }) },
      { label: 'Say no', resolve: () => ({ text: 'You said no. He shrugged, for now.', tone: 'neutral', apply: (g) => void (prisonOf(g).respect = clamp(prisonOf(g).respect - 3)) }) },
      { label: 'Tell a guard', resolve: () => ({ text: 'You tipped off a guard. Good for your file, bad for your health.', tone: 'neutral', stats: { health: -6 }, apply: (g) => { const p = prisonOf(g); p.behavior = clamp(p.behavior + 15); p.respect = clamp(p.respect - 15) } }) },
    ],
  }),
  prisonEvent({
    id: 'prison_challenge',
    text: () => 'A new guy on the block wants to make an example of you in the yard.',
    choices: [
      { label: 'Fight him', resolve: (s, rng) => (rng.chance(0.35 + streetOf(s).skills.muscle / 200) ? { text: 'You put him down fast. Message sent.', tone: 'good', stats: { health: -3 }, apply: (g) => { const p = prisonOf(g); p.respect = clamp(p.respect + 12); p.behavior = clamp(p.behavior - 8) } } : { text: 'He won. You spent a week in the infirmary.', tone: 'bad', stats: { health: -12 }, apply: (g) => void (prisonOf(g).respect = clamp(prisonOf(g).respect - 6)) }) },
      { label: 'Call your crew', resolve: (s) => (prisonOf(s).crew !== 'none' ? { text: 'Your crew showed up. He backed off.', tone: 'good', apply: (g) => void (prisonOf(g).respect = clamp(prisonOf(g).respect + 4)) } : { text: 'You have no crew. He laughed and took your shoes.', tone: 'bad', stats: { happiness: -5 }, apply: (g) => void (prisonOf(g).respect = clamp(prisonOf(g).respect - 8)) }) },
      { label: 'Walk away', resolve: () => ({ text: 'You walked away. Some called you smart. Others called you worse.', tone: 'neutral', apply: (g) => { const p = prisonOf(g); p.respect = clamp(p.respect - 5); p.behavior = clamp(p.behavior + 5) } }) },
    ],
  }),
  {
    id: 'parole_checkin',
    scheduledOnly: true,
    checkWhen: true,
    when: (s) => !!s.street?.parole && !inPrison(s),
    text: (s) => `Your yearly parole check-in is today. Your officer wants a clean drug test and proof you've kept your curfew. (${s.street?.parole?.strikes ?? 0} strike${s.street?.parole?.strikes === 1 ? '' : 's'} so far.)`,
    choices: [
      { label: 'Show up on time', resolve: () => ({ text: 'You checked in with your parole officer. All good.', tone: 'good' }) },
      {
        label: 'Skip it',
        resolve: (_s, rng) => ({
          text: 'You skipped your parole check-in.',
          tone: 'bad',
          apply: (g) => {
            const pa = streetOf(g).parole
            if (!pa) return
            pa.strikes += 1
            if (pa.strikes >= 2) {
              delete streetOf(g).parole
              addLog(g, 'Two missed check-ins: your parole was revoked.', 'bad')
              imprison(g, rng, 1, 'violating parole')
              streetOf(g).prison = { respect: 15, behavior: 40, job: 'none', crew: 'none', stash: 0, escapes: 0 }
            }
          },
        }),
      },
    ],
  },
]

import type { GameEvent } from './events'
import { catchCondition } from './health'
import { mail } from './inbox'
import { cityOf } from './places'
import { tuitionOf } from './school'
import type { Rng } from './rng'
import type { GameState, Outcome } from './types'
import { addLog, aOrAn, clamp, fmtMoney, people } from './util'

export type Branch = 'army' | 'navy' | 'air_force' | 'marines' | 'coast_guard'

export interface Military {
  branch: Branch
  /** Index into the rank ladder. */
  rank: number
  officer: boolean
  status: 'active' | 'veteran'
  years: number
  yearsAtRank: number
  /** Years left on your current contract. */
  contract: number
  /** 0-100: how your commanders rate you. */
  standing: number
  deployments: number
  medals: string[]
  discharge?: 'honorable' | 'general' | 'dishonorable' | 'medical'
  /** Currently overseas. */
  deployed?: boolean
}

export const BRANCHES: Record<Branch, { name: string; blurb: string; /** Odds a year brings a combat deployment. */ danger: number; enlisted: string[]; officers: string[] }> = {
  army: {
    name: 'Army',
    blurb: 'The biggest branch. Lots of jobs, lots of deployments.',
    danger: 0.3,
    enlisted: ['Private', 'Private First Class', 'Specialist', 'Sergeant', 'Staff Sergeant', 'Sergeant First Class', 'Master Sergeant', 'Sergeant Major'],
    officers: ['Second Lieutenant', 'First Lieutenant', 'Captain', 'Major', 'Lieutenant Colonel', 'Colonel', 'Brigadier General', 'Major General', 'Lieutenant General', 'General'],
  },
  marines: {
    name: 'Marine Corps',
    blurb: 'First in, toughest training, most combat.',
    danger: 0.4,
    enlisted: ['Private', 'Private First Class', 'Lance Corporal', 'Corporal', 'Sergeant', 'Staff Sergeant', 'Gunnery Sergeant', 'Master Sergeant', 'Sergeant Major'],
    officers: ['Second Lieutenant', 'First Lieutenant', 'Captain', 'Major', 'Lieutenant Colonel', 'Colonel', 'Brigadier General', 'Major General', 'Lieutenant General', 'General'],
  },
  navy: {
    name: 'Navy',
    blurb: 'Ships, submarines and seeing the world.',
    danger: 0.2,
    enlisted: ['Seaman Recruit', 'Seaman', 'Petty Officer Third Class', 'Petty Officer Second Class', 'Petty Officer First Class', 'Chief Petty Officer', 'Senior Chief', 'Master Chief'],
    officers: ['Ensign', 'Lieutenant Junior Grade', 'Lieutenant', 'Lieutenant Commander', 'Commander', 'Captain', 'Rear Admiral', 'Vice Admiral', 'Admiral'],
  },
  air_force: {
    name: 'Air Force',
    blurb: 'Jets, tech and the comfiest bases.',
    danger: 0.15,
    enlisted: ['Airman', 'Airman First Class', 'Senior Airman', 'Staff Sergeant', 'Technical Sergeant', 'Master Sergeant', 'Senior Master Sergeant', 'Chief Master Sergeant'],
    officers: ['Second Lieutenant', 'First Lieutenant', 'Captain', 'Major', 'Lieutenant Colonel', 'Colonel', 'Brigadier General', 'Major General', 'Lieutenant General', 'General'],
  },
  coast_guard: {
    name: 'Coast Guard',
    blurb: 'Rescues at sea and drug busts, close to home.',
    danger: 0.08,
    enlisted: ['Seaman Recruit', 'Seaman', 'Petty Officer Third Class', 'Petty Officer Second Class', 'Petty Officer First Class', 'Chief Petty Officer', 'Senior Chief', 'Master Chief'],
    officers: ['Ensign', 'Lieutenant Junior Grade', 'Lieutenant', 'Lieutenant Commander', 'Commander', 'Captain', 'Rear Admiral', 'Vice Admiral', 'Admiral'],
  },
}

export const ENLIST_AGE: [number, number] = [18, 39]
export const CONTRACT_YEARS = 4
/** Years for a military pension. */
export const PENSION_YEARS = 20

export const militaryOf = (s: GameState) => s.military
export const onActiveDuty = (s: GameState) => s.military?.status === 'active'
export const isVeteran = (s: GameState) => s.military?.status === 'veteran' && s.military.discharge !== 'dishonorable'
export const ladder = (m: Military) => (m.officer ? BRANCHES[m.branch].officers : BRANCHES[m.branch].enlisted)
export const rankTitle = (m: Military) => ladder(m)[Math.min(m.rank, ladder(m).length - 1)]

/** Yearly base pay. Officers start higher and climb faster. */
export const basePay = (m: Military) => (m.officer ? 48_000 + m.rank * 22_000 : 26_000 + m.rank * 7_000) * (1 + Math.min(m.years, 20) * 0.015)

/** Pay this year: base pay on duty, combat pay when deployed, and the GI Bill for veterans in school. */
export function militaryPay(s: GameState): number {
  const m = s.military
  // ROTC pays tuition while you're in college.
  if (!m) return s.flags.rotc && s.education.stage === 'university' ? tuitionOf(s) : 0
  if (m.status === 'active') return Math.round(basePay(m) * (m.deployed ? 1.2 : 1))
  // The GI Bill pays tuition for veterans who served three years with an honorable discharge.
  const stage = s.education.stage
  if (giBill(s) && (stage === 'university' || stage === 'grad_school')) return Math.round(tuitionOf(s) + 12_000)
  return 0
}

export const giBill = (s: GameState) => !!s.military && s.military.status === 'veteran' && s.military.years >= 3 && (s.military.discharge === 'honorable' || s.military.discharge === 'medical')

export function enlistProblem(s: GameState, officer = false): string | null {
  const age = s.character.age
  if (s.military?.status === 'active') return 'Already serving'
  if (s.military?.discharge === 'dishonorable') return 'Dishonorably discharged'
  if (age < ENLIST_AGE[0]) return `Must be ${ENLIST_AGE[0]}+`
  if (age > ENLIST_AGE[1]) return `Must be under ${ENLIST_AGE[1] + 1}`
  if (cityOf(s).country !== 'us') return 'Live in the US to enlist'
  if (s.flags.convicted) return 'Felony record'
  if (s.stats.health < 40) return 'Not healthy enough'
  if (!s.education.degrees.includes('high_school')) return 'Needs a high school diploma or GED'
  if (officer && !s.education.degrees.includes('bachelor')) return "Officers need a bachelor's degree"
  if (s.education.stage === 'university' || s.education.stage === 'grad_school') return 'Finish school first'
  return null
}

export function enlist(s: GameState, rng: Rng, branch: Branch, officer: boolean): Outcome | null {
  if (enlistProblem(s, officer)) return null
  const b = BRANCHES[branch]
  const fit = (s.stats.health - 40) / 120 + (s.stats.smarts - 50) / 300
  if (!rng.chance(Math.max(0.2, Math.min(0.97, 0.75 + fit)))) return { text: `You didn't pass the ${b.name} entrance exams. You can try again next year.`, tone: 'bad', stats: { happiness: -4 } }
  return {
    text: officer
      ? `You went through officer training and were commissioned as ${aOrAn(b.officers[0])} in the ${b.name}.`
      : `You enlisted in the ${b.name}. Boot camp was brutal, but you made it through as ${aOrAn(b.enlisted[0])}.`,
    tone: 'good',
    stats: { health: 6, happiness: 2 },
    apply: (g) => {
      if (g.job) addLog(g, 'You left your civilian job to serve.', 'neutral')
      g.job = null
      const prev = g.military
      g.military = { branch, rank: 0, officer, status: 'active', years: prev?.years ?? 0, yearsAtRank: 0, contract: CONTRACT_YEARS, standing: officer ? 60 : 55, deployments: prev?.deployments ?? 0, medals: prev?.medals ?? [] }
      mail(g, `U.S. ${b.name}`, 'Orders: report for duty', `Welcome to the ${b.name}. Your ${CONTRACT_YEARS}-year contract begins now. Pay: ${fmtMoney(basePay(g.military!))} a year, plus housing and health care.`, 'good')
    },
  }
}

export function joinRotc(s: GameState): Outcome | null {
  if (s.flags.rotc || s.education.stage !== 'university' || s.military) return null
  return {
    text: 'You joined ROTC. The military pays your tuition, and you will serve as an officer after graduation.',
    tone: 'good',
    apply: (g) => void (g.flags.rotc = true),
  }
}

export function seekPromotion(s: GameState, rng: Rng): Outcome | null {
  const m = s.military
  if (!m || m.status !== 'active') return null
  if (m.rank >= ladder(m).length - 1) return { text: "You're already at the top of the ladder.", tone: 'neutral' }
  const p = (m.standing - 45) / 70 + Math.min(m.yearsAtRank, 4) * 0.08 - m.rank * 0.04
  if (!rng.chance(Math.max(0.03, Math.min(0.9, p)))) return { text: 'The promotion board passed you over this year.', tone: 'bad', stats: { happiness: -3 } }
  return { text: `You were promoted to ${ladder(m)[m.rank + 1]}!`, tone: 'good', stats: { happiness: 8 }, apply: (g) => promote(g.military!) }
}

function promote(m: Military) {
  m.rank += 1
  m.yearsAtRank = 0
  m.standing = clamp(m.standing - 10)
}

export function train(s: GameState, rng: Rng): Outcome | null {
  const m = s.military
  if (!m || m.status !== 'active') return null
  return { text: rng.pick(['You volunteered for extra field training.', 'You took a leadership course.', 'You aced your fitness test.']), tone: 'good', stats: { health: 2 }, apply: (g) => void (g.military!.standing = clamp(g.military!.standing + rng.int(5, 10))) }
}

/** Leave when your contract is up, or early with a general discharge. */
export function leaveService(s: GameState): Outcome | null {
  const m = s.military
  if (!m || m.status !== 'active') return null
  const early = m.contract > 0
  return {
    text: early ? 'You left the military before your contract was up. You got a general discharge.' : `You finished your service as ${aOrAn(rankTitle(m))} with an honorable discharge.`,
    tone: early ? 'bad' : 'good',
    stats: { happiness: early ? -2 : 6 },
    apply: (g) => discharge(g, early ? 'general' : 'honorable'),
  }
}

function discharge(g: GameState, kind: NonNullable<Military['discharge']>) {
  const m = g.military!
  m.status = 'veteran'
  m.discharge = kind
  m.deployed = false
  // Twenty years earns a pension of half your base pay.
  if (m.years >= PENSION_YEARS && kind !== 'dishonorable') {
    const pension = Math.round(basePay(m) * 0.5)
    g.pension += pension
    addLog(g, `After ${m.years} years of service, your military pension pays ${fmtMoney(pension)} a year.`, 'good')
  }
}

export type MilitaryAction = { type: 'enlist'; branch: Branch; officer: boolean } | { type: 'rotc' } | { type: 'mil_promotion' } | { type: 'mil_train' } | { type: 'mil_leave' }

export function militaryAction(s: GameState, rng: Rng, a: MilitaryAction): Outcome | null {
  switch (a.type) {
    case 'enlist':
      return enlist(s, rng, a.branch, a.officer)
    case 'rotc':
      return joinRotc(s)
    case 'mil_promotion':
      return seekPromotion(s, rng)
    case 'mil_train':
      return train(s, rng)
    case 'mil_leave':
      return leaveService(s)
  }
}

export const militaryKey = (a: MilitaryAction): string | null => (a.type === 'enlist' || a.type === 'mil_promotion' || a.type === 'mil_train' ? a.type : null)

// ---------- Yearly ----------

export function militaryTick(s: GameState, rng: Rng) {
  // ROTC graduates are commissioned straight out of college.
  if (s.flags.rotc && !s.military && s.education.degrees.includes('bachelor') && !s.education.stage) {
    delete s.flags.rotc
    const branch: Branch = 'army'
    s.job = null
    s.military = { branch, rank: 0, officer: true, status: 'active', years: 0, yearsAtRank: 0, contract: CONTRACT_YEARS, standing: 60, deployments: 0, medals: [] }
    addLog(s, `You graduated and were commissioned as ${aOrAn(BRANCHES[branch].officers[0])} in the Army, as ROTC promised.`, 'good')
  }
  const m = s.military
  if (!m || m.status !== 'active') return
  m.years += 1
  m.yearsAtRank += 1
  m.contract -= 1
  m.standing = clamp(m.standing + (s.stats.health - 50) / 20 + (s.stats.smarts - 50) / 25 + rng.int(-6, 6))
  m.deployed = false
  s.job = null
  // Automatic promotions for steady service.
  if (m.rank < ladder(m).length - 1 && m.yearsAtRank >= (m.officer ? 3 : 2) && m.standing >= 60 && m.rank < 5 && rng.chance(0.45)) {
    promote(m)
    addLog(s, `You were promoted to ${rankTitle(m)}.`, 'good')
  }
  if (rng.chance(BRANCHES[m.branch].danger + (s.flags.at_war ? 0.25 : 0))) s.scheduled.push({ eventId: 'mil_deployment', atAge: s.character.age })
  if (m.contract <= 0) s.scheduled.push({ eventId: 'mil_reenlist', atAge: s.character.age })
}

// ---------- Events ----------

const serving = (s: GameState) => onActiveDuty(s)
const branchName = (s: GameState) => BRANCHES[s.military!.branch].name

/** A deployment's outcome: medals, injuries, or worse. */
function combat(s: GameState, rng: Rng, brave: number): Outcome {
  const roll = rng.next() + brave
  const deadly = rng.chance(0.015 + Math.max(0, brave) * 0.04)
  if (deadly && !s.sandbox?.immortal) return { text: 'You were killed in action. Your unit carried your name home.', tone: 'bad', death: 'wounds suffered in combat' }
  const hurt = rng.chance(0.12 + Math.max(0, brave) * 0.2)
  return {
    text: '',
    apply: (g) => {
      const x = g.military!
      x.deployments += 1
      x.deployed = true
      x.standing = clamp(x.standing + 6 + Math.round(brave * 20))
      const medal = roll > 1.25 ? (rng.chance(0.15) ? 'Medal of Honor' : rng.chance(0.4) ? 'Silver Star' : 'Bronze Star') : null
      if (medal) {
        x.medals.push(medal)
        g.renown.fame = clamp(g.renown.fame + (medal === 'Medal of Honor' ? 25 : 3))
        g.renown.image = clamp(g.renown.image + (medal === 'Medal of Honor' ? 20 : 3))
        addLog(g, `You were awarded the ${medal} for heroism.`, 'good')
      }
      if (hurt) {
        x.medals.push('Purple Heart')
        catchCondition(g, rng.pick(['broken_leg', 'concussion', 'back_pain'] as const), 'You were wounded in combat.')
        if (rng.chance(0.3)) g.flags.ptsd = true
      }
      addLog(g, hurt ? `You were wounded during your deployment and awarded the Purple Heart.` : `You came home safe from your deployment with the ${branchName(g)}.`, hurt ? 'bad' : 'good')
      g.stats.happiness = clamp(g.stats.happiness - (hurt ? 10 : 4))
      if (medal && x.rank < ladder(x).length - 1) promote(x)
    },
  }
}

export const MILITARY_EVENTS: GameEvent[] = [
  {
    id: 'mil_deployment',
    scheduledOnly: true,
    when: serving,
    text: (s) => `Your unit is being deployed overseas.${people(s, 'spouse', 'child').length ? ' Your family is scared.' : ''} During a firefight, your squad is pinned down. What do you do?`,
    choices: [
      { label: 'Charge to save your squad', resolve: (s, rng) => combat(s, rng, 0.3) },
      { label: 'Hold your position and follow orders', resolve: (s, rng) => combat(s, rng, 0.05) },
      { label: 'Stay in cover', resolve: (s, rng) => ({ ...combat(s, rng, -0.2), stats: { happiness: -2 } }) },
    ],
  },
  {
    id: 'mil_reenlist',
    scheduledOnly: true,
    when: serving,
    text: (s) => `Your ${CONTRACT_YEARS}-year contract with the ${branchName(s)} is up. You're ${aOrAn(rankTitle(s.military!))} with ${s.military!.years} years in. ${s.military!.years < PENSION_YEARS ? `At ${PENSION_YEARS} years you'd earn a pension.` : ''}`,
    choices: [
      {
        label: `Reenlist (bonus)`,
        resolve: (s) => {
          const bonus = Math.round(10_000 + s.military!.rank * 5_000)
          return { text: `You signed on for ${CONTRACT_YEARS} more years and got a ${fmtMoney(bonus)} bonus.`, tone: 'good', money: bonus, apply: (g) => void (g.military!.contract = CONTRACT_YEARS) }
        },
      },
      { label: 'Leave with an honorable discharge', resolve: (s) => ({ text: `You left the ${branchName(s)} as ${aOrAn(rankTitle(s.military!))}. Thank you for your service.`, tone: 'good', stats: { happiness: 6 }, apply: (g) => discharge(g, 'honorable') }) },
    ],
  },
  {
    id: 'mil_hazing',
    minAge: 18,
    cooldown: 6,
    weight: 0.6,
    when: serving,
    text: () => 'Some soldiers in your unit are hazing a new recruit.',
    choices: [
      { label: 'Report it', resolve: (_s, rng) => (rng.chance(0.7) ? { text: 'You reported it. The hazing stopped and your commander noticed.', tone: 'good', apply: (g) => void (g.military!.standing = clamp(g.military!.standing + 6)) } : { text: 'You reported it. Your unit froze you out for months.', tone: 'bad', stats: { happiness: -6 } }) },
      { label: 'Join in', resolve: (_s, rng) => (rng.chance(0.25) ? { text: 'You got caught hazing. Court-martial.', tone: 'bad', apply: (g) => discharge(g, 'dishonorable') } : { text: 'You joined in. You feel awful about it.', tone: 'bad', stats: { happiness: -4 } }) },
      { label: 'Stay out of it', resolve: () => ({ text: 'You kept your head down.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'mil_awol',
    minAge: 18,
    cooldown: 10,
    weight: 0.4,
    when: (s) => serving(s) && people(s, 'spouse', 'partner', 'child').length > 0,
    text: (s) => `${people(s, 'spouse', 'partner', 'child')[0].firstName} is going through a hard time back home, and your leave request was denied.`,
    choices: [
      { label: 'Accept it and call every night', resolve: () => ({ text: 'You called home every night. It helped a little.', tone: 'neutral', closeness: { spouse: 3, partner: 3, child: 3 }, stats: { happiness: -3 } }) },
      { label: 'Go AWOL', resolve: (_s, rng) => (rng.chance(0.5) ? { text: 'You went home without permission. You were court-martialed and kicked out.', tone: 'bad', closeness: { spouse: 8, partner: 8, child: 8 }, apply: (g) => discharge(g, 'dishonorable') } : { text: 'You went AWOL for a week. You were busted down a rank.', tone: 'bad', closeness: { spouse: 8, partner: 8, child: 8 }, apply: (g) => void (g.military!.rank = Math.max(0, g.military!.rank - 1)) }) },
    ],
  },
  {
    id: 'mil_special_forces',
    minAge: 20,
    maxAge: 34,
    once: true,
    weight: 0.6,
    when: (s) => serving(s) && s.stats.health >= 70 && s.military!.standing >= 65 && s.military!.branch !== 'coast_guard',
    text: (s) => `Your commander thinks you have what it takes to try out for ${s.military!.branch === 'navy' ? 'the SEALs' : 'special forces'}.`,
    choices: [
      {
        label: 'Try out',
        resolve: (s, rng) =>
          rng.chance(0.25 + (s.stats.health - 70) / 60)
            ? { text: 'You made it through the hardest training in the world. You wear the badge now.', tone: 'good', stats: { happiness: 15, health: 5 }, apply: (g) => { g.military!.medals.push('Special Forces Tab'); g.military!.standing = clamp(g.military!.standing + 15) } }
            : { text: "You washed out on day nine. No shame in that, but it stings.", tone: 'bad', stats: { happiness: -6 } },
      },
      { label: 'Not for me', resolve: () => ({ text: 'You passed on the tryout.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'mil_ptsd',
    minAge: 19,
    cooldown: 4,
    when: (s) => !!s.flags.ptsd,
    text: () => 'Nightmares from your deployment keep you up most nights.',
    choices: [
      { label: 'Get help at the VA', resolve: () => ({ text: 'You started therapy at the VA. It is slowly getting better.', tone: 'good', stats: { happiness: 6 }, apply: (g) => void (g.flags.ptsd = false) }) },
      { label: 'Tough it out alone', resolve: () => ({ text: 'You tried to push through on your own.', tone: 'bad', stats: { happiness: -8, health: -3 } }) },
    ],
  },
  {
    id: 'mil_veteran_thanks',
    minAge: 22,
    cooldown: 6,
    weight: 0.5,
    when: isVeteran,
    text: () => '',
    resolve: () => ({ text: 'A stranger bought your lunch and thanked you for your service.', tone: 'good', stats: { happiness: 3 } }),
  },
]

import { careCut, ownCare, withJob } from './perks'
import { lawOn } from './laws'
import { mail } from './inbox'
import type { Rng } from './rng'
import type { GameState, Outcome, Tone } from './types'
import { addLog, aOrAn, clamp, fmtMoney, people } from './util'

// ---------- Types ----------

export type ConditionId =
  | 'flu'
  | 'fever'
  | 'pneumonia'
  | 'broken_arm'
  | 'broken_leg'
  | 'sprained_ankle'
  | 'concussion'
  | 'torn_acl'
  | 'back_pain'
  | 'migraines'
  | 'depression'
  | 'asthma'
  | 'diabetes'
  | 'high_blood_pressure'
  | 'heart_disease'
  | 'cancer'
  | 'arthritis'
  | 'anxiety'
  | 'crohns'
  | 'ms'
  | 'kidney_disease'
  | 'parkinsons'
  | 'alzheimers'
  | 'stroke'
export type DoctorTier = 'clinic' | 'specialist' | 'best'

export interface Condition {
  id: string
  kind: ConditionId
  /** Age it started. */
  since: number
  /** Years it has gone untreated. */
  untreated: number
  /** Found by a doctor? Some illnesses hide until they're serious. */
  found: boolean
  /** A long-term illness kept under control with ongoing care (and a yearly bill). Flare-ups undo it. */
  managed?: boolean
}

/** Getting back on your feet after a big operation or illness. */
export interface Recovery {
  what: string
  /** Years still to go. */
  years: number
  plan: RecoveryPlan
}
export type RecoveryPlan = 'home' | 'pt' | 'rehab'

/** A popup the player has to acknowledge. */
export interface Notice {
  id: string
  title: string
  text: string
  tone: Tone
  /** Offer a trip to the doctor. */
  doctor?: boolean
}

interface ConditionDef {
  name: string
  injury: boolean
  /** Health lost each year it goes untreated. */
  drain: number
  happiness: number
  /** Base cost to treat. */
  cost: number
  /** Chance a year that it clears up by itself. */
  heals: number
  /** Treatment manages it rather than curing it. */
  chronic?: boolean
  /** Kills if left alone this many years. */
  deadly?: number
  /** Doesn't show symptoms until it's found or gets bad. */
  hidden?: boolean
  minAge: number
  maxAge?: number
  /** Relative chance a year, before age and health adjust it. */
  odds: number
  /** Gets slowly worse even when managed: health and smarts lost each year. */
  progressive?: { health: number; smarts: number }
  /** Years of recovery after it's treated. */
  recovery?: number
}

export const CONDITIONS: Record<ConditionId, ConditionDef> = {
  flu: { name: 'the flu', injury: false, drain: 3, happiness: -3, cost: 150, heals: 0.85, minAge: 0, odds: 6 },
  fever: { name: 'a high fever', injury: false, drain: 3, happiness: -3, cost: 120, heals: 0.8, minAge: 0, maxAge: 12, odds: 4 },
  pneumonia: { name: 'pneumonia', injury: false, drain: 8, happiness: -6, cost: 4_000, heals: 0.5, deadly: 3, minAge: 0, odds: 1.2 },
  broken_arm: { name: 'a broken arm', injury: true, drain: 4, happiness: -5, cost: 2_500, heals: 0.5, minAge: 3, odds: 2 },
  broken_leg: { name: 'a broken leg', injury: true, drain: 5, happiness: -6, cost: 6_000, heals: 0.4, minAge: 3, odds: 1.2 },
  sprained_ankle: { name: 'a sprained ankle', injury: true, drain: 2, happiness: -3, cost: 300, heals: 0.85, minAge: 6, odds: 2.5 },
  concussion: { name: 'a concussion', injury: true, drain: 4, happiness: -4, cost: 1_500, heals: 0.6, minAge: 5, odds: 1 },
  torn_acl: { name: 'a torn ACL', injury: true, drain: 3, happiness: -6, cost: 25_000, heals: 0.05, minAge: 12, odds: 0.5 },
  back_pain: { name: 'chronic back pain', injury: false, drain: 2, happiness: -4, cost: 3_000, heals: 0.1, minAge: 30, odds: 2 },
  migraines: { name: 'migraines', injury: false, drain: 1, happiness: -5, cost: 800, heals: 0.15, minAge: 12, odds: 1.5 },
  depression: { name: 'depression', injury: false, drain: 2, happiness: -12, cost: 2_000, heals: 0.15, minAge: 13, odds: 1.2 },
  asthma: { name: 'asthma', injury: false, drain: 1, happiness: -2, cost: 600, heals: 0.05, chronic: true, minAge: 2, odds: 0.8 },
  diabetes: { name: 'type 2 diabetes', injury: false, drain: 3, happiness: -3, cost: 2_500, heals: 0, chronic: true, minAge: 30, odds: 0.9 },
  high_blood_pressure: { name: 'high blood pressure', injury: false, drain: 2, happiness: 0, cost: 500, heals: 0, chronic: true, hidden: true, minAge: 35, odds: 1.6 },
  heart_disease: { name: 'heart disease', injury: false, drain: 5, happiness: -4, cost: 60_000, heals: 0, deadly: 9, minAge: 45, odds: 0.8 },
  cancer: { name: 'cancer', injury: false, drain: 10, happiness: -10, cost: 150_000, heals: 0, deadly: 3, hidden: true, minAge: 25, odds: 0.5, recovery: 2 },
  arthritis: { name: 'arthritis', injury: false, drain: 1, happiness: -3, cost: 1_500, heals: 0, chronic: true, minAge: 50, odds: 1.6 },
  anxiety: { name: 'an anxiety disorder', injury: false, drain: 1, happiness: -8, cost: 1_500, heals: 0.2, minAge: 12, odds: 1.4 },
  crohns: { name: "Crohn's disease", injury: false, drain: 3, happiness: -5, cost: 12_000, heals: 0, chronic: true, minAge: 15, maxAge: 40, odds: 0.3 },
  ms: { name: 'multiple sclerosis', injury: false, drain: 3, happiness: -6, cost: 40_000, heals: 0, chronic: true, minAge: 20, maxAge: 50, odds: 0.2, progressive: { health: 1, smarts: 0 } },
  kidney_disease: { name: 'kidney disease', injury: false, drain: 3, happiness: -3, cost: 20_000, heals: 0, chronic: true, hidden: true, deadly: 7, minAge: 45, odds: 0.5 },
  parkinsons: { name: "Parkinson's disease", injury: false, drain: 3, happiness: -5, cost: 6_000, heals: 0, chronic: true, minAge: 55, odds: 0.3, progressive: { health: 2, smarts: 0 } },
  alzheimers: { name: "Alzheimer's disease", injury: false, drain: 2, happiness: -4, cost: 8_000, heals: 0, chronic: true, hidden: true, minAge: 68, odds: 0.6, progressive: { health: 1, smarts: 3 } },
  stroke: { name: 'a stroke', injury: false, drain: 12, happiness: -8, cost: 80_000, heals: 0, deadly: 2, minAge: 55, odds: 0.5, recovery: 3 },
}

// Treated hearts and broken legs need time too.
CONDITIONS.heart_disease.recovery = 2
CONDITIONS.broken_leg.recovery = 1
CONDITIONS.torn_acl.recovery = 1

export const RECOVERY_PLANS: Record<RecoveryPlan, { label: string; cost: number; blurb: string }> = {
  home: { label: 'Rest at home', cost: 0, blurb: 'Free, but slow and lonely. Work suffers.' },
  pt: { label: 'Physical therapy', cost: 6_000, blurb: 'A therapist a few times a week. Faster, and you keep up at work.' },
  rehab: { label: 'Top rehab center', cost: 45_000, blurb: 'Live-in care, the best therapists, a pool and a chef. The fastest way back.' },
}

export const DOCTORS: Record<DoctorTier, { label: string; cost: number; success: number; blurb: string }> = {
  clinic: { label: 'Walk-in clinic', cost: 0.5, success: 0.55, blurb: 'Cheap and quick. Hit or miss.' },
  specialist: { label: 'Specialist', cost: 1, success: 0.8, blurb: 'A doctor who treats exactly this.' },
  best: { label: 'The best hospital money can buy', cost: 6, success: 0.95, blurb: 'World-famous surgeons, a private wing, no waiting.' },
}

export const CHECKUP_COST = 300

// ---------- State ----------

export const conditionsOf = (s: GameState): Condition[] => s.conditions ?? []
/** Problems that need a doctor: found and not under control. */
export const knownConditions = (s: GameState) => conditionsOf(s).filter((c) => c.found && !c.managed)
/** Long-term illnesses kept under control. */
export const managedConditions = (s: GameState) => conditionsOf(s).filter((c) => c.managed)
/** What staying on top of managed illnesses costs a year after insurance. */
export const medsCost = (s: GameState) => (s.vampire ? 0 : Math.round(managedConditions(s).reduce((a, c) => a + CONDITIONS[c.kind].cost * 0.4, 0) * (1 - coverage(s).share) * careCut(s)))
/** Cancer's stage grows with each year it goes untreated. */
export const cancerStage = (c: Condition) => Math.min(4, 1 + c.untreated)

function manage(c: Condition) {
  c.managed = true
  c.untreated = 0
  c.found = true
}

/** Starts a recovery after a big treatment, unless one is already longer. */
function startRecovery(s: GameState, kind: ConditionId) {
  const years = CONDITIONS[kind].recovery
  if (!years || (s.recovery && s.recovery.years >= years)) return
  s.recovery = { what: CONDITIONS[kind].name.replace(/^(an?|the) /, ''), years, plan: s.recovery?.plan ?? 'home' }
}

export function setRecoveryPlan(s: GameState, plan: RecoveryPlan): Outcome | null {
  if (!s.recovery || s.recovery.plan === plan) return null
  return { text: `You switched your recovery to ${RECOVERY_PLANS[plan].label.toLowerCase()}.`, tone: 'neutral', apply: (g) => void (g.recovery && (g.recovery.plan = plan)) }
}

/** What this year's recovery plan costs after insurance. */
export const recoveryCost = (s: GameState) => (s.recovery ? Math.round(RECOVERY_PLANS[s.recovery.plan].cost * (1 - coverage(s).share) * careCut(s)) : 0)

/** A year of getting better, and five years of watching for cancer to come back. Runs after the year's illnesses. */
function recoveryTick(s: GameState, rng: Rng) {
  const r = s.recovery
  if (r) {
    const plan = r.plan
    // Can't pay for it? You end up resting at home.
    if (plan !== 'home' && s.money < recoveryCost(s)) r.plan = 'home'
    const fx = { home: { health: 1, happy: -3, perf: -6, faster: 0 }, pt: { health: 4, happy: -1, perf: -3, faster: 0 }, rehab: { health: 7, happy: 2, perf: -1, faster: 1 } }[r.plan]
    s.stats.health = clamp(s.stats.health + fx.health)
    s.stats.happiness = clamp(s.stats.happiness + fx.happy)
    if (s.job) s.job.performance = clamp(s.job.performance + fx.perf)
    r.years -= r.plan === 'home' && rng.chance(0.3) ? 0 : 1 + fx.faster
    if (r.years <= 0) {
      addLog(s, `You've fully recovered from ${r.what}.`, 'good')
      s.stats.happiness = clamp(s.stats.happiness + 6)
      delete s.recovery
    }
  }
  const rem = s.remission
  if (rem) {
    const years = s.character.age - rem.since
    if (years >= 5) {
      addLog(s, 'Five years cancer-free. Your doctors say you are cured.', 'good')
      notify(s, 'Cancer-free', 'Five years without the cancer coming back. Your oncologist used the word "cured".', 'good')
      s.stats.happiness = clamp(s.stats.happiness + 10)
      delete s.remission
    } else if (!has(s, 'cancer') && rng.chance(0.14 * (1 - years / 5))) {
      catchCondition(s, 'cancer', 'Your cancer came back.')
      const c = conditionsOf(s).find((x) => x.kind === 'cancer')
      // Remission means regular scans, so a relapse is usually caught early.
      if (c && !c.found && rng.chance(0.8)) {
        c.found = true
        addLog(s, 'A follow-up scan found that your cancer is back.', 'bad')
        notify(s, 'The cancer is back', 'A follow-up scan found it early. Get treatment soon.', 'bad', true)
      }
      delete s.remission
    }
  }
}
export const noticesOf = (s: GameState): Notice[] => s.notices ?? []
export const conditionName = (c: Condition) => CONDITIONS[c.kind].name
const has = (s: GameState, kind: ConditionId) => conditionsOf(s).some((c) => c.kind === kind)

export function notify(s: GameState, title: string, text: string, tone: Tone = 'bad', doctor = false) {
  const list = (s.notices ??= [])
  // Only the latest few: a pile of stale popups from years ago helps nobody.
  if (list.some((n) => n.title === title && n.text === text)) return
  list.push({ id: `note${s.nextId++}`, title, text, tone, doctor })
  if (list.length > 5) list.splice(0, list.length - 5)
}

export function dismissNotice(s: GameState, id: string): GameState {
  return { ...s, notices: noticesOf(s).filter((n) => n.id !== id) }
}

/** You got sick or hurt. Shows a popup unless the illness is still hidden. */
export function catchCondition(s: GameState, kind: ConditionId, how?: string): boolean {
  if (s.vampire || has(s, kind)) return false
  const d = CONDITIONS[kind]
  const found = !d.hidden
  ;(s.conditions ??= []).push({ id: `cond${s.nextId++}`, kind, since: s.character.age, untreated: 0, found })
  s.stats.health = clamp(s.stats.health - Math.ceil(d.drain / 2))
  s.stats.happiness = clamp(s.stats.happiness + Math.round(d.happiness / 2))
  if (found) {
    const text = how ?? (d.injury ? `You suffered ${d.name}.` : `You came down with ${d.name}.`)
    addLog(s, text, 'bad')
    notify(s, d.injury ? 'You got hurt' : "You're sick", `${text} ${d.heals >= 0.7 ? 'It may clear up on its own, but a doctor can help.' : 'You should see a doctor.'}`, 'bad', true)
  }
  return true
}

// ---------- Yearly ----------

/** New illnesses and injuries, and what old ones do to you. */
/** The most health all your conditions together can take in one year. */
const MAX_DRAIN = 4

export function healthTick(s: GameState, rng: Rng) {
  if (s.vampire) {
    delete s.conditions
    return
  }
  const age = s.character.age
  // Parents take sick kids to the doctor.
  const parents = age < 18 && people(s, 'mother', 'father', 'guardian').length > 0
  // Adults with good coverage see a doctor now and then without being asked,
  // so everyday problems get handled. Deadly ones still need you to act.
  const insured = age >= 18 && coverage(s).share >= 0.6
  // Bodies cope: all conditions together drain at most this much a year.
  let drained = 0
  // Existing conditions: heal, linger or get worse.
  // Older saves remember managed illnesses as flags: put them on the list.
  for (const k of Object.keys(CONDITIONS) as ConditionId[])
    if (s.flags[`managed_${k}`]) {
      delete s.flags[`managed_${k}`]
      if (!has(s, k)) (s.conditions ??= []).push({ id: `cond${s.nextId++}`, kind: k, since: age, untreated: 0, found: true, managed: true })
    }
  for (const c of [...conditionsOf(s)]) {
    const d = CONDITIONS[c.kind]
    if (c.managed) {
      // Even under control, some illnesses slowly get worse.
      if (d.progressive) {
        s.stats.health = clamp(s.stats.health - d.progressive.health)
        s.stats.smarts = clamp(s.stats.smarts - d.progressive.smarts)
      }
      // Can't pay for your care? It slips out of control.
      const broke = age >= 18 && s.money < 0
      if (broke || rng.chance(0.06)) {
        c.managed = false
        const text = broke ? `You couldn't keep paying for care, and your ${d.name.replace(/^(an?|the) /, '')} flared up.` : `Your ${d.name.replace(/^(an?|the) /, '')} flared up.`
        addLog(s, text, 'bad')
        notify(s, 'A flare-up', `${text} See a doctor to get it back under control.`, 'bad', true)
      }
      continue
    }
    if (parents && c.found && (d.drain >= 4 || d.deadly || d.chronic) && rng.chance(0.85)) {
      if (d.chronic) {
        manage(c)
        addLog(s, `Your parents took you to the doctor for ${d.name}. It's under control now.`, 'good')
        continue
      }
      s.conditions = conditionsOf(s).filter((x) => x.id !== c.id)
      addLog(s, `Your parents took you to the doctor for ${d.name}. You got better.`, 'good')
      startRecovery(s, c.kind)
      continue
    }
    if (rng.chance(d.heals)) {
      s.conditions = conditionsOf(s).filter((x) => x.id !== c.id)
      if (c.found) addLog(s, `Your ${d.name.replace(/^(an?|the) /, '')} cleared up.`, 'good')
      continue
    }
    // Most people get to a doctor eventually, insured or not: uninsured just go less often (urgent care, the ER).
    if (age >= 18 && c.found && !d.deadly && rng.chance(insured ? 0.35 : 0.2)) {
      if (d.chronic) manage(c)
      else s.conditions = conditionsOf(s).filter((x) => x.id !== c.id)
      addLog(
        s,
        `${insured ? 'Your regular doctor' : 'A clinic'} ${d.chronic ? 'got your' : 'treated your'} ${d.name.replace(/^(an?|the) /, '')}${d.chronic ? ' under control' : ''}.${insured ? ' Insurance covered most of it.' : ''}`,
        'good',
      )
      continue
    }
    c.untreated += 1
    const drain = Math.min(d.drain, Math.max(0, MAX_DRAIN - drained))
    drained += drain
    s.stats.health = clamp(s.stats.health - drain)
    s.stats.happiness = clamp(s.stats.happiness + d.happiness)
    // Hidden illnesses show themselves once they're bad.
    if (!c.found && (c.untreated >= 2 || rng.chance(0.3))) {
      c.found = true
      addLog(s, `You were diagnosed with ${d.name}.`, 'bad')
      notify(s, 'Bad news from the doctor', `Tests show you have ${d.name}. ${d.deadly ? 'It is serious. Get treatment soon.' : 'It needs treatment.'}`, 'bad', true)
    } else if (c.found && d.deadly && c.untreated === d.deadly - 1) {
      notify(s, 'Your condition is getting worse', `Your ${d.name.replace(/^(an?|the) /, '')} is getting dangerous. Without treatment it could kill you.`, 'bad', true)
    }
  }
  recoveryTick(s, rng)
  // New ones. Older and less healthy people get sick more.
  const risk = (0.1 + Math.max(0, age - 40) / 250 + Math.max(0, 55 - s.stats.health) / 300) * (s.athlete?.stage === 'pro' ? 1.2 : 1)
  if (!rng.chance(risk)) return
  const pool = (Object.keys(CONDITIONS) as ConditionId[])
    .filter((k) => age >= CONDITIONS[k].minAge && age <= (CONDITIONS[k].maxAge ?? 200) && !has(s, k))
    .map((k) => ({
      item: k,
      weight: CONDITIONS[k].odds * (CONDITIONS[k].minAge >= 30 ? 1 + (age - 30) / 25 : 1) * (CONDITIONS[k].deadly && CONDITIONS[k].minAge >= 25 ? Math.min(1, Math.max(0.15, (age - 20) / 30)) : 1),
    }))
  const kind = rng.weighted(pool)
  if (kind) catchCondition(s, kind)
}

/** Untreated deadly conditions. Returns a cause of death or null. */
export function deadlyCondition(s: GameState, rng: Rng): string | null {
  for (const c of conditionsOf(s)) {
    const d = CONDITIONS[c.kind]
    if (d.deadly && c.untreated >= d.deadly && rng.chance(0.5)) return d.name.replace(/^an? /, '')
  }
  return null
}

// ---------- Doctor ----------

/** Insurance from a job covers most of the bill; parents pay for kids. */
export function coverage(s: GameState): { share: number; who: string } {
  if (s.character.age < 18) return { share: 1, who: 'Your parents pay' }
  if (s.military?.status === 'active') return { share: 1, who: 'Military health care covers everything' }
  if (s.job || s.athlete?.stage === 'pro') return { share: 0.7, who: 'Insurance from work covers 70%' }
  if (s.character.age >= 65) return { share: 0.8, who: 'Medicare covers 80%' }
  if (s.military?.status === 'veteran' && s.military.discharge !== 'dishonorable') return { share: 0.6, who: 'The VA covers 60%' }
  if (lawOn(s, 'public_health')) return { share: 0.5, who: 'Public health care covers 50%' }
  return { share: 0, who: 'No insurance' }
}

export const treatmentCost = (s: GameState, c: Condition, tier: DoctorTier) => Math.round(CONDITIONS[c.kind].cost * DOCTORS[tier].cost * (1 - coverage(s).share) * careCut(s))

/** Your own clinic treats you and bills for it. */
export function treat(s: GameState, rng: Rng, conditionId: string, tier: DoctorTier): Outcome | null {
  const o = treatment(s, rng, conditionId, tier)
  const c = conditionsOf(s).find((x) => x.id === conditionId)
  return o && c ? withJob(o, 'medical_clinic', treatmentCost(s, c, tier), 'Your treatment') : o
}

function treatment(s: GameState, rng: Rng, conditionId: string, tier: DoctorTier): Outcome | null {
  const c = conditionsOf(s).find((x) => x.id === conditionId && x.found)
  if (!c) return null
  const d = CONDITIONS[c.kind]
  const cost = treatmentCost(s, c, tier)
  if (s.money < cost && cost > 0) return null
  const doc = DOCTORS[tier]
  // Late treatment is less likely to work.
  const p = Math.min(0.97, Math.max(0.1, doc.success - c.untreated * 0.08 - (d.deadly ? 0.1 : 0)) + (ownCare(s) ? 0.1 : 0))
  const bill = cost ? ` The bill was ${fmtMoney(cost)}.` : ''
  if (d.chronic) {
    return {
      text: `${doc.label === DOCTORS.best.label ? 'Top doctors' : 'A doctor'} put you on a treatment plan for ${d.name}. It's under control.${bill}`,
      tone: 'good',
      money: -cost,
      stats: { health: 4, happiness: 3 },
      apply: (g) => {
        const x = conditionsOf(g).find((y) => y.id === conditionId)
        if (x) manage(x)
      },
    }
  }
  if (!rng.chance(p)) {
    return { text: `You saw ${aOrAn(doc.label.toLowerCase())} for ${d.name}, but the treatment didn't work.${bill}`, tone: 'bad', money: -cost, stats: { happiness: -3 } }
  }
  return {
    text: `The ${tier === 'best' ? 'hospital' : tier === 'specialist' ? 'specialist' : 'clinic'} treated your ${d.name.replace(/^(an?|the) /, '')}. You're on the mend.${bill}`,
    tone: 'good',
    money: -cost,
    stats: { health: Math.round(d.drain * 1.5), happiness: 5 },
    apply: (g) => {
      g.conditions = conditionsOf(g).filter((x) => x.id !== conditionId)
      startRecovery(g, c.kind)
      if (c.kind === 'cancer') g.remission = { since: g.character.age }
      if (g.athlete?.injured && d.injury) g.athlete.injured = Math.max(0, g.athlete.injured - 1) || undefined
      if (cost >= 10_000) mail(g, 'Hospital Billing', 'Your statement', `Treatment for ${d.name}: ${fmtMoney(cost)} after insurance. Thank you for choosing us.`, 'neutral')
    },
  }
}

/** A physical finds hidden problems early, when they're easiest to treat. */
export function checkup(s: GameState, rng: Rng): Outcome | null {
  const cost = s.character.age < 18 ? 0 : Math.round(CHECKUP_COST * (1 - coverage(s).share))
  if (s.money < cost) return null
  const hidden = conditionsOf(s).filter((c) => !c.found)
  const minor = s.character.age < 18
  return {
    text: hidden.length
      ? `Your checkup found something: ${hidden.map(conditionName).join(' and ')}. Catching it early helps.`
      : minor
        ? "Your parents took you for a checkup. The doctor says you're healthy."
        : `You got a full checkup${cost ? ` for ${fmtMoney(cost)}` : ''}. Nothing to worry about.`,
    tone: hidden.length ? 'bad' : 'good',
    money: -cost,
    stats: { health: rng.int(2, 6) },
    apply: (g) => {
      for (const c of conditionsOf(g)) c.found = true
    },
  }
}

export function therapy(s: GameState, rng: Rng): Outcome | null {
  if (s.character.age < 8) return null
  const cost = s.character.age < 18 ? 0 : Math.round(1_500 * (1 - coverage(s).share))
  if (s.money < cost) return null
  const dep = conditionsOf(s).find((c) => (c.kind === 'depression' || c.kind === 'anxiety') && c.found)
  return {
    text: dep ? 'You started seeing a therapist. For the first time in a while, things feel lighter.' : 'You talked things through with a therapist.',
    tone: 'good',
    money: -cost,
    stats: { happiness: rng.int(5, 10) },
    apply: (g) => {
      if (dep && rng.chance(0.6)) g.conditions = conditionsOf(g).filter((x) => x.id !== dep.id)
    },
  }
}

/** Kids need a parent to take them. */
export const needsParent = (s: GameState) => s.character.age < 18 && !people(s, 'mother', 'father', 'guardian').length

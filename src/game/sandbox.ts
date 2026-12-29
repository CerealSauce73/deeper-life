import { wageFactor } from './places'
import { contribute } from './accounting'
import { CAREERS_BY_ID, promote } from './careers'
import { datingPool } from './relationships'
import { Rng } from './rng'
import type { Degree, ExecRole, GameState, Sandbox, StatKey, Stats } from './types'
import { EXEC_ROLES, execSalary, valuation } from './business'
import { FORCED_LEVELS, execName, marketShare, newOps, type ExecTrait } from './ops'
import { addLog, aOrAn, clamp, createPerson, fmtMoney, people, spouseOrPartner } from './util'

/**
 * Sandbox mode: cheats for playing around. Turning it on marks the life as a sandbox life for good,
 * so a sandbox life can always be told apart from an honest one.
 */
export const newSandbox = (): Sandbox => ({
  yearlyCash: 0,
  lockedStats: null,
  immortal: false,
  noStaking: false,
  noRandomEvents: false,
  alwaysSucceed: false,
  stockMove: null,
  housingMove: null,
  queued: [],
})

export const sandboxOn = (s: GameState) => !!s.sandbox

export type Cheat =
  | { type: 'enable' }
  | { type: 'add_cash'; amount: number }
  | { type: 'set_cash'; amount: number }
  | { type: 'clear_debt' }
  | { type: 'yearly_cash'; amount: number }
  | { type: 'set_stat'; stat: StatKey; value: number }
  | { type: 'max_stats' }
  | { type: 'lock_stats'; on: boolean }
  | { type: 'toggle'; key: 'immortal' | 'noStaking' | 'noRandomEvents' | 'alwaysSucceed'; on: boolean }
  | { type: 'stock_move'; change: number | null }
  | { type: 'housing_move'; change: number | null }
  | { type: 'econ_move'; phase: import('./economy').EconPhase | null }
  | { type: 'set_price'; ticker: string; price: number }
  | { type: 'force_event'; eventId: string }
  | { type: 'queue_event'; eventId: string }
  | { type: 'unqueue_event'; index: number }
  | { type: 'skip_event' }
  | { type: 'get_job'; careerId: string; level: number }
  | { type: 'promote' }
  | { type: 'set_performance'; value: number }
  | { type: 'set_salary'; amount: number }
  | { type: 'grant_degree'; degree: Degree }
  | { type: 'set_grades'; value: number }
  | { type: 'add_person'; relation: 'friend' | 'partner' | 'child' }
  | { type: 'marry' }
  | { type: 'max_closeness' }
  | { type: 'set_renown'; fame?: number; image?: number; influence?: number }
  | { type: 'free_from_prison' }
  | { type: 'clear_record' }
  | { type: 'biz_cash'; businessId: string; amount: number }
  | { type: 'biz_reputation'; businessId: string; value: number }
  | { type: 'biz_own_all'; businessId: string }
  | { type: 'biz_performance'; businessId: string; level: number }
  | { type: 'biz_set'; businessId: string; satisfaction?: number; morale?: number; share?: number; revenue?: number }
  | { type: 'biz_exec'; businessId: string; role: ExecRole; skill?: number; trait?: ExecTrait }
  | { type: 'biz_star_execs'; businessId: string }
  | { type: 'biz_board_lock'; businessId: string; on: boolean }
  | { type: 'revive' }

const STAT_KEYS: StatKey[] = ['health', 'happiness', 'smarts', 'looks']

/** Events tied to crimes you've been caught for, dropped when your record is wiped. */
const CRIME_CONSEQUENCES = ['sec_investigation', 'corruption_probe']

const note = (s: GameState, text: string) => addLog(s, `[Sandbox] ${text}`, 'neutral')

/**
 * Applies a cheat to a working copy. Returns false if it didn't do anything.
 * Forcing events lives in the engine, which owns how events run.
 */
export function applyCheat(s: GameState, rng: Rng, c: Cheat): boolean {
  if (c.type === 'enable') {
    if (s.sandbox) return false
    s.sandbox = newSandbox()
    note(s, 'Sandbox mode is on for this life.')
    return true
  }
  const sb = s.sandbox
  if (!sb) return false
  if (s.dead && c.type !== 'revive') return false
  switch (c.type) {
    case 'add_cash':
      if (!c.amount) return false
      s.money += c.amount
      note(s, `${c.amount > 0 ? 'Added' : 'Took away'} ${fmtMoney(Math.abs(c.amount))}.`)
      return true
    case 'set_cash':
      s.money = Math.round(c.amount)
      note(s, `Set your bank balance to ${fmtMoney(s.money)}.`)
      return true
    case 'clear_debt': {
      const owed = s.loans.reduce((sum, l) => sum + l.balance, 0) + s.stocks.marginDebt + Math.max(0, -s.money)
      if (!owed) return false
      s.loans = []
      s.stocks.marginDebt = 0
      s.money = Math.max(0, s.money)
      note(s, `Wiped out ${fmtMoney(owed)} of debt.`)
      return true
    }
    case 'yearly_cash':
      sb.yearlyCash = Math.max(0, Math.round(c.amount))
      return true
    case 'set_stat':
      s.stats[c.stat] = clamp(c.value)
      if (sb.lockedStats) sb.lockedStats[c.stat] = s.stats[c.stat]
      return true
    case 'max_stats':
      for (const k of STAT_KEYS) s.stats[k] = 100
      if (sb.lockedStats) sb.lockedStats = { ...s.stats }
      note(s, 'Maxed out every stat.')
      return true
    case 'lock_stats':
      sb.lockedStats = c.on ? { ...s.stats } : null
      return true
    case 'toggle':
      sb[c.key] = c.on
      return true
    case 'stock_move':
      sb.stockMove = c.change
      return true
    case 'housing_move':
      sb.housingMove = c.change
      return true
    case 'econ_move':
      sb.econMove = c.phase
      return true
    case 'set_price': {
      const st = s.stocks.stocks.find((x) => x.ticker === c.ticker)
      // Your own company is priced from its books, so it can't be set by hand.
      if (!st || st.businessId || !(c.price > 0)) return false
      st.price = Math.round(c.price * 100) / 100
      st.history = [...st.history.slice(0, -1), st.price]
      note(s, `${st.name} (${st.ticker}) now trades at $${st.price.toLocaleString('en-US')}.`)
      return true
    }
    case 'queue_event':
      sb.queued.push(c.eventId)
      return true
    case 'unqueue_event':
      if (!sb.queued[c.index]) return false
      sb.queued.splice(c.index, 1)
      return true
    case 'skip_event':
      if (!s.pending.length) return false
      s.pending.shift()
      note(s, 'Skipped an event.')
      return true
    case 'get_job': {
      const career = CAREERS_BY_ID[c.careerId]
      const rung = career?.ladder[c.level]
      if (!rung) return false
      s.job = { careerId: c.careerId, level: c.level, salary: rung.salary, performance: 70, yearsAtLevel: 0, yearsInCareer: 0 }
      note(s, `You're now ${aOrAn(rung.title)}, earning ${fmtMoney(rung.salary)} a year.`)
      return true
    }
    case 'promote': {
      const job = s.job
      if (!job || job.level >= CAREERS_BY_ID[job.careerId].ladder.length - 1) return false
      promote(job, wageFactor(s))
      job.performance = 70
      note(s, `Promoted to ${CAREERS_BY_ID[job.careerId].ladder[job.level].title}.`)
      return true
    }
    case 'set_performance':
      if (!s.job) return false
      s.job.performance = clamp(c.value)
      return true
    case 'set_salary':
      if (!s.job || !(c.amount >= 0)) return false
      s.job.salary = Math.round(c.amount)
      note(s, `Your salary is now ${fmtMoney(s.job.salary)}.`)
      return true
    case 'grant_degree': {
      const ed = s.education
      if (ed.degrees.includes(c.degree)) return false
      // A degree needs the ones before it.
      if (c.degree !== 'high_school' && !ed.degrees.includes('high_school')) ed.degrees.push('high_school')
      if (c.degree !== 'high_school' && c.degree !== 'bachelor' && !ed.degrees.includes('bachelor')) ed.degrees.push('bachelor')
      ed.degrees.push(c.degree)
      if (c.degree === 'bachelor') ed.major ??= 'business'
      note(s, `You were handed ${aOrAn(c.degree.replace('_', ' '))} degree.`)
      return true
    }
    case 'set_grades':
      if (!s.education.stage) return false
      s.education.grades = clamp(c.value)
      return true
    case 'add_person': {
      const age = s.character.age
      if (c.relation === 'partner') {
        if (spouseOrPartner(s) || age < 14) return false
        const p = createPerson(s, rng, 'partner', { gender: rng.pick(datingPool(s)), age: Math.max(14, age + rng.int(-3, 3)), closeness: 80 })
        if (p.age >= 22) p.income = rng.int(30, 120) * 1000
        note(s, `You're now dating ${p.firstName} ${p.lastName} (${p.age}).`)
        return true
      }
      if (c.relation === 'child') {
        if (age < 16) return false
        const p = createPerson(s, rng, 'child', { age: 0, lastName: s.character.lastName, closeness: 90 })
        note(s, `Welcome, baby ${p.firstName}!`)
        return true
      }
      const p = createPerson(s, rng, 'friend', { age: Math.max(5, age + rng.int(-2, 2)), closeness: 75 })
      note(s, `${p.firstName} is now your friend.`)
      return true
    }
    case 'marry': {
      const p = people(s, 'partner')[0]
      if (!p || s.character.age < 18) return false
      p.relation = 'spouse'
      p.closeness = clamp(p.closeness + 10)
      p.age = Math.max(18, p.age)
      note(s, `You married ${p.firstName}.`)
      return true
    }
    case 'max_closeness': {
      const alive = s.family.filter((r) => r.alive && r.relation !== 'ex')
      if (!alive.length) return false
      for (const r of alive) r.closeness = 100
      note(s, 'Everyone in your life adores you.')
      return true
    }
    case 'set_renown':
      if (c.fame !== undefined) s.renown.fame = clamp(c.fame)
      if (c.image !== undefined) s.renown.image = clamp(c.image)
      if (c.influence !== undefined) s.politics.influence = clamp(c.influence)
      return true
    case 'free_from_prison':
      if (typeof s.flags.prison_until !== 'number') return false
      delete s.flags.prison_until
      note(s, 'You walked out of prison a free person.')
      return true
    case 'clear_record': {
      const keys = ['criminal_record', 'convicted', 'fraud', 'prison_until']
      const had = keys.some((k) => s.flags[k] !== undefined) || s.scheduled.some((x) => CRIME_CONSEQUENCES.includes(x.eventId))
      if (!had) return false
      for (const k of keys) delete s.flags[k]
      s.scheduled = s.scheduled.filter((x) => !CRIME_CONSEQUENCES.includes(x.eventId))
      note(s, 'Your criminal record was wiped clean.')
      return true
    }
    case 'biz_cash': {
      const b = s.businesses.find((x) => x.id === c.businessId)
      if (!b || !c.amount) return false
      contribute(b, c.amount)
      note(s, `Put ${fmtMoney(c.amount)} of free money into ${b.name}.`)
      return true
    }
    case 'biz_reputation': {
      const b = s.businesses.find((x) => x.id === c.businessId)
      if (!b) return false
      b.reputation = clamp(c.value)
      return true
    }
    case 'biz_own_all': {
      const b = s.businesses.find((x) => x.id === c.businessId)
      // A listed company has public shareholders, so it stays as it is.
      if (!b || b.listing || b.ownership >= 1) return false
      b.ownership = 1
      // Firm partners stay on to serve clients, but as salaried partners with no stake.
      b.shareholders = b.shareholders.filter((h) => h.kind === 'firm_partner').map((h) => ({ ...h, share: 0, invested: 0, salaried: true }))
      b.board = undefined
      b.ceo = true
      note(s, `You now own all of ${b.name}.`)
      return true
    }
    case 'biz_performance': {
      const b = s.businesses.find((x) => x.id === c.businessId)
      if (!b) return false
      const o = (b.ops ??= newOps(b, new Rng(s.rngState)))
      const lvl = FORCED_LEVELS.find((l) => l.value === c.level)
      if (!lvl) return false
      if (lvl.value) o.forced = lvl.value
      else delete o.forced
      note(s, lvl.value ? `${b.name} will be ${lvl.label.toLowerCase()} every year until you change it.` : `${b.name} is back to normal performance.`)
      return true
    }
    case 'biz_set': {
      const b = s.businesses.find((x) => x.id === c.businessId)
      if (!b) return false
      const o = (b.ops ??= newOps(b, new Rng(s.rngState)))
      if (c.satisfaction !== undefined) o.satisfaction = clamp(c.satisfaction)
      if (c.morale !== undefined) o.morale = clamp(c.morale)
      if (c.revenue !== undefined && c.revenue > 0) {
        const ratio = b.lastYear.revenue > 0 ? c.revenue / b.lastYear.revenue : c.revenue / Math.max(1, b.locations * 100_000)
        b.scale = Math.max(0.1, b.scale * ratio)
        b.lastYear = { revenue: c.revenue, costs: Math.round(b.lastYear.costs * ratio), profit: Math.round(c.revenue - b.lastYear.costs * ratio) }
        b.value = valuation(b)
        note(s, `${b.name}'s revenue was set to ${fmtMoney(c.revenue)} a year.`)
      }
      if (c.share !== undefined && o.rivals.length) {
        const want = Math.max(0.01, Math.min(0.99, c.share))
        const mine = marketShare(b, o)
        // Shrink or grow the rivals until your slice is what you asked for.
        const factor = ((1 - want) / want) * (mine / Math.max(0.001, 1 - mine))
        for (const r of o.rivals) r.size = Math.max(0.05, r.size * factor * factor)
        o.share = marketShare(b, o)
      }
      return true
    }
    case 'biz_exec': {
      const b = s.businesses.find((x) => x.id === c.businessId)
      const e = b?.execs[c.role]
      if (!b || !e) return false
      if (c.skill !== undefined) e.skill = clamp(c.skill)
      if (c.trait) e.trait = c.trait
      return true
    }
    case 'biz_star_execs': {
      const b = s.businesses.find((x) => x.id === c.businessId)
      if (!b) return false
      const rng = new Rng(s.rngState)
      for (const role of Object.keys(EXEC_ROLES) as ExecRole[]) {
        // Your own CEO seat stays yours.
        if (role === 'ceo' && b.ceo) continue
        b.execs[role] = { name: b.execs[role]?.name ?? execName(rng), skill: 98, salary: execSalary(b, 98), trait: 'loyal', since: s.character.age - 1 }
      }
      note(s, `Every executive seat at ${b.name} now has a star.`)
      return true
    }
    case 'biz_board_lock': {
      const b = s.businesses.find((x) => x.id === c.businessId)
      if (!b) return false
      const o = (b.ops ??= newOps(b, new Rng(s.rngState)))
      o.boardLocked = c.on
      if (c.on && b.board) b.board.confidence = Math.max(b.board.confidence, 80)
      return true
    }
    case 'revive':
      if (!s.dead) return false
      s.dead = false
      s.character.alive = true
      s.causeOfDeath = undefined
      s.estate = undefined
      s.stats.health = Math.max(s.stats.health, 60)
      note(s, 'You came back to life.')
      return true
    case 'force_event':
      return false
  }
}

/** Yearly sandbox effects during Age Up, after the year's money is counted. */
export function sandboxYear(s: GameState) {
  const sb = s.sandbox
  if (!sb) return
  if (sb.yearlyCash > 0) {
    s.money += sb.yearlyCash
    s.lastYear.income += sb.yearlyCash
    addLog(s, `[Sandbox] Your yearly allowance of ${fmtMoney(sb.yearlyCash)} arrived.`, 'good')
  }
}

/** Puts locked stats back at the end of an Age Up or a choice. */
export function holdStats(s: GameState) {
  const locked = s.sandbox?.lockedStats
  if (locked) s.stats = { ...(locked as Stats) }
}

/** A forced market move for this Age Up, used once and then cleared. */
export function takeForcedMove(s: GameState, kind: 'stockMove' | 'housingMove'): number | null {
  const sb = s.sandbox
  const v = sb?.[kind] ?? null
  if (sb) sb[kind] = null
  return v
}

/**
 * Random for rolls the player wants to win. With "always succeed" on, the first yes/no roll
 * (getting hired, accepted, promoted, a date...) comes out yes; everything after it is normal luck.
 */
export class LuckyRng extends Rng {
  private used = false
  chance(p: number): boolean {
    if (this.used || p <= 0) return super.chance(p)
    this.used = true
    this.next()
    return true
  }
}

/** The economy phase the sandbox ordered for this Age Up, used once. */
export function takeForcedPhase(s: GameState): import('./economy').EconPhase | null {
  const v = s.sandbox?.econMove ?? null
  if (s.sandbox) s.sandbox.econMove = null
  return v
}

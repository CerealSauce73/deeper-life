import { auditCatch } from './audit'
import { controls } from './perks'
import type { Rng } from './rng'
import type { Business, GameState, Outcome } from './types'
import { legalShield } from './team'
import { addLog, clamp, fmtMoney } from './util'

// ---------- Prison ----------

export const inPrison = (s: GameState) => typeof s.flags.prison_until === 'number' && s.character.age < s.flags.prison_until

const INTERIM_CEOS = ['Grant Whitfield', 'Priya Castillo', 'Morgan Tanaka', 'Victor Adeyemi', 'Dana Lindqvist']

/** Sends the player to prison: the job goes, and an interim CEO takes over every company you run. */
export function imprison(s: GameState, rng: Rng, sentence: number, crime: string) {
  // A top lawyer knocks a year off.
  const years = Math.max(1, sentence - (legalShield(s).jail < 0.5 ? 1 : 0))
  s.flags.prison_until = s.character.age + years
  s.flags.convicted = crime
  s.flags.criminal_record = true
  s.job = null
  s.stats.happiness = clamp(s.stats.happiness - 25)
  for (const b of s.businesses) {
    if (!b.ceo) continue
    b.ceo = false
    b.ownerPay = 0
    b.execs.ceo = { name: rng.pick(INTERIM_CEOS), skill: rng.int(45, 75), salary: Math.round(Math.max(150_000, b.lastYear.revenue * 0.01) / 1000) * 1000 }
  }
  addLog(s, `You were sentenced to ${years} year${years > 1 ? 's' : ''} in prison for ${crime}.`, 'bad')
  if (s.boardSeats.length) {
    addLog(s, 'Every board you sat on asked you to resign.', 'bad')
    s.boardSeats = []
  }
}

/** Called each Age Up while locked up. */
export function prisonTick(s: GameState) {
  if (!inPrison(s) && typeof s.flags.prison_until === 'number') {
    addLog(s, 'You were released from prison.', 'good')
    delete s.flags.prison_until
    return
  }
  if (inPrison(s)) {
    addLog(s, `You spent another year in prison. ${Number(s.flags.prison_until) - s.character.age} to go.`, 'bad')
    s.stats.happiness = clamp(s.stats.happiness - 6)
    s.stats.health = clamp(s.stats.health - 3)
  }
}

// ---------- Fraud ----------

export const COOKING_LEVELS = [
  { value: 0, label: 'Honest books' },
  { value: 0.1, label: 'Pad revenue 10%' },
  { value: 0.25, label: 'Pad revenue 25%' },
  { value: 0.5, label: 'Invent half the revenue' },
]

/** Quietly moves company cash into your pocket and hides it as consulting fees. */
export function skim(s: GameState, id: string): Outcome | null {
  const b = s.businesses.find((x) => x.id === id)
  if (!b || inPrison(s)) return null
  const amount = Math.round(Math.max(0, b.cash) * 0.1)
  if (amount < 5_000) return null
  return {
    text: `You moved ${fmtMoney(amount)} out of ${b.name} through a "consulting" company you secretly own.`,
    tone: 'neutral',
    money: amount,
    apply: (st) => {
      const x = st.businesses.find((y) => y.id === id)!
      x.cash -= amount
      x.skimmed += amount
      x.period.skimmed += amount
    },
  }
}

/** Admits the fake numbers before someone else finds them. Painful, but nobody goes to prison. */
export function comeClean(s: GameState, id: string): Outcome | null {
  const b = s.businesses.find((x) => x.id === id)
  if (!b || (b.fakeProfit <= 0 && b.skimmed <= 0)) return null
  const repay = b.skimmed
  return {
    text: `You told the board and the auditors everything about ${b.name}'s books.${repay ? ` You paid back the ${fmtMoney(repay)} you took.` : ''} The company restated its results.`,
    tone: 'bad',
    money: -repay,
    stats: { happiness: -10 },
    apply: (st) => {
      const x = st.businesses.find((y) => y.id === id)!
      x.cash += repay
      x.paidIn += repay
      x.period.contributions += repay
      x.skimmed = 0
      x.fakeProfit = 0
      x.cooking = 0
      x.reputation = clamp(x.reputation - 15)
      if (x.board) x.board.confidence = clamp(x.board.confidence - 25)
      if (x.listing) x.listing.price = Math.round(x.listing.price * 0.7 * 100) / 100
      st.flags.investor_rep = clamp((typeof st.flags.investor_rep === 'number' ? st.flags.investor_rep : 50) - 15)
    },
  }
}

const outsiders = (b: Business) => b.shareholders.length > 0 || !!b.listing

/** Yearly odds that auditors, regulators or a co-owner find what you've hidden. */
export function fraudOdds(s: GameState, b: Business): { books: number; skim: number } {
  // Your own accountants cover for you, unless an outside firm audits the books.
  const outsideAudit = !!b.audit && b.audit.kind !== 'own'
  const ownAccountants = controls(s, 'accounting_firm', b.id) && !outsideAudit ? 0.04 : 0
  const scale = b.value > 0 ? b.fakeProfit / b.value : 1
  const books = b.fakeProfit > 0 ? Math.max(0.02, 0.03 + b.cooking * 0.3 + auditCatch(b) + (b.board ? 0.03 : 0) + Math.min(0.2, scale * 0.4) - ownAccountants) : 0
  const skim = b.skimmed > 0 ? Math.max(0.02, 0.04 + (outsiders(b) ? 0.08 : 0) + Math.min(0.25, (b.skimmed / Math.max(1, b.value)) * 0.8) - ownAccountants) : 0
  return { books, skim }
}

/** Runs once a year per business, after the books close. */
export function fraudTick(s: GameState, b: Business, rng: Rng) {
  const odds = fraudOdds(s, b)
  if (odds.books && rng.chance(odds.books)) exposeBooks(s, b, rng)
  else if (odds.skim && rng.chance(odds.skim)) exposeSkim(s, b, rng)
}

/** The fake profits come out. Share price collapses, investors sue, regulators may prosecute. */
export function exposeBooks(s: GameState, b: Business, rng: Rng) {
  const fake = b.fakeProfit
  const fine = Math.round(fake * (b.listing ? 0.6 : 0.3) * legalShield(s).fines)
  addLog(s, `Auditors found that ${b.name} had been faking its numbers. ${fmtMoney(fake)} of reported profit never existed.`, 'bad')
  b.fakeProfit = 0
  b.cooking = 0
  b.reputation = clamp(b.reputation - 30)
  if (b.listing) b.listing.price = Math.round(b.listing.price * rng.float(0.25, 0.45) * 100) / 100
  if (b.board) b.board.confidence = 5
  s.money -= fine
  addLog(s, `${b.listing ? 'The SEC' : 'Your investors'} took ${fmtMoney(fine)} from you in fines and settlements.`, 'bad')
  s.flags.investor_rep = clamp((typeof s.flags.investor_rep === 'number' ? s.flags.investor_rep : 50) - 40)
  s.flags.fraud = true
  s.stats.happiness = clamp(s.stats.happiness - 20)
  if (b.ceo && (b.ownership < 0.5 || b.listing)) {
    b.ceo = false
    b.ownerPay = 0
    b.execs.ceo = { name: rng.pick(INTERIM_CEOS), skill: rng.int(55, 80), salary: Math.round(Math.max(200_000, b.lastYear.revenue * 0.01) / 1000) * 1000 }
    addLog(s, `The board fired you as CEO of ${b.name}.`, 'bad')
  }
  const jail = fake >= 1_000_000 && (b.listing || b.shareholders.length > 0)
  if (jail && rng.chance((b.listing ? 0.6 : 0.35) * legalShield(s).jail)) imprison(s, rng, Math.min(8, 2 + Math.floor(fake / 5_000_000)), 'securities fraud')
}

/** The missing money is traced back to you. */
export function exposeSkim(s: GameState, b: Business, rng: Rng) {
  const taken = b.skimmed
  const repay = Math.round(taken * (1 + (outsiders(b) ? 0.5 : 0.4) * legalShield(s).fines))
  b.skimmed = 0
  b.cash += taken
  s.money -= repay
  s.stats.happiness = clamp(s.stats.happiness - 15)
  s.flags.fraud = true
  if (!outsiders(b)) {
    // Your own company: it's the tax collector who cares.
    addLog(s, `The IRS traced ${fmtMoney(taken)} of hidden income from ${b.name}. You paid ${fmtMoney(repay)} in back taxes and penalties.`, 'bad')
    if (taken >= 500_000 && rng.chance(0.25 * legalShield(s).jail)) imprison(s, rng, 2, 'tax evasion')
    return
  }
  addLog(s, `Your co-owners discovered you'd taken ${fmtMoney(taken)} from ${b.name}. You had to pay back ${fmtMoney(repay)}.`, 'bad')
  for (const h of b.shareholders) {
    const partner = s.family.find((r) => r.id === h.personId)
    if (partner) partner.closeness = clamp(partner.closeness - 60)
  }
  s.flags.investor_rep = clamp((typeof s.flags.investor_rep === 'number' ? s.flags.investor_rep : 50) - 30)
  if (b.board) b.board.confidence = clamp(b.board.confidence - 40)
  if (taken >= 250_000 && rng.chance(0.4 * legalShield(s).jail)) imprison(s, rng, Math.min(6, 1 + Math.floor(taken / 1_000_000)), 'embezzlement')
}

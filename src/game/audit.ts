import { bookJob, inHouse } from './perks'
import type { Business, GameState, Outcome } from './types'
import { fmtMoney } from './util'

// Audits. A public company must have its books audited every year by an independent accounting
// firm. Big Four firms cost the most, catch the most and the market trusts them; a smaller firm is
// cheaper but can't handle a giant and leaves more room for trouble. Your own accounting firm can
// audit your private companies, but not a public company you control: it wouldn't be independent.

export type AuditorKind = 'big4' | 'national' | 'regional' | 'own'

export interface AuditorDef {
  label: string
  firms: string[]
  /** Fee against the Big Four's. */
  fee: number
  /** Extra odds a year that cooked books get caught. */
  catches: number
  /** What the market pays for the company's shares, against a Big Four audit. */
  trust: number
  /** Largest company it can take on, by revenue. */
  maxRevenue: number
}

export const AUDITORS: Record<AuditorKind, AuditorDef> = {
  big4: { label: 'Big Four', firms: ['Deloitte', 'PwC', 'EY', 'KPMG'], fee: 1, catches: 0.12, trust: 1, maxRevenue: Infinity },
  national: { label: 'National firm', firms: ['Grant Thornton', 'BDO', 'RSM'], fee: 0.65, catches: 0.07, trust: 0.97, maxRevenue: 20e9 },
  regional: { label: 'Regional firm', firms: ['a regional CPA firm'], fee: 0.4, catches: 0.03, trust: 0.92, maxRevenue: 2e9 },
  own: { label: 'Your accounting firm', firms: [], fee: 0.8, catches: 0.06, trust: 1, maxRevenue: Infinity },
}

/** What a Big Four audit costs a company this size: about $400k for a small one, a few hundredths of a percent of sales for a giant. */
export const baseFee = (b: Business) => Math.round(Math.min(60e6, Math.max(400_000, 300_000 + Math.sqrt(Math.max(0, b.lastYear.revenue)) * 120)) / 10_000) * 10_000

export const auditFee = (b: Business, kind: AuditorKind) => Math.round((baseFee(b) * AUDITORS[kind].fee) / 10_000) * 10_000

/** Your accounting firm that could audit this company, if any. */
export const ownAuditor = (s: GameState, b: Business) => (b.type === 'accounting_firm' ? undefined : inHouse(s, 'accounting_firm', b.id))

export function auditorProblem(s: GameState, b: Business, kind: AuditorKind): string | null {
  const d = AUDITORS[kind]
  if (b.lastYear.revenue > d.maxRevenue) return `Too big for a ${d.label.toLowerCase()} (up to ${fmtMoney(d.maxRevenue)} in sales)`
  if (kind === 'own') {
    const firm = ownAuditor(s, b)
    if (!firm) return 'You need to control an accounting firm'
    if (b.listing) return `${firm.name} can't audit a public company you control: auditors must be independent`
  }
  return null
}

/** The auditor's name for display. */
export function auditorName(s: GameState, b: Business): string | null {
  const a = b.audit
  if (!a) return null
  return a.kind === 'own' ? (ownAuditor(s, b)?.name ?? 'your accounting firm') : a.firm
}

/** Odds a year that a cooked set of books gets caught, from the auditor. */
export const auditCatch = (b: Business) => (b.audit ? AUDITORS[b.audit.kind].catches : 0)
/** The market's discount for a weaker auditor. */
export const auditTrust = (b: Business) => (b.listing && b.audit ? AUDITORS[b.audit.kind].trust : 1)

/** Public companies get a Big Four firm, or a national one if a boutique bank took them public. */
export function assignAuditor(b: Business, kind: AuditorKind = 'big4') {
  const d = AUDITORS[kind]
  b.audit = { kind, firm: d.firms[(b.name.length + b.founded) % Math.max(1, d.firms.length)] ?? d.label }
}

/** Yearly: the audit fee for this year. Public companies must have an auditor. Your own firm books its fee as revenue. */
export function auditYear(s: GameState, b: Business): number {
  if (b.listing && (!b.audit || auditorProblem(s, b, b.audit.kind))) {
    const had = b.audit
    assignAuditor(b, b.lastYear.revenue > AUDITORS.national.maxRevenue || had?.kind === 'own' || !had ? 'big4' : had.kind === 'regional' ? 'national' : 'big4')
  }
  if (!b.audit) return 0
  const fee = auditFee(b, b.audit.kind)
  if (b.audit.kind === 'own') bookJob(s, 'accounting_firm', fee, `Audit of ${b.name}`, 1, b.id)
  return fee
}

export function setAuditor(s: GameState, id: string, kind: AuditorKind | null): Outcome | null {
  const b = s.businesses.find((x) => x.id === id)
  if (!b || !b.ceo) return null
  if (kind === null) {
    if (b.listing || !b.audit) return null
    return { text: `${b.name} stopped paying for an audit. Private companies don't have to.`, tone: 'neutral', apply: (g) => void delete g.businesses.find((x) => x.id === id)!.audit }
  }
  if (auditorProblem(s, b, kind)) return null
  const name = kind === 'own' ? ownAuditor(s, b)!.name : null
  return {
    text: `${b.name} hired ${name ?? `a ${AUDITORS[kind].label.toLowerCase()}`} as its auditor for about ${fmtMoney(auditFee(b, kind))} a year.`,
    tone: 'neutral',
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === id)!
      assignAuditor(x, kind)
      if (name) x.audit!.firm = name
    },
  }
}

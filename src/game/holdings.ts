import { casinosOf } from './casino'
import { corpAllowed, ownValue, sportsOf } from './sports'
import { estatesOf } from './estates'
import { buyBackCost, contributeShares, issueFor } from './holdco'
import { golfValue } from './golf'
import { distValue } from './distilleries'
import { vineValue } from './vineyards'
import { inLlc } from './llc'
import { equity, myShare, propertyLoans, rentalMetrics } from './realestate'
import type { Rng } from './rng'
import type { GameState, Outcome, Property } from './types'
import { addLog, fmtMoney } from './util'

// Holding companies: you form a parent company, then move each property's (or course's) LLC under it.
// The parent shows on the Businesses page with combined books. Real estate can add its own
// property management company, which runs your buildings at cost and takes outside clients for fees.

export type HoldKind = 'golf' | 'realty' | 'wine' | 'spirits' | 'casino' | 'sports'

export interface Holding {
  name: string
  formed: number
  /** Real estate only: your own property management company. */
  mgmt?: Management
  /** Listed on the stock market: everything under it is a subsidiary of a public company. */
  listing?: import('./holdco').HoldListing
}

export interface Management {
  formed: number
  /** Outside buildings it manages for other owners. */
  clients: number
  last?: { fees: number; saved: number; overhead: number; profit: number }
}

export type Holdings = Partial<Record<HoldKind, Holding>>

export const HOLD_NAMES: Record<HoldKind, string> = {
  golf: 'golf company',
  realty: 'real estate company',
  wine: 'wine company',
  spirits: 'spirits company',
  casino: 'casino company',
  sports: 'sports group',
}
/** Lawyers draft the operating agreement and file the parent company. */
export const FORM_COST = 30_000
/** Filing to move one LLC under the parent. */
export const MOVE_COST = 2_500
export const MGMT_SETUP = 400_000
export const MGMT_OVERHEAD = 350_000
/** Your own manager runs your buildings at cost: it saves most of what an outside manager takes. */
export const MGMT_SAVES = 0.6
/** What an outside owner pays you a year for each building you manage, on average. */
export const CLIENT_FEE = 85_000

export const holdingOf = (s: GameState, kind: HoldKind) => s.holdings?.[kind]
export const defaultName = (s: GameState, kind: HoldKind) =>
  `${s.character.lastName} ${kind === 'golf' ? 'Golf Group' : kind === 'wine' ? 'Wine Estates' : kind === 'spirits' ? 'Spirits Co.' : kind === 'casino' ? 'Resorts' : kind === 'sports' ? 'Sports Group' : 'Properties'}`

/** What can go under each parent. */
export const heldProperties = (s: GameState) => s.properties.filter((p) => p.llc?.held)
export const looseProperties = (s: GameState) => s.properties.filter((p) => inLlc(p) && !p.llc!.held && !p.sky?.stage?.match(/approval|denied/))
export const heldCourses = (s: GameState) => estatesOf(s).golf.filter((c) => c.held)
export const looseCourses = (s: GameState) => estatesOf(s).golf.filter((c) => !c.held)

export function formProblem(s: GameState, kind: HoldKind, name: string): string | null {
  if (s.character.age < 18) return 'You need to be 18'
  if (holdingOf(s, kind)) return 'Already formed'
  if (!name.trim() || name.trim().length > 60) return 'Give it a name'
  if (s.money < FORM_COST) return `Needs ${fmtMoney(FORM_COST)}`
  return null
}

export function formHolding(s: GameState, kind: HoldKind, name: string): Outcome | null {
  if (formProblem(s, kind, name)) return null
  const n = name.trim()
  return {
    text: `Your lawyers formed ${n} for ${fmtMoney(FORM_COST)}. Now move your ${kind === 'golf' ? 'courses’' : kind === 'wine' ? 'vineyards’' : kind === 'spirits' ? 'distilleries’' : kind === 'sports' ? 'teams’' : 'properties’'} LLCs under it.`,
    tone: 'good',
    money: -FORM_COST,
    apply: (g) => void ((g.holdings ??= {})[kind] = { name: n, formed: g.character.age }),
  }
}

export function renameHolding(s: GameState, kind: HoldKind, name: string): Outcome | null {
  const h = holdingOf(s, kind)
  const n = name.trim()
  if (!h || !n || n === h.name || n.length > 60) return null
  return {
    text: `${h.name} is now ${n}.`,
    tone: 'neutral',
    apply: (g) => void (g.holdings![kind]!.name = n),
  }
}

/** Everything that can go under a parent: its id, LLC name and whether it's under it already. */
export interface Unit {
  id: string
  llc: string
  held: boolean
}

export function unitsOf(s: GameState, kind: HoldKind): Unit[] {
  if (kind === 'golf') return estatesOf(s).golf.map((c) => ({ id: c.id, llc: c.llc ?? c.name, held: !!c.held }))
  if (kind === 'wine') return (s.wine?.vineyards ?? []).map((v) => ({ id: v.id, llc: v.llc, held: !!v.held }))
  if (kind === 'spirits') return (s.spirits?.distilleries ?? []).map((d) => ({ id: d.id, llc: d.llc, held: !!d.held }))
  if (kind === 'casino') return casinosOf(s).owned.map((c) => ({ id: c.id, llc: `${c.name} LLC`, held: !!c.held }))
  // The NFL bars corporate owners; the NBA, MLB, NHL and soccer leagues allow them (Fenway Sports Group, MSG Sports, Rogers).
  if (kind === 'sports') return sportsOf(s).teams.filter(corpAllowed).map((t) => ({ id: t.id, llc: t.name, held: !!t.held }))
  return [...heldProperties(s), ...looseProperties(s)].map((p) => ({ id: p.id, llc: p.llc!.name, held: !!p.llc!.held }))
}

function setHeld(g: GameState, kind: HoldKind, ids: string[], held: true | undefined) {
  if (kind === 'golf') for (const c of g.estates?.golf ?? []) if (ids.includes(c.id)) c.held = held
  if (kind === 'wine') for (const v of g.wine?.vineyards ?? []) if (ids.includes(v.id)) v.held = held
  if (kind === 'spirits') for (const d of g.spirits?.distilleries ?? []) if (ids.includes(d.id)) d.held = held
  if (kind === 'realty') for (const p of g.properties) if (ids.includes(p.id) && p.llc) p.llc.held = held
  if (kind === 'casino') for (const c of g.casinos?.owned ?? []) if (ids.includes(c.id)) c.held = held
  if (kind === 'sports') for (const t of g.sports?.teams ?? []) if (ids.includes(t.id)) t.held = held
}

/** Moves one LLC (or every one not moved yet, with no id) under the parent. */
export function moveUnder(s: GameState, kind: HoldKind, id?: string): Outcome | null {
  const h = holdingOf(s, kind)
  if (!h) return null
  const loose = unitsOf(s, kind).filter((u) => !u.held && (!id || u.id === id))
  if (!loose.length) return null
  const cost = MOVE_COST * loose.length
  if (s.money < cost) return null
  const pick = loose.map((u) => u.id)
  // A public parent pays for what you put in with new shares at today's price.
  const worth = h.listing ? pick.reduce((sum, id) => sum + looseValue(s, kind, id), 0) : 0
  const deal = h.listing && worth ? contributeShares(s, kind, worth) : null
  return {
    text: `${heldNames(loose.map((u) => u.llc))} ${pick.length === 1 ? 'is' : 'are'} now ${!h.listing ? 'owned by' : pick.length === 1 ? 'a subsidiary of' : 'subsidiaries of'} ${h.name}. Filing cost ${fmtMoney(cost)}.${deal ? ` The company paid you ${deal.shares.toLocaleString('en-US')} new ${h.listing!.ticker} shares for ${fmtMoney(worth)} of assets; you now own ${Math.round(deal.ownershipAfter * 100)}%.` : ''}`,
    tone: 'good',
    money: -cost,
    apply: (g) => {
      setHeld(g, kind, pick, true)
      if (deal) issueFor(g, kind, worth)
    },
  }
}

/** What an LLC not yet under the parent is worth (real estate: your equity in it). */
function looseValue(s: GameState, kind: HoldKind, id: string): number {
  if (kind === 'golf') return golfValue(estatesOf(s).golf.find((c) => c.id === id)!)
  if (kind === 'wine') return vineValue(s, s.wine!.vineyards.find((v) => v.id === id)!)
  if (kind === 'spirits') return distValue(s, s.spirits!.distilleries.find((d) => d.id === id)!)
  if (kind === 'casino') return casinosOf(s).owned.find((c) => c.id === id)?.value ?? 0
  if (kind === 'sports') {
    const t = sportsOf(s).teams.find((x) => x.id === id)
    return t ? ownValue(t) : 0
  }
  const p = s.properties.find((x) => x.id === id)
  return p ? Math.max(0, equity(s, p)) : 0
}

const heldNames = (n: string[]) => (n.length <= 2 ? n.join(' and ') : `${n.length} LLCs`)

/** Takes one LLC back out, owned by you directly again. */
export function moveOut(s: GameState, kind: HoldKind, id: string): Outcome | null {
  const h = holdingOf(s, kind)
  if (!h || !unitsOf(s, kind).some((u) => u.id === id && u.held)) return null
  // Out of a public company: you buy the outside shareholders' part at fair value.
  const pay = h.listing ? buyBackCost(s, kind, id) : 0
  if (pay > s.money) return null
  return {
    text: h.listing
      ? `${h.name}'s independent directors signed off on selling it back to you at fair value. You paid the outside shareholders' part, ${fmtMoney(pay)}, and own the LLC directly again.`
      : `You took it out of ${h.name}. You own the LLC directly again.`,
    tone: 'neutral',
    money: -pay,
    apply: (g) => {
      setHeld(g, kind, [id], undefined)
      const l = g.holdings?.[kind]?.listing
      if (l) delete l.units[id]
    },
  }
}

// ---------- Property management ----------

export function mgmtProblem(s: GameState): string | null {
  const h = holdingOf(s, 'realty')
  if (!h) return 'Form your real estate company first'
  if (h.mgmt) return 'Already running'
  if (heldProperties(s).filter((p) => p.use === 'rental').length < 2) return 'Move at least 2 rentals under the company first'
  if (s.money < MGMT_SETUP) return `Needs ${fmtMoney(MGMT_SETUP)}`
  return null
}

export function startManagement(s: GameState): Outcome | null {
  if (mgmtProblem(s)) return null
  const h = holdingOf(s, 'realty')!
  return {
    text: `${h.name} started its own property management company for ${fmtMoney(MGMT_SETUP)}. It runs your buildings at cost instead of paying an outside manager, and it can take on other owners' buildings for a fee.`,
    tone: 'good',
    money: -MGMT_SETUP,
    apply: (g) => void (g.holdings!.realty!.mgmt = { formed: g.character.age, clients: 0 }),
  }
}

export function closeManagement(s: GameState): Outcome | null {
  const h = holdingOf(s, 'realty')
  if (!h?.mgmt) return null
  return {
    text: `${h.name} shut down its management company. Outside managers run your buildings again${h.mgmt.clients ? `, and ${h.mgmt.clients} client buildings went elsewhere` : ''}.`,
    tone: 'neutral',
    apply: (g) => void (g.holdings!.realty!.mgmt = undefined),
  }
}

/** Your buildings that your own manager runs, so the outside manager's cut is mostly saved. */
export const selfManaged = (s: GameState, p: Property) => !!s.holdings?.realty?.mgmt && !!p.llc?.held && p.use === 'rental'

/** What the outside manager would have taken this year on a building. */
const managerFee = (p: Property) => rentalMetrics(p).manager * myShare(p)

/** Yearly: the management company's fees and savings. Savings already show up as lower operating costs in the rental books. */
export function holdingsTick(s: GameState, rng: Rng): { income: number; expenses: number } {
  const m = s.holdings?.realty?.mgmt
  if (!m) return { income: 0, expenses: 0 }
  const own = heldProperties(s).filter((p) => p.use === 'rental')
  const units = own.reduce((sum, p) => sum + p.units, 0)
  // Outside owners come to a manager with a track record: more buildings of your own, more clients.
  const target = Math.round(Math.min(400, own.length * 1.5 + units / 60))
  const change = m.clients < target ? rng.int(0, Math.max(1, Math.ceil((target - m.clients) / 3))) : -rng.int(0, Math.ceil((m.clients - target) / 2))
  m.clients = Math.max(0, m.clients + change)
  if (change > 0) addLog(s, `${s.holdings!.realty!.name}'s management company signed ${change} new client building${change > 1 ? 's' : ''}.`, 'good')
  const fees = m.clients * CLIENT_FEE
  const overhead = MGMT_OVERHEAD + m.clients * Math.round(CLIENT_FEE * 0.55) + own.length * 15_000
  const saved = Math.round(own.reduce((sum, p) => sum + managerFee(p), 0) * MGMT_SAVES)
  m.last = { fees, saved, overhead, profit: fees + saved - overhead }
  return { income: fees, expenses: overhead }
}

/** What the management arm would sell for: a multiple of its client fees. */
export const mgmtValue = (s: GameState) => {
  const m = s.holdings?.realty?.mgmt
  return m?.last ? Math.max(0, Math.round((m.last.fees - (m.last.overhead - MGMT_OVERHEAD)) * 4)) : 0
}

/** The real estate company's books for this year, from each property's expected numbers. */
export function realtyBooks(s: GameState) {
  const rows = heldProperties(s).map((p) => {
    const share = myShare(p)
    const debt = propertyLoans(s, p.id).reduce((sum, l) => sum + l.balance, 0)
    const payments = propertyLoans(s, p.id).reduce((sum, l) => sum + l.payment, 0)
    const sky = p.sky?.stage === 'open' && p.sky.last
    const r = p.use === 'rental' && !p.sky ? rentalMetrics(p) : undefined
    const rent = sky ? p.sky!.last!.gross * share : r ? r.expected * share : 0
    const savings = r && selfManaged(s, p) ? r.manager * share * MGMT_SAVES : 0
    const noi = sky ? p.sky!.last!.noi * share : r ? r.noi * share + savings : 0
    return {
      p,
      rent,
      noi,
      debt,
      payments,
      value: p.value * share,
      equity: equity(s, p),
      cashFlow: noi - payments,
    }
  })
  const sum = (k: 'rent' | 'noi' | 'debt' | 'payments' | 'value' | 'equity' | 'cashFlow') => rows.reduce((x, r) => x + r[k], 0)
  return {
    rows,
    rent: sum('rent'),
    noi: sum('noi'),
    debt: sum('debt'),
    payments: sum('payments'),
    value: sum('value'),
    equity: sum('equity'),
    cashFlow: sum('cashFlow'),
    mgmt: s.holdings?.realty?.mgmt?.last,
  }
}

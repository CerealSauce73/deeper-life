import { capitalSpend } from './accounting'
import type { Rng } from './rng'
import type { Business, GameState, Outcome } from './types'
import { backlogOf } from './perks'
import { addLog, clamp, fmtMoney } from './util'
import { cashFor } from './divisions'

// Your own data center instead of renting from a cloud vendor, the way Dropbox left AWS and
// Amazon built AWS in the first place:
// - It costs about two years of your cloud bill up front (a building plus servers) and takes a year
//   to build. After that it runs on power, staff and upkeep, far below cloud prices at scale; a small
//   one barely beats renting.
// - Servers wear out: every five years the hardware is replaced, about half the original cost.
// - Without a backup site, an outage now and then takes you offline. Growth past capacity spills
//   over to a cloud vendor at full price until you expand.
// - Spare capacity can be rented to other companies. Do that well and it can become a cloud
//   division of its own (see divisions.ts).

export type DcSize = 'fit' | 'room' | 'big'

export interface DataCenter {
  /** Yearly computing it can serve, priced at what the same would cost from a cloud vendor. */
  capacity: number
  /** Your age when it comes online. */
  ready: number
  /** When the servers are due to be replaced. */
  refreshAt: number
  /** A second site that takes over in an outage. */
  backup: boolean
  /** Rent spare capacity to other companies. */
  sell: boolean
  /** Book value of the building and servers, for the company's value. */
  book: number
  /** More capacity being added, ready next year. */
  adding?: { capacity: number; ready: number }
  /** Last year's numbers. */
  last?: { demand: number; served: number; overflow: number; running: number; sold: number; saved: number; users?: CloudUse[] }
  /** Years in a row with real outside sales. */
  soldYears?: number
  /** Cloud companies: build a new region on their own when the servers run past 85% full. */
  auto?: boolean
}

export const DC_SIZES: Record<DcSize, { label: string; mult: number; blurb: string }> = {
  fit: { label: 'Just enough', mult: 1, blurb: 'Sized for what you use today. Growth spills over to the cloud.' },
  room: { label: 'Room to grow', mult: 1.6, blurb: 'Space for a few years of growth.' },
  big: { label: 'Build big', mult: 3, blurb: 'Far more than you need. Rent out the rest.' },
}

/** Up-front cost per dollar of yearly capacity: the building and the first servers. */
export const CAPEX = 2
/** Replacing the servers every five years. */
const REFRESH = 1
const BACKUP = 0.3
/** The smallest cloud bill worth building for. */
export const MIN_DEMAND = 250_000

/** Power, staff and upkeep per dollar of capacity: big sites are much cheaper to run. */
export const runRate = (capacity: number) => 0.22 + 0.38 * Math.exp(-capacity / 15_000_000)

/** One line of a cloud's regular capacity last year: a customer group, one of your companies, empty or turned away. */
export interface CloudUse {
  label: string
  kind: 'outside' | 'own' | 'idle' | 'turned_away'
  /** Dollars of the year's capacity it used (what it would sell for at market). */
  amount: number
  revenue: number
  cost: number
}

export const dcOf = (b: Business) => b.dc
export const dcLive = (s: GameState, b: Business) => !!b.dc && b.dc.ready <= s.character.age

export const buildCost = (capacity: number, backup: boolean) => Math.round(capacity * CAPEX * (backup ? 1 + BACKUP : 1))

/** Book value of the company's data center, counted in what it's worth. */
export const dcValue = (b: Business) => Math.round(b.dc?.book ?? 0)

/** Rough yearly saving against renting, for the screen. Negative means renting is cheaper. */
export function dcSaving(capacity: number, demand: number, backup: boolean): number {
  const served = Math.min(capacity, demand)
  const running = capacity * runRate(capacity) * (backup ? 1.15 : 1)
  // Hardware wear and the building, spread over their lives.
  const wear = capacity * (REFRESH / 5 + (CAPEX - REFRESH) / 25) * (backup ? 1 + BACKUP : 1)
  return Math.round(served - running - wear)
}

export function buildProblem(s: GameState, b: Business, demand: number, size: DcSize, backup: boolean): string | null {
  if (b.dc) return 'It already has a data center.'
  if (b.type === 'cloud') return 'A cloud company runs data centers as its business.'
  if (demand < MIN_DEMAND) return `Its cloud bill is too small to be worth it (under ${fmtMoney(MIN_DEMAND)} a year).`
  const cost = buildCost(demand * DC_SIZES[size].mult, backup)
  if (cashFor(s, b) < cost) return `It costs ${fmtMoney(cost)}, and the company has ${fmtMoney(Math.max(0, b.cash))}.`
  return null
}

function build(s: GameState, b: Business, demand: number, size: DcSize, backup: boolean): Outcome | null {
  if (buildProblem(s, b, demand, size, backup)) return null
  const capacity = Math.round(demand * DC_SIZES[size].mult)
  const cost = buildCost(capacity, backup)
  return {
    text: `${b.name} broke ground on its own data center${backup ? ' and a backup site' : ''} for ${fmtMoney(cost)}. It comes online next year.`,
    tone: 'good',
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === b.id)!
      capitalSpend(x, cost)
      x.dc = { capacity, ready: g.character.age + 1, refreshAt: g.character.age + 6, backup, sell: false, book: cost }
    },
  }
}

/** What adding this share of capacity costs: cloud companies build at scale, a bit cheaper per dollar. */
export const expandCost = (b: Business, share = 0.5) => (b.type === 'cloud' ? Math.round(b.dc!.capacity * share * CLOUD_CAPEX) : buildCost(Math.round(b.dc!.capacity * share), b.dc!.backup))

export function expandProblem(s: GameState, b: Business, share = 0.5): string | null {
  const d = b.dc
  if (!d) return 'No data center yet.'
  if (d.adding) return 'An expansion is already being built.'
  const cost = expandCost(b, share)
  if (cashFor(s, b) < cost) return `Adding ${Math.round(share * 100)}% costs ${fmtMoney(cost)}, and the company has ${fmtMoney(Math.max(0, b.cash))}.`
  return null
}

function expand(s: GameState, b: Business, share = 0.5): Outcome | null {
  if (![0.25, 0.5, 1].includes(share) || expandProblem(s, b, share)) return null
  const add = Math.round(b.dc!.capacity * share)
  const cost = expandCost(b, share)
  // A whole new region takes two years; adding halls to existing sites takes one.
  const years = share >= 1 ? 2 : 1
  return {
    text: `${b.name} is adding ${fmtMoney(add)} a year of capacity${b.type === 'cloud' ? (share >= 1 ? ' in a new region' : ' to its regions') : ' to its data center'} for ${fmtMoney(cost)}. Ready in ${years === 1 ? 'a year' : 'two years'}.`,
    tone: 'good',
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === b.id)!
      capitalSpend(x, cost)
      x.dc!.adding = { capacity: add, ready: g.character.age + years }
      x.dc!.book += cost
    },
  }
}

function addBackup(s: GameState, b: Business): Outcome | null {
  const d = b.dc
  if (!d || d.backup) return null
  const cost = Math.round(d.capacity * CAPEX * BACKUP)
  if (cashFor(s, b) < cost) return null
  return {
    text: `${b.name} built a backup site for ${fmtMoney(cost)}. An outage at one site no longer takes it offline.`,
    tone: 'good',
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === b.id)!
      capitalSpend(x, cost)
      x.dc!.backup = true
      x.dc!.book += cost
    },
  }
}

function setSell(_s: GameState, b: Business, on: boolean): Outcome | null {
  if (!b.dc || b.dc.sell === on) return null
  return {
    text: on ? `${b.name} will rent its spare server capacity to other companies.` : `${b.name} stopped renting out spare capacity.`,
    tone: 'neutral',
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === b.id)!
      x.dc!.sell = on
      if (!on) x.dc!.soldYears = 0
    },
  }
}

function close(_s: GameState, b: Business): Outcome | null {
  const d = b.dc
  if (!d || b.type === 'cloud') return null
  const back = Math.round(d.book * 0.45)
  return {
    text: `${b.name} sold its data center to an operator for ${fmtMoney(back)} and moved back to the cloud.`,
    tone: 'neutral',
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === b.id)!
      x.cash += back
      x.equipment = Math.max(0, x.equipment - d.book)
      delete x.dc
    },
  }
}

/**
 * A year of running your own servers, inside the books. `demand` is what the company's cloud use would
 * cost at market; `rate` is what overflow costs from a vendor. Returns what computing really cost and
 * what spare capacity earned.
 */
export function dcYear(s: GameState, b: Business, rng: Rng, demand: number, rate: number, revenue: number): { cost: number; sold: number; lost: number } {
  const d = b.dc!
  const age = s.character.age
  if (d.adding && d.adding.ready <= age) {
    d.capacity += d.adding.capacity
    delete d.adding
  }
  if (age >= d.refreshAt) {
    const cost = Math.round(d.capacity * REFRESH * (d.backup ? 1 + BACKUP : 1))
    capitalSpend(b, cost)
    d.book += cost
    d.refreshAt = age + 5
    addLog(s, `${b.name} replaced the servers in its data center: ${fmtMoney(cost)}.`, 'neutral')
  }
  const served = Math.min(demand, d.capacity)
  const overflow = demand - served
  const running = Math.round(d.capacity * runRate(d.capacity) * (d.backup ? 1.15 : 1))
  // Spare capacity rents at a discount to the big clouds, and only about 70% of it finds buyers.
  const spare = d.capacity - served
  const sold = d.sell ? Math.round(spare * 0.7 * 0.85) : 0
  const sales = Math.round(sold * 0.15)
  let lost = 0
  if (rng.chance(d.backup ? 0.01 : 0.06)) {
    lost = Math.round(revenue * 0.02)
    b.reputation = clamp(b.reputation - 3)
    addLog(s, `${b.name}'s data center went down for a day. With no backup site, customers noticed: about ${fmtMoney(lost)} in lost sales.`, 'bad')
  }
  const cost = Math.round(overflow * rate) + running + sales
  b.period.dcDep = (b.period.dcDep ?? 0) + Math.round(d.book * 0.08)
  d.book = Math.round(d.book * 0.92)
  d.soldYears = sold >= 2_000_000 ? (d.soldYears ?? 0) + 1 : 0
  d.last = { demand, served, overflow, running, sold, saved: demand - cost + sold }
  return { cost, sold, lost }
}

export type DcAction =
  | { type: 'dc_build'; businessId: string; size: DcSize; backup: boolean }
  | { type: 'dc_expand'; businessId: string; share?: number }
  | { type: 'dc_auto'; businessId: string; on: boolean }
  | { type: 'dc_move'; businessId: string; toId: string }
  | { type: 'dc_backup'; businessId: string }
  | { type: 'dc_sell'; businessId: string; on: boolean }
  | { type: 'dc_close'; businessId: string }
export const DC_TYPES = ['dc_build', 'dc_expand', 'dc_backup', 'dc_sell', 'dc_close', 'dc_auto', 'dc_move']

export function dcAction(s: GameState, a: DcAction, demand: (b: Business) => number): Outcome | null {
  const b = s.businesses.find((x) => x.id === a.businessId)
  if (!b) return null
  switch (a.type) {
    case 'dc_build':
      return build(s, b, demand(b), a.size, a.backup)
    case 'dc_expand':
      return expand(s, b, a.share)
    case 'dc_auto':
      if (!b.dc || b.type !== 'cloud' || !!b.dc.auto === a.on) return null
      return {
        text: a.on ? `${b.name} will build new capacity on its own whenever its servers run past 85% full, if it has the cash.` : `${b.name} will only build when you tell it to.`,
        tone: 'neutral',
        apply: (g) => void (g.businesses.find((y) => y.id === b.id)!.dc!.auto = a.on),
      }
    case 'dc_move':
      return moveDc(s, b, a.toId)
    case 'dc_backup':
      return addBackup(s, b)
    case 'dc_sell':
      return setSell(s, b, a.on)
    case 'dc_close':
      return close(s, b)
  }
}

// ---------- Cloud companies ----------
// A cloud company's data centers are the business: what they can serve caps what it can sell. Empty
// servers still burn power and wear out, so margins are thin until the halls fill up, and running out
// of room turns customers away. Capacity is counted like a data center's: a year of computing at
// what customers pay for it.

/** Up-front cost per dollar of yearly capacity for a cloud company: buildings, power and servers. */
export const CLOUD_CAPEX = 1.5
/** Idle servers still cost about this much per dollar of empty capacity. */
const IDLE = 0.12

/** Gives a cloud company its fleet, sized to what it sells (for new companies and old saves). */
export function cloudFleet(s: GameState, b: Business): DataCenter {
  if (b.dc) return b.dc
  const capacity = Math.max(2_500_000, Math.round(Math.max(b.lastYear.revenue, 3_000_000 * b.scale) * 1.2))
  b.dc = { capacity, ready: s.character.age, refreshAt: s.character.age + 5, backup: true, sell: true, book: Math.round(capacity * CLOUD_CAPEX * 0.5), auto: true }
  return b.dc
}

/** Room left for more work from your other companies this year. */
export function cloudRoom(b: Business): number {
  const d = b.dc
  if (!d) return Math.max(2_000_000, b.lastYear.revenue - (b.inHouse?.total ?? 0)) - backlogOf(b)
  const outside = Math.max(0, b.lastYear.revenue - (b.inHouse?.total ?? 0))
  return Math.max(0, Math.round(d.capacity * 0.95) - outside - backlogOf(b))
}

/**
 * A cloud company's year in its data centers, inside the books: caps outside sales at what the servers hold
 * (after work for your own companies), charges for empty halls, replaces servers and builds on its own.
 */
export function cloudYear(s: GameState, b: Business, lines: { revenue: number; cogs: number }) {
  const d = cloudFleet(s, b)
  const age = s.character.age
  if (d.adding && d.adding.ready <= age) {
    d.capacity += d.adding.capacity
    delete d.adding
    addLog(s, `${b.name}'s new capacity came online: it can now serve ${fmtMoney(d.capacity)} a year.`, 'good')
  }
  // Wearing servers out and replacing them is already in its running costs, so no separate refresh bill.
  const own = Math.min(backlogOf(b), d.capacity)
  const room = Math.max(0, d.capacity - own)
  const demand = lines.revenue
  const served = Math.min(demand, room)
  const overflow = demand - served
  if (overflow > 0) {
    // Turning customers away costs some goodwill and the costs that came with that revenue.
    lines.cogs = Math.round(lines.cogs * (served / Math.max(1, demand)))
    lines.revenue = served
    b.reputation = clamp(b.reputation - (overflow / Math.max(1, demand) > 0.1 ? 2 : 1))
    // It can't hire for customers it can't serve: growth stalls at what the servers hold.
    b.scale = Math.max(0.3, b.scale * Math.min(1, ((room * 1.1) / Math.max(1, demand)) ** 0.5))
  }
  const idle = Math.max(0, d.capacity - served - own)
  lines.cogs += Math.round(idle * IDLE)
  b.period.dcDep = (b.period.dcDep ?? 0) + Math.round(d.book * 0.08)
  d.book = Math.round(d.book * 0.92)
  const full = (served + own) / Math.max(1, d.capacity)
  // With campuses, it builds halls on its own land instead (campuses.ts campusAuto).
  if (d.auto && !d.adding && full > 0.85 && !b.campuses?.length) {
    // The biggest step it can afford while keeping a cushion.
    const share = [full >= 1 ? 1 : 0.5, 0.5, 0.25].find((x) => b.cash > d.capacity * x * CLOUD_CAPEX * 1.2) ?? 0
    const cost = Math.round(d.capacity * share * CLOUD_CAPEX)
    if (share) {
      capitalSpend(b, cost)
      d.book += cost
      d.adding = { capacity: Math.round(d.capacity * share), ready: age + (share >= 1 ? 2 : 1) }
      addLog(s, `${b.name}'s servers are ${Math.round(full * 100)}% full, so it started building ${fmtMoney(d.adding.capacity)} more capacity for ${fmtMoney(cost)}.`, 'neutral')
    }
  }
  if (overflow > 0 && !d.adding && !b.campuses?.length) addLog(s, `${b.name}'s servers are full and it turned away ${fmtMoney(overflow)} of business. Build more capacity (put money in if it can't afford it).`, 'bad')
  // Who used the capacity: outside customers, each of your companies, what sat empty and what was turned away.
  const unit = served + own > 0 ? (lines.cogs - Math.round(idle * IDLE)) / Math.max(1, served) : 0
  const jobs = (b.jobs ?? []).filter((j) => j.left > 0)
  const jobTotal = jobs.reduce((a, j) => a + (j.years <= 1 ? j.left : j.left / j.years), 0)
  const users: CloudUse[] = [{ label: 'Outside customers', kind: 'outside', amount: served, revenue: served, cost: Math.round(served * unit) }]
  for (const j of jobs) {
    const amt = Math.round(((j.years <= 1 ? j.left : j.left / j.years) * own) / Math.max(1, jobTotal))
    if (amt > 0) users.push({ label: j.label.replace(/^Hosting for /, ''), kind: 'own', amount: amt, revenue: amt, cost: Math.round(amt * unit) })
  }
  if (idle > 0) users.push({ label: 'Empty: built but not sold', kind: 'idle', amount: idle, revenue: 0, cost: Math.round(idle * IDLE) })
  if (overflow > 0) users.push({ label: 'Turned away: no room', kind: 'turned_away', amount: overflow, revenue: 0, cost: 0 })
  d.last = { demand: demand + own, served: served + own, overflow, running: Math.round(idle * IDLE), sold: served, saved: 0, users }
}

/** Your companies you can move a data center into: cloud companies you control. */
export const cloudTargets = (s: GameState, b: Business) => s.businesses.filter((x) => x.type === 'cloud' && x.id !== b.id && x.ownership > 0.5)

/**
 * Moves a company's data center into one of your cloud companies, which then hosts it as a customer.
 * Inside the same family (a division and its parent) it's a transfer; a separate company pays book value.
 */
function moveDc(s: GameState, b: Business, toId: string): Outcome | null {
  const d = b.dc
  const to = cloudTargets(s, b).find((x) => x.id === toId)
  if (!d || !to || b.type === 'cloud' || d.ready > s.character.age) return null
  const family = to.parentId === b.id || b.parentId === to.id
  const price = family ? 0 : Math.round(d.book)
  if (price && to.cash < price) return null
  return {
    text:
      `${b.name} moved its data center into ${to.name}${price ? `, which paid ${fmtMoney(price)} for it` : ''}. ${to.name} adds ${fmtMoney(d.capacity)} a year of capacity and hosts ${b.name} as a customer from now on` +
      (to.listing || b.listing ? ' at market price.' : ', 8% under market.'),
    tone: 'good',
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === b.id)!
      const y = g.businesses.find((z) => z.id === toId)!
      const fleet = cloudFleet(g, y)
      fleet.capacity += d.capacity
      fleet.book += d.book
      if (d.adding) fleet.adding = { capacity: (fleet.adding?.capacity ?? 0) + d.adding.capacity, ready: Math.max(fleet.adding?.ready ?? 0, d.adding.ready) }
      x.equipment = Math.max(0, x.equipment - d.book)
      y.equipment += d.book
      x.cash += price
      y.cash -= price
      delete x.dc
    },
  }
}

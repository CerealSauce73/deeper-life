import { capitalSpend, openPeriod } from './accounting'
import { AUDITORS, assignAuditor } from './audit'
import { BUSINESSES, SHARE_COUNT, privateValue, tickerFor, valuation } from './business'
import type { Rng } from './rng'
import { delistCompany, listCompany } from './stocks'
import type { Business, BusinessType, GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'

// Divisions: one of your companies opening a business in another industry, the way Amazon built
// AWS or Apple built services. A division is a full company on its own screen with its own execs,
// but it belongs to its parent:
// - The parent pays to start it (or buy its way in), funds its losses and takes its profits.
// - Your stake is your stake in the parent, so the parent's other owners share in it.
// - Its value rolls into the parent's, less a "conglomerate discount" when it's in an unrelated field.
// - A good fit gets a head start from the parent's customers and know-how.
// - Later you can spin it off (its shares go out like the parent's), spin it off and sell part to
//   the public at the same time (a carve-out), or sell it to a buyer.

export const MAX_DIVISIONS = 6
/** Left in a division's account; the rest goes up to the parent each year. */
const RESERVE = 0.1

/** Industries that share customers, skills or supply chains. */
const GROUPS: BusinessType[][] = [
  ['tech_startup', 'cloud', 'game_studio', 'media_company', 'telecom'],
  ['film_studio', 'record_label', 'media_company', 'game_studio'],
  ['retail_store', 'logistics', 'trucking', 'factory', 'car_dealership', 'cloud'],
  ['bank', 'insurance', 'real_estate_firm', 'construction'],
  ['restaurant', 'coffee_shop', 'food_truck', 'bar', 'farm', 'brewery', 'hotel'],
  ['factory', 'construction', 'automaker', 'defense', 'oil_gas', 'logistics', 'trucking', 'airline'],
  ['pharma', 'medical_clinic', 'insurance'],
  ['hotel', 'airline', 'real_estate_firm', 'construction'],
  ['law_firm', 'insurance', 'bank'],
]

/** How well a new line of business fits the company opening it, 0.2-1. */
export function fitOf(parent: Business, type: BusinessType): number {
  if (GROUPS.some((g) => g.includes(parent.type) && g.includes(type))) return 1
  // Running your own servers is the start of a cloud business.
  if (type === 'cloud' && parent.dc) return 1
  return (parent.lastYear?.revenue ?? 0) >= 1e9 ? 0.5 : 0.2
}
export const fitLabel = (f: number) => (f >= 1 ? 'Strong fit' : f >= 0.5 ? 'Some fit' : 'Unrelated')

export const isDivision = (b: Business) => !!b.parentId
export const divisionsOf = (s: GameState, parentId: string) => s.businesses.filter((b) => b.parentId === parentId)
export const parentOf = (s: GameState, b: Business) => (b.parentId ? s.businesses.find((x) => x.id === b.parentId) : undefined)

// Backing: how much of a division's spending (equipment, builds, contract fees, deals) the parent
// pays, as a share of each bill and an optional yearly limit. By default the parent pays it all,
// the way Amazon paid for AWS's data centers. Year-end losses are always covered by the sweep.
export const BACKING_SHARES = [0, 0.25, 0.5, 0.75, 1]
export const BACKING_CAPS = [null, 10e6, 50e6, 100e6, 500e6, 1e9, 5e9, 20e9]
export const backingOf = (b: Business) => b.backing ?? { share: 1, cap: null, used: 0 }

/** What the parent could still put toward a division's bills this year. */
function parentRoom(s: GameState, b: Business): number {
  const p = parentOf(s, b)
  const k = backingOf(b)
  if (!p || k.share <= 0) return 0
  const capLeft = k.cap === null ? Infinity : Math.max(0, k.cap - k.used)
  return Math.max(0, Math.min(capLeft, p.cash))
}

/** The biggest bill a company can pay: its own cash, plus its parent's share for a division. */
export function cashFor(s: GameState, b: Business): number {
  if (!b.parentId) return b.cash
  const k = backingOf(b)
  // While an action runs, the parent's money is already sitting in the division's account.
  const room = k.lent !== undefined ? k.lent : parentRoom(s, b)
  const own = Math.max(0, b.cash - (k.lent ?? 0))
  if (k.share >= 1) return own + room
  return Math.min(own / (1 - k.share), own + room)
}

/** Before a division's action: puts what the parent may pay in its account. Returns a function that settles up after. */
export function lendForAction(s: GameState, id: string | undefined): ((s: GameState) => void) | null {
  const d = id ? s.businesses.find((b) => b.id === id && b.parentId) : undefined
  if (!d) return null
  const room = parentRoom(s, d)
  if (room <= 0) return null
  const own0 = d.cash
  const p = parentOf(s, d)!
  d.backing = { ...backingOf(d), lent: room }
  d.cash += room
  p.cash -= room
  return (after: GameState) => {
    const dd = after.businesses.find((b) => b.id === d.id)
    const pp = after.businesses.find((b) => b.id === p.id)
    if (!dd || !pp) return
    const k = backingOf(dd)
    const spent = own0 + room - dd.cash
    // The parent pays its share of what was spent, and anything the division couldn't.
    const part = Math.round(clamp(Math.max(Math.min(spent * k.share, room), spent - Math.max(0, own0)), 0, room))
    const back = room - part
    dd.cash -= back
    pp.cash += back
    if (part > 0) {
      dd.period.fromParent = (dd.period.fromParent ?? 0) + part
      dd.paidIn += part
      pp.period.toSubs = (pp.period.toSubs ?? 0) + part
    }
    dd.backing = { share: k.share, cap: k.cap, used: k.used + part }
    if (part > 0) addLog(after, `${pp.name} paid ${fmtMoney(part)} of ${dd.name}'s bill.`, 'neutral')
  }
}

/** Types a company can open as a division. Funds, firms run as partnerships and franchises can't be divisions. */
export const divisionTypes = () => (Object.keys(BUSINESSES) as BusinessType[]).filter((t) => !['hedge_fund', 'private_equity', 'franchise', 'accounting_firm'].includes(t) && !BUSINESSES[t].buyOnly)

export type Entry = 'build' | 'buy'
/** Starting from scratch costs what founding costs; buying an existing player costs five times as much for a much bigger start. */
export function entryCost(type: BusinessType, how: Entry) {
  return BUSINESSES[type].startup * (how === 'buy' ? 5 : 1)
}

export function openProblem(s: GameState, parent: Business, type: BusinessType, how: Entry): string | null {
  if (parent.parentId) return 'A division can’t open divisions of its own. Open it from the parent.'
  if (['hedge_fund', 'private_equity'].includes(parent.type)) return 'Funds invest in companies instead of running divisions.'
  if (parent.ownership <= 0.5) return 'You need control of the company (over 50%).'
  if (!divisionTypes().includes(type)) return 'That can’t be run as a division.'
  if (type === parent.type) return 'Same industry: open more locations instead.'
  if (divisionsOf(s, parent.id).length >= MAX_DIVISIONS) return `${MAX_DIVISIONS} divisions is the most one company can run well.`
  if ((parent.lastYear?.revenue ?? 0) < 10e6) return 'The company needs $10M+ in revenue before it branches out.'
  const cost = entryCost(type, how)
  if (parent.cash < cost) return `It costs ${fmtMoney(cost)}, and ${parent.name} has ${fmtMoney(Math.max(0, parent.cash))}.`
  return null
}

function open(s: GameState, parentId: string, type: BusinessType, how: Entry, name: string): Outcome | null {
  const parent = s.businesses.find((b) => b.id === parentId)
  if (!parent || openProblem(s, parent, type, how)) return null
  const def = BUSINESSES[type]
  const cost = entryCost(type, how)
  const fit = fitOf(parent, type)
  const title = name.trim() || `${parent.name} ${def.name}`
  return {
    text:
      how === 'buy'
        ? `${parent.name} bought its way into a new industry for ${fmtMoney(cost)}: ${title}, a ${def.name.toLowerCase()} division. ${fitLabel(fit)} with what it already does.`
        : `${parent.name} launched ${title}, a ${def.name.toLowerCase()} division, with ${fmtMoney(cost)}. ${fitLabel(fit)} with what it already does.`,
    tone: 'good',
    stats: { happiness: 4 },
    apply: (g) => {
      const p = g.businesses.find((b) => b.id === parentId)!
      // Money into a subsidiary: an investment on the parent's books, paid-in capital on the division's.
      p.cash -= cost
      p.period.toSubs = (p.period.toSubs ?? 0) + cost
      const growth = def.kind === 'growth'
      const big = how === 'buy'
      const b: Business = {
        id: newId(g, 'biz'),
        name: title,
        type,
        structure: 'llc',
        founded: g.character.age,
        ownership: p.ownership,
        shareholders: [],
        cash: cost,
        invested: 0,
        locations: big && !growth ? Math.min(def.maxLocations, 4) : 1,
        scale: big && growth ? 4 : 1,
        reputation: clamp((big ? 55 : 40) + fit * 10),
        price: 'standard',
        staffing: 'normal',
        marketing: 'some',
        ownerPay: 0,
        lastYear: { revenue: 0, costs: 0, profit: 0 },
        value: 0,
        ceo: true,
        execs: {},
        history: [],
        equipment: 0,
        paidIn: cost,
        period: { ...openPeriod(0), fromParent: cost },
        books: [],
        cooking: 0,
        fakeProfit: 0,
        skimmed: 0,
        parentId,
        fit,
        heirId: p.heirId,
      }
      capitalSpend(b, Math.round(cost * 0.5))
      b.value = Math.round(cost * 0.6)
      g.businesses.push(b)
    },
  }
}

/** A head start from the parent: shared customers and know-how, strongest in the first years. */
export function divisionLift(s: GameState, b: Business): number {
  if (!b.parentId || !b.fit) return 1
  const years = s.character.age - b.founded
  return 1 + b.fit * 0.1 * Math.max(0, 1 - years / 8)
}

/** Unrelated divisions are worth less inside the parent than they'd be on their own. */
export function conglomerateDiscount(s: GameState, parent: Business): number {
  const unrelated = divisionsOf(s, parent.id).some((d) => (d.fit ?? 0) < 1)
  return unrelated ? 0.12 : 0
}

/** Moves divisions' cash up to their parents, keeps them in step and rolls their value into the parent. Call after the year's trading. */
export function divisionTick(s: GameState) {
  for (const d of s.businesses.filter((b) => b.parentId)) {
    const p = parentOf(s, d)
    if (!p) {
      // The parent was sold or folded: its divisions went with it.
      addLog(s, `${d.name} went with its parent company.`, 'neutral')
      s.businesses = s.businesses.filter((x) => x !== d)
      continue
    }
    d.ownership = p.ownership
    d.heirId = p.heirId
    d.ownerPay = 0
    d.shareholders = []
    if (d.backing) d.backing = { share: d.backing.share, cap: d.backing.cap, used: 0 }
    const keep = Math.round(Math.max(0, d.lastYear.revenue) * RESERVE)
    const move = d.cash - keep
    if (move !== 0) {
      d.cash -= move
      p.cash += move
      if (move > 0) {
        d.period.toParent = (d.period.toParent ?? 0) + move
        p.period.fromSubs = (p.period.fromSubs ?? 0) + move
      } else {
        d.period.fromParent = (d.period.fromParent ?? 0) - move
        d.paidIn -= move
        p.period.toSubs = (p.period.toSubs ?? 0) - move
      }
    }
  }
  for (const p of s.businesses.filter((b) => !b.parentId)) refreshParent(s, p)
}

/** Recomputes what a parent's divisions add to its value, and moves its share price to match. */
export function refreshParent(s: GameState, p: Business) {
  const divs = divisionsOf(s, p.id)
  const before = p.divValue ?? 0
  const now = divs.length ? Math.round(divs.reduce((sum, d) => sum + d.value, 0) * (1 - conglomerateDiscount(s, p))) : 0
  if (!divs.length && !before) return
  p.divValue = now || undefined
  if (p.listing) p.listing.price = Math.max(0.5, Math.round((p.listing.price + (now - before) / p.listing.shares) * 100) / 100)
  p.value = valuation(p)
}

// ---------- Spinoffs and sales ----------

export function spinProblem(s: GameState, d: Business, carve: boolean): string | null {
  const p = parentOf(s, d)
  if (!p) return 'Not a division.'
  if (s.character.age - d.founded < 2) return 'Give it two years first.'
  if (carve && privateValue(d) < 200e6) return `Needs to be worth ${fmtMoney(200e6)} to sell shares to the public.`
  const fees = spinFees(d)
  if (p.cash < fees) return `Lawyers and bankers cost about ${fmtMoney(fees)}.`
  return null
}
export const spinFees = (d: Business) => Math.round(Math.max(2e6, privateValue(d) * 0.01))
export const CARVE_SHARE = 0.2

/** Makes a division its own company. Its shares go out like the parent's. A carve-out also sells 20% to the public, with the cash going to the parent. */
function spinOff(s: GameState, id: string, carve: boolean): Outcome | null {
  const d = s.businesses.find((b) => b.id === id)
  if (!d || spinProblem(s, d, carve)) return null
  const p = parentOf(s, d)!
  const fees = spinFees(d)
  const value = privateValue(d)
  const listed = carve || !!p.listing
  const raised = carve ? Math.round(value * CARVE_SHARE * 0.93) : 0
  const ticker = listed ? tickerFor(s, d.name) : ''
  const own = p.ownership * (carve ? 1 - CARVE_SHARE : 1)
  return {
    text: carve
      ? `${p.name} spun off ${d.name} and sold ${Math.round(CARVE_SHARE * 100)}% of it to the public as ${ticker}, raising ${fmtMoney(raised)} for ${p.name}. You own ${Math.round(own * 100)}% of the new company.`
      : `${p.name} spun off ${d.name} as its own company${listed ? `, trading as ${ticker}` : ''}. Its shares went out like ${p.name}'s, so you own ${Math.round(own * 100)}% of it.`,
    tone: 'good',
    stats: { happiness: 6 },
    apply: (g) => {
      const x = g.businesses.find((b) => b.id === id)!
      const px = g.businesses.find((b) => b.id === p.id)!
      px.cash += raised - fees
      delete x.parentId
      delete x.fit
      x.ownership = own
      // The parent's other owners get their slice of the new company too.
      x.shareholders = px.shareholders.map((h) => ({ ...h, share: h.share * (carve ? 1 - CARVE_SHARE : 1), invested: 0 }))
      if (listed) {
        const price = Math.max(1, Math.round((value / SHARE_COUNT) * 100) / 100)
        x.listing = { ticker, shares: SHARE_COUNT, price, ipoPrice: price, ipoAge: g.character.age }
        x.board = { seats: 7, confidence: 65 }
        assignAuditor(x, x.lastYear.revenue <= AUDITORS.national.maxRevenue ? 'national' : 'big4')
        listCompany(g, x.id, BUSINESSES[x.type].sector)
      }
      x.value = valuation(x)
      refreshParent(g, px)
    },
  }
}

export const saleOffer = (d: Business) => Math.round(privateValue(d) * 1.05)

function sell(s: GameState, rng: Rng, id: string): Outcome | null {
  const d = s.businesses.find((b) => b.id === id)
  const p = d && parentOf(s, d)
  if (!d || !p) return null
  const price = Math.round(saleOffer(d) * rng.float(0.9, 1.12))
  return {
    text: `${p.name} sold ${d.name} for ${fmtMoney(price)}. The money went into ${p.name}'s account.`,
    tone: 'good',
    apply: (g) => {
      const px = g.businesses.find((b) => b.id === p.id)!
      px.cash += price
      g.businesses = g.businesses.filter((b) => b.id !== id)
      delistCompany(g, id)
      refreshParent(g, px)
    },
  }
}

// ---------- The AWS path ----------

/** Any working data center can become a cloud division: it takes the servers and hosts the parent as its first customer. */
export function cloudSpinProblem(s: GameState, b: Business): string | null {
  const d = b.dc
  if (!d || d.ready > s.character.age) return 'Needs a working data center.'
  if (b.parentId) return 'Do this from the parent company.'
  if (divisionsOf(s, b.id).some((x) => x.type === 'cloud')) return 'It already has a cloud division.'
  if (divisionsOf(s, b.id).length >= MAX_DIVISIONS) return `${MAX_DIVISIONS} divisions at most.`
  return null
}

function cloudDivision(s: GameState, id: string, name: string): Outcome | null {
  const b = s.businesses.find((x) => x.id === id)
  if (!b || cloudSpinProblem(s, b)) return null
  const d = b.dc!
  const def = BUSINESSES.cloud
  const sold = d.last?.sold ?? 0
  const title = name.trim() || `${b.name} Cloud`
  return {
    text: `${b.name} turned its data centers into ${title}, a cloud division. It takes over the servers, keeps hosting ${b.name} as its first customer, and sells to everyone else.`,
    tone: 'good',
    stats: { happiness: 6 },
    apply: (g) => {
      const p = g.businesses.find((x) => x.id === id)!
      const book = d.book
      // The servers move over: the division sells what the parent doesn't use.
      const fleet = { ...d, sell: true, backup: true, auto: true, soldYears: 0 }
      delete fleet.last
      delete p.dc
      p.equipment = Math.max(0, p.equipment - book)
      const x: Business = {
        id: newId(g, 'biz'),
        name: title,
        type: 'cloud',
        structure: 'llc',
        founded: g.character.age,
        ownership: p.ownership,
        shareholders: [],
        cash: Math.round(sold * 0.2),
        invested: 0,
        locations: 1,
        // Sized to the outside business it already has; hosting the parent comes on top as in-house work.
        scale: Math.max(0.5, sold / def.revenue),
        reputation: 50,
        price: 'standard',
        staffing: 'normal',
        marketing: 'some',
        ownerPay: 0,
        lastYear: { revenue: 0, costs: 0, profit: 0 },
        value: 0,
        ceo: true,
        execs: {},
        history: [],
        equipment: book,
        paidIn: 0,
        period: openPeriod(Math.round(sold * 0.2)),
        books: [],
        cooking: 0,
        fakeProfit: 0,
        skimmed: 0,
        parentId: id,
        fit: 1,
        heirId: p.heirId,
      }
      x.dc = fleet
      // The halls come with it: power and floor space for GPUs, sized to what the servers cost to build.
      const mw = Math.max(5, Math.round((book * 0.5) / 11_000_000) /* gpu.ts BUILD_PER_MW */)
      x.gpu = { clusters: [], sites: [{ id: newId(g, 'site'), kind: 'build', name: `${p.name}'s data center halls`, mw, power: 'grid', ready: g.character.age }], contracts: [], loans: [] }
      // An outside cloud contract would keep the parent's work away from its own division: it ends at handover.
      if (p.vendors?.contracts.cloud) {
        addLog(g, `${p.name} ended its ${p.vendors.contracts.cloud.vendor} cloud contract: ${title} hosts it now.`, 'neutral')
        delete p.vendors.contracts.cloud
      }
      x.value = Math.round(privateValue(x) + book)
      g.businesses.push(x)
      refreshParent(g, p)
    },
  }
}

export type DivisionAction =
  | { type: 'div_open'; parentId: string; bizType: BusinessType; how: Entry; name: string }
  | { type: 'div_spin'; businessId: string; carve: boolean }
  | { type: 'div_sell'; businessId: string }
  | { type: 'div_cloud'; businessId: string; name: string }
  | { type: 'div_backing'; businessId: string; share: number; cap: number | null }
export const DIVISION_ACTION_TYPES = ['div_open', 'div_spin', 'div_sell', 'div_cloud', 'div_backing']

export function divisionAction(s: GameState, rng: Rng, a: DivisionAction): Outcome | null {
  switch (a.type) {
    case 'div_open':
      return open(s, a.parentId, a.bizType, a.how, a.name)
    case 'div_spin':
      return spinOff(s, a.businessId, a.carve)
    case 'div_sell':
      return sell(s, rng, a.businessId)
    case 'div_cloud':
      return cloudDivision(s, a.businessId, a.name)
    case 'div_backing': {
      const d = s.businesses.find((b) => b.id === a.businessId && b.parentId)
      if (!d) return null
      d.backing = { share: Math.max(0, Math.min(1, a.share)), cap: a.cap, used: backingOf(d).used }
      return { text: '' }
    }
  }
}

/** True when a company is live but not a division: what counts as one of "your companies". */
export const standalone = (b: Business) => !b.parentId

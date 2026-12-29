import { BUSINESSES, privateValue, valuation } from './business'
import { ppeIntensity } from './assets'
import { syncRegions } from './hq'
import { loanLimit, marketShare, opsOf, rivalLabel, rivalPrice, type Rival } from './ops'
import type { Rng } from './rng'
import type { Business, GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'
import { cashFor } from './divisions'

// Mergers and acquisitions the way they work in real life:
// - Buy a rival with cash, a loan against the combined company, or (public companies) new shares.
// - Big deals in a concentrated market go to antitrust review: approved, approved if you sell
//   some locations, or blocked (the buyer pays the seller a breakup fee).
// - Integration takes two years. A good cultural fit brings cost savings; a bad one costs
//   staff morale and some customers.
// - Merge two of your own companies, or sell a division to a buyer for cash.

export type AcquirePay = 'cash' | 'debt' | 'stock'

export interface Integration {
  name: string
  /** 0-100: how well the two companies' people and systems fit. */
  fit: number
  years: number
}

const biz = (s: GameState, id: string) => s.businesses.find((b) => b.id === id)

/** Market share once the rival is folded in: its weight joins yours. */
function shareAfter(b: Business, r: Rival): number {
  const o = opsOf(b)
  const others = o.rivals.filter((x) => x.name !== r.name)
  return marketShare({ ...b, locations: b.locations + Math.max(1, Math.round(r.size)) }, { ...o, rivals: others })
}

/** Antitrust: deals that leave you with a big share of a big market get a hard look. */
export function antitrustRisk(b: Business, r: Rival): { review: boolean; block: number; remedy: number } {
  const after = shareAfter(b, r)
  const big = b.lastYear.revenue >= 1e9
  if (!big || after < 0.35) return { review: false, block: 0, remedy: 0 }
  const block = clamp(Math.round((after - 0.35) * 160), 5, 70) / 100
  return { review: true, block, remedy: clamp(Math.round((after - 0.3) * 120), 10, 60) / 100 }
}

/** New shares a public company would issue to pay for it, and what that does to your stake. */
export function stockDeal(b: Business, price: number) {
  if (!b.listing) return null
  const shares = Math.ceil(price / b.listing.price)
  const total = b.listing.shares + shares
  return { shares, ownershipAfter: (b.ownership * b.listing.shares) / total }
}

export function acquireProblem(s: GameState, b: Business, r: Rival, pay: AcquirePay): string | null {
  if (!b.ceo) return 'Only the CEO can do deals'
  if ((b.model?.noDeals ?? 0) > s.character.age) return 'Barred from buying competitors under the antitrust settlement'
  const price = rivalPrice(b, r)
  if (pay === 'cash' && cashFor(s, b) < price) return `${b.name} needs ${fmtMoney(price)} in cash`
  if (pay === 'debt') {
    const o = opsOf(b)
    const borrow = Math.max(0, price - Math.max(0, b.cash))
    // Lenders count the rival's sales too: up to about twice the combined company's limit.
    if (o.debt + borrow > loanLimit(b) * 2) return `Lenders won't go past ${fmtMoney(loanLimit(b) * 2)} of debt`
  }
  if (pay === 'stock' && !b.listing) return 'Only public companies can pay in shares'
  if (b.integration && b.integration.years > 0) return `Still digesting ${b.integration.name}`
  return null
}

/** Buys a rival outright. See the notes at the top of the file. */
export function acquireRival(s: GameState, rng: Rng, id: string, rival: string, pay: AcquirePay = 'cash'): Outcome | null {
  const b = biz(s, id)
  const r = b && opsOf(b).rivals.find((x) => x.name === rival)
  if (!b || !r || acquireProblem(s, b, r, pay)) return null
  const price = rivalPrice(b, r)
  const def = BUSINESSES[b.type]
  const risk = antitrustRisk(b, r)
  const fee = Math.round(price * 0.03)
  if (risk.review) {
    const roll = rng.next()
    if (roll < risk.block)
      return {
        text: `Regulators sued to block ${b.name}'s deal for ${rivalLabel(r)}: together you'd control too much of the market. The deal is dead, and ${b.name} owes ${r.name} a ${fmtMoney(fee)} breakup fee.`,
        tone: 'bad',
        apply: (g) => void (biz(g, id)!.cash -= fee),
      }
  }
  const remedy = risk.review && rng.chance(risk.remedy)
  const fit = rng.int(20, 95)
  const stock = pay === 'stock' ? stockDeal(b, price)! : null
  const added = def.kind === 'steady' && def.maxLocations > b.locations ? Math.min(def.maxLocations - b.locations, Math.max(1, Math.round(r.size))) : 0
  const sold = remedy && added ? Math.max(1, Math.round(added * 0.3)) : 0
  const how = stock
    ? `paying with ${stock.shares.toLocaleString('en-US')} new shares (your stake goes from ${Math.round(b.ownership * 100)}% to ${Math.round(stock.ownershipAfter * 100)}%)`
    : pay === 'debt'
      ? `borrowing ${fmtMoney(Math.max(0, price - Math.max(0, b.cash)))} to pay for it`
      : 'in cash'
  return {
    text: `${b.name} bought ${rivalLabel(r)} for ${fmtMoney(price)}, ${how}.${risk.review ? (sold ? ` Antitrust regulators approved it on one condition: sell ${sold} of the locations to a competitor.` : ' Antitrust regulators looked hard and let it through.') : ''} ${fit >= 70 ? 'The two teams fit well; expect savings as the companies merge.' : fit < 40 ? 'The cultures clash. Integration will be rough.' : 'Integration will take a couple of years.'}`,
    tone: 'good',
    stats: { happiness: 5 },
    apply: (g) => {
      const x = biz(g, id)!
      const o = opsOf(x)
      if (stock && x.listing) {
        const before = x.listing.shares
        x.listing.shares += stock.shares
        const keep = before / x.listing.shares
        x.ownership *= keep
        for (const h of x.shareholders) h.share *= keep
      } else {
        const fromCash = Math.min(Math.max(0, x.cash), price)
        x.cash -= fromCash
        if (price > fromCash) o.debt += price - fromCash
      }
      // Purchase accounting: the rival's plant and equipment at what its industry carries, the rest is goodwill.
      const rivalSales = x.lastYear.revenue > 0 ? (price * x.lastYear.revenue) / Math.max(1, valuation(x)) : 0
      const ppe = Math.round(Math.min(price, ppeIntensity(x.type) * rivalSales))
      x.equipment += ppe
      x.goodwill = (x.goodwill ?? 0) + (price - ppe)
      x.period.capex += pay === 'stock' ? 0 : price
      o.rivals = o.rivals.filter((y) => y.name !== r.name)
      if (added) x.locations += added - sold
      else x.scale += r.size * 0.5
      if (sold) x.cash += Math.round(price * (sold / Math.max(1, added)) * 0.85)
      x.integration = { name: r.name, fit, years: 2 }
      o.morale = clamp(o.morale - (fit < 40 ? 12 : 6))
      o.share = marketShare(x, o)
      syncRegions(g, x)
      x.value = valuation(x)
    },
  }
}

/** Yearly while integrating: savings for a good fit, lost staff and customers for a bad one. Returns a cost multiplier. */
export function integrationYear(s: GameState, b: Business, rng: Rng): number {
  const i = b.integration
  if (!i) return 1
  i.years -= 1
  const o = b.ops
  let m = 1
  if (i.fit >= 70) m = 0.97
  else if (i.fit < 40) {
    if (o) {
      o.morale = clamp(o.morale - 4)
      o.shock = (o.shock ?? 1) * 0.97
    }
    m = 1.02
  }
  if (i.years <= 0) {
    addLog(s, `${b.name} finished merging in ${i.name}.${i.fit >= 70 ? ' The savings came through.' : i.fit < 40 ? ' It was painful, but it is done.' : ''}`, i.fit < 40 ? 'neutral' : 'good')
    delete b.integration
  }
  void rng
  return m
}

// ---------- Merging two of your own companies ----------

export function mergeProblem(s: GameState, aId: string, bId: string): string | null {
  const a = biz(s, aId)
  const b = biz(s, bId)
  if (!a || !b || a === b) return 'Pick two companies'
  if (a.type !== b.type) return 'Only companies in the same business can merge'
  if (!a.ceo || !b.ceo) return 'You need to run both'
  if (b.listing) return `${b.name} is public: merge it the other way round, into a private one it can't absorb, or buy it out first`
  if (a.hedge || a.pe || a.practice || b.hedge || b.pe || b.practice) return "Funds and partnerships can't merge this way"
  return null
}

/** Folds company B into company A. Owners of each get a slice of the combined company by what they owned of each. */
export function mergeOwn(s: GameState, aId: string, bId: string): Outcome | null {
  if (mergeProblem(s, aId, bId)) return null
  const a = biz(s, aId)!
  const b = biz(s, bId)!
  const va = Math.max(1, privateValue(a))
  const vb = Math.max(1, privateValue(b))
  const mine = (a.ownership * va + b.ownership * vb) / (va + vb)
  return {
    text: `You merged ${b.name} into ${a.name}. You own ${Math.round(mine * 100)}% of the combined company${a.listing ? '; outside shareholders were paid in new shares' : ''}.`,
    tone: 'good',
    apply: (g) => {
      const x = biz(g, aId)!
      const y = biz(g, bId)!
      const wa = va / (va + vb)
      const wb = vb / (va + vb)
      if (x.listing) x.listing.shares = Math.round(x.listing.shares / wa)
      x.ownership = mine
      x.shareholders = [...x.shareholders.map((h) => ({ ...h, share: h.share * wa })), ...y.shareholders.map((h) => ({ ...h, share: h.share * wb }))]
      x.locations += y.locations
      x.scale += BUSINESSES[x.type].kind === 'steady' ? 0 : y.scale
      x.cash += y.cash
      x.equipment += y.equipment
      x.goodwill = (x.goodwill ?? 0) + (y.goodwill ?? 0)
      x.fundInvest = (x.fundInvest ?? 0) + (y.fundInvest ?? 0)
      x.paidIn += y.paidIn
      x.invested += y.invested
      if (y.ops && x.ops) x.ops.debt += y.ops.debt
      if (y.outlets) x.outlets = [...(x.outlets ?? []), ...y.outlets]
      x.integration = { name: y.name, fit: 75, years: 1 }
      g.businesses = g.businesses.filter((z) => z.id !== bId)
      syncRegions(g, x)
      x.value = valuation(x)
    },
  }
}

// ---------- Selling a division ----------

export const DIVISION_SHARES = [0.1, 0.25]
const BUYERS = ['Blackstone', 'KKR', 'Apollo', 'a strategic buyer', 'a rival chain', 'Bain Capital', 'a Middle East sovereign fund']

export function divisionProblem(s: GameState, id: string, share: number): string | null {
  const b = biz(s, id)
  if (!b) return 'No such company'
  if (!b.ceo) return 'Only the CEO can sell a division'
  if (!DIVISION_SHARES.includes(share)) return 'Pick how much'
  if (BUSINESSES[b.type].kind !== 'steady' || b.locations < 20) return 'Needs 20+ locations to sell a division'
  return null
}

/** Sells part of the company for cash. Unlike a spin-off, the division leaves for good. */
export function sellDivision(s: GameState, rng: Rng, id: string, share: number): Outcome | null {
  if (divisionProblem(s, id, share)) return null
  const b = biz(s, id)!
  const n = Math.max(1, Math.round(b.locations * share))
  const price = Math.round(Math.max(0, privateValue(b) - Math.max(0, b.cash)) * share * rng.float(0.9, 1.15))
  const buyer = rng.pick(BUYERS)
  return {
    text: `${b.name} sold ${n.toLocaleString('en-US')} locations to ${buyer} for ${fmtMoney(price)}. The cash goes to the company${b.listing ? ', and the market likes the focus' : ''}.`,
    tone: 'good',
    apply: (g) => {
      const x = biz(g, id)!
      x.locations -= n
      x.cash += price
      x.equipment = Math.round(x.equipment * (1 - share))
      if (x.listing) x.listing.price = Math.round(x.listing.price * 1.03 * 100) / 100
      syncRegions(g, x)
      x.value = valuation(x)
    },
  }
}

export type DealAction = { type: 'merge_own'; businessId: string; otherId: string } | { type: 'sell_division'; businessId: string; share: number }

export const DEAL_TYPES = ['merge_own', 'sell_division']

export function dealAction(s: GameState, rng: Rng, a: DealAction): Outcome | null {
  if (a.type === 'merge_own') return mergeOwn(s, a.businessId, a.otherId)
  return sellDivision(s, rng, a.businessId, a.share)
}

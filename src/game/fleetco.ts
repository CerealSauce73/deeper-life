import { LUXURY } from './luxury'
import type { Rng } from './rng'
import type { Business, GameState, LuxuryItem, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'

// Jets, yachts, cars and art owned by a company instead of by you, the way many founders and big
// companies hold them in real life:
// - The company pays for it and its running costs, and carries it on its balance sheet.
// - Business use is a normal company cost. Your personal use is a perk the IRS taxes as income to you
//   (the "imputed income" on a CEO's W-2), and public companies have to disclose it.
// - Boards and shareholders of public companies push back when the perks get lavish.

export interface CompanyAsset extends LuxuryItem {
  /** Share of its use that is personal, 0 to 1. */
  personal: number
  /** Depreciation taken so far (straight-line). The books carry cost less this, not market value. */
  accDep?: number
}

/**
 * Straight-line depreciation over a useful life down to a salvage value, the way companies book
 * planes, boats and cars. Art isn't depreciated (it doesn't wear out): it stays at cost.
 */
export const DEP_RULES: Record<string, { life: number; salvage: number } | null> = {
  plane: { life: 15, salvage: 0.2 },
  boat: { life: 20, salvage: 0.1 },
  car: { life: 5, salvage: 0.15 },
  art: null,
}
export const depRule = (x: CompanyAsset) => DEP_RULES[x.category] ?? null
/** One year's depreciation charge. */
export const yearlyDep = (x: CompanyAsset) => {
  const r = depRule(x)
  return r ? Math.round((x.boughtFor * (1 - r.salvage)) / r.life) : 0
}
/** Net book value: cost less accumulated depreciation. */
export const bookOf = (x: CompanyAsset) => Math.max(0, Math.round(x.boughtFor - (x.accDep ?? 0)))
export const fleetBook = (b: Business) => fleetOf(b).reduce((a, x) => a + bookOf(x), 0)

export const FLEET_CATS = ['plane', 'boat', 'car', 'art'] as const
export const PERSONAL_SHARES = [0, 0.1, 0.25, 0.5, 0.9]

export const fleetOf = (b: Business): CompanyAsset[] => b.fleet ?? []
export const fleetValue = (b: Business) => fleetOf(b).reduce((a, x) => a + x.value, 0)
/** A year of running it: fuel, hangar or berth, insurance and crew. Art just needs insuring. */
export function runningCost(x: CompanyAsset): number {
  const d = LUXURY[x.kind]
  if (!d) return Math.round(x.value * 0.005)
  return Math.round(x.value * d.upkeep + d.crew)
}

export function buyProblem(_s: GameState, b: Business, kind: string, cash: number): string | null {
  const d = LUXURY[kind]
  if (!d || !(FLEET_CATS as readonly string[]).includes(d.category)) return 'Companies can own planes, boats, cars and art.'
  if (b.parentId === undefined && b.ownership <= 0) return 'Not your company.'
  if (cash < d.price) return `The company needs ${fmtMoney(d.price)} in cash.`
  return null
}

export function buyForCompany(s: GameState, b: Business, kind: string, cash: number): Outcome | null {
  if (buyProblem(s, b, kind, cash)) return null
  const d = LUXURY[kind]
  return {
    text: `${b.name} bought ${d.make} ${d.name} for ${fmtMoney(d.price)}. It's on the company's books now, and the company pays to run it.`,
    tone: 'neutral',
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === b.id)!
      x.cash -= d.price
      x.period.capex += d.price
      ;(x.fleet ??= []).push({ id: newId(g, 'cfa'), kind, name: `${d.make} ${d.name}`, category: d.category, value: d.price, boughtFor: d.price, since: g.character.age, personal: 0.1, accDep: 0 })
    },
  }
}

/** You sell something you own to your company at what it's worth today. */
export function transferProblem(s: GameState, _b: Business, itemId: string, cash: number): string | null {
  const i = s.lifestyle.items.find((x) => x.id === itemId)
  if (!i || !(FLEET_CATS as readonly string[]).includes(i.category)) return 'Pick a plane, boat, car or piece of art you own.'
  if (i.hot) return "A company can't take stolen goods."
  if (cash < i.value) return `The company needs ${fmtMoney(i.value)} in cash to pay you for it.`
  return null
}

export function transferToCompany(s: GameState, b: Business, itemId: string, cash: number): Outcome | null {
  if (transferProblem(s, b, itemId, cash)) return null
  const i = s.lifestyle.items.find((x) => x.id === itemId)!
  return {
    text: `You sold your ${i.name} to ${b.name} for ${fmtMoney(i.value)}, what it's worth today. The company owns and runs it now; using it yourself counts as a taxable perk.`,
    tone: 'neutral',
    money: i.value,
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === b.id)!
      g.lifestyle.items = g.lifestyle.items.filter((y) => y.id !== itemId)
      x.cash -= i.value
      x.period.capex += i.value
      ;(x.fleet ??= []).push({ ...i, boughtFor: i.value, since: g.character.age, charter: undefined, personal: 0.25, accDep: 0 })
    },
  }
}

export function sellAsset(s: GameState, b: Business, id: string, toMe: boolean): Outcome | null {
  const x = fleetOf(b).find((y) => y.id === id)
  if (!x) return null
  const price = Math.round(x.value * (toMe ? 1 : 0.95))
  if (toMe && s.money < price) return null
  return {
    text: toMe ? `You bought the ${x.name} from ${b.name} for ${fmtMoney(price)}, what it's worth today.` : `${b.name} sold its ${x.name} for ${fmtMoney(price)}.`,
    tone: 'neutral',
    money: toMe ? -price : 0,
    apply: (g) => {
      const c = g.businesses.find((y) => y.id === b.id)!
      c.fleet = fleetOf(c).filter((y) => y.id !== id)
      c.cash += price
      c.period.capex -= price
      // Sold for more (or less) than its book value: that difference is the gain or loss on the sale.
      c.period.fleetGain = (c.period.fleetGain ?? 0) + price - bookOf(x)
      if (toMe) {
        const { personal: _p, ...item } = x
        void _p
        g.lifestyle.items.push({ ...item, boughtFor: price, since: g.character.age })
      }
    },
  }
}

export function setPersonal(b: Business, id: string, share: number): Outcome | null {
  const x = fleetOf(b).find((y) => y.id === id)
  if (!x || !PERSONAL_SHARES.includes(share)) return null
  return {
    text: '',
    apply: (g) => {
      const y = fleetOf(g.businesses.find((c) => c.id === b.id)!).find((z) => z.id === id)
      if (y) y.personal = share
    },
  }
}

/** The perk you're taxed on: your share of what it costs to run, plus your share of the year's loss in value. */
export const imputedOf = (x: CompanyAsset, lostValue: number) => Math.round(x.personal * (runningCost(x) + Math.max(0, lostValue)))

/**
 * A company's year with its assets, inside its books: values move, the running cost is a company
 * expense, and your personal use is added up so it can be taxed as your income. Returns the cost.
 */
export function companyFleetYear(s: GameState, b: Business, rng: Rng): number {
  const f = b.fleet ?? []
  const trips = b.tripUse ?? 0
  delete b.tripUse
  if (!f.length && !trips) {
    delete b.perkIncome
    return 0
  }
  let cost = trips
  let imputed = trips
  let dep = 0
  const age = s.character.age
  for (const x of f) {
    const d = LUXURY[x.kind]
    const before = x.value
    const drift = d ? d.drift + rng.float(-d.swing, d.swing) : 0.03 + rng.float(-0.08, 0.08)
    // Market value moves (it's what a buyer would pay), but the books don't follow it.
    x.value = Math.max(1000, Math.round(x.value * (1 + drift)))
    // Older saves: catch up on the depreciation since it was bought.
    if (x.accDep === undefined) x.accDep = Math.min(x.boughtFor - bookFloor(x), yearlyDep(x) * Math.max(0, age - x.since))
    const take = Math.max(0, Math.min(yearlyDep(x), bookOf(x) - bookFloor(x)))
    x.accDep += take
    dep += take
    const r = depRule(x)
    if (take && r) (b.period.depItems ??= []).push({ label: `${x.name} (straight-line, ${r.life} yrs, ${Math.round(r.salvage * 100)}% salvage)`, value: take })
    cost += runningCost(x)
    imputed += imputedOf(x, before - x.value)
  }
  b.period.fleetDep = (b.period.fleetDep ?? 0) + dep
  b.perkIncome = imputed || undefined
  // A public company has to disclose the perks; lavish ones cost the board's trust.
  if (b.listing && b.board && imputed > Math.max(1e6, b.lastYear.revenue * 0.0005)) {
    b.board.confidence = clamp(b.board.confidence - 4)
    addLog(s, `${b.name}'s shareholders grumbled about ${fmtMoney(imputed)} in personal use of company jets, yachts and cars in the proxy statement. The board's confidence slipped.`, 'bad')
  }
  return cost
}

const bookFloor = (x: CompanyAsset) => {
  const r = depRule(x)
  return r ? Math.round(x.boughtFor * r.salvage) : x.boughtFor
}

/** Company jets and yachts you can take yourself: in companies you run or control. */
export function companyCraft(s: GameState): { b: Business; x: CompanyAsset }[] {
  return s.businesses
    .filter((b) => b.ceo || b.ownership >= 0.5)
    .flatMap((b) => fleetOf(b).filter((x) => x.category === 'plane' || x.category === 'boat').map((x) => ({ b, x })))
}
export const findCompanyCraft = (s: GameState, id: string) => companyCraft(s).find((c) => c.x.id === id)
/** A personal trip on a company craft: the company pays, and the IRS counts it as your income. */
export function billTrip(g: GameState, bizId: string, cost: number) {
  const b = g.businesses.find((x) => x.id === bizId)
  if (b) b.tripUse = (b.tripUse ?? 0) + Math.round(cost)
}

/** All your personal use of company assets this year, taxed as income. */
export const personalUseIncome = (s: GameState) => s.businesses.reduce((a, b) => a + (b.perkIncome ?? 0), 0)

export type FleetAction =
  | { type: 'cfa_buy'; businessId: string; kind: string }
  | { type: 'cfa_transfer'; businessId: string; itemId: string }
  | { type: 'cfa_sell'; businessId: string; id: string; toMe: boolean }
  | { type: 'cfa_personal'; businessId: string; id: string; share: number }
export const FLEET_ACTION_TYPES = ['cfa_buy', 'cfa_transfer', 'cfa_sell', 'cfa_personal']

export function fleetAction(s: GameState, a: FleetAction, cashOf: (b: Business) => number): Outcome | null {
  const b = s.businesses.find((x) => x.id === a.businessId)
  if (!b) return null
  switch (a.type) {
    case 'cfa_buy':
      return buyForCompany(s, b, a.kind, cashOf(b))
    case 'cfa_transfer':
      return transferToCompany(s, b, a.itemId, cashOf(b))
    case 'cfa_sell':
      return sellAsset(s, b, a.id, a.toMe)
    case 'cfa_personal':
      return setPersonal(b, a.id, a.share)
  }
}

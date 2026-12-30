import { giftTax, trustsOf } from './heirs'
import { estateRate } from './places'
import { proLevel } from './team'
import type { GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId, people } from './util'

// The tools an estate planning attorney uses to move a fortune to the next generation without
// half of it going to the government, the way the Waltons, Lauders and Kochs did it:
// - a dynasty trust that never pays estate tax again, generation after generation;
// - GRATs, which hand the kids whatever a company stake grows above a low IRS rate, tax-free;
// - a life insurance trust (ILIT) whose payout covers the tax bill so nothing has to be sold;
// - a family limited partnership, which values what it holds at a discount;
// - a charitable remainder trust, which pays you for life and goes to charity after.
// Better attorneys charge more, win bigger discounts and survive IRS audits more often.

export interface Grat {
  id: string
  /** A company stake, or cash invested in the market. */
  businessId?: string
  /** Share of the company (0-1) or dollars of cash put in. */
  amount: number
  /** What it was worth going in. */
  start: number
  /** The IRS rate the annuity pays back, a year. */
  hurdle: number
  /** Your age when it ends. */
  ends: number
}

export interface EstateTools {
  dynasty?: { balance: number; since: number; funded: number; /** Passed down: it now pays you. */ inherited?: boolean }
  grats: Grat[]
  /** Moved to the kids by GRATs so far, at the time it passed. */
  passed: number
  ilit?: { benefit: number; premium: number; since: number }
  flp?: { since: number }
  crt?: { balance: number; since: number; given: number }
}

export const estateOf = (s: GameState): EstateTools => s.estateTools ?? { grats: [], passed: 0 }
const ensure = (g: GameState) => (g.estateTools ??= { grats: [], passed: 0 })

/** How good your estate attorney is: 0 for nobody, about 1 for a solid one, 2 for a top private-client firm. */
export const attorney = (s: GameState) => proLevel(s, 'estate')
const needAttorney = (s: GameState) => (attorney(s) ? null : 'Hire an estate planning attorney first (Team & boards, in the Empire tab).')

/** The IRS 7520 rate a GRAT has to beat. */
export const HURDLE = 0.05
export const GRAT_YEARS = 2
export const DYNASTY_RETURN = 0.055
/** Share of a dynasty trust paid each year to the family member it's for, after you. */
export const DYNASTY_PAYOUT = 0.03
export const CRT_RETURN = 0.06
export const CRT_PAYOUT = 0.05
export const ILIT_SIZES = [10e6, 50e6, 250e6, 1e9]

const fee = (s: GameState, base: number) => Math.round(base * (0.6 + attorney(s) * 0.4))

// ---------- Dynasty trust ----------

export function dynastyProblem(s: GameState, amount: number): string | null {
  const need = needAttorney(s)
  if (need) return need
  if (s.character.age < 21) return 'You need to be 21.'
  if (amount <= 0) return 'Pick an amount.'
  const cost = amount + giftTax(s, amount) + (s.estateTools?.dynasty ? 0 : fee(s, 150_000))
  if (s.money < cost) return `Needs ${fmtMoney(cost)} in the bank.`
  return null
}

export function fundDynasty(s: GameState, amount: number): Outcome | null {
  if (dynastyProblem(s, amount)) return null
  const tax = giftTax(s, amount)
  const setup = s.estateTools?.dynasty ? 0 : fee(s, 150_000)
  return {
    text: `${s.estateTools?.dynasty ? 'You added' : 'Your attorney set up a dynasty trust in South Dakota and you put in'} ${fmtMoney(amount)}. It's out of your estate for good, and out of your children's and grandchildren's too.${tax ? ` Gift tax over your lifetime exemption: ${fmtMoney(tax)}.` : ' It used your lifetime exemption, so no gift tax.'}`,
    tone: 'good',
    money: -amount - tax - setup,
    apply: (g) => {
      const e = ensure(g)
      e.dynasty = { balance: (e.dynasty?.balance ?? 0) + amount, since: e.dynasty?.since ?? g.character.age, funded: (e.dynasty?.funded ?? 0) + amount }
      g.giftsGiven = (g.giftsGiven ?? 0) + amount
    },
  }
}

// ---------- GRATs ----------

export const GRAT_SHARES = [0.1, 0.25, 0.5]

export function gratProblem(s: GameState, businessId: string | undefined, amount: number): string | null {
  const need = needAttorney(s)
  if (need) return need
  if (!people(s, 'child').some((c) => c.alive)) return 'A GRAT passes growth to your children. You need a child.'
  if (estateOf(s).grats.length >= 6) return 'Six running at once is plenty.'
  if (s.money < fee(s, 50_000)) return `Legal fees: ${fmtMoney(fee(s, 50_000))}.`
  if (businessId) {
    const b = s.businesses.find((x) => x.id === businessId)
    if (!b || b.parentId) return 'Pick one of your companies.'
    if (estateOf(s).grats.some((g) => g.businessId === businessId)) return 'That company already has a GRAT running.'
    if (!GRAT_SHARES.includes(amount)) return 'Pick a share of your stake.'
    if (b.value <= 0) return 'The company needs a value.'
  } else if (amount < 1e6 || s.money < amount + fee(s, 50_000)) return 'Put in at least $1M of cash you have.'
  return null
}

export function startGrat(s: GameState, businessId: string | undefined, amount: number): Outcome | null {
  if (gratProblem(s, businessId, amount)) return null
  const b = businessId ? s.businesses.find((x) => x.id === businessId)! : undefined
  const share = b ? b.ownership * amount : 0
  const start = b ? Math.round(b.value * share) : amount
  const cost = fee(s, 50_000)
  return {
    text: b
      ? `You put ${Math.round(share * 1000) / 10}% of ${b.name} (worth ${fmtMoney(start)}) into a ${GRAT_YEARS}-year GRAT. You get it all back, plus ${HURDLE * 100}% a year. Whatever it grows beyond that goes to your children, tax-free.`
      : `You put ${fmtMoney(amount)} into a ${GRAT_YEARS}-year GRAT invested in the market. Anything it earns above ${HURDLE * 100}% a year goes to your children's trusts, tax-free.`,
    tone: 'neutral',
    money: -cost - (b ? 0 : amount),
    apply: (g) => void ensure(g).grats.push({ id: newId(g, 'grat'), businessId, amount: b ? share : amount, start, hurdle: HURDLE, ends: g.character.age + GRAT_YEARS }),
  }
}

/** Ends GRATs that are due: the annuity comes back to you, and the growth above it goes to the kids. */
function settleGrats(s: GameState) {
  const e = s.estateTools
  if (!e?.grats.length) return
  const kids = people(s, 'child').filter((c) => c.alive)
  for (const t of e.grats.filter((x) => x.ends <= s.character.age)) {
    e.grats = e.grats.filter((x) => x !== t)
    const owed = t.start * (1 + t.hurdle) ** GRAT_YEARS
    if (t.businessId) {
      const b = s.businesses.find((x) => x.id === t.businessId)
      if (!b || b.value <= 0 || !kids.length) continue
      const now = b.value * t.amount
      const extra = Math.max(0, now - owed)
      // The excess goes over as shares; never more than you put in.
      const share = Math.min(t.amount, b.ownership, extra / b.value)
      if (share < 0.0005) {
        addLog(s, `Your GRAT on ${b.name} ended. The stake grew less than the IRS rate, so it all came back to you. Only the legal fees were lost.`, 'neutral')
        continue
      }
      b.ownership -= share
      for (const k of kids) {
        const each = share / kids.length
        const held = b.shareholders.find((h) => h.personId === k.id)
        if (held) held.share += each
        else b.shareholders.push({ name: `${k.firstName} ${k.lastName} (GRAT trust)`, kind: 'investor', personId: k.id, share: each, invested: 0 })
      }
      e.passed += Math.round(extra)
      addLog(s, `Your GRAT on ${b.name} ended. ${fmtMoney(extra)} of growth (${Math.round(share * 1000) / 10}% of the company) passed to your children with no gift or estate tax.`, 'good')
    } else {
      const r = Math.max(-0.5, s.stocks.change + 0.015)
      const now = t.start * (1 + r) ** GRAT_YEARS
      const back = Math.min(now, owed)
      const extra = Math.max(0, now - owed)
      s.money += Math.round(back)
      if (extra > 0 && kids.length) {
        const list = trustsOf(s)
        for (const k of kids) {
          const each = Math.round(extra / kids.length)
          const tr = list.find((x) => x.childId === k.id)
          if (tr) tr.balance += each
          else s.trusts = [...(s.trusts ?? []), { id: newId(s, 'trust'), childId: k.id, balance: each, terms: 'staged', paidOut: 0, since: s.character.age }]
        }
        e.passed += Math.round(extra)
      }
      addLog(
        s,
        extra > 0
          ? `Your cash GRAT ended: ${fmtMoney(back)} came back to you and ${fmtMoney(extra)} went to your children's trusts, tax-free.`
          : `Your cash GRAT ended without beating the IRS rate. ${fmtMoney(back)} came back to you.`,
        extra > 0 ? 'good' : 'neutral',
      )
    }
  }
}

// ---------- Life insurance trust ----------

/** Yearly premium for a policy held in an ILIT, by age and health. */
export function premiumFor(s: GameState, benefit: number) {
  const age = s.character.age
  const rate = 0.006 * 2 ** ((age - 40) / 9) * (s.stats.health < 50 ? 1.6 : 1)
  return Math.round((benefit * Math.min(0.12, rate)) / 1000) * 1000
}

export function ilitProblem(s: GameState, benefit: number): string | null {
  const need = needAttorney(s)
  if (need) return need
  if (!ILIT_SIZES.includes(benefit)) return 'Pick a size.'
  if (s.character.age < 25 || s.character.age > 80) return 'Insurers write these from 25 to 80.'
  if (s.stats.health < 25) return 'No insurer will cover you in this health.'
  if (s.estateTools?.ilit) return 'You already have one. Cancel it to change the size.'
  if (s.money < premiumFor(s, benefit) + fee(s, 40_000)) return `First premium and fees: ${fmtMoney(premiumFor(s, benefit) + fee(s, 40_000))}.`
  return null
}

export function buyIlit(s: GameState, benefit: number): Outcome | null {
  if (ilitProblem(s, benefit)) return null
  const premium = premiumFor(s, benefit)
  return {
    text: `Your attorney set up a life insurance trust holding a ${fmtMoney(benefit)} policy on you. Premium: ${fmtMoney(premium)} a year. When you die it pays out tax-free, outside your estate, so your heirs can pay the estate tax without selling anything.`,
    tone: 'neutral',
    money: -premium - fee(s, 40_000),
    apply: (g) => void (ensure(g).ilit = { benefit, premium, since: g.character.age }),
  }
}

export function cancelIlit(s: GameState): Outcome | null {
  if (!s.estateTools?.ilit) return null
  return { text: 'You stopped paying the premiums and the policy lapsed. The premiums you paid are gone.', tone: 'neutral', apply: (g) => void delete ensure(g).ilit }
}

// ---------- Family limited partnership ----------

/** Discount the IRS usually accepts on what a family partnership holds, by attorney. */
export const flpDiscount = (s: GameState) => Math.min(0.35, 0.15 + attorney(s) * 0.09)
/** Odds the IRS throws the discount out when you die. */
export const flpRisk = (s: GameState) => Math.max(0.08, 0.4 - attorney(s) * 0.14)

/** What the partnership holds: investments, rentals and private company stakes, not your homes or cash. */
export function flpBase(s: GameState) {
  const props = s.properties.filter((p) => p.use !== 'residence').reduce((sum, p) => sum + p.value, 0)
  const privateCos = s.businesses.filter((b) => !b.listing && !b.parentId).reduce((sum, b) => sum + b.value * b.ownership, 0)
  return Math.round(props + privateCos + s.managed.balance + (s.wealth?.slices ?? []).reduce((sum, x) => sum + x.balance, 0))
}

export function flpProblem(s: GameState): string | null {
  const need = needAttorney(s)
  if (need) return need
  if (s.estateTools?.flp) return 'You already have one.'
  if (s.money < fee(s, 250_000)) return `Setup: ${fmtMoney(fee(s, 250_000))}.`
  return null
}

export function formFlp(s: GameState): Outcome | null {
  if (flpProblem(s)) return null
  return {
    text: `Your investments, rentals and private company stakes now sit in a family limited partnership. Because the shares in it are hard to sell and carry no control, the IRS values them about ${Math.round(flpDiscount(s) * 100)}% lower, if the structure holds up in an audit.`,
    tone: 'good',
    money: -fee(s, 250_000),
    apply: (g) => void (ensure(g).flp = { since: g.character.age }),
  }
}

// ---------- Charitable remainder trust ----------

export function crtProblem(s: GameState, amount: number): string | null {
  const need = needAttorney(s)
  if (need) return need
  if (amount < 1e6) return 'At least $1M.'
  if (s.money < amount + fee(s, 30_000)) return `Needs ${fmtMoney(amount + fee(s, 30_000))}.`
  return null
}

/** The income tax deduction for a gift to a CRT: the part charity is expected to get, worth your top rate, limited by your income. */
export const crtDeduction = (s: GameState, amount: number) => Math.round(Math.min(amount * 0.35 * 0.37, Math.max(0, s.lastYear.income) * 0.3 * 0.37 * 5))

export function giveCrt(s: GameState, amount: number): Outcome | null {
  if (crtProblem(s, amount)) return null
  const deduct = crtDeduction(s, amount)
  return {
    text: `You put ${fmtMoney(amount)} into a charitable remainder trust. It pays you ${CRT_PAYOUT * 100}% of its value every year for life, and what's left goes to charity when you die. The deduction cut your income taxes by ${fmtMoney(deduct)}.`,
    tone: 'good',
    money: -amount - fee(s, 30_000) + deduct,
    apply: (g) => {
      const e = ensure(g)
      e.crt = { balance: (e.crt?.balance ?? 0) + amount, since: e.crt?.since ?? g.character.age, given: (e.crt?.given ?? 0) + amount }
      g.renown.image = clamp(g.renown.image + (amount >= 100e6 ? 3 : 1))
    },
  }
}

// ---------- Effects ----------

/** Lowered taxable estate from the partnership discount, as the expected value after audit risk. */
export function flpSaving(s: GameState) {
  if (!s.estateTools?.flp) return 0
  return Math.round(flpBase(s) * flpDiscount(s) * (1 - flpRisk(s)))
}

/** What the estate tools save at death, for the will screen. */
export function toolSavings(s: GameState) {
  const rate = estateRate(s)
  const e = estateOf(s)
  return {
    flp: Math.round(flpSaving(s) * rate),
    dynasty: Math.round((e.dynasty?.balance ?? 0) * rate),
    passed: Math.round(e.passed * rate),
    ilit: e.ilit?.benefit ?? 0,
  }
}

/**
 * The year for the estate tools: dynasty and charitable trusts grow and pay out, the insurance premium
 * is due, and GRATs that are up settle. Returns money in and out for the books.
 */
export function estateTick(s: GameState): { income: number; premium: number } {
  const e = s.estateTools
  if (!e) return { income: 0, premium: 0 }
  let income = 0
  let premium = 0
  if (e.dynasty) {
    e.dynasty.balance = Math.round(e.dynasty.balance * (1 + DYNASTY_RETURN))
    // It pays the next generation; the person who funded it gets nothing back.
    if (e.dynasty.inherited) {
      const pay = Math.round(e.dynasty.balance * DYNASTY_PAYOUT)
      e.dynasty.balance -= pay
      income += pay
    }
  }
  if (e.crt) {
    e.crt.balance = Math.round(e.crt.balance * (1 + CRT_RETURN))
    const pay = Math.round(e.crt.balance * CRT_PAYOUT)
    e.crt.balance -= pay
    income += pay
  }
  if (e.ilit) {
    if (s.money < e.ilit.premium) {
      addLog(s, `You couldn't pay the ${fmtMoney(e.ilit.premium)} life insurance premium, so the policy lapsed.`, 'bad')
      delete e.ilit
    } else premium = e.ilit.premium
  }
  settleGrats(s)
  return { income, premium }
}

export type EstateAction =
  | { type: 'estate_dynasty'; amount: number }
  | { type: 'estate_grat'; businessId?: string; amount: number }
  | { type: 'estate_ilit'; benefit: number }
  | { type: 'estate_ilit_cancel' }
  | { type: 'estate_flp' }
  | { type: 'estate_crt'; amount: number }

export const ESTATE_TYPES = ['estate_dynasty', 'estate_grat', 'estate_ilit', 'estate_ilit_cancel', 'estate_flp', 'estate_crt']

export function estateAction(s: GameState, a: EstateAction): Outcome | null {
  switch (a.type) {
    case 'estate_dynasty':
      return fundDynasty(s, a.amount)
    case 'estate_grat':
      return startGrat(s, a.businessId, a.amount)
    case 'estate_ilit':
      return buyIlit(s, a.benefit)
    case 'estate_ilit_cancel':
      return cancelIlit(s)
    case 'estate_flp':
      return formFlp(s)
    case 'estate_crt':
      return giveCrt(s, a.amount)
  }
}

/** What carries on to the heir: the dynasty trust keeps going and now pays them. Everything else ends with you. */
export function inheritEstate(prev: GameState): EstateTools | undefined {
  const d = prev.estateTools?.dynasty
  if (!d) return undefined
  return { grats: [], passed: 0, dynasty: { ...d, inherited: true } }
}

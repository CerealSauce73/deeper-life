// Gifts for the people in your life: flowers to houses. Bigger gifts mean more, but each extra zero counts for less.

import { loveLanguage } from './bonds'
import { kidLife } from './family'
import { giftTax } from './heirs'
import { LUXURY, salesTerms } from './luxury'
import { propertyTitle } from './realestate'
import type { GameState, Outcome, Relative } from './types'
import { clamp, fmtMoney } from './util'

export type GiftKind = 'store' | 'boutique' | 'item' | 'property' | 'cash'

/** Things you can just go buy and hand over. */
export const STORE_GIFTS = {
  flowers: { label: 'Flowers', cost: 90, minAge: 0 },
  book: { label: 'A book you think they would love', cost: 30, minAge: 4 },
  toy: { label: 'The toy everyone wants', cost: 150, minAge: 0, maxAge: 12 },
  dinner: { label: 'Dinner at a great restaurant', cost: 350, minAge: 12 },
  concert: { label: 'Concert tickets', cost: 500, minAge: 12 },
  sneakers: { label: 'Limited sneakers', cost: 900, minAge: 8 },
  spa: { label: 'A spa weekend', cost: 2_500, minAge: 18 },
  phone: { label: 'The newest phone', cost: 1_200, minAge: 10 },
  laptop: { label: 'A new laptop', cost: 2_500, minAge: 10 },
  handbag: { label: 'A designer handbag', cost: 6_000, minAge: 16 },
  courtside: { label: 'Courtside seats for the season', cost: 60_000, minAge: 8 },
  trip: { label: 'A trip for two to Paris', cost: 18_000, minAge: 16 },
  tuition: { label: 'A year of their tuition', cost: 65_000, minAge: 17 },
  wedding: { label: 'Paying for their wedding', cost: 150_000, minAge: 18 },
} as const
export type StoreGift = keyof typeof STORE_GIFTS

export const CASH_GIFTS = [1_000, 10_000, 100_000, 1_000_000, 10_000_000, 100_000_000]

/** Under this a year, no gift tax paperwork at all (the 2025 annual exclusion). */
export const ANNUAL_EXCLUSION = 19_000

export type GiftChoice =
  | { kind: 'store'; id: StoreGift }
  /** Bought new at the boutique or dealer and given straight away. */
  | { kind: 'boutique'; id: string }
  /** Something you already own. */
  | { kind: 'item'; id: string }
  | { kind: 'property'; id: string }
  | { kind: 'cash'; amount: number }

/** Jewelry, watches, cars and bottles you can buy for someone on the spot. */
export const boutiqueGifts = () =>
  Object.entries(LUXURY)
    .filter(([k, d]) => ['jewelry', 'watch', 'car', 'wine'].includes(d.category) && salesTerms(k).dealer && !salesTerms(k).exclusive)
    .sort(([, a], [, b]) => a.price - b.price)

const tooYoungFor = (p: Relative, category: string) => (category === 'car' && p.age < 16) || (category === 'wine' && p.age < 21)

/** What the gift is called and what it's worth. */
export function giftOf(s: GameState, p: Relative, g: GiftChoice): { name: string; value: number; cost: number; problem: string | null } {
  switch (g.kind) {
    case 'store': {
      const d = STORE_GIFTS[g.id]
      const young = p.age < d.minAge || ('maxAge' in d && p.age > d.maxAge)
      return { name: d.label.replace(/^A |^An |^The /, (m) => m.toLowerCase()), value: d.cost, cost: d.cost, problem: young ? "That doesn't suit them." : null }
    }
    case 'boutique': {
      const d = LUXURY[g.id]
      if (!d) return { name: '', value: 0, cost: 0, problem: 'Pick a gift.' }
      return { name: `a ${aName(d.make, d.name)}`, value: d.price, cost: d.price, problem: tooYoungFor(p, d.category) ? "They're too young for that." : null }
    }
    case 'item': {
      const i = s.lifestyle.items.find((x) => x.id === g.id)
      if (!i) return { name: '', value: 0, cost: 0, problem: 'You no longer own that.' }
      const loan = s.loans.some((l) => l.itemId === i.id)
      return { name: `your ${i.name}`, value: i.value, cost: 0, problem: loan ? 'Pay off its loan first.' : tooYoungFor(p, i.category) ? "They're too young for that." : null }
    }
    case 'property': {
      const q = s.properties.find((x) => x.id === g.id)
      if (!q) return { name: '', value: 0, cost: 0, problem: 'You no longer own that.' }
      const problem =
        q.use === 'residence'
          ? 'You live there. Move out first.'
          : q.use === 'construction'
            ? "It isn't finished."
            : q.partner
              ? 'You own it with a partner.'
              : s.loans.some((l) => l.propertyId === q.id)
                ? 'Pay off the mortgage first.'
                : p.age < 18
                  ? 'Put it in a trust for kids instead; they need to be 18.'
                  : null
      return { name: `the ${propertyTitle(q).toLowerCase()} at ${q.address}`, value: q.value, cost: 0, problem }
    }
    case 'cash':
      return { name: fmtMoney(g.amount), value: g.amount, cost: g.amount, problem: CASH_GIFTS.includes(g.amount) ? null : 'Pick an amount.' }
  }
}

const aName = (make: string, name: string) => (name.toLowerCase().startsWith(make.toLowerCase()) ? name : `${make} ${name}`)

/** Spouses can give each other anything tax-free; for everyone else, gifts past the yearly exclusion use up your lifetime exemption. */
export const giftTaxOn = (s: GameState, p: Relative, value: number) => (p.relation === 'spouse' ? 0 : giftTax(s, Math.max(0, value - ANNUAL_EXCLUSION)))

/** How much closer a gift brings you. */
export function giftCloseness(p: Relative, value: number) {
  const base = 3 + 3.2 * Math.log10(Math.max(10, value) / 50)
  const loves = loveLanguage(p) === 'gifts' ? 1.6 : 1
  return Math.round(clamp(base * loves, 1, 40))
}

export function giftProblem(s: GameState, p: Relative | undefined, g: GiftChoice): string | null {
  if (!p || !p.alive) return 'Pick someone.'
  if (p.blocked) return 'They blocked you.'
  if (s.character.age < 6) return "You're too young."
  const x = giftOf(s, p, g)
  if (x.problem) return x.problem
  const total = x.cost + giftTaxOn(s, p, x.value)
  if (s.money < total) return `Needs ${fmtMoney(total)}.`
  return null
}

export function giveGift(s: GameState, personId: string, g: GiftChoice): Outcome | null {
  const p = s.family.find((r) => r.id === personId)
  if (giftProblem(s, p, g) || !p) return null
  const x = giftOf(s, p, g)
  const tax = giftTaxOn(s, p, x.value)
  const gain = giftCloseness(p, x.value)
  const kid = p.relation === 'child' && p.age < 18
  const big = x.value >= 50_000
  const reaction =
    p.relation === 'enemy'
      ? "They took it, but they're still suspicious."
      : x.value >= 1_000_000
        ? 'They were speechless.'
        : big
          ? 'They could hardly believe it.'
          : x.value >= 1_000
            ? 'They loved it.'
            : 'It made their day.'
  return {
    text: `You gave ${p.firstName} ${x.name}. ${reaction}${tax ? ` Gift tax past your lifetime exemption: ${fmtMoney(tax)}.` : ''}${kid && big ? ' It might spoil them a little.' : ''}`,
    tone: 'good',
    money: -x.cost - tax,
    stats: { happiness: x.value >= 10_000 ? 3 : 1 },
    closenessById: { [p.id]: p.relation === 'enemy' ? Math.round(gain / 2) : gain },
    apply: (st) => {
      const r = st.family.find((y) => y.id === personId)
      if (r) {
        r.gifts = [...(r.gifts ?? []), { name: x.name, value: x.value, age: st.character.age }].slice(-12)
        if (kid && big) r.kid = { ...kidLife(r), spoiled: clamp(kidLife(r).spoiled + Math.min(15, Math.round(Math.log10(x.value / 10_000) * 5))) }
      }
      if (p.relation !== 'spouse' && x.value > ANNUAL_EXCLUSION) st.giftsGiven = (st.giftsGiven ?? 0) + x.value - ANNUAL_EXCLUSION
      if (g.kind === 'item') st.lifestyle.items = st.lifestyle.items.filter((i) => i.id !== g.id)
      if (g.kind === 'property') st.properties = st.properties.filter((q) => q.id !== g.id)
    },
  }
}

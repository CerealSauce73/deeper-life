import { myShare, propertyLoans } from './realestate'
import type { Rng } from './rng'
import type { GameState, Outcome, Property } from './types'
import { addLog, annuityPayment, fmtMoney, newId } from './util'

/** Filing, an operating agreement and a registered agent. */
export const LLC_SETUP = 2_500
/** State fees, a registered agent and a separate tax return every year. */
export const LLC_YEARLY = 1_500
/** Deeding a property you already own over to the LLC: title work and recording. */
const TRANSFER = 0.005
/** Insurance pays the first part of any claim. */
export const INSURANCE_LIMIT = 1_000_000
/** Most an outside investor can own of one property's LLC. */
export const MAX_OUTSIDE = 0.49
/** Investors pay a little under value for a minority stake they can't control. */
const MINORITY_DISCOUNT = 0.97

const SUFFIX = ['Holdings', 'Property', 'Partners', 'Investments', 'Realty']

export const inLlc = (p: Property) => !!p.llc

/** What it costs to put a property you own into its own LLC. */
export const llcCost = (p: Property) => LLC_SETUP + Math.max(1_000, Math.round(p.value * TRANSFER))

export function llcProblem(s: GameState, p: Property | undefined): string | null {
  if (!p) return 'Not yours'
  if (p.llc) return 'Already in an LLC'
  if (p.use === 'residence') return 'Keep your own home in your name'
  if (s.character.age < 18) return 'You need to be 18'
  if (s.money < llcCost(p)) return `Need ${fmtMoney(llcCost(p))}`
  return null
}

function llcName(p: Property, i: number) {
  const street = p.address.replace(/^\d+\s+/, '').replace(/,.*$/, '')
  return `${street} ${SUFFIX[i % SUFFIX.length]} LLC`
}

/** Puts one property into its own LLC, the way developers hold every building. */
export function formLlc(s: GameState, id: string): Outcome | null {
  const p = s.properties.find((x) => x.id === id)
  if (llcProblem(s, p)) return null
  const name = llcName(p!, s.properties.filter(inLlc).length)
  const cost = llcCost(p!)
  return {
    text: `You formed ${name} and deeded ${p!.address} into it for ${fmtMoney(cost)}. If the building is ever sued, only the building is at risk.`,
    tone: 'good',
    money: -cost,
    apply: (g) => {
      g.properties.find((x) => x.id === id)!.llc = { name, formed: g.character.age }
    },
  }
}

/** Puts every property except your home into its own LLC. */
export function formAllLlcs(s: GameState): Outcome | null {
  const todo = s.properties.filter((p) => !llcProblem({ ...s, money: Infinity }, p))
  const cost = todo.reduce((sum, p) => sum + llcCost(p), 0)
  if (!todo.length || s.money < cost) return null
  return {
    text: `You put ${todo.length} propert${todo.length === 1 ? 'y' : 'ies'} into ${todo.length === 1 ? 'its own LLC' : 'their own LLCs'} for ${fmtMoney(cost)}.`,
    tone: 'good',
    money: -cost,
    apply: (g) => {
      let n = g.properties.filter(inLlc).length
      for (const p of todo) g.properties.find((x) => x.id === p.id)!.llc = { name: llcName(p, n++), formed: g.character.age }
    },
  }
}

/** Selling a stake in the LLC raises cash without selling the building. */
export const stakePrice = (p: Property, share: number) => Math.round((p.value * share * MINORITY_DISCOUNT) / 1000) * 1000

export function stakeProblem(p: Property | undefined, share: number): string | null {
  if (!p?.llc) return 'Put it in an LLC first'
  if (p.build) return 'Wait until it is built'
  if (p.partner?.kind === 'joint_venture') return 'A joint venture partner already owns half'
  if ((p.partner?.share ?? 0) + share > MAX_OUTSIDE + 1e-9) return `Investors can own at most ${Math.round(MAX_OUTSIDE * 100)}%`
  return null
}

const INVESTORS = ['Greystone Capital', 'Northbridge Realty Fund', 'Calder Family Office', 'Summit Pension Trust', 'Bayline Partners', 'Ironwood Capital']

export function sellStake(s: GameState, rng: Rng, id: string, share: number): Outcome | null {
  const p = s.properties.find((x) => x.id === id)
  if (stakeProblem(p, share)) return null
  const price = stakePrice(p!, share)
  const name = p!.partner?.name ?? rng.pick(INVESTORS)
  return {
    text: `${name} bought ${Math.round(share * 100)}% of ${p!.llc!.name} for ${fmtMoney(price)}. They now get ${Math.round(((p!.partner?.share ?? 0) + share) * 100)}% of its rent and of any sale.`,
    tone: 'good',
    money: price,
    apply: (g) => {
      const q = g.properties.find((x) => x.id === id)!
      q.partner = q.partner ? { ...q.partner, share: q.partner.share + share, invested: q.partner.invested + price } : { name, kind: 'investor', share, invested: price }
    },
  }
}

/** Yearly LLC fees for everything you hold this way. */
export const llcFees = (s: GameState) => s.properties.filter(inLlc).length * LLC_YEARLY

/** The money you could lose if a building is sued beyond its insurance. */
export function exposure(s: GameState, p: Property) {
  return p.llc ? Math.max(0, Math.round(p.value * myShare(p)) - propertyLoans(s, p.id).reduce((sum, l) => sum + l.balance, 0)) : Infinity
}

/**
 * Now and then a tenant or visitor gets hurt and sues. Insurance pays the first million. Past that,
 * a building in your own name puts all your money at risk; one in an LLC only puts that building at risk.
 */
export function liabilityTick(s: GameState, rng: Rng) {
  for (const p of [...s.properties]) {
    if (p.use !== 'rental' || p.kind === 'land') continue
    const chance = Math.min(0.04, 0.008 + 0.0002 * p.units + (p.condition < 40 ? 0.015 : 0))
    if (!rng.chance(chance)) continue
    const roll = rng.next()
    const claim = Math.round((roll < 0.7 ? rng.int(50_000, 500_000) : roll < 0.95 ? rng.int(500_000, 3_000_000) : rng.int(3_000_000, 15_000_000)) / 1000) * 1000
    const what = rng.pick(['A tenant slipped on the stairs', 'A fire spread from one unit', 'A visitor was hurt in the parking lot', 'A balcony railing gave way', 'Mold made a family sick'])
    const excess = Math.max(0, claim - INSURANCE_LIMIT)
    if (!excess) {
      addLog(s, `${what} at ${p.address}. They sued for ${fmtMoney(claim)}, and your insurance paid it.`, 'neutral')
      continue
    }
    if (!p.llc) {
      s.money -= excess
      addLog(s, `${what} at ${p.address}. The court awarded ${fmtMoney(claim)}. Insurance paid ${fmtMoney(INSURANCE_LIMIT)} and you owe the other ${fmtMoney(excess)} personally, because the building is in your own name.`, 'bad')
      continue
    }
    const equity = exposure(s, p)
    if (excess >= equity) {
      s.loans = s.loans.filter((l) => l.propertyId !== p.id)
      s.properties = s.properties.filter((q) => q.id !== p.id)
      addLog(s, `${what} at ${p.address}. The court awarded ${fmtMoney(claim)}, more than ${p.llc.name} could pay. The LLC went bankrupt and you lost the building, but nothing else.`, 'bad')
    } else {
      // The LLC borrows against the building to pay; your own cash is untouched.
      s.loans.push({ id: newId(s, 'loan'), kind: 'mortgage', propertyId: p.id, balance: excess, rate: 0.075, payment: annuityPayment(excess, 0.075, 10) })
      addLog(s, `${what} at ${p.address}. The court awarded ${fmtMoney(claim)}. Insurance paid ${fmtMoney(INSURANCE_LIMIT)}, and ${p.llc.name} borrowed the other ${fmtMoney(excess)} against the building.`, 'bad')
    }
  }
}

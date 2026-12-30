// Local shops, chains and franchises: what makes a corner coffee shop different from a chain of five hundred,
// and both different from a franchise of someone else's brand.
//
// - A local shop (one to three locations, your own name) lives on its regulars. You can work the counter
//   yourself, own your building or rent it (and live with the landlord's rent hikes), and charge more for a
//   neighborhood favorite. A chain store moving in nearby hurts less when the regulars are loyal. New shops
//   take a while to find their crowd.
// - A chain (four or more locations) trades that charm for a brand: buying power, national ads that cost less
//   per store, and new stores that open busy because people know the name. Past ten stores with a good name you
//   can franchise the concept: other people pay to open your stores, and you collect fees and royalties.
// - A franchisee runs someone else's brand: known from day one and quick to get going, but the brand sets the
//   menu, the prices, the suppliers and the ads, takes a cut of every sale, and inspects you.

import { BUSINESSES, payDamages } from './business'
import { demandSwing } from './economy'
import { cityOf } from './places'
import type { Rng } from './rng'
import type { Business, BusinessType, GameState, Outcome } from './types'
import type { CostLines } from './accounting'
import { addLog, clamp, fmtMoney } from './util'
import { syncRegions } from './hq'

export const SHOP_TYPES: BusinessType[] = ['food_truck', 'coffee_shop', 'restaurant', 'bar', 'retail_store', 'salon', 'gym', 'franchise']
export const isShop = (b: Business) => SHOP_TYPES.includes(b.type)
/** A shop stays local up to three locations under your own name. */
export const LOCAL_MAX = 3

export interface Brand {
  name: string
  /** Royalty on every sale. */
  royalty: number
  /** Ad fund on every sale: the brand runs the ads. */
  adFund: number
  /** Paid to the brand for each unit you open. */
  fee: number
  /** How customers see the brand. Yours follows it. */
  rep: number
  blurb: string
}

/** Made-up brands you can buy into. Big Burger is its own business type; the rest are franchise options of a regular shop. */
export const BRANDS: Partial<Record<BusinessType, Brand>> = {
  franchise: {
    name: 'Big Burger',
    royalty: 0.06,
    adFund: 0.04,
    fee: 45_000,
    rep: 65,
    blurb: 'Fast-food burgers in 40 countries.',
  },
  coffee_shop: {
    name: 'Daily Grind Coffee',
    royalty: 0.06,
    adFund: 0.04,
    fee: 35_000,
    rep: 62,
    blurb: 'Drive-thru coffee in 30 states.',
  },
  restaurant: {
    name: 'Copper Kettle Grill',
    royalty: 0.05,
    adFund: 0.03,
    fee: 50_000,
    rep: 60,
    blurb: 'A sit-down grill chain in suburban malls.',
  },
  retail_store: {
    name: 'QuickStop Market',
    royalty: 0.05,
    adFund: 0.02,
    fee: 40_000,
    rep: 58,
    blurb: 'Convenience stores open late.',
  },
  salon: {
    name: 'Shear Studio',
    royalty: 0.06,
    adFund: 0.03,
    fee: 30_000,
    rep: 60,
    blurb: 'Walk-in haircuts at fixed prices.',
  },
  gym: {
    name: 'IronWorks Fitness',
    royalty: 0.07,
    adFund: 0.02,
    fee: 40_000,
    rep: 62,
    blurb: 'Cheap memberships, open 24/7.',
  },
}
/** Types you can open as a franchise of a brand instead of on your own. */
export const brandFor = (type: BusinessType) => (type === 'franchise' ? undefined : BRANDS[type])
/** What it costs to open the first unit as a franchisee: the brand's spec build-out plus its fee. */
export const franchiseStartup = (type: BusinessType) => Math.round(BUSINESSES[type].startup * 1.15 + (BRANDS[type]?.fee ?? 0))

export type Royalty = 0.04 | 0.06 | 0.08
export type Support = 'light' | 'standard' | 'strong'
export const ROYALTIES: { value: Royalty; label: string }[] = [
  { value: 0.04, label: '4%: easy to sell, less for you' },
  { value: 0.06, label: '6%: the usual' },
  { value: 0.08, label: '8%: more per store, fewer sign up' },
]
export const SUPPORT: Record<Support, { label: string; cost: number; quality: number; blurb: string }> = {
  light: {
    label: 'Light',
    cost: 0.006,
    quality: 45,
    blurb: 'A manual and a hotline. Cheap, and some franchisees cut corners.',
  },
  standard: {
    label: 'Standard',
    cost: 0.012,
    quality: 60,
    blurb: 'Training, field visits twice a year, a shared supply deal.',
  },
  strong: {
    label: 'Strong',
    cost: 0.022,
    quality: 74,
    blurb: 'Coaches in every region, mystery shoppers, a training school.',
  },
}
export const FRANCHISE_SETUP = 250_000

export interface Franchising {
  since: number
  /** Stores other people own and run under your name. */
  units: number
  royalty: Royalty
  support: Support
  /** 0-100: how well franchisees run your stores. */
  quality: number
  last?: {
    royalties: number
    fees: number
    support: number
    opened: number
    closed: number
  }
}

export interface Shop {
  /** 0-100: loyal regulars. The heart of a local shop. */
  regulars: number
  /** You work the counter yourself. */
  floor?: boolean
  /** Locations in buildings you own, and what you paid for them. */
  owned?: number
  ownedCost?: number
  /** Rent hikes so far on leased locations, as a multiplier. */
  rentHike?: number
  /** Years left on the current lease. */
  lease?: number
  /** Locations opened since the last Age Up: they're still finding customers. */
  opened?: number
  /** You're a franchisee of this brand (a regular shop type opened as a franchise). */
  brand?: BusinessType
  /** Failed brand inspections in a row. */
  strikes?: number
  /** Chains you've seen move in nearby. */
  seen?: string[]
  /** Age of the last "best in town" award. */
  award?: number
  /** Logged once when the business became a chain. */
  chain?: boolean
  /** You franchise your own concept. */
  fr?: Franchising
}

export type Stage = 'local' | 'chain' | 'franchisee'

export const brandOf = (b: Business): Brand | undefined => (b.type === 'franchise' ? BRANDS.franchise : b.shop?.brand ? BRANDS[b.shop.brand] : undefined)
export const isFranchisee = (b: Business) => !!brandOf(b)
export function stageOf(b: Business): Stage {
  if (isFranchisee(b)) return 'franchisee'
  return b.locations <= LOCAL_MAX ? 'local' : 'chain'
}
export const shopTabLabel = (b: Business) => (stageOf(b) === 'local' ? 'Local shop' : stageOf(b) === 'chain' ? 'Chain & franchising' : 'Franchise rules')
export const shopOf = (b: Business): Shop =>
  (b.shop ??= {
    regulars: stageOf(b) === 'local' ? 35 : 40,
    chain: stageOf(b) === 'chain',
    lease: 5,
    rentHike: 1,
  })

/** Stores in the whole system: your own plus franchised ones. */
export const systemSize = (b: Business) => b.locations + (b.shop?.fr?.units ?? 0)

const chainRivals = (b: Business) => (b.ops?.rivals ?? []).filter((r) => r.companyId)

/** What share of a year's sales new locations make while they find their customers. */
export function rampRate(b: Business): number {
  const st = stageOf(b)
  if (st === 'franchisee') return 0.9
  if (st === 'local') return 0.55
  return Math.min(0.9, 0.6 + b.reputation / 250)
}

/** Building price for one location: about 14 years of rent. */
export const buildingPrice = (b: Business) => Math.round(BUSINESSES[b.type].rent * 14 * (b.ops?.prime ? 1.3 : 1))

// ---------- The year ----------

/** Revenue multiplier for the year: regulars and charm for a local shop, the brand for a chain or franchise. */
export function shopLift(b: Business): number {
  if (!isShop(b)) return 1
  const sh = shopOf(b)
  const st = stageOf(b)
  let m = 1
  if (st === 'local') {
    m *= 1 + (sh.regulars - 35) / 250
    // People pay more for a local favorite: premium prices lose fewer customers.
    if (b.price === 'premium') m *= 1 + 0.08 * (sh.regulars / 100)
    // Chain stores nearby take the drive-by customers; regulars stay.
    m *= 1 - 0.02 * Math.min(3, chainRivals(b).length) * (1 - sh.regulars / 100)
    if (sh.floor) m *= 1.02
  } else if (st === 'chain') {
    // People know the name: more walk-ins at every store, more the bigger the chain.
    m *= 1 + Math.min(0.1, Math.log10(systemSize(b) / LOCAL_MAX) * 0.05)
  } else {
    // The brand's national ads and app bring people in.
    m *= 1.05
  }
  const opened = Math.min(b.locations, sh.opened ?? 0)
  if (opened > 0) m *= 1 - (opened / b.locations) * (1 - rampRate(b))
  return m
}

/** Shop costs: owner shifts, owned buildings, rent hikes, a franchisee's fees, a franchisor's income. */
export function shopCosts(s: GameState, b: Business, rng: Rng, lines: CostLines) {
  if (!isShop(b)) return
  const sh = shopOf(b)
  const def = BUSINESSES[b.type]
  const st = stageOf(b)
  // You cover about one employee's shifts.
  if (sh.floor && st === 'local') lines.wages = Math.max(0, lines.wages - def.wage)
  const owned = Math.min(b.locations, sh.owned ?? 0)
  if (lines.rent > 0) {
    const leased = (b.locations - owned) / b.locations
    const storeRent = Math.min(lines.rent, def.rent * b.locations * (b.ops?.prime ? 1.3 : 1))
    const cut = storeRent * (1 - leased) + storeRent * leased * (1 - (sh.rentHike ?? 1))
    lines.rent = Math.max(0, Math.round(lines.rent - cut))
  }
  if (owned && sh.ownedCost) {
    // Property tax, insurance and the roof: about 2.5% of what the building cost.
    const upkeep = Math.round(sh.ownedCost * 0.025)
    lines.rent += upkeep
    ;(b.period.vendors ??= []).push({
      line: 'rent',
      label: 'Property tax and upkeep on buildings you own',
      value: upkeep,
    })
  }
  const brand = brandOf(b)
  if (brand) {
    lines.royalties = Math.round(lines.revenue * brand.royalty)
    lines.marketing = Math.round(lines.revenue * brand.adFund)
  }
  if (sh.fr) franchisorYear(s, b, rng, sh.fr, lines)
}

function franchisorYear(s: GameState, b: Business, rng: Rng, fr: Franchising, lines: CostLines) {
  const def = BUSINESSES[b.type]
  const sup = SUPPORT[fr.support]
  const royAdj = fr.royalty === 0.04 ? 0.06 : fr.royalty === 0.08 ? -0.06 : 0
  const supAdj = fr.support === 'strong' ? 0.02 : fr.support === 'light' ? -0.01 : 0
  const pull = 0.04 + (b.reputation - 60) / 400 + (fr.quality - 55) / 600 + royAdj + supAdj + demandSwing(s) * 0.5
  const opened = Math.max(0, Math.round((Math.max(0, (b.reputation - 55) / 4) + fr.units * clamp(pull, 0, 0.22)) * rng.float(0.7, 1.2)))
  const closed = Math.min(fr.units, Math.round(fr.units * Math.max(0.01, 0.03 + (50 - fr.quality) / 1000 + Math.max(0, -demandSwing(s)) * 0.3)))
  const before = fr.units
  fr.units = Math.max(0, fr.units + opened - closed)
  // Franchisees run the stores as well as the help you give them; growing too fast stretches it.
  const stretch = before ? (opened / before) * 20 : 0
  fr.quality = clamp(Math.round(fr.quality + (sup.quality + (b.execs.lead?.skill ?? 40) / 10 - 4 - stretch - fr.quality) * 0.3))
  const unitSales = def.revenue * (0.55 + (b.reputation / 100) * 0.7)
  const avgUnits = (before + fr.units) / 2
  const royalties = Math.round(avgUnits * unitSales * fr.royalty)
  const fees = Math.round(opened * Math.min(50_000, Math.max(25_000, def.startup * 0.25)))
  const support = Math.round(avgUnits * unitSales * sup.cost + 150_000)
  lines.revenue += royalties + fees
  lines.wages += support
  const v = (b.period.vendors ??= [])
  if (royalties)
    v.push({
      line: 'revenue',
      label: `Royalties from ${Math.round(avgUnits).toLocaleString('en-US')} franchised stores`,
      value: royalties,
    })
  if (fees)
    v.push({
      line: 'revenue',
      label: `Franchise fees from ${opened} new stores`,
      value: fees,
    })
  v.push({
    line: 'wages',
    label: 'Franchise support: trainers and field consultants',
    value: support,
  })
  fr.last = { royalties, fees, support, opened, closed }
  // How franchisees run your name is your name.
  const share = fr.units / Math.max(1, systemSize(b))
  b.reputation = clamp(b.reputation + ((fr.quality - 55) / 25) * share)
  if (opened || closed)
    addLog(s, `${b.name}: franchisees opened ${opened} store${opened === 1 ? '' : 's'}${closed ? ` and closed ${closed}` : ''}. ${fr.units.toLocaleString('en-US')} franchised stores now.`, 'neutral')
  if (fr.royalty === 0.08 && fr.support === 'light' && fr.quality < 45 && fr.units >= 20 && rng.chance(0.15)) {
    addLog(s, `${b.name}'s franchisees sued as a group: high royalties for almost no help. ${payDamages(s, b, royalties * 0.3)}`, 'bad')
  }
}

/** Regulars, landlords, awards, chains moving in, brand inspections. Runs after the year's numbers. */
export function shopTick(s: GameState, b: Business, rng: Rng) {
  if (!isShop(b) || !s.businesses.includes(b)) return
  const sh = shopOf(b)
  const st = stageOf(b)
  const o = b.ops
  const sat = o?.satisfaction ?? 55
  sh.opened = 0
  if (st !== 'local' && sh.floor) {
    sh.floor = false
    addLog(s, `With ${b.locations} locations, you can't work the counter at ${b.name} anymore. Managers run the shops now.`, 'neutral')
  }
  if (sh.floor && (s.job || !b.ceo)) {
    sh.floor = false
    addLog(s, `You stopped working shifts at ${b.name}: you don't have the time.`, 'neutral')
  }
  if (sh.floor) s.stats.happiness = clamp(s.stats.happiness - 1)

  // Regulars come for you, the coffee and the people behind the counter, and take years to build.
  const years = Math.min(10, s.character.age - b.founded)
  const target =
    st === 'local' ? 30 + (sat - 55) * 0.6 + (sh.floor ? 15 : 0) + (o?.quality === 'top' ? 5 : o?.quality === 'cheap' ? -6 : 0) + (b.reputation - 50) / 5 + years : 30 + (b.reputation - 50) / 3
  sh.regulars = clamp(Math.round(sh.regulars + (target - sh.regulars) * 0.3 + rng.int(-2, 2)))

  if (st === 'chain' && !sh.chain) {
    sh.chain = true
    addLog(s, `${b.name} is a chain now. You lose some of the corner-shop charm, but you buy cheaper, your ads go further and new stores open busier.`, 'neutral')
  }
  if (st === 'local' && sh.chain) sh.chain = false

  // The landlord: every five years the lease comes up.
  const leased = b.locations - Math.min(b.locations, sh.owned ?? 0)
  if (leased > 0 && st !== 'franchisee') {
    sh.lease = (sh.lease ?? 5) - 1
    if (sh.lease <= 0) {
      sh.lease = 5
      const hike = rng.float(0.03, 0.22) + Math.max(0, demandSwing(s)) * 0.5 + (b.ops?.prime ? 0.05 : 0)
      sh.rentHike = Math.round((sh.rentHike ?? 1) * (1 + hike) * 100) / 100
      if (st === 'local')
        addLog(s, `The landlord raised the rent at ${b.name} by ${Math.round(hike * 100)}% on the new five-year lease. Owning your building would end this.`, hike > 0.12 ? 'bad' : 'neutral')
    }
  }

  if (st === 'local') {
    // A chain moving in nearby.
    for (const r of chainRivals(b)) {
      if ((sh.seen ??= []).includes(r.name)) continue
      sh.seen.push(r.name)
      addLog(
        s,
        sh.regulars >= 60
          ? `${r.name} opened down the street from ${b.name}. Your regulars barely noticed.`
          : `${r.name} opened down the street from ${b.name} and took some of your walk-ins. Loyal regulars are the defense.`,
        sh.regulars >= 60 ? 'good' : 'bad',
      )
    }
    if (sh.regulars >= 80 && b.reputation >= 70 && (sh.award === undefined || s.character.age - sh.award >= 3) && rng.chance(0.35)) {
      sh.award = s.character.age
      b.reputation = clamp(b.reputation + 3)
      s.stats.happiness = clamp(s.stats.happiness + 4)
      addLog(s, `${b.name} was voted the best ${BUSINESSES[b.type].name.toLowerCase()} in ${cityOf(s).name} by the local paper.`, 'good')
    }
  }

  const brand = brandOf(b)
  if (brand) {
    // The brand sets the menu, the prices, the suppliers and the ads.
    b.price = 'standard'
    b.marketing = 'some'
    if (o) o.quality = 'standard'
    if (b.shop?.brand && b.model) delete b.model.lever
    // Customers judge the brand more than your store.
    b.reputation = clamp(Math.round(b.reputation + (brand.rep - b.reputation) * 0.3))
    if (sat < 45) {
      sh.strikes = (sh.strikes ?? 0) + 1
      if (sh.strikes >= 3) {
        const fine = Math.round(b.lastYear.revenue * 0.05)
        sh.strikes = 0
        b.reputation = clamp(b.reputation - 8)
        addLog(s, `${brand.name} put ${b.name} in default after three failed inspections and charged a penalty. ${payDamages(s, b, fine)}`, 'bad')
      } else addLog(s, `${brand.name}'s inspector failed ${b.name}: slow service and dirty stores. ${3 - sh.strikes} more and you're in default.`, 'bad')
    } else if (sat >= 55) sh.strikes = 0
  }
}

/** Running a local shop yourself takes time out of the rest of your life. */
export const floorLoad = (s: GameState) => s.businesses.filter((b) => b.shop?.floor).length * 6

// ---------- Actions ----------

export type ShopAction =
  | { type: 'shop_floor'; businessId: string; on: boolean }
  | { type: 'shop_buy_building'; businessId: string }
  | { type: 'shop_sell_building'; businessId: string }
  | { type: 'shop_franchise'; businessId: string }
  | {
      type: 'shop_terms'
      businessId: string
      royalty?: Royalty
      support?: Support
    }
  | { type: 'shop_refranchise'; businessId: string; share: number }
  | { type: 'shop_leave_brand'; businessId: string }
export const SHOP_ACTIONS = ['shop_floor', 'shop_buy_building', 'shop_sell_building', 'shop_franchise', 'shop_terms', 'shop_refranchise', 'shop_leave_brand']

export function franchiseProblem(b: Business): string | null {
  if (!isShop(b) || isFranchisee(b)) return "A franchisee can't franchise someone else's brand"
  if (b.shop?.fr) return 'Already franchising'
  if (b.locations < 10) return 'Needs 10 of your own stores first, to prove the concept'
  if (b.reputation < 60) return 'Needs a reputation of 60+: nobody buys into an unknown name'
  if (b.history.slice(-3).filter((p) => p > 0).length < 3) return 'Needs three profitable years in a row'
  if (b.cash < FRANCHISE_SETUP) return `Needs ${fmtMoney(FRANCHISE_SETUP)} in the business for lawyers, the disclosure document and a training center`
  return null
}

export const refranchisePrice = (b: Business) => Math.round(BUSINESSES[b.type].expand * 1.2)
export const REFRANCHISE_SHARES = [0.1, 0.25, 0.5]
export const leaveBrandCost = (b: Business) => {
  const brand = brandOf(b)
  // Buying out the rest of the contract (about two years of royalties) and taking the brand's look out of every store.
  return Math.round(Math.max(BUSINESSES[b.type].startup * 0.3, b.lastYear.revenue * (brand?.royalty ?? 0.06) * 2) + BUSINESSES[b.type].startup * 0.2 * b.locations)
}

export function shopAction(s: GameState, a: ShopAction): Outcome | null {
  const b = s.businesses.find((x) => x.id === a.businessId)
  if (!b || !b.ceo || !isShop(b)) return null
  const id = b.id
  const get = (g: GameState) => {
    const x = g.businesses.find((y) => y.id === id)!
    return { x, sh: shopOf(x) }
  }
  const st = stageOf(b)
  const sh = b.shop
  switch (a.type) {
    case 'shop_floor': {
      if (a.on && (st !== 'local' || s.job)) return null
      if (!!sh?.floor === a.on) return null
      return {
        text: a.on
          ? `You're behind the counter at ${b.name} most days now. Regulars love seeing the owner, and you save a wage, but it's long hours.`
          : `You stepped back from working shifts at ${b.name}.`,
        tone: 'neutral',
        apply: (g) => void (get(g).sh.floor = a.on),
      }
    }
    case 'shop_buy_building': {
      const owned = sh?.owned ?? 0
      if (st === 'franchisee' || owned >= b.locations || b.locations > LOCAL_MAX) return null
      const price = buildingPrice(b)
      if (b.cash < price) return null
      return {
        text: `${b.name} bought the building it's in for ${fmtMoney(price)}. No more landlord.`,
        tone: 'good',
        apply: (g) => {
          const { x, sh: y } = get(g)
          x.cash -= price
          x.period.capex += price
          y.owned = (y.owned ?? 0) + 1
          y.ownedCost = (y.ownedCost ?? 0) + price
          x.equipment += price
        },
      }
    }
    case 'shop_sell_building': {
      const owned = sh?.owned ?? 0
      if (!owned || !sh?.ownedCost) return null
      const each = sh.ownedCost / owned
      const price = Math.round(each * 1.1)
      return {
        text: `${b.name} sold a building and leased it back for ${fmtMoney(price)}. Rent starts again.`,
        tone: 'neutral',
        apply: (g) => {
          const { x, sh: y } = get(g)
          x.cash += price
          x.equipment = Math.max(0, x.equipment - Math.round(each))
          y.owned = owned - 1
          y.ownedCost = Math.round((y.ownedCost ?? 0) - each)
        },
      }
    }
    case 'shop_franchise': {
      if (franchiseProblem(b)) return null
      return {
        text: `${b.name} started franchising: a disclosure document, an operations manual and a training center for ${fmtMoney(FRANCHISE_SETUP)}. Now other people can pay to open your stores.`,
        tone: 'good',
        apply: (g) => {
          const { x, sh: y } = get(g)
          x.cash -= FRANCHISE_SETUP
          y.fr = {
            since: g.character.age,
            units: 0,
            royalty: 0.06,
            support: 'standard',
            quality: 60,
          }
        },
      }
    }
    case 'shop_terms': {
      if (!sh?.fr) return null
      if (a.royalty !== undefined && !ROYALTIES.some((r) => r.value === a.royalty)) return null
      if (a.support !== undefined && !SUPPORT[a.support]) return null
      return {
        text: '',
        apply: (g) => {
          const fr = get(g).sh.fr!
          if (a.royalty !== undefined) fr.royalty = a.royalty
          if (a.support !== undefined) fr.support = a.support
        },
      }
    }
    case 'shop_refranchise': {
      if (!sh?.fr || !REFRANCHISE_SHARES.includes(a.share)) return null
      const n = Math.floor(b.locations * a.share)
      if (n < 1 || b.locations - n < 1) return null
      const price = refranchisePrice(b) * n
      return {
        text: `${b.name} sold ${n.toLocaleString('en-US')} of its own stores to franchisees for ${fmtMoney(price)}. They keep your name and pay you royalties; you stop paying their rent and staff.`,
        tone: 'good',
        apply: (g) => {
          const { x, sh: y } = get(g)
          const share = n / x.locations
          x.locations -= n
          x.cash += price
          x.equipment = Math.round(x.equipment * (1 - share))
          y.fr!.units += n
          syncRegions(g, x)
        },
      }
    }
    case 'shop_leave_brand': {
      const brand = b.shop?.brand ? BRANDS[b.shop.brand] : undefined
      if (!brand) return null
      const cost = leaveBrandCost(b)
      if (b.cash < cost) return null
      return {
        text: `${b.name} left ${brand.name}: ${fmtMoney(cost)} to buy out the contract and take the signs down. Your menu, your prices, your name, and no royalties. Customers will have to get to know you.`,
        tone: 'neutral',
        apply: (g) => {
          const { x, sh: y } = get(g)
          x.cash -= cost
          delete y.brand
          y.strikes = 0
          y.regulars = 20
          x.reputation = clamp(Math.min(x.reputation, 42))
        },
      }
    }
  }
}

/** Locations opened this year, for the ramp. Called from expand and the hired CEO's openings. */
export function noteOpened(b: Business, n: number) {
  if (isShop(b)) shopOf(b).opened = (shopOf(b).opened ?? 0) + n
}

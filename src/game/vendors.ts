import type { CostLines } from './accounting'
import { WORLD, worldRng, type Rng } from './rng'
import type { Business, BusinessType, GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'
import { cloudRoom, dcLive, dcYear, runRate } from './datacenter'
import { computeNeed } from './compute'
import { CONTROL, backlogOf, inHouse } from './perks'
import { cashFor } from './divisions'

// Vendors and cost control, the way procurement works at real companies:
// - Each company buys from outside vendors: its main suppliers, freight, software, a health plan,
//   insurance, facilities and an ad agency. With no contract it pays the going market rate.
// - Put a category out to bid and get three quotes. Bigger spend means more leverage, a longer
//   contract means a lower price, and a good CFO squeezes more. Budget vendors are cheapest but
//   break down more and hurt quality; premium ones cost more and lift your reputation.
// - A signed price is fixed while the market moves, so a contract signed before prices rise is gold
//   and one signed at the top hurts. Breaking a contract early costs a penalty. When one expires
//   it rolls over for a year at market plus the usual renewal bump.
// - A cost-cutting program trims overhead and marketing. Zero-based budgeting cuts deeper, with
//   consultants the first year and lower morale and reputation while it runs.

export type VendorCat = 'supplies' | 'freight' | 'software' | 'cloud' | 'benefits' | 'insurance' | 'facilities' | 'agency'
export type Tier = 'budget' | 'standard' | 'premium'
export type Line = 'cogs' | 'wages' | 'rent' | 'marketing'
export type Program = 'none' | 'trim' | 'zbb'

export interface Contract {
  vendor: string
  tier: Tier
  /** 0-100: how good the service is. */
  quality: number
  /** Price as a market index at signing: what you pay against a market of 1. */
  price: number
  term: number
  left: number
  signed: number
  /** An intercompany agreement with one of your own cloud companies, which reserves room for this work. */
  ownId?: string
  pricing?: OwnPricing
}

/** How a company of yours prices work for another of yours. Public on either side means market (arm's length). */
export type OwnPricing = 'discount' | 'costplus' | 'market'
export const OWN_PRICING: Record<OwnPricing, string> = { discount: '8% under market', costplus: 'Cost plus 10%', market: 'Market price (arm\'s length)' }

export interface Quote {
  vendor: string
  tier: Tier
  quality: number
  /** Price against today's market (0.9 is 10% under market) for each term. */
  rates: Record<number, number>
  ownId?: string
  pricing?: OwnPricing
}

/** Your own cloud companies that could host this one, controlled and not the company itself. */
export const ownClouds = (s: GameState, b: Business) => s.businesses.filter((x) => x.type === 'cloud' && x.id !== b.id && x.ownership > CONTROL)

/** What one of your clouds charges another of your companies, against a market of 1. */
export function ownRate(cloud: Business, b: Business, pricing: OwnPricing): number {
  if (cloud.listing || b.listing || pricing === 'market') return 1
  if (pricing === 'discount') return 0.92
  // Its running cost per dollar of computing, plus wear on the servers, then a 10% markup.
  const cap = cloud.dc?.capacity ?? 10_000_000
  return Math.round(Math.min(1, (runRate(cap) + 0.25) * 1.1) * 1000) / 1000
}

/** The intercompany quotes for a company's cloud work: one per pricing your clouds can offer. */
export function ownQuotes(s: GameState, b: Business): Quote[] {
  const out: Quote[] = []
  for (const c of ownClouds(s, b)) {
    const forced = !!(c.listing || b.listing)
    for (const pricing of (forced ? ['market'] : ['discount', 'costplus', 'market']) as OwnPricing[]) {
      const r = ownRate(c, b, pricing)
      out.push({ vendor: c.name, tier: 'premium', quality: clamp(60 + c.reputation / 3), rates: { 1: r, 3: r, 5: r }, ownId: c.id, pricing })
    }
  }
  return out
}

export interface Vendors {
  contracts: Partial<Record<VendorCat, Contract>>
  quotes?: { cat: VendorCat; age: number; list: Quote[] }
  program?: Program
  programSince?: number
  /** What each category cost before any deal, and what the deal saved, last year. */
  last?: Partial<Record<VendorCat, { spend: number; saved: number }>>
  /** Categories you've already pushed on price this year. */
  pushed?: VendorCat[]
}

export const TERMS = [1, 3, 5]
export const TIERS: Record<Tier, { label: string; edge: number; quality: number; outage: number }> = {
  budget: { label: 'Budget', edge: 0.04, quality: 45, outage: 0.1 },
  standard: { label: 'Standard', edge: 0, quality: 65, outage: 0.04 },
  premium: { label: 'Premium', edge: -0.03, quality: 85, outage: 0.015 },
}

const GOODS: BusinessType[] = ['retail_store', 'factory', 'farm', 'pharma', 'construction', 'car_dealership', 'coffee_shop', 'franchise', 'trucking', 'automaker', 'brewery', 'defense']

interface CatDef {
  label: string
  line: Line
  /** Share of that cost line this category is. */
  share: number
  /** Sized by revenue instead of the cost line (the cost still lands on the line). */
  byRevenue?: boolean
  vendors: [string, Tier][]
}

const SUPPLY: Partial<Record<BusinessType, { label: string; share: number; vendors: [string, Tier][] }>> = {
  food_truck: {
    label: 'Food distributor',
    share: 0.85,
    vendors: [
      ['Sysco', 'standard'],
      ['US Foods', 'standard'],
      ['Performance Food Group', 'budget'],
      ['Restaurant Depot', 'budget'],
    ],
  },
  coffee_shop: {
    label: 'Coffee, dairy and food distributor',
    share: 0.85,
    vendors: [
      ['Sysco', 'standard'],
      ['Counter Culture Coffee', 'premium'],
      ['US Foods', 'standard'],
      ['Performance Food Group', 'budget'],
    ],
  },
  restaurant: {
    label: 'Food distributor',
    share: 0.85,
    vendors: [
      ['Sysco', 'standard'],
      ['US Foods', 'standard'],
      ['Gordon Food Service', 'standard'],
      ['Performance Food Group', 'budget'],
      ['Baldor Specialty Foods', 'premium'],
    ],
  },
  bar: {
    label: 'Liquor, beer and wine distributor',
    share: 0.85,
    vendors: [
      ["Southern Glazer's", 'premium'],
      ['Republic National', 'standard'],
      ['Breakthru Beverage', 'standard'],
      ['RNDC', 'budget'],
    ],
  },
  retail_store: {
    label: 'Wholesale merchandise',
    share: 0.9,
    vendors: [
      ['McLane', 'budget'],
      ['C&S Wholesale', 'standard'],
      ['Li & Fung', 'budget'],
      ['Ingram', 'standard'],
    ],
  },
  franchise: {
    label: 'Franchise supply chain',
    share: 0.85,
    vendors: [
      ['Martin Brower', 'standard'],
      ['Golden State Foods', 'standard'],
      ['Ben E. Keith', 'budget'],
    ],
  },
  salon: {
    label: 'Products and color',
    share: 0.6,
    vendors: [
      ["L'Oréal Professionnel", 'premium'],
      ['Redken', 'premium'],
      ['SalonCentric', 'standard'],
      ['Sally Beauty', 'budget'],
    ],
  },
  gym: {
    label: 'Equipment and upkeep',
    share: 0.5,
    vendors: [
      ['Technogym', 'premium'],
      ['Life Fitness', 'premium'],
      ['Precor', 'standard'],
      ['Rogue', 'standard'],
      ['Nautilus', 'budget'],
    ],
  },
  construction: {
    label: 'Building materials',
    share: 0.75,
    vendors: [
      ['Builders FirstSource', 'standard'],
      ['Home Depot Pro', 'standard'],
      ['ABC Supply', 'budget'],
      ['Holcim', 'premium'],
    ],
  },
  real_estate_firm: {
    label: 'Listing data and lead platforms',
    share: 0.4,
    vendors: [
      ['CoStar', 'premium'],
      ['Zillow Premier Agent', 'standard'],
      ['Realtor.com', 'budget'],
    ],
  },
  farm: {
    label: 'Seed, feed and fertilizer',
    share: 0.75,
    vendors: [
      ['Corteva', 'premium'],
      ['Bayer Crop Science', 'premium'],
      ['Nutrien', 'standard'],
      ['CHS', 'budget'],
    ],
  },
  trucking: {
    label: 'Fuel and tires',
    share: 0.7,
    vendors: [
      ['Pilot Flying J', 'standard'],
      ["Love's", 'standard'],
      ['TA Petro', 'budget'],
      ['Bridgestone', 'premium'],
    ],
  },
  car_dealership: {
    label: 'Parts and floorplan financing',
    share: 0.3,
    vendors: [
      ['Ally Financial', 'standard'],
      ['Genuine Parts', 'standard'],
      ['LKQ', 'budget'],
    ],
  },
  hotel: {
    label: 'Linens, amenities and food',
    share: 0.7,
    vendors: [
      ['Ecolab', 'premium'],
      ['Sysco', 'standard'],
      ['HD Supply', 'budget'],
    ],
  },
  factory: {
    label: 'Raw materials and components',
    share: 0.8,
    vendors: [
      ['Nucor', 'standard'],
      ['Alcoa', 'standard'],
      ['Arrow Electronics', 'premium'],
      ['Avnet', 'budget'],
    ],
  },
  tech_startup: {
    label: 'Data, APIs and developer tools',
    share: 0.3,
    vendors: [
      ['Snowflake', 'premium'],
      ['Datadog', 'premium'],
      ['Twilio', 'standard'],
      ['Cloudflare', 'standard'],
      ['open-source support shops', 'budget'],
    ],
  },
  film_studio: {
    label: 'Production services',
    share: 0.5,
    vendors: [
      ['Panavision', 'premium'],
      ['Technicolor', 'standard'],
      ['Deluxe', 'budget'],
    ],
  },
  record_label: {
    label: 'Distribution and pressing',
    share: 0.5,
    vendors: [
      ['The Orchard', 'standard'],
      ['AWAL', 'premium'],
      ['Believe', 'budget'],
    ],
  },
  media_company: {
    label: 'Production and transmission',
    share: 0.4,
    vendors: [
      ['NEP Group', 'premium'],
      ['Technicolor', 'standard'],
      ['Deluxe', 'budget'],
    ],
  },
  law_firm: {
    label: 'Legal research and e-discovery',
    share: 0.4,
    vendors: [
      ['Thomson Reuters Westlaw', 'premium'],
      ['LexisNexis', 'premium'],
      ['Bloomberg Law', 'standard'],
      ['Relativity', 'standard'],
    ],
  },
  accounting_firm: {
    label: 'Tax and audit software',
    share: 0.4,
    vendors: [
      ['CCH Wolters Kluwer', 'premium'],
      ['Thomson Reuters', 'standard'],
      ['Intuit ProConnect', 'budget'],
    ],
  },
  medical_clinic: {
    label: 'Medical supplies',
    share: 0.7,
    vendors: [
      ['Henry Schein', 'premium'],
      ['McKesson', 'standard'],
      ['Cardinal Health', 'standard'],
      ['Owens & Minor', 'budget'],
    ],
  },
  bank: {
    label: 'Core banking and card processing',
    share: 0.3,
    vendors: [
      ['Temenos', 'premium'],
      ['Fiserv', 'standard'],
      ['FIS', 'standard'],
      ['Jack Henry', 'budget'],
    ],
  },
  airline: {
    label: 'Aircraft maintenance',
    share: 0.3,
    vendors: [
      ['GE Aerospace', 'premium'],
      ['Lufthansa Technik', 'premium'],
      ['ST Engineering', 'standard'],
      ['AAR Corp', 'budget'],
    ],
  },
  pharma: {
    label: 'Contract manufacturing and trials',
    share: 0.6,
    vendors: [
      ['Thermo Fisher', 'premium'],
      ['Lonza', 'premium'],
      ['IQVIA', 'standard'],
      ['Catalent', 'budget'],
    ],
  },
  insurance: {
    label: 'Reinsurance',
    share: 0.15,
    vendors: [
      ['Munich Re', 'premium'],
      ['Swiss Re', 'premium'],
      ['Hannover Re', 'standard'],
      ['RenaissanceRe', 'standard'],
      ['Everest Re', 'budget'],
    ],
  },
  logistics: {
    label: 'Linehaul carriers and fuel',
    share: 0.7,
    vendors: [
      ['J.B. Hunt', 'standard'],
      ['Knight-Swift', 'standard'],
      ['Schneider', 'standard'],
      ['Werner', 'budget'],
      ['Old Dominion', 'premium'],
    ],
  },
  oil_gas: {
    label: 'Drilling and oilfield services',
    share: 0.7,
    vendors: [
      ['SLB', 'premium'],
      ['Halliburton', 'standard'],
      ['Baker Hughes', 'standard'],
      ['Patterson-UTI', 'budget'],
      ['Helmerich & Payne', 'standard'],
    ],
  },
  game_studio: {
    label: 'Game engine and cloud',
    share: 0.7,
    vendors: [
      ['Epic Games (Unreal)', 'premium'],
      ['Unity', 'standard'],
      ['Amazon Web Services', 'standard'],
      ['Godot and open source', 'budget'],
    ],
  },
  automaker: {
    label: 'Parts and components',
    share: 0.85,
    vendors: [
      ['Bosch', 'premium'],
      ['Denso', 'premium'],
      ['Magna', 'standard'],
      ['ZF', 'standard'],
      ['Lear', 'standard'],
      ['Aptiv', 'budget'],
    ],
  },
  brewery: {
    label: 'Malt, hops and cans',
    share: 0.7,
    vendors: [
      ['Yakima Chief Hops', 'premium'],
      ['Briess Malt', 'standard'],
      ['Rahr Malting', 'standard'],
      ['Ball Corporation', 'standard'],
      ['Ardagh', 'budget'],
    ],
  },
  defense: {
    label: 'Components and subsystems',
    share: 0.7,
    vendors: [
      ['L3Harris', 'premium'],
      ['Honeywell Aerospace', 'premium'],
      ['TransDigm', 'standard'],
      ['Curtiss-Wright', 'standard'],
      ['Mercury Systems', 'budget'],
    ],
  },
  cloud: {
    label: 'Servers, chips and power',
    share: 0.8,
    vendors: [
      ['Nvidia', 'premium'],
      ['Dell Technologies', 'standard'],
      ['Hewlett Packard Enterprise', 'standard'],
      ['Supermicro', 'budget'],
      ['AMD', 'standard'],
    ],
  },
  telecom: {
    label: 'Network equipment',
    share: 0.6,
    vendors: [
      ['Ericsson', 'premium'],
      ['Nokia', 'standard'],
      ['Samsung Networks', 'standard'],
      ['Cisco', 'premium'],
      ['Mavenir', 'budget'],
    ],
  },
}

const COMMON: Record<Exclude<VendorCat, 'supplies'>, CatDef> = {
  freight: {
    label: 'Shipping and logistics',
    line: 'cogs',
    share: 0.08,
    vendors: [
      ['UPS', 'premium'],
      ['FedEx', 'standard'],
      ['DHL', 'standard'],
      ['XPO', 'budget'],
      ['J.B. Hunt', 'standard'],
    ],
  },
  software: {
    label: 'Software and IT',
    line: 'wages',
    share: 0.03,
    vendors: [
      ['Microsoft', 'standard'],
      ['Salesforce', 'premium'],
      ['Oracle', 'premium'],
      ['SAP', 'premium'],
      ['Zoho', 'budget'],
    ],
  },
  cloud: {
    label: 'Cloud computing and hosting',
    line: 'cogs',
    share: 0.01,
    byRevenue: true,
    vendors: [
      ['Amazon Web Services', 'premium'],
      ['Microsoft Azure', 'premium'],
      ['Google Cloud', 'standard'],
      ['Oracle Cloud', 'standard'],
      ['DigitalOcean', 'budget'],
      ['Hetzner', 'budget'],
    ],
  },
  benefits: {
    label: 'Employee health plan',
    line: 'wages',
    share: 0.12,
    vendors: [
      ['UnitedHealthcare', 'standard'],
      ['Aetna', 'standard'],
      ['Cigna', 'standard'],
      ['Kaiser Permanente', 'premium'],
      ['Oscar Health', 'budget'],
    ],
  },
  insurance: {
    label: 'Business insurance',
    line: 'rent',
    share: 0.006,
    byRevenue: true,
    vendors: [
      ['Chubb', 'premium'],
      ['Travelers', 'standard'],
      ['Liberty Mutual', 'standard'],
      ['The Hartford', 'standard'],
      ['Next Insurance', 'budget'],
    ],
  },
  facilities: {
    label: 'Cleaning, security and upkeep',
    line: 'rent',
    share: 0.15,
    vendors: [
      ['CBRE', 'premium'],
      ['ABM', 'standard'],
      ['Cintas', 'standard'],
      ['Aramark', 'standard'],
      ['local contractors', 'budget'],
    ],
  },
  agency: {
    label: 'Ad agency and media buying',
    line: 'marketing',
    share: 0.15,
    vendors: [
      ['WPP', 'premium'],
      ['Omnicom', 'premium'],
      ['Publicis', 'standard'],
      ['Dentsu', 'standard'],
      ['an independent shop', 'budget'],
    ],
  },
}

/** The vendor categories this company buys in. */
export function catsOf(b: Business): VendorCat[] {
  const out: VendorCat[] = []
  if (SUPPLY[b.type]) out.push('supplies')
  if (GOODS.includes(b.type)) out.push('freight')
  out.push('software')
  if (b.type !== 'cloud') out.push('cloud')
  out.push('benefits', 'insurance', 'facilities', 'agency')
  return out
}

export function catDef(b: Business, cat: VendorCat): CatDef {
  if (cat === 'supplies') {
    const x = SUPPLY[b.type]!
    return { label: x.label, line: 'cogs', share: x.share, vendors: x.vendors }
  }
  return COMMON[cat]
}

/** Funds and private equity buy almost nothing in bulk; they're left out. */
export const hasVendors = (b: Business) => !b.hedge && !b.pe && b.type !== 'hedge_fund' && b.type !== 'private_equity'

export const vendorsOf = (b: Business): Vendors => b.vendors ?? { contracts: {} }
const ensure = (b: Business) => (b.vendors ??= { contracts: {} })

/** The going rate for a category, as an index that drifts with the economy. */
export const marketIndex = (s: GameState, cat: VendorCat) => s.vendorMarket?.[cat] ?? 1

/** What you pay against the market now: under 1 saves money. */
export function rateNow(s: GameState, b: Business, cat: VendorCat): number {
  const c = vendorsOf(b).contracts[cat]
  return c ? c.price / marketIndex(s, cat) : 1
}

/** What the category cost last year before any deal. Before the first year, an estimate from the books. */
export function spendOf(b: Business, cat: VendorCat): number {
  const last = vendorsOf(b).last?.[cat]?.spend
  if (last) return last
  const d = catDef(b, cat)
  const y = b.books?.[b.books.length - 1]
  if (cat === 'cloud') return computeNeed(b, y?.revenue ?? b.lastYear.revenue)
  const base = d.byRevenue ? (y?.revenue ?? b.lastYear.revenue) : y ? y[d.line] : b.lastYear.costs * (d.line === 'cogs' ? 0.35 : d.line === 'wages' ? 0.3 : 0.1)
  return Math.round(Math.max(0, base) * d.share)
}

const cfoSkill = (b: Business) => b.execs.cfo?.skill ?? 0

/** Bigger buyers get better prices, up to about 7 points off. */
export const leverage = (spend: number) => clamp(Math.log10(Math.max(1, spend / 50_000)) * 1.2, 0, 7) / 100
const TERM_EDGE: Record<number, number> = { 1: 0, 3: 0.02, 5: 0.035 }

// ---------- Bids ----------

export function bidProblem(s: GameState, b: Business, cat: VendorCat): string | null {
  if (!b.ceo) return 'Only the CEO signs vendor deals'
  if (!hasVendors(b) || !catsOf(b).includes(cat)) return 'Nothing to buy here'
  const q = vendorsOf(b).quotes
  if (q && q.cat === cat && q.age === s.character.age) return 'Bids are in'
  return null
}

/** Runs a request for proposals: three vendors quote for one, three and five years. */
export function requestBids(s: GameState, rng: Rng, bizId: string, cat: VendorCat): Outcome | null {
  const b = s.businesses.find((x) => x.id === bizId)
  if (!b || bidProblem(s, b, cat)) return null
  const d = catDef(b, cat)
  const spend = spendOf(b, cat)
  const lev = leverage(spend)
  const cfo = Math.min(0.05, cfoSkill(b) / 2000)
  const pool = [...d.vendors].sort(() => rng.next() - 0.5)
  const picks = pool.slice(0, 3)
  // Make sure there's a choice of tiers when the pool allows it.
  if (picks.every((p) => p[1] === picks[0][1])) {
    const other = pool.find((p) => p[1] !== picks[0][1])
    if (other) picks[2] = other
  }
  const list: Quote[] = picks.map(([vendor, tier]) => {
    const base = 0.02 + lev + cfo + TIERS[tier].edge + rng.float(-0.015, 0.015)
    const rates: Record<number, number> = {}
    for (const t of TERMS) rates[t] = Math.round(clamp((1 - base - TERM_EDGE[t]) * 1000, 750, 1080)) / 1000
    return { vendor, tier, quality: clamp(TIERS[tier].quality + rng.int(-6, 6)), rates }
  })
  if (cat === 'cloud') list.push(...ownQuotes(s, b))
  const best = Math.min(...list.map((q) => q.rates[5]))
  return {
    text: `${b.name} put its ${d.label.toLowerCase()} (about ${fmtMoney(spend)} a year) out to bid. ${list.map((q) => q.vendor).join(', ')} came back with offers, the best ${Math.round((1 - best) * 100)}% under market for a five-year deal.`,
    tone: 'neutral',
    apply: (g) => void (ensure(g.businesses.find((x) => x.id === bizId)!).quotes = { cat, age: g.character.age, list }),
  }
}

/** Penalty for walking away from a contract early: about 6% of a year's spend for each year left. */
export function breakFee(b: Business, cat: VendorCat): number {
  const c = vendorsOf(b).contracts[cat]
  return c && c.left > 1 && !c.ownId ? Math.round(spendOf(b, cat) * 0.06 * (c.left - 1)) : 0
}

export function signProblem(s: GameState, b: Business, cat: VendorCat, i: number, term: number): string | null {
  const q = vendorsOf(b).quotes
  if (!b.ceo) return 'Only the CEO signs vendor deals'
  if (!q || q.cat !== cat || q.age !== s.character.age || !q.list[i]) return 'Get bids first'
  if (!TERMS.includes(term)) return 'Pick a term'
  if (cashFor(s, b) < breakFee(b, cat)) return `Breaking the current contract costs ${fmtMoney(breakFee(b, cat))}`
  return null
}

export function signContract(s: GameState, bizId: string, cat: VendorCat, i: number, term: number): Outcome | null {
  const b = s.businesses.find((x) => x.id === bizId)
  if (!b || signProblem(s, b, cat, i, term)) return null
  const q = vendorsOf(b).quotes!.list[i]
  const fee = breakFee(b, cat)
  const old = vendorsOf(b).contracts[cat]
  const rate = q.rates[term]
  const saving = Math.round(spendOf(b, cat) * (1 - rate))
  return {
    text: q.ownId
      ? `${b.name} signed a ${term}-year intercompany agreement with ${q.vendor}, your company, for its computing (${OWN_PRICING[q.pricing!].toLowerCase()}). ${q.vendor} holds room in its data centers for this work, ahead of outside customers.`
      : `${b.name} signed a ${term}-year deal with ${q.vendor} for its ${catDef(b, cat).label.toLowerCase()} at ${Math.round(Math.abs(1 - rate) * 100)}% ${rate <= 1 ? 'under' : 'over'} market, about ${fmtMoney(Math.abs(saving))} a year ${saving >= 0 ? 'saved' : 'extra'} at today's prices.${fee ? ` Walking away from ${old!.vendor} early cost ${fmtMoney(fee)}.` : ''}`,
    tone: 'good',
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === bizId)!
      const v = ensure(x)
      x.cash -= fee
      v.contracts[cat] = { vendor: q.vendor, tier: q.tier, quality: q.quality, price: Math.round(rate * marketIndex(g, cat) * 10000) / 10000, term, left: term, signed: g.character.age, ...(q.ownId ? { ownId: q.ownId, pricing: q.pricing } : {}) }
      delete v.quotes
    },
  }
}

export function pushProblem(b: Business, cat: VendorCat): string | null {
  if (!b.ceo) return 'Only the CEO signs vendor deals'
  if (!vendorsOf(b).contracts[cat]) return 'No contract to renegotiate'
  if (vendorsOf(b).contracts[cat]?.ownId) return 'Your own company: the price is set by the agreement'
  if (vendorsOf(b).pushed?.includes(cat)) return 'Once a year'
  return null
}

/** Ask a vendor for a better price mid-contract. Big customers and sharp CFOs get further. */
export function pushVendor(s: GameState, rng: Rng, bizId: string, cat: VendorCat): Outcome | null {
  const b = s.businesses.find((x) => x.id === bizId)
  if (!b || pushProblem(b, cat)) return null
  const c = vendorsOf(b).contracts[cat]!
  const lev = leverage(spendOf(b, cat))
  const odds = clamp(30 + lev * 400 + cfoSkill(b) / 4 + (rateNow(s, b, cat) > 1 ? 15 : 0), 10, 80) / 100
  const win = rng.chance(odds)
  const cut = rng.float(0.015, 0.04)
  return {
    text: win
      ? `${c.vendor} agreed to knock ${Math.round(cut * 100)}% off to keep ${b.name}'s business.`
      : `${c.vendor} held firm on price. ${rng.chance(0.3) ? 'They also sent their senior account manager to make sure you stay happy.' : 'Try again next year.'}`,
    tone: win ? 'good' : 'neutral',
    apply: (g) => {
      const v = ensure(g.businesses.find((y) => y.id === bizId)!)
      v.pushed = [...(v.pushed ?? []), cat]
      if (win) v.contracts[cat]!.price = Math.round(v.contracts[cat]!.price * (1 - cut) * 10000) / 10000
    },
  }
}

// ---------- Cost-cutting programs ----------

export const PROGRAMS: Record<Program, { label: string; blurb: string; overhead: number; marketing: number; wages: number; morale: number; rep: number }> = {
  none: { label: 'No program', blurb: 'Spend as needed.', overhead: 1, marketing: 1, wages: 1, morale: 0, rep: 0 },
  trim: { label: 'Trim the fat', blurb: 'Travel, perks, office extras and slow projects get cut. Staff grumble a little.', overhead: 0.95, marketing: 0.95, wages: 1, morale: -3, rep: 0 },
  zbb: {
    label: 'Zero-based budgeting',
    blurb: 'Every budget starts from zero each year and has to justify itself, the way 3G Capital runs Kraft Heinz. Consultants the first year; deep savings, but morale and quality slip.',
    overhead: 0.88,
    marketing: 0.9,
    wages: 0.97,
    morale: -6,
    rep: -1,
  },
}

export function setProgram(s: GameState, bizId: string, p: Program): Outcome | null {
  const b = s.businesses.find((x) => x.id === bizId)
  if (!b || !b.ceo || !PROGRAMS[p] || (vendorsOf(b).program ?? 'none') === p) return null
  return {
    text: p === 'none' ? `${b.name} ended its cost-cutting program.` : `${b.name} started a cost-cutting program: ${PROGRAMS[p].label.toLowerCase()}. ${PROGRAMS[p].blurb}`,
    tone: 'neutral',
    apply: (g) => {
      const v = ensure(g.businesses.find((y) => y.id === bizId)!)
      v.program = p
      v.programSince = g.character.age
    },
  }
}

// ---------- Yearly ----------

/** Moves the market price of every vendor category once a year. */
export function vendorMarketTick(s: GameState) {
  const rng = worldRng(s, WORLD.vendors)
  const m = (s.vendorMarket ??= {})
  for (const cat of ['supplies', 'freight', 'software', 'cloud', 'benefits', 'insurance', 'facilities', 'agency'] as VendorCat[]) {
    // Health plans and insurance rise faster than most things; computing gets cheaper every year.
    const trend = cat === 'benefits' ? 0.03 : cat === 'insurance' ? 0.02 : cat === 'cloud' ? -0.04 : 0
    m[cat] = Math.round((m[cat] ?? 1) * (1 + trend + rng.float(-0.03, 0.05) + (s.market?.change ?? 0) * 0.3) * 10000) / 10000
  }
}

/** Applies contracts and the cost program to a company's cost lines. Runs inside the year's books. */
export function vendorCosts(s: GameState, b: Business, rng: Rng, lines: CostLines) {
  if (!hasVendors(b)) return
  const v = ensure(b)
  // Older saves: a tech company's hosting deal used to sit under supplies.
  const old = v.contracts.supplies
  if (b.type === 'tech_startup' && old && ['Amazon Web Services', 'Microsoft Azure', 'Google Cloud', 'Oracle Cloud'].includes(old.vendor)) {
    v.contracts.cloud ??= old
    delete v.contracts.supplies
  }
  const last: Vendors['last'] = {}
  let quality = 0
  for (const cat of catsOf(b)) {
    const d = catDef(b, cat)
    // Computing is built up from staff, sites and customers (compute.ts); the rest are shares of a cost line.
    const spend = cat === 'cloud' ? computeNeed(b, lines.revenue) : Math.round(Math.max(0, d.byRevenue ? lines.revenue : lines[d.line]) * d.share)
    let c = v.contracts[cat]
    // An intercompany agreement ends if you no longer control that cloud company.
    let mine = c?.ownId ? s.businesses.find((x) => x.id === c!.ownId && x.ownership > CONTROL) : undefined
    if (c?.ownId && !mine) {
      addLog(s, `${b.name}'s hosting agreement with ${c.vendor} ended: it is no longer your company.`, 'neutral')
      delete v.contracts[cat]
      c = undefined
      mine = undefined
    }
    let rate = c?.ownId ? 1 : rateNow(s, b, cat)
    // Your own cloud company hosts it: under an agreement, on its terms; otherwise 8% under market when it has room.
    const own = cat !== 'cloud' ? undefined : mine ?? (!c ? inHouse(s, 'cloud', b.id) : undefined)
    // With its own data center, only the overflow past its servers goes out to a cloud.
    const live = cat === 'cloud' && dcLive(s, b)
    const outside = live ? Math.max(0, spend - b.dc!.capacity - (b.dc!.adding && b.dc!.adding.ready <= s.character.age ? b.dc!.adding.capacity : 0)) : spend
    if (own && outside > 0) {
      // Without an agreement it only gets what's spare; an agreement reserves room ahead of outside customers.
      const room = mine ? Math.max(0, Math.round((own.dc?.capacity ?? cloudRoom(own)) * 0.95) - backlogOf(own)) : cloudRoom(own)
      const price = own.listing || b.listing ? 1 : mine ? c!.price / marketIndex(s, cat) : 0.92
      const booked = Math.max(0, Math.min(outside * price, room))
      if (booked > 0) {
        ;(own.jobs ??= []).push({ label: `Hosting for ${b.name}${mine ? ' (agreement)' : ''}`, left: Math.round(booked), years: 1 })
        rate = 1 - (1 - price) * (booked / (outside * price))
      }
    }
    // Its own data center: the servers it runs replace what it would rent.
    if (live) {
      const y = dcYear(s, b, rng, spend, rate, lines.revenue)
      lines.cogs = Math.max(0, lines.cogs + y.cost - spend)
      lines.revenue = lines.revenue + y.sold - y.lost
      last[cat] = { spend, saved: spend - y.cost }
      // Show where the computing came from: its own servers first, the contract (or market) only for the overflow.
      const dl = b.dc!.last
      const rows = (b.period.vendors ??= [])
      if (dl) {
        rows.push({ line: d.line, label: `Own data center: running costs for ${fmtMoney(dl.served)} of computing`, value: dl.running })
        if (dl.overflow > 0) rows.push({ line: d.line, label: `${c ? `${c.vendor}${mine ? ', your company, under agreement' : ' (contract)'}` : own && rate < 1 ? `${own.name}, your company, ${Math.round((1 - rate) * 100)}% off` : own ? `${own.name}, your company, at market` : 'Market-rate cloud'}: overflow past your servers`, value: Math.round(dl.overflow * rate) })
      }
      continue
    }
    if (c) {
      // Budget vendors break down more: a shortage or outage means paying up somewhere else.
      if (rng.chance(TIERS[c.tier].outage)) {
        rate += 0.15
        addLog(s, `${c.vendor} let ${b.name} down this year: ${cat === 'supplies' ? 'shortages' : 'outages and missed deliveries'} meant paying up elsewhere.`, 'bad')
      }
      quality += ((c.quality - 65) / 25) * (cat === 'supplies' ? 1 : 0.3)
    }
    const delta = Math.round(spend * (rate - 1))
    lines[d.line] = Math.max(0, lines[d.line] + delta)
    last[cat] = { spend, saved: -delta }
    ;(b.period.vendors ??= []).push({ line: d.line, label: `${c && !mine ? c.vendor : mine ? `${own!.name}, your company, under agreement (${own!.listing || b.listing ? 'market price, related-party rule' : OWN_PRICING[c!.pricing ?? 'discount'].toLowerCase()})` : own ? `${own.name}, your company${rate < 1 ? `, ${Math.round((1 - rate) * 100)}% off` : ', at market (related-party rule)'}` : 'Market-rate suppliers'} (${d.label.toLowerCase()})`, value: Math.round(spend + delta), cat })
  }
  v.last = last
  const p = PROGRAMS[v.program ?? 'none']
  if (p !== PROGRAMS.none) {
    lines.marketing = Math.round(lines.marketing * p.marketing)
    lines.wages = Math.round(lines.wages * p.wages)
    // Overhead is worked out later from the other lines; the program takes it from rent and wages here.
    lines.rent = Math.round(lines.rent * (0.5 + p.overhead / 2))
    if (v.programSince === s.character.age - 1 && v.program === 'zbb') lines.wages += Math.round(lines.revenue * 0.003)
    if (b.ops) b.ops.morale = clamp(b.ops.morale + p.morale)
  }
  b.reputation = clamp(b.reputation + Math.round(quality + p.rep))
}

/** After the books close: contracts count down, expire into a year at market plus the renewal bump. */
export function vendorTick(s: GameState, b: Business) {
  const v = b.vendors
  if (!v) return
  delete v.pushed
  if (v.quotes && v.quotes.age < s.character.age) delete v.quotes
  for (const cat of Object.keys(v.contracts) as VendorCat[]) {
    const c = v.contracts[cat]!
    c.left -= 1
    if (c.left <= 0) {
      // Auto-renewal: one more year at the going rate plus a few points.
      v.contracts[cat] = { ...c, price: Math.round(marketIndex(s, cat) * 1.03 * 10000) / 10000, term: 1, left: 1, signed: s.character.age }
      if (c.term > 1) addLog(s, `${b.name}'s contract with ${c.vendor} ran out and rolled over for a year at market plus 3%. Put it out to bid to do better.`, 'neutral')
    }
  }
}

export type VendorAction =
  | { type: 'vendor_bid'; businessId: string; cat: VendorCat }
  | { type: 'vendor_sign'; businessId: string; cat: VendorCat; index: number; term: number }
  | { type: 'vendor_push'; businessId: string; cat: VendorCat }
  | { type: 'cost_program'; businessId: string; program: Program }

export const VENDOR_TYPES = ['vendor_bid', 'vendor_sign', 'vendor_push', 'cost_program']

export function vendorAction(s: GameState, rng: Rng, a: VendorAction): Outcome | null {
  if (a.type === 'vendor_bid') return requestBids(s, rng, a.businessId, a.cat)
  if (a.type === 'vendor_sign') return signContract(s, a.businessId, a.cat, a.index, a.term)
  if (a.type === 'vendor_push') return pushVendor(s, rng, a.businessId, a.cat)
  return setProgram(s, a.businessId, a.program)
}

import { acquireRival, type AcquirePay } from './mergers'
import { distribute, type CostLines } from './accounting'
import { BUSINESSES, execSalary, execTitle, reserve, sellBusiness, staffCount, valuation } from './business'
import type { GameEvent } from './events'
import { mail } from './inbox'
import { kpis } from './industry'
import { capacity, isPractice, practiceStaff, salariedPay, tierOf } from './practice'
import type { Rng } from './rng'
import type { Business, Exec, ExecRole, GameState, Outcome } from './types'
import { addLog, aOrAn, clamp, fmtMoney } from './util'
import { COMPANIES, COMPANY_IDS, FICTIONAL, type CompanyDef, type Firm } from './companies'
import { cashFor } from './divisions'

// ---------- Operations: the knobs beyond price, staffing and marketing ----------

export type WageLevel = 'low' | 'market' | 'high'
export type Benefits = 'none' | 'basic' | 'great'
export type Quality = 'cheap' | 'standard' | 'top'
export type Channel = 'mixed' | 'tv' | 'social' | 'billboards' | 'influencers' | 'sponsorships'
export type Hours = 'short' | 'normal' | 'late'
export type Dividends = 'none' | 'some' | 'most'
export type Focus = 'balanced' | 'growth' | 'profit' | 'brand'
export type ExecTrait = 'visionary' | 'penny_pincher' | 'risk_taker' | 'loyal' | 'schemer' | 'steady'

export interface Rival {
  name: string
  /** A company from the world (real or made-up), by id. Local shops have none. */
  companyId?: string
  /** The part of that company you compete with, like "stores nearby". */
  unit?: string
  /** 0-100: how good they are. */
  strength: number
  /** How big they are, in locations. */
  size: number
}

export interface OpsSettings {
  wages: WageLevel
  benefits: Benefits
  quality: Quality
  /** Share of revenue spent on research. */
  rnd: number
  channel: Channel
  hours: Hours
  dividends: Dividends
  focus: Focus
}

export interface OpsYear {
  age: number
  revenue: number
  profit: number
  satisfaction: number
  morale: number
  share: number
}

export interface Ops extends OpsSettings {
  /** 0-100: how happy customers are. */
  satisfaction: number
  /** 0-100: how happy the staff are. */
  morale: number
  /** Your slice of the local market, 0-1. */
  share: number
  rivals: Rival[]
  /** 0-100: what R&D has built up. Adds to sales and growth. */
  innovation: number
  /** Business loan balance. */
  debt: number
  /** Moved to a better (pricier) area. */
  prime?: boolean
  /** One-year revenue swing from an event, applied at the next Age Up. */
  shock?: number
  /** Turnover last year, 0-1. */
  turnover?: number
  history: OpsYear[]
  /** Sandbox: -3 (collapsing) to +3 (booming). */
  forced?: number
  /** Sandbox: the board never loses faith. */
  boardLocked?: boolean
  /** Rivals were matched to the world's companies (older saves had only made-up names). */
  worldRivals?: boolean
}

export const WAGES: Record<WageLevel, { label: string; cost: number; morale: number }> = {
  low: { label: 'Below market', cost: 0.85, morale: -15 },
  market: { label: 'Market rate', cost: 1, morale: 0 },
  high: { label: 'Above market', cost: 1.2, morale: 14 },
}
export const BENEFITS: Record<Benefits, { label: string; cost: number; morale: number }> = {
  none: { label: 'None', cost: 0, morale: -4 },
  basic: { label: 'Basic (health)', cost: 0.08, morale: 5 },
  great: { label: 'Great (health, 401k, perks)', cost: 0.2, morale: 14 },
}
export const QUALITY: Record<Quality, { label: string; cost: number; satisfaction: number; demand: number }> = {
  cheap: { label: 'Cheap', cost: 0.85, satisfaction: -12, demand: 0.97 },
  standard: { label: 'Standard', cost: 1, satisfaction: 0, demand: 1 },
  top: { label: 'Top-shelf', cost: 1.2, satisfaction: 12, demand: 1.05 },
}
export const RND_LEVELS = [
  { value: 0, label: 'None' },
  { value: 0.05, label: '5% of revenue' },
  { value: 0.15, label: '15% of revenue' },
]
export const CHANNELS: Record<Channel, { label: string; demand: number; cost: number; reputation: number }> = {
  mixed: { label: 'A bit of everything', demand: 1, cost: 0, reputation: 0 },
  tv: { label: 'TV ads', demand: 1.04, cost: 0.02, reputation: 1 },
  social: { label: 'Social media', demand: 1.03, cost: -0.01, reputation: 0 },
  billboards: { label: 'Billboards', demand: 1.015, cost: -0.005, reputation: 0 },
  influencers: { label: 'Influencers', demand: 1.05, cost: 0.01, reputation: 0 },
  sponsorships: { label: 'Sponsorships', demand: 1.02, cost: 0.015, reputation: 2 },
}
export const HOURS: Record<Hours, { label: string; demand: number; wages: number; morale: number; satisfaction: number }> = {
  short: { label: 'Short hours', demand: 0.9, wages: 0.88, morale: 5, satisfaction: -3 },
  normal: { label: 'Normal hours', demand: 1, wages: 1, morale: 0, satisfaction: 0 },
  late: { label: 'Open late (24/7)', demand: 1.12, wages: 1.25, morale: -8, satisfaction: 4 },
}
export const DIVIDENDS: Record<Dividends, { label: string; share: number }> = {
  none: { label: 'Keep it all', share: 0 },
  some: { label: 'Pay out 30%', share: 0.3 },
  most: { label: 'Pay out 70%', share: 0.7 },
}
export const FOCUS: Record<Focus, { label: string; blurb: string }> = {
  balanced: { label: 'Balanced', blurb: 'No particular push.' },
  growth: { label: 'Grow fast', blurb: 'More sales and faster growth, thinner margins.' },
  profit: { label: 'Maximize profit', blurb: 'Lower costs, slightly fewer sales.' },
  brand: { label: 'Build the brand', blurb: 'Reputation and customer love over short-term sales.' },
}
export const TRAITS: Record<ExecTrait, { label: string; blurb: string }> = {
  visionary: { label: 'Visionary', blurb: 'Big ideas. Pushes growth and R&D.' },
  penny_pincher: { label: 'Penny-pincher', blurb: 'Cuts costs, but staff resent it.' },
  risk_taker: { label: 'Risk-taker', blurb: 'Big swings, up or down.' },
  loyal: { label: 'Loyal', blurb: "Won't be poached. Staff like them." },
  schemer: { label: 'Schemer', blurb: 'Talented, but plays politics.' },
  steady: { label: 'Steady', blurb: 'Reliable. No surprises.' },
}
const TRAIT_IDS = Object.keys(TRAITS) as ExecTrait[]

/** Sandbox performance levels: a yearly change in the company's size. */
export const FORCED_LEVELS: { value: number; label: string; growth: number }[] = [
  { value: -3, label: 'Collapsing', growth: -0.45 },
  { value: -2, label: 'Shrinking', growth: -0.25 },
  { value: -1, label: 'Struggling', growth: -0.08 },
  { value: 0, label: 'Normal', growth: 0 },
  { value: 1, label: 'Strong', growth: 0.15 },
  { value: 2, label: 'Hot', growth: 0.5 },
  { value: 3, label: 'Booming', growth: 1.2 },
]

export const LOAN_RATE = 0.08

// ---------- Setup ----------

const RIVAL_WORDS = ['Golden', 'Metro', 'Main Street', 'Summit', 'Harbor', 'Blue Sky', 'Liberty', 'Evergreen', 'Union', 'Apex', 'Riverside', 'Pioneer', 'Crown', 'Northside', 'Lucky']

/** The real and made-up companies each kind of business runs into. Types not listed use every company in the same sector. */
const RIVAL_COS: Partial<Record<string, string[]>> = {
  food_truck: ['mcdonalds', 'chipotle', 'yum', 'chickfila', 'x:BRGR'],
  coffee_shop: ['starbucks', 'mcdonalds', 'yum', 'x:BRGR'],
  restaurant: ['mcdonalds', 'chipotle', 'yum', 'chickfila', 'x:BRGR'],
  franchise: ['mcdonalds', 'yum', 'chickfila', 'starbucks', 'x:BRGR'],
  retail_store: ['walmart', 'target', 'costco', 'amazon', 'tjx', 'x:MRKT'],
  construction: ['bechtel', 'x:IRON', 'caterpillar'],
  farm: ['cargill', 'tyson', 'x:HRTL', 'deere'],
  trucking: ['jbhunt', 'olddominion', 'xpo', 'ups', 'x:MRDN'],
  hotel: ['marriott', 'hilton', 'airbnb', 'x:CORL'],
  film_studio: ['disney', 'wbd', 'paramount', 'sony', 'netflix', 'x:REEL'],
  record_label: ['umg', 'sony', 'livenation', 'spotify'],
  medical_clinic: ['hca', 'cvs', 'unitedhealth', 'x:CARE'],
  bank: ['jpm', 'bofa', 'wells', 'citi', 'hsbc', 'x:FIRM'],
  airline: ['delta', 'united', 'southwest', 'x:SKYW'],
  pharma: ['lilly', 'pfizer', 'merck', 'abbvie', 'novo', 'roche', 'astrazeneca', 'jnj', 'x:HELX'],
  insurance: ['progressive', 'chubb', 'allstate', 'aig', 'metlife', 'travelers', 'statefarm', 'x:SHLD'],
  logistics: ['ups', 'fedex', 'dhl', 'xpo', 'maersk', 'kuehne', 'chrobinson', 'x:MRDN'],
  game_studio: ['ea', 'taketwo', 'ubisoft', 'capcom', 'nintendo', 'roblox', 'epicgames', 'valve', 'x:PIXL'],
  brewery: ['abinbev', 'heineken', 'molson', 'bostonbeer', 'carlsberg', 'asahi', 'sierranevada', 'constellation'],
  defense: ['lockheed', 'rtx', 'northrop', 'gd', 'l3harris', 'bae', 'anduril', 'rheinmetall', 'x:SNTL'],
  cloud: ['amazon', 'microsoft', 'alphabet', 'oracle', 'coreweave', 'digitalocean', 'x:CRRS'],
  space: ['spacex', 'boeing', 'lockheed', 'x:ORBT'],
  ai_lab: ['openai', 'alphabet', 'meta', 'microsoft', 'x:NOVA'],
  quantum: ['ibm', 'alphabet', 'microsoft', 'x:NOVA'],
  fusion: ['nextera', 'x:VOLT', 'chevron'],
  biotech: ['moderna', 'regeneron', 'x:GNMR', 'lilly'],
  real_estate_firm: ['related', 'simon', 'vornado', 'brookfield', 'x:BCNT'],
}
/** Firms compete with firms of their own kind. */
const RIVAL_FIRMS: Partial<Record<string, Firm>> = { law_firm: 'law', accounting_firm: 'accounting', hedge_fund: 'hedge', private_equity: 'pe' }
/** Neighborhood businesses that never run into a big chain: salons, gyms, bars, dealerships. */
const LOCAL_ONLY = ['salon', 'gym', 'bar', 'car_dealership']

const worldCo = (id: string): CompanyDef | undefined => (id.startsWith('x:') ? FICTIONAL[id.slice(2)] : COMPANIES[id])

/** The world's companies in this business's market, real and made-up mixed together. */
export function rivalCompanies(b: Business): string[] {
  if (LOCAL_ONLY.includes(b.type)) return []
  const firm = RIVAL_FIRMS[b.type]
  if (firm) return COMPANY_IDS.filter((id) => COMPANIES[id].firm === firm)
  const list = RIVAL_COS[b.type]
  if (list) return list.filter((id) => worldCo(id))
  const sector = BUSINESSES[b.type].sector
  return [
    ...COMPANY_IDS.filter((id) => COMPANIES[id].sector === sector && !COMPANIES[id].firm),
    ...Object.keys(FICTIONAL)
      .filter((t) => FICTIONAL[t].sector === sector)
      .map((t) => `x:${t}`),
  ]
}

/** Small shops on main street mostly face other local shops, plus a chain or two; everyone else competes with the world's companies. */
const localScale = (b: Business) => BUSINESSES[b.type].category === 'main_street' && !b.listing && b.value < 100e6

const unitFor = (b: Business) => {
  if (BUSINESSES[b.type].category === 'main_street') return 'locations nearby'
  if (RIVAL_FIRMS[b.type] === 'hedge' || RIVAL_FIRMS[b.type] === 'pe') return 'investment team'
  if (RIVAL_FIRMS[b.type]) return 'practice here'
  return `${BUSINESSES[b.type].name.toLowerCase()} business`
}

/** What you'd be buying from a rival: a local shop whole, or a world company's competing business. */
export const rivalLabel = (r: Rival) => (r.companyId ? `${r.name}'s ${r.unit ?? 'business'}` : r.name)

function newRival(b: Business, rng: Rng, taken: Rival[] = []): Rival {
  const size = Math.round(rng.float(0.5, 2) * Math.max(1, Math.sqrt(b.locations * b.scale)) * 10) / 10
  const pool = rivalCompanies(b).filter((id) => !taken.some((r) => r.companyId === id))
  const chains = taken.filter((r) => r.companyId).length
  if (pool.length && (!localScale(b) || (chains < 1 && rng.chance(0.6)))) {
    const id = rng.pick(pool)
    const c = worldCo(id)!
    return { name: c.short, companyId: id, unit: unitFor(b), strength: rng.int(40, 75), size }
  }
  const name = `${rng.pick(RIVAL_WORDS)} ${BUSINESSES[b.type].name}`
  return { name: name.replace(/ Firm$/, ' Group'), strength: rng.int(30, 70), size }
}

/** Older saves: give the made-up rivals' places to the world's companies, keeping how strong and big each one was. */
function matchRivals(b: Business, o: Ops, rng: Rng) {
  if (o.worldRivals) return
  o.worldRivals = true
  for (let i = 0; i < o.rivals.length; i++) {
    const r = o.rivals[i]
    if (r.companyId) continue
    const n = newRival(b, rng, o.rivals)
    if (n.companyId) o.rivals[i] = { ...n, strength: r.strength, size: r.size }
  }
}

export function newOps(b: Business, rng: Rng): Ops {
  const ops: Ops = {
    wages: 'market',
    benefits: 'none',
    quality: 'standard',
    rnd: 0,
    channel: 'mixed',
    hours: 'normal',
    dividends: 'none',
    focus: 'balanced',
    satisfaction: 55 + Math.round((b.reputation - 40) / 4),
    morale: 60,
    share: 0,
    rivals: [],
    innovation: 0,
    debt: 0,
    history: [],
  }
  const names = new Set<string>()
  ops.worldRivals = true
  while (ops.rivals.length < 3) {
    const r = newRival(b, rng, ops.rivals)
    if (!names.has(r.name)) {
      names.add(r.name)
      ops.rivals.push(r)
    }
  }
  ops.share = marketShare(b, ops)
  return ops
}

/** Settings as they stand; a business that hasn't had a year yet shows the defaults. */
export function opsOf(b: Business): Ops {
  return (
    b.ops ?? {
      wages: 'market',
      benefits: 'none',
      quality: 'standard',
      rnd: 0,
      channel: 'mixed',
      hours: 'normal',
      dividends: 'none',
      focus: 'balanced',
      satisfaction: 55,
      morale: 60,
      share: 0,
      rivals: [],
      innovation: 0,
      debt: 0,
      history: [],
    }
  )
}

const ensure = (b: Business, rng: Rng) => (b.ops ??= newOps(b, rng))

/** Main street shops can change their hours; offices and factories can't. */
export const hasHours = (b: Business) => BUSINESSES[b.type].category === 'main_street'
/** Funds, banks and media companies don't sell anything you can make cheaper or better here: media quality is set by the content budget. */
export const hasProduct = (b: Business) => !['fund', 'bank', 'pe', 'media'].includes(BUSINESSES[b.type].kind)
/** Investment firms and media companies have no lab: their edge is people, deals and shows. */
export const hasRnd = (b: Business) => !['fund', 'pe', 'media'].includes(BUSINESSES[b.type].kind)

// ---------- Industry averages ----------

const staffScale = (b: Business) => (['fund', 'bank', 'rnd'].includes(BUSINESSES[b.type].kind) ? Math.sqrt(b.scale) : b.scale)

export interface Benchmark {
  cogs: number
  wages: number
  rent: number
  marketing: number
  margin: number
}

/** What the cost of sales line is called: for a media company it's content and sports rights. */
export const cogsLabel = (b: Business) => (b.type === 'media_company' ? 'Content and rights' : 'Goods and supplies')

/** Typical shares of revenue for types without a per-location model, from big listed peers. */
const FLAT: Partial<Record<Business['type'], Benchmark>> = {
  // Big media spends most of its revenue on shows and sports rights.
  media_company: { cogs: 0.55, wages: 0.17, rent: 0.03, marketing: 0.06, margin: 0.18 },
  hedge_fund: { cogs: 0.1, wages: 0.35, rent: 0.03, marketing: 0.01, margin: 0.51 },
  private_equity: { cogs: 0.1, wages: 0.3, rent: 0.03, marketing: 0.01, margin: 0.56 },
  biotech: { cogs: 0.2, wages: 0.35, rent: 0.05, marketing: 0.1, margin: 0.3 },
}

/** What a typical business of this type and size spends, as shares of revenue. */
export function benchmark(b: Business): Benchmark {
  const def = BUSINESSES[b.type]
  const firm = isPractice(b) ? tierOf(b) : null
  // Types that earn from what they own (outlets, funds, drug pipelines) have no per-location sales to compare against.
  if (!firm && !def.revenue) return FLAT[b.type] ?? { cogs: 0.3, wages: 0.3, rent: 0.03, marketing: 0.03, margin: 0.34 }
  const revenue = Math.max(1, firm ? capacity(b) * firm.fee * b.scale * 0.9 : def.revenue * b.locations * b.scale * 0.9)
  const wages = firm ? (practiceStaff(b) * b.scale * def.wage * firm.wage + salariedPay(b)) / revenue : (def.staff * b.locations * staffScale(b) * def.wage) / revenue
  const rent = (def.rent * (firm?.rent ?? 1) * b.locations * Math.sqrt(b.scale)) / revenue
  const marketing = 0.03
  const cogs = def.cogs
  return { cogs, wages, rent, marketing, margin: 1 - cogs - wages - rent - marketing - (def.royalty ?? 0) }
}

// ---------- Market share ----------

const yourWeight = (b: Business, o: Ops) => ((b.reputation + o.satisfaction) / 2) * Math.sqrt(Math.max(0.1, b.locations * b.scale))
const rivalWeight = (r: Rival) => Math.max(1, r.strength) * Math.sqrt(Math.max(0.1, r.size))

export function marketShare(b: Business, o: Ops): number {
  const mine = yourWeight(b, o)
  const total = mine + o.rivals.reduce((sum, r) => sum + rivalWeight(r), 0)
  return total > 0 ? mine / total : 1
}

// ---------- The year's numbers ----------

function execTrait(b: Business, t: ExecTrait) {
  return Object.values(b.execs).some((e) => e?.trait === t)
}

/** Multiplies the year's revenue. 1 for a business on default settings. */
export function opsRevenue(b: Business, rng: Rng): number {
  const o = ensure(b, rng)
  let m = 1
  if (hasProduct(b)) {
    m *= 1 + (o.satisfaction - 55) / 400
    m *= QUALITY[o.quality].demand
    if (b.marketing !== 'none') m *= CHANNELS[o.channel].demand
    if (hasHours(b)) m *= HOURS[o.hours].demand
    m *= 1 + Math.max(-0.06, Math.min(0.1, (o.share - 0.25) * 0.3))
    m *= 1 + o.innovation / 500
    if (o.prime) m *= 1.08
  }
  if (o.focus === 'growth') m *= 1.04
  if (o.focus === 'profit') m *= 0.98
  if (o.focus === 'brand') m *= 0.99
  if (execTrait(b, 'visionary')) m *= 1.02
  if (execTrait(b, 'risk_taker')) m *= rng.float(0.88, 1.15)
  if (o.channel === 'social' && b.marketing !== 'none') m *= rng.float(0.97, 1.06)
  if (o.shock) {
    m *= o.shock
    delete o.shock
  }
  return m
}

/** Adjusts the year's costs for wages, benefits, quality, hours, R&D and loans. */
export function opsCosts(b: Business, lines: CostLines) {
  const o = b.ops
  if (!o) return
  const hours = hasHours(b) ? HOURS[o.hours].wages : 1
  const pinch = execTrait(b, 'penny_pincher') ? 0.98 : 1
  const profitFocus = o.focus === 'profit' ? 0.97 : 1
  lines.wages = Math.round(lines.wages * WAGES[o.wages].cost * hours * pinch)
  lines.benefits = Math.round(lines.wages * BENEFITS[o.benefits].cost)
  if (hasProduct(b)) lines.cogs = Math.round(lines.cogs * QUALITY[o.quality].cost * profitFocus * pinch)
  if (b.marketing !== 'none') lines.marketing = Math.max(0, Math.round(lines.marketing + lines.revenue * CHANNELS[o.channel].cost))
  if (o.focus === 'growth') lines.marketing = Math.round(lines.marketing * 1.25)
  if (o.prime) lines.rent = Math.round(lines.rent * 1.3)
  lines.rnd = hasRnd(b) ? Math.round(lines.revenue * o.rnd) : 0
  lines.interest = Math.round(o.debt * LOAN_RATE)
}

/** Sandbox performance: the company grows or shrinks every year. */
export function forcedGrowth(b: Business) {
  const f = b.ops?.forced
  if (!f) return
  const lvl = FORCED_LEVELS.find((l) => l.value === f)!
  b.scale = Math.max(0.1, b.scale * (1 + lvl.growth))
  if (b.ops) {
    b.ops.satisfaction = clamp(b.ops.satisfaction + f * 3)
    b.ops.morale = clamp(b.ops.morale + f * 3)
  }
  b.reputation = clamp(b.reputation + f * 2)
}

// ---------- Health grade ----------

export const letter = (score: number) => (score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : score >= 35 ? 'D' : 'F')

export interface Health {
  grade: string
  score: number
  parts: { label: string; score: number; note: string }[]
  drag: string
}

const pct = (n: number) => `${Math.round(n * 100)}%`

export function health(b: Business): Health {
  const o = opsOf(b)
  const y = b.lastYear
  const bench = benchmark(b)
  const margin = y.revenue ? y.profit / y.revenue : 0
  const prev = o.history.length >= 2 ? o.history[o.history.length - 2] : null
  const growth = prev && prev.revenue > 0 ? y.revenue / prev.revenue - 1 : 0
  const burn = -y.profit
  const runway = burn > 0 ? Math.max(0, b.cash) / burn : Infinity
  const parts = [
    { label: 'Profit margin', score: clamp(55 + (margin - bench.margin) * 250), note: `Margin ${pct(margin)} vs ${pct(bench.margin)} for a typical ${BUSINESSES[b.type].name.toLowerCase()}` },
    { label: 'Growth', score: clamp(55 + growth * 150), note: prev ? `Revenue ${growth >= 0 ? 'up' : 'down'} ${pct(Math.abs(growth))} on last year` : 'Not enough history yet' },
    { label: 'Customers', score: o.satisfaction, note: `Customer satisfaction is ${Math.round(o.satisfaction)}` },
    { label: 'Staff', score: o.morale, note: `Staff morale is ${Math.round(o.morale)}` },
    {
      label: 'Cash',
      score: b.cash < 0 ? 5 : runway === Infinity ? 85 : clamp(runway * 25),
      note: b.cash < 0 ? 'The business is overdrawn' : runway === Infinity ? 'Profitable, with cash in the bank' : `Cash lasts ${runway.toFixed(1)} years at this rate of loss`,
    },
  ]
  const score = Math.round(parts[0].score * 0.3 + parts[1].score * 0.2 + parts[2].score * 0.2 + parts[3].score * 0.15 + parts[4].score * 0.15)
  // The worst cost line, compared to the industry, is usually the clearest thing to fix.
  const lines = b.books[b.books.length - 1]
  let drag = [...parts].sort((a, c) => a.score - c.score)[0].note
  if (lines && lines.revenue > 0 && parts[0].score < 50) {
    const over = (
      [
        ['Wages', (lines.wages + (lines.benefits ?? 0)) / lines.revenue, bench.wages],
        [cogsLabel(b), lines.cogs / lines.revenue, bench.cogs],
        ['Rent', lines.rent / lines.revenue, bench.rent],
        ['Marketing', lines.marketing / lines.revenue, bench.marketing],
        ['Executive salaries', lines.execPay / lines.revenue, 0],
      ] as [string, number, number][]
    ).sort((a, c) => c[1] - c[2] - (a[1] - a[2]))[0]
    if (over[1] > over[2] + 0.03)
      drag = over[2]
        ? `${over[0]} are ${pct(over[1])} of revenue, versus ${pct(over[2])} for a typical ${BUSINESSES[b.type].name.toLowerCase()}`
        : `${over[0]} eat ${pct(over[1])} of revenue. That's a lot of execs for a company this size`
  }
  return { grade: letter(score), score, parts, drag }
}

// ---------- Executives ----------

const FIRST = ['Alex', 'Jordan', 'Morgan', 'Priya', 'Victor', 'Dana', 'Rafael', 'Mei', 'Grant', 'Imani', 'Hugo', 'Sasha', 'Nadia', 'Theo', 'Elena', 'Kofi']
const LAST = ['Whitfield', 'Okoro', 'Lindqvist', 'Castillo', 'Tanaka', 'Brennan', 'Adeyemi', 'Kowalski', 'Sterling', 'Moreau', 'Haddad', 'Novak']

export const execName = (rng: Rng) => `${rng.pick(FIRST)} ${rng.pick(LAST)}`
export const randomTrait = (rng: Rng) => rng.pick(TRAIT_IDS)

/** Skill is a guess until they've worked a year for you (or always, in sandbox). */
export const skillKnown = (s: GameState, e: Exec) => !!s.sandbox || e.since === undefined || s.character.age - e.since >= 1

/** Revenue growth that counts as a normal year: small companies grow fast, giants slowly; tech and labs faster. */
export function normalGrowth(b: Business): number {
  const r = b.lastYear.revenue
  const base = r < 5e6 ? 0.15 : r < 100e6 ? 0.1 : r < 2e9 ? 0.07 : r < 50e9 ? 0.05 : 0.04
  const kind = BUSINESSES[b.type].kind
  return kind === 'growth' || kind === 'rnd' ? base * 1.6 : base
}

/** 0-100 for what this exec's part of the business did last year. */
function execResult(s0: GameState, b: Business, role: ExecRole, o: Ops, bench: Benchmark): { score: number; review: string } {
  const y = b.lastYear
  const prev = o.history.length >= 2 ? o.history[o.history.length - 2] : null
  const raw = prev && prev.revenue > 0 ? y.revenue / prev.revenue - 1 : 0
  // Judged against what's normal for a company this size in this industry: a giant growing 5% is doing fine.
  const norm = normalGrowth(b)
  const growth = raw - norm
  const books = b.books[b.books.length - 1]
  switch (role) {
    case 'ceo': {
      const margin = y.revenue ? y.profit / y.revenue : 0
      return {
        score: clamp(65 + growth * 120 + (margin - bench.margin) * 150 + (b.board ? (b.board.confidence - 50) / 3 : 0)),
        review: `Revenue ${raw >= 0 ? 'grew' : 'fell'} ${pct(Math.abs(raw))} (normal for its size: ${pct(norm)}) with ${aOrAn(pct(margin))} margin.`,
      }
    }
    case 'cfo': {
      // Judged on running costs, not the exec and owner salaries you chose to pay.
      const ratio = books && books.revenue ? (books.revenue - books.netIncome - books.execPay - books.ownerPay - (books.interest ?? 0)) / books.revenue : 1
      const typical = 1 - bench.margin
      const saved = Math.round((typical - ratio) * (books?.revenue ?? 0))
      return {
        score: clamp(65 + (typical - ratio) * 300),
        review: saved >= 0 ? `Costs came in ${fmtMoney(saved)} under a typical company this size.` : `Costs ran ${fmtMoney(-saved)} over a typical company this size.`,
      }
    }
    case 'coo':
      return {
        score: clamp((o.satisfaction + o.morale) / 2 + 12),
        review: `Customers ${Math.round(o.satisfaction)}, staff morale ${Math.round(o.morale)}${o.turnover ? `, ${pct(o.turnover)} staff turnover` : ''}.`,
      }
    case 'cto':
      return BUSINESSES[b.type].kind === 'growth' || BUSINESSES[b.type].kind === 'rnd'
        ? { score: clamp(55 + growth * 100 + o.innovation / 4), review: `Growth ${pct(raw)} (normal ${pct(norm)}); innovation at ${Math.round(o.innovation)}.` }
        : { score: clamp(55 + o.innovation / 2), review: `Innovation at ${Math.round(o.innovation)}. Systems ran smoothly.` }
    case 'cmo':
      return { score: clamp(65 + growth * 140 + (o.share - 0.3) * 60), review: `Revenue ${raw >= 0 ? 'up' : 'down'} ${pct(Math.abs(raw))} (normal ${pct(norm)}); market share ${pct(o.share)}.` }
    case 'lead': {
      const margin = y.revenue ? y.profit / y.revenue : 0
      const k = kpis(s0, b)[0]
      return {
        score: clamp(65 + growth * 80 + (margin - bench.margin) * 100 + (b.reputation - 50) / 4),
        review: `Revenue ${raw >= 0 ? 'up' : 'down'} ${pct(Math.abs(raw))}${k ? `; ${k.label.toLowerCase()} ${k.value}` : ''}.`,
      }
    }
  }
}

/** Yearly grades, skill drift and the drama that comes with it. Returns events worth a popup. */
function reviewExecs(s: GameState, b: Business, rng: Rng, o: Ops): { eventId: string; role: ExecRole }[] {
  const bench = benchmark(b)
  const drama: { eventId: string; role: ExecRole }[] = []
  for (const role of Object.keys(b.execs) as ExecRole[]) {
    const e = b.execs[role]
    if (!e) continue
    e.trait ??= randomTrait(rng)
    e.since ??= s.character.age - 1
    const before = e.skill
    e.skill = clamp(e.skill + rng.int(-3, 4) + (e.notice ? 3 : 0) + (e.trait === 'visionary' ? 1 : 0))
    e.trend = e.skill - before
    const r = execResult(s, b, role, o, bench)
    e.score = Math.round(e.skill * 0.5 + r.score * 0.5)
    e.grade = letter(e.score)
    e.review = r.review
    if (e.notice) {
      delete e.notice
      if (e.score < 50 && rng.chance(0.5)) {
        addLog(s, `${e.name}, the ${execTitle(b, role)} of ${b.name}, quit after being put on notice.`, 'neutral')
        delete b.execs[role]
        if (role === 'ceo') b.ceo = true
        continue
      }
    }
    // Pay against the going rate: stars paid well stay sharp, badly underpaid ones coast and eventually leave.
    const paid = e.salary / execSalary(b, e.skill)
    if (paid >= 1.25) e.skill = clamp(e.skill + 1)
    else if (paid < 0.6) e.skill = clamp(e.skill - 1)
    if (paid < 0.5 && e.trait !== 'loyal' && rng.chance(0.1)) {
      addLog(s, `${e.name}, the ${execTitle(b, role)} of ${b.name}, left for a job that pays the going rate.`, 'bad')
      delete b.execs[role]
      if (role === 'ceo') b.ceo = true
      continue
    }
    if (e.score >= 75 && e.trait !== 'loyal' && paid < 1.3 && rng.chance(0.15)) drama.push({ eventId: 'exec_poached', role })
    else if (e.score >= 50 && paid < 0.95 && rng.chance(paid < 0.7 ? 0.5 : 0.25)) drama.push({ eventId: 'exec_raise', role })
    else if (e.trait === 'schemer' && rng.chance(0.15)) drama.push({ eventId: 'exec_scheme', role })
  }
  return drama
}

// ---------- After the books close ----------

/** Updates customers, staff, rivals and execs once the year's numbers are in. Returns dividends paid to you. */
export function opsTick(s: GameState, b: Business, rng: Rng): number {
  const o = ensure(b, rng)
  const exec = (r: ExecRole) => b.execs[r]?.skill ?? 0
  const trait = (t: ExecTrait) => execTrait(b, t)

  // Staff
  const staffing = b.staffing === 'lean' ? -10 : b.staffing === 'generous' ? 8 : 0
  const moraleTarget =
    64 + WAGES[o.wages].morale + BENEFITS[o.benefits].morale + staffing + (hasHours(b) ? HOURS[o.hours].morale : 0) + exec('coo') / 10 + (trait('penny_pincher') ? -4 : 0) + (trait('loyal') ? 3 : 0)
  o.morale = clamp(Math.round(o.morale + (moraleTarget - o.morale) * 0.4 + rng.int(-3, 3)))
  o.turnover = Math.max(0.03, Math.min(0.6, 0.45 - o.morale / 250))

  // Customers
  const price = b.price === 'budget' ? 4 : b.price === 'premium' ? (o.quality === 'top' ? 2 : -4) : 0
  const satTarget =
    58 +
    (hasProduct(b) ? QUALITY[o.quality].satisfaction : 0) +
    price +
    (b.staffing === 'lean' ? -8 : b.staffing === 'generous' ? 6 : 0) +
    (o.morale - 60) / 4 +
    (hasHours(b) ? HOURS[o.hours].satisfaction : 0) +
    exec('coo') / 12 +
    (b.reputation - 50) / 10 +
    (o.prime ? 3 : 0)
  o.satisfaction = clamp(Math.round(o.satisfaction + (satTarget - o.satisfaction) * 0.4 + rng.int(-3, 3)))
  b.reputation = clamp(b.reputation + (o.satisfaction - 60) / 30 + (o.focus === 'brand' ? 2 : 0) + (b.marketing !== 'none' ? CHANNELS[o.channel].reputation : 0))

  // R&D builds up slowly and fades without spending.
  o.innovation = clamp(o.innovation * 0.9 + o.rnd * 120 + exec('cto') / 40 + (trait('visionary') ? 3 : 0))
  if (o.innovation > 30 && BUSINESSES[b.type].kind === 'growth') b.scale *= 1 + o.innovation / 1000

  // Rivals come and go.
  matchRivals(b, o, rng)
  for (const r of o.rivals) {
    r.strength = clamp(r.strength + rng.int(-6, 6))
    r.size = Math.max(0.3, Math.round(r.size * (1 + rng.float(-0.1, 0.15)) * 10) / 10)
  }
  const gone = o.rivals.filter((r) => r.strength < 12)
  for (const r of gone) {
    // Big companies don't go under over one market; they pull out of it.
    addLog(
      s,
      r.companyId
        ? `${r.name} pulled out of ${b.name}'s market after losing ground. Their customers are coming to you.`
        : `${r.name}, a rival of ${b.name}, went out of business. Their customers are coming to you.`,
      'good',
    )
    o.shock = (o.shock ?? 1) * 1.08
  }
  o.rivals = o.rivals.filter((r) => r.strength >= 12)
  if (o.rivals.length < 4 && rng.chance(o.rivals.length < 2 ? 0.5 : 0.1)) {
    const r = newRival(b, rng, o.rivals)
    if (!o.rivals.some((x) => x.name === r.name)) {
      o.rivals.push(r)
      addLog(
        s,
        r.companyId
          ? `${r.name} moved into ${b.name}'s market.`
          : BUSINESSES[b.type].sector === 'finance'
            ? `A new rival firm, ${r.name}, is going after ${b.name}'s clients.`
            : `A new competitor, ${r.name}, opened near ${b.name}.`,
        'neutral',
      )
    }
  }
  o.share = marketShare(b, o)

  // Dividends come out of profit once the rainy-day reserve is covered.
  let mine = 0
  // A division's profit goes to its parent, not to you.
  const payout = b.parentId ? 0 : Math.round(Math.max(0, b.lastYear.profit) * DIVIDENDS[o.dividends].share)
  if (payout > 0 && b.cash - payout >= reserve(b)) {
    distribute(b, payout)
    mine = Math.round(payout * b.ownership)
    if (b.board) b.board.confidence = clamp(b.board.confidence + 2)
  }

  o.history = [...o.history, { age: s.character.age, revenue: b.lastYear.revenue, profit: b.lastYear.profit, satisfaction: o.satisfaction, morale: o.morale, share: o.share }].slice(-40)

  if (o.boardLocked && b.board) b.board.confidence = Math.max(b.board.confidence, 80)

  const drama = reviewExecs(s, b, rng, o)
  yearInReview(s, b, o)
  pickDrama(s, b, rng, o, drama)
  return mine
}

/** A letter at year end from the CFO (or your bookkeeper) on what moved the numbers. */
function yearInReview(s: GameState, b: Business, o: Ops) {
  if (b.lastYear.revenue === 0 && b.lastYear.costs === 0) return
  const h = health(b)
  const from = b.execs.cfo ? `${b.execs.cfo.name}, CFO` : `${b.name} bookkeeping`
  const execs = (Object.keys(b.execs) as ExecRole[]).filter((r) => b.execs[r]?.grade)
  const best = [...execs].sort((x, y) => (b.execs[y]!.score ?? 0) - (b.execs[x]!.score ?? 0))[0]
  const lines = [
    `Revenue: ${fmtMoney(b.lastYear.revenue)}. Profit: ${fmtMoney(b.lastYear.profit)}.`,
    `Overall health: ${h.grade}. Biggest issue: ${h.drag}.`,
    `Customer satisfaction ${Math.round(o.satisfaction)}, staff morale ${Math.round(o.morale)}, market share ${pct(o.share)}.`,
  ]
  if (best) lines.push(`Top performer: ${b.execs[best]!.name} (${execTitle(b, best)}, grade ${b.execs[best]!.grade}).`)
  mail(s, from, `${b.name}: year in review`, lines.join('\n'), h.score >= 65 ? 'good' : h.score < 40 ? 'bad' : 'neutral')
}

/** At most one business popup a year, across all your companies. */
function pickDrama(s: GameState, b: Business, rng: Rng, o: Ops, execDrama: { eventId: string; role: ExecRole }[]) {
  if (s.flags.ops_event_age === s.character.age || !b.ceo) return
  const options: { eventId: string; role?: ExecRole }[] = [...execDrama]
  if (o.morale < 30) options.push({ eventId: 'biz_strike' })
  if (hasProduct(b) && o.quality === 'cheap' && rng.chance(0.2)) options.push({ eventId: 'biz_supplier_scandal' })
  if (b.marketing !== 'none' && (o.channel === 'social' || o.channel === 'influencers') && rng.chance(0.15)) options.push({ eventId: 'biz_viral_ad' })
  if (o.rivals.length && rng.chance(0.1)) options.push({ eventId: 'biz_price_war' })
  if (!b.listing && b.value > 1_000_000 && rng.chance(0.06)) options.push({ eventId: 'biz_buyout_offer' })
  if (!options.length) return
  const pick = rng.pick(options)
  s.flags.ops_event_age = s.character.age
  s.flags.ops_biz = b.id
  if (pick.role) s.flags.ops_role = pick.role
  else delete s.flags.ops_role
  s.scheduled.push({ eventId: pick.eventId, atAge: s.character.age })
}

// ---------- Actions ----------

const biz = (s: GameState, id: string) => s.businesses.find((b) => b.id === id)
const run = (s: GameState, id: string) => {
  const b = biz(s, id)
  return b && b.ceo ? b : undefined
}

/** How much the business can borrow: a year of revenue, or its startup cost when it's new. */
export const loanLimit = (b: Business) => Math.round(Math.max(BUSINESSES[b.type].startup, b.lastYear.revenue) * 1.5)

export function rivalPrice(b: Business, r: Rival): number {
  const o = opsOf(b)
  // Priced on the business itself, not the cash sitting in your account.
  const worth = Math.max(0, valuation(b) - Math.max(0, b.cash))
  const ratio = rivalWeight(r) / Math.max(1, yourWeight(b, o))
  return Math.round(Math.max(BUSINESSES[b.type].startup * ratio, worth * ratio * 0.8) / 1000) * 1000
}

// One-time moves scale with the company: a big firm's refit or recruiting drive costs per head, not per shop.
const STAFF_RANK = { lean: 0, normal: 1, generous: 2 } as const
/** Changing the staffing level is a real move: cuts hurt morale and make the news, hiring costs recruiting fees. */
export function staffingMove(s: GameState, id: string, to: Business['staffing'] | undefined): Outcome | null | undefined {
  const b = s.businesses.find((x) => x.id === id)
  if (!b || !to || to === b.staffing) return undefined
  const steps = STAFF_RANK[to] - STAFF_RANK[b.staffing]
  const with_ = (f: (x: Business, o: ReturnType<typeof opsOf>) => void) => (g: GameState) => {
    const x = g.businesses.find((y) => y.id === id)!
    f(x, opsOf(x))
  }
  if (steps < 0)
    return {
      text: `${b.name} laid off ${steps < -1 ? 'a third' : 'a fifth'} of its staff. The ones left are scared, and the local news ran the story.`,
      tone: 'neutral',
      apply: with_((x, o) => {
        o.morale = clamp(o.morale - 18 * -steps)
        x.reputation = clamp(x.reputation - 4 * -steps)
      }),
    }
  const cost = hireCost(b) * steps
  if (cashFor(s, b) < cost) return null
  return {
    text: `${b.name} went on a hiring spree. Recruiting cost ${fmtMoney(cost)}.`,
    tone: 'good',
    apply: with_((x, o) => {
      x.cash -= cost
      o.morale = clamp(o.morale + 8 * steps)
    }),
  }
}
export const renovateCost = (b: Business) => Math.round(Math.max(Math.max(BUSINESSES[b.type].expand, BUSINESSES[b.type].startup) * 0.25 * b.locations, staffCount(b) * 15_000))
export const hireCost = (b: Business) => Math.round(Math.max(BUSINESSES[b.type].wage * BUSINESSES[b.type].staff * b.locations, BUSINESSES[b.type].wage * staffCount(b)) * 0.25)
export const relocateCost = (b: Business) => Math.round(Math.max(Math.max(BUSINESSES[b.type].expand, BUSINESSES[b.type].startup) * 0.5, staffCount(b) * 10_000))

export type ReviewKind = 'raise' | 'bonus' | 'notice'

export type OpsAction =
  | { type: 'biz_ops'; businessId: string; set: Partial<OpsSettings> }
  | { type: 'biz_borrow'; businessId: string; amount: number }
  | { type: 'biz_repay'; businessId: string }
  | { type: 'biz_layoffs'; businessId: string }
  | { type: 'biz_hiring_spree'; businessId: string }
  | { type: 'biz_renovate'; businessId: string }
  | { type: 'biz_relocate'; businessId: string }
  | { type: 'biz_acquire'; businessId: string; rival: string; pay?: AcquirePay }
  | { type: 'exec_review'; businessId: string; role: ExecRole; kind: ReviewKind }
  | { type: 'exec_pay'; businessId: string; role: ExecRole; salary: number }
  | { type: 'exec_promote'; businessId: string; role: ExecRole }
  | { type: 'exec_headhunt'; businessId: string; role: ExecRole }

export function opsAction(s: GameState, rng: Rng, a: OpsAction): Outcome | null {
  // You review a hired CEO as chairman; everything else needs you running the company.
  const b = (a.type === 'exec_review' || a.type === 'exec_pay') && a.role === 'ceo' ? biz(s, a.businessId) : run(s, a.businessId)
  if (!b) return null
  const id = b.id
  const with_ = (f: (x: Business, o: Ops) => void) => (g: GameState) => {
    const x = biz(g, id)!
    f(x, ensure(x, rng))
  }
  switch (a.type) {
    case 'biz_ops':
      // The brand picks a franchisee's suppliers and its ads.
      if (b.shop?.brand || b.type === 'franchise') {
        if ((a.set.quality && a.set.quality !== opsOf(b).quality) || (a.set.channel && a.set.channel !== opsOf(b).channel)) return null
      }
      return { text: '', apply: with_((_x, o) => Object.assign(o, a.set)) }
    case 'biz_borrow': {
      const o = opsOf(b)
      if (a.amount <= 0 || o.debt + a.amount > loanLimit(b)) return null
      return {
        text: `${b.name} took out a ${fmtMoney(a.amount)} business loan at ${Math.round(LOAN_RATE * 100)}%.`,
        tone: 'neutral',
        apply: with_((x, ox) => {
          ox.debt += a.amount
          x.cash += a.amount
          x.period.borrowed = (x.period.borrowed ?? 0) + a.amount
        }),
      }
    }
    case 'biz_repay': {
      const o = opsOf(b)
      const pay = Math.min(o.debt, Math.max(0, b.cash))
      if (pay <= 0) return null
      return {
        text: pay >= o.debt ? `${b.name} paid off its business loan.` : `${b.name} paid ${fmtMoney(pay)} toward its loan.`,
        tone: 'good',
        apply: with_((x, ox) => {
          ox.debt -= pay
          x.cash -= pay
          x.period.borrowed = (x.period.borrowed ?? 0) - pay
        }),
      }
    }
    case 'biz_layoffs':
      if (b.staffing === 'lean') return null
      return {
        text: `${b.name} laid off a fifth of its staff. The ones left are scared, and the local news ran the story.`,
        tone: 'neutral',
        apply: with_((x, o) => {
          x.staffing = x.staffing === 'generous' ? 'normal' : 'lean'
          o.morale = clamp(o.morale - 18)
          x.reputation = clamp(x.reputation - 4)
        }),
      }
    case 'biz_hiring_spree': {
      if (b.staffing === 'generous') return null
      const cost = hireCost(b)
      if (cashFor(s, b) < cost) return null
      return {
        text: `${b.name} went on a hiring spree. Recruiting cost ${fmtMoney(cost)}.`,
        tone: 'good',
        apply: with_((x, o) => {
          x.staffing = x.staffing === 'lean' ? 'normal' : 'generous'
          x.cash -= cost
          o.morale = clamp(o.morale + 8)
        }),
      }
    }
    case 'biz_renovate': {
      const cost = renovateCost(b)
      if (cashFor(s, b) < cost) return null
      return {
        text: `You renovated ${b.name} for ${fmtMoney(cost)}. It looks brand new.`,
        tone: 'good',
        apply: with_((x, o) => {
          x.cash -= cost
          x.equipment += cost
          x.period.capex += cost
          o.satisfaction = clamp(o.satisfaction + 10)
          x.reputation = clamp(x.reputation + 5)
        }),
      }
    }
    case 'biz_relocate': {
      const cost = relocateCost(b)
      if (opsOf(b).prime || cashFor(s, b) < cost) return null
      return {
        text: `${b.name} moved to a busier, pricier part of town for ${fmtMoney(cost)}. Rent is up 30%, and so is the foot traffic.`,
        tone: 'good',
        apply: with_((x, o) => {
          x.cash -= cost
          x.equipment += cost
          x.period.capex += cost
          o.prime = true
        }),
      }
    }
    case 'biz_acquire':
      return acquireRival(s, rng, b.id, a.rival, a.pay)
    case 'exec_review': {
      const e = b.execs[a.role]
      if (!e || (a.role === 'ceo' && b.ceo)) return null
      if (a.kind === 'raise')
        return {
          text: `You gave ${e.name} a 10% raise. They were thrilled.`,
          tone: 'good',
          apply: with_((x) => {
            const y = x.execs[a.role]!
            y.salary = Math.round(y.salary * 1.1)
            y.skill = clamp(y.skill + 1)
            y.notice = false
          }),
        }
      if (a.kind === 'bonus') {
        const bonus = Math.round(e.salary * 0.25)
        if (cashFor(s, b) < bonus) return null
        return {
          text: `You paid ${e.name} a ${fmtMoney(bonus)} bonus.`,
          tone: 'good',
          apply: with_((x, o) => {
            x.cash -= bonus
            x.execs[a.role]!.skill = clamp(x.execs[a.role]!.skill + 2)
            o.morale = clamp(o.morale + 2)
          }),
        }
      }
      return { text: `You put ${e.name} on notice. Improve this year, or else.`, tone: 'neutral', apply: with_((x) => void (x.execs[a.role]!.notice = true)) }
    }
    case 'exec_pay': {
      const e = b.execs[a.role]
      const market = execSalary(b, e?.skill ?? 50)
      if (!e || (a.role === 'ceo' && b.ceo) || a.salary === e.salary || a.salary < market * 0.5 || a.salary > market * 3) return null
      const ratio = a.salary / e.salary
      if (ratio < 0.9 && rng.chance(0.35))
        return {
          text: `You cut ${e.name}'s pay to ${fmtMoney(a.salary)}. They quit the same week.`,
          tone: 'bad',
          apply: with_((x) => {
            delete x.execs[a.role]
            if (a.role === 'ceo') x.ceo = true
          }),
        }
      return {
        text:
          ratio > 1
            ? `You raised ${e.name}'s pay to ${fmtMoney(a.salary)} a year${a.salary >= market ? ', at or above the going rate for a company this size' : ''}.`
            : `You cut ${e.name}'s pay to ${fmtMoney(a.salary)} a year. They took it badly.`,
        tone: ratio > 1 ? 'good' : 'neutral',
        apply: with_((x, o) => {
          const y = x.execs[a.role]!
          y.salary = a.salary
          if (ratio >= 1.2) y.skill = clamp(y.skill + 1)
          if (ratio > 1) y.notice = false
          else o.morale = clamp(o.morale - 3)
        }),
      }
    }
    case 'exec_promote': {
      if (b.execs[a.role]) return null
      const skill = rng.int(40, 68)
      const exec: Exec = { name: execName(rng), skill, salary: Math.round(execSalary(b, skill) * 0.75), trait: rng.chance(0.6) ? 'loyal' : randomTrait(rng), since: s.character.age }
      return {
        text: `You promoted ${exec.name} from inside ${b.name} to ${execTitle(b, a.role)}. They know the place and came cheap.`,
        tone: 'good',
        apply: with_((x, o) => {
          x.execs[a.role] = exec
          o.morale = clamp(o.morale + 4)
          if (a.role === 'ceo') {
            x.ceo = false
            x.ownerPay = 0
          }
        }),
      }
    }
    case 'exec_headhunt': {
      if (b.execs[a.role]) return null
      const skill = rng.int(80, 96)
      const salary = Math.round(execSalary(b, skill) * 1.6)
      const signing = Math.round(salary * 0.5)
      if (cashFor(s, b) < signing) return null
      const exec: Exec = { name: execName(rng), skill, salary, trait: randomTrait(rng), since: s.character.age }
      return {
        text: `A headhunter landed ${exec.name}, a star ${execTitle(b, a.role)}, for ${fmtMoney(salary)} a year plus a ${fmtMoney(signing)} signing bonus.`,
        tone: 'good',
        apply: with_((x) => {
          x.cash -= signing
          x.execs[a.role] = exec
          if (a.role === 'ceo') {
            x.ceo = false
            x.ownerPay = 0
          }
        }),
      }
    }
  }
}

export const OPS_TYPES: string[] = [
  'biz_ops',
  'biz_borrow',
  'biz_repay',
  'biz_layoffs',
  'biz_hiring_spree',
  'biz_renovate',
  'biz_relocate',
  'biz_acquire',
  'exec_review',
  'exec_pay',
  'exec_promote',
  'exec_headhunt',
]

export function opsKey(a: OpsAction): string | null {
  switch (a.type) {
    case 'biz_layoffs':
    case 'biz_hiring_spree':
    case 'biz_renovate':
      return `${a.type}:${a.businessId}`
    case 'exec_review':
      return `exec_review:${a.businessId}:${a.role}:${a.kind}`
    case 'exec_pay':
      return `exec_pay:${a.businessId}:${a.role}`
    default:
      return null
  }
}

/** Severance and a morale hit when you fire a good exec. Applied by business.ts's fireExec. */
export function onFire(b: Business, e: Exec) {
  const severance = Math.round(e.salary * 0.5)
  b.cash -= severance
  if (b.ops && (e.score ?? 0) >= 65) b.ops.morale = clamp(b.ops.morale - 6)
  return severance
}

// ---------- Events ----------

const focusBiz = (s: GameState) => s.businesses.find((b) => b.id === s.flags.ops_biz)
const fb = (s: GameState) => focusBiz(s)!
const role = (s: GameState) => s.flags.ops_role as ExecRole
const ex = (s: GameState) => fb(s).execs[role(s)]
const onBiz = (s: GameState, f: (b: Business, o: Ops) => void) => {
  const id = s.flags.ops_biz
  return (g: GameState) => {
    const b = g.businesses.find((x) => x.id === id)
    if (b?.ops) f(b, b.ops)
  }
}
const onExec = (s: GameState, f: (e: Exec, b: Business) => void) => {
  const id = s.flags.ops_biz
  const r = role(s)
  return (g: GameState) => {
    const b = g.businesses.find((x) => x.id === id)
    const e = b?.execs[r]
    if (b && e) f(e, b)
  }
}
const hasFocus = (s: GameState) => !!focusBiz(s)?.ops
const hasExec = (s: GameState) => hasFocus(s) && !!ex(s)

export const OPS_EVENTS: GameEvent[] = [
  {
    id: 'biz_strike',
    scheduledOnly: true,
    when: hasFocus,
    text: (s) => `The staff at ${fb(s).name} walked out on strike. They want better pay and conditions.`,
    choices: [
      {
        label: 'Give them raises',
        resolve: (s) => ({
          text: `You agreed to raises at ${fb(s).name}. Everyone's back at work.`,
          tone: 'good',
          apply: onBiz(s, (_b, o) => {
            o.wages = o.wages === 'low' ? 'market' : 'high'
            o.morale = clamp(o.morale + 25)
          }),
        }),
      },
      {
        label: 'Wait them out',
        resolve: (s) => ({
          text: `The strike dragged on for weeks. ${fb(s).name} lost a lot of sales.`,
          tone: 'bad',
          apply: onBiz(s, (b, o) => {
            o.shock = (o.shock ?? 1) * 0.75
            o.morale = clamp(o.morale + 5)
            b.reputation = clamp(b.reputation - 4)
          }),
        }),
      },
      {
        label: 'Replace them all',
        resolve: (s) => ({
          text: `You fired the strikers and hired replacements. The press was brutal.`,
          tone: 'bad',
          apply: onBiz(s, (b, o) => {
            o.morale = 45
            o.satisfaction = clamp(o.satisfaction - 10)
            b.reputation = clamp(b.reputation - 12)
          }),
        }),
      },
    ],
  },
  {
    id: 'biz_supplier_scandal',
    scheduledOnly: true,
    when: hasFocus,
    text: (s) => `A reporter found out the cheap supplies at ${fb(s).name} are dangerously low quality.`,
    choices: [
      {
        label: 'Recall and switch suppliers',
        resolve: (s) => ({
          text: `You recalled everything and switched to better suppliers. Expensive, but honest.`,
          tone: 'neutral',
          apply: onBiz(s, (b, o) => {
            b.cash -= Math.round(b.lastYear.revenue * 0.05)
            o.quality = 'standard'
            b.reputation = clamp(b.reputation - 3)
          }),
        }),
      },
      {
        label: 'Deny everything',
        resolve: (s, rng) =>
          rng.chance(0.5)
            ? { text: 'The story blew over.', tone: 'neutral' }
            : {
                text: `It blew up. Customers are avoiding ${fb(s).name}.`,
                tone: 'bad',
                apply: onBiz(s, (b, o) => {
                  b.reputation = clamp(b.reputation - 20)
                  o.satisfaction = clamp(o.satisfaction - 15)
                  o.shock = (o.shock ?? 1) * 0.8
                }),
              },
      },
    ],
  },
  {
    id: 'biz_viral_ad',
    scheduledOnly: true,
    when: hasFocus,
    text: () => '',
    resolve: (s) => ({
      text: `An ad for ${fb(s).name} went viral. Lines are out the door.`,
      tone: 'good',
      stats: { happiness: 4 },
      apply: onBiz(s, (b, o) => {
        o.shock = (o.shock ?? 1) * 1.25
        b.reputation = clamp(b.reputation + 5)
      }),
    }),
  },
  {
    id: 'biz_price_war',
    scheduledOnly: true,
    when: (s) => hasFocus(s) && opsOf(fb(s)).rivals.length > 0,
    text: (s) => `${[...opsOf(fb(s)).rivals].sort((a, b) => b.strength - a.strength)[0].name} slashed their prices to steal ${fb(s).name}'s customers.`,
    choices: [
      {
        label: 'Match their prices',
        resolve: (s) => ({ text: 'You matched them. Margins took a hit, but you kept your customers.', tone: 'neutral', apply: onBiz(s, (_b, o) => void (o.shock = (o.shock ?? 1) * 0.9)) }),
      },
      {
        label: 'Compete on quality instead',
        resolve: (s) => ({
          text: 'You doubled down on quality. Your loyal customers stayed.',
          tone: 'neutral',
          apply: onBiz(s, (_b, o) => {
            o.quality = 'top'
            o.shock = (o.shock ?? 1) * 0.95
          }),
        }),
      },
      {
        label: 'Ignore it',
        resolve: (s, rng) =>
          rng.chance(0.5)
            ? {
                text: "Their price cuts didn't last. They nearly went broke.",
                tone: 'good',
                apply: onBiz(s, (_b, o) => {
                  const r = [...o.rivals].sort((a, b) => b.strength - a.strength)[0]
                  r.strength = clamp(r.strength - 20)
                }),
              }
            : { text: 'You lost a lot of customers to them this year.', tone: 'bad', apply: onBiz(s, (_b, o) => void (o.shock = (o.shock ?? 1) * 0.82)) },
      },
    ],
  },
  {
    id: 'biz_buyout_offer',
    scheduledOnly: true,
    when: (s) => hasFocus(s) && !fb(s).listing,
    text: (s) => `A bigger company wants to buy ${fb(s).name} for ${fmtMoney(Math.round(valuation(fb(s)) * 1.4))}, 40% more than it's worth.`,
    choices: [
      {
        label: 'Sell',
        resolve: (s) => {
          const b = fb(s)
          const sale = sellBusiness(s, b.id)
          if (!sale) return { text: 'The deal fell through.', tone: 'neutral' }
          const bonus = Math.round(valuation(b) * 0.4 * b.ownership)
          return {
            ...sale,
            text: `You sold ${b.name} to the buyer for a 40% premium. Your share came to ${fmtMoney((sale.money ?? 0) + bonus)}.`,
            money: (sale.money ?? 0) + bonus,
            capitalGain: (sale.capitalGain ?? 0) + bonus,
          }
        },
      },
      { label: "It's not for sale", resolve: (s) => ({ text: `You turned the offer down. ${fb(s).name} stays yours.`, tone: 'neutral' }) },
    ],
  },
  {
    id: 'exec_poached',
    scheduledOnly: true,
    when: hasExec,
    text: (s) => `A rival is trying to poach ${ex(s)!.name}, your star ${execTitle(fb(s), role(s))} at ${fb(s).name}, with a 30% raise.`,
    choices: [
      { label: 'Counter with a 35% raise', resolve: (s) => ({ text: `${ex(s)!.name} stayed.`, tone: 'good', apply: onExec(s, (e) => void (e.salary = Math.round(e.salary * 1.35))) }) },
      {
        label: 'Give them stock instead (2%)',
        resolve: (s, rng) =>
          rng.chance(0.6)
            ? {
                text: `${ex(s)!.name} took the stock and stayed.`,
                tone: 'good',
                apply: onExec(s, (e, b) => {
                  b.ownership = Math.max(0, b.ownership - 0.02)
                  b.shareholders.push({ name: e.name, kind: 'investor', share: 0.02, invested: 0 })
                }),
              }
            : {
                text: `${ex(s)!.name} left anyway.`,
                tone: 'bad',
                apply: onExec(s, (_e, b) => {
                  delete b.execs[role(s)]
                  if (role(s) === 'ceo') b.ceo = true
                }),
              },
      },
      {
        label: 'Let them go',
        resolve: (s) => ({
          text: `${ex(s)!.name} left for the rival.`,
          tone: 'neutral',
          apply: onExec(s, (_e, b) => {
            delete b.execs[role(s)]
            if (role(s) === 'ceo') b.ceo = true
          }),
        }),
      },
    ],
  },
  {
    id: 'exec_raise',
    scheduledOnly: true,
    when: hasExec,
    text: (s) =>
      `${ex(s)!.name}, the ${execTitle(fb(s), role(s))} of ${fb(s).name}, says they're underpaid and wants a raise. The going rate is about ${fmtMoney(execSalary(fb(s), ex(s)!.skill))}; they make ${fmtMoney(ex(s)!.salary)}. Last year's grade: ${ex(s)!.grade ?? '?'}.`,
    choices: [
      { label: 'Give them 15%', resolve: (s) => ({ text: `${ex(s)!.name} got the raise.`, tone: 'good', apply: onExec(s, (e) => void (e.salary = Math.round(e.salary * 1.15))) }) },
      {
        label: 'Pay the going rate',
        resolve: (s) => ({
          text: `${ex(s)!.name} is now paid ${fmtMoney(Math.max(ex(s)!.salary, execSalary(fb(s), ex(s)!.skill)))} a year, the going rate.`,
          tone: 'good',
          apply: onExec(s, (e, b) => void (e.salary = Math.max(e.salary, execSalary(b, e.skill)))),
        }),
      },
      {
        label: 'Say no',
        resolve: (s, rng) =>
          rng.chance(0.4)
            ? {
                text: `${ex(s)!.name} quit.`,
                tone: 'bad',
                apply: onExec(s, (_e, b) => {
                  delete b.execs[role(s)]
                  if (role(s) === 'ceo') b.ceo = true
                }),
              }
            : { text: `${ex(s)!.name} grumbled but stayed.`, tone: 'neutral', apply: onExec(s, (e) => void (e.skill = clamp(e.skill - 2))) },
      },
    ],
  },
  {
    id: 'exec_scheme',
    scheduledOnly: true,
    when: hasExec,
    text: (s) => `You hear that ${ex(s)!.name}, the ${execTitle(fb(s), role(s))} of ${fb(s).name}, has been badmouthing you to ${fb(s).board ? 'the board' : 'the staff'} behind your back.`,
    choices: [
      {
        label: 'Fire them',
        resolve: (s) => ({
          text: `You fired ${ex(s)!.name}.`,
          tone: 'neutral',
          apply: onExec(s, (e, b) => {
            onFire(b, e)
            delete b.execs[role(s)]
            if (role(s) === 'ceo') b.ceo = true
          }),
        }),
      },
      {
        label: 'Confront them',
        resolve: (s, rng) =>
          rng.chance(0.5)
            ? { text: `${ex(s)!.name} apologized and fell in line.`, tone: 'good', apply: onExec(s, (e) => void (e.trait = 'steady')) }
            : {
                text: `${ex(s)!.name} denied it and kept scheming.`,
                tone: 'bad',
                apply: onExec(s, (_e, b) => {
                  if (b.board) b.board.confidence = clamp(b.board.confidence - 10)
                }),
              },
      },
      {
        label: 'Ignore it',
        resolve: (s) => ({
          text: 'You let it go.',
          tone: 'neutral',
          apply: onExec(s, (_e, b) => {
            if (b.board) b.board.confidence = clamp(b.board.confidence - 15)
            if (b.ops) b.ops.morale = clamp(b.ops.morale - 5)
          }),
        }),
      },
    ],
  },
]

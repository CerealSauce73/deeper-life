import { capitalSpend, contribute } from './accounting'
import { gpuBooks } from './assets'
import { valuation } from './business'
import type { Rng } from './rng'
import { WORLD, worldRng } from './rng'
import type { Business, BusinessType, GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'
import { yearOf } from './world'
import { cashFor } from './divisions'

// GPU clouds the way they really run (CoreWeave, Lambda, Nebius, and the AI side of AWS and Azure):
// - Power is the real limit. You lease powered halls from a data center landlord (Equinix, Digital
//   Realty, QTS) or build your own campus and get power from the utility (years), on-site gas turbines
//   (fast, pricey) or a nuclear deal. GPUs without power sit in boxes.
// - GPUs come by generation from Nvidia (rationed: big, committed buyers first) or AMD (easier to get,
//   cheaper, a bit less wanted), built into servers by Supermicro, Dell, HPE, Lenovo or straight from
//   Foxconn for huge orders, and wired together with Nvidia InfiniBand or Arista Ethernet.
// - A new generation lands every two years and rental prices for the old ones keep falling, so a
//   cluster earns most of its money in its first few years.
// - The safe money is multi-year take-or-pay contracts with AI labs and big tech, signed before the
//   GPUs arrive, which also gets you more of Nvidia's supply. The rest rents by the hour.
// - Neoclouds borrow against the GPUs themselves to buy more.

export type GpuVendor = 'nvidia' | 'amd'
export type Oem = 'supermicro' | 'dell' | 'hpe' | 'lenovo' | 'foxconn'
export type Fabric = 'nvidia' | 'arista'
export type PowerKind = 'grid' | 'gas' | 'nuclear'

const NVIDIA_GENS = ['H100', 'H200', 'B200', 'GB200', 'GB300', 'Rubin', 'Rubin Ultra', 'Feynman', 'Noether', 'Shannon', 'Dirac', 'Planck', 'Bohr', 'Fermi II', 'Lovelace II']
const AMD_GENS = ['MI300X', 'MI325X', 'MI350X', 'MI355X', 'MI400', 'MI450', 'MI500', 'MI550', 'MI600', 'MI650', 'MI700', 'MI750', 'MI800', 'MI850', 'MI900']
/** The generation that's newest when a save first meets GPUs. */
const START_GEN = 3
/** A new generation every this many years. */
const CADENCE = 2

export const OEMS: Record<Oem, { name: string; cost: number; fail: number; min: number; blurb: string }> = {
  supermicro: { name: 'Supermicro', cost: 1, fail: 0.03, min: 0, blurb: 'Fast and cheap; a few more failures.' },
  dell: { name: 'Dell', cost: 1.05, fail: 0.015, min: 0, blurb: 'Reliable, with service everywhere.' },
  hpe: { name: 'HPE', cost: 1.05, fail: 0.015, min: 0, blurb: 'Enterprise-grade, liquid-cooled racks.' },
  lenovo: { name: 'Lenovo', cost: 1.03, fail: 0.02, min: 0, blurb: 'Solid, a little cheaper than Dell.' },
  foxconn: { name: 'Foxconn (direct)', cost: 0.93, fail: 0.02, min: 10_000, blurb: 'How the hyperscalers buy: straight from the factory, 10,000 GPUs or more.' },
}
export const FABRICS: Record<Fabric, { name: string; cost: number; rate: number }> = {
  nvidia: { name: 'Nvidia InfiniBand / Spectrum-X', cost: 1.05, rate: 1 },
  arista: { name: 'Arista Ethernet', cost: 1, rate: 0.95 },
}
export const LANDLORDS = ['Equinix', 'Digital Realty', 'QTS (Blackstone)', 'Vantage Data Centers', 'CyrusOne', 'Aligned Data Centers']
export const POWER: Record<PowerKind, { name: string; kwh: number; lead: number; capex: number; min: number; blurb: string }> = {
  grid: { name: 'Utility grid connection', kwh: 0.07, lead: 3, capex: 0, min: 0, blurb: 'Cheapest power, but the utility queue takes about three years.' },
  gas: { name: 'On-site gas turbines (GE Vernova, Caterpillar)', kwh: 0.1, lead: 1, capex: 1_200_000, min: 0, blurb: 'Power in a year, at a price.' },
  nuclear: { name: 'Nuclear power deal (Constellation)', kwh: 0.09, lead: 2, capex: 0, min: 200, blurb: 'Clean, steady power for big campuses: 200 MW or more.' },
}
/** Leasing a powered hall costs this per megawatt a year, plus the electricity. */
export const LEASE_PER_MW = 1_800_000
/** Building your own: shell, power gear and cooling (Vertiv, Schneider, Eaton), per megawatt. */
export const BUILD_PER_MW = 11_000_000
/** GPUs are about this share of a cluster's cost; servers, networking and storage are the rest. */
const GPU_SHARE = 0.65

export interface GpuCluster {
  id: string
  vendor: GpuVendor
  gen: number
  gpus: number
  oem: Oem
  fabric: Fabric
  cost: number
  /** Your age when it arrives. */
  ready: number
}
export interface GpuSite {
  id: string
  kind: 'lease' | 'build'
  /** Landlord or 'Your own campus'. */
  name: string
  mw: number
  power: PowerKind
  /** Your age when the hall and its power are live. */
  ready: number
  /** Later phases: more megawatts on the same campus (or more leased space from the same landlord). */
  phases?: { mw: number; ready: number }[]
  /** Upgrades to your own campus. */
  addons?: { kind: SiteAddon; ready: number }[]
  /** Built on one of your campuses: the campus sets its halls, power and upgrades (see campuses.ts). */
  campus?: string
  /** Electricity before upgrades, set by the campus's market and power deals. */
  kwh?: number
  /** Hourly price lift from where the campus is (close to customers rents for more). */
  lift?: number
}

export type SiteAddon = 'liquid' | 'substation' | 'battery' | 'solar' | 'fiber'
/** Campus upgrades, priced per megawatt of the whole campus. */
export const ADDONS: Record<SiteAddon, { name: string; perMw: number; blurb: string }> = {
  liquid: { name: 'Direct-to-chip liquid cooling', perMw: 1_500_000, blurb: 'Packs racks tighter: the same power runs 15% more GPUs.' },
  substation: { name: 'Its own high-voltage substation', perMw: 600_000, blurb: 'Buys power straight off the transmission line: electricity 8% cheaper.' },
  battery: { name: 'Battery storage (Tesla Megapacks)', perMw: 800_000, blurb: 'Charges off-peak and runs on batteries at the peak: electricity 5% cheaper.' },
  solar: { name: 'Solar farm next door', perMw: 1_200_000, blurb: 'Free power when the sun is out: electricity 15% cheaper.' },
  fiber: { name: 'Dedicated fiber to the internet exchanges', perMw: 300_000, blurb: 'Lower latency for inference customers: hourly renters pay 3% more.' },
}
const has = (x: GpuSite, k: SiteAddon, age: number) => !!x.addons?.some((a) => a.kind === k && a.ready <= age)
/** All the megawatts a site has or will have, every phase included. */
export const siteTotalMw = (x: GpuSite) => x.mw + (x.phases ?? []).reduce((a, p) => a + p.mw, 0)
/** Power that's live at a site this year, as GPU capacity (liquid cooling stretches it 15%). */
export function siteLiveMw(x: GpuSite, age: number): number {
  const raw = (x.ready <= age ? x.mw : 0) + (x.phases ?? []).filter((p) => p.ready <= age).reduce((a, p) => a + p.mw, 0)
  return raw * (has(x, 'liquid', age) ? 1.15 : 1)
}
/** Electricity price at a site after its upgrades. */
export const siteKwh = (x: GpuSite, age: number) =>
  (x.kwh ?? POWER[x.power].kwh) * (1 - (has(x, 'substation', age) ? 0.08 : 0) - (has(x, 'battery', age) ? 0.05 : 0) - (has(x, 'solar', age) ? 0.15 : 0))
export interface GpuContract {
  id: string
  customer: string
  gpus: number
  /** Oldest generation the customer accepts. */
  minGen: number
  /** Dollars per GPU-hour, fixed for the term. */
  rate: number
  years: number
  /** Yearly odds the customer can't pay. */
  risk: number
  /** Your own AI lab. */
  own?: string
  /** Signed this year: customers don't walk away before the first year is done. */
  fresh?: boolean
}
export interface GpuLoan {
  balance: number
  rate: number
  years: number
}
export interface GpuFleet {
  clusters: GpuCluster[]
  sites: GpuSite[]
  contracts: GpuContract[]
  loans: GpuLoan[]
  /** Everything ever spent on Nvidia GPUs: what moves you up Nvidia's partner tiers. */
  nvidiaSpend?: number
  /** Nvidia took a stake and promised to rent whatever sits idle, until this age. */
  nvidia?: { stake: number; invested: number; backstopUntil: number }
  /** GPUs of the newest Nvidia generation bought this year, against the allocation. */
  boughtThisYear?: { year: number; gpus: number }
  /** A negotiated bulk deal for this year: extra allocation at a set discount (or premium). */
  deal?: { year: number; gpus: number; used: number; discount: number }
  /** Prepaid deposit with Nvidia, credited against the next orders. */
  deposit?: number
  last?: {
    onDemand: number
    contracts: number
    own: number
    /** Your own companies' GPU rental, by company. */
    tenants?: { name: string; amount: number }[]
    /** Nvidia paying for idle GPUs under its backstop. */
    backstop?: number
    power: number
    leases: number
    interest: number
    principal: number
    stranded: number
    used: number
    installed: number
    shortfall: number
    /** Who used the GPUs last year, with what each brought in and cost. */
    usage?: GpuUsage[]
    /** Bought but not live yet. */
    arriving?: number
  }
}

/** One line of last year's GPU usage: a customer, your own company, hourly renters, or idle and unpowered GPUs. */
export interface GpuUsage {
  label: string
  kind: 'contract' | 'own' | 'hourly' | 'backstop' | 'idle' | 'stranded'
  gpus: number
  revenue: number
  /** Power, hall leases, wear (depreciation) and GPU-loan interest for those GPUs. */
  cost: number
  /** Your companies: how much GPU time they wanted, in dollars, when they got less. */
  wanted?: number
}

// ---------- Generations and prices ----------

export function currentGen(s: GameState): number {
  s.gpuEpoch ??= yearOf(s)
  return START_GEN + Math.max(0, Math.floor((yearOf(s) - s.gpuEpoch) / CADENCE))
}
const releaseYear = (s: GameState, gen: number) => (s.gpuEpoch ?? yearOf(s)) + (gen - START_GEN) * CADENCE
export const genName = (vendor: GpuVendor, gen: number) =>
  vendor === 'nvidia' ? `Nvidia ${NVIDIA_GENS[Math.min(gen, NVIDIA_GENS.length - 1)]}` : `AMD ${AMD_GENS[Math.min(gen, AMD_GENS.length - 1)]}`
/** Price of one GPU at launch. AMD sells for about 30% less. */
const launchPrice = (vendor: GpuVendor, gen: number) => 25_000 * 1.3 ** gen * (vendor === 'amd' ? 0.7 : 1)
/** Power per GPU, all in (cooling and networking too), in kW. */
export const kwPer = (gen: number) => 1.3 * 1.18 ** gen
/** Hourly rental at launch: newer chips do far more work, so they rent for more. */
const launchRate = (vendor: GpuVendor, gen: number) => 3.2 * 1.38 ** gen * (vendor === 'amd' ? 0.78 : 1)
/** What a GPU rents for by the hour today: the price falls about 20% a year as newer chips arrive. */
export const marketRate = (s: GameState, vendor: GpuVendor, gen: number) => {
  const age = Math.max(0, yearOf(s) - releaseYear(s, gen))
  return Math.round(launchRate(vendor, gen) * Math.max(0.2, 0.8 ** age) * 100) / 100
}
/** One GPU, bought new today (older generations are cheaper while stock lasts). */
export const gpuPrice = (s: GameState, vendor: GpuVendor, gen: number) => Math.round(launchPrice(vendor, gen) * 0.85 ** Math.max(0, currentGen(s) - gen))
/** A whole cluster: GPUs plus servers, networking and storage. */
export const clusterCost = (s: GameState, vendor: GpuVendor, gen: number, gpus: number, oem: Oem, fabric: Fabric, discount = 0) =>
  Math.round((gpuPrice(s, vendor, gen) * gpus * (1 - discount) + (gpuPrice(s, vendor, gen) * gpus * (1 - GPU_SHARE)) / GPU_SHARE) * OEMS[oem].cost * FABRICS[fabric].cost)
/** What used GPUs fetch on the secondhand market. */
export const resale = (s: GameState, c: GpuCluster) => Math.round(c.cost * 0.5 * 0.75 ** Math.max(0, currentGen(s) - c.gen))

// ---------- Nvidia ----------

/**
 * Nvidia's cloud partner program. The more you buy, the higher the tier: mostly more chips and sooner,
 * plus a modest volume discount. At the top, Nvidia invests and backs your capacity, as it did with CoreWeave.
 */
export const NVIDIA_TIERS = [
  { name: 'Registered partner', spend: 0, alloc: 1, discount: 0, perks: 'Standard allocation and list price.' },
  { name: 'Preferred partner', spend: 500e6, alloc: 1.5, discount: 0.03, perks: '50% more of each new generation, 3% off GPUs.' },
  { name: 'Elite partner', spend: 3e9, alloc: 2.5, discount: 0.06, perks: '2.5x allocation, 6% off GPUs, newest chips ship the year you order, and Nvidia will talk about investing.' },
  {
    name: 'Strategic partner',
    spend: 15e9,
    alloc: 4,
    discount: 0.08,
    perks: '4x allocation, 8% off GPUs, newest chips the year you order, and you can preorder the next generation a year before launch.',
  },
] as const
export const nvidiaSpendOf = (f: GpuFleet) => f.nvidiaSpend ?? f.clusters.filter((c) => c.vendor === 'nvidia').reduce((a, c) => a + c.cost, 0)
export const tierOf = (f: GpuFleet | undefined) => {
  const spend = f ? nvidiaSpendOf(f) : 0
  let i = 0
  while (i + 1 < NVIDIA_TIERS.length && spend >= NVIDIA_TIERS[i + 1].spend) i++
  return i
}
export const discountFor = (b: Business, vendor: GpuVendor, s?: GameState) => {
  if (vendor !== 'nvidia') return 0
  const d = b.gpu?.deal
  if (s && d && d.year === yearOf(s) && d.used < d.gpus) return d.discount
  return NVIDIA_TIERS[tierOf(b.gpu)].discount
}

// ---------- Bulk deals ----------

export type DealStance = 'squeeze' | 'list' | 'premium' | 'whatever'
export const STANCES: Record<DealStance, { label: string; price: number; pull: number; blurb: string }> = {
  squeeze: { label: 'Push hard on price', price: -0.06, pull: 0.6, blurb: 'Ask for a deep discount. Nvidia gives fewer chips to buyers who haggle.' },
  list: { label: 'Pay the partner price', price: 0, pull: 1, blurb: 'Your tier discount, nothing more.' },
  premium: { label: 'Pay 10% over for priority', price: 0.1, pull: 1.8, blurb: 'Jump the queue: more of the newest chips.' },
  whatever: { label: 'Pay 25% over, whatever it takes', price: 0.25, pull: 2.8, blurb: 'Like the hyperscalers in a shortage: price is no object.' },
}
export const DEAL_SIZES = [10_000, 25_000, 50_000, 100_000, 250_000, 500_000]

/** What you bring to the table: Nvidia's tier, the company (or its parent) and you. */
export function leverage(s: GameState, b: Business): { score: number; parts: { label: string; value: number }[] } {
  const parent = b.parentId ? s.businesses.find((x) => x.id === b.parentId) : undefined
  const top = parent ?? b
  const v = Math.max(1, valuation(top))
  const parts = [
    { label: `Nvidia tier (${NVIDIA_TIERS[tierOf(b.gpu)].name})`, value: tierOf(b.gpu) * 10 },
    { label: `${parent ? `Parent ${parent.name}` : b.name}: worth ${fmtMoney(v)}`, value: Math.round(Math.max(0, Math.log10(v) - 8) * 8) },
    { label: top.listing ? 'Public company with deep pockets' : 'Private company', value: top.listing ? 8 : 0 },
    { label: 'Signed customer contracts behind the order', value: Math.min(15, (b.gpu?.contracts.length ?? 0) * 4) },
    { label: b.ceo ? 'You negotiate yourself as founder and CEO' : 'Your hired CEO negotiates', value: b.ceo ? 6 : 2 },
    { label: `Your name (fame ${Math.round(s.renown.fame)})`, value: Math.round(s.renown.fame / 10) },
    { label: 'Nvidia owns a stake in you', value: b.gpu?.nvidia ? 10 : 0 },
  ]
  return { score: parts.reduce((a, p) => a + p.value, 0), parts }
}

/** What Nvidia will commit to for this order: how many of its newest chips, and at what discount. */
export function dealQuote(s: GameState, b: Business, gpus: number, stance: DealStance, prepay: boolean) {
  const lev = leverage(s, b).score + (prepay ? 12 : 0)
  const st = STANCES[stance]
  // Nvidia splits each generation among its biggest buyers; leverage and price buy you a bigger slice.
  const ceiling = Math.round((allocation(s, b) + 2_000) * (1 + lev / 12) * st.pull)
  const granted = Math.min(gpus, Math.max(0, Math.round(ceiling / 256) * 256))
  const tier = NVIDIA_TIERS[tierOf(b.gpu)].discount
  const volume = Math.min(0.06, Math.log10(Math.max(1, gpus / 5_000)) * 0.03)
  const haggle = stance === 'squeeze' ? Math.min(0.08, lev / 600) : 0
  const discount = Math.round((tier + volume + haggle - st.price + (prepay ? 0.02 : 0)) * 1000) / 1000
  return { granted, discount, leverage: lev }
}
/** The next Nvidia generation can be preordered (Strategic partners) in the year before it launches. */
export const canPreorder = (s: GameState, b: Business) => tierOf(b.gpu) >= 3 && releaseYear(s, currentGen(s) + 1) - yearOf(s) <= 1
export const NVIDIA_STAKE = 0.05
/** Nvidia buys 5% for cash and promises to rent idle GPUs at half price for four years. */
export const nvidiaDealProblem = (b: Business | undefined): string | null =>
  !b?.gpu ? 'No GPUs yet' : b.gpu.nvidia ? 'Nvidia already invested' : tierOf(b.gpu) < 2 ? 'Only for Elite partners and up' : null
export const nvidiaCheck = (b: Business) => Math.round((valuation(b) * NVIDIA_STAKE) / (1 - NVIDIA_STAKE) / 1e6) * 1e6

export const fleetOf = (b: Business) => b.gpu
export function ensureFleet(b: Business): GpuFleet {
  b.gpu ??= { clusters: [], sites: [], contracts: [], loans: [] }
  return b.gpu
}
export const liveMw = (s: GameState, f: GpuFleet) => f.sites.reduce((a, x) => a + siteLiveMw(x, s.character.age), 0)
export const usedMw = (s: GameState, f: GpuFleet) => f.clusters.filter((c) => c.ready <= s.character.age).reduce((a, c) => a + (c.gpus * kwPer(c.gen)) / 1000, 0)
export const pendingMw = (s: GameState, f: GpuFleet) =>
  f.sites.reduce((a, x) => a + (x.ready > s.character.age ? x.mw : 0) + (x.phases ?? []).filter((p) => p.ready > s.character.age).reduce((b, p) => b + p.mw, 0), 0)
export const gpusOwned = (f: GpuFleet) => f.clusters.reduce((a, c) => a + c.gpus, 0)

/** How many of Nvidia's newest GPUs you can get this year: big buyers and signed contracts come first. */
export function allocation(s: GameState, b: Business): number {
  const f = ensureFleet(b)
  const base = (1_000 + gpusOwned(f) * 0.25) * NVIDIA_TIERS[tierOf(f)].alloc
  const contracted = f.contracts.reduce((a, c) => a + c.gpus, 0)
  const covered = f.clusters.reduce((a, c) => a + c.gpus, 0)
  const anchor = Math.max(0, contracted - covered) * 2
  const used = f.boughtThisYear?.year === yearOf(s) ? f.boughtThisYear.gpus : 0
  const deal = f.deal?.year === yearOf(s) ? f.deal.gpus : 0
  return Math.max(0, Math.round(base + anchor + deal - used))
}

// ---------- Customers ----------

const BIG = ['Microsoft', 'Meta', 'Google DeepMind', 'OpenAI', 'Amazon']
const LABS = ['xAI', 'Mistral AI', 'Cohere', 'Perplexity', 'Midjourney', 'Runway', 'Character.AI', 'Black Forest Labs', 'Reka', 'Magic']

/** Contract offers this year: big tech and AI labs wanting GPUs for years at a fixed price. */
export function contractOffers(s: GameState, b: Business): GpuContract[] {
  const rng = worldRng(s, WORLD.gpu + b.id.length)
  const cur = currentGen(s)
  const size = Math.max(1, gpusOwned(ensureFleet(b)) / 2_000)
  const out: GpuContract[] = []
  for (let i = 0; i < 3; i++) {
    const big = rng.chance(0.4)
    const customer = rng.pick(big ? BIG : LABS)
    if (out.some((o) => o.customer === customer)) continue
    const minGen = rng.chance(0.6) ? cur : cur - 1
    const gpus = Math.round((big ? rng.int(4, 20) : rng.int(1, 6)) * 1000 * Math.sqrt(size))
    out.push({
      id: `${yearOf(s)}-${i}`,
      customer,
      gpus,
      minGen,
      // Contracts lock in well under today's on-demand price, in exchange for certainty.
      rate: Math.round(marketRate(s, 'nvidia', minGen) * rng.float(0.58, 0.7) * 100) / 100,
      years: rng.int(2, 5),
      risk: big ? 0.005 : 0.03,
    })
  }
  return out
}

// ---------- The year ----------

/** What your other companies spend on AI compute (training and serving models), as a share of revenue. */
export const AI_SHARE: Partial<Record<BusinessType, number>> = {
  tech_startup: 0.05,
  game_studio: 0.012,
  media_company: 0.01,
  pharma: 0.015,
  automaker: 0.008,
  defense: 0.01,
  bank: 0.004,
  insurance: 0.004,
  telecom: 0.003,
}
/** A company's yearly GPU need at market prices. An AI lab trains on most of its burn. */
export const gpuDemand = (b: Business, labBurn: (lab: Business) => number) => (b.type === 'ai_lab' ? labBurn(b) * 0.6 : Math.max(0, b.lastYear.revenue) * (AI_SHARE[b.type] ?? 0))
/** Your GPU cloud: the cloud company of yours with the most GPUs serves your other companies. */
export const mainGpuCloud = (s: GameState) =>
  s.businesses.filter((x) => x.type === 'cloud' && x.gpu && gpusOwned(x.gpu) > 0).sort((x, y) => gpusOwned(y.gpu!) - gpusOwned(x.gpu!) || x.id.localeCompare(y.id))[0]
/** Your companies that rent GPU time from this cloud, biggest first. */
export const tenantsFor = (s: GameState, b: Business) =>
  mainGpuCloud(s)?.id !== b.id || (s.inHouseOff ?? []).includes('cloud')
    ? []
    : s.businesses.filter((x) => x.id !== b.id && x.type !== 'cloud' && x.ownership > 0.5 && (x.type === 'ai_lab' || AI_SHARE[x.type])).sort((x, y) => y.lastYear.revenue - x.lastYear.revenue)

/**
 * A cloud company's GPU year, inside its books: contracts first (on the newest eligible GPUs), then your
 * own AI lab, then hourly rental, all limited by live power. Returns money in and costs.
 */
export function gpuYear(s: GameState, b: Business, rng: Rng, labBurn: (lab: Business) => number) {
  const f = b.gpu
  if (!f || (!f.clusters.length && !f.sites.length)) return { revenue: 0, cogs: 0, interest: 0 }
  const age = s.character.age
  // Failures: a few GPUs die every year, more with cheaper builders.
  for (const c of f.clusters) if (c.ready <= age && rng.chance(0.5)) c.gpus = Math.max(0, Math.round(c.gpus * (1 - OEMS[c.oem].fail)))
  f.clusters = f.clusters.filter((c) => c.gpus > 0)
  const live = f.clusters.filter((c) => c.ready <= age).sort((x, y) => y.gen - x.gen)
  // Power decides how many can actually run; the newest get plugged in first.
  let mw = liveMw(s, f)
  const running = live.map((c) => {
    const n = Math.max(0, Math.min(c.gpus, Math.floor((mw * 1000) / kwPer(c.gen))))
    mw -= (n * kwPer(c.gen)) / 1000
    return { c, n, free: n }
  })
  const installed = live.reduce((a, c) => a + c.gpus, 0)
  const runningN = running.reduce((a, r) => a + r.n, 0)
  const stranded = installed - runningN
  const hours = 8760
  let contractRev = 0
  let shortfall = 0
  const rows: GpuUsage[] = []
  for (const k of f.contracts) {
    let need = k.gpus
    for (const r of running) {
      if (need <= 0) break
      if (r.c.gen < k.minGen) continue
      const take = Math.min(r.free, need)
      r.free -= take
      need -= take
    }
    const served = k.gpus - need
    contractRev += served * k.rate * hours * FABRICS.nvidia.rate
    rows.push({ label: k.customer, kind: 'contract', gpus: served, revenue: Math.round(served * k.rate * hours * FABRICS.nvidia.rate), cost: 0, ...(need > 0 ? { wanted: k.gpus } : {}) })
    if (need > 0) {
      // Take-or-pay works both ways: missing capacity you promised costs penalties.
      const pen = Math.round(need * k.rate * hours * 0.25)
      shortfall += pen
      b.reputation = clamp(b.reputation - 2)
      addLog(s, `${b.name} was ${need.toLocaleString('en-US')} GPUs short on its contract with ${k.customer}: ${fmtMoney(pen)} in penalties.`, 'bad')
    }
  }
  // Your own companies train and serve their AI on your GPUs at a related-party price, if there's room.
  let own = 0
  const tenants: { name: string; amount: number }[] = []
  for (const x of tenantsFor(s, b)) {
    const want = gpuDemand(x, labBurn)
    let got = 0
    let used = 0
    for (const r of running) {
      if (got >= want) break
      if (!r.free) continue
      const rate = marketRate(s, r.c.vendor, r.c.gen) * 0.92
      const take = Math.min(r.free, Math.ceil((want - got) / (rate * hours)))
      r.free -= take
      used += take
      got += take * rate * hours
    }
    got = Math.round(Math.min(got, want))
    if (want > 0) rows.push({ label: x.name, kind: 'own', gpus: used, revenue: got, cost: 0, ...(got < want * 0.99 ? { wanted: Math.round(want) } : {}) })
    if (!got) continue
    x.gpuHosted = { by: b.id, amount: got }
    tenants.push({ name: x.name, amount: got })
    own += got
  }
  // Everything else rents by the hour; older chips and smaller names fill fewer hours.
  // Fiber lifts hourly prices on the share of power that has it.
  const liveAll = Math.max(1, liveMw(s, f))
  const fiberLift = 1 + 0.03 * (f.sites.filter((x) => has(x, 'fiber', age)).reduce((a, x) => a + siteLiveMw(x, age), 0) / liveAll)
  // Where the halls are matters too: campuses near big markets rent for more.
  const placeLift = f.sites.reduce((a, x) => a + ((x.lift ?? 1) - 1) * siteLiveMw(x, age), 0) / liveAll
  const lift = fiberLift + placeLift
  let onDemand = 0
  let backstop = 0
  let busy = 0
  let idle = 0
  for (const r of running) {
    if (!r.free) continue
    const util = Math.min(0.92, Math.max(0.25, 0.62 + b.reputation / 500 - (currentGen(s) - r.c.gen) * 0.07 + rng.float(-0.08, 0.08)))
    onDemand += r.free * util * marketRate(s, r.c.vendor, r.c.gen) * FABRICS[r.c.fabric].rate * hours * lift
    busy += r.free * util
    idle += r.free * (1 - util)
    // Nvidia's backstop: it rents whatever sits idle, at half price.
    if (f.nvidia && f.nvidia.backstopUntil > age) backstop += r.free * (1 - util) * marketRate(s, r.c.vendor, r.c.gen) * 0.5 * hours
  }
  if (busy) rows.push({ label: 'Hourly renters (on-demand)', kind: 'hourly', gpus: Math.round(busy), revenue: Math.round(onDemand), cost: 0 })
  if (idle) rows.push(backstop ? { label: "Idle, rented by Nvidia's backstop at half price", kind: 'backstop', gpus: Math.round(idle), revenue: Math.round(backstop), cost: 0 } : { label: 'Idle: powered but nobody rented them', kind: 'idle', gpus: Math.round(idle), revenue: 0, cost: 0 })
  if (stranded) rows.push({ label: 'No power: sitting in boxes', kind: 'stranded', gpus: stranded, revenue: 0, cost: 0 })
  // Customers who can't pay.
  for (const k of [...f.contracts]) {
    if (!k.own && !k.fresh && rng.chance(k.risk)) {
      f.contracts = f.contracts.filter((x) => x !== k)
      b.reputation = clamp(b.reputation - 1)
      addLog(s, `${k.customer} couldn't pay and walked away from its GPU contract with ${b.name}. Those GPUs go back to hourly rental.`, 'bad')
    }
  }
  for (const k of f.contracts) {
    k.years -= 1
    delete k.fresh
  }
  for (const k of f.contracts.filter((x) => x.years <= 0)) addLog(s, `${b.name}'s GPU contract with ${k.customer} ended.`, 'neutral')
  f.contracts = f.contracts.filter((x) => x.years > 0)
  // Electricity for what runs, rent on leased halls.
  const power = Math.round(
    running.reduce((a, r) => a + r.n * kwPer(r.c.gen), 0) *
      hours *
      (f.sites.length
        ? f.sites.reduce((a, x) => a + siteKwh(x, age) * siteLiveMw(x, age), 0) /
          Math.max(
            1,
            f.sites.reduce((a, x) => a + siteLiveMw(x, age), 0),
          )
        : 0.08),
  )
  const leases = Math.round(f.sites.filter((x) => x.kind === 'lease').reduce((a, x) => a + siteTotalMw(x), 0) * LEASE_PER_MW)
  // Loans backed by the GPUs: interest in the books, principal out of cash.
  let interest = 0
  let principal = 0
  for (const l of f.loans) {
    const i = Math.round(l.balance * l.rate)
    const p = Math.round(l.balance / Math.max(1, l.years))
    interest += i
    principal += p
    l.balance -= p
    l.years -= 1
  }
  f.loans = f.loans.filter((l) => l.balance > 0 && l.years > 0)
  b.cash -= principal
  b.period.borrowed = (b.period.borrowed ?? 0) - principal
  const revenue = Math.round(contractRev + onDemand + own + backstop)
  // Cost per GPU: power and halls for the ones running, wear and loan interest for every installed one.
  const runCost = (power + leases) / Math.max(1, runningN)
  const ownCost = (gpuBooks(b, age).dep + interest) / Math.max(1, installed)
  for (const r of rows) r.cost = Math.round(r.gpus * ((r.kind === 'stranded' ? 0 : runCost) + ownCost))
  f.last = {
    onDemand: Math.round(onDemand),
    contracts: Math.round(contractRev),
    own,
    tenants,
    backstop: Math.round(backstop),
    power,
    leases,
    interest,
    principal,
    stranded,
    used: runningN,
    installed,
    shortfall,
    usage: rows,
    arriving: f.clusters.filter((c) => c.ready > age).reduce((a, c) => a + c.gpus, 0),
  }
  if (stranded > 0) addLog(s, `${b.name} has ${stranded.toLocaleString('en-US')} GPUs sitting in boxes: not enough power to run them.`, 'bad')
  return { revenue, cogs: power + leases + shortfall, interest }
}

// ---------- Actions ----------

export type GpuAction =
  | { type: 'gpu_site'; id: string; kind: 'lease' | 'build'; mw: number; power: PowerKind; landlord?: string }
  | { type: 'gpu_buy'; id: string; vendor: GpuVendor; gen: number; gpus: number; oem: Oem; fabric: Fabric; finance: boolean }
  | { type: 'gpu_sign'; id: string; offer: string }
  | { type: 'gpu_sell'; id: string; cluster: string }
  | { type: 'gpu_nvidia'; id: string }
  | { type: 'gpu_deal'; id: string; gpus: number; stance: DealStance; prepay: boolean }
  | { type: 'gpu_expand'; id: string; site: string; mw: number }
  | { type: 'gpu_addon'; id: string; site: string; addon: SiteAddon }
  | { type: 'gpu_site_name'; id: string; site: string; name: string }

export const GPU_TYPES = ['gpu_site', 'gpu_buy', 'gpu_sign', 'gpu_sell', 'gpu_nvidia', 'gpu_deal', 'gpu_expand', 'gpu_addon', 'gpu_site_name']

const cloud = (s: GameState, id: string) => s.businesses.find((b) => b.id === id && b.type === 'cloud')

export const siteCost = (kind: 'lease' | 'build', mw: number, power: PowerKind) => (kind === 'lease' ? 0 : Math.round(mw * (BUILD_PER_MW + POWER[power].capex)))
export function siteProblem(s: GameState, b: Business | undefined, kind: 'lease' | 'build', mw: number, power: PowerKind): string | null {
  if (!b) return 'Not a cloud company'
  if (!(mw > 0)) return 'Pick a size'
  if (kind === 'lease' && mw > 100) return 'Landlords have at most 100 MW free in one place'
  if (kind === 'build' && mw < POWER[power].min) return `${POWER[power].name} needs ${POWER[power].min} MW or more`
  const cost = siteCost(kind, mw, power)
  if (cashFor(s, b) < cost) return `It costs ${fmtMoney(cost)}`
  return null
}

export function expandSiteProblem(s: GameState, b: Business | undefined, site: GpuSite | undefined, mw: number): string | null {
  if (!b || !site) return 'Pick a site'
  if (site.campus) return 'Grow it under Campuses: buy land, file for power, build halls'
  if (!(mw > 0)) return 'Pick a size'
  if (site.kind === 'lease' && siteTotalMw(site) + mw > 100) return `${site.name} has only ${Math.max(0, 100 - siteTotalMw(site))} MW more to lease here`
  if (site.kind === 'build' && (site.phases ?? []).some((p) => p.ready > s.character.age)) return 'An expansion is already being built'
  const cost = siteCost(site.kind, mw, site.power)
  if (cashFor(s, b) < cost) return `It costs ${fmtMoney(cost)}`
  return null
}
export const addonCost = (site: GpuSite, k: SiteAddon) => Math.round(ADDONS[k].perMw * siteTotalMw(site))
export function addonProblem(s: GameState, b: Business | undefined, site: GpuSite | undefined, k: SiteAddon): string | null {
  if (!b || !site || !ADDONS[k]) return 'Pick an upgrade'
  if (site.kind !== 'build') return 'Only on a campus you own'
  if (site.campus) return 'Add upgrades under Campuses'
  if (site.addons?.some((x) => x.kind === k)) return 'Already has it'
  if (k === 'solar' && site.power === 'nuclear') return 'Already on carbon-free nuclear power'
  if (cashFor(s, b) < addonCost(site, k)) return `It costs ${fmtMoney(addonCost(site, k))}`
  return null
}

export function buyProblem(s: GameState, b: Business | undefined, vendor: GpuVendor, gen: number, gpus: number, oem: Oem, fabric: Fabric, finance: boolean): string | null {
  if (!b) return 'Not a cloud company'
  const cur = currentGen(s)
  const pre = vendor === 'nvidia' && gen === cur + 1 && canPreorder(s, b)
  if ((gen > cur && !pre) || gen < cur - 2) return gen > cur ? 'Preorders are for Strategic partners, in the year before launch' : 'Not on sale'
  if (!(gpus >= 256)) return 'Clusters start at 256 GPUs'
  if (gpus < OEMS[oem].min) return `${OEMS[oem].name} takes orders of ${OEMS[oem].min.toLocaleString('en-US')} GPUs or more`
  if (vendor === 'nvidia' && gen >= cur && gpus > allocation(s, b)) return `Nvidia will ship you ${allocation(s, b).toLocaleString('en-US')} of its newest GPUs this year (negotiate a bulk deal for more)`
  if (vendor === 'amd' && gpus > 20_000) return 'AMD can ship 20,000 at most this year'
  const cost = clusterCost(s, vendor, gen, gpus, oem, fabric, discountFor(b, vendor, s))
  const cash = finance ? cost * 0.3 : cost
  if (cashFor(s, b) < cash) return `${finance ? 'The 30% down payment' : 'It'} costs ${fmtMoney(cash)}`
  return null
}

export function gpuAction(s: GameState, rng: Rng, a: GpuAction): Outcome | null {
  const b = cloud(s, a.id)
  if (!b) return null
  const age = s.character.age
  switch (a.type) {
    case 'gpu_site': {
      if (siteProblem(s, b, a.kind, a.mw, a.power)) return null
      const cost = siteCost(a.kind, a.mw, a.power)
      const landlord = a.kind === 'lease' ? (a.landlord && LANDLORDS.includes(a.landlord) ? a.landlord : rng.pick(LANDLORDS)) : 'Your own campus'
      const ready = a.kind === 'lease' ? age + 1 : age + Math.max(2, POWER[a.power].lead)
      return {
        text:
          a.kind === 'lease'
            ? `${b.name} leased ${a.mw} MW of powered space from ${landlord}: ${fmtMoney(a.mw * LEASE_PER_MW)} a year plus electricity, ready next year.`
            : `${b.name} broke ground on its own ${a.mw} MW campus for ${fmtMoney(cost)}, with ${POWER[a.power].name.toLowerCase()}. Live at ${ready}.`,
        tone: 'good',
        apply: (g) => {
          const x = cloud(g, a.id)!
          if (cost) capitalSpend(x, cost)
          ensureFleet(x).sites.push({ id: newId(g, 'site'), kind: a.kind, name: landlord, mw: a.mw, power: a.kind === 'lease' ? 'grid' : a.power, ready })
        },
      }
    }
    case 'gpu_buy': {
      if (buyProblem(s, b, a.vendor, a.gen, a.gpus, a.oem, a.fabric, a.finance)) return null
      const cost = clusterCost(s, a.vendor, a.gen, a.gpus, a.oem, a.fabric, discountFor(b, a.vendor, s))
      const cur = currentGen(s)
      // The newest chips ship next year (Elite partners get them this year); preorders arrive at launch; older ones come from stock now.
      const ready = a.vendor === 'nvidia' && a.gen > cur ? age + Math.max(1, releaseYear(s, a.gen) - yearOf(s)) : a.vendor === 'nvidia' && a.gen === cur ? age + (tierOf(b.gpu) >= 2 ? 0 : 1) : age
      const tierBefore = tierOf(b.gpu)
      const loan = a.finance ? Math.round(cost * 0.7) : 0
      const need = (a.gpus * kwPer(a.gen)) / 1000
      const f = ensureFleet(b)
      const room = liveMw(s, f) + pendingMw(s, f) - usedMw(s, f) - f.clusters.filter((c) => c.ready > age).reduce((x, c) => x + (c.gpus * kwPer(c.gen)) / 1000, 0)
      return {
        text:
          `${b.name} ordered ${a.gpus.toLocaleString('en-US')} ${genName(a.vendor, a.gen)} GPUs in ${OEMS[a.oem].name} servers on ${FABRICS[a.fabric].name}: ${fmtMoney(cost)}${loan ? `, ${fmtMoney(loan)} of it borrowed against the GPUs at 11% over 4 years` : ''}. ${ready > age ? 'They ship next year.' : 'They arrive this year.'}` +
          (need > room ? ` Careful: they need about ${Math.round(need)} MW and you only have about ${Math.max(0, Math.round(room))} MW coming.` : ''),
        tone: 'good',
        apply: (g) => {
          const x = cloud(g, a.id)!
          const fl = ensureFleet(x)
          capitalSpend(x, cost)
          if (loan) {
            x.cash += loan
            x.period.borrowed = (x.period.borrowed ?? 0) + loan
            fl.loans.push({ balance: loan, rate: 0.11, years: 4 })
          }
          if (a.vendor === 'nvidia') fl.nvidiaSpend = nvidiaSpendOf(fl) + cost
          fl.clusters.push({ id: newId(g, 'gpu'), vendor: a.vendor, gen: a.gen, gpus: a.gpus, oem: a.oem, fabric: a.fabric, cost, ready })
          const tier = tierOf(fl)
          if (tier > tierBefore) addLog(g, `Nvidia made ${x.name} a ${NVIDIA_TIERS[tier].name}: ${NVIDIA_TIERS[tier].perks}`, 'good')
          if (a.vendor === 'nvidia' && a.gen >= cur) {
            const y = yearOf(g)
            fl.boughtThisYear = { year: y, gpus: (fl.boughtThisYear?.year === y ? fl.boughtThisYear.gpus : 0) + a.gpus }
            if (fl.deal?.year === y) fl.deal.used += a.gpus
          }
          if (a.vendor === 'nvidia' && fl.deposit) {
            const back = Math.min(fl.deposit, cost)
            x.cash += back
            fl.deposit -= back
            if (!fl.deposit) delete fl.deposit
          }
        },
      }
    }
    case 'gpu_sign': {
      const o = contractOffers(s, b).find((x) => x.id === a.offer)
      const f = ensureFleet(b)
      if (!o || f.contracts.some((k) => k.id === o.id && k.customer === o.customer)) return null
      return {
        text: `${b.name} signed ${o.customer}: ${o.gpus.toLocaleString('en-US')} GPUs (${genName('nvidia', o.minGen)} or newer) at $${o.rate.toFixed(2)} an hour for ${o.years} years, about ${fmtMoney(o.gpus * o.rate * 8760)} a year. Take-or-pay: if the GPUs aren't there, you pay penalties. A signed contract also moves you up Nvidia's list.`,
        tone: 'good',
        apply: (g) => void ensureFleet(cloud(g, a.id)!).contracts.push({ ...o, fresh: true }),
      }
    }
    case 'gpu_expand': {
      const site = b.gpu?.sites.find((x) => x.id === a.site)
      const why = expandSiteProblem(s, b, site, a.mw)
      if (!site || why) return null
      const cost = siteCost(site.kind, a.mw, site.power)
      // A lease adds space next year; building on your own campus takes the power hookup's time, at least two years.
      const ready = site.kind === 'lease' ? age + 1 : age + Math.max(2, Math.min(POWER[site.power].lead, 2))
      return {
        text:
          site.kind === 'lease'
            ? `${b.name} leased another ${a.mw} MW from ${site.name}: ${fmtMoney(a.mw * LEASE_PER_MW)} more a year, ready next year.`
            : `${b.name} started a ${a.mw} MW expansion of ${site.name} for ${fmtMoney(cost)}. Live at ${ready}.`,
        tone: 'good',
        apply: (g) => {
          const x = cloud(g, a.id)!
          if (cost) capitalSpend(x, cost)
          const st = x.gpu!.sites.find((y) => y.id === a.site)!
          ;(st.phases ??= []).push({ mw: a.mw, ready })
        },
      }
    }
    case 'gpu_addon': {
      const site = b.gpu?.sites.find((x) => x.id === a.site)
      const why = addonProblem(s, b, site, a.addon)
      if (!site || why) return null
      const cost = addonCost(site, a.addon)
      return {
        text: `${b.name} is adding ${ADDONS[a.addon].name.toLowerCase()} to ${site.name} for ${fmtMoney(cost)}, ready next year. ${ADDONS[a.addon].blurb}`,
        tone: 'good',
        apply: (g) => {
          const x = cloud(g, a.id)!
          capitalSpend(x, cost)
          ;(x.gpu!.sites.find((y) => y.id === a.site)!.addons ??= []).push({ kind: a.addon, ready: age + 1 })
        },
      }
    }
    case 'gpu_site_name': {
      const site = b.gpu?.sites.find((x) => x.id === a.site)
      const name = a.name.replace(/\s+/g, ' ').trim().slice(0, 60)
      if (!site || site.kind !== 'build' || site.campus || name.length < 2) return null
      return { text: `${site.name} is now ${name}.`, tone: 'neutral', apply: (g) => void (cloud(g, a.id)!.gpu!.sites.find((y) => y.id === a.site)!.name = name) }
    }
    case 'gpu_deal': {
      const f = ensureFleet(b)
      if (f.deal?.year === yearOf(s) || !DEAL_SIZES.includes(a.gpus) || !STANCES[a.stance]) return null
      const q = dealQuote(s, b, a.gpus, a.stance, a.prepay)
      const deposit = a.prepay ? Math.round(q.granted * gpuPrice(s, 'nvidia', currentGen(s)) * 0.3) : 0
      if (deposit && cashFor(s, b) < deposit) return null
      const pct = (x: number) => `${Math.round(Math.abs(x) * 1000) / 10}%`
      return {
        text: `${b.name} sat down with Nvidia about ${a.gpus.toLocaleString('en-US')} of its newest GPUs. Nvidia committed ${q.granted.toLocaleString('en-US')} on top of your usual allocation this year, at ${q.discount >= 0 ? `${pct(q.discount)} off` : `${pct(q.discount)} over`} list.${deposit ? ` The ${fmtMoney(deposit)} deposit is credited against the order.` : ''} Order them in Buy GPUs.`,
        tone: q.granted >= a.gpus ? 'good' : 'neutral',
        apply: (g) => {
          const x = cloud(g, a.id)!
          const fl = ensureFleet(x)
          fl.deal = { year: yearOf(g), gpus: q.granted, used: 0, discount: q.discount }
          if (deposit) {
            // A deposit is cash paid ahead: it comes back as a credit on the order.
            x.cash -= deposit
            fl.deposit = deposit
          }
        },
      }
    }
    case 'gpu_nvidia': {
      if (nvidiaDealProblem(b)) return null
      const check = nvidiaCheck(b)
      return {
        text: `Nvidia invested ${fmtMoney(check)} in ${b.name} for ${NVIDIA_STAKE * 100}% and signed a capacity backstop: for four years it rents any of your GPUs that would sit idle, at half the going rate. Everyone else's stake shrinks by ${NVIDIA_STAKE * 100}%.`,
        tone: 'good',
        apply: (g) => {
          const x = cloud(g, a.id)!
          x.ownership *= 1 - NVIDIA_STAKE
          for (const h of x.shareholders) h.share *= 1 - NVIDIA_STAKE
          x.shareholders.push({ name: 'Nvidia', kind: 'investor', share: NVIDIA_STAKE, invested: check })
          contribute(x, check)
          ensureFleet(x).nvidia = { stake: NVIDIA_STAKE, invested: check, backstopUntil: g.character.age + 4 }
        },
      }
    }
    case 'gpu_sell': {
      const f = ensureFleet(b)
      const c = f.clusters.find((x) => x.id === a.cluster)
      if (!c || c.ready > age) return null
      const price = resale(s, c)
      return {
        text: `${b.name} sold ${c.gpus.toLocaleString('en-US')} used ${genName(c.vendor, c.gen)} GPUs for ${fmtMoney(price)}.`,
        tone: 'neutral',
        apply: (g) => {
          const x = cloud(g, a.id)!
          x.cash += price
          x.equipment = Math.max(0, x.equipment - c.cost * 0.5)
          ensureFleet(x).clusters = ensureFleet(x).clusters.filter((y) => y.id !== c.id)
        },
      }
    }
  }
}

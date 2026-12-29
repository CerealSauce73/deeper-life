import { prestige } from './luxury'
import { Rng, mixSeed } from './rng'
import { isCompany, marketCap, stockOf } from './stocks'
import type { AdvisorStrategy, GameState, ManagedAccount, Outcome, ProRole, ProTier, Professional } from './types'
import { addLog, aOrAn, clamp, fmtMoney } from './util'
import { COMPANIES, companyByTicker as coOf } from './companies'
import { outlookOf, worldOf, yearOf } from './world'
import { WEALTH_FIRMS, feeOn, type WealthFirm } from './wealth'

// ---------- Your team ----------

export const PROS: Record<ProRole, { title: string; blurb: string; tiers: Record<ProTier, { label: string; fee: number; skill: [number, number]; perk: string }> }> = {
  lawyer: {
    title: 'Lawyer',
    blurb: 'On call for lawsuits, regulators and criminal charges.',
    tiers: {
      standard: { label: 'Solid attorney', fee: 40_000, skill: [45, 70], perk: 'Lawsuits cost 30% less; better odds in court and with the SEC.' },
      elite: { label: 'Elite law firm', fee: 250_000, skill: [75, 95], perk: 'Lawsuits cost half; fines and sentences shrink; the SEC fears them.' },
    },
  },
  accountant: {
    title: 'Accountant',
    blurb: 'Finds deductions and keeps your taxes down.',
    tiers: {
      standard: { label: 'Local CPA', fee: 8_000, skill: [45, 70], perk: "Cuts your income tax by 20% and your companies' costs by 2%." },
      elite: { label: 'Big-firm tax partner', fee: 40_000, skill: [75, 95], perk: "Cuts your income tax by 35% and your companies' costs by 4%." },
    },
  },
  advisor: {
    title: 'Financial advisor',
    blurb: 'Invests money for you and moves spare cash into the market.',
    tiers: {
      standard: { label: 'Bank advisor', fee: 2_000, skill: [40, 70], perk: 'Charges 1% a year of what they manage.' },
      elite: { label: 'Private wealth manager', fee: 25_000, skill: [65, 95], perk: 'Charges 1.5% a year, but picks better investments.' },
    },
  },
  estate: {
    title: 'Estate planning attorney',
    blurb: 'Sets up dynasty trusts, GRATs, life insurance trusts and family partnerships (Family tab, Estate planning).',
    tiers: {
      standard: { label: 'Estate attorney', fee: 15_000, skill: [45, 70], perk: 'Wills, trusts and the basic tools.' },
      elite: { label: 'Private-client firm', fee: 250_000, skill: [75, 95], perk: 'Bigger discounts that survive audits.' },
    },
  },
  broker: {
    title: 'Real estate advisor',
    blurb: 'Ranks cities by what rentals there should earn, in Real estate under Best markets.',
    tiers: {
      standard: { label: 'Local broker', fee: 12_000, skill: [40, 70], perk: 'A rough read on every market, and now and then a house a little under asking.' },
      elite: {
        label: 'Institutional real estate advisor',
        fee: 150_000,
        skill: [70, 95],
        perk: 'A sharp read on every market, plus off-market deals each year: a house and a whole apartment complex well under value.',
      },
    },
  },
}

const NAMES = ['Ruth Abernathy', 'Marcus Chen', 'Elena Vasquez', 'Howard Pike', 'Samira Okafor', 'Graham Holt', 'Nina Petrov', 'Theo Brandt', 'Imani Brooks', 'Desmond Ward']

export const proTier = (s: GameState, role: ProRole): 0 | 1 | 2 => (s.pros[role] ? (s.pros[role]!.tier === 'elite' ? 2 : 1) : 0)

export interface ProFirm {
  name: string
  role: ProRole
  tier: ProTier
  fee: number
  /** How well they do the job: 1 is a solid standard pro, 2 a classic top firm. */
  level: number
  skill: [number, number]
  /** The firm in the connected world, if it's one you can look up. */
  companyId?: string
  blurb: string
}

/** Real firms to hire your lawyer and accountant from. The best cost the most and do the most for you. */
export const PRO_FIRMS: Record<string, ProFirm> = {
  local_law: { name: 'Local attorney', role: 'lawyer', tier: 'standard', fee: 40_000, level: 0.8, skill: [40, 65], blurb: 'A solo practice in town.' },
  holland: { name: 'Holland & Knight', role: 'lawyer', tier: 'standard', fee: 100_000, level: 1, skill: [50, 72], blurb: 'A big national firm with offices everywhere.' },
  greenberg: { name: 'Greenberg Traurig', role: 'lawyer', tier: 'standard', fee: 140_000, level: 1.1, skill: [55, 75], blurb: 'A big full-service firm, strong in real estate.' },
  baker: { name: 'Baker McKenzie', role: 'lawyer', tier: 'elite', fee: 250_000, level: 1.6, skill: [65, 85], companyId: 'baker', blurb: 'Global reach for cross-border trouble.' },
  latham: { name: 'Latham & Watkins', role: 'lawyer', tier: 'elite', fee: 400_000, level: 1.8, skill: [72, 90], companyId: 'latham', blurb: 'Elite in deals and courtrooms alike.' },
  skadden: { name: 'Skadden', role: 'lawyer', tier: 'elite', fee: 500_000, level: 1.9, skill: [75, 92], companyId: 'skadden', blurb: 'Takeover and regulator fights are its home turf.' },
  kirkland: {
    name: 'Kirkland & Ellis',
    role: 'lawyer',
    tier: 'elite',
    fee: 650_000,
    level: 2,
    skill: [78, 94],
    companyId: 'kirkland',
    blurb: 'The biggest-billing firm in the world, with trial lawyers who win.',
  },
  wachtell: {
    name: 'Wachtell, Lipton',
    role: 'lawyer',
    tier: 'elite',
    fee: 900_000,
    level: 2.2,
    skill: [85, 98],
    companyId: 'wachtell',
    blurb: 'Takes only a few clients. The one boards call when everything is on the line.',
  },
  local_estate: { name: 'Local estate attorney', role: 'estate', tier: 'standard', fee: 15_000, level: 0.8, skill: [40, 65], blurb: 'Wills and simple trusts for local families.' },
  withers: { name: 'Withers', role: 'estate', tier: 'standard', fee: 120_000, level: 1.3, skill: [55, 78], blurb: 'A global private-client firm for families with homes in several countries.' },
  mwe: { name: 'McDermott Will & Emery', role: 'estate', tier: 'elite', fee: 250_000, level: 1.6, skill: [65, 85], blurb: 'One of the largest private-client practices in America.' },
  milbank: { name: 'Milbank', role: 'estate', tier: 'elite', fee: 350_000, level: 1.8, skill: [72, 90], blurb: 'Trusts and estates for old New York money.' },
  kozusko: {
    name: 'Kozusko Harris Duncan',
    role: 'estate',
    tier: 'elite',
    fee: 450_000,
    level: 2,
    skill: [80, 96],
    blurb: 'A boutique that works almost only for billionaire families and their trusts.',
  },
  local_cpa: { name: 'Local CPA', role: 'accountant', tier: 'standard', fee: 8_000, level: 0.8, skill: [40, 65], blurb: 'A small practice that does your return every spring.' },
  rsm: { name: 'RSM', role: 'accountant', tier: 'standard', fee: 25_000, level: 1, skill: [50, 72], blurb: 'The biggest firm below the Big Four.' },
  bdo: { name: 'BDO', role: 'accountant', tier: 'standard', fee: 30_000, level: 1.05, skill: [52, 74], blurb: 'Mid-market tax and audit worldwide.' },
  grant: { name: 'Grant Thornton', role: 'accountant', tier: 'standard', fee: 35_000, level: 1.1, skill: [55, 75], blurb: 'Strong with growing companies and their owners.' },
  kpmg: { name: 'KPMG', role: 'accountant', tier: 'elite', fee: 60_000, level: 1.7, skill: [70, 88], companyId: 'kpmg', blurb: 'Big Four tax partners for you and your companies.' },
  ey: { name: 'EY', role: 'accountant', tier: 'elite', fee: 75_000, level: 1.8, skill: [72, 90], companyId: 'ey', blurb: 'Big Four, with a deep private-client tax team.' },
  pwc: { name: 'PwC', role: 'accountant', tier: 'elite', fee: 90_000, level: 1.9, skill: [75, 92], companyId: 'pwc', blurb: 'Big Four, famous for its tax structuring.' },
  deloitte: {
    name: 'Deloitte',
    role: 'accountant',
    tier: 'elite',
    fee: 110_000,
    level: 2,
    skill: [78, 95],
    companyId: 'deloitte',
    blurb: 'The biggest of the Big Four, with the best family-office tax team.',
  },
}

/** What a firm does for you, in a sentence. */
export function firmPerk(f: ProFirm): string {
  const off = (n: number) => `${Math.round(n * 100)}%`
  if (f.role === 'estate')
    return `Partnership discounts near ${off(Math.min(0.35, 0.15 + f.level * 0.09))}, audit risk ${off(Math.max(0.08, 0.4 - f.level * 0.14))}, legal fees ${f.level >= 1.5 ? 'higher' : 'lower'}.`
  if (f.role === 'lawyer')
    return `Lawsuits cost ${off(1 - byLevel(f.level, [1, 0.7, 0.5]))} less, fines ${off(1 - byLevel(f.level, [1, 0.85, 0.6]))} less, and prison odds drop ${off(1 - byLevel(f.level, [1, 0.7, 0.4]))}.`
  return `Cuts your income tax by ${off(byLevel(f.level, [0, 0.2, 0.35]))} and your companies' costs by ${off(1 - byLevel(f.level, [1, 0.98, 0.96]))}.`
}

export const firmsFor = (role: ProRole) => Object.entries(PRO_FIRMS).filter(([, f]) => f.role === role)

/** How good your lawyer or accountant is: 0 for nobody, about 1 for a standard pro, 2 for a top firm, more for the very best. */
export function proLevel(s: GameState, role: ProRole): number {
  const p = s.pros[role]
  if (!p) return 0
  const f = p.firm ? PRO_FIRMS[p.firm] : undefined
  return f ? f.level : p.tier === 'elite' ? 2 : 1
}

/** Reads a value off [nobody, standard, top firm] points by level, going a little past the top for the best firms. */
const byLevel = (level: number, [a, b, c]: [number, number, number]) => (level <= 1 ? a + (b - a) * level : b + (c - b) * (level - 1))

export function hirePro(s: GameState, rng: Rng, role: ProRole, tier: ProTier, firmId?: string): Outcome | null {
  const f = firmId ? PRO_FIRMS[firmId] : undefined
  if (s.character.age < 18 || (firmId && (!f || f.role !== role))) return null
  if (f ? s.pros[role]?.firm === firmId : s.pros[role]?.tier === tier && !s.pros[role]?.firm) return null
  const t = PROS[role].tiers[f?.tier ?? tier]
  const fee = f?.fee ?? t.fee
  // Nobody takes you on without a year of their fee in the bank.
  if (s.money < fee) return null
  const skill = f?.skill ?? t.skill
  const pro: Professional = { name: rng.pick(NAMES), tier: f?.tier ?? tier, fee, skill: rng.int(skill[0], skill[1]), ...(firmId ? { firm: firmId } : {}) }
  const who = f ? (f.name.startsWith('Local') ? aOrAn(f.name.toLowerCase()) : `a partner at ${f.name}`) : aOrAn(t.label.toLowerCase())
  return {
    text: `You hired ${pro.name}, ${who}, as your ${PROS[role].title.toLowerCase()} for ${fmtMoney(fee)} a year.`,
    tone: 'neutral',
    apply: (g) => {
      g.pros[role] = pro
      // Becoming a client is a start with the firm itself.
      if (f?.companyId) {
        const w = worldOf(g)
        w.goodwill[f.companyId] = Math.min(60, (w.goodwill[f.companyId] ?? 0) + 15)
      }
    },
  }
}

export function firePro(s: GameState, role: ProRole): Outcome | null {
  const p = s.pros[role]
  if (!p) return null
  const back = role === 'advisor' && s.managed.balance > 0 ? Math.round(s.managed.balance) : 0
  return {
    text: `You let ${p.name} go.${back ? ` They returned the ${fmtMoney(back)} they managed for you.` : ''}`,
    tone: 'neutral',
    money: back,
    apply: (g) => {
      delete g.pros[role]
      if (back) g.managed = { ...g.managed, balance: 0, contributed: 0, sweep: false, positions: {}, basis: {}, bonds: 0, alts: undefined }
    },
  }
}

/** Retainers for the year. */
export const proFees = (s: GameState) => Object.values(s.pros).reduce((sum, p) => sum + (p?.fee ?? 0), 0)

/** Share of income tax your accountant saves you. */
export const taxSaving = (s: GameState) => byLevel(proLevel(s, 'accountant'), [0, 0.2, 0.35])
/** Deductions and better bookkeeping for the companies you own. */
export const bookkeeping = (s: GameState) => byLevel(proLevel(s, 'accountant'), [1, 0.98, 0.96])

/** Multiplier on lawsuit damages, fines and the odds of prison. */
export function legalShield(s: GameState) {
  const l = proLevel(s, 'lawyer')
  return { damages: byLevel(l, [1, 0.7, 0.5]), fines: byLevel(l, [1, 0.85, 0.6]), jail: byLevel(l, [1, 0.7, 0.4]), odds: byLevel(l, [0, 0.1, 0.2]) }
}

// ---------- Managed money ----------

export const newManagedAccount = (): ManagedAccount => ({ balance: 0, strategy: 'balanced', sweep: false, keep: 50_000, lastReturn: 0, contributed: 0 })

export const STRATEGIES: Record<AdvisorStrategy, { label: string; blurb: string }> = {
  conservative: { label: 'Conservative', blurb: 'Mostly bonds. Small, steady gains.' },
  balanced: { label: 'Balanced', blurb: 'About 60% stocks, the rest bonds.' },
  aggressive: { label: 'Aggressive', blurb: 'All stocks, some risky bets. Big swings.' },
}

/** How much of the account goes into stocks; the rest sits in bonds. */
export const STOCK_SHARE: Record<AdvisorStrategy, number> = { conservative: 0.25, balanced: 0.6, aggressive: 1 }
const PICKS = 15
const PER_SECTOR = 3

const priceOf = (s: GameState, t: string) => stockOf(s, t)?.price ?? 0

/** What the stocks in the account are worth right now. */
export const managedStocks = (s: GameState) => Object.entries(s.managed.positions ?? {}).reduce((sum, [t, n]) => sum + n * priceOf(s, t), 0)

/** The holdings, biggest first, with how each has done since it was bought. */
export function managedHoldings(s: GameState) {
  const m = s.managed
  return Object.entries(m.positions ?? {})
    .map(([ticker, shares]) => {
      const st = stockOf(s, ticker)
      const price = st?.price ?? 0
      const basis = m.basis?.[ticker] ?? price
      return { ticker, name: st?.name ?? ticker, sector: st?.sector, shares, value: Math.round(shares * price), change: basis ? price / basis - 1 : 0 }
    })
    .sort((a, b) => b.value - a.value)
}

/**
 * The advisor's picks: real companies only, a few per sector. Everyone draws a bit of luck; better advisors
 * also see which companies are about to surprise and lean that way. Aggressive mixes favor big swingers,
 * conservative ones favor dividends.
 */
export function pickStocks(s: GameState, rng: Rng, strategy: AdvisorStrategy, skill: number) {
  // Real managers mostly can't call the market: even the best see only a little of what's coming.
  const sight = Math.max(0, skill - 50) / 1500
  const year = yearOf(s) + 1
  const scored = s.stocks.stocks
    .filter((st) => isCompany(st) && !st.businessId && st.price > 0 && coOf(st.ticker) && COMPANIES[coOf(st.ticker)!].ticker)
    .map((st) => {
      const tilt = strategy === 'aggressive' ? (st.beta - 1) * 0.12 : strategy === 'conservative' ? st.dividend * 4 - (st.beta - 1) * 0.1 : st.dividend
      return { st, score: rng.next() * 0.3 + tilt + sight * outlookOf(s, coOf(st.ticker)!, year) }
    })
    .sort((a, b) => b.score - a.score)
  const per: Record<string, number> = {}
  const out = []
  for (const x of scored) {
    if ((per[x.st.sector] ?? 0) >= PER_SECTOR) continue
    per[x.st.sector] = (per[x.st.sector] ?? 0) + 1
    out.push(x.st)
    if (out.length >= PICKS) break
  }
  return out
}

/** Sells the stocks and bonds and buys a fresh mix worth `liquid`, split by the strategy. Alternatives stay. */
function rebalance(s: GameState, rng: Rng, liquid: number) {
  const idx = advisorFirmDef(s)?.index ? stockOf(s, 'IDX') : undefined
  if (idx) {
    // Index firms buy the whole market, not picks.
    const inStocks = liquid * STOCK_SHARE[s.managed.strategy]
    s.managed.positions = { IDX: inStocks / idx.price }
    s.managed.basis = { IDX: idx.price }
    s.managed.bonds = Math.round(liquid - inStocks)
  } else rebalanceAccount(s, rng, s.managed, s.managed.strategy, s.pros.advisor?.skill ?? 50, liquid)
  s.managed.balance = Math.round(liquid + (s.managed.alts ?? 0))
}

/** Any account run by an advisor: real stock picks plus bonds. */
export function rebalanceAccount(s: GameState, rng: Rng, m: Pick<ManagedAccount, 'balance' | 'positions' | 'bonds' | 'basis'>, strategy: AdvisorStrategy, skill: number, total: number) {
  const picks = pickStocks(s, rng, strategy, skill)
  const inStocks = picks.length ? total * STOCK_SHARE[strategy] : 0
  m.positions = {}
  m.basis = {}
  for (const st of picks) {
    m.positions[st.ticker] = inStocks / picks.length / st.price
    m.basis[st.ticker] = st.price
  }
  m.bonds = Math.round(total - inStocks)
  m.balance = Math.round(total)
}

/** Luck for trades between birthdays, fixed by the year so Age Down replays the same picks. */
const tradeRng = (s: GameState, salt: number) => new Rng(mixSeed(s.character.birthYear, yearOf(s), salt, Math.round(s.managed.balance) % 1_000_003))

/** Adds or takes money, scaling every holding and the bonds alike. Alternatives stay put. */
export function resizeManaged(s: GameState, total: number) {
  resize(s, total)
}
function resize(s: GameState, total: number) {
  const m = s.managed
  const alts = Math.min(m.alts ?? 0, total)
  const liquid = total - alts
  const now = managedStocks(s) + (m.bonds ?? 0)
  if (!m.positions || !Object.keys(m.positions).length || now <= 0) {
    rebalance(s, tradeRng(s, 1), liquid)
  } else {
    const k = liquid / now
    for (const t of Object.keys(m.positions)) m.positions[t] *= k
    m.bonds = Math.round((m.bonds ?? 0) * k)
  }
  m.alts = alts || undefined
  m.balance = Math.round(total)
}

// ---------- Your wealth manager ----------

/** Money arriving from elsewhere (an old outside manager), added to the account as it stands. */
export function addToManaged(g: GameState, amount: number) {
  resize(g, g.managed.balance + amount)
  g.managed.contributed += amount
}

/** The firm that runs your account. Older saves hired a tier, not a firm. */
export function advisorFirm(s: GameState): string | undefined {
  const a = s.pros.advisor
  if (!a) return undefined
  if (a.firm && WEALTH_FIRMS[a.firm]) return a.firm
  return a.tier === 'elite' ? (s.managed.balance >= 10e6 ? 'jpm' : 'ubs') : 'merrill'
}
export const advisorFirmDef = (s: GameState): WealthFirm | undefined => (advisorFirm(s) ? WEALTH_FIRMS[advisorFirm(s)!] : undefined)
/** What a firm would charge on this account in a year, alternatives at the higher rate. */
export function managerFee(f: WealthFirm, m: Pick<ManagedAccount, 'balance' | 'alts'>) {
  const alts = m.alts ?? 0
  const all = feeOn(f, m.balance, 'balanced')
  return Math.round(all * (1 + (m.balance > 0 ? (0.6 * alts) / m.balance : 0)))
}
/** What you have that a firm counts toward its minimum. */
export const investable = (s: GameState) => s.money + s.managed.balance
export function managerProblem(s: GameState, firm: string): string | null {
  const f = WEALTH_FIRMS[firm]
  if (!f) return 'Unknown firm'
  if (s.character.age < 18) return 'You need to be 18'
  if (advisorFirm(s) === firm && s.pros.advisor?.firm) return 'Already yours'
  if (investable(s) < f.min) return `Takes clients with ${fmtMoney(f.min)} or more`
  return null
}
/** Hire or switch: your holdings move over as they are, and the new manager rebalances next year. */
export function hireManager(s: GameState, rng: Rng, firm: string): Outcome | null {
  if (managerProblem(s, firm)) return null
  const f = WEALTH_FIRMS[firm]
  const name = rng.pick(NAMES)
  const skill = rng.int(f.skill[0], f.skill[1])
  const old = s.pros.advisor
  return {
    text: `${name} at ${f.name} is now your ${f.min >= 5e6 ? 'private banker' : 'financial advisor'}.${old && s.managed.balance > 0 ? ` Your ${fmtMoney(s.managed.balance)} account moved over as it was.` : ''} The fee is about ${(f.fee * 100).toFixed(2)}% a year on the first $10M, less above that.`,
    tone: 'neutral',
    apply: (g) => {
      g.pros.advisor = { name, tier: f.min >= 5e6 ? 'elite' : 'standard', fee: 0, skill, firm }
      if (f.companyId) {
        const w = worldOf(g)
        w.goodwill[f.companyId] = Math.min(60, (w.goodwill[f.companyId] ?? 0) + 10)
      }
    },
  }
}
/** Alternatives need a firm that runs them and at least $5M in the account. */
export const altsProblem = (s: GameState) => (!advisorFirmDef(s)?.alts ? 'Your firm doesn’t offer private funds' : s.managed.balance < 5e6 ? 'Needs $5M or more in the account' : null)
export const canHarvest = (s: GameState) => advisorFirm(s) !== 'edward_jones'
/** How much can come out now: everything but three quarters of the alternatives. */
export const withdrawLimit = (s: GameState) => Math.round(s.managed.balance - (s.managed.alts ?? 0) * 0.75)

/** Older saves kept one balance; this buys real holdings with it. Returns what was bought, for the log. */
export function convertManaged(s: GameState): number {
  const m = s.managed
  if (!s.pros.advisor || m.balance <= 0 || m.positions) return 0
  rebalance(s, tradeRng(s, 2), m.balance)
  return Object.keys(m.positions ?? {}).length
}

export function depositManaged(s: GameState, amount: number): Outcome | null {
  if (!s.pros.advisor || amount <= 0 || s.money < amount) return null
  return {
    text: `You gave ${s.pros.advisor.name} ${fmtMoney(amount)} to invest.`,
    tone: 'neutral',
    money: -amount,
    apply: (g) => {
      resize(g, g.managed.balance + amount)
      g.managed.contributed += amount
    },
  }
}

export function withdrawManaged(s: GameState, amount: number | 'all'): Outcome | null {
  const take = Math.round(Math.min(amount === 'all' ? s.managed.balance : amount, s.managed.balance, withdrawLimit(s)))
  if (take <= 0) return null
  const locked = s.managed.balance - take >= 1 && amount === 'all'
  return {
    text: `Your advisor sold ${take >= s.managed.balance ? 'everything' : 'some of your holdings'} and sent ${fmtMoney(take)} back to your bank account.${locked ? ' The rest is in private funds: you can take another quarter of it next year.' : ''}`,
    tone: 'neutral',
    money: take,
    apply: (g) => {
      const left = g.managed.balance - take
      // Selling out of private funds means a quarter of them at most; the rest of a withdrawal comes from stocks and bonds.
      const liquid = g.managed.balance - (g.managed.alts ?? 0)
      if (take > liquid) g.managed.alts = Math.max(0, (g.managed.alts ?? 0) - (take - liquid))
      if (left <= 0) g.managed = { ...g.managed, balance: 0, positions: {}, basis: {}, bonds: 0, alts: undefined }
      else resize(g, left)
      g.managed.contributed = Math.max(0, g.managed.contributed - take)
    },
  }
}

export function setManaged(s: GameState, set: Partial<Pick<ManagedAccount, 'strategy' | 'sweep' | 'keep' | 'altShare' | 'harvest'>>): Outcome | null {
  if (!s.pros.advisor) return null
  if (set.altShare && altsProblem(s)) return null
  if (set.harvest && !canHarvest(s)) return null
  return {
    text: '',
    apply: (g) => {
      const old = g.managed.strategy
      Object.assign(g.managed, set)
      // A new strategy means a new mix.
      if (set.strategy && set.strategy !== old && g.managed.balance > 0) rebalance(g, tradeRng(g, 3), g.managed.balance - (g.managed.alts ?? 0))
    },
  }
}

/** A year of investing. Runs after the market has moved: the holdings are marked to their new prices, dividends and bond interest come in, the fee goes out, and the advisor rebalances into next year's picks. */
export function managedTick(s: GameState, rng: Rng) {
  const a = s.pros.advisor
  const m = s.managed
  if (!a || m.balance <= 0) return
  if (!m.positions) convertManaged(s)
  const f = advisorFirmDef(s)!
  const before = m.balance
  const held = Object.entries(m.positions ?? {})
  const stocks = managedStocks(s)
  const dividends = held.reduce((sum, [t, n]) => sum + n * priceOf(s, t) * (stockOf(s, t)?.dividend ?? 0), 0)
  const bonds = (m.bonds ?? 0) * (1 + s.stocks.rate + (m.strategy === 'conservative' ? 0.005 : 0))
  // Private funds: a premium over a muted market, with their own swings.
  const alts = (m.alts ?? 0) * (1 + 0.6 * s.stocks.change + 0.035 + (a.skill - 50) / 600 + rng.float(-0.06, 0.06))
  // Tax-loss harvesting: selling losers to offset gains keeps money that would have gone to tax, most in down years.
  const harvest = m.harvest && canHarvest(s) ? Math.round(stocks * (s.stocks.change < 0 ? 0.02 : 0.004)) : 0
  const gross = stocks + dividends + bonds + alts + harvest
  // A family office CIO negotiates the bank's fee down, about 20%, since the bank now competes with other managers.
  const fee = Math.round(managerFee(f, { balance: gross, alts }) * (s.wealth?.cio ? 0.8 : 1))
  const net = Math.max(0, gross - fee)
  const r = before > 0 ? net / before - 1 : 0
  // The yardstick: an index fund with the same mix of stocks and bonds.
  const market = STOCK_SHARE[m.strategy] * (s.stocks.change + 0.015) + (1 - STOCK_SHARE[m.strategy]) * s.stocks.rate
  const best = managedHoldings(s).sort((x, y) => y.change - x.change)[0]
  // Rebalance: private funds move toward the target share, but only a quarter can be sold a year.
  const target = altsProblem({ ...s, managed: { ...m, balance: net } }) ? 0 : net * (m.altShare ?? 0)
  m.alts = Math.round(Math.min(net, target >= alts ? target : Math.max(target, alts * 0.75))) || undefined
  rebalance(s, rng, net - (m.alts ?? 0))
  m.lastReturn = Math.round(r * 1000) / 1000
  m.fee = fee
  m.history = [...(m.history ?? []), m.lastReturn].slice(-10)
  m.bench = [...(m.bench ?? []), Math.round(market * 1000) / 1000].slice(-10)
  addLog(
    s,
    `${a.name} at ${f.name} earned you ${(r * 100).toFixed(1)}% after fees (an index mix like yours did ${(market * 100).toFixed(1)}%)${best && best.change > 0.1 ? `; best pick ${best.name}, up ${Math.round(best.change * 100)}%` : ''}${harvest ? `; tax-loss harvesting saved ${fmtMoney(harvest)}` : ''}. Fee ${fmtMoney(fee)}. The account is ${fmtMoney(m.balance)}.`,
    r >= 0 ? 'good' : 'bad',
  )
}

/** Moves spare cash into the managed account once the year's bills are paid. */
export function sweepCash(s: GameState) {
  const m = s.managed
  if (!s.pros.advisor || !m.sweep) return
  const spare = Math.floor((s.money - m.keep) / 1000) * 1000
  if (spare < 5_000) return
  s.money -= spare
  resize(s, m.balance + spare)
  m.contributed += spare
  addLog(s, `Your advisor moved ${fmtMoney(spare)} of spare cash into your investments.`, 'neutral')
}

// ---------- Board seats ----------

export const MAX_SEATS = 5

/** Your odds of being offered a seat. Owning shares, a track record and money all help. */
export function seatChance(s: GameState, ticker: string): number {
  const st = stockOf(s, ticker)
  if (!st || !isCompany(st) || st.businessId) return 0
  const stake = st.shares ? (s.stocks.holdings[ticker] ?? 0) / st.shares : 0
  const rep = typeof s.flags.investor_rep === 'number' ? s.flags.investor_rep : 50
  const worth = s.money + s.businesses.reduce((sum, b) => sum + b.value * b.ownership, 0)
  const record = (s.flags.ipo ? 0.12 : 0) + (s.flags.sold_company ? 0.08 : 0) + (s.flags.takeover ? 0.1 : 0) + (s.education.degrees.includes('mba') ? 0.08 : 0)
  const scandal = s.flags.fraud || s.flags.convicted ? 0.25 : 0
  const standing = prestige(s) * 0.01 + s.renown.fame / 800 + (s.renown.image - 50) / 400
  return clamp(Math.round((0.03 + stake * 15 + (rep - 50) / 250 + Math.min(0.25, worth / 200_000_000) + record + standing + (s.stats.smarts - 50) / 500 - scandal) * 100), 0, 90) / 100
}

export const directorFee = (cap: number) => Math.round(Math.min(500_000, Math.max(80_000, cap * 0.00006)) / 1000) * 1000

export function seekSeat(s: GameState, rng: Rng, ticker: string): Outcome | null {
  const st = stockOf(s, ticker)
  if (!st || s.character.age < 25 || s.boardSeats.length >= MAX_SEATS || s.boardSeats.some((x) => x.ticker === ticker)) return null
  const odds = seatChance(s, ticker)
  if (!odds) return null
  if (!rng.chance(odds)) return { text: `You asked to join the board of ${st.name.replace(/\.$/, '')}. They chose someone else.`, tone: 'bad', stats: { happiness: -2 } }
  const fee = directorFee(marketCap(st))
  return {
    text: `You were elected to the board of directors of ${st.name}. The seat pays ${fmtMoney(fee)} a year.`,
    tone: 'good',
    stats: { happiness: 6 },
    apply: (g) => void g.boardSeats.push({ ticker, company: st.name, fee, since: g.character.age }),
  }
}

export function leaveSeat(s: GameState, ticker: string): Outcome | null {
  const seat = s.boardSeats.find((x) => x.ticker === ticker)
  if (!seat) return null
  return { text: `You stepped down from the board of ${seat.company}.`, tone: 'neutral', apply: (g) => void (g.boardSeats = g.boardSeats.filter((x) => x.ticker !== ticker)) }
}

/** Pays director fees and drops seats at companies that no longer exist. Returns fees earned. */
export function boardTick(s: GameState): number {
  let fees = 0
  for (const seat of [...s.boardSeats]) {
    const st = stockOf(s, seat.ticker)
    if (!st || st.businessId) {
      addLog(s, `Your seat on the board of ${seat.company} ended when the company ${st ? 'was taken over' : 'disappeared'}.`, 'neutral')
      s.boardSeats = s.boardSeats.filter((x) => x !== seat)
      continue
    }
    fees += seat.fee
  }
  return fees
}

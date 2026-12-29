import type { CostLines } from './accounting'
import type { GameEvent } from './events'
import { mail } from './inbox'
import { OFFICES, PARTIES, partyInPower } from './politics'
import { WORLD, worldRng, type Rng } from './rng'
import type { Business, BusinessType, GameState, Outcome, Party } from './types'
import { addLog, clamp, fmtMoney } from './util'
import { thinkTankPull } from './nonprofit'

// Regulation by industry: real kinds of rules (tariffs, drug pricing, carbon taxes, export controls)
// that Congress and the agencies turn on and off. Every year a few bills come up for a vote; you can
// pay lobbyists to push them either way, get your own bill introduced, and testify when called.
// A rule in force changes revenue and costs for every company in the industries it touches.

export type RuleId =
  | 'auto_tariffs'
  | 'ev_credits'
  | 'drug_pricing'
  | 'fast_fda'
  | 'bank_capital'
  | 'data_privacy'
  | 'ai_rules'
  | 'net_neutrality'
  | 'spectrum'
  | 'drilling'
  | 'carbon_tax'
  | 'min_wage'
  | 'alcohol_tax'
  | 'craft_relief'
  | 'defense_budget'
  | 'arms_exports'
  | 'loot_boxes'
  | 'trucker_hours'
  | 'airline_refunds'
  | 'rate_caps'
  | 'zoning'
  | 'farm_bill'
  | 'film_credits'
  | 'surprise_billing'
  | 'tort_reform'
  | 'str_crackdown'

export interface Effect {
  types: BusinessType[]
  revenue?: number
  cogs?: number
  wages?: number
  /** Compliance work, as a share of revenue, added to overhead. */
  compliance?: number
}

export interface Rule {
  label: string
  /** What it does when it's law. */
  blurb: string
  /** The agency or body that writes and enforces it. */
  who: string
  /** The party that pushes to make it law. */
  lean: Party | null
  effects: Effect[]
}

const SHOPS: BusinessType[] = ['restaurant', 'coffee_shop', 'food_truck', 'bar', 'retail_store', 'salon', 'gym', 'franchise', 'hotel']
const DATA: BusinessType[] = ['tech_startup', 'game_studio', 'media_company', 'telecom', 'cloud']

export const RULES: Record<RuleId, Rule> = {
  auto_tariffs: {
    label: 'Tariffs on imported cars and parts',
    blurb: 'A 25% tariff on imported vehicles and parts. Carmakers pay more for parts and dealers for stock.',
    who: 'Commerce Department and U.S. Trade Representative',
    lean: 'liberty',
    effects: [
      { types: ['automaker'], cogs: 1.06 },
      { types: ['car_dealership'], cogs: 1.03 },
      { types: ['factory'], cogs: 1.02 },
    ],
  },
  ev_credits: {
    label: 'Electric vehicle tax credits',
    blurb: 'A $7,500 credit for buyers of electric cars made in America.',
    who: 'Treasury and the IRS',
    lean: 'unity',
    effects: [
      { types: ['automaker'], revenue: 1.04 },
      { types: ['car_dealership'], revenue: 1.02 },
    ],
  },
  drug_pricing: {
    label: 'Medicare drug price negotiation',
    blurb: "Medicare negotiates prices on the best-selling drugs. Pharma's biggest products earn less.",
    who: 'Centers for Medicare & Medicaid Services',
    lean: 'unity',
    effects: [{ types: ['pharma'], revenue: 0.92 }],
  },
  fast_fda: {
    label: 'Faster FDA drug approvals',
    blurb: 'Shorter reviews and more fast-track designations. Drugs reach market sooner and trials cost less.',
    who: 'Food and Drug Administration',
    lean: 'liberty',
    effects: [{ types: ['pharma'], revenue: 1.03, cogs: 0.96 }],
  },
  bank_capital: {
    label: 'Tougher bank capital rules',
    blurb: 'Banks must hold more capital against loans (the Basel endgame). Less lending, more compliance staff.',
    who: 'Federal Reserve, FDIC and OCC',
    lean: 'unity',
    effects: [
      { types: ['bank'], revenue: 0.95, compliance: 0.01 },
      { types: ['insurance'], compliance: 0.004 },
    ],
  },
  data_privacy: {
    label: 'Federal data privacy law',
    blurb: 'Consent before collecting data, the right to delete, big fines for breaches. Ads target worse.',
    who: 'Federal Trade Commission',
    lean: 'unity',
    effects: [
      { types: DATA, revenue: 0.98, compliance: 0.012 },
      { types: ['bank', 'insurance', 'retail_store'], compliance: 0.004 },
    ],
  },
  ai_rules: {
    label: 'AI safety and disclosure rules',
    blurb: 'Testing, audits and disclosure for powerful AI systems.',
    who: 'Commerce Department (NIST)',
    lean: 'unity',
    effects: [{ types: ['tech_startup', 'game_studio', 'cloud'], compliance: 0.01 }],
  },
  net_neutrality: {
    label: 'Net neutrality',
    blurb: 'Internet providers must treat all traffic the same: no paid fast lanes.',
    who: 'Federal Communications Commission',
    lean: 'unity',
    effects: [
      { types: ['telecom'], revenue: 0.96 },
      { types: ['media_company', 'tech_startup'], revenue: 1.01 },
    ],
  },
  spectrum: {
    label: 'New wireless spectrum auction',
    blurb: 'The government auctions more airwaves. Carriers can sell faster service.',
    who: 'Federal Communications Commission',
    lean: 'liberty',
    effects: [{ types: ['telecom'], revenue: 1.04 }],
  },
  drilling: {
    label: 'Open federal land to drilling',
    blurb: 'More leases on federal land and offshore, and faster permits. Oil costs less to get out of the ground.',
    who: 'Interior Department (Bureau of Land Management)',
    lean: 'liberty',
    effects: [{ types: ['oil_gas'], cogs: 0.94 }],
  },
  carbon_tax: {
    label: 'Carbon tax',
    blurb: 'A tax on every ton of carbon burned. Fuel, flights and freight all cost more.',
    who: 'EPA and Treasury',
    lean: 'unity',
    effects: [
      { types: ['oil_gas'], cogs: 1.08 },
      { types: ['airline'], cogs: 1.05 },
      { types: ['trucking', 'logistics'], cogs: 1.03 },
      { types: ['factory', 'construction'], cogs: 1.02 },
    ],
  },
  min_wage: {
    label: '$17 federal minimum wage',
    blurb: 'The federal minimum wage rises to $17 an hour. Restaurants, shops and hotels pay more.',
    who: 'Labor Department',
    lean: 'unity',
    effects: [
      { types: SHOPS, wages: 1.07 },
      { types: ['farm'], wages: 1.05 },
    ],
  },
  alcohol_tax: {
    label: 'Higher federal alcohol taxes',
    blurb: 'Excise taxes on beer, wine and spirits go up. Drinkers buy a little less.',
    who: 'Treasury (TTB)',
    lean: 'unity',
    effects: [
      { types: ['brewery'], revenue: 0.95 },
      { types: ['bar'], revenue: 0.98 },
    ],
  },
  craft_relief: {
    label: 'Craft beverage tax relief',
    blurb: 'Lower excise rates on the first barrels a brewer makes each year.',
    who: 'Treasury (TTB)',
    lean: 'liberty',
    effects: [{ types: ['brewery'], cogs: 0.96 }],
  },
  defense_budget: {
    label: 'A bigger defense budget',
    blurb: 'Congress adds tens of billions for ships, jets, missiles and munitions.',
    who: 'Congress (armed services and appropriations)',
    lean: 'liberty',
    effects: [{ types: ['defense'], revenue: 1.08 }],
  },
  arms_exports: {
    label: 'Looser arms export rules',
    blurb: 'Faster State Department approval for weapons sales to allies.',
    who: 'State Department (ITAR)',
    lean: 'liberty',
    effects: [{ types: ['defense'], revenue: 1.05 }],
  },
  loot_boxes: {
    label: 'Loot box ban',
    blurb: 'Paid random rewards in games are treated as gambling and banned for minors.',
    who: 'Federal Trade Commission',
    lean: 'unity',
    effects: [{ types: ['game_studio'], revenue: 0.94 }],
  },
  trucker_hours: {
    label: 'Stricter trucker hours rules',
    blurb: 'Shorter driving shifts and electronic logs. More drivers for the same freight.',
    who: 'Transportation Department (FMCSA)',
    lean: 'unity',
    effects: [{ types: ['trucking', 'logistics'], wages: 1.04 }],
  },
  airline_refunds: {
    label: 'Automatic airline refunds',
    blurb: 'Cash refunds for cancelled or badly delayed flights, without asking.',
    who: 'Transportation Department',
    lean: 'unity',
    effects: [{ types: ['airline'], revenue: 0.98 }],
  },
  rate_caps: {
    label: 'Caps on insurance rate increases',
    blurb: 'Regulators must approve premium hikes, and cap them. Insurers cover rising claims more slowly.',
    who: 'State insurance commissioners',
    lean: 'unity',
    effects: [{ types: ['insurance'], revenue: 0.95 }],
  },
  zoning: {
    label: 'Zoning reform for more housing',
    blurb: 'Federal grants push cities to allow apartments and faster permits.',
    who: 'Housing and Urban Development',
    lean: null,
    effects: [
      { types: ['construction'], revenue: 1.05 },
      { types: ['real_estate_firm'], revenue: 1.03 },
    ],
  },
  farm_bill: {
    label: 'A richer farm bill',
    blurb: 'Bigger crop insurance and price supports for farmers.',
    who: 'Agriculture Department',
    lean: null,
    effects: [{ types: ['farm'], revenue: 1.06 }],
  },
  film_credits: {
    label: 'Federal film production credits',
    blurb: 'A tax credit for movies and shows made in America.',
    who: 'Treasury and the IRS',
    lean: null,
    effects: [{ types: ['film_studio', 'media_company'], cogs: 0.95 }],
  },
  surprise_billing: {
    label: 'Ban on surprise medical bills',
    blurb: 'Out-of-network bills go to arbitration instead of the patient.',
    who: 'Health and Human Services',
    lean: 'unity',
    effects: [
      { types: ['medical_clinic'], revenue: 0.96 },
      { types: ['insurance'], revenue: 1.01 },
    ],
  },
  tort_reform: {
    label: 'Tort reform',
    blurb: 'Caps on damages in lawsuits. Fewer big verdicts, cheaper liability cover.',
    who: 'Congress (judiciary committees)',
    lean: 'liberty',
    effects: [
      { types: ['law_firm'], revenue: 0.94 },
      { types: ['medical_clinic', 'pharma', 'automaker'], cogs: 0.99 },
      { types: ['insurance'], cogs: 0.98 },
    ],
  },
  str_crackdown: {
    label: 'Short-term rental crackdown',
    blurb: 'Limits on vacation rentals in big cities. Travelers go back to hotels.',
    who: 'City councils, backed by federal housing money',
    lean: 'unity',
    effects: [{ types: ['hotel'], revenue: 1.03 }],
  },
}
export const RULE_IDS = Object.keys(RULES) as RuleId[]

export interface Bill {
  rule: RuleId
  /** True: make it law. False: repeal it. */
  enact: boolean
  /** Lobbying you paid for: + pushes it to pass, - to fail. */
  spent: number
  /** Extra push from things that happened this year, like your testimony. */
  shift: number
  /** You got it introduced. */
  yours?: boolean
}

export interface Regulation {
  /** Rules in force. */
  rules: RuleId[]
  /** Up for a vote at your next birthday. */
  bills: Bill[]
  /** Bills you saw pass or fail, newest last. */
  past: { rule: RuleId; enact: boolean; passed: boolean; age: number; spent: number }[]
  /** Lobbying you paid for, all time. */
  spentTotal: number
  /** Policy people you got close to this year: a small edge on bills until this age. */
  ear?: number
}

export const LOBBY_AMOUNTS = [250_000, 1_000_000, 5_000_000, 25_000_000]
export const PROPOSE_COST = 2_000_000

export const regulationOf = (s: GameState): Regulation => s.regulation ?? { rules: [], bills: [], past: [], spentTotal: 0 }
const ensure = (g: GameState) => (g.regulation ??= { rules: [], bills: [], past: [], spentTotal: 0 })
export const ruleOn = (s: GameState, id: RuleId) => regulationOf(s).rules.includes(id)

const effectFor = (r: Rule, t: BusinessType) => r.effects.find((e) => e.types.includes(t))
export const touches = (id: RuleId, t: BusinessType) => !!effectFor(RULES[id], t)
/** Whether a rule being law is good (+1) or bad (-1) for a type of business. */
export function goodFor(id: RuleId, t: BusinessType): number {
  const e = effectFor(RULES[id], t)
  if (!e) return 0
  const score = (e.revenue ?? 1) - 1 - ((e.cogs ?? 1) - 1) * 0.6 - ((e.wages ?? 1) - 1) * 0.3 - (e.compliance ?? 0) * 2
  return score > 0 ? 1 : score < 0 ? -1 : 0
}

/** Changes a company's year for the rules in force. Returns compliance cost to add to overhead. */
export function regulationYear(s: GameState, b: Business, lines: CostLines): number {
  let compliance = 0
  for (const id of regulationOf(s).rules) {
    const e = effectFor(RULES[id], b.type)
    if (!e) continue
    if (e.revenue) lines.revenue = Math.round(lines.revenue * e.revenue)
    if (e.cogs) lines.cogs = Math.round(lines.cogs * e.cogs)
    if (e.wages) lines.wages = Math.round(lines.wages * e.wages)
    if (e.compliance) compliance += lines.revenue * e.compliance
  }
  return Math.round(compliance)
}

/** About what a rule is worth to one company a year, from its last books: + helps, - hurts. */
export function ruleImpact(b: Business, id: RuleId): number {
  const e = effectFor(RULES[id], b.type)
  const y = b.books[b.books.length - 1]
  if (!e || !y) return 0
  return Math.round(y.revenue * ((e.revenue ?? 1) - 1) - y.cogs * ((e.cogs ?? 1) - 1) - y.wages * ((e.wages ?? 1) - 1) - y.revenue * (e.compliance ?? 0))
}

/** What a bill passing would mean for all your companies a year. */
export function billImpact(s: GameState, bill: Bill): number {
  const sign = bill.enact ? 1 : -1
  return s.businesses.reduce((sum, b) => sum + sign * ruleImpact(b, bill.rule), 0)
}

/** Your pull in Washington, 0 to about 0.2: influence, lobbyists, office, policy friends. */
function pull(s: GameState) {
  const politicos = (s.network?.contacts ?? []).filter((c) => c.circle === 'politics' && c.closeness >= 50 && !c.bust).length
  const reg = regulationOf(s)
  return s.politics.influence / 600 + (s.politics.lobbying ? 0.04 : 0) + Math.min(0.05, politicos * 0.01) + (reg.ear && reg.ear >= s.character.age ? 0.04 : 0) + thinkTankPull(s)
}

/** How hard your money pushes: real lobbying has steep diminishing returns. */
const moneyPush = (spent: number) => 0.3 * (1 - Math.exp(-Math.abs(spent) / 6_000_000))

export function passChance(s: GameState, bill: Bill): number {
  const r = RULES[bill.rule]
  const power = partyInPower(s)
  // The party that wants the rule pushes it when it holds power; repeal works the other way.
  const want = r.lean === null ? 0 : r.lean === power ? 0.18 : power ? -0.14 : 0
  let p = 0.36 + (bill.enact ? want : -want) + (bill.yours ? 0.05 : 0) + bill.shift
  if (bill.spent) p += Math.sign(bill.spent) * moneyPush(bill.spent) * (0.6 + pull(s) * 3)
  const office = s.politics.office
  if (office && OFFICES[office.kind].national && bill.spent) p += Math.sign(bill.spent) * 0.08
  // A president who opposes a bill vetoes it.
  if (office?.kind === 'president' && bill.spent < 0) p *= 0.15
  return Math.max(0.03, Math.min(0.95, p))
}

export function lobbyProblem(s: GameState, rule: RuleId, amount: number): string | null {
  if (s.character.age < 21) return 'You need to be 21.'
  if (!regulationOf(s).bills.some((b) => b.rule === rule)) return 'That bill is no longer up.'
  if (s.actionsThisYear.includes(`lobby:${rule}`)) return 'Your lobbyists are already working this bill.'
  if (s.money < amount) return `You need ${fmtMoney(amount)}.`
  return null
}

function lobby(s: GameState, rng: Rng, rule: RuleId, amount: number, pass: boolean): Outcome | null {
  if (lobbyProblem(s, rule, amount)) return null
  const bill = regulationOf(s).bills.find((b) => b.rule === rule)!
  const before = passChance(s, bill)
  const after = passChance(s, { ...bill, spent: bill.spent + (pass ? amount : -amount) })
  // Big money gets noticed.
  const caught = amount >= 5_000_000 && rng.chance(amount >= 25_000_000 ? 0.2 : 0.08)
  const verb = `${pass ? 'pass' : 'kill'} the bill on ${RULES[rule].label.toLowerCase()}`
  return {
    text: `You paid lobbyists ${fmtMoney(amount)} to ${verb}. Its odds went from ${Math.round(before * 100)}% to ${Math.round(after * 100)}%.${caught ? ' A watchdog group published the filings and the press piled on.' : ''}`,
    tone: caught ? 'neutral' : 'good',
    money: -amount,
    apply: (g) => {
      const reg = ensure(g)
      const b = reg.bills.find((x) => x.rule === rule)
      if (b) b.spent += pass ? amount : -amount
      reg.spentTotal += amount
      g.politics.influence = clamp(g.politics.influence + Math.round(Math.log10(amount / 100_000) * 2))
      if (caught) g.renown.image = clamp(g.renown.image - (amount >= 25_000_000 ? 5 : 3))
    },
  }
}

export function proposeProblem(s: GameState, rule: RuleId): string | null {
  const reg = regulationOf(s)
  if (s.character.age < 21) return 'You need to be 21.'
  if (s.actionsThisYear.includes('reg_propose')) return 'One bill of your own a year.'
  if (reg.bills.some((b) => b.rule === rule)) return 'A bill on that is already up.'
  if (reg.bills.length >= 6) return 'Congress has a full calendar this year.'
  if (s.politics.influence < 25 && !s.politics.office) return 'You need influence 25+ or a seat in office for a lawmaker to carry your bill.'
  if (s.money < PROPOSE_COST) return `It costs ${fmtMoney(PROPOSE_COST)}.`
  return null
}

function propose(s: GameState, rule: RuleId): Outcome | null {
  if (proposeProblem(s, rule)) return null
  const enact = !ruleOn(s, rule)
  return {
    text: `Your lobbyists found a sponsor for a bill to ${enact ? 'make law' : 'repeal'}: ${RULES[rule].label.toLowerCase()}. It comes up for a vote next year (${fmtMoney(PROPOSE_COST)} in drafting, staff and dinners).`,
    tone: 'good',
    money: -PROPOSE_COST,
    apply: (g) => {
      const reg = ensure(g)
      reg.bills.push({ rule, enact, spent: 0, shift: 0, yours: true })
      reg.spentTotal += PROPOSE_COST
    },
  }
}

const typesOwned = (s: GameState) => new Set(s.businesses.map((b) => b.type))

/** Votes on last year's bills, then new bills come up. Call before your companies trade so new laws count this year. */
export function regulationTick(s: GameState, rng: Rng) {
  if (s.character.age < 18) return
  const reg = ensure(s)
  const mine = typesOwned(s)
  for (const bill of reg.bills) {
    const odds = passChance(s, bill)
    const passed = s.sandbox?.alwaysSucceed && bill.spent ? bill.spent > 0 : rng.chance(odds)
    const r = RULES[bill.rule]
    if (passed) reg.rules = bill.enact ? [...new Set([...reg.rules, bill.rule])] : reg.rules.filter((x) => x !== bill.rule)
    reg.past = [...reg.past, { rule: bill.rule, enact: bill.enact, passed, age: s.character.age, spent: bill.spent }].slice(-20)
    const cares = bill.spent !== 0 || bill.yours || r.effects.some((e) => e.types.some((t) => mine.has(t)))
    if (!cares) continue
    const won = bill.spent === 0 ? null : bill.spent > 0 === passed
    addLog(
      s,
      `${passed ? 'Passed' : 'Failed'}: ${bill.enact ? `a bill for ${lower(r.label)}` : `the repeal of ${lower(r.label)}`}.${won === true ? ' Your lobbying paid off.' : won === false ? ' Your lobbying lost.' : ''}`,
      won === false ? 'bad' : won === true ? 'good' : 'neutral',
    )
  }
  // New bills: mostly the rules that touch your industries, some about others.
  const w = worldRng(s, WORLD.regulation)
  const count = w.int(2, 4)
  const pool = RULE_IDS.map((id) => ({ item: id, weight: RULES[id].effects.some((e) => e.types.some((t) => mine.has(t))) ? 8 : 1 }))
  const bills: Bill[] = []
  for (let i = 0; i < count && pool.length; i++) {
    const id = w.weighted(pool)!
    pool.splice(
      pool.findIndex((x) => x.item === id),
      1,
    )
    bills.push({ rule: id, enact: !reg.rules.includes(id), spent: 0, shift: 0 })
  }
  reg.bills = bills
  const relevant = bills.filter((b) => RULES[b.rule].effects.some((e) => e.types.some((t) => mine.has(t))))
  if (relevant.length && s.businesses.length)
    mail(
      s,
      'Your government affairs team',
      relevant.length === 1 ? 'A bill that touches your companies' : `${relevant.length} bills that touch your companies`,
      `Up for a vote this year: ${relevant.map((b) => `${b.enact ? 'making law' : 'repealing'} ${RULES[b.rule].label.toLowerCase()}`).join('; ')}. Lobby on the Politics tab.`,
      'neutral',
    )
}

/** The party label for a rule, for the screen. */
export const leanLabel = (r: Rule) => (r.lean ? `pushed by the ${PARTIES[r.lean].name}` : 'both parties split on it')

// ---------- Popups ----------

/** The bill you're most exposed to, by its effect on your companies. */
function bigBill(s: GameState): Bill | undefined {
  return [...regulationOf(s).bills].sort((a, b) => Math.abs(billImpact(s, b)) - Math.abs(billImpact(s, a)))[0]
}
const biggest = (s: GameState) => [...s.businesses].sort((a, b) => (b.lastYear?.revenue ?? 0) - (a.lastYear?.revenue ?? 0))[0]
const focusBill = (s: GameState) => regulationOf(s).bills.find((b) => b.rule === s.flags.focus)
const nudge = (d: number) => (g: GameState) => {
  const b = focusBill(g)
  if (b) b.shift += d * (billImpact(g, b) >= 0 ? 1 : -1)
}
/** Which way you want a bill to go: + pass, - fail. */
const side = (s: GameState) => {
  const b = focusBill(s)
  return b && billImpact(s, b) >= 0 ? 'pass' : 'fail'
}

export const REGULATION_EVENTS: GameEvent[] = [
  {
    id: 'reg_hearing',
    minAge: 25,
    cooldown: 4,
    weight: 1.2,
    when: (s) => (biggest(s)?.lastYear?.revenue ?? 0) >= 1e9 && !!bigBill(s) && Math.abs(billImpact(s, bigBill(s)!)) > 0,
    focus: (s) => bigBill(s)?.rule,
    text: (s) => {
      const b = focusBill(s)
      return `A Senate committee wants you to testify about ${b ? `the bill on ${RULES[b.rule].label.toLowerCase()}` : 'your industry'}. You want it to ${side(s)}. The cameras will be there.`
    },
    choices: [
      {
        label: 'Prepare for weeks with lawyers ($500K)',
        resolve: () => ({
          text: 'You were calm, informed and hard to rattle. Two senators changed their minds.',
          tone: 'good',
          money: -500_000,
          apply: (g) => {
            nudge(0.07)(g)
            g.renown.image = clamp(g.renown.image + 2)
            g.renown.fame = clamp(g.renown.fame + 2)
          },
        }),
      },
      {
        label: 'Wing it and push back hard',
        resolve: (_s, rng) =>
          rng.chance(0.45)
            ? {
                text: 'Your takedown of a grandstanding senator went viral. People loved it.',
                tone: 'good',
                apply: (g) => {
                  nudge(0.06)(g)
                  g.renown.fame = clamp(g.renown.fame + 5)
                },
              }
            : {
                text: 'You came off arrogant and evasive. The clip ran for days.',
                tone: 'bad',
                apply: (g) => {
                  nudge(-0.08)(g)
                  g.renown.image = clamp(g.renown.image - 5)
                  g.renown.fame = clamp(g.renown.fame + 3)
                },
              },
      },
      {
        label: 'Send your top executive instead',
        resolve: () => ({
          text: 'Your executive gave careful, forgettable answers. Senators grumbled that you hid.',
          tone: 'neutral',
          apply: (g) => void (g.renown.image = clamp(g.renown.image - 1)),
        }),
      },
    ],
  },
  {
    id: 'reg_probe',
    minAge: 25,
    cooldown: 5,
    weight: 0.8,
    when: (s) => s.businesses.some((b) => (b.lastYear?.revenue ?? 0) >= 50e6 && regulationOf(s).rules.some((r) => touches(r, b.type))),
    focus: (s, rng) => rng.pick(s.businesses.filter((b) => (b.lastYear?.revenue ?? 0) >= 50e6 && regulationOf(s).rules.some((r) => touches(r, b.type)))).id,
    text: (s) => {
      const b = s.businesses.find((x) => x.id === s.flags.focus)
      const r = b && regulationOf(s).rules.find((x) => touches(x, b.type))
      return `${r ? RULES[r].who : 'A regulator'} opened an investigation into whether ${b?.name ?? 'your company'} broke the rules. Their lawyers suggest a settlement.`
    },
    choices: [
      {
        label: 'Settle and promise to do better',
        resolve: (s) => {
          const b = s.businesses.find((x) => x.id === s.flags.focus)
          const fine = Math.round((b?.lastYear?.revenue ?? 0) * 0.005)
          return { text: `${b?.name ?? 'Your company'} paid ${fmtMoney(fine)} and signed a consent order. The story was a one-day item.`, tone: 'neutral', apply: (g) => fineCo(g, fine) }
        },
      },
      {
        label: 'Fight it in court',
        resolve: (s, rng) => {
          const b = s.businesses.find((x) => x.id === s.flags.focus)
          const rev = b?.lastYear?.revenue ?? 0
          const legal = Math.round(rev * 0.002)
          return rng.chance(0.5)
            ? { text: `The judge threw the case out. ${b?.name ?? 'Your company'} spent ${fmtMoney(legal)} on lawyers.`, tone: 'good', apply: (g) => fineCo(g, legal) }
            : {
                text: `${b?.name ?? 'Your company'} lost. The fine was ${fmtMoney(Math.round(rev * 0.02))} plus legal bills, and the ruling made headlines.`,
                tone: 'bad',
                apply: (g) => {
                  fineCo(g, Math.round(rev * 0.022))
                  g.renown.image = clamp(g.renown.image - 3)
                },
              }
        },
      },
    ],
  },
]

/** A fine or legal bill paid out of the company in focus. */
function fineCo(g: GameState, amount: number) {
  const b = g.businesses.find((x) => x.id === g.flags.focus)
  if (b) b.cash -= amount
}

// ---------- Actions ----------

export type RegulationAction = { type: 'reg_lobby'; rule: RuleId; amount: number; pass: boolean } | { type: 'reg_propose'; rule: RuleId }
export const REGULATION_TYPES = ['reg_lobby', 'reg_propose']

export const regulationKey = (a: RegulationAction): string | null => (a.type === 'reg_lobby' ? `lobby:${a.rule}` : 'reg_propose')

export function regulationAction(s: GameState, rng: Rng, a: RegulationAction): Outcome | null {
  return a.type === 'reg_lobby' ? lobby(s, rng, a.rule, a.amount, a.pass) : propose(s, a.rule)
}

/** Lowercases a label's first letter for mid-sentence use, but keeps acronyms like AI. */
const lower = (t: string) => (/^[A-Z]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1))

import { GPU_LIFE, gpuBooks, ppeIntensity, ppeLife, ppeRate } from './assets'
import type { BookPeriod, Business, FinancialYear, GameState } from './types'

/** How many closed years the books keep. */
const KEEP_YEARS = 6

/** Last year's net income from the books (after depreciation), or cash profit before the first books close. */
export const netIncomeOf = (b: Business) => (b.books.length ? b.books[b.books.length - 1].netIncome : b.lastYear.profit)

export const openPeriod = (startCash: number): BookPeriod => ({ startCash, contributions: 0, distributions: 0, capex: 0, skimmed: 0 })

/** Owners put money in. */
export function contribute(b: Business, amount: number) {
  b.cash += amount
  b.paidIn += amount
  b.period.contributions += amount
}

/** Profits paid out to the owners. */
export function distribute(b: Business, amount: number) {
  b.cash -= amount
  b.period.distributions += amount
}

/** Cash spent on equipment, fit-outs and new locations. */
export function capitalSpend(b: Business, amount: number) {
  b.cash -= amount
  b.equipment += amount
  b.period.capex += amount
}

export interface CostLines {
  revenue: number
  cogs: number
  wages: number
  rent: number
  marketing: number
  royalties: number
  execPay: number
  ownerPay: number
  benefits?: number
  rnd?: number
  interest?: number
  /** Audit fees. */
  audit?: number
  /** Business insurance (Chubb, AIG...), filed out of rent when the books close. */
  insurance?: number
  /** Software and IT (Salesforce, Microsoft...), filed out of wages when the books close. */
  software?: number
  /** Head office and the cost of competing nationally, for big companies. */
  overhead?: number
  /** Running the company's jets, yachts and cars. */
  fleetCost?: number
}

/**
 * Closes the year: depreciates equipment, works out what happened to cash outside normal
 * trading (lawsuits, theft, fines), and files an income statement, balance sheet and cash flow.
 * Call after the year's trading profit has been added to `b.cash`.
 */
export function closeBooks(b: Business, age: number, raw: CostLines): FinancialYear {
  const p = b.period
  const lines = reclassify(p, raw)
  const plant = plantYear(b, age, lines, p)
  const trading =
    lines.revenue -
    lines.cogs -
    lines.wages -
    lines.rent -
    lines.marketing -
    lines.royalties -
    lines.execPay -
    lines.ownerPay -
    (lines.benefits ?? 0) -
    (lines.rnd ?? 0) -
    (lines.interest ?? 0) -
    (lines.overhead ?? 0) -
    (lines.audit ?? 0) -
    (lines.insurance ?? 0) -
    (lines.software ?? 0) -
    (lines.fleetCost ?? 0)
  const depreciation = plant.other + plant.gpu + plant.dc + (p.fleetDep ?? 0)
  // Whatever cash movement isn't explained by trading, owners, the parent or subsidiaries is a one-off gain or loss.
  const borrowed = p.borrowed ?? 0
  const group = (p.fromParent ?? 0) - (p.toParent ?? 0) + (p.fromSubs ?? 0) - (p.toSubs ?? 0)
  const other = b.cash - p.startCash - p.contributions - borrowed - group + p.distributions + p.capex - trading + p.skimmed
  const fleetGain = p.fleetGain ?? 0
  const netIncome = trading - p.skimmed - depreciation + fleetGain + other
  const bal = balanceParts(b)
  const year: FinancialYear = {
    age,
    ...lines,
    consulting: p.skimmed,
    depreciation,
    other,
    netIncome,
    cash: b.cash,
    equipment: b.equipment,
    buildings: bal.buildings || undefined,
    land: bal.land || undefined,
    outlets: bal.outlets || undefined,
    paidIn: b.paidIn,
    startCash: p.startCash,
    contributions: p.contributions,
    distributions: p.distributions,
    capex: p.capex,
    debt: b.ops?.debt ?? 0,
    borrowed,
    dc: bal.dc,
    gpu: bal.gpu,
    fleet: bal.fleet,
    leases: bal.leases,
    receivables: Math.round(Math.max(0, lines.revenue) / 12),
    payables: Math.round(Math.max(0, lines.cogs + lines.rent + lines.marketing + (lines.overhead ?? 0)) / 12),
    gpuDebt: bal.gpuDebt,
    fromParent: p.fromParent ?? 0,
    toParent: p.toParent ?? 0,
    toSubs: p.toSubs ?? 0,
    fromSubs: p.fromSubs ?? 0,
    fleetGain,
    sub: b.parentId ? true : undefined,
    detail: detailOf(b, p, lines, plant),
    goodwill: b.goodwill || undefined,
    fundInvest: b.fundInvest || undefined,
    openingPpe: plant.opening || undefined,
    fleetGross: (b.fleet ?? []).reduce((a, x) => a + x.boughtFor, 0) || undefined,
    fleetAccDep: (b.fleet ?? []).reduce((a, x) => a + (x.accDep ?? 0), 0) || undefined,
  }
  if (b.cooking > 0) {
    const fake = Math.round(lines.revenue * b.cooking)
    year.reported = { revenue: lines.revenue + fake, netIncome: netIncome + fake }
    b.fakeProfit += fake
  }
  b.books = [...b.books, year].slice(-KEEP_YEARS)
  b.period = openPeriod(b.cash)
  return year
}

/** Vendor categories that get their own line, and the line their cost was counted in during the year. */
const OWN_LINE: Record<string, { from: 'rent' | 'wages'; to: 'insurance' | 'software' | 'benefits' }> = {
  insurance: { from: 'rent', to: 'insurance' },
  software: { from: 'wages', to: 'software' },
  benefits: { from: 'wages', to: 'benefits' },
}

/** Files insurance, software and health plans under their own accounts instead of rent and wages. Totals don't change. */
function reclassify(p: BookPeriod, raw: CostLines): CostLines {
  const lines = { ...raw }
  for (const v of p.vendors ?? []) {
    const r = v.cat ? OWN_LINE[v.cat] : undefined
    if (!r || v.line !== r.from) continue
    const amt = Math.max(0, Math.min(v.value, lines[r.from]))
    lines[r.from] -= amt
    lines[r.to] = (lines[r.to] ?? 0) + amt
    v.line = r.to
    v.value = amt
  }
  return lines
}

interface Plant {
  /** Depreciation on ordinary plant and equipment, on GPU clusters and on data centers. */
  other: number
  gpu: number
  dc: number
  /** Replacing worn equipment and adding for growth, moved out of cost of sales into capex. */
  replace: number
  /** Plant and equipment set up the first time (older saves and new companies), counted as paid-in capital. */
  opening: number
}

/**
 * The year's plant and equipment. Ordinary equipment wears out at 1/life of its value a year and is replaced
 * to keep pace with sales (what the industry carries per dollar of revenue). GPU clusters go straight-line over
 * six years, data centers by what their book value lost.
 */
/** Campus land and power rights at cost: never depreciated. */
export const landBook = (b: Business) => Math.round((b.campuses ?? []).reduce((a, c) => a + c.landCost + c.power.reduce((x, p) => x + p.paid, 0), 0))

function plantYear(b: Business, age: number, lines: CostLines, p: BookPeriod): Plant {
  const g = gpuBooks(b, age)
  const dcEnd = Math.round(b.dc?.book ?? 0)
  const dc = Math.round(p.dcDep ?? 0)
  const land = landBook(b)
  const special = dcEnd + dc + g.book + g.dep + land
  let other = Math.max(0, b.equipment - special)
  const target = Math.round(ppeIntensity(b.type) * Math.max(0, lines.revenue))
  // Servers a cloud started with, or carried over from older saves, that were never booked as paid for.
  let opening = Math.max(0, special - b.equipment)
  b.paidIn += opening
  if (!b.ppeSeeded && lines.revenue > 0) {
    b.ppeSeeded = true
    // What the business already had before these books: its stores, planes or plant.
    const add = Math.max(0, target - other)
    other += add
    opening += add
    b.paidIn += add
  }
  const dep = Math.round(other * ppeRate(b.type))
  // Replace what wore out, a little more when sales grow and a little less when they shrink. It was already in cost of sales.
  const want = Math.max(dep * 0.8, Math.min(target - (other - dep), dep * 1.3))
  const replace = Math.round(Math.min(want, lines.cogs * 0.5))
  lines.cogs -= replace
  p.capex += replace
  b.equipment = Math.round(other - dep + replace + dcEnd + g.book + land)
  return { other: dep, gpu: g.dep, dc, replace, opening }
}

const EXEC_TITLES: Record<string, string> = { ceo: 'CEO', cfo: 'CFO', coo: 'COO', cto: 'CTO', cmo: 'CMO', lead: 'Industry lead' }

/** Sub-accounts for the year: who got paid under each cost line, and each asset behind a balance. */
function detailOf(b: Business, p: BookPeriod, lines: CostLines, plant: Plant): FinancialYear['detail'] {
  const d: Record<string, { label: string; value: number }[]> = {}
  const add = (k: string, label: string, value: number) => value && (d[k] ??= []).push({ label, value: Math.round(value) })
  // Vendors under the line they bill to; what's left is the company's own spend.
  for (const v of p.vendors ?? []) add(v.line, v.label, v.value)
  for (const k of Object.keys(d)) {
    const total = (lines as unknown as Record<string, number>)[k] ?? 0
    const billed = d[k].reduce((a, x) => a + x.value, 0)
    if (total - billed > 0) add(k, k === 'revenue' ? 'Sales to outside customers' : k === 'cogs' ? 'Other direct costs' : k === 'wages' ? 'Payroll' : k === 'rent' ? 'Rent and building costs' : k === 'marketing' ? 'Campaigns and media placed directly' : 'Other', total - billed)
  }
  for (const [role, e] of Object.entries(b.execs)) if (e) add('execPay', `${EXEC_TITLES[role] ?? role}: ${e.name}`, e.salary)
  for (const x of b.fleet ?? []) {
    add('fleet', x.name, Math.max(0, x.boughtFor - (x.accDep ?? 0)))
    add('fleetCostBasis', x.name, x.boughtFor)
    if (x.accDep) add('fleetAccDep', x.name, -x.accDep)
  }
  add('depreciation', `Plant and equipment (straight-line, ${ppeLife(b.type)} yrs)`, plant.other)
  add('depreciation', `GPU clusters (straight-line, ${GPU_LIFE} yrs)`, plant.gpu)
  add('depreciation', 'Data centers', plant.dc)
  for (const x of p.depItems ?? []) add('depreciation', x.label, x.value)
  add('capex', 'Replacing worn equipment and adding for growth', plant.replace)
  if (plant.opening) add('equipment', 'Plant and equipment already in the business (opening balance)', plant.opening)
  if (b.goodwill) add('goodwill', 'Companies bought, above their plant and equipment', b.goodwill)
  for (const x of b.buildings ?? []) add('buildings', x.name, x.value)
  for (const c of b.campuses ?? []) {
    add('land', `${c.name}: ${c.acres.toLocaleString('en-US')} acres of land`, c.landCost)
    add('land', `${c.name}: power rights`, c.power.reduce((a, p) => a + p.paid, 0))
  }
  for (const x of b.outlets ?? []) add('outlets', x.name, x.value)
  return Object.keys(d).length ? d : undefined
}

/** What a company holds besides cash and plain equipment, at book value. */
export function balanceParts(b: Business) {
  const age = b.books.length ? b.books[b.books.length - 1].age + 1 : b.founded
  const gpuBook = gpuBooks(b, age - 1).book
  // Data centers and GPUs were paid for as equipment, so they're carved out of it.
  const dc = Math.round(Math.min(b.dc?.book ?? 0, b.equipment))
  const gpu = Math.round(Math.min(gpuBook, b.equipment - dc))
  const land = Math.round(Math.max(0, Math.min(landBook(b), b.equipment - dc - gpu)))
  const lease = b.hq?.lease
  return {
    dc,
    gpu,
    land,
    buildings: (b.buildings ?? []).reduce((a, x) => a + x.value, 0),
    outlets: (b.outlets ?? []).reduce((a, x) => a + x.value, 0),
    fleet: (b.fleet ?? []).reduce((a, x) => a + Math.max(0, x.boughtFor - (x.accDep ?? 0)), 0),
    leases: lease ? Math.round(lease.sqft * lease.rentPerSqft * Math.max(0, lease.yearsLeft)) : 0,
    gpuDebt: Math.round((b.gpu?.loans ?? []).reduce((a, l) => a + l.balance, 0)),
  }
}

/** A company's equity on its own books right now: what it owns less what it owes. */
export function bookEquity(b: Business): number {
  const x = balanceParts(b)
  return b.cash + b.equipment + (b.goodwill ?? 0) + (b.fundInvest ?? 0) + x.buildings + x.outlets + x.fleet - (b.ops?.debt ?? 0) - x.gpuDebt
}

/**
 * A parent's books also carry its subsidiaries: what they're worth on their own books, and the
 * profit they made. Call once every company has closed its year.
 */
export function linkGroupBooks(s: GameState) {
  for (const p of s.businesses) {
    const subs = s.businesses.filter((d) => d.parentId === p.id)
    const y = p.books[p.books.length - 1]
    if (!subs.length || !y || y.age !== s.character.age) continue
    y.subs = subs.reduce((a, d) => a + Math.max(0, bookEquity(d)), 0)
    y.subsIncome = subs.reduce((a, d) => {
      const dy = d.books[d.books.length - 1]
      return a + (dy && dy.age === y.age ? dy.netIncome : 0)
    }, 0)
    // One sub-account per subsidiary, so you can follow each one's value and profit year to year.
    y.detail = { ...(y.detail ?? {}) }
    y.detail.subs = subs.map((d) => ({ label: d.name, value: Math.max(0, Math.round(bookEquity(d))) }))
    y.detail.subsIncome = subs.map((d) => {
      const dy = d.books[d.books.length - 1]
      return { label: d.name, value: dy && dy.age === y.age ? dy.netIncome : 0 }
    })
  }
}

/** Parent and subsidiaries added up as one company, with money moving between them taken out. */
export function groupYear(parent: Business, subs: Business[], age: number): FinancialYear | null {
  const base = parent.books.find((y) => y.age === age)
  if (!base) return null
  const g: FinancialYear = { ...base, subs: 0, subsIncome: 0, toSubs: 0, fromSubs: 0 }
  const add = ['revenue', 'cogs', 'wages', 'rent', 'marketing', 'royalties', 'execPay', 'ownerPay', 'benefits', 'rnd', 'interest', 'audit', 'overhead', 'fleetCost', 'consulting', 'depreciation', 'insurance', 'software', 'other', 'netIncome', 'cash', 'equipment', 'buildings', 'outlets', 'startCash', 'capex', 'debt', 'borrowed', 'dc', 'gpu', 'fleet', 'leases', 'receivables', 'payables', 'gpuDebt', 'fleetGain', 'goodwill', 'fundInvest', 'land'] as const
  for (const d of subs) {
    const y = d.books.find((x) => x.age === age)
    if (!y) continue
    const r = g as unknown as Record<string, number>
    for (const k of add) r[k] = (r[k] ?? 0) + ((y as unknown as Record<string, number>)[k] ?? 0)
  }
  // Paid-in capital is what outside owners put in: the parent's own.
  g.paidIn = base.paidIn
  // Inside the group, a subsidiary paying its parent is just moving money between pockets.
  g.fromParent = 0
  g.toParent = 0
  g.sub = undefined
  // Sub-accounts: the parent's, then each subsidiary's under its name. Investments in them drop out of the group.
  const detail: Record<string, { label: string; value: number }[]> = {}
  for (const [k, v] of Object.entries(base.detail ?? {})) if (k !== 'subs' && k !== 'subsIncome') detail[k] = v.map((x) => ({ ...x, label: `${parent.name}: ${x.label}` }))
  for (const d of subs) {
    const y = d.books.find((x) => x.age === age)
    for (const [k, v] of Object.entries(y?.detail ?? {})) if (k !== 'subs' && k !== 'subsIncome') (detail[k] ??= []).push(...v.map((x) => ({ ...x, label: `${d.name}: ${x.label}` })))
  }
  g.detail = detail
  return g
}

// ---------- Statements ----------

export interface Line {
  label: string
  value: number
  /** Totals are bold; subtotals have a rule above. */
  style?: 'total' | 'subtotal' | 'header' | 'indent' | 'strong'
  /** Stable id for the account, and the year's sub-accounts under it. */
  key?: string
  detail?: { label: string; value: number }[]
}

/** A line with its sub-accounts from the year's detail (costs show as negatives, like the line). */
const acct = (y: FinancialYear, key: string, label: string, value: number, style: Line['style'] = 'indent', sign = 1): Line => ({
  key,
  label,
  value,
  style,
  detail: y.detail?.[key]?.map((x) => ({ label: x.label, value: x.value * sign })),
})

/** What each account means, shown when you hover over it. */
export const ACCOUNT_HINTS: Record<string, string> = {
  revenue: 'Everything the company billed this year: sales to customers plus work for your other companies (in-house).',
  cogs: 'Direct cost of what was sold: supplies, inventory, freight, hosting. Vendors who bill here are listed under it.',
  gross: 'Revenue minus cost of goods sold. What is left to pay for running the company.',
  opexHead: 'Costs of running the company that are not tied to each sale.',
  wages: 'Pay for all staff below the executives.',
  insurance: 'Business insurance: property, liability, cyber and directors and officers cover. Insurers like Chubb and AIG bill here.',
  software: 'Software subscriptions and IT services, like Salesforce, Microsoft and Workday.',
  benefits: 'Health insurance, retirement matching and perks. Benefits brokers and insurers bill here.',
  rent: 'Leases on stores, offices and sites, plus facilities services and business insurance.',
  marketing: 'Ads, sponsorships and agency fees.',
  rnd: 'Research and development: labs, engineers on new products, trials and compute.',
  overhead: 'General and administrative: head office, legal, compliance and the cost of competing at scale.',
  royalties: 'Fees paid to a franchisor for its brand and system.',
  execPay: 'Salaries of the C-suite. Each executive is listed under it.',
  ownerPay: 'Your own salary as an officer of the company. Taxed as your income.',
  audit: 'Fees to the outside (or your own) accounting firm for the yearly audit.',
  consulting: 'Consulting fees. In cooked books, money skimmed out gets hidden here.',
  fleetCost: 'Fuel, crew, hangar, berths and insurance on company aircraft, boats and cars, plus your personal trips on them.',
  depreciation: 'The cost of long-lived assets spread over their useful lives. Not cash. Plant and equipment goes straight-line over the useful life for its industry (4 years for tech, 20 for aircraft fleets, 30 for hotels), GPU clusters over 6 years, company aircraft, boats and cars straight-line to a salvage value.',
  operating: 'Earnings before interest and taxes (EBIT): what the business itself earned.',
  interest: 'Interest on business loans and GPU financing.',
  fleetGain: 'When an aircraft, boat, car, artwork or campus land is sold: the price minus its net book value (cost less depreciation).',
  land: "Land bought for cloud campuses and the power rights filed on it (grid studies and deposits, nuclear reservations), at cost. Land isn't depreciated; it's worth what it would sell for, often more with power on it.",
  other: 'One-off gains and losses: lawsuits, catastrophes, write-offs and anything else outside normal operations.',
  netIncome: 'Bottom line: profit (or loss) after every cost.',
  subsIncome: "Your subsidiaries' net income. Each keeps its own books; the group view adds them in.",
  assetsHead: 'What the company owns.',
  cash: 'Money in the bank.',
  receivables: 'Accounts receivable: money customers owe for what they already bought, about a month of sales.',
  currentAssets: 'Cash and what turns into cash within a year.',
  equipment: "Property, plant and equipment: stores, planes, plant, machines and fit-outs, net of depreciation. Sized to what the industry carries per dollar of sales.",
  goodwill: 'What the company paid for businesses it bought, above the value of their plant and equipment. Not depreciated.',
  fundInvest: "The firm's own money committed to its funds, at cost.",
  dc: 'Data centers the company built, net of depreciation.',
  gpu: 'GPU clusters, depreciated over six years.',
  buildings: 'Buildings and land the company owns. Each one is listed under it.',
  outlets: 'Media outlets the company owns, at what they are worth.',
  fleetCostBasis: 'What the company paid for each aircraft, boat, car and artwork (historical cost).',
  fleetAccDep: 'Depreciation taken so far. Art is not depreciated.',
  fleet: 'Net book value: cost less accumulated depreciation. Not market value; that only shows up as a gain or loss when one is sold.',
  leases: 'Right-of-use assets: the right to use leased offices for the rest of the lease.',
  subs: "Your stake in each subsidiary at its book value (its own equity). Open it to follow each one year to year.",
  assets: 'Everything the company owns.',
  liabHead: 'What the company owes.',
  payables: 'Accounts payable: bills from suppliers not yet paid, about a month of costs.',
  overdraft: 'Cash below zero, owed to the bank.',
  currentLiab: 'What is due within a year.',
  debt: 'Notes payable: business loans outstanding.',
  gpuDebt: 'Loans taken to buy GPU clusters.',
  leaseLiab: 'Rent still owed for the rest of office leases.',
  liabilities: 'Everything the company owes.',
  equityHead: "The owners' claim: assets minus liabilities.",
  paidIn: 'Money owners (or the parent) put into the company over the years.',
  retained: 'Profits kept in the company since it started, less losses and payouts.',
  equity: 'Total assets minus total liabilities.',
  liabEquity: 'Always equals total assets.',
  opHead: 'Cash the business itself brought in.',
  da: 'Added back because depreciation is a cost on paper, not cash going out.',
  unrealized: 'Taken out here because the full sale price shows under investing.',
  cfo: 'Net cash from running the business.',
  invHead: 'Cash spent on (or received from) long-term assets.',
  capex: 'Capital expenditures: replacing worn equipment, growing the plant with sales, buying buildings and aircraft, opening locations, and buying other companies. Sale proceeds count against it.',
  toSubs: 'Cash put into subsidiaries.',
  fromSubs: 'Cash subsidiaries sent up.',
  cfi: 'Net cash from investing.',
  finHead: 'Cash from owners, lenders and the parent.',
  contributions: 'Money owners put in.',
  distributions: 'Profits paid out to owners and shareholders.',
  fromParent: 'Money the parent company put in.',
  toParent: 'Cash sent up to the parent company.',
  borrowed: 'New loans, less repayments.',
  cff: 'Net cash from financing.',
  change: 'Operating plus investing plus financing.',
  startCash: 'Cash on the first day of the year.',
  endCash: 'Cash on the last day of the year.',
}

export function incomeStatement(y: FinancialYear): Line[] {
  const gross = y.revenue - y.cogs
  const opex = y.wages + (y.benefits ?? 0) + (y.insurance ?? 0) + (y.software ?? 0) + y.rent + y.marketing + (y.rnd ?? 0) + y.royalties + y.execPay + y.ownerPay + y.consulting + (y.overhead ?? 0) + (y.audit ?? 0) + (y.fleetCost ?? 0)
  const operating = gross - opex - y.depreciation
  return [
    acct(y, 'revenue', 'Revenue', y.revenue, 'strong'),
    acct(y, 'cogs', 'Cost of goods sold (COGS)', -y.cogs, undefined, -1),
    { key: 'gross', label: 'Gross profit', value: gross, style: 'subtotal' },
    { key: 'opexHead', label: 'Operating expenses', value: 0, style: 'header' },
    acct(y, 'wages', 'Salaries and wages', -y.wages, 'indent', -1),
    acct(y, 'benefits', 'Employee benefits', -(y.benefits ?? 0), 'indent', -1),
    acct(y, 'rent', 'Rent and occupancy', -y.rent, 'indent', -1),
    acct(y, 'insurance', 'Insurance', -(y.insurance ?? 0), 'indent', -1),
    acct(y, 'software', 'Software and IT', -(y.software ?? 0), 'indent', -1),
    acct(y, 'marketing', 'Advertising and marketing', -y.marketing, 'indent', -1),
    acct(y, 'rnd', 'Research and development (R&D)', -(y.rnd ?? 0), 'indent', -1),
    acct(y, 'overhead', 'General and administrative (G&A)', -(y.overhead ?? 0), 'indent', -1),
    acct(y, 'royalties', 'Franchise royalty expense', -y.royalties, 'indent', -1),
    acct(y, 'execPay', 'Executive compensation', -y.execPay, 'indent', -1),
    acct(y, 'ownerPay', 'Officer salary (you)', -y.ownerPay, 'indent', -1),
    acct(y, 'audit', 'Audit and accounting fees', -(y.audit ?? 0), 'indent', -1),
    acct(y, 'consulting', 'Consulting fees', -y.consulting, 'indent', -1),
    acct(y, 'fleetCost', 'Corporate aircraft, vessels and vehicles', -(y.fleetCost ?? 0), 'indent', -1),
    acct(y, 'depreciation', 'Depreciation and amortization (D&A)', -y.depreciation, 'indent', -1),
    { key: 'operating', label: 'Operating income (EBIT)', value: operating, style: 'subtotal' },
    { key: 'interest', label: 'Interest expense', value: -(y.interest ?? 0) },
    { key: 'fleetGain', label: 'Gain (loss) on sale of aircraft, vessels, art and land', value: y.fleetGain ?? 0 },
    { key: 'other', label: 'Other income (expense), net', value: y.other },
    { key: 'netIncome', label: 'Net income', value: y.netIncome, style: 'total' },
    acct(y, 'subsIncome', 'Equity in earnings of subsidiaries (not in net income)', y.subsIncome ?? 0, 'indent'),
  ]
}

/** Year-end totals, shared by the balance sheet and ratios. */
export function totals(y: FinancialYear) {
  const cash = Math.max(0, y.cash)
  const owed = Math.max(0, -y.cash)
  const dc = y.dc ?? 0
  const gpu = y.gpu ?? 0
  const land = y.land ?? 0
  const otherEquip = Math.max(0, y.equipment - dc - gpu - land)
  const assets = cash + (y.receivables ?? 0) + (y.goodwill ?? 0) + (y.fundInvest ?? 0) + otherEquip + dc + gpu + land + (y.buildings ?? 0) + (y.outlets ?? 0) + (y.fleet ?? 0) + (y.leases ?? 0) + (y.subs ?? 0)
  const liabilities = owed + (y.payables ?? 0) + (y.debt ?? 0) + (y.gpuDebt ?? 0) + (y.leases ?? 0)
  return { cash, owed, otherEquip, assets, liabilities, equity: assets - liabilities }
}

export function balanceSheet(y: FinancialYear): Line[] {
  const t = totals(y)
  const sub = !!y.sub
  const current = t.cash + (y.receivables ?? 0)
  const currentLiab = (y.payables ?? 0) + t.owed
  return [
    { key: 'assetsHead', label: 'Assets', value: 0, style: 'header' },
    { key: 'cash', label: 'Cash and cash equivalents', value: t.cash, style: 'indent' },
    { key: 'receivables', label: 'Accounts receivable', value: y.receivables ?? 0, style: 'indent' },
    { key: 'currentAssets', label: 'Total current assets', value: current, style: 'subtotal' },
    { key: 'equipment', label: 'Property, plant and equipment, net', value: t.otherEquip, style: 'indent' },
    { key: 'dc', label: 'Data center facilities, net', value: y.dc ?? 0, style: 'indent' },
    { key: 'gpu', label: 'Computer equipment (GPU clusters), net', value: y.gpu ?? 0, style: 'indent' },
    acct(y, 'land', 'Campus land and power rights (not depreciated)', y.land ?? 0),
    acct(y, 'buildings', 'Land and buildings', y.buildings ?? 0),
    acct(y, 'outlets', 'Intangible assets: media properties', y.outlets ?? 0),
    // Every year has the same rows (the table lines years up by row); zero rows are hidden.
    acct(y, 'fleetCostBasis', 'Aircraft, vessels, vehicles and art, at cost', y.fleetGross ?? 0),
    acct(y, 'fleetAccDep', 'Less accumulated depreciation', -(y.fleetAccDep ?? 0)),
    acct(y, 'fleet', 'Aircraft, vessels, vehicles and fine art, net', y.fleet ?? 0),
    { key: 'leases', label: 'Operating lease right-of-use assets', value: y.leases ?? 0, style: 'indent' },
    acct(y, 'subs', 'Investments in subsidiaries', y.subs ?? 0),
    { key: 'fundInvest', label: 'Investments in funds (at cost)', value: y.fundInvest ?? 0, style: 'indent' },
    acct(y, 'goodwill', 'Goodwill', y.goodwill ?? 0),
    { key: 'assets', label: 'Total assets', value: t.assets, style: 'subtotal' },
    { key: 'liabHead', label: 'Liabilities', value: 0, style: 'header' },
    { key: 'payables', label: 'Accounts payable', value: y.payables ?? 0, style: 'indent' },
    { key: 'overdraft', label: 'Bank overdraft', value: t.owed, style: 'indent' },
    { key: 'currentLiab', label: 'Total current liabilities', value: currentLiab, style: 'subtotal' },
    { key: 'debt', label: 'Notes payable (business loans)', value: y.debt ?? 0, style: 'indent' },
    { key: 'gpuDebt', label: 'Equipment financing (GPU loans)', value: y.gpuDebt ?? 0, style: 'indent' },
    { key: 'leaseLiab', label: 'Operating lease liabilities', value: y.leases ?? 0, style: 'indent' },
    { key: 'liabilities', label: 'Total liabilities', value: t.liabilities, style: 'subtotal' },
    { key: 'equityHead', label: sub ? "Parent company's equity" : "Owners' equity", value: 0, style: 'header' },
    { key: 'paidIn', label: sub ? 'Capital contributed by parent' : 'Paid-in capital', value: y.paidIn, style: 'indent' },
    { key: 'retained', label: 'Retained earnings (deficit)', value: t.equity - y.paidIn, style: 'indent' },
    { key: 'equity', label: 'Total equity', value: t.equity, style: 'subtotal' },
    { key: 'liabEquity', label: 'Total liabilities and equity', value: t.liabilities + t.equity, style: 'total' },
  ]
}

export function cashFlow(y: FinancialYear): Line[] {
  const fleetGain = y.fleetGain ?? 0
  const operating = y.netIncome + y.depreciation - fleetGain
  const toSubs = (y.toSubs ?? 0) - (y.fromSubs ?? 0)
  const investing = -y.capex - toSubs
  const parent = (y.fromParent ?? 0) - (y.toParent ?? 0)
  const financing = y.contributions - y.distributions + (y.borrowed ?? 0) + parent
  return [
    { key: 'opHead', label: 'Operating activities', value: 0, style: 'header' },
    { key: 'netIncome', label: 'Net income', value: y.netIncome, style: 'indent' },
    { key: 'da', label: 'Depreciation and amortization', value: y.depreciation, style: 'indent' },
    { key: 'unrealized', label: '(Gain) loss on sale of aircraft, vessels, art and land', value: -fleetGain, style: 'indent' },
    { key: 'cfo', label: 'Net cash from operating activities', value: operating, style: 'subtotal' },
    { key: 'invHead', label: 'Investing activities', value: 0, style: 'header' },
    acct(y, 'capex', 'Capital expenditures (property, equipment, aircraft, expansion)', -y.capex, 'indent', -1),
    { key: 'toSubs', label: 'Investments in subsidiaries', value: -(y.toSubs ?? 0), style: 'indent' },
    { key: 'fromSubs', label: 'Distributions received from subsidiaries', value: y.fromSubs ?? 0, style: 'indent' },
    { key: 'cfi', label: 'Net cash from investing activities', value: investing, style: 'subtotal' },
    { key: 'finHead', label: 'Financing activities', value: 0, style: 'header' },
    { key: 'contributions', label: 'Capital contributions from owners', value: y.contributions, style: 'indent' },
    { key: 'distributions', label: 'Distributions and dividends paid', value: -y.distributions, style: 'indent' },
    { key: 'fromParent', label: 'Capital contributions from parent', value: y.fromParent ?? 0, style: 'indent' },
    { key: 'toParent', label: 'Distributions to parent', value: -(y.toParent ?? 0), style: 'indent' },
    { key: 'borrowed', label: 'Proceeds from (repayment of) borrowings', value: y.borrowed ?? 0, style: 'indent' },
    { key: 'cff', label: 'Net cash from financing activities', value: financing, style: 'subtotal' },
    { key: 'change', label: 'Net change in cash', value: operating + investing + financing, style: 'subtotal' },
    { key: 'startCash', label: 'Cash at beginning of year', value: y.startCash },
    { key: 'endCash', label: 'Cash at end of year', value: y.cash, style: 'total' },
  ]
}

export interface Ratio {
  label: string
  value: string
  hint: string
}

const pctText = (n: number) => (Number.isFinite(n) ? `${(n * 100).toFixed(1)}%` : '-')

export function ratios(y: FinancialYear, prev?: FinancialYear): Ratio[] {
  const debt = (y.debt ?? 0) + (y.gpuDebt ?? 0)
  const equity = totals(y).equity
  const burn = -(y.netIncome + y.depreciation)
  const operating = incomeStatement(y).find((l) => l.key === 'operating')!.value
  return [
    ...(prev?.revenue ? [{ label: 'Revenue growth', value: pctText(y.revenue / prev.revenue - 1), hint: 'Change in revenue from the year before' }] : []),
    { label: 'Gross margin', value: y.revenue ? pctText((y.revenue - y.cogs) / y.revenue) : '-', hint: 'Revenue left after the cost of what you sell' },
    { label: 'Operating margin', value: y.revenue ? pctText(operating / y.revenue) : '-', hint: 'Revenue left after running the business, before interest and one-offs' },
    { label: 'Net margin', value: y.revenue ? pctText(y.netIncome / y.revenue) : '-', hint: 'Revenue that ends up as profit' },
    { label: 'Return on equity', value: equity > 0 ? pctText(y.netIncome / equity) : '-', hint: "Profit as a share of the owners' stake" },
    ...(debt ? [{ label: 'Debt to equity', value: equity > 0 ? (debt / equity).toFixed(2) : '-', hint: 'Business loans for every dollar the owners have in the company' }] : []),
    { label: 'Cash runway', value: burn > 0 ? (y.cash > 0 ? `${(y.cash / burn).toFixed(1)} yrs` : 'None') : 'Profitable', hint: 'How long the cash lasts at this rate of loss' },
  ]
}

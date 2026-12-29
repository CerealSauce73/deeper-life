import { pharmaModel } from './industry'
import { mail } from './inbox'
import { cityOf } from './places'
import type { Rng } from './rng'
import type { AngelStake, GameState, Outcome, Sector } from './types'
import { addLog, aOrAn, clamp, fmtMoney, newId } from './util'

// Nonprofits you found and chair, the way the Broads, Allens and Bloombergs do it. Nobody owns a
// nonprofit: you put money in, you can never take it out, and you steer it from the board chair.
// Research outfits run programs that make real progress, with real odds of a breakthrough. A drug
// breakthrough gets licensed to a drug company for royalties (or the royalty is sold, like the Cystic
// Fibrosis Foundation's $3.3B sale); a technology one spins out a startup you can invest in; a pure
// science one can win a Nobel. Think tanks push policy. And anyone rich enough can put up a prize.

export type NpType = 'research_institute' | 'cancer_center' | 'university' | 'museum' | 'think_tank' | 'disease_foundation'

export type Field = 'immunotherapy' | 'early_detection' | 'gene_therapy' | 'alzheimers' | 'rare_disease' | 'infectious' | 'longevity' | 'climate_tech' | 'materials' | 'ai_safety' | 'space_science'

type Payoff = 'drug' | 'tech' | 'science'

export const FIELDS: Record<Field, { label: string; blurb: string; scale: number; years: number; payoff: Payoff; peak: [number, number]; sector: Sector }> = {
  immunotherapy: {
    label: 'Cancer immunotherapy',
    blurb: 'Teaching the immune system to kill tumors, like the work behind Keytruda.',
    scale: 30e6,
    years: 10,
    payoff: 'drug',
    peak: [1e9, 6e9],
    sector: 'health',
  },
  early_detection: { label: 'Early cancer detection', blurb: 'Blood tests that catch cancer years earlier.', scale: 15e6, years: 8, payoff: 'tech', peak: [5e8, 2e9], sector: 'health' },
  gene_therapy: { label: 'Gene therapy', blurb: 'One-time cures that fix a broken gene.', scale: 25e6, years: 9, payoff: 'drug', peak: [5e8, 3e9], sector: 'health' },
  alzheimers: { label: "Alzheimer's", blurb: 'The graveyard of drug research, and the biggest prize if it works.', scale: 40e6, years: 14, payoff: 'drug', peak: [2e9, 8e9], sector: 'health' },
  rare_disease: {
    label: 'Rare diseases',
    blurb: 'Small patient groups, desperate families and drugs that sell for $300,000 a year.',
    scale: 10e6,
    years: 8,
    payoff: 'drug',
    peak: [1e9, 4e9],
    sector: 'health',
  },
  infectious: { label: 'Vaccines and infectious disease', blurb: 'Malaria, TB and the next pandemic.', scale: 15e6, years: 7, payoff: 'drug', peak: [5e8, 4e9], sector: 'health' },
  longevity: { label: 'Longevity', blurb: 'Slowing aging itself. Long odds, huge interest from billionaires.', scale: 30e6, years: 15, payoff: 'tech', peak: [1e9, 1e10], sector: 'health' },
  climate_tech: { label: 'Climate technology', blurb: 'Carbon capture, cheap batteries and clean steel.', scale: 20e6, years: 9, payoff: 'tech', peak: [5e8, 5e9], sector: 'energy' },
  materials: { label: 'New materials', blurb: 'Room-temperature superconductors and lighter, stronger metals.', scale: 20e6, years: 10, payoff: 'tech', peak: [5e8, 4e9], sector: 'industrial' },
  ai_safety: { label: 'AI safety', blurb: 'Making powerful AI understandable and safe.', scale: 10e6, years: 6, payoff: 'science', peak: [0, 0], sector: 'tech' },
  space_science: {
    label: 'Space science',
    blurb: 'Telescopes and probes: dark matter, other Earths, the first moments of the universe.',
    scale: 50e6,
    years: 10,
    payoff: 'science',
    peak: [0, 0],
    sector: 'tech',
  },
}

const ALL_FIELDS = Object.keys(FIELDS) as Field[]
const HEALTH: Field[] = ['immunotherapy', 'early_detection', 'gene_therapy', 'alzheimers', 'rare_disease', 'infectious', 'longevity']

export const NP_TYPES: Record<NpType, { label: string; blurb: string; min: number; fields: Field[]; raise: number; base: number; example: string }> = {
  research_institute: {
    label: 'Research institute',
    blurb: 'Labs and scientists working on whatever you choose. Government grants match good work.',
    min: 50e6,
    fields: ALL_FIELDS,
    raise: 0.02,
    base: 2e6,
    example: 'like the Broad Institute or the Allen Institute',
  },
  cancer_center: {
    label: 'Cancer center',
    blurb: 'Treats patients and runs cancer research. The public gives generously.',
    min: 250e6,
    fields: ['immunotherapy', 'early_detection', 'gene_therapy'],
    raise: 0.06,
    base: 10e6,
    example: 'like St. Jude or Memorial Sloan Kettering',
  },
  university: {
    label: 'University',
    blurb: 'Students, professors and labs in every field. Alumni give for generations.',
    min: 500e6,
    fields: ALL_FIELDS,
    raise: 0.04,
    base: 5e6,
    example: 'like Stanford, founded by Leland Stanford',
  },
  museum: { label: 'Museum', blurb: 'A building with your name on it, and a big lift to your public image.', min: 25e6, fields: [], raise: 0.02, base: 1e6, example: 'like the Getty or the Broad' },
  think_tank: {
    label: 'Think tank',
    blurb: 'Policy papers, hearings and op-eds. Makes your lobbying land better.',
    min: 5e6,
    fields: [],
    raise: 0.05,
    base: 1e6,
    example: 'like the Hoover Institution or Brookings',
  },
  disease_foundation: {
    label: 'Disease foundation',
    blurb: 'Raises money for one disease and funds the research, keeping a share of any drug it pays for.',
    min: 1e6,
    fields: HEALTH,
    raise: 0.08,
    base: 3e6,
    example: 'like the Michael J. Fox Foundation',
  },
}

export type Spending = 'lean' | 'normal' | 'bold'
export const SPENDING: Record<Spending, { label: string; rate: number; blurb: string }> = {
  lean: { label: 'Lean', rate: 0.04, blurb: 'Spend 4% of the endowment a year. It lasts forever.' },
  normal: { label: 'Normal', rate: 0.05, blurb: 'Spend 5% a year, like most endowments.' },
  bold: { label: 'Bold', rate: 0.09, blurb: 'Spend 9% a year. More work done now; the endowment shrinks unless you keep giving.' },
}

export type Fundraising = 'quiet' | 'galas' | 'campaign'
export const FUNDRAISING: Record<Fundraising, { label: string; mult: number; cost: number; blurb: string }> = {
  quiet: { label: 'Quiet', mult: 0.4, cost: 0, blurb: 'You fund it yourself; donors find it on their own.' },
  galas: { label: 'Galas and appeals', mult: 1, cost: 0.12, blurb: 'A gala a year and mail appeals. About 12 cents per dollar raised.' },
  campaign: { label: 'Capital campaign', mult: 1.7, cost: 0.18, blurb: 'A multi-year campaign with a goal on a billboard. Needs a good name to work.' },
}

export interface Program {
  id: string
  field: Field
  /** Share of the research budget, in weights of 1 to 3. */
  weight: number
  progress: number
  breakthroughs: number
  lead: { name: string; skill: number }
  /** Last year's funding. */
  funding: number
}

/** A breakthrough waiting for a deal, or already licensed. */
export interface Asset {
  id: string
  name: string
  field: Field
  kind: 'drug' | 'tech'
  peak: number
  status: 'open' | 'licensed' | 'sold' | 'spun'
  licensee?: string
  /** Royalty share of sales. */
  royalty?: number
  sales?: number
  /** Years until it's on the market, then years of patent left. */
  lag?: number
  patent?: number
  /** Spinouts: the round you can invest in. */
  valuation?: number
}

export interface Nonprofit {
  id: string
  name: string
  type: NpType
  since: number
  endowment: number
  rating: number
  spending: Spending
  fundraising: Fundraising
  programs: Program[]
  assets: Asset[]
  /** What you've given it. */
  given: number
  lastYear: { returns: number; raised: number; grants: number; spent: number; royalties: number }
  /** Personal costs you put on its tab, and haven't been caught for. */
  perks?: number
}

export type Challenge = 'lunar' | 'carbon' | 'longevity_prize' | 'ocean' | 'ai_tutor' | 'water'
export const CHALLENGES: Record<Challenge, { label: string; blurb: string; purse: number; odds: number; sector: Sector }> = {
  ocean: { label: 'Map the deep ocean floor', blurb: 'Autonomous subs mapping the seabed at high resolution.', purse: 10e6, odds: 0.14, sector: 'industrial' },
  ai_tutor: { label: 'An AI tutor that doubles learning', blurb: 'Proven in schools against human tutoring.', purse: 15e6, odds: 0.14, sector: 'tech' },
  water: { label: 'Clean water from air', blurb: 'Cheap machines that pull drinking water from the air.', purse: 20e6, odds: 0.1, sector: 'industrial' },
  lunar: { label: 'Land a private robot on the Moon', blurb: 'Land, drive 500 meters and send back HD video.', purse: 30e6, odds: 0.08, sector: 'tech' },
  carbon: { label: 'Pull a gigaton of carbon from the air', blurb: 'The biggest prize in history, like Musk’s $100M XPRIZE.', purse: 100e6, odds: 0.06, sector: 'energy' },
  longevity_prize: { label: 'Restore ten years of healthy life', blurb: 'Reverse aging in muscles, brain and immune system.', purse: 100e6, odds: 0.04, sector: 'health' },
}

export interface Prize {
  id: string
  challenge: Challenge
  purse: number
  since: number
  /** Teams that signed up; more teams, better odds. */
  teams: number
}

export interface Nonprofits {
  orgs: Nonprofit[]
  prizes: Prize[]
  /** Startups from your breakthroughs and prizes, waiting for your check. */
  spinouts: { id: string; name: string; sector: Sector; valuation: number; quality: number; from: string; age: number }[]
}

export const titleCase = (x: string) => x.replace(/\b\w/g, (c) => c.toUpperCase())

export const nonprofitsOf = (s: GameState): Nonprofits => s.nonprofits ?? { orgs: [], prizes: [], spinouts: [] }
const ensure = (g: GameState) => (g.nonprofits ??= { orgs: [], prizes: [], spinouts: [] })
const org = (g: GameState, id: string) => ensure(g).orgs.find((o) => o.id === id)
export const orgOf = (s: GameState, id: string) => s.nonprofits?.orgs.find((o) => o.id === id)

const SCIENTISTS = [
  'Dr. Helen Park',
  'Dr. Samuel Okoye',
  'Dr. Mira Feldman',
  'Dr. Arjun Mehta',
  'Dr. Clara Jensen',
  'Dr. Tomas Rivera',
  'Dr. Yuki Tanaka',
  'Dr. Fatima Haddad',
  'Dr. Owen Price',
  'Dr. Lena Voss',
]
const PHARMA = ['Pfizer', 'Merck', 'Roche', 'Novartis', 'AstraZeneca', 'Bristol Myers Squibb', 'Eli Lilly', 'Gilead']

/** Cash gifts to a public charity are deductible up to 60% of income (a private foundation gets 30%), at the top 37% rate. */
export const giftDeduction = (s: GameState, amount: number) => Math.round(Math.min(amount, Math.max(0, s.lastYear.income) * 0.6) * 0.37)

// ---------- Founding and giving ----------

export function foundProblem(s: GameState, type: NpType, amount: number, field?: Field): string | null {
  const t = NP_TYPES[type]
  if (!t) return 'Pick a kind.'
  if (s.character.age < 21) return 'You need to be 21.'
  if (amount < t.min) return `${t.label}s start at ${fmtMoney(t.min)}.`
  if (s.money < amount) return `You need ${fmtMoney(amount)}.`
  if (field && !t.fields.includes(field)) return `${aOrAn(t.label)} doesn't do that research.`
  return null
}

export function foundNonprofit(s: GameState, rng: Rng, type: NpType, name: string, amount: number, field?: Field): Outcome | null {
  if (foundProblem(s, type, amount, field)) return null
  const t = NP_TYPES[type]
  const title = name.trim() || `The ${s.character.lastName} ${titleCase(t.label)}`
  const deduct = giftDeduction(s, amount)
  const first = field ?? t.fields[0]
  return {
    text: `You founded ${title}, ${aOrAn(t.label.toLowerCase())}, with a ${fmtMoney(amount)} gift. You chair the board. The deduction saves you about ${fmtMoney(deduct)} in income tax.`,
    tone: 'good',
    money: -amount + deduct,
    stats: { happiness: 6 },
    apply: (g) => {
      const o: Nonprofit = {
        id: newId(g, 'np'),
        name: title,
        type,
        since: g.character.age,
        endowment: amount,
        rating: 45,
        spending: 'normal',
        fundraising: 'galas',
        programs: [],
        assets: [],
        given: amount,
        lastYear: { returns: 0, raised: 0, grants: 0, spent: 0, royalties: 0 },
      }
      if (first) o.programs.push(newProgram(g, rng, first))
      ensure(g).orgs.push(o)
      g.renown.image = clamp(g.renown.image + (amount >= 1e9 ? 6 : amount >= 100e6 ? 4 : 2))
      g.givenTotal = (g.givenTotal ?? 0) + amount
    },
  }
}

function newProgram(g: GameState, rng: Rng, field: Field, taken: string[] = []): Program {
  const free = SCIENTISTS.filter((n) => !taken.includes(n))
  return { id: newId(g, 'prog'), field, weight: 2, progress: 0, breakthroughs: 0, lead: { name: rng.pick(free.length ? free : SCIENTISTS), skill: rng.int(45, 85) }, funding: 0 }
}

export function giveTo(s: GameState, id: string, amount: number): Outcome | null {
  const o = orgOf(s, id)
  if (!o || amount <= 0 || s.money < amount) return null
  const deduct = giftDeduction(s, amount)
  return {
    text: `You gave ${fmtMoney(amount)} to ${o.name}. The deduction saves you about ${fmtMoney(deduct)}.`,
    tone: 'good',
    money: -amount + deduct,
    apply: (g) => {
      const x = org(g, id)!
      x.endowment += amount
      x.given += amount
      g.givenTotal = (g.givenTotal ?? 0) + amount
      g.renown.image = clamp(g.renown.image + (amount >= 100e6 ? 2 : 1))
    },
  }
}

export function programProblem(s: GameState, id: string, field: Field): string | null {
  const o = orgOf(s, id)
  if (!o) return 'Gone.'
  if (!NP_TYPES[o.type].fields.includes(field)) return `${aOrAn(NP_TYPES[o.type].label)} doesn't do that research.`
  if (o.programs.some((p) => p.field === field)) return 'Already running.'
  if (o.programs.length >= 6) return 'Six programs is the most it can run well.'
  return null
}

export function startProgram(s: GameState, rng: Rng, id: string, field: Field): Outcome | null {
  if (programProblem(s, id, field)) return null
  const o = orgOf(s, id)!
  const p = newProgram(
    s,
    rng,
    field,
    o.programs.map((x) => x.lead.name),
  )
  return {
    text: `${o.name} started a ${FIELDS[field].label.toLowerCase()} program, led by ${p.lead.name}.`,
    tone: 'neutral',
    apply: (g) => void org(g, id)!.programs.push({ ...p, id: newId(g, 'prog') }),
  }
}

export function setProgram(s: GameState, id: string, programId: string, weight: number | null): Outcome | null {
  const o = orgOf(s, id)
  const p = o?.programs.find((x) => x.id === programId)
  if (!o || !p) return null
  return {
    text: weight === null ? `${o.name} wound down its ${FIELDS[p.field].label.toLowerCase()} program.` : '',
    tone: 'neutral',
    apply: (g) => {
      const x = org(g, id)!
      if (weight === null) x.programs = x.programs.filter((q) => q.id !== programId)
      else x.programs.find((q) => q.id === programId)!.weight = clamp(weight, 1, 3)
    },
  }
}

export function setOrg(s: GameState, id: string, set: { spending?: Spending; fundraising?: Fundraising }): Outcome | null {
  const o = orgOf(s, id)
  if (!o || (set.spending && !SPENDING[set.spending]) || (set.fundraising && !FUNDRAISING[set.fundraising])) return null
  return { text: '', apply: (g) => void Object.assign(org(g, id)!, set) }
}

/** Putting your own costs on the charity's tab. The IRS calls it self-dealing and fines it hard. */
export function chargePerks(s: GameState, id: string): Outcome | null {
  const o = orgOf(s, id)
  if (!o) return null
  const take = Math.round(Math.min(o.endowment * 0.01, 2e6))
  if (take < 10_000) return null
  return {
    text: `You billed ${o.name} ${fmtMoney(take)} for "board travel" on your jet and a party at your house.`,
    tone: 'neutral',
    money: take,
    apply: (g) => {
      const x = org(g, id)!
      x.endowment -= take
      x.perks = (x.perks ?? 0) + take
    },
  }
}

// ---------- Breakthrough deals ----------

/** License a drug to big pharma for a royalty, or to your own drug company. */
export function licenseAsset(s: GameState, rng: Rng, id: string, assetId: string, to: string): Outcome | null {
  const o = orgOf(s, id)
  const a = o?.assets.find((x) => x.id === assetId)
  if (!o || !a || a.status !== 'open' || a.kind !== 'drug') return null
  const mine = s.businesses.find((b) => b.id === to && b.type === 'pharma' && !b.parentId)
  if (to !== 'pharma' && !mine) return null
  if (mine) {
    const upfront = Math.round(a.peak * 0.03)
    if (mine.cash < upfront) return null
    return {
      text: `${mine.name} licensed ${a.name} from ${o.name} for ${fmtMoney(upfront)} up front and a 5% royalty. It goes straight into late-stage trials.`,
      tone: 'good',
      apply: (g) => {
        const b = g.businesses.find((x) => x.id === mine.id)!
        b.cash -= upfront
        pharmaModel(b).pipeline!.push({ name: a.name, phase: 3, years: 0, area: FIELDS[a.field]?.label })
        const x = org(g, id)!
        x.endowment += upfront
        Object.assign(x.assets.find((y) => y.id === assetId)!, { status: 'licensed', licensee: b.name, royalty: 0.05, sales: 0, lag: 4, patent: 12 })
      },
    }
  }
  const buyer = rng.pick(PHARMA)
  const rate = rng.float(0.04, 0.08)
  const upfront = Math.round(a.peak * rng.float(0.01, 0.03))
  return {
    text: `${buyer} licensed ${a.name} from ${o.name}: ${fmtMoney(upfront)} up front and a ${(rate * 100).toFixed(1)}% royalty on sales once it's approved.`,
    tone: 'good',
    apply: (g) => {
      const x = org(g, id)!
      x.endowment += upfront
      Object.assign(x.assets.find((y) => y.id === assetId)!, { status: 'licensed', licensee: buyer, royalty: rate, sales: 0, lag: 4, patent: 12 })
    },
  }
}

/** What a royalty stream would sell for today: about six years of peak royalties, less for drugs not yet on sale. */
export const royaltyPrice = (a: Asset) => Math.round(a.peak * (a.royalty ?? 0.05) * Math.min(a.patent ?? 12, 8) * ((a.lag ?? 0) > 0 ? 0.6 : 0.85))

export function sellRoyalty(s: GameState, id: string, assetId: string): Outcome | null {
  const o = orgOf(s, id)
  const a = o?.assets.find((x) => x.id === assetId)
  if (!o || !a || a.status !== 'licensed') return null
  const price = royaltyPrice(a)
  return {
    text: `${o.name} sold its royalty on ${a.name} to Royalty Pharma for ${fmtMoney(price)}, all of it into the endowment.`,
    tone: 'good',
    apply: (g) => {
      const x = org(g, id)!
      x.endowment += price
      x.assets.find((y) => y.id === assetId)!.status = 'sold'
      x.rating = clamp(x.rating + 3)
    },
  }
}

export const SPINOUT_CHECKS = [250_000, 1e6, 5e6, 25e6]

export function investSpinout(s: GameState, spinId: string, amount: number): Outcome | null {
  const sp = nonprofitsOf(s).spinouts.find((x) => x.id === spinId)
  if (!sp || amount <= 0 || s.money < amount || amount > sp.valuation * 0.3) return null
  return {
    text: `You put ${fmtMoney(amount)} into ${sp.name}, the startup spun out of ${sp.from}, at a ${fmtMoney(sp.valuation)} valuation.`,
    tone: 'good',
    money: -amount,
    apply: (g) => {
      const stake: AngelStake = {
        id: newId(g, 'stake'),
        name: sp.name,
        sector: sp.sector,
        pitch: `Spun out of ${sp.from}.`,
        stage: 'seed',
        stake: amount / (sp.valuation + amount),
        valuation: sp.valuation + amount,
        invested: amount,
        since: g.character.age,
        quality: sp.quality,
      }
      g.angel.stakes.push(stake)
      g.angel.invested += amount
      ensure(g).spinouts = ensure(g).spinouts.filter((x) => x.id !== spinId)
    },
  }
}

// ---------- Prizes ----------

export function prizeProblem(s: GameState, c: Challenge): string | null {
  const d = CHALLENGES[c]
  if (!d) return 'Pick a challenge.'
  if (nonprofitsOf(s).prizes.some((p) => p.challenge === c)) return 'Already running.'
  if (s.money < d.purse) return `You need the ${fmtMoney(d.purse)} purse in the bank to back it.`
  return null
}

export function launchPrize(s: GameState, rng: Rng, c: Challenge): Outcome | null {
  if (prizeProblem(s, c)) return null
  const d = CHALLENGES[c]
  const admin = Math.round(d.purse * 0.15)
  return {
    text: `You put up the ${fmtMoney(d.purse)} prize: "${d.label}". Running it costs ${fmtMoney(admin)}; the purse is paid only if a team wins in the next ten years.`,
    tone: 'good',
    money: -admin,
    stats: { happiness: 4 },
    apply: (g) => {
      ensure(g).prizes.push({ id: newId(g, 'prize'), challenge: c, purse: d.purse, since: g.character.age, teams: rng.int(8, 30) })
      g.renown.fame = clamp(g.renown.fame + 2)
    },
  }
}

// ---------- Yearly ----------

/** Think tanks make your lobbying land better: up to 6 points of pull. */
export const thinkTankPull = (s: GameState) =>
  Math.min(
    0.06,
    (s.nonprofits?.orgs ?? []).filter((o) => o.type === 'think_tank').reduce((sum, o) => sum + (o.rating / 100) * 0.04, 0),
  )

function breakthrough(s: GameState, rng: Rng, o: Nonprofit, p: Program) {
  const f = FIELDS[p.field]
  p.breakthroughs += 1
  p.progress = 0
  o.rating = clamp(o.rating + 6)
  s.renown.fame = clamp(s.renown.fame + 1)
  s.renown.image = clamp(s.renown.image + 2)
  const n = p.breakthroughs
  if (f.payoff === 'science' || rng.chance(0.15)) {
    const nobel = p.lead.skill >= 75 && rng.chance(0.3)
    addLog(s, `${p.lead.name}'s team at ${o.name} made a major ${f.label.toLowerCase()} discovery.${nobel ? ` It won the Nobel Prize. ${o.name} is now famous.` : ''}`, 'good')
    if (nobel) {
      o.rating = clamp(o.rating + 15)
      s.renown.fame = clamp(s.renown.fame + 6)
      mail(
        s,
        'Royal Swedish Academy of Sciences',
        'Nobel Prize',
        `The Nobel committee honored ${p.lead.name} of ${o.name} for groundbreaking work in ${f.label.toLowerCase()}. Congratulations to you and the board.`,
        'good',
      )
    }
    return
  }
  const peak = Math.round(rng.float(f.peak[0], f.peak[1]) / 1e6) * 1e6
  const name = f.payoff === 'drug' ? `${o.name.split(' ').slice(-1)[0].slice(0, 3).toUpperCase()}-${100 + rng.int(1, 899)}` : `${f.label} platform ${n}`
  o.assets.push({ id: newId(s, 'asset'), name, field: p.field, kind: f.payoff === 'drug' ? 'drug' : 'tech', peak, status: f.payoff === 'drug' ? 'open' : 'spun' })
  if (f.payoff === 'drug') {
    addLog(
      s,
      `Breakthrough at ${o.name}: ${p.lead.name}'s ${f.label.toLowerCase()} team has a drug candidate, ${name}, that could sell ${fmtMoney(peak)} a year. License it to a drug company.`,
      'good',
    )
  } else {
    const startup = `${rng.pick(['Helix', 'Lumen', 'Arc', 'Nova', 'Vireo', 'Tessel', 'Quanta', 'Kairos'])} ${rng.pick(['Bio', 'Labs', 'Systems', 'Therapeutics', 'Energy', 'Materials'])}`
    ensure(s).spinouts.push({
      id: newId(s, 'spin'),
      name: startup,
      sector: f.sector,
      valuation: Math.round(rng.float(15e6, 60e6) / 1e6) * 1e6,
      quality: rng.float(0.55, 0.9),
      from: o.name,
      age: s.character.age,
    })
    addLog(s, `Breakthrough at ${o.name}: ${p.lead.name}'s team is spinning out ${startup} to build it. You can invest in the first round.`, 'good')
  }
}

/** A year for every nonprofit and prize. Their money is their own; returns what you pay: prize purses and IRS fines. */
export function nonprofitTick(s: GameState, rng: Rng): { purses: number; fines: number } {
  const out = { purses: 0, fines: 0 }
  const np = s.nonprofits
  if (!np) return out
  const market = s.stocks.change
  for (const o of np.orgs) {
    const t = NP_TYPES[o.type]
    const returns = Math.round(o.endowment * (0.03 + market * 0.6))
    const fr = FUNDRAISING[o.fundraising]
    const works = o.fundraising !== 'campaign' || o.rating >= 50
    const raised = Math.round((o.endowment * t.raise + t.base) * (o.rating / 60) * (1 + s.renown.fame / 200) * (works ? fr.mult : 0.6) * rng.float(0.8, 1.2))
    const frCost = Math.round(raised * fr.cost)
    const budget = Math.round(o.endowment * SPENDING[o.spending].rate) + raised - frCost
    const research = t.fields.length ? budget * 0.7 : 0
    // Federal grants follow good science: about 30 cents per dollar at a well-regarded lab.
    const grants = Math.round(research * 0.3 * (o.rating / 70))
    const lab = research + grants
    const weights = o.programs.reduce((sum, p) => sum + p.weight, 0)
    for (const p of o.programs) {
      const f = FIELDS[p.field]
      p.funding = Math.round(weights ? (lab * p.weight) / weights : 0)
      const harder = 1.3 ** p.breakthroughs
      p.progress += ((100 * Math.sqrt(p.funding / (f.scale * harder))) / f.years) * (0.7 + p.lead.skill / 150) * rng.float(0.5, 1.5)
      if (p.progress >= 100) breakthrough(s, rng, o, p)
      if (rng.chance(0.04)) p.lead.skill = clamp(p.lead.skill + rng.int(-5, 8))
    }
    // Licensed drugs: years to approval, then sales ramp to peak until the patent runs out.
    let royalties = 0
    for (const a of o.assets.filter((x) => x.status === 'licensed')) {
      if ((a.lag ?? 0) > 0) {
        a.lag! -= 1
        // Most licensed candidates still fail in trials.
        if (a.lag === 0 && !rng.chance(0.45)) {
          a.status = 'sold'
          a.sales = 0
          addLog(s, `${a.licensee} stopped developing ${a.name} after a failed trial. ${o.name}'s royalty is worth nothing now.`, 'bad')
        }
        continue
      }
      a.patent = (a.patent ?? 12) - 1
      a.sales = a.patent >= 0 ? Math.min(a.peak, (a.sales ?? 0) + a.peak * 0.25) : (a.sales ?? 0) * 0.3
      royalties += Math.round((a.sales ?? 0) * (a.royalty ?? 0.05))
      if (a.patent < -2) a.status = 'sold'
    }
    // Spending beyond the budget's payout: a bigger, busier place earns a better name.
    o.rating = clamp(o.rating + (Math.log10(Math.max(1, budget) / 1e6) * 4 - o.rating / 12) / 2 + rng.int(-1, 1))
    if (o.type === 'museum' && o.rating >= 60) s.renown.image = clamp(s.renown.image + 1)
    o.endowment = Math.max(0, Math.round(o.endowment + returns - o.endowment * SPENDING[o.spending].rate + royalties))
    o.lastYear = { returns, raised, grants, spent: budget + grants, royalties }
    // Self-dealing comes out in audits sooner or later.
    if (o.perks && rng.chance(0.25)) {
      const fine = Math.round(o.perks * 2)
      out.fines += fine
      s.renown.image = clamp(s.renown.image - 10)
      o.rating = clamp(o.rating - 10)
      addLog(s, `The IRS found you billed ${o.name} for personal costs. Self-dealing: you owe ${fmtMoney(fine)} in excise taxes and paid it back, and the story made the papers.`, 'bad')
      o.perks = 0
    }
  }
  // Prizes: each year a team might win; odds grow as teams mature.
  for (const p of [...np.prizes]) {
    const d = CHALLENGES[p.challenge]
    const years = s.character.age - p.since
    if (years >= 10) {
      np.prizes = np.prizes.filter((x) => x !== p)
      addLog(s, `Nobody won your prize, "${d.label}", in ten years. The purse stays yours, and the teams' work still moved the field.`, 'neutral')
      continue
    }
    if (years < 2 || !rng.chance(d.odds * (1 + years / 5) * (0.6 + p.teams / 40))) continue
    np.prizes = np.prizes.filter((x) => x !== p)
    out.purses += p.purse
    s.renown.fame = clamp(s.renown.fame + 5)
    s.renown.image = clamp(s.renown.image + 5)
    const team = `${rng.pick(['Team Astra', 'Moonshot Labs', 'Blue Tide', 'Carbon Zero', 'Second Life Bio', 'Open Mind'])}`
    np.spinouts.push({
      id: newId(s, 'spin'),
      name: team.replace('Team ', '') + ' Inc.',
      sector: d.sector,
      valuation: Math.round(rng.float(40e6, 150e6) / 1e6) * 1e6,
      quality: rng.float(0.6, 0.92),
      from: 'your prize',
      age: s.character.age,
    })
    addLog(s, `${team} won your prize, "${d.label}", and the ${fmtMoney(p.purse)} purse. The world is watching, and they're raising money to build it for real.`, 'good')
    mail(s, 'Prize committee', 'We have a winner', `${team} met every condition of "${d.label}". The purse has been paid. They'd welcome you as their first investor.`, 'good')
  }
  np.spinouts = np.spinouts.filter((x) => s.character.age - x.age <= 2)
  return out
}

export type NonprofitAction =
  | { type: 'np_found'; npType: NpType; name: string; amount: number; field?: Field }
  | { type: 'np_give'; id: string; amount: number }
  | { type: 'np_program'; id: string; field: Field }
  | { type: 'np_program_set'; id: string; programId: string; weight: number | null }
  | { type: 'np_set'; id: string; spending?: Spending; fundraising?: Fundraising }
  | { type: 'np_perks'; id: string }
  | { type: 'np_license'; id: string; assetId: string; to: string }
  | { type: 'np_sell_royalty'; id: string; assetId: string }
  | { type: 'np_spinout'; spinId: string; amount: number }
  | { type: 'np_prize'; challenge: Challenge }

export const NONPROFIT_TYPES = ['np_found', 'np_give', 'np_program', 'np_program_set', 'np_set', 'np_perks', 'np_license', 'np_sell_royalty', 'np_spinout', 'np_prize']

export function nonprofitAction(s: GameState, rng: Rng, a: NonprofitAction): Outcome | null {
  switch (a.type) {
    case 'np_found':
      return foundNonprofit(s, rng, a.npType, a.name, a.amount, a.field)
    case 'np_give':
      return giveTo(s, a.id, a.amount)
    case 'np_program':
      return startProgram(s, rng, a.id, a.field)
    case 'np_program_set':
      return setProgram(s, a.id, a.programId, a.weight)
    case 'np_set':
      return setOrg(s, a.id, { ...(a.spending ? { spending: a.spending } : {}), ...(a.fundraising ? { fundraising: a.fundraising } : {}) })
    case 'np_perks':
      return chargePerks(s, a.id)
    case 'np_license':
      return licenseAsset(s, rng, a.id, a.assetId, a.to)
    case 'np_sell_royalty':
      return sellRoyalty(s, a.id, a.assetId)
    case 'np_spinout':
      return investSpinout(s, a.spinId, a.amount)
    case 'np_prize':
      return launchPrize(s, rng, a.challenge)
  }
}

export const nonprofitKey = (a: NonprofitAction): string | null => (a.type === 'np_perks' ? `np_perks:${a.id}` : null)

/** A name the way real ones go: the founder's name, the city, or a cause. */
export function npNameIdea(s: GameState, type: NpType, field: Field | undefined, rand: () => number = Math.random): string {
  const last = s.character.lastName
  const city = cityOf(s).name
  const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)]
  const topic = field ? FIELDS[field].label.replace(/^Cancer /, '') : ''
  const options: Record<NpType, string[]> = {
    research_institute: [`The ${last} Institute`, `${last} Institute for ${topic || 'Science'}`, `${city} Institute`, `${pick(['Salk', 'Arc', 'Beacon', 'Meridian', 'Horizon'])} ${last} Institute`],
    cancer_center: [`${last} Cancer Center`, `${city} Cancer Institute`, `${last} Comprehensive Cancer Center`],
    university: [`${last} University`, `${city} Institute of Technology`, `${last} College`, `University of ${city}`],
    museum: [`The ${last}`, `${last} Museum of Art`, `${city} Museum of Contemporary Art`, `The ${last} Collection`],
    think_tank: [
      `${last} Institute for Policy`,
      `${pick(['Liberty', 'Bridge', 'Commonwealth', 'Frontier', 'Keystone'])} Institute`,
      `${city} Policy Center`,
      `${last} Center for ${pick(['Economic', 'Public', 'Strategic'])} Studies`,
    ],
    disease_foundation: [`${last} Foundation for ${topic || 'Research'}`, `Cure ${topic || 'Now'} Foundation`, `${last} ${topic || 'Research'} Fund`],
  }
  return pick(options[type])
}

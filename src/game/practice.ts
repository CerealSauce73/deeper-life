import { contribute, distribute } from './accounting'
import { BUSINESSES, reserve } from './business'
import type { Rng } from './rng'
import type { Business, BusinessType, GameState, Outcome, Shareholder } from './types'
import { addLog, clamp, fmtMoney } from './util'

// Partnership firms work like real accounting firms: partners pay in to join, each partner can look after
// a set number of clients, and the year's profit is paid out to the partners by ownership share.
// Grow the partner count far enough and the firm can reach Big Four size.

export const PRACTICE_TYPES: BusinessType[] = ['accounting_firm']
export const isPractice = (b: Business) => PRACTICE_TYPES.includes(b.type)

export interface FirmTier {
  name: string
  /** Partners needed to reach this tier. */
  min: number
  /** Clients one partner and their team can look after. */
  clientsPer: number
  /** Average yearly fee per client. Bigger firms land bigger clients. */
  fee: number
  /** Staff per partner. */
  leverage: number
  /** Wage and office rent multipliers. */
  wage: number
  rent: number
  /** What a partner at a firm this size expects to take home a year. */
  comp: number
  /** Typical capital a new partner pays in. */
  buyIn: number
}

export const FIRM_TIERS: FirmTier[] = [
  { name: 'Local practice', min: 1, clientsPer: 30, fee: 20_000, leverage: 4, wage: 1, rent: 1, comp: 150_000, buyIn: 50_000 },
  { name: 'Regional firm', min: 5, clientsPer: 25, fee: 45_000, leverage: 7, wage: 1.08, rent: 2, comp: 300_000, buyIn: 150_000 },
  { name: 'National firm', min: 30, clientsPer: 20, fee: 90_000, leverage: 11, wage: 1.16, rent: 5, comp: 550_000, buyIn: 350_000 },
  { name: 'Global network', min: 250, clientsPer: 15, fee: 180_000, leverage: 18, wage: 1.25, rent: 12, comp: 800_000, buyIn: 600_000 },
  { name: 'Big Four league', min: 2000, clientsPer: 12, fee: 280_000, leverage: 26, wage: 1.35, rent: 25, comp: 1_100_000, buyIn: 1_000_000 },
]

export const PARTNERS_PER_OFFICE = 25
/** No more clients than this in the whole world want an auditor. */
const MARKET_CLIENTS = 250_000
const RETIRE_AGE = 62
export const RETAIN_LEVELS = [
  { value: 0, label: 'Pay out all profit' },
  { value: 0.25, label: 'Keep 25% in the firm' },
  { value: 0.5, label: 'Keep 50% in the firm' },
]

export interface Candidate {
  name: string
  count: number
  /** Laterals come from other firms with clients of their own. */
  lateral: boolean
  skill: number
  age: number
  book: number
  /** Capital each one pays in. */
  buyIn: number
}

export interface Merger {
  name: string
  /** Name of the partner, when it's a one-partner firm. */
  lead?: string
  partners: number
  clients: number
  offices: number
  /** Ownership their partners get in the merged firm. */
  share: number
  skill: number
}

export interface Practice {
  clients: number
  fee: number
  turnedAway: number
  candidates: Candidate[]
  merger?: Merger
  /** Share of profit kept in the firm instead of paid out. */
  retain: number
  /** Highest tier reached, so each step up is announced once. */
  tier: number
  payout?: { pot: number; mine: number; perPartner: number; draw?: number }
  /** What you'll draw month by month this year, settled against your real share at year end. */
  draw?: number
  /** Firms in other countries that share your name, standards and technology. */
  network?: Network
}

export interface MemberFirm {
  name: string
  country: string
  partners: number
  revenue: number
  joined: number
}

export interface Network {
  members: MemberFirm[]
  offer?: MemberFirm
}

/** Member firms pay the network a share of their revenue for the brand, software and quality reviews. */
export const NETWORK_FEE = 0.02
/** A firm needs to be a national firm before others want its name. */
export const NETWORK_MIN = 30
const COUNTRIES = [
  'United Kingdom',
  'Canada',
  'Germany',
  'France',
  'Japan',
  'Australia',
  'India',
  'Brazil',
  'Mexico',
  'Singapore',
  'Netherlands',
  'Switzerland',
  'South Africa',
  'United Arab Emirates',
  'South Korea',
  'Spain',
  'Italy',
  'Ireland',
  'China',
  'Nigeria',
  'Sweden',
  'Poland',
  'Argentina',
  'Indonesia',
]

// ---------- Numbers ----------

export const firmPartners = (b: Business) => b.shareholders.filter((h) => h.kind === 'firm_partner')
const heads = (hs: Shareholder[]) => hs.reduce((n, h) => n + (h.count ?? 1), 0)
/** Everyone who is a partner, counting you while you run the firm. */
export const partnerCount = (b: Business) => heads(firmPartners(b)) + (b.ceo ? 1 : 0)
export const equityPartners = (b: Business) => heads(firmPartners(b).filter((h) => !h.salaried))
export const salariedPartners = (b: Business) => heads(firmPartners(b).filter((h) => h.salaried))

export function tierIndex(partners: number): number {
  let i = 0
  FIRM_TIERS.forEach((t, j) => {
    if (partners >= t.min) i = j
  })
  return i
}
const NUMBERS = ['clientsPer', 'fee', 'leverage', 'wage', 'rent', 'comp', 'buyIn'] as const

/** A firm's numbers slide smoothly from one tier to the next as partners join. */
export function firmParams(partners: number): FirmTier {
  const n = Math.max(1, partners)
  const i = tierIndex(n)
  const a = FIRM_TIERS[i]
  const z = FIRM_TIERS[i + 1]
  if (!z) return { ...a }
  const f = Math.log(n / a.min) / Math.log(z.min / a.min)
  const out = { ...a }
  for (const k of NUMBERS) out[k] = a[k] + (z[k] - a[k]) * f
  return out
}
export const tierOf = (b: Business) => firmParams(partnerCount(b))

/** The most partners one firm can hold. The biggest real firms have around 15,000. */
export const MAX_PARTNERS = 20_000

const staffingMult = (b: Business) => (b.staffing === 'lean' ? 0.9 : b.staffing === 'generous' ? 1.1 : 1)
/** Salaried partners bring in less work than owners do. */
const productive = (b: Business) => Math.max(1, partnerCount(b) - salariedPartners(b) * 0.2)
export const capacity = (b: Business) => Math.round(productive(b) * tierOf(b).clientsPer * staffingMult(b))

/** Staff working under the partners. */
export const practiceStaff = (b: Business) => Math.round(Math.max(1, partnerCount(b)) * tierOf(b).leverage)
export const officeRent = (b: Business, rent: number) => rent * tierOf(b).rent
export const officeCost = (b: Business, expand: number) => expand * tierOf(b).rent
/** Salaried partners draw about half what an equity partner takes home. */
/** Firms keep at most two salaried partners for every partner who owns a stake. */
export const salariedCap = (b: Business) => 2 * (equityPartners(b) + (b.ceo ? 1 : 0))
export const salariedPay = (b: Business) => Math.round(salariedPartners(b) * tierOf(b).comp * 0.5)
export const officesNeeded = (partners: number) => Math.ceil(partners / PARTNERS_PER_OFFICE)

export function ensurePractice(b: Business): Practice {
  if (b.practice) return b.practice
  // Firms from older saves: each extra office was already run by someone, so they become salaried partners.
  if (b.locations > 1 && !firmPartners(b).length) {
    b.shareholders.push({ name: 'Salaried partners', kind: 'firm_partner', share: 0, invested: 0, count: b.locations - 1, skill: 55, age: 45, salaried: true })
  }
  const clients = Math.min(capacity(b), Math.round(b.locations * 26 * b.scale))
  b.practice = { clients, fee: FIRM_TIERS[tierIndex(partnerCount(b))].fee, turnedAway: 0, candidates: [], retain: 0, tier: tierIndex(partnerCount(b)) }
  return b.practice
}

const avgSkill = (b: Business, mine: number) => {
  const hs = firmPartners(b)
  const n = heads(hs) + (b.ceo ? 1 : 0)
  if (!n) return mine
  return (hs.reduce((sum, h) => sum + (h.skill ?? 55) * (h.count ?? 1), 0) + (b.ceo ? mine : 0)) / n
}

export interface PracticeYear {
  rep: number
  skill: number
  priceRevenue: number
  demand: number
  economy: number
  swing: number
  exRevenue: number
}

/** Wins and loses clients, then bills them. Returns the year's revenue. */
export function practiceRevenue(s: GameState, b: Business, rng: Rng, y: PracticeYear): number {
  const p = ensurePractice(b)
  const t = tierOf(b)
  const ti = tierIndex(partnerCount(b))
  if (ti > p.tier) {
    p.tier = ti
    addLog(
      s,
      ti === FIRM_TIERS.length - 1
        ? `${b.name} is now as big as the Big Four. Rivals call it the Big Five.`
        : `${b.name} has grown into ${t.name === 'Global network' ? 'a global network' : `a ${t.name.toLowerCase()}`}.`,
      'good',
    )
    s.stats.happiness = clamp(s.stats.happiness + 5)
  }
  // The client list shifts toward bigger clients as the firm grows.
  p.fee = Math.round(p.fee + (t.fee - p.fee) * 0.35)
  const q = avgSkill(b, y.skill)
  // Some clients drift away every year. Partners win new ones, more so with a good name and good people.
  const kept = 0.9 + (y.rep - 50) / 1000 + rng.float(-0.02, 0.02)
  const room = Math.max(0, 1 - p.clients / MARKET_CLIENTS)
  const wins = productive(b) * t.clientsPer * Math.max(0.05, 0.25 + (y.rep - 50) / 400 + (q - 55) / 400 + (y.demand - 1)) * room
  const wanted = Math.max(0, Math.round(p.clients * kept + wins))
  const cap = capacity(b)
  p.turnedAway = Math.max(0, wanted - cap)
  p.clients = Math.min(wanted, cap)
  return Math.round(p.clients * p.fee * y.priceRevenue * (0.85 + (y.rep / 100) * 0.3) * y.economy * y.swing * y.exRevenue * b.scale) + networkYear(s, b, rng)
}

// ---------- Year end ----------

/** Pays the partners, retires the old ones, and lines up next year's candidates. Returns your payout. */
export function practiceYearEnd(s: GameState, b: Business, rng: Rng): number {
  const p = ensurePractice(b)
  const t = tierOf(b)
  retirements(s, b, rng)

  const pot = Math.max(0, Math.round(Math.min(b.cash - reserve(b), b.lastYear.profit * (1 - p.retain))))
  const mine = Math.round(pot * b.ownership)
  let perPartner = 0
  if (pot > 0) {
    distribute(b, pot)
    const eq = firmPartners(b).filter((h) => !h.salaried)
    for (const h of eq) h.lastPayout = Math.round((pot * h.share) / (h.count ?? 1))
    perPartner = eq.length ? Math.round(eq.reduce((sum, h) => sum + (h.lastPayout ?? 0) * (h.count ?? 1), 0) / heads(eq)) : 0
  } else {
    for (const h of firmPartners(b)) if (!h.salaried) h.lastPayout = 0
  }
  // Partners draw part of their expected share every month, then settle up once the year's profit is known.
  const draw = b.ownership < 0.999 ? (p.draw ?? 0) : 0
  p.payout = { pot, mine, perPartner, draw }
  if (draw > 0) {
    const up = mine - draw
    addLog(
      s,
      up >= 0
        ? `${b.name} split ${fmtMoney(pot)} among its partners for the year. Your ${pctText(b.ownership)} came to ${fmtMoney(mine)}: ${fmtMoney(draw)} in monthly draws plus a ${fmtMoney(up)} year-end true-up.`
        : `${b.name} had a weaker year than expected. Your monthly draws of ${fmtMoney(draw)} ran ahead of your ${fmtMoney(mine)} share, so you paid back ${fmtMoney(-up)}.`,
      up >= 0 ? 'good' : 'bad',
    )
  } else if (pot > 0 && mine > 0) {
    if (b.ownership >= 0.999) addLog(s, `${b.name} paid you ${fmtMoney(mine)} in year-end profits.`, 'good')
    else addLog(s, `${b.name} paid its partners ${fmtMoney(pot)} at year end. Your ${pctText(b.ownership)} came to ${fmtMoney(mine)}.`, 'good')
  }
  // Next year's draws are set at about 80% of what you just made. After a lean year they shrink rather than stop.
  p.draw = Math.round(Math.max(mine * 0.8, (p.draw ?? 0) * 0.6))

  // Partners who are paid far below the going rate start looking elsewhere.
  for (const h of [...firmPartners(b)]) {
    // Salaried partners kept waiting years for equity drift off.
    if (h.salaried) {
      if (year(s) - (h.joined ?? year(s)) >= 5 && rng.chance(0.3)) partnersLeave(s, b, h, Math.max(1, Math.round((h.count ?? 1) * 0.25)), 'left after years without being made an equity partner')
      continue
    }
    const short = (h.lastPayout ?? 0) < t.comp * 0.55
    h.unhappy = short ? (h.unhappy ?? 0) + 1 : Math.max(0, (h.unhappy ?? 0) - 1)
    if ((h.unhappy ?? 0) >= 2 && rng.chance(0.5)) partnersLeave(s, b, h, (h.count ?? 1) === 1 ? 1 : Math.max(1, Math.round((h.count ?? 1) * 0.4)), 'left for a firm that pays better')
  }

  p.candidates = b.ceo ? newCandidates(s, b, rng) : []
  if (p.network) p.network.offer = undefined
  if (b.ceo && partnerCount(b) >= NETWORK_MIN && rng.chance(0.25 + b.reputation / 400)) networkOffer(s, b, rng)
  p.merger = b.ceo && partnerCount(b) >= 3 && partnerCount(b) < MAX_PARTNERS && rng.chance(0.1 + b.reputation / 1000) ? newMerger(b, rng) : undefined
  return mine
}

function retirements(s: GameState, b: Business, rng: Rng) {
  for (const h of [...firmPartners(b)]) {
    h.age = (h.age ?? 45) + 1
    if (h.age < RETIRE_AGE) continue
    const n = h.count ?? 1
    const going = n === 1 ? (rng.chance(0.35) ? 1 : 0) : Math.max(1, Math.round(n * 0.25))
    if (going) partnersLeave(s, b, h, going, 'retired')
  }
}

/** Some or all of a partner group leaves. Their capital is paid back and their stake goes back to everyone else. */
function partnersLeave(s: GameState, b: Business, h: Shareholder, n: number, why: string) {
  const p = ensurePractice(b)
  const all = h.count ?? 1
  const frac = Math.min(1, n / all)
  const capital = Math.round(h.invested * frac)
  const stake = h.share * frac
  if (capital > 0) distribute(b, Math.min(capital, Math.max(0, b.cash)))
  // Partners who quit take some of their clients with them. Retirees hand theirs over.
  if (why !== 'retired') p.clients = Math.max(0, p.clients - Math.round(n * tierOf(b).clientsPer * 0.5))
  if (frac >= 1) b.shareholders = b.shareholders.filter((x) => x !== h)
  else {
    h.count = all - n
    h.share -= stake
    h.invested -= capital
    h.book = Math.round((h.book ?? 0) * (1 - frac))
  }
  regrow(b, stake)
  const who = all === 1 ? groupLabel(h.name, true) : `${n} ${n === 1 ? 'partner' : 'partners'} from ${groupLabel(h.name)}`
  if (all === 1 || n >= 3 || why !== 'retired') addLog(s, `${who} ${why}${capital > 0 ? `, taking back ${fmtMoney(capital)} of capital` : ''}.`, why === 'retired' ? 'neutral' : 'bad')
}

/** A stake that leaves the firm is shared out among everyone who stays, in proportion. */
function regrow(b: Business, stake: number) {
  if (stake <= 0) return
  const rest = 1 - stake
  if (rest <= 0) return
  b.ownership /= rest
  for (const x of b.shareholders) x.share /= rest
}

/** Makes room for a new owner: everyone gives up the same fraction. */
function dilute(b: Business, stake: number) {
  b.ownership *= 1 - stake
  for (const x of b.shareholders) x.share *= 1 - stake
}

// ---------- Candidates ----------

const FIRST = ['Nadia', 'Tom', 'Rhea', 'Gareth', 'Lena', 'Omar', 'Bianca', 'Felix', 'Ingrid', 'Darius', 'Keiko', 'Ruth', 'Marco', 'Aisha', 'Pieter', 'Joy']
const LAST = ['Achebe', 'Larsen', 'Duval', 'Haas', 'Mbeki', 'Cortez', 'Novak', 'Fitzgerald', 'Ishikawa', 'Barros', 'Quinn', 'Saldana', 'Weller', 'Osei', 'Ferro', 'Lindgren']
const FIRMS = [
  'Hale & Brandt',
  'Crowley Vance',
  'Mercer Pike',
  'Ashdown Partners',
  'Thornbury & Co',
  'Kessler Ruiz',
  'Whitlock Grant',
  'Osei Lindgren',
  'Barclay Stone',
  'Penrose Hart',
  'Calder & Wynn',
  'Redfern Lowe',
]

/** Ownership a group of new partners asks for: enough that their payout matches what partners make elsewhere. */
export function askFor(b: Business, count: number, lateral: boolean): number {
  const t = firmParams(partnerCount(b) + count)
  const now = Math.max(1, partnerCount(b))
  const projected = Math.max(0, b.lastYear.profit) * ((now + count) / now)
  // Until the firm makes money, they want an equal split.
  // Nobody gets more than an equal split, and until the firm makes money they all want one.
  const equal = 1 / (1 + equityPartners(b) + count)
  const perHead = projected > 0 ? Math.min(equal, (t.comp * (lateral ? 1.2 : 1)) / projected) : equal
  return Math.min(0.5, Math.max(0.00002 * count, perHead * count))
}

function newCandidates(s: GameState, b: Business, rng: Rng): Candidate[] {
  const n = partnerCount(b)
  const t = tierOf(b)
  const year = s.character.birthYear + s.character.age
  const out: Candidate[] = []
  const person = () => `${rng.pick(FIRST)} ${rng.pick(LAST)}`
  const p = ensurePractice(b)
  const room = MAX_PARTNERS - partnerCount(b)
  if (room <= 0) return out
  // Senior managers ready for promotion. Big firms make up a whole class at once, sized to the work coming in.
  const busy = p.turnedAway > 0 || p.clients >= capacity(b) * 0.85
  const need = Math.ceil(p.turnedAway / t.clientsPer)
  const cls = Math.min(room, n >= 12 ? Math.max(2, Math.round(Math.min(n * 0.15, Math.max(n * (busy ? 0.04 : 0.01), need) * rng.float(0.8, 1.2)))) : 1)
  out.push({
    name: cls > 1 ? `Partner class of ${year}` : person(),
    count: cls,
    lateral: false,
    skill: rng.int(45, 72),
    age: rng.int(34, 42),
    book: 0,
    buyIn: Math.round((t.buyIn * rng.float(0.7, 1.1)) / 1000) * 1000,
  })
  // Partners from other firms bring clients with them, and want more.
  const laterals = busy ? rng.int(0, b.reputation >= 60 ? 2 : 1) : 0
  for (let i = 0; i < laterals; i++) {
    const team = Math.min(room, n >= 50 ? Math.max(2, Math.round(n * rng.float(0.02, 0.05))) : 1)
    out.push({
      name: team > 1 ? `${team} partners from ${rng.pick(FIRMS)}` : `${person()} (from ${rng.pick(FIRMS)})`,
      count: team,
      lateral: true,
      skill: rng.int(55, 90),
      age: rng.int(38, 54),
      book: Math.round(team * t.clientsPer * rng.float(0.4, 0.8)),
      buyIn: Math.round((t.buyIn * rng.float(1.2, 1.8)) / 1000) * 1000,
    })
  }
  return out
}

function newMerger(b: Business, rng: Rng): Merger {
  const n = partnerCount(b)
  const partners = Math.max(1, Math.min(MAX_PARTNERS - n, 3000, Math.round(n * rng.float(0.15, 0.6))))
  const t = firmParams(n + partners)
  const clients = Math.round(partners * t.clientsPer * rng.float(0.75, 0.95))
  const mine = ensurePractice(b).clients
  return {
    name: rng.pick(FIRMS),
    lead: `${rng.pick(FIRST)} ${rng.pick(LAST)}`,
    partners,
    clients,
    offices: officesNeeded(partners),
    // You're the one taking them over, so their side gets a little less than its share of clients.
    share: Math.min(0.45, (clients / Math.max(1, mine + clients)) * 0.9),
    skill: rng.int(45, 75),
  }
}

// ---------- Actions ----------

const firm = (s: GameState, id: string) => s.businesses.find((b) => b.id === id && isPractice(b))
const year = (s: GameState) => s.character.birthYear + s.character.age

/** Offices to open so every partner has a desk, and what that costs. */
export function officeBill(b: Business, extraPartners: number) {
  const offices = Math.max(0, officesNeeded(partnerCount(b) + extraPartners) - b.locations)
  return { offices, cost: offices * officeCost(b, BUSINESSES[b.type].expand) }
}

/** What a candidate asks for right now. It changes as other partners join. */
export const askOf = (b: Business, c: Candidate) => askFor(b, c.count, c.lateral)

export function admitProblem(b: Business, c: Candidate, salaried: boolean): string | null {
  if (!b.ceo) return 'Only the managing partner can admit partners'
  if (partnerCount(b) + c.count > MAX_PARTNERS) return `A firm can have ${MAX_PARTNERS.toLocaleString('en-US')} partners at most`
  if (salaried && c.lateral) return 'Partners from other firms only come for equity'
  if (salaried && salariedPartners(b) + c.count > salariedCap(b)) return `At most ${salariedCap(b).toLocaleString('en-US')} salaried partners, two for each owner`
  const { cost } = officeBill(b, c.count)
  const cash = b.cash + (salaried ? 0 : c.buyIn * c.count)
  if (cost > 0 && cash < cost) return `Needs ${fmtMoney(cost)} for new offices`
  return null
}

export function admitPartner(s: GameState, id: string, index: number, salaried: boolean): Outcome | null {
  const b = firm(s, id)
  const c = b?.practice?.candidates[index]
  if (!b || !c || admitProblem(b, c, salaried)) return null
  const { offices, cost } = officeBill(b, c.count)
  const who = c.count === 1 ? c.name.replace(/ \(from .*\)$/, '') : groupLabel(c.name)
  const capital = c.buyIn * c.count
  const ask = askOf(b, c)
  return {
    text: salaried
      ? `You made ${who} ${c.count === 1 ? 'a salaried partner' : 'salaried partners'} at ${b.name}.`
      : `${c.count === 1 ? who : groupLabel(c.name, true)} ${c.count === 1 ? 'became a partner' : 'became partners'} at ${b.name}, paying in ${fmtMoney(capital)} for ${pctText(ask)} of the firm.${offices ? ` You opened ${offices} new office${offices > 1 ? 's' : ''} for ${fmtMoney(cost)}.` : ''}`,
    tone: 'good',
    stats: { happiness: 3 },
    apply: (st) => {
      const x = firm(st, id)!
      const p = ensurePractice(x)
      if (cost) {
        x.cash -= cost
        x.equipment += cost
        x.period.capex += cost
        x.locations += offices
      }
      if (salaried) {
        x.shareholders.push({ name: c.name, kind: 'firm_partner', share: 0, invested: 0, count: c.count, skill: c.skill, age: c.age, book: c.book, salaried: true, joined: year(st) })
      } else {
        dilute(x, ask)
        x.shareholders.push({ name: c.name, kind: 'firm_partner', share: ask, invested: capital, count: c.count, skill: c.skill, age: c.age, book: c.book, joined: year(st) })
        contribute(x, capital)
      }
      p.clients += c.book
      p.candidates.splice(index, 1)
      if (x.structure === 'sole') x.structure = 'partnership'
    },
  }
}

/** Salaried partners pay in their capital and become owners. */
export function equityOffer(b: Business, h: Shareholder) {
  const n = h.count ?? 1
  return { ask: askFor(b, n, false), capital: Math.round((tierOf(b).buyIn * n) / 1000) * 1000 }
}

export function makeEquity(s: GameState, id: string, holder: number): Outcome | null {
  const b = firm(s, id)
  const h = b?.shareholders[holder]
  if (!b || !b.ceo || !h || h.kind !== 'firm_partner' || !h.salaried) return null
  const { ask, capital } = equityOffer(b, h)
  return {
    text: `${groupLabel(h.name, true)} paid in ${fmtMoney(capital)} and became ${(h.count ?? 1) === 1 ? 'an equity partner' : 'equity partners'} with ${pctText(ask)} of ${b.name}.`,
    tone: 'good',
    apply: (st) => {
      const x = firm(st, id)!
      const y = x.shareholders[holder]
      dilute(x, ask)
      y.salaried = false
      y.share = ask
      y.invested += capital
      y.unhappy = 0
      contribute(x, capital)
    },
  }
}

export function mergeProblem(b: Business): string | null {
  if (!b.ceo) return 'Only the managing partner can agree a merger'
  if (!b.practice?.merger) return 'No offer on the table'
  // Partners admitted since the offer came in can push the merged firm past the limit.
  if (partnerCount(b) + b.practice.merger.partners > MAX_PARTNERS) return `The merged firm would have more than ${MAX_PARTNERS.toLocaleString('en-US')} partners`
  return null
}

export function acceptMerger(s: GameState, id: string): Outcome | null {
  const b = firm(s, id)
  const m = b?.practice?.merger
  if (!b || !m || mergeProblem(b)) return null
  return {
    text: `${b.name} merged with ${m.name}. ${m.partners === 1 ? `${m.lead ?? 'Their partner'}` : `${m.partners.toLocaleString('en-US')} partners`} and ${m.clients.toLocaleString('en-US')} clients joined, and their side got ${pctText(m.share)} of the firm.`,
    tone: 'good',
    stats: { happiness: 6 },
    apply: (st) => {
      const x = firm(st, id)!
      const p = ensurePractice(x)
      dilute(x, m.share)
      x.shareholders.push({
        name: m.partners === 1 ? `${m.lead} (from ${m.name})` : `Partners from the ${year(st)} ${m.name} merger`,
        kind: 'firm_partner',
        share: m.share,
        invested: 0,
        count: m.partners,
        skill: m.skill,
        age: 48,
        book: m.clients,
      })
      p.clients += m.clients
      x.locations += m.offices
      x.reputation = clamp(x.reputation + 2)
      p.merger = undefined
    },
  }
}

export function declineMerger(s: GameState, id: string): Outcome | null {
  const b = firm(s, id)
  if (!b?.practice?.merger) return null
  return { text: `You turned down the merger with ${b.practice.merger.name}.`, tone: 'neutral', apply: (st) => void (firm(st, id)!.practice!.merger = undefined) }
}

export function setRetain(s: GameState, id: string, retain: number): Outcome | null {
  const b = firm(s, id)
  if (!b || !b.ceo || !RETAIN_LEVELS.some((r) => r.value === retain)) return null
  return { text: '', apply: (st) => void (ensurePractice(firm(st, id)!).retain = retain) }
}

/** Shows small stakes with enough decimals to mean something. */
export function pctText(x: number): string {
  const v = x * 100
  if (v >= 10) return `${Math.round(v)}%`
  if (v >= 1) return `${Math.round(v * 10) / 10}%`
  if (v >= 0.01) return `${Math.round(v * 100) / 100}%`
  return `${Math.round(v * 1000) / 1000}%`
}

// ---------- Global network ----------

/** Member firms grow, pay their fees, and sometimes embarrass you. Returns this year's network fees. */
function networkYear(s: GameState, b: Business, rng: Rng): number {
  const net = b.practice?.network
  if (!net?.members.length) return 0
  for (const m of [...net.members]) {
    const g = 0.03 + (b.reputation - 50) / 500 + s.market.change * 0.5 + rng.float(-0.04, 0.04)
    m.revenue = Math.round(m.revenue * (1 + g))
    m.partners = Math.max(1, Math.round(m.partners * (1 + g * 0.8)))
    // A brand that's lost its shine has trouble keeping members.
    if (b.reputation < 40 && rng.chance(0.15)) {
      net.members = net.members.filter((x) => x !== m)
      addLog(s, `${m.name} in ${m.country} left the ${b.name} network, worried about its name.`, 'bad')
    }
  }
  // One member's bad audit tars the whole brand.
  if (net.members.length >= 3 && rng.chance(0.04)) {
    const m = rng.pick(net.members)
    b.reputation = clamp(b.reputation - 6)
    addLog(s, `An audit failure at ${m.name}, your member firm in ${m.country}, made headlines around the world. Every ${b.name} firm took the hit.`, 'bad')
  }
  const key = `network_big4_${b.id}`
  const total = partnerCount(b) + networkPartners(b)
  if (total >= FIRM_TIERS[FIRM_TIERS.length - 1].min * 2 && !s.flags[key]) {
    s.flags[key] = true
    addLog(s, `Counting its member firms, the ${b.name} network now has ${total.toLocaleString('en-US')} partners worldwide. That's Big Four territory.`, 'good')
  }
  return Math.round(net.members.reduce((sum, m) => sum + m.revenue, 0) * NETWORK_FEE)
}

function networkOffer(s: GameState, b: Business, rng: Rng) {
  const net = (b.practice!.network ??= { members: [] })
  const taken = new Set(net.members.map((m) => m.country))
  const open = COUNTRIES.filter((c) => !taken.has(c))
  if (!open.length) return
  const n = partnerCount(b)
  const partners = Math.max(5, Math.round(n * rng.float(0.05, 0.5)))
  const t = firmParams(partners)
  net.offer = {
    name: `${rng.pick(LAST)} ${rng.pick(['& Partners', 'Associates', '& Co', 'LLP'])}`,
    country: rng.pick(open),
    partners,
    revenue: Math.round(partners * t.clientsPer * t.fee * rng.float(0.8, 1)),
    joined: year(s),
  }
}

export const networkPartners = (b: Business) => (b.practice?.network?.members ?? []).reduce((sum, m) => sum + m.partners, 0)
export const networkRevenue = (b: Business) => (b.practice?.network?.members ?? []).reduce((sum, m) => sum + m.revenue, 0)

export function answerNetwork(s: GameState, id: string, accept: boolean): Outcome | null {
  const b = firm(s, id)
  const o = b?.practice?.network?.offer
  if (!b || !o || !b.ceo) return null
  return accept
    ? {
        text: `${o.name} in ${o.country} joined the ${b.name} network. Its ${o.partners.toLocaleString('en-US')} partners stay owners of their own firm, but now practice under your name and pay the network ${NETWORK_FEE * 100}% of their revenue.`,
        tone: 'good',
        stats: { happiness: 4 },
        apply: (st) => {
          const net = firm(st, id)!.practice!.network!
          net.members.push({ ...o, name: `${firm(st, id)!.name} ${o.country}` })
          net.offer = undefined
        },
      }
    : { text: `You turned down ${o.name} in ${o.country}.`, tone: 'neutral', apply: (st) => void (firm(st, id)!.practice!.network!.offer = undefined) }
}

/** How a partner group reads in the middle of a sentence: "the partner class of 2041", "the Redfern Lowe team". */
export function groupLabel(name: string, start = false): string {
  const team = name.match(/^\d+ partners from (.+)$/)
  let out = name
  if (/^Partner class of/.test(name)) out = `the partner class${name.slice('Partner class'.length)}`
  else if (team) out = `the ${team[1]} team`
  else if (/^Partners from the /.test(name)) out = start ? `the partners${name.slice('Partners'.length)}` : `the${name.slice('Partners from the'.length)}`
  else if (name === 'Salaried partners') out = 'the salaried partners'
  return start ? out.charAt(0).toUpperCase() + out.slice(1) : out
}

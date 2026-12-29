import { ratingsOf, worldRank } from './chess'
import { liveRank, myRatings } from './chessworld'
import type { Athlete, AthSport } from './athlete'
import { mail } from './inbox'
import type { Rng } from './rng'
import type { GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'

// The business side of a pro career: agents, contract offers, trades and holdouts, sponsor deals with
// real brands, the tour life of individual sports (schedules, majors, belts, paying your own team),
// the F1 ladder where drivers often pay for their seats, MMA from regional cards to the UFC, and the
// broadcast booth afterwards.

type TeamSport = 'football' | 'basketball' | 'baseball' | 'hockey' | 'soccer'
const TEAM: string[] = ['football', 'basketball', 'baseball', 'hockey', 'soccer']
const isTeam = (sport: AthSport): sport is TeamSport => TEAM.includes(sport)

// ---------- Agents ----------

export type AgentTier = 'none' | 'boutique' | 'power' | 'super'
export const AGENTS: Record<Exclude<AgentTier, 'none'>, { label: string; fee: number; deal: number; sponsor: number; blurb: string }> = {
  boutique: { label: 'Boutique agent', fee: 0.03, deal: 1.04, sponsor: 1.15, blurb: 'One agent, a handful of clients, answers your calls.' },
  power: { label: 'Big agency', fee: 0.04, deal: 1.08, sponsor: 1.4, blurb: 'CAA, Wasserman, Excel or WME: lawyers, marketing people and every brand on speed dial.' },
  super: { label: 'Superagent', fee: 0.05, deal: 1.14, sponsor: 1.7, blurb: 'The agent general managers dread. Squeezes every dollar, picks fights, wins most of them.' },
}
/** The agency that represents the biggest names in each sport. */
const SUPER: Record<string, string> = {
  football: 'Athletes First',
  basketball: 'Klutch Sports',
  baseball: 'Boras Corporation',
  hockey: 'Newport Sports',
  soccer: 'Gestifute',
  tennis: 'IMG',
  golf: 'IMG',
  boxing: 'Top Rank',
  mma: 'First Round Management',
  f1: 'Hintsa Performance',
  chess: 'Chess management',
}
const POWER = ['CAA Sports', 'Wasserman', 'Excel Sports', 'WME Sports']
export const agentName = (sport: AthSport, tier: AgentTier) => (tier === 'super' ? SUPER[sport] : tier === 'power' ? POWER[sport.length % POWER.length] : tier === 'boutique' ? 'Your agent' : '')
/** Sponsors pay agents more: 15% of every deal. */
export const MARKETING_FEE = 0.15

const agentOf = (a: Athlete) => (a.agent && a.agent !== 'none' ? AGENTS[a.agent] : undefined)

export function setAgent(s: GameState, tier: AgentTier): Outcome | null {
  const a = s.athlete
  if (!a || a.stage === 'retired' || (tier !== 'none' && !AGENTS[tier])) return null
  if (tier === 'super' && a.skill < 75 && s.renown.fame < 40) return null
  return {
    text: tier === 'none' ? 'You fired your agent. You will negotiate your own deals.' : `You signed with ${agentName(a.sport, tier)}. ${AGENTS[tier].blurb}`,
    tone: 'neutral',
    apply: (g) => void (g.athlete!.agent = tier),
  }
}

export const agentFees = (a: Athlete, salary: number, sponsors: number) => {
  const ag = agentOf(a)
  return ag ? Math.round(salary * ag.fee + sponsors * MARKETING_FEE) : 0
}

// ---------- Contracts ----------

export interface ContractOffer {
  team: string
  salary: number
  years: number
  /** Share of the deal that's guaranteed. NFL deals are the least guaranteed. */
  guaranteed: number
  noTrade: boolean
  bonus: number
}

const GUARANTEED: Record<TeamSport, [number, number]> = { football: [0.3, 0.65], basketball: [0.9, 1], baseball: [1, 1], hockey: [1, 1], soccer: [0.8, 1] }

/** Offers from a few teams; your agent makes them bigger. */
export function makeOffers(rng: Rng, a: Athlete, market: number, current?: string, teamName?: (rng: Rng) => string): ContractOffer[] {
  if (!isTeam(a.sport)) return []
  const mult = agentOf(a)?.deal ?? 1
  const n = a.skill >= 80 ? rng.int(3, 5) : a.skill >= 65 ? rng.int(2, 3) : 1
  const out: ContractOffer[] = []
  for (let i = 0; i < n; i++) {
    const team = i === 0 && current ? current : (teamName?.(rng) ?? 'A rival team')
    if (out.some((o) => o.team === team)) continue
    const years = rng.int(1, a.skill >= 80 ? 5 : 3)
    const [glo, ghi] = GUARANTEED[a.sport]
    const salary = Math.round((market * rng.float(0.85, 1.25) * mult * (i === 0 && current ? 0.95 : 1)) / 10_000) * 10_000
    out.push({
      team,
      salary,
      years,
      guaranteed: Math.round(rng.float(glo, ghi) * 100) / 100,
      noTrade: a.skill >= 85 && rng.chance(0.5),
      bonus: a.skill >= 75 ? Math.round(salary * rng.float(0.1, 0.5)) : 0,
    })
  }
  return out.sort((x, y) => y.salary * y.years - x.salary * x.years)
}

export function signOffer(s: GameState, i: number): Outcome | null {
  const a = s.athlete
  const o = a?.offers?.[i]
  if (!a || !o) return null
  return {
    text: `You signed a ${o.years}-year, ${fmtMoney(o.salary * o.years)} deal with the ${o.team}${o.bonus ? `, with a ${fmtMoney(o.bonus)} signing bonus` : ''}. ${Math.round(o.guaranteed * 100)}% is guaranteed${o.noTrade ? ', and you have a no-trade clause' : ''}.`,
    tone: 'good',
    money: o.bonus,
    stats: { happiness: 8 },
    apply: (g) => {
      const x = g.athlete!
      if (x.team !== o.team) mail(g, o.team, 'Welcome aboard', `Glad to have you. ${fmtMoney(o.salary)} a year for ${o.years} years.`, 'good')
      x.stage = 'pro'
      x.team = o.team
      x.contract = { salary: o.salary, yearsLeft: o.years, guaranteed: o.guaranteed, noTrade: o.noTrade }
      delete x.offers
      if (o.bonus) g.lastYear.income += o.bonus
    },
  }
}

export function holdout(s: GameState, rng: Rng, market: number): Outcome | null {
  const a = s.athlete
  if (!a || a.stage !== 'pro' || !a.contract || !isTeam(a.sport)) return null
  if (market < a.contract.salary * 1.25) return { text: "Your agent talked you out of it: you're already paid about what you're worth.", tone: 'neutral' }
  const odds = 0.45 + (a.skill - 75) / 60 + (agentOf(a)?.deal ?? 1) - 1
  if (rng.chance(Math.max(0.1, Math.min(0.85, odds)))) {
    const salary = Math.round((market * (agentOf(a)?.deal ?? 1)) / 10_000) * 10_000
    return {
      text: `You skipped training camp. After two weeks of headlines, the ${a.team} gave in: a new deal at ${fmtMoney(salary)} a year.`,
      tone: 'good',
      stats: { happiness: 6 },
      apply: (g) => {
        const c = g.athlete!.contract!
        c.salary = salary
        c.yearsLeft += 1
        g.renown.image = clamp(g.renown.image - 2)
      },
    }
  }
  const fine = Math.round(a.contract.salary * 0.08)
  return {
    text: `You held out, and the ${a.team} didn't blink. You reported late, paid ${fmtMoney(fine)} in fines, and the fans booed you in the opener.`,
    tone: 'bad',
    money: -fine,
    stats: { happiness: -6 },
    apply: (g) => void (g.renown.image = clamp(g.renown.image - 5)),
  }
}

export function requestTrade(s: GameState, rng: Rng, teamName: (rng: Rng) => string): Outcome | null {
  const a = s.athlete
  if (!a || a.stage !== 'pro' || !isTeam(a.sport) || !a.team) return null
  if (!rng.chance(Math.min(0.85, 0.3 + (a.skill - 60) / 50)))
    return {
      text: `You asked the ${a.team} for a trade. They said no, and now the whole locker room knows.`,
      tone: 'bad',
      stats: { happiness: -4 },
      apply: (g) => void (g.renown.image = clamp(g.renown.image - 2)),
    }
  const to = teamName(rng)
  return { text: `You got your wish: the ${a.team} traded you to the ${to}.`, tone: 'neutral', apply: (g) => void (g.athlete!.team = to) }
}

// ---------- Sponsors ----------

export type DealCategory = 'shoes' | 'apparel' | 'watch' | 'drink' | 'car' | 'insurance' | 'tech' | 'gaming' | 'gear' | 'energy' | 'finance'
const BRANDS: Record<DealCategory, string[]> = {
  shoes: ['Nike', 'Adidas', 'Under Armour', 'New Balance', 'Puma', 'Anta'],
  apparel: ['Lululemon', 'Ralph Lauren', 'Uniqlo', 'Hugo Boss'],
  watch: ['Rolex', 'Omega', 'Tag Heuer', 'Hublot', 'Richard Mille', 'Audemars Piguet'],
  drink: ['Gatorade', 'BodyArmor', 'Coca-Cola', 'Pepsi'],
  car: ['Mercedes-Benz', 'BMW', 'Cadillac', 'Toyota', 'Porsche'],
  insurance: ['State Farm', 'Progressive', 'Allstate'],
  tech: ['Beats by Dre', 'Apple', 'Samsung', 'Google'],
  gaming: ['EA Sports', '2K', 'Fortnite'],
  gear: ['Wilson', 'Titleist', 'Callaway', 'TaylorMade', 'Head', 'Rawlings', 'Bauer'],
  energy: ['Red Bull', 'Monster Energy', 'Celsius'],
  finance: ['American Express', 'Mastercard', 'JPMorgan Chase', 'Coinbase'],
}
const CAT_WEIGHT: Record<DealCategory, number> = { shoes: 1, apparel: 0.4, watch: 0.5, drink: 0.4, car: 0.35, insurance: 0.3, tech: 0.3, gaming: 0.2, gear: 0.45, energy: 0.3, finance: 0.3 }
/** How sponsor-friendly each sport is. */
const SPORT_SPONSOR: Record<string, number> = { football: 1, basketball: 1.3, baseball: 0.7, hockey: 0.4, soccer: 1.2, tennis: 1.3, golf: 1.4, boxing: 0.7, mma: 0.4, f1: 1.2, chess: 0.08 }

export interface Deal {
  brand: string
  category: DealCategory
  yearly: number
  years: number
  lifetime?: boolean
}

export const dealsTotal = (a: Athlete) => (a.deals ?? []).reduce((sum, d) => sum + d.yearly, 0)

/** What a brand would pay you a year: fame and skill, the sport, and your agent. */
function dealValue(s: GameState, a: Athlete, c: DealCategory) {
  const star = (Math.max(0, a.skill - 68) ** 2 * 15_000 + (s.renown.fame / 10) ** 3 * 9_000) * 0.45
  return Math.round((star * CAT_WEIGHT[c] * (SPORT_SPONSOR[a.sport] ?? 1) * (agentOf(a)?.sponsor ?? 1) * (1 + a.titles * 0.08 + a.mvps * 0.15)) / 1000) * 1000
}

function dealOffers(s: GameState, rng: Rng, a: Athlete) {
  if (a.stage !== 'pro' || (a.skill < 70 && s.renown.fame < 35) || s.renown.image < 20) return
  const taken = new Set((a.deals ?? []).map((d) => d.category))
  const cats = (Object.keys(BRANDS) as DealCategory[]).filter((c) => !taken.has(c) && (c !== 'gear' || ['golf', 'tennis', 'baseball', 'hockey', 'basketball', 'football'].includes(a.sport)))
  const n = Math.min(cats.length, (agentOf(a) ? 1 : 0) + (s.renown.fame >= 60 ? 2 : 1))
  const offers: Deal[] = []
  for (let i = 0; i < n; i++) {
    const c = cats.splice(rng.int(0, cats.length - 1), 1)[0]
    const yearly = dealValue(s, a, c) * rng.float(0.8, 1.2)
    if (yearly < 25_000) continue
    offers.push({ brand: rng.pick(BRANDS[c]), category: c, yearly: Math.round(yearly / 1000) * 1000, years: rng.int(2, 5) })
  }
  // A shoe company offers its biggest stars a deal for life.
  const legend = a.mvps >= 2 || a.titles >= 4 || (a.skill >= 92 && s.renown.fame >= 80)
  if (legend && !a.deals?.some((d) => d.lifetime) && rng.chance(0.4)) {
    const yearly = Math.round((dealValue(s, a, 'shoes') * 1.6) / 1000) * 1000
    offers.unshift({ brand: rng.pick(['Nike', 'Adidas', 'Under Armour']), category: 'shoes', yearly, years: 99, lifetime: true })
  }
  a.dealOffers = offers
}

export function signDeal(s: GameState, i: number): Outcome | null {
  const a = s.athlete
  const d = a?.dealOffers?.[i]
  if (!a || !d) return null
  return {
    text: d.lifetime
      ? `You signed a lifetime deal with ${d.brand}: ${fmtMoney(d.yearly)} a year, for as long as you live.`
      : `You signed with ${d.brand}: ${fmtMoney(d.yearly)} a year for ${d.years} years.`,
    tone: 'good',
    stats: { happiness: 4 },
    apply: (g) => {
      const x = g.athlete!
      x.deals = (x.deals ?? []).filter((y) => y.category !== d.category)
      x.deals.push({ ...d })
      x.dealOffers = x.dealOffers!.filter((_, j) => j !== i)
      x.endorsements = dealsTotal(x)
    },
  }
}

export function dropDeal(s: GameState, brand: string): Outcome | null {
  const a = s.athlete
  if (!a?.deals?.some((d) => d.brand === brand)) return null
  return {
    text: `You walked away from your ${brand} deal.`,
    tone: 'neutral',
    apply: (g) => {
      g.athlete!.deals = g.athlete!.deals!.filter((d) => d.brand !== brand)
      g.athlete!.endorsements = dealsTotal(g.athlete!)
    },
  }
}

/** Deals run out, scandals trigger morals clauses, and new offers come in. */
export function dealsYear(s: GameState, rng: Rng, a: Athlete) {
  for (const d of [...(a.deals ?? [])]) {
    if (!d.lifetime) d.years -= 1
    const scandal = s.renown.image < 25 && rng.chance(0.35)
    if (d.years <= 0 || scandal) {
      a.deals = a.deals!.filter((x) => x !== d)
      if (scandal) addLog(s, `${d.brand} dropped you, citing the morals clause in your contract.`, 'bad')
      else if (a.stage === 'pro') addLog(s, `Your ${d.brand} deal ran out.`, 'neutral')
    }
  }
  dealOffers(s, rng, a)
  a.endorsements = dealsTotal(a)
}

// ---------- Tours: tennis, golf, boxing, chess, F1, MMA ----------

export type Schedule = 'light' | 'normal' | 'heavy'
export const SCHEDULES: Record<Schedule, { label: string; money: number; rank: number; hurt: number; blurb: string }> = {
  light: { label: 'Light', money: 0.7, rank: 6, hurt: -0.03, blurb: 'Only the big events. Fresher legs, fewer ranking points.' },
  normal: { label: 'Normal', money: 1, rank: 0, hurt: 0, blurb: 'A normal season on tour.' },
  heavy: { label: 'Heavy', money: 1.25, rank: -5, hurt: 0.05, blurb: 'Every event you can get into. More money and points, more injuries and burnout.' },
}
/** Chess has no injuries: the cost of a packed calendar is less time to study and travel fatigue. */
export const CHESS_SCHEDULE_BLURB: Record<Schedule, string> = {
  light: 'Only the elite events. More time to prepare openings, so you improve a little faster, but fewer norms and less prize money.',
  normal: 'A normal season of opens and invitationals.',
  heavy: 'Every open and invitational you can fit in. More prize money and norm chances, but less time to study and more travel fatigue.',
}

export const MAJORS: Record<string, string[]> = {
  tennis: ['Australian Open', 'French Open', 'Wimbledon', 'US Open'],
  golf: ['Masters', 'PGA Championship', 'U.S. Open', 'Open Championship'],
  boxing: ['WBC', 'WBA', 'IBF', 'WBO'],
  mma: ['UFC title'],
  chess: ['World Championship'],
  f1: ['World Drivers’ Championship'],
}

/** What it costs to be a pro in an individual sport: coach, caddie or trainer, travel and a training camp. */
export function tourCosts(a: Athlete, prize: number) {
  if (a.stage !== 'pro') return 0
  switch (a.sport) {
    case 'tennis':
      return Math.round(150_000 + prize * 0.1)
    case 'golf':
      return Math.round(200_000 + prize * 0.1)
    case 'boxing':
      return Math.round(150_000 + prize * 0.12)
    case 'mma':
      return Math.round(60_000 + prize * 0.15)
    case 'chess':
      return 30_000
    default:
      return 0
  }
}

/** UFC pay: show money plus a win bonus, then flat purses and pay-per-view points for stars. */
const ufcPurse = (rank: number, title: boolean, fame: number) => (title ? 2_000_000 + fame * 80_000 : Math.round(Math.max(24_000, 600_000 / Math.max(1, rank) ** 0.7)))

export type Series = 'F4' | 'F3' | 'F2' | 'F1'
export const SERIES: Record<Series, { label: string; seat: number; next?: Series; blurb: string }> = {
  F4: { label: 'Formula 4', seat: 350_000, next: 'F3', blurb: 'First step out of karts.' },
  F3: { label: 'Formula 3', seat: 1_200_000, next: 'F2', blurb: 'Where F1 academies start signing drivers.' },
  F2: { label: 'Formula 2', seat: 2_500_000, next: 'F1', blurb: 'One step from F1. The champion usually gets a seat.' },
  F1: { label: 'Formula 1', seat: 0, blurb: 'Twenty seats in the world.' },
}
/** The real grid, roughly fastest first. */
const F1_TEAMS = ['McLaren', 'Mercedes', 'Ferrari', 'Red Bull Racing', 'Williams', 'Racing Bulls', 'Aston Martin', 'Haas', 'Audi', 'Alpine', 'Cadillac']

/** Sponsors pay for talented drivers; everyone else brings their own money. */
export const seatCost = (a: Athlete, series: Series) => Math.round((SERIES[series].seat * Math.max(0, Math.min(1, 1 - (a.skill - 55) / 35))) / 1000) * 1000

export function buySeat(s: GameState, series: Series): Outcome | null {
  const a = s.athlete
  if (!a || a.sport !== 'f1' || series === 'F1' || a.stage === 'retired' || s.character.age < 15) return null
  const cost = seatCost(a, series)
  if (s.money < cost) return null
  return {
    text: cost
      ? `You bought a ${SERIES[series].label} seat for ${fmtMoney(cost)}; sponsors covered the rest.`
      : `A junior team gave you a ${SERIES[series].label} seat for free. They think you're the real thing.`,
    tone: 'good',
    money: -cost,
    apply: (g) => {
      const x = g.athlete!
      x.series = series
      x.stage = 'amateur'
    },
  }
}

/** Buy your way onto the F1 grid: a backmarker team takes a driver who brings tens of millions. */
export const payDriverCost = (a: Athlete) => Math.round(Math.max(5_000_000, 30_000_000 - (a.skill - 60) * 1_000_000) / 1e6) * 1e6

export function payForF1(s: GameState, rng: Rng): Outcome | null {
  const a = s.athlete
  if (!a || a.sport !== 'f1' || a.series !== 'F2' || a.skill < 62) return null
  const cost = payDriverCost(a)
  if (s.money < cost) return null
  const team = rng.pick(F1_TEAMS.slice(6))
  return {
    text: `You brought ${fmtMoney(cost)} in sponsorship to ${team} and they gave you a race seat. The paddock calls you a pay driver; now you have to prove them wrong.`,
    tone: 'good',
    money: -cost,
    apply: (g) => {
      const x = g.athlete!
      x.series = 'F1'
      x.stage = 'pro'
      x.team = team
      x.contract = { salary: 1_000_000, yearsLeft: 1 }
    },
  }
}

export interface TourResult {
  prize: number
  note: string
  /** Awards beyond the title itself, and the season's numbers for career totals. */
  awards?: string[]
  stats?: string
  nums?: Record<string, number>
}

/** A pro year in an individual sport. Returns prize money (or F1 salary) and a summary line. */
export function tourYear(s: GameState, rng: Rng, a: Athlete, perf: number, soloRank: (skill: number, rng?: Rng) => number): TourResult {
  const sch = SCHEDULES[a.schedule ?? 'normal']
  const sport = a.sport
  if (sport === 'f1') return f1Year(s, rng, a, perf)
  if (sport === 'mma') return mmaYear(s, rng, a, perf)
  a.rank = Math.max(1, soloRank(a.skill, rng) + sch.rank)
  const base = sport === 'boxing' ? 25_000_000 : sport === 'chess' ? 1_500_000 : sport === 'golf' ? 20_000_000 : 18_000_000
  let prize = Math.round(((base / a.rank ** 0.9) * sch.money) / 1000) * 1000
  const won: string[] = []
  if (sport === 'boxing') {
    const fights = rng.int(2, 4) + (a.schedule === 'heavy' ? 1 : 0) - (a.schedule === 'light' ? 1 : 0)
    const wins = Array.from({ length: fights }).filter(() => rng.chance(Math.min(0.95, 0.3 + (perf - 50) / 60))).length
    a.record = { wins: (a.record?.wins ?? 0) + wins, losses: (a.record?.losses ?? 0) + fights - wins }
    s.stats.health = clamp(s.stats.health - (fights - wins) * 3)
    // Belts: top contenders get title fights.
    a.belts = (a.belts ?? []).filter(() => rng.chance(0.75 + (perf - 80) / 100))
    for (const b of MAJORS.boxing)
      if (!a.belts.includes(b) && a.rank <= 5 && rng.chance((6 - a.rank) / 14)) {
        a.belts.push(b)
        won.push(`the ${b} belt`)
      }
    if (a.belts.length) prize += a.belts.length * 5_000_000 + s.renown.fame * 100_000
    return {
      prize,
      note: `Went ${wins}-${fights - wins} (${a.record.wins}-${a.record.losses} career), ranked #${a.rank}.${won.length ? ` Won ${won.join(' and ')}!` : ''}${a.belts.length ? ` Holding: ${a.belts.join(', ')}.` : ''}`,
    }
  }
  if (sport === 'chess') {
    // Rank on the FIDE classical list; titles are decided over the board in the sports world.
    const r = a.cw ? myRatings(a.cw) : ratingsOf(a.skill, a.chess)
    // Your place on the live rating list when there is one (the same list the Candidates uses).
    const list = s.sportsWorld?.chessList
    a.rank = list ? liveRank(list, r.classical) : worldRank(r.classical)
    // With a day job you only play the events you can fit around work.
    const student = s.education.stage === 'university'
    const work = s.job ? 0.4 : student ? 0.6 : sch.money
    prize = Math.round(((1_500_000 / a.rank ** 0.9) * work) / 1000) * 1000
    return {
      prize,
      note: `World #${a.rank.toLocaleString('en-US')} · Classical ${r.classical}, Rapid ${r.rapid}, Blitz ${r.blitz}.${s.job ? ' Played around your day job.' : student ? ' Played around your classes.' : ''}${a.rank <= 8 ? ' In the running for the Candidates.' : ''}`,
    }
  }
  for (const m of MAJORS[sport] ?? []) if (a.rank <= 20 && rng.chance(Math.max(0, (21 - a.rank) / 90) * (a.schedule === 'light' ? 1.1 : 1))) won.push(m)
  prize += won.length * (sport === 'golf' ? 4_000_000 : 3_500_000)
  return { prize, note: `Ranked #${a.rank}.${won.length ? ` Won the ${won.join(' and the ')}!` : ''}` }
}

function f1Year(s: GameState, rng: Rng, a: Athlete, perf: number): TourResult {
  const series = a.series ?? 'F4'
  if (a.team === 'Sauber') a.team = 'Audi'
  // Your car matters as much as you do.
  // Driving for your own team: its car is what it is.
  const own = s.businesses.find((b) => b.f1 && b.f1.drivers.some((d) => d.you))
  const car = series === 'F1' ? (own ? own.f1!.car : F1_TEAMS.indexOf(a.team ?? '') >= 0 ? 95 - F1_TEAMS.indexOf(a.team ?? '') * 4 : 60) : 70
  const score = perf * 0.6 + car * 0.4 + rng.int(-6, 6)
  const place = Math.max(1, Math.min(20, Math.round((95 - score) / 2.2)))
  const wins = Math.max(0, Math.round((12 - place * 1.5) * rng.float(0.5, 1.2)))
  // In F1 the real season decides it: your place in the Drivers' standings, race by race.
  const table = series === 'F1' && s.f1World?.year === s.character.birthYear + s.character.age ? s.f1World.driverStandings : undefined
  const mine = table ? table.findIndex((d) => d.you) : -1
  const real = mine >= 0 ? table![mine] : undefined
  a.rank = real ? mine + 1 : place
  if (series !== 'F1') {
    let note = `Finished ${ordinal(place)} in ${SERIES[series].label}${wins ? ` with ${wins} wins` : ''}.`
    if (place <= 3 && SERIES[series].next) {
      const next = SERIES[series].next!
      if (next === 'F1' && place === 1 && rng.chance(0.6)) {
        const team = rng.pick(F1_TEAMS.slice(3))
        a.series = 'F1'
        a.stage = 'pro'
        a.team = team
        a.contract = { salary: 1_000_000, yearsLeft: 2 }
        note += ` ${team} signed you to race in Formula 1!`
        mail(s, team, 'Race seat', `We'd like you in our car next season. Welcome to Formula 1.`, 'good')
      } else if (next !== 'F1') {
        a.series = next
        note += ` A ${SERIES[next].label} team offered you a seat.`
      } else note += ' The F1 teams are watching, but nobody has a seat for you yet.'
    }
    const races = series === 'F2' ? 14 : series === 'F3' ? 10 : 7
    const podiums = Math.min(races, wins + Math.max(0, Math.round((6 - place) * rng.float(0.6, 1.2))))
    return {
      prize: 0,
      note,
      // Feeder series crown their own champions, and the FIA gives F2 and F3 rookies their own nods.
      awards: place === 1 ? [`${SERIES[series].label} Champion`] : [],
      stats: `${wins} wins, ${podiums} podiums in ${races} rounds`,
      nums: { races, wins, podiums, poles: 0, points: 0 },
    }
  }
  const champ = real ? mine === 0 : place === 1 && rng.chance(0.55)
  if (champ) {
    a.titles += 1
    s.renown.fame = clamp(s.renown.fame + 6)
  }
  // Top drivers get poached by top teams.
  if (!own && a.rank <= 4 && F1_TEAMS.indexOf(a.team ?? '') > 2 && rng.chance(0.4)) {
    const to = rng.pick(F1_TEAMS.slice(0, 3))
    addLog(s, `${to} poached you for next season.`, 'good')
    a.team = to
  }
  const salary = Math.round(Math.max(1_000_000, (a.skill - 60) ** 2 * 60_000) * (agentOf(a)?.deal ?? 1))
  a.contract = { salary, yearsLeft: 1 }
  const w = real ? real.wins : wins
  const team = own ? own.f1!.baseName : a.team
  // The season in numbers: 24 Grands Prix.
  const races = 24
  const podiums = Math.min(races, real ? real.podiums : w + Math.max(0, Math.round((8 - a.rank) * rng.float(0.8, 1.5))))
  const poles = Math.min(races, Math.max(0, Math.round(w * rng.float(0.6, 1.3) + (car >= 87 && a.rank <= 3 ? rng.int(0, 3) : 0))))
  const points = real ? real.points : Math.max(0, Math.round(440 - a.rank * 22 + rng.int(-20, 20)))
  const firstF1 = !(a.proHistory ?? []).some((h) => /Formula 1|championship for/.test(h.finish) && !/Formula [234] /.test(h.finish))
  // The FIA's year-end awards, voted or counted the way the real ones are.
  const awards: string[] = []
  if (poles >= 5 && a.rank <= 3 && rng.chance(0.55)) awards.push('Pirelli Pole Position Award')
  if (firstF1 && a.rank <= 14 && rng.chance(0.6)) awards.push('FIA Rookie of the Year')
  if (s.renown.fame >= 60 && a.rank <= 6 && rng.chance(0.25)) awards.push('FIA Driver of the Year')
  if (s.renown.fame >= 40 && rng.chance(0.12)) awards.push('FIA Personality of the Year')
  if (rng.chance(0.06)) awards.push('FIA Action of the Year')
  if (a.rank <= 10 && car < 85 && perf >= 80 && rng.chance(0.15)) awards.push('Lorenzo Bandini Trophy')
  return {
    prize: salary,
    note: `Finished ${ordinal(a.rank)} in the championship for ${team}${w ? ` with ${w} win${w > 1 ? 's' : ''}` : ''}${real ? ` and ${real.points} points` : ''}.${champ ? ' World Champion!' : ''}`,
    awards,
    stats: `${w} wins, ${podiums} podiums, ${poles} poles, ${points} pts`,
    nums: { races, wins: w, podiums, poles, points },
  }
}

function mmaYear(s: GameState, rng: Rng, a: Athlete, perf: number): TourResult {
  const ufc = a.stage === 'pro'
  const fights = rng.int(2, 3) + (a.schedule === 'heavy' ? 1 : 0) - (a.schedule === 'light' ? 1 : 0)
  let prize = 0
  let wins = 0
  let titleNote = ''
  for (let i = 0; i < fights; i++) {
    const titleFight = ufc && (a.rank ?? 99) <= 3 && !a.belts?.length && rng.chance(0.5)
    const defend = ufc && !!a.belts?.length
    const win = rng.chance(Math.min(0.92, 0.3 + (perf - 50) / 55 - (titleFight || defend ? 0.1 : 0)))
    prize += ufc ? ufcPurse(a.rank ?? 15, titleFight || defend, s.renown.fame) * (win ? 2 : 1) : win ? 6_000 : 3_000
    if (win) {
      wins += 1
      if (titleFight) {
        a.belts = ['UFC title']
        a.titles += 1
        s.renown.fame = clamp(s.renown.fame + 6)
        titleNote = ' You won the UFC title!'
      } else if (defend) titleNote = ' You defended your belt.'
    } else {
      if (defend) {
        a.belts = []
        titleNote = ' You lost your belt.'
      }
      s.stats.health = clamp(s.stats.health - 5)
    }
  }
  a.record = { wins: (a.record?.wins ?? 0) + wins, losses: (a.record?.losses ?? 0) + fights - wins }
  a.rank = Math.max(1, Math.round((a.rank ?? 30) - (wins * 2 - (fights - wins) * 3) * (ufc ? 1.5 : 1) + rng.int(-2, 2)))
  // A good regional record gets a call from the UFC.
  if (!ufc && a.record.wins >= 6 && a.record.wins / Math.max(1, a.record.losses) >= 2.5 && a.skill >= 62 && rng.chance(0.5)) {
    a.stage = 'pro'
    a.rank = 15
    a.team = 'UFC'
    titleNote += ' The UFC signed you!'
    mail(s, 'UFC', 'Contract', 'Dana wants you on the next card. Welcome to the UFC.', 'good')
  }
  return { prize, note: `Went ${wins}-${fights - wins} (${a.record.wins}-${a.record.losses}).${ufc ? ` Ranked #${a.rank}.` : ' Regional cards.'}${titleNote}` }
}

const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`

export function setSchedule(s: GameState, schedule: Schedule): Outcome | null {
  const a = s.athlete
  if (!a || !SCHEDULES[schedule]) return null
  return { text: '', apply: (g) => void (g.athlete!.schedule = schedule) }
}

// ---------- Life after ----------

const NETWORKS: Record<string, string[]> = {
  football: ['Fox Sports', 'CBS Sports', 'ESPN', 'NBC Sports', 'Amazon Prime Video'],
  basketball: ['TNT', 'ESPN', 'NBC Sports', 'Amazon Prime Video'],
  baseball: ['Fox Sports', 'ESPN', 'MLB Network', 'TBS'],
  hockey: ['ESPN', 'TNT', 'Sportsnet'],
  soccer: ['Sky Sports', 'NBC Sports', 'Fox Sports', 'TNT Sports'],
  tennis: ['Tennis Channel', 'ESPN', 'Eurosport'],
  golf: ['Golf Channel', 'CBS Sports', 'NBC Sports'],
  boxing: ['DAZN', 'ESPN', 'Showtime'],
  mma: ['ESPN', 'UFC Fight Pass'],
  f1: ['Sky Sports F1', 'ESPN'],
  chess: ['Chess.com', 'Twitch'],
}

export interface BroadcastOffer {
  network: string
  salary: number
}

export function broadcastOffers(s: GameState, a: Athlete): BroadcastOffer[] {
  const fame = s.renown.fame
  if (fame < 25 && a.allStars < 2 && a.titles < 2) return []
  const list = NETWORKS[a.sport] ?? NETWORKS.football
  const top = Math.round(Math.max(300_000, (fame / 10) ** 3 * 25_000 + a.titles * 300_000 + a.mvps * 1_000_000) * (a.sport === 'football' ? 1.6 : 1))
  return list.slice(0, fame >= 60 ? 3 : 2).map((network, i) => ({ network, salary: Math.round((top * (1 - i * 0.2)) / 10_000) * 10_000 }))
}

export function takeBroadcast(s: GameState, network: string | null): Outcome | null {
  const a = s.athlete
  if (!a || a.stage !== 'retired') return null
  if (!network) return a.broadcast ? { text: `You left ${a.broadcast.network}.`, tone: 'neutral', apply: (g) => void delete g.athlete!.broadcast } : null
  const o = broadcastOffers(s, a).find((x) => x.network === network)
  if (!o) return null
  return {
    text: `You joined ${o.network} as an analyst for ${fmtMoney(o.salary)} a year. Turns out you're good on camera.`,
    tone: 'good',
    stats: { happiness: 5 },
    apply: (g) => void (g.athlete!.broadcast = { network: o.network, salary: o.salary }),
  }
}

// ---------- Actions ----------

export type ProAction =
  | { type: 'pro_agent'; tier: AgentTier }
  | { type: 'pro_sign'; i: number }
  | { type: 'pro_holdout' }
  | { type: 'pro_trade' }
  | { type: 'pro_deal'; i: number }
  | { type: 'pro_drop_deal'; brand: string }
  | { type: 'pro_schedule'; schedule: Schedule }
  | { type: 'pro_seat'; series: Series }
  | { type: 'pro_pay_f1' }
  | { type: 'pro_broadcast'; network: string | null }

export const PRO_TYPES = ['pro_agent', 'pro_sign', 'pro_holdout', 'pro_trade', 'pro_deal', 'pro_drop_deal', 'pro_schedule', 'pro_seat', 'pro_pay_f1', 'pro_broadcast']

export const proKey = (a: ProAction): string | null => (a.type === 'pro_holdout' || a.type === 'pro_trade' || a.type === 'pro_seat' ? a.type : null)

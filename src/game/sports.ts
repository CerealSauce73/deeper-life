import { venueYear } from './stadiums'
import { coachEdge, coachYear } from './hiring'
import { chiefSkill, counterPrice, haggleOdds } from './chief'
import { CITIES, CITY_IDS } from './places'
import { CHAMPIONSHIP, LEAGUE_ONE, MLB, NBA, NFL, NHL, PREMIER_LEAGUE, type TeamRow } from './teamsData'
import type { GameEvent } from './events'
import { WORLD, worldRng, type Rng } from './rng'
import type { GameState, Outcome } from './types'
import { addLog, aOrAn, annuityPayment, clamp, fmtMoney, newId } from './util'
import { bankLimit, bankLoan, bankProblem, bankRate } from './credit'
import { liquidValue } from './legacy'
import { netWorth } from './money'
import { playerSeasons } from './leaguestats'
import { budgetOf, initFrontOffice, foEdge, foMoney, foOffseason, foPreseason, payrollOf, type FrontOffice } from './frontoffice'
import { ownerOf, ownerPull } from './teamOwners'

// ---------- Types ----------

export type Sport = 'football' | 'basketball' | 'baseball' | 'hockey' | 'soccer'
export type Payroll = 'cheap' | 'average' | 'contender' | 'all_in'
export type Tickets = 'low' | 'normal' | 'high'
export type StadiumPlan = 'renovate' | 'new'

export interface Team {
  id: string
  name: string
  /** Home city. Missing on teams from older saves. */
  city?: string
  sport: Sport
  /** Soccer only: 1 is the top division. Promotion and relegation move clubs between them. */
  division: number
  value: number
  boughtFor: number
  since: number
  /** 0-100: how good the players are. */
  roster: number
  payroll: Payroll
  coach: {
    name: string
    skill: number
    salary: number
    /** Coaching style and contract, for coaches hired from the candidate list. See hiring.ts. */
    style?: import('./hiring').CoachStyle
    years?: number
    /** Record under you. */
    wins?: number
    losses?: number
    titles?: number
  }
  /** 0-100: how many people care. */
  fans: number
  tickets: Tickets
  stadium: {
    name: string
    quality: number
    build?: { yearsLeft: number; cost: number; cityPaid: number }
  }
  titles: number
  /** Last season. */
  season: {
    wins: number
    losses: number
    place: number
    playoffs: boolean
    champion: boolean
    note?: string
  } | null
  lastYear: { revenue: number; costs: number; profit: number }
  /** A star you signed this year, by name. */
  stars: string[]
  /** The real team this is (see REAL_TEAMS). Missing on made-up teams from older saves. */
  realId?: string
  /** Owned through your sports group (a holding company). */
  held?: boolean
  /** Your share of the team, 0-1. Missing means you own all of it. */
  stake?: number
  /** Whether you're the controlling owner who runs the team. Missing means yes. */
  control?: boolean
  /** The front office: players, contracts, the draft and the business side. Teams you run get one. */
  fo?: FrontOffice
}

export interface TeamListing {
  id: string
  name: string
  city?: string
  sport: Sport
  division: number
  price: number
  roster: number
  fans: number
}

/** A stake the owners of a real team will sell this year. */
export interface StakeOffer {
  stake: number
  /** The controlling owner is selling: buy the whole block and you run the team. */
  control: boolean
}

export interface MarketEntry {
  value: number
  roster: number
  offer: StakeOffer | null
  /** A price the owners agreed to privately, in place of the going rate. */
  price?: number
  /** How the private talks stand: they said yes, or they countered. */
  deal?: 'agreed' | 'counter'
  /** You already pushed back on their counter this year. */
  haggled?: boolean
}

export interface Sports {
  teams: Team[]
  /** Made-up teams for sale in older saves. No longer filled. */
  listings: TeamListing[]
  /** This year's stakes for sale in real teams, by team id. */
  market?: Record<string, MarketEntry>
  marketYear?: number
  /** The year your people last approached each team's owners, by team id. */
  approached?: Record<string, number>
  /** Who controls each real team you don't run: one of the world's billionaires, by team id. */
  owners?: Record<string, TeamOwner>
  /** How well you know the old sports families, by team id (the name tells you which head of the family). */
  ownerTies?: Record<string, { name: string; closeness: number }>
}

export interface TeamOwner {
  personId: string
  companyId: string
  /** The year they took over. */
  since: number
}

// ---------- Catalog ----------

interface LeagueDef {
  name: string
  teams: number
  games: number
  /** Yearly TV money each team gets. */
  tv: number
  /** Ticket money with a full, average stadium and average fans. */
  gate: number
  merch: number
  /** Average payroll in the league. */
  payroll: number
  price: [number, number]
  coach: number
  stadium: number
  venue: string
}

export const SPORT_NAMES: Record<Sport, string> = {
  football: 'Football',
  basketball: 'Basketball',
  baseball: 'Baseball',
  hockey: 'Hockey',
  soccer: 'Soccer',
}

/** Soccer has three divisions, keyed soccer1-soccer3; the other sports have one league. */
export const LEAGUES: Record<string, LeagueDef> = {
  football: {
    name: 'NFL',
    teams: 32,
    games: 17,
    tv: 280_000_000,
    gate: 160_000_000,
    merch: 60_000_000,
    payroll: 250_000_000,
    price: [3e9, 7e9],
    coach: 12_000_000,
    stadium: 2_000_000_000,
    venue: 'Field',
  },
  basketball: {
    name: 'NBA',
    teams: 30,
    games: 82,
    tv: 150_000_000,
    gate: 120_000_000,
    merch: 50_000_000,
    payroll: 160_000_000,
    price: [2.5e9, 6e9],
    coach: 8_000_000,
    stadium: 1_200_000_000,
    venue: 'Arena',
  },
  baseball: {
    name: 'MLB',
    teams: 30,
    games: 162,
    tv: 90_000_000,
    gate: 140_000_000,
    merch: 40_000_000,
    payroll: 170_000_000,
    price: [1.5e9, 4e9],
    coach: 5_000_000,
    stadium: 1_300_000_000,
    venue: 'Park',
  },
  hockey: {
    name: 'NHL',
    teams: 32,
    games: 82,
    tv: 40_000_000,
    gate: 80_000_000,
    merch: 20_000_000,
    payroll: 85_000_000,
    price: [7e8, 1.6e9],
    coach: 4_000_000,
    stadium: 800_000_000,
    venue: 'Center',
  },
  soccer1: {
    name: 'Premier League',
    teams: 20,
    games: 38,
    tv: 150_000_000,
    gate: 110_000_000,
    merch: 70_000_000,
    payroll: 180_000_000,
    price: [6e8, 4e9],
    coach: 10_000_000,
    stadium: 900_000_000,
    venue: 'Stadium',
  },
  soccer2: {
    name: 'EFL Championship',
    teams: 24,
    games: 46,
    tv: 12_000_000,
    gate: 15_000_000,
    merch: 4_000_000,
    payroll: 25_000_000,
    price: [6e7, 2e8],
    coach: 1_000_000,
    stadium: 120_000_000,
    venue: 'Ground',
  },
  soccer3: {
    name: 'EFL League One',
    teams: 24,
    games: 46,
    tv: 2_000_000,
    gate: 4_000_000,
    merch: 1_000_000,
    payroll: 6_000_000,
    price: [1.5e7, 4.5e7],
    coach: 250_000,
    stadium: 25_000_000,
    venue: 'Ground',
  },
}
export const leagueOf = (t: { sport: Sport; division: number }) => LEAGUES[t.sport === 'soccer' ? `soccer${t.division}` : t.sport]

export const PAYROLLS: Record<Payroll, { label: string; mult: number; blurb: string }> = {
  cheap: {
    label: 'Cheap',
    mult: 0.7,
    blurb: 'Sell your best players. Profits now, losing later.',
  },
  average: {
    label: 'League average',
    mult: 1,
    blurb: 'Keep up with everyone else.',
  },
  contender: {
    label: 'Contender',
    mult: 1.25,
    blurb: 'Pay for the players who win titles.',
  },
  all_in: {
    label: 'All in',
    mult: 1.6,
    blurb: 'Spend whatever it takes. The league charges a luxury tax on the excess.',
  },
}
export const TICKETS: Record<Tickets, { label: string; gate: number; fans: number }> = {
  low: { label: 'Cheap seats', gate: 0.8, fans: 3 },
  normal: { label: 'Normal', gate: 1, fans: 0 },
  high: { label: 'Premium', gate: 1.25, fans: -3 },
}

/** Big leagues play in big US cities; lower soccer divisions in smaller ones too. */
const teamCities = (division: number) => CITY_IDS.map((id) => CITIES[id]).filter((c) => c.country === 'us' && (c.size === 'metro' || (division > 1 && c.size === 'city')))
const COACHES = ['Mike Brennan', 'Sofia Ruiz', 'Dale Hart', 'Ken Watanabe', 'Andre Fields', 'Pep Lorca', 'Bill Shaw', 'Tara Quinn']
/** A real top-division team, for players who sign with clubs you don't own. */
export function randomTeamName(rng: Rng, sport: Sport): { name: string; city?: string } {
  const t = rng.pick(REAL_TEAMS.filter((x) => x.sport === sport && x.division === 1))
  return { name: t.name, city: t.city }
}
const STARS = ['Marcus Bell', 'Diego Santos', 'Jalen Price', 'Luka Petrov', 'Kai Nakamura', 'Tyrell Moss', 'Andrés Vega', 'Noah Lindgren', 'Zion Carter']

// ---------- State ----------

export const newSports = (): Sports => ({ teams: [], listings: [] })
/** Older saves have no sports yet. */
export const sportsOf = (s: GameState): Sports => s.sports ?? newSports()
const ensure = (g: GameState) => (g.sports ??= newSports())
const team = (g: GameState, id: string) => ensure(g).teams.find((t) => t.id === id)

export const teamsValue = (s: GameState) => sportsOf(s).teams.reduce((sum, t) => sum + ownValue(t), 0)
export const payrollCost = (t: Team) => {
  if (t.fo) return payrollOf(t.fo, t)
  const base = leagueOf(t).payroll * PAYROLLS[t.payroll].mult
  const over = Math.max(0, base - leagueOf(t).payroll * 1.25)
  return Math.round(base + over * 0.5)
}
export const STAR_COST = 0.2
/** Signing bonus for a star: a share of the league's average payroll. Partners chip in their share of every big spend. */
export const starCost = (t: Team) => Math.round(leagueOf(t).payroll * STAR_COST * shareOf(t))
export const stadiumCost = (t: Team, plan: StadiumPlan) => Math.round(leagueOf(t).stadium * (plan === 'new' ? 1 : 0.3))
export const coachCost = (t: Team) => Math.round(leagueOf(t).coach * 0.5 * shareOf(t))

// ---------- Real teams ----------

export interface RealTeam {
  id: string
  name: string
  city?: string
  sport: Sport
  division: number
  /** Rough 2025 value of the whole team. */
  value: number
}

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
const findCity = (name: string, soccer: boolean) => {
  if (!name) return undefined
  const ids = CITY_IDS.filter((id) => CITIES[id].name === name)
  return ids.find((id) => CITIES[id].country === (soccer ? 'gb' : 'us')) ?? ids.find((id) => CITIES[id].country !== 'gb' || soccer) ?? undefined
}
const rows = (sport: Sport, division: number, list: TeamRow[]): RealTeam[] =>
  list.map(([name, city, m]) => ({
    id: slug(name),
    name,
    city: findCity(city, sport === 'soccer'),
    sport,
    division,
    value: m * 1e6,
  }))

/** Every team in the leagues the game models, biggest first within each league. */
export const REAL_TEAMS: RealTeam[] = [
  ...rows('football', 1, NFL),
  ...rows('basketball', 1, NBA),
  ...rows('baseball', 1, MLB),
  ...rows('hockey', 1, NHL),
  ...rows('soccer', 1, PREMIER_LEAGUE),
  ...rows('soccer', 2, CHAMPIONSHIP),
  ...rows('soccer', 3, LEAGUE_ONE),
].map((t, i, all) => (all.findIndex((x) => x.id === t.id) === i ? t : { ...t, id: `${t.id}-${t.sport}` }))
export const REAL_BY_ID: Record<string, RealTeam> = Object.fromEntries(REAL_TEAMS.map((t) => [t.id, t]))

/** Owned by its fans: there is no stake to buy. */
export const FAN_OWNED = new Set(['green-bay-packers'])

export interface OwnershipRules {
  /** The least the controlling owner may hold. */
  controlMin: number
  /** The smallest stake a partner may buy. */
  minStake: number
  /** Most a partner may hold without buying control. */
  partnerMax: number
  /** Only one team in the league, even as a partner. */
  oneTeam: boolean
  rule: string
}

/** Simplified versions of each league's real ownership rules. */
export const RULES: Record<Sport, OwnershipRules> = {
  football: {
    controlMin: 0.3,
    minStake: 0.01,
    partnerMax: 0.49,
    oneTeam: true,
    rule: 'The NFL requires the controlling owner to hold at least 30%. You can own part of only one NFL team, and the league must approve every buyer.',
  },
  basketball: {
    controlMin: 0.15,
    minStake: 0.01,
    partnerMax: 0.49,
    oneTeam: true,
    rule: 'The NBA requires the governor (controlling owner) to hold at least 15%. You can own part of only one NBA team.',
  },
  baseball: {
    controlMin: 0.15,
    minStake: 0.01,
    partnerMax: 0.49,
    oneTeam: true,
    rule: 'MLB requires the control person to hold at least 15%. You can own part of only one MLB team.',
  },
  hockey: {
    controlMin: 0.15,
    minStake: 0.01,
    partnerMax: 0.49,
    oneTeam: true,
    rule: 'The NHL requires the controlling owner to hold a meaningful stake (15% here). You can own part of only one NHL team.',
  },
  soccer: {
    controlMin: 0.5,
    minStake: 0.01,
    partnerMax: 0.49,
    oneTeam: false,
    rule: 'English clubs can be bought outright after the owners and directors test. You can control only one club per division, and you can hold at most 10% of a second club in the same division.',
  },
}

/** Partners sell below their share of the team's value; a controlling block sells at full value. */
export const PARTNER_DISCOUNT = 0.85
/** Yearly growth on top of the 2025 values. The game has no inflation, so this is real growth only. */
const GROWTH: Record<string, number> = { football: 0.015, basketball: 0.015, baseball: 0.01, hockey: 0.01, soccer1: 0.01, soccer2: 0.005, soccer3: 0.005 }
const growthOf = (t: { sport: Sport; division: number }) => GROWTH[t.sport === 'soccer' ? `soccer${t.division}` : t.sport]

export const shareOf = (t: Team) => t.stake ?? 1
/** The NFL bars corporate owners (the Packers are a fan-owned exception); other leagues allow a company to own a team. */
export const corpAllowed = (t: { sport: Sport }) => t.sport !== 'football'
export const runs = (t: Team) => t.control !== false
/** What your stake is worth if you sold it today. */
export const ownValue = (t: Team) => Math.round(t.value * shareOf(t) * (runs(t) ? 1 : PARTNER_DISCOUNT))
export const offerPrice = (value: number, stake: number, control: boolean) => Math.round(value * stake * (control ? 1 : PARTNER_DISCOUNT))
export const yearOf = (s: GameState) => s.character.birthYear + s.character.age
export const ownedReal = (s: GameState, id: string) => sportsOf(s).teams.find((t) => t.realId === id)

const CONTROL_US = [1, 1, 1, 0.8, 0.6, 0.51, 0.35]
const CONTROL_SOCCER = [1, 1, 1, 0.9, 0.75, 0.6, 0.51]
const PARTNER = [0.01, 0.02, 0.03, 0.05, 0.05, 0.1, 0.1, 0.15, 0.2, 0.25]

/** Values, rosters and stakes for sale in every real team this year. The same on every replay of a year. */
function makeMarket(s: GameState): Record<string, MarketEntry> {
  const rng = worldRng(s, WORLD.teams)
  const years = Math.max(0, yearOf(s) - 2025)
  const out: Record<string, MarketEntry> = {}
  for (const r of REAL_TEAMS) {
    const mine = ownedReal(s, r.id)
    const noise = rng.float(0.94, 1.06)
    const roll = rng.next()
    const pick = rng.next()
    const roster = rng.int(40, 85)
    const value = mine ? mine.value : Math.round((r.value * (1 + growthOf(r)) ** years * noise) / 1e6) * 1e6
    const rule = RULES[r.sport]
    const have = mine ? shareOf(mine) : 0
    let offer: StakeOffer | null = null
    if (FAN_OWNED.has(r.id)) offer = null
    else if (mine && runs(mine)) {
      // Your partners sell out to you now and then.
      const left = 1 - have
      if (left > 0.001 && roll < 0.35)
        offer = {
          stake: Math.min(left, PARTNER[Math.floor(pick * PARTNER.length)]),
          control: false,
        }
    } else {
      const controlChance = r.sport === 'soccer' ? (r.division === 1 ? 0.06 : 0.1) : 0.04
      if (roll < controlChance) {
        const list = r.sport === 'soccer' ? CONTROL_SOCCER : CONTROL_US
        const block = Math.max(rule.controlMin, list[Math.floor(pick * list.length)])
        offer = { stake: Math.min(block, 1 - have), control: true }
      } else if (roll < controlChance + 0.5) {
        const stake = Math.min(PARTNER[Math.floor(pick * PARTNER.length)], rule.partnerMax - have)
        if (stake >= rule.minStake) offer = { stake, control: false }
      }
    }
    if (offer) offer.stake = Math.round(offer.stake * 1000) / 1000
    out[r.id] = { value, roster, offer }
  }
  return out
}

/** This year's market, made fresh at each birthday. */
export function marketOf(s: GameState): Record<string, MarketEntry> {
  const sp = sportsOf(s)
  return sp.market && sp.marketYear === yearOf(s) ? sp.market : makeMarket(s)
}

export function refreshTeams(s: GameState) {
  const sp = ensure(s)
  sp.listings = []
  sp.market = makeMarket(s)
  sp.marketYear = yearOf(s)
}

// ---------- Actions ----------

/** Why you can't buy this stake, or null if you can. */
// ---------- Paying for a team ----------

/** Debt a league lets the team itself carry for a new controlling owner. Soccer has no such cap; banks lend about half. */
export const LEAGUE_DEBT: Record<Sport, number> = { football: 1_250_000_000, basketball: 275_000_000, baseball: 250_000_000, hockey: 250_000_000, soccer: 0.5 }
export const TEAM_LOAN = { spread: 0.02, years: 20 }

/** The most a team acquisition loan can cover. Only a controlling owner can put debt on the team. */
export function leagueDebt(id: string, price: number, control: boolean) {
  const r = REAL_BY_ID[id]
  if (!r || !control) return 0
  const cap = LEAGUE_DEBT[r.sport]
  return Math.round(cap < 1 ? price * cap : Math.min(cap, price * 0.5))
}

/** What sellers count as proof you can close: cash, investments you could sell or borrow against, and the debt the league allows. */
export function proofOfFunds(s: GameState, id: string, price: number, control: boolean) {
  const cash = Math.max(0, s.money)
  const investments = Math.max(0, liquidValue(s) - s.money)
  const debt = leagueDebt(id, price, control)
  return { cash, investments, debt, total: cash + investments + debt }
}

/** Unused room on your private bank line. */
export const bankRoom = (s: GameState) => (bankProblem(s, netWorth(s)) ? 0 : Math.max(0, bankLimit(s) - (bankLoan(s)?.balance ?? 0)))

/** How you'd pay at closing: cash first, then a team loan, then your private bank line. */
export function closingPlan(s: GameState, id: string, price: number, control: boolean) {
  const cash = Math.min(Math.max(0, s.money), price)
  const teamLoan = Math.min(leagueDebt(id, price, control), price - cash)
  const bank = Math.min(bankRoom(s), price - cash - teamLoan)
  return { cash, teamLoan, bank, short: Math.max(0, price - cash - teamLoan - bank) }
}

export const fundsText = (f: ReturnType<typeof proofOfFunds>) =>
  `${fmtMoney(f.cash)} cash + ${fmtMoney(f.investments)} in investments${f.debt ? ` + ${fmtMoney(f.debt)} the league lets the team borrow` : ''}`

export function stakeProblem(s: GameState, id: string, stake: number): string | null {
  const r = REAL_BY_ID[id]
  if (!r) return 'No such team.'
  if (FAN_OWNED.has(id)) return 'Owned by its fans. It can never be bought.'
  if (s.character.age < 21) return 'Must be 21+.'
  const e = marketOf(s)[id]
  const o = e?.offer
  if (!o) return 'Nobody is selling a stake this year.'
  const rule = RULES[r.sport]
  if (o.control ? Math.abs(stake - o.stake) > 0.0005 : stake < rule.minStake - 1e-9 || stake > o.stake + 1e-9) return 'That stake is not for sale.'
  const mine = ownedReal(s, id)
  const others = sportsOf(s).teams.filter((t) => t !== mine && t.sport === r.sport)
  if (rule.oneTeam && others.length) return `You already own part of the ${others[0].name}. The league allows a stake in only one team.`
  if (r.sport === 'soccer') {
    const division = mine?.division ?? r.division
    const rival = others.find((t) => t.division === division && (runs(t) || shareOf(t) > 0.1))
    const after = (mine ? shareOf(mine) : 0) + stake
    if (rival && (o.control || after > 0.1)) return `You have a big stake in the ${rival.name}, in the same division. You can hold at most 10% of a second club.`
  }
  if (e.price && Math.abs(stake - o.stake) > 0.0005) return 'You agreed on the whole stake.'
  const price = e.price ?? offerPrice(e.value, stake, o.control)
  const plan = closingPlan(s, id, price, o.control)
  if (plan.short)
    return `Needs ${fmtMoney(price)}. Cash, ${o.control ? 'a team loan ' : ''}and your private bank line cover ${fmtMoney(price - plan.short)}. Sell ${fmtMoney(plan.short)} of investments or other assets to close.`
  return null
}

export function buyStake(s: GameState, rng: Rng, id: string, stake: number): Outcome | null {
  if (stakeProblem(s, id, stake)) return null
  const r = REAL_BY_ID[id]
  const e = marketOf(s)[id]
  const o = e.offer!
  const price = e.price ?? offerPrice(e.value, stake, o.control)
  const plan = closingPlan(s, id, price, o.control)
  const rate = bankRate(s)
  const financed =
    plan.teamLoan || plan.bank
      ? ` You paid ${fmtMoney(plan.cash)} in cash${plan.teamLoan ? `, put a ${fmtMoney(plan.teamLoan)} acquisition loan on the team` : ''}${plan.bank ? `${plan.teamLoan ? ' and' : ','} drew ${fmtMoney(plan.bank)} from your private bank line` : ''}.`
      : ''
  const lg = leagueOf(r)
  const mine = ownedReal(s, id)
  const pctText = `${Math.round(stake * 1000) / 10}%`
  const takesOver = o.control && !(mine && runs(mine))
  return {
    text:
      (takesOver
        ? `The league approved you. You bought a controlling ${pctText} of the ${r.name} for ${fmtMoney(price)}. You run the team now!`
        : mine
          ? `You bought another ${pctText} of the ${r.name} for ${fmtMoney(price)}.`
          : `You bought ${pctText} of the ${r.name} for ${fmtMoney(price)}. You're a limited partner: a seat in the owner's box, a share of the profits, no say in running the team.`) + financed,
    tone: 'good',
    money: -price + plan.teamLoan + plan.bank,
    stats: { happiness: takesOver ? 15 : 5 },
    apply: (g) => {
      const sp = ensure(g)
      sp.market = { ...marketOf(g) }
      sp.marketYear = yearOf(g)
      const left = o.control ? 0 : Math.round((o.stake - stake) * 1000) / 1000
      sp.market[id] = {
        value: e.value,
        roster: e.roster,
        offer: left >= RULES[r.sport].minStake && !e.price ? { stake: left, control: false } : null,
      }
      const t = sp.teams.find((x) => x.realId === id)
      if (t) {
        t.stake = Math.min(1, Math.round((shareOf(t) + stake) * 1000) / 1000)
        t.boughtFor += price
        if (o.control) t.control = true
      } else {
        sp.teams.push({
          id: newId(g, 'team'),
          name: r.name,
          city: r.city,
          sport: r.sport,
          division: r.division,
          value: e.value,
          boughtFor: price,
          since: g.character.age,
          roster: e.roster,
          payroll: 'average',
          coach: {
            name: rng.pick(COACHES),
            skill: rng.int(40, 80),
            salary: lg.coach,
          },
          fans: realFans(r),
          tickets: 'normal',
          stadium: {
            name: `${r.city ? CITIES[r.city].name : r.name} ${lg.venue}`,
            quality: rng.int(40, 75),
          },
          titles: 0,
          season: null,
          lastYear: { revenue: 0, costs: 0, profit: 0 },
          stars: [],
          realId: id,
          stake,
          control: o.control,
        })
      }
      const bought = sp.teams.find((x) => x.realId === id)
      if (bought && runs(bought) && !bought.fo) bought.fo = initFrontOffice(g, bought)
      if (takesOver) g.renown.fame = clamp(g.renown.fame + (r.sport === 'soccer' && r.division > 1 ? 3 : 12))
      else g.renown.fame = clamp(g.renown.fame + 1)
      if (plan.teamLoan) {
        const teamId = ensure(g).teams.find((x) => x.realId === id)!.id
        const loanRate = Math.round((rate + TEAM_LOAN.spread) * 1000) / 1000
        g.loans.push({ id: newId(g, 'loan'), kind: 'team', teamId, balance: plan.teamLoan, rate: loanRate, payment: annuityPayment(plan.teamLoan, loanRate, TEAM_LOAN.years) })
      }
      if (plan.bank) {
        const l = bankLoan(g)
        if (l) {
          l.balance += plan.bank
          l.rate = rate
        } else g.loans.push({ id: newId(g, 'loan'), kind: 'pledged', balance: plan.bank, rate, payment: 0 })
      }
    },
  }
}

// ---------- Private approaches ----------

/** How much over the going rate you tell your people to offer. */
export const PREMIUMS = [0, 0.15, 0.3, 0.5] as const

/** Stakes you can ask for: a partner's slice, or control. */
export function approachStakes(s: GameState, id: string): { stake: number; control: boolean }[] {
  const r = REAL_BY_ID[id]
  if (!r) return []
  const rule = RULES[r.sport]
  const mine = ownedReal(s, id)
  const have = mine ? shareOf(mine) : 0
  if (mine && runs(mine))
    return [0.05, 0.1, 0.25, 1 - have].filter((x, i, a) => x > 0.001 && x <= 1 - have + 1e-9 && a.indexOf(x) === i).map((stake) => ({ stake: Math.round(stake * 1000) / 1000, control: false }))
  const partner = [0.01, 0.05, 0.1, 0.25, rule.partnerMax]
    .filter((x) => x - have >= rule.minStake && x <= rule.partnerMax)
    .map((x) => ({ stake: Math.round((x - have) * 1000) / 1000, control: false }))
  const control = [...new Set([rule.controlMin, 0.51, 1])].filter((x) => x >= rule.controlMin && x - have > 0).map((x) => ({ stake: Math.round((x - have) * 1000) / 1000, control: true }))
  return [...partner, ...control]
}

/** How attached the owners are to a team, 0 (would sell) to 1 (never), fixed for the team. */
export function attachment(id: string): number {
  let h = 7
  for (const ch of id) h = (h * 33 + ch.charCodeAt(0)) >>> 0
  return (h % 1000) / 1000
}

/** Why your people can't approach these owners about this stake, or null if they can. */
export function approachProblem(s: GameState, id: string, stake: number, control: boolean): string | null {
  const r = REAL_BY_ID[id]
  if (!r) return 'No such team.'
  if (FAN_OWNED.has(id)) return 'Owned by its fans. It can never be bought.'
  if (s.character.age < 21) return 'Must be 21+.'
  if (!s.lifestyle.staff.chief_of_staff) return 'Hire a chief of staff to reach the owners for you.'
  if (sportsOf(s).approached?.[id] === yearOf(s)) return 'Your people already talked to these owners this year.'
  const e = marketOf(s)[id]
  if (e?.deal) return 'You already have a deal on the table. Take it or let it lapse.'
  if (!approachStakes(s, id).some((x) => Math.abs(x.stake - stake) < 0.0005 && x.control === control)) return 'Not a stake you can ask for.'
  const mine = ownedReal(s, id)
  const rule = RULES[r.sport]
  const others = sportsOf(s).teams.filter((t) => t !== mine && t.sport === r.sport)
  if (rule.oneTeam && others.length) return `You already own part of the ${others[0].name}. The league allows a stake in only one team.`
  if (r.sport === 'soccer') {
    const rival = others.find((t) => t.division === (mine?.division ?? r.division) && (runs(t) || shareOf(t) > 0.1))
    if (rival && (control || (mine ? shareOf(mine) : 0) + stake > 0.1)) return `You have a big stake in the ${rival.name}, in the same division. You can hold at most 10% of a second club.`
  }
  const ask = offerPrice(e.value, stake, control)
  const f = proofOfFunds(s, id, ask, control)
  if (f.total < ask) return `Owners want proof you can close ${fmtMoney(ask)}. You can show ${fmtMoney(f.total)}: ${fundsText(f)}. Real estate, private companies and toys don't count until sold.`
  return null
}

/** The odds the owners say yes outright, from the premium, the stake, how attached they are and who you are. */
export function approachOdds(id: string, control: boolean, premium: number, standing: number, skill = 50, pull = 0) {
  const a = attachment(id)
  const base = control ? 0.08 - a * 0.12 : 0.3 - a * 0.15
  // pull: how the owner feels about you personally (see teamOwners.ts).
  const yes = clamp((base + premium * (control ? 0.9 : 1.1) + (standing - 50) / 400 + (skill - 50) / 250 + pull) * 100, 0, 90) / 100
  // A no isn't always the end: often they come back with a higher number.
  const counter = clamp((control ? 0.35 : 0.4) - a * 0.15 + premium * 0.2, 0.05, 0.6)
  return { yes, counter: Math.min(counter, 1 - yes), a }
}

/** Your chief of staff quietly approaches the owners with an offer. They agree, counter or say no. */
export function approachTeam(s: GameState, rng: Rng, id: string, stake: number, control: boolean, premium: number, standing: number): Outcome | null {
  if (approachProblem(s, id, stake, control) || !(PREMIUMS as readonly number[]).includes(premium)) return null
  const r = REAL_BY_ID[id]
  const e = marketOf(s)[id]
  const who = s.lifestyle.staff.chief_of_staff!
  const odds = approachOdds(id, control, premium, standing, chiefSkill(s), ownerPull(s, id).points)
  const owner = ownerOf(s, id)
  const base = offerPrice(e.value, stake, control)
  const ask = Math.round((base * (1 + premium)) / 1e5) * 1e5
  const roll = rng.next()
  const pctText = `${Math.round(stake * 1000) / 10}%`
  const what = control ? `control of the ${r.name} (${pctText})` : `${pctText} of the ${r.name}`
  const seller = control ? (owner ? owner.name : 'The owner') : 'One of the partners'
  const ownersOf = owner ? `${owner.name} (${owner.title}), who controls the ${r.name},` : `the ${r.name} owners`
  const remember = (g: GameState, entry?: MarketEntry) => {
    const sp = ensure(g)
    sp.approached = { ...(sp.approached ?? {}), [id]: yearOf(g) }
    if (!entry) return
    sp.market = { ...marketOf(g), [id]: entry }
    sp.marketYear = yearOf(g)
  }
  if (roll < odds.yes) {
    return {
      text: `${who} reached ${ownersOf} about ${what} at ${fmtMoney(ask)}${premium ? ` (${Math.round(premium * 100)}% over what it's worth)` : ''}. ${seller} said yes. The deal is yours if you close it this year${control ? ', subject to league approval' : ''}.`,
      tone: 'good',
      apply: (g) => remember(g, { ...e, offer: { stake, control }, price: ask, deal: 'agreed' }),
    }
  }
  if (roll < odds.yes + odds.counter) {
    const counter = Math.round(counterPrice(rng, ask, chiefSkill(s)) / 1e5) * 1e5
    return {
      text: `${who} reached ${ownersOf} about ${what}. ${seller} won't take ${fmtMoney(ask)}, but would sell for ${fmtMoney(counter)}. You can take it, push back, or walk away.`,
      tone: 'neutral',
      apply: (g) => remember(g, { ...e, offer: { stake, control }, price: counter, deal: 'counter' }),
    }
  }
  return {
    text: `${who} reached ${ownersOf} about ${what}. ${odds.a > 0.75 ? 'The family has owned it for generations and made clear it is not for sale at any price.' : 'They thanked you and said no, not this year.'}`,
    tone: 'bad',
    apply: (g) => remember(g),
  }
}

/** Push back on a counter-offer: they may meet you halfway, hold firm, or walk away. */
export function haggleTeam(s: GameState, rng: Rng, id: string): Outcome | null {
  const e = marketOf(s)[id]
  const r = REAL_BY_ID[id]
  if (!r || e?.deal !== 'counter' || e.haggled || !e.price || !e.offer || !s.lifestyle.staff.chief_of_staff) return null
  const who = s.lifestyle.staff.chief_of_staff
  const fair = offerPrice(e.value, e.offer.stake, e.offer.control)
  const roll = rng.next()
  const odds = haggleOdds(chiefSkill(s))
  if (roll < odds) {
    const price = Math.round((fair + (e.price - fair) * rng.float(0.35, 0.6)) / 1e5) * 1e5
    return {
      text: `${who} pushed back. The ${r.name} owners came down to ${fmtMoney(price)}.`,
      tone: 'good',
      apply: (g) => void (ensure(g).market = { ...marketOf(g), [id]: { ...e, price, deal: 'agreed', haggled: true } }),
    }
  }
  if (roll < odds + 0.3)
    return {
      text: `${who} pushed back, but the ${r.name} owners won't move from ${fmtMoney(e.price)}.`,
      tone: 'neutral',
      apply: (g) => void (ensure(g).market = { ...marketOf(g), [id]: { ...e, haggled: true } }),
    }
  return {
    text: `${who} pushed back, and the ${r.name} owners took offense and ended the talks.`,
    tone: 'bad',
    apply: (g) => void (ensure(g).market = { ...marketOf(g), [id]: { value: e.value, roster: e.roster, offer: null } }),
  }
}

/** Big-market and storied teams have more fans: 55 for a typical team in its league. */
export function realFans(r: RealTeam) {
  const peers = REAL_TEAMS.filter((x) => x.sport === r.sport && x.division === r.division)
    .map((x) => x.value)
    .sort((a, b) => a - b)
  return clamp(Math.round(55 + 15 * Math.log(r.value / peers[Math.floor(peers.length / 2)])), 30, 92)
}

/** Old made-up teams for sale in saves from before real teams. */
export function buyProblem(s: GameState, l: TeamListing): string | null {
  if (s.character.age < 21) return 'Must be 21+.'
  if (s.money < l.price) return `Needs ${fmtMoney(l.price)} in cash.`
  return null
}

export function sellTeam(s: GameState, id: string): Outcome | null {
  const t = sportsOf(s).teams.find((x) => x.id === id)
  if (!t) return null
  const price = ownValue(t)
  const gain = price - t.boughtFor
  const what = shareOf(t) < 1 ? `your ${Math.round(shareOf(t) * 1000) / 10}% of the ${t.name}` : `the ${t.name}`
  const owed = s.loans.filter((l) => l.teamId === id).reduce((sum, l) => sum + l.balance, 0)
  return {
    text: `You sold ${what} for ${fmtMoney(price)}${gain > 0 ? `, ${fmtMoney(gain)} more than you paid` : ''}.${owed ? ` ${fmtMoney(owed)} went to pay off the acquisition loan.` : ''}`,
    tone: gain >= 0 ? 'good' : 'bad',
    money: price - owed,
    capitalGain: gain,
    stats: { happiness: runs(t) ? -5 : -1 },
    apply: (g) => {
      ensure(g).teams = ensure(g).teams.filter((x) => x.id !== id)
      g.loans = g.loans.filter((l) => l.teamId !== id)
    },
  }
}

export function setPayroll(s: GameState, id: string, payroll: Payroll): Outcome | null {
  const t = sportsOf(s).teams.find((x) => x.id === id)
  if (!t || !runs(t) || t.payroll === payroll) return null
  return {
    text: t.fo
      ? `Your GM now has a budget like ${aOrAn(PAYROLLS[payroll].label.toLowerCase())} team: about ${fmtMoney(budgetOf({ ...t, payroll }))} a year on players. Free agency and re-signings follow it.`
      : `The ${t.name} will now spend like ${aOrAn(PAYROLLS[payroll].label.toLowerCase())} team: about ${fmtMoney(payrollCost({ ...t, payroll }))} a year on players.`,
    tone: 'neutral',
    apply: (g) => void (team(g, id)!.payroll = payroll),
  }
}

export function setTickets(s: GameState, id: string, tickets: Tickets): Outcome | null {
  const t = sportsOf(s).teams.find((x) => x.id === id)
  if (!t || !runs(t) || t.tickets === tickets) return null
  return {
    text: `Ticket prices for the ${t.name}: ${TICKETS[tickets].label.toLowerCase()}.`,
    tone: 'neutral',
    apply: (g) => void (team(g, id)!.tickets = tickets),
  }
}

export function hireCoach(s: GameState, rng: Rng, id: string): Outcome | null {
  const t = sportsOf(s).teams.find((x) => x.id === id)
  if (!t) return null
  if (!runs(t)) return null
  const fee = coachCost(t)
  if (s.money < fee) return null
  const skill = rng.int(35, 97)
  const name = rng.pick(COACHES.filter((c) => c !== t.coach.name))
  return {
    text: `You fired ${t.coach.name} and hired ${name} to coach the ${t.name}, paying ${fmtMoney(fee)} to buy out the old contract. ${skill >= 80 ? 'A great hire.' : skill >= 60 ? 'A solid hire.' : 'The fans are not impressed.'}`,
    tone: skill >= 60 ? 'good' : 'neutral',
    money: -fee,
    apply: (g) =>
      void (team(g, id)!.coach = {
        name,
        skill,
        salary: Math.round(leagueOf(t).coach * (0.6 + skill / 100)),
      }),
  }
}

export function signStar(s: GameState, rng: Rng, id: string): Outcome | null {
  const t = sportsOf(s).teams.find((x) => x.id === id)
  const cost = t ? starCost(t) : 0
  if (!t || !runs(t) || t.fo || s.money < cost) return null
  const star = rng.pick(STARS.filter((x) => !t.stars.includes(x)))
  const boost = rng.int(4, 10)
  return {
    text: `You signed superstar ${star} to the ${t.name} with a ${fmtMoney(cost)} bonus. Jersey sales are through the roof.`,
    tone: 'good',
    money: -cost,
    apply: (g) => {
      const x = team(g, id)!
      x.roster = clamp(x.roster + boost)
      x.fans = clamp(x.fans + 6)
      x.stars = [...x.stars, star].slice(-3)
      g.renown.fame = clamp(g.renown.fame + 3)
    },
  }
}

export function buildStadium(s: GameState, rng: Rng, id: string, plan: StadiumPlan, askCity: boolean): Outcome | null {
  const t = sportsOf(s).teams.find((x) => x.id === id)
  if (!t || !runs(t) || t.stadium.build) return null
  const cost = stadiumCost(t, plan)
  const yes = askCity && plan === 'new' && rng.chance(0.3 + Math.min(0.4, s.politics.influence / 150) + (s.politics.office ? 0.2 : 0))
  const cityPaid = yes ? Math.round(cost * 0.4) : 0
  const mine = Math.round((cost - cityPaid) * shareOf(t))
  if (s.money < mine) return null
  const name = plan === 'new' ? `${s.character.lastName} ${leagueOf(t).venue}` : t.stadium.name
  return {
    text:
      (plan === 'new'
        ? `Construction started on ${name}, the ${t.name}'s new home. ${askCity ? (yes ? `The city agreed to pay ${fmtMoney(cityPaid)} of the ${fmtMoney(cost)}.` : `The city refused to chip in, so you're paying all ${fmtMoney(cost)}.`) : `You're paying all ${fmtMoney(cost)}.`}`
        : `You're renovating ${name} for ${fmtMoney(cost)}.`) + (shareOf(t) < 1 ? ` Your partners pay their share; yours is ${fmtMoney(mine)}.` : ''),
    tone: 'good',
    money: -mine,
    apply: (g) => {
      const x = team(g, id)!
      x.stadium.build = { yearsLeft: plan === 'new' ? 3 : 1, cost, cityPaid }
      if (plan === 'new') x.stadium.name = name
      if (yes) g.renown.image = clamp(g.renown.image - 4)
    },
  }
}

// ---------- The season ----------

/** Plays every team's season. Returns money in and out. */
export function sportsTick(s: GameState, rng: Rng): { income: number; expenses: number } {
  const sp = s.sports
  let income = 0
  let expenses = 0
  if (sp) {
    for (const t of sp.teams) {
      if (runs(t) && !t.fo) t.fo = initFrontOffice(s, t)
      const r = season(s, t, rng)
      income += Math.round(r.revenue * shareOf(t))
      expenses += Math.round(r.costs * shareOf(t))
    }
  }
  if (s.character.age >= 21) refreshTeams(s)
  return { income, expenses }
}

function season(s: GameState, t: Team, rng: Rng) {
  const lg = leagueOf(t)
  // Players come and go: the roster drifts toward what you pay for.
  // With a front office the players are real: they age, develop and get hurt.
  if (t.fo) t.roster = foPreseason(s, t, rng)
  else {
    const target = 35 + PAYROLLS[t.payroll].mult * 35
    t.roster = clamp(t.roster + (target - t.roster) * 0.35 + rng.int(-6, 6))
  }
  // The stadium: a new one being built, and what's in the one you play in.
  const venue = venueYear(s, t, rng)
  let stadiumNote = ''
  if (t.stadium.build) {
    t.stadium.build.yearsLeft -= 1
    if (t.stadium.build.yearsLeft <= 0) {
      const b = t.stadium.build
      t.stadium.quality = b.cost >= stadiumCost(t, 'new') * 0.9 ? 98 : clamp(t.stadium.quality + 30)
      t.value += Math.round(b.cost * 0.6)
      delete t.stadium.build
      stadiumNote = `${t.stadium.name} opened its doors.`
      if (!s.named.includes(t.stadium.name) && t.stadium.name.startsWith(s.character.lastName)) s.named.push(t.stadium.name)
      t.fans = clamp(t.fans + 8)
    }
  } else t.stadium.quality = clamp(t.stadium.quality - rng.int(1, 3))

  const strength = t.roster * 0.75 + t.coach.skill * 0.25 + (t.fo ? foEdge(t.fo) : 0) + coachEdge(t) + rng.int(-8, 8)
  const sp = ({ football: 60, basketball: 66, baseball: 120, hockey: 88, soccer: 60 } as Record<string, number>)[t.sport] ?? 60
  const pct = Math.min(0.5 + 27 / sp, Math.max(0.5 - 27 / sp, 0.5 + (strength - 65) / sp + (rng.next() - 0.5) * 0.12 * (60 / sp)))
  const wins = Math.round(lg.games * pct)
  const place = Math.max(1, Math.min(lg.teams, Math.round((1 - pct) * lg.teams * 1.1 + rng.int(-2, 2))))
  const soccer = t.sport === 'soccer'
  const playoffs = soccer ? place <= (t.division === 1 ? 4 : 6) : place <= Math.round(lg.teams * 0.4)
  const champion = soccer ? place === 1 : playoffs && rng.chance(Math.min(0.6, Math.max(0.02, (strength - 62) / 45 + (t.coach.style === 'motivator' ? 0.05 : 0))))
  let note: string | undefined

  // Money.
  const fanMult = t.fans / 60
  const stadiumMult = 0.6 + t.stadium.quality / 125
  const gate = lg.gate * fanMult * stadiumMult * TICKETS[t.tickets].gate * (t.stadium.build ? 0.85 : 1) * venue.gate
  const merch = lg.merch * fanMult * (1 + Math.min(10, t.titles) * 0.05) * (1 + t.stars.length * 0.1)
  const bonus = champion ? lg.tv * 0.25 : playoffs ? lg.tv * 0.08 : 0
  let revenue = Math.round((lg.tv + gate + merch + bonus) * rng.float(0.95, 1.05))
  revenue += venue.revenue
  let costs = Math.round(payrollCost(t) + t.coach.salary + lg.tv * 0.2 + lg.stadium * 0.005) + venue.costs
  if (t.fo) {
    const x = foMoney(s, t, rng, revenue)
    revenue += x.revenue
    costs += x.costs
  }
  t.lastYear = { revenue, costs, profit: revenue - costs }

  // Fans follow winners and cheap seats.
  t.fans = clamp(t.fans + (pct * 100 - t.fans) * 0.15 + TICKETS[t.tickets].fans + (champion ? 8 : 0))

  // What the team is worth: league-wide growth, plus success.
  t.value = Math.round(t.value * (1 + growthOf(t) + (rng.next() - 0.5) * 0.06 + (champion ? 0.06 : 0) + (t.fans - 55) / 2000))

  // A limited partner feels it less than the owner who runs the team.
  const feel = runs(t) ? 1 : 0.4
  if (champion) {
    t.titles += 1
    s.renown.fame = clamp(s.renown.fame + Math.round((soccer && t.division > 1 ? 4 : 10) * feel))
    s.renown.image = clamp(s.renown.image + Math.round(4 * feel))
    s.stats.happiness = clamp(s.stats.happiness + Math.round(12 * feel))
  } else if (playoffs) s.stats.happiness = clamp(s.stats.happiness + Math.round(3 * feel))
  else if (pct < 0.35) s.stats.happiness = clamp(s.stats.happiness - Math.round(3 * feel))
  if (runs(t)) s.renown.fame = clamp(s.renown.fame + 1)

  // Promotion and relegation.
  if (soccer && t.division > 1 && place <= 3) {
    t.division -= 1
    t.value = Math.round(t.value * 3)
    t.fans = clamp(t.fans + 10)
    note = `promoted to the ${leagueOf(t).name}`
  } else if (soccer && t.division < 3 && place > lg.teams - 3) {
    t.division += 1
    t.value = Math.round(t.value * 0.4)
    t.fans = clamp(t.fans - 10)
    note = `relegated to the ${leagueOf(t).name}`
  }
  t.season = { wins, losses: lg.games - wins, place, playoffs, champion, note }
  coachYear(s, t, wins, lg.games - wins, champion)
  if (t.fo) {
    playerSeasons(s, t, rng)
    foOffseason(s, t, rng, place)
  }
  const record = soccer ? `finished ${ordinal(place)}` : `went ${wins}-${lg.games - wins}`
  addLog(
    s,
    `The ${t.name} ${record}${champion ? (soccer ? ' and won the league!' : ' and won the championship!') : playoffs ? ' and made the playoffs' : ''}${note ? `, and were ${note}` : ''}${champion && !note ? '' : '.'} ${t.lastYear.profit >= 0 ? `Profit: ${fmtMoney(t.lastYear.profit)}.` : `Loss: ${fmtMoney(-t.lastYear.profit)}.`}`,
    champion || note?.startsWith('promoted') ? 'good' : note || pct < 0.35 ? 'bad' : 'neutral',
  )
  if (stadiumNote) addLog(s, stadiumNote, 'good')
  return { revenue, costs }
}

export const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`

// ---------- Events ----------

/** The team this year's sports events are about, fixed for the year so the text and the outcome agree. */
const focus = (s: GameState): Team | undefined => {
  const ts = sportsOf(s).teams.filter(runs)
  return ts[s.character.age % Math.max(1, ts.length)]
}

/** The team's biggest name: its best player when there's a front office, or the star you signed. */
const topPlayer = (t: Team) => (t.fo ? [...t.fo.players].sort((a, b) => b.rating - a.rating)[0] : undefined)
const starOf = (t: Team) => (t.fo ? ((topPlayer(t)?.rating ?? 0) >= 70 ? topPlayer(t)!.name : undefined) : t.stars[0])

export const SPORTS_EVENTS: GameEvent[] = [
  {
    id: 'star_scandal',
    minAge: 21,
    cooldown: 4,
    weight: 0.8,
    when: (s) => !!focus(s) && !!starOf(focus(s)!),
    text: (s) => `${starOf(focus(s)!)}, the ${focus(s)!.name}' biggest star, was arrested after a nightclub fight. The press wants to know what you'll do.`,
    choices: [
      {
        label: 'Suspend him',
        resolve: (s) => {
          const id = focus(s)!.id
          return {
            text: 'You suspended him for the season. The league praised you; the locker room did not.',
            tone: 'neutral',
            apply: (g) => {
              const t = team(g, id)!
              t.roster = clamp(t.roster - 5)
              const p = topPlayer(t)
              if (p) p.rating = clamp(p.rating - 2)
              g.renown.image = clamp(g.renown.image + 3)
            },
          }
        },
      },
      {
        label: 'Stand by him',
        resolve: (s) => {
          const id = focus(s)!.id
          return {
            text: 'You stood by your player. The fans in the stadium cheered him; everyone else booed you.',
            tone: 'neutral',
            apply: (g) => {
              team(g, id)!.fans = clamp(team(g, id)!.fans + 2)
              g.renown.image = clamp(g.renown.image - 5)
            },
          }
        },
      },
      {
        label: 'Release him',
        resolve: (s) => {
          const id = focus(s)!.id
          return {
            text: 'You cut him. The team got worse, but sponsors were relieved.',
            tone: 'neutral',
            apply: (g) => {
              const t = team(g, id)!
              t.stars = t.stars.slice(1)
              t.roster = clamp(t.roster - 8)
              const p = topPlayer(t)
              if (p && t.fo) {
                t.fo.players = t.fo.players.filter((x) => x !== p)
                const owed = Math.round(p.salary * p.years * 0.5)
                if (owed) t.fo.dead.push({ name: p.name, yearly: Math.round(owed / p.years), years: p.years })
              }
              g.renown.image = clamp(g.renown.image + 1)
            },
          }
        },
      },
    ],
  },
  {
    id: 'fans_protest',
    minAge: 21,
    cooldown: 5,
    weight: 0.8,
    when: (s) => {
      const t = focus(s)
      return !!t?.season && !t.season.playoffs && (t.tickets === 'high' || t.payroll === 'cheap')
    },
    text: (s) =>
      `Fans of the ${focus(s)!.name} marched outside the stadium with signs saying "SELL THE TEAM". They're angry about ${focus(s)!.tickets === 'high' ? 'ticket prices' : 'the cheap payroll'}.`,
    choices: [
      {
        label: 'Promise to spend more',
        resolve: (s) => {
          const id = focus(s)!.id
          return {
            text: 'You promised to spend and bumped the payroll up. The fans calmed down.',
            tone: 'good',
            apply: (g) => {
              const t = team(g, id)!
              t.payroll = t.payroll === 'cheap' ? 'average' : t.payroll === 'average' ? 'contender' : t.payroll
              t.tickets = t.tickets === 'high' ? 'normal' : t.tickets
              t.fans = clamp(t.fans + 5)
            },
          }
        },
      },
      {
        label: 'Ignore them',
        resolve: (s) => {
          const id = focus(s)!.id
          return {
            text: 'You ignored them. Attendance dropped and the local paper called you the worst owner in town.',
            tone: 'bad',
            apply: (g) => {
              team(g, id)!.fans = clamp(team(g, id)!.fans - 8)
              g.renown.image = clamp(g.renown.image - 5)
            },
          }
        },
      },
    ],
  },
  {
    id: 'relocation_offer',
    minAge: 21,
    cooldown: 10,
    weight: 0.4,
    when: (s) => !!focus(s) && focus(s)!.sport !== 'soccer',
    text: (s) => `A booming city offers the ${focus(s)!.name} a free new stadium and ${fmtMoney(Math.round(focus(s)!.value * 0.1))} if you move the team there.`,
    choices: [
      {
        label: 'Move the team',
        resolve: (s, rng) => {
          const t = focus(s)!
          const to = rng.pick(teamCities(1).filter((c) => !t.name.startsWith(c.name)))
          const city = to.name
          const bonus = Math.round(t.value * 0.1)
          return {
            text: `You moved the team to ${city}. The old city will never forgive you, but the new one threw a parade.`,
            tone: 'neutral',
            money: bonus,
            apply: (g) => {
              const x = team(g, t.id)!
              x.name = `${city} ${x.name.split(' ').slice(-1)[0]}`
              x.city = to.id
              x.stadium = { name: `${city} ${leagueOf(x).venue}`, quality: 98 }
              x.fans = 50
              x.value = Math.round(x.value * 1.15)
              g.renown.image = clamp(g.renown.image - 8)
            },
          }
        },
      },
      {
        label: 'Stay home',
        resolve: () => ({
          text: 'You turned them down. The hometown fans heard about it and loved you for it.',
          tone: 'good',
          apply: (g) => void (g.renown.image = clamp(g.renown.image + 4)),
        }),
      },
    ],
  },
]

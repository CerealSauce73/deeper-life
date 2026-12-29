import { dropTeam } from './mediaco'
import { leagueOf, runs, shareOf, sportsOf, REAL_TEAMS, type Sport, type Team } from './sports'
import { randomFirst, randomLast } from './nameIdeas'
import { Rng, mixSeed } from './rng'
import type { GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'
import { ageLeague, contractOptions, dealAction, offerAction, type Offer } from './trades'
import { marketFor, takeRoster } from './proleague'
import { kidDrafted } from './college'

// ---------- The front office: real players, contracts, the cap, the draft and the business around the games ----------

export interface Player {
  id: string
  name: string
  pos: string
  age: number
  /** 0-100 today. */
  rating: number
  /** Where he could get to. */
  potential: number
  salary: number
  years: number
  /** Share of last season he missed hurt, 0-1. */
  injury?: number
  /** Drafted by you or came up through your academy. */
  homegrown?: boolean
  /** Season stat lines, newest last. */
  stats?: import('./leaguestats').StatYear[]
  /** Career numbers (gp and seasons included). */
  career?: import('./leaguestats').Line
  /** League awards, like "2031 MVP". */
  awards?: string[]
  /** No-trade clause: he has to agree to any trade. */
  ntc?: boolean
  /** Share of the deal that's guaranteed (missing: the league's usual). */
  guar?: number
  /** An option on the last year of the deal. */
  opt?: 'player' | 'team'
}

export interface Prospect {
  id: string
  name: string
  pos: string
  age: number
  rating: number
  potential: number
  /** What your scouts think he is. */
  guess: number
  /** What your scouts think he could become. */
  ceiling: number
  from: string
}

export interface Pick {
  year: number
  round: 1 | 2
  /** Another team's pick you got in a trade. */
  from?: string
}

/** A player on another team you could trade for, or buy in soccer. */
export interface Target extends Player {
  team: string
  /** Soccer: what his club wants for him. */
  fee?: number
}

export interface DeadMoney {
  name: string
  yearly: number
  years: number
}

export type Dept = 'scouting' | 'analytics' | 'medical'
export type TvDeal = 'national' | 'local' | 'streaming' | 'network'
export type Facility = 'training' | 'suites' | 'academy'

export interface BrandDeal {
  brand: string
  yearly: number
  years: number
}

export interface FrontOffice {
  gm: { name: string; skill: number; salary: number; style?: import('./hiring').GmStyle; years?: number }
  depts: Record<Dept, number>
  facilities: Record<Facility, number>
  players: Player[]
  picks: Pick[]
  /** This year's draft class, or in soccer this year's academy graduates. */
  board: Prospect[]
  /** The prospect you told your GM to take. */
  choice?: string
  /** Free agents, or in soccer the transfer market. */
  fa: Target[]
  /** Players on other teams you could trade for. */
  block: Target[]
  dead: DeadMoney[]
  tv: TvDeal
  /** Your own regional sports network: start-up cost paid. */
  network?: { name: string; built: number; outletId?: string; bizId?: string }
  patch?: BrandDeal
  naming?: BrandDeal
  /** The old stadium name, back when naming rights end. */
  oldName?: string
  concerts: boolean
  district?: { yearsLeft: number; cost: number }
  districtDone?: boolean
  /** Pick slot for this year's draft (1 = first). */
  slot: number
  /** Soccer: a transfer embargo after breaking the spending rules. */
  embargo?: number
  /** A league points deduction this season. */
  penalty?: number
  /** False: let every expiring contract walk, so you decide who comes back. */
  autoResign?: boolean
  /** Last year's extras, for the card. */
  last?: { revenue: number; costs: number; tax: number; note?: string }
  nextId: number
  /** Franchise history: seasons, records, career numbers and awards since you took over. */
  book?: import('./leaguestats').FranchiseBook
  /** This season's stat lines, for league awards. */
  lines?: { id: string; name: string; pos: string; rating: number; age: number; gp: number; line: import('./leaguestats').Line; rookie: boolean }[]
  /** League stars you traded for: they're your players now. */
  taken?: string[]
  /** League players (lp: ids) you signed or traded for since the league last updated. */
  takenIds?: string[]
  /** Other teams' rosters and picks, once trades or seasons have changed them. */
  league?: { year: number; teams: Record<string, import('./trades').PartnerTeam> }
  trades?: import('./trades').TradeRecord[]
}

// ---------- League rules ----------

interface SportRules {
  /** Key players on the books; the rest of the roster is depth at near the minimum. */
  size: number
  positions: string[]
  /** The biggest contract as a share of the league's average payroll. */
  maxShare: number
  peak: number
  draft: boolean
  /** How much the best player carries: 0 flat, 1 very top-heavy. */
  starPower: number
  /** Cut a player and you still owe this share of what's left. */
  guaranteed: number
  rookieBase: number
  cap: 'hard' | 'soft' | 'tax' | 'none'
  capRule: string
}

export const SPORT_RULES: Record<Sport, SportRules> = {
  football: {
    size: 15,
    positions: ['QB', 'RB', 'WR', 'WR', 'TE', 'OT', 'OG', 'C', 'EDGE', 'DT', 'LB', 'CB', 'CB', 'S', 'K'],
    maxShare: 0.22,
    peak: 27,
    draft: true,
    starPower: 0.35,
    guaranteed: 0.4,
    rookieBase: 60,
    cap: 'hard',
    capRule:
      'The NFL has a hard salary cap. You can never go over it, so a big signing means cutting or trading someone. Most contracts are only partly guaranteed, so cutting a player costs less dead money than in other leagues.',
  },
  basketball: {
    size: 10,
    positions: ['PG', 'SG', 'SF', 'PF', 'C', 'PG', 'SG', 'SF', 'PF', 'C'],
    maxShare: 0.33,
    peak: 27,
    draft: true,
    starPower: 1,
    guaranteed: 1,
    rookieBase: 58,
    cap: 'soft',
    capRule:
      'The NBA has a soft cap. Over it you can still re-sign your own players and add one mid-level player a year, but every dollar over the tax line costs $1.75 in luxury tax, and over the second apron you can only sign minimum players. Contracts are fully guaranteed.',
  },
  baseball: {
    size: 13,
    positions: ['SP', 'SP', 'SP', 'RP', 'C', '1B', '2B', 'SS', '3B', 'LF', 'CF', 'RF', 'DH'],
    maxShare: 0.25,
    peak: 28,
    draft: true,
    starPower: 0.3,
    guaranteed: 1,
    rookieBase: 48,
    cap: 'tax',
    capRule:
      'MLB has no cap, only a competitive balance tax: 30% on every dollar over the line. Draft picks take years in the minors, so most rookies start well below the big league level. Contracts are fully guaranteed.',
  },
  hockey: {
    size: 12,
    positions: ['C', 'C', 'LW', 'LW', 'RW', 'RW', 'D', 'D', 'D', 'D', 'G', 'G'],
    maxShare: 0.15,
    peak: 27,
    draft: true,
    starPower: 0.4,
    guaranteed: 0.67,
    rookieBase: 54,
    cap: 'hard',
    capRule: 'The NHL has a hard cap. Buying out a contract costs two thirds of what is left, spread over the remaining years.',
  },
  soccer: {
    size: 14,
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'DM', 'CM', 'CM', 'AM', 'RW', 'LW', 'ST', 'ST', 'CB'],
    maxShare: 0.15,
    peak: 27,
    draft: false,
    starPower: 0.4,
    guaranteed: 0.5,
    rookieBase: 50,
    cap: 'none',
    capRule:
      'English football has no cap or draft. You buy players from other clubs for a transfer fee and pay their wages, and players whose contracts run out leave for free. Spending more than 85% of revenue on the squad breaks the spending rules: a fine, a points deduction and a transfer embargo.',
  },
}

const rulesOf = (t: { sport: Sport }) => SPORT_RULES[t.sport]

/** A league player who joined you: the league drops him at its next update. */
export function takeFromLeague(f: FrontOffice, id: string) {
  if (id.startsWith('lp:')) f.takenIds = [...(f.takenIds ?? []), id]
}
/** One of your players leaving for a league team ('' for free agency): he joins it at the league's next update. */
export function sendToLeague(g: GameState, f: FrontOffice, p: Player, team: string) {
  if (!g.sportsWorld?.pro) return
  const league = (f.league ??= { year: thisYear(g), teams: {} })
  const cur = league.teams[team] ?? { players: [], picks: [] }
  league.teams = { ...league.teams, [team]: { ...cur, players: [...cur.players, { ...p, team }] } }
}
/** A market listing without the selling club and fee: just the player. */
function withoutMarket(p: Player & { team?: string; fee?: number }): Player {
  const x: Player & { team?: string; fee?: number } = { ...p }
  delete x.team
  delete x.fee
  return x
}
/** Big markets earn more from TV, patches and naming. */
export const marketOf = (t: Team) => {
  const lg = leagueOf(t)
  return Math.max(0.6, Math.min(2.2, Math.sqrt(t.value / ((lg.price[0] + lg.price[1]) / 2))))
}
const fanMult = (t: Team) => t.fans / 60

/** The cap line. Over it: hard caps say no, soft caps limit you, tax caps bill you. */
export const capOf = (t: Team) => {
  const lg = leagueOf(t)
  const r = rulesOf(t)
  return r.cap === 'hard' ? Math.round(lg.payroll * 1.06) : r.cap === 'soft' ? Math.round(lg.payroll * 0.9) : r.cap === 'tax' ? Math.round(lg.payroll * 1.4) : 0
}
export const taxLine = (t: Team) => {
  const lg = leagueOf(t)
  const r = rulesOf(t)
  return r.cap === 'soft' ? Math.round(lg.payroll * 1.1) : r.cap === 'tax' ? Math.round(lg.payroll * 1.4) : 0
}
export const apron = (t: Team) => Math.round(leagueOf(t).payroll * 1.3)
/** The rest of the roster: depth players near the league minimum. */
export const depthCost = (t: Team) => Math.round(leagueOf(t).payroll * 0.15)
export const minSalary = (t: Team) => Math.round(leagueOf(t).payroll * 0.006)
export const midLevel = (t: Team) => Math.round(leagueOf(t).payroll * 0.08)

/** What the owner lets the GM spend on players: the payroll setting, kept under a hard cap. */
export function budgetOf(t: Team) {
  const want = leagueOf(t).payroll * ({ cheap: 0.7, average: 1, contender: 1.25, all_in: 1.6 }[t.payroll] ?? 1)
  return rulesOf(t).cap === 'hard' ? Math.min(want, capOf(t)) : Math.round(want)
}

/** What a player of this rating earns on the open market. */
export function marketSalary(t: Team, rating: number, age: number) {
  const lg = leagueOf(t)
  const r = rulesOf(t)
  const x = Math.max(0, (rating - 45) / 52)
  const old = age > r.peak + 4 ? 0.8 : 1
  return Math.max(minSalary(t), Math.round(lg.payroll * r.maxShare * x ** 1.8 * old))
}

export const payrollOf = (fo: FrontOffice, t: Team) => fo.players.reduce((sum, p) => sum + p.salary, 0) + depthCost(t) + fo.dead.reduce((sum, d) => sum + d.yearly, 0)

/** How good the team is: a weighted average of its best players, hurt players filled in by depth. */
export function rosterOf(fo: FrontOffice, t: Team) {
  const r = rulesOf(t)
  const eff = fo.players.map((p) => p.rating * (1 - (p.injury ?? 0)) + 50 * (p.injury ?? 0)).sort((a, b) => b - a)
  const slots = eff.slice(0, r.size)
  while (slots.length < r.size) slots.push(48)
  let sum = 0
  let w = 0
  slots.forEach((v, i) => {
    const wt = 1 + r.starPower * Math.max(0, 1 - i / 4)
    sum += v * wt
    w += wt
  })
  return clamp(sum / w)
}

// ---------- Departments, GMs and facilities ----------

export const DEPTS: Record<Dept, { label: string; levels: string[]; blurb: string }> = {
  scouting: { label: 'Scouting', levels: ['One scout', 'Regional scouts', 'Full department', 'Global network'], blurb: 'Better scouts see draft prospects and transfer targets for what they are.' },
  analytics: { label: 'Analytics', levels: ['Spreadsheets', 'Small team', 'Full department', 'League best'], blurb: 'Wins a few extra games a year and helps young players develop.' },
  medical: { label: 'Medical & sports science', levels: ['Team doctor', 'Training staff', 'Sports science', 'Elite performance'], blurb: 'Fewer and shorter injuries, and older players last longer.' },
}
export const DEPT_COST = [0, 0.25, 0.6, 1.2]
export const deptCost = (t: Team, level: number) => Math.round(leagueOf(t).coach * DEPT_COST[level])
export const NOISE = [14, 9, 5, 2]

export const FACILITIES: Record<Facility, { label: string; cost: number; levels: string[]; blurb: string }> = {
  training: {
    label: 'Training center',
    cost: 0.08,
    levels: ['Old practice facility', 'Modern center', 'State of the art'],
    blurb: 'Players develop faster, get hurt less, and free agents notice.',
  },
  suites: {
    label: 'Premium seating',
    cost: 0.1,
    levels: ['Standard seats', 'Club seats and suites', 'Courtside clubs and lofts'],
    blurb: 'Suites and clubs earn more per seat than anything else in the building.',
  },
  academy: {
    label: 'Youth academy',
    cost: 0.04,
    levels: ['Local youth teams', 'Category 2 academy', 'Category 1 academy'],
    blurb: 'Soccer clubs grow their own players. Graduates cost nothing and fans love them.',
  },
}
/** One level up, as a share of the league's new-stadium cost. */
export const facilityCost = (t: Team, f: Facility) => Math.round(leagueOf(t).stadium * FACILITIES[f].cost)

export type GmTier = 'solid' | 'proven' | 'elite'
export const GM_TIERS: Record<GmTier, { label: string; skill: [number, number]; buyout: number }> = {
  solid: { label: 'a solid GM', skill: [55, 70], buyout: 0.3 },
  proven: { label: 'a proven GM', skill: [70, 85], buyout: 0.7 },
  elite: { label: 'the best GM available', skill: [85, 97], buyout: 1.5 },
}
export const gmSalary = (t: Team, skill: number) => Math.round(leagueOf(t).coach * (0.15 + skill / 250))
export const gmFee = (t: Team, tier: GmTier) => Math.round(leagueOf(t).coach * GM_TIERS[tier].buyout * shareOf(t))

// ---------- Money around the games ----------

const LOCAL_TV: Record<Sport, number> = { football: 0, basketball: 22e6, baseball: 40e6, hockey: 12e6, soccer: 0 }
export const TV_DEALS: Record<TvDeal, { label: string; blurb: string }> = {
  national: { label: 'League TV only', blurb: 'Every game sold by the league. Nothing local to sell.' },
  local: { label: 'Regional sports network', blurb: 'A cable network pays a steady fee for your local games.' },
  streaming: { label: 'Stream it yourselves', blurb: 'Less money up front, but anyone can watch, so the fan base grows.' },
  network: { label: 'Your own network', blurb: 'Build your own channel like the Yankees did with YES. Costs a lot to start, earns the most, and swings with how good you are.' },
}
export const localTv = (t: Team) => Math.round(LOCAL_TV[t.sport] * marketOf(t) * fanMult(t))
export const networkCost = (t: Team) => Math.round(LOCAL_TV[t.sport] * marketOf(t) * 6)

/** Jersey patch (front of shirt in soccer). The NFL doesn't allow them. */
const PATCH: Record<string, number> = { football: 0, basketball: 12e6, baseball: 10e6, hockey: 4e6, soccer1: 30e6, soccer2: 1.5e6, soccer3: 0.3e6 }
const NAMING: Record<string, number> = { football: 16e6, basketball: 9e6, baseball: 8e6, hockey: 4e6, soccer1: 10e6, soccer2: 1e6, soccer3: 0.2e6 }
const key = (t: { sport: Sport; division: number }) => (t.sport === 'soccer' ? `soccer${t.division}` : t.sport)
export const patchValue = (t: { sport: Sport; division: number; fans: number; titles: number }, mkt = 1) => Math.round(PATCH[key(t)] * mkt * (t.fans / 60) * (1 + Math.min(5, t.titles) * 0.04))
export const namingValue = (t: { sport: Sport; division: number; fans: number }, mkt = 1) => Math.round(NAMING[key(t)] * mkt * (0.6 + t.fans / 150))
const CONCERTS: Record<string, number> = { football: 22e6, basketball: 14e6, baseball: 6e6, hockey: 12e6, soccer1: 8e6, soccer2: 1e6, soccer3: 0.2e6 }
export const concertRevenue = (t: Team) => Math.round(CONCERTS[key(t)] * marketOf(t) * (0.5 + t.stadium.quality / 200))
export const districtCost = (t: Team) => Math.round(leagueOf(t).stadium * 0.4)

const PATCH_BRANDS: Record<Sport, string[]> = {
  football: [],
  basketball: ['Rakuten', 'Motorola', 'Crypto.com', 'Fanatics', 'Wells Fargo', 'Delta', 'Emirates', 'Coinbase', 'Google Pixel', 'StubHub'],
  baseball: ['Toyota', 'Starr Insurance', 'Motorola', 'Kia', 'Delta', 'Sony', 'Marathon', 'Bank of America', 'Coca-Cola', 'Ford'],
  hockey: ['Honda', 'Verizon', 'Discover', 'Molson', 'Bridgestone', 'Rogers', 'Delta', 'Upper Deck'],
  soccer: ['Emirates', 'Etihad', 'Standard Chartered', 'Qatar Airways', 'Snapdragon', 'Stake', 'Betway', 'SBOTOP', 'Coinbase', 'Visit Rwanda'],
}
const NAMING_BRANDS = [
  'Mercedes-Benz',
  'SoFi',
  'Allegiant',
  'Crypto.com',
  'Chase',
  'Lumen',
  'Hard Rock',
  'Lincoln Financial',
  'Capital One',
  'Citi',
  'AT&T',
  'Etihad',
  'T-Mobile',
  'Truist',
  'Ball',
  'Climate Pledge',
]

// ---------- Set up ----------

/** The GM's skill in one area: their specialty counts for more. */
export const gmSkill = (fo: FrontOffice, area: string) => fo.gm.skill + (fo.gm.style === area ? 10 : 0)
export const seedFor = (t: Team, s: GameState, salt: number) => new Rng(mixSeed(s.worldSeed, s.character.age, salt, t.id.length * 31 + t.name.charCodeAt(0)))
const playerName = (rng: Rng) => `${randomFirst('male', () => rng.next())} ${randomLast(() => rng.next())}`
const nid = (fo: FrontOffice) => `p${fo.nextId++}`
/** A name nobody on the roster, the board or the market already has. */
function freshName(fo: FrontOffice, rng: Rng) {
  const used = new Set([...fo.players, ...fo.fa, ...fo.block, ...fo.board].map((p) => p.name))
  let name = playerName(rng)
  for (let i = 0; i < 8 && used.has(name); i++) name = playerName(rng)
  return name
}

function newPlayer(fo: FrontOffice, t: Team, rng: Rng, pos: string, rating: number, age: number, homegrown = false): Player {
  rating = clamp(rating, 35, 99)
  const room = Math.max(0, rulesOf(t).peak + 1 - age)
  return {
    id: nid(fo),
    name: freshName(fo, rng),
    pos,
    age,
    rating,
    potential: clamp(rating + room * rng.int(1, 4), rating, 99),
    salary: marketSalary(t, rating, age),
    years: rng.int(1, 5),
    homegrown: homegrown || undefined,
  }
}

const thisYear = (s: GameState) => s.character.birthYear + s.character.age

/** A front office for a team you run: real players whose quality and pay match where the team is today. */
export function initFrontOffice(s: GameState, t: Team): FrontOffice {
  const rng = seedFor(t, s, 101)
  const r = rulesOf(t)
  const lg = leagueOf(t)
  const fo: FrontOffice = {
    gm: { name: playerName(rng), skill: rng.int(45, 65), salary: 0 },
    depts: { scouting: 1, analytics: 1, medical: 1 },
    facilities: { training: 1, suites: 1, academy: t.sport === 'soccer' ? 1 : 0 },
    players: [],
    picks: [],
    board: [],
    fa: [],
    block: [],
    dead: [],
    tv: LOCAL_TV[t.sport] ? 'local' : 'national',
    concerts: false,
    slot: Math.ceil(lg.teams / 2),
    nextId: 1,
  }
  fo.gm.salary = gmSalary(t, fo.gm.skill)
  const y0 = thisYear(s)
  // The league's real roster for this team, when the league is tracked player by player.
  const real = takeRoster(s, t)
  if (real) {
    fo.players = real
    for (const p of real) takeFromLeague(fo, p.id)
    if (r.draft) for (let k = 0; k < 3; k++) fo.picks.push({ year: y0 + k, round: 1 }, { year: y0 + k, round: 2 })
    refreshMarket(t, fo, rng)
    const L = s.sportsWorld?.pro?.[t.sport]
    if (L && s.sportsWorld) marketFor(s, t, fo, L, s.sportsWorld, rng)
    return fo
  }
  // A real roster has a star or two, starters and role players.
  const spread = [18, 12, 7, 3, 0, -3, -6, -9, -12, -15]
  r.positions.forEach((pos, i) => {
    const off = spread[Math.min(spread.length - 1, Math.floor((i / r.positions.length) * spread.length))]
    fo.players.push(newPlayer(fo, t, rng, pos, t.roster + off + rng.int(-3, 3), rng.int(21, 34)))
  })
  fo.players.sort(() => rng.next() - 0.5)
  // Nudge ratings so the team is as good as it was.
  for (let i = 0; i < 6; i++) {
    const gap = t.roster - rosterOf(fo, t)
    if (Math.abs(gap) < 1) break
    for (const p of fo.players) p.rating = clamp(p.rating + gap, 35, 99)
  }
  // Pay what the old payroll setting paid.
  const want = Math.max(0, lg.payroll * ({ cheap: 0.7, average: 1, contender: 1.25, all_in: 1.6 }[t.payroll] ?? 1) - depthCost(t))
  const raw = fo.players.reduce((sum, p) => sum + (p.salary = marketSalary(t, p.rating, p.age)), 0)
  for (const p of fo.players) p.salary = Math.max(minSalary(t), Math.round((p.salary * want) / Math.max(1, raw)))
  if (r.cap === 'hard') {
    const over = payrollOf(fo, t) - capOf(t)
    if (over > 0) for (const p of fo.players) p.salary = Math.round(p.salary * (1 - over / Math.max(1, payrollOf(fo, t) - depthCost(t))))
  }
  const y = thisYear(s)
  if (r.draft) for (let k = 0; k < 3; k++) fo.picks.push({ year: y + k, round: 1 }, { year: y + k, round: 2 })
  refreshMarket(t, fo, rng)
  return fo
}

/** The draft class (or academy graduates), free agents (or transfer targets) and the trade block for this year. */
function refreshMarket(t: Team, fo: FrontOffice, rng: Rng) {
  const r = rulesOf(t)
  const lg = leagueOf(t)
  const noise = NOISE[fo.depts.scouting]
  const others = REAL_TEAMS.filter((x) => x.sport === t.sport && x.division === t.division && x.name !== t.name).map((x) => x.name)
  const colleges =
    t.sport === 'soccer'
      ? ['the academy']
      : t.sport === 'hockey'
        ? ['the OHL', 'Sweden', 'Boston College', 'Michigan', 'the WHL', 'Finland']
        : ['Alabama', 'Duke', 'Kentucky', 'LSU', 'Ohio State', 'UCLA', 'Texas', 'Stanford', 'France', 'Vanderbilt']
  fo.board = []
  fo.choice = undefined
  const count = r.draft ? 6 : Math.max(0, fo.facilities.academy) * 2
  // Earlier picks get better players; academy graduates get better with the academy.
  const top = r.draft ? r.rookieBase + Math.round(14 * (1 - (fo.slot - 1) / lg.teams)) : r.rookieBase + fo.facilities.academy * 5
  for (let i = 0; i < count; i++) {
    const rating = clamp(top + rng.int(-9, 5), 35, 90)
    const potential = clamp(rating + rng.int(6, 28), rating, 99)
    const guess = clamp(rating + rng.int(-noise, noise), 30, 95)
    fo.board.push({
      id: nid(fo),
      name: freshName(fo, rng),
      pos: rng.pick(r.positions),
      age: t.sport === 'soccer' ? rng.int(17, 19) : t.sport === 'basketball' ? rng.int(19, 21) : rng.int(19, 22),
      rating,
      potential,
      guess,
      ceiling: clamp(potential + rng.int(-noise, noise), guess, 99),
      from: rng.pick(colleges),
    })
  }
  // Free agents (US) or players other clubs will sell (soccer).
  fo.fa = []
  for (let i = 0; i < 6; i++) {
    const age = rng.int(23, 33)
    const rating = clamp(rng.int(60, 80) + (i === 0 ? rng.int(6, 14) : 0), 50, 97)
    const p = newPlayer(fo, t, rng, rng.pick(r.positions), rating, age)
    p.salary = Math.round(marketSalary(t, rating, age) * rng.float(1, 1.2))
    p.years = age >= 31 ? rng.int(1, 2) : rng.int(2, 5)
    fo.fa.push({ ...p, team: rng.pick(others), fee: t.sport === 'soccer' ? transferFee(t, p) : undefined })
  }
  fo.block = []
  for (let i = 0; i < 4; i++) {
    const age = rng.int(22, 31)
    const p = newPlayer(fo, t, rng, rng.pick(r.positions), clamp(rng.int(68, 92), 50, 97), age)
    p.salary = marketSalary(t, p.rating, age)
    fo.block.push({ ...p, team: rng.pick(others) })
  }
}

// ---------- Values ----------

/** Trade value in points: good, young and cheap is worth the most. A late first-round pick is about 20. */
export function playerValue(t: Team, p: Pick | Player): number {
  if ('round' in p) return p.round === 1 ? 33 : 5
  const r = rulesOf(t)
  const base = Math.max(0, (p.rating - 55) / 8) ** 2.2 * 4
  const ageF = p.age <= r.peak ? 1 + (r.peak - p.age) * 0.06 : Math.max(0.2, 1 - (p.age - r.peak) * 0.12)
  const surplus = 1 + Math.max(-0.5, Math.min(0.5, (marketSalary(t, p.rating, p.age) - p.salary) / Math.max(1, marketSalary(t, p.rating, p.age))))
  return Math.round(base * ageF * surplus + (p.potential - p.rating) / 4)
}

/** What a selling club wants for a player in soccer. */
export function transferFee(t: Team, p: Player) {
  const lg = leagueOf(t)
  const r = rulesOf(t)
  const x = Math.max(0, (p.rating - 50) / 47)
  const ageF = p.age <= 24 ? 1.3 : p.age <= r.peak + 2 ? 1 : Math.max(0.2, 1 - (p.age - r.peak - 2) * 0.2)
  return Math.round(lg.payroll * 0.8 * x ** 3 * ageF * Math.min(1.2, 0.6 + p.years * 0.15))
}

// ---------- Rules checks ----------

export function capProblem(t: Team, fo: FrontOffice, adding: number, dropping = 0, minimumOk = false): string | null {
  const r = rulesOf(t)
  const after = payrollOf(fo, t) + adding - dropping
  if (r.cap === 'hard' && after > capOf(t)) return `Over the ${fmtMoney(capOf(t))} hard cap by ${fmtMoney(after - capOf(t))}. Cut or trade someone first`
  if (r.cap === 'soft' && after > capOf(t) && !minimumOk) {
    if (payrollOf(fo, t) > apron(t) && adding > minSalary(t) * 1.5) return 'Over the second apron: you can only sign players for the minimum'
    if (adding - dropping > midLevel(t)) return `Over the cap: you can only add up to the ${fmtMoney(midLevel(t))} mid-level exception, or match salaries in a trade`
  }
  return null
}

export const rosterFull = (t: Team, fo: FrontOffice) => fo.players.length >= rulesOf(t).size + 3

// ---------- The yearly cycle ----------

const devOf = (t: Team, fo: FrontOffice) => fo.depts.analytics * 0.4 + fo.facilities.training * 0.5 + (t.coach.skill - 50) / 40 + (t.coach.style === 'developer' ? 0.6 : 0)

/** Before the games: players age and develop, some get hurt. Returns the team's quality for the season. */
export function foPreseason(s: GameState, t: Team, rng: Rng): number {
  const fo = t.fo!
  const r = rulesOf(t)
  const med = [1, 0.8, 0.62, 0.48][fo.depts.medical] * (1 - fo.facilities.training * 0.08)
  for (const p of fo.players) {
    p.age += 1
    if (p.age <= r.peak) p.rating = clamp(p.rating + Math.max(0, Math.round((p.potential - p.rating) * rng.float(0.1, 0.35) + devOf(t, fo) * rng.next())), 0, p.potential)
    else if (p.age > r.peak + 2) p.rating = clamp(p.rating - Math.round(rng.int(1, 4) * (0.7 + med * 0.3)))
    else p.rating = clamp(p.rating + rng.int(-2, 2))
    p.injury = rng.chance(0.14 * med * (p.age > 31 ? 1.4 : 1)) ? Math.round(rng.float(0.1, p.age > 31 ? 0.8 : 0.6) * med * 100) / 100 : undefined
  }
  const hurt = fo.players.filter((p) => (p.injury ?? 0) >= 0.4).sort((a, b) => b.rating - a.rating)[0]
  if (hurt && hurt.rating >= 75) addLog(s, `${hurt.name}, the ${t.name}' ${hurt.pos}, got hurt and missed most of the season.`, 'bad')
  return rosterOf(fo, t)
}

/** Extra wins from the front office itself. */
export const foEdge = (fo: FrontOffice) => fo.depts.analytics * 1.2 + (gmSkill(fo, 'analytics') - 60) / 20 - (fo.penalty ?? 0)

/** Money from TV, patches, naming, concerts, suites and the district, and the costs of running it all. */
export function foMoney(s: GameState, t: Team, rng: Rng, revenue: number): { revenue: number; costs: number; tax: number; note?: string } {
  const fo = t.fo!
  const lg = leagueOf(t)
  let rev = 0
  let costs = fo.gm.salary + (Object.keys(fo.depts) as Dept[]).reduce((sum, d) => sum + deptCost(t, fo.depts[d]), 0)
  const local = localTv(t)
  if (fo.tv === 'local') rev += local
  else if (fo.tv === 'streaming') {
    rev += Math.round(local * 0.55)
    t.fans = clamp(t.fans + 2)
  } else if (fo.tv === 'network' && fo.network?.outletId) {
    // A media company owns the channel: the team just collects its rights fee.
    rev += Math.round(local * 1.5)
  } else if (fo.tv === 'network') {
    const swing = 0.7 + (t.season ? t.season.wins / Math.max(1, t.season.wins + t.season.losses) : 0.5) * 0.8
    // Big-market channels live on cable fees from millions of homes (YES earns several times the Yankees' old TV deal).
    rev += Math.round(local * 3.6 * swing * rng.float(0.9, 1.1))
    costs += Math.round(local * 0.9)
  }
  if (fo.patch) rev += fo.patch.yearly
  if (fo.naming) rev += fo.naming.yearly
  rev += ownSponsorIncome(s, t)
  if (fo.concerts) {
    const c = concertRevenue(t)
    rev += c
    costs += Math.round(c * 0.55)
    t.stadium.quality = clamp(t.stadium.quality - 1)
  }
  // Suites: a share of the gate on top.
  rev += Math.round(lg.gate * fanMult(t) * [0, 0.15, 0.32][fo.facilities.suites])
  if (fo.districtDone) rev += Math.round(districtCost(t) * 0.07 * marketOf(t))
  // Luxury tax and spending rules.
  const pay = payrollOf(fo, t)
  let tax = 0
  let note: string | undefined
  const r = rulesOf(t)
  if (r.cap === 'soft' && pay > taxLine(t)) tax = Math.round((pay - taxLine(t)) * 1.75)
  if (r.cap === 'tax' && pay > taxLine(t)) tax = Math.round((pay - taxLine(t)) * 0.3)
  if (tax) note = `${fmtMoney(tax)} luxury tax`
  fo.penalty = undefined
  if (r.cap === 'none' && revenue > 0 && pay > (revenue + rev) * 0.85) {
    const fine = Math.round((pay - (revenue + rev) * 0.85) * 0.25)
    tax += fine
    fo.penalty = t.division === 1 ? 4 : 3
    fo.embargo = 1
    note = `Broke the spending rules: ${fmtMoney(fine)} fine, points deducted and a transfer embargo`
    addLog(
      s,
      `The ${t.name} spent ${Math.round((pay / (revenue + rev)) * 100)}% of revenue on the squad. The league fined the club ${fmtMoney(fine)}, deducted points and banned transfers for a year.`,
      'bad',
    )
  }
  fo.last = { revenue: rev, costs: costs + tax, tax, note }
  return { revenue: rev, costs: costs + tax, tax, note }
}

/** After the games: contracts run out, the draft, and next year's market. */
export function foOffseason(s: GameState, t: Team, rng: Rng, place: number) {
  const fo = t.fo!
  const r = rulesOf(t)
  const lg = leagueOf(t)
  const y = thisYear(s)
  // Contracts.
  const leaving: string[] = []
  const kept: string[] = []
  for (const p of fo.players) p.years -= 1
  contractOptions(s, t)
  fo.players = fo.players.filter((p) => {
    if (p.years > 0) return true
    // Your GM tries to keep good players whose deals run out, if the cap allows. Some test the market anyway.
    const ask = marketSalary(t, p.rating, p.age)
    if (
      fo.autoResign !== false &&
      p.rating >= 66 &&
      // Stars get kept even over budget: teams pay the tax before they lose their best player.
      (p.age <= r.peak + 4 || p.rating >= 82) &&
      !capProblem(t, fo, ask, p.salary, true) &&
      (payrollOf(fo, t) - p.salary + ask <= budgetOf(t) * 1.08 || p.rating >= 80) &&
      rng.chance(p.rating >= 80 ? 0.85 + gmSkill(fo, 'cap') / 1000 : 0.6 + gmSkill(fo, 'cap') / 400)
    ) {
      p.salary = ask
      p.years = p.age >= r.peak + 2 ? 2 : rng.int(3, 5)
      p.guar = undefined
      if (p.rating >= 85 && rng.chance(0.4)) p.ntc = true
      kept.push(p.name)
      return true
    }
    if (p.rating >= 72) leaving.push(`${p.name} (${p.rating})`)
    sendToLeague(s, fo, p, '')
    return false
  })
  if (kept.length) addLog(s, `${fo.gm.name} re-signed ${kept.join(', ')} for the ${t.name}.`, 'neutral')
  if (leaving.length) addLog(s, `${leaving.join(', ')} left the ${t.name} in free agency.`, 'bad')
  for (const d of fo.dead) d.years -= 1
  fo.dead = fo.dead.filter((d) => d.years > 0)
  for (const k of ['patch', 'naming'] as const) {
    const deal = fo[k]
    if (!deal) continue
    deal.years -= 1
    if (deal.years <= 0) {
      addLog(s, `The ${deal.brand} ${k === 'patch' ? 'jersey patch' : 'naming rights'} deal with the ${t.name} ran out.`, 'neutral')
      if (k === 'naming' && fo.oldName) t.stadium.name = fo.oldName
      delete fo[k]
    }
  }
  if (fo.district) {
    fo.district.yearsLeft -= 1
    if (fo.district.yearsLeft <= 0) {
      t.value += Math.round(fo.district.cost * 0.8)
      t.fans = clamp(t.fans + 4)
      fo.districtDone = true
      delete fo.district
      addLog(s, `The ${t.name}' new district opened around the ${leagueOf(t).venue.toLowerCase()}: restaurants, apartments, a hotel and a plaza for game days.`, 'good')
    }
  }
  if (fo.embargo) fo.embargo -= 1
  // The draft: worst teams pick first; the NBA's worst teams enter a lottery.
  if (r.draft) {
    const mine = fo.picks.filter((p) => p.year === y)
    for (const pick of mine) {
      if (pick.round === 2) {
        const p = newPlayer(fo, t, rng, rng.pick(r.positions), r.rookieBase - rng.int(4, 12), 21, true)
        p.salary = minSalary(t)
        p.years = 2
        if (!rosterFull(t, fo) && p.rating > Math.min(...fo.players.map((x) => x.rating), 99)) fo.players.push(p)
        continue
      }
      const pickOf = fo.board.find((p) => p.id === fo.choice) ?? [...fo.board].sort((a, b) => b.guess + b.ceiling / 4 + gmSkill(fo, 'scout') / 50 - (a.guess + a.ceiling / 4))[0]
      if (!pickOf) continue
      const slot = pick.from ? Math.ceil(lg.teams / 2) : fo.slot
      const rookie: Player = {
        id: pickOf.id,
        name: pickOf.name,
        pos: pickOf.pos,
        age: pickOf.age,
        rating: pickOf.rating,
        potential: pickOf.potential,
        salary: Math.max(minSalary(t), Math.round(lg.payroll * 0.05 * (1 - (slot - 1) / lg.teams))),
        years: 4,
        homegrown: true,
      }
      fo.players.push(rookie)
      if (rookie.id.startsWith('kid:')) kidDrafted(s, rookie.id.slice(4), t.name, `Your own team drafted ${rookie.name.replace(/ \(your (son|daughter)\)$/, '')}: the ${t.name} took them with the ${ordinalOf(slot)} pick.`)
      addLog(
        s,
        `With the ${ordinalOf(slot)} pick, the ${t.name} took ${rookie.name}, a ${rookie.pos} from ${pickOf.from}.${pickOf.guess - pickOf.rating >= 6 ? ' Some scouts think you reached.' : pickOf.rating - pickOf.guess >= 6 ? ' Looks like a steal.' : ''}`,
        'neutral',
      )
    }
    fo.picks = fo.picks.filter((p) => p.year > y)
    if (!fo.picks.some((p) => p.year === y + 3 && !p.from)) fo.picks.push({ year: y + 3, round: 1 }, { year: y + 3, round: 2 })
    const fromBottom = lg.teams + 1 - place
    fo.slot = r.starPower >= 1 && fromBottom >= lg.teams - 3 ? rng.int(1, 6) : Math.max(1, Math.min(lg.teams, lg.teams + 1 - fromBottom))
  } else {
    // The academy: graduates you chose to keep, or the best one.
    const keep = fo.board.find((p) => p.id === fo.choice) ?? [...fo.board].sort((a, b) => b.guess - a.guess)[0]
    if (keep && !rosterFull(t, fo)) {
      fo.players.push({ id: keep.id, name: keep.name, pos: keep.pos, age: keep.age, rating: keep.rating, potential: keep.potential, salary: minSalary(t), years: 3, homegrown: true })
      addLog(s, `${keep.name} came up from the ${t.name} academy into the first team.`, 'good')
    }
  }
  // Older players who fell off retire.
  fo.players = fo.players.filter((p) => !(p.age >= r.peak + 9 || (p.age >= r.peak + 5 && p.rating < 55 && rng.chance(0.5))))
  // Free agency: your GM spends up to the budget you set, best players first, then fills spots with role players.
  const budget = budgetOf(t)
  const signed: string[] = []
  let filled = 0
  const pool = [...fo.fa.filter((p) => !p.fee || !fo.embargo)]
  if (!s.sportsWorld?.pro?.[t.sport])
    for (let i = 0; i < 4; i++) {
      const age = rng.int(24, 32)
      pool.push({ ...newPlayer(fo, t, rng, rng.pick(r.positions), rng.int(58, 76), age), team: '' })
    }
  pool.sort((a, b) => b.rating - a.rating)
  for (const p of pool) {
    if (fo.players.length >= r.size + 2) break
    const room = budget - payrollOf(fo, t)
    if (p.salary > room || capProblem(t, fo, p.salary)) continue
    if (fo.players.length >= r.size && p.rating <= Math.min(...fo.players.map((x) => x.rating))) continue
    // Soccer clubs pay a fee too; the GM only buys if the club can afford it out of the budget headroom.
    if (p.fee && p.fee > room * 2) continue
    const player = withoutMarket(p)
    fo.players.push({ ...player, years: player.years || rng.int(1, 4) })
    takeFromLeague(fo, player.id)
    if (p.fee) t.lastYear.costs += p.fee
    fo.fa = fo.fa.filter((x) => x.id !== p.id)
    if (p.rating >= 72) signed.push(`${p.name} (${p.rating})`)
  }
  while (fo.players.length < r.size) {
    const age = rng.int(24, 32)
    const p = newPlayer(fo, t, rng, r.positions[fo.players.length % r.positions.length], 52 + Math.round(fo.gm.skill / 10) + rng.int(-5, 5), age)
    p.salary = Math.min(p.salary, Math.max(minSalary(t), Math.round(minSalary(t) * 2)))
    p.years = rng.int(1, 2)
    fo.players.push(p)
    filled++
  }
  if (signed.length) addLog(s, `${fo.gm.name} signed ${signed.join(', ')} for the ${t.name}.`, 'good')
  if (filled) addLog(s, `${fo.gm.name} filled ${filled} open roster spot${filled === 1 ? '' : 's'} on the ${t.name} with cheap role players.`, 'neutral')
  refreshMarket(t, fo, rng)
  if (r.draft) ageLeague(s, t, rng)
}

const ordinalOf = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`

/** Your own companies' deals with this team: money in for the team. */
export function ownSponsorIncome(s: GameState, t: Team) {
  return (s.sponsorships ?? []).filter((d) => d.target === `team:${t.realId ?? t.id}` && d.payer !== 'me').reduce((sum, d) => sum + d.yearly, 0)
}

// ---------- Offers ----------

export function patchOffers(s: GameState, t: Team): BrandDeal[] {
  if (!PATCH_BRANDS[t.sport].length) return []
  const rng = seedFor(t, s, 202)
  const v = patchValue(t, marketOf(t))
  return [0, 1, 2]
    .map(() => ({ brand: rng.pick(PATCH_BRANDS[t.sport]), yearly: Math.round(v * rng.float(0.8, 1.15)), years: rng.int(3, 7) }))
    .filter((d, i, all) => all.findIndex((x) => x.brand === d.brand) === i)
}
export function namingOffers(s: GameState, t: Team): BrandDeal[] {
  const rng = seedFor(t, s, 303)
  const v = namingValue(t, marketOf(t))
  return [0, 1, 2]
    .map(() => ({ brand: rng.pick(NAMING_BRANDS), yearly: Math.round(v * rng.float(0.8, 1.2)), years: rng.int(10, 20) }))
    .filter((d, i, all) => all.findIndex((x) => x.brand === d.brand) === i)
}

// ---------- Trades ----------

/** What the other team wants for a player: picks first, then young players, never your two best. */
export function tradeAsk(t: Team, fo: FrontOffice, targetId: string): { picks: Pick[]; players: Player[]; value: number; ask: number } | null {
  const target = fo.block.find((p) => p.id === targetId)
  if (!target) return null
  const ask = Math.round(playerValue(t, target) * (1.2 - gmSkill(fo, 'dealmaker') / 400))
  const best = [...fo.players]
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 2)
    .map((p) => p.id)
  const assets: (Pick | Player)[] = [...fo.picks.slice().sort((a, b) => b.year - a.year), ...fo.players.filter((p) => !best.includes(p.id)).sort((a, b) => playerValue(t, a) - playerValue(t, b))]
  const picks: Pick[] = []
  const players: Player[] = []
  let value = 0
  for (const a of assets) {
    if (value >= ask) break
    const v = playerValue(t, a)
    if (v <= 0) continue
    value += v
    if ('round' in a) picks.push(a)
    else players.push(a)
  }
  // Try to drop the smallest piece that isn't needed.
  for (const list of [players, picks] as (Pick | Player)[][]) {
    for (let i = list.length - 1; i >= 0; i--) {
      const v = playerValue(t, list[i])
      if (value - v >= ask) {
        value -= v
        list.splice(i, 1)
      }
    }
  }
  return { picks, players, value, ask }
}

// ---------- Actions ----------

export type FrontOfficeAction =
  | { type: 'fo_open'; teamId: string }
  | { type: 'fo_gm'; teamId: string; tier: GmTier }
  | { type: 'fo_dept'; teamId: string; dept: Dept; level: number }
  | { type: 'fo_facility'; teamId: string; facility: Facility }
  | { type: 'fo_draft'; teamId: string; prospectId: string }
  | { type: 'fo_sign'; teamId: string; playerId: string; overpay: boolean }
  | { type: 'fo_release'; teamId: string; playerId: string }
  | { type: 'fo_extend'; teamId: string; playerId: string }
  | { type: 'fo_trade'; teamId: string; targetId: string }
  | { type: 'fo_shop'; teamId: string; playerId: string }
  | { type: 'fo_tv'; teamId: string; tv: TvDeal }
  | { type: 'fo_patch'; teamId: string; i: number }
  | { type: 'fo_naming'; teamId: string; i: number }
  | { type: 'fo_concerts'; teamId: string; on: boolean }
  | { type: 'fo_district'; teamId: string }
  | { type: 'fo_auto'; teamId: string; on: boolean }
  | { type: 'fo_deal'; teamId: string; partner: string; get: string[]; give: string[] }
  | { type: 'fo_offer'; teamId: string; playerId: string; offer: Offer }

export const FRONT_OFFICE_TYPES: string[] = [
  'fo_open',
  'fo_gm',
  'fo_dept',
  'fo_facility',
  'fo_draft',
  'fo_sign',
  'fo_release',
  'fo_extend',
  'fo_trade',
  'fo_shop',
  'fo_tv',
  'fo_patch',
  'fo_naming',
  'fo_concerts',
  'fo_district',
  'fo_auto',
  'fo_deal',
  'fo_offer',
]
/** Hiring a GM and renaming the stadium happen once a year. */
export const frontOfficeKey = (a: FrontOfficeAction) => (a.type === 'fo_gm' || a.type === 'fo_naming' || a.type === 'fo_patch' ? `${a.type}:${a.teamId}` : null)

const teamIn = (g: GameState, id: string) => sportsOf(g).teams.find((x) => x.id === id)
const foIn = (g: GameState, id: string) => teamIn(g, id)!.fo!
const no = (text: string): Outcome => ({ text, tone: 'bad' })

export const extensionAsk = (t: Team, p: Player) => Math.round(marketSalary(t, Math.min(99, p.rating + (p.age < rulesOf(t).peak ? 3 : 0)), p.age) * 1.05)
export const releaseCost = (t: Team, p: Player) => Math.round(p.salary * Math.max(0, p.years - (p.opt === 'team' ? 1 : 0)) * (p.guar ?? rulesOf(t).guaranteed))

export function frontOfficeAction(s: GameState, rng: Rng, a: FrontOfficeAction): Outcome | null {
  const t = sportsOf(s).teams.find((x) => x.id === a.teamId)
  if (!t || !runs(t)) return null
  if (a.type === 'fo_open') {
    if (t.fo) return null
    return {
      text: `You walked into the ${t.name}' front office. From now on you run the roster yourself: contracts, the cap, the draft and trades.`,
      tone: 'good',
      apply: (g) => void (teamIn(g, t.id)!.fo = initFrontOffice(g, teamIn(g, t.id)!)),
    }
  }
  const fo = t.fo
  if (!fo) return null
  const share = shareOf(t)
  const lg = leagueOf(t)
  const r = rulesOf(t)
  switch (a.type) {
    case 'fo_deal':
      return dealAction(s, rng, t, a.partner, a.get, a.give)
    case 'fo_offer':
      return offerAction(s, rng, t, a.playerId, a.offer)
    case 'fo_gm': {
      const fee = gmFee(t, a.tier)
      if (s.money < fee) return null
      const [lo, hi] = GM_TIERS[a.tier].skill
      const skill = rng.int(lo, hi)
      const name = playerName(rng)
      return {
        text: `You hired ${name} as general manager of the ${t.name}${fo.gm.skill ? `, replacing ${fo.gm.name}` : ''}. ${skill >= 85 ? 'Rival GMs groaned.' : skill >= 70 ? 'A respected hire.' : 'A steady hand.'}`,
        tone: 'good',
        money: -fee,
        apply: (g) => void (foIn(g, t.id).gm = { name, skill, salary: gmSalary(t, skill) }),
      }
    }
    case 'fo_dept': {
      if (a.level < 0 || a.level > 3 || a.level === fo.depts[a.dept]) return null
      return {
        text: `${DEPTS[a.dept].label}: ${DEPTS[a.dept].levels[a.level].toLowerCase()}. It costs ${fmtMoney(deptCost(t, a.level))} a year.`,
        tone: 'neutral',
        apply: (g) => void (foIn(g, t.id).depts[a.dept] = a.level),
      }
    }
    case 'fo_facility': {
      const f = FACILITIES[a.facility]
      const lvl = fo.facilities[a.facility]
      if (lvl >= 2) return null
      if (a.facility === 'academy' && t.sport !== 'soccer') return null
      const cost = Math.round(facilityCost(t, a.facility) * share)
      if (s.money < cost) return null
      return {
        text: `You built ${aOrAnLower(f.levels[lvl + 1])} for the ${t.name}${share < 1 ? `. Your share of the bill: ${fmtMoney(cost)}` : ` for ${fmtMoney(cost)}`}.`,
        tone: 'good',
        money: -cost,
        apply: (g) => {
          const x = teamIn(g, t.id)!
          x.fo!.facilities[a.facility] = lvl + 1
          x.value += Math.round(facilityCost(t, a.facility) * 0.7)
        },
      }
    }
    case 'fo_draft': {
      const p = fo.board.find((x) => x.id === a.prospectId)
      if (!p) return null
      return {
        text: r.draft ? `You told ${fo.gm.name} to take ${p.name} if he's there at your pick.` : `${p.name} will be promoted from the academy this summer.`,
        tone: 'neutral',
        apply: (g) => void (foIn(g, t.id).choice = p.id),
      }
    }
    case 'fo_sign': {
      const p = fo.fa.find((x) => x.id === a.playerId)
      if (!p) return null
      if (rosterFull(t, fo)) return no('The roster is full. Release or trade someone first.')
      if (fo.embargo && p.fee) return no('The club is under a transfer embargo this year.')
      const salary = Math.round(p.salary * (a.overpay ? 1.2 : 1))
      const problem = capProblem(t, fo, salary)
      if (problem) return no(`${problem}.`)
      const fee = Math.round((p.fee ?? 0) * share)
      if (s.money < fee) return null
      const win = t.season ? t.season.wins / Math.max(1, t.season.wins + t.season.losses) : 0.5
      const odds = Math.min(0.97, 0.35 + win * 0.3 + (t.fans - 50) / 200 + gmSkill(fo, 'recruiter') / 400 + fo.facilities.training * 0.04 + (a.overpay ? 0.35 : 0) - (p.rating >= 85 ? 0.1 : 0))
      if (!rng.chance(odds)) {
        return {
          text: `${p.name} ${p.fee ? `chose ${p.team === t.name ? 'another club' : 'to stay put'}` : `signed with the ${p.team}`} instead.${a.overpay ? '' : ' Paying more might have done it.'}`,
          tone: 'bad',
          apply: (g) => void (foIn(g, t.id).fa = foIn(g, t.id).fa.filter((x) => x.id !== p.id)),
        }
      }
      return {
        text: p.fee
          ? `The ${t.name} bought ${p.name} from ${p.team} for ${fmtMoney(p.fee)} and pay him ${fmtMoney(salary)} a year for ${p.years} years.${share < 1 ? ` Your share of the fee: ${fmtMoney(fee)}.` : ''}`
          : `${p.name} signed with the ${t.name}: ${p.years} years, ${fmtMoney(salary)} a year.`,
        tone: 'good',
        money: -fee,
        apply: (g) => {
          const x = teamIn(g, t.id)!
          x.fo!.fa = x.fo!.fa.filter((y) => y.id !== p.id)
          const player = withoutMarket(p)
          x.fo!.players.push({ ...player, salary })
          x.roster = rosterOf(x.fo!, x)
          if (p.rating >= 85) x.fans = clamp(x.fans + 4)
        },
      }
    }
    case 'fo_release': {
      const p = fo.players.find((x) => x.id === a.playerId)
      if (!p) return null
      const owed = releaseCost(t, p)
      return {
        text: `You released ${p.name}. ${owed ? `The team still owes him ${fmtMoney(owed)}, spread over ${p.years} year${p.years === 1 ? '' : 's'}, and it counts against the cap.` : 'Nothing left to pay.'}`,
        tone: 'neutral',
        apply: (g) => {
          const x = teamIn(g, t.id)!
          x.fo!.players = x.fo!.players.filter((y) => y.id !== p.id)
          sendToLeague(g, x.fo!, p, '')
          if (owed) x.fo!.dead.push({ name: p.name, yearly: Math.round(owed / p.years), years: p.years })
          x.roster = rosterOf(x.fo!, x)
        },
      }
    }
    case 'fo_extend': {
      const p = fo.players.find((x) => x.id === a.playerId)
      if (!p || p.years > 2) return null
      const ask = extensionAsk(t, p)
      const years = p.age >= r.peak + 4 ? 1 : p.age >= r.peak + 2 ? 2 : 4
      const problem = capProblem(t, fo, ask, p.salary, true)
      if (problem && r.cap === 'hard') return no(`${problem}.`)
      return {
        text: `${p.name} signed an extension: ${years} more year${years === 1 ? '' : 's'} at ${fmtMoney(ask)} a year${p.homegrown ? '. The fans love that he stays' : ''}.`,
        tone: 'good',
        apply: (g) => {
          const y = foIn(g, t.id).players.find((x) => x.id === p.id)!
          y.salary = ask
          y.years += years
          if (p.homegrown) teamIn(g, t.id)!.fans = clamp(teamIn(g, t.id)!.fans + 2)
        },
      }
    }
    case 'fo_trade': {
      const target = fo.block.find((x) => x.id === a.targetId)
      const deal = tradeAsk(t, fo, a.targetId)
      if (!target || !deal) return null
      if (deal.value < deal.ask) return no(`The ${target.team} want more than you have to give for ${target.name}.`)
      const out = deal.players.reduce((sum, p) => sum + p.salary, 0)
      const problem = capProblem(t, fo, target.salary, out)
      if (problem && !(r.cap === 'soft' && target.salary <= out * 1.25 + minSalary(t))) return no(`${problem}.`)
      const gave = [...deal.players.map((p) => `${p.name} (${p.rating})`), ...deal.picks.map((p) => `a ${p.year} ${p.round === 1 ? 'first' : 'second'}-round pick`)]
      return {
        text: `Trade! The ${t.name} got ${target.name} (${target.pos}, ${target.rating}) from the ${target.team} for ${gave.join(', ') || 'nothing much'}.`,
        tone: 'good',
        apply: (g) => {
          const x = teamIn(g, t.id)!
          const f = x.fo!
          f.block = f.block.filter((y) => y.id !== target.id)
          f.players = f.players.filter((y) => !deal.players.some((p) => p.id === y.id))
          f.picks = f.picks.filter((y) => !deal.picks.some((p) => p.year === y.year && p.round === y.round && p.from === y.from))
          const player = withoutMarket(target)
          f.players.push(player)
          takeFromLeague(f, player.id)
          for (const p of deal.players) sendToLeague(g, f, p, target.team)
          x.roster = rosterOf(f, x)
        },
      }
    }
    case 'fo_shop': {
      const p = fo.players.find((x) => x.id === a.playerId)
      if (!p) return null
      const others = REAL_TEAMS.filter((x) => x.sport === t.sport && x.division === t.division && x.name !== t.name)
      const buyer = rng.pick(others).name
      if (t.sport === 'soccer') {
        const fee = Math.round(transferFee(t, p) * rng.float(0.85, 1.1))
        const mine = Math.round(fee * share)
        return {
          text: `You sold ${p.name} to ${buyer} for ${fmtMoney(fee)}${share < 1 ? ` (your share ${fmtMoney(mine)})` : ''}.${p.homegrown ? ' Pure profit on an academy player.' : ''}`,
          tone: 'good',
          money: mine,
          apply: (g) => {
            const x = teamIn(g, t.id)!
            x.fo!.players = x.fo!.players.filter((y) => y.id !== p.id)
            sendToLeague(g, x.fo!, p, buyer)
            x.roster = rosterOf(x.fo!, x)
            if (p.rating >= 80) x.fans = clamp(x.fans - 3)
          },
        }
      }
      const v = playerValue(t, p)
      const y = thisYear(s) + 1
      const got: Pick[] =
        v >= 30
          ? [
              { year: y, round: 1, from: buyer },
              { year: y + 1, round: 2, from: buyer },
            ]
          : v >= 14
            ? [{ year: y, round: 1, from: buyer }]
            : v >= 3
              ? [{ year: y, round: 2, from: buyer }]
              : []
      return {
        text: `You traded ${p.name} to the ${buyer} for ${got.length ? got.map((x) => `a ${x.year} ${x.round === 1 ? 'first' : 'second'}`).join(' and ') + '-round pick' : 'cap space'}. His ${fmtMoney(p.salary)} salary is off the books.`,
        tone: 'neutral',
        apply: (g) => {
          const x = teamIn(g, t.id)!
          x.fo!.players = x.fo!.players.filter((z) => z.id !== p.id)
          sendToLeague(g, x.fo!, p, buyer)
          x.fo!.picks.push(...got)
          x.roster = rosterOf(x.fo!, x)
        },
      }
    }
    case 'fo_tv': {
      if (a.tv === fo.tv || (!LOCAL_TV[t.sport] && a.tv !== 'national')) return null
      const cost = a.tv === 'network' && !fo.network ? Math.round(networkCost(t) * share) : 0
      if (s.money < cost) return null
      const name = `${t.name.split(' ').slice(-1)[0]} Network`
      return {
        text:
          a.tv === 'network'
            ? `${fo.network ? 'Your games are back on' : `You launched ${name} for ${fmtMoney(cost)}. Your games are on`} your own channel.`
            : `Local games: ${TV_DEALS[a.tv].label.toLowerCase()}.`,
        tone: 'neutral',
        money: -cost,
        apply: (g) => {
          const x = teamIn(g, t.id)!
          x.fo!.tv = a.tv
          // Leaving a company-owned network ends the rights deal.
          if (a.tv !== 'network' && x.fo!.network?.outletId) {
            dropTeam(g, t.id)
            delete x.fo!.network
          }
          if (a.tv === 'network' && !x.fo!.network) {
            x.fo!.network = { name, built: thisYear(g) }
            x.value += Math.round(networkCost(t) * 1.2)
          }
        },
      }
    }
    case 'fo_patch':
    case 'fo_naming': {
      const kind = a.type === 'fo_patch' ? 'patch' : 'naming'
      if (fo[kind] || (s.sponsorships ?? []).some((d) => d.target === `team:${t.realId ?? t.id}` && d.kind === kind)) return null
      const offer = (kind === 'patch' ? patchOffers(s, t) : namingOffers(s, t))[a.i]
      if (!offer) return null
      const venue = `${offer.brand} ${lg.venue}`
      return {
        text:
          kind === 'patch'
            ? `${offer.brand} will be on the ${t.name}' ${t.sport === 'soccer' ? 'shirts' : 'jerseys'} for ${offer.years} years at ${fmtMoney(offer.yearly)} a year.`
            : `The stadium is now ${venue}: ${fmtMoney(offer.yearly)} a year for ${offer.years} years.${t.stadium.name.startsWith(s.character.lastName) ? ' Your name comes off the building.' : ''}`,
        tone: 'good',
        apply: (g) => {
          const x = teamIn(g, t.id)!
          x.fo![kind] = { ...offer }
          if (kind === 'naming') {
            x.fo!.oldName = x.stadium.name
            x.stadium.name = venue
          }
        },
      }
    }
    case 'fo_concerts': {
      if (a.on === fo.concerts) return null
      return {
        text: a.on
          ? `${t.stadium.name} will host concerts and events on off days: about ${fmtMoney(concertRevenue(t))} a year, and a bit more wear on the building.`
          : 'No more concerts. The grounds crew is relieved.',
        tone: 'neutral',
        apply: (g) => void (foIn(g, t.id).concerts = a.on),
      }
    }
    case 'fo_auto': {
      if (a.on === (fo.autoResign !== false)) return null
      return {
        text: a.on
          ? `${fo.gm.name} will try to re-sign good players when their contracts run out.`
          : `Every expiring contract is yours to decide: extend players before their last year ends, or they walk.`,
        tone: 'neutral',
        apply: (g) => void (foIn(g, t.id).autoResign = a.on),
      }
    }
    case 'fo_district': {
      if (fo.district || fo.districtDone) return null
      const cost = Math.round(districtCost(t) * share)
      if (s.money < cost) return null
      return {
        text: `You broke ground on a district around ${t.stadium.name}: bars, restaurants, apartments and a hotel, open year round like The Battery in Atlanta. ${fmtMoney(cost)}${share < 1 ? ' for your share' : ''}, about 3 years.`,
        tone: 'good',
        money: -cost,
        apply: (g) => void (foIn(g, t.id).district = { yearsLeft: 3, cost: districtCost(t) }),
      }
    }
  }
  return null
}

const aOrAnLower = (w: string) => `${/^[aeiou]/i.test(w) ? 'an' : 'a'} ${w.toLowerCase()}`
export const leagueRule = (t: Team) => rulesOf(t).capRule
export const hasLocalTv = (t: Team) => LOCAL_TV[t.sport] > 0

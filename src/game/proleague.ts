import { Rng, mixSeed } from './rng'
import { randomFirst, randomLast } from './nameIdeas'
import { LEAGUES, REAL_TEAMS, type Sport, type Team } from './sports'
import { NOISE, SPORT_RULES, type FrontOffice, type Player, type Target } from './frontoffice'
import { PEAK, REAL_STARS, STATS, addCareer, production, statLine, type Line, type StatYear } from './leaguestats'
import type { GameState } from './types'
import type { SportsWorld } from './sportsworld'
import { addLog } from './util'
import { afterDraft, declares, declaredKids, eligible, kidDrafted, perceived, toLeague, yoursIn, type CSport, type Prospect } from './college'
import type { KidSport } from './youth'

// ---------- Full pro leagues: every roster spot on every team, followed year to year ----------
//
// About 5,400 players across the NFL, NBA, MLB, NHL and the three English divisions. To keep saves small:
// - A player's rating isn't stored: it comes from his peak, the age he peaks at and a small yearly wobble,
//   so a player object only changes when he moves, signs or retires, and past years share it.
// - Season stat lines are only stored for notable players (stars, award winners, real players). Everyone
//   else's seasons are rebuilt the same way every time from his rating, his team's record and a fixed seed.

const fclamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

/** A league player. Short keys: thousands of these go into every save. */
export interface LP {
  id: string
  /** Fixed seed for his yearly wobble and his season lines. */
  s: number
  name: string
  pos: string
  born: number
  /** Peak rating and the age he peaks at. */
  pk: number
  pa: number
  /** Team name, or '' for a free agent. */
  team: string
  sal: number
  /** Last season of his contract. */
  until: number
  /** Where he played: [first season, team] for each stop. */
  st: [number, string][]
  real?: 1
  ntc?: 1
  /** Draft slot, like "2031 1st round, 4th overall". */
  dr?: string
  /** College or academy he came from. */
  from?: string
  /** League awards, like "2031 MVP". */
  aw?: string[]
  /** Seasons he played for one of your teams: they can't be rebuilt, so they're kept. */
  fl?: StatYear[]
  /** Hall of Fame case, worked out when he retires. */
  hs?: number
  /** One of your kids (their person id). */
  kid?: string
  /** Retired after this season. */
  ret?: number
}

export interface HofRow {
  year: number
  name: string
  pos: string
  team: string
  note: string
  real?: boolean
}
export interface DraftRow {
  id?: string
  round: number
  pick: number
  team: string
  name: string
  pos: string
  from: string
  rating: number
  pk: number
}

export interface ProLeague {
  sport: Sport
  year: number
  players: LP[]
  /** Notable retired players, kept for the record and the Hall of Fame. */
  retired: LP[]
  hof: HofRow[]
  /** Hall of Fame: ids already in. */
  hofIds: string[]
  /** Each season's team results: division + win share (2.55 = second division, 55%). */
  rec: Record<number, Record<string, number>>
  /** Moves by year: signings, trades, retirements. */
  tx: Record<number, string[]>
  drafts: Record<number, DraftRow[]>
  /** Each season's leaders: stat key to [name, team, value]. */
  leaders: Record<number, Record<string, [string, string, number][]>>
  next: number
  /** Draft strength correction that keeps the league's talent level steady over decades. */
  adj: number
}

// ---------- Rosters ----------

const ROSTER: Record<Sport, [string, number][]> = {
  football: [['QB', 3], ['RB', 4], ['WR', 6], ['TE', 3], ['OT', 4], ['OG', 4], ['C', 2], ['EDGE', 5], ['DT', 5], ['LB', 6], ['CB', 6], ['S', 4], ['K', 1]],
  basketball: [['PG', 3], ['SG', 3], ['SF', 3], ['PF', 3], ['C', 3]],
  baseball: [['SP', 5], ['RP', 7], ['C', 2], ['1B', 2], ['2B', 2], ['SS', 2], ['3B', 2], ['LF', 1], ['CF', 1], ['RF', 1], ['DH', 1]],
  hockey: [['C', 5], ['LW', 4], ['RW', 5], ['D', 7], ['G', 2]],
  soccer: [['GK', 3], ['CB', 5], ['RB', 2], ['LB', 2], ['DM', 2], ['CM', 4], ['AM', 2], ['RW', 2], ['LW', 1], ['ST', 2]],
}
export const BAG: Record<Sport, string[]> = Object.fromEntries(Object.entries(ROSTER).map(([k, v]) => [k, v.flatMap(([pos, n]) => Array(n).fill(pos) as string[])])) as Record<Sport, string[]>
export const ROSTER_SIZE: Record<Sport, number> = Object.fromEntries(Object.entries(ROSTER).map(([k, v]) => [k, v.reduce((a, [, n]) => a + n, 0)])) as Record<Sport, number>
const ROUNDS: Record<Sport, number> = { football: 7, basketball: 2, baseball: 5, hockey: 4, soccer: 0 }
const DRAFT_AGE: Record<Sport, [number, number]> = { football: [21, 23], basketball: [19, 21], baseball: [21, 23], hockey: [18, 20], soccer: [17, 18] }
const HOF_WAIT: Record<Sport, number> = { football: 5, basketball: 4, baseball: 5, hockey: 3, soccer: 5 }
const HOF_NAME: Record<Sport, string> = {
  football: 'Pro Football Hall of Fame',
  basketball: 'Naismith Basketball Hall of Fame',
  baseball: 'Baseball Hall of Fame',
  hockey: 'Hockey Hall of Fame',
  soccer: 'Premier League Hall of Fame',
}
export const hofName = (sport: Sport) => HOF_NAME[sport]
const COLLEGES: Record<Sport, string[]> = {
  football: ['Alabama', 'Georgia', 'Ohio State', 'Michigan', 'LSU', 'Texas', 'Oregon', 'Clemson', 'USC', 'Penn State', 'Notre Dame', 'Florida', 'Miami', 'Oklahoma', 'Tennessee', 'Wisconsin', 'Iowa', 'Utah', 'Boise State', 'North Dakota State'],
  basketball: ['Duke', 'Kentucky', 'Kansas', 'North Carolina', 'UConn', 'Gonzaga', 'UCLA', 'Arizona', 'Michigan State', 'Villanova', 'Houston', 'Auburn', 'Baylor', 'Real Madrid (Spain)', 'France (pro)', 'Australia (NBL)', 'G League Ignite'],
  baseball: ['Vanderbilt', 'LSU', 'Florida', 'Stanford', 'Arkansas', 'Texas', 'Wake Forest', 'Oregon State', 'TCU', 'a Florida high school', 'a California high school', 'Dominican Republic', 'Venezuela', 'Japan (NPB)'],
  hockey: ['the OHL', 'the WHL', 'the QMJHL', 'Sweden (SHL)', 'Finland (Liiga)', 'Boston College', 'Michigan', 'Minnesota', 'Denver', 'Boston University', 'the U.S. NTDP', 'Russia (KHL)', 'Czechia'],
  soccer: ['the academy'],
}

const PRE = (gap: number) => (gap <= 0 ? 0 : 3 * Math.min(gap, 15) - 0.08 * Math.min(gap, 15) ** 2)
const POST = (gap: number) => 0.9 * Math.max(0, gap) ** 1.6

function targetOf(p: { pk: number; pa: number }, age: number) {
  if (age < p.pa) return p.pk - PRE(p.pa - age)
  if (age > p.pa + 2) return p.pk - POST(age - p.pa - 2)
  return p.pk
}
const wobble = (s: number, year: number) => ((mixSeed(s, year) % 1000) / 1000) * 4 - 2

// Ratings are worked out often: each player object remembers its last two (under a symbol, so saves skip it).
const RC = Symbol('rating')
type Cached = { [RC]?: [number, number, number, number] }
/** A league player's rating in a given season. */
export function rateOf(p: Pick<LP, 's' | 'pk' | 'pa' | 'born'>, year: number) {
  const c = (p as Cached)[RC]
  if (c) {
    if (c[0] === year) return c[1]
    if (c[2] === year) return c[3]
  }
  const r = Math.max(20, Math.min(99, Math.round(targetOf(p, year - p.born) + wobble(p.s, year))))
  ;(p as Cached)[RC] = c && c[0] > c[2] ? [year, r, c[0], c[1]] : [year, r, c?.[2] ?? -1, c?.[3] ?? 0]
  return r
}
/** The peak that gives this rating at this age. */
function peakFor(rating: number, age: number, pa: number) {
  return age < pa ? rating + PRE(pa - age) : age > pa + 2 ? rating + POST(age - pa - 2) : rating
}

const hash = (str: string) => {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619)
  return h >>> 0
}

const keyOf = (sport: Sport, div: number) => (sport === 'soccer' ? `soccer${div}` : sport)

/** What a player of this rating earns in this league. */
export function salaryFor(sport: Sport, div: number, rating: number, age: number) {
  const lg = LEAGUES[keyOf(sport, div)]
  const r = SPORT_RULES[sport]
  const x = Math.max(0, (rating - 45) / 52)
  const old = age > r.peak + 4 ? 0.8 : 1
  return Math.max(Math.round(lg.payroll * 0.006), Math.round(lg.payroll * r.maxShare * x ** 1.8 * old))
}
const termFor = (age: number, rng: Rng) => (age >= 33 ? 1 : age >= 30 ? rng.int(1, 3) : rng.int(2, 5))

/** How good a roster is: the same weighting your own front office uses. */
export function rosterScore(sport: Sport, ratings: number[]) {
  const r = SPORT_RULES[sport]
  const slots = [...ratings].sort((a, b) => b - a).slice(0, r.size)
  while (slots.length < r.size) slots.push(48)
  let sum = 0
  let w = 0
  slots.forEach((v, i) => {
    const wt = 1 + r.starPower * Math.max(0, 1 - i / 4)
    sum += v * wt
    w += wt
  })
  return sum / w
}

export const teamsOf = (sport: Sport) => REAL_TEAMS.filter((t) => t.sport === sport)
const divOf = (w: SportsWorld, sport: Sport, id: string) => (sport === 'soccer' ? (w.division[id] ?? 1) : 1)

/** Teams you run yourself: their players live in your front office, not here. */
const runByYou = (s: GameState, sport: Sport) => (s.sports?.teams ?? []).filter((t) => t.sport === sport && t.fo)

function newName(rng: Rng) {
  return `${randomFirst('male', () => rng.next())} ${randomLast(() => rng.next())}`
}

function make(L: ProLeague, rng: Rng, o: { name?: string; pos: string; age: number; rating: number; team: string; year: number; div: number; real?: boolean }): LP {
  const s = rng.int(1, 2 ** 30)
  // Most players already in the league are close to what they'll become.
  const pa = Math.min(PEAK[L.sport] + rng.int(-2, 2), o.age + rng.int(0, 3))
  const born = o.year - o.age
  // Solve for the peak so his rating this season is exactly what was asked.
  const pk = Math.min(104, peakFor(o.rating - wobble(s, o.year), o.age, pa))
  return {
    id: `${L.sport[0]}${L.next++}`,
    s,
    name: o.name ?? newName(rng),
    pos: o.pos,
    born,
    pk: Math.round(pk),
    pa,
    team: o.team,
    sal: salaryFor(L.sport, o.div, o.rating, o.age),
    until: o.year + rng.int(0, 4),
    st: [[o.year, o.team]],
    real: o.real ? 1 : undefined,
  }
}

// ---------- Seeding: real stars on their real teams, everyone else made to match how good each team is ----------

export function seedLeague(s: GameState, w: SportsWorld, sport: Sport, year: number, rng: Rng): ProLeague {
  const L: ProLeague = { sport, year, players: [], retired: [], hof: [], hofIds: [], rec: {}, tx: {}, drafts: {}, leaders: {}, next: 1, adj: 0 }
  const r = SPORT_RULES[sport]
  const mine = new Set(runByYou(s, sport).map((t) => t.name))
  const stars: [string, string, string, number, number][] = sport === 'soccer' ? (REAL_STARS.soccer1 ?? []) : (REAL_STARS[sport as 'football'] ?? [])
  const spread = [18, 12, 7, 3, 0, -3, -6, -9, -12, -15]
  for (const t of teamsOf(sport)) {
    if (mine.has(t.name)) continue
    const str = w.strength[t.id] ?? 65
    const div = divOf(w, sport, t.id)
    const slots: { pos: string; rating: number; age: number; real?: [string, number] }[] = []
    r.positions.forEach((pos, i) => {
      const off = spread[Math.min(spread.length - 1, Math.floor((i / r.positions.length) * spread.length))]
      slots.push({ pos, rating: str + off + rng.int(-3, 3), age: rng.int(22, 33) })
    })
    // The rest of the roster: backups and depth.
    const left: Record<string, number> = Object.fromEntries(ROSTER[sport])
    for (const sl of slots) left[sl.pos] = (left[sl.pos] ?? 1) - 1
    for (const [pos, n] of Object.entries(left)) for (let i = 0; i < n; i++) slots.push({ pos, rating: str - 17 - rng.int(0, 12), age: rng.int(21, 31) })
    // Real stars take the starting spot at their position.
    for (const [name, team, pos, born, rating] of stars) {
      if (team !== t.name || year - born > 40) continue
      const drift = Math.max(0, year - 2026)
      const fade = year - born > PEAK[sport] + 3 ? Math.min(20, drift * 1.5) : 0
      const at = slots.findIndex((x) => x.pos === pos && !x.real)
      const sl = at >= 0 ? slots[at] : slots.filter((x) => !x.real).sort((a, b) => a.rating - b.rating)[0]
      Object.assign(sl, { pos, rating: Math.round(rating - fade), age: year - born, real: [name, rating] })
    }
    // Nudge the made-up players so the roster is as good as the team is.
    for (let k = 0; k < 6; k++) {
      const gap = str - rosterScore(sport, slots.map((x) => x.rating))
      if (Math.abs(gap) < 0.5) break
      for (const sl of slots) if (!sl.real) sl.rating = Math.round(fclamp(sl.rating + gap, 25, 97))
    }
    for (const sl of slots) {
      const p = make(L, rng, { name: sl.real?.[0], pos: sl.pos, age: sl.age, rating: sl.rating, team: t.name, year, div, real: !!sl.real })
      L.players.push(p)
    }
  }
  seedHof(L, year)
  return L
}

/** The most recent real Hall of Fame classes. */
const REAL_HOF: Partial<Record<Sport, [number, string, string, string][]>> = {
  football: [
    [2025, 'Eric Allen', 'CB', 'Philadelphia Eagles'],
    [2025, 'Jared Allen', 'EDGE', 'Minnesota Vikings'],
    [2025, 'Antonio Gates', 'TE', 'Los Angeles Chargers'],
    [2025, 'Sterling Sharpe', 'WR', 'Green Bay Packers'],
  ],
  basketball: [
    [2025, 'Carmelo Anthony', 'SF', 'Denver Nuggets'],
    [2025, 'Dwight Howard', 'C', 'Orlando Magic'],
  ],
  baseball: [
    [2025, 'Ichiro Suzuki', 'RF', 'Seattle Mariners'],
    [2025, 'CC Sabathia', 'SP', 'New York Yankees'],
    [2025, 'Billy Wagner', 'RP', 'Houston Astros'],
  ],
  hockey: [
    [2025, 'Zdeno Chara', 'D', 'Boston Bruins'],
    [2025, 'Duncan Keith', 'D', 'Chicago Blackhawks'],
    [2025, 'Alexander Mogilny', 'RW', 'Buffalo Sabres'],
    [2025, 'Joe Thornton', 'C', 'San Jose Sharks'],
  ],
}
function seedHof(L: ProLeague, year: number) {
  for (const [y, name, pos, team] of REAL_HOF[L.sport] ?? []) if (y < year) L.hof.push({ year: y, name, pos, team, note: 'Real class', real: true })
}

// ---------- Season lines ----------

export const teamAt = (p: LP, year: number) => {
  for (let i = p.st.length - 1; i >= 0; i--) if (p.st[i][0] <= year) return p.st[i][1]
  return ''
}

const GAMES: Record<Sport, number> = { football: 17, basketball: 82, baseball: 162, hockey: 82, soccer: 38 }

/** One season's numbers: the same every time for the same player and year. */
export function seasonLine(L: ProLeague, p: LP, year: number): StatYear | undefined {
  const own = p.fl?.find((x) => x.year === year)
  if (own) return own
  const team = teamAt(p, year)
  const r = team ? L.rec[year]?.[team] : undefined
  if (r === undefined || (p.ret !== undefined && year > p.ret)) return undefined
  const div = Math.floor(r)
  const pct = r - div
  const rating = rateOf(p, year)
  const rng = new Rng(mixSeed(p.s, year, 77))
  const games = L.sport === 'soccer' && div > 1 ? 46 : GAMES[L.sport]
  let share = fclamp((rating - 48) / 18, 0.08, 1)
  if (p.pos === 'G' && L.sport === 'hockey') share = Math.min(share, 0.72)
  if (p.pos === 'GK' && L.sport === 'soccer') share = rating >= 60 ? share : 0.08
  const hurt = rng.chance(0.12) ? rng.float(0.3, 0.8) : 1
  const gp = Math.max(1, Math.round(games * share * hurt * rng.float(0.88, 1)))
  return { year, team, gp, line: statLine(L.sport, p.pos, rating, pct, gp, rng, div) }
}

/** Every season he's played since the game began, newest last. */
export function seasonsOf(L: ProLeague, p: LP): StatYear[] {
  const first = Math.min(p.st[0]?.[0] ?? L.year, p.fl?.[0]?.year ?? L.year)
  const last = p.ret ?? L.year
  const out: StatYear[] = []
  for (let y = first; y <= last; y++) {
    const l = seasonLine(L, p, y)
    if (l) out.push(l)
  }
  return out
}
export function careerOf(L: ProLeague, p: LP): Line {
  return seasonsOf(L, p).reduce((c, l) => addCareer(c, l.line, l.gp), {} as Line)
}

// ---------- Copy on write ----------

const fresh = new WeakSet<object>()
function copyLeague(prev: ProLeague, year: number): ProLeague {
  const L: ProLeague = { ...prev, year, players: prev.players.slice(), retired: prev.retired, hof: prev.hof.slice(), hofIds: prev.hofIds.slice(), rec: { ...prev.rec }, tx: { ...prev.tx }, drafts: { ...prev.drafts }, leaders: { ...prev.leaders } }
  fresh.add(L)
  return L
}
/** This year's copy of a player, safe to change. */
function edit(L: ProLeague, i: number): LP {
  const p = L.players[i]
  if (fresh.has(p)) return p
  const q: LP = { ...p }
  fresh.add(q)
  L.players[i] = q
  return q
}
function move(L: ProLeague, i: number, team: string, from: number) {
  const p = edit(L, i)
  if (p.team === team) return p
  p.team = team
  const last = p.st[p.st.length - 1]
  p.st = last && last[0] === from ? [...p.st.slice(0, -1), [from, team]] : [...p.st, [from, team]]
  return p
}
const note = (L: ProLeague, text: string) => (L.tx[L.year] = [...(L.tx[L.year] ?? []), text])

// ---------- Your front office and the league ----------

/** A league player as a trade or signing target for your team. */
export function toTarget(L: ProLeague, p: LP, year: number, fee?: number): Target {
  const rating = rateOf(p, year)
  return {
    id: `lp:${p.id}`,
    name: p.name,
    pos: p.pos,
    age: year - p.born,
    rating,
    potential: Math.max(rating, Math.min(99, Math.round(Math.max(p.pk, targetOf(p, year - p.born + 1))))),
    salary: p.sal,
    years: Math.max(1, p.until - year),
    ntc: p.ntc ? true : undefined,
    team: p.team,
    fee,
    stats: seasonsOf(L, p),
    career: careerOf(L, p),
    awards: p.aw,
  }
}

/** One of your players going to a league team (trade, release): he keeps his numbers. */
function fromPlayer(L: ProLeague, q: Player, team: string, year: number, div: number): LP {
  const s = hash(`${q.id}:${q.name}:${year}`) & 0x3fffffff
  const pa = PEAK[L.sport]
  const pk = q.age < pa ? (peakFor(q.rating, q.age, pa) + Math.max(q.potential, q.rating)) / 2 : peakFor(q.rating, q.age, pa)
  return {
    id: `${L.sport[0]}${L.next++}`,
    s,
    name: q.name,
    pos: q.pos,
    born: year - q.age,
    pk: Math.round(pk),
    pa,
    team,
    sal: q.salary || salaryFor(L.sport, div, q.rating, q.age),
    until: year + Math.max(0, (q.years ?? 1) - 1),
    st: [[year, team]],
    aw: q.awards?.length ? q.awards.slice() : undefined,
    fl: q.stats?.length ? q.stats.slice() : undefined,
  }
}

/** Free agents and players your scouts like on other teams, from the real league. */
export function marketFor(s: GameState, t: Team, fo: FrontOffice, L: ProLeague, w: SportsWorld, rng: Rng) {
  const year = L.year
  const myDiv = t.sport === 'soccer' ? t.division : 1
  const others = new Set(teamsOf(t.sport).filter((x) => x.name !== t.name && (t.sport !== 'soccer' || Math.abs(divOf(w, 'soccer', x.id) - myDiv) <= 1)).map((x) => x.name))
  const rated = L.players.map((p) => ({ p, r: rateOf(p, year + 1) }))
  if (t.sport === 'soccer') {
    // The transfer market: players other clubs will sell, from your division and the ones next to it.
    const fee = (p: LP, r: number) => Math.round(salaryFor('soccer', myDiv, r, year - p.born) * (year - p.born <= 24 ? 4 : year - p.born >= 30 ? 1.2 : 2.5))
    const pool = rated.filter((x) => others.has(x.p.team) && x.r >= t.roster - 12).sort((a, b) => b.r - a.r)
    const pick = [...pool.slice(0, 5), ...pool.slice(5).sort(() => rng.next() - 0.5).slice(0, 5)]
    const free = rated.filter((x) => !x.p.team && x.r >= 45).sort((a, b) => b.r - a.r).slice(0, 4)
    fo.fa = [...pick.map((x) => toTarget(L, x.p, year, fee(x.p, x.r))), ...free.map((x) => toTarget(L, x.p, year))]
  } else {
    const free = rated.filter((x) => !x.p.team && year - x.p.born <= 36).sort((a, b) => b.r - a.r)
    fo.fa = [...free.slice(0, 10), ...free.slice(10, 60).sort(() => rng.next() - 0.5).slice(0, 4)].map((x) => {
      const tg = toTarget(L, x.p, year)
      tg.salary = Math.round(salaryFor(t.sport, 1, x.r, tg.age) * rng.float(1, 1.15))
      tg.years = tg.age >= 31 ? rng.int(1, 2) : rng.int(2, 5)
      return tg
    })
  }
  // The trade block: veterans on rebuilding teams and players teams are shopping.
  const block = rated.filter((x) => x.p.team && others.has(x.p.team) && x.r >= 66 && x.r <= 93)
  fo.block = block
    .sort(() => rng.next() - 0.5)
    .slice(0, 4)
    .map((x) => toTarget(L, x.p, year))
  // Next year's draft board: real prospects around your pick, and your own kids if they'll be eligible.
  const C = t.sport !== 'soccer' ? w.college?.[t.sport as CSport] : undefined
  if (C && SPORT_RULES[t.sport].draft) {
    const ny = year + 1
    const picks = ROUNDS[t.sport] * teamsOf(t.sport).length
    const pool = eligible(C, t.sport as CSport, ny).filter((p, i) => declares(t.sport as CSport, p, ny, i, picks))
    const at = Math.max(0, fo.slot - 3)
    const near = [...pool.slice(at, at + 7), ...pool.slice(at + 7, at + 40).sort(() => rng.next() - 0.5).slice(0, 2)]
    const noise = NOISE[fo.depts.scouting] ?? 9
    fo.board = near.map((p) => {
      const rating = rateOf(p, ny)
      const guess = Math.round(fclamp(rating + rng.int(-noise, noise), 30, 95))
      return { id: `cp:${p.id}`, name: p.name, pos: p.pos, age: ny - p.born, rating, potential: Math.max(rating, Math.min(99, p.pk)), guess, ceiling: Math.round(fclamp(p.pk + rng.int(-noise, noise), guess, 99)), from: p.sch ?? p.hs }
    })
    fo.choice = undefined
    const proAge = t.sport === 'football' ? 21 : t.sport === 'hockey' ? 18 : 19
    for (const y of yoursIn(s, t.sport as CSport)) {
      if (!y.kidId || y.skill < 60) continue
      const k = s.family.find((p) => p.id === y.kidId)
      if (!k || k.age + 1 < proAge) continue
      fo.board.push({ id: `kid:${y.kidId}`, name: `${y.name} (${y.who.toLowerCase().replace('your ', 'your ')})`, pos: y.pos || rng.pick(BAG[t.sport]), age: k.age + 1, rating: Math.round(y.skill), potential: Math.round(Math.min(99, y.skill + 6)), guess: Math.round(y.skill), ceiling: Math.round(Math.min(99, y.skill + 6)), from: y.college ?? y.school })
    }
  }
}

/** Your league's real roster for a team you're taking over: the best of it becomes your front office's players. */
export function takeRoster(s: GameState, t: Team): Player[] | undefined {
  const L = s.sportsWorld?.pro?.[t.sport]
  if (!L) return undefined
  const year = L.year
  const mine = L.players.filter((p) => p.team === t.name)
  if (mine.length < SPORT_RULES[t.sport].size) return undefined
  return mine
    .map((p) => toTarget(L, p, year))
    .sort((a, b) => b.rating - a.rating)
    .slice(0, SPORT_RULES[t.sport].size + 1)
    .map((x) => {
      const { team: _t, fee: _f, ...rest } = x
      void _t
      void _f
      return rest
    })
}

// ---------- The year ----------

/**
 * The player-by-player leagues. Always on in the game; off by default under the test runner, where hundreds
 * of whole lives are played (proleague.test.ts and leaguestats.test.ts switch them on).
 */
export const SIM = { fullLeagues: !(globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.VITEST }

/** Before the seasons: your moves reach the league, teams fill their rosters, and rosters decide how good teams are. */
export function proYearStart(s: GameState, w: SportsWorld, sport: Sport, rng: Rng, base: (id: string) => number) {
  if (!SIM.fullLeagues) return
  const year = w.year
  const pro = (w.pro ??= {})
  const prev = pro[sport]
  if (prev?.year === year) return
  const L = prev ? copyLeague(prev, year) : seedLeague(s, w, sport, year, rng)
  if (!prev) fresh.add(L)
  pro[sport] = L
  const ownTeams = runByYou(s, sport)
  const ownNames = new Set(ownTeams.map((t) => t.name))
  // Players your teams signed or traded for left the league; players you traded away joined their new team.
  const gone = new Set<string>()
  for (const t of ownTeams) {
    const fo = t.fo!
    for (const id of fo.takenIds ?? []) gone.add(id.replace(/^lp:/, ''))
    fo.takenIds = []
    for (const p of fo.players) if (p.id.startsWith('lp:')) gone.add(p.id.slice(3))
    if (fo.league) {
      const teams = { ...fo.league.teams }
      for (const [name, pt] of Object.entries(teams)) {
        if (!pt.players.length) continue
        const real = teamsOf(sport).find((x) => x.name === name)
        for (const q of pt.players) {
          const np = fromPlayer(L, q, name, year, real ? divOf(w, sport, real.id) : 1)
          L.players.push(np)
          if (q.rating >= 70) note(L, name ? `${q.name} joined the ${name} from the ${t.name}.` : `${q.name} left the ${t.name} and became a free agent.`)
        }
        teams[name] = { ...pt, players: [] }
      }
      fo.league = { ...fo.league, teams }
    }
  }
  if (gone.size) L.players = L.players.filter((p) => !gone.has(p.id))
  for (let i = 0; i < L.players.length; i++) if (ownNames.has(L.players[i].team)) move(L, i, '', year)
  // Free agency: teams fill their rosters. In soccer the biggest clubs sign first.
  const teams = teamsOf(sport).filter((t) => !ownNames.has(t.name))
  const rt = (p: LP) => rateOf(p, year)
  const byTeam = new Map<string, number[]>()
  const pool: number[] = []
  L.players.forEach((p, i) => (p.team ? (byTeam.get(p.team) ?? byTeam.set(p.team, []).get(p.team)!).push(i) : pool.push(i)))
  pool.sort((a, b) => rt(L.players[b]) - rt(L.players[a]))
  const order = sport === 'soccer' ? [...teams].sort((a, b) => (w.strength[b.id] ?? 0) - (w.strength[a.id] ?? 0)) : [...teams].sort(() => rng.next() - 0.5)
  const N = ROSTER_SIZE[sport]
  const used = new Set<number>()
  // Free agents by position, best first.
  const byPos = new Map<string, number[]>()
  for (const i of pool) (byPos.get(L.players[i].pos) ?? byPos.set(L.players[i].pos, []).get(L.players[i].pos)!).push(i)
  const ptr = new Map<string, number>()
  const headOf = (pos: string, ok: (i: number) => boolean) => {
    const arr = byPos.get(pos)
    if (!arr) return -1
    let j = ptr.get(pos) ?? 0
    while (j < arr.length && used.has(arr[j])) j++
    ptr.set(pos, j)
    for (let k = j; k < arr.length; k++) if (!used.has(arr[k]) && ok(arr[k])) return arr[k]
    return -1
  }
  const want = Object.fromEntries(ROSTER[sport])
  for (const t of order) {
    const idx = byTeam.get(t.name) ?? []
    const div = divOf(w, sport, t.id)
    const top = idx.reduce((m, i) => Math.max(m, rt(L.players[i])), 0)
    const counts: Record<string, number> = {}
    for (const i of idx) counts[L.players[i].pos] = (counts[L.players[i].pos] ?? 0) + 1
    let stars = 0
    const ok = (i: number) => {
      const r = rt(L.players[i])
      return !(sport === 'soccer' && div > 1 && r > top + 4) && !(r >= 80 && stars >= 2)
    }
    while (idx.length < N) {
      const need = Object.keys(want).filter((k) => (counts[k] ?? 0) < want[k])
      let pickAt = -1
      for (const pos of need.length ? need : [...byPos.keys()]) {
        const i = headOf(pos, ok)
        if (i >= 0 && (pickAt < 0 || rt(L.players[i]) > rt(L.players[pickAt]))) pickAt = i
      }
      let p: LP
      if (pickAt < 0) {
        // Nobody left: an undrafted rookie or a player from overseas.
        const pos = Object.keys(want).find((k) => (counts[k] ?? 0) < want[k]) ?? ROSTER[sport][0][0]
        p = make(L, rng, { pos, age: rng.int(22, 27), rating: Math.round((w.strength[t.id] ?? 60) - 18 + rng.int(-5, 3)), team: t.name, year, div })
        L.players.push(p)
        fresh.add(p)
        idx.push(L.players.length - 1)
      } else {
        used.add(pickAt)
        p = move(L, pickAt, t.name, year)
        const r = rt(L.players[pickAt])
        p.sal = Math.round(salaryFor(sport, div, r, year - p.born) * rng.float(0.95, 1.15))
        p.until = year + termFor(year - p.born, rng) - 1
        if (r >= 80) {
          stars++
          note(L, `${p.name} (${p.pos}, ${r}) signed with the ${t.name}.`)
        }
        idx.push(pickAt)
      }
      counts[p.pos] = (counts[p.pos] ?? 0) + 1
    }
    byTeam.set(t.name, idx)
  }
  // Rosters decide how good teams are this year, with a little luck. Scores are put on the league's usual
  // scale, so standings stay realistic even if the league's talent drifts a little.
  if (!teams.length) return
  const scores = teams.map((t) => rosterScore(sport, (byTeam.get(t.name) ?? []).map((i) => rt(L.players[i]))))
  const bases = teams.map((t) => base(t.id))
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
  const sd = (xs: number[], m: number) => Math.sqrt(avg(xs.map((x) => (x - m) ** 2))) || 1
  const mS = avg(scores)
  const sS = sd(scores, mS)
  const mB = avg(bases)
  const sB = sd(bases, mB) + 3
  teams.forEach((t, i) => (w.strength[t.id] = Math.round(fclamp(mB + ((scores[i] - mS) / sS) * sB + rng.int(-3, 3), 25, 97))))
  // Keep the league's talent level steady: next draft classes get a little better or worse.
  L.adj = Math.round(fclamp(L.adj + (mB - mS) * 0.15, -15, 15) * 10) / 10
}

/** After the games: every team's record goes into the books (for season lines). */
export function proRecord(w: SportsWorld, sport: Sport, rows: { name: string; w?: number; l?: number; pts?: number }[], div = 1) {
  const L = w.pro?.[sport]
  if (!L || L.year !== w.year) return
  const games = sport === 'soccer' && div > 1 ? 46 : GAMES[sport]
  const out = { ...(L.rec[w.year] ?? {}) }
  for (const r of rows) {
    const pct = sport === 'soccer' ? fclamp((r.pts ?? 50) / (games * 2.6), 0.05, 0.95) : (r.w ?? 0) / Math.max(1, (r.w ?? 0) + (r.l ?? 0))
    out[r.name] = div + Math.min(0.999, pct)
  }
  L.rec[w.year] = out
}

/** Award candidates from the league: everyone good enough to win something, with this season's line. */
export function proCandidates(w: SportsWorld, sport: Sport, teams: Set<string>) {
  const L = w.pro?.[sport]
  if (!L) return []
  const year = L.year
  const out: { p: LP; i: number; rating: number; line: StatYear; rookie: boolean }[] = []
  L.players.forEach((p, i) => {
    if (!teams.has(p.team)) return
    const rating = rateOf(p, year)
    const rookie = p.st[0][0] === year && !p.real && year - p.born <= 24
    if (rating < 66 && !(rookie && rating >= 55)) return
    const line = seasonLine(L, p, year)
    if (line) out.push({ p, i, rating, line, rookie })
  })
  return out
}

/** A league award: kept on the player for good. */
export function proAward(w: SportsWorld, sport: Sport, i: number, award: string) {
  const L = w.pro?.[sport]
  if (!L) return
  const p = edit(L, i)
  p.aw = [...(p.aw ?? []), `${L.year} ${award}`]
}

const LEADER_STATS: Record<Sport, string[]> = {
  football: ['passYds', 'passTd', 'rushYds', 'rushTd', 'recYds', 'rec', 'sacks', 'defInt', 'tackles'],
  basketball: ['ppg', 'rpg', 'apg', 'spg', 'bpg'],
  baseball: ['avg', 'hr', 'rbi', 'sb', 'w', 'era', 'so', 'sv'],
  hockey: ['pts', 'g', 'a', 'gw', 'svp', 'shut'],
  soccer: ['goals', 'assists', 'cs'],
}

/** League leaders for the season, from the award candidates plus your own players. */
export function proLeaders(w: SportsWorld, sport: Sport, rows: { name: string; team: string; gp: number; line: Line }[], div = 1) {
  const L = w.pro?.[sport]
  if (!L) return
  const year = L.year
  const games = sport === 'soccer' && div > 1 ? 46 : GAMES[sport]
  const out: Record<string, [string, string, number][]> = { ...(L.leaders[year] ?? {}) }
  for (const key of LEADER_STATS[sport]) {
    const def = STATS[key]
    if (!def) continue
    const min = def.min ? Math.round((def.min / GAMES[sport]) * games) : 0
    // The top five in one pass.
    const list: [string, string, number][] = []
    const better = (a: number, b: number) => (def.low ? a < b : a > b)
    for (const r of rows) {
      const v = r.line[key]
      if (v === undefined || r.gp < min) continue
      if (list.length === 5 && !better(v, list[4][2])) continue
      let at = list.length
      while (at > 0 && better(v, list[at - 1][2])) at--
      list.splice(at, 0, [r.name, r.team, v])
      if (list.length > 5) list.pop()
    }
    const k = sport === 'soccer' ? `${div}:${key}` : key
    if (list.length) out[k] = list
  }
  L.leaders[year] = out
}

/** After the season: retirements, contracts, the draft, cuts, trades and the Hall of Fame. */
export function proYearEnd(s: GameState, w: SportsWorld, sport: Sport, rng: Rng) {
  const L = w.pro?.[sport]
  if (!L || L.year !== w.year) return
  const year = L.year
  const N = ROSTER_SIZE[sport]
  const r = SPORT_RULES[sport]
  const peak = PEAK[sport]
  const ownNames = new Set(runByYou(s, sport).map((t) => t.name))
  const realOf = new Map(teamsOf(sport).map((t) => [t.name, t]))
  const rate = (p: LP) => rateOf(p, year)
  // Retirements. Notable players are kept for the record.
  const keep: LP[] = []
  const retired: LP[] = []
  for (let i = 0; i < L.players.length; i++) {
    const p = L.players[i]
    const age = year - p.born
    const rr = rate(p)
    const floor = sport === 'soccer' ? 40 : 52
    const done =
      age >= 41 ||
      (age >= 36 && rng.chance(0.4)) ||
      (age >= 33 && rr < floor + 8 && rng.chance(0.5)) ||
      (!p.team && age >= 30 && rng.chance(0.5)) ||
      (!p.team && rr < floor + 6 && rng.chance(0.6)) ||
      // Unsigned for a whole season: most give up.
      (!p.team && (p.st[p.st.length - 1]?.[0] ?? year) < year && rng.chance(0.7))
    if (!done) {
      keep.push(p)
      continue
    }
    if (p.aw || p.real || p.pk >= 84) {
      const q: LP = { ...p, ret: year, team: '' }
      q.hs = Math.round(hofScore(L, q))
      retired.push(q)
      const n = p.aw?.length ?? 0
      if (rr >= 75 || n) note(L, `${p.name} (${p.pos}) retired at ${age}${n ? ` with ${n} award${n === 1 ? '' : 's'}` : ''}.`)
    }
  }
  L.players = keep
  if (retired.length) L.retired = [...L.retired, ...retired]
  // Contracts: teams keep the players they need; the rest become free agents.
  const byTeam = new Map<string, number[]>()
  L.players.forEach((p, i) => p.team && (byTeam.get(p.team) ?? byTeam.set(p.team, []).get(p.team)!).push(i))
  for (const [team, idx] of byTeam) {
    const real = realOf.get(team)
    const div = real ? divOf(w, sport, real.id) : 1
    const ranked = [...idx].sort((a, b) => rate(L.players[b]) - rate(L.players[a]))
    ranked.forEach((i, rank) => {
      const p = L.players[i]
      if (p.until > year) return
      const rr = rate(p)
      const age = year - p.born
      const stay = (rr >= 82 && rng.chance(0.85)) || (rank < r.size && age <= peak + 5 && rng.chance(0.72)) || (rank < N * 0.6 && rng.chance(0.4))
      if (stay) {
        const q = edit(L, i)
        q.sal = salaryFor(sport, div, rr, age)
        q.until = year + termFor(age, rng)
        if (rr >= 86 && age >= 26 && rng.chance(0.3)) q.ntc = 1
      } else move(L, i, '', year + 1)
    })
  }
  // The draft (US) or academy graduates (soccer), worst teams first.
  const rec = L.rec[year] ?? {}
  const aiTeams = teamsOf(sport).filter((t) => !ownNames.has(t.name))
  if (sport === 'soccer') {
    for (const t of aiTeams) {
      const div = divOf(w, sport, t.id)
      const str = w.strength[t.id] ?? 50
      for (let k = rng.int(1, 3); k > 0; k--) {
        const age = rng.int(17, 18)
        const pa = peak + rng.int(-2, 2)
        const pk = str - 9 + rng.int(-10, 14) + L.adj
        const p: LP = { id: `${sport[0]}${L.next++}`, s: rng.int(1, 2 ** 30), name: newName(rng), pos: rng.pick(BAG.soccer), born: year + 1 - age, pk, pa, team: t.name, sal: salaryFor(sport, div, 45, age), until: year + 3, st: [[year + 1, t.name]], from: `${t.name} academy` }
        L.players.push(p)
        fresh.add(p)
      }
    }
  } else {
    const order = teamsOf(sport).map((t) => t.name).sort((a, b) => (rec[a] ?? 0.5) - (rec[b] ?? 0.5))
    const total = ROUNDS[sport] * order.length
    const rows: DraftRow[] = []
    // The board: real college and high school prospects, plus any of your kids who declared.
    const C = w.college?.[sport as CSport]
    const mineTaken = new Set(runByYou(s, sport).flatMap((t) => t.fo!.players.map((p) => p.id)))
    type Entry = { v: number; pr?: Prospect; kid?: KidSport }
    const board: Entry[] = []
    if (C && C.year === year) {
      eligible(C, sport as CSport, year)
        .filter((p) => !mineTaken.has(`cp:${p.id}`))
        .forEach((p, i) => declares(sport as CSport, p, year, i, total) && board.push({ v: perceived(p, year), pr: p }))
      for (const ks of declaredKids(s, sport as CSport, year)) board.push({ v: ks.skill + 2, kid: ks })
      board.sort((a, b) => b.v - a.v)
    }
    const taken = new Set<string>()
    const salary = (round: number, x: number, age: number) => (round === 1 ? Math.max(salaryFor(sport, 1, 45, age), Math.round(LEAGUES[sport].payroll * 0.05 * x)) : salaryFor(sport, 1, 45, age))
    let n = 0
    for (let round = 1; round <= ROUNDS[sport]; round++) {
      for (const team of order) {
        n++
        if (ownNames.has(team)) continue
        const x = 1 - (n - 1) / total
        const dr = `${year} round ${round}, pick ${n}`
        // Teams mostly take the best player left; sometimes they reach for a need.
        const left = board.filter((e) => !taken.has(e.pr?.id ?? e.kid!.personId))
        const e = left.length ? left[rng.chance(0.25) && left.length > 2 ? rng.int(1, 2) : 0] : undefined
        let p: LP
        if (e?.pr) {
          taken.add(e.pr.id)
          p = toLeague(L, e.pr, team, year, dr, salary(round, x, year + 1 - e.pr.born))
        } else if (e?.kid) {
          const ks = e.kid
          taken.add(ks.personId)
          const k = s.family.find((q) => q.id === ks.personId)!
          const age = k.age
          const pa = peak
          p = {
            id: `${sport[0]}${L.next++}`,
            s: rng.int(1, 2 ** 30),
            name: `${k.firstName} ${k.lastName ?? s.character.lastName}`,
            pos: ks.y.position ?? rng.pick(BAG[sport]),
            born: year + 1 - (age + 1),
            pk: Math.round(Math.min(99, ks.skill + Math.max(0, pa - age) * 1.5)),
            pa,
            team,
            sal: salary(round, x, age),
            until: year + 4,
            st: [[year + 1, team]],
            dr,
            from: ks.y.college?.name ?? ks.y.school.name,
            kid: ks.personId,
          }
          kidDrafted(s, ks.personId, team, `${k.firstName} was drafted by the ${team} in round ${round}, pick ${n} of the ${LEAGUES[sport].name} draft! You cried in the stands.`)
        } else {
          // Nobody left on the board: a prospect from overseas or a small school.
          const [lo, hi] = DRAFT_AGE[sport]
          const age = rng.int(lo, hi)
          const pk = 36 + 57 * x ** 4 + rng.int(-6, 8) + (rng.chance(0.04) ? rng.int(6, 14) : 0) + L.adj
          p = {
            id: `${sport[0]}${L.next++}`,
            s: rng.int(1, 2 ** 30),
            name: newName(rng),
            pos: rng.pick(BAG[sport]),
            born: year + 1 - age,
            pk: Math.round(pk),
            pa: peak + rng.int(-2, 2),
            team,
            sal: salary(round, x, age),
            until: year + (round === 1 ? 4 : 3),
            st: [[year + 1, team]],
            dr,
            from: rng.pick(COLLEGES[sport]),
          }
        }
        L.players.push(p)
        fresh.add(p)
        if (round <= 2) rows.push({ id: p.id, round, pick: n, team, name: p.name, pos: p.pos, from: p.from ?? '', rating: rateOf(p, year + 1), pk: p.pk })
      }
    }
    // Declared kids nobody took.
    for (const ks of C ? declaredKids(s, sport as CSport, year) : []) {
      if (taken.has(ks.personId)) continue
      ks.declared = undefined
      const k = s.family.find((q) => q.id === ks.personId)
      if (k) addLog(s, `${k.firstName} went undrafted in the ${LEAGUES[sport].name} draft.`, 'bad')
    }
    // Everyone out of eligibility leaves college; the best of the undrafted try to catch on as free agents.
    if (C) {
      const leaving = afterDraft(w, sport as CSport, new Set([...taken, ...[...mineTaken].map((id) => id.replace(/^cp:/, ''))]), year)
      for (const pr of leaving.sort((a, b) => perceived(b, year) - perceived(a, year)).slice(0, Math.round(leaving.length * 0.15))) {
        const p = toLeague(L, pr, '', year, '', salaryFor(sport, 1, 45, year - pr.born))
        p.st = [[year + 1, '']]
        p.dr = undefined
        L.players.push(p)
        fresh.add(p)
      }
    }
    L.drafts[year] = rows.filter((x) => x.round === 1)
  }
  // Roster limits: teams release their weakest players.
  const after = new Map<string, number[]>()
  L.players.forEach((p, i) => p.team && (after.get(p.team) ?? after.set(p.team, []).get(p.team)!).push(i))
  const next = year + 1
  const rateNext = (p: LP) => rateOf(p, next)
  for (const [, idx] of after) {
    if (idx.length <= N) continue
    const ranked = [...idx].sort((a, b) => rateNext(L.players[b]) - rateNext(L.players[a]))
    for (const i of ranked.slice(N)) if (!L.players[i].dr?.includes('round 1,')) move(L, i, '', next)
  }
  // Trades between other teams.
  if (sport !== 'soccer') {
    const pairs = rng.int(3, 8)
    const names = aiTeams.map((t) => t.name)
    for (let k = 0; k < pairs && names.length > 2; k++) {
      const a = rng.pick(names)
      const b = rng.pick(names.filter((x) => x !== a))
      const ia = (after.get(a) ?? []).filter((i) => L.players[i].team === a && rateNext(L.players[i]) >= 68)
      const ib = (after.get(b) ?? []).filter((i) => L.players[i].team === b && rateNext(L.players[i]) >= 68)
      if (!ia.length || !ib.length) continue
      const x = rng.pick(ia)
      const rx = rateNext(L.players[x])
      const y = ib.find((i) => Math.abs(rateNext(L.players[i]) - rx) <= 3 && L.players[i].pos !== L.players[x].pos && !L.players[i].ntc)
      if (y === undefined || L.players[x].ntc) continue
      const px = move(L, x, b, next)
      const py = move(L, y, a, next)
      note(L, `Trade: the ${a} sent ${px.name} (${px.pos}) to the ${b} for ${py.name} (${py.pos}).`)
    }
  } else {
    // A few big transfers between clubs: the richest buy the best from smaller clubs.
    const clubs = aiTeams.filter((t) => divOf(w, 'soccer', t.id) === 1).sort((a, b) => (w.strength[b.id] ?? 0) - (w.strength[a.id] ?? 0))
    const strOf = (team: string) => w.strength[realOf.get(team)?.id ?? ''] ?? 99
    const young = L.players.map((p, i) => ({ p, i })).filter(({ p }) => p.team && rateNext(p) >= 74 && year - p.born <= 27)
    const moved = new Set<number>()
    for (let k = 0, n = rng.int(3, 7); k < n && clubs.length > 4; k++) {
      const buyer = rng.pick(clubs.slice(0, 8))
      const bs = w.strength[buyer.id] ?? 0
      const cand = young.filter(({ p, i }) => !moved.has(i) && p.team !== buyer.name && strOf(p.team) < bs - 4)
      if (!cand.length) continue
      const { i, p } = rng.pick(cand)
      moved.add(i)
      const was = p.team
      const q = move(L, i, buyer.name, next)
      const rr = rateNext(q)
      q.sal = salaryFor('soccer', 1, rr, year - q.born)
      q.until = year + rng.int(3, 5)
      note(L, `Transfer: ${q.name} (${q.pos}) moved from ${was} to ${buyer.name}.`)
    }
  }
  hallOfFame(L, rng)
  // Your teams see the new free agents and trade targets.
  for (const t of runByYou(s, sport)) marketFor(s, t, t.fo!, L, w, rng)
}

/** The team that picks at this spot in this year's draft (worst record first). */
export function draftTeamAt(s: GameState, sport: Sport, pick: number): string | undefined {
  const L = s.sportsWorld?.pro?.[sport]
  if (!L) return undefined
  const rec = L.rec[L.year] ?? L.rec[L.year - 1] ?? {}
  const order = teamsOf(sport).map((t) => t.name).sort((a, b) => (rec[a] ?? 0.5) - (rec[b] ?? 0.5))
  return order[(Math.max(1, pick) - 1) % order.length]
}

/** Hall of Fame voting: the best careers get in after a few years away. */
function hallOfFame(L: ProLeague, rng: Rng) {
  const year = L.year
  const sport = L.sport
  const voted = new Set(L.hofIds)
  const cands = L.retired
    .filter((p) => p.ret !== undefined && year - p.ret >= HOF_WAIT[sport] && year - p.ret < HOF_WAIT[sport] + 15 && !voted.has(p.id))
    .map((p) => ({ p, v: (p.hs ?? 0) + rng.float(-3, 3) }))
    .filter((x) => x.v >= 60)
    .sort((a, b) => b.v - a.v)
    .slice(0, sport === 'football' ? 5 : 4)
  for (const { p } of cands) {
    L.hofIds.push(p.id)
    const team = mainTeam(p)
    const n = p.aw?.length ?? 0
    const seasons = seasonsOf(L, p).length
    L.hof.push({ year, name: p.name, pos: p.pos, team, note: `${seasons} season${seasons === 1 ? '' : 's'} since the game began${n ? `, ${n} award${n === 1 ? '' : 's'}` : ''}${p.real ? ', plus his career before it' : ''}` })
    note(L, `${p.name} was voted into the ${HOF_NAME[sport]}.`)
  }
}

/** The team he played the most seasons for. */
export function mainTeam(p: LP) {
  const n: Record<string, number> = {}
  for (let i = 0; i < p.st.length; i++) {
    const [from, team] = p.st[i]
    if (team) n[team] = (n[team] ?? 0) + ((p.st[i + 1]?.[0] ?? (p.ret ?? from) + 1) - from)
  }
  const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0]
  return best?.[0] ?? p.st.filter(([, t]) => t).slice(-1)[0]?.[1] ?? ''
}

/** About 60 gets a player in. */
export function hofScore(L: ProLeague, p: LP) {
  let v = 0
  for (const l of seasonsOf(L, p)) v += Math.max(0, production(L.sport, p.pos, l.line) - 35) / 6
  for (const a of p.aw ?? []) v += /MVP|Hart|Player of the Season|Cy Young/.test(a) && !/Finals|Super Bowl|Series|Conn/.test(a) ? 14 : /Rookie|Young Player|Calder/.test(a) ? 3 : 7
  // Real players: the career they had before the game began.
  if (p.real) {
    const before = Math.max(0, p.st[0][0] - (p.born + 22))
    v += before * Math.max(0, Math.min(99, p.pk) - 80) * 0.8
  }
  return v
}

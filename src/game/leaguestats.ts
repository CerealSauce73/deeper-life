import { Rng, mixSeed } from './rng'
import { randomFirst, randomLast } from './nameIdeas'
import { addLog, clamp } from './util'
import type { GameState } from './types'
import type { Sport, Team } from './sports'
import type { Player } from './frontoffice'
import type { LeagueKey, SportsWorld } from './sportsworld'
import { proAward, proCandidates, proLeaders, rateOf, seasonLine } from './proleague'

const fclamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

// ---------- Player stat lines, league stars, awards and records ----------

/** One season's numbers. Basketball keeps per-game averages; the rest are season totals. */
export type Line = Record<string, number>

export interface StatYear {
  year: number
  team: string
  gp: number
  line: Line
  awards?: string[]
}

interface StatDef {
  label: string
  /** A rate or per-game average: careers weight it by games instead of adding it up. */
  rate?: boolean
  /** Lower is better (ERA). */
  low?: boolean
  /** Decimals to show. */
  dec?: number
  /** Thousandths shown like .315 */
  avg?: boolean
  /** Games needed to count for a record. */
  min?: number
}

export const STATS: Record<string, StatDef> = {
  passYds: { label: 'Pass yds' },
  passTd: { label: 'Pass TD' },
  int: { label: 'INT thrown' },
  rushYds: { label: 'Rush yds' },
  rushTd: { label: 'Rush TD' },
  rec: { label: 'Rec' },
  recYds: { label: 'Rec yds' },
  recTd: { label: 'Rec TD' },
  tackles: { label: 'Tackles' },
  sacks: { label: 'Sacks', dec: 1 },
  defInt: { label: 'INT' },
  fgm: { label: 'FG made' },
  fga: { label: 'FG tried' },
  ppg: { label: 'PPG', rate: true, dec: 1, min: 58 },
  rpg: { label: 'RPG', rate: true, dec: 1, min: 58 },
  apg: { label: 'APG', rate: true, dec: 1, min: 58 },
  spg: { label: 'SPG', rate: true, dec: 2, min: 58 },
  bpg: { label: 'BPG', rate: true, dec: 2, min: 58 },
  avg: { label: 'AVG', rate: true, avg: true, min: 120 },
  hr: { label: 'HR' },
  rbi: { label: 'RBI' },
  hits: { label: 'Hits' },
  sb: { label: 'SB' },
  w: { label: 'W' },
  l: { label: 'L' },
  era: { label: 'ERA', rate: true, low: true, dec: 2, min: 28 },
  so: { label: 'K' },
  sv: { label: 'SV' },
  g: { label: 'G' },
  a: { label: 'A' },
  pts: { label: 'PTS' },
  gw: { label: 'Wins' },
  svp: { label: 'SV%', rate: true, avg: true, min: 40 },
  gaa: { label: 'GAA', rate: true, low: true, dec: 2, min: 40 },
  shut: { label: 'SO' },
  goals: { label: 'Goals' },
  assists: { label: 'Assists' },
  cs: { label: 'Clean sheets' },
}

export const statText = (k: string, v: number) => {
  const d = STATS[k]
  if (!d) return String(v)
  if (d.avg) return v.toFixed(3).replace(/^0/, '')
  return d.dec ? v.toFixed(d.dec) : String(Math.round(v))
}

/** The numbers that matter for a position, in display order. */
export function statKeys(sport: Sport, pos: string): string[] {
  switch (sport) {
    case 'football':
      if (pos === 'QB') return ['passYds', 'passTd', 'int', 'rushYds']
      if (pos === 'RB') return ['rushYds', 'rushTd', 'rec', 'recYds']
      if (pos === 'WR' || pos === 'TE') return ['rec', 'recYds', 'recTd']
      if (pos === 'EDGE' || pos === 'DT') return ['tackles', 'sacks']
      if (pos === 'LB') return ['tackles', 'sacks', 'defInt']
      if (pos === 'CB' || pos === 'S') return ['tackles', 'defInt']
      if (pos === 'K') return ['fgm', 'fga']
      return []
    case 'basketball':
      return ['ppg', 'rpg', 'apg', 'spg', 'bpg']
    case 'baseball':
      if (pos === 'SP') return ['w', 'l', 'era', 'so']
      if (pos === 'RP') return ['sv', 'era', 'so']
      return ['avg', 'hr', 'rbi', 'hits', 'sb']
    case 'hockey':
      if (pos === 'G') return ['gw', 'svp', 'gaa', 'shut']
      return ['g', 'a', 'pts']
    case 'soccer':
      if (pos === 'GK') return ['cs']
      if (pos === 'CB' || pos === 'RB' || pos === 'LB') return ['goals', 'assists', 'cs']
      return ['goals', 'assists']
  }
}

export const lineText = (sport: Sport, pos: string, line: Line | undefined) => {
  if (!line) return '—'
  const keys = statKeys(sport, pos).filter((k) => line[k] !== undefined)
  return keys.length ? keys.map((k) => `${statText(k, line[k])} ${STATS[k].label}`).join(', ') : 'blocked for the offense'
}

const GAMES: Record<Sport, number> = { football: 17, basketball: 82, baseball: 162, hockey: 82, soccer: 38 }
const gamesOf = (sport: Sport, div = 1) => (sport === 'soccer' && div > 1 ? 46 : GAMES[sport])

/** A season's numbers from how good the player is, how good the team was and how much he played. */
export function statLine(sport: Sport, pos: string, rating: number, pct: number, gp: number, rng: Rng, div = 1): Line {
  const q = fclamp((rating - 50) / 45, 0, 1.12) / 1
  const f = gp / gamesOf(sport, div)
  // Averages of two draws keep wild seasons rare.
  const r = () => (rng.float(0.86, 1.14) + rng.float(0.86, 1.14)) / 2
  const n = (x: number) => Math.max(0, Math.round(x))
  const t = (x: number, d = 1) => Math.max(0, Math.round(x * 10 ** d) / 10 ** d)
  switch (sport) {
    case 'football': {
      if (pos === 'QB') return { passYds: n((2600 + q * 2250) * f * r()), passTd: n((12 + q * 26) * f * r()), int: n((15 - q * 8) * f * rng.float(0.7, 1.3)), rushYds: n(rng.int(20, 120 + q * 500) * f) }
      if (pos === 'RB') {
        const rec = n((14 + q * 46) * f * r())
        return { rushYds: n((450 + q * 1300) * f * r()), rushTd: n((2 + q * 14) * f * r()), rec, recYds: n(rec * rng.float(6.5, 9.5)) }
      }
      if (pos === 'WR' || pos === 'TE') {
        const rec = n(((pos === 'WR' ? 38 : 28) + q * (pos === 'WR' ? 78 : 62)) * f * r())
        return { rec, recYds: n(rec * (pos === 'WR' ? 11 + q * 4 : 10 + q * 2.5) * r()), recTd: n((2 + q * 11) * f * r()) }
      }
      if (pos === 'EDGE') return { tackles: n((28 + q * 34) * f * r()), sacks: t((2 + q * 14) * f * r(), 1) }
      if (pos === 'DT') return { tackles: n((24 + q * 30) * f * r()), sacks: t((1 + q * 10) * f * r(), 1) }
      if (pos === 'LB') return { tackles: n((65 + q * 90) * f * r()), sacks: t((0.5 + q * 6) * f * r(), 1), defInt: n(rng.int(0, 1 + q * 3) * f) }
      if (pos === 'CB' || pos === 'S') return { tackles: n(((pos === 'S' ? 55 : 38) + q * 40) * f * r()), defInt: n((0.5 + q * 6) * f * r()) }
      if (pos === 'K') {
        const fga = n(rng.int(24, 38) * f)
        return { fgm: n(fga * fclamp(0.74 + q * 0.2 + rng.float(-0.04, 0.04), 0, 1)), fga }
      }
      return {}
    }
    case 'basketball': {
      const big = pos === 'C' || pos === 'PF'
      return {
        ppg: t((5 + q * 24) * r()),
        rpg: t((big ? 4 + q * 9 : 2 + q * 5) * r()),
        apg: t((pos === 'PG' ? 3 + q * 7.5 : big ? 1 + q * 3.5 : 1.5 + q * 4.5) * r()),
        spg: t((0.4 + q * 1.3) * r(), 2),
        bpg: t((big ? 0.4 + q * 2.2 : 0.15 + q * 0.6) * r(), 2),
      }
    }
    case 'baseball': {
      if (pos === 'SP') {
        const era = t((5.3 - q * 3.0) * r(), 2)
        return { w: n((4 + q * 13) * (0.6 + pct * 0.8) * f * r()), l: n(Math.max(2, (14 - q * 8) * (1.4 - pct * 0.8)) * f * r()), era, so: n((80 + q * 170) * f * r()) }
      }
      if (pos === 'RP') return { sv: n((3 + q * 38) * (0.6 + pct * 0.8) * f * r()), era: t((4.9 - q * 2.9) * r(), 2), so: n((45 + q * 55) * f * r()) }
      const power = pos === 'DH' || pos === '1B' ? 1.12 : pos === 'C' || pos === '2B' || pos === 'SS' ? 0.72 : pos === 'CF' ? 0.85 : 1
      const speed = pos === 'CF' || pos === 'SS' || pos === '2B' ? 1 : 0.3
      const avg = t(0.218 + q * 0.092 + rng.float(-0.02, 0.02), 3)
      const hr = n((5 + q * 40) * power * f * r())
      return { avg, hr, rbi: n((hr * 2.2 + 22 + q * 20) * f * rng.float(0.9, 1.1)), hits: n(avg * 600 * f), sb: n((1 + q * 32) * speed * f * r()) }
    }
    case 'hockey': {
      if (pos === 'G') return { gw: n((10 + q * 26) * (0.55 + pct * 0.9) * f * r()), svp: t(0.893 + q * 0.03 + rng.float(-0.006, 0.006), 3), gaa: t((3.4 - q * 1.3) * r(), 2), shut: n(rng.int(0, 2 + q * 7) * f) }
      if (pos === 'D') {
        const g = n((2 + q * 17) * f * r())
        const a = n((10 + q * 55) * f * r())
        return { g, a, pts: g + a }
      }
      const g = n((7 + q * 42) * f * r())
      const a = n(((pos === 'C' ? 12 : 9) + q * (pos === 'C' ? 58 : 44)) * f * r())
      return { g, a, pts: g + a }
    }
    case 'soccer': {
      const scale = div > 1 ? 1.15 : 1
      if (pos === 'GK') return { cs: n((4 + q * 14) * (0.45 + pct * 0.9) * f * r() * scale) }
      if (pos === 'CB' || pos === 'RB' || pos === 'LB') return { goals: n(rng.int(0, 1 + q * 4) * f), assists: n((pos === 'CB' ? 0.5 + q * 2 : 1 + q * 7) * f * r()), cs: n((3 + q * 11) * (0.45 + pct * 0.9) * f * r()) }
      if (pos === 'ST') return { goals: n((4 + q * 25) * f * r() * scale), assists: n((1 + q * 7) * f * r()) }
      if (pos === 'RW' || pos === 'LW' || pos === 'AM') return { goals: n((2 + q * 16) * f * r() * scale), assists: n((2 + q * 14) * f * r()) }
      return { goals: n((0.5 + q * 7) * f * r()), assists: n((1 + q * 9) * f * r()) }
    }
  }
}

/** How productive a line is, for awards: about 0-100 for a great season. */
export function production(sport: Sport, pos: string, l: Line): number {
  const v = (k: string) => l[k] ?? 0
  switch (sport) {
    case 'football':
      if (pos === 'QB') return v('passYds') / 60 + v('passTd') * 1.1 - v('int') * 1.2 + v('rushYds') / 40
      if (pos === 'RB') return (v('rushYds') + v('recYds')) / 22 + (v('rushTd') + v('recTd')) * 1.2
      if (pos === 'WR' || pos === 'TE') return v('recYds') / 20 + v('recTd') * 1.5
      if (pos === 'K') return v('fgm') * 1.2
      return v('sacks') * 4 + v('tackles') / 2.4 + v('defInt') * 6
    case 'basketball':
      return v('ppg') * 2 + v('rpg') * 1.2 + v('apg') * 1.5 + v('spg') * 4 + v('bpg') * 4
    case 'baseball':
      if (pos === 'SP') return v('w') * 2.5 + v('so') / 6 + Math.max(0, 5 - v('era')) * 10
      if (pos === 'RP') return v('sv') * 1.2 + Math.max(0, 4.5 - v('era')) * 8
      return v('hr') * 1 + v('rbi') / 3 + v('avg') * 120 + v('sb') / 3
    case 'hockey':
      if (pos === 'G') return v('gw') * 1.3 + Math.max(0, v('svp') - 0.88) * 1200 + v('shut') * 2
      return v('pts') * 0.75 + v('g') * 0.4
    case 'soccer':
      if (pos === 'GK') return v('cs') * 4
      return v('goals') * 2.6 + v('assists') * 2 + v('cs') * 0.8
  }
}

const OFFENSE = new Set(['QB', 'RB', 'WR', 'TE', 'OT', 'OG', 'C', 'K'])
const DEFENSE_FB = new Set(['EDGE', 'DT', 'LB', 'CB', 'S'])

/** Adds a season to a career: totals add up, rates are weighted by games. */
export function addCareer(career: Line, line: Line, gp: number): Line {
  const out = { ...career }
  const before = out.gp ?? 0
  for (const [k, v] of Object.entries(line)) {
    if (STATS[k]?.rate) out[k] = (out[k] ?? 0) * (before / Math.max(1, before + gp)) + (v * gp) / Math.max(1, before + gp)
    else out[k] = (out[k] ?? 0) + v
  }
  out.gp = before + gp
  out.seasons = (out.seasons ?? 0) + 1
  return out
}

// ---------- Real league stars ----------

/** A star player on another team, followed year to year. */
export interface Star {
  name: string
  team: string
  pos: string
  born: number
  rating: number
  career: Line
  awards: string[]
  last?: StatYear
}

export type Seed = [string, string, string, number, number]
export const REAL_STARS: Partial<Record<LeagueKey, Seed[]>> = {
  football: [
    ['Josh Allen', 'Buffalo Bills', 'QB', 1996, 95],
    ['Patrick Mahomes', 'Kansas City Chiefs', 'QB', 1995, 94],
    ['Lamar Jackson', 'Baltimore Ravens', 'QB', 1997, 94],
    ['Joe Burrow', 'Cincinnati Bengals', 'QB', 1996, 92],
    ['Jalen Hurts', 'Philadelphia Eagles', 'QB', 1998, 88],
    ['Saquon Barkley', 'Philadelphia Eagles', 'RB', 1997, 93],
    ['Bijan Robinson', 'Atlanta Falcons', 'RB', 2002, 91],
    ['Derrick Henry', 'Baltimore Ravens', 'RB', 1994, 88],
    ["Ja'Marr Chase", 'Cincinnati Bengals', 'WR', 2000, 95],
    ['Justin Jefferson', 'Minnesota Vikings', 'WR', 1999, 94],
    ['CeeDee Lamb', 'Dallas Cowboys', 'WR', 1999, 91],
    ['Puka Nacua', 'Los Angeles Rams', 'WR', 2001, 90],
    ['Brock Bowers', 'Las Vegas Raiders', 'TE', 2002, 88],
    ['Myles Garrett', 'Cleveland Browns', 'EDGE', 1995, 96],
    ['Micah Parsons', 'Green Bay Packers', 'EDGE', 1999, 94],
    ['T.J. Watt', 'Pittsburgh Steelers', 'EDGE', 1994, 91],
    ['Chris Jones', 'Kansas City Chiefs', 'DT', 1994, 89],
    ['Fred Warner', 'San Francisco 49ers', 'LB', 1996, 90],
    ['Patrick Surtain II', 'Denver Broncos', 'CB', 2000, 91],
    ['Kyle Hamilton', 'Baltimore Ravens', 'S', 2001, 90],
  ],
  basketball: [
    ['Nikola Jokić', 'Denver Nuggets', 'C', 1995, 98],
    ['Shai Gilgeous-Alexander', 'Oklahoma City Thunder', 'PG', 1998, 97],
    ['Giannis Antetokounmpo', 'Milwaukee Bucks', 'PF', 1994, 96],
    ['Luka Dončić', 'Los Angeles Lakers', 'PG', 1999, 95],
    ['Victor Wembanyama', 'San Antonio Spurs', 'C', 2004, 94],
    ['Anthony Edwards', 'Minnesota Timberwolves', 'SG', 2001, 93],
    ['Jayson Tatum', 'Boston Celtics', 'SF', 1998, 92],
    ['Cade Cunningham', 'Detroit Pistons', 'PG', 2001, 91],
    ['Donovan Mitchell', 'Cleveland Cavaliers', 'SG', 1996, 91],
    ['Stephen Curry', 'Golden State Warriors', 'PG', 1988, 91],
    ['Jalen Brunson', 'New York Knicks', 'PG', 1996, 90],
    ['Evan Mobley', 'Cleveland Cavaliers', 'PF', 2001, 89],
    ['Jalen Williams', 'Oklahoma City Thunder', 'SF', 2001, 89],
    ['Kevin Durant', 'Houston Rockets', 'SF', 1988, 89],
    ['LeBron James', 'Los Angeles Lakers', 'SF', 1984, 88],
  ],
  baseball: [
    ['Shohei Ohtani', 'Los Angeles Dodgers', 'DH', 1994, 98],
    ['Aaron Judge', 'New York Yankees', 'RF', 1992, 96],
    ['Tarik Skubal', 'Detroit Tigers', 'SP', 1996, 96],
    ['Paul Skenes', 'Pittsburgh Pirates', 'SP', 2002, 95],
    ['Bobby Witt Jr.', 'Kansas City Royals', 'SS', 2000, 94],
    ['Juan Soto', 'New York Mets', 'LF', 1998, 93],
    ['Garrett Crochet', 'Boston Red Sox', 'SP', 1999, 92],
    ['Cal Raleigh', 'Seattle Mariners', 'C', 1996, 91],
    ['José Ramírez', 'Cleveland Guardians', '3B', 1992, 91],
    ['Vladimir Guerrero Jr.', 'Toronto Blue Jays', '1B', 1999, 91],
    ['Gunnar Henderson', 'Baltimore Orioles', 'SS', 2001, 90],
    ['Julio Rodríguez', 'Seattle Mariners', 'CF', 2000, 90],
    ['Mason Miller', 'San Diego Padres', 'RP', 1998, 90],
    ['Zack Wheeler', 'Philadelphia Phillies', 'SP', 1990, 90],
    ['Corbin Carroll', 'Arizona Diamondbacks', 'RF', 2000, 89],
    ['Kyle Schwarber', 'Philadelphia Phillies', 'DH', 1993, 88],
  ],
  hockey: [
    ['Connor McDavid', 'Edmonton Oilers', 'C', 1997, 98],
    ['Nathan MacKinnon', 'Colorado Avalanche', 'C', 1995, 96],
    ['Leon Draisaitl', 'Edmonton Oilers', 'C', 1995, 95],
    ['Nikita Kucherov', 'Tampa Bay Lightning', 'RW', 1993, 95],
    ['Cale Makar', 'Colorado Avalanche', 'D', 1998, 95],
    ['Connor Hellebuyck', 'Winnipeg Jets', 'G', 1993, 94],
    ['Auston Matthews', 'Toronto Maple Leafs', 'C', 1997, 93],
    ['Kirill Kaprizov', 'Minnesota Wild', 'LW', 1997, 93],
    ['David Pastrňák', 'Boston Bruins', 'RW', 1996, 92],
    ['Andrei Vasilevskiy', 'Tampa Bay Lightning', 'G', 1994, 92],
    ['Zach Werenski', 'Columbus Blue Jackets', 'D', 1997, 91],
    ['Jack Eichel', 'Vegas Golden Knights', 'C', 1996, 91],
    ['Mitch Marner', 'Vegas Golden Knights', 'RW', 1997, 91],
    ['Macklin Celebrini', 'San Jose Sharks', 'C', 2006, 90],
    ['Sidney Crosby', 'Pittsburgh Penguins', 'C', 1987, 88],
    ['Alex Ovechkin', 'Washington Capitals', 'LW', 1985, 85],
  ],
  soccer1: [
    ['Erling Haaland', 'Manchester City', 'ST', 2000, 96],
    ['Mohamed Salah', 'Liverpool', 'RW', 1992, 92],
    ['Bukayo Saka', 'Arsenal', 'RW', 2001, 92],
    ['Cole Palmer', 'Chelsea', 'AM', 2002, 91],
    ['Alexander Isak', 'Liverpool', 'ST', 1999, 91],
    ['William Saliba', 'Arsenal', 'CB', 2001, 91],
    ['Rodri', 'Manchester City', 'DM', 1996, 91],
    ['Virgil van Dijk', 'Liverpool', 'CB', 1991, 90],
    ['Declan Rice', 'Arsenal', 'CM', 1999, 90],
    ['Florian Wirtz', 'Liverpool', 'AM', 2003, 90],
    ['Alisson', 'Liverpool', 'GK', 1992, 90],
    ['Bruno Fernandes', 'Manchester United', 'AM', 1994, 89],
    ['David Raya', 'Arsenal', 'GK', 1995, 89],
    ['Bryan Mbeumo', 'Manchester United', 'RW', 1999, 87],
    ['Morgan Rogers', 'Aston Villa', 'AM', 2002, 87],
  ],
}

const POOL_SIZE: Record<LeagueKey, number> = { football: 24, basketball: 20, baseball: 22, hockey: 20, soccer1: 20, soccer2: 10, soccer3: 10 }
const POSITIONS: Record<Sport, string[]> = {
  football: ['QB', 'QB', 'RB', 'WR', 'WR', 'TE', 'EDGE', 'DT', 'LB', 'CB', 'S'],
  basketball: ['PG', 'SG', 'SF', 'PF', 'C'],
  baseball: ['SP', 'SP', 'RP', 'C', '1B', '2B', 'SS', '3B', 'LF', 'CF', 'RF', 'DH'],
  hockey: ['C', 'C', 'LW', 'RW', 'D', 'D', 'G'],
  soccer: ['ST', 'ST', 'RW', 'LW', 'AM', 'CM', 'DM', 'CB', 'RB', 'GK'],
}
export const PEAK: Record<Sport, number> = { football: 27, basketball: 28, baseball: 29, hockey: 27, soccer: 27 }

const sportOfKey = (k: LeagueKey): [Sport, number] => (k.startsWith('soccer') ? ['soccer', Number(k.slice(6))] : [k as Sport, 1])

/** League stars: the real ones first, then made-up rising players to fill the pool. */
export function seedStars(year: number, k: LeagueKey, teams: string[], rng: Rng): Star[] {
  const [sport] = sportOfKey(k)
  const out: Star[] = []
  for (const [name, team, pos, born, rating] of REAL_STARS[k] ?? []) {
    const age = year - born
    if (age > 40) continue
    // Stars past their prime fade the further the game is from today.
    const drift = Math.max(0, year - 2026)
    const fade = age > PEAK[sport] + 3 ? Math.min(20, drift * 1.5) : 0
    out.push({ name, team: teams.includes(team) ? team : rng.pick(teams), pos, born, rating: clamp(rating - fade), career: {}, awards: [] })
  }
  while (out.length < POOL_SIZE[k]) out.push(newStar(year, sport, teams, rng, k.startsWith('soccer') && k !== 'soccer1' ? -8 : 0))
  return out
}

function newStar(year: number, sport: Sport, teams: string[], rng: Rng, shift = 0, rookie = false): Star {
  const age = rookie ? rng.int(20, 23) : rng.int(22, 31)
  return {
    name: `${randomFirst('male', () => rng.next())} ${randomLast(() => rng.next())}`,
    team: rng.pick(teams),
    pos: rng.pick(POSITIONS[sport]),
    born: year - age,
    rating: clamp((rookie ? rng.int(70, 84) : rng.int(82, 92)) + shift),
    career: {},
    awards: [],
  }
}

/** A year older: young stars improve, old ones decline and retire, a few new ones arrive. */
export function ageStars(stars: Star[], year: number, k: LeagueKey, teams: string[], rng: Rng): Star[] {
  const [sport] = sportOfKey(k)
  const peak = PEAK[sport]
  const out: Star[] = []
  for (const st of stars) {
    const age = year - st.born
    const rating = age < peak ? st.rating + rng.int(0, 4) : age > peak + 3 ? st.rating - rng.int(1, 4) : st.rating + rng.int(-2, 2)
    if (age >= 38 || rating < 76 + (k === 'soccer1' || !k.startsWith('soccer') ? 0 : -8) || (age >= 35 && rng.chance(0.3))) continue
    // A few stars move teams each year.
    out.push({ ...st, rating: clamp(rating, 0, 99), team: rng.chance(0.06) ? rng.pick(teams) : teams.includes(st.team) ? st.team : rng.pick(teams), awards: st.awards.slice(), career: { ...st.career } })
  }
  const shift = k.startsWith('soccer') && k !== 'soccer1' ? -8 : 0
  for (let i = 0; i < 2 || out.length < POOL_SIZE[k]; i++) out.push(newStar(year, sport, teams, rng, shift, true))
  return out.slice(0, POOL_SIZE[k] + 4)
}

// ---------- Records ----------

export interface RecordMark {
  value: number
  name: string
  team: string
  when: string
  /** Set during the game: you or one of your teams' players. */
  yours?: boolean
}
export interface TeamMark {
  w: number
  l: number
  pts?: number
  team: string
  when: string
  yours?: boolean
}

type RecSeed = [string, number, string, string, string]
/** Real single-season records. */
const REAL_RECORDS: Partial<Record<LeagueKey, RecSeed[]>> = {
  football: [
    ['passYds', 5477, 'Peyton Manning', 'Denver Broncos', '2013'],
    ['passTd', 55, 'Peyton Manning', 'Denver Broncos', '2013'],
    ['rushYds', 2105, 'Eric Dickerson', 'Los Angeles Rams', '1984'],
    ['rushTd', 28, 'LaDainian Tomlinson', 'San Diego Chargers', '2006'],
    ['rec', 149, 'Michael Thomas', 'New Orleans Saints', '2019'],
    ['recYds', 1964, 'Calvin Johnson', 'Detroit Lions', '2012'],
    ['recTd', 23, 'Randy Moss', 'New England Patriots', '2007'],
    ['sacks', 22.5, 'T.J. Watt / Michael Strahan', 'Pittsburgh Steelers', '2021'],
    ['defInt', 14, 'Night Train Lane', 'Los Angeles Rams', '1952'],
  ],
  basketball: [
    ['ppg', 50.4, 'Wilt Chamberlain', 'Philadelphia Warriors', '1961-62'],
    ['rpg', 27.2, 'Wilt Chamberlain', 'Philadelphia Warriors', '1960-61'],
    ['apg', 14.5, 'John Stockton', 'Utah Jazz', '1989-90'],
    ['spg', 3.67, 'Alvin Robertson', 'San Antonio Spurs', '1985-86'],
    ['bpg', 5.56, 'Mark Eaton', 'Utah Jazz', '1984-85'],
  ],
  baseball: [
    ['hr', 73, 'Barry Bonds', 'San Francisco Giants', '2001'],
    ['rbi', 191, 'Hack Wilson', 'Chicago Cubs', '1930'],
    ['hits', 262, 'Ichiro Suzuki', 'Seattle Mariners', '2004'],
    ['avg', 0.426, 'Nap Lajoie', 'Philadelphia Athletics', '1901'],
    ['sb', 130, 'Rickey Henderson', 'Oakland Athletics', '1982'],
    ['w', 41, 'Jack Chesbro', 'New York Highlanders', '1904'],
    ['so', 383, 'Nolan Ryan', 'California Angels', '1973'],
    ['era', 1.12, 'Bob Gibson', 'St. Louis Cardinals', '1968'],
    ['sv', 62, 'Francisco Rodríguez', 'Los Angeles Angels', '2008'],
  ],
  hockey: [
    ['g', 92, 'Wayne Gretzky', 'Edmonton Oilers', '1981-82'],
    ['a', 163, 'Wayne Gretzky', 'Edmonton Oilers', '1985-86'],
    ['pts', 215, 'Wayne Gretzky', 'Edmonton Oilers', '1985-86'],
    ['gw', 48, 'Martin Brodeur / Braden Holtby', 'New Jersey Devils', '2006-07'],
    ['shut', 22, 'George Hainsworth', 'Montreal Canadiens', '1928-29'],
  ],
  soccer1: [
    ['goals', 36, 'Erling Haaland', 'Manchester City', '2022-23'],
    ['assists', 20, 'Thierry Henry / Kevin De Bruyne', 'Arsenal', '2002-03'],
    ['cs', 24, 'Petr Čech', 'Chelsea', '2004-05'],
  ],
}
const REAL_TEAM_RECORDS: Partial<Record<LeagueKey, TeamMark>> = {
  football: { w: 16, l: 0, team: 'New England Patriots', when: '2007' },
  basketball: { w: 73, l: 9, team: 'Golden State Warriors', when: '2015-16' },
  baseball: { w: 116, l: 46, team: 'Seattle Mariners', when: '2001' },
  hockey: { w: 62, l: 20, team: 'Tampa Bay Lightning', when: '2018-19' },
  soccer1: { w: 32, l: 2, pts: 100, team: 'Manchester City', when: '2017-18' },
}

export function seedRecords(k: LeagueKey): { players: Record<string, RecordMark>; team?: TeamMark } {
  const players: Record<string, RecordMark> = {}
  for (const [key, value, name, team, when] of REAL_RECORDS[k] ?? []) players[key] = { value, name, team, when }
  const team = REAL_TEAM_RECORDS[k]
  return { players, team: team ? { ...team } : undefined }
}

// ---------- Your own players: a season line for everyone on a team you run ----------

export interface FranchiseBook {
  seasons: { year: number; w: number; l: number; place: number; playoffs: boolean; champ: boolean }[]
  /** Best single season by stat. */
  bests: Record<string, { value: number; name: string; year: number }>
  /** Everyone who played for you: career numbers with the team. */
  careers: Record<string, { name: string; pos: string; from: number; to: number; line: Line }>
  awards: { year: number; award: string; name: string }[]
}

export const yearOf = (s: GameState) => s.character.birthYear + s.character.age

/** After the games, before contracts and the draft: every player on a team you run gets his numbers. */
export function playerSeasons(s: GameState, t: Team, rng: Rng) {
  const fo = t.fo
  if (!fo || !t.season) return
  const year = yearOf(s)
  const games = gamesOf(t.sport, t.division)
  const pct = t.sport === 'soccer' ? fclamp(1 - (t.season.place - 1) / 20, 0.05, 0.95) : t.season.wins / Math.max(1, t.season.wins + t.season.losses)
  // Who starts: the best at each spot plays the most.
  const seen: Record<string, number> = {}
  const order = [...fo.players].sort((a, b) => b.rating - a.rating)
  const book = (fo.book ??= { seasons: [], bests: {}, careers: {}, awards: [] })
  for (const p of order) {
    const depth = (seen[p.pos] = (seen[p.pos] ?? 0) + 1)
    const share = t.sport === 'hockey' && p.pos === 'G' ? (depth === 1 ? 0.75 : 0.3) : depth === 1 ? 1 : depth === 2 ? 0.75 : 0.45
    const gp = Math.max(1, Math.round(games * share * (1 - (p.injury ?? 0)) * rng.float(0.88, 1)))
    const line = statLine(t.sport, p.pos, p.rating, pct, gp, rng, t.division)
    const row: StatYear = { year, team: t.name, gp, line }
    p.stats = [...(p.stats ?? []), row]
    p.career = addCareer(p.career ?? {}, line, gp)
    const c = (book.careers[p.id] ??= { name: p.name, pos: p.pos, from: year, to: year, line: {} })
    c.to = year
    c.line = addCareer(c.line, line, gp)
    for (const [k, v] of Object.entries(line)) {
      const def = STATS[k]
      if (!def || (def.min && gp < Math.round((def.min / GAMES[t.sport === 'soccer' ? 'soccer' : t.sport]) * games))) continue
      const b = book.bests[k]
      if (!b || (def.low ? v < b.value : v > b.value)) book.bests[k] = { value: v, name: p.name, year }
    }
  }
  book.seasons = [...book.seasons, { year, w: t.season.wins, l: t.season.losses, place: t.season.place, playoffs: t.season.playoffs, champ: t.season.champion }]
  // This season's lines, kept for league awards even if the player leaves in the offseason.
  fo.lines = order.map((p) => ({ id: p.id, name: p.name, pos: p.pos, rating: p.rating, age: p.age, gp: p.stats![p.stats!.length - 1].gp, line: p.stats![p.stats!.length - 1].line, rookie: (p.stats?.length ?? 0) <= 1 && p.age <= 24 }))
}

/** Career leaders for a team you run, for one stat. */
export function franchiseLeaders(book: FranchiseBook | undefined, key: string, n = 5) {
  if (!book) return []
  const def = STATS[key]
  return Object.values(book.careers)
    .filter((c) => c.line[key] !== undefined && (!def?.rate || (c.line.gp ?? 0) >= 100))
    .sort((a, b) => (def?.low ? a.line[key] - b.line[key] : b.line[key] - a.line[key]))
    .slice(0, n)
}

/** The stats a franchise page shows leaders for. */
export const LEADER_KEYS: Record<Sport, string[]> = {
  football: ['passYds', 'passTd', 'rushYds', 'recYds', 'sacks', 'defInt'],
  basketball: ['ppg', 'rpg', 'apg'],
  baseball: ['hr', 'hits', 'rbi', 'w', 'so', 'sv'],
  hockey: ['g', 'a', 'pts', 'gw'],
  soccer: ['goals', 'assists', 'cs'],
}

// ---------- League awards ----------

interface Candidate {
  name: string
  team: string
  pos: string
  age: number
  rating: number
  gp: number
  line: Line
  pct: number
  rookie: boolean
  conf?: string
  champ: boolean
  /** One of your players: team id and player id. */
  mine?: { teamId: string; playerId: string }
  star?: Star
  /** A full-league player: his index in the league's player list. */
  lp?: number
}

export interface AwardRow {
  year: number
  award: string
  name: string
  team: string
  detail?: string
  yours?: boolean
}

type AwardDef = { name: string; who: (c: Candidate) => boolean; score: (c: Candidate) => number; conf?: string; coach?: boolean }

function awardDefs(k: LeagueKey, sport: Sport): AwardDef[] {
  const prod = (c: Candidate) => production(sport, c.pos, c.line)
  const any = () => true
  const mvp = (c: Candidate) => prod(c) * (0.7 + c.pct * 0.6) + c.rating * 0.2
  switch (k) {
    case 'football':
      return [
        { name: 'MVP', who: (c) => c.pos === 'QB' || prod(c) > 120, score: mvp },
        { name: 'Offensive Player of the Year', who: (c) => OFFENSE.has(c.pos) && c.pos !== 'K', score: prod },
        { name: 'Defensive Player of the Year', who: (c) => DEFENSE_FB.has(c.pos), score: prod },
        { name: 'Offensive Rookie of the Year', who: (c) => c.rookie && OFFENSE.has(c.pos), score: prod },
        { name: 'Defensive Rookie of the Year', who: (c) => c.rookie && DEFENSE_FB.has(c.pos), score: prod },
        { name: 'Super Bowl MVP', who: (c) => c.champ && OFFENSE.has(c.pos), score: (c) => prod(c) + (c.pos === 'QB' ? 40 : 0) },
        { name: 'Coach of the Year', who: any, score: () => 0, coach: true },
      ]
    case 'basketball':
      return [
        { name: 'MVP', who: any, score: mvp },
        { name: 'Defensive Player of the Year', who: any, score: (c) => c.line.spg * 12 + c.line.bpg * 12 + c.line.rpg * 1.5 },
        { name: 'Rookie of the Year', who: (c) => c.rookie, score: prod },
        { name: 'Scoring title', who: any, score: (c) => c.line.ppg ?? 0 },
        { name: 'Finals MVP', who: (c) => c.champ, score: prod },
        { name: 'Coach of the Year', who: any, score: () => 0, coach: true },
      ]
    case 'baseball': {
      const hitter = (c: Candidate) => c.pos !== 'SP' && c.pos !== 'RP'
      const out: AwardDef[] = []
      for (const conf of ['AL', 'NL']) {
        out.push(
          { name: `${conf} MVP`, conf, who: hitter, score: (c) => prod(c) * (0.8 + c.pct * 0.4) },
          { name: `${conf} Cy Young Award`, conf, who: (c) => c.pos === 'SP', score: prod },
          { name: `${conf} Rookie of the Year`, conf, who: (c) => c.rookie, score: prod },
        )
      }
      out.push({ name: 'Hank Aaron Award', who: hitter, score: prod }, { name: 'World Series MVP', who: (c) => c.champ, score: prod }, { name: 'Manager of the Year', who: any, score: () => 0, coach: true })
      return out
    }
    case 'hockey':
      return [
        { name: 'Hart Trophy (MVP)', who: any, score: (c) => (c.pos === 'G' ? prod(c) * 0.8 : prod(c)) * (0.7 + c.pct * 0.6) },
        { name: 'Art Ross Trophy (points leader)', who: (c) => c.pos !== 'G', score: (c) => c.line.pts ?? 0 },
        { name: 'Rocket Richard Trophy (goals)', who: (c) => c.pos !== 'G', score: (c) => c.line.g ?? 0 },
        { name: 'Vezina Trophy', who: (c) => c.pos === 'G', score: prod },
        { name: 'Norris Trophy', who: (c) => c.pos === 'D', score: prod },
        { name: 'Calder Trophy (rookie)', who: (c) => c.rookie, score: prod },
        { name: 'Conn Smythe Trophy (playoff MVP)', who: (c) => c.champ, score: prod },
        { name: 'Jack Adams Award (coach)', who: any, score: () => 0, coach: true },
      ]
    default: {
      const top = k === 'soccer1'
      return [
        { name: 'Player of the Season', who: any, score: (c) => prod(c) * (0.7 + c.pct * 0.6) },
        { name: 'Golden Boot', who: (c) => c.pos !== 'GK', score: (c) => (c.line.goals ?? 0) + (c.line.assists ?? 0) / 100 },
        { name: 'Golden Glove', who: (c) => c.pos === 'GK', score: (c) => c.line.cs ?? 0 },
        ...(top ? [{ name: 'Playmaker of the Season', who: (c: Candidate) => c.pos !== 'GK', score: (c: Candidate) => (c.line.assists ?? 0) + (c.line.goals ?? 0) / 100 }] : []),
        { name: 'Young Player of the Season', who: (c) => c.age <= 23, score: prod },
        { name: 'Manager of the Season', who: any, score: () => 0, coach: true },
      ]
    }
  }
}

export interface LeagueBook {
  stars: Star[]
  awards: AwardRow[]
  records: Record<string, RecordMark>
  team?: TeamMark
  /** Records broken this year. */
  broken?: string[]
}

/**
 * After everyone's season: league stars get their numbers, the league hands out awards and checks its record book.
 * `rows` are the league table (team name, wins, losses, points); `champion` the title winner.
 */
export function leagueYear(
  s: GameState,
  w: SportsWorld,
  k: LeagueKey,
  rng: Rng,
  rows: { name: string; w?: number; l?: number; pts?: number; yours?: boolean; conf?: string }[],
  champion: string,
) {
  const [sport, div] = sportOfKey(k)
  const year = w.year
  const teams = rows.map((r) => r.name)
  if (!teams.length) return
  const books = (w.books ??= {})
  const prev = books[k]
  const fresh = seedRecords(k)
  const seeded: LeagueBook = prev ?? { stars: seedStars(year, k, teams, rng), awards: [], records: fresh.players, team: fresh.team }
  const book: LeagueBook = { stars: prev ? ageStars(prev.stars, year, k, teams, rng) : seeded.stars, awards: seeded.awards.slice(), records: { ...seeded.records }, team: seeded.team && { ...seeded.team } }
  books[k] = book
  const games = gamesOf(sport, div)
  const rowOf = new Map(rows.map((r) => [r.name, r]))
  const pctOf = (team: string) => {
    const r = rowOf.get(team)
    if (!r) return 0.5
    if (sport === 'soccer') return fclamp((r.pts ?? 50) / (games * 2.6), 0.05, 0.95)
    return (r.w ?? 0) / Math.max(1, (r.w ?? 0) + (r.l ?? 0))
  }
  const mine = (s.sports?.teams ?? []).filter((t) => t.fo?.lines && t.sport === sport && t.season && (sport !== 'soccer' || rows.some((r) => r.yours && r.name === t.name)))
  const ownedNames = new Set(mine.map((t) => t.name))
  const taken = new Set(mine.flatMap((t) => t.fo!.taken ?? []))
  // Stars don't play for teams you run (those players are your own), and players you traded for are yours now.
  book.stars = book.stars.filter((st) => !taken.has(st.name))
  for (const st of book.stars) if (ownedNames.has(st.team)) st.team = rng.pick(teams.filter((x) => !ownedNames.has(x)))
  const cands: Candidate[] = []
  const L = w.pro?.[sport]
  if (L) {
    const pc = proCandidates(w, sport, new Set(teams.filter((n) => !ownedNames.has(n))))
    for (const c of pc)
      cands.push({ name: c.p.name, team: c.p.team, pos: c.p.pos, age: year - c.p.born, rating: c.rating, gp: c.line.gp, line: c.line.line, pct: pctOf(c.p.team), rookie: c.rookie, champ: c.p.team === champion, lp: c.i })
  } else for (const st of book.stars) {
    const age = year - st.born
    const pct = pctOf(st.team)
    const gp = Math.max(1, Math.round(games * rng.float(0.72, 1) * (rng.chance(0.12) ? rng.float(0.3, 0.8) : 1)))
    const line = statLine(sport, st.pos, st.rating, pct, gp, rng, div)
    st.last = { year, team: st.team, gp, line }
    const rookie = !st.career.seasons && age <= 24
    st.career = addCareer(st.career, line, gp)
    cands.push({ name: st.name, team: st.team, pos: st.pos, age, rating: st.rating, gp, line, pct, rookie, champ: st.team === champion, star: st })
  }
  for (const t of mine)
    for (const l of t.fo!.lines!)
      cands.push({ name: l.name, team: t.name, pos: l.pos, age: l.age, rating: l.rating, gp: l.gp, line: l.line, pct: pctOf(t.name), rookie: l.rookie, champ: t.name === champion, mine: { teamId: t.id, playerId: l.id } })
  if (sport === 'baseball') for (const c of cands) c.conf = rows.find((r) => r.name === c.team)?.conf
  // Your own pro career: an award your season already gave you is yours here too.
  const a = s.athlete
  const meLast = a && a.sport === sport ? a.proHistory?.[a.proHistory.length - 1] : undefined
  const myAwards = meLast && meLast.age === s.character.age && rowOf.has(meLast.team) ? meLast.awards : []
  const myName = `${s.character.firstName} ${s.character.lastName}`
  for (const def of awardDefs(k, sport)) {
    if (def.coach) {
      // The coach whose team beat expectations by the most.
      const best = [...rows].sort((x, y) => pctOf(y.name) + (y.yours ? 0.02 : 0) - pctOf(x.name) + rng.float(-0.08, 0.08))[0]
      const own = mine.find((t) => t.name === best.name)
      book.awards.push({ year, award: def.name, name: own ? own.coach.name : `${best.name} head coach`, team: best.name, yours: !!own || undefined })
      if (own) addLog(s, `${own.coach.name} of the ${own.name} won ${def.name}.`, 'good')
      continue
    }
    const mineKey = def.name.replace(/^(AL|NL) /, '')
    if (meLast && myAwards.some((x) => x === def.name || x === mineKey) && (!def.conf || rows.find((r) => r.name === meLast.team)?.conf === def.conf)) {
      book.awards.push({ year, award: def.name, name: myName, team: meLast.team, yours: true })
      continue
    }
    const pool = cands.filter((c) => def.who(c) && (!def.conf || c.conf === def.conf) && c.gp >= games * 0.4)
    if (!pool.length) continue
    let win = pool[0]
    let best = -Infinity
    for (const c of pool) {
      const v = def.score(c) * rng.float(0.94, 1.06)
      if (v > best) {
        best = v
        win = c
      }
    }
    const keys = statKeys(sport, win.pos).slice(0, 3)
    const detail = keys.map((key) => `${statText(key, win.line[key] ?? 0)} ${STATS[key].label}`).join(', ')
    book.awards.push({ year, award: def.name, name: win.name, team: win.team, detail, yours: !!win.mine || undefined })
    if (win.star) win.star.awards.push(`${year} ${def.name}`)
    if (win.lp !== undefined) proAward(w, sport, win.lp, def.name)
    if (win.mine) {
      const t = mine.find((x) => x.id === win.mine!.teamId)!
      const p = t.fo!.players.find((x) => x.id === win.mine!.playerId)
      if (p) {
        p.awards = [...(p.awards ?? []), `${year} ${def.name}`]
        const last = p.stats?.[p.stats.length - 1]
        if (last?.year === year) last.awards = [...(last.awards ?? []), def.name]
      }
      t.fo!.book?.awards.push({ year, award: def.name, name: win.name })
      addLog(s, `${win.name} of the ${t.name} won ${def.name}: ${detail}.`, 'good')
      t.fans = clamp(t.fans + 1)
    }
  }
  // The record book.
  book.broken = []
  const when = sport === 'football' || sport === 'baseball' ? String(year) : `${year - 1}-${String(year % 100).padStart(2, '0')}`
  for (const c of cands) {
    for (const [key, v] of Object.entries(c.line)) {
      const def = STATS[key]
      if (!def || (def.min && c.gp < Math.round((def.min / GAMES[sport]) * games))) continue
      if (key === 'int' || key === 'l' || key === 'fga') continue
      const rec = book.records[key]
      // Leagues with a real record book only track those records; lower divisions start their own.
      if (!rec && REAL_RECORDS[k]) continue
      if (rec ? (def.low ? v < rec.value : v > rec.value) : v > 0 && !def.low) {
        const had = rec
        book.records[key] = { value: v, name: c.name, team: c.team, when, yours: !!c.mine || undefined }
        if (had) {
          book.broken.push(`${c.name} (${c.team}) set the ${def.label} record: ${statText(key, v)}, past ${had.name}'s ${statText(key, had.value)}`)
          if (c.mine) addLog(s, `Record! ${c.name} of the ${c.team} set the league's single-season ${def.label} record with ${statText(key, v)}, breaking ${had.name}'s ${statText(key, had.value)}.`, 'good')
        }
      }
    }
  }
  if (L) {
    proLeaders(w, sport, cands, div)
    // The star players page: the best in the league right now.
    const top = L.players
      .filter((p) => rowOf.has(p.team))
      .map((p) => ({ p, r: rateOf(p, year) }))
      .sort((a, b) => b.r - a.r)
      .slice(0, 25)
    // Careers are worked out when you look (see the league screen).
    book.stars = top.map(({ p, r }) => ({ name: p.name, team: p.team, pos: p.pos, born: p.born, rating: r, career: {}, awards: p.aw ?? [], last: seasonLine(L, p, year) }))
  }
  // Team record: most wins, or points in soccer.
  const top = [...rows].sort((x, y) => (sport === 'soccer' ? (y.pts ?? 0) - (x.pts ?? 0) : (y.w ?? 0) - (x.w ?? 0)))[0]
  const old = book.team
  const better = !old || (sport === 'soccer' ? (top.pts ?? 0) > (old.pts ?? 0) : (top.w ?? 0) > old.w)
  if (top && better) {
    book.team = { w: top.w ?? 0, l: top.l ?? 0, pts: top.pts, team: top.name, when, yours: top.yours || undefined }
    if (old) book.broken.push(`The ${top.name} set the league record for ${sport === 'soccer' ? `points (${top.pts})` : `wins (${top.w})`}`)
    if (old && top.yours) addLog(s, `The ${top.name} set the league record for ${sport === 'soccer' ? 'points in a season' : 'wins in a season'}.`, 'good')
  }
}

export const leagueGames = gamesOf
export const statSport = sportOfKey

/** A stat line for a player on another team in a trade or a free agent: last season, made up from his rating. */
export function guessLine(sport: Sport, pos: string, rating: number, seed: number): Line {
  return statLine(sport, pos, rating, 0.5, Math.round(GAMES[sport] * 0.9), new Rng(mixSeed(seed, rating)))
}

export type { Player }

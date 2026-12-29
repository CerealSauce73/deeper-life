import type { AthSport } from './athlete'
import { finishText, isUsSport, randomExit } from './postseason'
import { mail } from './inbox'
import { askParents, mustAsk } from './parents'
import { cityOf, stateOf } from './places'
import type { Rng } from './rng'
import type { GameState, Outcome, Relative } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'
import { chessPro, collegeOf, hasDegree } from './school'
import { ELITE_US, stableSchool } from './schoolnames'
import { fullName, sameSchool } from './collegedata'
import { aidAt, tierOfSchool } from './admissions'

// Youth and college sports the way they really go: rec league, middle school, JV and varsity, travel and
// AAU ball, state playoffs, All-State teams, recruiting stars and national rankings, college offers with
// NIL money. The same season engine runs your own career and your kids' careers. Rich parents can buy a
// lot of it (coaches, elite clubs, a powerhouse school, a booster check) but not all of it.

export type Level = 'rec' | 'middle' | 'jv' | 'varsity' | 'college'
export type Tier = 'blue' | 'power' | 'mid' | 'small'
export type ClubTier = 'travel' | 'elite'
export type CoachTier = 'local' | 'elite' | 'legend'

type TeamSport = 'football' | 'basketball' | 'baseball' | 'hockey' | 'soccer'
const TEAM: TeamSport[] = ['football', 'basketball', 'baseball', 'hockey', 'soccer']
const isTeam = (sport: AthSport): sport is TeamSport => (TEAM as string[]).includes(sport)

export const LEVELS: Record<Level, string> = { rec: 'Rec league', middle: 'Middle school', jv: 'JV', varsity: 'Varsity', college: 'College' }

export const POSITIONS: Record<TeamSport, Record<string, string>> = {
  football: { QB: 'Quarterback', RB: 'Running back', WR: 'Wide receiver', TE: 'Tight end', OL: 'Offensive line', DL: 'Defensive line', LB: 'Linebacker', DB: 'Defensive back', K: 'Kicker' },
  basketball: { PG: 'Point guard', SG: 'Shooting guard', SF: 'Small forward', PF: 'Power forward', C: 'Center' },
  baseball: { P: 'Pitcher', C: 'Catcher', SS: 'Shortstop', '2B': 'Second base', '3B': 'Third base', '1B': 'First base', OF: 'Outfield' },
  hockey: { C: 'Center', W: 'Wing', D: 'Defense', G: 'Goalie' },
  soccer: { GK: 'Goalkeeper', DEF: 'Defender', MID: 'Midfielder', FWD: 'Forward' },
}
export const positionLabel = (sport: AthSport, pos?: string) => (pos && isTeam(sport) ? (POSITIONS[sport][pos] ?? pos) : '')

const GAMES: Record<TeamSport, number> = { football: 10, basketball: 26, baseball: 24, hockey: 28, soccer: 18 }

export const CLUBS: Record<ClubTier, { label: string; cost: number; grow: number; exposure: number; strength: number; blurb: string }> = {
  travel: { label: 'Travel team', cost: 6_000, grow: 1, exposure: 2, strength: 55, blurb: 'Weekend tournaments in other towns. Better competition, more people watching.' },
  elite: { label: 'Elite club', cost: 18_000, grow: 2, exposure: 5, strength: 75, blurb: 'AAU, 17U, academy teams and national circuits. Where college coaches go to scout.' },
}
export const COACHES: Record<CoachTier, { label: string; cost: number; grow: number; exposure: number; blurb: string }> = {
  local: { label: 'Private coach', cost: 5_000, grow: 1, exposure: 0, blurb: 'Lessons twice a week.' },
  elite: { label: 'Elite trainer', cost: 30_000, grow: 2, exposure: 1, blurb: 'Year-round training, film and a strength plan.' },
  legend: { label: 'A former pro as your coach', cost: 150_000, grow: 3, exposure: 2, blurb: 'A Hall of Famer on speed dial. Scouts take the call.' },
}
export const SHOWCASE_COST = 1_500

/** What the summer circuit's national title is called in each sport. */
const NATIONALS: Record<TeamSport, string> = {
  football: '7-on-7 national champions',
  basketball: 'AAU national champions',
  baseball: 'Perfect Game national champions',
  hockey: 'USA Hockey national champions',
  soccer: 'ECNL national champions',
}
const ALL_STAR_GAME: Record<TeamSport, string> = {
  football: 'Under Armour All-America Game',
  basketball: "McDonald's All-American Game",
  baseball: 'Perfect Game All-American Classic',
  hockey: 'CCM/USA Hockey All-American Prospects Game',
  soccer: 'High School All-American Game',
}
const NATIONAL_AWARD: Record<TeamSport, string> = {
  football: 'Heisman Trophy',
  basketball: 'Naismith Player of the Year',
  baseball: 'Golden Spikes Award',
  hockey: 'Hobey Baker Award',
  soccer: 'Hermann Trophy',
}

/** Real programs, by tier. Blue bloods win titles and pay the biggest NIL deals. */
export const COLLEGES: Record<TeamSport | 'tennis' | 'golf' | 'chess', Record<Tier, string[]>> = {
  football: {
    blue: ['Alabama', 'Georgia', 'Ohio State', 'Texas', 'Michigan', 'LSU', 'Oregon', 'Notre Dame'],
    power: ['Penn State', 'USC', 'Florida State', 'Tennessee', 'Clemson', 'Miami', 'Oklahoma', 'Texas A&M', 'Ole Miss', 'Wisconsin', 'Utah', 'Washington'],
    mid: ['Boise State', 'Memphis', 'Tulane', 'App State', 'San Diego State', 'Liberty', 'UNLV', 'James Madison'],
    small: ['North Dakota State (FCS)', 'Montana (FCS)', 'Grand Valley State (D2)', 'Ferris State (D2)', 'Mount Union (D3)'],
  },
  basketball: {
    blue: ['Duke', 'Kentucky', 'Kansas', 'North Carolina', 'UConn', 'UCLA', 'Gonzaga', 'Arizona'],
    power: ['Michigan State', 'Villanova', 'Houston', 'Baylor', 'Purdue', 'Tennessee', 'Auburn', 'Indiana', 'Texas', 'Creighton', 'Alabama', 'Florida'],
    mid: ["Saint Mary's", 'Dayton', 'VCU', 'San Diego State', 'Drake', 'Belmont', 'Florida Atlantic', 'Wichita State'],
    small: ['Nova Southeastern (D2)', 'Northwest Missouri State (D2)', 'Emory (D3)', 'Trinity (D3)'],
  },
  baseball: {
    blue: ['LSU', 'Vanderbilt', 'Florida', 'Texas A&M', 'Wake Forest', 'Tennessee', 'Arkansas', 'Stanford'],
    power: ['Ole Miss', 'Virginia', 'Oregon State', 'Florida State', 'Clemson', 'TCU', 'Texas', 'Mississippi State', 'Arizona', 'NC State'],
    mid: ['Coastal Carolina', 'Dallas Baptist', 'Southern Miss', 'Long Beach State', 'East Carolina', 'Cal State Fullerton'],
    small: ['Tampa (D2)', 'Angelo State (D2)', 'Wartburg (D3)', 'Johns Hopkins (D3)'],
  },
  hockey: {
    blue: ['Michigan', 'Boston College', 'Denver', 'Minnesota', 'Boston University', 'North Dakota'],
    power: ['Wisconsin', 'Minnesota Duluth', 'Notre Dame', 'Michigan State', 'Quinnipiac', 'Cornell', 'Harvard', 'Penn State'],
    mid: ['Providence', 'UMass', 'Northeastern', 'Western Michigan', 'Ohio State', 'Colorado College'],
    small: ['Adrian (D3)', 'Norwich (D3)', 'Hobart (D3)', 'Utica (D3)'],
  },
  soccer: {
    blue: ['Stanford', 'North Carolina', 'UCLA', 'Clemson', 'Virginia', 'Indiana', 'Wake Forest', 'Florida State'],
    power: ['Georgetown', 'Duke', 'Notre Dame', 'Penn State', 'Washington', 'Maryland', 'Syracuse', 'Kentucky'],
    mid: ['Creighton', 'Denver', 'Marshall', 'Akron', 'Saint Louis', 'Vermont'],
    small: ['Lynn (D2)', 'Charleston (D2)', 'Messiah (D3)', 'Tufts (D3)'],
  },
  tennis: {
    blue: ['Stanford', 'Virginia', 'Ohio State', 'TCU', 'Texas', 'Georgia'],
    power: ['USC', 'UCLA', 'Florida', 'Michigan', 'Baylor', 'Wake Forest', 'Tennessee'],
    mid: ['Columbia', 'Harvard', 'Rice', 'Princeton', 'Tulsa'],
    small: ['Barry (D2)', 'West Florida (D2)', 'Emory (D3)', 'Claremont-Mudd-Scripps (D3)'],
  },
  golf: {
    blue: ['Oklahoma State', 'Texas', 'Stanford', 'Vanderbilt', 'Auburn', 'Arizona State'],
    power: ['Florida', 'Georgia', 'North Carolina', 'Alabama', 'Oklahoma', 'Illinois', 'Pepperdine'],
    mid: ['Texas Tech', 'San Diego State', 'Kent State', 'Augusta University', 'UNLV'],
    small: ['Barry (D2)', 'Lynn (D2)', 'Methodist (D3)', 'Emory (D3)'],
  },
  chess: {
    blue: ['Saint Louis University', 'Webster University', 'UT Rio Grande Valley'],
    power: ['UT Dallas', 'Texas Tech', 'University of Missouri'],
    mid: ['Stanford University', 'Columbia University', 'UMBC'],
    small: ['Maryville University', 'Lindenwood University'],
  },
}
const TIER_STRENGTH: Record<Tier, [number, number]> = { blue: [84, 95], power: [70, 84], mid: [56, 70], small: [40, 56] }
export const TIER_LABEL: Record<Tier, string> = { blue: 'Blue blood', power: 'Power conference', mid: 'Mid-major', small: 'Small college' }

/** High schools that recruit the best players in the country. */
const POWERHOUSES = ['IMG Academy', 'Mater Dei', 'Montverde Academy', 'St. John Bosco', 'Bishop Gorman', 'De La Salle', 'Oak Hill Academy', 'St. Thomas Aquinas']
const SCHOOL_WORDS = ['Central', 'North', 'South', 'East', 'West', 'Lincoln', 'Washington', 'Jefferson', 'Roosevelt', 'Kennedy', 'Valley', 'Ridge', 'Lakeside', 'Hillcrest']

export interface SeasonLine {
  age: number
  level: Level
  team: string
  w?: number
  l?: number
  finish: string
  stats: string
  awards: string[]
  starter: boolean
  /** College: where you sat on the depth chart. */
  role?: Role
}

export type Role = 'star' | 'starter' | 'rotation' | 'bench' | 'redshirt'
export const ROLE_LABELS: Record<Role, string> = { star: 'Star', starter: 'Starter', rotation: 'Rotation player', bench: 'Bench', redshirt: 'Redshirt' }
const ROLE_BAR: Record<Tier, number> = { blue: 66, power: 60, mid: 52, small: 42 }
/** Your spot on a college depth chart: the bar is higher at better programs, and freshmen start a step behind. */
export function collegeRole(skill: number, tier: Tier, seasons: number): Exclude<Role, 'redshirt'> {
  const bar = ROLE_BAR[tier] + (seasons === 0 ? 3 : 0)
  return skill >= bar + 14 ? 'star' : skill >= bar ? 'starter' : skill >= bar - 8 ? 'rotation' : 'bench'
}
const NIL_ROLE: Record<Role, number> = { star: 4, starter: 1.5, rotation: 0.5, bench: 0.15, redshirt: 0.1 }
const NIL_PROGRAM: Record<Tier, number> = { blue: 150_000, power: 60_000, mid: 15_000, small: 0 }
/** What a collective pays a college player a year, by program, role, awards and position. */
export function nilFor(role: Role, tier: Tier, awards: string[], pos?: string) {
  return Math.round((NIL_PROGRAM[tier] * NIL_ROLE[role] * (awards.some((a) => a.includes('All-American')) ? 2 : 1) * (pos === 'QB' || pos === 'PG' ? 1.8 : 1)) / 1000) * 1000
}

export interface Offer {
  school: string
  tier: Tier
  nil: number
}

export interface YouthCareer {
  position?: string
  school: { name: string; strength: number; powerhouse?: boolean }
  club?: ClubTier
  coach?: CoachTier
  /** Buzz from showcases, camps and awards. Fades each year. */
  exposure: number
  rank?: number
  stars: number
  history: SeasonLine[]
  trophies: string[]
  awards: string[]
  offers?: Offer[]
  college?: { name: string; tier: Tier; strength: number }
  nil?: number
  showcase?: number
  /** Chess: norms toward IM and GM. */
  norms?: number
  /** College seasons played: four years of eligibility. */
  elig?: number
  /** Redshirt: 'planned' sits out next season, 'used' once it's spent. */
  redshirt?: 'planned' | 'used'
  /** In the transfer portal: the offers are from programs that want you to transfer. */
  portal?: boolean
  /** Official visits taken as a recruit (five at most, like the NCAA rule). */
  visits?: string[]
  /** Your spot on your college depth chart. */
  role?: Role
}

export const newCareer = (rng: Rng, sport: AthSport, city: string): YouthCareer => ({
  position: isTeam(sport) ? rng.pick(Object.keys(POSITIONS[sport])) : undefined,
  school: { name: `${rng.pick([city.split(',')[0], ...SCHOOL_WORDS])} High`, strength: rng.int(35, 70) },
  exposure: 0,
  stars: 0,
  history: [],
  trophies: [],
  awards: [],
})

export function levelFor(sport: AthSport, age: number, skill: number, college: boolean): Level {
  if (college) return 'college'
  if (age <= 10) return 'rec'
  if (age <= 13) return 'middle'
  if (!isTeam(sport)) return 'varsity'
  if (age === 14) return skill >= 48 ? 'varsity' : 'jv'
  return skill >= 36 + (17 - age) * 3 ? 'varsity' : 'jv'
}

/** Higher is better: skill, how young you are for it, and how much the scouts have seen. */
export const recruitScore = (skill: number, age: number, exposure: number) => skill + Math.max(0, 17 - age) * 2.5 + exposure
export const nationalRank = (score: number) => Math.max(1, Math.round(5000 * Math.max(0.02, (100 - Math.min(99, score)) / 50) ** 3.5))
export const starsFor = (rank: number) => (rank <= 32 ? 5 : rank <= 300 ? 4 : rank <= 1500 ? 3 : rank <= 4000 ? 2 : 0)

const binom = (rng: Rng, n: number, p: number) => Array.from({ length: n }).filter(() => rng.chance(p)).length
const r0 = (n: number) => Math.max(0, Math.round(n))
const avg = (n: number) => n.toFixed(3).replace(/^0/, '')

/** A stat line the way a newspaper would print it. */
const PRO_GAMES: Record<TeamSport, number> = { football: 17, basketball: 82, baseball: 162, hockey: 82, soccer: 38 }

/** A pro season's record and stat line for a team sport. Null for solo sports. */
export function proSeason(sport: AthSport, pos: string | undefined, perf: number, champ: boolean, rng: Rng): { w: number; l: number; stats: string; nums: Record<string, number>; finish: string } | null {
  if (!isTeam(sport)) return null
  const games = PRO_GAMES[sport]
  // One player moves a basketball team a lot and a baseball team a little.
  const pull = sport === 'basketball' ? 80 : sport === 'football' ? 110 : 170
  const winP = champ ? rng.float(0.56, 0.7) : Math.max(0.3, Math.min(0.7, 0.5 + (perf - 75) / pull + rng.float(-0.1, 0.1)))
  const w = Math.round(games * winP)
  // US leagues: the Sports World playoff bracket rewrites this with the real round later in the year.
  const finish = champ
    ? 'Won the championship'
    : winP < 0.55
      ? 'Missed the playoffs'
      : isUsSport(sport)
        ? finishText(sport, randomExit(sport, rng))
        : rng.pick(['Lost in the first round', 'Lost in the second round', 'Lost in the conference finals'])
  const p = pos ?? Object.keys(POSITIONS[sport])[0]
  const st = proStats(sport, p, perf, rng)
  return { w, l: games - w, finish, stats: st.text, nums: st.nums }
}

/** Stat lines on a pro scale: perf 60 is a fringe player, 95 a league leader. The numbers are kept for career totals. */
export function proStats(sport: TeamSport, pos: string, perf: number, rng: Rng): { text: string; nums: Record<string, number> } {
  const q = Math.max(0, Math.min(1.15, (perf - 60) / 35)) * rng.float(0.88, 1.12)
  const n = (lo: number, span: number) => Math.max(0, Math.round(lo + q * span))
  const avg = (x: number) => x.toFixed(3).replace(/^0/, '')
  const out = (text: string, nums: Record<string, number>) => ({ text, nums })
  switch (sport) {
    case 'football': {
      const g = Math.min(17, n(12, 6))
      if (pos === 'QB') {
        const yds = n(2400, 2600)
        const td = n(14, 32)
        const int = Math.max(4, Math.round(15 - q * 9))
        return out(`${yds.toLocaleString('en-US')} passing yards, ${td} TD, ${int} INT`, { g, passYds: yds, passTD: td, int })
      }
      if (pos === 'RB') {
        const yds = n(450, 1400)
        const car = n(130, 170)
        const td = n(3, 14)
        return out(`${yds.toLocaleString('en-US')} rushing yards, ${td} TD, ${(yds / car).toFixed(1)} per carry`, { g, rushYds: yds, rushTD: td, carries: car })
      }
      if (pos === 'WR' || pos === 'TE') {
        const yds = pos === 'WR' ? n(450, 1250) : n(300, 950)
        const rec = Math.round(yds / (pos === 'WR' ? 13.5 : 11.5))
        const td = n(2, 12)
        return out(`${rec} catches, ${yds.toLocaleString('en-US')} yards, ${td} TD`, { g, rec, recYds: yds, recTD: td })
      }
      if (pos === 'OL') {
        const sa = Math.max(0, Math.round(6 - q * 5))
        return out(`Started ${g} games, ${sa} sacks allowed`, { g, starts: g, sacksAllowed: sa })
      }
      if (pos === 'K') {
        const att = n(26, 10)
        const made = Math.round(att * Math.min(0.97, 0.78 + q * 0.17))
        return out(`${made}/${att} field goals, long of ${n(48, 10)}`, { g, fgm: made, fga: att })
      }
      if (pos === 'DB') {
        const tk = n(35, 50)
        const ints = n(0, 7)
        return out(`${tk} tackles, ${ints} interceptions`, { g, tackles: tk, ints })
      }
      const tk = n(30, 90)
      const sacks = Math.round((pos === 'DL' ? 2 : 1) + q * (pos === 'DL' ? 15 : 9))
      return out(`${tk} tackles, ${sacks} sacks`, { g, tackles: tk, sacks })
    }
    case 'basketball': {
      const g = Math.min(82, n(55, 25))
      const big = pos === 'C' || pos === 'PF'
      const ppg = 5 + q * 25
      const rpg = big ? 3 + q * 9 : 2 + q * 5
      const apg = pos === 'PG' ? 2 + q * 8 : big ? 1 + q * 3 : 1.5 + q * 4
      return out(`${ppg.toFixed(1)} points, ${rpg.toFixed(1)} rebounds, ${apg.toFixed(1)} assists a game`, { g, pts: Math.round(ppg * g), reb: Math.round(rpg * g), ast: Math.round(apg * g) })
    }
    case 'baseball': {
      if (pos === 'P') {
        const ip = n(90, 110)
        const era = Math.max(1.8, 5.2 - q * 3)
        const so = Math.round(ip * (0.75 + q * 0.45))
        const w = n(4, 16)
        const l = Math.max(2, Math.round(12 - q * 7))
        return out(`${w}-${l}, ${era.toFixed(2)} ERA, ${so} strikeouts in ${ip} innings`, { ip, er: Math.round((era * ip) / 9), so, pw: w, pl: l })
      }
      const ab = n(380, 220)
      const ba = Math.min(0.36, 0.225 + q * 0.095)
      const hr = n(5, 40)
      const rbi = n(30, 95)
      return out(`${avg(ba)} average, ${hr} HR, ${rbi} RBI`, { ab, h: Math.round(ab * ba), hr, rbi })
    }
    case 'hockey': {
      const g = Math.min(82, n(55, 25))
      if (pos === 'G') {
        const gaa = Math.max(1.8, 3.4 - q * 1.4)
        const sv = Math.min(0.935, 0.893 + q * 0.035)
        const gp = Math.min(70, n(30, 35))
        return out(`${gaa.toFixed(2)} GAA, ${avg(sv)} save %`, { gp, ga: Math.round(gaa * gp), shots: Math.round((gaa * gp) / (1 - sv)), so: n(1, 7) })
      }
      const goals = pos === 'D' ? n(2, 18) : n(6, 44)
      const a = pos === 'D' ? n(10, 50) : n(10, 60)
      return out(`${goals} goals, ${a} assists`, { g, goals, assists: a })
    }
    case 'soccer': {
      const apps = Math.min(38, n(20, 16))
      if (pos === 'GK') {
        const cs = n(4, 16)
        return out(`${cs} clean sheets, ${n(64, 15)}% saves`, { apps, cleanSheets: cs })
      }
      const goals = pos === 'DEF' ? n(0, 5) : pos === 'MID' ? n(2, 12) : n(4, 30)
      const a = pos === 'DEF' ? n(1, 6) : pos === 'MID' ? n(3, 13) : n(2, 10)
      return out(`${goals} goals, ${a} assists`, { apps, goals, assists: a })
    }
  }
}

function statLine(sport: TeamSport, pos: string, perf: number, games: number, rng: Rng, mult: number): string {
  const p = Math.max(10, perf) * mult
  const j = () => rng.float(0.85, 1.15)
  switch (sport) {
    case 'football': {
      if (pos === 'QB') {
        const yds = r0(games * (p * 3) * j())
        return `${yds.toLocaleString('en-US')} passing yards, ${r0(yds / 130)} TD, ${r0(games * (1.6 - p / 80) * j())} INT`
      }
      if (pos === 'RB') {
        const yds = r0(games * p * 1.7 * j())
        return `${yds.toLocaleString('en-US')} rushing yards, ${r0(yds / 85)} TD, ${(4 + p / 25).toFixed(1)} per carry`
      }
      if (pos === 'WR' || pos === 'TE') {
        const yds = r0(games * p * (pos === 'WR' ? 1.2 : 0.75) * j())
        return `${r0(yds / 15)} catches, ${yds.toLocaleString('en-US')} yards, ${r0(yds / 110)} TD`
      }
      if (pos === 'OL') return `${r0(games * p * 0.06 * j())} pancake blocks, ${r0(games * (1.2 - p / 90))} sacks allowed`
      if (pos === 'K') {
        const att = r0(games * 1.6)
        return `${r0(att * Math.min(0.97, 0.4 + p / 140))}/${att} field goals, long of ${r0(30 + p / 3)}`
      }
      if (pos === 'DB') return `${r0(games * p * 0.07 * j())} tackles, ${r0(games * p * 0.006 * j())} interceptions`
      return `${r0(games * p * 0.11 * j())} tackles, ${(games * p * (pos === 'DL' ? 0.013 : 0.007) * j()).toFixed(1)} sacks`
    }
    case 'basketball': {
      const ppg = Math.max(1.5, (p - 30) * 0.38 * j())
      const big = pos === 'C' || pos === 'PF'
      return `${ppg.toFixed(1)} points, ${(ppg * (big ? 0.55 : 0.22)).toFixed(1)} rebounds, ${(ppg * (pos === 'PG' ? 0.32 : big ? 0.1 : 0.16)).toFixed(1)} assists a game`
    }
    case 'baseball': {
      if (pos === 'P') {
        const ip = r0(games * 2.6 * j())
        return `${Math.max(0.4, 7.2 - p * 0.075).toFixed(2)} ERA, ${r0(ip * (0.5 + p / 90))} strikeouts in ${ip} innings`
      }
      return `${avg(Math.min(0.55, 0.17 + p * 0.0035 * j()))} average, ${r0(games * p * 0.006 * j())} HR, ${r0(games * p * 0.025 * j())} RBI`
    }
    case 'hockey': {
      if (pos === 'G') return `${Math.max(1.2, 4.6 - p * 0.04).toFixed(2)} GAA, ${avg(Math.min(0.94, 0.84 + p * 0.0011))} save %`
      const g = r0(games * p * (pos === 'D' ? 0.004 : 0.011) * j())
      return `${g} goals, ${r0(g * (pos === 'D' ? 3 : 1.3) * j())} assists`
    }
    case 'soccer': {
      if (pos === 'GK') return `${r0(games * p * 0.006 * j())} clean sheets, ${r0(Math.min(90, 55 + p * 0.35))}% saves`
      const g = r0(games * p * (pos === 'FWD' ? 0.012 : pos === 'MID' ? 0.006 : 0.002) * j())
      return `${g} goals, ${r0(games * p * (pos === 'MID' ? 0.009 : 0.004) * j())} assists`
    }
  }
}

const ROUNDS: Record<Level, string[]> = {
  rec: ['Rec league final'],
  middle: ['League semifinal', 'League final'],
  jv: ['JV conference final'],
  varsity: ['District final', 'Regional final', 'State semifinal', 'State championship'],
  college: ['Conference championship', 'Second round', 'Final Four', 'National championship'],
}
const TITLE_ROUNDS = new Set(['State championship', 'National championship'])

export interface Player {
  sport: AthSport
  skill: number
  y: YouthCareer
  /** Who to name in news: "You" or "Max". */
  who: string
  /** Chess: the live classical rating, when there is one. */
  rating?: number
}

/**
 * One season for a school or college player. Fills in the record, playoffs, stats, awards, trophies and
 * recruiting. Returns the season line and whether it won the state or national title.
 */
export function playSeason(s: GameState, rng: Rng, p: Player, age: number, perf: number, college: boolean): { line: SeasonLine; title: boolean } {
  const y = p.y
  // Walk-ons play for their own school (or the state school, for kids).
  if (college && !y.college) {
    const mine = p.who === 'You' && s.education.stage === 'university' ? mySchool(s) : undefined
    const tier = mine ? programTier(p.sport, mine) : undefined
    const [lo, hi] = TIER_STRENGTH[tier ?? 'mid']
    y.college = mine ? { name: mine, tier: tier ?? 'small', strength: tier ? rng.int(lo, hi) : rng.int(35, 50) } : { name: `${stateOf(cityOf(s))?.name ?? 'State'} State`, tier: 'mid', strength: rng.int(55, 68) }
  }
  const level = levelFor(p.sport, age, p.skill, college)
  const team = college ? (y.college?.name ?? 'Your college') : level === 'rec' ? `${cityOf(s).name} rec league` : level === 'middle' ? `${y.school.name.replace(' High', '')} Middle` : y.school.name
  const strength = college ? (y.college?.strength ?? 55) : level === 'rec' || level === 'middle' ? 50 : y.school.strength - (level === 'jv' ? 10 : 0)
  const awards: string[] = []
  const trophies: string[] = []
  const state = stateOf(cityOf(s))?.name ?? 'State'
  let title = false
  let line: SeasonLine
  const role = college && isTeam(p.sport) ? collegeRole(p.skill, y.college?.tier ?? 'mid', y.elig ?? 0) : undefined
  const starter = college ? (role ? role === 'star' || role === 'starter' : true) : level !== 'varsity' || p.skill >= 42
  // College is a step up: the same player looks worse against better players.
  const rel = college ? perf - 12 + (y.college ? (70 - y.college.strength) / 3 : 0) : perf
  if (isTeam(p.sport)) {
    const games = GAMES[p.sport]
    // One great player lifts a basketball team more than a football team.
    const star = p.sport === 'basketball' ? 0.4 : 0.25
    const power = strength * (1 - star) + (starter ? rel : strength) * star
    const winP = Math.max(0.08, Math.min(0.93, 0.5 + (power - 55) / 45))
    const w = binom(rng, games, winP)
    const l = games - w
    let finish = w / games >= 0.55 ? '' : 'Missed the playoffs'
    if (!finish) {
      const rounds = ROUNDS[level]
      finish = `Won the ${rounds[rounds.length - 1].toLowerCase()}`
      for (let i = 0; i < rounds.length; i++) {
        const need = college && i === 1 && w / games < 0.68
        if (need || !rng.chance(Math.max(0.1, winP - 0.07 * i))) {
          finish = i === 0 ? `Lost in the ${rounds[0].toLowerCase()}` : `Won the ${rounds[i - 1].toLowerCase()}, lost in the ${rounds[i].toLowerCase()}`
          break
        }
        if (rounds[i] !== 'Second round' && rounds[i] !== 'State semifinal' && rounds[i] !== 'Final Four' && rounds[i] !== 'League semifinal')
          trophies.push(`${college || level !== 'varsity' ? '' : `${state} `}${rounds[i].replace(' final', ' champions').replace(' championship', ' champions')}`)
        if (TITLE_ROUNDS.has(rounds[i])) title = true
      }
    }
    // In-season tournaments and the summer circuit.
    if (level === 'varsity' && p.sport !== 'football' && rng.chance(winP * 0.3)) trophies.push(`${rng.pick(['Holiday', 'Thanksgiving', 'Spring', 'Invitational'])} tournament champions`)
    if (y.club && !college && age >= 12 && rng.chance(((CLUBS[y.club].strength + rel) / 200) * (y.club === 'elite' ? 0.22 : 0.08))) trophies.push(`${NATIONALS[p.sport]}, ${Math.min(17, age)}U`)
    const pos = y.position ?? Object.keys(POSITIONS[p.sport])[0]
    const mult = { rec: 0.55, middle: 0.7, jv: 0.85, varsity: 1, college: 1 }[level]
    const stats = starter
      ? statLine(p.sport, pos, rel, games, rng, mult)
      : role === 'rotation'
        ? `Rotation: ${statLine(p.sport, pos, rel * 0.7, games, rng, mult)}`
        : `Off the bench: ${statLine(p.sport, pos, rel * 0.4, games, rng, mult)}`
    if (starter) {
      if (level === 'varsity') {
        if (rel >= 72 && rng.chance(0.6)) awards.push('Team MVP')
        if (rel >= 66) awards.push('All-Conference')
        if (rel >= 76 && age >= 15) awards.push(`All-State`)
        if (rel >= 86 && age >= 16) awards.push('All-American')
        if (rel >= 84 && rng.chance(0.4)) awards.push(`Gatorade ${state} Player of the Year`)
        if (rel >= 93 && rng.chance(0.25)) awards.push('Gatorade National Player of the Year')
        if (age === 17 && y.stars >= 5) awards.push(ALL_STAR_GAME[p.sport])
      } else if (level === 'college') {
        if (rel >= 74) awards.push('All-Conference')
        if (rel >= 84) awards.push('All-American')
        if (rel >= 86 && rng.chance(0.4)) awards.push('Conference Player of the Year')
        const skill = p.sport !== 'football' || ['QB', 'RB', 'WR'].includes(pos)
        if (skill && rel >= 89 && w / games >= 0.72 && rng.chance(0.35)) awards.push(NATIONAL_AWARD[p.sport])
      } else if (rel >= 68 && rng.chance(0.5)) awards.push('League MVP')
    }
    line = { age, level, team, w, l, finish, stats, awards, starter, role }
    if (college && role) {
      y.role = role
      // The collective pays for what you did, not what you were as a recruit.
      if (y.college) y.nil = Math.max(Math.round(((y.nil ?? 0) * 0.85) / 1000) * 1000, nilFor(role, y.college.tier, awards, pos))
    }
  } else {
    // Individual sports: junior and college tournaments, rankings instead of a record.
    const wins = Math.max(0, Math.round((rel - 45) / 10 + rng.int(-1, 2)))
    const chess = p.sport === 'chess'
    const J = JUNIOR[p.sport] ?? JUNIOR.tennis
    let finish = wins ? `Won ${wins} ${p.sport === 'boxing' || p.sport === 'mma' ? 'bout' : p.sport === 'f1' ? 'race' : 'tournament'}${wins === 1 ? '' : 's'}` : 'No wins'
    if (!college && level !== 'rec' && rel >= 70 && rng.chance(0.5)) trophies.push(`${state} ${J.state}`)
    if (!college && rel >= 82 && rng.chance(0.35)) trophies.push(J.national)
    if (!college && rel >= 90 && age >= 14 && rng.chance(0.3)) trophies.push(J.world)
    if (college && rel >= 84 && rng.chance(0.35)) {
      trophies.push(chess ? 'Pan-American Intercollegiate champions' : p.sport === 'mma' ? 'NCAA wrestling champion' : 'NCAA champion')
      title = true
    }
    if (college && rel >= 76) awards.push('All-American')
    finish += `, ${chess ? 'rated' : 'ranked'} ${chess ? elo(p.skill) : `#${nationalRank(recruitScore(p.skill, Math.min(age, 17), y.exposure))} nationally`}`
    line = { age, level, team: college ? team : J.team, finish, stats: '', awards, starter: true }
  }
  if (college) y.elig = (y.elig ?? 0) + 1
  for (const t of trophies) y.trophies.push(`${t} (${age})`)
  for (const a of awards) y.awards.push(`${a} (${age})`)
  if (
    trophies.some((t) => t.includes('State') || t.includes('National') || t.includes('national')) ||
    awards.some((a) => a.includes('All-American') || a.includes('Player of the Year') || a === NATIONAL_AWARD[p.sport as TeamSport])
  )
    s.renown.fame = clamp(s.renown.fame + (p.who === 'You' ? 2 : 1))
  // Recruiting: buzz fades, awards and clubs add to it.
  if (!college) {
    y.exposure =
      y.exposure * 0.7 +
      (y.club ? CLUBS[y.club].exposure : 0) +
      (y.coach ? COACHES[y.coach].exposure : 0) +
      (awards.includes('All-State') ? 2 : 0) +
      (awards.includes('All-American') ? 4 : 0) +
      (y.school.powerhouse ? 2 : 0)
    if (age >= 12) {
      y.rank = nationalRank(recruitScore(p.skill, age, y.exposure))
      y.stars = starsFor(y.rank)
    }
    if ((age === 16 || age === 17) && p.sport !== 'boxing') makeOffers(rng, p)
  }
  y.history.push(line)
  return { line, title }
}

/** Junior titles in individual sports. */
const JUNIOR: Record<string, { team: string; state: string; national: string; world: string }> = {
  tennis: { team: 'Junior circuit', state: 'junior champion', national: 'National junior champion', world: 'Junior Grand Slam champion' },
  golf: { team: 'Junior circuit', state: 'junior champion', national: 'AJGA Player of the Year', world: 'U.S. Junior Amateur champion' },
  boxing: { team: 'Amateur boxing', state: 'Golden Gloves champion', national: 'National Golden Gloves champion', world: 'Youth world champion' },
  chess: { team: 'Scholastic chess', state: 'scholastic champion', national: 'National scholastic champion', world: 'World Youth champion' },
  f1: { team: 'Karting', state: 'karting champion', national: 'National karting champion', world: 'World Karting champion' },
  mma: { team: 'Wrestling and jiu-jitsu', state: 'wrestling champion', national: 'National junior wrestling champion', world: 'World junior jiu-jitsu champion' },
}

/** Chess rating from skill: 50 is a strong club player (1800), 85 a grandmaster (2500), 97 a world champion. */
export { elo } from './chess'
import { elo } from './chess'
import { chessYearOf, fedFor, myRatings } from './chessworld'
import { CHESS_CLUBS, CHESS_COACHES, newStyle, ratingsOf, titleYear, CHESS_TITLES, type ChessStyle, type ChessTitle } from './chess'

const NIL_BASE: Record<number, [number, number]> = { 5: [400_000, 2_000_000], 4: [80_000, 300_000], 3: [10_000, 50_000], 2: [0, 8_000], 0: [0, 0] }
const NIL_TIER: Record<Tier, number> = { blue: 1, power: 0.6, mid: 0.25, small: 0 }

function makeOffers(rng: Rng, p: Player) {
  const y = p.y
  const key = isTeam(p.sport) ? p.sport : p.sport === 'chess' ? 'chess' : p.sport === 'tennis' || p.sport === 'golf' ? p.sport : null
  if (!key) return
  // Chess programs recruit on rating: Saint Louis, Webster and UTRGV want titled players, UT Dallas and Texas Tech 2200s and up.
  const rating = p.sport === 'chess' ? (p.rating ?? elo(p.skill)) : 0
  if (p.sport === 'chess' && rating < 1900) return
  const st = p.sport === 'chess' ? (rating >= 2450 ? 5 : rating >= 2350 ? 4 : rating >= 2200 ? 3 : 2) : y.stars
  if (!st && p.skill < 42) return
  const tiers: Tier[] =
    p.sport === 'chess'
      ? rating >= 2450
        ? ['blue', 'blue', 'power']
        : rating >= 2350
          ? ['blue', 'power', 'power']
          : rating >= 2250
            ? ['power', 'power', 'mid']
            : rating >= 2100
              ? ['power', 'mid', 'mid', 'small']
              : ['mid', 'small', 'small']
      : st >= 5
      ? ['blue', 'blue', 'blue', 'power', 'power']
      : st >= 4
        ? ['blue', 'power', 'power', 'power', 'mid']
        : st >= 3
          ? ['power', 'mid', 'mid', 'mid']
          : st >= 2
            ? ['mid', 'small', 'small']
            : ['small']
  const count = st >= 5 ? rng.int(6, 12) : st >= 4 ? rng.int(4, 8) : st >= 3 ? rng.int(2, 5) : rng.int(1, 3)
  const offers = [...(y.offers ?? [])]
  // The best chess programs all want a 2450+ player.
  if (p.sport === 'chess' && rating >= 2450)
    for (const school of COLLEGES.chess.blue) if (!offers.some((o) => o.school === school)) offers.push({ school, tier: 'blue', nil: 0 })
  const star = (p.y.position === 'QB' || p.y.position === 'PG' ? 1.5 : 1) * (isTeam(p.sport) ? 1 : 0.15)
  for (let i = 0; i < count; i++) {
    const tier = rng.pick(tiers)
    const school = rng.pick(COLLEGES[key][tier])
    if (offers.some((o) => o.school === school)) continue
    const [lo, hi] = NIL_BASE[st] ?? [0, 0]
    offers.push({ school, tier, nil: Math.round((rng.float(lo, hi) * NIL_TIER[tier] * star) / 1000) * 1000 })
  }
  const added = offers.length - (y.offers?.length ?? 0)
  y.offers = offers.sort((a, b) => ['blue', 'power', 'mid', 'small'].indexOf(a.tier) - ['blue', 'power', 'mid', 'small'].indexOf(b.tier) || b.nil - a.nil)
  return added
}

export function commitTo(y: YouthCareer, rng: Rng, school: string) {
  const o = y.offers?.find((x) => x.school === school)
  if (!o) return null
  const [lo, hi] = TIER_STRENGTH[o.tier]
  y.college = { name: o.school, tier: o.tier, strength: rng.int(lo, hi) }
  y.nil = o.nil
  return o
}

// ---------- Your own career ----------

const yc = (s: GameState) => s.athlete?.youth

export function joinClubProblem(s: GameState, tier: ClubTier | null): string | null {
  const a = s.athlete
  if (!a?.youth || (a.stage !== 'school' && a.stage !== 'amateur')) return 'Only for school-age players.'
  if (s.character.age < 9 || s.character.age > 18) return 'Ages 9 to 18.'
  if (tier && s.character.age >= 18 && s.money < CLUBS[tier].cost) return `It costs ${fmtMoney(CLUBS[tier].cost)} a year.`
  return null
}

/** Join a travel or elite club. Kids need a parent to pay for it. */
export function joinClub(s: GameState, tier: ClubTier | null): Outcome | null {
  if (joinClubProblem(s, tier)) return null
  if (!tier) return { text: 'You quit club ball to focus on your school team.', tone: 'neutral', apply: (g) => void delete g.athlete!.youth!.club }
  return {
    text: `You joined ${tier === 'elite' ? 'an elite club team' : 'a travel team'}. ${CLUBS[tier].blurb}`,
    tone: 'good',
    stats: { happiness: 3 },
    apply: (g) => void (g.athlete!.youth!.club = tier),
  }
}

export function hireCoachYouth(s: GameState, tier: CoachTier | null): Outcome | null {
  const a = s.athlete
  if (!a?.youth || a.stage === 'pro' || a.stage === 'retired') return null
  if (!tier) return { text: 'You let your private coach go.', tone: 'neutral', apply: (g) => void delete g.athlete!.youth!.coach }
  if (s.character.age >= 18 && s.money < COACHES[tier].cost) return null
  return {
    text: `You started working with ${tier === 'legend' ? 'a former pro' : `a ${COACHES[tier].label.toLowerCase()}`}. ${COACHES[tier].blurb}`,
    tone: 'good',
    apply: (g) => void (g.athlete!.youth!.coach = tier),
  }
}

/** Camps and showcases: a chance to move your ranking, for better or worse. */
export function showcase(s: GameState, rng: Rng): Outcome | null {
  const a = s.athlete
  const y = a?.youth
  if (!a || !y || a.stage !== 'school' || s.character.age < 13) return null
  const perf = a.skill + rng.int(-15, 15)
  const delta = Math.round((perf - 55) / 5 + rng.int(-1, 2))
  return {
    text:
      delta >= 4
        ? `You lit up a national showcase in front of hundreds of college coaches. Your phone hasn't stopped buzzing.`
        : delta >= 1
          ? 'You had a solid camp. A few coaches took your number.'
          : 'You had an off day at the showcase. Scouts moved on to someone else.',
    tone: delta >= 1 ? 'good' : 'bad',
    money: s.character.age >= 18 ? -SHOWCASE_COST : 0,
    apply: (g) => {
      const x = g.athlete!.youth!
      x.exposure = Math.max(0, x.exposure + delta)
      x.rank = nationalRank(recruitScore(g.athlete!.skill, g.character.age, x.exposure))
      x.stars = starsFor(x.rank)
      x.showcase = g.character.age
    },
  }
}

export function transferProblem(s: GameState): string | null {
  const a = s.athlete
  const y = a?.youth
  if (!a || !y || a.stage !== 'school') return 'Only for high school players.'
  if (s.character.age < 14 || s.character.age > 17) return 'Only in high school.'
  if (y.school.powerhouse) return 'You already play for a powerhouse.'
  if (y.stars < 3) return 'Powerhouse schools only take 3-star recruits and up.'
  return null
}

export function transferSchool(s: GameState, rng: Rng): Outcome | null {
  if (transferProblem(s)) return null
  const name = rng.pick(POWERHOUSES)
  return {
    text: `You transferred to ${name}, one of the best programs in the country. Practices are brutal, but every game is on TV and scouts are at all of them.`,
    tone: 'good',
    stats: { happiness: 4 },
    apply: (g) => {
      g.athlete!.youth!.school = { name, strength: rng.int(82, 94), powerhouse: true }
      g.education.popularity = clamp((g.education.popularity ?? 40) - 5)
    },
  }
}

export function commitProblem(s: GameState, school: string): string | null {
  const y = yc(s)
  const a = s.athlete
  if (!y?.offers?.some((o) => o.school === school)) return 'No offer from them.'
  if (y.college?.name === school) return `You're already committed to ${school}.`
  if ((a?.stage === 'pro' || a?.stage === 'retired') && !chessPro(s)) return 'Pros can’t play college sports.'
  if (hasDegree(s, 'bachelor') && !(a?.sport === 'chess' && s.education.stage === 'grad_school')) return 'You already have a degree.'
  // Chess players can transfer to a program that offers them; other sports are locked in once they play in college.
  if (y.college && a?.stage === 'college' && a.sport !== 'chess' && !y.portal) return 'You already play in college. Enter the transfer portal to move.'
  return null
}

/** The program you committed to, if it would still take you in as a recruit. */
export function recruitOf(s: GameState): string | undefined {
  const a = s.athlete
  const c = a?.youth?.college
  if (!a || !c || hasDegree(s, 'bachelor')) return undefined
  return (a.stage !== 'pro' && a.stage !== 'retired') || chessPro(s) ? c.name : undefined
}

/** An offer you haven't signed yet, for the choice after high school. */
export function openOffer(s: GameState, i: number): Offer | undefined {
  const a = s.athlete
  if (!a?.youth || a.youth.college || hasDegree(s, 'bachelor')) return undefined
  if ((a.stage === 'pro' || a.stage === 'retired') && !chessPro(s)) return undefined
  return a.youth.offers?.[i]
}

const fullRide = (s: GameState, o: Offer) => s.athlete?.sport === 'chess' || o.tier !== 'small'
export const offerLabel = (s: GameState, i: number) => {
  const o = openOffer(s, i)
  if (!o) return ''
  const kind = s.athlete!.sport === 'chess' ? 'chess' : 'athletic'
  return fullRide(s, o) ? `Accept ${o.school}'s ${kind} scholarship (${TIER_LABEL[o.tier].toLowerCase()})` : `Play for ${o.school} (${TIER_LABEL[o.tier].toLowerCase()}, no scholarship)`
}

/** Sign an offer after high school: committed, admitted and on scholarship in one step. */
export function signOffer(s: GameState, rng: Rng, school: string): Outcome | null {
  const o = s.athlete?.youth?.offers?.find((x) => x.school === school)
  if (!o || commitProblem(s, school)) return null
  const full = fullRide(s, o)
  const chess = s.athlete!.sport === 'chess'
  return {
    text: `You signed with ${school}${full ? ` on a full ${chess ? 'chess' : 'athletic'} scholarship` : ''}! ${o.nil ? `Their NIL collective will pay you about ${fmtMoney(o.nil)} a year.` : ''}`.trim(),
    tone: 'good',
    stats: { happiness: 12 },
    apply: (g) => {
      commitTo(g.athlete!.youth!, rng, school)
      g.athlete!.scholarship = full
      g.flags.college_offer = isEliteSchool(school) ? 'elite' : 'state'
      g.flags.college_school = school
      mail(g, `${school} Athletics`, 'Welcome to the team', `Your admission as a recruited ${chess ? 'chess player' : 'athlete'} is confirmed.${full ? ' Your scholarship covers tuition, room and board.' : ''}`, 'good')
    },
    next: 'pick_major',
  }
}

export function commit(s: GameState, rng: Rng, school: string): Outcome | null {
  if (commitProblem(s, school)) return null
  const o = s.athlete!.youth!.offers!.find((x) => x.school === school)!
  const portal = !!s.athlete!.youth!.portal
  return {
    text: enrolled(s)
      ? `You ${portal ? 'left the portal and ' : ''}transferred to ${school}${fullRide(s, o) ? ' on a full scholarship. They pay your tuition from now on' : ''}. You'll play on their team this season.${o.nil ? ` NIL: about ${fmtMoney(o.nil)} a year.` : ''}`
      : `You committed to ${school}! ${o.nil ? `Their NIL collective will pay you about ${fmtMoney(o.nil)} a year. ` : ''}Enroll in university to play for them.`,
    tone: 'good',
    stats: { happiness: 12 },
    apply: (g) => {
      const y = g.athlete!.youth!
      commitTo(y, rng, school)
      g.athlete!.scholarship = fullRide(g, o)
      if (enrolled(g)) {
        const full = fullName(school)
        g.education.school = full
        g.education.college = tierOfSchool(full)
        g.education.tuition = g.athlete!.scholarship ? 0 : aidAt(g, full).net
        if (g.athlete!.scholarship) g.education.tuitionPlan = 'scholarship'
        else if (g.education.tuitionPlan === 'scholarship') g.education.tuitionPlan = 'loans'
        delete y.portal
        delete y.role
        y.offers = []
      }
      g.renown.fame = clamp(g.renown.fame + (o.tier === 'blue' ? 2 : 0))
    },
  }
}

/** The program a school fields in your sport, if it's on the recruiting map. */
export function programTier(sport: AthSport, school: string): Tier | undefined {
  const key = sport === 'chess' ? 'chess' : (sport as keyof typeof COLLEGES)
  const list = COLLEGES[key]
  if (!list) return undefined
  for (const tier of ['blue', 'power', 'mid', 'small'] as Tier[]) if (list[tier].some((n) => sameSchool(n, school))) return tier
  return undefined
}

// ---------- College: redshirts, the transfer portal, official visits ----------

export function redshirtProblem(s: GameState): string | null {
  const a = s.athlete
  const y = a?.youth
  if (!a || !y || a.stage !== 'college' || a.sport === 'chess') return 'Only for college athletes.'
  if (y.redshirt === 'used') return 'You already used your redshirt year.'
  if ((y.elig ?? 0) >= 4) return 'No eligibility left.'
  return null
}

/** Sit out next season: practice all year, keep a year of eligibility, graduate a year later. */
export function redshirt(s: GameState): Outcome | null {
  if (redshirtProblem(s)) return null
  const y = s.athlete!.youth!
  if (y.redshirt === 'planned') return { text: "You told the coaches you'll play this season after all.", tone: 'neutral', apply: (g) => void delete g.athlete!.youth!.redshirt }
  return {
    text: "You'll redshirt this season: practice with the team, don't play, keep the year of eligibility. You'll graduate a year later.",
    tone: 'neutral',
    apply: (g) => void (g.athlete!.youth!.redshirt = 'planned'),
  }
}

export function portalProblem(s: GameState): string | null {
  const a = s.athlete
  const y = a?.youth
  if (!a || !y || a.stage !== 'college' || !isTeam(a.sport)) return 'Only for college team-sport athletes.'
  if (!y.college) return 'Join a college team first.'
  if (y.portal) return "You're already in the portal."
  if ((y.elig ?? 0) >= 4) return 'No eligibility left.'
  if (!y.history.some((l) => l.level === 'college' && l.team === y.college!.name)) return 'Play a season there first.'
  return null
}

/** Enter the transfer portal: programs that want you make offers. Your coach knows you're looking. */
export function enterPortal(s: GameState, rng: Rng): Outcome | null {
  if (portalProblem(s)) return null
  const a = s.athlete!
  const y = a.youth!
  const last = [...y.history].reverse().find((l) => l.level === 'college')
  const awards = last?.awards ?? []
  const tiers: Tier[] = a.skill >= 74 ? ['blue', 'blue', 'power'] : a.skill >= 66 ? ['blue', 'power', 'power', 'mid'] : a.skill >= 58 ? ['power', 'mid', 'mid'] : a.skill >= 50 ? ['mid', 'small'] : ['small']
  const count = rng.int(1, 3) + (awards.length ? 2 : 0) + (a.skill >= 66 ? 2 : 0)
  const key = a.sport as TeamSport
  const offers: Offer[] = []
  for (let i = 0; i < count; i++) {
    const tier = rng.pick(tiers)
    const school = rng.pick(COLLEGES[key][tier])
    if (offers.some((o) => o.school === school) || sameSchool(school, y.college!.name)) continue
    const nil = Math.round((nilFor(collegeRole(a.skill, tier, 1), tier, awards, y.position) * rng.float(0.9, 1.4)) / 1000) * 1000
    offers.push({ school, tier, nil })
  }
  offers.sort((x, z) => ['blue', 'power', 'mid', 'small'].indexOf(x.tier) - ['blue', 'power', 'mid', 'small'].indexOf(z.tier) || z.nil - x.nil)
  return {
    text: offers.length
      ? `You entered the transfer portal. ${offers.length} program${offers.length === 1 ? '' : 's'} reached out within a week, led by ${offers[0].school}.`
      : 'You entered the transfer portal. Nobody called.',
    tone: offers.length ? 'good' : 'bad',
    apply: (g) => {
      const x = g.athlete!.youth!
      x.portal = true
      x.offers = offers
      mail(g, 'NCAA Transfer Portal', 'You are in the portal', offers.length ? offers.map((o) => `${o.school} (${TIER_LABEL[o.tier]})${o.nil ? `: NIL about ${fmtMoney(o.nil)}/yr` : ''}`).join('\n') : 'No offers yet.', offers.length ? 'good' : 'neutral')
    },
  }
}

/** Pull your name out of the portal. Your coach may or may not keep your scholarship. */
export function leavePortal(s: GameState, rng: Rng): Outcome | null {
  const y = s.athlete?.youth
  if (!y?.portal || !y.college) return null
  const keep = !s.athlete!.scholarship || rng.chance(0.65)
  return {
    text: keep ? `You withdrew from the portal and stayed at ${y.college.name}.` : `You withdrew from the portal. ${y.college.name} kept you on the team but gave your scholarship to someone else.`,
    tone: keep ? 'neutral' : 'bad',
    apply: (g) => {
      const x = g.athlete!.youth!
      delete x.portal
      x.offers = []
      if (!keep) {
        g.athlete!.scholarship = false
        if (g.education.tuitionPlan === 'scholarship') g.education.tuitionPlan = 'loans'
        g.education.tuition = aidAt(g, mySchool(g)).net
      }
    },
  }
}

export const MAX_VISITS = 5
export function visitProblem(s: GameState, school: string): string | null {
  const a = s.athlete
  const y = a?.youth
  if (!a || !y || a.stage !== 'school') return 'Only for high school recruits.'
  if (s.character.age < 16) return 'Official visits start junior year.'
  if (!y.offers?.some((o) => o.school === school)) return 'No offer from them.'
  if (y.visits?.includes(school)) return 'Already visited.'
  if ((y.visits?.length ?? 0) >= MAX_VISITS) return `${MAX_VISITS} official visits at most.`
  return null
}

/** An official visit: the school pays, the coaches sell you, and you see if it fits. */
export function officialVisit(s: GameState, rng: Rng, school: string): Outcome | null {
  if (visitProblem(s, school)) return null
  const fit = rng.chance(0.6)
  const host = rng.pick(['the starting quarterback', 'a team captain', 'two freshmen on the team', 'last year’s top recruit'])
  return {
    text: fit
      ? `Official visit to ${school}: you stayed with ${host}, sat in the locker room and met the head coach. It felt like home. Their collective sweetened the NIL offer.`
      : `Official visit to ${school}: the facilities were great, but you didn't click with the coaches.`,
    tone: fit ? 'good' : 'neutral',
    stats: { happiness: fit ? 4 : 0 },
    apply: (g) => {
      const y = g.athlete!.youth!
      y.visits = [...(y.visits ?? []), school]
      const o = y.offers!.find((x) => x.school === school)!
      if (fit) o.nil = Math.round((o.nil * 1.2) / 1000) * 1000
    },
  }
}

/** In college: undergrads, and (for chess, where grad students fill the top teams) grad students too. */
const enrolled = (s: GameState) => s.education.stage === 'university' || (s.education.stage === 'grad_school' && s.athlete?.sport === 'chess')
const onlineOnly = (s: GameState) => s.education.stage === 'university' && collegeOf(s) === 'online'
/** Your school's name; older saves didn't keep one, so it gets one now. */
export const mySchool = (s: GameState) => s.education.school ?? stableSchool(s, collegeOf(s))
export const isEliteSchool = (school: string) => ELITE_US.some((e) => e === school || e.startsWith(`${school} `))

/** The chess program at a school, matched loosely ("Stanford" or "Stanford University"). */
export function chessProgramAt(school: string | undefined): Tier | undefined {
  if (!school) return undefined
  const norm = (x: string) =>
    x
      .toLowerCase()
      .replace(/ university$|^university of /g, '')
      .trim()
  for (const tier of ['blue', 'power', 'mid', 'small'] as Tier[]) if (COLLEGES.chess[tier].some((n) => norm(n) === norm(school))) return tier
  return undefined
}

const myRating = (s: GameState) => s.athlete?.cw?.c ?? elo(s.athlete?.skill ?? 0)

export function chessTeamProblem(s: GameState): string | null {
  const a = s.athlete
  if (a?.sport !== 'chess' || a.stage === 'retired') return 'Only for chess players.'
  if (!enrolled(s) || onlineOnly(s)) return 'You need to be enrolled at a university (not online).'
  if (a.youth?.college) return `You already play for ${a.youth.college.name}.`
  return null
}

/** Join your own university's chess team. A real chess program puts a strong player on scholarship. */
export function joinChessTeam(s: GameState, rng: Rng): Outcome | null {
  if (chessTeamProblem(s)) return null
  const school = mySchool(s)
  const tier = chessProgramAt(school)
  const rating = myRating(s)
  const full = !!tier && rating >= (tier === 'blue' ? 2350 : tier === 'power' ? 2250 : 2100)
  return {
    text: tier
      ? `You joined ${school}'s chess team${full ? ' and the coach put you on a full chess scholarship. Tuition is covered from now on' : ''}.`
      : `${school} has no varsity chess program, so you joined the chess club. It plays in the Pan-American Intercollegiate, but don't expect a title. Programs that want you show up on the Sports tab.`,
    tone: 'good',
    stats: { happiness: 6 },
    apply: (g) => {
      const a = g.athlete!
      a.youth ??= newCareer(rng, 'chess', cityOf(g).name)
      const [lo, hi] = tier ? TIER_STRENGTH[tier] : [28, 42]
      a.youth.college = { name: school, tier: tier ?? 'small', strength: rng.int(lo, hi) }
      g.education.school = school
      // Real programs hear about a strong player right away.
      if (!tier) makeOffers(rng, { sport: 'chess', skill: a.skill, y: a.youth, who: 'You', rating: a.cw?.c })
      if (full) {
        a.scholarship = true
        g.education.tuitionPlan = 'scholarship'
      }
    },
  }
}

/** Chess pros still get recruited and still play college chess around their tournaments. */
export function chessCollegeYear(s: GameState, rng: Rng, perf: number): { line?: SeasonLine; title: boolean; fresh: number } {
  const a = s.athlete!
  const age = s.character.age
  a.youth ??= newCareer(rng, 'chess', cityOf(s).name)
  const y = a.youth
  let fresh = 0
  const onClubTeam = y.college && !chessProgramAt(y.college.name)
  if ((!y.college || onClubTeam) && (!hasDegree(s, 'bachelor') || enrolled(s)) && ((age >= 15 && age <= 17) || (age <= 25 && (enrolled(s) || !s.education.stage)))) {
    const before = y.offers?.length ?? 0
    makeOffers(rng, { sport: 'chess', skill: a.skill, y, who: 'You', rating: a.cw?.c })
    fresh = (y.offers?.length ?? 0) - before
    if (fresh > 0)
      mail(
        s,
        `${y.offers![0].school} Chess`,
        'Chess scholarship offer',
        `${fresh === 1 ? 'A college chess program offered you' : `${fresh} college chess programs offered you`} a scholarship, including ${y.offers![0].school}. ${enrolled(s) ? 'Transfer there on scholarship from the Sports tab.' : 'Sign one after high school, or commit from the Sports tab.'}`,
        'good',
      )
  }
  if (!enrolled(s) || onlineOnly(s) || !y.college) return { title: false, fresh }
  const r = playSeason(s, rng, { sport: 'chess', skill: a.skill, y, who: 'You', rating: a.cw?.c }, age, perf, true)
  return { line: r.line, title: r.title, fresh }
}

export function setPosition(s: GameState, position: string): Outcome | null {
  const a = s.athlete
  if (!a?.youth || !isTeam(a.sport) || !POSITIONS[a.sport][position] || a.stage === 'pro') return null
  return { text: `Your coach moved you to ${POSITIONS[a.sport][position].toLowerCase()}.`, tone: 'neutral', apply: (g) => void (g.athlete!.youth!.position = position) }
}

/** Yearly cost of your own coach and club once you're paying for them yourself. */
export function youthCosts(s: GameState) {
  const y = yc(s)
  if (!y || s.character.age < 18 || s.athlete?.stage === 'pro' || s.athlete?.stage === 'retired') return 0
  return (y.club ? CLUBS[y.club].cost : 0) + (y.coach ? COACHES[y.coach].cost : 0)
}

export const youthGrowth = (y?: YouthCareer, skill = 0) => (1 - skill / 110) * ((y?.club ? CLUBS[y.club].grow : 0) + (y?.coach ? COACHES[y.coach].grow : 0))

// ---------- Your kids ----------

export interface KidSport {
  personId: string
  sport: AthSport
  skill: number
  y: YouthCareer
  stage: 'playing' | 'college' | 'pro' | 'quit'
  lastSeason?: string
  /** Booster gifts to their school or college program. */
  boosted?: number
  team?: string
  /** How hard they train and the extras you pay for. */
  plan?: KidPlan
  /** Chess: how their rapid and blitz ratings sit against classical, and FIDE titles. */
  chess?: ChessStyle
  /** FIDE ratings from real games, and every event played. */
  cw?: import('./chessworld').MyChess
  chessTitle?: ChessTitle
  /** Age they earned the grandmaster title. */
  gmAge?: number
  wTitle?: ChessTitle
  /** Declared for this year's pro draft (the leagues pick from real prospects). */
  declared?: number
}

export type Practice = 'fun' | 'serious' | 'intense'
export type KidExtra = 'camp' | 'sc' | 'circuit' | 'psych' | 'you'
export interface KidPlan {
  practice?: Practice
  extras?: KidExtra[]
  /** A training setup built at home: a half court, batting cage, backyard rink or a chess room. */
  home?: boolean
}
export const PRACTICE: Record<Practice, { label: string; grow: number; blurb: string }> = {
  fun: { label: 'Just for fun', grow: 0.75, blurb: 'No pressure. They grow slower but love it, and you get along.' },
  serious: { label: 'Serious', grow: 1, blurb: 'Practice most days and a real offseason plan.' },
  intense: { label: 'All in', grow: 1.35, blurb: 'Year-round, every day. Fastest growth, but kids burn out and some quit.' },
}
/** Extras for any sport; chess has its own versions. */
export const KID_EXTRAS: Record<KidExtra, { label: string; chess: string; cost: number; chessCost: number; grow: number; exposure: number; blurb: string }> = {
  camp: { label: 'Elite summer camps (IMG Academy, Nike, Elite 11)', chess: 'Summer chess camps with grandmasters', cost: 8_000, chessCost: 5_000, grow: 0.6, exposure: 1, blurb: 'A few weeks a summer with the best coaches in the country.' },
  sc: { label: 'Strength and conditioning trainer', chess: 'Fitness and sleep coach (the top GMs all have one)', cost: 12_000, chessCost: 6_000, grow: 0.5, exposure: 0, blurb: 'Stronger, faster and hurt less often. In chess: stamina for six-hour games.' },
  circuit: { label: 'National tournament circuit and showcases', chess: 'International opens abroad (where norms are earned)', cost: 10_000, chessCost: 15_000, grow: 0.3, exposure: 3, blurb: 'Playing the best kids in the country where scouts and colleges watch. In chess: rating points and title norms.' },
  psych: { label: 'Sports psychologist', chess: 'Sports psychologist', cost: 6_000, chessCost: 6_000, grow: 0.2, exposure: 0, blurb: 'Handling pressure and staying hungry: drive goes up, burnout down.' },
  you: { label: 'Practice with them yourself', chess: 'Play and analyze games with them yourself', cost: 0, chessCost: 0, grow: 0, exposure: 0, blurb: "Free, and they'll remember it. How much it helps depends on how good you are." },
}
export const HOME_SETUP = { cost: 150_000, chessCost: 10_000, label: 'Build a training setup at home', chess: 'Set up a chess room (library, boards, a strong engine rig)' }
export const extraCost = (sport: AthSport, x: KidExtra) => (sport === 'chess' ? KID_EXTRAS[x].chessCost : KID_EXTRAS[x].cost)
export const clubLabel = (sport: AthSport, tier: ClubTier) => (sport === 'chess' ? CHESS_CLUBS[tier].label : CLUBS[tier].label)
export const clubCost = (sport: AthSport, tier: ClubTier) => (sport === 'chess' ? CHESS_CLUBS[tier].cost : CLUBS[tier].cost)
export const coachLabel = (sport: AthSport, tier: CoachTier) => (sport === 'chess' ? CHESS_COACHES[tier].label : COACHES[tier].label)
export const coachCost = (sport: AthSport, tier: CoachTier) => (sport === 'chess' ? CHESS_COACHES[tier].cost : COACHES[tier].cost)
/** A kid's three FIDE ratings and their online one. */
export const kidRatings = (ks: KidSport) => (ks.cw ? myRatings(ks.cw) : ratingsOf(ks.skill, ks.chess))

export interface YouthGiving {
  /** Your own clubs and academies, by sport. The rest of each one's fields are in programs.ts. */
  clubs: ({ id: string; sport: AthSport; name: string; since: number; rating: number } & Partial<import('./programs').ProgramExtra>)[]
  /** A free community league you fund, run as a nonprofit. See programs.ts. */
  league?: {
    since: number
    kids: number
    name?: string
    city?: string
    sports?: AthSport[]
    fields?: number
    built?: number
    scholarships?: boolean
    camps?: boolean
    /** One of your pro teams, whose youth program it is. */
    partner?: string
    lastKids?: number
  }
  /** Showcases, camps and tournaments you hosted: the age you last held each. */
  hosted?: Partial<Record<import('./programs').EventKind, number>>
  /** A showcase this year: more college commits at the season's end. */
  boost?: number
  gifts?: import('./programs').ProgramGift[]
}

export interface Youth {
  kids: KidSport[]
  giving: YouthGiving
}

export const youthOf = (s: GameState): Youth => s.youth ?? { kids: [], giving: { clubs: [] } }
const ensure = (g: GameState) => (g.youth ??= { kids: [], giving: { clubs: [] } })
const kidOf = (g: GameState, id: string) => ensure(g).kids.find((k) => k.personId === id)
export const kidSportOf = (s: GameState, id: string) => s.youth?.kids.find((k) => k.personId === id)
const child = (s: GameState, id: string): Relative | undefined => s.family.find((r) => r.id === id && r.relation === 'child' && r.alive)

export const OWN_CLUB_COST = 750_000
export const LEAGUE_COST = 2_000_000
export const BOOSTER_GIFTS = [100_000, 1e6, 10e6, 50e6]

export function kidStartProblem(s: GameState, id: string, sport: AthSport): string | null {
  const k = child(s, id)
  if (!k) return 'Not your child.'
  if (k.age < 5 || k.age > 16) return 'Kids start between 5 and 16.'
  const cur = kidSportOf(s, id)
  if (cur && cur.stage !== 'quit' && cur.sport === sport) return 'Already playing.'
  return null
}

export function kidStart(s: GameState, rng: Rng, id: string, sport: AthSport): Outcome | null {
  if (kidStartProblem(s, id, sport)) return null
  const k = child(s, id)!
  const skill = clamp(rng.int(12, 30) + (k.age - 5) * 2 + ((k.drive ?? 50) - 50) / 5)
  return {
    text: `You signed ${k.firstName} up for ${sport === 'chess' ? 'the chess club' : `${sport} (${k.age <= 10 ? 'rec league' : 'the school team'})`}.`,
    tone: 'good',
    closeness: { [id]: 3 },
    apply: (g) => {
      const y = ensure(g)
      y.kids = y.kids.filter((x) => x.personId !== id)
      y.kids.push({ personId: id, sport, skill, y: newCareer(rng, sport, cityOf(g).name), stage: 'playing', ...(sport === 'chess' ? { chess: newStyle(() => rng.next()) } : {}) })
    },
  }
}

/** How hard a kid trains and which extras you pay for. */
export function kidPlan(s: GameState, a: { personId: string; practice?: Practice; extra?: KidExtra; on?: boolean; home?: boolean }): Outcome | null {
  const ks = kidSportOf(s, a.personId)
  const k = child(s, a.personId)
  if (!ks || !k || ks.stage === 'pro' || ks.stage === 'quit') return null
  if (a.practice && !PRACTICE[a.practice]) return null
  if (a.extra && !KID_EXTRAS[a.extra]) return null
  const chess = ks.sport === 'chess'
  const homeCost = chess ? HOME_SETUP.chessCost : HOME_SETUP.cost
  if (a.home && (ks.plan?.home || s.money < homeCost)) return null
  return {
    text: a.home
      ? `You built ${chess ? 'a chess room at home' : `a ${ks.sport === 'basketball' ? 'half court' : ks.sport === 'baseball' ? 'batting cage' : ks.sport === 'hockey' ? 'backyard rink' : 'training setup'} at home`} for ${k.firstName}: ${fmtMoney(homeCost)}.`
      : a.practice
        ? `${k.firstName}'s training: ${PRACTICE[a.practice].label.toLowerCase()}.`
        : a.extra
          ? `${a.on ? 'Added' : 'Dropped'}: ${(chess ? KID_EXTRAS[a.extra].chess : KID_EXTRAS[a.extra].label).toLowerCase()}.`
          : '',
    tone: 'neutral',
    money: a.home ? -homeCost : 0,
    apply: (g) => {
      const x = kidOf(g, a.personId)!
      const p = (x.plan ??= {})
      if (a.practice) p.practice = a.practice
      if (a.home) p.home = true
      if (a.extra) p.extras = a.on ? [...new Set([...(p.extras ?? []), a.extra])] : (p.extras ?? []).filter((e) => e !== a.extra)
    },
  }
}

export function kidSet(s: GameState, id: string, set: { club?: ClubTier | null; coach?: CoachTier | null; quit?: boolean }): Outcome | null {
  const ks = kidSportOf(s, id)
  const k = child(s, id)
  if (!ks || !k || ks.stage === 'pro') return null
  return {
    text: set.quit ? `${k.firstName} quit ${ks.sport}.` : '',
    tone: 'neutral',
    apply: (g) => {
      const x = kidOf(g, id)!
      if (set.quit) x.stage = 'quit'
      if (set.club !== undefined) {
        if (set.club) x.y.club = set.club
        else delete x.y.club
      }
      if (set.coach !== undefined) {
        if (set.coach) x.y.coach = set.coach
        else delete x.y.coach
      }
    },
  }
}

export function kidTransfer(s: GameState, rng: Rng, id: string): Outcome | null {
  const ks = kidSportOf(s, id)
  const k = child(s, id)
  if (!ks || !k || ks.stage !== 'playing' || ks.y.school.powerhouse || k.age < 13 || k.age > 17) return null
  const name = rng.pick(POWERHOUSES)
  const tuition = name === 'IMG Academy' ? 90_000 : 30_000
  return {
    text: `${k.firstName} enrolled at ${name}${ks.y.stars >= 3 ? ' on a partial scholarship' : ''}. Tuition and boarding: ${fmtMoney(tuition)} a year.`,
    tone: 'good',
    money: -tuition * (ks.y.stars >= 3 ? 0.5 : 1),
    apply: (g) => void (kidOf(g, id)!.y.school = { name, strength: rng.int(80, 94), powerhouse: true }),
  }
}

export function kidCommit(s: GameState, rng: Rng, id: string, school: string): Outcome | null {
  const ks = kidSportOf(s, id)
  const k = child(s, id)
  if (!ks || !k || ks.stage !== 'playing' || !ks.y.offers?.some((o) => o.school === school)) return null
  return {
    text: `${k.firstName} committed to ${school}!`,
    tone: 'good',
    closeness: { [id]: 4 },
    apply: (g) => void commitTo(kidOf(g, id)!.y, rng, school),
  }
}

/** Donate to your kid's program: a weight room, a coach's salary, or an NIL collective in college. */
export function booster(s: GameState, id: string, amount: number): Outcome | null {
  const ks = kidSportOf(s, id)
  const k = child(s, id)
  if (!ks || !k || (ks.stage !== 'playing' && ks.stage !== 'college') || amount <= 0 || s.money < amount) return null
  const college = ks.stage === 'college'
  const where = college ? (ks.y.college?.name ?? 'the college') : ks.y.school.name
  const lift = Math.min(12, Math.round(Math.log10(amount / 50_000) * (college ? 2 : 4)))
  return {
    text: college
      ? `You gave ${fmtMoney(amount)} to ${where}'s NIL collective. ${k.firstName}'s teammates are suddenly very well paid, and so is ${k.firstName}.`
      : `You gave ${fmtMoney(amount)} to ${where}'s ${ks.sport} program: new facilities and a better coaching staff. The coach has noticed whose parent you are.`,
    tone: 'good',
    money: -amount,
    apply: (g) => {
      const x = kidOf(g, id)!
      x.boosted = (x.boosted ?? 0) + amount
      if (college && x.y.college) {
        x.y.college.strength = Math.min(97, x.y.college.strength + lift)
        x.y.nil = (x.y.nil ?? 0) + Math.round(amount * 0.08)
      } else x.y.school.strength = Math.min(95, x.y.school.strength + lift)
      x.y.exposure += 1
      g.givenTotal = (g.givenTotal ?? 0) + amount
    },
  }
}

export function foundClub(s: GameState, rng: Rng, sport: AthSport, name: string): Outcome | null {
  if (s.money < OWN_CLUB_COST || youthOf(s).giving.clubs.some((c) => c.sport === sport)) return null
  const title =
    name.trim() || `${s.character.lastName} Elite ${sport === 'basketball' ? 'AAU' : sport === 'soccer' ? 'FC' : sport === 'baseball' ? 'Baseball' : sport.charAt(0).toUpperCase() + sport.slice(1)}`
  return {
    text: `You started ${title}, your own ${sport} club. You hired the coaches and paid for the travel; the best kids in the area are trying out. It costs about ${fmtMoney(OWN_CLUB_COST)} a year.`,
    tone: 'good',
    stats: { happiness: 4 },
    apply: (g) => void ensure(g).giving.clubs.push({ id: newId(g, 'yclub'), sport, name: title, since: g.character.age, rating: rng.int(55, 70) }),
  }
}

export function closeClub(s: GameState, id: string): Outcome | null {
  const c = youthOf(s).giving.clubs.find((x) => x.id === id)
  if (!c) return null
  return { text: `You shut down ${c.name}. The families were not happy.`, tone: 'neutral', apply: (g) => void (ensure(g).giving.clubs = ensure(g).giving.clubs.filter((x) => x.id !== id)) }
}

export function setLeague(s: GameState, on: boolean): Outcome | null {
  const cur = youthOf(s).giving.league
  if (on === !!cur || (on && s.money < LEAGUE_COST)) return null
  return {
    text: on
      ? `You started a free youth league in ${cityOf(s).name}: fields, coaches, uniforms and travel, for any kid who wants to play. About ${fmtMoney(LEAGUE_COST)} a year.`
      : 'You stopped paying for the community league.',
    tone: on ? 'good' : 'neutral',
    apply: (g) => {
      if (on) ensure(g).giving.league = { since: g.character.age, kids: 0 }
      else delete ensure(g).giving.league
    },
  }
}

const LEAGUE_NAME: Record<string, string> = {
  football: 'NFL',
  basketball: 'NBA',
  baseball: 'MLB',
  hockey: 'NHL',
  soccer: 'MLS',
  tennis: 'ATP/WTA tour',
  golf: 'PGA Tour',
  boxing: 'pro boxing',
  chess: 'pro chess',
}

/** Your kids' seasons, your clubs and league. Returns what it all cost you this year. */
export function youthTick(s: GameState, rng: Rng): number {
  const y = s.youth
  if (!y) return 0
  let cost = 0
  const clubs = y.giving.clubs
  for (const ks of y.kids) {
    const k = child(s, ks.personId)
    if (!k || ks.stage === 'quit' || ks.stage === 'pro') continue
    const own = clubs.find((c) => c.sport === ks.sport)
    if (own && ks.stage === 'playing' && k.age >= 9) ks.y.club = 'elite'
    else if (ks.y.club && !own) cost += clubCost(ks.sport, ks.y.club)
    if (ks.y.coach) cost += coachCost(ks.sport, ks.y.coach)
    const plan = ks.plan ?? {}
    const extras = ks.stage === 'playing' || ks.stage === 'college' ? (plan.extras ?? []) : []
    for (const x of extras) cost += extraCost(ks.sport, x)
    // Your own level in the sport, for practicing together.
    const mine = s.athlete?.sport === ks.sport ? s.athlete.skill : ks.sport === 'chess' ? 30 : 20
    const extraGrow =
      extras.reduce((a, x) => a + KID_EXTRAS[x].grow, 0) + (extras.includes('you') ? Math.max(0, (mine - ks.skill * 0.6) / 40) : 0) + (plan.home ? 0.5 : 0)
    for (const x of extras) ks.y.exposure += KID_EXTRAS[x].exposure
    if (extras.includes('you')) k.closeness = clamp(k.closeness + 3)
    if (extras.includes('psych')) k.drive = clamp((k.drive ?? 50) + 3)
    const practice = PRACTICE[plan.practice ?? 'serious']
    if (plan.practice === 'fun') {
      k.closeness = clamp(k.closeness + 1)
      k.drive = clamp((k.drive ?? 50) + 1)
    }
    if (plan.practice === 'intense' && k.age >= 8 && ks.stage === 'playing' && rng.chance(extras.includes('psych') ? 0.05 : 0.1)) {
      k.drive = clamp((k.drive ?? 50) - 12)
      k.closeness = clamp(k.closeness - 4)
      if ((k.drive ?? 50) < 30) {
        ks.stage = 'quit'
        ks.lastSeason = 'Burned out and quit.'
        addLog(s, `${k.firstName} burned out on ${ks.sport} after years of training every day and quit.`, 'bad')
        continue
      }
      addLog(s, `${k.firstName} is burning out on ${ks.sport}. Maybe ease off.`, 'bad')
    }
    // Kids grow fast, then level off; money speeds it up, but drive matters more.
    const drive = ((k.drive ?? 50) - 50) / 25
    const grow = k.age < 15 ? rng.int(1, 4) : k.age < 21 ? rng.int(0, 3) : rng.int(-1, 1)
    // Each point is harder to find near the top.
    ks.skill = clamp(ks.skill + (grow + youthGrowth(ks.y) * 0.6 + drive * 0.6 + (own ? 0.5 : 0) + extraGrow * 0.6) * practice.grow * (1 - ks.skill / 120))
    // Chess: ratings on three lists and FIDE titles as they come.
    if (ks.sport === 'chess' && k.age >= 7) {
      ks.chess ??= newStyle(() => rng.next())
      // Rated events game by game: more with a club, the international circuit, and fewer if burned out.
      const count = (ks.y.club === 'elite' ? 6 : ks.y.club === 'travel' ? 4 : 2) + (extras.includes('circuit') ? 3 : 0)
      ks.cw = chessYearOf(rng, ks.cw, ratingsOf(ks.skill, ks.chess), k.age, s.character.birthYear + s.character.age, fedFor(cityOf(s).country), count, s.sportsWorld?.chessList)
      const got = titleYear(() => rng.next(), ks, ks.cw.c, k.gender === 'female', 1 + (extras.includes('circuit') ? 2 : 0) + (ks.y.club === 'elite' ? 1 : 0))
      for (const t of got) addLog(s, `FIDE awarded ${k.firstName} the ${CHESS_TITLES[t]} title (${t}) at ${k.age}. Rated ${ks.cw.c}.`, 'good')
      if (got.includes('GM')) {
        ks.gmAge = k.age
        s.renown.fame = clamp(s.renown.fame + 2)
        mail(s, k.firstName, 'I did it', `I'm a grandmaster. ${k.age < 15 ? `At ${k.age}! ` : ''}Thank you for every tournament and every lesson.`, 'good')
      }
    }
    if (k.age < 6) continue
    if (ks.stage === 'playing' && k.age >= 18) {
      if (ks.y.college) {
        ks.stage = 'college'
        addLog(s, `${k.firstName} is off to ${ks.y.college.name} to play ${ks.sport}.`, 'good')
      } else if (ks.skill < 45 || ks.sport === 'boxing') {
        ks.stage = ks.skill >= 70 ? 'playing' : 'quit'
        if (ks.stage === 'quit') {
          ks.lastSeason = 'Hung up the cleats after high school.'
          continue
        }
      } else {
        // No offer picked: take the best one there is, or walk on somewhere.
        const best = ks.y.offers?.[0]
        if (best) commitTo(ks.y, rng, best.school)
        else ks.y.college = { name: 'a local college', tier: 'small', strength: rng.int(40, 55) }
        ks.stage = 'college'
      }
    }
    const perf = ks.skill + rng.int(-12, 12)
    const college = ks.stage === 'college'
    const { line, title } = playSeason(s, rng, { sport: ks.sport, skill: ks.skill, y: ks.y, who: k.firstName, rating: ks.cw?.c }, k.age, perf, college)
    ks.lastSeason = [line.w !== undefined ? `${line.w}-${line.l}` : '', line.finish, line.awards.join(', ')].filter(Boolean).join(' · ')
    if (title) {
      addLog(s, `${k.firstName}'s team won the ${college ? 'national' : 'state'} championship!`, 'good')
      s.stats.happiness = clamp(s.stats.happiness + 4)
      k.closeness = clamp(k.closeness + 2)
    }
    for (const a of line.awards.filter((x) => x.includes('All-American') || x.includes('Player of the Year') || x.includes('Trophy') || x.includes('Award')))
      addLog(s, `${k.firstName} was named ${a}!`, 'good')
    if (!college && (k.age === 16 || k.age === 17) && ks.y.offers?.length && !ks.y.college)
      mail(
        s,
        `${k.firstName}`,
        'College offers',
        `I have ${ks.y.offers.length} scholarship offer${ks.y.offers.length === 1 ? '' : 's'} now, including ${ks.y.offers[0].school}. Can we talk about where I should go?`,
        'good',
      )
    // Going pro.
    const proAge = ks.sport === 'chess' || ks.sport === 'tennis' ? 18 : ks.sport === 'football' ? 21 : 19
    const drafts = ks.sport !== 'soccer' && isTeam(ks.sport) && !!s.sportsWorld?.college?.[ks.sport as 'football']
    if (drafts && k.age >= proAge && (college || k.age >= 18) && ks.skill >= 62 && rng.chance(Math.min(0.9, (ks.skill - 58) / 25))) {
      // The pro leagues draft from real prospects: the draft itself happens with the league's offseason.
      ks.declared = s.character.birthYear + s.character.age
      addLog(s, `${k.firstName} declared for the ${LEAGUE_NAME[ks.sport]} draft.`, 'good')
    } else if (!drafts && k.age >= proAge && (college || k.age >= 18) && ks.skill >= (ks.sport === 'chess' ? 80 : 68) && rng.chance(Math.min(0.9, (ks.skill - 62) / 25))) {
      ks.stage = 'pro'
      ks.team = isTeam(ks.sport) ? `${rng.pick(['first', 'second', 'third'])}-round pick` : 'tour pro'
      k.life = { ...(k.life ?? {}), job: `${LEAGUE_NAME[ks.sport]} ${ks.sport === 'chess' ? 'grandmaster' : 'player'}` }
      s.renown.fame = clamp(s.renown.fame + 3)
      s.stats.happiness = clamp(s.stats.happiness + 10)
      addLog(s, isTeam(ks.sport) ? `${k.firstName} was drafted into the ${LEAGUE_NAME[ks.sport]} as a ${ks.team}! You cried in the stands.` : `${k.firstName} turned pro in ${ks.sport}!`, 'good')
      mail(s, k.firstName, 'I made it', `I'm a pro. Thank you for every early practice, every drive and every check. I couldn't have done this without you.`, 'good')
    } else if (college && k.age >= 23) {
      ks.stage = 'quit'
      ks.lastSeason = 'Finished college ball.'
    }
  }
  // Your own clubs and the league are run in programs.ts.
  return cost
}

// ---------- Actions ----------

export type YouthAction =
  | { type: 'youth_club'; tier: ClubTier | null }
  | { type: 'youth_coach'; tier: CoachTier | null }
  | { type: 'youth_showcase' }
  | { type: 'youth_transfer' }
  | { type: 'youth_commit'; school: string }
  | { type: 'youth_chess_team' }
  | { type: 'youth_position'; position: string }
  | { type: 'youth_redshirt' }
  | { type: 'youth_portal' }
  | { type: 'youth_portal_leave' }
  | { type: 'youth_visit'; school: string }
  | { type: 'kid_sport'; personId: string; sport: AthSport }
  | { type: 'kid_set'; personId: string; club?: ClubTier | null; coach?: CoachTier | null; quit?: boolean }
  | { type: 'kid_transfer'; personId: string }
  | { type: 'kid_plan'; personId: string; practice?: Practice; extra?: KidExtra; on?: boolean; home?: boolean }
  | { type: 'kid_commit'; personId: string; school: string }
  | { type: 'kid_booster'; personId: string; amount: number }
  | { type: 'youth_found_club'; sport: AthSport; name: string }
  | { type: 'youth_close_club'; id: string }
  | { type: 'youth_league'; on: boolean }

export const YOUTH_TYPES = [
  'youth_club',
  'youth_coach',
  'youth_showcase',
  'youth_transfer',
  'youth_commit',
  'youth_chess_team',
  'youth_position',
  'youth_redshirt',
  'youth_portal',
  'youth_portal_leave',
  'youth_visit',
  'kid_sport',
  'kid_set',
  'kid_transfer',
  'kid_plan',
  'kid_commit',
  'kid_booster',
  'youth_found_club',
  'youth_close_club',
  'youth_league',
]

export function youthAction(s: GameState, rng: Rng, a: YouthAction): Outcome | null {
  switch (a.type) {
    case 'youth_club':
      if (a.tier && mustAsk(s) && !joinClubProblem(s, a.tier)) return askParents(s, a.tier === 'elite' ? 'elite_club' : 'travel_team')
      return joinClub(s, a.tier)
    case 'youth_coach':
      if (a.tier && mustAsk(s)) return a.tier === 'legend' ? null : askParents(s, a.tier === 'elite' ? 'elite_trainer' : 'private_coach')
      return hireCoachYouth(s, a.tier)
    case 'youth_showcase':
      if (mustAsk(s) && showcase(s, rng)) return askParents(s, 'showcase')
      return showcase(s, rng)
    case 'youth_transfer':
      return transferSchool(s, rng)
    case 'youth_commit':
      return commit(s, rng, a.school)
    case 'youth_chess_team':
      return joinChessTeam(s, rng)
    case 'youth_position':
      return setPosition(s, a.position)
    case 'youth_redshirt':
      return redshirt(s)
    case 'youth_portal':
      return enterPortal(s, rng)
    case 'youth_portal_leave':
      return leavePortal(s, rng)
    case 'youth_visit':
      return officialVisit(s, rng, a.school)
    case 'kid_sport':
      return kidStart(s, rng, a.personId, a.sport)
    case 'kid_set':
      return kidSet(s, a.personId, a)
    case 'kid_transfer':
      return kidTransfer(s, rng, a.personId)
    case 'kid_plan':
      return kidPlan(s, a)
    case 'kid_commit':
      return kidCommit(s, rng, a.personId, a.school)
    case 'kid_booster':
      return booster(s, a.personId, a.amount)
    case 'youth_found_club':
      return foundClub(s, rng, a.sport, a.name)
    case 'youth_close_club':
      return closeClub(s, a.id)
    case 'youth_league':
      return setLeague(s, a.on)
  }
}

export const youthKey = (a: YouthAction): string | null =>
  a.type === 'youth_portal'
    ? 'youth_portal'
    : a.type === 'youth_showcase'
    ? 'youth_showcase'
    : a.type === 'youth_transfer'
      ? 'youth_transfer'
      : a.type === 'kid_transfer'
        ? `kid_transfer:${a.personId}`
        : a.type === 'kid_booster'
          ? `kid_booster:${a.personId}`
          : null

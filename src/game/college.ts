import { Rng, mixSeed } from './rng'
import { randomFirst, randomLast } from './nameIdeas'
import { BAG, rateOf, type LP, type ProLeague } from './proleague'
import { PEAK as PEAK_AGE } from './leaguestats'
import type { GameState } from './types'
import type { SportsWorld } from './sportsworld'
import { addLog } from './util'

// ---------- College sports and high school recruiting ----------
//
// Real programs in their real conferences. The best high school players are ranked every year from their
// junior season, sign with colleges, play for them, and the pro drafts pick from them. Your kids (and you,
// if you play) show up in the same rankings, and teams you run can scout and draft your kids.

export type CSport = 'football' | 'basketball' | 'baseball' | 'hockey'
export const C_SPORTS: CSport[] = ['football', 'basketball', 'baseball', 'hockey']
type Tier = 'blue' | 'power' | 'mid' | 'small'

const fclamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

/** [program, conference, tier] */
export const PROGRAMS: Record<CSport, [string, string, Tier][]> = {
  football: [
    ['Alabama', 'SEC', 'blue'], ['Georgia', 'SEC', 'blue'], ['Texas', 'SEC', 'blue'], ['LSU', 'SEC', 'blue'], ['Ohio State', 'Big Ten', 'blue'], ['Michigan', 'Big Ten', 'blue'], ['Oregon', 'Big Ten', 'blue'], ['Notre Dame', 'Independent', 'blue'],
    ['Oklahoma', 'SEC', 'power'], ['Tennessee', 'SEC', 'power'], ['Ole Miss', 'SEC', 'power'], ['Texas A&M', 'SEC', 'power'], ['Florida', 'SEC', 'power'], ['Auburn', 'SEC', 'power'], ['Missouri', 'SEC', 'power'], ['South Carolina', 'SEC', 'power'], ['Arkansas', 'SEC', 'power'], ['Kentucky', 'SEC', 'power'], ['Mississippi State', 'SEC', 'power'], ['Vanderbilt', 'SEC', 'power'],
    ['Penn State', 'Big Ten', 'power'], ['USC', 'Big Ten', 'power'], ['Washington', 'Big Ten', 'power'], ['Wisconsin', 'Big Ten', 'power'], ['Iowa', 'Big Ten', 'power'], ['Nebraska', 'Big Ten', 'power'], ['Minnesota', 'Big Ten', 'power'], ['Illinois', 'Big Ten', 'power'], ['Michigan State', 'Big Ten', 'power'], ['UCLA', 'Big Ten', 'power'], ['Maryland', 'Big Ten', 'power'], ['Rutgers', 'Big Ten', 'power'], ['Indiana', 'Big Ten', 'power'], ['Purdue', 'Big Ten', 'power'], ['Northwestern', 'Big Ten', 'power'],
    ['Clemson', 'ACC', 'power'], ['Miami', 'ACC', 'power'], ['Florida State', 'ACC', 'power'], ['North Carolina', 'ACC', 'power'], ['NC State', 'ACC', 'power'], ['Louisville', 'ACC', 'power'], ['Virginia Tech', 'ACC', 'power'], ['SMU', 'ACC', 'power'], ['Georgia Tech', 'ACC', 'power'], ['Duke', 'ACC', 'power'], ['Pittsburgh', 'ACC', 'power'], ['Syracuse', 'ACC', 'power'], ['Boston College', 'ACC', 'power'], ['Virginia', 'ACC', 'power'], ['Wake Forest', 'ACC', 'power'], ['California', 'ACC', 'power'], ['Stanford', 'ACC', 'power'],
    ['Utah', 'Big 12', 'power'], ['BYU', 'Big 12', 'power'], ['Arizona State', 'Big 12', 'power'], ['Arizona', 'Big 12', 'power'], ['Colorado', 'Big 12', 'power'], ['Kansas State', 'Big 12', 'power'], ['Kansas', 'Big 12', 'power'], ['Oklahoma State', 'Big 12', 'power'], ['Iowa State', 'Big 12', 'power'], ['TCU', 'Big 12', 'power'], ['Baylor', 'Big 12', 'power'], ['Texas Tech', 'Big 12', 'power'], ['West Virginia', 'Big 12', 'power'], ['Cincinnati', 'Big 12', 'power'], ['Houston', 'Big 12', 'power'], ['UCF', 'Big 12', 'power'],
    ['Boise State', 'Mountain West', 'mid'], ['UNLV', 'Mountain West', 'mid'], ['San Diego State', 'Mountain West', 'mid'], ['Memphis', 'American', 'mid'], ['Tulane', 'American', 'mid'], ['Army', 'American', 'mid'], ['Navy', 'American', 'mid'], ['James Madison', 'Sun Belt', 'mid'], ['App State', 'Sun Belt', 'mid'], ['Liberty', 'Conference USA', 'mid'], ['Toledo', 'MAC', 'mid'],
    ['North Dakota State', 'Missouri Valley (FCS)', 'small'], ['Montana', 'Big Sky (FCS)', 'small'], ['South Dakota State', 'Missouri Valley (FCS)', 'small'],
  ],
  basketball: [
    ['Duke', 'ACC', 'blue'], ['North Carolina', 'ACC', 'blue'], ['Kentucky', 'SEC', 'blue'], ['Kansas', 'Big 12', 'blue'], ['UConn', 'Big East', 'blue'], ['UCLA', 'Big Ten', 'blue'], ['Gonzaga', 'WCC', 'blue'], ['Arizona', 'Big 12', 'blue'],
    ['Michigan State', 'Big Ten', 'power'], ['Villanova', 'Big East', 'power'], ['Houston', 'Big 12', 'power'], ['Purdue', 'Big Ten', 'power'], ['Tennessee', 'SEC', 'power'], ['Auburn', 'SEC', 'power'], ['Alabama', 'SEC', 'power'], ['Florida', 'SEC', 'power'], ['Baylor', 'Big 12', 'power'], ['Texas Tech', 'Big 12', 'power'], ['Iowa State', 'Big 12', 'power'], ['Creighton', 'Big East', 'power'], ['Marquette', 'Big East', 'power'], ["St. John's", 'Big East', 'power'], ['Indiana', 'Big Ten', 'power'], ['Illinois', 'Big Ten', 'power'], ['Wisconsin', 'Big Ten', 'power'], ['Michigan', 'Big Ten', 'power'], ['Texas', 'SEC', 'power'], ['Arkansas', 'SEC', 'power'], ['Texas A&M', 'SEC', 'power'], ['BYU', 'Big 12', 'power'], ['Louisville', 'ACC', 'power'], ['Virginia', 'ACC', 'power'], ['Syracuse', 'ACC', 'power'], ['Ohio State', 'Big Ten', 'power'], ['Oregon', 'Big Ten', 'power'], ['Maryland', 'Big Ten', 'power'], ['Xavier', 'Big East', 'power'], ['Miami', 'ACC', 'power'],
    ["Saint Mary's", 'WCC', 'mid'], ['San Diego State', 'Mountain West', 'mid'], ['Memphis', 'American', 'mid'], ['Dayton', 'Atlantic 10', 'mid'], ['VCU', 'Atlantic 10', 'mid'], ['Drake', 'Missouri Valley', 'mid'], ['Wichita State', 'American', 'mid'], ['Florida Atlantic', 'American', 'mid'], ['Belmont', 'Missouri Valley', 'mid'],
    ['Grand Canyon', 'WAC', 'small'], ['Vermont', 'America East', 'small'], ['Princeton', 'Ivy League', 'small'],
  ],
  baseball: [
    ['LSU', 'SEC', 'blue'], ['Vanderbilt', 'SEC', 'blue'], ['Florida', 'SEC', 'blue'], ['Tennessee', 'SEC', 'blue'], ['Arkansas', 'SEC', 'blue'], ['Texas A&M', 'SEC', 'blue'], ['Wake Forest', 'ACC', 'blue'], ['Stanford', 'ACC', 'blue'],
    ['Ole Miss', 'SEC', 'power'], ['Virginia', 'ACC', 'power'], ['Oregon State', 'Independent', 'power'], ['Florida State', 'ACC', 'power'], ['Clemson', 'ACC', 'power'], ['TCU', 'Big 12', 'power'], ['Texas', 'SEC', 'power'], ['Mississippi State', 'SEC', 'power'], ['Arizona', 'Big 12', 'power'], ['NC State', 'ACC', 'power'], ['North Carolina', 'ACC', 'power'], ['Georgia', 'SEC', 'power'], ['Auburn', 'SEC', 'power'], ['Oklahoma', 'SEC', 'power'], ['UCLA', 'Big Ten', 'power'], ['Miami', 'ACC', 'power'], ['Louisville', 'ACC', 'power'], ['Arizona State', 'Big 12', 'power'], ['Oklahoma State', 'Big 12', 'power'],
    ['Coastal Carolina', 'Sun Belt', 'mid'], ['Dallas Baptist', 'Conference USA', 'mid'], ['Southern Miss', 'Sun Belt', 'mid'], ['Long Beach State', 'Big West', 'mid'], ['East Carolina', 'American', 'mid'], ['Cal State Fullerton', 'Big West', 'mid'],
    ['Tampa (D2)', 'Sunshine State', 'small'], ['Wartburg (D3)', 'American Rivers', 'small'],
  ],
  hockey: [
    ['Michigan', 'Big Ten', 'blue'], ['Boston College', 'Hockey East', 'blue'], ['Denver', 'NCHC', 'blue'], ['Minnesota', 'Big Ten', 'blue'], ['Boston University', 'Hockey East', 'blue'], ['North Dakota', 'NCHC', 'blue'],
    ['Wisconsin', 'Big Ten', 'power'], ['Minnesota Duluth', 'NCHC', 'power'], ['Notre Dame', 'Big Ten', 'power'], ['Michigan State', 'Big Ten', 'power'], ['Quinnipiac', 'ECAC', 'power'], ['Cornell', 'ECAC', 'power'], ['Harvard', 'ECAC', 'power'], ['Penn State', 'Big Ten', 'power'], ['Western Michigan', 'NCHC', 'power'], ['Maine', 'Hockey East', 'power'], ['Providence', 'Hockey East', 'power'], ['St. Cloud State', 'NCHC', 'power'],
    ['UMass', 'Hockey East', 'mid'], ['Northeastern', 'Hockey East', 'mid'], ['Ohio State', 'Big Ten', 'mid'], ['Colorado College', 'NCHC', 'mid'], ['Arizona State', 'NCHC', 'mid'], ['UConn', 'Hockey East', 'mid'], ['Clarkson', 'ECAC', 'mid'],
    ['Adrian (D3)', 'NCHA', 'small'], ['Norwich (D3)', 'NEHC', 'small'],
  ],
}
const TIER_BASE: Record<Tier, number> = { blue: 88, power: 76, mid: 62, small: 48 }
/** Talent a program would have from players nobody ranks: walk-ons and two-stars. */
const TIER_FILL: Record<Tier, number> = { blue: 58, power: 52, mid: 46, small: 40 }
const CLASS: Record<CSport, number> = { football: 260, basketball: 80, baseball: 150, hockey: 140 }
const TOP_K: Record<CSport, number> = { football: 14, basketball: 5, baseball: 9, hockey: 8 }
const GAMES: Record<CSport, number> = { football: 12, basketball: 31, baseball: 56, hockey: 36 }
const FIELD: Record<CSport, number> = { football: 12, basketball: 64, baseball: 16, hockey: 16 }
export const TITLE: Record<CSport, string> = {
  football: 'College Football Playoff national championship',
  basketball: "NCAA men's basketball championship (March Madness)",
  baseball: 'College World Series',
  hockey: 'Frozen Four',
}
const AWARD: Record<CSport, string> = { football: 'Heisman Trophy', basketball: 'Naismith Player of the Year', baseball: 'Golden Spikes Award', hockey: 'Hobey Baker Award' }
const STATES = ['TX', 'TX', 'TX', 'FL', 'FL', 'FL', 'CA', 'CA', 'CA', 'GA', 'GA', 'OH', 'PA', 'LA', 'AL', 'NC', 'VA', 'MI', 'IL', 'NJ', 'AZ', 'TN', 'SC', 'MD', 'WA', 'MN', 'MA', 'NY', 'IN', 'MS']
const HOCKEY_FROM = ['the U.S. NTDP', 'Shattuck-St. Mary’s', 'the USHL', 'the OHL', 'the WHL', 'the QMJHL', 'Sweden', 'Finland', 'Czechia']
const POWERHOUSES = ['IMG Academy (FL)', 'Mater Dei (CA)', 'St. John Bosco (CA)', 'Bishop Gorman (NV)', 'Montverde Academy (FL)', 'Oak Hill Academy (VA)', 'St. Thomas Aquinas (FL)', 'De La Salle (CA)', 'Duncanville (TX)', 'North Shore (TX)']
const HS_WORDS = ['Central', 'North', 'South', 'Lincoln', 'Washington', 'Jefferson', 'Roosevelt', 'Kennedy', 'Valley', 'Ridge', 'Lakeside', 'Hillcrest', 'Westlake', 'Oak Grove', 'Cedar Creek', 'St. Joseph', 'Bishop Lynch', 'Allen', 'Southlake Carroll', 'Buford', 'Mill Creek', 'Grayson']

/** A high school or college prospect, on the same rating model as the pros. */
export interface Prospect {
  id: string
  s: number
  name: string
  pos: string
  born: number
  pk: number
  pa: number
  /** High school, with its state. */
  hs: string
  /** High school graduation year. */
  cls: number
  /** College, once he signs. */
  sch?: string
}

export interface PollRow {
  name: string
  conf: string
  w: number
  l: number
}

export interface CollegeSport {
  year: number
  pros: Prospect[]
  /** Final Top 25 by season. */
  polls: Record<number, PollRow[]>
  /** Recruiting classes by signing year: [program, points, signees, five-stars]. */
  classes: Record<number, [string, number, number, number][]>
  awards: { year: number; award: string; name: string; school: string; pos: string; yours?: boolean }[]
  next: number
}

const tierOf = (sport: CSport, name: string) => PROGRAMS[sport].find((p) => p[0] === name)?.[2] ?? 'mid'
export const confOf = (sport: CSport, name: string) => PROGRAMS[sport].find((p) => p[0] === name)?.[1] ?? ''

/** How sure scouts are: a high school junior is a guess, a college senior is known. */
export function perceived(p: Prospect, year: number) {
  const age = year - p.born
  const sd = age <= 16 ? 7 : age === 17 ? 5 : age <= 19 ? 3.5 : 2
  const n = ((mixSeed(p.s, year, 9) % 1000) / 1000) * 2 - 1
  // Scouts also see a little of how good he'll get.
  return rateOf(p, year) + n * sd + Math.max(0, p.pk - rateOf(p, year)) * 0.25
}
export const starsAt = (rank: number) => (rank <= 32 ? 5 : rank <= 300 ? 4 : 3)

const newName = (rng: Rng) => `${randomFirst('male', () => rng.next())} ${randomLast(() => rng.next())}`

function newClass(C: CollegeSport, sport: CSport, cls: number, rng: Rng, adj: number) {
  const n = CLASS[sport]
  const out: Prospect[] = []
  for (let i = 0; i < n; i++) {
    // The same shape as the draft: a few future stars, many solid players.
    const u = 1 - (i + 0.5) / n
    const pk = Math.round(34 + 57 * u ** 4.5 + rng.int(-6, 8) + (rng.chance(0.04) ? rng.int(6, 14) : 0) + adj)
    const born = cls - 18
    const pa = PEAK_AGE[sport] + rng.int(-2, 2)
    out.push({
      id: `${sport[0]}c${C.next++}`,
      s: rng.int(1, 2 ** 30),
      name: newName(rng),
      pos: rng.pick(BAG[sport]),
      born,
      pk,
      pa,
      hs: sport === 'hockey' ? rng.pick(HOCKEY_FROM) : rng.chance(0.08) ? rng.pick(POWERHOUSES) : `${rng.pick(HS_WORDS)} High (${rng.pick(STATES)})`,
      cls,
    })
  }
  return out
}

/** Who's in college for this season. */
const inCollege = (p: Prospect, year: number) => !!p.sch && p.cls <= year && year - p.cls < 4

/** A program's strength this season: its name, plus the ranked players it has. */
function strengthOf(sport: CSport, name: string, roster: number[]) {
  const tier = tierOf(sport, name)
  const k = TOP_K[sport]
  const top = [...roster].sort((a, b) => b - a).slice(0, k)
  while (top.length < k) top.push(TIER_FILL[tier])
  const talent = top.reduce((a, b) => a + b, 0) / k
  return TIER_BASE[tier] + (talent - TIER_FILL[tier]) * 0.9
}

// ---------- The year ----------

export function collegeYear(s: GameState, w: SportsWorld, rng: Rng) {
  const year = w.year
  const all = (w.college = { ...(w.college ?? {}) })
  for (const sport of C_SPORTS) {
    const prev = all[sport]
    if (prev?.year === year) continue
    const adj = w.pro?.[sport]?.adj ?? 0
    const C: CollegeSport = prev
      ? { ...prev, year, pros: prev.pros.slice(), polls: { ...prev.polls }, classes: { ...prev.classes }, awards: prev.awards.slice() }
      : { year, pros: [], polls: {}, classes: {}, awards: [], next: 1 }
    all[sport] = C
    if (!prev) {
      // Four classes already in college, this year's seniors and next year's juniors.
      for (let cls = year - 3; cls <= year + 1; cls++) {
        const kids = newClass(C, sport, cls, rng, adj)
        if (cls < year) sign(C, sport, kids, cls, rng, false)
        C.pros.push(...kids)
      }
    }
    // Rising juniors join the rankings.
    C.pros.push(...newClass(C, sport, year + 2, rng, adj))
    // Signing day for this year's graduates.
    const grads = C.pros.filter((p) => p.cls === year && !p.sch)
    const signed = sign(C, sport, grads, year, rng, true)
    // Graduates nobody signed walk on somewhere small; only hockey and baseball draft straight from high school.
    C.pros = C.pros.map((p) => signed.get(p.id) ?? p).filter((p) => p.sch || p.cls > year || (p.cls === year && (sport === 'hockey' || sport === 'baseball')))
    season(s, w, C, sport, rng)
  }
}

/** High school seniors pick colleges: the best recruits mostly go to the biggest programs. */
function sign(C: CollegeSport, sport: CSport, grads: Prospect[], year: number, rng: Rng, rank: boolean) {
  const progs = PROGRAMS[sport]
  const weight: Record<Tier, number> = { blue: 3, power: 1.6, mid: 0.6, small: 0.25 }
  const total = progs.reduce((a, p) => a + weight[p[2]], 0)
  const room = new Map(progs.map((p) => [p[0], Math.max(1, Math.round((grads.length * weight[p[2]]) / total))]))
  // Last season's Top 25 recruit a little better.
  const poll = C.polls[year - 1] ?? []
  const lift = new Map(poll.map((r, i) => [r.name, (25 - i) / 25]))
  const ranked = [...grads].sort((a, b) => perceived(b, year) - perceived(a, year))
  const out = new Map<string, Prospect>()
  const points = new Map<string, [number, number, number]>()
  ranked.forEach((p, i) => {
    const pool = progs.filter((x) => (room.get(x[0]) ?? 0) > 0)
    if (!pool.length) return
    const top = 1 - i / ranked.length
    const ws = pool.map((x) => Math.exp((TIER_BASE[x[2]] + (lift.get(x[0]) ?? 0) * 8 - 70) * (0.03 + top * 0.12)))
    let r = rng.next() * ws.reduce((a, b) => a + b, 0)
    let at = 0
    for (; at < ws.length - 1; at++) if ((r -= ws[at]) <= 0) break
    const prog = pool[at][0]
    room.set(prog, (room.get(prog) ?? 1) - 1)
    out.set(p.id, { ...p, sch: prog })
    const st = starsAt(i + 1)
    const cur = points.get(prog) ?? [0, 0, 0]
    points.set(prog, [cur[0] + (st === 5 ? 100 : st === 4 ? 60 : 30) * (1 - i / (ranked.length * 3)), cur[1] + 1, cur[2] + (st === 5 ? 1 : 0)])
  })
  if (rank)
    C.classes[year] = [...points.entries()]
      .map(([prog, [pts, n, five]]) => [prog, Math.round(pts), n, five] as [string, number, number, number])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 25)
  return out
}

/** The college season: records, the Top 25, the national title and the big individual award. */
function season(s: GameState, w: SportsWorld, C: CollegeSport, sport: CSport, rng: Rng) {
  const year = C.year
  const roster = new Map<string, number[]>()
  const best = new Map<string, Prospect[]>()
  for (const p of C.pros) {
    if (!inCollege(p, year)) continue
    ;(roster.get(p.sch!) ?? roster.set(p.sch!, []).get(p.sch!)!).push(rateOf(p, year))
    ;(best.get(p.sch!) ?? best.set(p.sch!, []).get(p.sch!)!).push(p)
  }
  const games = GAMES[sport]
  const rows = PROGRAMS[sport].map(([name, conf]) => {
    const str = strengthOf(sport, name, roster.get(name) ?? []) + rng.float(-4, 4)
    return { name, conf, str, w: 0, l: 0 }
  })
  const mean = rows.reduce((a, r) => a + r.str, 0) / rows.length
  for (const r of rows) {
    const pct = fclamp(0.5 + (r.str - mean) / 70 + rng.float(-0.13, 0.13), 0.05, 0.96)
    r.w = Math.round(games * pct)
    r.l = games - r.w
  }
  rows.sort((a, b) => b.w / (b.w + b.l) + b.str / 400 - (a.w / (a.w + a.l) + a.str / 400))
  // The postseason: a bracket of the best teams, decided game by game.
  let field = rows.slice(0, FIELD[sport])
  while (field.length > 1) {
    const next: typeof field = []
    for (let i = 0; i < field.length / 2; i++) {
      const a = field[i]
      const b = field[field.length - 1 - i]
      next.push(rng.chance(1 / (1 + Math.exp(-(a.str - b.str) / 7))) ? a : b)
    }
    field = next
  }
  const champ = field[0]
  // The champion finishes first in the final poll; the runner-up second.
  const poll = [champ, ...rows.filter((r) => r !== champ)].slice(0, 25)
  C.polls[year] = poll.map((r) => ({ name: r.name, conf: r.conf, w: r.w, l: r.l }))
  const key = `college:${sport}`
  const list = (w.history[key] ??= [])
  if (list[0]?.year !== year) list.unshift({ year, champion: champ.name, runnerUp: poll[1]?.name })
  // The national player of the year: one of yours if their own season earned it, else the best player on a top team.
  const award = AWARD[sport]
  const mine = yourWinner(s, sport, award)
  if (mine) {
    C.awards.push({ year, award, name: mine.name, school: mine.school, pos: mine.pos, yours: true })
    return
  }
  const top = new Set(poll.slice(0, 12).map((r) => r.name))
  const bonus = (pos: string) => (sport === 'football' ? (pos === 'QB' ? 8 : pos === 'RB' || pos === 'WR' ? 3 : -6) : 0)
  let win: Prospect | undefined
  let bestV = -Infinity
  for (const [prog, ps] of best) {
    if (!top.has(prog)) continue
    const rank = poll.findIndex((r) => r.name === prog)
    for (const p of ps) {
      const v = rateOf(p, year) + bonus(p.pos) + (12 - rank) * 0.4 + rng.float(-3, 3)
      if (v > bestV) {
        bestV = v
        win = p
      }
    }
  }
  if (win) C.awards.push({ year, award, name: win.name, school: win.sch!, pos: win.pos })
}

/** Your kid (or you) won the national award in your own college season. */
function yourWinner(s: GameState, sport: CSport, award: string) {
  const age = s.character.age
  const a = s.athlete
  if (a?.sport === sport && a.stage === 'college' && a.youth?.college) {
    const last = a.youth.history[a.youth.history.length - 1]
    if (last?.age === age && last.awards.includes(award)) return { name: `${s.character.firstName} ${s.character.lastName}`, school: a.youth.college.name, pos: a.youth.position ?? '' }
  }
  for (const ks of s.youth?.kids ?? []) {
    if (ks.sport !== sport || ks.stage !== 'college' || !ks.y.college) continue
    const k = s.family.find((p) => p.id === ks.personId)
    const last = ks.y.history[ks.y.history.length - 1]
    if (k && last && last.age === k.age && last.awards.includes(award)) return { name: `${k.firstName} ${k.lastName ?? s.character.lastName}`, school: ks.y.college.name, pos: ks.y.position ?? '' }
  }
  return undefined
}

// ---------- The pro draft picks from here ----------

/** Players who can be drafted this year, best first on the scouts' boards. */
export function eligible(C: CollegeSport, sport: CSport, year: number): Prospect[] {
  const out = C.pros.filter((p) => {
    const yrs = year - p.cls // college seasons played, minus one
    if (sport === 'hockey') return p.cls === year || (!!p.sch && yrs >= 0 && yrs < 4)
    if (sport === 'baseball') return p.cls === year || (!!p.sch && yrs >= 2 && yrs < 4)
    if (sport === 'basketball') return !!p.sch && yrs >= 0 && yrs < 4
    return !!p.sch && yrs >= 2 && yrs < 4
  })
  return out.sort((a, b) => perceived(b, year) - perceived(a, year))
}

/** Early entrants only declare when they're projected high enough; seniors are all in. */
export function declares(sport: CSport, p: Prospect, year: number, boardRank: number, picks: number) {
  const yrs = year - p.cls
  if (yrs >= 3) return true
  if (sport === 'hockey' || (sport === 'baseball' && p.cls === year)) return boardRank < picks * 1.3
  return boardRank < picks * (sport === 'basketball' ? 0.75 : 0.6)
}

/** After the draft: drafted players leave, and so does everyone out of eligibility. */
export function afterDraft(w: SportsWorld, sport: CSport, taken: Set<string>, year: number) {
  const C = w.college?.[sport]
  if (!C || C.year !== year) return []
  const leaving = C.pros.filter((p) => !taken.has(p.id) && p.sch && year - p.cls >= 3)
  C.pros = C.pros.filter((p) => !taken.has(p.id) && !(p.sch && year - p.cls >= 3) && !(!p.sch && p.cls <= year))
  return leaving
}

/** A drafted prospect becomes a league player, keeping his rating model. */
export function toLeague(L: ProLeague, p: Prospect, team: string, year: number, dr: string, sal: number): LP {
  return {
    id: `${L.sport[0]}${L.next++}`,
    s: p.s,
    name: p.name,
    pos: p.pos,
    born: p.born,
    pk: p.pk,
    pa: p.pa,
    team,
    sal,
    until: year + 4,
    st: [[year + 1, team]],
    dr,
    from: p.sch ?? p.hs,
  }
}

// ---------- Your kids and you ----------

export interface YoursRow {
  name: string
  who: string
  pos: string
  stars: number
  rank?: number
  school: string
  college?: string
  skill: number
  cls: number
  kidId?: string
}

/** Your kids (and you) who play a college sport, with where the recruiting services rank them. */
export function yoursIn(s: GameState, sport: CSport): YoursRow[] {
  const out: YoursRow[] = []
  const year = s.character.birthYear + s.character.age
  for (const ks of s.youth?.kids ?? []) {
    if (ks.sport !== sport || ks.stage === 'quit' || ks.stage === 'pro') continue
    const k = s.family.find((p) => p.id === ks.personId)
    if (!k || k.age < 14) continue
    out.push({
      name: `${k.firstName} ${k.lastName ?? s.character.lastName}`,
      who: k.gender === 'female' ? 'Your daughter' : 'Your son',
      pos: ks.y.position ?? '',
      stars: ks.y.stars,
      rank: ks.y.rank,
      school: ks.y.school.name,
      college: ks.stage === 'college' ? ks.y.college?.name : undefined,
      skill: ks.skill,
      cls: year + Math.max(0, 18 - k.age),
      kidId: ks.personId,
    })
  }
  const a = s.athlete
  if (a?.sport === sport && (a.stage === 'school' || a.stage === 'college') && a.youth && s.character.age >= 14)
    out.push({
      name: `${s.character.firstName} ${s.character.lastName}`,
      who: 'You',
      pos: a.youth.position ?? '',
      stars: a.youth.stars,
      rank: a.youth.rank,
      school: a.youth.school.name,
      college: a.stage === 'college' ? a.youth.college?.name : undefined,
      skill: a.skill,
      cls: year + Math.max(0, 18 - s.character.age),
    })
  return out
}

/** Kids who declared for this year's draft. */
export function declaredKids(s: GameState, sport: CSport, year: number) {
  return (s.youth?.kids ?? []).filter((ks) => ks.sport === sport && ks.declared === year && ks.stage !== 'pro')
}

/** One of your kids drafted: they're a pro now. */
export function kidDrafted(s: GameState, personId: string, team: string, text: string) {
  const ks = s.youth?.kids.find((k) => k.personId === personId)
  const k = s.family.find((p) => p.id === personId)
  if (!ks || !k) return
  ks.stage = 'pro'
  ks.team = team
  ks.declared = undefined
  k.life = { ...(k.life ?? {}), job: `${team} player` }
  s.renown.fame = Math.min(100, s.renown.fame + 3)
  s.stats.happiness = Math.min(100, s.stats.happiness + 10)
  addLog(s, text, 'good')
}

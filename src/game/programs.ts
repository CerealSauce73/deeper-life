import { asBuild } from './perks'
import { ATH_NAMES, type AthSport } from './athlete'
import { COLLEGES, youthOf, type Youth } from './youth'
import { cityOf } from './places'
import type { Rng } from './rng'
import type { GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'

// Youth sports you run, the way rich families and former pros really do it:
// - A travel club (AAU, 17U, academy teams) that can grow into a full-time academy, then an
//   IMG-style boarding academy with tuition, sponsors and a school attached.
// - A free community league run as a nonprofit: pick the city and sports, build fields, pay kids'
//   fees, run camps, and tie it to your pro team as its youth program.
// - Showcases, camps and tournaments you host, and gifts to school and college programs.

export type ProgramTier = 'club' | 'academy' | 'boarding'
export type TuitionLevel = 'low' | 'standard' | 'premium'

export interface ProgramSeason {
  age: number
  record: string
  finish: string
  commits: number
  pros: number
  profit: number
}

/** What a club keeps beyond the basics. Missing on clubs from older saves until they're upgraded on load. */
export interface ProgramExtra {
  tier: ProgramTier
  city: string
  /** 0-3: volunteer parents to former pros. */
  coaches: number
  /** 0-3: rented fields to a pro-grade campus. */
  facilities: number
  /** What's been spent on facilities, for upkeep. */
  built: number
  tuition: TuitionLevel
  /** Share of players on full scholarship, 0 to 0.5. */
  scholarships: number
  /** Your own kid gets the minutes. */
  favor?: boolean
  commits: number
  pros: number
  seasons: ProgramSeason[]
  lastYear?: { revenue: number; costs: number; sponsors: number }
}

export type Program = Youth['giving']['clubs'][number] & ProgramExtra

export const TIERS: Record<ProgramTier, { label: string; roster: number; fee: number; base: number; coach: number; mul: number; upgrade: number; need?: { rating: number; facilities: number }; blurb: string }> = {
  club: { label: 'Travel club', roster: 80, fee: 4_000, base: 250_000, coach: 120_000, mul: 1, upgrade: 0, blurb: 'Six to eight travel teams playing weekend tournaments. Fees cover some of it.' },
  academy: {
    label: 'Academy',
    roster: 220,
    fee: 28_000,
    base: 2_500_000,
    coach: 600_000,
    mul: 2.5,
    upgrade: 12e6,
    need: { rating: 65, facilities: 1 },
    blurb: 'Full-time training after school, national circuit teams, strength and video staff.',
  },
  boarding: {
    label: 'Boarding academy',
    roster: 650,
    fee: 85_000,
    base: 28_000_000,
    coach: 3_000_000,
    mul: 6,
    upgrade: 150e6,
    need: { rating: 72, facilities: 2 },
    blurb: 'An IMG-style campus: dorms, a prep school, sports science, kids from all over the world.',
  },
}
export const TIER_ORDER: ProgramTier[] = ['club', 'academy', 'boarding']

export const COACH_LEVELS = [
  { label: 'Volunteer parents', cost: 0, q: 0 },
  { label: 'Paid coaches', cost: 1, q: 8 },
  { label: 'Former college coaches', cost: 2.5, q: 16 },
  { label: 'Former pros', cost: 5, q: 24 },
]
export const FACILITY_LEVELS = [
  { label: 'Rented fields and gyms', build: 0 },
  { label: 'Own complex', build: 2e6 },
  { label: 'Indoor training center', build: 10e6 },
  { label: 'Pro-grade campus', build: 50e6 },
]
export const TUITION: Record<TuitionLevel, { label: string; mul: number; rating: number }> = {
  low: { label: 'Low fees', mul: 0.6, rating: 4 },
  standard: { label: 'Standard fees', mul: 1, rating: 0 },
  premium: { label: 'Premium fees', mul: 1.5, rating: -4 },
}
export const SCHOLARSHIP_SHARES = [0, 0.1, 0.25, 0.5]
export const START_COST = 250_000

const ensure = (g: GameState): Youth => (g.youth ??= { kids: [], giving: { clubs: [] } })

/** Older clubs were a name and a rating: they become travel clubs with paid coaches. */
export function asProgram(c: Youth['giving']['clubs'][number], city: string): Program {
  const p = c as Program
  if (!p.tier) Object.assign(p, { tier: 'club', city, coaches: 2, facilities: 0, built: 0, tuition: 'standard', scholarships: 0, commits: 0, pros: 0, seasons: [] } satisfies ProgramExtra)
  return p
}
export const programsOf = (s: GameState): Program[] => youthOf(s).giving.clubs.map((c) => asProgram(c, cityOf(s).name))
const programOf = (g: GameState, id: string) => programsOf(g).find((p) => p.id === id)

export const facilityCost = (p: Program, level: number) => Math.round(FACILITY_LEVELS[level].build * TIERS[p.tier].mul)
export const coachCost = (p: Program) => Math.round(COACH_LEVELS[p.coaches].cost * TIERS[p.tier].coach)

export function targetRating(p: Program) {
  const tierBonus = TIER_ORDER.indexOf(p.tier) * 5
  return Math.min(98, 35 + COACH_LEVELS[p.coaches].q + p.facilities * 7 + tierBonus + p.scholarships * 25 + TUITION[p.tuition].rating)
}

/** A year of the program's money, before the season is played. */
export function programMoney(p: Program) {
  const t = TIERS[p.tier]
  const demand = Math.min(1.1, 0.6 + p.rating / 200)
  const fees = Math.round(t.roster * t.fee * TUITION[p.tuition].mul * (1 - p.scholarships) * demand)
  const sponsors = p.tier === 'club' ? 0 : Math.round(Math.max(0, p.rating - (p.tier === 'academy' ? 70 : 60)) * (p.tier === 'academy' ? 150_000 : 600_000))
  const costs = t.base + coachCost(p) + Math.round(p.built * 0.06) + t.roster * (p.tier === 'club' ? 1_500 : 0)
  return { revenue: fees + sponsors, sponsors, costs }
}

// ---------- Clubs and academies ----------

export function foundProblem(s: GameState, sport: AthSport): string | null {
  if (s.character.age < 18) return 'Must be 18+.'
  if (sport === 'f1' || sport === 'boxing' || sport === 'mma') return 'Youth programs are for school sports, tennis, golf and chess.'
  if (programsOf(s).some((c) => c.sport === sport)) return 'You already run a club in this sport.'
  if (s.money < START_COST) return `Needs ${fmtMoney(START_COST)} to start.`
  return null
}

export function foundProgram(s: GameState, rng: Rng, sport: AthSport, name: string): Outcome | null {
  if (foundProblem(s, sport)) return null
  const title = name.trim() || `${s.character.lastName} Elite ${ATH_NAMES[sport]}`
  const city = cityOf(s).name
  return {
    text: `You started ${title}, a ${ATH_NAMES[sport].toLowerCase()} travel club in ${city}. Tryouts drew the best kids in the area.`,
    tone: 'good',
    money: -START_COST,
    stats: { happiness: 4 },
    apply: (g) => {
      const c = { id: newId(g, 'yclub'), sport, name: title, since: g.character.age, rating: rng.int(50, 62) }
      ensure(g).giving.clubs.push(c)
      asProgram(c, city)
    },
  }
}

export function setProgram(s: GameState, id: string, set: { coaches?: number; tuition?: TuitionLevel; scholarships?: number; favor?: boolean }): Outcome | null {
  const p = programOf(s, id)
  if (!p) return null
  if (set.coaches !== undefined && !COACH_LEVELS[set.coaches]) return null
  if (set.tuition !== undefined && !TUITION[set.tuition]) return null
  if (set.scholarships !== undefined && !SCHOLARSHIP_SHARES.includes(set.scholarships)) return null
  return {
    text: '',
    apply: (g) => {
      const x = programOf(g, id)!
      if (set.coaches !== undefined) x.coaches = set.coaches
      if (set.tuition !== undefined) x.tuition = set.tuition
      if (set.scholarships !== undefined) x.scholarships = set.scholarships
      if (set.favor !== undefined) x.favor = set.favor || undefined
    },
  }
}

export function facilityProblem(s: GameState, p: Program, level: number): string | null {
  if (!FACILITY_LEVELS[level] || level <= p.facilities) return 'Pick a bigger facility.'
  const cost = facilityCost(p, level) - facilityCost(p, p.facilities)
  if (s.money < cost) return `Needs ${fmtMoney(cost)}.`
  return null
}

export function buildFacility(s: GameState, id: string, level: number): Outcome | null {
  const p = programOf(s, id)
  if (!p || facilityProblem(s, p, level)) return null
  const cost = facilityCost(p, level) - facilityCost(p, p.facilities)
  return {
    text: `You built ${p.name} ${FACILITY_LEVELS[level].label.toLowerCase()} for ${fmtMoney(cost)}. Upkeep is about 6% of it a year.`,
    tone: 'good',
    money: -cost,
    apply: (g) => {
      const x = programOf(g, id)!
      x.facilities = level
      x.built += cost
    },
  }
}

export function upgradeProblem(s: GameState, p: Program): string | null {
  const next = TIER_ORDER[TIER_ORDER.indexOf(p.tier) + 1]
  if (!next) return 'Already a boarding academy.'
  const t = TIERS[next]
  if (t.need && p.rating < t.need.rating) return `Needs a ${t.need.rating}+ rating.`
  if (t.need && p.facilities < t.need.facilities) return `Needs ${FACILITY_LEVELS[t.need.facilities].label.toLowerCase()} first.`
  if (s.money < t.upgrade) return `Needs ${fmtMoney(t.upgrade)}.`
  return null
}

export function upgradeProgram(s: GameState, id: string): Outcome | null {
  const p = programOf(s, id)
  if (!p || upgradeProblem(s, p)) return null
  const next = TIER_ORDER[TIER_ORDER.indexOf(p.tier) + 1]
  const t = TIERS[next]
  return {
    text:
      next === 'academy'
        ? `${p.name} is now a full-time academy: ${t.roster} players, a strength staff and a national schedule. It cost ${fmtMoney(t.upgrade)} to set up.`
        : `${p.name} is now a boarding academy, with dorms and its own prep school. Families from around the world are applying. It cost ${fmtMoney(t.upgrade)}.`,
    tone: 'good',
    money: -t.upgrade,
    stats: { happiness: 6 },
    apply: (g) => {
      const x = programOf(g, id)!
      // Facilities are worth more at a bigger tier; what's been built carries over.
      x.tier = next
      x.built += t.upgrade * 0.5
    },
  }
}

export function closeProgram(s: GameState, id: string): Outcome | null {
  const p = programOf(s, id)
  if (!p) return null
  const back = Math.round(p.built * 0.4)
  return {
    text: `You shut down ${p.name}${back ? ` and sold the facilities for ${fmtMoney(back)}` : ''}. The families were not happy.`,
    tone: 'neutral',
    money: back,
    apply: (g) => void (ensure(g).giving.clubs = ensure(g).giving.clubs.filter((x) => x.id !== id)),
  }
}

const FINISHES: [number, string][] = [
  [0.82, 'National champions'],
  [0.74, 'National semifinals'],
  [0.66, 'Regional champions'],
  [0.56, 'Regional playoffs'],
  [0, 'Missed the playoffs'],
]

function programYear(s: GameState, rng: Rng, p: Program): number {
  const boost = s.youth?.giving.boost ?? 0
  p.rating = clamp(Math.round(p.rating + (targetRating(p) - p.rating) * 0.25 + rng.int(-2, 2) + boost * 2 - (p.favor ? 2 : 0)))
  const m = programMoney(p)
  const games = 30
  const winP = Math.max(0.15, Math.min(0.9, 0.3 + (p.rating - 45) / 80 + rng.float(-0.08, 0.08)))
  const w = Math.round(games * winP)
  const finish = FINISHES.find(([x]) => winP >= x)![1]
  const t = TIERS[p.tier]
  const rate = (p.tier === 'club' ? 0.06 : p.tier === 'academy' ? 0.25 : 0.45) * Math.pow(p.rating / 80, 2) * (1 + boost * 0.2)
  const seniors = Math.round(t.roster / 4)
  let commits = 0
  for (let i = 0; i < seniors; i++) if (rng.chance(Math.min(0.9, rate))) commits++
  let pros = 0
  for (let i = 0; i < commits; i++) if (rng.chance(Math.max(0, (p.rating - 60) / 1500))) pros++
  p.commits += commits
  p.pros += pros
  const profit = m.revenue - m.costs
  p.lastYear = m
  p.seasons = [...p.seasons, { age: s.character.age, record: `${w}-${games - w}`, finish, commits, pros, profit }]
  if (finish === 'National champions') {
    addLog(s, `${p.name} won the national championship!`, 'good')
    s.stats.happiness = clamp(s.stats.happiness + 3)
  }
  if (pros) addLog(s, `${pros === 1 ? 'A player' : `${pros} players`} from ${p.name} went pro this year.`, 'good')
  return profit
}

/** Your kids who play in your programs: better coaching, and maybe more minutes than they've earned. */
function kidsInPrograms(s: GameState, rng: Rng) {
  for (const ks of s.youth?.kids ?? []) {
    if (ks.stage !== 'playing') continue
    const p = programsOf(s).find((x) => x.sport === ks.sport)
    const k = s.family.find((r) => r.id === ks.personId && r.alive)
    if (!p || !k || k.age < 9) continue
    ks.skill = clamp(ks.skill + p.coaches * 0.3 + p.facilities * 0.2)
    if (p.tier !== 'club') ks.y.exposure += 1
    if (p.favor) {
      ks.y.exposure += 1
      ks.skill = clamp(ks.skill + 0.4)
      if (rng.chance(0.35)) {
        addLog(s, `Other parents at ${p.name} complained that ${k.firstName} gets the most minutes because you own the club. Two families left.`, 'bad')
        k.closeness = clamp(k.closeness - 1)
      }
    }
  }
}

// ---------- Community league ----------

export type League = NonNullable<Youth['giving']['league']>
export const LEAGUE_SPORTS: AthSport[] = ['soccer', 'basketball', 'baseball', 'football', 'hockey', 'tennis', 'golf', 'chess']
export const PER_SPORT = 600_000
export const LEAGUE_FIELDS = [
  { label: 'Borrowed school fields', build: 0 },
  { label: 'Fields and a clubhouse', build: 5e6 },
  { label: 'Sports complex', build: 25e6 },
  { label: 'Regional sports park', build: 80e6 },
]
export const SCHOLARSHIP_COST = 800_000
export const CAMPS_COST = 300_000
/** Gifts to a 501(c)(3) come back partly as a tax deduction. */
export const LEAGUE_DEDUCTION = 0.3

export const leagueOf = (s: GameState): League | undefined => {
  const l = youthOf(s).giving.league
  if (l && !l.sports) Object.assign(l, { name: `${cityOf(s).name} Youth Sports League`, city: cityOf(s).name, sports: ['soccer', 'basketball', 'baseball'], fields: 0, built: 0 })
  return l
}
/** What you pay: the partner team covers half of its sport's division. */
export function leagueCost(l: League) {
  return ((l.sports?.length ?? 0) - (l.partner ? 0.5 : 0)) * PER_SPORT + Math.round((l.built ?? 0) * 0.05) + (l.scholarships ? SCHOLARSHIP_COST : 0) + (l.camps ? CAMPS_COST : 0)
}

export function foundLeague(s: GameState, name: string, sports: AthSport[]): Outcome | null {
  if (leagueOf(s) || !sports.length || sports.some((x) => !LEAGUE_SPORTS.includes(x)) || s.money < sports.length * PER_SPORT) return null
  const city = cityOf(s).name
  const title = name.trim() || `${city} Youth Sports League`
  return {
    text: `You founded ${title}, a nonprofit league in ${city}: free ${sports.map((x) => ATH_NAMES[x].toLowerCase()).join(', ')} for any kid who wants to play. About ${fmtMoney(sports.length * PER_SPORT)} a year, and ${Math.round(LEAGUE_DEDUCTION * 100)}% comes back as a tax deduction.`,
    tone: 'good',
    stats: { happiness: 4 },
    apply: (g) => void (ensure(g).giving.league = { since: g.character.age, kids: 0, name: title, city, sports: [...sports], fields: 0, built: 0 }),
  }
}

export function setLeague2(s: GameState, set: { sport?: AthSport; on?: boolean; scholarships?: boolean; camps?: boolean; partner?: string | null }): Outcome | null {
  const l = leagueOf(s)
  if (!l) return null
  if (set.sport && !LEAGUE_SPORTS.includes(set.sport)) return null
  const team = set.partner ? s.sports?.teams.find((t) => t.id === set.partner) : undefined
  // A pro team backs the division in its own sport, the way Jr. NBA, MLB's RBI and NFL Flag work.
  if (set.partner && (!team || !l.sports?.includes(team.sport))) return null
  return {
    text: team ? `${l.name}'s ${ATH_NAMES[team.sport].toLowerCase()} division is now the ${team.name}' official youth program: their jerseys, clinics with their players, and they pay half its cost.` : '',
    tone: 'good',
    apply: (g) => {
      const x = leagueOf(g)!
      if (set.sport) x.sports = set.on ? [...new Set([...(x.sports ?? []), set.sport])] : (x.sports ?? []).filter((y) => y !== set.sport)
      // Dropping the sport ends that team's partnership.
      const pt = x.partner ? g.sports?.teams.find((y) => y.id === x.partner) : undefined
      if (x.partner && (!pt || !x.sports?.includes(pt.sport))) delete x.partner
      if (set.scholarships !== undefined) x.scholarships = set.scholarships || undefined
      if (set.camps !== undefined) x.camps = set.camps || undefined
      if (set.partner !== undefined) x.partner = set.partner ?? undefined
    },
  }
}

export function buildLeagueFields(s: GameState, level: number): Outcome | null {
  const l = leagueOf(s)
  if (!l || !LEAGUE_FIELDS[level] || level <= (l.fields ?? 0)) return null
  const cost = LEAGUE_FIELDS[level].build - LEAGUE_FIELDS[l.fields ?? 0].build
  if (s.money < cost) return null
  return {
    text: `${l.name} opened its ${LEAGUE_FIELDS[level].label.toLowerCase()}, paid for with your ${fmtMoney(cost)} gift. About a quarter comes back as a deduction.`,
    tone: 'good',
    money: -Math.round(cost * (1 - LEAGUE_DEDUCTION)),
    apply: (g) => {
      const x = leagueOf(g)!
      x.fields = level
      x.built = (x.built ?? 0) + cost
      g.givenTotal = (g.givenTotal ?? 0) + cost
      g.renown.image = clamp(g.renown.image + 2)
    },
  }
}

export function closeLeague(s: GameState): Outcome | null {
  const l = leagueOf(s)
  if (!l) return null
  return { text: `You stopped funding ${l.name}. The city took over the fields.`, tone: 'neutral', apply: (g) => void delete ensure(g).giving.league }
}

function leagueYear(s: GameState, rng: Rng, l: League): number {
  const sports = l.sports?.length ?? 0
  const team = l.partner ? s.sports?.teams.find((t) => t.id === l.partner) : undefined
  if (l.partner && (!team || !l.sports?.includes(team.sport))) delete l.partner
  // The partner team's sport draws more kids: their jerseys, their players at clinics.
  const kids = Math.round((sports + (team ? 0.5 : 0)) * rng.int(500, 1200) * (1 + (l.fields ?? 0) * 0.4) * (l.scholarships ? 1.25 : 1))
  l.kids += kids
  l.lastKids = kids
  s.renown.image = clamp(s.renown.image + 1 + Math.min(2, l.fields ?? 0))
  s.stats.happiness = clamp(s.stats.happiness + 1)
  if (team) team.fans = clamp(team.fans + 1)
  if (l.camps) for (const p of programsOf(s)) if (l.sports?.includes(p.sport)) p.rating = clamp(p.rating + 1)
  if (rng.chance(0.02 + (l.fields ?? 0) * 0.01)) addLog(s, `A kid who learned to play in ${l.name} just signed a pro contract. They thanked you on TV.`, 'good')
  const cost = leagueCost(l)
  s.givenTotal = (s.givenTotal ?? 0) + cost
  return cost
}

// ---------- Hosted events ----------

export type EventKind = 'showcase' | 'camp' | 'tournament'
export const EVENTS: Record<EventKind, { label: string; cost: number; revenue: number; blurb: string }> = {
  showcase: { label: 'Recruiting showcase', cost: 400_000, revenue: 150_000, blurb: 'College coaches come to watch: more commits for your programs, exposure for your kids.' },
  camp: { label: 'Summer skills camp', cost: 250_000, revenue: 350_000, blurb: 'Former pros teach for a week. Pays for itself, and your programs get better.' },
  tournament: { label: 'National tournament', cost: 1_500_000, revenue: 1_300_000, blurb: 'Teams fly in from everywhere. Sponsors, TV time and your name on the trophy.' },
}

export function hostProblem(s: GameState, kind: EventKind): string | null {
  if (!programsOf(s).length && !leagueOf(s)) return 'Needs a club, academy or league to host.'
  if (youthOf(s).giving.hosted?.[kind] === s.character.age) return 'Already held this year.'
  if (s.money < EVENTS[kind].cost) return `Needs ${fmtMoney(EVENTS[kind].cost)}.`
  return null
}

export function hostEvent(s: GameState, kind: EventKind): Outcome | null {
  if (hostProblem(s, kind)) return null
  const e = EVENTS[kind]
  const net = e.revenue - e.cost
  return {
    text: `You hosted the ${e.label.toLowerCase()}. ${net >= 0 ? `It made ${fmtMoney(net)}.` : `It cost ${fmtMoney(-net)} after sponsors and entry fees.`}`,
    tone: 'good',
    money: net,
    apply: (g) => {
      const gv = ensure(g).giving
      gv.hosted = { ...(gv.hosted ?? {}), [kind]: g.character.age }
      if (kind === 'showcase') {
        gv.boost = Math.min(2, (gv.boost ?? 0) + 1)
        for (const k of gv.clubs.length || gv.league ? ensure(g).kids : []) if (k.stage === 'playing') k.y.exposure += 3
      }
      if (kind === 'camp') {
        for (const p of programsOf(g)) p.rating = clamp(p.rating + 2)
        for (const k of ensure(g).kids) if (k.stage === 'playing') k.skill = clamp(k.skill + 2)
      }
      if (kind === 'tournament') {
        g.renown.image = clamp(g.renown.image + 2)
        g.renown.fame = clamp(g.renown.fame + 1)
        for (const p of programsOf(g)) p.rating = clamp(p.rating + 1)
      }
    },
  }
}

// ---------- Gifts to school and college programs ----------

export type GiftKind = 'booster' | 'nil' | 'naming'
export const GIFT_KINDS: Record<GiftKind, { label: string; deductible: boolean; min: number; blurb: string }> = {
  booster: { label: 'Booster gift', deductible: true, min: 100_000, blurb: 'Weight room, coaches, travel. Tax-deductible.' },
  nil: { label: 'NIL collective', deductible: false, min: 250_000, blurb: "Pays the players. Not a charity, so there's no deduction." },
  naming: { label: 'Facility naming', deductible: true, min: 5e6, blurb: 'Your name on the field house or the court.' },
}
export const GIFT_AMOUNTS = [100_000, 250_000, 1e6, 5e6, 10e6, 25e6, 50e6, 100e6]

export interface ProgramGift {
  school: string
  sport: AthSport
  kind: GiftKind
  amount: number
  age: number
  name?: string
}

export function giftTargets(s: GameState, sport: AthSport): string[] {
  const kids = (s.youth?.kids ?? []).filter((k) => k.sport === sport).flatMap((k) => [k.y.school?.name, k.y.college?.name]).filter((x): x is string => !!x)
  const key = (['football', 'basketball', 'baseball', 'hockey', 'soccer', 'tennis', 'golf', 'chess'] as const).find((x) => x === sport)
  const colleges = key ? Object.values(COLLEGES[key]).flat() : []
  return [...new Set([...kids, `${cityOf(s).name} High`, ...colleges])]
}

export function giftProblem(s: GameState, kind: GiftKind, amount: number): string | null {
  if (!GIFT_KINDS[kind] || !GIFT_AMOUNTS.includes(amount)) return 'Pick a gift.'
  if (amount < GIFT_KINDS[kind].min) return `${GIFT_KINDS[kind].label} starts at ${fmtMoney(GIFT_KINDS[kind].min)}.`
  const cost = GIFT_KINDS[kind].deductible ? Math.round(amount * (1 - LEAGUE_DEDUCTION)) : amount
  if (s.money < cost) return `Needs ${fmtMoney(cost)}.`
  return null
}

export function giveGift(s: GameState, school: string, sport: AthSport, kind: GiftKind, amount: number): Outcome | null {
  if (giftProblem(s, kind, amount) || !giftTargets(s, sport).includes(school)) return null
  const def = GIFT_KINDS[kind]
  const cost = def.deductible ? Math.round(amount * (1 - LEAGUE_DEDUCTION)) : amount
  const named = kind === 'naming' ? `The ${s.character.lastName} ${sport === 'basketball' || sport === 'hockey' ? 'Arena' : sport === 'football' ? 'Football Center' : 'Field House'}` : undefined
  const lift = Math.min(12, Math.round(Math.log10(amount / 50_000) * 3))
  return {
    text:
      kind === 'naming'
        ? `You gave ${fmtMoney(amount)} to ${school}'s ${ATH_NAMES[sport].toLowerCase()} program. ${named} opens next year.`
        : kind === 'nil'
          ? `You put ${fmtMoney(amount)} into ${school}'s NIL collective. The roster just got a lot better paid.`
          : `You gave ${fmtMoney(amount)} to ${school}'s ${ATH_NAMES[sport].toLowerCase()} program.${def.deductible ? ' Part of it comes back as a tax deduction.' : ''}`,
    tone: 'good',
    money: -cost,
    apply: (g) => {
      const gv = ensure(g).giving
      gv.gifts = [...(gv.gifts ?? []), { school, sport, kind, amount, age: g.character.age, name: named }]
      g.givenTotal = (g.givenTotal ?? 0) + amount
      g.renown.image = clamp(g.renown.image + Math.min(4, Math.round(Math.log10(amount / 100_000)) + 1))
      if (kind === 'naming') g.renown.fame = clamp(g.renown.fame + 1)
      // Your own kid's program gets better.
      for (const k of ensure(g).kids) {
        if (k.sport !== sport) continue
        if (k.stage === 'playing' && k.y.school?.name === school) k.y.school.strength = Math.min(95, k.y.school.strength + lift)
        if (k.stage === 'college' && k.y.college?.name === school) {
          k.y.college.strength = Math.min(97, k.y.college.strength + lift)
          if (kind === 'nil') k.y.nil = (k.y.nil ?? 0) + Math.round(amount * 0.08)
        }
      }
    },
  }
}

// ---------- The year ----------

/** Runs your clubs, academies and league. Returns the programs' profit (or loss) and the league's cost after the deduction. */
export function programsTick(s: GameState, rng: Rng): { programs: number; league: number } {
  const y = s.youth
  if (!y) return { programs: 0, league: 0 }
  let programs = 0
  for (const p of programsOf(s)) programs += programYear(s, rng, p)
  if (y.giving.clubs.length) kidsInPrograms(s, rng)
  if (y.giving.clubs.length) s.renown.image = clamp(s.renown.image + 1)
  const l = leagueOf(s)
  const league = l ? Math.round(leagueYear(s, rng, l) * (1 - LEAGUE_DEDUCTION)) : 0
  y.giving.boost = undefined
  return { programs, league }
}

// ---------- Actions ----------

export type ProgramAction =
  | { type: 'pg_found'; sport: AthSport; name: string }
  | { type: 'pg_set'; id: string; coaches?: number; tuition?: TuitionLevel; scholarships?: number; favor?: boolean }
  | { type: 'pg_facility'; id: string; level: number }
  | { type: 'pg_upgrade'; id: string }
  | { type: 'pg_close'; id: string }
  | { type: 'lg_found'; name: string; sports: AthSport[] }
  | { type: 'lg_set'; sport?: AthSport; on?: boolean; scholarships?: boolean; camps?: boolean; partner?: string | null }
  | { type: 'lg_fields'; level: number }
  | { type: 'lg_close' }
  | { type: 'ev_host'; kind: EventKind }
  | { type: 'pg_gift'; school: string; sport: AthSport; kind: GiftKind; amount: number }

export const PROGRAM_TYPES = ['pg_found', 'pg_set', 'pg_facility', 'pg_upgrade', 'pg_close', 'lg_found', 'lg_set', 'lg_fields', 'lg_close', 'ev_host', 'pg_gift']

export function programAction(s: GameState, rng: Rng, a: ProgramAction): Outcome | null {
  switch (a.type) {
    case 'pg_found':
      return foundProgram(s, rng, a.sport, a.name)
    case 'pg_set':
      return setProgram(s, a.id, a)
    case 'pg_facility':
      return asBuild(buildFacility(s, a.id, a.level), 'Youth sports facility')
    case 'pg_upgrade':
      return asBuild(upgradeProgram(s, a.id), 'Academy campus')
    case 'pg_close':
      return closeProgram(s, a.id)
    case 'lg_found':
      return foundLeague(s, a.name, a.sports)
    case 'lg_set':
      return setLeague2(s, a)
    case 'lg_fields':
      return asBuild(buildLeagueFields(s, a.level), 'Community league fields')
    case 'lg_close':
      return closeLeague(s)
    case 'ev_host':
      return hostEvent(s, a.kind)
    case 'pg_gift':
      return giveGift(s, a.school, a.sport, a.kind, a.amount)
  }
}

import { MAJORS } from './pro'
import { F1_GRID, worldOf } from './f1'
import type { Rng } from './rng'
import { WORLD, worldRng } from './rng'
import { LEAGUES, REAL_BY_ID, REAL_TEAMS, sportsOf, yearOf, type Sport } from './sports'
import type { GameState } from './types'
import { finishText, playPostseason, slotOf, type Entrant, type UsSport } from './postseason'
import { REAL_CHAMPS, REAL_OPEN, REAL_WOMEN, knockout, newStyle, playGame, playMatch, ratingsOf, roundRobin, skillFor, type ChessStyle } from './chess'
import { addLog, clamp } from './util'
import { leagueYear, type LeagueBook } from './leaguestats'
import { chessListYear, listRows, myRatings, newChessList, viewRows, type ChessList, type ChessRecords } from './chessworld'
import { chessWorldEvents } from './chessevents'
import { proRecord, proYearEnd, proYearStart, type ProLeague } from './proleague'
import { collegeYear, type CollegeSport, type CSport } from './college'

// The sports world keeps going whether you're in it or not: every real league plays a season each year,
// with standings, a champion and promotion and relegation in English soccer, and the individual sports
// crown their own champions (Grand Slams, golf majors, boxing and UFC belts, the chess world title, F1).
// Your own teams and your own pro career slot into the same results.

export type LeagueKey = 'football' | 'basketball' | 'baseball' | 'hockey' | 'soccer1' | 'soccer2' | 'soccer3'
export type TourKey = 'atp' | 'wta' | 'pga' | 'lpga' | 'boxing' | 'ufc' | 'chess' | 'chess_w' | 'f1'

export const LEAGUE_KEYS: LeagueKey[] = ['football', 'basketball', 'baseball', 'hockey', 'soccer1', 'soccer2', 'soccer3']
const SPORT_OF: Record<LeagueKey, [Sport, number]> = {
  football: ['football', 1],
  basketball: ['basketball', 1],
  baseball: ['baseball', 1],
  hockey: ['hockey', 1],
  soccer1: ['soccer', 1],
  soccer2: ['soccer', 2],
  soccer3: ['soccer', 3],
}
const FINAL: Record<string, string> = { football: 'Super Bowl', basketball: 'NBA Finals', baseball: 'World Series', hockey: 'Stanley Cup Final' }
export const finalName = (k: LeagueKey) => FINAL[k]

export const TOURS: Record<TourKey, { name: string; sport: string; events: string[]; women?: boolean; blurb: string }> = {
  atp: { name: "Men's tennis (ATP)", sport: 'tennis', events: MAJORS.tennis, blurb: 'Four Grand Slams a year. The ranking follows a year of results.' },
  wta: { name: "Women's tennis (WTA)", sport: 'tennis', events: MAJORS.tennis, women: true, blurb: 'Four Grand Slams a year. The ranking follows a year of results.' },
  pga: { name: "Men's golf", sport: 'golf', events: MAJORS.golf, blurb: 'The four majors. Winners come from deeper in the field than in tennis.' },
  lpga: {
    name: "Women's golf (LPGA)",
    sport: 'golf',
    events: ['Chevron Championship', "KPMG Women's PGA", "U.S. Women's Open", 'Evian Championship', "AIG Women's Open"],
    women: true,
    blurb: 'Five majors a year.',
  },
  boxing: { name: 'Heavyweight boxing', sport: 'boxing', events: MAJORS.boxing, blurb: 'Four sanctioning bodies, four belts. Hold all four and you are undisputed.' },
  ufc: {
    name: 'UFC',
    sport: 'mma',
    events: ['Heavyweight', 'Light heavyweight', 'Middleweight', 'Welterweight', 'Lightweight', 'Featherweight', "Women's bantamweight", "Women's strawweight"],
    blurb: 'A champion in each weight class, defending against the top contenders.',
  },
  chess: {
    name: 'Chess',
    sport: 'chess',
    events: ['Tata Steel Masters', 'Norway Chess', 'Sinquefield Cup', 'FIDE World Cup', 'Candidates Tournament', 'World Championship', 'World Rapid Championship', 'World Blitz Championship'],
    blurb: 'The elite tournaments every year, decided game by game from real Elo ratings. The World Cup runs in odd years; in even years the eight-player Candidates picks a challenger who plays the champion in a 14-game match. Rapid and blitz have their own ratings and world titles.',
  },
  chess_w: {
    name: "Women's chess",
    sport: 'chess',
    events: ['Cairns Cup', "Women's Grand Prix", "Women's Candidates", "Women's World Championship", "Women's World Rapid", "Women's World Blitz"],
    women: true,
    blurb: "The women's circuit, with the Candidates and the title match in even years.",
  },
  f1: { name: 'Formula 1', sport: 'f1', events: ['World Drivers’ Championship', 'World Constructors’ Championship'], blurb: 'The best car usually wins it, with the best driver in it.' },
}
export const TOUR_KEYS = Object.keys(TOURS) as TourKey[]

export interface WPlayer {
  name: string
  /** Same 0-100 scale as your own skill. */
  rating: number
  age: number
  titles: number
  /** F1: the team they drive for, and this season's points and wins. */
  team?: string
  points?: number
  wins?: number
  /** Boxing and UFC: belts or divisions held. */
  belts?: string[]
  /** Chess: rapid and blitz ratings against classical. */
  style?: ChessStyle
  you?: boolean
}
export interface LeagueRow {
  name: string
  id?: string
  w?: number
  l?: number
  pts?: number
  playoffs?: boolean
  yours?: boolean
  /** US leagues: conference, division, playoff seed and how far the team went. */
  conf?: string
  div?: string
  seed?: number | string
  went?: string
}
export interface LeagueYear {
  year: number
  table: LeagueRow[]
  champion: string
  runnerUp: string
  promoted?: string[]
  relegated?: string[]
  /** US leagues: every playoff round's results. */
  rounds?: { name: string; games: string[] }[]
}
export interface EventResult {
  event: string
  winner: string
  runnerUp?: string
  /** Final score, winning total or points. */
  detail?: string
  you?: boolean
  /** How far you got, if you played. */
  yours?: string
}
/** The world title match, decided every two years. */
const TITLE: Partial<Record<TourKey, string>> = { chess: 'World Championship', chess_w: "Women's World Championship" }
const EVEN_ONLY = new Set(['Candidates Tournament', 'World Championship', "Women's Candidates", "Women's World Championship"])
const ODD_ONLY = new Set(['FIDE World Cup'])

export interface Honor {
  year: number
  champion: string
  runnerUp?: string
  you?: boolean
}
export interface SportsWorld {
  year: number
  strength: Record<string, number>
  division: Record<string, number>
  leagues: Partial<Record<LeagueKey, LeagueYear>>
  /** Past champions, newest first, per league key or `${tour}:${event}`. */
  history: Record<string, Honor[]>
  tours: Record<TourKey, WPlayer[]>
  /** League titles won while you've been watching, per league and club. */
  titles?: Record<string, Record<string, number>>
  /** This year's winners per tour event. */
  results: Partial<Record<TourKey, EventResult[]>>
  /** Chess pools hold the real top players (older saves had made-up names). */
  chessReal?: boolean
  /** Per league: star players, awards and the record book. */
  books?: Partial<Record<LeagueKey, LeagueBook>>
  /** The FIDE-style list: about 1,700 players with ratings every year. */
  chessList?: ChessList
  /** Who has already qualified for the next Candidates (World Cup top three), per chess tour. */
  chessQual?: Partial<Record<'chess' | 'chess_w', string[]>>
  /** Chess record book: youngest grandmasters and peak ratings seen in your world. */
  chessRec?: ChessRecords
  /** Full rosters for every pro league, by sport (English soccer is one pool across its three divisions). */
  pro?: Partial<Record<Sport, ProLeague>>
  /** College programs, high school prospects and recruiting, by sport. */
  college?: Partial<Record<CSport, CollegeSport>>
}

/** Real recent F1 champions: drivers, then constructors. */
const PAST_F1: Record<string, [number, string, string?][]> = {
  'World Drivers’ Championship': [
    [2025, 'Lando Norris', 'Max Verstappen'],
    [2024, 'Max Verstappen', 'Lando Norris'],
    [2023, 'Max Verstappen', 'Sergio Pérez'],
    [2022, 'Max Verstappen', 'Charles Leclerc'],
    [2021, 'Max Verstappen', 'Lewis Hamilton'],
    [2020, 'Lewis Hamilton', 'Valtteri Bottas'],
    [2019, 'Lewis Hamilton', 'Valtteri Bottas'],
    [2018, 'Lewis Hamilton', 'Sebastian Vettel'],
    [2017, 'Lewis Hamilton', 'Sebastian Vettel'],
    [2016, 'Nico Rosberg', 'Lewis Hamilton'],
  ],
  'World Constructors’ Championship': [
    [2025, 'McLaren', 'Mercedes'],
    [2024, 'McLaren', 'Ferrari'],
    [2023, 'Red Bull Racing', 'Mercedes'],
    [2022, 'Red Bull Racing', 'Ferrari'],
    [2021, 'Mercedes', 'Red Bull Racing'],
    [2020, 'Mercedes', 'Red Bull Racing'],
    [2019, 'Mercedes', 'Ferrari'],
    [2018, 'Mercedes', 'Ferrari'],
    [2017, 'Mercedes', 'Ferrari'],
    [2016, 'Mercedes', 'Red Bull Racing'],
  ],
}

/** F1 past champions for one title: the real ones before the game began, then the game's own. */
export function f1Honors(w: SportsWorld, event: string, year: number): Honor[] {
  const own = w.history[`f1:${event}`] ?? []
  const first = own.length ? Math.min(...own.map((h) => h.year)) : year
  const real = (PAST_F1[event] ?? []).filter(([y]) => y < first && y < year).map(([y, champion, runnerUp]) => ({ year: y, champion, runnerUp }))
  return [...own, ...real]
}

// Real recent champions, so the history isn't empty on day one.
const PAST: Record<LeagueKey, [number, string][]> = {
  football: [
    [2025, 'Philadelphia Eagles'],
    [2024, 'Kansas City Chiefs'],
    [2023, 'Kansas City Chiefs'],
  ],
  basketball: [
    [2025, 'Oklahoma City Thunder'],
    [2024, 'Boston Celtics'],
    [2023, 'Denver Nuggets'],
  ],
  baseball: [
    [2025, 'Los Angeles Dodgers'],
    [2024, 'Los Angeles Dodgers'],
    [2023, 'Texas Rangers'],
  ],
  hockey: [
    [2025, 'Florida Panthers'],
    [2024, 'Florida Panthers'],
    [2023, 'Vegas Golden Knights'],
  ],
  soccer1: [
    [2025, 'Liverpool'],
    [2024, 'Manchester City'],
    [2023, 'Manchester City'],
  ],
  soccer2: [
    [2025, 'Leeds United'],
    [2024, 'Leicester City'],
    [2023, 'Burnley'],
  ],
  soccer3: [
    [2025, 'Birmingham City'],
    [2024, 'Portsmouth'],
    [2023, 'Plymouth Argyle'],
  ],
}

const MEN = [
  'Luca',
  'Mateo',
  'Jannik',
  'Carlos',
  'Alexei',
  'Daniil',
  'Hugo',
  'Arthur',
  'Tomás',
  'Kenji',
  'Ravi',
  'Elias',
  'Marcus',
  'Jalen',
  'Andrés',
  'Noah',
  'Viktor',
  'Felix',
  'Rafael',
  'Ivan',
  'Omar',
  'Tyson',
  'Dmitri',
  'Ben',
  'Sami',
  'Wei',
  'Arjun',
  'Magnus',
  'Hikaru',
  'Gukesh',
]
const WOMEN = [
  'Aryna',
  'Iga',
  'Coco',
  'Elena',
  'Mira',
  'Sofia',
  'Naomi',
  'Lena',
  'Yuki',
  'Amara',
  'Chloe',
  'Nelly',
  'Lydia',
  'Jin',
  'Hana',
  'Priya',
  'Zara',
  'Maya',
  'Anya',
  'Leila',
  'Ju',
  'Valentina',
  'Kateryna',
  'Ines',
]
const LAST = [
  'Moreau',
  'Novak',
  'Rossi',
  'Petrov',
  'Silva',
  'Tanaka',
  'Kowalski',
  'Hansen',
  'Okafor',
  'Duarte',
  'Lindqvist',
  'Mendes',
  'Varga',
  'Kim',
  'Bauer',
  'Castillo',
  'Ivanova',
  'Nakamura',
  'Fischer',
  'Haddad',
  'Brennan',
  'Sato',
  'Lopez',
  'Andersen',
  'Reyes',
  'Chen',
  'Volkov',
  'Mehta',
  'Ortiz',
  'Kaur',
  'Dubois',
  'Walsh',
  'Romero',
  'Larsen',
  'Adeyemi',
  'Park',
  'Sorensen',
  'Ferreira',
]
const nameFor = (rng: Rng, women?: boolean) => `${rng.pick(women ? WOMEN : MEN)} ${rng.pick(LAST)}`

/**
 * Where each club naturally sits: richer clubs tend to be better. English soccer is one ladder across
 * all three divisions, so a promoted club is usually among the weakest in its new league.
 */
const bySport: Partial<Record<Sport, typeof REAL_TEAMS>> = {}
let baseCache: Record<string, number> | undefined
const baseOf = (id: string) => (baseCache ??= bases())[id]
function bases() {
  const out: Record<string, number> = {}
  for (const sport of ['football', 'basketball', 'baseball', 'hockey', 'soccer'] as Sport[]) {
    const list = REAL_TEAMS.filter((t) => t.sport === sport)
    list.forEach((t, i) => (out[t.id] = sport === 'soccer' ? 35 + 60 * (1 - i / list.length) : 55 + 20 * (1 - i / list.length)))
  }
  return out
}

const POOL = 16
const newPlayer = (rng: Rng, women: boolean | undefined, top: boolean): WPlayer => ({
  name: nameFor(rng, women),
  rating: top ? rng.int(80, 96) : rng.int(74, 84),
  age: top ? rng.int(21, 33) : rng.int(18, 22),
  titles: top ? rng.int(0, 4) : 0,
})

export const sportsWorldOf = (s: GameState) => s.sportsWorld

const PRO_SPORTS: Sport[] = ['football', 'basketball', 'baseball', 'hockey', 'soccer']

function create(s: GameState, rng: Rng): SportsWorld {
  const strength: Record<string, number> = {}
  const division: Record<string, number> = {}
  for (const t of REAL_TEAMS) {
    strength[t.id] = Math.round(baseOf(t.id) + rng.int(-8, 8))
    if (t.sport === 'soccer') division[t.id] = t.division
  }
  const history: Record<string, Honor[]> = {}
  for (const k of LEAGUE_KEYS) history[k] = PAST[k].filter(([year]) => year < yearOf(s) && year > yearOf(s) - 10).map(([year, champion]) => ({ year, champion }))
  const tours = {} as Record<TourKey, WPlayer[]>
  for (const k of TOUR_KEYS) {
    const T = TOURS[k]
    const pool = k === 'chess' || k === 'chess_w' ? chessPool(s, rng, k === 'chess_w') : Array.from({ length: k === 'f1' ? F1_GRID.length * 2 : POOL }, () => newPlayer(rng, T.women, true))
    tours[k] = pool
    if (k === 'boxing') pool.slice(0, 4).forEach((p, i) => (p.belts = [T.events[i]]))
    if (k === 'ufc') T.events.forEach((e) => (history[`ufc:${e}`] = [{ year: yearOf(s) - 1, champion: nameFor(rng, e.startsWith('Women')) }]))
    if (k === 'chess' || k === 'chess_w') history[`${k}:${TITLE[k]}`] = [{ year: yearOf(s) - 1, champion: chessChamp(pool, k === 'chess_w') }]
  }
  return { year: 0, strength, division, leagues: {}, history, tours, results: {}, chessReal: true }
}

/** The real top of the FIDE list in the game's year (players who'd be too old drop out), filled with rising GMs. */
function chessPool(s: GameState, rng: Rng, women: boolean): WPlayer[] {
  const y = yearOf(s)
  const pool: WPlayer[] = (women ? REAL_WOMEN : REAL_OPEN)
    .filter(([, born]) => y - born >= 14 && y - born <= 50)
    .map(([name, born, c, r, b]) => ({ name, age: y - born, rating: skillFor(c), titles: 0, style: { rapid: r - c, blitz: b - c } }))
  while (pool.length < POOL) pool.push(chessNewcomer(rng, women))
  return pool
}
const chessNewcomer = (rng: Rng, women: boolean | undefined): WPlayer => ({
  name: nameFor(rng, women),
  // A young grandmaster breaking through: about 2600-2680 (women 2450-2520).
  rating: women ? rng.float(83, 86) : rng.float(89, 92),
  age: rng.int(17, 22),
  titles: 0,
  style: newStyle(() => rng.next()),
})
function chessChamp(pool: WPlayer[], women: boolean) {
  const real = women ? REAL_CHAMPS.women : REAL_CHAMPS.open
  return pool.some((p) => p.name === real) ? real : [...pool].sort((a, b) => b.rating - a.rating)[0].name
}

const weighted = <T>(rng: Rng, items: T[], w: (x: T) => number): T | undefined => {
  const ws = items.map((x) => Math.max(0.0001, w(x)))
  let r = rng.next() * ws.reduce((a, b) => a + b, 0)
  for (let i = 0; i < items.length; i++) if ((r -= ws[i]) <= 0) return items[i]
  return items[items.length - 1]
}
const record = (w: SportsWorld, key: string, h: Honor) => {
  const list = (w.history[key] ??= [])
  if (list[0]?.year === h.year) list[0] = h
  else list.unshift(h)
  // Every champion since the game began is kept.
  if (!key.includes(':')) {
    const c = ((w.titles ??= {})[key] ??= {})
    c[h.champion] = (c[h.champion] ?? 0) + 1
  }
}

/** A copy of everything the year changes; past champions never change, so they're shared. */
const copy = (w: SportsWorld): SportsWorld => ({
  ...w,
  strength: { ...w.strength },
  division: { ...w.division },
  leagues: { ...w.leagues },
  history: Object.fromEntries(Object.entries(w.history).map(([k, v]) => [k, v.slice()])),
  tours: Object.fromEntries(Object.entries(w.tours).map(([k, v]) => [k, v.map((p) => ({ ...p, belts: p.belts?.slice() }))])) as SportsWorld['tours'],
  titles: Object.fromEntries(Object.entries(w.titles ?? {}).map(([k, v]) => [k, { ...v }])),
  results: { ...w.results },
  books: w.books ? { ...w.books } : undefined,
  pro: w.pro ? { ...w.pro } : undefined,
  college: w.college ? { ...w.college } : undefined,
})

/** Each year, after your own teams and your own career have played: everyone else plays too. */
export function sportsWorldTick(s: GameState) {
  const y = yearOf(s)
  const rng = worldRng(s, WORLD.sportsworld)
  if (s.sportsWorld?.year === y) return
  // Copy on write: game states share the sports world until it changes.
  const w = (s.sportsWorld = s.sportsWorld ? copy(s.sportsWorld) : create(s, rng))
  w.year = y
  // Squads change: teams drift back toward their natural level, with some luck either way.
  for (const t of REAL_TEAMS) w.strength[t.id] = Math.round(Math.min(97, Math.max(25, w.strength[t.id] + (baseOf(t.id) - w.strength[t.id]) * 0.2 + rng.int(-7, 7))))
  // Full rosters: your moves reach the league, teams sign free agents, and rosters set each team's strength.
  for (const sport of PRO_SPORTS) proYearStart(s, w, sport, rng, baseOf)
  for (const k of ['football', 'basketball', 'baseball', 'hockey'] as const) usSeason(s, w, rng, k)
  soccerSeasons(s, w, rng)
  // College seasons and signing day, then the pro drafts pick from them.
  if (w.pro) collegeYear(s, w, rng)
  for (const sport of PRO_SPORTS) proYearEnd(s, w, sport, rng)
  const prevList = w.chessList
  w.chessList = w.chessList ? chessListYear(w.chessList, y, rng) : newChessList(y, rng)
  chessRecords(s, w, prevList)
  for (const k of TOUR_KEYS) tourSeason(s, w, rng, k)
  chessWorldEvents(s, w, rng)
}

/** The record book: new young grandmasters and new peak ratings this year (copy on write). */
function chessRecords(s: GameState, w: SportsWorld, prev?: ChessList) {
  const prevRec = w.chessRec
  const rec: ChessRecords = { gms: prevRec?.gms.slice() ?? [], peaks: { ...(prevRec?.peaks ?? {}) } }
  const rows = listRows(w.chessList!)
  if (prev) {
    const before = new Map(listRows(prev).map((r) => [r.id, r.title]))
    for (const r of rows) if (r.title === 'GM' && r.age <= 15 && before.has(r.id) && before.get(r.id) !== 'GM') rec.gms.push({ name: r.name, age: r.age, year: w.chessList!.year })
  }
  const top = viewRows(rows, 'open').slice(0, 30).concat(viewRows(rows, 'women').slice(0, 10))
  const a = s.athlete
  const mine = a?.sport === 'chess' && a.cw ? [{ name: `${s.character.firstName} ${s.character.lastName}`, best: Math.max(a.cw.c, ...a.cw.hist.map((h) => h.c)), female: s.character.gender === 'female' }] : []
  for (const r of [...top.map((x) => ({ name: x.name, best: x.best, female: x.female })), ...mine]) {
    const cur = rec.peaks[r.name]
    if (r.best >= 2700 && (!cur || r.best > cur.r)) rec.peaks[r.name] = { r: r.best, year: w.chessList!.year, female: r.female || undefined }
  }
  // Your own grandmaster title.
  if (a?.sport === 'chess' && a.gmAge !== undefined && !rec.gms.some((g) => g.name === mine[0]?.name)) rec.gms.push({ name: `${s.character.firstName} ${s.character.lastName}`, age: a.gmAge, year: w.chessList!.year })
  for (const ks of s.youth?.kids ?? []) {
    const k = s.family.find((p) => p.id === ks.personId)
    const name = k && `${k.firstName} ${k.lastName ?? s.character.lastName}`
    if (name && ks.gmAge !== undefined && !rec.gms.some((g) => g.name === name)) rec.gms.push({ name, age: ks.gmAge, year: w.chessList!.year })
  }
  w.chessRec = rec
}

/** Your teams in a league, with this year's result. */
const mineIn = (s: GameState, sport: Sport, div: number) => sportsOf(s).teams.filter((t) => t.sport === sport && t.season && (sport !== 'soccer' || preDiv(t) === div))
const preDiv = (t: { division: number; season?: { note?: string } | null }) =>
  t.season?.note?.startsWith('promoted') ? t.division + 1 : t.season?.note?.startsWith('relegated') ? t.division - 1 : t.division

/** The real team you play for as a pro this year, with how your season went. Teams you own follow their own season instead. */
function playerTeam(s: GameState, sport: Sport) {
  const a = s.athlete
  // Read the team from the season line: a trade or new contract after the season changes a.team already.
  if (!a || a.sport !== sport) return undefined
  const last = a.proHistory?.[a.proHistory.length - 1]
  if (!last || last.age !== s.character.age) return undefined
  const real = REAL_TEAMS.find((t) => t.sport === sport && t.name === last.team)
  if (!real) return undefined
  const [w, l] = (last.record ?? '').split('-').map(Number)
  return { id: real.id, name: real.name, champ: last.finish === 'Won the championship', playoffs: !!last.record && last.finish !== 'Missed the playoffs', w, l }
}

/** How far apart good and bad teams finish: bigger means closer records. */
export const SPREAD: Record<string, number> = { football: 60, basketball: 66, baseball: 120, hockey: 88, soccer: 60 }

function usSeason(s: GameState, w: SportsWorld, rng: Rng, k: LeagueKey) {
  const [sport] = SPORT_OF[k]
  const us = k as UsSport
  const lg = LEAGUES[k]
  const mine = mineIn(s, sport, 1)
  const me = mine.some((m) => m.realId === playerTeam(s, sport)?.id) ? undefined : playerTeam(s, sport)
  const others = (bySport[sport] ??= REAL_TEAMS.filter((t) => t.sport === sport)).filter((t) => !mine.some((m) => m.realId === t.id))
  const mean = others.reduce((a, t) => a + w.strength[t.id], 0) / Math.max(1, others.length)
  const taken: Record<string, number> = {}
  const rows: Entrant[] = others.map((t) => {
    const str = w.strength[t.id]
    // Baseball and hockey records are much closer than football's: the best MLB teams win about 65%.
    const sp = SPREAD[sport]
    const pct = Math.min(0.5 + 21 / sp, Math.max(0.5 - 21 / sp, 0.5 + (str - mean) / sp + rng.float(-0.08, 0.08) * (60 / sp)))
    const wins = Math.round(lg.games * pct)
    const slot = slotOf(us, t.id)
    // The team you play for keeps the record your season gave it, and whether it got in.
    if (t.id === me?.id && Number.isFinite(me.w) && me.w + me.l === lg.games)
      return { name: t.name, id: t.id, w: me.w, l: me.l, str, ...slot, force: me.champ ? { champ: true } : me.playoffs ? { in: true, noTitle: true } : { out: true } }
    return { name: t.name, id: t.id, w: wins, l: lg.games - wins, str, ...slot }
  })
  for (const m of mine) {
    const se = m.season!
    rows.push({ name: m.name, id: m.realId ?? m.id, w: se.wins, l: se.losses, str: m.roster, ...slotOf(us, m.realId, taken), force: se.champion ? { champ: true } : se.playoffs ? { in: true, noTitle: true } : { out: true } })
  }
  const strong = (r: { str: number; w: number }) => Math.exp((r.str + (r.w / lg.games) * 20) / 7)
  const b = playPostseason(us, rows, rng, strong)
  const seed = new Map(b.seeds.map((t) => [t.id, t]))
  const exitText = (t: Entrant) => {
    const x = seed.get(t.id)
    if (!x) return finishText(us, 'out')
    return finishText(us, x.went === undefined ? 'out' : x.went)
  }
  // Your season line says how far the team really went.
  const meRow = me && rows.find((r) => r.id === me.id)
  if (meRow && s.athlete) {
    const last = s.athlete.proHistory![s.athlete.proHistory!.length - 1]
    const was = last.finish
    last.finish = exitText(meRow)
    if (s.athlete.lastSeason && was) s.athlete.lastSeason = s.athlete.lastSeason.replace(was, last.finish)
  }
  const mineIds = new Set(mine.map((m) => m.realId ?? m.id))
  const table: LeagueRow[] = [...rows]
    .sort((a, b2) => b2.w - a.w || b2.str - a.str)
    .map((r) => {
      const x = seed.get(r.id)
      return { name: r.name, id: r.id, w: r.w, l: r.l, conf: r.conf, div: r.div, playoffs: !!x && x.went !== 'playin', seed: x?.tag ?? x?.seed, went: x ? exitText(r) : undefined, yours: mineIds.has(r.id) || undefined }
    })
  const myChamp = mine.find((m) => m.season!.champion && m.name === b.champion)
  w.leagues[k] = { year: w.year, table, champion: b.champion, runnerUp: b.runnerUp, rounds: b.rounds }
  proRecord(w, sport, table)
  leagueYear(s, w, k, rng, table, b.champion)
  record(w, k, { year: w.year, champion: b.champion, runnerUp: b.runnerUp, you: !!myChamp })
}

function soccerSeasons(s: GameState, w: SportsWorld, rng: Rng) {
  const moves: { id: string; to: number }[] = []
  const groups: Record<number, string[]> = {}
  for (const id in w.division) (groups[w.division[id]] ??= []).push(id)
  for (const div of [1, 2, 3]) {
    const k = `soccer${div}` as LeagueKey
    const lg = LEAGUES[k]
    const mine = mineIn(s, 'soccer', div)
    const ids = (groups[div] ?? []).filter((id) => !mine.some((m) => m.realId === id))
    const rows: (LeagueRow & { str: number })[] = ids.map((id) => {
      const str = w.strength[id]
      return { name: REAL_BY_ID[id].name, id, str, pts: 0 }
    })
    const mean = rows.reduce((a, r) => a + r.str, 0) / Math.max(1, rows.length)
    for (const r of rows) r.pts = Math.round(lg.games * Math.min(2.5, Math.max(0.6, 1.37 + (r.str - mean) / 25 + rng.float(-0.18, 0.18))))
    rows.sort((a, b) => b.pts! - a.pts!)
    // Your clubs finish where their own season put them.
    for (const m of [...mine].sort((a, b) => a.season!.place - b.season!.place)) {
      const at = Math.min(rows.length, m.season!.place - 1)
      const above = rows[at - 1]?.pts ?? (rows[0]?.pts ?? 60) + 3
      const below = rows[at]?.pts ?? above - 3
      rows.splice(at, 0, { name: m.name, id: m.realId, pts: Math.round((above + below) / 2), yours: true, str: m.roster })
    }
    // The club you play for: a title puts it top, and it never wins a title it didn't win.
    const me = div === 1 && !mine.length ? playerTeam(s, 'soccer') : undefined
    const at = me ? rows.findIndex((r) => r.id === me.id) : -1
    if (me && at >= 0) {
      if (me.champ && at > 0) {
        const [row] = rows.splice(at, 1)
        row.pts = (rows[0]?.pts ?? 0) + rng.int(1, 6)
        rows.unshift(row)
      } else if (!me.champ && at === 0 && rows[1]) {
        rows[0].pts = rows[1].pts! - rng.int(0, 3)
        rows.splice(1, 0, rows.shift()!)
      }
    }
    const n = rows.length
    const promoted = div > 1 ? rows.slice(0, 3) : []
    const relegated = div < 3 ? rows.slice(n - 3) : []
    for (const r of promoted) if (r.id && !r.yours) moves.push({ id: r.id, to: div - 1 })
    for (const r of relegated) if (r.id && !r.yours) moves.push({ id: r.id, to: div + 1 })
    for (const r of rows.slice(0, div === 1 ? 4 : 6)) r.playoffs = true
    const champion = rows[0].name
    proRecord(w, 'soccer', rows, div)
    leagueYear(s, w, k, rng, rows, champion)
    w.leagues[k] = { year: w.year, table: rows.map(dropStr), champion, runnerUp: rows[1]?.name ?? '', promoted: promoted.map((r) => r.name), relegated: relegated.map((r) => r.name) }
    record(w, k, { year: w.year, champion, runnerUp: rows[1]?.name, you: !!rows[0].yours })
  }
  for (const m of moves) w.division[m.id] = m.to
  // Your own real clubs: the world follows where your season sent them.
  for (const t of sportsOf(s).teams) if (t.sport === 'soccer' && t.realId && w.division[t.realId] !== undefined) w.division[t.realId] = t.division
}

/** Your own pro career, if it's in this tour. */
function youIn(s: GameState, k: TourKey) {
  const a = s.athlete
  // Chess events are open to anyone strong enough: students and amateurs qualify by rating like pros do.
  const chessOk = a?.sport === 'chess' && !!a.cw && a.stage !== 'retired'
  if (!a || a.sport !== TOURS[k].sport || (a.stage !== 'pro' && !chessOk && !(a.sport === 'f1' && a.series === 'F1'))) return undefined
  if (a.sport === 'f1' && a.series !== 'F1') return undefined
  const woman = s.character.gender === 'female'
  // Women's tours are for women; the open chess title, boxing, UFC and F1 take anyone.
  if (TOURS[k].women) return woman ? a : undefined
  if ((k === 'atp' || k === 'pga') && woman) return undefined
  return a
}

function tourSeason(s: GameState, w: SportsWorld, rng: Rng, k: TourKey) {
  const T = TOURS[k]
  const pool = (w.tours[k] ??= Array.from({ length: k === 'f1' ? F1_GRID.length * 2 : POOL }, () => newPlayer(rng, T.women, true)))
  if (k === 'chess' || k === 'chess_w') return chessSeason(s, w, rng, k, pool)
  // A year older: the young improve, the old fade, and some retire.
  for (const p of pool) {
    p.age += 1
    p.rating = Math.round(Math.min(97, Math.max(60, p.rating + (p.age < 25 ? rng.int(-1, 3) : p.age > 31 ? -rng.int(1, 4) : rng.int(-2, 2)))))
  }
  const leaving = pool.filter((p) => p.age > (T.sport === 'golf' ? 42 : 36) || p.rating < 72)
  for (const p of leaving) pool.splice(pool.indexOf(p), 1, newPlayer(rng, T.women, false))
  const a = youIn(s, k)
  const me = a ? `${s.character.firstName} ${s.character.lastName}` : undefined
  const form = (p: WPlayer) => p.rating + rng.float(-4, 4)
  const ranked = pool.map((p) => ({ p, f: form(p) })).sort((x, y) => y.f - x.f)
  const results: EventResult[] = []
  const win = (event: string, pick: () => WPlayer | undefined, youWon: boolean, extra: Partial<EventResult> = {}) => {
    if (youWon && me) {
      results.push({ event, winner: me, you: true, ...extra, yours: 'Won' })
      record(w, `${k}:${event}`, { year: w.year, champion: me, runnerUp: extra.runnerUp, you: true })
      return
    }
    const p = pick()
    if (!p) return
    p.titles += 1
    results.push({ event, winner: p.name, ...extra })
    record(w, `${k}:${event}`, { year: w.year, champion: p.name, runnerUp: extra.runnerUp })
  }
  const last = a?.lastSeason ?? ''
  if (k === 'atp' || k === 'wta' || k === 'pga' || k === 'lpga') {
    // Tennis has a few dominant players; golf majors are won from deep in the field.
    const tennis = T.sport === 'tennis'
    const steep = tennis ? 3 : 4.5
    for (const e of T.events) {
      const field = ranked.slice(0, tennis ? 10 : 16)
      const champ = weighted(rng, field, (x) => Math.exp((x.f - 85) / steep))!.p
      const second = weighted(
        rng,
        field.filter((x) => x.p !== champ),
        (x) => Math.exp((x.f - 85) / steep),
      )!.p
      const youWon = last.includes(e)
      // Where you finished, from your ranking and a bit of luck.
      let yours: string | undefined
      let runnerUp = second.name
      if (a && me && !youWon) {
        const r = Math.max(1, (a.rank ?? 99) + rng.int(-6, 6))
        if (tennis) {
          const round = r <= 2 ? 6 : r <= 4 ? 5 : r <= 8 ? 4 : r <= 16 ? 3 : r <= 32 ? 2 : r <= 64 ? 1 : 0
          yours = ['First round', 'Second round', 'Third round', 'Round of 16', 'Quarterfinal', 'Semifinal', 'Final'][Math.min(6, Math.max(0, round - rng.int(0, 1)))]
          if (yours === 'Final') runnerUp = me
        } else {
          const pos = Math.max(2, Math.round(r * rng.float(0.6, 1.4)))
          yours = pos > 70 ? 'Missed the cut' : `${pos <= 10 && rng.chance(0.4) ? 'T' : ''}${pos}`
          if (pos === 2) runnerUp = me
        }
      }
      const detail = tennis ? tennisScore(rng, T.women || k === 'wta') : golfScore(rng)
      win(e, () => champ, youWon, { runnerUp: youWon ? second.name : runnerUp, detail, ...(yours ? { yours } : {}) })
    }
  } else if (k === 'boxing') {
    for (const belt of T.events) {
      const holder = pool.find((p) => p.belts?.includes(belt))
      if (a?.belts?.includes(belt)) {
        if (holder) holder.belts = holder.belts!.filter((b) => b !== belt)
        win(belt, () => undefined, true)
        continue
      }
      const challenger = weighted(rng, ranked.filter((x) => x.p !== holder).slice(0, 5), (x) => Math.exp((x.p.rating - 85) / 4))!.p
      const keeps = holder && rng.chance(0.5 + (holder.rating - challenger.rating) / 30)
      const winner = keeps ? holder! : challenger
      if (holder && !keeps) holder.belts = holder.belts!.filter((b) => b !== belt)
      if (!(winner.belts ??= []).includes(belt)) winner.belts.push(belt)
      win(belt, () => winner, false)
    }
  } else if (k === 'ufc') {
    const youBelt = !!a?.belts?.length
    T.events.forEach((div, i) => {
      const prev = w.history[`ufc:${div}`]?.[0]?.champion
      const yours = youBelt && i === (s.character.gender === 'female' ? 6 : 2)
      if (yours) return win(div, () => undefined, true)
      const defends = prev && prev !== me && rng.chance(0.55)
      // Each division has its own fighters; only the champion's name is kept.
      win(div, () => (defends ? { name: prev!, rating: 90, age: 30, titles: 0 } : { name: nameFor(rng, div.startsWith('Women')), rating: 90, age: 28, titles: 0 }), false)
    })
  } else if (k === 'f1') {
    // The real season: the Drivers' Championship from the race-by-race standings.
    const fw = worldOf(s)
    const top = fw.driverStandings?.[0]
    if (top) {
      results.push({ event: T.events[0], winner: `${top.name} (${top.team})`, runnerUp: fw.driverStandings![1]?.name, detail: `${top.points} pts`, you: top.you })
      record(w, `${k}:${T.events[0]}`, { year: w.year, champion: top.name, runnerUp: fw.driverStandings![1]?.name, you: top.you })
    }
    // The Constructors' Championship: the teams' points, drivers' scores added together.
    const team = [...(fw.standings ?? [])].sort((x, y) => y.points - x.points)
    if (team[0]) {
      results.push({ event: T.events[1], winner: team[0].name, runnerUp: team[1]?.name, detail: `${team[0].points} pts`, you: team[0].you })
      record(w, `${k}:${T.events[1]}`, { year: w.year, champion: team[0].name, runnerUp: team[1]?.name, you: team[0].you })
    }
  }
  w.results[k] = results
}

function tennisScore(rng: Rng, women: boolean) {
  const sets = women ? 2 + (rng.chance(0.3) ? 1 : 0) : 3 + rng.int(0, 2)
  const lose = women ? sets - 2 : sets - 3
  const order = [...Array.from({ length: lose }, () => false), ...Array.from({ length: sets - lose - 1 }, () => true)]
  for (let i = order.length - 1; i > 0; i--) {
    const j = rng.int(0, i)
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  // The winner always takes the last set.
  order.push(true)
  return order.map((won) => (won ? rng.pick(['6-4', '6-3', '7-5', '7-6', '6-2', '6-1']) : rng.pick(['4-6', '3-6', '5-7', '6-7', '2-6']))).join(' ')
}
function golfScore(rng: Rng) {
  const under = rng.int(5, 18)
  const by = rng.chance(0.12) ? 0 : rng.int(1, 5)
  return `-${under}, ${by ? `by ${by} shot${by > 1 ? 's' : ''}` : 'in a playoff'}`
}

/** The top of the rankings, with you in your spot if you're there. */
export function rankings(s: GameState, k: TourKey, n = 10): (WPlayer & { rank: number; elo?: number; rapid?: number; blitz?: number })[] {
  const w = s.sportsWorld
  if (!w) return []
  if (k === 'f1' && s.f1World?.driverStandings) {
    const hist = w.history[`f1:${TOURS.f1.events[0]}`] ?? []
    return s.f1World.driverStandings.slice(0, n).map((d, i) => ({
      name: d.name,
      team: d.team,
      rating: 0,
      age: 0,
      titles: hist.filter((h) => h.champion === d.name).length,
      points: d.points,
      wins: d.wins,
      you: d.you,
      rank: i + 1,
    }))
  }
  const list: WPlayer[] = [...(w.tours[k] ?? [])].sort((a, b) => b.rating - a.rating)
  const a = youIn(s, k)
  if (a && (k === 'chess' || k === 'chess_w')) {
    // Chess: you slot in by rating against the real list.
    const sk = a.cw ? skillFor(a.cw.c) : a.skill
    const at = list.findIndex((p) => p.rating < sk)
    if (at >= 0 && at < n) list.splice(at, 0, { name: `${s.character.firstName} ${s.character.lastName}`, rating: sk, age: s.character.age, titles: a.titles, you: true })
  } else if (a?.rank && a.rank <= n)
    list.splice(a.rank - 1, 0, { name: `${s.character.firstName} ${s.character.lastName}`, rating: a.skill, age: s.character.age, titles: a.titles, you: true, belts: a.belts })
  const chess = k === 'chess' || k === 'chess_w'
  return list.slice(0, n).map((p, i) => {
    const r = chess ? (p.you && a?.cw ? myRatings(a.cw) : ratingsOf(p.rating, p.you ? a?.chess : p.style)) : undefined
    return { ...p, rank: i + 1, elo: r?.classical, rapid: r?.rapid, blitz: r?.blitz }
  })
}

/** How many titles each club has in the history the game knows. */
export function titleCounts(w: SportsWorld, key: string) {
  return Object.entries(w.titles?.[key] ?? {}).sort((a, b) => b[1] - a[1])
}

/** A table row without its hidden strength. */
function dropStr<T extends { str?: unknown }>(r: T): Omit<T, 'str'> {
  const x = { ...r }
  delete x.str
  return x
}

/**
 * The chess year, game by game from real Elo ratings: the classical round robins, the World Cup knockout
 * (odd years), the Candidates and a 14-game title match (even years), and the rapid and blitz world titles.
 */
function chessSeason(s: GameState, w: SportsWorld, rng: Rng, k: 'chess' | 'chess_w', pool: WPlayer[]) {
  const T = TOURS[k]
  const women = k === 'chess_w'
  const rand = () => rng.next()
  if (!w.chessReal && !w.chessList) {
    // Older saves had made-up players: bring in the real ones once.
    w.history[`${k}:${TITLE[k]}`] = [{ year: w.year - 1, champion: chessChamp(chessPool(s, rng, women), women) }]
  }
  void rand
  // The elite: the top 40 of the world list (the women's list for the women's events), with event wins carried over.
  const rows = viewRows(listRows(w.chessList!), women ? 'women' : 'open').slice(0, 40)
  const wins = new Map(pool.map((p) => [p.name, p.titles]))
  pool.splice(
    0,
    pool.length,
    ...rows.map((r) => ({ name: r.name, age: r.age, rating: skillFor(r.classical), titles: wins.get(r.name) ?? 0, style: { rapid: r.rapid - r.classical, blitz: r.blitz - r.classical } })),
  )
  const a = youIn(s, k)
  const me = a ? `${s.character.firstName} ${s.character.lastName}` : undefined
  const mine = a ? (a.cw ? myRatings(a.cw) : ratingsOf(a.skill, a.chess)) : undefined
  type E = { name: string; rating: number; rapid: number; blitz: number; p?: WPlayer; you?: boolean }
  const all: E[] = rows.map((r, i) => ({ name: r.name, rating: r.classical, rapid: r.rapid, blitz: r.blitz, p: pool[i] }))
  if (a && me && mine) all.push({ name: me, rating: mine.classical, rapid: mine.rapid, blitz: mine.blitz, you: true })
  const by = (key: 'rating' | 'rapid' | 'blitz') => [...all].sort((x, y) => y[key] - x[key])
  const results: EventResult[] = []
  const place = (n: number) => (n === 1 ? 'Won' : `${n}${n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`)
  const done = (event: string, winner: E, runnerUp: string | undefined, detail: string, field: E[], order?: string[]) => {
    if (winner.p) winner.p.titles += 1
    const youAt = order && me ? order.indexOf(me) : -1
    results.push({ event, winner: winner.name, runnerUp, detail, you: !!winner.you, ...(youAt >= 0 ? { yours: place(youAt + 1) } : field.some((x) => x.you) ? { yours: 'Played' } : {}) })
    record(w, `${k}:${event}`, { year: w.year, champion: winner.name, runnerUp, you: !!winner.you })
    if (winner.you) addLog(s, `You won the ${event}!`, 'good')
  }
  const rr = (event: string, field: E[], cycles: number, key: 'rating' | 'rapid' | 'blitz', draw: number) => {
    const out = roundRobin(rand, field.map((x) => ({ name: x.name, rating: x[key] })), cycles, draw)
    const win = field.find((x) => x.name === out[0].name)!
    const games = (field.length - 1) * cycles
    done(event, win, out[1]?.name, `${out[0].pts}/${games}`, field, out.map((x) => x.name))
    return win
  }
  const even = w.year % 2 === 0
  const champName = w.history[`${k}:${TITLE[k]}`]?.[0]?.champion
  let challenger: E | undefined
  for (const e of T.events) {
    if ((EVEN_ONLY.has(e) && !even) || (ODD_ONLY.has(e) && even)) continue
    if (e === TITLE[k]) {
      const champ = all.find((x) => x.name === champName) ?? by('rating')[0]
      const ch = challenger && challenger !== champ ? challenger : by('rating').find((x) => x !== champ)!
      const m = playMatch(rand, { classical: champ.rating, rapid: champ.rapid }, { classical: ch.rating, rapid: ch.rapid })
      const winner = m.winner === 0 ? champ : ch
      done(e, winner, (winner === champ ? ch : champ).name, m.score, [champ, ch])
      if (winner.you && a) {
        a.titles += 1
        s.money += 1_350_000
        s.renown.fame = clamp(s.renown.fame + 15)
        addLog(s, `You're the World Chess Champion! You won the match ${m.score} and $1.35 million.`, 'good')
      } else if ((champ.you || ch.you) && a) {
        s.money += 1_150_000
        addLog(s, `You lost the World Championship match ${m.score} to ${winner.name}. $1.15 million for the loser's share.`, 'bad')
      }
      continue
    }
    if (e.includes('Candidates')) {
      // Eight players, the champion excluded: the World Cup's top three from last year, then the highest rated.
      const qual = (w.chessQual?.[k] ?? []).map((n) => all.find((x) => x.name === n)).filter((x): x is E => !!x && x.name !== champName)
      const byRating = by('rating').filter((x) => x.name !== champName && !qual.includes(x))
      const field = [...qual, ...byRating].slice(0, 8)
      const how = (x: E) => (qual.includes(x) ? 'World Cup' : 'rating')
      const me8 = field.find((x) => x.you)
      if (me8) addLog(s, `You're playing in the ${e} (qualified by ${how(me8)}).`, 'good')
      else if (mine && a) {
        const myRank = byRating.findIndex((x) => x.you) + 1 + qual.length
        const last = field[field.length - 1]
        if (myRank > 0 && myRank <= 30) addLog(s, `You missed the ${e}. Spots went to last year's World Cup top three and the highest-rated players; the last spot went to ${last.name} at ${last.rating}, and you're at ${mine.classical}.`, 'neutral')
      }
      challenger = rr(e, field, 2, 'rating', 0.62)
      w.chessQual = { ...(w.chessQual ?? {}), [k]: [] }
      continue
    }
    if (e.includes('World Cup')) {
      const field = by('rating').slice(0, 32)
      // Seeded 1 v 32, 16 v 17 and so on.
      let order = [1, 2]
      while (order.length < field.length) order = order.flatMap((x) => [x, order.length * 2 + 1 - x])
      const seeded = order.map((i) => field[i - 1]).filter(Boolean)
      const ko = knockout(rand, seeded)
      // Third place: the two losing semifinalists play off.
      const [s1, s2] = ko.semis.map((n) => all.find((x) => x.name === n)!)
      const third = s1 && s2 ? (playGame(rand, s1.rating, s2.rating) + rand() * 0.5 >= 0.75 ? s1 : s2) : s1
      const top3 = [ko.winner, ko.runnerUp, third?.name].filter((n): n is string => !!n && n !== champName)
      w.chessQual = { ...(w.chessQual ?? {}), [k]: top3 }
      done(e, all.find((x) => x.name === ko.winner)!, ko.runnerUp, 'won the final', field)
      if (me && top3.includes(me)) addLog(s, `You finished in the World Cup's top three and qualified for next year's Candidates!`, 'good')
      continue
    }
    if (e.includes('Rapid')) {
      rr(e, by('rapid').slice(0, 12), 1, 'rapid', 0.4)
      continue
    }
    if (e.includes('Blitz')) {
      rr(e, by('blitz').slice(0, 12), 2, 'blitz', 0.25)
      continue
    }
    // Invitational round robins among the elite: Tata Steel has 14 players, Norway 6 (double), Sinquefield 10.
    const size = e.includes('Tata') ? 14 : e.includes('Norway') ? 6 : e.includes('Sinquefield') ? 10 : 10
    rr(e, by('rating').slice(0, size), e.includes('Norway') || e.includes('Grand Prix') ? 2 : 1, 'rating', 0.6)
  }
  w.results[k] = results
}

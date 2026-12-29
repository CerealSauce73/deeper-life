import { capitalSpend, openPeriod } from './accounting'
import { COMPANIES } from './companies'
import type { Rng } from './rng'
import { WORLD, worldRng } from './rng'
import type { Business, GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'
import { addContact, introduce, networkOf } from './network'
import { yearOf } from './world'
import { cashFor } from './divisions'

// Formula 1 the way it really works:
// - Eleven teams, and the sport caps new ones: you buy an existing team (most aren't for sale, a few
//   take minority investors) or apply for a new entry, which needs approval, a ~$450M fee the other
//   teams split, and two years to build before the first race.
// - A team is its own company. Bought by one of your companies it's a subsidiary; an automaker can
//   instead keep it in-house as its racing department (the Ferrari model) and build its own power unit.
// - A budget cap (about $215M) limits what goes into the car. Drivers, the three top salaries,
//   marketing and buildings sit outside it. Overspend and you risk a fine and less wind-tunnel time.
// - Teams lower down get more wind-tunnel time (the aero testing rules), so the field closes up,
//   and every few years new rules reset the order.
// - Money comes from the prize fund by constructors' position, a title sponsor and partners. Team
//   values have grown fast since Liberty Media bought the sport.

export type EngineId = 'mercedes' | 'ferrari' | 'honda' | 'redbull' | 'audi' | 'own'
export type F1Sale = 'control' | 'stake' | 'no'

export interface F1TeamDef {
  id: string
  name: string
  base: string
  engine: EngineId
  owner: string
  /** What it's worth today, in dollars. */
  value: number
  /** 0-100: how fast the car is. */
  car: number
  sale: F1Sale
  /** Minority investors can buy up to this share. */
  stake?: number
  /** Builds its own power unit. */
  works?: boolean
}

export const F1_GRID: F1TeamDef[] = [
  { id: 'mclaren', name: 'McLaren', base: 'Woking, England', engine: 'mercedes', owner: 'McLaren Group', value: 4.7e9, car: 93, sale: 'stake', stake: 0.1 },
  { id: 'mercedes', name: 'Mercedes', base: 'Brackley, England', engine: 'mercedes', owner: 'Mercedes-Benz, INEOS and Toto Wolff', value: 6e9, car: 89, sale: 'stake', stake: 0.05, works: true },
  { id: 'ferrari', name: 'Ferrari', base: 'Maranello, Italy', engine: 'ferrari', owner: 'Ferrari N.V., in-house', value: 6.4e9, car: 88, sale: 'no', works: true },
  { id: 'redbull', name: 'Red Bull Racing', base: 'Milton Keynes, England', engine: 'redbull', owner: 'Red Bull GmbH', value: 4.4e9, car: 87, sale: 'no', works: true },
  { id: 'williams', name: 'Williams', base: 'Grove, England', engine: 'mercedes', owner: 'Dorilton Capital', value: 2.2e9, car: 78, sale: 'control' },
  { id: 'racingbulls', name: 'Racing Bulls', base: 'Faenza, Italy', engine: 'redbull', owner: 'Red Bull GmbH', value: 2.2e9, car: 76, sale: 'control' },
  { id: 'aston', name: 'Aston Martin', base: 'Silverstone, England', engine: 'honda', owner: 'Lawrence Stroll’s consortium', value: 3.2e9, car: 75, sale: 'stake', stake: 0.15 },
  { id: 'haas', name: 'Haas', base: 'Kannapolis, USA', engine: 'ferrari', owner: 'Gene Haas', value: 1.9e9, car: 74, sale: 'control' },
  { id: 'audi', name: 'Audi', base: 'Hinwil, Switzerland', engine: 'audi', owner: 'Audi, with Qatar’s sovereign fund', value: 2.4e9, car: 70, sale: 'no', works: true },
  { id: 'alpine', name: 'Alpine', base: 'Enstone, England', engine: 'mercedes', owner: 'Renault Group, with Otro Capital', value: 2.5e9, car: 68, sale: 'stake', stake: 0.24 },
  { id: 'cadillac', name: 'Cadillac', base: 'Fishers, USA', engine: 'ferrari', owner: 'TWG Global with General Motors', value: 1.5e9, car: 60, sale: 'no' },
]

export const ENGINES: Record<Exclude<EngineId, 'own'>, { name: string; power: number; customers: boolean }> = {
  mercedes: { name: 'Mercedes', power: 90, customers: true },
  ferrari: { name: 'Ferrari', power: 88, customers: true },
  honda: { name: 'Honda', power: 87, customers: true },
  redbull: { name: 'Red Bull Ford', power: 85, customers: true },
  audi: { name: 'Audi', power: 82, customers: false },
}
/** What a customer power unit costs a year. */
export const ENGINE_LEASE = 20_000_000
export const BUDGET_CAP = 215_000_000
export const ENTRY_FEE = 450_000_000
/** The factory, wind tunnel and simulator for a new team. */
export const ENTRY_BUILD = 300_000_000
/** New engine rules: every four years. */
const RESET_EVERY = 4
/** Prize fund by constructors' position. */
const PRIZE = [140, 131, 122, 113, 104, 95, 86, 77, 68, 59, 50].map((x) => x * 1e6)
/** Partners besides the title sponsor, by position. */
const PARTNERS = [300, 270, 240, 210, 180, 150, 130, 115, 100, 90, 80].map((x) => x * 1e6)
/** Aero testing rules: wind-tunnel time by last year's position. */
const ATR = [0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.15]

export const STAFF_TIERS = ['A journeyman', 'A proven', 'A top', 'The best in the paddock']
export const PRINCIPAL_PAY = [2e6, 5e6, 10e6, 18e6]
export const TD_PAY = [2e6, 5e6, 9e6, 15e6]
export const FACILITIES = {
  tunnel: { name: 'Wind tunnel', levels: ['An old tunnel', 'A modern tunnel', 'A state-of-the-art tunnel', 'The best tunnel on the grid'], cost: [0, 60e6, 120e6, 200e6] },
  sim: { name: 'Driver simulator', levels: ['A basic simulator', 'A modern simulator', 'A cutting-edge simulator', 'The best simulator on the grid'], cost: [0, 20e6, 50e6, 90e6] },
} as const
export type F1Facility = keyof typeof FACILITIES
export const ACADEMY = [
  { name: 'No academy', cost: 0 },
  { name: 'A junior academy', cost: 4e6 },
  { name: 'An academy with an F2 team', cost: 16e6 },
]
/** Developing your own power unit: three years at this a year, then the yearly cost to run and supply it. */
export const PU_BUILD = 180_000_000
export const PU_RUN = 130_000_000

export interface F1Driver {
  name: string
  rating: number
  age: number
  salary: number
  years: number
  /** A pay driver: sponsors who pay the team for the seat. */
  brings?: number
  /** You, driving for your own team. */
  you?: boolean
}

export interface F1Result {
  pos: number
  points: number
  wins: number
  podiums: number
  prize: number
  title: number
  partners: number
  pu: number
  breach?: number
}

export interface F1State {
  /** The grid slot it races in: a real team's id or 'new:<id>' for a new entry. */
  slot: string
  baseName: string
  engine: EngineId
  /** Engine deal for next season, when it changes. */
  nextEngine?: EngineId
  /** Your own power unit: rating, the age it's ready, and customers it supplies. */
  pu?: { rating: number; ready: number; customers: number }
  /** Kept inside an automaker as its racing department (the Ferrari model). */
  inhouse?: boolean
  car: number
  /** Share of the budget cap spent on the car; over 1 breaks the cap. */
  spend: number
  principal: number
  td: number
  tunnel: number
  sim: number
  academy: number
  drivers: F1Driver[]
  /** A junior from the academy, ready to step up. */
  junior?: F1Driver
  title?: { sponsor: string; yearly: number; years: number; own?: string }
  /** Age of the first race, for a new entry still being built. */
  firstRace?: number
  value: number
  last?: F1Result
  history: { year: number; pos: number; points: number }[]
  titles: number
  /** Wind-tunnel penalty from a budget cap breach, this many years. */
  penalty?: number
}

export interface F1World {
  year: number
  /** AI teams: car and value. Teams you own are skipped here. */
  teams: Record<string, { car: number; value: number; pos?: number }>
  nextReset: number
  standings: { id: string; name: string; points: number; wins?: number; you?: boolean }[]
  champion?: string
  /** Drivers at the teams you don't own. A team you buy keeps its drivers. */
  drivers?: Record<string, F1Driver[]>
  /** This season, race by race. */
  races?: RaceResult[]
  driverStandings?: { name: string; team: string; points: number; wins: number; podiums: number; you?: boolean }[]
  driverChampion?: string
  /** How the title fight went, one line each. */
  story?: string[]
}

export interface RaceResult {
  round: number
  name: string
  winner: string
  team: string
  podium: string[]
  /** Your team's two cars: finishing place, or 0 for a retirement. */
  yours?: { driver: string; place: number }[]
}

export type TrackKind = 'street' | 'power' | 'downforce' | 'balanced'
/** The real calendar, in order. Street circuits reward the driver; power tracks the engine. */
export const RACES: { name: string; place: string; kind: TrackKind; host?: boolean }[] = [
  { name: 'Australian Grand Prix', place: 'Melbourne', kind: 'street' },
  { name: 'Chinese Grand Prix', place: 'Shanghai', kind: 'balanced' },
  { name: 'Japanese Grand Prix', place: 'Suzuka', kind: 'downforce' },
  { name: 'Bahrain Grand Prix', place: 'Sakhir', kind: 'balanced' },
  { name: 'Saudi Arabian Grand Prix', place: 'Jeddah', kind: 'street' },
  { name: 'Miami Grand Prix', place: 'Miami', kind: 'street', host: true },
  { name: 'Canadian Grand Prix', place: 'Montreal', kind: 'power' },
  { name: 'Monaco Grand Prix', place: 'Monte Carlo', kind: 'street', host: true },
  { name: 'Spanish Grand Prix', place: 'Barcelona', kind: 'downforce' },
  { name: 'Austrian Grand Prix', place: 'Spielberg', kind: 'power' },
  { name: 'British Grand Prix', place: 'Silverstone', kind: 'downforce', host: true },
  { name: 'Belgian Grand Prix', place: 'Spa', kind: 'power' },
  { name: 'Hungarian Grand Prix', place: 'Budapest', kind: 'downforce' },
  { name: 'Dutch Grand Prix', place: 'Zandvoort', kind: 'downforce' },
  { name: 'Italian Grand Prix', place: 'Monza', kind: 'power', host: true },
  { name: 'Madrid Grand Prix', place: 'Madrid', kind: 'street' },
  { name: 'Azerbaijan Grand Prix', place: 'Baku', kind: 'street' },
  { name: 'Singapore Grand Prix', place: 'Marina Bay', kind: 'street', host: true },
  { name: 'United States Grand Prix', place: 'Austin', kind: 'balanced' },
  { name: 'Mexico City Grand Prix', place: 'Mexico City', kind: 'power' },
  { name: 'São Paulo Grand Prix', place: 'Interlagos', kind: 'balanced' },
  { name: 'Las Vegas Grand Prix', place: 'Las Vegas', kind: 'power', host: true },
  { name: 'Qatar Grand Prix', place: 'Lusail', kind: 'balanced' },
  { name: 'Abu Dhabi Grand Prix', place: 'Yas Marina', kind: 'balanced', host: true },
]
const RACE_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]

export interface F1Stake {
  teamId: string
  share: number
  paid: number
}

export const f1Of = (b: Business) => b.f1
export const isF1 = (b: Business) => b.type === 'f1_team'
export const myF1 = (s: GameState) => s.businesses.filter((b) => b.type === 'f1_team' && b.f1)
export const defOf = (id: string) => F1_GRID.find((t) => t.id === id)

export function worldOf(s: GameState): F1World {
  if (!s.f1World) {
    const y = yearOf(s)
    s.f1World = {
      year: y,
      teams: Object.fromEntries(F1_GRID.map((t) => [t.id, { car: t.car, value: t.value }])),
      nextReset: y + RESET_EVERY - ((y - 2026 + 400) % RESET_EVERY),
      standings: [],
    }
  }
  return s.f1World
}

/** Teams on the grid this year: the real ones nobody of yours owns, plus yours. */
export function gridOf(s: GameState) {
  const w = worldOf(s)
  const taken = new Set(myF1(s).map((b) => b.f1!.slot))
  const ai = F1_GRID.filter((t) => !taken.has(t.id)).map((t) => ({ id: t.id, name: t.name, car: w.teams[t.id]?.car ?? t.car, value: w.teams[t.id]?.value ?? t.value, you: false }))
  const mine = myF1(s)
    .filter((b) => !b.f1!.firstRace || b.f1!.firstRace <= s.character.age)
    .map((b) => ({ id: b.id, name: teamName(b), car: b.f1!.car, value: b.f1!.value, you: true }))
  return [...ai, ...mine]
}

export const teamName = (b: Business) => (b.f1?.title ? `${b.f1.title.sponsor} ${b.f1.baseName}` : (b.f1?.baseName ?? b.name))
export const enginePower = (f: F1State) => (f.engine === 'own' ? (f.pu?.rating ?? 70) : ENGINES[f.engine].power)
export const driverSalary = (rating: number) => Math.round(500_000 * Math.exp((rating - 60) / 7.5))
const driversAvg = (f: F1State) => (f.drivers.length ? f.drivers.reduce((a, d) => a + d.rating, 0) / f.drivers.length : 55) - (f.drivers.length < 2 ? 15 : 0)

/** Race pace: the car most, then the engine, the drivers and how well the team runs on a weekend. */
export const pace = (f: F1State) => f.car * 0.55 + enginePower(f) * 0.25 + driversAvg(f) * 0.2 + f.principal * 0.8

/** Next year's car: spending, people and buildings, with more wind-tunnel time for teams lower down. */
export function develop(f: F1State, rng: Rng, reset: boolean) {
  const atr = ATR[Math.min(10, Math.max(0, (f.last?.pos ?? 8) - 1))] * (f.penalty ? 0.9 : 1)
  const tools = (f.tunnel * 1.2 + f.sim * 0.6) * atr
  if (reset) {
    // New rules wipe the slate: the best engineers and tools get the new car right.
    f.car = clamp(Math.round(62 + f.td * 5 + tools * 1.5 + (f.spend - 0.85) * 40 + rng.int(-6, 6)), 40, 99)
    return
  }
  const gain = (f.spend - 0.75) * 14 + f.td * 1.4 + tools * 0.9 + rng.float(-2.5, 2.5)
  // Closer to the front, every tenth costs more.
  const ceiling = (100 - f.car) / 35
  f.car = clamp(Math.round(f.car + gain * ceiling - 1.5), 35, 99)
}

/** Every year before the businesses run: develops the cars, runs the season and writes each of your teams' result. */
export function f1Season(s: GameState, rng: Rng) {
  // Copy on write: game states share the F1 world until it changes.
  if (s.f1World && s.f1World.year < yearOf(s))
    s.f1World = {
      ...s.f1World,
      teams: Object.fromEntries(Object.entries(s.f1World.teams).map(([k, v]) => [k, { ...v }])),
      drivers: Object.fromEntries(Object.entries(s.f1World.drivers ?? {}).map(([k, v]) => [k, v.map((d) => ({ ...d }))])),
    }
  const w = worldOf(s)
  const y = yearOf(s)
  if (w.year >= y && w.standings.length) return
  const reset = y >= w.nextReset
  if (reset) w.nextReset = y + RESET_EVERY
  for (const t of F1_GRID) {
    const x = (w.teams[t.id] ??= { car: t.car, value: t.value })
    const atr = ATR[Math.min(10, (x.pos ?? 6) - 1)]
    // Big teams spend to the cap; the field closes up slowly, and new rules shake it up.
    x.car = reset ? clamp(Math.round(t.car * 0.6 + 30 + rng.int(-8, 8)), 45, 98) : clamp(Math.round(x.car + (atr - 0.9) * 6 + rng.float(-3, 3) + (t.car - x.car) * 0.15), 45, 99)
  }
  for (const b of myF1(s)) {
    const f = b.f1!
    if (f.nextEngine) {
      f.engine = f.nextEngine
      delete f.nextEngine
    }
    if (f.firstRace && f.firstRace > s.character.age) continue
    develop(f, rng, reset)
  }
  const field = raceSeason(s, w, worldRng(s, WORLD.f1 + 7))
  w.year = y
  // Values follow the sport's growth and the team's results.
  // The game has no inflation: about 2-3% real growth a year, like the big leagues, plus a swing with the market.
  const growth = 0.025 + ((s.market.change ?? 0.09) - 0.09) * 0.3 + rng.float(-0.03, 0.03)
  const mid = (field.length - 1) / 2
  field.forEach((t, i) => {
    const k = 1 + growth + (mid - i) * 0.004
    if (t.you) {
      const f = s.businesses.find((b) => b.id === t.id)!.f1!
      f.value = Math.round(f.value * k)
      return
    }
    const x = w.teams[t.id]
    x.value = Math.round(x.value * k)
    x.pos = i + 1
  })
  for (const b of myF1(s)) {
    const f = b.f1!
    const i = field.findIndex((t) => t.id === b.id)
    if (i < 0) {
      // Still being built: the value creeps up with the sport.
      f.value = Math.round(f.value * (1 + growth * 0.5))
      continue
    }
    const pos = i + 1
    const wins = field[i].wins
    const podiums = field[i].podiums
    const won = (w.races ?? []).filter((r) => r.team === teamName(b)).map((r) => RACES[r.round - 1].place)
    const champ = w.driverChampion && w.driverStandings?.[0]?.team === teamName(b) ? w.driverChampion : undefined
    f.last = { pos, points: w.standings[i].points, wins, podiums, prize: PRIZE[Math.min(10, i)], title: 0, partners: 0, pu: 0 }
    f.history = [...f.history, { year: y, pos, points: w.standings[i].points }]
    const where = won.length ? ` Wins: ${won.slice(0, 6).join(', ')}${won.length > 6 ? ` and ${won.length - 6} more` : ''}.` : ''
    if (pos === 1) {
      f.titles += 1
      s.renown.fame = clamp(s.renown.fame + 5)
      addLog(s, `${teamName(b)} won the Constructors' Championship with ${w.standings[i].points} points${champ ? `, and ${champ} took the Drivers’ title too` : ''}.${where}`, 'good')
    } else if (wins) addLog(s, `${teamName(b)} finished P${pos} in the constructors' standings with ${wins} win${wins > 1 ? 's' : ''} and ${podiums} podiums.${where}`, 'good')
    else
      addLog(s, `${teamName(b)} finished P${pos} of ${field.length} in the constructors' standings${podiums ? ` with ${podiums} podium${podiums > 1 ? 's' : ''}` : ''}.`, pos <= 6 ? 'neutral' : 'bad')
  }
}

const RETIRE_AGE = 38

/** The two drivers at a team you don't own: they age, contracts run out and seats change hands. */
function aiDrivers(w: F1World, id: string, car: number, rng: Rng): F1Driver[] {
  const list = ((w.drivers ??= {})[id] ??= [])
  for (const d of list) {
    d.age += 1
    d.rating = clamp(Math.round(d.rating + (d.age < 26 ? rng.int(0, 3) : d.age > 33 ? -rng.int(1, 3) : rng.int(-1, 1))), 50, 97)
    d.years -= 1
  }
  w.drivers[id] = list.filter((d) => d.years > 0 && d.age < RETIRE_AGE)
  while (w.drivers[id].length < 2) {
    // Faster cars attract faster drivers.
    const r = clamp(rng.int(car - 12, car + 4), 62, 95)
    // Names are unique on the grid.
    const taken = new Set(Object.values(w.drivers).flatMap((x) => x.map((d) => d.name)))
    let name = driverName(rng)
    for (let i = 0; i < 20 && taken.has(name); i++) name = driverName(rng)
    w.drivers[id].push({ name, rating: r, age: rng.int(20, 32), salary: driverSalary(r), years: rng.int(1, 3) })
  }
  return w.drivers[id]
}

/** You, racing for a team you don't own (your own pro career). */
const youAt = (s: GameState) => (s.athlete?.sport === 'f1' && s.athlete.series === 'F1' && s.athlete.stage !== 'retired' ? s.athlete : undefined)
export const playerName = (s: GameState) => `${s.character.firstName} ${s.character.lastName}`

/**
 * The season, race by race: each car's pace is the car, engine and team, plus its driver (more on street
 * circuits) and the engine (more on power tracks), with luck, mistakes and retirements. Points as in real F1.
 */
function raceSeason(s: GameState, w: F1World, rng: Rng) {
  const me = youAt(s)
  const grid = gridOf(s)
  type Car = { teamId: string; team: string; you: boolean; base: number; engine: number; rel: number; driver: string; rating: number; isYou?: boolean }
  const cars: Car[] = []
  for (const t of grid) {
    const mine = t.you ? s.businesses.find((b) => b.id === t.id)!.f1! : undefined
    const engineId = mine ? mine.engine : (defOf(t.id)?.engine ?? 'mercedes')
    const engine = mine ? enginePower(mine) : engineId === 'own' ? 85 : ENGINES[engineId].power
    const base = mine ? mine.car * 0.55 + mine.principal * 0.8 : t.car * 0.55 + 1.5
    let drivers = mine ? mine.drivers.map((d) => ({ name: d.you ? playerName(s) : d.name, rating: d.you ? (s.athlete?.skill ?? d.rating) : d.rating, isYou: !!d.you })) : []
    if (!mine) {
      drivers = aiDrivers(w, t.id, t.car, rng).map((d) => ({ name: d.name, rating: d.rating, isYou: false }))
      // Your own pro career: your seat is at this team.
      if (me && me.team === t.name) drivers[1] = { name: playerName(s), rating: me.skill, isYou: true }
    }
    while (drivers.length < 2) drivers.push({ name: driverName(rng), rating: 62, isYou: false })
    for (const d of drivers.slice(0, 2))
      cars.push({ teamId: t.id, team: t.name, you: t.you, base, engine, rel: Math.max(0, (92 - engine) * 0.004) + Math.max(0, (70 - t.car) * 0.002), driver: d.name, rating: d.rating, isYou: d.isYou })
  }
  const pts: Record<string, number> = {}
  const dpts: Record<string, { team: string; points: number; wins: number; podiums: number; you?: boolean }> = {}
  const tw: Record<string, { wins: number; podiums: number }> = {}
  // Two drivers can't share a name in the standings (your own picks may clash with the field).
  for (const c of cars) while (cars.some((x) => x !== c && x.driver === c.driver)) c.driver += ' Jr.'
  for (const c of cars) {
    pts[c.teamId] = 0
    dpts[c.driver] = { team: c.team, points: 0, wins: 0, podiums: 0, you: c.isYou || undefined }
    tw[c.teamId] ??= { wins: 0, podiums: 0 }
  }
  const races: RaceResult[] = []
  const story: string[] = []
  let leader = ''
  let decided = false
  RACES.forEach((race, i) => {
    const dw = race.kind === 'street' ? 0.42 : 0.25
    const ew = race.kind === 'power' ? 0.33 : 0.25
    const run = cars.map((c) => ({ c, dnf: rng.chance(0.045 + c.rel), score: (c.base + c.engine * ew + c.rating * dw) * 0.7 + rng.float(-6, 6) }))
    const order = run.filter((r) => !r.dnf).sort((a, b) => b.score - a.score)
    order.forEach((r, p) => {
      const add = RACE_POINTS[p] ?? 0
      pts[r.c.teamId] += add
      dpts[r.c.driver].points += add
      if (p === 0) {
        dpts[r.c.driver].wins += 1
        tw[r.c.teamId].wins += 1
      }
      if (p < 3) {
        dpts[r.c.driver].podiums += 1
        tw[r.c.teamId].podiums += 1
      }
    })
    const yours = run.filter((r) => r.c.you || r.c.isYou).map((r) => ({ driver: r.c.driver, place: r.dnf ? 0 : order.indexOf(r) + 1 }))
    races.push({ round: i + 1, name: race.name, winner: order[0].c.driver, team: order[0].c.team, podium: order.slice(0, 3).map((r) => r.c.driver), ...(yours.length ? { yours } : {}) })
    // The title fight.
    let top: [string, (typeof dpts)[string]] | undefined
    let second: typeof top
    for (const k in dpts) {
      const e: [string, (typeof dpts)[string]] = [k, dpts[k]]
      if (!top || e[1].points > top[1].points) {
        second = top
        top = e
      } else if (!second || e[1].points > second[1].points) second = e
    }
    if (!top) return
    if (top[0] !== leader) {
      if (i > 0) story.push(`${top[0]} (${top[1].team}) took the championship lead at the ${race.name}.`)
      leader = top[0]
    }
    const left = (RACES.length - i - 1) * 25
    if (!decided && second && top[1].points - second[1].points > left) {
      decided = true
      story.push(
        left
          ? `${top[0]} clinched the title at the ${race.name}, with ${RACES.length - i - 1} race${RACES.length - i - 1 > 1 ? 's' : ''} to go.`
          : `${top[0]} won the title at the final race, by ${top[1].points - second[1].points} points.`,
      )
    }
  })
  const standings = grid.map((t) => ({ ...t, points: pts[t.id] ?? 0, wins: tw[t.id]?.wins ?? 0, podiums: tw[t.id]?.podiums ?? 0 })).sort((a, b) => b.points - a.points || b.wins - a.wins)
  w.standings = standings.map((t) => ({ id: t.id, name: t.name, points: t.points, wins: t.wins, you: t.you || undefined }))
  w.champion = standings[0]?.name
  w.races = races
  w.driverStandings = Object.entries(dpts)
    .map(([name, d]) => ({ name, ...d }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins)
  w.driverChampion = w.driverStandings[0]?.name
  w.story = story
  if (w.driverStandings[0] && !decided) story.push(`${w.driverChampion} won the Drivers' Championship.`)
  if (w.driverStandings[0]?.you) {
    s.renown.fame = clamp(s.renown.fame + 8)
  }
  return standings
}

/** A team's year in the books: prize money, sponsors and the cost of going racing. Called from the business tick. */
export function f1Year(s: GameState, b: Business, rng: Rng) {
  const f = b.f1!
  const age = s.character.age
  const building = !!f.firstRace && f.firstRace > age
  // Drivers age, improve or fade, and contracts run down.
  for (const d of f.drivers) {
    if (d.you) continue
    d.age += 1
    d.rating = clamp(Math.round(d.rating + (d.age < 26 ? rng.int(0, 3) : d.age > 33 ? -rng.int(1, 3) : rng.int(-1, 1))), 40, 99)
    d.years -= 1
  }
  const leaving = f.drivers.filter((d) => !d.you && d.years <= 0)
  if (leaving.length) {
    f.drivers = f.drivers.filter((d) => !leaving.includes(d))
    addLog(s, `${leaving.map((d) => d.name).join(' and ')} left ${teamName(b)} at the end of ${leaving.length > 1 ? 'their contracts' : 'the contract'}.`, 'neutral')
  }
  // The academy brings on juniors; with an F2 team, better ones.
  if (f.academy && !f.junior && rng.chance(f.academy === 2 ? 0.45 : 0.25)) {
    const r = rng.int(64, f.academy === 2 ? 82 : 76)
    f.junior = { name: driverName(rng), rating: r, age: rng.int(18, 21), salary: Math.round(driverSalary(r) * 0.4), years: 3 }
    addLog(s, `${teamName(b)}'s academy has a junior ready for F1: ${f.junior.name}, rated ${r}.`, 'good')
  }
  // Fill an empty seat: the junior first, then whoever the team principal can find.
  while (f.drivers.length < 2 && !building) {
    if (f.junior) {
      f.drivers.push(f.junior)
      delete f.junior
      continue
    }
    const r = rng.int(62, 72)
    f.drivers.push({ name: driverName(rng), rating: r, age: rng.int(21, 30), salary: driverSalary(r), years: 2, brings: r < 68 ? rng.int(5, 25) * 1e6 : undefined })
  }
  if (f.penalty) f.penalty -= 1
  if (f.title) {
    f.title.years -= 1
    if (f.title.years <= 0) {
      addLog(s, `${f.title.sponsor}'s title sponsorship of ${f.baseName} ended.`, 'neutral')
      delete f.title
    }
  }
  // An empty title slot gets filled by the commercial team with the best offer, unless you fill it first.
  if (!f.title && !building && f.last) {
    const best = titleOffers(s, b).sort((x, y) => y.yearly - x.yearly)[0]
    if (best) {
      f.title = { ...best }
      addLog(s, `${f.baseName}'s commercial team signed ${best.sponsor} as title sponsor: ${fmtMoney(best.yearly)} a year for ${best.years} years.`, 'good')
    }
  }
  const cap = BUDGET_CAP * Math.min(1.05, f.spend)
  let breach = 0
  if (f.spend > 1 && !building && rng.chance(0.7)) {
    // The FIA audits every team's books: a breach means a fine and less wind-tunnel time.
    breach = rng.int(7, 25) * 1e6
    f.penalty = 2
    b.reputation = clamp(b.reputation - 6)
    addLog(s, `The FIA found ${teamName(b)} broke the budget cap. Fine: ${fmtMoney(breach)}, and 10% less wind-tunnel time for two years.`, 'bad')
  }
  // Your own power unit: build it, then run it, and sell it to customer teams if it's good.
  let pu = 0
  let puIncome = 0
  if (f.pu) {
    if (f.pu.ready > age) pu = PU_BUILD * (f.inhouse ? 0.9 : 1)
    else {
      pu = PU_RUN
      f.pu.rating = clamp(Math.round(f.pu.rating + rng.int(0, 2) + (f.pu.rating < 85 ? 1 : 0)), 60, 96)
      f.pu.customers = f.pu.rating >= 88 ? 2 : f.pu.rating >= 84 ? 1 : 0
      puIncome = f.pu.customers * ENGINE_LEASE
      if (f.engine !== 'own') {
        f.engine = 'own'
        addLog(s, `${teamName(b)}'s own power unit is ready, rated ${f.pu.rating}. It races with it from now on.`, 'good')
      }
    }
  }
  const prize = building ? 0 : (f.last?.prize ?? 0)
  const pos = f.last?.pos ?? 9
  const fame = 0.9 + Math.min(100, s.renown.fame) / 300
  const partners = building ? 0 : Math.round(PARTNERS[Math.min(10, pos - 1)] * fame * (1 + f.titles * 0.03))
  const title = building ? 0 : (f.title?.yearly ?? 0)
  const brought = f.drivers.reduce((a, d) => a + (d.brings ?? 0), 0)
  const merch = building ? 0 : Math.round((40 - pos * 2.5) * 1e6 * fame)
  if (f.last) Object.assign(f.last, { title, partners, pu: puIncome, breach: breach || undefined })
  const revenue = prize + partners + title + brought + merch + puIncome
  // The car program sits under the cap; drivers, the top salaries, marketing and buildings sit outside it.
  const car = building ? Math.round(BUDGET_CAP * 0.45) : Math.round(cap)
  const engine = f.engine === 'own' ? 0 : building ? 0 : ENGINE_LEASE
  const drivers = f.drivers.reduce((a, d) => a + (d.you ? 0 : d.salary), 0)
  const people = drivers + PRINCIPAL_PAY[f.principal] + TD_PAY[f.td]
  const facility = Math.round((FACILITIES.tunnel.cost[f.tunnel] + FACILITIES.sim.cost[f.sim]) * 0.04 + 12e6)
  const marketing = building ? 5e6 : Math.round(25e6 + partners * 0.12)
  const academy = ACADEMY[f.academy].cost
  return { revenue, car: car + engine + pu + academy + breach, people, facility, marketing }
}

/** Your own automaker gets road-car know-how and a brand halo from a works team. */
export function f1Lift(s: GameState, b: Business): number {
  if (b.type !== 'automaker') return 1
  const teams = myF1(s).filter((t) => t.parentId === b.id)
  if (!teams.length) return 1
  let lift = 1
  for (const t of teams) {
    const f = t.f1!
    const works = f.engine === 'own' || !!f.pu
    lift += (f.inhouse ? 0.015 : 0.005) + (works ? 0.01 : 0) + ((f.last?.pos ?? 11) <= 3 ? 0.01 : 0)
  }
  return Math.min(1.05, lift)
}

const FIRST = ['Luca', 'Mateo', 'Oliver', 'Kai', 'Noah', 'Felix', 'Theo', 'Leo', 'Marco', 'Jonas', 'Rafael', 'Hugo', 'Arthur', 'Nico', 'Tomás', 'Kenji', 'Ravi', 'Elias', 'Sami', 'Diego']
const LAST = [
  'Moreau',
  'Bianchi',
  'Hartley',
  'Lindqvist',
  'Kowalski',
  'Ferreira',
  'Sato',
  'Okafor',
  'Brandt',
  'Varga',
  'Delacroix',
  'Castell',
  'Nakamura',
  'Reyes',
  'Hale',
  'Fontaine',
  'Novak',
  'Sørensen',
  'Mehta',
  'Alvarez',
]
const driverName = (rng: Rng) => `${rng.pick(FIRST)} ${rng.pick(LAST)}`

/** Drivers out of contract or ready to move this year. */
export function driverMarket(s: GameState): F1Driver[] {
  const rng = worldRng(s, WORLD.f1)
  const taken = new Set(myF1(s).flatMap((b) => b.f1!.drivers.map((d) => d.name)))
  const out: F1Driver[] = []
  for (let i = 0; i < 9; i++) {
    const rating = i === 0 ? rng.int(88, 95) : i < 3 ? rng.int(80, 88) : rng.int(62, 80)
    const name = driverName(rng)
    if (taken.has(name) || out.some((d) => d.name === name)) continue
    out.push({ name, rating, age: rng.int(19, 34), salary: driverSalary(rating), years: rng.int(1, 3), brings: rating < 68 && rng.chance(0.6) ? rng.int(5, 30) * 1e6 : undefined })
  }
  return out.sort((a, b) => b.rating - a.rating)
}

/** Title sponsor offers this year, from real companies, sized by where the team finished. */
export function titleOffers(s: GameState, b: Business) {
  const rng = worldRng(s, WORLD.f1 + b.id.length)
  const pos = b.f1?.last?.pos ?? 9
  const names = Object.values(COMPANIES)
    .filter((c) => c.ticker && !c.firm && ['tech', 'finance', 'luxury', 'energy', 'telecom', 'retail'].includes(c.sector))
    .map((c) => c.short ?? c.name)
  const out: { sponsor: string; yearly: number; years: number }[] = []
  for (let i = 0; i < 3 && names.length; i++) {
    const sponsor = names.splice(rng.int(0, names.length - 1), 1)[0]
    out.push({ sponsor, yearly: Math.round((110 - pos * 8) * rng.float(0.6, 1) * 1e6), years: rng.int(3, 5) })
  }
  return out
}

// ---------- Getting a team ----------

export const buyPrice = (s: GameState, id: string) => Math.round((worldOf(s).teams[id]?.value ?? defOf(id)!.value) * 1.1)
export const stakePrice = (s: GameState, id: string, share: number) => Math.round((worldOf(s).teams[id]?.value ?? defOf(id)!.value) * share)

function payerOf(s: GameState, payer: string): { cash: number; biz?: Business } {
  if (payer === 'me') return { cash: s.money }
  const biz = s.businesses.find((x) => x.id === payer && !x.parentId && x.ownership > 0.5)
  return { cash: biz?.cash ?? 0, biz }
}

export function buyProblem(s: GameState, id: string, payer: string, inhouse: boolean, mine = 1): string | null {
  const t = defOf(id)
  if (!t) return 'No such team'
  if (myF1(s).some((b) => b.f1!.slot === id)) return 'You already own it'
  if (t.sale !== 'control') return t.sale === 'stake' ? `${t.owner} won't sell control, but takes minority investors` : `${t.owner} won't sell`
  const p = payerOf(s, payer)
  if (payer !== 'me' && !p.biz) return 'Pick a company you control'
  if (inhouse && p.biz?.type !== 'automaker') return 'Only an automaker can run it in-house'
  const price = Math.round(buyPrice(s, id) * (payer === 'me' ? mine : 1))
  if (p.cash < price) return `Costs ${fmtMoney(price)}${payer === 'me' && mine < 1 ? ' for your share' : ''}`
  return null
}

function shell(s: GameState, name: string, ownership: number, parentId?: string): Business {
  return {
    id: newId(s, 'biz'),
    name,
    type: 'f1_team',
    structure: 'llc',
    founded: s.character.age,
    ownership,
    shareholders: [],
    cash: 0,
    invested: 0,
    locations: 1,
    scale: 1,
    reputation: 55,
    price: 'standard',
    staffing: 'normal',
    marketing: 'some',
    ownerPay: 0,
    lastYear: { revenue: 0, costs: 0, profit: 0 },
    value: 0,
    ceo: false,
    execs: {},
    history: [],
    equipment: 0,
    paidIn: 0,
    period: openPeriod(0),
    books: [],
    cooking: 0,
    fakeProfit: 0,
    skimmed: 0,
    ...(parentId ? { parentId, fit: 1 } : {}),
  }
}

function startState(t: { id: string; name: string; engine: EngineId; car: number; value: number }, inhouse: boolean, rng: Rng, drivers?: F1Driver[]): F1State {
  return {
    slot: t.id,
    baseName: t.name,
    engine: t.engine === 'audi' ? 'mercedes' : t.engine,
    car: t.car,
    spend: 1,
    principal: 1,
    td: 1,
    tunnel: t.car >= 75 ? 2 : 1,
    sim: 1,
    academy: 0,
    drivers: drivers?.length
      ? drivers.map((d) => ({ ...d }))
      : [0, 1].map(() => {
          const r = rng.int(68, Math.min(90, t.car + 6))
          return { name: driverName(rng), rating: r, age: rng.int(22, 33), salary: driverSalary(r), years: rng.int(1, 3) }
        }),
    value: t.value,
    history: [],
    titles: 0,
    ...(inhouse ? { inhouse: true } : {}),
  }
}

export function buyTeam(s: GameState, rng: Rng, id: string, payer: string, inhouse: boolean, mine = 1): Outcome | null {
  if (![0.5, 0.75, 1].includes(mine) || buyProblem(s, id, payer, inhouse, mine)) return null
  const t = defOf(id)!
  const w = worldOf(s)
  const value = w.teams[id]?.value ?? t.value
  const price = buyPrice(s, id)
  const p = payerOf(s, payer)
  const yours = payer === 'me' ? Math.round(price * mine) : 0
  return {
    text: p.biz
      ? `${p.biz.name} bought ${t.name} from ${t.owner} for ${fmtMoney(price)}. ${inhouse ? `It runs as ${p.biz.name}'s in-house racing department, the Ferrari way, and can build its own power unit.` : `It's a subsidiary of ${p.biz.name}, with its own books.`}`
      : `You bought ${t.name} from ${t.owner} for ${fmtMoney(price)}${mine < 1 ? `: your ${Math.round(mine * 100)}% cost ${fmtMoney(yours)}, and co-investors put in the rest` : ''}. Welcome to the paddock.`,
    tone: 'good',
    stats: { happiness: 12 },
    money: -yours,
    apply: (g) => {
      const b = shell(g, t.name, p.biz ? p.biz.ownership : mine, p.biz?.id)
      if (p.biz) {
        const x = g.businesses.find((y) => y.id === p.biz!.id)!
        x.cash -= price
        x.period.toSubs = (x.period.toSubs ?? 0) + price
        b.paidIn = price
      } else {
        b.invested = yours
        b.paidIn = price
        if (mine < 1) b.shareholders.push({ name: 'Co-investors', kind: 'investor', share: 1 - mine, invested: price - yours })
      }
      // The team comes with its drivers and their contracts.
      const gw = (g.f1World = { ...worldOf(g), drivers: { ...worldOf(g).drivers } })
      b.f1 = startState({ id, name: t.name, engine: t.engine, car: gw.teams[id]?.car ?? t.car, value }, inhouse, rng, gw.drivers?.[id])
      if (gw.drivers) delete gw.drivers[id]
      b.value = value
      b.cash = 30e6
      g.businesses.push(b)
      g.renown.fame = clamp(g.renown.fame + 6)
    },
  }
}

/** Apply for an 11th or 12th entry: approval is hard without a carmaker behind it. */
export function entryOdds(s: GameState, payer: string) {
  const p = payerOf(s, payer)
  const auto = p.biz?.type === 'automaker' ? 0.45 : 0
  const big = (p.biz?.value ?? s.money) > 20e9 ? 0.1 : 0
  return Math.max(0.02, Math.min(0.85, 0.15 + auto + big + Math.min(100, s.renown.fame) / 500 - myF1(s).filter((b) => b.f1!.slot.startsWith('new:')).length * 0.3 - triesThisYear(s) * 0.05))
}
/** Entries turned down this year: each new try looks a little more desperate to the other teams. */
export const triesThisYear = (s: GameState) => (s.flags.f1_applied === yearOf(s) ? Number(s.flags.f1_tries) || 1 : 0)
const noteTry = (g: GameState) => {
  g.flags.f1_tries = triesThisYear(g) + 1
  g.flags.f1_applied = yearOf(g)
}
export const entryCost = () => ENTRY_FEE + ENTRY_BUILD

export function applyProblem(s: GameState, payer: string, inhouse: boolean): string | null {
  const p = payerOf(s, payer)
  if (payer !== 'me' && !p.biz) return 'Pick a company you control'
  if (inhouse && p.biz?.type !== 'automaker') return 'Only an automaker can run it in-house'
  if (p.cash < entryCost()) return `The entry fee and building the team cost ${fmtMoney(entryCost())}`
  return null
}

export function applyEntry(s: GameState, rng: Rng, payer: string, name: string, inhouse: boolean): Outcome | null {
  if (applyProblem(s, payer, inhouse)) return null
  const p = payerOf(s, payer)
  const title = name.trim() || (p.biz ? `${p.biz.name} F1 Team` : `${s.character.lastName} Racing`)
  const yes = rng.chance(entryOdds(s, payer))
  if (!yes)
    return {
      text: `The FIA and Formula 1 turned down ${title}'s entry: the other teams didn't want to split the prize money eleven ways${p.biz?.type === 'automaker' ? '' : ' without a carmaker behind it'}. You can apply again, but each try this year cuts your odds a little.`,
      tone: 'bad',
      money: payer === 'me' ? -2e6 : 0,
      apply: (g) => {
        noteTry(g)
        if (p.biz) g.businesses.find((y) => y.id === p.biz!.id)!.cash -= 2e6
      },
    }
  return {
    text: `Approved: ${title} joins the grid in two years. ${fmtMoney(ENTRY_FEE)} goes to the other teams, and ${fmtMoney(ENTRY_BUILD)} builds the factory, wind tunnel and simulator. ${p.biz ? (inhouse ? `It runs inside ${p.biz.name}.` : `It's a subsidiary of ${p.biz.name}.`) : ''}`,
    tone: 'good',
    stats: { happiness: 14 },
    money: payer === 'me' ? -entryCost() : 0,
    apply: (g) => {
      noteTry(g)
      const b = shell(g, title, p.biz ? p.biz.ownership : 1, p.biz?.id)
      if (p.biz) {
        const x = g.businesses.find((y) => y.id === p.biz!.id)!
        x.cash -= entryCost()
        x.period.toSubs = (x.period.toSubs ?? 0) + entryCost()
      } else b.invested = entryCost()
      b.paidIn = entryCost()
      b.f1 = { ...startState({ id: `new:${b.id}`, name: title, engine: 'ferrari', car: 58, value: 1.2e9 }, inhouse, rng), firstRace: g.character.age + 2, drivers: [] }
      capitalSpend(b, ENTRY_BUILD)
      b.cash = 40e6
      b.value = 1.2e9
      g.businesses.push(b)
      g.renown.fame = clamp(g.renown.fame + 5)
    },
  }
}

export const stakesOf = (s: GameState) => s.f1Stakes ?? []
export const stakeValue = (s: GameState, k: F1Stake) => Math.round((worldOf(s).teams[k.teamId]?.value ?? defOf(k.teamId)!.value) * k.share)

// ---------- Running it ----------

export type F1Action =
  | { type: 'f1_buy'; teamId: string; payer: string; inhouse: boolean; mine?: number }
  | { type: 'f1_apply'; payer: string; name: string; inhouse: boolean }
  | { type: 'f1_stake'; teamId: string }
  | { type: 'f1_stake_sell'; teamId: string }
  | { type: 'f1_spend'; id: string; spend: number }
  | { type: 'f1_staff'; id: string; role: 'principal' | 'td'; tier: number }
  | { type: 'f1_facility'; id: string; kind: F1Facility }
  | { type: 'f1_academy'; id: string; level: number }
  | { type: 'f1_engine'; id: string; engine: EngineId }
  | { type: 'f1_pu'; id: string }
  | { type: 'f1_sign'; id: string; name: string; seat: number }
  | { type: 'f1_self'; id: string; seat: number }
  | { type: 'f1_junior'; id: string; seat: number }
  | { type: 'f1_title'; id: string; sponsor: string; own?: string }
  | { type: 'f1_inhouse'; id: string; on: boolean }
  | { type: 'f1_race'; race: number; host: boolean }

export const F1_TYPES = [
  'f1_buy',
  'f1_apply',
  'f1_stake',
  'f1_stake_sell',
  'f1_spend',
  'f1_staff',
  'f1_facility',
  'f1_academy',
  'f1_engine',
  'f1_pu',
  'f1_sign',
  'f1_self',
  'f1_junior',
  'f1_title',
  'f1_inhouse',
  'f1_race',
]
/** Once a year: staff changes, an engine deal, a new title sponsor. */
export const f1Key = (a: F1Action): string | null =>
  a.type === 'f1_race'
    ? `f1_race:${a.race}`
    : a.type === 'f1_staff'
      ? `f1_staff:${a.id}:${a.role}`
      : a.type === 'f1_engine'
        ? `f1_engine:${a.id}`
        : a.type === 'f1_title'
          ? `f1_title:${a.id}`
          : a.type === 'f1_facility'
            ? `f1_facility:${a.id}:${a.kind}`
            : null

const team = (s: GameState, id: string) => s.businesses.find((b) => b.id === id && b.f1)
/** Works program: only a team owned by an automaker can build its own power unit. */
export const puProblem = (s: GameState, b: Business) => {
  const p = b.parentId ? s.businesses.find((x) => x.id === b.parentId) : undefined
  if (b.f1?.pu) return 'Already has a power unit program'
  if (p?.type !== 'automaker') return 'Only a team owned by your automaker can build its own power unit'
  if (b.cash + p.cash < PU_BUILD) return `It costs ${fmtMoney(PU_BUILD)} a year for three years`
  return null
}
/** You can race for your own team if you're an F1-level driver. */
export const selfProblem = (s: GameState) => {
  const a = s.athlete
  if (!a || a.sport !== 'f1' || a.stage === 'retired') return 'You need to be a racing driver yourself'
  if (a.series !== 'F1' && a.series !== 'F2') return 'You need to be racing in F2 or F1 to get a superlicence'
  if (a.skill < 55) return 'Your driving isn’t at F1 level yet'
  return null
}

// ---------- Race weekends ----------

/** Owners and partners get paddock passes; flying in costs this. */
export const RACE_TRIP = 150_000
/** Hosting clients in your team's Paddock Club suite: more at the glamour races. */
export const hostCost = (race: number) => (RACES[race]?.host ? 1_500_000 : 500_000)
export const paddockProblem = (s: GameState, host: boolean, race: number): string | null => {
  if (!RACES[race]) return 'No such race'
  if (!myF1(s).length && !stakesOf(s).length) return 'Owners and team partners get paddock passes'
  if (host && !myF1(s).length) return 'Only team owners have a Paddock Club suite to host in'
  const cost = RACE_TRIP + (host ? hostCost(race) : 0)
  if (s.money < cost) return `It costs ${fmtMoney(cost)}`
  return null
}

function raceWeekend(s: GameState, rng: Rng, race: number, host: boolean): Outcome | null {
  if (paddockProblem(s, host, race)) return null
  const r = RACES[race]
  const mine = myF1(s)[0]
  const team = mine ? teamName(mine) : defOf(stakesOf(s)[0].teamId)!.name
  const cost = RACE_TRIP + (host ? hostCost(race) : 0)
  let text = `You flew to ${r.place} for the ${r.name} and watched from ${mine ? `the ${team} pit wall` : `${team}'s garage`}.`
  let fame = r.host ? 2 : 1
  let boost: { businessId: string; mult: number; age: number } | undefined
  let met: ReturnType<typeof introduce> | undefined
  if (host) {
    // Clients and big names in your suite: some of it turns into business.
    const top = [...s.businesses].filter((b) => b.lastYear && b.type !== 'f1_team').sort((a, b) => b.lastYear.revenue - a.lastYear.revenue)[0]
    if (top && rng.chance(0.55)) {
      const mult = 1 + rng.float(0.03, 0.06) + (r.host ? 0.02 : 0)
      boost = { businessId: top.id, mult, age: s.character.age + 1 }
      text += ` Your Paddock Club guests loved it, and one signed a big deal with ${top.name}: about ${Math.round((mult - 1) * 100)}% more revenue next year.`
    } else {
      met = introduce(s, rng, rng.pick(['finance', 'celebrity', 'old_money'] as const), r.host ? 4 : 3, `the ${r.name}`)
      text += ` In your Paddock Club suite you got talking with ${met.name}, who asked for your number.`
    }
    fame += 1
  } else if (rng.chance(0.3)) {
    text += ' A camera caught you celebrating on the pit wall; the clip went everywhere.'
    fame += 2
  }
  return {
    text,
    tone: 'good',
    money: -cost,
    stats: { happiness: r.host ? 8 : 5 },
    apply: (g) => {
      g.renown.fame = clamp(g.renown.fame + fame)
      if (boost) networkOf(g).boost = boost
      if (met) addContact(g, { ...met, id: `c${g.nextId++}` })
    },
  }
}

export function f1Action(s: GameState, rng: Rng, a: F1Action): Outcome | null {
  if (a.type === 'f1_race') return raceWeekend(s, rng, a.race, a.host)
  if (a.type === 'f1_buy') return buyTeam(s, rng, a.teamId, a.payer, a.inhouse, a.mine ?? 1)
  if (a.type === 'f1_apply') return applyEntry(s, rng, a.payer, a.name, a.inhouse)
  if (a.type === 'f1_stake') {
    const t = defOf(a.teamId)
    if (!t?.stake || t.sale !== 'stake' || stakesOf(s).some((k) => k.teamId === t.id)) return null
    const price = stakePrice(s, t.id, t.stake)
    if (s.money < price) return null
    return {
      text: `You bought ${Math.round(t.stake * 100)}% of ${t.name} from ${t.owner} for ${fmtMoney(price)}. A seat at the table, a paddock pass and a share of whatever the team is worth, but no say in running it.`,
      tone: 'good',
      money: -price,
      apply: (g) => void (g.f1Stakes ??= []).push({ teamId: t.id, share: t.stake!, paid: price }),
    }
  }
  if (a.type === 'f1_stake_sell') {
    const k = stakesOf(s).find((x) => x.teamId === a.teamId)
    if (!k) return null
    const value = stakeValue(s, k)
    return {
      text: `You sold your ${Math.round(k.share * 100)}% of ${defOf(k.teamId)!.name} for ${fmtMoney(value)}.`,
      tone: value >= k.paid ? 'good' : 'neutral',
      money: value,
      capitalGain: value - k.paid,
      apply: (g) => void (g.f1Stakes = stakesOf(g).filter((x) => x.teamId !== a.teamId)),
    }
  }
  const b = team(s, a.id)
  if (!b) return null
  const f = b.f1!
  const set = (fn: (x: F1State, y: Business) => void) => (g: GameState) => {
    const y = team(g, a.id)!
    fn(y.f1!, y)
  }
  switch (a.type) {
    case 'f1_spend':
      if (![0.7, 0.85, 1, 1.05].includes(a.spend) || f.spend === a.spend) return null
      return {
        text:
          a.spend > 1
            ? `${teamName(b)} will spend over the budget cap. Faster development, but the FIA audits every team: the odds of getting caught are high.`
            : `${teamName(b)} will spend ${Math.round(a.spend * 100)}% of the budget cap (${fmtMoney(BUDGET_CAP * a.spend)}) on the car.`,
        tone: a.spend > 1 ? 'bad' : 'neutral',
        apply: set((x) => void (x.spend = a.spend)),
      }
    case 'f1_staff': {
      if (a.tier < 0 || a.tier > 3 || f[a.role] === a.tier) return null
      const pay = (a.role === 'principal' ? PRINCIPAL_PAY : TD_PAY)[a.tier]
      return {
        text: `${STAFF_TIERS[a.tier]} ${a.role === 'principal' ? 'team principal' : 'technical director'} joined ${teamName(b)} for ${fmtMoney(pay)} a year.`,
        tone: 'good',
        apply: set((x) => void (x[a.role] = a.tier)),
      }
    }
    case 'f1_facility': {
      const lv = f[a.kind]
      if (lv >= 3) return null
      const cost = FACILITIES[a.kind].cost[lv + 1]
      if (cashFor(s, b) < cost) return null
      return {
        text: `${teamName(b)} is building ${FACILITIES[a.kind].levels[lv + 1].toLowerCase()} for ${fmtMoney(cost)}. Buildings sit outside the budget cap.`,
        tone: 'good',
        apply: set((x, y) => {
          capitalSpend(y, cost)
          x[a.kind] = lv + 1
        }),
      }
    }
    case 'f1_academy':
      if (a.level < 0 || a.level > 2 || f.academy === a.level) return null
      return {
        text: a.level ? `${teamName(b)} set up ${ACADEMY[a.level].name.toLowerCase()} (${fmtMoney(ACADEMY[a.level].cost)} a year).` : `${teamName(b)} closed its academy.`,
        tone: 'neutral',
        apply: set((x) => void (x.academy = a.level)),
      }
    case 'f1_engine':
      if (a.engine === 'own' || a.engine === f.engine || !ENGINES[a.engine]?.customers || f.pu) return null
      return {
        text: `${teamName(b)} signed a deal for ${ENGINES[a.engine].name} power units from next season (${fmtMoney(ENGINE_LEASE)} a year).`,
        tone: 'neutral',
        apply: set((x) => void (x.nextEngine = a.engine)),
      }
    case 'f1_pu': {
      if (puProblem(s, b)) return null
      const p = s.businesses.find((x) => x.id === b.parentId)!
      return {
        text: `${p.name} started building its own F1 power unit at ${teamName(b)}: three years and about ${fmtMoney(PU_BUILD)} a year. When it's done, the team races a works engine, and the know-how flows back to ${p.name}'s road cars.`,
        tone: 'good',
        apply: set((x) => void (x.pu = { rating: clamp(Math.round(74 + p.reputation / 10 + rng.int(-4, 4)), 70, 90), ready: s.character.age + 3, customers: 0 })),
      }
    }
    case 'f1_sign': {
      const d = driverMarket(s).find((x) => x.name === a.name)
      if (!d || (a.seat !== 0 && a.seat !== 1)) return null
      const out = f.drivers[a.seat]
      const payoff = out && !out.you ? Math.round(out.salary * out.years * 0.5) : 0
      return {
        text: `${teamName(b)} signed ${d.name} (rated ${d.rating}) for ${d.years} year${d.years > 1 ? 's' : ''} at ${fmtMoney(d.salary)} a year${d.brings ? `, bringing ${fmtMoney(d.brings)} a year in sponsors` : ''}.${out ? ` ${out.name} is out${payoff ? `, paid off with ${fmtMoney(payoff)}` : ''}.` : ''}`,
        tone: 'good',
        apply: set((x, y) => {
          y.cash -= payoff
          x.drivers[a.seat] = { ...d }
          x.drivers = x.drivers.filter(Boolean)
        }),
      }
    }
    case 'f1_self': {
      if (selfProblem(s) || (a.seat !== 0 && a.seat !== 1)) return null
      const rating = clamp(Math.round(60 + (s.athlete!.skill - 55) * 0.8), 50, 97)
      return {
        text: `You put yourself in ${teamName(b)}'s car. Owner-drivers are rare: your results will speak for themselves.`,
        tone: 'good',
        apply: (g) => {
          const y = team(g, a.id)!
          y.f1!.drivers = y.f1!.drivers.filter((d) => !d.you)
          y.f1!.drivers[a.seat] = { name: `${g.character.firstName} ${g.character.lastName}`, rating, age: g.character.age, salary: 0, years: 99, you: true }
          y.f1!.drivers = y.f1!.drivers.filter(Boolean)
          g.athlete!.series = 'F1'
          g.athlete!.team = teamName(y)
        },
      }
    }
    case 'f1_junior': {
      if (!f.junior || (a.seat !== 0 && a.seat !== 1)) return null
      const j = f.junior
      return {
        text: `${teamName(b)} promoted its junior ${j.name} to a race seat.`,
        tone: 'good',
        apply: set((x) => {
          x.drivers[a.seat] = j
          x.drivers = x.drivers.filter(Boolean)
          delete x.junior
        }),
      }
    }
    case 'f1_title': {
      if (a.own) {
        const o = s.businesses.find((x) => x.id === a.own && x.ownership > 0.5 && x.id !== b.id)
        if (!o) return null
        const yearly = Math.round((110 - (f.last?.pos ?? 9) * 8) * 0.8 * 1e6)
        return {
          text: `${o.name} is now ${f.baseName}'s title sponsor: ${fmtMoney(yearly)} a year for 4 years. The money moves between your own companies, and ${o.name} gets an F1 team carrying its name around the world.`,
          tone: 'good',
          apply: (g) => {
            const y = team(g, a.id)!
            y.f1!.title = { sponsor: o.name, yearly, years: 4, own: o.id }
            g.sponsorships = (g.sponsorships ?? []).filter((d) => d.target !== `f1:${y.id}`)
            g.sponsorships.push({ id: newId(g, 'sp'), payer: o.id, kind: 'naming', target: `f1:${y.id}`, label: `${f.baseName} F1 title sponsor`, yearly, years: 4, activation: 1, reach: 95 })
          },
        }
      }
      const o = titleOffers(s, b).find((x) => x.sponsor === a.sponsor)
      if (!o) return null
      return {
        text: `${o.sponsor} signed on as ${f.baseName}'s title sponsor: ${fmtMoney(o.yearly)} a year for ${o.years} years. The team races as ${o.sponsor} ${f.baseName}.`,
        tone: 'good',
        apply: (g) => {
          const y = team(g, a.id)!
          y.f1!.title = { ...o }
          g.sponsorships = (g.sponsorships ?? []).filter((d) => d.target !== `f1:${y.id}`)
        },
      }
    }
    case 'f1_inhouse': {
      const p = b.parentId ? s.businesses.find((x) => x.id === b.parentId) : undefined
      if (p?.type !== 'automaker' || !!f.inhouse === a.on) return null
      return {
        text: a.on
          ? `${p.name} folded ${f.baseName} into the company as its racing department. Closer to the road-car engineers, cheaper to build an engine, and a bigger halo for the brand.`
          : `${p.name} set ${f.baseName} up as a separate subsidiary. Easier to sell a stake or spin off later.`,
        tone: 'neutral',
        apply: set((x) => {
          if (a.on) x.inhouse = true
          else delete x.inhouse
        }),
      }
    }
  }
  return null
}

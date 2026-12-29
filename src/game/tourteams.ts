import type { Rng } from './rng'
import { WORLD, worldRng } from './rng'
import type { GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'
import { yearOf } from './world'

// The newer team leagues in individual sports, where owners buy a franchise and sign the players:
// - LIV Golf: 13 teams of four. The league started selling team equity in 2025; stars cost a fortune.
// - TGL: Tiger Woods and Rory McIlroy's indoor tech-golf league, six teams owned by big sports names.
// - SailGP: national teams racing identical foiling catamarans; celebrities and funds own them.
// Money comes from the league's central pot, team sponsors and prize money; most of the return is the
// team's value rising as the league grows, and many lose money along the way.

export type TourLeague = 'liv' | 'tgl' | 'sailgp'

export const TOUR_LEAGUES: Record<
  TourLeague,
  {
    name: string
    sport: string
    word: string
    teams: string[]
    price: [number, number]
    roster: number
    /** Yearly running costs besides the players. */
    ops: number
    /** The league's yearly payout to each team: media, tickets, central sponsors. */
    central: number
    /** Team sponsors a mid-table team brings in. */
    sponsors: number
    /** Team prize money by finishing place. */
    prize: number[]
    /** Pay at rating 60; it doubles about every `steep` points. */
    pay: number
    steep: number
    /** Starting a new team, when the league is expanding. */
    expansion?: number
    blurb: string
  }
> = {
  liv: {
    name: 'LIV Golf',
    sport: 'golf',
    word: 'golfers',
    teams: [
      '4Aces GC',
      'Cleeks GC',
      'Crushers GC',
      'Fireballs GC',
      'HyFlyers GC',
      'Iron Heads GC',
      'Legion XIII',
      'Majesticks GC',
      'RangeGoats GC',
      'Ripper GC',
      'Smash GC',
      'Stinger GC',
      'Torque GC',
    ],
    price: [150e6, 300e6],
    roster: 4,
    ops: 12e6,
    central: 18e6,
    sponsors: 14e6,
    prize: [14e6, 7e6, 3e6],
    pay: 600_000,
    steep: 4.5,
    blurb: 'Thirteen teams of four on a world tour of 54-hole events. A captain who wins majors sells the team.',
  },
  tgl: {
    name: 'TGL',
    sport: 'golf',
    word: 'golfers',
    teams: ['Atlanta Drive GC', 'Boston Common Golf', 'Jupiter Links GC', 'Los Angeles Golf Club', 'New York Golf Club', 'The Bay Golf Club'],
    price: [60e6, 120e6],
    roster: 4,
    ops: 6e6,
    central: 9e6,
    sponsors: 6e6,
    prize: [9e6, 4e6],
    pay: 150_000,
    steep: 6,
    expansion: 90e6,
    blurb: 'Prime-time indoor golf in a Florida arena, six teams, Monday nights on ESPN.',
  },
  sailgp: {
    name: 'SailGP',
    sport: 'sailing',
    word: 'sailors',
    teams: [
      'United States SailGP Team',
      'Emirates GBR',
      'Bonds Flying Roos',
      'Black Foils',
      'Los Gallos',
      'DS Automobiles France',
      'Rockwool Denmark',
      'Canada SailGP Team',
      'Germany SailGP Team',
      'Switzerland SailGP Team',
      'Mubadala Brazil',
      'Red Bull Italy',
    ],
    price: [50e6, 100e6],
    roster: 5,
    ops: 18e6,
    central: 8e6,
    sponsors: 12e6,
    prize: [2e6, 1e6, 0.5e6],
    pay: 120_000,
    steep: 8,
    expansion: 70e6,
    blurb: 'Identical foiling catamarans flying at 100 km/h, a dozen national teams, a $2M winner-takes-all final.',
  },
}

export interface TourPlayer {
  name: string
  rating: number
  salary: number
  years: number
}

export interface TourTeam {
  id: string
  league: TourLeague
  name: string
  value: number
  paid: number
  roster: TourPlayer[]
  /** 0-100: fans and sponsors. */
  rep: number
  titles: number
  last?: { place: number; prize: number; sponsors: number; central: number; payroll: number; ops: number; net: number }
  history: number[]
}

export const tourTeamsOf = (s: GameState) => s.tourTeams ?? []
const taken = (s: GameState, league: TourLeague) =>
  new Set(
    tourTeamsOf(s)
      .filter((t) => t.league === league)
      .map((t) => t.name),
  )
export const salaryFor = (league: TourLeague, rating: number) => Math.round(TOUR_LEAGUES[league].pay * 2 ** ((rating - 60) / TOUR_LEAGUES[league].steep))
const keys = Object.keys(TOUR_LEAGUES) as TourLeague[]

/** What each team would cost to buy this year. */
export function teamPrice(s: GameState, league: TourLeague, name: string) {
  const L = TOUR_LEAGUES[league]
  const i = L.teams.indexOf(name)
  const [lo, hi] = L.price
  const rng = worldRng(s, WORLD.tour + keys.indexOf(league) * 100 + i)
  return Math.round((lo + (hi - lo) * rng.next()) / 1e6) * 1e6
}

const FIRST = ['Jake', 'Tom', 'Shane', 'Viktor', 'Ludvig', 'Thomas', 'Joaquín', 'Min-woo', 'Adrian', 'Cam', 'Hideo', 'Ross', 'Nathan', 'Peter', 'Kristian', 'Luke', 'Rasmus', 'Owen']
const LAST = [
  'Calloway',
  'Hensley',
  'Marlow',
  'Brennan',
  'Aberg',
  'Kinsella',
  'Navarro',
  'Thorsen',
  'Pike',
  'Ashford',
  'Delgado',
  'Murata',
  'Quinlan',
  'Reinholt',
  'Vance',
  'Whitlock',
  'Yeo',
  'Strand',
]
const playerName = (rng: Rng) => `${rng.pick(FIRST)} ${rng.pick(LAST)}`

/** Players available to sign this year. */
export function tourMarket(s: GameState, league: TourLeague): TourPlayer[] {
  const rng = worldRng(s, WORLD.tour + 50 + keys.indexOf(league))
  const on = new Set(tourTeamsOf(s).flatMap((t) => t.roster.map((p) => p.name)))
  const out: TourPlayer[] = []
  for (let i = 0; i < 8; i++) {
    const rating = i === 0 ? rng.int(86, 94) : i < 3 ? rng.int(76, 86) : rng.int(62, 78)
    const name = playerName(rng)
    if (on.has(name) || out.some((p) => p.name === name)) continue
    out.push({ name, rating, salary: salaryFor(league, rating), years: rng.int(1, 4) })
  }
  return out.sort((a, b) => b.rating - a.rating)
}

export function buyTourProblem(s: GameState, league: TourLeague, name: string): string | null {
  const L = TOUR_LEAGUES[league]
  if (!L.teams.includes(name)) return 'No such team'
  if (taken(s, league).has(name)) return 'You own it'
  const price = teamPrice(s, league, name)
  if (s.money < price) return `Costs ${fmtMoney(price)}`
  return null
}

function starting(rng: Rng, league: TourLeague): TourPlayer[] {
  return Array.from({ length: TOUR_LEAGUES[league].roster }, () => {
    const r = rng.int(66, 82)
    return { name: playerName(rng), rating: r, salary: salaryFor(league, r), years: rng.int(1, 3) }
  })
}

// ---------- The season ----------

/** Every year: the season, then prize money, sponsors and the league's payout against payroll and running costs. */
export function tourTick(s: GameState, rng: Rng): { income: number; expenses: number } {
  let income = 0
  let expenses = 0
  for (const t of tourTeamsOf(s)) {
    const L = TOUR_LEAGUES[t.league]
    for (const p of t.roster) {
      p.rating = clamp(Math.round(p.rating + rng.int(-2, 2)), 50, 99)
      p.years -= 1
    }
    const gone = t.roster.filter((p) => p.years <= 0)
    t.roster = t.roster.filter((p) => p.years > 0)
    while (t.roster.length < L.roster) {
      const r = rng.int(62, 72)
      t.roster.push({ name: playerName(rng), rating: r, salary: salaryFor(t.league, r), years: 2 })
    }
    if (gone.length) addLog(s, `${gone.map((p) => p.name).join(', ')} left ${t.name}; the team filled the spots with journeymen.`, 'neutral')
    // Best players count most: a star carries a golf team.
    const sorted = [...t.roster].sort((a, b) => b.rating - a.rating)
    const strength = sorted.reduce((a, p, i) => a + p.rating * (i === 0 ? 1.4 : 1), 0) / (sorted.length + 0.4) + rng.float(-4, 4)
    const others = L.teams.length - 1
    let place = 1
    for (let i = 0; i < others; i++) if (73 + rng.float(-8, 8) > strength) place += 1
    const prize = L.prize[place - 1] ?? 0
    const fame = 0.8 + Math.min(100, s.renown.fame) / 300
    const sponsors = Math.round(L.sponsors * (0.6 + t.rep / 120) * fame * (place <= 3 ? 1.15 : 1))
    const payroll = t.roster.reduce((a, p) => a + p.salary, 0)
    const net = L.central + sponsors + prize - payroll - L.ops
    income += L.central + sponsors + prize
    expenses += payroll + L.ops
    t.rep = clamp(Math.round(t.rep + (place <= 3 ? 4 : place > L.teams.length - 3 ? -3 : 0) + (sorted[0].rating >= 88 ? 2 : 0)))
    // Leagues this young grow fast, or stall, then settle to the 1-2% real growth of the big leagues after about 15 years.
    const young = Math.max(0, 1 - (yearOf(s) - 2025) / 15)
    const growth = 0.015 + 0.06 * young + ((s.market.change ?? 0.09) - 0.09) * 0.3 + rng.float(-0.05, 0.05) + (place <= 3 ? 0.01 : place > L.teams.length - 3 ? -0.01 : 0)
    t.value = Math.round(t.value * (1 + growth))
    if (place === 1) {
      t.titles += 1
      s.renown.fame = clamp(s.renown.fame + 2)
      addLog(s, `${t.name} won the ${L.name} team championship.`, 'good')
    }
    t.last = { place, prize, sponsors, central: L.central, payroll, ops: L.ops, net }
    t.history = [...t.history, place].slice(-10)
  }
  return { income, expenses }
}

export const tourValue = (s: GameState) => tourTeamsOf(s).reduce((a, t) => a + t.value, 0)

// ---------- Actions ----------

export type TourAction =
  | { type: 'tour_buy'; league: TourLeague; name: string }
  | { type: 'tour_expand'; league: TourLeague; name: string }
  | { type: 'tour_sign'; id: string; player: string; replace?: string }
  | { type: 'tour_sell'; id: string }

export const TOUR_TYPES = ['tour_buy', 'tour_expand', 'tour_sign', 'tour_sell']

export function tourAction(s: GameState, rng: Rng, a: TourAction): Outcome | null {
  switch (a.type) {
    case 'tour_buy': {
      if (buyTourProblem(s, a.league, a.name)) return null
      const price = teamPrice(s, a.league, a.name)
      const L = TOUR_LEAGUES[a.league]
      return {
        text: `You bought ${a.name} in ${L.name} for ${fmtMoney(price)}. You sign the ${L.word}; the league pays every team a share of its media and sponsor money.`,
        tone: 'good',
        stats: { happiness: 8 },
        money: -price,
        apply: (g) => {
          ;(g.tourTeams ??= []).push({ id: newId(g, 'tour'), league: a.league, name: a.name, value: price, paid: price, roster: starting(rng, a.league), rep: 50, titles: 0, history: [] })
          g.renown.fame = clamp(g.renown.fame + 3)
        },
      }
    }
    case 'tour_expand': {
      const L = TOUR_LEAGUES[a.league]
      const name = a.name.trim()
      if (!L.expansion || !name || s.money < L.expansion || tourTeamsOf(s).some((t) => t.name === name)) return null
      return {
        text: `${L.name} approved your expansion team, ${name}, for ${fmtMoney(L.expansion)}. It plays next season.`,
        tone: 'good',
        stats: { happiness: 8 },
        money: -L.expansion,
        apply: (g) =>
          void (g.tourTeams ??= []).push({ id: newId(g, 'tour'), league: a.league, name, value: L.expansion!, paid: L.expansion!, roster: starting(rng, a.league), rep: 40, titles: 0, history: [] }),
      }
    }
    case 'tour_sign': {
      const t = tourTeamsOf(s).find((x) => x.id === a.id)
      const p = t && tourMarket(s, t.league).find((x) => x.name === a.player)
      if (!t || !p) return null
      const full = t.roster.length >= TOUR_LEAGUES[t.league].roster
      const out = full ? t.roster.find((x) => x.name === a.replace) : undefined
      if (full && !out) return null
      const payoff = out ? Math.round(out.salary * out.years * 0.5) : 0
      if (s.money < payoff) return null
      return {
        text: `${t.name} signed ${p.name} (rated ${p.rating}) for ${p.years} year${p.years > 1 ? 's' : ''} at ${fmtMoney(p.salary)} a year.${out ? ` ${out.name} was bought out for ${fmtMoney(payoff)}.` : ''}`,
        tone: 'good',
        money: -payoff,
        apply: (g) => {
          const x = tourTeamsOf(g).find((y) => y.id === a.id)!
          x.roster = x.roster.filter((y) => y.name !== out?.name)
          x.roster.push({ ...p })
        },
      }
    }
    case 'tour_sell': {
      const t = tourTeamsOf(s).find((x) => x.id === a.id)
      if (!t) return null
      return {
        text: `You sold ${t.name} for ${fmtMoney(t.value)}.`,
        tone: t.value >= t.paid ? 'good' : 'neutral',
        money: t.value,
        capitalGain: t.value - t.paid,
        apply: (g) => void (g.tourTeams = tourTeamsOf(g).filter((x) => x.id !== a.id)),
      }
    }
  }
}

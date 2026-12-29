import { COMPANIES } from './companies'
import { CITIES } from './places'
import { hasLocalTv, localTv, networkCost } from './frontoffice'
import type { Outlet } from './media'
import type { Rng } from './rng'
import { runs, shareOf, sportsOf, type Team } from './sports'
import type { Business, GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'
import { cashFor } from './divisions'

// What a real media company does besides owning outlets: regional sports networks for teams,
// national sports rights, shows that become a library, and carriage deals with cable and streaming.

export interface Show {
  id: string
  name: string
  tier: ShowTier
  outletId: string
  budget: number
  /** Year it was ordered; it airs the next year. */
  ordered: number
  /** Paid for and shot; it premieres the next year. */
  made?: boolean
  /** Set once it has aired. */
  result?: 'hit' | 'solid' | 'flop'
  seasons: number
}

export interface RightsDeal {
  pkg: string
  outletId: string
  fee: number
  /** Last season covered. */
  until: number
}

/** A show that's off the air, for the company's record. */
export interface PastShow {
  name: string
  tier: ShowTier
  outlet: string
  result?: Show['result']
  seasons: number
  /** Why it ended: flopped, ran its course or canceled. */
  how: 'flop' | 'ended' | 'canceled'
  year: number
}

export interface MediaCo {
  shows: Show[]
  /** The last shows that went off the air, newest last. */
  past?: PastShow[]
  /** What the finished shows and films are worth: it earns licensing money and fades. */
  library: number
  rights: RightsDeal[]
  /** Packages you already bid on this cycle, by package id: the year of the bid. */
  bids: Record<string, number>
  last?: {
    content: number
    licensing: number
    rights: number
    rightsAds: number
    /** Extra cable and subscription fees distributors pay for a channel with big games. */
    rightsCarriage?: number
  }
}

export interface Carriage {
  distributor: string
  /** 1 = standard fee per subscriber. */
  rate: number
  until: number
  /** The year it went dark on a distributor. */
  blackout?: number
}

const yearOf = (s: GameState) => s.character.birthYear + s.character.age
const company = (s: GameState, id: string) => s.businesses.find((b) => b.id === id && b.type === 'media_company')
export const mediacoOf = (b: Business): MediaCo => b.mediaco ?? { shows: [], library: 0, rights: [], bids: {} }
const ensure = (b: Business) => (b.mediaco ??= { shows: [], library: 0, rights: [], bids: {} })
const findOutlet = (b: Business, id: string) => b.outlets?.find((o) => o.id === id)
const runProblem = (s: GameState, b: Business | undefined, cost = 0): string | null => {
  if (!b) return 'Pick a media company.'
  if (!b.ceo) return `Only the CEO of ${b.name} can do that.`
  if (cost && cashFor(s, b) < cost) return `${b.name} needs ${fmtMoney(cost)} in cash (it has ${fmtMoney(Math.max(0, b.cash))}).`
  return null
}

// ---------- Regional sports networks ----------

/** What a network pays a team each year for its local games: the going rate, above a plain cable deal. */
export const rightsFee = (t: Team) => Math.round(localTv(t) * 1.5)
const winShare = (t: Team) => (t.season ? t.season.wins / Math.max(1, t.season.wins + t.season.losses) : 0.5)
const teamIn = (s: GameState, id: string) => sportsOf(s).teams.find((t) => t.id === id)
const stateOf = (t: Team) => (t.city ? CITIES[t.city]?.state : undefined)
/** Networks owned by your media companies, with the company. */
export const networksOf = (s: GameState) => s.businesses.filter((b) => b.type === 'media_company').flatMap((b) => (b.outlets ?? []).filter((o) => o.kind === 'sports_network').map((o) => ({ o, b })))

export function networkMoveProblem(s: GameState, teamId: string, bizId: string): string | null {
  const t = teamIn(s, teamId)
  const b = company(s, bizId)
  if (!t || !runs(t) || !t.fo) return 'You have to run the team.'
  if (!t.fo.network || t.fo.network.outletId) return `${t.name} has no network of its own to sell.`
  return runProblem(s, b, networkValue(t))
}
/** What a team's own network would sell for: about 20 years of the team's local TV money, so YES-sized in New York. */
export const networkValue = (t: Team) => Math.round(localTv(t) * 20)
/** What a team's own network added to the team's value when it launched. */
export const launchAdd = (t: Team) => Math.round(networkCost(t) * 1.2)

/** Your media company buys the team's network. You get your share of the price, the team gets a rights fee from then on. */
export function moveNetwork(s: GameState, teamId: string, bizId: string): Outcome | null {
  if (networkMoveProblem(s, teamId, bizId)) return null
  const t = teamIn(s, teamId)!
  const b = company(s, bizId)!
  const v = networkValue(t)
  const mine = Math.round(v * shareOf(t))
  const basis = Math.round(launchAdd(t) * shareOf(t))
  return {
    text: `${b.name} bought ${t.fo!.network!.name} from the ${t.name} for ${fmtMoney(v)}. Your share is ${fmtMoney(mine)}. The team now gets ${fmtMoney(rightsFee(t))} a year for its games, and the network's ads and cable fees run through ${b.name}.`,
    tone: 'good',
    money: mine,
    capitalGain: mine - basis,
    apply: (g) => {
      const x = teamIn(g, teamId)!
      const c = company(g, bizId)!
      const id = newId(g, 'outlet')
      c.cash -= v
      c.period.capex += v
      ;(c.outlets ??= []).push(networkOutlet(g, x, id, x.fo!.network!.name, v))
      x.value = Math.max(0, x.value - launchAdd(x))
      x.fo!.network = { ...x.fo!.network!, outletId: id, bizId }
    },
  }
}

function networkOutlet(g: GameState, t: Team, id: string, name: string, value: number): Outlet {
  return {
    id,
    name,
    kind: 'sports_network',
    value,
    boughtFor: value,
    since: g.character.age,
    audience: clamp(25 + t.fans / 2),
    quality: 55,
    slant: 'straight',
    teams: [t.id],
    carriage: {
      distributor: pickDistributor(g, id),
      rate: 1,
      until: yearOf(g) + 4,
    },
    lastYear: { revenue: 0, costs: 0, profit: 0 },
  }
}

export function networkLaunchProblem(s: GameState, teamId: string, bizId: string): string | null {
  const t = teamIn(s, teamId)
  const b = company(s, bizId)
  if (!t || !runs(t) || !t.fo) return 'You have to run the team.'
  if (!hasLocalTv(t)) return 'This league sells every game nationally. There are no local games to put on a network.'
  if (t.fo.network) return `${t.name} already has ${t.fo.network.name}.`
  return runProblem(s, b, networkCost(t))
}

/** Your media company starts a network for one of your teams. The company pays; the team gets a rights fee. */
export function launchNetwork(s: GameState, teamId: string, bizId: string, name?: string): Outcome | null {
  if (networkLaunchProblem(s, teamId, bizId)) return null
  const t = teamIn(s, teamId)!
  const b = company(s, bizId)!
  const cost = networkCost(t)
  const title = name?.trim() || `${t.name.split(' ').slice(-1)[0]} Network`
  return {
    text: `${b.name} launched ${title} for ${fmtMoney(cost)}. The ${t.name}' local games are on it, and the team gets ${fmtMoney(rightsFee(t))} a year for them.`,
    tone: 'good',
    apply: (g) => {
      const x = teamIn(g, teamId)!
      const c = company(g, bizId)!
      const id = newId(g, 'outlet')
      c.cash -= cost
      c.period.capex += cost
      ;(c.outlets ??= []).push(networkOutlet(g, x, id, title, cost))
      x.fo!.tv = 'network'
      x.fo!.network = { name: title, built: yearOf(g), outletId: id, bizId }
    },
  }
}

/** Teams a network could add: ones you run, with local games, in the same state, not already on a company network. */
export function carryCandidates(s: GameState, o: Outlet): Team[] {
  const first = (o.teams ?? []).map((id) => teamIn(s, id)).find(Boolean)
  const st = first ? stateOf(first) : undefined
  return sportsOf(s).teams.filter((t) => runs(t) && t.fo && hasLocalTv(t) && !t.fo.network?.outletId && !(o.teams ?? []).includes(t.id) && (!st || stateOf(t) === st))
}

export function carryProblem(s: GameState, outletId: string, teamId: string): string | null {
  const at = networksOf(s).find((x) => x.o.id === outletId)
  if (!at) return 'No such network.'
  if (runProblem(s, at.b)) return runProblem(s, at.b)
  const t = teamIn(s, teamId)
  if (!t || !carryCandidates(s, at.o).includes(t)) return 'Only a team you run with local games in the same state, not already on a company network.'
  return null
}

/** Another of your teams moves its local games onto the network, like the Nets joining the Yankees on YES. */
export function carryTeam(s: GameState, outletId: string, teamId: string): Outcome | null {
  if (carryProblem(s, outletId, teamId)) return null
  const { o, b } = networksOf(s).find((x) => x.o.id === outletId)!
  const t = teamIn(s, teamId)!
  const own = t.fo!.network
  return {
    text: `The ${t.name}' local games moved to ${o.name}. The team gets ${fmtMoney(rightsFee(t))} a year from ${b.name}.${own ? ` ${own.name} shut down and its viewers came along.` : ''}`,
    tone: 'good',
    apply: (g) => {
      const x = teamIn(g, teamId)!
      const net = networksOf(g).find((y) => y.o.id === outletId)!.o
      net.teams = [...(net.teams ?? []), teamId]
      net.audience = clamp(net.audience + 6)
      if (own) {
        // The old channel's worth goes with its viewers.
        net.value += launchAdd(x)
        x.value = Math.max(0, x.value - launchAdd(x))
      }
      x.fo!.tv = 'network'
      x.fo!.network = {
        name: net.name,
        built: yearOf(g),
        outletId,
        bizId: b.id,
      }
    },
  }
}

/** A team leaving a company network: the network loses its games. */
export function dropTeam(g: GameState, teamId: string) {
  for (const { o } of networksOf(g)) if (o.teams?.includes(teamId)) o.teams = o.teams.filter((x) => x !== teamId)
}

/** A regional sports network's year: ads and cable fees ride on how the teams play; the teams get their fees. */
export function networkYear(s: GameState, o: Outlet, rng: Rng): { revenue: number; costs: number } {
  const teams = (o.teams ?? []).map((id) => teamIn(s, id)).filter((t): t is Team => !!t && t.fo?.network?.outletId === o.id)
  if (teams.length !== (o.teams ?? []).length) {
    const left = (o.teams ?? []).length - teams.length
    o.teams = teams.map((t) => t.id)
    addLog(s, `${o.name} lost the local games of ${left} team${left > 1 ? 's' : ''}.`, 'bad')
  }
  const rate = carriageRate(s, o)
  let revenue = 0
  let costs = 0
  for (const t of teams) {
    const local = localTv(t)
    revenue += Math.round(local * 3.6 * (0.7 + winShare(t) * 0.8) * (0.8 + o.quality / 250) * rate * rng.float(0.92, 1.08))
    costs += rightsFee(t) + Math.round(local * 0.9)
  }
  // A network with no games left still has costs and a sliver of shoulder programming.
  if (!teams.length) {
    revenue = Math.round(o.value * 0.03)
    costs = Math.round(o.value * 0.06)
  }
  o.lastYear = { revenue, costs, profit: revenue - costs }
  o.audience = clamp(o.audience + (teams.length ? (avg(teams.map(winShare)) - 0.5) * 12 : -8) + rng.int(-2, 2))
  o.quality = clamp(o.quality - 2)
  const fair = teams.reduce((sum, t) => sum + networkValue(t), 0)
  o.value = Math.max(Math.round(fair * 0.3), Math.round(o.value + ((fair || o.value * 0.5) - o.value) * 0.25 + (revenue - costs) * 2))
  return { revenue, costs }
}
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

// ---------- Carriage: cable and streaming bundles that pay a fee per subscriber ----------

export const DISTRIBUTORS = ['Comcast Xfinity', 'Charter Spectrum', 'DirecTV', 'YouTube TV', 'Dish', 'Cox', 'Hulu + Live TV']
const pickDistributor = (s: GameState, id: string) => DISTRIBUTORS[[...id].reduce((a, c) => a + c.charCodeAt(0), s.character.age) % DISTRIBUTORS.length]
/** Outlets that live on carriage fees. */
export const carried = (o: Outlet) => o.kind === 'tv' || o.kind === 'sports_network'

export type CarriageAsk = 'take' | 'push' | 'hardball'
export const ASKS: Record<CarriageAsk, { label: string; raise: number; dark: number; blurb: string }> = {
  take: {
    label: 'Take their offer',
    raise: 0.03,
    dark: 0,
    blurb: 'A small raise, no fight.',
  },
  push: {
    label: 'Push for more',
    raise: 0.12,
    dark: 0.25,
    blurb: 'A real raise, and some chance they pull you off the lineup for a while.',
  },
  hardball: {
    label: 'Play hardball',
    raise: 0.25,
    dark: 0.55,
    blurb: 'A huge raise if they blink. If they don’t, you go dark and lose viewers.',
  },
}
/** Must-see sports make a channel hard to drop. */
export const leverage = (b: Business, o: Outlet) => (o.kind === 'sports_network' ? 0.1 : 0) + mediacoOf(b).rights.filter((r) => r.outletId === o.id).length * 0.08 + Math.max(0, o.audience - 60) / 200
export const carriageRate = (s: GameState, o: Outlet) => (o.carriage ? o.carriage.rate * (o.carriage.blackout === yearOf(s) ? 0.65 : 1) : 1)
export const carriageDue = (s: GameState, o: Outlet) => !!o.carriage && o.carriage.until <= yearOf(s)

export function carriageProblem(s: GameState, bizId: string, outletId: string): string | null {
  const b = company(s, bizId)
  const p = runProblem(s, b)
  if (p) return p
  const o = findOutlet(b!, outletId)
  if (!o?.carriage) return 'Only cable channels have carriage deals.'
  if (!carriageDue(s, o)) return `The deal with ${o.carriage.distributor} runs through ${o.carriage.until}.`
  return null
}

export function renewCarriage(s: GameState, rng: Rng, bizId: string, outletId: string, ask: CarriageAsk): Outcome | null {
  if (carriageProblem(s, bizId, outletId)) return null
  const b = company(s, bizId)!
  const o = findOutlet(b, outletId)!
  const c = o.carriage!
  const a = ASKS[ask]
  const dark = rng.chance(Math.max(0, a.dark - leverage(b, o)))
  const years = rng.int(3, 5)
  return dark
    ? {
        text: `${c.distributor} called your bluff and dropped ${o.name} for part of the year. You got most of the raise in the end, but lost viewers.`,
        tone: 'bad',
        apply: (g) => {
          const x = findOutlet(company(g, bizId)!, outletId)!
          x.carriage = {
            distributor: c.distributor,
            rate: Math.round(c.rate * (1 + a.raise * 0.6) * 1000) / 1000,
            until: yearOf(g) + years,
            blackout: yearOf(g) + 1,
          }
          x.audience = clamp(x.audience - 6)
        },
      }
    : {
        text: `${c.distributor} renewed ${o.name} for ${years} years, ${Math.round(a.raise * 100)}% more per subscriber.`,
        tone: 'good',
        apply: (g) => {
          const x = findOutlet(company(g, bizId)!, outletId)!
          x.carriage = {
            distributor: c.distributor,
            rate: Math.round(c.rate * (1 + a.raise) * 1000) / 1000,
            until: yearOf(g) + years,
          }
        },
      }
}

// ---------- National sports rights ----------

export interface RightsPackage {
  id: string
  label: string
  league: string
  /** Real holder, a company id. */
  holder: string
  /** Yearly fee in the current real deal. */
  fee: number
  /** Last season of the current real deal, and how long deals run. */
  ends: number
  term: number
  /** Streaming services can win this one too. */
  stream: boolean
  /** Audience the league wants on the carrying outlet. */
  reach: number
}

const pkg = (id: string, label: string, league: string, holder: string, fee: number, ends: number, term: number, stream: boolean, reach: number): RightsPackage => ({
  id,
  label,
  league,
  holder,
  fee,
  ends,
  term,
  stream,
  reach,
})
export const PACKAGES: RightsPackage[] = [
  pkg('nfl_mnf', 'Monday Night Football', 'NFL', 'disney', 2.7e9, 2033, 11, false, 70),
  pkg('nfl_afc', 'NFL Sunday afternoons (AFC)', 'NFL', 'paramount', 2.1e9, 2033, 11, false, 70),
  pkg('nfl_nfc', 'NFL Sunday afternoons (NFC)', 'NFL', 'fox', 2.25e9, 2033, 11, false, 70),
  pkg('nfl_snf', 'Sunday Night Football', 'NFL', 'comcast', 2e9, 2033, 11, false, 70),
  pkg('nfl_tnf', 'Thursday Night Football', 'NFL', 'amazon', 1e9, 2033, 11, true, 60),
  pkg('nfl_sunday_ticket', 'NFL Sunday Ticket', 'NFL', 'alphabet', 2e9, 2029, 7, true, 55),
  pkg('nba_espn', 'NBA on ESPN and ABC', 'NBA', 'disney', 2.6e9, 2036, 11, false, 60),
  pkg('nba_nbc', 'NBA on NBC', 'NBA', 'comcast', 2.5e9, 2036, 11, false, 60),
  pkg('nba_prime', 'NBA on Prime Video', 'NBA', 'amazon', 1.8e9, 2036, 11, true, 55),
  pkg('mlb_fox', 'MLB on Fox (World Series)', 'MLB', 'fox', 7.3e8, 2028, 7, false, 55),
  pkg('mlb_espn', 'MLB on ESPN', 'MLB', 'disney', 5.5e8, 2028, 7, false, 45),
  pkg('mlb_netflix', 'MLB Home Run Derby and opening night', 'MLB', 'netflix', 5e7, 2028, 3, true, 40),
  pkg('nhl_espn', 'NHL on ESPN and ABC', 'NHL', 'disney', 4e8, 2028, 7, false, 45),
  pkg('nhl_tnt', 'NHL on TNT', 'NHL', 'wbd', 2.25e8, 2028, 7, false, 40),
  pkg('cfp', 'College Football Playoff', 'College football', 'disney', 1.3e9, 2031, 6, false, 60),
  pkg('big_ten', 'Big Ten football and basketball', 'College', 'fox', 1.2e9, 2030, 7, false, 50),
  pkg('march_madness', 'March Madness', 'College basketball', 'paramount', 1.1e9, 2032, 8, false, 55),
  pkg('olympics', 'The Olympics (US)', 'Olympics', 'comcast', 1.2e9, 2036, 8, false, 65),
  pkg('world_cup', 'FIFA World Cup (US, English)', 'FIFA', 'fox', 2e8, 2026, 4, false, 50),
  pkg('premier_league', 'Premier League (US)', 'Premier League', 'comcast', 4.5e8, 2028, 6, true, 40),
  pkg('ucl', 'Champions League (US)', 'UEFA', 'paramount', 2.5e8, 2030, 6, true, 35),
  pkg('ufc', 'UFC', 'UFC', 'paramount', 7.7e8, 2032, 7, true, 40),
  pkg('f1', 'Formula 1 (US)', 'F1', 'apple', 1.4e8, 2030, 5, true, 30),
  pkg('mls', 'MLS Season Pass', 'MLS', 'apple', 2.5e8, 2032, 10, true, 25),
  pkg('wnba', 'WNBA', 'WNBA', 'disney', 2e8, 2036, 11, false, 30),
  pkg('pga', 'PGA Tour', 'PGA Tour', 'paramount', 7e8, 2030, 9, false, 40),
  pkg('nascar', 'NASCAR', 'NASCAR', 'fox', 2.3e8, 2031, 7, false, 35),
]
export const packageOf = (id: string) => PACKAGES.find((p) => p.id === id)
/** The season the current deal ends, in a given year: real deals roll over every `term` years. */
export const dealEnds = (p: RightsPackage, year: number) => p.ends + Math.ceil((year - p.ends) / p.term) * p.term
/** A package is up for bids in the last year of its deal. */
export const isUp = (p: RightsPackage, year: number) => dealEnds(p, year) === year

/** Who holds it now, and for how much. Rights you lost or let go are remembered in s.mediaRights. */
export function holderOf(s: GameState, p: RightsPackage): { name: string; fee: number; mine?: { b: Business; d: RightsDeal } } {
  for (const b of s.businesses) {
    const d = b.mediaco?.rights.find((r) => r.pkg === p.id)
    if (d) return { name: b.name, fee: d.fee, mine: { b, d } }
  }
  const o = s.mediaRights?.[p.id]
  const id = o?.holder ?? p.holder
  // Deals renew a little higher every cycle (the game has no inflation, so this is real growth only).
  const end = o ? o.from - 1 + p.term : p.ends
  const cycles = Math.max(0, Math.ceil((yearOf(s) - end) / p.term))
  return {
    name: COMPANIES[id]?.short ?? id,
    fee: Math.round(((o?.fee ?? p.fee) * 1.05 ** cycles) / 1e6) * 1e6,
  }
}
/** What the league expects in the next deal: rights keep getting pricier. */
export const askingFee = (s: GameState, p: RightsPackage) => Math.round((holderOf(s, p).fee * 1.15) / 1e6) * 1e6

/** How many packages one outlet has room for in its schedule. */
// Regional sports networks show their own teams' local games; national packages need a national channel.
export const SLOTS: Partial<Record<Outlet['kind'], number>> = { tv: 3, streaming: 2 }
/** Outlets that can carry a package: TV networks, and streaming services when the league allows it. */
export const carriers = (b: Business, p: RightsPackage) => (b.outlets ?? []).filter((o) => o.kind === 'tv' || (p.stream && o.kind === 'streaming'))

export function bidProblem(s: GameState, bizId: string, pkgId: string, outletId: string, bid: number): string | null {
  const b = company(s, bizId)
  const p = packageOf(pkgId)
  if (!p) return 'No such package.'
  const yr = yearOf(s)
  if (!isUp(p, yr)) return `The ${p.label} deal runs through ${dealEnds(p, yr)}. The league takes bids in its last year.`
  if (mediacoOf(b ?? ({} as Business)).bids[pkgId] === yr) return 'You already made your bid this time around.'
  const p0 = runProblem(s, b)
  if (p0) return p0
  const o = findOutlet(b!, outletId)
  if (!o || !carriers(b!, p).includes(o))
    return o?.kind === 'sports_network'
      ? `${o.name} is a regional network: it only shows its own teams' local games. National packages need a TV network${p.stream ? ' or streaming service' : ''}.`
      : p.stream
        ? 'Needs a TV network or streaming service to carry it.'
        : 'The league wants it on a TV network.'
  if (o.audience < p.reach - 20) return `${p.league} wants a bigger audience: ${o.name} has ${o.audience}, they look for about ${p.reach}.`
  const slots = SLOTS[o.kind] ?? 0
  const on = mediacoOf(b!).rights.filter((r) => r.outletId === o.id && r.pkg !== pkgId).length
  if (on >= slots) return `${o.name} has no room for more games: it already carries ${on} package${on > 1 ? 's' : ''}. Put it on another channel or let one go.`
  // Leagues check you can pay every fee you've signed up for, not just this one.
  const owed =
    mediacoOf(b!)
      .rights.filter((r) => r.pkg !== pkgId)
      .reduce((sum, r) => sum + r.fee, 0) + bid
  if (cashFor(s, b!) < owed * 0.25) return `Leagues want proof you can pay: ${b!.name} needs a quarter of a year's rights fees (${fmtMoney(owed * 0.25)}, counting the ones it already pays) in cash.`
  return null
}

/** The odds a league takes your bid, from how it compares with what they expect and how many people would watch. */
export function bidOdds(s: GameState, b: Business, p: RightsPackage, o: Outlet, bid: number) {
  const ratio = bid / askingFee(s, p)
  if (ratio < 0.9) return 0
  const incumbent = holderOf(s, p).mine?.b.id === b.id ? 0.15 : 0
  return Math.max(0, Math.min(0.85, 0.1 + (ratio - 1) * 1.6 + (o.audience - p.reach) / 200 + incumbent))
}

export function bidRights(s: GameState, rng: Rng, bizId: string, pkgId: string, outletId: string, bid: number): Outcome | null {
  if (bidProblem(s, bizId, pkgId, outletId, bid)) return null
  const b = company(s, bizId)!
  const p = packageOf(pkgId)!
  const o = findOutlet(b, outletId)!
  const yr = yearOf(s)
  const before = holderOf(s, p)
  const won = rng.chance(bidOdds(s, b, p, o, bid))
  const until = yr + p.term
  if (won)
    return {
      text: `${p.league} picked ${b.name}. ${p.label} moves to ${o.name} for ${p.term} seasons at ${fmtMoney(bid)} a year.`,
      tone: 'good',
      apply: (g) => {
        const c = company(g, bizId)!
        for (const x of g.businesses) if (x.mediaco) x.mediaco.rights = x.mediaco.rights.filter((r) => r.pkg !== pkgId)
        const m = ensure(c)
        m.bids[pkgId] = yr
        m.rights.push({ pkg: pkgId, outletId, fee: bid, until })
        if (g.mediaRights) delete g.mediaRights[pkgId]
        const x = findOutlet(c, outletId)!
        x.audience = clamp(x.audience + 10)
        g.renown.fame = clamp(g.renown.fame + 2)
      },
    }
  const rivals = ['disney', 'comcast', 'fox', 'paramount', 'wbd', 'amazon', 'netflix', 'apple', 'alphabet'].filter((id) => p.stream || !['amazon', 'netflix', 'apple', 'alphabet'].includes(id))
  const winner = before.mine ? rng.pick(rivals) : rng.chance(0.75) ? (s.mediaRights?.[p.id]?.holder ?? p.holder) : rng.pick(rivals)
  const fee = Math.round(Math.max(bid * rng.float(1.02, 1.15), askingFee(s, p) * rng.float(0.95, 1.1)) / 1e6) * 1e6
  return {
    text: `${p.league} went with ${COMPANIES[winner]?.short ?? winner} at ${fmtMoney(fee)} a year.${before.mine ? ` ${p.label} leaves ${before.mine.b.name} after this season.` : ''}`,
    tone: 'bad',
    apply: (g) => {
      ensure(company(g, bizId)!).bids[pkgId] = yr
      ;(g.mediaRights ??= {})[pkgId] = { holder: winner, fee, from: yr + 1 }
    },
  }
}

/** Packages that ended: renewed by whoever has them unless you bid. Your own expire if you didn't win them back. */
function rightsTick(s: GameState, b: Business, rng: Rng) {
  const m = b.mediaco
  if (!m) return
  const yr = yearOf(s)
  for (const d of [...m.rights])
    if (d.until < yr) {
      m.rights = m.rights.filter((x) => x !== d)
      const p = packageOf(d.pkg)
      if (!p) continue
      if (!((s.mediaRights?.[p.id]?.from ?? 0) > d.until - p.term))
        (s.mediaRights ??= {})[p.id] = {
          holder: rng.pick(['disney', 'comcast', 'fox', 'paramount']),
          fee: Math.round(d.fee * 1.25),
          from: yr,
        }
      addLog(s, `${p.label} left ${b.name}: the deal ran out and you didn't win it back.`, 'bad')
    } else if (!findOutlet(b, d.outletId)) {
      // The carrying outlet was sold: games move to another one that can carry them, or the league takes them back.
      const p = packageOf(d.pkg)
      const next = p && carriers(b, p)[0]
      if (next) d.outletId = next.id
      else m.rights = m.rights.filter((x) => x !== d)
    }
}

// ---------- Shows and the library ----------

export type ShowTier = 'reality' | 'talk' | 'comedy' | 'drama' | 'franchise'
export const TIERS: Record<ShowTier, { label: string; budget: number; base: number; blurb: string; big?: boolean }> = {
  reality: {
    label: 'Reality show',
    budget: 8e6,
    base: 48,
    blurb: 'Cheap and quick. Hits are common, and nobody rewatches them.',
  },
  talk: {
    label: 'Talk or news show',
    budget: 15e6,
    base: 45,
    blurb: 'A host and a desk. Steady, and good for the brand.',
  },
  comedy: {
    label: 'Comedy series',
    budget: 40e6,
    base: 40,
    blurb: 'A sitcom that hits runs for years in reruns.',
  },
  drama: {
    label: 'Prestige drama',
    budget: 120e6,
    base: 38,
    blurb: 'Awards bait. Expensive, and a hit makes the whole outlet.',
  },
  franchise: {
    label: 'Franchise film or series',
    budget: 300e6,
    base: 42,
    blurb: 'Superheroes, sci-fi, a known story. Huge budget, huge upside.',
    big: true,
  },
}
const LIBRARY: Record<ShowTier, number> = {
  reality: 0.15,
  talk: 0.1,
  comedy: 0.9,
  drama: 1,
  franchise: 1.1,
}
const TITLES_A = ['The', 'Last', 'Silver', 'Hollow', 'Broken', 'Golden', 'Wild', 'Night', 'Little', 'Dark', 'Crown', 'Blue', 'Iron', 'Lucky']
const TITLES_B = ['Harbor', 'Kingdom', 'Ranch', 'City', 'Kitchen', 'Island', 'Empire', 'Signal', 'Ledger', 'Coast', 'Heights', 'Line', 'House', 'Season']
export const showName = (rng: Rng) => `${rng.pick(TITLES_A)} ${rng.pick(TITLES_B)}`
/** Outlets that make shows. */
export const studios = (b: Business) => (b.outlets ?? []).filter((o) => o.kind === 'tv' || o.kind === 'streaming')

export function showProblem(s: GameState, bizId: string, outletId: string, tier: ShowTier): string | null {
  const b = company(s, bizId)
  const p = runProblem(s, b)
  if (p) return p
  const o = findOutlet(b!, outletId)
  if (!o || !studios(b!).includes(o)) return 'Shows go on a TV network or streaming service.'
  const yr = yearOf(s)
  if (mediacoOf(b!).shows.filter((x) => x.outletId === outletId && x.ordered === yr).length >= 4) return `${o.name} already ordered four shows this year.`
  const owed = mediacoOf(b!)
    .shows.filter((x) => x.ordered === yr)
    .reduce((sum, x) => sum + x.budget, 0)
  if (cashFor(s, b!) < owed + TIERS[tier].budget) return `${b!.name} needs ${fmtMoney(owed + TIERS[tier].budget)} in cash to pay for this year's orders.`
  return null
}

export function orderShow(s: GameState, rng: Rng, bizId: string, outletId: string, tier: ShowTier, name?: string): Outcome | null {
  if (showProblem(s, bizId, outletId, tier)) return null
  const b = company(s, bizId)!
  const o = findOutlet(b, outletId)!
  const title = name?.trim() || showName(rng)
  return {
    text: `${o.name} ordered ${title}, ${TIERS[tier].label.toLowerCase()}, for ${fmtMoney(TIERS[tier].budget)}. It premieres next year.`,
    tone: 'neutral',
    apply: (g) => {
      ensure(company(g, bizId)!).shows.push({
        id: newId(g, 'show'),
        name: title,
        tier,
        outletId,
        budget: TIERS[tier].budget,
        ordered: yearOf(g),
        seasons: 0,
      })
    },
  }
}

export function cancelShow(s: GameState, bizId: string, showId: string): Outcome | null {
  const b = company(s, bizId)
  const x = b?.mediaco?.shows.find((y) => y.id === showId)
  if (!b || !x || runProblem(s, b)) return null
  return {
    text: `${b.name} canceled ${x.name}.`,
    tone: 'neutral',
    apply: (g) => {
      const c = company(g, bizId)!
      const y = ensure(c).shows.find((z) => z.id === showId)
      if (y) retire(g, c, y, 'canceled')
    },
  }
}

function retire(s: GameState, b: Business, x: Show, how: PastShow['how']) {
  const m = ensure(b)
  m.shows = m.shows.filter((y) => y.id !== x.id)
  const outlet = findOutlet(b, x.outletId)?.name ?? '-'
  m.past = [...(m.past ?? []), { name: x.name, tier: x.tier, outlet, result: x.result, seasons: x.seasons, how, year: yearOf(s) }].slice(-15)
}

/** The odds a new show is a hit, from the outlet's quality and the content budget. */
export const hitOdds = (o: Outlet, tier: ShowTier, lever?: string) =>
  Math.max(0.05, Math.min(0.6, (TIERS[tier].base + (o.quality - 50) * 0.5 + (lever === 'prestige' ? 6 : lever === 'lean' ? -6 : 0) - 20) / 100))

/** Shows, the library and sports rights for one year. Returns money in and out for the company's books. */
export function mediacoYear(s: GameState, b: Business, rng: Rng, lever?: string): { revenue: number; costs: number } {
  rightsTick(s, b, rng)
  const m = b.mediaco
  let content = 0
  let showRevenue = 0
  if (m) {
    for (const x of [...m.shows]) {
      const o = findOutlet(b, x.outletId) ?? studios(b)[0]
      if (!o) {
        m.shows = m.shows.filter((y) => y !== x)
        continue
      }
      x.outletId = o.id
      if (!x.made) {
        // Made this year, on the books this year.
        content += x.budget
        x.made = true
        continue
      }
      if (!x.result) {
        const roll = rng.next()
        const p = hitOdds(o, x.tier, lever)
        x.result = roll < p ? 'hit' : roll < p + 0.4 ? 'solid' : 'flop'
        x.seasons = 1
        const lift = { hit: 8, solid: 2, flop: -1 }[x.result] * (TIERS[x.tier].big ? 1.5 : 1)
        o.audience = clamp(o.audience + lift)
        m.library += Math.round(x.budget * LIBRARY[x.tier] * { hit: 1.2, solid: 0.5, flop: 0.1 }[x.result])
        showRevenue += Math.round(x.budget * { hit: 1.3, solid: 0.75, flop: 0.3 }[x.result])
        addLog(
          s,
          `${x.name} premiered on ${o.name}: ${x.result === 'hit' ? 'a hit' : x.result === 'solid' ? 'a solid show' : 'a flop'}.`,
          x.result === 'flop' ? 'bad' : x.result === 'hit' ? 'good' : 'neutral',
        )
        if (x.result === 'flop') retire(s, b, x, 'flop')
        continue
      }
      // Returning seasons cost a bit less and earn their keep while they last.
      x.seasons += 1
      content += Math.round(x.budget * 0.8)
      showRevenue += Math.round(x.budget * (x.result === 'hit' ? 1.3 : 0.85) * rng.float(0.85, 1.1))
      m.library += Math.round(x.budget * LIBRARY[x.tier] * 0.4)
      o.audience = clamp(o.audience + (x.result === 'hit' ? 2 : 0))
      if (rng.chance(x.result === 'hit' ? 0.12 + x.seasons * 0.02 : 0.35)) {
        retire(s, b, x, 'ended')
        addLog(s, `${x.name} ended after ${x.seasons} season${x.seasons > 1 ? 's' : ''} on ${o.name}.`, 'neutral')
      }
    }
  }
  // Old shows earn licensing money from reruns and other streamers, and slowly lose their value.
  const licensing = m ? Math.round(m.library * 0.09) : 0
  if (m) m.library = Math.round(m.library * 0.9)
  // Sports rights: the fee goes out, ads and a share of subscriptions come back.
  // Like real networks, the games roughly pay for themselves in ads, and the profit comes from the higher
  // fees cable companies and subscribers pay for a channel with must-see sports (a blackout year loses most of that).
  let rights = 0
  let rightsAds = 0
  let rightsCarriage = 0
  for (const d of m?.rights ?? []) {
    const o = findOutlet(b, d.outletId)
    if (!o) continue
    rights += d.fee
    rightsAds += Math.round(d.fee * (0.78 + o.audience / 500 + (lever === 'prestige' ? 0.03 : 0)) * rng.float(0.9, 1.1))
    rightsCarriage += Math.round(d.fee * 0.15 * (o.carriage?.blackout === yearOf(s) ? 0.4 : 1))
    o.audience = clamp(o.audience + 2)
  }
  if (m) m.last = { content, licensing, rights, rightsAds, rightsCarriage }
  return {
    revenue: showRevenue + licensing + rightsAds + rightsCarriage,
    costs: content + rights,
  }
}

/** Sports rights add to what the outlet's carriage fee is worth. */
export const libraryValue = (b: Business) => b.mediaco?.library ?? 0

export type MediaCoAction =
  | { type: 'network_move'; teamId: string; businessId: string }
  | {
      type: 'network_launch'
      teamId: string
      businessId: string
      name?: string
    }
  | { type: 'network_carry'; outletId: string; teamId: string }
  | {
      type: 'carriage_renew'
      businessId: string
      outletId: string
      ask: CarriageAsk
    }
  | {
      type: 'rights_bid'
      businessId: string
      pkg: string
      outletId: string
      bid: number
    }
  | {
      type: 'show_order'
      businessId: string
      outletId: string
      tier: ShowTier
      name?: string
    }
  | { type: 'show_cancel'; businessId: string; showId: string }
export const MEDIACO_TYPES = ['network_move', 'network_launch', 'network_carry', 'carriage_renew', 'rights_bid', 'show_order', 'show_cancel']

export function mediacoAction(s: GameState, rng: Rng, a: MediaCoAction): Outcome | null {
  switch (a.type) {
    case 'network_move':
      return moveNetwork(s, a.teamId, a.businessId)
    case 'network_launch':
      return launchNetwork(s, a.teamId, a.businessId, a.name)
    case 'network_carry':
      return carryTeam(s, a.outletId, a.teamId)
    case 'carriage_renew':
      return renewCarriage(s, rng, a.businessId, a.outletId, a.ask)
    case 'rights_bid':
      return bidRights(s, rng, a.businessId, a.pkg, a.outletId, a.bid)
    case 'show_order':
      return orderShow(s, rng, a.businessId, a.outletId, a.tier, a.name)
    case 'show_cancel':
      return cancelShow(s, a.businessId, a.showId)
  }
}

/** Carriage deals that ran out without an answer renew at a small raise. New cable channels get a deal. */
export function carriageTick(s: GameState, b: Business) {
  const yr = yearOf(s)
  for (const o of b.outlets ?? []) {
    if (!carried(o)) continue
    if (!o.carriage)
      o.carriage = {
        distributor: pickDistributor(s, o.id),
        rate: 1,
        until: yr + 3,
      }
    else if (o.carriage.until < yr)
      o.carriage = {
        distributor: o.carriage.distributor,
        rate: Math.round(o.carriage.rate * 1.03 * 1000) / 1000,
        until: yr + 4,
      }
  }
}

/** A random show title for the name box. */
export const showIdea = () => `${TITLES_A[Math.floor(Math.random() * TITLES_A.length)]} ${TITLES_B[Math.floor(Math.random() * TITLES_B.length)]}`

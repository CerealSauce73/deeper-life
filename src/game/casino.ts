import { lawOn } from './laws'
import type { GameEvent } from './events'
import { mail } from './inbox'
import { CITIES, priceFactor } from './places'
import type { Rng } from './rng'
import { careerOf } from './showbiz'
import { orgOf } from './underworld'
import { exclusiveBoost } from './venues'
import { AMENITIES, COMPS, amenityYear, gamingTax, has, onlineYear } from './casinoOps'
import type { GameState, Outcome } from './types'
import { addLog, aOrAn, clamp, fmtMoney, people } from './util'

// ---------- Types ----------

export type TableGame = 'slots' | 'blackjack' | 'count_cards' | 'roulette_red' | 'roulette_number' | 'craps' | 'poker' | 'high_roller'
export type CasinoKind = 'card_room' | 'local' | 'resort' | 'mega'
export type HouseEdge = 'loose' | 'standard' | 'tight'
export type ShowAct = 'none' | 'lounge' | 'residency' | 'you'

export interface Casino {
  id: string
  name: string
  city: string
  kind: CasinoKind
  value: number
  boughtFor: number
  since: number
  /** 0-100: how much gamblers like the place. */
  rating: number
  edge: HouseEdge
  /** Courting high rollers: more money, bigger swings. */
  whales: boolean
  show: ShowAct
  /** Years until it opens. */
  build?: number
  /** Years you've been skimming the count room. */
  skim?: number
  lastYear: { revenue: number; costs: number; profit: number }
  /** Under your casino company. */
  held?: boolean
  /** Hotel tower, restaurants, nightclub and the rest. */
  amenities?: import('./casinoOps').Amenity[]
  comps?: import('./casinoOps').CompLevel
  /** Last year's revenue by kind. */
  lines?: Record<string, number>
}

export interface Gambling {
  /** Lifetime money bet. */
  wagered: number
  /** Lifetime winnings (negative when you're down). */
  net: number
  /** 0-100: how hooked you are. */
  habit: number
  /** Bet this year. */
  thisYear: number
  /** Thrown out of blackjack tables for counting cards. */
  banned?: boolean
  vip: number
}

export interface Casinos {
  owned: Casino[]
  gambling: Gambling
  /** Your online casino and sportsbook. */
  online?: import('./casinoOps').Online
}

// ---------- Catalog ----------

export const GAMBLING_AGE = 21

export const GAMES: Record<TableGame, { label: string; blurb: string; minBet: number }> = {
  slots: { label: 'Slot machines', blurb: 'Pull the lever. Tiny chance of a huge jackpot.', minBet: 1 },
  blackjack: { label: 'Blackjack', blurb: 'Close to even odds. Pays 1 to 1.', minBet: 10 },
  count_cards: { label: 'Blackjack (count cards)', blurb: "Smart players can beat the house, if security doesn't catch you.", minBet: 10 },
  roulette_red: { label: 'Roulette: bet on red', blurb: 'Just under a coin flip. Pays 1 to 1.', minBet: 10 },
  roulette_number: { label: 'Roulette: one number', blurb: '1 in 38. Pays 35 to 1.', minBet: 10 },
  craps: { label: 'Craps', blurb: 'Roll the dice on the pass line.', minBet: 10 },
  poker: { label: 'Poker tournament', blurb: 'Skill matters. Once a year.', minBet: 1_000 },
  high_roller: { label: 'High-roller baccarat', blurb: 'The private room. VIPs only, $100,000 minimum.', minBet: 100_000 },
}

export const VIP_LEVELS = [
  { wagered: 0, label: 'Regular' },
  { wagered: 250_000, label: "Gold Players' Club" },
  { wagered: 5_000_000, label: 'High roller' },
  { wagered: 50_000_000, label: 'Whale' },
]

export const CASINO_KINDS: Record<CasinoKind, { label: string; cost: number; years: number; blurb: string }> = {
  card_room: { label: 'Card room', cost: 3_000_000, years: 0, blurb: 'Poker tables and a bar.' },
  local: { label: 'Local casino', cost: 60_000_000, years: 1, blurb: 'Slots, tables and a buffet for the locals.' },
  resort: { label: 'Casino resort', cost: 800_000_000, years: 2, blurb: 'A hotel tower, a spa, restaurants and a huge gaming floor.' },
  mega: { label: 'Mega-resort', cost: 4_000_000_000, years: 3, blurb: 'A destination: thousands of rooms, a theater and a private high-roller floor.' },
}

export const EDGES: Record<HouseEdge, { label: string; revenue: number; rating: number; blurb: string }> = {
  loose: { label: 'Loose', revenue: 0.92, rating: 3, blurb: 'Generous payouts. Gamblers love it and come back.' },
  standard: { label: 'Standard', revenue: 1, rating: 0, blurb: 'Industry-normal odds.' },
  tight: { label: 'Tight', revenue: 1.08, rating: -4, blurb: 'Stingy machines. More money now, fewer regulars later.' },
}

export const SHOWS: Record<ShowAct, { label: string; cost: number; rating: number; revenue: number }> = {
  none: { label: 'No show', cost: 0, rating: 0, revenue: 1 },
  lounge: { label: 'Lounge singer', cost: 500_000, rating: 2, revenue: 1.02 },
  residency: { label: 'Superstar residency', cost: 25_000_000, rating: 7, revenue: 1.08 },
  you: { label: 'You headline', cost: 0, rating: 5, revenue: 1.05 },
}

/** Gambling towns pay the most and license easily; elsewhere a license is a long shot. */
export function gamingMarket(cityId: string): { mult: number; license: number; note: string } {
  const c = CITIES[cityId]
  if (!c) return { mult: 0.6, license: 0.2, note: '' }
  if (cityId === 'us/nv/las-vegas') return { mult: 1.8, license: 0.9, note: 'The gambling capital of the world.' }
  if (c.country === 'us' && c.state === 'NV') return { mult: 1.1, license: 0.9, note: 'Nevada licenses casinos easily.' }
  if (cityId === 'us/nj/atlantic-city') return { mult: 1.3, license: 0.8, note: "The East Coast's casino town." }
  if (cityId === 'us/ms/biloxi') return { mult: 1.15, license: 0.8, note: 'Gulf Coast casinos.' }
  if (cityId === 'us/la/new-orleans') return { mult: 1.2, license: 0.7, note: 'A tourist town that loves a gamble.' }
  if (cityId === 'mc/monte-carlo') return { mult: 1.7, license: 0.5, note: 'Old money and the most famous casino in Europe.' }
  if (cityId === 'sg/singapore') return { mult: 1.6, license: 0.35, note: "Asia's high rollers, but only a couple of licenses." }
  const size = c.size === 'metro' ? 1 : c.size === 'city' ? 0.8 : 0.6
  return c.country === 'us'
    ? { mult: 0.75 * size, license: 0.25, note: 'Casinos need a special state license here.' }
    : { mult: 0.8 * size, license: 0.35, note: 'Gaming licenses are hard to get here.' }
}

export const buildCost = (kind: CasinoKind, cityId: string) => Math.round((CASINO_KINDS[kind].cost * (0.7 + 0.3 * priceFactor(cityId))) / 100_000) * 100_000

// ---------- State ----------

const newGambling = (): Gambling => ({ wagered: 0, net: 0, habit: 0, thisYear: 0, vip: 0 })
export const casinosOf = (s: GameState): Casinos => s.casinos ?? { owned: [], gambling: newGambling() }
const ensure = (g: GameState): Casinos => (g.casinos ??= { owned: [], gambling: newGambling() })
const casino = (g: GameState, id: string) => ensure(g).owned.find((c) => c.id === id)
export const casinoValue = (s: GameState) => casinosOf(s).owned.reduce((sum, c) => sum + c.value, 0)
export const vipLabel = (s: GameState) => VIP_LEVELS[casinosOf(s).gambling.vip].label

// ---------- Gambling ----------

export function gambleProblem(s: GameState, game: TableGame, bet: number): string | null {
  const g = casinosOf(s).gambling
  if (s.character.age < GAMBLING_AGE) return `Must be ${GAMBLING_AGE}+`
  if (bet < GAMES[game].minBet) return `Minimum bet ${fmtMoney(GAMES[game].minBet)}`
  if (bet > s.money) return 'Not enough cash'
  if (game === 'high_roller' && g.vip < 2) return 'High rollers only'
  if ((game === 'count_cards' || game === 'blackjack') && g.banned) return 'Banned from blackjack'
  return null
}

/** Plays one round. Returns the multiple of the bet you get back (0 is a loss) and a line about it. */
function play(s: GameState, rng: Rng, game: TableGame): { back: number; text: string; caught?: boolean } {
  switch (game) {
    case 'slots': {
      const r = rng.next()
      if (r < 0.0005) return { back: 1000, text: 'JACKPOT! The lights went crazy and the machine paid out 1,000 times your bet!' }
      if (r < 0.04) return { back: 4, text: 'Three cherries! The slots paid 4 to 1.' }
      if (r < 0.19) return { back: 1.5, text: 'A small win on the slots.' }
      return { back: 0, text: 'The slots ate your money.' }
    }
    case 'blackjack':
    case 'count_cards': {
      const counting = game === 'count_cards'
      if (counting && rng.chance(0.12 + Math.max(0, 70 - s.stats.smarts) / 200))
        return { back: 0, text: 'Security caught you counting cards, took your chips and banned you from blackjack.', caught: true }
      const p = counting ? 0.48 + s.stats.smarts / 1000 : 0.465
      if (rng.chance(0.045)) return { back: 2.5, text: 'Blackjack! Paid 3 to 2.' }
      return rng.chance(p) ? { back: 2, text: 'You beat the dealer at blackjack.' } : { back: 0, text: 'The dealer beat you at blackjack.' }
    }
    case 'roulette_red':
      return rng.chance(18 / 38) ? { back: 2, text: 'Red came up. You doubled your bet.' } : { back: 0, text: 'The ball landed on black.' }
    case 'roulette_number': {
      const n = rng.int(0, 36)
      return rng.chance(1 / 38) ? { back: 36, text: `The ball landed on your number, ${n}! Paid 35 to 1!` } : { back: 0, text: `The ball landed on ${n}. Not your number.` }
    }
    case 'craps':
      return rng.chance(0.493) ? { back: 2, text: 'You hit your point at the craps table.' } : { back: 0, text: 'Seven out. The craps table took your bet.' }
    case 'poker': {
      // Smart players last longer; the final table pays big.
      const edge = (s.stats.smarts - 50) / 250
      const r = rng.next()
      if (r < 0.02 + edge / 4) return { back: 30, text: 'You won the whole poker tournament!' }
      if (r < 0.12 + edge / 2) return { back: 4, text: 'You made the final table of the poker tournament.' }
      if (r < 0.3 + edge) return { back: 1.5, text: 'You cashed in the poker tournament.' }
      return { back: 0, text: 'You busted out of the poker tournament early.' }
    }
    case 'high_roller':
      return rng.chance(0.494) ? { back: 1.95, text: 'The baccarat cards fell your way in the private room.' } : { back: 0, text: 'The house won the hand in the private room.' }
  }
}

export function gamble(s: GameState, rng: Rng, game: TableGame, bet: number): Outcome | null {
  if (gambleProblem(s, game, bet)) return null
  const r = play(s, rng, game)
  const won = Math.round(bet * r.back)
  const net = won - bet
  // A bet that's a big share of what you have hooks you faster.
  const hook = 2 + (bet >= s.money * 0.25 ? 4 : 0) + (net > bet * 10 ? 6 : 0)
  return {
    text: `${r.text} You bet ${fmtMoney(bet)}${net > 0 ? ` and won ${fmtMoney(net)}.` : net < 0 ? ` and lost ${fmtMoney(-net)}.` : '.'}`,
    tone: net > 0 ? 'good' : 'bad',
    money: net,
    stats: { happiness: net > 0 ? Math.min(10, 2 + Math.round(Math.log10(1 + net / Math.max(1, bet)) * 4)) : -1 },
    apply: (g) => {
      const gm = ensure(g).gambling
      gm.wagered += bet
      gm.thisYear += bet
      gm.net += net
      gm.habit = clamp(gm.habit + hook)
      if (r.caught) gm.banned = true
      const vip = VIP_LEVELS.reduce((lvl, v, i) => (gm.wagered >= v.wagered ? i : lvl), 0)
      if (vip > gm.vip) {
        gm.vip = vip
        mail(
          g,
          'Casino Host',
          `Welcome to ${VIP_LEVELS[vip].label} status`,
          vip >= 3
            ? 'A private jet will pick you up whenever you want to visit. Your villa, chef and credit line are waiting.'
            : vip === 2
              ? "You've been upgraded to a high-roller suite, free of charge, every visit. The private salon is open to you."
              : 'Enjoy free buffets, show tickets and room upgrades on us.',
          'good',
        )
      }
    },
  }
}

// ---------- Owning ----------

export function buildProblem(s: GameState, kind: CasinoKind, cityId: string): string | null {
  if (s.character.age < GAMBLING_AGE) return `Must be ${GAMBLING_AGE}+`
  if (!CITIES[cityId]) return 'Pick a city'
  const cost = buildCost(kind, cityId)
  if (s.money < cost) return `Needs ${fmtMoney(cost)} in cash`
  if (s.flags.casino_banned) return 'Banned by gaming regulators'
  return null
}

/** Regulators look at your reputation and your friends. */
export function licenseOdds(s: GameState, cityId: string) {
  const p = gamingMarket(cityId).license + (s.renown.image - 50) / 200 - (s.flags.criminal_record ? 0.25 : 0) - (orgOf(s) ? 0.15 : 0) + (lawOn(s, 'legal_gambling') ? 0.3 : 0)
  return Math.max(0.03, Math.min(0.97, p))
}

/** Apply for a gaming license and build. Denied licenses cost only the application. */
export function buildCasino(s: GameState, rng: Rng, kind: CasinoKind, cityId: string, name: string): Outcome | null {
  if (buildProblem(s, kind, cityId)) return null
  const city = CITIES[cityId]
  if (!rng.chance(licenseOdds(s, cityId))) {
    return {
      text: `The ${city.name} gaming commission denied your casino license. The application cost ${fmtMoney(250_000)}.`,
      tone: 'bad',
      money: -250_000,
      apply: (g) =>
        mail(g, `${city.name} Gaming Commission`, 'License application denied', 'After review, the commission has denied your application for a gaming license. You may reapply next year.', 'bad'),
    }
  }
  const def = CASINO_KINDS[kind]
  const cost = buildCost(kind, cityId)
  const title = name.trim() || `The ${city.name} Grand`
  return {
    text: def.years
      ? `Your license was approved! Construction began on ${title}, ${aOrAn(def.label.toLowerCase())} in ${city.name}. It opens in ${def.years} year${def.years > 1 ? 's' : ''}.`
      : `You opened ${title}, ${aOrAn(def.label.toLowerCase())} in ${city.name}!`,
    tone: 'good',
    money: -cost,
    stats: { happiness: 8 },
    apply: (g) => {
      ensure(g).owned.push({
        id: `casino${g.nextId++}`,
        name: title,
        city: cityId,
        kind,
        value: Math.round(cost * 0.9),
        boughtFor: cost,
        since: g.character.age,
        rating: 55,
        edge: 'standard',
        whales: false,
        show: 'none',
        build: def.years || undefined,
        lastYear: { revenue: 0, costs: 0, profit: 0 },
      })
      g.renown.fame = clamp(g.renown.fame + (kind === 'mega' ? 8 : kind === 'resort' ? 4 : 1))
    },
  }
}

export function setCasino(s: GameState, id: string, settings: { edge?: HouseEdge; whales?: boolean; show?: ShowAct }): Outcome | null {
  const c = casinosOf(s).owned.find((x) => x.id === id)
  if (!c) return null
  if (settings.show === 'you' && (careerOf(s, 'music')?.fans ?? 0) < 1_000_000) return null
  const parts = [
    settings.edge && settings.edge !== c.edge ? `set the machines to ${EDGES[settings.edge].label.toLowerCase()}` : null,
    settings.whales !== undefined && settings.whales !== c.whales ? (settings.whales ? 'started courting high rollers' : 'stopped courting high rollers') : null,
    settings.show && settings.show !== c.show
      ? settings.show === 'you'
        ? 'booked yourself as the headliner'
        : settings.show === 'none'
          ? 'cancelled the show'
          : `booked ${aOrAn(SHOWS[settings.show].label.toLowerCase())}`
      : null,
  ].filter(Boolean)
  if (!parts.length) return null
  return {
    text: `At ${c.name}, you ${parts.join(' and ')}.`,
    tone: 'neutral',
    apply: (g) => Object.assign(casino(g, id)!, settings),
  }
}

export function renovateCasino(s: GameState, id: string): Outcome | null {
  const c = casinosOf(s).owned.find((x) => x.id === id)
  if (!c || c.build) return null
  const cost = Math.round(c.value * 0.08)
  if (s.money < cost) return null
  return {
    text: `You spent ${fmtMoney(cost)} renovating ${c.name}. New carpets, new machines, new buzz.`,
    tone: 'good',
    money: -cost,
    apply: (g) => {
      const x = casino(g, id)!
      x.rating = clamp(x.rating + 15)
      x.value += Math.round(cost * 0.6)
    },
  }
}

/** Take cash out of the count room before it's counted. Untaxed, until the regulators find out. */
export function skimCasino(s: GameState, id: string): Outcome | null {
  const c = casinosOf(s).owned.find((x) => x.id === id)
  if (!c || c.build || !c.lastYear.revenue) return null
  const take = Math.round(c.lastYear.revenue * 0.06)
  return {
    text: `You quietly skimmed ${fmtMoney(take)} from the count room at ${c.name}.`,
    tone: 'neutral',
    money: take,
    apply: (g) => {
      const x = casino(g, id)!
      x.skim = (x.skim ?? 0) + 1
    },
  }
}

export function sellCasino(s: GameState, id: string): Outcome | null {
  const c = casinosOf(s).owned.find((x) => x.id === id)
  if (!c) return null
  const price = Math.round(c.value * (c.build ? 0.7 : 0.95))
  return {
    text: `You sold ${c.name} for ${fmtMoney(price)}.`,
    tone: 'neutral',
    money: price,
    capitalGain: price - c.boughtFor,
    apply: (g) => void (ensure(g).owned = ensure(g).owned.filter((x) => x.id !== id)),
  }
}

// ---------- Yearly ----------

/** What the amenities cost to build, at today's prices. */
const amenityBuilt = (c: Casino) => (c.amenities ?? []).reduce((sum, a) => sum + CASINO_KINDS[c.kind].cost * (0.7 + 0.3 * priceFactor(c.city)) * AMENITIES[a].cost, 0)

/** Casino profits and the gambling habit. Returns income and costs before tax. */
export function casinoTick(s: GameState, rng: Rng): { income: number; expenses: number } {
  const cs = s.casinos
  if (!cs) return { income: 0, expenses: 0 }
  const gm = cs.gambling
  if (!gm.thisYear) gm.habit = clamp(gm.habit - 10)
  gm.thisYear = 0
  let income = 0
  let expenses = 0
  const fans = careerOf(s, 'music')?.fans ?? 0
  for (const c of cs.owned) {
    if (c.build) {
      c.build -= 1
      if (c.build <= 0) {
        delete c.build
        addLog(s, `${c.name} opened its doors!`, 'good')
        mail(s, c.name, 'Grand opening', `The doors are open and the tables are full. Welcome to ${c.name}.`, 'good')
      }
      c.lastYear = { revenue: 0, costs: 0, profit: 0 }
      continue
    }
    const m = gamingMarket(c.city)
    // Headlining yourself sells tickets in proportion to your fame.
    const show = c.show === 'you' ? 1 + Math.min(0.15, fans / 200_000_000) : SHOWS[c.show].revenue
    // Gaming: the old value-based estimate covers a plain casino. Amenities are added on top and bring gamblers in.
    const am = amenityYear(c)
    const comp = COMPS[c.comps ?? 'standard']
    const base = c.value - (am.revenue ? amenityBuilt(c) * 0.9 : 0)
    let revenue =
      Math.max(0, base) *
      0.32 *
      m.mult *
      (0.6 + (c.rating + exclusiveBoost(s, `casino:${c.id}`)) / 125) *
      EDGES[c.edge].revenue *
      show *
      comp.revenue *
      (1 + am.lift) *
      (1 + s.stocks.change * 0.5) *
      rng.float(0.9, 1.1)
    // Running costs plus the gaming tax where you are (Nevada 6.75%, Pennsylvania 36%).
    const tax = gamingTax(c.city).rate
    let costs = revenue * (0.56 + tax * 0.8 + comp.cost) + c.value * 0.02 + SHOWS[c.show].cost
    if (c.whales) {
      revenue *= has(c, 'high_limit') ? 1.18 : 1.12
      // Every so often a whale walks out with millions.
      if (rng.chance(0.12)) {
        const hit = Math.round(c.value * 0.06)
        costs += hit
        mail(s, `${c.name} Casino Floor`, 'A whale beat the house', `A high roller won ${fmtMoney(hit)} at the baccarat tables this year. It happens.`, 'bad')
      }
    }
    c.lines = { Gaming: Math.round(revenue), ...am.lines }
    revenue = Math.round(revenue + am.revenue)
    costs = Math.round(costs + am.costs)
    c.lastYear = { revenue, costs, profit: revenue - costs }
    income += revenue
    expenses += costs
    c.rating = clamp(c.rating - 2 + EDGES[c.edge].rating + SHOWS[c.show].rating / 2 + comp.rating + rng.int(-2, 2))
    c.value = Math.max(Math.round(c.boughtFor * 0.2), Math.round(c.value * (1.02 + (c.lastYear.profit / c.value - 0.06) * 0.5)))
    if (c.show === 'you' && fans) {
      const x = careerOf(s, 'music')!
      x.fans += Math.round(fans * 0.02)
    }
    // Skimming gets riskier every year you do it.
    if (c.skim && rng.chance(0.08 * c.skim)) s.scheduled.push({ eventId: 'casino_audit', atAge: s.character.age })
  }
  const online = onlineYear(s, rng)
  income += online.revenue
  expenses += online.costs
  if (cs.owned.some((c) => !c.build))
    mail(
      s,
      'Casino Accounting',
      'Annual casino report',
      cs.owned
        .filter((c) => !c.build)
        .map((c) => `${c.name}: revenue ${fmtMoney(c.lastYear.revenue)}, profit ${fmtMoney(c.lastYear.profit)}, rating ${c.rating}/100`)
        .join('\n'),
      'neutral',
    )
  return { income, expenses }
}

// ---------- Events ----------

const skimmer = (s: GameState) => casinosOf(s).owned.find((c) => c.skim)
const openCasino = (s: GameState) => casinosOf(s).owned.find((c) => !c.build)

export const CASINO_EVENTS: GameEvent[] = [
  {
    id: 'gambling_problem',
    minAge: GAMBLING_AGE,
    cooldown: 3,
    when: (s) => casinosOf(s).gambling.habit >= 60,
    text: () => "You can't stop thinking about the next bet. You've been lying about where the money goes.",
    choices: [
      {
        label: 'Get help',
        resolve: () => ({
          text: 'You joined Gamblers Anonymous. It was hard, but you got your life back.',
          tone: 'good',
          stats: { happiness: 6 },
          closeness: { spouse: 6, partner: 6 },
          apply: (g) => void (ensure(g).gambling.habit = 10),
        }),
      },
      {
        label: "I'm fine",
        resolve: (s) => ({
          text: people(s, 'spouse', 'partner').length ? 'Your partner found the betting slips. The fight lasted all night.' : 'You told yourself you were fine.',
          tone: 'bad',
          stats: { happiness: -6 },
          closeness: { spouse: -12, partner: -12 },
        }),
      },
    ],
  },
  {
    id: 'casino_audit',
    scheduledOnly: true,
    when: (s) => !!skimmer(s),
    text: (s) => `Gaming regulators found the missing money at ${skimmer(s)!.name}. They want to talk.`,
    choices: [
      {
        label: 'Pay the fines',
        resolve: (s) => {
          const c = skimmer(s)!
          const fine = Math.round(c.lastYear.revenue * 0.06 * (c.skim ?? 1) * 3)
          return {
            text: `You paid ${fmtMoney(fine)} in fines and settled. Your license is on probation.`,
            tone: 'bad',
            money: -fine,
            apply: (g) => void ((casino(g, c.id)!.skim = 0), (casino(g, c.id)!.rating = clamp(casino(g, c.id)!.rating - 10)), (g.renown.image = clamp(g.renown.image - 8))),
          }
        },
      },
      {
        label: 'Fight it in court',
        resolve: (s, rng) => {
          const c = skimmer(s)!
          return rng.chance(0.35)
            ? { text: 'Your lawyers got the case thrown out on a technicality.', tone: 'good', money: -2_000_000, apply: (g) => void (casino(g, c.id)!.skim = 0) }
            : {
                text: `You lost. The state revoked your license and forced a fire sale of ${c.name}. You're banned from the industry.`,
                tone: 'bad',
                money: Math.round(c.value * 0.4),
                flags: { casino_banned: true, criminal_record: true },
                apply: (g) => void (ensure(g).owned = ensure(g).owned.filter((x) => x.id !== c.id)),
              }
        },
      },
    ],
  },
  {
    id: 'casino_heist',
    minAge: GAMBLING_AGE,
    cooldown: 8,
    weight: 0.3,
    when: (s) => !!openCasino(s),
    text: (s) => `A crew of professional thieves robbed the vault at ${openCasino(s)!.name} during a boxing match.`,
    choices: [
      { label: 'Let the police handle it', resolve: (s) => ({ text: 'The police never caught them. Insurance covered half.', tone: 'bad', money: -Math.round(openCasino(s)!.value * 0.005) }) },
      {
        label: 'Hire your own people to track them down',
        resolve: (s, rng) =>
          rng.chance(0.5)
            ? { text: 'Your people found the crew and got the money back. Nobody asked how.', tone: 'good', money: -500_000 }
            : { text: 'The trail went cold. You paid for the search and lost the money anyway.', tone: 'bad', money: -500_000 - Math.round(openCasino(s)!.value * 0.01) },
      },
    ],
  },
  {
    id: 'mob_count_room',
    minAge: GAMBLING_AGE,
    cooldown: 10,
    weight: 0.4,
    when: (s) => !!openCasino(s),
    text: (s) => `Some men from out of town came to ${openCasino(s)!.name}. They want a "piece of the count room" for protection.`,
    choices: [
      {
        label: 'Pay them',
        resolve: (s) => {
          const c = openCasino(s)!
          return { text: 'You paid. Business stayed quiet, but now they own a piece of you.', tone: 'bad', money: -Math.round(c.lastYear.revenue * 0.05), flags: { mob_ties: true } }
        },
      },
      {
        label: 'Call the FBI',
        resolve: (_s, rng) =>
          rng.chance(0.7)
            ? { text: 'The FBI arrested them. The regulators praised you.', tone: 'good', apply: (g) => void (g.renown.image = clamp(g.renown.image + 5)) }
            : { text: 'Before the FBI could act, someone torched your parking garage.', tone: 'bad', money: -3_000_000 },
      },
      {
        label: 'Tell them to get lost',
        resolve: (_s, rng) =>
          rng.chance(0.5)
            ? { text: 'They left and never came back.', tone: 'good' }
            : { text: 'A week later your car exploded. You were lucky to be alive.', tone: 'bad', stats: { health: -15, happiness: -10 } },
      },
    ],
  },
  {
    id: 'comped_vacation',
    minAge: GAMBLING_AGE,
    cooldown: 3,
    when: (s) => casinosOf(s).gambling.vip >= 1 && !!casinosOf(s).gambling.wagered,
    text: () => 'Your casino host invites you for a free weekend: suite, dinner and front-row seats.',
    choices: [
      {
        label: 'Go (and gamble)',
        resolve: (_s, rng) =>
          rng.chance(0.45)
            ? { text: 'You had the time of your life and walked out ahead.', tone: 'good', money: rng.int(2, 30) * 1_000, stats: { happiness: 10 } }
            : {
                text: 'Free room, expensive weekend. You lost big at the tables.',
                tone: 'bad',
                money: -rng.int(10, 80) * 1_000,
                stats: { happiness: 2 },
                apply: (g) => void (ensure(g).gambling.habit = clamp(ensure(g).gambling.habit + 8)),
              },
      },
      { label: 'Go, but skip the tables', resolve: () => ({ text: 'You enjoyed the suite and the show and kept your wallet shut.', tone: 'good', stats: { happiness: 6 } }) },
      { label: 'Decline', resolve: () => ({ text: 'You passed on the invitation.', tone: 'neutral' }) },
    ],
  },
]

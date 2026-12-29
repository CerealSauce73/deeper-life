import { CASINO_KINDS, casinosOf, gamingMarket, licenseOdds, type Casino, type CasinoKind } from './casino'
import { CITIES, priceFactor } from './places'
import { Rng, mixSeed } from './rng'
import type { GameState, Outcome } from './types'
import { aOrAn, clamp, fmtMoney } from './util'
import { yearOf } from './world'

// How a real casino makes money. On the Las Vegas Strip more than half of it isn't gambling at all:
// hotel rooms, restaurants, nightclubs, conventions, shows and shops. Each amenity costs a share of
// what the casino cost to build, earns its own revenue and margin, and makes the place more of a
// destination. On top of that: the players' club comps, the gaming tax where you are, big nights you
// can host, casinos for sale, and an online casino and sportsbook where the law allows one.

export type Amenity = 'hotel' | 'restaurants' | 'nightclub' | 'spa' | 'convention' | 'mall' | 'arena' | 'sportsbook' | 'high_limit' | 'poker' | 'floor'

const KIND_RANK: Record<CasinoKind, number> = { card_room: 0, local: 1, resort: 2, mega: 3 }

export const AMENITIES: Record<
  Amenity,
  {
    label: string
    blurb: string
    /** Cost as a share of building the casino new. */
    cost: number
    /** Revenue a year as a share of its cost. */
    yield: number
    margin: number
    rating: number
    /** Extra gaming revenue from people it brings in. */
    lift: number
    min: CasinoKind
  }
> = {
  floor: {
    label: 'Gaming floor expansion',
    blurb: 'Another wing of slots and table games. The more people the place draws, the more each one earns.',
    cost: 0.03,
    yield: 0.9,
    margin: 0.35,
    rating: 1,
    lift: 0.02,
    min: 'card_room',
  },
  poker: { label: 'Poker room', blurb: 'Tables for cash games and tournaments. Thin margins, loyal players.', cost: 0.01, yield: 0.8, margin: 0.2, rating: 1, lift: 0.01, min: 'card_room' },
  sportsbook: { label: 'Sportsbook', blurb: 'Big screens and betting windows. Packed on Sundays and March Madness.', cost: 0.01, yield: 1.2, margin: 0.22, rating: 2, lift: 0.02, min: 'card_room' },
  restaurants: { label: 'Celebrity-chef restaurants', blurb: 'A steakhouse, a sushi bar and a name on the door.', cost: 0.04, yield: 0.6, margin: 0.12, rating: 3, lift: 0.02, min: 'local' },
  spa: { label: 'Spa and pool deck', blurb: 'Cabanas, massages and a reason to stay another night.', cost: 0.02, yield: 0.45, margin: 0.28, rating: 2, lift: 0.01, min: 'local' },
  hotel: { label: 'Hotel tower', blurb: 'More rooms: guests who sleep upstairs gamble downstairs.', cost: 0.3, yield: 0.3, margin: 0.36, rating: 3, lift: 0.06, min: 'local' },
  high_limit: {
    label: 'High-limit salon',
    blurb: 'A private room for baccarat whales. Makes courting high rollers pay more.',
    cost: 0.015,
    yield: 0.3,
    margin: 0.4,
    rating: 2,
    lift: 0.03,
    min: 'local',
  },
  nightclub: {
    label: 'Nightclub and dayclub',
    blurb: 'Superstar DJs and $1,000 bottles. The young money comes here first.',
    cost: 0.05,
    yield: 0.5,
    margin: 0.3,
    rating: 3,
    lift: 0.02,
    min: 'resort',
  },
  convention: { label: 'Convention center', blurb: 'Fills rooms midweek, when the tourists go home.', cost: 0.15, yield: 0.25, margin: 0.35, rating: 1, lift: 0.04, min: 'resort' },
  mall: { label: 'Luxury shopping arcade', blurb: 'Rent from Chanel, Gucci and Rolex. Steady and high margin.', cost: 0.1, yield: 0.17, margin: 0.7, rating: 1, lift: 0.01, min: 'resort' },
  arena: { label: 'Arena and theater', blurb: 'Concerts, title fights and award shows, and the gamblers they bring.', cost: 0.18, yield: 0.2, margin: 0.25, rating: 3, lift: 0.04, min: 'resort' },
}

export const amenityCost = (c: Casino, a: Amenity) => Math.round((CASINO_KINDS[c.kind].cost * (0.7 + 0.3 * priceFactor(c.city)) * AMENITIES[a].cost) / 100_000) * 100_000
export const has = (c: Casino, a: Amenity) => !!c.amenities?.includes(a)
export const countOf = (c: Casino, a: Amenity) => (c.amenities ?? []).filter((x) => x === a).length
/** Betting rooms you can build more than once, up to a limit set by the size of the casino (card room, local, resort, mega). */
export const STACKS: Partial<Record<Amenity, number[]>> = { floor: [1, 2, 4, 6], sportsbook: [1, 2, 3, 4], poker: [1, 2, 3, 3], high_limit: [0, 1, 2, 4] }
export const maxOf = (c: Casino, a: Amenity) => STACKS[a]?.[KIND_RANK[c.kind]] ?? 1
/** Each extra copy earns a bit less than the one before: the same crowd spread over more rooms. */
const STACK_FADE = 0.85

export function amenityProblem(s: GameState, c: Casino, a: Amenity): string | null {
  const d = AMENITIES[a]
  if (!d) return 'Unknown'
  if (c.build) return 'Wait until it opens'
  if (countOf(c, a) >= maxOf(c, a)) return STACKS[a] ? `${maxOf(c, a)} is the most ${aOrAn(CASINO_KINDS[c.kind].label.toLowerCase())} can hold` : 'Already built'
  if (KIND_RANK[c.kind] < KIND_RANK[d.min]) return `Needs ${aOrAn(CASINO_KINDS[d.min].label.toLowerCase())} or bigger`
  if (s.money < amenityCost(c, a)) return `Costs ${fmtMoney(amenityCost(c, a))}`
  return null
}

export function addAmenity(s: GameState, id: string, a: Amenity): Outcome | null {
  const c = casinosOf(s).owned.find((x) => x.id === id)
  if (!c || amenityProblem(s, c, a)) return null
  const cost = amenityCost(c, a)
  return {
    text: `You built ${countOf(c, a) ? `another ${AMENITIES[a].label.toLowerCase()} (${countOf(c, a) + 1} now)` : aOrAn(AMENITIES[a].label.toLowerCase())} at ${c.name} for ${fmtMoney(cost)}.`,
    tone: 'good',
    money: -cost,
    apply: (g) => {
      const x = casinosOf(g).owned.find((y) => y.id === id)!
      x.amenities = [...(x.amenities ?? []), a]
      x.value += Math.round(cost * 0.9)
      x.boughtFor += cost
      x.rating = clamp(x.rating + AMENITIES[a].rating)
    },
  }
}

/** Several additions at once: a poker room, a sportsbook and a spa in one go. */
export function addAmenities(s: GameState, id: string, list: Amenity[]): Outcome | null {
  const c = casinosOf(s).owned.find((x) => x.id === id)
  if (!c || !list.length) return null
  if (list.length === 1) return addAmenity(s, id, list[0])
  const sim = { ...c, amenities: [...(c.amenities ?? [])] }
  let cost = 0
  for (const a of list) {
    const why = amenityProblem({ ...s, money: Infinity }, sim, a)
    if (why) return { text: `${AMENITIES[a]?.label ?? a}: ${why}.`, tone: 'bad' }
    cost += amenityCost(c, a)
    sim.amenities.push(a)
  }
  if (s.money < cost) return { text: `Building all of that costs ${fmtMoney(cost)}.`, tone: 'bad' }
  const names = list.map((a) => AMENITIES[a].label.toLowerCase())
  return {
    text: `You built ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} at ${c.name} for ${fmtMoney(cost)}.`,
    tone: 'good',
    money: -cost,
    apply: (g) => {
      const x = casinosOf(g).owned.find((y) => y.id === id)!
      x.amenities = [...(x.amenities ?? []), ...list]
      x.value += Math.round(cost * 0.9)
      x.boughtFor += cost
      x.rating = clamp(x.rating + list.reduce((sum, a) => sum + AMENITIES[a].rating, 0))
    },
  }
}

// ---------- Players' club ----------

export type CompLevel = 'tight' | 'standard' | 'generous'
export const COMPS: Record<CompLevel, { label: string; blurb: string; revenue: number; cost: number; rating: number }> = {
  tight: { label: 'Tight comps', blurb: 'Free drinks and not much else. Regulars drift to rivals.', revenue: 0.94, cost: -0.04, rating: -2 },
  standard: { label: 'Standard comps', blurb: 'Rooms and meals for good players, like everyone else.', revenue: 1, cost: 0, rating: 0 },
  generous: { label: 'Generous comps', blurb: 'Free suites, shows and flights for anyone who plays. Fills the floor; costs a lot.', revenue: 1.07, cost: 0.05, rating: 2 },
}

// ---------- Gaming tax ----------

/** Tax on what the casino wins, where it is. */
export function gamingTax(cityId: string): { rate: number; label: string } {
  const c = CITIES[cityId]
  if (!c) return { rate: 0.2, label: '20%' }
  if (c.country === 'us') {
    const by: Record<string, number> = { NV: 0.0675, NJ: 0.08, MS: 0.12, LA: 0.215, PA: 0.36, MI: 0.19, IL: 0.3, NY: 0.3 }
    const r = by[c.state ?? ''] ?? 0.2
    return { rate: r, label: `${(r * 100).toFixed((r * 100) % 1 ? 2 : 0)}%` }
  }
  const by: Record<string, number> = { mc: 0.13, sg: 0.15, gb: 0.25, fr: 0.3, au: 0.2 }
  const r = by[c.country] ?? 0.2
  return { rate: r, label: `${Math.round(r * 100)}%` }
}

// ---------- Big nights ----------

export type BigNight = 'poker_series' | 'title_fight' | 'nye' | 'expo'
export const BIG_NIGHTS: Record<BigNight, { label: string; blurb: string; cost: number; take: [number, number]; rating: number; fame: number; needs?: Amenity; min?: CasinoKind }> = {
  poker_series: { label: 'Poker championship', blurb: 'A week of televised tables and buy-ins from around the world.', cost: 3e6, take: [3.5e6, 8e6], rating: 2, fame: 1, needs: 'poker' },
  expo: { label: 'Trade show', blurb: 'A big industry convention books every room for a week.', cost: 2e6, take: [5e6, 9e6], rating: 1, fame: 0, needs: 'convention' },
  nye: { label: "New Year's Eve concert", blurb: 'A headliner, fireworks off the roof, and the most expensive night of the year.', cost: 8e6, take: [8e6, 18e6], rating: 3, fame: 2, min: 'resort' },
  title_fight: { label: 'Heavyweight title fight', blurb: 'A $20M site fee, then the whole world watches your arena.', cost: 20e6, take: [18e6, 60e6], rating: 4, fame: 4, needs: 'arena' },
}

export function nightProblem(s: GameState, c: Casino, n: BigNight): string | null {
  const d = BIG_NIGHTS[n]
  if (!d) return 'Unknown'
  if (c.build) return 'Not open yet'
  if (d.needs && !has(c, d.needs)) return `Needs ${aOrAn(AMENITIES[d.needs].label.toLowerCase())}`
  if (d.min && KIND_RANK[c.kind] < KIND_RANK[d.min]) return `Needs ${aOrAn(CASINO_KINDS[d.min].label.toLowerCase())} or bigger`
  if (s.money < d.cost) return `Costs ${fmtMoney(d.cost)} up front`
  return null
}

export function hostNight(s: GameState, rng: Rng, id: string, n: BigNight): Outcome | null {
  const c = casinosOf(s).owned.find((x) => x.id === id)
  if (!c || nightProblem(s, c, n)) return null
  const d = BIG_NIGHTS[n]
  // Bigger markets and better-loved casinos draw bigger crowds.
  const take = Math.round(rng.float(d.take[0], d.take[1]) * Math.min(1.4, gamingMarket(c.city).mult) * (0.7 + c.rating / 200))
  const net = take - d.cost
  return {
    text: `${c.name} hosted ${aOrAn(d.label.toLowerCase())}. Tickets, rooms and the gaming floor brought in ${fmtMoney(take)} on ${fmtMoney(d.cost)} of costs: ${net >= 0 ? 'a profit' : 'a loss'} of ${fmtMoney(Math.abs(net))}.`,
    tone: net >= 0 ? 'good' : 'neutral',
    money: net,
    stats: { happiness: 3 },
    apply: (g) => {
      const x = casinosOf(g).owned.find((y) => y.id === id)!
      x.rating = clamp(x.rating + d.rating)
      g.renown.fame = clamp(g.renown.fame + d.fame)
    },
  }
}

// ---------- Casinos for sale ----------

const SALE_NAMES = [
  'Golden Nugget',
  'Silver Spur',
  'Royal Flush',
  'Desert Rose',
  'Boardwalk Regency',
  'Lucky Star',
  'Blue Lagoon',
  'Grand Sierra',
  'Riverboat Queen',
  'Diamond Jo',
  'Crown Point',
  'Emerald Bay',
]
const SALE_CITIES = ['us/nv/las-vegas', 'us/nv/las-vegas', 'us/nj/atlantic-city', 'us/ms/biloxi', 'us/la/new-orleans', 'mc/monte-carlo', 'sg/singapore']

export interface CasinoListing {
  name: string
  city: string
  kind: CasinoKind
  rating: number
  price: number
  amenities: Amenity[]
}

/** A few casinos on the market each year, priced by size, place and how well they're run. */
export function casinoListings(s: GameState): CasinoListing[] {
  const rng = new Rng(mixSeed(s.worldSeed, yearOf(s), 0xca51))
  const out: CasinoListing[] = []
  const cities = SALE_CITIES.filter((c) => CITIES[c])
  for (let i = 0; i < 3 && cities.length; i++) {
    const city = rng.pick(cities)
    const kind = rng.weighted<CasinoKind>([
      { item: 'local', weight: 4 },
      { item: 'resort', weight: 3 },
      { item: 'mega', weight: 1 },
    ])!
    const rating = rng.int(30, 75)
    const amenities = (Object.keys(AMENITIES) as Amenity[]).filter((a) => KIND_RANK[kind] >= KIND_RANK[AMENITIES[a].min] && rng.chance(0.45))
    const base = CASINO_KINDS[kind].cost * (0.7 + 0.3 * priceFactor(city))
    const extras = amenities.reduce((sum, a) => sum + base * AMENITIES[a].cost, 0)
    // Tired casinos sell cheap: you're buying a renovation.
    const price = Math.round(((base + extras) * (0.5 + rating / 100)) / 1e6) * 1e6
    const name = rng.pick(SALE_NAMES.filter((n) => !out.some((o) => o.name === n)))
    out.push({ name, city, kind, rating, price, amenities })
  }
  return out
}

export function buyProblem(s: GameState, i: number): string | null {
  const l = casinoListings(s)[i]
  if (!l) return 'Gone'
  if (s.character.age < 21) return 'Must be 21+'
  if (s.flags.casino_banned) return 'Banned by gaming regulators'
  if (casinosOf(s).owned.some((c) => c.name === l.name)) return 'Already yours'
  if (s.money < l.price) return `Needs ${fmtMoney(l.price)}`
  return null
}

export function buyListing(s: GameState, rng: Rng, i: number): Outcome | null {
  if (buyProblem(s, i)) return null
  const l = casinoListings(s)[i]
  const city = CITIES[l.city]
  if (!rng.chance(Math.min(0.97, licenseOdds(s, l.city) + 0.15))) {
    return { text: `The ${city.name} gaming commission turned down your purchase of ${l.name}. The deal fell through; legal fees cost ${fmtMoney(500_000)}.`, tone: 'bad', money: -500_000 }
  }
  return {
    text: `You bought ${l.name} in ${city.name} for ${fmtMoney(l.price)}. The commission approved you as the new owner.`,
    tone: 'good',
    money: -l.price,
    stats: { happiness: 6 },
    apply: (g) => {
      casinosOf(g)
      ;(g.casinos ??= { owned: [], gambling: { wagered: 0, net: 0, habit: 0, thisYear: 0, vip: 0 } }).owned.push({
        id: `casino${g.nextId++}`,
        name: l.name,
        city: l.city,
        kind: l.kind,
        value: l.price,
        boughtFor: l.price,
        since: g.character.age,
        rating: l.rating,
        edge: 'standard',
        whales: false,
        show: 'none',
        amenities: l.amenities,
        lastYear: { revenue: 0, costs: 0, profit: 0 },
      })
    },
  }
}

// ---------- Online casino and sportsbook ----------

export interface Online {
  since: number
  /** Customers' bets kept a year, in dollars: grows with marketing and your brand. */
  revenue: number
  lastProfit: number
}

const ONLINE_STATES = ['NJ', 'PA', 'MI', 'NV']
export const ONLINE_COST = 50e6

/** Online casinos are legal in only a few states; sports betting online in more. */
export function onlineProblem(s: GameState): string | null {
  const cs = casinosOf(s)
  if (cs.online) return 'Already running'
  const legal = cs.owned.some((c) => !c.build && (CITIES[c.city]?.country !== 'us' || ONLINE_STATES.includes(CITIES[c.city]?.state ?? '')))
  if (!legal) return 'Needs an open casino in New Jersey, Pennsylvania, Michigan, Nevada or abroad, where online gaming is legal'
  if (s.money < ONLINE_COST) return `Launch costs ${fmtMoney(ONLINE_COST)}`
  return null
}

export function launchOnline(s: GameState): Outcome | null {
  if (onlineProblem(s)) return null
  return {
    text: `You launched an online casino and sportsbook under your casinos' name for ${fmtMoney(ONLINE_COST)}. Expect to lose money on promotions for a few years, the way BetMGM and DraftKings did, before it pays.`,
    tone: 'good',
    money: -ONLINE_COST,
    apply: (g) => void ((g.casinos ??= { owned: [], gambling: { wagered: 0, net: 0, habit: 0, thisYear: 0, vip: 0 } }).online = { since: g.character.age, revenue: 0, lastProfit: 0 }),
  }
}

/** A year online: revenue grows toward a ceiling set by your casinos' brand; margins start deep red. */
export function onlineYear(s: GameState, rng: Rng): { revenue: number; costs: number } {
  const o = s.casinos?.online
  if (!o) return { revenue: 0, costs: 0 }
  const owned = casinosOf(s).owned.filter((c) => !c.build)
  const brand = owned.reduce((sum, c) => sum + c.rating * (c.kind === 'mega' ? 3 : c.kind === 'resort' ? 2 : 1), 0)
  const ceiling = 30e6 + brand * 4e6
  o.revenue = Math.round(o.revenue + Math.max(8e6, (ceiling - o.revenue) * 0.35) * rng.float(0.8, 1.2))
  o.revenue = Math.min(o.revenue, ceiling * 1.1)
  const age = s.character.age - o.since
  const margin = Math.min(0.25, -0.4 + age * 0.12)
  const costs = Math.round(o.revenue * (1 - margin))
  o.lastProfit = o.revenue - costs
  return { revenue: o.revenue, costs }
}

// ---------- Yearly pieces used by casinoTick ----------

/** Amenity revenue, costs and the extra gaming they bring, for one casino. */
export function amenityYear(c: Casino) {
  let revenue = 0
  let costs = 0
  let lift = 0
  const base = CASINO_KINDS[c.kind].cost * (0.7 + 0.3 * priceFactor(c.city))
  const lines: Record<string, number> = {}
  const seen: Partial<Record<Amenity, number>> = {}
  for (const a of c.amenities ?? []) {
    const d = AMENITIES[a]
    if (!d) continue
    const nth = (seen[a] = (seen[a] ?? 0) + 1)
    const fade = STACK_FADE ** (nth - 1)
    const r = base * d.cost * d.yield * (0.7 + c.rating / 170) * fade
    revenue += r
    costs += r * (1 - d.margin)
    lift += d.lift * fade
    const group =
      a === 'hotel' || a === 'convention' || a === 'spa'
        ? 'Rooms and conventions'
        : a === 'restaurants' || a === 'nightclub'
          ? 'Food, drink and nightlife'
          : a === 'mall'
            ? 'Shop rents'
            : a === 'arena'
              ? 'Entertainment'
              : 'Gaming extras'
    lines[group] = (lines[group] ?? 0) + Math.round(r)
  }
  return { revenue: Math.round(revenue), costs: Math.round(costs), lift, lines }
}

export type CasinoOpsAction =
  | { type: 'casino_amenity'; casinoId: string; amenity: Amenity }
  | { type: 'casino_amenities'; casinoId: string; amenities: Amenity[] }
  | { type: 'casino_comps'; casinoId: string; comps: CompLevel }
  | { type: 'casino_night'; casinoId: string; night: BigNight }
  | { type: 'casino_buy'; listing: number }
  | { type: 'casino_online' }

export const CASINO_OPS_TYPES = ['casino_amenity', 'casino_amenities', 'casino_comps', 'casino_night', 'casino_buy', 'casino_online']

export function casinoOpsAction(s: GameState, rng: Rng, a: CasinoOpsAction): Outcome | null {
  switch (a.type) {
    case 'casino_amenity':
      return addAmenity(s, a.casinoId, a.amenity)
    case 'casino_amenities':
      return addAmenities(s, a.casinoId, a.amenities)
    case 'casino_comps': {
      const c = casinosOf(s).owned.find((x) => x.id === a.casinoId)
      if (!c || !COMPS[a.comps] || (c.comps ?? 'standard') === a.comps) return null
      return { text: `${c.name} switched to ${COMPS[a.comps].label.toLowerCase()}.`, tone: 'neutral', apply: (g) => void (casinosOf(g).owned.find((y) => y.id === a.casinoId)!.comps = a.comps) }
    }
    case 'casino_night':
      return hostNight(s, rng, a.casinoId, a.night)
    case 'casino_buy':
      return buyListing(s, rng, a.listing)
    case 'casino_online':
      return launchOnline(s)
  }
}

/** Once a year per casino for big nights; once a year for each listing. */
export const casinoOpsKey = (a: CasinoOpsAction): string | null => (a.type === 'casino_night' ? `casino_night:${a.casinoId}` : a.type === 'casino_buy' ? `casino_buy:${a.listing}` : null)

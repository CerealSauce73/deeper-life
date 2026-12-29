import { addFollowers, feedFame } from './feed'
import { CITIES, CITY_IDS } from './places'
import type { GameEvent } from './events'
import { WORLD, worldRng, type Rng } from './rng'
import { rivalsOf } from './rivals'
import type { Business, GameState, Outcome } from './types'
import { addLog, aOrAn, clamp, fmtMoney, newId } from './util'
import { cashFor } from './divisions'
import { carriageRate, carriageTick, mediacoYear, networkYear } from './mediaco'

// ---------- Types ----------

export type OutletKind = 'newspaper' | 'magazine' | 'radio' | 'tv' | 'streaming' | 'podcast' | 'sports_network'
/** What the newsroom is told to do. */
export type Slant = 'straight' | 'friendly' | 'attack'
export type PostStyle = 'lifestyle' | 'business' | 'charity' | 'controversial'

export interface Outlet {
  id: string
  name: string
  kind: OutletKind
  value: number
  boughtFor: number
  since: number
  /** 0-100: how many people read, watch or listen. */
  audience: number
  /** 0-100: how good the journalism and shows are. */
  quality: number
  slant: Slant
  /** Rival the outlet goes after, when the slant is 'attack'. */
  target?: string
  lastYear: { revenue: number; costs: number; profit: number }
  /** A regional sports network: the teams whose local games it carries. */
  teams?: string[]
  /** Cable channels: the deal with the distributor that pays per subscriber. */
  carriage?: import('./mediaco').Carriage
}

export interface OutletListing {
  id: string
  name: string
  kind: OutletKind
  price: number
  audience: number
  quality: number
}

export interface Media {
  outlets: Outlet[]
  listings: OutletListing[]
  /** Your own social media following. */
  followers: number
  /** Followers gained or lost last year. */
  growth: number
  /** Followers gained from posts this year. */
  posted?: number
}

// ---------- Catalog ----------

export interface KindDef {
  name: string
  plural: string
  price: [number, number]
  /** Yearly profit as a share of value, for an average outlet. Startups lose money at first. */
  margin: number
  /** Where the business is heading: print shrinks, streaming grows. */
  drift: number
  swing: number
  /** How much owning one adds to your fame. */
  fame: number
  /** How strongly it moves public opinion. */
  reach: number
  /** Start your own instead of buying one. */
  launch?: number
}

export const KINDS: Record<OutletKind, KindDef> = {
  newspaper: { name: 'Newspaper', plural: 'newspapers', price: [2e7, 3e8], margin: 0.04, drift: -0.04, swing: 0.06, fame: 6, reach: 0.8 },
  magazine: { name: 'Magazine', plural: 'magazines', price: [5e6, 8e7], margin: 0.06, drift: -0.02, swing: 0.08, fame: 4, reach: 0.5, launch: 2_000_000 },
  radio: { name: 'Radio network', plural: 'radio networks', price: [1e7, 1.5e8], margin: 0.08, drift: -0.01, swing: 0.05, fame: 4, reach: 0.6 },
  tv: { name: 'TV network', plural: 'TV networks', price: [8e8, 1.2e10], margin: 0.09, drift: 0, swing: 0.07, fame: 15, reach: 1.2 },
  streaming: { name: 'Streaming service', plural: 'streaming services', price: [2e8, 5e9], margin: -0.03, drift: 0.08, swing: 0.15, fame: 10, reach: 1, launch: 300_000_000 },
  podcast: { name: 'Podcast', plural: 'podcasts', price: [1e6, 1e7], margin: 0.15, drift: 0.05, swing: 0.2, fame: 3, reach: 0.4, launch: 250_000 },
  sports_network: { name: 'Regional sports network', plural: 'regional sports networks', price: [1e8, 2e9], margin: 0.08, drift: -0.02, swing: 0.05, fame: 4, reach: 0.3 },
}

export const SLANTS: Record<Slant, { label: string; blurb: string }> = {
  straight: { label: 'Straight news', blurb: 'Honest reporting. Audiences trust it and it grows.' },
  friendly: { label: 'Make me look good', blurb: 'Glowing stories about you every year. Your image rises, but readers notice and drift away.' },
  attack: { label: 'Go after a rival', blurb: 'Hit pieces on a rival. Hurts their fortune and feeds the feud, and invites lawsuits.' },
}

export const POSTS: Record<PostStyle, { label: string; blurb: string }> = {
  lifestyle: { label: 'Show off your life', blurb: 'Cars, yachts, islands. Followers love it if you have the toys.' },
  business: { label: 'Business tips', blurb: 'Slow, steady growth, and it helps your companies a little.' },
  charity: { label: 'Good causes', blurb: 'Fewer new followers, but your image improves.' },
  controversial: { label: 'Stir up drama', blurb: 'Huge growth, but a backlash can wreck your image.' },
}

/** Local papers and stations are named after real US cities in the game. */
const US_CITIES = CITY_IDS.map((id) => CITIES[id])
  .filter((c) => c.country === 'us' && c.size !== 'town')
  .map((c) => c.name)
const NAMES: Record<OutletKind, (rng: Rng) => string> = {
  newspaper: (rng) => `The ${rng.pick(US_CITIES)} ${rng.pick(['Herald', 'Tribune', 'Gazette', 'Chronicle', 'Post', 'Courier'])}`,
  magazine: (rng) => rng.pick(['Velvet', 'Gilded', 'Apex', 'Modern Home', 'Torque', 'Vanguard', 'Glow', 'The Ledger']),
  radio: (rng) => `${rng.pick(US_CITIES)} ${rng.pick(['Talk 1010', 'FM 98', 'Rock 101', 'News Radio', 'Sports Radio'])}`,
  tv: (rng) => rng.pick(['Atlas Network', 'Horizon TV', 'Channel 7 Group', 'Liberty News Network', 'Summit Broadcasting', 'Crown Television']),
  streaming: (rng) => rng.pick(['Streamly', 'Flixbox', 'Nova+', 'Reel', 'Orbit TV']),
  podcast: (rng) => rng.pick(['The Deep End', 'Off the Record', 'Money Talks', 'Late Night Ledger']),
  sports_network: (rng) => `${rng.pick(US_CITIES)} Sports Network`,
}

// ---------- State ----------

export const newMedia = (): Media => ({ outlets: [], listings: [], followers: 0, growth: 0 })
/** Older saves have no media yet. */
export const mediaOf = (s: GameState): Media => s.media ?? newMedia()
const ensure = (g: GameState) => (g.media ??= newMedia())
const outlet = (g: GameState, id: string) => ensure(g).outlets.find((o) => o.id === id)

// ---------- Media companies ----------
// Outlets can belong to you or to a media company you run. A company pays with its own cash,
// and its outlets only spin for you while you control it (more than half the shares).

const company = (s: GameState, id?: string) => (id ? s.businesses.find((b) => b.id === id && b.type === 'media_company') : undefined)
/** Your media companies, the ones you run. */
export const mediaCompanies = (s: GameState) => s.businesses.filter((b) => b.type === 'media_company' && b.ceo)
/** A company's outlets, or yours when there's no company. */
export const outletsOf = (s: GameState, bizId?: string): Outlet[] => (bizId ? (company(s, bizId)?.outlets ?? []) : mediaOf(s).outlets)
const listOf = (g: GameState, bizId?: string): Outlet[] => (bizId ? (company(g, bizId)!.outlets ??= []) : ensure(g).outlets)
/** Finds an outlet wherever it is: yours or one of your media companies'. */
function locate(s: GameState, id: string): { o: Outlet; b?: Business } | undefined {
  const mine = mediaOf(s).outlets.find((o) => o.id === id)
  if (mine) return { o: mine }
  for (const b of s.businesses) {
    const o = b.outlets?.find((x) => x.id === id)
    if (o) return { o, b }
  }
  return undefined
}
const anyOutlet = (g: GameState, id: string) => locate(g, id)?.o
/** A company you control enough to set its editorial line. */
export const steers = (b: Business) => b.ownership > 0.5
/** Outlets whose newsroom does what you say: your own and those of media companies you control. */
export const myOutlets = (s: GameState): Outlet[] => [...mediaOf(s).outlets, ...s.businesses.filter((b) => b.outlets && steers(b)).flatMap((b) => b.outlets!)]
export const outletsValue = (b: Business) => (b.outlets ?? []).reduce((sum, o) => sum + o.value, 0)
/** People a media company employs, from what its outlets cost to run. */
export const mediaStaff = (b: Business) => 5 + Math.round((outletsValue(b) * 0.06) / 90_000)

export const mediaValue = (s: GameState) => mediaOf(s).outlets.reduce((sum, o) => sum + o.value, 0)
export const followerLabel = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : `${n}`)

/** Fame from what you own and who follows you. */
export function mediaFame(s: GameState): number {
  const owned = Math.min(
    25,
    myOutlets(s).reduce((sum, o) => sum + KINDS[o.kind].fame, 0),
  )
  const social = feedFame(s)
  return Math.round(owned + social)
}

/** Brand deals pay influencers by the follower. */
export const brandDeals = (s: GameState) => {
  const f = mediaOf(s).followers
  return f < 10_000 ? 0 : Math.round(f * 0.3 * (0.5 + s.renown.image / 100))
}

/** How much your friendly outlets help you win an election. */
export const mediaPull = (s: GameState) =>
  Math.min(
    0.15,
    myOutlets(s)
      .filter((o) => o.slant === 'friendly')
      .reduce((sum, o) => sum + (o.audience / 100) * KINDS[o.kind].reach * 0.06, 0),
  )

// ---------- Buying, selling, launching ----------

export function refreshMedia(s: GameState, rng: Rng) {
  const m = ensure(s)
  const kinds: OutletKind[] = ['newspaper', 'magazine', 'radio', 'tv', 'streaming', 'newspaper', 'radio', 'magazine']
  m.listings = Array.from({ length: 4 }, () => {
    const kind = rng.pick(kinds)
    const [lo, hi] = KINDS[kind].price
    const price = Math.round(Math.exp(rng.float(Math.log(lo), Math.log(hi))) / 100_000) * 100_000
    return { id: newId(s, 'media'), name: NAMES[kind](rng), kind, price, audience: rng.int(25, 75), quality: rng.int(30, 75) }
  })
}

/** Why a company can't spend this much: you have to run it, and it needs the cash. */
function companyProblem(s: GameState, bizId: string, cost: number): string | null {
  const b = company(s, bizId)
  if (!b) return 'No such company.'
  if (!b.ceo) return `Only the CEO of ${b.name} can do that.`
  if (cashFor(s, b) < cost) return `${b.name} needs ${fmtMoney(cost)} in cash (it has ${fmtMoney(Math.max(0, b.cash))}).`
  return null
}

/** Money out of you or the company. A company's purchase is an investment on its books. */
function pay(g: GameState, bizId: string | undefined, amount: number) {
  const b = company(g, bizId)
  if (!b) return
  b.cash -= amount
  b.period.capex += amount
}

/** Rich people buy newspapers, magazines and radio in their own name; TV and streaming are always bought by companies. */
export const COMPANY_ONLY: OutletKind[] = ['tv', 'streaming', 'sports_network']

export function buyProblem(s: GameState, l: OutletListing, bizId?: string): string | null {
  if (s.character.age < 21) return 'You can buy media from 21.'
  if (bizId) return companyProblem(s, bizId, l.price)
  if (COMPANY_ONLY.includes(l.kind)) return `A ${KINDS[l.kind].name.toLowerCase()} is bought through a company. Start a Media Company in Business.`
  if (s.money < l.price) return `You need ${fmtMoney(l.price)} in cash.`
  return null
}

export function buyOutlet(s: GameState, listingId: string, bizId?: string): Outcome | null {
  const l = mediaOf(s).listings.find((x) => x.id === listingId)
  if (!l || buyProblem(s, l, bizId)) return null
  const b = company(s, bizId)
  return {
    text: b
      ? `${b.name} bought ${l.name} for ${fmtMoney(l.price)}.`
      : `You bought ${l.name} for ${fmtMoney(l.price)}. You own ${aOrAn(KINDS[l.kind].name.toLowerCase())} now, and everyone in the business wants to be your friend.`,
    tone: 'good',
    money: b ? undefined : -l.price,
    stats: { happiness: b ? 4 : 8 },
    apply: (g) => {
      const m = ensure(g)
      m.listings = m.listings.filter((x) => x.id !== listingId)
      pay(g, bizId, l.price)
      listOf(g, bizId).push({ ...l, id: newId(g, 'outlet'), value: l.price, boughtFor: l.price, since: g.character.age, slant: 'straight', lastYear: { revenue: 0, costs: 0, profit: 0 } })
    },
  }
}

export function launchProblem(s: GameState, kind: OutletKind, bizId?: string): string | null {
  const cost = KINDS[kind].launch
  if (!cost) return 'You can only buy one of these.'
  if (s.character.age < 18) return 'You can launch one from 18.'
  if (bizId) return companyProblem(s, bizId, cost)
  if (COMPANY_ONLY.includes(kind)) return `A ${KINDS[kind].name.toLowerCase()} is launched through a company. Start a Media Company in Business.`
  if (s.money < cost) return `Launching costs ${fmtMoney(cost)}.`
  return null
}

export function launchOutlet(s: GameState, kind: OutletKind, name: string, bizId?: string): Outcome | null {
  if (launchProblem(s, kind, bizId)) return null
  const b = company(s, bizId)
  const cost = KINDS[kind].launch!
  const title = name.trim() || (kind === 'podcast' ? `The ${s.character.firstName} ${s.character.lastName} Show` : kind === 'magazine' ? s.character.lastName : `${s.character.lastName}+`)
  // Your own followers become your first audience.
  const audience = clamp(5 + mediaFame(s) + s.renown.fame / 5)
  return {
    text: `${b ? b.name : 'You'} launched ${title}, ${aOrAn(KINDS[kind].name.toLowerCase())}, for ${fmtMoney(cost)}.${kind === 'streaming' ? ' Expect years of losses before it pays off.' : ''}`,
    tone: 'good',
    money: b ? undefined : -cost,
    stats: { happiness: 6 },
    apply: (g) => {
      pay(g, bizId, cost)
      listOf(g, bizId).push({
        id: newId(g, 'outlet'),
        name: title,
        kind,
        value: Math.round(cost * 0.7),
        boughtFor: cost,
        since: g.character.age,
        audience,
        quality: 50,
        slant: 'straight',
        lastYear: { revenue: 0, costs: 0, profit: 0 },
      })
    },
  }
}

export function sellOutlet(s: GameState, id: string): Outcome | null {
  const at = locate(s, id)
  if (!at || (at.b && !at.b.ceo)) return null
  const { o, b } = at
  const price = Math.round(o.value * 0.97)
  if (b)
    return {
      text: `${b.name} sold ${o.name} for ${fmtMoney(price)}.`,
      tone: price >= o.boughtFor ? 'good' : 'neutral',
      apply: (g) => {
        const x = g.businesses.find((y) => y.id === b.id)!
        x.outlets = (x.outlets ?? []).filter((y) => y.id !== id)
        x.cash += price
      },
    }
  return {
    text: `You sold ${o.name} for ${fmtMoney(price)}.`,
    tone: price >= o.boughtFor ? 'good' : 'neutral',
    money: price,
    capitalGain: price - o.boughtFor,
    apply: (g) => void (ensure(g).outlets = ensure(g).outlets.filter((x) => x.id !== id)),
  }
}

/** Put an outlet you own into your media company, as capital: no cash changes hands. */
export function moveProblem(s: GameState, id: string, bizId: string): string | null {
  const b = company(s, bizId)
  if (!mediaOf(s).outlets.some((o) => o.id === id)) return 'You only can move outlets you own yourself.'
  if (!b) return 'Pick a media company.'
  if (!b.ceo) return `Only the CEO of ${b.name} can take it in.`
  if (b.ownership < 0.5) return `You need at least half of ${b.name} to put assets in for free.`
  return null
}

export function moveOutlet(s: GameState, id: string, bizId: string): Outcome | null {
  if (moveProblem(s, id, bizId)) return null
  const o = mediaOf(s).outlets.find((x) => x.id === id)!
  const b = company(s, bizId)!
  return {
    text: `You put ${o.name} into ${b.name}. It runs on the company's books now${b.listing ? ', and shareholders get a piece of it' : ''}.`,
    tone: 'neutral',
    apply: (g) => {
      const m = ensure(g)
      const x = m.outlets.find((y) => y.id === id)!
      m.outlets = m.outlets.filter((y) => y.id !== id)
      const c = company(g, bizId)!
      ;(c.outlets ??= []).push(x)
      c.paidIn += x.value
      c.invested += x.value
    },
  }
}

export const investCost = (o: Outlet) => Math.max(100_000, Math.round(o.value * 0.05))

/** Hire star reporters, hosts and producers. */
export function investProblem(s: GameState, id: string): string | null {
  const at = locate(s, id)
  if (!at) return 'No such outlet.'
  if (at.o.quality >= 100) return 'Quality is already at the top.'
  if (at.b) return companyProblem(s, at.b.id, investCost(at.o))
  return s.money < investCost(at.o) ? `You need ${fmtMoney(investCost(at.o))}.` : null
}

export function investOutlet(s: GameState, id: string): Outcome | null {
  if (investProblem(s, id)) return null
  const { o, b } = locate(s, id)!
  return {
    text: `${b ? b.name : 'You'} poured ${fmtMoney(investCost(o))} into ${o.name}: new talent, new shows, a sharper newsroom.`,
    tone: 'good',
    money: b ? undefined : -investCost(o),
    apply: (g) => {
      if (b) g.businesses.find((y) => y.id === b.id)!.cash -= investCost(o)
      const x = anyOutlet(g, id)!
      x.quality = clamp(x.quality + 15)
      x.audience = clamp(x.audience + 3)
    },
  }
}

/** A company's newsroom takes orders from you only while you run it and own more than half. */
export function slantProblem(s: GameState, id: string): string | null {
  const at = locate(s, id)
  if (!at) return 'No such outlet.'
  if (at.b && (!at.b.ceo || !steers(at.b))) return `You need to run ${at.b.name} and own more than half of it to set the editorial line.`
  return null
}

export function setSlant(s: GameState, id: string, slant: Slant, target?: string): Outcome | null {
  if (slantProblem(s, id)) return null
  const o = locate(s, id)!.o
  if (slant === 'attack' && !rivalsOf(s).some((r) => r.id === target)) return null
  const rival = rivalsOf(s).find((r) => r.id === target)
  return {
    text:
      slant === 'straight'
        ? `You told ${o.name} to just report the news.`
        : slant === 'friendly'
          ? `You let the editors at ${o.name} know what kind of coverage you'd like.`
          : `${o.name} started digging into ${rival!.name}.`,
    tone: 'neutral',
    apply: (g) => {
      const x = anyOutlet(g, id)!
      x.slant = slant
      if (slant === 'attack') x.target = target
      else delete x.target
    },
  }
}

// ---------- Social media ----------

export function postProblem(s: GameState): string | null {
  return s.character.age < 13 ? 'You can open an account at 13.' : null
}

export function postSocial(s: GameState, rng: Rng, style: PostStyle): Outcome | null {
  if (postProblem(s)) return null
  const m = mediaOf(s)
  const base = 500 + s.renown.fame * 3000 + Math.max(0, s.stats.looks - 50) * 400
  const toys = new Set(s.lifestyle.items.map((i) => i.category)).size
  const rate = { lifestyle: 0.15 + toys * 0.05, business: 0.12, charity: 0.08, controversial: 0.4 }[style]
  let gain = Math.round((base + m.followers * rate) * rng.float(0.6, 1.4))
  if (style === 'controversial' && rng.chance(0.35)) {
    gain = Math.round(gain * 0.5)
    return {
      text: `Your post blew up, and not in a good way. You gained ${followerLabel(gain)} followers, but the backlash was brutal.`,
      tone: 'bad',
      stats: { happiness: -5 },
      apply: (g) => {
        addFollowers(g, gain)
        g.renown.image = clamp(g.renown.image - 8)
        g.renown.fame = clamp(g.renown.fame + 2)
      },
    }
  }
  if (style === 'lifestyle' && toys === 0) gain = Math.round(gain * 0.4)
  return {
    text:
      style === 'charity'
        ? `Your posts about good causes earned ${followerLabel(gain)} new followers and plenty of goodwill.`
        : style === 'business'
          ? `Your business threads gained ${followerLabel(gain)} followers. Founders quote you now.`
          : style === 'lifestyle'
            ? toys
              ? `Your feed of cars, boats and sunsets gained ${followerLabel(gain)} followers.`
              : `You posted your breakfast. ${followerLabel(gain)} people followed anyway.`
            : `Your hot takes went viral. ${followerLabel(gain)} new followers.`,
    tone: 'good',
    stats: { happiness: 3 },
    apply: (g) => {
      addFollowers(g, gain)
      if (style === 'charity') g.renown.image = clamp(g.renown.image + 3)
      if (style === 'controversial') g.renown.fame = clamp(g.renown.fame + 2)
    },
  }
}

// ---------- Yearly ----------

export function mediaTick(s: GameState, rng: Rng): { income: number; expenses: number } {
  if (s.character.age >= 21) refreshMedia(s, worldRng(s, WORLD.media))
  const m = s.media
  if (!m) return { income: 0, expenses: 0 }
  let income = 0
  let expenses = 0
  for (const o of m.outlets) {
    const y = outletYear(s, o, rng, true)
    income += y.revenue
    expenses += y.costs
  }
  // Brand deals for influencers; followers drift away if you go quiet.
  const deals = brandDeals(s)
  if (deals) income += deals
  if (deals && m.followers >= 1_000_000 && !s.flags.million_followers) {
    s.flags.million_followers = true
    addLog(s, 'You passed a million followers. Brands are lining up.', 'good')
  }
  return { income, expenses }
}

/** One outlet's year: ad money, running costs, audience and value. Spin only works when `steered`. */
function outletYear(s: GameState, o: Outlet, rng: Rng, steered: boolean, quality = 0) {
  if (o.kind === 'sports_network') return networkYear(s, o, rng)
  const k = KINDS[o.kind]
  const scale = (0.6 + o.quality / 125) * (0.7 + o.audience / 170)
  const revenue = Math.round(o.value * Math.max(0.1, k.margin + 0.12) * scale * rng.float(0.85, 1.15) * (1 + s.stocks.change * 0.5) * carriageRate(s, o))
  const costs = Math.round(o.value * 0.12 * (k.margin < 0 ? 1.3 : 1))
  o.lastYear = { revenue, costs, profit: revenue - costs }
  // A board that answers to other shareholders won't run a vanity newsroom.
  if (!steered && o.slant !== 'straight') {
    o.slant = 'straight'
    delete o.target
  }
  // Audiences follow quality and walk away from obvious spin.
  o.audience = clamp(o.audience + (o.quality - 50) / 15 + (o.slant === 'straight' ? 1 : -3) + rng.int(-2, 2))
  // Talent leaves and shows age; a normal budget holds quality in the 50s, lean lets it slide, prestige lifts it.
  o.quality = clamp(o.quality + quality + Math.round((55 - o.quality) / 10) - 1)
  o.value = Math.max(Math.round(k.price[0] * 0.1), Math.round(o.value * (1 + k.drift + (rng.next() - 0.5) * 2 * k.swing + (o.audience - 50) / 800)))
  if (o.slant === 'friendly') s.renown.image = clamp(s.renown.image + Math.max(1, Math.round((o.audience / 25) * k.reach)))
  if (o.slant === 'attack') {
    const r = rivalsOf(s).find((x) => x.id === o.target)
    if (!r) {
      o.slant = 'straight'
      delete o.target
    } else {
      r.worth = Math.round(r.worth * (1 - 0.02 * k.reach * (o.audience / 50)))
      r.feud = clamp(r.feud + 6)
    }
  }
  return { revenue, costs }
}

/** A media company's year from its outlets. The content budget moves quality: lean slips, prestige climbs. */
export function mediaYear(s: GameState, b: Business, rng: Rng, lever?: string): { revenue: number; costs: number } {
  const quality = lever === 'lean' ? -2 : lever === 'prestige' ? 4 : 0
  carriageTick(s, b)
  const more = mediacoYear(s, b, rng, lever)
  let revenue = more.revenue
  let costs = more.costs
  for (const o of b.outlets ?? []) {
    const y = outletYear(s, o, rng, steers(b), quality)
    revenue += y.revenue
    costs += y.costs
  }
  const os = b.outlets ?? []
  if (os.length) b.reputation = clamp(os.reduce((a, o) => a + o.quality * 0.6 + o.audience * 0.4, 0) / os.length)
  return { revenue, costs }
}

/** A media company short of cash sells outlets, smallest first, before it would go under. */
export function sellToCover(s: GameState, b: Business) {
  const sold: string[] = []
  while (b.cash < 0 && b.outlets?.length) {
    const o = [...b.outlets].sort((x, y) => x.value - y.value)[0]
    b.outlets = b.outlets.filter((x) => x !== o)
    b.cash += Math.round(o.value * 0.9)
    sold.push(o.name)
  }
  if (sold.length) addLog(s, `${b.name} ran short of cash and sold ${sold.join(', ')} to pay its bills.`, 'bad')
}

// ---------- Events ----------

const paper = (s: GameState) => mediaOf(s).outlets.find((o) => o.kind === 'newspaper' || o.kind === 'tv' || o.kind === 'magazine')
const attacker = (s: GameState) => mediaOf(s).outlets.find((o) => o.slant === 'attack')
const bigNews = (s: GameState) => mediaOf(s).outlets.find((o) => (o.kind === 'tv' || o.kind === 'newspaper' || o.kind === 'radio') && o.audience >= 40)

export const MEDIA_EVENTS: GameEvent[] = [
  {
    id: 'hacking_scandal',
    minAge: 21,
    cooldown: 8,
    weight: 0.5,
    when: (s) => !!paper(s),
    text: (s) => `Reporters at ${paper(s)!.name} were caught hacking celebrities' phones. The police and the public want answers.`,
    choices: [
      {
        label: 'Fire the editor and apologize',
        resolve: (s) => {
          const id = paper(s)!.id
          return {
            text: 'You fired the editor and apologized on the front page. The storm passed.',
            tone: 'neutral',
            apply: (g) => {
              const o = outlet(g, id)!
              o.audience = clamp(o.audience - 8)
              o.value = Math.round(o.value * 0.9)
            },
          }
        },
      },
      {
        label: 'Close it down',
        resolve: (s) => {
          const o = paper(s)!
          return {
            text: `You shut ${o.name} down overnight. Brutal, but it ended the story.`,
            tone: 'neutral',
            money: Math.round(o.value * 0.3),
            apply: (g) => {
              ensure(g).outlets = ensure(g).outlets.filter((x) => x.id !== o.id)
              g.renown.image = clamp(g.renown.image + 2)
            },
          }
        },
      },
      {
        label: 'Deny everything',
        resolve: (s, rng) => {
          const id = paper(s)!.id
          return rng.chance(0.4)
            ? { text: 'The story faded. Nobody could prove you knew.', tone: 'good' }
            : {
                text: 'Emails proved you knew. A public inquiry dragged your name through the mud and advertisers fled.',
                tone: 'bad',
                stats: { happiness: -8 },
                apply: (g) => {
                  g.renown.image = clamp(g.renown.image - 15)
                  const o = outlet(g, id)!
                  o.value = Math.round(o.value * 0.7)
                  o.audience = clamp(o.audience - 15)
                },
              }
        },
      },
    ],
  },
  {
    id: 'defamation_suit',
    minAge: 21,
    cooldown: 4,
    weight: 0.9,
    when: (s) => !!attacker(s) && rivalsOf(s).some((r) => r.id === attacker(s)!.target),
    text: (s) => {
      const o = attacker(s)!
      const r = rivalsOf(s).find((x) => x.id === o.target)!
      return `${r.name} sued ${o.name} for defamation, claiming ${fmtMoney(Math.round(o.value * 0.2))} in damages.`
    },
    choices: [
      {
        label: 'Settle',
        resolve: (s) => {
          const o = attacker(s)!
          return {
            text: `You settled and ran a retraction. ${o.name} backed off.`,
            tone: 'neutral',
            money: -Math.round(o.value * 0.08),
            apply: (g) => {
              const x = outlet(g, o.id)!
              x.slant = 'straight'
              delete x.target
            },
          }
        },
      },
      {
        label: 'Fight it in court',
        resolve: (s, rng) => {
          const o = attacker(s)!
          return rng.chance(0.5)
            ? {
                text: 'The judge sided with the press. Your reporters were right, and now everyone knows it.',
                tone: 'good',
                money: -1_000_000,
                apply: (g) => void (outlet(g, o.id)!.audience = clamp(outlet(g, o.id)!.audience + 5)),
              }
            : {
                text: 'You lost. The jury awarded huge damages and the retraction ran on your own front page.',
                tone: 'bad',
                money: -Math.round(o.value * 0.2),
                apply: (g) => void (g.renown.image = clamp(g.renown.image - 6)),
              }
        },
      },
    ],
  },
  {
    id: 'viral_moment',
    minAge: 13,
    cooldown: 5,
    weight: 0.6,
    when: (s) => mediaOf(s).followers >= 50_000,
    text: () => 'A clip of you went viral overnight. Millions are watching, and a talk show wants you on tonight.',
    choices: [
      {
        label: 'Go on the show',
        resolve: (_s, rng) =>
          rng.chance(0.7)
            ? { text: 'You were charming. Your following exploded.', tone: 'good', apply: (g) => void (ensure(g).followers = Math.round(ensure(g).followers * 1.5) + 100_000) }
            : { text: 'You froze on live TV. The memes will outlive you.', tone: 'bad', stats: { happiness: -6 }, apply: (g) => void (ensure(g).followers = Math.round(ensure(g).followers * 1.2)) },
      },
      { label: 'Stay quiet', resolve: () => ({ text: 'You let it blow over. A few thousand new followers stuck around.', tone: 'neutral', apply: (g) => void (ensure(g).followers += 5_000) }) },
    ],
  },
  {
    id: 'candidate_courts_you',
    minAge: 25,
    cooldown: 6,
    weight: 0.6,
    when: (s) => !!bigNews(s),
    text: (s) => `A presidential hopeful came to your office asking ${bigNews(s)!.name} to back their campaign.`,
    choices: [
      {
        label: 'Endorse them',
        resolve: (_s, rng) =>
          rng.chance(0.5)
            ? { text: 'They won, and they remember who helped. Doors open for you in the capital.', tone: 'good', apply: (g) => void (g.politics.influence = clamp(g.politics.influence + 25)) }
            : { text: 'They lost badly. Half your audience thinks you picked a side.', tone: 'bad', apply: (g) => void (g.renown.image = clamp(g.renown.image - 5)) },
      },
      {
        label: 'Stay neutral',
        resolve: () => ({ text: 'You stayed neutral. Viewers trust you a bit more for it.', tone: 'neutral', apply: (g) => void (g.renown.image = clamp(g.renown.image + 1)) }),
      },
    ],
  },
]

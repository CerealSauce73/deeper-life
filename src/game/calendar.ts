import { inPrison } from './crime'
import { mail } from './inbox'
import { addContact, contactOf, introduce, networkOf, standingOf, type Circle } from './network'
import { OFFICES } from './politics'
import { regulationOf } from './regulation'
import { WORLD, worldRng, type Rng } from './rng'
import { meetSomeone } from './social'
import type { Business, BusinessType, GameState, Outcome } from './types'
import { clamp, fmtMoney, spouseOrPartner } from './util'

// The social calendar: the real rooms where the rich and powerful meet every year, from Davos in
// January to St. Barts at New Year's. Some only take invitations, which depend on your standing (money,
// fame, clubs and friends). Others you can buy into, often through a company, or get into by owning the
// right thing: a racehorse at the Derby, a superyacht in Monaco, a sports team at the Super Bowl.
// Each is once a year. You meet people, and sometimes a deal comes out of it.

export type GalaId =
  | 'davos'
  | 'super_bowl'
  | 'oscars_party'
  | 'ted'
  | 'masters'
  | 'coachella'
  | 'met_gala'
  | 'derby'
  | 'milken'
  | 'cannes'
  | 'monaco'
  | 'ascot'
  | 'aspen'
  | 'sun_valley'
  | 'wimbledon'
  | 'burning_man'
  | 'paris_fashion'
  | 'fii'
  | 'art_basel'
  | 'st_barts'

/** What can come out of a night: a client for a company, a policy friend, press, a big name, a date. */
export type DealKind = 'client' | 'policy' | 'press' | 'intro' | 'date'

export interface Gala {
  name: string
  month: number
  place: string
  blurb: string
  circles: Circle[]
  /** How rich the room is, 0-4 (see network.ts). */
  tier: number
  meet: [number, number]
  /** Travel, hotel and the ticket, once you're in. */
  cost: number
  /** Standing at which invitations start to come. Missing: you can't be invited, only buy in or qualify. */
  invite?: number
  /** Pay your way in. */
  buy?: { label: string; cost: number; need?: (s: GameState, worth: number) => string | null }
  /** Get in by what you own or who you are. */
  tie?: { label: string; has: (s: GameState) => boolean }
  deals: DealKind[]
  fame?: number
  image?: number
  happiness: number
}

const revenueOf = (b: Business) => b.lastYear?.revenue ?? 0
const companyOver = (s: GameState, revenue: number, types?: BusinessType[]) => s.businesses.some((b) => revenueOf(b) >= revenue && (!types || types.includes(b.type)))
const superyacht = (s: GameState) => s.lifestyle.items.some((i) => i.category === 'boat' && i.value >= 20_000_000)
const ownsArt = (s: GameState) => s.lifestyle.items.some((i) => i.category === 'art')
const racehorse = (s: GameState) => (s.passions?.horses ?? []).length > 0
const teamOwner = (s: GameState) => (s.sports?.teams ?? []).length > 0
const showbiz = (s: GameState) => !!(s.showbiz?.acting || s.showbiz?.music)
const nationalOffice = (s: GameState) => !!s.politics.office && OFFICES[s.politics.office.kind].national
const MOGUL_TYPES: BusinessType[] = ['media_company', 'tech_startup', 'game_studio', 'telecom', 'cloud', 'film_studio', 'record_label']
const BRAND_TYPES: BusinessType[] = ['retail_store', 'franchise', 'media_company', 'film_studio', 'record_label', 'tech_startup', 'hotel', 'automaker', 'brewery', 'restaurant']
const needCompany =
  (revenue: number, types?: BusinessType[], what = 'a company') =>
  (s: GameState) =>
    companyOver(s, revenue, types) ? null : `Needs ${what} with ${fmtMoney(revenue)}+ in revenue.`
const needStanding = (n: number) => (s: GameState, worth: number) => (standingOf(s, worth) >= n ? null : `Needs standing ${n}.`)

export const GALAS: Record<GalaId, Gala> = {
  davos: {
    name: 'World Economic Forum in Davos',
    month: 1,
    place: 'Davos, Switzerland',
    blurb: 'Heads of state, central bankers and CEOs in a ski town. Real business happens in the hotel suites.',
    circles: ['finance', 'business', 'politics'],
    tier: 4,
    meet: [1, 3],
    cost: 40_000,
    invite: 80,
    buy: { label: 'Partner through your company', cost: 650_000, need: needCompany(1e9) },
    tie: { label: 'Members of Congress and up are invited', has: nationalOffice },
    deals: ['policy', 'client', 'intro', 'policy'],
    fame: 2,
    happiness: 3,
  },
  super_bowl: {
    name: 'The Super Bowl',
    month: 2,
    place: 'This year’s host city',
    blurb: 'The parties all week matter as much as the game.',
    circles: ['business', 'celebrity', 'finance'],
    tier: 3,
    meet: [1, 2],
    cost: 15_000,
    invite: 50,
    buy: { label: 'A corporate suite for clients', cost: 1_000_000, need: needCompany(100e6) },
    tie: { label: 'Team owners sit in the league box', has: teamOwner },
    deals: ['client', 'client', 'intro'],
    happiness: 8,
  },
  oscars_party: {
    name: 'The Oscars party in Beverly Hills',
    month: 3,
    place: 'Beverly Hills',
    blurb: 'The after-party everyone in Hollywood wants to be at. The guest list is the story.',
    circles: ['celebrity', 'arts'],
    tier: 3,
    meet: [1, 3],
    cost: 10_000,
    invite: 72,
    tie: { label: 'Actors, singers and studio owners get in', has: (s) => showbiz(s) || companyOver(s, 50e6, ['film_studio', 'media_company', 'record_label']) },
    deals: ['press', 'date', 'intro'],
    fame: 4,
    happiness: 8,
  },
  ted: {
    name: 'TED',
    month: 4,
    place: 'Vancouver',
    blurb: 'Eighteen-minute talks and a crowd of founders, scientists and donors.',
    circles: ['business', 'arts', 'finance'],
    tier: 2,
    meet: [1, 2],
    cost: 12_000,
    buy: { label: 'Buy a pass', cost: 12_500, need: needStanding(20) },
    tie: { label: 'Famous people are asked to give a talk', has: (s) => s.renown.fame >= 50 },
    deals: ['press', 'intro'],
    image: 1,
    happiness: 4,
  },
  masters: {
    name: 'The Masters at Augusta',
    month: 4,
    place: 'Augusta, Georgia',
    blurb: 'Pimento cheese, azaleas and the most exclusive club in golf.',
    circles: ['business', 'finance', 'old_money'],
    tier: 3,
    meet: [1, 2],
    cost: 8_000,
    invite: 85,
    buy: { label: 'Badges from a broker', cost: 25_000, need: needStanding(30) },
    deals: ['client', 'intro'],
    happiness: 6,
  },
  coachella: {
    name: 'Coachella',
    month: 4,
    place: 'Indio, California',
    blurb: 'Desert heat, brand parties and every influencer you have heard of.',
    circles: ['celebrity', 'arts'],
    tier: 2,
    meet: [0, 2],
    cost: 5_000,
    buy: { label: 'VIP passes and a house', cost: 15_000 },
    deals: ['date', 'press'],
    happiness: 9,
  },
  met_gala: {
    name: 'The Met Gala',
    month: 5,
    place: 'New York',
    blurb: 'The most photographed staircase in the world. Every name is approved by the editor.',
    circles: ['celebrity', 'arts', 'old_money'],
    tier: 3,
    meet: [1, 3],
    cost: 75_000,
    invite: 75,
    buy: {
      label: 'A table through your brand',
      cost: 350_000,
      need: (s) => (s.renown.image < 45 ? 'The editor turns down names with a bad image.' : needCompany(200e6, BRAND_TYPES, 'a consumer brand')(s)),
    },
    tie: { label: 'The very famous are invited', has: (s) => s.renown.fame >= 80 },
    deals: ['press', 'press', 'client', 'date'],
    fame: 6,
    image: 2,
    happiness: 8,
  },
  derby: {
    name: 'The Kentucky Derby',
    month: 5,
    place: 'Louisville',
    blurb: 'Hats, mint juleps and two minutes of racing.',
    circles: ['old_money', 'business'],
    tier: 2,
    meet: [1, 2],
    cost: 6_000,
    buy: { label: 'Seats on Millionaires Row', cost: 15_000 },
    tie: { label: "Owners watch from the owners' boxes", has: racehorse },
    deals: ['intro', 'client'],
    happiness: 7,
  },
  milken: {
    name: 'The Milken Global Conference',
    month: 5,
    place: 'Beverly Hills',
    blurb: 'Dealmakers, fund managers and sovereign wealth funds at the Beverly Hilton.',
    circles: ['finance', 'business', 'politics'],
    tier: 3,
    meet: [1, 3],
    cost: 10_000,
    buy: { label: 'Buy a pass', cost: 25_000, need: needStanding(30) },
    deals: ['intro', 'client', 'policy'],
    happiness: 3,
  },
  cannes: {
    name: 'Cannes Film Festival',
    month: 5,
    place: 'Cannes, France',
    blurb: 'Premieres on the Croisette and deals made on yachts in the harbor.',
    circles: ['celebrity', 'arts', 'finance'],
    tier: 3,
    meet: [1, 3],
    cost: 30_000,
    buy: { label: 'The yacht-party circuit', cost: 60_000, need: needStanding(50) },
    tie: { label: 'Film people and studio owners get credentials', has: (s) => !!s.showbiz?.acting || companyOver(s, 20e6, ['film_studio', 'media_company']) },
    deals: ['client', 'press', 'date'],
    fame: 3,
    happiness: 8,
  },
  monaco: {
    name: 'Monaco Grand Prix',
    month: 5,
    place: 'Monte Carlo',
    blurb: 'Champagne on deck while the cars scream past the harbor.',
    circles: ['celebrity', 'finance', 'old_money'],
    tier: 3,
    meet: [1, 3],
    cost: 30_000,
    buy: { label: 'A spot on a friend’s yacht', cost: 50_000, need: needStanding(50) },
    tie: { label: 'Bring your own superyacht into the harbor, or own an F1 team or a stake in one', has: (s) => superyacht(s) || s.businesses.some((b) => !!b.f1) || !!s.f1Stakes?.length },
    deals: ['intro', 'date', 'client'],
    fame: 2,
    happiness: 9,
  },
  ascot: {
    name: 'Royal Ascot',
    month: 6,
    place: 'Berkshire, England',
    blurb: 'Top hats and the Royal Enclosure, where you need a member to vouch for you.',
    circles: ['old_money', 'finance'],
    tier: 3,
    meet: [1, 2],
    cost: 20_000,
    invite: 70,
    tie: { label: 'Owners with horses running get badges', has: racehorse },
    deals: ['intro'],
    image: 1,
    happiness: 6,
  },
  aspen: {
    name: 'Aspen Ideas Festival',
    month: 6,
    place: 'Aspen, Colorado',
    blurb: 'Senators, writers and CEOs on panels in a mountain meadow.',
    circles: ['politics', 'arts', 'business'],
    tier: 2,
    meet: [1, 2],
    cost: 8_000,
    buy: { label: 'Buy a pass', cost: 5_000, need: needStanding(25) },
    deals: ['policy', 'intro'],
    happiness: 4,
  },
  sun_valley: {
    name: 'The Sun Valley conference',
    month: 7,
    place: 'Sun Valley, Idaho',
    blurb: 'The bankers’ invite-only week for media and tech moguls. Mergers start on the walking paths.',
    circles: ['business', 'celebrity', 'finance'],
    tier: 4,
    meet: [1, 3],
    cost: 0,
    invite: 82,
    tie: { label: 'Owners of big media and tech companies are invited', has: (s) => companyOver(s, 500e6, MOGUL_TYPES) },
    deals: ['client', 'intro', 'client'],
    happiness: 6,
  },
  wimbledon: {
    name: 'The Royal Box at Wimbledon',
    month: 7,
    place: 'London',
    blurb: 'Seventy-four seats, by invitation only. Strawberries and cream.',
    circles: ['old_money', 'celebrity'],
    tier: 3,
    meet: [1, 2],
    cost: 15_000,
    invite: 85,
    tie: { label: 'The very famous are invited', has: (s) => s.renown.fame >= 85 },
    deals: ['press', 'intro'],
    fame: 2,
    image: 2,
    happiness: 6,
  },
  burning_man: {
    name: 'Burning Man',
    month: 8,
    place: 'Black Rock Desert, Nevada',
    blurb: 'A week in the dust. The tech crowd’s turnkey camps come with chefs and air conditioning.',
    circles: ['business', 'arts', 'celebrity'],
    tier: 2,
    meet: [1, 3],
    cost: 5_000,
    buy: { label: 'A plug-and-play camp', cost: 100_000 },
    deals: ['intro', 'date'],
    happiness: 10,
  },
  paris_fashion: {
    name: 'Paris Fashion Week, front row',
    month: 9,
    place: 'Paris',
    blurb: 'The front row is a ranking, and everyone checks it.',
    circles: ['arts', 'celebrity', 'old_money'],
    tier: 3,
    meet: [1, 2],
    cost: 25_000,
    invite: 72,
    buy: { label: 'Seats through your brand', cost: 150_000, need: needCompany(100e6, BRAND_TYPES, 'a consumer brand') },
    tie: { label: 'Famous faces get front-row seats', has: (s) => s.renown.fame >= 65 },
    deals: ['press', 'client'],
    fame: 3,
    happiness: 6,
  },
  fii: {
    name: 'The Future Investment Initiative',
    month: 10,
    place: 'Riyadh',
    blurb: 'A sovereign wealth fund’s conference where billions get pledged on stage. Not everyone likes the photos.',
    circles: ['finance', 'business', 'politics'],
    tier: 4,
    meet: [1, 3],
    cost: 30_000,
    invite: 78,
    buy: { label: 'Go as a company leader', cost: 25_000, need: needCompany(1e9) },
    deals: ['client', 'client', 'intro'],
    image: -2,
    happiness: 2,
  },
  art_basel: {
    name: 'Art Basel Miami Beach',
    month: 12,
    place: 'Miami Beach',
    blurb: 'The VIP preview, then a week of parties. Galleries hand out the first-look cards to real collectors.',
    circles: ['arts', 'old_money', 'finance'],
    tier: 3,
    meet: [1, 3],
    cost: 20_000,
    invite: 50,
    tie: { label: 'Collectors who own art get a VIP card', has: ownsArt },
    deals: ['intro', 'press', 'date'],
    happiness: 7,
  },
  st_barts: {
    name: "New Year's Eve in St. Barts",
    month: 12,
    place: 'St. Barthélemy',
    blurb: 'The harbor at Gustavia fills with superyachts. The parties go until sunrise.',
    circles: ['celebrity', 'finance', 'old_money'],
    tier: 4,
    meet: [1, 3],
    cost: 40_000,
    buy: { label: 'Rent a villa', cost: 250_000, need: needStanding(60) },
    tie: { label: 'Anchor your superyacht in the harbor', has: superyacht },
    deals: ['intro', 'date'],
    fame: 1,
    happiness: 10,
  },
}
export const GALA_IDS = (Object.keys(GALAS) as GalaId[]).sort((a, b) => GALAS[a].month - GALAS[b].month)
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export interface Calendar {
  /** Invitations for this year. */
  invites: GalaId[]
  /** Times you went, by event. */
  went: Partial<Record<GalaId, number>>
}

export const calendarOf = (s: GameState): Calendar => s.calendar ?? { invites: [], went: {} }
const ensure = (g: GameState) => (g.calendar ??= { invites: [], went: {} })

export type Way = 'invite' | 'tie' | 'buy'

/** How you'd get in this year, best way first, or why you can't. */
export function wayIn(s: GameState, id: GalaId, worth: number): { way: Way; cost: number; label: string } | { why: string } {
  const g = GALAS[id]
  if (calendarOf(s).invites.includes(id)) return { way: 'invite', cost: g.cost, label: 'You were invited' }
  if (g.tie?.has(s)) return { way: 'tie', cost: g.cost, label: g.tie.label }
  if (g.buy) {
    const why = g.buy.need?.(s, worth)
    if (!why) return { way: 'buy', cost: g.cost + g.buy.cost, label: g.buy.label }
    return { why }
  }
  return { why: g.invite ? `Invitation only (standing about ${g.invite}+)${g.tie ? ` · ${g.tie.label.toLowerCase()}` : ''}` : (g.tie?.label ?? 'Invitation only') }
}

export function galaProblem(s: GameState, id: GalaId, worth: number): string | null {
  if (s.character.age < 18) return 'You need to be 18.'
  if (inPrison(s)) return "You're in prison."
  if (s.actionsThisYear.includes(`gala:${id}`)) return 'You already went this year.'
  const w = wayIn(s, id, worth)
  if ('why' in w) return w.why
  if (s.money < w.cost) return `It costs ${fmtMoney(w.cost)}.`
  return null
}

const listText = (items: string[]) => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`)
const biggest = (s: GameState) => [...s.businesses].filter((b) => b.lastYear).sort((a, b) => revenueOf(b) - revenueOf(a))[0]

function attend(s: GameState, rng: Rng, id: GalaId, worth: number): Outcome | null {
  if (galaProblem(s, id, worth)) return null
  const g = GALAS[id]
  const w = wayIn(s, id, worth) as { way: Way; cost: number; label: string }
  const charm = (s.stats.looks - 50) / 100 + (s.stats.smarts - 50) / 200
  const count = Math.max(0, rng.int(g.meet[0], g.meet[1]) + (rng.chance(Math.max(0, charm)) ? 1 : 0))
  const met = Array.from({ length: count }, () => introduce(s, rng, rng.pick(g.circles), g.tier, `${g.name}`))
  const old = (s.network?.contacts ?? []).filter((c) => g.circles.includes(c.circle) && !c.bust)
  const reunions = old.sort(() => rng.next() - 0.5).slice(0, 3)
  let fame = g.fame ?? 0
  let image = g.image ?? 0
  let happiness = g.happiness
  let twist = ''
  let boost: { businessId: string; mult: number; age: number } | undefined
  let ear = false
  let next: Outcome | null = null
  const roll = rng.next()
  if (id === 'ted' && w.way === 'tie') {
    twist += rng.chance(0.75) ? ' Your talk got a standing ovation and millions of views.' : ' Your talk was fine. Nobody shared it.'
    fame += twist.includes('millions') ? 5 : 1
  }
  if (roll < 0.06) {
    twist += rng.pick([
      ' You were photographed looking bored next to a royal.',
      ' You argued with a famous guest and it made the gossip pages.',
      ' You wore almost the same thing as someone far more famous.',
    ])
    image -= 3
    happiness -= 3
  } else if (roll < 0.62) {
    const deal = rng.pick(g.deals)
    const top = biggest(s)
    if (deal === 'client' && top) {
      const mult = 1 + rng.float(0.04, 0.08) + g.tier * 0.02
      boost = { businessId: top.id, mult, age: s.character.age + 1 }
      twist += ` Over dinner you lined up a big client for ${top.name}: about ${Math.round((mult - 1) * 100)}% more revenue next year.`
    } else if (deal === 'policy') {
      ear = true
      twist += ` You got real time with ${rng.pick(['a senator who chairs a key committee', 'a cabinet secretary', 'two governors', 'the Treasury secretary'])}. Your bills will get a better hearing this year.`
    } else if (deal === 'press') {
      fame += 3
      image += 1
      twist += ' The photos of you were everywhere the next morning.'
    } else if (deal === 'date' && !spouseOrPartner(s)) {
      next = meetSomeone(s, rng, 'date', { rich: true, where: `at ${g.name}` })
    } else {
      met.push(introduce(s, rng, rng.pick(g.circles), Math.min(4, g.tier + 1), `${g.name}`))
      twist += ' Someone you have read about for years asked for your number.'
    }
  }
  const names = met.map((c) => `${c.name} (${c.title})`)
  const how = w.way === 'buy' ? ` (${w.label.toLowerCase()})` : w.way === 'tie' ? '' : ' as an invited guest'
  return {
    text: `You went to ${g.name}${how}${w.cost ? `, ${fmtMoney(w.cost)} all in` : ''}.${names.length ? ` You met ${listText(names)}.` : ''}${reunions.length ? ` You caught up with ${listText(reunions.map((c) => c.name.split(' ')[0]))}.` : ''}${twist}`,
    tone: image < 0 ? 'neutral' : 'good',
    money: -w.cost,
    stats: { happiness },
    next: next?.next,
    apply: (gs) => {
      next?.apply?.(gs)
      const cal = ensure(gs)
      cal.invites = cal.invites.filter((x) => x !== id)
      cal.went[id] = (cal.went[id] ?? 0) + 1
      const net = networkOf(gs)
      net.attended += 1
      for (const c of met) addContact(gs, { ...c, id: `c${gs.nextId++}` })
      for (const r of reunions) {
        const c = contactOf(gs, r.id)
        if (c) {
          c.closeness = clamp(c.closeness + 6)
          c.seen = gs.character.age
        }
      }
      if (boost) net.boost = boost
      if (ear) {
        const reg = (gs.regulation ??= regulationOf(gs))
        reg.ear = gs.character.age
        gs.politics.influence = clamp(gs.politics.influence + 5)
      }
      gs.renown.fame = clamp(gs.renown.fame + fame)
      gs.renown.image = clamp(gs.renown.image + image)
    },
  }
}

/** This year's invitations. Call after the network's invitations go out. */
export function calendarTick(s: GameState, worth: number) {
  if (s.character.age < 18) return
  const cal = ensure(s)
  cal.invites = []
  if (inPrison(s)) return
  const standing = standingOf(s, worth)
  const rng = worldRng(s, WORLD.calendar)
  for (const id of GALA_IDS) {
    const need = GALAS[id].invite
    if (need === undefined || standing < need) continue
    if (rng.chance(Math.min(0.9, 0.45 + (standing - need) / 40))) cal.invites.push(id)
  }
  if (cal.invites.length) mail(s, 'Your assistant', 'The social calendar', `Invitations this year: ${cal.invites.map((id) => GALAS[id].name).join('; ')}. RSVP on the Network tab.`, 'good')
}

export type CalendarAction = { type: 'gala_go'; gala: GalaId }
export const CALENDAR_TYPES = ['gala_go']
export const calendarKey = (a: CalendarAction) => `gala:${a.gala}`
export const calendarAction = (s: GameState, rng: Rng, a: CalendarAction, worth: number) => attend(s, rng, a.gala, worth)

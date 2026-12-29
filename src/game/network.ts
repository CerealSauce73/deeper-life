import { casinosOf } from './casino'
import { exclusiveDeal } from './angel'
import { inPrison } from './crime'
import type { GameEvent } from './events'
import { mail } from './inbox'
import { randomFirstName, randomLastName } from './names'
import { residence } from './realestate'
import { rivalsOf } from './rivals'
import type { Rng } from './rng'
import { meetSomeone } from './social'
import type { Business, GameState, Gender, Outcome, Relative } from './types'
import { addLog, aOrAn, clamp, fmtMoney, newId, spouseOrPartner } from './util'
import { billionaireSeat, titleOf, worldOf, yearOf } from './world'

// Networking: social standing, invitations, contacts with money and pull, clubs, parties and favors.

// ---------- Types ----------

export type Circle = 'business' | 'finance' | 'old_money' | 'celebrity' | 'politics' | 'arts'
export type NetEventId = 'mixer' | 'conference' | 'charity_gala' | 'fundraiser' | 'art_fair' | 'premiere' | 'hamptons' | 'big_game' | 'monaco' | 'fashion_gala' | 'forum' | 'moguls' | 'private_dinner'
export type ClubId = 'country_club' | 'members_club' | 'yacht_club' | 'founders' | 'investors' | 'national_golf'
export type PartySize = 'dinner' | 'cocktail' | 'gala'
export type Favor = 'client' | 'deal' | 'publicity' | 'politics' | 'set_up' | 'introduce'

export interface Contact {
  id: string
  name: string
  gender: Gender
  age: number
  circle: Circle
  title: string
  worth: number
  /** 0-100. Fades every year you don't see them. */
  closeness: number
  /** Where you met. */
  met: string
  /** Your age when you met, and when you last saw them. */
  since: number
  seen: number
  /** Favors they owe you; negative means you owe them. */
  owes: number
  /** Lost their fortune. */
  bust?: boolean
  /** Works for you now: "companyId:role:name". */
  exec?: string
  /** An executive at a company you met, by world person id. */
  insider?: string
  /** You made them a real friend: their id on your friends list. */
  friend?: string
}

export interface Invite {
  event: NetEventId
  /** A contact who got you in, if it came through a friend. */
  host?: string
}

/** Money you put into a contact's venture, or lent them. Settles when you reach `due`. */
export interface Bet {
  kind: 'venture' | 'loan'
  contact: string
  name: string
  amount: number
  due: number
}

export interface Network {
  contacts: Contact[]
  invites: Invite[]
  clubs: ClubId[]
  /** Builds as you host well, fades a little each year. */
  hostRep: number
  attended: number
  bets: Bet[]
  /** A client a contact sent to one of your companies, for next year. */
  boost?: { businessId: string; mult: number; age: number }
}

// ---------- Catalog ----------

export const CIRCLES: Record<Circle, { label: string; titles: string[] }> = {
  business: {
    label: 'Business',
    titles: [
      'restaurant group owner',
      'software founder',
      'franchise owner',
      'logistics CEO',
      'retail chain owner',
      'tech CEO',
      'car dealership owner',
      'real estate developer',
      'biotech founder',
      'hotel chain owner',
    ],
  },
  finance: {
    label: 'Finance',
    titles: ['hedge fund manager', 'private equity partner', 'venture capitalist', 'investment banker', 'family office head', 'bond trader', 'sovereign fund adviser'],
  },
  old_money: {
    label: 'Old money',
    titles: ['shipping heiress', 'society hostess', 'railroad heir', 'department store heiress', 'fourth-generation banker', 'vineyard owner', 'timber heir'],
  },
  celebrity: {
    label: 'Celebrities',
    titles: ['movie star', 'pop star', 'basketball star', 'talk show host', 'supermodel', 'film director', 'rapper', 'tennis champion'],
  },
  politics: {
    label: 'Politics',
    titles: ['senator', 'governor', 'lobbyist', 'ambassador', 'mayor', 'cabinet secretary', 'party fundraiser'],
  },
  arts: {
    label: 'Arts',
    titles: ['painter', 'gallery owner', 'fashion designer', 'architect', 'museum director', 'celebrity chef', 'novelist'],
  },
}
export const CIRCLE_IDS = Object.keys(CIRCLES) as Circle[]

/** Net worth ranges for the people you meet, by how exclusive the room is. */
const WORTH_TIERS: [number, number][] = [
  [300_000, 3_000_000],
  [2_000_000, 25_000_000],
  [15_000_000, 250_000_000],
  [150_000_000, 3_000_000_000],
  [1_500_000_000, 60_000_000_000],
]

export interface NetEvent {
  label: string
  /** How it reads in a sentence: "You went to ...". */
  phrase: string
  blurb: string
  /** Social standing needed to be invited. */
  standing: number
  cost: number
  circles: Circle[]
  /** Index into WORTH_TIERS. */
  tier: number
  meet: [number, number]
  fame?: number
  image?: number
  happiness: number
  /** Anyone can go, no invitation needed. */
  open?: boolean
}

export const NET_EVENTS: Record<NetEventId, NetEvent> = {
  mixer: {
    label: 'Chamber of commerce mixer',
    phrase: 'a chamber of commerce mixer',
    blurb: 'Name tags, warm wine and business cards.',
    standing: 0,
    cost: 40,
    circles: ['business'],
    tier: 0,
    meet: [0, 2],
    happiness: 1,
    open: true,
  },
  conference: {
    label: 'Industry conference',
    phrase: 'an industry conference',
    blurb: 'Panels by day, hotel bars by night.',
    standing: 10,
    cost: 2_500,
    circles: ['business', 'finance'],
    tier: 1,
    meet: [1, 2],
    happiness: 2,
    open: true,
  },
  charity_gala: {
    label: 'Charity gala',
    phrase: 'a black-tie charity gala',
    blurb: 'A ballroom, a silent auction and a lot of old money.',
    standing: 25,
    cost: 10_000,
    circles: ['old_money', 'business', 'celebrity'],
    tier: 2,
    meet: [1, 3],
    image: 3,
    happiness: 4,
  },
  fundraiser: {
    label: 'Political fundraiser',
    phrase: 'a political fundraiser dinner',
    blurb: 'A plate costs $25,000. The candidate shakes every hand.',
    standing: 25,
    cost: 25_000,
    circles: ['politics', 'business'],
    tier: 2,
    meet: [1, 2],
    happiness: 2,
  },
  art_fair: {
    label: 'Art fair VIP preview',
    phrase: 'the VIP preview of a big art fair',
    blurb: 'Collectors get the first look before the public is let in.',
    standing: 35,
    cost: 5_000,
    circles: ['arts', 'old_money', 'finance'],
    tier: 2,
    meet: [1, 3],
    happiness: 4,
  },
  premiere: {
    label: 'Movie premiere',
    phrase: 'a movie premiere and the afterparty',
    blurb: 'Red carpet, flashbulbs and an afterparty in the hills.',
    standing: 40,
    cost: 8_000,
    circles: ['celebrity', 'arts'],
    tier: 2,
    meet: [1, 3],
    fame: 3,
    happiness: 6,
  },
  hamptons: {
    label: 'Hamptons summer party',
    phrase: 'a summer party in the Hamptons',
    blurb: 'White linen, a lawn by the ocean and the whole finance crowd.',
    standing: 45,
    cost: 3_000,
    circles: ['old_money', 'finance', 'celebrity'],
    tier: 3,
    meet: [1, 3],
    happiness: 6,
  },
  big_game: {
    label: "Owner's suite at the big game",
    phrase: "an owner's suite at the championship game",
    blurb: 'The best seats are behind glass with a buffet.',
    standing: 45,
    cost: 5_000,
    circles: ['business', 'celebrity', 'finance'],
    tier: 3,
    meet: [1, 2],
    happiness: 7,
  },
  monaco: {
    label: 'Grand Prix weekend in Monaco',
    phrase: 'Grand Prix weekend on a superyacht in Monaco',
    blurb: 'Champagne on deck while the cars scream past the harbor.',
    standing: 60,
    cost: 30_000,
    circles: ['celebrity', 'finance', 'old_money'],
    tier: 3,
    meet: [1, 3],
    fame: 2,
    happiness: 9,
  },
  fashion_gala: {
    label: 'Museum fashion gala',
    phrase: "the museum's spring fashion gala",
    blurb: 'The most photographed staircase in the world. Seats are $75,000.',
    standing: 70,
    cost: 75_000,
    circles: ['celebrity', 'arts', 'old_money'],
    tier: 3,
    meet: [1, 3],
    fame: 5,
    image: 2,
    happiness: 8,
  },
  forum: {
    label: 'Alpine economic forum',
    phrase: 'the economic forum in the Alps',
    blurb: 'Heads of state, central bankers and CEOs in a ski town.',
    standing: 65,
    cost: 70_000,
    circles: ['finance', 'business', 'politics'],
    tier: 4,
    meet: [1, 3],
    fame: 2,
    happiness: 3,
  },
  moguls: {
    label: "The moguls' summer retreat",
    phrase: "the moguls' summer retreat in Idaho",
    blurb: 'Fleece vests, private jets and deals made on the walking paths.',
    standing: 75,
    cost: 0,
    circles: ['business', 'celebrity', 'finance'],
    tier: 4,
    meet: [1, 3],
    happiness: 6,
  },
  private_dinner: {
    label: "Private dinner at a billionaire's estate",
    phrase: "a private dinner at a billionaire's estate",
    blurb: 'Twelve people at one table. Everyone there could buy a country.',
    standing: 80,
    cost: 0,
    circles: ['finance', 'business', 'politics'],
    tier: 4,
    meet: [1, 2],
    happiness: 5,
  },
}
export const NET_EVENT_IDS = Object.keys(NET_EVENTS) as NetEventId[]
export const OPEN_EVENTS = NET_EVENT_IDS.filter((id) => NET_EVENTS[id].open)

export interface Club {
  label: string
  blurb: string
  initiation: number
  dues: number
  /** Standing it adds while you're a member. */
  standing: number
  circles: Circle[]
  tier: number
}

export const CLUBS: Record<ClubId, Club> = {
  country_club: {
    label: 'Country club',
    blurb: 'Golf, tennis and a dining room full of local business owners.',
    initiation: 75_000,
    dues: 18_000,
    standing: 3,
    circles: ['business', 'old_money'],
    tier: 1,
  },
  members_club: {
    label: "Private members' club",
    blurb: 'A townhouse club for creative types. Members vote you in.',
    initiation: 2_500,
    dues: 4_000,
    standing: 2,
    circles: ['celebrity', 'arts'],
    tier: 1,
  },
  founders: {
    label: 'Young Founders Organization',
    blurb: 'Monthly forums where company owners trade notes.',
    initiation: 5_000,
    dues: 12_000,
    standing: 3,
    circles: ['business'],
    tier: 2,
  },
  investors: {
    label: 'The Twenty-One',
    blurb: 'An investor circle. Members pitch each other their best deals.',
    initiation: 0,
    dues: 35_000,
    standing: 3,
    circles: ['finance'],
    tier: 3,
  },
  yacht_club: {
    label: 'Yacht club',
    blurb: 'Regattas, blazers and very old families.',
    initiation: 150_000,
    dues: 30_000,
    standing: 4,
    circles: ['old_money', 'finance'],
    tier: 3,
  },
  national_golf: {
    label: 'Magnolia National Golf Club',
    blurb: 'The most exclusive course in the country. There is no application.',
    initiation: 300_000,
    dues: 40_000,
    standing: 6,
    circles: ['business', 'finance', 'politics'],
    tier: 4,
  },
}
export const CLUB_IDS = Object.keys(CLUBS) as ClubId[]

export const PARTIES: Record<
  PartySize,
  {
    label: string
    blurb: string
    cost: number
    guests: number
    rep: number
    plusOnes: number
    standing: number
  }
> = {
  dinner: {
    label: 'Dinner party',
    blurb: 'Eight people at your table and a good bottle of wine.',
    cost: 4_000,
    guests: 6,
    rep: 1,
    plusOnes: 0,
    standing: 0,
  },
  cocktail: {
    label: 'Cocktail party',
    blurb: 'A bartender, a jazz trio and forty guests.',
    cost: 40_000,
    guests: 30,
    rep: 2,
    plusOnes: 1,
    standing: 20,
  },
  gala: {
    label: 'Host a charity gala',
    blurb: 'Three hundred guests, a famous band and a cause.',
    cost: 600_000,
    guests: 300,
    rep: 4,
    plusOnes: 3,
    standing: 40,
  },
}

export const FAVORS: Record<Favor, { label: string; blurb: string; circles: Circle[] }> = {
  client: {
    label: 'Send a client my way',
    blurb: 'A big customer for your biggest company next year.',
    circles: ['business', 'finance'],
  },
  deal: {
    label: 'Let me in on a deal',
    blurb: 'A startup round that is not open to just anyone.',
    circles: ['finance', 'old_money', 'business'],
  },
  publicity: {
    label: 'Help my profile',
    blurb: 'A photo together, a mention, an introduction to the right editor.',
    circles: ['celebrity', 'arts'],
  },
  politics: {
    label: 'Political support',
    blurb: 'Their backing makes your voice count in politics.',
    circles: ['politics'],
  },
  set_up: {
    label: 'Set me up on a date',
    blurb: 'They know someone you should meet.',
    circles: CIRCLE_IDS,
  },
  introduce: {
    label: 'Introduce me to someone',
    blurb: 'A friend of theirs, a step up from them.',
    circles: CIRCLE_IDS,
  },
}

/** Closeness needed before you can make a contact a real friend. */
export const FRIEND_CLOSENESS = 60

/** Closeness needed before you can ask a favor. */
export const FAVOR_CLOSENESS = 45

// ---------- State ----------

export const networkOf = (s: GameState): Network =>
  (s.network ??= {
    contacts: [],
    invites: [],
    clubs: [],
    hostRep: 0,
    attended: 0,
    bets: [],
  })
export const contactOf = (s: GameState, id: string | undefined) => s.network?.contacts.find((c) => c.id === id)

/** "a", "a and b", "a, b and c". */
const listText = (items: string[]) => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`)
const shuffle = <T>(rng: Rng, list: T[]) =>
  list
    .map((x) => ({ x, k: rng.next() }))
    .sort((a, b) => a.k - b.k)
    .map((y) => y.x)
const between = (rng: Rng, [lo, hi]: [number, number]) => Math.exp(rng.float(Math.log(lo), Math.log(hi)))
const roundWorth = (n: number) => {
  const step = Math.pow(10, Math.max(4, Math.floor(Math.log10(Math.max(1, n))) - 1))
  return Math.round(n / step) * step
}

/** A name nobody in your book already has. */
function freshName(s: GameState, rng: Rng, gender: Gender) {
  const taken = new Set((s.network?.contacts ?? []).map((c) => c.name))
  let name = `${randomFirstName(rng, gender)} ${randomLastName(rng)}`
  for (let i = 0; i < 5 && taken.has(name); i++) name = `${randomFirstName(rng, gender)} ${randomLastName(rng)}`
  return name
}

function newContact(s: GameState, rng: Rng, circle: Circle, tier: number, met: string): Contact {
  const gender = rng.pick<Gender>(['male', 'female'])
  const t = Math.max(0, Math.min(WORTH_TIERS.length - 1, tier))
  const politician = circle === 'politics' && t >= 2
  const c: Contact = {
    id: `c${s.nextId++}`,
    name: freshName(s, rng, gender),
    gender,
    age: Math.max(24, Math.min(85, s.character.age + rng.int(-15, 20))),
    circle,
    title: rng.pick(CIRCLES[circle].titles),
    // Politicians are seldom the richest people in the room; their pull is the point.
    worth: roundWorth(between(rng, WORTH_TIERS[politician ? t - 1 : t])),
    closeness: rng.int(18, 35),
    met,
    since: s.character.age,
    seen: s.character.age,
    owes: 0,
  }
  if (!businessBillionaire(c)) return c
  // A billion in business means a real company: they run one, or their family does.
  const seat = billionaireSeat(s, rng, c.title, circle === 'finance')
  if (!seat) return { ...c, worth: UNTIED_CAP }
  const p = seat.exec
  return { ...c, name: p.name, gender: p.gender, age: yearOf(s) - p.born, title: titleOf(s, p.id), worth: seat.worth, insider: p.id }
}

/** The most someone in business can be worth without a real company behind them. */
const UNTIED_CAP = 950_000_000
const businessBillionaire = (c: Contact) => (c.circle === 'business' || c.circle === 'finance') && c.worth >= 1e9 && !c.insider && !c.exec

/** Business billionaires from older saves with no real company behind them leave your book. Friends stay, a little less rich. */
export function dropUntiedBillionaires(s: GameState) {
  const n = s.network
  if (!n) return
  for (const c of n.contacts) if (businessBillionaire(c) && c.friend) c.worth = UNTIED_CAP
  n.contacts = n.contacts.filter((c) => !businessBillionaire(c))
}

/** Someone new to meet, without touching the game state: the caller gives them an id. */
export const introduce = (s: GameState, rng: Rng, circle: Circle, tier: number, met: string): Contact => newContact({ ...s }, rng, circle, tier, met)

/** Adds a contact. There's no limit: people only leave the book when closeness fades to nothing. */
export function addContact(s: GameState, c: Contact) {
  const n = networkOf(s)
  if (c.insider && n.contacts.some((x) => x.insider === c.insider)) return
  n.contacts.push(c)
  // An executive at a real company: their card and the company's people screen are the same person.
  if (c.insider) {
    const k = (worldOf(s).known[c.insider] ??= { closeness: c.closeness, met: s.character.age, seen: s.character.age })
    k.contactId = c.id
  }
}

const FEMALE_EXECS = new Set(['Priya', 'Mei', 'Imani', 'Nadia', 'Elena', 'Sasha', 'Dana', 'Morgan', 'Olivia', 'Emma', 'Ava', 'Sofia', 'Mia', 'Grace', 'Maya', 'Nora', 'Zoe', 'Chloe'])
const hashOf = (t: string) => [...t].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 100_000, 7)

/** Executives you hire become people you know. They stay close while they work for you, and keep your number after they leave. */
export function syncExecContacts(s: GameState) {
  if (!s.network && !s.businesses.some((b) => Object.values(b.execs).some(Boolean))) return
  const n = networkOf(s)
  const age = s.character.age
  const now = new Set<string>()
  for (const b of s.businesses)
    for (const [role, e] of Object.entries(b.execs)) {
      if (!e) continue
      const key = `${b.id}:${role}:${e.name}`
      now.add(key)
      const title = `${role.toUpperCase()} of ${b.name}`
      let c = n.contacts.find((x) => x.exec === key)
      if (!c) {
        const h = hashOf(e.name)
        c = {
          id: `c${s.nextId++}`,
          name: e.name,
          gender: FEMALE_EXECS.has(e.name.split(' ')[0]) ? 'female' : 'male',
          age: 36 + (h % 24),
          circle: 'business',
          title,
          // Years of big paychecks and stock add up.
          worth: roundWorth(Math.max(500_000, e.salary * (4 + (h % 8)))),
          closeness: 45,
          met: `hiring them at ${b.name}`,
          since: e.since ?? age,
          seen: age,
          owes: 0,
          exec: key,
        }
        addContact(s, c)
      }
      c.title = title
      c.seen = age
      c.closeness = Math.max(c.closeness, 40)
    }
  for (const c of n.contacts)
    if (c.exec && !now.has(c.exec)) {
      c.title = `former ${c.title}`
      delete c.exec
    }
}

export const contactLine = (c: Contact) => `${c.name}, ${aOrAn(c.title)}${c.bust ? ' (lost it all)' : ''}`

// ---------- Social standing ----------

export const standingLabel = (n: number) => (n >= 80 ? 'Society A-list' : n >= 60 ? 'Inner circle' : n >= 40 ? 'Well connected' : n >= 20 ? 'Up-and-comer' : 'Outsider')

/** What your standing is made of. Each part is in points out of 100. */
export function standingParts(s: GameState, worth: number): { label: string; points: number }[] {
  const n = s.network
  const close = (n?.contacts ?? []).filter((c) => c.closeness >= 40 && !c.bust)
  const reach = close.reduce((sum, c) => sum + (c.closeness / 100) * Math.max(0, Math.log10(c.worth) - 6) * 0.8, 0)
  const parts = [
    {
      label: 'Net worth',
      points: worth < 1e5 ? 0 : Math.min(55, (Math.log10(worth) - 5) * 10),
    },
    { label: 'Fame', points: s.renown.fame * 0.3 },
    { label: 'Public image', points: (s.renown.image - 50) / 5 },
    {
      label: 'Clubs',
      points: Math.min(
        15,
        (n?.clubs ?? []).reduce((sum, c) => sum + CLUBS[c].standing, 0),
      ),
    },
    { label: 'Who you know', points: Math.min(15, reach) },
    { label: 'Parties you threw', points: Math.min(8, n?.hostRep ?? 0) },
    { label: 'Public office', points: s.politics.office ? 5 : 0 },
  ]
  return parts.map((p) => ({ ...p, points: Math.round(p.points) })).filter((p) => p.points !== 0)
}

export const standingOf = (s: GameState, worth: number) => clamp(standingParts(s, worth).reduce((sum, p) => sum + p.points, 0))

// ---------- Events ----------

export function attendProblem(s: GameState, id: NetEventId, worth: number): string | null {
  const e = NET_EVENTS[id]
  if (s.character.age < 18) return 'You need to be 18.'
  if (inPrison(s)) return "You're in prison."
  if (!e.open && !networkOf(s).invites.some((i) => i.event === id)) return 'You need an invitation.'
  if (id === 'conference' && !s.job && !s.businesses.length) return 'You need a job or a business to get a badge.'
  if (e.open && standingOf(s, worth) < e.standing) return `Needs standing ${e.standing}.`
  if (s.money < e.cost) return `It costs ${fmtMoney(e.cost)}.`
  return null
}

function attend(s: GameState, rng: Rng, id: NetEventId, worth: number): Outcome | null {
  if (attendProblem(s, id, worth)) return null
  const e = NET_EVENTS[id]
  const n = networkOf(s)
  const invite = n.invites.find((i) => i.event === id)
  // Looks and smarts help you work a room.
  const charm = (s.stats.looks - 50) / 100 + (s.stats.smarts - 50) / 200
  const count = Math.max(0, rng.int(e.meet[0], e.meet[1]) + (rng.chance(Math.max(0, charm)) ? 1 : 0))
  const met: Contact[] = []
  for (let i = 0; i < count; i++) met.push(newContact(s, rng, rng.pick(e.circles), e.tier, e.phrase))
  const old = n.contacts.filter((c) => e.circles.includes(c.circle))
  const reunions = shuffle(rng, old).slice(0, 3)

  let twist = ''
  let image = e.image ?? 0
  let fame = e.fame ?? 0
  let happiness = e.happiness
  let next: Outcome | null = null
  let boost: Network['boost'] | undefined
  const roll = rng.next()
  const biggest = biggestBusiness(s)
  if (roll < 0.07) {
    twist = rng.pick([' You spilled red wine on the host and it was all anyone talked about.', " You mixed up two guests' names, loudly, twice.", ' You told a joke that landed very badly.'])
    image -= 4
    happiness -= 3
  } else if (roll < 0.14 && e.tier >= 2) {
    twist = ' A photo of you ended up in the society pages.'
    fame += 3
  } else if (roll < 0.2 && biggest) {
    const mult = 1 + rng.float(0.05, 0.15)
    twist = ` You got talking with a buyer who wants to work with ${biggest.name} next year.`
    boost = { businessId: biggest.id, mult, age: s.character.age + 1 }
  } else if (roll < 0.25 && !spouseOrPartner(s)) {
    next = meetSomeone(s, rng, 'date', {
      rich: e.tier >= 2,
      where: `at ${e.phrase}`,
    })
  }

  const names = met.map((c) => (met.length > 1 ? `${c.name} (${c.title})` : contactLine(c)))
  const metText = names.length ? ` You met ${listText(names)}.` : " You didn't really click with anyone new."
  const reunion = reunions.length ? ` You caught up with ${listText(reunions.map((c) => c.name.split(' ')[0]))}.` : ''
  return {
    text: `You went to ${e.phrase}${invite?.host ? ` as ${invite.host}'s guest` : ''}${e.cost ? ` (${fmtMoney(e.cost)})` : ''}.${metText}${reunion}${twist}`,
    tone: image < 0 ? 'neutral' : 'good',
    money: -e.cost,
    stats: { happiness },
    next: next?.next,
    apply: (g) => {
      next?.apply?.(g)
      const net = networkOf(g)
      net.invites = net.invites.filter((i) => i.event !== id)
      net.attended += 1
      for (const c of met) addContact(g, c)
      for (const r of reunions) {
        const c = contactOf(g, r.id)
        if (c) {
          c.closeness = clamp(c.closeness + 6)
          c.seen = g.character.age
        }
      }
      if (boost) net.boost = boost
      g.renown.fame = clamp(g.renown.fame + fame)
      g.renown.image = clamp(g.renown.image + image)
      if (id === 'fundraiser') g.politics.influence = clamp(g.politics.influence + 8)
    },
  }
}

function decline(s: GameState, id: NetEventId): Outcome | null {
  const n = networkOf(s)
  const invite = n.invites.find((i) => i.event === id)
  if (!invite) return null
  const host = invite.host ? n.contacts.find((c) => c.name === invite.host) : undefined
  return {
    text: `You sent your regrets to ${NET_EVENTS[id].phrase}.${host ? ` ${host.name.split(' ')[0]} was a little hurt.` : ''}`,
    tone: 'neutral',
    apply: (g) => {
      const net = networkOf(g)
      net.invites = net.invites.filter((i) => i.event !== id)
      const h = host && contactOf(g, host.id)
      if (h) h.closeness = clamp(h.closeness - 4)
    },
  }
}

/** Invitations for the coming year: your standing opens doors, and close friends bring you along. */
function sendInvites(s: GameState, rng: Rng, standing: number) {
  const n = networkOf(s)
  n.invites = []
  if (s.character.age < 18 || inPrison(s)) return
  const showbiz = !!(s.showbiz?.music || s.showbiz?.acting)
  for (const id of NET_EVENT_IDS) {
    const e = NET_EVENTS[id]
    if (e.open || ON_CALENDAR.has(id)) continue
    const need = e.standing - (id === 'premiere' && showbiz ? 25 : 0) - (id === 'fundraiser' && s.politics.party ? 10 : 0)
    if (standing >= need && rng.chance(Math.min(0.85, 0.35 + (standing - need) / 60))) n.invites.push({ event: id })
  }
  // A friend can get you into a room you couldn't get into yourself.
  const friends = n.contacts.filter((c) => c.closeness >= 60 && !c.bust)
  for (const f of shuffle(rng, friends).slice(0, 2)) {
    const reach = NET_EVENT_IDS.filter(
      (id) => !NET_EVENTS[id].open && !ON_CALENDAR.has(id) && !n.invites.some((i) => i.event === id) && NET_EVENTS[id].standing <= standing + 20 && NET_EVENTS[id].tier <= tierOfWorth(f.worth) + 1,
    )
    if (reach.length && rng.chance(0.5)) n.invites.push({ event: rng.pick(reach), host: f.name })
  }
  n.invites = n.invites.slice(-6)
  if (n.invites.length)
    mail(
      s,
      'Your assistant',
      n.invites.length === 1 ? 'An invitation came in' : `${n.invites.length} invitations came in`,
      `This year you're invited to ${n.invites.map((i) => NET_EVENTS[i.event].phrase + (i.host ? ` (through ${i.host})` : '')).join('; ')}. RSVP on the Network tab.`,
      'good',
    )
}

/** Rooms that are now real events on the social calendar (calendar.ts). Old invitations to them still work. */
const ON_CALENDAR = new Set<NetEventId>(['fashion_gala', 'forum', 'moguls', 'monaco', 'art_fair', 'big_game'])

const tierOfWorth = (w: number) =>
  Math.max(
    0,
    WORTH_TIERS.findIndex(([, hi]) => w <= hi),
  )

// ---------- Clubs ----------

export function clubProblem(s: GameState, id: ClubId, worth: number, standing: number): string | null {
  const c = CLUBS[id]
  const n = networkOf(s)
  if (s.character.age < 21) return 'You need to be 21.'
  if (n.clubs.includes(id)) return null
  if (id === 'country_club' && worth < 1e6) return 'Needs $1M net worth.'
  if (id === 'members_club' && standing < 15 && !(s.showbiz?.music || s.showbiz?.acting)) return 'Needs standing 15, or a music or acting career.'
  if (id === 'founders' && (s.character.age >= 50 || !s.businesses.some((b) => b.lastYear.revenue >= 10e6))) return 'For owners under 50 with $10M+ in revenue.'
  if ((id === 'investors' || id === 'yacht_club') && worth < 20e6) return 'Needs $20M net worth.'
  if (id === 'national_golf' && standing < 70) return 'Members invite you once your standing is 70.'
  if (s.money < c.initiation + c.dues) return `Joining costs ${fmtMoney(c.initiation)} plus ${fmtMoney(c.dues)} a year.`
  return null
}

function joinClub(s: GameState, id: ClubId, worth: number, standing: number): Outcome | null {
  const n = networkOf(s)
  if (n.clubs.includes(id) || clubProblem(s, id, worth, standing)) return null
  const c = CLUBS[id]
  return {
    text: `You joined the ${c.label}${c.initiation ? ` (${fmtMoney(c.initiation)} to join)` : ''}. Dues are ${fmtMoney(c.dues)} a year.`,
    tone: 'good',
    money: -c.initiation,
    stats: { happiness: 3 },
    apply: (g) => void networkOf(g).clubs.push(id),
  }
}

function leaveClub(s: GameState, id: ClubId): Outcome | null {
  if (!networkOf(s).clubs.includes(id)) return null
  return {
    text: `You let your ${CLUBS[id].label} membership go.`,
    tone: 'neutral',
    apply: (g) => void (networkOf(g).clubs = networkOf(g).clubs.filter((c) => c !== id)),
  }
}

export const clubDues = (s: GameState) => (s.network?.clubs ?? []).reduce((sum, c) => sum + CLUBS[c].dues, 0)

// ---------- Hosting ----------

export function hostProblem(s: GameState, size: PartySize, standing: number): string | null {
  const p = PARTIES[size]
  if (s.character.age < 18) return 'You need to be 18.'
  if (inPrison(s)) return "You're in prison."
  if (s.home.kind === 'parents') return 'You need your own place.'
  if (size === 'cocktail' && (residence(s)?.value ?? 0) < 1e6) return 'Needs a home worth $1M.'
  if (standing < p.standing) return `Needs standing ${p.standing}.`
  if (s.money < p.cost) return `It costs ${fmtMoney(p.cost)}.`
  return null
}

function host(s: GameState, rng: Rng, size: PartySize, standing: number): Outcome | null {
  if (hostProblem(s, size, standing)) return null
  const p = PARTIES[size]
  const n = networkOf(s)
  const guests = [...n.contacts].sort((a, b) => b.closeness - a.closeness).slice(0, p.guests)
  const plus: Contact[] = []
  const top = Math.max(0, ...guests.map((g) => tierOfWorth(g.worth)))
  for (let i = 0; i < p.plusOnes; i++) if (rng.chance(0.7)) plus.push(newContact(s, rng, rng.pick(CIRCLE_IDS), Math.max(1, top), 'your party'))
  const flop = rng.chance(0.1)
  const guestText = guests.length
    ? ` ${guests.length === 1 ? guests[0].name : `${guests.length} of your contacts`} came.`
    : ' None of your contacts could make it, so it was mostly friends and neighbors.'
  const plusText = plus.length ? ` Guests brought ${listText(plus.map((c) => (plus.length > 1 ? `${c.name} (${c.title})` : contactLine(c))))}.` : ''
  const flopText = flop ? rng.pick([' The caterer was two hours late.', ' A guest got very drunk and fell into the pool.', ' The neighbors called the police about the noise.']) : ''
  return {
    text: `You threw ${aOrAn(p.label.toLowerCase().replace(/^host a /, ''))} (${fmtMoney(p.cost)}).${guestText}${plusText}${flopText}`,
    tone: flop ? 'neutral' : 'good',
    money: -p.cost,
    stats: { happiness: flop ? 2 : 6 },
    closeness: { friend: 4 },
    apply: (g) => {
      const net = networkOf(g)
      for (const x of guests) {
        const c = contactOf(g, x.id)
        if (c) {
          c.closeness = clamp(c.closeness + (flop ? 4 : 8))
          c.seen = g.character.age
        }
      }
      for (const c of plus) addContact(g, c)
      net.hostRep = Math.min(10, net.hostRep + (flop ? p.rep / 2 : p.rep))
      if (size === 'gala') {
        g.renown.fame = clamp(g.renown.fame + 3)
        g.renown.image = clamp(g.renown.image + (flop ? 0 : 4))
      }
    },
  }
}

// ---------- Contacts ----------

export function befriendProblem(s: GameState, c: Contact): string | null {
  if (c.friend && s.family.some((r) => r.id === c.friend && r.alive && r.relation === 'friend')) return 'Already your friend'
  if (c.bust && c.closeness < FRIEND_CLOSENESS) return 'Not close enough yet'
  if (c.closeness < FRIEND_CLOSENESS) return `Get to ${FRIEND_CLOSENESS} closeness first`
  return null
}

/** Turns a close contact into a real friend: they join your friends list and stay in your book for favors. */
function befriend(s: GameState, id: string): Outcome | null {
  const c = contactOf(s, id)
  if (!c || s.character.age < 18 || befriendProblem(s, c)) return null
  const [first, ...rest] = c.name.split(' ')
  return {
    text: `${first} isn't just a contact anymore. You two are real friends now.`,
    tone: 'good',
    stats: { happiness: 4 },
    apply: (g) => {
      const x = contactOf(g, id)
      if (!x) return
      const f: Relative = {
        id: newId(g, 'p'),
        firstName: first,
        lastName: rest.join(' ') || g.character.lastName,
        gender: x.gender,
        age: x.age,
        alive: true,
        relation: 'friend',
        closeness: Math.min(100, x.closeness + 5),
        since: x.since,
        // Their work comes with them: a founder is still a founder.
        life: { job: x.title.charAt(0).toUpperCase() + x.title.slice(1), wealth: x.worth },
        met: x.met.startsWith('through') ? x.met : `at ${x.met}`,
      }
      g.family.push(f)
      x.friend = f.id
      x.seen = g.character.age
    },
  }
}

function catchUp(s: GameState, id: string): Outcome | null {
  const c = contactOf(s, id)
  if (!c || s.character.age < 18) return null
  const first = c.name.split(' ')[0]
  const cost = catchUpCost(c)
  if (s.money < cost) return null
  const how =
    c.circle === 'finance'
      ? 'over a long lunch'
      : c.circle === 'celebrity'
        ? 'backstage after a show'
        : c.circle === 'politics'
          ? 'over breakfast near the capitol'
          : c.circle === 'arts'
            ? 'at a gallery opening'
            : c.circle === 'old_money'
              ? 'over tennis at their club'
              : 'over a round of golf'
  return {
    text: `You caught up with ${first} ${how}.`,
    tone: 'good',
    money: -cost,
    stats: { happiness: 2 },
    apply: (g) => {
      const x = contactOf(g, id)
      if (!x) return
      x.closeness = clamp(x.closeness + 10)
      x.seen = g.character.age
    },
  }
}

const catchUpCost = (c: Contact) => (c.worth >= 1e8 ? 2_000 : c.worth >= 1e7 ? 500 : 100)
/** Everyone you haven't caught up with this year. */
export const catchUpList = (s: GameState) => (s.network?.contacts ?? []).filter((c) => !s.actionsThisYear.includes(`net_catch_up:${c.id}`))
export const catchUpAllCost = (s: GameState) => catchUpList(s).reduce((sum, c) => sum + catchUpCost(c), 0)

/** One round of lunches, dinners and golf with everyone in your book you haven't seen this year. */
function catchUpAll(s: GameState): Outcome | null {
  const list = catchUpList(s)
  const cost = catchUpAllCost(s)
  if (!list.length || s.character.age < 18 || s.money < cost) return null
  const ids = list.map((c) => c.id)
  return {
    text: `You spent the year catching up with ${list.length === 1 ? list[0].name.split(' ')[0] : `${list.length} people in your network`}: lunches, dinners, golf and gallery openings.`,
    tone: 'good',
    money: -cost,
    stats: { happiness: Math.min(6, 1 + Math.floor(list.length / 10)) },
    apply: (g) => {
      for (const x of g.network?.contacts ?? []) {
        if (!ids.includes(x.id)) continue
        // Hosting people at your own casino goes a long way.
        x.closeness = clamp(x.closeness + (casinosOf(g).owned.some((c) => !c.build) ? 13 : 10))
        x.seen = g.character.age
        g.actionsThisYear.push(`net_catch_up:${x.id}`)
      }
    },
  }
}

export function favorProblem(s: GameState, c: Contact, f: Favor): string | null {
  if (!FAVORS[f].circles.includes(c.circle)) return `${c.name.split(' ')[0]} can't help with that.`
  if (c.bust) return 'They have no pull left.'
  if (c.closeness < FAVOR_CLOSENESS) return `You need to be closer first (${FAVOR_CLOSENESS}+).`
  if (c.owes <= -2) return 'You already owe them two favors.'
  if (f === 'client' && !biggestBusiness(s)) return 'You need a business.'
  if (f === 'deal' && s.money < 25_000) return 'You need at least $25,000 to invest.'
  if (f === 'set_up' && spouseOrPartner(s)) return "You're already with someone."
  return null
}

/** Your biggest company that sells to customers. Funds and buyout firms don't take clients. */
function biggestBusiness(s: GameState): Business | undefined {
  return [...s.businesses].filter((b) => b.type !== 'hedge_fund' && b.type !== 'private_equity').sort((a, b) => b.lastYear.revenue - a.lastYear.revenue)[0]
}

function askFavor(s: GameState, rng: Rng, id: string, f: Favor): Outcome | null {
  const c = contactOf(s, id)
  if (!c || favorProblem(s, c, f)) return null
  const first = c.name.split(' ')[0]
  const odds = Math.min(0.95, 0.45 + c.closeness / 200 + (c.owes > 0 ? 0.15 : 0))
  if (!rng.chance(odds))
    return {
      text: `You asked ${first} for a favor. ${c.gender === 'female' ? 'She' : 'He'} said ${c.gender === 'female' ? 'she' : 'he'}'d think about it, which meant no.`,
      tone: 'neutral',
      apply: (g) => {
        const x = contactOf(g, id)
        if (x) x.closeness = clamp(x.closeness - 3)
      },
    }
  const spend = (g: GameState) => {
    const x = contactOf(g, id)
    if (!x) return
    x.closeness = clamp(x.closeness - 6)
    x.owes -= 1
    x.seen = g.character.age
  }
  switch (f) {
    case 'client': {
      const b = biggestBusiness(s)!
      const mult = 1 + Math.min(0.3, 0.08 + Math.max(0, Math.log10(c.worth) - 6) * 0.04)
      return {
        text: `${first} sent a big client to ${b.name}. Expect about ${Math.round((mult - 1) * 100)}% more revenue next year.`,
        tone: 'good',
        apply: (g) => {
          spend(g)
          networkOf(g).boost = {
            businessId: b.id,
            mult,
            age: g.character.age + 1,
          }
        },
      }
    }
    case 'deal':
      return {
        text: `${first} got you into a startup round that isn't open to just anyone. It's on the Private investing tab.`,
        tone: 'good',
        apply: (g) => {
          spend(g)
          exclusiveDeal(g, rng)
        },
      }
    case 'publicity': {
      const gain = c.worth >= 1e8 ? rng.int(5, 9) : rng.int(3, 6)
      return {
        text: `${first} posted a photo with you and talked you up to a magazine editor.`,
        tone: 'good',
        apply: (g) => {
          spend(g)
          g.renown.fame = clamp(g.renown.fame + gain)
          g.renown.image = clamp(g.renown.image + 2)
        },
      }
    }
    case 'politics':
      return {
        text: `${first} made some calls. Your voice carries further in politics now.`,
        tone: 'good',
        apply: (g) => {
          spend(g)
          g.politics.influence = clamp(g.politics.influence + rng.int(10, 20))
        },
      }
    case 'set_up': {
      const m = meetSomeone(s, rng, 'date', {
        rich: c.worth >= 1e7,
        where: `at a dinner ${first} set up`,
      })
      if (!m) return null
      return {
        text: `${first} set you up with a friend.`,
        tone: 'good',
        next: m.next,
        apply: (g) => {
          spend(g)
          m.apply?.(g)
        },
      }
    }
    case 'introduce': {
      const pick = newContact(s, rng, rng.chance(0.6) ? c.circle : rng.pick(CIRCLE_IDS), tierOfWorth(c.worth) + (rng.chance(0.5) ? 1 : 0), `through ${first}`)
      pick.closeness = rng.int(30, 45)
      return {
        text: `${first} introduced you to ${contactLine(pick)}.`,
        tone: 'good',
        apply: (g) => {
          spend(g)
          addContact(g, pick)
        },
      }
    }
  }
}

// ---------- Yearly ----------

/** Contacts age and drift, investments in friends settle, invitations arrive. Call after money for the year. */
export function networkTick(s: GameState, rng: Rng, worth: number) {
  const n = s.network
  const age = s.character.age
  if (n) {
    n.hostRep = Math.max(0, n.hostRep - 0.5)
    if (n.boost && n.boost.age < age) delete n.boost
    for (const c of n.contacts) {
      c.age += 1
      c.closeness = clamp(c.closeness - (age - c.seen > 1 ? 5 : 2))
      if (c.bust) c.worth = roundWorth(c.worth * (1 + rng.float(0, 0.3)))
      else if (rng.chance(0.02)) {
        c.bust = true
        c.worth = roundWorth(c.worth * rng.float(0.02, 0.15))
        if (c.closeness >= 30) addLog(s, `${contactLine(c).replace(' (lost it all)', '')} lost almost everything.`, 'neutral')
      } else c.worth = roundWorth(Math.min(250e9, c.worth * Math.exp(rng.float(-0.17, 0.19))))
      if (businessBillionaire(c)) c.worth = UNTIED_CAP
    }
    // Old friends pass away; distant ones fade out.
    for (const c of n.contacts.filter((x) => x.age >= 75 && rng.chance((x.age - 70) / 120))) {
      if (c.closeness >= 30) addLog(s, `${c.name}, the ${c.title} you knew for ${age - c.since} years, died at ${c.age}.`, 'bad')
      n.contacts = n.contacts.filter((x) => x !== c)
    }
    n.contacts = n.contacts.filter((c) => c.closeness > 0)
    // Clubs keep you in the room.
    for (const id of n.clubs) {
      const club = CLUBS[id]
      for (const c of n.contacts) if (club.circles.includes(c.circle)) c.closeness = clamp(c.closeness + 1)
      if (rng.chance(0.45)) {
        const c = newContact(s, rng, rng.pick(club.circles), club.tier, `the ${club.label}`)
        addContact(s, c)
      }
    }
    settleBets(s, rng)
  }
  sendInvites(s, rng, standingOf(s, worth))
}

function settleBets(s: GameState, rng: Rng) {
  const n = networkOf(s)
  const due = n.bets.filter((b) => b.due <= s.character.age)
  n.bets = n.bets.filter((b) => b.due > s.character.age)
  for (const b of due) {
    const c = contactOf(s, b.contact)
    const first = b.name.split(' ')[0]
    if (b.kind === 'loan') {
      if (!c?.bust && rng.chance(0.78)) {
        s.money += Math.round(b.amount * 1.05)
        addLog(s, `${first} paid back the ${fmtMoney(b.amount)} you lent, with a little extra.`, 'good')
      } else {
        addLog(s, `${first} never paid back the ${fmtMoney(b.amount)} you lent.`, 'bad')
        if (c) c.closeness = clamp(c.closeness - 20)
      }
      continue
    }
    const mult = c?.bust
      ? 0
      : rng.weighted([
          { item: 0, weight: 40 },
          { item: 0.5, weight: 15 },
          { item: 1.5, weight: 22 },
          { item: 3, weight: 14 },
          { item: 10, weight: 9 },
        ])!
    const back = Math.round(b.amount * mult)
    s.money += back
    addLog(
      s,
      mult === 0
        ? `${first}'s venture went under. The ${fmtMoney(b.amount)} you put in is gone.`
        : mult < 1
          ? `${first}'s venture sold for less than hoped. You got back ${fmtMoney(back)} of your ${fmtMoney(b.amount)}.`
          : `${first}'s venture paid off. Your ${fmtMoney(b.amount)} came back as ${fmtMoney(back)}.`,
      mult >= 1 ? 'good' : 'bad',
    )
  }
}

/** Revenue multiplier for a company: a client a contact sent, plus a little from close business friends. */
export function contactBoost(s: GameState, b: Business): number {
  const n = s.network
  if (!n) return 1
  const friends = n.contacts.filter((c) => (c.circle === 'business' || c.circle === 'finance') && c.closeness >= 50 && !c.bust).length
  const one = n.boost?.businessId === b.id && n.boost.age === s.character.age ? n.boost.mult : 1
  return one * (1 + Math.min(0.04, friends * 0.004))
}

/** The heir keeps the family's club seats and the parent's closest friends, at a distance. */
export function inheritNetwork(old: GameState, isMain: boolean): Network | undefined {
  const n = old.network
  if (!n || !isMain) return undefined
  const contacts = n.contacts
    .filter((c) => c.closeness >= 60 && !c.bust)
    .map((c) => ({
      ...c,
      closeness: Math.round(c.closeness / 2),
      owes: 0,
      met: 'through your parent',
    }))
  return {
    contacts,
    invites: [],
    clubs: n.clubs.filter((c) => c !== 'founders'),
    hostRep: 0,
    attended: 0,
    bets: [],
  }
}

// ---------- Popups ----------

const focusContact =
  (min: number, filter: (c: Contact) => boolean = () => true) =>
  (s: GameState, rng: Rng) => {
    const list = (s.network?.contacts ?? []).filter((c) => c.closeness >= min && !c.bust && filter(c))
    return list.length ? rng.pick(list).id : undefined
  }
const hasContact = (min: number) => (s: GameState) => (s.network?.contacts ?? []).some((c) => c.closeness >= min && !c.bust)
const focused = (s: GameState) => contactOf(s, String(s.flags.focus ?? ''))
const firstOf = (s: GameState) => focused(s)?.name.split(' ')[0] ?? 'Your friend'
const touch =
  (delta: number, owes = 0) =>
  (g: GameState) => {
    const c = focused(g)
    if (!c) return
    c.closeness = clamp(c.closeness + delta)
    c.owes += owes
    if (delta > 0) c.seen = g.character.age
  }
/** What a contact asks you to put in, scaled to both of you. */
const askAmount = (s: GameState) => {
  const c = focused(s)
  const want = c ? Math.min(c.worth * 0.01, 5e6) : 50_000
  return Math.max(10_000, Math.round(Math.min(want, Math.max(10_000, s.money * 0.05)) / 5_000) * 5_000)
}

const topRival = (s: GameState) => [...rivalsOf(s)].sort((a, b) => b.feud - a.feud)[0]
const WEDDING_PLACES = ['Lake Como', 'Tuscany', 'the south of France', 'Mykonos', 'Kauai', 'Napa']
const SCANDALS = ['fraud', 'an affair', 'a nasty lawsuit', 'a leaked recording', 'tax evasion']
/** A stable pick for a popup's text, so it reads the same each time it's shown. */
const stablePick = <T>(s: GameState, list: T[]) => list[[...String(s.flags.focus ?? '')].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 1_000_003, 7) % list.length]

export const NETWORK_EVENTS: GameEvent[] = [
  {
    id: 'net_venture',
    minAge: 21,
    cooldown: 3,
    weight: 0.8,
    when: (s) => hasContact(35)(s) && s.money >= 20_000,
    focus: focusContact(35, (c) => c.circle !== 'politics'),
    text: (s) => `${focused(s) ? contactLine(focused(s)!) : 'A contact'} is starting something new and asks if you want in for ${fmtMoney(askAmount(s))}.`,
    choices: [
      {
        label: 'Invest',
        resolve: (s, rng) => {
          const amt = askAmount(s)
          const c = focused(s)
          if (!c || s.money < amt) return { text: "You didn't have the cash free.", tone: 'neutral' }
          return {
            text: `You put ${fmtMoney(amt)} into ${c.name.split(' ')[0]}'s venture. You'll know in a few years whether it works.`,
            tone: 'neutral',
            money: -amt,
            apply: (g) => {
              touch(12, 1)(g)
              networkOf(g).bets.push({
                kind: 'venture',
                contact: c.id,
                name: c.name,
                amount: amt,
                due: g.character.age + rng.int(2, 5),
              })
            },
          }
        },
      },
      {
        label: 'Pass politely',
        resolve: (s) => ({
          text: `You told ${firstOf(s)} it wasn't for you right now.`,
          tone: 'neutral',
          apply: touch(-5),
        }),
      },
    ],
  },
  {
    id: 'net_loan',
    minAge: 21,
    cooldown: 4,
    weight: 0.5,
    when: (s) => hasContact(50)(s) && s.money >= 50_000,
    focus: focusContact(50),
    text: (s) => `${firstOf(s)} is in a cash crunch and quietly asks to borrow ${fmtMoney(askAmount(s))} for a year.`,
    choices: [
      {
        label: 'Lend it',
        resolve: (s) => {
          const amt = askAmount(s)
          const c = focused(s)
          if (!c || s.money < amt) return { text: "You couldn't spare it.", tone: 'neutral' }
          return {
            text: `You wired ${firstOf(s)} ${fmtMoney(amt)}. They were very grateful.`,
            tone: 'neutral',
            money: -amt,
            apply: (g) => {
              touch(15, 1)(g)
              networkOf(g).bets.push({
                kind: 'loan',
                contact: c.id,
                name: c.name,
                amount: amt,
                due: g.character.age + 1,
              })
            },
          }
        },
      },
      {
        label: 'Say no',
        resolve: (s) => ({
          text: `You told ${firstOf(s)} you couldn't. Things are a little awkward now.`,
          tone: 'neutral',
          apply: touch(-10),
        }),
      },
    ],
  },
  {
    id: 'net_wedding',
    minAge: 21,
    cooldown: 3,
    weight: 0.7,
    when: hasContact(45),
    focus: focusContact(45),
    text: (s) => `${firstOf(s)} invited you to a wedding in ${stablePick(s, WEDDING_PLACES)}.`,
    choices: [
      {
        label: 'Go ($15,000 with travel)',
        resolve: (s, rng) => {
          if (s.money < 15_000)
            return {
              text: "You couldn't afford the trip and sent a gift instead.",
              tone: 'neutral',
              apply: touch(2),
            }
          const c = focused(s)
          const met = c ? newContact(s, rng, c.circle, tierOfWorth(c.worth), `${c.name.split(' ')[0]}'s wedding`) : null
          return {
            text: `A beautiful weekend.${met ? ` You sat next to ${contactLine(met)} at dinner.` : ''}`,
            tone: 'good',
            money: -15_000,
            stats: { happiness: 6 },
            apply: (g) => {
              touch(15)(g)
              if (met) addContact(g, met)
            },
          }
        },
      },
      {
        label: 'Send a gift ($1,000)',
        resolve: (s) => ({
          text: `You sent ${firstOf(s)} a gift and your regrets.`,
          tone: 'neutral',
          money: s.money >= 1_000 ? -1_000 : 0,
          apply: touch(-2),
        }),
      },
    ],
  },
  {
    id: 'net_recommend',
    minAge: 21,
    cooldown: 3,
    weight: 0.6,
    when: hasContact(35),
    focus: focusContact(35),
    text: (s) => `${firstOf(s)} asks you to put in a word for them: a board seat, a club membership, a school for their kid.`,
    choices: [
      {
        label: 'Vouch for them',
        resolve: (s, rng) =>
          rng.chance(0.85)
            ? {
                text: `You vouched for ${firstOf(s)}. It worked, and they won't forget it.`,
                tone: 'good',
                apply: touch(10, 1),
              }
            : {
                text: `You vouched for ${firstOf(s)}, and it came out that ${focused(s)?.gender === 'male' ? 'he' : focused(s)?.gender === 'female' ? 'she' : 'they'} had lied on the application. It reflected on you.`,
                tone: 'bad',
                apply: (g) => {
                  touch(5)(g)
                  g.renown.image = clamp(g.renown.image - 3)
                },
              },
      },
      {
        label: 'Stay out of it',
        resolve: (s) => ({
          text: `You told ${firstOf(s)} you'd rather not.`,
          tone: 'neutral',
          apply: touch(-6),
        }),
      },
    ],
  },
  {
    id: 'net_scandal',
    minAge: 21,
    cooldown: 4,
    weight: 0.4,
    when: hasContact(30),
    focus: focusContact(30, (c) => c.worth >= 5e6),
    text: (s) => `${focused(s) ? contactLine(focused(s)!) : 'A friend'} is in the news for ${stablePick(s, SCANDALS)}. Reporters are calling everyone in their circle, you included.`,
    choices: [
      {
        label: 'Stand by them',
        resolve: (s) => ({
          text: `You stood by ${firstOf(s)} in public. Some people respected it; most didn't.`,
          tone: 'neutral',
          apply: (g) => {
            touch(20, 2)(g)
            g.renown.image = clamp(g.renown.image - 5)
          },
        }),
      },
      {
        label: 'Distance yourself',
        resolve: (s) => ({
          text: `You said you barely knew ${firstOf(s)}. They heard about it.`,
          tone: 'neutral',
          apply: touch(-30),
        }),
      },
      {
        label: 'No comment',
        resolve: () => ({
          text: 'You let the calls go to voicemail until it blew over.',
          tone: 'neutral',
          apply: (g) => {
            touch(-5)(g)
            g.renown.image = clamp(g.renown.image - 1)
          },
        }),
      },
    ],
  },
  {
    id: 'net_rival_table',
    minAge: 25,
    cooldown: 5,
    weight: 0.5,
    when: (s) => rivalsOf(s).length > 0 && (s.network?.attended ?? 0) >= 3,
    text: (s) => `At a dinner you were seated next to ${topRival(s)!.name}, the ${topRival(s)!.industry.toLowerCase()} billionaire.`,
    choices: [
      {
        label: 'Be charming',
        resolve: () => ({
          text: 'You spent the evening trading stories. It was almost friendly.',
          tone: 'good',
          stats: { happiness: 2 },
          apply: (g) => {
            const r = topRival(g)
            if (r) r.feud = Math.max(0, r.feud - 12)
          },
        }),
      },
      {
        label: 'Needle them',
        resolve: () => ({
          text: 'You took a few shots. The table went very quiet.',
          tone: 'neutral',
          stats: { happiness: 3 },
          apply: (g) => {
            const r = topRival(g)
            if (r) r.feud = Math.min(100, r.feud + 10)
            g.renown.fame = clamp(g.renown.fame + 1)
          },
        }),
      },
    ],
  },
]

// ---------- Actions ----------

export type NetworkAction =
  | { type: 'net_attend'; event: NetEventId }
  | { type: 'net_decline'; event: NetEventId }
  | { type: 'net_club'; club: ClubId; join: boolean }
  | { type: 'net_host'; size: PartySize }
  | { type: 'net_catch_up'; contactId: string }
  | { type: 'net_catch_up_all' }
  | { type: 'net_befriend'; contactId: string }
  | { type: 'net_favor'; contactId: string; favor: Favor }
export const NETWORK_TYPES = ['net_attend', 'net_decline', 'net_club', 'net_host', 'net_catch_up', 'net_catch_up_all', 'net_befriend', 'net_favor']

export function networkAction(s: GameState, rng: Rng, a: NetworkAction, worth: number): Outcome | null {
  switch (a.type) {
    case 'net_attend':
      return attend(s, rng, a.event, worth)
    case 'net_decline':
      return decline(s, a.event)
    case 'net_club':
      return a.join ? joinClub(s, a.club, worth, standingOf(s, worth)) : leaveClub(s, a.club)
    case 'net_host':
      return host(s, rng, a.size, standingOf(s, worth))
    case 'net_catch_up_all':
      return catchUpAll(s)
    case 'net_catch_up':
      return catchUp(s, a.contactId)
    case 'net_befriend':
      return befriend(s, a.contactId)
    case 'net_favor':
      return askFavor(s, rng, a.contactId, a.favor)
  }
}

export const networkKey = (a: NetworkAction): string | null =>
  a.type === 'net_attend'
    ? `net_attend:${a.event}`
    : a.type === 'net_host'
      ? 'net_host'
      : a.type === 'net_catch_up'
        ? `net_catch_up:${a.contactId}`
        : a.type === 'net_favor'
          ? `net_favor:${a.contactId}`
          : null

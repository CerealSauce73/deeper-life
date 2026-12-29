import { withJob } from './perks'
import { billTrip } from './fleetco'
import type { GameEvent } from './events'
import { ENGLISH_OK, LANGUAGE_LIST, LANGUAGE_OF, fluency, languages } from './language'
export { LANGUAGE_LIST, LANGUAGE_OF, fluency, languages }
import { mail } from './inbox'
import { CITIES, COUNTRIES, citiesIn, cityOf, isCitizen, residenceOf } from './places'
import { fallbackHome } from './realestate'
import type { Rng } from './rng'
import type { GameState, Outcome } from './types'
import { addLog, aOrAn, clamp, fmtMoney, people, spouseOrPartner } from './util'
import { DESTINATIONS, STYLES, WORLD_TOUR, abroadTrip, countryName, ownItem, planTrip, travelOptions, type Company, type GetThere, type TripLength, type TripStyle } from './vacations'

// ---------- Vacations ----------

export type { Company, GetThere, TripLength, TripStyle } from './vacations'
export { DESTINATIONS, DEST_IDS } from './vacations'

export const PASSPORT_COST = 150

export interface Travel {
  passport: boolean
  /** Countries you've been to. */
  stamps: string[]
  trips: number
  souvenirs: string[]
}

export const travelOf = (s: GameState): Travel => (s.travel ??= { passport: false, stamps: [], trips: 0, souvenirs: [] })

/** The usual way there when you don't pick one: drive if it's close, otherwise economy. */
export function defaultHow(s: GameState, dest: string, company: Company): GetThere {
  const opts = travelOptions(s, dest, company)
  return opts.find((o) => o.id === 'drive')?.id ?? opts.find((o) => o.id === 'economy')?.id ?? 'drive'
}

export interface TripChoice {
  dest: string
  company: Company
  style?: TripStyle
  length?: TripLength
  how?: GetThere
  itemId?: string
}

export const planOf = (s: GameState, t: TripChoice) => planTrip(s, t.dest, t.company, t.style ?? 'comfort', t.length ?? 7, t.how ?? defaultHow(s, t.dest, t.company), t.itemId)

/** The whole trip's cost, for the party. */
export const tripCost = (s: GameState, t: TripChoice) => planOf(s, t)?.total ?? 0

export function tripProblem(s: GameState, t: TripChoice): string | null {
  const d = DESTINATIONS[t.dest]
  if (!d) return 'Pick a place'
  if (s.character.age < 18) return 'Age 18+'
  if (abroadTrip(s, t.dest) && !travelOf(s).passport) return 'Needs a passport'
  if (t.company === 'partner' && !spouseOrPartner(s)) return 'No partner'
  if (t.company === 'family' && !spouseOrPartner(s) && !people(s, 'child').some((c) => c.age < 18)) return 'No family at home'
  if (t.company === 'friends' && !people(s, 'friend').length) return 'No friends'
  const plan = planOf(s, t)
  if (!plan) return "Can't get there that way"
  if (plan.travel.problem) return plan.travel.problem
  if (s.money < plan.total) return `Costs ${fmtMoney(plan.total)}`
  return null
}

const SOUVENIRS: Record<string, string[]> = {
  mx: ['a sombrero', 'a bottle of mezcal'],
  bs: ['a conch shell', 'a cruise photo in a frame'],
  ch: ['a cuckoo clock', 'a Swiss army knife'],
  fr: ['a tiny Eiffel Tower', 'a beret'],
  jp: ['a lucky cat figurine', 'a box of KitKats in weird flavors'],
  th: ['a carved elephant', 'a silk scarf'],
  za: ['a wooden giraffe', 'a safari hat'],
  mc: ['a casino chip', 'a yacht club burgee'],
  home: ['a fridge magnet', 'a t-shirt', 'a snow globe'],
}

/** Flying commercial or chartering puts you on your own airline, and the rooms go to your own hotel company, if you have them. */
function takeTrip(s: GameState, rng: Rng, t: TripChoice): Outcome | null {
  const o = trip(s, rng, t)
  const plan = o && planOf(s, t)
  const how = plan?.travel
  if (!o || !plan || !how) return o
  const flown = how.id === 'economy' || how.id === 'business' || how.id === 'first' || how.id === 'charter' ? withJob(o, 'airline', how.cost, 'Your flights') : o
  return plan.lodging > 0 ? withJob(flown, 'hotel', plan.lodging, 'Your hotel stays') : flown
}

function trip(s: GameState, rng: Rng, t: TripChoice): Outcome | null {
  if (tripProblem(s, t)) return null
  const { dest, company } = t
  const d = DESTINATIONS[dest]
  const plan = planOf(s, t)!
  const cost = plan.total
  const how = plan.travel
  const commercial = how.id === 'economy' || how.id === 'business' || how.id === 'first'
  const partner = spouseOrPartner(s)
  const stamps = dest === 'world_tour' ? WORLD_TOUR : d.country ? [d.country] : []
  const souvenir = rng.pick(SOUVENIRS[d.country ?? 'home'] ?? SOUVENIRS.home)
  // Something memorable happens on about a third of trips.
  const roll = rng.next()
  let twist = ''
  let next: string | undefined
  let health = d.health
  let happiness = plan.joy
  if (roll < 0.08 && abroadTrip(s, dest) && commercial) {
    twist = ' The airline lost your luggage for four days.'
    happiness -= 3
  } else if (roll < 0.15) {
    twist = ' You got food poisoning and spent two days in the hotel room.'
    health -= 6
    happiness -= 4
  } else if (roll < 0.22 && company !== 'partner' && company !== 'family' && !partner) {
    next = 'vacation_romance'
  } else if (roll < 0.25 && abroadTrip(s, dest)) {
    next = 'arrested_abroad'
  } else if (roll < 0.33) {
    twist = rng.pick([' You saw the most incredible sunset of your life.', ' A local family invited you to dinner.', ' You made a friend you still text.'])
    happiness += 3
  }
  const withWho = company === 'alone' ? 'solo' : company === 'partner' ? `with ${partner!.firstName}` : company === 'family' ? 'with the family' : 'with your friends'
  const nights = plan.nights === 90 ? 'three months' : `${plan.nights} nights`
  const getting =
    how.id === 'drive'
      ? 'You drove'
      : how.id === 'charter'
        ? 'You chartered a jet'
        : how.id === 'own_jet' || how.id === 'own_yacht'
          ? how.label.replace(/^Fly /, 'You flew ').replace(/^Stay aboard /, 'You lived aboard ')
          : `You flew ${how.id === 'economy' ? 'economy' : how.id === 'business' ? 'business class' : 'first class'}`
  return {
    text: `You went on ${d.trip} ${withWho}, ${nights}, ${STYLES[t.style ?? 'comfort'].label.toLowerCase()}. ${getting}. All in: ${fmtMoney(cost)} (${fmtMoney(how.cost)} getting there, ${fmtMoney(plan.lodging)} ${how.id === 'own_yacht' ? 'in berths' : 'on rooms'}, ${fmtMoney(plan.daily)} on food and fun). You brought back ${souvenir}.${twist}`,
    tone: health < 0 ? 'neutral' : 'good',
    money: -cost,
    stats: { happiness, health },
    closeness: company === 'partner' ? { partner: 10, spouse: 10 } : company === 'family' ? { spouse: 8, partner: 8, child: 10 } : company === 'friends' ? { friend: 6 } : undefined,
    next,
    apply: (g) => {
      const tr = travelOf(g)
      tr.trips += 1
      for (const c of stamps) if (!tr.stamps.includes(c)) tr.stamps.push(c)
      tr.souvenirs = [...tr.souvenirs, souvenir].slice(-12)
      g.flags.trip_country = d.country ?? ''
      if (how.payer) billTrip(g, how.payer, how.billed ?? 0)
      const item = ownItem(g, t.itemId)
      if (item && (how.id === 'own_jet' || how.id === 'own_yacht')) item.usedWeeks = (item.usedWeeks ?? 0) + (how.id === 'own_yacht' ? plan.nights / 7 : 0.5)
    },
  }
}

// ---------- Languages and living abroad ----------

/** How well you can get by where you live, 0-100. */
export function getBy(s: GameState): number {
  const here = cityOf(s).country
  const local = fluency(s, LANGUAGE_OF[here] ?? 'English')
  return ENGLISH_OK.includes(here) ? Math.max(local, Math.min(70, fluency(s, 'English'))) : local
}

/** Yearly: immersion teaches the language; not speaking it is lonely. Work visas need work. */
export function abroadTick(s: GameState) {
  const here = cityOf(s).country
  const lang = LANGUAGE_OF[here]
  if (lang) {
    const l = languages(s)
    if ((l[lang] ?? 0) < 100) l[lang] = clamp((l[lang] ?? 0) + 8)
  }
  if (s.character.age < 18 || isCitizen(s, here)) return
  if (getBy(s) < 40) {
    s.stats.happiness = clamp(s.stats.happiness - 3)
    if (!s.scheduled.some((x) => x.eventId === 'culture_shock')) s.scheduled.push({ eventId: 'culture_shock', atAge: s.character.age })
  }
  // A work visa lapses if you stay out of work.
  if (s.flags.visa === 'work') {
    if (s.job) delete s.flags.visa_grace
    else {
      s.flags.visa_grace = Number(s.flags.visa_grace ?? 0) + 1
      if (s.flags.visa_grace === 1)
        mail(s, 'Immigration Office', 'Your work visa', `Your visa depends on having a job in ${COUNTRIES[here].name}. Find work within a year or you'll have to leave.`, 'bad')
      else deport(s)
    }
  }
}

function deport(s: GameState) {
  const r = residenceOf(s)
  const home = r.citizen.find((c) => citiesIn(c).length) ?? 'us'
  const city = Object.keys(CITIES).find((id) => CITIES[id].country === home)
  if (!city || !s.place) return
  s.place.city = city
  s.place.since = s.character.age
  delete s.flags.visa
  delete s.flags.visa_grace
  fallbackHome(s)
  addLog(s, `Your work visa ran out. You had to leave and move back to ${CITIES[city].name}.`, 'bad')
  s.stats.happiness = clamp(s.stats.happiness - 10)
}

// ---------- Events ----------

const tripLand = (s: GameState) => (s.flags.trip_country ? countryName(String(s.flags.trip_country)) : 'abroad')

export const TRAVEL_EVENTS: GameEvent[] = [
  {
    id: 'vacation_romance',
    scheduledOnly: true,
    text: (s) => `On the last night of your trip${s.flags.trip_country ? ` in ${tripLand(s)}` : ''}, you met someone at the hotel bar. The chemistry is unreal.`,
    choices: [
      { label: 'Spend the night together', resolve: () => ({ text: 'A whirlwind night you will never forget.', tone: 'good', stats: { happiness: 8 } }) },
      {
        label: 'Exchange numbers',
        resolve: (_s, rng) =>
          rng.chance(0.4)
            ? { text: "You kept in touch, and they flew out to see you. You're dating now.", tone: 'good', stats: { happiness: 10 }, addPerson: 'partner' }
            : { text: 'You texted for a month, then it faded.', tone: 'neutral', stats: { happiness: 2 } },
      },
      { label: 'Say goodnight', resolve: () => ({ text: 'You said goodnight. Some stories are better unwritten.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'arrested_abroad',
    scheduledOnly: true,
    text: (s) => `Police in ${tripLand(s)} arrested you after a misunderstanding at customs.`,
    choices: [
      {
        label: 'Call the embassy',
        resolve: (_s, rng) =>
          rng.chance(0.75)
            ? { text: 'The embassy sorted it out after two awful days in a cell.', tone: 'neutral', stats: { happiness: -6 } }
            : { text: 'The embassy took a week. You missed your flight and paid for a new one.', tone: 'bad', money: -2_000, stats: { happiness: -10 } },
      },
      {
        label: 'Pay the "fine" on the spot ($1,500)',
        resolve: (s) =>
          s.money >= 1_500
            ? { text: 'You paid the officer and were on the next plane home.', tone: 'neutral', money: -1_500, stats: { happiness: -3 } }
            : { text: "You couldn't pay. Three days in a cell before the embassy came.", tone: 'bad', stats: { happiness: -10, health: -3 } },
      },
      {
        label: 'Argue your case',
        resolve: (_s, rng) =>
          rng.chance(0.4)
            ? { text: 'A judge threw it out the next morning.', tone: 'good', stats: { happiness: 2 } }
            : { text: 'Arguing made it worse. You were deported and banned for five years.', tone: 'bad', stats: { happiness: -12 }, flags: { banned_abroad: true } },
      },
    ],
  },
  {
    id: 'culture_shock',
    scheduledOnly: true,
    text: (s) => `Living in ${COUNTRIES[cityOf(s).country].name} without speaking ${LANGUAGE_OF[cityOf(s).country]} well is wearing on you.`,
    choices: [
      {
        label: 'Take an intensive language course ($1,200)',
        resolve: (s) =>
          s.money >= 1_200
            ? {
                text: 'Eight weeks of grammar drills later, you can actually order dinner.',
                tone: 'good',
                money: -1_200,
                apply: (g) => {
                  const lang = LANGUAGE_OF[cityOf(g).country]
                  languages(g)[lang] = clamp(fluency(g, lang) + 20)
                },
              }
            : { text: "You couldn't afford the course.", tone: 'bad' },
      },
      {
        label: 'Find other expats',
        resolve: () => ({ text: "You found a crowd from back home at an expat bar. It helps, but you're not learning much.", tone: 'neutral', stats: { happiness: 4 }, addPerson: 'friend' }),
      },
      { label: 'Tough it out', resolve: () => ({ text: 'You kept smiling and pointing at menus.', tone: 'neutral', stats: { happiness: -2 } }) },
    ],
  },
  {
    id: 'homesick',
    minAge: 18,
    cooldown: 4,
    weight: 0.7,
    when: (s) => !!s.place && !isCitizen(s, cityOf(s).country) && people(s, 'mother', 'father', 'sibling').length > 0,
    text: (s) => `You're homesick. It's been a while since you saw your family, living in ${COUNTRIES[cityOf(s).country].name}.`,
    choices: [
      {
        label: 'Fly home for the holidays ($1,800)',
        resolve: (s) =>
          s.money >= 1_800
            ? { text: 'You flew home and hugged everyone at the airport.', tone: 'good', money: -1_800, stats: { happiness: 8 }, closeness: { mother: 8, father: 8, sibling: 6 } }
            : { text: "You couldn't afford the flight.", tone: 'bad', stats: { happiness: -4 } },
      },
      {
        label: 'Video call everyone',
        resolve: () => ({ text: 'A three-hour video call with the whole family. Not the same, but good.', tone: 'good', stats: { happiness: 3 }, closeness: { mother: 3, father: 3, sibling: 2 } }),
      },
    ],
  },
]

// ---------- Actions ----------

export type TravelAction = ({ type: 'vacation' } & TripChoice) | { type: 'get_passport' } | { type: 'learn_language'; lang: string }
export const TRAVEL_TYPES = ['vacation', 'get_passport', 'learn_language']
export const LANGUAGE_CLASS = 400

export function travelAction(s: GameState, rng: Rng, a: TravelAction): Outcome | null {
  switch (a.type) {
    case 'vacation':
      return takeTrip(s, rng, a)
    case 'get_passport':
      if (travelOf(s).passport || s.money < PASSPORT_COST || s.character.age < 16) return null
      return { text: 'You got your passport. The world is open.', tone: 'good', money: -PASSPORT_COST, apply: (g) => void (travelOf(g).passport = true) }
    case 'learn_language': {
      if (!LANGUAGE_LIST.includes(a.lang) || fluency(s, a.lang) >= 100 || s.money < LANGUAGE_CLASS || s.character.age < 8) return null
      const gain = rng.int(10, 18) + Math.round((s.stats.smarts - 50) / 10)
      return {
        text: `You took ${aOrAn(a.lang)} class. ${fluency(s, a.lang) + gain >= 50 ? 'You can hold a conversation now.' : 'Baby steps.'}`,
        tone: 'good',
        money: -LANGUAGE_CLASS,
        stats: { smarts: 1 },
        apply: (g) => void (languages(g)[a.lang] = clamp(fluency(g, a.lang) + gain)),
      }
    }
  }
}

export const travelKey = (a: TravelAction): string | null => (a.type === 'vacation' ? `vacation:${a.dest}` : a.type === 'learn_language' ? `language:${a.lang}` : null)

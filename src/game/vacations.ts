import { fareCut, roomCut } from './perks'
// Where you can go on vacation, how far it is from home, how you get there and what it all costs.

import { CRUISES, cruiseCost, isAircraft, isBoat, isHelicopter, lengthFt, ownFlight, rangeNm, seatsOf } from './fleet'
import { COUNTRIES, cityOf } from './places'
import type { GameState, LuxuryItem } from './types'
import { fmtMoney, people, spouseOrPartner } from './util'
import { companyCraft } from './fleetco'

export type Company = 'alone' | 'partner' | 'family' | 'friends'
export type TripStyle = 'budget' | 'comfort' | 'luxury' | 'ultra'
export type TripLength = 3 | 7 | 14
export type GetThere = 'drive' | 'economy' | 'business' | 'first' | 'charter' | 'own_jet' | 'own_yacht'

export interface Destination {
  label: string
  /** How the trip reads in a sentence: "You went on ...". */
  trip: string
  blurb: string
  /** Country code for a passport stamp; missing means a trip in your own country. */
  country?: string
  lat: number
  lon: number
  /** Close to wherever you live: a fixed short hop. */
  local?: number
  /** A room for the night at a comfortable hotel, for two. */
  night: number
  /** Food, tours and fun, per person per day. */
  daily: number
  /** How much you enjoy a week there. */
  happiness: number
  health: number
  /** Best months. */
  season: string
  /** A cruise your own yacht can make instead of a hotel. */
  cruise?: string
  /** Fixed length, like a world tour. */
  nights?: number
}

const d = (x: Destination) => x

export const DESTINATIONS: Record<string, Destination> = {
  // Close to home
  beach_weekend: d({ trip: 'a beach trip', label: 'The nearest beach', blurb: 'Sun, sand and seafood shacks.', lat: 0, lon: 0, local: 150, night: 180, daily: 60, happiness: 6, health: 1, season: 'Summer', cruise: 'keys' }),
  road_trip: d({ trip: 'a national park road trip', label: 'National park road trip', blurb: 'Hikes, campfires and gas station snacks.', lat: 0, lon: 0, local: 450, night: 110, daily: 45, happiness: 7, health: 3, season: 'Summer or fall' }),
  lake: d({ trip: 'a week at a lake house', label: 'Lake house rental', blurb: 'Docks, kayaks and grilling every night.', lat: 0, lon: 0, local: 120, night: 300, daily: 50, happiness: 6, health: 2, season: 'Summer', cruise: 'lake' }),
  // United States
  nyc: d({ trip: 'a trip to New York City', label: 'New York City', blurb: 'Broadway, Central Park and a slice at 2 a.m.', lat: 40.7, lon: -74, night: 450, daily: 160, happiness: 9, health: 0, season: 'Fall or December' }),
  vegas: d({ trip: 'a trip to Las Vegas', label: 'Las Vegas', blurb: 'Shows, pools, steakhouses and the tables.', lat: 36.2, lon: -115.1, night: 250, daily: 170, happiness: 9, health: -1, season: 'Spring or fall' }),
  orlando: d({ trip: 'a theme park trip to Orlando', label: 'Orlando theme parks', blurb: 'Disney and Universal, and very long lines.', lat: 28.4, lon: -81.6, night: 260, daily: 190, happiness: 9, health: 0, season: 'Winter' }),
  key_west: d({ trip: 'a trip to Key West', label: 'Key West', blurb: 'Sunsets at Mallory Square and key lime pie.', lat: 24.6, lon: -81.8, night: 380, daily: 110, happiness: 9, health: 1, season: 'Winter', cruise: 'keys' }),
  napa: d({ trip: 'a wine trip to Napa Valley', label: 'Napa Valley', blurb: 'Tastings, vineyards and The French Laundry if you can get in.', lat: 38.3, lon: -122.3, night: 550, daily: 220, happiness: 10, health: -1, season: 'Harvest, in the fall' }),
  aspen: d({ trip: 'a ski trip to Aspen', label: 'Aspen', blurb: 'Four mountains and après-ski at the Little Nell.', lat: 39.2, lon: -106.8, night: 750, daily: 260, happiness: 11, health: 2, season: 'Winter' }),
  maui: d({ trip: 'a trip to Maui', label: 'Maui, Hawaii', blurb: 'Road to Hana, whales and Haleakalā at sunrise.', lat: 20.8, lon: -156.3, night: 520, daily: 130, happiness: 12, health: 2, season: 'Winter, for the whales' }),
  hamptons: d({ trip: 'a summer weekend in the Hamptons', label: 'The Hamptons', blurb: 'Beach clubs, lobster rolls and everyone you know.', lat: 40.9, lon: -72.4, night: 900, daily: 250, happiness: 9, health: 1, season: 'Summer', cruise: 'keys' }),
  // Caribbean and Mexico
  cancun: d({ trip: 'an all-inclusive trip to Cancún', label: 'Cancún all-inclusive', blurb: 'Swim-up bars and too many margaritas.', country: 'mx', lat: 21.2, lon: -86.8, night: 320, daily: 30, happiness: 9, health: 0, season: 'Winter' }),
  cabo: d({ trip: 'a trip to Cabo San Lucas', label: 'Cabo San Lucas', blurb: "Whales, tequila and the arch at Land's End.", country: 'mx', lat: 22.9, lon: -109.9, night: 450, daily: 120, happiness: 10, health: 1, season: 'Winter' }),
  cruise: d({ trip: 'a Caribbean cruise', label: 'Caribbean cruise', blurb: 'Seven islands, one buffet. Leaves from Miami.', country: 'bs', lat: 25.8, lon: -80.2, night: 320, daily: 30, happiness: 9, health: -1, season: 'Winter', cruise: 'bahamas' }),
  st_barts: d({ trip: 'a trip to St. Barts', label: 'St. Barts', blurb: 'Nikki Beach, Gustavia and the hardest runway in the Caribbean.', country: 'bl', lat: 17.9, lon: -62.8, night: 1_600, daily: 350, happiness: 12, health: 1, season: 'December to April', cruise: 'st_barts' }),
  // Europe
  london: d({ trip: 'a trip to London', label: 'London', blurb: 'The West End, Harrods and a proper Sunday roast.', country: 'gb', lat: 51.5, lon: -0.1, night: 420, daily: 140, happiness: 10, health: 0, season: 'Late spring' }),
  paris: d({ trip: 'a trip to Paris', label: 'Paris', blurb: 'The Louvre, cafés and the Eiffel Tower at night.', country: 'fr', lat: 48.9, lon: 2.35, night: 380, daily: 130, happiness: 11, health: 0, season: 'Spring or fall' }),
  rome: d({ trip: 'a trip to Rome', label: 'Rome', blurb: 'The Colosseum, the Vatican and carbonara.', country: 'it', lat: 41.9, lon: 12.5, night: 320, daily: 110, happiness: 11, health: 0, season: 'Spring or fall' }),
  amalfi: d({ trip: 'a trip to the Amalfi Coast', label: 'Amalfi Coast', blurb: 'Positano, Capri and lemons everywhere.', country: 'it', lat: 40.6, lon: 14.6, night: 520, daily: 140, happiness: 12, health: 1, season: 'Summer', cruise: 'amalfi' }),
  santorini: d({ trip: 'a trip to Santorini', label: 'Santorini and Mykonos', blurb: 'White cliffs, blue domes and beach clubs.', country: 'gr', lat: 36.4, lon: 25.4, night: 450, daily: 110, happiness: 12, health: 1, season: 'Summer', cruise: 'greece' }),
  barcelona: d({ trip: 'a trip to Barcelona', label: 'Barcelona', blurb: 'Gaudí, tapas and dinner at 11 p.m.', country: 'es', lat: 41.4, lon: 2.2, night: 300, daily: 100, happiness: 10, health: 0, season: 'Spring to fall' }),
  lisbon: d({ trip: 'a trip to Lisbon', label: 'Lisbon', blurb: 'Trams, pastéis de nata and fado at night.', country: 'pt', lat: 38.7, lon: -9.1, night: 220, daily: 80, happiness: 10, health: 0, season: 'Spring or fall' }),
  croatia: d({ trip: 'a trip to the Croatian coast', label: 'Dubrovnik and Hvar', blurb: 'Old city walls and island beach bars.', country: 'hr', lat: 42.6, lon: 18.1, night: 300, daily: 90, happiness: 10, health: 1, season: 'Summer', cruise: 'croatia' }),
  ski: d({ trip: 'a ski trip to Zermatt', label: 'Zermatt, Switzerland', blurb: 'Powder under the Matterhorn and fondue nights.', country: 'ch', lat: 46, lon: 7.7, night: 600, daily: 220, happiness: 11, health: 2, season: 'Winter' }),
  yacht: d({ trip: 'a Mediterranean yacht charter', label: 'Mediterranean yacht charter', blurb: 'A chartered yacht and crew, from Monaco to Mykonos.', country: 'mc', lat: 43.7, lon: 7.4, night: 20_000, daily: 250, happiness: 15, health: 2, season: 'Summer', cruise: 'riviera' }),
  iceland: d({ trip: 'a trip to Iceland', label: 'Iceland', blurb: 'Glaciers, geysers and the northern lights.', country: 'is', lat: 64.1, lon: -21.9, night: 330, daily: 160, happiness: 11, health: 2, season: 'Winter for the lights, summer for the midnight sun' }),
  // Middle East, Africa and Asia
  dubai: d({ trip: 'a trip to Dubai', label: 'Dubai', blurb: 'Desert safaris, the Burj Khalifa and malls with ski slopes.', country: 'ae', lat: 25.2, lon: 55.3, night: 400, daily: 160, happiness: 10, health: 0, season: 'Winter' }),
  safari: d({ trip: 'an African safari', label: 'Safari in Kruger, South Africa', blurb: 'The Big Five from an open jeep, then dinner under the stars.', country: 'za', lat: -24, lon: 31.5, night: 900, daily: 80, happiness: 13, health: 1, season: 'Winter (dry season)' }),
  serengeti: d({ trip: 'a safari in the Serengeti', label: 'Serengeti, Tanzania', blurb: 'The Great Migration: two million wildebeest on the move.', country: 'tz', lat: -2.3, lon: 34.8, night: 1_200, daily: 90, happiness: 14, health: 1, season: 'June to October' }),
  maldives: d({ trip: 'a trip to the Maldives', label: 'The Maldives', blurb: 'A villa on stilts over the bluest water on Earth.', country: 'mv', lat: 4.2, lon: 73.5, night: 1_300, daily: 180, happiness: 13, health: 3, season: 'November to April', cruise: 'maldives' }),
  bali: d({ trip: 'a wellness retreat on Koh Samui', label: 'Koh Samui, Thailand', blurb: 'Yoga at sunrise, beach massages at sunset.', country: 'th', lat: 9.5, lon: 100, night: 260, daily: 60, happiness: 10, health: 5, season: 'January to August' }),
  indonesia: d({ trip: 'a trip to Bali', label: 'Bali, Indonesia', blurb: 'Rice terraces, temples and surf.', country: 'id', lat: -8.4, lon: 115.2, night: 220, daily: 60, happiness: 11, health: 3, season: 'April to October' }),
  tokyo: d({ trip: 'a trip to Tokyo', label: 'Tokyo', blurb: 'Neon, sushi and bullet trains.', country: 'jp', lat: 35.7, lon: 139.7, night: 320, daily: 110, happiness: 11, health: 0, season: 'Cherry blossoms in April' }),
  kyoto: d({ trip: 'a trip to Kyoto', label: 'Kyoto', blurb: 'Temples, geisha districts and kaiseki dinners.', country: 'jp', lat: 35, lon: 135.8, night: 380, daily: 110, happiness: 11, health: 1, season: 'Spring or fall' }),
  // South Pacific and South America
  sydney: d({ trip: 'a trip to Sydney', label: 'Sydney', blurb: 'The Opera House, Bondi and the harbor.', country: 'au', lat: -33.9, lon: 151.2, night: 320, daily: 120, happiness: 11, health: 1, season: 'December to March' }),
  queenstown: d({ trip: 'an adventure trip to Queenstown', label: 'Queenstown, New Zealand', blurb: 'Bungee jumping, fjords and Lord of the Rings scenery.', country: 'nz', lat: -45, lon: 168.7, night: 300, daily: 170, happiness: 12, health: 3, season: 'Summer or ski season' }),
  bora_bora: d({ trip: 'a trip to Bora Bora', label: 'Bora Bora', blurb: 'Overwater bungalows inside a turquoise lagoon.', country: 'pf', lat: -16.5, lon: -151.7, night: 1_400, daily: 200, happiness: 13, health: 2, season: 'May to October', cruise: 'south_pacific' }),
  machu_picchu: d({ trip: 'a trek to Machu Picchu', label: 'Machu Picchu, Peru', blurb: 'The Inca Trail and the lost city in the clouds.', country: 'pe', lat: -13.2, lon: -72.5, night: 250, daily: 110, happiness: 12, health: 3, season: 'May to September' }),
  antarctica: d({ trip: 'an expedition to Antarctica', label: 'Antarctica', blurb: 'An expedition ship from Ushuaia: penguins, icebergs and whales.', country: 'aq', lat: -54.8, lon: -68.3, night: 2_000, daily: 0, happiness: 15, health: 2, season: 'November to March', cruise: 'antarctica' }),
  world_tour: d({ trip: 'a world tour', label: 'Three-month world tour', blurb: 'Twelve countries in ninety days.', lat: 0, lon: 0, local: 12_000, night: 300, daily: 110, happiness: 18, health: 2, season: 'Any time', nights: 90 }),
}
export const DEST_IDS = Object.keys(DESTINATIONS)

/** Countries you can visit that aren't places you can live. */
const EXTRA_COUNTRIES: Record<string, string> = { bl: 'St. Barts', hr: 'Croatia', is: 'Iceland', tz: 'Tanzania', mv: 'Maldives', id: 'Indonesia', pf: 'French Polynesia', pe: 'Peru', aq: 'Antarctica' }
export const countryName = (code: string) => COUNTRIES[code]?.name ?? EXTRA_COUNTRIES[code] ?? code
export const WORLD_TOUR = ['fr', 'it', 'gr', 'ae', 'in', 'th', 'jp', 'au', 'nz', 'br', 'ar', 'es']

export const STYLES: Record<TripStyle, { label: string; lodging: number; daily: number; joy: number; blurb: string }> = {
  budget: { label: 'Budget', lodging: 0.4, daily: 0.5, joy: -2, blurb: 'Hostels, motels and street food.' },
  comfort: { label: 'Comfortable', lodging: 1, daily: 1, joy: 0, blurb: 'Good hotels and nice dinners.' },
  luxury: { label: 'Luxury', lodging: 3.5, daily: 2.5, joy: 2, blurb: 'Five-star hotels, private guides and tasting menus.' },
  ultra: { label: 'Money is no object', lodging: 14, daily: 7, joy: 4, blurb: 'The best suite or a private villa with staff, and tables nobody else can get.' },
}
export const LENGTHS: Record<TripLength, { label: string; joy: number }> = {
  3: { label: 'Long weekend', joy: 0.6 },
  7: { label: 'One week', joy: 1 },
  14: { label: 'Two weeks', joy: 1.3 },
}

// ---------- Where home is ----------

const R_NM = 3_440
/** Great-circle distance in nautical miles. */
export function distanceNm(a: [number, number], b: [number, number]) {
  const r = Math.PI / 180
  const dLat = (b[0] - a[0]) * r
  const dLon = (b[1] - a[1]) * r
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2
  return Math.round(2 * R_NM * Math.asin(Math.sqrt(h)))
}

const US_AREAS: [string[], [number, number]][] = [
  [['CA', 'NV', 'AZ'], [34.5, -118]],
  [['WA', 'OR', 'ID', 'MT'], [46.5, -121]],
  [['CO', 'UT', 'WY', 'NM'], [40, -106]],
  [['TX', 'OK', 'LA', 'AR'], [31.5, -96.5]],
  [['FL'], [27.5, -81.5]],
  [['GA', 'AL', 'MS', 'SC', 'NC', 'TN'], [34, -84.5]],
  [['IL', 'IN', 'MI', 'OH', 'WI', 'MN', 'IA', 'MO', 'KS', 'NE', 'SD', 'ND', 'KY'], [41.5, -88]],
  [['HI'], [21.3, -157.8]],
  [['AK'], [61.2, -149.9]],
]
const COUNTRY_AT: Record<string, [number, number]> = {
  ca: [43.7, -79.4], mx: [19.4, -99.1], gb: [51.5, -0.1], ie: [53.3, -6.3], fr: [48.9, 2.35], de: [52.5, 13.4], it: [41.9, 12.5], es: [40.4, -3.7], pt: [38.7, -9.1],
  ch: [47.4, 8.5], mc: [43.7, 7.4], nl: [52.4, 4.9], se: [59.3, 18.1], no: [59.9, 10.8], gr: [37.98, 23.7], ae: [25.2, 55.3], sg: [1.35, 103.8], hk: [22.3, 114.2],
  jp: [35.7, 139.7], kr: [37.6, 127], cn: [31.2, 121.5], in: [19.1, 72.9], th: [13.8, 100.5], au: [-33.9, 151.2], nz: [-36.8, 174.8], br: [-23.5, -46.6],
  ar: [-34.6, -58.4], za: [-33.9, 18.4], bs: [25.05, -77.3], ky: [19.3, -81.4],
}

/** Roughly where you live, for flight distances. */
export function homeAt(s: GameState): [number, number] {
  const c = cityOf(s)
  if (c.country === 'us') return US_AREAS.find((a) => a[0].includes(c.state ?? ''))?.[1] ?? [40.7, -74]
  return COUNTRY_AT[c.country] ?? [40.7, -74]
}

export const tripNm = (s: GameState, id: string) => {
  const d = DESTINATIONS[id]
  return d.local ?? distanceNm(homeAt(s), [d.lat, d.lon])
}
/** At home or in your own country, no passport needed. */
export const abroadTrip = (s: GameState, id: string) => {
  const d = DESTINATIONS[id]
  return id === 'world_tour' || (!!d.country && d.country !== cityOf(s).country)
}

// ---------- Who's going ----------

export function partySize(s: GameState, company: Company) {
  const kids = people(s, 'child').filter((c) => c.alive && c.age < 18).length
  return company === 'alone' ? 1 : company === 'partner' ? 2 : company === 'family' ? 1 + (spouseOrPartner(s) ? 1 : 0) + kids : 3
}

// ---------- Getting there ----------

/** Round-trip fare per person in economy, by distance. */
export const economyFare = (nm: number) => Math.round((90 + nm * 0.22) / 10) * 10
const FARE_CLASS = { economy: 1, business: 4.5, first: 8 }

/** A charter jet, by how far: a light jet for short hops, a heavy jet across oceans. Pays for the trip back empty too. */
export function charterJet(nm: number) {
  const kind = nm <= 1_500 ? { label: 'light jet', rate: 5_500, speed: 430, range: 1_600 } : nm <= 3_400 ? { label: 'super-midsize jet', rate: 9_500, speed: 460, range: 3_400 } : { label: 'long-range jet', rate: 16_000, speed: 480, range: 7_000 }
  const stops = Math.max(0, Math.ceil(nm / kind.range) - 1)
  const hours = Math.round((nm / kind.speed + stops) * 10) / 10
  return { ...kind, hours, stops, cost: Math.round(hours * kind.rate * 4) }
}

export interface TravelOption {
  id: GetThere
  label: string
  cost: number
  /** Joy added or lost by the trip there. */
  joy: number
  note: string
  problem?: string
  itemId?: string
  /** A company craft: the company pays this much, and it's taxed as your income. */
  payer?: string
  billed?: number
}

/** Every way to get there, with what it costs for the whole party and why it might not work. */
export function travelOptions(s: GameState, id: string, company: Company): TravelOption[] {
  const d = DESTINATIONS[id]
  const nm = tripNm(s, id)
  const n = partySize(s, company)
  const out: TravelOption[] = []
  if (!abroadTrip(s, id) && nm <= 700 && id !== 'world_tour') out.push({ id: 'drive', label: 'Drive', cost: Math.round(nm * 2 * 0.25 + (nm > 350 ? 200 : 0)), joy: nm > 350 ? -1 : 0, note: `${Math.round(nm * 1.15)} miles each way` })
  if (!d.local || d.local > 300) {
    const long = nm > 4_000 ? 1 : 0
    for (const c of ['economy', 'business', 'first'] as const)
      out.push({
        id: c,
        label: c === 'economy' ? 'Fly economy' : c === 'business' ? 'Fly business class' : 'Fly first class',
        cost: Math.round(economyFare(nm) * FARE_CLASS[c] * n * fareCut(s)),
        joy: c === 'economy' ? -long - (nm > 7_000 ? 1 : 0) : c === 'first' ? 1 : 0,
        note: `$${Math.round(economyFare(nm) * FARE_CLASS[c] * fareCut(s)).toLocaleString('en-US')} a seat, round trip${fareCut(s) < 1 ? ' (staff fare on your airline)' : ''}`,
      })
    const ch = charterJet(nm)
    out.push({ id: 'charter', label: 'Charter a private jet', cost: ch.cost, joy: 2, note: `${ch.label}, ${ch.hours} hours${ch.stops ? `, ${ch.stops} fuel stop${ch.stops > 1 ? 's' : ''}` : ' nonstop'}` })
  }
  for (const i of s.lifestyle.items) {
    if (isAircraft(i) && (!d.local || d.local > 100)) {
      const f = ownFlight(i, nm)
      const problem = seatsOf(i) < n ? `Only ${seatsOf(i)} seats.` : isHelicopter(i) && nm > rangeNm(i) * 2 ? 'Too far for a helicopter.' : f.stops > 3 ? 'Too many fuel stops.' : undefined
      out.push({ id: 'own_jet', itemId: i.id, label: `Fly your ${i.name}`, cost: f.cost, joy: 3 - f.stops, note: `${f.hours} hours${f.stops ? `, ${f.stops} fuel stop${f.stops > 1 ? 's' : ''}` : ' nonstop'}, your own crew`, problem })
    }
    if (isBoat(i) && d.cruise) {
      const c = CRUISES[d.cruise]
      const problem = lengthFt(i) < c.minFt ? `Needs a boat of at least ${c.minFt} ft.` : undefined
      out.push({ id: 'own_yacht', itemId: i.id, label: `Stay aboard your ${i.name}`, cost: cruiseCost(i, d.cruise), joy: 3, note: `${c.name}: no hotel, your crew sails it there`, problem })
    }
  }
  for (const { b, x } of companyCraft(s)) {
    if (x.category === 'plane' && (!d.local || d.local > 100)) {
      const f = ownFlight(x, nm)
      const problem = seatsOf(x) < n ? `Only ${seatsOf(x)} seats.` : isHelicopter(x) && nm > rangeNm(x) * 2 ? 'Too far for a helicopter.' : f.stops > 3 ? 'Too many fuel stops.' : b.cash < f.cost ? `${b.name} is short on cash.` : undefined
      out.push({ id: 'own_jet', itemId: x.id, payer: b.id, billed: f.cost, label: `Fly ${b.name}'s ${x.name}`, cost: 0, joy: 3 - f.stops, note: `${f.hours} hours${f.stops ? `, ${f.stops} stops` : ' nonstop'}. ${b.name} pays ${fmtMoney(f.cost)}; it's taxed as your income`, problem })
    }
    if (x.category === 'boat' && d.cruise) {
      const c = CRUISES[d.cruise]
      const cost = cruiseCost(x, d.cruise)
      const problem = lengthFt(x) < c.minFt ? `Needs a boat of at least ${c.minFt} ft.` : b.cash < cost ? `${b.name} is short on cash.` : undefined
      out.push({ id: 'own_yacht', itemId: x.id, payer: b.id, billed: cost, label: `Stay aboard ${b.name}'s ${x.name}`, cost: 0, joy: 3, note: `${c.name}. ${b.name} pays ${fmtMoney(cost)}; it's taxed as your income`, problem })
    }
  }
  return out
}

/** Hotel, food and fun for the whole party. Your own yacht replaces the hotel. */
export function stayCost(s: GameState, id: string, company: Company, style: TripStyle, nights: number, onYacht = false) {
  const d = DESTINATIONS[id]
  const n = partySize(s, company)
  const rooms = company === 'family' ? Math.max(1, Math.ceil(n / 4)) : company === 'friends' ? 2 : 1
  const st = STYLES[style]
  const lodging = onYacht ? 0 : Math.round(d.night * st.lodging * rooms * nights * roomCut(s))
  const daily = Math.round(d.daily * st.daily * n * nights)
  return { lodging, daily, total: lodging + daily }
}

export const nightsOf = (id: string, length: TripLength) => DESTINATIONS[id].nights ?? length

export interface TripPlan {
  nights: number
  people: number
  nm: number
  travel: TravelOption
  lodging: number
  daily: number
  total: number
  joy: number
}

/** The whole trip: getting there, staying and doing things. */
export function planTrip(s: GameState, id: string, company: Company, style: TripStyle, length: TripLength, how: GetThere, itemId?: string): TripPlan | null {
  const d = DESTINATIONS[id]
  if (!d || !STYLES[style] || !LENGTHS[length]) return null
  const travel = travelOptions(s, id, company).find((o) => o.id === how && (!itemId || o.itemId === itemId))
  if (!travel) return null
  const nights = nightsOf(id, length)
  const stay = stayCost(s, id, company, style, nights, how === 'own_yacht')
  const lengthJoy = d.nights ? 1 : LENGTHS[length].joy
  const joy = Math.round(d.happiness * lengthJoy + STYLES[style].joy + travel.joy)
  return { nights, people: partySize(s, company), nm: tripNm(s, id), travel, lodging: stay.lodging, daily: stay.daily, total: travel.cost + stay.total, joy }
}

export const ownItem = (s: GameState, id?: string): LuxuryItem | undefined => (id ? s.lifestyle.items.find((x) => x.id === id) : undefined)

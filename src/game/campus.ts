import { bookJob, builderCut } from './perks'
import { hqNeed, moveHqToOwn } from './hq'
import { openOwnOffice } from './sites'
import { CITIES, priceFactor } from './places'
import { BUILT_YEAR, LOCATIONS, landFactor, streetAddress } from './realestate'
import type { Rng } from './rng'
import type { Business, GameState, LocationId, Outcome, Property } from './types'
import { addLog, fmtMoney, newId } from './util'

// A corporate campus you build for one of your companies, the way Microsoft, Apple and Google did:
// low buildings on a big piece of land outside the city, with dining, gyms and labs. You own it;
// the company moves its head office in and pays you rent.

export type CampusSize = 'office_park' | 'campus' | 'large' | 'mega'
export type CampusAmenity = 'dining' | 'fitness' | 'labs' | 'visitor' | 'transit' | 'green'
export type CampusSite = 'suburbs' | 'countryside' | 'small_town'

export interface Campus {
  businessId: string
  /** Opens as a second office instead of the head office. */
  asOffice?: boolean
  size: CampusSize
  amenities: CampusAmenity[]
  /** Years left to build; 0 once it's open. */
  yearsLeft: number
  cost: number
}

export const CAMPUS_SIZES: Record<CampusSize, { name: string; sqft: number; acres: number; buildings: number; years: number; blurb: string }> = {
  office_park: { name: 'Office park', sqft: 300_000, acres: 25, buildings: 4, years: 2, blurb: 'A few low buildings around a courtyard.' },
  campus: { name: 'Corporate campus', sqft: 1_000_000, acres: 80, buildings: 10, years: 3, blurb: 'Ten buildings, walking paths and a quad.' },
  large: { name: 'Large campus', sqft: 3_000_000, acres: 200, buildings: 28, years: 4, blurb: 'Like Apple Park: a whole world of its own.' },
  mega: { name: 'Mega campus', sqft: 8_000_000, acres: 500, buildings: 80, years: 5, blurb: "Like Microsoft's Redmond campus: a small city with its own roads and shuttles." },
}

export const CAMPUS_AMENITIES: Record<CampusAmenity, { name: string; blurb: string; cost: number; prestige: number }> = {
  dining: { name: 'Cafeterias and coffee bars', blurb: 'Free food keeps people on campus.', cost: 0.03, prestige: 1 },
  fitness: { name: 'Gyms and sports fields', blurb: 'A soccer pitch, courts and a pool.', cost: 0.03, prestige: 1 },
  labs: { name: 'Research labs', blurb: 'Clean rooms and workshops. Engineers want them.', cost: 0.08, prestige: 2 },
  visitor: { name: 'Visitor center and store', blurb: 'Fans and customers come to see where it all happens.', cost: 0.02, prestige: 1 },
  transit: { name: 'Shuttles and parking garages', blurb: 'Gets thousands of people in and out every day.', cost: 0.04, prestige: 1 },
  green: { name: 'Solar roofs and green buildings', blurb: 'Lower power bills and a better name.', cost: 0.05, prestige: 1 },
}

export const CAMPUS_SITES: Record<CampusSite, string> = { suburbs: 'Suburbs', countryside: 'Countryside', small_town: 'Small town' }

const roundTo = (n: number, step: number) => Math.round(n / step) * step

/** Building cost: big low buildings are cheaper per foot than a tower, and pricier in expensive places. */
export function campusBuildCost(s: GameState, cityId: string, size: CampusSize, amenities: CampusAmenity[], buyer?: Business) {
  const d = CAMPUS_SIZES[size]
  const base = d.sqft * 360 * priceFactor(cityId) ** 0.6 * (s.market.index / 100)
  return roundTo(base * (1 + amenities.reduce((sum, a) => sum + CAMPUS_AMENITIES[a].cost, 0)) * builderCut(s, buyer), 1_000_000)
}

/** Commercial land in big tracts sells well below small lots. */
export function campusLandCost(s: GameState, cityId: string, site: CampusSite, size: CampusSize) {
  const loc: LocationId = site
  const perAcre = LOCATIONS[loc].land.commercial * 0.5 * landFactor(cityId, loc) ** 0.7 * (s.market.index / 100)
  return roundTo(CAMPUS_SIZES[size].acres * perAcre, 100_000)
}

/** Land you own in that city a campus fits on. */
export function campusLand(s: GameState, cityId: string, size: CampusSize) {
  return s.properties.filter((p) => p.kind === 'land' && !p.build && !p.sky && !p.campus && p.city === cityId && p.location !== 'downtown' && p.acres >= CAMPUS_SIZES[size].acres && !p.partner)
}

/** The smallest campus that fits the company's head office staff. */
export function campusFit(b: Business): CampusSize {
  const need = hqNeed(b)
  return (Object.keys(CAMPUS_SIZES) as CampusSize[]).find((k) => CAMPUS_SIZES[k].sqft >= need) ?? 'mega'
}

export interface CampusPlan {
  businessId: string
  cityId: string
  site: CampusSite
  size: CampusSize
  amenities: CampusAmenity[]
  landId?: string
  /** A second office: the head office stays where it is. */
  asOffice?: boolean
}

export function campusQuote(s: GameState, c: CampusPlan) {
  const build = campusBuildCost(s, c.cityId, c.size, c.amenities)
  const land = c.landId ? 0 : campusLandCost(s, c.cityId, c.site, c.size)
  return { build, land, total: build + land }
}

export function campusProblem(s: GameState, c: CampusPlan): string | null {
  const b = s.businesses.find((x) => x.id === c.businessId)
  if (!b || !b.ceo) return 'Only for a company you run'
  // Several can go up at once, but only one of them can be the new head office.
  if (!c.asOffice && s.properties.some((p) => p.campus?.businessId === b.id && p.campus.yearsLeft > 0 && !p.campus.asOffice))
    return `${b.name} already has a new head office going up. Make this one a second office.`
  const city = CITIES[c.cityId]
  if (!city) return 'Pick a city'
  if (c.site === 'small_town' ? city.size !== 'town' : city.size === 'town' && c.site === 'suburbs') return c.site === 'small_town' ? 'Only in small towns' : 'No suburbs there'
  if (c.landId && !campusLand(s, c.cityId, c.size).some((p) => p.id === c.landId)) return 'That land is too small'
  const q = campusQuote(s, c)
  if (s.money < q.total) return `Needs ${fmtMoney(q.total)}`
  return null
}

/** Starts building. The campus is a property of yours from day one, in its own LLC. */
export function buildCampus(s: GameState, rng: Rng, c: CampusPlan): Outcome | null {
  if (campusProblem(s, c)) return null
  const b = s.businesses.find((x) => x.id === c.businessId)!
  const d = CAMPUS_SIZES[c.size]
  const q = campusQuote(s, c)
  const city = CITIES[c.cityId]
  const name = `${b.name} ${c.size === 'office_park' ? 'Park' : 'Campus'}`
  const address = streetAddress(rng)
  return {
    text: `You broke ground on ${name}: ${d.buildings} buildings and ${d.sqft.toLocaleString('en-US')} sq ft on ${d.acres} acres near ${city.label}. ${q.land ? `The land cost ${fmtMoney(q.land)}; the` : 'It goes on your own land. The'} buildings cost ${fmtMoney(q.build)}. ${b.name} ${c.asOffice ? 'opens a second office there' : 'moves in'} when it opens in about ${d.years} years.`,
    tone: 'good',
    money: -q.total,
    stats: { happiness: 4 },
    apply: (g) => {
      bookJob(g, 'construction', q.build, name, d.years)
      let lotValue = q.land
      if (c.landId) {
        const lot = g.properties.find((x) => x.id === c.landId)!
        const left = lot.acres - d.acres
        lotValue = Math.round((lot.value * d.acres) / lot.acres)
        if (left < 1) g.properties = g.properties.filter((x) => x.id !== c.landId)
        else {
          lot.value -= lotValue
          lot.acres = Math.round(left * 100) / 100
        }
      }
      const p: Property = {
        id: newId(g, 'prop'),
        address,
        kind: 'land',
        location: c.site,
        city: c.cityId,
        beds: 0,
        baths: 0,
        sqft: 0,
        acres: d.acres,
        units: 0,
        amenities: [],
        condition: 0,
        yearBuilt: 0,
        zoning: 'commercial',
        value: lotValue,
        boughtFor: q.total,
        use: 'construction',
        rentLevel: 'market',
        occupied: 0,
        label: name,
        campus: { businessId: b.id, ...(c.asOffice ? { asOffice: true } : {}), size: c.size, amenities: c.amenities, yearsLeft: d.years, cost: q.build },
        llc: { name: `${name} LLC`, formed: g.character.age },
      }
      g.properties.push(p)
    },
  }
}

/** Head office prestige points a campus adds. */
export const campusPrestige = (p: Property) => (p.campus && !p.campus.yearsLeft ? 2 + p.campus.amenities.reduce((sum, a) => sum + CAMPUS_AMENITIES[a].prestige, 0) : 0)

/** Yearly: construction, then opening day and the move. */
export function campusTick(s: GameState, rng: Rng) {
  for (const p of s.properties) {
    const c = p.campus
    if (!c || !c.yearsLeft) continue
    if (rng.chance(0.08)) {
      addLog(s, `Permits and road work held up ${p.label} another year.`, 'bad')
      continue
    }
    c.yearsLeft -= 1
    if (c.yearsLeft > 0) continue
    const d = CAMPUS_SIZES[c.size]
    p.kind = 'office'
    p.units = d.buildings
    p.sqft = d.sqft
    p.condition = 100
    p.use = 'rental'
    p.yearBuilt = BUILT_YEAR + s.character.age
    p.value = Math.round(p.value + c.cost * 1.05)
    const b = s.businesses.find((x) => x.id === c.businessId)
    if (c.amenities.includes('green')) s.renown.image = Math.min(100, s.renown.image + 2)
    s.renown.fame = Math.min(100, s.renown.fame + (c.size === 'mega' ? 6 : c.size === 'large' ? 4 : 2))
    const move = b && (c.asOffice ? openOwnOffice(s, b.id, p.id, p.units) : moveHqToOwn(s, b.id, p.id, p.units))
    if (move) {
      move.apply?.(s)
      addLog(s, `${p.label} opened. ${move.text}`, 'good')
    } else addLog(s, `${p.label} opened. ${b ? `${b.name} couldn't move in yet; move it from its Head office tab.` : 'The company it was built for is gone; lease it out.'}`, 'good')
  }
}

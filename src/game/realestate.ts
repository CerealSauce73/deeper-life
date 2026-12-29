import { housingTilt, loanShift, phaseOf } from './economy'
import { bookJob, builderCut, ownBroker, uses } from './perks'
import { controlsRent, rentalMarket } from './markets'
import { CITIES, CITY_IDS, neighborhoods, priceFactor, residenceOf } from './places'
import { MIN_SCORE, creditOf, creditPremium } from './credit'
import { takeForcedMove } from './sandbox'
import { WORLD, worldRng, type Rng } from './rng'
import type { AmenityId, GameState, Listing, LocationId, Outcome, ProjectId, Property, PropertyKind, RentLevel, StyleId, TowerTier, Zoning } from './types'
import { changeInvestorRep, investorRep } from './business'
import { liabilityTick, llcFees } from './llc'
import { floorRentAt, skyTick } from './skyscraper'
import { addLog, annuityPayment, aOrAn, clamp, fmtMoney, newId, people } from './util'
import { companySuites, setSuites, usesOf } from './tenancy'
import { MGMT_SAVES, selfManaged } from './holdings'

// ---------- Catalog ----------

export interface LocationDef {
  name: string
  blurb: string
  /** Price per square foot of a typical home in good condition. */
  pricePerSqft: number
  /** Price of an acre of land, by zoning. */
  land: Record<Zoning, number>
  /** Yearly appreciation on top of the market, e.g. 0.01. */
  trend: number
  /** Gross yearly rent as a share of a home's value. */
  rentYield: number
  /** How easy it is to find tenants, around 1. */
  demand: number
  /** Happiness from living here each year. */
  comfort: number
  /** Construction cost multiplier. */
  buildCost: number
  styles: StyleId[]
  /** Typical lot size for a house, in acres. */
  lot: [number, number]
}

export const LOCATIONS: Record<LocationId, LocationDef> = {
  downtown: {
    name: 'Downtown',
    blurb: 'City lights, short commutes, tiny yards.',
    pricePerSqft: 480,
    land: { residential: 1_200_000, commercial: 2_400_000 },
    trend: 0.01,
    rentYield: 0.065,
    demand: 1.08,
    comfort: 1,
    buildCost: 1.35,
    styles: ['studio', 'loft', 'condo', 'penthouse', 'townhouse', 'victorian', 'modern'],
    lot: [0.05, 0.15],
  },
  suburbs: {
    name: 'Suburbs',
    blurb: 'Good schools, cul-de-sacs, two-car garages.',
    pricePerSqft: 240,
    land: { residential: 350_000, commercial: 700_000 },
    trend: 0.005,
    rentYield: 0.08,
    demand: 1,
    comfort: 1,
    buildCost: 1,
    styles: ['condo', 'townhouse', 'bungalow', 'ranch', 'craftsman', 'colonial', 'modern', 'mansion'],
    lot: [0.2, 0.5],
  },
  beach: {
    name: 'Beachfront',
    blurb: 'Ocean breezes and vacation renters.',
    pricePerSqft: 560,
    land: { residential: 1_500_000, commercial: 2_000_000 },
    trend: 0.015,
    rentYield: 0.065,
    demand: 0.95,
    comfort: 2,
    buildCost: 1.3,
    styles: ['condo', 'bungalow', 'beach_house', 'modern', 'mansion'],
    lot: [0.1, 0.4],
  },
  mountains: {
    name: 'Mountains',
    blurb: 'Ski towns, cabins and fresh air.',
    pricePerSqft: 300,
    land: { residential: 250_000, commercial: 400_000 },
    trend: 0.01,
    rentYield: 0.07,
    demand: 0.85,
    comfort: 2,
    buildCost: 1.15,
    styles: ['cabin', 'modern', 'farmhouse', 'mansion'],
    lot: [0.5, 3],
  },
  countryside: {
    name: 'Countryside',
    blurb: 'Wide open acres and quiet nights.',
    pricePerSqft: 150,
    land: { residential: 40_000, commercial: 80_000 },
    trend: 0,
    rentYield: 0.075,
    demand: 0.8,
    comfort: 1,
    buildCost: 0.85,
    styles: ['farmhouse', 'ranch', 'cabin', 'colonial', 'mansion'],
    lot: [2, 20],
  },
  small_town: {
    name: 'Small Town',
    blurb: 'Cheap, friendly, and not much going on.',
    pricePerSqft: 130,
    land: { residential: 60_000, commercial: 150_000 },
    trend: -0.005,
    rentYield: 0.1,
    demand: 0.85,
    comfort: 0,
    buildCost: 0.8,
    styles: ['bungalow', 'ranch', 'craftsman', 'victorian', 'colonial', 'townhouse'],
    lot: [0.2, 1],
  },
}

export interface StyleDef {
  name: string
  beds: [number, number]
  sqft: [number, number]
  /** Price multiplier over the location's price per square foot. */
  mult: number
  comfort: number
  /** Apartments have no lot and can't get yard amenities. */
  apartment?: boolean
  amenities: AmenityId[]
  /** Acres for the grounds, when bigger than the neighborhood's usual lot. */
  lot?: [number, number]
}

export const STYLES: Record<StyleId, StyleDef> = {
  studio: { name: 'Studio Apartment', beds: [0, 0], sqft: [400, 600], mult: 1.1, comfort: 0, apartment: true, amenities: ['smart_home', 'doorman', 'view'] },
  loft: { name: 'Industrial Loft', beds: [1, 2], sqft: [800, 1400], mult: 1.15, comfort: 1, apartment: true, amenities: ['smart_home', 'home_gym', 'view', 'rooftop_deck'] },
  condo: { name: 'Condo', beds: [1, 3], sqft: [700, 1500], mult: 1, comfort: 1, apartment: true, amenities: ['pool', 'home_gym', 'doorman', 'view', 'fireplace'] },
  penthouse: {
    name: 'Penthouse',
    beds: [2, 9],
    sqft: [2000, 16000],
    mult: 1.6,
    comfort: 4,
    apartment: true,
    amenities: ['view', 'rooftop_deck', 'hot_tub', 'doorman', 'home_theater', 'smart_home', 'wine_cellar'],
  },
  townhouse: { name: 'Townhouse', beds: [2, 4], sqft: [1300, 2200], mult: 1, comfort: 2, amenities: ['garage', 'garden', 'fireplace', 'rooftop_deck'] },
  bungalow: { name: 'Bungalow', beds: [2, 3], sqft: [900, 1500], mult: 1, comfort: 2, amenities: ['garden', 'fireplace', 'view'] },
  ranch: { name: 'Ranch House', beds: [3, 4], sqft: [1500, 2600], mult: 0.95, comfort: 2, amenities: ['garage', 'garden', 'pool', 'fireplace'] },
  craftsman: { name: 'Craftsman', beds: [3, 4], sqft: [1600, 2800], mult: 1.1, comfort: 3, amenities: ['garage', 'garden', 'fireplace', 'home_gym'] },
  colonial: { name: 'Colonial', beds: [3, 5], sqft: [2200, 3600], mult: 1.05, comfort: 3, amenities: ['garage', 'garden', 'fireplace', 'pool', 'wine_cellar'] },
  victorian: { name: 'Victorian', beds: [3, 6], sqft: [2400, 4000], mult: 1.15, comfort: 3, amenities: ['garden', 'fireplace', 'wine_cellar', 'guest_house'] },
  modern: { name: 'Modern Home', beds: [3, 5], sqft: [2200, 4500], mult: 1.3, comfort: 4, amenities: ['garage', 'pool', 'smart_home', 'solar', 'home_theater', 'view', 'hot_tub'] },
  farmhouse: { name: 'Farmhouse', beds: [3, 5], sqft: [2000, 3500], mult: 0.95, comfort: 3, amenities: ['garage', 'garden', 'fireplace', 'solar', 'guest_house'] },
  beach_house: { name: 'Beach House', beds: [2, 5], sqft: [1500, 3500], mult: 1.25, comfort: 4, amenities: ['view', 'hot_tub', 'pool', 'rooftop_deck', 'garage'] },
  cabin: { name: 'Log Cabin', beds: [1, 3], sqft: [700, 1600], mult: 0.9, comfort: 2, amenities: ['fireplace', 'hot_tub', 'view'] },
  estate: {
    name: 'Grand Estate',
    beds: [10, 18],
    sqft: [18_000, 60_000],
    mult: 1.8,
    comfort: 7,
    lot: [5, 80],
    amenities: ['garage', 'pool', 'home_gym', 'home_theater', 'wine_cellar', 'guest_house', 'hot_tub', 'smart_home', 'view', 'helipad', 'staff_wing', 'ballroom'],
  },
  palace: {
    name: 'Palace',
    beds: [25, 80],
    sqft: [80_000, 400_000],
    mult: 2.2,
    comfort: 8,
    lot: [40, 2_000],
    amenities: ['garage', 'pool', 'home_gym', 'home_theater', 'wine_cellar', 'guest_house', 'hot_tub', 'smart_home', 'view', 'helipad', 'staff_wing', 'ballroom', 'garden'],
  },
  sky_mansion: {
    name: 'Vertical Mansion',
    beds: [12, 30],
    sqft: [150_000, 400_000],
    mult: 2.5,
    comfort: 8,
    lot: [1, 1.5],
    amenities: ['garage', 'pool', 'home_gym', 'home_theater', 'smart_home', 'view', 'helipad', 'staff_wing', 'ballroom', 'rooftop_deck'],
  },
  mansion: {
    name: 'Mansion',
    beds: [5, 9],
    sqft: [6000, 14000],
    mult: 1.5,
    comfort: 6,
    amenities: ['garage', 'pool', 'home_gym', 'home_theater', 'wine_cellar', 'guest_house', 'hot_tub', 'smart_home', 'view'],
  },
}

export interface AmenityDef {
  name: string
  /** Value added to the home. */
  value: number
  comfort: number
  /** Cost to add it yourself; undefined means it can't be added (like a view). */
  cost?: number
  /** Can be added to an apartment. */
  apartmentOk?: boolean
}

export const AMENITIES: Record<AmenityId, AmenityDef> = {
  garage: { name: 'Garage', value: 25_000, comfort: 1, cost: 35_000 },
  pool: { name: 'Pool', value: 45_000, comfort: 2, cost: 65_000 },
  garden: { name: 'Garden', value: 8_000, comfort: 1, cost: 6_000 },
  fireplace: { name: 'Fireplace', value: 10_000, comfort: 1, cost: 12_000, apartmentOk: true },
  home_gym: { name: 'Home gym', value: 12_000, comfort: 1, cost: 15_000, apartmentOk: true },
  hot_tub: { name: 'Hot tub', value: 10_000, comfort: 1, cost: 14_000 },
  home_theater: { name: 'Home theater', value: 25_000, comfort: 1, cost: 35_000, apartmentOk: true },
  wine_cellar: { name: 'Wine cellar', value: 20_000, comfort: 1, cost: 30_000 },
  smart_home: { name: 'Smart home', value: 10_000, comfort: 1, cost: 12_000, apartmentOk: true },
  solar: { name: 'Solar panels', value: 20_000, comfort: 0, cost: 25_000 },
  guest_house: { name: 'Guest house', value: 120_000, comfort: 1, cost: 150_000 },
  view: { name: 'Great view', value: 60_000, comfort: 2 },
  doorman: { name: 'Doorman', value: 30_000, comfort: 1 },
  rooftop_deck: { name: 'Rooftop deck', value: 30_000, comfort: 1, cost: 40_000, apartmentOk: true },
  helipad: { name: 'Helipad', value: 400_000, comfort: 1, cost: 600_000 },
  staff_wing: { name: 'Staff wing', value: 1_500_000, comfort: 2, cost: 2_000_000 },
  ballroom: { name: 'Ballroom', value: 2_000_000, comfort: 1, cost: 3_000_000 },
}

/** Homes far beyond a mansion. They come up for sale as rare trophy listings, or you build them on big land. */
export const MEGA_STYLES: StyleId[] = ['estate', 'palace', 'sky_mansion']

/** Yearly power bill savings from solar panels. */
export const SOLAR_SAVINGS = 2_500

export interface ProjectDef {
  name: string
  description: string
  zoning: Zoning
  minAcres: number
  years: number
  kind: PropertyKind
  units: number
  /** For homes: the home that gets built. */
  home?: { style: StyleId; beds: number; sqft: number; amenities: AmenityId[] }
  /** For rentals: rentable square feet per unit. */
  unitSqft?: number
  /** Only buildable in these neighborhoods. */
  places?: LocationId[]
  grade?: 'luxury'
  /** Shown as amenities on the finished building. */
  perks?: AmenityId[]
}

export const PROJECTS: Record<ProjectId, ProjectDef> = {
  custom_home: {
    name: 'Large Custom Home',
    description: 'A 5-bed modern home with a pool and theater.',
    zoning: 'residential',
    minAcres: 0.25,
    years: 1,
    kind: 'home',
    units: 1,
    home: { style: 'modern', beds: 5, sqft: 4800, amenities: ['garage', 'pool', 'home_theater', 'smart_home', 'solar'] },
  },
  grand_estate: {
    name: 'Grand Estate',
    description: 'A 30,000 sq ft, 14-bed manor with a ballroom, staff wing, helipad and grounds.',
    zoning: 'residential',
    minAcres: 10,
    years: 3,
    kind: 'home',
    units: 1,
    places: ['countryside', 'mountains', 'suburbs', 'beach'],
    home: {
      style: 'estate',
      beds: 14,
      sqft: 30_000,
      amenities: ['garage', 'pool', 'guest_house', 'home_gym', 'wine_cellar', 'home_theater', 'hot_tub', 'smart_home', 'helipad', 'staff_wing', 'ballroom'],
    },
  },
  palace: {
    name: 'Palace',
    description: 'A 150,000 sq ft, 40-bed palace on huge grounds, like a royal residence.',
    zoning: 'residential',
    minAcres: 50,
    years: 5,
    kind: 'home',
    units: 1,
    places: ['countryside', 'mountains', 'beach'],
    home: {
      style: 'palace',
      beds: 40,
      sqft: 150_000,
      amenities: ['garage', 'pool', 'guest_house', 'home_gym', 'wine_cellar', 'home_theater', 'hot_tub', 'smart_home', 'helipad', 'staff_wing', 'ballroom', 'garden'],
    },
  },
  grand_palace: {
    name: 'Grand Palace',
    description: 'A 400,000 sq ft, 80-bed palace with formal gardens, a chapel and its own stables, on the scale of Versailles’ main wings.',
    zoning: 'residential',
    minAcres: 150,
    years: 6,
    kind: 'home',
    units: 1,
    places: ['countryside', 'mountains', 'beach'],
    home: {
      style: 'palace',
      beds: 80,
      sqft: 400_000,
      amenities: ['garage', 'pool', 'guest_house', 'home_gym', 'wine_cellar', 'home_theater', 'hot_tub', 'smart_home', 'helipad', 'staff_wing', 'ballroom', 'garden'],
    },
  },
  royal_palace: {
    name: 'Royal Palace',
    description: 'An 830,000 sq ft palace like Buckingham Palace: 775 rooms, state rooms, a ballroom for hundreds and a staff of hundreds.',
    zoning: 'residential',
    minAcres: 300,
    years: 8,
    kind: 'home',
    units: 1,
    grade: 'luxury',
    places: ['countryside', 'mountains', 'beach'],
    home: {
      style: 'palace',
      beds: 190,
      sqft: 830_000,
      amenities: ['garage', 'pool', 'guest_house', 'home_gym', 'wine_cellar', 'home_theater', 'hot_tub', 'smart_home', 'helipad', 'staff_wing', 'ballroom', 'garden'],
    },
  },
  imperial_palace: {
    name: 'Imperial Palace',
    description: 'The largest home on Earth: 2.15 million sq ft and 1,788 rooms, like the Sultan of Brunei’s Istana Nurul Iman, with a banquet hall for 5,000 and a mosque.',
    zoning: 'residential',
    minAcres: 500,
    years: 10,
    kind: 'home',
    units: 1,
    grade: 'luxury',
    places: ['countryside', 'mountains', 'beach'],
    home: {
      style: 'palace',
      beds: 257,
      sqft: 2_150_000,
      amenities: ['garage', 'pool', 'guest_house', 'home_gym', 'wine_cellar', 'home_theater', 'hot_tub', 'smart_home', 'helipad', 'staff_wing', 'ballroom', 'garden'],
    },
  },
  sky_mansion: {
    name: 'Vertical Mansion',
    description: 'A 27-story, 400,000 sq ft private home tower in the middle of the city, like Antilia in Mumbai.',
    zoning: 'residential',
    minAcres: 1,
    years: 6,
    kind: 'home',
    units: 1,
    places: ['downtown'],
    home: { style: 'sky_mansion', beds: 24, sqft: 400_000, amenities: ['garage', 'pool', 'home_gym', 'home_theater', 'smart_home', 'helipad', 'staff_wing', 'ballroom', 'rooftop_deck'] },
  },
  luxury_estate: {
    name: 'Luxury Estate',
    description: 'An 8-bed mansion with every amenity.',
    zoning: 'residential',
    minAcres: 2,
    years: 2,
    kind: 'home',
    units: 1,
    home: { style: 'mansion', beds: 8, sqft: 11000, amenities: ['garage', 'pool', 'guest_house', 'home_gym', 'wine_cellar', 'home_theater', 'hot_tub', 'smart_home'] },
  },
  duplex: { name: 'Duplex', description: 'Two rental units side by side.', zoning: 'residential', minAcres: 0.25, years: 1, kind: 'multifamily', units: 2, unitSqft: 1100 },
  townhomes: { name: 'Townhome Row', description: 'Eight townhomes to rent out.', zoning: 'residential', minAcres: 1, years: 2, kind: 'multifamily', units: 8, unitSqft: 1400 },
  apartment_complex: {
    name: 'Apartment Complex',
    description: '36 apartments with a shared pool.',
    zoning: 'residential',
    minAcres: 2,
    years: 2,
    kind: 'multifamily',
    units: 36,
    unitSqft: 900,
  },
  luxury_tower: {
    name: 'Luxury Apartment Tower',
    description: 'A 30-story tower with 250 high-end apartments, a doorman, gym, pool and rooftop lounge.',
    zoning: 'residential',
    minAcres: 3,
    years: 3,
    kind: 'multifamily',
    units: 250,
    unitSqft: 1000,
    places: ['downtown', 'beach', 'suburbs'],
    grade: 'luxury',
    perks: ['doorman', 'home_gym', 'pool', 'rooftop_deck', 'view'],
  },
  strip_mall: { name: 'Strip Mall', description: 'Six storefronts for local shops.', zoning: 'commercial', minAcres: 1, years: 1, kind: 'retail', units: 6, unitSqft: 1500 },
  office_building: { name: 'Office Building', description: 'Twelve office suites.', zoning: 'commercial', minAcres: 1, years: 2, kind: 'office', units: 12, unitSqft: 2500 },
  shopping_center: {
    name: 'Shopping Center',
    description: '24 stores and a food court.',
    zoning: 'commercial',
    minAcres: 5,
    years: 3,
    kind: 'retail',
    units: 24,
    unitSqft: 2000,
  },
}

const STREETS = ['Maple', 'Oak', 'Cedar', 'Elm', 'Pine', 'Willow', 'Lake', 'Hill', 'River', 'Sunset', 'Park', 'Main', 'Harbor', 'Birch', 'Aspen', 'Juniper']
const SUFFIX = ['Street', 'Avenue', 'Lane', 'Drive', 'Road', 'Court', 'Way', 'Boulevard']

// ---------- Financing terms ----------

export const HOME_LOAN = { down: 0.2, rate: 0.055, years: 30 }
export const COMMERCIAL_LOAN = { down: 0.35, rate: 0.065, years: 25 }
export const CONSTRUCTION_LOAN = { share: 0.75, rate: 0.075, years: 25 }
export const EQUITY_LOAN = { ltv: 0.7, rate: 0.075, years: 15 }
/** Agent fees when selling; a brokerage you control charges you none, just closing costs. */
export const sellFee = (s: GameState) => (ownBroker(s) ? 0.01 : uses(s, 'real_estate_firm') ? 0.04 : 0.06)
/** Selling the LLC that owns a building, instead of the building, skips most transfer taxes. */
export const saleFee = (s: GameState, p: Property) => sellFee(s) - (p.llc && p.kind !== 'home' ? 0.01 : 0)
export type DevFinancing = 'cash' | 'loan' | 'investor' | 'joint_venture'
const RENT_LEVELS: Record<RentLevel, { price: number; occupancy: number }> = {
  low: { price: 0.9, occupancy: 1.06 },
  market: { price: 1, occupancy: 1 },
  high: { price: 1.15, occupancy: 0.8 },
}
/** Extra gross yield for income properties over a single home. */
const KIND_YIELD: Record<PropertyKind, number> = { home: 0, land: 0, multifamily: 0.01, retail: 0.025, office: 0.015 }
const KIND_OCCUPANCY: Record<PropertyKind, number> = { home: 0.95, land: 0, multifamily: 0.95, retail: 0.9, office: 0.88 }
/** Luxury buildings rent and sell for this much more per square foot. */
export const LUXURY_PREMIUM = 1.3
/** Share of rent that goes to on-site staff, utilities, repairs and common areas. Retail tenants pay most of their own. */
const OPERATING: Record<PropertyKind, number> = { home: 0, land: 0, multifamily: 0.1, retail: 0.05, office: 0.15 }
export const operatingShare = (p: Property) => OPERATING[p.kind] + (p.grade === 'luxury' ? 0.05 : 0)
/** What a property manager takes: about 8% of a house's rent, less on a big building. */
export const managerShare = (p: Property) => (p.kind === 'home' ? 0.08 : 0.05)

// ---------- Valuation ----------

const conditionFactor = (c: number) => 0.55 + 0.45 * (c / 100)
const amenityValue = (p: Property) => p.amenities.reduce((sum, a) => sum + AMENITIES[a].value, 0)

/**
 * How much land in a pricey city's neighborhood costs against a typical city. Land is where expensive cities
 * get expensive: a city with homes 2.4x the norm (New York) has downtown land about 23x the norm, roughly
 * $28M an acre for homes and $56M for commercial lots. Cheaper-than-typical cities scale land down one for one.
 */
export const LAND_ELASTICITY: Record<LocationId, number> = { downtown: 3.6, beach: 3, suburbs: 2, mountains: 1.5, countryside: 1.5, small_town: 1.5 }
export function landFactor(city: string | undefined, location: LocationId): number {
  const f = priceFactor(city)
  return f <= 1 ? f : Math.min(LAND_CAP, f ** LAND_ELASTICITY[location])
}
/** Even the priciest city's land tops out here, against a typical city. */
const LAND_CAP = 40
/** How a pricey city lifts the building itself. A house's price there is mostly its lot, so the house alone rises less; rents and apartments carry the full factor. */
function buildingFactor(p: Property): number {
  const f = priceFactor(p.city)
  const onLot = p.kind === 'home' && !STYLES[p.style ?? 'ranch'].apartment && p.acres > 0
  return onLot && f > 1 ? f ** 0.6 : f
}

/**
 * Share of a property's value that tenants pay rent on. In pricey cities most of a lot's price is land
 * scarcity that rents don't keep up with, so rent is figured on the land at the plain city factor.
 */
function rentShare(p: Property): number {
  const full = lotWorth(p) * landFactor(p.city, p.location) + buildingWorth(p) * buildingFactor(p)
  const basis = lotWorth(p) * priceFactor(p.city) + buildingWorth(p) * buildingFactor(p)
  return full > 0 ? Math.min(1, basis / full) : 1
}

/** Share of a property's value that is the building rather than its land. */
function buildingShare(p: Property): number {
  const land = lotWorth(p) * landFactor(p.city, p.location)
  const building = buildingWorth(p) * buildingFactor(p)
  return land + building > 0 ? building / (land + building) : 1
}

/** Value of the land under a property, before the market index and the city. */
function lotWorth(p: Property): number {
  const loc = LOCATIONS[p.location]
  if (p.kind === 'land') return p.acres * loc.land[p.zoning ?? 'residential']
  if (p.kind === 'home' && STYLES[p.style ?? 'ranch'].apartment) return 0
  return p.acres * loc.land[p.zoning ?? 'residential']
}

/** Value of the building itself, before the market index. */
function buildingWorth(p: Property): number {
  const loc = LOCATIONS[p.location]
  if (p.kind === 'land') return 0
  // Royal-scale palaces are finished like state buildings: stone, gilding and craftsmen.
  if (p.kind === 'home')
    return (
      p.sqft *
        loc.pricePerSqft *
        STYLES[p.style ?? 'ranch'].mult *
        (p.grade === 'luxury' ? 1.8 : 1) *
        (p.tower ? TOWER_TIERS[p.tower.tier].mult * (p.tower.crown ? 1.35 : 1) : 1) *
        conditionFactor(p.condition) +
      amenityValue(p)
    )
  // Income properties are worth their rent: roughly ten times a year's gross.
  const rentPerSqft = loc.pricePerSqft * (loc.rentYield + KIND_YIELD[p.kind])
  return (p.sqft * rentPerSqft * conditionFactor(p.condition) * (p.grade === 'luxury' ? LUXURY_PREMIUM : 1)) / (loc.rentYield + KIND_YIELD[p.kind] + 0.02)
}

/** Fair value of a property at today's market index. */
export function appraise(p: Property, index: number): number {
  return Math.round((lotWorth(p) * landFactor(p.city, p.location) + buildingWorth(p) * buildingFactor(p)) * (index / 100))
}

/** Full-occupancy yearly rent per unit at the asking level. */
export function askingRent(p: Property): number {
  if (p.sky?.stage === 'open') return floorRentAt(p)
  const loc = LOCATIONS[p.location]
  const yearly = p.value * rentShare(p) * (loc.rentYield + KIND_YIELD[p.kind] + (p.kind === 'home' ? 0 : 0.02)) * cityRent(p)
  return Math.round((yearly / Math.max(1, p.units)) * levelPrice(p, p.rentLevel))
}

/** How the city's rental market moves rents: what tenants pay for the price, and rent control holding many units below market. */
function cityRent(p: Property): number {
  const m = rentalMarket(p.city)
  return m.rentYield * (controlsRent(p.kind, p.city) && m.rentControl === 'strict' ? 0.95 : 1)
}

/** Above-market rent is off the table under rent control, and only a little above under a cap. */
function levelPrice(p: Property, level: RentLevel): number {
  const price = RENT_LEVELS[level].price
  if (level !== 'high' || !controlsRent(p.kind, p.city)) return price
  return rentalMarket(p.city).rentControl === 'strict' ? 1 : 1.07
}

/** Why you can't charge this rent level here, if you can't. */
export function rentLevelProblem(p: Property, level: RentLevel): string | null {
  if (level === 'high' && controlsRent(p.kind, p.city) && rentalMarket(p.city).rentControl === 'strict') return "Rent control: you can't charge above market here"
  return null
}

export function occupancyChance(p: Property): number {
  const base = KIND_OCCUPANCY[p.kind] * LOCATIONS[p.location].demand * rentalMarket(p.city).demand * RENT_LEVELS[p.rentLevel].occupancy
  return Math.min(0.99, base * (0.88 + 0.12 * (p.condition / 100)))
}

/** Taxes, insurance and maintenance for a year. */
export function upkeep(p: Property): number {
  const tax = rentalMarket(p.city).propertyTax
  if (p.kind === 'land') return Math.round(p.value * tax * 0.67)
  const maintenance = p.condition < 40 ? 0.016 : 0.006
  // Tax is on the whole value; insurance and repairs only on the building, not the land under it.
  return Math.round(p.value * tax + p.value * buildingShare(p) * (0.003 + maintenance)) + vacationCost(p)
}

export function propertyTitle(p: Property): string {
  if (p.build) return `${PROJECTS[p.build.project].name} (under construction)`
  if (p.kind === 'land') return `${p.acres} acre${p.acres === 1 ? '' : 's'} of ${p.zoning} land`
  return p.label ?? STYLES[p.style ?? 'ranch'].name
}

export const propertyLoans = (s: GameState, id: string) => s.loans.filter((l) => l.propertyId === id)
/** Your share of a property, after any investor or joint-venture partner. */
export const myShare = (p: Property) => 1 - (p.partner?.share ?? 0)
export const equity = (s: GameState, p: Property) => p.value * myShare(p) - propertyLoans(s, p.id).reduce((sum, l) => sum + l.balance, 0)
export const residence = (s: GameState) => (s.home.kind === 'owned' ? s.properties.find((p) => p.id === s.home.propertyId) : s.home.rental)

// ---------- Generation ----------

function round(n: number, step: number) {
  return Math.round(n / step) * step
}

export function streetAddress(rng: Rng): string {
  return `${rng.int(1, 999)} ${rng.pick(STREETS)} ${rng.pick(SUFFIX)}`
}

export const BUILT_YEAR = 2026

function blankProperty(s: GameState, rng: Rng, kind: PropertyKind, location: LocationId, city = residenceOf(s).city): Property {
  return {
    id: newId(s, 'prop'),
    address: streetAddress(rng),
    kind,
    location,
    city,
    beds: 0,
    baths: 0,
    sqft: 0,
    acres: 0,
    units: kind === 'land' ? 0 : 1,
    amenities: [],
    condition: 100,
    yearBuilt: BUILT_YEAR + s.character.age,
    value: 0,
    boughtFor: 0,
    use: 'vacant',
    rentLevel: 'market',
    occupied: 0,
  }
}

export function generateHome(s: GameState, rng: Rng, location?: LocationId, style?: StyleId, city = residenceOf(s).city, tier?: TowerTier): Property {
  const locId = location ?? rng.pick(neighborhoods(city))
  const loc = LOCATIONS[locId]
  const styleId = style ?? rng.pick(loc.styles)
  const st = STYLES[styleId]
  const p = blankProperty(s, rng, 'home', locId, city)
  p.style = styleId
  p.beds = rng.int(st.beds[0], st.beds[1])
  p.baths = Math.max(1, Math.ceil(p.beds * 0.75) + rng.int(0, 1) - (p.beds <= 1 ? 1 : 0))
  p.sqft = round(rng.int(st.sqft[0], st.sqft[1]), 50)
  const lot = st.lot ?? loc.lot
  // Big grounds skew small: most estates have tens of acres, a few have thousands.
  p.acres = st.apartment ? 0 : Math.round((lot[0] + rng.next() ** (st.lot ? 2.5 : 1) * (lot[1] - lot[0])) * 100) / 100
  p.amenities = st.amenities.filter(() => rng.chance(0.4))
  const age = rng.weighted([
    { item: rng.int(0, 5), weight: 2 },
    { item: rng.int(6, 40), weight: 5 },
    { item: rng.int(41, 130), weight: styleId === 'victorian' || styleId === 'colonial' || styleId === 'farmhouse' ? 5 : 1 },
  ])!
  p.yearBuilt = BUILT_YEAR + s.character.age - age
  p.condition = clamp(age <= 5 ? rng.int(90, 100) : rng.int(25, 95))
  if (styleId === 'penthouse') penthouseTower(p, rng, tier)
  p.value = appraise(p, s.market.index)
  return p
}

export const TOWER_TIERS: Record<TowerTier, { name: string; mult: number; sqft: [number, number]; floors: [number, number] }> = {
  classic: { name: 'Apartment building', mult: 1, sqft: [2_000, 4_000], floors: [12, 30] },
  luxury: { name: 'Luxury tower', mult: 1.7, sqft: [3_000, 7_500], floors: [30, 65] },
  landmark: { name: 'Landmark supertall', mult: 3, sqft: [5_000, 16_000], floors: [70, 105] },
}
const TOWER_NAMES: Record<TowerTier, string[]> = {
  classic: ['The Belmont', 'Parkview Apartments', 'The Wellington', 'Riverside House', 'The Carlyle Arms'],
  luxury: ['The Ashford', 'One Harbor Point', 'The Laurel', 'Meridian Residences', 'The Sterling'],
  landmark: ['One Aurelian', 'Crown Tower', 'The Pinnacle at Central Park', 'Skyline One', 'Obsidian Spire'],
}

/** Penthouses vary hugely with the building they top: a big city has everything from a walk-up's roof to a supertall's crown. */
function penthouseTower(p: Property, rng: Rng, want?: TowerTier) {
  const c = p.city ? CITIES[p.city] : undefined
  const metro = c?.size === 'metro'
  const tier =
    want ??
    rng.weighted<TowerTier>([
      { item: 'classic', weight: metro ? 45 : 70 },
      { item: 'luxury', weight: metro ? 38 : c?.size === 'city' ? 30 : 0 },
      { item: 'landmark', weight: metro && priceFactor(p.city) >= 1.5 ? 17 : 0 },
    ])!
  const t = TOWER_TIERS[tier]
  const crown = tier === 'landmark' && rng.chance(0.12)
  p.sqft = round(crown ? rng.int(15_000, 24_000) : rng.int(t.sqft[0], t.sqft[1]), 50)
  p.beds = clamp(Math.round(p.sqft / 1300), 2, 9)
  p.baths = p.beds + (p.sqft > 6000 ? 1 : 0)
  if (tier !== 'classic') p.amenities = [...new Set<AmenityId>([...p.amenities, 'view', 'doorman'])]
  const floors = rng.int(t.floors[0], t.floors[1])
  p.tower = { name: rng.pick(TOWER_NAMES[tier]), tier, floor: crown ? floors : floors - rng.int(0, 2), floors, crown: crown || undefined }
}

export function generateLand(s: GameState, rng: Rng, location?: LocationId, city = residenceOf(s).city): Property {
  const locId = location ?? rng.pick(neighborhoods(city))
  const p = blankProperty(s, rng, 'land', locId, city)
  // Out of town, big parcels come up too: enough for an estate or a palace.
  p.acres = locId === 'countryside' ? rng.pick([2, 5, 10, 20, 50, 100, 250, 1_000]) : locId === 'mountains' ? rng.pick([0.5, 1, 2, 5, 10, 25, 60, 150]) : rng.pick([0.25, 0.5, 1, 1, 2, 2, 5, 10])
  const commercialOdds = locId === 'countryside' || locId === 'mountains' ? 0.2 : 0.45
  p.zoning = rng.chance(commercialOdds) ? 'commercial' : 'residential'
  p.condition = 0
  p.yearBuilt = 0
  p.value = appraise(p, s.market.index)
  return p
}

/** A fresh batch of listings, rolled every year from age 16. */
export function refreshMarket(s: GameState, rng: Rng) {
  const listings: Listing[] = []
  for (let i = 0; i < 8; i++) {
    const p = generateHome(s, rng)
    listings.push({ id: newId(s, 'list'), type: 'sale', property: p, price: round(p.value * (0.95 + rng.next() * 0.12), 1000) })
  }
  listings.push(...penthouseListings(s, rng, residenceOf(s).city))
  // A trophy home or two: grand estates, and now and then a palace or a vertical mansion.
  for (const p of trophyHomes(s, rng, residenceOf(s).city)) listings.push({ id: newId(s, 'list'), type: 'sale', property: p, price: round(p.value * (0.95 + rng.next() * 0.15), 100_000) })
  for (let i = 0; i < 6; i++) {
    const loc = rng.pick(neighborhoods(residenceOf(s).city))
    // Renters mostly find apartments and smaller houses.
    const small = LOCATIONS[loc].styles.filter((x) => x !== 'mansion' && x !== 'penthouse')
    const p = generateHome(s, rng, loc, rng.pick(small))
    listings.push({ id: newId(s, 'list'), type: 'rent', property: p, price: round(askingRent(p), 120) })
  }
  for (let i = 0; i < 6; i++) {
    const p = generateLand(s, rng)
    listings.push({ id: newId(s, 'list'), type: 'land', property: p, price: round(p.value * (0.9 + rng.next() * 0.2), 1000) })
  }
  s.market.listings = listings
  delete s.market.away
}

/**
 * Big cities always have penthouses on the market: one in a plain apartment building, one in a luxury tower,
 * and in the priciest cities one in a landmark supertall (sometimes its crown floor).
 */
export function penthouseListings(s: GameState, rng: Rng, city: string): Listing[] {
  if (CITIES[city]?.size !== 'metro') return []
  const tiers: TowerTier[] = ['classic', 'luxury', ...(priceFactor(city) >= 1.5 ? (['landmark'] as TowerTier[]) : [])]
  return tiers.map((tier) => {
    const p = generateHome(s, rng, 'downtown', 'penthouse', city, tier)
    return { id: newId(s, 'list'), type: 'sale', property: p, price: round(p.value * (0.95 + rng.next() * 0.12), 1000) }
  })
}

/** This year's trophy homes in a city: one grand estate, sometimes a palace, and in big cities now and then a vertical mansion. */
export function trophyHomes(s: GameState, rng: Rng, city: string): Property[] {
  const here = neighborhoods(city)
  const out: Property[] = []
  const estateSpots = here.filter((l) => ['countryside', 'mountains', 'suburbs', 'beach'].includes(l))
  if (estateSpots.length) out.push(generateHome(s, rng, rng.pick(estateSpots), 'estate', city))
  const palaceSpots = here.filter((l) => ['countryside', 'mountains', 'beach'].includes(l))
  if (palaceSpots.length && rng.chance(0.3)) out.push(generateHome(s, rng, rng.pick(palaceSpots), 'palace', city))
  if (here.includes('downtown') && CITIES[city]?.size === 'metro' && rng.chance(0.1)) out.push(generateHome(s, rng, 'downtown', 'sky_mansion', city))
  return out
}

/** Homes and land for sale in another city, to buy as an investment or a second home. */
export function awayListings(s: GameState, rng: Rng, city: string): Listing[] {
  const listings: Listing[] = []
  for (let i = 0; i < 8; i++) {
    const p = generateHome(s, rng, undefined, undefined, city)
    listings.push({ id: newId(s, 'list'), type: 'sale', property: p, price: round(p.value * (0.95 + rng.next() * 0.12), 1000) })
  }
  for (let i = 0; i < 4; i++) {
    const p = generateLand(s, rng, undefined, city)
    listings.push({ id: newId(s, 'list'), type: 'land', property: p, price: round(p.value * (0.9 + rng.next() * 0.2), 1000) })
  }
  for (const p of trophyHomes(s, rng, city)) listings.push({ id: newId(s, 'list'), type: 'sale', property: p, price: round(p.value * (0.95 + rng.next() * 0.15), 100_000) })
  listings.push(...penthouseListings(s, rng, city))
  return listings
}

export function browseCity(s: GameState, city: string): Outcome | null {
  if (!CITIES[city] || city === residenceOf(s).city || s.market.away?.city === city) return null
  const rng = worldRng(s, 1000 + CITY_IDS.indexOf(city))
  return { text: '', apply: (g) => void (g.market.away = { city, listings: awayListings(g, rng, city) }) }
}

/** Every listing you can buy from right now: your own city's and the one you're browsing. */
export const allListings = (s: GameState) => [...s.market.listings, ...(s.market.away?.listings ?? []), ...(s.market.deals ?? [])]

// ---------- Living arrangements ----------

const isAdult = (s: GameState) => s.character.age >= 18
const hasParents = (s: GameState) => people(s, 'mother', 'father').length > 0

/** Where you go when you lose your home: your parents, or a cheap studio. */
export function fallbackHome(s: GameState) {
  for (const p of s.properties) if (p.use === 'residence') p.use = 'vacant'
  if (hasParents(s)) {
    s.home = { kind: 'parents' }
    return
  }
  rentStarter(s)
}

/** A cheap studio in the town you live in. */
export function rentStarter(s: GameState) {
  const studio: Property = {
    id: 'rental-studio',
    address: '200 Main Street #4',
    kind: 'home',
    style: 'studio',
    location: neighborhoods(residenceOf(s).city).includes('small_town') ? 'small_town' : 'downtown',
    city: residenceOf(s).city,
    beds: 0,
    baths: 1,
    sqft: 450,
    acres: 0,
    units: 1,
    amenities: [],
    condition: 60,
    yearBuilt: 1985,
    value: 0,
    boughtFor: 0,
    use: 'residence',
    rentLevel: 'market',
    occupied: 0,
  }
  studio.value = appraise(studio, s.market.index)
  s.home = { kind: 'renting', rental: studio, rent: round(askingRent(studio), 120) }
}

export function homeName(s: GameState): string {
  if (s.home.kind === 'parents') return "Parents' house"
  const p = residence(s)
  return p ? `${propertyTitle(p)}, ${LOCATIONS[p.location].name}${p.city && CITIES[p.city] ? `, ${CITIES[p.city].name}` : ''}` : 'Home'
}

/** Happiness from where you live, each year. */
export function homeComfort(s: GameState): number {
  if (s.home.kind === 'parents') return s.character.age >= 26 ? -2 : 0
  const p = residence(s)
  if (!p) return 0
  const style = STYLES[p.style ?? 'ranch']
  const amenities = p.amenities.reduce((sum, a) => sum + AMENITIES[a].comfort, 0)
  let c = style.comfort / 2 + Math.min(3, amenities / 2) + LOCATIONS[p.location].comfort / 2
  if (p.condition < 40) c -= 2
  // Kids and a partner need bedrooms.
  const household = 1 + people(s, 'spouse').length + people(s, 'child').filter((k) => k.age < 18).length
  if (Math.max(1, p.beds) < household - 1) c -= 2
  return Math.round(c)
}

// ---------- Loans ----------

/** Yearly income a bank counts when you borrow. */
/** Income a bank can see on last year's tax return, beyond your job, pension and rents (counted live above). */
const DOCUMENTED = [
  'Sports contracts and sponsors',
  'Music and acting',
  'Salary from your companies',
  'Payouts from your companies',
  'Bonus',
  'Partner profit share',
  'Dividends',
  'Private equity fund payouts',
  'Dynasty and charitable trust payouts',
  'Government salary',
  'Military pay',
  'Social Security',
  'Side hustles',
  'Running a company you sold',
  'Winnings from athletes you back',
]

export function bankIncome(s: GameState): number {
  const spouse = people(s, 'spouse')[0]
  const rents = s.properties.filter((p) => p.use === 'rental').reduce((sum, p) => sum + p.occupied * askingRent(p) * 0.75, 0)
  // Lenders average variable pay over the last two years on record.
  const years = (s.books ?? []).slice(-2)
  const other = years.length ? years.reduce((sum, y) => sum + DOCUMENTED.reduce((a, k) => a + Math.max(0, y.lines[k] ?? 0), 0), 0) / years.length : 0
  return (s.job?.salary ?? 0) + (spouse?.income ?? 0) + s.pension + rents + other
}

const yearlyDebtPayments = (s: GameState) => s.loans.reduce((sum, l) => sum + l.payment, 0)
export const recentlyBankrupt = (s: GameState) => s.flags.bankrupt !== undefined && s.character.age - Number(s.flags.bankrupt) < 7

/** The terms a bank offers today: new loans follow the central bank's rate. */
export function loanTerms(p: Property, s?: GameState) {
  const base = p.kind === 'home' ? HOME_LOAN : COMMERCIAL_LOAN
  return s ? { ...base, rate: rateNow(s, base.rate) } : base
}
/** A loan's usual rate moved by where rates are today. */
export const rateNow = (s: GameState, base: number) => Math.round(Math.max(0.02, base + loanShift(s)) * 10000) / 10000

/** Why a bank would turn down this loan, or null if it's approved. */
export function loanProblem(s: GameState, principal: number, rate: number, years: number): string | null {
  if (recentlyBankrupt(s)) return 'Recent bankruptcy'
  if (s.character.age >= 18 && creditOf(s).score < MIN_SCORE) return 'Credit score too low'
  const payment = annuityPayment(principal, rate, years)
  if (yearlyDebtPayments(s) + payment > bankIncome(s) * 0.43) return 'Income too low for the payments'
  return null
}

function addLoan(s: GameState, kind: 'mortgage' | 'construction' | 'equity', propertyId: string, principal: number, rate: number, years: number) {
  s.loans.push({
    id: newId(s, 'loan'),
    kind,
    propertyId,
    balance: principal,
    // Your credit score moves the rate up or down.
    rate: Math.max(0.01, rate + creditPremium(s)),
    payment: kind === 'construction' ? 0 : annuityPayment(principal, rate, years),
  })
}

/** What refinancing a loan at today's rates would look like, or null when it doesn't pay. */
export function refiOffer(s: GameState, loanId: string): { rate: number; payment: number; fee: number; years: number } | null {
  const l = s.loans.find((x) => x.id === loanId)
  if (!l || !l.propertyId || (l.kind !== 'mortgage' && l.kind !== 'equity') || l.balance < 10_000) return null
  const p = s.properties.find((x) => x.id === l.propertyId)
  if (!p) return null
  const base = l.kind === 'equity' ? EQUITY_LOAN : loanTerms(p)
  const rate = Math.max(0.01, rateNow(s, base.rate) + creditPremium(s))
  // Worth it only when it saves at least three quarters of a point.
  if (rate > l.rate - 0.0075) return null
  return { rate, payment: annuityPayment(l.balance, rate, base.years), fee: Math.round(l.balance * 0.01), years: base.years }
}

export function refinance(s: GameState, loanId: string): Outcome | null {
  const o = refiOffer(s, loanId)
  if (!o || s.money < o.fee) return null
  // The payment goes down, so only your credit matters.
  const why = recentlyBankrupt(s) ? 'Recent bankruptcy' : s.character.age >= 18 && creditOf(s).score < MIN_SCORE ? 'Credit score too low' : null
  if (why) return { text: `The bank turned down the refinance: ${why.toLowerCase()}.`, tone: 'bad' }
  const l = s.loans.find((x) => x.id === loanId)!
  const old = l.rate
  return {
    text: `You refinanced from ${(old * 100).toFixed(2)}% to ${(o.rate * 100).toFixed(2)}%. Closing costs were ${fmtMoney(o.fee)}; the new payment is ${fmtMoney(o.payment / 12)} a month.`,
    tone: 'good',
    money: -o.fee,
    apply: (st) => {
      const x = st.loans.find((y) => y.id === loanId)
      if (!x) return
      x.rate = o.rate
      x.payment = o.payment
    },
  }
}

// ---------- Actions ----------

export function rentPlace(s: GameState, listingId: string): Outcome | null {
  const l = s.market.listings.find((x) => x.id === listingId && x.type === 'rent')
  if (!l || !isAdult(s) || s.money < l.price / 12) return null
  const p = l.property
  return {
    text: `You moved into a ${p.beds ? `${p.beds}-bed ` : ''}${propertyTitle(p).toLowerCase()} at ${p.address} (${LOCATIONS[p.location].name}) for ${fmtMoney(l.price / 12)} a month.`,
    tone: 'good',
    stats: { happiness: 3 },
    money: -Math.round(l.price / 12),
    apply: (st) => {
      for (const q of st.properties) if (q.use === 'residence') q.use = 'vacant'
      st.home = { kind: 'renting', rental: { ...p, use: 'residence' }, rent: l.price }
      st.market.listings = st.market.listings.filter((x) => x.id !== listingId)
    },
  }
}

/** Can the player buy this listing, and how? Returns the reason it's blocked, if any. */
export function purchaseProblem(s: GameState, l: Listing, financing: 'cash' | 'loan'): string | null {
  if (!isAdult(s)) return 'Must be 18+'
  if (financing === 'cash') return s.money >= l.price ? null : 'Not enough cash'
  const terms = loanTerms(l.property, s)
  const down = Math.round(l.price * terms.down)
  if (s.money < down) return `Need ${fmtMoney(down)} down`
  return loanProblem(s, l.price - down, terms.rate, terms.years)
}

export function buyProperty(s: GameState, listingId: string, financing: 'cash' | 'loan'): Outcome | null {
  const l = allListings(s).find((x) => x.id === listingId && x.type !== 'rent')
  if (!l || purchaseProblem(s, l, financing)) return null
  const p = l.property
  const terms = loanTerms(p, s)
  const down = financing === 'cash' ? l.price : Math.round(l.price * terms.down)
  const where = `${p.address} in ${LOCATIONS[p.location].name}${p.city && CITIES[p.city] ? `, ${CITIES[p.city].label}` : ''}`
  const here = !p.city || p.city === residenceOf(s).city
  const moveIn = p.kind === 'home' && s.home.kind !== 'owned' && here
  return {
    text:
      p.kind === 'land'
        ? `You bought ${propertyTitle(p)} at ${where} for ${fmtMoney(l.price)}.`
        : `You bought ${aOrAn(propertyTitle(p).toLowerCase())} at ${where} for ${fmtMoney(l.price)}${moveIn ? ' and moved in' : ''}.`,
    tone: 'good',
    stats: { happiness: moveIn ? 10 : 4 },
    money: -down,
    apply: (st) => {
      const owned: Property = { ...p, boughtFor: l.price, use: moveIn ? 'residence' : 'vacant' }
      st.properties.push(owned)
      if (down < l.price) addLoan(st, 'mortgage', owned.id, l.price - down, terms.rate, terms.years)
      if (moveIn) st.home = { kind: 'owned', propertyId: owned.id }
      st.market.listings = st.market.listings.filter((x) => x.id !== listingId)
      if (st.market.away) st.market.away.listings = st.market.away.listings.filter((x) => x.id !== listingId)
      if (st.market.deals) st.market.deals = st.market.deals.filter((x) => x.id !== listingId)
    },
  }
}

function owned(s: GameState, id: string) {
  return s.properties.find((p) => p.id === id)
}

/** Sells a property (removing it and its loans) without logging. Returns the cash it frees up. */
function liquidate(s: GameState, p: Property, forced = false): number {
  const net = Math.round(p.value * (1 - saleFee(s, p)))
  // Your own real estate firm handles the sale and earns the commission.
  bookJob(s, 'real_estate_firm', p.value * sellFee(s), `Selling ${p.label ?? p.address}`)
  const proceeds = Math.round(net * myShare(p)) - propertyLoans(s, p.id).reduce((sum, l) => sum + l.balance, 0)
  if (p.partner) {
    // Partners remember whether you made them money.
    const theirs = net * p.partner.share
    changeInvestorRep(s, forced ? -25 : theirs >= p.partner.invested * 1.1 ? 10 : theirs >= p.partner.invested ? 3 : -15)
  }
  s.loans = s.loans.filter((l) => l.propertyId !== p.id)
  s.properties = s.properties.filter((q) => q.id !== p.id)
  if (s.home.kind === 'owned' && s.home.propertyId === p.id) fallbackHome(s)
  s.money += proceeds
  return proceeds
}

export function sellProperty(s: GameState, id: string): Outcome | null {
  const p = owned(s, id)
  if (!p || p.use === 'construction') return null
  const gain = p.value - p.boughtFor
  return {
    text: `You sold ${p.address} for ${fmtMoney(p.value)}${p.partner ? ` and split it with ${p.partner.name}` : ''}${gain > 0 ? `, a ${fmtMoney(gain)} gain on what you paid` : gain < 0 ? `, ${fmtMoney(-gain)} less than you paid` : ''}.`,
    tone: gain >= 0 ? 'good' : 'bad',
    // The home you live in gets the first $250k of gains tax-free.
    capitalGain: Math.round(gain * myShare(p)) - (p.use === 'residence' ? 250_000 : 0),
    apply: (st) => {
      const wasHome = st.home.kind === 'owned' && st.home.propertyId === id
      liquidate(st, owned(st, id)!)
      if (wasHome) addLog(st, st.home.kind === 'parents' ? 'You moved back in with your parents for now.' : 'You moved into a cheap studio for now.', 'neutral')
    },
  }
}

export function moveIn(s: GameState, id: string): Outcome | null {
  const p = owned(s, id)
  if (!p || p.kind !== 'home' || p.use === 'construction' || p.use === 'residence' || !isAdult(s)) return null
  // A home in another city means moving there first.
  if (p.city && p.city !== residenceOf(s).city) return null
  return {
    text: `You moved into your ${propertyTitle(p).toLowerCase()} at ${p.address}.${p.use === 'rental' && p.occupied ? ' Your tenants had to find a new place.' : ''}`,
    tone: 'good',
    stats: { happiness: 4 },
    apply: (st) => {
      // The old main home stays yours as a vacation home.
      for (const q of st.properties) if (q.use === 'residence') Object.assign(q, { use: 'vacant', vacation: q.kind === 'home' ? true : undefined })
      const q = owned(st, id)!
      q.use = 'residence'
      q.vacation = undefined
      q.occupied = 0
      st.home = { kind: 'owned', propertyId: id }
    },
  }
}

export function moveToParents(s: GameState): Outcome | null {
  if (s.home.kind === 'parents' || !hasParents(s)) return null
  // Your parents still live in your hometown.
  const r = residenceOf(s)
  const away = r.city !== r.born
  return {
    text: away ? `You moved back home to ${CITIES[r.born].name} to live with your parents.` : 'You moved back in with your parents.',
    tone: 'neutral',
    stats: { happiness: -4 },
    apply: (st) => {
      for (const q of st.properties) if (q.use === 'residence') q.use = 'vacant'
      st.home = { kind: 'parents' }
      if (away && st.place && CITIES[st.place.born]) {
        const home = CITIES[st.place.born]
        st.place.city = home.id
        st.place.since = st.character.age
        st.place.countrySince[home.country] ??= st.character.age
        st.job = null
      }
    },
  }
}

export function rentOut(s: GameState, id: string): Outcome | null {
  const p = owned(s, id)
  if (!p || p.kind === 'land' || p.use === 'rental' || p.use === 'construction' || p.use === 'residence') return null
  return {
    text: `You listed ${p.address} for rent at ${fmtMoney(askingRent(p) / 12)} a month${p.units > 1 ? ' per unit' : ''}.`,
    tone: 'neutral',
    apply: (st) => {
      const q = owned(st, id)!
      q.use = 'rental'
      q.vacation = undefined
    },
  }
}

/** Use an empty home of yours for holidays, or stop. */
export function setVacationHome(s: GameState, id: string, on: boolean): Outcome | null {
  const p = owned(s, id)
  if (!p || p.kind !== 'home' || p.use !== 'vacant' || !!p.vacation === on || !isAdult(s)) return null
  return {
    text: on ? `${p.address} is now one of your vacation homes.` : `You stopped using ${p.address} as a vacation home. It sits empty.`,
    tone: 'neutral',
    apply: (st) => void (owned(st, id)!.vacation = on || undefined),
  }
}

/** Vacation homes in great spots make you happier, up to a point. Each one costs a little more to keep staffed and ready. */
export const VACATION_CAP = 4
export function vacationJoy(s: GameState): number {
  const homes = s.properties.filter((p) => p.vacation && p.use === 'vacant' && p.kind === 'home')
  const joy = homes.reduce((sum, p) => sum + (LOCATIONS[p.location].comfort >= 2 ? 2 : 1) + (STYLES[p.style ?? 'ranch'].comfort >= 6 ? 1 : 0), 0)
  return Math.min(VACATION_CAP, joy)
}
export const vacationCost = (p: Property) => (p.vacation && p.use === 'vacant' ? Math.round(p.value * 0.005) : 0)

export function stopRenting(s: GameState, id: string): Outcome | null {
  const p = owned(s, id)
  if (!p || p.use !== 'rental') return null
  return {
    text: `You stopped renting out ${p.address}.`,
    tone: 'neutral',
    apply: (st) => {
      const q = owned(st, id)!
      q.use = 'vacant'
      q.occupied = 0
    },
  }
}

export function setRent(s: GameState, id: string, level: RentLevel): Outcome | null {
  const p = owned(s, id)
  if (!p || p.kind === 'land' || p.rentLevel === level || rentLevelProblem(p, level)) return null
  return {
    text: `You set the rent at ${p.address} ${level === 'market' ? 'to market rate' : level === 'low' ? 'below market to fill units' : 'above market'}.`,
    tone: 'neutral',
    apply: (st) => void (owned(st, id)!.rentLevel = level),
  }
}

export function renovationCost(p: Property): number {
  return Math.max(5_000, round(p.sqft * 70 * ((100 - p.condition) / 100), 500))
}

export function renovate(s: GameState, id: string): Outcome | null {
  const p = owned(s, id)
  if (!p || p.kind === 'land' || p.use === 'construction' || p.condition >= 95) return null
  const cost = renovationCost(p)
  if (s.money < cost) return null
  return {
    text: `You renovated ${p.address} for ${fmtMoney(cost)}. It looks brand new.`,
    tone: 'good',
    stats: { happiness: p.use === 'residence' ? 5 : 1 },
    money: -cost,
    apply: (st) => {
      const q = owned(st, id)!
      q.value = Math.round((q.value * conditionFactor(100)) / conditionFactor(q.condition))
      q.condition = 100
    },
  }
}

export function canAddAmenity(p: Property, a: AmenityId): boolean {
  const def = AMENITIES[a]
  if (p.kind !== 'home' || p.use === 'construction' || def.cost === undefined || p.amenities.includes(a)) return false
  return !STYLES[p.style ?? 'ranch'].apartment || !!def.apartmentOk
}

export function addAmenity(s: GameState, id: string, a: AmenityId): Outcome | null {
  const p = owned(s, id)
  const def = AMENITIES[a]
  if (!p || !canAddAmenity(p, a) || s.money < def.cost!) return null
  return {
    text: `You added ${aOrAn(def.name.toLowerCase())} to ${p.address}.`,
    tone: 'good',
    stats: { happiness: p.use === 'residence' ? def.comfort + 1 : 0 },
    money: -def.cost!,
    apply: (st) => {
      const q = owned(st, id)!
      q.amenities.push(a)
      q.value += Math.round((def.value * st.market.index) / 100)
    },
  }
}

export function borrowLimit(s: GameState, p: Property): number {
  return Math.max(0, round(p.value * myShare(p) * EQUITY_LOAN.ltv - propertyLoans(s, p.id).reduce((sum, l) => sum + l.balance, 0), 1000))
}

export function borrowAgainst(s: GameState, id: string): Outcome | null {
  const p = owned(s, id)
  if (!p || p.use === 'construction') return null
  const amount = borrowLimit(s, p)
  if (amount < 10_000 || loanProblem(s, amount, rateNow(s, EQUITY_LOAN.rate), EQUITY_LOAN.years)) return null
  return {
    text: `You took out a ${fmtMoney(amount)} loan against ${p.address}.`,
    tone: 'neutral',
    money: amount,
    apply: (st) => addLoan(st, 'equity', id, amount, rateNow(st, EQUITY_LOAN.rate), EQUITY_LOAN.years),
  }
}

/** Building cost for a project on this land. */
export function projectCost(p: Property, project: ProjectId, index: number, ownBuilder = false): number {
  const loc = LOCATIONS[p.location]
  const finished = completedBuilding(p, project, index)
  // Builders charge most of what a new building is worth, and pricey areas cost more to build in,
  // so the profit is thin downtown and fatter in cheap towns.
  // Luxury finishes cost more, but not as much more as the rent they bring in.
  const finish = finished.grade === 'luxury' ? 1.12 : 1
  // Labor and permits cost more in pricey cities too, though far less than land does.
  return round((buildingWorth(finished) / finish) * (index / 100) * 0.82 * Math.sqrt(loc.buildCost) * Math.sqrt(priceFactor(p.city)) * (ownBuilder ? 0.85 : 1), 10_000)
}

/** What an investor wants for funding 75% of a build: more if your track record is poor. */
export function investorTerms(s: GameState) {
  const rep = investorRep(s)
  return { covers: 0.75, share: Math.round(Math.min(0.7, Math.max(0.3, 0.55 - (rep - 50) / 250)) * 100) / 100, available: rep >= 20 }
}
export const JOINT_VENTURE = { covers: 1, share: 0.5 }
export const PRE_LEASE_LOAN_SHARE = 0.9

/** How much of the build cost you must pay yourself. */
export function ownCost(p: Property, cost: number, financing: DevFinancing, s: GameState): number {
  if (financing === 'cash') return cost
  if (financing === 'loan') return Math.round(cost * (1 - (p.preLeased ? PRE_LEASE_LOAN_SHARE : CONSTRUCTION_LOAN.share)))
  if (financing === 'investor') return Math.round(cost * (1 - investorTerms(s).covers))
  return 0
}

export function preLeaseCost(p: Property, project: ProjectId, index: number) {
  return round(projectCost(p, project, index) * 0.01 + 5_000, 1000)
}

/** Signs tenants before building. Only income properties have tenants to sign. */
export function preLease(s: GameState, rng: Rng, id: string, project: ProjectId): Outcome | null {
  const p = owned(s, id)
  const def = PROJECTS[project]
  if (!p || p.kind !== 'land' || p.build || p.campus || p.preLeased || def.kind === 'home') return null
  const cost = preLeaseCost(p, project, s.market.index)
  if (s.money < cost) return null
  const ok = rng.chance(Math.min(0.9, 0.55 * LOCATIONS[p.location].demand + 0.1))
  return ok
    ? {
        text: `Your broker signed tenants for a future ${def.name.toLowerCase()} at ${p.address}. Banks will now lend 90% to build it.`,
        tone: 'good',
        money: -cost,
        apply: (st) => void (owned(st, id)!.preLeased = true),
      }
    : { text: `Your broker couldn't find tenants willing to sign before the ${def.name.toLowerCase()} exists.`, tone: 'bad', money: -cost }
}

/** Build cost for you, with your own construction company's discount. */
export const myProjectCost = (s: GameState, p: Property, project: ProjectId) => projectCost(p, project, s.market.index, builderCut(s) < 1)

export const placesText = (def: ProjectDef) =>
  def
    .places!.map((l) => LOCATIONS[l].name.toLowerCase())
    .join(', ')
    .replace(/, ([^,]*)$/, ' or $1')

export function projectProblem(s: GameState, p: Property, project: ProjectId, financing: DevFinancing): string | null {
  const def = PROJECTS[project]
  if (p.kind !== 'land' || p.build || p.campus) return 'Not buildable'
  if (p.zoning !== def.zoning) return `Needs ${def.zoning} zoning`
  if (p.acres < def.minAcres) return `Needs ${def.minAcres}+ acres`
  if (def.places && !def.places.includes(p.location)) return `Only ${placesText(def)}`
  if ((financing === 'investor' || financing === 'joint_venture') && p.partner) return 'Already has a partner'
  if (financing === 'investor' && !investorTerms(s).available) return 'No investor trusts you right now'
  if (financing === 'joint_venture' && myProjectCost(s, p, project) < 500_000) return 'Too small for a developer'
  const cost = myProjectCost(s, p, project)
  const own = ownCost(p, cost, financing, s)
  if (financing === 'cash') return s.money >= cost ? null : 'Not enough cash'
  if (s.money < own) return `Need ${fmtMoney(own)} cash`
  if (financing === 'loan') return loanProblem(s, cost - own, rateNow(s, CONSTRUCTION_LOAN.rate), CONSTRUCTION_LOAN.years)
  return null
}

const BACKERS = ['Harborview Capital', 'Granite Peak Partners', 'Westlake Holdings', 'Silverline Investments', 'Oakmont Equity']
const DEVELOPERS = ['Keystone Development', 'Meridian Builders Group', 'Cornerstone Properties', 'Titan Realty Partners']

export function develop(s: GameState, rng: Rng, id: string, project: ProjectId, financing: DevFinancing): Outcome | null {
  const p = owned(s, id)
  if (!p || projectProblem(s, p, project, financing)) return null
  const def = PROJECTS[project]
  const cost = myProjectCost(s, p, project)
  const own = ownCost(p, cost, financing, s)
  const partner =
    financing === 'investor'
      ? { name: rng.pick(BACKERS), kind: 'investor' as const, share: investorTerms(s).share, invested: cost - own }
      : financing === 'joint_venture'
        ? { name: rng.pick(DEVELOPERS), kind: 'joint_venture' as const, share: JOINT_VENTURE.share, invested: cost }
        : undefined
  const how = partner ? ` ${partner.name} is putting in ${fmtMoney(partner.invested)} for ${Math.round(partner.share * 100)}% of the finished property.` : ''
  return {
    text: `You broke ground on ${aOrAn(def.name.toLowerCase())} at ${p.address}${siteFor(p, project) !== p ? `, using ${def.minAcres} of its ${p.acres} acres` : ''}. It will cost ${fmtMoney(cost)} and take about ${def.years} year${def.years > 1 ? 's' : ''}.${how}`,
    tone: 'good',
    stats: { happiness: 5 },
    money: -own,
    apply: (st) => {
      bookJob(st, 'construction', cost, `${def.name} at ${p.address}`, def.years)
      const lot = owned(st, id)!
      // On a big lot the project takes its own parcel; the rest stays land for the next phase.
      const site = siteFor(lot, project)
      let q = lot
      if (site !== lot) {
        const phase = st.properties.filter((x) => x.address.startsWith(`${lot.address}, Phase `)).length + 1
        q = { ...site, id: newId(st, 'prop'), address: `${lot.address}, Phase ${phase}` }
        st.properties.push(q)
        lot.acres = Math.round((lot.acres - site.acres) * 100) / 100
        lot.value -= site.value
        lot.boughtFor -= site.boughtFor
        lot.preLeased = undefined
      }
      q.use = 'construction'
      q.build = { project, yearsLeft: def.years, cost }
      if (partner) q.partner = partner
      if (financing === 'loan') addLoan(st, 'construction', q.id, cost - own, rateNow(st, CONSTRUCTION_LOAN.rate), CONSTRUCTION_LOAN.years)
    },
  }
}

/** Buys your investor or JV partner out of a property at a small premium. */
export const partnerBuyoutPrice = (p: Property) => Math.round((p.value * (p.partner?.share ?? 0) * 1.05) / 1000) * 1000

export function buyOutPartner(s: GameState, id: string): Outcome | null {
  const p = owned(s, id)
  if (!p?.partner || p.build) return null
  const price = partnerBuyoutPrice(p)
  if (s.money < price) return null
  return {
    text: `You bought ${p.partner.name} out of ${p.address} for ${fmtMoney(price)}. It's all yours now.`,
    tone: 'good',
    money: -price,
    apply: (st) => {
      const q = owned(st, id)!
      changeInvestorRep(st, price >= q.partner!.invested ? 8 : -5)
      q.partner = undefined
    },
  }
}

/** Smallest piece of land worth keeping when a lot is split up. */
export const MIN_PARCEL = 0.25

/**
 * The part of a lot a project uses. Big lots are built out in phases: each project takes the acres it
 * needs and the rest stays as land for the next one.
 */
export function siteFor(p: Property, project: ProjectId): Property {
  const need = PROJECTS[project].minAcres
  if (p.kind !== 'land' || p.acres - need < MIN_PARCEL - 1e-9) return p
  const share = need / p.acres
  return { ...p, acres: need, value: Math.round(p.value * share), boughtFor: Math.round(p.boughtFor * share) }
}

/** Acres a finished building actually uses, from the project that built it. */
function footprint(p: Property): number | null {
  if (p.kind === 'land' || p.build) return null
  const def = Object.values(PROJECTS).find((d) => (d.home ? p.kind === 'home' && p.style === d.home.style && p.sqft === d.home.sqft : p.label === d.name))
  return def ? def.minAcres : null
}

export const SURVEY_COST = 5_000

/** Unused acres around a building that could be split off as a new lot. */
export function spareAcres(p: Property): number {
  const need = footprint(p)
  if (need === null || p.partner) return 0
  const spare = Math.round((p.acres - need) * 100) / 100
  return spare >= MIN_PARCEL ? spare : 0
}

/** Splits the unused land around a building into its own lot, ready to develop or sell. */
export function splitLand(s: GameState, id: string): Outcome | null {
  const p = owned(s, id)
  const spare = p ? spareAcres(p) : 0
  if (!p || !spare || s.money < SURVEY_COST) return null
  return {
    text: `A surveyor split ${spare} unused acre${spare === 1 ? '' : 's'} off ${p.address} into a new lot (${fmtMoney(SURVEY_COST)}).`,
    tone: 'good',
    money: -SURVEY_COST,
    apply: (st) => {
      const q = owned(st, id)!
      const before = q.value
      const lot: Property = {
        ...q,
        id: newId(st, 'prop'),
        address: `${q.address}, Lot ${st.properties.filter((x) => x.address.startsWith(`${q.address}, Lot `)).length + 1}`,
        kind: 'land',
        label: undefined,
        style: undefined,
        beds: 0,
        baths: 0,
        sqft: 0,
        units: 0,
        amenities: [],
        condition: 0,
        yearBuilt: 0,
        use: 'vacant',
        occupied: 0,
        acres: spare,
        preLeased: undefined,
      }
      lot.value = appraise(lot, st.market.index)
      q.acres = Math.round((q.acres - spare) * 100) / 100
      q.value = Math.max(1000, before - lot.value)
      const share = lot.value / Math.max(1, before)
      lot.boughtFor = Math.round(q.boughtFor * share)
      q.boughtFor -= lot.boughtFor
      st.properties.push(lot)
    },
  }
}

/**
 * Pay crews overtime, a second shift and an expediter for the permits. With two or more years left
 * it takes a year off; in the last year it makes sure nothing holds it up.
 */
export function rushCost(p: Property): number {
  if (!p.build) return 0
  return round(p.build.cost * (p.build.yearsLeft >= 2 ? 0.25 : 0.08), 1000)
}

export function rushBuild(s: GameState, id: string): Outcome | null {
  const p = owned(s, id)
  if (!p?.build || p.build.rushed) return null
  const cost = rushCost(p)
  if (s.money < cost) return null
  const cut = p.build.yearsLeft >= 2
  const name = PROJECTS[p.build.project].name.toLowerCase()
  return {
    text: cut
      ? `You paid ${fmtMoney(cost)} for overtime and a second shift at ${p.address}. The ${name} will be done a year sooner.`
      : `You paid ${fmtMoney(cost)} to push the ${name} at ${p.address} over the line. Nothing will hold it up this year.`,
    tone: 'good',
    money: -cost,
    apply: (st) => {
      const q = owned(st, id)!
      if (cut) q.build!.yearsLeft -= 1
      q.build!.rushed = true
      q.build!.cost += cost
    },
  }
}

// ---------- Metrics ----------

/** Why land costs what it does: the neighborhood's price per acre for its zoning, the city, and the market. */
export function landBreakdown(p: Property, index: number) {
  const loc = LOCATIONS[p.location]
  const zoning = p.zoning ?? 'residential'
  const city = landFactor(p.city, p.location)
  const market = index / 100
  const perAcre = loc.land[zoning] * city * market
  return { neighborhood: loc.name, zoning, base: loc.land[zoning], residential: loc.land.residential, commercial: loc.land.commercial, city, market, perAcre, total: perAcre * p.acres }
}

/** Rent you collected on a rental this year, your share. */
export const rentCollected = (p: Property) => p.occupied * askingRent(p) * myShare(p) * (1 - (p.emptyMonths ?? 0) / 12)

/** A rental's expected year at its rent level: rent if full, after empty units, after the manager and upkeep. */
export function rentalMetrics(p: Property) {
  // Suites you use yourself earn nothing.
  const units = Math.max(0, p.units - (p.selfUse ?? 0))
  const perUnit = askingRent(p)
  const fill = occupancyChance(p)
  const full = perUnit * units
  const expected = full * fill
  const manager = expected * managerShare(p)
  const operating = expected * operatingShare(p)
  const costs = upkeep(p)
  const noi = expected - manager - operating - costs
  return { perUnit, units, fill, full, expected, manager, operating, upkeep: costs, noi, capRate: p.value > 0 ? noi / p.value : 0 }
}

/** The numbers for building a project on this lot: per building, and for as many as fit. */
export function projectPlan(s: GameState, p: Property, project: ProjectId) {
  const def = PROJECTS[project]
  const site = siteFor(p, project)
  const done = completedBuilding(p, project, s.market.index)
  const cost = myProjectCost(s, p, project)
  const rent = def.kind === 'home' ? null : rentalMetrics({ ...done, use: 'rental' })
  return {
    fit: Math.max(1, phasesFit(p, project)),
    cost,
    landValue: site.value,
    value: done.value,
    /** What you'd make selling it the day it's finished, before fees. */
    gain: done.value - cost - site.value,
    rent,
    yieldOnCost: rent ? rent.noi / cost : 0,
    payback: rent && rent.noi > 0 ? cost / rent.noi : null,
  }
}

/** How many of a project fit on this lot, one after another. */
export const phasesFit = (p: Property, project: ProjectId) => Math.max(0, Math.floor((p.acres + 1e-9) / PROJECTS[project].minAcres))

/** What a finished project looks like (used for previews and on completion). */
export function completedBuilding(lot: Property, project: ProjectId, index: number): Property {
  const def = PROJECTS[project]
  const land = siteFor(lot, project)
  const b: Property = { ...land, kind: def.kind, units: def.units, condition: 100, zoning: land.zoning, amenities: [], use: 'vacant', occupied: 0, build: undefined }
  if (def.home) {
    b.style = def.home.style
    b.beds = def.home.beds
    b.baths = def.home.beds
    b.sqft = def.home.sqft
    b.amenities = [...def.home.amenities]
    b.label = undefined
  } else {
    b.style = undefined
    b.label = def.name
    b.beds = def.kind === 'multifamily' ? 2 * def.units : 0
    b.baths = def.kind === 'multifamily' ? def.units : def.units
    b.sqft = def.units * (def.unitSqft ?? 1000)
    b.amenities = [...(def.perks ?? [])]
  }
  b.grade = def.grade
  b.value = appraise(b, index)
  return b
}

export function payOffLoan(s: GameState, loanId: string): Outcome | null {
  const loan = s.loans.find((l) => l.id === loanId)
  if (!loan || s.money < loan.balance) return null
  return {
    text: `You paid off your ${loan.kind === 'equity' ? 'home equity' : loan.kind} loan of ${fmtMoney(loan.balance)}.`,
    tone: 'good',
    stats: { happiness: 6 },
    money: -loan.balance,
    apply: (st) => void (st.loans = st.loans.filter((l) => l.id !== loanId)),
  }
}

// ---------- Yearly ----------

/** Moves the housing market, then ages, builds, and collects rent on every property. Returns money in and out. */
export function realEstateTick(s: GameState, rng: Rng): { income: number; expenses: number; operating: number } {
  const m = s.market
  // The housing market is the same for everyone, so it replays the same after an Age Down.
  const w = worldRng(s, WORLD.housing)
  // Prices drift up about 3% a year, slowing as they pull ahead of pay, so a family line a century on can still afford a studio.
  const drift = 0.03 - 0.025 * Math.log(Math.max(1, m.index) / 100)
  const phase = phaseOf(s)
  let change = drift + housingTilt(s) + (w.next() - 0.5) * 0.07
  const roll = w.next()
  // Real crashes are rare, about one a generation, and come with a recession; price spikes come in booms.
  if (roll < (phase === 'recession' ? 0.16 : 0.004)) {
    change = -(0.12 + w.next() * 0.12)
    if (s.properties.length || s.character.age >= 18) addLog(s, `The housing market crashed. Prices fell ${Math.round(-change * 100)}%.`, 'bad')
  } else if (roll > (phase === 'boom' ? 0.75 : 0.985)) {
    change = 0.1 + w.next() * 0.06
    if (s.properties.length || s.character.age >= 18) addLog(s, `The housing market is booming. Prices rose ${Math.round(change * 100)}%.`, 'good')
  }
  const forced = takeForcedMove(s, 'housingMove')
  if (forced !== null) {
    change = forced
    addLog(s, `[Sandbox] Home prices ${change >= 0 ? 'rose' : 'fell'} ${Math.round(Math.abs(change) * 100)}%, just as you ordered.`, change >= 0 ? 'good' : 'bad')
  }
  m.change = Math.round(change * 1000) / 1000
  m.index = Math.round(m.index * (1 + change) * 10) / 10

  let income = 0
  let expenses = 0
  /** Running rentals: managers, staff and utilities. Moves with how full they are. */
  let operating = 0
  for (const p of s.properties) {
    // Open towers run their own numbers in skyTick.
    if (p.sky?.stage === 'open') continue
    const loc = LOCATIONS[p.location]
    // Taxes and upkeep are billed on what the place was worth coming into the year, so they're known in advance.
    const bill = p.build ? Math.round(p.value * 0.006) : Math.round(upkeep(p) * myShare(p))
    p.value = Math.max(1000, Math.round(p.value * (1 + change + loc.trend + rentalMarket(p.city).growth + (rng.next() - 0.5) * 0.04)))

    if (p.build) {
      expenses += bill
      if (rng.chance(0.12)) {
        const extra = round(p.build.cost * (0.08 + rng.next() * 0.15), 1000)
        const loan = s.loans.find((l) => l.propertyId === p.id && l.kind === 'construction')
        if (loan) loan.balance += extra
        else expenses += extra
        p.build.cost += extra
        addLog(s, `Construction at ${p.address} ran ${fmtMoney(extra)} over budget.`, 'bad')
      }
      const rushed = p.build.rushed
      p.build.rushed = undefined
      if (!rushed && rng.chance(0.1)) {
        addLog(s, `Permits held up construction at ${p.address} for another year.`, 'bad')
      } else {
        p.build.yearsLeft -= 1
      }
      if (p.build.yearsLeft <= 0) finishBuild(s, p)
      continue
    }

    if (p.kind !== 'land') {
      const before = conditionFactor(p.condition)
      // Upkeep covers most wear; buildings still age about a point a year.
      p.condition = clamp(p.condition - rng.int(0, 2))
      p.value = Math.round((p.value * conditionFactor(p.condition)) / before)
    }
    expenses += bill
    if (p.amenities.includes('solar') && p.use === 'residence') income += SOLAR_SAVINGS

    if (p.use === 'rental') {
      const chance = occupancyChance(p)
      let filled = 0
      for (const u of usesOf(p)) if (!s.businesses.some((b) => b.id === u.businessId)) setSuites(p, u.businessId, 0, u.office)
      const own = companySuites(p)
      for (let u = 0; u < p.units - (p.selfUse ?? 0) - own; u++) if (rng.chance(chance)) filled++
      // Your own company always pays its rent.
      filled += own
      p.occupied = filled
      // A house between tenants sits empty for a few months, not the whole year.
      p.emptyMonths = undefined
      if (p.units === 1 && !filled) {
        p.occupied = 1
        p.emptyMonths = rng.int(2, 7)
        addLog(s, `Your rental at ${p.address} sat empty for ${p.emptyMonths} months between tenants.`, 'bad')
      }
      const rent = rentCollected(p)
      income += Math.round(rent)
      // Property manager, staff and utilities. Your own management company runs held buildings at cost.
      operating += Math.round(rent * (managerShare(p) * (selfManaged(s, p) ? 1 - MGMT_SAVES : 1) + operatingShare(p)))
    } else {
      p.occupied = 0
      p.emptyMonths = undefined
    }
  }

  if (s.home.kind === 'renting') expenses += s.home.rent ?? 0
  expenses += llcFees(s)
  const towers = skyTick(s, rng)
  income += towers.income
  operating += towers.expenses
  liabilityTick(s, rng)
  return { income, expenses, operating }
}

function finishBuild(s: GameState, p: Property) {
  const project = p.build!.project
  const done = completedBuilding(p, project, s.market.index)
  const def = PROJECTS[project]
  Object.assign(p, done, { id: p.id, address: p.address, boughtFor: p.boughtFor + p.build!.cost, yearBuilt: BUILT_YEAR + s.character.age })
  p.build = undefined
  p.use = def.kind === 'home' ? 'vacant' : 'rental'
  // Pre-signed tenants move straight in.
  if (p.preLeased) p.occupied = p.units
  p.preLeased = undefined
  // The construction loan becomes a regular loan with payments.
  for (const l of s.loans) {
    if (l.propertyId === p.id && l.kind === 'construction') {
      l.kind = 'mortgage'
      l.payment = annuityPayment(l.balance, l.rate, CONSTRUCTION_LOAN.years)
    }
  }
  addLog(s, `Your ${def.name.toLowerCase()} at ${p.address} is finished! It's worth about ${fmtMoney(p.value)}.`, 'good')
  s.stats.happiness = clamp(s.stats.happiness + 8)
}

/** When debts get out of hand the bank takes properties, your own home last. Returns true if anything was taken. */
export function foreclose(s: GameState): boolean {
  let took = false
  const order = [...s.properties].sort((a, b) => Number(a.use === 'residence') - Number(b.use === 'residence'))
  for (const p of order) {
    if (s.money >= 0) break
    liquidate(s, p, true)
    addLog(s, `The bank foreclosed on ${p.address}.`, 'bad')
    took = true
  }
  return took
}

// ---------- Requesting land ----------

/** Most acres a broker can put together in one go in a small town, and a typical parcel, by neighborhood. Bigger, pricier cities allow far less: see landLimit. */
export const LAND_REQUEST: Record<LocationId, { max: number; typical: number }> = {
  downtown: { max: 25, typical: 1 },
  suburbs: { max: 400, typical: 5 },
  beach: { max: 120, typical: 2 },
  small_town: { max: 800, typical: 10 },
  mountains: { max: 5_000, typical: 25 },
  countryside: { max: 10_000, typical: 100 },
}
/** Big cities are built up: only a share of the small-town limit is ever for sale in one place. */
const CITY_SIZE_SHARE = { metro: 0.25, city: 0.6, town: 1 } as const

/** Most acres you can request in this part of this city. New York's downtown allows a couple of acres; a rural county, thousands. */
export function landLimit(city: string, location: LocationId): number {
  const c = CITIES[city]
  const share = c ? CITY_SIZE_SHARE[c.size] : 1
  // Expensive cities are the most built up.
  const crowding = Math.max(1, priceFactor(city)) ** 2
  const raw = (LAND_REQUEST[location].max * share) / crowding
  return raw >= 10 ? Math.round(raw / 5) * 5 : Math.max(MIN_PARCEL, Math.round(raw * 4) / 4)
}

export const LAND_BROKER_FEE = 0.03
/** Small requests are sometimes met by surplus land the city sells off at the going rate. */
export const CITY_SURPLUS = { chance: 0.15, maxAcres: 50 }

export interface LandQuote {
  perAcre: number
  /** Extra paid to get many owners to sell at once, as a share of the going rate. */
  premium: number
  fee: number
  total: number
  /** Share of the request that may fall through when owners hold out. */
  holdoutRisk: number
  problem: string | null
}

/**
 * What a broker would charge to assemble `acres` in a city. Big requests mean buying out many neighbors,
 * so the premium grows with size, and some owners may refuse to sell.
 */
export function landQuote(s: GameState, city: string, location: LocationId, acres: number, zoning: Zoning): LandQuote {
  const r = LAND_REQUEST[location]
  const perAcre = Math.round(LOCATIONS[location].land[zoning] * landFactor(city, location) * (s.market.index / 100))
  const premium = Math.min(1.5, 0.1 + 0.15 * Math.log2(1 + acres / r.typical))
  const price = perAcre * acres * (1 + premium)
  const fee = Math.round(price * LAND_BROKER_FEE)
  const total = Math.round(price + fee)
  const holdoutRisk = acres > r.typical * 2 ? Math.min(0.4, 0.05 * Math.log2(acres / r.typical)) : 0
  let problem: string | null = null
  if (s.character.age < 18) problem = 'Must be 18+.'
  else if (!CITIES[city] || !neighborhoods(city).includes(location)) problem = `${CITIES[city]?.name ?? 'That city'} has no ${LOCATIONS[location].name.toLowerCase()} land.`
  else if (!(acres >= MIN_PARCEL)) problem = `At least ${MIN_PARCEL} acres.`
  else if (acres > landLimit(city, location))
    problem = `There isn't that much open land. Brokers can put together at most ${landLimit(city, location).toLocaleString('en-US')} acre${landLimit(city, location) === 1 ? '' : 's'} in the ${LOCATIONS[location].name.toLowerCase()} of ${CITIES[city].name}.`
  else if (s.money < total) problem = `Needs ${fmtMoney(total)} in cash.`
  return { perAcre, premium, fee, total, holdoutRisk, problem }
}

/** Hire a land broker (or bid on city surplus land) to buy a parcel of the size you want. */
export function requestLand(s: GameState, rng: Rng, city: string, location: LocationId, acres: number, zoning: Zoning): Outcome | null {
  acres = Math.round(acres * 100) / 100
  const q = landQuote(s, city, location, acres, zoning)
  if (q.problem) return null
  const surplus = acres <= CITY_SURPLUS.maxAcres && rng.chance(CITY_SURPLUS.chance)
  // Some owners won't sell at any price.
  const got = surplus || !q.holdoutRisk || !rng.chance(0.5) ? acres : Math.max(MIN_PARCEL, Math.round(acres * (1 - rng.next() * q.holdoutRisk) * 100) / 100)
  const share = got / acres
  const cost = surplus ? Math.round(q.perAcre * got * (1 + LAND_BROKER_FEE)) : Math.round(q.total * share)
  const where = `${LOCATIONS[location].name.toLowerCase()} of ${CITIES[city].name}`
  return {
    text: surplus
      ? `${CITIES[city].name} was selling surplus land. You won the bid on ${got} acres in the ${where} for ${fmtMoney(cost)}, right at the going rate.`
      : got < acres
        ? `Your broker bought ${got} of the ${acres} acres you wanted in the ${where}. A few owners refused to sell at any price. You paid ${fmtMoney(cost)}.`
        : `Your broker quietly bought out the owners and put together ${got} acres in the ${where} for ${fmtMoney(cost)}.`,
    tone: 'good',
    money: -cost,
    apply: (g) => {
      const lot = blankProperty(g, rng, 'land', location, city)
      Object.assign(lot, { acres: got, zoning, condition: 0, yearBuilt: 0, boughtFor: cost })
      lot.value = appraise(lot, g.market.index)
      g.properties.push(lot)
    },
  }
}

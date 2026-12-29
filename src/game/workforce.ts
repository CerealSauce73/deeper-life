// Who works at a company and where: the head office, the stores or the field, regional offices,
// distribution centers, offices in other cities and labs. Everything adds up to the staff count.

import { staffCount } from './business'
import { coOffices } from './cobuild'
import { REGIONS, hasRegions, headquarters, hqStaff } from './hq'
import { CITIES } from './places'
import { OFFICE_SQFT, ownOffices, storesByZone, zoneName } from './sites'
import type { Business, BusinessType, GameState } from './types'

const SQFT_PER_PERSON = 180

/** What the people who do the work are called, by industry. */
const FRONTLINE: Partial<Record<BusinessType, string>> = {
  food_truck: 'Cooks and servers',
  coffee_shop: 'Baristas and store managers',
  restaurant: 'Cooks, servers and managers',
  bar: 'Bartenders, servers and security',
  retail_store: 'Store staff',
  salon: 'Stylists and front desk',
  gym: 'Trainers and front desk',
  franchise: 'Restaurant crews',
  construction: 'Crews on job sites',
  real_estate_firm: 'Agents and brokers',
  farm: 'Farmhands and drivers',
  trucking: 'Drivers and dock workers',
  car_dealership: 'Salespeople and mechanics',
  auto_shop: 'Technicians, fabricators and painters',
  hotel: 'Hotel staff',
  factory: 'Plant workers',
  tech_startup: 'Engineers, product, sales and support',
  film_studio: 'Production crews',
  record_label: 'A&R, studio and marketing staff',
  law_firm: 'Lawyers and paralegals',
  accounting_firm: 'Accountants and auditors',
  medical_clinic: 'Doctors, nurses and staff',
  hedge_fund: 'Investment and operations staff',
  private_equity: 'Deal teams and operating partners',
  bank: 'Bankers and branch staff',
  airline: 'Pilots, cabin crew and ground staff',
  pharma: 'Scientists, plant and sales staff',
  insurance: 'Underwriters, claims adjusters and agents',
  logistics: 'Drivers and warehouse crews',
  oil_gas: 'Field crews, engineers and geologists',
  game_studio: 'Programmers, artists and designers',
  automaker: 'Assembly line workers and engineers',
  telecom: 'Network technicians, store and care staff',
  cloud: 'Engineers, data center techs and sales',
  brewery: 'Brewers, packaging and taproom staff',
  defense: 'Engineers and production workers',
}

/** Where the frontline works when it isn't stores or offices. */
const FIELD: Partial<Record<BusinessType, string>> = {
  airline: 'Airports, hangars and crew bases',
  pharma: 'Manufacturing plants and trial sites',
  film_studio: 'Sets, sound stages and locations',
  bank: 'Branches and operations centers',
  record_label: 'Studios and local offices',
  logistics: 'Hubs, warehouses and delivery routes',
  oil_gas: 'Oil fields, rigs and pipelines',
  automaker: 'Assembly plants',
  telecom: 'Towers, fiber, stores and call centers',
  cloud: 'Data centers and network operations',
  brewery: 'Breweries and taprooms',
  defense: 'Secure plants and test ranges',
  insurance: 'Claims centers and agent offices',
}

/** Industries where nearly everyone sits at a desk, so offices hold the whole company. */
const DESK: BusinessType[] = ['tech_startup', 'hedge_fund', 'private_equity', 'law_firm', 'accounting_firm', 'real_estate_firm', 'game_studio', 'insurance']

const REGIONAL_STAFF = 60
const DC_STAFF = 350
const labStaff = (b: Business) => (b.type === 'pharma' ? 400 : 150)

export interface WorkRow {
  label: string
  people: number
  note?: string
}

export interface Workforce {
  total: number
  roles: WorkRow[]
  places: WorkRow[]
  /** For chains: locations and staff by state or country, biggest first. */
  regions: WorkRow[]
}

const count = (m: Record<string, number> | undefined) => Object.values(m ?? {}).reduce((a, n) => a + n, 0)
const cityName = (id: string) => CITIES[id]?.label ?? id

export function workforce(s: GameState, b: Business): Workforce {
  const total = staffCount(b)
  const corporate = Math.min(total, hqStaff(b))
  const regional = Math.min(total - corporate, count(b.sites?.regional) * REGIONAL_STAFF)
  const dc = Math.min(total - corporate - regional, count(b.sites?.dc) * DC_STAFF)
  const labs = Math.min(total - corporate - regional - dc, count(b.sites?.lab) * labStaff(b))
  const front = total - corporate - regional - dc - labs
  const frontLabel = FRONTLINE[b.type] ?? 'Staff'
  const roles: WorkRow[] = [
    { label: frontLabel, people: front },
    { label: 'Head office: executives, finance, HR, legal, marketing', people: corporate },
    { label: 'Regional managers', people: regional },
    { label: 'Warehouse and logistics', people: dc },
    { label: b.type === 'pharma' ? 'Research scientists' : 'R&D engineers', people: labs },
  ].filter((r) => r.people > 0)

  const h = headquarters(s, b)
  const places: WorkRow[] = []
  const regions: WorkRow[] = []
  const hqLabel = `Head office, ${cityName(h.city)}`
  if (hasRegions(b)) {
    // Chains: the frontline is in the stores, spread by where the stores are.
    places.push({ label: hqLabel, people: corporate, note: h.name })
    const zones = storesByZone(b)
    const stores = Math.max(1, b.locations)
    for (const [z, n] of Object.entries(zones).sort((a, c) => c[1] - a[1]))
      places.push({ label: `Locations in ${zoneName(z)}`, people: Math.round((front * n) / stores), note: `${n.toLocaleString('en-US')} locations` })
    for (const [key, n] of Object.entries(b.regions ?? {}).sort((a, c) => c[1] - a[1]))
      if (n > 0) regions.push({ label: REGIONS[key]?.name ?? key, people: Math.round((front * n) / stores), note: `${n.toLocaleString('en-US')} locations` })
  } else {
    // Everyone else: desks in the head office and other offices; the rest in the field or remote.
    const sites: { label: string; sqft: number; note?: string }[] = []
    for (const [city, n] of Object.entries(b.sites?.office ?? {})) if (n > 0) sites.push({ label: `Office, ${cityName(city)}`, sqft: n * OFFICE_SQFT, note: n > 1 ? `${n} offices` : undefined })
    for (const o of ownOffices(s, b)) sites.push({ label: `Office, ${cityName(o.city)}`, sqft: o.sqft, note: `in your ${o.property.label ?? o.property.address}` })
    for (const o of coOffices(b)) sites.push({ label: `${o.name}, ${cityName(o.city)}`, sqft: o.sqft, note: 'owned by the company' })
    const desk = DESK.includes(b.type) ? front : Math.round(front * 0.25)
    const spare = Math.max(0, h.sqft / SQFT_PER_PERSON - corporate)
    const room = spare + sites.reduce((a, x) => a + x.sqft / SQFT_PER_PERSON, 0)
    const seated = Math.min(desk, Math.round(room))
    const atHq = room ? Math.round((seated * spare) / room) : 0
    places.push({ label: hqLabel, people: corporate + atHq, note: h.name })
    let placed = atHq
    for (const x of sites) {
      const n = Math.round((seated * x.sqft) / SQFT_PER_PERSON / Math.max(1, room))
      places.push({ label: x.label, people: n, note: x.note })
      placed += n
    }
    if (labs) places.push({ label: b.type === 'pharma' ? 'Research labs' : 'R&D labs', people: labs, note: `${count(b.sites?.lab)} labs` })
    const field = front - placed
    if (field > 0) places.push({ label: DESK.includes(b.type) ? 'Remote, coworking and small offices' : (FIELD[b.type] ?? 'At customer sites and in the field'), people: field })
  }
  if (regional) places.push({ label: 'Regional offices', people: regional, note: `${count(b.sites?.regional)} offices` })
  if (dc) places.push({ label: 'Distribution centers', people: dc, note: `${count(b.sites?.dc)} centers` })
  if (hasRegions(b) && labs) places.push({ label: 'Labs', people: labs })
  return { total, roles, places: places.filter((p) => p.people > 0), regions }
}

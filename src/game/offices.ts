import { CITIES, cityOf, priceFactor } from './places'
import { LOCATIONS, myShare, propertyTitle, streetAddress } from './realestate'
import type { Rng } from './rng'
import { anchorFloors, floorSqft } from './skyscraper'
import type { GameState, LocationId, OfficeGrade, OfficeId, OfficeLease, Outcome, Property } from './types'
import { addLog, fmtMoney } from './util'
import { companySuites } from './tenancy'

/** Starter workplaces that need no lease. */
export const OFFICES: Record<OfficeId, { name: string; blurb: string; setup: number; rent: number; relief: number; prestige: number }> = {
  home: { name: 'Home office', blurb: 'A desk in the spare room.', setup: 5_000, rent: 0, relief: 1, prestige: 0 },
  coworking: { name: 'Coworking desk', blurb: 'Coffee, Wi-Fi and other founders.', setup: 0, rent: 6_000, relief: 2, prestige: 1 },
}

export const OFFICE_GRADES: Record<OfficeGrade, { name: string; blurb: string; rent: number; prestige: number; places: LocationId[] }> = {
  class_b: { name: 'Class B', blurb: 'An older building with plain lobbies. Cheap and fine.', rent: 0.7, prestige: 1, places: ['downtown', 'suburbs', 'beach', 'mountains', 'small_town'] },
  class_a: { name: 'Class A', blurb: 'A modern building with good views, a gym and a staffed lobby.', rent: 1, prestige: 2, places: ['downtown', 'suburbs', 'beach', 'mountains'] },
  trophy: { name: 'Trophy', blurb: 'The best tower in town. The address alone impresses people.', rent: 1.5, prestige: 4, places: ['downtown', 'beach'] },
}

export const OFFICE_SIZES = [
  { sqft: 1_500, name: 'Small suite' },
  { sqft: 4_000, name: 'Office suite' },
  { sqft: 12_000, name: 'Half floor' },
  { sqft: 25_000, name: 'Full floor' },
  { sqft: 60_000, name: 'Several floors' },
]

export const LEASE_TERMS = [3, 5, 10] as const
/** Landlords knock a little off the rent for a longer commitment... */
const TERM_DISCOUNT: Record<number, number> = { 3: 1, 5: 0.95, 10: 0.9 }
/** ...and pay more of the build-out. */
const ALLOWANCE: Record<number, number> = { 3: 0.3, 5: 0.55, 10: 0.8 }
/** What it costs per square foot to build out raw office space. */
const FIT_OUT = 60
/** Walking away early costs half the rent left on the lease. */
const BREAK_SHARE = 0.5

const round = (n: number, step: number) => Math.round(n / step) * step

/** Going yearly rent per square foot for office space here. */
export function officeRent(location: LocationId, grade: OfficeGrade, cityId: string | undefined, index: number): number {
  return Math.round(LOCATIONS[location].pricePerSqft * 0.09 * OFFICE_GRADES[grade].rent * priceFactor(cityId) * (index / 100) * 100) / 100
}

export const leaseRent = (l: OfficeLease) => Math.round(l.rentPerSqft * l.sqft)
export const breakFee = (l: OfficeLease) => Math.round(l.yearsLeft * leaseRent(l) * BREAK_SHARE)

const sizeRelief = (sqft: number) => (sqft >= 60_000 ? 6 : sqft >= 25_000 ? 5 : sqft >= 12_000 ? 4 : 3)
const sizeLabel = (sqft: number) => [...OFFICE_SIZES].reverse().find((o) => sqft >= o.sqft)?.name ?? 'Office suite'

function leasePrestige(location: LocationId, grade: OfficeGrade, sqft: number) {
  return Math.min(10, OFFICE_GRADES[grade].prestige + (sqft >= 25_000 ? 1 : 0) + (sqft >= 60_000 ? 1 : 0) + (location === 'downtown' ? 1 : 0))
}

/** Square feet in one suite of a building. */
export const suiteSqft = (p: Property) => (p.sky ? floorSqft(p.sky) : Math.round(p.sqft / Math.max(1, p.units)))
/** Your own office building, if you work out of one. */
export const officeBuilding = (s: GameState) => s.properties.find((p) => (p.selfUse ?? 0) > 0)

function ownedStats(p: Property, suites: number) {
  const sqft = suites * suiteSqft(p)
  const whole = suites >= p.units
  const relief = Math.min(7, sizeRelief(sqft) + (whole ? 1 : 0))
  const prestige = Math.min(
    10,
    2 + (p.location === 'downtown' ? 1 : 0) + (sqft >= 25_000 ? 1 : 0) + (sqft >= 60_000 ? 1 : 0) + (p.sqft >= 100_000 ? 1 : 0) + (whole ? 4 : 0) + (p.grade === 'luxury' ? 1 : 0),
  )
  return { sqft, whole, relief, prestige }
}

export interface Workplace {
  kind: 'none' | 'home' | 'coworking' | 'lease' | 'owned'
  name: string
  sqft: number
  /** Yearly rent you pay. Owned space has none, but gives up tenant rent. */
  rent: number
  relief: number
  prestige: number
  lease?: OfficeLease
  property?: Property
}

/** Where you work from, and what it does for you. */
export function workplace(s: GameState): Workplace {
  const l = s.lifestyle
  const p = officeBuilding(s)
  if (p) {
    const o = ownedStats(p, p.selfUse!)
    return { kind: 'owned', name: o.whole ? `${propertyTitle(p)} (the whole building)` : `${p.selfUse} suite${p.selfUse === 1 ? '' : 's'} in your ${propertyTitle(p)}`, sqft: o.sqft, rent: 0, relief: o.relief, prestige: o.prestige, property: p }
  }
  if (l.lease) {
    const ls = l.lease
    return {
      kind: 'lease',
      name: `${OFFICE_GRADES[ls.grade].name} ${sizeLabel(ls.sqft).toLowerCase()}, ${LOCATIONS[ls.location].name.toLowerCase()}`,
      sqft: ls.sqft,
      rent: leaseRent(ls),
      relief: sizeRelief(ls.sqft),
      prestige: leasePrestige(ls.location, ls.grade, ls.sqft),
      lease: ls,
    }
  }
  if (l.office) {
    const o = OFFICES[l.office]
    return { kind: l.office, name: o.name, sqft: 0, rent: o.rent, relief: o.relief, prestige: o.prestige }
  }
  return { kind: 'none', name: 'No office', sqft: 0, rent: 0, relief: 0, prestige: 0 }
}

/** A real desk with a front desk: anything past a home office. */
export const hasRealOffice = (s: GameState) => !['none', 'home'].includes(workplace(s).kind)

/** What leaving your current office costs right now. */
export const leavingCost = (s: GameState) => (s.lifestyle.lease && !officeBuilding(s) ? breakFee(s.lifestyle.lease) : 0)

/** Offices you keep in other cities besides your main one. */
export const branchOffices = (s: GameState) => s.lifestyle.branches ?? []
export const MAX_BRANCHES = 12
/** City of your main office, if it has one. */
export function mainOfficeCity(s: GameState): string | undefined {
  const w = workplace(s)
  return w.property?.city ?? w.lease?.city ?? (w.kind === 'none' ? undefined : cityOf(s).id)
}
/** What your other offices add: rent, a little strain relief and a little prestige. */
export function branchPerks(s: GameState) {
  const b = branchOffices(s)
  return {
    count: b.length,
    rent: b.reduce((sum, l) => sum + leaseRent(l), 0),
    relief: Math.min(3, b.length),
    prestige: (b.length >= 1 ? 1 : 0) + (b.length >= 3 ? 1 : 0) + (b.some((l) => l.grade === 'trophy') ? 1 : 0),
  }
}

export function leaseQuote(s: GameState, location: LocationId, grade: OfficeGrade, sqft: number, term: number, cityId?: string, extra = false) {
  const city = cityId ?? cityOf(s).id
  const perSqft = Math.round(officeRent(location, grade, city, s.market.index) * (TERM_DISCOUNT[term] ?? 1) * 100) / 100
  const rent = Math.round(perSqft * sqft)
  const moveIn = round(sqft * FIT_OUT * (1 - (ALLOWANCE[term] ?? 0)) * priceFactor(city), 1000)
  const leaving = extra ? 0 : leavingCost(s)
  return { perSqft, rent, moveIn, leaving, total: moveIn + leaving, relief: sizeRelief(sqft), prestige: leasePrestige(location, grade, sqft) }
}

export function leaseProblem(s: GameState, location: LocationId, grade: OfficeGrade, sqft: number, term: number, cityId?: string, extra = false): string | null {
  if (s.character.age < 18) return 'You need to be 18'
  if (cityId && !CITIES[cityId]) return 'No such city'
  if (extra) {
    const city = cityId ?? cityOf(s).id
    if (mainOfficeCity(s) === city) return 'Your main office is already here'
    if (branchOffices(s).some((l) => l.city === city)) return 'You already have an office here'
    if (branchOffices(s).length >= MAX_BRANCHES) return `${MAX_BRANCHES} other offices is the most you can run`
  }
  if (!OFFICE_GRADES[grade].places.includes(location)) return `No ${OFFICE_GRADES[grade].name} space in the ${LOCATIONS[location].name.toLowerCase()}`
  if (!OFFICE_SIZES.some((o) => o.sqft === sqft) || !(LEASE_TERMS as readonly number[]).includes(term)) return 'Not offered'
  const q = leaseQuote(s, location, grade, sqft, term, cityId, extra)
  if (s.money < q.total) return `Need ${fmtMoney(q.total)}`
  return null
}

/** Clears your current workplace inside an apply. */
function moveOut(g: GameState) {
  for (const p of g.properties) if (p.selfUse) p.selfUse = undefined
  g.lifestyle.lease = null
  g.lifestyle.office = null
}

/** Signs a lease, as your main office or (extra) as another office in a different city. */
export function signLease(s: GameState, rng: Rng, location: LocationId, grade: OfficeGrade, sqft: number, term: number, cityId?: string, extra = false): Outcome | null {
  if (leaseProblem(s, location, grade, sqft, term, cityId, extra)) return null
  const q = leaseQuote(s, location, grade, sqft, term, cityId, extra)
  const city = cityId ?? cityOf(s).id
  const lease: OfficeLease = { address: streetAddress(rng), location, city, sqft, grade, rentPerSqft: q.perSqft, term, yearsLeft: term }
  return {
    text: `You signed a ${term}-year lease on ${sqft.toLocaleString('en-US')} sq ft of ${OFFICE_GRADES[grade].name} office space at ${lease.address}, ${CITIES[city]?.label ?? ''}, for ${fmtMoney(q.rent)} a year${extra ? '. It joins your other offices' : ''}. Building it out cost ${fmtMoney(q.moveIn)}.${q.leaving ? ` Breaking your old lease cost ${fmtMoney(q.leaving)}.` : ''}`,
    tone: 'good',
    money: -q.total,
    stats: { happiness: 3 },
    apply: (g) => {
      if (extra) {
        g.lifestyle.branches = [...branchOffices(g), lease]
        return
      }
      moveOut(g)
      g.lifestyle.lease = lease
      // A main office in a city where you had another office replaces it.
      const old = branchOffices(g).find((l) => l.city === city)
      if (old) g.lifestyle.branches = branchOffices(g).filter((l) => l !== old)
    },
  }
}

const branchName = (l: OfficeLease) => `${OFFICE_GRADES[l.grade].name} ${sizeLabel(l.sqft).toLowerCase()} in ${CITIES[l.city]?.label ?? 'town'}`

/** Gives up one of your other offices, paying to break its lease. */
export function closeBranch(s: GameState, address: string): Outcome | null {
  const l = branchOffices(s).find((x) => x.address === address)
  if (!l) return null
  const fee = breakFee(l)
  if (s.money < fee) return null
  return {
    text: `You closed your office at ${l.address} (${branchName(l)}).${fee ? ` Breaking the lease cost ${fmtMoney(fee)}.` : ''}`,
    tone: 'neutral',
    money: -fee,
    stats: {},
    apply: (g) => {
      g.lifestyle.branches = branchOffices(g).filter((x) => x.address !== address)
    },
  }
}

/** Makes one of your other offices the main one. A leased main office becomes one of your other offices. */
export function makeMainOffice(s: GameState, address: string): Outcome | null {
  const l = branchOffices(s).find((x) => x.address === address)
  if (!l || s.character.age < 18) return null
  const w = workplace(s)
  const keep = w.kind === 'lease' && w.lease ? w.lease : null
  const dropped = w.kind === 'owned' ? ` You moved out of your own building at ${w.property!.address}, so those suites can be rented again.` : w.kind === 'home' || w.kind === 'coworking' ? ` You gave up your ${w.name.toLowerCase()}.` : ''
  return {
    text: `Your office at ${l.address} (${branchName(l)}) is now your main office.${keep ? ` Your old main office at ${keep.address} stays open as one of your other offices.` : ''}${dropped}`,
    tone: 'good',
    money: 0,
    stats: {},
    apply: (g) => {
      const rest = branchOffices(g).filter((x) => x.address !== address)
      const old = g.lifestyle.lease
      moveOut(g)
      g.lifestyle.lease = l
      g.lifestyle.branches = old ? [...rest, old] : rest
    },
  }
}

export function ownOfficeProblem(s: GameState, p: Property | undefined, suites: number): string | null {
  if (!p) return 'Not yours'
  if (s.character.age < 18) return 'You need to be 18'
  if (p.kind !== 'office' || p.build || (p.sky && p.sky.stage !== 'open')) return 'Only finished office buildings'
  if (myShare(p) <= 0) return 'Not yours'
  const free = p.units - companySuites(p) - anchorFloors(p)
  if (suites < 1 || suites > free || !Number.isInteger(suites)) return free < 1 ? 'Your company uses every suite' : `Only ${free} suites are free`
  if (p.selfUse === suites) return 'Already there'
  if (s.money < leavingCost(s)) return `Need ${fmtMoney(leavingCost(s))} to break your lease`
  return null
}

/** Moves your office into suites of a building you own. You pay no rent, but those suites earn none either. */
export function moveIntoOwnOffice(s: GameState, propertyId: string, suites: number): Outcome | null {
  const p = s.properties.find((x) => x.id === propertyId)
  if (ownOfficeProblem(s, p, suites)) return null
  const fee = leavingCost(s)
  const whole = suites >= p!.units
  return {
    text: `You moved your office into ${whole ? 'the whole of' : `${suites} suite${suites === 1 ? '' : 's'} of`} your building at ${p!.address}.${fee ? ` Breaking your lease cost ${fmtMoney(fee)}.` : ''}${whole ? ' Your name goes up on the building.' : ''}`,
    tone: 'good',
    money: -fee,
    stats: { happiness: whole ? 5 : 3 },
    apply: (g) => {
      moveOut(g)
      const q = g.properties.find((x) => x.id === propertyId)!
      q.selfUse = suites
      q.occupied = Math.min(q.occupied, q.units - suites - companySuites(q))
    },
  }
}

/** Sets a starter workplace (home or coworking), or none, leaving any lease or building. */
export function setOffice(s: GameState, office: OfficeId | null): Outcome | null {
  const w = workplace(s)
  if (s.character.age < 18 || w.kind === (office ?? 'none')) return null
  const fee = leavingCost(s)
  const cost = (office ? OFFICES[office].setup : 0) + fee
  if (s.money < cost) return null
  return {
    text: `${office ? `You moved into a new office: ${OFFICES[office].name.toLowerCase()}.` : 'You gave up your office.'}${fee ? ` Breaking your lease cost ${fmtMoney(fee)}.` : ''}`,
    tone: office ? 'good' : 'neutral',
    money: -cost,
    stats: { happiness: office ? 3 : -2 },
    apply: (g) => {
      moveOut(g)
      g.lifestyle.office = office
      // A receptionist needs a front desk.
      if ((!office || office === 'home') && g.lifestyle.staff.receptionist) delete g.lifestyle.staff.receptionist
    },
  }
}

/** Counts down your leases and renews each at the going rate when it runs out. */
export function officeTick(s: GameState) {
  for (const b of branchOffices(s)) renew(s, b)
  const l = s.lifestyle.lease
  if (!l || officeBuilding(s)) return
  renew(s, l)
}

function renew(s: GameState, l: OfficeLease) {
  l.yearsLeft -= 1
  if (l.yearsLeft > 0) return
  const old = l.rentPerSqft
  l.rentPerSqft = Math.round(officeRent(l.location, l.grade, l.city, s.market.index) * (TERM_DISCOUNT[l.term] ?? 1) * 100) / 100
  l.yearsLeft = l.term
  addLog(s, `Your office lease at ${l.address} renewed for ${l.term} years at $${l.rentPerSqft.toFixed(2)} a square foot (was $${old.toFixed(2)}).`, l.rentPerSqft > old * 1.1 ? 'bad' : 'neutral')
}

/** Older saves had flat-priced suites, floors and a tower. Turns them into a lease or a real building. */
export function upgradeOffices(s: GameState) {
  const l = s.lifestyle as GameState['lifestyle'] | undefined
  if (!l) return
  const old = l.office as string | null
  const city = cityOf(s).id
  if (old === 'suite' || old === 'floor') {
    const suite = old === 'suite'
    // They keep paying what they paid until the lease comes up for renewal.
    l.lease = { address: suite ? '200 Main Street' : '1 Commerce Plaza', location: 'downtown', city, sqft: suite ? 2_500 : 25_000, grade: suite ? 'class_a' : 'trophy', rentPerSqft: suite ? 48 : 24, term: 5, yearsLeft: 5 }
    l.office = null
  } else if (old === 'tower') {
    s.nextId += 1
    s.properties.push({
      id: `prop${s.nextId}`,
      address: '1 Tower Plaza',
      kind: 'office',
      label: 'Headquarters Tower',
      location: 'downtown',
      city,
      beds: 0,
      baths: 20,
      sqft: 100_000,
      acres: 1,
      units: 20,
      amenities: [],
      condition: 90,
      yearBuilt: 2026 + s.character.age,
      zoning: 'commercial',
      value: 40_000_000,
      boughtFor: 40_000_000,
      use: 'vacant',
      rentLevel: 'market',
      occupied: 0,
      selfUse: 20,
    })
    l.office = null
  }
}

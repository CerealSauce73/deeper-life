import { lawTaxShift } from './laws'
import { languageTestProblem } from './language'
import type { LocationId } from './types'
import { COUNTRIES, type CityDef, type CountryDef, type StateDef } from './placesData'
import { mixSeed, Rng } from './rng'
import type { GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'

export { COUNTRIES, US_STATES } from './placesData'
export type { CityDef, CountryDef, StateDef } from './placesData'

// ---------- Cities ----------

export interface City extends CityDef {
  id: string
  country: string
  state?: string
  /** "Austin, TX" or "Paris, France". */
  label: string
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

export const CITIES: Record<string, City> = {}
for (const [cid, country] of Object.entries(COUNTRIES)) {
  for (const st of country.states ?? [])
    for (const city of st.cities) {
      const id = `${cid}/${st.abbr.toLowerCase()}/${slug(city.name)}`
      CITIES[id] = { ...city, id, country: cid, state: st.abbr, label: `${city.name}, ${st.abbr}` }
    }
  for (const city of country.cities) {
    const id = `${cid}/${slug(city.name)}`
    CITIES[id] = { ...city, id, country: cid, label: city.name === country.name ? city.name : `${city.name}, ${country.name}` }
  }
}
export const CITY_IDS = Object.keys(CITIES)

export const stateOf = (city: City): StateDef | undefined => COUNTRIES[city.country].states?.find((x) => x.abbr === city.state)
export const countryOf = (city: City): CountryDef => COUNTRIES[city.country]
export const SIZE_NAMES = { town: 'Town', city: 'City', metro: 'Big city' }
export const citiesIn = (country: string, state?: string) => CITY_IDS.map((id) => CITIES[id]).filter((c) => c.country === country && (!state || c.state === state))

/** Full place name for stories: "Austin, Texas" or "Lake Como, Italy". */
export function longName(city: City): string {
  const st = stateOf(city)
  return st ? `${city.name}, ${st.name}` : city.label
}

// ---------- Where you live ----------

export interface Residence {
  city: string
  /** Age you moved here. */
  since: number
  born: string
  /** Countries you're a citizen of. */
  citizen: string[]
  /** Age you started living in each country, for citizenship. */
  countrySince: Record<string, number>
  /** You chose a country's flat tax for the rich (Italy, Greece, Switzerland). */
  flatTax?: boolean
  /** You gave up your US citizenship. */
  renounced?: boolean
}

/** Most people are born in the US, in a bigger place more often than a small one. */
export function randomBirthplace(rng: Rng): string {
  const abroad = rng.chance(0.1)
  const pool = CITY_IDS.map((id) => CITIES[id]).filter((c) => (abroad ? c.country !== 'us' : c.country === 'us'))
  return rng.weighted(pool.map((c) => ({ item: c.id, weight: c.size === 'metro' ? 6 : c.size === 'city' ? 3 : 1 })))!
}

export function newResidence(city: string, age = 0): Residence {
  const country = CITIES[city].country
  return { city, since: age, born: city, citizen: [country], countrySince: { [country]: age } }
}

/** Saves from before places existed get a hometown drawn from their own seed. */
export const residenceOf = (s: GameState): Residence => s.place ?? newResidence(randomBirthplace(new Rng(mixSeed(s.worldSeed, 4242))), s.character.age)
const ensure = (g: GameState) => (g.place ??= residenceOf(g))

export const cityOf = (s: GameState): City => CITIES[residenceOf(s).city]
export const countryHere = (s: GameState): CountryDef => countryOf(cityOf(s))
export const isCitizen = (s: GameState, country: string) => residenceOf(s).citizen.includes(country)
/** The US taxes its citizens wherever they live. */
export const usTaxed = (s: GameState) => cityOf(s).country === 'us' || isCitizen(s, 'us')

// ---------- Money ----------

/** Pay where you live against a typical US city. */
export const wageFactor = (s: GameState) => cityOf(s).wage
/** Everyday costs against a typical US city. */
export function costFactor(s: GameState): number {
  const c = cityOf(s)
  return Math.round(countryOf(c).cost * (0.65 + 0.35 * c.price) * 100) / 100
}
/** Home prices for a property in a city; older properties with no city price as a typical US city. */
export const priceFactor = (cityId?: string) => (cityId && CITIES[cityId] ? CITIES[cityId].price : 1)

export const flatTaxOn = (s: GameState) => !!residenceOf(s).flatTax && !!countryHere(s).flatTax && !usTaxed(s)

/** Income tax rate on pay above the basic allowance. */
export function incomeTaxRate(s: GameState): number {
  const c = cityOf(s)
  if (flatTaxOn(s)) return 0
  const local = c.country === 'us' ? COUNTRIES.us.tax + (stateOf(c)?.tax ?? 0) : countryOf(c).tax
  // Americans abroad still owe the US the difference.
  const law = c.country === 'us' ? lawTaxShift(s) : 0
  return Math.max(0, (usTaxed(s) ? Math.max(local, COUNTRIES.us.tax) : local) + law)
}

/** Tax on investment profits. US states tax them like income. */
export function capitalGainsRate(s: GameState): number {
  const c = cityOf(s)
  const local = c.country === 'us' ? COUNTRIES.us.capitalGains + (stateOf(c)?.tax ?? 0) : flatTaxOn(s) ? 0 : countryOf(c).capitalGains
  return usTaxed(s) ? Math.max(local, COUNTRIES.us.capitalGains) : local
}

/** Estate tax on what you leave behind. */
export const estateRate = (s: GameState) => (usTaxed(s) ? COUNTRIES.us.estate : countryHere(s).estate)

// ---------- Neighborhoods ----------

/** What kinds of neighborhoods a place has. */
export function neighborhoods(cityId?: string): LocationId[] {
  const c = cityId ? CITIES[cityId] : undefined
  if (!c) return ['downtown', 'suburbs', 'beach', 'mountains', 'countryside', 'small_town']
  const base: LocationId[] = c.size === 'metro' ? ['downtown', 'downtown', 'suburbs', 'suburbs'] : c.size === 'city' ? ['downtown', 'suburbs', 'suburbs', 'countryside'] : ['small_town', 'small_town', 'countryside']
  if (c.coast) base.push('beach', 'beach')
  if (c.mountain) base.push('mountains', 'mountains')
  return base
}

// ---------- Moving ----------

export const MOVE_COST = { local: 3_000, state: 8_000, abroad: 30_000 }
export const WORK_VISA_FEE = 5_000

export type MoveVia = 'citizen' | 'work' | 'wealth'

/** How you'd be allowed to live there, or why you can't. */
export function visaRoute(s: GameState, cityId: string, worth: number): { via: MoveVia; fee: number } | string {
  const country = CITIES[cityId].country
  if (isCitizen(s, country)) return { via: 'citizen', fee: 0 }
  const def = COUNTRIES[country]
  if (def.visa.worth > 0 && worth >= def.visa.worth) return { via: 'wealth', fee: def.visa.fee }
  if (def.workVisa && s.education.degrees.length > 0) return { via: 'work', fee: WORK_VISA_FEE }
  if (def.visa.worth > 0) return `${def.name} needs a degree for a work visa, or ${fmtMoney(def.visa.worth)} in net worth for a residence visa.`
  return `${def.name} only gives visas to skilled workers with a degree.`
}

export function moveCost(s: GameState, cityId: string): number {
  const here = cityOf(s)
  const there = CITIES[cityId]
  return there.country !== here.country ? MOVE_COST.abroad : there.state !== here.state ? MOVE_COST.state : MOVE_COST.local
}

export function moveProblem(s: GameState, cityId: string, worth: number): string | null {
  const there = CITIES[cityId]
  if (!there) return 'Unknown place.'
  if (s.character.age < 18) return 'You can move out at 18.'
  if (cityId === residenceOf(s).city) return 'You already live here.'
  const route = visaRoute(s, cityId, worth)
  if (typeof route === 'string') return route
  if (s.money < moveCost(s, cityId) + route.fee) return `Moving there costs ${fmtMoney(moveCost(s, cityId) + route.fee)}.`
  return null
}

/** Pack up and go. Your job stays behind; your home becomes empty, ready to sell or rent out. */
export function moveTo(s: GameState, cityId: string, worth: number, settle: (g: GameState) => void): Outcome | null {
  if (moveProblem(s, cityId, worth)) return null
  const there = CITIES[cityId]
  const route = visaRoute(s, cityId, worth) as { via: MoveVia; fee: number }
  const cost = moveCost(s, cityId) + route.fee
  const abroad = there.country !== cityOf(s).country
  const visa = route.via === 'wealth' ? ` Your residence visa cost ${fmtMoney(route.fee)}.` : route.via === 'work' ? ' You got a skilled-worker visa.' : ''
  return {
    text: `You moved to ${longName(there)}.${s.job ? ' You left your job behind.' : ''}${visa}`,
    tone: 'good',
    money: -cost,
    stats: { happiness: abroad ? 6 : 3 },
    closeness: { friend: -15, mother: -5, father: -5, sibling: -5 },
    apply: (g) => {
      const r = ensure(g)
      r.city = cityId
      r.since = g.character.age
      r.countrySince[there.country] ??= g.character.age
      if (abroad) delete r.flatTax
      if (abroad) {
        if (route.via === 'citizen') delete g.flags.visa
        else g.flags.visa = route.via
        delete g.flags.visa_grace
      }
      g.job = null
      settle(g)
    },
  }
}

// ---------- Citizenship ----------

export function yearsIn(s: GameState, country: string): number {
  const r = residenceOf(s)
  return cityOf(s).country === country ? s.character.age - (r.countrySince[country] ?? s.character.age) : 0
}

export function naturalizeProblem(s: GameState): string | null {
  const c = cityOf(s)
  const def = countryOf(c)
  if (isCitizen(s, c.country)) return `You're already a citizen of ${def.name}.`
  if (def.citizenship === null) return `${def.name} almost never grants citizenship.`
  if (yearsIn(s, c.country) < def.citizenship) return `Needs ${def.citizenship} years living in ${def.name} (you have ${yearsIn(s, c.country)}).`
  return languageTestProblem(s, c.country)
}

export function naturalize(s: GameState): Outcome | null {
  if (naturalizeProblem(s)) return null
  const c = cityOf(s)
  return {
    text: `You swore an oath and became a citizen of ${countryOf(c).name}.`,
    tone: 'good',
    money: -2_000,
    stats: { happiness: 6 },
    apply: (g) => void ensure(g).citizen.push(c.country),
  }
}

/** Unrealized stock gains, taxed as if sold when you give up US citizenship. */
export function exitTax(s: GameState): number {
  const gains = Object.entries(s.stocks.holdings).reduce((sum, [t, n]) => {
    const st = s.stocks.stocks.find((x) => x.ticker === t)
    return sum + Math.max(0, n * (st?.price ?? 0) - (s.stocks.costBasis[t] ?? 0))
  }, 0)
  const companies = s.businesses.reduce((sum, b) => sum + (b.parentId ? 0 : Math.max(0, b.value * b.ownership * 0.5)), 0)
  return Math.round((gains + companies) * COUNTRIES.us.capitalGains)
}

export function renounceProblem(s: GameState): string | null {
  if (!isCitizen(s, 'us')) return "You aren't a US citizen."
  if (residenceOf(s).citizen.length < 2) return 'You need another citizenship first.'
  if (cityOf(s).country === 'us') return 'You have to live abroad to renounce.'
  return null
}

export function renounceUS(s: GameState): Outcome | null {
  if (renounceProblem(s)) return null
  const tax = exitTax(s)
  return {
    text: `You gave up your American citizenship at the embassy. The exit tax on your gains came to ${fmtMoney(tax)}, and the US can no longer tax you.`,
    tone: 'neutral',
    money: -tax - 2_350,
    stats: { happiness: -3 },
    apply: (g) => {
      const r = ensure(g)
      r.citizen = r.citizen.filter((x) => x !== 'us')
      r.renounced = true
      g.lastYear.taxes = (g.lastYear.taxes ?? 0) + tax
      g.renown.image = clamp(g.renown.image - 5)
    },
  }
}

export function setFlatTax(s: GameState, on: boolean): Outcome | null {
  const def = countryHere(s)
  if (!def.flatTax || usTaxed(s) || !!residenceOf(s).flatTax === on) return null
  return {
    text: on
      ? `You chose ${def.name}'s flat tax for wealthy newcomers: ${fmtMoney(def.flatTax)} a year, however much you earn.`
      : `You went back to paying ${def.name}'s normal income tax.`,
    tone: 'neutral',
    apply: (g) => void (ensure(g).flatTax = on || undefined),
  }
}

export const flatTaxDue = (s: GameState) => (flatTaxOn(s) ? countryHere(s).flatTax! : 0)

/** A note when citizenship becomes possible. */
export function placeTick(s: GameState) {
  if (!s.place) return
  const c = cityOf(s)
  const def = countryOf(c)
  if (def.citizenship !== null && !isCitizen(s, c.country) && yearsIn(s, c.country) === def.citizenship) addLog(s, `You've lived in ${def.name} long enough to apply for citizenship.`, 'good')
}

/** A typical US city: prices and pay at 1.0 and no state income tax. Handy for tests. */
export const TYPICAL_CITY = 'us/nh/manchester'

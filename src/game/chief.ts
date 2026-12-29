// Your chief of staff: a fixer who reaches people you can't call yourself and negotiates for you.
// Off-market homes and buildings, private companies, allocation-only cars, private art sales,
// quietly buying up neighbors' land, introductions, damage control and keeping your executives sharp.

import { BUSINESSES, MAX_BUSINESSES, businessTick, execSalary, requirementProblem, startBusiness, valuation } from './business'
import { businessNameIdea } from './bizNames'
import { LUXURY, directProblem, salesTerms, DEPOSIT } from './luxury'
import { CIRCLES, addContact, introduce, type Circle } from './network'
import { execName, onFire, randomTrait } from './ops'
import { CITIES, neighborhoods } from './places'
import { LOCATIONS, PROJECTS, STYLES, appraise, completedBuilding, generateHome, generateLand, landLimit, landQuote, MIN_PARCEL } from './realestate'
import { Rng } from './rng'
import type { Business, BusinessType, ExecRole, GameState, Listing, LocationId, Outcome, ProjectId, StyleId } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'

// ---------- Who you hire ----------

export type ChiefTier = 'standard' | 'pro' | 'elite'

export const CHIEF_TIERS: Record<ChiefTier, { label: string; wage: number; skill: [number, number]; missions: number; blurb: string }> = {
  standard: { label: 'Former executive assistant', wage: 350_000, skill: [40, 60], missions: 3, blurb: 'Organized and discreet, still learning to negotiate.' },
  pro: { label: 'Ex-investment banker', wage: 900_000, skill: [60, 80], missions: 4, blurb: 'Knows how deals get done and who to call.' },
  elite: { label: 'Legendary fixer', wage: 2_500_000, skill: [80, 95], missions: 5, blurb: 'Has worked for presidents and royals. Every door opens.' },
}

export interface ChiefState {
  tier: ChiefTier
  skill: number
  /** Errands used this year, and which year. */
  used?: number
  year?: number
  /** Offers on the table: companies, art and allocation slots. */
  deals?: ChiefDeal[]
  /** Your public image at the last birthday, to measure this year's damage. */
  image?: number
}

export interface ChiefDeal {
  id: string
  kind: 'company' | 'art' | 'allocation' | 'find'
  label: string
  price: number
  /** They countered; you can push back once. */
  counter?: boolean
  haggled?: boolean
  /** Year it lapses. */
  year: number
  business?: Business
  art?: { title: string; artist: string; value: number }
  item?: string
  /** For a found collectible: what it's really worth, and its story. */
  found?: { value: number; note: string }
}

const yearOf = (s: GameState) => s.character.birthYear + s.character.age
export const hasChief = (s: GameState) => !!s.lifestyle.staff.chief_of_staff
export const chiefOf = (s: GameState): ChiefState | undefined => (hasChief(s) ? (s.lifestyle.chief ?? { tier: 'standard', skill: 50 }) : undefined)
export const chiefSkill = (s: GameState) => chiefOf(s)?.skill ?? 0
export const chiefWage = (s: GameState) => CHIEF_TIERS[chiefOf(s)?.tier ?? 'standard'].wage
export const missionsLeft = (s: GameState) => {
  const c = chiefOf(s)
  if (!c) return 0
  return CHIEF_TIERS[c.tier].missions - (c.year === yearOf(s) ? (c.used ?? 0) : 0)
}
const chiefName = (s: GameState) => s.lifestyle.staff.chief_of_staff ?? 'Your chief of staff'

const CHIEF_NAMES = ['Eleanor Vance', 'Marcus Hale', 'Priya Raman', 'Julian Cross', 'Sofia Laurent', 'Theo Whitman', 'Naomi Brooks', 'Rafael Ortiz', 'Claire Ashford', 'Daniel Okafor']

export function hireChief(s: GameState, rng: Rng, tier: ChiefTier): Outcome | null {
  const t = CHIEF_TIERS[tier]
  if (!t || s.character.age < 18 || (hasChief(s) && chiefOf(s)!.tier === tier)) return null
  const name = rng.pick(CHIEF_NAMES)
  const skill = rng.int(t.skill[0], t.skill[1])
  const old = s.lifestyle.staff.chief_of_staff
  return {
    text: `${old ? `You let ${old} go and hired` : 'You hired'} ${name}, ${aOrAnLabel(t.label)}, as your chief of staff for ${fmtMoney(t.wage)} a year. Negotiating skill: ${skill}/100.`,
    tone: 'good',
    stats: { happiness: 2 },
    apply: (g) => {
      g.lifestyle.staff.chief_of_staff = name
      g.lifestyle.chief = { tier, skill, deals: g.lifestyle.chief?.deals ?? [], image: g.renown.image }
    },
  }
}
const aOrAnLabel = (label: string) => `${/^[aeiou]/i.test(label) ? 'an' : 'a'} ${label.toLowerCase()}`

/** Uses one of this year's errands, inside an apply. */
function spendErrand(g: GameState) {
  const c = (g.lifestyle.chief ??= { tier: 'standard', skill: 50 })
  if (c.year !== yearOf(g)) {
    c.year = yearOf(g)
    c.used = 0
  }
  c.used = (c.used ?? 0) + 1
}

const busy = (s: GameState): string | null => {
  if (!hasChief(s)) return 'Hire a chief of staff first.'
  if (s.character.age < 18) return 'Must be 18+.'
  if (missionsLeft(s) <= 0) return `${chiefName(s)} has no time left this year.`
  return null
}

// ---------- Negotiating ----------

/** How much over the going rate you tell your people to offer. */
export const OFFER_PREMIUMS = [0, 0.1, 0.25, 0.5] as const

/** Odds the seller says yes, or counters, from the premium, how attached they are, who you are and who's asking. */
export function dealOdds(attach: number, premium: number, skill: number, standing: number, base = 0.3) {
  const yes = clamp((base - attach * 0.25 + premium * 1.1 + (standing - 50) / 400 + (skill - 50) / 250) * 100, 0, 92) / 100
  const counter = Math.min(1 - yes, clamp(0.4 - attach * 0.15 + premium * 0.2, 0.05, 0.6))
  return { yes, counter }
}

/** A seller's counter: a better negotiator gets a smaller one. */
export const counterPrice = (rng: Rng, ask: number, skill: number) => Math.round(ask * rng.float(1.1, 1.35) * (1 - (skill - 50) / 600))

/** Odds that pushing back on a counter gets them to come down. */
export const haggleOdds = (skill: number) => clamp(0.3 + skill / 250, 0.3, 0.7)

const round = (n: number, step: number) => Math.round(n / step) * step

// ---------- 1. Homes and buildings that aren't for sale ----------

export type HomeTarget = StyleId | 'apartment_complex' | 'luxury_tower' | 'office_building' | 'shopping_center' | 'strip_mall'
export const BUILDING_TARGETS: HomeTarget[] = ['apartment_complex', 'luxury_tower', 'office_building', 'shopping_center', 'strip_mall']

export function homeTargetProblem(s: GameState, city: string, location: LocationId, target: HomeTarget): string | null {
  const why = busy(s)
  if (why) return why
  if (!CITIES[city]) return 'No such city.'
  if (!neighborhoods(city).includes(location)) return `${CITIES[city].name} has no ${LOCATIONS[location].name.toLowerCase()}.`
  if (BUILDING_TARGETS.includes(target)) {
    const def = PROJECTS[target as ProjectId]
    if (def.places && !def.places.includes(location)) return `There are no ${def.name.toLowerCase()}s in the ${LOCATIONS[location].name.toLowerCase()}.`
  } else if (!STYLES[target as StyleId] || !LOCATIONS[location].styles.includes(target as StyleId))
    return `There are no ${STYLES[target as StyleId]?.name.toLowerCase() ?? 'homes like that'}s in the ${LOCATIONS[location].name.toLowerCase()}.`
  return null
}

/** Has your chief of staff find a specific kind of home or building and ask the owner to sell. A yes puts it on your off-market list. */
export function findHome(s: GameState, rng: Rng, city: string, location: LocationId, target: HomeTarget, premium: number, standing: number): Outcome | null {
  if (homeTargetProblem(s, city, location, target) || !(OFFER_PREMIUMS as readonly number[]).includes(premium)) return null
  const who = chiefName(s)
  const scratch = { ...s, nextId: s.nextId } as GameState
  let p
  if (BUILDING_TARGETS.includes(target)) {
    const def = PROJECTS[target as ProjectId]
    const lot = { ...generateLand(scratch, rng, location, city), zoning: def.zoning, acres: def.minAcres }
    p = { ...completedBuilding(lot, target as ProjectId, s.market.index), condition: rng.int(65, 95), yearBuilt: 2026 + s.character.age - rng.int(3, 40) }
    p.value = appraise(p, s.market.index)
  } else p = generateHome(scratch, rng, location, target as StyleId, city)
  const odds = dealOdds(rng.next(), premium, chiefSkill(s), standing, 0.35)
  const ask = round(p.value * (1 + premium), 1000)
  const roll = rng.next()
  const what = `${p.label ?? STYLES[p.style ?? 'ranch'].name.toLowerCase()} at ${p.address}, ${CITIES[city].label}`
  const property = p
  const deal = (price: number): Listing => ({ id: '', type: 'sale', property, price, offMarket: true })
  if (roll < odds.yes + odds.counter) {
    const price = roll < odds.yes ? ask : round(counterPrice(rng, ask, chiefSkill(s)), 1000)
    return {
      text:
        roll < odds.yes
          ? `${who} found ${aOrAnWord(what)} and the owner agreed to sell for ${fmtMoney(price)}. It's on your off-market list this year.`
          : `${who} found ${aOrAnWord(what)}. The owner won't take ${fmtMoney(ask)} but will sell for ${fmtMoney(price)}. It's on your off-market list this year.`,
      tone: 'good',
      apply: (g) => {
        spendErrand(g)
        g.nextId = Math.max(g.nextId, scratch.nextId)
        const l = deal(price)
        l.id = newId(g, 'deal')
        l.property = { ...property, id: newId(g, 'prop') }
        g.market.deals = [...(g.market.deals ?? []), l]
      },
    }
  }
  return { text: `${who} found ${aOrAnWord(what)}, but the owner won't sell.`, tone: 'bad', apply: (g) => spendErrand(g) }
}
const aOrAnWord = (w: string) => `${/^[aeiou]/i.test(w) ? 'an' : 'a'} ${w}`

// ---------- 2. Private companies ----------

export type CompanySize = 'small' | 'mid' | 'large'
export const COMPANY_SIZES: Record<CompanySize, { label: string; share: [number, number]; min: number }> = {
  small: { label: 'Small', share: [0.002, 0.01], min: 3 },
  mid: { label: 'Regional', share: [0.02, 0.06], min: 15 },
  large: { label: 'National', share: [0.1, 0.25], min: 80 },
}

/** Business types you could buy and run: chains you're qualified to own. */
export const buyableTypes = (s: GameState) =>
  (Object.keys(BUSINESSES) as BusinessType[]).filter((t) => {
    const d = BUSINESSES[t]
    return d.expand > 0 && d.maxLocations >= 10 && d.kind !== 'bank' && t !== 'franchise' && !d.buyOnly && !requirementProblem(s, t)
  })

export function companyProblem(s: GameState, type: BusinessType): string | null {
  const why = busy(s)
  if (why) return why
  if (!buyableTypes(s).includes(type)) return 'Not a kind of company you can buy.'
  if (s.businesses.length >= MAX_BUSINESSES) return `You can own at most ${MAX_BUSINESSES} companies.`
  return null
}

/** A going concern with its own management, run for a year so it has real numbers. */
function makeCompany(s: GameState, rng: Rng, type: BusinessType, size: CompanySize): Business | null {
  const def = BUSINESSES[type]
  const z = COMPANY_SIZES[size]
  const locations = Math.min(def.maxLocations, Math.max(z.min, Math.round(def.maxLocations * rng.float(z.share[0], z.share[1]))))
  const scratch = structuredClone(s)
  scratch.businesses = []
  scratch.money = 1e15
  const city = CITIES[s.place?.city ?? '']?.name ?? 'Main Street'
  const name = businessNameIdea(type, rng.pick(['Harper', 'Collins', 'Reyes', 'Bennett', 'Sato', 'Morgan', 'Fischer', 'Grant']), city, () => rng.next())
  const out = startBusiness(scratch, rng, type, 'llc', name)
  if (!out) return null
  out.apply?.(scratch)
  const b = scratch.businesses[0]
  b.locations = locations
  b.reputation = rng.int(45, 75)
  b.founded = s.character.age - rng.int(5, 30)
  b.cash = Math.round(def.expand * locations * 0.3)
  // It comes with the founder's management team.
  for (const role of ['ceo', 'coo', 'cfo'] as ExecRole[]) {
    const skill = rng.int(45, 80)
    b.execs[role] = { name: execName(rng), skill, salary: execSalary(b, skill), trait: randomTrait(rng), since: s.character.age }
  }
  b.ceo = false
  // Two quiet years so its books are settled.
  for (let i = 0; i < 2; i++) businessTick(scratch, rng)
  const done = scratch.businesses.find((x) => x.id === b.id)
  if (!done) return null
  done.execs.ceo ??= { name: execName(rng), skill: 60, salary: execSalary(done, 60), trait: randomTrait(rng), since: s.character.age }
  done.ceo = false
  done.ownerPay = 0
  done.history = []
  return done
}

/** Your chief of staff approaches the owner of a private company with a buyout offer. */
export function approachCompany(s: GameState, rng: Rng, type: BusinessType, size: CompanySize, premium: number, standing: number): Outcome | null {
  if (companyProblem(s, type) || !(OFFER_PREMIUMS as readonly number[]).includes(premium) || !COMPANY_SIZES[size]) return null
  const b = makeCompany(s, rng, type, size)
  if (!b) return null
  const who = chiefName(s)
  const worth = Math.max(valuation(b), Math.round(BUSINESSES[type].expand * b.locations * 0.8))
  const ask = round(worth * (1 + premium), 10_000)
  const odds = dealOdds(rng.next(), premium, chiefSkill(s), standing, 0.25)
  const roll = rng.next()
  const what = `${b.name}, ${aOrAnWord(BUSINESSES[type].name.toLowerCase())} with ${b.locations.toLocaleString('en-US')} locations and ${fmtMoney(b.lastYear.revenue)} in sales`
  if (roll >= odds.yes + odds.counter) return { text: `${who} approached the founder of ${what}. They aren't selling.`, tone: 'bad', apply: (g) => spendErrand(g) }
  const counter = roll >= odds.yes
  const price = counter ? round(counterPrice(rng, ask, chiefSkill(s)), 10_000) : ask
  return {
    text: counter
      ? `${who} approached the founder of ${what}. They won't take ${fmtMoney(ask)} but would sell for ${fmtMoney(price)}.`
      : `${who} approached the founder of ${what}. They agreed to sell for ${fmtMoney(price)}${premium ? `, ${Math.round(premium * 100)}% over what it's worth` : ''}.`,
    tone: 'good',
    apply: (g) => {
      spendErrand(g)
      addDeal(g, { id: newId(g, 'cdeal'), kind: 'company', label: what, price, counter, year: yearOf(g), business: b })
    },
  }
}

function addDeal(g: GameState, d: ChiefDeal) {
  const c = (g.lifestyle.chief ??= { tier: 'standard', skill: 50 })
  c.deals = [...(c.deals ?? []).filter((x) => x.year === yearOf(g)), d]
}
export const chiefDeals = (s: GameState) => (chiefOf(s)?.deals ?? []).filter((d) => d.year === yearOf(s))
const dealOf = (s: GameState, id: string) => chiefDeals(s).find((d) => d.id === id)
const dropDeal = (g: GameState, id: string) => {
  if (g.lifestyle.chief) g.lifestyle.chief.deals = (g.lifestyle.chief.deals ?? []).filter((d) => d.id !== id)
}

// ---------- 3. Allocation cars and watches ----------

/** Pieces the maker won't sell you directly yet, which your chief of staff can try to get you a slot for. */
export const allocationTargets = (s: GameState) => Object.keys(LUXURY).filter((k) => salesTerms(k).direct && !!directProblem(s, k))

export function allocationProblem(s: GameState, kind: string): string | null {
  const why = busy(s)
  if (why) return why
  if (!allocationTargets(s).includes(kind)) return 'You can already order this yourself.'
  if (s.lifestyle.orders?.some((o) => o.kind === kind)) return 'Already on order.'
  return null
}

/** How likely a brand gives you a slot: harder the further you are from their usual buyer. */
export function allocationOdds(s: GameState, kind: string, worth: number) {
  const t = salesTerms(kind)
  const gap = t.exclusive ? Math.max(0, Math.log10(t.exclusive / Math.max(1, worth))) : 0
  return clamp(0.35 + (chiefSkill(s) - 50) / 120 - gap * 0.25 - (t.needsHistory ? 0.1 : 0), 0.03, 0.9)
}

/** A slot comes with a "relationship" cost: buying other pieces from the brand, about 10% of the price. */
export const RELATIONSHIP_COST = 0.1

export function chaseAllocation(s: GameState, rng: Rng, kind: string, worth: number): Outcome | null {
  if (allocationProblem(s, kind)) return null
  const d = LUXURY[kind]
  const who = chiefName(s)
  if (!rng.chance(allocationOdds(s, kind, worth))) return { text: `${who} worked every contact at ${d.make}, but they won't give you a ${d.name} yet.`, tone: 'bad', apply: (g) => spendErrand(g) }
  const fee = round(d.price * RELATIONSHIP_COST, 100)
  return {
    text: `${who} got you an allocation for the ${d.make} ${d.name} at ${fmtMoney(d.price)}. It cost ${fmtMoney(fee)} in "relationship" purchases. Confirm the order to pay the deposit.`,
    tone: 'good',
    money: -fee,
    apply: (g) => {
      spendErrand(g)
      addDeal(g, { id: newId(g, 'cdeal'), kind: 'allocation', label: `${d.make} ${d.name}`, price: d.price, year: yearOf(g), item: kind })
    },
  }
}

// ---------- 4. Art by private sale ----------

export const ART_BUDGETS = [1_000_000, 10_000_000, 50_000_000, 200_000_000] as const
const MASTERS = [
  'Claude Monet',
  'Pablo Picasso',
  'Mark Rothko',
  'Jean-Michel Basquiat',
  'Andy Warhol',
  'Gerhard Richter',
  'Cy Twombly',
  'Joan Mitchell',
  'Willem de Kooning',
  'Francis Bacon',
  'Yayoi Kusama',
  'David Hockney',
]
const PIECES = [
  'Water Lilies',
  'Seated Woman',
  'Untitled (Red and Black)',
  'Head of a Man',
  'Self-Portrait',
  'Abstract Painting',
  'Blue Nude',
  'Landscape at Dusk',
  'Woman III',
  'Study for a Portrait',
  'Infinity Nets',
  'Pool with Two Figures',
]

export function artProblem(s: GameState, budget: number): string | null {
  const why = busy(s)
  if (why) return why
  if (!(ART_BUDGETS as readonly number[]).includes(budget)) return 'Pick a budget.'
  if (s.money < budget * 0.5) return `Collectors want proof of funds: ${fmtMoney(budget * 0.5)}.`
  return null
}

/** Your chief of staff reaches collectors before a piece goes to auction. A better fixer finds better-priced pieces. */
export function findArt(s: GameState, rng: Rng, budget: number): Outcome | null {
  if (artProblem(s, budget)) return null
  const price = round(budget * rng.float(0.5, 1), 10_000)
  const skill = chiefSkill(s)
  // What it would fetch at auction: a skilled fixer finds the bargains.
  const value = round(price * rng.float(0.85 + (skill - 50) / 500, 1.25 + skill / 300), 10_000)
  const title = rng.pick(PIECES)
  const artist = rng.pick(MASTERS)
  return {
    text: `${chiefName(s)} found a collector quietly selling "${title}" by ${artist} for ${fmtMoney(price)}, before it goes to auction.`,
    tone: 'good',
    apply: (g) => {
      spendErrand(g)
      addDeal(g, { id: newId(g, 'cdeal'), kind: 'art', label: `"${title}" by ${artist}`, price, year: yearOf(g), art: { title, artist, value } })
    },
  }
}

// ---------- 4b. Hunting down rare pieces ----------

export type HuntCategory = 'car' | 'watch' | 'wine' | 'boat' | 'plane' | 'jewelry'
export const HUNT_LABELS: Record<HuntCategory, string> = { car: 'Cars', watch: 'Watches', wine: 'Wine & spirits', jewelry: 'Jewelry', boat: 'Yachts', plane: 'Aircraft' }

/** Pieces worth sending someone after: no longer made, sold out, or gaining value. */
export const huntTargets = (category: HuntCategory) =>
  Object.keys(LUXURY)
    .filter((k) => !k.startsWith('cy_') && LUXURY[k].category === category && (salesTerms(k).classic || !!salesTerms(k).exclusive || LUXURY[k].drift > 0))
    .sort((a, b) => LUXURY[a].price - LUXURY[b].price)

/** Harder the rarer and pricier it is; a great fixer finds almost anything. */
export function huntOdds(s: GameState, kind: string) {
  const d = LUXURY[kind]
  const rarity = Math.max(0, Math.log10(Math.max(1, d.price) / 250_000)) * 0.12
  return clamp(0.75 + (chiefSkill(s) - 50) / 150 - rarity, 0.15, 0.97)
}

export function huntProblem(s: GameState, kind: string): string | null {
  const why = busy(s)
  if (why) return why
  const d = LUXURY[kind]
  if (!d) return 'Pick something.'
  if (s.money < d.price * 0.5) return `Sellers want proof of funds: ${fmtMoney(d.price * 0.5)}.`
  return null
}

const CAR_NOTES = [
  'one owner, kept in a climate-controlled garage',
  'a barn find with its original paint',
  'freshly restored, with every receipt',
  'low miles and matching numbers',
  "from a famous collector's estate",
  'a former show car with its window sticker',
]
const OTHER_NOTES = ['from a private collection', 'with full papers and box', 'from an estate sale before it went to auction', 'never shown in public', 'with perfect provenance']

/** Your chief of staff finds a specific piece, privately, before it hits the market. */
export function huntItem(s: GameState, rng: Rng, kind: string): Outcome | null {
  if (huntProblem(s, kind)) return null
  const d = LUXURY[kind]
  const who = chiefName(s)
  if (!rng.chance(huntOdds(s, kind)))
    return { text: `${who} called every dealer, broker and collector, but nobody would part with a ${d.make} ${d.name} this year.`, tone: 'bad', apply: (g) => spendErrand(g) }
  const skill = chiefSkill(s)
  // A skilled fixer gets it closer to (or under) what it's really worth.
  const value = round(d.price * rng.float(0.9, 1.15), 1_000)
  const price = round(value * rng.float(1.15 - skill / 500, 1.35 - skill / 400), 1_000)
  const note = d.category === 'car' ? rng.pick(CAR_NOTES) : rng.pick(OTHER_NOTES)
  return {
    text: `${who} found a ${d.make} ${d.name}, ${note}. The owner will sell privately for ${fmtMoney(price)}.`,
    tone: 'good',
    apply: (g) => {
      spendErrand(g)
      addDeal(g, { id: newId(g, 'cdeal'), kind: 'find', label: `${d.make} ${d.name}`, price, year: yearOf(g), item: kind, found: { value, note } })
    },
  }
}

// ---------- Deals on the table ----------

export function acceptProblem(s: GameState, id: string): string | null {
  const d = dealOf(s, id)
  if (!d) return 'That deal has lapsed.'
  const due = d.kind === 'allocation' && salesTerms(d.item!).lead ? Math.round(d.price * DEPOSIT) : d.price
  if (s.money < due) return `Needs ${fmtMoney(due)} in cash.`
  if (d.kind === 'company' && s.businesses.length >= MAX_BUSINESSES) return `You can own at most ${MAX_BUSINESSES} companies.`
  return null
}

export function acceptDeal(s: GameState, id: string): Outcome | null {
  const d = dealOf(s, id)
  if (!d || acceptProblem(s, id)) return null
  if (d.kind === 'company') {
    return {
      text: `You bought ${d.business!.name} for ${fmtMoney(d.price)}. Its management team stays on, with you as chairman.`,
      tone: 'good',
      money: -d.price,
      stats: { happiness: 8 },
      apply: (g) => {
        dropDeal(g, id)
        const b = structuredClone(d.business!)
        b.id = newId(g, 'biz')
        b.invested = d.price
        b.paidIn = d.price
        b.founded = g.character.age
        g.businesses.push(b)
      },
    }
  }
  if (d.kind === 'art') {
    return {
      text: `You bought ${d.label} privately for ${fmtMoney(d.price)}.`,
      tone: 'good',
      money: -d.price,
      stats: { happiness: 4 },
      apply: (g) => {
        dropDeal(g, id)
        g.lifestyle.items.push({ id: newId(g, 'art'), kind: 'art', name: d.label, category: 'art', value: d.art!.value, boughtFor: d.price, since: g.character.age })
      },
    }
  }
  if (d.kind === 'find') {
    const def = LUXURY[d.item!]
    return {
      text: `You bought the ${d.label} privately for ${fmtMoney(d.price)}.`,
      tone: 'good',
      money: -d.price,
      stats: { happiness: 5 },
      apply: (g) => {
        dropDeal(g, id)
        g.lifestyle.items.push({ id: newId(g, 'lux'), kind: d.item!, name: d.label, category: def.category, value: d.found!.value, boughtFor: d.price, since: g.character.age })
      },
    }
  }
  const kind = d.item!
  const def = LUXURY[kind]
  const lead = salesTerms(kind).lead
  const deposit = lead ? Math.round(def.price * DEPOSIT) : def.price
  return {
    text: lead
      ? `You confirmed your ${def.make} ${def.name} allocation, paying a ${fmtMoney(deposit)} deposit. Delivery in about ${lead} year${lead > 1 ? 's' : ''}.`
      : `You took delivery of your ${def.make} ${def.name} for ${fmtMoney(def.price)}.`,
    tone: 'good',
    money: -deposit,
    stats: { happiness: 4 },
    apply: (g) => {
      dropDeal(g, id)
      if (lead) g.lifestyle.orders = [...(g.lifestyle.orders ?? []), { id: newId(g, 'order'), kind, paid: deposit, balance: def.price - deposit, readyAt: g.character.age + lead }]
      else g.lifestyle.items.push({ id: newId(g, 'lux'), kind, name: `${def.make} ${def.name}`, category: def.category, value: def.price, boughtFor: def.price, since: g.character.age })
    },
  }
}

/** Push back on a counter: they may come down, hold firm, or walk away. */
export function haggleDeal(s: GameState, rng: Rng, id: string): Outcome | null {
  const d = dealOf(s, id)
  if (!d || !d.counter || d.haggled) return null
  const who = chiefName(s)
  const roll = rng.next()
  const odds = haggleOdds(chiefSkill(s))
  if (roll < odds) {
    const price = round(d.price * rng.float(0.85, 0.93), 10_000)
    return { text: `${who} pushed back and they came down to ${fmtMoney(price)}.`, tone: 'good', apply: (g) => void Object.assign(dealOf(g, id)!, { price, haggled: true }) }
  }
  if (roll < odds + 0.25) return { text: `${who} pushed back, but they won't move from ${fmtMoney(d.price)}.`, tone: 'neutral', apply: (g) => void (dealOf(g, id)!.haggled = true) }
  return { text: `${who} pushed back and the seller walked away.`, tone: 'bad', apply: (g) => dropDeal(g, id) }
}

export function walkAway(s: GameState, id: string): Outcome | null {
  const d = dealOf(s, id)
  if (!d) return null
  return { text: `You passed on ${d.label}.`, tone: 'neutral', apply: (g) => dropDeal(g, id) }
}

// ---------- 5. Land assembly ----------

/** Your own vacant lots that can grow by buying the neighbors. */
export const assemblyTargets = (s: GameState) => s.properties.filter((p) => p.kind === 'land' && !p.build && !p.campus && !!p.city && neighborhoods(p.city).includes(p.location))

/** How many more acres the neighbors around a lot add up to. */
export const assemblyRoom = (s: GameState, id: string) => {
  const p = s.properties.find((x) => x.id === id)
  return p?.city ? Math.max(0, Math.floor((landLimit(p.city, p.location) - p.acres) * 100) / 100) : 0
}

/** A quiet assembly: no broker fee, half the usual premium, and fewer holdouts, since sellers don't know who's buying. */
export function assemblyQuote(s: GameState, id: string, acres: number) {
  const p = s.properties.find((x) => x.id === id)
  if (!p?.city) return null
  const q = landQuote({ ...s, money: Infinity }, p.city, p.location, acres, p.zoning ?? 'residential')
  const premium = q.premium * (1 - chiefSkill(s) / 150)
  const total = Math.round(q.perAcre * acres * (1 + premium))
  return { perAcre: q.perAcre, premium, total, holdoutRisk: q.holdoutRisk / 2, normal: q.total }
}

export function assemblyProblem(s: GameState, id: string, acres: number): string | null {
  const why = busy(s)
  if (why) return why
  const p = assemblyTargets(s).find((x) => x.id === id)
  if (!p) return 'Pick a vacant lot you own.'
  if (!(acres >= MIN_PARCEL)) return `At least ${MIN_PARCEL} acres.`
  if (acres > assemblyRoom(s, id)) return `Only about ${assemblyRoom(s, id).toLocaleString('en-US')} more acres around it could ever be bought.`
  const q = assemblyQuote(s, id, acres)!
  if (s.money < q.total) return `Needs ${fmtMoney(q.total)} in cash.`
  return null
}

export function assembleLand(s: GameState, rng: Rng, id: string, acres: number): Outcome | null {
  if (assemblyProblem(s, id, acres)) return null
  const p = s.properties.find((x) => x.id === id)!
  const q = assemblyQuote(s, id, acres)!
  const got = !q.holdoutRisk || !rng.chance(0.5) ? acres : Math.max(MIN_PARCEL, Math.round(acres * (1 - rng.next() * q.holdoutRisk) * 100) / 100)
  const cost = Math.round(q.total * (got / acres))
  return {
    text: `${chiefName(s)} quietly bought out the neighbors through a shell company. Your lot at ${p.address} grew by ${got} acres${got < acres ? ` (a few owners held out)` : ''} for ${fmtMoney(cost)}, about ${fmtMoney(Math.max(0, Math.round(q.normal * (got / acres)) - cost))} less than a broker would have cost.`,
    tone: 'good',
    money: -cost,
    apply: (g) => {
      spendErrand(g)
      const lot = g.properties.find((x) => x.id === id)!
      lot.acres = Math.round((lot.acres + got) * 100) / 100
      lot.boughtFor += cost
      lot.value = appraise(lot, g.market.index)
    },
  }
}

// ---------- 6. Introductions ----------

export const INTRO_TIERS = [
  { label: 'Millionaire ($15M-$250M)', tier: 2, standing: 0 },
  { label: 'Big money ($150M-$3B)', tier: 3, standing: 30 },
  { label: 'Billionaire ($1.5B+)', tier: 4, standing: 50 },
]

export function introProblem(s: GameState, circle: Circle, tier: number, standing: number): string | null {
  const why = busy(s)
  if (why) return why
  if (!CIRCLES[circle]) return 'Pick a circle.'
  const t = INTRO_TIERS.find((x) => x.tier === tier)
  if (!t) return 'Pick who to meet.'
  if (standing + chiefSkill(s) / 4 < t.standing) return 'Out of reach for now. Raise your social standing first.'
  return null
}

/** Your chief of staff arranges a meeting with someone specific. */
export function arrangeIntro(s: GameState, rng: Rng, circle: Circle, tier: number, standing: number): Outcome | null {
  if (introProblem(s, circle, tier, standing)) return null
  const chance = clamp(0.55 + (chiefSkill(s) - 50) / 150 + (standing - INTRO_TIERS.find((x) => x.tier === tier)!.standing) / 200, 0.2, 0.95)
  const who = chiefName(s)
  if (!rng.chance(chance)) return { text: `${who} reached out, but they didn't make time for you this year.`, tone: 'bad', apply: (g) => spendErrand(g) }
  const c = introduce(s, rng, circle, tier, `through ${who}`)
  return {
    text: `${who} set up a private lunch with ${c.name}, ${aOrAnWord(c.title)} worth about ${fmtMoney(c.worth)}. You hit it off.`,
    tone: 'good',
    stats: { happiness: 2 },
    apply: (g) => {
      spendErrand(g)
      addContact(g, { ...c, id: newId(g, 'c'), closeness: 40 + Math.round(chiefSkill(g) / 10) })
    },
  }
}

// ---------- 7 and 8. Damage control and your people ----------

/** Execs graded D or F last year, or with weak skill, across your companies. */
export function underperformers(s: GameState) {
  const out: { businessId: string; business: string; role: ExecRole; name: string; skill: number; grade?: string }[] = []
  for (const b of s.businesses)
    for (const [role, e] of Object.entries(b.execs) as [ExecRole, NonNullable<Business['execs'][ExecRole]>][])
      if (e && (e.grade === 'D' || e.grade === 'F' || e.skill < 50)) out.push({ businessId: b.id, business: b.name, role, name: e.name, skill: e.skill, grade: e.grade })
  return out
}

export function shakeupProblem(s: GameState, businessId: string): string | null {
  const why = busy(s)
  if (why) return why
  const b = s.businesses.find((x) => x.id === businessId)
  if (!b) return 'No such company.'
  if (!underperformers(s).some((u) => u.businessId === businessId)) return 'Everyone there is pulling their weight.'
  if (b.board && b.ownership < 0.5 && !b.ceo) return 'The board, not you, picks this team.'
  return null
}

/** Your chief of staff replaces the weak executives at one company with better hires, paying severance. */
export function shakeup(s: GameState, rng: Rng, businessId: string): Outcome | null {
  if (shakeupProblem(s, businessId)) return null
  const b = s.businesses.find((x) => x.id === businessId)!
  const weak = underperformers(s).filter((u) => u.businessId === businessId)
  const severance = weak.reduce((sum, u) => sum + Math.round((b.execs[u.role]?.salary ?? 0) * 0.5), 0)
  const floor = 55 + Math.round(chiefSkill(s) / 5)
  const hires = weak.map((u) => {
    const skill = Math.min(97, rng.int(floor, floor + 25))
    return { role: u.role, old: u.name, exec: { name: execName(rng), skill, salary: execSalary(b, skill), trait: randomTrait(rng), since: s.character.age } }
  })
  return {
    text: `${chiefName(s)} ran a search at ${b.name}: ${hires.map((h) => `${h.old} out, ${h.exec.name} in (skill ${h.exec.skill})`).join('; ')}. Severance cost ${fmtMoney(severance)}.`,
    tone: 'good',
    money: -severance,
    apply: (g) => {
      spendErrand(g)
      const x = g.businesses.find((y) => y.id === businessId)!
      for (const h of hires) {
        const old = x.execs[h.role]
        if (old) onFire(x, old)
        x.execs[h.role] = h.exec
      }
    },
  }
}

/** Each birthday: limits the damage from a bad year in the press, and flags weak executives. */
export function chiefTick(s: GameState) {
  const c = chiefOf(s)
  if (!c || !s.lifestyle.chief) {
    if (s.lifestyle.chief) s.lifestyle.chief.image = s.renown.image
    return
  }
  const before = c.image ?? s.renown.image
  const drop = before - s.renown.image
  if (drop >= 3) {
    const back = Math.round(drop * (0.2 + c.skill / 200))
    if (back > 0) {
      s.renown.image = clamp(s.renown.image + back)
      addLog(s, `${chiefName(s)} handled the fallout from a rough year in the press and won back ${back} points of your public image.`, 'good')
    }
  }
  s.lifestyle.chief.image = s.renown.image
  const weak = underperformers(s)
  if (weak.length)
    addLog(
      s,
      `${chiefName(s)} flagged ${weak.length} executive${weak.length > 1 ? 's' : ''} who aren't pulling their weight: ${weak
        .slice(0, 3)
        .map((u) => `${u.name} at ${u.business}${u.grade ? ` (grade ${u.grade})` : ''}`)
        .join(', ')}${weak.length > 3 ? ' and more' : ''}.`,
      'neutral',
    )
  // Deals lapse at the birthday.
  s.lifestyle.chief.deals = (s.lifestyle.chief.deals ?? []).filter((d) => d.year === yearOf(s))
}

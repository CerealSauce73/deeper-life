// Commissioning a custom yacht, the way the very rich really do it: pick a yard, a length, a designer and
// what goes on board, then pay in stages while it's built over several years. The finished yacht joins your
// fleet like any other, with crew, cruises, charters and refits.

import { registerKind, unregisterKind, LUXURY, type LuxuryDef } from './luxury'
import type { GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'
import type { Rng } from './rng'

export type YardId = 'lurssen' | 'feadship' | 'oceanco' | 'benetti' | 'amels' | 'heesen' | 'abeking' | 'royal_huisman'
export type DesignerId = 'house' | 'oino' | 'winch' | 'langton' | 'starck'
export type YachtFeature = 'helipad' | 'two_helipads' | 'submarine' | 'beach_club' | 'pool' | 'spa' | 'cinema' | 'ice_class' | 'tender_garage' | 'hospital'

export const YARDS: Record<YardId, { name: string; country: string; minM: number; maxM: number; price: number; speed: number; resale: number; sail?: boolean; blurb: string }> = {
  lurssen: { name: 'Lürssen', country: 'Germany', minM: 60, maxM: 200, price: 1.1, speed: 1, resale: 1.05, blurb: 'Builds the biggest yachts on Earth: Azzam, Dilbar, Al Said.' },
  feadship: { name: 'Feadship', country: 'Netherlands', minM: 40, maxM: 125, price: 1.18, speed: 1.05, resale: 1.12, blurb: 'The best-built yachts afloat. They hold their value.' },
  oceanco: { name: 'Oceanco', country: 'Netherlands', minM: 70, maxM: 145, price: 1.08, speed: 1, resale: 1.03, blurb: 'Bold gigayachts like Koru and Black Pearl.' },
  abeking: { name: 'Abeking & Rasmussen', country: 'Germany', minM: 45, maxM: 110, price: 1, speed: 1, resale: 1, blurb: 'Quiet, rugged expedition yachts.' },
  amels: { name: 'Amels', country: 'Netherlands', minM: 50, maxM: 100, price: 0.95, speed: 0.9, resale: 1, blurb: 'Proven designs you can customize, delivered sooner.' },
  heesen: { name: 'Heesen', country: 'Netherlands', minM: 40, maxM: 85, price: 0.92, speed: 0.85, resale: 0.97, blurb: 'Fast aluminum yachts, built quickly.' },
  benetti: { name: 'Benetti', country: 'Italy', minM: 40, maxM: 110, price: 0.85, speed: 0.9, resale: 0.92, blurb: 'Italian flair for less money.' },
  royal_huisman: { name: 'Royal Huisman', country: 'Netherlands', minM: 40, maxM: 95, price: 1.25, speed: 1.15, resale: 1.08, sail: true, blurb: 'The great sailing yachts, like Sea Eagle II.' },
}

export const DESIGNERS: Record<DesignerId, { name: string; cost: number; status: number; resale: number; blurb: string }> = {
  house: { name: "The yard's own designers", cost: 0, status: 0, resale: 0, blurb: 'Handsome and safe.' },
  oino: { name: 'Espen Øino', cost: 0.05, status: 3, resale: 0.03, blurb: 'Drew many of the largest yachts ever built.' },
  winch: { name: 'Winch Design', cost: 0.05, status: 3, resale: 0.03, blurb: 'Elegant interiors for the very top owners.' },
  langton: { name: 'Reymond Langton', cost: 0.04, status: 2, resale: 0.02, blurb: 'Grand, glamorous rooms.' },
  starck: { name: 'Philippe Starck', cost: 0.08, status: 5, resale: -0.02, blurb: 'Unmistakable, love-it-or-hate-it, like Venus and A.' },
}

export const FEATURES: Record<YachtFeature, { name: string; minM: number; cost: number; share: number; status: number; joy: number; blurb: string }> = {
  helipad: { name: 'Helipad', minM: 55, cost: 6e6, share: 0, status: 3, joy: 0, blurb: 'Fly on and off the boat.' },
  two_helipads: { name: 'Second helipad and hangar', minM: 100, cost: 18e6, share: 0, status: 3, joy: 0, blurb: 'A hangar below deck, like Azzam and Eclipse.' },
  submarine: { name: 'Private submarine', minM: 80, cost: 25e6, share: 0, status: 4, joy: 2, blurb: 'Dive to 300 m with guests.' },
  beach_club: { name: 'Beach club', minM: 40, cost: 0, share: 0.03, status: 1, joy: 1, blurb: 'Fold-down terraces at the waterline.' },
  pool: { name: 'Swimming pool', minM: 50, cost: 0, share: 0.04, status: 2, joy: 1, blurb: 'A real pool, not a hot tub.' },
  spa: { name: 'Spa and gym', minM: 45, cost: 0, share: 0.02, status: 1, joy: 1, blurb: 'Hammam, massage room and a trainer.' },
  cinema: { name: 'Cinema', minM: 50, cost: 0, share: 0.015, status: 1, joy: 1, blurb: 'Twelve seats and a real projector.' },
  ice_class: { name: 'Ice-class expedition hull', minM: 50, cost: 0, share: 0.08, status: 2, joy: 1, blurb: 'Antarctica and the Northwest Passage.' },
  tender_garage: { name: 'Tender garage and toys', minM: 40, cost: 3e6, share: 0, status: 1, joy: 1, blurb: 'Chase boats, jet skis, foils and a limo tender.' },
  hospital: { name: 'Medical suite', minM: 70, cost: 4e6, share: 0, status: 0, joy: 0, blurb: 'An operating room and a doctor on board.' },
}

/** The largest private yacht afloat today, Azzam. */
export const WORLD_RECORD_M = 180

export interface YachtBuild {
  id: string
  name: string
  yard: YardId
  meters: number
  designer: DesignerId
  features: YachtFeature[]
  price: number
  paid: number
  /** Years left until delivery. */
  yearsLeft: number
  years: number
  /** The finished yacht in your things, once delivered. */
  itemId?: string
}

export interface YachtPlan {
  name: string
  yard: YardId
  meters: number
  designer: DesignerId
  features: YachtFeature[]
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step
export const builds = (s: GameState) => s.lifestyle.yachtBuilds ?? []
export const kindOf = (b: YachtBuild) => `cy_${b.id}`

/** Hull and fit-out: about $30M for 40 m, $250M for 100 m and close to $1B for 180 m, before extras. */
export function quoteYacht(p: YachtPlan) {
  const y = YARDS[p.yard]
  const hull = 30e6 * (p.meters / 40) ** 2.3 * y.price
  const share = p.features.reduce((a, f) => a + FEATURES[f].share, 0) + DESIGNERS[p.designer].cost
  const extras = p.features.reduce((a, f) => a + FEATURES[f].cost, 0)
  const price = roundTo(hull * (1 + share) + extras, 1e6)
  const years = Math.max(2, Math.round((2 + p.meters / 40) * y.speed))
  return { price, years, deposit: roundTo(price * 0.2, 1e5), yearly: roundTo((price * 0.8) / years, 1e5) }
}

export function yachtProblem(s: GameState, p: YachtPlan): string | null {
  const y = YARDS[p.yard]
  if (!y || !DESIGNERS[p.designer]) return 'Pick a yard and designer'
  if (s.character.age < 18) return 'You need to be 18'
  if (!p.name.trim() || p.name.length > 30) return 'Name her'
  if (!(p.meters >= y.minM && p.meters <= y.maxM)) return `${y.name} builds ${y.minM}-${y.maxM} m`
  for (const f of p.features) {
    if (!FEATURES[f]) return 'Unknown feature'
    if (p.meters < FEATURES[f].minM) return `${FEATURES[f].name} needs ${FEATURES[f].minM} m or more`
    if (y.sail && ['helipad', 'two_helipads', 'pool'].includes(f)) return `No ${FEATURES[f].name.toLowerCase()} on a sailing yacht`
  }
  if (p.features.includes('two_helipads') && !p.features.includes('helipad')) return 'The second helipad needs the first'
  if (builds(s).some((b) => b.yearsLeft > 0 && b.yard === p.yard)) return `${y.name} is already building one for you`
  const q = quoteYacht(p)
  if (s.money < q.deposit) return `Needs ${fmtMoney(q.deposit)} for the deposit`
  return null
}

/** What the finished yacht is, as a catalog entry so the fleet, crew and charters treat it like any other. */
export function yachtDef(b: YachtBuild): LuxuryDef {
  const y = YARDS[b.yard]
  const crew = Math.max(6, Math.round(b.meters * 0.38))
  const extras = b.features.map((f) => FEATURES[f].name.toLowerCase())
  const status = Math.min(70, 18 + Math.round(b.meters / 4) + b.features.reduce((a, f) => a + FEATURES[f].status, 0) + DESIGNERS[b.designer].status)
  return {
    category: 'boat',
    make: y.name,
    name: `${b.meters}m ${y.sail ? 'sailing yacht' : b.meters >= 90 ? 'gigayacht' : 'superyacht'} ${b.name}`,
    price: b.price,
    specs: `${Math.round(b.meters * 3.28).toLocaleString('en-US')} ft · built for you${extras.length ? ` · ${extras.join(' · ')}` : ''} · crew of ${crew}`,
    blurb: `Commissioned from ${y.name}, ${y.country}.${b.meters > WORLD_RECORD_M ? ' The largest private yacht ever built.' : ''}`,
    drift: -0.06 + (y.resale - 1) * 0.3 + DESIGNERS[b.designer].resale,
    swing: 0.05,
    upkeep: 0.06,
    crew: crew * 300_000,
    status,
    happiness: Math.min(12, 8 + Math.round(b.features.reduce((a, f) => a + FEATURES[f].joy, 0) / 2)),
  }
}

/** Keeps every commissioned yacht in the catalog for this life, and nobody else's. */
export function syncYachts(s: GameState) {
  const want = new Set(builds(s).map(kindOf))
  for (const k of Object.keys(LUXURY)) if (k.startsWith('cy_') && !want.has(k)) unregisterKind(k)
  for (const b of builds(s)) registerKind(kindOf(b), yachtDef(b), { dealer: false, direct: false })
}

export const isCustomYacht = (kind: string) => kind.startsWith('cy_')

export function commissionYacht(s: GameState, p: YachtPlan): Outcome | null {
  if (yachtProblem(s, p)) return null
  const q = quoteYacht(p)
  const y = YARDS[p.yard]
  const record = p.meters > WORLD_RECORD_M
  return {
    text: `You signed with ${y.name} to build ${p.name.trim()}, a ${p.meters} m yacht, for ${fmtMoney(q.price)}. You paid a ${fmtMoney(q.deposit)} deposit; the rest is due in stages over the ${q.years} years it takes to build.${record ? ' When she launches she will be the largest private yacht in the world.' : ''}`,
    tone: 'good',
    money: -q.deposit,
    stats: { happiness: 4 },
    apply: (g) => {
      const b: YachtBuild = {
        id: newId(g, 'yb'),
        name: p.name.trim(),
        yard: p.yard,
        meters: p.meters,
        designer: p.designer,
        features: [...p.features],
        price: q.price,
        paid: q.deposit,
        yearsLeft: q.years,
        years: q.years,
      }
      g.lifestyle.yachtBuilds = [...builds(g), b]
      registerKind(kindOf(b), yachtDef(b), { dealer: false, direct: false })
      if (record) g.renown.fame = clamp(g.renown.fame + 3)
    },
  }
}

/** Walks away from a build: the yard keeps what you've paid. */
export function cancelYacht(s: GameState, id: string): Outcome | null {
  const b = builds(s).find((x) => x.id === id)
  if (!b || !b.yearsLeft) return null
  return {
    text: `You canceled ${b.name}. ${YARDS[b.yard].name} keeps the ${fmtMoney(b.paid)} you paid and will finish her for someone else.`,
    tone: 'bad',
    apply: (g) => {
      g.lifestyle.yachtBuilds = builds(g).filter((x) => x.id !== id)
      unregisterKind(kindOf(b))
    },
  }
}

/** Yearly: a stage payment and a year of building. Delivery adds the yacht to your fleet. Returns the payments, which the year's books take out. */
export function yachtYardTick(s: GameState, rng: Rng): number {
  let spent = 0
  for (const b of builds(s)) {
    if (!b.yearsLeft) continue
    const due = b.yearsLeft === 1 ? b.price - b.paid : Math.min(b.price - b.paid, roundTo((b.price * 0.8) / b.years, 1e5))
    if (s.money - spent < due) {
      addLog(s, `You missed a stage payment on ${b.name}. ${YARDS[b.yard].name} stopped work for a year.`, 'bad')
      continue
    }
    b.paid += due
    spent += due
    // Big custom builds run late more often than not.
    if (b.yearsLeft > 1 && rng.chance(0.12 + b.meters / 1000)) {
      addLog(
        s,
        `${YARDS[b.yard].name} pushed ${b.name}'s delivery back a year: ${rng.pick(['the engines arrived late', 'the owner’s deck had to be rebuilt', 'sea trials found a vibration', 'the interior joinery fell behind', 'a supplier went bust'])}.`,
        'bad',
      )
      continue
    }
    b.yearsLeft -= 1
    if (b.yearsLeft) continue
    const d = yachtDef(b)
    registerKind(kindOf(b), d, { dealer: false, direct: false })
    // A one-off is worth less the day it's delivered than it cost: nobody else wanted exactly this boat.
    const value = Math.round(b.price * 0.85 * YARDS[b.yard].resale)
    const itemId = newId(s, 'lux')
    s.lifestyle.items.push({ id: itemId, kind: kindOf(b), name: `${b.name} (${b.meters}m ${YARDS[b.yard].name})`, category: 'boat', value, boughtFor: b.price, since: s.character.age })
    b.itemId = itemId
    s.stats.happiness = clamp(s.stats.happiness + 8)
    s.renown.fame = clamp(s.renown.fame + (b.meters > WORLD_RECORD_M ? 8 : b.meters >= 100 ? 4 : 2))
    addLog(
      s,
      `${b.name} was delivered by ${YARDS[b.yard].name} after years of work. ${b.meters > WORLD_RECORD_M ? 'She is the largest private yacht in the world. ' : ''}Her crew is waiting in Yachts & jets.`,
      'good',
    )
  }
  return spent
}

export type YardAction = ({ type: 'yacht_commission' } & YachtPlan) | { type: 'yacht_cancel'; id: string }
export const YARD_TYPES = ['yacht_commission', 'yacht_cancel']

export function yardAction(s: GameState, a: YardAction): Outcome | null {
  if (a.type === 'yacht_cancel') return cancelYacht(s, a.id)
  const { type: _t, ...plan } = a
  void _t
  return commissionYacht(s, plan)
}

/** Takes every commissioned yacht out of the catalog, for tests and a fresh life. */
export function unregisterAll() {
  for (const k of Object.keys(LUXURY)) if (k.startsWith('cy_')) unregisterKind(k)
}

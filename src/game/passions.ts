import { usable } from './garage'
import { LUXURY } from './luxury'
import { WORLD, worldRng, type Rng } from './rng'
import type { GameState, LuxuryItem, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'

// Passions rich people spend real money on: a racing stable, elite car shows and rallies, and space.
//
// Racehorses: buy at the big sales (Keeneland, Saratoga, the 2-year-old sales), pick a trainer,
// race at 2-5. A great 3-year-old runs the Triple Crown; older stars run the Breeders' Cup and
// the Dubai World Cup. Colts that win big retire to stud and earn fees for years; fillies become
// broodmares whose foals sell at the yearling sales. Most horses never earn their keep.
//
// Concours and rallies: Pebble Beach, Villa d'Este and the Mille Miglia only take the best cars.
// A full restoration costs real money but wins more, and a Best of Show adds to the car's value.
//
// Space: suborbital hops, a week in orbit, or a private trip around the Moon.

export type Sex = 'colt' | 'filly'
export type Trainer = 'regional' | 'top' | 'hall'
export type HorseStatus = 'racing' | 'stud' | 'broodmare'

export interface Horse {
  id: string
  name: string
  sex: Sex
  sire: string
  /** Your age the year the horse was born. */
  born: number
  /** Hidden ability 0-100. Racing reveals it as a rating. */
  talent: number
  /** Pedigree 0-100: what the sale catalog says. */
  pedigree: number
  trainer: Trainer
  status: HorseStatus
  boughtFor: number
  value: number
  starts: number
  wins: number
  /** Grade 1 wins: the races that make a horse's name. */
  g1: number
  earnings: number
  /** Big wins, for the record. */
  titles: string[]
  /** Known once it has raced. */
  rating?: number
  studFee?: number
  lastProfit?: number
  hurt?: boolean
}

export interface HorseLot {
  id: string
  name: string
  sex: Sex
  sire: string
  age: number
  pedigree: number
  talent: number
  price: number
  sale: string
}

export interface Passions {
  horses: Horse[]
  lots: HorseLot[]
  /** Space flights you've taken, by id. */
  flights: string[]
  /** Best of Show and rally wins, for the record. */
  trophies: string[]
}

export const passionsOf = (s: GameState): Passions => s.passions ?? { horses: [], lots: [], flights: [], trophies: [] }
const ensure = (g: GameState) => (g.passions ??= { horses: [], lots: [], flights: [], trophies: [] })
export const horseAge = (s: GameState, h: Horse) => s.character.age - h.born

// ---------- Racehorses ----------

/** Real stallions and roughly what their foals bring. */
const SIRES: [string, number][] = [
  ['Into Mischief', 95],
  ['Gun Runner', 92],
  ['Curlin', 88],
  ['Tapit', 86],
  ['Justify', 85],
  ['Quality Road', 84],
  ['Not This Time', 82],
  ['Constitution', 78],
  ['Uncle Mo', 80],
  ['Munnings', 70],
  ['Practical Joke', 72],
  ['Union Rags', 68],
  ['Bolt d’Oro', 66],
  ['Twirling Candy', 64],
  ['Mendelssohn', 58],
  ['Klimt', 50],
]

const NAMES = [
  'Midnight Ledger',
  'Copper Crown',
  'Silent Partner',
  'Golden Hour',
  'Dynasty Road',
  'Iron Will',
  'Wildcat Bay',
  'Northern Echo',
  'Royal Decree',
  'Tax Shelter',
  'Bluegrass Baron',
  'Velvet Storm',
  'High Society',
  'Market Maker',
  'Lucky Strike',
  'Quiet Money',
  'Grand Design',
  'Saratoga Sun',
  'Diamond Dust',
  'Hostile Bid',
  'Rolling Thunder',
  'Bold Venture',
  'Private Equity',
  'Starlight Run',
  'Cash Flow',
  'Empire State',
  'Moonlit Mile',
  'Silver Spoon',
  'Brave Heart',
  'Fast Company',
  'Blue Chip',
  'Crimson Tide',
  'Paper Tiger',
  'Thunder Road',
  'Lady Liberty',
  'Southern Belle',
  'Night Owl',
  'First Edition',
  'Old Money',
  'New Money',
]

export const SALES = [
  { id: 'keeneland', label: 'Keeneland September Yearling Sale', age: 1, lots: 6, lo: 60_000, hi: 1_800_000 },
  { id: 'saratoga', label: 'Fasig-Tipton Saratoga Select Yearlings', age: 1, lots: 3, lo: 300_000, hi: 3_500_000 },
  { id: 'obs', label: 'OBS 2-Year-Olds in Training', age: 2, lots: 4, lo: 80_000, hi: 900_000 },
]

export const TRAINERS: Record<Trainer, { label: string; cost: number; edge: number; blurb: string }> = {
  regional: { label: 'Regional trainer', cost: 45_000, edge: 0, blurb: 'Day rate, vet and shipping at a smaller track.' },
  top: { label: 'Top trainer', cost: 95_000, edge: 4, blurb: 'A big barn at Saratoga and Keeneland with the best jockeys.' },
  hall: { label: 'Hall of Fame trainer', cost: 160_000, edge: 8, blurb: 'The barn that wins the Derby. They pick the races and the jockey.' },
}

/** What a horse would sell for today. */
export function horseValue(s: GameState, h: Horse): number {
  if (h.status === 'stud') return Math.round((h.studFee ?? 0) * 110 * 3.5)
  if (h.status === 'broodmare') return Math.round(40_000 + Math.max(0, (h.rating ?? h.talent) - 50) ** 2 * 900 + h.g1 * 600_000)
  const age = horseAge(s, h)
  const known = h.rating ?? (h.pedigree + h.talent) / 2
  const base = 15_000 + Math.max(0, known - 40) ** 2.4 * 45
  return Math.round(base * (age >= 5 ? 0.6 : 1) * (h.hurt ? 0.4 : 1) + h.g1 * 1_500_000)
}

function makeLots(s: GameState, rng: Rng): HorseLot[] {
  const used = new Set(passionsOf(s).horses.map((h) => h.name))
  const out: HorseLot[] = []
  for (const sale of SALES)
    for (let i = 0; i < sale.lots; i++) {
      const [sire, sireRank] = rng.pick(SIRES)
      const pedigree = clamp(sireRank - 15 + rng.int(-10, 15))
      // The sale price follows the catalog; the talent only loosely does.
      const talent = clamp(Math.round(pedigree * 0.55 + rng.int(10, 55)))
      const price = Math.round((sale.lo + (sale.hi - sale.lo) * Math.min(1, Math.max(0, (pedigree - 40) / 60)) ** 2 * rng.float(0.7, 1.3)) / 5000) * 5000
      let name = rng.pick(NAMES)
      if (used.has(name)) name = `${name} ${['II', 'III', 'Too', 'Again'][rng.int(0, 3)]}`
      used.add(name)
      out.push({
        id: `lot${s.character.age}_${sale.id}_${i}`,
        name,
        sex: rng.chance(0.55) ? 'colt' : 'filly',
        sire,
        age: sale.age,
        pedigree,
        talent,
        price: Math.max(sale.lo, price),
        sale: sale.label,
      })
    }
  return out.sort((a, b) => b.price - a.price)
}

export function buyHorse(s: GameState, lotId: string): Outcome | null {
  const lot = passionsOf(s).lots.find((l) => l.id === lotId)
  if (!lot || s.character.age < 21 || s.money < lot.price) return null
  return {
    text: `You bought ${lot.name}, a ${lot.age === 1 ? 'yearling' : '2-year-old'} ${lot.sex} by ${lot.sire}, for ${fmtMoney(lot.price)} at the ${lot.sale}. Your trainer thinks ${lot.sex === 'colt' ? 'he' : 'she'} could be anything. They always do.`,
    tone: 'good',
    money: -lot.price,
    stats: { happiness: 5 },
    apply: (g) => {
      const p = ensure(g)
      p.lots = p.lots.filter((l) => l.id !== lotId)
      p.horses.push({
        id: newId(g, 'horse'),
        name: lot.name,
        sex: lot.sex,
        sire: lot.sire,
        born: g.character.age - lot.age,
        talent: lot.talent,
        pedigree: lot.pedigree,
        trainer: 'top',
        status: 'racing',
        boughtFor: lot.price,
        value: lot.price,
        starts: 0,
        wins: 0,
        g1: 0,
        earnings: 0,
        titles: [],
      })
    },
  }
}

export function setTrainer(s: GameState, id: string, trainer: Trainer): Outcome | null {
  const h = passionsOf(s).horses.find((x) => x.id === id)
  if (!h || h.status !== 'racing' || h.trainer === trainer || !TRAINERS[trainer]) return null
  return {
    text: `${h.name} moved to a ${TRAINERS[trainer].label.toLowerCase()}'s barn.`,
    tone: 'neutral',
    apply: (g) => void (ensure(g).horses.find((x) => x.id === id)!.trainer = trainer),
  }
}

export function retireProblem(s: GameState, h: Horse): string | null {
  if (h.status !== 'racing') return 'Already retired'
  if (horseAge(s, h) < 3 && !h.hurt) return 'Too young to retire'
  return null
}

/** Studs and broodmares: a colt with big wins earns fees; a filly makes foals. */
export function studFeeFor(h: Horse): number {
  const r = h.rating ?? h.talent
  if (h.sex !== 'colt') return 0
  const fee = Math.max(0, r - 60) ** 2 * 120 + h.g1 * 30_000
  return Math.round(Math.min(250_000, Math.max(5_000, fee)) / 2500) * 2500
}

export function retireHorse(s: GameState, id: string): Outcome | null {
  const h = passionsOf(s).horses.find((x) => x.id === id)
  if (!h || retireProblem(s, h)) return null
  const fee = studFeeFor(h)
  return {
    text:
      h.sex === 'colt'
        ? `${h.name} retired to stud at a Kentucky farm, standing for ${fmtMoney(fee)} a mare. About 110 mares a year will visit.`
        : `${h.name} retired to be a broodmare. Her foals will go to the yearling sales.`,
    tone: 'good',
    apply: (g) => {
      const x = ensure(g).horses.find((y) => y.id === id)!
      x.status = x.sex === 'colt' ? 'stud' : 'broodmare'
      if (x.sex === 'colt') x.studFee = fee
      x.value = horseValue(g, x)
    },
  }
}

export function sellHorse(s: GameState, rng: Rng, id: string): Outcome | null {
  const h = passionsOf(s).horses.find((x) => x.id === id)
  if (!h) return null
  const price = Math.round(horseValue(s, h) * rng.float(0.8, 1.15))
  return {
    text: `${h.name} sold for ${fmtMoney(price)}${price >= h.boughtFor ? `, ${fmtMoney(price - h.boughtFor)} more than you paid` : ''}.`,
    tone: price >= h.boughtFor ? 'good' : 'neutral',
    money: price,
    capitalGain: price - h.boughtFor,
    apply: (g) => void (ensure(g).horses = ensure(g).horses.filter((x) => x.id !== id)),
  }
}

const BIG_RACES = [
  { name: 'Kentucky Derby', ages: [3], min: 78, purse: 3_100_000, fame: 8 },
  { name: 'Preakness Stakes', ages: [3], min: 78, purse: 1_200_000, fame: 4 },
  { name: 'Belmont Stakes', ages: [3], min: 78, purse: 1_200_000, fame: 4 },
  { name: "Breeders' Cup Classic", ages: [3, 4, 5], min: 82, purse: 3_600_000, fame: 6 },
  { name: 'Dubai World Cup', ages: [4, 5], min: 84, purse: 6_960_000, fame: 6 },
]

/** One year of racing for a horse. Returns purse money. */
function raceYear(s: GameState, rng: Rng, h: Horse): number {
  const age = horseAge(s, h)
  if (age < 2 || age > 6 || h.hurt) return 0
  // Talent shows more each year, peaking at 4.
  const peak = age === 2 ? -6 : age === 3 ? 0 : age === 4 ? 2 : age === 5 ? -2 : -8
  const form = clamp(h.talent + TRAINERS[h.trainer].edge + peak + rng.int(-6, 6))
  h.rating = Math.round(h.rating === undefined ? form : h.rating * 0.4 + form * 0.6)
  const starts = age === 2 ? 3 : 6
  // Win chance and purse by the class of race a horse this good runs in.
  const win = clamp(Math.round(10 + (form - 50) * 0.6), 5, 45) / 100
  const purse = form < 55 ? 25_000 : form < 70 ? 70_000 : form < 82 ? 250_000 : 600_000
  let money = 0
  let wins = 0
  for (let i = 0; i < starts; i++) {
    if (rng.chance(win)) {
      wins += 1
      money += purse * 0.6
    } else if (rng.chance(0.4)) money += purse * 0.15
  }
  if (form >= 82) {
    const g1 = rng.chance(win * 0.8) ? 1 : 0
    h.g1 += g1
    if (g1) h.titles.push(`Grade 1 at ${age}`)
  }
  // The big days.
  let crown = 0
  for (const r of BIG_RACES) {
    if (!r.ages.includes(age) || form < r.min) continue
    const odds = clamp(Math.round((form - r.min) * 3.5 + 6), 4, 55) / 100
    if (rng.chance(odds)) {
      money += r.purse
      wins += 1
      h.g1 += 1
      h.titles.push(`${r.name} (${s.character.birthYear + s.character.age})`)
      s.renown.fame = clamp(s.renown.fame + r.fame)
      s.stats.happiness = clamp(s.stats.happiness + 12)
      addLog(s, `${h.name} won the ${r.name}! ${fmtMoney(r.purse)} to the winner and your name on the trophy.`, 'good')
      if (r.name === 'Kentucky Derby' || r.name === 'Preakness Stakes' || r.name === 'Belmont Stakes') crown += 1
    } else if (rng.chance(0.3)) money += r.purse * 0.18
  }
  if (crown === 3) {
    h.titles.push('Triple Crown')
    s.renown.fame = clamp(s.renown.fame + 15)
    addLog(s, `${h.name} won the Triple Crown, one of only a handful of horses ever to do it.`, 'good')
  }
  h.starts += starts
  h.wins += wins
  // Horses break down. Older and harder-raced ones more often.
  if (rng.chance(0.05 + (age >= 5 ? 0.04 : 0))) {
    h.hurt = true
    addLog(s, `${h.name} came back lame from a race. ${h.sex === 'colt' ? 'His' : 'Her'} racing days are over.`, 'bad')
  }
  money = Math.round(money)
  h.earnings += money
  return money
}

/** Yearly: racing, stud fees, foals, training bills, and the next sale catalogs. */
export function passionsTick(s: GameState, rng: Rng): { income: number; expenses: number } {
  let income = 0
  let expenses = 0
  const p = s.passions
  if (s.character.age >= 21 && (s.money >= 1e6 || s.passions)) ensure(s).lots = makeLots(s, worldRng(s, WORLD.horses))
  if (!p) return { income, expenses }
  for (const h of p.horses) {
    let inc = 0
    let cost = 0
    if (h.status === 'racing') {
      // Owners get about 80% of the purse; the trainer and jockey take 10% each.
      inc = Math.round(raceYear(s, rng, h) * 0.8)
      cost = TRAINERS[h.trainer].cost + (horseAge(s, h) < 2 ? -20_000 : 0)
      if (horseAge(s, h) >= 7) h.hurt = true
    } else if (h.status === 'stud') {
      const age = horseAge(s, h)
      const mares = age > 22 ? 0 : 110
      // The farm stands him and takes its cut; fees drift with how his first foals run.
      inc = Math.round((h.studFee ?? 0) * mares * 0.65)
      if (age === 9 && h.studFee) h.studFee = Math.round((h.studFee * rng.float(0.5, 1.6)) / 2500) * 2500
      cost = 60_000
    } else {
      // A foal a year, sold as a yearling.
      const age = horseAge(s, h)
      if (age <= 20 && rng.chance(0.8)) inc = Math.round((25_000 + Math.max(0, (h.rating ?? h.talent) - 50) ** 2 * 260 + h.g1 * 150_000) * rng.float(0.5, 1.8))
      cost = 35_000 + (inc ? 40_000 : 0)
    }
    h.lastProfit = inc - cost
    income += inc
    expenses += cost
    h.value = horseValue(s, h)
  }
  // Very old horses retire to a quiet paddock and leave the books.
  p.horses = p.horses.filter((h) => horseAge(s, h) < 26)
  return { income, expenses }
}

export const horsesValue = (s: GameState) => passionsOf(s).horses.reduce((sum, h) => sum + h.value, 0)

// ---------- Concours and rallies ----------

export type Prep = 'as_is' | 'detail' | 'full'
export const PREPS: Record<Prep, { label: string; cost: number; edge: number }> = {
  as_is: { label: 'Show it as it is', cost: 0, edge: 0 },
  detail: { label: 'Concours detailing', cost: 0.01, edge: 0.06 },
  full: { label: 'Full nut-and-bolt restoration', cost: 0.06, edge: 0.15 },
}

export const SHOWS = [
  { id: 'pebble', label: 'Pebble Beach Concours d’Elegance', kind: 'concours', min: 2_000_000, fee: 5_000, odds: 0.06, bump: 0.15, fame: 4 },
  { id: 'villa', label: 'Concorso d’Eleganza Villa d’Este', kind: 'concours', min: 1_000_000, fee: 4_000, odds: 0.08, bump: 0.12, fame: 3 },
  { id: 'amelia', label: 'The Amelia Concours', kind: 'concours', min: 250_000, fee: 2_500, odds: 0.1, bump: 0.08, fame: 2 },
  { id: 'quail', label: 'The Quail, A Motorsports Gathering', kind: 'concours', min: 500_000, fee: 3_000, odds: 0.1, bump: 0.08, fame: 2 },
  { id: 'mille', label: 'Mille Miglia', kind: 'rally', min: 300_000, fee: 15_000, odds: 0.08, bump: 0.05, fame: 3 },
  { id: 'goodwood', label: 'Goodwood Revival', kind: 'rally', min: 400_000, fee: 10_000, odds: 0.1, bump: 0.04, fame: 2 },
  { id: 'copperstate', label: 'Copperstate 1000', kind: 'rally', min: 150_000, fee: 9_000, odds: 0.15, bump: 0.03, fame: 1 },
] as const
export type ShowId = (typeof SHOWS)[number]['id']

/** Only collector cars, the ones that gain value, get invited. */
export const showCars = (s: GameState) => s.lifestyle.items.filter((i) => i.category === 'car' && (LUXURY[i.kind]?.drift ?? 0) > 0)

export function showProblem(s: GameState, i: LuxuryItem | undefined, show: ShowId, prep: Prep): string | null {
  const e = SHOWS.find((x) => x.id === show)
  if (!e || !i) return 'Pick a car'
  if (!showCars(s).includes(i)) return 'Only collector cars get invited'
  if (!usable(s, i)) return 'Get it out of the shop first'
  if (i.value < e.min) return `Invitation only: cars worth ${fmtMoney(e.min)}+`
  if (s.money < e.fee + i.value * PREPS[prep].cost) return 'Not enough cash'
  return null
}

export function enterShow(s: GameState, rng: Rng, itemId: string, show: ShowId, prep: Prep): Outcome | null {
  const i = s.lifestyle.items.find((x) => x.id === itemId)
  const e = SHOWS.find((x) => x.id === show)!
  if (showProblem(s, i, show, prep)) return null
  const cost = e.fee + Math.round(i!.value * PREPS[prep].cost)
  const rare = Math.min(0.12, Math.log10(Math.max(1, i!.value / e.min)) * 0.08)
  const odds = e.odds + PREPS[prep].edge + rare
  const restored = prep === 'full' ? 0.04 : 0
  if (rng.chance(odds)) {
    const title = e.kind === 'concours' ? `Best of Show at ${e.label}` : `won the ${e.label}`
    return {
      text:
        e.kind === 'concours'
          ? `Your ${i!.name} took Best of Show at ${e.label}. Collectors will talk about this car for years.`
          : `You and your ${i!.name} won the ${e.label}. Days of mountain roads and long lunches, and a trophy at the end.`,
      tone: 'good',
      money: -cost,
      stats: { happiness: 12 },
      apply: (g) => {
        const x = g.lifestyle.items.find((y) => y.id === itemId)!
        x.value = Math.round(x.value * (1 + e.bump + restored))
        g.renown.fame = clamp(g.renown.fame + e.fame)
        ensure(g).trophies.push(`${x.name}: ${title}`)
      },
    }
  }
  if (e.kind === 'rally' && rng.chance(0.05)) {
    return {
      text: `Your ${i!.name} broke down halfway through the ${e.label}. It came home on a truck and needs serious work.`,
      tone: 'bad',
      money: -cost,
      stats: { happiness: -2 },
      apply: (g) => {
        const x = g.lifestyle.items.find((y) => y.id === itemId)!
        x.value = Math.round(x.value * (0.92 + restored))
      },
    }
  }
  const placed = rng.chance(0.4)
  return {
    text: placed ? `Your ${i!.name} won its class at ${e.label}.` : `Your ${i!.name} was a crowd favorite at ${e.label}, but the judges went another way.`,
    tone: placed ? 'good' : 'neutral',
    money: -cost,
    stats: { happiness: placed ? 7 : 4 },
    apply: (g) => {
      const x = g.lifestyle.items.find((y) => y.id === itemId)!
      x.value = Math.round(x.value * (1 + (placed ? 0.02 : 0) + restored))
    },
  }
}

// ---------- Space ----------

export const FLIGHTS = [
  {
    id: 'galactic',
    label: 'Virgin Galactic suborbital flight',
    price: 600_000,
    health: 45,
    joy: 20,
    fame: 3,
    blurb: 'A rocket plane to 50 miles up: a few minutes of weightlessness and the curve of the Earth.',
  },
  { id: 'shepard', label: 'Blue Origin New Shepard', price: 1_500_000, health: 45, joy: 22, fame: 4, blurb: 'Eleven minutes past the Kármán line in a capsule with the biggest windows in space.' },
  { id: 'orbit', label: 'Private mission to the space station', price: 70_000_000, health: 65, joy: 32, fame: 10, blurb: 'Months of training, a SpaceX Dragon and two weeks living on the ISS.' },
  {
    id: 'free_flyer',
    label: 'Your own orbital mission',
    price: 200_000_000,
    health: 65,
    joy: 35,
    fame: 14,
    blurb: 'Buy the whole Dragon for three days in orbit with your own crew, like Inspiration4.',
  },
  {
    id: 'moon',
    label: 'Private flight around the Moon',
    price: 750_000_000,
    health: 70,
    joy: 45,
    fame: 25,
    blurb: 'A week-long loop around the far side of the Moon. Only a few dozen people have ever seen it.',
  },
] as const
export type FlightId = (typeof FLIGHTS)[number]['id']

export function flightProblem(s: GameState, id: FlightId): string | null {
  const f = FLIGHTS.find((x) => x.id === id)
  if (!f) return 'No such flight'
  if (s.character.age < 18) return 'From 18'
  if (s.stats.health < f.health) return `Needs health ${f.health}+ to pass the medical`
  if (s.money < f.price) return `Costs ${fmtMoney(f.price)}`
  return null
}

export function flySpace(s: GameState, rng: Rng, id: FlightId): Outcome | null {
  if (flightProblem(s, id)) return null
  const f = FLIGHTS.find((x) => x.id === id)!
  const again = passionsOf(s).flights.includes(id)
  // Launches slip; now and then a flight is scrubbed and most of the money comes back.
  if (rng.chance(0.04))
    return {
      text: `Your ${f.label} was scrubbed after a problem on the pad. Most of the ticket was refunded, but you never got to go.`,
      tone: 'bad',
      money: -Math.round(f.price * 0.1),
      stats: { happiness: -5 },
    }
  return {
    text: `${f.blurb} You did it${again ? ' again' : ''}. Seeing the Earth from up there changed how you think about almost everything.`,
    tone: 'good',
    money: -f.price,
    stats: { happiness: again ? Math.round(f.joy / 2) : f.joy },
    apply: (g) => {
      ensure(g).flights.push(id)
      g.renown.fame = clamp(g.renown.fame + (again ? 1 : f.fame))
    },
  }
}

// ---------- Actions ----------

export type PassionAction =
  | { type: 'horse_buy'; lotId: string }
  | { type: 'horse_trainer'; horseId: string; trainer: Trainer }
  | { type: 'horse_retire'; horseId: string }
  | { type: 'horse_sell'; horseId: string }
  | { type: 'car_show'; itemId: string; show: ShowId; prep: Prep }
  | { type: 'space_flight'; flight: FlightId }

export const PASSION_TYPES = ['horse_buy', 'horse_trainer', 'horse_retire', 'horse_sell', 'car_show', 'space_flight']

/** Each show once a year, and one space flight a year. */
export function passionKey(a: PassionAction): string | null {
  if (a.type === 'car_show') return `car_show:${a.show}`
  if (a.type === 'space_flight') return 'space_flight'
  return null
}

export function passionAction(s: GameState, rng: Rng, a: PassionAction): Outcome | null {
  switch (a.type) {
    case 'horse_buy':
      return buyHorse(s, a.lotId)
    case 'horse_trainer':
      return setTrainer(s, a.horseId, a.trainer)
    case 'horse_retire':
      return retireHorse(s, a.horseId)
    case 'horse_sell':
      return sellHorse(s, rng, a.horseId)
    case 'car_show':
      return enterShow(s, rng, a.itemId, a.show, a.prep)
    case 'space_flight':
      return flySpace(s, rng, a.flight)
  }
}

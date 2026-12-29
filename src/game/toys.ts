import { buildOf, raceReady, trackScore, usable } from './garage'
import { SIZES, estatesOf, freeAcres, type Island } from './estates'
import type { GameEvent } from './events'
import { CREW_LEVELS, LUXURY } from './luxury'
import { charterSeason, charterYear } from './fleet'
import type { Rng } from './rng'
import type { GameState, LuxuryItem, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'

// Toys that pay their way: charters, races, a car museum, island festivals and villa plots.

// ---------- Charters ----------

/** Rent out a yacht or jet when you're not using it. The agency books guests and takes its cut. */
export const CHARTER = { minValue: 1_000_000, boat: 0.1, plane: 0.12, wear: 0.03, incident: 0.06 }

export const canCharter = (i: LuxuryItem) => (i.category === 'boat' || i.category === 'plane') && i.value >= CHARTER.minValue
const chartered = (s: GameState) => s.lifestyle.items.filter((i) => i.charter && canCharter(i))

/** Rough yearly take after the broker's cut, before luck: weeks for yachts, hours for jets. */
export const charterEstimate = (s: GameState, i: LuxuryItem) => charterSeason(s, i).net

export function setCharter(s: GameState, itemId: string, on: boolean): Outcome | null {
  const i = s.lifestyle.items.find((x) => x.id === itemId)
  if (!i || !canCharter(i) || !!i.charter === on || s.character.age < 18) return null
  const what = i.category === 'plane' ? 'jet' : 'yacht'
  return {
    text: on
      ? `You listed your ${i.name} with a charter agency. After the broker's cut you should clear about ${fmtMoney(charterEstimate(s, i))} a year from your ${what}.`
      : `You took your ${i.name} off the charter market. It's all yours again.`,
    tone: 'neutral',
    stats: { happiness: on ? -1 : 2 },
    apply: (g) => {
      const x = g.lifestyle.items.find((y) => y.id === itemId)!
      if (on) x.charter = true
      else delete x.charter
    },
  }
}

// ---------- Racing and car shows ----------

export type RaceMode = 'race' | 'show'
export const RACE_FEE = { race: 50_000, show: 15_000 }

const defOf = (i: LuxuryItem) => LUXURY[i.kind]
/** Fast cars race on track days; classics are judged at shows. */
export const canRace = (i: LuxuryItem) => i.category === 'car' && (!!defOf(i)?.fast || raceReady(i))
export const canShow = (i: LuxuryItem) => i.category === 'car' && (defOf(i)?.drift ?? 0) > 0

/** Better cars and a sharper, fitter driver win more. */
export function raceOdds(s: GameState, i: LuxuryItem, mode: RaceMode): number {
  const value = Math.min(0.3, Math.log10(Math.max(1, i.value / 100_000)) * 0.12)
  // On track, the build counts as much as the badge: a tuned GR86 can beat a stock supercar.
  const car = mode === 'race' ? Math.max(value * 0.7, Math.min(0.3, (trackScore(i) - 50) / 150)) : value
  if (mode === 'show') return Math.min(0.5, 0.08 + car + (s.lifestyle.museum ? 0.05 : 0))
  const driver = ((s.stats.health + s.stats.smarts) / 2 - 50) / 250
  return Math.max(0.03, Math.min(0.55, 0.08 + car * 0.6 + driver))
}

export function raceCar(s: GameState, rng: Rng, itemId: string, mode: RaceMode): Outcome | null {
  const i = s.lifestyle.items.find((x) => x.id === itemId)
  if (!i || s.character.age < 18 || s.money < RACE_FEE[mode] || !usable(s, i)) return null
  if (mode === 'race' ? !canRace(i) : !canShow(i)) return null
  const fee = RACE_FEE[mode]
  const odds = raceOdds(s, i, mode)
  if (mode === 'show') {
    if (rng.chance(odds)) {
      const prize = 50_000
      return {
        text: `Your ${i.name} won Best in Show at the Pebble Cove Concours. Collectors now call it "the ${s.character.lastName} car", and it's worth more for it.`,
        tone: 'good',
        money: prize - fee,
        stats: { happiness: 8 },
        apply: (g) => {
          const x = g.lifestyle.items.find((y) => y.id === itemId)!
          x.value = Math.round(x.value * 1.12)
          g.renown.fame = clamp(g.renown.fame + 2)
        },
      }
    }
    const placed = rng.chance(0.35)
    return {
      text: placed ? `Your ${i.name} placed in its class at the concours. A nice ribbon for the garage.` : `The judges passed over your ${i.name}. A rival's car had better paint.`,
      tone: 'neutral',
      money: -fee,
      stats: { happiness: placed ? 4 : 1 },
    }
  }
  if (rng.chance(odds)) {
    const prize = Math.round(150_000 + i.value * 0.04)
    return {
      text: `You won the Grand Prix amateur cup in your ${i.name}! ${fmtMoney(prize)} in prize money and a champagne shower.`,
      tone: 'good',
      money: prize - fee,
      stats: { happiness: 12 },
      apply: (g) => void (g.renown.fame = clamp(g.renown.fame + 4)),
    }
  }
  const crash = 0.08 + (s.stats.health < 50 ? 0.04 : 0)
  if (rng.chance(crash)) {
    const hurt = rng.int(5, 25)
    return {
      text: `You spun out at turn 9 and put your ${i.name} into the wall. The car is badly damaged, and so are you.`,
      tone: 'bad',
      money: -fee,
      stats: { health: -hurt, happiness: -6 },
      apply: (g) => {
        const x = g.lifestyle.items.find((y) => y.id === itemId)!
        x.value = Math.round(x.value * 0.5)
        x.car = { ...buildOf(x), broken: { what: 'crash damage', bill: Math.round(Math.max(8_000, x.value * 0.3)) } }
      },
    }
  }
  const podium = rng.chance(0.3)
  return {
    text: podium ? `You finished on the podium in your ${i.name}. ${fmtMoney(30_000)} and a trophy.` : `You finished mid-pack in your ${i.name}. Loud, fast and worth every penny.`,
    tone: podium ? 'good' : 'neutral',
    money: (podium ? 30_000 : 0) - fee,
    stats: { happiness: podium ? 8 : 5 },
  }
}

// ---------- Car museum ----------

export interface Museum {
  name: string
  since: number
  cost: number
  /** Visitors last year. */
  visitors: number
}

export const MUSEUM = { cost: 8_000_000, minCars: 5, upkeep: 600_000, ticket: 30, appreciation: 0.03, worth: 0.6 }

const cars = (s: GameState) => s.lifestyle.items.filter((i) => i.category === 'car')
export const museumValue = (s: GameState) => (s.lifestyle.museum ? Math.round(s.lifestyle.museum.cost * MUSEUM.worth) : 0)

export function museumProblem(s: GameState): string | null {
  if (s.lifestyle.museum) return 'You already have a museum.'
  if (s.character.age < 21) return 'You can open a museum from 21.'
  if (cars(s).length < MUSEUM.minCars) return `You need at least ${MUSEUM.minCars} cars to fill a museum.`
  if (s.money < MUSEUM.cost) return `Building one costs ${fmtMoney(MUSEUM.cost)}.`
  return null
}

export function openMuseum(s: GameState, name: string): Outcome | null {
  if (museumProblem(s)) return null
  const title = name.trim() || `The ${s.character.lastName} Collection`
  return {
    text: `${title} opened its doors with ${cars(s).length} of your cars on show. Car lovers lined up around the block.`,
    tone: 'good',
    money: -MUSEUM.cost,
    stats: { happiness: 8 },
    apply: (g) => {
      g.lifestyle.museum = { name: title, since: g.character.age, cost: MUSEUM.cost, visitors: 0 }
      g.renown.fame = clamp(g.renown.fame + 3)
      if (!g.named.includes(title)) g.named.push(title)
    },
  }
}

export function closeMuseum(s: GameState): Outcome | null {
  const m = s.lifestyle.museum
  if (!m) return null
  const price = museumValue(s)
  return {
    text: `You closed ${m.name} and sold the building for ${fmtMoney(price)}. The cars came home to your garage.`,
    tone: 'neutral',
    money: price,
    stats: { happiness: -3 },
    apply: (g) => void (g.lifestyle.museum = null),
  }
}

// ---------- Island festivals ----------

/** Who comes depends on what you've built. */
const CROWD: Partial<Record<Island['builds'][number]['kind'], number>> = { beach_club: 3000, marina: 2000, helipad: 1000, villa: 800, airstrip: 1500, boutique_resort: 2500, mega_resort: 6000, town: 3000, golf_course: 1000, vineyard: 800, eco_reserve: 500 }
const isOpen = (i: Island, kind: Island['builds'][number]['kind']) => i.builds.some((b) => b.kind === kind && b.yearsLeft === 0)

export function festivalCrowd(i: Island): number {
  const base = 1500 + i.builds.filter((b) => !b.yearsLeft).reduce((sum, b) => sum + (CROWD[b.kind] ?? 0), 0)
  return Math.round(base * Math.min(2, SIZES[i.size].scale))
}
export const festivalCost = (i: Island) => Math.round(1_000_000 + festivalCrowd(i) * 150)
export const festivalTicket = (s: GameState) => Math.round(300 * (0.6 + s.renown.fame / 80))
/** Without power, staff housing and good access, things go wrong. */
export function festivalRisk(i: Island): number {
  let risk = 0.3
  if (isOpen(i, 'utilities')) risk -= 0.1
  if (isOpen(i, 'staff_quarters')) risk -= 0.08
  if (isOpen(i, 'marina') || isOpen(i, 'helipad')) risk -= 0.05
  return Math.max(0.05, risk)
}

export function festivalProblem(s: GameState, i: Island): string | null {
  if (s.character.age < 21) return 'You can throw a festival from 21.'
  if (!isOpen(i, 'dock')) return 'Guests need a dock to land.'
  if (s.money < festivalCost(i)) return `Staging it costs ${fmtMoney(festivalCost(i))}.`
  return null
}

export function islandFestival(s: GameState, rng: Rng, islandId: string): Outcome | null {
  const i = estatesOf(s).islands.find((x) => x.id === islandId)
  if (!i || festivalProblem(s, i)) return null
  const cost = festivalCost(i)
  if (rng.chance(1 - festivalRisk(i))) {
    const sold = Math.round(festivalCrowd(i) * rng.float(0.6, 1.1))
    const take = sold * festivalTicket(s) + Math.round(sold * 200)
    const fame = rng.int(3, 6)
    return {
      text: `${sold.toLocaleString('en-US')} people flew in for the ${i.name} Festival. Headliners, fireworks over the water and ${fmtMoney(take)} in tickets and bars.`,
      tone: take >= cost ? 'good' : 'neutral',
      money: take - cost,
      stats: { happiness: 10 },
      apply: (g) => {
        g.renown.fame = clamp(g.renown.fame + fame)
        g.renown.image = clamp(g.renown.image + 2)
        const x = estatesOf(g).islands.find((y) => y.id === islandId)!
        x.festivals = (x.festivals ?? 0) + 1
      },
    }
  }
  const refunds = Math.round(cost * rng.float(0.2, 0.6))
  return {
    text: `The ${i.name} Festival was a disaster: the tents blew away, the food ran out and guests posted it all online. Refunds and lawsuits cost ${fmtMoney(refunds)} on top of the bill.`,
    tone: 'bad',
    money: -cost - refunds,
    stats: { happiness: -10 },
    apply: (g) => {
      g.renown.fame = clamp(g.renown.fame + 6)
      g.renown.image = clamp(g.renown.image - 12)
    },
  }
}

// ---------- Villa plots ----------

/** Sell a slice of the island to other rich people. They pay a premium to live near you, and a yearly fee. */
export const PLOTS = { share: 0.1, premium: 1.6, villaPremium: 2.5, fee: 25_000 }

export const plotAcres = (i: Island) => Math.min(freeAcres(i), Math.max(1, Math.round(i.acres * PLOTS.share)))
export function plotPrice(i: Island): number {
  const perAcre = i.land / i.acres
  return Math.round(perAcre * plotAcres(i) * (isOpen(i, 'villa') ? PLOTS.villaPremium : PLOTS.premium) * (isOpen(i, 'beach_club') ? 1.2 : 1))
}

export function plotProblem(_s: GameState, i: Island): string | null {
  if (!isOpen(i, 'utilities')) return 'Buyers want power and water: build utilities first.'
  if (freeAcres(i) < 1) return 'No free land left.'
  if (i.acres - plotAcres(i) < 5) return 'The island is too small to split any more.'
  return null
}

export function sellPlots(s: GameState, islandId: string): Outcome | null {
  const i = estatesOf(s).islands.find((x) => x.id === islandId)
  if (!i || plotProblem(s, i)) return null
  const acres = plotAcres(i)
  const price = plotPrice(i)
  const share = acres / i.acres
  const basis = Math.round(i.boughtFor * share)
  return {
    text: `You sold ${acres} acre${acres > 1 ? 's' : ''} of ${i.name} as villa plots for ${fmtMoney(price)}. Your new neighbors will pay ${fmtMoney(PLOTS.fee)} a year each toward the island's upkeep.`,
    tone: 'good',
    money: price,
    capitalGain: price - basis,
    apply: (g) => {
      const x = estatesOf(g).islands.find((y) => y.id === islandId)!
      x.land = Math.round(x.land * (1 - share))
      x.boughtFor -= basis
      x.acres -= acres
      x.plotsSold = (x.plotsSold ?? 0) + Math.max(1, Math.round(acres / 2))
    },
  }
}

// ---------- Yearly ----------

/** Charters, the museum and island neighbors. */
export function toysTick(s: GameState, rng: Rng): { income: number; expenses: number } {
  let income = 0
  let expenses = 0
  const demand = 1 + s.stocks.change * 0.6
  for (const i of chartered(s)) {
    income += charterYear(s, rng, i, demand)
    if (rng.chance(CHARTER.incident * CREW_LEVELS[i.crewLevel ?? 'standard'].incident)) {
      const repair = Math.round(i.value * rng.float(0.03, 0.08))
      expenses += repair
      addLog(s, `Charter guests trashed your ${i.name}. Repairs cost ${fmtMoney(repair)}.`, 'bad')
    }
  }
  const m = s.lifestyle.museum
  if (m) {
    const collection = cars(s).reduce((sum, i) => sum + i.value, 0)
    m.visitors = Math.round((20_000 + collection / 2_000) * (0.6 + s.renown.fame / 100) * rng.float(0.8, 1.2))
    income += m.visitors * MUSEUM.ticket + Math.round(collection * 0.01)
    expenses += MUSEUM.upkeep
    // A famous collection makes every car in it worth a little more.
    for (const c of cars(s)) c.value = Math.round(c.value * (1 + MUSEUM.appreciation))
    if (s.renown.fame < 40) s.renown.fame = clamp(s.renown.fame + 1)
  }
  for (const i of estatesOf(s).islands) income += (i.plotsSold ?? 0) * PLOTS.fee
  return { income, expenses }
}

// ---------- Events ----------

const bigBoat = (s: GameState) => chartered(s).sort((a, b) => b.value - a.value)[0]
const bestCar = (s: GameState) => cars(s).sort((a, b) => b.value - a.value)[0]
const neighbors = (s: GameState) => estatesOf(s).islands.find((i) => (i.plotsSold ?? 0) > 0)

export const TOY_EVENTS: GameEvent[] = [
  {
    id: 'charter_celebrity',
    minAge: 18,
    cooldown: 5,
    weight: 0.7,
    when: (s) => !!bigBoat(s),
    text: (s) => `A pop star wants to charter your ${bigBoat(s)!.name} for a week, but only if you throw in your best chef and keep the paparazzi away.`,
    choices: [
      {
        label: 'Say yes',
        resolve: (s, rng) => {
          const fee = Math.round(charterEstimate(s, bigBoat(s)!) * 0.3)
          return rng.chance(0.75)
            ? { text: `The pop star posted a sunset from your deck to 200 million followers. Bookings poured in, plus a ${fmtMoney(fee)} fee.`, tone: 'good', money: fee, apply: (g) => void (g.renown.fame = clamp(g.renown.fame + 3)) }
            : { text: `The pop star's party ended with a police boat alongside. The fee helped, the headlines didn't.`, tone: 'neutral', money: fee, apply: (g) => void (g.renown.image = clamp(g.renown.image - 4)) }
        },
      },
      { label: 'Decline', resolve: () => ({ text: 'You passed. Some guests are more trouble than they pay.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'museum_loan',
    minAge: 21,
    cooldown: 6,
    weight: 0.6,
    when: (s) => cars(s).length >= 3 && (bestCar(s)?.value ?? 0) >= 500_000,
    text: (s) => `A national design museum asked to borrow your ${bestCar(s)!.name} for a year-long exhibition.`,
    choices: [
      {
        label: 'Lend it',
        resolve: (s, rng) => {
          const id = bestCar(s)!.id
          return rng.chance(0.9)
            ? {
                text: 'Millions saw it with your name on the placard. Its value rose with the attention.',
                tone: 'good',
                apply: (g) => {
                  const x = g.lifestyle.items.find((y) => y.id === id)
                  if (x) x.value = Math.round(x.value * 1.1)
                  g.renown.image = clamp(g.renown.image + 3)
                },
              }
            : {
                text: 'A museum handler scraped it moving it in. Their insurance paid, but it was never quite the same.',
                tone: 'bad',
                apply: (g) => {
                  const x = g.lifestyle.items.find((y) => y.id === id)
                  if (x) x.value = Math.round(x.value * 0.92)
                },
              }
        },
      },
      { label: 'Keep it home', resolve: () => ({ text: 'It stays in your garage, where you can look at it.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'island_neighbors',
    minAge: 21,
    cooldown: 5,
    weight: 0.6,
    when: (s) => !!neighbors(s),
    text: (s) => `Your neighbors on ${neighbors(s)!.name} are fighting over beach access and a too-loud party boat. They want you to settle it.`,
    choices: [
      {
        label: 'Build a shared beach',
        resolve: () => ({ text: 'You paid for a shared beach club. Peace returned, and the island is a nicer place to own land.', tone: 'good', money: -500_000, stats: { happiness: 3 } }),
      },
      {
        label: 'Let them fight',
        resolve: (s, rng) =>
          rng.chance(0.5)
            ? { text: 'They sorted it out themselves.', tone: 'neutral' }
            : {
                text: 'One family sued another, and you were named in the suit. Lawyers billed you for months.',
                tone: 'bad',
                money: -Math.min(Math.max(0, s.money), 300_000),
                stats: { happiness: -4 },
              },
      },
    ],
  },
]

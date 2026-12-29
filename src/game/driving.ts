import type { GameEvent } from './events'
import { catchCondition } from './health'
import { mail } from './inbox'
import { hasLicense, suspend } from './licenses'
import { cityOf } from './places'
import type { Rng } from './rng'
import type { GameState, LuxuryItem, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'

// ---------- Driving ----------

export type DriveStyle = 'careful' | 'normal' | 'fast'

export const DRIVE_STYLES: Record<DriveStyle, { label: string; blurb: string; ticket: number; crash: number; happiness: number }> = {
  careful: { label: 'Careful', blurb: 'Speed limit, both hands on the wheel.', ticket: 0.02, crash: 0.015, happiness: 0 },
  normal: { label: 'Normal', blurb: 'Five over, like everyone.', ticket: 0.08, crash: 0.03, happiness: 0 },
  fast: { label: 'Fast and loose', blurb: 'Late, impatient, weaving through traffic.', ticket: 0.25, crash: 0.07, happiness: 2 },
}

export interface Driving {
  style: DriveStyle
  /** License points; 6 within a few years and you lose your license. */
  points: number
  tickets: number
  crashes: number
}

export const drivingOf = (s: GameState): Driving => (s.driving ??= { style: 'normal', points: 0, tickets: 0, crashes: 0 })

/** The car you drive every day: your cheapest one, so the Ferrari stays in the garage. */
export function dailyCar(s: GameState): LuxuryItem | undefined {
  return s.lifestyle.items.filter((i) => i.category === 'car').sort((a, b) => a.value - b.value)[0]
}

export const drives = (s: GameState) => hasLicense(s, 'drivers') && !!dailyCar(s)

/** How you get to work, and what it does to your year. */
export function commute(s: GameState): { label: string; happiness: number; cost: number } | null {
  if (!s.job || s.job.remote || s.character.age < 16) return null
  const big = cityOf(s).size === 'metro'
  if (drives(s)) return big ? { label: 'You drive to work through heavy traffic.', happiness: -2, cost: 0 } : { label: 'You drive to work.', happiness: 0, cost: 0 }
  if (big) return { label: 'You take the subway to work.', happiness: -1, cost: 1_300 }
  return { label: 'You take long bus rides to work without a car.', happiness: -3, cost: 900 }
}

/** Yearly: commute costs, tickets, crashes and the odd road-rage moment. Returns transit spending. */
export function drivingTick(s: GameState, rng: Rng): number {
  const c = commute(s)
  if (c) s.stats.happiness = clamp(s.stats.happiness + c.happiness)
  if (!drives(s)) return c?.cost ?? 0
  const d = drivingOf(s)
  const style = DRIVE_STYLES[d.style]
  s.stats.happiness = clamp(s.stats.happiness + style.happiness)
  // Points fade.
  if (d.points > 0 && rng.chance(0.5)) d.points -= 1
  const miles = s.job && !s.job.remote ? 1 : 0.6
  if (rng.chance(style.ticket * miles)) {
    const fine = rng.pick([150, 250, 400])
    s.money -= fine
    d.points += d.style === 'fast' ? 3 : 2
    d.tickets += 1
    addLog(s, `You got a speeding ticket: ${fmtMoney(fine)} and points on your license.`, 'bad')
  }
  // Points from tickets here and from traffic stops.
  if (d.points >= 6) {
    suspend(s, 'drivers', 1, 'Too many points on your license.')
    d.points = 0
    mail(s, 'Department of Motor Vehicles', 'License suspended', 'You have too many points on your driving record. Your license is suspended for one year.', 'bad')
    return c?.cost ?? 0
  }
  if (rng.chance(style.crash * miles * (s.character.age < 21 ? 1.6 : s.character.age >= 80 ? 1.8 : 1))) s.scheduled.push({ eventId: 'car_crash', atAge: s.character.age })
  else if (rng.chance(0.06)) s.scheduled.push({ eventId: 'road_rage', atAge: s.character.age })
  return c?.cost ?? 0
}

// ---------- Events ----------

export const DRIVING_EVENTS: GameEvent[] = [
  {
    id: 'car_crash',
    scheduledOnly: true,
    checkWhen: true,
    when: drives,
    text: (s) => `You crashed your ${dailyCar(s)?.name ?? 'car'}${drivingOf(s).style === 'fast' ? ' going way too fast' : ''}. Nobody died, but it was bad.`,
    choices: [
      {
        label: 'File an insurance claim',
        resolve: (s, rng) => {
          const car = dailyCar(s)!
          const hurt = rng.chance(0.4)
          return {
            text: `Insurance covered most of the repairs. You paid a ${fmtMoney(1_000)} deductible${hurt ? ' and spent a night in the hospital' : ''}.`,
            tone: 'bad',
            money: -1_000,
            stats: { happiness: -6 },
            apply: (g) => {
              const d = drivingOf(g)
              d.crashes += 1
              d.points += 2
              const x = g.lifestyle.items.find((i) => i.id === car.id)
              if (x) x.value = Math.round(x.value * 0.85)
              if (hurt) catchCondition(g, rng.pick(['concussion', 'broken_arm', 'back_pain'] as const), 'You were hurt in the crash.')
            },
          }
        },
      },
      {
        label: 'Pay out of pocket to keep your rates down',
        resolve: (s) => {
          const car = dailyCar(s)!
          const bill = Math.max(1_500, Math.round(car.value * 0.15))
          return { text: `You paid ${fmtMoney(bill)} for repairs yourself.`, tone: 'bad', money: -bill, stats: { happiness: -5 }, apply: (g) => void (drivingOf(g).crashes += 1) }
        },
      },
    ],
  },
  {
    id: 'road_rage',
    scheduledOnly: true,
    checkWhen: true,
    when: drives,
    text: () => 'A driver cut you off, slammed the brakes, and is now screaming at you at a red light.',
    choices: [
      { label: 'Ignore them', resolve: () => ({ text: 'You looked straight ahead until the light turned green.', tone: 'neutral' }) },
      { label: 'Yell back', resolve: (_s, rng) => (rng.chance(0.7) ? { text: 'You yelled back. It felt great for about four seconds.', tone: 'neutral', stats: { happiness: 2 } } : { text: 'They got out of the car. It turned into a fistfight and both of you got tickets.', tone: 'bad', money: -500, stats: { health: -5, happiness: -4 } }) },
      { label: 'Call the police', resolve: () => ({ text: 'You called it in with their plate number.', tone: 'neutral', stats: { happiness: 1 } }) },
    ],
  },
]

// ---------- Actions ----------

export type DrivingAction = { type: 'drive_style'; style: DriveStyle } | { type: 'traffic_school' }
export const DRIVING_TYPES = ['drive_style', 'traffic_school']

export function drivingAction(s: GameState, a: DrivingAction): Outcome | null {
  const d = drivingOf(s)
  if (a.type === 'drive_style') {
    if (d.style === a.style || !hasLicense(s, 'drivers')) return null
    return { text: `You'll drive ${DRIVE_STYLES[a.style].label.toLowerCase()} from now on.`, tone: 'neutral', apply: (g) => void (drivingOf(g).style = a.style) }
  }
  if (d.points <= 0 || s.money < 300) return null
  return { text: 'You sat through eight hours of traffic school. Two points came off your license.', tone: 'neutral', money: -300, stats: { happiness: -2 }, apply: (g) => void (drivingOf(g).points = Math.max(0, drivingOf(g).points - 2)) }
}

export const drivingKey = (a: DrivingAction): string | null => (a.type === 'traffic_school' ? a.type : null)

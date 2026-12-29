import type { LuxuryDef } from './luxury'
import type { Rng } from './rng'
import { YARDS } from './yachtyard'

// What a maker would actually release next, and at what price. A new model sits in the range the
// company already works in: a mass brand's halo car is a hotter version of what it sells, not a
// hypercar; a jet maker's new flagship goes a little farther than its last one; a yacht yard builds
// within the lengths its sheds can hold, and a bigger hull always costs more. Size and performance
// follow the price the same way the maker's own models do.

export type Tier = 'halo' | 'core' | 'entry'

export interface ProductPlan {
  price: number
  /** The maker's model closest in price, the one the new model is built on. */
  base: LuxuryDef
  specs: string
  /** Length, for boats. */
  meters?: number
}

const roundTo = (n: number, to: number) => Math.round(n / to) * to
const roundPrice = (raw: number) => (raw < 10_000 ? Math.round(raw / 10) * 10 : raw < 1e6 ? roundTo(raw, 500) : raw < 50e6 ? roundTo(raw, 50_000) : roundTo(raw, 1e6))
const num = (t: string, re: RegExp) => {
  const m = t.match(re)
  return m ? Number(m[1].replace(/,/g, '')) : undefined
}

/** How far above its own top model a maker will go for a limited flagship. */
function haloReach(category: string, top: number): [number, number] {
  switch (category) {
    case 'car':
      // A Toyota halo is a GR special; a Ferrari halo is a hypercar, but Ferrari already sells near that.
      return top < 60_000 ? [1.25, 1.6] : top < 150_000 ? [1.3, 2] : top < 600_000 ? [1.5, 3] : [1.2, 2]
    case 'watch':
      return [1.5, 4]
    case 'jewelry':
      return [2, 5]
    case 'plane':
      return [1.1, 1.45]
    case 'boat':
      return [1.2, 1.8]
    default:
      return [1.3, 2.5]
  }
}

const yardOf = (make: string) => Object.values(YARDS).find((y) => y.name === make)
/** A custom yacht's price at a yard, the same way a commission is quoted. */
export const yardPrice = (meters: number, yardPriceFactor: number) => 30e6 * (meters / 40) ** 2.3 * yardPriceFactor

/** Length of a model in meters, from its name or specs. */
function metersOf(d: LuxuryDef): number | undefined {
  const m = num(d.name, /(\d+)\s?m\b/i) ?? num(d.name, /(\d+)\s?Metri/i)
  if (m) return m
  const ft = num(d.specs, /(\d+)\s?ft/)
  return ft ? ft * 0.3048 : undefined
}

export function planProduct(category: string, make: string, models: LuxuryDef[], tier: Tier, rng: Rng): ProductPlan {
  const sorted = [...models].sort((a, b) => a.price - b.price)
  const lo = sorted[0].price
  const hi = sorted[sorted.length - 1].price
  const yard = category === 'boat' ? yardOf(make) : undefined
  if (yard) return yachtPlan(yard, sorted, tier, rng)
  const [a, b] = haloReach(category, hi)
  // A new core model replaces one of the range, not the flagship.
  const pool = sorted.length >= 3 ? sorted.slice(0, -1) : sorted
  const raw = tier === 'halo' ? hi * rng.float(a, b) : tier === 'entry' ? lo * rng.float(0.7, 0.95) : rng.pick(pool).price * rng.float(0.92, 1.2)
  const price = roundPrice(raw)
  const base = sorted.reduce((best, d) => (Math.abs(Math.log(d.price / price)) < Math.abs(Math.log(best.price / price)) ? d : best))
  const ratio = price / base.price
  return { price, base, specs: specsFor(category, base, ratio, price, rng), meters: category === 'boat' ? boatMeters(base, ratio) : undefined }
}

/** A yard's new hull: a length it can build, priced like a commission there. */
function yachtPlan(yard: (typeof YARDS)[keyof typeof YARDS], models: LuxuryDef[], tier: Tier, rng: Rng): ProductPlan {
  const span = yard.maxM - yard.minM
  const top = Math.max(...models.map((d) => metersOf(d) ?? yard.minM))
  const m =
    tier === 'halo'
      ? Math.round(rng.float(Math.max(top * 1.08, yard.minM + span * 0.75), yard.maxM))
      : tier === 'entry'
        ? Math.round(rng.float(yard.minM, yard.minM + span * 0.2))
        : Math.round(rng.float(yard.minM + span * 0.2, yard.minM + span * 0.6))
  const price = roundPrice(yardPrice(m, yard.price) * rng.float(1.03, 1.12))
  const base = models.reduce((best, d) => (Math.abs(Math.log(d.price / price)) < Math.abs(Math.log(best.price / price)) ? d : best))
  const extras = [m >= 100 ? 'two helipads' : m >= 55 ? 'helipad' : '', m >= 80 && rng.chance(0.4) ? 'submarine bay' : '', m >= 50 ? 'pool' : '', 'beach club'].filter(Boolean).slice(0, 3)
  return { price, base, meters: m, specs: `${Math.round(m / 0.3048)} ft · ${extras.join(' · ')} · crew of ${Math.max(6, Math.round(m * 0.4))}` }
}

function boatMeters(base: LuxuryDef, ratio: number): number | undefined {
  const m = metersOf(base)
  // Hull cost grows a little faster than the square of the length.
  return m ? Math.max(3, Math.round(m * ratio ** (1 / 2.3))) : undefined
}

function specsFor(category: string, base: LuxuryDef, ratio: number, price: number, rng: Rng): string {
  switch (category) {
    case 'car': {
      const baseHp = num(base.specs, /([\d,]+)\s?hp/) ?? 300
      const hp = Math.round((baseHp * ratio ** 0.35) / 5) * 5
      const zero = Math.min(9, Math.max(1.9, 7.8 - 2.4 * Math.log2(hp / 200) + rng.float(-0.2, 0.2))).toFixed(1)
      const power = /electric/i.test(base.specs) ? ' · electric' : /hybrid/i.test(base.specs) ? ' · hybrid' : rng.chance(0.2) ? ' · hybrid' : ''
      return `${hp.toLocaleString('en-US')} hp · 0-60 in ${zero}s${power}`
    }
    case 'plane': {
      const jet = /jet|midsize|long-range|Airliner|Widebody|Mach/i.test(`${base.specs} ${base.name}`)
      const seats = Math.max(2, Math.round((num(base.specs, /(\d+)[\s-]?(?:VIP )?seats?/) ?? 8) * ratio ** 0.3))
      if (/helicopter|Ranger|Raven/i.test(`${base.specs} ${base.name}`)) return `${seats}-seat helicopter · ${rng.pick(['quieter cabin', 'twin engines', 'longer range', 'new glass cockpit'])}`
      const nm = Math.min(9_000, Math.round(((num(base.specs, /([\d,]+)\s?nm/) ?? 2_000) * ratio ** 0.35) / 50) * 50)
      const kind = !jet
        ? price < 1.5e6
          ? 'Piston'
          : 'Turboprop'
        : price < 8e6
          ? 'Light jet'
          : price < 35e6
            ? 'Super-midsize'
            : price < 60e6
              ? 'Large cabin'
              : price < 110e6
                ? 'Ultra-long-range'
                : 'Airliner'
      return `${kind} · ${seats} seats · ${nm.toLocaleString('en-US')} nm`
    }
    case 'boat': {
      const m = boatMeters(base, ratio)
      if (!m) return base.specs
      const ft = Math.round(m / 0.3048)
      if (ft < 40) return `${ft} ft · ${Math.max(2, Math.round(ft / 2.5))} people`
      return `${ft} ft · ${Math.max(2, Math.round(ft / 18))} cabins${ft >= 70 ? ` · crew of ${Math.max(2, Math.round(ft / 18))}` : ''}`
    }
    case 'watch':
      return `Ref. ${rng.int(1000, 9999)} · ${rng.int(36, 44)} mm · ${price >= 100_000 ? rng.pick(['platinum', 'white gold', 'rose gold']) : price >= 25_000 ? rng.pick(['white gold', 'rose gold', 'titanium', 'ceramic']) : rng.pick(['steel', 'titanium', 'ceramic', 'steel and gold'])}`
    case 'jewelry':
      return `${Math.max(0.5, Math.log10(Math.max(1, price / 25_000)) * 6 + rng.float(0, 2)).toFixed(1)} carats · ${rng.pick(['platinum', 'white gold', 'yellow gold', 'rose gold'])}`
    default:
      return `Small batch · ${rng.pick(['cask strength', 'aged in sherry casks', 'single vintage', 'blend of rare stocks'])}`
  }
}

/** A jet or helicopter named in the maker's own family: the G700 is followed by a G800, the Citation CJ4 by a CJ5. */
export function jetName(base: LuxuryDef, ratio: number, rng: Rng): string {
  const m = base.name.match(/^(\D*?)(\d+)/)
  if (!m) return `${base.name.split(' ')[0]} ${rng.pick(['X', 'Next', 'Pro', 'S'])}`
  const n = Number(m[2])
  // Round families step by their round part (G700 -> G800), others by one (Cessna 172 -> 182, AW139 -> AW149).
  const zeros = String(n).length - String(n).replace(/0+$/, '').length
  const step = zeros ? 10 ** zeros : String(n).length >= 3 ? 10 : 1
  const jump = ratio > 1.05 ? Math.max(1, Math.round(Math.log2(ratio) * 2)) : ratio < 0.95 ? -Math.max(1, Math.round(-Math.log2(ratio) * 2)) : 1
  const next = n + step * jump > 0 ? n + step * jump : Math.max(1, Math.round(n / 2))
  return `${m[1]}${next}${rng.pick(['', '', ' ER', ' LR'])}`
}

import type { Business, BusinessType } from './types'

// What each kind of company owns in plant and equipment, and how fast it wears out.
// Real companies carry property, plant and equipment (PP&E) in line with their sales: an airline owns
// planes worth most of a year's revenue, a law firm owns desks and laptops. Each year that equipment wears
// out (depreciation) and the company spends about as much replacing it (capital expenditure, capex).
// The game's cost lines already include what replacing equipment costs, so the books move that part of
// cost of sales to capex and charge depreciation instead. Cash is the same either way.

/** PP&E as a share of a year's revenue, roughly what the real industry carries. */
export const PPE_INTENSITY: Partial<Record<BusinessType, number>> = {
  food_truck: 0.15,
  coffee_shop: 0.35,
  restaurant: 0.4,
  bar: 0.35,
  retail_store: 0.25,
  salon: 0.15,
  gym: 0.6,
  franchise: 0.3,
  construction: 0.15,
  real_estate_firm: 0.05,
  farm: 0.8,
  trucking: 0.6,
  car_dealership: 0.15,
  auto_shop: 0.25,
  hotel: 1.5,
  factory: 0.5,
  tech_startup: 0.08,
  film_studio: 0.15,
  record_label: 0.05,
  law_firm: 0.04,
  accounting_firm: 0.04,
  medical_clinic: 0.3,
  bank: 0.03,
  airline: 0.9,
  pharma: 0.25,
  media_company: 0.15,
  insurance: 0.02,
  logistics: 0.5,
  oil_gas: 1.5,
  game_studio: 0.08,
  automaker: 0.45,
  telecom: 1.3,
  brewery: 0.6,
  defense: 0.25,
  space: 0.8,
  fusion: 0.5,
  quantum: 0.4,
  biotech: 0.15,
  f1_team: 0.3,
  // Funds own no plant. Clouds and AI labs carry their data centers and GPUs as their own accounts.
  hedge_fund: 0,
  private_equity: 0,
  cloud: 0,
  ai_lab: 0,
}

/** Useful life of the equipment, in years: depreciation takes 1/life of it each year. */
export const PPE_LIFE: Partial<Record<BusinessType, number>> = {
  hotel: 30,
  oil_gas: 15,
  telecom: 12,
  airline: 20,
  farm: 15,
  brewery: 15,
  space: 12,
  factory: 12,
  automaker: 12,
  logistics: 10,
  trucking: 7,
  tech_startup: 4,
  game_studio: 4,
  quantum: 6,
  f1_team: 4,
  food_truck: 7,
}

export const ppeIntensity = (t: BusinessType) => PPE_INTENSITY[t] ?? 0.2
export const ppeLife = (t: BusinessType) => PPE_LIFE[t] ?? 10
export const ppeRate = (t: BusinessType) => 1 / ppeLife(t)

/** Straight-line life of a GPU cluster, years. Hyperscalers use 5-6. */
export const GPU_LIFE = 6

/** GPU clusters' book value at the end of the year `age`, and this year's depreciation on them. */
export function gpuBooks(b: Business, age: number): { book: number; dep: number } {
  let book = 0
  let dep = 0
  for (const c of b.gpu?.clusters ?? []) {
    // Depreciation starts the year a cluster goes live.
    const used = Math.max(0, age - c.ready + 1)
    const end = c.cost * Math.max(0, 1 - used / GPU_LIFE)
    const start = c.cost * Math.max(0, 1 - Math.max(0, used - 1) / GPU_LIFE)
    book += end
    dep += start - end
  }
  return { book: Math.round(book), dep: Math.round(dep) }
}

/** Yearly chance of dying of natural causes, from age and health. */
export function mortality(age: number, health: number): number {
  const base = age < 1 ? 0.002 : age < 30 ? 0.0006 : 0.0005 * Math.exp(0.085 * (age - 30))
  const healthFactor = Math.max(0.3, Math.min(3, 1 + (50 - health) / 40))
  return Math.min(0.95, base * healthFactor)
}

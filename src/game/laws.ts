import type { GameState } from './types'

/** Laws in force, set by whoever was in office. Kept apart from politics.ts so any module can check them. */
export const lawOn = (s: GameState, id: string) => !!s.govern?.laws.includes(id as never)

/** Change to the national income tax rate from laws in force. */
export const lawTaxShift = (s: GameState) => (lawOn(s, 'tax_cut') ? -0.03 : 0) + (lawOn(s, 'tax_hike') ? 0.03 : 0)

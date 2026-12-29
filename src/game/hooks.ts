import type { GameState } from './types'

// Small registries other modules fill in, so modules deep in the import graph don't import each other in a loop.

/** Extra status points (car builds). */
export const statusExtras: ((s: GameState) => number)[] = []

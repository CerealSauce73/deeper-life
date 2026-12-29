import { describe, expect, it } from 'vitest'
import { parseMoney } from './AmountPick'

describe('typed money amounts', () => {
  it('reads k, m, b and plain digits', () => {
    expect(parseMoney('2.5m')).toBe(2_500_000)
    expect(parseMoney('$300K')).toBe(300_000)
    expect(parseMoney('1.2b')).toBe(1_200_000_000)
    expect(parseMoney('750,000')).toBe(750_000)
    expect(parseMoney('lots')).toBeNaN()
  })
})

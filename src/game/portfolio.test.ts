import { describe, expect, it } from 'vitest'
import { PRIVATE_BANK, bankLimit, bankTick, companyValue } from './credit'
import { newGame } from './engine'
import { balanceSheet } from './money'
import { holdings } from './portfolio'
import type { Business, GameState } from './types'

function founder(): { s: GameState; b: Business } {
  const s = newGame({ seed: 3, firstName: 'Test', gender: 'male' })
  s.character.age = 45
  s.money = 0
  const b = {
    id: 'biz1',
    name: 'Bean Republic',
    ownership: 0.4,
    value: 10_000_000_000,
    listing: { ticker: 'BEAN', shares: 100_000_000, price: 100, ipoPrice: 40, ipoAge: 40 },
  } as unknown as Business
  s.businesses.push(b)
  return { s, b }
}

describe('portfolio', () => {
  it('counts your public company shares as an investment', () => {
    const { s } = founder()
    expect(companyValue(s)).toBe(4_000_000_000)
    const h = holdings(s)
    expect(h.rows.find((r) => r.id === 'public')?.value).toBe(4_000_000_000)
    expect(balanceSheet(s).assets.find((a) => a.label === 'Shares in your public companies')?.value).toBe(4_000_000_000)
  })

  it('lets you borrow against your own shares at a lower rate than a spread of stocks', () => {
    const { s } = founder()
    expect(bankLimit(s)).toBe(4_000_000_000 * PRIVATE_BANK.companyLtv)
  })

  it('sells your own shares if the price crashes past the call level', () => {
    const { s, b } = founder()
    s.loans.push({ id: 'l1', kind: 'pledged', balance: 800_000_000, rate: 0.05, payment: 0 })
    bankTick(s)
    expect(b.ownership).toBe(0.4)
    b.value = 2_500_000_000
    b.listing!.price = 25
    bankTick(s)
    expect(b.ownership).toBeLessThan(0.4)
    expect(s.log.some((l) => l.text.includes('BEAN'))).toBe(true)
  })
})

import { bankLoan, companyValue } from './credit'
import { angelValue } from './angel'
import { lpValue } from './pe'
import { retirementValue } from './retirement'
import { bondsValue, optionPayoff, shortLiability } from './securities'
import { portfolioValue, stockOf } from './stocks'
import type { GameState } from './types'
import { wealthValue } from './wealth'

/** Every kind of investment, valued the way the balance sheet values it. */
export function holdings(s: GameState) {
  const privateCos = s.businesses.filter((b) => !b.listing && !b.parentId && b.ownership > 0)
  const options = s.stocks.options.reduce((sum, o) => sum + optionPayoff(o, stockOf(s, o.ticker)?.price ?? 0), 0)
  const rows = [
    { id: 'public', label: 'Your public companies', value: companyValue(s) },
    { id: 'private', label: 'Your private companies', value: privateCos.reduce((sum, b) => sum + b.value * b.ownership, 0) },
    { id: 'stocks', label: 'Stocks you picked', value: portfolioValue(s) },
    { id: 'managed', label: 'Advisor account', value: s.managed.balance },
    { id: 'wealth', label: 'Wealth managers', value: wealthValue(s) },
    { id: 'bonds', label: 'Bonds', value: bondsValue(s) },
    { id: 'options', label: 'Options', value: options },
    { id: 'retirement', label: 'Retirement savings', value: retirementValue(s) },
    { id: 'angel', label: 'Startup stakes', value: angelValue(s) },
    { id: 'lp', label: 'Buyout funds', value: lpValue(s) },
    { id: 'offshore', label: 'Offshore accounts', value: s.offshore.balance },
  ].map((r) => ({ ...r, value: Math.round(r.value) }))
  const debts = [
    { label: 'Private bank line', value: bankLoan(s)?.balance ?? 0 },
    { label: 'Margin loan', value: s.stocks.marginDebt },
    { label: 'Short positions', value: Math.round(shortLiability(s)) },
  ].filter((d) => d.value > 0)
  return { rows: rows.filter((r) => r.value > 0), total: rows.reduce((sum, r) => sum + r.value, 0), debts, privateCos }
}

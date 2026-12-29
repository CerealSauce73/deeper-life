// Who owns a company: you, partners, investors, firm partners, an activist and the public float.

import { valuation } from './business'
import type { Business, GameState } from './types'

/** Private companies count ownership in units; this is how many a company has before it lists. */
export const PRIVATE_UNITS = 10_000_000

export interface CapRow {
  name: string
  kind: 'you' | 'partner' | 'investor' | 'firm_partners' | 'activist' | 'public'
  share: number
  shares: number
  value: number
  /** Money they put in; unknown for the public float. */
  invested?: number
  note?: string
}

export interface CapTable {
  rows: CapRow[]
  shares: number
  pricePerShare: number
  value: number
  /** You hold over half the votes. */
  control: boolean
  /** The share left over that nobody is listed for, kept so the rows add up. */
  unlisted: number
}

export function capTable(s: GameState, b: Business): CapTable {
  const value = valuation(b)
  const shares = b.listing?.shares ?? PRIVATE_UNITS
  const pps = value / shares
  const row = (r: Omit<CapRow, 'shares' | 'value'>): CapRow => ({ ...r, shares: Math.round(r.share * shares), value: Math.round(r.share * value) })
  const heir = b.heirId ? s.family.find((p) => p.id === b.heirId) : undefined
  const rows: CapRow[] = [row({ name: 'You', kind: 'you', share: b.ownership, invested: b.invested, note: heir ? `goes to ${heir.firstName} when you die` : undefined })]
  for (const h of b.shareholders.filter((x) => x.kind !== 'firm_partner')) rows.push(row({ name: h.name, kind: h.kind === 'partner' ? 'partner' : 'investor', share: h.share, invested: h.invested }))
  const firm = b.shareholders.filter((x) => x.kind === 'firm_partner' && x.share > 0)
  if (firm.length) {
    const people = firm.reduce((a, x) => a + (x.count ?? 1), 0)
    rows.push(
      row({
        name: 'Equity partners',
        kind: 'firm_partners',
        share: firm.reduce((a, x) => a + x.share, 0),
        invested: firm.reduce((a, x) => a + x.invested, 0),
        note: `${people.toLocaleString('en-US')} partners in ${firm.length} group${firm.length > 1 ? 's' : ''}`,
      }),
    )
  }
  const named = rows.reduce((a, r) => a + r.share, 0)
  let rest = Math.max(0, 1 - named)
  if (b.listing) {
    const act = b.activist ? Math.min(rest, b.activist.stake) : 0
    if (act > 0) rows.push(row({ name: b.activist!.name, kind: 'activist', share: act, note: `activist fund since age ${b.activist!.since}` }))
    rest -= act
    if (rest > 0) rows.push(row({ name: 'Public shareholders', kind: 'public', share: rest, note: `funds, pensions and people trading ${b.listing.ticker}` }))
    rest = 0
  }
  return { rows: rows.filter((r) => r.share > 0), shares, pricePerShare: pps, value, control: b.ownership > 0.5, unlisted: rest }
}

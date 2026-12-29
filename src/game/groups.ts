import { casinosOf } from './casino'
import { distValue } from './distilleries'
import { estatesOf } from './estates'
import { golfValue } from './golf'
import { heldProperties, holdingOf, looseProperties, realtyBooks, type HoldKind } from './holdings'
import { mediaOf } from './media'
import { corpAllowed, ownValue, shareOf, sportsOf } from './sports'
import type { GameState } from './types'
import { vineValue } from './vineyards'

// One place for everything you own that runs like a company but isn't on the Businesses list:
// your holding companies (golf, real estate, wine, spirits) and your casinos and media outlets.
// Each keeps working exactly as before; this only adds them up so the Businesses page shows it all.

export type GroupKind = HoldKind | 'casino' | 'media'

export interface GroupRow {
  kind: GroupKind
  name: string
  /** A holding company has been formed for it. */
  formed: boolean
  /** Assets, and how many sit under the holding company. */
  count: number
  held: number
  unit: string
  revenue: number
  profit: number
  value: number
}

export interface GroupYear {
  year: number
  revenue: number
  profit: number
  value: number
}

const LABEL: Record<GroupKind, string> = {
  golf: 'Golf company',
  realty: 'Real estate company',
  wine: 'Wine company',
  spirits: 'Spirits company',
  casino: 'Casino group',
  sports: 'Sports group',
  media: 'Media group',
}
export const groupLabel = (k: GroupKind) => LABEL[k]

const fallback = (s: GameState, k: GroupKind) =>
  `${s.character.lastName} ${k === 'golf' ? 'Golf Group' : k === 'wine' ? 'Wine Estates' : k === 'spirits' ? 'Spirits Co.' : k === 'realty' ? 'Properties' : k === 'casino' ? 'Resorts' : k === 'sports' ? 'Sports Group' : 'Media'}`

/** Everything that runs like a company outside the Businesses list, with last year's numbers. */
export function groups(s: GameState): GroupRow[] {
  const rows: GroupRow[] = []
  const name = (k: GroupKind) => (k === 'media' ? 'Outlets in your own name' : (holdingOf(s, k)?.name ?? fallback(s, k)))
  const formed = (k: GroupKind) => (k === 'casino' || k === 'media' ? true : !!holdingOf(s, k))
  const golf = estatesOf(s).golf
  if (golf.length || formed('golf'))
    rows.push({
      kind: 'golf',
      name: name('golf'),
      formed: formed('golf'),
      count: golf.length,
      held: golf.filter((c) => c.held).length,
      unit: 'course',
      revenue: golf.reduce((sum, c) => sum + (c.books?.revenue ?? 0), 0),
      profit: golf.reduce((sum, c) => sum + (c.books?.profit ?? 0), 0),
      value: golf.reduce((sum, c) => sum + golfValue(c), 0),
    })
  const held = heldProperties(s)
  const loose = looseProperties(s)
  if (held.length || loose.length || formed('realty')) {
    const r = realtyBooks(s)
    rows.push({
      kind: 'realty',
      name: name('realty'),
      formed: formed('realty'),
      count: held.length + loose.length,
      held: held.length,
      unit: 'property',
      revenue: Math.round(r.rent),
      profit: Math.round(r.cashFlow),
      value: Math.round(r.equity),
    })
  }
  const vines = s.wine?.vineyards ?? []
  if (vines.length || formed('wine'))
    rows.push({
      kind: 'wine',
      name: name('wine'),
      formed: formed('wine'),
      count: vines.length,
      held: vines.filter((v) => v.held).length,
      unit: 'vineyard',
      revenue: vines.reduce((sum, v) => sum + (v.books?.revenue ?? 0), 0),
      profit: vines.reduce((sum, v) => sum + v.lastProfit, 0),
      value: vines.reduce((sum, v) => sum + vineValue(s, v), 0),
    })
  const dists = s.spirits?.distilleries ?? []
  if (dists.length || formed('spirits'))
    rows.push({
      kind: 'spirits',
      name: name('spirits'),
      formed: formed('spirits'),
      count: dists.length,
      held: dists.filter((d) => d.held).length,
      unit: 'distillery',
      revenue: dists.reduce((sum, d) => sum + (d.books?.revenue ?? 0), 0),
      profit: dists.reduce((sum, d) => sum + d.lastProfit, 0),
      value: dists.reduce((sum, d) => sum + distValue(s, d), 0),
    })
  const cas = casinosOf(s).owned
  if (cas.length)
    rows.push({
      kind: 'casino',
      name: name('casino'),
      formed: true,
      count: cas.length,
      held: holdingOf(s, 'casino') ? cas.filter((c) => c.held).length : cas.length,
      unit: 'casino',
      revenue: cas.reduce((sum, c) => sum + c.lastYear.revenue, 0),
      profit: cas.reduce((sum, c) => sum + c.lastYear.profit, 0),
      value: cas.reduce((sum, c) => sum + c.value, 0),
    })
  const teams = sportsOf(s).teams.filter(corpAllowed)
  if (formed('sports'))
    rows.push({
      kind: 'sports',
      name: name('sports'),
      formed: true,
      count: teams.length,
      held: teams.filter((t) => t.held).length,
      unit: 'team',
      revenue: teams.filter((t) => t.held).reduce((sum, t) => sum + Math.round(t.lastYear.revenue * shareOf(t)), 0),
      profit: teams.filter((t) => t.held).reduce((sum, t) => sum + Math.round(t.lastYear.profit * shareOf(t)), 0),
      value: teams.filter((t) => t.held).reduce((sum, t) => sum + ownValue(t), 0),
    })
  const media = mediaOf(s).outlets
  if (media.length)
    rows.push({
      kind: 'media',
      name: name('media'),
      formed: true,
      count: media.length,
      held: media.length,
      unit: 'outlet',
      revenue: media.reduce((sum, o) => sum + o.lastYear.revenue, 0),
      profit: media.reduce((sum, o) => sum + o.lastYear.profit, 0),
      value: media.reduce((sum, o) => sum + o.value, 0),
    })
  return rows
}

/** Keeps a few years of each group's totals for its Financials tab. */
export function groupsTick(s: GameState) {
  const year = s.character.birthYear + s.character.age
  const books = (s.groupBooks ??= {})
  for (const r of groups(s)) books[r.kind] = [...(books[r.kind] ?? []).filter((y) => y.year !== year), { year, revenue: r.revenue, profit: r.profit, value: r.value }].slice(-6)
}

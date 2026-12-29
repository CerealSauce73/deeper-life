// Places you own that pour drinks: golf clubs, casinos, and your restaurant, bar and hotel businesses.
// Your wine and spirits can be the house pour there, or be exclusive to a few of them.

import { casinosOf, type CasinoKind } from './casino'
import { ratingOf } from './golf'
import type { BusinessType, GameState } from './types'
import { pourClubs } from './vineyards'

export type VenueKind = 'golf' | 'casino' | 'restaurant' | 'bar' | 'hotel'

export interface Venue {
  /** A golf course id, `casino:<id>` or `biz:<id>`. */
  id: string
  name: string
  kind: VenueKind
  /** 0-100: how fine the place is. */
  rating: number
  /** Cases a year the guests drink, of all the wine or all the spirits it pours. */
  wine: number
  spirits: number
  /** Guests, members or locations, for the list. */
  size: string
}

export const VENUE_LABEL: Record<VenueKind, string> = { golf: 'Golf club', casino: 'Casino', restaurant: 'Restaurants', bar: 'Bars', hotel: 'Hotels' }

/** Cases a year by casino size: a Strip megaresort pours an ocean. */
const CASINO_THIRST: Record<CasinoKind, { wine: number; spirits: number }> = {
  card_room: { wine: 800, spirits: 1_000 },
  local: { wine: 4_000, spirits: 4_000 },
  resort: { wine: 15_000, spirits: 12_000 },
  mega: { wine: 60_000, spirits: 50_000 },
}

/** Cases a year per location. */
const BIZ_THIRST: Partial<Record<BusinessType, { kind: VenueKind; wine: number; spirits: number }>> = {
  restaurant: { kind: 'restaurant', wine: 300, spirits: 120 },
  bar: { kind: 'bar', wine: 80, spirits: 400 },
  hotel: { kind: 'hotel', wine: 800, spirits: 600 },
}

/** Every open place you own that pours drinks. */
export function venuesOf(s: GameState): Venue[] {
  const out: Venue[] = pourClubs(s).map((c) => ({
    id: c.id,
    name: c.name,
    kind: 'golf',
    rating: ratingOf(c),
    wine: Math.round(c.members * 0.5),
    spirits: Math.round(c.members * 0.3),
    size: `${c.members.toLocaleString('en-US')} members`,
  }))
  for (const c of casinosOf(s).owned) {
    if (c.build) continue
    const t = CASINO_THIRST[c.kind]
    const busy = 0.6 + c.rating / 125
    out.push({ id: `casino:${c.id}`, name: c.name, kind: 'casino', rating: c.rating, wine: Math.round(t.wine * busy), spirits: Math.round(t.spirits * busy), size: c.kind.replace('_', ' ') })
  }
  for (const b of s.businesses) {
    const t = BIZ_THIRST[b.type]
    if (!t || b.locations < 1) continue
    const premium = b.price === 'premium' ? 8 : b.price === 'budget' ? -10 : 0
    out.push({
      id: `biz:${b.id}`,
      name: b.name,
      kind: t.kind,
      rating: Math.max(0, Math.min(100, Math.round(b.reputation + premium))),
      wine: t.wine * b.locations,
      spirits: t.spirits * b.locations,
      size: `${b.locations.toLocaleString('en-US')} location${b.locations === 1 ? '' : 's'}`,
    })
  }
  return out
}

export const venueOf = (s: GameState, id: string) => venuesOf(s).find((v) => v.id === id)

/** Exclusive bottles sell to your own venues above the normal house price: guests can't get them anywhere else. */
export const EXCLUSIVE_MARKUP = 1.25

/**
 * The pull a venue gets from labels poured only there: 0-6 points, more for well-known labels.
 * Golf clubs add it to prestige, casinos to rating, restaurants, bars and hotels to reputation.
 */
export function exclusiveBoost(s: GameState, venueId: string): number {
  let pts = 0
  for (const v of s.wine?.vineyards ?? []) if (v.exclusive?.release?.includes(venueId) || v.exclusive?.library?.includes(venueId)) pts += 0.5 + v.rep / 50
  for (const d of s.spirits?.distilleries ?? []) if (Object.values(d.exclusive ?? {}).some((ids) => ids.includes(venueId))) pts += 0.5 + d.rep / 50
  return Math.min(6, Math.round(pts * 10) / 10)
}

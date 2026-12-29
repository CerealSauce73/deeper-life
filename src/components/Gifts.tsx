import { useState } from 'react'
import { boutiqueGifts, CASH_GIFTS, giftCloseness, giftOf, giftProblem, giftTaxOn, STORE_GIFTS, type GiftChoice, type StoreGift } from '../game/gifts'
import { propertyTitle } from '../game/realestate'
import type { Relative } from '../game/types'
import { fmtMoney } from '../game/util'
import { compact } from './format'
import { ActionButton, type PanelProps } from './Panels'

type Shelf = 'store' | 'cash' | 'jewelry' | 'car' | 'wine' | 'item' | 'property'
const SHELVES: Record<Shelf, string> = {
  store: 'Something nice',
  cash: 'Cash',
  jewelry: 'Jewelry & watches',
  car: 'A new car',
  wine: 'Wine & spirits',
  item: 'Something you own',
  property: 'A property you own',
}

/** Pick a gift for someone: from flowers to a house. */
export function GiftMenu(props: PanelProps & { person: Relative }) {
  const { game, person: p } = props
  const [shelf, setShelf] = useState<Shelf>('store')
  const [pick, setPick] = useState('')
  const options: [string, string][] =
    shelf === 'store'
      ? (Object.keys(STORE_GIFTS) as StoreGift[]).map((k) => [k, `${STORE_GIFTS[k].label} (${fmtMoney(STORE_GIFTS[k].cost)})`])
      : shelf === 'cash'
        ? CASH_GIFTS.map((n) => [String(n), fmtMoney(n)])
        : shelf === 'item'
          ? game.lifestyle.items.map((i) => [i.id, `${i.name} (worth ${compact(i.value)})`])
          : shelf === 'property'
            ? game.properties.map((q) => [q.id, `${propertyTitle(q)}, ${q.address} (worth ${compact(q.value)})`])
            : boutiqueGifts()
                .filter(([, d]) => (shelf === 'jewelry' ? d.category === 'jewelry' || d.category === 'watch' : d.category === shelf))
                .map(([k, d]) => [k, `${d.make} ${d.name} (${compact(d.price)})`])
  const id = options.some(([k]) => k === pick) ? pick : (options[0]?.[0] ?? '')
  const gift: GiftChoice | null = !id
    ? null
    : shelf === 'store'
      ? { kind: 'store', id: id as StoreGift }
      : shelf === 'cash'
        ? { kind: 'cash', amount: Number(id) }
        : shelf === 'item'
          ? { kind: 'item', id }
          : shelf === 'property'
            ? { kind: 'property', id }
            : { kind: 'boutique', id }
  const info = gift ? giftOf(game, p, gift) : null
  const problem = gift ? giftProblem(game, p, gift) : 'Nothing to give here yet.'
  const tax = info ? giftTaxOn(game, p, info.value) : 0
  return (
    <div className="talk-menu gift-menu">
      <div className="button-wrap">
        <select className="select small" value={shelf} onChange={(e) => setShelf(e.target.value as Shelf)}>
          {Object.entries(SHELVES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        {options.length > 0 && (
          <select className="select small" value={id} onChange={(e) => setPick(e.target.value)}>
            {options.map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        )}
        {gift && <ActionButton {...props} action={{ type: 'give_gift', personId: p.id, gift }} label="Give it" disabled={!!problem} />}
      </div>
      {info && !problem && (
        <p className="small muted">
          Worth {fmtMoney(info.value)} · about +{giftCloseness(p, info.value)} closeness
          {tax ? ` · gift tax ${fmtMoney(tax)}` : info.value > 19_000 && p.relation !== 'spouse' ? ' · uses some of your lifetime gift exemption' : ''}
          {shelf === 'property' ? '. The deed goes to them, and so do its rent and costs.' : ''}
        </p>
      )}
      {problem && <p className="small muted">{problem}</p>}
      {p.gifts && p.gifts.length > 0 && <p className="small muted">You've given them: {p.gifts.slice(-4).map((g) => g.name).join(', ')}.</p>}
    </div>
  )
}

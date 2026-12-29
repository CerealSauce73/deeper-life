import type { Action } from '../game/engine'
import { fmtMoney } from '../game/util'
import { EXCLUSIVE_MARKUP, VENUE_LABEL, exclusiveBoost, venuesOf } from '../game/venues'
import { CHEAP_CLUB, PRICEY_BOTTLE } from '../game/vineyards'
import type { ScreenProps } from './format'

export interface PourLevel {
  key: string
  label: string
  /** Venue ids it's exclusive to. */
  only: string[]
  /** Cases a year this level brings out, to compare with what the venues drink. */
  supply: number
  price: number
}

type Props = ScreenProps & {
  drink: 'wine' | 'spirits'
  label: string
  /** Venue ids pouring it as the house pour. */
  house: string[]
  levels: PourLevel[]
  houseAction: (venue: string, on: boolean) => Action
  exclusiveAction: (level: string, venue: string, on: boolean) => Action
}

/** Every venue you own, with a house-pour switch and an exclusive switch for each level or age. */
export function PourTable(props: Props) {
  const { game, drink, label, house, levels, run, locked } = props
  const venues = venuesOf(game)
  if (!venues.length) return null
  const top = Math.max(...levels.map((l) => l.price))
  return (
    <>
      <h5>Your venues</h5>
      <p className="muted small">
        Golf clubs, casinos and your restaurant, bar and hotel businesses can pour {label}. The house pour sells at about 90% of the bottle price, after anything exclusive. Mark a level exclusive and
        it only goes to the venues you tick, at {Math.round((EXCLUSIVE_MARKUP - 1) * 100)}% more: stores and distributors never get it, and what the venues don&apos;t drink waits in the warehouse.
        Exclusive labels add prestige to the venue. A bottle over {fmtMoney(PRICEY_BOTTLE)} at a place rated under {CHEAP_CLUB} cheapens the label.
      </p>
      <div className="table-wrap">
        <table className="metric-table small">
          <thead>
            <tr>
              <th>Venue</th>
              <th>Drinks a year</th>
              <th>House pour</th>
              {levels.map((l) => (
                <th key={l.key}>Only here: {l.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {venues.map((v) => {
              const boost = exclusiveBoost(game, v.id)
              return (
                <tr key={v.id}>
                  <td>
                    <strong>{v.name}</strong>
                    <div className="muted">
                      {VENUE_LABEL[v.kind]} · rated {v.rating} · {v.size}
                      {boost > 0 && ` · +${boost} from exclusives`}
                      {v.rating < CHEAP_CLUB && top >= PRICEY_BOTTLE && <span className="negative"> · too modest for the top bottles</span>}
                    </div>
                  </td>
                  <td>{v[drink].toLocaleString('en-US')} cases</td>
                  <td>
                    <input type="checkbox" checked={house.includes(v.id)} disabled={locked} onChange={(e) => run(props.houseAction(v.id, e.target.checked))} />
                  </td>
                  {levels.map((l) => (
                    <td key={l.key}>
                      <input type="checkbox" checked={l.only.includes(v.id)} disabled={locked} onChange={(e) => run(props.exclusiveAction(l.key, v.id, e.target.checked))} />
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {levels
        .filter((l) => l.only.length)
        .map((l) => {
          const thirst = venues.filter((v) => l.only.includes(v.id)).reduce((a, v) => a + v[drink], 0)
          return (
            <p key={l.key} className="small">
              <strong>{l.label}</strong> is exclusive to {l.only.length} venue{l.only.length > 1 ? 's' : ''}. They drink up to {thirst.toLocaleString('en-US')} cases a year (shared with anything else
              they pour); about {l.supply.toLocaleString('en-US')} are bottled for them a year, after the angels' share and what you set aside.
              {l.supply > thirst * 1.2 && <span className="negative"> More than they can pour: the rest piles up in the warehouse.</span>}
            </p>
          )
        })}
    </>
  )
}

const KEEP_OPTIONS = [0, 1, 2, 5, 10, 25, 50, 100, 250]

/** How many cases of each level go straight to your own cellar or bar before anything is sold. */
export function KeepForMe(props: ScreenProps & { levels: { key: string; label: string; keep: number; price: number }[]; keepAction: (level: string, n: number) => Action; note: string }) {
  const { levels, run, locked } = props
  return (
    <>
      <h5>Set aside for you</h5>
      <p className="muted small">{props.note} The cases skip the venues and stores and land in Lifestyle › My things, to drink, gift or sell.</p>
      <div className="button-wrap">
        {levels.map((l) => (
          <label key={l.key} className="small">
            {l.label}{' '}
            <select className="select small" disabled={locked} value={l.keep} onChange={(e) => run(props.keepAction(l.key, Number(e.target.value)))}>
              {[...new Set([...KEEP_OPTIONS, l.keep])]
                .sort((a, b) => a - b)
                .map((n) => (
                  <option key={n} value={n}>
                    {n ? `${n} case${n > 1 ? 's' : ''} (${fmtMoney(n * 12 * l.price)})` : 'None'}
                  </option>
                ))}
            </select>
          </label>
        ))}
      </div>
    </>
  )
}

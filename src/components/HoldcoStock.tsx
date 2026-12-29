import { useState } from 'react'
import {
  CORP_TAX,
  FLOATS,
  OFFER_PRICE,
  PRIVATE_PREMIUM,
  TRADE_STEPS,
  UNDERWRITING,
  buyBackCost,
  fairValue,
  heldUnits,
  ipoProblem,
  ipoQuote,
  listingOf,
  marketCap,
  navOf,
  privateProblem,
  publicCosts,
  tradeProblem,
} from '../game/holdco'
import { MOVE_COST, holdingOf, unitsOf, type HoldKind } from '../game/holdings'
import { fmtMoney } from '../game/util'
import { compact, ledger, pct, type ScreenProps } from './format'
import { Btn } from './ui'

/** Taking a holding company public, and running it once it is. */
export function HoldcoStock(props: ScreenProps & { kind: HoldKind }) {
  const { game, kind } = props
  const [float, setFloat] = useState(FLOATS[0])
  const l = listingOf(game, kind)
  const h = holdingOf(game, kind)
  const reit = kind === 'realty'
  if (!l) {
    const why = ipoProblem(game, kind, float)
    const q = ipoQuote(game, kind, float)
    return (
      <div className="info-card">
        <h4>Take it public</h4>
        <p className="small">
          The parent company lists on the stock market and every LLC under it becomes a subsidiary of a public company. You sell part of your stake in the IPO and keep control with the rest.
          {reit
            ? ' Real estate lists as a REIT: it pays no corporate tax as long as it pays out 90% of its income, which is why most listed landlords are REITs.'
            : ` It becomes a regular corporation: ${pct(CORP_TAX)} corporate tax before dividends, where your LLCs paid none.`}{' '}
          From then on outside shareholders own their slice of every profit, and the company pays for audits, the listing, a board and investor relations. Moving more in pays you in new shares; taking
          something back out means buying out the other shareholders' part.
        </p>
        <p className="small">
          Underwriters would value it at about <strong>{compact(q.value)}</strong> (assets {compact(navOf(game, kind))}). Selling {pct(float)} at {fmtMoney(OFFER_PRICE)} a share raises{' '}
          {compact(q.raised)}; after the banks' {pct(UNDERWRITING, 1)} and lawyers you'd get <strong>{compact(q.proceeds)}</strong>, taxed as a capital gain.
        </p>
        <div className="button-wrap">
          <select className="select small" value={float} onChange={(e) => setFloat(Number(e.target.value))}>
            {FLOATS.map((f) => (
              <option key={f} value={f}>
                Sell {pct(f)}, keep {pct(1 - f)}
              </option>
            ))}
          </select>
          <Btn {...props} action={{ type: 'hold_ipo', kind, float }} disabled={!!why} title={why ?? undefined} primary>
            Go public
          </Btn>
        </div>
        {why && <p className="muted small">{why}</p>}
      </div>
    )
  }
  const units = heldUnits(game, kind)
  const loose = unitsOf(game, kind).filter((u) => !u.held)
  const cap = marketCap(l)
  const nav = navOf(game, kind)
  const pWhy = privateProblem(game, kind)
  const first = l.history[0]?.price ?? OFFER_PRICE
  return (
    <>
      <div className="info-card">
        <h4>
          {h!.name} ({l.ticker}){reit ? ' · REIT' : ''}
        </h4>
        <p className="small">
          {fmtMoney(l.price)} a share ({l.price >= first ? '+' : ''}
          {pct(l.price / first - 1)} since the IPO) · market value <strong>{compact(cap)}</strong> · assets {compact(nav)} ({cap >= nav ? 'premium' : 'discount'}{' '}
          {pct(Math.abs(cap / Math.max(1, nav) - 1))}) · you own <strong>{pct(l.ownership, 1)}</strong>, worth {compact(cap * l.ownership)}
        </p>
        <p className="muted small">The market fair value right now is about {compact(fairValue(game, kind))}. Prices drift toward it with the market.</p>
        {l.last && (
          <table className="metric-table small">
            <tbody>
              <tr>
                <td>Profit from the subsidiaries</td>
                <td>{ledger(l.last.profit)}</td>
              </tr>
              <tr>
                <td>Public company costs (audit, listing, board, investor relations)</td>
                <td>{ledger(-l.last.costs)}</td>
              </tr>
              {!reit && (
                <tr>
                  <td>Corporate tax</td>
                  <td>{ledger(-l.last.tax)}</td>
                </tr>
              )}
              <tr>
                <td>Outside shareholders' part ({pct(1 - l.ownership)})</td>
                <td>{ledger(-l.last.outside)}</td>
              </tr>
              {l.last.special > 0 && (
                <tr>
                  <td>Special dividend to outside shareholders (subsidiaries sold)</td>
                  <td>{ledger(-l.last.special)}</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
        {!l.last && <p className="muted small">Public company costs run about {compact(publicCosts(game, kind))} a year. The first year's numbers come at your next birthday.</p>}
        {l.history.length > 1 && <p className="muted small">Share price by year: {l.history.map((x) => `${x.year}: $${x.price.toFixed(2)}`).join(' · ')}</p>}
        <div className="button-wrap">
          {TRADE_STEPS.map((d) => (
            <Btn key={`s${d}`} {...props} action={{ type: 'hold_trade', kind, delta: -d }} disabled={!!tradeProblem(game, kind, -d)} title={tradeProblem(game, kind, -d) ?? undefined}>
              Sell {pct(d)} ({compact(cap * d * 0.97)})
            </Btn>
          ))}
          {TRADE_STEPS.map((d) => (
            <Btn key={`b${d}`} {...props} action={{ type: 'hold_trade', kind, delta: d }} disabled={!!tradeProblem(game, kind, d)} title={tradeProblem(game, kind, d) ?? undefined}>
              Buy {pct(d)} ({compact(cap * d * 1.03)})
            </Btn>
          ))}
          <Btn {...props} action={{ type: 'hold_private', kind }} disabled={!!pWhy} title={pWhy ?? undefined}>
            Take private ({compact(cap * (1 - l.ownership) * (1 + PRIVATE_PREMIUM))})
          </Btn>
        </div>
      </div>
      <div className="info-card">
        <h4>Subsidiaries</h4>
        <ul className="job-list">
          {units.map((u) => {
            const name = unitsOf(game, kind).find((x) => x.id === u.id)?.llc ?? (u.id === 'mgmt' ? 'Property management company' : u.id)
            const cost = buyBackCost(game, kind, u.id)
            return (
              <li key={u.id}>
                <div className="small">
                  <strong>{name}</strong>
                  <span className="muted">
                    {' '}
                    · worth {compact(u.value)} · last year {ledger(u.profit)}
                  </span>
                </div>
                {u.id !== 'mgmt' && (
                  <Btn {...props} action={{ type: 'hold_out', kind, id: u.id }} disabled={game.money < cost} title="Independent directors sell it back to you at fair value">
                    Buy it back ({compact(cost)})
                  </Btn>
                )}
              </li>
            )
          })}
        </ul>
        {loose.length > 0 && (
          <div className="button-wrap">
            <span className="small">
              {loose.length} you own directly. Moving {loose.length === 1 ? 'it' : 'them'} in pays you in new {l.ticker} shares.
            </span>
            <Btn {...props} action={{ type: 'hold_move', kind }} disabled={game.money < MOVE_COST * loose.length}>
              Move {loose.length === 1 ? 'it' : `all ${loose.length}`} in
            </Btn>
          </div>
        )}
      </div>
    </>
  )
}

import { capTable } from '../game/captable'
import type { Business } from '../game/types'
import { compact, fmtPrice, pct, type ScreenProps } from './format'

const KIND: Record<string, string> = { you: 'Founder', partner: 'Partner', investor: 'Investor', firm_partners: 'Partners', activist: 'Activist', public: 'Public float' }

/** Every owner of the company, their slice, shares and what it's worth at today's value. */
export function CapTableView({ game, b }: ScreenProps & { b: Business }) {
  const t = capTable(game, b)
  const unit = b.listing ? 'Shares' : 'Units'
  return (
    <div className="sub-section">
      <h5>Cap table</h5>
      <p className="muted small">
        {b.listing
          ? `${t.shares.toLocaleString('en-US')} shares outstanding at ${fmtPrice(t.pricePerShare)}, a market value of ${compact(t.value)}.`
          : `Private companies don't trade, so ownership is counted in ${t.shares.toLocaleString('en-US')} units at today's valuation of ${compact(t.value)} (${fmtPrice(t.pricePerShare)} a unit).`}{' '}
        {t.control ? 'You hold a majority and control the votes.' : 'You do not hold a majority of the votes.'}
        {b.board && ` The board has ${b.board.seats} seats.`}
      </p>
      <div className="table-wrap">
        <table className="metric-table small">
          <thead>
            <tr>
              <th>Holder</th>
              <th>Type</th>
              <th className="num">{unit}</th>
              <th className="num">Owned</th>
              <th className="num">Worth today</th>
              <th className="num">Put in</th>
              <th className="num">Multiple</th>
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r) => (
              <tr key={r.name + r.kind}>
                <td>
                  <strong>{r.name}</strong>
                  {r.note && <div className="muted">{r.note}</div>}
                </td>
                <td>{KIND[r.kind]}</td>
                <td className="num">{r.shares.toLocaleString('en-US')}</td>
                <td className="num">{pct(r.share, 1)}</td>
                <td className="num">{compact(r.value)}</td>
                <td className="num">{r.invested !== undefined ? compact(r.invested) : '-'}</td>
                <td className="num">{r.invested ? `${(r.value / r.invested).toLocaleString('en-US', { maximumFractionDigits: r.value / r.invested >= 100 ? 0 : 1 })}x` : '-'}</td>
              </tr>
            ))}
            {t.unlisted > 0.0005 && (
              <tr>
                <td className="muted">Not held by anyone listed</td>
                <td />
                <td className="num">{Math.round(t.unlisted * t.shares).toLocaleString('en-US')}</td>
                <td className="num">{pct(t.unlisted, 1)}</td>
                <td className="num">{compact(t.unlisted * t.value)}</td>
                <td />
                <td />
              </tr>
            )}
            <tr className="total">
              <td>Total</td>
              <td />
              <td className="num">{t.shares.toLocaleString('en-US')}</td>
              <td className="num">100%</td>
              <td className="num">{compact(t.value)}</td>
              <td className="num">{compact(b.paidIn)}</td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}

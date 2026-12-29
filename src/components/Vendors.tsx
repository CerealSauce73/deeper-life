import { useState } from 'react'
import {
  PROGRAMS,
  TERMS,
  TIERS,
  bidProblem,
  breakFee,
  catDef,
  catsOf,
  hasVendors,
  leverage,
  marketIndex,
  pushProblem,
  rateNow,
  signProblem,
  spendOf,
  vendorsOf,
  OWN_PRICING,
  type Program,
  type VendorCat,
} from '../game/vendors'
import type { Business } from '../game/types'
import { compact, pct, type ScreenProps } from './format'
import { Btn } from './ui'

const under = (r: number) => (Math.abs(1 - r) < 0.0005 ? 'at market' : `${pct(Math.abs(1 - r), 1)} ${r < 1 ? 'under' : 'over'} market`)

/** A company's vendors: who it buys from, on what terms, and its cost-cutting program. */
export function VendorsView(props: ScreenProps & { b: Business }) {
  const { b, game } = props
  const [term, setTerm] = useState(3)
  if (!hasVendors(b)) return <p className="muted small">A fund buys almost nothing in bulk: its costs are people and data.</p>
  const v = vendorsOf(b)
  const cats = catsOf(b)
  const saved = Object.values(v.last ?? {}).reduce((x, y) => x + (y?.saved ?? 0), 0)
  const q = v.quotes?.age === game.character.age ? v.quotes : undefined
  const program = v.program ?? 'none'
  const totals = cats.reduce(
    (t, cat) => {
      const m = spendOf(b, cat)
      return { market: t.market + m, pay: t.pay + Math.round(m * rateNow(game, b, cat)) }
    },
    { market: 0, pay: 0 },
  )
  return (
    <>
      <div className="info-card">
        <h4>Vendors</h4>
        <p className="muted small">
          With no contract you pay the going rate. Put a category out to bid for three quotes: bigger spend gets more leverage, longer deals are cheaper, and a strong CFO squeezes more. A signed price
          stays fixed while the market moves. Budget vendors break down more and hurt quality; premium ones cost more and help your name.
        </p>
        {v.last && (
          <p className="small">
            Last year your deals {saved >= 0 ? 'saved' : 'cost'} <strong className={saved >= 0 ? 'positive' : 'negative'}>{compact(Math.abs(saved))}</strong> against market rates.
          </p>
        )}
        <table className="metric-table small">
          <thead>
            <tr>
              <th>What</th>
              <th title="What this would cost a year at market rates, with no deal">At market/yr</th>
              <th>You pay/yr</th>
              <th>Saving/yr</th>
              <th>Vendor and terms</th>
              <th>Market</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {cats.map((cat) => {
              const d = catDef(b, cat)
              const c = v.contracts[cat]
              const r = rateNow(game, b, cat)
              const bWhy = bidProblem(game, b, cat)
              const pWhy = pushProblem(b, cat)
              return (
                <tr key={cat}>
                  <td>{d.label}</td>
                  <td>{compact(spendOf(b, cat))}</td>
                  <td>{compact(Math.round(spendOf(b, cat) * r))}</td>
                  <td className={r < 1 ? 'positive' : r > 1 ? 'negative' : 'muted'}>
                    {Math.abs(1 - r) < 0.0005 ? '-' : `${r > 1 ? '-' : ''}${compact(Math.abs(Math.round(spendOf(b, cat) * (1 - r))))}`}
                  </td>
                  <td>
                    {c ? (
                      <>
                        {c.vendor}{' '}
                        <span className="muted">
                          ({TIERS[c.tier].label.toLowerCase()}, quality {c.quality})
                        </span>{' '}
                        · {under(r)} · {c.left} of {c.term} yr left, about {compact(Math.round(spendOf(b, cat) * r * c.left))} still to pay
                      </>
                    ) : (
                      <span className="muted">No contract, paying market rates</span>
                    )}
                  </td>
                  <td>
                    {marketIndex(game, cat) >= 1 ? '+' : ''}
                    {pct(marketIndex(game, cat) - 1)}
                  </td>
                  <td>
                    <div className="button-wrap">
                      <Btn {...props} action={{ type: 'vendor_bid', businessId: b.id, cat }} disabled={!!bWhy} title={bWhy ?? undefined}>
                        Get bids
                      </Btn>
                      {c && (
                        <Btn {...props} action={{ type: 'vendor_push', businessId: b.id, cat }} disabled={!!pWhy} title={pWhy ?? undefined}>
                          Push on price
                        </Btn>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <td>
                <strong>Total</strong>
              </td>
              <td>
                <strong>{compact(totals.market)}</strong>
              </td>
              <td>
                <strong>{compact(totals.pay)}</strong>
              </td>
              <td className={totals.market - totals.pay >= 0 ? 'positive' : 'negative'}>
                <strong>
                  {totals.market - totals.pay < 0 ? '-' : ''}
                  {compact(Math.abs(totals.market - totals.pay))}
                </strong>
              </td>
              <td colSpan={3} className="muted">
                {totals.market ? `${pct(Math.abs(1 - totals.pay / totals.market), 1)} ${totals.pay <= totals.market ? 'under' : 'over'} market overall` : ''}
              </td>
            </tr>
          </tfoot>
        </table>
        <p className="muted small">
          Market shows how far going rates have moved since you started. Leverage at your size: about {pct(leverage(spendOf(b, cats[0])), 1)} off for scale on the biggest line.
        </p>
      </div>
      {q && <Quotes {...props} cat={q.cat} term={term} setTerm={setTerm} />}
      <div className="info-card">
        <h4>Cost-cutting program</h4>
        <ul className="job-list">
          {(Object.keys(PROGRAMS) as Program[]).map((p) => (
            <li key={p}>
              <div className="small">
                <strong>{PROGRAMS[p].label}</strong>
                {program === p && <span className="chip new">running</span>}
                <div className="muted">{PROGRAMS[p].blurb}</div>
              </div>
              {program !== p && (
                <Btn {...props} action={{ type: 'cost_program', businessId: b.id, program: p }}>
                  {p === 'none' ? 'Stop' : 'Start'}
                </Btn>
              )}
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

function Quotes(props: ScreenProps & { b: Business; cat: VendorCat; term: number; setTerm: (n: number) => void }) {
  const { b, game, cat, term, setTerm } = props
  const q = vendorsOf(b).quotes!
  const spend = spendOf(b, cat)
  const fee = breakFee(b, cat)
  return (
    <div className="info-card">
      <h4>Bids for {catDef(b, cat).label.toLowerCase()}</h4>
      <div className="button-wrap">
        <span className="small">Contract length</span>
        <select className="select small" value={term} onChange={(e) => setTerm(Number(e.target.value))}>
          {TERMS.map((t) => (
            <option key={t} value={t}>
              {t} year{t > 1 ? 's' : ''}
            </option>
          ))}
        </select>
        {fee > 0 && <span className="small negative">Leaving the current vendor early costs {compact(fee)}</span>}
      </div>
      <ul className="job-list">
        {q.list.map((x, i) => {
          const why = signProblem(game, b, cat, i, term)
          const r = x.rates[term]
          return (
            <li key={`${x.vendor}:${x.pricing ?? ''}`}>
              <div className="small">
                <strong>{x.vendor}</strong>{' '}
                <span className="muted">
                  {x.ownId ? `· your company · ${OWN_PRICING[x.pricing!].toLowerCase()} · room reserved ahead of outside customers, no break fee` : `· ${TIERS[x.tier].label.toLowerCase()} · quality ${x.quality}`}
                </span>
                <div>
                  {under(r)} · you'd pay {compact(Math.round(spend * r))} a year instead of {compact(spend)} at market, {r <= 1 ? 'saving' : 'an extra'}{' '}
                  {compact(Math.abs(Math.round(spend * (1 - r))))} a year
                  <div className="muted">
                    Whole contract: {compact(Math.round(spend * r * term))} over {term} year{term > 1 ? 's' : ''} at today's size, {r <= 1 ? 'saving' : 'costing'}{' '}
                    {compact(Math.abs(Math.round(spend * (1 - r) * term)))} against market
                  </div>
                </div>
              </div>
              <Btn {...props} action={{ type: 'vendor_sign', businessId: b.id, cat, index: i, term }} disabled={!!why} title={why ?? undefined}>
                Sign {term} yr
              </Btn>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

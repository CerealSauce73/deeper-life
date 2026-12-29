import { useState } from 'react'
import { CLIENT_FEE, FORM_COST, MGMT_OVERHEAD, MGMT_SAVES, MGMT_SETUP, MOVE_COST, defaultName, holdingOf, looseProperties, mgmtProblem, mgmtValue, realtyBooks } from '../game/holdings'
import { inLlc } from '../game/llc'
import { propertyTitle } from '../game/realestate'
import { fmtMoney } from '../game/util'
import { compact, ledger, pct, type ScreenProps } from './format'
import { Btn, Dice } from './ui'
import { nameCtx, nameIdea } from '../game/nameIdeas'

/** Your real estate company on the Businesses page: the LLCs it owns, their books, and the management arm. */
export function RealtyCompany(props: ScreenProps) {
  const { game } = props
  const h = holdingOf(game, 'realty')
  const [name, setName] = useState(h?.name ?? defaultName(game, 'realty'))
  const loose = looseProperties(game)
  const bare = game.properties.filter((p) => !inLlc(p) && p.kind !== 'land' && p.use === 'rental').length
  if (!h)
    return (
      <div className="info-card">
        <h4>Real estate company</h4>
        <p className="small">
          Developers keep each building in its own LLC and own all of them through one parent company. Form yours, then move your properties' LLCs under it. It shows here with combined books, and it
          can start its own property management company: that runs your buildings at cost instead of paying an outside manager, and takes on other owners' buildings for fees.
        </p>
        <div className="button-wrap">
          <input className="input small" value={name} onChange={(e) => setName(e.target.value)} />
          <Dice onPick={() => setName(nameIdea('realty', nameCtx(game)))} />
          <Btn {...props} action={{ type: 'hold_form', kind: 'realty', name }} disabled={game.money < FORM_COST || !name.trim()} primary>
            Form it ({fmtMoney(FORM_COST)})
          </Btn>
        </div>
        {!game.properties.some(inLlc) && <p className="muted small">Your properties need their own LLCs first: Real estate › My properties › Put everything in LLCs.</p>}
      </div>
    )
  const b = realtyBooks(game)
  const m = h.mgmt
  return (
    <>
      <div className="info-card">
        <h4>{h.name}</h4>
        <p className="small">
          {b.rows.length} propert{b.rows.length === 1 ? 'y' : 'ies'} · worth <strong>{compact(b.value)}</strong> · debt {compact(b.debt)} · equity <strong>{compact(b.equity)}</strong> · formed at age{' '}
          {h.formed}
        </p>
        <table className="metric-table small">
          <tbody>
            <tr>
              <td>Rent this year (your share, expected)</td>
              <td>{ledger(Math.round(b.rent))}</td>
            </tr>
            <tr>
              <td>After managers, staff, taxes and upkeep (NOI)</td>
              <td>{ledger(Math.round(b.noi))}</td>
            </tr>
            <tr>
              <td>Loan payments</td>
              <td>{ledger(-Math.round(b.payments))}</td>
            </tr>
            <tr>
              <td>
                <strong>Cash flow</strong>
              </td>
              <td className={b.cashFlow < 0 ? 'negative' : 'positive'}>
                <strong>{ledger(Math.round(b.cashFlow))}</strong>
              </td>
            </tr>
            {m?.last && (
              <tr>
                <td>Management company profit (fees and savings)</td>
                <td>{ledger(m.last.profit)}</td>
              </tr>
            )}
          </tbody>
        </table>
        {loose.length > 0 && (
          <div className="button-wrap">
            <span className="small">
              {loose.length} LLC{loose.length === 1 ? '' : 's'} not under {h.name} yet
            </span>
            <Btn {...props} action={{ type: 'hold_move', kind: 'realty' }} disabled={game.money < MOVE_COST * loose.length} primary>
              Move {loose.length === 1 ? 'it' : `all ${loose.length}`} under the company ({fmtMoney(MOVE_COST * loose.length)})
            </Btn>
          </div>
        )}
        {bare > 0 && (
          <p className="muted small">
            {bare} rental{bare === 1 ? '' : 's'} with no LLC can't join until you form one for it in Real estate › My properties.
          </p>
        )}
        <div className="button-wrap">
          <input className="input small" value={name} onChange={(e) => setName(e.target.value)} />
          <Dice onPick={() => setName(nameIdea('realty', nameCtx(game)))} />
          <Btn {...props} action={{ type: 'hold_rename', kind: 'realty', name }} disabled={!name.trim() || name.trim() === h.name}>
            Rename
          </Btn>
        </div>
      </div>

      <div className="info-card">
        <h4>Property management</h4>
        {m ? (
          <>
            <p className="small">
              Running since age {m.formed}. Manages your {b.rows.filter((r) => r.p.use === 'rental').length} rentals at cost (saving {pct(MGMT_SAVES)} of the outside manager's cut) and{' '}
              <strong>{m.clients}</strong> outside client building
              {m.clients === 1 ? '' : 's'} at about {compact(CLIENT_FEE)} a year each.
              {mgmtValue(game) > 0 ? ` Worth about ${compact(mgmtValue(game))} on its own.` : ''}
            </p>
            {m.last && (
              <table className="metric-table small">
                <tbody>
                  <tr>
                    <td>Fees from outside owners</td>
                    <td>{ledger(m.last.fees)}</td>
                  </tr>
                  <tr>
                    <td>Saved on managing your own buildings</td>
                    <td>{ledger(m.last.saved)}</td>
                  </tr>
                  <tr>
                    <td>Staff and offices</td>
                    <td>{ledger(-m.last.overhead)}</td>
                  </tr>
                  <tr>
                    <td>
                      <strong>Profit</strong>
                    </td>
                    <td className={m.last.profit < 0 ? 'negative' : 'positive'}>
                      <strong>{ledger(m.last.profit)}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            )}
            <p className="muted small">More buildings of your own bring more outside clients.</p>
            <Btn {...props} action={{ type: 'mgmt_close' }}>
              Shut it down
            </Btn>
          </>
        ) : (
          <>
            <p className="small">
              Start your own management company: {fmtMoney(MGMT_SETUP)} to set up, about {compact(MGMT_OVERHEAD)} a year in staff. It runs your rentals at cost and signs outside clients over time.
            </p>
            <div className="button-wrap">
              <Btn {...props} action={{ type: 'mgmt_start' }} disabled={!!mgmtProblem(game)} primary>
                Start it
              </Btn>
              {mgmtProblem(game) && <span className="muted small">{mgmtProblem(game)}</span>}
            </div>
          </>
        )}
      </div>

      {b.rows.length > 0 && (
        <div className="sky-scroll">
          <table className="metric-table small sky-table">
            <thead>
              <tr>
                <th>Property (LLC)</th>
                <th>Rent</th>
                <th>NOI</th>
                <th>Debt</th>
                <th>Cash flow</th>
                <th>Value</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r) => (
                <tr key={r.p.id}>
                  <td>
                    {propertyTitle(r.p)}
                    <br />
                    <span className="muted">{r.p.llc?.name}</span>
                  </td>
                  <td>{compact(r.rent)}</td>
                  <td>{compact(r.noi)}</td>
                  <td>{compact(r.debt)}</td>
                  <td className={r.cashFlow < 0 ? 'negative' : ''}>{compact(r.cashFlow)}</td>
                  <td>{compact(r.value)}</td>
                  <td>
                    <Btn {...props} action={{ type: 'hold_out', kind: 'realty', id: r.p.id }}>
                      Take out
                    </Btn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

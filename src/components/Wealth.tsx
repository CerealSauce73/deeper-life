import { useState } from 'react'
import { AmountPick } from './AmountPick'
import { CIO_SALARY, MAIN, MANDATES, WEALTH_FIRMS, cioProblem, feeOn, firmOf, hireProblem, mainUnderCio, record, takeLimit, wealthOf, wealthValue, type Mandate, POLICY_SHARES, cioMix, fitPolicy, policyOf } from '../game/wealth'
import { advisorFirmDef } from '../game/team'
import { compact, pct, type ScreenProps } from './format'
import { Btn } from './ui'

const AMOUNTS = [50_000, 250_000, 1e6, 5e6, 10e6, 25e6, 100e6, 500e6, 1e9]

const signed = (n: number, digits = 1) => `${n >= 0 ? '+' : ''}${pct(n, digits)}`

/** Several wealth managers, each with a slice, compared against the market every year. */
export function WealthTeam(props: ScreenProps) {
  const { game } = props
  const w = wealthOf(game)
  const [firm, setFirm] = useState('jpm')
  const [mandate, setMandate] = useState<Mandate>('balanced')
  const [amount, setAmount] = useState(10e6)
  const [moveFrom, setMoveFrom] = useState('')
  const [moveTo, setMoveTo] = useState('')
  const [moveAmt, setMoveAmt] = useState(5e6)
  const [rowAmt, setRowAmt] = useState(1e6)
  const [fromMain, setFromMain] = useState(false)
  const main = mainUnderCio(game)
  const why = hireProblem(game, firm, mandate, amount, fromMain && main)
  const f = firmOf(firm)
  const total = wealthValue(game)
  const cWhy = cioProblem(game)
  const firms = [...Object.keys(WEALTH_FIRMS).filter((id) => WEALTH_FIRMS[id].min >= 5e6 || WEALTH_FIRMS[id].index), ...(w.cio ? ['cio'] : [])]
  if (!w.slices.length && !w.cio && cWhy) return null
  return (
    <div className="sub-section">
      <h5>Family office: outside managers</h5>
      <p className="muted small">
        The very rich don't keep everything with one bank. Their family office hires a chief investment officer, who splits the money between a few outside managers, each with its own mandate,
        compares them against the market every year and moves money from the laggards to the winners. A CIO costs a salary instead of a percentage, so it pays off on big money.
      </p>
      <h5>Chief investment officer</h5>
      {w.cio ? (
        <div className="button-wrap">
          <span className="small">
            <strong>{w.cio.name}</strong> · skill {w.cio.skill} · {compact(w.cio.salary)}/yr plus a bonus for beating the market. Pick "Your family office" below to have them run money in-house.
          </span>
          <Btn {...props} action={{ type: 'wealth_cio', hire: false }}>
            Let go
          </Btn>
        </div>
      ) : (
        <div className="button-wrap">
          <Btn {...props} action={{ type: 'wealth_cio', hire: true }} disabled={!!cWhy} title={cWhy ?? undefined}>
            Hire a CIO ({compact(CIO_SALARY)}/yr)
          </Btn>
          <span className="muted small">{cWhy ?? 'Needed before you can split money across outside managers.'}</span>
        </div>
      )}
      {!w.cio && w.slices.length > 0 && <p className="muted small">You have outside accounts from before. Move them into your main wealth manager's account, or keep them running as they are.</p>}
      {(w.slices.length > 0 || main) && (
        <>
          <table className="metric-table small">
            <thead>
              <tr>
                <th>Manager</th>
                <th>Mandate</th>
                <th>Balance</th>
                <th>Last year</th>
                <th title="Average yearly return after fees, against the market over the same years">3-yr vs market</th>
                <th>Since start</th>
                <th>Fee/yr</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {main && <MainRow {...props} />}
              {w.slices.map((x) => {
                const r = record(game, x)
                const last = x.history[x.history.length - 1]
                const beat = r.mine - r.bench
                return (
                  <tr key={x.id}>
                    <td>
                      <strong>{firmOf(x.firm).name}</strong>
                      <div className="muted">
                        {x.manager} · skill {x.skill}
                      </div>
                    </td>
                    <td>{MANDATES[x.mandate].label}</td>
                    <td>{compact(x.balance)}</td>
                    <td className={last === undefined ? 'muted' : last >= 0 ? 'positive' : 'negative'}>{last === undefined ? '-' : signed(last)}</td>
                    <td className={!r.years ? 'muted' : beat >= 0 ? 'positive' : 'negative'}>{r.years ? `${signed(r.mine)} (${beat >= 0 ? 'beat' : 'trailed'} by ${pct(Math.abs(beat), 1)})` : '-'}</td>
                    <td className={x.balance >= x.contributed ? 'positive' : 'negative'}>
                      {x.balance >= x.contributed ? '+' : '-'}
                      {compact(Math.abs(x.balance - x.contributed))}
                    </td>
                    <td>{x.firm === 'cio' ? 'salary' : compact(x.fee || feeOn(firmOf(x.firm), x.balance, x.mandate))}</td>
                    <td>
                      <div className="button-wrap">
                        <Btn {...props} action={{ type: 'wealth_add', id: x.id, amount: rowAmt }} disabled={game.money < rowAmt}>
                          Add
                        </Btn>
                        <Btn {...props} action={{ type: 'wealth_take', id: x.id, amount: rowAmt }} title={x.mandate === 'alternatives' ? `Up to ${compact(takeLimit(x))} this year` : undefined}>
                          Take
                        </Btn>
                        <Btn {...props} action={{ type: 'wealth_take', id: x.id, amount: 'all' }}>
                          {x.mandate === 'alternatives' ? 'Take 25%' : 'Close'}
                        </Btn>
                        {game.pros.advisor && (
                          <Btn {...props} action={{ type: 'wealth_fold', id: x.id }} title="Move it into your main wealth manager's account">
                            To main account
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
                <td colSpan={2}>
                  <strong>Total</strong>
                </td>
                <td>
                  <strong>{compact(total + (main ? game.managed.balance : 0))}</strong>
                </td>
                <td colSpan={5} className="muted">
                  Add/Take amount{' '}
                  <AmountPick amounts={AMOUNTS} value={rowAmt} onChange={setRowAmt} />
                </td>
              </tr>
            </tfoot>
          </table>
          {w.slices.length + (main ? 1 : 0) > 1 && (
            <div className="button-wrap">
              <span className="small">Move</span>
              <AmountPick amounts={AMOUNTS} value={moveAmt} onChange={setMoveAmt} />
              <span className="small">from</span>
              <select className="select small" value={moveFrom} onChange={(e) => setMoveFrom(e.target.value)}>
                <option value="">Pick a manager</option>
                {main && <option value={MAIN}>Main account ({advisorFirmDef(game)?.name})</option>}
                {w.slices.map((x) => (
                  <option key={x.id} value={x.id}>
                    {firmOf(x.firm).name} ({MANDATES[x.mandate].label})
                  </option>
                ))}
              </select>
              <span className="small">to</span>
              <select className="select small" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                <option value="">Pick a manager</option>
                {main && <option value={MAIN}>Main account ({advisorFirmDef(game)?.name})</option>}
                {w.slices.map((x) => (
                  <option key={x.id} value={x.id}>
                    {firmOf(x.firm).name} ({MANDATES[x.mandate].label})
                  </option>
                ))}
              </select>
              <Btn {...props} action={{ type: 'wealth_move', from: moveFrom, to: moveTo, amount: moveAmt }} disabled={!moveTo || !moveFrom || moveFrom === moveTo}>
                Move it
              </Btn>
            </div>
          )}
        </>
      )}
      {w.cio && (
        <>
          <div className="button-wrap">
            <select className="select small" value={firm} onChange={(e) => setFirm(e.target.value)}>
              {firms.map((id) => (
                <option key={id} value={id}>
                  {firmOf(id).name}
                  {id === 'cio' ? '' : ` · from ${compact(firmOf(id).min)} · ${pct(firmOf(id).fee, 2)}`}
                </option>
              ))}
            </select>
            <select className="select small" value={mandate} onChange={(e) => setMandate(e.target.value as Mandate)}>
              {(Object.keys(MANDATES) as Mandate[]).map((m) => (
                <option key={m} value={m}>
                  {MANDATES[m].label}
                </option>
              ))}
            </select>
            <AmountPick amounts={AMOUNTS} value={amount} onChange={setAmount} />
            {main && (
              <select className="select small" value={fromMain ? 'main' : 'cash'} onChange={(e) => setFromMain(e.target.value === 'main')}>
                <option value="cash">from your bank cash</option>
                <option value="main">from your main account</option>
              </select>
            )}
            <Btn {...props} action={{ type: 'wealth_hire', firm, mandate, amount, fromMain: fromMain && main }} disabled={!!why} title={why ?? undefined} primary>
              Give them the money
            </Btn>
          </div>
          <p className="muted small">
            {why ?? `${f.blurb} ${MANDATES[mandate].blurb}`}
            {!why && firm !== 'cio' ? ` About ${compact(feeOn(f, amount, mandate))} a year in fees on this.` : ''}
          </p>
        </>
      )}
    </div>
  )
}

/** Your main account with your private bank, shown as one of the managers your CIO oversees. */
function MainRow(props: ScreenProps) {
  const { game } = props
  const m = game.managed
  const f = advisorFirmDef(game)!
  const hist = (m.history ?? []).slice(-3)
  const bench = (m.bench ?? []).slice(-hist.length)
  const mine = hist.length ? hist.reduce((a, b) => a + b, 0) / hist.length : 0
  const mkt = bench.length ? bench.reduce((a, b) => a + b, 0) / bench.length : 0
  const beat = mine - mkt
  const last = m.history?.[m.history.length - 1]
  return (
    <tr>
      <td>
        <strong>{f.name}</strong> <span className="chip">main account</span>
        <div className="muted">
          {game.pros.advisor!.name} · skill {game.pros.advisor!.skill}
        </div>
      </td>
      <td>{MANDATES[m.strategy].label}</td>
      <td>{compact(m.balance)}</td>
      <td className={last === undefined ? 'muted' : last >= 0 ? 'positive' : 'negative'}>{last === undefined ? '-' : signed(last)}</td>
      <td className={!hist.length ? 'muted' : beat >= 0 ? 'positive' : 'negative'}>{hist.length ? `${signed(mine)} (${beat >= 0 ? 'beat' : 'trailed'} by ${pct(Math.abs(beat), 1)})` : '-'}</td>
      <td className={m.balance >= m.contributed ? 'positive' : 'negative'}>
        {m.balance >= m.contributed ? '+' : '-'}
        {compact(Math.abs(m.balance - m.contributed))}
      </td>
      <td>{m.fee ? compact(m.fee) : '-'}</td>
      <td className="muted">Strategy, deposits and private funds are set in the wealth manager section above. Your CIO's oversight trims the bank's fee by 20%.</td>
    </tr>
  )
}

/** The CIO's target mix, which they rebalance to every year. */
export function CioPolicyBox(props: ScreenProps) {
  const { game, run, locked } = props
  const w = wealthOf(game)
  if (!w.cio) return null
  const p = policyOf(game)
  const m = cioMix(game)
  const outside = Math.max(0, 1 - p.main - p.inhouse)
  const set = (main: number, inhouse: number, cut = p.cut) => run({ type: 'wealth_policy', policy: { main, inhouse: fitPolicy(main, inhouse), cut } })
  const row = (label: string, now: number, target: number) => (
    <tr>
      <td className="small">{label}</td>
      <td className="num small">{compact(now)}</td>
      <td className="num small">{compact(target)}</td>
    </tr>
  )
  return (
    <div className="sub-section">
      <h5>Your CIO's target mix</h5>
      <p className="muted small">
        Every year {w.cio.name} moves money between your main account, the in-house fund and outside managers to get back to this mix, and pulls money from outside managers who've trailed the
        market for three years. Part of a bucket with no account yet stays where it is.
      </p>
      <div className="button-wrap">
        <span className="small">Main account</span>
        <select className="select small" value={p.main} disabled={locked} onChange={(e) => set(Number(e.target.value), p.inhouse)}>
          {POLICY_SHARES.map((x) => (
            <option key={x} value={x}>
              {pct(x)}
            </option>
          ))}
        </select>
        <span className="small">In-house</span>
        <select className="select small" value={p.inhouse} disabled={locked} onChange={(e) => set(p.main, Number(e.target.value))}>
          {POLICY_SHARES.filter((x) => x <= 1 - p.main + 1e-9).map((x) => (
            <option key={x} value={x}>
              {pct(x)}
            </option>
          ))}
        </select>
        <span className="small">Outside managers {pct(outside)}</span>
        <label className="small">
          <input type="checkbox" checked={p.cut} disabled={locked} onChange={(e) => set(p.main, p.inhouse, e.target.checked)} /> Pull money from laggards
        </label>
      </div>
      <table className="stock-table small">
        <thead>
          <tr>
            <th />
            <th className="num">Now</th>
            <th className="num">Target</th>
          </tr>
        </thead>
        <tbody>
          {row('Main account', m.now.main, m.target.main)}
          {row('In-house fund', m.now.inhouse, m.target.inhouse)}
          {row('Outside managers', m.now.outside, m.target.outside)}
        </tbody>
      </table>
    </div>
  )
}

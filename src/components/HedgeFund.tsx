import { useState } from 'react'
import {
  LEVERAGE,
  LOCKUPS,
  MGMT_FEES,
  MODELS,
  PERF_FEES,
  STOPS,
  STYLES,
  STYLE_IDS,
  allocated,
  avgReturn,
  bookCapacity,
  drawdown,
  hedgeStaff,
  needs,
  outside,
  passThroughOk,
  pmDrawdown,
  raiseProblem,
  riskCandidate,
  unallocated,
  type HfLeverage,
  type HfModel,
  type HfOp,
  type HfStop,
  type HfStyle,
  type Pm,
} from '../game/hedge'
import type { Business } from '../game/types'
import { compact, pct, type ScreenProps } from './format'
import { Btn } from './ui'

type Props = ScreenProps & { b: Business }

const signed = (n: number) => `${n >= 0 ? '+' : ''}${(n * 100).toFixed(1)}%`

/** A hedge fund's books, PMs, risk limits, fees and investors. */
export function FundView(props: Props) {
  const { b, game, run, locked } = props
  const h = b.hedge
  const [amount, setAmount] = useState(10_000_000)
  if (!h) return <p className="muted small">The fund's books open at your next birthday.</p>
  const control = b.ceo && !locked
  const hf = (op: HfOp) => run({ type: 'hf', businessId: b.id, hf: op })
  const last = h.history[h.history.length - 1]
  const raise = raiseProblem(game, b, h)
  const risk = riskCandidate(b, game)
  const pt = passThroughOk(b, h)

  return (
    <div className="pe-view">
      <div className="biz-stats">
        <div>
          <span className="muted small">Assets managed</span>
          <strong>{compact(h.aum)}</strong>
        </div>
        <div>
          <span className="muted small">Last year after fees</span>
          <strong className={last && last.net < 0 ? 'negative' : ''}>{last ? signed(last.net) : '-'}</strong>
        </div>
        <div>
          <span className="muted small">Hedge funds / stocks</span>
          <strong>{last ? `${signed(last.peers)} / ${signed(last.market)}` : '-'}</strong>
        </div>
        <div>
          <span className="muted small">Below high-water mark</span>
          <strong className={drawdown(h) > 0.1 ? 'negative' : ''}>{drawdown(h) > 0 ? pct(drawdown(h), 1) : 'At the high'}</strong>
        </div>
        <div>
          <span className="muted small">People</span>
          <strong>{hedgeStaff(h)}</strong>
        </div>
      </div>
      <p className="muted small">
        You are the founder and chief investment officer. Your PMs each run a book; the firm keeps{' '}
        {h.familyOffice
          ? 'nothing in fees (a family office manages only your money)'
          : h.passThrough
            ? `${pct(h.perf)} of gains and has investors pay every cost`
            : `${pct(h.mgmt, 1)} of outside money a year plus ${pct(h.perf)} of gains above the high-water mark`}
        . PMs keep a cut of their own profit, but only after earning back any losses. Beat other hedge funds and money pours in; lag them or lose money and investors pull out.
      </p>

      <div className="sub-section">
        <h5>Strategy</h5>
        <div className="settings-grid">
          <label>
            Firm
            <select className="select small" value={h.model} disabled={!control} onChange={(e) => hf({ op: 'model', model: e.target.value as HfModel })}>
              {Object.entries(MODELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Your book's style
            <select className="select small" value={h.strategy} disabled={!control} onChange={(e) => hf({ op: 'strategy', style: e.target.value as HfStyle })}>
              {STYLE_IDS.map((k) => (
                <option key={k} value={k}>
                  {STYLES[k].label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="muted small">
          {MODELS[h.model].blurb} {STYLES[h.strategy].blurb}
        </p>
      </div>

      <div className="sub-section">
        <h5>Risk</h5>
        <div className="settings-grid">
          <label>
            Leverage
            <select
              className="select small"
              value={h.leverage}
              disabled={!control}
              onChange={(e) =>
                hf({
                  op: 'limits',
                  leverage: e.target.value as HfLeverage,
                  stop: h.stop,
                })
              }
            >
              {Object.entries(LEVERAGE).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Stop-loss rules
            <select
              className="select small"
              value={h.stop}
              disabled={!control}
              onChange={(e) =>
                hf({
                  op: 'limits',
                  leverage: h.leverage,
                  stop: e.target.value as HfStop,
                })
              }
            >
              {Object.entries(STOPS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="loan-row">
          <span className="small">
            {h.risk ? (
              <>
                Head of risk: <strong>{h.risk.name}</strong> · skill {h.risk.skill} · {compact(h.risk.salary)}/yr
              </>
            ) : (
              <>
                No head of risk. Limits are enforced about a third of the time and blowups are more likely. Available: <strong>{risk.name}</strong>,{' '}
                {risk.skill >= 75 ? 'excellent' : risk.skill >= 60 ? 'solid' : 'mixed'} record, {compact(risk.salary)}/yr
              </>
            )}
          </span>
          {h.risk ? (
            <Btn {...props} action={{ type: 'hf', businessId: b.id, hf: { op: 'risk_fire' } }} disabled={!control}>
              Let go
            </Btn>
          ) : (
            <Btn {...props} action={{ type: 'hf', businessId: b.id, hf: { op: 'risk_hire' } }} disabled={!control}>
              Hire
            </Btn>
          )}
        </div>
        <p className="muted small">More leverage makes good years better, bad years worse and blowups more likely. Stops cut a losing PM's money in half, then close the book.</p>
      </div>

      <div className="sub-section">
        <h5>Books</h5>
        <p className="muted small">
          {compact(allocated(h))} running in {h.pms.length} book
          {h.pms.length === 1 ? '' : 's'} · {compact(unallocated(h))} in cash · room for about {compact(bookCapacity(h))} before returns fade
        </p>
        <label className="check small">
          <input type="checkbox" checked={h.auto} disabled={!control} onChange={(e) => hf({ op: 'auto', on: e.target.checked })} /> Let the CIO office allocate money, staff the books, and hire and
          fire PMs
        </label>
        {h.pms.map((p) => (
          <BookRow key={p.id} {...props} p={p} control={control && !h.auto} canFire={control} />
        ))}
      </div>

      <div className="sub-section">
        <h5>PMs you could hire</h5>
        {!h.candidates.length && <p className="muted small">New candidates come along at your next birthday.</p>}
        {h.candidates.map((c, i) => (
          <div key={i} className="loan-row">
            <span className="small">
              <strong>{c.name}</strong> · {STYLES[c.style].label} · from {c.from} · says they made {signed(c.shown)} a year over {c.years} years
              <br />
              <span className="muted">
                Wants {pct(c.payout)} of profits and {compact(c.wants)} to run
                {c.guarantee ? `, plus ${compact(c.guarantee)} guaranteed the first year` : ''}
                {h.risk ? ` · your head of risk rates them ${c.skill >= 70 ? 'strong' : c.skill >= 50 ? 'average' : 'weak'}` : ''}
              </span>
            </span>
            <Btn
              {...props}
              action={{
                type: 'hf',
                businessId: b.id,
                hf: { op: 'hire', index: i },
              }}
              disabled={!control || b.cash < c.guarantee}
              title={b.cash < c.guarantee ? 'The firm needs the cash for the guarantee' : undefined}
            >
              Hire
            </Btn>
          </div>
        ))}
        <p className="muted small">Track records are part skill, part luck. A head of risk can tell you which is which.</p>
      </div>

      <div className="sub-section">
        <h5>Investors</h5>
        <div className="settings-grid">
          <label>
            Management fee
            <select
              className="select small"
              value={h.mgmt}
              disabled={!control || h.passThrough}
              onChange={(e) =>
                hf({
                  op: 'fees',
                  mgmt: Number(e.target.value),
                  perf: h.perf,
                  passThrough: h.passThrough,
                  lockup: h.lockup,
                })
              }
            >
              {MGMT_FEES.map((v) => (
                <option key={v} value={v}>
                  {pct(v, 1)} a year
                </option>
              ))}
            </select>
          </label>
          <label>
            Performance fee
            <select
              className="select small"
              value={h.perf}
              disabled={!control}
              onChange={(e) =>
                hf({
                  op: 'fees',
                  mgmt: h.mgmt,
                  perf: Number(e.target.value),
                  passThrough: h.passThrough,
                  lockup: h.lockup,
                })
              }
            >
              {PERF_FEES.map((v) => (
                <option key={v} value={v}>
                  {pct(v)} of gains
                </option>
              ))}
            </select>
          </label>
          <label>
            Lockup
            <select
              className="select small"
              value={h.lockup}
              disabled={!control}
              onChange={(e) =>
                hf({
                  op: 'fees',
                  mgmt: h.mgmt,
                  perf: h.perf,
                  passThrough: h.passThrough,
                  lockup: Number(e.target.value),
                })
              }
            >
              {LOCKUPS.map((v) => (
                <option key={v} value={v}>
                  {v ? `${v} year${v > 1 ? 's' : ''}` : 'None'}
                </option>
              ))}
            </select>
          </label>
        </div>
        {h.model === 'multi' && (
          <label className="check small">
            <input
              type="checkbox"
              checked={h.passThrough}
              disabled={!control}
              onChange={(e) =>
                hf({
                  op: 'fees',
                  mgmt: h.mgmt,
                  perf: h.perf,
                  passThrough: e.target.checked,
                  lockup: h.lockup,
                })
              }
            />{' '}
            Pass all costs to investors (no management fee)
            {!pt && <span className="muted"> · investors won't accept this without five strong years and a top reputation</span>}
          </label>
        )}
        <p className="muted small">
          Outside money {compact(outside(h))} · your own money {compact(h.own)} (no fees). Higher fees scare off new money unless returns are great; a lockup slows withdrawals after a bad year.
        </p>
        <div className="button-wrap">
          <Btn {...props} action={{ type: 'hf', businessId: b.id, hf: { op: 'raise' } }} disabled={!!raise} title={raise ?? 'Meet pension funds, endowments and family offices'} primary>
            Raise money
          </Btn>
          <select className="select small" value={amount} onChange={(e) => setAmount(Number(e.target.value))}>
            {[1e6, 1e7, 1e8, 1e9].map((v) => (
              <option key={v} value={v}>
                {compact(v)}
              </option>
            ))}
          </select>
          <Btn
            {...props}
            action={{
              type: 'hf',
              businessId: b.id,
              hf: { op: 'invest', amount },
            }}
            disabled={game.money < amount}
          >
            Put in your money
          </Btn>
          <Btn
            {...props}
            action={{
              type: 'hf',
              businessId: b.id,
              hf: { op: 'withdraw', amount },
            }}
            disabled={h.own <= 0}
          >
            Take out
          </Btn>
          <Btn
            {...props}
            action={{
              type: 'hf',
              businessId: b.id,
              hf: { op: 'family_office', on: !h.familyOffice },
            }}
            disabled={!control}
            title={h.familyOffice ? undefined : 'Return all outside money and manage only your own'}
          >
            {h.familyOffice ? 'Take outside money again' : 'Become a family office'}
          </Btn>
        </div>
      </div>

      {h.history.length > 0 && (
        <div className="sub-section">
          <h5>Track record</h5>
          <table className="metric-table small">
            <thead>
              <tr>
                <th>Year</th>
                <th>Before fees</th>
                <th>After fees</th>
                <th>Hedge funds</th>
                <th>Stocks</th>
                <th>Money in/out</th>
                <th>Assets</th>
                <th>Firm's revenue</th>
                <th>PM payouts</th>
              </tr>
            </thead>
            <tbody>
              {[...h.history].reverse().map((y) => (
                <tr key={y.year}>
                  <td>{y.year}</td>
                  <td>{signed(y.gross)}</td>
                  <td className={y.net < y.peers ? 'negative' : 'positive'}>{signed(y.net)}</td>
                  <td>{signed(y.peers)}</td>
                  <td>{signed(y.market)}</td>
                  <td>{compact(y.flows)}</td>
                  <td>{compact(y.aum)}</td>
                  <td>{compact(y.fees)}</td>
                  <td>{compact(y.payouts)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function BookRow(props: Props & { p: Pm; control: boolean; canFire: boolean }) {
  const { b, p, control, canFire, run } = props
  const hf = (op: HfOp) => run({ type: 'hf', businessId: b.id, hf: op })
  const need = needs(p)
  const short = p.analysts < need.analysts || p.traders < need.traders
  const st = STYLES[p.style]
  return (
    <div className="loan-row pe-deal">
      <span className="small">
        <strong>{p.name}</strong> · {st.label}
        {p.from ? ` · from ${p.from}` : ''} · runs {compact(p.capital)}
        {p.capital > st.capacity && <span className="negative"> (too big for the style)</span>}
        {p.cut && <span className="negative"> (cut by risk)</span>}
        <br />
        <span className="muted">
          Last year {p.record.length ? signed(p.record[p.record.length - 1]) : '-'} · 3-yr avg {p.record.length ? signed(avgReturn(p.record)) : '-'} ·{' '}
          {pmDrawdown(p) > 0 ? `${pct(pmDrawdown(p), 1)} below peak` : 'at peak'}
          {!p.self && ` · keeps ${pct(p.payout)}${p.deficit > 0 ? `, owes back ${compact(p.deficit)} first` : ''} · paid ${compact(p.lastPay)}`} · {p.analysts} analyst{p.analysts === 1 ? '' : 's'},{' '}
          {p.traders} trader{p.traders === 1 ? '' : 's'}
          {short && <span className="negative"> (understaffed)</span>}
        </span>
      </span>
      <span className="button-wrap">
        <select className="select small" value="" disabled={!control} onChange={(e) => hf({ op: 'capital', pmId: p.id, amount: Number(e.target.value) })}>
          <option value="">Money…</option>
          <option value={p.capital * 2}>Double</option>
          <option value={p.capital * 1.25}>+25%</option>
          <option value={p.capital * 0.75}>-25%</option>
          <option value={p.capital * 0.5}>Halve</option>
          <option value={p.capital + unallocated(b.hedge!)}>All the cash</option>
        </select>
        <select
          className="select small"
          value=""
          disabled={!control}
          onChange={(e) => {
            const [a, t] = e.target.value.split(',').map(Number)
            hf({ op: 'team', pmId: p.id, analysts: a, traders: t })
          }}
        >
          <option value="">Team…</option>
          <option value={`${need.analysts},${need.traders}`}>
            Right size ({need.analysts}+{need.traders})
          </option>
          <option value={`${p.analysts + 2},${p.traders + 1}`}>Add 2 analysts, 1 trader</option>
          <option value={`${Math.max(1, p.analysts - 1)},${p.traders}`}>One analyst fewer</option>
        </select>
        {!p.self && (
          <select
            className="select small"
            value=""
            disabled={!canFire}
            onChange={(e) => hf({ op: 'payout', pmId: p.id, payout: Number(e.target.value) })}
            title="Stars get 20-25%, average PMs 12-15%. Underpaid stars get poached."
          >
            <option value="">Cut…</option>
            {[0.1, 0.15, 0.2, 0.25, 0.3].map((v) => (
              <option key={v} value={v}>
                {pct(v)}
              </option>
            ))}
          </select>
        )}
        {!p.self && (
          <Btn
            {...props}
            action={{
              type: 'hf',
              businessId: b.id,
              hf: { op: 'fire', pmId: p.id },
            }}
            disabled={!canFire}
          >
            Fire
          </Btn>
        )}
      </span>
    </div>
  )
}

/** The people who run the money, shown at the top of the Executives tab. */
export function FundLeaders(props: Props & { onFund: () => void }) {
  const { b, game, locked } = props
  const h = b.hedge
  if (!h) return null
  const control = b.ceo && !locked
  const risk = riskCandidate(b, game)
  const pms = h.pms.filter((p) => !p.self)
  const sum = (k: 'analysts' | 'traders') => h.pms.reduce((n, p) => n + p[k], 0)
  const president = b.execs.ceo
  return (
    <div className="sub-section">
      <h5>Fund leadership</h5>
      <div className="exec-card">
        <div>
          <strong>Chief investment officer: {b.ceo ? 'you' : `${president?.name ?? 'the president'} runs the firm`}</strong>
          <div className="muted small">
            {b.ceo
              ? `Sets the strategy, picks PMs and gives each their book. Your skill drives the main book${h.model === 'multi' ? ' and how well money moves between PMs' : ''}.`
              : 'You stepped back; the CIO office keeps allocating to PMs on its own.'}
            {h.auto ? ' The CIO office is on autopilot: it allocates, staffs and hires for you.' : ''}
          </div>
        </div>
      </div>
      <div className="exec-card">
        <div>
          {h.risk ? (
            <>
              <strong>Head of risk: {h.risk.name}</strong>
              <div className="muted small">
                skill {h.risk.skill} · {compact(h.risk.salary)}/yr · enforces stop-losses and leverage limits, sees crowded trades coming
              </div>
            </>
          ) : (
            <>
              <strong>Head of risk</strong> <span className="muted small">· open</span>
              <div className="muted small">
                Without one, limits are enforced about a third of the time and blowups are more likely. Available: {risk.name}, {risk.skill >= 75 ? 'excellent' : risk.skill >= 60 ? 'solid' : 'mixed'}{' '}
                record, {compact(risk.salary)}/yr.
              </div>
            </>
          )}
        </div>
        <div className="button-wrap">
          {h.risk ? (
            <Btn {...props} action={{ type: 'hf', businessId: b.id, hf: { op: 'risk_fire' } }} disabled={!control}>
              Let go
            </Btn>
          ) : (
            <Btn {...props} action={{ type: 'hf', businessId: b.id, hf: { op: 'risk_hire' } }} disabled={!control}>
              Hire
            </Btn>
          )}
        </div>
      </div>
      <div className="exec-card">
        <div>
          <strong>
            Portfolio managers: {pms.length}
            {h.pms.some((p) => p.self) ? ' plus your own book' : ''}
          </strong>
          <div className="muted small">
            {sum('analysts')} analyst{sum('analysts') === 1 ? '' : 's'} and {sum('traders')} trader{sum('traders') === 1 ? '' : 's'} · each PM runs a book and keeps a cut of the profit it makes ·{' '}
            <button className="link-button" onClick={props.onFund}>
              books, hiring and payouts
            </button>
          </div>
        </div>
      </div>
      <h5>Firm executives</h5>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { forecast, type ForecastLine } from '../game/forecast'
import type { GameState } from '../game/types'
import { balanceSheet, booksOf, netWorth } from '../game/money'
import type { PersonalYear } from '../game/types'
import { fmtMoney } from '../game/util'
import { compact, ledger } from './format'
import type { PanelProps } from './Panels'

/** Net worth by age: one line, a soft fill, and a crosshair that reads out the year you point at. */
function WorthChart({ years }: { years: PersonalYear[] }) {
  const [hover, setHover] = useState<number | null>(null)
  if (years.length < 2) return <p className="muted small">Your net worth chart starts after a couple of birthdays.</p>
  const W = 600
  const H = 160
  const pad = { l: 66, r: 12, t: 10, b: 22 }
  const values = years.map((y) => y.worth)
  const lo = Math.min(0, ...values)
  const hi = Math.max(1, ...values)
  const x = (i: number) => pad.l + (i / (years.length - 1)) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b)
  const line = years.map((yr, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(yr.worth).toFixed(1)}`).join('')
  const area = `${line}L${x(years.length - 1).toFixed(1)},${y(Math.max(lo, 0)).toFixed(1)}L${x(0).toFixed(1)},${y(Math.max(lo, 0)).toFixed(1)}Z`
  const ticks = lo < 0 ? [lo, 0, hi] : [0, hi / 2, hi]
  const step = Math.max(1, Math.ceil(years.length / 8))
  const h = hover !== null ? years[hover] : null
  const move = (e: React.MouseEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * W
    const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (years.length - 1))
    setHover(Math.max(0, Math.min(years.length - 1, i)))
  }
  return (
    <div className="worth-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Net worth by age" onMouseMove={move} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
            <text className="axis" x={pad.l - 6} y={y(t) + 4} textAnchor="end">
              {compact(t)}
            </text>
          </g>
        ))}
        {years.map((yr, i) =>
          i % step === 0 || i === years.length - 1 ? (
            <text key={yr.age} className="axis" x={x(i)} y={H - 6} textAnchor="middle">
              {yr.age}
            </text>
          ) : null,
        )}
        <path className="worth-area" d={area} />
        <path className="worth-line" d={line} />
        {h && hover !== null && (
          <g>
            <line className="crosshair" x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} />
            <circle className="worth-dot" cx={x(hover)} cy={y(h.worth)} r={4} />
          </g>
        )}
      </svg>
      <p className="small chart-readout">{h ? `Age ${h.age}: ${fmtMoney(h.worth)}` : 'Point at the chart to see any year.'}</p>
    </div>
  )
}

/** Rows in the order a statement reads: money in, then money out. */
function statementRows(years: PersonalYear[]): string[] {
  const all = new Map<string, number>()
  for (const y of years) for (const [k, v] of Object.entries(y.lines)) all.set(k, (all.get(k) ?? 0) + v)
  const keys = [...all.keys()]
  const ins = keys.filter((k) => all.get(k)! > 0).sort((a, b) => all.get(b)! - all.get(a)!)
  const outs = keys.filter((k) => all.get(k)! <= 0).sort((a, b) => all.get(a)! - all.get(b)!)
  return [...ins, ...outs]
}

export function NetWorthPanel({ game }: PanelProps) {
  const [view, setView] = useState<'income' | 'forecast' | 'balance'>('income')
  const books = booksOf(game)
  const worth = netWorth(game)
  const last = books[books.length - 1]
  const before = books[books.length - 2]
  const change = last && before ? last.worth - before.worth : null
  const sheet = balanceSheet(game)
  const assets = sheet.assets.filter((a) => a.value)
  const totalAssets = assets.reduce((sum, a) => sum + a.value, 0)
  const totalDebts = sheet.debts.reduce((sum, d) => sum + d.value, 0)
  const recent = books.slice(-3)
  const rows = statementRows(recent)
  return (
    <div className="networth">
      <div className="worth-head">
        <div>
          <p className="muted small">Net worth</p>
          <p className={`worth-big${worth < 0 ? ' negative' : ''}`}>{fmtMoney(worth)}</p>
          {change !== null && (
            <p className={`small ${change >= 0 ? 'positive' : 'negative'}`}>
              {change >= 0 ? '+' : ''}
              {fmtMoney(change)} over the last year
            </p>
          )}
          {last && Math.abs(worth - last.worth) >= 1 && (
            <p className={`small ${worth >= last.worth ? 'positive' : 'negative'}`}>
              {worth >= last.worth ? '+' : ''}
              {fmtMoney(worth - last.worth)} since your last birthday
            </p>
          )}
        </div>
        <div className="worth-mini">
          <p className="small">
            <span className="muted">Own</span> {compact(totalAssets)}
          </p>
          <p className="small">
            <span className="muted">Owe</span> {compact(totalDebts)}
          </p>
        </div>
      </div>
      <WorthChart years={books} />
      <nav className="tabs small-tabs">
        <button className={view === 'income' ? 'active' : ''} onClick={() => setView('income')}>
          Income statement
        </button>
        <button className={view === 'forecast' ? 'active' : ''} onClick={() => setView('forecast')}>
          Next year forecast
        </button>
        <button className={view === 'balance' ? 'active' : ''} onClick={() => setView('balance')}>
          Balance sheet
        </button>
      </nav>
      {view === 'forecast' ? (
        <ForecastView game={game} />
      ) : view === 'income' ? (
        recent.length === 0 ? (
          <p className="muted small">Your first statement comes at your next birthday.</p>
        ) : (
          <div className="table-wrap">
            <table className="ledger">
              <thead>
                <tr>
                  <th>Your money</th>
                  {recent.map((y) => (
                    <th key={y.age} className="num">
                      Age {y.age}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <StatementRow key={r} label={r} years={recent} />
                ))}
                <tr className="total">
                  <td>Change in cash</td>
                  {recent.map((y) => {
                    const v = Object.values(y.lines).reduce((sum, n) => sum + n, 0)
                    return (
                      <td key={y.age} className={`num${v < 0 ? ' negative' : ''}`}>
                        {ledger(v)}
                      </td>
                    )
                  })}
                </tr>
                <tr className="subtotal">
                  <td>Net worth at year end</td>
                  {recent.map((y) => (
                    <td key={y.age} className={`num${y.worth < 0 ? ' negative' : ''}`}>
                      {ledger(y.worth)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
            <p className="muted small">Pay is shown before tax, with income tax as its own line. Purchases and windfalls cover everything you did between birthdays.</p>
          </div>
        )
      ) : (
        <div className="table-wrap">
          <table className="ledger narrow">
            <tbody>
              <tr className="header">
                <td>What you own</td>
                <td />
              </tr>
              {assets.map((a) => (
                <tr key={a.label} className="indent">
                  <td>{a.label}</td>
                  <td className="num">{ledger(a.value)}</td>
                </tr>
              ))}
              <tr className="subtotal">
                <td>Total assets</td>
                <td className="num">{ledger(totalAssets)}</td>
              </tr>
              <tr className="header">
                <td>What you owe</td>
                <td />
              </tr>
              {sheet.debts.length === 0 && (
                <tr className="indent">
                  <td className="muted">No debts</td>
                  <td className="num">-</td>
                </tr>
              )}
              {sheet.debts.map((d) => (
                <tr key={d.label} className="indent">
                  <td>{d.label}</td>
                  <td className="num negative">{ledger(-d.value)}</td>
                </tr>
              ))}
              <tr className="subtotal">
                <td>Total debts</td>
                <td className="num negative">{ledger(-totalDebts)}</td>
              </tr>
              <tr className="total">
                <td>Net worth</td>
                <td className={`num${worth < 0 ? ' negative' : ''}`}>{ledger(worth)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/** The parts of a line across the years shown, biggest first. */
function partsOf(label: string, years: PersonalYear[]): string[] {
  const all = new Map<string, number>()
  for (const y of years) for (const [k, v] of Object.entries(y.detail?.[label] ?? {})) all.set(k, (all.get(k) ?? 0) + Math.abs(v))
  return [...all.keys()]
    .filter((k) => k !== 'Other')
    .sort((a, b) => all.get(b)! - all.get(a)!)
    .concat(all.has('Other') ? ['Other'] : [])
}

/** A statement line; lines with parts open into a row per property, team, company, staff role or loan. */
function StatementRow({ label, years }: { label: string; years: PersonalYear[] }) {
  const [open, setOpen] = useState(false)
  const parts = partsOf(label, years)
  return (
    <>
      <tr>
        <td>
          {parts.length > 0 ? (
            <button className="link-button" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
              {open ? '▾' : '▸'} {label}
            </button>
          ) : (
            label
          )}
        </td>
        {years.map((y) => {
          const v = y.lines[label] ?? 0
          return (
            <td key={y.age} className={`num${v < 0 ? ' negative' : ''}`}>
              {ledger(v)}
            </td>
          )
        })}
      </tr>
      {open &&
        parts.map((k) => (
          <tr key={k} className="indent muted">
            <td>{k}</td>
            {years.map((y) => {
              const v = y.detail?.[label]?.[k] ?? 0
              return (
                <td key={y.age} className={`num${v < 0 ? ' negative' : ''}`}>
                  {ledger(v)}
                </td>
              )
            })}
          </tr>
        ))}
    </>
  )
}

const range = (lo: number, hi: number) => (lo === hi ? ledger(lo) : `${ledger(lo)} to ${ledger(hi)}`)

/** Next year's money: fixed amounts for what you know, ranges for what moves. */
function ForecastView({ game }: { game: GameState }) {
  const f = useMemo(() => forecast(game), [game])
  const fixed = f.lines.filter((l) => l.fixed)
  const moving = f.lines.filter((l) => !l.fixed)
  const row = (l: (typeof f.lines)[number]) => <ForecastRow key={l.label} l={l} />
  if (!f.lines.length) return <p className="muted small">Nothing to forecast yet: no pay and no bills.</p>
  return (
    <div className="table-wrap">
      <table className="ledger">
        <thead>
          <tr>
            <th>At your next birthday</th>
            <th className="num">Last year</th>
            <th className="num">Forecast</th>
          </tr>
        </thead>
        <tbody>
          <tr className="header">
            <td>Known: pay, bills and payments</td>
            <td />
            <td />
          </tr>
          {fixed.map(row)}
          <tr className="subtotal">
            <td>Known total</td>
            <td />
            <td className={`num${f.fixedNet < 0 ? ' negative' : ''}`}>{ledger(f.fixedNet)}</td>
          </tr>
          {moving.length > 0 && (
            <tr className="header">
              <td>Estimates: these move with markets, luck and your choices</td>
              <td />
              <td />
            </tr>
          )}
          {moving.map(row)}
          <tr className="total">
            <td>Change in cash</td>
            <td />
            <td className={`num${f.high < 0 ? ' negative' : ''}`}>{range(f.low, f.high)}</td>
          </tr>
        </tbody>
      </table>
      <p className="muted small">
        Salaries, loan payments, staff, dues, upkeep and household bills are exact unless something changes during the year, like a raise, a new loan or a purchase. Everything else is a range from
        playing the year forward several times. It leaves out what you buy, sell or win along the way.
      </p>
    </div>
  )
}

function ForecastRow({ l }: { l: ForecastLine }) {
  const [open, setOpen] = useState(false)
  const parts = Object.entries(l.parts ?? {})
  return (
    <>
      <tr className="indent">
        <td>
          {parts.length > 0 ? (
            <button className="link-button" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
              {open ? '▾' : '▸'} {l.label}
            </button>
          ) : (
            l.label
          )}
        </td>
        <td className={`num${(l.last ?? 0) < 0 ? ' negative' : ''}`}>{l.last === undefined ? '-' : ledger(l.last)}</td>
        <td className={`num${l.high < 0 ? ' negative' : ''}`}>{range(l.low, l.high)}</td>
      </tr>
      {open &&
        parts.map(([k, [lo, hi]]) => (
          <tr key={k} className="indent muted">
            <td>&nbsp;&nbsp;{k}</td>
            <td />
            <td className={`num${hi < 0 ? ' negative' : ''}`}>{range(lo, hi)}</td>
          </tr>
        ))}
    </>
  )
}

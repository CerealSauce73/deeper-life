import { useState } from 'react'
import { BUSINESSES } from '../game/business'
import { kpis } from '../game/industry'
import { benchmark } from '../game/ops'
import type { Business, FinancialYear } from '../game/types'
import { workforce } from '../game/workforce'
import { Financials } from './Financials'
import { compact, type ScreenProps } from './format'
import { VendorsView } from './Vendors'

type View = 'statements' | 'costs' | 'trends' | 'vendors'

/** A big window for going deep on one company's numbers: every statement, every cost line against the industry, trends and vendors. */
export function FinancialsPop(props: ScreenProps & { b: Business; onClose: () => void }) {
  const { b, game, onClose } = props
  const [view, setView] = useState<View>('statements')
  return (
    <div className="overlay" onClick={onClose}>
      <div className="panel dialog big-panel" onClick={(e) => e.stopPropagation()}>
        <div className="tab-bar">
          <nav className="tabs">
            {(
              [
                ['statements', 'Statements'],
                ['costs', 'Cost breakdown'],
                ['trends', 'Trends'],
                ['vendors', 'Vendors & contracts'],
              ] as [View, string][]
            ).map(([id, label]) => (
              <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}>
                {label}
              </button>
            ))}
          </nav>
          <div className="panel-tools">
            <button className="btn small ghost" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
        <h3>
          {b.name} <span className="muted small">· {BUSINESSES[b.type].name}</span>
        </h3>
        <div className="scroll-area">
          {view === 'statements' && <Financials b={b} birthYear={game.character.birthYear} subs={game.businesses.filter((x) => x.parentId === b.id)} startAll />}
          {view === 'costs' && <Costs {...props} />}
          {view === 'trends' && <Trends {...props} />}
          {view === 'vendors' && <VendorsView {...props} b={b} />}
        </div>
      </div>
    </div>
  )
}

/** Every cost line last year: dollars, share of revenue, what a typical company like this spends, and the change on the year before. */
function Costs(props: ScreenProps & { b: Business }) {
  const { b, game } = props
  const y = b.books[b.books.length - 1]
  const p = b.books[b.books.length - 2]
  if (!y) return <p className="muted small">The first books close at the end of this year.</p>
  const bench = benchmark(b)
  const rev = Math.max(1, y.revenue)
  const lines: { label: string; v: (x: FinancialYear) => number; typical?: number; note?: string }[] = [
    { label: 'Cost of goods sold', v: (x) => x.cogs, typical: bench.cogs, note: 'Supplies, inventory and the direct cost of each sale. Vendor contracts move this.' },
    { label: 'Wages', v: (x) => x.wages, typical: bench.wages, note: 'Set by staffing level, wage policy and how many locations you run.' },
    { label: 'Staff benefits', v: (x) => x.benefits ?? 0, note: 'Health, retirement and perks (Operations tab).' },
    { label: 'Rent and occupancy', v: (x) => x.rent, typical: bench.rent, note: 'Stores, offices and sites. Owning your buildings swaps rent for a building on the balance sheet.' },
    { label: 'Insurance', v: (x) => x.insurance ?? 0, note: 'Business insurance. Put it out to bid on the Vendors tab.' },
    { label: 'Software and IT', v: (x) => x.software ?? 0, note: 'Software subscriptions and IT services. Put it out to bid on the Vendors tab.' },
    { label: 'Marketing', v: (x) => x.marketing, typical: bench.marketing, note: 'Marketing level and ad channel.' },
    { label: 'Research and development', v: (x) => x.rnd ?? 0, note: 'R&D setting, labs and compute.' },
    { label: 'Head office and competition', v: (x) => x.overhead ?? 0, note: 'Corporate overhead and compliance; grows with size and regulation.' },
    { label: 'Executive pay', v: (x) => x.execPay, note: 'Your C-suite (Execs tab).' },
    { label: "Owner's salary", v: (x) => x.ownerPay },
    { label: 'Franchise royalties', v: (x) => x.royalties },
    { label: 'Audit fees', v: (x) => x.audit ?? 0 },
    { label: 'Company aircraft, yachts and cars', v: (x) => x.fleetCost ?? 0, note: 'Running costs, plus your personal trips on them.' },
    { label: 'Depreciation', v: (x) => x.depreciation, note: 'Equipment and buildings wearing out (not cash).' },
    { label: 'Interest', v: (x) => x.interest ?? 0, note: 'Business loans and GPU financing.' },
  ]
  const shown = lines.filter((l) => l.v(y) || (p && l.v(p)))
  const total = shown.reduce((a, l) => a + l.v(y), 0)
  const wf = workforce(game, b)
  const k = kpis(game, b)
  return (
    <>
      <p className="small">
        Revenue {compact(y.revenue)} · total costs {compact(total)} · net income <strong className={y.netIncome < 0 ? 'negative' : ''}>{compact(y.netIncome)}</strong> ({((y.netIncome / rev) * 100).toFixed(1)}% margin; typical{' '}
        {(bench.margin * 100).toFixed(1)}%)
      </p>
      <div className="table-wrap">
        <table className="ledger">
          <thead>
            <tr>
              <th>Cost</th>
              <th className="num">Last year</th>
              <th className="num">% of revenue</th>
              <th className="num">Typical</th>
              <th className="num">Change</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((l) => {
              const v = l.v(y)
              const share = v / rev
              const was = p ? l.v(p) : 0
              const over = l.typical !== undefined && share > l.typical + 0.03
              return (
                <tr key={l.label} title={l.note}>
                  <td>
                    {l.label}
                    {over ? ' ⚠' : ''}
                  </td>
                  <td className="num">{compact(v)}</td>
                  <td className="num">{(share * 100).toFixed(1)}%</td>
                  <td className="num muted">{l.typical !== undefined ? `${(l.typical * 100).toFixed(1)}%` : ''}</td>
                  <td className={`num${v > was ? ' negative' : ''}`}>{p && was ? `${v >= was ? '+' : ''}${(((v - was) / Math.max(1, was)) * 100).toFixed(0)}%` : ''}</td>
                  <td>
                    <div className="bar small-bar" style={{ width: `${Math.min(100, share * 200)}%`, minWidth: 2, height: 6, background: over ? 'var(--bad, #d55)' : 'var(--accent, #6a8)' }} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">Hover a line to see what drives it. ⚠ marks a cost running more than 3 points of revenue above a typical {BUSINESSES[b.type].name.toLowerCase()}.</p>
      {(b.jobs ?? []).length > 0 && (
        <>
          <h5>Work for your other companies</h5>
          <ul className="small">
            {b.jobs!.map((j, i) => (
              <li key={i}>
                {j.label}: {compact(j.left)} left over {j.years} yr
              </li>
            ))}
          </ul>
        </>
      )}
      <h5>Where the people are ({wf.total.toLocaleString('en-US')})</h5>
      <div className="ratio-grid">
        {wf.roles.map((r) => (
          <div key={r.label} title={r.note}>
            <span className="muted small">{r.label}</span>
            <strong>{r.people.toLocaleString('en-US')}</strong>
          </div>
        ))}
      </div>
      {k.length > 0 && (
        <>
          <h5>Industry numbers</h5>
          <div className="ratio-grid">
            {k.map((x) => (
              <div key={x.label} title={x.hint}>
                <span className="muted small">{x.label}</span>
                <strong>{x.value}</strong>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  )
}

/** Every year the books keep: revenue, profit, margin, cash and headcount-free growth, one row per year. */
function Trends(props: ScreenProps & { b: Business }) {
  const { b, game } = props
  if (!b.books.length) return <p className="muted small">The first books close at the end of this year.</p>
  const max = Math.max(...b.books.map((y) => Math.abs(y.revenue)), 1)
  return (
    <div className="table-wrap">
      <table className="ledger">
        <thead>
          <tr>
            <th>Year</th>
            <th className="num">Revenue</th>
            <th className="num">Growth</th>
            <th className="num">Gross margin</th>
            <th className="num">Net income</th>
            <th className="num">Net margin</th>
            <th className="num">Cash at year end</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {b.books.map((y, i) => {
            const prev = b.books[i - 1]
            const g = prev && prev.revenue ? y.revenue / prev.revenue - 1 : undefined
            return (
              <tr key={y.age}>
                <td>FY{game.character.birthYear + y.age}</td>
                <td className="num">{compact(y.revenue)}</td>
                <td className={`num${g !== undefined && g < 0 ? ' negative' : ''}`}>{g !== undefined ? `${(g * 100).toFixed(1)}%` : ''}</td>
                <td className="num">{y.revenue ? `${(((y.revenue - y.cogs) / y.revenue) * 100).toFixed(1)}%` : '-'}</td>
                <td className={`num${y.netIncome < 0 ? ' negative' : ''}`}>{compact(y.netIncome)}</td>
                <td className="num">{y.revenue ? `${((y.netIncome / y.revenue) * 100).toFixed(1)}%` : '-'}</td>
                <td className="num">{compact(y.cash)}</td>
                <td>
                  <div style={{ width: `${(Math.abs(y.revenue) / max) * 100}%`, minWidth: 2, height: 6, background: 'var(--accent, #6a8)', borderRadius: 3 }} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

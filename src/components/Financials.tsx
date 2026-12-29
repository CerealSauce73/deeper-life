import { Fragment, useState } from 'react'
import { ACCOUNT_HINTS, balanceSheet, cashFlow, groupYear, incomeStatement, ratios, type Line } from '../game/accounting'
import type { Business, FinancialYear } from '../game/types'
import { fmtMoney } from '../game/util'
import { fmtPrice, ledger } from './format'

type Statement = 'income' | 'balance' | 'cash'

const STATEMENTS: { id: Statement; label: string; build: (y: FinancialYear) => Line[] }[] = [
  { id: 'income', label: 'Income statement', build: incomeStatement },
  { id: 'balance', label: 'Balance sheet', build: balanceSheet },
  { id: 'cash', label: 'Cash flow', build: cashFlow },
]

/** The company's closed years side by side: three by default, or every year the books keep. */
export function Financials({ b, birthYear, subs = [], startAll = false, onPop }: { b: Business; birthYear?: number; subs?: Business[]; startAll?: boolean; onPop?: () => void }) {
  const [which, setWhich] = useState<Statement>('income')
  const [all, setAll] = useState(startAll)
  const [common, setCommon] = useState(false)
  const [group, setGroup] = useState(false)
  const [open, setOpen] = useState<Record<string, boolean>>({})
  // The group view adds up the parent and its subsidiaries and takes out money moving between them.
  const combined = group && subs.length > 0
  const kept = combined ? b.books.map((y) => groupYear(b, subs, y.age)!).filter(Boolean) : b.books
  if (!kept.length) return <p className="muted small">The first set of books closes at the end of this year.</p>
  const years = all ? kept : kept.slice(-3)
  const def = STATEMENTS.find((x) => x.id === which)!
  const columns = years.map(def.build)
  // Hide rows that are zero in every year shown, like franchise royalties for a gym.
  const rows = columns[columns.length - 1]
    .map((line, i) => ({
      line,
      values: columns.map((c) => c[i].value),
      // Sub-accounts across the years shown: every name that appears in any year, with its value each year.
      subs: [...new Set(columns.flatMap((c) => (c[i].detail ?? []).map((d) => d.label)))].map((label) => ({ label, values: columns.map((c) => c[i].detail?.find((d) => d.label === label)?.value ?? 0) })),
    }))
    .filter(({ line, values }) => line.style === 'header' || line.style === 'total' || line.style === 'subtotal' || line.style === 'strong' || values.some((v) => v !== 0))
  const latest = years[years.length - 1]
  const prev = kept[kept.length - 2]
  const share = which === 'income' && common
  const cell = (v: number, y: FinancialYear) => (share ? (y.revenue ? `${((v / y.revenue) * 100).toFixed(1)}%` : '-') : ledger(v))
  // Per-share lines use today's share count, which barely moves once a company is listed.
  const shares = b.listing?.shares
  const perShare: { label: string; values: number[] }[] = shares
    ? which === 'income'
      ? [
          { label: 'Earnings per share', values: years.map((y) => y.netIncome / shares) },
          { label: 'Dividends per share', values: years.map((y) => y.distributions / shares) },
        ]
      : which === 'balance'
        ? [{ label: 'Book value per share', values: years.map((_, i) => columns[i].find((l) => l.key === 'equity')!.value / shares) }]
        : []
    : []

  return (
    <div className="financials">
      <nav className="tabs small-tabs">
        {STATEMENTS.map((x) => (
          <button key={x.id} className={which === x.id ? 'active' : ''} onClick={() => setWhich(x.id)}>
            {x.label}
          </button>
        ))}
      </nav>
      <p className="small fin-options">
        {onPop && (
          <button className="btn small ghost" onClick={onPop} title="Every statement, cost lines against the industry, trends and vendors in a big window">
            ⤢ Pop out
          </button>
        )}
        {kept.length > 3 && (
          <label>
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> All {kept.length} years
          </label>
        )}
        {subs.length > 0 && (
          <label title="The parent and its subsidiaries as one company, with money moving between them taken out">
            <input type="checkbox" checked={group} onChange={(e) => setGroup(e.target.checked)} /> Group (with {subs.length} subsidiar{subs.length === 1 ? 'y' : 'ies'})
          </label>
        )}
        {which === 'income' && (
          <label>
            <input type="checkbox" checked={common} onChange={(e) => setCommon(e.target.checked)} /> As % of revenue
          </label>
        )}
      </p>
      {!years.some((y) => y.detail) && <p className="muted small">Sub-accounts (▸) start with the first year that closes on this version of the game. Age up once and they appear.</p>}
      {rows.some((r) => r.subs.length) && <p className="muted small">Hover an account for what it means. Click a ▸ account for its sub-accounts: vendors under the costs they bill, your companies' in-house work, each subsidiary, each aircraft or building.</p>}
      <div className="table-wrap">
        <table className="ledger">
          <thead>
            <tr>
              <th>{b.name}{combined ? ' group' : ''}</th>
              {years.map((y) => (
                <th key={y.age} className="num">
                  {birthYear ? `FY${birthYear + y.age}` : `Age ${y.age}`}
                  {birthYear && <div className="muted small">age {y.age}</div>}
                </th>
              ))}
              {years.length > 1 && !share && <th className="num">Change</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ line, values, subs: kids }) => {
              const k = line.key ?? line.label
              const canOpen = kids.length > 0
              const change = (vs: number[]) => {
                const a = vs[vs.length - 2]
                const z = vs[vs.length - 1]
                return z - a
              }
              return (
                <Fragment key={k}>
                  <tr className={line.style ?? ''}>
                    <td title={ACCOUNT_HINTS[line.key ?? ''] ?? undefined} className={ACCOUNT_HINTS[line.key ?? ''] ? 'has-hint' : undefined}>
                      {canOpen ? (
                        <button className="link-button" onClick={() => setOpen({ ...open, [k]: !open[k] })} title="Show the sub-accounts">
                          {open[k] ? '▾' : '▸'} {line.label}
                        </button>
                      ) : (
                        line.label
                      )}
                    </td>
                    {values.map((v, i) => (
                      <td key={i} className={`num${v < 0 ? ' negative' : ''}`}>
                        {line.style === 'header' ? '' : cell(v, years[i])}
                      </td>
                    ))}
                    {years.length > 1 && !share && (
                      <td className={`num muted${change(values) < 0 ? ' negative' : ''}`}>{line.style === 'header' ? '' : ledger(change(values))}</td>
                    )}
                  </tr>
                  {open[k] &&
                    kids.map((d) => (
                      <tr key={`${k}-${d.label}`} className="sub-account">
                        <td className="muted small">{d.label}</td>
                        {d.values.map((v, i) => (
                          <td key={i} className={`num small${v < 0 ? ' negative' : ''}`}>
                            {cell(v, years[i])}
                          </td>
                        ))}
                        {years.length > 1 && !share && <td className="num muted small">{ledger(change(d.values))}</td>}
                      </tr>
                    ))}
                </Fragment>
              )
            })}
            {perShare.map((r) => (
              <tr key={r.label} className="indent">
                <td>{r.label}</td>
                {r.values.map((v, i) => (
                  <td key={i} className={`num${v < 0 ? ' negative' : ''}`}>
                    {v < 0 ? `(${fmtPrice(-v)})` : v ? fmtPrice(v) : '-'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shares && perShare.length > 0 && <p className="muted small">Per-share figures use the {shares.toLocaleString('en-US')} shares outstanding today.</p>}
      {latest.reported && (
        <p className="fraud-note small">
          What you told investors at age {latest.age}: revenue {fmtMoney(latest.reported.revenue)}, net income {fmtMoney(latest.reported.netIncome)}. Fake profit hidden in the books so far:{' '}
          {fmtMoney(b.fakeProfit)}.
        </p>
      )}
      <div className="ratio-grid">
        {ratios(kept[kept.length - 1], prev).map((r) => (
          <div key={r.label} title={r.hint}>
            <span className="muted small">{r.label}</span>
            <strong>{r.value}</strong>
          </div>
        ))}
      </div>
    </div>
  )
}

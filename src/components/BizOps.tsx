import { useState } from 'react'
import { netIncomeOf } from '../game/accounting'
import { BUSINESSES, canRetakeCeo, execBlurb, execRoles, execTitle, execPayroll, execSalary } from '../game/business'
import { FundLeaders } from './HedgeFund'
import { acquireProblem, antitrustRisk, stockDeal, type AcquirePay } from '../game/mergers'
import {
  BENEFITS,
  CHANNELS,
  DIVIDENDS,
  FOCUS,
  HOURS,
  LOAN_RATE,
  QUALITY,
  RND_LEVELS,
  TRAITS,
  WAGES,
  benchmark,
  hasHours,
  hasProduct,
  hasRnd,
  health,
  loanLimit,
  opsOf,
  renovateCost,
  rivalPrice,
  type Rival,
  skillKnown,
  type OpsSettings,
  cogsLabel,
} from '../game/ops'
import type { Business, ExecRole } from '../game/types'
import { isFranchisee } from '../game/shopfront'
import { compact, pct, type ScreenProps } from './format'
import { Bar, Btn } from './ui'

type Props = ScreenProps & { b: Business }

const gradeClass = (g?: string) => (g === 'A' || g === 'B' ? 'positive' : g === 'D' || g === 'F' ? 'negative' : '')

/** Revenue and profit by age: two lines, a zero line, and a readout for the year you point at. */
function TrendChart({ years }: { years: { age: number; revenue: number; profit: number }[] }) {
  const [hover, setHover] = useState<number | null>(null)
  if (years.length < 2) return <p className="muted small">The chart starts after the company's second year.</p>
  const W = 600
  const H = 150
  const pad = { l: 62, r: 10, t: 10, b: 20 }
  const lo = Math.min(0, ...years.map((y) => y.profit))
  const hi = Math.max(1, ...years.map((y) => y.revenue))
  const x = (i: number) => pad.l + (i / (years.length - 1)) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b)
  const path = (key: 'revenue' | 'profit') => years.map((yr, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(yr[key]).toFixed(1)}`).join('')
  const h = hover !== null ? years[hover] : null
  const step = Math.max(1, Math.ceil(years.length / 8))
  return (
    <div className="worth-chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Revenue and profit by year"
        onMouseMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - box.left) / box.width) * W
          setHover(Math.max(0, Math.min(years.length - 1, Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (years.length - 1)))))
        }}
        onMouseLeave={() => setHover(null)}
      >
        {[lo, 0, hi]
          .filter((t, i, a) => a.indexOf(t) === i)
          .map((t) => (
            <g key={t}>
              <line className="grid" x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
              <text className="axis" x={pad.l - 6} y={y(t) + 4} textAnchor="end">
                {compact(t)}
              </text>
            </g>
          ))}
        {years.map((yr, i) =>
          i % step === 0 || i === years.length - 1 ? (
            <text key={yr.age} className="axis" x={x(i)} y={H - 5} textAnchor="middle">
              {yr.age}
            </text>
          ) : null,
        )}
        <path className="worth-line" d={path('revenue')} />
        <path className="profit-line" d={path('profit')} />
        {h && hover !== null && <line className="crosshair" x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} />}
      </svg>
      <p className="small chart-readout">
        <span className="key rev">Revenue</span> <span className="key prof">Profit</span>{' '}
        {h ? `· Age ${h.age}: ${compact(h.revenue)} revenue, ${compact(h.profit)} profit` : '· Point at the chart to see any year.'}
      </p>
    </div>
  )
}

export function PerformanceView({ b }: Props) {
  const o = opsOf(b)
  const h = health(b)
  const bench = benchmark(b)
  const books = b.books[b.books.length - 1]
  const prev = o.history.length >= 2 ? o.history[o.history.length - 2] : null
  const growth = prev && prev.revenue > 0 ? b.lastYear.revenue / prev.revenue - 1 : null
  const margin = b.lastYear.revenue ? netIncomeOf(b) / b.lastYear.revenue : 0
  const of = (n: number) => (books && books.revenue ? n / books.revenue : 0)
  const costs: [string, number, number][] = books
    ? [
        [cogsLabel(b), of(books.cogs), bench.cogs],
        ['Wages and benefits', of(books.wages + (books.benefits ?? 0) + (books.software ?? 0)), bench.wages],
        ['Rent', of(books.rent + (books.insurance ?? 0)), bench.rent],
        ['Marketing', of(books.marketing), bench.marketing],
      ]
    : []
  const years = o.history.length ? o.history : b.books.map((y) => ({ age: y.age, revenue: y.revenue, profit: y.netIncome }))
  const burn = -b.lastYear.profit
  if (!b.lastYear.revenue && !b.lastYear.costs) return <p className="muted small">Performance numbers arrive after the first year.</p>
  return (
    <div className="perf">
      <div className="perf-head">
        <span className={`grade-big ${gradeClass(h.grade)}`}>{h.grade}</span>
        <div>
          <strong>Health {h.score}/100</strong>
          <p className="small">Biggest issue: {h.drag}.</p>
        </div>
      </div>
      <div className="perf-parts">
        {h.parts.map((p) => (
          <div key={p.label} className="condition" title={p.note}>
            <span className="muted small">
              {p.label} · {Math.round(p.score)}
            </span>
            <Bar value={p.score} />
          </div>
        ))}
      </div>
      <TrendChart years={years} />
      <div className="table-wrap">
        <table className="ledger">
          <thead>
            <tr>
              <th>Metric</th>
              <th className="num">You</th>
              <th className="num">Typical</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Revenue growth</td>
              <td className={`num${growth !== null && growth < 0 ? ' negative' : ''}`}>{growth === null ? '-' : pct(growth)}</td>
              <td className="num muted">-</td>
            </tr>
            <tr>
              <td>Profit margin</td>
              <td className={`num${margin < bench.margin ? ' negative' : ''}`}>{pct(margin)}</td>
              <td className="num">{pct(bench.margin)}</td>
            </tr>
            {costs.map(([label, mine, typical]) => (
              <tr key={label} className="indent">
                <td>{label}, % of revenue</td>
                <td className={`num${mine > typical + 0.03 ? ' negative' : ''}`}>{pct(mine)}</td>
                <td className="num">{pct(typical)}</td>
              </tr>
            ))}
            <tr>
              <td>Customer satisfaction</td>
              <td className="num">{Math.round(o.satisfaction)}</td>
              <td className="num">55</td>
            </tr>
            <tr>
              <td>Staff morale</td>
              <td className="num">{Math.round(o.morale)}</td>
              <td className="num">60</td>
            </tr>
            <tr>
              <td>Staff turnover</td>
              <td className="num">{o.turnover !== undefined ? pct(o.turnover) : '-'}</td>
              <td className="num">20%</td>
            </tr>
            <tr>
              <td>Market share</td>
              <td className="num">{pct(o.share)}</td>
              <td className="num">-</td>
            </tr>
            <tr>
              <td>Cash runway</td>
              <td className={`num${burn > 0 ? ' negative' : ''}`}>{burn > 0 ? (b.cash > 0 ? `${(b.cash / burn).toFixed(1)} yrs` : 'None') : 'Profitable'}</td>
              <td className="num muted">-</td>
            </tr>
            {b.locations > 1 && (
              <tr>
                <td>Revenue per location</td>
                <td className="num">{compact(b.lastYear.revenue / b.locations)}</td>
                <td className="num">{compact(BUSINESSES[b.type].revenue * 0.9)}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {o.rivals.length > 0 && (
        <p className="small muted">
          {o.rivals.some((r) => r.companyId) ? 'Rivals' : 'Local rivals'}: {o.rivals.map((r) => `${r.name} (strength ${r.strength})`).join(', ')}
        </p>
      )}
    </div>
  )
}

function Pick<K extends keyof OpsSettings>(props: Props & { k: K; label: string; options: { value: OpsSettings[K]; label: string }[]; hint?: string }) {
  const { b, run, locked, k, label, options, hint } = props
  const o = opsOf(b)
  return (
    <label title={hint}>
      {label}
      <select
        className="select small"
        value={String(o[k])}
        disabled={locked || !b.ceo}
        onChange={(e) => {
          const raw = e.target.value
          const opt = options.find((x) => String(x.value) === raw)!
          run({ type: 'biz_ops', businessId: b.id, set: { [k]: opt.value } as Partial<OpsSettings> })
        }}
      >
        {options.map((x) => (
          <option key={String(x.value)} value={String(x.value)}>
            {x.label}
          </option>
        ))}
      </select>
    </label>
  )
}

const opts = <T extends string>(rec: Record<T, { label: string }>) => (Object.keys(rec) as T[]).map((value) => ({ value, label: rec[value].label }))

export function OperationsView(props: Props) {
  const { b, game } = props
  const o = opsOf(b)
  const room = Math.max(0, loanLimit(b) - o.debt)
  return (
    <div className="ops">
      {!b.ceo && <p className="status">Your CEO runs day-to-day operations. Retake the CEO job to change them.</p>}
      <div className="settings-grid">
        <Pick {...props} k="wages" label="Wages" options={opts(WAGES)} hint="Higher pay costs more but lifts morale and cuts turnover." />
        <Pick {...props} k="benefits" label="Benefits" options={opts(BENEFITS)} hint="Health, 401k and perks: a cost on top of wages." />
        {hasProduct(b) && !isFranchisee(b) && <Pick {...props} k="quality" label="Quality" options={opts(QUALITY)} hint="Cheaper supplies fatten margins but customers notice." />}
        {hasRnd(b) && <Pick {...props} k="rnd" label="R&D" options={RND_LEVELS} hint="Builds innovation over time. Strongest for tech, pharma and factories." />}
        {b.marketing !== 'none' && !isFranchisee(b) && <Pick {...props} k="channel" label="Ad channel" options={opts(CHANNELS)} hint="Each reaches customers at a different cost." />}
        {hasHours(b) && <Pick {...props} k="hours" label="Hours" options={opts(HOURS)} hint="Longer hours sell more, but cost wages and morale." />}
        <Pick {...props} k="dividends" label="Dividends" options={opts(DIVIDENDS)} hint="Paid from each year's profit once the cash reserve is covered." />
        <Pick
          {...props}
          k="focus"
          label="Strategy"
          options={(Object.keys(FOCUS) as (keyof typeof FOCUS)[]).map((value) => ({ value, label: FOCUS[value].label }))}
          hint="Steers what your team pushes for."
        />
      </div>
      <p className="muted small">
        {[hasRnd(b) && `Innovation ${Math.round(o.innovation)}`, hasProduct(b) && (o.prime ? 'Prime location' : 'Regular location'), FOCUS[o.focus].blurb].filter(Boolean).join(' · ')}
      </p>

      <h5>One-time moves</h5>
      <div className="button-wrap">
        {hasProduct(b) && (
          <Btn {...props} action={{ type: 'biz_renovate', businessId: b.id }} disabled={!b.ceo || b.cash < renovateCost(b)} title="Happier customers and a reputation bump">
            Renovate ({compact(renovateCost(b))})
          </Btn>
        )}
      </div>

      <h5>Business loan</h5>
      <p className="small">
        Owes <strong>{compact(o.debt)}</strong> at {pct(LOAN_RATE)} · can borrow up to {compact(loanLimit(b))}
      </p>
      <div className="button-wrap">
        {[0.25, 0.5, 1].map((f) => {
          const amt = Math.round((room * f) / 1000) * 1000
          return (
            <Btn key={f} {...props} action={{ type: 'biz_borrow', businessId: b.id, amount: amt }} disabled={!b.ceo || amt < 1000}>
              Borrow {compact(amt)}
            </Btn>
          )
        })}
        <Btn {...props} action={{ type: 'biz_repay', businessId: b.id }} disabled={!b.ceo || o.debt <= 0 || b.cash <= 0}>
          Repay {compact(Math.min(o.debt, Math.max(0, b.cash)))}
        </Btn>
      </div>

      {o.rivals.length > 0 && (
        <>
          <h5>Competitors</h5>
          {o.rivals.map((r) => (
            <RivalRow key={r.name} {...props} r={r} />
          ))}
          {b.integration && (
            <p className="small">
              Merging in <strong>{b.integration.name}</strong>: {b.integration.fit >= 70 ? 'good fit, savings coming' : b.integration.fit < 40 ? 'the cultures clash' : 'going as expected'} ·{' '}
              {b.integration.years} year
              {b.integration.years === 1 ? '' : 's'} left.
            </p>
          )}
          <p className="muted small">
            Your market share: {pct(o.share)}. {game.sandbox ? '' : 'Rivals get stronger or weaker every year, and some go under.'}
          </p>
        </>
      )}
    </div>
  )
}

const PAY_LEVELS = [0.75, 1, 1.25, 1.5, 2, 3]

/** Sets an exec's salary as a multiple of the going rate for a company this size. */
function PayPicker(props: Props & { r: ExecRole }) {
  const { b, r } = props
  const e = b.execs[r]!
  const market = execSalary(b, e.skill)
  const options = PAY_LEVELS.map((m) => Math.round((market * m) / 1000) * 1000).filter((v) => v !== e.salary)
  const [salary, setSalary] = useState(options.find((v) => v > e.salary) ?? options[0])
  const pick = options.includes(salary) ? salary : options[0]
  return (
    <>
      <select className="select small" value={pick} onChange={(ev) => setSalary(Number(ev.target.value))}>
        {options.map((v) => (
          <option key={v} value={v}>
            {compact(v)}/yr ({Math.round((v / market) * 100) === 100 ? 'going rate' : `${Math.round((v / market) * 100)}% of going rate`})
          </option>
        ))}
      </select>
      <Btn {...props} action={{ type: 'exec_pay', businessId: b.id, role: r, salary: pick }} title={pick < e.salary ? 'A pay cut can make them quit' : undefined}>
        Set pay
      </Btn>
    </>
  )
}

export function ExecsView(props: Props & { onFund?: () => void }) {
  const { b, game } = props
  const roles = execRoles(b)
  return (
    <div className="exec-list">
      {b.hedge && <FundLeaders {...props} onFund={props.onFund ?? (() => {})} />}
      {roles.map((r) => {
        const e = b.execs[r]
        if (!e) {
          const star = Math.round(execSalary(b, 88) * 1.6)
          const typical = execSalary(b, 65)
          const heavy = b.lastYear.revenue > 0 && execPayroll(b) + typical > b.lastYear.revenue * 0.15
          return (
            <div key={r} className="exec-card empty">
              <div>
                <strong>{execTitle(b, r)}</strong> <span className="muted small">· open · {execBlurb(b, r)}</span>
                {b.ceo && <div className="muted small">Typical pay here: about {compact(typical)}/yr</div>}
                {b.ceo && heavy && <div className="negative small">Careful: executive pay would be over 15% of revenue. A company this size may not earn it back.</div>}
              </div>
              {b.ceo && (
                <div className="button-wrap">
                  <Btn {...props} action={{ type: 'biz_hire', businessId: b.id, role: r }} title="A random candidate: you won't know how good they are for a year">
                    Hire
                  </Btn>
                  <Btn {...props} action={{ type: 'exec_promote', businessId: b.id, role: r }} title="Cheaper and usually loyal, but less experienced">
                    Promote from within
                  </Btn>
                  <Btn {...props} action={{ type: 'exec_headhunt', businessId: b.id, role: r }} disabled={b.cash < star * 0.5} title={`A proven star. About ${compact(star)}/yr plus a signing bonus.`}>
                    Headhunt a star
                  </Btn>
                </div>
              )}
            </div>
          )
        }
        const known = skillKnown(game, e)
        const years = e.since !== undefined ? game.character.age - e.since : null
        const canAct = r === 'ceo' ? !b.ceo || canRetakeCeo(b) : b.ceo
        return (
          <div key={r} className="exec-card">
            <div className="exec-top">
              <span className={`grade-badge ${gradeClass(e.grade)}`}>{e.grade ?? '–'}</span>
              <div>
                <strong>
                  {execTitle(b, r)}: {e.name}
                </strong>
                <div className="muted small">
                  {e.trait ? `${TRAITS[e.trait].label} · ` : ''}skill {known ? e.skill : '?'}
                  {known && e.trend ? (e.trend > 0 ? ` ▲${e.trend}` : ` ▼${-e.trend}`) : ''} · {compact(e.salary)}/yr
                  {years !== null ? ` · ${years} yr${years === 1 ? '' : 's'}` : ''}
                  {e.notice ? ' · on notice' : ''}
                </div>
                <div className={`small${e.salary < execSalary(b, e.skill) * 0.6 ? ' negative' : ' muted'}`}>
                  Going rate here: about {compact(execSalary(b, e.skill))}/yr
                  {e.salary < execSalary(b, e.skill) * 0.6 ? '. Badly underpaid execs coast, and some leave.' : e.salary >= execSalary(b, e.skill) * 1.25 ? '. Paid well, they stay sharp.' : ''}
                </div>
                {e.review && <div className="small">{e.review}</div>}
                {e.trait && <div className="muted small">{TRAITS[e.trait].blurb}</div>}
              </div>
            </div>
            <div className="button-wrap">
              {(r === 'ceo' ? !b.ceo : b.ceo) && (
                <>
                  <Btn {...props} action={{ type: 'exec_review', businessId: b.id, role: r, kind: 'raise' }}>
                    Raise 10%
                  </Btn>
                  <Btn {...props} action={{ type: 'exec_review', businessId: b.id, role: r, kind: 'bonus' }} disabled={b.cash < e.salary * 0.25}>
                    Bonus ({compact(e.salary * 0.25)})
                  </Btn>
                  <Btn {...props} action={{ type: 'exec_review', businessId: b.id, role: r, kind: 'notice' }} disabled={e.notice}>
                    Put on notice
                  </Btn>
                  <PayPicker {...props} r={r} />
                </>
              )}
              <Btn {...props} action={{ type: 'biz_fire', businessId: b.id, role: r }} disabled={!canAct} title={`Severance: ${compact(e.salary * 0.5)}`}>
                {r === 'ceo' ? 'Retake CEO' : 'Fire'}
              </Btn>
            </div>
          </div>
        )
      })}
      <p className="muted small">Grades come out each year from each exec's skill and the numbers their job touches. New hires' skill shows after a year.</p>
    </div>
  )
}

/** A competitor you could buy: with cash, a loan, or (public companies) new shares. */
function RivalRow(props: Props & { r: Rival }) {
  const { b, game, r } = props
  const price = rivalPrice(b, r)
  const [pay, setPay] = useState<AcquirePay>('cash')
  const why = acquireProblem(game, b, r, pay)
  const risk = antitrustRisk(b, r)
  const stock = pay === 'stock' ? stockDeal(b, price) : null
  return (
    <div className="loan-row">
      <span className="small">
        <strong>{r.name}</strong>
        {r.companyId && <span className="muted"> · you'd buy their {r.unit ?? 'business'}</span>} · strength {r.strength} · size {r.size}
        {risk.review && <span className="negative"> · antitrust review: {Math.round(risk.block * 100)}% chance it's blocked</span>}
        {stock && (
          <span className="muted">
            {' '}
            · {stock.shares.toLocaleString('en-US')} new shares, your stake to {Math.round(stock.ownershipAfter * 100)}%
          </span>
        )}
      </span>
      <span className="button-wrap">
        <select className="select small" value={pay} onChange={(e) => setPay(e.target.value as AcquirePay)}>
          <option value="cash">Cash</option>
          <option value="debt">Borrow what's short</option>
          {b.listing && <option value="stock">Pay in shares</option>}
        </select>
        <Btn {...props} action={{ type: 'biz_acquire', businessId: b.id, rival: r.name, pay }} disabled={!!why} title={why ?? undefined}>
          Buy them ({compact(price)})
        </Btn>
      </span>
    </div>
  )
}

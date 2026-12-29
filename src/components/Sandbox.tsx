import { PHASES, type EconPhase } from '../game/economy'
import { useMemo, useState } from 'react'
import { CAREERS, CAREERS_BY_ID, jobTitle } from '../game/careers'
import { inPrison } from '../game/crime'
import { canForce, eventLabel } from '../game/engine'
import { EVENTS } from '../game/events'
import { RELATION_LABELS } from '../game/relationships'
import type { Cheat } from '../game/sandbox'
import { DEGREE_LABELS } from '../game/school'
import type { Business, Degree, ExecRole, GameState, Sandbox as SandboxState, StatKey } from '../game/types'
import { EXEC_ROLES, execTitle } from '../game/business'
import { FORCED_LEVELS, TRAITS as EXEC_TRAITS, type ExecTrait } from '../game/ops'
import { fmtMoney } from '../game/util'
import { compact, fmtPrice } from './format'

interface Props {
  game: GameState
  /** Returns false when the cheat couldn't be done. */
  cheat: (c: Cheat) => boolean
  onClose: () => void
}

type View = 'money' | 'life' | 'career' | 'people' | 'events' | 'markets' | 'business'

const AMOUNTS = [10_000, 100_000, 1_000_000, 10_000_000, 100_000_000, 1_000_000_000]
const STATS: [StatKey, string][] = [
  ['health', 'Health'],
  ['happiness', 'Happiness'],
  ['smarts', 'Smarts'],
  ['looks', 'Looks'],
]
const MOVES: [string, number][] = [
  ['Crash −40%', -0.4],
  ['Slump −15%', -0.15],
  ['Flat', 0],
  ['Rally +15%', 0.15],
  ['Boom +40%', 0.4],
  ['Moon +100%', 1],
]

/** Parses "1.5m", "250k", "$2,000,000" and plain numbers. */
function parseAmount(text: string): number | null {
  const m = text.trim().toLowerCase().replace(/[$,%\s]/g, '').match(/^(-?\d*\.?\d+)([kmb]?)$/)
  if (!m) return null
  const mult = { '': 1, k: 1e3, m: 1e6, b: 1e9 }[m[2] as '' | 'k' | 'm' | 'b']
  return Math.round(parseFloat(m[1]) * mult)
}

function AmountInput({ placeholder, onSubmit, label }: { placeholder: string; label: string; onSubmit: (n: number) => void }) {
  const [text, setText] = useState('')
  const value = parseAmount(text)
  return (
    <form
      className="sb-inline"
      onSubmit={(e) => {
        e.preventDefault()
        if (value !== null) {
          onSubmit(value)
          setText('')
        }
      }}
    >
      <input className="name-input sb-amount" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} />
      <button className="btn small primary" disabled={value === null}>
        {label}
      </button>
    </form>
  )
}

/** A 0-100 slider that only commits when you let go, so one drag is one change. */
function Slider({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<number | null>(null)
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft)
    setDraft(null)
  }
  return (
    <label className="sb-slider">
      <span>{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        value={draft ?? value}
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
      <strong>{draft ?? value}</strong>
    </label>
  )
}

function Toggle({ on, label, hint, onChange }: { on: boolean; label: string; hint: string; onChange: (on: boolean) => void }) {
  return (
    <label className="sb-toggle">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <strong>{label}</strong>
        <span className="muted small"> {hint}</span>
      </span>
    </label>
  )
}

function MoneyView({ game, cheat }: Props) {
  const sb = game.sandbox!
  const debt = game.loans.reduce((s, l) => s + l.balance, 0) + game.stocks.marginDebt
  return (
    <div className="sb-grid">
      <div className="info-card">
        <h4>Cash</h4>
        <p className="muted small">Bank balance {fmtMoney(game.money)}</p>
        <div className="button-wrap">
          {AMOUNTS.map((a) => (
            <button key={a} className="btn small" onClick={() => cheat({ type: 'add_cash', amount: a })}>
              +{compact(a)}
            </button>
          ))}
        </div>
        <AmountInput placeholder="Any amount, e.g. 2.5m or -50k" label="Add" onSubmit={(n) => cheat({ type: 'add_cash', amount: n })} />
        <AmountInput placeholder="Exact balance, e.g. 1b" label="Set balance" onSubmit={(n) => cheat({ type: 'set_cash', amount: n })} />
      </div>
      <div className="info-card">
        <h4>Yearly cash</h4>
        <p className="muted small">
          {sb.yearlyCash ? `You get ${fmtMoney(sb.yearlyCash)} tax free at every Age Up.` : 'Free money paid at every Age Up, on top of everything else.'}
        </p>
        <div className="button-wrap">
          {[0, 50_000, 250_000, 1_000_000, 10_000_000].map((a) => (
            <button key={a} className={`btn small${sb.yearlyCash === a ? ' primary' : ''}`} onClick={() => cheat({ type: 'yearly_cash', amount: a })}>
              {a ? `${compact(a)}/yr` : 'None'}
            </button>
          ))}
        </div>
        <AmountInput placeholder="Custom yearly amount" label="Set" onSubmit={(n) => cheat({ type: 'yearly_cash', amount: n })} />
      </div>
      <div className="info-card">
        <h4>Debt</h4>
        <p className="muted small">{debt > 0 || game.money < 0 ? `You owe ${fmtMoney(debt + Math.max(0, -game.money))} in loans, margin and overdraft.` : 'You owe nothing.'}</p>
        <div className="button-wrap">
          <button className="btn small" disabled={debt <= 0 && game.money >= 0} onClick={() => cheat({ type: 'clear_debt' })}>
            Wipe all debt
          </button>
        </div>
      </div>
    </div>
  )
}

function LifeView({ game, cheat }: Props) {
  const sb = game.sandbox!
  return (
    <div className="sb-grid">
      <div className="info-card">
        <h4>Stats</h4>
        {STATS.map(([k, label]) => (
          <Slider key={k} label={label} value={game.stats[k]} onCommit={(v) => cheat({ type: 'set_stat', stat: k, value: v })} />
        ))}
        <div className="button-wrap">
          <button className="btn small" onClick={() => cheat({ type: 'max_stats' })}>
            Max all stats
          </button>
        </div>
        <Toggle on={!!sb.lockedStats} label="Lock stats" hint="Stats stay where they are, whatever happens." onChange={(on) => cheat({ type: 'lock_stats', on })} />
      </div>
      <div className="info-card">
        <h4>Rules</h4>
        <Toggle on={sb.immortal} label="Immortal" hint="You can't die." onChange={(on) => cheat({ type: 'toggle', key: 'immortal', on })} />
        <Toggle on={!!sb.noStaking} label="No staking" hint="As a vampire, hunters and the council's enforcers can never stake you. Everything else can still kill you." onChange={(on) => cheat({ type: 'toggle', key: 'noStaking', on })} />
        <Toggle
          on={sb.alwaysSucceed}
          label="Always succeed"
          hint="Job and school applications, promotions, dates, friends, investor pitches, board seats and elections always go your way."
          onChange={(on) => cheat({ type: 'toggle', key: 'alwaysSucceed', on })}
        />
        <Toggle
          on={sb.noRandomEvents}
          label="No random events"
          hint="Only consequences of your choices and events you force happen."
          onChange={(on) => cheat({ type: 'toggle', key: 'noRandomEvents', on })}
        />
      </div>
      <div className="info-card">
        <h4>Fame & influence</h4>
        <Slider label="Fame" value={game.renown.fame} onCommit={(v) => cheat({ type: 'set_renown', fame: v })} />
        <Slider label="Image" value={game.renown.image} onCommit={(v) => cheat({ type: 'set_renown', image: v })} />
        <Slider label="Influence" value={game.politics.influence} onCommit={(v) => cheat({ type: 'set_renown', influence: v })} />
      </div>
      <div className="info-card">
        <h4>The law</h4>
        <p className="muted small">
          {inPrison(game) ? `In prison until age ${String(game.flags.prison_until)}.` : game.flags.convicted || game.flags.criminal_record ? 'You have a criminal record.' : 'Clean record.'}
        </p>
        <div className="button-wrap">
          <button className="btn small" disabled={!inPrison(game)} onClick={() => cheat({ type: 'free_from_prison' })}>
            Get out of prison
          </button>
          <button className="btn small" onClick={() => cheat({ type: 'clear_record' })}>
            Wipe criminal record
          </button>
        </div>
      </div>
    </div>
  )
}

function CareerView({ game, cheat }: Props) {
  const [careerId, setCareerId] = useState(game.job?.careerId ?? CAREERS[0].id)
  const [level, setLevel] = useState(0)
  const career = CAREERS_BY_ID[careerId]
  const job = game.job
  const ed = game.education
  return (
    <div className="sb-grid">
      <div className="info-card">
        <h4>Get any job</h4>
        <p className="muted small">Skips degrees, age limits and the interview.</p>
        <select
          className="select"
          value={careerId}
          onChange={(e) => {
            setCareerId(e.target.value)
            setLevel(0)
          }}
        >
          {CAREERS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select className="select" value={level} onChange={(e) => setLevel(Number(e.target.value))}>
          {career.ladder.map((r, i) => (
            <option key={i} value={i}>
              {r.title} ({fmtMoney(r.salary)})
            </option>
          ))}
        </select>
        <div className="button-wrap">
          <button className="btn small primary" onClick={() => cheat({ type: 'get_job', careerId, level })}>
            Take this job
          </button>
        </div>
      </div>
      <div className="info-card">
        <h4>{job ? jobTitle(job) : 'No job'}</h4>
        {job ? (
          <>
            <p className="muted small">
              {fmtMoney(job.salary)} a year · performance {job.performance}
            </p>
            <div className="button-wrap">
              <button className="btn small" disabled={job.level >= CAREERS_BY_ID[job.careerId].ladder.length - 1} onClick={() => cheat({ type: 'promote' })}>
                Promote me
              </button>
            </div>
            <Slider label="Performance" value={job.performance} onCommit={(v) => cheat({ type: 'set_performance', value: v })} />
            <AmountInput placeholder="New salary, e.g. 500k" label="Set salary" onSubmit={(n) => cheat({ type: 'set_salary', amount: n })} />
          </>
        ) : (
          <p className="muted small">Pick a job on the left.</p>
        )}
      </div>
      <div className="info-card">
        <h4>Education</h4>
        <p className="muted small">Degrees: {ed.degrees.length ? ed.degrees.map((d) => DEGREE_LABELS[d]).join(', ') : 'none'}</p>
        <div className="button-wrap">
          {(Object.keys(DEGREE_LABELS) as Degree[]).map((d) => (
            <button key={d} className="btn small" disabled={ed.degrees.includes(d)} onClick={() => cheat({ type: 'grant_degree', degree: d })}>
              {DEGREE_LABELS[d]}
            </button>
          ))}
        </div>
        {ed.stage && <Slider label="Grades" value={ed.grades} onCommit={(v) => cheat({ type: 'set_grades', value: v })} />}
      </div>
    </div>
  )
}

function PeopleView({ game, cheat }: Props) {
  const partner = game.family.find((r) => r.alive && r.relation === 'partner')
  const taken = game.family.some((r) => r.alive && (r.relation === 'partner' || r.relation === 'spouse'))
  const alive = game.family.filter((r) => r.alive && r.relation !== 'ex')
  return (
    <div className="sb-grid">
      <div className="info-card">
        <h4>Add people</h4>
        <div className="button-wrap">
          <button className="btn small" onClick={() => cheat({ type: 'add_person', relation: 'friend' })}>
            New friend
          </button>
          <button className="btn small" disabled={taken || game.character.age < 14} onClick={() => cheat({ type: 'add_person', relation: 'partner' })}>
            New partner
          </button>
          <button className="btn small" disabled={!partner || game.character.age < 18} onClick={() => cheat({ type: 'marry' })}>
            Marry {partner?.firstName ?? 'partner'}
          </button>
          <button className="btn small" disabled={game.character.age < 16} onClick={() => cheat({ type: 'add_person', relation: 'child' })}>
            Have a baby
          </button>
        </div>
      </div>
      <div className="info-card">
        <h4>Relationships</h4>
        <div className="button-wrap">
          <button className="btn small" disabled={!alive.length} onClick={() => cheat({ type: 'max_closeness' })}>
            Everyone loves me
          </button>
        </div>
        <ul className="sb-people">
          {alive.map((r) => (
            <li key={r.id}>
              {r.firstName} <span className="muted">({RELATION_LABELS[r.relation].toLowerCase()})</span> <span className="muted small">closeness {r.closeness}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function EventsView({ game, cheat }: Props) {
  const [query, setQuery] = useState('')
  const [fitsOnly, setFitsOnly] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)
  const sb = game.sandbox!
  const force = (id: string) =>
    setNotice(cheat({ type: 'force_event', eventId: id }) ? `${eventLabel(id)} happened. Close this window to see it.` : `${eventLabel(id)} can't happen in this life right now.`)
  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return EVENTS.map((e) => ({ e, label: eventLabel(e.id), fits: canForce(game, e.id) }))
      .filter((x) => (!fitsOnly || x.fits) && (!q || x.label.toLowerCase().includes(q)))
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [game, query, fitsOnly])
  return (
    <div className="sb-events">
      <p className="muted small">
        Make any event happen right now, or line it up for your next birthday. Events that need something you don't have (a partner, a business, a job) are hidden
        unless you show all. If an event still can't happen, nothing changes.
      </p>
      <div className="sb-inline">
        <input className="name-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search events" />
        <label className="sb-toggle">
          <input type="checkbox" checked={!fitsOnly} onChange={(e) => setFitsOnly(!e.target.checked)} /> Show all
        </label>
      </div>
      {notice && <p className="sb-notice small">{notice}</p>}
      {sb.queued.length > 0 && (
        <div className="chips">
          <span className="muted small">Next Age Up:</span>
          {sb.queued.map((id, i) => (
            <button key={i} className="chip sb-chip" title="Remove" onClick={() => cheat({ type: 'unqueue_event', index: i })}>
              {eventLabel(id)} ✕
            </button>
          ))}
        </div>
      )}
      <ul className="sb-event-list">
        {list.map(({ e, label, fits }) => (
          <li key={e.id} className={fits ? '' : 'muted'}>
            <span>
              {label}
              {e.choices?.length ? <span className="chip">choice</span> : null}
              {e.scheduledOnly ? <span className="chip">consequence</span> : null}
              {(e.minAge !== undefined || e.maxAge !== undefined) && (
                <span className="muted small">
                  {' '}
                  ages {e.minAge ?? 0}–{e.maxAge ?? '∞'}
                </span>
              )}
            </span>
            <span className="row-buttons">
              <button className="btn small primary" disabled={game.dead} onClick={() => force(e.id)}>
                Happen now
              </button>
              <button className="btn small" onClick={() => cheat({ type: 'queue_event', eventId: e.id })}>
                Next year
              </button>
            </span>
          </li>
        ))}
        {!list.length && <li className="muted">No events match.</li>}
      </ul>
    </div>
  )
}

function MoveRow({ title, current, onPick }: { title: string; current: number | null; onPick: (v: number | null) => void }) {
  return (
    <div className="info-card">
      <h4>{title}</h4>
      <p className="muted small">{current === null ? 'Normal luck at the next Age Up.' : `Next Age Up: ${current >= 0 ? '+' : ''}${Math.round(current * 100)}%.`}</p>
      <div className="button-wrap">
        {MOVES.map(([label, v]) => (
          <button key={label} className={`btn small${current === v ? ' primary' : ''}`} onClick={() => onPick(v)}>
            {label}
          </button>
        ))}
        <button className="btn small ghost" disabled={current === null} onClick={() => onPick(null)}>
          Let luck decide
        </button>
      </div>
      <AmountInput placeholder="Custom %, e.g. -25 or 60" label="Set" onSubmit={(n) => onPick(Math.max(-0.95, n / 100))} />
    </div>
  )
}

function MarketsView({ game, cheat }: Props) {
  const sb = game.sandbox!
  const stocks = game.stocks.stocks.filter((x) => !x.businessId)
  return (
    <div className="sb-events">
      <div className="sb-grid">
        <MoveRow title="Stock market" current={sb.stockMove} onPick={(v) => cheat({ type: 'stock_move', change: v })} />
        <MoveRow title="Housing market" current={sb.housingMove} onPick={(v) => cheat({ type: 'housing_move', change: v })} />
        <div className="info-card">
          <h4>Economy</h4>
          <p className="muted small">{sb.econMove ? `Next Age Up: ${PHASES[sb.econMove].label.toLowerCase()}.` : `Now: ${PHASES[game.economy?.phase ?? 'expansion'].label.toLowerCase()}. Normal luck at the next Age Up.`}</p>
          <div className="button-wrap">
            {(Object.keys(PHASES) as EconPhase[]).map((p) => (
              <button key={p} className={`btn small${sb.econMove === p ? ' primary' : ''}`} onClick={() => cheat({ type: 'econ_move', phase: p })}>
                {PHASES[p].label}
              </button>
            ))}
            <button className="btn small ghost" disabled={!sb.econMove} onClick={() => cheat({ type: 'econ_move', phase: null })}>
              Let luck decide
            </button>
          </div>
        </div>
      </div>
      <h4 className="sb-heading">Set a price now</h4>
      <div className="table-wrap">
        <table className="stock-table">
          <thead>
            <tr>
              <th>Ticker</th>
              <th>Name</th>
              <th className="num">Price</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {stocks.map((st) => (
              <tr key={st.ticker}>
                <td>
                  <strong>{st.ticker}</strong>
                </td>
                <td>{st.name}</td>
                <td className="num">{fmtPrice(st.price)}</td>
                <td>
                  <div className="button-wrap">
                    <button className="btn small" onClick={() => cheat({ type: 'set_price', ticker: st.ticker, price: st.price / 2 })}>
                      ÷2
                    </button>
                    <button className="btn small" onClick={() => cheat({ type: 'set_price', ticker: st.ticker, price: st.price * 2 })}>
                      ×2
                    </button>
                    <button className="btn small" onClick={() => cheat({ type: 'set_price', ticker: st.ticker, price: st.price * 10 })}>
                      ×10
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Sandbox controls for how a company performs, its numbers and its executives. */
function BizPerformance({ b, cheat }: { b: Business; cheat: Props['cheat'] }) {
  const o = b.ops
  const [revenue, setRevenue] = useState('')
  const roles = (Object.keys(EXEC_ROLES) as ExecRole[]).filter((r) => b.execs[r])
  return (
    <>
      <label className="sb-slider">
        <span>Performance</span>
        <select className="select small" value={o?.forced ?? 0} onChange={(e) => cheat({ type: 'biz_performance', businessId: b.id, level: Number(e.target.value) })}>
          {FORCED_LEVELS.map((l) => (
            <option key={l.value} value={l.value}>
              {l.label}
              {l.growth ? ` (${l.growth > 0 ? '+' : ''}${Math.round(l.growth * 100)}% a year)` : ' (the game decides)'}
            </option>
          ))}
        </select>
      </label>
      <Slider label="Customer satisfaction" value={Math.round(o?.satisfaction ?? 55)} onCommit={(v) => cheat({ type: 'biz_set', businessId: b.id, satisfaction: v })} />
      <Slider label="Staff morale" value={Math.round(o?.morale ?? 60)} onCommit={(v) => cheat({ type: 'biz_set', businessId: b.id, morale: v })} />
      {o && o.rivals.length > 0 && <Slider label="Market share %" value={Math.round(o.share * 100)} onCommit={(v) => cheat({ type: 'biz_set', businessId: b.id, share: v / 100 })} />}
      <div className="button-wrap">
        <input className="select small" inputMode="numeric" placeholder={`Revenue (now ${compact(b.lastYear.revenue)})`} value={revenue} onChange={(e) => setRevenue(e.target.value.replace(/[^0-9]/g, ''))} />
        <button className="btn small" disabled={!Number(revenue)} onClick={() => { cheat({ type: 'biz_set', businessId: b.id, revenue: Number(revenue) }); setRevenue('') }}>
          Set revenue
        </button>
        <button className="btn small" onClick={() => cheat({ type: 'biz_star_execs', businessId: b.id })}>
          Fill every seat with a star
        </button>
        <label className="small sb-check">
          <input type="checkbox" checked={!!o?.boardLocked} onChange={(e) => cheat({ type: 'biz_board_lock', businessId: b.id, on: e.target.checked })} /> Lock the board
        </label>
      </div>
      {roles.map((r) => {
        const e = b.execs[r]!
        return (
          <div key={r} className="button-wrap">
            <Slider label={`${execTitle(b, r)} ${e.name} skill`} value={e.skill} onCommit={(v) => cheat({ type: 'biz_exec', businessId: b.id, role: r, skill: v })} />
            <select className="select small" value={e.trait ?? 'steady'} onChange={(ev) => cheat({ type: 'biz_exec', businessId: b.id, role: r, trait: ev.target.value as ExecTrait })}>
              {(Object.keys(EXEC_TRAITS) as ExecTrait[]).map((t) => (
                <option key={t} value={t}>
                  {EXEC_TRAITS[t].label}
                </option>
              ))}
            </select>
          </div>
        )
      })}
    </>
  )
}

function BusinessView({ game, cheat }: Props) {
  if (!game.businesses.length) return <p className="muted">You don't own any businesses yet. Start one from the Business tab.</p>
  return (
    <div className="sb-grid">
      {game.businesses.map((b) => (
        <div key={b.id} className="info-card">
          <h4>{b.name}</h4>
          <p className="muted small">
            Cash {compact(b.cash)} · you own {Math.round(b.ownership * 100)}% · reputation {b.reputation}
          </p>
          <div className="button-wrap">
            {[1_000_000, 100_000_000].map((a) => (
              <button key={a} className="btn small" onClick={() => cheat({ type: 'biz_cash', businessId: b.id, amount: a })}>
                +{compact(a)} cash
              </button>
            ))}
            <button className="btn small" disabled={!!b.listing || b.ownership >= 1} title={b.listing ? 'Public companies have public shareholders.' : undefined} onClick={() => cheat({ type: 'biz_own_all', businessId: b.id })}>
              Own 100%
            </button>
          </div>
          <AmountInput placeholder="Any amount, e.g. 2.5b or -50m" label="Add cash" onSubmit={(n) => cheat({ type: 'biz_cash', businessId: b.id, amount: n })} />
          <Slider label="Reputation" value={b.reputation} onCommit={(v) => cheat({ type: 'biz_reputation', businessId: b.id, value: v })} />
          <BizPerformance b={b} cheat={cheat} />
        </div>
      ))}
    </div>
  )
}

const VIEWS: [View, string][] = [
  ['money', 'Money'],
  ['life', 'Stats & rules'],
  ['career', 'Career & school'],
  ['people', 'People'],
  ['events', 'Force events'],
  ['markets', 'Markets'],
  ['business', 'Businesses'],
]

export function SandboxDialog(props: Props) {
  const { game, cheat, onClose } = props
  const [view, setView] = useState<View>('money')
  const sb: SandboxState | null = game.sandbox
  return (
    <div className="overlay" onClick={onClose}>
      <div className="panel dialog real-estate sandbox" onClick={(e) => e.stopPropagation()}>
        <div className="re-top">
          <div>
            <h2>Sandbox</h2>
            <p className="muted small">{sb ? 'Cheats for this life. Undo & reroll in the sidebar takes back any move.' : 'Play with cheats: money, stats, jobs, events and markets on demand.'}</p>
          </div>
          <button className="btn small ghost" onClick={onClose}>
            Close
          </button>
        </div>
        {!sb ? (
          <div className="info-card sb-intro">
            <p>
              Sandbox mode lets you add cash, set a yearly income, change your stats, take any job, make events happen, steer the markets and more. This life will be
              marked as a sandbox life for good.
            </p>
            <div className="button-wrap">
              <button className="btn primary" onClick={() => cheat({ type: 'enable' })}>
                Turn on sandbox for this life
              </button>
            </div>
          </div>
        ) : game.dead ? (
          <div className="info-card sb-intro">
            <p>You're dead. In the sandbox, that's optional.</p>
            <div className="button-wrap">
              <button className="btn primary" onClick={() => cheat({ type: 'revive' })}>
                Come back to life
              </button>
            </div>
          </div>
        ) : (
          <>
            <nav className="tabs">
              {VIEWS.map(([id, label]) => (
                <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}>
                  {label}
                </button>
              ))}
            </nav>
            <div className="scroll-area">
              {view === 'money' && <MoneyView {...props} />}
              {view === 'life' && <LifeView {...props} />}
              {view === 'career' && <CareerView {...props} />}
              {view === 'people' && <PeopleView {...props} />}
              {view === 'events' && <EventsView {...props} />}
              {view === 'markets' && <MarketsView {...props} />}
              {view === 'business' && <BusinessView {...props} />}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

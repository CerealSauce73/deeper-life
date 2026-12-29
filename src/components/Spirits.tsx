import { Fragment, useState } from 'react'
import { WentList } from './Wine'
import {
  CASKS,
  DISTILLERS,
  DIST_UPGRADES,
  PRICING,
  SOURCE_SIZES,
  SPIRITS,
  SPIRIT_IDS,
  STILLS,
  bottlePrice,
  buildCost,
  buildProblem,
  cellarOf,
  expectedBottled,
  clubsFor,
  distValue,
  expectedRating,
  hasUpgrade,
  placeOf,
  sourceCost,
  sourceProblem,
  spiritsOf,
  spiritsTotals,
  upgradeCost,
  upgradeProblem,
  yearlyFill,
  type CaskProgram,
  type DistUpgrade,
  type Distiller,
  type Distillery,
  type Spirit,
  type SpiritPricing,
  type StillSize,
} from '../game/distilleries'
import { FORM_COST, MOVE_COST, defaultName, holdingOf } from '../game/holdings'
import { nameCtx, nameIdea } from '../game/nameIdeas'
import { fmtMoney } from '../game/util'
import { yearOf } from '../game/world'
import { compact, ledger, type ScreenProps } from './format'
import { Bar, Btn, Dice } from './ui'
import { KeepForMe, PourTable } from './Venues'

const SIZES = Object.keys(STILLS) as StillSize[]
const TIERS = Object.keys(DISTILLERS) as Distiller[]
const UPGRADES = Object.keys(DIST_UPGRADES) as DistUpgrade[]

/** The Spirits tab on the Businesses page: your spirits company, the distilleries and the builder. */
export function SpiritsScreen(props: ScreenProps) {
  const list = spiritsOf(props.game).distilleries
  return (
    <>
      <SpiritsCompany {...props} />
      <h4>Your distilleries</h4>
      {!list.length && <p className="muted small">You don't own a distillery yet. Build one below.</p>}
      <ul className="biz-list">
        {list.map((d) => (
          <DistCard key={d.id} {...props} d={d} />
        ))}
      </ul>
      <Builder {...props} />
    </>
  )
}

function BooksTable({ lines, revenue, profit }: { lines: [string, number][]; revenue: number; profit: number }) {
  return (
    <table className="metric-table small">
      <tbody>
        {lines
          .filter(([, x]) => x > 0)
          .map(([k, x]) => (
            <tr key={k}>
              <td>{k}</td>
              <td>{ledger(x)}</td>
            </tr>
          ))}
        <tr>
          <td>
            <strong>Revenue</strong>
          </td>
          <td>
            <strong>{ledger(revenue)}</strong>
          </td>
        </tr>
        {lines
          .filter(([, x]) => x < 0)
          .map(([k, x]) => (
            <tr key={k}>
              <td>{k}</td>
              <td>{ledger(x)}</td>
            </tr>
          ))}
        <tr>
          <td>
            <strong>Profit</strong>
          </td>
          <td className={profit < 0 ? 'negative' : 'positive'}>
            <strong>{ledger(profit)}</strong>
          </td>
        </tr>
      </tbody>
    </table>
  )
}

function SpiritsCompany(props: ScreenProps) {
  const { game } = props
  const h = holdingOf(game, 'spirits')
  const [name, setName] = useState(h?.name ?? defaultName(game, 'spirits'))
  const loose = spiritsOf(game).distilleries.filter((d) => !d.held)
  const dice = <Dice onPick={() => setName(nameIdea('spirits_group', nameCtx(game)))} />
  if (!h)
    return (
      <div className="info-card">
        <h4>Spirits company</h4>
        <p className="small">
          Each distillery sits in its own LLC. Form a parent company and move the LLCs under it: it shows here with combined books, and a bottling line, cooperage or visitor center at one distillery
          serves every distillery the company owns.
        </p>
        <div className="button-wrap">
          <input className="input small" value={name} onChange={(e) => setName(e.target.value)} />
          {dice}
          <Btn {...props} action={{ type: 'hold_form', kind: 'spirits', name }} disabled={game.money < FORM_COST || !name.trim()} primary>
            Form it ({fmtMoney(FORM_COST)})
          </Btn>
        </div>
      </div>
    )
  const t = spiritsTotals(game)
  return (
    <div className="info-card">
      <h4>{h.name}</h4>
      <p className="small">
        {t.count} distiller{t.count === 1 ? 'y' : 'ies'} · {t.cases.toLocaleString('en-US')} cases bottled this year · worth <strong>{compact(t.value)}</strong> · formed at age {h.formed}
      </p>
      {Object.keys(t.lines).length > 0 && <BooksTable lines={Object.entries(t.lines)} revenue={t.revenue} profit={t.profit} />}
      {loose.length > 0 && (
        <div className="button-wrap">
          <span className="small">
            Not under {h.name} yet: {loose.map((d) => d.name).join(', ')}
          </span>
          <Btn {...props} action={{ type: 'hold_move', kind: 'spirits' }} disabled={game.money < MOVE_COST * loose.length} primary>
            Move {loose.length === 1 ? 'it' : `all ${loose.length}`} under the company ({fmtMoney(MOVE_COST * loose.length)})
          </Btn>
        </div>
      )}
      <div className="button-wrap">
        <input className="input small" value={name} onChange={(e) => setName(e.target.value)} />
        {dice}
        <Btn {...props} action={{ type: 'hold_rename', kind: 'spirits', name }} disabled={!name.trim() || name.trim() === h.name}>
          Rename
        </Btn>
      </div>
    </div>
  )
}

function Builder(props: ScreenProps) {
  const { game } = props
  const [spirit, setSpirit] = useState<Spirit>('bourbon')
  const sp = SPIRITS[spirit]
  const [placeRaw, setPlace] = useState(0)
  const place = placeRaw < sp.places.length ? placeRaw : 0
  const [size, setSize] = useState<StillSize>('craft')
  const [name, setName] = useState('')
  const b = { spirit, place, size, name }
  const why = buildProblem(game, b)
  const first = sp.expressions[0]
  return (
    <details className="sky-planner">
      <summary>
        <strong>Build a distillery</strong>
      </summary>
      <div className="button-wrap">
        <select className="select small" value={spirit} onChange={(e) => setSpirit(e.target.value as Spirit)}>
          {SPIRIT_IDS.map((x) => (
            <option key={x} value={x}>
              {SPIRITS[x].name}
            </option>
          ))}
        </select>
        <select className="select small" value={place} onChange={(e) => setPlace(Number(e.target.value))}>
          {sp.places.map((p, i) => (
            <option key={p.name} value={i}>
              {p.name}
            </option>
          ))}
        </select>
        <select className="select small" value={size} onChange={(e) => setSize(e.target.value as StillSize)}>
          {SIZES.map((x) => (
            <option key={x} value={x}>
              {STILLS[x].name} · {STILLS[x].capacity.toLocaleString('en-US')} cases/yr
            </option>
          ))}
        </select>
      </div>
      <div className="button-wrap">
        <input className="input small" placeholder="Brand name" value={name} onChange={(e) => setName(e.target.value)} />
        <Dice onPick={() => setName(nameIdea('distillery', nameCtx(game, spirit)))} />
      </div>
      <p className="small">
        {sp.blurb} {STILLS[size].blurb} Bottlings: {sp.expressions.map((e) => e.name).join(', ')}.
      </p>
      <p className="small">
        <strong>{compact(buildCost(game, b))}</strong> · opens in {STILLS[size].years} year{STILLS[size].years > 1 ? 's' : ''} · goes in its own LLC
        {first.age >= 2 ? ` · first ${first.name.toLowerCase()} ready ${first.age} years after opening (buy aged barrels to sell sooner)` : ' · sells from the first year'}
      </p>
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'dist_build', ...b }} disabled={!!why} primary>
          Break ground
        </Btn>
        {why && <span className="muted small">{why}</span>}
      </div>
    </details>
  )
}

type Tab = 'overview' | 'barrels' | 'releases' | 'team' | 'books'

function DistCard(props: ScreenProps & { d: Distillery }) {
  const { game, d } = props
  const [tab, setTab] = useState<Tab>('overview')
  const sp = SPIRITS[d.spirit]
  const tabs: [Tab, string][] = [
    ['overview', 'Overview'],
    ['barrels', sp.expressions.some((e) => e.age) ? 'Barrels & plan' : 'Production plan'],
    ['releases', `Releases (${d.releases.length})`],
    ['team', 'Team & buildings'],
    ['books', 'Financials'],
  ]
  return (
    <li className="biz-card">
      <div className="loan-row">
        <span>
          <strong>{d.name}</strong> {d.held && <span className="chip">{holdingOf(game, 'spirits')?.name}</span>}
          {d.awards > 0 && (
            <span className="chip new">
              {d.awards} award{d.awards > 1 ? 's' : ''}
            </span>
          )}
          <br />
          <span className="muted small">
            {sp.name} · {STILLS[d.size].name} · {placeOf(d).name} · {d.llc}
          </span>
        </span>
        <span className="small">
          Worth <strong>{compact(distValue(game, d))}</strong>
          <br />
          {d.yearsLeft ? `Opens in ${d.yearsLeft} yr` : `Profit ${compact(d.lastProfit)}`}
        </span>
      </div>
      {!d.yearsLeft && (
        <nav className="tabs small-tabs biz-tabs">
          {tabs.map(([k, label]) => (
            <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
              {label}
            </button>
          ))}
        </nav>
      )}
      {(d.yearsLeft || tab === 'overview') && <Overview {...props} />}
      {!d.yearsLeft && tab === 'barrels' && <Barrels {...props} />}
      {!d.yearsLeft && tab === 'releases' && <Releases {...props} />}
      {!d.yearsLeft && tab === 'team' && <Team {...props} />}
      {!d.yearsLeft &&
        tab === 'books' &&
        (d.books ? <BooksTable lines={Object.entries(d.books.lines)} revenue={d.books.revenue} profit={d.books.profit} /> : <p className="muted small">Books start after the first year.</p>)}
    </li>
  )
}

function Overview(props: ScreenProps & { d: Distillery }) {
  const { game, d } = props
  const [label, setLabel] = useState(d.name)
  return (
    <>
      <p className="small">
        Reputation <strong>{d.rep}</strong>/100 · master distiller {d.distillerName} ({DISTILLERS[d.distiller].name.toLowerCase()}) · running at {Math.round(d.run * 100)}% ·{' '}
        {yearlyFill(d).toLocaleString('en-US')} cases a year
      </p>
      <Bar value={d.rep} />
      {!d.yearsLeft && (
        <ul className="plain-list small">
          {SPIRITS[d.spirit].expressions.map((e, i) => {
            const r = expectedRating(d, i)
            return (
              <li key={e.name}>
                <strong>{e.name}</strong>: about {r} points at {fmtMoney(bottlePrice(d, i, r))} a bottle
              </li>
            )
          })}
        </ul>
      )}
      <div className="button-wrap">
        <input className="input small" value={label} onChange={(e) => setLabel(e.target.value)} />
        <Dice onPick={() => setLabel(nameIdea('distillery', nameCtx(game, d.spirit)))} />
        <Btn {...props} action={{ type: 'dist_set', id: d.id, set: { name: label } }} disabled={!label.trim() || label.trim() === d.name} title="A new name costs some reputation">
          Rename the brand
        </Btn>
        <Btn {...props} action={{ type: 'dist_sell', id: d.id }}>
          Sell ({compact(distValue(game, d) * 0.95)})
        </Btn>
      </div>
    </>
  )
}

function Barrels(props: ScreenProps & { d: Distillery }) {
  const { game, d } = props
  const sp = SPIRITS[d.spirit]
  const [plan, setPlan] = useState(() => {
    // Rounding a saved split can land on 99 or 101; give the difference to the biggest share.
    const p = d.plan.map((x) => Math.round(x * 100))
    const big = p.indexOf(Math.max(...p))
    p[big] += 100 - p.reduce((a, b) => a + b, 0)
    return p
  })
  const sum = plan.reduce((a, b) => a + b, 0)
  const aged = sp.expressions.map((e, i) => ({ e, i })).filter((x) => x.e.age && x.e.age <= 12)
  const [expr, setExpr] = useState(aged[0]?.i ?? 0)
  const [cases, setCases] = useState(SOURCE_SIZES[0])
  const cellar = cellarOf(game, d)
  const why = sourceProblem(game, d, expr, cases)
  return (
    <>
      <p className="small">How each year's {yearlyFill(d).toLocaleString('en-US')} cases are split between bottlings (must add to 100%):</p>
      <table className="metric-table small">
        <thead>
          <tr>
            <th>Bottling</th>
            <th>Share</th>
            <th>Going in</th>
            <th>Left at bottling</th>
            <th>Bottled a year</th>
            <th>In barrels</th>
            <th>Next ready</th>
          </tr>
        </thead>
        <tbody>
          {sp.expressions.map((e, i) => (
            <tr key={e.name}>
              <td>{e.name}</td>
              <td>
                <input
                  className="input small"
                  style={{ width: 80 }}
                  type="number"
                  min={0}
                  max={100}
                  step={5}
                  value={plan[i]}
                  onChange={(ev) => setPlan(plan.map((x, j) => (j === i ? Math.max(0, Math.min(100, Math.round(Number(ev.target.value) || 0))) : x)))}
                />
                %
              </td>
              <td>{Math.round(STILLS[d.size].capacity * d.run * (plan[i] / 100)).toLocaleString('en-US')}</td>
              <td>{e.age ? `${Math.round((1 - placeOf(d).angels) ** e.age * 100)}%` : '100%'}</td>
              <td>{expectedBottled(d, i, plan[i] / 100).toLocaleString('en-US')} cases</td>
              <td>{e.age ? cellar[i].cases.toLocaleString('en-US') : 'Sold fresh'}</td>
              <td>{e.age ? (cellar[i].next ?? '—') : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'dist_set', id: d.id, set: { plan: plan.map((x) => x / 100) } }} disabled={sum !== 100}>
          Save the split
        </Btn>
        <span className={`small ${sum === 100 ? 'muted' : 'negative'}`}>Adds to {sum}%</span>
        <label className="small">
          Run at{' '}
          <select className="select small" disabled={props.locked} value={d.run} onChange={(e) => props.run({ type: 'dist_set', id: d.id, set: { run: Number(e.target.value) } })}>
            {[0.25, 0.5, 0.75, 1].map((x) => (
              <option key={x} value={x}>
                {Math.round(x * 100)}% of capacity
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted small">
        The angels take {Math.round(placeOf(d).angels * 100)}% a year from every barrel in {placeOf(d).name}. Older bottlings sell for far more, but you wait years and pay to store the barrels.
      </p>
      <Warehouse d={d} year={yearOf(game)} />
      {aged.length > 0 && (
        <>
          <h5>Buy aged barrels</h5>
          <p className="muted small">Many young brands start this way: buy finished barrels from a big distillery and bottle them under your label now. They score a bit lower.</p>
          <div className="button-wrap">
            <select className="select small" value={expr} onChange={(e) => setExpr(Number(e.target.value))}>
              {aged.map((x) => (
                <option key={x.i} value={x.i}>
                  {x.e.name}
                </option>
              ))}
            </select>
            <select className="select small" value={cases} onChange={(e) => setCases(Number(e.target.value))}>
              {SOURCE_SIZES.map((n) => (
                <option key={n} value={n}>
                  {n.toLocaleString('en-US')} cases
                </option>
              ))}
            </select>
            <Btn {...props} action={{ type: 'dist_source', id: d.id, expr, cases }} disabled={!!why} title={why ?? undefined}>
              Buy ({compact(sourceCost(d, expr, cases))})
            </Btn>
          </div>
        </>
      )}
    </>
  )
}

/** Every barrel lot aging in the warehouse: when it went in, how old it is, what's left and when it's bottled. */
function Warehouse({ d, year }: { d: Distillery; year: number }) {
  const sp = SPIRITS[d.spirit]
  const lots = d.lots.filter((l) => sp.expressions[l.expr]?.age).sort((a, b) => a.year - b.year || a.expr - b.expr)
  if (!lots.length) return null
  const total = lots.reduce((a, l) => a + l.cases, 0)
  return (
    <>
      <h5>In the warehouse</h5>
      <p className="small">
        <strong>{total.toLocaleString('en-US')}</strong> cases aging in barrels ({(total * 12).toLocaleString('en-US')} bottles once bottled).
      </p>
      <div className="sky-scroll">
        <table className="metric-table small sky-table">
          <thead>
            <tr>
              <th>Filled</th>
              <th>Age now</th>
              <th>For</th>
              <th>Cases (bottles)</th>
              <th>Bottled in</th>
            </tr>
          </thead>
          <tbody>
            {lots.map((l, k) => {
              const e = sp.expressions[l.expr]
              const at = l.year + e.age
              return (
                <tr key={k}>
                  <td>
                    {l.year}
                    {l.sourced ? <span className="muted"> (bought)</span> : null}
                  </td>
                  <td>{Math.max(0, year - l.year)} yr</td>
                  <td>
                    {e.name} <span className="muted">({e.age} yr)</span>
                  </td>
                  <td>
                    {l.cases.toLocaleString('en-US')} ({(l.cases * 12).toLocaleString('en-US')})
                  </td>
                  <td>{at <= year ? 'This year' : `${at} (${at - year} yr)`}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}

function Releases(props: ScreenProps & { d: Distillery }) {
  const { game, d } = props
  const year = yearOf(game)
  const [open, setOpen] = useState<string | null>(null)
  const recent = [...d.releases].reverse().slice(0, 12)
  if (!recent.length) return <p className="muted small">Nothing bottled yet.</p>
  const made = d.releases.reduce((a, r) => a + r.cases, 0)
  const unsold = d.unsold.reduce((a, b) => a + b, 0)
  return (
    <>
      <p className="small">
        <strong>{made.toLocaleString('en-US')}</strong> cases bottled over the last {d.releases.length} bottlings ({(made * 12).toLocaleString('en-US')} bottles). Bottled but unsold:{' '}
        {SPIRITS[d.spirit].expressions
          .map((e, i) => ((d.unsold[i] ?? 0) > 0 ? `${e.name} ${(d.unsold[i] ?? 0).toLocaleString('en-US')}` : ''))
          .filter(Boolean)
          .join(', ') || 'none'}
        {unsold ? ` (${unsold.toLocaleString('en-US')} cases)` : ''}. Bottled spirit stops aging.
      </p>
      <div className="sky-scroll">
        <table className="metric-table small sky-table">
          <thead>
            <tr>
              <th>Year</th>
              <th>Bottling</th>
              <th>Rating</th>
              <th>Cases</th>
              <th>Sold / poured</th>
              <th>Price</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {recent.map((r) => {
              const k = `${r.year}-${r.expr}`
              return (
                <Fragment key={k}>
                  <tr>
                    <td>{r.year}</td>
                    <td>{SPIRITS[d.spirit].expressions[r.expr].name}</td>
                    <td>
                      <strong>{r.rating}</strong>
                    </td>
                    <td>
                      {r.cases.toLocaleString('en-US')}
                      <br />
                      <span className="muted">{(r.cases * 12).toLocaleString('en-US')} bottles</span>
                    </td>
                    <td>{r.sold.toLocaleString('en-US')}</td>
                    <td>{fmtMoney(r.price)}</td>
                    <td>
                      <button className="link-button small" onClick={() => setOpen(open === k ? null : k)}>
                        {open === k ? 'Hide' : 'Where it went'}
                      </button>
                    </td>
                  </tr>
                  {open === k && (
                    <tr>
                      <td colSpan={7}>
                        <WentList went={r.went} rest={[]} total={Object.values(r.went ?? {}).reduce((a, b) => a + b, 0) || r.sold} />
                        <p className="muted small">What isn't listed waits in the warehouse with the other unsold {SPIRITS[d.spirit].expressions[r.expr].name}.</p>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="button-wrap">
        {SPIRITS[d.spirit].expressions.map((e, i) =>
          (d.unsold[i] ?? 0) > 0 && d.releases.some((r) => r.expr === i) ? (
            <Btn key={e.name} {...props} action={{ type: 'dist_cellar', id: d.id, expr: i, cases: Math.min(5, d.unsold[i]) }}>
              Take {Math.min(5, d.unsold[i])} cases of {e.name} home
            </Btn>
          ) : null,
        )}
      </div>
      <p className="muted small">
        Unsold cases ({d.unsold.reduce((a, b) => a + b, 0).toLocaleString('en-US')}) sell off over the next years at a discount. Cases you take home land in Lifestyle › My things. Year {year}.
      </p>
    </>
  )
}

function Team(props: ScreenProps & { d: Distillery }) {
  const { game, d } = props
  const pouring = clubsFor(game, d).map((c) => c.id)
  return (
    <>
      <div className="button-wrap">
        <span className="small">Master distiller</span>
        {TIERS.map((t) => (
          <Btn key={t} {...props} action={{ type: 'dist_distiller', id: d.id, tier: t }} disabled={d.distiller === t} title={`+${DISTILLERS[t].skill} points`}>
            {DISTILLERS[t].name} ({compact(DISTILLERS[t].salary)}/yr)
          </Btn>
        ))}
      </div>
      <div className="button-wrap">
        {SPIRITS[d.spirit].expressions.some((e) => e.age) && (
          <label className="small">
            Casks{' '}
            <select className="select small" disabled={props.locked} value={d.cask} onChange={(e) => props.run({ type: 'dist_set', id: d.id, set: { cask: e.target.value as CaskProgram } })}>
              {(Object.keys(CASKS) as CaskProgram[]).map((x) => (
                <option key={x} value={x} title={CASKS[x].blurb}>
                  {CASKS[x].name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="small">
          Pricing{' '}
          <select className="select small" disabled={props.locked} value={d.pricing} onChange={(e) => props.run({ type: 'dist_set', id: d.id, set: { pricing: e.target.value as SpiritPricing } })}>
            {(Object.keys(PRICING) as SpiritPricing[]).map((x) => (
              <option key={x} value={x}>
                {PRICING[x].name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ul className="plain-list small">
        {UPGRADES.map((u) => {
          const job = d.building.find((b) => b.kind === u)
          const why = upgradeProblem(game, d, u)
          return (
            <li key={u} className="loan-row">
              <span>
                <strong>{DIST_UPGRADES[u].name}</strong> · {DIST_UPGRADES[u].blurb}
              </span>
              {hasUpgrade(d, u) ? (
                <span className="positive">Built</span>
              ) : job ? (
                <span className="muted">Ready next year</span>
              ) : (
                <Btn {...props} action={{ type: 'dist_upgrade', id: d.id, upgrade: u }} disabled={!!why} title={why ?? undefined}>
                  Build ({compact(upgradeCost(d, u))})
                </Btn>
              )}
            </li>
          )
        })}
      </ul>
      <KeepForMe
        {...props}
        note="Cases taken from each bottling of an age, before venues or distributors get any."
        levels={SPIRITS[d.spirit].expressions.map((e, i) => ({
          key: String(i),
          label: `${e.name} (~${expectedBottled(d, i).toLocaleString('en-US')} cases/yr)`,
          keep: d.keep?.[i] ?? 0,
          price: bottlePrice(d, i, expectedRating(d, i)),
        }))}
        keepAction={(level, n) => ({ type: 'dist_set', id: d.id, set: { keep: n, expr: Number(level) } })}
      />
      <PourTable
        {...props}
        drink="spirits"
        label="this spirit"
        house={pouring}
        levels={SPIRITS[d.spirit].expressions.map((e, i) => ({
          key: String(i),
          label: e.name,
          only: d.exclusive?.[i] ?? [],
          supply: Math.max(0, expectedBottled(d, i) - (d.keep?.[i] ?? 0)),
          price: bottlePrice(d, i, expectedRating(d, i)),
        }))}
        houseAction={(venue, on) => ({ type: 'dist_set', id: d.id, set: { club: venue, on } })}
        exclusiveAction={(level, venue, on) => ({ type: 'dist_set', id: d.id, set: { exclusive: Number(level), venue, on } })}
      />
    </>
  )
}

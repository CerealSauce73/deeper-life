import { Fragment, useState } from 'react'
import { FORM_COST, MOVE_COST, defaultName, holdingOf } from '../game/holdings'
import { fmtMoney } from '../game/util'
import {
  FARMING,
  GRAPES,
  PRICING,
  SITES,
  STYLES,
  VINE_UPGRADES,
  WINEMAKERS,
  WINE_REGIONS,
  WINE_REGION_IDS,
  WINE_LEVELS,
  agedPrice,
  inStock,
  clubsFor,
  bottlePrice,
  expectedCases,
  expectedScore,
  hasUpgrade,
  producing,
  replantCost,
  siteName,
  upgradeCost,
  upgradeProblem,
  vineBuyProblem,
  vineQuote,
  vineValue,
  wineOf,
  wineTotals,
  type Farming,
  type Grape,
  type SiteTier,
  type VineUpgrade,
  type Vineyard,
  type Vintage,
  type WinePricing,
  type WineRegion,
  type WineStyle,
  type WineLevel,
  type Winemaker,
} from '../game/vineyards'
import { yearOf } from '../game/world'
import { compact, ledger, type ScreenProps } from './format'
import { Bar, Btn, Dice } from './ui'
import { KeepForMe, PourTable } from './Venues'
import { nameCtx, nameIdea } from '../game/nameIdeas'

const SITE_IDS = Object.keys(SITES) as SiteTier[]
const MAKERS = Object.keys(WINEMAKERS) as Winemaker[]
const UPGRADES = Object.keys(VINE_UPGRADES) as VineUpgrade[]

/** The Wine tab on the Businesses page: your wine company, the vineyards and the buyer. */
export function WineScreen(props: ScreenProps) {
  const list = wineOf(props.game).vineyards
  return (
    <>
      <WineCompany {...props} />
      <h4>Your vineyards</h4>
      {!list.length && <p className="muted small">You don't own a vineyard yet. Buy one below.</p>}
      <ul className="biz-list">
        {list.map((v) => (
          <VineCard key={v.id} {...props} v={v} />
        ))}
      </ul>
      <VineBuyer {...props} />
    </>
  )
}

function WineCompany(props: ScreenProps) {
  const { game } = props
  const h = holdingOf(game, 'wine')
  const [name, setName] = useState(h?.name ?? defaultName(game, 'wine'))
  const loose = wineOf(game).vineyards.filter((v) => !v.held)
  if (!h)
    return (
      <div className="info-card">
        <h4>Wine company</h4>
        <p className="small">
          Each vineyard sits in its own LLC. Form a parent company and move the LLCs under it: it shows here with combined books, farming crews are shared (5% off with two or more), and one winery or
          set of barrel caves serves every vineyard the company owns.
        </p>
        <div className="button-wrap">
          <input className="input small" value={name} onChange={(e) => setName(e.target.value)} />
          <Dice onPick={() => setName(nameIdea('wine_group', nameCtx(game)))} />
          <Btn {...props} action={{ type: 'hold_form', kind: 'wine', name }} disabled={game.money < FORM_COST || !name.trim()} primary>
            Form it ({fmtMoney(FORM_COST)})
          </Btn>
        </div>
      </div>
    )
  const t = wineTotals(game)
  const lines = Object.entries(t.lines)
  return (
    <div className="info-card">
      <h4>{h.name}</h4>
      <p className="small">
        {t.count} vineyard{t.count === 1 ? '' : 's'} · {t.acres.toLocaleString('en-US')} acres · {t.cases.toLocaleString('en-US')} cases this year · worth <strong>{compact(t.value)}</strong> · formed
        at age {h.formed}
      </p>
      {lines.length > 0 && <BooksTable lines={lines} revenue={t.revenue} profit={t.profit} />}
      {loose.length > 0 && (
        <div className="button-wrap">
          <span className="small">
            Not under {h.name} yet: {loose.map((v) => v.name).join(', ')}
          </span>
          <Btn {...props} action={{ type: 'hold_move', kind: 'wine' }} disabled={game.money < MOVE_COST * loose.length} primary>
            Move {loose.length === 1 ? 'it' : `all ${loose.length}`} under the company ({fmtMoney(MOVE_COST * loose.length)})
          </Btn>
        </div>
      )}
      <div className="button-wrap">
        <input className="input small" value={name} onChange={(e) => setName(e.target.value)} />
        <Dice onPick={() => setName(nameIdea('wine_group', nameCtx(game)))} />
        <Btn {...props} action={{ type: 'hold_rename', kind: 'wine', name }} disabled={!name.trim() || name.trim() === h.name}>
          Rename
        </Btn>
      </div>
    </div>
  )
}

function BooksTable({ lines, revenue, profit }: { lines: [string, number][]; revenue: number; profit: number }) {
  const rev = lines.filter(([, x]) => x > 0)
  const cost = lines.filter(([, x]) => x < 0)
  return (
    <table className="metric-table small">
      <tbody>
        {rev.map(([k, x]) => (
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
        {cost.map(([k, x]) => (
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

function VineBuyer(props: ScreenProps) {
  const { game } = props
  const [region, setRegion] = useState<WineRegion>('napa')
  const r = WINE_REGIONS[region]
  const [site, setSite] = useState<SiteTier>('standard')
  const [acresRaw, setAcres] = useState(20)
  const acres = Math.min(acresRaw, SITES[site].maxAcres)
  const [grapeRaw, setGrape] = useState<Grape>('cabernet')
  const grape = r.grapes.includes(grapeRaw) ? grapeRaw : r.grapes[0]
  const [established, setEstablished] = useState(true)
  const [name, setName] = useState('')
  const b = { region, site, acres, grape, established, name }
  const q = vineQuote(game, b)
  const why = vineBuyProblem(game, b)
  return (
    <details className="sky-planner">
      <summary>
        <strong>Buy a vineyard</strong>
      </summary>
      <div className="button-wrap">
        <select className="select small" value={region} onChange={(e) => setRegion(e.target.value as WineRegion)}>
          {WINE_REGION_IDS.map((x) => (
            <option key={x} value={x}>
              {WINE_REGIONS[x].name}, {WINE_REGIONS[x].country}
            </option>
          ))}
        </select>
        <select className="select small" value={site} onChange={(e) => setSite(e.target.value as SiteTier)}>
          {SITE_IDS.map((x, i) => (
            <option key={x} value={x}>
              {r.sites[i]} ({SITES[x].name.toLowerCase()})
            </option>
          ))}
        </select>
        <select className="select small" value={grape} onChange={(e) => setGrape(e.target.value as Grape)}>
          {r.grapes.map((x) => (
            <option key={x} value={x}>
              {GRAPES[x].name}
            </option>
          ))}
        </select>
      </div>
      <div className="button-wrap">
        <label className="small">
          Acres <input className="input small" type="number" min={2} max={SITES[site].maxAcres} value={acres} onChange={(e) => setAcres(Math.max(0, Math.round(Number(e.target.value) || 0)))} />
        </label>
        <select className="select small" value={established ? 'yes' : 'no'} onChange={(e) => setEstablished(e.target.value === 'yes')}>
          <option value="yes">Producing vines (crop this year)</option>
          <option value="no">Bare land, plant my own (3 years to a crop)</option>
        </select>
        <input className="input small" placeholder="Label name" value={name} onChange={(e) => setName(e.target.value)} />
        <Dice onPick={() => setName(nameIdea('wine_label', nameCtx(game, r.country, r.name)))} />
      </div>
      <p className="small">
        {r.blurb} Sites like this come in up to {SITES[site].maxAcres.toLocaleString('en-US')} acres. Main risk: {r.hazard.name.toLowerCase()}.
      </p>
      <p className="small">
        Land {compact(q.land)}
        {q.plant ? ` + planting ${compact(q.plant)}` : ' with vines already producing'} = <strong>{compact(q.total)}</strong> · goes in its own LLC
      </p>
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'vine_buy', ...b }} disabled={!!why} primary>
          Buy it
        </Btn>
        {why && <span className="muted small">{why}</span>}
      </div>
    </details>
  )
}

type VineTab = 'overview' | 'vintages' | 'winery' | 'books'

function VineCard(props: ScreenProps & { v: Vineyard }) {
  const { game, v } = props
  const [tab, setTab] = useState<VineTab>('overview')
  const r = WINE_REGIONS[v.region]
  return (
    <li className="biz-card">
      <div className="loan-row">
        <span>
          <strong>{v.name}</strong> {v.held && <span className="chip">{holdingOf(game, 'wine')?.name}</span>}
          <br />
          <span className="muted small">
            {GRAPES[v.grape].name} · {v.acres.toLocaleString('en-US')} acres · {siteName(v)}, {r.name} · {v.llc}
          </span>
        </span>
        <span className="small">
          Worth <strong>{compact(vineValue(game, v))}</strong>
          <br />
          {v.books ? `Profit ${compact(v.lastProfit)}` : 'First harvest this fall'}
        </span>
      </div>
      <nav className="tabs small-tabs biz-tabs">
        {(
          [
            ['overview', 'Overview'],
            ['vintages', `Vintages (${v.vintages.length})`],
            ['winery', 'Winery & team'],
            ['books', 'Financials'],
          ] as [VineTab, string][]
        ).map(([k, label]) => (
          <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </nav>
      {tab === 'overview' && <Overview {...props} />}
      {tab === 'vintages' && <Vintages {...props} />}
      {tab === 'winery' && <Winery {...props} />}
      {tab === 'books' &&
        (v.books ? <BooksTable lines={Object.entries(v.books.lines)} revenue={v.books.revenue} profit={v.books.profit} /> : <p className="muted small">Books start after the first year.</p>)}
    </li>
  )
}

function Overview(props: ScreenProps & { v: Vineyard }) {
  const { game, v } = props
  const score = expectedScore(game, v)
  const last = v.vintages[v.vintages.length - 1]
  const [label, setLabel] = useState(v.name)
  return (
    <>
      <p className="small">
        Reputation <strong>{v.rep}</strong>/100 · vines {v.vineAge} year{v.vineAge === 1 ? '' : 's'} old · winemaker {v.winemakerName} ({WINEMAKERS[v.winemaker].name.toLowerCase()})
      </p>
      <Bar value={v.rep} />
      {producing(v) ? (
        <p className="small">
          A normal year: about <strong>{score} points</strong>, <strong>{expectedCases(v).toLocaleString('en-US')} cases</strong> at {fmtMoney(bottlePrice(v, score))} a bottle
          {v.library || v.keep
            ? ` (${[v.keep ? `${Math.min(v.keep, expectedCases(v))} for you` : '', v.library ? `${Math.round(expectedCases(v) * v.library).toLocaleString('en-US')} to the library` : ''].filter(Boolean).join(', ')})`
            : ''}
          . Most years land within 10% of that; frost, hail or a bad hazard year can cut it by half.
          {last ? ` Last vintage: ${last.year}, ${last.score} points (${last.weather.toLowerCase()}).` : ''}
        </p>
      ) : (
        <p className="muted small">
          The vines are too young to crop. First harvest in {3 - v.vineAge} year{3 - v.vineAge === 1 ? '' : 's'}.
        </p>
      )}
      <div className="button-wrap">
        <input className="input small" value={label} onChange={(e) => setLabel(e.target.value)} />
        <Dice onPick={() => setLabel(nameIdea('wine_label', nameCtx(game, WINE_REGIONS[v.region].country, WINE_REGIONS[v.region].name)))} />
        <Btn {...props} action={{ type: 'vine_set', id: v.id, set: { name: label } }} disabled={!label.trim() || label.trim() === v.name} title="A new label costs some reputation">
          Rename the label
        </Btn>
        <Btn {...props} action={{ type: 'vine_sell', id: v.id }}>
          Sell ({compact(vineValue(game, v) * 0.95)})
        </Btn>
      </div>
    </>
  )
}

function Vintages(props: ScreenProps & { v: Vineyard }) {
  const { game, v } = props
  const year = yearOf(game)
  const [open, setOpen] = useState<number | null>(null)
  const ready = v.vintages.filter((x) => x.library > 0 && year - x.year >= 3)
  if (!v.vintages.length) return <p className="muted small">No vintages yet. Every harvest brings one, with its own weather and a score from The Wine Ledger.</p>
  const n = (x: number) => Math.round(x).toLocaleString('en-US')
  const made = v.vintages.reduce((a, x) => a + x.cases, 0)
  const unsold = v.vintages.reduce((a, x) => a + x.left, 0)
  const lib = v.vintages.filter((x) => x.library > 0)
  const libCases = lib.reduce((a, x) => a + x.library, 0)
  const libValue = lib.reduce((a, x) => a + x.library * 12 * agedPrice(x, year), 0)
  const trend = (x: Vintage) => (x.score >= 95 ? '+9%/yr' : x.score >= 92 ? '+5%/yr' : year - x.year >= 2 ? '−5%/yr' : 'flat, then fades')
  return (
    <>
      <p className="small">
        <strong>{n(made)}</strong> cases made over {v.vintages.length} vintage{v.vintages.length === 1 ? '' : 's'} ({n(made * 12)} bottles). In the warehouse now: <strong>{n(unsold)}</strong> unsold
        cases and <strong>{n(libCases)}</strong> library cases ({n((unsold + libCases) * 12)} bottles){libCases ? `, the library worth about ${compact(libValue)} today` : ''}.
      </p>
      {lib.length > 0 && (
        <>
          <h5>The library</h5>
          <table className="metric-table small">
            <thead>
              <tr>
                <th>Vintage</th>
                <th>Age</th>
                <th>Score</th>
                <th>Cases (bottles)</th>
                <th>Bottle now</th>
                <th>Aging</th>
                <th>Worth</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {[...lib]
                .sort((a, b) => a.year - b.year)
                .map((x) => (
                  <tr key={x.year}>
                    <td>{x.year}</td>
                    <td>{year - x.year} yr</td>
                    <td>{x.score}</td>
                    <td>
                      {n(x.library)} ({n(x.library * 12)})
                    </td>
                    <td>
                      {fmtMoney(agedPrice(x, year))} <span className="muted">(from {fmtMoney(x.price)})</span>
                    </td>
                    <td className={x.score >= 92 ? 'positive' : 'negative'}>{trend(x)}</td>
                    <td>{compact(x.library * 12 * agedPrice(x, year))}</td>
                    <td>{year - x.year >= 3 ? <span className="positive">Ready</span> : <span className="muted">Ready in {3 - (year - x.year)} yr</span>}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          <p className="muted small">
            Library wine can be released to collectors once a year after 3 years in the bottle, at 85% of today's price. Venues with exclusive library pours drink it before then. Hold only great
            vintages: under 92 points, wine loses value the longer it waits.
          </p>
        </>
      )}
      <h5>Every vintage</h5>
      <div className="sky-scroll">
        <table className="metric-table small sky-table">
          <thead>
            <tr>
              <th>Vintage</th>
              <th>Score</th>
              <th>Made</th>
              <th>Price</th>
              <th>Sold / poured</th>
              <th>Unsold</th>
              <th>Library</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {[...v.vintages].reverse().map((x) => (
              <Fragment key={x.year}>
                <tr>
                  <td>
                    {x.year} <span className="muted">({year - x.year} yr)</span>
                    <br />
                    <span className="muted">{x.weather}</span>
                  </td>
                  <td>
                    <strong>{x.score}</strong>
                  </td>
                  <td>
                    {n(x.cases)} cases
                    <br />
                    <span className="muted">{n(x.cases * 12)} bottles</span>
                  </td>
                  <td>
                    {fmtMoney(x.price)}
                    {agedPrice(x, year) !== x.price && <span className="muted"> → {fmtMoney(agedPrice(x, year))}</span>}
                  </td>
                  <td>{n(x.sold)}</td>
                  <td>{n(x.left)}</td>
                  <td>{n(x.library)}</td>
                  <td>
                    <button className="link-button small" onClick={() => setOpen(open === x.year ? null : x.year)}>
                      {open === x.year ? 'Hide' : 'Where it went'}
                    </button>{' '}
                    {inStock(x) > 0 && (
                      <Btn {...props} action={{ type: 'vine_cellar', id: v.id, year: x.year, cases: Math.min(10, inStock(x)) }} title="Put cases in your own cellar to drink, gift or sell">
                        Take {Math.min(10, inStock(x))} home
                      </Btn>
                    )}
                  </td>
                </tr>
                {open === x.year && (
                  <tr>
                    <td colSpan={8}>
                      <WentList
                        went={x.went}
                        rest={[
                          ['Still unsold in the warehouse', x.left],
                          ['In the library', x.library],
                        ]}
                        total={x.cases}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">A case is 12 bottles. Unsold cases sell off slowly at half price in later years. Cases you take home land in Lifestyle › Wine & spirits.</p>
      {ready.length > 0 && (
        <Btn {...props} action={{ type: 'vine_release', id: v.id }} primary>
          Release library wine ({ready.reduce((a, x) => a + x.library, 0).toLocaleString('en-US')} cases, ~{compact(ready.reduce((a, x) => a + x.library * 12 * agedPrice(x, year) * 0.85, 0))})
        </Btn>
      )}
    </>
  )
}

/** Where the cases of a vintage or batch went, biggest first, with what's still waiting. */
export function WentList({ went, rest, total, unit = 'cases' }: { went?: Record<string, number>; rest: [string, number][]; total: number; unit?: string }) {
  const rows = [...Object.entries(went ?? {}).sort((a, b) => b[1] - a[1]), ...rest.filter((r) => r[1] > 0)]
  const known = rows.reduce((a, r) => a + r[1], 0)
  if (known < total) rows.push(['Sold before records were kept', total - known])
  return (
    <ul className="plain-list small">
      {rows.map(([k, c]) => (
        <li key={k}>
          {k}: <strong>{Math.round(c).toLocaleString('en-US')}</strong> {unit} <span className="muted">({Math.round((c / Math.max(1, total)) * 100)}%)</span>
        </li>
      ))}
    </ul>
  )
}

function Winery(props: ScreenProps & { v: Vineyard }) {
  const { game, v } = props
  const r = WINE_REGIONS[v.region]
  const pouring = clubsFor(game, v).map((c) => c.id)
  const [grape, setGrape] = useState<Grape>(r.grapes.find((g) => g !== v.grape) ?? v.grape)
  return (
    <>
      <div className="button-wrap">
        <span className="small">Winemaker</span>
        {MAKERS.map((m) => (
          <Btn key={m} {...props} action={{ type: 'vine_winemaker', id: v.id, tier: m }} disabled={v.winemaker === m} title={`+${WINEMAKERS[m].skill} points`}>
            {WINEMAKERS[m].name} ({compact(WINEMAKERS[m].salary)}/yr)
          </Btn>
        ))}
      </div>
      <div className="button-wrap">
        <label className="small">
          Wine{' '}
          <select className="select small" disabled={props.locked} value={v.style} onChange={(e) => props.run({ type: 'vine_set', id: v.id, set: { style: e.target.value as WineStyle } })}>
            {(Object.keys(STYLES) as WineStyle[]).map((x) => (
              <option key={x} value={x} title={STYLES[x].blurb}>
                {STYLES[x].name}
              </option>
            ))}
          </select>
        </label>
        <label className="small">
          Farming{' '}
          <select className="select small" disabled={props.locked} value={v.farming} onChange={(e) => props.run({ type: 'vine_set', id: v.id, set: { farming: e.target.value as Farming } })}>
            {(Object.keys(FARMING) as Farming[]).map((x) => (
              <option key={x} value={x}>
                {FARMING[x].name}
              </option>
            ))}
          </select>
        </label>
        <label className="small">
          Pricing{' '}
          <select className="select small" disabled={props.locked} value={v.pricing} onChange={(e) => props.run({ type: 'vine_set', id: v.id, set: { pricing: e.target.value as WinePricing } })}>
            {(Object.keys(PRICING) as WinePricing[]).map((x) => (
              <option key={x} value={x}>
                {PRICING[x].name}
              </option>
            ))}
          </select>
        </label>
        <label className="small">
          Hold back for the library{' '}
          <select className="select small" disabled={props.locked} value={v.library} onChange={(e) => props.run({ type: 'vine_set', id: v.id, set: { library: Number(e.target.value) } })}>
            {[0, 0.05, 0.1, 0.2].map((x) => (
              <option key={x} value={x}>
                {Math.round(x * 100)}%
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted small">
        {STYLES[v.style].blurb} Reserve and biodynamic wine scores higher; everyday wine makes far more of it. High prices sell less but build the name when the scores are there.
      </p>
      <KeepForMe
        {...props}
        note="Cases taken from each new vintage at harvest, before the library and any sales."
        levels={[{ key: 'release', label: `Each vintage (~${expectedCases(v).toLocaleString('en-US')} cases)`, keep: v.keep ?? 0, price: bottlePrice(v, expectedScore(game, v)) }]}
        keepAction={(_, n) => ({ type: 'vine_set', id: v.id, set: { keep: n } })}
      />
      <PourTable
        {...props}
        drink="wine"
        label="this wine"
        house={pouring}
        levels={(['release', 'library'] as WineLevel[]).map((k) => ({
          key: k,
          label: WINE_LEVELS[k],
          only: v.exclusive?.[k] ?? [],
          supply: Math.max(0, Math.round(expectedCases(v) * (k === 'library' ? v.library : 1 - v.library)) - (k === 'release' ? (v.keep ?? 0) : 0)),
          price: bottlePrice(v, expectedScore(game, v)),
        }))}
        houseAction={(venue, on) => ({ type: 'vine_set', id: v.id, set: { club: venue, on } })}
        exclusiveAction={(level, venue, on) => ({ type: 'vine_set', id: v.id, set: { exclusive: level as WineLevel, venue, on } })}
      />
      {(v.exclusive?.library?.length ?? 0) > 0 && !v.library && <p className="small negative">The library is exclusive, but this label holds nothing back for it. Set a library share above.</p>}
      <ul className="plain-list small">
        {UPGRADES.map((u) => {
          const d = VINE_UPGRADES[u]
          const job = v.building.find((b) => b.kind === u)
          const why = upgradeProblem(game, v, u)
          return (
            <li key={u} className="loan-row">
              <span>
                <strong>{d.name}</strong> · {d.blurb}
              </span>
              {hasUpgrade(v, u) ? (
                <span className="positive">Built</span>
              ) : job ? (
                <span className="muted">Ready in {job.yearsLeft} yr</span>
              ) : (
                <Btn {...props} action={{ type: 'vine_build', id: v.id, upgrade: u }} disabled={!!why} title={why ?? undefined}>
                  Build ({compact(upgradeCost(v, u))})
                </Btn>
              )}
            </li>
          )
        })}
      </ul>
      {r.grapes.length > 1 && (
        <div className="button-wrap">
          <select className="select small" value={grape} onChange={(e) => setGrape(e.target.value as Grape)}>
            {r.grapes
              .filter((g) => g !== v.grape)
              .map((g) => (
                <option key={g} value={g}>
                  {GRAPES[g].name}
                </option>
              ))}
          </select>
          <Btn {...props} action={{ type: 'vine_replant', id: v.id, grape }} disabled={grape === v.grape || game.money < replantCost(v)}>
            Replant ({compact(replantCost(v))}, no crop for 3 years)
          </Btn>
        </div>
      )}
    </>
  )
}

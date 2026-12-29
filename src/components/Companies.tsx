import { useState } from 'react'
import { LUXURY, fullName } from '../game/luxury'
import { isPartnership, type Firm } from '../game/companies'
import { SECTOR_LABELS } from '../game/stocks'
import type { Sector } from '../game/types'
import { fmtMoney } from '../game/util'
import {
  MOVES,
  TIER_PERKS,
  TRAIT_LABEL,
  agmProblem,
  allCompanies,
  allocationTargets,
  ageOf,
  closenessOf,
  companyNews,
  companyOf,
  companyValue,
  eventCost,
  eventProblem,
  execWorth,
  knownOf,
  knownPeople,
  leadership,
  meetOdds,
  meetProblem,
  moveProblem,
  ownedBusiness,
  phaseOf,
  recentProducts,
  relOf,
  relParts,
  execTitle,
  stockFor,
  tierLabel,
  titleOf,
  whereIs,
  yearOf,
  type CompanyInfo,
  type Exec,
  type ExecMove,
} from '../game/world'
import { compact, fmtPrice, type ScreenProps } from './format'
import type { PanelProps } from './Panels'
import { Bar, Btn } from './ui'

type Group = 'all' | Exclude<Sector, 'index' | 'crypto'>
const GROUP_LABEL: Record<Group, string> = {
  all: 'All companies',
  auto: 'Cars',
  luxury: 'Luxury, watches & jewelry',
  aerospace: 'Aerospace & defense',
  leisure: 'Travel, hotels, casinos & boats',
  food: 'Food & drink',
  tech: 'Tech',
  finance: 'Banks, funds & finance',
  services: 'Accounting & law firms',
  health: 'Health',
  retail: 'Retail',
  energy: 'Energy',
  utilities: 'Utilities',
  industrial: 'Industrial & mining',
  transport: 'Airlines, rail & shipping',
  media: 'Media & entertainment',
  telecom: 'Telecom',
  realty: 'Real estate',
}
const groupOf = (sector: Sector): Group => (sector === 'index' || sector === 'crypto' ? 'all' : sector)

const FIRM_KIND: Record<Firm, string> = {
  pe: 'Private equity firm',
  hedge: 'Hedge fund',
  asset: 'Asset manager',
  accounting: 'Accounting partnership',
  law: 'Law firm partnership',
}

/** How a firm is put together, in a sentence. */
function structureOf(c: CompanyInfo): string | null {
  if (!c.firm) return null
  if (isPartnership(c))
    return `${FIRM_KIND[c.firm]}: owned by its ${(c.partners ?? 0).toLocaleString('en-US')} or so partners, who elect a ${c.firm === 'law' ? 'chair and managing partner' : 'global chair and CEO'} and split the profits. No outside shareholders.`
  return `${FIRM_KIND[c.firm]}${c.aum ? ` managing about ${compact(c.aum * 1e9)}` : ''}${c.ticker ? (c.family ? ', listed, with its founders still in control.' : ', listed.') : '.'}`
}

/** The People > Companies tab. */
export function CompaniesPanel(props: PanelProps) {
  const { game } = props
  const [open, setOpen] = useState<string | null>(null)
  if (game.character.age < 16) return <p className="muted">Companies don't take meetings with kids. Come back at 16.</p>
  if (open && companyOf(game, open)) return <CompanyView {...props} companyId={open} onBack={() => setOpen(null)} onOpen={setOpen} />
  return <CompanyDirectory {...props} onOpen={setOpen} />
}

export function CompanyDirectory(props: ScreenProps & { onOpen: (id: string) => void }) {
  const { game, onOpen } = props
  const [group, setGroup] = useState<Group>('all')
  const [query, setQuery] = useState('')
  const [mine, setMine] = useState(false)
  const q = query.trim().toLowerCase()
  const rows = allCompanies(game)
    .map((c) => ({ c, rel: relOf(game, c.id), value: companyValue(game, c) }))
    .filter(({ c }) => group === 'all' || groupOf(c.sector) === group)
    .filter(({ c }) => !q || c.name.toLowerCase().includes(q) || c.makes.some((m) => m.toLowerCase().includes(q)) || c.ticker?.toLowerCase() === q)
    .filter(({ c, rel }) => !mine || rel > 0 || leadership(game, c).some((e) => knownOf(game, e.id)))
    .sort((a, b) => b.rel - a.rel || b.value - a.value)
  const people = knownPeople(game)
  return (
    <div className="companies">
      <div className="info-card">
        <h4>Who you know in industry</h4>
        {!people.length && <p className="muted small">Nobody yet. Ask for a meeting, go to a shareholder meeting, or buy something and get invited to a client event.</p>}
        {people.length > 0 && (
          <ul className="small plain-list">
            {people.slice(0, 8).map((e) => {
              const w = whereIs(game, e.id)
              return (
                <li key={e.id}>
                  <button className="link-button" onClick={() => onOpen(w.kind === 'here' ? w.companyId : e.companyId)}>
                    {e.name}
                  </button>{' '}
                  <span className="muted">
                    · {titleOf(game, e.id)} · closeness {closenessOf(game, e.id)}
                  </span>
                  {knownOf(game, e.id)?.contactId && <span className="chip">In your network</span>}
                </li>
              )
            })}
            {people.length > 8 && <li className="muted">and {people.length - 8} more</li>}
          </ul>
        )}
      </div>
      <div className="company-filters">
        <select className="select small" value={group} onChange={(e) => setGroup(e.target.value as Group)}>
          {Object.entries(GROUP_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <input className="small" placeholder="Search a company or brand" value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className="small">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Only ones I have ties to
        </label>
      </div>
      <div className="table-wrap">
        <table className="stock-table">
          <thead>
            <tr>
              <th>Company</th>
              <th>Brands</th>
              <th className="num">Value</th>
              <th>Relationship</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ c, rel, value }) => {
              const st = stockFor(game, c)
              return (
                <tr key={c.id}>
                  <td>
                    <button className="link-button" onClick={() => onOpen(c.id)}>
                      <strong>{c.short}</strong>
                    </button>
                    <div className="muted small">
                      {SECTOR_LABELS[c.sector]} · {st ? `${st.ticker} ${fmtPrice(st.price)}` : isPartnership(c) ? 'Partnership' : 'Private'}
                    </div>
                  </td>
                  <td className="small">
                    {c.makes.length ? (
                      c.makes.slice(0, 4).join(', ') + (c.makes.length > 4 ? ` +${c.makes.length - 4}` : '')
                    ) : c.firm ? (
                      <span className="muted">{FIRM_KIND[c.firm]}</span>
                    ) : (
                      <span className="muted">-</span>
                    )}
                  </td>
                  <td className="num small">{compact(value)}</td>
                  <td className="small">
                    {rel}/100 · {tierLabel(rel)}
                    <Bar value={rel} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function CompanyView(props: ScreenProps & { companyId: string; onBack: () => void; onOpen?: (id: string) => void }) {
  const { game, companyId, onBack } = props
  const c = companyOf(game, companyId)
  if (!c) return null
  const rel = relOf(game, c.id)
  const st = stockFor(game, c)
  const owned = ownedBusiness(game, c)
  const team = leadership(game, c)
  const year = yearOf(game)
  const launches = recentProducts(game, 10).filter((p) => p.companyId === c.id)
  const news = companyNews(game, c.id)
  const meetWhy = meetProblem(game, c.id)
  const agmWhy = agmProblem(game, c.id)
  const eventWhy = eventProblem(game, c.id)
  const held = st ? (game.stocks.holdings[st.ticker] ?? 0) : 0
  return (
    <div className="company-view">
      <button className="link-button" onClick={onBack}>
        ← All companies
      </button>
      <h3>
        {c.name} <span className="muted small">{st ? `${st.ticker} · ${fmtPrice(st.price)}` : isPartnership(c) ? 'Partnership' : 'Private'}</span>
      </h3>
      <p className="small">
        {c.blurb}{' '}
        <span className="muted">
          Based in {c.hq} since {c.founded}. {isPartnership(c) ? `Brings in about ${compact(companyValue(game, c))} a year.` : `Worth about ${compact(companyValue(game, c))}.`}
        </span>
        {!st && c.owner && !isPartnership(c) && <span className="muted"> Owned by {c.owner}.</span>}
        {structureOf(c) && <span className="muted"> {structureOf(c)}</span>}
      </p>
      {c.makes.length > 0 && (
        <p className="chips">
          {c.makes.map((m) => (
            <span key={m} className="chip">
              {m}
            </span>
          ))}
        </p>
      )}
      {st && held > 0 && (
        <p className="status small">
          You own {held.toLocaleString('en-US')} shares ({compact(held * st.price)}){st.shares ? `, ${((held / st.shares) * 100).toFixed(held / st.shares >= 0.01 ? 1 : 3)}% of the company` : ''}.
        </p>
      )}
      <div className="panel-grid">
        <div className="info-card">
          <h4>Your relationship</h4>
          <p className="small">
            <strong>{rel}</strong>/100 · {owned ? 'You control it' : tierLabel(rel)}
          </p>
          <Bar value={rel} />
          {relParts(game, c.id).length ? (
            <ul className="small plain-list">
              {relParts(game, c.id).map((p) => (
                <li key={p.label}>
                  {p.label}: <span className={p.points < 0 ? 'negative' : ''}>{p.points > 0 ? `+${p.points}` : p.points}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">They don't know you yet.</p>
          )}
          {c.makes.length > 0 && (
            <ul className="small plain-list">
              {TIER_PERKS.map((t) => (
                <li key={t.label} className={rel >= t.min ? '' : 'muted'}>
                  {rel >= t.min ? '✓' : '○'} <strong>{t.label}</strong> ({t.min}+): {t.perks.join('; ')}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="info-card">
          <h4>Get to know them</h4>
          <div className="button-wrap">
            <Btn {...props} action={{ type: 'co_meet', companyId: c.id }} disabled={!!meetWhy} title={meetWhy ?? undefined} primary>
              Ask for a meeting ({Math.round(meetOdds(game, c.id) * 100)}%)
            </Btn>
          </div>
          <p className="muted small">Who agrees to see you depends on your relationship: sales first, the CEO once you're a VIP or a big shareholder.</p>
          {st && (
            <div className="button-wrap">
              <Btn {...props} action={{ type: 'co_agm', companyId: c.id }} disabled={!!agmWhy} title={agmWhy ?? undefined}>
                Go to the annual meeting
              </Btn>
              <span className="muted small">{agmWhy ?? 'Shake hands with the CEO and CFO.'}</span>
            </div>
          )}
          {c.makes.length > 0 && (
            <div className="button-wrap">
              <Btn {...props} action={{ type: 'co_event', companyId: c.id }} disabled={!!eventWhy || game.money < eventCost(game)} title={eventWhy ?? undefined}>
                Client event ({compact(eventCost(game))})
              </Btn>
              <span className="muted small">{eventWhy ?? 'Meet their design and sales heads.'}</span>
            </div>
          )}
        </div>
      </div>
      <h4>Leadership</h4>
      <ul className="lux-grid">
        {team.map((e) => (
          <ExecCard key={e.id} {...props} c={c} e={e} />
        ))}
      </ul>
      {launches.length > 0 && (
        <>
          <h4>New and upcoming</h4>
          <ul className="small plain-list">
            {launches.map((p) => {
              const phase = phaseOf(p, year)
              return (
                <li key={p.kind}>
                  <strong>{fullName(p.def)}</strong> · {fmtMoney(p.def.price)}
                  {p.units ? ` · ${p.units} made` : ''} ·{' '}
                  {phase === 'coming' ? (
                    <span className="chip new">Coming at age {game.character.age + p.release - year}</span>
                  ) : phase === 'on_sale' ? (
                    <span className={p.verdict === 'hit' ? 'positive' : p.verdict === 'flop' ? 'negative' : ''}>
                      On sale · {p.verdict === 'hit' ? 'a hit' : p.verdict === 'flop' ? 'a flop' : 'solid reviews'}
                    </span>
                  ) : (
                    <span className="muted">No longer made</span>
                  )}
                  {game.world?.access.includes(p.kind) && <span className="chip">Promised to you</span>}
                  <div className="muted">{p.def.specs}</div>
                </li>
              )
            })}
          </ul>
          <p className="muted small">New models show up in the Lifestyle showroom under the brand.</p>
        </>
      )}
      {news.length > 0 && (
        <>
          <h4>In the news</h4>
          <ul className="small plain-list">
            {news.slice(0, 10).map((n, i) => (
              <li key={i} className={n.tone === 'good' ? 'positive' : n.tone === 'bad' ? 'negative' : ''}>
                <span className="muted">{n.year}:</span> {n.text}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

const MOVE_ORDER: ExecMove[] = ['lunch', 'dinner', 'outing', 'network', 'outlook', 'allocation', 'pitch']

function ExecCard(props: ScreenProps & { c: CompanyInfo; e: Exec }) {
  const { game, c, e } = props
  const k = knownOf(game, e.id)
  const close = closenessOf(game, e.id)
  const [item, setItem] = useState('')
  const targets = k && c.makes.length ? allocationTargets(game, c.id) : []
  return (
    <li className={`re-card${k ? ' owned' : ''}`}>
      <span className="make">{execTitle(game, c, e)}</span>
      <h4>{e.name}</h4>
      <p className="muted small">
        {ageOf(game, e)} · since {e.since} · worth about {compact(execWorth(game, e))}
      </p>
      {k ? (
        <>
          <p className="small">
            {TRAIT_LABEL[e.trait]} · closeness {close}
            {k.contactId && <span className="chip">In your network</span>}
          </p>
          <Bar value={close} />
          <div className="button-wrap">
            {MOVE_ORDER.filter((m) => m !== 'allocation').map((m) => {
              const why = moveProblem(game, e.id, m)
              if (why && (m === 'outlook' || m === 'pitch') && !/closeness/.test(why)) return null
              if (m === 'network' && why === 'Already in your network') return null
              return (
                <Btn key={m} {...props} action={{ type: 'exec_act', personId: e.id, move: m }} disabled={!!why} title={why ?? MOVES[m].blurb}>
                  {MOVES[m].label}
                </Btn>
              )
            })}
          </div>
          {targets.length > 0 && (
            <div className="button-wrap">
              <select className="select small" value={item} onChange={(ev) => setItem(ev.target.value)}>
                <option value="">Ask for an allocation…</option>
                {targets.map((kind) => (
                  <option key={kind} value={kind}>
                    {fullName(LUXURY[kind])} · {compact(LUXURY[kind].price)}
                  </option>
                ))}
              </select>
              {item && (
                <Btn
                  {...props}
                  action={{ type: 'exec_act', personId: e.id, move: 'allocation', item }}
                  disabled={!!moveProblem(game, e.id, 'allocation', item)}
                  title={moveProblem(game, e.id, 'allocation', item) ?? MOVES.allocation.blurb}
                >
                  Ask
                </Btn>
              )}
            </div>
          )}
        </>
      ) : (
        <p className="muted small">You haven't met.</p>
      )}
    </li>
  )
}

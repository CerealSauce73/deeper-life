import { useState } from 'react'
import { LEADER_KEYS, STATS, franchiseLeaders, lineText, statKeys, statText, type Line } from '../game/leaguestats'
import { MODE_TEXT, PREF_TEXT, checkDeal, faInfo, modeOf, offerOdds, partnerNames, partnerOf, pickKey, pickText, type Offer } from '../game/trades'
import { SPORT_RULES, rosterFull, type Player, type Target } from '../game/frontoffice'
import type { Sport, Team } from '../game/sports'
import type { LeagueKey } from '../game/sportsworld'
import { compact, type ScreenProps } from './format'
import { MoneyInput } from './AmountPick'
import { careerOf } from '../game/proleague'
import { Btn } from './ui'

const careerText = (sport: Sport, pos: string, c: Line | undefined) => {
  if (!c?.gp) return ''
  return `Career: ${c.seasons ?? 1} season${(c.seasons ?? 1) === 1 ? '' : 's'}, ${c.gp} games · ${lineText(sport, pos, c)}`
}

/** A player's last season and career, for roster tables. */
export function PlayerLine({ sport, p }: { sport: Sport; p: Player }) {
  const last = p.stats?.[p.stats.length - 1]
  return (
    <span className="small" title={[careerText(sport, p.pos, p.career), ...(p.awards ?? [])].filter(Boolean).join('\n')}>
      {last ? (
        <>
          <span className="muted">{last.gp} gp ·</span> {lineText(sport, p.pos, last.line)}
        </>
      ) : (
        <span className="muted">no games yet</span>
      )}
      {p.awards?.length ? <span title={p.awards.join('\n')}> 🏅{p.awards.length}</span> : null}
    </span>
  )
}

export const contractMarks = (p: Player) =>
  [p.ntc ? '🔒 no-trade' : '', p.opt === 'player' ? 'player option' : p.opt === 'team' ? 'team option' : '', p.guar !== undefined ? `${Math.round(p.guar * 100)}% guaranteed` : ''].filter(Boolean).join(' · ')

/** Everything since you took over: seasons, the franchise record book, career leaders, awards and trades. */
export function Franchise({ t }: { t: Team }) {
  const fo = t.fo
  const book = fo?.book
  if (!fo || !book) return <p className="muted small">The franchise book starts filling after your first season running the team.</p>
  const best = [...book.seasons].sort((a, b) => b.w / Math.max(1, b.w + b.l) - a.w / Math.max(1, a.w + a.l))[0]
  const titles = book.seasons.filter((x) => x.champ).length
  const soccer = t.sport === 'soccer'
  return (
    <details className="sky-planner">
      <summary>
        <strong>Franchise history and records</strong> · {book.seasons.length} season{book.seasons.length === 1 ? '' : 's'} under you · {titles} title{titles === 1 ? '' : 's'}
        {best ? ` · best ${soccer ? `finish ${ordinal(best.place)}` : `${best.w}-${best.l}`} (${best.year})` : ''}
      </summary>
      <h5>Seasons</h5>
      <table className="metric-table small">
        <thead>
          <tr>
            <th>Year</th>
            <th>{soccer ? 'Finish' : 'Record'}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {[...book.seasons]
            .reverse()
            .map((x) => (
              <tr key={x.year}>
                <td>{x.year}</td>
                <td>{soccer ? ordinal(x.place) : `${x.w}-${x.l}`}</td>
                <td className="muted">{x.champ ? '🏆 Champions' : x.playoffs ? 'Playoffs' : ''}</td>
              </tr>
            ))}
        </tbody>
      </table>
      <h5>Franchise single-season records (since you took over)</h5>
      <ul className="small plain-list">
        {Object.entries(book.bests)
          .filter(([k]) => STATS[k] && k !== 'int' && k !== 'l' && k !== 'fga')
          .map(([k, b]) => (
            <li key={k}>
              {STATS[k].label}: <strong>{statText(k, b.value)}</strong> · {b.name}, {b.year}
            </li>
          ))}
      </ul>
      <h5>Career leaders with the team</h5>
      <div className="small">
        {LEADER_KEYS[t.sport].map((k) => {
          const top = franchiseLeaders(book, k, 3)
          if (!top.length) return null
          return (
            <p key={k}>
              <strong>{STATS[k].label}:</strong> {top.map((c) => `${c.name} ${statText(k, c.line[k])}`).join(' · ')}
            </p>
          )
        })}
      </div>
      {book.awards.length > 0 && (
        <>
          <h5>League awards won by your players and staff</h5>
          <ul className="small plain-list">
            {[...book.awards].reverse().map((a, i) => (
              <li key={i}>
                {a.year} · {a.award}: {a.name}
              </li>
            ))}
          </ul>
        </>
      )}
      {fo.trades?.length ? (
        <>
          <h5>Trades</h5>
          <ul className="small plain-list">
            {fo.trades.map((x, i) => (
              <li key={i}>
                {x.year} with the {x.partner}: got {x.got.join(', ')} · gave {x.gave.join(', ')}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </details>
  )
}

/** Build a trade with any team in the league: pick their players and picks, then what you send back. */
export function TradeMachine(props: ScreenProps & { t: Team }) {
  const { game, t } = props
  const fo = t.fo!
  const names = partnerNames(t)
  const [partner, setPartner] = useState(names[0])
  const [get, setGet] = useState<string[]>([])
  const [give, setGive] = useState<string[]>([])
  if (!SPORT_RULES[t.sport].draft || !names.length) return null
  const them = partnerOf(game, t, partner)
  const check = checkDeal(game, t, partner, get, give)
  const toggle = (list: string[], set: (x: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id])
  const row = (p: Target | Player, list: string[], set: (x: string[]) => void) => (
    <li key={p.id}>
      <label className="check small">
        <input type="checkbox" checked={list.includes(p.id)} onChange={() => toggle(list, set, p.id)} /> <strong>{p.name}</strong> {p.pos} · {p.age} · {p.rating} · {compact(p.salary)} × {p.years}
        {p.ntc ? ' 🔒' : ''}
      </label>{' '}
      <PlayerLine sport={t.sport} p={p} />
    </li>
  )
  return (
    <details className="sky-planner">
      <summary>
        <strong>Trade machine</strong> · deal with any team in the league
      </summary>
      <div className="button-wrap">
        <select
          className="select small"
          value={partner}
          onChange={(e) => {
            setPartner(e.target.value)
            setGet([])
          }}
        >
          {names.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <span className="muted small">{MODE_TEXT[modeOf(game, partner)]}</span>
      </div>
      <div className="two-col">
        <div>
          <h5>You get from the {partner}</h5>
          <ul className="small plain-list">{them.players.map((p) => row(p, get, setGet))}</ul>
          <ul className="small plain-list">
            {them.picks.map((p) => (
              <li key={pickKey(p)}>
                <label className="check small">
                  <input type="checkbox" checked={get.includes(pickKey(p))} onChange={() => toggle(get, setGet, pickKey(p))} /> {pickText(p)} pick
                </label>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h5>You send</h5>
          <ul className="small plain-list">{[...fo.players].sort((a, b) => b.rating - a.rating).map((p) => row(p, give, setGive))}</ul>
          <ul className="small plain-list">
            {fo.picks.map((p) => (
              <li key={pickKey(p)}>
                <label className="check small">
                  <input type="checkbox" checked={give.includes(pickKey(p))} onChange={() => toggle(give, setGive, pickKey(p))} /> {pickText(p, t.name)} pick
                </label>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className={`small ${check.verdict === 'accept' ? 'positive' : check.verdict === 'counter' ? '' : 'negative'}`}>
        {check.text}
        {check.verdict !== 'illegal' && (
          <span className="muted">
            {' '}
            · salary in {compact(check.salaryIn)}, out {compact(check.salaryOut)} · value to them {check.get} vs {check.give} needed
          </span>
        )}
      </p>
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'fo_deal', teamId: t.id, partner, get, give }} disabled={check.verdict !== 'accept'} primary>
          Propose the trade
        </Btn>
        {check.counter && (
          <button className="btn small" onClick={() => setGive([...give, check.counter!.id])}>
            Add {check.counter.label}
          </button>
        )}
      </div>
      {check.ntc.length > 0 && <p className="muted small">No-trade clauses: {check.ntc.join(', ')} can still say no.</p>}
    </details>
  )
}

/** Negotiate with a free agent: money, years, guarantees, options and a no-trade clause, against other teams' offers. */
export function FaNegotiate(props: ScreenProps & { t: Team; p: Target }) {
  const { game, t, p } = props
  const fo = t.fo!
  const info = faInfo(game, t, p)
  const [o, setO] = useState<Offer>({ salary: p.salary, years: info.want, guar: 0.6, opt: 'none', ntc: false })
  const { odds, best } = offerOdds(game, t, p, o)
  const share = t.stake ?? 1
  return (
    <details>
      <summary className="small">
        Negotiate · {PREF_TEXT[info.pref]} · {best ? `best offer so far: ${best.team}, ${compact(best.salary)} × ${best.years}` : 'no other offers'}
      </summary>
      <div className="button-wrap">
        <span className="small">Salary</span>
        <MoneyInput value={o.salary} onChange={(n) => setO({ ...o, salary: n })} />
        <select className="select small" value={o.years} onChange={(e) => setO({ ...o, years: Number(e.target.value) })}>
          {[1, 2, 3, 4, 5].map((y) => (
            <option key={y} value={y}>
              {y} year{y === 1 ? '' : 's'}
            </option>
          ))}
        </select>
        <select className="select small" value={o.guar} onChange={(e) => setO({ ...o, guar: Number(e.target.value) })}>
          {[0.5, 0.6, 0.75, 0.9, 1].map((g) => (
            <option key={g} value={g}>
              {Math.round(g * 100)}% guaranteed
            </option>
          ))}
        </select>
        <select className="select small" value={o.opt} onChange={(e) => setO({ ...o, opt: e.target.value as Offer['opt'] })}>
          <option value="none">No option</option>
          <option value="player">Player option, last year</option>
          <option value="team">Team option, last year</option>
        </select>
        <label className="check small">
          <input type="checkbox" checked={o.ntc} onChange={(e) => setO({ ...o, ntc: e.target.checked })} /> No-trade clause
        </label>
      </div>
      <p className="small">
        Chance he signs: <strong>{Math.round(odds * 100)}%</strong> · {compact(o.salary * o.years)} total, {compact(o.salary * o.years * o.guar)} guaranteed. He wants about {info.want} years.
        {info.rivals.length > 1 ? ` Other bids: ${info.rivals.map((r) => `${r.team} ${compact(r.salary)} × ${r.years}`).join(', ')}.` : ''}
      </p>
      <Btn {...props} action={{ type: 'fo_offer', teamId: t.id, playerId: p.id, offer: o }} disabled={rosterFull(t, fo) || game.money < (p.fee ?? 0) * share} primary>
        Make this offer
      </Btn>
    </details>
  )
}

/** League awards, the record book and the league's star players. */
export function LeagueBookView({ game, k }: ScreenProps & { k: LeagueKey }) {
  const book = game.sportsWorld?.books?.[k]
  const [view, setView] = useState<'awards' | 'records' | 'stars'>('awards')
  if (!book) return null
  const sport: Sport = k.startsWith('soccer') ? 'soccer' : (k as Sport)
  const L = game.sportsWorld?.pro?.[sport]
  const careerTip = (st: (typeof book.stars)[number]) => {
    const lp = L?.players.find((p) => p.name === st.name && p.team === st.team)
    const c = lp && L ? careerOf(L, lp) : st.career
    return c.gp ? `Since the game began: ${c.seasons} seasons, ${c.gp} games · ${lineText(sport, st.pos, c)}` : ''
  }
  const years = [...new Set(book.awards.map((a) => a.year))].sort((a, b) => b - a)
  const latest = years[0]
  return (
    <>
      <nav className="tabs sub-tabs">
        {(['awards', 'records', 'stars'] as const).map((v) => (
          <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>
            {v === 'awards' ? 'Awards' : v === 'records' ? 'Record book' : 'Star players'}
          </button>
        ))}
      </nav>
      {view === 'awards' && (
        <>
          <ul className="small plain-list">
            {book.awards
              .filter((a) => a.year === latest)
              .map((a) => (
                <li key={a.award} className={a.yours ? 'positive' : ''}>
                  <strong>{a.award}</strong>: {a.name} ({a.team}){a.detail ? <span className="muted"> · {a.detail}</span> : null}
                </li>
              ))}
          </ul>
          {years.length > 1 && (
            <details>
              <summary className="small">Past winners</summary>
              <div style={{ overflowX: 'auto' }}>
              <table className="metric-table small">
                <thead>
                  <tr>
                    <th>Award</th>
                    {years.slice(1).map((y) => (
                      <th key={y}>{y}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...new Set(book.awards.map((a) => a.award))].map((name) => (
                    <tr key={name}>
                      <td>{name}</td>
                      {years.slice(1).map((y) => {
                        const a = book.awards.find((x) => x.year === y && x.award === name)
                        return (
                          <td key={y} className={a?.yours ? 'positive' : ''} title={a ? `${a.team}${a.detail ? ` · ${a.detail}` : ''}` : ''}>
                            {a?.name ?? '—'}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </details>
          )}
        </>
      )}
      {view === 'records' && (
        <>
          {book.broken?.length ? <p className="small positive">This year: {book.broken.join('. ')}.</p> : null}
          <table className="metric-table small">
            <thead>
              <tr>
                <th>Single-season record</th>
                <th>Mark</th>
                <th>Holder</th>
                <th>Season</th>
              </tr>
            </thead>
            <tbody>
              {book.team && (
                <tr className={book.team.yours ? 'active' : ''}>
                  <td>{sport === 'soccer' ? 'Most points (team)' : 'Most wins (team)'}</td>
                  <td>{sport === 'soccer' ? book.team.pts : `${book.team.w}-${book.team.l}`}</td>
                  <td>{book.team.team}</td>
                  <td>{book.team.when}</td>
                </tr>
              )}
              {Object.entries(book.records).map(([key, r]) => (
                <tr key={key} className={r.yours ? 'active' : ''}>
                  <td>{STATS[key]?.label ?? key}</td>
                  <td>{statText(key, r.value)}</td>
                  <td>
                    {r.name} <span className="muted">{r.team}</span>
                  </td>
                  <td>{r.when}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {view === 'stars' && (
        <table className="metric-table small">
          <thead>
            <tr>
              <th>Player</th>
              <th>Team</th>
              <th>Age</th>
              <th>Rating</th>
              <th>Last season</th>
              <th>Awards</th>
            </tr>
          </thead>
          <tbody>
            {[...book.stars]
              .sort((a, b) => b.rating - a.rating)
              .map((st) => (
                <tr key={st.name}>
                  <td title={careerTip(st)}>
                    {st.name} <span className="muted">{st.pos}</span>
                  </td>
                  <td>{st.team}</td>
                  <td>{(game.sportsWorld?.year ?? 0) - st.born}</td>
                  <td>{st.rating}</td>
                  <td>{st.last ? lineText(sport, st.pos, st.last.line) : '—'}</td>
                  <td title={st.awards.join('\n')}>{st.awards.length || ''}</td>
                </tr>
              ))}
          </tbody>
        </table>
      )}
    </>
  )
}

const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`

export { statKeys }

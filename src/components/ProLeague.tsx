import { useMemo, useState } from 'react'
import { lineText, STATS, statText } from '../game/leaguestats'
import { careerOf, hofName, rateOf, seasonLine, seasonsOf, teamAt, type LP, type ProLeague } from '../game/proleague'
import type { Sport } from '../game/sports'
import type { LeagueKey } from '../game/sportsworld'
import { compact, type ScreenProps } from './format'

type View = 'rosters' | 'fa' | 'leaders' | 'draft' | 'moves' | 'hof' | 'find'
const VIEWS: [View, string][] = [
  ['rosters', 'Rosters'],
  ['fa', 'Free agents'],
  ['leaders', 'Leaders'],
  ['draft', 'Draft'],
  ['moves', 'Moves'],
  ['hof', 'Hall of Fame'],
  ['find', 'Find a player'],
]

const sportOf = (k: LeagueKey): Sport => (k.startsWith('soccer') ? 'soccer' : (k as Sport))
const draftText = (dr?: string) => (dr ? dr.replace(' round ', ', round ').replace(', pick ', ', pick ') : '')
const trend = (p: LP, year: number) => {
  const now = rateOf(p, year)
  const next = rateOf(p, year + 1)
  return next >= now + 2 ? '↑' : next <= now - 2 ? '↓' : '→'
}

/** Every player in the league: rosters, free agents, leaders, the draft, moves and the Hall of Fame. */
export function ProLeagueView({ game, k }: ScreenProps & { k: LeagueKey }) {
  const w = game.sportsWorld
  const sport = sportOf(k)
  const L = w?.pro?.[sport]
  const [view, setView] = useState<View>('rosters')
  if (!w || !L) return null
  const table = w.leagues[k]?.table ?? []
  const names = table.map((r) => r.name)
  return (
    <section>
      <h4>Players</h4>
      <p className="muted small">
        Every roster spot in the league, followed year to year: players develop, peak and decline, sign and get traded, retire, and the best go into the {hofName(sport)}.
      </p>
      <nav className="tabs sub-tabs">
        {VIEWS.filter(([v]) => v !== 'draft' || sport !== 'soccer').map(([v, label]) => (
          <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>
            {label}
          </button>
        ))}
      </nav>
      {view === 'rosters' && <Rosters game={game} L={L} names={names} sport={sport} />}
      {view === 'fa' && <FreeAgents L={L} sport={sport} />}
      {view === 'leaders' && <Leaders L={L} sport={sport} div={k.startsWith('soccer') ? Number(k.slice(6)) : 1} />}
      {view === 'draft' && <Drafts L={L} />}
      {view === 'moves' && <Moves L={L} />}
      {view === 'hof' && <Hof L={L} sport={sport} />}
      {view === 'find' && <Find L={L} sport={sport} />}
    </section>
  )
}

function Rosters({ game, L, names, sport }: { game: ScreenProps['game']; L: ProLeague; names: string[]; sport: Sport }) {
  const mine = (game.sports?.teams ?? []).find((t) => t.sport === sport && names.includes(t.name))
  const [team, setTeam] = useState(mine?.name ?? names[0] ?? '')
  const year = L.year
  const own = (game.sports?.teams ?? []).find((t) => t.name === team && t.fo)
  const roster = useMemo(
    () =>
      L.players
        .filter((p) => p.team === team)
        .map((p) => ({ p, r: rateOf(p, year) }))
        .sort((a, b) => b.r - a.r),
    [L, team, year],
  )
  const payroll = roster.reduce((a, x) => a + x.p.sal, 0)
  return (
    <>
      <label className="small">
        Team{' '}
        <select value={team} onChange={(e) => setTeam(e.target.value)}>
          {names.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      {own ? (
        <p className="small">You run the {team}: your roster is on the team's Front office tab.</p>
      ) : (
        <>
          <p className="muted small">
            {roster.length} players · payroll {compact(payroll)} · ↑ still improving, → at his peak, ↓ past it. Click a player for every season.
          </p>
          <PlayerTable L={L} sport={sport} rows={roster.map((x) => x.p)} />
        </>
      )}
    </>
  )
}

function PlayerTable({ L, sport, rows, showTeam }: { L: ProLeague; sport: Sport; rows: LP[]; showTeam?: boolean }) {
  const [open, setOpen] = useState<string | null>(null)
  const year = L.year
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="metric-table small">
        <thead>
          <tr>
            <th>Player</th>
            {showTeam && <th>Team</th>}
            <th>Age</th>
            <th>Rating</th>
            <th>Contract</th>
            <th>{year} season</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => {
            const last = seasonLine(L, p, year)
            const retired = p.ret !== undefined
            return [
              <tr key={p.id} onClick={() => setOpen(open === p.id ? null : p.id)} style={{ cursor: 'pointer' }} className={open === p.id ? 'active' : ''}>
                <td>
                  {p.name} <span className="muted">{p.pos}</span>
                  {p.real ? <span title="A real player"> ★</span> : null}
                  {p.aw?.length ? <span className="muted" title={p.aw.join('\n')}> 🏆{p.aw.length}</span> : null}
                </td>
                {showTeam && <td>{retired ? `Retired ${p.ret}` : p.team || 'Free agent'}</td>}
                <td>{(retired ? p.ret! : year) - p.born}</td>
                <td>
                  {retired ? '—' : `${rateOf(p, year)} ${trend(p, year)}`}
                </td>
                <td>{retired || !p.team ? '—' : `${compact(p.sal)}/yr thru ${p.until}${p.ntc ? ' · NTC' : ''}`}</td>
                <td>{last ? lineText(sport, p.pos, last.line) : '—'}</td>
              </tr>,
              open === p.id ? (
                <tr key={`${p.id}-x`}>
                  <td colSpan={showTeam ? 6 : 5}>
                    <PlayerCard L={L} sport={sport} p={p} />
                  </td>
                </tr>
              ) : null,
            ]
          })}
        </tbody>
      </table>
    </div>
  )
}

function PlayerCard({ L, sport, p }: { L: ProLeague; sport: Sport; p: LP }) {
  const seasons = seasonsOf(L, p)
  const career = careerOf(L, p)
  const year = L.year
  return (
    <div className="small">
      <p>
        Born {p.born}
        {p.from ? ` · from ${p.from}` : ''}
        {p.dr ? ` · drafted ${draftText(p.dr)}` : p.real ? ' · a real player, followed from the year the game began' : ''}
        {p.ret === undefined && p.team ? ` · ${p.team} since ${p.st.filter(([, t]) => t === p.team).slice(-1)[0]?.[0] ?? year}` : ''}
      </p>
      {p.aw?.length ? <p>Awards: {p.aw.join(', ')}</p> : null}
      {seasons.length ? (
        <table className="metric-table small">
          <thead>
            <tr>
              <th>Season</th>
              <th>Team</th>
              <th>Games</th>
              <th>Line</th>
            </tr>
          </thead>
          <tbody>
            {seasons.map((l) => (
              <tr key={l.year}>
                <td>{l.year}</td>
                <td>{l.team}</td>
                <td>{l.gp}</td>
                <td>
                  {lineText(sport, p.pos, l.line)}
                  {(p.aw ?? []).filter((a) => a.startsWith(`${l.year} `)).map((a) => ` · ${a.slice(5)}`)}
                </td>
              </tr>
            ))}
            {career.gp ? (
              <tr>
                <td>
                  <strong>Career</strong>
                </td>
                <td>{career.seasons} seasons</td>
                <td>{career.gp}</td>
                <td>{lineText(sport, p.pos, career)}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      ) : (
        <p className="muted">No seasons yet{teamAt(p, year + 1) ? `: he starts with the ${teamAt(p, year + 1)} next season` : ''}.</p>
      )}
    </div>
  )
}

function FreeAgents({ L, sport }: { L: ProLeague; sport: Sport }) {
  const year = L.year
  const list = useMemo(
    () =>
      L.players
        .filter((p) => !p.team)
        .sort((a, b) => rateOf(b, year) - rateOf(a, year))
        .slice(0, 60),
    [L, year],
  )
  return (
    <>
      <p className="muted small">
        {L.players.filter((p) => !p.team).length} players without a team. Teams sign the best of them before next season; if you run a team, the best are on your Front office tab first.
      </p>
      <PlayerTable L={L} sport={sport} rows={list} />
    </>
  )
}

function Leaders({ L, sport, div }: { L: ProLeague; sport: Sport; div: number }) {
  const years = Object.keys(L.leaders).map(Number).sort((a, b) => b - a)
  const [year, setYear] = useState(years[0])
  const rows = L.leaders[year] ?? {}
  const keys = Object.keys(rows).filter((k) => (sport === 'soccer' ? k.startsWith(`${div}:`) : true))
  if (!years.length) return <p className="muted small">Leaders show after the first season.</p>
  return (
    <>
      <label className="small">
        Season{' '}
        <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
        {keys.map((k) => {
          const key = sport === 'soccer' ? k.split(':')[1] : k
          return (
            <table key={k} className="metric-table small">
              <thead>
                <tr>
                  <th colSpan={3}>{STATS[key]?.label ?? key}</th>
                </tr>
              </thead>
              <tbody>
                {rows[k].map(([name, team, v], i) => (
                  <tr key={name + i}>
                    <td>{name}</td>
                    <td className="muted">{team}</td>
                    <td>{statText(key, v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        })}
      </div>
    </>
  )
}

function Drafts({ L }: { L: ProLeague }) {
  const years = Object.keys(L.drafts).map(Number).sort((a, b) => b - a)
  const [year, setYear] = useState(years[0])
  if (!years.length) return <p className="muted small">The first draft is after this season.</p>
  const byId = new Map(L.players.map((p) => [p.id, p]))
  const retired = new Map(L.retired.map((p) => [p.id, p]))
  return (
    <>
      <label className="small">
        Draft{' '}
        <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </label>
      <table className="metric-table small">
        <thead>
          <tr>
            <th>Pick</th>
            <th>Team</th>
            <th>Player</th>
            <th>From</th>
            <th>Now</th>
          </tr>
        </thead>
        <tbody>
          {(L.drafts[year] ?? []).map((d) => {
            const p = d.id ? byId.get(d.id) : undefined
            const r = d.id ? retired.get(d.id) : undefined
            return (
              <tr key={d.pick}>
                <td>{d.pick}</td>
                <td>{d.team}</td>
                <td>
                  {d.name} <span className="muted">{d.pos}</span>
                </td>
                <td>{d.from}</td>
                <td>{p ? `${rateOf(p, L.year)} · ${p.team || 'free agent'}` : r ? `retired ${r.ret}` : 'out of the league'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )
}

function Moves({ L }: { L: ProLeague }) {
  const years = Object.keys(L.tx).map(Number).sort((a, b) => b - a)
  const [year, setYear] = useState(years[0])
  if (!years.length) return <p className="muted small">Signings, trades and retirements show here from the first offseason.</p>
  return (
    <>
      <label className="small">
        Year{' '}
        <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </label>
      <ul className="small plain-list" style={{ maxHeight: 320, overflowY: 'auto' }}>
        {(L.tx[year] ?? []).map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </>
  )
}

function Hof({ L, sport }: { L: ProLeague; sport: Sport }) {
  const year = L.year
  const soon = L.retired
    .filter((p) => !L.hofIds.includes(p.id) && (p.hs ?? 0) >= 45 && p.ret !== undefined && year - p.ret < 20)
    .sort((a, b) => (b.hs ?? 0) - (a.hs ?? 0))
    .slice(0, 10)
  return (
    <>
      <p className="muted small">Players become eligible a few years after they retire. Voters weigh what they did on the field and the awards they won.</p>
      <table className="metric-table small">
        <thead>
          <tr>
            <th>Class</th>
            <th>Player</th>
            <th>Team</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {[...L.hof].reverse().map((h, i) => (
            <tr key={h.name + i}>
              <td>{h.year}</td>
              <td>
                {h.name} <span className="muted">{h.pos}</span>
              </td>
              <td>{h.team}</td>
              <td className="muted">{h.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {soon.length > 0 && (
        <>
          <h5>On the ballot or close to it</h5>
          <PlayerTable L={L} sport={sport} rows={soon} showTeam />
        </>
      )}
    </>
  )
}

function Find({ L, sport }: { L: ProLeague; sport: Sport }) {
  const [q, setQ] = useState('')
  const hits = q.trim().length >= 2 ? [...L.players, ...L.retired].filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 30) : []
  return (
    <>
      <input placeholder="Player name" value={q} onChange={(e) => setQ(e.target.value)} />
      {hits.length ? <PlayerTable L={L} sport={sport} rows={hits} showTeam /> : q.trim().length >= 2 ? <p className="muted small">Nobody by that name.</p> : null}
    </>
  )
}

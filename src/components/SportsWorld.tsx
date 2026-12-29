import { useState } from 'react'
import { LEAGUES, ordinal } from '../game/sports'
import { LEAGUE_KEYS, TOURS, TOUR_KEYS, f1Honors, finalName, rankings, titleCounts, type LeagueKey, type TourKey } from '../game/sportsworld'
import type { ScreenProps } from './format'
import { College } from './College'
import { LeagueBookView } from './LeagueDepth'
import { ProLeagueView } from './ProLeague'
import { ChessRecordBook, ChessWorldList } from './ChessWorld'

/** Every league and tour, whether you're in it or not: this year's champions, standings, rankings and history. */
export function SportsWorld(props: ScreenProps) {
  const { game } = props
  const w = game.sportsWorld
  const [tab, setTab] = useState<LeagueKey | TourKey | 'college'>('football')
  if (!w || !w.year)
    return (
      <div className="info-card span-2">
        <h4>Sports world</h4>
        <p className="muted small">The first season's champions, standings and rankings show up here at the end of this year.</p>
      </div>
    )
  const league = (LEAGUE_KEYS as string[]).includes(tab)
  return (
    <div className="info-card span-2">
      <h4>Sports world · {w.year}</h4>
      <p className="small">
        {LEAGUE_KEYS.map((k, i) => (
          <span key={k}>
            {i ? ' · ' : ''}
            {LEAGUES[k].name}: <strong>{w.leagues[k]?.champion ?? '—'}</strong>
          </span>
        ))}
      </p>
      <nav className="tabs sub-tabs">
        {LEAGUE_KEYS.map((k) => (
          <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
            {LEAGUES[k].name}
          </button>
        ))}
      </nav>
      <nav className="tabs sub-tabs">
        {TOUR_KEYS.map((k) => (
          <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
            {TOURS[k].name}
          </button>
        ))}
        {w.college && (
          <button className={tab === 'college' ? 'active' : ''} onClick={() => setTab('college')}>
            College and high school
          </button>
        )}
      </nav>
      {tab === 'college' ? <College {...props} /> : league ? <League {...props} k={tab as LeagueKey} /> : <Tour {...props} k={tab as TourKey} />}
    </div>
  )
}

function League(props: ScreenProps & { k: LeagueKey }) {
  const { game, k } = props
  const w = game.sportsWorld!
  const l = w.leagues[k]
  const soccer = k.startsWith('soccer')
  const [all, setAll] = useState(false)
  if (!l) return <p className="muted small">No season yet.</p>
  const titles = titleCounts(w, k).slice(0, 6)
  if (!soccer && l.table.some((r) => r.conf)) return <UsLeague {...props} />
  const rows = all ? l.table : l.table.slice(0, soccer ? 8 : 12)
  return (
    <>
      <p className="small">
        {soccer ? (
          <>
            <strong>{l.champion}</strong> won the {LEAGUES[k].name}, ahead of {l.runnerUp}.{l.promoted?.length ? ` Going up: ${l.promoted.join(', ')}.` : ''}
            {l.relegated?.length ? ` Going down: ${l.relegated.join(', ')}.` : ''}
          </>
        ) : (
          <>
            <strong>{l.champion}</strong> beat the {l.runnerUp} in the {finalName(k)}.
          </>
        )}
      </p>
      <table className="metric-table small">
        <thead>
          <tr>
            <th>#</th>
            <th>Team</th>
            <th>{soccer ? 'Points' : 'Record'}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.name} className={r.yours ? 'active' : ''}>
              <td>{i + 1}</td>
              <td>
                {r.name}
                {r.yours ? ' (yours)' : ''}
              </td>
              <td>{soccer ? r.pts : `${r.w}-${r.l}`}</td>
              <td className="muted">
                {r.name === l.champion ? '🏆 ' : ''}
                {soccer
                  ? l.promoted?.includes(r.name)
                    ? 'promoted'
                    : l.relegated?.includes(r.name)
                      ? 'relegated'
                      : r.playoffs && k === 'soccer1'
                        ? 'Champions League'
                        : r.playoffs
                          ? 'playoffs'
                          : ''
                  : r.playoffs
                    ? 'playoffs'
                    : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="link-button small" onClick={() => setAll(!all)}>
        {all ? 'Show the top' : `Show all ${l.table.length}`}
      </button>
      <LeagueBookView {...props} k={k} />
      <ProLeagueView {...props} k={k} />
      <Honors list={w.history[k] ?? []} titles={titles} />
    </>
  )
}

/** NFL, NBA, MLB and NHL: standings by conference and division, then the playoff bracket round by round. */
function UsLeague(props: ScreenProps & { k: LeagueKey }) {
  const { game, k } = props
  const w = game.sportsWorld!
  const l = w.leagues[k]!
  const [view, setView] = useState<'div' | 'conf'>('div')
  const titles = titleCounts(w, k).slice(0, 6)
  const confs = [...new Set(l.table.map((r) => r.conf!))]
  const groups = confs.flatMap((c) =>
    view === 'conf'
      ? [{ title: c, rows: l.table.filter((r) => r.conf === c) }]
      : [...new Set(l.table.filter((r) => r.conf === c).map((r) => r.div!))].map((d) => ({ title: `${c} ${d}`, rows: l.table.filter((r) => r.conf === c && r.div === d) })),
  )
  return (
    <>
      <p className="small">
        <strong>{l.champion}</strong> beat the {l.runnerUp} in the {finalName(k)}.
      </p>
      <nav className="tabs sub-tabs">
        <button className={view === 'div' ? 'active' : ''} onClick={() => setView('div')}>
          Divisions
        </button>
        <button className={view === 'conf' ? 'active' : ''} onClick={() => setView('conf')}>
          {k === 'baseball' ? 'Leagues' : 'Conferences'}
        </button>
      </nav>
      <div className="ratio-grid">
        {groups.map((g) => {
          const top = g.rows[0]
          return (
            <table key={g.title} className="metric-table small">
              <thead>
                <tr>
                  <th>{g.title}</th>
                  <th>W-L</th>
                  <th>GB</th>
                  <th>Seed</th>
                </tr>
              </thead>
              <tbody>
                {g.rows.map((r) => (
                  <tr key={r.name} className={r.yours ? 'active' : ''} title={r.went}>
                    <td>
                      {r.name === l.champion ? '🏆 ' : ''}
                      {r.name}
                      {r.yours ? ' (yours)' : ''}
                    </td>
                    <td>
                      {r.w}-{r.l}
                    </td>
                    <td className="muted">{r === top ? '—' : ((top.w! - r.w! + r.l! - top.l!) / 2).toFixed(1).replace('.0', '')}</td>
                    <td className="muted">{r.seed ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        })}
      </div>
      <h5>Playoffs</h5>
      {(l.rounds ?? []).map((r) => (
        <details key={r.name} open={r.name === finalName(k)}>
          <summary className="small">{r.name}</summary>
          <ul className="small">
            {r.games.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        </details>
      ))}
      <LeagueBookView {...props} k={k} />
      <ProLeagueView {...props} k={k} />
      <Honors list={w.history[k] ?? []} titles={titles} />
    </>
  )
}

function Tour(props: ScreenProps & { k: TourKey }) {
  const { game, k } = props
  const w = game.sportsWorld!
  const T = TOURS[k]
  const res = w.results[k] ?? []
  const top = rankings(game, k)
  const chess = k === 'chess' || k === 'chess_w'
  return (
    <>
      <p className="muted small">{T.blurb}</p>
      {chess && <ChessWorldList {...props} women={k === 'chess_w'} />}
      {chess && <ChessRecordBook game={game} women={k === 'chess_w'} />}
      {res.length > 0 && (
        <table className="metric-table small">
          <thead>
            <tr>
              <th>Event</th>
              <th>Winner</th>
              <th>{chess ? 'Second' : 'Runner-up'}</th>
              <th>{T.sport === 'golf' ? 'Score' : chess ? 'Result' : T.sport === 'tennis' ? 'Final' : ''}</th>
              {res.some((r) => r.yours) && <th>You</th>}
            </tr>
          </thead>
          <tbody>
            {res.map((r) => (
              <tr key={r.event} className={r.you ? 'active' : ''}>
                <td>{r.event}</td>
                <td>
                  <strong className={r.you ? 'positive' : ''}>{r.winner}</strong>
                </td>
                <td className="muted">{r.runnerUp ?? ''}</td>
                <td className="muted">{r.detail ?? ''}</td>
                {res.some((x) => x.yours) && <td>{r.yours ?? ''}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <table className="metric-table small">
        <thead>
          <tr>
            <th>Rank</th>
            <th>{k === 'f1' ? 'Driver' : 'Player'}</th>
            <th>{chess ? 'Classical' : k === 'f1' ? 'Team' : 'Age'}</th>
            {chess && <th>Rapid</th>}
            {chess && <th>Blitz</th>}
            {chess && <th>Age</th>}
            <th>{k === 'boxing' ? 'Belts' : k === 'f1' ? 'Points (wins)' : 'Titles'}</th>
          </tr>
        </thead>
        <tbody>
          {top.map((p) => (
            <tr key={p.name + p.rank} className={p.you ? 'active' : ''}>
              <td>{ordinal(p.rank)}</td>
              <td>
                {p.name}
                {p.you ? ' (you)' : ''}
              </td>
              <td>{chess ? p.elo : k === 'f1' ? (p.team ?? '—') : p.age}</td>
              {chess && <td>{p.rapid}</td>}
              {chess && <td>{p.blitz}</td>}
              {chess && <td>{p.age}</td>}
              <td>{k === 'boxing' ? p.belts?.join(', ') || '—' : k === 'f1' ? `${p.points} (${p.wins})` : p.titles}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {k === 'f1' && (game.f1World?.standings?.length ?? 0) > 0 && (
        <table className="metric-table small">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Constructor</th>
              <th>Points (wins)</th>
            </tr>
          </thead>
          <tbody>
            {[...game.f1World!.standings]
              .sort((x, y) => y.points - x.points)
              .map((t, i) => (
                <tr key={t.id} className={t.you ? 'active' : ''}>
                  <td>{ordinal(i + 1)}</td>
                  <td>
                    {t.name}
                    {t.you ? ' (yours)' : ''}
                  </td>
                  <td>
                    {t.points} ({t.wins ?? 0})
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      )}
      {T.events.map((e) => (
        <Honors key={e} title={T.events.length > 1 ? e : undefined} list={k === 'f1' ? f1Honors(w, e, game.character.birthYear + game.character.age) : (w.history[`${k}:${e}`] ?? [])} />
      ))}
      {k === 'chess' &&
        Object.keys(w.history)
          .filter((h) => h.startsWith('chess:') && !T.events.includes(h.slice(6)))
          .map((h) => <Honors key={h} title={h.slice(6)} list={w.history[h]} />)}
    </>
  )
}

function Honors({ list, titles, title }: { list: { year: number; champion: string; runnerUp?: string; you?: boolean }[]; titles?: [string, number][]; title?: string }) {
  if (!list.length) return null
  return (
    <details className="small">
      <summary>{title ? `${title}: past champions` : 'Past champions'}</summary>
      {titles && titles.length > 0 && <p className="muted">Most titles: {titles.map(([n, c]) => `${n} ${c}`).join(', ')}</p>}
      <ul className="plain-list" style={{ maxHeight: '22em', overflowY: 'auto' }}>
        {list.map((h) => (
          <li key={h.year}>
            {h.year}: <strong className={h.you ? 'positive' : ''}>{h.champion}</strong>
            {h.runnerUp ? <span className="muted"> over {h.runnerUp}</span> : ''}
          </li>
        ))}
      </ul>
    </details>
  )
}

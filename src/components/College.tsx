import { useState } from 'react'
import { C_SPORTS, TITLE, confOf, declares, eligible, perceived, starsAt, yoursIn, type CSport, type Prospect, type YoursRow } from '../game/college'
import { rateOf } from '../game/proleague'
import type { ScreenProps } from './format'

type View = 'poll' | 'recruit' | 'board' | 'history'
const SPORT_LABEL: Record<CSport, string> = { football: 'Football', basketball: 'Basketball', baseball: 'Baseball', hockey: 'Hockey' }
const ROUNDS: Record<CSport, number> = { football: 7, basketball: 2, baseball: 5, hockey: 4 }
const TEAMS: Record<CSport, number> = { football: 32, basketball: 30, baseball: 30, hockey: 32 }
const stars = (n: number) => '★'.repeat(n)
const yearIn = (p: Prospect, year: number) => ['Fr', 'So', 'Jr', 'Sr'][Math.min(3, Math.max(0, year - p.cls))]

/** College programs, high school recruiting and the draft board, with your kids in the rankings. */
export function College({ game }: ScreenProps) {
  const w = game.sportsWorld
  const [sport, setSport] = useState<CSport>('football')
  const [view, setView] = useState<View>('poll')
  const C = w?.college?.[sport]
  if (!w || !C)
    return <p className="muted small">College programs and high school rankings start with the first full season of the pro leagues.</p>
  const yours = yoursIn(game, sport)
  return (
    <>
      <nav className="tabs sub-tabs">
        {C_SPORTS.map((sp) => (
          <button key={sp} className={sport === sp ? 'active' : ''} onClick={() => setSport(sp)}>
            {SPORT_LABEL[sp]}
          </button>
        ))}
      </nav>
      <nav className="tabs sub-tabs">
        {(
          [
            ['poll', 'Top 25'],
            ['recruit', 'Recruiting'],
            ['board', 'Draft board'],
            ['history', 'Champions and awards'],
          ] as [View, string][]
        ).map(([v, label]) => (
          <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>
            {label}
          </button>
        ))}
      </nav>
      {yours.length > 0 && (
        <p className="small positive">
          {yours.map((y) => `${y.who}: ${y.name}, ${y.stars ? `${stars(y.stars)} ` : ''}${y.rank ? `#${y.rank} nationally` : 'unranked'}${y.college ? ` at ${y.college}` : ` at ${y.school}`}`).join(' · ')}
        </p>
      )}
      {view === 'poll' && <Poll game={game} sport={sport} />}
      {view === 'recruit' && <Recruiting game={game} sport={sport} yours={yours} />}
      {view === 'board' && <Board game={game} sport={sport} yours={yours} />}
      {view === 'history' && <History game={game} sport={sport} />}
    </>
  )
}

function Poll({ game, sport }: { game: ScreenProps['game']; sport: CSport }) {
  const w = game.sportsWorld!
  const C = w.college![sport]!
  const years = Object.keys(C.polls).map(Number).sort((a, b) => b - a)
  const [year, setYear] = useState(years[0])
  const poll = C.polls[year] ?? []
  const champ = w.history[`college:${sport}`]?.find((h) => h.year === year)
  const award = C.awards.filter((a) => a.year === year)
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
      {champ && (
        <p className="small">
          {TITLE[sport]}: <strong>{champ.champion}</strong>
          {champ.runnerUp ? ` over ${champ.runnerUp}` : ''}
          {award.map((a) => (
            <span key={a.award} className={a.yours ? 'positive' : ''}>
              {' '}
              · {a.award}: {a.name} ({a.pos}, {a.school})
            </span>
          ))}
        </p>
      )}
      <table className="metric-table small">
        <thead>
          <tr>
            <th>#</th>
            <th>Program</th>
            <th>Conference</th>
            <th>Record</th>
          </tr>
        </thead>
        <tbody>
          {poll.map((r, i) => (
            <tr key={r.name}>
              <td>{i + 1}</td>
              <td>{r.name}</td>
              <td className="muted">{r.conf}</td>
              <td>
                {r.w}-{r.l}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

function Recruiting({ game, sport, yours }: { game: ScreenProps['game']; sport: CSport; yours: YoursRow[] }) {
  const C = game.sportsWorld!.college![sport]!
  const year = C.year
  const [cls, setCls] = useState(year + 1)
  const [n, setN] = useState(50)
  const list = C.pros.filter((p) => p.cls === cls).sort((a, b) => perceived(b, year) - perceived(a, year))
  // Your kids (and you) slot in where the recruiting services have them.
  type Row = { p?: Prospect; y?: YoursRow }
  const rows: Row[] = list.map((p) => ({ p }))
  for (const y of yours.filter((x) => x.cls === cls && x.rank))
    rows.splice(Math.min(rows.length, Math.max(0, y.rank! - 1)), 0, { y })
  const top = C.classes[year] ?? []
  return (
    <>
      <label className="small">
        Class{' '}
        <select value={cls} onChange={(e) => setCls(Number(e.target.value))}>
          {[year + 2, year + 1, year].map((y) => (
            <option key={y} value={y}>
              {y === year ? `${y} (signed this year)` : y === year + 1 ? `${y} (rising seniors)` : `${y} (rising juniors)`}
            </option>
          ))}
        </select>
      </label>{' '}
      <label className="small">
        Show{' '}
        <select value={n} onChange={(e) => setN(Number(e.target.value))}>
          {[25, 50, 100, 300].map((x) => (
            <option key={x} value={x}>
              top {x}
            </option>
          ))}
        </select>
      </label>
      <p className="muted small">Rankings move every year: juniors are a guess, seniors much less so. Five stars are the top 32 in the country.</p>
      <table className="metric-table small">
        <thead>
          <tr>
            <th>#</th>
            <th></th>
            <th>Player</th>
            <th>High school</th>
            <th>{cls === year ? 'Signed with' : 'Committed'}</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, n).map((r, i) =>
            r.y ? (
              <tr key={`y${i}`} className="active">
                <td>{i + 1}</td>
                <td>{stars(r.y.stars)}</td>
                <td>
                  <strong>{r.y.name}</strong> <span className="muted">{r.y.pos}</span> <span className="positive">{r.y.who}</span>
                </td>
                <td>{r.y.school}</td>
                <td>{r.y.college ?? '—'}</td>
              </tr>
            ) : (
              <tr key={r.p!.id}>
                <td>{i + 1}</td>
                <td>{stars(starsAt(i + 1))}</td>
                <td>
                  {r.p!.name} <span className="muted">{r.p!.pos}</span>
                </td>
                <td>{r.p!.hs}</td>
                <td>{r.p!.sch ?? '—'}</td>
              </tr>
            ),
          )}
        </tbody>
      </table>
      {top.length > 0 && (
        <>
          <h5>Top recruiting classes, {year}</h5>
          <table className="metric-table small">
            <thead>
              <tr>
                <th>#</th>
                <th>Program</th>
                <th>Signees</th>
                <th>Five-stars</th>
                <th>Points</th>
              </tr>
            </thead>
            <tbody>
              {top.map(([prog, pts, cnt, five], i) => (
                <tr key={prog}>
                  <td>{i + 1}</td>
                  <td>
                    {prog} <span className="muted">{confOf(sport, prog)}</span>
                  </td>
                  <td>{cnt}</td>
                  <td>{five}</td>
                  <td>{pts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  )
}

function Board({ game, sport, yours }: { game: ScreenProps['game']; sport: CSport; yours: YoursRow[] }) {
  const C = game.sportsWorld!.college![sport]!
  const ny = C.year + 1
  const picks = ROUNDS[sport] * TEAMS[sport]
  const board = eligible(C, sport, ny)
    .filter((p, i) => declares(sport, p, ny, i, picks))
    .slice(0, 60)
  const kids = yours.filter((y) => y.kidId && y.skill >= 60)
  return (
    <>
      <p className="muted small">
        Who scouts expect to go in the {ny} draft, best first. {sport === 'football' ? 'Players can enter after three college seasons.' : sport === 'basketball' ? 'Players can enter after one college season.' : sport === 'baseball' ? 'High school seniors and college juniors can be drafted.' : 'Players are drafted at 18, from high school, juniors or college.'} If you run a team in this league, prospects
        near your pick (and your own kids, once eligible) show up on its draft board.
      </p>
      {kids.length > 0 && (
        <p className="small positive">
          {kids.map((k) => `${k.who} ${k.name}: skill ${Math.round(k.skill)}${k.college ? ` at ${k.college}` : ''}`).join(' · ')}
        </p>
      )}
      <table className="metric-table small">
        <thead>
          <tr>
            <th>#</th>
            <th>Player</th>
            <th>School</th>
            <th>Year</th>
            <th>Now</th>
          </tr>
        </thead>
        <tbody>
          {board.map((p, i) => (
            <tr key={p.id}>
              <td>{i + 1}</td>
              <td>
                {p.name} <span className="muted">{p.pos}</span>
              </td>
              <td>{p.sch ?? p.hs}</td>
              <td>{p.sch ? yearIn(p, C.year) : 'HS Sr'}</td>
              <td>{rateOf(p, C.year)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

function History({ game, sport }: { game: ScreenProps['game']; sport: CSport }) {
  const w = game.sportsWorld!
  const C = w.college![sport]!
  const champs = w.history[`college:${sport}`] ?? []
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 8 }}>
      <table className="metric-table small">
        <thead>
          <tr>
            <th colSpan={3}>{TITLE[sport]}</th>
          </tr>
        </thead>
        <tbody>
          {champs.map((h) => (
            <tr key={h.year}>
              <td>{h.year}</td>
              <td>{h.champion}</td>
              <td className="muted">{h.runnerUp ? `over ${h.runnerUp}` : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="metric-table small">
        <thead>
          <tr>
            <th colSpan={3}>Player of the year</th>
          </tr>
        </thead>
        <tbody>
          {[...C.awards].reverse().map((a) => (
            <tr key={`${a.year}${a.award}`} className={a.yours ? 'active' : ''}>
              <td>{a.year}</td>
              <td>
                {a.name} <span className="muted">{a.pos}</span>
              </td>
              <td>{a.school}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

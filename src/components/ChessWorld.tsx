import { useState } from 'react'
import { FEDS, REAL_PEAKS, REAL_REIGNS, REAL_YOUNG_GMS, fedFor, fedName, fedTable, listRows, liveRank, viewRows, type ListRow, type ListView, type MyChess } from '../game/chessworld'
import { worldRank } from '../game/chess'
import { cityOf } from '../game/places'
import type { ScreenProps } from './format'

/** The world rating list: everyone with an age, a federation, titles and three ratings, with you and your kids slotted in. */
export function ChessWorldList(props: ScreenProps & { women?: boolean }) {
  const { game, women } = props
  const list = game.sportsWorld?.chessList
  const [view, setView] = useState<ListView>(women ? 'women' : 'open')
  const [key, setKey] = useState<'classical' | 'rapid' | 'blitz'>('classical')
  const [n, setN] = useState(50)
  if (!list) return null
  const rows = listRows(list)
  // You and your kids, rated from real games.
  const ours: ListRow[] = []
  const myFed = fedFor(cityOf(game).country)
  const a = game.athlete
  const add = (name: string, cw: MyChess, age: number, female: boolean, who: string) =>
    ours.push({ id: -ours.length - 1, name, fed: myFed, age, female, classical: cw.c, rapid: cw.r, blitz: cw.b, best: Math.max(...cw.hist.map((h) => h.c), cw.c), change: cw.hist.length > 1 ? cw.c - cw.hist[cw.hist.length - 2].c : undefined, you: who })
  if (a?.sport === 'chess' && a.cw) add(`${game.character.firstName} ${game.character.lastName}`, a.cw, game.character.age, game.character.gender === 'female', 'You')
  for (const ks of game.youth?.kids ?? []) {
    if (ks.sport !== 'chess' || !ks.cw) continue
    const k = game.family.find((r) => r.id === ks.personId)
    if (k) add(`${k.firstName} ${k.lastName ?? game.character.lastName}`, ks.cw, k.age, k.gender === 'female', `Your ${k.gender === 'female' ? 'daughter' : 'son'}`)
  }
  const all = viewRows([...rows, ...ours], view, key)
  const shown = all.slice(0, n)
  const extra = all.filter((r, i) => r.you && i >= n)
  const feds = fedTable(rows)
  const low = rows.reduce((m, r) => Math.min(m, r.classical), 9999)
  const ageViews = [8, 10, 12, 14, 16, 18]
  return (
    <details className="sky-planner" open>
      <summary>
        <strong>World rating list</strong> · {rows.length.toLocaleString('en-US')} players · {list.year}
      </summary>
      <div className="button-wrap">
        <select className="select small" value={view} onChange={(e) => setView(e.target.value as ListView)}>
          <option value="open">Open (everyone)</option>
          <option value="women">Women</option>
          <option value="juniors">Juniors (20 and under)</option>
          <option value="girls">Girls (20 and under)</option>
          {ageViews.map((x) => (
            <option key={x} value={`age${x}`}>
              Under {x}
            </option>
          ))}
          {feds.map((f) => (
            <option key={f.fed} value={`fed${f.fed}`}>
              {fedName(f.fed)}
            </option>
          ))}
        </select>
        <select className="select small" value={key} onChange={(e) => setKey(e.target.value as typeof key)}>
          <option value="classical">Classical</option>
          <option value="rapid">Rapid</option>
          <option value="blitz">Blitz</option>
        </select>
        <select className="select small" value={n} onChange={(e) => setN(Number(e.target.value))}>
          {[25, 50, 100, 250, 1000].map((x) => (
            <option key={x} value={x}>
              Top {x}
            </option>
          ))}
        </select>
      </div>
      <div style={{ maxHeight: '28em', overflowY: 'auto' }}>
        <table className="metric-table small">
          <thead>
            <tr>
              <th>#</th>
              <th>Player</th>
              <th>Fed</th>
              <th>Age</th>
              <th>Title</th>
              <th>Classical</th>
              <th>Rapid</th>
              <th>Blitz</th>
              <th>Best</th>
              <th>±</th>
            </tr>
          </thead>
          <tbody>
            {[...shown, ...extra].map((r) => (
              <tr key={r.id} className={r.you ? 'active' : ''}>
                <td>{all.indexOf(r) + 1}</td>
                <td>
                  {r.name}
                  {r.you ? <span className="positive"> ({r.you})</span> : null}
                </td>
                <td title={fedName(r.fed)}>{r.fed}</td>
                <td>{r.age}</td>
                <td>{r.title ?? ''}</td>
                <td>{r.classical}</td>
                <td>{r.rapid}</td>
                <td>{r.blitz}</td>
                <td>{r.best}</td>
                <td className={r.change && r.change > 0 ? 'positive' : r.change && r.change < 0 ? 'negative' : 'muted'}>{r.change === undefined ? 'new' : r.change > 0 ? `+${r.change}` : r.change}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {ours.length > 0 && (
        <p className="small">
          {ours.map((o) => `${o.you === 'You' ? 'You are' : `${o.name.split(' ')[0]} is`} #${(o.classical >= low ? liveRank(list, o.classical) : worldRank(o.classical)).toLocaleString('en-US')} in the world on the FIDE list`).join(' · ')}.
        </p>
      )}
      <details>
        <summary className="small">Federations (Olympiad strength: average of the top ten)</summary>
        <table className="metric-table small">
          <thead>
            <tr>
              <th>#</th>
              <th>Federation</th>
              <th>Top-10 average</th>
              <th>GMs on the list</th>
            </tr>
          </thead>
          <tbody>
            {feds.slice(0, 25).map((f, i) => (
              <tr key={f.fed} className={f.fed === myFed ? 'active' : ''}>
                <td>{i + 1}</td>
                <td>{FEDS[f.fed] ?? f.fed}</td>
                <td>{f.avg}</td>
                <td>{f.gms}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <MyEvents {...props} />
    </details>
  )
}

/** Your year over the board, event by event, and your rating over the years. */
function MyEvents({ game }: ScreenProps) {
  const lines: { who: string; cw: MyChess }[] = []
  const a = game.athlete
  if (a?.sport === 'chess' && a.cw) lines.push({ who: 'You', cw: a.cw })
  for (const ks of game.youth?.kids ?? []) {
    const k = game.family.find((r) => r.id === ks.personId)
    if (ks.sport === 'chess' && ks.cw && k) lines.push({ who: k.firstName, cw: ks.cw })
  }
  if (!lines.length) return null
  return (
    <>
      {lines.map(({ who, cw }) => {
        const year = cw.log.length ? cw.log[cw.log.length - 1].year : 0
        return (
          <details key={who}>
            <summary className="small">
              {who}: rated {cw.c} after {cw.games} rated games · this year {cw.log.filter((l) => l.year === year).reduce((x, l) => x + l.change, 0) >= 0 ? '+' : ''}
              {cw.log.filter((l) => l.year === year).reduce((x, l) => x + l.change, 0)}
            </summary>
            <table className="metric-table small">
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Event</th>
                  <th>Score</th>
                  <th>Performance</th>
                  <th>Rating ±</th>
                </tr>
              </thead>
              <tbody>
                {[...cw.log].reverse().slice(0, 40).map((l, i) => (
                  <tr key={i}>
                    <td>{l.year}</td>
                    <td>{l.event}</td>
                    <td>
                      {l.score}/{l.games}
                    </td>
                    <td>{l.perf}</td>
                    <td className={l.change > 0 ? 'positive' : l.change < 0 ? 'negative' : ''}>{l.change > 0 ? `+${l.change}` : l.change}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="muted small">Rating by year: {cw.hist.map((h) => `${h.year} ${h.c}`).join(' · ')}</p>
          </details>
        )
      })}
    </>
  )
}

/** The chess record book: real history plus everything that happens in your world. */
export function ChessRecordBook({ game, women }: { game: ScreenProps['game']; women?: boolean }) {
  const w = game.sportsWorld
  if (!w) return null
  const k = women ? 'chess_w' : 'chess'
  const pre = `${k}:`
  const title = women ? "Women's World Championship" : 'World Championship'
  const me = `${game.character.firstName} ${game.character.lastName}`
  const champs = w.history[`${pre}${title}`] ?? []
  // Years as world champion: real reigns through 2025, plus every year held in your world.
  const reign: Record<string, number> = women ? {} : { ...REAL_REIGNS }
  // Each year counts for whoever holds the title that year (matches are every other year).
  const asc = [...champs].sort((a, b) => a.year - b.year)
  if (asc.length)
    for (let y = asc[0].year; y <= w.year; y++) {
      if (!women && y <= 2025) continue
      const holder = [...asc].reverse().find((h) => h.year <= y)
      if (holder) reign[holder.champion] = (reign[holder.champion] ?? 0) + 1
    }
  const reigns = Object.entries(reign).sort((a, b) => b[1] - a[1]).slice(0, 12)
  // World titles in your world: classical, rapid and blitz.
  const titles: Record<string, { c: number; r: number; b: number }> = {}
  for (const [key, list] of Object.entries(w.history)) {
    if (!key.startsWith(pre)) continue
    const ev = key.slice(pre.length)
    const kind = ev === title ? 'c' : ev.includes('World Rapid') ? 'r' : ev.includes('World Blitz') ? 'b' : null
    if (!kind) continue
    for (const h of list) {
      if (!women && h.year <= 2025) continue
      const t = (titles[h.champion] ??= { c: 0, r: 0, b: 0 })
      t[kind] += 1
    }
  }
  const worlds = Object.entries(titles)
    .map(([name, t]) => ({ name, ...t, all: t.c + t.r + t.b }))
    .sort((a, b) => b.all - a.all || b.c - a.c)
    .slice(0, 12)
  const rec = w.chessRec
  const gms = [...REAL_YOUNG_GMS, ...(rec?.gms ?? [])].sort((a, b) => a.age * 12 + (a.months ?? 6) - (b.age * 12 + (b.months ?? 6))).slice(0, 15)
  const peaks = Object.entries({ ...REAL_PEAKS, ...Object.fromEntries(Object.entries(rec?.peaks ?? {}).filter(([n, p]) => !REAL_PEAKS[n] || p.r > REAL_PEAKS[n].r)) })
    .filter(([, p]) => (women ? p.female : true))
    .sort((a, b) => b[1].r - a[1].r)
    .slice(0, 15)
  const mine = (n: string) => (n === me ? 'active' : '')
  return (
    <details className="sky-planner">
      <summary>
        <strong>Record book</strong> · world titles, youngest grandmasters, highest ratings ever
      </summary>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 8 }}>
        <table className="metric-table small">
          <thead>
            <tr>
              <th colSpan={2}>{women ? "Years as women's world champion" : 'Years as world champion'}</th>
            </tr>
          </thead>
          <tbody>
            {reigns.map(([n, y]) => (
              <tr key={n} className={mine(n)}>
                <td>{n}</td>
                <td>{y}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="metric-table small">
          <thead>
            <tr>
              <th>World titles (since you started)</th>
              <th>Classical</th>
              <th>Rapid</th>
              <th>Blitz</th>
            </tr>
          </thead>
          <tbody>
            {worlds.map((t) => (
              <tr key={t.name} className={mine(t.name)}>
                <td>{t.name}</td>
                <td>{t.c}</td>
                <td>{t.r}</td>
                <td>{t.b}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!women && (
          <table className="metric-table small">
            <thead>
              <tr>
                <th>Youngest grandmasters</th>
                <th>Age</th>
                <th>Year</th>
              </tr>
            </thead>
            <tbody>
              {gms.map((g) => (
                <tr key={g.name + g.year} className={mine(g.name)}>
                  <td>{g.name}</td>
                  <td>{g.months !== undefined ? `${g.age} yrs ${g.months} mos` : `${g.age}`}</td>
                  <td>{g.year}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <table className="metric-table small">
          <thead>
            <tr>
              <th>Highest peak rating</th>
              <th>Peak</th>
              <th>Year</th>
            </tr>
          </thead>
          <tbody>
            {peaks.map(([n, p]) => (
              <tr key={n} className={mine(n)}>
                <td>{n}</td>
                <td>{p.r}</td>
                <td>{p.year}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

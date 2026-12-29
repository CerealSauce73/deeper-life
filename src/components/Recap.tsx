import type { Recap } from '../game/recap'
import type { StatKey } from '../game/types'
import { fmtMoney } from '../game/util'
import { compact } from './format'

const STAT_NAMES: Record<StatKey, string> = { health: 'Health', happiness: 'Happiness', smarts: 'Smarts', looks: 'Looks' }

function Delta({ from, to, money }: { from: number; to: number; money?: boolean }) {
  const d = to - from
  if (!d) return <span className="muted">no change</span>
  return (
    <span className={d > 0 ? 'positive' : 'negative'}>
      {d > 0 ? '+' : '-'}
      {money ? compact(Math.abs(d)) : Math.abs(d)}
    </span>
  )
}

const count = (label: string, [a, b]: [number, number]) => (a === b ? null : `${label} ${a} → ${b}`)

/** What happened between one birthday and the next. */
export function RecapDialog({ recap: r, onClose }: { recap: Recap; onClose: () => void }) {
  const counts = [count('Properties', r.properties), count('Toys and collections', r.items), count('Family', r.family), count('Contacts', r.contacts)].filter(Boolean)
  return (
    <div className="overlay" onClick={onClose}>
      <div className="panel dialog" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <h2>
            Your year: age {r.from} to {r.to}
          </h2>
          <button className="btn small ghost" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="scroll-area">
          <div className="ratio-grid">
            <div>
              <span className="muted small">Net worth</span>
              <strong>{fmtMoney(r.worth[1])}</strong>
              <span className="small">
                <Delta from={r.worth[0]} to={r.worth[1]} money />
              </span>
            </div>
            <div>
              <span className="muted small">Cash</span>
              <strong>{fmtMoney(r.cash[1])}</strong>
              <span className="small">
                <Delta from={r.cash[0]} to={r.cash[1]} money />
              </span>
            </div>
            <div>
              <span className="muted small">Money in / out</span>
              <strong>
                {compact(r.income)} / {compact(r.spending)}
              </strong>
            </div>
            <div>
              <span className="muted small">Rich list</span>
              <strong>{r.rank[1] ? `#${r.rank[1]}` : 'Not on it'}</strong>
              {r.rank[0] !== r.rank[1] && <span className="small muted">{r.rank[0] ? `was #${r.rank[0]}` : 'new entry'}</span>}
            </div>
          </div>
          <h4>You</h4>
          <p className="small">
            {(Object.keys(r.stats) as StatKey[]).map((k) => (
              <span key={k}>
                {STAT_NAMES[k]} {r.stats[k][1]} (<Delta from={r.stats[k][0]} to={r.stats[k][1]} />){' · '}
              </span>
            ))}
            Fame {r.fame[1]} (<Delta from={r.fame[0]} to={r.fame[1]} />) · Image {r.image[1]} (<Delta from={r.image[0]} to={r.image[1]} />)
          </p>
          {counts.length > 0 && <p className="small muted">{counts.join(' · ')}</p>}
          {(r.topIn.length > 0 || r.topOut.length > 0) && (
            <div className="two-col">
              <div>
                <h4>Biggest money in</h4>
                <ul className="small plain-list">
                  {r.topIn.map(([k, v]) => (
                    <li key={k}>
                      {k}: <span className="positive">{compact(v)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h4>Biggest money out</h4>
                <ul className="small plain-list">
                  {r.topOut.map(([k, v]) => (
                    <li key={k}>
                      {k}: <span className="negative">{compact(-v)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          {r.companies.length > 0 && (
            <>
              <h4>Your companies (your share)</h4>
              <ul className="small plain-list">
                {r.companies.map((c) => (
                  <li key={c.name}>
                    {c.name}: {c.to ? compact(c.to) : 'gone'} (<Delta from={c.from} to={c.to} money />)
                  </li>
                ))}
              </ul>
            </>
          )}
          {r.good.length > 0 && (
            <>
              <h4>Highlights</h4>
              <ul className="small">
                {r.good.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </>
          )}
          {r.bad.length > 0 && (
            <>
              <h4>Rough spots</h4>
              <ul className="small">
                {r.bad.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

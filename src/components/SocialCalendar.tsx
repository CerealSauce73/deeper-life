import { netWorth } from '../game/money'
import { GALAS, GALA_IDS, MONTHS, calendarOf, galaProblem, wayIn } from '../game/calendar'
import { CIRCLES } from '../game/network'
import { compact } from './format'
import type { PanelProps } from './Panels'
import { Btn } from './ui'

/** The year's big rooms, January to December, and how you'd get into each. */
export function SocialCalendar(props: PanelProps) {
  const { game } = props
  const worth = netWorth(game)
  const cal = calendarOf(game)
  return (
    <div className="info-card span-2">
      <h4>Social calendar</h4>
      <p className="muted small">
        The rooms where the money and power of the world meet each year. Some are invitation only, and your standing decides those. Others you can buy into, often through a company, or get into by
        owning the right thing. Once each a year. You meet people there, and about half the time something comes out of it: a client, a policymaker's ear, press or a date.
      </p>
      <ul className="job-list">
        {GALA_IDS.map((id) => {
          const g = GALAS[id]
          const w = wayIn(game, id, worth)
          const why = galaProblem(game, id, worth)
          const went = game.actionsThisYear.includes(`gala:${id}`)
          return (
            <li key={id} className={why && !went ? 'locked' : ''}>
              <div className="small">
                <span className="chip">{MONTHS[g.month - 1]}</span> <strong>{g.name}</strong> <span className="muted">· {g.place}</span>
                {cal.invites.includes(id) && <span className="chip new">invited</span>}
                {went && <span className="chip">went</span>}
                <div className="muted">
                  {g.blurb} {g.circles.map((c) => CIRCLES[c].label).join(', ')}.
                </div>
                <div>
                  {'why' in w ? (
                    <span className="muted">{w.why}</span>
                  ) : (
                    <>
                      {w.label} · {w.cost ? compact(w.cost) : 'no cost'}
                    </>
                  )}
                  {(cal.went[id] ?? 0) > 0 && <span className="muted"> · been {cal.went[id]}×</span>}
                </div>
              </div>
              <Btn {...props} action={{ type: 'gala_go', gala: id }} disabled={!!why} title={why ?? undefined} primary={!why}>
                Go
              </Btn>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

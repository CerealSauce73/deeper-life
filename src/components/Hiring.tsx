import type { Team } from '../game/sports'
import { COACH_STYLES, GM_STYLES, coachBuyout, coachCandidates, extendCost, gmBuyout, gmCandidates, hireProblem, interviewed, type Candidate, type CoachStyle, type GmStyle } from '../game/hiring'
import { compact, type ScreenProps } from './format'
import { Btn } from './ui'

type Props = ScreenProps & { t: Team }

function CandidateTable(props: Props & { kind: 'coach' | 'gm'; list: Candidate[] }) {
  const { game, t, kind, list } = props
  return (
    <div className="table-wrap">
      <table className="stock-table small">
        <thead>
          <tr>
            <th>Candidate</th>
            <th>Style</th>
            <th>Record</th>
            <th className="num">Ability</th>
            <th className="num">Asks</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {list.map((c, i) => {
            const known = interviewed(game, t, kind, i)
            const why = hireProblem(game, t, kind, i)
            const st = kind === 'coach' ? COACH_STYLES[c.style as CoachStyle] : GM_STYLES[c.style as GmStyle]
            return (
              <tr key={i}>
                <td>
                  <strong>{c.name}</strong>, {c.age}
                  <div className="muted">{c.background}</div>
                </td>
                <td title={st.blurb}>{st.label}</td>
                <td>{c.record ?? '-'}</td>
                <td className="num">{known ? <strong>{c.skill}</strong> : `${c.low}-${c.high}`}</td>
                <td className="num">
                  {compact(c.salary)}/yr · {c.years} yrs
                </td>
                <td>
                  <div className="button-wrap">
                    {!known && (
                      <Btn {...props} action={{ type: 'hire_interview', teamId: t.id, kind, i }} title="See their real ability (three interviews a year)">
                        Interview
                      </Btn>
                    )}
                    <Btn {...props} action={{ type: 'hire_pick', teamId: t.id, kind, i }} disabled={!!why} title={why ?? undefined}>
                      Hire
                    </Btn>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** The head coach: record under you, contract, and who's out there. */
export function CoachSearch(props: Props) {
  const { game, t } = props
  const c = t.coach
  const games = (c.wins ?? 0) + (c.losses ?? 0)
  return (
    <details className="sub-section">
      <summary>
        <strong>Head coach:</strong> {c.name} · skill {c.skill}
        {c.style ? ` · ${COACH_STYLES[c.style].label.toLowerCase()}` : ''} · {compact(c.salary)}/yr{c.years !== undefined ? `, ${c.years} yr left` : ''}
        {games ? ` · ${c.wins}-${c.losses} with you${c.titles ? `, ${c.titles} title${c.titles > 1 ? 's' : ''}` : ''}` : ''}
      </summary>
      <p className="muted small">
        Candidates change every year. Ability is a guess until you interview them. Firing {c.name} pays out the rest of the contract ({compact(coachBuyout(t))}).
      </p>
      {(c.years ?? 0) <= 2 && c.years !== undefined && (
        <Btn {...props} action={{ type: 'coach_extend', teamId: t.id }}>
          Extend 4 years ({compact(extendCost(t))}/yr)
        </Btn>
      )}
      <CandidateTable {...props} kind="coach" list={coachCandidates(game, t)} />
    </details>
  )
}

export function GmSearch(props: Props) {
  const { game, t } = props
  const gm = t.fo?.gm
  if (!gm) return null
  return (
    <details className="sub-section">
      <summary>
        <strong>General manager:</strong> {gm.name} · skill {gm.skill}
        {gm.style ? ` · ${GM_STYLES[gm.style].label.toLowerCase()}` : ''} · {compact(gm.salary)}/yr
      </summary>
      <p className="muted small">
        A GM's specialty counts for more in that part of the job: the draft, trades, the cap, free agency or analytics. Replacing {gm.name} costs {compact(gmBuyout(t))}.
      </p>
      <CandidateTable {...props} kind="gm" list={gmCandidates(game, t)} />
    </details>
  )
}

import { CAREERS } from '../game/careers'
import { LICENSES, LICENSE_GROUPS, examFee, examProblem, hasLicense, licensesOf, needsCourse, passOdds, type LicenseId } from '../game/licenses'
import { fmtMoney } from '../game/util'
import { pct } from './format'
import { Btn } from './ui'
import { DrivingCard } from './Travel'
import type { PanelProps } from './Panels'

const IDS = Object.keys(LICENSES) as LicenseId[]
/** Jobs each license opens, so you can see why it's worth getting. */
const UNLOCKS: Partial<Record<LicenseId, string[]>> = {}
for (const c of CAREERS) if (c.license && !c.hidden) (UNLOCKS[c.license] ??= []).push(c.ladder[0].title)

export function LicensesPanel(props: PanelProps) {
  const { game } = props
  const l = licensesOf(game)
  const age = game.character.age
  const held = IDS.filter((id) => l.held[id] !== undefined)
  const inSchool = game.education.stage === 'university' || game.education.stage === 'grad_school'
  return (
    <div className="panel-grid">
      <DrivingCard {...props} />
      <div className="info-card">
        <h4>Your licenses</h4>
        {held.length === 0 ? (
          <p className="muted small">None yet. Start with a driver's license at 16.</p>
        ) : (
          <ul className="small plain-list">
            {held.map((id) => (
              <li key={id}>
                <strong>{LICENSES[id].label}</strong>{' '}
                <span className={hasLicense(game, id) ? 'muted' : 'negative'}>
                  {hasLicense(game, id) ? `· since age ${l.held[id]}` : `· suspended until ${l.suspended[id]! >= age + 50 ? 'forever' : `age ${l.suspended[id]}`}`}
                </span>
              </li>
            ))}
          </ul>
        )}
        {l.course && (
          <p className="small">
            In {LICENSES[l.course.id].course!.label.toLowerCase()}: {l.course.yearsLeft} year{l.course.yearsLeft === 1 ? '' : 's'} left.
          </p>
        )}
        <p className="muted small">Each exam can be taken once a year. Studying first makes it easier, and every failed try teaches you something.</p>
      </div>
      {LICENSE_GROUPS.map((g) => (
        <div key={g.kind} className="license-group">
          <h4>{g.label}</h4>
          <ul className="job-list">
            {IDS.filter((id) => LICENSES[id].kind === g.kind && LICENSES[id].minAge <= age + 4).map((id) => {
              const d = LICENSES[id]
              const own = hasLicense(game, id)
              const why = own ? null : examProblem(game, id)
              const course = !own && !why && needsCourse(game, id)
              const unlocks = UNLOCKS[id]
              return (
                <li key={id} className={why && !own ? 'locked' : ''}>
                  <div>
                    <strong>{d.label}</strong>
                    {own && <span className="positive small"> · licensed</span>}
                    <div className="muted small">{d.blurb}</div>
                    {unlocks && <div className="muted small">Jobs: {unlocks.join(', ')}</div>}
                    {!own && (
                      <div className="small">
                        {why ??
                          (course
                            ? l.course?.id === id
                              ? 'In the course now'
                              : `First: ${d.course!.label} (${fmtMoney(d.course!.cost)}${d.course!.years ? `, ${d.course!.years} yr` : ''})`
                            : `${pct(passOdds(game, id))} chance to pass · exam ${examFee(game, id) ? fmtMoney(examFee(game, id)) : age < 18 && d.kind === 'driving' ? 'paid by your parents' : 'free'}${l.fails[id] ? ` · failed ${l.fails[id]}×` : ''}`)}
                      </div>
                    )}
                  </div>
                  {!own && !why && (
                    <div className="button-wrap">
                      {course ? (
                        <Btn {...props} action={{ type: 'lic_course', id }} disabled={!!l.course || inSchool || game.money < d.course!.cost} title={inSchool ? 'Not while in college' : undefined}>
                          Enroll
                        </Btn>
                      ) : (
                        <>
                          <Btn {...props} action={{ type: 'lic_study', id }} disabled={l.studied === id}>
                            Study
                          </Btn>
                          <Btn {...props} action={{ type: 'lic_exam', id }} primary disabled={game.money < examFee(game, id)}>
                            Take exam
                          </Btn>
                        </>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

import { inPrison } from '../game/crime'
import {
  CREWS,
  GEAR,
  PRISON_JOBS,
  PRISON_MOVES,
  SKILL_LABELS,
  STREET_CRIMES,
  canExpunge,
  crimeOdds,
  crimeProblem,
  prisonMoves,
  streetOf,
  type CrimeId,
  type GearId,
  type PrisonCrew,
  type PrisonJob,
  type Skill,
} from '../game/streetcrime'
import { fmtMoney } from '../game/util'
import { pct } from './format'
import { Btn } from './ui'
import type { PanelProps } from './Panels'

const CRIME_IDS = Object.keys(STREET_CRIMES) as CrimeId[]
const GEAR_IDS = Object.keys(GEAR) as GearId[]

function Meter({ label, value, bad }: { label: string; value: number; bad?: boolean }) {
  return (
    <div className="crime-meter">
      <span className="muted small meter-label">{label}</span>
      <div className="bar thin">
        <div className={`bar-fill ${bad ? (value >= 60 ? 'low' : value >= 30 ? 'mid' : 'high') : value >= 60 ? 'high' : value >= 30 ? 'mid' : 'low'}`} style={{ width: `${value}%` }} />
      </div>
      <span className="muted small">{value}</span>
    </div>
  )
}

export function CrimePanel(props: PanelProps) {
  return inPrison(props.game) ? <PrisonView {...props} /> : <StreetView {...props} />
}

function StreetView(props: PanelProps) {
  const { game } = props
  const st = streetOf(game)
  const expunge = canExpunge(game)
  return (
    <div className="panel-grid">
      <div className="info-card">
        <h4>Your rep</h4>
        <Meter label="Heat" value={st.heat} bad />
        {(Object.keys(SKILL_LABELS) as Skill[]).map((k) => (
          <Meter key={k} label={SKILL_LABELS[k]} value={st.skills[k]} />
        ))}
        <p className="muted small">
          Heat makes every job riskier and fades each year. {st.parole ? <strong className="negative">You're on parole until age {st.parole.until}: getting caught sends you back.</strong> : null}
          {st.fugitive ? <strong className="negative"> You escaped prison and you're on the run.</strong> : null}
        </p>
        <div className="button-wrap">
          <Btn {...props} action={{ type: 'lay_low' }} disabled={st.heat <= 0}>
            Lay low
          </Btn>
        </div>
      </div>
      <div className="info-card">
        <h4>Gear</h4>
        <ul className="job-list">
          {GEAR_IDS.map((id) => {
            const g = GEAR[id]
            const own = st.gear.includes(id)
            return (
              <li key={id}>
                <div>
                  <strong>{g.label}</strong>
                  {own && <span className="positive small"> · owned</span>}
                  <div className="muted small">{g.blurb}</div>
                </div>
                {!own && (
                  <Btn {...props} action={{ type: 'buy_gear', gear: id }} disabled={game.money < g.cost || game.character.age < 14}>
                    Buy ({fmtMoney(g.cost)})
                  </Btn>
                )}
              </li>
            )
          })}
        </ul>
      </div>
      <div className="info-card span-2">
        <h4>Crimes</h4>
        <ul className="job-list">
          {CRIME_IDS.filter((id) => STREET_CRIMES[id].minAge <= game.character.age + 4).map((id) => {
            const d = STREET_CRIMES[id]
            const why = crimeProblem(game, id)
            return (
              <li key={id} className={why ? 'locked' : ''}>
                <div>
                  <strong>{d.label}</strong>
                  <div className="muted small">{d.blurb}</div>
                  <div className="small">
                    {why ?? `${pct(crimeOdds(game, id))} chance it works · pays ${fmtMoney(d.pay[0])}-${fmtMoney(d.pay[1])} · ${d.years[1] ? `up to ${d.years[1]} year${d.years[1] === 1 ? '' : 's'} if convicted` : 'a fine if caught'}`}
                  </div>
                </div>
                <Btn {...props} action={{ type: 'street_crime', crime: id }} disabled={!!why} danger>
                  Do it
                </Btn>
              </li>
            )
          })}
        </ul>
      </div>
      <div className="info-card span-2">
        <h4>Criminal record</h4>
        {st.record.length === 0 ? (
          <p className="muted small">Clean.</p>
        ) : (
          <ul className="small plain-list">
            {st.record.map((r, i) => (
              <li key={i}>
                Age {r.age}: {r.crime} · {r.outcome}
              </li>
            ))}
          </ul>
        )}
        {(game.flags.criminal_record || game.flags.convicted) && (
          <div className="button-wrap">
            <Btn {...props} action={{ type: 'expunge' }} disabled={!!expunge} title={expunge ?? 'Seal your record so employers can\'t see it'}>
              Get it expunged ($2,500){expunge ? ` · ${expunge.toLowerCase()}` : ''}
            </Btn>
          </div>
        )}
        {st.earned > 0 && <p className="muted small">Taken from street crime so far: {fmtMoney(st.earned)}.</p>}
      </div>
    </div>
  )
}

function PrisonView(props: PanelProps) {
  const { game, run, locked } = props
  const st = streetOf(game)
  const p = st.prison ?? { respect: 10, behavior: 50, job: 'none' as PrisonJob, crew: 'none' as PrisonCrew, stash: 0, escapes: 0 }
  const moves = prisonMoves(game)
  const simple = moves.filter((m) => m !== 'job' && m !== 'crew')
  const left = Number(game.flags.prison_until) - game.character.age
  return (
    <div className="panel-grid">
      <div className="info-card">
        <h4>Inside</h4>
        <p className="small">
          {left} year{left === 1 ? '' : 's'} left for {String(game.flags.convicted ?? 'your crime')}.
          {p.solitary ? <strong className="negative"> You're in solitary.</strong> : null}
        </p>
        <Meter label="Respect" value={p.respect} />
        <Meter label="Behavior" value={p.behavior} />
        <p className="muted small">Behavior of 75+ can get you out early on parole. Respect keeps you safe in the yard.</p>
        {p.stash > 0 && <p className="small">Contraband stash: {fmtMoney(p.stash)} (yours when you get out)</p>}
      </div>
      <div className="info-card">
        <h4>Job and crew</h4>
        <div className="loan-row">
          <span className="small">Job</span>
          <select className="select small" value={p.job} disabled={locked || !moves.includes('job')} onChange={(e) => run({ type: 'prison', move: 'job', job: e.target.value as PrisonJob })}>
            {(Object.keys(PRISON_JOBS) as PrisonJob[]).map((j) => (
              <option key={j} value={j}>
                {PRISON_JOBS[j].label}
                {PRISON_JOBS[j].pay ? ` (${fmtMoney(PRISON_JOBS[j].pay)}/yr)` : ''}
              </option>
            ))}
          </select>
        </div>
        <p className="muted small">{PRISON_JOBS[p.job].blurb}</p>
        <div className="loan-row">
          <span className="small">Crew</span>
          <select className="select small" value={p.crew} disabled={locked || !moves.includes('crew')} onChange={(e) => run({ type: 'prison', move: 'crew', crew: e.target.value as PrisonCrew })}>
            {(Object.keys(CREWS) as PrisonCrew[]).map((c) => (
              <option key={c} value={c}>
                {CREWS[c].label}
              </option>
            ))}
          </select>
        </div>
        <p className="muted small">{CREWS[p.crew].blurb}</p>
      </div>
      <div className="info-card span-2">
        <h4>How you spend this year</h4>
        {simple.length === 0 ? (
          <p className="muted small">Nothing to do in solitary but wait.</p>
        ) : (
          <div className="button-wrap">
            {simple.map((m) => (
              <Btn key={m} {...props} action={{ type: 'prison', move: m }} title={PRISON_MOVES[m].blurb} danger={m === 'escape' || m === 'fight' || m === 'contraband'}>
                {PRISON_MOVES[m].label}
              </Btn>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

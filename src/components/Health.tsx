import { CHECKUP_COST, CONDITIONS, DOCTORS, RECOVERY_PLANS, cancerStage, conditionName, coverage, knownConditions, managedConditions, medsCost, treatmentCost, type DoctorTier, type RecoveryPlan } from '../game/health'
import { fmtMoney } from '../game/util'
import { ActionButton, type PanelProps } from './Panels'

export function HealthPanel(props: PanelProps) {
  const { game } = props
  const known = knownConditions(game)
  const managed = managedConditions(game)
  const cover = coverage(game)
  const age = game.character.age
  const checkupCost = age < 18 ? 0 : Math.round(CHECKUP_COST * (1 - cover.share))
  if (game.vampire) return <p className="muted">Vampires don't get sick. Your body heals itself.</p>
  return (
    <div className="panel-grid">
      <div className="info-card">
        <h4>Your health</h4>
        <p className="small">
          Health {game.stats.health}% · {known.length ? `${known.length} condition${known.length > 1 ? 's' : ''}` : 'no known conditions'}
        </p>
        <p className="muted small">{cover.who}.</p>
        <div className="button-wrap">
          <ActionButton {...props} action={{ type: 'checkup' }} label={checkupCost ? `Checkup (${fmtMoney(checkupCost)})` : 'Checkup'} disabled={game.money < checkupCost} title="Finds hidden problems early, when they're easiest to treat." />
          <ActionButton {...props} action={{ type: 'therapy' }} label={age < 8 ? 'See a therapist (age 8+)' : 'See a therapist'} disabled={age < 8} />
        </div>
        {game.remission && (
          <p className="small positive">
            In remission since age {game.remission.since}. {Math.max(0, 5 - (age - game.remission.since))} more year{5 - (age - game.remission.since) === 1 ? '' : 's'} without it coming back and you're cured. A yearly checkup catches a relapse early.
          </p>
        )}
      </div>
      {game.recovery && (
        <div className="info-card">
          <h4>Recovering from {game.recovery.what}</h4>
          <p className="muted small">
            About {game.recovery.years} more year{game.recovery.years === 1 ? '' : 's'} to go. Recovery is hard on your mood and your work; better care gets you back sooner.
          </p>
          <div className="button-wrap">
            {(Object.keys(RECOVERY_PLANS) as RecoveryPlan[]).map((p) => {
              const cost = Math.round(RECOVERY_PLANS[p].cost * (1 - cover.share))
              return (
                <button
                  key={p}
                  className={`btn small${game.recovery!.plan === p ? ' primary' : ''}`}
                  disabled={props.locked || game.recovery!.plan === p}
                  title={RECOVERY_PLANS[p].blurb}
                  onClick={() => props.run({ type: 'recovery_plan', plan: p })}
                >
                  {RECOVERY_PLANS[p].label} ({cost ? `${fmtMoney(cost)}/yr` : 'free'})
                </button>
              )
            })}
          </div>
        </div>
      )}
      {managed.length > 0 && (
        <div className="info-card">
          <h4>Under control</h4>
          <ul className="small">
            {managed.map((c) => (
              <li key={c.id}>
                {conditionName(c).replace(/^\w/, (x) => x.toUpperCase())} <span className="muted">· since age {c.since}{CONDITIONS[c.kind].progressive ? ' · slowly getting worse' : ''}</span>
              </li>
            ))}
          </ul>
          <p className="muted small">
            Ongoing care costs about {fmtMoney(medsCost(game))} a year after insurance. Flare-ups happen now and then, and if you can't pay, your care stops.
          </p>
        </div>
      )}
      <div className="info-card">
        <h4>See a doctor</h4>
        {known.length === 0 && <p className="muted small">Nothing to treat right now.</p>}
        {known.map((c) => {
          const d = CONDITIONS[c.kind]
          return (
            <div key={c.id} className="sub-section">
              <p className="small">
                <strong>{conditionName(c).replace(/^\w/, (x) => x.toUpperCase())}</strong>{' '}
                <span className="muted">
                  · since age {c.since}
                  {c.untreated ? ` · ${c.untreated} yr untreated` : ''}
                  {d.deadly ? ' · can be deadly' : ''}
                  {d.chronic ? ' · needs ongoing care' : ''}
                  {c.kind === 'cancer' ? ` · stage ${cancerStage(c)}` : ''}
                </span>
              </p>
              <div className="button-wrap">
                {(Object.keys(DOCTORS) as DoctorTier[]).map((t) => {
                  const cost = treatmentCost(game, c, t)
                  return (
                    <ActionButton
                      key={t}
                      {...props}
                      action={{ type: 'treat', conditionId: c.id, tier: t }}
                      label={`${DOCTORS[t].label} (${cost ? fmtMoney(cost) : 'free'})`}
                      title={DOCTORS[t].blurb}
                      disabled={game.money < cost}
                    />
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

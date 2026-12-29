import { BURNS, MILESTONES, RAISE_STAKES, isMoon, moonBurn, moonOf, moonValue, nextMilestone, raiseOdds, raiseProblem, type Burn } from '../game/moonshot'
import type { Business } from '../game/types'
import { compact, pct, type ScreenProps } from './format'
import { Bar, Btn } from './ui'

/** A moonshot's milestone road, spending pace, business lines and funding rounds. */
export function MoonshotView(props: ScreenProps & { b: Business }) {
  const { game, run, locked, b } = props
  if (!isMoon(b.type)) return null
  const mo = b.moon ?? moonOf({ ...b })
  const next = nextMilestone(b)
  const why = raiseProblem(game, b.id)
  return (
    <div className="sub-section">
      <h5>The road</h5>
      <p className="muted small">
        Spend enough to be ready, then try. A try works or it doesn't; a failure costs about 40% of the work, but each failure teaches you something. Investors value the company on the milestones it
        has hit until its sales catch up.
      </p>
      <ol className="small">
        {MILESTONES[b.type].map((m) => {
          const done = mo.done.includes(m.id)
          const now = next?.id === m.id
          return (
            <li key={m.id} className={done ? 'positive' : now ? '' : 'muted'}>
              <strong>{m.label}</strong>
              {done ? ' ✓' : ''} · {compact(m.cost)} to try, about {pct(m.odds)} to work · worth ~{compact(m.value)}
              {m.stream ? ` · opens: ${m.stream.label}` : ''}
              <br />
              <span className="muted">{m.blurb}</span>
              {now && (
                <>
                  <Bar value={(mo.spent / m.cost) * 100} kind="mid" />
                  <span className="muted">
                    {compact(mo.spent)} of {compact(m.cost)} spent
                    {mo.fails ? ` · ${mo.fails} failed tr${mo.fails === 1 ? 'y' : 'ies'} so far` : ''}
                  </span>
                </>
              )}
            </li>
          )
        })}
      </ol>
      <p className="small">
        Investors value it at about <strong>{compact(moonValue(b))}</strong> on the story so far. Research spending this year: {compact(moonBurn(b))}.
      </p>
      <div className="button-wrap">
        <select className="select small" value={mo.burn} disabled={locked} onChange={(e) => run({ type: 'moon_burn', id: b.id, burn: e.target.value as Burn })}>
          {(Object.keys(BURNS) as Burn[]).map((k) => (
            <option key={k} value={k}>
              Pace: {BURNS[k].label}
            </option>
          ))}
        </select>
        <span className="muted small">{BURNS[mo.burn].blurb}</span>
      </div>
      {mo.streams.length > 0 && (
        <>
          <h5>Business lines</h5>
          <ul className="small plain-list">
            {mo.streams.map((x) => (
              <li key={x.label}>
                {x.label}: {compact(x.revenue)} a year (room to grow to {compact(x.cap)})
              </li>
            ))}
          </ul>
        </>
      )}
      <h5>Raise money</h5>
      <p className="muted small">
        Venture funds buy new shares, so the cash goes into the company and everyone's stake shrinks. Each milestone makes investors keener. Odds this year: {pct(raiseOdds(b))}.
      </p>
      <div className="button-wrap">
        {RAISE_STAKES.map((st) => (
          <Btn key={st} {...props} action={{ type: 'moon_raise', id: b.id, stake: st }} disabled={!!why} title={why ?? undefined}>
            Sell {pct(st)}
          </Btn>
        ))}
        {why && <span className="muted small">{why}</span>}
      </div>
    </div>
  )
}

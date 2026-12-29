import { isSolo } from '../game/athlete'
import { AGENTS, SCHEDULES, CHESS_SCHEDULE_BLURB, SERIES, agentName, broadcastOffers, dealsTotal, payDriverCost, seatCost, type AgentTier, type Schedule, type Series } from '../game/pro'
import { compact, pct, type ScreenProps } from './format'
import { Btn } from './ui'

/** Agents, contracts, sponsors, tours, F1 seats and the broadcast booth. */
export function ProCareer(props: ScreenProps) {
  const { game, run, locked } = props
  const a = game.athlete
  if (!a) return null
  const age = game.character.age
  const solo = isSolo(a.sport)
  const pro = a.stage === 'pro'
  const touring = (a.sport === 'f1' && !!a.series) || (a.sport === 'mma' && !!a.record)
  const showBiz = pro || touring || a.stage === 'retired' || (a.deals?.length ?? 0) > 0
  const f1Next: Series[] =
    a.sport === 'f1' && !pro && age >= 15 ? (['F4', 'F3', 'F2'] as Series[]).filter((x) => !a.series || ['F4', 'F3', 'F2'].indexOf(x) >= ['F4', 'F3', 'F2'].indexOf(a.series)) : []
  if (!showBiz && !f1Next.length) return null
  const booth = a.stage === 'retired' ? broadcastOffers(game, a) : []
  return (
    <div className="info-card span-2">
      <h4>The business side</h4>
      {a.stage !== 'retired' && (
        <div className="button-wrap">
          <select className="select small" value={a.agent ?? 'none'} disabled={locked} onChange={(e) => run({ type: 'pro_agent', tier: e.target.value as AgentTier })}>
            <option value="none">No agent</option>
            {(Object.keys(AGENTS) as Exclude<AgentTier, 'none'>[]).map((k) => (
              <option key={k} value={k} disabled={k === 'super' && a.skill < 75 && game.renown.fame < 40}>
                {AGENTS[k].label}: {agentName(a.sport, k)} ({pct(AGENTS[k].fee)} of salary, 15% of sponsors)
              </option>
            ))}
          </select>
          <span className="muted small">{a.agent && a.agent !== 'none' ? AGENTS[a.agent].blurb : 'Without an agent you keep every dollar, but get smaller contracts and fewer sponsors.'}</span>
        </div>
      )}

      {pro && !solo && a.contract && (
        <p className="small">
          {a.team}: {compact(a.contract.salary)} a year, {a.contract.yearsLeft} year{a.contract.yearsLeft === 1 ? '' : 's'} left
          {a.contract.guaranteed !== undefined ? ` · ${pct(a.contract.guaranteed)} guaranteed` : ''}
          {a.contract.noTrade ? ' · no-trade clause' : ''}
        </p>
      )}
      {pro && !solo && (
        <div className="button-wrap">
          <Btn {...props} action={{ type: 'pro_holdout' }}>
            Hold out for a new deal
          </Btn>
          <Btn {...props} action={{ type: 'pro_trade' }}>
            Ask for a trade
          </Btn>
        </div>
      )}
      {(a.offers?.length ?? 0) > 0 && (
        <>
          <h5>Contract offers</h5>
          <ul className="small plain-list">
            {a.offers!.map((o, i) => (
              <li key={o.team + i}>
                <strong>{o.team}</strong>: {o.years} years, {compact(o.salary)} a year ({compact(o.salary * o.years)} total)
                {o.bonus ? `, ${compact(o.bonus)} signing bonus` : ''} · {pct(o.guaranteed)} guaranteed{o.noTrade ? ' · no-trade clause' : ''}{' '}
                <Btn {...props} action={{ type: 'pro_sign', i }} primary={i === 0}>
                  Sign
                </Btn>
              </li>
            ))}
          </ul>
        </>
      )}

      {solo && (pro || touring) && a.sport !== 'f1' && (
        <div className="button-wrap">
          <select className="select small" value={a.schedule ?? 'normal'} disabled={locked} onChange={(e) => run({ type: 'pro_schedule', schedule: e.target.value as Schedule })}>
            {(Object.keys(SCHEDULES) as Schedule[]).map((k) => (
              <option key={k} value={k}>
                Schedule: {SCHEDULES[k].label}
              </option>
            ))}
          </select>
          <span className="muted small">{a.sport === 'chess' ? CHESS_SCHEDULE_BLURB[a.schedule ?? 'normal'] : SCHEDULES[a.schedule ?? 'normal'].blurb}</span>
        </div>
      )}
      {a.belts && a.belts.length > 0 && <p className="small">Belts: {a.belts.join(', ')}</p>}
      {(a.costs ?? 0) > 0 && (
        <p className="muted small">
          Last year you paid {compact(a.costs!)} for your agent, coaches{a.sport === 'golf' ? ', caddie' : ''} and travel.
        </p>
      )}

      {a.sport === 'f1' && (
        <>
          <h5>The road to F1</h5>
          <p className="muted small">
            {a.series ? `You race in ${SERIES[a.series].label}${a.team && pro ? ` for ${a.team}` : ''}. ` : 'You race karts. '}
            Junior seats cost money; sponsors cover more of it the faster you are. Finish top 3 and a team in the next series calls. F2 champions get looked at for F1, or you can bring a sponsor check
            and buy a seat at a backmarker team.
          </p>
          <div className="button-wrap">
            {f1Next.map((x) => (
              <Btn key={x} {...props} action={{ type: 'pro_seat', series: x }} disabled={game.money < seatCost(a, x) || x === a.series}>
                {SERIES[x].label} seat ({seatCost(a, x) ? compact(seatCost(a, x)) : 'free'})
              </Btn>
            ))}
            {a.series === 'F2' && !pro && (
              <Btn {...props} action={{ type: 'pro_pay_f1' }} disabled={a.skill < 62 || game.money < payDriverCost(a)}>
                Buy an F1 seat ({compact(payDriverCost(a))})
              </Btn>
            )}
          </div>
        </>
      )}

      {((a.deals?.length ?? 0) > 0 || (a.dealOffers?.length ?? 0) > 0) && <h5>Sponsors</h5>}
      {(a.deals?.length ?? 0) > 0 && (
        <ul className="small plain-list">
          {a.deals!.map((d) => (
            <li key={d.brand}>
              <strong>{d.brand}</strong> ({d.category}) · {compact(d.yearly)} a year · {d.lifetime ? 'for life' : `${d.years} year${d.years === 1 ? '' : 's'} left`}{' '}
              <Btn {...props} action={{ type: 'pro_drop_deal', brand: d.brand }} danger>
                Drop
              </Btn>
            </li>
          ))}
          <li className="muted">Total: {compact(dealsTotal(a))} a year</li>
        </ul>
      )}
      {(a.dealOffers?.length ?? 0) > 0 && (
        <ul className="small plain-list">
          {a.dealOffers!.map((d, i) => (
            <li key={d.brand + i}>
              Offer: <strong>{d.brand}</strong> ({d.category}) · {compact(d.yearly)} a year · {d.lifetime ? 'lifetime deal' : `${d.years} years`}{' '}
              <Btn {...props} action={{ type: 'pro_deal', i }} primary>
                Sign
              </Btn>
            </li>
          ))}
        </ul>
      )}

      {a.stage === 'retired' && (
        <>
          <h5>The broadcast booth</h5>
          {a.broadcast ? (
            <p className="small">
              Analyst at {a.broadcast.network}, {compact(a.broadcast.salary)} a year.{' '}
              <Btn {...props} action={{ type: 'pro_broadcast', network: null }} danger>
                Leave
              </Btn>
            </p>
          ) : booth.length ? (
            <ul className="small plain-list">
              {booth.map((o) => (
                <li key={o.network}>
                  {o.network}: {compact(o.salary)} a year{' '}
                  <Btn {...props} action={{ type: 'pro_broadcast', network: o.network }}>
                    Take the job
                  </Btn>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">Networks want famous names. Win more, or get more famous, and they'll call.</p>
          )}
        </>
      )}
    </div>
  )
}

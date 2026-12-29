import { useState } from 'react'
import { AmountPick } from './AmountPick'
import {
  LOBBY_AMOUNTS,
  PROPOSE_COST,
  RULES,
  RULE_IDS,
  billImpact,
  goodFor,
  leanLabel,
  lobbyProblem,
  passChance,
  proposeProblem,
  regulationOf,
  ruleImpact,
  ruleOn,
  touches,
  type RuleId,
} from '../game/regulation'
import { compact, pct } from './format'
import type { PanelProps } from './Panels'
import { Btn } from './ui'

/** Who a rule touches among your companies, and roughly what it's worth to them a year. */
function Mine({ game, rule }: { game: PanelProps['game']; rule: RuleId }) {
  const hit = game.businesses.filter((b) => touches(rule, b.type))
  if (!hit.length) return <span className="muted">None of your companies</span>
  return (
    <>
      {hit.map((b, i) => {
        const v = ruleImpact(b, rule)
        return (
          <span key={b.id}>
            {i > 0 && ', '}
            {b.name}
            {v !== 0 && (
              <span className={v > 0 ? 'positive' : 'negative'}>
                {' '}
                ({v > 0 ? '+' : '-'}
                {compact(Math.abs(v))}/yr)
              </span>
            )}
          </span>
        )
      })}
    </>
  )
}

/** Bills up for a vote this year, rules in force, and your own bill. */
export function Lobbying(props: PanelProps) {
  const { game } = props
  const reg = regulationOf(game)
  const [amount, setAmount] = useState(LOBBY_AMOUNTS[1])
  const [pick, setPick] = useState<RuleId>(RULE_IDS[0])
  const mineTypes = new Set(game.businesses.map((b) => b.type))
  const relevant = RULE_IDS.filter((id) => [...mineTypes].some((t) => touches(id, t)))
  const pWhy = proposeProblem(game, pick)
  return (
    <>
      <div className="info-card span-2">
        <h4>Bills in Washington</h4>
        <p className="muted small">
          Each year a few bills come up that could change the rules for whole industries. They're voted on at your next birthday. Pay lobbyists to push one either way: money helps less the more you
          spend, and works better with influence, close friends in politics, your own lobbying firm and a seat in Congress. A president can veto a bill outright.
        </p>
        {!reg.bills.length && <p className="muted small">Nothing on the floor yet. Bills come up at your birthday.</p>}
        <div className="button-wrap">
          <span className="small">Lobbying budget</span>
          <AmountPick amounts={LOBBY_AMOUNTS} value={amount} onChange={setAmount} />
        </div>
        <ul className="job-list">
          {reg.bills.map((b) => {
            const r = RULES[b.rule]
            const why = lobbyProblem(game, b.rule, amount)
            const impact = billImpact(game, b)
            return (
              <li key={b.rule}>
                <div className="small">
                  <strong>
                    {b.enact ? 'Make law' : 'Repeal'}: {r.label}
                  </strong>
                  {b.yours && <span className="chip new">your bill</span>}
                  <div className="muted">
                    {r.blurb} {r.who}, {leanLabel(r)}.
                  </div>
                  <div>
                    Chance it passes: <strong>{pct(passChance(game, b))}</strong>
                    {b.spent !== 0 && (
                      <span className="muted">
                        {' '}
                        · you've spent {compact(Math.abs(b.spent))} to {b.spent > 0 ? 'pass' : 'kill'} it
                      </span>
                    )}
                    {impact !== 0 && (
                      <span className={impact > 0 ? 'positive' : 'negative'}>
                        {' '}
                        · if it passes, your companies {impact > 0 ? 'gain' : 'lose'} about {compact(Math.abs(impact))} a year
                      </span>
                    )}
                  </div>
                  <div className="muted">
                    Touches: <Mine game={game} rule={b.rule} />
                  </div>
                </div>
                <span className="button-wrap">
                  <Btn {...props} action={{ type: 'reg_lobby', rule: b.rule, amount, pass: true }} disabled={!!why} title={why ?? undefined}>
                    Push to pass
                  </Btn>
                  <Btn {...props} action={{ type: 'reg_lobby', rule: b.rule, amount, pass: false }} disabled={!!why} title={why ?? undefined}>
                    Push to kill
                  </Btn>
                </span>
              </li>
            )
          })}
        </ul>
        <h5>Get your own bill introduced</h5>
        <div className="button-wrap">
          <select className="select small" value={pick} onChange={(e) => setPick(e.target.value as RuleId)}>
            {RULE_IDS.map((id) => (
              <option key={id} value={id}>
                {ruleOn(game, id) ? 'Repeal' : 'Make law'}: {RULES[id].label}
              </option>
            ))}
          </select>
          <Btn {...props} action={{ type: 'reg_propose', rule: pick }} disabled={!!pWhy} title={pWhy ?? undefined}>
            Find a sponsor ({compact(PROPOSE_COST)})
          </Btn>
        </div>
        <p className="muted small">{pWhy ?? 'It comes up for a vote next year, with a small head start because you wrote it.'}</p>
      </div>

      <div className="info-card span-2">
        <h4>Rules for your industries</h4>
        {!relevant.length && <p className="muted small">None of the tracked rules touch your companies yet.</p>}
        <ul className="small plain-list">
          {relevant.map((id) => {
            const on = ruleOn(game, id)
            const good = [...mineTypes].reduce((s, t) => s + goodFor(id, t), 0)
            return (
              <li key={id}>
                <strong>{RULES[id].label}</strong> <span className={`chip${on ? ' new' : ''}`}>{on ? 'law' : 'not law'}</span>{' '}
                <span className={good > 0 ? 'positive' : good < 0 ? 'negative' : 'muted'}>{good > 0 ? 'good for you' : good < 0 ? 'bad for you' : 'mixed'}</span>
                <div className="muted">
                  {RULES[id].blurb} Touches: <Mine game={game} rule={id} />
                </div>
              </li>
            )
          })}
        </ul>
        {reg.rules.some((id) => !relevant.includes(id)) && (
          <p className="muted small">
            Also law:{' '}
            {reg.rules
              .filter((id) => !relevant.includes(id))
              .map((id) => RULES[id].label.toLowerCase())
              .join('; ')}
            .
          </p>
        )}
        {reg.past.length > 0 && (
          <p className="muted small">
            Recent votes:{' '}
            {reg.past
              .slice(-5)
              .reverse()
              .map((p) => `${p.passed ? 'passed' : 'failed'} at ${p.age}: ${p.enact ? '' : 'repeal '}${RULES[p.rule].label.toLowerCase()}`)
              .join('; ')}
            . Lobbying spent all time: {compact(reg.spentTotal)}.
          </p>
        )}
      </div>
    </>
  )
}

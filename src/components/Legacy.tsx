import { useState } from 'react'
import { CHARITY_SHARES, SPLIT_LABELS, WILL_COST, heirCandidates, mainHeir, planEstate, successors, type EstatePlan } from '../game/legacy'
import type { GameState, Will } from '../game/types'
import { fmtMoney } from '../game/util'
import { compact, pct, type ScreenProps } from './format'
import { Btn } from './ui'

function HeirTable({ plan }: { plan: EstatePlan }) {
  if (!plan.heirs.length) return <p className="muted small">You have no family to leave anything to. It would all go to the state.</p>
  return (
    <div className="table-wrap">
    <table className="stock-table small">
      <thead>
        <tr>
          <th>Heir</th>
          <th>Cash & investments</th>
          <th>Left to them by name</th>
          <th>Total</th>
        </tr>
      </thead>
      <tbody>
        {plan.heirs.map((h) => (
          <tr key={h.id}>
            <td>
              {h.name} <span className="muted">({h.relation === 'aunt_uncle' ? 'aunt/uncle' : h.relation}, {h.age})</span>
            </td>
            <td>{compact(h.cash)}</td>
            <td>{h.bequests.length ? h.bequests.join(', ') : <span className="muted">-</span>}</td>
            <td>
              <strong>{compact(h.total)}</strong>
              {h.owes > 0 && <span className="negative"> (owes {compact(h.owes)} tax)</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  )
}

/** Writing a will and seeing who'd get what. Lives in Taxes & estate. */
export function WillEditor(props: ScreenProps) {
  const { game } = props
  const heirs = heirCandidates(game)
  const current = game.will
  const [draft, setDraft] = useState<Omit<Will, 'written'>>(() => ({
    mainHeir: current?.mainHeir ?? mainHeir(game)?.id ?? null,
    split: current?.split ?? 'spouse',
    charity: current?.charity ?? 0,
  }))
  const plan = planEstate({ ...game, will: { ...draft, written: game.character.age } })
  const changed = !current || current.mainHeir !== draft.mainHeir || current.split !== draft.split || current.charity !== draft.charity
  const cost = game.pros.lawyer ? 0 : WILL_COST
  return (
    <>
      <h4>Your will</h4>
      <p className="muted small">
        {current
          ? `You wrote this will at age ${current.written}.`
          : 'You have no will. If you died today, your spouse would get half the cash, your kids would split the rest, and your eldest would get everything else. Probate would cost more, and the family might fight over it.'}{' '}
        When you die you can carry on as one of your children with whatever they inherit.
      </p>
      {heirs.length > 0 && (
        <div className="button-wrap">
          <label className="small">
            Main heir{' '}
            <select className="select small" value={draft.mainHeir ?? ''} onChange={(e) => setDraft({ ...draft, mainHeir: e.target.value || null })}>
              {heirs.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.firstName} ({r.relation}, {r.age})
                </option>
              ))}
            </select>
          </label>
          <label className="small">
            Cash split{' '}
            <select className="select small" value={draft.split} onChange={(e) => setDraft({ ...draft, split: e.target.value as Will['split'] })}>
              {(Object.keys(SPLIT_LABELS) as Will['split'][]).map((k) => (
                <option key={k} value={k}>
                  {SPLIT_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="small">
            To charity{' '}
            <select className="select small" value={draft.charity} onChange={(e) => setDraft({ ...draft, charity: Number(e.target.value) })}>
              {CHARITY_SHARES.map((c) => (
                <option key={c} value={c}>
                  {pct(c)}
                </option>
              ))}
            </select>
          </label>
          <Btn {...props} action={{ type: 'write_will', will: draft }} disabled={!changed || game.character.age < 18 || game.money < cost} primary>
            {current ? 'Rewrite will' : 'Write will'} {cost ? `(${compact(cost)})` : '(free with your lawyer)'}
          </Btn>
        </div>
      )}
      <p className="muted small">
        Estate {fmtMoney(Math.max(0, plan.gross))} · tax {fmtMoney(plan.tax)} · probate {fmtMoney(plan.probate)}
        {plan.charity ? ` · charity ${fmtMoney(plan.charity)}` : ''}
        {game.foundation && plan.charity ? ` (goes to ${game.foundation.name})` : ''}. Companies go to the heir you named for them in Business, everything else to the main heir.
      </p>
      <HeirTable plan={plan} />
    </>
  )
}

/** The death screen's "carry on as" choices. */
export function Succession({ game, onContinue }: { game: GameState; onContinue: (childId: string) => void }) {
  const kids = successors(game)
  if (!kids.length) return null
  const plan = planEstate(game)
  return (
    <div className="succession">
      <h3>Carry on the family</h3>
      <p className="muted small">Play on as one of your children. They keep what they inherit, and the world carries on where you left it.</p>
      <ul className="slot-list">
        {kids.map((k) => {
          const h = plan.heirs.find((x) => x.id === k.id)
          return (
            <li key={k.id} className="slot-row">
              <span>
                <strong>
                  {k.firstName} {k.lastName}
                </strong>{' '}
                <span className="muted small">
                  {k.gender === 'male' ? 'son' : 'daughter'}, {k.age} · inherits {compact(h?.total ?? 0)}
                  {h?.bequests.length ? ` incl. ${h.bequests.join(', ')}` : ''}
                </span>
              </span>
              <button className="btn small primary" onClick={() => onContinue(k.id)}>
                Play as {k.firstName}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function FamilyTree({ game }: { game: GameState }) {
  const a = game.legacy.ancestors
  if (!a.length) return null
  return (
    <div className="family-tree">
      <h4>
        The {game.character.lastName} family · generation {game.legacy.generation}
      </h4>
      <ul className="small">
        {a.map((x, i) => (
          <li key={i}>
            <strong>{x.name}</strong> ({x.born}-{x.died}) · {x.occupation} · died of {x.cause} at {x.age} · left {compact(x.netWorth)}
          </li>
        ))}
      </ul>
      {game.legacy.inherited > 0 && <p className="muted small">Inherited down the line so far: {fmtMoney(game.legacy.inherited)}.</p>}
    </div>
  )
}

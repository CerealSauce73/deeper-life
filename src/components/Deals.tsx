import { useState } from 'react'
import { DIVISION_SHARES, divisionProblem, mergeProblem } from '../game/mergers'
import type { Business } from '../game/types'
import { compact, type ScreenProps } from './format'
import { Btn } from './ui'

type Props = ScreenProps & { b: Business }

/** Merge another of your companies into this one, or sell part of it. */
export function DealsBox(props: Props) {
  const { game, b } = props
  const siblings = game.businesses.filter((x) => x.id !== b.id && x.type === b.type)
  const [other, setOther] = useState(siblings[0]?.id ?? '')
  const pick = siblings.some((x) => x.id === other) ? other : siblings[0]?.id
  const mergeWhy = pick ? mergeProblem(game, b.id, pick) : null
  const [share, setShare] = useState(DIVISION_SHARES[0])
  const divWhy = divisionProblem(game, b.id, share)
  if (!siblings.length && divWhy?.startsWith('Needs')) return null
  return (
    <div className="sub-section">
      <h5>Deals</h5>
      {siblings.length > 0 && (
        <div className="button-wrap">
          <span className="small">Merge into {b.name}:</span>
          <select className="select small" value={pick} onChange={(e) => setOther(e.target.value)}>
            {siblings.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} ({compact(x.value)})
              </option>
            ))}
          </select>
          <Btn {...props} action={{ type: 'merge_own', businessId: b.id, otherId: pick! }} disabled={!!mergeWhy} title={mergeWhy ?? 'Owners of each get a slice of the combined company by value'}>
            Merge
          </Btn>
        </div>
      )}
      {!divWhy?.startsWith('Needs') && (
        <div className="button-wrap">
          <span className="small">Sell a division:</span>
          <select className="select small" value={share} onChange={(e) => setShare(Number(e.target.value))}>
            {DIVISION_SHARES.map((x) => (
              <option key={x} value={x}>
                {Math.round(x * 100)}% of locations (about {compact(Math.max(0, b.value - Math.max(0, b.cash)) * x)})
              </option>
            ))}
          </select>
          <Btn {...props} action={{ type: 'sell_division', businessId: b.id, share }} disabled={!!divWhy} title={divWhy ?? 'The buyer pays the company in cash'}>
            Sell
          </Btn>
        </div>
      )}
      <p className="muted small">
        Buy competitors on the Operations tab. Big deals in a concentrated market go to antitrust review. Selling a division is for good; a spin-off keeps it in the family as its own company.
      </p>
    </div>
  )
}

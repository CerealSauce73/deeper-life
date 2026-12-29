import { useState } from 'react'
import { LUXURY } from '../game/luxury'
import { FLEET_CATS, PERSONAL_SHARES, buyProblem, fleetOf, fleetValue, imputedOf, runningCost, transferProblem } from '../game/fleetco'
import { cashFor } from '../game/divisions'
import type { Business } from '../game/types'
import { compact, pct, type ScreenProps } from './format'
import { Btn, ConfirmBtn } from './ui'

type Props = ScreenProps & { b: Business }

const CAT_LABEL: Record<string, string> = { plane: 'Aircraft', boat: 'Yachts and boats', car: 'Cars', art: 'Art' }

/** Jets, yachts, cars and art the company owns, on its balance sheet. */
export function CompanyAssets(props: Props) {
  const { game, b } = props
  const cash = cashFor(game, b)
  const [cat, setCat] = useState<string>('plane')
  const defs = Object.entries(LUXURY)
    .filter(([, d]) => d.category === cat)
    .sort((x, y) => x[1].price - y[1].price)
  const [kind, setKind] = useState('')
  const pick = defs.some(([id]) => id === kind) ? kind : defs[0]?.[0]
  const mine = game.lifestyle.items.filter((i) => (FLEET_CATS as readonly string[]).includes(i.category) && !i.hot)
  const [item, setItem] = useState('')
  const itemPick = mine.some((i) => i.id === item) ? item : mine[0]?.id
  const fleet = fleetOf(b)
  const buyWhy = pick ? buyProblem(game, b, pick, cash) : 'Nothing to buy'
  const moveWhy = itemPick ? transferProblem(game, b, itemPick, cash) : null

  return (
    <div className="sub-section">
      <h5>Company aircraft, yachts, cars and art</h5>
      <p className="muted small">
        The company pays for them and their running costs, and they sit on its balance sheet. Your personal use is a perk taxed as your income; public companies
        disclose it, and shareholders grumble when it gets lavish.
      </p>
      {fleet.length > 0 && (
        <div className="table-wrap">
          <table className="stock-table small">
            <thead>
              <tr>
                <th>Asset</th>
                <th className="num">Worth</th>
                <th className="num">Cost to run</th>
                <th>Your personal use</th>
                <th className="num">Taxed perk</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {fleet.map((x) => (
                <tr key={x.id}>
                  <td>{x.name}</td>
                  <td className="num">{compact(x.value)}</td>
                  <td className="num">{compact(runningCost(x))}/yr</td>
                  <td>
                    <select
                      className="select small"
                      value={x.personal}
                      disabled={props.locked}
                      onChange={(e) => props.run({ type: 'cfa_personal', businessId: b.id, id: x.id, share: Number(e.target.value) })}
                    >
                      {PERSONAL_SHARES.map((p) => (
                        <option key={p} value={p}>
                          {p === 0 ? 'Business only' : pct(p)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="num">{compact(imputedOf(x, 0))}</td>
                  <td>
                    <div className="button-wrap">
                      <Btn {...props} action={{ type: 'cfa_sell', businessId: b.id, id: x.id, toMe: true }} disabled={game.money < x.value} title={`Buy it from the company for ${compact(x.value)}`}>
                        Buy it myself
                      </Btn>
                      <ConfirmBtn {...props} action={{ type: 'cfa_sell', businessId: b.id, id: x.id, toMe: false }} confirm="Sell it?" title="Sell it on the market at about 95% of its worth">
                        Sell
                      </ConfirmBtn>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">On the books at {compact(fleetValue(b))}. Last year's taxed perk: {compact(b.perkIncome ?? 0)}.</p>
        </div>
      )}
      <div className="button-wrap">
        <span className="small">Buy for the company:</span>
        <select className="select small" value={cat} onChange={(e) => setCat(e.target.value)}>
          {FLEET_CATS.filter((c) => c !== 'art').map((c) => (
            <option key={c} value={c}>
              {CAT_LABEL[c]}
            </option>
          ))}
        </select>
        <select className="select small" value={pick} onChange={(e) => setKind(e.target.value)}>
          {defs.map(([id, d]) => (
            <option key={id} value={id}>
              {d.make} {d.name} ({compact(d.price)})
            </option>
          ))}
        </select>
        <Btn {...props} action={{ type: 'cfa_buy', businessId: b.id, kind: pick! }} disabled={!!buyWhy} title={buyWhy ?? 'Paid from company cash'}>
          Buy
        </Btn>
      </div>
      {mine.length > 0 && (
        <div className="button-wrap">
          <span className="small">Sell one of yours to the company:</span>
          <select className="select small" value={itemPick} onChange={(e) => setItem(e.target.value)}>
            {mine.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} ({compact(i.value)})
              </option>
            ))}
          </select>
          <Btn {...props} action={{ type: 'cfa_transfer', businessId: b.id, itemId: itemPick! }} disabled={!!moveWhy} title={moveWhy ?? 'The company pays you what it is worth today'}>
            Move to company
          </Btn>
        </div>
      )}
    </div>
  )
}

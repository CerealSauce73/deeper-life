import { useState } from 'react'
import { DILIGENCE, SECONDARY_DISCOUNT, STAGES, angelValue, diligenceCost, readLabel, type DiligenceLevel } from '../game/angel'
import type { AngelDeal } from '../game/types'
import { fmtMoney } from '../game/util'
import { compact, pct, type ScreenProps } from './format'
import { Btn } from './ui'

/** Check sizes from the deal's minimum up to its maximum. */
function checkSizes(d: AngelDeal): number[] {
  const out = [d.minCheck]
  for (const m of [2, 5, 10, 25, 50, 100]) if (d.minCheck * m < d.maxCheck) out.push(d.minCheck * m)
  out.push(d.maxCheck)
  return [...new Set(out)]
}

function DealCard(props: ScreenProps & { d: AngelDeal }) {
  const { game, d } = props
  const sizes = checkSizes(d)
  const [amount, setAmount] = useState(sizes[0])
  const label = readLabel(d.read)
  return (
    <li className="re-card">
      <h4>
        {d.name} <span className="chip">{STAGES[d.stage].label}</span>
      </h4>
      <p className="muted small">{d.pitch}</p>
      <p className="small">
        Valued at <strong>{compact(d.valuation)}</strong> · checks {compact(d.minCheck)} to {compact(d.maxCheck)}
        <br />
        {d.checked ? `${DILIGENCE[d.checked].label}:` : 'Your read:'}{' '}
        <span className={label === 'Hot' || label === 'Promising' ? 'positive' : label === 'Weak' || label === 'Shaky' ? 'negative' : ''}>{label}</span>
      </p>
      {d.findings && (
        <ul className="findings small">
          {d.findings.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
      {d.checked !== 'full' && (
        <div className="button-wrap">
          {(['quick', 'full'] as DiligenceLevel[])
            .filter((lv) => d.checked !== lv)
            .map((lv) => (
              <Btn
                key={lv}
                {...props}
                action={{ type: 'angel_diligence', dealId: d.id, level: lv }}
                disabled={game.character.age < 18 || game.money < diligenceCost(game, d, lv)}
                title={DILIGENCE[lv].blurb}
              >
                {DILIGENCE[lv].label} ({compact(diligenceCost(game, d, lv))})
              </Btn>
            ))}
        </div>
      )}
      <div className="button-wrap">
        <select className="select small" value={amount} onChange={(e) => setAmount(Number(e.target.value))}>
          {sizes.map((a) => (
            <option key={a} value={a}>
              {compact(a)} for {pct(a / d.valuation, a / d.valuation < 0.01 ? 2 : 1)}
            </option>
          ))}
        </select>
        <Btn {...props} action={{ type: 'angel_invest', dealId: d.id, amount }} disabled={game.character.age < 18 || game.money < amount} primary>
          Invest
        </Btn>
      </div>
    </li>
  )
}

export function Angel(props: ScreenProps) {
  const { game } = props
  const a = game.angel
  const value = angelValue(game)
  return (
    <div className="angel">
      <div className="ratio-grid">
        <div>
          <span className="muted small">Portfolio value</span>
          <strong>{fmtMoney(value)}</strong>
        </div>
        <div>
          <span className="muted small">Put in, all time</span>
          <strong>{fmtMoney(a.invested)}</strong>
        </div>
        <div>
          <span className="muted small">Cashed out</span>
          <strong>{fmtMoney(a.returned)}</strong>
        </div>
        <div>
          <span className="muted small">Exits / failures</span>
          <strong>
            {a.exits} / {a.failures}
          </strong>
        </div>
      </div>
      <p className="muted small">
        Startups raising money this year. Most fail, a few return many times your money. Each year a startup may shut down, raise a new round at a higher
        valuation (your slice shrinks but is worth more), or get bought or go public, which pays you out. Your read on a founder gets sharper with smarts, an
        MBA, a good financial advisor and past wins. Before you invest, you can pay a team to look into a startup: a quick check, or full due diligence that
        gets close to the truth. New deals arrive every birthday.
      </p>
      {!a.deals.length && (
        <p className="muted">No deals right now. New startups pitch you at your next birthday{game.character.age < 18 ? ' after you turn 18' : ''}.</p>
      )}
      <ul className="lux-grid">
        {a.deals.map((d) => (
          <DealCard key={d.id} {...props} d={d} />
        ))}
      </ul>
      {a.stakes.length > 0 && (
        <>
          <h4>Your startups</h4>
          <ul className="biz-list">
            {a.stakes.map((x) => {
              const worth = x.stake * x.valuation
              return (
                <li key={x.id} className="loan-row">
                  <span className="small">
                    <strong>{x.name}</strong>{' '}
                    <span className="muted">
                      · {STAGES[x.stage].label} · since age {x.since} · {x.pitch.toLowerCase()}
                    </span>
                    <br />
                    {pct(x.stake, x.stake < 0.01 ? 2 : 1)} of a {compact(x.valuation)} company = {fmtMoney(worth)}{' '}
                    <span className={worth >= x.invested ? 'positive' : 'negative'}>({(worth / x.invested).toFixed(1)}x)</span>
                  </span>
                  <Btn
                    {...props}
                    action={{ type: 'angel_sell', stakeId: x.id }}
                    title={`Another investor pays ${pct(SECONDARY_DISCOUNT)} of the last valuation`}
                  >
                    Sell for {compact(worth * SECONDARY_DISCOUNT)}
                  </Btn>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}

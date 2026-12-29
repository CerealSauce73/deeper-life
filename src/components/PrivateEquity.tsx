import { useState } from 'react'
import { AmountPick } from './AmountPick'
import { netWorth } from '../game/money'
import {
  GP_COMMIT,
  HURDLE,
  LEVERAGE,
  LP_MIN_WORTH,
  LP_RECORD,
  PLANS,
  activeFund,
  aum,
  buyProblem,
  commitProblem,
  dealTerms,
  dealValue,
  dryPowder,
  lpValue,
  moic,
  nextFundSize,
  numeral,
  peOf,
  peIpoProblem,
  calledOf,
  unfunded,
  raiseProblem,
  recapAmount,
  trackRecord,
  type DealPlan,
  type Leverage,
  type LpOffer,
} from '../game/pe'
import type { Business } from '../game/types'
import { compact, type ScreenProps } from './format'
import { Btn } from './ui'

type Props = ScreenProps & { b: Business }

const x = (m: number) => `${m.toFixed(2)}x`

/** Funds, deal flow and portfolio companies for a private equity firm. */
export function DealsView(props: Props) {
  const { b, game, run, locked } = props
  const pe = peOf(b)
  const [lev, setLev] = useState<Leverage>('mid')
  const now = game.character.birthYear + game.character.age
  const fund = activeFund(game, pe)
  const raise = raiseProblem(game, b)
  const record = trackRecord(game, b)
  const control = b.ceo && !locked
  const open = pe.funds.filter((f) => !f.closed)

  return (
    <div className="pe-view">
      <div className="biz-stats">
        <div>
          <span className="muted small">Assets managed</span>
          <strong>{compact(aum(b))}</strong>
        </div>
        <div>
          <span className="muted small">Companies owned</span>
          <strong>{pe.deals.length}</strong>
        </div>
        <div>
          <span className="muted small">Track record</span>
          <strong>{record === null ? 'None yet' : x(record)}</strong>
        </div>
        <div>
          <span className="muted small">Left to invest</span>
          <strong>{fund ? compact(dryPowder(fund)) : '$0'}</strong>
        </div>
      </div>
      <p className="muted small">
        Raise a fund from pension funds and endowments, buy companies with the fund's money plus debt, and sell them within about five years. The firm earns 2% a
        year on each fund while it invests. It earns 20% of the profits (carried interest) only after the fund's investors get back everything they put in plus 8% a year, then the firm catches up to its full 20%. Each fund lasts ten years.
      </p>

      <div className="sub-section">
        <h5>Funds</h5>
        <div className="finance-row">
          <Btn {...props} action={{ type: 'pe_raise', businessId: b.id }} disabled={!!raise} primary>
            Raise Fund {numeral(pe.funds.length + 1)} ({compact(nextFundSize(game, b))})
          </Btn>
          <span className="muted small">{raise ?? `The firm puts in ${Math.round(GP_COMMIT * 100)}% itself. Better returns mean bigger funds and better odds.`}</span>
        </div>
        {open.map((f) => (
          <div key={f.id} className="loan-row">
            <span className="small">
              <strong>{f.name}</strong> · {compact(f.size)} · {now - f.vintage < 5 ? `investing, ${compact(dryPowder(f))} left` : `year ${now - f.vintage + 1} of 10`} · worth {x(moic(pe, f))} so far
              {f.carryPaid > 0 ? <> · carry earned {compact(f.carryPaid)}</> : f.called > 0 && <> · investors need {compact(Math.max(0, f.called * Math.pow(1 + HURDLE, Math.max(1, now - f.vintage - 1)) - f.distributed))} more before carry</>}
            </span>
          </div>
        ))}
        {pe.funds.some((f) => f.closed) && (
          <p className="muted small">
            Finished funds:{' '}
            {pe.funds
              .filter((f) => f.closed)
              .map((f) => `${f.name} ${x(f.distributed / Math.max(1, f.called))}`)
              .join(', ')}
          </p>
        )}
      </div>

      <div className="sub-section">
        <h5>Companies for sale</h5>
        {!fund && <p className="muted small">{pe.funds.length ? 'No fund is investing right now. Raise the next one to keep buying.' : 'Raise your first fund to start buying companies.'}</p>}
        {fund && (
          <>
            <label className="small">
              Financing{' '}
              <select className="select small" value={lev} onChange={(e) => setLev(e.target.value as Leverage)}>
                {Object.entries(LEVERAGE).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
            <p className="muted small">More debt means less of the fund's money in each deal and bigger returns, but a bad few years can bankrupt the company.</p>
            {pe.pipeline.map((t, i) => {
              const terms = dealTerms(t, lev)
              const problem = buyProblem(game, b, t, lev)
              return (
                <div key={i} className="loan-row">
                  <span className="small">
                    <strong>{t.name}</strong> · {t.sector} · earns {compact(t.ebitda)} a year (EBITDA) · price {compact(terms.price)} ({t.multiple}x)
                    <br />
                    <span className="muted">
                      Fund puts in {compact(terms.equity)}, borrows {compact(terms.debt)}
                    </span>
                  </span>
                  <Btn {...props} action={{ type: 'pe_buy', businessId: b.id, index: i, leverage: lev }} disabled={!!problem} title={problem ?? undefined}>
                    Buy
                  </Btn>
                </div>
              )
            })}
            {!pe.pipeline.length && <p className="muted small">No more deals this year. New companies come up at your next birthday.</p>}
          </>
        )}
      </div>

      <div className="sub-section">
        <h5>Portfolio</h5>
        {!pe.deals.length && <p className="muted small">The firm doesn't own any companies yet.</p>}
        {pe.deals.map((d) => {
          const value = dealValue(d)
          const m = (value + d.returned) / Math.max(1, d.equity)
          const cash = recapAmount(d)
          return (
            <div key={d.id} className="loan-row pe-deal">
              <span className="small">
                <strong>{d.name}</strong>
                {d.listed && <span className="chip">Public · fund holds {Math.round((d.held ?? 1) * 100)}%</span>} · {d.sector} · owned {now - d.bought} yr · earns {compact(d.ebitda)} · debt {compact(d.debt)}
                {d.debt > d.ebitda * 6.5 && <span className="negative"> (dangerous)</span>}
                <br />
                <span className="muted">
                  Worth {compact(value)} to the fund, which put in {compact(d.equity)} · <span className={m >= 1 ? 'positive' : 'negative'}>{x(m)}</span>
                </span>
              </span>
              <span className="button-wrap">
                <select
                  className="select small"
                  value={d.plan}
                  disabled={!control}
                  title={PLANS[d.plan].blurb}
                  onChange={(e) => run({ type: 'pe_plan', businessId: b.id, dealId: d.id, plan: e.target.value as DealPlan })}
                >
                  {Object.entries(PLANS).map(([k, v]) => (
                    <option key={k} value={k} title={v.blurb}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <Btn {...props} action={{ type: 'pe_recap', businessId: b.id, dealId: d.id }} disabled={!b.ceo || cash < d.equity * 0.1} title="Borrow more against the company and pay it to the fund now">
                  Recap ({compact(cash)})
                </Btn>
                {!d.listed && (
                  <Btn {...props} action={{ type: 'pe_ipo', businessId: b.id, dealId: d.id }} disabled={!!peIpoProblem(b, d)} title={peIpoProblem(b, d) ?? 'Sell 30% on the stock market now and the rest over a few years'}>
                    IPO
                  </Btn>
                )}
                <Btn {...props} action={{ type: 'pe_sell', businessId: b.id, dealId: d.id }} disabled={!b.ceo} title={d.listed ? 'Sell the rest of the shares in one block, at a small discount' : undefined}>
                  {d.listed ? 'Sell the rest' : 'Sell'}
                </Btn>
              </span>
            </div>
          )
        })}
        {pe.exits.length > 0 && (
          <p className="muted small">
            Recent exits: {pe.exits
              .slice(-6)
              .map((e) => `${e.name} ${x(e.moic)}`)
              .join(', ')}
          </p>
        )}
      </div>
    </div>
  )
}

function OfferRow(props: ScreenProps & { o: LpOffer; i: number }) {
  const { o, i, game } = props
  const sizes = [o.minimum, o.minimum * 2, o.minimum * 5, o.minimum * 10]
  const [amount, setAmount] = useState(o.minimum)
  const problem = commitProblem(game, o, amount)
  return (
    <div className="loan-row">
      <span className="small">
        <strong>{o.fund}</strong> · {LP_RECORD[o.record]} · minimum {compact(o.minimum)}
      </span>
      <span className="button-wrap">
        <AmountPick amounts={sizes} value={amount} onChange={setAmount} />
        <Btn {...props} action={{ type: 'lp_commit', index: i, amount }} disabled={!!problem} title={problem ?? undefined}>
          Commit
        </Btn>
      </span>
    </div>
  )
}

/** Investing in other firms' buyout funds as a limited partner. */
export function LpFunds(props: ScreenProps) {
  const { game } = props
  const lp = game.lp ?? { stakes: [], offers: [] }
  const now = game.character.birthYear + game.character.age
  const rich = netWorth(game) >= LP_MIN_WORTH
  return (
    <div className="lp-funds">
      <div className="ratio-grid">
        <div>
          <span className="muted small">Your fund stakes</span>
          <strong>{compact(lpValue(game))}</strong>
        </div>
        <div>
          <span className="muted small">Committed</span>
          <strong>{compact(lp.stakes.reduce((sum, s) => sum + s.committed, 0))}</strong>
        </div>
        <div>
          <span className="muted small">Still to be called</span>
          <strong>{compact(unfunded(game))}</strong>
        </div>
        <div>
          <span className="muted small">Paid back so far</span>
          <strong>{compact(lp.stakes.reduce((sum, s) => sum + s.paidOut, 0))}</strong>
        </div>
      </div>
      <p className="muted small">
        Put money into a private equity firm's buyout fund as a limited partner. You commit an amount, pay a quarter now, and the fund calls the rest over the
        next three years as it buys companies. Keep cash ready: missing a call costs you half your stake. Money starts coming back from year five, and the fund
        winds up after ten. Funds only take investors worth {compact(LP_MIN_WORTH)} or more. A strong track record is a good sign, but not a promise.
      </p>
      {!rich && <p className="muted small">You need a net worth of {compact(LP_MIN_WORTH)} to invest.</p>}
      {!lp.offers.length && <p className="muted small">New funds are raising money at your next birthday{game.character.age < 21 ? ' after you turn 21' : ''}.</p>}
      {lp.offers.map((o, i) => (
        <OfferRow key={`${o.fund}-${i}`} {...props} o={o} i={i} />
      ))}
      {lp.stakes.length > 0 && (
        <div className="sub-section">
          <h5>Your stakes</h5>
          {lp.stakes.map((s) => (
            <div key={s.id} className="loan-row">
              <span className="small">
                <strong>{s.fund}</strong> · committed {compact(s.committed)} in {s.year}, called {compact(calledOf(s))}
                {s.defaulted && <span className="negative"> · defaulted</span>} · worth {compact(s.nav)} · paid back {compact(s.paidOut)} · year {now - s.year + 1} of 10
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

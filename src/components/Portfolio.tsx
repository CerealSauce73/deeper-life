import { PRIVATE_BANK, companyValue, listedStakes, stakeValue } from '../game/credit'
import { STAGES } from '../game/angel'
import { BONDS, bondValue, bondsValue } from '../game/securities'
import { portfolioValue, stockOf } from '../game/stocks'
import { STRATEGIES } from '../game/team'
import { holdings } from '../game/portfolio'
import { compact, pct } from './format'
import type { PanelProps } from './Panels'


const gain = (now: number, then: number) => (then > 0 ? (now - then) / then : 0)
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${pct(Math.abs(n))}`
const tone = (n: number) => (n >= 0 ? 'positive' : 'negative')

export function PortfolioPanel(props: PanelProps) {
  const { game, openBusiness } = props
  const h = holdings(game)
  const owed = h.debts.reduce((sum, d) => sum + d.value, 0)
  const listed = listedStakes(game)
  const picks = Object.entries(game.stocks.holdings).filter(([, n]) => n > 0)
  const angel = game.angel.stakes
  const lp = game.lp?.stakes ?? []
  const adviser = game.pros.advisor
  const pledgeRows = [
    { label: 'Stocks, bonds and advisor account', value: portfolioValue(game) + bondsValue(game) + game.managed.balance, ltv: PRIVATE_BANK.stockLtv },
    { label: 'Shares in your public companies', value: companyValue(game), ltv: PRIVATE_BANK.companyLtv },
  ].filter((r) => r.value > 0)

  if (!h.total && !owed)
    return (
      <div className="portfolio">
        <h3>Portfolio</h3>
        <p className="muted">You don&apos;t own any investments yet. Buy stocks, hire an advisor or take a company public, and they&apos;ll all show up here.</p>
      </div>
    )

  return (
    <div className="portfolio">
      <h3>Portfolio</h3>
      <div className="ratio-grid">
        <div>
          <span className="muted small">Invested</span>
          <strong>{compact(h.total)}</strong>
        </div>
        <div>
          <span className="muted small">Borrowed against it</span>
          <strong>{compact(owed)}</strong>
        </div>
        <div>
          <span className="muted small">Yours after debts</span>
          <strong>{compact(h.total - owed)}</strong>
        </div>
      </div>

      <table className="metric-table small">
        <thead>
          <tr>
            <th>Where it is</th>
            <th>Worth</th>
            <th>Share</th>
          </tr>
        </thead>
        <tbody>
          {h.rows.map((r) => (
            <tr key={r.id}>
              <td>
                {r.label}
                <div className="alloc-bar" style={{ width: `${Math.max(1, (r.value / h.total) * 100)}%` }} />
              </td>
              <td>{compact(r.value)}</td>
              <td>{r.value / h.total < 0.01 ? '<1%' : pct(r.value / h.total)}</td>
            </tr>
          ))}
          {h.debts.map((d) => (
            <tr key={d.label}>
              <td>{d.label}</td>
              <td className="negative">−{compact(d.value)}</td>
              <td />
            </tr>
          ))}
        </tbody>
      </table>

      {listed.length > 0 && (
        <>
          <h4>Your public companies</h4>
          <table className="metric-table small">
            <thead>
              <tr>
                <th>Company</th>
                <th>You own</th>
                <th>Share price</th>
                <th>Since IPO</th>
                <th>Your shares</th>
              </tr>
            </thead>
            <tbody>
              {listed.map((b) => (
                <tr key={b.id}>
                  <td>
                    {b.name} <span className="muted">({b.listing!.ticker})</span>
                  </td>
                  <td>
                    {pct(b.ownership, 1)} · {Math.round(b.ownership * b.listing!.shares).toLocaleString('en-US')}
                  </td>
                  <td>${b.listing!.price.toFixed(2)}</td>
                  <td className={tone(gain(b.listing!.price, b.listing!.ipoPrice))}>{signed(gain(b.listing!.price, b.listing!.ipoPrice))}</td>
                  <td>{compact(stakeValue(b))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">Your stake counts at today&apos;s share price. Selling a big block would push the price down, which is why founders usually borrow against their shares instead.</p>
        </>
      )}

      {picks.length > 0 && (
        <>
          <h4>Stocks you picked</h4>
          <table className="metric-table small">
            <thead>
              <tr>
                <th>Stock</th>
                <th>Shares</th>
                <th>Price</th>
                <th>Gain</th>
                <th>Worth</th>
              </tr>
            </thead>
            <tbody>
              {picks.map(([ticker, n]) => {
                const st = stockOf(game, ticker)
                const value = (st?.price ?? 0) * n
                const cost = game.stocks.costBasis[ticker] ?? 0
                return (
                  <tr key={ticker}>
                    <td>
                      {st?.name ?? ticker} <span className="muted">({ticker})</span>
                    </td>
                    <td>{n >= 100 ? Math.round(n).toLocaleString('en-US') : n.toFixed(2)}</td>
                    <td>${(st?.price ?? 0).toFixed(2)}</td>
                    <td className={tone(value - cost)}>{cost ? signed(gain(value, cost)) : ''}</td>
                    <td>{compact(value)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </>
      )}

      {game.managed.balance > 0 && (
        <>
          <h4>Advisor account</h4>
          <p className="small">
            {adviser ? `${adviser.name} manages` : 'Your advisor manages'} <strong>{compact(game.managed.balance)}</strong> with a {STRATEGIES[game.managed.strategy].label.toLowerCase()} mix:{' '}
            {STRATEGIES[game.managed.strategy].blurb.toLowerCase()}
          </p>
          <p className="muted small">
            You put in {compact(game.managed.contributed)}, so it&apos;s{' '}
            <span className={tone(game.managed.balance - game.managed.contributed)}>
              {game.managed.balance >= game.managed.contributed ? 'up' : 'down'} {compact(Math.abs(game.managed.balance - game.managed.contributed))}
            </span>
            . Last year: <span className={tone(game.managed.lastReturn)}>{signed(game.managed.lastReturn)}</span>.
          </p>
        </>
      )}

      {game.stocks.bonds.length > 0 && (
        <>
          <h4>Bonds</h4>
          <table className="metric-table small">
            <tbody>
              {game.stocks.bonds.map((b) => (
                <tr key={b.id}>
                  <td>{BONDS[b.kind].name}</td>
                  <td>{pct(b.coupon, 1)} a year</td>
                  <td>{b.yearsLeft} years left</td>
                  <td>{compact(bondValue(game, b))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {angel.length > 0 && (
        <>
          <h4>Startup stakes</h4>
          <table className="metric-table small">
            <tbody>
              {angel.map((a) => (
                <tr key={a.id}>
                  <td>{a.name}</td>
                  <td>{STAGES[a.stage].label}</td>
                  <td>{pct(a.stake, 1)}</td>
                  <td>{compact(a.stake * a.valuation)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {lp.length > 0 && (
        <>
          <h4>Buyout funds</h4>
          <table className="metric-table small">
            <tbody>
              {lp.map((x) => (
                <tr key={x.id}>
                  <td>{x.fund}</td>
                  <td>{compact(x.committed)} committed</td>
                  <td>{compact(x.nav)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {h.privateCos.length > 0 && (
        <>
          <h4>Your private companies</h4>
          <table className="metric-table small">
            <tbody>
              {h.privateCos.map((b) => (
                <tr key={b.id}>
                  <td>{b.name}</td>
                  <td>{pct(b.ownership)}</td>
                  <td>{compact(b.value * b.ownership)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">Private companies are an estimate of what a buyer would pay. Banks won&apos;t lend against them until they&apos;re public.</p>
        </>
      )}

      <h4>Borrowing against it</h4>
      {pledgeRows.length > 0 && (
        <table className="metric-table small">
          <thead>
            <tr>
              <th>Security</th>
              <th>Worth</th>
              <th>Bank lends</th>
            </tr>
          </thead>
          <tbody>
            {pledgeRows.map((r) => (
              <tr key={r.label}>
                <td>{r.label}</td>
                <td>{compact(r.value)}</td>
                <td>
                  {compact(r.value * r.ltv)} ({pct(r.ltv)})
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="muted small">
        Your credit score and the private bank that lends against these are on Money › Family office.{' '}
        <button className="link-button" onClick={() => props.goTo?.('familyoffice')}>
          Open it
        </button>
      </p>
      {openBusiness && (
        <div className="button-wrap">
          <span className="muted small">
            Market {props.game.stocks.change >= 0 ? 'up' : 'down'} {Math.abs(Math.round(props.game.stocks.change * 1000) / 10)}% last year
          </span>
          <button className="btn small primary" onClick={() => openBusiness('stocks')}>
            Trade stocks
          </button>
          <button className="btn small" onClick={() => openBusiness('angel')}>
            Startups and funds
          </button>
          <button className="btn small" onClick={() => props.goTo?.('familyoffice')}>
            Wealth manager
          </button>
        </div>
      )}
    </div>
  )
}

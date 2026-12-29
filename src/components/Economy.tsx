import { PHASES, demandSwing, layoffFactor, mortgageRate, phaseOf, type EconPhase } from '../game/economy'
import type { PanelProps } from './Panels'
import { pct } from './format'

const TONE: Record<EconPhase, string> = { boom: 'positive', expansion: '', slowdown: 'muted', recession: 'negative', recovery: 'positive' }
const signed = (n: number | undefined, d = 1) => (n === undefined ? '-' : `${n >= 0 ? '+' : ''}${(n * 100).toFixed(d)}%`)

/** Money > Economy: where the business cycle is and what it means for you. */
export function EconomyPanel({ game }: PanelProps) {
  const e = game.economy
  const phase = phaseOf(game)
  const ph = PHASES[phase]
  const rows = (e?.history ?? []).slice(-15).reverse()
  const layoffs = layoffFactor(game)
  const demand = demandSwing(game)
  return (
    <div className="panel-grid">
      <div className="info-card">
        <h4>
          The economy: <span className={TONE[phase]}>{ph.label}</span>
          {e && e.years > 1 ? <span className="muted small"> · {e.years} years running</span> : null}
        </h4>
        <p className="small">{ph.blurb}</p>
        <table className="stock-table">
          <tbody>
            <tr>
              <td>Growth</td>
              <td className="num">{signed(e?.growth ?? 0.025)}</td>
            </tr>
            <tr>
              <td>Unemployment</td>
              <td className="num">{pct(e?.unemployment ?? 0.042, 1)}</td>
            </tr>
            <tr>
              <td>Central bank rate</td>
              <td className="num">{pct(game.stocks.rate, 2)}</td>
            </tr>
            <tr>
              <td>New home loans</td>
              <td className="num">{pct(mortgageRate(game), 2)}</td>
            </tr>
            <tr>
              <td>Home prices last year</td>
              <td className="num">{signed(game.market.change)}</td>
            </tr>
            <tr>
              <td>Stocks last year</td>
              <td className="num">{signed(game.stocks.change)}</td>
            </tr>
          </tbody>
        </table>
        {!e && <p className="muted small">The numbers start moving at your next birthday.</p>}
      </div>
      <div className="info-card">
        <h4>What it means for you</h4>
        <ul className="small">
          <li>
            <strong>Jobs:</strong> layoffs are {layoffs >= 1.2 ? `${layoffs.toFixed(1)}x as likely as usual` : layoffs <= 0.9 ? 'rarer than usual' : 'about normal'}, and getting hired is{' '}
            {ph.hiring > 0.03 ? 'easier' : ph.hiring < -0.02 ? 'harder' : 'about normal'}. Yearly raises: {pct(ph.raise, 1)}.
          </li>
          <li>
            <strong>Borrowing:</strong> new mortgages are about {pct(mortgageRate(game), 2)}. Loans you already have keep their rate; when rates fall far enough, a Refinance button shows up next to them (Money tab).
          </li>
          <li>
            <strong>Your companies:</strong> customers are spending {demand >= 0.05 ? 'freely' : demand >= 0.015 ? 'normally' : demand >= -0.03 ? 'carefully' : 'much less'} ({signed(demand)} demand this year before each industry's own swing; airlines,
            hotels and car dealers feel it most).
          </li>
          <li>
            <strong>Homes and stocks:</strong> {phase === 'recession' ? 'prices are falling. Buying in a recession is how fortunes are made, if you can hold on.' : phase === 'boom' ? 'prices are running hot. Booms often end in a slowdown or a bust.' : phase === 'recovery' ? 'stocks usually bounce back first, and homes follow.' : 'normal ups and downs.'}
          </li>
        </ul>
      </div>
      {rows.length > 0 && (
        <div className="info-card" style={{ gridColumn: '1 / -1' }}>
          <h4>The last {rows.length} years</h4>
          <div className="table-wrap">
            <table className="stock-table">
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Economy</th>
                  <th className="num">Growth</th>
                  <th className="num">Jobless</th>
                  <th className="num">Rate</th>
                  <th className="num">Stocks</th>
                  <th className="num">Homes</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.year}>
                    <td>{r.year}</td>
                    <td className={TONE[r.phase]}>{PHASES[r.phase].label}</td>
                    <td className="num">{signed(r.growth)}</td>
                    <td className="num">{pct(r.unemployment, 1)}</td>
                    <td className="num">{pct(r.rate, 2)}</td>
                    <td className="num">{signed(r.stocks, 0)}</td>
                    <td className="num">{signed(r.housing, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

import { useState } from 'react'
import { AmountPick } from './AmountPick'
import { busyPenalty } from '../game/business'
import { SECTOR_LABELS, isCompany, marketCap } from '../game/stocks'
import {
  MAX_SEATS,
  PROS,
  PRO_FIRMS,
  STOCK_SHARE,
  advisorFirm,
  advisorFirmDef,
  altsProblem,
  canHarvest,
  firmPerk,
  firmsFor,
  investable,
  managerFee,
  managerProblem,
  STRATEGIES,
  directorFee,
  managedHoldings,
  seatChance,
  withdrawLimit,
} from '../game/team'
import { WEALTH_FIRMS } from '../game/wealth'
import type { AdvisorStrategy, ProRole, ProTier } from '../game/types'
import { fmtMoney } from '../game/util'
import { compact, pct, type ScreenProps } from './format'
import { Btn } from './ui'

const AMOUNTS = [10_000, 100_000, 1_000_000, 10_000_000, 100_000_000]
const KEEP = [10_000, 50_000, 100_000, 500_000, 1_000_000]

function ProCard(props: ScreenProps & { role: ProRole }) {
  const { game, role } = props
  const def = PROS[role]
  const hired = game.pros[role]
  const firms = firmsFor(role)
  const at = hired?.firm ? PRO_FIRMS[hired.firm] : undefined
  return (
    <li className="re-card">
      <h4>{def.title}</h4>
      <p className="muted small">{def.blurb}</p>
      {hired ? (
        <p className="small">
          <strong>{hired.name}</strong> · {at ? (at.name.startsWith('Local') ? at.name : `partner at ${at.name}`) : def.tiers[hired.tier].label} · skill {hired.skill} · {fmtMoney(hired.fee)}/yr
          <br />
          <span className="muted">{at ? firmPerk(at) : def.tiers[hired.tier].perk}</span>
        </p>
      ) : (
        <p className="muted small">Nobody hired.</p>
      )}
      {firms.length > 0 ? <FirmPicker {...props} role={role} /> : null}
      <div className="button-wrap">
        {(firms.length ? [] : (Object.keys(def.tiers) as ProTier[]))
          .filter((t) => hired?.tier !== t)
          .map((t) => (
            <Btn key={t} {...props} action={{ type: 'hire_pro', role, tier: t }} disabled={game.character.age < 18 || game.money < def.tiers[t].fee} title={game.money < def.tiers[t].fee ? 'You need a year of their fee in the bank.' : def.tiers[t].perk}>
              {hired ? 'Switch to' : 'Hire'}: {def.tiers[t].label} ({compact(def.tiers[t].fee)}/yr)
            </Btn>
          ))}
        {hired && (
          <Btn {...props} action={{ type: 'fire_pro', role }}>
            Let go
          </Btn>
        )}
      </div>
    </li>
  )
}

/** Pick a real firm: the best cost the most and do the most. */
function FirmPicker(props: ScreenProps & { role: ProRole }) {
  const { game, role } = props
  const firms = firmsFor(role)
  const current = game.pros[role]?.firm
  const [pick, setPick] = useState(firms.find(([id]) => id !== current)?.[0] ?? firms[0][0])
  const f = PRO_FIRMS[pick]
  return (
    <div className="sub-section">
      <div className="button-wrap">
        <select className="select small" value={pick} onChange={(e) => setPick(e.target.value)}>
          {firms.map(([id, x]) => (
            <option key={id} value={id}>
              {x.name}
              {x.tier === 'elite' ? ' (top firm)' : ''} · {compact(x.fee)}/yr{id === current ? ' · yours' : ''}
            </option>
          ))}
        </select>
        <Btn {...props} action={{ type: 'hire_pro', role, tier: f.tier, firm: pick }} disabled={game.character.age < 18 || pick === current || game.money < f.fee} title={game.money < f.fee ? 'You need a year of their fee in the bank.' : firmPerk(f)}>
          {game.pros[role] ? 'Switch' : 'Hire'}
        </Btn>
      </div>
      <p className="muted small">
        {f.blurb} {firmPerk(f)}
      </p>
    </div>
  )
}

/** One wealth manager runs your money: a firm picked by how much you have, the mix you set, and what they charge. */
export function Managed(props: ScreenProps) {
  const { game, run, locked } = props
  const m = game.managed
  const [amount, setAmount] = useState(100_000)
  const current = advisorFirm(game)
  const eligible = Object.keys(WEALTH_FIRMS).filter((id) => !WEALTH_FIRMS[id].min || investable(game) >= WEALTH_FIRMS[id].min * 0.5)
  const [pick, setPick] = useState(eligible.filter((id) => id !== current).slice(-1)[0] ?? 'vanguard')
  const a = game.pros.advisor
  const f = advisorFirmDef(game)
  const gain = m.balance - m.contributed
  const pf = WEALTH_FIRMS[pick]
  const why = managerProblem(game, pick)
  const hist = m.history ?? []
  const bench = (m.bench ?? []).slice(-hist.length)
  const three = hist.slice(-3)
  const mine = three.length ? three.reduce((x, y) => x + y, 0) / three.length : 0
  const mkt = three.length ? bench.slice(-3).reduce((x, y) => x + y, 0) / three.length : 0
  const aWhy = altsProblem(game)
  return (
    <div className="sub-section">
      <h5>Your wealth manager</h5>
      <p className="muted small">
        Your money sits in your name at a custodian, and one firm has permission to manage it. Which firm will take you depends on how much you have: a local advisor for anyone, a private bank from
        $10M, Goldman from $25M. Fees step down as the account grows. Most managers don't beat the market after fees. What they're really worth is the mix (stocks, bonds and private funds you couldn't
        buy alone), rebalancing every year, and tax-loss harvesting.
      </p>
      {a && f ? (
        <p className="small">
          <strong>{a.name}</strong> at {f.name} · skill {a.skill} · fee about {m.balance > 0 ? pct(managerFee(f, m) / m.balance, 2) : pct(f.fee, 2)} a year
          {m.fee ? ` (${compact(m.fee)} last year)` : ''}
          <br />
          <span className="muted">{f.blurb}</span>
        </p>
      ) : (
        <p className="muted small">No wealth manager yet.</p>
      )}
      <div className="button-wrap">
        <select className="select small" value={pick} onChange={(e) => setPick(e.target.value)}>
          {Object.keys(WEALTH_FIRMS).map((id) => (
            <option key={id} value={id}>
              {WEALTH_FIRMS[id].name} · {WEALTH_FIRMS[id].min ? `from ${compact(WEALTH_FIRMS[id].min)}` : 'anyone'} · {pct(WEALTH_FIRMS[id].fee, 2)}
              {WEALTH_FIRMS[id].alts ? ' · private funds' : ''}
              {id === current ? ' · yours' : ''}
            </option>
          ))}
        </select>
        <Btn {...props} action={{ type: 'wm_hire', firm: pick }} disabled={!!why} title={why ?? pf.blurb} primary={!a}>
          {a ? 'Switch' : 'Hire'}
        </Btn>
        {a && (
          <Btn {...props} action={{ type: 'fire_pro', role: 'advisor' }}>
            Leave and cash out
          </Btn>
        )}
      </div>
      <p className="muted small">{why ?? pf.blurb}</p>
      {a && (
        <>
          <p className="small">
            <strong>{fmtMoney(m.balance)}</strong>
            {m.balance > 0 && (
              <span className={gain >= 0 ? 'positive' : 'negative'}>
                {' '}
                ({gain >= 0 ? '+' : ''}
                {compact(gain)} overall)
              </span>
            )}
            {m.lastReturn !== 0 && <> · {pct(m.lastReturn, 1)} after fees last year</>}
            {three.length > 1 && (
              <span className={mine >= mkt ? 'positive' : 'negative'}>
                {' '}
                · {three.length}-yr average {pct(mine, 1)} vs {pct(mkt, 1)} for an index mix like yours
              </span>
            )}
          </p>
          <div className="button-wrap">
            <select className="select small" value={m.strategy} disabled={locked} onChange={(e) => run({ type: 'managed_set', settings: { strategy: e.target.value as AdvisorStrategy } })}>
              {(Object.keys(STRATEGIES) as AdvisorStrategy[]).map((k) => (
                <option key={k} value={k}>
                  {STRATEGIES[k].label}: {STRATEGIES[k].blurb}
                </option>
              ))}
            </select>
            <select
              className="select small"
              value={m.altShare ?? 0}
              disabled={locked}
              title={aWhy ?? 'Private equity, hedge funds and private credit: higher returns, higher fees, and only a quarter can come out each year.'}
              onChange={(e) => run({ type: 'managed_set', settings: { altShare: Number(e.target.value) } })}
            >
              {[0, 0.1, 0.2, 0.3].map((x) => (
                <option key={x} value={x} disabled={x > 0 && !!aWhy}>
                  Private funds: {x ? pct(x) : 'none'}
                </option>
              ))}
            </select>
            <label className="check small" title="Sell losing positions to offset gains, so less of your return goes to tax.">
              <input type="checkbox" checked={!!m.harvest} disabled={locked || !canHarvest(game)} onChange={(e) => run({ type: 'managed_set', settings: { harvest: e.target.checked } })} /> Tax-loss
              harvesting
            </label>
          </div>
          {aWhy && <p className="muted small">Private funds: {aWhy}.</p>}
          <div className="button-wrap">
            <AmountPick amounts={AMOUNTS} value={amount} onChange={setAmount} />
            <Btn {...props} action={{ type: 'managed_deposit', amount }} disabled={game.money < amount}>
              Invest
            </Btn>
            <Btn {...props} action={{ type: 'managed_withdraw', amount }} disabled={m.balance <= 0}>
              Withdraw
            </Btn>
            <Btn {...props} action={{ type: 'managed_withdraw', amount: 'all' }} disabled={m.balance <= 0}>
              Withdraw all{m.alts ? ` you can (${compact(withdrawLimit(game))})` : ''}
            </Btn>
          </div>
          <label className="check small">
            <input type="checkbox" checked={m.sweep} disabled={locked} onChange={(e) => run({ type: 'managed_set', settings: { sweep: e.target.checked } })} />
            Each year, move spare cash into investments, keeping
            <select className="select small" value={m.keep} disabled={locked} onChange={(e) => run({ type: 'managed_set', settings: { keep: Number(e.target.value) } })}>
              {KEEP.map((k) => (
                <option key={k} value={k}>
                  {compact(k)}
                </option>
              ))}
            </select>
            in the bank
          </label>
          <Holdings {...props} />
        </>
      )}
    </div>
  )
}

/** What the advisor actually owns for you. */
function Holdings(props: ScreenProps) {
  const { game } = props
  const rows = managedHoldings(game)
  const m = game.managed
  if (!rows.length && !m.bonds) return null
  return (
    <div className="table-wrap">
      <p className="muted small">
        {STRATEGIES[m.strategy].label} mix: about {Math.round(STOCK_SHARE[m.strategy] * 100)}% stocks. Your manager rebalances every year, selling the old picks and buying new ones.
      </p>
      <table className="stock-table">
        <thead>
          <tr>
            <th>Holding</th>
            <th className="num">Shares</th>
            <th className="num">Value</th>
            <th className="num">Since bought</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.ticker}>
              <td className="small">
                <strong>{r.name}</strong>{' '}
                <span className="muted">
                  {r.ticker}
                  {r.sector ? ` · ${SECTOR_LABELS[r.sector]}` : ''}
                </span>
              </td>
              <td className="num small">{r.shares >= 100 ? Math.round(r.shares).toLocaleString('en-US') : r.shares.toFixed(2)}</td>
              <td className="num small">{compact(r.value)}</td>
              <td className={`num small ${r.change > 0 ? 'positive' : r.change < 0 ? 'negative' : ''}`}>{pct(r.change, 1)}</td>
            </tr>
          ))}
          {(m.alts ?? 0) > 0 && (
            <tr>
              <td className="small">
                <strong>Private funds</strong> <span className="muted">Private equity, hedge funds and private credit</span>
              </td>
              <td className="num small">-</td>
              <td className="num small">{compact(m.alts ?? 0)}</td>
              <td className="num small muted">a quarter can come out a year</td>
            </tr>
          )}
          {(m.bonds ?? 0) > 0 && (
            <tr>
              <td className="small">
                <strong>Bonds</strong> <span className="muted">Treasuries and high-grade corporates</span>
              </td>
              <td className="num small">-</td>
              <td className="num small">{compact(m.bonds ?? 0)}</td>
              <td className="num small muted">{pct(game.stocks.rate, 1)} a year</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function Boards(props: ScreenProps) {
  const { game } = props
  const options = game.stocks.stocks.filter((x) => isCompany(x) && !x.businessId && !game.boardSeats.some((y) => y.ticker === x.ticker))
  const [ticker, setTicker] = useState(options[0]?.ticker ?? '')
  const pick = options.find((x) => x.ticker === ticker) ?? options[0]
  const penalty = busyPenalty(game)
  return (
    <div className="sub-section">
      <h5>
        Board seats ({game.boardSeats.length}/{MAX_SEATS})
      </h5>
      <p className="muted small">
        Directors oversee a company's CEO, vote on big decisions and are paid a yearly fee. Owning shares, a track record (an IPO, a sale, a takeover), an MBA and a good name with investors all help
        you get a seat. A scandal hurts.
      </p>
      {game.boardSeats.map((seat) => (
        <div key={seat.ticker} className="loan-row">
          <span className="small">
            <strong>{seat.company}</strong> ({seat.ticker}) · since age {seat.since} · {fmtMoney(seat.fee)}/yr
          </span>
          <Btn {...props} action={{ type: 'leave_seat', ticker: seat.ticker }}>
            Step down
          </Btn>
        </div>
      ))}
      {pick && game.boardSeats.length < MAX_SEATS && (
        <div className="button-wrap">
          <select className="select small" value={pick.ticker} onChange={(e) => setTicker(e.target.value)}>
            {options.map((x) => (
              <option key={x.ticker} value={x.ticker}>
                {x.name} · {pct(seatChance(game, x.ticker))} chance · {compact(directorFee(marketCap(x)))}/yr
              </option>
            ))}
          </select>
          <Btn {...props} action={{ type: 'seek_seat', ticker: pick.ticker }} disabled={game.character.age < 25 || !seatChance(game, pick.ticker)} primary>
            Ask for a seat
          </Btn>
          {game.character.age < 25 && <span className="muted small">Boards want directors who are 25 or older.</span>}
        </div>
      )}
      {penalty > 0 && (
        <p className="muted small">
          You're stretched thin: {game.businesses.filter((b) => b.ceo).length} companies you run yourself{game.job ? ', a job' : ''}
          {game.boardSeats.length ? `, ${game.boardSeats.length} board seat${game.boardSeats.length > 1 ? 's' : ''}` : ''}. That's -{penalty} to how well you run each company. Hiring CEOs frees you
          up.
        </p>
      )}
    </div>
  )
}

export function Team(props: ScreenProps) {
  return (
    <div className="team">
      <ul className="bond-grid team-grid">
        {(Object.keys(PROS) as ProRole[])
          .filter((r) => r !== 'advisor')
          .map((r) => (
            <ProCard key={r} {...props} role={r} />
          ))}
      </ul>
      <p className="muted small">Your wealth manager, CIO and family office are on Money → Family office.</p>
      <Boards {...props} />
    </div>
  )
}

import { useState } from 'react'
import { AmountPick } from './AmountPick'
import { TAKEOVER_STAKE, stakeIn } from '../game/business'
import { TENDER_PREMIUMS, tenderCost, tenderOdds, tenderProblem } from '../game/corp'
import { BONDS, accountEquity, bondValue, bondYield, bondsValue, marginLimit, marginRate, optionPayoff, optionQuote, shortLiability, type Moneyness } from '../game/securities'
import { SECTOR_LABELS, fmtShares, isCompany, marketCap, portfolioValue, stockOf } from '../game/stocks'
import type { BondKind, Stock } from '../game/types'
import { fmtMoney } from '../game/util'
import { companyIdOf, companyOf, holderAt, relOf, tierLabel } from '../game/world'
import { CompanyView } from './Companies'
import { firmOf } from '../game/wealth'
import { compact, fmtPrice, pct, type ScreenProps } from './format'
import { Btn, Spark } from './ui'

type Tab = 'stocks' | 'crypto' | 'bonds' | 'options' | 'account'

const SIZES = [1_000, 10_000, 100_000, 1_000_000, 10_000_000, 100_000_000, 1_000_000_000]

/** Shares your advisor and outside managers hold for you in this stock. They pick and trade them, not you. */
function managedIn(game: ScreenProps['game'], ticker: string): { who: string; shares: number }[] {
  const out: { who: string; shares: number }[] = []
  const mine = game.managed.positions?.[ticker]
  if (mine) out.push({ who: game.pros.advisor?.name ?? 'Your advisor', shares: mine })
  for (const x of game.wealth?.slices ?? []) {
    const n = x.positions?.[ticker]
    if (n) out.push({ who: firmOf(x.firm)?.name ?? x.manager, shares: n })
  }
  return out
}

function StockRow(props: ScreenProps & { st: Stock; size: number; onOpen?: (id: string) => void }) {
  const { st, game, size, onOpen } = props
  const coId = companyIdOf(st)
  const co = coId ? companyOf(game, coId) : undefined
  const ceo = co ? holderAt(game, co, 'ceo') : undefined
  const rel = co ? relOf(game, co.id) : 0
  const held = game.stocks.holdings[st.ticker] ?? 0
  const managed = managedIn(game, st.ticker)
  const short = game.stocks.shorts[st.ticker]
  const prev = st.history.length >= 2 ? st.history[st.history.length - 2] : st.price
  const change = prev ? st.price / prev - 1 : 0
  const own = st.businessId ? game.businesses.find((b) => b.id === st.businessId) : undefined
  const value = held * st.price
  const gain = value - (game.stocks.costBasis[st.ticker] ?? 0)
  const stake = stakeIn(game, st.ticker)
  const adult = game.character.age >= 18
  return (
    <tr>
      <td>
        <strong>{st.ticker}</strong>
        {st.listedAt !== undefined && game.character.age - st.listedAt <= 2 && <span className="chip new">New</span>}
        {rel >= 15 && <span className="chip">{tierLabel(rel)}</span>}
        <div className="muted small">
          {co && onOpen ? (
            <button className="link-button" onClick={() => onOpen(co.id)}>
              {st.name}
            </button>
          ) : (
            st.name
          )}
          {ceo && <> · CEO {ceo.name}</>}
        </div>
        {st.news && <div className="news small">{st.news}</div>}
      </td>
      <td className="muted small">{SECTOR_LABELS[st.sector]}</td>
      <td className="num">{fmtPrice(st.price)}</td>
      <td className={`num ${change >= 0 ? 'positive' : 'negative'}`}>
        {change >= 0 ? '+' : ''}
        {(change * 100).toFixed(1)}%
      </td>
      <td>
        <Spark values={st.history} />
      </td>
      <td className="num small">{st.shares ? compact(marketCap(st)) : '-'}</td>
      <td className="small">
        {own && <>Your company · {pct(own.ownership)}</>}
        {!own && held > 0 && (
          <>
            {fmtShares(held)} · {compact(value)}
            <span className={gain >= 0 ? 'positive' : 'negative'}>
              {' '}
              ({gain >= 0 ? '+' : ''}
              {compact(gain)})
            </span>
            {stake >= 0.01 && <div className="muted">{pct(stake, 1)} of the company</div>}
          </>
        )}
        {short && (
          <div className={(short.entry - st.price) * short.shares >= 0 ? 'positive' : 'negative'}>
            Short {fmtShares(short.shares)} from {fmtPrice(short.entry)}
          </div>
        )}
        {!own &&
          managed.map((m) => (
            <div key={m.who} className="muted" title="Held for you in a managed account. Your manager trades it, not you.">
              {m.who}: {fmtShares(m.shares)} · {compact(m.shares * st.price)}
            </div>
          ))}
        {!own && !held && !short && !managed.length && <span className="muted">-</span>}
      </td>
      <td>
        {!own && (
          <div className="button-wrap nowrap">
            <Btn {...props} action={{ type: 'buy_stock', ticker: st.ticker, dollars: size }} disabled={!adult || game.money < size}>
              Buy
            </Btn>
            {held > 0 && (
              <>
                <Btn {...props} action={{ type: 'sell_stock', ticker: st.ticker, dollars: size }}>
                  Sell
                </Btn>
                <Btn {...props} action={{ type: 'sell_stock', ticker: st.ticker, dollars: 'all' }}>
                  All
                </Btn>
              </>
            )}
            {st.sector !== 'index' &&
              (short ? (
                <Btn {...props} action={{ type: 'cover_short', ticker: st.ticker }}>
                  Cover
                </Btn>
              ) : (
                <Btn {...props} action={{ type: 'short_stock', ticker: st.ticker, dollars: size }} disabled={!adult} title="Borrow shares and sell them; profit if the price falls">
                  Short
                </Btn>
              ))}
            {stake < TAKEOVER_STAKE && adult && st.sector !== 'index' && !st.businessId && <TenderBid {...props} ticker={st.ticker} />}
            {stake >= TAKEOVER_STAKE && (
              <Btn {...props} action={{ type: 'take_over', ticker: st.ticker }} primary>
                Take over
              </Btn>
            )}
          </div>
        )}
      </td>
    </tr>
  )
}

function StockTable(props: ScreenProps & { stocks: Stock[]; size: number; onOpen?: (id: string) => void }) {
  return (
    <div className="table-wrap">
      <table className="stock-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Sector</th>
            <th className="num">Price</th>
            <th className="num">Year</th>
            <th>10 yr</th>
            <th className="num">Value</th>
            <th>You</th>
            <th>Trade</th>
          </tr>
        </thead>
        <tbody>
          {props.stocks.map((st) => (
            <StockRow key={st.ticker} {...props} st={st} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Bonds(props: ScreenProps & { size: number }) {
  const { game, size } = props
  return (
    <>
      <p className="small">
        The benchmark interest rate is <strong>{pct(game.stocks.rate, 2)}</strong>. When it rises, bonds you already own lose value; when it falls, they gain.
      </p>
      <ul className="bond-grid">
        {(Object.keys(BONDS) as BondKind[]).map((k) => (
          <li key={k} className="re-card">
            <h4>{BONDS[k].name}</h4>
            <p className="muted small">{BONDS[k].blurb}</p>
            <p className="small">
              Pays <strong>{pct(bondYield(game, k), 2)}</strong> a year for {BONDS[k].years} years
            </p>
            <Btn {...props} action={{ type: 'buy_bond', kind: k, dollars: size }} disabled={game.money < size || game.character.age < 18}>
              Buy {compact(size)}
            </Btn>
          </li>
        ))}
      </ul>
      <h5>Your bonds</h5>
      {!game.stocks.bonds.length && <p className="muted small">You don't own any bonds.</p>}
      {game.stocks.bonds.map((b) => (
        <div key={b.id} className="loan-row">
          <span className="small">
            {BONDS[b.kind].name} · {compact(b.face)} at {pct(b.coupon, 2)} · {b.yearsLeft} yr left · worth <strong>{compact(bondValue(game, b))}</strong>
          </span>
          <Btn {...props} action={{ type: 'sell_bond', bondId: b.id }}>
            Sell
          </Btn>
        </div>
      ))}
    </>
  )
}

function Options(props: ScreenProps & { size: number }) {
  const { game, size } = props
  const tradable = game.stocks.stocks.filter((x) => !x.businessId)
  const [ticker, setTicker] = useState(tradable[0]?.ticker ?? '')
  const [kind, setKind] = useState<'call' | 'put'>('call')
  const [money, setMoney] = useState<Moneyness>('atm')
  const st = stockOf(game, ticker)
  const q = st ? optionQuote(st, kind, money) : undefined
  return (
    <>
      <p className="small">
        A <strong>call</strong> pays if the price ends next year above the strike; a <strong>put</strong> pays if it ends below. If it doesn't, you lose what you paid. Small bets, big swings.
      </p>
      <div className="button-wrap">
        <select className="select small" value={ticker} onChange={(e) => setTicker(e.target.value)}>
          {tradable.map((x) => (
            <option key={x.ticker} value={x.ticker}>
              {x.ticker} · {fmtPrice(x.price)}
            </option>
          ))}
        </select>
        <select className="select small" value={kind} onChange={(e) => setKind(e.target.value as 'call' | 'put')}>
          <option value="call">Call (bet it rises)</option>
          <option value="put">Put (bet it falls)</option>
        </select>
        <select className="select small" value={money} onChange={(e) => setMoney(e.target.value as Moneyness)}>
          <option value="atm">Strike at today's price</option>
          <option value="otm">Strike 15% away (cheaper, riskier)</option>
        </select>
        {q && (
          <Btn {...props} action={{ type: 'buy_option', ticker, kind, moneyness: money, dollars: size }} disabled={game.money < size || game.character.age < 18} primary>
            Spend {compact(size)}
          </Btn>
        )}
      </div>
      {q && (
        <p className="muted small">
          Strike {fmtPrice(q.strike)} · costs {fmtPrice(q.premium)} per share · expires at your next birthday
        </p>
      )}
      <h5>Open options</h5>
      {!game.stocks.options.length && <p className="muted small">None.</p>}
      {game.stocks.options.map((o) => {
        const now = optionPayoff(o, stockOf(game, o.ticker)?.price ?? 0)
        return (
          <div key={o.id} className="loan-row">
            <span className="small">
              {o.ticker} {o.kind} @ {fmtPrice(o.strike)} on {fmtShares(o.shares)} {o.shares === 1 ? 'share' : 'shares'} · paid {compact(o.premium)} · worth{' '}
              <strong className={now >= o.premium ? 'positive' : 'negative'}>{compact(now)}</strong> today
            </span>
          </div>
        )
      })}
    </>
  )
}

function Account(props: ScreenProps & { size: number }) {
  const { game, size } = props
  const m = game.stocks
  const limit = marginLimit(game)
  const rows: [string, number][] = [
    ['Cash in the bank', game.money],
    ['Stocks and crypto', portfolioValue(game)],
    ['Bonds', bondsValue(game)],
    ['Owed on shorts', -shortLiability(game)],
    ['Margin loan', -m.marginDebt],
  ]
  return (
    <>
      <table className="ledger narrow">
        <tbody>
          {rows.map(([label, v]) => (
            <tr key={label}>
              <td>{label}</td>
              <td className={`num${v < 0 ? ' negative' : ''}`}>{fmtMoney(v)}</td>
            </tr>
          ))}
          <tr className="total">
            <td>Account equity</td>
            <td className="num">{fmtMoney(accountEquity(game))}</td>
          </tr>
        </tbody>
      </table>
      <p className="small">
        Your broker will lend up to half of what your stocks are worth at <strong>{pct(marginRate(game), 1)}</strong>. If your equity drops below a quarter of what you have riding on the market, they
        sell everything. That's a margin call.
      </p>
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'margin_borrow', amount: Math.min(size, limit) }} disabled={limit < 1000}>
          Borrow {compact(Math.min(size, limit))} on margin
        </Btn>
        <Btn {...props} action={{ type: 'margin_repay' }} disabled={m.marginDebt <= 0 || game.money <= 0}>
          Pay back margin
        </Btn>
        <span className="muted small">Can borrow {fmtMoney(limit)} more</span>
      </div>
    </>
  )
}

export function Markets(props: ScreenProps) {
  const { game } = props
  const m = game.stocks
  const [tab, setTab] = useState<Tab>('stocks')
  const [size, setSize] = useState(10_000)
  const [sector, setSector] = useState<string>('all')
  const [open, setOpen] = useState<string | null>(null)
  const sectors = [...new Set(m.stocks.filter((x) => x.sector !== 'crypto').map((x) => x.sector))]
  const companies = m.stocks.filter(
    (x) =>
      x.sector !== 'crypto' &&
      (sector === 'all' || x.sector === sector || (sector === 'mine' && (game.stocks.holdings[x.ticker] || game.stocks.shorts[x.ticker] || x.businessId || managedIn(game, x.ticker).length))),
  )
  const coins = m.stocks.filter((x) => x.sector === 'crypto')
  const taken = m.stocks.filter((x) => isCompany(x) && stakeIn(game, x.ticker) >= 0.2)
  if (open && companyOf(game, open)) return <CompanyView {...props} companyId={open} onBack={() => setOpen(null)} />
  return (
    <div className="stocks">
      <div className="re-controls">
        <nav className="tabs small-tabs">
          {(
            [
              ['stocks', 'Stocks'],
              ['crypto', 'Crypto'],
              ['bonds', 'Bonds'],
              ['options', 'Options'],
              ['account', 'Account & margin'],
            ] as [Tab, string][]
          ).map(([id, label]) => (
            <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </nav>
        <label className="small muted">
          Trade size{' '}
          <AmountPick amounts={SIZES} value={size} onChange={setSize} />
        </label>
      </div>
      <p className="small">
        Market {m.change >= 0 ? 'up' : 'down'} {Math.abs(Math.round(m.change * 1000) / 10)}% last year · Stocks <strong>{compact(portfolioValue(game))}</strong> · Bonds {compact(bondsValue(game))} ·
        Cash {compact(game.money)}
      </p>
      {tab === 'stocks' && (
        <>
          {taken.length > 0 && (
            <p className="status small">
              {taken.map((x) => `${pct(stakeIn(game, x.ticker))} of ${x.name}`).join(', ')}. Own {pct(TAKEOVER_STAKE)} and you can take it over.
            </p>
          )}
          <div className="button-wrap">
            <select className="select small" value={sector} onChange={(e) => setSector(e.target.value)}>
              <option value="all">All sectors</option>
              <option value="mine">Only what I hold (yours and managed)</option>
              {sectors.map((x) => (
                <option key={x} value={x}>
                  {SECTOR_LABELS[x]}
                </option>
              ))}
            </select>
            <span className="muted small">Click a company to see who runs it and how they know you.</span>
          </div>
          <StockTable {...props} stocks={companies} size={size} onOpen={setOpen} />
          <p className="muted small">Big orders move the price. Dividends are paid every year; if you're short, you pay them.</p>
        </>
      )}
      {tab === 'crypto' && (
        <>
          <StockTable {...props} stocks={coins} size={size} />
          <p className="muted small">No dividends, no earnings, no floor. Coins can triple or vanish in a year.</p>
        </>
      )}
      {tab === 'bonds' && <Bonds {...props} size={size} />}
      {tab === 'options' && <Options {...props} size={size} />}
      {tab === 'account' && <Account {...props} size={size} />}
    </div>
  )
}

function TenderBid(props: ScreenProps & { ticker: string }) {
  const { game, ticker } = props
  const [open, setOpen] = useState(false)
  const [premium, setPremium] = useState(TENDER_PREMIUMS[1])
  // Only offered when you could really afford to buy control: no hostile bids for Toyota on a starter salary.
  if (!open && tenderProblem(game, ticker, TENDER_PREMIUMS[0])) return null
  if (!open)
    return (
      <button className="btn small ghost" onClick={() => setOpen(true)} disabled={props.locked}>
        Hostile bid…
      </button>
    )
  const why = tenderProblem(game, ticker, premium)
  return (
    <>
      <select className="select small" value={premium} onChange={(e) => setPremium(Number(e.target.value))}>
        {TENDER_PREMIUMS.map((p) => (
          <option key={p} value={p}>
            +{Math.round(p * 100)}% ({Math.round(tenderOdds(p) * 100)}% odds)
          </option>
        ))}
      </select>
      <Btn {...props} action={{ type: 'tender_offer', ticker, premium }} disabled={!!why} title={why ?? `Buys up to 51% for ${fmtMoney(tenderCost(game, ticker, premium))}`} danger>
        Bid {fmtMoney(tenderCost(game, ticker, premium))}
      </Btn>
    </>
  )
}

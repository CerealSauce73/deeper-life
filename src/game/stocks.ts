import { stockTilt } from './economy'
import { takeForcedMove } from './sandbox'
import { capitalGainsTax, recordTax } from './tax'
import type { Rng } from './rng'
import type { GameState, Outcome, Sector, Stock, StockMarket } from './types'
import { addLog, fmtMoney } from './util'
import { COMPANIES, FICTIONAL, companyByTicker } from './companies'
import { listingFor, worldPulse } from './world'

interface StockSeed {
  ticker: string
  name: string
  sector: Sector
  price: number
  dividend: number
  beta: number
  /** Millions of shares. */
  shares: number
}

/** Index funds and coins. The made-up companies are in FICTIONAL, next to the real ones. */
const SEEDS: StockSeed[] = [
  { ticker: 'IDX', name: 'Total Market Index Fund', sector: 'index', price: 100, dividend: 0.015, beta: 1, shares: 0 },
  { ticker: 'BGLD', name: 'BitGold', sector: 'crypto', price: 30_000, dividend: 0, beta: 0, shares: 0 },
  { ticker: 'MOON', name: 'MoonCoin', sector: 'crypto', price: 2, dividend: 0, beta: 0, shares: 0 },
]

export const SECTOR_LABELS: Record<Sector, string> = {
  index: 'Index fund',
  tech: 'Tech',
  food: 'Food & drink',
  retail: 'Retail',
  energy: 'Energy',
  finance: 'Finance',
  health: 'Health',
  industrial: 'Industrial',
  media: 'Media',
  auto: 'Autos',
  luxury: 'Luxury goods',
  aerospace: 'Aerospace',
  leisure: 'Travel & leisure',
  telecom: 'Telecom',
  transport: 'Transport',
  utilities: 'Utilities',
  realty: 'Real estate',
  services: 'Professional services',
  crypto: 'Crypto',
}

export function newStockMarket(): StockMarket {
  return {
    stocks: [
      ...SEEDS.map((x) => ({ ...x, shares: x.shares * 1_000_000, history: [x.price] })),
      ...Object.values(COMPANIES)
        .filter((c) => c.ticker)
        .map(listingFor),
      ...Object.values(FICTIONAL).map(listingFor),
    ],
    holdings: {},
    costBasis: {},
    change: 0,
    rate: 0.04,
    bonds: [],
    shorts: {},
    options: [],
    marginDebt: 0,
  }
}

const stock = (s: GameState, ticker: string) => s.stocks.stocks.find((x) => x.ticker === ticker)
export const stockOf = (s: GameState, ticker: string): Stock | undefined => stock(s, ticker)

/** Index funds and coins have no company behind them to buy or vote. */
export const isCompany = (st: Stock) => st.sector !== 'index' && st.sector !== 'crypto'
export const marketCap = (st: Stock) => Math.round(st.price * st.shares)
/** Yearly growth a company loses to its own size: none below $500B (in today's money, so it grows with the market), 3.5 points per doubling above. */
export const sizeDrag = (cap: number, market = 1) => {
  // The game has no inflation, so giants are held near real-world scale: today's biggest are about $4-5T.
  const line = 1.5e12 * Math.sqrt(Math.max(1, market))
  return cap > line ? 0.07 * Math.log2(cap / line) : 0
}

/** Value of the stocks you own, not counting your own company. */
export function portfolioValue(s: GameState): number {
  return Object.entries(s.stocks.holdings).reduce((sum, [t, n]) => sum + (stock(s, t)?.price ?? 0) * n, 0)
}

export const TRADE_AMOUNTS = [1_000, 10_000, 100_000, 1_000_000, 10_000_000]

/** Big orders move the price: buying 1% of a company pushes it up about half a percent. */
function impact(st: Stock, dollars: number): number {
  if (!isCompany(st) || !st.shares) return 0
  return Math.min(0.5, (dollars / marketCap(st)) * 0.5)
}

export function buyStock(s: GameState, ticker: string, dollars: number): Outcome | null {
  const st = stock(s, ticker)
  if (!st || st.businessId || s.character.age < 18 || dollars <= 0 || s.money < dollars) return null
  const move = impact(st, dollars)
  const avg = st.price * (1 + move / 2)
  // Fractional coins are fine; company shares come whole.
  const shares = st.sector === 'crypto' ? Math.floor((dollars / avg) * 10_000) / 10_000 : Math.floor(dollars / avg)
  if (shares <= 0) return null
  if (isCompany(st) && st.shares && (s.stocks.holdings[ticker] ?? 0) + shares > st.shares) return null
  const cost = Math.round(shares * avg * 100) / 100
  return {
    text: `You bought ${fmtShares(shares)} ${st.sector === 'crypto' ? '' : 'shares of '}${st.name} (${st.ticker}) for ${fmtMoney(cost)}.`,
    tone: 'neutral',
    money: -cost,
    apply: (g) => {
      const x = stock(g, ticker)!
      g.stocks.holdings[ticker] = (g.stocks.holdings[ticker] ?? 0) + shares
      g.stocks.costBasis[ticker] = (g.stocks.costBasis[ticker] ?? 0) + cost
      x.price = round2(x.price * (1 + move))
    },
  }
}

/** Sells up to `dollars` worth, or everything when `dollars` is 'all'. */
export function sellStock(s: GameState, ticker: string, dollars: number | 'all'): Outcome | null {
  const st = stock(s, ticker)
  const held = s.stocks.holdings[ticker] ?? 0
  if (!st || held <= 0) return null
  const wanted = dollars === 'all' ? held : st.sector === 'crypto' ? dollars / st.price : Math.max(1, Math.floor(dollars / st.price))
  const shares = Math.min(held, wanted)
  const move = impact(st, shares * st.price)
  const proceeds = Math.round(shares * st.price * (1 - move / 2) * 100) / 100
  const basis = ((s.stocks.costBasis[ticker] ?? 0) * shares) / held
  const gain = proceeds - basis
  return {
    text: `You sold ${fmtShares(shares)} ${st.sector === 'crypto' ? st.ticker : `shares of ${st.ticker}`} for ${fmtMoney(proceeds)} (${gain >= 0 ? 'a gain of ' : 'a loss of '}${fmtMoney(Math.abs(gain))}).`,
    tone: gain >= 0 ? 'good' : 'bad',
    money: proceeds,
    capitalGain: gain,
    apply: (g) => {
      const left = held - shares
      if (left > 1e-6) {
        g.stocks.holdings[ticker] = left
        g.stocks.costBasis[ticker] = (g.stocks.costBasis[ticker] ?? 0) - basis
      } else {
        delete g.stocks.holdings[ticker]
        delete g.stocks.costBasis[ticker]
      }
      const x = stock(g, ticker)!
      x.price = round2(Math.max(0.01, x.price * (1 - move)))
    },
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100
export const fmtShares = (n: number) => (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toLocaleString('en-US', { maximumFractionDigits: 4 }))

const SECTOR_TREND: Record<Sector, number> = {
  index: 0,
  tech: 0.02,
  food: 0,
  retail: -0.005,
  energy: 0,
  finance: 0,
  health: 0.01,
  industrial: 0,
  media: -0.005,
  auto: -0.005,
  luxury: 0.01,
  aerospace: 0.005,
  leisure: 0,
  telecom: -0.005,
  transport: 0,
  utilities: 0,
  realty: 0,
  services: 0,
  crypto: 0,
}

/** Do you have money riding on this ticker? */
const exposed = (s: GameState, t: string) => !!s.stocks.holdings[t] || !!s.stocks.shorts[t] || s.stocks.options.some((o) => o.ticker === t)

/** Moves the market for a year: prices, news, splits, IPOs and failures. Returns dividends (minus those owed on shorts). */
export function stockTick(s: GameState, rng: Rng): number {
  const m = s.stocks
  // Shaped like the real US market since the 1950s, after inflation (the game has none): about 4.5% a year in price (6.5% with dividends) on average,
  // a swing of about 17% either way, a down year a bit more than one year in four, and a fall of 20% or more about one year in 18.
  // The business cycle tilts the year: recessions drag stocks down, recoveries bounce them back.
  let change = 0.065 + stockTilt(s) + (rng.next() + rng.next() + rng.next() - 1.5) * 0.29
  const roll = rng.next()
  const invested = Object.keys(m.holdings).length > 0 || Object.keys(m.shorts).length > 0 || s.businesses.some((b) => b.listing)
  if (roll < 0.012) change = -(0.2 + rng.next() * 0.18)
  if (change <= -0.2) {
    if (invested) addLog(s, `The stock market crashed ${Math.round(-change * 100)}%.`, 'bad')
  } else if (change >= 0.25) {
    if (invested) addLog(s, `The stock market had a huge year, up ${Math.round(change * 100)}%.`, 'good')
  }
  const forced = takeForcedMove(s, 'stockMove')
  if (forced !== null) {
    change = forced
    addLog(s, `[Sandbox] The stock market ${change >= 0 ? 'rose' : 'fell'} ${Math.round(Math.abs(change) * 100)}%, just as you ordered.`, change >= 0 ? 'good' : 'bad')
  }
  m.change = Math.round(change * 1000) / 1000
  // Rates are set by the central bank with the business cycle (economy.ts); without it they just drift.
  if (!s.economy) m.rate = Math.round(Math.max(0.005, Math.min(0.1, m.rate + (rng.next() - 0.5) * 0.012 + (change < -0.15 ? -0.015 : 0))) * 1000) / 1000

  let dividends = 0
  // How far the whole market has come since the start: size limits grow with it.
  const market = (m.stocks.find((x) => x.sector === 'index')?.price ?? 100) / 100
  for (const st of [...m.stocks]) {
    if (st.businessId) continue // priced from the company itself
    st.news = undefined
    let move = st.sector === 'index' ? change : st.sector === 'crypto' ? cryptoMove(s, st, rng) : m.rate + st.beta * (change - m.rate) + (rng.next() - 0.5) * 0.3 + SECTOR_TREND[st.sector]
    // A newly listed company swings wildly in its first year.
    if (st.listedAt !== undefined && s.character.age - st.listedAt <= 1) move += (rng.next() - 0.45) * 0.8
    if (isCompany(st)) move += companyNews(s, st, rng)
    if (isCompany(st)) {
      const pulse = worldPulse(s, st)
      move += pulse.move
      if (pulse.news) {
        st.news = pulse.news
        if (exposed(s, st.ticker)) addLog(s, `${pulse.news} (${st.ticker})`, pulse.move >= 0 ? 'good' : 'bad')
      }
    }
    // Giants can't outgrow the world economy: past half a trillion, growth slows the bigger they get.
    if (isCompany(st) && st.shares) move -= sizeDrag(marketCap(st), market)
    // The real companies are too big to vanish: they swing less on their own news and restructure instead of dying.
    const real = !!companyByTicker(st.ticker)
    st.price = Math.max(0.01, round2(st.price * (1 + move)))
    if (st.sector === 'crypto' && st.price < 0.02) {
      collapse(s, st, `${st.name} collapsed to nothing.`)
      continue
    }
    if (real && st.price < 0.5 && rng.chance(0.3)) {
      restructure(s, st)
    } else if (!real && isCompany(st) && st.price < 2 && rng.chance(0.3)) {
      collapse(s, st, `${st.name} (${st.ticker}) went bankrupt. Its shares are worthless.`)
      continue
    }
    if (!real && isCompany(st) && rng.chance(0.02) && !s.businesses.some((b) => b.listing?.ticker === st.ticker)) {
      acquired(s, st, rng)
      continue
    }
    if (isCompany(st) && (real ? st.price > 2500 : st.price > 400)) split(s, st, st.price > 1000 && !real ? 4 : real ? 5 : 2)
    st.history = [...st.history, st.price].slice(-10)
    const yieldPaid = (m.holdings[st.ticker] ?? 0) * st.price * st.dividend
    const owed = (m.shorts[st.ticker]?.shares ?? 0) * st.price * st.dividend
    dividends += yieldPaid - owed
  }
  maybeIpo(s, rng)
  return Math.round(dividends)
}

function cryptoMove(s: GameState, st: Stock, rng: Rng): number {
  const wild = st.ticker === 'MOON' ? 1.6 : 1
  const roll = rng.next()
  if (roll < 0.05 * wild) {
    st.news = 'Crypto winter: coins crashed.'
    return -rng.float(0.6, 0.85)
  }
  if (roll < 0.1 * wild) {
    st.news = 'A crypto mania sent coins to the moon.'
    return rng.float(1, 3) * (st.ticker === 'MOON' ? 1.5 : 1)
  }
  if (st.ticker === 'MOON' && roll < 0.19) {
    st.news = 'The MoonCoin founders vanished with the treasury.'
    return -0.995
  }
  return (rng.next() - 0.45) * 1.1 * wild + s.stocks.change * 0.5
}

const NEWS = [
  { weight: 4, text: (n: string) => `${n} beat earnings expectations.`, move: [0.1, 0.25] },
  { weight: 4, text: (n: string) => `${n} missed earnings badly.`, move: [-0.25, -0.1] },
  { weight: 1.5, text: (n: string) => `${n} was hit by an accounting scandal.`, move: [-0.45, -0.25] },
  { weight: 1.5, text: (n: string) => `${n} announced a breakthrough product.`, move: [0.25, 0.6] },
  { weight: 1, text: (n: string) => `${n}'s CEO quit without warning.`, move: [-0.15, -0.05] },
] as const

function companyNews(s: GameState, st: Stock, rng: Rng): number {
  if (!rng.chance(0.2)) return 0
  const n = rng.weighted(NEWS.map((item) => ({ item, weight: item.weight })))!
  st.news = n.text(st.name)
  if (exposed(s, st.ticker)) addLog(s, `${st.news} (${st.ticker})`, n.move[0] > 0 ? 'good' : 'bad')
  return rng.float(n.move[0], n.move[1])
}

/** Splits make each share cheaper without changing what you own. */
function split(s: GameState, st: Stock, n: number) {
  const m = s.stocks
  st.price = round2(st.price / n)
  st.shares *= n
  st.history = st.history.map((p) => round2(p / n))
  if (m.holdings[st.ticker]) m.holdings[st.ticker] *= n
  const sh = m.shorts[st.ticker]
  if (sh) {
    sh.shares *= n
    sh.entry = round2(sh.entry / n)
  }
  for (const o of m.options.filter((x) => x.ticker === st.ticker)) {
    o.shares *= n
    o.strike = round2(o.strike / n)
  }
  st.news = `${st.name} split its stock ${n}-for-1.`
  if (exposed(s, st.ticker)) addLog(s, st.news, 'neutral')
}

/** A company or coin dies: longs lose everything, shorts keep their winnings. */
function collapse(s: GameState, st: Stock, text: string) {
  const m = s.stocks
  if (exposed(s, st.ticker)) addLog(s, text, m.holdings[st.ticker] ? 'bad' : 'good')
  // Puts pay their full strike; calls expire worthless.
  for (const o of m.options) if (o.ticker === st.ticker && o.kind === 'put') s.money += Math.round(o.strike * o.shares)
  delete m.holdings[st.ticker]
  delete m.costBasis[st.ticker]
  delete m.shorts[st.ticker]
  m.options = m.options.filter((o) => o.ticker !== st.ticker)
  m.stocks = m.stocks.filter((x) => x !== st)
  s.flags[`dead_${st.ticker}`] = true
}

/** A big company goes through bankruptcy: shareholders are wiped out and it relists with new shares. */
function restructure(s: GameState, st: Stock) {
  const m = s.stocks
  if (exposed(s, st.ticker)) addLog(s, `${st.name} went through bankruptcy and came out with new owners. The old ${st.ticker} shares were canceled.`, m.holdings[st.ticker] ? 'bad' : 'good')
  for (const o of m.options) if (o.ticker === st.ticker && o.kind === 'put') s.money += Math.round(o.strike * o.shares)
  delete m.holdings[st.ticker]
  delete m.costBasis[st.ticker]
  delete m.shorts[st.ticker]
  m.options = m.options.filter((o) => o.ticker !== st.ticker)
  st.shares = Math.max(10_000_000, Math.round((st.price * st.shares * 4) / 10))
  st.price = 10
  st.history = [10]
  st.news = `${st.name} relisted after a bankruptcy restructuring.`
}

/** Another company buys this one at a premium. Shareholders are paid in cash. */
function acquired(s: GameState, st: Stock, rng: Rng) {
  const m = s.stocks
  const premium = rng.float(1.2, 1.5)
  const price = round2(st.price * premium)
  const held = m.holdings[st.ticker] ?? 0
  const short = m.shorts[st.ticker]
  if (held) {
    const paid = Math.round(held * price)
    const tax = capitalGainsTax(s, paid - (m.costBasis[st.ticker] ?? 0))
    s.money += paid - tax
    recordTax(s, tax)
    addLog(s, `${st.name} was bought out at ${fmtMoney(price)} a share. You were paid ${fmtMoney(paid)} for your shares${tax ? `, less ${fmtMoney(tax)} capital gains tax` : ''}.`, 'good')
  }
  if (short) {
    s.money -= Math.round(short.shares * price)
    addLog(s, `${st.name} was bought out at a ${Math.round((premium - 1) * 100)}% premium. Covering your short cost ${fmtMoney(short.shares * price)}.`, 'bad')
  }
  for (const o of m.options.filter((x) => x.ticker === st.ticker)) {
    const pay = o.kind === 'call' ? Math.max(0, price - o.strike) : Math.max(0, o.strike - price)
    s.money += Math.round(pay * o.shares)
  }
  delete m.holdings[st.ticker]
  delete m.costBasis[st.ticker]
  delete m.shorts[st.ticker]
  m.options = m.options.filter((o) => o.ticker !== st.ticker)
  m.stocks = m.stocks.filter((x) => x !== st)
}

const IPO_NAMES: Record<string, { first: string[]; last: string[] }> = {
  tech: { first: ['Quantum', 'Bright', 'Hyper', 'Cloudline', 'Vertex', 'Neural'], last: ['Labs', 'AI', 'Robotics', 'Networks', 'Software'] },
  health: { first: ['Genova', 'Vita', 'Cura', 'Bionic', 'Clearwater'], last: ['Therapeutics', 'Bio', 'Medical', 'Genomics'] },
  energy: { first: ['Tidal', 'Greenfield', 'Hydra', 'Polar'], last: ['Power', 'Energy', 'Batteries'] },
  retail: { first: ['Urban', 'Maple', 'Northside', 'Bloom'], last: ['Outfitters', 'Goods', 'Market'] },
  food: { first: ['Harvest', 'Golden', 'Fresh', 'Hearth'], last: ['Kitchens', 'Foods', 'Coffee Co.'] },
  media: { first: ['Starlight', 'Echo', 'Lantern'], last: ['Studios', 'Media', 'Streaming'] },
}

/** New companies list on the market over time, so you can get in early. */
function maybeIpo(s: GameState, rng: Rng) {
  const m = s.stocks
  if (m.stocks.filter((x) => isCompany(x) && !x.businessId && !companyByTicker(x.ticker) && !FICTIONAL[x.ticker]).length >= 12 || !rng.chance(0.3)) return
  const sector = rng.pick(Object.keys(IPO_NAMES)) as Sector
  const names = IPO_NAMES[sector]
  const name = `${rng.pick(names.first)} ${rng.pick(names.last)}`
  if (m.stocks.some((x) => x.name === name)) return
  const letters = name.toUpperCase().replace(/[^A-Z]/g, '')
  const ticker = [letters.slice(0, 4), letters.slice(0, 3) + letters.slice(-1), letters.slice(0, 2) + letters.slice(-2)].find(
    (t) => !m.stocks.some((x) => x.ticker === t) && !s.flags[`dead_${t}`] && !FICTIONAL[t] && !companyByTicker(t),
  )
  if (!ticker) return
  const price = rng.int(12, 40)
  m.stocks.push({ ticker, name, sector, price, history: [price], dividend: 0, beta: rng.float(1.3, 2), shares: rng.int(8, 40) * 1_000_000, listedAt: s.character.age })
  if (s.character.age >= 18) addLog(s, `${name} went public as ${ticker} at ${fmtMoney(price)} a share.`, 'neutral')
}

/** Adds or refreshes your own public company on the market. */
export function listCompany(s: GameState, businessId: string, sector: Sector = 'retail') {
  const b = s.businesses.find((x) => x.id === businessId)
  if (!b?.listing) return
  let st = s.stocks.stocks.find((x) => x.businessId === businessId)
  if (!st) {
    st = { ticker: b.listing.ticker, name: b.name, sector, price: b.listing.price, history: [], dividend: 0, beta: 1.2, businessId, shares: b.listing.shares }
    s.stocks.stocks.push(st)
  }
  st.businessId = businessId
  st.price = b.listing.price
  st.shares = b.listing.shares
  st.history = [...st.history, st.price].slice(-10)
}

export function delistCompany(s: GameState, businessId: string) {
  s.stocks.stocks = s.stocks.stocks.filter((x) => x.businessId !== businessId)
}

// Big-company life: IPO roadshows, activist investors, hostile bids for your company, tender
// offers for someone else's, and spinning a division off into its own company.

import { BUSINESSES, MAX_BUSINESSES, SHARE_COUNT, UNDERWRITERS, execSalary, ipoDemand, ipoProblem, privateValue, valuation, type Underwriter } from './business'
import type { GameEvent } from './events'
import { syncRegions } from './hq'
import { execName, randomTrait } from './ops'
import type { Rng } from './rng'
import { delistCompany, listCompany, marketCap, stockOf } from './stocks'
import type { Business, GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'
import { noteHostile } from './world'

const biz = (s: GameState, id: string) => s.businesses.find((b) => b.id === id)
const pctOf = (n: number) => `${Math.round(n * 100)}%`

// ---------- IPO roadshow ----------

/** Bankers' and lawyers' bills for the roadshow, paid by the company whether or not it lists. */
export const roadshowCost = (b: Business) => Math.max(250_000, Math.round(privateValue(b) * 0.003))

export function roadshowProblem(s: GameState, id: string): string | null {
  const b = biz(s, id)
  if (!b) return 'No such company.'
  const why = ipoProblem(s, b)
  if (why) return why
  if (b.roadshow?.age === s.character.age) return 'Already did a roadshow this year.'
  if (b.cash < roadshowCost(b)) return `${b.name} needs ${fmtMoney(roadshowCost(b))} in cash for the roadshow.`
  return null
}

/** Two weeks of meetings with fund managers in New York, Boston and London to build the order book. */
export function roadshow(s: GameState, rng: Rng, id: string, bank: Underwriter): Outcome | null {
  if (roadshowProblem(s, id) || !UNDERWRITERS[bank]) return null
  const b = biz(s, id)!
  const demand = ipoDemand(s, rng, b, bank)
  const cost = roadshowCost(b)
  return {
    text: `${UNDERWRITERS[bank].label} took ${b.name} on a roadshow: two weeks of pitches to fund managers in New York, Boston and London. The order book is ${demand}x covered${demand >= 5 ? ', a hot deal' : demand < 1 ? '. Investors are lukewarm' : ''}. It cost ${fmtMoney(cost)}. Set the price and list this year.`,
    tone: demand >= 1 ? 'good' : 'neutral',
    apply: (g) => {
      const x = biz(g, id)!
      x.cash -= cost
      x.roadshow = { age: g.character.age, bank, demand }
    },
  }
}

// ---------- Activist investors ----------

const FUNDS = ['Elliott Management', 'Starboard Value', 'Trian Partners', 'Pershing Square', 'Third Point', 'ValueAct Capital', 'Icahn Enterprises', 'Jana Partners']

const underperforming = (b: Business) => {
  const h = b.history
  const slipping = h.length >= 2 && h[h.length - 1] < h[h.length - 2]
  return !!b.listing && b.ownership < 0.5 && (slipping || b.listing.price < b.listing.ipoPrice * 0.85)
}

// ---------- Hostile bids for your company ----------

const bidPremium = (s: GameState) => 0.3 + ((s.character.age * 7) % 25) / 100
const RAIDERS = ['Blackstone', 'KKR', 'Apollo', 'Berkshire Hathaway', 'a Saudi sovereign fund', 'a Silicon Valley rival', 'a European conglomerate']

/** Your shares in a public company, sold at a takeover price. Removes it. */
function sellOut(g: GameState, id: string, premium: number) {
  const x = biz(g, id)
  if (!x?.listing) return 0
  const proceeds = Math.round(x.listing.price * x.listing.shares * x.ownership * (1 + premium))
  g.money += proceeds
  g.businesses = g.businesses.filter((y) => y.id !== id)
  delistCompany(g, id)
  return proceeds
}

const focusBiz = (s: GameState) => biz(s, String(s.flags.focus ?? ''))

export const CORP_EVENTS: GameEvent[] = [
  {
    id: 'activist_investor',
    minAge: 25,
    cooldown: 3,
    weight: 1.5,
    when: (s) => s.businesses.some(underperforming),
    focus: (s, rng) => {
      const list = s.businesses.filter(underperforming)
      return list.length ? rng.pick(list).id : undefined
    },
    text: (s) => {
      const b = focusBiz(s)!
      const fund = FUNDS[(s.character.age + b.name.length) % FUNDS.length]
      return `${fund} bought ${pctOf(0.05 + (b.name.length % 5) / 100)} of ${b.name} and sent a public letter: the stock is lagging, and they want two board seats, a big share buyback and a plan to sell off the weakest locations.`
    },
    choices: [
      {
        label: 'Settle: give them board seats and the buyback',
        resolve: (s) => {
          const id = s.flags.focus as string
          const b = biz(s, id)!
          const buyback = Math.round(Math.max(0, b.cash) * 0.3)
          return {
            text: `You gave the activist two board seats. ${b.name} spent ${fmtMoney(buyback)} buying back stock, and the shares jumped. You'll have company in the boardroom.`,
            tone: 'neutral',
            apply: (g) => {
              const x = biz(g, id)!
              x.cash -= buyback
              if (x.listing) x.listing.price = Math.round(x.listing.price * 1.08 * 100) / 100
              if (x.board) x.board.confidence = clamp(x.board.confidence - 5)
              x.activist = { name: FUNDS[(s.character.age + b.name.length) % FUNDS.length], stake: 0.06, since: g.character.age }
            },
          }
        },
      },
      {
        label: 'Do what they ask: sell the weakest locations',
        resolve: (s) => {
          const id = s.flags.focus as string
          const b = biz(s, id)!
          const cut = Math.max(1, Math.round(b.locations * 0.12))
          const cash = Math.round(BUSINESSES[b.type].expand * cut * 0.6)
          return {
            text: `${b.name} sold its ${cut} weakest locations for ${fmtMoney(cash)} and promised margins over growth. The activist cheered, and so did the stock.`,
            tone: 'good',
            apply: (g) => {
              const x = biz(g, id)!
              x.locations = Math.max(1, x.locations - cut)
              x.cash += cash
              syncRegions(g, x)
              if (x.listing) x.listing.price = Math.round(x.listing.price * 1.12 * 100) / 100
              if (x.board) x.board.confidence = clamp(x.board.confidence + 6)
            },
          }
        },
      },
      {
        label: 'Fight a proxy war',
        resolve: (s, rng) => {
          const id = s.flags.focus as string
          const b = biz(s, id)!
          const cost = Math.max(2_000_000, Math.round(valuation(b) * 0.004))
          const odds = clamp((b.ownership * 120 + (b.board?.confidence ?? 50) * 0.6 + rng.int(-10, 10)) / 1, 5, 90) / 100
          const won = rng.chance(odds)
          return won
            ? { text: `You spent ${fmtMoney(cost)} of ${b.name}'s money on lawyers, proxy solicitors and ads. Shareholders voted with you, and the activist sold out.`, tone: 'good', stats: { happiness: 5 }, apply: (g) => { const x = biz(g, id)!; x.cash -= cost; if (x.board) x.board.confidence = clamp(x.board.confidence + 8) } }
            : {
                text: `You spent ${fmtMoney(cost)} on the fight and lost. Shareholders gave the activist three board seats${b.ceo ? ', and the new board replaced you as CEO' : ''}.`,
                tone: 'bad',
                stats: { happiness: -10 },
                apply: (g) => {
                  const x = biz(g, id)!
                  x.cash -= cost
                  if (x.board) x.board.confidence = 40
                  if (x.ceo) {
                    const skill = rng.int(60, 85)
                    x.execs.ceo = { name: execName(rng), skill, salary: execSalary(x, skill), trait: randomTrait(rng), since: g.character.age }
                    x.ceo = false
                    x.ownerPay = 0
                  }
                },
              }
        },
      },
    ],
  },
  {
    id: 'hostile_bid',
    minAge: 25,
    cooldown: 5,
    weight: 0.8,
    when: (s) => s.businesses.some((b) => b.listing && b.ownership < 0.35),
    focus: (s, rng) => {
      const list = s.businesses.filter((b) => b.listing && b.ownership < 0.35)
      return list.length ? rng.pick(list).id : undefined
    },
    text: (s) => {
      const b = focusBiz(s)!
      return `${RAIDERS[(s.character.age + b.name.length) % RAIDERS.length]} launched a hostile bid for ${b.name}: ${pctOf(bidPremium(s))} over the market price, straight to shareholders. You own ${pctOf(b.ownership)}.`
    },
    choices: [
      {
        label: 'Take the money',
        resolve: (s) => {
          const id = s.flags.focus as string
          const b = biz(s, id)!
          const p = bidPremium(s)
          const proceeds = Math.round(b.listing!.price * b.listing!.shares * b.ownership * (1 + p))
          return { text: `You tendered your shares. ${b.name} is theirs, and your ${pctOf(b.ownership)} came to ${fmtMoney(proceeds)}.`, tone: 'good', capitalGain: Math.max(0, proceeds - b.invested), stats: { happiness: 4 }, apply: (g) => void sellOut(g, id, p) }
        },
      },
      {
        label: 'Adopt a poison pill',
        resolve: (s, rng) => {
          const id = s.flags.focus as string
          const b = biz(s, id)!
          const hold = rng.chance(clamp((b.board?.confidence ?? 50) + b.ownership * 60, 10, 90) / 100)
          return hold
            ? { text: `The board backed you and adopted a poison pill. The raider walked away, and the stock settled a little higher than before.`, tone: 'good', apply: (g) => { const x = biz(g, id)!; if (x.listing) x.listing.price = Math.round(x.listing.price * 1.05 * 100) / 100 } }
            : (() => {
                const p = bidPremium(s) * 0.8
                const proceeds = Math.round(b.listing!.price * b.listing!.shares * b.ownership * (1 + p))
                return { text: `The board refused a poison pill and sold to the raider at a slightly lower price. Your shares came to ${fmtMoney(proceeds)}.`, tone: 'bad', capitalGain: Math.max(0, proceeds - b.invested), stats: { happiness: -8 }, apply: (g: GameState) => void sellOut(g, id, p) }
              })()
        },
      },
      {
        label: 'Buy enough shares to block it',
        resolve: (s) => {
          const id = s.flags.focus as string
          const b = biz(s, id)!
          const need = Math.max(0, 0.5 - b.ownership)
          const cost = Math.round(b.listing!.price * b.listing!.shares * need * (1 + bidPremium(s)))
          if (s.money < cost) return { text: `Blocking it would take ${fmtMoney(cost)} you don't have in cash. The raider won, and your shares were bought at their price.`, tone: 'bad', apply: (g) => void sellOut(g, id, bidPremium(s)) }
          return { text: `You spent ${fmtMoney(cost)} buying ${pctOf(need)} of ${b.name} at the raider's price. With 50% you can't be taken over.`, tone: 'good', money: -cost, apply: (g) => { const x = biz(g, id)!; x.ownership = 0.5; x.invested += cost } }
        },
      },
    ],
  },
]

// ---------- Tender offers for someone else's company ----------

export const TENDER_PREMIUMS = [0.2, 0.35, 0.5]
const TAKEOVER_SECTORS = ['tech', 'food', 'retail', 'energy', 'finance', 'health', 'industrial', 'media', 'auto', 'luxury', 'aerospace', 'leisure']

export function tenderProblem(s: GameState, ticker: string, premium: number): string | null {
  const st = stockOf(s, ticker)
  if (!st || st.businessId || !TAKEOVER_SECTORS.includes(st.sector)) return 'Not a company you can bid for.'
  if (!TENDER_PREMIUMS.includes(premium)) return 'Pick a premium.'
  if (s.character.age < 21) return 'Must be 21+.'
  if (s.businesses.length >= MAX_BUSINESSES) return `You can run ${MAX_BUSINESSES} companies at most.`
  const cost = tenderCost(s, ticker, premium)
  if (s.money < cost) return `Needs ${fmtMoney(cost)} in cash to buy up to 51%.`
  return null
}

/** What it takes to reach 51% at a premium, plus 1% to the bankers. */
export function tenderCost(s: GameState, ticker: string, premium: number) {
  const st = stockOf(s, ticker)
  if (!st?.shares) return 0
  const have = (s.stocks.holdings[ticker] ?? 0) / st.shares
  const need = Math.max(0, 0.51 - have)
  return Math.round(marketCap(st) * need * (1 + premium) + marketCap(st) * 0.01)
}

export const tenderOdds = (premium: number) => clamp(25 + premium * 120, 10, 90) / 100

/** A tender offer straight to shareholders. If enough sell, you have control and can take it over. */
export function tenderOffer(s: GameState, rng: Rng, ticker: string, premium: number): Outcome | null {
  if (tenderProblem(s, ticker, premium)) return null
  const st = stockOf(s, ticker)!
  const cost = tenderCost(s, ticker, premium)
  const fees = Math.round(marketCap(st) * 0.01)
  if (!rng.chance(tenderOdds(premium))) {
    return {
      text: `You offered ${pctOf(premium)} over market for ${st.name}. The board adopted a poison pill and not enough shareholders tendered. Your bankers still billed ${fmtMoney(fees)}.`,
      tone: 'bad',
      money: -fees,
      apply: (g) => noteHostile(g, ticker),
    }
  }
  const shares = Math.max(0, Math.round(st.shares * 0.51 - (s.stocks.holdings[ticker] ?? 0)))
  return {
    text: `Your hostile bid worked: shareholders tendered ${shares.toLocaleString('en-US')} shares of ${st.name} at ${pctOf(premium)} over market, for ${fmtMoney(cost)}. You own 51%. Take it over from the Markets screen.`,
    tone: 'good',
    money: -cost,
    stats: { happiness: 6 },
    apply: (g) => {
      g.stocks.holdings[ticker] = (g.stocks.holdings[ticker] ?? 0) + shares
      g.stocks.costBasis[ticker] = (g.stocks.costBasis[ticker] ?? 0) + cost - fees
      noteHostile(g, ticker)
    },
  }
}

// ---------- Spin-offs ----------

export const SPIN_SHARES = [0.25, 0.4]

export function spinProblem(s: GameState, id: string): string | null {
  const b = biz(s, id)
  if (!b) return 'No such company.'
  if (b.practice || b.pe || b.franchiseOf) return "This kind of company can't be split."
  if (b.locations < 20) return 'Needs 20+ locations to split off a division.'
  if (b.board && b.ownership < 0.5 && !b.ceo) return 'The board would have to agree.'
  if (s.businesses.length >= MAX_BUSINESSES) return `You can run ${MAX_BUSINESSES} companies at most.`
  return null
}

/** Splits part of the locations into a new company owned by the same people. Public companies hand shareholders stock in the new one. */
export function spinOff(s: GameState, rng: Rng, id: string, share: number, name: string): Outcome | null {
  if (spinProblem(s, id) || !SPIN_SHARES.includes(share)) return null
  const b = biz(s, id)!
  const moved = Math.max(1, Math.round(b.locations * share))
  const title = name.trim() || `${b.name.split(' ')[0]} ${['Brands', 'Holdings', 'Group', 'Co.'][b.locations % 4]}`
  return {
    text: `${b.name} spun off ${moved} locations as ${title}. You own the same ${pctOf(b.ownership)} of both, tax-free${b.listing ? ', and the new company lists on its own' : ''}. Focused companies tend to be worth more than the sum of their parts.`,
    tone: 'good',
    stats: { happiness: 4 },
    apply: (g) => {
      const x = biz(g, id)!
      const n = structuredClone(x)
      n.id = newId(g, 'biz')
      n.name = title
      n.locations = moved
      x.locations -= moved
      const cash = Math.round(x.cash * share)
      n.cash = cash
      x.cash -= cash
      n.equipment = Math.round(x.equipment * share)
      x.equipment -= n.equipment
      n.paidIn = Math.round(x.paidIn * share)
      n.invested = Math.round(x.invested * share)
      x.invested -= n.invested
      n.history = []
      n.books = []
      n.period = { startCash: cash, contributions: 0, distributions: 0, capex: 0, skimmed: 0 }
      n.lastYear = { revenue: Math.round(x.lastYear.revenue * share), costs: Math.round(x.lastYear.costs * share), profit: Math.round(x.lastYear.profit * share) }
      x.lastYear = { revenue: x.lastYear.revenue - n.lastYear.revenue, costs: x.lastYear.costs - n.lastYear.costs, profit: x.lastYear.profit - n.lastYear.profit }
      n.cooking = 0
      n.fakeProfit = 0
      n.skimmed = 0
      n.founded = g.character.age
      delete n.ops
      delete n.hq
      delete n.regions
      delete n.hqOffer
      delete n.heirId
      delete n.roadshow
      delete n.activist
      // A new management team; you chair the board.
      const skill = rng.int(55, 85)
      n.execs = { ceo: { name: execName(rng), skill, salary: execSalary(n, skill), trait: randomTrait(rng), since: g.character.age } }
      n.ceo = false
      n.ownerPay = 0
      syncRegions(g, x)
      syncRegions(g, n)
      if (x.listing) {
        // Investors pay up for focus.
        x.listing.price = Math.round(x.listing.price * (1 - share) * 1.05 * 100) / 100
        const price = Math.round(((privateValue(n) * 1.08) / SHARE_COUNT) * 100) / 100
        let ticker = title.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) || 'SPIN'
        while (g.stocks.stocks.some((t) => t.ticker === ticker)) ticker = `${ticker.slice(0, 3)}${rng.int(1, 9)}`
        n.listing = { ticker, shares: SHARE_COUNT, price, ipoPrice: price, ipoAge: g.character.age }
        n.board = { seats: 7, confidence: 65 }
        g.businesses.push(n)
        listCompany(g, n.id, BUSINESSES[n.type].sector)
        listCompany(g, x.id, BUSINESSES[x.type].sector)
      } else g.businesses.push(n)
      n.value = valuation(n)
      x.value = valuation(x)
    },
  }
}

/** Each birthday: activist funds come and go. */
export function corpTick(s: GameState) {
  for (const b of s.businesses) {
    if (b.activist && s.character.age - b.activist.since >= 3) {
      addLog(s, `${b.activist.name} sold its stake in ${b.name} and left the board.`, 'neutral')
      delete b.activist
    }
    if (b.roadshow && b.roadshow.age < s.character.age) delete b.roadshow
  }
}

// ---------- Actions ----------

export type CorpAction =
  | { type: 'ipo_roadshow'; businessId: string; bank: Underwriter }
  | { type: 'tender_offer'; ticker: string; premium: number }
  | { type: 'spin_off'; businessId: string; share: number; name: string }
export const CORP_TYPES = ['ipo_roadshow', 'tender_offer', 'spin_off']

export function corpAction(s: GameState, rng: Rng, a: CorpAction): Outcome | null {
  switch (a.type) {
    case 'ipo_roadshow':
      return roadshow(s, rng, a.businessId, a.bank)
    case 'tender_offer':
      return tenderOffer(s, rng, a.ticker, a.premium)
    case 'spin_off':
      return spinOff(s, rng, a.businessId, a.share, a.name)
  }
}
export const corpKey = (a: CorpAction): string | null => (a.type === 'tender_offer' ? `tender:${a.ticker}` : a.type === 'spin_off' ? `spin:${a.businessId}` : null)

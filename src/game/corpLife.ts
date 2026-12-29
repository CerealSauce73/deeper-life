import { BUSINESSES, payDamages, staffCount } from './business'
import type { GameEvent } from './events'
import { syncRegions } from './hq'
import type { Rng } from './rng'
import type { Business, BusinessType, GameState } from './types'
import { clamp, fmtMoney } from './util'

// Big-company moments that real companies live through: union drives, product recalls,
// government contracts and antitrust investigations. Each event is about one of your companies.

const biz = (s: GameState) => s.businesses.find((b) => b.id === s.flags.focus)
const pick = (list: Business[], rng: Rng) => (list.length ? rng.pick(list).id : undefined)
const rev = (b: Business) => Math.max(0, b.lastYear.revenue)
const onBiz = (s: GameState, f: (b: Business, g: GameState) => void) => {
  const id = s.flags.focus as string
  return (g: GameState) => {
    const b = g.businesses.find((x) => x.id === id)
    if (b) f(b, g)
  }
}

/** Mostly frontline workforces, where unions organize. */
const UNION_TYPES: BusinessType[] = [
  'coffee_shop',
  'restaurant',
  'retail_store',
  'hotel',
  'factory',
  'trucking',
  'airline',
  'construction',
  'medical_clinic',
  'car_dealership',
  'bar',
  'gym',
  'franchise',
  'logistics',
  'automaker',
  'telecom',
  'brewery',
  'defense',
]
const unionTarget = (b: Business) => UNION_TYPES.includes(b.type) && staffCount(b) >= 500 && !b.model?.union

/** Companies that make or sell something that can turn out to be faulty. */
const RECALL_TYPES: BusinessType[] = ['brewery', 'factory', 'pharma', 'tech_startup', 'game_studio', 'restaurant', 'coffee_shop', 'franchise', 'retail_store', 'car_dealership', 'farm']
const recallTarget = (b: Business) => RECALL_TYPES.includes(b.type) && rev(b) >= 20e6

/** Industries the government buys from. */
const CONTRACT_TYPES: Partial<Record<BusinessType, string>> = {
  construction: 'a highway and bridge program',
  tech_startup: 'a cloud and software contract with the Defense Department',
  airline: 'a military charter and cargo contract',
  pharma: 'a vaccine stockpile order',
  trucking: 'a federal freight contract',
  factory: 'a defense manufacturing contract',
  accounting_firm: 'a federal audit and consulting contract',
  law_firm: 'outside counsel work for a federal agency',
  logistics: 'a military logistics contract',
  oil_gas: 'a Strategic Petroleum Reserve refill order',
  automaker: 'a military vehicle contract',
  telecom: 'a rural broadband buildout grant',
  cloud: 'a classified cloud contract for the intelligence agencies',
  insurance: 'a federal crop and flood insurance program',
  defense: 'a multi-year missile and munitions production contract',
}
const contractTarget = (b: Business) => !!CONTRACT_TYPES[b.type] && rev(b) >= 10e6 && b.ceo

/** Dominant companies in a big market draw regulators. */
const dominant = (b: Business) => (b.ops?.share ?? 0) >= 0.45 && rev(b) >= 5e9

export const CORP_LIFE_EVENTS: GameEvent[] = [
  {
    id: 'union_drive',
    minAge: 21,
    cooldown: 4,
    weight: 0.9,
    when: (s) => s.businesses.some(unionTarget),
    focus: (s, rng) => pick(s.businesses.filter(unionTarget), rng),
    text: (s) => `Workers at ${biz(s)!.name} are organizing a union. They want better pay, fixed schedules and a say in safety. A vote is coming.`,
    choices: [
      {
        label: 'Recognize the union',
        resolve: (s) => ({
          text: `${biz(s)!.name} recognized the union and signed a contract: pay up about 5%, morale way up, turnover down.`,
          tone: 'neutral',
          apply: onBiz(s, (b, g) => {
            ;(b.model ??= {}).union = true
            if (b.ops) b.ops.morale = clamp(b.ops.morale + 12)
            g.renown.image = clamp(g.renown.image + 2)
          }),
        }),
      },
      {
        label: 'Raise pay instead, and ask them to vote no',
        resolve: (s, rng) =>
          rng.chance(0.6)
            ? { text: `A 3% raise across the board, and the vote at ${biz(s)!.name} failed.`, tone: 'neutral', apply: onBiz(s, (b) => void (b.ops && (b.ops.morale = clamp(b.ops.morale + 6)))) }
            : { text: `The raise wasn't enough: workers at ${biz(s)!.name} voted the union in anyway.`, tone: 'neutral', apply: onBiz(s, (b) => void ((b.model ??= {}).union = true)) },
      },
      {
        label: 'Fight it with union-busting consultants',
        resolve: (s, rng) => {
          const b = biz(s)!
          const cost = Math.max(500_000, Math.round(rev(b) * 0.002))
          return rng.chance(0.55)
            ? {
                text: `${b.name} spent ${fmtMoney(cost)} on consultants and mandatory meetings. The union lost the vote, but the staff remember.`,
                tone: 'neutral',
                apply: onBiz(s, (x) => {
                  x.cash -= cost
                  if (x.ops) x.ops.morale = clamp(x.ops.morale - 10)
                }),
              }
            : {
                text: `${b.name} spent ${fmtMoney(cost)} fighting it and lost. Labor regulators found illegal threats, the story went national, and the union won.`,
                tone: 'bad',
                apply: onBiz(s, (x, g) => {
                  x.cash -= cost
                  ;(x.model ??= {}).union = true
                  x.reputation = clamp(x.reputation - 6)
                  g.renown.image = clamp(g.renown.image - 4)
                }),
              }
        },
      },
    ],
  },
  {
    id: 'product_recall',
    minAge: 21,
    cooldown: 5,
    weight: 0.7,
    when: (s) => s.businesses.some(recallTarget),
    focus: (s, rng) => pick(s.businesses.filter(recallTarget), rng),
    text: (s) => {
      const b = biz(s)!
      const what =
        b.type === 'pharma'
          ? 'one of its drugs causes rare heart problems'
          : b.type === 'tech_startup'
            ? 'a security flaw exposes customer data'
            : ['restaurant', 'coffee_shop', 'franchise', 'farm'].includes(b.type)
              ? 'a batch of food was contaminated'
              : 'a product can overheat and catch fire'
      return `Engineers at ${b.name} found that ${what}. Nobody has been hurt badly yet. Legal wants a decision today.`
    },
    choices: [
      {
        label: 'Full public recall',
        resolve: (s) => {
          const b = biz(s)!
          const cost = Math.round(rev(b) * 0.03)
          return {
            text: `${b.name} recalled everything affected and told the public first. It cost ${fmtMoney(cost)}, but people trusted the company more for it.`,
            tone: 'neutral',
            apply: onBiz(s, (x) => {
              x.cash -= cost
              x.reputation = clamp(x.reputation + 3)
            }),
          }
        },
      },
      {
        label: 'Fix it quietly',
        resolve: (s, rng) => {
          const b = biz(s)!
          const cost = Math.round(rev(b) * 0.008)
          if (rng.chance(0.6)) return { text: `${b.name} fixed it quietly for ${fmtMoney(cost)}. It never came out.`, tone: 'good', apply: onBiz(s, (x) => void (x.cash -= cost)) }
          return {
            text: `A whistleblower leaked the memo. ${b.name} hid a known defect, and the lawsuits are coming.`,
            tone: 'bad',
            apply: onBiz(s, (x, g) => {
              x.cash -= cost
              payDamages(g, x, Math.round(rev(x) * 0.06))
              x.reputation = clamp(x.reputation - 12)
              if (x.listing) x.listing.price = Math.round(x.listing.price * 0.85 * 100) / 100
              g.renown.image = clamp(g.renown.image - 6)
            }),
          }
        },
      },
    ],
  },
  {
    id: 'gov_contract',
    minAge: 25,
    cooldown: 3,
    weight: 0.8,
    when: (s) => s.businesses.some(contractTarget),
    focus: (s, rng) => pick(s.businesses.filter(contractTarget), rng),
    text: (s) => {
      const b = biz(s)!
      return `The federal government opened bidding on ${CONTRACT_TYPES[b.type]}, worth about ${fmtMoney(contractValue(b))} over ${contractYears(b)} years. ${b.name} could bid.`
    },
    choices: [
      { label: 'Bid low to win', resolve: (s, rng) => bid(s, rng, 0.85, 0.7) },
      { label: 'Bid at a fair price', resolve: (s, rng) => bid(s, rng, 1, 0.45) },
      {
        label: 'Hire lobbyists, then bid',
        resolve: (s, rng) => {
          const b = biz(s)!
          const fee = Math.max(250_000, Math.round(contractValue(b) * 0.01))
          if (rng.chance(0.1))
            return {
              text: `Reporters linked ${b.name}'s lobbyists to a senator's campaign. The bid was thrown out and an inspector general is asking questions.`,
              tone: 'bad',
              apply: onBiz(s, (x, g) => {
                x.cash -= fee
                x.reputation = clamp(x.reputation - 5)
                g.renown.image = clamp(g.renown.image - 4)
              }),
            }
          const o = bid(s, rng, 1, 0.65)
          const apply = o.apply
          return {
            ...o,
            text: `${b.name} paid lobbyists ${fmtMoney(fee)}. ${o.text}`,
            apply: (g: GameState) => {
              apply?.(g)
              const x = g.businesses.find((y) => y.id === b.id)
              if (x) x.cash -= fee
            },
          }
        },
      },
      { label: 'Skip it', resolve: (s) => ({ text: `${biz(s)!.name} passed on the government work.`, tone: 'neutral' }) },
    ],
  },
  {
    id: 'antitrust_probe',
    minAge: 30,
    cooldown: 8,
    weight: 0.8,
    when: (s) => s.businesses.some(dominant),
    focus: (s, rng) => pick(s.businesses.filter(dominant), rng),
    text: (s) => {
      const b = biz(s)!
      return `The Justice Department opened an antitrust investigation into ${b.name}. With ${Math.round((b.ops?.share ?? 0) * 100)}% of its market, regulators say it squeezes out competitors and raises prices.`
    },
    choices: [
      {
        label: 'Settle and accept limits',
        resolve: (s) => {
          const b = biz(s)!
          const fine = Math.round(rev(b) * 0.02)
          return {
            text: `${b.name} settled for ${fmtMoney(fine)} and agreed not to buy competitors for a while. Growth will be harder.`,
            tone: 'neutral',
            apply: onBiz(s, (x, g) => {
              x.cash -= fine
              ;(x.model ??= {}).noDeals = g.character.age + 5
            }),
          }
        },
      },
      {
        label: 'Sell a division to satisfy them',
        resolve: (s) => {
          const b = biz(s)!
          const steady = BUSINESSES[b.type].kind === 'steady'
          const cut = steady ? Math.max(1, Math.round(b.locations * 0.15)) : 0
          const cash = Math.round(Math.max(0, b.value - Math.max(0, b.cash)) * 0.15 * 0.9)
          return {
            text: `${b.name} agreed to sell ${steady ? `${cut.toLocaleString('en-US')} locations` : 'a business line'} to a competitor for ${fmtMoney(cash)}. The investigation closed.`,
            tone: 'neutral',
            apply: onBiz(s, (x, g) => {
              if (steady) x.locations -= cut
              else x.scale *= 0.85
              x.cash += cash
              syncRegions(g, x)
            }),
          }
        },
      },
      {
        label: 'Fight it in court',
        resolve: (s, rng) => {
          const b = biz(s)!
          const legal = Math.max(5e6, Math.round(rev(b) * 0.004))
          if (rng.chance(0.5)) return { text: `After three years in court, ${b.name} won. Legal bills: ${fmtMoney(legal)}.`, tone: 'good', apply: onBiz(s, (x) => void (x.cash -= legal)) }
          const steady = BUSINESSES[b.type].kind === 'steady'
          return {
            text: `${b.name} lost. The judge fined it ${fmtMoney(Math.round(rev(b) * 0.05))} and ordered it broken up: a quarter of the business has to be sold.`,
            tone: 'bad',
            apply: onBiz(s, (x, g) => {
              x.cash -= legal + Math.round(rev(x) * 0.05)
              if (steady) x.locations = Math.max(1, Math.round(x.locations * 0.75))
              else x.scale *= 0.75
              x.cash += Math.round(Math.max(0, x.value) * 0.25 * 0.7)
              if (x.listing) x.listing.price = Math.round(x.listing.price * 0.85 * 100) / 100
              syncRegions(g, x)
            }),
          }
        },
      },
    ],
  },
]

const contractYears = (b: Business) => (b.type === 'construction' || b.type === 'factory' ? 5 : 3)
const contractValue = (b: Business) => Math.round(Math.max(5e6, rev(b) * (b.type === 'construction' ? 0.6 : 0.3)) / 1e6) * 1e6

/** Bids for the contract. Winning books years of work on the company's books. */
function bid(s: GameState, rng: Rng, price: number, odds: number) {
  const b = biz(s)!
  const value = Math.round(contractValue(b) * price)
  const years = contractYears(b)
  const win = rng.chance(odds + (b.reputation - 50) / 300)
  if (!win) return { text: `${b.name} lost the bid to a bigger contractor.`, tone: 'neutral' as const }
  return {
    text: `${b.name} won: ${fmtMoney(value)} of government work over ${years} years.${price < 1 ? ' Thin margins, but steady.' : ''}`,
    tone: 'good' as const,
    apply: onBiz(s, (x) => {
      ;(x.jobs ??= []).push({ label: `Government contract`, left: value, years })
      if (price < 1) x.reputation = clamp(x.reputation + 1)
    }),
  }
}

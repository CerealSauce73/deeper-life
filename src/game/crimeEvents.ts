import { comeClean, exposeBooks, exposeSkim, imprison } from './crime'
import type { GameEvent } from './events'
import { Rng } from './rng'
import { isCompany } from './stocks'
import { legalShield, proTier } from './team'
import type { Business, GameState, Outcome, Stock } from './types'
import { clamp, fmtMoney } from './util'

/** Randomness inside `apply`, which runs after the event's own rolls. */
const later = (s: GameState) => new Rng(s.rngState ^ 0x5ec0)

const firstBiz = (s: GameState, f: (b: Business) => boolean) => s.businesses.find(f)
const bizById = (s: GameState, id: string) => s.businesses.find((b) => b.id === id)

// ---------- Insider trading ----------

const tipCompanies = (s: GameState) => s.stocks.stocks.filter((x) => isCompany(x) && !x.businessId)
/** The company the tip is about, fixed for the year so the text and the outcome agree. */
const tipTarget = (s: GameState): Stock | undefined => {
  const list = tipCompanies(s)
  return list[s.character.age % Math.max(1, list.length)]
}
const tipStake = (s: GameState) => Math.round(Math.min(Math.max(0, s.money) * 0.5, 2_000_000) / 1000) * 1000

const gainSoFar = (s: GameState) => (typeof s.flags.insider_gain === 'number' ? s.flags.insider_gain : 0)

/** Records an illegal profit and maybe puts the SEC on your trail. */
function insiderProfit(s: GameState, rng: Rng, gain: number): Partial<Outcome> {
  const caught = rng.chance(gain > 1_000_000 ? 0.55 : 0.4)
  return {
    flags: { insider_gain: gainSoFar(s) + Math.round(gain) },
    schedule: caught && !s.scheduled.some((x) => x.eventId === 'sec_investigation') ? [{ eventId: 'sec_investigation', inYears: [1, 3] }] : undefined,
  }
}

/** The board seat this year's boardroom events are about. */
const seatCompany = (s: GameState) => s.boardSeats[s.character.age % s.boardSeats.length]
function movePrice(s: GameState, ticker: string, mult: number) {
  const st = s.stocks.stocks.find((x) => x.ticker === ticker)
  if (st) st.price = Math.round(st.price * mult * 100) / 100
}

const own = (s: GameState) => firstBiz(s, (b) => !!b.listing && b.ceo && b.ownership >= 0.06)

// ---------- Fraud ----------

const cooked = (s: GameState) => firstBiz(s, (b) => b.fakeProfit > 0)
const dirty = (s: GameState) => firstBiz(s, (b) => b.fakeProfit > 0 || b.skimmed > 0)

function expose(st: GameState, id: string) {
  const b = bizById(st, id)
  if (!b) return
  if (b.fakeProfit > 0) exposeBooks(st, b, later(st))
  else if (b.skimmed > 0) exposeSkim(st, b, later(st))
}

export const CRIME_EVENTS: GameEvent[] = [
  {
    id: 'insider_tip',
    minAge: 21,
    cooldown: 10,
    weight: 0.4,
    when: (s) => s.money >= 20_000 && !!tipTarget(s),
    text: (s) => `A friend who works at ${tipTarget(s)!.name} tells you it's about to be bought out at a huge premium. Nobody else knows yet.`,
    choices: [
      {
        label: 'Buy the stock before the news',
        resolve: (s, rng) => {
          const st = tipTarget(s)!
          const stake = tipStake(s)
          const gain = Math.round(stake * rng.float(0.25, 0.45))
          return {
            text: `You put ${fmtMoney(stake)} into ${st.ticker}. When the deal was announced, you sold for a ${fmtMoney(gain)} profit. It was also a crime.`,
            tone: 'neutral',
            money: gain,
            ...insiderProfit(s, rng, gain),
            apply: (g) => {
              const x = g.stocks.stocks.find((y) => y.ticker === st.ticker)
              if (x) x.price = Math.round(x.price * 1.3 * 100) / 100
            },
          }
        },
      },
      { label: 'Tell them to keep it to themselves', resolve: () => ({ text: 'You told your friend to keep quiet and stayed out of it.', tone: 'good', stats: { happiness: 2 } }) },
    ],
  },
  {
    id: 'own_insider',
    minAge: 21,
    cooldown: 8,
    weight: 0.6,
    when: (s) => !!own(s),
    text: (s) => `Your CFO warns that ${own(s)!.name}'s numbers this year are going to be terrible. The market doesn't know yet.`,
    choices: [
      {
        label: 'Quietly sell 5% of the company now',
        resolve: (s, rng) => {
          const b = own(s)!
          const l = b.listing!
          const proceeds = Math.round(l.price * l.shares * 0.05)
          const avoided = Math.round(proceeds * 0.25)
          return {
            text: `You sold ${fmtMoney(proceeds)} of ${l.ticker} before the bad news. The stock fell 25% a week later.`,
            tone: 'neutral',
            money: proceeds,
            ...insiderProfit(s, rng, avoided),
            apply: (g) => {
              const x = bizById(g, b.id)!
              x.ownership = Math.round((x.ownership - 0.05) * 1000) / 1000
              x.listing!.price = Math.round(x.listing!.price * 0.75 * 100) / 100
            },
          }
        },
      },
      {
        label: 'Warn the market right away',
        resolve: (s) => {
          const b = own(s)!
          return {
            text: `You announced the bad numbers early. ${b.listing!.ticker} fell 20%, but the board respected your honesty.`,
            tone: 'neutral',
            apply: (g) => {
              const x = bizById(g, b.id)!
              x.listing!.price = Math.round(x.listing!.price * 0.8 * 100) / 100
              if (x.board) x.board.confidence = clamp(x.board.confidence + 6)
            },
          }
        },
      },
      {
        label: 'Say nothing and hold',
        resolve: (s) => {
          const b = own(s)!
          return { text: `The bad numbers came out and ${b.listing!.ticker} dropped 25%.`, tone: 'bad', apply: (g) => void (bizById(g, b.id)!.listing!.price *= 0.75) }
        },
      },
    ],
  },
  {
    id: 'sec_investigation',
    scheduledOnly: true,
    text: (s) => `The SEC has opened an investigation into your trades. They think you made ${fmtMoney(gainSoFar(s))} on inside information.`,
    choices: [
      {
        label: 'Cooperate and settle',
        resolve: (s, rng) => {
          const gain = gainSoFar(s)
          const jail = gain > 500_000 && rng.chance(0.15 * legalShield(s).jail)
          const fine = Math.round(gain * 2 * legalShield(s).fines)
          return {
            text: `You settled with the SEC and paid ${fmtMoney(fine)}.`,
            tone: 'bad',
            money: -fine,
            stats: { happiness: -10 },
            flags: { insider_gain: 0 },
            apply: (g) => {
              if (jail) imprison(g, later(g), 1, 'insider trading')
            },
          }
        },
      },
      {
        label: 'Throw lawyers at it ($500,000, less if you have an elite firm)',
        resolve: (s, rng) => {
          const gain = gainSoFar(s)
          const cost = proTier(s, 'lawyer') === 2 ? 100_000 : 500_000
          if (rng.chance(0.7 + legalShield(s).odds)) return { text: 'Your lawyers buried the SEC in paperwork. The case was dropped.', tone: 'good', money: -cost, flags: { insider_gain: 0 } }
          const jail = gain > 250_000 && rng.chance(0.5 * legalShield(s).jail)
          return {
            text: `Even your lawyers couldn't save you. You paid ${fmtMoney(gain * 3)} in penalties.`,
            tone: 'bad',
            money: -cost - gain * 3,
            stats: { happiness: -15 },
            flags: { insider_gain: 0 },
            apply: (g) => {
              if (jail) imprison(g, later(g), 2, 'insider trading')
            },
          }
        },
      },
      {
        label: 'Fight it in court',
        resolve: (s, rng): Outcome => {
          const gain = gainSoFar(s)
          if (rng.chance(0.4 + legalShield(s).odds * 1.5)) return { text: 'A jury found you not guilty.', tone: 'good', stats: { happiness: 10 }, money: -80_000, flags: { insider_gain: 0 } }
          const jail = gain > 100_000 && rng.chance(0.7 * legalShield(s).jail)
          return {
            text: `You were convicted of insider trading and fined ${fmtMoney(gain * 3)}.`,
            tone: 'bad',
            money: -80_000 - gain * 3,
            stats: { happiness: -20 },
            flags: { insider_gain: 0, convicted: 'insider trading' },
            apply: (g) => {
              if (jail) imprison(g, later(g), rng.int(2, 4), 'insider trading')
            },
          }
        },
      },
    ],
  },
  {
    id: 'auditor_questions',
    minAge: 20,
    cooldown: 3,
    weight: 1.2,
    when: (s) => !!cooked(s),
    text: (s) => `The auditors at ${cooked(s)!.name} have questions about revenue that doesn't seem to exist.`,
    choices: [
      {
        label: 'Offer them a "consulting" contract ($100,000)',
        resolve: (s, rng) => {
          const b = cooked(s)!
          if (rng.chance(0.65)) return { text: 'The auditors took the money and signed off on the books.', tone: 'neutral', money: -100_000 }
          return {
            text: 'The auditor reported the bribe. Now they are looking at everything.',
            tone: 'bad',
            money: -100_000,
            apply: (g) => {
              expose(g, b.id)
              if (!g.flags.prison_until && later(g).chance(0.4)) imprison(g, later(g), 1, 'bribery')
            },
          }
        },
      },
      { label: 'Come clean', resolve: (s) => comeClean(s, cooked(s)!.id)! },
      {
        label: 'Stonewall them',
        resolve: (s, rng) => {
          const b = cooked(s)!
          return rng.chance(0.45)
            ? { text: 'You refused to hand over the records. The auditors went to the regulators.', tone: 'bad', apply: (g) => expose(g, b.id) }
            : { text: 'You buried them in paperwork and they gave up. For now.', tone: 'neutral' }
        },
      },
    ],
  },
  {
    id: 'whistleblower',
    minAge: 20,
    cooldown: 5,
    weight: 0.8,
    when: (s) => !!dirty(s),
    text: (s) => `An employee at ${dirty(s)!.name} found evidence of what you've been doing with the money and threatens to go to the authorities.`,
    choices: [
      {
        label: 'Pay them $250,000 to stay quiet',
        resolve: (s, rng) => {
          const b = dirty(s)!
          return rng.chance(0.75)
            ? { text: 'They took the money and signed an agreement. You hope it holds.', tone: 'neutral', money: -250_000 }
            : { text: 'They took the money and went to the authorities anyway.', tone: 'bad', money: -250_000, apply: (g) => expose(g, b.id) }
        },
      },
      {
        label: 'Fire them',
        resolve: (s, rng) => {
          const b = dirty(s)!
          return rng.chance(0.55)
            ? { text: 'You fired them. They went straight to the authorities, and sued you for retaliation.', tone: 'bad', money: -200_000, apply: (g) => expose(g, b.id) }
            : { text: 'You fired them and nobody believed their story.', tone: 'neutral' }
        },
      },
      {
        label: 'Come clean',
        resolve: (s) => comeClean(s, dirty(s)!.id) ?? { text: 'You came clean.', tone: 'neutral' },
      },
    ],
  },
  {
    id: 'fuel_spike',
    minAge: 18,
    cooldown: 4,
    weight: 0.7,
    when: (s) => !!firstBiz(s, (b) => b.type === 'airline' || b.type === 'trucking'),
    text: () => '',
    resolve: (s, rng) => {
      const b = firstBiz(s, (x) => x.type === 'airline' || x.type === 'trucking')!
      const hit = Math.round(b.lastYear.revenue * rng.float(0.05, 0.15))
      return { text: `Oil prices spiked. Fuel cost ${b.name} an extra ${fmtMoney(hit)}.`, tone: 'bad', apply: (g) => void (bizById(g, b.id)!.cash -= hit) }
    },
  },
  {
    id: 'bar_brawl',
    minAge: 18,
    cooldown: 4,
    weight: 0.8,
    when: (s) => !!firstBiz(s, (b) => b.type === 'bar'),
    text: () => '',
    resolve: (s) => {
      const b = firstBiz(s, (x) => x.type === 'bar')!
      return {
        text: `A brawl at ${b.name} made the news. The city fined you $25,000 and put your liquor license on probation.`,
        tone: 'bad',
        apply: (g) => {
          const x = bizById(g, b.id)!
          x.cash -= 25_000
          x.reputation = clamp(x.reputation - 10)
        },
      }
    },
  },
  {
    id: 'star_signs',
    minAge: 18,
    cooldown: 5,
    weight: 0.7,
    when: (s) => !!firstBiz(s, (b) => b.type === 'record_label' || b.type === 'film_studio'),
    text: (s) => `A rising star wants to work with ${firstBiz(s, (b) => b.type === 'record_label' || b.type === 'film_studio')!.name}, but their agent wants $300,000 up front.`,
    choices: [
      {
        label: 'Sign them',
        resolve: (s, rng) => {
          const b = firstBiz(s, (x) => x.type === 'record_label' || x.type === 'film_studio')!
          const hit = rng.chance(0.45)
          return {
            text: hit ? 'They became a sensation, and your company went with them.' : 'They turned out to be a nightmare to work with.',
            tone: hit ? 'good' : 'bad',
            apply: (g) => {
              const x = bizById(g, b.id)!
              x.cash -= 300_000
              x.reputation = clamp(x.reputation + (hit ? 20 : -5))
            },
          }
        },
      },
      { label: 'Pass', resolve: () => ({ text: 'You passed. They signed with a rival.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'boardroom_secret',
    minAge: 25,
    cooldown: 6,
    weight: 1,
    when: (s) => s.boardSeats.length > 0 && s.money >= 20_000,
    text: (s) => `At a board meeting of ${seatCompany(s).company}, you learn it's about to announce record profits. The market has no idea.`,
    choices: [
      {
        label: 'Buy shares before the news',
        resolve: (s, rng) => {
          const seat = seatCompany(s)
          const stake = tipStake(s)
          const gain = Math.round(stake * rng.float(0.15, 0.3))
          // Directors' trades are watched closely.
          const caught = rng.chance(0.55)
          return {
            text: `You quietly bought ${fmtMoney(stake)} of ${seat.ticker} and sold after the announcement for a ${fmtMoney(gain)} profit.`,
            tone: 'neutral',
            money: gain,
            flags: { insider_gain: gainSoFar(s) + gain },
            schedule: caught && !s.scheduled.some((x) => x.eventId === 'sec_investigation') ? [{ eventId: 'sec_investigation', inYears: [1, 2] }] : undefined,
          }
        },
      },
      { label: 'Keep it confidential', resolve: () => ({ text: 'You kept the secret, as a director should.', tone: 'good', stats: { happiness: 1 } }) },
    ],
  },
  {
    id: 'board_vote',
    minAge: 25,
    cooldown: 3,
    weight: 1.2,
    when: (s) => s.boardSeats.length > 0,
    text: (s) => `The board of ${seatCompany(s).company} is split on firing the CEO after a bad year. Your vote decides it.`,
    choices: [
      {
        label: 'Vote to fire the CEO',
        resolve: (s, rng) => {
          const seat = seatCompany(s)
          const good = rng.chance(0.55)
          return {
            text: good ? `The new CEO turned ${seat.company} around. Investors credited the board.` : `The CEO's replacement was worse. ${seat.ticker} slid.`,
            tone: good ? 'good' : 'bad',
            apply: (g) => movePrice(g, seat.ticker, good ? 1.12 : 0.9),
          }
        },
      },
      {
        label: 'Vote to keep them',
        resolve: (s, rng) => {
          const seat = seatCompany(s)
          const good = rng.chance(0.45)
          return {
            text: good ? `The CEO you backed delivered a strong year for ${seat.company}.` : `Keeping the CEO was a mistake. Shareholders are angry at the whole board.`,
            tone: good ? 'good' : 'bad',
            apply: (g) => movePrice(g, seat.ticker, good ? 1.1 : 0.88),
          }
        },
      },
    ],
  },
]

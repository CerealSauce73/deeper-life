import { buyIsland, estatesOf } from './estates'
import type { GameEvent } from './events'
import { buyArt } from './luxury'
import type { Rng } from './rng'
import { SECTOR_LABELS, delistCompany } from './stocks'
import { proTier } from './team'
import type { Business, GameState, Gender, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'
import { bump, companyOf, execTitle, execWorth, generationOf, holderAt, personOf, whereIs, worldBillionaires, yearOf, type Billionaire } from './world'

/** Someone on the rich list: one of the world's founders, owning families or best-paid bosses. */
export interface Rival {
  id: string
  name: string
  gender: Gender
  age: number
  industry: string
  worth: number
  /** 0-100: how much they dislike you. */
  feud: number
  /** Generation of the family fortune: heirs take over when a founder or family chair dies. */
  generation: number
  /** The person in the world, by id. Older saves had made-up tycoons without one. */
  personId?: string
  companyId?: string
  /** What they do, like "Founder and chair of Amazon". */
  title?: string
  /** What their stake was worth at the last count, so wins and losses on top of it (takeovers, hit pieces) carry over. */
  base?: number
}

/** How many of the world's richest people make the list. Anyone feuding with you stays on it too. */
export const RICH_LIST_SIZE = 12

export const rivalsOf = (s: GameState): Rival[] => s.rivals ?? []
const rival = (g: GameState, id: string) => (g.rivals ?? []).find((r) => r.id === id)

export const feudLabel = (f: number) => (f >= 75 ? 'Sworn enemy' : f >= 50 ? 'Bitter rival' : f >= 25 ? 'Rival' : f >= 10 ? 'Cool' : 'Friendly')

/** Everyone on the list, you included, richest first. */
export function richList(s: GameState, worth: number) {
  const list = rivalsOf(s).map((r) => ({ id: r.id, name: r.name, worth: r.worth, industry: r.industry, title: r.title, companyId: r.companyId, you: false }))
  list.push({ id: 'you', name: `${s.character.firstName} ${s.character.lastName}`, worth, industry: 'You', title: undefined, companyId: undefined, you: true })
  return list.sort((a, b) => b.worth - a.worth)
}

/** One person's place on the list, if they're still at the top of a company and worth a billion. */
function billionaireOf(s: GameState, id: string): Billionaire | undefined {
  const w = whereIs(s, id)
  if (w.kind !== 'here') return undefined
  const c = companyOf(s, w.companyId)
  const e = c && holderAt(s, c, w.role)
  if (!c || !e || e.id !== id) return undefined
  const worth = execWorth(s, e)
  return worth >= 1e9 ? { exec: e, company: c, worth } : undefined
}

const fromWorld = (s: GameState, b: Billionaire, carry?: Partial<Rival>): Rival => ({
  id: b.exec.id,
  personId: b.exec.id,
  companyId: b.company.id,
  name: b.exec.name,
  gender: b.exec.gender,
  age: yearOf(s) - b.exec.born,
  industry: SECTOR_LABELS[b.company.sector],
  title: `${execTitle(s, b.company, b.exec)} of ${b.company.short}`,
  worth: Math.round(b.worth),
  base: b.worth,
  feud: carry?.feud ?? 0,
  generation: carry?.generation ?? generationOf(b.company, b.exec),
})

/** The list is rebuilt from the world each year: fortunes move with the companies behind them, and when a founder or family head dies their heir takes the seat. */
export function rivalsTick(s: GameState) {
  if (s.character.age < 18) return
  // Older saves had made-up tycoons with nothing behind them; the real list replaces them.
  const old = (s.rivals ?? []).filter((r) => r.personId)
  // The whole world is counted every third year (and the first time); in between, the people already on the list are updated.
  const full = !old.length || s.character.age % 3 === 0
  const rich = full ? worldBillionaires(s) : []
  const byId = new Map(rich.map((b) => [b.exec.id, b]))
  const get = (id: string) => (full ? byId.get(id) : billionaireOf(s, id))
  const top = new Set(full ? rich.slice(0, RICH_LIST_SIZE).map((b) => b.exec.id) : old.map((r) => r.personId!))
  const next: Rival[] = []
  for (const r of old) {
    const feud = clamp(r.feud - 3)
    // Takeover wins and hit pieces since the last count, fading back to what their stake is worth.
    const mult = 1 + ((r.base ? r.worth / r.base : 1) - 1) * 0.85
    const b = get(r.personId!)
    if (b) {
      next.push({ ...fromWorld(s, b, { feud, generation: r.generation }), worth: Math.round(b.worth * mult) })
      continue
    }
    const c = r.companyId ? companyOf(s, r.companyId) : undefined
    const heir = c && holderAt(s, c, 'chair')
    const hb = heir && heir.kin && heir.id !== r.personId ? get(heir.id) : undefined
    if (hb && c) {
      top.add(hb.exec.id)
      const p = personOf(s, r.personId!)
      const end = p ? yearOf(s) - p.born : r.age
      addLog(s, `${r.name}, worth ${fmtMoney(r.worth)}, ${end >= 76 ? `died at ${end}` : 'stepped down'}. ${hb.exec.name} now chairs ${c.short} and inherits the family fortune.`, 'neutral')
      next.push(fromWorld(s, hb, { feud: Math.round(feud / 2), generation: r.generation + 1 }))
    } else if (feud >= 25) {
      // Out of the job but not out of money: a bitter rival stays on your list for a while.
      next.push({ ...r, age: r.age + 1, feud, title: r.title?.replace(/^(Founder and chair|Founder, chair and CEO|Chair \(founding family\)|Chair|CEO)/, 'Former $1') })
    }
  }
  for (const b of rich.slice(0, RICH_LIST_SIZE)) if (!next.some((r) => r.personId === b.exec.id)) next.push(fromWorld(s, b))
  // An heir can already be on the list in their own right: keep one entry per person.
  const seen = new Set<string>()
  s.rivals = next.filter((r) => (top.has(r.personId!) || r.feud >= 25) && !seen.has(r.personId!) && !!seen.add(r.personId!))
}

// ---------- Actions ----------

export function makePeace(s: GameState, id: string): Outcome | null {
  const r = rivalsOf(s).find((x) => x.id === id)
  if (!r || s.character.age < 18) return null
  return {
    text: r.feud >= 50 ? `You invited ${r.name} to dinner. It was tense, but the ice cracked a little.` : `You had a long lunch with ${r.name}. You might even be friends.`,
    tone: 'good',
    apply: (g) => {
      rival(g, id)!.feud = clamp(r.feud - 15)
      // Breaking bread also puts them in your world: you can meet them again through their company.
      if (r.personId) bump(g, r.personId, r.feud >= 50 ? 3 : 8)
    },
  }
}

export function taunt(s: GameState, id: string): Outcome | null {
  const r = rivalsOf(s).find((x) => x.id === id)
  if (!r || s.character.age < 18) return null
  return {
    text: `You mocked ${r.name} in an interview. The clip went everywhere.`,
    tone: 'neutral',
    apply: (g) => {
      rival(g, id)!.feud = clamp(r.feud + 15)
      g.renown.fame = clamp(g.renown.fame + 3)
      g.renown.image = clamp(g.renown.image - 2)
    },
  }
}

// ---------- Events ----------

/** The rival this year's events are about: whoever hates you most, or the richest. Fixed for the year. */
function nemesis(s: GameState): Rival | undefined {
  const list = rivalsOf(s)
  if (!list.length) return undefined
  return [...list].sort((a, b) => b.feud - a.feud || b.worth - a.worth)[s.character.age % Math.min(3, list.length)]
}
const premium = (s: GameState) => 0.25 + ((s.character.age * 7) % 35) / 100

const islandFor = (s: GameState) => estatesOf(s).listings.find((l) => s.money >= l.price * (1 + premium(s)))
const lotFor = (s: GameState) => [...s.lifestyle.auction].sort((a, b) => b.price - a.price).find((l) => s.money >= l.price * (1 + premium(s)) && l.price >= 1_000_000)
const target = (s: GameState): Business | undefined => s.businesses.find((b) => b.listing && b.ownership < 0.5)

function hostile(b: Business, r: Rival): Outcome {
  const mine = Math.round(b.value * b.ownership * 1.35)
  const gain = mine - b.invested
  return {
    text: `You sold your ${Math.round(b.ownership * 100)}% of ${b.name} to ${r.name} for ${fmtMoney(mine)}, a 35% premium.`,
    tone: 'neutral',
    money: mine,
    capitalGain: gain,
    apply: (g) => {
      g.businesses = g.businesses.filter((x) => x.id !== b.id)
      delistCompany(g, b.id)
      rival(g, r.id)!.worth += Math.round(b.value)
    },
  }
}

export const RIVAL_EVENTS: GameEvent[] = [
  {
    id: 'rival_island_war',
    minAge: 21,
    cooldown: 4,
    weight: 0.7,
    when: (s) => !!nemesis(s) && !!islandFor(s) && s.money >= 50_000_000,
    text: (s) => `${nemesis(s)!.name} is bidding on ${islandFor(s)!.name}, the island you've had your eye on. Their offer is ${Math.round(premium(s) * 100)}% over the asking price.`,
    choices: [
      {
        label: 'Outbid them',
        resolve: (s) => {
          const l = islandFor(s)!
          const r = nemesis(s)!
          const extra = Math.round(l.price * premium(s))
          const o = buyIsland(s, l.id)!
          return {
            ...o,
            text: `${o.text.replace(` for ${fmtMoney(l.price)}`, ` for ${fmtMoney(l.price + extra)}`)} ${r.name} was not amused.`,
            money: (o.money ?? 0) - extra,
            apply: (g) => {
              o.apply?.(g)
              rival(g, r.id)!.feud = clamp(r.feud + 12)
            },
          }
        },
      },
      {
        label: 'Let them have it',
        resolve: (s) => {
          const l = islandFor(s)!
          const r = nemesis(s)!
          return {
            text: `${r.name} bought ${l.name}. They posted photos from the beach.`,
            tone: 'bad',
            stats: { happiness: -3 },
            apply: (g) => {
              if (g.estates) g.estates.listings = g.estates.listings.filter((x) => x.id !== l.id)
            },
          }
        },
      },
    ],
  },
  {
    id: 'rival_art_war',
    minAge: 21,
    cooldown: 3,
    weight: 0.7,
    when: (s) => !!nemesis(s) && !!lotFor(s),
    text: (s) => `At the auction, ${nemesis(s)!.name} keeps raising the paddle against you for "${lotFor(s)!.title}".`,
    choices: [
      {
        label: 'Keep bidding',
        resolve: (s) => {
          const l = lotFor(s)!
          const r = nemesis(s)!
          const extra = Math.round(l.price * premium(s))
          const o = buyArt(s, l.id)!
          return {
            ...o,
            text: `You won "${l.title}" for ${fmtMoney(l.price + extra)} after a bidding war with ${r.name}. The room applauded.`,
            money: (o.money ?? 0) - extra,
            apply: (g) => {
              o.apply?.(g)
              g.renown.fame = clamp(g.renown.fame + 2)
              rival(g, r.id)!.feud = clamp(r.feud + 8)
            },
          }
        },
      },
      {
        label: 'Drop out',
        resolve: (s) => {
          const l = lotFor(s)!
          return {
            text: `${nemesis(s)!.name} took "${l.title}" home.`,
            tone: 'neutral',
            apply: (g) => void (g.lifestyle.auction = g.lifestyle.auction.filter((x) => x.id !== l.id)),
          }
        },
      },
    ],
  },
  {
    id: 'rival_takeover',
    minAge: 21,
    cooldown: 6,
    weight: 0.6,
    when: (s) => !!nemesis(s) && !!target(s),
    text: (s) => `${nemesis(s)!.name} launched a hostile takeover bid for ${target(s)!.name}, offering shareholders 35% over the market price.`,
    choices: [
      { label: 'Sell them your shares', resolve: (s) => hostile(target(s)!, nemesis(s)!) },
      {
        label: 'Fight the takeover',
        resolve: (s, rng) => {
          const b = target(s)!
          const r = nemesis(s)!
          const cost = Math.round(b.value * 0.02)
          const odds = Math.min(0.85, 0.25 + b.ownership + (b.board?.confidence ?? 50) / 250 + proTier(s, 'lawyer') * 0.05)
          if (rng.chance(odds))
            return {
              text: `You fought ${r.name} off with a poison pill and a lot of lawyers. It cost ${fmtMoney(cost)}, but ${b.name} is still yours.`,
              tone: 'good',
              money: -cost,
              apply: (g) => {
                rival(g, r.id)!.feud = clamp(r.feud + 20)
                g.renown.fame = clamp(g.renown.fame + 4)
              },
            }
          const o = hostile(b, r)
          return { ...o, money: (o.money ?? 0) - cost, text: `You fought and lost: shareholders took ${r.name}'s money. ${o.text}`, tone: 'bad' }
        },
      },
    ],
  },
  {
    id: 'rival_feud',
    minAge: 21,
    cooldown: 3,
    weight: 0.6,
    when: (s) => !!nemesis(s) && (nemesis(s)!.feud >= 20 || s.renown.fame >= 50),
    text: (s) => `${nemesis(s)!.name} called you "${['a trust-fund clown', 'a fraud in a nice suit', "yesterday's news", 'a walking midlife crisis'][s.character.age % 4]}" on live TV.`,
    choices: [
      {
        label: 'Fire back',
        resolve: (s) => ({
          text: `You fired back. The internet loved the fight.`,
          tone: 'neutral',
          apply: (g) => {
            rival(g, nemesis(s)!.id)!.feud = clamp(nemesis(s)!.feud + 15)
            g.renown.fame = clamp(g.renown.fame + 4)
            g.renown.image = clamp(g.renown.image - 3)
          },
        }),
      },
      {
        label: 'Take the high road',
        resolve: (s) => ({
          text: 'You said you wished them well. People noticed.',
          tone: 'good',
          apply: (g) => ((g.renown.image = clamp(g.renown.image + 3)), (rival(g, nemesis(s)!.id)!.feud = clamp(nemesis(s)!.feud - 5))),
        }),
      },
      {
        label: 'Sue for defamation',
        resolve: (s, rng) => {
          const fees = 500_000
          return rng.chance(0.3 + proTier(s, 'lawyer') * 0.15)
            ? {
                text: `You sued and won ${fmtMoney(2_000_000)} and a public apology.`,
                tone: 'good',
                money: 2_000_000 - fees,
                apply: (g) => ((g.renown.image = clamp(g.renown.image + 4)), (rival(g, nemesis(s)!.id)!.feud = clamp(nemesis(s)!.feud + 10))),
              }
            : { text: `You sued and lost. ${fmtMoney(fees)} in legal fees and more headlines.`, tone: 'bad', money: -fees, apply: (g) => void (g.renown.image = clamp(g.renown.image - 3)) }
        },
      },
    ],
  },
  {
    id: 'rival_poach',
    minAge: 21,
    cooldown: 5,
    weight: 0.5,
    when: (s) => !!nemesis(s) && s.businesses.some((b) => Object.keys(b.execs).length > 0),
    text: (s) => {
      const b = s.businesses.find((x) => Object.keys(x.execs).length > 0)!
      const e = Object.values(b.execs)[0]!
      return `${nemesis(s)!.name} offered ${e.name}, one of your executives at ${b.name}, double the pay to come work for them.`
    },
    choices: [
      {
        label: 'Match the offer',
        resolve: (s) => {
          const b = s.businesses.find((x) => Object.keys(x.execs).length > 0)!
          const role = Object.keys(b.execs)[0] as keyof Business['execs']
          const e = b.execs[role]!
          return { text: `You gave ${e.name} a raise to stay.`, tone: 'neutral', apply: (g) => void (g.businesses.find((x) => x.id === b.id)!.execs[role]!.salary = e.salary * 2) }
        },
      },
      {
        label: 'Let them go',
        resolve: (s) => {
          const b = s.businesses.find((x) => Object.keys(x.execs).length > 0)!
          const role = Object.keys(b.execs)[0] as keyof Business['execs']
          const e = b.execs[role]!
          return {
            text: `${e.name} left to work for ${nemesis(s)!.name}.`,
            tone: 'bad',
            apply: (g) => {
              const x = g.businesses.find((y) => y.id === b.id)!
              delete x.execs[role]
              if (role === 'ceo') x.ceo = true
            },
          }
        },
      },
    ],
  },
  {
    id: 'rival_deal',
    minAge: 25,
    cooldown: 6,
    weight: 0.4,
    when: (s) => rivalsOf(s).some((r) => r.feud < 10) && s.money >= 20_000_000 && s.flags.rival_deal === undefined,
    text: (s) => `${rivalsOf(s).find((r) => r.feud < 10)!.name} invites you into a private deal: buying a stake in a satellite company. They want ${fmtMoney(stakeSize(s))} from you.`,
    choices: [
      {
        label: 'Put money in',
        resolve: (s) => ({
          text: `You wired ${fmtMoney(stakeSize(s))} into the deal.`,
          tone: 'neutral',
          money: -stakeSize(s),
          flags: { rival_deal: stakeSize(s) },
          schedule: [{ eventId: 'rival_deal_result', inYears: [2, 4] }],
        }),
      },
      { label: 'Pass', resolve: () => ({ text: 'You passed on the deal.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'rival_deal_result',
    scheduledOnly: true,
    text: () => '',
    resolve: (s, rng: Rng) => {
      const put = Number(s.flags.rival_deal) || 0
      const mult = rng.weighted([
        { item: 0, weight: 2 },
        { item: 1, weight: 2 },
        { item: 2.5, weight: 3 },
        { item: 6, weight: 1 },
      ])!
      const back = Math.round(put * mult)
      return {
        text: mult === 0 ? `The satellite company went bust. Your ${fmtMoney(put)} is gone.` : `The satellite deal paid out ${fmtMoney(back)} on your ${fmtMoney(put)}.`,
        tone: mult > 1 ? 'good' : 'bad',
        money: back,
        capitalGain: back - put,
        apply: (g) => void delete g.flags.rival_deal,
      }
    },
  },
]

const stakeSize = (s: GameState) => Math.round(Math.min(s.money * 0.2, 500_000_000) / 1_000_000) * 1_000_000

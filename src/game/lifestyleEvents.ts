import { militiaProtection } from './underworld'
import { imprison } from './crime'
import type { GameEvent } from './events'
import { LUXURY, SECURITY, protection, securityOf } from './luxury'
import { OFFICES as POSTS } from './politics'
import { Rng, mixSeed } from './rng'
import { legalShield, proTier } from './team'
import type { GameState, LuxuryItem } from './types'
import { clamp, fmtMoney } from './util'

/** Randomness inside `apply`, which runs after the event's own rolls. */
const later = (s: GameState) => new Rng(s.rngState ^ 0x1a7e)

const defOf = (i: LuxuryItem) => LUXURY[i.kind]
/** Your priciest item that matches. */
const best = (s: GameState, f: (i: LuxuryItem) => boolean) => priciest(s.lifestyle.items.filter(f))
const yacht = (s: GameState) => best(s, (i) => i.category === 'boat' && (defOf(i)?.crew ?? 0) > 0)
const aircraft = (s: GameState) => best(s, (i) => i.category === 'plane' && (defOf(i)?.crew ?? 0) > 0)
const fastCar = (i: LuxuryItem) => !!defOf(i)?.fast
const ofCategory = (s: GameState, c: LuxuryItem['category']) => s.lifestyle.items.filter((i) => i.category === c)
const priciest = (items: LuxuryItem[]) => items.reduce<LuxuryItem | undefined>((best, i) => (!best || i.value > best.value ? i : best), undefined)
/** Did your security stop it? Fixed for the year, so the event text and its outcome agree. */
const foiled = (s: GameState, salt: number) => protection(s) > 0 && new Rng(mixSeed(s.worldSeed, s.character.age, s.rewinds, salt)).next() < protection(s)

/** Whoever leads your security, and how they're described. */
const guard = (s: GameState) => {
  const sec = securityOf(s)
  if (!sec || militiaProtection(s) > SECURITY[sec.tier].protection) return 'Your militia'
  return sec.tier === 'bodyguard' ? `${sec.lead}, your bodyguard,` : `Your ${SECURITY[sec.tier].title.toLowerCase()}`
}
const renown = (fame: number, image: number) => (g: GameState) => {
  g.renown.fame = clamp(g.renown.fame + fame)
  g.renown.image = clamp(g.renown.image + image)
}

export const LIFESTYLE_EVENTS: GameEvent[] = [
  // ---------- Toys ----------
  {
    id: 'yacht_party',
    minAge: 21,
    cooldown: 3,
    when: (s) => !!yacht(s),
    text: (s) => `Summer is here and your ${yacht(s)!.name} is sitting at the dock. Throw a party on board?`,
    choices: [
      {
        label: 'Throw a huge party ($250k)',
        resolve: (_s, rng) =>
          rng.chance(0.2)
            ? {
                text: 'The party was legendary. A little too legendary: photos of a guest going overboard made the tabloids.',
                tone: 'neutral',
                money: -250_000,
                stats: { happiness: 8 },
                apply: renown(15, -8),
              }
            : {
                text: 'The party was the talk of the season. Everyone who matters was there.',
                tone: 'good',
                money: -250_000,
                stats: { happiness: 10 },
                closeness: { friend: 6, spouse: 3 },
                apply: renown(8, 2),
              },
      },
      {
        label: 'Just family and close friends',
        resolve: () => ({
          text: 'A quiet week on the water with the people you love.',
          tone: 'good',
          stats: { happiness: 8, health: 2 },
          closeness: { spouse: 6, child: 6, friend: 4 },
        }),
      },
      { label: 'Leave it docked', resolve: () => ({ text: 'The yacht stayed tied up all summer. The crew got paid anyway.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'jet_trip',
    minAge: 21,
    cooldown: 3,
    when: (s) => !!aircraft(s),
    text: (s) => `Your ${aircraft(s)!.name} is fueled and ready. Where to?`,
    choices: [
      {
        label: 'A weekend in Paris',
        resolve: () => ({
          text: 'Dinner in Paris, breakfast in Monaco. Not a bad weekend.',
          tone: 'good',
          stats: { happiness: 10 },
          closeness: { spouse: 5, partner: 5 },
        }),
      },
      {
        label: 'Fly the family somewhere warm',
        resolve: () => ({
          text: 'You flew the whole family to a private island.',
          tone: 'good',
          stats: { happiness: 8 },
          closeness: { spouse: 6, child: 8, mother: 4, father: 4 },
        }),
      },
      {
        label: 'Fly to deal meetings',
        resolve: (s) =>
          s.businesses.some((b) => b.ceo)
            ? {
                text: 'You held meetings in three cities in one day. Your companies noticed.',
                tone: 'good',
                stats: { happiness: 2 },
                apply: (g) => g.businesses.filter((b) => b.ceo).forEach((b) => (b.reputation = clamp(b.reputation + 3))),
              }
            : { text: 'You flew to a conference and made some useful friends.', tone: 'good', stats: { happiness: 2 }, closeness: { friend: 3 } },
      },
    ],
  },
  {
    id: 'supercar_crash',
    minAge: 16,
    cooldown: 6,
    weight: 0.6,
    when: (s) => s.lifestyle.items.some(fastCar) && !s.lifestyle.staff.chauffeur,
    text: () => '',
    resolve: (s, rng) => {
      const car = best(s, fastCar)!
      const bad = rng.chance(0.3)
      return {
        text: bad
          ? `You lost control of your ${car.name} on a wet road. You spent weeks in the hospital, and the car is scrap.`
          : `You scraped your ${car.name} along a guardrail. You're fine; the car needs a lot of work.`,
        tone: 'bad',
        stats: bad ? { health: -30, happiness: -8 } : { health: -3, happiness: -4 },
        apply: (g) => {
          const c = g.lifestyle.items.find((i) => i.id === car.id)
          if (!c) return
          if (bad) g.lifestyle.items = g.lifestyle.items.filter((i) => i.id !== car.id)
          else c.value = Math.round(c.value * 0.7)
          renown(bad ? 6 : 0, -2)(g)
        },
      }
    },
  },
  {
    id: 'art_theft',
    minAge: 18,
    cooldown: 10,
    weight: 0.5,
    when: (s) => ofCategory(s, 'art').some((a) => a.value >= 500_000),
    text: () => '',
    resolve: (s) => {
      const art = priciest(ofCategory(s, 'art'))!
      if (foiled(s, 1)) return { text: `${guard(s)} caught thieves trying to steal ${art.name} from your home.`, tone: 'good', stats: { happiness: 2 } }
      const paid = Math.round(art.value * 0.6)
      return {
        text: `Thieves broke into your home and stole ${art.name}. Insurance paid ${fmtMoney(paid)}, a fraction of what it was worth. ${securityOf(s) ? 'Your security missed them.' : 'Better security might have stopped them.'}`,
        tone: 'bad',
        money: paid,
        stats: { happiness: -8 },
        apply: (g) => void (g.lifestyle.items = g.lifestyle.items.filter((i) => i.id !== art.id)),
      }
    },
  },
  {
    id: 'kidnapping',
    minAge: 16,
    cooldown: 15,
    weight: 0.4,
    when: (s) => s.renown.fame >= 45 || s.money >= 50_000_000,
    text: (s) =>
      foiled(s, 2)
        ? `Masked men tried to grab you outside a restaurant. ${guard(s)} got between you and them.`
        : 'Masked men grabbed you outside a restaurant and threw you in a van. They want a ransom.',
    choices: [
      {
        label: 'Do what they say',
        resolve: (s) => {
          if (foiled(s, 2))
            return {
              text: `${guard(s)} fought them off and you got away without a scratch. Worth every penny.`,
              tone: 'good',
              stats: { happiness: -3 },
            }
          const ransom = Math.round(Math.min(Math.max(0, s.money) * 0.1, 20_000_000))
          return {
            text: `Your family paid a ${fmtMoney(ransom)} ransom. You were released three days later, shaken.`,
            tone: 'bad',
            money: -ransom,
            stats: { happiness: -20, health: -5 },
            apply: renown(10, 4),
          }
        },
      },
      {
        label: 'Fight back',
        resolve: (s, rng) => {
          if (foiled(s, 2))
            return {
              text: 'You and your security sent them running. The video went viral.',
              tone: 'good',
              stats: { happiness: 2, health: -3 },
              apply: renown(8, 4),
            }
          return rng.chance(0.35)
            ? {
                text: 'You broke free and ran. Police caught the gang a week later.',
                tone: 'good',
                stats: { happiness: -5, health: -10 },
                apply: renown(10, 6),
              }
            : {
                text: 'They beat you badly before your family paid them off.',
                tone: 'bad',
                money: -Math.round(Math.min(Math.max(0, s.money) * 0.12, 25_000_000)),
                stats: { health: -35, happiness: -25 },
              }
        },
      },
    ],
  },

  // ---------- Fame ----------
  {
    id: 'paparazzi',
    minAge: 16,
    cooldown: 2,
    when: (s) => s.renown.fame >= 35,
    text: () => '',
    resolve: (s, rng) => {
      const good = rng.chance(0.3 + (s.stats.looks - 50) / 150)
      return good
        ? {
            text: 'Photographers caught you looking great at a premiere. The photos were everywhere.',
            tone: 'good',
            stats: { happiness: 3 },
            apply: renown(3, 3),
          }
        : { text: 'Photographers followed you for a week and printed an unflattering photo.', tone: 'bad', stats: { happiness: -4 }, apply: renown(2, -3) }
    },
  },
  {
    id: 'magazine_cover',
    minAge: 18,
    cooldown: 5,
    when: (s) => s.renown.fame >= 50,
    text: () => 'A big business magazine wants you on its cover.',
    choices: [
      {
        label: 'Do the interview',
        resolve: (_s, rng) =>
          rng.chance(0.75)
            ? { text: 'The cover story was glowing.', tone: 'good', stats: { happiness: 6 }, apply: renown(8, 6) }
            : { text: 'The reporter made you look arrogant.', tone: 'bad', stats: { happiness: -4 }, apply: renown(6, -8) },
      },
      { label: 'Decline', resolve: () => ({ text: 'You said no. You prefer to stay out of the spotlight.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'charity_gala',
    minAge: 25,
    cooldown: 3,
    when: (s) => s.money >= 2_000_000,
    text: () => "You're invited to the city's biggest charity gala. There's a live auction.",
    choices: [
      {
        label: 'Win the top lot ($1M, tax deductible)',
        resolve: () => ({
          text: 'You won the top lot for $1M. The room gave you a standing ovation.',
          tone: 'good',
          money: -750_000,
          stats: { happiness: 6 },
          apply: renown(5, 6),
        }),
      },
      {
        label: 'Go and mingle',
        resolve: () => ({ text: 'You spent the evening shaking hands with the city elite.', tone: 'good', stats: { happiness: 3 }, apply: renown(2, 1) }),
      },
      { label: 'Skip it', resolve: () => ({ text: 'You stayed home.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'tabloid_scandal',
    minAge: 18,
    cooldown: 6,
    weight: 0.7,
    when: (s) => s.renown.fame >= 40,
    text: () => 'A tabloid printed a nasty story about you. Some of it is even true.',
    choices: [
      {
        label: 'Deny everything',
        resolve: (_s, rng) =>
          rng.chance(0.5)
            ? { text: 'It blew over.', tone: 'neutral' }
            : { text: 'More details came out. The denial made it worse.', tone: 'bad', stats: { happiness: -6 }, apply: renown(4, -10) },
      },
      {
        label: 'Apologize',
        resolve: () => ({ text: 'You apologized publicly. People respected it, mostly.', tone: 'neutral', stats: { happiness: -2 }, apply: renown(2, -2) }),
      },
      {
        label: 'Sue them',
        resolve: (s, rng) => {
          const tier = proTier(s, 'lawyer')
          return rng.chance(0.25 + tier * 0.25)
            ? {
                text: `You sued and won. The tabloid paid ${fmtMoney(1_000_000)} and printed a retraction.`,
                tone: 'good',
                money: 1_000_000,
                apply: renown(4, 5),
              }
            : {
                text: `You sued and lost, and paid ${fmtMoney(400_000)} in legal fees. The trial kept the story alive.`,
                tone: 'bad',
                money: -Math.round(400_000 * legalShield(s).fines),
                apply: renown(6, -6),
              }
        },
      },
    ],
  },

  // ---------- Politics ----------
  {
    id: 'campaign_debate',
    minAge: 25,
    cooldown: 1,
    weight: 3,
    when: (s) => !!s.politics.campaign,
    text: (s) => `It's debate night in your race for ${POSTS[s.politics.campaign!.kind].title.toLowerCase()}.`,
    choices: [
      {
        label: 'Attack your opponent',
        resolve: (_s, rng) =>
          rng.chance(0.5)
            ? {
                text: 'Your attacks landed. Your poll numbers jumped.',
                tone: 'good',
                apply: (g) => void (g.politics.campaign && (g.politics.campaign.budget *= 1.4)),
              }
            : {
                text: 'It came off as nasty. Voters winced.',
                tone: 'bad',
                apply: (g) => void (g.politics.campaign && (g.politics.campaign.budget *= 0.7), renown(0, -4)(g)),
              },
      },
      {
        label: 'Stick to the issues',
        resolve: (s, rng) =>
          rng.chance(0.3 + s.stats.smarts / 200)
            ? {
                text: 'You sounded like a leader. Even the other side was impressed.',
                tone: 'good',
                apply: (g) => void (g.politics.campaign && (g.politics.campaign.budget *= 1.25), renown(0, 3)(g)),
              }
            : { text: 'You were solid, but nobody remembers a word you said.', tone: 'neutral' },
      },
      {
        label: 'Skip the debate',
        resolve: () => ({
          text: 'You skipped it. The empty podium was the story.',
          tone: 'bad',
          apply: (g) => void (g.politics.campaign && (g.politics.campaign.budget *= 0.8)),
        }),
      },
    ],
  },
  {
    id: 'bribe_offer',
    minAge: 25,
    cooldown: 3,
    when: (s) => !!s.politics.office,
    text: (s) => `A developer quietly offers you ${fmtMoney(s.politics.office!.kind === 'mayor' ? 500_000 : 3_000_000)} to steer a contract their way.`,
    choices: [
      {
        label: 'Take the money',
        resolve: (s, rng) => {
          const amount = s.politics.office!.kind === 'mayor' ? 500_000 : 3_000_000
          const caught = rng.chance(0.3)
          return {
            text: `You took the ${fmtMoney(amount)}. Nobody needs to know.`,
            tone: 'neutral',
            money: amount,
            schedule: caught ? [{ eventId: 'corruption_probe', inYears: [1, 3] }] : undefined,
          }
        },
      },
      {
        label: 'Report it',
        resolve: () => ({ text: 'You reported the bribe. The developer was charged and voters loved it.', tone: 'good', apply: renown(4, 8) }),
      },
      { label: 'Just say no', resolve: () => ({ text: 'You turned it down.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'corruption_probe',
    scheduledOnly: true,
    text: () => '',
    resolve: (s) => ({
      text: 'Investigators found the bribe you took. You were forced out of office in disgrace.',
      tone: 'bad',
      stats: { happiness: -20 },
      flags: { corruption: true },
      apply: (g) => {
        g.politics.office = null
        renown(10, -25)(g)
        if (later(g).chance(0.5 * legalShield(s).jail)) imprison(g, later(g), 4, 'corruption')
      },
    }),
  },
  {
    id: 'big_vote',
    minAge: 25,
    cooldown: 2,
    when: (s) => !!s.politics.office,
    text: () => 'A big bill lands on your desk: a tax cut for the rich, paid for by cutting public services.',
    choices: [
      {
        label: 'Support it',
        resolve: (s) => ({
          text: 'You backed the tax cut. Your donors cheered; many voters did not.',
          tone: 'neutral',
          apply: (g) => void ((g.politics.influence = clamp(g.politics.influence + (s.politics.party === 'liberty' ? 8 : -4))), renown(2, -5)(g)),
        }),
      },
      {
        label: 'Oppose it',
        resolve: (s) => ({
          text: 'You voted it down and defended the services people rely on.',
          tone: 'good',
          apply: (g) => void ((g.politics.influence = clamp(g.politics.influence + (s.politics.party === 'unity' ? 8 : -4))), renown(2, 5)(g)),
        }),
      },
    ],
  },
  {
    id: 'lobbying_scandal',
    minAge: 21,
    cooldown: 8,
    weight: 0.5,
    when: (s) => s.politics.lobbying,
    text: () => '',
    resolve: () => ({
      text: 'A newspaper exposed how much your lobbyists spend wining and dining lawmakers.',
      tone: 'bad',
      stats: { happiness: -4 },
      apply: renown(5, -10),
    }),
  },
]

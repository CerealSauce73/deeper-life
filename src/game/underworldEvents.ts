import { imprison } from './crime'
import type { GameEvent } from './events'
import { protection } from './luxury'
import { Rng, mixSeed } from './rng'
import { proTier } from './team'
import type { GameState, Outcome } from './types'
import { MILITIA, ORGS, arrest, newUnderworld, rankTitle, strength, uwOf, type CrewRole } from './underworld'
import { clamp, fmtMoney } from './util'

/** Randomness inside `apply`, which runs after the event's own rolls. */
const later = (s: GameState) => new Rng(s.rngState ^ 0x6a17)
const uw = (g: GameState) => (g.underworld ??= newUnderworld())
const org = (s: GameState) => uwOf(s).org
const orgName = (s: GameState) => ORGS[org(s)!.org].name
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const scale = (s: GameState) => (org(s) ? ORGS[org(s)!.org].scale : 0.7)
/** Your protection stops them, decided once per year so the text and the outcome agree. */
const foiled = (s: GameState, salt: number) => protection(s) > 0 && new Rng(mixSeed(s.worldSeed, s.character.age, s.rewinds, salt)).next() < protection(s)

function changeOrg(g: GameState, respect: number, loyalty: number) {
  const m = uw(g).org
  if (!m) return
  m.respect = clamp(m.respect + respect)
  m.loyalty = clamp(m.loyalty + loyalty)
}

function loseCrewMember(g: GameState) {
  const u = uw(g)
  const role = (Object.keys(u.crew) as CrewRole[]).find((r) => (u.crew[r] ?? 0) > 0)
  if (role) u.crew[role] = (u.crew[role] ?? 0) - 1
}

/** Someone talked: the police come for you. */
function talked(s: GameState, rng: Rng, text: string): Outcome {
  if (!rng.chance(0.4)) return { text: `${text} The police came asking questions, but couldn't make anything stick.`, tone: 'bad', apply: (g) => void (uw(g).heat = clamp(uw(g).heat + 25)) }
  const years = rng.int(2, 6)
  return {
    text: `${text} The police came for you.`,
    tone: 'bad',
    next: org(s) ? 'fbi_deal' : undefined,
    apply: (g) => arrest(g, later(g), years, 'conspiracy'),
  }
}

export const UNDERWORLD_EVENTS: GameEvent[] = [
  // ---------- Getting in ----------
  {
    id: 'gang_recruit',
    minAge: 13,
    maxAge: 30,
    cooldown: 6,
    weight: 0.5,
    when: (s) => !org(s) && !uwOf(s).burned.includes('street_gang') && (s.money < 20_000 || uwOf(s).cred >= 5 || !!s.flags.convicted),
    text: () => `A guy from ${ORGS.street_gang.name} says you look like you can handle yourself. They could use someone like you.`,
    choices: [
      {
        label: 'Join them',
        resolve: () => ({
          text: `You started running with ${ORGS.street_gang.name}.`,
          tone: 'neutral',
          next: 'gang_initiation',
          apply: (g) => {
            uw(g).org = { org: 'street_gang', rank: 0, respect: 5, loyalty: 60, since: g.character.age }
            uw(g).cred = clamp(uw(g).cred + 5)
          },
        }),
      },
      { label: 'Walk away', resolve: () => ({ text: 'You told him you were good. He shrugged.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'mafia_invite',
    minAge: 21,
    cooldown: 10,
    weight: 0.5,
    when: (s) =>
      !org(s) && !uwOf(s).burned.includes('mafia') && (uwOf(s).cred >= 25 || s.businesses.some((b) => ['bar', 'restaurant', 'construction', 'trucking'].includes(b.type))),
    text: () => `A man in a very good suit sits down at your table. "Mr. Moretti has heard good things about you. He'd like to be your friend."`,
    choices: [
      {
        label: 'Accept his friendship',
        resolve: () => ({
          text: `You became an associate of ${ORGS.mafia.name}. There's no leaving now, not really.`,
          tone: 'neutral',
          next: 'gang_initiation',
          apply: (g) => {
            uw(g).org = { org: 'mafia', rank: 0, respect: 10, loyalty: 65, since: g.character.age }
            uw(g).cred = clamp(uw(g).cred + 10)
          },
        }),
      },
      { label: 'Politely decline', resolve: () => ({ text: 'He smiled, finished his espresso and left. You never saw him again.', tone: 'neutral' }) },
      {
        label: 'Call the FBI',
        resolve: (_s, rng) => ({
          text: 'You told the FBI everything. They thanked you, and told you to watch your back.',
          tone: 'neutral',
          schedule: rng.chance(0.3) ? [{ eventId: 'org_revenge', inYears: [1, 3] }] : undefined,
          apply: (g) => {
            uw(g).burned = [...new Set([...uw(g).burned, 'mafia' as const])]
            uw(g).cred = clamp(uw(g).cred - 20)
          },
        }),
      },
    ],
  },
  {
    id: 'gang_initiation',
    scheduledOnly: true,
    when: (s) => !!org(s),
    text: (s) =>
      org(s)!.org === 'mafia' || org(s)!.org === 'bratva'
        ? `To prove yourself to ${orgName(s)}, they want you to deliver a message to a shop owner who stopped paying.`
        : `To prove yourself to ${orgName(s)}, they want you to rob a rival's stash house tonight.`,
    choices: [
      {
        label: 'Do it',
        resolve: (s, rng) => {
          if (rng.chance(0.12)) {
            const years = rng.int(1, 3)
            return {
              text: 'It went wrong and you were arrested on your first job.',
              tone: 'bad',
              next: 'fbi_deal',
              apply: (g) => arrest(g, later(g), years, 'assault'),
            }
          }
          const take = Math.round(rng.int(2, 10) * 1000 * scale(s))
          return {
            text: `You did what they asked. You're one of them now, and ${fmtMoney(take)} richer.`,
            tone: 'good',
            apply: (g) => {
              changeOrg(g, 10, 10)
              uw(g).dirty += take
              uw(g).cred = clamp(uw(g).cred + 5)
              uw(g).heat = clamp(uw(g).heat + 5)
            },
          }
        },
      },
      {
        label: 'Refuse',
        resolve: (_s, rng) =>
          rng.chance(0.4)
            ? {
                text: `They decided you weren't cut out for it and threw you out.`,
                tone: 'bad',
                apply: (g) => {
                  const m = uw(g).org!
                  uw(g).burned = [...new Set([...uw(g).burned, m.org])]
                  uw(g).org = null
                },
              }
            : { text: "They let it slide, but they won't forget.", tone: 'bad', apply: (g) => changeOrg(g, -5, -25) },
      },
    ],
  },

  // ---------- Inside ----------
  {
    id: 'boss_favor',
    minAge: 14,
    cooldown: 3,
    weight: 0.8,
    when: (s) => !!org(s) && org(s)!.rank < 4,
    text: (s) => `The ${ORGS[org(s)!.org].ranks[Math.min(4, org(s)!.rank + 1)].toLowerCase()} above you needs a bag of cash kept somewhere safe for a while. Your place.`,
    choices: [
      {
        label: 'Keep it for them',
        resolve: (_s, rng) =>
          rng.chance(0.15)
            ? talked(_s, rng, 'The police searched your place and found the bag.')
            : { text: 'You kept the bag for a month. They took it back, counted it, and nodded.', tone: 'good', apply: (g) => changeOrg(g, 6, 15) },
      },
      { label: 'Say no', resolve: () => ({ text: 'You said no. That was noted.', tone: 'bad', apply: (g) => changeOrg(g, -4, -20) }) },
    ],
  },
  {
    id: 'turf_war',
    minAge: 14,
    cooldown: 3,
    weight: 0.7,
    when: (s) => uwOf(s).turf > 0 || (!!org(s) && org(s)!.rank >= 2),
    text: () => 'A rival crew is moving in on your blocks. Your people are waiting to hear what you want done.',
    choices: [
      {
        label: 'Fight for every block',
        resolve: (s, rng) => {
          const odds = strength(s) / (strength(s) + 12)
          if (rng.chance(odds))
            return {
              text: 'Your people drove them out and took one of their blocks too.',
              tone: 'good',
              apply: (g) => {
                uw(g).turf += 1
                changeOrg(g, 8, 5)
                uw(g).heat = clamp(uw(g).heat + 12)
              },
            }
          const hurt = rng.chance(0.4)
          return {
            text: `It turned into a war, and you lost.${hurt ? ' You took a bullet in the shoulder.' : ''}`,
            tone: 'bad',
            stats: hurt ? { health: -25, happiness: -10 } : { happiness: -8 },
            apply: (g) => {
              uw(g).turf = Math.max(0, uw(g).turf - 2)
              loseCrewMember(g)
              uw(g).heat = clamp(uw(g).heat + 15)
            },
          }
        },
      },
      {
        label: 'Pay them to back off',
        resolve: (s) => {
          const cost = Math.round(Math.max(50_000, uwOf(s).turf * 60_000 * scale(s)))
          return { text: `You paid them ${fmtMoney(cost)} to stay off your blocks.`, tone: 'neutral', money: -cost, apply: (g) => changeOrg(g, -3, 0) }
        },
      },
      {
        label: 'Give up a block',
        resolve: () => ({ text: 'You let them have a block. Some people think you went soft.', tone: 'bad', apply: (g) => ((uw(g).turf = Math.max(0, uw(g).turf - 1)), changeOrg(g, -6, 0)) }),
      },
    ],
  },
  {
    id: 'crew_arrested',
    scheduledOnly: true,
    when: (s) => Object.values(uwOf(s).crew).some((n) => (n ?? 0) > 0),
    text: () => 'One of your crew was arrested. The DA is offering him a deal if he gives up who he works for.',
    choices: [
      {
        label: 'Pay for his lawyer and look after his family',
        resolve: (s, rng) => {
          const cost = Math.round(100_000 * scale(s))
          return rng.chance(0.1)
            ? { ...talked(s, rng, `You paid ${fmtMoney(cost)}, but he talked anyway.`), money: -cost }
            : { text: `You paid ${fmtMoney(cost)} for his lawyer and his family's rent. He kept his mouth shut.`, tone: 'good', money: -cost, apply: (g) => changeOrg(g, 4, 4) }
        },
      },
      {
        label: 'Send him a message',
        resolve: (s, rng) =>
          rng.chance(0.15)
            ? talked(s, rng, 'The threat got back to the DA, and now he talked and you look worse.')
            : {
                text: 'He got the message. He took ten years rather than talk.',
                tone: 'neutral',
                apply: (g) => {
                  loseCrewMember(g)
                  uw(g).cred = clamp(uw(g).cred + 5)
                  uw(g).heat = clamp(uw(g).heat + 10)
                },
              },
      },
      {
        label: 'Leave him to it',
        resolve: (s, rng) =>
          rng.chance(0.5) ? talkedApply(s, rng) : { text: 'He kept quiet. You got lucky.', tone: 'neutral', apply: loseCrewMember },
      },
    ],
  },
  {
    id: 'fbi_deal',
    scheduledOnly: true,
    when: (s) => typeof s.flags.pending_sentence === 'number',
    text: (s) =>
      `You're facing ${s.flags.pending_sentence} years for ${s.flags.pending_crime}. Two FBI agents visit your cell. They'll make it all go away if you testify against ${org(s) ? orgName(s) : 'your old friends'}.`,
    choices: [
      {
        label: 'Keep your mouth shut',
        resolve: (s) => ({
          text: 'You said nothing. Inside, word got around that you can be trusted.',
          tone: 'neutral',
          apply: (g) => {
            const years = Number(s.flags.pending_sentence)
            const crime = String(s.flags.pending_crime)
            delete g.flags.pending_sentence
            delete g.flags.pending_crime
            imprison(g, later(g), years, crime)
            changeOrg(g, 15, 20)
            uw(g).cred = clamp(uw(g).cred + 10)
          },
        }),
      },
      {
        label: 'Take the deal and testify',
        resolve: (s) => ({
          text: `You testified against ${org(s) ? orgName(s) : 'them'}. The charges were dropped, and you have a new enemy.`,
          tone: 'bad',
          schedule: [{ eventId: 'org_revenge', inYears: [1, 5] }],
          flags: { informant: true },
          apply: (g) => {
            delete g.flags.pending_sentence
            delete g.flags.pending_crime
            const u = uw(g)
            if (u.org) u.burned = [...new Set([...u.burned, u.org.org])]
            u.org = null
            u.crew = {}
            u.turf = 0
            u.heat = 0
            u.cred = clamp(u.cred - 40)
          },
        }),
      },
      {
        label: 'Let your lawyers fight it',
        resolve: (s, rng) => {
          const fees = 250_000 + proTier(s, 'lawyer') * 250_000
          if (rng.chance(0.15 + proTier(s, 'lawyer') * 0.2))
            return {
              text: `Your lawyers got the case thrown out. It cost ${fmtMoney(fees)}.`,
              tone: 'good',
              money: -fees,
              apply: (g) => {
                delete g.flags.pending_sentence
                delete g.flags.pending_crime
                changeOrg(g, 10, 10)
              },
            }
          return {
            text: `The jury didn't buy it. The judge added two years for wasting the court's time. Legal fees: ${fmtMoney(fees)}.`,
            tone: 'bad',
            money: -fees,
            apply: (g) => {
              const years = Number(s.flags.pending_sentence) + 2
              const crime = String(s.flags.pending_crime)
              delete g.flags.pending_sentence
              delete g.flags.pending_crime
              imprison(g, later(g), years, crime)
              changeOrg(g, 10, 15)
            },
          }
        },
      },
    ],
  },
  {
    id: 'org_revenge',
    scheduledOnly: true,
    text: () => '',
    resolve: (s, rng) => {
      if (foiled(s, 7)) return { text: 'Two men came for you in a parking garage. Your security was ready for them.', tone: 'good', stats: { happiness: -5 } }
      if (rng.chance(0.35)) return { text: 'Your old friends caught up with you.', tone: 'bad', death: 'a gunshot wound' }
      return { text: 'Someone tried to kill you. You survived, barely.', tone: 'bad', stats: { health: -40, happiness: -20 } }
    },
  },

  // ---------- The militia ----------
  {
    id: 'militia_scandal',
    minAge: 21,
    cooldown: 4,
    weight: 0.6,
    when: (s) => uwOf(s).militia?.mission === 'contract',
    text: (s) => `Video shows your contractors under ${uwOf(s).militia!.commander} firing on protesters overseas. Reporters are calling.`,
    choices: [
      {
        label: 'Bury it',
        resolve: (s, rng) => {
          const cost = Math.round(MILITIA[uwOf(s).militia!.tier].cost * 0.2)
          return rng.chance(0.3)
            ? { text: `You spent ${fmtMoney(cost)} trying to bury it. It came out anyway, and the cover-up made it worse.`, tone: 'bad', money: -cost, apply: (g) => ((g.renown.image = clamp(g.renown.image - 20)), (g.renown.fame = clamp(g.renown.fame + 10))) }
            : { text: `You spent ${fmtMoney(cost)} on lawyers and PR. The story died.`, tone: 'neutral', money: -cost }
        },
      },
      {
        label: `Fire the commander and apologize`,
        resolve: (s) => ({
          text: `You fired ${uwOf(s).militia!.commander} and promised an investigation.`,
          tone: 'neutral',
          apply: (g) => {
            g.renown.image = clamp(g.renown.image - 6)
            uw(g).militia!.commander = 'Colonel Ashby'
          },
        }),
      },
      { label: 'Defend your people', resolve: () => ({ text: 'You defended your contractors on TV. Half the country loved it.', tone: 'neutral', apply: (g) => ((g.renown.image = clamp(g.renown.image - 12)), (g.renown.fame = clamp(g.renown.fame + 8))) }) },
    ],
  },
]

/** "He took the deal": the follow-up arrest for leaving a crew member to fend for himself. */
function talkedApply(s: GameState, rng: Rng): Outcome {
  const o = talked(s, rng, 'He took the deal.')
  return { ...o, apply: (g) => (loseCrewMember(g), o.apply?.(g)) }
}

export const rankName = (s: GameState) => (org(s) ? `${rankTitle(org(s)!)} in ${orgName(s)}` : null)
export const orgTitle = (s: GameState) => (org(s) ? cap(orgName(s)) : null)

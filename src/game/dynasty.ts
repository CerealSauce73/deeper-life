import type { GameEvent } from './events'
import { driveOf, groomOf } from './heirs'
import { netWorth } from './money'
import type { GameState, Outcome, Relative } from './types'
import { aOrAn, clamp, fmtMoney, people } from './util'

// Running a family like a dynasty: a family office that manages the money, family councils
// that keep everyone on the same page, a family constitution, and the drama when they don't.
// Harmony (0-100) is how well the family gets along about money. Unequal wills, spoiled heirs
// and secrets pull it down; councils, a constitution and fairness lift it. Low harmony makes
// a contested will likely, and lawyers eat part of the estate.

export type OfficeTier = 'multi' | 'single' | 'elite'

export interface Dynasty {
  harmony: number
  office?: { tier: OfficeTier; since: number }
  /** Age of the last family council. */
  council?: number
  /** A written family constitution: rules for heirs, money and the business. */
  constitution?: boolean
  /** Heirs whose marriages you insisted be covered by a prenup. */
  prenups?: string[]
  /** A family governance consultant on retainer. */
  consultant?: ConsultantTier
  /** Your estate attorney asks every heir for a prenup before the wedding, as family policy. */
  prenupPolicy?: boolean
}

export type ConsultantTier = 'boutique' | 'elite'
/** Family governance consultants: they run the councils, coach heirs and keep siblings talking. */
export const CONSULTANTS: Record<ConsultantTier, { label: string; blurb: string; fee: number; target: number; council: number; contest: number }> = {
  boutique: {
    label: 'Family business consultant',
    blurb: 'Runs your councils and sits down with each heir once a year.',
    fee: 150_000,
    target: 62,
    council: 2,
    contest: 6,
  },
  elite: {
    label: 'Top family enterprise advisers',
    blurb: 'The firm the oldest dynasties use: governance, heir coaching, succession planning and conflict mediation.',
    fee: 500_000,
    target: 70,
    council: 4,
    contest: 14,
  },
}

export interface OfficeDef {
  label: string
  blurb: string
  /** Fixed cost a year. */
  cost: number
  /** Plus this share of your net worth a year. */
  aum: number
  minWorth: number
  /** Cut to the estate tax from better planning (dynasty trusts, GRATs, family LLCs). */
  estateCut: number
  /** Extra return a year on trust funds. */
  trustBoost: number
  harmony: number
}

export const OFFICES: Record<OfficeTier, OfficeDef> = {
  multi: {
    label: 'Multi-family office',
    blurb: 'Share a firm with a few other rich families: investments, taxes, bill paying and trusts handled for you.',
    cost: 250_000,
    aum: 0.002,
    minWorth: 30e6,
    estateCut: 0.05,
    trustBoost: 0.005,
    harmony: 1,
  },
  single: {
    label: 'Single-family office',
    blurb: 'Your own staff of 10-20: a CIO, tax and estate lawyers, accountants, a family governance head and concierge.',
    cost: 2_500_000,
    aum: 0.0005,
    minWorth: 250e6,
    estateCut: 0.12,
    trustBoost: 0.01,
    harmony: 3,
  },
  elite: {
    label: 'Elite family office',
    blurb: 'A 50-person office like the biggest dynasties run: in-house investing, security, philanthropy and next-generation education.',
    cost: 10_000_000,
    aum: 0.0003,
    minWorth: 2e9,
    estateCut: 0.2,
    trustBoost: 0.015,
    harmony: 5,
  },
}

export const dynastyOf = (s: GameState): Dynasty => s.dynasty ?? { harmony: 60 }
const ensure = (g: GameState) => (g.dynasty ??= { harmony: 60 })
const adultKids = (s: GameState) => people(s, 'child').filter((c) => c.alive && c.age >= 18)

/** Fees on what the office manages stop growing past a point: big families negotiate. */
const FEE_CAP: Record<OfficeTier, number> = { multi: 500e6, single: 10e9, elite: 50e9 }
export const officeCost = (s: GameState, tier: OfficeTier) => Math.round(OFFICES[tier].cost + Math.min(FEE_CAP[tier], Math.max(0, netWorth(s))) * OFFICES[tier].aum)
/** How much less estate tax the family office's planning leaves. */
export const estateCut = (s: GameState) => (s.dynasty?.office ? OFFICES[s.dynasty.office.tier].estateCut : 0)
/** Extra yearly return the family office gets on trust funds. */
export const trustBoost = (s: GameState) => (s.dynasty?.office ? OFFICES[s.dynasty.office.tier].trustBoost : 0)

/** An unequal will with two or more grown kids is a sore point. */
export const unequalWill = (s: GameState) => adultKids(s).length >= 2 && s.will?.split === 'main'

/** Chance the will gets contested when you die, and what the fight would cost the estate. */
export function contestRisk(s: GameState): { odds: number; cost: number } {
  const d = dynastyOf(s)
  const kids = people(s, 'child').filter((c) => c.alive).length
  if (kids < 2 || !s.will || s.will.split === 'equal') return { odds: kids >= 2 && !s.will ? 0.15 : 0, cost: Math.round(Math.min(50e6, Math.max(0, netWorth(s)) * 0.03)) }
  const odds = clamp(Math.round(70 - d.harmony * 0.8 - (d.constitution ? 20 : 0) - (d.consultant ? CONSULTANTS[d.consultant].contest : 0)), 3, 80) / 100
  return { odds, cost: Math.round(Math.min(50e6, Math.max(0, netWorth(s)) * 0.03)) }
}

// ---------- Actions ----------

export function officeProblem(s: GameState, tier: OfficeTier | null): string | null {
  if (tier === null) return s.dynasty?.office ? null : 'No family office to close'
  const d = OFFICES[tier]
  if (s.dynasty?.office?.tier === tier) return 'Already running this one'
  if (netWorth(s) < d.minWorth) return `Worth it from about ${fmtMoney(d.minWorth)} of net worth`
  return null
}

export function setOffice(s: GameState, tier: OfficeTier | null): Outcome | null {
  if (officeProblem(s, tier)) return null
  if (tier === null) return { text: 'You closed the family office. Your advisors and lawyers are back to working separately.', tone: 'neutral', apply: (g) => void delete ensure(g).office }
  return {
    text: `You set up a ${OFFICES[tier].label.toLowerCase()} for about ${fmtMoney(officeCost(s, tier))} a year. ${OFFICES[tier].blurb}`,
    tone: 'good',
    stats: { happiness: 3 },
    apply: (g) => void (ensure(g).office = { tier, since: g.character.age }),
  }
}

export type CouncilAgenda = 'values' | 'business' | 'giving' | 'money'
export const AGENDAS: Record<CouncilAgenda, { label: string; blurb: string }> = {
  values: { label: 'Family values and history', blurb: 'Where the money came from and what it is for. Kids get more driven; the family pulls together.' },
  business: { label: 'The family business', blurb: 'Walk the kids through the companies. Heirs get readier to take over.' },
  giving: { label: 'Giving together', blurb: 'Pick causes as a family. Good for your image and for harmony.' },
  money: { label: 'Wills and trusts, out in the open', blurb: 'Explain who gets what and why. Surprises are what start fights.' },
}

export function councilProblem(s: GameState): string | null {
  const d = dynastyOf(s)
  if (!adultKids(s).length) return 'Needs at least one grown child'
  if (d.council === s.character.age) return 'Once a year'
  return null
}

/** The yearly family council: the whole family around one table. */
export function holdCouncil(s: GameState, agenda: CouncilAgenda): Outcome | null {
  if (councilProblem(s) || !AGENDAS[agenda]) return null
  const kids = adultKids(s)
  const unfair = agenda === 'money' && unequalWill(s)
  return {
    text:
      agenda === 'money' && unfair
        ? `You laid out the will at the family council: most of it goes to your main heir. There were hard words, but nobody will be blindsided.`
        : `The family council met on ${AGENDAS[agenda].label.toLowerCase()}. ${kids.length === 1 ? kids[0].firstName : `${kids.length} kids`} at the table, phones away.`,
    tone: 'good',
    stats: { happiness: 3 },
    closeness: { child: unfair ? -2 : 4, spouse: 3 },
    apply: (g) => {
      const d = ensure(g)
      d.council = g.character.age
      d.harmony = clamp(d.harmony + (agenda === 'values' ? 8 : agenda === 'money' ? (unfair ? 4 : 8) : agenda === 'giving' ? 5 : 4) + (d.consultant ? CONSULTANTS[d.consultant].council : 0))
      for (const k of adultKids(g)) {
        if (agenda === 'values') k.drive = clamp(driveOf(k) + 3)
        if (agenda === 'business') k.groom = clamp(groomOf(k) + 5)
        if (agenda === 'giving') k.drive = clamp(driveOf(k) + 1)
      }
      if (agenda === 'giving') g.renown.image = clamp(g.renown.image + 3)
    },
  }
}

export const CONSTITUTION_COST = 250_000

export function writeConstitution(s: GameState): Outcome | null {
  if (dynastyOf(s).constitution || s.money < CONSTITUTION_COST || !people(s, 'child').some((c) => c.alive)) return null
  return {
    text: `Lawyers and a family governance adviser helped you write a family constitution: who can work in the companies and how, how heirs earn their place, how disputes get settled, and what the money is for. It cost ${fmtMoney(CONSTITUTION_COST)}.`,
    tone: 'good',
    money: -CONSTITUTION_COST,
    apply: (g) => {
      const d = ensure(g)
      d.constitution = true
      d.harmony = clamp(d.harmony + 10)
    },
  }
}

// ---------- Yearly ----------

/** Yearly: the family office's bill and harmony drifting with how fair things feel. Returns the office cost. */
export function dynastyTick(s: GameState): number {
  const d = s.dynasty
  const kids = adultKids(s)
  if (!d && !kids.length) return 0
  const x = ensure(s)
  let drift = ((x.consultant ? CONSULTANTS[x.consultant].target : 55) - x.harmony) / 10
  if (unequalWill(s)) drift -= x.constitution ? 1 : 4
  drift -= kids.filter((k) => driveOf(k) < 20).length * 2
  if (x.office) drift += OFFICES[x.office.tier].harmony
  if (x.constitution) drift += 1
  x.harmony = clamp(Math.round(x.harmony + drift))
  if (x.constitution) x.harmony = Math.max(35, x.harmony)
  // The prenup policy covers heirs of marrying age before anyone has to ask; a little resentment each time.
  if (x.prenupPolicy && s.pros.estate)
    for (const k of kids.filter((c) => c.age >= 22 && c.age <= 40 && !x.prenups?.includes(c.id))) {
      x.prenups = [...(x.prenups ?? []), k.id]
      if (x.consultant !== 'elite') x.harmony = clamp(x.harmony - 1)
    }
  return (x.office ? officeCost(s, x.office.tier) : 0) + (x.consultant ? CONSULTANTS[x.consultant].fee : 0)
}

// ---------- Events ----------

/** The kid the event is about; a stand-in if they're gone by the time you answer. */
const focusKid = (s: GameState): Pick<Relative, 'id' | 'firstName'> => s.family.find((c) => c.id === s.flags.focus) ?? { id: '', firstName: 'Your kid' }
const byId = (id: string, n: number) => (id ? { [id]: n } : undefined)
const pickKid = (list: Relative[], rng: { pick: <T>(a: T[]) => T }) => (list.length ? rng.pick(list).id : undefined)

export const DYNASTY_EVENTS: GameEvent[] = [
  {
    id: 'will_resentment',
    minAge: 45,
    cooldown: 6,
    weight: 1,
    when: (s) => unequalWill(s) && dynastyOf(s).harmony < 55,
    focus: (s, rng) =>
      pickKid(
        adultKids(s).filter((k) => k.id !== s.successor),
        rng,
      ),
    text: (s) => `${focusKid(s).firstName} found out the will leaves almost everything to one heir. They want to know why they're worth less to you.`,
    choices: [
      {
        label: 'Change the will to split it equally',
        resolve: () => ({
          text: 'You rewrote the will to split everything equally. The tension drained out of the room.',
          tone: 'good',
          closeness: { child: 6 },
          apply: (g) => {
            if (g.will) g.will = { ...g.will, split: 'equal' }
            ensure(g).harmony = clamp(ensure(g).harmony + 12)
          },
        }),
      },
      {
        label: 'Explain: the business needs one owner',
        resolve: (s, rng) => {
          const k = focusKid(s)
          return rng.chance(0.5)
            ? {
                text: `${k.firstName} didn't love it, but understood. You promised a trust to make it fairer.`,
                tone: 'neutral',
                closenessById: byId(k.id, -3),
                apply: (g) => void (ensure(g).harmony = clamp(ensure(g).harmony + 4)),
              }
            : {
                text: `${k.firstName} walked out. The other kids are taking sides.`,
                tone: 'bad',
                closenessById: byId(k.id, -12),
                apply: (g) => void (ensure(g).harmony = clamp(ensure(g).harmony - 6)),
              }
        },
      },
      {
        label: "It's my money",
        resolve: (s) => {
          const k = focusKid(s)
          return {
            text: `You told ${k.firstName} it's your money and your call. They haven't called since.`,
            tone: 'bad',
            closenessById: byId(k.id, -18),
            apply: (g) => void (ensure(g).harmony = clamp(ensure(g).harmony - 10)),
          }
        },
      },
    ],
  },
  {
    id: 'heir_prenup',
    minAge: 45,
    cooldown: 5,
    weight: 0.8,
    when: (s) => netWorth(s) >= 20e6 && !(dynastyOf(s).prenupPolicy && s.pros.estate) && adultKids(s).some((k) => k.age >= 22 && k.age <= 40 && !dynastyOf(s).prenups?.includes(k.id)),
    focus: (s, rng) =>
      pickKid(
        adultKids(s).filter((k) => k.age >= 22 && k.age <= 40 && !dynastyOf(s).prenups?.includes(k.id)),
        rng,
      ),
    text: (s) => `${focusKid(s).firstName} is engaged. Your lawyers want a prenup to keep the family's shares and trust money out of any divorce.`,
    choices: [
      {
        label: 'Insist on a prenup',
        resolve: (s, rng) => {
          const k = focusKid(s)
          return rng.chance(0.65)
            ? { text: `${k.firstName}'s fiancé signed without a fuss. The family money is protected.`, tone: 'good', apply: (g) => void (ensure(g).prenups = [...(ensure(g).prenups ?? []), k.id]) }
            : {
                text: `The prenup talk turned ugly. ${k.firstName} signed it, but resents you for making it about money.`,
                tone: 'neutral',
                closenessById: byId(k.id, -10),
                apply: (g) => void (ensure(g).prenups = [...(ensure(g).prenups ?? []), k.id]),
              }
        },
      },
      {
        label: 'Let them decide',
        resolve: (s) => {
          const k = focusKid(s)
          return {
            text: `You stayed out of it. ${k.firstName} was grateful.`,
            tone: 'good',
            closenessById: byId(k.id, 6),
            apply: (g) => void (ensure(g).prenups = [...(ensure(g).prenups ?? []), k.id]),
          }
        },
      },
    ],
  },
  {
    id: 'sibling_rivalry',
    minAge: 50,
    cooldown: 6,
    weight: 0.8,
    when: (s) => !!s.successor && adultKids(s).filter((k) => k.id !== s.successor).length >= 1,
    focus: (s, rng) =>
      pickKid(
        adultKids(s).filter((k) => k.id !== s.successor),
        rng,
      ),
    text: (s) => {
      const heir = people(s, 'child').find((c) => c.id === s.successor)
      return `${focusKid(s).firstName} thinks they should be running things, not ${heir?.firstName ?? 'your successor'}. The siblings aren't speaking.`
    },
    choices: [
      {
        label: 'Give them a company of their own to run',
        resolve: (s) => ({
          text: `You promised ${focusKid(s).firstName} their own company to run. Both siblings have something to prove now.`,
          tone: 'good',
          closenessById: byId(focusKid(s).id, 8),
          apply: (g) => void (ensure(g).harmony = clamp(ensure(g).harmony + 6)),
        }),
      },
      {
        label: 'Bring both into the family council',
        resolve: (_s, rng) =>
          rng.chance(0.55)
            ? { text: 'A long weekend of family meetings cleared the air. They agreed to work together.', tone: 'good', apply: (g) => void (ensure(g).harmony = clamp(ensure(g).harmony + 8)) }
            : { text: "They argued all weekend. The rivalry isn't going away.", tone: 'bad', apply: (g) => void (ensure(g).harmony = clamp(ensure(g).harmony - 5)) },
      },
      {
        label: 'Tell them to accept it',
        resolve: (s) => ({
          text: `${focusKid(s).firstName} accepted it, on the outside.`,
          tone: 'neutral',
          closenessById: byId(focusKid(s).id, -10),
          apply: (g) => void (ensure(g).harmony = clamp(ensure(g).harmony - 6)),
        }),
      },
    ],
  },
]

export function setConsultant(s: GameState, tier: ConsultantTier | null): Outcome | null {
  const d = dynastyOf(s)
  if ((d.consultant ?? null) === tier || (tier && !CONSULTANTS[tier])) return null
  if (tier && !people(s, 'child').some((c) => c.alive)) return null
  if (!tier) return { text: 'You ended the family governance retainer.', tone: 'neutral', apply: (g) => void delete ensure(g).consultant }
  return {
    text: `You hired ${aOrAn(CONSULTANTS[tier].label.toLowerCase())} for ${fmtMoney(CONSULTANTS[tier].fee)} a year. ${CONSULTANTS[tier].blurb}`,
    tone: 'good',
    apply: (g) => void (ensure(g).consultant = tier),
  }
}

export function setPrenupPolicy(s: GameState, on: boolean): Outcome | null {
  if (on && !s.pros.estate) return null
  return {
    text: on
      ? 'Family policy now: every heir signs a prenup before the wedding, drafted by your estate attorney, so nobody has to bring it up. Some resent it.'
      : 'You dropped the prenup policy. Each heir decides for themselves.',
    tone: 'neutral',
    apply: (g) => void (ensure(g).prenupPolicy = on),
  }
}

export type DynastyAction =
  | { type: 'family_office'; tier: OfficeTier | null }
  | { type: 'family_council'; agenda: CouncilAgenda }
  | { type: 'family_constitution' }
  | { type: 'family_consultant'; tier: ConsultantTier | null }
  | { type: 'family_prenups'; on: boolean }
export const DYNASTY_TYPES = ['family_office', 'family_council', 'family_constitution', 'family_consultant', 'family_prenups']

export function dynastyAction(s: GameState, a: DynastyAction): Outcome | null {
  if (a.type === 'family_consultant') return setConsultant(s, a.tier)
  if (a.type === 'family_prenups') return setPrenupPolicy(s, a.on)
  if (a.type === 'family_office') return setOffice(s, a.tier)
  if (a.type === 'family_council') return holdCouncil(s, a.agenda)
  return writeConstitution(s)
}

import { cityOf, isCitizen } from './places'
import { mediaPull } from './media'
import { WORLD, worldRng, type Rng } from './rng'
import type { GameState, OfficeKind, Outcome, Party, Politics } from './types'
import { addLog, clamp, fmtMoney } from './util'
import type { GameEvent } from './events'

export const PARTIES: Record<Party, { name: string; blurb: string }> = {
  unity: { name: 'Unity Party', blurb: 'Big government, public services, higher taxes on the rich.' },
  liberty: { name: 'Liberty Party', blurb: 'Small government, low taxes, light regulation.' },
}

export const OFFICES: Record<
  OfficeKind,
  {
    title: string
    term: number
    maxTerms: number
    minAge: number
    minFame: number
    /** 1 local to 5 national. Tier 3+ needs an office one tier down first. */ tier: number
    salary: number
    cost: number
    /** Runs things (vs. writes laws). */ executive: boolean
    /** Laws reach the whole country. */ national: boolean
  }
> = {
  city_council: { title: 'City Council Member', term: 4, maxTerms: 3, minAge: 18, minFame: 0, tier: 1, salary: 35_000, cost: 25_000, executive: false, national: false },
  state_rep: { title: 'State Representative', term: 2, maxTerms: 6, minAge: 21, minFame: 5, tier: 2, salary: 60_000, cost: 150_000, executive: false, national: false },
  mayor: { title: 'Mayor', term: 4, maxTerms: 3, minAge: 25, minFame: 15, tier: 2, salary: 180_000, cost: 500_000, executive: true, national: false },
  congress: { title: 'Member of Congress', term: 2, maxTerms: 10, minAge: 25, minFame: 20, tier: 3, salary: 174_000, cost: 2_000_000, executive: false, national: true },
  governor: { title: 'Governor', term: 4, maxTerms: 2, minAge: 30, minFame: 40, tier: 4, salary: 200_000, cost: 10_000_000, executive: true, national: false },
  senator: { title: 'Senator', term: 6, maxTerms: 4, minAge: 30, minFame: 40, tier: 4, salary: 175_000, cost: 15_000_000, executive: false, national: true },
  president: { title: 'President', term: 4, maxTerms: 2, minAge: 35, minFame: 70, tier: 5, salary: 400_000, cost: 100_000_000, executive: true, national: true },
}

export const LOBBY_COST = 750_000

export const newPolitics = (): Politics => ({ party: null, influence: 0, lobbying: false, office: null, campaign: null, held: [] })

/** In office, your businesses must be run by someone else. */
export const inOffice = (s: GameState) => !!s.politics.office

/** Elections happen in years divisible by four (and Senate seats every two). */
export const electionYear = (s: GameState) => (s.character.birthYear + s.character.age) % 4 === 0

/** Your party controls the government this term. Stored in flags, set at each national election. */
export const partyInPower = (s: GameState): Party | null => (s.flags.in_power === 'unity' || s.flags.in_power === 'liberty' ? s.flags.in_power : null)

/** Your friends run the country: lighter regulation on your companies. */
export const politicalPull = (s: GameState) => (s.politics.party && partyInPower(s) === s.politics.party ? Math.min(0.05, s.politics.influence / 1500) : 0)

/** Share of business costs saved through friendly laws: your lobbyists, plus your party when it's in power. */
export const regulationCut = (s: GameState) => (s.politics.lobbying ? 0.03 : 0) + politicalPull(s)

export function joinParty(s: GameState, party: Party | null): Outcome | null {
  if (s.character.age < 18 || s.politics.party === party) return null
  return {
    text: party ? `You joined the ${PARTIES[party].name}.` : 'You left your party and became an independent.',
    tone: 'neutral',
    apply: (g) => {
      g.politics.party = party
      g.politics.influence = Math.round(g.politics.influence / 2)
    },
  }
}

export function donateCampaign(s: GameState, amount: number): Outcome | null {
  const p = s.politics.party
  if (!p || amount <= 0 || s.money < amount) return null
  const gain = Math.max(1, Math.round(Math.log10(amount / 1_000) * 4))
  return {
    text: `You gave ${fmtMoney(amount)} to the ${PARTIES[p].name}. Its candidates will remember the favor.`,
    tone: 'neutral',
    money: -amount,
    apply: (g) => {
      g.politics.influence = clamp(g.politics.influence + gain)
      g.renown.image = clamp(g.renown.image - (amount >= 10_000_000 ? 2 : 0))
    },
  }
}

/** Lobbyists work for companies: you need one and a year of their fee. */
export function lobbyingProblem(s: GameState): string | null {
  if (s.character.age < 21) return 'You can hire lobbyists from 21.'
  if (!s.businesses.length) return 'Lobbyists push rules for your companies. Start or buy one first.'
  if (s.money < LOBBY_COST) return `You need ${fmtMoney(LOBBY_COST)} for a year of their fee.`
  return null
}

export function setLobbying(s: GameState, on: boolean): Outcome | null {
  if (s.politics.lobbying === on || (on && lobbyingProblem(s))) return null
  return {
    text: on ? `You hired a lobbying firm for ${fmtMoney(LOBBY_COST)} a year to push laws your companies like.` : 'You let your lobbyists go.',
    tone: 'neutral',
    apply: (g) => void (g.politics.lobbying = on),
  }
}

export function campaignProblem(s: GameState, kind: OfficeKind): string | null {
  const o = OFFICES[kind]
  const p = s.politics
  if (p.office) return `You're already ${OFFICES[p.office.kind].title.toLowerCase()}`
  if (p.campaign) return 'You are already running'
  if (s.character.age < o.minAge) return `Must be ${o.minAge}+`
  if (s.renown.fame < o.minFame) return `Not famous enough (need ${o.minFame})`
  if (o.tier >= 3 && !p.held.some((k) => OFFICES[k].tier >= o.tier - 1)) return `Hold a ${o.tier - 1 >= 4 ? 'governor or Senate' : o.tier - 1 === 3 ? 'congressional' : 'state or city'} office first`
  if (p.held.filter((x) => x === kind).length >= o.maxTerms) return 'Term limit reached'
  if (s.flags.convicted) return 'Voters will never elect a convicted felon'
  if (!isCitizen(s, 'us')) return 'Only US citizens can run'
  if (cityOf(s).country !== 'us') return 'You have to live in the US to run'
  return null
}

/** Announce a run. The vote comes at your next birthday. */
export function runForOffice(s: GameState, kind: OfficeKind, budget: number): Outcome | null {
  if (campaignProblem(s, kind) || budget < OFFICES[kind].cost * 0.2 || s.money < budget) return null
  return {
    text: `You announced your campaign for ${OFFICES[kind].title.toLowerCase()} with a ${fmtMoney(budget)} war chest.`,
    tone: 'good',
    money: -budget,
    stats: { happiness: 3 },
    apply: (g) => {
      g.politics.campaign = { kind, budget }
      g.renown.fame = clamp(g.renown.fame + 5)
    },
  }
}

export function winChance(s: GameState, kind: OfficeKind, budget: number): number {
  const o = OFFICES[kind]
  const money = Math.min(0.25, (budget / o.cost) * 0.12)
  const party = s.politics.party ? 0.05 + s.politics.influence / 800 : -0.1
  const appeal = (s.renown.fame - o.minFame) / 300 + (s.renown.image - 50) / 120 + (s.stats.looks - 50) / 500 + (s.stats.smarts - 50) / 600
  return Math.max(0.03, Math.min(0.9, 0.3 + money + party + appeal + mediaPull(s) - (s.flags.fraud ? 0.15 : 0)))
}

export function resign(s: GameState): Outcome | null {
  const o = s.politics.office
  if (!o) return null
  return {
    text: `You resigned as ${OFFICES[o.kind].title.toLowerCase()}.`,
    tone: 'neutral',
    stats: { happiness: -4 },
    apply: (g) => {
      g.politics.office = null
      g.renown.image = clamp(g.renown.image - 5)
    },
  }
}

/** Elections, terms, lobbying and party favors. Returns income (salary) and costs (lobbying). */
export function politicsTick(s: GameState, rng: Rng): { salary: number; costs: number } {
  const p = s.politics
  let salary = 0
  const costs = p.lobbying ? LOBBY_COST : 0
  if (p.lobbying) p.influence = clamp(p.influence + 4)
  p.influence = clamp(p.influence - 1)

  if (electionYear(s)) {
    const winner: Party = worldRng(s, WORLD.election).chance(0.5) ? 'unity' : 'liberty'
    s.flags.in_power = winner
    if (p.party && s.character.age >= 18)
      addLog(s, `The ${PARTIES[winner].name} won the national election.${winner === p.party ? ' Your side is in power.' : ''}`, winner === p.party ? 'good' : 'neutral')
  }

  if (p.campaign) {
    const c = p.campaign
    const o = OFFICES[c.kind]
    p.campaign = null
    if (s.sandbox?.alwaysSucceed || rng.chance(winChance(s, c.kind, c.budget))) {
      p.office = { kind: c.kind, until: s.character.age + o.term, terms: 1 }
      p.held.push(c.kind)
      s.renown.fame = clamp(s.renown.fame + 15)
      s.stats.happiness = clamp(s.stats.happiness + 15)
      addLog(s, `You won the election! You are now ${o.title.toLowerCase()}. Your companies will be run by their executives while you serve.`, 'good')
      s.govern = { ...governOf(s), approval: 55 }
      s.job = null
    } else {
      s.stats.happiness = clamp(s.stats.happiness - 10)
      addLog(s, `You lost the race for ${o.title.toLowerCase()}.`, 'bad')
    }
  } else if (p.office) {
    const o = OFFICES[p.office.kind]
    salary = o.salary
    // Office is a public stage: approval moves with luck and your image.
    s.renown.fame = clamp(s.renown.fame + 2)
    const gv = (s.govern = governOf(s))
    gv.approval = clamp(gv.approval + (s.renown.image - gv.approval) / 6 + rng.int(-6, 5) + (s.flags.at_war ? -3 : 0))
    if (rng.chance(0.6)) s.scheduled.push({ eventId: rng.pick(GOVERN_EVENT_IDS), atAge: s.character.age })
    if (s.character.age >= p.office.until) {
      const again =
        p.held.filter((x) => x === p.office!.kind).length < o.maxTerms &&
        (!!s.sandbox?.alwaysSucceed || rng.chance(Math.max(0.05, Math.min(0.92, 0.1 + approvalOf(s) / 110 + (s.renown.image - 50) / 300))))
      if (again) {
        p.office.until = s.character.age + o.term
        p.office.terms += 1
        p.held.push(p.office.kind)
        addLog(s, `You were re-elected as ${o.title.toLowerCase()}.`, 'good')
      } else {
        addLog(s, `Your time as ${o.title.toLowerCase()} came to an end.`, 'neutral')
        p.office = null
      }
    }
  }
  return { salary, costs }
}

// ---------- Governing ----------

export type LawId = 'tax_cut' | 'tax_hike' | 'public_health' | 'legal_gambling' | 'parks' | 'police' | 'schools' | 'stimulus' | 'war' | 'peace'

export interface Govern {
  /** 0-100: what voters think of the job you're doing. */
  approval: number
  /** Laws in force. They stay after you leave office. */
  laws: LawId[]
  /** Bills you got passed, all time. */
  passed: number
}

export const LAWS: Record<
  LawId,
  { label: string; blurb: string; /** Lowest office tier that can pass it. */ tier: number; national?: boolean; executive?: boolean; party?: Party; approval: number; repeals?: LawId }
> = {
  parks: { label: 'Build new parks', blurb: 'Everyone likes parks.', tier: 1, approval: 4 },
  police: { label: 'Hire more police', blurb: 'Less crime. Raids on the underworld come more often.', tier: 1, approval: 2 },
  schools: { label: 'Fund the schools', blurb: 'Kids in your area do better in school.', tier: 2, approval: 3, party: 'unity' },
  legal_gambling: { label: 'Legalize casinos', blurb: 'Makes casino licenses much easier to get.', tier: 2, approval: -1 },
  tax_cut: { label: 'Cut income taxes', blurb: 'Income tax drops 3 points nationwide.', tier: 3, national: true, approval: 3, party: 'liberty', repeals: 'tax_hike' },
  tax_hike: { label: 'Raise taxes on the rich', blurb: 'Income tax rises 3 points; pays for services.', tier: 3, national: true, approval: 1, party: 'unity', repeals: 'tax_cut' },
  public_health: { label: 'Public health care', blurb: 'People without insurance get half their medical bills covered.', tier: 3, national: true, approval: 5, party: 'unity' },
  stimulus: { label: 'Send stimulus checks', blurb: 'Everyone gets a $2,000 check. Wildly popular.', tier: 3, national: true, approval: 8 },
  war: { label: 'Declare war', blurb: 'Soldiers deploy far more often. Approval rallies, then sinks.', tier: 5, national: true, executive: true, approval: 10, repeals: 'peace' },
  peace: { label: 'Sign a peace treaty', blurb: 'Ends the war.', tier: 5, national: true, executive: true, approval: 6, repeals: 'war' },
}

export const governOf = (s: GameState): Govern => s.govern ?? { approval: 50, laws: [], passed: 0 }
export const approvalOf = (s: GameState) => governOf(s).approval
export const lawOn = (s: GameState, id: LawId) => governOf(s).laws.includes(id)

/** Bills you could push right now. */
export function lawOptions(s: GameState): LawId[] {
  const o = s.politics.office
  if (!o) return []
  const def = OFFICES[o.kind]
  return (Object.keys(LAWS) as LawId[]).filter((id) => {
    const l = LAWS[id]
    if (lawOn(s, id) || l.tier > def.tier || (l.national && !def.national && def.tier < 4) || (l.executive && !def.executive)) return false
    if (id === 'war' && lawOn(s, 'war')) return false
    if (id === 'peace' && !lawOn(s, 'war')) return false
    return true
  })
}

export function passChance(s: GameState, id: LawId): number {
  const o = s.politics.office
  if (!o) return 0
  const l = LAWS[id]
  const def = OFFICES[o.kind]
  const party = l.party ? (l.party === s.politics.party ? 0.1 : -0.15) + (partyInPower(s) === s.politics.party ? 0.1 : -0.05) : 0
  return Math.max(0.05, Math.min(0.95, (def.executive ? 0.5 : 0.3) + party + (approvalOf(s) - 50) / 150 + s.politics.influence / 400))
}

export function passLaw(s: GameState, rng: Rng, id: LawId): Outcome | null {
  if (!lawOptions(s).includes(id)) return null
  const l = LAWS[id]
  if (!rng.chance(passChance(s, id)))
    return {
      text: `Your bill to ${l.label.toLowerCase()} failed.`,
      tone: 'bad',
      stats: { happiness: -3 },
      apply: (g) => void (g.govern = { ...governOf(g), approval: clamp(governOf(g).approval - 2) }),
    }
  return {
    text: `Your bill to ${l.label.toLowerCase()} passed!`,
    tone: 'good',
    stats: { happiness: 6 },
    money: id === 'stimulus' ? 2_000 : 0,
    apply: (g) => {
      const gv = (g.govern = governOf(g))
      gv.laws = [...gv.laws.filter((x) => x !== l.repeals && x !== 'stimulus'), ...(id === 'peace' || id === 'stimulus' ? [] : [id])]
      gv.approval = clamp(gv.approval + l.approval)
      gv.passed += 1
      if (id === 'war') g.flags.at_war = true
      if (id === 'peace') delete g.flags.at_war
      g.renown.fame = clamp(g.renown.fame + 2)
    },
  }
}

export const GOVERN_EVENT_IDS = ['gov_disaster', 'gov_scandal', 'gov_bribe', 'gov_protest', 'gov_budget']

const office = (s: GameState) => (s.politics.office ? OFFICES[s.politics.office.kind].title.toLowerCase() : 'official')
const approve = (d: number) => (g: GameState) => void (g.govern = { ...governOf(g), approval: clamp(governOf(g).approval + d) })

export const POLITICS_EVENTS: GameEvent[] = [
  {
    id: 'gov_disaster',
    scheduledOnly: true,
    when: (s) => !!s.politics.office,
    text: () => 'A huge storm just tore through. Thousands of homes are flooded, and everyone is watching how you respond.',
    choices: [
      {
        label: 'Go to the scene and help',
        resolve: (_s, rng) =>
          rng.chance(0.7)
            ? { text: 'You waded in and handed out supplies. People saw a leader.', tone: 'good', apply: approve(10) }
            : { text: 'Your visit looked like a photo op.', tone: 'bad', apply: approve(-6) },
      },
      { label: 'Send emergency money', resolve: () => ({ text: 'You rushed out emergency funds. Solid, if unexciting.', tone: 'good', apply: approve(4) }) },
      {
        label: 'Finish your vacation',
        resolve: () => ({
          text: 'You stayed on the beach. The photos were a disaster.',
          tone: 'bad',
          apply: (g) => {
            approve(-15)(g)
            g.renown.image = clamp(g.renown.image - 6)
          },
        }),
      },
    ],
  },
  {
    id: 'gov_scandal',
    scheduledOnly: true,
    when: (s) => !!s.politics.office,
    text: (s) => `A reporter has emails suggesting you gave favors to a donor. As ${office(s)}, this could end you.`,
    choices: [
      { label: 'Come clean and apologize', resolve: () => ({ text: 'You admitted the mistake. Voters were angry, but it faded.', tone: 'neutral', apply: approve(-6) }) },
      {
        label: 'Deny everything',
        resolve: (_s, rng) =>
          rng.chance(0.5)
            ? { text: 'The story fizzled.', tone: 'good' }
            : {
                text: 'More emails came out. Calls for impeachment grew.',
                tone: 'bad',
                apply: (g) => {
                  approve(-20)(g)
                  g.renown.image = clamp(g.renown.image - 10)
                },
                schedule: [{ eventId: 'gov_impeach', inYears: 1 }],
              },
      },
      {
        label: 'Blame your staff',
        resolve: (_s, rng) =>
          rng.chance(0.6) ? { text: 'You fired an aide. It worked, for now.', tone: 'neutral', apply: approve(-3) } : { text: 'Your aide went on TV with receipts.', tone: 'bad', apply: approve(-14) },
      },
    ],
  },
  {
    id: 'gov_impeach',
    scheduledOnly: true,
    when: (s) => !!s.politics.office && approvalOf(s) < 35,
    text: () => 'Lawmakers have voted to remove you from office. The trial starts now.',
    choices: [
      {
        label: 'Fight it to the end',
        resolve: (s, rng) =>
          rng.chance(0.4 + s.politics.influence / 200)
            ? { text: 'You survived the vote by a hair.', tone: 'good', apply: approve(5) }
            : {
                text: 'You were removed from office in disgrace.',
                tone: 'bad',
                stats: { happiness: -20 },
                apply: (g) => {
                  g.politics.office = null
                  g.renown.image = clamp(g.renown.image - 15)
                },
              },
      },
      {
        label: 'Resign first',
        resolve: () => ({
          text: 'You resigned before they could remove you.',
          tone: 'bad',
          stats: { happiness: -12 },
          apply: (g) => {
            g.politics.office = null
            g.renown.image = clamp(g.renown.image - 6)
          },
        }),
      },
    ],
  },
  {
    id: 'gov_bribe',
    scheduledOnly: true,
    when: (s) => !!s.politics.office,
    text: () => 'A developer slides an envelope with $250,000 across the table. All you have to do is approve their tower.',
    choices: [
      {
        label: 'Take the money',
        resolve: (_s, rng) => ({ text: 'You took the envelope.', tone: 'neutral', money: 250_000, schedule: rng.chance(0.35) ? [{ eventId: 'gov_bribe_caught', inYears: [1, 3] }] : [] }),
      },
      {
        label: 'Report them to the FBI',
        resolve: () => ({
          text: 'You wore a wire. The developer was arrested and you were a hero.',
          tone: 'good',
          apply: (g) => {
            approve(8)(g)
            g.renown.image = clamp(g.renown.image + 5)
          },
        }),
      },
      { label: 'Say no', resolve: () => ({ text: 'You turned them down flat.', tone: 'good' }) },
    ],
  },
  {
    id: 'gov_bribe_caught',
    scheduledOnly: true,
    text: () => '',
    resolve: () => ({
      text: 'The FBI found out about the bribe. You were charged, convicted and thrown out of office.',
      tone: 'bad',
      stats: { happiness: -25 },
      money: -250_000,
      flags: { convicted: true },
      apply: (g) => {
        g.politics.office = null
        g.renown.image = clamp(g.renown.image - 25)
        g.flags.prison_until = g.character.age + 3
      },
    }),
  },
  {
    id: 'gov_protest',
    scheduledOnly: true,
    when: (s) => !!s.politics.office,
    text: () => 'Thousands of protesters are marching outside your office.',
    choices: [
      {
        label: 'Go out and listen',
        resolve: (_s, rng) =>
          rng.chance(0.6) ? { text: 'You listened. Protest leaders praised you.', tone: 'good', apply: approve(6) } : { text: 'You got booed off the stage.', tone: 'bad', apply: approve(-3) },
      },
      {
        label: 'Send in the riot police',
        resolve: () => ({
          text: 'The crackdown made national news.',
          tone: 'bad',
          apply: (g) => {
            approve(-15)(g)
            g.renown.image = clamp(g.renown.image - 5)
          },
        }),
      },
      { label: 'Ignore them', resolve: () => ({ text: 'You waited them out.', tone: 'neutral', apply: approve(-2) }) },
    ],
  },
  {
    id: 'gov_budget',
    scheduledOnly: true,
    when: (s) => !!s.politics.office,
    text: () => 'The budget is short. Something has to give.',
    choices: [
      { label: 'Cut spending', resolve: () => ({ text: 'You cut programs. Fiscal hawks cheered; others did not.', tone: 'neutral', apply: approve(-3) }) },
      { label: 'Borrow and kick the can', resolve: () => ({ text: "You borrowed to cover the gap. That's next year's problem.", tone: 'neutral', apply: approve(1) }) },
      { label: 'Raise fees', resolve: () => ({ text: 'You raised fees. Nobody likes fees.', tone: 'bad', apply: approve(-6) }) },
    ],
  },
  {
    id: 'campaign_debate',
    minAge: 18,
    cooldown: 1,
    weight: 5,
    when: (s) => !!s.politics.campaign,
    text: (s) => `It's debate night in your race for ${OFFICES[s.politics.campaign!.kind].title.toLowerCase()}. Your opponent just called you out of touch.`,
    choices: [
      {
        label: 'Fire back with a zinger',
        resolve: (s, rng) =>
          rng.chance(0.4 + s.stats.smarts / 300)
            ? { text: 'Your zinger was the clip of the night.', tone: 'good', apply: (g) => void (g.politics.campaign!.budget = Math.round(g.politics.campaign!.budget * 1.3)) }
            : { text: 'Your zinger fell flat.', tone: 'bad', apply: (g) => void (g.renown.image = clamp(g.renown.image - 3)) },
      },
      {
        label: 'Stick to your plan',
        resolve: () => ({ text: 'You calmly laid out your plan. Steady.', tone: 'neutral', apply: (g) => void (g.politics.campaign!.budget = Math.round(g.politics.campaign!.budget * 1.1)) }),
      },
      {
        label: 'Go negative',
        resolve: (_s, rng) =>
          rng.chance(0.5)
            ? { text: 'Your attack landed and your opponent stumbled.', tone: 'good', apply: (g) => void (g.politics.campaign!.budget = Math.round(g.politics.campaign!.budget * 1.4)) }
            : { text: 'Going negative backfired.', tone: 'bad', apply: (g) => void (g.renown.image = clamp(g.renown.image - 6)) },
      },
    ],
  },
]

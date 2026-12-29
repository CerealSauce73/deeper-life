import { contestRisk, estateCut } from './dynasty'
import { spiritsValue } from './distilleries'
import { wineValue } from './vineyards'
import { inheritNetwork } from './network'
import { execSalary } from './business'
import { occupation } from './careers'
import { estatesOf, estatesValue, newEstates } from './estates'
import { itemsValue, newLifestyle } from './luxury'
import { museumValue } from './toys'
import { mediaOf, mediaValue } from './media'
import { casinosOf } from './casino'
import { MAJORS } from './school'
import { tierOfSchool } from './admissions'
import { newAngel, angelValue } from './angel'
import { netWorth } from './money'
import { newSports, sportsOf, teamsValue } from './sports'
import { newUnderworld, underworldValue, uwOf } from './underworld'
import { newPolitics } from './politics'
import { equity, fallbackHome } from './realestate'
import type { Rng } from './rng'
import { bondsValue, optionPayoff, shortLiability } from './securities'
import { portfolioValue, stockOf } from './stocks'
import { ESTATE_EXEMPTION } from './tax'
import { READY, heirStart } from './heirs'
import { cityOf, estateRate, newResidence, residenceOf } from './places'
import type { Ancestor, Degree, GameState, Legacy, Loan, Major, Outcome, Relative, SchoolStage, Will } from './types'
import { addLog, annuityPayment, clamp, datingDefault, fmtMoney, newId, people } from './util'
import { inheritWorld } from './world'
import { scaleWealth, wealthValue } from './wealth'
import { flpSaving, inheritEstate } from './estate'

/** The college an heir got into while you were alive. */
const kidSchool = (name?: string) => (name && !/Community College$/.test(name) ? { school: name, college: tierOfSchool(name) } : {})

export const newLegacy = (): Legacy => ({ generation: 1, ancestors: [], inherited: 0 })

/** A lawyer charges this to draw up a will. Free with a lawyer on retainer. */
export const WILL_COST = 2_500
export const CHARITY_SHARES = [0, 0.1, 0.25, 0.5]
/** Court costs of settling an estate: a will makes it simpler, a trust skips court entirely. */
export const PROBATE = { none: 0.05, will: 0.02, cap: 5_000_000 }
/** The IRS lets heirs who can't pay the estate tax spread it over ten years. */
export const ESTATE_PLAN = { rate: 0.04, years: 10 }

export const SPLIT_LABELS: Record<Will['split'], string> = {
  equal: 'Split equally between my children',
  main: 'Everything to my main heir',
  spouse: 'Half to my spouse, the rest to my children',
}

const year = (s: GameState) => s.character.birthYear + s.character.age

/** People who can inherit: your kids and spouse, or your brothers and sisters if there are none. */
export function heirCandidates(s: GameState): Relative[] {
  const close = people(s, 'child', 'spouse')
  // A long-term partner who never married you comes after children and a spouse, alongside siblings.
  if (close.length) return close
  const next = people(s, 'partner', 'sibling')
  return next.length ? next : people(s, 'mother', 'father')
}

/** The heir who gets the homes, islands and collections. */
export function mainHeir(s: GameState): Relative | null {
  const all = heirCandidates(s)
  const named = s.will?.mainHeir ? all.find((r) => r.id === s.will!.mainHeir) : undefined
  if (named) return named
  const byAge = (rs: Relative[]) => [...rs].sort((a, b) => b.age - a.age)[0]
  return byAge(all.filter((r) => r.relation === 'child')) ?? all.find((r) => r.relation === 'spouse') ?? byAge(all) ?? null
}

export function writeWill(s: GameState, will: Omit<Will, 'written'>): Outcome | null {
  if (s.character.age < 18) return null
  if (will.mainHeir && !heirCandidates(s).some((r) => r.id === will.mainHeir)) return null
  if (!CHARITY_SHARES.includes(will.charity)) return null
  const cost = s.pros.lawyer ? 0 : WILL_COST
  if (s.money < cost) return null
  const heir = will.mainHeir ? s.family.find((r) => r.id === will.mainHeir) : null
  return {
    text: `${s.will ? 'You rewrote your will' : 'You wrote a will'}${cost ? ` for ${fmtMoney(cost)}` : ' with your lawyer'}.${heir ? ` ${heir.firstName} is your main heir.` : ''}${will.charity ? ` ${Math.round(will.charity * 100)}% goes to charity.` : ''}`,
    tone: 'neutral',
    money: -cost,
    apply: (g) => void (g.will = { ...will, written: g.character.age }),
  }
}

// ---------- Settling the estate ----------

export interface HeirShare {
  id: string
  name: string
  relation: Relative['relation']
  age: number
  /** Share of the cash and investments left after taxes. */
  share: number
  cash: number
  /** Things left to them by name. */
  bequests: string[]
  bequestValue: number
  /** Estate tax they still owe the IRS, paid over ten years. */
  owes: number
  total: number
}

export interface EstatePlan {
  gross: number
  /** Cash and investments, after debts that aren't tied to a home or car. */
  liquid: number
  tax: number
  probate: number
  /** Expected legal bills if the kids contest the will. */
  contest: number
  charity: number
  /** What's left of the liquid money after tax, probate and charity. */
  residue: number
  /** Tax the cash couldn't cover; the main heir pays it off over time. */
  shortfall: number
  heirs: HeirShare[]
  mainHeirId: string | null
}

const secured = (l: Loan) => !!(l.propertyId || l.itemId || l.teamId)

export function liquidValue(s: GameState): number {
  const options = s.stocks.options.reduce((sum, o) => sum + optionPayoff(o, stockOf(s, o.ticker)?.price ?? 0), 0)
  const unsecured = s.loans.filter((l) => !secured(l)).reduce((sum, l) => sum + l.balance, 0)
  return Math.round(s.money + underworldValue(s) + portfolioValue(s) + bondsValue(s) + options - shortLiability(s) - s.stocks.marginDebt + s.managed.balance + wealthValue(s) - unsecured)
}

const itemLoans = (s: GameState) => s.loans.filter((l) => l.itemId).reduce((sum, l) => sum + l.balance, 0)

/** Works out who gets what if you died today. */
export function planEstate(s: GameState): EstatePlan {
  const gross = netWorth(s)
  const liquid = liquidValue(s)
  const main = mainHeir(s)
  const all = heirCandidates(s)
  const will = s.will
  const charity = Math.round(Math.max(0, gross) * (will?.charity ?? 0))
  // A family partnership values what it holds at a discount, if it survives an audit.
  const taxable = Math.max(0, gross - charity - ESTATE_EXEMPTION - flpSaving(s))
  const tax = Math.round(taxable * estateRate(s) * (s.trust ? 0.4 : 1) * (1 - estateCut(s)))
  const probate = s.trust ? 0 : Math.round(Math.min(PROBATE.cap, Math.max(0, gross - charity) * (will ? PROBATE.will : PROBATE.none)))
  // A fight over the will: expected legal bills, by how likely the kids are to sue.
  const risk = contestRisk(s)
  const contest = Math.round(risk.odds * risk.cost)
  // A life insurance trust pays out outside the estate, in cash, just when the tax is due.
  const left = liquid + (s.estateTools?.ilit?.benefit ?? 0) - tax - charity - probate - contest
  const residue = Math.max(0, left)
  // Heirs only owe the estate tax and probate the cash couldn't cover. Your own debts die with you.
  const shortfall = main ? Math.max(0, Math.min(tax + probate, -left)) : 0

  // Who shares the cash and investments.
  const kids = all.filter((r) => r.relation === 'child')
  const spouse = all.find((r) => r.relation === 'spouse')
  const weights = new Map<string, number>()
  const split = will?.split ?? 'spouse'
  if (split === 'main' && main) weights.set(main.id, 1)
  else if (split === 'spouse' && spouse && kids.length) {
    weights.set(spouse.id, 0.5)
    for (const k of kids) weights.set(k.id, 0.5 / kids.length)
  } else {
    const group = kids.length ? kids : all
    for (const r of group) weights.set(r.id, 1 / group.length)
  }

  const heirs: HeirShare[] = all.map((r) => {
    const share = weights.get(r.id) ?? 0
    return { id: r.id, name: `${r.firstName} ${r.lastName}`, relation: r.relation, age: r.age, share, cash: Math.round(residue * share), bequests: [], bequestValue: 0, owes: 0, total: 0 }
  })
  const find = (id: string | null | undefined) => heirs.find((h) => h.id === id)
  const give = (h: HeirShare | undefined, what: string, value: number) => {
    if (!h) return
    h.bequests.push(what)
    h.bequestValue += Math.round(value)
  }
  const m = find(main?.id)
  for (const b of s.businesses) give(find(b.heirId) ?? m, `${Math.round(b.ownership * 100)}% of ${b.name}`, b.value * b.ownership)
  const props = s.properties.reduce((sum, p) => sum + equity(s, p), 0)
  if (s.properties.length) give(m, s.properties.length === 1 ? s.properties[0].address : `${s.properties.length} properties`, props)
  const e = estatesOf(s)
  const places = [...e.islands.map((i) => i.name), ...e.golf.map((g) => g.name)]
  if (places.length) give(m, places.join(', '), estatesValue(s))
  const vines = s.wine?.vineyards ?? []
  if (vines.length) give(m, vines.map((v) => v.name).join(', '), wineValue(s))
  const stills = s.spirits?.distilleries ?? []
  if (stills.length) give(m, stills.map((d) => d.name).join(', '), spiritsValue(s))
  const teams = sportsOf(s).teams
  if (teams.length) give(m, teams.map((t) => `the ${t.name}`).join(', '), teamsValue(s))
  if (s.lifestyle.items.length) give(m, `${s.lifestyle.items.length} ${s.lifestyle.items.length === 1 ? 'collectible' : 'cars, boats and collectibles'}`, itemsValue(s) - itemLoans(s))
  const outlets = mediaOf(s).outlets
  if (outlets.length) give(m, outlets.map((o) => o.name).join(', '), mediaValue(s))
  if (s.lifestyle.museum) give(m, s.lifestyle.museum.name, museumValue(s))
  for (const c of casinosOf(s).owned) give(m, c.name, c.value)
  if (s.angel.stakes.length) give(m, `${s.angel.stakes.length} startup stakes`, angelValue(s))
  if (s.offshore.balance > 0) give(m, 'the offshore account', s.offshore.balance)
  if (m) m.owes = shortfall
  for (const h of heirs) h.total = h.cash + h.bequestValue - h.owes
  return { gross, liquid, tax, probate, contest, charity, residue, shortfall, heirs, mainHeirId: m?.id ?? null }
}

// ---------- Playing on as your child ----------

/** Living children you can carry on as after you die. */
export const successors = (s: GameState) => (s.dead ? people(s, 'child') : [])

const STAGE_BY_AGE = (age: number): SchoolStage | null => (age < 5 ? null : age < 11 ? 'elementary' : age < 14 ? 'middle' : age < 18 ? 'high' : null)

/**
 * Starts the next generation: the heir's own state, built from the parent's estate.
 * The world (markets, prices, elections, the calendar) carries on unchanged.
 */
export function succeed(prev: GameState, childId: string, rng: Rng): GameState | null {
  const kid = successors(prev).find((r) => r.id === childId)
  if (!kid) return null
  const plan = planEstate(prev)
  const mine = plan.heirs.find((h) => h.id === kid.id)!
  const isMain = plan.mainHeirId === kid.id
  const old = structuredClone({ ...prev, past: [], log: [] }) as GameState
  const minor = kid.age < 18
  const parent = prev.character
  const parentWord = parent.gender === 'male' ? 'father' : 'mother'
  const now = year(prev)

  const s: GameState = {
    ...old,
    rngState: 0,
    character: { id: 'player', firstName: kid.firstName, lastName: kid.lastName, gender: kid.gender, age: kid.age, alive: true, birthYear: now - kid.age },
    stats: {
      // Looks and smarts run in the family.
      health: rng.int(60, 95),
      happiness: clamp(rng.int(45, 75) - 10 + (kid.closeness - 50) / 5),
      smarts: clamp(prev.stats.smarts * 0.4 + rng.int(25, 95) * 0.6),
      looks: clamp(prev.stats.looks * 0.4 + rng.int(25, 95) * 0.6),
    },
    money: 0,
    family: [],
    flags: { dates: datingDefault(kid.gender), ...(old.flags.in_power ? { in_power: old.flags.in_power } : {}) },
    log: [],
    scheduled: [],
    pending: [],
    seen: {},
    actionsThisYear: [],
    education: { stage: null, grades: 0, yearsInStage: 0, degrees: [] },
    job: null,
    pension: 0,
    home: { kind: 'parents' },
    properties: isMain ? old.properties : [],
    businesses: [],
    pros: minor ? {} : old.pros,
    boardSeats: [],
    lifestyle: isMain
      ? { ...old.lifestyle, staff: minor ? {} : old.lifestyle.staff, security: minor ? null : old.lifestyle.security, office: minor ? null : old.lifestyle.office, lease: null }
      : { ...newLifestyle(), auction: old.lifestyle.auction, preowned: old.lifestyle.preowned },
    renown: { fame: Math.round(prev.renown.fame * 0.5), image: clamp(50 + (prev.renown.image - 50) * 0.4) },
    offshore: isMain ? { balance: old.offshore.balance, routing: false } : { balance: 0, routing: false },
    politics: { ...newPolitics(), party: minor ? null : old.politics.party, influence: Math.round(old.politics.influence * 0.3) },
    loans: [],
    lastYear: { income: 0, expenses: 0 },
    dead: false,
    causeOfDeath: undefined,
    estate: undefined,
    angel: { ...newAngel(), deals: old.angel.deals, stakes: isMain ? old.angel.stakes : [] },
    estates: isMain ? old.estates : { ...newEstates(), listings: estatesOf(old).listings },
    holdings: isMain ? old.holdings : undefined,
    wine: isMain ? old.wine : undefined,
    spirits: isMain ? old.spirits : undefined,
    credit: undefined,
    // Followers follow the person, though a famous name helps the heir start out.
    media: old.media ? { outlets: isMain ? old.media.outlets : [], listings: old.media.listings, followers: Math.round(old.media.followers * 0.1), growth: 0 } : undefined,
    // A Circle seat passes down the family, a couple of ranks lower.
    circle: isMain && old.circle?.status === 'member' ? { ...old.circle, rank: Math.max(0, old.circle.rank - 2), standing: 30, since: kid.age, favors: 0 } : undefined,
    // The heir grew up where the parent lived, with the parent's passports.
    place: { ...newResidence(residenceOf(prev).city, kid.age), born: residenceOf(prev).city, citizen: [...new Set([...residenceOf(prev).citizen, cityOf(prev).country])] },
    vampire: undefined,
    hunter: undefined,
    inbox: [],
    // Casinos pass to the main heir; a gambling habit and a stage career don't.
    casinos: isMain && old.casinos?.owned.length ? { owned: old.casinos.owned, gambling: { wagered: 0, net: 0, habit: 0, thisYear: 0, vip: 0 } } : undefined,
    showbiz: undefined,
    athlete: undefined,
    conditions: undefined,
    notices: undefined,
    books: undefined,
    feed: undefined,
    cases: undefined,
    military: undefined,
    support: undefined,
    retirement: undefined,
    licenses: undefined,
    street: undefined,
    hustles: undefined,
    classes: undefined,
    travel: undefined,
    network: inheritNetwork(old, isMain),
    world: inheritWorld(old),
    languages: undefined,
    driving: undefined,
    // Laws outlive the people who passed them.
    govern: old.govern ? { approval: 50, laws: old.govern.laws, passed: 0 } : undefined,
    sports: isMain ? old.sports : old.sports ? { ...newSports(), listings: old.sports.listings } : undefined,
    // The family's dirty money was cleaned up with the rest of the estate. The crews and the militia answered to the parent.
    underworld: old.underworld ? { ...newUnderworld(), prices: uwOf(old).prices, hot: uwOf(old).hot, cred: Math.round(uwOf(old).cred * 0.3) } : undefined,
    past: [],
    will: null,
    legacy: {
      generation: prev.legacy.generation + 1,
      ancestors: [...prev.legacy.ancestors, ancestorOf(prev)],
      inherited: prev.legacy.inherited + Math.max(0, mine.total),
    },
  }
  delete s.causeOfDeath
  delete s.credit
  delete s.estate

  // Family: the parent who died, the other parent, brothers and sisters, grandparents, aunts and uncles.
  const keep = (r: Relative, relation: Relative['relation'], closeness = r.closeness): Relative => ({ ...r, relation, closeness, since: undefined })
  s.family.push({ ...keep({ ...parent, relation: 'child', closeness: kid.closeness }, parent.gender === 'male' ? 'father' : 'mother'), id: newId(s, 'p'), alive: false })
  const other = people(prev, 'spouse')[0]
  if (other) s.family.push(keep(other, other.gender === 'male' ? 'father' : 'mother', clamp(kid.closeness + rng.int(-10, 10))))
  for (const sib of people(prev, 'child')) if (sib.id !== kid.id) s.family.push(keep(sib, 'sibling', rng.int(40, 80)))
  for (const gp of people(prev, 'mother', 'father')) s.family.push(keep(gp, 'grandparent', rng.int(50, 85)))
  for (const au of people(prev, 'sibling')) s.family.push(keep(au, 'aunt_uncle', rng.int(30, 70)))
  // The heir's own children were the old player's grandchildren.
  for (const gc of people(prev, 'grandchild')) if (gc.parentId === kid.id) s.family.push({ ...keep(gc, 'child'), parentId: undefined, kid: undefined })
  let guardian: Relative | undefined
  if (minor && !other) {
    guardian = s.family.find((r) => r.alive && (r.relation === 'grandparent' || r.relation === 'aunt_uncle') && r.age < 80)
    if (guardian) guardian.relation = 'guardian'
    else {
      guardian = {
        id: newId(s, 'p'),
        firstName: rng.pick(['Margaret', 'Thomas', 'Helen', 'Robert', 'Grace', 'Daniel']),
        lastName: rng.pick(['Holloway', 'Brooks', 'Fairbanks', 'Langley']),
        gender: 'female',
        age: rng.int(40, 60),
        alive: true,
        relation: 'guardian',
        closeness: 55,
      }
      guardian.gender = ['Thomas', 'Robert', 'Daniel'].includes(guardian.firstName) ? 'male' : 'female'
      s.family.push(guardian)
    }
  }

  // School, or the education a child of this family would have had.
  const stage = STAGE_BY_AGE(kid.age)
  const majors = Object.keys(MAJORS) as Major[]
  if (stage) s.education = { stage, grades: s.stats.smarts, yearsInStage: 0, degrees: [] }
  else if (kid.age >= 18) {
    const degrees: Degree[] = ['high_school']
    const college = s.stats.smarts >= 35 || prev.money > 500_000
    if (college && kid.age < 22) {
      s.education = { stage: 'university', grades: s.stats.smarts, yearsInStage: kid.age - 18, degrees, major: rng.pick(majors), tuitionPlan: 'parents', ...kidSchool(kid.college) }
    } else {
      if (college) degrees.push('bachelor')
      s.education = { stage: null, grades: s.stats.smarts, yearsInStage: 0, degrees, major: college ? rng.pick(majors) : undefined, ...(college ? kidSchool(kid.college) : {}) }
    }
  }

  // Cash and investments: a slice of everything that was liquid.
  const securities = portfolioValue(prev) + bondsValue(prev) + prev.managed.balance + wealthValue(prev)
  const take = Math.min(mine.cash, Math.max(0, securities))
  const q = securities > 0 ? take / securities : 0
  const scale = (n: number) => Math.round(n * q)
  s.stocks = {
    ...old.stocks,
    holdings: Object.fromEntries(
      Object.entries(old.stocks.holdings)
        .map(([t, n]) => [t, Math.floor(n * q * 1000) / 1000])
        .filter(([, n]) => (n as number) > 0),
    ),
    // Inherited stock gets a fresh cost basis at today's price, so the gains on it are never taxed.
    costBasis: Object.fromEntries(
      Object.entries(old.stocks.holdings)
        .map(([t, n]) => [t, Math.round(n * q * (stockOf(prev, t)?.price ?? 0))])
        .filter(([, v]) => (v as number) > 0),
    ),
    bonds: q ? old.stocks.bonds.map((b) => ({ ...b, face: scale(b.face), cost: scale(b.cost) })).filter((b) => b.face > 0) : [],
    shorts: {},
    options: [],
    marginDebt: 0,
  }
  s.managed = { ...old.managed, balance: scale(old.managed.balance), contributed: scale(old.managed.contributed), sweep: minor ? false : old.managed.sweep }
  // The heir gets the same holdings in proportion.
  const kept = old.managed.balance > 0 ? s.managed.balance / old.managed.balance : 0
  if (old.managed.positions) s.managed.positions = Object.fromEntries(Object.entries(old.managed.positions).map(([t, n]) => [t, n * kept]))
  if (old.managed.bonds !== undefined) s.managed.bonds = Math.round(old.managed.bonds * kept)
  if (old.managed.alts) s.managed.alts = Math.round(old.managed.alts * kept)
  // Their share of every wealth manager's account; the dynasty trust carries on and now pays them.
  s.wealth = scaleWealth(old.wealth, q)
  s.estateTools = inheritEstate(prev)
  s.money = mine.cash - take
  // Their own trust fund and what it already paid them, and the years they spent learning the business.
  const own = heirStart(prev, kid.id)
  s.money += own.trust + own.paid
  delete s.trusts
  delete s.successor
  delete s.giftsGiven
  delete s.recap
  delete s.yearStart

  // Companies left to this child by name, or by being the main heir.
  for (const b of old.businesses) {
    const to = prev.businesses.find((x) => x.id === b.id)!.heirId
    const theirs = to && plan.heirs.some((h) => h.id === to) ? to === kid.id : isMain
    if (!theirs) continue
    delete b.heirId
    const self = b.shareholders.findIndex((h) => h.personId === kid.id)
    if (self >= 0) {
      b.ownership += b.shareholders[self].share
      b.shareholders.splice(self, 1)
    }
    if (minor && b.ceo) {
      b.ceo = false
      const skill = rng.int(50, 85)
      b.execs.ceo ??= { name: `${rng.pick(['Alex', 'Jordan', 'Priya', 'Victor', 'Dana', 'Mei'])} ${rng.pick(['Whitfield', 'Okoro', 'Castillo', 'Sterling'])}`, skill, salary: execSalary(b, skill) }
    }
    s.businesses.push(b)
  }

  // Debts that came with the house and the cars, and any estate tax left to pay.
  if (isMain) s.loans = old.loans.filter(secured)
  if (mine.owes > 0) s.loans.push({ id: newId(s, 'loan'), kind: 'estate', balance: mine.owes, rate: ESTATE_PLAN.rate, payment: annuityPayment(mine.owes, ESTATE_PLAN.rate, ESTATE_PLAN.years) })

  // Where you live now.
  const homeId = prev.home.kind === 'owned' ? prev.home.propertyId : undefined
  for (const p of s.properties) if (p.use === 'residence') p.use = 'vacant'
  const house = s.properties.find((p) => p.id === homeId)
  if (minor) s.home = { kind: 'parents' }
  else if (house) {
    house.use = 'residence'
    s.home = { kind: 'owned', propertyId: house.id }
  } else fallbackHome(s)

  // The foundation carries on, with whatever was left to charity.
  if (s.foundation && plan.charity) s.foundation.endowment += plan.charity

  // The story so far.
  const sibs = plan.heirs.filter((h) => h.id !== kid.id && h.total > 0)
  addLog(s, `You are ${kid.firstName} ${kid.lastName}, ${kid.age}. Your ${parentWord}, ${parent.firstName}, died of ${prev.causeOfDeath} at ${parent.age}.`, 'neutral')
  if (plan.gross > 0) {
    const costs = [
      plan.tax && `${fmtMoney(plan.tax)} in estate tax`,
      plan.probate && `${fmtMoney(plan.probate)} in probate`,
      plan.contest && `${fmtMoney(plan.contest)} in lawyers when the kids fought over the will`,
      plan.charity && `${fmtMoney(plan.charity)} to charity`,
    ].filter(Boolean)
    addLog(s, `${parent.firstName} left an estate of ${fmtMoney(plan.gross)}${costs.length ? `. ${costs.join(', ')} came off the top` : ''}.`, 'neutral')
  }
  const got = [mine.cash > 0 && `${fmtMoney(mine.cash)} in cash and investments`, ...mine.bequests].filter(Boolean)
  addLog(s, got.length ? `You inherited ${got.join(', ')}.` : 'You inherited nothing.', got.length ? 'good' : 'bad')
  if (own.trust) addLog(s, `Your trust fund, ${fmtMoney(own.trust)}, is yours outright now, outside the estate and free of estate tax.`, 'good')
  if (own.chosen && own.groom >= READY) {
    s.stats.smarts = clamp(s.stats.smarts + Math.round(own.groom / 10))
    for (const b of s.businesses) if (b.board) b.board.confidence = clamp(b.board.confidence + 10)
    addLog(s, `${parent.firstName} spent years preparing you to take over. The boards trust you from day one.`, 'good')
  } else if (own.chosen) addLog(s, `${parent.firstName} named you successor, but you never really learned the business. The boards are nervous.`, 'neutral')
  if (mine.owes) addLog(s, `The cash didn't cover the estate tax, so you owe the IRS ${fmtMoney(mine.owes)}, payable over ${ESTATE_PLAN.years} years.`, 'bad')
  if (sibs.length) addLog(s, `${sibs.map((h) => `${h.name.split(' ')[0]} got ${fmtMoney(h.total)}`).join(', ')}.`, 'neutral')
  if (!prev.will && sibs.length && plan.gross > 1_000_000) {
    addLog(s, `There was no will, and the family fought over the money.`, 'bad')
    for (const r of s.family) if (r.relation === 'sibling') r.closeness = clamp(r.closeness - 15)
  }
  if (guardian) addLog(s, `You'll live with ${guardian.firstName} ${guardian.lastName} until you're 18.`, 'neutral')
  if (minor && s.businesses.length) addLog(s, `Hired executives will run your companies until you're old enough to take over.`, 'neutral')
  if (s.renown.fame >= 20) addLog(s, `People know the ${kid.lastName} name.`, 'neutral')
  addLog(s, `You are generation ${s.legacy.generation} of the ${kid.lastName} family.`, 'good')
  s.stats.happiness = clamp(s.stats.happiness)
  s.rngState = rng.state
  return s
}

export function ancestorOf(s: GameState): Ancestor {
  const c = s.character
  return {
    name: `${c.firstName} ${c.lastName}`,
    gender: c.gender,
    born: c.birthYear,
    died: year(s),
    age: c.age,
    cause: s.causeOfDeath ?? 'unknown causes',
    occupation: occupation(s),
    netWorth: netWorth(s),
    fame: s.renown.fame,
    school: s.education.school,
  }
}

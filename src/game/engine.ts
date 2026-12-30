import { EVERYDAY_TYPES, adoptPet, everydayKey, hobbiesTick, petCare, petsTick, practiceHobby, quitHobby, sellHobby, startHobby, type EverydayAction } from './everyday'
import { setRecoveryPlan } from './health'
import { refinance } from './realestate'
import { economyTick, noteMarkets } from './economy'
import { mediacoAction } from './mediaco'
import { VENDOR_TYPES, vendorAction, type VendorAction } from './vendors'
import { DC_TYPES, dcAction, type DcAction } from './datacenter'
import { DIVISION_ACTION_TYPES, cashFor, divisionAction, lendForAction, type DivisionAction } from './divisions'
import { FLEET_ACTION_TYPES, fleetAction, type FleetAction } from './fleetco'
import { PROGRAM_TYPES, programAction, type ProgramAction } from './programs'
import { STADIUM_TYPES, stadiumAction, type StadiumAction } from './stadiums'
import { HIRING_TYPES, hiringAction, type HiringAction } from './hiring'
import { spendOf } from './vendors'
import { REGULATION_TYPES, regulationAction, regulationKey, type RegulationAction } from './regulation'
import { CALENDAR_TYPES, calendarAction, calendarKey, calendarTick, type CalendarAction } from './calendar'
import { HOLDCO_TYPES, holdcoAction, type HoldcoAction } from './holdco'
import { PASSION_TYPES, passionAction, passionKey, type PassionAction } from './passions'
import { GARAGE_TYPES, garageAction, garageKey, type GarageAction } from './garage'
import { DYNASTY_TYPES, dynastyAction, type DynastyAction } from './dynasty'
import { WEALTH_TYPES, wealthAction, type WealthAction } from './wealth'
import { ESTATE_TYPES, estateAction, type EstateAction } from './estate'
import { CASINO_OPS_TYPES, casinoOpsAction, casinoOpsKey, type CasinoOpsAction } from './casinoOps'
import { NONPROFIT_TYPES, nonprofitAction, nonprofitKey, type NonprofitAction } from './nonprofit'
import { MOON_ACTIONS, moonAction, type MoonAction } from './moonshot'
import { SHOP_ACTIONS, shopAction, type ShopAction } from './shopfront'
import { YOUTH_TYPES, youthAction, youthKey, type YouthAction } from './youth'
import { PRO_TYPES, proKey, type ProAction } from './pro'
import { FRONT_OFFICE_TYPES, frontOfficeAction, frontOfficeKey, type FrontOfficeAction } from './frontoffice'
import { SALE_TYPES, saleAction, type SaleAction } from './sale'
import { F1_TYPES, f1Action, f1Key, type F1Action } from './f1'
import { TOUR_TYPES, tourAction, type TourAction } from './tourteams'
import { GPU_TYPES, gpuAction, type GpuAction } from './gpu'
import { CAMPUS_TYPES, campusAction, type CampusAction } from './campuses'
import { SPONSOR_TYPES, sponsorAction, type SponsorAction } from './sponsor'
import { dealAction, type DealAction } from './mergers'
import { asBuild, setInHouse } from './perks'
import { setAuditor, type AuditorKind } from './audit'
import { forgetStrangers, socialTick } from './social'
import { feedAction, feedKey, type FeedAction } from './feed'
import { courtAction, courtKey, type CourtAction } from './courts'
import { militaryAction, militaryKey, militaryTick, type MilitaryAction } from './military'
import { familyAction, familyKey, familyTick, type FamilyAction } from './family'
import { GRAD_TYPES, gradAction, gradKey, type GradAction } from './gradschool'
import { ADM_TYPES, admAction, admKey, kidCollegeTick, type AdmAction } from './admissions'
import { retirementAction, retirementKey, type RetirementAction } from './retirement'
import { OPS_TYPES, opsAction, opsKey, staffingMove, type OpsAction } from './ops'
import { romanceAction, romanceKey, type RomanceAction } from './romance'
import { BOND_TYPES, bondAction, bondKey, npcTick, type BondAction } from './bonds'
import { TRAVEL_TYPES, abroadTick, travelAction, travelKey, type TravelAction } from './travel'
import { NETWORK_TYPES, networkAction, networkKey, networkTick, standingOf, syncExecContacts, type Circle, type NetworkAction } from './network'
import { DRIVING_TYPES, drivingAction, drivingKey, type DrivingAction } from './driving'
import { CLASS_TYPES, classAction, classKey, type ClassAction } from './classes'
import { WORK_TYPES, applyWithInterview, workAction, workKey, workTick, type WorkAction } from './worklife'
import { PRISON_TYPES, STREET_TYPES, onRelease, prisonLifeTick, streetAction, streetKey, type StreetAction } from './streetcrime'
import { licenseAction, licenseKey, licensesTick, type LicenseAction } from './licenses'
import { checkup, deadlyCondition, healthTick, notify, therapy, treat, type DoctorTier } from './health'
import {
  audition,
  hireAgent,
  leaveLabel,
  practice,
  quitShowbiz,
  release,
  seekLabel,
  setGenre,
  takeLessons,
  tour,
  type AgentTier,
  type Craft,
  type Genre,
  type Release,
  type Role,
  type Venue,
} from './showbiz'
import { enterDraft, freeAgency, proAction, retireFromSport, train, tryOut, turnPro, walkOn, type AthSport } from './athlete'
import { buildCasino, gamble, renovateCasino, sellCasino, setCasino, skimCasino, type CasinoKind, type HouseEdge, type ShowAct, type TableGame } from './casino'
import { CITIES, longName, naturalize, newResidence, randomBirthplace, renounceUS, setFlatTax, moveTo, placeTick, residenceOf } from './places'
import { challenge, claimTerritory, compel, feed, hunt, reinvent, seekAlly, seekSeat as seekCouncilSeat, takeThrall, type CompelTarget, type Feeding } from './vampire'
import { askPerk, attendGathering, leaveCircle, seekRank, type Perk } from './society'
import { buyOutlet, investOutlet, launchOutlet, moveOutlet, postSocial, sellOutlet, setSlant, type OutletKind, type PostStyle, type Slant } from './media'
import { GIVING_TYPES, givingAction, type GivingAction } from './giving'
import { buildRecap, markYear } from './recap'
import { CORP_TYPES, corpAction, corpKey, corpTick, type CorpAction } from './corp'
import { favorsTick, replyFavor } from './favors'
import { DIST_TYPES, distAction, distKey, type DistAction } from './distilleries'
import { VINE_TYPES, vineAction, vineKey, type VineAction } from './vineyards'
import { SITE_TYPES, siteAction, type SiteAction } from './sites'
import { CO_TYPES, coAction, type CoAction } from './cobuild'
import { YARD_TYPES, yardAction, type YardAction } from './yachtyard'
import { hedgeAction, type HfOp } from './hedge'
import { setDrugPrice, setLever } from './industry'
import { WORLD_TYPES, ensureWorld, syncProducts, worldAction, worldKey, worldTick, type WorldAction } from './world'
import { giveGift, type GiftChoice } from './gifts'
import { HEIR_TYPES, heirAction, heirKey, heirsTick, type HeirAction } from './heirs'
import { fleetTick, refit, setCrew, takeTrip } from './fleet'
import type { CrewLevel } from './luxury'
import { closeMuseum, islandFestival, openMuseum, raceCar, sellPlots, setCharter, type RaceMode } from './toys'
import { buildOnIsland, buyIsland, searchIslands, sellIsland, visitIsland, type IslandBuild, type IslandSize, type RegionId } from './estates'
import {
  answerApplicant,
  buildGolf,
  buildUpgrade,
  playGolf,
  playWith,
  renovateGolf,
  runEvent,
  sellGolf,
  sellGroup,
  setPricing,
  setStaff,
  type GolfBuild,
  type GolfEvent,
  type GolfPricing,
  type GolfUpgrade,
  type StaffLevel,
} from './golf'
import { buildCampus, type CampusPlan } from './campus'
import { rename, type RenameAction } from './rename'
import { closeManagement, formHolding, moveOut, moveUnder, renameHolding, startManagement, type HoldKind } from './holdings'
import { ACTIVITIES_BY_ID } from './activities'
import {
  runSkill,
  buyOut,
  changeSettings,
  closeBusiness,
  collateralLoan,
  expand,
  fireExec,
  goPublic,
  type IpoPricing,
  hireExec,
  investIn,
  loanShark,
  pitchInvestors,
  sellBusiness,
  setHeir,
  startBusiness,
  takeOver,
  takeProfits,
  tradeOwnShares,
  type BusinessSettings,
} from './business'
import { comeClean, inPrison, prisonTick, skim } from './crime'
import { askForPromotion, careerTick, quitJob, retire, slackOff, workHard } from './careers'
import { EVENTS, EVENTS_BY_ID, type GameEvent } from './events'
import { donate, newRenown, startFoundation, fundFoundation, type Cause } from './fame'
import { setSecurity, buyPreowned, cancelOrder, orderDirect, buyArt, buyLuxury, drinkWine, fireStaff, hireStaff, newLifestyle, sellLuxury } from './luxury'
import { closeBranch, makeMainOffice, setOffice, signLease, moveIntoOwnOffice } from './offices'
import { leaseHq, moveHqToOwn } from './hq'
import { advisorDeals } from './scout'
import {
  acceptDeal,
  approachCompany,
  arrangeIntro,
  assembleLand,
  chaseAllocation,
  chiefTick,
  findArt,
  huntItem,
  findHome,
  haggleDeal,
  hireChief,
  shakeup,
  walkAway,
  type ChiefTier,
  type CompanySize,
  type HomeTarget,
} from './chief'
import { abandonTower, breakGround, haggleAnchor, pledgeHq, proposeTower, reapply, rushTower, signAnchor, type SkyAsk, type SkyFinancing, type SkyMix, type SkyTier } from './skyscraper'
import { formAllLlcs, formLlc, sellStake as sellLlcStake } from './llc'
import { financeTick, netWorth } from './money'
import { OWNER_ONLY, leaveCeo } from './employers'
import { bankBorrow, bankRepay } from './credit'
import { makePeace, taunt } from './rivals'
import { meetOwner } from './teamOwners'
import { donateCampaign, joinParty, newPolitics, passLaw, resign, runForOffice, setLobbying, type LawId } from './politics'
import { bringHome, capitalGainsTax, moveOffshore, recordTax, setRouting, setUpTrust } from './tax'
import { mortality } from './mortality'
import { randomFirstName, randomLastName } from './names'
import { datingPool, findDate, interact, makeFriend, relationshipTick, type Interaction } from './relationships'
import {
  addAmenity,
  borrowAgainst,
  buyOutPartner,
  buyProperty,
  develop,
  splitLand,
  rushBuild,
  preLease,
  type DevFinancing,
  moveIn,
  setVacationHome,
  requestLand,
  moveToParents,
  payOffLoan,
  refreshMarket,
  renovate,
  rentOut,
  rentPlace,
  rentStarter,
  browseCity,
  sellProperty,
  setRent,
  stopRenting,
} from './realestate'
import { buyCompany, commitToFund, ipoCompany, raiseFund, recap, sellCompany, setPlan, type DealPlan, type Leverage } from './pe'
import { answerNetwork, acceptMerger, admitPartner, declineMerger, makeEquity, setRetain } from './practice'
import { Rng, WORLD, mixSeed, randomSeed, worldRng } from './rng'
import { LuckyRng, applyCheat, holdStats, newSandbox, sandboxYear, takeForcedPhase, type Cheat } from './sandbox'
import { heirCandidates as willHeirs, newLegacy, planEstate, succeed, writeWill } from './legacy'
import {
  bribePolice,
  buyGoods,
  buyHot,
  doJob,
  fireCrew,
  hireCrew,
  joinOrg,
  launder,
  leaveOrg,
  refreshBlackMarket,
  seekPromotion,
  sellGoods,
  setMilitia,
  setMission,
  setPosture,
  takeTurf,
  type CrewRole,
  type GoodId,
  type JobId,
  type LaunderVia,
  type MilitiaTier,
  type Mission,
  type OrgId,
  type Posture,
} from './underworld'
import { approachTeam, haggleTeam, buildStadium, buyStake, hireCoach, sellTeam, setPayroll, setTickets, signStar, type Payroll, type StadiumPlan, type Tickets } from './sports'
import { investAngel, newAngel, refreshDeals, runDiligence, sellStake, type DiligenceLevel } from './angel'
import {
  applyToGradSchool,
  applyToUniversity,
  askPrivateSchool,
  cheatOnTest,
  doInternship,
  dropOut,
  getTutor,
  goToProm,
  hangOut,
  joinClub,
  joinGreek,
  quitClub,
  runForPresident,
  schoolTick,
  skipClass,
  studyAbroad,
  takeGed,
  takeSat,
} from './school'
import { depositManaged, firePro, hirePro, leaveSeat, newManagedAccount, seekSeat, setManaged, withdrawManaged, hireManager } from './team'
import { borrowMargin, buyBond, buyOption, coverShort, repayMargin, sellBond, shortStock, type Moneyness } from './securities'
import { buyStock, newStockMarket, sellStock } from './stocks'
import type {
  Will,
  Snapshot,
  OfficeId,
  OfficeGrade,
  LocationId,
  Zoning,
  OfficeKind,
  Party,
  StaffRole,
  AdvisorStrategy,
  AmenityId,
  BondKind,
  ProRole,
  ProTier,
  BusinessStructure,
  BusinessType,
  ExecRole,
  GameState,
  Gender,
  GradProgram,
  Club,
  CollegeTier,
  Outcome,
  ProjectId,
  Relative,
  RentLevel,
  StatKey,
  Stats,
  SecurityTier,
} from './types'
import { addLog, aOrAn, clamp, createPerson, datingDefault, fmtMoney } from './util'

export { mortality }

const STAT_KEYS: StatKey[] = ['health', 'happiness', 'smarts', 'looks']
const START_YEAR = 2026

export interface NewLifeOptions {
  firstName?: string
  lastName?: string
  gender?: Gender
  /** Who the character dates: 'male', 'female' or 'any'. Defaults to the opposite gender. */
  dates?: 'male' | 'female' | 'any'
  seed?: number
  /** Start with sandbox cheats on. */
  sandbox?: boolean
  /** City id to be born in; random if left out. */
  city?: string
}

export function newGame(opts: NewLifeOptions = {}): GameState {
  const seed = opts.seed ?? randomSeed()
  const rng = new Rng(seed)
  const gender = opts.gender ?? rng.pick<Gender>(['male', 'female'])
  const lastName = opts.lastName?.trim() || randomLastName(rng)
  const firstName = opts.firstName?.trim() || randomFirstName(rng, gender)

  // Parents are usually within a few years of each other.
  const momAge = rng.int(20, 40)
  const parent = (relation: 'mother' | 'father'): Relative => {
    const g: Gender = relation === 'mother' ? 'female' : 'male'
    return {
      id: relation,
      firstName: randomFirstName(rng, g),
      lastName,
      gender: g,
      age: relation === 'mother' ? momAge : Math.max(19, momAge + rng.int(-3, 7)),
      alive: true,
      relation,
      closeness: rng.int(55, 95),
    }
  }

  const stats = Object.fromEntries(STAT_KEYS.map((k) => [k, rng.int(25, 95)])) as Stats

  const state: GameState = {
    version: 10,
    rngState: 0,
    character: { id: 'player', firstName, lastName, gender, age: 0, alive: true, birthYear: START_YEAR },
    stats,
    money: 0,
    family: [parent('mother'), parent('father')],
    flags: { dates: opts.dates ?? datingDefault(gender) },
    log: [],
    scheduled: [],
    pending: [],
    seen: {},
    actionsThisYear: [],
    education: { stage: null, grades: stats.smarts, yearsInStage: 0, degrees: [] },
    job: null,
    pension: 0,
    home: { kind: 'parents' },
    properties: [],
    businesses: [],
    stocks: newStockMarket(),
    pros: {},
    managed: newManagedAccount(),
    boardSeats: [],
    lifestyle: newLifestyle(),
    renown: newRenown(),
    foundation: null,
    named: [],
    offshore: { balance: 0, routing: false },
    trust: false,
    politics: newPolitics(),
    angel: newAngel(),
    worldSeed: mixSeed(seed, 0x3017d),
    past: [],
    rewinds: 0,
    sandbox: opts.sandbox ? newSandbox() : null,
    will: null,
    legacy: newLegacy(),
    market: { listings: [], index: 100, change: 0 },
    loans: [],
    lastYear: { income: 0, expenses: 0 },
    nextId: 0,
    dead: false,
  }
  // Where you're born comes from its own roll, so it doesn't change the rest of the life.
  const birthplace = opts.city && CITIES[opts.city] ? opts.city : randomBirthplace(new Rng(mixSeed(seed, 4242)))
  state.place = newResidence(birthplace)
  const [mother, father] = state.family
  // Older brothers and sisters, if any.
  const siblings = rng.weighted([
    { item: 0, weight: 4 },
    { item: 1, weight: 4 },
    { item: 2, weight: 2 },
  ])!
  for (let i = 0; i < siblings; i++) {
    const age = rng.int(1, Math.max(1, Math.min(mother.age, father.age) - 19))
    const sib = createPerson(state, rng, 'sibling', { age, lastName, closeness: rng.int(40, 85) })
    sib.since = undefined
  }

  log(state, `You were born ${aOrAn(gender === 'male' ? 'boy' : 'girl')} named ${firstName} ${lastName} in ${longName(CITIES[birthplace])}.`, 'neutral')
  log(state, `Your parents are ${mother.firstName} (${mother.age}) and ${father.firstName} (${father.age}).`, 'neutral')
  const sibs = state.family.filter((r) => r.relation === 'sibling')
  if (sibs.length) {
    log(state, `You have ${sibs.length === 1 ? 'an older sibling' : 'older siblings'}: ${sibs.map((x) => `${x.firstName} (${x.age})`).join(' and ')}.`, 'neutral')
  }
  state.rngState = rng.state
  ensureWorld(state)
  return state
}

const log = addLog

function applyOutcome(s: GameState, o: Outcome, rng: Rng) {
  if (o.text) log(s, o.text, o.tone ?? 'neutral')
  if (o.stats) {
    for (const k of STAT_KEYS) {
      const d = o.stats[k]
      if (d) s.stats[k] = clamp(s.stats[k] + d)
    }
  }
  if (o.money) s.money += o.money
  if (o.capitalGain && o.capitalGain > 0) {
    const tax = capitalGainsTax(s, o.capitalGain)
    if (tax) {
      s.money -= tax
      recordTax(s, tax)
      log(s, `You owe ${fmtMoney(tax)} in capital gains tax on the sale.`, 'neutral')
    }
  }
  if (o.flags) Object.assign(s.flags, o.flags)
  if (o.grades && s.education.stage) s.education.grades = clamp(s.education.grades + o.grades)
  if (o.performance && s.job) s.job.performance = clamp(s.job.performance + o.performance)
  for (const r of s.family) {
    if (!r.alive) continue
    const d = (o.closeness?.[r.relation] ?? 0) + (o.closenessById?.[r.id] ?? 0)
    if (d) r.closeness = clamp(r.closeness + d)
  }
  for (const sch of o.schedule ?? []) {
    const years = Array.isArray(sch.inYears) ? rng.int(sch.inYears[0], sch.inYears[1]) : sch.inYears
    s.scheduled.push({ eventId: sch.eventId, atAge: s.character.age + Math.max(1, years) })
  }
  if (o.addPerson) {
    const p =
      o.addPerson === 'partner' && !s.family.some((r) => r.alive && (r.relation === 'partner' || r.relation === 'spouse'))
        ? createPerson(s, rng, 'partner', { gender: rng.pick(datingPool(s)), age: Math.max(13, s.character.age + rng.int(-1, 1)) })
        : o.addPerson === 'friend'
          ? createPerson(s, rng, 'friend', { age: Math.max(5, s.character.age + rng.int(-2, 2)) })
          : null
    if (p) log(s, p.relation === 'partner' ? `You're now dating ${p.firstName}.` : `${p.firstName} is now your friend.`, 'good')
  }
  o.apply?.(s)
  if (o.death) die(s, o.death)
  if (o.next && !s.dead) {
    const e = EVENTS_BY_ID[o.next]
    if (e) trigger(s, e, rng, true)
  }
}

function die(s: GameState, cause: string) {
  if (s.dead) return
  if (s.sandbox?.immortal) {
    log(s, `[Sandbox] You should have died of ${cause}, but you're immortal.`, 'good')
    s.stats.health = Math.max(s.stats.health, 25)
    return
  }
  // A company you were hired to run goes back to its shareholders; your stake goes to your estate.
  if (s.job?.businessId) leaveCeo(s, `${s.job.employer?.name ?? 'Your company'} named a new CEO.`)
  s.dead = true
  s.character.alive = false
  s.causeOfDeath = cause
  s.pending = []
  log(s, `You died of ${cause} at age ${s.character.age}.`, 'bad')
  const plan = planEstate(s)
  if (plan.gross > 0) {
    const heirs = plan.heirs.reduce((sum, h) => sum + Math.max(0, h.total), 0)
    s.estate = { gross: plan.gross, tax: plan.tax, heirs, charity: plan.charity }
    if (plan.tax)
      log(s, `Your estate of ${fmtMoney(plan.gross)} paid ${fmtMoney(plan.tax)} in estate tax${s.trust ? ', cut down by your family trust' : ''}. Your heirs received ${fmtMoney(heirs)}.`, 'neutral')
    if (!willHeirs(s).length) log(s, 'You left no family behind, so your fortune went to the state.', 'neutral')
    if (s.foundation) log(s, `${s.foundation.name} lives on with ${fmtMoney(s.foundation.endowment)}.`, 'good')
  }
}

function eligible(s: GameState, e: GameEvent): boolean {
  const age = s.character.age
  if (e.scheduledOnly) return false
  if (e.minAge !== undefined && age < e.minAge) return false
  if (e.maxAge !== undefined && age > e.maxAge) return false
  const last = s.seen[e.id]
  if (last !== undefined) {
    if (e.once) return false
    if (e.cooldown !== undefined && age - last < e.cooldown) return false
  }
  if (e.when && !e.when(s)) return false
  return true
}

/**
 * Runs an event: automatic events resolve now, choice events wait for the player.
 * Follow-up events (`next`) go to the front of the queue so a multi-step decision stays together.
 */
function trigger(s: GameState, e: GameEvent, rng: Rng, first = false) {
  s.seen[e.id] = s.character.age
  const focus = e.focus?.(s, rng)
  if (focus) s.flags.focus = focus
  else delete s.flags.focus
  if (e.choices?.length) {
    const p = { eventId: e.id, text: e.text(s), ...(focus ? { focus } : {}) }
    if (first) s.pending.unshift(p)
    else s.pending.push(p)
  } else if (e.resolve) {
    applyOutcome(s, e.resolve(s, rng), rng)
  }
}

function naturalDrift(s: GameState, rng: Rng) {
  // Vampires don't age.
  if (s.vampire) return
  const age = s.character.age
  // Bodies heal over time, faster when young.
  // A hands-off life should still reach its 70s; taking care of yourself is what gets you to 90.
  if (s.stats.health < 80) s.stats.health = clamp(s.stats.health + (age < 30 ? rng.int(1, 4) : age < 60 ? rng.int(1, 3) : age < 80 ? rng.int(0, 2) : rng.int(0, 1)))
  if (age >= 55) s.stats.health = clamp(s.stats.health - rng.int(0, Math.ceil((age - 50) / 10)))
  if (age >= 35) s.stats.looks = clamp(s.stats.looks - rng.int(0, 2))
  if (age <= 18) s.stats.smarts = clamp(s.stats.smarts + rng.int(0, 2))
}

export function canAgeUp(s: GameState): boolean {
  return !s.dead && s.pending.length === 0
}

/** How many years back Age Down can go. */
export const MAX_REWIND = 10

/** Game states are never changed in place, so a snapshot can share the previous state's objects. */
function snapshot(s: GameState): Snapshot {
  const rest: Partial<GameState> = { ...s }
  delete rest.past
  delete rest.log
  return { ...(rest as Omit<GameState, 'past' | 'log'>), logLength: s.log.length }
}

/** A working copy. Past years never change, so they're shared rather than copied. */
function clone(prev: GameState): GameState {
  const { past, stocks, sportsWorld, f1World, ...rest } = prev
  // Stocks are the biggest part of the state and flat, so they're copied by hand, which is much faster.
  const { stocks: list, ...market } = stocks
  // The sports world and the F1 world only change once a year and copy themselves then (see sportsWorldTick, f1Season).
  return { ...structuredClone(rest), stocks: { ...structuredClone(market), stocks: list.map((st) => ({ ...st, history: st.history.slice() })) }, past, sportsWorld, f1World }
}

export const canAgeDown = (s: GameState) => s.past.length > 0

/**
 * Goes back to how things stood a year ago. The world (markets, elections, deals on offer)
 * replays the same, but your own luck is rerolled, so the year can turn out differently.
 */
export function ageDown(prev: GameState): GameState {
  const snap = prev.past[prev.past.length - 1]
  if (!snap) return prev
  const { logLength, ...rest } = structuredClone(snap)
  const rewinds = prev.rewinds + 1
  // Sandbox settings are yours, not the year's, so they stay as they are.
  const sandbox = structuredClone(prev.sandbox ?? null)
  const back = { ...rest, sandbox, log: prev.log.slice(0, logLength), past: prev.past.slice(0, -1), rewinds, rngState: mixSeed(rest.rngState, rewinds) }
  syncProducts(back)
  return back
}

export function ageUp(prev: GameState): GameState {
  if (!canAgeUp(prev)) return prev
  const s = clone(prev)
  s.past = [...prev.past, snapshot(prev)].slice(-MAX_REWIND)
  const rng = new Rng(s.rngState)

  s.character.age += 1
  s.actionsThisYear = []
  s.lastYear = { income: 0, expenses: 0 }
  const healthBefore = s.stats.health

  relationshipTick(s, rng)
  kidCollegeTick(s, rng)
  familyTick(s, rng)
  heirsTick(s)
  corpTick(s)
  npcTick(s, rng)
  licensesTick(s)
  forgetStrangers(s)
  // The business cycle moves first, so jobs, homes, loans and companies all feel this year's economy.
  economyTick(s, takeForcedPhase(s))
  naturalDrift(s, rng)
  healthTick(s, rng)
  petsTick(s, rng)
  hobbiesTick(s)
  schoolTick(s, rng)
  careerTick(s, rng)
  workTick(s, rng)
  militaryTick(s, rng)
  socialTick(s, rng)
  financeTick(s, rng)
  noteMarkets(s)
  networkTick(s, rng, netWorth(s))
  calendarTick(s, netWorth(s))
  syncExecContacts(s)
  favorsTick(s, rng)
  chiefTick(s)
  worldTick(s, rng)
  fleetTick(s, rng)
  sandboxYear(s)
  const wasJailed = typeof s.flags.prison_until === 'number'
  prisonTick(s)
  if (wasJailed && s.flags.prison_until === undefined) onRelease(s)
  prisonLifeTick(s, rng)
  placeTick(s)
  abroadTick(s)
  if (s.character.age >= 16) refreshMarket(s, worldRng(s, WORLD.listings))
  s.market.deals = advisorDeals(s, worldRng(s, WORLD.listings + 100))
  if (s.character.age >= 18) refreshDeals(s, worldRng(s, WORLD.deals))
  if (s.character.age >= 14) refreshBlackMarket(s)

  // Consequences of earlier choices come due first.
  const due = s.scheduled.filter((x) => x.atAge <= s.character.age)
  s.scheduled = s.scheduled.filter((x) => x.atAge > s.character.age)
  for (const d of due) {
    const e = EVENTS_BY_ID[d.eventId]
    if (e && !s.dead && !(e.checkWhen && e.when && !e.when(s))) trigger(s, e, rng)
  }
  // Events you lined up in the sandbox.
  const queued = s.sandbox?.queued ?? []
  if (s.sandbox) s.sandbox.queued = []
  for (const id of queued) {
    const e = EVENTS_BY_ID[id]
    if (e && !s.dead && !tryTrigger(s, e, rng)) log(s, `[Sandbox] "${eventLabel(id)}" couldn't happen in this life right now.`, 'neutral')
  }

  // Then 0-2 random events. Not much happens in a cell.
  const count =
    inPrison(s) || s.sandbox?.noRandomEvents
      ? 0
      : rng.weighted([
          { item: 0, weight: 1 },
          { item: 1, weight: 4 },
          { item: 2, weight: 3 },
        ])!
  for (let i = 0; i < count && !s.dead; i++) {
    const pool = EVENTS.filter((e) => eligible(s, e)).map((e) => ({ item: e, weight: e.weight ?? 1 }))
    const e = rng.weighted(pool)
    if (e) trigger(s, e, rng)
  }

  const fatal = s.dead ? null : deadlyCondition(s, rng)
  if (fatal) die(s, fatal)
  if (!s.dead && s.stats.health <= 0) {
    die(s, s.vampire ? 'wounds even a vampire could not survive' : s.character.age >= 70 ? 'old age' : 'poor health')
  } else if (!s.dead && !s.vampire && rng.chance(mortality(s.character.age, s.stats.health))) {
    die(s, s.character.age >= 70 ? 'old age' : rng.pick(['a sudden illness', 'an accident', 'heart failure']))
  }

  holdStats(s)
  healthWarning(s, healthBefore)
  if (prev.character.age >= 5) s.recap = buildRecap(prev.yearStart ?? markYear(prev), s)
  s.yearStart = markYear(s)
  s.rngState = rng.state
  return s
}

/** A popup when health falls fast, so a slow slide toward death doesn't go unnoticed. */
function healthWarning(s: GameState, before: number) {
  if (s.dead || s.vampire || s.character.age < 18) return
  const h = s.stats.health
  if (before - h < 10 && !(h < 30 && before >= 30)) return
  const found = (s.conditions ?? []).filter((c) => c.found).length
  notify(
    s,
    'Your health is slipping',
    `Your health fell from ${before} to ${h} this year. ${found ? `You have ${found} untreated condition${found > 1 ? 's' : ''}; a doctor can help.` : 'A checkup could find what is wrong.'} The gym, meditation and less overtime help too.`,
    'bad',
    true,
  )
}

export function choose(prev: GameState, choiceIndex: number): GameState {
  const pending = prev.pending[0]
  if (!pending || prev.dead) return prev
  const e = EVENTS_BY_ID[pending.eventId]
  // A choice that's hidden right now falls back to the first one that's shown.
  const picked = e?.choices?.[choiceIndex]
  const choice = picked?.hidden?.(prev) ? e!.choices!.find((c) => !c.hidden?.(prev)) : picked
  if (!choice) return prev
  const s = clone(prev)
  const rng = s.sandbox?.alwaysSucceed && LUCKY_EVENTS.includes(pending.eventId) ? new LuckyRng(s.rngState) : new Rng(s.rngState)
  s.pending.shift()
  if (pending.focus) s.flags.focus = pending.focus
  else delete s.flags.focus
  applyOutcome(s, choice.resolve(s, rng), rng)
  dropStale(s)
  holdStats(s)
  s.rngState = rng.state
  return s
}

/** A choice can make a waiting popup moot, like selling the business a lawsuit was about. Those quietly drop. */
function dropStale(s: GameState) {
  const focus = s.flags.focus
  s.pending = s.pending.filter((p) => {
    const e = EVENTS_BY_ID[p.eventId]
    if (!e?.when || (e.scheduledOnly && !e.checkWhen)) return true
    if (p.focus) s.flags.focus = p.focus
    else delete s.flags.focus
    return e.when(s)
  })
  if (focus === undefined) delete s.flags.focus
  else s.flags.focus = focus
}

// ---------- Player actions ----------

export type Action =
  | { type: 'activity'; id: string }
  | { type: 'apply_university'; tier?: CollegeTier }
  | { type: 'join_club'; club: Club }
  | { type: 'quit_club'; club: Club }
  | { type: 'treat'; conditionId: string; tier: DoctorTier }
  | { type: 'checkup' }
  | { type: 'therapy' }
  | { type: 'skip_class' }
  | { type: 'cheat_test' }
  | { type: 'tutor' }
  | { type: 'hang_out' }
  | { type: 'run_president' }
  | { type: 'prom' }
  | { type: 'sat' }
  | { type: 'internship' }
  | { type: 'greek' }
  | { type: 'study_abroad' }
  | { type: 'private_school' }
  | { type: 'sb_lessons'; craft: Craft }
  | { type: 'sb_practice'; craft: Craft }
  | { type: 'sb_genre'; genre: Genre }
  | { type: 'sb_agent'; craft: Craft; tier: AgentTier | null }
  | { type: 'sb_label' }
  | { type: 'sb_leave_label' }
  | { type: 'sb_release'; kind: Release }
  | { type: 'sb_tour'; venue: Venue }
  | { type: 'sb_audition'; role: Role }
  | { type: 'sb_quit'; craft: Craft }
  | { type: 'try_out'; sport: AthSport }
  | { type: 'train_sport' }
  | { type: 'enter_draft' }
  | { type: 'walk_on' }
  | { type: 'turn_pro' }
  | { type: 'free_agency' }
  | { type: 'retire_sport' }
  | { type: 'gamble'; game: TableGame; bet: number }
  | { type: 'build_casino'; kind: CasinoKind; cityId: string; name: string }
  | { type: 'casino_settings'; casinoId: string; settings: { edge?: HouseEdge; whales?: boolean; show?: ShowAct } }
  | { type: 'renovate_casino'; casinoId: string }
  | { type: 'skim_casino'; casinoId: string }
  | { type: 'sell_casino'; casinoId: string }
  | { type: 'apply_grad'; program: GradProgram }
  | { type: 'drop_out' }
  | { type: 'ged' }
  | { type: 'apply_job'; careerId: string; employer?: number }
  | { type: 'quit_job' }
  | { type: 'work_hard' }
  | { type: 'slack_off' }
  | { type: 'promotion' }
  | { type: 'retire' }
  | { type: 'rent_place'; listingId: string }
  | { type: 'buy_property'; listingId: string; financing: 'cash' | 'loan' }
  | { type: 'sell_property'; propertyId: string }
  | { type: 'move_in'; propertyId: string }
  | { type: 'vacation_home'; propertyId: string; on: boolean }
  | { type: 'main_home'; propertyId: string }
  | { type: 'move_to_parents' }
  | { type: 'rent_out'; propertyId: string }
  | { type: 'stop_renting'; propertyId: string }
  | { type: 'set_rent'; propertyId: string; level: RentLevel }
  | { type: 'renovate'; propertyId: string }
  | { type: 'add_amenity'; propertyId: string; amenity: AmenityId }
  | { type: 'borrow'; propertyId: string }
  | { type: 'develop'; propertyId: string; project: ProjectId; financing: DevFinancing }
  | { type: 'pre_lease'; propertyId: string; project: ProjectId }
  | { type: 'split_land'; propertyId: string }
  | { type: 'request_land'; cityId: string; location: LocationId; acres: number; zoning: Zoning }
  | { type: 'rush_build'; propertyId: string }
  | { type: 'buy_out_partner'; propertyId: string }
  | { type: 'start_business'; bizType: BusinessType; structure: BusinessStructure; name: string; partnerId?: string; franchise?: boolean }
  | { type: 'biz_settings'; businessId: string; settings: BusinessSettings }
  | { type: 'biz_invest'; businessId: string; amount: number }
  | { type: 'biz_profits'; businessId: string }
  | { type: 'biz_expand'; businessId: string; count?: number; region?: string }
  | { type: 'hq_lease'; businessId: string; cityId: string; grade: OfficeGrade; sqft: number; term: number }
  | { type: 'hq_own'; businessId: string; propertyId: string; suites: number }
  | { type: 'llc_form'; propertyId: string }
  | { type: 'sky_propose'; propertyId: string; tier: SkyTier; mix: SkyMix; penthouse: number; ownName: boolean; plaza: boolean; forBusiness?: string; asOffice?: boolean }
  | ({ type: 'build_campus' } & CampusPlan)
  | { type: 'sky_reapply'; propertyId: string }
  | { type: 'sky_abandon'; propertyId: string }
  | { type: 'sky_break'; propertyId: string; financing: SkyFinancing }
  | { type: 'sky_sign'; propertyId: string; index: number }
  | { type: 'sky_haggle'; propertyId: string; index: number; ask: SkyAsk }
  | { type: 'sky_pledge'; propertyId: string; businessId: string; floors: number }
  | { type: 'sky_rush'; propertyId: string }
  | { type: 'llc_form_all' }
  | { type: 'llc_sell_stake'; propertyId: string; share: number }
  | { type: 'biz_pitch'; businessId: string }
  | { type: 'biz_sell'; businessId: string }
  | { type: 'biz_close'; businessId: string }
  | { type: 'biz_buyout'; businessId: string; holder: number }
  | { type: 'biz_heir'; businessId: string; personId: string | null }
  | { type: 'biz_hire'; businessId: string; role: ExecRole }
  | { type: 'biz_fire'; businessId: string; role: ExecRole }
  | { type: 'biz_ipo'; businessId: string; pricing?: IpoPricing }
  | { type: 'biz_trade'; businessId: string; slice: number }
  | { type: 'biz_collateral'; businessId: string; propertyId: string }
  | { type: 'biz_skim'; businessId: string }
  | { type: 'biz_restate'; businessId: string }
  | { type: 'pe_raise'; businessId: string }
  | { type: 'pe_buy'; businessId: string; index: number; leverage: Leverage }
  | { type: 'pe_sell'; businessId: string; dealId: string }
  | { type: 'pe_recap'; businessId: string; dealId: string }
  | { type: 'pe_plan'; businessId: string; dealId: string; plan: DealPlan }
  | { type: 'lp_commit'; index: number; amount: number }
  | { type: 'pe_ipo'; businessId: string; dealId: string }
  | { type: 'hf'; businessId: string; hf: HfOp }
  | { type: 'biz_lever'; businessId: string; value: string }
  | { type: 'drug_price'; businessId: string; drug: string; price: import('./industry').DrugPrice }
  | { type: 'firm_network'; businessId: string; accept: boolean }
  | { type: 'firm_admit'; businessId: string; index: number; salaried: boolean }
  | { type: 'firm_equity'; businessId: string; holder: number }
  | { type: 'firm_merge'; businessId: string; accept: boolean }
  | { type: 'firm_retain'; businessId: string; retain: number }
  | { type: 'take_over'; ticker: string }
  | { type: 'loan_shark'; amount: number }
  | { type: 'buy_bond'; kind: BondKind; dollars: number }
  | { type: 'sell_bond'; bondId: string }
  | { type: 'short_stock'; ticker: string; dollars: number }
  | { type: 'cover_short'; ticker: string }
  | { type: 'margin_borrow'; amount: number }
  | { type: 'margin_repay' }
  | { type: 'hire_pro'; role: ProRole; tier: ProTier; firm?: string }
  | { type: 'fire_pro'; role: ProRole }
  | { type: 'managed_deposit'; amount: number }
  | { type: 'managed_withdraw'; amount: number | 'all' }
  | { type: 'managed_set'; settings: { strategy?: AdvisorStrategy; sweep?: boolean; keep?: number; altShare?: number; harvest?: boolean } }
  | { type: 'wm_hire'; firm: string }
  | { type: 'seek_seat'; ticker: string }
  | { type: 'leave_seat'; ticker: string }
  | { type: 'buy_option'; ticker: string; kind: 'call' | 'put'; moneyness: Moneyness; dollars: number }
  | { type: 'buy_luxury'; kind: string; finance?: boolean }
  | { type: 'order_direct'; kind: string }
  | { type: 'cancel_order'; orderId: string }
  | { type: 'buy_preowned'; listingId: string }
  | { type: 'buy_island'; listingId: string }
  | { type: 'build_island'; islandId: string; build: IslandBuild }
  | { type: 'sell_island'; islandId: string }
  | { type: 'visit_island'; islandId: string }
  | ({ type: 'build_golf' } & GolfBuild)
  | { type: 'renovate_golf'; courseId: string }
  | { type: 'sell_golf'; courseId: string }
  | { type: 'play_golf'; courseId?: string }
  | { type: 'golf_upgrade'; courseId: string; upgrade: GolfUpgrade }
  | { type: 'golf_staff'; courseId: string; role: 'pro' | 'superintendent'; level: StaffLevel }
  | { type: 'golf_pricing'; courseId: string; pricing: GolfPricing }
  | { type: 'golf_event'; courseId: string; event: GolfEvent }
  | { type: 'golf_applicant'; courseId: string; index: number; yes: boolean }
  | { type: 'golf_play_with'; courseId: string; index: number; personKey: string }
  | { type: 'golf_sell_group' }
  | { type: 'hold_form'; kind: HoldKind; name: string }
  | { type: 'hold_rename'; kind: HoldKind; name: string }
  | RenameAction
  | { type: 'hold_move'; kind: HoldKind; id?: string }
  | { type: 'hold_out'; kind: HoldKind; id: string }
  | { type: 'mgmt_start' }
  | { type: 'mgmt_close' }
  | { type: 'island_search'; region: RegionId; size: IslandSize; budget: number }
  | { type: 'angel_diligence'; dealId: string; level: DiligenceLevel }
  | { type: 'buy_art'; lotId: string }
  | { type: 'sell_luxury'; itemId: string }
  | { type: 'drink_wine'; itemId: string }
  | { type: 'hire_staff'; role: StaffRole }
  | { type: 'hire_chief'; tier: ChiefTier }
  | { type: 'cos_home'; cityId: string; location: LocationId; target: HomeTarget; premium: number }
  | { type: 'cos_company'; businessType: BusinessType; size: CompanySize; premium: number }
  | { type: 'cos_alloc'; kind: string }
  | { type: 'cos_art'; budget: number }
  | { type: 'cos_hunt'; kind: string }
  | { type: 'cos_accept'; dealId: string }
  | { type: 'cos_haggle'; dealId: string }
  | { type: 'cos_walk'; dealId: string }
  | { type: 'cos_assemble'; propertyId: string; acres: number }
  | { type: 'cos_intro'; circle: Circle; tier: number }
  | { type: 'cos_shakeup'; businessId: string }
  | { type: 'fire_staff'; role: StaffRole }
  | { type: 'set_security'; tier: SecurityTier | null }
  | { type: 'set_office'; office: OfficeId | null }
  | { type: 'office_lease'; location: LocationId; grade: OfficeGrade; sqft: number; term: number; cityId?: string; extra?: boolean }
  | { type: 'office_close'; address: string }
  | { type: 'office_main'; address: string }
  | { type: 'office_own'; propertyId: string; suites: number }
  | { type: 'donate'; cause: Cause; amount: number }
  | { type: 'start_foundation'; amount: number }
  | { type: 'fund_foundation'; amount: number }
  | { type: 'move_offshore'; amount: number }
  | { type: 'bring_home' }
  | { type: 'set_routing'; on: boolean }
  | { type: 'set_trust' }
  | { type: 'write_will'; will: Omit<Will, 'written'> }
  | { type: 'join_org'; org: OrgId }
  | { type: 'leave_org' }
  | { type: 'org_promotion' }
  | { type: 'crime_job'; job: JobId; delegate?: boolean }
  | { type: 'bm_buy'; good: GoodId; lots: number }
  | { type: 'bm_sell'; good: GoodId; lots: number | 'all' }
  | { type: 'bm_hot'; listingId: string }
  | { type: 'launder'; via: LaunderVia }
  | { type: 'bribe_police' }
  | { type: 'hire_crew'; role: CrewRole; count: number }
  | { type: 'fire_crew'; role: CrewRole }
  | { type: 'crew_posture'; posture: Posture }
  | { type: 'set_militia'; tier: MilitiaTier | null }
  | { type: 'militia_mission'; mission: Mission }
  | { type: 'take_turf' }
  | { type: 'pb_borrow'; amount: number }
  | { type: 'pb_repay'; amount: number | 'all' }
  | { type: 'rival_peace'; rivalId: string }
  | { type: 'rival_taunt'; rivalId: string }
  | { type: 'set_charter'; itemId: string; on: boolean }
  | { type: 'set_crew'; itemId: string; level: CrewLevel }
  | { type: 'fleet_trip'; itemId: string; where: string }
  | { type: 'refit'; itemId: string }
  | { type: 'race_car'; itemId: string; mode: RaceMode }
  | { type: 'open_museum'; name: string }
  | { type: 'close_museum' }
  | { type: 'island_festival'; islandId: string }
  | { type: 'sell_plots'; islandId: string }
  | import('./mediaco').MediaCoAction
  | { type: 'buy_outlet'; listingId: string; businessId?: string }
  | { type: 'move_outlet'; outletId: string; businessId: string }
  | { type: 'biz_auditor'; businessId: string; kind: AuditorKind | null }
  | { type: 'in_house'; bizType: BusinessType; on: boolean }
  | DealAction
  | { type: 'sell_outlet'; outletId: string }
  | { type: 'launch_outlet'; kind: OutletKind; name: string; businessId?: string }
  | { type: 'invest_outlet'; outletId: string }
  | { type: 'outlet_slant'; outletId: string; slant: Slant; target?: string }
  | { type: 'social_post'; style: PostStyle }
  | { type: 'circle_attend' }
  | { type: 'circle_rank' }
  | { type: 'circle_perk'; perk: Perk }
  | { type: 'circle_leave'; leak: boolean }
  | { type: 'vampire_feed'; how: Feeding }
  | { type: 'take_thrall' }
  | { type: 'compel'; target: CompelTarget }
  | { type: 'reinvent'; name: string }
  | { type: 'hunt_vampire' }
  | { type: 'council_seat' }
  | { type: 'council_ally'; elderId: string }
  | { type: 'council_territory' }
  | { type: 'council_challenge'; elderId: string }
  | { type: 'move'; cityId: string }
  | { type: 'naturalize' }
  | { type: 'renounce_us' }
  | { type: 'flat_tax'; on: boolean }
  | { type: 'browse_city'; cityId: string }
  | { type: 'buy_team'; teamId: string; stake: number }
  | { type: 'team_approach'; teamId: string; stake: number; control: boolean; premium: number }
  | { type: 'team_haggle'; teamId: string }
  | { type: 'team_owner_meet'; teamId: string }
  | { type: 'sell_team'; teamId: string }
  | { type: 'team_payroll'; teamId: string; payroll: Payroll }
  | { type: 'team_tickets'; teamId: string; tickets: Tickets }
  | { type: 'team_coach'; teamId: string }
  | { type: 'team_star'; teamId: string }
  | { type: 'team_stadium'; teamId: string; plan: StadiumPlan; askCity: boolean }
  | { type: 'join_party'; party: Party | null }
  | { type: 'party_donation'; amount: number }
  | { type: 'set_lobbying'; on: boolean }
  | { type: 'run_for_office'; office: OfficeKind; budget: number }
  | { type: 'resign' }
  | { type: 'angel_invest'; dealId: string; amount: number }
  | { type: 'angel_sell'; stakeId: string }
  | { type: 'buy_stock'; ticker: string; dollars: number }
  | { type: 'sell_stock'; ticker: string; dollars: number | 'all' }
  | { type: 'pay_loan'; loanId: string }
  | { type: 'refinance'; loanId: string }
  | { type: 'find_date' }
  | { type: 'make_friend' }
  | { type: 'interact'; personId: string; kind: Interaction }
  | { type: 'pass_law'; law: LawId }
  | FeedAction
  | CourtAction
  | MilitaryAction
  | FamilyAction
  | AdmAction
  | GradAction
  | EverydayAction
  | HeirAction
  | DynastyAction
  | WealthAction
  | EstateAction
  | CasinoOpsAction
  | NonprofitAction
  | MoonAction
  | ShopAction
  | YouthAction
  | ProAction
  | FrontOfficeAction
  | SponsorAction
  | SaleAction
  | F1Action
  | TourAction
  | GpuAction
  | CampusAction
  | PassionAction
  | GarageAction
  | HoldcoAction
  | VendorAction
  | RegulationAction
  | DcAction
  | DivisionAction
  | FleetAction
  | ProgramAction
  | StadiumAction
  | HiringAction
  | CalendarAction
  | { type: 'favor_reply'; mailId: string; yes: boolean }
  | { type: 'give_gift'; personId: string; gift: GiftChoice }
  | CorpAction
  | GivingAction
  | RetirementAction
  | LicenseAction
  | RomanceAction
  | BondAction
  | StreetAction
  | WorkAction
  | ClassAction
  | TravelAction
  | NetworkAction
  | DrivingAction
  | OpsAction
  | WorldAction
  | VineAction
  | SiteAction
  | CoAction
  | YardAction
  | DistAction

const FEED_TYPES: string[] = ['feed_join', 'feed_delete', 'feed_post', 'feed_gear']
const COURT_TYPES: string[] = ['sue', 'case_lawyer', 'case_settle', 'case_drop']
const MILITARY_TYPES: string[] = ['enlist', 'rotc', 'mil_promotion', 'mil_train', 'mil_leave']
const isHeir = (a: Action): a is HeirAction => HEIR_TYPES.includes(a.type)
const isDynasty = (a: Action): a is DynastyAction => DYNASTY_TYPES.includes(a.type)
const isWealth = (a: Action): a is WealthAction => WEALTH_TYPES.includes(a.type)
const isEstate = (a: Action): a is EstateAction => ESTATE_TYPES.includes(a.type)
const isCasinoOps = (a: Action): a is CasinoOpsAction => CASINO_OPS_TYPES.includes(a.type)
const isNonprofit = (a: Action): a is NonprofitAction => NONPROFIT_TYPES.includes(a.type)
const isMoonAct = (a: Action): a is MoonAction => MOON_ACTIONS.includes(a.type)
const isShopAct = (a: Action): a is ShopAction => SHOP_ACTIONS.includes(a.type)
const isYouth = (a: Action): a is YouthAction => YOUTH_TYPES.includes(a.type)
const isPro = (a: Action): a is ProAction => PRO_TYPES.includes(a.type)
const isFo = (a: Action): a is FrontOfficeAction => FRONT_OFFICE_TYPES.includes(a.type)
const isSponsor = (a: Action): a is SponsorAction => SPONSOR_TYPES.includes(a.type)
const isSale = (a: Action): a is SaleAction => SALE_TYPES.includes(a.type)
const isF1 = (a: Action): a is F1Action => F1_TYPES.includes(a.type)
const isTour = (a: Action): a is TourAction => TOUR_TYPES.includes(a.type)
const isGpu = (a: Action): a is GpuAction => GPU_TYPES.includes(a.type)
const isCampus = (a: Action): a is CampusAction => CAMPUS_TYPES.includes(a.type)
const isPassion = (a: Action): a is PassionAction => PASSION_TYPES.includes(a.type)
const isGarage = (a: Action): a is GarageAction => GARAGE_TYPES.includes(a.type)
const isHoldco = (a: Action): a is HoldcoAction => HOLDCO_TYPES.includes(a.type)
const isVendor = (a: Action): a is VendorAction => VENDOR_TYPES.includes(a.type)
const isDivisionId = (s: GameState, id: string) => !!s.businesses.find((b) => b.id === id)?.parentId
const isDc = (a: Action): a is DcAction => DC_TYPES.includes(a.type)
const isDivision = (a: Action): a is DivisionAction => DIVISION_ACTION_TYPES.includes(a.type)
const isFleet = (a: Action): a is FleetAction => FLEET_ACTION_TYPES.includes(a.type)
const isProgram = (a: Action): a is ProgramAction => PROGRAM_TYPES.includes(a.type)
const isStadium = (a: Action): a is StadiumAction => STADIUM_TYPES.includes(a.type)
const isHiring = (a: Action): a is HiringAction => HIRING_TYPES.includes(a.type)
const isRegulation = (a: Action): a is RegulationAction => REGULATION_TYPES.includes(a.type)
const isCalendar = (a: Action): a is CalendarAction => CALENDAR_TYPES.includes(a.type)
const isCorp = (a: Action): a is CorpAction => CORP_TYPES.includes(a.type)
const isGiving = (a: Action): a is GivingAction => GIVING_TYPES.includes(a.type)
const FAMILY_TYPES: string[] = ['kid_school', 'kid_allowance', 'kid_homework', 'kid_ground', 'kid_college']
const RETIREMENT_TYPES: string[] = ['save_rate', 'retire_withdraw', 'claim_ss', 'retire_home', 'bucket']
const isFeed = (a: Action): a is FeedAction => FEED_TYPES.includes(a.type)
const isCourt = (a: Action): a is CourtAction => COURT_TYPES.includes(a.type)
const isMilitary = (a: Action): a is MilitaryAction => MILITARY_TYPES.includes(a.type)
const isFamily = (a: Action): a is FamilyAction => FAMILY_TYPES.includes(a.type)
const isAdm = (a: Action): a is AdmAction => ADM_TYPES.includes(a.type)
const isGrad = (a: Action): a is GradAction => GRAD_TYPES.includes(a.type)
const isEveryday = (a: Action): a is EverydayAction => EVERYDAY_TYPES.includes(a.type)
const isRetirement = (a: Action): a is RetirementAction => RETIREMENT_TYPES.includes(a.type)
const LICENSE_TYPES: string[] = ['lic_course', 'lic_study', 'lic_exam']
const isLicense = (a: Action): a is LicenseAction => LICENSE_TYPES.includes(a.type)
const ROMANCE_TYPES: string[] = ['set_orientation', 'dating_app']
const isRomance = (a: Action): a is RomanceAction => ROMANCE_TYPES.includes(a.type)
const isBond = (a: Action): a is BondAction => BOND_TYPES.includes(a.type)
const isStreet = (a: Action): a is StreetAction => STREET_TYPES.includes(a.type)
const isWork = (a: Action): a is WorkAction => WORK_TYPES.includes(a.type)
const isClass = (a: Action): a is ClassAction => CLASS_TYPES.includes(a.type)
const isTravel = (a: Action): a is TravelAction => TRAVEL_TYPES.includes(a.type)
const isNetwork = (a: Action): a is NetworkAction => NETWORK_TYPES.includes(a.type)
const isDriving = (a: Action): a is DrivingAction => DRIVING_TYPES.includes(a.type)
const isOps = (a: Action): a is OpsAction => OPS_TYPES.includes(a.type)
const isWorld = (a: Action): a is WorldAction => WORLD_TYPES.includes(a.type)
const isVine = (a: Action): a is VineAction => VINE_TYPES.includes(a.type)
const isSite = (a: Action): a is SiteAction => SITE_TYPES.includes(a.type)
const isCo = (a: Action): a is CoAction => CO_TYPES.includes(a.type)
const isYard = (a: Action): a is YardAction => YARD_TYPES.includes(a.type)
const isDist = (a: Action): a is DistAction => DIST_TYPES.includes(a.type)

/** Actions limited to once per year share a key; null means no yearly limit. */
export function actionKey(a: Action): string | null {
  switch (a.type) {
    case 'activity':
      return a.id
    case 'treat':
      return `treat:${a.conditionId}:${a.tier}`
    case 'checkup':
    case 'therapy':
    case 'skip_class':
    case 'cheat_test':
    case 'tutor':
    case 'hang_out':
    case 'run_president':
    case 'prom':
    case 'sat':
    case 'internship':
    case 'greek':
    case 'study_abroad':
    case 'private_school':
    case 'sb_label':
    case 'sb_tour':
    case 'try_out':
    case 'train_sport':
    case 'enter_draft':
    case 'walk_on':
    case 'turn_pro':
    case 'free_agency':
      return a.type
    case 'give_gift':
      return a.gift.kind === 'store' ? `gift:${a.personId}:${a.gift.id}` : a.gift.kind === 'cash' ? `gift:${a.personId}:cash${a.gift.amount}` : null
    case 'fleet_trip':
      return `fleet_trip:${a.itemId}:${a.where}`
    case 'sb_lessons':
    case 'sb_practice':
      return `${a.type}:${a.craft}`
    case 'sb_release':
      return `release:${a.kind}`
    case 'sb_audition':
      return `audition:${a.role}`
    case 'gamble':
      return a.game === 'poker' ? 'gamble:poker' : null
    case 'renovate_casino':
    case 'skim_casino':
      return `${a.type}:${a.casinoId}`
    case 'team_owner_meet':
      return `team_owner_meet:${a.teamId}`
    case 'apply_job':
      return `apply:${a.careerId}${a.employer !== undefined ? `:${a.employer}` : ''}`
    case 'apply_grad':
      return `apply_grad:${a.program}`
    case 'work_hard':
    case 'slack_off':
      return 'work_effort'
    case 'interact':
      return `${a.kind}:${a.personId}`
    case 'renovate':
    case 'borrow':
    case 'pre_lease':
      return `${a.type}:${a.propertyId}`
    case 'biz_expand':
    case 'biz_pitch':
    case 'biz_profits':
    case 'biz_skim':
      return `${a.type}:${a.businessId}`
    case 'pe_recap':
      return `pe_recap:${a.dealId}`
    case 'biz_hire':
      return `hire:${a.businessId}:${a.role}`
    case 'seek_seat':
      return `seat:${a.ticker}`
    case 'visit_island':
      return `visit:${a.islandId}`
    case 'renovate_golf':
      return `renovate_golf:${a.courseId}`
    case 'golf_event':
      return `golf_event:${a.courseId}:${a.event.startsWith('bid') ? 'bid' : a.event}`
    case 'golf_play_with':
      return `golf_with:${a.personKey}`
    case 'island_search':
      return `island_search:${a.region}:${a.size}`
    case 'play_golf':
    case 'join_org':
    case 'org_promotion':
    case 'bribe_police':
    case 'take_turf':
      return a.type
    case 'crime_job':
      return `crime:${a.job}`
    case 'launder':
      return `launder:${a.via}`
    case 'team_coach':
    case 'team_star':
      return `${a.type}:${a.teamId}`
    case 'race_car':
      return `race:${a.mode}`
    case 'island_festival':
    case 'sell_plots':
      return `${a.type}:${a.islandId}`
    case 'social_post':
    case 'circle_attend':
    case 'circle_rank':
      return a.type
    case 'circle_perk':
      return `perk:${a.perk}`
    case 'vampire_feed':
    case 'compel':
    case 'hunt_vampire':
    case 'council_seat':
    case 'council_territory':
    case 'council_challenge':
    case 'move':
      return a.type
    case 'rival_peace':
    case 'rival_taunt':
      return `rival:${a.rivalId}`
    case 'apply_university':
      return `apply_university:${a.tier ?? 'state'}`
    case 'ged':
    case 'promotion':
    case 'find_date':
    case 'make_friend':
    case 'pass_law':
      return a.type
    default:
      if (isFeed(a)) return feedKey(a)
      if (isCourt(a)) return courtKey(a)
      if (isMilitary(a)) return militaryKey(a)
      if (isFamily(a)) return familyKey(a)
      if (isAdm(a)) return admKey(a)
      if (isGrad(a)) return gradKey(a)
      if (isEveryday(a)) return everydayKey(a)
      if (isHeir(a)) return heirKey(a)
      if (isCasinoOps(a)) return casinoOpsKey(a)
      if (isNonprofit(a)) return nonprofitKey(a)
      if (isYouth(a)) return youthKey(a)
      if (isPro(a)) return proKey(a)
      if (isFo(a)) return frontOfficeKey(a)
      if (isF1(a)) return f1Key(a)
      if (isCorp(a)) return corpKey(a)
      if (isRetirement(a)) return retirementKey(a)
      if (isLicense(a)) return licenseKey(a)
      if (isRomance(a)) return romanceKey(a)
      if (isBond(a)) return bondKey(a)
      if (isStreet(a)) return streetKey(a)
      if (isWork(a)) return workKey(a)
      if (isClass(a)) return classKey(a)
      if (isTravel(a)) return travelKey(a)
      if (isNetwork(a)) return networkKey(a)
      if (isDriving(a)) return drivingKey(a)
      if (isOps(a)) return opsKey(a)
      if (isWorld(a)) return worldKey(a)
      if (isVine(a)) return vineKey(a)
      if (isDist(a)) return distKey(a)
      if (isPassion(a)) return passionKey(a)
      if (isGarage(a)) return garageKey(a)
      if (isRegulation(a)) return regulationKey(a)
      if (isCalendar(a)) return calendarKey(a)
      return null
  }
}

export const usedThisYear = (s: GameState, a: Action) => {
  const key = actionKey(a)
  return !!key && s.actionsThisYear.includes(key)
}

function resolveAction(s: GameState, rng: Rng, a: Action): Outcome | null {
  switch (a.type) {
    case 'activity': {
      const act = ACTIVITIES_BY_ID[a.id]
      if (!act || (act.cost && s.money < act.cost)) return null
      return act.resolve(s, rng)
    }
    case 'apply_university':
      return applyToUniversity(s, rng, a.tier)
    case 'treat':
      return treat(s, rng, a.conditionId, a.tier)
    case 'checkup':
      return checkup(s, rng)
    case 'therapy':
      return therapy(s, rng)
    case 'join_club':
      return joinClub(s, a.club)
    case 'quit_club':
      return quitClub(s, a.club)
    case 'skip_class':
      return skipClass(s, rng)
    case 'cheat_test':
      return cheatOnTest(s, rng)
    case 'tutor':
      return getTutor(s, rng)
    case 'hang_out':
      return hangOut(s, rng)
    case 'run_president':
      return runForPresident(s, rng)
    case 'prom':
      return goToProm(s, rng)
    case 'sat':
      return takeSat(s, rng)
    case 'internship':
      return doInternship(s, rng)
    case 'greek':
      return joinGreek(s, rng)
    case 'study_abroad':
      return studyAbroad(s, rng)
    case 'private_school':
      return askPrivateSchool(s, rng)
    case 'sb_lessons':
      return takeLessons(s, rng, a.craft)
    case 'sb_practice':
      return practice(s, rng, a.craft)
    case 'sb_genre':
      return setGenre(s, a.genre)
    case 'sb_agent':
      return hireAgent(s, a.craft, a.tier)
    case 'sb_label':
      return seekLabel(s, rng)
    case 'sb_leave_label':
      return leaveLabel(s)
    case 'sb_release':
      return release(s, rng, a.kind)
    case 'sb_tour':
      return tour(s, rng, a.venue)
    case 'sb_audition':
      return audition(s, rng, a.role)
    case 'sb_quit':
      return quitShowbiz(s, a.craft)
    case 'try_out':
      return tryOut(s, rng, a.sport)
    case 'train_sport':
      return train(s, rng)
    case 'enter_draft':
      return enterDraft(s, rng)
    case 'walk_on':
      return walkOn(s, rng)
    case 'turn_pro':
      return turnPro(s, rng)
    case 'free_agency':
      return freeAgency(s, rng)
    case 'retire_sport':
      return retireFromSport(s)
    case 'gamble':
      return gamble(s, rng, a.game, a.bet)
    case 'build_casino':
      return asBuild(buildCasino(s, rng, a.kind, a.cityId, a.name), `Building ${a.name || 'a casino'}`, 2)
    case 'casino_settings':
      return setCasino(s, a.casinoId, a.settings)
    case 'renovate_casino':
      return renovateCasino(s, a.casinoId)
    case 'skim_casino':
      return skimCasino(s, a.casinoId)
    case 'sell_casino':
      return sellCasino(s, a.casinoId)
    case 'apply_grad':
      return applyToGradSchool(s, rng, a.program)
    case 'drop_out':
      return dropOut(s)
    case 'ged':
      return takeGed(s, rng)
    case 'apply_job':
      return applyWithInterview(s, rng, a.careerId, a.employer)
    case 'quit_job':
      return quitJob(s)
    case 'work_hard':
      return workHard(s, rng)
    case 'slack_off':
      return slackOff(s, rng)
    case 'promotion':
      return askForPromotion(s, rng)
    case 'retire':
      return retire(s)
    case 'rent_place':
      return rentPlace(s, a.listingId)
    case 'buy_property':
      return buyProperty(s, a.listingId, a.financing)
    case 'sell_property':
      return sellProperty(s, a.propertyId)
    case 'move_in':
      return moveIn(s, a.propertyId)
    case 'vacation_home':
      return setVacationHome(s, a.propertyId, a.on)
    case 'main_home': {
      // Making a home in another city your main home means moving there.
      const p = s.properties.find((x) => x.id === a.propertyId)
      if (!p || p.kind !== 'home' || p.use === 'construction' || p.use === 'residence') return null
      if (!p.city || p.city === residenceOf(s).city) return moveIn(s, a.propertyId)
      return moveTo(s, p.city, netWorth(s), (g) => {
        for (const q of g.properties) if (q.use === 'residence') Object.assign(q, { use: 'vacant', vacation: q.kind === 'home' ? true : undefined })
        const mine = g.properties.find((x) => x.id === a.propertyId)!
        mine.use = 'residence'
        mine.vacation = undefined
        mine.occupied = 0
        g.home = { kind: 'owned', propertyId: mine.id }
        refreshMarket(g, worldRng(g, WORLD.listings))
      })
    }
    case 'move_to_parents':
      return moveToParents(s)
    case 'rent_out':
      return rentOut(s, a.propertyId)
    case 'stop_renting':
      return stopRenting(s, a.propertyId)
    case 'set_rent':
      return setRent(s, a.propertyId, a.level)
    case 'renovate':
      return renovate(s, a.propertyId)
    case 'add_amenity':
      return addAmenity(s, a.propertyId, a.amenity)
    case 'borrow':
      return borrowAgainst(s, a.propertyId)
    case 'develop':
      return develop(s, rng, a.propertyId, a.project, a.financing)
    case 'pre_lease':
      return preLease(s, rng, a.propertyId, a.project)
    case 'split_land':
      return splitLand(s, a.propertyId)
    case 'request_land':
      return requestLand(s, rng, a.cityId, a.location, a.acres, a.zoning)
    case 'rush_build':
      return rushBuild(s, a.propertyId)
    case 'buy_out_partner':
      return buyOutPartner(s, a.propertyId)
    case 'start_business':
      return startBusiness(s, rng, a.bizType, a.structure, a.name, a.partnerId, a.franchise)
    case 'biz_settings': {
      const base = changeSettings(s, a.businessId, a.settings)
      const move = base && staffingMove(s, a.businessId, a.settings.staffing)
      if (move === null) return null
      return move && base ? { ...move, apply: (g) => (move.apply?.(g), base.apply?.(g)) } : base
    }
    case 'biz_invest':
      // Money moves between a division and you only through its parent.
      return isDivisionId(s, a.businessId) ? null : investIn(s, a.businessId, a.amount)
    case 'biz_profits':
      return isDivisionId(s, a.businessId) ? null : takeProfits(s, a.businessId)
    case 'biz_expand':
      return expand(s, a.businessId, a.count, a.region)
    case 'biz_pitch':
      return isDivisionId(s, a.businessId) ? null : pitchInvestors(s, rng, a.businessId)
    case 'biz_sell':
      return sellBusiness(s, a.businessId, 0.8)
    case 'biz_close':
      return closeBusiness(s, a.businessId)
    case 'biz_buyout':
      return buyOut(s, a.businessId, a.holder)
    case 'biz_heir':
      return setHeir(s, a.businessId, a.personId)
    case 'biz_hire':
      return hireExec(s, rng, a.businessId, a.role)
    case 'biz_fire':
      return fireExec(s, a.businessId, a.role)
    case 'biz_ipo':
      return goPublic(s, rng, a.businessId, a.pricing)
    case 'biz_trade':
      return tradeOwnShares(s, a.businessId, a.slice)
    case 'biz_collateral':
      return collateralLoan(s, a.businessId, a.propertyId)
    case 'biz_skim':
      return skim(s, a.businessId)
    case 'biz_restate':
      return comeClean(s, a.businessId)
    case 'pe_raise': {
      const b = s.businesses.find((x) => x.id === a.businessId)
      return b ? raiseFund(s, rng, a.businessId, runSkill(s, b)) : null
    }
    case 'pe_buy':
      return buyCompany(s, a.businessId, a.index, a.leverage)
    case 'pe_sell':
      return sellCompany(s, a.businessId, a.dealId)
    case 'pe_recap':
      return recap(s, a.businessId, a.dealId)
    case 'pe_plan':
      return setPlan(s, a.businessId, a.dealId, a.plan)
    case 'lp_commit':
      return commitToFund(s, a.index, a.amount, netWorth(s))
    case 'pe_ipo':
      return ipoCompany(s, a.businessId, a.dealId)
    case 'biz_lever':
      return setLever(s, a.businessId, a.value)
    case 'drug_price':
      return setDrugPrice(s, a.businessId, a.drug, a.price)
    case 'hf': {
      const b = s.businesses.find((x) => x.id === a.businessId)
      return b && b.type === 'hedge_fund' ? hedgeAction(s, rng, b, a.hf) : null
    }
    case 'firm_network':
      return answerNetwork(s, a.businessId, a.accept)
    case 'firm_admit':
      return admitPartner(s, a.businessId, a.index, a.salaried)
    case 'firm_equity':
      return makeEquity(s, a.businessId, a.holder)
    case 'firm_merge':
      return a.accept ? acceptMerger(s, a.businessId) : declineMerger(s, a.businessId)
    case 'firm_retain':
      return setRetain(s, a.businessId, a.retain)
    case 'take_over':
      return takeOver(s, a.ticker)
    case 'loan_shark':
      return loanShark(s, a.amount)
    case 'buy_bond':
      return buyBond(s, a.kind, a.dollars)
    case 'sell_bond':
      return sellBond(s, a.bondId)
    case 'short_stock':
      return shortStock(s, a.ticker, a.dollars)
    case 'cover_short':
      return coverShort(s, a.ticker)
    case 'margin_borrow':
      return borrowMargin(s, a.amount)
    case 'margin_repay':
      return repayMargin(s)
    case 'hire_pro':
      return hirePro(s, rng, a.role, a.tier, a.firm)
    case 'fire_pro':
      return firePro(s, a.role)
    case 'managed_deposit':
      return depositManaged(s, a.amount)
    case 'managed_withdraw':
      return withdrawManaged(s, a.amount)
    case 'managed_set':
      return setManaged(s, a.settings)
    case 'wm_hire':
      return hireManager(s, rng, a.firm)
    case 'seek_seat':
      return seekSeat(s, rng, a.ticker)
    case 'leave_seat':
      return leaveSeat(s, a.ticker)
    case 'buy_option':
      return buyOption(s, a.ticker, a.kind, a.moneyness, a.dollars)
    case 'buy_luxury':
      return buyLuxury(s, a.kind, a.finance)
    case 'order_direct':
      return orderDirect(s, a.kind)
    case 'cancel_order':
      return cancelOrder(s, a.orderId)
    case 'buy_preowned':
      return buyPreowned(s, a.listingId)
    case 'buy_island':
      return buyIsland(s, a.listingId)
    case 'build_island':
      return asBuild(buildOnIsland(s, a.islandId, a.build), 'Island construction', 2)
    case 'sell_island':
      return sellIsland(s, a.islandId)
    case 'visit_island':
      return visitIsland(s, a.islandId)
    case 'build_golf':
      return buildGolf(s, rng, a)
    case 'golf_upgrade':
      return buildUpgrade(s, a.courseId, a.upgrade)
    case 'golf_staff':
      return setStaff(s, a.courseId, a.role, a.level)
    case 'golf_pricing':
      return setPricing(s, a.courseId, a.pricing)
    case 'golf_event':
      return runEvent(s, rng, a.courseId, a.event)
    case 'golf_applicant':
      return answerApplicant(s, rng, a.courseId, a.index, a.yes)
    case 'golf_play_with':
      return playWith(s, rng, a.courseId, a.index)
    case 'golf_sell_group':
      return sellGroup(s)
    case 'hold_form':
      return formHolding(s, a.kind, a.name)
    case 'rename':
      return rename(s, a)
    case 'hold_rename':
      return renameHolding(s, a.kind, a.name)
    case 'hold_move':
      return moveUnder(s, a.kind, a.id)
    case 'hold_out':
      return moveOut(s, a.kind, a.id)
    case 'mgmt_start':
      return startManagement(s)
    case 'mgmt_close':
      return closeManagement(s)
    case 'island_search':
      return searchIslands(s, rng, a.region, a.size, a.budget)
    case 'renovate_golf':
      return renovateGolf(s, a.courseId)
    case 'sell_golf':
      return sellGolf(s, a.courseId)
    case 'play_golf':
      return playGolf(s, rng, a.courseId)
    case 'angel_diligence':
      return runDiligence(s, a.dealId, a.level)
    case 'buy_art':
      return buyArt(s, a.lotId)
    case 'sell_luxury':
      return sellLuxury(s, rng, a.itemId)
    case 'drink_wine':
      return drinkWine(s, a.itemId)
    case 'give_gift':
      return giveGift(s, a.personId, a.gift)
    case 'favor_reply':
      return replyFavor(s, rng, a.mailId, a.yes)
    case 'hire_staff':
      return a.role === 'chief_of_staff' ? hireChief(s, rng, 'standard') : hireStaff(s, rng, a.role)
    case 'hire_chief':
      return hireChief(s, rng, a.tier)
    case 'cos_home':
      return findHome(s, rng, a.cityId, a.location, a.target, a.premium, standingOf(s, netWorth(s)))
    case 'cos_company':
      return approachCompany(s, rng, a.businessType, a.size, a.premium, standingOf(s, netWorth(s)))
    case 'cos_alloc':
      return chaseAllocation(s, rng, a.kind, netWorth(s))
    case 'cos_hunt':
      return huntItem(s, rng, a.kind)
    case 'cos_art':
      return findArt(s, rng, a.budget)
    case 'cos_accept':
      return acceptDeal(s, a.dealId)
    case 'cos_haggle':
      return haggleDeal(s, rng, a.dealId)
    case 'cos_walk':
      return walkAway(s, a.dealId)
    case 'cos_assemble':
      return assembleLand(s, rng, a.propertyId, a.acres)
    case 'cos_intro':
      return arrangeIntro(s, rng, a.circle, a.tier, standingOf(s, netWorth(s)))
    case 'cos_shakeup':
      return shakeup(s, rng, a.businessId)
    case 'fire_staff':
      return fireStaff(s, a.role)
    case 'set_security':
      return setSecurity(s, rng, a.tier)
    case 'set_office':
      return setOffice(s, a.office)
    case 'office_lease':
      return signLease(s, rng, a.location, a.grade, a.sqft, a.term, a.cityId, a.extra)
    case 'office_close':
      return closeBranch(s, a.address)
    case 'office_main':
      return makeMainOffice(s, a.address)
    case 'office_own':
      return moveIntoOwnOffice(s, a.propertyId, a.suites)
    case 'hq_lease':
      return leaseHq(s, rng, a.businessId, a.cityId, a.grade, a.sqft, a.term)
    case 'hq_own':
      return moveHqToOwn(s, a.businessId, a.propertyId, a.suites)
    case 'llc_form':
      return formLlc(s, a.propertyId)
    case 'sky_propose':
      return proposeTower(s, rng, a.propertyId, a.tier, a.mix, a.penthouse, a.ownName, a.plaza, a.forBusiness, a.asOffice)
    case 'build_campus':
      return buildCampus(s, rng, a)
    case 'sky_reapply':
      return reapply(s, a.propertyId)
    case 'sky_abandon':
      return abandonTower(s, a.propertyId)
    case 'sky_break':
      return breakGround(s, a.propertyId, a.financing)
    case 'sky_sign':
      return signAnchor(s, a.propertyId, a.index)
    case 'sky_haggle':
      return haggleAnchor(s, rng, a.propertyId, a.index, a.ask)
    case 'sky_pledge':
      return pledgeHq(s, a.propertyId, a.businessId, a.floors)
    case 'sky_rush':
      return rushTower(s, a.propertyId)
    case 'llc_form_all':
      return formAllLlcs(s)
    case 'llc_sell_stake':
      return sellLlcStake(s, rng, a.propertyId, a.share)
    case 'donate':
      return donate(s, a.cause, a.amount)
    case 'start_foundation':
      return startFoundation(s, a.amount)
    case 'fund_foundation':
      return fundFoundation(s, a.amount)
    case 'move_offshore':
      return moveOffshore(s, a.amount)
    case 'bring_home':
      return bringHome(s)
    case 'set_routing':
      return setRouting(s, a.on)
    case 'set_trust':
      return setUpTrust(s)
    case 'write_will':
      return writeWill(s, a.will)
    case 'join_org':
      return joinOrg(s, rng, a.org)
    case 'leave_org':
      return leaveOrg(s, rng)
    case 'org_promotion':
      return seekPromotion(s, rng)
    case 'crime_job':
      return doJob(s, rng, a.job, a.delegate)
    case 'bm_buy':
      return buyGoods(s, rng, a.good, a.lots)
    case 'bm_sell':
      return sellGoods(s, rng, a.good, a.lots)
    case 'bm_hot':
      return buyHot(s, a.listingId)
    case 'launder':
      return launder(s, rng, a.via)
    case 'bribe_police':
      return bribePolice(s, rng)
    case 'hire_crew':
      return hireCrew(s, a.role, a.count)
    case 'fire_crew':
      return fireCrew(s, a.role)
    case 'crew_posture':
      return setPosture(s, a.posture)
    case 'set_militia':
      return setMilitia(s, rng, a.tier)
    case 'militia_mission':
      return setMission(s, a.mission)
    case 'take_turf':
      return takeTurf(s, rng)
    case 'pb_borrow':
      return bankBorrow(s, netWorth(s), a.amount)
    case 'pb_repay':
      return bankRepay(s, a.amount)
    case 'rival_peace':
      return makePeace(s, a.rivalId)
    case 'rival_taunt':
      return taunt(s, a.rivalId)
    case 'set_charter':
      return setCharter(s, a.itemId, a.on)
    case 'set_crew':
      return setCrew(s, a.itemId, a.level)
    case 'fleet_trip':
      return takeTrip(s, rng, a.itemId, a.where)
    case 'refit':
      return refit(s, a.itemId)
    case 'race_car':
      return raceCar(s, rng, a.itemId, a.mode)
    case 'open_museum':
      return openMuseum(s, a.name)
    case 'close_museum':
      return closeMuseum(s)
    case 'island_festival':
      return islandFestival(s, rng, a.islandId)
    case 'sell_plots':
      return sellPlots(s, a.islandId)
    case 'network_move':
    case 'network_launch':
    case 'network_carry':
    case 'carriage_renew':
    case 'rights_bid':
    case 'show_order':
    case 'show_cancel':
      return mediacoAction(s, rng, a)
    case 'buy_outlet':
      return buyOutlet(s, a.listingId, a.businessId)
    case 'merge_own':
    case 'sell_division':
      return dealAction(s, rng, a)
    case 'in_house':
      return setInHouse(s, a.bizType, a.on)
    case 'biz_auditor':
      return setAuditor(s, a.businessId, a.kind)
    case 'move_outlet':
      return moveOutlet(s, a.outletId, a.businessId)
    case 'sell_outlet':
      return sellOutlet(s, a.outletId)
    case 'launch_outlet':
      return launchOutlet(s, a.kind, a.name, a.businessId)
    case 'invest_outlet':
      return investOutlet(s, a.outletId)
    case 'outlet_slant':
      return setSlant(s, a.outletId, a.slant, a.target)
    case 'social_post':
      return postSocial(s, rng, a.style)
    case 'circle_attend':
      return attendGathering(s, rng)
    case 'circle_rank':
      return seekRank(s, rng)
    case 'circle_perk':
      return askPerk(s, a.perk)
    case 'circle_leave':
      return leaveCircle(s, a.leak)
    case 'vampire_feed':
      return feed(s, rng, a.how)
    case 'take_thrall':
      return takeThrall(s, rng)
    case 'compel':
      return compel(s, a.target)
    case 'reinvent':
      return reinvent(s, rng, a.name)
    case 'hunt_vampire':
      return hunt(s, rng)
    case 'council_seat':
      return seekCouncilSeat(s)
    case 'council_ally':
      return seekAlly(s, a.elderId)
    case 'council_territory':
      return claimTerritory(s, rng)
    case 'council_challenge':
      return challenge(s, rng, a.elderId)
    case 'move':
      return moveTo(s, a.cityId, netWorth(s), (g) => {
        // The home you leave stays yours as a vacation home.
        for (const p of g.properties) if (p.use === 'residence') Object.assign(p, { use: 'vacant', vacation: p.kind === 'home' ? true : undefined })
        // If you already own a home there, you move into it.
        const mine = g.properties.find((p) => p.kind === 'home' && p.city === a.cityId && p.use !== 'construction')
        if (mine) {
          mine.use = 'residence'
          mine.occupied = 0
          g.home = { kind: 'owned', propertyId: mine.id }
        } else rentStarter(g)
        refreshMarket(g, worldRng(g, WORLD.listings))
      })
    case 'naturalize':
      return naturalize(s)
    case 'renounce_us':
      return renounceUS(s)
    case 'flat_tax':
      return setFlatTax(s, a.on)
    case 'browse_city':
      return browseCity(s, a.cityId)
    case 'buy_team':
      return buyStake(s, rng, a.teamId, a.stake)
    case 'team_approach':
      return approachTeam(s, rng, a.teamId, a.stake, a.control, a.premium, standingOf(s, netWorth(s)))
    case 'team_haggle':
      return haggleTeam(s, rng, a.teamId)
    case 'team_owner_meet':
      return meetOwner(s, rng, a.teamId)
    case 'sell_team':
      return sellTeam(s, a.teamId)
    case 'team_payroll':
      return setPayroll(s, a.teamId, a.payroll)
    case 'team_tickets':
      return setTickets(s, a.teamId, a.tickets)
    case 'team_coach':
      return hireCoach(s, rng, a.teamId)
    case 'team_star':
      return signStar(s, rng, a.teamId)
    case 'team_stadium':
      return buildStadium(s, rng, a.teamId, a.plan, a.askCity)
    case 'join_party':
      return joinParty(s, a.party)
    case 'party_donation':
      return donateCampaign(s, a.amount)
    case 'set_lobbying':
      return setLobbying(s, a.on)
    case 'run_for_office':
      return runForOffice(s, a.office, a.budget)
    case 'resign':
      return resign(s)
    case 'angel_invest':
      return investAngel(s, a.dealId, a.amount)
    case 'angel_sell':
      return sellStake(s, a.stakeId)
    case 'buy_stock':
      return buyStock(s, a.ticker, a.dollars)
    case 'sell_stock':
      return sellStock(s, a.ticker, a.dollars)
    case 'pay_loan':
      return payOffLoan(s, a.loanId)
    case 'refinance':
      return refinance(s, a.loanId)
    case 'find_date':
      return findDate(s, rng)
    case 'make_friend':
      return makeFriend(s, rng)
    case 'interact':
      return interact(s, rng, a.personId, a.kind)
    case 'pass_law':
      return passLaw(s, rng, a.law)
    default:
      if (isFeed(a)) return feedAction(s, rng, a)
      if (isCourt(a)) return courtAction(s, rng, a)
      if (isMilitary(a)) return militaryAction(s, rng, a)
      if (isFamily(a)) return familyAction(s, rng, a)
      if (isAdm(a)) return admAction(s, rng, a)
      if (isGrad(a)) return gradAction(s, rng, a)
      if (isEveryday(a)) return everydayAction(s, rng, a)
      if (isHeir(a)) return heirAction(s, a)
      if (isDynasty(a)) return dynastyAction(s, a)
      if (isWealth(a)) return wealthAction(s, rng, a)
      if (isEstate(a)) return estateAction(s, a)
      if (isCasinoOps(a)) return casinoOpsAction(s, rng, a)
      if (isNonprofit(a)) return nonprofitAction(s, rng, a)
      if (isMoonAct(a)) return moonAction(s, rng, a)
      if (isShopAct(a)) return shopAction(s, a)
      if (isYouth(a)) return youthAction(s, rng, a)
      if (isPro(a)) return proAction(s, rng, a)
      if (isFo(a)) return frontOfficeAction(s, rng, a)
      if (isSponsor(a)) return sponsorAction(s, rng, a)
      if (isSale(a)) return saleAction(s, rng, a)
      if (isF1(a)) return f1Action(s, rng, a)
      if (isTour(a)) return tourAction(s, rng, a)
      if (isGpu(a)) return gpuAction(s, rng, a)
      if (isCampus(a)) return campusAction(s, rng, a)
      if (isPassion(a)) return passionAction(s, rng, a)
      if (isGarage(a)) return garageAction(s, rng, a)
      if (isHoldco(a)) return holdcoAction(s, rng, a)
      if (isVendor(a)) return vendorAction(s, rng, a)
      if (isRegulation(a)) return regulationAction(s, rng, a)
      if (isDc(a)) return dcAction(s, a, (b) => spendOf(b, 'cloud'))
      if (isDivision(a)) return divisionAction(s, rng, a)
      if (isFleet(a)) return fleetAction(s, a, (b) => cashFor(s, b))
      if (isProgram(a)) return programAction(s, rng, a)
      if (isStadium(a)) return stadiumAction(s, rng, a)
      if (isHiring(a)) return hiringAction(s, rng, a)
      if (isCalendar(a)) return calendarAction(s, rng, a, netWorth(s))
      if (isCorp(a)) return corpAction(s, rng, a)
      if (isGiving(a)) return givingAction(s, a)
      if (isRetirement(a)) return retirementAction(s, rng, a)
      if (isLicense(a)) return licenseAction(s, rng, a)
      if (isRomance(a)) return romanceAction(s, rng, a)
      if (isBond(a)) return bondAction(s, rng, a)
      if (isStreet(a)) return streetAction(s, rng, a)
      if (isWork(a)) return workAction(s, rng, a)
      if (isClass(a)) return classAction(s, rng, a)
      if (isTravel(a)) return travelAction(s, rng, a)
      if (isNetwork(a)) return networkAction(s, rng, a, netWorth(s))
      if (isDriving(a)) return drivingAction(s, a)
      if (isOps(a)) return opsAction(s, rng, a)
      if (isWorld(a)) return worldAction(s, rng, a)
      if (isVine(a)) return vineAction(s, rng, a)
      if (isDist(a)) return distAction(s, rng, a)
      if (isSite(a)) return siteAction(s, a)
      if (isCo(a)) return coAction(s, rng, a)
      if (isYard(a)) return yardAction(s, a)
      return null
  }
}

/** Does something between Age Ups. Returns the same state object if the action isn't allowed. */
export function act(prev: GameState, a: Action): GameState {
  if (prev.dead || prev.pending.length || usedThisYear(prev, a) || (inPrison(prev) && !PRISON_TYPES.includes(a.type))) return prev
  // A CEO the board hired runs the company but can't sell it, strip it or take its profits.
  const bizId = (a as { businessId?: string }).businessId
  if (bizId && OWNER_ONLY.has(a.type) && prev.businesses.find((b) => b.id === bizId)?.hired) return prev
  const s = clone(prev)
  const rng = s.sandbox?.alwaysSucceed && LUCKY_ACTIONS.includes(a.type) ? new LuckyRng(s.rngState) : new Rng(s.rngState)
  // A division's bills: its parent's share is put in its account first, and settled after.
  const settle = NO_LEND.includes(a.type) ? null : lendForAction(s, (a as { businessId?: string }).businessId ?? (a as { id?: string }).id)
  const outcome = resolveAction(s, rng, a)
  if (!outcome) return prev
  const key = actionKey(a)
  if (key) s.actionsThisYear.push(key)
  applyOutcome(s, outcome, rng)
  settle?.(s)
  syncExecContacts(s)
  holdStats(s)
  s.rngState = rng.state
  return s
}

/** Actions that move a division's own money or end it: no parent money goes in for these. */
const NO_LEND: Action['type'][] = ['div_spin', 'div_sell', 'div_backing', 'biz_close', 'biz_sell', 'biz_profits', 'biz_invest', 'biz_skim', 'biz_trade', 'biz_buyout']

/** Popups whose first roll decides if you get what you asked for. */
const LUCKY_EVENTS = ['job_interview', 'meet_date', 'meet_someone', 'ask_parents', 'court_trial', 'mil_special_forces', 'road_test']

/** Actions whose first roll decides if you get what you asked for. */
const LUCKY_ACTIONS: Action['type'][] = [
  'sky_haggle',
  'lic_exam',
  'enlist',
  'mil_promotion',
  'pass_law',
  'dating_app',
  'sb_label',
  'sb_audition',
  'try_out',
  'enter_draft',
  'walk_on',
  'run_president',
  'build_casino',
  'race_car',
  'hunt_vampire',
  'council_challenge',
  'circle_rank',
  'island_festival',
  'join_org',
  'org_promotion',
  'apply_university',
  'apply_grad',
  'ged',
  'apply_job',
  'promotion',
  'find_date',
  'make_friend',
  'biz_pitch',
  'seek_seat',
  'co_meet',
]

// ---------- Sandbox ----------

/** Runs an event and keeps the game safe if it doesn't fit this life (say, a wedding with nobody to marry). */
function tryTrigger(s: GameState, e: GameEvent, rng: Rng, first = false): boolean {
  try {
    if (e.when && !e.when(s)) return false
    e.text(s)
    // Every choice has to work, or the player could get stuck on it.
    for (const ch of e.choices ?? []) {
      if (ch.hidden?.(s)) continue
      const test = clone(s)
      applyOutcome(test, ch.resolve(test, new Rng(test.rngState)), new Rng(test.rngState))
    }
    const test = clone(s)
    trigger(test, e, new Rng(rng.state), first)
  } catch {
    return false
  }
  trigger(s, e, rng, first)
  return true
}

/** "lonely_kid_returns" -> "Lonely kid returns". */
export const eventLabel = (id: string) => (id.charAt(0).toUpperCase() + id.slice(1)).replace(/_/g, ' ')

/** Can this event be forced right now? */
export function canForce(s: GameState, eventId: string): boolean {
  const e = EVENTS_BY_ID[eventId]
  if (!e || s.dead) return false
  try {
    return !e.when || e.when(s)
  } catch {
    return false
  }
}

/** Applies a sandbox cheat. Returns the same state object if nothing changed. */
export function cheat(prev: GameState, c: Cheat): GameState {
  if (!prev.sandbox && c.type !== 'enable') return prev
  const s = clone(prev)
  const rng = new Rng(s.rngState)
  if (c.type === 'force_event') {
    const e = EVENTS_BY_ID[c.eventId]
    if (!e || s.dead || !tryTrigger(s, e, rng, true)) return prev
    holdStats(s)
  } else if (!applyCheat(s, rng, c)) {
    return prev
  }
  s.rngState = rng.state
  return s
}

/** After you die, carries on as one of your children with whatever they inherit. */
export function continueAs(prev: GameState, childId: string): GameState {
  const next = succeed(prev, childId, new Rng(prev.rngState))
  if (next) syncProducts(next)
  return next ?? prev
}

/** Sandbox undo: goes back to an earlier state with fresh luck, so the same move can turn out differently. */
export function reroll(earlier: GameState): GameState {
  return { ...earlier, rngState: mixSeed(earlier.rngState, randomSeed()) }
}

export function doActivity(prev: GameState, activityId: string): GameState {
  return act(prev, { type: 'activity', id: activityId })
}

function everydayAction(s: GameState, rng: Rng, a: EverydayAction): Outcome | null {
  switch (a.type) {
    case 'pet_adopt':
      return adoptPet(s, rng, a.kind, a.source, a.name)
    case 'pet_care':
      return petCare(s, rng, a.petId, a.what)
    case 'hobby_start':
      return startHobby(s, a.id)
    case 'hobby_practice':
      return practiceHobby(s, rng, a.id, !!a.lessons)
    case 'hobby_sell':
      return sellHobby(s, rng, a.id)
    case 'hobby_quit':
      return quitHobby(s, a.id)
    case 'recovery_plan':
      return setRecoveryPlan(s, a.plan)
  }
}

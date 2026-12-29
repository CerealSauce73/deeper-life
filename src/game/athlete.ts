import type { GameEvent } from './events'
import { catchCondition } from './health'
import { mail } from './inbox'
import { askParents, mustAsk } from './parents'
import type { Rng } from './rng'
import { SPORT_NAMES, randomTeamName, sportsOf, type Sport } from './sports'
import { draftTeamAt } from './proleague'
import type { GameState, Outcome } from './types'
import { addLog, aOrAn, clamp, fmtMoney } from './util'
import { cityOf } from './places'
import { CHESS_TITLES, TITLE_NEEDS, newStyle, ratingsOf, titleYear, type ChessStyle, type ChessTitle } from './chess'
import { chessYearOf, fedFor, myRatings } from './chessworld'
import { chessCollegeYear, mySchool, newCareer, playSeason, proSeason, youthGrowth, type YouthCareer } from './youth'
import { isAllStar, isMvp, seasonAwards } from './proawards'
import {
  SCHEDULES,
  agentFees,
  agentName,
  buySeat,
  dealsYear,
  dropDeal,
  holdout,
  makeOffers,
  payForF1,
  requestTrade,
  setAgent,
  setSchedule,
  signDeal,
  signOffer,
  takeBroadcast,
  tourCosts,
  tourYear,
  type AgentTier,
  type ContractOffer,
  type Deal,
  type ProAction,
  type Schedule,
  type Series,
} from './pro'

// ---------- Types ----------

export type AthSport = Sport | 'tennis' | 'golf' | 'boxing' | 'chess' | 'f1' | 'mma'
type Solo = 'tennis' | 'golf' | 'boxing' | 'chess' | 'f1' | 'mma'
export type AthStage = 'school' | 'college' | 'amateur' | 'pro' | 'retired'

export interface ProSeason {
  age: number
  team: string
  record?: string
  finish: string
  stats?: string
  /** The numbers behind the stat line, for career totals. */
  nums?: Record<string, number>
  awards: string[]
  pay: number
}

export interface Athlete {
  sport: AthSport
  /** 0-100 how good you are. 60 is a college starter, 75 a solid pro, 90 a superstar. */
  skill: number
  stage: AthStage
  team?: string
  contract?: { salary: number; yearsLeft: number; guaranteed?: number; noTrade?: boolean }
  /** Individual sports: world ranking. */
  rank?: number
  seasons: number
  /** Championships, majors or title belts. */
  titles: number
  allStars: number
  mvps: number
  /** Years left out with an injury. */
  injured?: number
  /** Yearly sponsorship money. */
  endorsements: number
  /** One line about last season. */
  lastSeason?: string
  drafted?: { round: number; pick: number }
  hallOfFame?: boolean
  /** Got a college scholarship for sports. */
  scholarship?: boolean
  /** Boxing: wins and losses. */
  record?: { wins: number; losses: number }
  /** One line per pro (or tour) season, newest last. */
  proHistory?: ProSeason[]
  /** School and college: levels, seasons, awards, recruiting. See youth.ts. */
  youth?: YouthCareer
  /** Chess title: CM, FM, IM or GM. */
  chessTitle?: ChessTitle
  /** Age you earned the grandmaster title. */
  gmAge?: number
  /** Women's chess title (WCM to WGM), held alongside an open one. */
  wTitle?: ChessTitle
  /** Chess: how rapid and blitz ratings sit against classical. */
  chess?: ChessStyle
  /** Your FIDE ratings, moved game by game, with every event you've played. */
  cw?: import('./chessworld').MyChess
  /** The business side. See pro.ts. */
  agent?: AgentTier
  offers?: ContractOffer[]
  deals?: Deal[]
  dealOffers?: Deal[]
  schedule?: Schedule
  /** Boxing and MMA belts held. */
  belts?: string[]
  /** F1: the series you race in. */
  series?: Series
  broadcast?: { network: string; salary: number }
  /** Agent fees, coaches and travel last year. */
  costs?: number
}

// ---------- Catalog ----------

export const ATH_SPORTS: AthSport[] = ['football', 'basketball', 'baseball', 'soccer', 'hockey', 'tennis', 'golf', 'boxing', 'mma', 'f1', 'chess']
export const ATH_NAMES: Record<AthSport, string> = { ...SPORT_NAMES, tennis: 'Tennis', golf: 'Golf', boxing: 'Boxing', chess: 'Chess', f1: 'Racing (F1)', mma: 'MMA' }
export const isSolo = (sport: AthSport): sport is Solo => ['tennis', 'golf', 'boxing', 'chess', 'f1', 'mma'].includes(sport)

/** Pro pay, from the league minimum to the best-paid star. */
const PAY: Record<Sport, [number, number]> = {
  football: [800_000, 50_000_000],
  basketball: [1_100_000, 55_000_000],
  baseball: [740_000, 43_000_000],
  hockey: [775_000, 13_000_000],
  soccer: [90_000, 30_000_000],
}
const LEAGUE: Record<Sport, string> = { football: 'NFL', basketball: 'NBA', baseball: 'MLB', hockey: 'NHL', soccer: 'Premier League' }
const MAJOR: Record<Solo, string> = { tennis: 'Grand Slam', golf: 'major', boxing: 'world title', chess: 'world championship', f1: 'world championship', mma: 'UFC title' }
/** Where athletes peak, and when they decline. */
const PEAK: Record<AthSport, [number, number]> = {
  football: [24, 30],
  basketball: [24, 31],
  baseball: [25, 33],
  soccer: [23, 31],
  hockey: [24, 31],
  tennis: [22, 30],
  golf: [26, 40],
  boxing: [24, 32],
  chess: [25, 40],
  f1: [26, 36],
  mma: [25, 32],
}
/** Earliest age to go pro. */
const PRO_AGE: Record<AthSport, number> = { football: 21, basketball: 19, baseball: 18, soccer: 17, hockey: 18, tennis: 16, golf: 18, boxing: 18, chess: 14, f1: 18, mma: 18 }

export const athleteOf = (s: GameState) => s.athlete

export function proSalary(sport: Sport, skill: number) {
  const [min, max] = PAY[sport]
  const t = Math.max(0, (skill - 55) / 45)
  return Math.round((min + (max - min) * t ** 2.5) / 10_000) * 10_000
}

/** Higher rank number is worse. */
export const soloRank = (skill: number, rng?: Rng) => Math.max(1, Math.round(400 * (1 - Math.max(0, skill - 40) / 60) ** 2.2 + (rng ? rng.int(-3, 3) : 0)))

const sportLine = (a: Athlete) => (isSolo(a.sport) ? ATH_NAMES[a.sport].toLowerCase() : `${ATH_NAMES[a.sport].toLowerCase()} team`)

// ---------- Actions ----------

/** Kids and teens try out for the school team (or join a club for solo sports). */
export function tryOut(s: GameState, rng: Rng, sport: AthSport, approved = false): Outcome | null {
  const age = s.character.age
  if (age < 8 || s.athlete?.stage === 'pro') return null
  if (s.athlete && s.athlete.sport === sport && s.athlete.stage !== 'retired') return null
  const base = clamp(15 + s.stats.health / 4 + rng.int(0, 15) + (age - 8))
  const carry = s.athlete ? Math.round(s.athlete.skill * 0.6) : 0
  const skill = Math.max(base, carry)
  if (isSolo(sport)) {
    if (!approved && mustAsk(s)) return askParents(s, sport)
    return {
      text:
        sport === 'boxing'
          ? 'You joined a boxing gym. The coach says you have heart.'
          : sport === 'chess'
            ? 'You joined the chess club and played your first rated tournament.'
            : sport === 'f1'
              ? 'You started racing go-karts on weekends. You were fast from the first lap.'
              : sport === 'mma'
                ? 'You started wrestling and jiu-jitsu at a local gym.'
                : `You joined ${aOrAn(ATH_NAMES[sport].toLowerCase())} club and started competing in junior events.`,
      tone: 'good',
      stats: { health: 2 },
      apply: (g) => void (g.athlete = fresh(sport, skill, g.education.stage === 'university' ? 'college' : g.education.stage ? 'school' : 'amateur', rng, cityOf(g).name)),
    }
  }
  const p = 0.35 + (s.stats.health - 50) / 120 + (skill - 30) / 100
  if (!rng.chance(Math.max(0.1, Math.min(0.9, p)))) return { text: `You tried out for the ${ATH_NAMES[sport].toLowerCase()} team and got cut.`, tone: 'bad', stats: { happiness: -5 } }
  return {
    text: `You made the ${ATH_NAMES[sport].toLowerCase()} team!`,
    tone: 'good',
    stats: { happiness: 6, health: 2 },
    apply: (g) => {
      g.athlete = fresh(sport, skill, g.education.stage === 'university' ? 'college' : g.education.stage ? 'school' : 'amateur', rng, cityOf(g).name)
      g.education.popularity = clamp((g.education.popularity ?? 40) + 6)
    },
  }
}

const fresh = (sport: AthSport, skill: number, stage: AthStage, rng?: Rng, city = 'Lincoln'): Athlete => ({
  sport,
  skill,
  stage,
  seasons: 0,
  titles: 0,
  allStars: 0,
  mvps: 0,
  endorsements: 0,
  youth: rng && stage !== 'amateur' ? newCareer(rng, sport, city) : undefined,
})

export function train(s: GameState, rng: Rng): Outcome | null {
  const a = s.athlete
  if (!a || a.stage === 'retired') return null
  if (a.injured)
    return {
      text: 'You did rehab every day to come back from your injury.',
      tone: 'good',
      stats: { health: 4 },
      apply: (g) => void (g.athlete!.injured = Math.max(0, g.athlete!.injured! - 1) || undefined),
    }
  if (rng.chance(0.06)) return { text: 'You pushed too hard in training and pulled a muscle.', tone: 'bad', stats: { health: -6 } }
  const gain = rng.int(2, 5) * (a.skill > 80 ? 0.5 : 1)
  return { text: 'You trained hard all year.', tone: 'good', stats: { health: 2, happiness: -1 }, apply: (g) => void (g.athlete!.skill = clamp(g.athlete!.skill + gain)) }
}

export function draftProblem(s: GameState): string | null {
  const a = s.athlete
  if (!a || isSolo(a.sport)) return 'Team sports only'
  if (a.stage === 'pro') return 'Already a pro'
  if (a.stage === 'retired') return 'Retired'
  if (s.character.age < PRO_AGE[a.sport]) return `Must be ${PRO_AGE[a.sport]}+`
  if (a.stage === 'school') return 'Finish high school first'
  return null
}

export const draftChance = (a: Athlete) => Math.max(0.02, Math.min(0.95, (a.skill - 52) / 30))

/** Declare for the draft. College players leave school if they're picked. */
export function enterDraft(s: GameState, rng: Rng): Outcome | null {
  const a = s.athlete
  if (!a || draftProblem(s) || isSolo(a.sport)) return null
  const sport = a.sport
  if (!rng.chance(draftChance(a))) {
    return { text: `Draft night came and went. Nobody picked you. You can try out as a walk-on or try again next year.`, tone: 'bad', stats: { happiness: -10 } }
  }
  const round = a.skill >= 80 ? 1 : a.skill >= 70 ? rng.int(1, 2) : rng.int(2, 7)
  const pick = round === 1 ? Math.max(1, Math.round((95 - a.skill) * 1.5) + rng.int(0, 4)) : rng.int(1, 32)
  // With the full leagues, the team is whoever really picks there: worst record first.
  const real = draftTeamAt(s, sport, pick)
  const team = real ? { name: real } : randomTeamName(rng, sport)
  // Rookie deals pay less than the open market.
  const salary = Math.round(proSalary(sport, a.skill) * (round === 1 ? 0.8 : 0.5))
  const bonus = round === 1 ? Math.round(salary * 0.6) : 0
  const leftSchool = s.education.stage === 'university'
  return {
    text:
      `The ${team.name} took you in round ${round}, pick ${pick} of the ${LEAGUE[sport]} draft! Your rookie deal pays ${fmtMoney(salary)} a year` +
      (bonus ? ` plus a ${fmtMoney(bonus)} signing bonus.` : '.') +
      (leftSchool ? ' You left college to go pro.' : ''),
    tone: 'good',
    money: bonus,
    stats: { happiness: 20 },
    apply: (g) => {
      signPro(g, team.name, salary, round === 1 ? 4 : 3)
      g.athlete!.drafted = { round, pick }
      if (bonus) g.lastYear.income += bonus
      mail(
        g,
        team.name,
        'Welcome to the team',
        `Congratulations on being drafted. Your contract: ${fmtMoney(salary)} a year for ${round === 1 ? 4 : 3} years. Report to training camp in July.`,
        'good',
      )
    },
  }
}

function signPro(g: GameState, team: string, salary: number, years: number) {
  const a = g.athlete!
  a.stage = 'pro'
  a.team = team
  a.contract = { salary, yearsLeft: years }
  // Chess pros keep their studies and their day jobs: most play events around school or work.
  if (a.sport === 'chess') return
  if (g.education.stage === 'university') {
    g.education.stage = null
    g.education.tuitionPlan = undefined
  }
  if (g.job) {
    addLog(g, 'You quit your job to play full time.', 'neutral')
    g.job = null
  }
}

/** Undrafted players can still earn a spot at an open tryout. */
export function walkOn(s: GameState, rng: Rng): Outcome | null {
  const a = s.athlete
  if (!a || draftProblem(s) || isSolo(a.sport) || s.character.age < 18) return null
  const sport = a.sport
  if (!rng.chance(Math.max(0.03, Math.min(0.7, (a.skill - 48) / 40)))) return { text: 'You went to an open tryout and got cut on the first day.', tone: 'bad', stats: { happiness: -6 } }
  const team = randomTeamName(rng, sport)
  const salary = PAY[sport][0]
  return {
    text: `The ${team.name} signed you as an undrafted free agent for the league minimum, ${fmtMoney(salary)}.`,
    tone: 'good',
    stats: { happiness: 12 },
    apply: (g) => signPro(g, team.name, salary, 1),
  }
}

/** Solo sports: start playing for prize money. */
export function turnPro(s: GameState, rng: Rng): Outcome | null {
  const a = s.athlete
  if (!a || !isSolo(a.sport) || a.stage === 'pro' || a.stage === 'retired' || s.character.age < PRO_AGE[a.sport] || a.skill < 45) return null
  if (a.sport === 'f1') return null
  if (a.sport === 'mma') {
    if (a.record) return null
    return {
      text: 'You turned pro and signed for your first fight on a regional card. Win enough and the UFC calls.',
      tone: 'good',
      stats: { happiness: 8 },
      apply: (g) => {
        const x = g.athlete!
        x.stage = 'amateur'
        x.record = { wins: 0, losses: 0 }
        x.rank = 40
      },
    }
  }
  const rank = soloRank(a.skill, rng)
  return {
    text: `You turned pro in ${ATH_NAMES[a.sport].toLowerCase()}. You start out ranked #${rank} in the world.`,
    tone: 'good',
    stats: { happiness: 12 },
    apply: (g) => {
      signPro(g, '', 0, 0)
      g.athlete!.team = undefined
      g.athlete!.contract = undefined
      g.athlete!.rank = rank
      if (g.athlete!.sport === 'boxing') g.athlete!.record = { wins: 0, losses: 0 }
    },
  }
}

/** Test the market for a new team and a bigger contract. */
export function freeAgency(s: GameState, rng: Rng): Outcome | null {
  const a = s.athlete
  if (!a || a.stage !== 'pro' || isSolo(a.sport) || a.injured) return null
  const sport = a.sport
  const offers = makeOffers(rng, a, proSalary(sport, a.skill), undefined, (r) => randomTeamName(r, sport).name)
  if (!offers.length || offers[0].salary <= (a.contract?.salary ?? 0))
    return { text: `You tested free agency, but nobody offered more than the ${fmtMoney(a.contract?.salary ?? 0)} you already make. You stayed put.`, tone: 'neutral' }
  return {
    text: `You tested free agency. ${offers.length} team${offers.length === 1 ? '' : 's'} made offers; the best is ${fmtMoney(offers[0].salary)} a year from the ${offers[0].team}. Pick one on the Sports tab.`,
    tone: 'good',
    apply: (g) => void (g.athlete!.offers = offers),
  }
}

export function retireFromSport(s: GameState): Outcome | null {
  const a = s.athlete
  if (!a || a.stage === 'retired') return null
  return { text: a.stage === 'pro' ? `You retired from pro ${ATH_NAMES[a.sport].toLowerCase()}.` : `You quit the ${sportLine(a)}.`, tone: 'neutral', apply: (g) => retireNow(g) }
}

function retireNow(g: GameState) {
  const a = g.athlete!
  const wasPro = a.stage === 'pro'
  a.stage = 'retired'
  delete a.contract
  a.endorsements = Math.round(a.endorsements * 0.3)
  if (wasPro && (a.mvps >= 1 || a.titles * 2 + a.allStars >= 8) && !a.hallOfFame) {
    a.hallOfFame = true
    mail(
      g,
      'Hall of Fame',
      "You're going to the Hall of Fame",
      `Congratulations! Your ${a.seasons} seasons earned you a place among the greatest to ever play ${ATH_NAMES[a.sport].toLowerCase()}.`,
      'good',
    )
    g.renown.fame = clamp(g.renown.fame + 6)
  }
}

// ---------- Chess ----------

export type { ChessTitle } from './chess'
export { CHESS_TITLES } from './chess'

/** Ratings earn CM and FM; IM and GM also need three norms, strong results against titled players. */
function chessYear(s: GameState, rng: Rng, a: Athlete) {
  a.chess ??= newStyle(() => rng.next())
  const y = (a.youth ??= newCareer(rng, 'chess', cityOf(s).name))
  const age = s.character.age
  if (age < 6) return
  // A year over the board: how many events depends on your schedule (pros), your club (kids) and a day job.
  const club = y.club === 'elite' ? 6 : y.club === 'travel' ? 4 : 2
  const count = a.stage === 'pro' ? (s.job ? 3 : a.sport === 'chess' && s.education.stage === 'university' ? 4 : a.schedule === 'heavy' ? 8 : a.schedule === 'light' ? 3 : 5) : s.job ? 3 : club
  const year = s.character.birthYear + age
  a.cw = chessYearOf(rng, a.cw, ratingsOf(a.skill, a.chess), age, year, fedFor(cityOf(s).country), count, s.sportsWorld?.chessList)
  const e = a.cw.c
  // Norms come from strong events: a heavy schedule plays more of them.
  const events = s.job ? 1 : a.schedule === 'heavy' ? 4 : a.schedule === 'light' ? 1 : 2
  const holder = { chessTitle: a.chessTitle, wTitle: a.wTitle, norms: y.norms }
  const got = titleYear(() => rng.next(), holder, e, s.character.gender === 'female', events)
  a.chessTitle = holder.chessTitle
  a.wTitle = holder.wTitle
  y.norms = holder.norms
  for (const t of got) {
    if (t === 'GM') {
      a.gmAge = age
      s.renown.fame = clamp(s.renown.fame + 4)
      addLog(s, `You're a Grandmaster! Only about 2,000 people in history have earned the title.`, 'good')
    } else if (t === 'IM') {
      s.renown.fame = clamp(s.renown.fame + 2)
      addLog(s, 'You earned the International Master title.', 'good')
    } else addLog(s, `FIDE awarded you the ${CHESS_TITLES[t]} title. You're rated ${e}.`, 'good')
    if (TITLE_NEEDS[t].norms) mail(s, 'FIDE', `${CHESS_TITLES[t]} title`, `Congratulations. With three norms and a rating of ${e}, FIDE has confirmed your title of ${CHESS_TITLES[t]}.`, 'good')
  }
}

/** Your FIDE ratings: the ones your games earned, or (before your first rated event) what you'd be rated. */
export const myChess = (a: Athlete) => (a.cw ? myRatings(a.cw) : ratingsOf(a.skill, a.chess))

/** Top players stream for a living: viewers follow fame and titles. */
export const chessStreaming = (s: GameState, a: Athlete) => (a.sport === 'chess' && a.skill >= 60 ? Math.round((s.renown.fame / 10) ** 2 * (a.chessTitle === 'GM' ? 12_000 : 5_000)) : 0)

// ---------- Yearly ----------

/** Growth, seasons, contracts, injuries. Returns pay before tax (salary, prize money, endorsements). */
export function athleteTick(s: GameState, rng: Rng): number {
  const a = s.athlete
  if (!a) return 0
  if (a.endorsements && !a.deals) a.deals = [{ brand: 'Nike', category: 'shoes', yearly: a.endorsements, years: 3 }]
  if (a.stage === 'retired') {
    dealsYear(s, rng, a)
    a.costs = agentFees(a, 0, a.endorsements)
    return a.endorsements + (a.broadcast?.salary ?? 0)
  }
  const age = s.character.age
  const ed = s.education.stage
  // School players move on with their schooling.
  if (a.stage === 'school' && ed !== 'elementary' && ed !== 'middle' && ed !== 'high') a.stage = ed === 'university' ? 'college' : 'amateur'
  if (a.stage === 'college' && ed !== 'university') a.stage = 'amateur'

  // Young players improve on their own; older ones decline.
  const [peak, fall] = PEAK[a.sport]
  const growth = age < peak - 4 ? rng.int(2, 6) : age < peak ? rng.int(1, 3) : age <= fall ? rng.int(-1, 1) : -rng.int(2, 5) - (s.stats.health < 50 ? 2 : 0)
  // Chess with a day job: less time to study, so a little slower to improve (and to hold a rating near the top).
  const dayJob = a.sport === 'chess' && a.stage === 'pro' && (s.job || s.education.stage === 'university') ? (a.skill >= 85 ? 2 : 1) : 0
  // Chess schedule: a packed calendar leaves less time to prepare; a light one leaves more.
  const prep = a.sport === 'chess' && a.stage === 'pro' && !s.job ? (a.schedule === 'heavy' ? -1 : a.schedule === 'light' ? 1 : 0) : 0
  if (prep < 0) s.stats.happiness = clamp(s.stats.happiness - 3)
  a.skill = clamp(a.skill + growth - dayJob + prep + (a.stage === 'school' || a.stage === 'college' ? youthGrowth(a.youth, a.skill) * 0.7 : 0))
  if (a.sport === 'chess') chessYear(s, rng, a)

  if (a.injured) {
    a.injured -= 1
    if (a.injured <= 0) delete a.injured
    a.lastSeason = 'Missed the season injured.'
    // A college player who misses the year gets a medical redshirt: the season doesn't count.
    if (a.stage === 'college' && a.youth && a.youth.redshirt !== 'used' && a.sport !== 'chess') {
      a.youth.redshirt = 'used'
      s.education.extraYear = 1
      a.lastSeason = 'Missed the season injured (medical redshirt: the year doesn’t count against your eligibility).'
      addLog(s, 'You got a medical redshirt. You keep the year of eligibility and graduate a year later.', 'neutral')
    }
    if (a.stage === 'pro') (a.proHistory ??= []).push({ age, team: a.team ?? '', finish: 'Missed the season injured', awards: [], pay: (a.contract?.salary ?? 0) + a.endorsements })
    dealsYear(s, rng, a)
    a.costs = agentFees(a, a.contract?.salary ?? 0, a.endorsements)
    return a.stage === 'pro' ? (a.contract?.salary ?? 0) + a.endorsements : 0
  }
  a.seasons += 1
  const perf = a.skill + rng.int(-12, 12)

  // Injuries come with the job, more with age and poor health.
  const hurt =
    a.sport !== 'chess' &&
    rng.chance(
      0.06 +
        SCHEDULES[a.schedule ?? 'normal'].hurt +
        (a.sport === 'mma' ? 0.05 : 0) +
        (age > fall ? 0.05 : 0) +
        (s.stats.health < 45 ? 0.08 : 0) +
        (a.sport === 'football' || a.sport === 'boxing' ? 0.04 : 0),
    )
  if (hurt) {
    const serious = rng.chance(0.3)
    s.stats.health = clamp(s.stats.health - (serious ? 18 : 8))
    if (serious) {
      a.injured = rng.int(1, 2)
      a.skill = clamp(a.skill - rng.int(3, 8))
    }
    const kind = serious ? rng.pick(['torn_acl', 'broken_leg', 'concussion'] as const) : 'sprained_ankle'
    if (!catchCondition(s, kind, serious ? `You suffered a serious injury during the season and will miss time.` : 'You hurt yourself during the season.'))
      addLog(s, serious ? 'You suffered a serious injury and will miss time.' : 'You played through a nagging injury.', 'bad')
  }

  if (a.stage === 'school' || a.stage === 'college') {
    const college = a.stage === 'college'
    a.youth ??= newCareer(rng, a.sport, cityOf(s).name)
    const y = a.youth
    // Redshirt year: practice with the team, play no games, keep the year of eligibility.
    if (college && y.redshirt === 'planned') {
      y.redshirt = 'used'
      s.education.extraYear = 1
      a.skill = clamp(a.skill + 2)
      y.role = 'redshirt'
      y.history.push({ age, level: 'college', team: y.college?.name ?? mySchool(s), finish: 'Redshirted: practiced all year, kept a year of eligibility', stats: '', awards: [], starter: false, role: 'redshirt' })
      a.lastSeason = 'Redshirt year.'
      return y.nil ? Math.round(y.nil * 0.5) : 0
    }
    if (college && (y.elig ?? 0) >= 4) {
      a.lastSeason = 'Out of college eligibility.'
      return 0
    }
    const offersBefore = a.youth.offers?.length ?? 0
    const { line, title } = playSeason(s, rng, { sport: a.sport, skill: a.skill, y: a.youth, who: 'You', rating: a.cw?.c }, age, perf, college)
    if (title) {
      a.titles += 1
      addLog(s, `Your ${sportLine(a)} ${college ? 'won the national championship' : 'won the state championship'}!`, 'good')
    }
    a.lastSeason = [line.w !== undefined ? `${line.w}-${line.l}` : '', line.finish, line.awards.join(', ')].filter(Boolean).join(' · ')
    for (const aw of line.awards.filter((x) => x.includes('All-American') || x.includes('Player of the Year') || x.includes('Trophy') || x.includes('Award')))
      addLog(s, `You were named ${aw}!`, 'good')
    s.education.popularity = clamp((s.education.popularity ?? 40) + (title ? 8 : line.awards.length ? 4 : 2))
    const fresh = (a.youth.offers?.length ?? 0) - offersBefore
    if (fresh > 0 && !college)
      mail(
        s,
        a.youth.offers![0].school + ' Athletics',
        'Scholarship offer',
        `${fresh === 1 ? 'A new offer came in' : `${fresh} new offers came in`} this season, including ${a.youth.offers![0].school}. Commit from the Sports tab when you're ready.`,
        'good',
      )
    if (college && a.youth.nil) return Math.round(a.youth.nil * (0.6 + Math.max(0, perf - 50) / 60) * (1 + s.renown.fame / 200))
    return 0
  }
  const touring = (a.sport === 'f1' && !!a.series) || (a.sport === 'mma' && !!a.record)
  if (a.stage === 'amateur' && !touring) {
    a.lastSeason = 'Played in amateur leagues.'
    return 0
  }

  // Pros.
  let pay = 0
  if (a.sport === 'chess') {
    // Chess pros keep playing college chess: offers, a team and the President's Cup.
    const c = chessCollegeYear(s, rng, perf)
    if (c.title) addLog(s, `Your college chess team (${a.youth?.college?.name}) won the national championship!`, 'good')
    if (c.line?.awards.length) for (const aw of c.line.awards) addLog(s, `You were named ${aw} in college chess!`, 'good')
  }
  if (isSolo(a.sport)) {
    const before = a.titles
    const r = tourYear(s, rng, a, perf, soloRank)
    if (a.sport !== 'f1' && a.sport !== 'mma' && /Won |World Championship match/.test(r.note)) a.titles += 1
    if (a.titles > before) {
      addLog(s, `You won ${aOrAn(MAJOR[a.sport])}!`, 'good')
      s.renown.fame = clamp(s.renown.fame + 5)
    }
    pay += r.prize
    a.costs = tourCosts(a, r.prize)
    a.lastSeason = r.note
    ;(a.proHistory ??= []).push({
      age,
      team: a.team ?? (a.series ? String(a.series) : 'Tour'),
      finish: r.note,
      stats: r.stats,
      nums: r.nums,
      awards: [...(a.titles > before ? [MAJOR[a.sport]] : []), ...(r.awards ?? [])],
      pay: r.prize,
    })
    for (const aw of r.awards ?? []) addLog(s, `You won the ${aw}!`, 'good')
  } else {
    pay += a.contract?.salary ?? 0
    const champ = rng.chance(Math.max(0.02, 0.04 + (perf - 75) / 120))
    const rookie = !(a.proHistory ?? []).some((h) => h.stats)
    const awards = seasonAwards(a.sport, a.youth?.position, perf, champ, rookie, rng)
    const allStar = awards.some(isAllStar)
    const mvp = awards.some(isMvp)
    if (allStar) a.allStars += 1
    if (mvp) a.mvps += 1
    if (champ) a.titles += 1
    a.lastSeason = [champ ? 'Won the championship!' : null, awards.length ? `${awards.join(', ')}.` : null].filter(Boolean).join(' ') || (perf >= 70 ? 'A solid season.' : 'A rough season.')
    const ps = proSeason(a.sport, a.youth?.position, perf, champ, rng)
    ;(a.proHistory ??= []).push({
      age,
      team: a.team ?? '',
      record: ps ? `${ps.w}-${ps.l}` : undefined,
      finish: ps?.finish ?? (champ ? 'Won the championship' : ''),
      stats: ps?.stats,
      nums: ps?.nums,
      awards,
      pay: a.contract?.salary ?? 0,
    })
    if (champ) addLog(s, `The ${a.team} won the championship!`, 'good')
    for (const aw of awards.filter((x) => !isAllStar(x))) addLog(s, `You won the ${aw}!`, 'good')
    if (champ || mvp) s.renown.fame = clamp(s.renown.fame + 4)
    // Unsigned offers from last year: your agent takes the best one.
    if (a.offers?.length && (!a.contract || a.contract.yearsLeft <= 0)) {
      const o = a.offers[0]
      a.team = o.team
      a.contract = { salary: o.salary, yearsLeft: o.years, guaranteed: o.guaranteed, noTrade: o.noTrade }
      delete a.offers
      addLog(s, `You re-signed with the ${o.team}: ${fmtMoney(o.salary)} a year for ${o.years} years.`, 'neutral')
    }
    // Contracts run out; good players get offers, fading ones get cut.
    if (a.contract) {
      a.contract.yearsLeft -= 1
      if (a.contract.yearsLeft <= 0) {
        if (a.skill < 55) {
          addLog(s, `The ${a.team} didn't re-sign you.`, 'bad')
          mail(s, a.team ?? 'Your team', 'Contract decision', "We've decided not to offer you a new contract. Thank you for your years with the club.", 'bad')
          a.stage = 'amateur'
          delete a.contract
          delete a.team
        } else {
          const sport = a.sport
          a.offers = makeOffers(rng, a, Math.max(PAY[sport][0], proSalary(sport, a.skill)), a.team, (r) => randomTeamName(r, sport).name)
          mail(
            s,
            agentName(sport, a.agent ?? 'none') || 'Your agent',
            'Free agency',
            `Your contract is up. ${a.offers.length} offer${a.offers.length === 1 ? '' : 's'} on the table, the best at ${fmtMoney(a.offers[0].salary)} a year. Pick one on the Sports tab, or I'll take the best.`,
            'good',
          )
        }
      } else if (!a.contract.noTrade && rng.chance(a.skill < 65 ? 0.12 : 0.06)) {
        const sport = a.sport
        const to = randomTeamName(rng, sport).name
        addLog(s, `The ${a.team} traded you to the ${to}.`, 'neutral')
        a.team = to
      }
    }
    a.costs = agentFees(a, a.contract?.salary ?? 0, 0)
  }
  // Sponsors.
  dealsYear(s, rng, a)
  a.costs = (a.costs ?? 0) + agentFees(a, 0, a.endorsements)
  pay += a.endorsements + chessStreaming(s, a)
  if (a.stage === 'pro' && a.skill < 42) {
    addLog(s, `Your body couldn't keep up anymore. You retired from ${ATH_NAMES[a.sport].toLowerCase()}.`, 'neutral')
    retireNow(s)
  }
  return pay
}

export function athleteOccupation(s: GameState): string | null {
  const a = s.athlete
  if (!a || a.stage !== 'pro') return null
  if (a.sport === 'f1') return `F1 Driver · ${a.team}`
  if (a.sport === 'mma') return `UFC Fighter${a.belts?.length ? ' · Champion' : a.rank ? ` · #${a.rank}` : ''}`
  if (isSolo(a.sport)) return `Pro ${a.sport === 'boxing' ? 'Boxer' : `${ATH_NAMES[a.sport]} Player`}${a.rank ? ` · #${a.rank}` : ''}`
  return `Pro ${ATH_NAMES[a.sport]} Player · ${a.team}`
}

/** Owners of a team in your sport can't also play in the league. */
export const ownsRival = (s: GameState) => !!s.athlete && sportsOf(s).teams.some((t) => t.sport === s.athlete!.sport)

export function proAction(s: GameState, rng: Rng, a: ProAction): Outcome | null {
  const ath = s.athlete
  switch (a.type) {
    case 'pro_agent':
      return setAgent(s, a.tier)
    case 'pro_sign':
      return signOffer(s, a.i)
    case 'pro_holdout':
      return ath && !isSolo(ath.sport) ? holdout(s, rng, proSalary(ath.sport, ath.skill)) : null
    case 'pro_trade':
      return ath && !isSolo(ath.sport) ? requestTrade(s, rng, (r) => randomTeamName(r, ath.sport as Sport).name) : null
    case 'pro_deal':
      return signDeal(s, a.i)
    case 'pro_drop_deal':
      return dropDeal(s, a.brand)
    case 'pro_schedule':
      return setSchedule(s, a.schedule)
    case 'pro_seat':
      return buySeat(s, a.series)
    case 'pro_pay_f1':
      return payForF1(s, rng)
    case 'pro_broadcast':
      return takeBroadcast(s, a.network)
  }
}

// ---------- Events ----------

export const ATHLETE_EVENTS: GameEvent[] = [
  {
    id: 'steroids_offer',
    minAge: 16,
    cooldown: 6,
    weight: 0.6,
    when: (s) => !!s.athlete && s.athlete.sport !== 'chess' && (s.athlete.stage === 'pro' || s.athlete.stage === 'college'),
    text: () => 'A trainer offers you something that will "help with recovery". Everybody knows what it is.',
    choices: [
      {
        label: 'Take it',
        resolve: (_s, rng) =>
          rng.chance(0.25)
            ? {
                text: 'You failed a drug test. You were suspended for a year and the headlines were brutal.',
                tone: 'bad',
                stats: { happiness: -15 },
                apply: (g) => void ((g.athlete!.injured = 1), (g.renown.image = clamp(g.renown.image - 15))),
              }
            : { text: 'You got stronger and faster. Nobody caught on... yet.', tone: 'neutral', stats: { health: -4 }, apply: (g) => void (g.athlete!.skill = clamp(g.athlete!.skill + 6)) },
      },
      { label: 'Refuse', resolve: () => ({ text: 'You said no. You want to win clean.', tone: 'good' }) },
    ],
  },
  {
    id: 'sneaker_deal',
    minAge: 18,
    once: true,
    when: (s) => s.athlete?.stage === 'pro' && s.athlete.skill >= 82,
    text: () => 'A huge sportswear brand wants to make you the face of a new shoe.',
    choices: [
      {
        label: 'Sign the deal',
        resolve: (_s, rng) => ({
          text: 'Your signature shoe sold out in hours.',
          tone: 'good',
          money: rng.int(5, 20) * 1_000_000,
          stats: { happiness: 10 },
          apply: (g) => void (g.renown.fame = clamp(g.renown.fame + 6)),
        }),
      },
      {
        label: 'Hold out for more',
        resolve: (_s, rng) => (rng.chance(0.5) ? { text: 'They doubled the offer.', tone: 'good', money: rng.int(15, 40) * 1_000_000 } : { text: 'They signed someone else instead.', tone: 'bad' }),
      },
    ],
  },
  {
    id: 'big_game_choke',
    minAge: 14,
    cooldown: 4,
    weight: 0.8,
    when: (s) => !!s.athlete && s.athlete.stage !== 'retired' && s.athlete.stage !== 'amateur' && !isSolo(s.athlete.sport),
    text: () => "It's the final seconds of the biggest game of the season, and the ball comes to you.",
    choices: [
      {
        label: 'Take the shot',
        resolve: (s, rng) =>
          rng.chance(0.3 + s.athlete!.skill / 200)
            ? {
                text: 'You won the game! Your teammates carried you off the field.',
                tone: 'good',
                stats: { happiness: 12 },
                apply: (g) => void ((g.renown.fame = clamp(g.renown.fame + 2)), (g.education.popularity = clamp((g.education.popularity ?? 40) + 10))),
              }
            : { text: 'You missed. It will replay in your head for years.', tone: 'bad', stats: { happiness: -10 } },
      },
      {
        label: 'Pass it to a teammate',
        resolve: (_s, rng) => (rng.chance(0.5) ? { text: 'Your teammate scored. Smart play.', tone: 'good', stats: { happiness: 6 } } : { text: 'Your teammate missed.', tone: 'neutral' }),
      },
    ],
  },
]

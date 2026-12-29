import { asBuild } from './perks'
import { marketOf, namingOffers, namingValue } from './frontoffice'
import { leagueOf, sportsOf, type Sport, type Team } from './sports'
import type { Rng } from './rng'
import type { GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'

// Real stadiums: where they go, what's in them, and how they get paid for.
// - You design it: site, seats by type, roof, turf, video board and the fun extras.
// - Paying for it is a stack, like real life: public money for a long lease and a cut of revenue,
//   naming rights and founding partners (sold before it opens), personal seat licenses, the NFL's
//   stadium loans, stadium bonds, and your own cash. Or one of your companies builds and owns it and
//   leases it to the team (Kroenke's SoFi Stadium, MSG and the Knicks).

export type SiteKind = 'current' | 'downtown' | 'suburb' | 'waterfront'
export type Roof = 'open' | 'retractable' | 'dome'
export type Turf = 'grass' | 'artificial' | 'hybrid'
export type FeatureId =
  | 'pool_deck'
  | 'rooftop_bar'
  | 'hotel'
  | 'sportsbook'
  | 'brewery'
  | 'tunnel_club'
  | 'hall_of_fame'
  | 'kids_zone'
  | 'transit'
  | 'lazy_river'
  | 'esports'
  | 'party_deck'

export interface Design {
  site: SiteKind
  /** General admission seats. */
  seats: number
  club: number
  suites: number
  /** Courtside, glass, field-level or pitchside seats. */
  courtside: number
  /** Safe standing, for soccer. */
  standing: number
  roof: Roof
  turf: Turf
  /** 0-2: standard, big, record-setting. */
  board: number
  features: FeatureId[]
}

export interface Funding {
  /** Share of the cost you ask the city for: 0, 0.25 or 0.5. */
  city: number
  /** 'none', 'brand' (sold to an outside company) or the id of your company. */
  naming: string
  /** Founding partners, 0-4. */
  partners: number
  psl: boolean
  leagueLoan: boolean
  /** Share of the cost raised with stadium bonds: 0, 0.15 or 0.3. */
  bonds: number
  /** 'team', or the id of your company that builds and owns it. */
  builder: string
  /** Your own name for it, when you don't sell or give away the naming rights. */
  title?: string
}

export interface StadiumLoan {
  label: string
  balance: number
  rate: number
  years: number
}

export interface Venue extends Design {
  city: string
  opened: number
  cost: number
  /** The city's deal: years left on the lease and its share of stadium revenue. */
  cityDeal?: { paid: number; leaseYears: number; share: number }
  loans: StadiumLoan[]
  /** Your company that owns it, and the yearly rent the team pays. */
  owner?: { bizId: string; rent: number; years: number }
  hosted?: Record<string, number>
}

export interface StadiumProject {
  design: Design
  funding: Funding
  cost: number
  yearsLeft: number
  name: string
  /** Who paid what, for the opening story. */
  raised: { label: string; amount: number }[]
  namingBrand?: { brand: string; yearly: number }
}

// ---------- Numbers by league ----------

const key = (t: { sport: Sport; division: number }) => (t.sport === 'soccer' ? `soccer${t.division}` : t.sport)

/** A typical venue in the league: what a stadium with no design of its own is like. */
export function defaultDesign(t: { sport: Sport; division: number }): Design {
  const k = key(t)
  const cap: Record<string, number> = { football: 68000, basketball: 18500, baseball: 41000, hockey: 18000, soccer1: 40000, soccer2: 24000, soccer3: 12000 }
  const suites: Record<string, number> = { football: 140, basketball: 80, baseball: 70, hockey: 70, soccer1: 60, soccer2: 20, soccer3: 6 }
  const side: Record<string, number> = { football: 500, basketball: 300, baseball: 600, hockey: 200, soccer1: 400, soccer2: 150, soccer3: 0 }
  const c = cap[k]
  return {
    site: 'current',
    seats: Math.round(c * 0.92) - side[k],
    club: Math.round(c * 0.06),
    suites: suites[k],
    courtside: side[k],
    standing: 0,
    roof: t.sport === 'basketball' || t.sport === 'hockey' ? 'dome' : 'open',
    turf: t.sport === 'basketball' || t.sport === 'hockey' ? 'artificial' : 'grass',
    board: 0,
    features: [],
  }
}

export const indoorSport = (sport: Sport) => sport === 'basketball' || sport === 'hockey'
export const capacityOf = (d: Design) => d.seats + d.club + d.suites * 18 + d.courtside + d.standing

/** Ticket money from a seat, against a general admission seat. */
const SEAT_VALUE = { seats: 1, club: 3.5, suites: 72, courtside: 12, standing: 0.7 }
/** Building cost of a seat, against a general admission seat. */
const SEAT_COST = { seats: 1, club: 2.2, suites: 50, courtside: 3, standing: 0.6 }

export const SITES: Record<SiteKind, { label: string; land: number; acres: number; demand: number; years: number; blurb: string }> = {
  current: { label: 'Rebuild on the current site', land: 0, acres: 0, demand: 1, years: 0, blurb: "No land to buy, but the team plays in a temporary home while it's built." },
  downtown: { label: 'Downtown', land: 12e6, acres: 20, demand: 1.12, years: 0, blurb: 'Bars, transit and office crowds. Expensive land, packed weeknights.' },
  suburb: { label: 'Suburbs', land: 1.5e6, acres: 120, demand: 0.95, years: 0, blurb: 'Cheap land, huge parking lots, tailgating. Harder to fill on weeknights.' },
  waterfront: { label: 'Waterfront', land: 8e6, acres: 40, demand: 1.08, years: 1, blurb: 'Skyline views and boats in the harbor. Environmental reviews add a year.' },
}
export const ROOFS: Record<Roof, { label: string; cost: number; events: number; blurb: string }> = {
  open: { label: 'Open air', cost: 1, events: 1, blurb: 'Classic. Weather can hurt crowds, and no winter concerts.' },
  retractable: { label: 'Retractable roof', cost: 1.35, events: 1.5, blurb: 'Best of both: open in summer, closed for snow and concerts.' },
  dome: { label: 'Dome', cost: 1.2, events: 1.6, blurb: 'Year-round events, Super Bowls and Final Fours.' },
}
export const TURFS: Record<Turf, string> = { grass: 'Natural grass', artificial: 'Artificial turf', hybrid: 'Hybrid grass' }
export const BOARDS = [
  { label: 'Standard video boards', cost: 0, gate: 0 },
  { label: 'Giant halo board', cost: 0.02, gate: 0.02 },
  { label: 'Record-setting board', cost: 0.05, gate: 0.04 },
]

export const FEATURES: Record<FeatureId, { label: string; cost: number; revenue: number; opex: number; fans: number; only?: Sport[]; outdoor?: boolean; blurb: string }> = {
  pool_deck: { label: 'Pool deck', cost: 15e6, revenue: 4e6, opex: 1e6, fans: 1, only: ['baseball', 'football', 'soccer'], blurb: 'Rent a cabana and swim past the outfield.' },
  rooftop_bar: { label: 'Rooftop bar', cost: 20e6, revenue: 6e6, opex: 2e6, fans: 1, blurb: 'Open year-round, game or no game.' },
  hotel: { label: 'Attached hotel', cost: 250e6, revenue: 45e6, opex: 30e6, fans: 1, blurb: 'Rooms looking onto the field. Busy on game days and all week.' },
  sportsbook: { label: 'Sportsbook', cost: 40e6, revenue: 15e6, opex: 4e6, fans: 0, blurb: 'Bet on the game from inside the building.' },
  brewery: { label: 'In-house brewery', cost: 25e6, revenue: 7e6, opex: 3e6, fans: 1, blurb: 'Your own beer, brewed in the concourse.' },
  tunnel_club: { label: 'Tunnel club', cost: 30e6, revenue: 12e6, opex: 2e6, fans: 1, blurb: 'Fans sip drinks while the players walk past to the field.' },
  hall_of_fame: { label: 'Team hall of fame', cost: 20e6, revenue: 2e6, opex: 1e6, fans: 3, blurb: 'Retired numbers, trophies and statues.' },
  kids_zone: { label: "Kids' zone", cost: 10e6, revenue: 1e6, opex: 1e6, fans: 2, blurb: 'Playground, speed pitch and a mini field.' },
  transit: { label: 'Transit station', cost: 150e6, revenue: 0, opex: 0, fans: 1, blurb: 'A train stop at the gates. Fills more seats.' },
  lazy_river: { label: 'Lazy river', cost: 12e6, revenue: 2e6, opex: 1e6, fans: 1, outdoor: true, blurb: 'Float past the end zone.' },
  esports: { label: 'Esports arena', cost: 30e6, revenue: 5e6, opex: 2e6, fans: 1, blurb: 'A gaming arena that books tournaments all year.' },
  party_deck: { label: 'Party deck', cost: 18e6, revenue: 5e6, opex: 1e6, fans: 1, blurb: 'Standing room with a DJ and bottle service.' },
}

export const venueOf = (t: Team): Venue => (t.stadium as { venue?: Venue }).venue ?? { ...defaultDesign(t), city: t.city ?? '', opened: 0, cost: leagueOf(t).stadium, loans: [] }

/** Ticket money from a design, against the league's typical venue. */
export function gateMult(t: Team, d: Design) {
  const base = defaultDesign(t)
  const mkt = marketOf(t)
  const val = (x: Design, fillG: number, fillP: number) =>
    (x.seats * SEAT_VALUE.seats + x.standing * SEAT_VALUE.standing) * fillG + (x.club * SEAT_VALUE.club + x.suites * SEAT_VALUE.suites + x.courtside * SEAT_VALUE.courtside) * fillP
  const transit = d.features.includes('transit') ? 1.08 : 1
  const gen = d.seats + d.standing
  const prem = d.club * SEAT_VALUE.club + d.suites * SEAT_VALUE.suites + d.courtside * SEAT_VALUE.courtside
  const basePrem = base.club * SEAT_VALUE.club + base.suites * SEAT_VALUE.suites + base.courtside * SEAT_VALUE.courtside
  // You can go about 15% bigger than typical before seats sit empty; premium depends on the local money.
  const fillG = Math.min(1, ((base.seats + base.standing) * 1.15 * SITES[d.site].demand * transit) / Math.max(1, gen))
  const fillP = Math.min(1, (basePrem * 1.3 * Math.sqrt(mkt)) / Math.max(1, prem))
  return (val(d, fillG, fillP) / val(base, 1, 1)) * (1 + BOARDS[d.board].gate)
}

/** What it costs to build. */
export function designCost(t: Team, d: Design) {
  const base = defaultDesign(t)
  const unit = leagueOf(t).stadium / seatCost(base)
  const land = SITES[d.site].land * SITES[d.site].acres * marketOf(t)
  const extras = d.features.reduce((a, f) => a + FEATURES[f].cost * Math.max(0.3, marketOf(t)), 0)
  return Math.round(seatCost(d) * unit * ROOFS[d.roof].cost + leagueOf(t).stadium * BOARDS[d.board].cost + land + extras)
}
const seatCost = (d: Design) => d.seats * SEAT_COST.seats + d.club * SEAT_COST.club + d.suites * SEAT_COST.suites + d.courtside * SEAT_COST.courtside + d.standing * SEAT_COST.standing
export const buildYears = (d: Design) => (d.roof === 'retractable' ? 4 : 3) + SITES[d.site].years

export function designProblem(t: Team, d: Design): string | null {
  const base = capacityOf(defaultDesign(t))
  const cap = capacityOf(d)
  if (!SITES[d.site] || !ROOFS[d.roof] || !TURFS[d.turf] || !BOARDS[d.board]) return 'Pick a site, roof, turf and board.'
  if ([d.seats, d.club, d.suites, d.courtside, d.standing].some((x) => !Number.isFinite(x) || x < 0)) return 'Seat counts must be zero or more.'
  if (cap < base * 0.5 || cap > base * 1.8) return `Capacity has to be between ${Math.round(base * 0.5).toLocaleString('en-US')} and ${Math.round(base * 1.8).toLocaleString('en-US')}.`
  if (d.standing && t.sport !== 'soccer') return 'Safe standing is for soccer.'
  if (indoorSport(t.sport) && d.roof !== 'dome') return 'Arenas have a roof.'
  if (indoorSport(t.sport) && d.turf !== 'artificial') return "Arenas don't have turf."
  for (const f of d.features) {
    const x = FEATURES[f]
    if (!x) return 'Unknown extra.'
    if (x.only && !x.only.includes(t.sport)) return `${x.label} doesn't fit a ${leagueOf(t).venue.toLowerCase()}.`
    if (x.outdoor && d.roof === 'dome') return `${x.label} needs open air.`
  }
  return null
}

// ---------- Funding ----------

export const CITY_SHARES = [0, 0.25, 0.5]
export const BOND_SHARES = [0, 0.15, 0.3]
export const PSL_SPORTS: Sport[] = ['football']

/** What each source would bring in, before the city answers. */
export function fundingPlan(s: GameState, t: Team, d: Design, f: Funding) {
  const cost = designCost(t, d)
  const nv = namingValue(t, marketOf(t))
  const out: { label: string; amount: number }[] = []
  if (f.city) out.push({ label: 'City and state (if they agree)', amount: Math.round(cost * f.city) })
  if (f.naming === 'brand') out.push({ label: 'Naming rights, paid ahead', amount: nv * 3 })
  if (f.partners) out.push({ label: `${f.partners} founding partner${f.partners === 1 ? '' : 's'}`, amount: Math.round(nv * 1.2 * f.partners) })
  if (f.psl && PSL_SPORTS.includes(t.sport)) out.push({ label: 'Personal seat licenses', amount: Math.round((d.seats * 0.5 * 4_000 + d.club * 25_000) * marketOf(t)) })
  if (f.leagueLoan && t.sport === 'football') out.push({ label: 'NFL stadium loan', amount: Math.min(300e6, Math.round(cost * 0.15)) })
  if (f.bonds) out.push({ label: 'Stadium bonds', amount: Math.round(cost * f.bonds) })
  const raised = out.reduce((a, x) => a + x.amount, 0)
  const rest = Math.max(0, cost - raised)
  const builder = f.builder !== 'team' ? s.businesses.find((b) => b.id === f.builder) : undefined
  return { cost, sources: out, rest, builder, yours: builder ? 0 : Math.round(rest * shareOf(t)) }
}
const shareOf = (t: Team) => t.stake ?? 1

/** Odds the city says yes: bigger asks and smaller markets are harder; political pull helps. */
export const cityOdds = (s: GameState, t: Team, share: number) =>
  share ? Math.max(0.05, Math.min(0.9, 0.75 - share + Math.min(0.3, s.politics.influence / 200) + (s.politics.office ? 0.15 : 0) - (marketOf(t) - 1) * 0.1)) : 0

export function buildProblem(s: GameState, t: Team, d: Design, f: Funding): string | null {
  if (t.stake !== undefined && t.control === false) return 'Only the controlling owner builds the stadium.'
  if (projectOf(t)) return 'A stadium is already being built.'
  const dp = designProblem(t, d)
  if (dp) return dp
  if (!CITY_SHARES.includes(f.city) || !BOND_SHARES.includes(f.bonds) || f.partners < 0 || f.partners > 4) return 'Pick the funding.'
  if (f.naming !== 'none' && f.naming !== 'brand' && !s.businesses.some((b) => b.id === f.naming)) return 'Pick a company for the naming rights.'
  if (f.naming !== 'none' && t.fo?.naming) return 'The naming rights are already sold.'
  const plan = fundingPlan(s, t, d, f)
  if (f.builder !== 'team' && !plan.builder) return 'Pick one of your companies to build it.'
  // Plan for the city saying no.
  const cityPart = plan.sources.find((x) => x.label.startsWith('City'))?.amount ?? 0
  const worst = plan.rest + cityPart
  if (plan.builder) {
    if (plan.builder.cash < worst) return `${plan.builder.name} needs ${fmtMoney(worst)} in cash in case the city says no.`
  } else if (s.money < Math.round(worst * shareOf(t))) return `You need ${fmtMoney(Math.round(worst * shareOf(t)))} in case the city says no.`
  return null
}

export const projectOf = (t: Team): StadiumProject | undefined => (t.stadium as { project?: StadiumProject }).project

export function startBuild(s: GameState, rng: Rng, teamId: string, d: Design, f: Funding): Outcome | null {
  const t = sportsOf(s).teams.find((x) => x.id === teamId)
  if (!t || buildProblem(s, t, d, f)) return null
  const plan = fundingPlan(s, t, d, f)
  const yes = f.city > 0 && rng.chance(cityOdds(s, t, f.city))
  const sources = plan.sources.filter((x) => !x.label.startsWith('City') || yes).map((x) => (x.label.startsWith('City') ? { ...x, label: 'City and state' } : x))
  const rest = Math.max(0, plan.cost - sources.reduce((a, x) => a + x.amount, 0))
  const builder = plan.builder
  const mine = builder ? 0 : Math.round(rest * shareOf(t))
  const brand = f.naming === 'brand' ? namingOffers(s, t)[0] : undefined
  const owner = s.businesses.find((b) => b.id === f.naming)
  const venueWord = leagueOf(t).venue
  const own = f.title?.replace(/\s+/g, ' ').trim().slice(0, 60)
  const name = brand ? `${brand.brand} ${venueWord}` : owner ? `${owner.name} ${venueWord}` : own || `${s.character.lastName} ${venueWord}`
  const years = buildYears(d)
  const cityLine = f.city ? (yes ? ` The city agreed to put in ${fmtMoney(Math.round(plan.cost * f.city))} for a 30-year lease and 10% of stadium revenue.` : ' The city council voted down public money.') : ''
  return {
    text: `Construction started on ${name} (${SITES[d.site].label.toLowerCase()}, ${capacityOf(d).toLocaleString('en-US')} seats, ${ROOFS[d.roof].label.toLowerCase()}), ${fmtMoney(plan.cost)} over ${years} years.${cityLine} ${builder ? `${builder.name} pays the other ${fmtMoney(rest)} and will own it, leasing it to the ${t.name}.` : `Your share is ${fmtMoney(mine)}.`}`,
    tone: 'good',
    money: -mine,
    apply: (g) => {
      const x = sportsOf(g).teams.find((y) => y.id === teamId)!
      if (builder) {
        const b = g.businesses.find((y) => y.id === builder.id)!
        b.cash -= rest
        b.equipment += rest
        b.period.capex += rest
      }
      if (yes) g.renown.image = clamp(g.renown.image - 3)
      if (f.psl && PSL_SPORTS.includes(t.sport)) x.fans = clamp(x.fans - 4)
      ;(x.stadium as { project?: StadiumProject }).project = {
        design: d,
        funding: { ...f, city: yes ? f.city : 0 },
        cost: plan.cost,
        yearsLeft: years,
        name,
        raised: [...sources, { label: builder ? builder.name : 'Owners', amount: rest }],
        namingBrand: brand ? { brand: brand.brand, yearly: brand.yearly } : undefined,
      }
    },
  }
}

/** Opens a finished stadium. */
function openVenue(s: GameState, t: Team, p: StadiumProject, rng: Rng) {
  const d = p.design
  const loans: StadiumLoan[] = []
  for (const r of p.raised) {
    if (r.label === 'NFL stadium loan') loans.push({ label: r.label, balance: r.amount, rate: 0.03, years: 20 })
    if (r.label === 'Stadium bonds') loans.push({ label: r.label, balance: r.amount, rate: 0.055, years: 25 })
  }
  const builder = p.funding.builder !== 'team' ? s.businesses.find((b) => b.id === p.funding.builder) : undefined
  const built = p.raised.find((r) => builder && r.label === builder.name)?.amount ?? 0
  const rent = builder ? Math.round(built * 0.07) : 0
  if (builder && rent) (builder.jobs ??= []).push({ label: `Stadium lease: ${t.name}`, left: rent * 30, years: 30 })
  const city = p.raised.find((r) => r.label === 'City and state')
  const venue: Venue = {
    ...d,
    city: t.city ?? '',
    opened: s.character.age,
    cost: p.cost,
    loans,
    cityDeal: city ? { paid: city.amount, leaseYears: 30, share: 0.1 } : undefined,
    owner: builder && rent ? { bizId: builder.id, rent, years: 30 } : undefined,
  }
  // A big overrun is common; the owner covers it.
  const over = rng.chance(0.35) ? Math.round(p.cost * rng.float(0.05, 0.2)) : 0
  if (over) {
    if (builder) builder.cash -= over
    else s.money -= Math.round(over * shareOf(t))
    addLog(s, `${p.name} came in ${fmtMoney(over)} over budget.`, 'bad')
  }
  ;(t.stadium as { venue?: Venue }).venue = venue
  delete (t.stadium as { project?: StadiumProject }).project
  t.stadium.name = p.name
  t.stadium.quality = 98
  t.fans = clamp(t.fans + 8 + d.features.reduce((a, f) => a + FEATURES[f].fans, 0))
  // Owned by your company, the building is the company's; otherwise it adds to the team's value.
  if (!builder) t.value += Math.round(p.cost * 0.5)
  if (p.namingBrand && t.fo) {
    t.fo.oldName ??= `${t.city ?? ''} ${leagueOf(t).venue}`.trim()
    t.fo.naming = { brand: p.namingBrand.brand, yearly: p.namingBrand.yearly, years: 17 }
  }
  if (p.funding.naming !== 'none' && p.funding.naming !== 'brand') {
    const co = s.businesses.find((b) => b.id === p.funding.naming)
    if (co)
      (s.sponsorships ??= []).push({
        id: newId(s, 'spon'),
        payer: co.id,
        kind: 'naming',
        target: `team:${t.id}`,
        label: `${p.name} naming rights`,
        yearly: namingValue(t, marketOf(t)),
        years: 20,
        activation: 1,
        reach: t.fans,
      })
  }
  if (!s.named.includes(p.name) && p.name.startsWith(s.character.lastName)) s.named.push(p.name)
  addLog(s, `${p.name} opened its doors: ${capacityOf(d).toLocaleString('en-US')} seats${d.features.length ? `, with ${d.features.map((f) => FEATURES[f].label.toLowerCase()).join(', ')}` : ''}.`, 'good')
}

// ---------- Renovations ----------

export type RenoKind = 'refresh' | 'premium' | 'board' | 'feature' | 'seats'
export function renoCost(t: Team, kind: RenoKind, feature?: FeatureId) {
  const lg = leagueOf(t)
  const v = venueOf(t)
  if (kind === 'refresh') return Math.round(lg.stadium * 0.15)
  if (kind === 'premium') return Math.round(lg.stadium * 0.08)
  if (kind === 'seats') return Math.round(lg.stadium * 0.06)
  if (kind === 'board') return Math.round(lg.stadium * BOARDS[Math.min(2, v.board + 1)].cost * 1.2)
  return feature ? Math.round(FEATURES[feature].cost * Math.max(0.3, marketOf(t)) * 1.2) : 0
}

export function renoProblem(s: GameState, t: Team, kind: RenoKind, feature?: FeatureId): string | null {
  if (t.stake !== undefined && t.control === false) return 'Only the controlling owner renovates.'
  if (projectOf(t) || t.stadium.build) return 'Construction is already under way.'
  const v = venueOf(t)
  if (kind === 'board' && v.board >= 2) return 'Already the biggest board.'
  if (kind === 'feature') {
    if (!feature || !FEATURES[feature]) return 'Pick an addition.'
    if (v.features.includes(feature)) return 'Already has it.'
    const p = designProblem(t, { ...v, features: [...v.features, feature] })
    if (p) return p
  }
  if (kind === 'seats' && capacityOf(v) * 1.1 > capacityOf(defaultDesign(t)) * 1.8) return 'No room for more seats.'
  if ((t.stadium as { renoAt?: number }).renoAt === s.character.age) return 'One renovation per offseason.'
  const cost = Math.round(renoCost(t, kind, feature) * shareOf(t))
  if (s.money < cost) return `Needs ${fmtMoney(cost)}.`
  return null
}

export function renovate(s: GameState, teamId: string, kind: RenoKind, feature?: FeatureId): Outcome | null {
  const t = sportsOf(s).teams.find((x) => x.id === teamId)
  if (!t || renoProblem(s, t, kind, feature)) return null
  const cost = renoCost(t, kind, feature)
  const mine = Math.round(cost * shareOf(t))
  const what =
    kind === 'refresh'
      ? 'a full refresh: new seats, concourses and locker rooms'
      : kind === 'premium'
        ? 'new club seats and suites'
        : kind === 'seats'
          ? 'an extra seating deck'
          : kind === 'board'
            ? BOARDS[Math.min(2, venueOf(t).board + 1)].label.toLowerCase()
            : FEATURES[feature!].label.toLowerCase()
  return {
    text: `This offseason ${t.stadium.name} gets ${what}, for ${fmtMoney(cost)}${mine < cost ? ` (your share ${fmtMoney(mine)})` : ''}. Some seats are closed during the work.`,
    tone: 'good',
    money: -mine,
    apply: (g) => {
      const x = sportsOf(g).teams.find((y) => y.id === teamId)!
      const v = { ...venueOf(x) }
      if (kind === 'refresh') x.stadium.quality = clamp(x.stadium.quality + 35)
      if (kind === 'premium') {
        v.club = Math.round(v.club * 1.3 + 500)
        v.suites = Math.round(v.suites * 1.15 + 5)
        x.stadium.quality = clamp(x.stadium.quality + 5)
      }
      if (kind === 'seats') v.seats = Math.round(v.seats * 1.1)
      if (kind === 'board') v.board = Math.min(2, v.board + 1)
      if (kind === 'feature') {
        v.features = [...v.features, feature!]
        x.fans = clamp(x.fans + FEATURES[feature!].fans)
      }
      ;(x.stadium as { venue?: Venue; renoAt?: number }).venue = v
      ;(x.stadium as { renoAt?: number }).renoAt = g.character.age
      x.value += Math.round(cost * 0.4)
    },
  }
}

// ---------- Hosting big events ----------

export interface BigEvent {
  id: string
  label: string
  sports: Sport[]
  minCap?: number
  roof?: Roof[]
  grass?: boolean
  revenue: number
  fame: number
}
export const BIG_EVENTS: BigEvent[] = [
  { id: 'super_bowl', label: 'Super Bowl', sports: ['football'], minCap: 62000, roof: ['dome', 'retractable'], revenue: 30e6, fame: 4 },
  { id: 'final_four', label: 'Final Four', sports: ['football'], minCap: 65000, roof: ['dome', 'retractable'], revenue: 15e6, fame: 2 },
  { id: 'nba_allstar', label: 'NBA All-Star Weekend', sports: ['basketball'], revenue: 12e6, fame: 2 },
  { id: 'mlb_allstar', label: 'MLB All-Star Game', sports: ['baseball'], revenue: 15e6, fame: 2 },
  { id: 'nhl_allstar', label: 'NHL All-Star Game', sports: ['hockey'], revenue: 6e6, fame: 1 },
  { id: 'world_cup', label: 'World Cup matches', sports: ['soccer', 'football'], minCap: 60000, grass: true, revenue: 25e6, fame: 4 },
  { id: 'cl_final', label: 'Champions League final', sports: ['soccer'], minCap: 60000, grass: true, revenue: 20e6, fame: 3 },
  { id: 'concert_tour', label: 'Stadium tour residency', sports: ['football', 'baseball', 'soccer'], minCap: 40000, revenue: 18e6, fame: 1 },
]
export const BID_COST = 2_000_000

export function hostProblem(s: GameState, t: Team, e: BigEvent): string | null {
  const v = venueOf(t)
  if (!e.sports.includes(t.sport)) return 'Not for this sport.'
  if (e.minCap && capacityOf(v) < e.minCap) return `Needs ${e.minCap.toLocaleString('en-US')}+ seats.`
  if (e.roof && !e.roof.includes(v.roof)) return 'Needs a roof.'
  if (e.grass && v.turf === 'artificial') return 'Needs grass.'
  if (projectOf(t)) return 'Still under construction.'
  const last = v.hosted?.[e.id]
  if (last !== undefined && s.character.age - last < 5) return 'Hosted it in the last five years.'
  if ((t.stadium as { bidAt?: number }).bidAt === s.character.age) return 'One bid a year.'
  if (s.money < BID_COST) return `A bid costs ${fmtMoney(BID_COST)}.`
  return null
}

export const hostOdds = (s: GameState, t: Team) => {
  const v = venueOf(t)
  const fresh = v.opened && s.character.age - v.opened <= 5 ? 0.25 : 0
  return Math.max(0.05, Math.min(0.85, 0.15 + (t.stadium.quality - 75) / 60 + fresh + Math.min(0.15, s.politics.influence / 300)))
}

export function bidToHost(s: GameState, rng: Rng, teamId: string, eventId: string): Outcome | null {
  const t = sportsOf(s).teams.find((x) => x.id === teamId)
  const e = BIG_EVENTS.find((x) => x.id === eventId)
  if (!t || !e || hostProblem(s, t, e)) return null
  const won = rng.chance(hostOdds(s, t))
  const pay = Math.round(e.revenue * Math.sqrt(marketOf(t)))
  return {
    text: won
      ? `${t.stadium.name} won the bid to host the ${e.label}! It brought in ${fmtMoney(pay)} and the whole country watched.`
      : `${t.stadium.name} lost the bid for the ${e.label} to another city.`,
    tone: won ? 'good' : 'neutral',
    money: won ? pay - BID_COST : -BID_COST,
    apply: (g) => {
      const x = sportsOf(g).teams.find((y) => y.id === teamId)!
      ;(x.stadium as { bidAt?: number }).bidAt = g.character.age
      if (!won) return
      const v = { ...venueOf(x), hosted: { ...(venueOf(x).hosted ?? {}), [e.id]: g.character.age } }
      ;(x.stadium as { venue?: Venue }).venue = v
      g.renown.fame = clamp(g.renown.fame + e.fame)
      x.fans = clamp(x.fans + 3)
    },
  }
}

// ---------- The year ----------

/**
 * A team's stadium year, called by the season: construction moves on, and the stadium's own money.
 * Returns a multiplier on ticket money plus extra revenue and costs.
 */
export function venueYear(s: GameState, t: Team, rng: Rng): { gate: number; revenue: number; costs: number } {
  const p = projectOf(t)
  let gate = 1
  if (p) {
    p.yearsLeft -= 1
    // Rebuilding on the same site means a temporary home.
    gate = p.design.site === 'current' ? 0.7 : 1
    if (p.yearsLeft <= 0) openVenue(s, t, p, rng)
    else return { gate, revenue: 0, costs: 0 }
  }
  const stadium = t.stadium as { venue?: Venue; renoAt?: number }
  if (stadium.renoAt === s.character.age) gate *= 0.92
  const v = stadium.venue
  if (!v) return { gate, revenue: 0, costs: 0 }
  gate *= gateMult(t, v)
  const mkt = Math.max(0.3, marketOf(t))
  let revenue = 0
  let costs = 0
  for (const f of v.features) {
    revenue += FEATURES[f].revenue * mkt
    costs += FEATURES[f].opex * mkt
  }
  // Domes and retractable roofs book concerts and shows all year.
  revenue += (ROOFS[v.roof].events - 1) * leagueOf(t).gate * 0.08
  for (const l of v.loans) {
    const pmt = l.years <= 1 ? l.balance * (1 + l.rate) : (l.balance * l.rate) / (1 - Math.pow(1 + l.rate, -l.years))
    costs += pmt
    l.balance = Math.max(0, l.balance * (1 + l.rate) - pmt)
    l.years -= 1
  }
  v.loans = v.loans.filter((l) => l.years > 0 && l.balance > 1)
  if (v.cityDeal) {
    costs += (leagueOf(t).gate * gate + revenue) * v.cityDeal.share
    v.cityDeal.leaseYears -= 1
    if (v.cityDeal.leaseYears <= 0) delete v.cityDeal
  }
  if (v.owner) {
    if (s.businesses.some((b) => b.id === v.owner!.bizId)) costs += v.owner.rent
    v.owner.years -= 1
    if (v.owner.years <= 0) delete v.owner
  }
  return { gate, revenue: Math.round(revenue), costs: Math.round(costs) }
}

// ---------- Actions ----------

export type StadiumAction =
  | { type: 'std_build'; teamId: string; design: Design; funding: Funding }
  | { type: 'std_reno'; teamId: string; kind: RenoKind; feature?: FeatureId }
  | { type: 'std_host'; teamId: string; event: string }

export const STADIUM_TYPES = ['std_build', 'std_reno', 'std_host']

export function stadiumAction(s: GameState, rng: Rng, a: StadiumAction): Outcome | null {
  switch (a.type) {
    case 'std_build': {
      const t = sportsOf(s).teams.find((x) => x.id === a.teamId)
      const o = startBuild(s, rng, a.teamId, a.design, a.funding)
      return t && o ? asBuild(o, `A new ${indoorSport(t.sport) ? 'arena' : 'stadium'} for the ${t.name}`, buildYears(a.design), fundingPlan(s, t, a.design, a.funding).cost) : o
    }
    case 'std_reno': {
      const t = sportsOf(s).teams.find((x) => x.id === a.teamId)
      return t ? asBuild(renovate(s, a.teamId, a.kind, a.feature), `Renovating ${t.stadium.name}`, 1, renoCost(t, a.kind, a.feature)) : null
    }
    case 'std_host':
      return bidToHost(s, rng, a.teamId, a.event)
  }
}

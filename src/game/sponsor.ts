import { REAL_BY_ID, REAL_TEAMS, sportsOf, type Sport } from './sports'
import { marketOf, namingValue, patchValue } from './frontoffice'
import { randomFirst, randomLast } from './nameIdeas'
import { WORLD, worldRng, type Rng } from './rng'
import type { Business, BusinessType, GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney, newId } from './util'

// ---------- Sponsorships: your companies (or you) put money behind teams, athletes and events ----------

export type SponsorKind = 'partner' | 'patch' | 'naming' | 'athlete' | 'signature' | 'event' | 'patron'

export interface Backed {
  name: string
  sport: PatronSport
  age: number
  skill: number
  /** Turned pro and earning. */
  pro?: boolean
  /** Last year's winnings. */
  earned?: number
}

export interface Sponsorship {
  id: string
  /** 'me', or the id of one of your companies. */
  payer: string
  kind: SponsorKind
  /** team:<id>, ath:<name>, event:<id> or patron:<name>. */
  target: string
  label: string
  yearly: number
  years: number
  /** Extra spend making the deal work: ads, hospitality, events. 0-2. */
  activation: number
  /** Official partner category. */
  category?: string
  /** The athlete got into trouble: the morals clause lets you walk away for free. */
  scandal?: boolean
  /** Fame of the athlete or reach of the event, 0-100. */
  reach: number
  /** Patron deals: the athlete you back and your share of what they win. */
  backed?: Backed
  share?: number
  /** What the patron deal has paid you back so far. */
  returned?: number
}

export const sponsorshipsOf = (s: GameState) => s.sponsorships ?? []
export const dealsOf = (s: GameState, payer: string) => sponsorshipsOf(s).filter((d) => d.payer === payer)

export const KIND_LABEL: Record<SponsorKind, string> = {
  partner: 'Official partner',
  patch: 'Jersey patch',
  naming: 'Naming rights',
  athlete: 'Brand ambassador',
  signature: 'Signature line',
  event: 'Title sponsor',
  patron: 'Patron',
}

/** Official partner categories, each one exclusive: a team has one official airline, one official bank. */
export const CATEGORIES = ['bank', 'airline', 'beer', 'car', 'insurance', 'sportsbook', 'phone', 'healthcare', 'energy drink', 'tech', 'hotel', 'fast food', 'apparel', 'crypto']

const LEAGUE_REACH: Record<string, number> = { football: 95, basketball: 80, baseball: 65, hockey: 50, soccer1: 90, soccer2: 35, soccer3: 15 }
const lkey = (t: { sport: Sport; division: number }) => (t.sport === 'soccer' ? `soccer${t.division}` : t.sport)

// ---------- What's on offer ----------

export interface TeamOffer {
  kind: 'partner' | 'patch' | 'naming'
  yearly: number
  years: number
  available: boolean
  why?: string
}

/** What a team will sell you this year. Patches and naming rights usually belong to someone already. */
export function teamOffers(s: GameState, teamId: string, payer: string): TeamOffer[] {
  const r = REAL_BY_ID[teamId]
  if (!r) return []
  const owned = sportsOf(s).teams.find((t) => t.realId === teamId)
  const rng = worldRng(s, WORLD.sponsors * 1000 + teamId.length * 13 + teamId.charCodeAt(1))
  const fans = owned?.fans ?? 55 + Math.min(30, Math.round(r.value / 2e8))
  const mkt = owned ? marketOf(owned) : Math.max(0.6, Math.min(2.2, Math.sqrt(r.value / avgValue(r.sport, r.division))))
  const base = { sport: r.sport, division: r.division, fans, titles: owned?.titles ?? 0 }
  const taken = (k: 'patch' | 'naming') => sponsorshipsOf(s).some((d) => d.target === `team:${teamId}` && d.kind === k) || (owned?.fo && owned.fo[k])
  const mine = sponsorshipsOf(s).filter((d) => d.target === `team:${teamId}` && d.payer === payer)
  const out: TeamOffer[] = []
  out.push({ kind: 'partner', yearly: Math.round(namingValue(base, mkt) * 0.3), years: rng.int(3, 5), available: !mine.some((d) => d.kind === 'partner') })
  const pv = patchValue(base, mkt)
  if (pv > 0) {
    const free = owned?.fo ? !taken('patch') : rng.chance(0.3) && !taken('patch')
    out.push({ kind: 'patch', yearly: pv, years: rng.int(3, 6), available: free, why: free ? undefined : owned?.fo ? 'Your team already sold its patch' : 'Another brand has the patch this year' })
  }
  const nv = namingValue(base, mkt)
  const freeName = owned?.fo ? !taken('naming') : rng.chance(0.12) && !taken('naming')
  out.push({
    kind: 'naming',
    yearly: nv,
    years: rng.int(10, 20),
    available: freeName,
    why: freeName ? undefined : owned?.fo ? 'The stadium already has a name sponsor' : 'The stadium name is under a long contract',
  })
  return out
}
const avgValue = (sport: Sport, division: number) => {
  const xs = REAL_TEAMS.filter((t) => t.sport === sport && t.division === division)
  return xs.reduce((sum, t) => sum + t.value, 0) / Math.max(1, xs.length)
}

export type PatronSport = 'golf' | 'tennis' | 'f1' | 'boxing' | 'mma' | 'chess'
const ATH_SPORTS: { sport: string; label: string }[] = [
  { sport: 'football', label: 'NFL quarterback' },
  { sport: 'basketball', label: 'NBA guard' },
  { sport: 'basketball', label: 'NBA forward' },
  { sport: 'baseball', label: 'MLB slugger' },
  { sport: 'soccer', label: 'Premier League striker' },
  { sport: 'tennis', label: 'tennis star' },
  { sport: 'golf', label: 'PGA Tour golfer' },
  { sport: 'f1', label: 'F1 driver' },
  { sport: 'mma', label: 'UFC champion' },
  { sport: 'hockey', label: 'NHL center' },
  { sport: 'gymnastics', label: 'Olympic gymnast' },
  { sport: 'track', label: 'Olympic sprinter' },
]

export interface AthleteOffer {
  name: string
  what: string
  gender: 'male' | 'female'
  fame: number
  yearly: number
  years: number
  /** Big enough to carry their own product line. */
  signature: boolean
}

/** Athletes whose agents are taking calls this year. */
export function athleteMarket(s: GameState): AthleteOffer[] {
  const rng = worldRng(s, WORLD.sponsors)
  const used = new Set(sponsorshipsOf(s).map((d) => d.target))
  const out: AthleteOffer[] = []
  for (let i = 0; i < 8; i++) {
    const a = rng.pick(ATH_SPORTS)
    const gender: 'male' | 'female' = a.sport === 'tennis' || a.sport === 'gymnastics' || a.sport === 'track' || a.sport === 'golf' ? (rng.chance(0.5) ? 'female' : 'male') : 'male'
    const name = `${randomFirst(gender, () => rng.next())} ${randomLast(() => rng.next())}`
    const fame = rng.int(40, 98)
    out.push({ name, what: a.label, gender, fame, yearly: athleteFee(fame), years: rng.int(2, 5), signature: fame >= 82 })
  }
  return out.filter((a) => !used.has(`ath:${a.name}`))
}
/** Brand ambassadors: a few hundred thousand for a rising name, tens of millions for a global icon. */
export const athleteFee = (fame: number) => Math.round(((fame / 10) ** 3.4 / 1000) * 1.6e6) * 1

export interface EventDef {
  id: string
  label: string
  sport: string
  yearly: number
  reach: number
  /** The name it takes: {brand} is filled in. */
  title: string
}
export const EVENTS: EventDef[] = [
  { id: 'pga', label: 'A PGA Tour stop', sport: 'golf', yearly: 12e6, reach: 55, title: 'The {brand} Championship' },
  { id: 'lpga', label: 'An LPGA Tour event', sport: 'golf', yearly: 3e6, reach: 30, title: 'The {brand} LPGA Classic' },
  { id: 'atp', label: 'An ATP 500 tennis tournament', sport: 'tennis', yearly: 5e6, reach: 40, title: 'The {brand} Open' },
  { id: 'wta', label: 'A WTA 500 tennis tournament', sport: 'tennis', yearly: 3e6, reach: 32, title: 'The {brand} Classic' },
  { id: 'bowl', label: 'A college football bowl game', sport: 'football', yearly: 8e6, reach: 50, title: 'The {brand} Bowl' },
  { id: 'marathon', label: 'A big-city marathon', sport: 'track', yearly: 6e6, reach: 40, title: 'The {brand} City Marathon' },
  { id: 'gp', label: 'A Formula 1 Grand Prix', sport: 'f1', yearly: 25e6, reach: 75, title: 'The Formula 1 {brand} Grand Prix' },
  { id: 'ufc', label: 'A UFC pay-per-view card', sport: 'mma', yearly: 4e6, reach: 45, title: 'UFC presented by {brand}' },
  { id: 'chess', label: 'A grand chess tour event', sport: 'chess', yearly: 1.5e6, reach: 20, title: 'The {brand} Chess Classic' },
  { id: 'esports', label: 'An esports world championship', sport: 'esports', yearly: 3e6, reach: 35, title: 'The {brand} World Finals' },
  { id: 'youth', label: 'A youth sports national championship', sport: 'youth', yearly: 1e6, reach: 15, title: 'The {brand} Youth Nationals' },
]

/** Young athletes looking for a backer: you pay their way, they pay you a share of what they win later. */
export interface PatronOffer {
  name: string
  sport: PatronSport
  age: number
  /** What the coaches say. Real talent is hidden somewhere around it. */
  rated: number
  yearly: number
  share: number
}
const PATRON_COST: Record<PatronSport, number> = { golf: 150_000, tennis: 200_000, f1: 2_500_000, boxing: 80_000, mma: 60_000, chess: 40_000 }
export function patronMarket(s: GameState): PatronOffer[] {
  const rng = worldRng(s, WORLD.sponsors + 7)
  const used = new Set(sponsorshipsOf(s).map((d) => d.target))
  const sports = Object.keys(PATRON_COST) as PatronSport[]
  const out: PatronOffer[] = []
  for (let i = 0; i < 5; i++) {
    const sport = rng.pick(sports)
    const gender = sport === 'golf' || sport === 'tennis' || sport === 'chess' ? (rng.chance(0.5) ? 'female' : 'male') : 'male'
    const rated = rng.int(45, 80)
    out.push({
      name: `${randomFirst(gender, () => rng.next())} ${randomLast(() => rng.next())}`,
      sport,
      age: sport === 'f1' ? rng.int(15, 18) : rng.int(14, 19),
      rated,
      yearly: Math.round(PATRON_COST[sport] * (0.7 + rated / 150)),
      share: Math.round(rng.float(0.1, 0.25) * 100) / 100,
    })
  }
  return out.filter((p) => !used.has(`patron:${p.name}`))
}

// ---------- What a deal does for a company ----------

/** Effectiveness per dollar by kind: naming and patches get seen most, ambassadors depend on fame. */
const EFF: Record<SponsorKind, number> = { partner: 0.8, patch: 1.1, naming: 1, athlete: 1, signature: 1.4, event: 0.8, patron: 0 }
export const activationCost = (d: Sponsorship) => Math.round(d.yearly * 0.5 * d.activation)
/** The category each kind of company fits as an official partner. A fitting deal works much harder. */
export const FIT: Partial<Record<BusinessType, string>> = {
  bank: 'bank',
  airline: 'airline',
  brewery: 'beer',
  automaker: 'car',
  car_dealership: 'car',
  insurance: 'insurance',
  telecom: 'phone',
  medical_clinic: 'healthcare',
  pharma: 'healthcare',
  tech_startup: 'tech',
  cloud: 'tech',
  ai_lab: 'tech',
  game_studio: 'tech',
  hotel: 'hotel',
  restaurant: 'fast food',
  food_truck: 'fast food',
  franchise: 'fast food',
  coffee_shop: 'fast food',
  retail_store: 'apparel',
}
/** Companies that sell to other companies win work in the suite, not on the jersey. */
export const B2B = new Set<BusinessType>([
  'law_firm',
  'accounting_firm',
  'bank',
  'hedge_fund',
  'private_equity',
  'defense',
  'construction',
  'real_estate_firm',
  'logistics',
  'cloud',
  'insurance',
  'oil_gas',
  'trucking',
  'factory',
])
export const fits = (b: Business, d: Sponsorship) => d.kind === 'partner' && !!d.category && FIT[b.type] === d.category
const dealPower = (d: Sponsorship, b: Business) => {
  // Consumers see the logo; business clients come for the suite and the dinner after.
  const audience = B2B.has(b.type) ? 0.35 + d.activation * 0.55 : 1 + d.activation * 0.45
  return d.yearly * EFF[d.kind] * (0.4 + d.reach / 100) * audience * (fits(b, d) ? 1.6 : 1) * (d.scandal ? 0.2 : 1)
}

/** Sponsorship lifts demand: spend 2% of revenue well and sales rise about 3%, with diminishing returns past that. */
export function sponsorLift(s: GameState, b: Business): number {
  const deals = dealsOf(s, b.id)
  if (!deals.length) return 1
  const rev = Math.max(1, b.lastYear?.revenue || 1)
  const x = (deals.reduce((sum, d) => sum + dealPower(d, b), 0) / rev) * 1.5
  const cap = 0.12
  return 1 + cap * (1 - Math.exp(-x / cap))
}
/** What a company pays this year for its deals and the activation around them. */
export const sponsorCost = (s: GameState, b: Business) => dealsOf(s, b.id).reduce((sum, d) => sum + d.yearly + activationCost(d), 0)
export const sponsorRep = (s: GameState, b: Business) => Math.min(3, dealsOf(s, b.id).filter((d) => !d.scandal).length) - dealsOf(s, b.id).filter((d) => d.scandal).length * 2
/** Rough sales gained per year, for the deals list. */
export const liftDollars = (s: GameState, b: Business) => Math.round((sponsorLift(s, b) - 1) * (b.lastYear?.revenue ?? 0))

// ---------- The yearly cycle ----------

/** Charges personal deals, grows the athletes you back and pays your share of their winnings. */
export function sponsorTick(s: GameState, rng: Rng): { cost: number; income: number } {
  const list = s.sponsorships
  if (!list?.length) return { cost: 0, income: 0 }
  let cost = 0
  let income = 0
  for (const d of list) {
    if (d.payer === 'me') cost += d.yearly + activationCost(d)
    if (d.kind === 'patron' && d.backed) {
      const p = d.backed
      p.age += 1
      p.skill = clamp(p.skill + rng.int(-2, 6) - (p.age > 30 ? 3 : 0))
      if (!p.pro && p.skill >= 72 && p.age >= 17) {
        p.pro = true
        addLog(s, `${p.name}, the ${PATRON_LABEL[p.sport]} you back, turned pro.`, 'good')
      }
      if (p.pro) {
        p.earned = Math.round(Math.max(0, p.skill - 65) ** 2.3 * PRIZE[p.sport] * rng.float(0.6, 1.4))
        const mine = Math.round(p.earned * (d.share ?? 0))
        income += mine
        d.returned = (d.returned ?? 0) + mine
      }
    }
    if ((d.kind === 'athlete' || d.kind === 'signature') && !d.scandal && rng.chance(0.04)) {
      d.scandal = true
      addLog(s, `${d.label.split(':')[0]} is in the news for the wrong reasons. The morals clause lets you drop the deal for free.`, 'bad')
    }
    d.years -= 1
  }
  for (const d of list.filter((x) => x.years <= 0)) {
    // Patron deals keep paying while the athlete is pro, up to 10 more years.
    if (d.kind === 'patron' && d.backed?.pro && d.years > -10) continue
    addLog(s, `${KIND_LABEL[d.kind]} deal ended: ${d.label}.`, 'neutral')
  }
  s.sponsorships = list.filter((d) => d.years > 0 || (d.kind === 'patron' && d.backed?.pro && d.years > -10))
  // Patron deals past their paid years cost nothing more.
  for (const d of s.sponsorships) if (d.kind === 'patron' && d.years <= 0) d.yearly = 0
  // Big personal deals make you known.
  const mine = s.sponsorships.filter((d) => d.payer === 'me' && d.kind !== 'patron')
  if (mine.length) s.renown.fame = clamp(s.renown.fame + Math.min(3, mine.length))
  return { cost, income }
}
const PATRON_LABEL: Record<PatronSport, string> = { golf: 'golfer', tennis: 'tennis player', f1: 'driver', boxing: 'boxer', mma: 'fighter', chess: 'chess player' }
const PRIZE: Record<PatronSport, number> = { golf: 4000, tennis: 4000, f1: 12000, boxing: 5000, mma: 1500, chess: 300 }

// ---------- Actions ----------

export type SponsorAction =
  | { type: 'sp_team'; payer: string; teamId: string; kind: 'partner' | 'patch' | 'naming'; category?: string }
  | { type: 'sp_athlete'; payer: string; name: string; signature: boolean }
  | { type: 'sp_event'; payer: string; eventId: string }
  | { type: 'sp_patron'; name: string }
  | { type: 'sp_activate'; id: string; level: number }
  | { type: 'sp_drop'; id: string }

export const SPONSOR_TYPES: string[] = ['sp_team', 'sp_athlete', 'sp_event', 'sp_patron', 'sp_activate', 'sp_drop']
export const sponsorKey = (a: SponsorAction): string | null => (a ? null : null)

export const payerName = (s: GameState, payer: string) => (payer === 'me' ? 'You' : (s.businesses.find((b) => b.id === payer)?.name ?? 'A company'))
const brandOf = (s: GameState, payer: string) => (payer === 'me' ? s.character.lastName : payerName(s, payer))
/** Breaking a deal early costs a year's fee, unless the morals clause applies. */
export const dropCost = (d: Sponsorship) => (d.scandal || d.kind === 'patron' ? 0 : d.yearly)

export function sponsorAction(s: GameState, rng: Rng, a: SponsorAction): Outcome | null {
  if (a.type !== 'sp_patron' && a.type !== 'sp_activate' && a.type !== 'sp_drop' && a.payer !== 'me' && !s.businesses.some((b) => b.id === a.payer)) return null
  const add = (d: Omit<Sponsorship, 'id' | 'activation'>) => (g: GameState) => void (g.sponsorships ??= []).push({ ...d, id: newId(g, 'sp'), activation: 0 })
  switch (a.type) {
    case 'sp_team': {
      const r = REAL_BY_ID[a.teamId]
      const o = teamOffers(s, a.teamId, a.payer).find((x) => x.kind === a.kind)
      if (!r || !o || !o.available) return null
      if (a.kind === 'partner' && !a.category) return null
      if (a.kind === 'partner' && sponsorshipsOf(s).some((d) => d.target === `team:${a.teamId}` && d.category === a.category))
        return { text: `The ${r.name} already have an official ${a.category} partner.`, tone: 'bad' }
      const first = a.payer === 'me' ? o.yearly : 0
      if (s.money < first) return null
      const owned = sportsOf(s).teams.find((t) => t.realId === a.teamId)
      // Paying yourself to sponsor your own team would just move money between your pockets.
      if (owned && a.payer === 'me') return { text: `You already own the ${r.name}. Put a company's name on them instead; that money lands in the team's books.`, tone: 'neutral' }
      const brand = brandOf(s, a.payer)
      const label =
        a.kind === 'partner'
          ? `${r.name}: official ${a.category} partner`
          : a.kind === 'patch'
            ? `${r.name} ${r.sport === 'soccer' ? 'shirt' : 'jersey'} patch`
            : `${brand} ${leagueVenue(r.sport)}, home of the ${r.name}`
      const related = owned && a.payer !== 'me'
      return {
        text:
          `${payerName(s, a.payer)} signed ${a.kind === 'naming' ? `naming rights to the ${r.name}' stadium` : a.kind === 'patch' ? `the ${r.name} ${r.sport === 'soccer' ? 'shirt sponsorship' : 'jersey patch'}` : `on as the ${r.name}' official ${a.category} partner`}: ${fmtMoney(o.yearly)} a year for ${o.years} years.` +
          (related ? ` It's a related-party deal between two things you own, so it has to be at the market price, and it is. The money lands in the team's books.` : '') +
          (a.payer === 'me' ? ' You pay it yourself.' : ''),
        tone: 'good',
        apply: (g) => {
          add({ payer: a.payer, kind: a.kind, target: `team:${a.teamId}`, label, yearly: o.yearly, years: o.years, category: a.category, reach: LEAGUE_REACH[lkey(r)] })(g)
          const t = sportsOf(g).teams.find((x) => x.realId === a.teamId)
          if (a.kind === 'naming' && t) {
            if (t.fo) t.fo.oldName = t.stadium.name
            t.stadium.name = `${brand} ${leagueVenue(r.sport)}`
          }
          if (a.payer === 'me') g.renown.fame = clamp(g.renown.fame + 2)
        },
      }
    }
    case 'sp_athlete': {
      const o = athleteMarket(s).find((x) => x.name === a.name)
      if (!o || (a.signature && !o.signature)) return null
      const yearly = Math.round(o.yearly * (a.signature ? 1.6 : 1))
      if (a.payer === 'me' && s.money < yearly) return null
      return {
        text: a.signature
          ? `${payerName(s, a.payer)} signed ${o.name}, the ${o.what}, to a signature line: their own products with ${brandOf(s, a.payer)}. ${fmtMoney(yearly)} a year for ${o.years} years, plus a cut of every sale goes to them.`
          : `${o.name}, the ${o.what}, is now ${a.payer === 'me' ? 'your' : `${payerName(s, a.payer)}'s`} brand ambassador: ${fmtMoney(yearly)} a year for ${o.years} years.`,
        tone: 'good',
        apply: add({ payer: a.payer, kind: a.signature ? 'signature' : 'athlete', target: `ath:${o.name}`, label: `${o.name}: ${o.what}`, yearly, years: o.years, reach: o.fame }),
      }
    }
    case 'sp_event': {
      const e = EVENTS.find((x) => x.id === a.eventId)
      if (!e || sponsorshipsOf(s).some((d) => d.target === `event:${e.id}`)) return null
      if (a.payer === 'me' && s.money < e.yearly) return null
      const title = e.title.replace('{brand}', brandOf(s, a.payer))
      return {
        text: `${title}. ${payerName(s, a.payer)} became title sponsor for ${fmtMoney(e.yearly)} a year, 4 years. Your name is on the trophy and all over the broadcast.`,
        tone: 'good',
        apply: (g) => {
          add({ payer: a.payer, kind: 'event', target: `event:${e.id}`, label: title, yearly: e.yearly, years: 4, reach: e.reach })(g)
          if (a.payer === 'me') {
            g.renown.fame = clamp(g.renown.fame + 3)
            g.renown.image = clamp(g.renown.image + 2)
          }
        },
      }
    }
    case 'sp_patron': {
      const o = patronMarket(s).find((x) => x.name === a.name)
      if (!o || s.money < o.yearly) return null
      const skill = clamp(o.rated + rng.int(-12, 12))
      return {
        text: `You're backing ${o.name}, a ${o.age}-year-old ${PATRON_LABEL[o.sport]}: ${fmtMoney(o.yearly)} a year for coaching, travel${o.sport === 'f1' ? ' and a race seat' : ''}. If they make it, you get ${Math.round(o.share * 100)}% of their winnings for 10 years.`,
        tone: 'good',
        apply: add({
          payer: 'me',
          kind: 'patron',
          target: `patron:${o.name}`,
          label: `${o.name} (${PATRON_LABEL[o.sport]})`,
          yearly: o.yearly,
          years: 6,
          reach: 0,
          share: o.share,
          backed: { name: o.name, sport: o.sport, age: o.age, skill },
        }),
      }
    }
    case 'sp_activate': {
      const d = sponsorshipsOf(s).find((x) => x.id === a.id)
      if (!d || d.kind === 'patron' || a.level < 0 || a.level > 2 || a.level === d.activation) return null
      return {
        text: `${d.label}: ${['no extra activation', 'ads and hospitality around the deal', 'a full campaign around the deal'][a.level]}${a.level ? `, about ${fmtMoney(Math.round(d.yearly * 0.5 * a.level))} a year more` : ''}.`,
        tone: 'neutral',
        apply: (g) => void (g.sponsorships!.find((x) => x.id === a.id)!.activation = a.level),
      }
    }
    case 'sp_drop': {
      const d = sponsorshipsOf(s).find((x) => x.id === a.id)
      if (!d) return null
      const fee = dropCost(d)
      const fromMe = d.payer === 'me' ? fee : 0
      if (s.money < fromMe) return null
      return {
        text: `${payerName(s, d.payer)} ended the deal: ${d.label}.${fee ? ` Breaking it early cost ${fmtMoney(fee)}.` : d.scandal ? ' The morals clause covered it.' : ''}`,
        tone: 'neutral',
        money: -fromMe,
        apply: (g) => {
          g.sponsorships = g.sponsorships!.filter((x) => x.id !== a.id)
          if (fee && d.payer !== 'me') {
            const b = g.businesses.find((x) => x.id === d.payer)
            if (b) b.cash -= fee
          }
          if (d.kind === 'naming') {
            const t = sportsOf(g).teams.find((x) => `team:${x.realId ?? x.id}` === d.target)
            if (t?.fo?.oldName) t.stadium.name = t.fo.oldName
          }
        },
      }
    }
  }
  return null
}

const leagueVenue = (sport: Sport) => ({ football: 'Stadium', basketball: 'Arena', baseball: 'Park', hockey: 'Center', soccer: 'Stadium' })[sport]

import { showbizBoost } from './perks'
import type { GameEvent } from './events'
import { mail } from './inbox'
import { askParents, mustAsk } from './parents'
import { afterTaxAt } from './money'
import { incomeTaxRate } from './places'
import type { Rng } from './rng'
import type { GameState, Outcome } from './types'
import { aOrAn, clamp, fmtMoney } from './util'

// ---------- Types ----------

export type Craft = 'music' | 'acting'
export type Genre = 'pop' | 'rock' | 'hiphop' | 'country' | 'rnb'
export type AgentTier = 'small' | 'top'
export type Release = 'single' | 'album'
export type Venue = 'bars' | 'clubs' | 'theaters' | 'arenas' | 'stadiums'
export type Role = 'commercial' | 'student_film' | 'tv_guest' | 'indie_film' | 'tv_series' | 'studio_film' | 'blockbuster'

export interface ShowCredit {
  age: number
  title: string
  /** Album, single, tour, or a kind of role. */
  kind: string
  /** 0-100 what critics thought. */
  rating: number
  /** What it paid you before tax. */
  earned: number
  note?: string
}

export interface ShowCareer {
  /** 0-100 how good you are. */
  skill: number
  fans: number
  /** 0-100 how much people are talking about you right now. */
  buzz: number
  agent?: AgentTier
  credits: ShowCredit[]
  /** Yearly royalties from old records, residuals from old roles. Fades over time. */
  royalties: number
  awards: string[]
  /** Music only. */
  genre?: Genre
  label?: { name: string; major: boolean }
  /** Acting only: a TV show you're a regular on. */
  series?: { title: string; pay: number; yearsLeft: number }
  /** Things done this year that earn an award nomination. */
  best?: number
}

export interface Showbiz {
  music?: ShowCareer
  acting?: ShowCareer
}

// ---------- Catalog ----------

export const CRAFT_NAMES: Record<Craft, string> = { music: 'Music', acting: 'Acting' }
export const GENRES: Record<Genre, string> = { pop: 'Pop', rock: 'Rock', hiphop: 'Hip-hop', country: 'Country', rnb: 'R&B' }

/** Career titles by fans. */
const TIERS: Record<Craft, { fans: number; title: string }[]> = {
  music: [
    { fans: 0, title: 'Aspiring Singer' },
    { fans: 5_000, title: 'Local Musician' },
    { fans: 100_000, title: 'Rising Artist' },
    { fans: 2_000_000, title: 'Pop Star' },
    { fans: 30_000_000, title: 'Music Legend' },
  ],
  acting: [
    { fans: 0, title: 'Aspiring Actor' },
    { fans: 5_000, title: 'Working Actor' },
    { fans: 200_000, title: 'TV Actor' },
    { fans: 3_000_000, title: 'Movie Star' },
    { fans: 25_000_000, title: 'A-List Star' },
  ],
}

export const AGENTS: Record<AgentTier, { label: string; cut: number; boost: number; minFans: number; blurb: string }> = {
  small: { label: 'Small agency', cut: 0.1, boost: 0.08, minFans: 0, blurb: 'Gets you into rooms you would never find on your own.' },
  top: { label: 'Top Hollywood agency', cut: 0.15, boost: 0.2, minFans: 200_000, blurb: 'The best scripts and the biggest stages. Takes 15%.' },
}

export const RELEASES: Record<Release, { label: string; cost: number; years: number }> = {
  single: { label: 'Single', cost: 5_000, years: 0 },
  album: { label: 'Album', cost: 60_000, years: 0 },
}

export const VENUES: Record<Venue, { label: string; minFans: number; seats: number; ticket: number; nights: number; health: number }> = {
  bars: { label: 'Bars and open mics', minFans: 0, seats: 60, ticket: 10, nights: 40, health: 0 },
  clubs: { label: 'Club tour', minFans: 20_000, seats: 600, ticket: 30, nights: 40, health: -3 },
  theaters: { label: 'Theater tour', minFans: 300_000, seats: 2_500, ticket: 60, nights: 45, health: -5 },
  arenas: { label: 'Arena tour', minFans: 3_000_000, seats: 15_000, ticket: 110, nights: 50, health: -8 },
  stadiums: { label: 'Stadium tour', minFans: 20_000_000, seats: 50_000, ticket: 150, nights: 40, health: -10 },
}

interface RoleDef {
  label: string
  minAge: number
  /** Base fee, scaled up by how famous you are. */
  fee: number
  /** 0-1 how hard it is to land. */
  difficulty: number
  /** Needed to even get the audition. */
  minFans: number
  agent?: boolean
  fans: number
}
export const ROLES: Record<Role, RoleDef> = {
  commercial: { label: 'Commercial', minAge: 5, fee: 3_000, difficulty: 0.2, minFans: 0, fans: 500 },
  student_film: { label: 'Student film', minAge: 16, fee: 500, difficulty: 0.1, minFans: 0, fans: 300 },
  tv_guest: { label: 'TV guest spot', minAge: 8, fee: 12_000, difficulty: 0.4, minFans: 1_000, fans: 15_000 },
  indie_film: { label: 'Indie film', minAge: 12, fee: 40_000, difficulty: 0.45, minFans: 5_000, fans: 60_000 },
  tv_series: { label: 'TV series regular', minAge: 10, fee: 400_000, difficulty: 0.55, minFans: 50_000, agent: true, fans: 600_000 },
  studio_film: { label: 'Studio film', minAge: 12, fee: 1_500_000, difficulty: 0.6, minFans: 300_000, agent: true, fans: 2_000_000 },
  blockbuster: { label: 'Blockbuster lead', minAge: 18, fee: 12_000_000, difficulty: 0.65, minFans: 3_000_000, agent: true, fans: 8_000_000 },
}

const LABELS = { indie: ['Basement Tapes', 'Velvet Static', 'Paper Moon Records', 'Northbound'], major: ['Apex Music Group', 'Starline Records', 'Monarch Sound', 'Universal Echo'] }
const WORDS = ['Midnight', 'Gold', 'Neon', 'Wild', 'Paper', 'Silver', 'Broken', 'Electric', 'Summer', 'Ghost', 'Velvet', 'Lonely', 'Static', 'Ocean']
const NOUNS = ['Hearts', 'Highway', 'Dreams', 'Fire', 'Skyline', 'Echoes', 'Rain', 'City', 'Kings', 'Letters', 'Roses', 'Signals']
const SHOWS = ['Precinct', 'Mercy General', 'The Firm', 'Hollow Creek', 'Night Shift', 'Kingdom', 'The Heights', 'Blue Harbor']
const FILMS = ['Last Light', 'Iron Coast', 'The Long Road', 'Afterglow', 'Red Horizon', 'Quiet Storm', 'Glass Empire', 'Undertow']
const title = (rng: Rng) => `${rng.pick(WORDS)} ${rng.pick(NOUNS)}`

// ---------- State ----------

const newCareer = (s: GameState, craft: Craft): ShowCareer => ({
  // Looks help on screen; a good voice is mostly practice.
  skill: clamp(craft === 'acting' ? 10 + s.stats.looks / 5 : 10 + s.stats.smarts / 10),
  fans: 0,
  buzz: 0,
  credits: [],
  royalties: 0,
  awards: [],
})
export const showbizOf = (s: GameState): Showbiz => s.showbiz ?? {}
export const careerOf = (s: GameState, craft: Craft) => showbizOf(s)[craft]
const ensure = (g: GameState, craft: Craft): ShowCareer => {
  const sb = (g.showbiz ??= {})
  return (sb[craft] ??= newCareer(g, craft))
}

export function tierOf(c: ShowCareer, craft: Craft): number {
  let t = 0
  TIERS[craft].forEach((x, i) => {
    if (c.fans >= x.fans) t = i
  })
  return t
}
export const showTitle = (c: ShowCareer, craft: Craft) => TIERS[craft][tierOf(c, craft)].title

/** Practice from school clubs and the like. */
export function trainSkill(g: GameState, craft: Craft, amount: number) {
  const c = ensure(g, craft)
  // Harder to improve the better you get.
  c.skill = clamp(c.skill + amount * (1.2 - c.skill / 120))
}

/** The fee after the agent's cut and tax. */
function takeHome(s: GameState, c: ShowCareer, gross: number) {
  const cut = c.agent ? AGENTS[c.agent].cut : 0
  return afterTaxAt(Math.round(gross * (1 - cut)), incomeTaxRate(s))
}
const earn = (gross: number) => (g: GameState) => void (g.lastYear.income += gross)

/** Bigger names get bigger paychecks. */
const starPower = (c: ShowCareer) => 1 + Math.log10(1 + c.fans / 10_000)

// ---------- Actions ----------

export function takeLessons(s: GameState, rng: Rng, craft: Craft, approved = false): Outcome | null {
  if (!approved && s.character.age >= 6 && mustAsk(s)) return askParents(s, craft === 'music' ? 'music_lessons' : 'acting_lessons')
  const kid = s.character.age < 18
  const cost = kid ? 0 : 2_000
  if (s.character.age < 6 || s.money < cost) return null
  const gain = rng.int(5, 9)
  const what = craft === 'music' ? 'singing lessons' : 'acting classes'
  return {
    text: kid ? `You started ${what} and you're getting better.` : `You took ${what} for ${fmtMoney(cost)}.`,
    tone: 'good',
    money: -cost,
    stats: { happiness: 1 },
    apply: (g) => trainSkill(g, craft, gain),
  }
}

export function practice(s: GameState, rng: Rng, craft: Craft): Outcome | null {
  if (s.character.age < 6) return null
  const gain = rng.int(2, 4)
  return {
    text: craft === 'music' ? 'You practiced singing every day this year.' : 'You worked on monologues in front of the mirror.',
    tone: 'good',
    apply: (g) => trainSkill(g, craft, gain),
  }
}

export function setGenre(s: GameState, genre: Genre): Outcome | null {
  if (s.character.age < 10) return null
  const old = careerOf(s, 'music')?.genre
  if (old === genre) return null
  return {
    text: old ? `You switched from ${GENRES[old]} to ${GENRES[genre]}. Some fans didn't follow you.` : `You're going to make ${GENRES[genre]} music.`,
    tone: 'neutral',
    apply: (g) => {
      const c = ensure(g, 'music')
      if (old) c.fans = Math.round(c.fans * 0.7)
      c.genre = genre
    },
  }
}

export function hireAgent(s: GameState, craft: Craft, tier: AgentTier | null): Outcome | null {
  const c = careerOf(s, craft)
  if (!c || s.character.age < 10 || c.agent === (tier ?? undefined)) return null
  if (tier && c.fans < AGENTS[tier].minFans) return null
  return {
    text: tier ? `You signed with ${aOrAn(AGENTS[tier].label.toLowerCase())}. They take ${AGENTS[tier].cut * 100}% of what you earn.` : 'You let your agent go.',
    tone: 'neutral',
    apply: (g) => {
      const x = ensure(g, craft)
      if (tier) x.agent = tier
      else delete x.agent
    },
  }
}

/** Shop a demo to record labels. */
export function seekLabel(s: GameState, rng: Rng): Outcome | null {
  const c = careerOf(s, 'music')
  if (!c || s.character.age < 13) return null
  const major = c.fans >= 50_000 || c.skill >= 70
  const p = clamp((c.skill - 40) * 1.2 + c.buzz / 3 + Math.log10(1 + c.fans) * 5 + (c.agent ? AGENTS[c.agent].boost * 100 : 0) + s.stats.looks / 10, 3, 85) / 100
  if (!rng.chance(p)) return { text: 'You sent your demo to every label in town. Nobody called back.', tone: 'bad', stats: { happiness: -3 } }
  const name = rng.pick(major ? LABELS.major : LABELS.indie)
  const advance = major ? Math.round(rng.int(150, 600) * 1000 * starPower(c)) : rng.int(5, 30) * 1000
  return {
    text: `${name} signed you to a record deal with a ${fmtMoney(advance)} advance!`,
    tone: 'good',
    money: takeHome(s, c, advance),
    stats: { happiness: 12 },
    apply: (g) => {
      ensure(g, 'music').label = { name, major }
      earn(advance)(g)
      mail(g, name, 'Welcome to the family', `We're thrilled to have you. Your advance of ${fmtMoney(advance)} has been wired. The studio is booked whenever you're ready to record.`, 'good')
    },
  }
}

export function leaveLabel(s: GameState): Outcome | null {
  const c = careerOf(s, 'music')
  if (!c?.label) return null
  return { text: `You walked away from ${c.label.name} to go independent.`, tone: 'neutral', apply: (g) => void delete ensure(g, 'music').label }
}

/** Puts out a single or an album. A label pays for it; unsigned artists pay themselves. */
export function release(s: GameState, rng: Rng, kind: Release): Outcome | null {
  const c = careerOf(s, 'music')
  if (!c || s.character.age < 12) return null
  const cost = c.label ? 0 : RELEASES[kind].cost
  if (s.money < cost) return null
  const name = title(rng)
  const rating = clamp(c.skill * 0.75 + rng.int(-15, 25))
  const marketing = c.label ? (c.label.major ? 3 : 1.5) : 1
  const reach = Math.max(c.fans, 2_000) * (0.4 + rating / 80) * marketing * (kind === 'album' ? 1.5 : 1) * rng.float(0.6, 1.6) * (1 + c.buzz / 100)
  // A rare hit goes viral far beyond your fan base.
  const viral = rating >= 70 && rng.chance(0.06 + c.buzz / 500)
  const listeners = Math.round(reach * (viral ? rng.int(8, 25) : 1))
  // Streams and sales: about a dollar per listener, less the label's share.
  const gross = Math.round(listeners * (kind === 'album' ? 1.6 : 0.6) * (c.label ? 0.25 : 0.8))
  const chart = chartPlace(listeners)
  const newFans = Math.round(listeners * (0.15 + rating / 400))
  return {
    text:
      `You released the ${kind} "${name}". ` +
      (chart ? `It hit #${chart} on the charts` : 'It barely charted') +
      `${viral ? ' after going viral' : ''}, earning ${fmtMoney(gross)}. Critics gave it ${rating}/100.`,
    tone: chart && chart <= 40 ? 'good' : rating < 40 ? 'bad' : 'neutral',
    money: takeHome(s, c, gross) - cost,
    stats: { happiness: chart && chart <= 10 ? 10 : 3 },
    apply: (g) => {
      const x = ensure(g, 'music')
      x.fans += Math.round(newFans * showbizBoost(g))
      x.buzz = clamp(x.buzz + (viral ? 40 : chart && chart <= 20 ? 20 : 5))
      x.royalties += Math.round(gross * 0.25)
      x.credits.push({ age: g.character.age, title: name, kind: RELEASES[kind].label, rating, earned: gross, note: chart ? `#${chart}` : undefined })
      x.best = Math.max(x.best ?? 0, rating + (chart && chart <= 5 ? 10 : 0))
      earn(gross)(g)
      g.renown.fame = clamp(g.renown.fame + (chart && chart <= 10 ? 6 : chart ? 2 : 0))
    },
  }
}

const chartPlace = (listeners: number) => (listeners < 50_000 ? null : Math.max(1, Math.min(100, Math.round(100 - Math.log10(listeners / 50_000) * 33))))

export function tour(s: GameState, rng: Rng, venue: Venue): Outcome | null {
  const c = careerOf(s, 'music')
  const v = VENUES[venue]
  if (!c || s.character.age < 14 || c.fans < v.minFans) return null
  const fill = Math.min(1, (0.3 + c.buzz / 150 + c.skill / 300) * rng.float(0.7, 1.2) * Math.max(0.4, Math.min(1.6, c.fans / Math.max(1, v.minFans * 3 || 2_000))))
  const gross = Math.round(v.seats * v.nights * v.ticket * fill * 0.5)
  const crew = venue === 'bars' ? 0 : Math.round(gross * 0.35)
  const net = gross - crew
  const ratingRoll = clamp(c.skill * 0.7 + rng.int(-10, 30))
  return {
    text: `Your ${v.label.toLowerCase()} played to ${Math.round(fill * 100)}% full houses and grossed ${fmtMoney(gross)}${crew ? ` (${fmtMoney(crew)} went to the crew and production)` : ''}.`,
    tone: fill >= 0.7 ? 'good' : fill < 0.4 ? 'bad' : 'neutral',
    money: takeHome(s, c, net),
    stats: { health: v.health, happiness: fill >= 0.7 ? 8 : -2 },
    apply: (g) => {
      const x = ensure(g, 'music')
      x.fans += Math.round(v.seats * v.nights * fill * 0.3)
      x.buzz = clamp(x.buzz + (fill >= 0.8 ? 8 : 2))
      trainSkill(g, 'music', 2)
      if (venue !== 'bars') x.credits.push({ age: g.character.age, title: `${v.label}`, kind: 'Tour', rating: ratingRoll, earned: net })
      earn(net)(g)
    },
  }
}

export function auditionProblem(s: GameState, role: Role): string | null {
  const r = ROLES[role]
  const c = careerOf(s, 'acting')
  if (s.character.age < r.minAge) return `Must be ${r.minAge}+`
  if ((c?.fans ?? 0) < r.minFans) return `Needs ${r.minFans.toLocaleString('en-US')}+ fans`
  if (r.agent && !c?.agent) return 'Needs an agent'
  if (role === 'tv_series' && c?.series) return 'Already on a show'
  return null
}

export function auditionChance(s: GameState, role: Role): number {
  const r = ROLES[role]
  const c = careerOf(s, 'acting') ?? newCareer(s, 'acting')
  const p = 0.85 - r.difficulty + (c.skill - 50) / 100 + (s.stats.looks - 50) / 250 + c.buzz / 400 + (c.agent ? AGENTS[c.agent].boost : 0)
  return Math.max(0.03, Math.min(0.9, p))
}

export function audition(s: GameState, rng: Rng, role: Role): Outcome | null {
  if (auditionProblem(s, role)) return null
  const r = ROLES[role]
  const c = careerOf(s, 'acting') ?? newCareer(s, 'acting')
  if (!rng.chance(auditionChance(s, role))) {
    return { text: `You auditioned for ${aOrAn(r.label.toLowerCase())} and didn't get the part.`, tone: 'bad', stats: { happiness: -3 }, apply: (g) => trainSkill(g, 'acting', 1) }
  }
  const show = role === 'tv_series' || role === 'tv_guest' ? rng.pick(SHOWS) : role === 'commercial' ? 'a commercial' : rng.pick(FILMS)
  const gross = Math.round(r.fee * starPower(c) * rng.float(0.8, 1.3))
  const rating = clamp(c.skill * 0.7 + rng.int(-10, 30))
  const hit = rating >= 75 && rng.chance(0.35)
  return {
    text:
      role === 'tv_series'
        ? `You were cast as a regular on "${show}" at ${fmtMoney(gross)} a season!`
        : role === 'commercial'
          ? `You booked a commercial and earned ${fmtMoney(gross)}.`
          : `You landed a part in the ${r.label.toLowerCase()} "${show}" for ${fmtMoney(gross)}. ${hit ? 'It was a smash hit!' : `Critics gave you ${rating}/100.`}`,
    tone: 'good',
    money: role === 'tv_series' ? 0 : takeHome(s, c, gross),
    stats: { happiness: 8 },
    apply: (g) => {
      const x = ensure(g, 'acting')
      x.fans += Math.round(r.fans * (hit ? 3 : 1) * (0.5 + rating / 100) * showbizBoost(g))
      x.buzz = clamp(x.buzz + (hit ? 30 : role === 'commercial' ? 1 : 8))
      trainSkill(g, 'acting', 2)
      if (role === 'tv_series') x.series = { title: show, pay: gross, yearsLeft: rng.int(1, 6) }
      else {
        x.royalties += Math.round(gross * 0.05)
        earn(gross)(g)
      }
      if (role !== 'commercial') x.credits.push({ age: g.character.age, title: show, kind: r.label, rating, earned: role === 'tv_series' ? 0 : gross, note: hit ? 'Hit' : undefined })
      if (role !== 'commercial' && role !== 'student_film') x.best = Math.max(x.best ?? 0, rating + (hit ? 8 : 0))
      g.renown.fame = clamp(g.renown.fame + (role === 'blockbuster' || role === 'studio_film' ? 5 : role === 'tv_series' ? 4 : 0))
      if (role === 'blockbuster' || role === 'studio_film' || role === 'tv_series')
        mail(g, 'Casting Office', `Offer: "${show}"`, `Congratulations! We'd love you for the part. Contracts are attached; your agent has the details.`, 'good')
    },
  }
}

export function quitShowbiz(s: GameState, craft: Craft): Outcome | null {
  const c = careerOf(s, craft)
  if (!c) return null
  return {
    text: craft === 'music' ? 'You stepped away from music. Your old songs still pay royalties.' : 'You retired from acting. Residuals still trickle in.',
    tone: 'neutral',
    apply: (g) => {
      const x = ensure(g, craft)
      x.fans = Math.round(x.fans * 0.6)
      x.buzz = 0
      delete x.series
      delete x.label
      x.skill = Math.min(x.skill, 60)
      g.flags[`${craft}_retired`] = true
    },
  }
}

// ---------- Yearly ----------

const AWARDS: Record<Craft, string[]> = { music: ['Grammy for Best New Artist', 'Grammy for Album of the Year', 'Grammy for Song of the Year'], acting: ['Emmy for Best Actor', 'Golden Globe', 'Academy Award for Best Actor'] }

/** Royalties, a running TV show, fading buzz and awards season. Returns income before tax. */
export function showbizTick(s: GameState, rng: Rng): number {
  const sb = s.showbiz
  if (!sb) return 0
  let income = 0
  for (const craft of ['music', 'acting'] as Craft[]) {
    const c = sb[craft]
    if (!c) continue
    income += Math.round(c.royalties * (c.agent ? 1 - AGENTS[c.agent].cut : 1))
    c.royalties = Math.round(c.royalties * 0.8)
    if (c.series) {
      income += Math.round(c.series.pay * (c.agent ? 1 - AGENTS[c.agent].cut : 1))
      c.fans += Math.round(c.series.pay * 0.5)
      c.series.yearsLeft -= 1
      c.credits.push({ age: s.character.age, title: c.series.title, kind: 'TV season', rating: clamp(c.skill * 0.7 + rng.int(0, 25)), earned: c.series.pay })
      if (c.series.yearsLeft <= 0) {
        mail(s, 'Network', `"${c.series.title}" has ended`, `After a great run, "${c.series.title}" won't be coming back. Thank you for everything.`, 'neutral')
        delete c.series
      } else c.series.pay = Math.round(c.series.pay * 1.1)
    }
    // Fame fades if you stop working; age catches up with pop stars.
    c.buzz = clamp(c.buzz * 0.6)
    c.fans = Math.round(c.fans * (s.character.age > 45 && craft === 'music' ? 0.94 : 0.97))
    if (c.fans > 1_000_000) s.renown.fame = clamp(s.renown.fame + Math.min(4, Math.log10(c.fans / 1_000_000) * 2 + 1))
    // Awards season looks at your best work this year.
    if (c.best && c.best >= 85 && rng.chance((c.best - 75) / 40)) {
      const award = rng.pick(AWARDS[craft])
      const won = rng.chance(0.3 + (c.best - 85) / 50)
      mail(s, craft === 'music' ? 'The Recording Academy' : 'The Academy', won ? `You won the ${award}` : `Nominated: ${award}`, won ? 'Congratulations on your win! The whole industry is talking about you.' : 'Congratulations on your nomination. Good luck on the night.', 'good')
      if (won) {
        c.awards.push(`${award} (age ${s.character.age})`)
        c.fans = Math.round(c.fans * 1.3)
        c.buzz = clamp(c.buzz + 30)
        s.renown.fame = clamp(s.renown.fame + 5)
        s.stats.happiness = clamp(s.stats.happiness + 10)
      }
    }
    delete c.best
  }
  return income
}

/** "Pop Star", "Movie Star" or null, for the sidebar. */
export function showOccupation(s: GameState): string | null {
  const sb = s.showbiz
  if (!sb) return null
  const opts = (['music', 'acting'] as Craft[])
    .map((k) => ({ k, c: sb[k] }))
    .filter((x): x is { k: Craft; c: ShowCareer } => !!x.c && !s.flags[`${x.k}_retired`] && (x.c.fans > 0 || x.c.credits.length > 0))
    .sort((a, b) => b.c.fans - a.c.fans)
  const top = opts[0]
  if (!top) return null
  return top.c.series ? `${showTitle(top.c, top.k)} on "${top.c.series.title}"` : showTitle(top.c, top.k)
}

// ---------- Events ----------

const famous = (s: GameState) => (['music', 'acting'] as Craft[]).map((k) => careerOf(s, k)).find((c) => c && c.fans >= 500_000)

export const SHOWBIZ_EVENTS: GameEvent[] = [
  {
    id: 'talent_show',
    minAge: 10,
    maxAge: 30,
    cooldown: 5,
    weight: 0.6,
    when: (s) => (careerOf(s, 'music')?.skill ?? 0) >= 35,
    text: () => 'A national TV talent show is holding open auditions in your city.',
    choices: [
      {
        label: 'Audition',
        resolve: (s, rng) => {
          const c = careerOf(s, 'music')!
          const p = (c.skill - 30) / 80 + s.stats.looks / 400
          if (rng.chance(p * 0.4)) {
            return {
              text: 'You won the whole show! America fell in love with your voice.',
              tone: 'good',
              money: 100_000,
              stats: { happiness: 20 },
              apply: (g) => {
                const x = ensure(g, 'music')
                x.fans += 3_000_000
                x.buzz = 90
                g.renown.fame = clamp(g.renown.fame + 15)
                mail(g, 'Starline Records', 'Record deal offer', 'We watched the finale. We want to sign you. Call us.', 'good')
              },
            }
          }
          if (rng.chance(p)) return { text: 'You made it to the live shows before getting voted off. Plenty of people noticed.', tone: 'good', stats: { happiness: 8 }, apply: (g) => void ((ensure(g, 'music').fans += 250_000), (ensure(g, 'music').buzz = 50)) }
          return { text: 'The judges cut you in the first round. One of them was brutal.', tone: 'bad', stats: { happiness: -8 } }
        },
      },
      { label: 'Not this year', resolve: () => ({ text: 'You skipped the talent show.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'paparazzi',
    minAge: 16,
    cooldown: 4,
    when: (s) => !!famous(s),
    text: () => 'Paparazzi caught you having a meltdown outside a restaurant. The video is everywhere.',
    choices: [
      { label: 'Apologize publicly', resolve: () => ({ text: 'You posted a heartfelt apology. Most fans forgave you.', tone: 'neutral', apply: (g) => void (g.renown.image = clamp(g.renown.image + 2)) }) },
      { label: 'Lean into it', resolve: (_s, rng) => (rng.chance(0.5) ? { text: 'You turned it into a meme. Your buzz went through the roof.', tone: 'good', apply: (g) => void (['music', 'acting'] as Craft[]).forEach((k) => g.showbiz?.[k] && (g.showbiz[k]!.buzz = clamp(g.showbiz[k]!.buzz + 25))) } : { text: 'It backfired. Sponsors dropped you.', tone: 'bad', apply: (g) => void (g.renown.image = clamp(g.renown.image - 8)) }) },
      { label: 'Ignore it', resolve: () => ({ text: 'You said nothing and the story moved on.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'stalker_fan',
    minAge: 16,
    cooldown: 10,
    weight: 0.4,
    when: (s) => !!famous(s),
    text: () => 'An obsessed fan has been showing up at your house.',
    choices: [
      { label: 'Get a restraining order', resolve: () => ({ text: 'The court ordered them to stay away. You sleep better now.', tone: 'neutral', money: -5_000 }) },
      { label: 'Hire more security', resolve: () => ({ text: 'Your new security team made sure they never got close again.', tone: 'good', money: -50_000 }) },
      { label: 'Talk to them', resolve: (_s, rng) => (rng.chance(0.7) ? { text: 'They cried, apologized and left. Strange, but harmless.', tone: 'neutral' } : { text: 'It went badly. They attacked you.', tone: 'bad', stats: { health: -20, happiness: -10 } }) },
    ],
  },
  {
    id: 'collab_offer',
    minAge: 16,
    cooldown: 4,
    weight: 0.6,
    when: (s) => (careerOf(s, 'music')?.fans ?? 0) >= 50_000,
    text: () => 'A huge star wants you to feature on their next single.',
    choices: [
      {
        label: 'Do it',
        resolve: (_s, rng) => ({
          text: 'The song blew up. Their fans are your fans now.',
          tone: 'good',
          apply: (g) => {
            const x = ensure(g, 'music')
            x.fans += rng.int(200, 900) * 1000
            x.buzz = clamp(x.buzz + 25)
          },
        }),
      },
      { label: 'Turn it down', resolve: () => ({ text: "You passed. You'd rather make it on your own.", tone: 'neutral' }) },
    ],
  },
  {
    id: 'typecast',
    minAge: 18,
    cooldown: 8,
    weight: 0.5,
    when: (s) => (careerOf(s, 'acting')?.credits.length ?? 0) >= 4,
    text: () => 'Casting directors only see you as one kind of character. Your agent says to take a risky dramatic role to break out.',
    choices: [
      {
        label: 'Take the risk',
        resolve: (s, rng) => {
          const skill = careerOf(s, 'acting')!.skill
          return rng.chance(skill / 120)
            ? { text: 'Your dramatic turn stunned the critics. Awards buzz started immediately.', tone: 'good', apply: (g) => void ((ensure(g, 'acting').best = 92), (ensure(g, 'acting').buzz = clamp(ensure(g, 'acting').buzz + 30))) }
            : { text: 'The film flopped and critics mocked your performance.', tone: 'bad', stats: { happiness: -8 }, apply: (g) => void (ensure(g, 'acting').buzz = 0) }
        },
      },
      { label: 'Play it safe', resolve: () => ({ text: 'You kept taking the roles you were offered. Steady work.', tone: 'neutral' }) },
    ],
  },
]

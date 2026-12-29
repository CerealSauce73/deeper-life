import { REAL_TEAMS, sportsOf, type Team } from './sports'
import { takeFromLeague, capProblem, gmSkill, marketOf, marketSalary, minSalary, playerValue, rosterOf, SPORT_RULES, type Pick, type Player, type Target } from './frontoffice'
import { Rng, mixSeed } from './rng'
import { randomFirst, randomLast } from './nameIdeas'
import { PEAK, yearOf } from './leaguestats'
import { toTarget } from './proleague'
import type { LeagueKey } from './sportsworld'
import type { GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'

const fclamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

// ---------- Trades with any team in the league, and free agents who weigh competing offers ----------

export type Mode = 'contend' | 'rebuild' | 'middle'
export const MODE_TEXT: Record<Mode, string> = {
  contend: 'Contending: wants proven players now, cares less about picks',
  rebuild: 'Rebuilding: wants picks and young players, will move veterans',
  middle: 'In the middle: fair value either way',
}

export interface PartnerTeam {
  players: Target[]
  picks: Pick[]
}

export interface TradeRecord {
  year: number
  partner: string
  got: string[]
  gave: string[]
}

const hash = (str: string) => {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619)
  return h >>> 0
}

const leagueKey = (t: Team): LeagueKey => (t.sport === 'soccer' ? (`soccer${t.division}` as LeagueKey) : (t.sport as LeagueKey))

/** The other teams in your league. */
export function partnerNames(t: Team): string[] {
  return REAL_TEAMS.filter((x) => x.sport === t.sport && x.division === t.division && x.name !== t.name && x.id !== t.realId).map((x) => x.name)
}

const strengthOf = (s: GameState, name: string) => {
  const real = REAL_TEAMS.find((x) => x.name === name)
  return (real && s.sportsWorld?.strength[real.id]) ?? 68
}

export function modeOf(s: GameState, name: string): Mode {
  const str = strengthOf(s, name)
  return str >= 74 ? 'contend' : str <= 62 ? 'rebuild' : 'middle'
}

/** A team's depth players and picks, the same every time you look until a trade or a new season changes them. */
export function buildPartner(s: GameState, t: Team, name: string, year = yearOf(s)): PartnerTeam {
  const rng = new Rng(mixSeed(s.worldSeed, hash(name), year, hash(t.id)))
  const r = SPORT_RULES[t.sport]
  const str = strengthOf(s, name)
  const spread = [4, 1, -1, -3, -5, -7, -9, -11, -13]
  const positions = [...r.positions].sort(() => rng.next() - 0.5).slice(0, 9)
  const players: Target[] = positions.map((pos, i) => {
    const age = rng.int(21, 34)
    const rating = clamp(str + spread[i] + rng.int(-4, 4), 45, 90)
    return {
      id: `x${hash(name) % 100000}-${year}-${i}`,
      name: `${randomFirst('male', () => rng.next())} ${randomLast(() => rng.next())}`,
      pos,
      age,
      rating,
      potential: clamp(rating + Math.max(0, PEAK[t.sport] - age) * rng.int(1, 3), rating, 99),
      salary: marketSalary(t, rating, age),
      years: rng.int(1, 5),
      ntc: rating >= 84 && age >= 28 && rng.chance(0.35) ? true : undefined,
      team: name,
    }
  })
  const picks: Pick[] = r.draft ? [1, 2].flatMap((k) => [1, 2].map((round) => ({ year: year + k, round: round as 1 | 2, from: name }))) : []
  return { players, picks }
}

/** League stars on a team: real names, followed by the league all year. */
function starsOn(s: GameState, t: Team, name: string): Target[] {
  const book = s.sportsWorld?.books?.[leagueKey(t)]
  const taken = new Set(t.fo?.taken ?? [])
  const year = yearOf(s)
  return (book?.stars ?? [])
    .filter((st) => st.team === name && !taken.has(st.name))
    .map((st) => {
      const age = year - st.born
      const h = hash(st.name)
      return {
        id: `star:${st.name}`,
        name: st.name,
        pos: st.pos,
        age,
        rating: st.rating,
        potential: Math.max(st.rating, Math.min(99, st.rating + Math.max(0, PEAK[t.sport] - age))),
        salary: Math.round(marketSalary(t, st.rating, age) * 1.1),
        years: 1 + (h % 5),
        ntc: st.rating >= 88 && age >= 27 && h % 3 === 0 ? true : undefined,
        team: name,
        stats: st.last ? [st.last] : undefined,
        career: st.career,
        awards: st.awards,
      }
    })
}

/** Everything a team could trade: its stars, its other players and its picks. */
export function partnerOf(s: GameState, t: Team, name: string): PartnerTeam {
  const kept = t.fo?.league?.teams[name]
  const L = s.sportsWorld?.pro?.[t.sport]
  if (L) {
    // The real roster, minus anyone who already joined you, plus anyone you sent them this year.
    const gone = new Set([...(t.fo?.takenIds ?? []), ...(t.fo?.players ?? []).map((p) => p.id)])
    const year = yearOf(s)
    const roster = L.players.filter((p) => p.team === name && !gone.has(`lp:${p.id}`)).map((p) => toTarget(L, p, year))
    const players = [...roster, ...(kept?.players ?? [])].sort((a, b) => b.rating - a.rating).slice(0, 18)
    return { players, picks: kept?.picks ?? buildPartner(s, t, name).picks }
  }
  const base = kept ?? buildPartner(s, t, name)
  return { players: [...starsOn(s, t, name), ...base.players].sort((a, b) => b.rating - a.rating), picks: base.picks }
}

/** Every season: other teams' players age, deals run out and new faces arrive. */
export function ageLeague(s: GameState, t: Team, rng: Rng) {
  const fo = t.fo
  if (!fo) return
  const year = yearOf(s)
  const league = (fo.league ??= { year, teams: {} })
  if (s.sportsWorld?.pro?.[t.sport]) {
    // Rosters live in the league; only picks age here. Players you sent stay until the league picks them up.
    const teams = { ...league.teams }
    for (const name of partnerNames(t)) {
      const cur = teams[name] ?? { players: [], picks: buildPartner(s, t, name, year).picks }
      const fresh = buildPartner(s, t, name, year + 1)
      teams[name] = { players: cur.players, picks: cur.picks.filter((p) => p.year > year).concat(fresh.picks.filter((p) => p.year === year + 3 && !cur.picks.some((x) => x.year === p.year && x.round === p.round && x.from === p.from))) }
    }
    fo.league = { year, teams: { ...league.teams, ...teams } }
    return
  }
  for (const name of partnerNames(t)) {
    const cur = league.teams[name] ?? buildPartner(s, t, name, year)
    const fresh = buildPartner(s, t, name, year + 1)
    const players: Target[] = []
    for (const p of cur.players) {
      const age = p.age + 1
      const peak = PEAK[t.sport]
      const rating = clamp(age <= peak ? p.rating + rng.int(0, 3) : age > peak + 3 ? p.rating - rng.int(1, 4) : p.rating + rng.int(-2, 2), 40, 92)
      const years = p.years - 1
      if (age >= 36 || (years <= 0 && rng.chance(0.5))) continue
      players.push({ ...p, age, rating, years: years <= 0 ? rng.int(1, 4) : years, salary: years <= 0 ? marketSalary(t, rating, age) : p.salary })
    }
    for (const p of fresh.players) if (players.length < 9) players.push(p)
    const picks = cur.picks.filter((p) => p.year > year).concat(fresh.picks.filter((p) => p.year === year + 3 && !cur.picks.some((x) => x.year === p.year && x.round === p.round && x.from === p.from)))
    league.teams[name] = { players, picks }
  }
  league.year = year
}

// ---------- Trade check ----------

export const pickKey = (p: Pick) => `pick:${p.year}:${p.round}:${p.from ?? ''}`
export const pickText = (p: Pick, mine?: string) => `${p.year} ${p.round === 1 ? '1st' : '2nd'}${p.from && p.from !== mine ? ` (${p.from})` : ''}`

/** What a piece is worth to the other team, given where they are. */
function worthTo(t: Team, mode: Mode, x: Player | Pick) {
  const v = playerValue(t, x)
  if ('round' in x) return v * (mode === 'rebuild' ? 1.4 : mode === 'contend' ? 0.7 : 1)
  if (mode === 'rebuild') return v * (x.age <= 25 ? 1.3 : x.age >= 30 ? 0.55 : 1)
  if (mode === 'contend') return v * (x.rating >= 80 ? 1.25 : x.rating < 68 ? 0.7 : 1)
  return v
}

export interface DealCheck {
  verdict: 'accept' | 'counter' | 'reject' | 'illegal'
  text: string
  /** Value they get and give, in their eyes. */
  get: number
  give: number
  salaryIn: number
  salaryOut: number
  /** Something more of yours that would get it done. */
  counter?: { id: string; label: string }
  /** Players with no-trade clauses who'd have to agree. */
  ntc: string[]
}

export function checkDeal(s: GameState, t: Team, partner: string, getIds: string[], giveIds: string[]): DealCheck {
  const fo = t.fo!
  const r = SPORT_RULES[t.sport]
  const mode = modeOf(s, partner)
  const them = partnerOf(s, t, partner)
  const theirPlayers = them.players.filter((p) => getIds.includes(p.id))
  const theirPicks = them.picks.filter((p) => getIds.includes(pickKey(p)))
  const myPlayers = fo.players.filter((p) => giveIds.includes(p.id))
  const myPicks = fo.picks.filter((p) => giveIds.includes(pickKey(p)))
  const salaryIn = theirPlayers.reduce((a, p) => a + p.salary, 0)
  const salaryOut = myPlayers.reduce((a, p) => a + p.salary, 0)
  const ntc = [...myPlayers.filter((p) => p.ntc), ...theirPlayers.filter((p) => p.ntc)].map((p) => p.name)
  const base = { salaryIn, salaryOut, ntc, get: 0, give: 0 }
  if (!theirPlayers.length && !theirPicks.length) return { ...base, verdict: 'illegal', text: 'Pick something you want from them.' }
  if (!myPlayers.length && !myPicks.length) return { ...base, verdict: 'illegal', text: 'Pick what you’ll send back.' }
  if (fo.players.length - myPlayers.length + theirPlayers.length > r.size + 3) return { ...base, verdict: 'illegal', text: `That puts you over the ${r.size + 3}-man roster limit. Send more players or release someone.` }
  const cap = capProblem(t, fo, salaryIn, salaryOut)
  if (cap && !(r.cap === 'soft' && salaryIn <= salaryOut * 1.25 + minSalary(t))) return { ...base, verdict: 'illegal', text: `${cap}.${r.cap === 'soft' ? ' Over the cap, incoming salary must be within 125% of what you send out.' : ''}` }
  const get = [...myPlayers, ...myPicks].reduce((a, x) => a + worthTo(t, mode, x), 0)
  const give = [...theirPlayers, ...theirPicks].reduce((a, x) => a + worthTo(t, mode, x), 0)
  const premium = fclamp(1.1 - (gmSkill(fo, 'dealmaker') - 60) / 400, 0.95, 1.2)
  const need = give * premium
  const out = { ...base, get: Math.round(get), give: Math.round(need) }
  if (get >= need) return { ...out, verdict: 'accept', text: `The ${partner} would take it.${ntc.length ? ` ${ntc.join(' and ')} must waive a no-trade clause.` : ''}` }
  if (get >= need * 0.78) {
    // Find the smallest extra piece that closes the gap.
    const gap = need - get
    const extra: (Player | Pick)[] = [...fo.picks.filter((p) => !giveIds.includes(pickKey(p))), ...fo.players.filter((p) => !giveIds.includes(p.id) && !p.ntc)]
    const fit = extra
      .map((x) => ({ x, v: worthTo(t, mode, x) }))
      .filter((o) => o.v >= gap)
      .sort((a, b) => a.v - b.v)[0]
    if (fit) {
      const id = 'round' in fit.x ? pickKey(fit.x) : fit.x.id
      const label = 'round' in fit.x ? `your ${pickText(fit.x, t.name)} pick` : `${fit.x.name} (${fit.x.pos}, ${fit.x.rating})`
      return { ...out, verdict: 'counter', text: `Close. The ${partner} would do it if you add ${label}.`, counter: { id, label } }
    }
    return { ...out, verdict: 'reject', text: `Close, but nothing small enough closes the gap.` }
  }
  return { ...out, verdict: 'reject', text: `Not close: they value what you offer at ${Math.round((get / Math.max(1, need)) * 100)}% of what they’d give up.` }
}

export function dealAction(s: GameState, rng: Rng, t: Team, partner: string, getIds: string[], giveIds: string[]): Outcome | null {
  const fo = t.fo
  if (!fo || !partnerNames(t).includes(partner) || !SPORT_RULES[t.sport].draft) return null
  const c = checkDeal(s, t, partner, getIds, giveIds)
  if (c.verdict !== 'accept') return { text: c.text, tone: 'bad' }
  const them = partnerOf(s, t, partner)
  const theirPlayers = them.players.filter((p) => getIds.includes(p.id))
  const theirPicks = them.picks.filter((p) => getIds.includes(pickKey(p)))
  const myPlayers = fo.players.filter((p) => giveIds.includes(p.id))
  const myPicks = fo.picks.filter((p) => giveIds.includes(pickKey(p)))
  // No-trade clauses: each player decides whether to waive.
  const win = t.season ? t.season.wins / Math.max(1, t.season.wins + t.season.losses) : 0.5
  for (const p of myPlayers.filter((x) => x.ntc)) if (!rng.chance(modeOf(s, partner) === 'contend' ? 0.7 : 0.4)) return { text: `${p.name} wouldn’t waive his no-trade clause to go to the ${partner}. The deal is off.`, tone: 'bad' }
  for (const p of theirPlayers.filter((x) => x.ntc)) if (!rng.chance(0.3 + win * 0.6)) return { text: `${p.name} wouldn’t waive his no-trade clause to come to the ${t.name}. The deal is off.`, tone: 'bad' }
  const got = [...theirPlayers.map((p) => `${p.name} (${p.pos}, ${p.rating})`), ...theirPicks.map((p) => `a ${pickText(p)} pick`)]
  const gave = [...myPlayers.map((p) => `${p.name} (${p.pos}, ${p.rating})`), ...myPicks.map((p) => `a ${pickText(p, t.name)} pick`)]
  const year = yearOf(s)
  return {
    text: `Trade! The ${t.name} got ${got.join(', ')} from the ${partner} for ${gave.join(', ')}.`,
    tone: 'good',
    apply: (g) => {
      const x = sportsOf(g).teams.find((y) => y.id === t.id)!
      const f = x.fo!
      const league = (f.league ??= { year, teams: {} })
      const p = (league.teams[partner] ??= g.sportsWorld?.pro?.[x.sport] ? { players: [], picks: buildPartner(g, x, partner).picks } : buildPartner(g, x, partner))
      f.players = f.players.filter((y) => !giveIds.includes(y.id))
      f.picks = f.picks.filter((y) => !giveIds.includes(pickKey(y)))
      for (const q of theirPlayers) {
        const { team: _team, fee: _fee, ...rest } = q
        void _team
        void _fee
        f.players.push({ ...rest, id: q.id.startsWith('star:') ? `p${f.nextId++}` : q.id })
        if (q.id.startsWith('star:')) f.taken = [...(f.taken ?? []), q.name]
        takeFromLeague(f, q.id)
      }
      f.picks.push(...theirPicks)
      p.players = p.players.filter((y) => !getIds.includes(y.id)).concat(myPlayers.map((y) => ({ ...y, team: partner })))
      p.picks = p.picks.filter((y) => !getIds.includes(pickKey(y))).concat(myPicks.map((y) => ({ ...y, from: y.from ?? t.name })))
      f.trades = [{ year, partner, got, gave }, ...(f.trades ?? [])]
      x.roster = rosterOf(f, x)
      if (theirPlayers.some((q) => q.rating >= 88)) x.fans = clamp(x.fans + 3)
      if (myPlayers.some((q) => q.homegrown && q.rating >= 80)) x.fans = clamp(x.fans - 2)
    },
  }
}

// ---------- Free agents ----------

export type Pref = 'money' | 'winning' | 'market' | 'role'
export const PREF_TEXT: Record<Pref, string> = {
  money: 'Wants the biggest deal',
  winning: 'Wants to win a ring',
  market: 'Wants a big city and the spotlight',
  role: 'Wants to start and be the main guy',
}

export interface Offer {
  salary: number
  years: number
  /** Share of the deal that's guaranteed, 0.5-1. */
  guar: number
  opt: 'none' | 'player' | 'team'
  ntc: boolean
}

export interface RivalOffer {
  team: string
  salary: number
  years: number
  appeal: number
}

const wantYears = (age: number) => (age >= 31 ? 2 : age >= 29 ? 4 : age <= 25 ? 3 : 5)

/** What a free agent cares about and who else is bidding. The same until he signs. */
export function faInfo(s: GameState, t: Team, p: Target): { pref: Pref; rivals: RivalOffer[]; want: number } {
  const rng = new Rng(mixSeed(s.worldSeed, hash(p.id + p.name), yearOf(s)))
  const prefs: Pref[] = ['money', 'money', 'winning', 'market', 'role']
  const pref = rng.pick(prefs)
  const names = partnerNames(t)
  const n = p.rating >= 85 ? 3 : p.rating >= 75 ? 2 : 1
  const rivals: RivalOffer[] = []
  for (let i = 0; i < n; i++) {
    const team = rng.pick(names)
    if (rivals.some((x) => x.team === team)) continue
    const salary = Math.round(p.salary * rng.float(0.92, 1.15))
    const years = clamp(wantYears(p.age) + rng.int(-1, 1), 1, 5)
    const pct = fclamp((strengthOf(s, team) - 40) / 50, 0.15, 0.85)
    const appeal = appealOf(p, pref, { salary, years, guar: 0.6, opt: 'none', ntc: false }, pct, rng.float(0.7, 1.6), rng.chance(0.6) ? 1 : -1)
    rivals.push({ team, salary, years, appeal })
  }
  return { pref, rivals: rivals.sort((a, b) => b.appeal - a.appeal), want: wantYears(p.age) }
}

function appealOf(p: Player, pref: Pref, o: Offer, pct: number, market: number, role: number) {
  const want = wantYears(p.age)
  const security = 1 + (Math.min(o.years, want + 1) - want) * 0.035 + (o.guar - 0.6) * 0.2 + (o.opt === 'player' ? 0.05 : o.opt === 'team' ? -0.06 : 0) + (o.ntc ? (p.age >= 29 ? 0.05 : 0.02) : 0)
  let v = (o.salary / Math.max(1, p.salary)) * (pref === 'money' ? 1.3 : 1) * security
  v += (pct - 0.5) * (pref === 'winning' ? 0.55 : 0.15)
  v += (market - 1) * (pref === 'market' ? 0.25 : 0.05)
  v += role * (pref === 'role' ? 0.12 : 0.03)
  return v
}

/** Your odds with this offer, against the best competing one. */
export function offerOdds(s: GameState, t: Team, p: Target, o: Offer): { odds: number; mine: number; best?: RivalOffer } {
  const fo = t.fo!
  const info = faInfo(s, t, p)
  const pct = t.season ? t.season.wins / Math.max(1, t.season.wins + t.season.losses) : 0.5
  const best = fo.players.filter((x) => x.pos === p.pos).reduce((a, x) => Math.max(a, x.rating), 0)
  const mine = appealOf(p, info.pref, o, pct, marketOf(t), p.rating >= best ? 1 : -1)
  const top = info.rivals[0]
  const edge = (gmSkill(fo, 'recruiter') - 60) / 400 + fo.facilities.training * 0.03
  const odds = fclamp(0.5 + (mine - (top?.appeal ?? 0.85)) * 4 + edge, 0.03, 0.97)
  return { odds, mine, best: top }
}

export function offerAction(s: GameState, rng: Rng, t: Team, playerId: string, o: Offer): Outcome | null {
  const fo = t.fo
  if (!fo) return null
  const p = fo.fa.find((x) => x.id === playerId)
  if (!p) return null
  const r = SPORT_RULES[t.sport]
  if (fo.players.length >= r.size + 3) return { text: 'The roster is full. Release or trade someone first.', tone: 'bad' }
  if (fo.embargo && p.fee) return { text: 'The club is under a transfer embargo this year.', tone: 'bad' }
  const years = clamp(Math.round(o.years), 1, 5)
  const salary = Math.max(minSalary(t), Math.round(o.salary))
  const guar = fclamp(o.guar, 0.5, 1)
  const offer: Offer = { salary, years, guar, opt: o.opt, ntc: o.ntc }
  const problem = capProblem(t, fo, salary)
  if (problem) return { text: `${problem}.`, tone: 'bad' }
  const share = t.stake ?? 1
  const fee = Math.round((p.fee ?? 0) * share)
  if (s.money < fee) return null
  const { odds, best } = offerOdds(s, t, p, offer)
  if (!rng.chance(odds)) {
    return {
      text: best
        ? `${p.name} signed with the ${best.team} instead: ${best.years} years, ${fmtMoney(best.salary)} a year.`
        : `${p.name} turned you down.`,
      tone: 'bad',
      apply: (g) => {
        const f = sportsOf(g).teams.find((y) => y.id === t.id)!.fo!
        f.fa = f.fa.filter((x) => x.id !== p.id)
      },
    }
  }
  const terms = [`${years} year${years === 1 ? '' : 's'}`, `${fmtMoney(salary)} a year`, `${Math.round(guar * 100)}% guaranteed`, o.opt !== 'none' ? `${o.opt} option on the last year` : '', o.ntc ? 'no-trade clause' : '']
    .filter(Boolean)
    .join(', ')
  return {
    text: p.fee ? `The ${t.name} bought ${p.name} from ${p.team} for ${fmtMoney(p.fee)}. His deal: ${terms}.` : `${p.name} signed with the ${t.name}: ${terms}.${best ? ` He turned down the ${best.team}.` : ''}`,
    tone: 'good',
    money: -fee,
    apply: (g) => {
      const x = sportsOf(g).teams.find((y) => y.id === t.id)!
      const f = x.fo!
      f.fa = f.fa.filter((y) => y.id !== p.id)
      const { team: _team, fee: _fee, ...rest } = p
      void _team
      void _fee
      f.players.push({ ...rest, salary, years, guar, opt: o.opt === 'none' ? undefined : o.opt, ntc: o.ntc || undefined })
      takeFromLeague(f, p.id)
      x.roster = rosterOf(f, x)
      if (p.rating >= 85) x.fans = clamp(x.fans + 4)
    },
  }
}

/** Options on the last year of a deal: players opt out when they could earn more, GMs decline when the player fell off. */
export function contractOptions(s: GameState, t: Team) {
  const fo = t.fo
  if (!fo) return
  const out: string[] = []
  fo.players = fo.players.filter((p) => {
    if (p.years !== 1 || !p.opt) return true
    const worth = marketSalary(t, p.rating, p.age)
    if (p.opt === 'player' && worth > p.salary * 1.1) {
      out.push(`${p.name} opted out of the last year of his deal to test free agency`)
      return false
    }
    if (p.opt === 'team' && worth < p.salary * 0.75) {
      out.push(`${fo.gm.name} declined the team option on ${p.name}`)
      return false
    }
    p.opt = undefined
    return true
  })
  if (out.length) addLog(s, `${t.name}: ${out.join('. ')}.`, 'neutral')
}

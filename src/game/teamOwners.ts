import { contactOf } from './network'
import { mixSeed, Rng } from './rng'
import { rivalsOf } from './rivals'
import { FAN_OWNED, REAL_BY_ID, REAL_TEAMS, attachment, marketOf, ownedReal, runs, sportsOf, type RealTeam } from './sports'
import type { GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'
import { bump, closenessOf, companyOf, execTitle, execWorth, holderAt, knownOf, personOf, whereIs, worldBillionaires, yearOf, type CompanyInfo, type Exec } from './world'

// Most real teams belong to people from the world: the founders, family heads and bosses on the rich list.
// The rest belong to old sports families whose fortune is mostly the team itself, handed from parent to child.
// You can meet any owner in their box, and how they feel about you matters when your chief of staff asks to buy in.

const hash = (t: string) => [...t].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 7)

/** The richest people own the most valuable teams; small clubs go to the merely very rich. */
const OWNER_MIN = 2e8
/** Nobody owns more than this many teams, and never two in one league. */
const MAX_TEAMS = 2

export interface OwnerInfo {
  name: string
  /** Like "Founder and chair of Amazon", "former CEO of Ford" or "third-generation owner". */
  title: string
  worth: number
  since: number
  /** Someone from the world's companies. Sports families have none. */
  exec?: Exec
  company?: CompanyInfo
  /** An old sports family that has held the team for generations. */
  family?: boolean
}

/** Made-up sports dynasties, kept apart from the company families. */
const SPORTS_FAMILIES = [
  'Halloran', 'McCaskill', 'Brennaman', 'Rourke', 'Delvecchio', 'Fitzhugh', 'Kowalczyk', 'Mahaffey', 'Steinbrook', 'Abernathy-Cole', 'Tisdale', 'Bidwell-Stone',
  'Callahan', 'Dunleavy', 'Garrity', 'Hennessy', 'Lombard', 'McNulty', 'Pagliaro', 'Quarles', 'Rasmussen', 'Shanahan', 'Tierney', 'Vukovich', 'Whitlock',
  'Ashcombe', 'Brindley', 'Cresswell', 'Dorrington', 'Elsworth', 'Gladwin', 'Hartigan', 'Kilbride', 'Mortlake', 'Pennock', 'Rowntree', 'Sowerby', 'Thackeray',
  'Ambrose', 'Belcourt', 'Castellane', 'Drummond', 'Ferrante', 'Gallardo', 'Hargrove', 'Iverson', 'Jarrett', 'Kincaid', 'Lacroix', 'Moynihan', 'Northrup',
  'O\u2019Malley', 'Prendergast', 'Quigley', 'Redmond', 'Sorensen', 'Treadwell', 'Underhill', 'Vandenberg', 'Wakefield', 'Yancey', 'Zielinski', 'Beauchamp',
  'Carrigan', 'Donnelly', 'Esposito', 'Flanagan', 'Gilchrist', 'Holcombe', 'Keough', 'Lindqvist-Hale', 'Mulcahy',
]
const FIRSTS = {
  male: ['Arthur', 'Daniel', 'Jack', 'Robert', 'Thomas', 'William', 'Patrick', 'Edward', 'Frank', 'George', 'Henry', 'Joseph', 'Michael', 'Charles'],
  female: ['Eleanor', 'Margaret', 'Kathleen', 'Susan', 'Ann', 'Mary', 'Elizabeth', 'Virginia', 'Charlotte', 'Grace', 'Claire', 'Helen'],
}

/** Teams whose owners have held them for generations: the ones least willing to sell (see attachment). */
export const isFamilyTeam = (id: string) => !FAN_OWNED.has(id) && attachment(id) > 0.66

interface Head {
  name: string
  born: number
  since: number
  until: number
  generation: number
}
const heads = new Map<string, Head[]>()
/** The family's heads from the 1950s on: each holds the team into old age, then a child takes over. The same on every replay. */
function familyHeads(seed: number, id: string, upTo: number): Head[] {
  const key = `${seed}|${id}`
  let list = heads.get(key)
  if (!list) {
    if (heads.size > 2000) heads.clear()
    list = []
    heads.set(key, list)
  }
  const rng = new Rng(mixSeed(seed, hash(id), 91))
  const surname = SPORTS_FAMILIES[(hash(id) + seed) % SPORTS_FAMILIES.length]
  // Replay the draws for heads already made, then add more.
  let y = 1950 - rng.int(0, 25)
  let born = y - rng.int(35, 55)
  let gen = 1 + rng.int(0, 1)
  let i = 0
  while (y <= upTo) {
    const female = rng.chance(0.25)
    const first = rng.pick(female ? FIRSTS.female : FIRSTS.male)
    const until = Math.max(y + 5, born + rng.int(74, 90))
    if (i >= list.length) list.push({ name: `${first} ${surname}`, born, since: y, until, generation: gen })
    const nextAge = rng.int(30, 50)
    born = until - nextAge
    y = until
    gen += 1
    i += 1
  }
  return list
}
const ordinalWord = (n: number) => ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'][n - 1] ?? `${n}th`

function familyOwner(s: GameState, id: string): OwnerInfo | undefined {
  const year = yearOf(s)
  const h = familyHeads(s.worldSeed, id, year).find((x) => x.since <= year && year < x.until)
  if (!h) return undefined
  const value = marketOf(s)[id]?.value ?? REAL_BY_ID[id].value
  // Most of the fortune is the team; the rest is a lifetime of other investments.
  const worth = Math.round((value * (0.75 + (hash(h.name) % 25) / 100) * 1.15) / 1e7) * 1e7
  return { name: h.name, title: `${ordinalWord(h.generation)}-generation owner`, worth, since: h.since, family: true }
}

/** Owners outlive their jobs: they keep the team until they die. */
function alive(s: GameState, e: Exec): boolean {
  const age = yearOf(s) - e.born
  if (whereIs(s, e.id).kind === 'here') return true
  // Founders and family heads hold their seats until they die; everyone else retires and lives on for a while.
  if (e.kin || e.founder) return false
  return age < 80 + (hash(e.id) % 12)
}

/** Who owns a real team you don't run, if the world has handed it out yet. */
export function ownerOf(s: GameState, teamId: string): OwnerInfo | undefined {
  if (!REAL_BY_ID[teamId] || FAN_OWNED.has(teamId)) return undefined
  const mine = ownedReal(s, teamId)
  if (mine && runs(mine)) return undefined
  if (isFamilyTeam(teamId)) return familyOwner(s, teamId)
  const o = sportsOf(s).owners?.[teamId]
  if (!o) return undefined
  const e = personOf(s, o.personId)
  const c = e && companyOf(s, e.companyId)
  if (!e || !c) return undefined
  const w = whereIs(s, e.id)
  const now = w.kind === 'here' ? companyOf(s, w.companyId) : undefined
  const held = now ? holderAt(s, now, w.kind === 'here' ? w.role : e.role) : undefined
  const title = now && held?.id === e.id ? `${execTitle(s, now, held)} of ${now.short}` : `former ${e.role === 'chair' ? 'chair' : 'CEO'} of ${c.short}`
  return { name: e.name, exec: e, company: now ?? c, title, worth: execWorth(s, e), since: o.since }
}

/** Hands every unowned real team to someone rich enough, and passes teams on when owners die. Run once a year. */
export function syncTeamOwners(s: GameState) {
  const sp = sportsOf(s)
  if (!s.sports) s.sports = sp
  const year = yearOf(s)
  const owners = { ...(sp.owners ?? {}) }
  const market = marketOf(s)
  const held = (personId: string) => Object.entries(owners).filter(([, o]) => o.personId === personId).map(([id]) => REAL_BY_ID[id])
  const teamsOf = new Map<string, RealTeam[]>()
  for (const [id, o] of Object.entries(owners)) {
    const mine = ownedReal(s, id)
    if (!REAL_BY_ID[id] || (mine && runs(mine)) || isFamilyTeam(id)) {
      delete owners[id]
      continue
    }
    const e = personOf(s, o.personId)
    if (e && alive(s, e)) continue
    // A family head's heir inherits the team with the company; otherwise it's sold on.
    const c = e && companyOf(s, e.companyId)
    const heir = c && holderAt(s, c, 'chair')
    const name = e?.name ?? 'The owner'
    if (heir && heir.kin && heir.id !== o.personId && held(heir.id).length < MAX_TEAMS) {
      owners[id] = { personId: heir.id, companyId: c!.id, since: year }
      if (mine) addLog(s, `${name}, who owned the ${REAL_BY_ID[id].name}, died. ${heir.name} inherits the team, and you're now their partner.`, 'neutral')
    } else {
      delete owners[id]
      if (mine) addLog(s, `${name}'s estate is selling control of the ${REAL_BY_ID[id].name}.`, 'neutral')
    }
  }
  const youRun = (id: string) => {
    const t = ownedReal(s, id)
    return !!t && runs(t)
  }
  const open = REAL_TEAMS.filter((r) => !owners[r.id] && !FAN_OWNED.has(r.id) && !isFamilyTeam(r.id) && !youRun(r.id))
  open.sort((a, b) => (market[b.id]?.value ?? b.value) - (market[a.id]?.value ?? a.value))
  // Only teams without an owner need the whole world counted.
  const rich = open.length ? worldBillionaires(s, OWNER_MIN) : []
  for (const [id, o] of Object.entries(owners)) teamsOf.set(o.personId, [...(teamsOf.get(o.personId) ?? []), REAL_BY_ID[id]])
  for (const r of open) {
    const value = market[r.id]?.value ?? r.value
    const rng = new Rng(mixSeed(s.worldSeed, hash(r.id), year))
    const free = rich.filter((b) => {
      const teams = teamsOf.get(b.exec.id) ?? []
      return teams.length < MAX_TEAMS && !teams.some((t) => t.sport === r.sport)
    })
    const pick = (min: number) => {
      const fit = free.filter((b) => b.worth >= value * min)
      if (!fit.length) return undefined
      // American leagues lean toward American owners; English clubs have owners from everywhere.
      const weighted = fit.map((b) => ({ item: b, weight: r.sport === 'soccer' || b.company.region === 'us' ? 3 : 1 }))
      return rng.weighted(weighted)
    }
    const b = pick(0.4) ?? pick(0.15) ?? pick(0)
    if (b) {
      owners[r.id] = { personId: b.exec.id, companyId: b.company.id, since: year - (sp.owners ? 0 : rng.int(0, 20)) }
      teamsOf.set(b.exec.id, [...(teamsOf.get(b.exec.id) ?? []), r])
    }
  }
  s.sports.owners = owners
}

// ---------- How the owner feels about you ----------

/** How well you know a team's owner: through the world for business people, through the owner's box for sports families. */
export function ownerCloseness(s: GameState, teamId: string, o = ownerOf(s, teamId)): number {
  if (!o) return 0
  if (o.exec) return closenessOf(s, o.exec.id)
  const k = sportsOf(s).ownerTies?.[teamId]
  return k && k.name === o.name ? k.closeness : 0
}

/** What knowing (or feuding with) the owner adds to the odds they sell to you, and why. */
export function ownerPull(s: GameState, teamId: string): { points: number; why: string | null } {
  const o = ownerOf(s, teamId)
  if (!o) return { points: 0, why: null }
  const close = ownerCloseness(s, teamId, o)
  const feud = o.exec ? (rivalsOf(s).find((r) => r.personId === o.exec!.id)?.feud ?? 0) : 0
  const k = o.exec ? knownOf(s, o.exec.id) : undefined
  const friend = !!(k?.contactId && contactOf(s, k.contactId)?.friend)
  const points = close / 400 + (friend ? 0.05 : 0) - feud / 300
  const first = o.name.split(' ')[0]
  const why =
    feud >= 25
      ? `${first} can't stand you, which hurts your odds.`
      : friend
        ? `${first} is a friend, which helps a lot.`
        : close >= 20
          ? `You know ${first} (closeness ${close}), which helps.`
          : null
  return { points: Math.round(points * 1000) / 1000, why }
}

// ---------- Meeting the owner ----------

export function meetOwnerProblem(s: GameState, teamId: string): string | null {
  const r: RealTeam | undefined = REAL_BY_ID[teamId]
  const o = ownerOf(s, teamId)
  if (!r || !o) return 'Nobody to meet.'
  if (s.character.age < 21) return 'Must be 21+.'
  const mine = ownedReal(s, teamId)
  if (!mine && !ownerCloseness(s, teamId, o) && !s.lifestyle.staff.chief_of_staff && (s.network?.contacts.length ?? 0) < 10)
    return 'You need a way in: a stake in the team, a chief of staff, a wider network, or to know them already.'
  return null
}

/** A game in the owner's box: the easiest way to get to know a billionaire who owns a team. */
export function meetOwner(s: GameState, rng: Rng, teamId: string): Outcome | null {
  if (meetOwnerProblem(s, teamId)) return null
  const r = REAL_BY_ID[teamId]
  const o = ownerOf(s, teamId)!
  const close = ownerCloseness(s, teamId, o)
  const by = close ? rng.int(5, 9) : rng.int(12, 18)
  const feud = o.exec ? rivalsOf(s).find((x) => x.personId === o.exec!.id) : undefined
  const who = o.family ? `${o.name}, whose family has owned the ${r.name} for generations` : `${o.name}, ${o.title} and owner of the ${r.name}`
  return {
    text: close
      ? `You watched the ${r.name} from ${o.name}'s box again. ${feud && feud.feud >= 25 ? 'It was frosty, but it was a start.' : 'Good seats, better conversation.'}`
      : `${who} (worth about ${fmtMoney(o.worth)}), had you up to the owner's box for a game. You hit it off.`,
    tone: 'good',
    stats: { happiness: 3 },
    apply: (g) => {
      if (o.exec) {
        bump(g, o.exec.id, by)
        const x = g.rivals?.find((y) => y.personId === o.exec!.id)
        if (x) x.feud = clamp(x.feud - 5)
        return
      }
      const sp = (g.sports ??= sportsOf(g))
      sp.ownerTies = { ...(sp.ownerTies ?? {}), [teamId]: { name: o.name, closeness: clamp(close + by) } }
    },
  }
}

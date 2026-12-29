import type { Rng } from './rng'

/** Real conferences, divisions and playoff formats for the four US leagues. */
export type UsSport = 'football' | 'basketball' | 'baseball' | 'hockey'

type Div = { conf: string; div: string; ids: string[] }
const d = (conf: string, div: string, ids: string) => ({ conf, div, ids: ids.split(' ') })

export const DIVISIONS: Record<UsSport, Div[]> = {
  football: [
    d('AFC', 'East', 'buffalo-bills miami-dolphins new-england-patriots new-york-jets'),
    d('AFC', 'North', 'baltimore-ravens cincinnati-bengals cleveland-browns pittsburgh-steelers'),
    d('AFC', 'South', 'houston-texans indianapolis-colts jacksonville-jaguars tennessee-titans'),
    d('AFC', 'West', 'denver-broncos kansas-city-chiefs las-vegas-raiders los-angeles-chargers'),
    d('NFC', 'East', 'dallas-cowboys new-york-giants philadelphia-eagles washington-commanders'),
    d('NFC', 'North', 'chicago-bears detroit-lions green-bay-packers minnesota-vikings'),
    d('NFC', 'South', 'atlanta-falcons carolina-panthers new-orleans-saints tampa-bay-buccaneers'),
    d('NFC', 'West', 'arizona-cardinals los-angeles-rams san-francisco-49ers seattle-seahawks'),
  ],
  basketball: [
    d('East', 'Atlantic', 'boston-celtics brooklyn-nets new-york-knicks philadelphia-76ers toronto-raptors'),
    d('East', 'Central', 'chicago-bulls cleveland-cavaliers detroit-pistons indiana-pacers milwaukee-bucks'),
    d('East', 'Southeast', 'atlanta-hawks charlotte-hornets miami-heat orlando-magic washington-wizards'),
    d('West', 'Northwest', 'denver-nuggets minnesota-timberwolves oklahoma-city-thunder portland-trail-blazers utah-jazz'),
    d('West', 'Pacific', 'golden-state-warriors los-angeles-clippers los-angeles-lakers phoenix-suns sacramento-kings'),
    d('West', 'Southwest', 'dallas-mavericks houston-rockets memphis-grizzlies new-orleans-pelicans san-antonio-spurs'),
  ],
  baseball: [
    d('AL', 'East', 'baltimore-orioles boston-red-sox new-york-yankees tampa-bay-rays toronto-blue-jays'),
    d('AL', 'Central', 'chicago-white-sox cleveland-guardians detroit-tigers kansas-city-royals minnesota-twins'),
    d('AL', 'West', 'athletics houston-astros los-angeles-angels seattle-mariners texas-rangers'),
    d('NL', 'East', 'atlanta-braves miami-marlins new-york-mets philadelphia-phillies washington-nationals'),
    d('NL', 'Central', 'chicago-cubs cincinnati-reds milwaukee-brewers pittsburgh-pirates st-louis-cardinals'),
    d('NL', 'West', 'arizona-diamondbacks colorado-rockies los-angeles-dodgers san-diego-padres san-francisco-giants'),
  ],
  hockey: [
    d('East', 'Atlantic', 'boston-bruins buffalo-sabres detroit-red-wings florida-panthers montreal-canadiens ottawa-senators tampa-bay-lightning toronto-maple-leafs'),
    d('East', 'Metropolitan', 'carolina-hurricanes columbus-blue-jackets new-jersey-devils new-york-islanders new-york-rangers philadelphia-flyers pittsburgh-penguins washington-capitals'),
    d('West', 'Central', 'chicago-blackhawks colorado-avalanche dallas-stars minnesota-wild nashville-predators st-louis-blues utah-mammoth winnipeg-jets'),
    d('West', 'Pacific', 'anaheim-ducks calgary-flames edmonton-oilers los-angeles-kings san-jose-sharks seattle-kraken vancouver-canucks vegas-golden-knights'),
  ],
}

/** Playoff rounds in order; the last one is the final. */
export const ROUNDS: Record<UsSport, string[]> = {
  football: ['Wild Card round', 'Divisional round', 'conference championship', 'Super Bowl'],
  basketball: ['first round', 'conference semifinals', 'conference finals', 'NBA Finals'],
  baseball: ['Wild Card Series', 'Division Series', 'League Championship Series', 'World Series'],
  hockey: ['first round', 'second round', 'conference final', 'Stanley Cup Final'],
}
/** Wins needed to take a series, by round (play-in and football are one game). */
const BEST: Record<UsSport, number[]> = { football: [1, 1, 1, 1], basketball: [4, 4, 4, 4], baseball: [2, 3, 4, 4], hockey: [4, 4, 4, 4] }

export const isUsSport = (s: string): s is UsSport => s in DIVISIONS

/** Where a team sits. Teams with no real slot (an expansion club) go to the smallest division. */
export function slotOf(sport: UsSport, id: string | undefined, taken: Record<string, number> = {}): { conf: string; div: string } {
  const hit = DIVISIONS[sport].find((x) => id && x.ids.includes(id))
  if (hit) return { conf: hit.conf, div: hit.div }
  const pick = [...DIVISIONS[sport]].sort((a, b) => a.ids.length + (taken[a.conf + a.div] ?? 0) - b.ids.length - (taken[b.conf + b.div] ?? 0))[0]
  taken[pick.conf + pick.div] = (taken[pick.conf + pick.div] ?? 0) + 1
  return { conf: pick.conf, div: pick.div }
}

/** The finish line a player's season gets: how far the team went. */
export function finishText(sport: UsSport, round: number | 'champ' | 'out' | 'playin'): string {
  if (round === 'champ') return 'Won the championship'
  if (round === 'out') return 'Missed the playoffs'
  if (round === 'playin') return 'Lost in the play-in tournament'
  return `Lost in the ${ROUNDS[sport][round]}`
}

/** Reads a finish line back into a round. */
export function roundOf(sport: UsSport, finish: string | undefined): number | 'champ' | 'out' | 'playin' | undefined {
  if (!finish) return undefined
  if (finish === 'Won the championship') return 'champ'
  if (finish === 'Missed the playoffs') return 'out'
  if (/play-in/.test(finish)) return 'playin'
  const i = ROUNDS[sport].findIndex((r) => finish.toLowerCase() === `lost in the ${r.toLowerCase()}`)
  if (i >= 0) return i
  // Older saves: "first round", "second round", "conference finals".
  const old = ['lost in the first round', 'lost in the second round', 'lost in the conference finals'].indexOf(finish.toLowerCase())
  return old >= 0 ? old : undefined
}

/** A random playoff exit for a season that made it, weighted toward early exits. */
export function randomExit(sport: UsSport, rng: Rng): number | 'playin' {
  if (sport === 'basketball' && rng.chance(0.1)) return 'playin'
  const r = rng.next()
  return r < 0.42 ? 0 : r < 0.72 ? 1 : r < 0.9 ? 2 : 3
}

export interface Entrant {
  id: string
  name: string
  w: number
  l: number
  str: number
  conf: string
  div: string
  /** What already happened to this team this year (your team, or the one you play for). */
  force?: { in?: boolean; out?: boolean; champ?: boolean; exit?: number | 'playin'; noTitle?: boolean }
}
export interface Seeded extends Entrant {
  seed: number
  /** Hockey: division spot like "A1" or "WC2". */
  tag?: string
  /** How far it went: round index lost in, 'champ', 'playin' or undefined (missed). */
  went?: number | 'champ' | 'playin'
}
export interface Bracket {
  rounds: { name: string; games: string[] }[]
  champion: string
  runnerUp: string
  seeds: Seeded[]
}

const better = (a: Entrant, b: Entrant) => b.w - a.w || b.str - a.str

/** Seeds each conference the way the league really does it. */
function seedConf(sport: UsSport, teams: Entrant[]): Seeded[] {
  const pool = teams.filter((t) => !t.force?.out).sort(better)
  const divs = [...new Set(teams.map((t) => t.div))]
  const leaders = (n: number) => divs.flatMap((dv) => pool.filter((t) => t.div === dv).slice(0, n))
  let picked: Entrant[]
  if (sport === 'basketball') picked = pool.slice(0, 10)
  else if (sport === 'hockey') {
    const top = leaders(3)
    picked = [...top, ...pool.filter((t) => !top.includes(t)).slice(0, 2)]
  } else {
    const wins = leaders(1).sort(better)
    picked = [...wins, ...pool.filter((t) => !wins.includes(t)).slice(0, 3)]
  }
  // A team that already made it this year gets in, at the cost of the last team in.
  for (const f of pool.filter((t) => t.force?.in || t.force?.champ || t.force?.exit !== undefined))
    if (!picked.includes(f)) {
      const lastIdx = [...picked.keys()].reverse().find((i) => !picked[i].force)
      if (lastIdx !== undefined) picked[lastIdx] = f
    }
  if (sport === 'basketball' || sport === 'hockey') {
    // Basketball: straight by record. Hockey keeps division slots, seeded within each.
    if (sport === 'basketball') return [...picked].sort(better).map((t, i) => ({ ...t, seed: i + 1 }))
    const out: Seeded[] = picked.map((t, i) => ({ ...t, seed: i + 1 }))
    const divsIn = [...new Set(out.map((t) => t.div))]
    const lead = divsIn.flatMap((dv) => out.filter((t) => t.div === dv).slice(0, 3))
    for (const dv of divsIn) out.filter((t) => t.div === dv).slice(0, 3).forEach((t, i) => (t.tag = `${dv[0]}${i + 1}`))
    out.filter((t) => !lead.includes(t)).sort(better).forEach((t, i) => (t.tag = `WC${i + 1}`))
    return out
  }
  const n = DIVISIONS[sport].filter((x) => x.conf === teams[0].conf).length
  const divWinners = picked.slice(0, n).sort(better)
  const wild = picked.slice(n).sort(better)
  return [...divWinners, ...wild].map((t, i) => ({ ...t, seed: i + 1 }))
}

/** Plays the whole postseason. Teams with a known result get it; everyone else plays it out. */
export function playPostseason(sport: UsSport, entrants: Entrant[], rng: Rng, power: (t: Entrant) => number): Bracket {
  const confs = [...new Set(DIVISIONS[sport].map((x) => x.conf))]
  const seeded: Record<string, Seeded[]> = {}
  for (const c of confs) seeded[c] = seedConf(sport, entrants.filter((t) => t.conf === c))
  const all = Object.values(seeded).flat()
  const rounds: Bracket['rounds'] = []
  const log = (round: string, line: string) => {
    let r = rounds.find((x) => x.name === round)
    if (!r) rounds.push((r = { name: round, games: [] }))
    r.games.push(line)
  }
  const label = (t: Seeded) => `(${t.tag ?? t.seed}) ${t.name}`

  const match = (a: Seeded, b: Seeded, round: number | 'playin', roundName: string): Seeded => {
    const wins = round === 'playin' ? 1 : BEST[sport][round]
    const must = (t: Seeded, o: Seeded): boolean | undefined => {
      const f = t.force
      if (!f) return undefined
      if (f.champ) return true
      if (round === 'playin') return f.exit === 'playin' ? false : true
      if (f.exit === 'playin') return true // got through the play-in already: lost later is impossible, keep it simple
      if (typeof f.exit === 'number') return round < f.exit ? true : round === f.exit ? false : undefined
      if (round === 3 && f.noTitle && !o.force?.noTitle) return false
      return undefined
    }
    const ma = must(a, b)
    const mb = must(b, a)
    let aWins: boolean
    if (ma !== undefined && mb !== undefined && ma !== mb) aWins = ma
    else if (ma !== undefined && mb === undefined) aWins = ma
    else if (mb !== undefined && ma === undefined) aWins = !mb
    else aWins = rng.chance(power(a) / (power(a) + power(b)))
    const [win, lose] = aWins ? [a, b] : [b, a]
    if (round !== 'playin') lose.went = round
    else lose.went = 'playin'
    let score: string
    if (wins === 1) {
      const hi = sport === 'football' ? rng.int(17, 38) : sport === 'basketball' ? rng.int(98, 128) : rng.int(3, 7)
      const lo = Math.max(0, hi - (sport === 'football' ? rng.int(1, 17) : sport === 'basketball' ? rng.int(1, 18) : rng.int(1, 3)))
      score = `${hi}-${lo}`
    } else score = `${wins}-${rng.int(0, wins - 1)}`
    log(roundName, `${label(win)} beat ${label(lose)}, ${score}`)
    return win
  }

  const confWinners: Seeded[] = []
  for (const c of confs) {
    const s = seeded[c]
    const by = (n: number) => s.find((t) => t.seed === n)!
    let alive: Seeded[]
    if (sport === 'football') {
      const r0 = [match(by(2), by(7), 0, ROUNDS.football[0]), match(by(3), by(6), 0, ROUNDS.football[0]), match(by(4), by(5), 0, ROUNDS.football[0])].sort((a, b) => a.seed - b.seed)
      // The 1 seed had a bye and gets the lowest seed left.
      if (by(1).force?.exit === 0) by(1).force!.exit = 1
      const r1 = [match(by(1), r0[2], 1, ROUNDS.football[1]), match(r0[0], r0[1], 1, ROUNDS.football[1])]
      alive = [match(r1[0], r1[1], 2, `${c} Championship`)]
    } else if (sport === 'baseball') {
      const wc = [match(by(3), by(6), 0, `${c} ${ROUNDS.baseball[0]}`), match(by(4), by(5), 0, `${c} ${ROUNDS.baseball[0]}`)]
      for (const t of [by(1), by(2)]) if (t.force?.exit === 0) t.force.exit = 1
      // The 1 seed gets the 4/5 winner, the 2 seed the 3/6 winner.
      const ds = [match(by(1), wc[1], 1, `${c} ${ROUNDS.baseball[1]}`), match(by(2), wc[0], 1, `${c} ${ROUNDS.baseball[1]}`)]
      alive = [match(ds[0], ds[1], 2, c === 'AL' ? 'ALCS' : 'NLCS')]
    } else if (sport === 'basketball') {
      const pi = `${c} play-in`
      const w78 = match(by(7), by(8), 'playin', pi)
      const l78 = w78 === by(7) ? by(8) : by(7)
      const w910 = match(by(9), by(10), 'playin', pi)
      const eight = match(l78, w910, 'playin', pi)
      // Play-in winners take the 7 and 8 spots.
      const field = [by(1), by(2), by(3), by(4), by(5), by(6), w78, eight]
      const fr = `${c} ${ROUNDS.basketball[0]}`
      const r0 = [match(field[0], field[7], 0, fr), match(field[3], field[4], 0, fr), match(field[2], field[5], 0, fr), match(field[1], field[6], 0, fr)]
      const sf = `${c} ${ROUNDS.basketball[1]}`
      const r1 = [match(r0[0], r0[1], 1, sf), match(r0[2], r0[3], 1, sf)]
      alive = [match(r1[0], r1[1], 2, `${c} ${ROUNDS.basketball[2]}`)]
    } else {
      const divs = [...new Set(s.map((t) => t.div))]
      const leaders = divs.map((dv) => s.filter((t) => t.div === dv).slice(0, 3))
      const wild = s.filter((t) => !leaders.flat().includes(t)).sort(better)
      const firsts = leaders.map((x) => x[0]).sort(better)
      const fr = `${c} ${ROUNDS.hockey[0]}`
      const finals: Seeded[] = []
      for (const grp of leaders) {
        const wcOpp = grp[0] === firsts[0] ? wild[1] : wild[0]
        const a = match(grp[0], wcOpp ?? grp[2], 0, fr)
        const b = match(grp[1], grp[2], 0, fr)
        finals.push(match(a, b, 1, `${c} ${ROUNDS.hockey[1]}`))
      }
      alive = [match(finals[0], finals[1], 2, `${c} ${ROUNDS.hockey[2]}`)]
    }
    confWinners.push(alive[0])
  }
  const champ = match(confWinners[0], confWinners[1], 3, ROUNDS[sport][3])
  champ.went = 'champ'
  const runner = confWinners.find((t) => t !== champ)!
  return { rounds, champion: champ.name, runnerUp: runner.name, seeds: all }
}

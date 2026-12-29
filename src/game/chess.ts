// Chess ratings the way FIDE keeps them: three separate lists (classical, rapid and blitz), each its own
// Elo. Most players are close across all three, but some are much stronger at fast chess (Nakamura,
// Firouzja) and some at slow chess (Gukesh, Caruana). Online sites run their own, inflated pools.

/**
 * Classical (standard) FIDE rating from 0-100 skill. 50 is a strong club player (1800), 85 a grandmaster
 * (2500), 93 the world top 20 (2700), 97 a world title contender (2800), 99 Magnus Carlsen at his peak.
 */
export function elo(skill: number): number {
  const s = Math.max(0, Math.min(100, skill))
  if (s <= 50) return Math.round(600 + s * 24)
  if (s <= 85) return Math.round(1800 + (s - 50) * 20)
  // The very top stretches a little further: a 100 plays around 2905, just past Carlsen's 2882 peak.
  return Math.round(2500 + (s - 85) * 27)
}
/** The other way: the skill behind a classical rating. */
export function skillFor(rating: number): number {
  if (rating <= 1800) return Math.max(0, (rating - 600) / 24)
  if (rating <= 2500) return 50 + (rating - 1800) / 20
  return Math.min(100, 85 + (rating - 2500) / 27)
}

/** How a player's rapid and blitz ratings sit against their classical one, in Elo points. */
export interface ChessStyle {
  rapid: number
  blitz: number
}
/** A random style: most players are within 50 points, a few are speed specialists or slow grinders. */
export function newStyle(rand: () => number): ChessStyle {
  const lean = (rand() - 0.5) * 2 // -1 slow grinder ... +1 speed demon
  const spread = 40 + rand() * 80
  return { rapid: Math.round(lean * spread * 0.6 + (rand() - 0.5) * 30), blitz: Math.round(lean * spread + (rand() - 0.5) * 40) }
}

export interface ChessRatings {
  classical: number
  rapid: number
  blitz: number
  /** Chess.com blitz: online pools run well above FIDE (Carlsen is about 3,300 there). */
  online: number
}
/** FIDE's rating floor: below this you're unrated. */
export const FIDE_FLOOR = 1400
export function ratingsOf(skill: number, style?: ChessStyle): ChessRatings {
  const classical = elo(skill)
  // Fast chess gaps narrow below master level: everyone blunders.
  const k = Math.min(1, Math.max(0.2, (classical - 1200) / 1300))
  const rapid = Math.round(classical + (style?.rapid ?? 0) * k)
  const blitz = Math.round(classical + (style?.blitz ?? 0) * k)
  return { classical, rapid, blitz, online: Math.round(blitz + 150 + Math.max(0, blitz - 1500) * 0.2) }
}
export const ratingText = (r: ChessRatings) =>
  `${r.classical < FIDE_FLOOR ? `unrated (about ${r.classical})` : `Classical ${r.classical}`} · Rapid ${Math.max(r.rapid, 0)} · Blitz ${Math.max(r.blitz, 0)} · Chess.com blitz ~${r.online}`

/** Where a classical rating ranks in the world (about 400,000 active rated players). */
const RANKS: [number, number][] = [
  [2840, 1],
  [2790, 3],
  [2750, 10],
  [2700, 30],
  [2650, 100],
  [2600, 220],
  [2550, 450],
  [2500, 900],
  [2400, 2500],
  [2300, 6000],
  [2200, 13000],
  [2000, 45000],
  [1800, 110000],
  [1600, 200000],
  [1400, 330000],
]
export function worldRank(classical: number): number {
  if (classical >= RANKS[0][0]) return 1
  for (let i = 1; i < RANKS.length; i++) {
    const [hi, rHi] = RANKS[i - 1]
    const [lo, rLo] = RANKS[i]
    if (classical >= lo) return Math.max(1, Math.round(Math.exp(Math.log(rHi) + ((hi - classical) / (hi - lo)) * (Math.log(rLo) - Math.log(rHi)))))
  }
  return 400000
}

/** FIDE titles. Open titles need a classical rating; IM and GM also three norms. Women's titles sit 200 points lower. */
export type ChessTitle = 'CM' | 'FM' | 'IM' | 'GM' | 'WCM' | 'WFM' | 'WIM' | 'WGM'
export const CHESS_TITLES: Record<ChessTitle, string> = {
  CM: 'Candidate Master',
  FM: 'FIDE Master',
  IM: 'International Master',
  GM: 'Grandmaster',
  WCM: "Woman Candidate Master",
  WFM: 'Woman FIDE Master',
  WIM: 'Woman International Master',
  WGM: 'Woman Grandmaster',
}
export const TITLE_NEEDS: Record<ChessTitle, { rating: number; norms: number }> = {
  CM: { rating: 2200, norms: 0 },
  FM: { rating: 2300, norms: 0 },
  IM: { rating: 2400, norms: 3 },
  GM: { rating: 2500, norms: 3 },
  WCM: { rating: 2000, norms: 0 },
  WFM: { rating: 2100, norms: 0 },
  WIM: { rating: 2200, norms: 3 },
  WGM: { rating: 2300, norms: 3 },
}
export const OPEN_ORDER: ChessTitle[] = ['CM', 'FM', 'IM', 'GM']
export const WOMEN_ORDER: ChessTitle[] = ['WCM', 'WFM', 'WIM', 'WGM']

/** The expected score against an opponent: Elo's formula. */
export const expected = (a: number, b: number) => 1 / (1 + 10 ** ((b - a) / 400))

/**
 * A classical world title match, game by game: about two thirds of top-level games are drawn. A tie goes to
 * rapid tiebreaks (Ding-Nepomniachtchi 2023). Returns the winner (0 = a, 1 = b) and the score.
 */
export function playMatch(rand: () => number, a: { classical: number; rapid: number }, b: { classical: number; rapid: number }, games = 14) {
  let sa = 0
  let sb = 0
  const e = expected(a.classical, b.classical)
  for (let i = 0; i < games; i++) {
    if (sa > games / 2 || sb > games / 2) break
    // About two thirds of games at the top are drawn; the Elo edge decides who wins the rest.
    const p = Math.min(0.95, Math.max(0.05, 0.5 + (e - 0.5) * 2))
    if (rand() < 0.32) {
      if (rand() < p) sa += 1
      else sb += 1
    } else {
      sa += 0.5
      sb += 0.5
    }
  }
  const half = (x: number) => (x % 1 ? x.toFixed(1) : String(x))
  if (sa === sb) {
    const aWins = rand() < expected(a.rapid, b.rapid)
    return { winner: aWins ? 0 : 1, score: `${half(sa)}–${half(sb)}, won in rapid tiebreaks` }
  }
  return { winner: sa > sb ? 0 : 1, score: sa > sb ? `${half(sa)}–${half(sb)}` : `${half(sb)}–${half(sa)}` }
}

/** Real top players: name, birth year, classical, rapid, blitz (FIDE lists, late 2025, rounded). */
export const REAL_OPEN: [string, number, number, number, number][] = [
  ['Magnus Carlsen', 1990, 2840, 2830, 2885],
  ['Hikaru Nakamura', 1987, 2810, 2740, 2850],
  ['Fabiano Caruana', 1992, 2795, 2735, 2710],
  ['Arjun Erigaisi', 2003, 2775, 2700, 2730],
  ['R Praggnanandhaa', 2005, 2770, 2720, 2730],
  ['Vincent Keymer', 2004, 2765, 2700, 2680],
  ['Gukesh Dommaraju', 2006, 2755, 2650, 2630],
  ['Alireza Firouzja', 2003, 2755, 2750, 2850],
  ['Nodirbek Abdusattorov', 2004, 2750, 2755, 2735],
  ['Wei Yi', 1999, 2755, 2745, 2720],
  ['Anish Giri', 1994, 2755, 2710, 2720],
  ['Wesley So', 1993, 2745, 2750, 2730],
  ['Maxime Vachier-Lagrave', 1990, 2735, 2760, 2790],
  ['Ian Nepomniachtchi', 1990, 2730, 2760, 2770],
  ['Hans Niemann', 2003, 2730, 2700, 2740],
  ['Ding Liren', 1992, 2730, 2720, 2700],
]
export const REAL_WOMEN: [string, number, number, number, number][] = [
  ['Hou Yifan', 1994, 2630, 2600, 2650],
  ['Ju Wenjun', 1991, 2560, 2550, 2580],
  ['Lei Tingjie', 1997, 2550, 2520, 2540],
  ['Zhu Jiner', 2002, 2540, 2500, 2520],
  ['Aleksandra Goryachkina', 1998, 2535, 2520, 2540],
  ['Koneru Humpy', 1987, 2535, 2560, 2500],
  ['Tan Zhongyi', 1991, 2535, 2500, 2490],
  ['Kateryna Lagno', 1989, 2520, 2510, 2530],
  ['Anna Muzychuk', 1990, 2500, 2490, 2520],
  ['Nana Dzagnidze', 1987, 2500, 2470, 2480],
  ['Polina Shuvalova', 2001, 2500, 2490, 2510],
  ['Divya Deshmukh', 2005, 2490, 2480, 2510],
  ['Alexandra Kosteniuk', 1984, 2490, 2500, 2520],
  ['Harika Dronavalli', 1991, 2490, 2470, 2480],
  ['Vaishali Rameshbabu', 2001, 2480, 2470, 2500],
  ['Bibisara Assaubayeva', 2004, 2480, 2500, 2560],
]
/** Reigning champions when the game's chess world begins (Gukesh won in 2024; Ju Wenjun defended in 2025). */
export const REAL_CHAMPS = { open: 'Gukesh Dommaraju', women: 'Ju Wenjun' }

// ---------- Titles over a career ----------

/** Who can hold titles: a player's title and norms so far. */
export interface TitleHolder {
  chessTitle?: ChessTitle
  /** Norms toward the next IM/GM (or WIM/WGM) title. */
  norms?: number
  /** The open title, kept apart from the women's one (a woman can hold both, like WGM and IM). */
  wTitle?: ChessTitle
}
/**
 * A year of titles: rating titles come at once; IM and GM need three norms, earned at strong events
 * (more of them if you play the international circuit). Returns what was earned this year.
 */
export function titleYear(rand: () => number, h: TitleHolder, classical: number, female: boolean, events: number): ChessTitle[] {
  const got: ChessTitle[] = []
  const step = (order: ChessTitle[], key: 'chessTitle' | 'wTitle') => {
    const cur = h[key]
    const i = cur ? order.indexOf(cur) : -1
    for (let j = i + 1; j < order.length; j++) {
      const t = order[j]
      const need = TITLE_NEEDS[t]
      if (!need.norms) {
        if (classical >= need.rating) {
          h[key] = t
          got.push(t)
          continue
        }
        return
      }
      // Norms: performances 2600+ (GM) or 2450+ (IM) over nine rounds against titled players.
      if (classical >= need.rating - 80)
        for (let k = 0; k < events; k++) if (rand() < Math.min(0.7, (classical - need.rating + 100) / 250)) h.norms = Math.min(3, (h.norms ?? 0) + 1)
      if ((h.norms ?? 0) >= need.norms && classical >= need.rating) {
        h[key] = t
        h.norms = 0
        got.push(t)
      }
      return
    }
  }
  step(OPEN_ORDER, 'chessTitle')
  if (female) step(WOMEN_ORDER, 'wTitle')
  return got
}

// ---------- Helping a young player get better ----------

/** Chess versions of the club and coach choices every sport has. */
export const CHESS_CLUBS = {
  travel: { label: 'Chess club and rated scholastic tournaments', cost: 2_000 },
  elite: { label: 'Saint Louis Chess Club elite program and national events', cost: 25_000 },
} as const
export const CHESS_COACHES = {
  local: { label: 'Weekly lessons with an International Master', cost: 15_000 },
  elite: { label: 'A private grandmaster trainer', cost: 80_000 },
  legend: { label: 'A 2700+ elite grandmaster as head trainer', cost: 250_000 },
} as const

/** One game: 1, 0.5 or 0 for the first player. Draws are common at the top and rarer lower down and in blitz. */
export function playGame(rand: () => number, a: number, b: number, drawRate = 0.6): number {
  const e = expected(a, b)
  // Pick the draw share first, then split the decisive games so the expected score matches Elo.
  const d = Math.min(drawRate, 2 * Math.min(e, 1 - e))
  const win = e - d / 2
  const r = rand()
  return r < win ? 1 : r < win + d ? 0.5 : 0
}
/** A round robin (double for the Candidates), returning everyone's points, best first. */
export function roundRobin(rand: () => number, players: { name: string; rating: number }[], cycles = 1, drawRate = 0.6) {
  const pts = new Map(players.map((p) => [p.name, 0]))
  for (let c = 0; c < cycles; c++)
    for (let i = 0; i < players.length; i++)
      for (let j = i + 1; j < players.length; j++) {
        const r = playGame(rand, players[i].rating, players[j].rating, drawRate)
        pts.set(players[i].name, pts.get(players[i].name)! + r)
        pts.set(players[j].name, pts.get(players[j].name)! + 1 - r)
      }
  return players.map((p) => ({ name: p.name, pts: pts.get(p.name)! })).sort((x, y) => y.pts - x.pts || rand() - 0.5)
}
/** A knockout (the World Cup): two-game matches, rapid tiebreaks. */
export function knockout(rand: () => number, players: { name: string; rating: number; rapid: number }[]) {
  let round = [...players]
  let runnerUp = ''
  const semis: string[] = []
  while (round.length > 1) {
    const next: typeof round = []
    for (let i = 0; i + 1 < round.length; i += 2) {
      const [a, b] = [round[i], round[i + 1]]
      let sc = playGame(rand, a.rating, b.rating) + 1 - playGame(rand, b.rating, a.rating)
      if (sc === 1) sc = rand() < expected(a.rapid, b.rapid) ? 2 : 0
      const w = sc > 1 ? a : b
      if (round.length === 2) runnerUp = (w === a ? b : a).name
      if (round.length === 4) semis.push((w === a ? b : a).name)
      next.push(w)
    }
    round = next
  }
  return { winner: round[0].name, runnerUp, semis }
}

import type { Rng } from './rng'
import type { GameState } from './types'
import type { SportsWorld } from './sportsworld'
import { fedFor, fedName, listRows, viewRows, type ListRow, type MyChess } from './chessworld'
import { OPEN_ORDER, WOMEN_ORDER, roundRobin, type ChessTitle } from './chess'
import { addLog, clamp } from './util'
import { cityOf } from './places'

// ---------- Chess events beyond the elite tour: youth and junior world championships, national championships,
// the Olympiad and college chess. You and your kids play in them when your year's calendar put you there. ----------

interface Entrant {
  name: string
  rating: number
  age: number
  female?: boolean
  fed?: string
  /** You or a kid: who, and where their titles live. */
  who?: { kind: 'you' } | { kind: 'kid'; personId: string; first: string }
  cw?: MyChess
}

const playedThis = (cw: MyChess | undefined, year: number, event: string) => !!cw?.log.some((l) => l.year === year && l.event === event)
const pickWinner = (rng: Rng, field: Entrant[], scale = 70) => {
  const ws = field.map((x) => Math.exp((x.rating - field[0].rating) / scale))
  let r = rng.next() * ws.reduce((a, b) => a + b, 0)
  for (let i = 0; i < field.length; i++) if ((r -= ws[i]) <= 0) return field[i]
  return field[field.length - 1]
}

/** Titles a world youth or junior gold brings straight from FIDE. */
function directTitle(event: string, girls: boolean): ChessTitle {
  if (event.includes('Junior')) return girls ? 'WGM' : 'GM'
  const n = Number(event.match(/Under (\d+)/)?.[1] ?? 18)
  if (n >= 16) return girls ? 'WFM' : 'FM'
  return girls ? 'WCM' : 'CM'
}

export function chessWorldEvents(s: GameState, w: SportsWorld, rng: Rng) {
  const list = w.chessList
  if (!list) return
  const year = w.year
  const rows = listRows(list)
  const ours: Entrant[] = []
  const a = s.athlete
  if (a?.sport === 'chess' && a.cw) ours.push({ name: `${s.character.firstName} ${s.character.lastName}`, rating: a.cw.c, age: s.character.age, female: s.character.gender === 'female', who: { kind: 'you' }, cw: a.cw })
  for (const ks of s.youth?.kids ?? []) {
    if (ks.sport !== 'chess' || !ks.cw) continue
    const k = s.family.find((r) => r.id === ks.personId && r.alive)
    if (k) ours.push({ name: `${k.firstName} ${k.lastName ?? s.character.lastName}`, rating: ks.cw.c, age: k.age, female: k.gender === 'female', who: { kind: 'kid', personId: ks.personId, first: k.firstName }, cw: ks.cw })
  }
  const toE = (r: ListRow): Entrant => ({ name: r.name, rating: r.classical, age: r.age, female: r.female, fed: r.fed })
  const results = (w.results.chess ??= [])
  const add = (event: string, field: Entrant[], winner: Entrant, runnerUp?: string, detail?: string) => {
    const mine = field.filter((x) => x.who)
    results.push({ event, winner: winner.name, runnerUp, detail, you: winner.who?.kind === 'you', ...(mine.length ? { yours: winner.who ? 'Won' : 'Played' } : {}) })
    const key = `chess:${event}`
    const h = (w.history[key] ??= [])
    if (h[0]?.year === year) h[0] = { year, champion: winner.name, runnerUp, you: !!winner.who }
    else h.unshift({ year, champion: winner.name, runnerUp, you: !!winner.who })
    if (winner.who) award(event, winner)
  }
  const award = (event: string, x: Entrant) => {
    const girls = !!x.female && !event.includes('Open')
    const t = directTitle(event, girls && /Girls|Women/.test(event))
    const order = t.startsWith('W') ? WOMEN_ORDER : OPEN_ORDER
    const key = t.startsWith('W') ? 'wTitle' : 'chessTitle'
    const holder = x.who!.kind === 'you' ? s.athlete! : s.youth!.kids.find((k) => k.personId === (x.who as { personId: string }).personId)!
    const cur = holder[key] as ChessTitle | undefined
    const better = !cur || order.indexOf(t) > order.indexOf(cur)
    if (better) holder[key] = t
    const who = x.who!.kind === 'you' ? 'You' : (x.who as { first: string }).first
    addLog(s, `${who} won the ${event}!${better ? ` FIDE awarded the ${t} title on the spot.` : ''}`, 'good')
    s.renown.fame = clamp(s.renown.fame + (event.includes('Junior') ? 4 : 2))
  }

  // World Youth Championships, every other age group, open and girls.
  for (let n = 8; n <= 18; n += 2) {
    for (const girls of [false, true]) {
      const event = `World Youth Championship (${girls ? 'Girls ' : ''}Under ${n})`
      const played = `World Youth Championship (Under ${n})`
      const field = viewRows(rows, `age${n}` as const)
        .filter((r) => (girls ? r.female : true))
        .slice(0, 16)
        .map(toE)
      for (const o of ours) if (playedThis(o.cw, year, played) && o.age <= n && o.age > n - 2 && (!girls || o.female)) field.push(o)
      field.sort((x, y) => y.rating - x.rating)
      if (field.length < 2) continue
      const win = pickWinner(rng, field.slice(0, 12), 90)
      add(event, field, win, field.find((x) => x !== win)?.name, `${win.fed ? fedName(win.fed) : 'your federation'}`)
    }
  }
  // World Junior (under 20): the winner becomes a grandmaster.
  for (const girls of [false, true]) {
    const event = girls ? 'World Junior Girls Championship' : 'World Junior Championship'
    const field = viewRows(rows, girls ? 'girls' : 'juniors').slice(0, 20).map(toE)
    for (const o of ours) if (playedThis(o.cw, year, 'World Junior Championship') && o.age <= 20 && (!girls || o.female)) field.push(o)
    field.sort((x, y) => y.rating - x.rating)
    if (field.length < 2) continue
    const win = pickWinner(rng, field.slice(0, 14), 60)
    add(event, field, win, field.find((x) => x !== win)?.name)
  }
  // The US Championship: the top twelve Americans, a single round robin.
  {
    const field = viewRows(rows, 'fedUSA').slice(0, 12).map(toE)
    for (const o of ours) if (playedThis(o.cw, year, 'US Championship')) field.push(o)
    field.sort((x, y) => y.rating - x.rating)
    const top = field.slice(0, 12)
    if (top.length >= 4) {
      const out = roundRobin(() => rng.next(), top, 1, 0.55)
      const win = top.find((x) => x.name === out[0].name)!
      add('US Championship', top, win, out[1].name, `${out[0].pts}/${top.length - 1}`)
    }
  }
  // The Olympiad, in even years: national teams of four, best team average wins (with a lot of luck).
  if (year % 2 === 0) {
    const by: Record<string, number[]> = {}
    for (const r of rows) if (r.age >= 14) (by[r.fed] ??= []).push(r.classical)
    const teams = Object.entries(by)
      .map(([fed, list]) => ({ fed, avg: list.sort((x, y) => y - x).slice(0, 4).reduce((x, y) => x + y, 0) / Math.min(4, list.length), n: list.length }))
      .filter((t) => t.n >= 4)
      .map((t) => ({ ...t, score: t.avg + (rng.next() + rng.next() - 1) * 40 }))
      .sort((x, y) => y.score - x.score)
    if (teams.length >= 3) {
      const me = ours.find((o) => o.who?.kind === 'you' && playedThis(o.cw, year, 'Chess Olympiad'))
      const myFed = me ? teams.findIndex((t) => t.fed === fedFor(cityOf(s).country)) : -1
      results.push({ event: 'Chess Olympiad', winner: fedName(teams[0].fed), runnerUp: fedName(teams[1].fed), detail: `bronze: ${fedName(teams[2].fed)}`, ...(me ? { yours: myFed >= 0 && myFed < 3 ? ['Gold', 'Silver', 'Bronze'][myFed] : 'Played' } : {}) })
      const h = (w.history['chess:Chess Olympiad'] ??= [])
      h.unshift({ year, champion: fedName(teams[0].fed), runnerUp: fedName(teams[1].fed) })
    }
  }
  // College chess's Final Four (the President's Cup).
  {
    const programs: [string, number][] = [
      ['Saint Louis University', 2560],
      ['Webster University', 2550],
      ['UT Rio Grande Valley', 2500],
      ['UT Dallas', 2450],
      ['Texas Tech', 2440],
      ['University of Missouri', 2420],
      ['Stanford University', 2300],
      ['Columbia University', 2280],
    ]
    const ath = s.athlete?.sport === 'chess' && s.athlete.youth?.college && (s.education.stage === 'university' || s.education.stage === 'grad_school') ? s.athlete.youth.college.name : undefined
    const kidSchools = (s.youth?.kids ?? []).filter((k) => k.sport === 'chess' && k.stage === 'college' && k.y.college).map((k) => k.y.college!.name)
    const field = programs.map(([name, r]) => ({ name, rating: r + (name === ath ? 60 : 0) + (kidSchools.includes(name) ? 60 : 0) + rng.int(-60, 60), age: 20 }))
    field.sort((x, y) => y.rating - x.rating)
    const four = field.slice(0, 4)
    const win = pickWinner(rng, four, 60)
    const ourSchool = four.find((x) => x.name === ath || kidSchools.includes(x.name))
    results.push({ event: 'President’s Cup (college Final Four)', winner: win.name, runnerUp: four.find((x) => x !== win)!.name, ...(ourSchool ? { yours: ourSchool === win ? 'Won' : 'Played' } : {}) })
    const h = (w.history['chess:President’s Cup (college Final Four)'] ??= [])
    h.unshift({ year, champion: win.name, runnerUp: four.find((x) => x !== win)!.name, you: !!ourSchool && ourSchool === win })
  }
}

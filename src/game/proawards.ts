import type { AthSport, Athlete, ProSeason } from './athlete'
import type { Rng } from './rng'

// The real awards in each league, given out from how your season went and where you play,
// plus career totals and averages and the rings you won.

type TeamSport = 'football' | 'basketball' | 'baseball' | 'hockey' | 'soccer'
const TEAM: AthSport[] = ['football', 'basketball', 'baseball', 'hockey', 'soccer']

/** A season's awards. `rookie` is your first pro season. */
export function seasonAwards(sport: AthSport, pos: string | undefined, perf: number, champ: boolean, rookie: boolean, rng: Rng): string[] {
  if (!TEAM.includes(sport)) return []
  const p = pos ?? ''
  const out: string[] = []
  const add = (x: string | false | null | undefined) => x && out.push(x)
  const chance = (min: number, odds: number) => perf >= min && rng.chance(odds)
  switch (sport as TeamSport) {
    case 'baseball': {
      const pitcher = p === 'P'
      add(chance(93, 0.35) && (pitcher ? rng.chance(0.15) && 'MVP' : 'MVP'))
      add(pitcher && chance(91, 0.4) && 'Cy Young Award')
      add(perf >= 85 && 'All-Star')
      // Gold Gloves go to the best fielder at each position; Silver Sluggers to the best hitter at each.
      add(chance(82, 0.3) && `Gold Glove (${p === 'OF' ? 'outfield' : p === 'P' ? 'pitcher' : p})`)
      add(!pitcher && chance(86, 0.4) && `Silver Slugger (${p === 'OF' ? 'outfield' : p})`)
      add(!pitcher && chance(90, 0.25) && 'Hank Aaron Award')
      add(rookie && chance(76, 0.45) && 'Rookie of the Year')
      add(champ && chance(85, 0.3) && 'World Series MVP')
      break
    }
    case 'football': {
      const offense = ['QB', 'RB', 'WR', 'TE'].includes(p)
      const defense = ['DL', 'LB', 'DB'].includes(p)
      add(chance(93, p === 'QB' ? 0.4 : 0.08) && 'MVP')
      add(offense && chance(91, 0.3) && 'Offensive Player of the Year')
      add(defense && chance(91, 0.3) && 'Defensive Player of the Year')
      add(perf >= 90 && 'First-team All-Pro')
      add(perf >= 84 && 'Pro Bowl')
      add(rookie && offense && chance(76, 0.4) && 'Offensive Rookie of the Year')
      add(rookie && defense && chance(76, 0.4) && 'Defensive Rookie of the Year')
      add(champ && chance(85, p === 'QB' ? 0.5 : 0.15) && 'Super Bowl MVP')
      break
    }
    case 'basketball': {
      add(chance(93, 0.35) && 'MVP')
      add(perf >= 92 ? 'All-NBA First Team' : perf >= 89 ? 'All-NBA Second Team' : perf >= 87 && 'All-NBA Third Team')
      add(perf >= 85 && 'All-Star')
      add((p === 'C' || p === 'PF') && chance(88, 0.25) && 'Defensive Player of the Year')
      add(chance(90, 0.2) && 'Scoring title')
      add(rookie && chance(75, 0.45) && 'Rookie of the Year')
      add(champ && chance(86, 0.45) && 'Finals MVP')
      break
    }
    case 'hockey': {
      add(chance(93, 0.35) && 'Hart Trophy (MVP)')
      add(p === 'G' && chance(89, 0.35) && 'Vezina Trophy')
      add(p === 'D' && chance(89, 0.35) && 'Norris Trophy')
      add((p === 'C' || p === 'W') && chance(91, 0.25) && 'Art Ross Trophy (points leader)')
      add(perf >= 85 && 'All-Star')
      add(rookie && chance(75, 0.45) && 'Calder Trophy (rookie)')
      add(champ && chance(85, 0.35) && 'Conn Smythe Trophy (playoff MVP)')
      break
    }
    case 'soccer': {
      add(chance(96, 0.3) && "Ballon d'Or")
      add(chance(92, 0.3) && 'Player of the Season')
      add(p === 'FWD' && chance(89, 0.3) && 'Golden Boot')
      add(p === 'GK' && chance(88, 0.3) && 'Golden Glove')
      add(perf >= 86 && 'Team of the Season')
      add(rookie && chance(76, 0.4) && 'Young Player of the Season')
      break
    }
  }
  return out
}

export const isMvp = (a: string) => a === 'MVP' || a.startsWith('Hart') || a === "Ballon d'Or" || a === 'Player of the Season'
export const isAllStar = (a: string) => a === 'All-Star' || a === 'Pro Bowl' || a === 'Team of the Season'

/** Numbers from stat lines written before seasons kept them. */
export function parseStats(sport: AthSport, text: string): Record<string, number> {
  const num = (re: RegExp) => {
    const m = text.match(re)
    return m ? Number(m[1].replace(/,/g, '')) : 0
  }
  switch (sport) {
    case 'football':
      return {
        g: 16,
        passYds: num(/([\d,]+) passing yards/),
        passTD: /passing/.test(text) ? num(/(\d+) TD/) : 0,
        int: num(/(\d+) INT/),
        rushYds: num(/([\d,]+) rushing yards/),
        rushTD: /rushing/.test(text) ? num(/(\d+) TD/) : 0,
        rec: num(/(\d+) catches/),
        recYds: /catches/.test(text) ? num(/catches, ([\d,]+) yards/) : 0,
        recTD: /catches/.test(text) ? num(/(\d+) TD/) : 0,
        tackles: num(/(\d+) tackles/),
        sacks: num(/([\d.]+) sacks(?! allowed)/),
        ints: num(/(\d+) interceptions/),
        fgm: num(/(\d+)\/\d+ field goals/),
        fga: num(/\d+\/(\d+) field goals/),
      }
    case 'basketball': {
      const g = 72
      return { g, pts: Math.round(num(/([\d.]+) points/) * g), reb: Math.round(num(/([\d.]+) rebounds/) * g), ast: Math.round(num(/([\d.]+) assists/) * g) }
    }
    case 'baseball': {
      if (/ERA/.test(text)) {
        const ip = num(/in (\d+) innings/)
        return { ip, er: Math.round((num(/([\d.]+) ERA/) * ip) / 9), so: num(/(\d+) strikeouts/) }
      }
      const ab = 550
      return { ab, h: Math.round(num(/(\.\d+) average/) * ab), hr: num(/(\d+) HR/), rbi: num(/(\d+) RBI/) }
    }
    case 'hockey':
      if (/GAA/.test(text)) {
        const gp = 55
        const gaa = num(/([\d.]+) GAA/)
        const sv = num(/(\.\d+) save/)
        return { gp, ga: Math.round(gaa * gp), shots: sv ? Math.round((gaa * gp) / (1 - sv)) : 0 }
      }
      return { g: 75, goals: num(/(\d+) goals/), assists: num(/(\d+) assists/) }
    case 'soccer':
      return { apps: 32, goals: num(/(\d+) goals/), assists: num(/(\d+) assists/), cleanSheets: num(/(\d+) clean sheets/) }
  }
  return {}
}

const sum = (rows: Record<string, number>[], k: string) => rows.reduce((a, r) => a + (r[k] ?? 0), 0)
const avg3 = (x: number) => (Number.isFinite(x) ? x.toFixed(3).replace(/^0/, '') : '-')

/** Career totals and averages, as label/value pairs for the sport and position. */
export function careerLines(a: Athlete): { label: string; value: string }[] {
  const seasons = (a.proHistory ?? []).filter((h) => h.stats)
  if (!seasons.length) return []
  const rows = seasons.map((h) => h.nums ?? parseStats(a.sport, h.stats!))
  const S = (k: string) => sum(rows, k)
  const fmt = (n: number) => Math.round(n).toLocaleString('en-US')
  const out: { label: string; value: string }[] = [{ label: 'Seasons', value: String((a.proHistory ?? []).length) }]
  const add = (label: string, value: string) => out.push({ label, value })
  switch (a.sport) {
    case 'football':
      if (S('passYds')) add('Passing', `${fmt(S('passYds'))} yds, ${fmt(S('passTD'))} TD, ${fmt(S('int'))} INT`)
      if (S('rushYds')) add('Rushing', `${fmt(S('rushYds'))} yds, ${fmt(S('rushTD'))} TD${S('carries') ? `, ${(S('rushYds') / S('carries')).toFixed(1)} per carry` : ''}`)
      if (S('rec')) add('Receiving', `${fmt(S('rec'))} catches, ${fmt(S('recYds'))} yds, ${fmt(S('recTD'))} TD`)
      if (S('tackles')) add('Defense', `${fmt(S('tackles'))} tackles, ${S('sacks') ? `${fmt(S('sacks'))} sacks` : `${fmt(S('ints'))} INT`}`)
      if (S('fga')) add('Kicking', `${fmt(S('fgm'))}/${fmt(S('fga'))} FG (${((S('fgm') / S('fga')) * 100).toFixed(1)}%)`)
      if (S('starts')) add('Starts', fmt(S('starts')))
      break
    case 'basketball': {
      const g = S('g')
      add('Games', fmt(g))
      add('Totals', `${fmt(S('pts'))} pts, ${fmt(S('reb'))} reb, ${fmt(S('ast'))} ast`)
      if (g) add('Career averages', `${(S('pts') / g).toFixed(1)} ppg, ${(S('reb') / g).toFixed(1)} rpg, ${(S('ast') / g).toFixed(1)} apg`)
      break
    }
    case 'baseball':
      if (S('ip')) {
        add('Pitching', `${S('pw') ? `${fmt(S('pw'))}-${fmt(S('pl'))}, ` : ''}${((S('er') * 9) / S('ip')).toFixed(2)} ERA, ${fmt(S('so'))} K in ${fmt(S('ip'))} IP`)
      } else {
        add('Hitting', `${avg3(S('h') / S('ab'))} AVG, ${fmt(S('h'))} hits, ${fmt(S('hr'))} HR, ${fmt(S('rbi'))} RBI`)
      }
      break
    case 'hockey':
      if (S('shots')) add('Goaltending', `${(S('ga') / S('gp')).toFixed(2)} GAA, ${avg3(1 - S('ga') / S('shots'))} save %${S('so') ? `, ${fmt(S('so'))} shutouts` : ''}`)
      else add('Scoring', `${fmt(S('goals'))} goals, ${fmt(S('assists'))} assists, ${fmt(S('goals') + S('assists'))} points${S('g') ? ` in ${fmt(S('g'))} games` : ''}`)
      break
    case 'f1':
      add('Grands Prix', fmt(S('races')))
      add('Wins and podiums', `${fmt(S('wins'))} wins, ${fmt(S('podiums'))} podiums${S('poles') ? `, ${fmt(S('poles'))} poles` : ''}`)
      if (S('points')) add('Points', fmt(S('points')))
      break
    case 'soccer':
      if (S('cleanSheets')) add('Goalkeeping', `${fmt(S('cleanSheets'))} clean sheets`)
      else add('Scoring', `${fmt(S('goals'))} goals, ${fmt(S('assists'))} assists${S('apps') ? ` in ${fmt(S('apps'))} apps` : ''}`)
      break
  }
  return out
}

/** Your championships: when and with whom. */
export const rings = (a: Athlete): ProSeason[] => (a.proHistory ?? []).filter((h) => /Won the championship|World Champion!/i.test(h.finish))

/** Every award, counted: "3x All-Star". */
export function awardCounts(a: Athlete): { award: string; count: number }[] {
  const m = new Map<string, number>()
  for (const h of a.proHistory ?? []) for (const x of h.awards) m.set(x, (m.get(x) ?? 0) + 1)
  return [...m].map(([award, count]) => ({ award, count })).sort((x, y) => y.count - x.count || x.award.localeCompare(y.award))
}

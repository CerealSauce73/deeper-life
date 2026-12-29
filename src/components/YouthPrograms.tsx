import { useState } from 'react'
import { Rename } from './Rename'
import { ATH_NAMES, type AthSport } from '../game/athlete'
import {
  COACH_LEVELS,
  EVENTS,
  FACILITY_LEVELS,
  GIFT_AMOUNTS,
  GIFT_KINDS,
  LEAGUE_DEDUCTION,
  LEAGUE_FIELDS,
  LEAGUE_SPORTS,
  PER_SPORT,
  SCHOLARSHIP_SHARES,
  START_COST,
  TIERS,
  TIER_ORDER,
  TUITION,
  facilityCost,
  facilityProblem,
  foundProblem,
  giftProblem,
  giftTargets,
  hostProblem,
  leagueCost,
  leagueOf,
  programMoney,
  programsOf,
  targetRating,
  upgradeProblem,
  coachCost,
  type EventKind,
  type GiftKind,
  type Program,
  type TuitionLevel,
} from '../game/programs'
import { youthOf } from '../game/youth'
import { compact, pct, type ScreenProps } from './format'
import { Btn, ConfirmBtn, Dice } from './ui'

const CLUB_SPORTS = LEAGUE_SPORTS

/** Everything you run or fund in youth sports, in one place. */
export function YouthProgramsPanel(props: ScreenProps) {
  return (
    <div className="panel-grid">
      <div className="info-card span-2">
        <h4>Youth sports</h4>
        <p className="muted small">
          Run a travel club and grow it into an academy, fund a free community league, host showcases and camps, and give to school and college programs. Your kids play for your clubs
          (pay-to-play rules don't apply to the owner's kids). Kids' own coaches and teams are on the Family tab.
        </p>
      </div>
      <Programs {...props} />
      <LeagueCard {...props} />
      <EventsCard {...props} />
      <GiftsCard {...props} />
    </div>
  )
}

function Programs(props: ScreenProps) {
  const { game } = props
  const list = programsOf(game)
  const [sport, setSport] = useState<AthSport>('basketball')
  const [name, setName] = useState('')
  const why = foundProblem(game, sport)
  return (
    <div className="info-card span-2">
      <h4>Clubs and academies</h4>
      <p className="muted small">
        A travel club plays weekend tournaments. With a good rating and your own complex it can become a full-time academy, then an IMG-style boarding academy with dorms and a prep school.
        Better coaches and facilities raise the rating; the rating brings in players, college commits, sponsors and pros.
      </p>
      {list.map((p) => (
        <ProgramCard key={p.id} {...props} p={p} />
      ))}
      <div className="button-wrap">
        <select className="select small" value={sport} onChange={(e) => setSport(e.target.value as AthSport)}>
          {CLUB_SPORTS.map((x) => (
            <option key={x} value={x}>
              {ATH_NAMES[x]}
            </option>
          ))}
        </select>
        <input className="input small" placeholder="Club name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        <Dice onPick={() => setName(`${game.character.lastName} ${['Elite', 'Select', 'Academy', 'United', 'Prep'][Math.floor(Math.random() * 5)]} ${ATH_NAMES[sport]}`)} />
        <Btn {...props} action={{ type: 'pg_found', sport, name }} disabled={!!why} title={why ?? undefined}>
          Start a travel club ({compact(START_COST)})
        </Btn>
        {why && <span className="muted small">{why}</span>}
      </div>
    </div>
  )
}

function ProgramCard(props: ScreenProps & { p: Program }) {
  const { game, p, run, locked } = props
  const t = TIERS[p.tier]
  const m = programMoney(p)
  const next = TIER_ORDER[TIER_ORDER.indexOf(p.tier) + 1]
  const upWhy = upgradeProblem(game, p)
  const kid = (game.youth?.kids ?? []).some((k) => k.sport === p.sport && k.stage === 'playing')
  const set = (x: { coaches?: number; tuition?: TuitionLevel; scholarships?: number; favor?: boolean }) => run({ type: 'pg_set', id: p.id, ...x })
  return (
    <div className="sub-section">
      <h5>
        {p.name} <Rename {...props} kind="club" id={p.id} current={p.name} idea="program" /> <span className="muted small">· {t.label.toLowerCase()} · {ATH_NAMES[p.sport].toLowerCase()} · {p.city} · since age {p.since}</span>
      </h5>
      <p className="small">
        Rating <strong>{p.rating}</strong>/100 (heading to {Math.round(targetRating(p))}) · {t.roster} players · {p.commits} college commits and {p.pros} pros so far
        <br />
        <span className="muted">{t.blurb}</span>
      </p>
      <div className="button-wrap">
        <label className="small">
          Coaches{' '}
          <select className="select small" value={p.coaches} disabled={locked} onChange={(e) => set({ coaches: Number(e.target.value) })}>
            {COACH_LEVELS.map((c, i) => (
              <option key={i} value={i}>
                {c.label} ({compact(c.cost * t.coach)}/yr)
              </option>
            ))}
          </select>
        </label>
        <label className="small">
          Fees{' '}
          <select className="select small" value={p.tuition} disabled={locked} onChange={(e) => set({ tuition: e.target.value as TuitionLevel })}>
            {(Object.keys(TUITION) as TuitionLevel[]).map((k) => (
              <option key={k} value={k}>
                {TUITION[k].label} ({compact(t.fee * TUITION[k].mul)})
              </option>
            ))}
          </select>
        </label>
        <label className="small">
          Scholarships{' '}
          <select className="select small" value={p.scholarships} disabled={locked} onChange={(e) => set({ scholarships: Number(e.target.value) })}>
            {SCHOLARSHIP_SHARES.map((x) => (
              <option key={x} value={x}>
                {x ? `${pct(x)} of players` : 'None'}
              </option>
            ))}
          </select>
        </label>
        {kid && (
          <label className="small" title="Your kid gets more minutes and exposure, but other families notice">
            <input type="checkbox" checked={!!p.favor} disabled={locked} onChange={(e) => set({ favor: e.target.checked })} /> Give my kid the minutes
          </label>
        )}
      </div>
      <div className="button-wrap">
        <span className="small">Facilities: {FACILITY_LEVELS[p.facilities].label}</span>
        {p.facilities < 3 && (
          <Btn {...props} action={{ type: 'pg_facility', id: p.id, level: p.facilities + 1 }} disabled={!!facilityProblem(game, p, p.facilities + 1)}>
            Build {FACILITY_LEVELS[p.facilities + 1].label.toLowerCase()} ({compact(facilityCost(p, p.facilities + 1) - facilityCost(p, p.facilities))})
          </Btn>
        )}
        {next && (
          <Btn {...props} action={{ type: 'pg_upgrade', id: p.id }} disabled={!!upWhy} title={upWhy ?? TIERS[next].blurb}>
            Become a {TIERS[next].label.toLowerCase()} ({compact(TIERS[next].upgrade)})
          </Btn>
        )}
        {next && upWhy && <span className="muted small">{upWhy}</span>}
        <ConfirmBtn {...props} action={{ type: 'pg_close', id: p.id }} confirm="Yes, close it">
          Close it
        </ConfirmBtn>
      </div>
      <p className="small">
        This year about: fees and sponsors {compact(m.revenue)} · coaches {compact(coachCost(p))} · running it {compact(m.costs - coachCost(p))} ·{' '}
        <span className={m.revenue - m.costs >= 0 ? 'positive' : 'negative'}>{compact(m.revenue - m.costs)}</span>
      </p>
      {p.seasons.length > 0 && (
        <div className="table-wrap">
          <table className="stock-table small">
            <thead>
              <tr>
                <th>Age</th>
                <th>Record</th>
                <th>Finish</th>
                <th className="num">Commits</th>
                <th className="num">Pros</th>
                <th className="num">Profit</th>
              </tr>
            </thead>
            <tbody>
              {p.seasons
                .slice(-6)
                .reverse()
                .map((x) => (
                  <tr key={x.age}>
                    <td>{x.age}</td>
                    <td>{x.record}</td>
                    <td>{x.finish}</td>
                    <td className="num">{x.commits}</td>
                    <td className="num">{x.pros}</td>
                    <td className={`num ${x.profit >= 0 ? 'positive' : 'negative'}`}>{compact(x.profit)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export function LeagueCard(props: ScreenProps) {
  const { game, run, locked } = props
  const l = leagueOf(game)
  const [name, setName] = useState('')
  const [sports, setSports] = useState<AthSport[]>(['soccer', 'basketball', 'baseball'])
  const teams = game.sports?.teams ?? []
  if (!l)
    return (
      <div className="info-card span-2">
        <h4>Community league</h4>
        <p className="muted small">
          A nonprofit league you found and fund: free to play for every kid in the city. Gifts to it are tax-deductible (about {pct(LEAGUE_DEDUCTION)} comes back).
        </p>
        <div className="button-wrap">
          {LEAGUE_SPORTS.map((x) => (
            <label key={x} className="small">
              <input type="checkbox" checked={sports.includes(x)} onChange={(e) => setSports(e.target.checked ? [...sports, x] : sports.filter((y) => y !== x))} /> {ATH_NAMES[x]}
            </label>
          ))}
        </div>
        <div className="button-wrap">
          <input className="input small" placeholder="League name" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} />
          <Btn {...props} action={{ type: 'lg_found', name, sports }} disabled={!sports.length || game.money < sports.length * PER_SPORT || game.character.age < 18}>
            Found the league ({compact(sports.length * PER_SPORT)}/yr)
          </Btn>
        </div>
      </div>
    )
  const lv = l.fields ?? 0
  return (
    <div className="info-card span-2">
      <h4>
        {l.name} <Rename {...props} kind="league" id="league" current={l.name ?? ""} idea="league" />
      </h4>
      <p className="small">
        Nonprofit league in {l.city} since age {l.since} · {(l.lastKids ?? 0).toLocaleString('en-US')} kids played last year, {l.kids.toLocaleString('en-US')} in all · costs about{' '}
        {compact(leagueCost(l))}/yr before the deduction
      </p>
      <div className="button-wrap">
        {LEAGUE_SPORTS.map((x) => (
          <label key={x} className="small">
            <input type="checkbox" checked={!!l.sports?.includes(x)} disabled={locked || (l.sports?.length === 1 && l.sports[0] === x)} onChange={(e) => run({ type: 'lg_set', sport: x, on: e.target.checked })} />{' '}
            {ATH_NAMES[x]}
          </label>
        ))}
        <span className="muted small">{compact(PER_SPORT)}/yr per sport</span>
      </div>
      <div className="button-wrap">
        <label className="small" title="Pays travel-team and equipment fees for kids who can't">
          <input type="checkbox" checked={!!l.scholarships} disabled={locked} onChange={(e) => run({ type: 'lg_set', scholarships: e.target.checked })} /> Fee scholarships ({compact(800_000)}/yr)
        </label>
        <label className="small" title="Free summer camps; also lifts your clubs in the same sports">
          <input type="checkbox" checked={!!l.camps} disabled={locked} onChange={(e) => run({ type: 'lg_set', camps: e.target.checked })} /> Free summer camps ({compact(300_000)}/yr)
        </label>
        {teams.length > 0 && (
          <label className="small" title="A pro team backs the division in its own sport and pays half of it">
            Pro team partner{' '}
            <select className="select small" value={l.partner ?? ''} disabled={locked} onChange={(e) => run({ type: 'lg_set', partner: e.target.value || null })}>
              <option value="">None</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id} disabled={!l.sports?.includes(t.sport)}>
                  {t.name} ({ATH_NAMES[t.sport].toLowerCase()} division{l.sports?.includes(t.sport) ? '' : ': add the sport first'})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="button-wrap">
        <span className="small">Fields: {LEAGUE_FIELDS[lv].label}</span>
        {lv < 3 && (
          <Btn {...props} action={{ type: 'lg_fields', level: lv + 1 }} disabled={game.money < (LEAGUE_FIELDS[lv + 1].build - LEAGUE_FIELDS[lv].build) * (1 - LEAGUE_DEDUCTION)}>
            Build {LEAGUE_FIELDS[lv + 1].label.toLowerCase()} ({compact(LEAGUE_FIELDS[lv + 1].build - LEAGUE_FIELDS[lv].build)})
          </Btn>
        )}
        <ConfirmBtn {...props} action={{ type: 'lg_close' }} confirm="Yes, stop funding it">
          Stop funding it
        </ConfirmBtn>
      </div>
    </div>
  )
}

function EventsCard(props: ScreenProps) {
  const { game } = props
  return (
    <div className="info-card">
      <h4>Host an event</h4>
      <p className="muted small">Once a year each.</p>
      {(Object.keys(EVENTS) as EventKind[]).map((k) => {
        const why = hostProblem(game, k)
        const e = EVENTS[k]
        return (
          <div key={k} className="button-wrap">
            <Btn {...props} action={{ type: 'ev_host', kind: k }} disabled={!!why} title={why ?? e.blurb}>
              {e.label}
            </Btn>
            <span className="muted small">
              {compact(e.cost)} cost, {compact(e.revenue)} back · {why ?? e.blurb}
            </span>
          </div>
        )
      })}
    </div>
  )
}

export function GiftsCard(props: ScreenProps) {
  const { game } = props
  const [sport, setSport] = useState<AthSport>('football')
  const targets = giftTargets(game, sport)
  const [school, setSchool] = useState('')
  const pick = targets.includes(school) ? school : targets[0]
  const [kind, setKind] = useState<GiftKind>('booster')
  const [amount, setAmount] = useState(1e6)
  const why = giftProblem(game, kind, amount)
  const gifts = youthOf(game).giving.gifts ?? []
  return (
    <div className="info-card">
      <h4>Give to a program</h4>
      <p className="muted small">{GIFT_KINDS[kind].blurb} Your kids' schools are listed first.</p>
      <div className="button-wrap">
        <select className="select small" value={sport} onChange={(e) => setSport(e.target.value as AthSport)}>
          {CLUB_SPORTS.map((x) => (
            <option key={x} value={x}>
              {ATH_NAMES[x]}
            </option>
          ))}
        </select>
        <select className="select small" value={pick} onChange={(e) => setSchool(e.target.value)}>
          {targets.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
      </div>
      <div className="button-wrap">
        <select className="select small" value={kind} onChange={(e) => setKind(e.target.value as GiftKind)}>
          {(Object.keys(GIFT_KINDS) as GiftKind[]).map((k) => (
            <option key={k} value={k}>
              {GIFT_KINDS[k].label}
            </option>
          ))}
        </select>
        <select className="select small" value={amount} onChange={(e) => setAmount(Number(e.target.value))}>
          {GIFT_AMOUNTS.map((x) => (
            <option key={x} value={x}>
              {compact(x)}
            </option>
          ))}
        </select>
        <Btn {...props} action={{ type: 'pg_gift', school: pick, sport, kind, amount }} disabled={!!why} title={why ?? undefined}>
          Give
        </Btn>
      </div>
      {why && <p className="muted small">{why}</p>}
      {gifts.length > 0 && (
        <ul className="small">
          {gifts.slice(-8).map((g, i) => (
            <li key={i}>
              Age {g.age}: {compact(g.amount)} {GIFT_KINDS[g.kind].label.toLowerCase()} to {g.school} {ATH_NAMES[g.sport].toLowerCase()}
              {g.name ? ` (${g.name})` : ''}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

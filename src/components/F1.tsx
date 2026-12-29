import { useState } from 'react'
import {
  ACADEMY,
  BUDGET_CAP,
  ENGINES,
  ENGINE_LEASE,
  ENTRY_BUILD,
  ENTRY_FEE,
  F1_GRID,
  FACILITIES,
  PRINCIPAL_PAY,
  PU_BUILD,
  RACES,
  RACE_TRIP,
  hostCost,
  paddockProblem,
  STAFF_TIERS,
  TD_PAY,
  applyProblem,
  buyPrice,
  buyProblem,
  driverMarket,
  enginePower,
  entryOdds,
  myF1,
  pace,
  puProblem,
  selfProblem,
  stakePrice,
  stakeValue,
  stakesOf,
  teamName,
  titleOffers,
  worldOf,
  type EngineId,
  type F1Facility,
} from '../game/f1'
import { nameCtx, nameIdea } from '../game/nameIdeas'
import type { Business } from '../game/types'
import { yearOf } from '../game/world'
import { compact, pct, type ScreenProps } from './format'
import { Btn, Dice } from './ui'

/** Formula 1: the grid, buying or entering a team, minority stakes, and running the teams you own. */
export function F1Panel(props: ScreenProps) {
  const { game } = props
  const w = worldOf(game)
  const mine = myF1(game)
  const [payer, setPayer] = useState('me')
  const [inhouse, setInhouse] = useState(false)
  const [share, setShare] = useState(1)
  const [name, setName] = useState('')
  const companies = game.businesses.filter((b) => !b.parentId && b.ownership > 0.5 && b.type !== 'f1_team')
  const biz = companies.find((b) => b.id === payer)
  const who = biz ? payer : 'me'
  const canInhouse = biz?.type === 'automaker'
  const stakes = stakesOf(game)
  return (
    <div className="info-card span-2">
      <h4>Formula 1</h4>
      <p className="muted small">
        Eleven teams, and the sport keeps it that way: buy one of the few teams whose owners will sell, take a minority stake in one that won't, or apply for a new entry (about {compact(ENTRY_FEE)} to
        the other teams plus {compact(ENTRY_BUILD)} to build, two years before the first race, and hard to get approved without a carmaker behind it). Bought by one of your companies, a team is a
        subsidiary; an automaker can keep it in-house as its racing department and build its own power unit. Budget cap {compact(BUDGET_CAP)} a year on the car. New rules reset the order in{' '}
        {w.nextReset}.
      </p>
      <F1Season {...props} />

      {mine.map((b) => (
        <TeamPanel key={b.id} {...props} b={b} />
      ))}

      <h5>Buy into a team</h5>
      <div className="button-wrap">
        <span className="small">Paid by</span>
        <select className="select small" value={who} onChange={(e) => (setPayer(e.target.value), setInhouse(false))}>
          <option value="me">You personally</option>
          {companies.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({compact(b.cash)} cash)
            </option>
          ))}
        </select>
        {who === 'me' ? (
          <select className="select small" value={share} onChange={(e) => setShare(Number(e.target.value))}>
            <option value={1}>Own all of it</option>
            <option value={0.75}>75%, co-investors take the rest</option>
            <option value={0.5}>50%, co-investors take the rest</option>
          </select>
        ) : (
          <label className="small" title={canInhouse ? '' : 'Only an automaker can run a team in-house'}>
            <input type="checkbox" checked={inhouse} disabled={!canInhouse} onChange={(e) => setInhouse(e.target.checked)} /> Keep it in-house as a racing department (automakers only)
          </label>
        )}
      </div>
      <div className="sky-scroll">
        <table className="metric-table small sky-table">
          <thead>
            <tr>
              <th>Team</th>
              <th>Owner</th>
              <th>Engine</th>
              <th>Worth</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {F1_GRID.map((t) => {
              const owned = mine.some((b) => b.f1!.slot === t.id)
              const why = buyProblem(game, t.id, who, inhouse, who === 'me' ? share : 1)
              const stake = stakes.find((k) => k.teamId === t.id)
              return (
                <tr key={t.id}>
                  <td>
                    <strong>{t.name}</strong>
                    <div className="muted">{t.base}</div>
                  </td>
                  <td>{owned ? 'You' : t.owner}</td>
                  <td>{t.engine === 'own' ? 'Own' : ENGINES[t.engine].name}</td>
                  <td>{compact(w.teams[t.id]?.value ?? t.value)}</td>
                  <td>
                    {owned ? (
                      <span className="muted">Yours</span>
                    ) : t.sale === 'control' ? (
                      <Btn {...props} action={{ type: 'f1_buy', teamId: t.id, payer: who, inhouse, mine: who === 'me' ? share : 1 }} disabled={!!why} title={why ?? undefined} primary>
                        Buy ({compact(buyPrice(game, t.id) * (who === 'me' ? share : 1))})
                      </Btn>
                    ) : t.sale === 'stake' ? (
                      stake ? (
                        <Btn {...props} action={{ type: 'f1_stake_sell', teamId: t.id }}>
                          Sell your {pct(stake.share)} ({compact(stakeValue(game, stake))})
                        </Btn>
                      ) : (
                        <Btn
                          {...props}
                          action={{ type: 'f1_stake', teamId: t.id }}
                          disabled={game.money < stakePrice(game, t.id, t.stake!)}
                          title="Personal investment: a share of the team's value, no say in running it"
                        >
                          Buy {pct(t.stake!)} ({compact(stakePrice(game, t.id, t.stake!))})
                        </Btn>
                      )
                    ) : (
                      <span className="muted">Not for sale</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <h5>Apply for a new entry</h5>
      <div className="button-wrap">
        <input className="input small" placeholder="Team name" value={name} onChange={(e) => setName(e.target.value)} />
        <Dice onPick={() => setName(nameIdea('company', nameCtx(game, 'f1_team'), Math.random, 30))} />
        <Btn
          {...props}
          action={{ type: 'f1_apply', payer: who, name, inhouse }}
          disabled={!!applyProblem(game, who, inhouse)}
          title={applyProblem(game, who, inhouse) ?? `About a ${pct(entryOdds(game, who))} chance of approval`}
        >
          Apply ({compact(ENTRY_FEE + ENTRY_BUILD)}, ~{pct(entryOdds(game, who))} odds)
        </Btn>
      </div>
      <p className="muted small">If it's turned down you only lose the application costs, and you can apply again right away, though every try in the same year lowers the odds a little. A carmaker behind it, deep pockets and fame all help.</p>
    </div>
  )
}

export function TeamPanel(props: ScreenProps & { b: Business }) {
  const { game, b } = props
  const f = b.f1!
  const [seat, setSeat] = useState(0)
  const parent = b.parentId ? game.businesses.find((x) => x.id === b.parentId) : undefined
  const building = !!f.firstRace && f.firstRace > game.character.age
  const last = f.last
  const market = driverMarket(game)
  const offers = titleOffers(game, b)
  const own = game.businesses.filter((x) => !x.parentId && x.ownership > 0.5 && x.type !== 'f1_team')
  const puWhy = puProblem(game, b)
  const selfWhy = selfProblem(game)
  return (
    <div className="info-card">
      <h4>
        {teamName(b)}
        {parent ? <span className="muted small"> · {f.inhouse ? `${parent.name}'s in-house racing department` : `subsidiary of ${parent.name}`}</span> : null}
      </h4>
      {building ? (
        <p className="small">Building the team: first race at age {f.firstRace}. The factory is going up and the engineers are being hired.</p>
      ) : (
        <p className="small">
          {last ? (
            <>
              Last season <strong>P{last.pos}</strong> ({last.points} pts, {last.wins} win{last.wins === 1 ? '' : 's'}, {last.podiums} podium{last.podiums === 1 ? '' : 's'}).{' '}
            </>
          ) : null}
          Car {f.car}/100 · engine {f.engine === 'own' ? `own power unit (${f.pu?.rating})` : `${ENGINES[f.engine].name} (${enginePower(f)})`} · race pace {Math.round(pace(f))} · worth{' '}
          <strong>{compact(f.value)}</strong>
          {f.titles ? ` · ${f.titles} constructors' title${f.titles > 1 ? 's' : ''}` : ''}
          {f.penalty ? <span className="negative"> · cap-breach penalty ({f.penalty} yr)</span> : null}
        </p>
      )}
      {last && (
        <p className="small muted">
          Money last year: prize fund {compact(last.prize)}, title sponsor {compact(last.title)}, partners {compact(last.partners)}
          {last.pu ? `, engine customers ${compact(last.pu)}` : ''}. Revenue {compact(b.lastYear.revenue)}, costs {compact(b.lastYear.costs)}, profit{' '}
          <span className={b.lastYear.profit >= 0 ? 'positive' : 'negative'}>{compact(b.lastYear.profit)}</span>.
        </p>
      )}

      <div className="button-wrap">
        <label className="small">
          Car budget{' '}
          <select className="select small" disabled={props.locked} value={f.spend} onChange={(e) => props.run({ type: 'f1_spend', id: b.id, spend: Number(e.target.value) })}>
            {[0.7, 0.85, 1, 1.05].map((x) => (
              <option key={x} value={x}>
                {x > 1 ? `Over the cap (${compact(BUDGET_CAP * x)}, risky)` : `${Math.round(x * 100)}% of the cap (${compact(BUDGET_CAP * x)})`}
              </option>
            ))}
          </select>
        </label>
        <label className="small">
          Team principal{' '}
          <select className="select small" disabled={props.locked} value={f.principal} onChange={(e) => props.run({ type: 'f1_staff', id: b.id, role: 'principal', tier: Number(e.target.value) })}>
            {STAFF_TIERS.map((t, i) => (
              <option key={t} value={i}>
                {t} ({compact(PRINCIPAL_PAY[i])}/yr)
              </option>
            ))}
          </select>
        </label>
        <label className="small">
          Technical director{' '}
          <select className="select small" disabled={props.locked} value={f.td} onChange={(e) => props.run({ type: 'f1_staff', id: b.id, role: 'td', tier: Number(e.target.value) })}>
            {STAFF_TIERS.map((t, i) => (
              <option key={t} value={i}>
                {t} ({compact(TD_PAY[i])}/yr)
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="button-wrap">
        {(Object.keys(FACILITIES) as F1Facility[]).map((k) => {
          const lv = f[k]
          const fac = FACILITIES[k]
          return lv < 3 ? (
            <Btn key={k} {...props} action={{ type: 'f1_facility', id: b.id, kind: k }} disabled={b.cash < fac.cost[lv + 1]} title={`Now: ${fac.levels[lv].toLowerCase()}`}>
              Upgrade {fac.name.toLowerCase()} ({compact(fac.cost[lv + 1])})
            </Btn>
          ) : (
            <span key={k} className="small muted">
              {fac.levels[3]}
            </span>
          )
        })}
        <label className="small">
          Academy{' '}
          <select className="select small" disabled={props.locked} value={f.academy} onChange={(e) => props.run({ type: 'f1_academy', id: b.id, level: Number(e.target.value) })}>
            {ACADEMY.map((a, i) => (
              <option key={a.name} value={i}>
                {a.name}
                {a.cost ? ` (${compact(a.cost)}/yr)` : ''}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted small">
        A better technical director, wind tunnel and simulator develop the car faster. Teams lower down get more wind-tunnel time, so the field closes up. Going over the cap is faster but the FIA
        usually finds out.
      </p>

      <h5>Engine</h5>
      <div className="button-wrap">
        {!f.pu &&
          (Object.keys(ENGINES) as Exclude<EngineId, 'own'>[])
            .filter((k) => ENGINES[k].customers)
            .map((k) => (
              <Btn key={k} {...props} action={{ type: 'f1_engine', id: b.id, engine: k }} disabled={f.engine === k || f.nextEngine === k}>
                {ENGINES[k].name} ({ENGINES[k].power}){f.nextEngine === k ? ' from next year' : ''}
              </Btn>
            ))}
        <Btn {...props} action={{ type: 'f1_pu', id: b.id }} disabled={!!puWhy} title={puWhy ?? undefined} primary={!puWhy}>
          Build our own power unit ({compact(PU_BUILD)}/yr for 3 yrs)
        </Btn>
        {parent?.type === 'automaker' && (
          <Btn {...props} action={{ type: 'f1_inhouse', id: b.id, on: !f.inhouse }}>
            {f.inhouse ? 'Make it a separate subsidiary' : `Fold it into ${parent.name} as a racing department`}
          </Btn>
        )}
      </div>
      <p className="muted small">
        Customer engines cost {compact(ENGINE_LEASE)} a year.{' '}
        {f.pu
          ? f.pu.ready > game.character.age
            ? `Your power unit is being built: ready at ${f.pu.ready}.`
            : `Your power unit is rated ${f.pu.rating}${f.pu.customers ? ` and powers ${f.pu.customers} customer team${f.pu.customers > 1 ? 's' : ''}` : ''}.`
          : 'Only a team owned by your automaker can build its own engine; it makes the team a works team and helps the road cars.'}
      </p>

      <h5>Drivers</h5>
      <ul className="small plain-list">
        {f.drivers.map((d, i) => (
          <li key={d.name}>
            Seat {i + 1}: <strong>{d.name}</strong> · rated {d.rating} · {d.you ? 'you' : `${d.age}, ${compact(d.salary)}/yr, ${d.years} yr left`}
            {d.brings ? ` · brings ${compact(d.brings)}/yr in sponsors` : ''}
          </li>
        ))}
        {f.junior && (
          <li>
            Academy junior: <strong>{f.junior.name}</strong> · rated {f.junior.rating}{' '}
            <Btn {...props} action={{ type: 'f1_junior', id: b.id, seat }}>
              Promote to seat {seat + 1}
            </Btn>
          </li>
        )}
      </ul>
      <div className="button-wrap">
        <span className="small">Sign into</span>
        <select className="select small" value={seat} onChange={(e) => setSeat(Number(e.target.value))}>
          <option value={0}>Seat 1{f.drivers[0] ? ` (replacing ${f.drivers[0].name})` : ''}</option>
          <option value={1}>Seat 2{f.drivers[1] ? ` (replacing ${f.drivers[1].name})` : ''}</option>
        </select>
        <Btn {...props} action={{ type: 'f1_self', id: b.id, seat }} disabled={!!selfWhy} title={selfWhy ?? undefined}>
          Drive it yourself
        </Btn>
      </div>
      <div className="sky-scroll">
        <table className="metric-table small sky-table">
          <tbody>
            {market.map((d) => (
              <tr key={d.name}>
                <td>
                  <strong>{d.name}</strong>, {d.age}
                </td>
                <td>rated {d.rating}</td>
                <td>
                  {compact(d.salary)}/yr × {d.years}
                </td>
                <td>{d.brings ? `brings ${compact(d.brings)}` : ''}</td>
                <td>
                  <Btn {...props} action={{ type: 'f1_sign', id: b.id, name: d.name, seat }}>
                    Sign
                  </Btn>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h5>Title sponsor</h5>
      <p className="small">
        {f.title ? (
          <>
            {f.title.sponsor}, {compact(f.title.yearly)} a year, {f.title.years} yr left{f.title.own ? ' (your own company)' : ''}.
          </>
        ) : (
          'None yet. If you leave it empty, the commercial team signs the best offer at the end of the year.'
        )}
      </p>
      <div className="button-wrap">
        {offers.map((o) => (
          <Btn key={o.sponsor} {...props} action={{ type: 'f1_title', id: b.id, sponsor: o.sponsor }}>
            {o.sponsor}: {compact(o.yearly)}/yr × {o.years}
          </Btn>
        ))}
        {own.length > 0 && (
          <select className="select small" disabled={props.locked} value="" onChange={(e) => e.target.value && props.run({ type: 'f1_title', id: b.id, sponsor: '', own: e.target.value })}>
            <option value="">Make one of your companies the title sponsor…</option>
            {own.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        )}
      </div>
      <p className="muted small">
        Your own company as title sponsor pays the team from its marketing budget and gets the sales lift of a global sponsorship, like Red Bull with its teams. Year {yearOf(game)}.
      </p>
    </div>
  )
}

/** The season race by race: results, both championships, the title fight and race weekends you can go to. */
function F1Season(props: ScreenProps) {
  const { game } = props
  const w = worldOf(game)
  const [view, setView] = useState<'races' | 'drivers' | 'teams'>('races')
  const [race, setRace] = useState(7)
  const races = w.races ?? []
  const place = (n: number) => (n ? `P${n}` : 'DNF')
  const go = paddockProblem(game, false, race)
  const host = paddockProblem(game, true, race)
  return (
    <>
      {w.standings.length > 0 && (
        <details className="small">
          <summary>
            {w.year} season: {w.champion} won the constructors'{w.driverChampion ? `, ${w.driverChampion} the drivers'` : ''}
          </summary>
          {(w.story ?? []).length > 0 && (
            <ul className="plain-list muted">
              {w.story!.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          )}
          <nav className="tabs sub-tabs">
            {(
              [
                ['races', `Races (${races.length})`],
                ['drivers', 'Drivers'],
                ['teams', 'Constructors'],
              ] as const
            ).map(([k, label]) => (
              <button key={k} className={view === k ? 'active' : ''} onClick={() => setView(k)}>
                {label}
              </button>
            ))}
          </nav>
          {view === 'races' && (
            <table className="metric-table small">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Grand Prix</th>
                  <th>Winner</th>
                  <th>Podium</th>
                  <th>Yours</th>
                </tr>
              </thead>
              <tbody>
                {races.map((r) => (
                  <tr key={r.round}>
                    <td>{r.round}</td>
                    <td>{r.name.replace(' Grand Prix', '')}</td>
                    <td>
                      {r.winner} <span className="muted">({r.team})</span>
                    </td>
                    <td className="muted">{r.podium.slice(1).join(', ')}</td>
                    <td>{r.yours?.map((y) => `${y.driver.split(' ').slice(-1)[0]} ${place(y.place)}`).join(', ') ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {view === 'drivers' && (
            <ol className="small">
              {(w.driverStandings ?? []).map((d) => (
                <li key={d.name} className={d.you ? 'positive' : ''}>
                  {d.name} ({d.team}) · {d.points} pts{d.wins ? ` · ${d.wins} win${d.wins > 1 ? 's' : ''}` : ''}
                  {d.you ? ' (you)' : ''}
                </li>
              ))}
            </ol>
          )}
          {view === 'teams' && (
            <ol className="small">
              {w.standings.map((t) => (
                <li key={t.id} className={t.you ? 'positive' : ''}>
                  {t.name} · {t.points} pts{t.wins ? ` · ${t.wins} win${t.wins > 1 ? 's' : ''}` : ''}
                  {t.you ? ' (yours)' : ''}
                </li>
              ))}
            </ol>
          )}
        </details>
      )}
      {(myF1(game).length > 0 || stakesOf(game).length > 0) && (
        <>
          <h5>Race weekends</h5>
          <p className="muted small">
            Owners and team partners get paddock passes. Team owners can also host clients and big names in the team's Paddock Club suite: some of it turns into business for your biggest company or a
            new contact. Starred races are the glamour weekends.
          </p>
          <div className="button-wrap">
            <select className="select small" value={race} onChange={(e) => setRace(Number(e.target.value))}>
              {RACES.map((r, i) => (
                <option key={r.name} value={i}>
                  {i + 1}. {r.name}
                  {r.host ? ' ★' : ''}
                </option>
              ))}
            </select>
            <Btn {...props} action={{ type: 'f1_race', race, host: false }} disabled={!!go} title={go ?? undefined}>
              Go ({compact(RACE_TRIP)})
            </Btn>
            <Btn {...props} action={{ type: 'f1_race', race, host: true }} disabled={!!host} title={host ?? undefined}>
              Host clients in the Paddock Club ({compact(RACE_TRIP + hostCost(race))})
            </Btn>
          </div>
        </>
      )}
    </>
  )
}

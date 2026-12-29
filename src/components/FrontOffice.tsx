import {
  DEPTS,
  DEPT_COST,
  FACILITIES,
  TV_DEALS,
  apron,
  capOf,
  concertRevenue,
  deptCost,
  districtCost,
  extensionAsk,
  facilityCost,
  hasLocalTv,
  leagueRule,
  midLevel,
  networkCost,
  patchOffers,
  payrollOf,
  releaseCost,
  rosterFull,
  taxLine,
  tradeAsk,
  SPORT_RULES,
  type Dept,
  type Facility,
  type TvDeal,
} from '../game/frontoffice'
import { shareOf, type Team } from '../game/sports'
import { compact, type ScreenProps } from './format'
import { GmSearch } from './Hiring'
import { FaNegotiate, Franchise, PlayerLine, TradeMachine, contractMarks } from './LeagueDepth'
import { Btn } from './ui'
import { useState } from 'react'
import { mediaCompanies } from '../game/media'
import { networkLaunchProblem, networkMoveProblem, networkValue, networksOf, rightsFee } from '../game/mediaco'

/** The roster, the cap, the draft, trades and the business around the games, for a team you run. */
export function FrontOffice(props: ScreenProps & { t: Team }) {
  const { game, run, locked, t } = props
  const fo = t.fo
  if (!fo) return null
  const rules = SPORT_RULES[t.sport]
  const soccer = t.sport === 'soccer'
  const share = shareOf(t)
  const pay = payrollOf(fo, t)
  const dead = fo.dead.reduce((sum, d) => sum + d.yearly, 0)
  const players = [...fo.players].sort((a, b) => b.rating - a.rating)
  const capText =
    rules.cap === 'hard'
      ? `hard cap ${compact(capOf(t))} (${compact(capOf(t) - pay)} room)`
      : rules.cap === 'soft'
        ? `cap ${compact(capOf(t))}, tax line ${compact(taxLine(t))}, second apron ${compact(apron(t))}, mid-level exception ${compact(midLevel(t))}`
        : rules.cap === 'tax'
          ? `tax line ${compact(taxLine(t))}`
          : `no cap · keep wages under 85% of revenue`
  const patches = fo.patch ? [] : patchOffers(game, t)
  return (
    <details className="sky-planner" open>
      <summary>
        <strong>Front office</strong> · GM {fo.gm.name} ({fo.gm.skill}) · payroll {compact(pay)} · {capText}
        {fo.embargo ? ' · transfer embargo' : ''}
      </summary>
      <p className="muted small">{leagueRule(t)}</p>

      <h5>Staff</h5>
      <GmSearch {...props} t={t} />
      <div className="button-wrap">
        {(Object.keys(DEPTS) as Dept[]).map((d) => (
          <select
            key={d}
            className="select small"
            value={fo.depts[d]}
            disabled={locked}
            title={DEPTS[d].blurb}
            onChange={(e) => run({ type: 'fo_dept', teamId: t.id, dept: d, level: Number(e.target.value) })}
          >
            {DEPTS[d].levels.map((l, i) => (
              <option key={l} value={i}>
                {DEPTS[d].label}: {l}
                {DEPT_COST[i] ? ` (${compact(deptCost(t, i))}/yr)` : ''}
              </option>
            ))}
          </select>
        ))}
      </div>
      <div className="button-wrap">
        {(Object.keys(FACILITIES) as Facility[])
          .filter((f) => f !== 'academy' || soccer)
          .map((f) => {
            const lvl = fo.facilities[f]
            const cost = Math.round(facilityCost(t, f) * share)
            return lvl >= 2 ? (
              <span key={f} className="chip">
                {FACILITIES[f].label}: {FACILITIES[f].levels[lvl].toLowerCase()}
              </span>
            ) : (
              <Btn key={f} {...props} action={{ type: 'fo_facility', teamId: t.id, facility: f }} disabled={game.money < cost} title={FACILITIES[f].blurb}>
                {FACILITIES[f].label}: {FACILITIES[f].levels[lvl + 1].toLowerCase()} ({compact(cost)})
              </Btn>
            )
          })}
      </div>

      <h5>
        Roster ({fo.players.length}/{rules.size + 3}){dead ? ` · dead money ${compact(dead)}` : ''}
      </h5>
      <table className="stock-table small">
        <thead>
          <tr>
            <th>Player</th>
            <th>Age</th>
            <th>Rating</th>
            <th>Pay</th>
            <th>Years</th>
            <th>Last season</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {players.map((p) => (
            <tr key={p.id}>
              <td>
                {p.name} <span className="muted">{p.pos}</span>
                {p.homegrown ? ' 🏠' : ''}
                {p.injury ? <span className="negative"> hurt {Math.round(p.injury * 100)}%</span> : null}
                {contractMarks(p) ? <div className="muted small">{contractMarks(p)}</div> : null}
              </td>
              <td>{p.age}</td>
              <td>
                {p.rating}
                {p.potential > p.rating + 2 ? <span className="muted"> → {p.potential}</span> : null}
              </td>
              <td>{compact(p.salary)}</td>
              <td>{p.years}</td>
              <td>
                <PlayerLine sport={t.sport} p={p} />
              </td>
              <td>
                {p.years <= 2 && (
                  <Btn {...props} action={{ type: 'fo_extend', teamId: t.id, playerId: p.id }} title={`Asks ${compact(extensionAsk(t, p))} a year`}>
                    Extend
                  </Btn>
                )}
                <Btn {...props} action={{ type: 'fo_shop', teamId: t.id, playerId: p.id }}>
                  {soccer ? 'Sell' : 'Trade away'}
                </Btn>
                <Btn {...props} action={{ type: 'fo_release', teamId: t.id, playerId: p.id }} danger title={`Still owed: ${compact(releaseCost(t, p))}`}>
                  Release
                </Btn>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <label className="check small">
        <input type="checkbox" checked={fo.autoResign !== false} disabled={locked} onChange={(e) => run({ type: 'fo_auto', teamId: t.id, on: e.target.checked })} /> Let {fo.gm.name} re-sign good
        players whose deals run out, and spend the payroll budget in free agency
      </label>

      <h5>{rules.draft ? `Draft board · you pick ${ordinal(fo.slot)}` : 'Academy graduates'}</h5>
      {rules.draft && (
        <p className="muted small">
          Your picks: {fo.picks.length ? fo.picks.map((p) => `${p.year} ${p.round === 1 ? '1st' : '2nd'}${p.from ? ` (from ${p.from})` : ''}`).join(', ') : 'none'}. Scouting decides how close the
          guesses are.{t.sport === 'baseball' ? ' Baseball rookies take years in the minors to reach the big leagues.' : ''}
        </p>
      )}
      {fo.board.length ? (
        <ul className="small plain-list">
          {fo.board.map((p) => (
            <li key={p.id}>
              {p.name} · {p.pos} · {p.age} · {p.from} · scouts say {p.guess} now, up to {p.ceiling}{' '}
              {fo.choice === p.id ? (
                <span className="chip">Your pick</span>
              ) : (
                <Btn {...props} action={{ type: 'fo_draft', teamId: t.id, prospectId: p.id }}>
                  {rules.draft ? 'Take him' : 'Promote'}
                </Btn>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">{soccer ? 'Build a better academy to produce players.' : 'No first-round pick this year.'}</p>
      )}

      <h5>{soccer ? 'Transfer market' : 'Free agents'}</h5>
      <ul className="small plain-list">
        {fo.fa.map((p) => (
          <li key={p.id}>
            <strong>{p.name}</strong> · {p.pos} · {p.age} · rating {p.rating} · {compact(p.salary)} a year for {p.years}
            {p.fee ? ` · fee ${compact(p.fee)} to ${p.team}` : ''}{' '}
            <Btn {...props} action={{ type: 'fo_sign', teamId: t.id, playerId: p.id, overpay: false }} disabled={rosterFull(t, fo) || game.money < (p.fee ?? 0) * share}>
              {p.fee ? 'Bid' : 'Offer'}
            </Btn>
            <Btn
              {...props}
              action={{ type: 'fo_sign', teamId: t.id, playerId: p.id, overpay: true }}
              disabled={rosterFull(t, fo) || game.money < (p.fee ?? 0) * share}
              title="20% more salary: they almost always say yes"
            >
              Overpay
            </Btn>
            <FaNegotiate {...props} t={t} p={p} />
          </li>
        ))}
      </ul>

      <h5>Trade targets</h5>
      <ul className="small plain-list">
        {fo.block.map((p) => {
          const ask = tradeAsk(t, fo, p.id)
          const enough = !!ask && ask.value >= ask.ask
          const give = ask ? [...ask.players.map((x) => `${x.name} (${x.rating})`), ...ask.picks.map((x) => `${x.year} ${x.round === 1 ? '1st' : '2nd'}`)].join(', ') : ''
          return (
            <li key={p.id}>
              <strong>{p.name}</strong> ({p.team}) · {p.pos} · {p.age} · rating {p.rating} · {compact(p.salary)} × {p.years} ·{' '}
              <span className="muted">{enough ? `they want ${give}` : 'you don’t have enough to offer'}</span>{' '}
              <Btn {...props} action={{ type: 'fo_trade', teamId: t.id, targetId: p.id }} disabled={!enough}>
                Make the trade
              </Btn>
            </li>
          )
        })}
      </ul>

      <TradeMachine {...props} t={t} />
      <Franchise t={t} />

      <h5>The business</h5>
      {fo.last && (
        <p className="muted small">
          Last year: {compact(fo.last.revenue)} from TV, sponsors, suites and events · {compact(fo.last.costs)} for staff, GM and taxes{fo.last.note ? ` · ${fo.last.note}` : ''}
        </p>
      )}
      <div className="button-wrap">
        {hasLocalTv(t) && (
          <select className="select small" value={fo.tv} disabled={locked} title={TV_DEALS[fo.tv].blurb} onChange={(e) => run({ type: 'fo_tv', teamId: t.id, tv: e.target.value as TvDeal })}>
            {(Object.keys(TV_DEALS) as TvDeal[]).map((k) => (
              <option key={k} value={k}>
                Local TV: {TV_DEALS[k].label}
                {k === 'network' && !fo.network ? ` (${compact(networkCost(t) * share)} to launch)` : ''}
              </option>
            ))}
          </select>
        )}
        <label className="check small">
          <input type="checkbox" checked={fo.concerts} disabled={locked} onChange={(e) => run({ type: 'fo_concerts', teamId: t.id, on: e.target.checked })} /> Concerts and events (~
          {compact(concertRevenue(t))}/yr)
        </label>
        {fo.districtDone ? (
          <span className="chip">District open</span>
        ) : fo.district ? (
          <span className="chip">District: {fo.district.yearsLeft} yr left</span>
        ) : (
          <Btn {...props} action={{ type: 'fo_district', teamId: t.id }} disabled={game.money < districtCost(t) * share}>
            Build a stadium district ({compact(districtCost(t) * share)})
          </Btn>
        )}
      </div>
      <p className="muted small">{TV_DEALS[fo.tv].blurb}</p>
      {hasLocalTv(t) && <TeamNetwork {...props} t={t} />}
      <p className="small">
        {fo.patch ? `${soccer ? 'Shirt' : 'Jersey'} sponsor: ${fo.patch.brand}, ${compact(fo.patch.yearly)} a year, ${fo.patch.years} yr left. ` : ''}
      </p>
      {patches.length > 0 && (
        <div className="button-wrap">
          <span className="small">{soccer ? 'Shirt sponsor offers' : 'Jersey patch offers'}:</span>
          {patches.map((o, i) => (
            <Btn key={o.brand} {...props} action={{ type: 'fo_patch', teamId: t.id, i }}>
              {o.brand}: {compact(o.yearly)}/yr × {o.years}
            </Btn>
          ))}
        </div>
      )}
      {t.sport === 'football' && !fo.patch && <p className="muted small">The NFL doesn't allow jersey patches.</p>}
      <p className="muted small">Your own companies can take the patch too, under Sponsorships below. Naming rights are on the Stadium panel.</p>
    </details>
  )
}

const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`

/** Who owns the team's channel, and moving it into (or starting it at) one of your media companies. */
function TeamNetwork(props: ScreenProps & { t: Team }) {
  const { game, t } = props
  const fo = t.fo!
  const cos = mediaCompanies(game)
  const [bizId, setBizId] = useState(cos[0]?.id ?? '')
  const net = fo.network?.outletId ? networksOf(game).find((x) => x.o.id === fo.network!.outletId) : undefined
  if (fo.network?.outletId)
    return (
      <p className="small">
        {net ? `${fo.network.name} belongs to ${net.b.name}` : `${fo.network.name} belongs to an outside owner now`}. The team gets {compact(rightsFee(t))} a year for its local games.
        {net ? ' Ads, cable fees and the rest of the channel are on the media company’s books (Sports tab).' : ''}
      </p>
    )
  if (!cos.length) return fo.network ? <p className="muted small">A media company you run could buy {fo.network.name} from the team, pay the team a rights fee, and run the channel on its own books.</p> : null
  const why = fo.network ? networkMoveProblem(game, t.id, bizId) : networkLaunchProblem(game, t.id, bizId)
  return (
    <div className="button-wrap">
      {cos.length > 1 && (
        <select className="select small" value={bizId} onChange={(e) => setBizId(e.target.value)}>
          {cos.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}
      {fo.network ? (
        <Btn {...props} action={{ type: 'network_move', teamId: t.id, businessId: bizId }} disabled={!!why} title={why ?? undefined}>
          Sell {fo.network.name} to {cos.find((c) => c.id === bizId)?.name} ({compact(networkValue(t))}, you get {compact(networkValue(t) * shareOf(t))})
        </Btn>
      ) : (
        <Btn {...props} action={{ type: 'network_launch', teamId: t.id, businessId: bizId }} disabled={!!why} title={why ?? undefined}>
          Start a network at {cos.find((c) => c.id === bizId)?.name} ({compact(networkCost(t))}, paid by the company)
        </Btn>
      )}
      <span className="muted small">{why ?? `The team would get ${compact(rightsFee(t))} a year in rights fees.`}</span>
    </div>
  )
}

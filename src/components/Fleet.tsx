import { useState } from 'react'
import { companyCraft } from '../game/fleetco'
import {
  BROKER_CUT,
  CRUISES,
  REFIT,
  ROUTES,
  charterSeason,
  crewOf,
  cruiseCost,
  flightPlan,
  hasCrew,
  isAircraft,
  isBoat,
  isHelicopter,
  lengthFt,
  rangeNm,
  refitProblem,
  seatsOf,
  sinceRefit,
  tripProblem,
} from '../game/fleet'
import { CREW_LEVELS, LUXURY, itemCrew, type CrewLevel } from '../game/luxury'
import { canCharter } from '../game/toys'
import type { LuxuryItem } from '../game/types'
import { fmtMoney } from '../game/util'
import { compact, type ScreenProps } from './format'
import { Btn } from './ui'

/** Your yachts, jets and helicopters: crew, trips, charters and refits. */
export function Fleet(props: ScreenProps) {
  const { game } = props
  const fleet = game.lifestyle.items.filter((i) => isBoat(i) || isAircraft(i))
  const cos = companyCraft(game)
  if (!fleet.length && !cos.length) return <p className="muted">You don't own a boat or aircraft yet. Find them in the Showroom, or commission a yacht above.</p>
  return (
    <>
      <p className="muted small">
        Pick how you crew each one, take it somewhere real, or charter it out. Charter guests pay by the week for yachts and by the hour for jets; the broker keeps {Math.round(BROKER_CUT * 100)}%.
        Weeks you use it yourself come off the charter season.
      </p>
      <ul className="lux-grid">
        {fleet.map((i) => (
          <Craft key={i.id} {...props} i={i} />
        ))}
        {cos.map(({ b, x }) => (
          <Craft key={x.id} {...props} i={x} owner={b.name} />
        ))}
      </ul>
      {cos.length > 0 && <p className="muted small">Company jets and yachts: the company pays for your trips, and the IRS counts them as your income (personal use).</p>}
    </>
  )
}

function Craft(props: ScreenProps & { i: LuxuryItem; owner?: string }) {
  const { game, i, owner } = props
  const boat = isBoat(i)
  const places = boat ? Object.keys(CRUISES) : Object.keys(ROUTES).filter((r) => !isHelicopter(i) || ROUTES[r].nm <= rangeNm(i) * 2)
  const [where, setWhere] = useState(places.find((p) => !tripProblem(game, i.id, p)) ?? places[0])
  const def = LUXURY[i.kind]
  const season = charterSeason(game, i)
  const why = tripProblem(game, i.id, where)
  const cost = boat ? cruiseCost(i, where) : (flightPlan(i, where)?.cost ?? 0)
  const plan = boat ? null : flightPlan(i, where)
  const refitWhy = refitProblem(game, i.id)
  return (
    <li className="re-card">
      <h4>
        {i.name}
        {owner ? <span className="muted small"> · {owner}</span> : null}
      </h4>
      <p className="muted small">
        {def?.specs ?? ''} · worth {compact(i.value)} · {boat ? `${lengthFt(i)} ft` : `${rangeNm(i).toLocaleString('en-US')} nm range, ${seatsOf(i)} seats`}
        {sinceRefit(game, i) >= 3 ? ` · ${sinceRefit(game, i)} years since a refit` : ''}
      </p>
      {hasCrew(i) && !owner && (
        <div className="loan-row">
          <span className="small">Crew ({compact(itemCrew(i))}/yr)</span>
          <select className="select small" value={crewOf(i)} disabled={props.locked} onChange={(e) => props.run({ type: 'set_crew', itemId: i.id, level: e.target.value as CrewLevel })}>
            {(Object.keys(CREW_LEVELS) as CrewLevel[]).map((c) => (
              <option key={c} value={c}>
                {CREW_LEVELS[c].label}
              </option>
            ))}
          </select>
        </div>
      )}
      {hasCrew(i) && !owner && <p className="muted small">{CREW_LEVELS[crewOf(i)].blurb}</p>}
      <h5>{boat ? 'Take it cruising' : 'Fly somewhere'}</h5>
      <div className="button-wrap">
        <select className="select small" value={where} onChange={(e) => setWhere(e.target.value)}>
          {places.map((p) => (
            <option key={p} value={p}>
              {boat ? `${CRUISES[p].name} (${CRUISES[p].season})` : `${ROUTES[p].name} (${ROUTES[p].nm.toLocaleString('en-US')} nm)`}
            </option>
          ))}
        </select>
        <Btn {...props} action={{ type: 'fleet_trip', itemId: i.id, where }} disabled={!!why} primary>
          Go
        </Btn>
      </div>
      <p className="muted small">
        {boat ? CRUISES[where].blurb : ROUTES[where].blurb}{' '}
        {why ??
          (plan
            ? `${plan.hours} hours${plan.stops ? `, ${plan.stops} fuel stop${plan.stops > 1 ? 's' : ''}` : ' nonstop'}, ${fmtMoney(cost)} there and back.`
            : `${fmtMoney(cost)} in fuel, berths and fees.`)}
      </p>
      {canCharter(i) && !owner && (
        <>
          <h5>Charters</h5>
          <p className="small">
            {i.charter ? 'On the charter market. ' : ''}A season books about {season.units.toLocaleString('en-US')} {season.unit} at {compact(season.rate)} {boat ? 'a week' : 'an hour'}:{' '}
            {compact(season.gross)}, or {compact(season.net)} after the broker.
          </p>
          <div className="button-wrap">
            <Btn {...props} action={{ type: 'set_charter', itemId: i.id, on: !i.charter }} disabled={game.character.age < 18}>
              {i.charter ? 'Stop chartering' : 'Charter it out'}
            </Btn>
            <Btn {...props} action={{ type: 'refit', itemId: i.id }} disabled={!!refitWhy} title={refitWhy ?? undefined}>
              Refit ({compact(Math.round(i.value * REFIT.cost))})
            </Btn>
          </div>
        </>
      )}
    </li>
  )
}

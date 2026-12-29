import { useState } from 'react'
import { CASINO_KINDS, casinosOf, licenseOdds, type Casino } from '../game/casino'
import {
  AMENITIES,
  BIG_NIGHTS,
  COMPS,
  ONLINE_COST,
  amenityCost,
  amenityProblem,
  buyProblem,
  casinoListings,
  gamingTax,
  countOf,
  maxOf,
  STACKS,
  nightProblem,
  onlineProblem,
  type Amenity,
  type BigNight,
  type CompLevel,
} from '../game/casinoOps'
import { CITIES } from '../game/places'
import { compact, pct } from './format'
import { ActionButton, type PanelProps } from './Panels'

/** One open casino's money, amenities, comps and big nights. */
export function CasinoRunning(props: PanelProps & { c: Casino }) {
  const { c, game, run, locked } = props
  const open = (Object.keys(AMENITIES) as Amenity[]).filter((a) => countOf(c, a) < maxOf(c, a))
  const [ticked, setTicked] = useState<Amenity[]>([])
  // After a build some picks may be maxed out or too big for this casino: drop them.
  const picks = ticked.filter((a) => open.includes(a) && !amenityProblem({ ...game, money: Infinity }, c, a))
  const total = picks.reduce((sum, a) => sum + amenityCost(c, a), 0)
  const toggle = (a: Amenity) => setTicked((xs) => (xs.includes(a) ? xs.filter((x) => x !== a) : [...xs, a]))
  const [night, setNight] = useState<BigNight>('poker_series')
  const aWhy = !open.length ? 'Everything is built' : !picks.length ? 'Tick what to build' : game.money < total ? `Costs ${compact(total)}` : null
  const nWhy = nightProblem(game, c, night)
  const lines = Object.entries(c.lines ?? {}).filter(([, v]) => v > 0)
  return (
    <>
      {lines.length > 0 && (
        <p className="small muted">
          Last year: {lines.map(([k, v]) => `${k} ${compact(v)}`).join(' · ')} · costs {compact(c.lastYear.costs)} · gaming tax here {gamingTax(c.city).label}
        </p>
      )}
      {open.length > 0 && (
        <div className="button-wrap">
          {open.map((a) => {
            const why = amenityProblem({ ...game, money: Infinity }, c, a)
            return (
              <label key={a} className="check small" title={why ?? AMENITIES[a].blurb}>
                <input type="checkbox" checked={picks.includes(a)} disabled={!!why || locked} onChange={() => toggle(a)} /> {AMENITIES[a].label}
                {STACKS[a] ? ` (${countOf(c, a)} of ${maxOf(c, a)})` : ''} · {why ?? compact(amenityCost(c, a))}
              </label>
            )
          })}
          <ActionButton
            {...props}
            action={{ type: 'casino_amenities', casinoId: c.id, amenities: picks }}
            label={picks.length > 1 ? `Build all ${picks.length} (${compact(total)})` : picks.length ? `Build it (${compact(total)})` : 'Build'}
            disabled={!!aWhy}
            title={aWhy ?? undefined}
          />
        </div>
      )}
      <p className="small muted">
        Has:{' '}
        {(c.amenities ?? []).length
          ? [...new Set(c.amenities ?? [])].map((a) => (countOf(c, a) > 1 ? `${AMENITIES[a].label} x${countOf(c, a)}` : AMENITIES[a].label)).join(', ')
          : 'just the gaming floor'}
      </p>
      <div className="button-wrap">
        <select
          className="select small"
          value={c.comps ?? 'standard'}
          disabled={locked}
          title={COMPS[c.comps ?? 'standard'].blurb}
          onChange={(e) => run({ type: 'casino_comps', casinoId: c.id, comps: e.target.value as CompLevel })}
        >
          {(Object.keys(COMPS) as CompLevel[]).map((k) => (
            <option key={k} value={k}>
              {COMPS[k].label}
            </option>
          ))}
        </select>
        <select className="select small" value={night} onChange={(e) => setNight(e.target.value as BigNight)}>
          {(Object.keys(BIG_NIGHTS) as BigNight[]).map((n) => (
            <option key={n} value={n}>
              {BIG_NIGHTS[n].label} ({compact(BIG_NIGHTS[n].cost)})
            </option>
          ))}
        </select>
        <ActionButton {...props} action={{ type: 'casino_night', casinoId: c.id, night }} label="Host it" disabled={!!nWhy} title={nWhy ?? BIG_NIGHTS[night].blurb} />
      </div>
      <p className="muted small">
        {BIG_NIGHTS[night].label}: {BIG_NIGHTS[night].blurb}
        {nWhy ? ` (${nWhy})` : ''}
      </p>
    </>
  )
}

/** Casinos on the market, and the online arm. */
export function CasinoMarket(props: PanelProps) {
  const { game } = props
  const list = casinoListings(game)
  const o = casinosOf(game).online
  const oWhy = onlineProblem(game)
  return (
    <>
      <div className="info-card">
        <h4>Casinos for sale</h4>
        <p className="muted small">Owners sell every year. Tired casinos go cheap; you'd be buying a renovation. The gaming commission has to approve you.</p>
        <ul className="job-list">
          {list.map((l, i) => {
            const why = buyProblem(game, i)
            return (
              <li key={i}>
                <div className="small">
                  <strong>{l.name}</strong>
                  <span className="muted">
                    {' '}
                    · {CASINO_KINDS[l.kind].label} in {CITIES[l.city]?.name} · rating {l.rating}/100 · {compact(l.price)}
                  </span>
                  <div className="muted">
                    {l.amenities.length ? l.amenities.map((a) => AMENITIES[a].label).join(', ') : 'Just the gaming floor'} · approval odds {pct(Math.min(0.97, licenseOdds(game, l.city) + 0.15))}
                  </div>
                </div>
                <ActionButton {...props} action={{ type: 'casino_buy', listing: i }} label="Buy" disabled={!!why} title={why ?? undefined} />
              </li>
            )
          })}
        </ul>
      </div>
      <div className="info-card">
        <h4>Online casino and sportsbook</h4>
        {o ? (
          <p className="small">
            Running since {o.since}. Revenue {compact(o.revenue)} a year,{' '}
            <span className={o.lastProfit >= 0 ? 'positive' : 'negative'}>
              {o.lastProfit >= 0 ? 'profit' : 'loss'} {compact(Math.abs(o.lastProfit))}
            </span>
            . Grows with how big and well loved your casinos are.
          </p>
        ) : (
          <>
            <p className="muted small">
              Online casino games are legal in only a few states (New Jersey, Pennsylvania, Michigan) plus Nevada for sports, and in many countries. Launching costs {compact(ONLINE_COST)}, and the
              promotions lose money for the first few years before it turns a profit.
            </p>
            <ActionButton {...props} action={{ type: 'casino_online' }} label="Launch it" disabled={!!oWhy} title={oWhy ?? undefined} />
            {oWhy && <p className="muted small">{oWhy}</p>}
          </>
        )}
      </div>
    </>
  )
}

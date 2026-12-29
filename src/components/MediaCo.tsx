import { useState } from 'react'
import {
  ASKS,
  PACKAGES,
  TIERS,
  askingFee,
  bidOdds,
  bidProblem,
  carriageDue,
  carriageProblem,
  carried,
  carriers,
  carryCandidates,
  carryProblem,
  dealEnds,
  hitOdds,
  holderOf,
  isUp,
  leverage,
  mediacoOf,
  rightsFee,
  showIdea,
  showProblem,
  studios,
  type CarriageAsk,
  type ShowTier,
} from '../game/mediaco'
import { leverOf } from '../game/industry'
import { sportsOf } from '../game/sports'
import type { Business } from '../game/types'
import { compact, pct, type ScreenProps } from './format'
import { Btn, Dice } from './ui'

const yearOf = (p: ScreenProps) => p.game.character.birthYear + p.game.character.age

/** Shows the company makes and the library they leave behind. */
export function MediaShows(props: ScreenProps & { b: Business }) {
  const { game, b } = props
  const m = mediacoOf(b)
  const outs = studios(b)
  const [outletId, setOutletId] = useState(outs[0]?.id ?? '')
  const [tier, setTier] = useState<ShowTier>('comedy')
  const [name, setName] = useState('')
  const o = outs.find((x) => x.id === outletId) ?? outs[0]
  const why = o ? showProblem(game, b.id, o.id, tier) : 'Buy or launch a TV network or streaming service first.'
  return (
    <div className="sub-section">
      <p className="muted small">
        Real media companies live on what they make. A show costs its budget the year it's made, premieres the next year and turns out a hit, a solid show or a flop. Hits lift the outlet's audience,
        earn more than they cost and keep coming back. Everything that aired goes into the library, which earns licensing money from reruns and other streamers and slowly loses value.
      </p>
      <div className="ratio-grid">
        <div>
          <span className="muted small">Library</span>
          <strong>{compact(m.library)}</strong>
        </div>
        {m.last && (
          <>
            <div>
              <span className="muted small">Spent on shows last year</span>
              <strong>{compact(m.last.content)}</strong>
            </div>
            <div>
              <span className="muted small">Licensing last year</span>
              <strong>{compact(m.last.licensing)}</strong>
            </div>
          </>
        )}
      </div>
      <h5>Order a show</h5>
      {outs.length ? (
        <>
          <div className="button-wrap">
            <select className="select small" style={{ maxWidth: '100%' }} value={o?.id} onChange={(e) => setOutletId(e.target.value)}>
              {outs.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} (quality {x.quality})
                </option>
              ))}
            </select>
            <select className="select small" value={tier} onChange={(e) => setTier(e.target.value as ShowTier)}>
              {(Object.keys(TIERS) as ShowTier[]).map((k) => (
                <option key={k} value={k}>
                  {TIERS[k].label} · {compact(TIERS[k].budget)}
                </option>
              ))}
            </select>
            <input className="input small" placeholder="Title" value={name} onChange={(e) => setName(e.target.value)} />
            <Dice onPick={() => setName(showIdea())} />
            <Btn
              {...props}
              action={{
                type: 'show_order',
                businessId: b.id,
                outletId: o?.id ?? '',
                tier,
                name,
              }}
              disabled={!!why}
              title={why ?? undefined}
              primary
            >
              Order it
            </Btn>
          </div>
          <p className="muted small">
            {TIERS[tier].blurb} {o && `About a ${pct(hitOdds(o, tier, leverOf(b)), 0)} chance of a hit on ${o.name}: better outlets and a prestige content budget make more hits.`}
          </p>
          {why && <p className="small negative">{why}</p>}
        </>
      ) : (
        <p className="muted small">Shows need a TV network or streaming service. Buy or launch one on the Outlets tab.</p>
      )}
      {m.shows.length > 0 && (
        <table className="metric-table small">
          <thead>
            <tr>
              <th>Show</th>
              <th>On</th>
              <th>Budget</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {m.shows.map((x) => (
              <tr key={x.id}>
                <td>
                  <strong>{x.name}</strong>
                  <div className="muted">{TIERS[x.tier].label}</div>
                </td>
                <td>{b.outlets?.find((y) => y.id === x.outletId)?.name ?? '-'}</td>
                <td>{compact(x.budget)}</td>
                <td>
                  {!x.made ? 'In production, premieres next year' : x.result === 'hit' ? `Hit, season ${x.seasons}` : x.result === 'solid' ? `Solid, season ${x.seasons}` : 'Premieres this year'}
                </td>
                <td>
                  <Btn
                    {...props}
                    action={{
                      type: 'show_cancel',
                      businessId: b.id,
                      showId: x.id,
                    }}
                  >
                    Cancel
                  </Btn>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {(m.past ?? []).length > 0 && (
        <>
          <h5>Past shows</h5>
          <table className="metric-table small">
            <thead>
              <tr>
                <th>Show</th>
                <th>On</th>
                <th>How it went</th>
                <th>Off the air</th>
              </tr>
            </thead>
            <tbody>
              {[...(m.past ?? [])].reverse().map((x, i) => (
                <tr key={i}>
                  <td>
                    <strong>{x.name}</strong>
                    <div className="muted">{TIERS[x.tier].label}</div>
                  </td>
                  <td>{x.outlet}</td>
                  <td>
                    {x.how === 'flop'
                      ? 'Flopped, pulled after one season'
                      : `${x.result === 'hit' ? 'Hit' : x.result === 'solid' ? 'Solid' : 'Never aired'}${x.seasons ? `, ${x.seasons} season${x.seasons > 1 ? 's' : ''}` : ''}${x.how === 'canceled' ? ', canceled' : ''}`}
                  </td>
                  <td>{x.year}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}

/** Regional sports networks and national rights. */
export function MediaSports(props: ScreenProps & { b: Business }) {
  const { game, b } = props
  const nets = (b.outlets ?? []).filter((o) => o.kind === 'sports_network')
  const teams = sportsOf(game).teams
  const mine = mediacoOf(b).rights
  const yr = yearOf(props)
  const up = PACKAGES.filter((p) => isUp(p, yr))
  return (
    <>
      <div className="sub-section">
        <h5>Regional sports networks</h5>
        <p className="muted small">
          Like YES with the Yankees or SportsNet LA with the Dodgers. Your company owns the channel and pays each team a rights fee for its local games; the channel keeps the ads and cable fees, which
          go up when the teams win. Start one or bring a team's own network in from the team's front office (Sports teams), and add your other teams in the same state.
        </p>
        {nets.length === 0 && <p className="muted small">No sports networks yet.</p>}
        <ul className="lux-grid">
          {nets.map((o) => {
            const cands = carryCandidates(game, o)
            return (
              <li key={o.id} className="re-card">
                <h4>{o.name}</h4>
                <p className="small">
                  Worth <strong>{compact(o.value)}</strong> · audience {o.audience}
                  {o.lastYear.revenue > 0 && (
                    <span className={o.lastYear.profit >= 0 ? 'positive' : 'negative'}>
                      {' '}
                      · {o.lastYear.profit >= 0 ? 'profit' : 'loss'} {compact(Math.abs(o.lastYear.profit))} last year
                    </span>
                  )}
                </p>
                <p className="small">
                  Carries:{' '}
                  {(o.teams ?? [])
                    .map((id) => teams.find((t) => t.id === id))
                    .filter(Boolean)
                    .map((t) => `${t!.name} (${compact(rightsFee(t!))}/yr to the team)`)
                    .join(', ') || 'nobody right now'}
                </p>
                {cands.map((t) => {
                  const why = carryProblem(game, o.id, t.id)
                  return (
                    <Btn
                      key={t.id}
                      {...props}
                      action={{
                        type: 'network_carry',
                        outletId: o.id,
                        teamId: t.id,
                      }}
                      disabled={!!why}
                      title={why ?? undefined}
                    >
                      Add the {t.name}
                    </Btn>
                  )
                })}
              </li>
            )
          })}
        </ul>
      </div>
      <div className="sub-section">
        <h5>National sports rights</h5>
        <p className="muted small">
          Leagues sell their games in packages that run for years. Each package goes up for bids in the last year of its deal. Leagues want a big enough audience and a fee above what the current
          holder pays. They go on a TV network (3 packages each) or a streaming service (2, for packages that allow it), not a regional sports network. Like real networks, the ads roughly cover
          the fee; the profit comes from cable companies and subscribers paying more for a channel with big games (about 15% of the fee a year), plus viewers, fame and a channel no cable company
          can afford to drop.
        </p>
        {mine.length > 0 && (
          <p className="small">
            Yours:{' '}
            {mine.map((d) => `${PACKAGES.find((p) => p.id === d.pkg)?.label} on ${b.outlets?.find((o) => o.id === d.outletId)?.name ?? '-'} (${compact(d.fee)}/yr through ${d.until})`).join('; ')}
          </p>
        )}
        {mediacoOf(b).last && mediacoOf(b).last!.rights > 0 && (
          <p className="small">
            Last year: paid {compact(mediacoOf(b).last!.rights)} in fees, earned {compact(mediacoOf(b).last!.rightsAds)} in ads and {compact(mediacoOf(b).last!.rightsCarriage ?? 0)} in extra cable fees ·{' '}
            {(() => {
              const l = mediacoOf(b).last!
              const net = l.rightsAds + (l.rightsCarriage ?? 0) - l.rights
              return <strong className={net >= 0 ? 'positive' : 'negative'}>{(net >= 0 ? '+' : '-') + compact(Math.abs(net))}</strong>
            })()}
          </p>
        )}
        {up.length > 0 ? (
          <>
            <h5>Up for bids this year</h5>
            <ul className="lux-grid">
              {up.map((p) => (
                <BidCard key={p.id} {...props} b={b} pkg={p.id} />
              ))}
            </ul>
          </>
        ) : (
          <p className="muted small">Nothing is up for bids this year.</p>
        )}
        <table className="metric-table small">
          <thead>
            <tr>
              <th>Package</th>
              <th>Holder</th>
              <th>Fee/yr</th>
              <th>Deal ends</th>
            </tr>
          </thead>
          <tbody>
            {PACKAGES.map((p) => {
              const h = holderOf(game, p)
              return (
                <tr key={p.id}>
                  <td>
                    <strong>{p.label}</strong>
                    <div className="muted">
                      {p.league}
                      {p.stream ? ' · streaming allowed' : ''}
                    </div>
                  </td>
                  <td>{h.name}</td>
                  <td>{compact(h.fee)}</td>
                  <td>{isUp(p, yr) ? <strong>Up this year</strong> : dealEnds(p, yr)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}

function BidCard(props: ScreenProps & { b: Business; pkg: string }) {
  const { game, b } = props
  const p = PACKAGES.find((x) => x.id === props.pkg)!
  const outs = carriers(b, p)
  const ask = askingFee(game, p)
  const [outletId, setOutletId] = useState(outs[0]?.id ?? '')
  const [bid, setBid] = useState(ask)
  const o = outs.find((x) => x.id === outletId) ?? outs[0]
  const why = bidProblem(game, b.id, p.id, o?.id ?? '', bid)
  const h = holderOf(game, p)
  if (mediacoOf(b).bids[p.id] === yearOf(props)) {
    const won = mediacoOf(b).rights.find((r) => r.pkg === p.id)
    return (
      <li className="re-card">
        <h4>{p.label}</h4>
        <p className="small">
          {won ? (
            <span className="positive">
              Yours from next season: {compact(won.fee)} a year through {won.until}.
            </span>
          ) : (
            `${p.league} went with ${h.name} at ${compact(h.fee)} a year. The next chance comes when that deal ends.`
          )}
        </p>
      </li>
    )
  }
  return (
    <li className="re-card">
      <h4>{p.label}</h4>
      <p className="small">
        Now with {h.name} at {compact(h.fee)}/yr. The league expects about <strong>{compact(ask)}</strong> a year for {p.term} seasons and an audience near {p.reach}.
      </p>
      <div className="button-wrap">
        {outs.length > 1 && (
          <select className="select small" style={{ maxWidth: '100%' }} value={o?.id} onChange={(e) => setOutletId(e.target.value)}>
            {outs.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} (audience {x.audience})
              </option>
            ))}
          </select>
        )}
        <select className="select small" style={{ maxWidth: '100%' }} value={bid} onChange={(e) => setBid(Number(e.target.value))}>
          {[0.9, 1, 1.1, 1.2, 1.35, 1.5].map((k) => (
            <option key={k} value={Math.round((ask * k) / 1e6) * 1e6}>
              {compact(Math.round((ask * k) / 1e6) * 1e6)}/yr ({Math.round(k * 100)}% of ask)
            </option>
          ))}
        </select>
        <Btn
          {...props}
          action={{
            type: 'rights_bid',
            businessId: b.id,
            pkg: p.id,
            outletId: o?.id ?? '',
            bid,
          }}
          disabled={!!why}
          title={why ?? undefined}
          primary
        >
          Bid
        </Btn>
      </div>
      <p className="muted small">{why ?? (o ? `About ${pct(bidOdds(game, b, p, o, bid), 0)} to win. One bid per cycle.` : '')}</p>
    </li>
  )
}

/** Cable deals for the company's channels. */
export function MediaCarriage(props: ScreenProps & { b: Business }) {
  const { game, b } = props
  const outs = (b.outlets ?? []).filter(carried)
  if (!outs.length) return null
  return (
    <div className="sub-section">
      <h5>Carriage deals</h5>
      <p className="muted small">
        Cable and streaming bundles pay your channels a fee for every subscriber. When a deal runs out you can take their offer, push or play hardball. Push too hard and they drop you for part of the
        year. Sports rights and a big audience make you hard to drop.
      </p>
      <table className="metric-table small">
        <thead>
          <tr>
            <th>Channel</th>
            <th>Distributor</th>
            <th>Rate</th>
            <th>Runs through</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {outs.map((o) => (
            <tr key={o.id}>
              <td>{o.name}</td>
              <td>{o.carriage?.distributor ?? 'New deal at year end'}</td>
              <td>{o.carriage ? `${Math.round(o.carriage.rate * 100)}% of standard` : '-'}</td>
              <td>{o.carriage?.until ?? '-'}</td>
              <td>
                {carriageDue(game, o) ? (
                  <div className="button-wrap">
                    {(Object.keys(ASKS) as CarriageAsk[]).map((k) => {
                      const why = carriageProblem(game, b.id, o.id)
                      const risk = Math.max(0, ASKS[k].dark - leverage(b, o))
                      return (
                        <Btn
                          key={k}
                          {...props}
                          action={{
                            type: 'carriage_renew',
                            businessId: b.id,
                            outletId: o.id,
                            ask: k,
                          }}
                          disabled={!!why}
                          title={why ?? ASKS[k].blurb}
                        >
                          {ASKS[k].label} (+{Math.round(ASKS[k].raise * 100)}%{risk ? `, ${pct(risk, 0)} blackout` : ''})
                        </Btn>
                      )
                    })}
                  </div>
                ) : (
                  <span className="muted">Not due</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">A deal you don't answer in its last year renews at a small raise.</p>
    </div>
  )
}

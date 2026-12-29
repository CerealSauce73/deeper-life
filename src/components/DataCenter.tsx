import { useState } from 'react'
import { CLOUD_CAPEX, DC_SIZES, buildCost, buildProblem, cloudTargets, dcSaving, expandCost, expandProblem, runRate, type CloudUse, type DataCenter, type DcSize } from '../game/datacenter'
import { cloudSpinProblem } from '../game/divisions'
import { rateNow, spendOf } from '../game/vendors'
import { computeParts } from '../game/compute'
import type { Business, GameState } from '../game/types'
import { compact, pct, type ScreenProps } from './format'
import { Btn, ConfirmBtn, Dice } from './ui'
import { nameCtx, nameIdea } from '../game/nameIdeas'

/** Renting computing from a cloud vendor, or running the company's own data center. */
export function DataCenterView(props: ScreenProps & { b: Business }) {
  const { b, game } = props
  const [size, setSize] = useState<DcSize>('fit')
  const [backup, setBackup] = useState(true)
  const [name, setName] = useState('')
  const demand = spendOf(b, 'cloud')
  const rate = rateNow(game, b, 'cloud')
  const d = b.dc
  if (!d) {
    const why = buildProblem(game, b, demand, size, backup)
    return (
      <div className="info-card">
        <h4>Your own data center</h4>
        <ComputeBreakdown b={b} />
        <p className="muted small">
          {b.name} rents about {compact(demand)} a year of computing from the cloud. Building its own costs about two years of that up front and takes a year. After that it runs on power, staff and
          upkeep, far below cloud prices at scale, while a small one barely beats renting. Servers are replaced every five years. Without a backup site, an outage now and then takes you offline. Spare
          capacity can be rented out, and enough of that can grow into a cloud business of its own.
        </p>
        <table className="metric-table small">
          <thead>
            <tr>
              <th>Size</th>
              <th>Capacity/yr</th>
              <th>Up front</th>
              <th>Saving/yr</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {(Object.keys(DC_SIZES) as DcSize[]).map((k) => {
              const cap = demand * DC_SIZES[k].mult
              // Against what it pays now: a vendor deal under market makes building worth less.
              const save = dcSaving(cap, demand, backup) - Math.round(Math.min(cap, demand) * (1 - rate))
              return (
                <tr key={k} className={size === k ? 'active' : ''}>
                  <td>
                    <strong>{DC_SIZES[k].label}</strong>
                    <div className="muted">{DC_SIZES[k].blurb}</div>
                  </td>
                  <td>{compact(cap)}</td>
                  <td>{compact(buildCost(cap, backup))}</td>
                  <td className={save >= 0 ? 'positive' : 'negative'}>
                    {save < 0 ? '-' : ''}
                    {compact(Math.abs(save))}
                  </td>
                  <td>
                    <input type="radio" name={`dc-${b.id}`} checked={size === k} onChange={() => setSize(k)} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <div className="button-wrap">
          <label className="small">
            <input type="checkbox" checked={backup} onChange={(e) => setBackup(e.target.checked)} /> Backup site (+30%: outages drop from about 6% to 1% a year)
          </label>
          <Btn {...props} action={{ type: 'dc_build', businessId: b.id, size, backup }} disabled={!!why} title={why ?? undefined} primary>
            Build it
          </Btn>
        </div>
        <p className="muted small">
          {why ??
            `Savings are against what you pay now${rate < 1 ? ` (your vendor deal is ${pct(1 - rate, 1)} under market, about ${compact(demand * rate)} a year)` : ' (market rates)'}, before renting out spare capacity, with server replacement and the building spread over their lives.`}
        </p>
      </div>
    )
  }
  const last = d.last
  const building = d.ready > game.character.age
  const xWhy = expandProblem(game, b)
  const cWhy = cloudSpinProblem(game, b)
  return (
    <div className="info-card">
      <h4>Your own data center</h4>
      <ComputeBreakdown b={b} />
      {building ? (
        <p className="small">
          Under construction: online at {d.ready}. Capacity {compact(d.capacity)} a year.
        </p>
      ) : (
        <>
          <p className="small">
            Capacity {compact(d.capacity)} a year{d.adding ? ` (+${compact(d.adding.capacity)} at ${d.adding.ready})` : ''}, {d.backup ? 'with a backup site' : 'no backup site'}. Running cost{' '}
            {pct(runRate(d.capacity), 0)} of cloud prices. Servers due for replacement at {d.refreshAt}.
          </p>
          {last && (
            <p className="small">
              Last year it handled {compact(last.served)} of {compact(last.demand)} in computing ({pct(last.served / Math.max(1, d.capacity))} full)
              {last.overflow > 0 ? `, with ${compact(last.overflow)} spilling over to a cloud vendor` : ''}. {last.sold > 0 && <>Spare capacity rented out: {compact(last.sold)}. </>}
              Against renting it all, it{' '}
              <strong className={last.saved >= 0 ? 'positive' : 'negative'}>
                {last.saved >= 0 ? 'saved' : 'cost'} {compact(Math.abs(last.saved))}
              </strong>
              .
            </p>
          )}
        </>
      )}
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'dc_expand', businessId: b.id }} disabled={!!xWhy} title={xWhy ?? undefined}>
          Add 50% capacity
        </Btn>
        {!d.backup && (
          <Btn {...props} action={{ type: 'dc_backup', businessId: b.id }} disabled={b.cash < d.capacity * 0.6}>
            Build a backup site ({compact(d.capacity * 0.6)})
          </Btn>
        )}
        <Btn {...props} action={{ type: 'dc_sell', businessId: b.id, on: !d.sell }}>
          {d.sell ? 'Stop renting out spare capacity' : 'Rent out spare capacity'}
        </Btn>
        <ConfirmBtn {...props} action={{ type: 'dc_close', businessId: b.id }} confirm="Yes, sell it and go back to the cloud">
          Sell it and go back to the cloud
        </ConfirmBtn>
      </div>
      <h5>Turn it into a cloud business</h5>
      <p className="muted small">
        How AWS began: the data centers become a cloud division. It takes over the servers, hosts {b.name} as its first customer (8% under market while both are private) and sells the spare room to
        everyone else. Renting out spare capacity first gives it customers on day one. You can spin it off as its own company later from Divisions.
      </p>
      <div className="button-wrap">
        <input className="input small" placeholder="Cloud division name" value={name} onChange={(e) => setName(e.target.value)} />
        <Dice onPick={() => setName(nameIdea('company', nameCtx(game, 'cloud'), Math.random, 30))} />
        <Btn {...props} action={{ type: 'div_cloud', businessId: b.id, name }} disabled={!!cWhy} title={cWhy ?? undefined} primary>
          Make it a cloud division
        </Btn>
      </div>
      {cWhy && <p className="muted small">{cWhy}</p>}
      {!building && cloudTargets(game, b).length > 0 && (
        <>
          <h5>Move it into your cloud company</h5>
          <p className="muted small">
            Your cloud company takes the servers and hosts {b.name} as a customer. A division or parent gets them for free; a separate company pays book value ({compact(d.book)}).
          </p>
          <div className="button-wrap">
            {cloudTargets(game, b).map((x) => {
              const family = x.parentId === b.id || b.parentId === x.id
              return (
                <Btn
                  key={x.id}
                  {...props}
                  action={{ type: 'dc_move', businessId: b.id, toId: x.id }}
                  disabled={!family && x.cash < d.book}
                  title={!family && x.cash < d.book ? `${x.name} needs ${compact(d.book)}` : undefined}
                >
                  Move into {x.name}
                </Btn>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

/** A cloud company's data centers: what it can sell at most, how full they are, and building more. */
export function CloudFleetView(props: ScreenProps & { b: Business }) {
  const { b, game } = props
  const d = b.dc
  if (!d)
    return (
      <div className="info-card">
        <h4>Data centers</h4>
        <p className="muted small">Its data centers show up after its first year.</p>
      </div>
    )
  const last = d.last
  const full = (last?.served ?? 0) / Math.max(1, d.capacity)
  const hosting = game.businesses.filter((x) => x.id !== b.id && (b.jobs ?? []).some((j) => j.label === `Hosting for ${x.name}`))
  return (
    <div className="info-card">
      <h4>Data centers</h4>
      <p className="muted small">
        A cloud company sells what its servers can hold. Empty halls still cost power and wear, so margins are thin until they fill up; past 100% it turns customers away. New capacity costs about{' '}
        {CLOUD_CAPEX}× a year of what it can sell; replacing worn-out servers is part of its running costs.
      </p>
      <p className="small">
        Capacity <strong>{compact(d.capacity)}</strong> a year{d.adding ? ` (+${compact(d.adding.capacity)} online at ${d.adding.ready})` : ''}.
        {last && (
          <>
            {' '}
            Last year {pct(full)} full: {compact(last.sold)} sold to outside customers
            {last.served > last.sold ? `, ${compact(last.served - last.sold)} hosting your own companies` : ''}
            {last.overflow > 0 ? <span className="negative">, {compact(last.overflow)} of demand turned away</span> : ''}
            {last.running > 0 ? `, ${compact(last.running)} spent keeping empty servers running` : ''}.
          </>
        )}
      </p>
      {hosting.length > 0 && <p className="small">Hosting: {hosting.map((x) => x.name).join(', ')}.</p>}
      {last?.users && <CloudUsage d={d} users={last.users} game={game} b={b} />}
      <div className="button-wrap">
        {([0.25, 0.5, 1] as const).map((share) => {
          const why = expandProblem(game, b, share)
          return (
            <Btn key={share} {...props} action={{ type: 'dc_expand', businessId: b.id, share }} disabled={!!why} title={why ?? undefined}>
              {share === 1 ? 'Open a new region (+100%, 2 yrs)' : `Add ${share * 100}%`} ({compact(expandCost(b, share))})
            </Btn>
          )
        })}
        <label className="small">
          <input type="checkbox" checked={!!d.auto} disabled={props.locked} onChange={(e) => props.run({ type: 'dc_auto', businessId: b.id, on: e.target.checked })} /> Build on its own past 85% full
        </label>
      </div>
    </div>
  )
}

const USE_COLOR: Record<CloudUse['kind'], string> = { outside: '#2fa37a', own: '#8a5cd6', idle: '#9aa3ad', turned_away: '#d0574b' }

/** Who used the regular cloud capacity last year, against what there is. */
function CloudUsage({ d, users, game, b }: { d: DataCenter; users: CloudUse[]; game: GameState; b: Business }) {
  const cap = Math.max(1, d.capacity)
  const inside = users.filter((u) => u.kind !== 'turned_away')
  return (
    <>
      <h5>Capacity used last year</h5>
      <div style={{ display: 'flex', height: 12, borderRadius: 4, overflow: 'hidden', margin: '4px 0 8px' }}>
        {inside.map((u, i) => (u.amount > 0 ? <div key={i} title={`${u.label}: ${compact(u.amount)}`} style={{ flex: u.amount, background: USE_COLOR[u.kind] }} /> : null))}
      </div>
      <table className="metric-table small">
        <thead>
          <tr>
            <th>Who</th>
            <th className="num">Capacity used</th>
            <th className="num">Share</th>
            <th className="num">Revenue</th>
            <th className="num">Cost</th>
            <th className="num">Margin</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u, i) => {
            const own = u.kind === 'own' ? game.businesses.find((x) => x.name === u.label) : undefined
            return (
              <tr key={i}>
                <td>
                  <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: USE_COLOR[u.kind], marginRight: 6 }} />
                  {u.label}
                  {u.kind === 'own' && (
                    <span className="muted">
                      {' '}
                      · your company{own?.vendors?.contracts.cloud?.ownId === b.id ? ', under agreement' : ''}
                      {own && (own.listing || b.listing) ? ', market price' : ''}
                    </span>
                  )}
                </td>
                <td className="num">{compact(u.amount)}</td>
                <td className="num">{u.kind === 'turned_away' ? '' : `${Math.round((u.amount / cap) * 100)}%`}</td>
                <td className="num">{u.revenue ? compact(u.revenue) : ''}</td>
                <td className="num">{u.cost ? compact(u.cost) : ''}</td>
                <td className={`num${u.revenue - u.cost < 0 ? ' negative' : ''}`}>{u.revenue || u.cost ? compact(u.revenue - u.cost) : ''}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="muted small">Capacity is counted in what it would sell for in a year at market prices. Your companies pay 8% less unless either company is public.</p>
    </>
  )
}

/** What the company's computing is for, at cloud prices: staff, sites, customers and heavy workloads. */
function ComputeBreakdown({ b }: { b: Business }) {
  const parts = computeParts(b, b.lastYear.revenue)
  if (!parts.length) return null
  const total = parts.reduce((sum, p) => sum + p.amount, 0)
  return (
    <details className="small">
      <summary>
        What its computing is for: about <strong>{compact(total)}</strong> a year at cloud prices
      </summary>
      <table className="metric-table small">
        <tbody>
          {parts.map((p) => (
            <tr key={p.label}>
              <td>{p.label}</td>
              <td className="muted">
                {p.count !== undefined && p.each !== undefined ? `${Math.round(p.count).toLocaleString('en-US')} × ${p.each < 1 ? `${Math.round(p.each * 100)}¢` : compact(p.each)}` : ''}
              </td>
              <td>{compact(p.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">More staff, sites and customers mean more computing. Raising prices doesn't: fewer customers each pay more.</p>
    </details>
  )
}

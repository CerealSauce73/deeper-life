import { useState } from 'react'
import {
  FABRICS,
  LANDLORDS,
  LEASE_PER_MW,
  OEMS,
  POWER,
  NVIDIA_TIERS,
  allocation,
  canPreorder,
  discountFor,
  dealQuote,
  leverage,
  DEAL_SIZES,
  STANCES,
  nvidiaCheck,
  nvidiaDealProblem,
  nvidiaSpendOf,
  tenantsFor,
  tierOf,
  buyProblem,
  clusterCost,
  contractOffers,
  currentGen,
  genName,
  gpuPrice,
  gpusOwned,
  kwPer,
  liveMw,
  marketRate,
  pendingMw,
  resale,
  siteCost,
  siteProblem,
  ADDONS,
  addonCost,
  addonProblem,
  expandSiteProblem,
  siteLiveMw,
  siteTotalMw,
  siteKwh,
  type Fabric,
  type GpuVendor,
  type Oem,
  type PowerKind,
} from '../game/gpu'
import type { Business } from '../game/types'
import { yearOf } from '../game/world'
import type { DealStance, GpuSite, GpuUsage, SiteAddon } from '../game/gpu'
import { compact, type ScreenProps } from './format'
import { Btn, ConfirmBtn } from './ui'

const n = (x: number) => Math.round(x).toLocaleString('en-US')

/** A cloud company's GPU business: power and halls, clusters by generation, contracts and hourly rental. */
export function GpuView(props: ScreenProps & { b: Business }) {
  const { b, game } = props
  const f = b.gpu ?? { clusters: [], sites: [], contracts: [], loans: [] }
  const age = game.character.age
  const cur = currentGen(game)
  const live = liveMw(game, f)
  const coming = pendingMw(game, f)
  const need = f.clusters.reduce((a, c) => a + (c.gpus * kwPer(c.gen)) / 1000, 0)
  const offers = contractOffers(game, b).filter((o) => !f.contracts.some((k) => k.id === o.id && k.customer === o.customer))
  const debt = f.loans.reduce((a, l) => a + l.balance, 0)
  const last = f.last
  return (
    <div className="info-card span-2">
      <h4>AI compute (GPUs)</h4>
      <p className="muted small">
        How CoreWeave, Lambda and Nebius run. Power is the real limit: lease powered halls from a landlord or build your own campus, and GPUs without power sit in boxes. Nvidia rations its newest
        chips to big, committed buyers, so a signed contract gets you more. Rental prices fall about 20% a year as new generations arrive every two years, so a cluster earns most of its money early.
        The safe money is multi-year take-or-pay contracts; the rest rents by the hour.
      </p>
      <p className="small">
        Newest: <strong>{genName('nvidia', cur)}</strong> at about ${marketRate(game, 'nvidia', cur).toFixed(2)}/hr, {compact(gpuPrice(game, 'nvidia', cur))} a GPU. Power: {Math.round(live)} MW live
        {coming ? `, ${Math.round(coming)} MW coming` : ''}, your GPUs need about {Math.round(need)} MW. {n(gpusOwned(f))} GPUs owned{debt ? `, ${compact(debt)} borrowed against them` : ''}.
      </p>
      {last && (
        <p className="small">
          Last year: {n(last.used)} of {n(last.installed)} GPUs running. Contracts {compact(last.contracts)}, hourly rental {compact(last.onDemand)}
          {last.own ? `, your own companies ${compact(last.own)}` : ''}
          {last.backstop ? `, Nvidia's backstop ${compact(last.backstop)}` : ''}; electricity {compact(last.power)}, hall leases {compact(last.leases)}
          {last.interest ? `, interest ${compact(last.interest)}, loan payments ${compact(last.principal)}` : ''}
          {last.shortfall ? <span className="negative">, contract penalties {compact(last.shortfall)}</span> : ''}.
          {last.stranded > 0 && <span className="negative"> {n(last.stranded)} GPUs had no power.</span>}
        </p>
      )}
      <Usage {...props} />
      <Nvidia {...props} />
      <Tenants {...props} />
      <Sites {...props} />
      {f.clusters.length > 0 && (
        <table className="metric-table small">
          <thead>
            <tr>
              <th>Cluster</th>
              <th>GPUs</th>
              <th>Built by</th>
              <th>Rents for</th>
              <th>Cost</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {f.clusters.map((c) => (
              <tr key={c.id}>
                <td>
                  {genName(c.vendor, c.gen)}
                  {c.ready > age && <div className="muted">arrives at {c.ready}</div>}
                </td>
                <td>{n(c.gpus)}</td>
                <td>
                  {OEMS[c.oem].name}
                  <div className="muted">{FABRICS[c.fabric].name}</div>
                </td>
                <td>${marketRate(game, c.vendor, c.gen).toFixed(2)}/hr</td>
                <td>{compact(c.cost)}</td>
                <td>
                  {c.ready <= age && (
                    <ConfirmBtn {...props} action={{ type: 'gpu_sell', id: b.id, cluster: c.id }} confirm="Yes, sell them used">
                      Sell used ({compact(resale(game, c))})
                    </ConfirmBtn>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Buy {...props} />
      <BulkDeal {...props} />
      <h5>Contracts</h5>
      {f.contracts.length > 0 && (
        <ul className="small plain-list">
          {f.contracts.map((k) => (
            <li key={k.id + k.customer}>
              <strong>{k.customer}</strong>: {n(k.gpus)} GPUs ({genName('nvidia', k.minGen)} or newer) at ${k.rate.toFixed(2)}/hr, about {compact(k.gpus * k.rate * 8760)} a year, {k.years} yr left
            </li>
          ))}
        </ul>
      )}
      <p className="muted small">Offers this year. Big tech almost always pays; AI startups pay more often than not but some run out of money. You must have the GPUs running or pay penalties.</p>
      <ul className="small plain-list">
        {offers.map((o) => (
          <li key={o.id}>
            <strong>{o.customer}</strong>: {n(o.gpus)} GPUs ({genName('nvidia', o.minGen)} or newer) at ${o.rate.toFixed(2)}/hr for {o.years} years, about {compact(o.gpus * o.rate * 8760)} a year
            {o.risk > 0.01 ? <span className="muted"> · startup, riskier</span> : ''}{' '}
            <Btn {...props} action={{ type: 'gpu_sign', id: b.id, offer: o.id }}>
              Sign
            </Btn>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** One site: its phases, upgrades, and room to grow. */
function SiteCard(props: ScreenProps & { b: Business; x: GpuSite }) {
  const { b, game, x } = props
  const age = game.character.age
  const [mw, setMw] = useState(x.kind === 'lease' ? 10 : 100)
  const [addon, setAddon] = useState<SiteAddon>('liquid')
  const [name, setName] = useState(x.name)
  const [naming, setNaming] = useState(false)
  const total = siteTotalMw(x)
  const live = siteLiveMw(x, age)
  const why = expandSiteProblem(game, b, x, mw)
  const free = (Object.keys(ADDONS) as SiteAddon[]).filter((k) => !x.addons?.some((a) => a.kind === k))
  const pick = free.includes(addon) ? addon : free[0]
  const aWhy = pick ? addonProblem(game, b, x, pick) : 'Has every upgrade'
  if (x.campus)
    return (
      <div className="sub-section">
        <p className="small">
          <strong>{x.name}</strong>{' '}
          <span className="muted">
            · your campus · {Math.round(total)} MW of GPU halls, {Math.round(live)} MW of GPU capacity live · electricity ${siteKwh(x, age).toFixed(3)}/kWh. Buy land, file for power and build halls under Campuses above.
          </span>
        </p>
      </div>
    )
  return (
    <div className="sub-section">
      <p className="small">
        <strong>{x.name}</strong>{' '}
        {x.kind === 'build' && !naming && (
          <button className="link-button small" onClick={() => setNaming(true)}>
            ✎ Rename
          </button>
        )}
        {naming && (
          <span className="button-wrap" style={{ display: 'inline-flex' }}>
            <input className="input small" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            <Btn {...props} action={{ type: 'gpu_site_name', id: b.id, site: x.id, name }}>
              Save
            </Btn>
          </span>
        )}{' '}
        <span className="muted">
          · {x.kind === 'lease' ? `leased (${compact(total * LEASE_PER_MW)}/yr)` : POWER[x.power].name.toLowerCase()} · {Math.round(total)} MW in all, {Math.round(live)} MW of GPU capacity live
          {x.ready > age ? ` · first phase live at ${x.ready}` : ''}
          {(x.phases ?? []).map((p, i) => ` · phase ${i + 2}: ${p.mw} MW ${p.ready > age ? `live at ${p.ready}` : 'live'}`).join('')}
        </span>
      </p>
      {(x.addons ?? []).length > 0 && (
        <p className="small muted">Upgrades: {x.addons!.map((a) => `${ADDONS[a.kind].name}${a.ready > age ? ` (ready at ${a.ready})` : ''}`).join(' · ')}</p>
      )}
      <div className="button-wrap">
        <input className="input small" type="number" min={1} value={mw} onChange={(e) => setMw(Math.max(0, Math.round(+e.target.value)))} style={{ width: '6em' }} /> MW
        <Btn {...props} action={{ type: 'gpu_expand', id: b.id, site: x.id, mw }} disabled={!!why} title={why ?? undefined}>
          {x.kind === 'lease' ? `Lease more (${compact(mw * LEASE_PER_MW)}/yr)` : `Expand (${compact(siteCost('build', mw, x.power))})`}
        </Btn>
        {x.kind === 'build' && pick && (
          <>
            <select className="select small" value={pick} onChange={(e) => setAddon(e.target.value as SiteAddon)}>
              {free.map((k) => (
                <option key={k} value={k}>
                  {ADDONS[k].name} ({compact(addonCost(x, k))})
                </option>
              ))}
            </select>
            <Btn {...props} action={{ type: 'gpu_addon', id: b.id, site: x.id, addon: pick }} disabled={!!aWhy} title={aWhy ?? undefined}>
              Add
            </Btn>
          </>
        )}
      </div>
      {(why || (x.kind === 'build' && pick)) && <p className="muted small">{why ? `${why}. ` : ''}{x.kind === 'build' && pick ? ADDONS[pick].blurb : ''}</p>}
    </div>
  )
}

function Sites(props: ScreenProps & { b: Business }) {
  const { b, game } = props
  const sites = b.gpu?.sites ?? []
  // Your own campuses are bought and built under Campuses; here you lease space from a landlord.
  const kind = 'lease' as 'lease' | 'build'
  const [mw, setMw] = useState(20)
  const [power, setPower] = useState<PowerKind>('grid')
  const [landlord, setLandlord] = useState(LANDLORDS[0])
  const why = siteProblem(game, b, kind, mw, power)
  return (
    <>
      <h5>Power and space</h5>
      {sites.map((x) => (
        <SiteCard key={x.id} {...props} x={x} />
      ))}
      <div className="button-wrap">
        <span className="small">Lease a powered hall from</span>
        {kind === 'lease' ? (
          <select className="select small" value={landlord} onChange={(e) => setLandlord(e.target.value)}>
            {LANDLORDS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        ) : (
          <select
            className="select small"
            value={power}
            onChange={(e) => {
              const k = e.target.value as PowerKind
              setPower(k)
              // Jump to the smallest size that power deal allows.
              if (mw < POWER[k].min) setMw(POWER[k].min)
            }}
          >
            {(Object.keys(POWER) as PowerKind[]).map((k) => (
              <option key={k} value={k}>
                {POWER[k].name}
              </option>
            ))}
          </select>
        )}
        <input className="input small" type="number" min={1} value={mw} onChange={(e) => setMw(Math.max(0, Math.round(+e.target.value)))} style={{ width: '6em' }} /> MW
        <Btn {...props} action={{ type: 'gpu_site', id: b.id, kind, mw, power, landlord }} disabled={!!why} title={why ?? undefined}>
          {kind === 'lease' ? `Lease (${compact(mw * LEASE_PER_MW)}/yr)` : `Build (${compact(siteCost(kind, mw, power))})`}
        </Btn>
      </div>
      {why && <p className="small negative">{why}.</p>}
      <p className="muted small">
        {kind === 'lease'
          ? 'Leased halls are ready next year; you pay rent whether you fill them or not, plus electricity. To own the land and power yourself, start a campus under Campuses above.'
          : `${POWER[power].blurb} You own the building, so no rent, just electricity at about $${POWER[power].kwh.toFixed(2)}/kWh.`}{' '}
        One megawatt runs about {n(1000 / kwPer(currentGen(game)))} of the newest GPUs.
        {why ? ` ${why}.` : ''}
      </p>
    </>
  )
}

function Buy(props: ScreenProps & { b: Business }) {
  const { b, game } = props
  const cur = currentGen(game)
  const [pick, setPick] = useState(`nvidia:${cur}`)
  const [count, setCount] = useState(1024)
  const [oem, setOem] = useState<Oem>('supermicro')
  const [fabric, setFabric] = useState<Fabric>('nvidia')
  const [finance, setFinance] = useState(true)
  const [vendor, genStr] = pick.split(':') as [GpuVendor, string]
  const pre = canPreorder(game, b)
  const gen = Math.min(cur + (pre && vendor === 'nvidia' ? 1 : 0), +genStr)
  const disc = discountFor(b, vendor, game)
  const cost = clusterCost(game, vendor, gen, count, oem, fabric, disc)
  const why = buyProblem(game, b, vendor, gen, count, oem, fabric, finance)
  const choices: [GpuVendor, number][] = [...(pre ? [['nvidia', cur + 1] as [GpuVendor, number]] : []), ['nvidia', cur], ['nvidia', cur - 1], ['nvidia', cur - 2], ['amd', cur], ['amd', cur - 1]]
  return (
    <>
      <h5>Buy GPUs</h5>
      <div className="button-wrap">
        <select className="select small" value={`${vendor}:${gen}`} onChange={(e) => setPick(e.target.value)}>
          {choices.map(([v, g]) => (
            <option key={`${v}:${g}`} value={`${v}:${g}`}>
              {genName(v, g)} · {compact(gpuPrice(game, v, g))} each · ${marketRate(game, v, g).toFixed(2)}/hr
            </option>
          ))}
        </select>
        <input className="input small" type="number" min={256} step={256} value={count} onChange={(e) => setCount(Math.max(0, Math.round(+e.target.value)))} style={{ width: '7em' }} /> GPUs
        <select className="select small" value={oem} onChange={(e) => setOem(e.target.value as Oem)}>
          {(Object.keys(OEMS) as Oem[]).map((k) => (
            <option key={k} value={k}>
              {OEMS[k].name}
            </option>
          ))}
        </select>
        <select className="select small" value={fabric} onChange={(e) => setFabric(e.target.value as Fabric)}>
          {(Object.keys(FABRICS) as Fabric[]).map((k) => (
            <option key={k} value={k}>
              {FABRICS[k].name}
            </option>
          ))}
        </select>
        <label className="small">
          <input type="checkbox" checked={finance} onChange={(e) => setFinance(e.target.checked)} /> Borrow 70% against the GPUs (11%, 4 yrs)
        </label>
        <Btn {...props} action={{ type: 'gpu_buy', id: b.id, vendor, gen, gpus: count, oem, fabric, finance }} disabled={!!why} title={why ?? undefined} primary>
          Order ({compact(cost)})
        </Btn>
      </div>
      <p className="muted small">
        {OEMS[oem].blurb} {fabric === 'arista' ? 'Ethernet is cheaper but rents for a little less.' : 'InfiniBand is what training customers want.'} Needs about{' '}
        {Math.round((count * kwPer(gen)) / 1000)} MW. Nvidia will ship you {n(allocation(game, b))} of its newest chips this year
        {tierOf(b.gpu) >= 2 ? ' (they arrive this year)' : ' (they arrive next year)'}; older ones and AMD come from stock right away.
        {disc > 0 ? ` Your discount takes ${Math.round(disc * 1000) / 10}% off the GPUs.` : disc < 0 ? ` Your bulk deal pays ${Math.round(-disc * 1000) / 10}% over list for priority.` : ''}
        {gen > cur ? ' This is a preorder: it ships when the generation launches.' : ''}
        {why ? ` ${why}.` : ''}
      </p>
    </>
  )
}

function BulkDeal(props: ScreenProps & { b: Business }) {
  const { b, game } = props
  const [gpus, setGpus] = useState(50_000)
  const [stance, setStance] = useState<DealStance>('list')
  const [prepay, setPrepay] = useState(false)
  const lev = leverage(game, b)
  const q = dealQuote(game, b, gpus, stance, prepay)
  const d = b.gpu?.deal
  const thisYear = d && d.year === yearOf(game)
  const pct = (x: number) => `${Math.round(Math.abs(x) * 1000) / 10}% ${x >= 0 ? 'off' : 'over'} list`
  return (
    <>
      <h5>Bulk deal with Nvidia</h5>
      {thisYear ? (
        <p className="small">
          This year's deal: {n(d.gpus)} extra GPUs at {pct(d.discount)}, {n(Math.max(0, d.gpus - d.used))} still to order. You can negotiate again next year.
        </p>
      ) : (
        <>
          <div className="button-wrap">
            <select className="select small" value={gpus} onChange={(e) => setGpus(+e.target.value)}>
              {DEAL_SIZES.map((x) => (
                <option key={x} value={x}>
                  {n(x)} GPUs
                </option>
              ))}
            </select>
            <select className="select small" value={stance} onChange={(e) => setStance(e.target.value as DealStance)}>
              {(Object.keys(STANCES) as DealStance[]).map((k) => (
                <option key={k} value={k}>
                  {STANCES[k].label}
                </option>
              ))}
            </select>
            <label className="small">
              <input type="checkbox" checked={prepay} onChange={(e) => setPrepay(e.target.checked)} /> Put down a 30% deposit
            </label>
            <Btn {...props} action={{ type: 'gpu_deal', id: b.id, gpus, stance, prepay }} primary>
              Sign the deal
            </Btn>
          </div>
          <p className="muted small">
            {STANCES[stance].blurb} Nvidia would commit <strong>{n(q.granted)}</strong> of {n(gpus)} on top of your usual allocation, at <strong>{pct(q.discount)}</strong>. One deal a year.
          </p>
        </>
      )}
      <p className="muted small">
        Your leverage ({lev.score}): {lev.parts.filter((p) => p.value).map((p) => `${p.label} +${p.value}`).join(' · ') || 'none yet'}.
      </p>
    </>
  )
}

function Nvidia(props: ScreenProps & { b: Business }) {
  const { b } = props
  const f = b.gpu
  const i = tierOf(f)
  const tier = NVIDIA_TIERS[i]
  const next = NVIDIA_TIERS[i + 1]
  const spend = f ? nvidiaSpendOf(f) : 0
  const why = nvidiaDealProblem(b)
  return (
    <>
      <h5>Nvidia relationship</h5>
      <p className="small">
        <strong>{tier.name}</strong>: {tier.perks} You've bought {compact(spend)} of Nvidia GPUs
        {next ? `; ${compact(next.spend - spend)} more makes you a ${next.name} (${next.perks})` : ''}.
      </p>
      {f?.nvidia ? (
        <p className="small">
          Nvidia owns {Math.round(f.nvidia.stake * 100)}% (it put in {compact(f.nvidia.invested)}).{' '}
          {f.nvidia.backstopUntil > props.game.character.age ? `It rents your idle GPUs at half price until you're ${f.nvidia.backstopUntil}.` : 'Its capacity backstop has ended.'}
        </p>
      ) : (
        i >= 2 && (
          <div className="button-wrap">
            <Btn {...props} action={{ type: 'gpu_nvidia', id: b.id }} disabled={!!why} title={why ?? undefined}>
              Take Nvidia's investment ({compact(nvidiaCheck(b))} for 5%, plus a 4-year backstop on idle GPUs)
            </Btn>
          </div>
        )
      )}
    </>
  )
}

const KIND_LABEL: Record<GpuUsage['kind'], string> = {
  contract: 'Contract',
  own: 'Your company',
  hourly: 'Hourly',
  backstop: 'Nvidia backstop',
  idle: 'Idle',
  stranded: 'No power',
}
const KIND_COLOR: Record<GpuUsage['kind'], string> = {
  contract: '#3b7dd8',
  own: '#8a5cd6',
  hourly: '#2fa37a',
  backstop: '#c99a2e',
  idle: '#9aa3ad',
  stranded: '#d0574b',
}

/** Where every GPU went last year: who used it, what it brought in and what it cost. */
function Usage(props: ScreenProps & { b: Business }) {
  const { b, game } = props
  const last = b.gpu?.last
  const rows = last?.usage ?? []
  const arriving = last?.arriving ?? (b.gpu?.clusters ?? []).filter((c) => c.ready > game.character.age).reduce((a, c) => a + c.gpus, 0)
  if (!rows.length) return last ? <p className="muted small">The GPU usage breakdown starts with the next year that closes.</p> : null
  const total = rows.reduce((a, r) => a + r.gpus, 0) + arriving
  const sum = (k: (r: GpuUsage) => boolean) => rows.filter(k).reduce((a, r) => a + r.gpus, 0)
  const working = sum((r) => r.kind === 'contract' || r.kind === 'own' || r.kind === 'hourly')
  const rev = rows.reduce((a, r) => a + r.revenue, 0)
  const cost = rows.reduce((a, r) => a + r.cost, 0)
  const short = rows.filter((r) => r.wanted)
  const bar = [...rows.map((r) => ({ kind: r.kind, gpus: r.gpus, label: r.label })), ...(arriving ? [{ kind: 'arriving' as const, gpus: arriving, label: 'Arriving' }] : [])]
  return (
    <>
      <h5>GPU usage last year</h5>
      <p className="small">
        <strong>{n(working)}</strong> of {n(total)} GPUs did paid work ({total ? Math.round((working / total) * 100) : 0}%) ·{' '}
        <span className="muted">
          {n(sum((r) => r.kind === 'idle' || r.kind === 'backstop'))} idle · {n(sum((r) => r.kind === 'stranded'))} without power · {n(arriving)} still arriving
        </span>
      </p>
      <div style={{ display: 'flex', height: 12, borderRadius: 4, overflow: 'hidden', margin: '4px 0 8px' }}>
        {bar.map((x, i) =>
          x.gpus > 0 ? (
            <div
              key={i}
              title={`${x.label}: ${n(x.gpus)} GPUs`}
              style={{ flex: x.gpus, background: x.kind === 'arriving' ? 'repeating-linear-gradient(45deg,#ccc,#ccc 4px,#eee 4px,#eee 8px)' : KIND_COLOR[x.kind] }}
            />
          ) : null,
        )}
      </div>
      <table className="metric-table small">
        <thead>
          <tr>
            <th>Who</th>
            <th>Type</th>
            <th className="num">GPUs</th>
            <th className="num">Revenue</th>
            <th className="num" title="Power, hall leases, wear (depreciation) and GPU loan interest for those GPUs">
              Cost
            </th>
            <th className="num">Margin</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const m = r.revenue - r.cost
            return (
              <tr key={i}>
                <td>
                  <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: KIND_COLOR[r.kind], marginRight: 6 }} />
                  {r.label}
                  {r.wanted ? (
                    <div className="muted">
                      {r.kind === 'own' ? `wanted ${compact(r.wanted)} of GPU time, got ${compact(r.revenue)}` : `contract is for ${n(r.wanted)} GPUs: short ${n(r.wanted - r.gpus)}`}
                    </div>
                  ) : null}
                </td>
                <td className="muted">{KIND_LABEL[r.kind]}{r.kind === 'own' ? ` · ${game.businesses.find((x) => x.name === r.label)?.listing || b.listing ? 'market price' : '8% off'}` : ''}</td>
                <td className="num">{n(r.gpus)}</td>
                <td className="num">{compact(r.revenue)}</td>
                <td className="num">{compact(r.cost)}</td>
                <td className={`num${m < 0 ? ' negative' : ''}`}>
                  {compact(m)}
                  {r.revenue ? <div className="muted">{Math.round((m / r.revenue) * 100)}%</div> : null}
                </td>
              </tr>
            )
          })}
          <tr>
            <td>
              <strong>Total</strong>
            </td>
            <td />
            <td className="num">{n(total - arriving)}</td>
            <td className="num">
              <strong>{compact(rev)}</strong>
            </td>
            <td className="num">{compact(cost)}</td>
            <td className={`num${rev - cost < 0 ? ' negative' : ''}`}>
              <strong>{compact(rev - cost)}</strong>
            </td>
          </tr>
        </tbody>
      </table>
      {short.length > 0 && (
        <p className="small negative">
          Not enough GPUs for {short.map((r) => r.label).join(', ')}. {short.some((r) => r.kind === 'own') ? 'Your own companies only get what is left after contracts: buy more GPUs or more power, or sign fewer outside contracts.' : 'Missing contract capacity costs penalties.'}
        </p>
      )}
    </>
  )
}

function Tenants(props: ScreenProps & { b: Business }) {
  const { b, game } = props
  const list = tenantsFor(game, b)
  const last = b.gpu?.last?.tenants ?? []
  if (!list.length && !last.length) return null
  return (
    <>
      <h5>Your own companies</h5>
      <p className="muted small">
        Your companies that build AI products (and any AI lab) train and run their models here, at 8% under market, before anything goes to hourly customers. They only get what the GPUs left after
        contracts can hold.
      </p>
      <ul className="small plain-list">
        {list.map((x) => {
          const got = last.find((y) => y.name === x.name)
          return (
            <li key={x.id}>
              {x.name}: {got ? `${compact(got.amount)} of GPU time last year` : 'starts next year, if there are free GPUs'}
            </li>
          )
        })}
      </ul>
    </>
  )
}

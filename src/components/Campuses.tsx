import { useState } from 'react'
import {
  MARKETS,
  MARKET_IDS,
  MW_PER_ACRE,
  CLOUD_PER_MW,
  acresUsed,
  addonQuote,
  campusKwh,
  campusesOf,
  hallLiveAt,
  hallMw,
  hallProblem,
  hallQuote,
  hallRoom,
  hallState,
  landProblem,
  landQuote,
  landValue,
  powerFee,
  powerFiled,
  powerLive,
  powerProblem,
  powerReadyIn,
  saleQuote,
  spareAcres,
  sparePower,
  type Campus,
  type MarketId,
} from '../game/campuses'
import { ADDONS, LEASE_PER_MW, POWER, kwPer, currentGen, siteTotalMw, type PowerKind, type SiteAddon } from '../game/gpu'
import type { Business } from '../game/types'
import { compact, pct, type ScreenProps } from './format'
import { Btn, ConfirmBtn, Dice } from './ui'

const n = (x: number) => Math.round(x).toLocaleString('en-US')
const WORDS = ['Ridge', 'Crossing', 'Point', 'Mesa', 'Prairie', 'Summit', 'Junction', 'Bluff', 'Harbor', 'Meadows', 'Springs', 'Gateway', 'Plains', 'Heights', 'Valley', 'Station']
const randomName = (m: MarketId) => `${MARKETS[m].short} ${WORDS[Math.floor(Math.random() * WORDS.length)]} Campus`
const signed = (x: number) => (x > 0 ? `+${pct(x)}` : x < 0 ? `−${pct(-x)}` : '0%')

/** A cloud company's campuses: land and power rights by market, then regular and GPU halls on them. */
export function CampusesView(props: ScreenProps & { b: Business }) {
  const { b, game } = props
  const age = game.character.age
  const list = campusesOf(b)
  const leased = (b.gpu?.sites ?? []).filter((x) => x.kind === 'lease')
  const held = list.reduce((a, c) => a + c.acres, 0)
  const used = list.reduce((a, c) => a + acresUsed(c), 0)
  const live = list.reduce((a, c) => a + powerLive(c, age), 0)
  const filed = list.reduce((a, c) => a + powerFiled(c), 0)
  const built = list.reduce((a, c) => a + hallMw(c), 0)
  const older = b.dc ? Math.max(0, b.dc.capacity - list.reduce((a, c) => a + c.halls.filter((h) => h.counted).reduce((x, h) => x + (h.capacity ?? 0), 0), 0)) : 0
  return (
    <div className="info-card">
      <h4>Campuses: land, power and halls</h4>
      <p className="muted small">
        How real builders do it: buy land in a market, file for power (the utility's queue can take years), then build halls on it, each either <strong>regular cloud</strong> (CPU servers and storage that sell as capacity) or{' '}
        <strong>GPU halls</strong> (power for the GPUs you buy below). One power pool per campus feeds both. Buy more land than you need and keep it for later phases; spare land with power rights can be sold to other builders.
      </p>
      {list.length > 0 && (
        <p className="small">
          {list.length} campus{list.length === 1 ? '' : 'es'}: <strong>{n(held)}</strong> acres held, {n(used)} built on · power <strong>{n(live)} MW live</strong>
          {filed > live ? `, ${n(filed - live)} MW in the queue` : ''} · {n(built)} MW of halls built or building · {n(Math.max(0, filed - built))} MW of power not used yet.
        </p>
      )}
      {list.map((c) => (
        <CampusCard key={c.id} {...props} c={c} />
      ))}
      {(older > 0 || leased.length > 0) && (
        <div className="sub-section">
          <p className="small muted">
            Outside your campuses:
            {older > 0 ? ` older regions and colocation serving ${compact(older)} a year of regular cloud (about ${n(older / CLOUD_PER_MW)} MW).` : ''}
            {leased.length > 0 ? ` Leased GPU halls: ${leased.map((x) => `${x.name} ${n(siteTotalMw(x))} MW (${compact(siteTotalMw(x) * LEASE_PER_MW)}/yr)`).join(', ')}.` : ''}
          </p>
        </div>
      )}
      <NewCampus {...props} />
    </div>
  )
}

function NewCampus(props: ScreenProps & { b: Business }) {
  const { b, game } = props
  const [market, setMarket] = useState<MarketId>('abilene')
  const [acres, setAcres] = useState(200)
  const [name, setName] = useState('')
  const [compare, setCompare] = useState(false)
  const why = landProblem(game, b, market, acres)
  const m = MARKETS[market]
  return (
    <>
      <h5>Buy land for a new campus</h5>
      <div className="button-wrap">
        <select className="select small" value={market} onChange={(e) => setMarket(e.target.value as MarketId)}>
          {MARKET_IDS.map((k) => (
            <option key={k} value={k}>
              {MARKETS[k].name}
            </option>
          ))}
        </select>
        <input className="input small" type="number" min={10} value={acres} onChange={(e) => setAcres(Math.max(0, Math.round(+e.target.value)))} style={{ width: '6em' }} /> acres
        <input className="input small" placeholder={`${b.name} ${m.short} Campus`} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <Dice onPick={() => setName(randomName(market))} />
        <Btn {...props} action={{ type: 'camp_land', id: b.id, market, acres, name }} disabled={!!why} title={why ?? undefined}>
          Buy land ({compact(landQuote(market, acres))})
        </Btn>
      </div>
      <p className="muted small">
        {m.note} Land about {compact(m.land)} an acre · grid power ${m.kwh.toFixed(3)}/kWh, about {m.queue} years in the queue · up to {n(m.maxMw)} MW per campus · cooling overhead {m.pue.toFixed(2)} PUE · customers pay {signed(m.demand)} here
        {m.tax ? ` · tax breaks cut build costs ${pct(m.tax)}` : ''}
        {m.gas ? ' · gas turbines allowed' : ''}
        {m.nuclear ? ' · nuclear deals possible' : ''}. {n(acres)} acres hold about {n(acres * MW_PER_ACRE)} MW of halls.
        {why ? ` ${why}.` : ''}
      </p>
      <button className="link-button small" onClick={() => setCompare(!compare)}>
        {compare ? 'Hide' : 'Compare'} all markets
      </button>
      {compare && (
        <table className="metric-table small">
          <thead>
            <tr>
              <th>Market</th>
              <th>Land/acre</th>
              <th>Power $/kWh</th>
              <th>Grid wait</th>
              <th>Max MW</th>
              <th>Build cost</th>
              <th>PUE</th>
              <th>Price</th>
              <th>Gas / nuclear</th>
            </tr>
          </thead>
          <tbody>
            {MARKET_IDS.map((k) => {
              const x = MARKETS[k]
              return (
                <tr key={k} onClick={() => setMarket(k)} style={{ cursor: 'pointer', fontWeight: k === market ? 600 : undefined }}>
                  <td>
                    {x.short} <span className="muted">({x.region})</span>
                  </td>
                  <td>{compact(x.land)}</td>
                  <td>{x.kwh.toFixed(3)}</td>
                  <td>{x.queue} yrs</td>
                  <td>{n(x.maxMw)}</td>
                  <td>{signed(x.build * (1 - x.tax) - 1)}</td>
                  <td>{x.pue.toFixed(2)}</td>
                  <td>{signed(x.demand)}</td>
                  <td>
                    {x.gas ? 'gas' : '–'} / {x.nuclear ? 'nuclear' : '–'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </>
  )
}

function CampusCard(props: ScreenProps & { b: Business; c: Campus }) {
  const { b, c, game } = props
  const age = game.character.age
  const m = MARKETS[c.market]
  const [open, setOpen] = useState(true)
  const [more, setMore] = useState(100)
  const [pKind, setPKind] = useState<PowerKind>('grid')
  const [pMw, setPMw] = useState(100)
  const [hKind, setHKind] = useState<'cloud' | 'gpu'>('gpu')
  const [hMw, setHMw] = useState(Math.max(1, Math.min(50, hallRoom(c))))
  const [addon, setAddon] = useState<SiteAddon>('liquid')
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState(c.name)
  const [sell, setSell] = useState(spareAcres(c))
  const liveAt = hallLiveAt(c)
  const landWhy = landProblem(game, b, c.market, more, c)
  const pWhy = powerProblem(game, b, c, pKind, pMw)
  const hWhy = hallProblem(game, b, c, hKind, hMw)
  const hq = hallQuote(c.market, hKind, hMw)
  const free = (Object.keys(ADDONS) as SiteAddon[]).filter((k) => !c.addons?.some((a) => a.kind === k) && !(k === 'solar' && c.power.some((p) => p.kind === 'nuclear')))
  const pick = free.includes(addon) ? addon : free[0]
  const sellN = Math.min(sell, spareAcres(c))
  const sq = saleQuote(c, sellN, age)
  const kinds = (Object.keys(POWER) as PowerKind[]).filter((k) => (k === 'gas' ? m.gas : k === 'nuclear' ? m.nuclear : true))
  return (
    <div className="sub-section">
      <p className="small">
        <button className="link-button" onClick={() => setOpen(!open)}>
          {open ? '▾' : '▸'}
        </button>{' '}
        <strong>{c.name}</strong> <span className="muted">· {m.name}</span>{' '}
        {!naming ? (
          <button className="link-button small" onClick={() => setNaming(true)}>
            ✎ Rename
          </button>
        ) : (
          <span className="button-wrap" style={{ display: 'inline-flex' }}>
            <input className="input small" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            <Dice onPick={() => setName(randomName(c.market))} />
            <Btn {...props} action={{ type: 'camp_name', id: b.id, campus: c.id, name }}>
              Save
            </Btn>
          </span>
        )}
      </p>
      <p className="small">
        Land <strong>{n(acresUsed(c))}</strong> of {n(c.acres)} acres built on (book {compact(c.landCost)}, worth about {compact(landValue(c, age))}) · power <strong>{n(powerLive(c, age))} MW live</strong> of {n(powerFiled(c))} MW filed ·{' '}
        {n(hallMw(c))} MW of halls · room for {n(hallRoom(c))} MW more · electricity ${campusKwh(c, age).toFixed(3)}/kWh
      </p>
      {open && (
        <>
          {c.power.length > 0 && (
            <p className="small muted">
              Power:{' '}
              {c.power
                .map((p) => `${n(p.mw)} MW ${p.kind === 'grid' ? 'from the grid' : p.kind === 'gas' ? 'from gas turbines' : 'of nuclear'} ${p.ready <= age ? '(live)' : `(live at ${p.ready})`}`)
                .join(' · ')}
            </p>
          )}
          {c.halls.length > 0 && (
            <table className="metric-table small">
              <thead>
                <tr>
                  <th>Hall</th>
                  <th>Size</th>
                  <th>Cost</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {c.halls.map((h, i) => {
                  const st = hallState(c, h, age)
                  const at = liveAt.get(h.id) ?? Infinity
                  return (
                    <tr key={h.id}>
                      <td>
                        {i + 1}. {h.kind === 'gpu' ? 'GPU hall' : 'Regular cloud hall'}
                      </td>
                      <td>
                        {n(h.mw)} MW
                        {h.kind === 'cloud' ? ` · ${compact(h.capacity ?? 0)}/yr` : ` · ~${n((h.mw * 1000) / kwPer(currentGen(game)))} newest GPUs`}
                      </td>
                      <td>{h.cost ? compact(h.cost) : 'older site'}</td>
                      <td className={st.state === 'waiting' ? 'negative' : st.state === 'live' ? 'positive' : undefined}>
                        {st.state === 'live' ? 'Live' : st.state === 'building' ? `Building, done at ${h.ready}${at > h.ready ? (Number.isFinite(at) ? `; power at ${at}` : '; no power filed for it yet') : ''}` : Number.isFinite(at) ? `Built, dark until power at ${at}` : 'Built, waiting on power (file for more)'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          {(c.addons ?? []).length > 0 && <p className="small muted">Upgrades: {c.addons!.map((a) => `${ADDONS[a.kind].name}${a.ready > age ? ` (ready at ${a.ready})` : ''}`).join(' · ')}</p>}

          <div className="button-wrap">
            <span className="small">1. Land:</span>
            <input className="input small" type="number" min={10} value={more} onChange={(e) => setMore(Math.max(0, Math.round(+e.target.value)))} style={{ width: '6em' }} /> acres
            <Btn {...props} action={{ type: 'camp_land', id: b.id, market: c.market, acres: more, campus: c.id }} disabled={!!landWhy} title={landWhy ?? undefined}>
              Buy next door ({compact(landQuote(c.market, more, true))})
            </Btn>
          </div>
          <div className="button-wrap">
            <span className="small">2. Power:</span>
            <select
              className="select small"
              value={kinds.includes(pKind) ? pKind : 'grid'}
              onChange={(e) => {
                const k = e.target.value as PowerKind
                setPKind(k)
                if (pMw < POWER[k].min) setPMw(POWER[k].min)
              }}
            >
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {k === 'grid' ? `Utility grid (${m.queue} yr queue)` : k === 'gas' ? 'Gas turbines on site (1 yr, pricier power)' : 'Nuclear deal (3 yrs, 200 MW+)'}
                </option>
              ))}
            </select>
            <input className="input small" type="number" min={1} value={pMw} onChange={(e) => setPMw(Math.max(0, Math.round(+e.target.value)))} style={{ width: '6em' }} /> MW
            <Btn {...props} action={{ type: 'camp_power', id: b.id, campus: c.id, kind: pKind, mw: pMw }} disabled={!!pWhy} title={pWhy ?? undefined}>
              File ({compact(powerFee(pKind, pMw))}, live at {age + powerReadyIn(c.market, pKind)})
            </Btn>
          </div>
          {pWhy && <p className="small negative">{pWhy}.</p>}
          <div className="button-wrap">
            <span className="small">3. Halls:</span>
            <select className="select small" value={hKind} onChange={(e) => setHKind(e.target.value as 'cloud' | 'gpu')}>
              <option value="gpu">GPU hall (power and cooling for GPUs)</option>
              <option value="cloud">Regular cloud hall (servers included)</option>
            </select>
            <input className="input small" type="number" min={1} value={hMw} onChange={(e) => setHMw(Math.max(0, Math.round(+e.target.value)))} style={{ width: '6em' }} /> MW
            <Btn {...props} action={{ type: 'camp_hall', id: b.id, campus: c.id, kind: hKind, mw: hMw }} disabled={!!hWhy} title={hWhy ?? undefined}>
              Build ({compact(hq.cost)}, 2 yrs)
            </Btn>
          </div>
          <p className={`small ${hWhy ? 'negative' : 'muted'}`}>
            {hWhy
              ? `${hWhy}.`
              : hKind === 'cloud'
                ? `Adds about ${compact(hq.capacity)} a year of regular cloud capacity once built and powered.`
                : `Room for about ${n((hMw * 1000) / kwPer(currentGen(game)))} of the newest GPUs; buy them under GPU cloud.`}{' '}
            {sparePower(c) > 0 ? `${n(sparePower(c))} MW of filed power is free for halls.` : 'All filed power is spoken for.'}
          </p>
          {pick && (
            <div className="button-wrap">
              <span className="small">Upgrades:</span>
              <select className="select small" value={pick} onChange={(e) => setAddon(e.target.value as SiteAddon)}>
                {free.map((k) => (
                  <option key={k} value={k}>
                    {ADDONS[k].name} ({compact(addonQuote(c, k))})
                  </option>
                ))}
              </select>
              <Btn {...props} action={{ type: 'camp_addon', id: b.id, campus: c.id, addon: pick }} disabled={b.cash < addonQuote(c, pick)} title={b.cash < addonQuote(c, pick) ? `It costs ${compact(addonQuote(c, pick))}` : undefined}>
                Add
              </Btn>
              <span className="muted small">{ADDONS[pick].blurb}</span>
            </div>
          )}
          {spareAcres(c) > 0 && (
            <div className="button-wrap">
              <span className="small">Sell spare land:</span>
              <input className="input small" type="number" min={1} max={spareAcres(c)} value={sellN} onChange={(e) => setSell(Math.max(0, Math.round(+e.target.value)))} style={{ width: '6em' }} /> of {n(spareAcres(c))} acres
              <ConfirmBtn {...props} action={{ type: 'camp_sell', id: b.id, campus: c.id, acres: sellN }} disabled={!(sellN > 0)} confirm={`Yes, sell ${n(sellN)} acres`}>
                Sell for {compact(sq.price)}
              </ConfirmBtn>
              {sq.rights > 0 && <span className="muted small">includes {compact(sq.rights)} for the power rights</span>}
            </div>
          )}
        </>
      )}
    </div>
  )
}

import { useState } from 'react'
import { CITIES } from '../game/places'
import {
  SITE_BLURB,
  dcCoverage,
  dcSaving,
  officeLift,
  officeTalent,
  regionalCoverage,
  regionalLift,
  siteCities,
  siteCost,
  siteKinds,
  siteLabel,
  siteProblem,
  sitesYearly,
  sizeTarget,
  zoneName,
  zoneNeeds,
  FOREIGN_CAP,
  OFFICE_SQFT,
  officeSpace,
  freeSuitesFor,
  ownOfficeOptions,
  ownOfficeProblem,
  ownOffices,
  type SiteKind,
} from '../game/sites'
import type { Business } from '../game/types'
import { compact, pct, type ScreenProps } from './format'
import { headquarters, hqNeed } from '../game/hq'
import { suiteSqft } from '../game/offices'
import { askingRent } from '../game/realestate'
import { Btn } from './ui'

type Props = ScreenProps & { b: Business }

/** Regional offices, distribution centers, offices in other cities and labs: counts, never one row per store. */
export function SitesView(props: Props) {
  const { game, b, run, locked } = props
  const kinds = siteKinds(b)
  if (!kinds.length) return null
  const auto = b.sites?.auto ?? true
  const effects: string[] = []
  if (kinds.includes('regional') && b.locations >= 150) effects.push(`regional offices cover ${pct(regionalCoverage(b))} of locations (sales ${signed(regionalLift(b) - 1)})`)
  if (kinds.includes('dc')) effects.push(`distribution centers handle ${pct(dcCoverage(b))} of goods (supply costs ${signed(dcSaving(b) - 1)})`)
  if (kinds.includes('office')) effects.push(`offices elsewhere add sales ${signed(officeLift(game, b) - 1)} and +${officeTalent(game, b)} to executive hiring`)
  return (
    <div className="sub-section">
      <h5>Sites</h5>
      <p className="small">
        {effects.length ? `Right now ${effects.join('; ')}.` : 'No sites yet.'} Running them costs {compact(sitesYearly(game, b))} a year.
      </p>
      <label className="check small">
        <input type="checkbox" checked={auto} disabled={locked} onChange={(e) => run({ type: 'site_auto', businessId: b.id, on: e.target.checked })} />
        Let the company open what it needs each year
      </label>
      {(kinds.includes('regional') || kinds.includes('dc')) && <ZoneTable {...props} />}
      {kinds.includes('office') && <CitySites {...props} kind="office" />}
      {kinds.includes('office') && <OwnOffices {...props} />}
      {kinds.includes('lab') && <CitySites {...props} kind="lab" />}
    </div>
  )
}

const signed = (n: number) => `${n >= 0 ? '+' : ''}${(n * 100).toFixed(1)}%`

/** One row per zone (four US zones, one per country), with how many sites each has and needs. */
function ZoneTable(props: Props) {
  const { game, b } = props
  const kinds = siteKinds(b).filter((k): k is 'regional' | 'dc' => k === 'regional' || k === 'dc')
  const rows = zoneNeeds(b)
  return (
    <div className="table-wrap">
      <p className="muted small">
        {kinds.map((k) => `${siteLabel(b, k)}s: ${SITE_BLURB[k]}`).join(' ')} Abroad, a chain needs a regional office before it passes {FOREIGN_CAP} locations in a country.
      </p>
      <table className="metric-table small">
        <thead>
          <tr>
            <th>Where</th>
            <th>Locations</th>
            {kinds.map((k) => (
              <th key={k}>{siteLabel(b, k)}s (needed)</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.zone}>
              <td>{zoneName(r.zone)}</td>
              <td>{r.stores.toLocaleString('en-US')}</td>
              {kinds.map((k) => {
                const have = b.sites?.[k][r.zone] ?? 0
                const cost = siteCost(game, b, k, r.zone)
                return (
                  <td key={k}>
                    <span className={have < r[k] ? 'negative' : undefined}>
                      {have} ({r[k]})
                    </span>{' '}
                    <Btn
                      {...props}
                      action={{ type: 'site_open', businessId: b.id, kind: k, key: r.zone, n: 1 }}
                      disabled={!!siteProblem(game, b, k, r.zone, 1)}
                      title={siteProblem(game, b, k, r.zone, 1) ?? `${cost.build ? `${compact(cost.build)} to build, ` : ''}${compact(cost.yearly)} a year`}
                    >
                      +
                    </Btn>
                    <Btn {...props} action={{ type: 'site_close', businessId: b.id, kind: k, key: r.zone, n: 1 }} disabled={!have}>
                      −
                    </Btn>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Offices or labs, by city. */
function CitySites(props: Props & { kind: Extract<SiteKind, 'office' | 'lab'> }) {
  const { game, b, kind } = props
  const have = Object.entries(b.sites?.[kind] ?? {}).filter(([, n]) => n > 0)
  // Cities you're already in come first, so you can add more offices there.
  const hq = headquarters(game, b).city
  const options = kind === 'office' ? [...new Set([hq, ...have.map(([c]) => c), ...siteCities(b, kind)])].filter((c) => CITIES[c]) : siteCities(b, kind).filter((c) => !have.some(([x]) => x === c))
  const [city, setCity] = useState(options[0] ?? '')
  const pick = options.includes(city) ? city : options[0]
  const label = siteLabel(b, kind)
  // Offices for everyone without a desk.
  const short = kind === 'office' ? Math.max(0, hqNeed(b) - headquarters(game, b).sqft - officeSpace(game, b)) : 0
  const fill = Math.min(200, Math.ceil(short / OFFICE_SQFT))
  const [nRaw, setN] = useState(kind === 'office' ? Math.max(1, fill) : 1)
  const n = Math.max(1, Math.min(kind === 'lab' ? 4 : 200, Math.round(nRaw) || 1))
  const why = pick ? siteProblem(game, b, kind, pick, n) : 'Pick a city.'
  const cost = pick ? siteCost(game, b, kind, pick) : { build: 0, yearly: 0 }
  return (
    <div className="sub-section">
      <p className="small">
        <strong>{label}s</strong> ({have.length}, a company this size usually has {sizeTarget(b, kind)}). <span className="muted">{SITE_BLURB[kind]}</span>
      </p>
      {have.map(([c, n]) => (
        <div key={c} className="loan-row">
          <span className="small">
            {CITIES[c]?.label ?? c}
            {n > 1 ? ` (${n})` : ''} · {compact(siteCost(game, b, kind, c).yearly * n)}/yr
          </span>
          <Btn {...props} action={{ type: 'site_close', businessId: b.id, kind, key: c, n }}>
            Close
          </Btn>
        </div>
      ))}
      <div className="button-wrap">
        <select className="select small" value={pick} onChange={(e) => setCity(e.target.value)}>
          {options.slice(0, 60).map((c) => (
            <option key={c} value={c}>
              {CITIES[c].label}
              {c === hq ? ' (head office)' : have.some(([x]) => x === c) ? ' (have)' : ''}
            </option>
          ))}
        </select>
        <input className="input small" type="number" min={1} max={kind === 'lab' ? 4 : 200} value={nRaw} onChange={(e) => setN(Number(e.target.value))} style={{ width: '5rem' }} />
        <Btn {...props} action={{ type: 'site_open', businessId: b.id, kind, key: pick, n }} disabled={!!why} title={why ?? undefined}>
          Open {n > 1 ? `${n} ${label.toLowerCase()}s` : label.toLowerCase()} ({cost.build ? `${compact(cost.build * n)} + ` : ''}
          {compact(cost.yearly * n)}/yr)
        </Btn>
      </div>
      {kind === 'office' && (
        <p className="muted small">
          Each office is {OFFICE_SQFT.toLocaleString('en-US')} sq ft, room for about {Math.round(OFFICE_SQFT / 180)} people. Leased space is ready this year; campuses and towers take years to build.
          {short > 0 ? ` You're ${short.toLocaleString('en-US')} sq ft short: ${fill} office${fill === 1 ? '' : 's'} would give everyone a desk.` : ' Everyone has a desk.'}
          {short > 0 && fill !== n && (
            <>
              {' '}
              <button className="link-button" onClick={() => setN(fill)}>
                Use {fill}
              </button>
            </>
          )}
        </p>
      )}
    </div>
  )
}

/** Second offices in buildings you own: the company pays you market rent, and its head office stays put. */
function OwnOffices(props: Props) {
  const { game, b } = props
  const have = ownOffices(game, b)
  const options = ownOfficeOptions(game, b).filter((p) => !have.some((o) => o.property.id === p.id) && freeSuitesFor(p, b) > 0)
  const [pid, setPid] = useState('')
  const p = options.find((x) => x.id === pid) ?? options[0]
  const free = p ? freeSuitesFor(p, b) : 0
  const fit = p ? Math.max(1, Math.min(free, Math.ceil((hqNeed(b) * 0.35) / Math.max(1, suiteSqft(p))))) : 1
  const [raw, setN] = useState(0)
  const n = Math.max(1, Math.min(free, raw || fit))
  if (!have.length && !options.length) return null
  const why = p ? ownOfficeProblem(game, b, p, n) : 'No free space'
  return (
    <div className="sub-section">
      <p className="small">
        <strong>Offices in your own buildings</strong> <span className="muted">The company rents floors from you at market rent; the head office stays where it is.</span>
      </p>
      {have.map((o) => (
        <div key={o.property.id} className="loan-row">
          <span className="small">
            {o.property.label ?? o.property.address}, {CITIES[o.city]?.label} · {o.suites} {o.property.sky ? 'floors' : 'suites'} ({o.sqft.toLocaleString('en-US')} sq ft) · pays you {compact(o.rent)}
            /yr
          </span>
          <Btn {...props} action={{ type: 'site_own', businessId: b.id, propertyId: o.property.id, suites: 0 }}>
            Move out
          </Btn>
        </div>
      ))}
      {p && (
        <div className="button-wrap">
          <select className="select small" value={p.id} onChange={(e) => setPid(e.target.value)}>
            {options.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label ?? x.address}, {CITIES[x.city ?? '']?.label ?? 'your city'} ({freeSuitesFor(x, b)} free)
              </option>
            ))}
          </select>
          <input className="input small" type="number" min={1} max={free} value={n} onChange={(e) => setN(Number(e.target.value))} style={{ width: '5rem' }} />
          <Btn {...props} action={{ type: 'site_own', businessId: b.id, propertyId: p.id, suites: n }} disabled={!!why} title={why ?? undefined}>
            Open an office here ({compact(askingRent(p) * n)}/yr to you)
          </Btn>
        </div>
      )}
    </div>
  )
}

import { useState } from 'react'
import {
  HQ_SIZES,
  REGIONS,
  bestRegions,
  crowding,
  deskHeavy,
  deskStaff,
  hasRegions,
  headquarters,
  hqLeaving,
  hqNeed,
  hqPrestige,
  hqProblem,
  hqQuote,
  hqStaff,
  ownHqProblem,
  regionRows,
  talentBonus,
} from '../game/hq'
import { officeSpace } from '../game/sites'
import { LEASE_TERMS, OFFICE_GRADES, breakFee } from '../game/offices'
import { CITIES } from '../game/places'
import { askingRent } from '../game/realestate'
import type { Business, OfficeGrade, Property } from '../game/types'
import { fmtMoney } from '../game/util'
import { compact, pct, type ScreenProps } from './format'
import { CityPicker } from './Places'
import { Btn } from './ui'
import { suitesFor } from '../game/tenancy'
import { CAMPUS_AMENITIES, CAMPUS_SITES, CAMPUS_SIZES, campusFit, campusLand, campusProblem, campusQuote, type CampusAmenity, type CampusSite, type CampusSize } from '../game/campus'

import { SitesView } from './Sites'
import { workforce, type WorkRow } from '../game/workforce'
import { UPKEEP, coBuildings, coHq, coKindName, coProblem, coQuote, coUpkeep, isTower, type CoKind, type CoRole } from '../game/cobuild'
import { SKY_TIERS, type SkyTier } from '../game/skyscraper'

type Props = ScreenProps & { b: Business }

/** The head office and, for chains, where the locations are. */
export function HqView(props: Props) {
  const { b } = props
  return (
    <div className="hq-view">
      <HeadOffice {...props} />
      <WorkforceView {...props} />
      <SitesView {...props} />
      <CampusPlanner {...props} />
      {hasRegions(b) && <Locations {...props} />}
    </div>
  )
}

function HeadOffice(props: Props) {
  const { game, b } = props
  const h = headquarters(game, b)
  const need = hqNeed(b)
  const squeeze = crowding(game, b)
  const offer = b.hqOffer && b.hqOffer.until >= game.character.age ? b.hqOffer : undefined
  const [city, setCity] = useState(offer?.city ?? h.city)
  const [grade, setGrade] = useState<OfficeGrade>('class_a')
  const fit = HQ_SIZES.find((x) => x.sqft >= need - officeSpace(game, b)) ?? HQ_SIZES[HQ_SIZES.length - 1]
  const [sqft, setSqft] = useState(fit.sqft)
  const [term, setTerm] = useState<number>(10)
  const q = hqQuote(game, b, city, grade, sqft, term)
  const grades = (Object.keys(OFFICE_GRADES) as OfficeGrade[]).filter((g) => OFFICE_GRADES[g].places.includes(q.location as 'downtown'))
  const g = grades.includes(grade) ? grade : grades[0]
  const why = hqProblem(game, b, city, g, sqft, term)
  const buildings = game.properties.filter((p) => p.kind === 'office' && !p.build)
  return (
    <div className="sub-section">
      <h5>Head office</h5>
      <p className="small">
        <strong>{h.name}</strong> in {CITIES[h.city]?.label ?? 'your city'}
        {h.rent ? ` · ${compact(h.rent)}/yr rent` : ''} · prestige {hqPrestige(game, b)}/10
      </p>
      <table className="metric-table small hq-table">
        <tbody>
          <tr>
            <td>{deskHeavy(b) ? 'Staff who need a desk' : 'Corporate staff'}</td>
            <td>{(deskHeavy(b) ? deskStaff(b) : hqStaff(b)).toLocaleString('en-US')} people</td>
          </tr>
          <tr>
            <td>Space needed / space you have</td>
            <td className={squeeze > 0 ? 'negative' : undefined}>
              {need.toLocaleString('en-US')} / {(h.sqft + officeSpace(game, b)).toLocaleString('en-US')} sq ft
              {officeSpace(game, b) > 0 && ` (head office ${h.sqft.toLocaleString('en-US')})`}
            </td>
          </tr>
          {h.lease && (
            <tr>
              <td>Lease</td>
              <td>
                ${h.lease.rentPerSqft.toFixed(2)}/sq ft · {h.lease.yearsLeft} of {h.lease.term} years left · leaving early {compact(breakFee(h.lease))}
              </td>
            </tr>
          )}
          {talentBonus(game, b) > 0 && (
            <tr>
              <td>Pull with top executives</td>
              <td>+{talentBonus(game, b)} to new hires&apos; skill</td>
            </tr>
          )}
        </tbody>
      </table>
      {squeeze > 0 && <p className="small negative">The head office is too small. Cramped staff cost about {pct(0.06 * squeeze, 1)} of sales until you move somewhere bigger.</p>}
      {offer && (
        <p className="status small">
          {CITIES[offer.city].label} is offering {fmtMoney(offer.amount)} in incentives if {b.name} moves its head office there before your next birthday.
        </p>
      )}

      <h5>Lease a new head office</h5>
      <div className="button-wrap">
        <CityPicker value={city} onChange={setCity} />
      </div>
      <div className="button-wrap">
        <select className="select small" value={g} onChange={(e) => setGrade(e.target.value as OfficeGrade)}>
          {grades.map((x) => (
            <option key={x} value={x}>
              {OFFICE_GRADES[x].name}
            </option>
          ))}
        </select>
        <select className="select small" value={sqft} onChange={(e) => setSqft(Number(e.target.value))}>
          {HQ_SIZES.map((x) => (
            <option key={x.sqft} value={x.sqft}>
              {x.name} ({x.sqft.toLocaleString('en-US')} sq ft){x.sqft === fit.sqft ? ' · fits' : ''}
            </option>
          ))}
        </select>
        <select className="select small" value={term} onChange={(e) => setTerm(Number(e.target.value))}>
          {LEASE_TERMS.map((t) => (
            <option key={t} value={t}>
              {t}-year lease
            </option>
          ))}
        </select>
      </div>
      <table className="metric-table small hq-table">
        <tbody>
          <tr>
            <td>Rent</td>
            <td>
              ${q.perSqft.toFixed(2)}/sq ft · {fmtMoney(q.rent)}/yr
            </td>
          </tr>
          <tr>
            <td>Build-out, after the landlord&apos;s allowance</td>
            <td>{fmtMoney(q.moveIn)}</td>
          </tr>
          {q.moving > 0 && (
            <tr>
              <td>Moving staff to {CITIES[city].name}</td>
              <td>{fmtMoney(q.moving)}</td>
            </tr>
          )}
          {q.leaving > 0 && (
            <tr>
              <td>Breaking the current lease</td>
              <td>{fmtMoney(q.leaving)}</td>
            </tr>
          )}
          {q.incentive > 0 && (
            <tr>
              <td>State incentives</td>
              <td className="positive">+{fmtMoney(q.incentive)}</td>
            </tr>
          )}
        </tbody>
      </table>
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'hq_lease', businessId: b.id, cityId: city, grade: g, sqft, term }} disabled={!!why} primary>
          Sign the lease ({compact(q.total)} from company cash)
        </Btn>
        {why && <span className="muted small">{why}</span>}
      </div>

      {buildings.length > 0 && (
        <>
          <h5>Move into a building you own</h5>
          <p className="muted small">The company pays you market rent for the suites it uses, and those suites are always full.</p>
          <ul className="re-grid">
            {buildings.map((p) => (
              <OwnHqCard key={p.id} {...props} p={p} />
            ))}
          </ul>
        </>
      )}
      {hqLeaving(b) > 0 && <p className="muted small">Moving out of the current lease costs {fmtMoney(hqLeaving(b))}, half the rent still owed.</p>}
    </div>
  )
}

function OwnHqCard(props: Props & { p: Property }) {
  const { game, b, p } = props
  const suiteSqft = Math.round(p.sqft / p.units)
  const need = Math.max(1, Math.min(p.units, Math.ceil(hqNeed(b) / suiteSqft)))
  const mine = suitesFor(p, b.id)
  const [suites, setSuites] = useState(mine || need)
  const why = ownHqProblem(game, b, p, suites)
  const steps = [...new Set([1, need, Math.ceil(p.units / 2), p.units, mine].filter((n) => n >= 1 && n <= p.units))].sort((x, y) => x - y)
  return (
    <li className={`re-card${mine ? ' owned' : ''}`}>
      <h4>{p.label ?? 'Office building'}</h4>
      <p className="muted small">
        {p.address} · {CITIES[p.city ?? '']?.label ?? ''} · {p.units} suites of {suiteSqft.toLocaleString('en-US')} sq ft
      </p>
      <div className="button-wrap">
        <select className="select small" value={suites} onChange={(e) => setSuites(Number(e.target.value))}>
          {steps.map((n) => (
            <option key={n} value={n}>
              {n === p.units ? `The whole building (${n} suites)` : `${n} suite${n === 1 ? '' : 's'}`}
              {n === need ? ' · fits' : ''}
            </option>
          ))}
        </select>
        <Btn {...props} action={{ type: 'hq_own', businessId: b.id, propertyId: p.id, suites }} disabled={!!why} primary>
          {mine ? 'Change space' : 'Move the head office here'}
        </Btn>
      </div>
      <span className="muted small">{why === 'Already there' ? 'The head office is here.' : (why ?? `Rent paid to you: ${compact(askingRent(p) * suites)}/yr`)}</span>
    </li>
  )
}

function Locations(props: Props) {
  const { game, b } = props
  const rows = regionRows(game, b)
  const [all, setAll] = useState(false)
  const shown = all ? rows : rows.slice(0, 12)
  const states = rows.filter((r) => r.region.country === 'us').length
  const countries = new Set(rows.map((r) => r.region.country)).size
  const best = bestRegions(game, b, 4)
  return (
    <div className="sub-section">
      <h5>Locations</h5>
      <p className="small">
        {b.locations.toLocaleString('en-US')} location{b.locations === 1 ? '' : 's'}
        {states ? ` in ${states} state${states === 1 ? '' : 's'}` : ''}
        {countries > 1 ? ` and ${countries - 1} other countr${countries === 2 ? 'y' : 'ies'}` : ''}.
      </p>
      <table className="metric-table small region-table">
        <thead>
          <tr>
            <th>Where</th>
            <th>Locations</th>
            <th>How full</th>
            <th>Sales per store</th>
            <th>Rent</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.region.key}>
              <td>{r.region.name}</td>
              <td>{r.count.toLocaleString('en-US')}</td>
              <td className={r.fill > 1 ? 'negative' : undefined}>{pct(Math.min(r.fill, 9.99))}</td>
              <td>{pct(r.sales)}</td>
              <td>{pct(r.rent)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > 12 && (
        <button className="link-button" onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}
      <p className="muted small">
        Sales and rent are against a typical US location. As a region fills up, stores start taking each other&apos;s customers. Best places to open next:{' '}
        {best.map((x) => REGIONS[x.region.key].name).join(', ')}. Choose a state when you open new locations, or let the company pick the best spots.
      </p>
    </div>
  )
}

const CAMPUS_KEYS = Object.keys(CAMPUS_SIZES) as CampusSize[]
const TOWER_KEYS = Object.keys(SKY_TIERS) as SkyTier[]
const AMENITY_KEYS = Object.keys(CAMPUS_AMENITIES) as CampusAmenity[]

/** Build the company a campus or tower: the company pays and owns it, or you build it and the company rents from you. */
function CampusPlanner(props: Props) {
  const { game, b } = props
  const h = headquarters(game, b)
  const going = game.properties.filter((p) => p.campus?.businessId === b.id && p.campus.yearsLeft > 0)
  const [payer, setPayer] = useState<'company' | 'you'>('company')
  const [kindRaw, setKind] = useState<CoKind>(campusFit(b))
  const kind: CoKind = payer === 'you' && isTower(kindRaw) ? campusFit(b) : kindRaw
  const [role, setRole] = useState<CoRole>(coHq(b) || h.kind === 'owned' ? 'office' : 'hq')
  const [city, setCity] = useState(h.city)
  const town = CITIES[city]?.size === 'town'
  const [siteRaw, setSite] = useState<CampusSite>('suburbs')
  const site: CampusSite = town ? (siteRaw === 'suburbs' ? 'small_town' : siteRaw) : siteRaw === 'small_town' ? 'suburbs' : siteRaw
  const [amen, setAmen] = useState<CampusAmenity[]>(['dining', 'fitness'])
  const [landRaw, setLand] = useState('')
  const size = isTower(kind) ? 'campus' : kind
  const land = campusLand(game, city, size)
  const landId = land.some((p) => p.id === landRaw) ? landRaw : undefined
  const plan = { businessId: b.id, cityId: city, site, size, amenities: amen, landId, asOffice: role === 'office' || undefined }
  const coPlan = { businessId: b.id, kind, cityId: city, site, amenities: amen, role }
  const q = payer === 'company' ? coQuote(game, coPlan) : campusQuote(game, plan)
  const why = payer === 'company' ? coProblem(game, coPlan) : campusProblem(game, plan)
  const sqft = isTower(kind) ? SKY_TIERS[kind].sqft : CAMPUS_SIZES[kind].sqft
  const years = isTower(kind) ? SKY_TIERS[kind].years : CAMPUS_SIZES[kind].years
  const need = hqNeed(b)
  const kinds: CoKind[] = payer === 'company' ? [...CAMPUS_KEYS, ...TOWER_KEYS] : CAMPUS_KEYS
  return (
    <>
      <CompanyBuildings {...props} />
      {going.map((g) => (
        <p key={g.id} className="small">
          <strong>{g.label}</strong> (yours) is going up near {CITIES[g.city ?? '']?.label}: about {g.campus!.yearsLeft} year{g.campus!.yearsLeft === 1 ? '' : 's'} left, then{' '}
          {g.campus!.asOffice ? 'a second office' : 'the head office'}.
        </p>
      ))}
      <details className="sky-planner">
        <summary>
          <strong>Build {b.name} a campus or tower</strong> <span className="muted small">· as its head office or a second office</span>
        </summary>
        <div className="button-wrap">
          <label className="small sky-check">
            <input type="radio" checked={payer === 'company'} onChange={() => setPayer('company')} /> The company builds and owns it (its cash, no rent, upkeep about {pct(UPKEEP)} of value a year)
          </label>
          <label className="small sky-check">
            <input type="radio" checked={payer === 'you'} onChange={() => setPayer('you')} /> You build it and the company rents from you
          </label>
        </div>
        <div className="button-wrap">
          <select className="select small" value={kind} onChange={(e) => setKind(e.target.value as CoKind)}>
            {kinds.map((k) => {
              const ft = isTower(k) ? SKY_TIERS[k].sqft : CAMPUS_SIZES[k].sqft
              return (
                <option key={k} value={k}>
                  {coKindName(k)}: {(ft / 1e6).toFixed(1)}M sq ft{isTower(k) ? `, ${SKY_TIERS[k].floors} floors` : `, ${CAMPUS_SIZES[k].acres} acres`}
                </option>
              )
            })}
          </select>
          <select className="select small" value={role} onChange={(e) => setRole(e.target.value as CoRole)}>
            <option value="hq">As the head office</option>
            <option value="office">As a second office (head office stays put)</option>
          </select>
          <CityPicker value={city} onChange={setCity} />
          {!isTower(kind) && (
            <select className="select small" value={site} onChange={(e) => setSite(e.target.value as CampusSite)}>
              {(town ? (['small_town', 'countryside'] as CampusSite[]) : (['suburbs', 'countryside'] as CampusSite[])).map((x) => (
                <option key={x} value={x}>
                  {CAMPUS_SITES[x]}
                </option>
              ))}
            </select>
          )}
          {payer === 'you' && (
            <select className="select small" value={landId ?? ''} onChange={(e) => setLand(e.target.value)}>
              <option value="">
                Buy {CAMPUS_SIZES[size].acres} acres ({compact(campusQuote(game, { ...plan, landId: undefined }).land)})
              </option>
              {land.map((p) => (
                <option key={p.id} value={p.id}>
                  Use your land: {p.address} ({p.acres.toLocaleString('en-US')} acres)
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="button-wrap">
          {AMENITY_KEYS.map((a) => (
            <label key={a} className="small sky-check" title={CAMPUS_AMENITIES[a].blurb}>
              <input type="checkbox" checked={amen.includes(a)} onChange={(e) => setAmen(e.target.checked ? [...amen, a] : amen.filter((x) => x !== a))} /> {CAMPUS_AMENITIES[a].name} (+
              {pct(CAMPUS_AMENITIES[a].cost * (isTower(kind) ? 0.5 : 1))})
            </label>
          ))}
        </div>
        <p className="small">
          {sqft.toLocaleString('en-US')} sq ft, about {years} years to build. The head office needs {need.toLocaleString('en-US')} sq ft
          {role === 'hq' && sqft < need ? <span className="negative"> · too small for the head office</span> : role === 'office' ? ' (a second office takes the overflow)' : ''}.{' '}
          {isTower(kind) ? 'A tower downtown says "we made it" and helps hiring most.' : 'A campus is cheaper per foot and helps people work a little better.'}
        </p>
        <p className="small">
          Buildings {compact(q.build)} + land {compact(q.land)} = <strong>{compact(q.total)}</strong>{' '}
          {payer === 'company' ? `from ${b.name}'s cash (it has ${compact(b.cash)})` : 'from your own money'}
        </p>
        <div className="button-wrap">
          <Btn {...props} action={payer === 'company' ? { type: 'co_build', ...coPlan } : { type: 'build_campus', ...plan }} disabled={!!why} primary>
            Break ground
          </Btn>
          {why && <span className="muted small">{why}</span>}
        </div>
        {payer === 'you' && <p className="muted small">To build a tower yourself and rent it to the company, plan a skyscraper on downtown land in Real estate.</p>}
      </details>
    </>
  )
}

/** Campuses and towers the company owns. */
function CompanyBuildings(props: Props) {
  const { b } = props
  const list = coBuildings(b)
  if (!list.length) return null
  return (
    <div className="sub-section">
      <h5>Buildings {b.name} owns</h5>
      <ul className="plain-list small">
        {list.map((x) => (
          <li key={x.id} className="loan-row">
            <span>
              <strong>{x.name}</strong> · {coKindName(x.kind)} in {CITIES[x.city]?.label} · {x.sqft.toLocaleString('en-US')} sq ft ·{' '}
              {x.yearsLeft
                ? `opens in about ${x.yearsLeft} year${x.yearsLeft === 1 ? '' : 's'} as ${x.role === 'hq' ? 'the head office' : 'a second office'}`
                : `${x.role === 'hq' ? 'head office' : 'second office'} · worth ${compact(x.value)} · upkeep ${compact(coUpkeep(x))}/yr`}
            </span>
            {!x.yearsLeft && x.role === 'office' && (
              <span className="button-wrap">
                <Btn {...props} action={{ type: 'co_role', businessId: b.id, id: x.id, role: 'hq' }}>
                  Make it the head office
                </Btn>
                <Btn {...props} action={{ type: 'co_sell', businessId: b.id, id: x.id }}>
                  Sell ({compact(x.value * 0.95)})
                </Btn>
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Everyone on the payroll, by job and by where they work. */
function WorkforceView(props: Props) {
  const { game, b } = props
  const w = workforce(game, b)
  if (w.total < 20) return null
  return (
    <div className="sub-section">
      <h5>Workforce: {w.total.toLocaleString('en-US')} people</h5>
      <div className="table-wrap">
        <WorkTable title="Job" rows={w.roles} total={w.total} />
        <WorkTable title="Where they work" rows={w.places} total={w.total} />
      </div>
      {w.regions.length > 1 && (
        <details className="small">
          <summary>Every state and country ({w.regions.length})</summary>
          <WorkTable title="Where" rows={w.regions} total={w.regions.reduce((a, r) => a + r.people, 0)} />
        </details>
      )}
    </div>
  )
}

function WorkTable({ title, rows, total }: { title: string; rows: WorkRow[]; total: number }) {
  return (
    <table className="metric-table small">
      <thead>
        <tr>
          <th>{title}</th>
          <th>People</th>
          <th>Share</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label}>
            <td>
              {r.label}
              {r.note && <span className="muted"> · {r.note}</span>}
            </td>
            <td>{r.people.toLocaleString('en-US')}</td>
            <td>{pct(r.people / Math.max(1, total))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

import { CITIES, cityOf } from '../game/places'
import { Rename } from './Rename'
import { CityPicker } from './Places'
import { useMemo, useState } from 'react'
import { hasBusiness, investorRep } from '../game/business'
import { LOAN_NAMES } from '../game/money'
import { usedThisYear, type Action } from '../game/engine'
import {
  AMENITIES,
  CONSTRUCTION_LOAN,
  LOCATIONS,
  PROJECTS,
  askingRent,
  borrowLimit,
  canAddAmenity,
  completedBuilding,
  phasesFit,
  spareAcres,
  TOWER_TIERS,
  landBreakdown,
  rentalMetrics,
  projectPlan,
  rushCost,
  SURVEY_COST,
  equity,
  loanTerms,
  occupancyChance,
  PRE_LEASE_LOAN_SHARE,
  investorTerms,
  myProjectCost,
  myShare,
  partnerBuyoutPrice,
  preLeaseCost,
  projectProblem,
  saleFee,
  type DevFinancing,
  propertyLoans,
  propertyTitle,
  purchaseProblem,
  renovationCost,
  upkeep,
} from '../game/realestate'
import type { AmenityId, GameState, Listing, LocationId, OfficeGrade, ProjectId, Property, RentLevel } from '../game/types'
import { annuityPayment, aOrAn, fmtMoney } from '../game/util'
import { SkyPanel, SkyPlanner } from './Skyscraper'
import { neighborhoods } from '../game/places'
import { marketReport } from '../game/scout'
import { rentalMarket } from '../game/markets'
import { PROS } from '../game/team'
import { LAND_BROKER_FEE, CITY_SURPLUS, landLimit, landQuote, managerShare, rentLevelProblem } from '../game/realestate'
import type { Zoning } from '../game/types'
import { INSURANCE_LIMIT, LLC_YEARLY, MAX_OUTSIDE, llcCost, llcProblem, stakePrice, stakeProblem } from '../game/llc'
import {
  LEASE_TERMS,
  OFFICE_GRADES,
  OFFICE_SIZES,
  branchOffices,
  branchPerks,
  breakFee,
  leaseProblem,
  leaseQuote,
  leaseRent,
  leavingCost,
  ownOfficeProblem,
  suiteSqft,
  workplace,
} from '../game/offices'

type View = 'mine' | 'sale' | 'rent' | 'land' | 'office' | 'markets'

interface Props {
  game: GameState
  run: (a: Action) => void
  locked: boolean
  onClose: () => void
  /** Opens on this tab. */
  start?: 'office'
}

const perMonth = (yearly: number) => `${fmtMoney(yearly / 12)}/mo`

function Specs({ p }: { p: Property }) {
  const bits: string[] = []
  if (p.kind === 'land') {
    bits.push(`${p.acres} acre${p.acres === 1 ? '' : 's'}`, p.zoning === 'commercial' ? 'Commercial zoning' : 'Residential zoning')
  } else {
    if (p.kind === 'home') bits.push(p.beds ? `${p.beds} bed` : 'Studio', `${p.baths} bath`)
    else bits.push(`${p.units} ${p.kind === 'multifamily' ? 'apartments' : p.kind === 'retail' ? 'storefronts' : 'suites'}`)
    bits.push(`${p.sqft.toLocaleString('en-US')} sqft`)
    if (p.acres) bits.push(`${p.acres} acre lot`)
    bits.push(`Built ${p.yearBuilt}`)
  }
  return (
    <>
      <p className="specs">{bits.join(' · ')}</p>
      {p.tower && (
        <p className="muted small">
          {p.tower.crown ? `The crown: the top ${Math.max(2, Math.round(p.sqft / 8000))} floors of ` : `Floor ${p.tower.floor} of ${p.tower.floors} in `}
          {p.tower.name}, {aOrAn(TOWER_TIERS[p.tower.tier].name.toLowerCase())} · ${Math.round(p.value / p.sqft).toLocaleString('en-US')}/sq ft
        </p>
      )}
    </>
  )
}

const pct = (n: number) => `${(n * 100).toFixed(1)}%`
const times = (n: number) => `×${n.toFixed(2)}`

/** Why a piece of land is priced the way it is. */
function LandWhy({ p, index, price = p.value }: { p: Property; index: number; price?: number }) {
  const w = landBreakdown(p, index)
  const gap = price / w.total - 1
  return (
    <details className="metrics">
      <summary className="small">Why this price</summary>
      <table className="metric-table small">
        <tbody>
          <tr>
            <td>
              {w.neighborhood} {w.zoning} land
            </td>
            <td>{fmtMoney(w.base)}/acre</td>
          </tr>
          <tr>
            <td>City price level</td>
            <td>{times(w.city)}</td>
          </tr>
          <tr>
            <td>Housing market today</td>
            <td>{times(w.market)}</td>
          </tr>
          <tr>
            <td>Going rate here</td>
            <td>{fmtMoney(w.perAcre)}/acre</td>
          </tr>
          <tr>
            <td>
              <strong>
                For {p.acres} acre{p.acres === 1 ? '' : 's'}
              </strong>
            </td>
            <td>
              <strong>{fmtMoney(w.total)}</strong>
            </td>
          </tr>
        </tbody>
      </table>
      <p className="muted small">
        {w.neighborhood} land runs {fmtMoney(w.residential)}/acre residential and {fmtMoney(w.commercial)}/acre commercial before the city and market.
      </p>
      {Math.abs(gap) > 0.02 && (
        <p className="small">
          {p.boughtFor ? 'This lot is valued at' : 'The asking price is'} {fmtMoney(price)}, {Math.round(Math.abs(gap) * 100)}% {gap > 0 ? 'above' : 'below'} the going rate.{' '}
          {p.boughtFor
            ? 'Each lot moves a little on its own every year (its neighborhood trend plus luck), so it can sit above or below the going rate.'
            : 'Sellers price a little high or low; the going rate is what it should be worth.'}
        </p>
      )}
      <p className="muted small">Downtown and beach land cost the most, countryside the least. Commercial zoning costs more but builds stores and offices.</p>
    </details>
  )
}

/** A rental's expected year. */
function RentalNumbers({ p, payments = 0, open = false }: { p: Property; payments?: number; open?: boolean }) {
  const m = rentalMetrics(p)
  const share = myShare(p)
  return (
    <details className="metrics" open={open}>
      <summary className="small">
        Rental numbers · {perMonth(m.noi * share)} after costs · {pct(m.capRate)} cap rate
      </summary>
      <table className="metric-table small">
        <tbody>
          <tr>
            <td>Rent per {m.units > 1 ? 'unit' : 'month'}</td>
            <td>{perMonth(m.perUnit)}</td>
          </tr>
          <tr>
            <td>
              Rent if full ({m.units.toLocaleString('en-US')} unit{m.units === 1 ? '' : 's'})
            </td>
            <td>{perMonth(m.full)}</td>
          </tr>
          <tr>
            <td>Expected occupancy</td>
            <td>{Math.round(m.fill * 100)}%</td>
          </tr>
          <tr>
            <td>Expected rent</td>
            <td>{perMonth(m.expected)}</td>
          </tr>
          <tr>
            <td>Property manager ({Math.round(managerShare(p) * 100)}%)</td>
            <td>−{perMonth(m.manager)}</td>
          </tr>
          {m.operating > 0 && (
            <tr>
              <td>Staff, utilities and repairs ({Math.round((m.operating / m.expected) * 100)}%)</td>
              <td>−{perMonth(m.operating)}</td>
            </tr>
          )}
          <tr>
            <td>Taxes, insurance and upkeep</td>
            <td>−{perMonth(m.upkeep)}</td>
          </tr>
          <tr>
            <td>
              <strong>Net operating income</strong>
            </td>
            <td>
              <strong>{perMonth(m.noi)}</strong> ({fmtMoney(m.noi)}/yr)
            </td>
          </tr>
          {share < 1 && (
            <tr>
              <td>Your share ({Math.round(share * 100)}%)</td>
              <td>{perMonth(m.noi * share)}</td>
            </tr>
          )}
          {payments > 0 && (
            <tr>
              <td>Loan payments</td>
              <td>−{perMonth(payments)}</td>
            </tr>
          )}
          {payments > 0 && (
            <tr>
              <td>
                <strong>Cash flow</strong>
              </td>
              <td>
                <strong className={m.noi * share - payments >= 0 ? 'positive' : 'negative'}>{perMonth(m.noi * share - payments)}</strong>
              </td>
            </tr>
          )}
          <tr>
            <td>Cap rate (income ÷ value)</td>
            <td>{pct(m.capRate)}</td>
          </tr>
          <tr>
            <td>Value growth here, on top of the national market</td>
            <td>{pct(LOCATIONS[p.location].trend + rentalMarket(p.city).growth)}/yr</td>
          </tr>
        </tbody>
      </table>
    </details>
  )
}

/** What a home costs to live in each month, bought with the usual mortgage. */
function CostToLive({ price, p, game }: { price: number; p: Property; game: GameState }) {
  const t = loanTerms(p, game)
  const mortgage = annuityPayment(price * (1 - t.down), t.rate, t.years)
  const keep = upkeep({ ...p, value: price })
  return (
    <p className="muted small">
      Cost to live here: about {perMonth(mortgage + keep)} ({perMonth(mortgage)} mortgage with {Math.round(t.down * 100)}% down, {perMonth(keep)} taxes and upkeep). Would rent out for about{' '}
      {perMonth(askingRent(p))}.
    </p>
  )
}

function Amenities({ p }: { p: Property }) {
  if (!p.amenities.length) return null
  return (
    <div className="chips">
      {p.amenities.map((a) => (
        <span key={a} className="chip">
          {AMENITIES[a].name}
        </span>
      ))}
    </div>
  )
}

function Condition({ value }: { value: number }) {
  const level = value >= 60 ? 'high' : value >= 30 ? 'mid' : 'low'
  return (
    <div className="condition">
      <span className="muted small">Condition {value}%</span>
      <div className="bar thin">
        <div className={`bar-fill ${level}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}

function CardHead({ p }: { p: Property }) {
  return (
    <div className="card-head">
      <div>
        <h4>{propertyTitle(p)}</h4>
        <p className="muted small">
          {p.address} · {LOCATIONS[p.location].name}
          {p.city && CITIES[p.city] ? `, ${CITIES[p.city].label}` : ''}
        </p>
      </div>
    </div>
  )
}

function Btn({ game, locked, run, action, children, disabled, title, primary }: Props & { action: Action; children: React.ReactNode; disabled?: boolean; title?: string; primary?: boolean }) {
  const used = usedThisYear(game, action)
  return (
    <button className={`btn small${primary ? ' primary' : ''}`} disabled={locked || used || disabled} title={title} onClick={() => run(action)}>
      {children}
      {used && <span className="tick"> ✓</span>}
    </button>
  )
}

function ListingCard(props: Props & { l: Listing }) {
  const { l, game } = props
  const p = l.property
  if (l.type === 'rent') {
    const tooPoor = game.money < l.price / 12
    return (
      <li className="re-card">
        <CardHead p={p} />
        <Specs p={p} />
        <Amenities p={p} />
        <Condition value={p.condition} />
        <div className="card-foot">
          <strong>{perMonth(l.price)}</strong>
          <Btn {...props} action={{ type: 'rent_place', listingId: l.id }} disabled={tooPoor || game.character.age < 18} primary>
            Rent it
          </Btn>
        </div>
      </li>
    )
  }
  const terms = loanTerms(p, game)
  const cashProblem = purchaseProblem(game, l, 'cash')
  const loanProblem = purchaseProblem(game, l, 'loan')
  return (
    <li className="re-card">
      <CardHead p={p} />
      <Specs p={p} />
      <Amenities p={p} />
      {p.kind !== 'land' && <Condition value={p.condition} />}
      {p.kind === 'home' && <CostToLive price={l.price} p={p} game={game} />}
      {p.kind === 'land' && <LandWhy p={p} index={game.market.index} price={l.price} />}
      {l.offMarket ? (
        <>
          <p className="small">
            <strong>Off-market</strong> in {CITIES[p.city ?? '']?.label ?? 'town'}: worth about {fmtMoney(p.value)}, so {Math.round((1 - l.price / p.value) * 100)}% under value. As a rental:
          </p>
          <RentalNumbers p={{ ...p, use: 'rental' }} />
        </>
      ) : (
        (p.kind === 'multifamily' || p.kind === 'retail' || p.kind === 'office') && <RentalNumbers p={{ ...p, value: l.price }} />
      )}
      <div className="card-foot">
        <strong>{fmtMoney(l.price)}</strong>
        <span className="row-buttons">
          <Btn {...props} action={{ type: 'buy_property', listingId: l.id, financing: 'cash' }} disabled={!!cashProblem} title={cashProblem ?? undefined}>
            Pay cash
          </Btn>
          <Btn
            {...props}
            action={{ type: 'buy_property', listingId: l.id, financing: 'loan' }}
            disabled={!!loanProblem}
            title={loanProblem ?? `${Math.round(terms.down * 100)}% down, ${(terms.rate * 100).toFixed(1)}% for ${terms.years} years`}
            primary
          >
            {fmtMoney(l.price * terms.down)} down
          </Btn>
        </span>
      </div>
      {loanProblem && cashProblem && <p className="muted small">{loanProblem}</p>}
    </li>
  )
}

function OwnedCard(props: Props & { p: Property }) {
  const { p, game } = props
  const [amenity, setAmenity] = useState<AmenityId | ''>('')
  const [project, setProject] = useState<ProjectId>('custom_home')
  const loans = propertyLoans(game, p.id)
  const isHome = game.home.kind === 'owned' && game.home.propertyId === p.id
  const addable = (Object.keys(AMENITIES) as AmenityId[]).filter((a) => canAddAmenity(p, a))
  const limit = borrowLimit(game, p)

  return (
    <li className="re-card owned">
      <CardHead p={p} />
      <Specs p={p} />
      <Amenities p={p} />
      {p.kind !== 'land' && !p.build && <Condition value={p.condition} />}

      <div className="money-lines">
        <span>
          Worth <strong>{fmtMoney(p.value)}</strong>
        </span>
        <span className="muted small">Paid {fmtMoney(p.boughtFor)}</span>
        <span className="muted small">Your equity {fmtMoney(equity(game, p))}</span>
        {p.partner && (
          <span className="muted small">
            {p.partner.name} ({p.partner.kind === 'investor' ? 'investor' : 'joint venture'}) owns {Math.round(p.partner.share * 100)}%
          </span>
        )}
        {loans.map((l) => (
          <span key={l.id} className="muted small">
            {LOAN_NAMES[l.kind]} {fmtMoney(l.balance)}
            {l.payment ? ` · ${perMonth(l.payment)}` : ''}
          </span>
        ))}
        <span className="muted small">Taxes and upkeep {perMonth(upkeep(p))}</span>
        {isHome && <span className="muted small">Living here costs {perMonth(upkeep(p) + loans.reduce((sum, l) => sum + (l.payment ?? 0), 0))} with loan payments</span>}
      </div>
      {p.kind === 'land' && !p.build && <LandWhy p={p} index={game.market.index} />}
      {p.use === 'rental' && !p.sky && <RentalNumbers p={p} payments={loans.reduce((sum, l) => sum + (l.payment ?? 0), 0)} />}

      <p className="status">
        {p.build
          ? `Building ${aOrAn(PROJECTS[p.build.project].name.toLowerCase())}: about ${p.build.yearsLeft} year${p.build.yearsLeft === 1 ? '' : 's'} left`
          : isHome
            ? 'Your main home: you live here'
            : p.vacation && p.use === 'vacant'
              ? 'Vacation home: you spend holidays here (staff and upkeep included above)'
              : p.use === 'rental'
                ? `Rented out: ${p.occupied}/${p.units} ${p.units > 1 ? 'units filled' : 'occupied'} last year · ${perMonth(askingRent(p))}${p.units > 1 ? ' per unit' : ''} · ${Math.round(occupancyChance(p) * 100)}% fill rate`
                : p.kind === 'land'
                  ? 'Empty land'
                  : 'Sitting empty'}
      </p>

      {p.build && (
        <div className="button-wrap">
          {p.build && !p.build.rushed && (
            <Btn
              {...props}
              action={{ type: 'rush_build', propertyId: p.id }}
              disabled={game.money < rushCost(p)}
              title={p.build.yearsLeft >= 2 ? 'Overtime and a second shift: one year sooner' : 'An expediter for the permits: no delays this year'}
            >
              {p.build.yearsLeft >= 2 ? 'Rush: finish a year sooner' : 'Rush: no delays'} ({fmtMoney(rushCost(p))})
            </Btn>
          )}
          {p.build?.rushed && <span className="muted small">Rushed this year.</span>}
        </div>
      )}
      {!p.build && (
        <div className="button-wrap">
          {p.kind === 'home' && !isHome && (
            <Btn
              {...props}
              action={{ type: 'main_home', propertyId: p.id }}
              title={
                p.city && p.city !== cityOf(props.game).id
                  ? `It's in ${CITIES[p.city]?.label}. You'll move there, and taxes follow your main home. Your current home becomes a vacation home.`
                  : 'Live here. Your current home becomes a vacation home.'
              }
            >
              Make main home{p.city && p.city !== cityOf(props.game).id ? ` (moves you to ${CITIES[p.city]?.name})` : ''}
            </Btn>
          )}
          {p.kind === 'home' && p.use === 'vacant' && (
            <Btn {...props} action={{ type: 'vacation_home', propertyId: p.id, on: !p.vacation }}>
              {p.vacation ? 'Stop using as a vacation home' : 'Use as vacation home'}
            </Btn>
          )}
          {p.kind !== 'land' && !isHome && p.use !== 'rental' && (
            <Btn {...props} action={{ type: 'rent_out', propertyId: p.id }} primary>
              Rent it out
            </Btn>
          )}
          {p.use === 'rental' && (
            <>
              <select className="select small" value={p.rentLevel} disabled={props.locked} onChange={(e) => props.run({ type: 'set_rent', propertyId: p.id, level: e.target.value as RentLevel })}>
                <option value="low">Rent: below market</option>
                <option value="market">Rent: market rate</option>
                <option value="high" disabled={!!rentLevelProblem(p, 'high')}>
                  Rent: above market{rentLevelProblem(p, 'high') ? ' (rent control)' : ''}
                </option>
              </select>
              <Btn {...props} action={{ type: 'stop_renting', propertyId: p.id }}>
                Stop renting
              </Btn>
            </>
          )}
          {p.kind !== 'land' && p.condition < 95 && (
            <Btn {...props} action={{ type: 'renovate', propertyId: p.id }} disabled={game.money < renovationCost(p)}>
              Renovate ({fmtMoney(renovationCost(p))})
            </Btn>
          )}
          {spareAcres(p) > 0 && (
            <Btn {...props} action={{ type: 'split_land', propertyId: p.id }} disabled={game.money < SURVEY_COST} title="The unused land becomes its own lot you can build on or sell">
              Split off {spareAcres(p)} spare acres ({fmtMoney(SURVEY_COST)})
            </Btn>
          )}
          {limit >= 10_000 && (
            <Btn {...props} action={{ type: 'borrow', propertyId: p.id }} title="7.5% over 15 years">
              Borrow {fmtMoney(limit)}
            </Btn>
          )}
          <Btn {...props} action={{ type: 'sell_property', propertyId: p.id }}>
            Sell (~{fmtMoney(p.value * (1 - saleFee(game, p)) * myShare(p))} your share after fees)
          </Btn>
          {p.partner && (
            <Btn {...props} action={{ type: 'buy_out_partner', propertyId: p.id }} disabled={game.money < partnerBuyoutPrice(p)}>
              Buy out {p.partner.name} ({fmtMoney(partnerBuyoutPrice(p))})
            </Btn>
          )}
        </div>
      )}

      {!isHome && <LlcBlock {...props} p={p} />}

      {addable.length > 0 && !p.build && (
        <div className="button-wrap">
          <select className="select small" value={amenity} onChange={(e) => setAmenity(e.target.value as AmenityId)}>
            <option value="">Add an amenity…</option>
            {addable.map((a) => (
              <option key={a} value={a}>
                {AMENITIES[a].name} ({fmtMoney(AMENITIES[a].cost!)})
              </option>
            ))}
          </select>
          {amenity && (
            <Btn {...props} action={{ type: 'add_amenity', propertyId: p.id, amenity }} disabled={game.money < AMENITIES[amenity].cost!}>
              Build it
            </Btn>
          )}
        </div>
      )}

      {p.sky && <SkyPanel {...props} p={p} />}
      {p.campus?.yearsLeft ? (
        <p className="small">
          A campus for your company is going up here: about {p.campus.yearsLeft} year{p.campus.yearsLeft === 1 ? '' : 's'} left.
        </p>
      ) : null}
      {p.kind === 'land' && !p.build && !p.sky && !p.campus && <SkyPlanner {...props} p={p} />}
      {p.kind === 'land' && !p.build && !p.sky && !p.campus && <DevelopPicker {...props} p={p} project={project} setProject={setProject} />}
    </li>
  )
}

/** The expected numbers for one building and for filling the lot. */
function PlanNumbers({ game, p, project }: { game: GameState; p: Property; project: ProjectId }) {
  const plan = projectPlan(game, p, project)
  const r = plan.rent
  const rows: [string, (n: number) => string, number][] = [
    ['Build cost', fmtMoney, plan.cost],
    ['Land it uses', fmtMoney, plan.landValue],
    ['Worth when done', fmtMoney, plan.value],
    ['Gain over cost and land', (n) => `${n >= 0 ? '+' : '−'}${fmtMoney(Math.abs(n))}`, plan.gain],
  ]
  return (
    <details className="metrics" open>
      <summary className="small">Expected numbers</summary>
      <table className="metric-table small">
        <thead>
          <tr>
            <th />
            <th>One building</th>
            {plan.fit > 1 && <th>All {plan.fit}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, f, n]) => (
            <tr key={label}>
              <td>{label}</td>
              <td>{f(n)}</td>
              {plan.fit > 1 && <td>{f(n * plan.fit)}</td>}
            </tr>
          ))}
          {r && (
            <>
              <tr>
                <td>Rent per {r.units > 1 ? 'unit' : 'space'}</td>
                <td>{perMonth(r.perUnit)}</td>
                {plan.fit > 1 && <td />}
              </tr>
              <tr>
                <td>Expected rent ({Math.round(r.fill * 100)}% full)</td>
                <td>{perMonth(r.expected)}</td>
                {plan.fit > 1 && <td>{perMonth(r.expected * plan.fit)}</td>}
              </tr>
              <tr>
                <td>After manager, staff, taxes and upkeep</td>
                <td>{perMonth(r.noi)}</td>
                {plan.fit > 1 && <td>{perMonth(r.noi * plan.fit)}</td>}
              </tr>
              <tr>
                <td>Yield on cost</td>
                <td>{pct(plan.yieldOnCost)}</td>
                {plan.fit > 1 && <td />}
              </tr>
              <tr>
                <td>Pays back the build in</td>
                <td>{plan.payback ? `${plan.payback.toFixed(1)} years` : 'never at this rent'}</td>
                {plan.fit > 1 && <td />}
              </tr>
            </>
          )}
        </tbody>
      </table>
      <p className="muted small">Before loan payments or investor shares. A yield on cost above about 6% usually beats buying a finished building.</p>
    </details>
  )
}

function DevelopPicker(props: Props & { p: Property; project: ProjectId; setProject: (p: ProjectId) => void }) {
  const { p, game, project, setProject } = props
  const def = PROJECTS[project]
  const cost = myProjectCost(game, p, project)
  const done = completedBuilding(p, project, game.market.index)
  const problem = (f: DevFinancing) => projectProblem(game, p, project, f)
  const fits = !projectProblem({ ...game, money: Infinity }, p, project, 'cash')
  const inv = investorTerms(game)
  const loanShare = p.preLeased ? PRE_LEASE_LOAN_SHARE : CONSTRUCTION_LOAN.share
  const options: { f: DevFinancing; label: string; hint: string }[] = [
    { f: 'cash', label: 'Build with cash', hint: `You pay ${fmtMoney(cost)} and own it all.` },
    {
      f: 'loan',
      label: `Construction loan (${fmtMoney(cost * (1 - loanShare))} down)`,
      hint: `The bank lends ${Math.round(loanShare * 100)}%; payments start when it's finished.`,
    },
    {
      f: 'investor',
      label: `Investor (${fmtMoney(cost * (1 - inv.covers))} from you)`,
      hint: `An investor puts in ${inv.covers * 100}% for ${Math.round(inv.share * 100)}% of the finished property. Better reputation, better terms.`,
    },
    { f: 'joint_venture', label: 'Joint venture ($0 from you)', hint: 'A developer pays for the whole build; you supply the land and split it 50/50.' },
  ]
  return (
    <div className="develop">
      <h5>Develop this land</h5>
      <select className="select small" value={project} onChange={(e) => setProject(e.target.value as ProjectId)}>
        {(Object.keys(PROJECTS) as ProjectId[]).map((id) => {
          const ok = !projectProblem({ ...game, money: Infinity }, p, id, 'cash')
          return (
            <option key={id} value={id}>
              {PROJECTS[id].name}
              {ok ? '' : ` (${projectProblem({ ...game, money: Infinity }, p, id, 'cash')!.toLowerCase()})`}
            </option>
          )
        })}
      </select>
      <p className="muted small">
        {def.description} Takes about {def.years} year{def.years > 1 ? 's' : ''}.
        {fits && phasesFit(p, project) > 1
          ? ` Uses ${def.minAcres} of the ${p.acres} acres, so ${phasesFit(p, project)} fit here. The rest stays land, so you can start more buildings now or later, each on its own schedule.`
          : ''}
        {hasBusiness(game, 'construction') ? ' Your construction company saves you 15%.' : ''}
      </p>
      {fits && (
        <>
          <p className="small">
            Costs <strong>{fmtMoney(cost)}</strong> · worth about <strong>{fmtMoney(done.value)}</strong> when done
            {done.kind !== 'home' && <> · rent {perMonth(askingRent(done) * done.units)} when full</>}
          </p>
          <PlanNumbers game={game} p={p} project={project} />
          <div className="finance-options">
            {options.map((o) => {
              const why = problem(o.f)
              return (
                <div key={o.f} className="finance-row">
                  <Btn {...props} action={{ type: 'develop', propertyId: p.id, project, financing: o.f }} disabled={!!why} primary={o.f === 'loan'}>
                    {o.label}
                  </Btn>
                  <span className="muted small">{why ?? o.hint}</span>
                </div>
              )
            })}
          </div>
          {def.kind !== 'home' && !p.preLeased && (
            <div className="finance-row">
              <Btn {...props} action={{ type: 'pre_lease', propertyId: p.id, project }} disabled={game.money < preLeaseCost(p, project, game.market.index)}>
                Pre-lease ({fmtMoney(preLeaseCost(p, project, game.market.index))})
              </Btn>
              <span className="muted small">Sign tenants first: the bank lends 90% and units fill on day one.</span>
            </div>
          )}
          {p.preLeased && <p className="status">Pre-leased: tenants are signed and waiting.</p>}
          <p className="muted small">Investor reputation: {investorRep(game)}/100</p>
        </>
      )}
    </div>
  )
}

const GROUP_ORDER = [
  'Main home',
  'Vacation homes',
  'Skyscrapers',
  'Luxury apartment towers',
  'Apartment complexes',
  'Townhome rows',
  'Duplexes',
  'Shopping centers',
  'Strip malls',
  'Office buildings',
  'Houses and condos',
  'Land',
]
const PLURAL: Record<string, string> = {
  'Apartment Complex': 'Apartment complexes',
  'Townhome Row': 'Townhome rows',
  Duplex: 'Duplexes',
  'Shopping Center': 'Shopping centers',
  'Strip Mall': 'Strip malls',
  'Office Building': 'Office buildings',
  'Luxury Apartment Tower': 'Luxury apartment towers',
}

/** Which group a property shows under. Buildings under construction go with what they will become. */
function groupOf(game: Props['game'], p: Property): string {
  if (game.home.kind === 'owned' && game.home.propertyId === p.id) return 'Main home'
  if (p.vacation && p.use === 'vacant') return 'Vacation homes'
  if (p.sky) return 'Skyscrapers'
  const name = p.build ? PROJECTS[p.build.project].name : p.kind === 'land' ? 'Land' : p.label
  if (name === 'Land') return 'Land'
  if (name && PLURAL[name]) return PLURAL[name]
  return 'Houses and condos'
}

/** Your properties, grouped by type, with each group's totals. Phases of one site sit together. */
function MyProperties(props: Props & { list: Property[] }) {
  const { game, list } = props
  const groups = new Map<string, Property[]>()
  for (const p of [...list].sort((a, b) => a.address.localeCompare(b.address, undefined, { numeric: true }))) {
    const g = groupOf(game, p)
    groups.set(g, [...(groups.get(g) ?? []), p])
  }
  const names = [...groups.keys()].sort((a, b) => GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b))
  const unshielded = game.properties.filter((p) => !llcProblem({ ...game, money: Infinity }, p))
  const shieldCost = unshielded.reduce((sum, p) => sum + llcCost(p), 0)
  return (
    <div className="re-groups">
      {unshielded.length > 1 && (
        <div className="finance-row">
          <Btn {...props} action={{ type: 'llc_form_all' }} disabled={game.money < shieldCost}>
            Put all {unshielded.length} in their own LLCs ({fmtMoney(shieldCost)})
          </Btn>
          <span className="muted small">Developers hold every building in its own LLC, so one lawsuit can&apos;t reach the rest. {fmtMoney(LLC_YEARLY)} a year each.</span>
        </div>
      )}
      <LlcList game={game} />
      {names.map((name) => {
        const items = groups.get(name)!
        const worth = items.reduce((sum, p) => sum + p.value * myShare(p), 0)
        const rent = items.filter((p) => p.use === 'rental').reduce((sum, p) => sum + askingRent(p) * p.units * myShare(p), 0)
        const units = items.reduce((sum, p) => sum + (p.kind === 'land' ? 0 : p.units), 0)
        const acres = items.reduce((sum, p) => sum + p.acres, 0)
        const building = items.filter((p) => p.build).length
        return (
          <details key={name} className="re-group" open>
            <summary>
              <strong>{name}</strong>{' '}
              <span className="muted small">
                · {items.length} · your share worth {fmtMoney(worth)}
                {name === 'Land' ? ` · ${Math.round(acres * 100) / 100} acres` : units > 1 ? ` · ${units.toLocaleString('en-US')} units` : ''}
                {rent > 0 ? ` · rent up to ${perMonth(rent)}` : ''}
                {building ? ` · ${building} under construction` : ''}
              </span>
            </summary>
            <ul className="re-grid">
              {items.map((p) => (
                <OwnedCard key={p.id} {...props} p={p} />
              ))}
            </ul>
          </details>
        )
      })}
    </div>
  )
}

/** Where you work from: lease space, or use a building you own. */
function OfficeSpace(props: Props) {
  const { game } = props
  const w = workplace(game)
  const city = cityOf(game)
  const [location, setLocation] = useState<LocationId>('downtown')
  const [grade, setGrade] = useState<OfficeGrade>('class_a')
  const [sqft, setSqft] = useState(OFFICE_SIZES[1].sqft)
  const [term, setTerm] = useState<number>(5)
  const [where, setWhere] = useState(city.id)
  const places = (Object.keys(LOCATIONS) as LocationId[]).filter((l) => l !== 'countryside')
  const grades = (Object.keys(OFFICE_GRADES) as OfficeGrade[]).filter((g) => OFFICE_GRADES[g].places.includes(location))
  const g = grades.includes(grade) ? grade : grades[0]
  const q = leaseQuote(game, location, g, sqft, term, where)
  const why = leaseProblem(game, location, g, sqft, term, where)
  const qx = leaseQuote(game, location, g, sqft, term, where, true)
  const whyx = leaseProblem(game, location, g, sqft, term, where, true)
  const others = branchOffices(game)
  const perks = branchPerks(game)
  const buildings = game.properties.filter((p) => p.kind === 'office' && !p.build)
  return (
    <div className="office-space">
      <div className="re-card owned">
        <h4>Your office: {w.name}</h4>
        {w.lease && (
          <>
            <p className="muted small">
              {w.lease.address} · {CITIES[w.lease.city]?.label ?? city.label}
              {w.lease.city !== city.id ? ' (not where you live, so you fly in for work)' : ''}
            </p>
            <table className="metric-table small">
              <tbody>
                <tr>
                  <td>Space</td>
                  <td>{w.lease.sqft.toLocaleString('en-US')} sq ft</td>
                </tr>
                <tr>
                  <td>Rent</td>
                  <td>
                    ${w.lease.rentPerSqft.toFixed(2)}/sq ft · {fmtMoney(w.rent)}/yr ({perMonth(w.rent)})
                  </td>
                </tr>
                <tr>
                  <td>Lease</td>
                  <td>
                    {w.lease.yearsLeft} of {w.lease.term} years left, then it renews at the going rate
                  </td>
                </tr>
                <tr>
                  <td>Leaving early</td>
                  <td>{fmtMoney(breakFee(w.lease))} (half the rent left)</td>
                </tr>
              </tbody>
            </table>
          </>
        )}
        {w.property && (
          <p className="muted small">
            {w.sqft.toLocaleString('en-US')} sq ft at {w.property.address}. No rent to pay, but those suites earn nothing: about {perMonth(askingRent(w.property) * w.property.selfUse!)} of rent given
            up.
          </p>
        )}
        <p className="small">
          Takes {w.relief} points of strain off running your companies · prestige {w.prestige}/10
        </p>
        {w.kind !== 'none' && (
          <div className="button-wrap">
            <Btn {...props} action={{ type: 'set_office', office: null }} disabled={game.money < leavingCost(game)}>
              Leave this office{leavingCost(game) ? ` (${fmtMoney(leavingCost(game))})` : ''}
            </Btn>
          </div>
        )}
      </div>

      <h4>Your other offices</h4>
      {!others.length ? (
        <p className="muted small">None yet. Lease space in another city below and open it as another office. Each one adds a little strain relief and prestige, and you pay its rent.</p>
      ) : (
        <>
          <p className="muted small">
            {others.length} other office{others.length === 1 ? '' : 's'} · {fmtMoney(perks.rent)}/yr in rent · +{perks.relief} strain relief · +{perks.prestige} prestige
          </p>
          <ul className="re-grid">
            {[...others]
              .sort((a, b) => (CITIES[a.city]?.label ?? '').localeCompare(CITIES[b.city]?.label ?? ''))
              .map((l) => (
                <li key={l.address} className="re-card owned">
                  <h4>{CITIES[l.city]?.label ?? 'Office'}</h4>
                  <p className="muted small">
                    {OFFICE_GRADES[l.grade].name} · {l.sqft.toLocaleString('en-US')} sq ft · {LOCATIONS[l.location].name.toLowerCase()} · {l.address}
                  </p>
                  <p className="small">
                    {fmtMoney(leaseRent(l))}/yr ({perMonth(leaseRent(l))}) · {l.yearsLeft} of {l.term} years left
                  </p>
                  <div className="button-wrap">
                    <Btn {...props} action={{ type: 'office_main', address: l.address }}>
                      Make main office
                    </Btn>
                    <Btn {...props} action={{ type: 'office_close', address: l.address }} disabled={game.money < breakFee(l)}>
                      Close it{breakFee(l) ? ` (${fmtMoney(breakFee(l))})` : ''}
                    </Btn>
                  </div>
                </li>
              ))}
          </ul>
        </>
      )}

      <h4>Lease office space in {CITIES[where]?.name ?? city.name}</h4>
      <div className="button-wrap">
        <span className="small">City</span>
        <CityPicker value={where} onChange={setWhere} />
        {where !== city.id && (
          <button className="btn small ghost" onClick={() => setWhere(city.id)}>
            Back to {city.name}
          </button>
        )}
      </div>
      <div className="button-wrap">
        <select className="select small" value={location} onChange={(e) => setLocation(e.target.value as LocationId)}>
          {places.map((l) => (
            <option key={l} value={l}>
              {LOCATIONS[l].name}
            </option>
          ))}
        </select>
        <select className="select small" value={g} onChange={(e) => setGrade(e.target.value as OfficeGrade)}>
          {grades.map((x) => (
            <option key={x} value={x}>
              {OFFICE_GRADES[x].name}
            </option>
          ))}
        </select>
        <select className="select small" value={sqft} onChange={(e) => setSqft(Number(e.target.value))}>
          {OFFICE_SIZES.map((o) => (
            <option key={o.sqft} value={o.sqft}>
              {o.name} ({o.sqft.toLocaleString('en-US')} sq ft)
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
      <p className="muted small">{OFFICE_GRADES[g].blurb}</p>
      <table className="metric-table small office-quote">
        <tbody>
          <tr>
            <td>Rent per sq ft</td>
            <td>${q.perSqft.toFixed(2)}/yr</td>
          </tr>
          <tr>
            <td>Rent</td>
            <td>
              {fmtMoney(q.rent)}/yr ({perMonth(q.rent)})
            </td>
          </tr>
          <tr>
            <td>Build-out, after the landlord&apos;s allowance</td>
            <td>{fmtMoney(q.moveIn)}</td>
          </tr>
          {q.leaving > 0 && (
            <tr>
              <td>Breaking your current lease</td>
              <td>{fmtMoney(q.leaving)}</td>
            </tr>
          )}
          <tr>
            <td>Strain relief / prestige</td>
            <td>
              {q.relief} / {q.prestige} of 10
            </td>
          </tr>
        </tbody>
      </table>
      <p className="muted small">Longer leases cost less a foot and the landlord pays more of the build-out, but leaving early costs half the rent still owed.</p>
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'office_lease', location, grade: g, sqft, term, cityId: where }} disabled={!!why} primary>
          Sign as main office ({fmtMoney(q.total)} now)
        </Btn>
        {why && <span className="muted small">{why}</span>}
      </div>
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'office_lease', location, grade: g, sqft, term, cityId: where, extra: true }} disabled={!!whyx}>
          Open as another office ({fmtMoney(qx.total)} now)
        </Btn>
        {whyx && <span className="muted small">{whyx}</span>}
      </div>

      <h4>Use a building you own</h4>
      {!buildings.length && <p className="muted small">You don&apos;t own an office building. Build one on commercial land, then move in here.</p>}
      <ul className="re-grid">
        {buildings.map((p) => (
          <OwnOfficeCard key={p.id} {...props} p={p} />
        ))}
      </ul>
    </div>
  )
}

/** Every LLC you hold property through, in one place. */
function LlcList({ game }: { game: GameState }) {
  const held = game.properties.filter((p) => p.llc).sort((a, b) => a.llc!.name.localeCompare(b.llc!.name))
  const open = game.properties.filter((p) => !p.llc && !(game.home.kind === 'owned' && game.home.propertyId === p.id))
  return (
    <details className="re-group">
      <summary>
        <strong>Your LLCs</strong>{' '}
        <span className="muted small">
          · {held.length} LLC{held.length === 1 ? '' : 's'} · {fmtMoney(held.length * LLC_YEARLY)}/yr in fees
          {open.length ? ` · ${open.length} propert${open.length === 1 ? 'y' : 'ies'} still in your own name` : ''}
        </span>
      </summary>
      {held.length ? (
        <table className="metric-table small">
          <thead>
            <tr>
              <th>LLC</th>
              <th>Holds</th>
              <th>Worth</th>
              <th>Outside investors</th>
            </tr>
          </thead>
          <tbody>
            {held.map((p) => (
              <tr key={p.id}>
                <td>{p.llc!.name}</td>
                <td>
                  {propertyTitle(p)}, {p.address}
                  {p.city && CITIES[p.city] ? `, ${CITIES[p.city].label}` : ''}
                </td>
                <td>{fmtMoney(p.value)}</td>
                <td>{p.partner ? `${p.partner.name}, ${Math.round(p.partner.share * 100)}%` : 'None'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted small">None yet. Each rental's card below has a "Put it in its own LLC" button, so a lawsuit over one building can&apos;t reach your other money.</p>
      )}
    </details>
  )
}

/** Who holds the property, and selling stakes in its LLC. */
function LlcBlock(props: Props & { p: Property }) {
  const { game, p } = props
  const [share, setShare] = useState(0.25)
  if (!p.llc) {
    const why = llcProblem(game, p)
    return (
      <div className="finance-row">
        <Btn {...props} action={{ type: 'llc_form', propertyId: p.id }} disabled={!!why}>
          Put it in its own LLC ({fmtMoney(llcCost(p))})
        </Btn>
        <span className="muted small">In your name: a lawsuit past the {fmtMoney(INSURANCE_LIMIT)} insurance comes out of your own money.</span>
      </div>
    )
  }
  const room = Math.round((MAX_OUTSIDE - (p.partner?.share ?? 0)) * 100) / 100
  const options = [0.1, 0.25, 0.49].map((x) => Math.min(x, room)).filter((x, i, a) => x > 0.001 && a.indexOf(x) === i)
  const pick = options.includes(share) ? share : options[0]
  const why = pick ? stakeProblem(p, pick) : 'Investors already own the most they can'
  return (
    <>
      <p className="muted small">
        Held by <strong>{p.llc.name}</strong> <Rename {...props} kind="llc" id={p.id} current={p.llc.name} idea="realty" /> since age {p.llc.formed} · {fmtMoney(LLC_YEARLY)}/yr in fees · lawsuits can reach only this property, and selling the LLC saves 1% in transfer costs.
      </p>
      {!p.build && p.partner?.kind !== 'joint_venture' && (
        <div className="button-wrap">
          {options.length > 0 && (
            <select className="select small" value={pick} onChange={(e) => setShare(Number(e.target.value))}>
              {options.map((x) => (
                <option key={x} value={x}>
                  {Math.round(x * 100)}% stake
                </option>
              ))}
            </select>
          )}
          <Btn
            {...props}
            action={{ type: 'llc_sell_stake', propertyId: p.id, share: pick ?? 0 }}
            disabled={!!why}
            title="An investor buys part of the LLC: you get cash now, they get their share of rent and of any sale"
          >
            {pick ? `Sell ${Math.round(pick * 100)}% to an investor (${fmtMoney(stakePrice(p, pick))})` : 'Sell a stake'}
          </Btn>
        </div>
      )}
    </>
  )
}

function OwnOfficeCard(props: Props & { p: Property }) {
  const { game, p } = props
  const [suites, setSuites] = useState(p.selfUse ?? 1)
  const why = ownOfficeProblem(game, p, suites)
  const steps = [...new Set([1, 2, Math.ceil(p.units / 4), Math.ceil(p.units / 2), p.units])].filter((n) => n >= 1 && n <= p.units).sort((a, b) => a - b)
  return (
    <li className={`re-card${p.selfUse ? ' owned' : ''}`}>
      <CardHead p={p} />
      <p className="muted small">
        {p.units} suites of {suiteSqft(p).toLocaleString('en-US')} sq ft · each rents for about {perMonth(askingRent(p))}
      </p>
      <div className="button-wrap">
        <select className="select small" value={suites} onChange={(e) => setSuites(Number(e.target.value))}>
          {steps.map((n) => (
            <option key={n} value={n}>
              {n === p.units ? `The whole building (${n} suites)` : `${n} suite${n === 1 ? '' : 's'}`}
            </option>
          ))}
        </select>
        <Btn {...props} action={{ type: 'office_own', propertyId: p.id, suites }} disabled={!!why} primary>
          {p.selfUse ? 'Change space' : 'Move in'}
        </Btn>
      </div>
      <span className="muted small">{why === 'Already there' ? 'You work here.' : (why ?? `Gives up about ${perMonth(askingRent(p) * suites)} of rent.`)}</span>
    </li>
  )
}

export function RealEstate(props: Props) {
  const { game, onClose } = props
  const [view, setView] = useState<View>(game.character.age < 18 ? (game.properties.length ? 'mine' : 'sale') : (props.start ?? (game.properties.length ? 'mine' : 'sale')))
  const [where, setWhere] = useState<LocationId | 'all'>('all')
  const [sort, setSort] = useState<'low' | 'high'>('low')
  const home = cityOf(game).id
  const [market, setMarket] = useState(home)
  const browsing = market !== home
  const source = browsing ? (game.market.away?.city === market ? game.market.away.listings : []) : game.market.listings
  const pickMarket = (id: string) => {
    setMarket(id)
    if (id !== home) props.run({ type: 'browse_city', cityId: id })
    if (id !== home && view === 'rent') setView('sale')
  }
  const listings = source.filter((l) => l.type === view && (where === 'all' || l.property.location === where)).sort((a, b) => (sort === 'low' ? a.price - b.price : b.price - a.price))
  const mine = game.properties.filter((p) => where === 'all' || p.location === where)
  const change = game.market.change

  return (
    <div className="overlay" onClick={onClose}>
      <div className="panel dialog real-estate" onClick={(e) => e.stopPropagation()}>
        <div className="re-top">
          <div>
            <h2>Real Estate</h2>
            <p className="muted small">
              {cityOf(game).label} · Housing market {change >= 0 ? 'up' : 'down'} {Math.abs(Math.round(change * 1000) / 10)}% last year · Cash {fmtMoney(game.money)}
            </p>
          </div>
          <button className="btn small ghost" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="re-controls">
          <nav className="tabs">
            {(
              [
                ['mine', `My properties (${game.properties.length})`],
                ['sale', 'Homes for sale'],
                ['rent', 'Rentals'],
                ['land', 'Land'],
                ['office', 'Office space'],
                ['markets', game.market.deals?.length ? `Best markets (${game.market.deals.length} deals)` : 'Best markets'],
              ] as [View, string][]
            )
              // Kids can look at homes; renting, land, offices and advisors wait until 18.
              .filter(([id]) => game.character.age >= 18 || id === 'mine' || id === 'sale')
              .map(([id, label]) => (
                <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}>
                  {label}
                </button>
              ))}
          </nav>
          <span className="row-buttons" style={view === 'office' || view === 'markets' ? { visibility: 'hidden' } : undefined}>
            <select className="select small" value={where} onChange={(e) => setWhere(e.target.value as LocationId | 'all')}>
              <option value="all">All locations</option>
              {(Object.keys(LOCATIONS) as LocationId[]).map((id) => (
                <option key={id} value={id}>
                  {LOCATIONS[id].name}
                </option>
              ))}
            </select>
            {view !== 'mine' && (
              <select className="select small" value={sort} onChange={(e) => setSort(e.target.value as 'low' | 'high')}>
                <option value="low">Price: low to high</option>
                <option value="high">Price: high to low</option>
              </select>
            )}
          </span>
        </div>
        {view !== 'mine' && view !== 'office' && view !== 'markets' && (
          <div className="button-wrap">
            <span className="small">Market in</span>
            <CityPicker value={market} onChange={pickMarket} />
            {browsing && (
              <button className="btn small ghost" onClick={() => setMarket(home)}>
                Back to {cityOf(game).name}
              </button>
            )}
          </div>
        )}
        {browsing && view === 'rent' && <p className="muted small">You can only rent a place to live in the city you live in.</p>}
        {browsing && (view === 'sale' || view === 'land') && (
          <p className="muted small">Buying in {CITIES[market].label} gives you an investment or a second home to rent out. To live there, move there.</p>
        )}
        {where !== 'all' && <p className="muted small">{LOCATIONS[where].blurb}</p>}
        {game.character.age < 18 && <p className="muted">You can look, but you need to be 18 to buy or rent.</p>}
        {view === 'land' && game.character.age >= 18 && <RequestLand {...props} city={market} />}
        {view === 'markets' ? (
          <BestMarkets
            {...props}
            onBrowse={(id) => {
              if (id === home) setMarket(home)
              else pickMarket(id)
              setView('sale')
            }}
          />
        ) : view === 'office' ? (
          <OfficeSpace {...props} />
        ) : view === 'mine' ? (
          <MyProperties {...props} list={mine} />
        ) : (
          <ul className="re-grid">
            {listings.map((l) => (
              <ListingCard key={l.id} {...props} l={l} />
            ))}
          </ul>
        )}
        {view === 'mine' && !mine.length && <p className="muted">You don't own any property yet. New listings appear every year.</p>}
        {view !== 'mine' && view !== 'office' && view !== 'markets' && !listings.length && <p className="muted">Nothing listed here right now. Check back next year.</p>}
      </div>
    </div>
  )
}

type MarketSort = 'total' | 'houseCap' | 'aptCap' | 'growth'

/** Your real estate advisor's ranking of cities for rentals, and the deals they bring you. */
function BestMarkets(props: Props & { onBrowse: (cityId: string) => void }) {
  const { game, onBrowse } = props
  const [scope, setScope] = useState<'us' | 'world'>('us')
  const [sort, setSort] = useState<MarketSort>('total')
  const [all, setAll] = useState(false)
  const pro = game.pros.broker
  const year = game.character.birthYear + game.character.age
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const report = useMemo(() => marketReport(game, scope), [scope, year, pro?.tier, pro?.name, game.market.index])
  if (!pro) {
    return (
      <div className="re-card owned">
        <h4>Hire a real estate advisor</h4>
        <p className="small">
          Cities differ a lot for rentals. Cheaper cities in the Midwest and South rent for much more against the price, while pricey coastal cities earn little in rent but climb faster. Property
          taxes swing by state, a few cities control rents, and shrinking cities struggle to fill units. An advisor ranks every city for you.
        </p>
        <div className="button-wrap">
          {(['standard', 'elite'] as const).map((tier) => (
            <Btn
              key={tier}
              {...props}
              action={{ type: 'hire_pro', role: 'broker', tier }}
              disabled={game.character.age < 18 || game.money < PROS.broker.tiers[tier].fee}
              title={game.money < PROS.broker.tiers[tier].fee ? 'You need a year of their fee in the bank.' : undefined}
              primary={tier === 'standard'}
            >
              {PROS.broker.tiers[tier].label} ({fmtMoney(PROS.broker.tiers[tier].fee)}/yr)
            </Btn>
          ))}
        </div>
        <p className="muted small">
          {PROS.broker.tiers.standard.label}: {PROS.broker.tiers.standard.perk}
          <br />
          {PROS.broker.tiers.elite.label}: {PROS.broker.tiers.elite.perk}
        </p>
      </div>
    )
  }
  const rows = [...report].sort((a, b) => b[sort] - a[sort])
  const shown = all ? rows : rows.slice(0, 25)
  const here = cityOf(game).id
  const deals = game.market.deals ?? []
  return (
    <div className="best-markets">
      <p className="small">
        <strong>{pro.name}</strong>, your {PROS.broker.tiers[pro.tier].label.toLowerCase()}:{' '}
        {pro.tier === 'elite' ? 'these numbers are close to the truth.' : 'these are rough reads and can be off by a point or so either way.'} The numbers are net of empty units, the manager, property
        tax and upkeep, before any loan. Growth is on top of the national housing market.
      </p>
      {deals.length > 0 && (
        <>
          <h4>Off-market deals this year</h4>
          <ul className="re-grid">
            {deals.map((l) => (
              <ListingCard key={l.id} {...props} l={l} />
            ))}
          </ul>
        </>
      )}
      <div className="button-wrap">
        <select className="select small" value={scope} onChange={(e) => setScope(e.target.value as 'us' | 'world')}>
          <option value="us">United States</option>
          <option value="world">Other countries</option>
        </select>
        <select className="select small" value={sort} onChange={(e) => setSort(e.target.value as MarketSort)}>
          <option value="total">Best expected return</option>
          <option value="houseCap">Best rental house yield</option>
          <option value="aptCap">Best apartment complex yield</option>
          <option value="growth">Fastest growth</option>
        </select>
      </div>
      <div className="table-scroll">
        <table className="metric-table small markets-table">
          <thead>
            <tr>
              <th>City</th>
              <th>Rental house</th>
              <th>House yield</th>
              <th>Apartments yield</th>
              <th>Growth</th>
              <th>Expected return</th>
              <th>Why</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.city} className={r.city === here ? 'highlight' : undefined}>
                <td>
                  {CITIES[r.city].label}
                  {r.city === here ? ' (you)' : ''}
                </td>
                <td>
                  {fmtMoney(r.housePrice)} · {fmtMoney(r.houseRent)}/mo
                </td>
                <td>{pct(r.houseCap)}</td>
                <td>{pct(r.aptCap)}</td>
                <td>{pct(r.growth)}</td>
                <td>
                  <strong>{pct(r.total)}</strong>
                </td>
                <td className="muted">{[...r.notes, `tax ${pct(r.propertyTax)}`, `${Math.round(r.fill * 100)}% full`].join(' · ')}</td>
                <td>
                  <button className="btn small ghost" onClick={() => onBrowse(r.city)}>
                    Listings
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 25 && (
        <button className="btn small ghost" onClick={() => setAll(!all)}>
          {all ? 'Show the top 25' : `Show all ${rows.length}`}
        </button>
      )}
    </div>
  )
}

/** Ask a broker for a parcel of the size you want, instead of waiting for listings. */
function RequestLand(props: Props & { city: string }) {
  const { game, city } = props
  const areas = [...new Set(neighborhoods(city))]
  const [area, setArea] = useState<LocationId>(areas.includes('countryside') ? 'countryside' : areas[0])
  const [acres, setAcres] = useState(10)
  const [zoning, setZoning] = useState<Zoning>('residential')
  const where = areas.includes(area) ? area : areas[0]
  const limit = landLimit(city, where)
  const q = landQuote(game, city, where, acres, zoning)
  const used = usedThisYear(game, { type: 'request_land', cityId: city, location: where, acres, zoning })
  return (
    <details className="re-group request-land">
      <summary>
        <strong>Request land</strong> <span className="muted small">· have a broker buy out owners and put together the acres you want</span>
      </summary>
      <div className="button-wrap">
        <select className="select small" value={where} onChange={(e) => setArea(e.target.value as LocationId)}>
          {areas.map((a) => (
            <option key={a} value={a}>
              {LOCATIONS[a].name} (up to {landLimit(city, a).toLocaleString('en-US')} acre{landLimit(city, a) === 1 ? '' : 's'})
            </option>
          ))}
        </select>
        <input className="name-input small" type="number" min={0.25} max={limit} step={0.25} value={acres} onChange={(e) => setAcres(Number(e.target.value))} style={{ width: 110 }} />
        <span className="small">acres</span>
        <select className="select small" value={zoning} onChange={(e) => setZoning(e.target.value as Zoning)}>
          <option value="residential">Residential</option>
          <option value="commercial">Commercial</option>
        </select>
      </div>
      <p className="small">
        Going rate {fmtMoney(q.perAcre)} an acre · assembly premium {Math.round(q.premium * 100)}% · broker {Math.round(LAND_BROKER_FEE * 100)}% · <strong>about {fmtMoney(q.total)}</strong>
        {q.holdoutRisk > 0 && <span className="muted"> · some owners may hold out, so you could get up to {Math.round(q.holdoutRisk * 100)}% less (and pay less)</span>}
      </p>
      <p className="muted small">
        The more acres you want, the more neighbors you have to buy out, and the more each one asks. Dense, pricey cities have little open land: New York allows about an acre downtown, while rural
        counties allow thousands. Small requests ({CITY_SURPLUS.maxAcres} acres or less) sometimes land city surplus land at the going rate. One request a year.
      </p>
      <Btn {...props} action={{ type: 'request_land', cityId: city, location: where, acres, zoning }} disabled={!!q.problem || used} primary>
        Buy {acres.toLocaleString('en-US')} acre{acres === 1 ? '' : 's'}
      </Btn>
      {q.problem && <span className="negative small"> {q.problem}</span>}
      {used && !q.problem && <span className="muted small"> You already made a land request this year.</span>}
    </details>
  )
}

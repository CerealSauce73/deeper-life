import { useState } from 'react'
import {
  SKY_MIXES,
  SKY_TIERS,
  USE_NAMES,
  SKY_ASKS,
  equityNeeded,
  floorRent,
  floorSqft,
  freeFloors,
  groundbreakProblem,
  haggleOdds,
  haggleProblem,
  hqDraw,
  pledgeProblem,
  needsPrelease,
  preleased,
  proposeProblem,
  skyNumbers,
  skyPlan,
  skyProblem,
  skyRushCost,
  type AnchorOffer,
  type SkyAsk,
  type SkyFinancing,
  type SkyMix,
  type SkyTier,
  type SkyUse,
} from '../game/skyscraper'
import type { Action } from '../game/engine'
import { hqNeed } from '../game/hq'
import { suitesFor, usesOf } from '../game/tenancy'
import type { Business, GameState, Property } from '../game/types'
import { fmtMoney } from '../game/util'
import { compact, pct } from './format'
import { Btn } from './ui'

type Props = {
  game: GameState
  run: (a: Action) => void
  locked: boolean
  p: Property
}

const TIERS = Object.keys(SKY_TIERS) as SkyTier[]
const MIXES = Object.keys(SKY_MIXES) as SkyMix[]

/** Planning a tower on downtown land in a big city. */
export function SkyPlanner(props: Props) {
  const { game, p } = props
  const allowed = TIERS.filter((t) => !skyProblem(game, p, t))
  const [tier, setTier] = useState<SkyTier>(allowed[allowed.length - 1] ?? 'high_rise')
  const [mix, setMix] = useState<SkyMix>('office')
  const [penthouse, setPenthouse] = useState(1)
  const [ownName, setOwnName] = useState(true)
  const [forBiz, setForBiz] = useState('')
  const [asOffice, setAsOffice] = useState(false)
  const companies = game.businesses.filter((b) => b.ceo)
  const forBusiness = mix !== 'residential' && mix !== 'condo' && companies.some((b) => b.id === forBiz) ? forBiz : undefined
  const [plaza, setPlaza] = useState(true)
  if (!allowed.length) return null
  const t = allowed.includes(tier) ? tier : allowed[0]
  const plan = skyPlan(game, p, t, mix, penthouse, plaza)
  const why = proposeProblem(game, p, t, plaza)
  const lines = (Object.entries(plan.lines) as [SkyUse, { gross: number; noi: number; value: number }][]).filter(([, l]) => l.gross > 0)
  return (
    <details className="sky-planner">
      <summary>
        <strong>Plan a skyscraper</strong> <span className="muted small">· downtown land in a big city can take a tower</span>
      </summary>
      <div className="button-wrap">
        <select className="select small" value={t} onChange={(e) => setTier(e.target.value as SkyTier)}>
          {allowed.map((x) => (
            <option key={x} value={x}>
              {SKY_TIERS[x].name}, {SKY_TIERS[x].floors} floors
            </option>
          ))}
        </select>
        <select className="select small" value={mix} onChange={(e) => setMix(e.target.value as SkyMix)}>
          {MIXES.map((x) => (
            <option key={x} value={x}>
              {SKY_MIXES[x].name}
            </option>
          ))}
        </select>
        <select className="select small" value={penthouse} onChange={(e) => setPenthouse(Number(e.target.value))}>
          <option value={0}>No penthouse for you</option>
          <option value={1}>Your penthouse: the top floor</option>
          <option value={2}>Your penthouse: the top 2 floors</option>
        </select>
        <select
          className="select small"
          value={forBusiness ? `biz:${forBusiness}` : ownName ? 'own' : 'other'}
          onChange={(e) => {
            const v = e.target.value
            setForBiz(v.startsWith('biz:') ? v.slice(4) : '')
            setOwnName(v === 'own')
          }}
        >
          <option value="own">Name it {game.character.lastName} Tower</option>
          <option value="other">Give it a landmark name</option>
          {mix !== 'residential' &&
            mix !== 'condo' &&
            companies.map((b) => (
              <option key={b.id} value={`biz:${b.id}`}>
                {b.name} Tower: built for the company
              </option>
            ))}
        </select>
        {forBusiness && (
          <select className="select small" value={asOffice ? 'office' : 'hq'} onChange={(e) => setAsOffice(e.target.value === 'office')}>
            <option value="hq">As its new head office</option>
            <option value="office">As a second office (head office stays put)</option>
          </select>
        )}
        <label className="small sky-check">
          <input type="checkbox" checked={plaza} onChange={(e) => setPlaza(e.target.checked)} /> Public plaza (+2% cost, better odds of approval)
        </label>
      </div>
      <p className="muted small">
        {SKY_MIXES[mix].blurb} {SKY_TIERS[t].sqft.toLocaleString('en-US')} sq ft over {SKY_TIERS[t].floors} floors, about {SKY_TIERS[t].years} years to build after approval.
        {plan.air.acres > 0 && ` This lot is ${plan.air.acres} acres short, so you'd buy air rights from the neighbors.`}
      </p>
      <div className="sky-scroll">
        <table className="metric-table small sky-table">
          <thead>
            <tr>
              <th>Once it's leased</th>
              <th>Rent a year</th>
              <th>After costs</th>
              <th>Worth</th>
            </tr>
          </thead>
          <tbody>
            {lines.map(([use, l]) => (
              <tr key={use}>
                <td>{USE_NAMES[use]}</td>
                <td>{compact(l.gross)}</td>
                <td>{compact(l.noi)}</td>
                <td>{compact(l.value)}</td>
              </tr>
            ))}
            {plan.condoSales > 0 && (
              <tr>
                <td>Condo sales (over a few years)</td>
                <td colSpan={2}>${plan.rents.condo.toLocaleString('en-US')}/sq ft</td>
                <td>{compact(plan.condoSales)}</td>
              </tr>
            )}
            {plan.penthouseValue > 0 && (
              <tr>
                <td>Your penthouse</td>
                <td colSpan={2}>yours to live in or sell</td>
                <td>{compact(plan.penthouseValue)}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="sky-scroll">
        <table className="metric-table small sky-table">
          <tbody>
            <tr>
              <td>Construction</td>
              <td>{compact(plan.cost)}</td>
            </tr>
            <tr>
              <td>Application{plaza ? ' and plaza' : ''}</td>
              <td>{compact(plan.fees)}</td>
            </tr>
            {plan.air.cost > 0 && (
              <tr>
                <td>Air rights ({plan.air.acres} acres)</td>
                <td>{compact(plan.air.cost)}</td>
              </tr>
            )}
            <tr>
              <td>Yield on cost</td>
              <td>{pct(plan.yieldOnCost, 1)}</td>
            </tr>
            <tr>
              <td>
                <strong>Expected profit</strong>
              </td>
              <td>
                <strong className={plan.profit >= 0 ? 'positive' : 'negative'}>
                  {plan.profit >= 0 ? '+' : '−'}
                  {compact(Math.abs(plan.profit))}
                </strong>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="muted small">
        {plan.profit < 0 ? "At today's rents this tower doesn't pencil out: it would be worth less than it costs. " : ''}
        You pay the application now. Construction money comes when you break ground, after the city approves.
      </p>
      <div className="button-wrap">
        <Btn
          {...props}
          action={{
            type: 'sky_propose',
            propertyId: p.id,
            tier: t,
            mix,
            penthouse,
            ownName,
            plaza,
            forBusiness,
            asOffice: forBusiness && asOffice ? true : undefined,
          }}
          disabled={!!why}
          primary
        >
          File plans with the city ({fmtMoney(plan.fees + plan.air.cost)})
        </Btn>
        {why && <span className="muted small">{why}</span>}
      </div>
    </details>
  )
}

const STAGE: Record<string, string> = {
  approval: 'Waiting on the zoning board',
  denied: 'Turned down by the zoning board',
  approved: 'Approved, ready to break ground',
  construction: 'Under construction',
  open: 'Open',
}

/** A tower in progress, or open and earning. */
export function SkyPanel(props: Props) {
  const { game, p } = props
  const k = p.sky!
  const [financing, setFinancing] = useState<SkyFinancing>('loan')
  const y = skyNumbers(game, p)
  const fs = floorSqft(k)
  const why = groundbreakProblem(game, p, financing)
  const office = k.uses.office ?? 0
  const lines = (Object.entries(y.lines) as [SkyUse, { gross: number; noi: number }][]).filter(([, l]) => l.gross > 0)
  return (
    <div className="sky-panel">
      <h5>
        {k.name} · {SKY_TIERS[k.tier].name}, {k.floors} floors · {SKY_MIXES[k.mix].name}
      </h5>
      <p className="small">
        <strong>{STAGE[k.stage]}</strong>
        {k.stage === 'approval' && ` · year ${k.years + 1}`}
        {k.stage === 'construction' && ` · about ${k.years} year${k.years === 1 ? '' : 's'} left · budget ${compact(k.cost)}`}
        {k.penthouse > 0 && k.stage !== 'open' && ` · your penthouse on the top ${k.penthouse === 1 ? 'floor' : `${k.penthouse} floors`}`}
      </p>
      <p className="muted small">
        Floors: {(Object.entries(k.uses) as [SkyUse, number][]).map(([u, n]) => `${USE_NAMES[u]} ${n}`).join(' · ')}
        {k.penthouse ? ` · Penthouse ${k.penthouse}` : ''} · {fs.toLocaleString('en-US')} sq ft a floor
      </p>

      {k.stage === 'denied' && (
        <div className="button-wrap">
          <Btn {...props} action={{ type: 'sky_reapply', propertyId: p.id }}>
            Revise the plans and apply again ({fmtMoney(Math.round(k.cost * 0.005))})
          </Btn>
          <Btn {...props} action={{ type: 'sky_abandon', propertyId: p.id }}>
            Drop the plans
          </Btn>
        </div>
      )}
      {k.stage === 'approved' && (
        <>
          {needsPrelease(k) && (
            <p className="small">
              Offices pre-leased: <strong>{pct(preleased(k))}</strong> · the bank wants 30% before it lends.
            </p>
          )}
          <div className="button-wrap">
            <select className="select small" value={financing} onChange={(e) => setFinancing(e.target.value as SkyFinancing)}>
              <option value="loan">Construction loan (65%), you put in {compact(equityNeeded(k, 'loan'))}</option>
              <option value="partner">Loan plus a pension fund for half the tower, you put in {compact(equityNeeded(k, 'partner'))}</option>
              <option value="cash">All cash: {compact(equityNeeded(k, 'cash'))}</option>
            </select>
            <Btn {...props} action={{ type: 'sky_break', propertyId: p.id, financing }} disabled={!!why} primary>
              Break ground
            </Btn>
            {why && <span className="muted small">{why}</span>}
          </div>
        </>
      )}
      {k.stage === 'construction' && !k.rushed && (
        <div className="button-wrap">
          <Btn {...props} action={{ type: 'sky_rush', propertyId: p.id }} disabled={game.money < skyRushCost(k)}>
            {k.years >= 2 ? 'Rush it: open a year sooner' : 'Pay to stay on schedule'} ({compact(skyRushCost(k))})
          </Btn>
        </div>
      )}

      {office > 0 && (
        <>
          <h5>Big tenants</h5>
          {k.anchors.length ? (
            <div className="sky-scroll">
              <table className="metric-table small sky-table">
                <thead>
                  <tr>
                    <th>Tenant</th>
                    <th>Floors</th>
                    <th>Rent</th>
                    <th>Lease left</th>
                  </tr>
                </thead>
                <tbody>
                  {k.anchors.map((a) => (
                    <tr key={a.name}>
                      <td>
                        {a.name}
                        {a.naming ? ' (name on the building)' : ''}
                      </td>
                      <td>{a.floors}</td>
                      <td>
                        {compact(a.rent * a.floors * fs)} (${Math.round(a.rent)}
                        /ft²)
                      </td>
                      <td>{a.yearsLeft} years</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted small">No big tenants yet.</p>
          )}
          {k.offers.length > 0 && (
            <>
              <p className="small">Offers this year:</p>
              {k.offers.map((o, i) => (
                <OfferRow key={o.name} {...props} o={o} i={i} />
              ))}
            </>
          )}
        </>
      )}

      {office > 0 && k.stage !== 'denied' && <SkyHq {...props} />}

      {k.stage === 'open' && (
        <>
          <h5>This year</h5>
          <div className="sky-scroll">
            <table className="metric-table small sky-table">
              <thead>
                <tr>
                  <th>Use</th>
                  <th>Leased</th>
                  <th>Rent a year</th>
                  <th>After costs</th>
                </tr>
              </thead>
              <tbody>
                {lines.map(([use, l]) => (
                  <tr key={use}>
                    <td>{USE_NAMES[use]}</td>
                    <td>{use === 'office' || use === 'retail' ? pct(k.smallOcc) : use === 'hotel' ? pct(k.hotelOcc) : pct(k.resOcc)}</td>
                    <td>{compact(l.gross)}</td>
                    <td>{compact(l.noi)}</td>
                  </tr>
                ))}
                {k.condosLeft > 0 && (
                  <tr>
                    <td>Condos left to sell</td>
                    <td colSpan={3}>
                      {k.condosLeft} floors, about {compact(k.condosLeft * fs * y.rents.condo)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {(office > 0 || (k.uses.retail ?? 0) > 0) && <p className="muted small">Shops and offices show one number for all the small tenants. Big tenants are listed above and always pay.</p>}
          {k.last && (
            <p className="muted small">
              Last year: {compact(k.last.gross)} in rent, {compact(k.last.noi)} after running costs
              {k.last.condoSales ? `, plus ${compact(k.last.condoSales)} of condo sales` : ''}. Worth {compact(p.value)} at today&apos;s rents.
              {p.partner ? ` ${p.partner.name} gets ${pct(p.partner.share)}.` : ''}
            </p>
          )}
          {office > 0 && <p className="muted small">Your own office and your companies&apos; head offices can move in from the Office space tab and each company&apos;s HQ tab.</p>}
        </>
      )}
      {(k.stage === 'approval' || k.stage === 'denied' || k.stage === 'approved') && k.stage !== 'denied' && (
        <div className="button-wrap">
          <Btn {...props} action={{ type: 'sky_abandon', propertyId: p.id }}>
            Drop the plans
          </Btn>
        </div>
      )}
    </div>
  )
}

const ASKS = Object.keys(SKY_ASKS) as SkyAsk[]

/** A big tenant's offer: sign it, or push back first. */
function OfferRow(props: Props & { o: AnchorOffer; i: number }) {
  const { game, p, o, i } = props
  const fs = floorSqft(p.sky!)
  const asks = ASKS.filter((a) => !haggleProblem(p, i, a))
  return (
    <div className="sky-offer">
      <div className="finance-row">
        <Btn {...props} action={{ type: 'sky_sign', propertyId: p.id, index: i }}>
          Sign {o.name}
        </Btn>
        <span className="muted small">
          {o.floors} floors for {o.yearsLeft} years at ${o.rent.toFixed(2)}/sq ft ({compact(o.rent * o.floors * fs)}/yr)
          {o.naming ? `. They want the tower renamed ${o.brand ?? 'after them'} and pay ${compact(o.namingFee ?? 0)}/yr more for it` : ''}
          {o.companyId ? '. Listed company: signing them helps your standing with them' : ''}
          {o.firm ? '. They won’t budge any further' : ''}
        </span>
      </div>
      {asks.length > 0 && (
        <div className="button-wrap">
          <span className="muted small">Negotiate:</span>
          {asks.map((a) => (
            <Btn
              key={a}
              {...props}
              action={{
                type: 'sky_haggle',
                propertyId: p.id,
                index: i,
                ask: a,
              }}
            >
              {SKY_ASKS[a]} ({pct(haggleOdds(game, p, o, a))} yes)
            </Btn>
          ))}
        </div>
      )}
    </div>
  )
}

/** Your companies' head offices in the tower, or promised for when it opens. */
function SkyHq(props: Props) {
  const { game, p } = props
  const k = p.sky!
  const mine = game.businesses.filter((b) => b.ceo)
  const open = k.stage === 'open'
  const here = open ? usesOf(p) : (k.pledges ?? [])
  const draw = hqDraw(game, p)
  if (!mine.length && !here.length) return null
  return (
    <>
      <h5>Your companies</h5>
      <p className="muted small">
        {open
          ? 'Your companies can move their head office here from the Business screen (Head office tab). They pay market rent.'
          : 'Promise floors to your companies now: they count as pre-leased for the bank and move their head office in when the tower opens, paying market rent.'}{' '}
        Each one draws other firms in: {draw > 0 ? <strong>+{pct(draw)} occupancy now</strong> : 'about +3% occupancy, +5% for a $1B company (up to +10%)'}.
      </p>
      {here.length > 0 && (
        <p className="small">
          {open ? 'Head offices here: ' : 'Moving in at opening: '}
          {here.map((u) => `${game.businesses.find((b) => b.id === u.businessId)?.name ?? 'A company'} (${u.suites} floor${u.suites === 1 ? '' : 's'})`).join(', ')}
        </p>
      )}
      {!open && mine.map((b) => <PledgeRow key={b.id} {...props} b={b} />)}
    </>
  )
}

function PledgeRow(props: Props & { b: Business }) {
  const { game, p, b } = props
  const k = p.sky!
  const fs = floorSqft(k)
  const pledged = k.pledges?.find((u) => u.businessId === b.id)?.suites ?? 0
  const need = Math.max(1, Math.ceil(hqNeed(b) / fs))
  const max = freeFloors(p) + pledged
  const [floors, setFloors] = useState(Math.min(max, pledged || need))
  const steps = [...new Set([1, need, pledged, Math.ceil(max / 2), max].filter((n) => n >= 1 && n <= max))].sort((x, y) => x - y)
  const why = pledgeProblem(game, p, b.id, floors)
  const elsewhere = game.properties.some((q) => q.id !== p.id && suitesFor(q, b.id) > 0)
  return (
    <div className="button-wrap">
      <span className="small">{b.name}</span>
      {steps.length > 0 && (
        <select className="select small" value={floors} onChange={(e) => setFloors(Number(e.target.value))}>
          {steps.map((n) => (
            <option key={n} value={n}>
              {n} floor{n === 1 ? '' : 's'}
              {n === need ? ' · fits' : ''}
            </option>
          ))}
        </select>
      )}
      <Btn
        {...props}
        action={{
          type: 'sky_pledge',
          propertyId: p.id,
          businessId: b.id,
          floors,
        }}
        disabled={!!why}
      >
        {pledged ? 'Change floors' : 'Make it the head office'}
      </Btn>
      {pledged > 0 && (
        <Btn
          {...props}
          action={{
            type: 'sky_pledge',
            propertyId: p.id,
            businessId: b.id,
            floors: 0,
          }}
        >
          Cancel
        </Btn>
      )}
      <span className="muted small">
        {why && why !== 'Already pledged' ? why : `${compact(floors * floorRent(game, p))}/yr rent to you`}
        {elsewhere ? ' · moves out of your other building' : ''}
      </span>
    </div>
  )
}

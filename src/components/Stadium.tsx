import { useState } from 'react'
import { Rename } from './Rename'
import { leagueOf, type Team } from '../game/sports'
import {
  BIG_EVENTS,
  BID_COST,
  BOARDS,
  BOND_SHARES,
  CITY_SHARES,
  FEATURES,
  PSL_SPORTS,
  ROOFS,
  SITES,
  TURFS,
  buildProblem,
  buildYears,
  capacityOf,
  cityOdds,
  designCost,
  designProblem,
  fundingPlan,
  gateMult,
  hostOdds,
  hostProblem,
  indoorSport,
  projectOf,
  renoCost,
  renoProblem,
  venueOf,
  type Design,
  type FeatureId,
  type Funding,
  type RenoKind,
  type Roof,
  type SiteKind,
  type Turf,
} from '../game/stadiums'
import { namingOffers } from '../game/frontoffice'
import { sponsorshipsOf, teamOffers } from '../game/sponsor'
import { compact, pct, type ScreenProps } from './format'
import { Btn, Dice } from './ui'
import { nameCtx, nameIdea } from '../game/nameIdeas'

type Props = ScreenProps & { t: Team }

/** The team's stadium: what's there now, renovations, hosting, and designing a new one. */
export function StadiumPanel(props: Props) {
  const { t } = props
  const v = venueOf(t)
  const p = projectOf(t)
  return (
    <details className="sky-planner">
      <summary>
        <strong>Stadium:</strong> {t.stadium.name} · {capacityOf(v).toLocaleString('en-US')} seats · {ROOFS[v.roof].label.toLowerCase()} · quality {t.stadium.quality}
        {p ? ` · building ${p.name}, ${p.yearsLeft} yr left` : ''}
      </summary>
      <p className="small">
        <Rename {...props} kind="stadium" id={t.id} current={t.stadium.name} idea="venue" />
      </p>
      <p className="small">
        {v.seats.toLocaleString('en-US')} general · {v.club.toLocaleString('en-US')} club seats · {v.suites} suites · {v.courtside.toLocaleString('en-US')} courtside/field-level
        {v.standing ? ` · ${v.standing.toLocaleString('en-US')} safe standing` : ''} · {TURFS[v.turf].toLowerCase()} · {BOARDS[v.board].label.toLowerCase()}
        {v.features.length > 0 && (
          <>
            <br />
            Extras: {v.features.map((f) => FEATURES[f].label).join(', ')}
          </>
        )}
        {v.cityDeal && (
          <>
            <br />
            City lease: {v.cityDeal.leaseYears} years left, the city takes {pct(v.cityDeal.share)} of stadium revenue.
          </>
        )}
        {v.owner && (
          <>
            <br />
            Owned by your company {props.game.businesses.find((b) => b.id === v.owner!.bizId)?.name ?? ''}: the team pays {compact(v.owner.rent)} a year in rent.
          </>
        )}
        {v.loans.length > 0 && (
          <>
            <br />
            Debt: {v.loans.map((l) => `${l.label} ${compact(l.balance)} (${l.years} yr)`).join(', ')}
          </>
        )}
      </p>
      {p && (
        <p className="small">
          Paid for by: {p.raised.map((r) => `${r.label} ${compact(r.amount)}`).join(' · ')}
        </p>
      )}
      <NamingRights {...props} />
      <Renovations {...props} />
      <Hosting {...props} />
      {!p && <Designer {...props} />}
    </details>
  )
}

/** One place for the stadium's name: who has it now, outside brands bidding, or one of your companies taking it. */
function NamingRights(props: Props) {
  const { game, t } = props
  const fo = t.fo
  const mine = sponsorshipsOf(game).find((d) => t.realId && d.target === `team:${t.realId}` && d.kind === 'naming')
  const cos = game.businesses.filter((b) => b.ownership >= 0.5)
  const [payer, setPayer] = useState(cos[0]?.id ?? '')
  if (!fo) return <p className="muted small">Open the front office to sell the stadium's naming rights.</p>
  if (fo.naming || mine)
    return (
      <p className="small">
        <strong>Naming rights:</strong>{' '}
        {fo.naming
          ? `${fo.naming.brand}, ${compact(fo.naming.yearly)} a year, ${fo.naming.years} yr left.`
          : `${game.businesses.find((b) => b.id === mine!.payer)?.name ?? 'Your company'}, ${compact(mine!.yearly)} a year, ${mine!.years} yr left. The money lands in the team's books.`}
      </p>
    )
  const offers = namingOffers(game, t)
  const own = t.realId && payer ? teamOffers(game, t.realId, payer).find((o) => o.kind === 'naming') : undefined
  return (
    <>
      <h5>Naming rights</h5>
      <div className="button-wrap">
        {offers.map((o, i) => (
          <Btn key={o.brand} {...props} action={{ type: 'fo_naming', teamId: t.id, i }}>
            {o.brand}: {compact(o.yearly)}/yr × {o.years}
          </Btn>
        ))}
      </div>
      {own && cos.length > 0 && (
        <div className="button-wrap">
          <span className="small">Or put your own company's name on it:</span>
          <select className="select small" value={payer} onChange={(e) => setPayer(e.target.value)}>
            {cos.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <Btn {...props} action={{ type: 'sp_team', payer, teamId: t.realId!, kind: 'naming' }} disabled={!own.available} title={own.why}>
            {compact(own.yearly)}/yr × {own.years}
          </Btn>
        </div>
      )}
    </>
  )
}

function Renovations(props: Props) {
  const { game, t } = props
  const v = venueOf(t)
  const options = (Object.keys(FEATURES) as FeatureId[]).filter((f) => !v.features.includes(f))
  const [feature, setFeature] = useState<FeatureId>(options[0] ?? 'rooftop_bar')
  const pick = options.includes(feature) ? feature : options[0]
  const btn = (kind: RenoKind, label: string, f?: FeatureId) => {
    const why = renoProblem(game, t, kind, f)
    return (
      <Btn {...props} action={{ type: 'std_reno', teamId: t.id, kind, feature: f }} disabled={!!why} title={why ?? undefined}>
        {label} ({compact(renoCost(t, kind, f))})
      </Btn>
    )
  }
  return (
    <>
      <h5>Renovate (one project an offseason)</h5>
      <div className="button-wrap">
        {btn('refresh', 'Full refresh')}
        {btn('premium', 'More club seats and suites')}
        {btn('seats', 'Add a seating deck')}
        {v.board < 2 && btn('board', BOARDS[v.board + 1].label)}
      </div>
      {options.length > 0 && (
        <div className="button-wrap">
          <select className="select small" value={pick} onChange={(e) => setFeature(e.target.value as FeatureId)}>
            {options.map((f) => (
              <option key={f} value={f}>
                {FEATURES[f].label}
              </option>
            ))}
          </select>
          {pick && btn('feature', `Add ${FEATURES[pick].label.toLowerCase()}`, pick)}
          {pick && <span className="muted small">{FEATURES[pick].blurb}</span>}
        </div>
      )}
    </>
  )
}

function Hosting(props: Props) {
  const { game, t } = props
  const events = BIG_EVENTS.filter((e) => e.sports.includes(t.sport))
  if (!events.length) return null
  return (
    <>
      <h5>Bid to host</h5>
      <p className="muted small">
        A bid costs {compact(BID_COST)}. New, top-quality venues win more often ({pct(hostOdds(game, t))} now). One bid a year.
      </p>
      <div className="button-wrap">
        {events.map((e) => {
          const why = hostProblem(game, t, e)
          return (
            <Btn key={e.id} {...props} action={{ type: 'std_host', teamId: t.id, event: e.id }} disabled={!!why} title={why ?? `Worth about ${compact(e.revenue)}`}>
              {e.label}
            </Btn>
          )
        })}
      </div>
    </>
  )
}

const NUM = (v: number) => (Number.isFinite(v) ? v : 0)

function Designer(props: Props) {
  const { game, t } = props
  const base = venueOf(t)
  const indoor = indoorSport(t.sport)
  const [d, setD] = useState<Design>({ ...base, site: 'downtown', board: 1, features: [] })
  const [f, setF] = useState<Funding>({ city: 0.25, naming: 'none', partners: 0, psl: false, leagueLoan: false, bonds: 0, builder: 'team' })
  const set = (x: Partial<Design>) => setD({ ...d, ...x })
  const setFund = (x: Partial<Funding>) => setF({ ...f, ...x })
  const dWhy = designProblem(t, d)
  const plan = fundingPlan(game, t, d, f)
  const why = buildProblem(game, t, d, f)
  const seat = (label: string, k: 'seats' | 'club' | 'suites' | 'courtside' | 'standing', step: number) => (
    <label className="small">
      {label}{' '}
      <input className="input small" type="number" min={0} step={step} value={d[k]} style={{ width: '6em' }} onChange={(e) => set({ [k]: Math.max(0, Math.round(NUM(Number(e.target.value)))) })} />
    </label>
  )
  return (
    <>
      <h5>Design a new {indoor ? 'arena' : 'stadium'}</h5>
      <div className="button-wrap">
        <select className="select small" value={d.site} onChange={(e) => set({ site: e.target.value as SiteKind })}>
          {(Object.keys(SITES) as SiteKind[]).map((k) => (
            <option key={k} value={k}>
              {SITES[k].label}
            </option>
          ))}
        </select>
        <span className="muted small">{SITES[d.site].blurb}</span>
      </div>
      <div className="button-wrap">
        {seat('General', 'seats', 1000)}
        {seat('Club', 'club', 250)}
        {seat('Suites', 'suites', 5)}
        {seat(indoor ? 'Courtside/glass' : 'Field-level', 'courtside', 50)}
        {t.sport === 'soccer' && seat('Safe standing', 'standing', 500)}
        <span className="small">= {capacityOf(d).toLocaleString('en-US')} seats</span>
      </div>
      <div className="button-wrap">
        {!indoor && (
          <select className="select small" value={d.roof} onChange={(e) => set({ roof: e.target.value as Roof })} title={ROOFS[d.roof].blurb}>
            {(Object.keys(ROOFS) as Roof[]).map((k) => (
              <option key={k} value={k}>
                {ROOFS[k].label}
              </option>
            ))}
          </select>
        )}
        {!indoor && (
          <select className="select small" value={d.turf} onChange={(e) => set({ turf: e.target.value as Turf })}>
            {(Object.keys(TURFS) as Turf[]).map((k) => (
              <option key={k} value={k}>
                {TURFS[k]}
              </option>
            ))}
          </select>
        )}
        <select className="select small" value={d.board} onChange={(e) => set({ board: Number(e.target.value) })}>
          {BOARDS.map((b, i) => (
            <option key={i} value={i}>
              {b.label}
            </option>
          ))}
        </select>
      </div>
      <div className="button-wrap">
        {(Object.keys(FEATURES) as FeatureId[]).map((k) => (
          <label key={k} className="small" title={FEATURES[k].blurb}>
            <input type="checkbox" checked={d.features.includes(k)} onChange={(e) => set({ features: e.target.checked ? [...d.features, k] : d.features.filter((x) => x !== k) })} /> {FEATURES[k].label}
          </label>
        ))}
      </div>
      <p className="small">
        Cost <strong>{compact(designCost(t, d))}</strong> · {buildYears(d)} years to build · ticket money about {pct(gateMult(t, d))} of a typical venue
        {dWhy && <span className="negative"> · {dWhy}</span>}
      </p>
      <h5>Pay for it</h5>
      <div className="button-wrap">
        <label className="small">
          Ask the city for{' '}
          <select className="select small" value={f.city} onChange={(e) => setFund({ city: Number(e.target.value) })}>
            {CITY_SHARES.map((x) => (
              <option key={x} value={x}>
                {x ? pct(x) : 'nothing'}
              </option>
            ))}
          </select>
        </label>
        {f.city > 0 && <span className="muted small">{pct(cityOdds(game, t, f.city))} chance they say yes; in return a 30-year lease and 10% of stadium revenue</span>}
      </div>
      <div className="button-wrap">
        <label className="small">
          Naming rights{' '}
          <select className="select small" value={f.naming} onChange={(e) => setFund({ naming: e.target.value })}>
            <option value="none">Name it yourself</option>
            <option value="brand">Sell to a company, paid ahead</option>
            {game.businesses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} (your company pays yearly)
              </option>
            ))}
          </select>
        </label>
        {f.naming === 'none' && (
          <span className="button-wrap" style={{ display: 'inline-flex' }}>
            <input
              className="input small"
              placeholder={`${game.character.lastName} ${leagueOf(t).venue}`}
              value={f.title ?? ''}
              maxLength={60}
              onChange={(e) => setFund({ title: e.target.value })}
              style={{ width: '16em' }}
            />
            <Dice onPick={() => setFund({ title: nameIdea('venue', nameCtx(game, undefined, t.city)) })} />
          </span>
        )}
        <label className="small">
          Founding partners{' '}
          <select className="select small" value={f.partners} onChange={(e) => setFund({ partners: Number(e.target.value) })}>
            {[0, 1, 2, 3, 4].map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        {PSL_SPORTS.includes(t.sport) && (
          <label className="small" title="Season-ticket holders pay for the right to buy seats. Fans hate it.">
            <input type="checkbox" checked={f.psl} onChange={(e) => setFund({ psl: e.target.checked })} /> Sell seat licenses
          </label>
        )}
        {t.sport === 'football' && (
          <label className="small">
            <input type="checkbox" checked={f.leagueLoan} onChange={(e) => setFund({ leagueLoan: e.target.checked })} /> NFL stadium loan (3%)
          </label>
        )}
        <label className="small">
          Stadium bonds{' '}
          <select className="select small" value={f.bonds} onChange={(e) => setFund({ bonds: Number(e.target.value) })}>
            {BOND_SHARES.map((x) => (
              <option key={x} value={x}>
                {x ? `${pct(x)} at 5.5%` : 'none'}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="button-wrap">
        <label className="small">
          Who builds and owns it{' '}
          <select className="select small" value={f.builder} onChange={(e) => setFund({ builder: e.target.value })}>
            <option value="team">The team</option>
            {game.businesses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({compact(b.cash)} cash), leases it to the team
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="small">
        {plan.sources.map((x) => `${x.label} ${compact(x.amount)}`).join(' · ')}
        {plan.sources.length ? ' · ' : ''}
        {plan.builder ? `${plan.builder.name} pays ${compact(plan.rest)}` : `you pay ${compact(plan.yours)}`}
      </p>
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'std_build', teamId: t.id, design: d, funding: f }} disabled={!!why} primary title={why ?? undefined}>
          Break ground
        </Btn>
        {why && <span className="muted small">{why}</span>}
      </div>
    </>
  )
}

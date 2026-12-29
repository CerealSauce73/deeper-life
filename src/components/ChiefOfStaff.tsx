import { useState } from 'react'
import { netIncomeOf } from '../game/accounting'
import { BUSINESSES } from '../game/business'
import {
  ART_BUDGETS,
  HUNT_LABELS,
  huntOdds,
  huntProblem,
  huntTargets,
  type HuntCategory,
  BUILDING_TARGETS,
  CHIEF_TIERS,
  COMPANY_SIZES,
  INTRO_TIERS,
  OFFER_PREMIUMS,
  RELATIONSHIP_COST,
  acceptProblem,
  allocationOdds,
  allocationProblem,
  allocationTargets,
  artProblem,
  assemblyProblem,
  assemblyQuote,
  assemblyRoom,
  assemblyTargets,
  buyableTypes,
  chiefDeals,
  chiefOf,
  companyProblem,
  dealOdds,
  haggleOdds,
  homeTargetProblem,
  introProblem,
  missionsLeft,
  shakeupProblem,
  underperformers,
  type ChiefTier,
  type CompanySize,
  type HomeTarget,
} from '../game/chief'
import { LUXURY } from '../game/luxury'
import { netWorth } from '../game/money'
import { CIRCLE_IDS, CIRCLES, standingOf, type Circle } from '../game/network'
import { CITIES, neighborhoods } from '../game/places'
import { LOCATIONS, MIN_PARCEL, PROJECTS, STYLES } from '../game/realestate'
import type { BusinessType, LocationId, ProjectId, StyleId } from '../game/types'
import { fmtMoney } from '../game/util'
import { compact, type ScreenProps } from './format'
import { CityPicker } from './Places'
import { Btn } from './ui'

const pctOf = (n: number) => `${Math.round(n * 100)}%`
const premiumLabel = (p: number) => (p ? `Offer ${pctOf(p)} over value` : "Offer what it's worth")
const targetName = (t: HomeTarget) => (BUILDING_TARGETS.includes(t) ? PROJECTS[t as ProjectId].name : STYLES[t as StyleId].name)

/** Your chief of staff: hire a level, then send them on a few errands a year. */
export function ChiefOfStaff(props: ScreenProps) {
  const { game } = props
  const c = chiefOf(game)
  const adult = game.character.age >= 18
  return (
    <>
      <p className="muted small">
        A chief of staff reaches people you can't call yourself and negotiates for you: owners who aren't selling, founders of private companies, brands that ration their best cars and
        watches, collectors, neighbors, and people you'd like to meet. A better one gets more done each year and gets better prices.
      </p>
      <ul className="lux-grid">
        {(Object.keys(CHIEF_TIERS) as ChiefTier[]).map((tier) => {
          const t = CHIEF_TIERS[tier]
          const mine = c?.tier === tier
          return (
            <li key={tier} className={`re-card${mine ? ' owned' : ''}`}>
              <h4>
                {t.label} {mine && <span className="chip new">{game.lifestyle.staff.chief_of_staff}</span>}
              </h4>
              <p className="muted small">{t.blurb}</p>
              <p className="small">
                {fmtMoney(t.wage)}/yr · skill {t.skill[0]}-{t.skill[1]} · {t.missions} errands a year
              </p>
              {mine ? (
                <p className="small">
                  Skill <strong>{c.skill}/100</strong> · {missionsLeft(game)} errand{missionsLeft(game) === 1 ? '' : 's'} left this year
                </p>
              ) : (
                <Btn {...props} action={{ type: 'hire_chief', tier }} disabled={!adult} primary={!c}>
                  {c ? 'Replace with this level' : 'Hire'}
                </Btn>
              )}
            </li>
          )
        })}
      </ul>
      {c && (
        <>
          <Deals {...props} />
          <FindHome {...props} />
          <BuyCompany {...props} />
          <Allocations {...props} />
          <Hunt {...props} />
          <Art {...props} />
          <Assembly {...props} />
          <Intros {...props} />
          <People {...props} />
          <h4>Damage control</h4>
          <p className="muted small">
            Nothing to send. When a bad year in the press costs you 3 or more points of public image, your chief of staff wins some of it back at your next birthday. A better one wins
            back more.
          </p>
        </>
      )}
    </>
  )
}

function Deals(props: ScreenProps) {
  const { game } = props
  const deals = chiefDeals(game)
  const homes = (game.market.deals ?? []).filter((d) => d.offMarket)
  if (!deals.length && !homes.length) return null
  const odds = haggleOdds(chiefOf(game)!.skill)
  return (
    <>
      <h4>On the table this year</h4>
      <p className="muted small">Offers lapse at your next birthday.</p>
      <ul className="list">
        {deals.map((d) => {
          const why = acceptProblem(game, d.id)
          return (
            <li key={d.id}>
              <div>
                <strong>{d.label}</strong>
                <span className="muted small">
                  {' '}
                  · {fmtMoney(d.price)}
                  {d.kind === 'art' ? ' (private sale)' : d.kind === 'find' && d.found ? ` (${d.found.note}; worth about ${compact(d.found.value)})` : ''}
                  {d.counter && !d.haggled ? ' · their counter' : ''}
                  {d.kind === 'company' && d.business ? ` · ${compact(d.business.lastYear.revenue)} sales, ${compact(netIncomeOf(d.business))} net income last year` : ''}
                </span>
              </div>
              <div className="button-wrap">
                <Btn {...props} action={{ type: 'cos_accept', dealId: d.id }} disabled={!!why} title={why ?? undefined} primary>
                  {d.kind === 'allocation' ? 'Confirm order' : 'Buy'}
                </Btn>
                {d.counter && !d.haggled && (
                  <Btn {...props} action={{ type: 'cos_haggle', dealId: d.id }} title={`About ${pctOf(odds)} they come down`}>
                    Push back
                  </Btn>
                )}
                <Btn {...props} action={{ type: 'cos_walk', dealId: d.id }}>
                  Walk away
                </Btn>
              </div>
              {why && <span className="muted small">{why}</span>}
            </li>
          )
        })}
        {homes.map((h) => (
          <li key={h.id}>
            <div>
              <strong>{h.property.label ?? STYLES[h.property.style ?? 'ranch'].name}</strong>
              <span className="muted small">
                {' '}
                · {h.property.address}, {CITIES[h.property.city ?? '']?.label ?? ''} · {fmtMoney(h.price)}
              </span>
            </div>
            <Btn {...props} action={{ type: 'buy_property', listingId: h.id, financing: 'cash' }} disabled={game.money < h.price} title={game.money < h.price ? 'Not enough cash (finance it from Real estate)' : undefined} primary>
              Buy for cash
            </Btn>
            <span className="muted small"> Also in Real estate, under listings, to buy with a loan or an LLC.</span>
          </li>
        ))}
      </ul>
    </>
  )
}

function PremiumPick({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <select className="select small" value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {OFFER_PREMIUMS.map((p) => (
        <option key={p} value={p}>
          {premiumLabel(p)}
        </option>
      ))}
    </select>
  )
}

function FindHome(props: ScreenProps) {
  const { game } = props
  const [city, setCity] = useState(() => (CITIES[game.place?.city ?? ''] ? game.place!.city : Object.keys(CITIES)[0]))
  const hoods = [...new Set(neighborhoods(city))]
  const [loc, setLoc] = useState<LocationId>(hoods[0])
  const location = hoods.includes(loc) ? loc : hoods[0]
  const targets: HomeTarget[] = [...LOCATIONS[location].styles, ...BUILDING_TARGETS.filter((t) => !PROJECTS[t as ProjectId].places || PROJECTS[t as ProjectId].places!.includes(location))]
  const [pick, setPick] = useState<HomeTarget>(targets[0])
  const target = targets.includes(pick) ? pick : targets[0]
  const [premium, setPremium] = useState(0.1)
  const why = homeTargetProblem(game, city, location, target)
  const standing = standingOf(game, netWorth(game))
  // The owner's attachment is a mystery until asked; show a typical owner.
  const odds = dealOdds(0.5, premium, chiefOf(game)!.skill, standing, 0.35)
  return (
    <>
      <h4>A home or building that isn't for sale</h4>
      <p className="muted small">Name the kind of place you want and where. Your chief of staff finds one and asks the owner. A yes puts it on your off-market list until your next birthday.</p>
      <div className="button-wrap">
        <CityPicker value={city} onChange={setCity} />
        <select className="select small" value={location} onChange={(e) => setLoc(e.target.value as LocationId)}>
          {hoods.map((h) => (
            <option key={h} value={h}>
              {LOCATIONS[h].name}
            </option>
          ))}
        </select>
        <select className="select small" value={target} onChange={(e) => setPick(e.target.value as HomeTarget)}>
          {targets.map((t) => (
            <option key={t} value={t}>
              {targetName(t)}
            </option>
          ))}
        </select>
        <PremiumPick value={premium} onChange={setPremium} />
        <Btn {...props} action={{ type: 'cos_home', cityId: city, location, target, premium }} disabled={!!why} primary>
          Find one
        </Btn>
      </div>
      <p className="muted small">{why ?? `For a typical owner, about ${pctOf(odds.yes)} they say yes and ${pctOf(odds.counter)} they name a higher price.`}</p>
    </>
  )
}

function BuyCompany(props: ScreenProps) {
  const { game } = props
  const types = buyableTypes(game)
  const [pick, setPick] = useState<BusinessType>(types[0])
  const type = types.includes(pick) ? pick : types[0]
  const [size, setSize] = useState<CompanySize>('mid')
  const [premium, setPremium] = useState(0.1)
  if (!type) return null
  const why = companyProblem(game, type)
  const odds = dealOdds(0.5, premium, chiefOf(game)!.skill, standingOf(game, netWorth(game)), 0.25)
  return (
    <>
      <h4>Buy a private company</h4>
      <p className="muted small">
        Your chief of staff finds a founder-owned chain and makes an offer. It comes with its own management team and real books, and you buy it outright if they agree.
      </p>
      <div className="button-wrap">
        <select className="select small" value={type} onChange={(e) => setPick(e.target.value as BusinessType)}>
          {types.map((t) => (
            <option key={t} value={t}>
              {BUSINESSES[t].name}
            </option>
          ))}
        </select>
        <select className="select small" value={size} onChange={(e) => setSize(e.target.value as CompanySize)}>
          {(Object.keys(COMPANY_SIZES) as CompanySize[]).map((z) => (
            <option key={z} value={z}>
              {COMPANY_SIZES[z].label}
            </option>
          ))}
        </select>
        <PremiumPick value={premium} onChange={setPremium} />
        <Btn {...props} action={{ type: 'cos_company', businessType: type, size, premium }} disabled={!!why} primary>
          Approach a founder
        </Btn>
      </div>
      <p className="muted small">{why ?? `For a typical founder, about ${pctOf(odds.yes)} they agree and ${pctOf(odds.counter)} they counter. You only pay if you accept.`}</p>
    </>
  )
}

function Allocations(props: ScreenProps) {
  const { game } = props
  const list = allocationTargets(game)
  const worth = netWorth(game)
  const [pick, setPick] = useState(list[0] ?? '')
  const kind = list.includes(pick) ? pick : list[0]
  return (
    <>
      <h4>Allocation cars and watches</h4>
      {!kind ? (
        <p className="muted small">Every maker already sells to you directly.</p>
      ) : (
        <>
          <p className="muted small">
            Some makers only sell to buyers they already know. Your chief of staff works their contacts for a slot. A slot costs about {pctOf(RELATIONSHIP_COST)} of the price in
            "relationship" purchases, paid when you get it.
          </p>
          <div className="button-wrap">
            <select className="select small" value={kind} onChange={(e) => setPick(e.target.value)}>
              {list.map((k) => (
                <option key={k} value={k}>
                  {LUXURY[k].make} {LUXURY[k].name} ({compact(LUXURY[k].price)})
                </option>
              ))}
            </select>
            <Btn {...props} action={{ type: 'cos_alloc', kind }} disabled={!!allocationProblem(game, kind)} primary>
              Chase a slot
            </Btn>
          </div>
          <p className="muted small">{allocationProblem(game, kind) ?? `About ${pctOf(allocationOdds(game, kind, worth))} they give you one.`}</p>
        </>
      )}
    </>
  )
}

function Hunt(props: ScreenProps) {
  const { game } = props
  const [cat, setCat] = useState<HuntCategory>('car')
  const list = huntTargets(cat)
  const [pick, setPick] = useState('')
  const kind = list.includes(pick) ? pick : list[0]
  const why = kind ? huntProblem(game, kind) : 'Nothing to hunt here.'
  return (
    <>
      <h4>Find something rare</h4>
      <p className="muted small">
        Send your chief of staff after a specific piece: a car that isn't made anymore, a sold-out hypercar, a rare watch or bottle. They call dealers, brokers and collectors and bring you a private
        deal. Rarer pieces are harder to find, and a better fixer pays closer to what it's worth.
      </p>
      <div className="button-wrap">
        <select className="select small" value={cat} onChange={(e) => setCat(e.target.value as HuntCategory)}>
          {(Object.keys(HUNT_LABELS) as HuntCategory[]).map((c) => (
            <option key={c} value={c}>
              {HUNT_LABELS[c]}
            </option>
          ))}
        </select>
        <select className="select small" value={kind} onChange={(e) => setPick(e.target.value)}>
          {list.map((k) => (
            <option key={k} value={k}>
              {LUXURY[k].make} {LUXURY[k].name} (~{compact(LUXURY[k].price)})
            </option>
          ))}
        </select>
        {kind && (
          <Btn {...props} action={{ type: 'cos_hunt', kind }} disabled={!!why} primary>
            Find one ({Math.round(huntOdds(game, kind) * 100)}%)
          </Btn>
        )}
      </div>
      {why && <p className="muted small">{why}</p>}
    </>
  )
}

function Art(props: ScreenProps) {
  const { game } = props
  const [budget, setBudget] = useState<number>(ART_BUDGETS[1])
  const why = artProblem(game, budget)
  return (
    <>
      <h4>Art by private sale</h4>
      <p className="muted small">Your chief of staff finds a collector selling quietly before auction. A better one finds pieces worth more than you pay.</p>
      <div className="button-wrap">
        <select className="select small" value={budget} onChange={(e) => setBudget(Number(e.target.value))}>
          {ART_BUDGETS.map((b) => (
            <option key={b} value={b}>
              Up to {compact(b)}
            </option>
          ))}
        </select>
        <Btn {...props} action={{ type: 'cos_art', budget }} disabled={!!why} primary>
          Find a piece
        </Btn>
      </div>
      {why && <p className="muted small">{why}</p>}
    </>
  )
}

function Assembly(props: ScreenProps) {
  const { game } = props
  const lots = assemblyTargets(game)
  const [pick, setPick] = useState(lots[0]?.id ?? '')
  const lot = lots.find((p) => p.id === pick) ?? lots[0]
  const [acres, setAcres] = useState(5)
  if (!lot) {
    return (
      <>
        <h4>Buy up the neighbors</h4>
        <p className="muted small">Own a vacant lot and your chief of staff can quietly buy the land around it through a shell company, cheaper than a broker.</p>
      </>
    )
  }
  const room = assemblyRoom(game, lot.id)
  const n = Math.min(Math.max(MIN_PARCEL, acres), Math.max(MIN_PARCEL, room))
  const q = assemblyQuote(game, lot.id, n)
  const why = assemblyProblem(game, lot.id, n)
  return (
    <>
      <h4>Buy up the neighbors</h4>
      <p className="muted small">Sellers don't know who's buying, so there's no broker fee, a smaller premium and fewer holdouts than requesting land yourself.</p>
      <div className="button-wrap">
        <select className="select small" value={lot.id} onChange={(e) => setPick(e.target.value)}>
          {lots.map((p) => (
            <option key={p.id} value={p.id}>
              {p.address} ({p.acres} acres)
            </option>
          ))}
        </select>
        <input className="input small" type="number" min={MIN_PARCEL} max={room} step={0.25} value={n} onChange={(e) => setAcres(Number(e.target.value))} style={{ width: 90 }} />
        <span className="small">more acres</span>
        <Btn {...props} action={{ type: 'cos_assemble', propertyId: lot.id, acres: n }} disabled={!!why} primary>
          Buy quietly
        </Btn>
      </div>
      <p className="muted small">
        {q && `About ${fmtMoney(q.total)} (a broker would cost ${fmtMoney(q.normal)}). Room for ${room.toLocaleString('en-US')} more acres. `}
        {why}
      </p>
    </>
  )
}

function Intros(props: ScreenProps) {
  const { game } = props
  const [circle, setCircle] = useState<Circle>('business')
  const [tier, setTier] = useState(2)
  const why = introProblem(game, circle, tier, standingOf(game, netWorth(game)))
  return (
    <>
      <h4>Introductions</h4>
      <p className="muted small">Your chief of staff sets up a private meeting with someone you'd like to know. They join your network as a warm contact.</p>
      <div className="button-wrap">
        <select className="select small" value={circle} onChange={(e) => setCircle(e.target.value as Circle)}>
          {CIRCLE_IDS.map((x) => (
            <option key={x} value={x}>
              {CIRCLES[x].label}
            </option>
          ))}
        </select>
        <select className="select small" value={tier} onChange={(e) => setTier(Number(e.target.value))}>
          {INTRO_TIERS.map((t) => (
            <option key={t.tier} value={t.tier}>
              {t.label}
            </option>
          ))}
        </select>
        <Btn {...props} action={{ type: 'cos_intro', circle, tier }} disabled={!!why} primary>
          Arrange a meeting
        </Btn>
      </div>
      {why && <p className="muted small">{why}</p>}
    </>
  )
}

function People(props: ScreenProps) {
  const { game } = props
  const weak = underperformers(game)
  const companies = [...new Set(weak.map((w) => w.businessId))]
  return (
    <>
      <h4>Your executives</h4>
      {!weak.length ? (
        <p className="muted small">Everyone at your companies is pulling their weight.</p>
      ) : (
        <ul className="list">
          {companies.map((id) => {
            const list = weak.filter((w) => w.businessId === id)
            const why = shakeupProblem(game, id)
            return (
              <li key={id}>
                <div>
                  <strong>{list[0].business}</strong>
                  <span className="muted small">
                    {' '}
                    · {list.map((w) => `${w.name}, ${w.role.toUpperCase()} (skill ${w.skill}${w.grade ? `, grade ${w.grade}` : ''})`).join('; ')}
                  </span>
                </div>
                <Btn {...props} action={{ type: 'cos_shakeup', businessId: id }} disabled={!!why} title={why ?? undefined}>
                  Replace them
                </Btn>
                {why && <span className="muted small"> {why}</span>}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

import { useState } from 'react'
import { estatesOf } from '../game/estates'
import {
  ARCHITECTS,
  GOLF_EVENTS,
  GOLF_PLANS,
  GOLF_SITES,
  GOLF_STYLES,
  GOLF_UPGRADES,
  PRICING,
  RENOVATE_SHARE,
  STAFF,
  bidOdds,
  duesOf,
  eventProblem,
  golfBuildProblem,
  golfQuote,
  golfValue,
  greenFee,
  groupPremium,
  groupTotals,
  handicapOf,
  hasUpgrade,
  initiationOf,
  kindOf,
  landFor,
  lotPrice,
  memberDemand,
  placeName,
  prestigeOf,
  qualityOf,
  rankOf,
  ratingOf,
  sitesFor,
  stylesFor,
  upgradeCost,
  upgradeProblem,
  type ArchitectId,
  type GolfCourse,
  type GolfEvent,
  type GolfPlan,
  type GolfPricing,
  type GolfSite,
  type GolfStyle,
  type GolfUpgrade,
  type StaffLevel,
} from '../game/golf'
import { FORM_COST, MOVE_COST, defaultName, holdingOf } from '../game/holdings'
import { nameCtx, nameIdea } from '../game/nameIdeas'
import { CITIES, residenceOf } from '../game/places'
import { fmtMoney } from '../game/util'
import { compact, ledger, pct, type ScreenProps } from './format'
import { CityPicker } from './Places'
import { Bar, Btn, Dice } from './ui'

const PLANS = Object.keys(GOLF_PLANS) as GolfPlan[]
const ARCHS = Object.keys(ARCHITECTS) as ArchitectId[]

/** The Golf tab on the Businesses page: your golf company, the courses and the builder. */
export function GolfScreen(props: ScreenProps) {
  const { game } = props
  const golf = estatesOf(game).golf
  return (
    <>
      <GroupCard {...props} />
      <h4>Your courses</h4>
      {!golf.length && <p className="muted small">You don't own a golf course yet. Build one below.</p>}
      <ul className="biz-list">
        {golf.map((c) => (
          <CourseCard key={c.id} {...props} c={c} />
        ))}
      </ul>
      <GolfBuilder {...props} />
      <p className="muted small">
        Your handicap: <strong>{estatesOf(game).handicap ?? 'not set yet'}</strong>
        {estatesOf(game).titles ? ` · ${estatesOf(game).titles} club championship${estatesOf(game).titles! > 1 ? 's' : ''}` : ''}. Every round lowers it, faster with a head pro and a range. It creeps
        back up in years you don't play.
      </p>
    </>
  )
}

function GroupCard(props: ScreenProps) {
  const { game } = props
  const h = holdingOf(game, 'golf')
  const [name, setName] = useState(h?.name ?? defaultName(game, 'golf'))
  const golf = estatesOf(game).golf
  const loose = golf.filter((c) => !c.held)
  if (!h)
    return (
      <div className="info-card">
        <h4>Golf company</h4>
        <p className="small">
          Each course sits in its own LLC. Form a parent company and move the LLCs under it: the company shows here with combined books, your courses share crews and buying (4% off upkeep with two or
          more), private clubs let each other's members play (+4% demand), and a buyer pays up to 12% more for the whole group.
        </p>
        <div className="button-wrap">
          <input className="input small" value={name} onChange={(e) => setName(e.target.value)} />
          <Dice onPick={() => setName(nameIdea('golf_group', nameCtx(game)))} />
          <Btn {...props} action={{ type: 'hold_form', kind: 'golf', name }} disabled={game.money < FORM_COST || !name.trim()} primary>
            Form it ({fmtMoney(FORM_COST)})
          </Btn>
        </div>
      </div>
    )
  const t = groupTotals(game)
  const lines = Object.entries(t.lines)
  const rev = lines.filter(([, v]) => v > 0)
  const cost = lines.filter(([, v]) => v < 0)
  return (
    <div className="info-card">
      <h4>{h.name}</h4>
      <p className="small">
        {t.count} course{t.count === 1 ? '' : 's'} · {t.members.toLocaleString('en-US')} members · {t.rounds.toLocaleString('en-US')} public rounds · worth <strong>{compact(t.value)}</strong> · formed
        at age {h.formed}
      </p>
      {lines.length > 0 && (
        <table className="metric-table small">
          <tbody>
            {rev.map(([k, v]) => (
              <tr key={k}>
                <td>{k}</td>
                <td>{ledger(v)}</td>
              </tr>
            ))}
            <tr>
              <td>
                <strong>Revenue</strong>
              </td>
              <td>
                <strong>{ledger(t.revenue)}</strong>
              </td>
            </tr>
            {cost.map(([k, v]) => (
              <tr key={k}>
                <td>{k}</td>
                <td>{ledger(v)}</td>
              </tr>
            ))}
            <tr>
              <td>
                <strong>Profit</strong>
              </td>
              <td className={t.profit < 0 ? 'negative' : 'positive'}>
                <strong>{ledger(t.profit)}</strong>
              </td>
            </tr>
          </tbody>
        </table>
      )}
      {loose.length > 0 && (
        <div className="button-wrap">
          <span className="small">
            Not under {h.name} yet: {loose.map((c) => c.name).join(', ')}
          </span>
          <Btn {...props} action={{ type: 'hold_move', kind: 'golf' }} disabled={game.money < MOVE_COST * loose.length} primary>
            Move {loose.length === 1 ? 'it' : `all ${loose.length}`} under the company ({fmtMoney(MOVE_COST * loose.length)})
          </Btn>
        </div>
      )}
      <div className="button-wrap">
        <input className="input small" value={name} onChange={(e) => setName(e.target.value)} />
        <Dice onPick={() => setName(nameIdea('golf_group', nameCtx(game)))} />
        <Btn {...props} action={{ type: 'hold_rename', kind: 'golf', name }} disabled={!name.trim() || name.trim() === h.name}>
          Rename
        </Btn>
        {t.count >= 2 && (
          <Btn {...props} action={{ type: 'golf_sell_group' }}>
            Sell the whole group (~
            {compact(t.value * 0.95 * (1 + groupPremium(t.count)))}, +{pct(groupPremium(t.count))})
          </Btn>
        )}
      </div>
    </div>
  )
}

function GolfBuilder(props: ScreenProps) {
  const { game } = props
  const [plan, setPlan] = useState<GolfPlan>('public_18')
  const [cityId, setCity] = useState(residenceOf(game).city)
  const sites = sitesFor(cityId)
  const [siteRaw, setSite] = useState<GolfSite>('countryside')
  const site = sites.includes(siteRaw) ? siteRaw : sites[0]
  const styles = stylesFor(cityId, site)
  const [styleRaw, setStyle] = useState<GolfStyle>('parkland')
  const style = styles.includes(styleRaw) ? styleRaw : styles[0]
  const [arch, setArch] = useState<ArchitectId>('marsh')
  const [landRaw, setLand] = useState('')
  const land = landFor(game, cityId, plan)
  const landId = land.some((p) => p.id === landRaw) ? landRaw : undefined
  const [name, setName] = useState('')
  const b = { plan, cityId, site, style, architect: arch, landId, name }
  const q = golfQuote(game, b)
  const why = golfBuildProblem(game, b)
  const a = ARCHITECTS[arch]
  return (
    <details className="sky-planner">
      <summary>
        <strong>Build a golf course</strong>
      </summary>
      <div className="button-wrap">
        <select className="select small" value={plan} onChange={(e) => setPlan(e.target.value as GolfPlan)}>
          {PLANS.map((p) => (
            <option key={p} value={p}>
              {GOLF_PLANS[p].name}
            </option>
          ))}
        </select>
        <CityPicker value={cityId} onChange={setCity} />
      </div>
      <div className="button-wrap">
        <select className="select small" value={site} onChange={(e) => setSite(e.target.value as GolfSite)}>
          {sites.map((x) => (
            <option key={x} value={x}>
              {GOLF_SITES[x].name}
            </option>
          ))}
        </select>
        <select className="select small" value={style} onChange={(e) => setStyle(e.target.value as GolfStyle)}>
          {styles.map((x) => (
            <option key={x} value={x}>
              {GOLF_STYLES[x].name}
            </option>
          ))}
        </select>
        <select className="select small" value={arch} onChange={(e) => setArch(e.target.value as ArchitectId)}>
          {ARCHS.map((x) => (
            <option key={x} value={x}>
              {ARCHITECTS[x].name} · {ARCHITECTS[x].tier}
            </option>
          ))}
        </select>
      </div>
      <div className="button-wrap">
        <select className="select small" value={landId ?? ''} onChange={(e) => setLand(e.target.value)}>
          <option value="">
            Buy {GOLF_PLANS[plan].acres} acres ({compact(golfQuote(game, { ...b, landId: undefined }).land)})
          </option>
          {land.map((p) => (
            <option key={p.id} value={p.id}>
              Use your land: {p.address} ({p.acres.toLocaleString('en-US')} acres)
            </option>
          ))}
        </select>
        <input className="input small" placeholder={`${game.character.lastName} Golf Club`} value={name} onChange={(e) => setName(e.target.value)} />
        <Dice onPick={() => setName(nameIdea('golf_club', nameCtx(game, undefined, CITIES[cityId]?.name)))} />
      </div>
      <p className="small">
        {GOLF_PLANS[plan].blurb} {GOLF_STYLES[style].blurb} <em>{a.name}</em>: {a.blurb}
        {a.style === style ? ` Best at ${GOLF_STYLES[a.style].name.toLowerCase()} courses.` : ''}
      </p>
      <p className="small">
        Course {compact(q.course)} + land {compact(q.land)} = <strong>{compact(q.total)}</strong> · opens in {GOLF_PLANS[plan].years} year
        {GOLF_PLANS[plan].years > 1 ? 's' : ''} · goes in its own LLC
      </p>
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'build_golf', ...b }} disabled={!!why} primary>
          Break ground
        </Btn>
        {why && <span className="muted small">{why}</span>}
      </div>
    </details>
  )
}

type CourseTab = 'overview' | 'members' | 'upgrades' | 'events' | 'books'

function CourseCard(props: ScreenProps & { c: GolfCourse }) {
  const { game, c } = props
  const [tab, setTab] = useState<CourseTab>('overview')
  const rank = rankOf(c)
  const private_ = GOLF_PLANS[c.plan].capacity > 0
  const tabs: [CourseTab, string][] = [
    ['overview', 'Overview'],
    ...(private_ ? ([['members', `Members (${c.applicants?.length ?? 0} applying)`]] as [CourseTab, string][]) : []),
    ['upgrades', 'Upgrades & staff'],
    ['events', 'Events'],
    ['books', 'Financials'],
  ]
  return (
    <li className="biz-card">
      <div className="loan-row">
        <span>
          <strong>{c.name}</strong> {rank && <span className="chip new">#{rank} in the world</span>}
          {c.held && <span className="chip">{holdingOf(game, 'golf')?.name}</span>}
          <br />
          <span className="muted small">
            {GOLF_PLANS[c.plan].name} · {c.style ? GOLF_STYLES[c.style].name : ''} · {placeName(c)} · by {c.architect ? ARCHITECTS[c.architect].name : 'unknown'} · {c.llc}
          </span>
        </span>
        <span className="small">
          Worth <strong>{compact(golfValue(c))}</strong>
          <br />
          {c.yearsLeft ? `Opens in ${c.yearsLeft} yr` : `Profit ${compact(c.lastProfit)}`}
        </span>
      </div>
      {!c.yearsLeft && (
        <nav className="tabs small-tabs biz-tabs">
          {tabs.map(([k, label]) => (
            <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
              {label}
            </button>
          ))}
        </nav>
      )}
      {(c.yearsLeft || tab === 'overview') && <Overview {...props} />}
      {!c.yearsLeft && tab === 'members' && <Members {...props} />}
      {!c.yearsLeft && tab === 'upgrades' && <Upgrades {...props} />}
      {!c.yearsLeft && tab === 'events' && <Events {...props} />}
      {!c.yearsLeft && tab === 'books' && <Books {...props} />}
    </li>
  )
}

function Overview(props: ScreenProps & { c: GolfCourse }) {
  const { game, c } = props
  const h = holdingOf(game, 'golf')
  const pub = kindOf(c) !== 'private'
  return (
    <>
      <p className="small">{c.signature}</p>
      {!c.yearsLeft && (
        <>
          <p className="small">
            Fairway Magazine rating <strong>{ratingOf(c)}</strong>/100 · design {qualityOf(c)} · condition {c.condition}%{' '}
            {rankOf(c) ? `· #${rankOf(c)} in the world` : ratingOf(c) >= 70 ? '· rated 80+ makes the world Top 100' : ''}
          </p>
          <Bar value={c.condition} />
          <p className="muted small">
            {pub ? `Green fee ${fmtMoney(greenFee(c))}` : ''}
            {pub && GOLF_PLANS[c.plan].capacity ? ' · ' : ''}
            {GOLF_PLANS[c.plan].capacity ? `Joining ${fmtMoney(initiationOf(c))}, dues ${fmtMoney(duesOf(c))}/yr` : ''}
            {c.hosted ? ` · hosted ${c.hosted} pro event${c.hosted > 1 ? 's' : ''}${c.majors ? ` (${c.majors} major${c.majors > 1 ? 's' : ''})` : ''}` : ''}
            {c.hosting ? ` · hosting ${c.hosting === 'major' ? 'a major' : 'a tour event'} next year` : ''}
          </p>
          <div className="button-wrap">
            <span className="small">Pricing:</span>
            {(Object.keys(PRICING) as GolfPricing[]).map((p) => (
              <Btn key={p} {...props} action={{ type: 'golf_pricing', courseId: c.id, pricing: p }} primary={(c.pricing ?? 'standard') === p} disabled={(c.pricing ?? 'standard') === p}>
                {PRICING[p].name}
              </Btn>
            ))}
          </div>
        </>
      )}
      <div className="button-wrap">
        {!c.yearsLeft && (
          <Btn {...props} action={{ type: 'play_golf', courseId: c.id }} primary>
            Play a round here
          </Btn>
        )}
        <Btn {...props} action={{ type: 'renovate_golf', courseId: c.id }} disabled={!!c.yearsLeft || c.condition >= 95} title="Keeps members happy and green fees up">
          Renovate ({compact(c.cost * RENOVATE_SHARE)})
        </Btn>
        {h && !c.held && (
          <Btn {...props} action={{ type: 'hold_move', kind: 'golf', id: c.id }}>
            Move under {h.name}
          </Btn>
        )}
        {h && c.held && (
          <Btn {...props} action={{ type: 'hold_out', kind: 'golf', id: c.id }}>
            Take out of {h.name}
          </Btn>
        )}
        <Btn {...props} action={{ type: 'sell_golf', courseId: c.id }}>
          Sell ({compact(golfValue(c) * 0.95)})
        </Btn>
      </div>
    </>
  )
}

function Members(props: ScreenProps & { c: GolfCourse }) {
  const { game, c } = props
  const p = GOLF_PLANS[c.plan]
  const full = c.members >= p.capacity
  return (
    <>
      <p className="small">
        <strong>{c.members}</strong> of {p.capacity} members · waitlist {c.waitlist ?? 0} · demand about {memberDemand(game, c)} · prestige {prestigeOf(game, c)}/100
      </p>
      <Bar value={(c.members / p.capacity) * 100} kind="fame" />
      <h5>Membership committee</h5>
      {c.applicants?.length ? (
        c.applicants.map((a, i) => (
          <div key={a.name} className="finance-row">
            <span className="small">
              <strong>{a.name}</strong>, {a.who}
              {a.baggage ? <span className="negative"> · {a.baggage}</span> : ''}
            </span>
            <span className="row-buttons">
              <Btn
                {...props}
                action={{
                  type: 'golf_applicant',
                  courseId: c.id,
                  index: i,
                  yes: true,
                }}
                disabled={full}
                title={full ? 'The club is full' : undefined}
                primary
              >
                Approve ({compact(initiationOf(c))})
              </Btn>
              <Btn
                {...props}
                action={{
                  type: 'golf_applicant',
                  courseId: c.id,
                  index: i,
                  yes: false,
                }}
              >
                Turn down
              </Btn>
            </span>
          </div>
        ))
      ) : (
        <p className="muted small">No notable applications this year. A full club with a waitlist draws more.</p>
      )}
      <h5>Notable members</h5>
      {c.notables?.length ? (
        c.notables.map((n, i) => (
          <div key={n.personId ?? n.name} className="finance-row">
            <span className="small">
              <strong>{n.name}</strong>, {n.who} · since age {n.since}
            </span>
            <Btn
              {...props}
              action={{
                type: 'golf_play_with',
                courseId: c.id,
                index: i,
                personKey: n.personId ?? n.name,
              }}
            >
              Play a round with them
            </Btn>
          </div>
        ))
      ) : (
        <p className="muted small">None yet. Approve notable applicants to build the roster. Executives you play with get closer, and you can add them to your network from People › Companies.</p>
      )}
    </>
  )
}

const UPGRADES = Object.keys(GOLF_UPGRADES) as GolfUpgrade[]

function Upgrades(props: ScreenProps & { c: GolfCourse }) {
  const { game, c } = props
  return (
    <>
      <table className="metric-table small">
        <tbody>
          {UPGRADES.map((u) => {
            const d = GOLF_UPGRADES[u]
            const why = upgradeProblem(game, c, u)
            const building = c.building?.find((b) => b.kind === u)
            return (
              <tr key={u}>
                <td>
                  <strong>{d.name}</strong>
                  <br />
                  <span className="muted">
                    {d.blurb}
                    {u === 'homesites' &&
                      (hasUpgrade(c, u)
                        ? ` ${c.lotsLeft ?? 0} lots left at ~${compact(lotPrice(c))}, ${c.lotsSold ?? 0} sold.`
                        : ` ${GOLF_PLANS[c.plan].holes * 4} lots at about ${compact(lotPrice(c))} each.`)}
                    {u === 'redesign' && ` Done ${c.redesigns ?? 0} of 3.`}
                    {d.upkeep ? ` Upkeep ${compact(d.upkeep)}/yr.` : ''}
                  </span>
                </td>
                <td>
                  {building ? (
                    <span className="small">Ready in {building.yearsLeft} yr</span>
                  ) : hasUpgrade(c, u) && u !== 'redesign' ? (
                    <span className="chip new">Built</span>
                  ) : (
                    <Btn
                      {...props}
                      action={{
                        type: 'golf_upgrade',
                        courseId: c.id,
                        upgrade: u,
                      }}
                      disabled={!!why}
                      title={why ?? undefined}
                    >
                      Build ({compact(upgradeCost(c, u))})
                    </Btn>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <h5>Staff</h5>
      {(['pro', 'superintendent'] as const).map((role) => (
        <div key={role} className="button-wrap">
          <span className="small">{role === 'pro' ? 'Head pro (lessons, members, your handicap)' : 'Grounds (how fast the course wears)'}:</span>
          {([0, 1, 2] as StaffLevel[]).map((lvl) => (
            <Btn key={lvl} {...props} action={{ type: 'golf_staff', courseId: c.id, role, level: lvl }} primary={(c[role] ?? 0) === lvl} disabled={(c[role] ?? 0) === lvl}>
              {STAFF[role][lvl].name}
              {STAFF[role][lvl].salary ? ` (${compact(STAFF[role][lvl].salary)})` : ''}
            </Btn>
          ))}
        </div>
      ))}
    </>
  )
}

const EVENTS = Object.keys(GOLF_EVENTS) as GolfEvent[]

function Events(props: ScreenProps & { c: GolfCourse }) {
  const { game, c } = props
  return (
    <>
      {EVENTS.map((ev) => {
        const d = GOLF_EVENTS[ev]
        const why = eventProblem(game, c, ev)
        const odds = ev === 'bid_tour' || ev === 'bid_major' ? ` · ${pct(bidOdds(c, ev))} chance` : ev === 'club_championship' ? ` · handicap ${handicapOf(game)}` : ''
        return (
          <div key={ev} className="finance-row">
            <Btn {...props} action={{ type: 'golf_event', courseId: c.id, event: ev }} disabled={!!why}>
              {d.name} ({compact(d.cost)})
            </Btn>
            <span className="muted small">
              {d.blurb}
              {odds}
              {why ? ` · ${why}` : ''}
            </span>
          </div>
        )
      })}
      <p className="muted small">One of each event per course a year, and one bid.</p>
    </>
  )
}

function Books(props: ScreenProps & { c: GolfCourse }) {
  const { c } = props
  const b = c.books
  if (!b) return <p className="muted small">The first year's books come at your next birthday.</p>
  const lines = Object.entries(b.lines)
  return (
    <>
      <table className="metric-table small">
        <tbody>
          {lines
            .filter(([, v]) => v > 0)
            .map(([k, v]) => (
              <tr key={k}>
                <td>{k}</td>
                <td>{ledger(v)}</td>
              </tr>
            ))}
          <tr>
            <td>
              <strong>Revenue</strong>
            </td>
            <td>
              <strong>{ledger(b.revenue)}</strong>
            </td>
          </tr>
          {lines
            .filter(([, v]) => v < 0)
            .map(([k, v]) => (
              <tr key={k}>
                <td>{k}</td>
                <td>{ledger(v)}</td>
              </tr>
            ))}
          <tr>
            <td>
              <strong>Profit</strong>
            </td>
            <td className={b.profit < 0 ? 'negative' : 'positive'}>
              <strong>{ledger(b.profit)}</strong>
            </td>
          </tr>
        </tbody>
      </table>
      <p className="muted small">
        {b.rounds ? `${b.rounds.toLocaleString('en-US')} public rounds. ` : ''}
        {c.history && c.history.length > 1 ? `Profit by year: ${c.history.map((x) => compact(x)).join(' → ')}. ` : ''}
        Built for {compact(c.cost)}
        {c.land ? ` plus ${compact(c.land)} of land` : ''}.
      </p>
    </>
  )
}

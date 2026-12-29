import { useState } from 'react'
import { inPrison } from '../game/crime'
import {
  BRIBE_BASE,
  CREW,
  GOODS,
  JOBS,
  LAUNDER,
  LOT_SIZES,
  MILITIA,
  MISSIONS,
  ORGS,
  POSTURES,
  RANK_RESPECT,
  arrestOdds,
  bribeCost,
  contractRevenue,
  crewLimit,
  crewSize,
  goodPrice,
  heatLabel,
  hotName,
  jobProblem,
  joinProblem,
  launderLimit,
  militiaProblem,
  rankTitle,
  stashValue,
  strength,
  turfOdds,
  uwOf,
  type CrewRole,
  type GoodId,
  type JobId,
  type LaunderVia,
  type MilitiaTier,
  type Mission,
  type OrgId,
  type Posture,
} from '../game/underworld'
import { LUXURY } from '../game/luxury'
import { fmtMoney } from '../game/util'
import { compact, pct, type ScreenProps } from './format'
import type { PanelProps } from './Panels'
import { Bar, Btn, ConfirmBtn } from './ui'

export type UnderworldView = 'family' | 'market' | 'crew' | 'money'

function Header({ game }: { game: ScreenProps['game'] }) {
  const u = uwOf(game)
  return (
    <div className="ratio-grid">
      <div>
        <span className="muted small">Dirty cash</span>
        <strong>{fmtMoney(u.dirty)}</strong>
      </div>
      <div>
        <span className="muted small">Street cred</span>
        <strong>{u.cred}</strong>
        <Bar value={u.cred} kind="relation" />
      </div>
      <div>
        <span className="muted small">Police heat</span>
        <strong className={u.heat >= 50 ? 'negative' : ''}>
          {u.heat} · {heatLabel(u.heat)}
        </strong>
        <Bar value={u.heat} kind={u.heat >= 50 ? 'low' : u.heat >= 25 ? 'mid' : 'high'} />
      </div>
      <div>
        <span className="muted small">Organization</span>
        <strong>{u.org ? `${rankTitle(u.org)}, ${ORGS[u.org.org].name}` : 'On your own'}</strong>
      </div>
    </div>
  )
}

function Family(props: ScreenProps) {
  const { game } = props
  const u = uwOf(game)
  const m = u.org
  const jobs = Object.keys(JOBS) as JobId[]
  return (
    <>
      {m ? (
        <div className="info-card">
          <h4>
            {ORGS[m.org].kind}: {ORGS[m.org].name}
          </h4>
          <p className="small">
            {rankTitle(m)} since age {m.since}. Respect {m.respect} · loyalty {m.loyalty}.{' '}
            {m.rank < 4 ? `${ORGS[m.org].ranks[m.rank + 1]} needs ${RANK_RESPECT[m.rank + 1]} respect.` : 'You run the whole thing.'}
          </p>
          <p className="muted small">Ranks: {ORGS[m.org].ranks.join(' → ')}</p>
          <div className="button-wrap">
            {m.rank < 4 && (
              <Btn {...props} action={{ type: 'org_promotion' }} primary>
                Ask to move up
              </Btn>
            )}
            <ConfirmBtn {...props} action={{ type: 'leave_org' }} title="High-ranking members who leave tend to be found later." confirm="Yes, walk away">
              Walk away
            </ConfirmBtn>
          </div>
        </div>
      ) : (
        <>
          <p className="muted small">Join an organization for bigger jobs, a yearly cut and people who have your back. Leaving later is dangerous.</p>
          <ul className="lux-grid">
            {(Object.keys(ORGS) as OrgId[]).map((o) => {
              const d = ORGS[o]
              const problem = joinProblem(game, o)
              return (
                <li key={o} className="re-card">
                  <h4>{d.name.replace(/^the /, 'The ')}</h4>
                  <p className="muted small">
                    {d.kind} · {d.minAge}+{d.cred ? ` · ${d.cred} cred` : ''}
                  </p>
                  <p className="small">{d.blurb}</p>
                  <Btn {...props} action={{ type: 'join_org', org: o }} disabled={!!problem} title={problem ?? undefined} primary>
                    {problem ?? 'Try to join'}
                  </Btn>
                </li>
              )
            })}
          </ul>
        </>
      )}
      <h4>Jobs</h4>
      <p className="muted small">Pay is dirty cash. Your crew can do a job for you: less money, less risk to you, but they might talk if they're caught.</p>
      <div className="table-wrap">
        <table className="stock-table">
          <thead>
            <tr>
              <th>Job</th>
              <th>Pays</th>
              <th>Chance of arrest</th>
              <th>Sentence</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {jobs.map((id) => {
              const j = JOBS[id]
              const self = jobProblem(game, id, false)
              const crew = jobProblem(game, id, true)
              const scale = m ? ORGS[m.org].scale * 0.8 : 0.7
              return (
                <tr key={id}>
                  <td>
                    {j.name}
                    {j.minRank > 0 && <span className="muted small"> · rank {j.minRank + 1}+</span>}
                  </td>
                  <td>
                    {compact(j.pay[0] * scale)}-{compact(j.pay[1] * scale)}
                  </td>
                  <td>{pct(arrestOdds(game, j.arrest))}</td>
                  <td>
                    {j.sentence[0]}-{j.sentence[1]} yrs
                  </td>
                  <td>
                    <div className="button-wrap">
                      <Btn {...props} action={{ type: 'crime_job', job: id }} disabled={!!self} title={self ?? undefined}>
                        Do it
                      </Btn>
                      <Btn {...props} action={{ type: 'crime_job', job: id, delegate: true }} disabled={!!crew} title={crew ?? undefined}>
                        Send crew
                      </Btn>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}

function Market(props: ScreenProps) {
  const { game } = props
  const u = uwOf(game)
  const [lots, setLots] = useState(1)
  const goods = (Object.keys(GOODS) as GoodId[]).filter((g) => game.character.age >= GOODS[g].minAge)
  const cash = Math.max(0, u.dirty) + game.money
  return (
    <>
      <p className="muted small">
        Prices change every year. Buy low, sell high, and remember that every deal could be with a cop. Dirty cash is spent first. Your stash is worth {fmtMoney(stashValue(game))}.
      </p>
      <div className="button-wrap">
        <span className="small">Lots per deal</span>
        <select className="select small" value={lots} onChange={(e) => setLots(Number(e.target.value))}>
          {LOT_SIZES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      <div className="table-wrap">
        <table className="stock-table">
          <thead>
            <tr>
              <th>Goods</th>
              <th>Price per lot</th>
              <th>vs. usual</th>
              <th>You hold</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {goods.map((g) => {
              const price = goodPrice(game, g)
              const m = u.prices[g]
              const have = u.stash[g] ?? 0
              return (
                <tr key={g}>
                  <td>{GOODS[g].name}</td>
                  <td>{fmtMoney(price)}</td>
                  <td className={m >= 1 ? 'positive' : 'negative'}>
                    {m >= 1 ? '+' : ''}
                    {pct(m - 1)}
                  </td>
                  <td>{have ? `${have} (paid ${compact(u.paid[g] ?? 0)})` : '-'}</td>
                  <td>
                    <div className="button-wrap">
                      <Btn {...props} action={{ type: 'bm_buy', good: g, lots }} disabled={cash < price * lots}>
                        Buy {lots}
                      </Btn>
                      <Btn {...props} action={{ type: 'bm_sell', good: g, lots: 'all' }} disabled={!have}>
                        Sell all
                      </Btn>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <h4>Hot goods</h4>
      <p className="muted small">Stolen cars, watches and jewelry at a fraction of the price. If the police raid you, they take them.</p>
      {u.hot.length ? (
        <ul className="lux-grid">
          {u.hot.map((l) => (
            <li key={l.id} className="re-card">
              <h4>{hotName(l)}</h4>
              <p className="muted small">Worth {compact(LUXURY[l.kind].price)} new</p>
              <Btn {...props} action={{ type: 'bm_hot', listingId: l.id }} disabled={cash < l.price || game.character.age < 16} primary>
                Buy for {compact(l.price)}
              </Btn>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">Nothing this year.</p>
      )}
    </>
  )
}

function Crew(props: ScreenProps) {
  const { game } = props
  const u = uwOf(game)
  const size = crewSize(game)
  const limit = crewLimit(game)
  const mil = u.militia
  return (
    <>
      <p className="small">
        Crew: <strong>{size}</strong> of {limit} {u.org ? `(${rankTitle(u.org).toLowerCase()}s can run ${limit})` : '(join an organization to run a bigger crew)'}. Turf: <strong>{u.turf}</strong>{' '}
        block{u.turf === 1 ? '' : 's'}. Last year they brought in {fmtMoney(u.lastYear.dirty)} and payroll was {fmtMoney(u.lastYear.costs)}.
      </p>
      <div className="button-wrap">
        <span className="small">How hard they work</span>
        {(Object.keys(POSTURES) as Posture[]).map((p) => (
          <Btn key={p} {...props} action={{ type: 'crew_posture', posture: p }} primary={u.posture === p} disabled={u.posture === p}>
            {POSTURES[p].label}
          </Btn>
        ))}
      </div>
      <ul className="lux-grid">
        {(Object.keys(CREW) as CrewRole[]).map((r) => {
          const d = CREW[r]
          const n = u.crew[r] ?? 0
          return (
            <li key={r} className="re-card">
              <h4>
                {d.title} {n ? `(${n})` : ''}
              </h4>
              <p className="small">{d.blurb}</p>
              <p className="muted small">
                {fmtMoney(d.wage)} a year each · brings in about {compact(d.take)}
              </p>
              <div className="button-wrap">
                <Btn {...props} action={{ type: 'hire_crew', role: r, count: 1 }} disabled={size + 1 > limit || game.character.age < 16}>
                  Hire 1
                </Btn>
                <Btn {...props} action={{ type: 'hire_crew', role: r, count: 5 }} disabled={size + 5 > limit || game.character.age < 16}>
                  Hire 5
                </Btn>
                {n > 0 && (
                  <Btn {...props} action={{ type: 'fire_crew', role: r }}>
                    Let go
                  </Btn>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'take_turf' }} disabled={strength(game) < 3}>
          Move on a rival's turf ({pct(turfOdds(game))} chance)
        </Btn>
        <span className="muted small">Strength {Math.round(strength(game))}: enforcers, militia and rank.</span>
      </div>

      <h4>Private militia</h4>
      {mil ? (
        <>
          <p className="small">
            <strong>{MILITIA[mil.tier].title}</strong> of {MILITIA[mil.tier].men.toLocaleString('en-US')} under {mil.commander}. Costs {fmtMoney(MILITIA[mil.tier].cost)} a year.
            {mil.mission === 'contract' && <> Contracts bring in about {fmtMoney(contractRevenue(game))} a year.</>}
          </p>
          <div className="button-wrap">
            {(Object.keys(MISSIONS) as Mission[]).map((k) => (
              <Btn key={k} {...props} action={{ type: 'militia_mission', mission: k }} primary={mil.mission === k} disabled={mil.mission === k} title={MISSIONS[k].blurb}>
                {MISSIONS[k].label}
              </Btn>
            ))}
          </div>
          <p className="muted small">{MISSIONS[mil.mission].blurb}</p>
        </>
      ) : (
        <p className="muted small">Hired soldiers who guard you, back up your crews, or work abroad as contractors for clean money.</p>
      )}
      <ul className="lux-grid">
        {(Object.keys(MILITIA) as MilitiaTier[]).map((t) => {
          const d = MILITIA[t]
          const problem = militiaProblem(game, t)
          return (
            <li key={t} className="re-card">
              <h4>{d.title}</h4>
              <p className="small">{d.blurb}</p>
              <p className="muted small">
                {d.men.toLocaleString('en-US')} men · {compact(d.cost)} a year · stops {pct(d.protection, 1)} of attacks
              </p>
              {mil?.tier === t ? (
                <Btn {...props} action={{ type: 'set_militia', tier: null }} danger>
                  Disband
                </Btn>
              ) : (
                <Btn {...props} action={{ type: 'set_militia', tier: t }} disabled={!!problem} title={problem ?? undefined}>
                  {problem ?? (mil ? 'Switch to this' : 'Raise it')}
                </Btn>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Money(props: ScreenProps) {
  const { game } = props
  const u = uwOf(game)
  return (
    <>
      <p className="small">
        You have <strong>{fmtMoney(u.dirty)}</strong> in dirty cash. You can spend it on the black market, crews and bribes, but it can't go in the bank until it's laundered. A police raid takes most
        of it.
      </p>
      <ul className="lux-grid">
        {(Object.keys(LAUNDER) as LaunderVia[]).map((v) => {
          const d = LAUNDER[v]
          const amount = launderLimit(game, v)
          return (
            <li key={v} className="re-card">
              <h4>{d.label}</h4>
              <p className="small">{d.blurb}</p>
              <p className="muted small">
                Fee {pct(d.fee)} · up to {compact(amount)} this year
              </p>
              <Btn {...props} action={{ type: 'launder', via: v }} disabled={amount <= 0} primary>
                Clean {compact(amount)}
              </Btn>
            </li>
          )
        })}
      </ul>
      <h4>The police</h4>
      <p className="small">
        Heat {u.heat}: {heatLabel(u.heat).toLowerCase()}. Above 20, the police may raid you each year. Heat cools a little every year, faster with a good lawyer.
      </p>
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'bribe_police' }} disabled={u.heat < 5 || u.dirty + game.money < bribeCost(game)}>
          Pay off a detective ({compact(bribeCost(game))})
        </Btn>
        <span className="muted small">Costs more the hotter you are, from {compact(BRIBE_BASE)}. Cuts heat by 30.</span>
      </div>
    </>
  )
}

export function Underworld(props: ScreenProps & { initialView?: UnderworldView; onClose: () => void }) {
  const { game, onClose } = props
  const [view, setView] = useState<UnderworldView>(props.initialView ?? 'family')
  return (
    <div className="overlay" onClick={onClose}>
      <div className="panel dialog real-estate" onClick={(e) => e.stopPropagation()}>
        <div className="re-top">
          <div>
            <h2>The Underworld</h2>
            <p className="muted small">
              Cash {fmtMoney(game.money)} · Dirty cash {fmtMoney(uwOf(game).dirty)}
            </p>
          </div>
          <button className="btn small ghost" onClick={onClose}>
            Close
          </button>
        </div>
        <nav className="tabs">
          {(
            [
              ['family', 'Gangs & jobs'],
              ['market', 'Black market'],
              ['crew', 'Crews & militia'],
              ['money', 'Dirty money'],
            ] as [UnderworldView, string][]
          ).map(([id, label]) => (
            <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="scroll-area">
          <Header game={game} />
          {view === 'family' && <Family {...props} />}
          {view === 'market' && <Market {...props} />}
          {view === 'crew' && <Crew {...props} />}
          {view === 'money' && <Money {...props} />}
        </div>
      </div>
    </div>
  )
}

export function UnderworldPanel(props: PanelProps) {
  const { game, openUnderworld } = props
  const u = uwOf(game)
  return (
    <div className="panel-grid three">
      <div className="info-card">
        <h4>Gangs & jobs</h4>
        <p className="small">{u.org ? `${rankTitle(u.org)}, ${ORGS[u.org.org].name}` : 'On your own.'}</p>
        <p className="muted small">
          Street cred {u.cred} · {u.jobs} job{u.jobs === 1 ? '' : 's'} pulled
        </p>
        <div className="button-wrap">
          <button className="btn small primary" disabled={inPrison(game)} onClick={() => openUnderworld?.('family')}>
            Find work
          </button>
          <button className="btn small" disabled={inPrison(game)} onClick={() => openUnderworld?.('market')}>
            Black market
          </button>
        </div>
      </div>
      <div className="info-card">
        <h4>Crews & militia</h4>
        <p className="small">
          {crewSize(game) ? `${crewSize(game)} on the crew` : 'No crew.'}
          {u.turf ? ` · ${u.turf} blocks` : ''}
        </p>
        <p className="muted small">{u.militia ? `${MILITIA[u.militia.tier].title} · ${MISSIONS[u.militia.mission].label.toLowerCase()}` : 'No militia.'}</p>
        <div className="button-wrap">
          <button className="btn small" disabled={inPrison(game)} onClick={() => openUnderworld?.('crew')}>
            Manage
          </button>
        </div>
      </div>
      <div className="info-card">
        <h4>Dirty money</h4>
        <p className="small">{fmtMoney(u.dirty)}</p>
        <p className={`small ${u.heat >= 50 ? 'negative' : 'muted'}`}>
          Heat {u.heat}: {heatLabel(u.heat).toLowerCase()}
        </p>
        <div className="button-wrap">
          <button className="btn small" disabled={inPrison(game)} onClick={() => openUnderworld?.('money')}>
            Launder & bribes
          </button>
        </div>
      </div>
    </div>
  )
}

import { useState } from 'react'
import {
  ESSAY_HELP,
  GIFTS,
  MAX_APPS,
  ROUND_LABELS,
  STATUS_LABELS,
  accepted,
  aidAt,
  aidText,
  catalogFor,
  chanceLabel,
  donateProblem,
  enrollProblem,
  essayProblem,
  familyMeans,
  familyShare,
  infoOf,
  interviewProblem,
  interviews,
  kidOdds,
  kidPlanProblem,
  lociProblem,
  oddsAt,
  roundProblem,
  seasonOf,
  seasonProblem,
  stickerFor,
  submitProblem,
  visitProblem,
  type EssayHelp,
  type Round,
} from '../game/admissions'
import type { Relative } from '../game/types'
import { compact, pct, type ScreenProps } from './format'
import { Btn } from './ui'

const COUNTRY: Record<string, string> = { us: 'United States', gb: 'United Kingdom', ca: 'Canada', au: 'Australia', fr: 'France', de: 'Germany', jp: 'Japan', ch: 'Switzerland' }
const rateText = (r: number) => (r >= 100 ? 'open' : `${r < 10 ? r.toFixed(1) : Math.round(r)}% admitted`)

/** The college list, essays, visits, interviews, gifts, early and regular rounds, and decisions. */
export function AdmissionsCard(props: ScreenProps) {
  const { game, run, locked } = props
  const ed = game.education
  const sea = seasonOf(game)
  const why = seasonProblem(game)
  const [pick, setPick] = useState('')
  const [gift, setGift] = useState(GIFTS[1])
  const age = game.character.age
  const showable = !why || sea || (ed.stage === 'high' && age >= 15)
  if (!showable && !ed.admits?.length) return null
  const transfer = ed.stage === 'university'
  const catalog = catalogFor(game)
  const onList = new Set(sea?.list.map((a) => a.school))
  const groups = [...new Set(catalog.map((c) => c.country))]
  const means = familyMeans(game)
  const efc = familyShare(game)
  const early = submitProblem(game, true)
  const regular = submitProblem(game, false)
  const open = !!sea && !sea.closed
  const decided = accepted(game).length > 0
  return (
    <div className="info-card span-3">
      <h4>{transfer ? 'Transfer applications' : 'College applications'}</h4>
      {why && !sea ? (
        <p className="muted small">{why}</p>
      ) : (
        <>
          <p className="small">
            GPA <strong>{(Math.max(0, Math.min(4, Math.round(((ed.grades - 45) / 12) * 10) / 10))).toFixed(1)}</strong>
            {ed.sat ? (
              <>
                {' '}
                · SAT <strong>{ed.sat}</strong>
              </>
            ) : (
              ' · no SAT yet'
            )}{' '}
            · essay {sea?.essay !== undefined ? <strong>{sea.essay}/100</strong> : <span className="negative">not written</span>}
            {sea?.help ? ` (${ESSAY_HELP[sea.help].label.replace('Hire ', '').replace(/^an? /, '')})` : ''} · {sea?.list.length ?? 0}/{MAX_APPS} schools
          </p>
          <p className="muted small">
            Financial aid: {means.independent ? 'you apply as an independent student' : 'your family'} would be expected to pay about <strong>{compact(efc)}</strong> a year. Elite private
            schools cover the rest with grants; public schools give less.
          </p>
          {open && sea!.list.some((a) => a.status === 'draft') && (
            <>
              <h5>Your essay</h5>
              <div className="button-wrap">
                {(Object.keys(ESSAY_HELP) as EssayHelp[]).map((h) => {
                  const w = essayProblem(game, h)
                  return (
                    <Btn key={h} {...props} action={{ type: 'adm_essay', help: h }} disabled={!!w} title={w ?? ESSAY_HELP[h].blurb}>
                      {ESSAY_HELP[h].label}
                      {ESSAY_HELP[h].cost ? ` (${compact(ESSAY_HELP[h].cost)})` : sea?.essay !== undefined ? ' again' : ''}
                    </Btn>
                  )
                })}
              </div>
            </>
          )}
          {!sea?.bound && !sea?.regularDue && (sea?.list.length ?? 0) < MAX_APPS && (
            <div className="button-wrap">
              <select className="select small" value={pick} disabled={locked} onChange={(e) => setPick(e.target.value)}>
                <option value="">Add a school…</option>
                {groups.map((g) => (
                  <optgroup key={g} label={COUNTRY[g] ?? g}>
                    {catalog
                      .filter((c) => c.country === g && !onList.has(c.name))
                      .map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name} · {rateText(c.rate)} · your chance {pct(oddsAt(game, c.name, 'rd', sea).p)}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
              <Btn {...props} action={{ type: 'adm_add', school: pick }} disabled={!pick}>
                Add to my list
              </Btn>
            </div>
          )}
          {sea && sea.list.length > 0 && (
            <table className="classes-table small">
              <thead>
                <tr>
                  <th>School</th>
                  <th>Your chance</th>
                  <th>Round</th>
                  <th>Your price</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {sea.list.map((a) => {
                  const inf = infoOf(a.school)
                  const o = oddsAt(game, a.school, a.round, sea)
                  const aid = a.aid ?? aidAt(game, a.school)
                  const draft = a.status === 'draft'
                  return (
                    <tr key={a.school}>
                      <td>
                        <strong>{a.school}</strong>
                        <div className="muted">
                          {rateText(inf.rate)}
                          {inf.sat ? ` · SAT ${inf.sat}` : ''}
                        </div>
                      </td>
                      <td title={o.notes.join(' · ')}>
                        {draft || a.status === 'submitted' || a.status === 'deferred' ? (
                          <>
                            {pct(o.p)} <span className="muted">{chanceLabel(o.p)}</span>
                            {o.notes.length > 0 && <div className="muted">{o.notes.slice(0, 3).join(' · ')}</div>}
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        {draft ? (
                          <select className="select small" value={a.round} disabled={locked} onChange={(e) => run({ type: 'adm_round', school: a.school, round: e.target.value as Round })}>
                            {(Object.keys(ROUND_LABELS) as Round[]).map((r) => (
                              <option key={r} value={r} disabled={!!roundProblem(game, a.school, r) && r !== a.round}>
                                {ROUND_LABELS[r]}
                              </option>
                            ))}
                          </select>
                        ) : (
                          ROUND_LABELS[a.round]
                        )}
                      </td>
                      <td title={`Sticker ${compact(stickerFor(game, inf))}/yr`}>
                        {a.status === 'accepted' ? <strong>{aidText(aid)}</strong> : <>about {compact(aid.net)}/yr</>}
                        {a.status !== 'accepted' && aid.net < aid.sticker && <div className="muted">sticker {compact(aid.sticker)}</div>}
                      </td>
                      <td className={a.status === 'accepted' ? 'positive' : a.status === 'rejected' || a.status === 'rescinded' ? 'negative' : ''}>{STATUS_LABELS[a.status]}</td>
                      <td>
                        <div className="button-wrap">
                          {draft && (
                            <>
                              {!a.visited && (
                                <Btn {...props} action={{ type: 'adm_visit', school: a.school }} disabled={!!visitProblem(game, a.school)} title={visitProblem(game, a.school) ?? 'Tour campus. Less selective schools track who visits.'}>
                                  Visit
                                </Btn>
                              )}
                              {interviews(a.school) && a.interview === undefined && (
                                <Btn {...props} action={{ type: 'adm_interview', school: a.school }} disabled={!!interviewProblem(game, a.school)}>
                                  Interview
                                </Btn>
                              )}
                              <Btn {...props} action={{ type: 'adm_remove', school: a.school }}>
                                Remove
                              </Btn>
                            </>
                          )}
                          {(draft || a.status === 'submitted' || a.status === 'deferred' || a.status === 'waitlisted') && (
                            <Btn {...props} action={{ type: 'adm_donate', school: a.school, amount: gift }} disabled={!!donateProblem(game, a.school, gift)} title={donateProblem(game, a.school, gift) ?? 'A big gift gets your file a careful read. Not a guarantee.'}>
                              Donate {compact(gift)}
                              {sea.gifts?.[inf.name] ? ` (gave ${compact(sea.gifts[inf.name])})` : ''}
                            </Btn>
                          )}
                          {a.status === 'waitlisted' && (
                            <Btn {...props} action={{ type: 'adm_loci', school: a.school }} disabled={!!lociProblem(game, a.school)}>
                              Send a letter of continued interest
                            </Btn>
                          )}
                          {a.status === 'accepted' && !enrollProblem(game) && (
                            <Btn {...props} primary action={{ type: 'adm_enroll', school: a.school }}>
                              {transfer ? 'Transfer here' : 'Enroll'}
                            </Btn>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          {sea && sea.list.length > 0 && (
            <div className="button-wrap">
              {!sea.earlyDone && !transfer && (
                <Btn {...props} action={{ type: 'adm_submit', early: true }} disabled={!!early} title={early ?? 'Results come back right away (December 15th).'}>
                  Send early applications
                </Btn>
              )}
              {!sea.regularDue && !sea.bound && (
                <Btn {...props} primary action={{ type: 'adm_submit', early: false }} disabled={!!regular} title={regular ?? 'Decisions arrive at your next birthday.'}>
                  Send {sea.earlyDone ? 'regular' : 'all'} applications
                </Btn>
              )}
              <select className="select small" value={gift} disabled={locked} onChange={(e) => setGift(Number(e.target.value))}>
                {GIFTS.map((g) => (
                  <option key={g} value={g}>
                    Gift size: {compact(g)}
                  </option>
                ))}
              </select>
            </div>
          )}
          <p className="muted small">
            {sea?.regularDue
              ? 'Applications are in. Decisions arrive at your next birthday.'
              : sea?.bound
                ? `You're bound to ${sea.bound} (early decision).`
                : decided && enrollProblem(game)
                  ? "You'll choose where to go when you graduate."
                  : 'Early decision is binding but gives the biggest boost. Early action is a smaller boost and you can still choose. A school list should have reaches, targets and safeties.'}
          </p>
        </>
      )}
      {ed.admits && ed.admits.length > 0 && (
        <>
          <h5>Past application seasons</h5>
          <ul className="small plain-list">
            {ed.admits.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

/** For a kid in high school: their dream school, essay help and gifts. */
export function KidCollegeRow(props: ScreenProps & { c: Relative }) {
  const { game, run, locked, c } = props
  const [gift, setGift] = useState(GIFTS[1])
  if (kidPlanProblem(game, c.id)) return null
  const plan = c.collegePlan ?? {}
  const catalog = catalogFor(game)
  return (
    <div className="button-wrap">
      <select className="select small" value={plan.dream ?? ''} disabled={locked} onChange={(e) => run({ type: 'kid_college_plan', personId: c.id, dream: e.target.value })}>
        <option value="">Dream school: none yet</option>
        {catalog.map((x) => (
          <option key={x.name} value={x.name}>
            Dream: {x.name} ({rateText(x.rate)})
          </option>
        ))}
      </select>
      {plan.dream && <span className="small muted">chance about {pct(kidOdds(game, c, plan.dream))}</span>}
      <select
        className="select small"
        value={plan.help ?? ''}
        disabled={locked}
        onChange={(e) => e.target.value && run({ type: 'kid_college_plan', personId: c.id, help: e.target.value as EssayHelp })}
      >
        <option value="">No admissions help</option>
        {(Object.keys(ESSAY_HELP) as EssayHelp[])
          .filter((h) => h !== 'self')
          .map((h) => (
            <option key={h} value={h} disabled={game.money < ESSAY_HELP[h].cost}>
              {ESSAY_HELP[h].label} ({compact(ESSAY_HELP[h].cost)})
            </option>
          ))}
      </select>
      {plan.dream && (
        <>
          <select className="select small" value={gift} disabled={locked} onChange={(e) => setGift(Number(e.target.value))}>
            {GIFTS.map((g) => (
              <option key={g} value={g}>
                {compact(g)}
              </option>
            ))}
          </select>
          <Btn {...props} action={{ type: 'kid_college_plan', personId: c.id, gift: { school: plan.dream, amount: gift } }} disabled={game.money < gift}>
            Donate to {plan.dream}
            {plan.gifts?.[plan.dream] ? ` (gave ${compact(plan.gifts[plan.dream])})` : ''}
          </Btn>
        </>
      )}
    </div>
  )
}

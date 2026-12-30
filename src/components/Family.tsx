import { KidCollegeRow } from './Admissions'
import { useState } from 'react'
import { AmountPick } from './AmountPick'
import { EXEC_ROLES, execTitle } from '../game/business'
import {
  READY,
  TRUSTEES,
  TRUST_AMOUNTS,
  TRUST_RETURN,
  TRUST_TERMS,
  type TrusteeKind,
  driveLabel,
  driveOf,
  giftTax,
  groomOf,
  heirSkill,
  jobProblem,
  trustFor,
  trustProblem,
  type TrustTerms,
  officeTrustee,
} from '../game/heirs'
import type { ExecRole } from '../game/types'
import { ALLOWANCES, KID_SCHOOLS, collegeBill, kidLife, supportOf, type KidSchool } from '../game/family'
import { BUCKET, HOMES, MATCH_LIMIT, PENALTY_AGE, SAVE_RATES, SS_EARLY, SS_FULL, SS_LATE, benefitAt, retirementOf, type HomeChoice } from '../game/retirement'
import { TRAITS } from '../game/social'
import { CARE_HOME_COST, type Care } from '../game/bonds'
import { usedThisYear } from '../game/engine'
import {
  AGENDAS,
  CONSTITUTION_COST,
  CONSULTANTS,
  OFFICES,
  type ConsultantTier,
  contestRisk,
  councilProblem,
  dynastyOf,
  officeCost,
  officeProblem,
  unequalWill,
  type CouncilAgenda,
  type OfficeTier,
} from '../game/dynasty'
import { fmtMoney, people, yearsText } from '../game/util'
import { compact, pct } from './format'
import { Btn } from './ui'
import { EstatePlanning } from './Estate'
import { TrustAndWill } from './Public'
import { KidsSports } from './YouthSports'
import type { PanelProps } from './Panels'

export function FamilyPanel(props: PanelProps) {
  const { game, run, locked } = props
  const spouse = people(game, 'spouse')[0]
  const kids = people(game, 'child')
  const minors = kids.filter((c) => c.age < 18)
  const grown = kids.filter((c) => c.age >= 18)
  const grandkids = people(game, 'grandchild')
  const support = supportOf(game)
  const elders = people(game, 'mother', 'father').filter((p) => p.age >= 70)
  return (
    <div className="panel-grid">
      <div className="info-card">
        <h4>Marriage</h4>
        {spouse ? (
          <p className="small">
            Married to <strong>{spouse.firstName}</strong> for {yearsText(game.character.age - (spouse.since ?? game.character.age))}
            {game.flags[`prenup_${spouse.id}`] ? ', with a prenup' : ', no prenup'}.
          </p>
        ) : (
          <p className="muted small">Not married. Propose from the People tab once you're with someone.</p>
        )}
        {support.length > 0 && (
          <ul className="small plain-list">
            {support.map((x, i) => (
              <li key={i}>
                {x.kind === 'alimony' ? 'Alimony' : 'Child support'} {x.yearly < 0 ? 'to' : 'from'} {x.name}: {fmtMoney(Math.abs(x.yearly))}/yr for {x.yearsLeft} more year
                {x.yearsLeft === 1 ? '' : 's'}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="info-card">
        <h4>Grown kids and grandkids</h4>
        {grown.length === 0 && grandkids.length === 0 && <p className="muted small">None yet.</p>}
        {grown.map((c) => (
          <div key={c.id} className="loan-row">
            <span className="small">
              {c.firstName}, {c.age}
              {c.college ? <span className="muted"> · {c.college}</span> : null}
            </span>
            {collegeBill(game, c) !== null && (
              <Btn {...props} action={{ type: 'kid_college', personId: c.id }} disabled={game.money < collegeBill(game, c)!}>
                Pay for college ({fmtMoney(collegeBill(game, c)!)})
              </Btn>
            )}
          </div>
        ))}
        {grandkids.length > 0 && <p className="small">Grandchildren: {grandkids.map((g) => `${g.firstName} (${g.age})`).join(', ')}</p>}
      </div>
      {game.dynasty?.office ? (
        <div className="info-card">
          <h4>Heirs, trusts and your will</h4>
          <p className="muted small">Your family office runs these now: kids' trust funds, your will, estate planning and heirs are all on Money › Family office.</p>
        </div>
      ) : (
        <>
          <Heirs {...props} />
          <TrustAndWill {...props} />
          <EstatePlanning {...props} />
        </>
      )}
      <Dynasty {...props} />
      <KidsSports {...props} />
      {elders.length > 0 && (
        <div className="info-card">
          <h4>Aging parents</h4>
          {elders.map((p) => (
            <div key={p.id} className="loan-row">
              <span className="small">
                {p.firstName}, {p.age}
              </span>
              <select
                className="select small"
                value={p.care ?? 'none'}
                disabled={locked || usedThisYear(game, { type: 'parent_care', personId: p.id, care: 'none' })}
                onChange={(e) => run({ type: 'parent_care', personId: p.id, care: e.target.value as Care | 'none' })}
              >
                <option value="none">Lives on their own</option>
                <option value="with_you">Lives with you</option>
                <option value="home">Care home ({compact(CARE_HOME_COST)}/yr)</option>
              </select>
            </div>
          ))}
          <p className="muted small">Living with you brings you closer but wears you down. A care home costs money every year.</p>
        </div>
      )}
      <div className="info-card span-2">
        <h4>Raising your kids</h4>
        {minors.length === 0 && <p className="muted small">No kids at home. Try for a baby from the People tab.</p>}
        {minors.map((c) => {
          const k = kidLife(c)
          const away = k.custody === 'ex'
          return (
            <div key={c.id} className="sub-section">
              <p className="small">
                <strong>{c.firstName}</strong>, {c.age}
                <span className="muted">
                  {c.trait ? ` · ${TRAITS[c.trait].label}` : ''}
                  {c.age >= 5 ? ` · grades ${k.grades}` : ''}
                  {k.hobbies.length ? ` · into ${k.hobbies.join(', ')}` : ''}
                  {k.spoiled >= 70 ? ' · spoiled' : ''}
                  {k.custody === 'shared' ? ' · shared custody' : away ? ' · lives with your ex' : ''}
                </span>
              </p>
              {c.age >= 5 && !away && (
                <div className="button-wrap">
                  <select className="select small" value={k.school} disabled={locked} onChange={(e) => run({ type: 'kid_school', personId: c.id, school: e.target.value as KidSchool })}>
                    {(Object.keys(KID_SCHOOLS) as KidSchool[]).map((sc) => (
                      <option key={sc} value={sc}>
                        {KID_SCHOOLS[sc].label}
                        {KID_SCHOOLS[sc].cost ? ` (${compact(KID_SCHOOLS[sc].cost)}/yr)` : ''}
                      </option>
                    ))}
                  </select>
                  <select className="select small" value={k.allowance} disabled={locked} onChange={(e) => run({ type: 'kid_allowance', personId: c.id, amount: Number(e.target.value) })}>
                    {ALLOWANCES.map((a) => (
                      <option key={a} value={a}>
                        {a ? `${fmtMoney(a)}/week allowance` : 'No allowance'}
                      </option>
                    ))}
                  </select>
                  {c.age >= 6 && (
                    <Btn {...props} action={{ type: 'kid_homework', personId: c.id }}>
                      Help with homework
                    </Btn>
                  )}
                  {c.age >= 8 && (
                    <Btn {...props} action={{ type: 'kid_ground', personId: c.id }}>
                      Ground them
                    </Btn>
                  )}
                  {collegeBill(game, c) !== null && (
                    <Btn {...props} action={{ type: 'kid_college', personId: c.id }} disabled={game.money < collegeBill(game, c)!}>
                      Pay for college ({fmtMoney(collegeBill(game, c)!)})
                    </Btn>
                  )}
                </div>
              )}
              {c.age >= 14 && !away && <KidCollegeRow {...props} c={c} />}
            </div>
          )
        })}
        {minors.length > 0 && <p className="muted small">Kids will ask you for things. Saying yes makes them happy now; too many yeses spoils them.</p>}
      </div>
    </div>
  )
}

export function RetirementPanel(props: PanelProps) {
  const { game, run, locked } = props
  const r = retirementOf(game)
  const age = game.character.age
  const bucket = Object.entries(BUCKET)
  return (
    <div className="panel-grid">
      <div className="info-card">
        <h4>Retirement savings</h4>
        <p className="small">
          Balance <strong>{fmtMoney(r.balance)}</strong>
          {r.lastReturn ? (
            <span className="muted">
              {' '}
              · {r.lastReturn >= 0 ? '+' : ''}
              {pct(r.lastReturn, 1)} last year
            </span>
          ) : null}
        </p>
        <div className="button-wrap">
          <select className="select small" value={r.rate} disabled={locked || age < 16} onChange={(e) => run({ type: 'save_rate', rate: Number(e.target.value) })}>
            {SAVE_RATES.map((x) => (
              <option key={x} value={x}>
                {x ? `Save ${pct(x)} of salary` : 'Save nothing'}
              </option>
            ))}
          </select>
          <Btn {...props} action={{ type: 'retire_withdraw', amount: 'all' }} disabled={r.balance <= 0}>
            Cash it out
          </Btn>
        </div>
        <p className="muted small">
          Saved before tax, and your employer matches up to {pct(MATCH_LIMIT)}. Taking money out before {PENALTY_AGE} costs a 10% penalty.
        </p>
      </div>
      <div className="info-card">
        <h4>Social Security</h4>
        {r.claimedAt !== undefined ? (
          <p className="small">
            Paying <strong>{fmtMoney(r.benefit ?? 0)}</strong> a year since age {r.claimedAt}.
          </p>
        ) : r.workYears < 10 ? (
          <p className="muted small">Work 10 years to qualify. You have {r.workYears}.</p>
        ) : (
          <>
            <p className="small">
              At {SS_EARLY}: {fmtMoney(benefitAt(game, SS_EARLY))}/yr · at {SS_FULL}: {fmtMoney(benefitAt(game, SS_FULL))}/yr · at {SS_LATE}: {fmtMoney(benefitAt(game, SS_LATE))}/yr
            </p>
            <Btn {...props} action={{ type: 'claim_ss' }} disabled={age < SS_EARLY} primary>
              {age < SS_EARLY ? `Claim at ${SS_EARLY}+` : `Claim now (${fmtMoney(benefitAt(game, age))}/yr)`}
            </Btn>
            <p className="muted small">Waiting pays more. It starts on its own at {SS_LATE}.</p>
          </>
        )}
      </div>
      <div className="info-card">
        <h4>Where you'll live</h4>
        {age < 60 ? (
          <p className="muted small">Retirement homes open up at 60.</p>
        ) : (
          <div className="button-wrap">
            {(Object.keys(HOMES) as HomeChoice[]).map((h) => (
              <Btn key={h} {...props} action={{ type: 'retire_home', home: h }} disabled={(r.home ?? 'own_home') === h} title={HOMES[h].blurb}>
                {HOMES[h].label}
                {HOMES[h].cost ? ` (${compact(HOMES[h].cost)}/yr)` : ''}
              </Btn>
            ))}
          </div>
        )}
      </div>
      <div className="info-card">
        <h4>Bucket list</h4>
        <p className="muted small">
          {r.bucket.length} of {bucket.length} done.
        </p>
        <div className="button-wrap">
          {bucket.map(([id, b]) => {
            const done = r.bucket.includes(id)
            return (
              <Btn key={id} {...props} action={{ type: 'bucket', id }} disabled={done || age < b.minAge || game.money < b.cost}>
                {done ? '✓ ' : ''}
                {b.label}
                {age < b.minAge ? ` (age ${b.minAge}+)` : b.cost ? ` (${compact(b.cost)})` : ''}
              </Btn>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export function Heirs(props: PanelProps) {
  const { game } = props
  const kids = people(game, 'child').filter((c) => c.alive)
  const [who, setWho] = useState(kids[0]?.id ?? '')
  const [amount, setAmount] = useState(TRUST_AMOUNTS[0])
  const [terms, setTerms] = useState<TrustTerms>('staged')
  const [biz, setBiz] = useState(game.businesses[0]?.id ?? '')
  const [role, setRole] = useState<ExecRole>('coo')
  if (!kids.length || game.character.age < 21) return null
  const child = kids.find((c) => c.id === who) ?? kids[0]
  const trust = trustFor(game, child.id)
  const tWhy = trust ? null : trustProblem(game, child.id, amount)
  const tax = giftTax(game, amount)
  return (
    <div className="info-card span-2">
      <h4>Heirs and trust funds</h4>
      <p className="muted small">
        How you raise them sets how driven they are at 18. Bring grown kids into your companies or mentor them to get them ready to take over, then name a successor. Trusts move money out of your
        estate now, but how they pay out shapes the kid.
      </p>
      <ul className="job-list">
        {kids.map((c) => {
          const t = trustFor(game, c.id)
          const adult = c.age >= 18
          return (
            <li key={c.id}>
              <div className="small">
                <strong>{c.firstName}</strong>, {c.age}
                {game.successor === c.id && <span className="chip new">successor</span>}
                <span className="muted">
                  {adult ? ` · ${driveLabel(driveOf(c))} (${driveOf(c)})` : ''}
                  {adult ? ` · ready to lead ${groomOf(c)}/100` : ''}
                  {c.workAt ? ` · ${c.workAt.role.toUpperCase()} at ${game.businesses.find((b) => b.id === c.workAt!.businessId)?.name ?? 'your company'}` : ''}
                  {t ? ` · trust ${compact(t.balance)} (${TRUST_TERMS[t.terms].label.toLowerCase()}, paid ${compact(t.paidOut)})` : ''}
                </span>
              </div>
              <div className="button-wrap">
                {c.age >= 16 && (
                  <Btn {...props} action={{ type: 'heir_mentor', personId: c.id }}>
                    Mentor
                  </Btn>
                )}
                {adult && game.successor !== c.id && (
                  <Btn {...props} action={{ type: 'heir_successor', personId: c.id }}>
                    Name successor
                  </Btn>
                )}
                {t && (
                  <select
                    className="select small"
                    value={t.trustee ?? 'bank'}
                    disabled={props.locked}
                    title="Who runs the trust"
                    onChange={(e) => props.run({ type: 'trust_trustee', personId: c.id, trustee: e.target.value as TrusteeKind })}
                  >
                    {(Object.keys(TRUSTEES) as TrusteeKind[]).map((k) => (
                      <option key={k} value={k} title={TRUSTEES[k].blurb}>
                        Trustee: {k === 'private' && officeTrustee(game) ? 'Your family office (its own trust company)' : TRUSTEES[k].label}
                        {TRUSTEES[k].fee && !(k === 'private' && officeTrustee(game)) ? ` (${compact(TRUSTEES[k].fee)}/yr)` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <h5>Trust fund</h5>
      <div className="button-wrap">
        <select className="select small" value={child.id} onChange={(e) => setWho(e.target.value)}>
          {kids.map((c) => (
            <option key={c.id} value={c.id}>
              {c.firstName}
            </option>
          ))}
        </select>
        <AmountPick amounts={TRUST_AMOUNTS} value={amount} onChange={setAmount} />
        {!trust && (
          <select className="select small" value={terms} onChange={(e) => setTerms(e.target.value as TrustTerms)}>
            {(Object.keys(TRUST_TERMS) as TrustTerms[]).map((t) => (
              <option key={t} value={t}>
                {TRUST_TERMS[t].label}
              </option>
            ))}
          </select>
        )}
        {trust ? (
          <Btn {...props} action={{ type: 'trust_add', personId: child.id, amount }} disabled={game.money < amount + tax}>
            Add to trust
          </Btn>
        ) : (
          <Btn {...props} action={{ type: 'trust_create', personId: child.id, amount, terms }} disabled={!!tWhy} title={tWhy ?? undefined} primary>
            Set up trust
          </Btn>
        )}
      </div>
      <p className="muted small">
        {trust ? '' : `${TRUST_TERMS[terms].blurb} `}Grows about {Math.round(TRUST_RETURN * 100)}% a year with a bank as trustee; a family member earns less, a private trust company more and can hold
        back payouts from an heir who isn't ready. {tax ? `Gift tax on this: ${fmtMoney(tax)} (you've used up your lifetime exemption).` : 'Under your lifetime gift exemption, so no gift tax.'}
      </p>
      {game.businesses.length > 0 && kids.some((c) => c.age >= 21 && !c.workAt) && (
        <>
          <h5>Bring them into the business</h5>
          <div className="button-wrap">
            <select className="select small" value={child.id} onChange={(e) => setWho(e.target.value)}>
              {kids
                .filter((c) => c.age >= 21 && !c.workAt)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.firstName}
                  </option>
                ))}
            </select>
            <select className="select small" value={biz} onChange={(e) => setBiz(e.target.value)}>
              {game.businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <select className="select small" value={role} onChange={(e) => setRole(e.target.value as ExecRole)}>
              {(Object.keys(EXEC_ROLES) as ExecRole[]).map((r) => (
                <option key={r} value={r}>
                  {(() => {
                    const bb = game.businesses.find((x) => x.id === biz)
                    return bb ? execTitle(bb, r) : EXEC_ROLES[r].title
                  })()}
                </option>
              ))}
            </select>
            <Btn
              {...props}
              action={{ type: 'heir_job', personId: child.id, businessId: biz, role }}
              disabled={!!jobProblem(game, child.id, biz, role)}
              title={jobProblem(game, child.id, biz, role) ?? undefined}
            >
              Give them the job
            </Btn>
          </div>
          <p className="muted small">{jobProblem(game, child.id, biz, role) ?? `They'd start at skill ${heirSkill(child)} and get better every year. CEO needs readiness ${READY}.`}</p>
        </>
      )}
    </div>
  )
}

/** The family office tiers: set one up, switch or close it. */
export function OfficeTiers(props: PanelProps) {
  const { game } = props
  const d = dynastyOf(game)
  return (
    <>
      <h5>Family office</h5>
      <ul className="job-list">
        {(Object.keys(OFFICES) as OfficeTier[]).map((t) => {
          const o = OFFICES[t]
          const why = officeProblem(game, t)
          const mine = d.office?.tier === t
          return (
            <li key={t}>
              <div className="small">
                <strong>{o.label}</strong>
                {mine && <span className="chip new">yours</span>}
                <span className="muted">
                  {' '}
                  · {compact(officeCost(game, t))}/yr · estate tax -{pct(o.estateCut)} · trusts +{pct(o.trustBoost, 1)}/yr
                </span>
                <div className="muted">{o.blurb}</div>
              </div>
              <div className="button-wrap">
                {mine ? (
                  <Btn {...props} action={{ type: 'family_office', tier: null }}>
                    Close
                  </Btn>
                ) : (
                  <Btn {...props} action={{ type: 'family_office', tier: t }} disabled={!!why} title={why ?? undefined}>
                    {d.office ? 'Switch' : 'Set up'}
                  </Btn>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Dynasty(props: PanelProps) {
  const { game } = props
  const [agenda, setAgenda] = useState<CouncilAgenda>('values')
  const kids = people(game, 'child').filter((c) => c.alive)
  if (!kids.length || game.character.age < 30) return null
  const d = dynastyOf(game)
  const risk = contestRisk(game)
  const cWhy = councilProblem(game)
  return (
    <div className="info-card span-2">
      <h4>Family dynasty</h4>
      <p className="muted small">
        Rich families that last for generations run like institutions: a family office manages the money and the estate plan, the family meets once a year, and the rules are written down. Families
        that don't end up fighting over the will in court.
      </p>
      <p className="small">
        Family harmony <strong>{d.harmony}/100</strong>
        {d.constitution ? ' · family constitution in place' : ''}
        {risk.odds > 0 ? ` · ${Math.round(risk.odds * 100)}% chance the will gets contested (about ${compact(risk.cost)} in lawyers)` : ''}
      </p>
      {unequalWill(game) && <p className="small negative">Your will leaves most of it to one heir. The other kids know, and it's wearing on the family.</p>}
      <p className="muted small">Your family office, CIO, wealth managers and private bank are together on Money → Family office.</p>
      <h5>Family council</h5>
      <p className="muted small">{AGENDAS[agenda].blurb}</p>
      <div className="button-wrap">
        <select className="select small" value={agenda} onChange={(e) => setAgenda(e.target.value as CouncilAgenda)}>
          {(Object.keys(AGENDAS) as CouncilAgenda[]).map((a) => (
            <option key={a} value={a}>
              {AGENDAS[a].label}
            </option>
          ))}
        </select>
        <Btn {...props} action={{ type: 'family_council', agenda }} disabled={!!cWhy} title={cWhy ?? undefined}>
          Hold the council
        </Btn>
        {!d.constitution && (
          <Btn {...props} action={{ type: 'family_constitution' }} disabled={game.money < CONSTITUTION_COST}>
            Write a family constitution ({compact(CONSTITUTION_COST)})
          </Btn>
        )}
      </div>
      <h5>Family advisers</h5>
      <ul className="job-list">
        {(Object.keys(CONSULTANTS) as ConsultantTier[]).map((t) => {
          const c = CONSULTANTS[t]
          const mine = d.consultant === t
          return (
            <li key={t}>
              <div className="small">
                <strong>{c.label}</strong>
                {mine && <span className="chip new">yours</span>}
                <span className="muted">
                  {' '}
                  · {compact(c.fee)}/yr · harmony settles near {c.target} · councils +{c.council} · contest odds -{c.contest} pts
                </span>
                <div className="muted">{c.blurb}</div>
              </div>
              <div className="button-wrap">
                <Btn {...props} action={{ type: 'family_consultant', tier: mine ? null : t }}>
                  {mine ? 'End retainer' : d.consultant ? 'Switch' : 'Hire'}
                </Btn>
              </div>
            </li>
          )
        })}
      </ul>
      <label className="check small">
        <input
          type="checkbox"
          checked={!!d.prenupPolicy}
          disabled={props.locked || (!d.prenupPolicy && !game.pros.estate)}
          onChange={(e) => props.run({ type: 'family_prenups', on: e.target.checked })}
        />
        Family policy: every heir signs a prenup before marrying, drafted by your estate attorney{game.pros.estate ? '' : ' (hire one first, under Team & boards, in the Empire tab)'}. Protects the
        family's shares and trusts in a divorce; some heirs resent it.
      </label>
    </div>
  )
}

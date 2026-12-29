import { refiOffer } from '../game/realestate'
import { netIncomeOf } from '../game/accounting'
import { mortgageRate } from '../game/economy'
import { cityOf, costFactor, countryOf, incomeTaxRate, longName } from '../game/places'
import { estatesOf } from '../game/estates'
import { creditLabel, creditOf } from '../game/credit'
import { ACTIVITIES } from '../game/activities'
import { BUSINESSES, investorRep } from '../game/business'
import { CAREERS, CAREERS_BY_ID, FIELD_LABELS, RETIREMENT_AGE, hireChance, jobTitle, missingRequirement, payCap, type Field } from '../game/careers'
import { FOCUS, HOURS, HUSTLES, MAX_HUSTLES, WORK_MOVES, bossMood, focusOf, hoursOf, hustleProblem, hustlesOf, workMoves, type Focus, type HustleId, type Hours } from '../game/worklife'
import { usedThisYear, type Action } from '../game/engine'
import { LOAN_NAMES, homeName, netWorth } from '../game/money'
import { residence } from '../game/realestate'
import { fameLabel, imageLabel } from '../game/fame'
import { SECURITY, itemsValue, richRank, securityOf } from '../game/luxury'
import { workplace } from '../game/offices'
import { OFFICES as POSTS } from '../game/politics'
import { GiftMenu } from './Gifts'
import { INTERACTION_LABELS, RELATION_LABELS, interactionsFor } from '../game/relationships'
import { personLine } from '../game/social'
import { ELECTIVES, SUBJECTS, SUBJECT_IDS, type Elective } from '../game/classes'
import { LOVE_LANGUAGES, PHASE_LABELS, TOPICS, genderLabel, jobLabel, lifeLine, loveLanguage, phaseOf, talkOdds, topMemories, topicsFor } from '../game/bonds'
import { DATING_APPS, appProblem, datesOf, orientations, type DatingAppId } from '../game/romance'
import {
  CLUBS,
  COLLEGES,
  DEGREE_LABELS,
  GRAD_PROGRAMS,
  MAJORS,
  MAX_CLUBS,
  STAGE_LABELS,
  STUDY_ABROAD_COST,
  admissionChance,
  canApplyGrad,
  canApplyUniversity,
  canGoToProm,
  canIntern,
  canTakeGed,
  canTakeSat,
  clubProblem,
  collegeName,
  collegeOf,
  gpa,
  gradeLetter,
  heldMajors,
  popularityOf,
} from '../game/school'
import { schoolFor } from '../game/schoolnames'
import { ATH_NAMES, ATH_SPORTS, isSolo, type AthSport } from '../game/athlete'
import { useState } from 'react'
import { AdmissionsCard } from './Admissions'
import type { LifestyleView } from './Lifestyle'
import { FamilyTree } from './Legacy'
import type { UnderworldView } from './Underworld'
import type { Club, CollegeTier, GameState, GradProgram, Relative, RelationType } from '../game/types'
import { fmtMoney, spouseOrPartner } from '../game/util'
import { LOAN_SHARK } from '../game/business'
import { GambleCard } from './Casino'
import { EmployerCard, EmployerPicker } from './Employers'
import { hasEmployers } from '../game/employers'

export interface PanelProps {
  game: GameState
  run: (a: Action) => void
  /** True while a choice is open or the character is dead. */
  locked: boolean
  openRealEstate?: () => void
  openBusiness?: (view: 'mine' | 'start' | 'stocks' | 'angel' | 'team' | 'bank' | 'golf' | 'realty' | 'wine' | 'spirits') => void
  openLifestyle?: (view: LifestyleView) => void
  openUnderworld?: (view: UnderworldView) => void
  openPlaces?: () => void
  /** Changes that aren't moves, like reading mail. */
  update?: (s: GameState) => void
  /** Switch to another tab. */
  goTo?: (tab: string) => void
}

const pct = (p: number) => `${Math.round(p * 100)}%`

export function ActionButton({
  game,
  run,
  locked,
  action,
  label,
  title,
  disabled,
}: PanelProps & {
  action: Action
  label: string
  title?: string
  disabled?: boolean
}) {
  const used = usedThisYear(game, action)
  return (
    <button className="btn small" disabled={locked || used || disabled} title={title} onClick={() => run(action)}>
      {label}
      {used && <span className="tick"> ✓</span>}
    </button>
  )
}

export function ActivitiesPanel(props: PanelProps) {
  const { game } = props
  const age = game.character.age
  // What you can't do yet is grayed out with the age it opens up; what you've outgrown is hidden.
  return (
    <>
      <div className="button-wrap">
        {ACTIVITIES.filter((a) => a.maxAge === undefined || age <= a.maxAge).map((a) => {
          const tooYoung = age < a.minAge
          const tooOld = a.maxAge !== undefined && age > a.maxAge
          const ages = a.maxAge !== undefined ? `ages ${a.minAge}-${a.maxAge}` : `age ${a.minAge}+`
          return (
            <ActionButton
              key={a.id}
              {...props}
              action={{ type: 'activity', id: a.id }}
              label={tooYoung || tooOld ? `${a.label} (${ages})` : a.label}
              title={a.description}
              disabled={tooYoung || tooOld || (!!a.cost && game.money < a.cost)}
            />
          )
        })}
      </div>
      {age >= 18 && (
        <div className="panel-grid three">
          <GambleCard {...props} />
        </div>
      )}
    </>
  )
}

export function SchoolPanel(props: PanelProps) {
  const { game } = props
  const ed = game.education
  const age = game.character.age
  const uni = ed.stage === 'university'
  const k12 = ed.stage === 'elementary' || ed.stage === 'middle' || ed.stage === 'high'
  const [sport, setSport] = useState<AthSport>('basketball')
  const lock = (ok: boolean, why: string) => (ok ? undefined : why)
  const Life = ({ action, label, why }: { action: Action; label: string; why?: string }) => (
    <ActionButton {...props} action={action} label={why ? `${label} (${why})` : label} disabled={!!why} title={why} />
  )
  return (
    <div className="panel-grid three">
      {k12 && game.classes && <ClassesCard {...props} />}
      <AdmissionsCard {...props} />
      <div className="info-card">
        <h4>{ed.stage ? (uni ? collegeName(game) : STAGE_LABELS[ed.stage]) : 'Not in school'}</h4>
        {ed.stage ? (
          <>
            <p>
              Grades: <strong>{gradeLetter(ed.grades)}</strong> <span className="muted">(GPA {gpa(ed.grades).toFixed(1)})</span>
            </p>
            {ed.major && uni && <p className="muted small">Major: {MAJORS[ed.major]}</p>}
            {ed.gradProgram && <p className="muted small">{GRAD_PROGRAMS[ed.gradProgram].label}</p>}
            <p className="muted small">
              Year {ed.yearsInStage + 1}
              {game.flags.private_school && k12 ? ' · private school' : ''}
              {ed.greek ? ' · Greek life' : ''}
              {ed.suspensions ? ` · ${ed.suspensions} suspension${ed.suspensions > 1 ? 's' : ''} (3 = expelled)` : ''}
            </p>
            <div className="stat-head small">
              <span>Popularity</span>
              <span>{popularityOf(game)}%</span>
            </div>
            <div className="bar thin">
              <div className="bar-fill relation" style={{ width: `${popularityOf(game)}%` }} />
            </div>
          </>
        ) : (
          <p className="muted small">{age < 5 ? 'School starts at age 5.' : 'Go back to school any time.'}</p>
        )}
        <p className="muted small">
          {ed.degrees.length ? ed.degrees.map((d) => DEGREE_LABELS[d]).join(' · ') : 'No diploma yet'}
          {heldMajors(game).length
            ? ` (${heldMajors(game)
                .map((m) => MAJORS[m])
                .join(', ')})`
            : ''}
          {game.flags.honorary_degree ? ' · Honorary doctorate' : ''}
          {ed.sat ? ` · SAT ${ed.sat}` : ''}
          {ed.honors?.length ? ` · ${ed.honors.join(', ')}` : ''}
          {ed.internships ? ` · ${ed.internships} internship${ed.internships > 1 ? 's' : ''}` : ''}
        </p>
        <div className="button-wrap">
          {canApplyUniversity(game) &&
            (['elite', 'state', 'community', 'online'] as CollegeTier[])
              .filter((t) => t !== 'community' || (!ed.degrees.includes('associate') && !ed.degrees.includes('bachelor')))
              .map((t) => (
                <ActionButton
                  key={t}
                  {...props}
                  action={{ type: 'apply_university', tier: t }}
                  label={
                    t === 'community'
                      ? 'Enroll at community college'
                      : t === 'online'
                        ? 'Enroll in online college (keep your job)'
                        : `Apply${ed.degrees.includes('bachelor') ? ' for a second bachelor’s' : ''} to ${schoolFor(game, t)} (${t === 'elite' ? 'elite' : 'state school'}, ${pct(admissionChance(game, t))})`
                  }
                  title={`${COLLEGES[t].blurb} ${fmtMoney(COLLEGES[t].tuition)} a year.`}
                />
              ))}
          {(Object.keys(GRAD_PROGRAMS) as GradProgram[])
            .filter((p) => canApplyGrad(game, p))
            .map((p) => (
              <ActionButton
                key={p}
                {...props}
                action={{ type: 'apply_grad', program: p }}
                label={`Apply to ${GRAD_PROGRAMS[p].label}`}
                title={`${GRAD_PROGRAMS[p].years} years · ${GRAD_PROGRAMS[p].tuition ? `${fmtMoney(GRAD_PROGRAMS[p].tuition)} a year` : 'tuition paid by the school'}`}
              />
            ))}
          {canTakeGed(game) && <ActionButton {...props} action={{ type: 'ged' }} label="Take the GED" />}
          {(uni || ed.stage === 'grad_school' || (ed.stage === 'high' && age >= 16)) && <ActionButton {...props} action={{ type: 'drop_out' }} label="Drop out" />}
        </div>
      </div>
      {!ed.stage && age >= 18 ? (
        <div className="info-card">
          <h4>School life</h4>
          <p className="muted small">You're not in school. Enroll above and classes, clubs, parties and the rest of school life come back.</p>
        </div>
      ) : (
        <div className="info-card">
          <h4>School life</h4>
          <div className="button-wrap">
            <Life action={{ type: 'activity', id: 'study' }} label="Study hard" why={lock(!!ed.stage && age >= 6, ed.stage ? 'age 6+' : 'not in school')} />
            <Life action={{ type: 'tutor' }} label={age < 18 ? 'Ask for a tutor' : 'Hire a tutor ($3,000)'} why={lock(!!ed.stage, 'not in school')} />
            <Life action={{ type: 'hang_out' }} label="Hang out with classmates" why={lock(!!ed.stage && age >= 6, ed.stage ? 'age 6+' : 'not in school')} />
            <Life action={{ type: 'skip_class' }} label="Skip class" why={lock(!!ed.stage && age >= 8, ed.stage ? 'age 8+' : 'not in school')} />
            <Life action={{ type: 'cheat_test' }} label="Cheat on a test" why={lock(!!ed.stage && age >= 8, ed.stage ? 'age 8+' : 'not in school')} />
            <Life
              action={{ type: 'run_president' }}
              label={uni ? 'Run for student body president' : 'Run for class president'}
              why={lock(!!ed.stage && age >= 11, ed.stage ? 'age 11+' : 'not in school')}
            />
            <Life action={{ type: 'prom' }} label="Go to prom" why={lock(canGoToProm(game), 'high school, 16+')} />
            <Life action={{ type: 'sat' }} label={ed.sat ? 'Retake the SAT' : 'Take the SAT'} why={lock(canTakeSat(game), 'age 16+')} />
            <Life
              action={{ type: 'private_school' }}
              label="Ask to go to private school"
              why={lock(k12 && !game.flags.private_school, game.flags.private_school ? 'already there' : 'grade school only')}
            />
            <Life action={{ type: 'internship' }} label="Get a summer internship" why={lock(canIntern(game), 'university, 2nd year+')} />
            <Life
              action={{ type: 'greek' }}
              label={game.character.gender === 'male' ? 'Rush a fraternity' : 'Rush a sorority'}
              why={lock(uni && !ed.greek && collegeOf(game) !== 'community', ed.greek ? 'already in' : 'university only')}
            />
            <Life
              action={{ type: 'study_abroad' }}
              label={`Study abroad (${fmtMoney(STUDY_ABROAD_COST)})`}
              why={lock(uni && game.money >= STUDY_ABROAD_COST, uni ? 'not enough money' : 'university only')}
            />
          </div>
        </div>
      )}
      <div className="info-card">
        {(ed.stage || age < 18) && (
          <>
            <h4>
              Clubs{' '}
              <span className="muted small">
                ({ed.clubs?.length ?? 0}/{MAX_CLUBS})
              </span>
            </h4>
            <div className="button-wrap">
              {(Object.keys(CLUBS) as Club[]).map((c) => {
                const member = ed.clubs?.includes(c)
                const why = member ? null : clubProblem(game, c)
                return member ? (
                  <ActionButton key={c} {...props} action={{ type: 'quit_club', club: c }} label={`Quit ${CLUBS[c].label.toLowerCase()}`} title={CLUBS[c].blurb} />
                ) : (
                  <ActionButton
                    key={c}
                    {...props}
                    action={{ type: 'join_club', club: c }}
                    label={why && why !== `${MAX_CLUBS} clubs at most` ? `${CLUBS[c].label} (${why.toLowerCase()})` : CLUBS[c].label}
                    title={CLUBS[c].blurb}
                    disabled={!!why}
                  />
                )
              })}
            </div>
          </>
        )}
        <h4>Sports team</h4>
        {game.athlete && game.athlete.stage !== 'retired' ? (
          <p className="small">
            {ATH_NAMES[game.athlete.sport]} · skill {game.athlete.skill}{' '}
            <button className="link-button" onClick={() => props.goTo?.('sports')}>
              open Sports
            </button>
          </p>
        ) : (
          <div className="button-wrap">
            <select className="select small" value={sport} onChange={(e) => setSport(e.target.value as AthSport)}>
              {ATH_SPORTS.map((x) => (
                <option key={x} value={x}>
                  {ATH_NAMES[x]}
                </option>
              ))}
            </select>
            <Life action={{ type: 'try_out', sport }} label={isSolo(sport) ? 'Join a club' : 'Try out'} why={lock(age >= 8, 'age 8+')} />
          </div>
        )}
      </div>
    </div>
  )
}

const letterOf = (g: number) => (g >= 90 ? 'A' : g >= 80 ? 'B' : g >= 70 ? 'C' : g >= 60 ? 'D' : 'F')

function ClassesCard(props: PanelProps) {
  const { game, run, locked } = props
  const c = game.classes!
  const high = game.education.stage === 'high'
  return (
    <div className="info-card span-3">
      <h4>Classes</h4>
      <table className="classes-table small">
        <thead>
          <tr>
            <th>Subject</th>
            <th>Grade</th>
            <th>Teacher</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {SUBJECT_IDS.map((id) => (
            <tr key={id}>
              <td>{SUBJECTS[id].label}</td>
              <td>
                <strong className={c.grades[id] >= 80 ? 'positive' : c.grades[id] < 60 ? 'negative' : ''}>{letterOf(c.grades[id])}</strong> <span className="muted">{c.grades[id]}</span>
              </td>
              <td>
                {c.teachers[id].name} <span className="muted">· {c.teachers[id].mood >= 70 ? 'likes you' : c.teachers[id].mood < 35 ? 'not a fan' : 'neutral'}</span>
              </td>
              <td className="button-wrap">
                <ActionButton {...props} action={{ type: 'study_subject', subject: id }} label="Study" />
                <ActionButton {...props} action={{ type: 'suck_up', subject: id }} label="Win them over" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {high && (
        <div className="loan-row">
          <span className="small">Elective</span>
          <select
            className="select small"
            value={c.elective ?? ''}
            disabled={locked || usedThisYear(game, { type: 'pick_elective', elective: null })}
            onChange={(e) => run({ type: 'pick_elective', elective: (e.target.value || null) as Elective | null })}
          >
            <option value="">None</option>
            {(Object.keys(ELECTIVES) as Elective[]).map((e) => (
              <option key={e} value={e}>
                {ELECTIVES[e].label} · {ELECTIVES[e].blurb}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  )
}

export function WorkPanel(props: PanelProps) {
  const { game } = props
  const job = game.job
  const career = job ? CAREERS_BY_ID[job.careerId] : undefined
  // Jobs you can get first, best paid at the top; locked ones after, so you can see what to aim for.
  const [field, setField] = useState<Field | 'open' | 'all'>('open')
  const [picking, setPicking] = useState<string | null>(null)
  const all = CAREERS.filter((c) => !c.hidden && c.id !== job?.careerId && (c.minAge ?? 18) <= game.character.age + 2).map((c) => ({ c, why: missingRequirement(game, c) }))
  const fields = (Object.keys(FIELD_LABELS) as Field[]).filter((f) => all.some(({ c }) => c.field === f))
  const openings = all
    .filter(({ c, why }) => (field === 'open' ? !why : field === 'all' ? true : c.field === field))
    .sort((a, b) => Number(!!a.why) - Number(!!b.why) || b.c.ladder[0].salary - a.c.ladder[0].salary)
  return (
    <div className="panel-grid">
      <div className="info-card">
        {job && career ? (
          <>
            <h4>{jobTitle(job)}</h4>
            <p>
              {job.businessId ? 'Paid by the company' : `${fmtMoney(job.salary)}/yr`} <span className="muted">· {career.name}</span>
            </p>
            {job.employer && <EmployerCard {...props} job={job} />}
            <div className="stat-head small">
              <span>Performance</span>
              <span>{job.performance}%</span>
            </div>
            <div className="bar thin">
              <div className={`bar-fill ${job.performance >= 60 ? 'high' : job.performance >= 30 ? 'mid' : 'low'}`} style={{ width: `${job.performance}%` }} />
            </div>
            <p className="muted small">
              {job.yearsAtLevel} yr in this role{job.employer ? '' : ` · ${job.level < career.ladder.length - 1 ? `Next: ${career.ladder[job.level + 1].title}` : 'Top of the ladder'}`}
              {job.salary >= payCap(game, job) ? ' · top of the pay band' : ''}
              {job.remote ? ' · remote' : ''}
            </p>
            {job.boss && (
              <p className="small">
                Boss: <strong>{job.boss.name}</strong> <span className="muted">{bossMood(job.boss.mood)}</span>
              </p>
            )}
            <div className="work-settings">
              <label className="small">
                <span className="muted">Hours</span>
                <select
                  className="select small"
                  value={hoursOf(job)}
                  disabled={props.locked}
                  onChange={(e) => props.run({ type: 'job_hours', hours: e.target.value as Hours })}
                  title={HOURS[hoursOf(job)].blurb}
                >
                  {(Object.keys(HOURS) as Hours[]).map((h) => (
                    <option key={h} value={h}>
                      {HOURS[h].label}
                    </option>
                  ))}
                </select>
              </label>
              {!job.freelance && (
                <label className="small">
                  <span className="muted">Focus</span>
                  <select
                    className="select small"
                    value={focusOf(job)}
                    disabled={props.locked}
                    onChange={(e) => props.run({ type: 'job_focus', focus: e.target.value as Focus })}
                    title={FOCUS[focusOf(job)].blurb}
                  >
                    {(Object.keys(FOCUS) as Focus[]).map((f) => (
                      <option key={f} value={f}>
                        {FOCUS[f].label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <p className="muted small">
              {HOURS[hoursOf(job)].blurb} {!job.freelance && FOCUS[focusOf(job)].blurb}
            </p>
            <div className="button-wrap">
              {workMoves(game).map((m) => (
                <ActionButton key={m} {...props} action={{ type: 'work_move', move: m }} label={WORK_MOVES[m].label} title={WORK_MOVES[m].blurb} disabled={m === 'course' && game.money < 1_500} />
              ))}
              {!job.freelance && <ActionButton {...props} action={{ type: 'promotion' }} label="Ask for a promotion" />}
              {game.character.age >= RETIREMENT_AGE && job.yearsInCareer >= 5 && <ActionButton {...props} action={{ type: 'retire' }} label="Retire" />}
              <ActionButton {...props} action={{ type: 'quit_job' }} label="Quit" />
            </div>
          </>
        ) : (
          <>
            <h4>{game.pension ? 'Retired' : 'Unemployed'}</h4>
            {game.pension > 0 && <p className="muted">Pension: {fmtMoney(game.pension)}/yr</p>}
            {!game.pension && <p className="muted">Apply for a job from the list. You can apply to each once a year.</p>}
          </>
        )}
      </div>
      <div className="job-browser">
        <div className="chip-row">
          <button className={`filter-chip${field === 'open' ? ' active' : ''}`} onClick={() => setField('open')}>
            Open to me ({all.filter((o) => !o.why).length})
          </button>
          <button className={`filter-chip${field === 'all' ? ' active' : ''}`} onClick={() => setField('all')}>
            All jobs
          </button>
          {fields.map((f) => (
            <button key={f} className={`filter-chip${field === f ? ' active' : ''}`} onClick={() => setField(f)}>
              {FIELD_LABELS[f]}
            </button>
          ))}
        </div>
        {openings.length === 0 && <p className="muted small">Nothing open here yet. Check the other fields to see what each job needs.</p>}
        <ul className="job-list">
          {openings.map(({ c, why }) => {
            return (
              <li key={c.id} className={why ? 'locked' : ''}>
                <div>
                  <strong>{c.ladder[0].title}</strong>
                  <span className="muted small">
                    {' '}
                    · {fmtMoney(c.ladder[0].salary)}/yr
                    {c.partTime ? ' · part-time' : ''}
                  </span>
                  <div className="muted small">{why ?? `${pct(hireChance(game, c))} chance to get hired${!c.partTime && game.character.age >= 18 ? ' · interview first' : ''}`}</div>
                </div>
                {hasEmployers(c.id) && !why && game.character.age >= 18 ? (
                  <button className="btn small" onClick={() => setPicking(picking === c.id ? null : c.id)}>
                    {picking === c.id ? 'Hide employers' : 'See who’s hiring'}
                  </button>
                ) : (
                  <ActionButton {...props} action={{ type: 'apply_job', careerId: c.id }} label="Apply" disabled={!!why} />
                )}
                {picking === c.id && <EmployerPicker {...props} careerId={c.id} />}
              </li>
            )
          })}
        </ul>
      </div>
      {game.character.age >= 10 && <Hustles {...props} />}
    </div>
  )
}

function Hustles(props: PanelProps) {
  const { game } = props
  const mine = hustlesOf(game)
  return (
    <div className="info-card span-2">
      <h4>Side hustles</h4>
      <p className="muted small">Up to {MAX_HUSTLES} at once. They pay a little more each year as they grow, and eat into your free time.</p>
      <ul className="job-list">
        {(Object.keys(HUSTLES) as HustleId[])
          .filter((id) => HUSTLES[id].minAge <= game.character.age + 2)
          .map((id) => {
            const h = HUSTLES[id]
            const run = mine.find((x) => x.id === id)
            const why = run ? null : hustleProblem(game, id)
            return (
              <li key={id} className={why && !run ? 'locked' : ''}>
                <div>
                  <strong>{h.label}</strong>
                  {run && <span className="positive small"> · running, level {run.level}</span>}
                  <div className="muted small">
                    {h.blurb} {why ? `· ${why}` : `· ${fmtMoney(Math.max(0, h.pay[0]))}-${fmtMoney(h.pay[1])}/yr`}
                  </div>
                </div>
                {run ? (
                  <ActionButton {...props} action={{ type: 'stop_hustle', hustle: id }} label="Stop" />
                ) : (
                  <ActionButton {...props} action={{ type: 'start_hustle', hustle: id }} label={h.start ? `Start (${fmtMoney(h.start)})` : 'Start'} disabled={!!why} />
                )}
              </li>
            )
          })}
      </ul>
    </div>
  )
}

export function MoneyPanel(props: PanelProps) {
  const { game } = props
  const adult = game.character.age >= 18
  const home = residence(game)
  const rentals = game.properties.filter((p) => p.use === 'rental')
  return (
    <div className="panel-grid">
      <div className="info-card">
        <h4>{homeName(game)}</h4>
        {home && game.home.kind !== 'parents' && (
          <p className="muted small">
            {home.beds ? `${home.beds} bed · ` : ''}
            {home.baths} bath · {home.sqft.toLocaleString('en-US')} sqft
            {game.home.kind === 'renting' ? ` · rent ${fmtMoney((game.home.rent ?? 0) / 12)}/mo` : ''}
          </p>
        )}
        <p>
          Net worth: <strong>{fmtMoney(netWorth(game))}</strong>
        </p>
        <p className="muted small">
          {game.lastYear.income || game.lastYear.expenses ? `Last year: +${fmtMoney(game.lastYear.income)} in, -${fmtMoney(game.lastYear.expenses)} out` : 'No money came in or went out last year.'}
        </p>
        {game.properties.length > 0 && (
          <p className="muted small">
            {game.properties.length} propert
            {game.properties.length === 1 ? 'y' : 'ies'} · {rentals.length} rented out
          </p>
        )}
        <div className="button-wrap">
          <button className="btn small primary" onClick={props.openRealEstate}>
            {adult ? 'Real estate' : 'Browse homes'}
          </button>
          {adult && game.home.kind !== 'parents' && <ActionButton {...props} action={{ type: 'move_to_parents' }} label="Move back with parents" />}
        </div>
      </div>
      <div className="info-card">
        <h4>{longName(cityOf(game))}</h4>
        <p className="muted small">
          {countryOf(cityOf(game)).name} · income tax {Math.round(incomeTaxRate(game) * 1000) / 10}% · cost of living {costFactor(game) >= 1.4 ? 'high' : costFactor(game) >= 0.85 ? 'average' : 'low'}
        </p>
        <div className="button-wrap">
          <button className="btn small" onClick={props.openPlaces}>
            {adult ? 'Move or see taxes' : 'About your hometown'}
          </button>
        </div>
      </div>
      <div className="info-card">
        <h4>Loans</h4>
        {game.loans.length === 0 && <p className="muted small">No debt.</p>}
        {game.loans.map((l) => (
          <div key={l.id} className="loan-row">
            <span className="small">
              {LOAN_NAMES[l.kind]}
              {l.propertyId ? ` (${game.properties.find((p) => p.id === l.propertyId)?.address ?? ''})` : ''}: {fmtMoney(l.balance)}
              {l.payment ? <span className="muted"> · {fmtMoney(l.payment / 12)}/mo</span> : null}
            </span>
            <span className="row-buttons">
              {refiOffer(game, l.id) && (
                <ActionButton
                  {...props}
                  action={{ type: 'refinance', loanId: l.id }}
                  label={`Refinance to ${(refiOffer(game, l.id)!.rate * 100).toFixed(2)}%`}
                  title={`Closing costs ${fmtMoney(refiOffer(game, l.id)!.fee)}; new payment ${fmtMoney(refiOffer(game, l.id)!.payment / 12)}/mo.`}
                  disabled={game.money < refiOffer(game, l.id)!.fee}
                />
              )}
              <ActionButton {...props} action={{ type: 'pay_loan', loanId: l.id }} label="Pay off" disabled={game.money < l.balance} />
            </span>
          </div>
        ))}
        {adult && game.loans.length > 0 && (
          <p className="muted small">
            Home loans today: {(mortgageRate(game) * 100).toFixed(2)}% before your credit.{' '}
            {game.loans.some((l) => l.rate) ? `Yours: ${game.loans.filter((l) => l.rate && l.kind !== 'shark').map((l) => (l.rate * 100).toFixed(2) + '%').join(', ')}.` : ''}
          </p>
        )}
        {!adult && <p className="muted small">You live with your parents until you're 18.</p>}
        {adult && !game.loans.some((l) => l.kind === 'shark') && (
          <div className="loan-row">
            <span className="small muted">Need fast cash? Vinnie lends at 35%, no paperwork, very persuasive collectors.</span>
            {LOAN_SHARK.amounts.map((a) => (
              <ActionButton key={a} {...props} action={{ type: 'loan_shark', amount: a }} label={`Borrow ${fmtMoney(a)}`} />
            ))}
          </div>
        )}
        {adult && (
          <p className="muted small">
            Credit score {creditOf(game).score} ({creditLabel(creditOf(game).score).toLowerCase()}){' '}
            <button className="link-button" onClick={() => props.goTo?.('portfolio')}>
              details
            </button>
          </p>
        )}
      </div>
    </div>
  )
}

export function BusinessPanel(props: PanelProps) {
  const { game, openBusiness } = props
  return (
    <div className="panel-grid three">
      <div className="info-card">
        <h4>Your businesses</h4>
        {game.businesses.length === 0 && <p className="muted small">You don't own a business yet.</p>}
        {game.businesses.map((b) => (
          <p key={b.id} className="small">
            <strong>{b.name}</strong> {b.listing && <span className="ticker">{b.listing.ticker}</span>}
            <span className="muted">
              {' '}
              · {BUSINESSES[b.type].name} ·{' '}
              {b.hired ? `you're the CEO, ${b.ownership < 0.01 ? (b.ownership * 100).toFixed(2) + '%' : pct(b.ownership)} yours` : `${Math.round(b.ownership * 100)}% yours`} · net income{' '}
              {fmtMoney(netIncomeOf(b))}
            </span>
          </p>
        ))}
        {game.holdings?.golf && (
          <p className="small">
            <strong>{game.holdings.golf.name}</strong>
            <span className="muted"> · {estatesOf(game).golf.filter((c) => c.held).length} golf courses</span>
          </p>
        )}
        {game.holdings?.realty && (
          <p className="small">
            <strong>{game.holdings.realty.name}</strong>
            <span className="muted">
              {' '}
              · {game.properties.filter((p) => p.llc?.held).length} properties{game.holdings.realty.mgmt ? ` · manages ${game.holdings.realty.mgmt.clients} outside buildings` : ''}
            </span>
          </p>
        )}
        {game.holdings?.wine && (
          <p className="small">
            <strong>{game.holdings.wine.name}</strong>
            <span className="muted"> · {game.wine?.vineyards.filter((v) => v.held).length ?? 0} vineyards</span>
          </p>
        )}
        {game.holdings?.spirits && (
          <p className="small">
            <strong>{game.holdings.spirits.name}</strong>
            <span className="muted"> · {game.spirits?.distilleries.filter((d) => d.held).length ?? 0} distilleries</span>
          </p>
        )}
        <p className="muted small">Investor reputation {investorRep(game)}/100</p>
        <div className="button-wrap">
          {game.businesses.length > 0 && (
            <button className="btn small primary" onClick={() => openBusiness?.('mine')}>
              Run my businesses
            </button>
          )}
          <button className={`btn small${game.businesses.length ? '' : ' primary'}`} onClick={() => openBusiness?.('start')}>
            Start a business
          </button>
          <button className="btn small" onClick={() => openBusiness?.('golf')}>
            Golf
          </button>
          <button className="btn small" onClick={() => openBusiness?.('wine')}>
            Vineyards
          </button>
          <button className="btn small" onClick={() => openBusiness?.('spirits')}>
            Distilleries
          </button>
          <button className="btn small" onClick={() => openBusiness?.('realty')}>
            Real estate company
          </button>
        </div>
      </div>
      <div className="info-card">
        <h4>Team & boards</h4>
        <p className="small">
          {(['lawyer', 'accountant', 'advisor', 'broker'] as const).filter((r) => game.pros[r]).length
            ? (['lawyer', 'accountant', 'advisor', 'broker'] as const)
                .filter((r) => game.pros[r])
                .map((r) => `${game.pros[r]!.name} (${r})`)
                .join(', ')
            : 'No lawyer, accountant or advisor yet.'}
        </p>
        <p className="muted small">
          {game.boardSeats.length ? `On ${game.boardSeats.length} board${game.boardSeats.length > 1 ? 's' : ''}: ${game.boardSeats.map((x) => x.ticker).join(', ')}` : 'No board seats.'}
          {game.managed.balance > 0 ? ` · Advisor manages ${fmtMoney(game.managed.balance)}` : ''}
        </p>
        <div className="button-wrap">
          <button className="btn small" onClick={() => openBusiness?.('team')}>
            Manage your team
          </button>
        </div>
      </div>
    </div>
  )
}

const GROUPS: { title: string; relations: RelationType[] }[] = [
  { title: 'Love', relations: ['spouse', 'partner'] },
  { title: 'Family', relations: ['child', 'mother', 'father', 'guardian', 'sibling', 'grandparent', 'aunt_uncle'] },
  { title: 'Friends', relations: ['friend'] },
  { title: 'Classmates', relations: ['classmate'] },
  { title: 'Coworkers', relations: ['coworker'] },
  { title: 'Neighbors', relations: ['neighbor'] },
  { title: 'Enemies', relations: ['enemy'] },
  { title: 'Exes', relations: ['ex'] },
]

export function PeoplePanel(props: PanelProps) {
  const { game } = props
  const age = game.character.age
  return (
    <div className="people-panel">
      <div className="button-wrap">
        <ActionButton {...props} action={{ type: 'make_friend' }} label={age < 5 ? 'Make a friend (age 5+)' : 'Go meet people'} disabled={age < 5} />
        <ActionButton {...props} action={{ type: 'find_date' }} label={age < 15 ? 'Find a date (age 15+)' : 'Find a date'} disabled={age < 15 || !!spouseOrPartner(game)} />
      </div>
      {age >= 12 && <LoveLife {...props} />}
      {GROUPS.map((g) => {
        const list = game.family
          .filter((r) => g.relations.includes(r.relation))
          .sort((a, b) => g.relations.indexOf(a.relation) - g.relations.indexOf(b.relation) || Number(b.alive) - Number(a.alive) || b.closeness - a.closeness)
        if (!list.length) return null
        return (
          <section key={g.title}>
            <h4 className="people-group">
              {g.title} <span className="muted small">({list.length})</span>
            </h4>
            <ul className="people-list">
              {list.map((p) => (
                <PersonRow key={p.id} {...props} person={p} />
              ))}
            </ul>
          </section>
        )
      })}
      <FamilyTree game={game} />
    </div>
  )
}

/** Who you're into, and the apps for finding them. */
function LoveLife(props: PanelProps) {
  const { game } = props
  const me = game.character.gender
  const current = datesOf(game)
  return (
    <div className="love-life">
      <div className="love-row">
        <span className="muted small">Sexuality</span>
        <div className="chip-row">
          {orientations(me).map((o) => (
            <button
              key={o.dates}
              className={`filter-chip${current === o.dates ? ' active' : ''}`}
              disabled={props.locked || current === o.dates || usedThisYear(game, { type: 'set_orientation', dates: o.dates })}
              onClick={() => props.run({ type: 'set_orientation', dates: o.dates })}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
      {game.character.age >= 18 && (
        <div className="love-row">
          <span className="muted small">Dating apps</span>
          <div className="button-wrap">
            {(Object.keys(DATING_APPS) as DatingAppId[]).map((id) => {
              const why = appProblem(game, id)
              return (
                <ActionButton
                  key={id}
                  {...props}
                  action={{ type: 'dating_app', app: id }}
                  label={why ? `${DATING_APPS[id].label} (${why.toLowerCase()})` : DATING_APPS[id].label}
                  title={DATING_APPS[id].blurb}
                  disabled={!!why}
                />
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function PersonRow(props: PanelProps & { person: Relative }) {
  const { person: p, game } = props
  const [talking, setTalking] = useState(false)
  const [gifting, setGifting] = useState(false)
  const actions = interactionsFor(game, p).filter((k) => k !== 'gift')
  const canGift = interactionsFor(game, p).includes('gift')
  const topics = topicsFor(game, p)
  const enemy = p.relation === 'enemy'
  const level = enemy ? 'low' : p.closeness >= 60 ? 'high' : p.closeness >= 30 ? 'mid' : 'low'
  const extra = personLine(p)
  const life = p.alive ? lifeLine(p, true) : ''
  const job = jobLabel(game, p)
  const phase = p.alive ? phaseOf(game, p) : null
  const memories = topMemories(p)
  return (
    <li className={p.alive && !p.blocked ? '' : 'deceased'}>
      <div className="person-head">
        <span>
          <strong>
            {p.firstName} {p.lastName}
          </strong>{' '}
          <span className="muted small">
            {p.relation === 'ex' && p.exWas === 'spouse' ? 'Ex-spouse' : RELATION_LABELS[p.relation]} · {genderLabel(p)} · {p.alive ? `age ${p.age}` : 'deceased'}
            {job ? ` · ${job}` : ''}
            {p.blocked ? ' · blocked' : ''}
            {extra ? ` · ${extra}` : ''}
            {p.income && (p.relation === 'spouse' || p.relation === 'partner') ? ` · earns ${fmtMoney(p.income)}` : ''}
          </span>
        </span>
      </div>
      {(life || phase) && (
        <div className="muted small">
          {phase && <span className={`phase phase-${phase}`}>{PHASE_LABELS[phase]}</span>}
          {phase && p.knowsLanguage ? ` · feels loved through ${LOVE_LANGUAGES[loveLanguage(p)].toLowerCase()}` : ''}
          {phase && life ? ' · ' : ''}
          {life}
          {p.care ? ` · ${p.care === 'home' ? 'in a care home' : 'lives with you'}` : ''}
        </div>
      )}
      {p.alive && memories.length > 0 && (
        <div className="memories small">
          {memories.map((m, i) => (
            <span key={i} className={m.weight > 0 ? 'memory good' : 'memory bad'} title={`From age ${m.age}`}>
              “{m.text}”
            </span>
          ))}
        </div>
      )}
      {p.alive && !p.blocked && (
        <div className="relation-bar" title={enemy ? "They can't stand you" : `Relationship ${p.closeness}%`}>
          <div className="bar thin">
            <div className={`bar-fill ${level}`} style={{ width: `${enemy ? 100 - p.closeness : p.closeness}%` }} />
          </div>
          <span className="muted small">
            {enemy ? 'Hates you' : p.closeness >= 80 ? 'Very close' : p.closeness >= 60 ? 'Close' : p.closeness >= 35 ? 'Friendly' : p.closeness >= 15 ? 'Distant' : 'Cold'}
          </span>
        </div>
      )}
      {(actions.length > 0 || topics.length > 0 || canGift) && (
        <div className="button-wrap">
          {topics.length > 0 && (
            <button className={`btn small${talking ? ' active' : ''}`} disabled={props.locked} onClick={() => setTalking(!talking)}>
              Talk {talking ? '▴' : '▾'}
            </button>
          )}
          {canGift && (
            <button className={`btn small${gifting ? ' active' : ''}`} disabled={props.locked} onClick={() => setGifting(!gifting)}>
              Give a gift {gifting ? '▴' : '▾'}
            </button>
          )}
          {actions.map((k) => (
            <ActionButton key={k} {...props} action={{ type: 'interact', personId: p.id, kind: k }} label={INTERACTION_LABELS[k]} />
          ))}
        </div>
      )}
      {gifting && <GiftMenu {...props} person={p} />}
      {talking && topics.length > 0 && (
        <div className="button-wrap talk-menu">
          {topics.map((t) => (
            <ActionButton
              key={t}
              {...props}
              action={{ type: 'talk', personId: p.id, topic: t }}
              label={TOPICS[t].label}
              title={`${TOPICS[t].blurb} ${pct(talkOdds(p, t))} chance it goes well.`}
              disabled={!!TOPICS[t].cost && game.money < TOPICS[t].cost!}
            />
          ))}
        </div>
      )}
    </li>
  )
}

export function LifestylePanel(props: PanelProps) {
  const { game, openLifestyle } = props
  const l = game.lifestyle
  const staff = Object.values(l.staff)
  const p = game.politics
  return (
    <div className="panel-grid three">
      <div className="info-card">
        <h4>Toys & collections</h4>
        <p className="small">{l.items.length ? `${l.items.length} item${l.items.length > 1 ? 's' : ''} worth ${fmtMoney(itemsValue(game))}` : 'Nothing fancy yet.'}</p>
        <p className="muted small">{richRank(netWorth(game)) ? `#${richRank(netWorth(game))} on the rich list` : 'Cars, yachts, jets, watches, wine and art.'}</p>
        <div className="button-wrap">
          <button className="btn small primary" onClick={() => openLifestyle?.('showroom')}>
            Go shopping
          </button>
          <button className="btn small" onClick={() => openLifestyle?.('mine')}>
            My things
          </button>
          <button className="btn small" onClick={() => openLifestyle?.('islands')} title="Private islands, villas and resorts. Golf courses you own are in Business → Golf.">
            Islands
          </button>
          <button className="btn small" onClick={() => openLifestyle?.('sports')}>
            Sports teams
          </button>
          <button className="btn small" onClick={() => openLifestyle?.('passions')}>
            Horses, shows & space
          </button>
          <button className="btn small" onClick={() => openLifestyle?.('media')}>
            Media
          </button>
        </div>
      </div>
      <div className="info-card">
        <h4>Staff & office</h4>
        <p className="small">{workplace(game).name}</p>
        <p className="muted small">
          {staff.length ? `Staff: ${staff.join(', ')}` : 'No personal staff.'}
          {securityOf(game) ? ` · ${SECURITY[securityOf(game)!.tier].title}` : ''}
        </p>
        <div className="button-wrap">
          <button className="btn small" onClick={() => openLifestyle?.('staff')}>
            Manage staff & office
          </button>
        </div>
      </div>
      <div className="info-card">
        <h4>Influence</h4>
        <p className="small">
          {fameLabel(game.renown.fame)} · {imageLabel(game.renown.image).toLowerCase()}
          {p.office ? ` · ${POSTS[p.office.kind].title}` : ''}
        </p>
        <p className="muted small">{game.foundation ? `${game.foundation.name}: ${fmtMoney(game.foundation.endowment)}` : 'Giving, taxes, estate planning and politics.'}</p>
        <div className="button-wrap">
          <button className="btn small" onClick={() => openLifestyle?.('giving')}>
            Philanthropy
          </button>
          <button className="btn small" onClick={() => props.goTo?.('taxes')}>
            Taxes
          </button>
          <button className="btn small" onClick={() => props.goTo?.('politics')}>
            Politics
          </button>
        </div>
      </div>
    </div>
  )
}

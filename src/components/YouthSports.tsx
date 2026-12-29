import { useState } from 'react'
import { AmountPick } from './AmountPick'
import { ATH_NAMES, ATH_SPORTS, CHESS_TITLES, isSolo, myChess, type AthSport } from '../game/athlete'
import { mustAsk } from '../game/parents'
import {
  BOOSTER_GIFTS,
  CLUBS,
  COACHES,
  LEVELS,
  POSITIONS,
  SHOWCASE_COST,
  TIER_LABEL,
  kidSportOf,
  kidStartProblem,
  levelFor,
  positionLabel,
  transferProblem,
  youthOf,
  type ClubTier,
  type CoachTier,
  type SeasonLine,
  type YouthCareer,
  type KidSport,
  type KidExtra,
  type Practice,
  KID_EXTRAS,
  PRACTICE,
  HOME_SETUP,
  extraCost,
  clubLabel,
  clubCost,
  coachLabel,
  coachCost,
  kidRatings,
  chessTeamProblem,
  mySchool,
  commitProblem,
  ROLE_LABELS,
  MAX_VISITS,
  collegeRole,
  portalProblem,
  redshirtProblem,
  visitProblem,
} from '../game/youth'
import { ratingText, worldRank } from '../game/chess'
import type { Relative } from '../game/types'
import { awardCounts, careerLines, rings } from '../game/proawards'
import { compact, type ScreenProps } from './format'
import { Btn } from './ui'

const starText = (n: number) => (n ? '★'.repeat(n) + '☆'.repeat(5 - n) : 'Unranked')

function History({ lines }: { lines: SeasonLine[] }) {
  if (!lines.length) return <p className="muted small">No seasons yet.</p>
  return (
    <table className="stock-table small">
      <thead>
        <tr>
          <th>Age</th>
          <th>Team</th>
          <th>Record</th>
          <th>Finish</th>
          <th>Stats</th>
          <th>Awards</th>
        </tr>
      </thead>
      <tbody>
        {[...lines].reverse().map((h) => (
          <tr key={h.age + h.team}>
            <td>{h.age}</td>
            <td>
              {h.team}
              <span className="muted"> · {LEVELS[h.level]}</span>
            </td>
            <td>{h.w !== undefined ? `${h.w}-${h.l}` : ''}</td>
            <td>{h.finish}</td>
            <td>{h.stats}</td>
            <td>{h.awards.join(', ')}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Trophies({ y }: { y: YouthCareer }) {
  if (!y.trophies.length && !y.awards.length) return null
  return (
    <>
      {y.trophies.length > 0 && (
        <p className="small">
          <strong>Trophy case:</strong> {y.trophies.join(' · ')}
        </p>
      )}
      {y.awards.length > 0 && (
        <p className="small">
          <strong>Awards:</strong> {y.awards.join(' · ')}
        </p>
      )}
    </>
  )
}

/** College chess, for chess pros and chess students: offers, transfers and your university's team. */
function ChessCollege(props: ScreenProps) {
  const { game } = props
  const a = game.athlete
  const y = a?.youth
  if (!a || a.sport !== 'chess' || a.stage === 'retired') return null
  const enrolled = game.education.stage === 'university' || game.education.stage === 'grad_school'
  const graduated = game.education.degrees.includes('bachelor') && !enrolled
  const joinWhy = chessTeamProblem(game)
  const offers = graduated ? [] : (y?.offers ?? [])
  return (
    <div className="info-card span-2">
      <h4>College chess</h4>
      <p className="small">
        {y?.college ? (
          <>
            {enrolled ? 'Playing for ' : 'Committed to '}
            <strong>{y.college.name}</strong> · {TIER_LABEL[y.college.tier]} · team strength {y.college.strength}/100
            {a.scholarship ? ' · full chess scholarship' : ''}
            {!enrolled ? '. Enroll after high school to play for them.' : ''}
          </>
        ) : enrolled ? (
          'You’re not on a college team yet. Pros can play college chess: Saint Louis, Webster and UTRGV are full of grandmasters.'
        ) : graduated ? (
          'You’ve finished college. Grad students can play college chess too: start a master’s or other grad program on the School tab.'
        ) : !offers.length ? (
          'Enroll at a university on the School tab to play college chess. Programs offer scholarships to players rated 1900 and up, from age 15.'
        ) : (
          'Programs that want you. Sign one after high school, or commit now.'
        )}
      </p>
      {enrolled && !y?.college && (
        <div className="button-wrap">
          <Btn {...props} action={{ type: 'youth_chess_team' }} disabled={!!joinWhy} title={joinWhy ?? undefined}>
            Join {mySchool(game)}'s chess team
          </Btn>
        </div>
      )}
      {offers.length > 0 && (
        <>
          <h5>Scholarship offers</h5>
          <ul className="small plain-list">
            {offers.map((o) => {
              const why = commitProblem(game, o.school)
              return (
                <li key={o.school}>
                  <strong>{o.school}</strong> · {TIER_LABEL[o.tier]} · full chess scholarship{' '}
                  {y?.college?.name === o.school ? (
                    <span className="positive">{enrolled ? 'Your team' : 'Committed'}</span>
                  ) : (
                    <Btn {...props} action={{ type: 'youth_commit', school: o.school }} disabled={!!why} title={why ?? undefined}>
                      {enrolled ? 'Transfer on scholarship' : 'Commit'}
                    </Btn>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}

/** Your own school and college career: level, recruiting, clubs, coaches and offers. */
export function YouthCareerCard(props: ScreenProps) {
  const { game, run, locked } = props
  const a = game.athlete
  const y = a?.youth
  if (!a) return null
  if (!y) return a.sport === 'chess' ? <ChessCollege {...props} /> : null
  // After going pro the youth and college record stays visible, read-only.
  if (a.stage === 'pro' || a.stage === 'retired') {
    const chess = <ChessCollege {...props} />
    if (!y.history.length && !y.trophies?.length && !y.awards.length) return chess
    return (
      <>
        {chess}
        <div className="info-card span-2">
          <h4>{a.sport === 'chess' && a.stage === 'pro' ? 'School and college chess' : 'Before the pros'}</h4>
          <p className="small muted">
            {y.school.name}
            {y.college ? ` · ${y.college.name}` : ''}
          </p>
          <h5>Seasons</h5>
          <History lines={y.history} />
          <Trophies y={y} />
        </div>
      </>
    )
  }
  const age = game.character.age
  const college = a.stage === 'college'
  const team = !isSolo(a.sport)
  const level = levelFor(a.sport, age, a.skill, college)
  const ask = mustAsk(game)
  const tWhy = transferProblem(game)
  return (
    <>
      {college && a.sport === 'chess' && <ChessCollege {...props} />}
      <div className="info-card span-2">
      <h4>
        {college ? (y.college?.name ?? 'College') : y.school.name} · {LEVELS[level]}
        {team && y.position ? ` · ${positionLabel(a.sport, y.position)}` : ''}
      </h4>
      <p className="small">
        {a.sport === 'chess' ? (
          <>
            <strong>{ratingText(myChess(a))}</strong>
            {a.chessTitle ? ` · ${CHESS_TITLES[a.chessTitle]} (${a.chessTitle})` : ''}
            {a.wTitle ? ` · ${CHESS_TITLES[a.wTitle]} (${a.wTitle})` : ''}
            {myChess(a).classical >= 1400 ? ` · world #${worldRank(myChess(a).classical).toLocaleString('en-US')}` : ''}
            {y.norms ? ` · ${y.norms} norm${y.norms === 1 ? '' : 's'} toward the next title` : ''}
          </>
        ) : (
          <>
            {!college && age >= 12 ? (
              <>
                Recruit: <strong>{starText(y.stars)}</strong>
                {y.rank ? ` · #${y.rank} in the country` : ''} ·{' '}
              </>
            ) : null}
            Team strength {college ? y.college?.strength : y.school.strength}/100
            {y.school.powerhouse && !college ? ' (powerhouse)' : ''}
            {college && y.nil ? ` · NIL deal about ${compact(y.nil)}/yr` : ''}
          </>
        )}
      </p>
      {team && (
        <div className="button-wrap">
          <select className="select small" value={y.position} disabled={locked} onChange={(e) => run({ type: 'youth_position', position: e.target.value })}>
            {Object.entries(POSITIONS[a.sport as keyof typeof POSITIONS]).map(([k, v]) => (
              <option key={k} value={k}>
                Position: {v}
              </option>
            ))}
          </select>
        </div>
      )}
      {college && team && (
        <>
          <h5>Your college career</h5>
          <p className="small">
            {y.role ? (
              <>
                Depth chart: <strong>{ROLE_LABELS[y.role]}</strong> ·{' '}
              </>
            ) : null}
            Eligibility: {y.elig ?? 0} of 4 seasons used · Redshirt: {y.redshirt === 'used' ? 'used' : y.redshirt === 'planned' ? 'sitting out this season' : 'available'}
            {y.college ? ` · ${TIER_LABEL[y.college.tier]}` : ''}
          </p>
          <div className="button-wrap">
            <Btn {...props} action={{ type: 'youth_redshirt' }} disabled={!!redshirtProblem(game)} title={redshirtProblem(game) ?? 'Practice all year without playing. You keep the year of eligibility, get a bit better and graduate a year later.'}>
              {y.redshirt === 'planned' ? 'Play this season after all' : 'Redshirt this season'}
            </Btn>
            {y.portal ? (
              <Btn {...props} action={{ type: 'youth_portal_leave' }}>
                Withdraw from the portal
              </Btn>
            ) : (
              <Btn {...props} action={{ type: 'youth_portal' }} disabled={!!portalProblem(game)} title={portalProblem(game) ?? 'Other programs make offers. Transfers play right away, but your coach may not take you back.'}>
                Enter the transfer portal
              </Btn>
            )}
          </div>
          {y.portal && (
            <>
              <h5>Transfer portal offers</h5>
              {!(y.offers?.length ?? 0) && <p className="muted small">No offers. Withdraw to stay where you are.</p>}
              <ul className="small plain-list">
                {(y.offers ?? []).map((o) => (
                  <li key={o.school}>
                    <strong>{o.school}</strong> · {TIER_LABEL[o.tier]}
                    {o.nil ? ` · NIL about ${compact(o.nil)}/yr` : ''} · you'd be a {ROLE_LABELS[collegeRole(a.skill, o.tier, 1)].toLowerCase()}{' '}
                    <Btn {...props} action={{ type: 'youth_commit', school: o.school }}>
                      Transfer
                    </Btn>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {!college && (
        <>
          <h5>Getting better and getting seen</h5>
          <div className="button-wrap">
            <select className="select small" value={y.club ?? ''} disabled={locked || age < 9} onChange={(e) => run({ type: 'youth_club', tier: (e.target.value || null) as ClubTier | null })}>
              <option value="">No club team</option>
              {(Object.keys(CLUBS) as ClubTier[]).map((k) => (
                <option key={k} value={k}>
                  {CLUBS[k].label} ({compact(CLUBS[k].cost)}/yr)
                </option>
              ))}
            </select>
            <select className="select small" value={y.coach ?? ''} disabled={locked} onChange={(e) => run({ type: 'youth_coach', tier: (e.target.value || null) as CoachTier | null })}>
              <option value="">No private coach</option>
              {(Object.keys(COACHES) as CoachTier[])
                .filter((k) => !ask || k !== 'legend')
                .map((k) => (
                  <option key={k} value={k}>
                    {COACHES[k].label} ({compact(COACHES[k].cost)}/yr)
                  </option>
                ))}
            </select>
            <Btn {...props} action={{ type: 'youth_showcase' }} disabled={age < 13}>
              Go to a showcase ({compact(SHOWCASE_COST)})
            </Btn>
            {team && (
              <Btn {...props} action={{ type: 'youth_transfer' }} disabled={!!tWhy} title={tWhy ?? undefined}>
                Transfer to a powerhouse
              </Btn>
            )}
          </div>
          <p className="muted small">
            {ask ? 'Your parents pay for clubs, coaches and camps, if they can afford it and say yes. ' : ''}Clubs and coaches make you better faster and put you in front of scouts. Showcases can move
            your ranking a lot, either way.
          </p>
        </>
      )}
      {!college && (y.offers?.length ?? 0) > 0 && (
        <>
          <h5>
            College offers{' '}
            {age >= 16 && (
              <span className="muted small">
                ({y.visits?.length ?? 0}/{MAX_VISITS} official visits)
              </span>
            )}
          </h5>
          <ul className="small plain-list">
            {y.offers!.map((o) => (
              <li key={o.school}>
                <strong>{o.school}</strong> · {TIER_LABEL[o.tier]}
                {o.nil ? ` · NIL about ${compact(o.nil)}/yr` : ''}{' '}
                {y.college?.name === o.school ? (
                  <span className="positive">Committed</span>
                ) : (
                  <Btn {...props} action={{ type: 'youth_commit', school: o.school }}>
                    Commit
                  </Btn>
                )}{' '}
                {y.visits?.includes(o.school) ? (
                  <span className="muted">visited</span>
                ) : (
                  age >= 16 && (
                    <Btn {...props} action={{ type: 'youth_visit', school: o.school }} disabled={!!visitProblem(game, o.school)} title={visitProblem(game, o.school) ?? 'The school pays. See if it fits.'}>
                      Official visit
                    </Btn>
                  )
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      <h5>Seasons</h5>
      <History lines={y.history} />
      <Trophies y={y} />
      </div>
    </>
  )
}

/** Every pro (or tour) season, newest first, kept for life. */
export function ProHistoryCard({ game }: ScreenProps) {
  const a = game.athlete
  const lines = a?.proHistory
  if (!a || !lines?.length) return null
  const career = careerLines(a)
  const won = rings(a)
  const awards = awardCounts(a)
  const year = (age: number) => game.character.birthYear + age
  return (
    <div className="info-card span-2">
      <h4>Pro career</h4>
      <div className="ratio-grid">
        {career.map((c) => (
          <div key={c.label}>
            <span className="muted small">{c.label}</span>
            <strong>{c.value}</strong>
          </div>
        ))}
        <div>
          <span className="muted small">Championships</span>
          <strong>{won.length ? `${won.length} ${won.length === 1 ? 'ring' : 'rings'}` : 'None yet'}</strong>
        </div>
      </div>
      {won.length > 0 && (
        <p className="small">
          <strong>Rings:</strong> {won.map((h) => `${year(h.age)} ${h.team}`).join(' · ')}
        </p>
      )}
      {awards.length > 0 && (
        <p className="small">
          <strong>Awards:</strong> {awards.map((x) => (x.count > 1 ? `${x.count}x ${x.award}` : x.award)).join(' · ')}
        </p>
      )}
      <table className="stock-table small">
        <thead>
          <tr>
            <th>Year</th>
            <th>Team</th>
            <th>Record</th>
            <th>Result</th>
            <th>Stats</th>
            <th>Awards</th>
            <th>Pay</th>
          </tr>
        </thead>
        <tbody>
          {[...lines].reverse().map((h, i) => (
            <tr key={i}>
              <td>
                {year(h.age)} <span className="muted">(age {h.age})</span>
              </td>
              <td>{h.team}</td>
              <td>{h.record ?? ''}</td>
              <td>{h.finish}</td>
              <td>{h.stats ?? ''}</td>
              <td>{h.awards.join(', ')}</td>
              <td>{h.pay ? compact(h.pay) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Your kids' sports, and the clubs and leagues you pay for. */
export function KidsSports(props: ScreenProps) {
  const { game } = props
  const kids = game.family.filter((r) => r.relation === 'child' && r.alive && r.age >= 5 && r.age <= 26)
  const g = youthOf(game).giving
  if (!kids.length && !g.clubs.length && !g.league) return null
  return (
    <div className="info-card span-2">
      <h4>Kids' sports</h4>
      <p className="muted small">
        Sign your kids up, pay for coaches and club teams, send them to a powerhouse school, and write checks to their program. Money speeds things up, but their drive matters more.
      </p>
      {kids.map((k) => (
        <KidRow key={k.id} {...props} k={k} />
      ))}
      <p className="muted small">
        Your clubs and academies, the community league, events you host and gifts to programs are on Fame &gt; Youth sports.
        {g.clubs.length > 0 && ` Your kids in ${g.clubs.map((c) => ATH_NAMES[c.sport].toLowerCase()).join(', ')} play for your club for free.`}
      </p>
    </div>
  )
}

function KidRow(props: ScreenProps & { k: Relative }) {
  const { game, run, locked, k } = props
  const ks = kidSportOf(game, k.id)
  const [sport, setSport] = useState<AthSport>('basketball')
  const [gift, setGift] = useState(BOOSTER_GIFTS[1])
  const startWhy = kidStartProblem(game, k.id, sport)
  const active = ks && ks.stage !== 'quit'
  const own = ks && k.age >= 9 ? youthOf(game).giving.clubs.find((c) => c.sport === ks.sport) : undefined
  return (
    <div className="sub-section">
      <p className="small">
        <strong>
          {k.firstName} ({k.age})
        </strong>
        {active && ks ? (
          <>
            {' '}
            · {ATH_NAMES[ks.sport]}
            {ks.y.position ? `, ${positionLabel(ks.sport, ks.y.position).toLowerCase()}` : ''} · skill {Math.round(ks.skill)}
            {ks.sport === 'chess' ? ` · ${ratingText(kidRatings(ks))}${ks.chessTitle ? ` · ${ks.chessTitle}` : ''}${ks.wTitle ? ` · ${ks.wTitle}` : ''}` : k.age >= 12 && ks.stage === 'playing' ? ` · ${starText(ks.y.stars)}${ks.y.rank ? ` #${ks.y.rank}` : ''}` : ''} ·{' '}
            {ks.stage === 'pro' ? `Pro (${ks.team})` : ks.stage === 'college' ? (ks.y.college?.name ?? 'College') : ks.y.school.name}
          </>
        ) : ks?.stage === 'quit' ? (
          <span className="muted"> · used to play {ATH_NAMES[ks.sport].toLowerCase()}</span>
        ) : null}
      </p>
      {active && ks?.lastSeason && <p className="muted small">Last season: {ks.lastSeason}</p>}
      {active && ks && ks.stage !== 'pro' && (
        <div className="button-wrap">
          {ks.stage === 'playing' && (
            <>
              {own ? (
                <span className="small">Plays for {own.name}</span>
              ) : (
                <select
                  className="select small"
                  value={ks.y.club ?? ''}
                  disabled={locked}
                  onChange={(e) => run({ type: 'kid_set', personId: k.id, club: (e.target.value || null) as ClubTier | null })}
                >
                  <option value="">No club team</option>
                  {(Object.keys(CLUBS) as ClubTier[]).map((c) => (
                    <option key={c} value={c}>
                      {clubLabel(ks.sport, c)} ({compact(clubCost(ks.sport, c))}/yr)
                    </option>
                  ))}
                </select>
              )}
              <select
                className="select small"
                value={ks.y.coach ?? ''}
                disabled={locked}
                onChange={(e) => run({ type: 'kid_set', personId: k.id, coach: (e.target.value || null) as CoachTier | null })}
              >
                <option value="">No private coach</option>
                {(Object.keys(COACHES) as CoachTier[]).map((c) => (
                  <option key={c} value={c}>
                    {coachLabel(ks.sport, c)} ({compact(coachCost(ks.sport, c))}/yr)
                  </option>
                ))}
              </select>
              {!ks.y.school.powerhouse && k.age >= 13 && k.age <= 17 && (
                <Btn {...props} action={{ type: 'kid_transfer', personId: k.id }}>
                  Send to a powerhouse school
                </Btn>
              )}
            </>
          )}
          <AmountPick amounts={BOOSTER_GIFTS} value={gift} onChange={setGift} />
          <Btn {...props} action={{ type: 'kid_booster', personId: k.id, amount: gift }} disabled={game.money < gift}>
            {ks.stage === 'college' ? 'Give to the NIL collective' : 'Give to the program'}
          </Btn>
          <Btn {...props} action={{ type: 'kid_set', personId: k.id, quit: true }} danger>
            Let them quit
          </Btn>
        </div>
      )}
      {active && ks && (ks.stage === 'playing' || ks.stage === 'college') && <KidTraining {...props} k={k} ks={ks} />}
      {active && ks && ks.stage === 'playing' && (ks.y.offers?.length ?? 0) > 0 && (
        <p className="small">
          Offers:{' '}
          {ks.y.offers!.slice(0, 8).map((o) =>
            ks.y.college?.name === o.school ? (
              <span key={o.school} className="positive">
                Committed to {o.school}{' '}
              </span>
            ) : (
              <Btn key={o.school} {...props} action={{ type: 'kid_commit', personId: k.id, school: o.school }}>
                {o.school}
                {o.nil ? ` (${compact(o.nil)})` : ''}
              </Btn>
            ),
          )}
        </p>
      )}
      {active && ks && <Trophies y={ks.y} />}
      {(!ks || ks.stage === 'quit') && k.age >= 5 && k.age <= 16 && (
        <div className="button-wrap">
          <select className="select small" value={sport} onChange={(e) => setSport(e.target.value as AthSport)}>
            {ATH_SPORTS.filter((x) => x !== 'boxing').map((x) => (
              <option key={x} value={x}>
                {ATH_NAMES[x]}
              </option>
            ))}
          </select>
          <Btn {...props} action={{ type: 'kid_sport', personId: k.id, sport }} disabled={!!startWhy} title={startWhy ?? undefined}>
            Sign {k.firstName} up
          </Btn>
        </div>
      )}
    </div>
  )
}

/** How hard a kid trains, and the extras that help them get better. */
function KidTraining(props: ScreenProps & { k: Relative; ks: KidSport }) {
  const { game, run, locked, k, ks } = props
  const chess = ks.sport === 'chess'
  const plan = ks.plan ?? {}
  const extras = plan.extras ?? []
  const yearly = extras.reduce((a, x) => a + extraCost(ks.sport, x), 0)
  const homeCost = chess ? HOME_SETUP.chessCost : HOME_SETUP.cost
  return (
    <div className="sub-section">
      <div className="button-wrap">
        <span className="small">Training:</span>
        <select className="select small" value={plan.practice ?? 'serious'} disabled={locked} onChange={(e) => run({ type: 'kid_plan', personId: k.id, practice: e.target.value as Practice })}>
          {(Object.keys(PRACTICE) as Practice[]).map((p) => (
            <option key={p} value={p}>
              {PRACTICE[p].label}
            </option>
          ))}
        </select>
        <span className="muted small">{PRACTICE[plan.practice ?? 'serious'].blurb}</span>
      </div>
      <div className="button-wrap">
        {(Object.keys(KID_EXTRAS) as KidExtra[]).map((x) => (
          <label key={x} className="small" title={KID_EXTRAS[x].blurb}>
            <input type="checkbox" checked={extras.includes(x)} disabled={locked} onChange={(e) => run({ type: 'kid_plan', personId: k.id, extra: x, on: e.target.checked })} />{' '}
            {chess ? KID_EXTRAS[x].chess : KID_EXTRAS[x].label}
            {extraCost(ks.sport, x) ? ` (${compact(extraCost(ks.sport, x))}/yr)` : ' (free)'}
          </label>
        ))}
      </div>
      <div className="button-wrap">
        {plan.home ? (
          <span className="small muted">{chess ? 'Has a chess room at home.' : 'Has a training setup at home.'}</span>
        ) : (
          <Btn {...props} action={{ type: 'kid_plan', personId: k.id, home: true }} disabled={game.money < homeCost}>
            {chess ? HOME_SETUP.chess : HOME_SETUP.label} ({compact(homeCost)})
          </Btn>
        )}
        {yearly > 0 && <span className="small muted">Extras: {compact(yearly)} a year.</span>}
        {chess && ks.y.norms ? <span className="small muted">{ks.y.norms} norm{ks.y.norms === 1 ? '' : 's'} toward the next title.</span> : null}
      </div>
    </div>
  )
}

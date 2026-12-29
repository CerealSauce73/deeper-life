import { useState } from 'react'
import { Rename } from './Rename'
import { FORM_COST, defaultName, holdingOf } from '../game/holdings'
import { nameCtx, nameIdea } from '../game/nameIdeas'
import { netWorth } from '../game/money'
import { standingOf } from '../game/network'
import { chiefSkill } from '../game/chief'
import {
  FAN_OWNED,
  corpAllowed,
  PREMIUMS,
  approachOdds,
  approachProblem,
  approachStakes,
  attachment,
  PAYROLLS,
  REAL_TEAMS,
  RULES,
  TICKETS,
  marketOf,
  offerPrice,
  ownValue,
  ownedReal,
  runs,
  shareOf,
  stakeProblem,
  closingPlan,
  leagueOf,
  ordinal,
  payrollCost,
  sportsOf,
  type Payroll,
  type RealTeam,
  type Sport,
  type Team,
  type Tickets,
} from '../game/sports'
import { fmtMoney } from '../game/util'
import { CITIES } from '../game/places'
import { meetOwnerProblem, ownerCloseness, ownerOf, ownerPull } from '../game/teamOwners'
import { compact, type ScreenProps } from './format'
import { Bar, Btn, ConfirmBtn, Dice } from './ui'
import { CoachSearch } from './Hiring'
import { StadiumPanel } from './Stadium'
import { FrontOffice } from './FrontOffice'
import { Sponsorships } from './Sponsorships'
import { F1Panel } from './F1'
import { TourTeams } from './TourTeams'
import { budgetOf } from '../game/frontoffice'

function TeamCard(props: ScreenProps & { t: Team }) {
  const { t } = props
  const lg = leagueOf(t)
  const se = t.season
  const share = shareOf(t)
  const boss = runs(t)
  return (
    <li className="re-card team-card">
      <h4>
        {t.name} <span className="muted small">· {lg.name}</span> {boss && <Rename {...props} kind="team" id={t.id} current={t.name} idea="team" />} <span className="chip">{share < 1 ? `${pctOf(share)} · ${boss ? 'controlling owner' : 'limited partner'}` : 'sole owner'}</span>
      </h4>
      <p className="small">
        Team worth <strong>{fmtMoney(t.value)}</strong>
        {share < 1 && (
          <>
            {' '}
            · your stake <strong>{fmtMoney(ownValue(t))}</strong>
          </>
        )}{' '}
        (paid {compact(t.boughtFor)}) · {t.titles ? `${t.titles} title${t.titles > 1 ? 's' : ''}` : 'no titles yet'}
      </p>
      <p className="small">
        {se
          ? `Last season: ${t.sport === 'soccer' ? `${ordinal(se.place)} place` : `${se.wins}-${se.losses}`}${se.champion ? ', champions!' : se.playoffs ? ', made the playoffs' : ''}${se.note ? `, ${se.note}` : ''}.`
          : 'First season coming up.'}{' '}
        {se && (
          <span className={t.lastYear.profit >= 0 ? 'positive' : 'negative'}>
            {t.lastYear.profit >= 0 ? 'Profit' : 'Loss'} {compact(Math.abs(t.lastYear.profit))}
            {share < 1 ? ` (your share ${compact(Math.abs(t.lastYear.profit * share))})` : ''}
          </span>
        )}
      </p>
      <div className="ratio-grid">
        <div>
          <span className="muted small">Players</span>
          <strong>{t.roster}</strong>
          <Bar value={t.roster} />
        </div>
        <div>
          <span className="muted small">Coach {t.coach.name}</span>
          <strong>{t.coach.skill}</strong>
          <Bar value={t.coach.skill} />
        </div>
        <div>
          <span className="muted small">Fans</span>
          <strong>{t.fans}</strong>
          <Bar value={t.fans} kind="relation" />
        </div>
        <div>
          <span className="muted small">{t.stadium.name}</span>
          <strong>{t.stadium.build ? `Building, ${t.stadium.build.yearsLeft} yr left` : `Quality ${t.stadium.quality}`}</strong>
          <Bar value={t.stadium.quality} />
        </div>
      </div>
      {t.stars.length > 0 && <p className="muted small">Stars: {t.stars.join(', ')}</p>}
      {!boss && (
        <>
          <p className="muted small">The controlling owner runs the team. You get your share of profits and of the team's value when you sell.</p>
          <div className="button-wrap">
            <ConfirmBtn {...props} action={{ type: 'sell_team', teamId: t.id }} confirm="Yes, sell your stake">
              Sell your stake for {compact(ownValue(t))}
            </ConfirmBtn>
          </div>
        </>
      )}
      {boss && (
        <>
          {share < 1 && <p className="muted small">Your partners pay {pctOf(1 - share)} of every big spend below.</p>}
          <div className="button-wrap">
            <span className="small">{t.fo ? 'GM budget' : 'Payroll'}</span>
            <select
              className="select small"
              value={t.payroll}
              disabled={props.locked}
              onChange={(e) =>
                props.run({
                  type: 'team_payroll',
                  teamId: t.id,
                  payroll: e.target.value as Payroll,
                })
              }
            >
              {(Object.keys(PAYROLLS) as Payroll[]).map((p) => (
                <option key={p} value={p}>
                  {PAYROLLS[p].label} ({compact(t.fo ? budgetOf({ ...t, payroll: p }) : payrollCost({ ...t, payroll: p }))})
                </option>
              ))}
            </select>
            <span className="small">Tickets</span>
            <select
              className="select small"
              value={t.tickets}
              disabled={props.locked}
              onChange={(e) =>
                props.run({
                  type: 'team_tickets',
                  teamId: t.id,
                  tickets: e.target.value as Tickets,
                })
              }
            >
              {(Object.keys(TICKETS) as Tickets[]).map((k) => (
                <option key={k} value={k}>
                  {TICKETS[k].label}
                </option>
              ))}
            </select>
          </div>
          <p className="muted small">{t.fo ? 'How much your GM may spend on players in free agency and re-signings.' : PAYROLLS[t.payroll].blurb}</p>
          <div className="button-wrap">
            {t.fo ? null : (
              <>
                <Btn {...props} action={{ type: 'fo_open', teamId: t.id }} primary>
                  Open the front office
                </Btn>
              </>
            )}
            <ConfirmBtn {...props} action={{ type: 'sell_team', teamId: t.id }} confirm="Yes, sell">
              Sell {share < 1 ? 'your stake ' : ''}for {compact(ownValue(t))}
            </ConfirmBtn>
          </div>
          <CoachSearch {...props} t={t} />
          <StadiumPanel {...props} t={t} />
          <FrontOffice {...props} t={t} />
        </>
      )}
    </li>
  )
}

const pctOf = (x: number) => `${Math.round(x * 1000) / 10}%`

/** League tabs: soccer's three divisions each get one. */
const LEAGUE_TABS: { key: string; sport: Sport; division: number }[] = [
  { key: 'football', sport: 'football', division: 1 },
  { key: 'basketball', sport: 'basketball', division: 1 },
  { key: 'baseball', sport: 'baseball', division: 1 },
  { key: 'hockey', sport: 'hockey', division: 1 },
  { key: 'soccer1', sport: 'soccer', division: 1 },
  { key: 'soccer2', sport: 'soccer', division: 2 },
  { key: 'soccer3', sport: 'soccer', division: 3 },
]

/** The stakes a partner can pick from, up to what's on offer. */
function stakeChoices(max: number, min: number) {
  const steps = [0.01, 0.02, 0.03, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.49].filter((x) => x >= min - 1e-9 && x < max - 1e-9)
  return [...steps, max]
}

function TeamRow(props: ScreenProps & { r: RealTeam }) {
  const { game, r } = props
  const e = marketOf(game)[r.id]
  const mine = ownedReal(game, r.id)
  const o = e.offer
  const rule = RULES[r.sport]
  const choices = o && !o.control ? stakeChoices(o.stake, rule.minStake) : []
  const [stake, setStake] = useState(choices[choices.length - 1] ?? 0)
  const pick = o?.control ? o.stake : Math.min(stake, o?.stake ?? 0) || (choices[choices.length - 1] ?? 0)
  const problem = o ? stakeProblem(game, r.id, pick) : null
  const young = game.character.age < 21
  const price = e.price ?? offerPrice(e.value, pick, o?.control ?? false)
  return (
    <tr>
      <td>
        <strong>{r.name}</strong>
        {mine && <span className="chip">you own {pctOf(shareOf(mine))}</span>}
        <br />
        <span className="muted small">{r.city ? CITIES[r.city].name : ''}</span>
        <OwnerLine {...props} id={r.id} />
      </td>
      <td className="num">{compact(mine ? mine.value : e.value)}</td>
      <td>
        {FAN_OWNED.has(r.id) ? (
          <span className="muted small">Owned by its fans. Can never be bought.</span>
        ) : !o ? (
          <span className="muted small">Not selling this year</span>
        ) : e.deal ? (
          <span className="small">
            <strong>
              Private deal: {o.control ? 'control, ' : ''}
              {pctOf(o.stake)}
            </strong>
            <br />
            <span className="muted">{e.deal === 'agreed' ? 'The owners agreed. Close it this year.' : `They countered${e.haggled ? ' and won’t move' : ''}.`}</span>
          </span>
        ) : o.control ? (
          <span className="small">
            <strong>Control: {pctOf(o.stake)}</strong>
            <br />
            <span className="muted">The controlling owner is selling</span>
          </span>
        ) : (
          <span className="small">
            Up to <strong>{pctOf(o.stake)}</strong> as a partner
            <br />
            <span className="muted">No say in running the team</span>
          </span>
        )}
      </td>
      <td>
        {o && !young && (
          <div className="button-wrap">
            {!o.control && !e.price && choices.length > 1 && (
              <select className="select small" value={pick} disabled={props.locked} onChange={(ev) => setStake(Number(ev.target.value))}>
                {choices.map((c) => (
                  <option key={c} value={c}>
                    {pctOf(c)}
                  </option>
                ))}
              </select>
            )}
            <Btn {...props} action={{ type: 'buy_team', teamId: r.id, stake: pick }} disabled={!!problem} title={problem ?? undefined} primary={o.control}>
              Buy {pctOf(pick)} for {compact(price)}
            </Btn>
            {e.deal === 'counter' && !e.haggled && (
              <Btn {...props} action={{ type: 'team_haggle', teamId: r.id }}>
                Push back
              </Btn>
            )}
          </div>
        )}
        {!young && !FAN_OWNED.has(r.id) && !e.deal && <Approach {...props} r={r} />}
        {o && problem && !young && <span className="negative small">{problem}</span>}
        {o && !problem && !young && <ClosingNote {...props} id={r.id} price={price} control={o.control} />}
      </td>
    </tr>
  )
}

function ClosingNote(props: ScreenProps & { id: string; price: number; control: boolean }) {
  const p = closingPlan(props.game, props.id, props.price, props.control)
  if (!p.teamLoan && !p.bank) return null
  return (
    <span className="muted small">
      Closing: {compact(p.cash)} cash{p.teamLoan ? ` + ${compact(p.teamLoan)} team loan` : ''}
      {p.bank ? ` + ${compact(p.bank)} from your private bank line` : ''}
    </span>
  )
}

/** Who controls the team, and a way to get to know them. */
function OwnerLine(props: ScreenProps & { id: string }) {
  const { game, id } = props
  const o = ownerOf(game, id)
  if (!o) return null
  const why = meetOwnerProblem(game, id)
  const close = ownerCloseness(game, id, o)
  return (
    <div className="small">
      <span className="muted">Owner: </span>
      {o.name}
      <span className="muted">
        , {o.title} · {compact(o.worth)}
        {close ? ` · closeness ${close}` : ''}
      </span>{' '}
      {game.character.age >= 21 && (
        <Btn {...props} action={{ type: 'team_owner_meet', teamId: id }} disabled={!!why} title={why ?? 'Watch a game from their box and get to know them'}>
          Owner's box
        </Btn>
      )}
    </div>
  )
}

const attachmentText = (a: number) => (a > 0.75 ? 'Family-held for generations. Very unlikely to sell.' : a > 0.45 ? 'Attached to the team. Takes a big offer.' : 'Open to the right offer.')

/** Have your chief of staff quietly approach a team's owners with an offer. */
function Approach(props: ScreenProps & { r: RealTeam }) {
  const { game, r } = props
  const [open, setOpen] = useState(false)
  const options = approachStakes(game, r.id)
  const [pickIdx, setPickIdx] = useState(() =>
    Math.max(
      0,
      options.findIndex((x) => x.control),
    ),
  )
  const [premium, setPremium] = useState<number>(0.15)
  if (!open)
    return (
      <button className="btn small ghost" onClick={() => setOpen(true)} disabled={props.locked}>
        Approach the owners…
      </button>
    )
  const choice = options[Math.min(pickIdx, options.length - 1)]
  if (!choice) return <span className="muted small">Nothing more to ask for.</span>
  const e = marketOf(game)[r.id]
  const base = offerPrice(e.value, choice.stake, choice.control)
  const why = approachProblem(game, r.id, choice.stake, choice.control)
  const pull = ownerPull(game, r.id)
  const odds = approachOdds(r.id, choice.control, premium, standingOf(game, netWorth(game)), chiefSkill(game), pull.points)
  return (
    <div className="approach">
      <p className="muted small">
        {attachmentText(attachment(r.id))}
        {pull.why ? ` ${pull.why}` : ''}
      </p>
      <div className="button-wrap">
        <select className="select small" value={pickIdx} onChange={(ev) => setPickIdx(Number(ev.target.value))}>
          {options.map((x, i) => (
            <option key={`${x.stake}-${x.control}`} value={i}>
              {x.control ? `Control (${pctOf(x.stake)})` : `${pctOf(x.stake)} as a partner`}
            </option>
          ))}
        </select>
        <select className="select small" value={premium} onChange={(ev) => setPremium(Number(ev.target.value))}>
          {PREMIUMS.map((p) => (
            <option key={p} value={p}>
              {p ? `Offer ${Math.round(p * 100)}% over value (${compact(base * (1 + p))})` : `Offer what it's worth (${compact(base)})`}
            </option>
          ))}
        </select>
        <Btn {...props} action={{ type: 'team_approach', teamId: r.id, stake: choice.stake, control: choice.control, premium }} disabled={!!why} primary>
          Send your chief of staff
        </Btn>
      </div>
      <p className="muted small">
        {why ?? `About ${Math.round(odds.yes * 100)}% they say yes, ${Math.round(odds.counter * 100)}% they counter with a higher price.${choice.control ? ' The league must still approve you.' : ''}`}
      </p>
    </div>
  )
}

/** Form a sports group (a holding company like Fenway Sports Group) to own your NBA, MLB, NHL and soccer teams. */
function SportsGroupForm(props: ScreenProps) {
  const { game } = props
  const [name, setName] = useState(defaultName(game, 'sports'))
  const h = holdingOf(game, 'sports')
  const ok = sportsOf(game).teams.filter(corpAllowed)
  if (!ok.length) return null
  if (h) return <p className="muted small">{h.name} holds {ok.filter((t) => t.held).length} of your {ok.length} non-NFL teams. Manage it with your businesses.</p>
  return (
    <div className="button-wrap">
      <span className="small">Own your teams through a company, like Fenway Sports Group (the NFL doesn't allow it):</span>
      <input className="input small" value={name} onChange={(e) => setName(e.target.value)} />
      <Dice onPick={() => setName(nameIdea('sports_group', nameCtx(game)))} />
      <Btn {...props} action={{ type: 'hold_form', kind: 'sports', name }} disabled={game.money < FORM_COST || !name.trim()}>
        Form a sports group ({compact(FORM_COST)})
      </Btn>
    </div>
  )
}

export function SportsTeams(props: ScreenProps) {
  const { game } = props
  const sp = sportsOf(game)
  const [tab, setTab] = useState('football')
  const [onlyForSale, setOnlyForSale] = useState(false)
  const t = LEAGUE_TABS.find((x) => x.key === tab)!
  const market = marketOf(game)
  const list = REAL_TEAMS.filter((r) => r.sport === t.sport && r.division === t.division)
    .filter((r) => !onlyForSale || market[r.id].offer || ownedReal(game, r.id))
    .sort((a, b) => market[b.id].value - market[a.id].value)
  const forSale = REAL_TEAMS.filter((r) => market[r.id].offer).length
  return (
    <>
      <p className="muted small">
        Teams earn TV money, ticket sales and merchandise, and pay their players. Winning brings fans, fame and value. Soccer clubs move up and down three divisions: finish top 3 to be promoted (the
        club's value triples), bottom 3 to go down. Owners rarely sell: most years you can only buy a partner's slice, and a controlling stake comes up now and then.
      </p>
      <SportsGroupForm {...props} />
      {sp.teams.length > 0 && (
        <>
          <h4>Your teams</h4>
          <ul className="biz-list">
            {sp.teams.map((x) => (
              <TeamCard key={x.id} {...props} t={x} />
            ))}
          </ul>
        </>
      )}
      {game.character.age >= 18 && <Sponsorships {...props} />}
      {game.character.age >= 18 && <F1Panel {...props} />}
      {game.character.age >= 18 && <TourTeams {...props} />}
      <h4>Every team</h4>
      {game.character.age < 21 && <p className="muted small">You can look now, and buy from 21.</p>}
      <nav className="tabs sub-tabs">
        {LEAGUE_TABS.map((x) => (
          <button key={x.key} className={tab === x.key ? 'active' : ''} onClick={() => setTab(x.key)}>
            {leagueOf(x).name}
          </button>
        ))}
      </nav>
      <p className="muted small">
        {RULES[t.sport].rule} Partners sell at {pctOf(0.85)} of their share's value; a controlling block sells at full value. {forSale} of {REAL_TEAMS.length} teams have a stake for sale this year.
        Values are estimates and change every year.
      </p>
      <label className="check small">
        <input type="checkbox" checked={onlyForSale} onChange={(e) => setOnlyForSale(e.target.checked)} /> Only show teams with a stake for sale
      </label>
      <div className="table-wrap">
        <table className="stock-table">
          <thead>
            <tr>
              <th>Team</th>
              <th className="num">Value</th>
              <th>For sale this year</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <TeamRow key={`${r.id}-${game.character.age}`} {...props} r={r} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

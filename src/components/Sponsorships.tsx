import { useState } from 'react'
import {
  B2B,
  CATEGORIES,
  EVENTS,
  FIT,
  KIND_LABEL,
  activationCost,
  athleteMarket,
  dropCost,
  liftDollars,
  patronMarket,
  payerName,
  sponsorCost,
  sponsorLift,
  sponsorshipsOf,
  teamOffers,
} from '../game/sponsor'
import { LEAGUES, REAL_TEAMS, type Sport } from '../game/sports'
import { compact, pct, type ScreenProps } from './format'
import { Btn } from './ui'

const LEAGUE_KEYS: { key: string; sport: Sport; division: number }[] = [
  { key: 'football', sport: 'football', division: 1 },
  { key: 'basketball', sport: 'basketball', division: 1 },
  { key: 'baseball', sport: 'baseball', division: 1 },
  { key: 'hockey', sport: 'hockey', division: 1 },
  { key: 'soccer1', sport: 'soccer', division: 1 },
  { key: 'soccer2', sport: 'soccer', division: 2 },
  { key: 'soccer3', sport: 'soccer', division: 3 },
]
type Tab = 'teams' | 'athletes' | 'events' | 'young'

/** Put your companies' names (or your own) on teams, athletes and events, and back young athletes for a share of their winnings. */
export function Sponsorships(props: ScreenProps) {
  const { game, run, locked } = props
  const [payer, setPayer] = useState('me')
  const [tab, setTab] = useState<Tab>('teams')
  const [league, setLeague] = useState('basketball')
  const [teamId, setTeamId] = useState('')
  const [category, setCategory] = useState('')
  const biz = game.businesses.find((b) => b.id === payer)
  const who = payer === 'me' || biz ? payer : 'me'
  const deals = sponsorshipsOf(game)
  const lg = LEAGUE_KEYS.find((x) => x.key === league)!
  const teams = REAL_TEAMS.filter((r) => r.sport === lg.sport && r.division === lg.division)
  const team = teams.find((r) => r.id === teamId) ?? teams[0]
  const ownTeam = !!team && (game.sports?.teams ?? []).some((t) => t.realId === team.id)
  // Your own team's stadium name is set on its stadium page, not here.
  const offers = team ? teamOffers(game, team.id, who).filter((o) => !(ownTeam && o.kind === 'naming')) : []
  const fit = biz ? FIT[biz.type] : undefined
  const cat = category || fit || CATEGORIES[0]
  const sponsors = game.businesses.filter((b) => deals.some((d) => d.payer === b.id))
  return (
    <div className="info-card span-2">
      <h4>Sponsorships</h4>
      <p className="muted small">
        Put a company's name on a jersey, a stadium or an athlete and it sells more: spend about 2% of revenue well and sales rise about 3%, less per dollar past that. A deal that fits the brand (your
        brewery as a team's official beer) works much harder. Companies that sell to other companies win work in the suites, so for them the activation spend matters most. You can also sponsor
        personally, for fame, or back young athletes for a share of what they win.
      </p>
      <div className="button-wrap">
        <span className="small">Paid by</span>
        <select className="select small" value={who} onChange={(e) => setPayer(e.target.value)}>
          <option value="me">You personally</option>
          {game.businesses.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        {biz && (
          <span className="muted small">
            {B2B.has(biz.type) ? 'Sells to businesses: hospitality matters more than the logo.' : 'Sells to consumers.'}
            {fit ? ` Best fit: official ${fit} partner.` : ''} Revenue last year {compact(biz.lastYear.revenue)}.
          </span>
        )}
      </div>

      {deals.length > 0 && (
        <>
          <h5>Your deals</h5>
          {sponsors.map((b) => (
            <p key={b.id} className="small">
              <strong>{b.name}</strong> spends {compact(sponsorCost(game, b))} a year on sponsorships · sales up about {pct(sponsorLift(game, b) - 1)} ({compact(liftDollars(game, b))})
              {sponsorCost(game, b) > b.lastYear.revenue * 0.1 ? <span className="negative"> · that's more than 10% of its revenue: the extra sales won't pay for it</span> : null}
            </p>
          ))}
          <ul className="small plain-list">
            {deals.map((d) => (
              <li key={d.id}>
                <span className="chip">{KIND_LABEL[d.kind]}</span> {d.label} · {payerName(game, d.payer)} · {d.yearly ? `${compact(d.yearly)} a year` : 'paid up'} ·{' '}
                {d.years > 0 ? `${d.years} yr left` : 'collecting'}
                {d.kind === 'patron' && d.backed
                  ? ` · ${d.backed.name} is ${d.backed.age}, ${d.backed.pro ? `pro, won ${compact(d.backed.earned ?? 0)} last year` : 'still coming up'} · paid you ${compact(d.returned ?? 0)} so far`
                  : ''}
                {d.scandal ? <span className="negative"> · scandal</span> : null}{' '}
                {d.kind !== 'patron' && (
                  <select className="select small" value={d.activation} disabled={locked} onChange={(e) => run({ type: 'sp_activate', id: d.id, level: Number(e.target.value) })}>
                    <option value={0}>No activation</option>
                    <option value={1}>Ads and hospitality (+{compact(d.yearly * 0.5)})</option>
                    <option value={2}>Full campaign (+{compact(d.yearly)})</option>
                  </select>
                )}{' '}
                {d.activation > 0 && <span className="muted">activation {compact(activationCost(d))}</span>}{' '}
                <Btn {...props} action={{ type: 'sp_drop', id: d.id }} danger>
                  {dropCost(d) ? `End early (${compact(dropCost(d))})` : 'End'}
                </Btn>
              </li>
            ))}
          </ul>
        </>
      )}

      <nav className="tabs sub-tabs">
        {(
          [
            ['teams', 'Teams'],
            ['athletes', 'Athletes'],
            ['events', 'Events'],
            ['young', 'Young athletes'],
          ] as [Tab, string][]
        ).map(([k, l]) => (
          <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </nav>

      {tab === 'teams' && (
        <>
          <div className="button-wrap">
            <select className="select small" value={league} onChange={(e) => (setLeague(e.target.value), setTeamId(''))}>
              {LEAGUE_KEYS.map((x) => (
                <option key={x.key} value={x.key}>
                  {LEAGUES[x.key].name}
                </option>
              ))}
            </select>
            <select className="select small" value={team?.id ?? ''} onChange={(e) => setTeamId(e.target.value)}>
              {teams.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          {ownTeam && <p className="muted small">It's your team: its stadium name is set on the team's stadium page, above.</p>}
          {team && (
            <ul className="small plain-list">
              {offers.map((o) => (
                <li key={o.kind}>
                  <strong>{KIND_LABEL[o.kind]}</strong>: {compact(o.yearly)} a year for {o.years} years{' '}
                  {!o.available ? (
                    <span className="muted">· {o.why ?? 'not available'}</span>
                  ) : (
                    <>
                      {o.kind === 'partner' && (
                        <select className="select small" value={cat} onChange={(e) => setCategory(e.target.value)}>
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              Official {c}
                              {c === fit ? ' (fits your brand)' : ''}
                            </option>
                          ))}
                        </select>
                      )}{' '}
                      <Btn
                        {...props}
                        action={{ type: 'sp_team', payer: who, teamId: team.id, kind: o.kind, category: o.kind === 'partner' ? cat : undefined }}
                        disabled={who === 'me' && game.money < o.yearly}
                        primary
                      >
                        Sign
                      </Btn>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {tab === 'athletes' && (
        <ul className="small plain-list">
          {athleteMarket(game).map((a) => (
            <li key={a.name}>
              <strong>{a.name}</strong>, {a.what} · fame {a.fame} · {compact(a.yearly)} a year for {a.years}{' '}
              <Btn {...props} action={{ type: 'sp_athlete', payer: who, name: a.name, signature: false }} disabled={who === 'me' && game.money < a.yearly}>
                Ambassador
              </Btn>
              {a.signature && who !== 'me' && (
                <Btn {...props} action={{ type: 'sp_athlete', payer: who, name: a.name, signature: true }} title="Their own product line with your brand: costs 60% more and sells the most">
                  Signature line ({compact(a.yearly * 1.6)})
                </Btn>
              )}
            </li>
          ))}
        </ul>
      )}

      {tab === 'events' && (
        <ul className="small plain-list">
          {EVENTS.map((e) => {
            const taken = deals.find((d) => d.target === `event:${e.id}`)
            return (
              <li key={e.id}>
                <strong>{e.label}</strong> · {compact(e.yearly)} a year for 4 years · "{e.title.replace('{brand}', who === 'me' ? game.character.lastName : (biz?.name ?? ''))}"{' '}
                {taken ? (
                  <span className="muted">· yours</span>
                ) : (
                  <Btn {...props} action={{ type: 'sp_event', payer: who, eventId: e.id }} disabled={who === 'me' && game.money < e.yearly}>
                    Title sponsor
                  </Btn>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {tab === 'young' && (
        <>
          <p className="muted small">
            You pay a young athlete's coaching and travel (an F1 hopeful's seat costs millions) for 6 years. If they make it, you get a share of their winnings for 10 years. Most don't.
          </p>
          <ul className="small plain-list">
            {patronMarket(game).map((p) => (
              <li key={p.name}>
                <strong>{p.name}</strong>, {p.age} · {p.sport} · coaches rate them {p.rated} · {compact(p.yearly)} a year for {pct(p.share)} of future winnings{' '}
                <Btn {...props} action={{ type: 'sp_patron', name: p.name }} disabled={game.money < p.yearly}>
                  Back them
                </Btn>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

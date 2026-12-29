import { useState } from 'react'
import { nameCtx, nameIdea } from '../game/nameIdeas'
import { TOUR_LEAGUES, buyTourProblem, teamPrice, tourMarket, tourTeamsOf, type TourLeague, type TourTeam } from '../game/tourteams'
import { compact, type ScreenProps } from './format'
import { Btn, ConfirmBtn, Dice } from './ui'

/** LIV Golf, TGL and SailGP: buy a franchise, sign the players, and ride the league's growth. */
export function TourTeams(props: ScreenProps) {
  const { game } = props
  const [league, setLeague] = useState<TourLeague>('liv')
  const [name, setName] = useState('')
  const L = TOUR_LEAGUES[league]
  const mine = tourTeamsOf(game)
  return (
    <div className="info-card span-2">
      <h4>LIV Golf, TGL and SailGP teams</h4>
      <p className="muted small">
        The newer team leagues in individual sports. You buy a franchise and sign the players; the league pays every team a share of its media and sponsor money. Most of the return is the team's value
        growing with the league, and plenty lose money along the way.
      </p>
      {mine.map((t) => (
        <OwnedTeam key={t.id} {...props} t={t} />
      ))}
      <nav className="tabs sub-tabs">
        {(Object.keys(TOUR_LEAGUES) as TourLeague[]).map((k) => (
          <button key={k} className={league === k ? 'active' : ''} onClick={() => setLeague(k)}>
            {TOUR_LEAGUES[k].name}
          </button>
        ))}
      </nav>
      <p className="muted small">
        {L.blurb} Teams of {L.roster} {L.word}.
      </p>
      <ul className="small plain-list">
        {L.teams.map((n) => {
          const why = buyTourProblem(game, league, n)
          const owned = mine.some((t) => t.name === n)
          return (
            <li key={n}>
              <strong>{n}</strong>{' '}
              {owned ? (
                <span className="muted">· yours</span>
              ) : (
                <Btn {...props} action={{ type: 'tour_buy', league, name: n }} disabled={!!why} title={why ?? undefined}>
                  Buy ({compact(teamPrice(game, league, n))})
                </Btn>
              )}
            </li>
          )
        })}
      </ul>
      {L.expansion && (
        <div className="button-wrap">
          <input className="input small" placeholder="Expansion team name" value={name} onChange={(e) => setName(e.target.value)} />
          <Dice onPick={() => setName(nameIdea('company', nameCtx(game, league === 'sailgp' ? 'sailing team' : 'golf club'), Math.random, 30))} />
          <Btn {...props} action={{ type: 'tour_expand', league, name }} disabled={!name.trim() || game.money < L.expansion}>
            Start an expansion team ({compact(L.expansion)})
          </Btn>
        </div>
      )}
    </div>
  )
}

function OwnedTeam(props: ScreenProps & { t: TourTeam }) {
  const { game, t } = props
  const L = TOUR_LEAGUES[t.league]
  const market = tourMarket(game, t.league)
  const full = t.roster.length >= L.roster
  const [out, setOut] = useState('')
  const replace = out || [...t.roster].sort((a, b) => a.rating - b.rating)[0]?.name
  return (
    <div className="info-card">
      <h5>
        {t.name} · {L.name}
      </h5>
      <p className="small">
        Worth <strong>{compact(t.value)}</strong> (paid {compact(t.paid)}){t.titles ? ` · ${t.titles} title${t.titles > 1 ? 's' : ''}` : ''}.
        {t.last && (
          <>
            {' '}
            Last season: {t.last.place} of {L.teams.length}. League payout {compact(t.last.central)}, sponsors {compact(t.last.sponsors)}, prize {compact(t.last.prize)}, against {L.word}{' '}
            {compact(t.last.payroll)} and running costs {compact(t.last.ops)}: <span className={t.last.net >= 0 ? 'positive' : 'negative'}>{compact(t.last.net)}</span>.
          </>
        )}
      </p>
      <ul className="small plain-list">
        {t.roster.map((p) => (
          <li key={p.name}>
            {p.name} · rated {p.rating} · {compact(p.salary)}/yr · {p.years} yr left
          </li>
        ))}
      </ul>
      <div className="button-wrap">
        {full && (
          <select className="select small" value={replace} onChange={(e) => setOut(e.target.value)}>
            {t.roster.map((p) => (
              <option key={p.name} value={p.name}>
                Replace {p.name} ({p.rating})
              </option>
            ))}
          </select>
        )}
        <ConfirmBtn {...props} action={{ type: 'tour_sell', id: t.id }} confirm="Yes, sell the team">
          Sell the team ({compact(t.value)})
        </ConfirmBtn>
      </div>
      <ul className="small plain-list">
        {market.map((p) => (
          <li key={p.name}>
            {p.name} · rated {p.rating} · {compact(p.salary)}/yr × {p.years}{' '}
            <Btn {...props} action={{ type: 'tour_sign', id: t.id, player: p.name, replace: full ? replace : undefined }}>
              Sign
            </Btn>
          </li>
        ))}
      </ul>
    </div>
  )
}

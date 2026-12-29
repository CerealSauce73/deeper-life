import { useState } from 'react'
import {
  CASINO_KINDS,
  EDGES,
  GAMBLING_AGE,
  GAMES,
  SHOWS,
  VIP_LEVELS,
  buildCost,
  buildProblem,
  casinosOf,
  gambleProblem,
  gamingMarket,
  vipLabel,
  type CasinoKind,
  type HouseEdge,
  type ShowAct,
  type TableGame,
} from '../game/casino'
import { CITIES, cityOf, residenceOf } from '../game/places'
import { nameCtx, nameIdea } from '../game/nameIdeas'
import { Dice } from './ui'
import { careerOf } from '../game/showbiz'
import { fmtMoney } from '../game/util'
import { compact } from './format'
import { ActionButton, type PanelProps } from './Panels'
import { CityPicker } from './Places'
import { CasinoMarket, CasinoRunning } from './CasinoOps'

const BETS = [10, 100, 1_000, 10_000, 100_000, 1_000_000, 10_000_000]

/** Playing at the tables. Lives in Life > Activities; owning casinos is on Empire > Casinos. */
export function GambleCard(props: PanelProps) {
  const { game } = props
  const gm = casinosOf(game).gambling
  const age = game.character.age
  const [tableGame, setTableGame] = useState<TableGame>('blackjack')
  return (
    <div className="info-card">
      <h4>Gamble {age < GAMBLING_AGE && <span className="muted small">(age {GAMBLING_AGE}+)</span>}</h4>
      <select className="select small" value={tableGame} onChange={(e) => setTableGame(e.target.value as TableGame)}>
        {(Object.keys(GAMES) as TableGame[]).map((g) => (
          <option key={g} value={g}>
            {GAMES[g].label}
          </option>
        ))}
      </select>
      <p className="muted small">{GAMES[tableGame].blurb}</p>
      <div className="button-wrap">
        {BETS.filter((b) => b >= GAMES[tableGame].minBet).map((b) => (
          <ActionButton
            key={b}
            {...props}
            action={{ type: 'gamble', game: tableGame, bet: b }}
            label={`Bet ${compact(b)}`}
            disabled={!!gambleProblem(game, tableGame, b)}
            title={gambleProblem(game, tableGame, b) ?? undefined}
          />
        ))}
      </div>
      {age >= GAMBLING_AGE && (
        <p className="muted small">
          {vipLabel(game)} · lifetime {gm.net >= 0 ? 'up' : 'down'} {fmtMoney(Math.abs(gm.net))} on {fmtMoney(gm.wagered)} bet
          {gm.vip < VIP_LEVELS.length - 1 ? ` · next status at ${compact(VIP_LEVELS[gm.vip + 1].wagered)} bet` : ''}
          {gm.banned ? ' · banned from blackjack' : ''}
        </p>
      )}
      {gm.habit >= 40 && <p className="small negative">You're gambling more than you meant to.</p>}
    </div>
  )
}

export function CasinoPanel(props: PanelProps) {
  const { game, run, locked } = props
  const cs = casinosOf(game)
  const [kind, setKind] = useState<CasinoKind>('card_room')
  const [city, setCity] = useState(() => (cityOf(game).country === 'us' ? 'us/nv/las-vegas' : residenceOf(game).city))
  const [name, setName] = useState('')
  const market = gamingMarket(city)
  const buildWhy = buildProblem(game, kind, city)
  const singer = (careerOf(game, 'music')?.fans ?? 0) >= 1_000_000
  return (
    <div className="panel-grid three">
      <div className="info-card">
        <h4>Build a casino</h4>
        <p className="muted small">This tab is for owning casinos. To play the tables, go to Life → Activities.</p>
        <div className="button-wrap">
          <CityPicker value={city} onChange={setCity} />
        </div>
        <p className="muted small">
          {CITIES[city].name}: {market.note} Market {market.mult >= 1.4 ? 'excellent' : market.mult >= 1 ? 'good' : market.mult >= 0.75 ? 'fair' : 'thin'}, license odds{' '}
          {Math.round(market.license * 100)}%.
        </p>
        <select className="select small" value={kind} onChange={(e) => setKind(e.target.value as CasinoKind)}>
          {(Object.keys(CASINO_KINDS) as CasinoKind[]).map((k) => (
            <option key={k} value={k}>
              {CASINO_KINDS[k].label} ({compact(buildCost(k, city))})
            </option>
          ))}
        </select>
        <p className="muted small">
          {CASINO_KINDS[kind].blurb}
          {CASINO_KINDS[kind].years ? ` Takes ${CASINO_KINDS[kind].years} year${CASINO_KINDS[kind].years > 1 ? 's' : ''} to build.` : ''}
        </p>
        <div className="button-wrap">
          <input className="name-input" placeholder={`The ${CITIES[city].name} Grand`} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          <Dice onPick={() => setName(nameIdea('casino', nameCtx(game, undefined, CITIES[city].name)))} />
          <ActionButton
            {...props}
            action={{ type: 'build_casino', kind, cityId: city, name }}
            label={buildWhy ? `Apply and build (${buildWhy.toLowerCase()})` : 'Apply for a license and build'}
            disabled={!!buildWhy}
          />
        </div>
      </div>

      <div className="info-card span-2">
        <h4>Your casinos</h4>
        {cs.owned.length === 0 && <p className="muted small">You don't own a casino yet.</p>}
        {cs.owned.map((c) => (
          <div key={c.id} className="sub-section">
            <p className="small">
              <strong>{c.name}</strong>{' '}
              <span className="muted">
                · {CASINO_KINDS[c.kind].label} in {CITIES[c.city]?.name} · worth {compact(c.value)}
                {c.build ? ` · opens in ${c.build} yr` : ` · rating ${c.rating}/100 · profit ${compact(c.lastYear.profit)}`}
              </span>
            </p>
            {!c.build && (
              <div className="button-wrap">
                <select
                  className="select small"
                  value={c.edge}
                  disabled={locked}
                  onChange={(e) => run({ type: 'casino_settings', casinoId: c.id, settings: { edge: e.target.value as HouseEdge } })}
                  title={EDGES[c.edge].blurb}
                >
                  {(Object.keys(EDGES) as HouseEdge[]).map((x) => (
                    <option key={x} value={x}>
                      {EDGES[x].label} machines
                    </option>
                  ))}
                </select>
                <select className="select small" value={c.show} disabled={locked} onChange={(e) => run({ type: 'casino_settings', casinoId: c.id, settings: { show: e.target.value as ShowAct } })}>
                  {(Object.keys(SHOWS) as ShowAct[]).map((x) => (
                    <option key={x} value={x} disabled={x === 'you' && !singer}>
                      {SHOWS[x].label}
                      {SHOWS[x].cost ? ` (${compact(SHOWS[x].cost)}/yr)` : ''}
                      {x === 'you' && !singer ? ' - needs 1M music fans' : ''}
                    </option>
                  ))}
                </select>
                <label className="check small">
                  <input type="checkbox" checked={c.whales} disabled={locked} onChange={(e) => run({ type: 'casino_settings', casinoId: c.id, settings: { whales: e.target.checked } })} /> Court high
                  rollers
                </label>
                <ActionButton {...props} action={{ type: 'renovate_casino', casinoId: c.id }} label={`Renovate (${compact(c.value * 0.08)})`} disabled={game.money < c.value * 0.08} />
                <ActionButton
                  {...props}
                  action={{ type: 'skim_casino', casinoId: c.id }}
                  label="Skim the count room"
                  disabled={!c.lastYear.revenue}
                  title="Untaxed cash. Regulators audit skimmers sooner or later."
                />
                <ActionButton {...props} action={{ type: 'sell_casino', casinoId: c.id }} label="Sell" />
              </div>
            )}
            {!c.build && <CasinoRunning {...props} c={c} />}
            {c.build && (
              <div className="button-wrap">
                <ActionButton {...props} action={{ type: 'sell_casino', casinoId: c.id }} label="Sell the project (70%)" />
              </div>
            )}
          </div>
        ))}
      </div>
      <CasinoMarket {...props} />
    </div>
  )
}

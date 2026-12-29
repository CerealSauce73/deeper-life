import { useState } from 'react'
import {
  COUNCIL,
  COUNCIL_RANKS,
  FEEDING,
  NOTICE_AFTER,
  POWERS,
  allyCost,
  challengeOdds,
  hasPower,
  hunterOf,
  reinventProblem,
  tribute,
  vampireOf,
  yearsTurned,
  type Feeding,
  type Power,
} from '../game/vampire'
import { yearsText } from '../game/util'
import { compact, pct, type ScreenProps } from './format'
import { Bar, Btn, Dice } from './ui'
import { randomFirst } from '../game/nameIdeas'

function Council(props: ScreenProps) {
  const { game } = props
  const v = vampireOf(game)!
  const c = v.council
  if (!c)
    return (
      <p className="muted small">
        The Council of Night rules the vampires. It notices those with at least {COUNCIL.power} power who have been turned for {COUNCIL.years} years.
      </p>
    )
  const seatNeed = c.rank === 0 ? 30 : 60
  return (
    <div className="sub-section">
      <h5>The Council of Night</h5>
      <div className="ratio-grid">
        <div>
          <span className="muted small">Your rank</span>
          <strong>{COUNCIL_RANKS[c.rank]}</strong>
        </div>
        <div>
          <span className="muted small">Influence</span>
          <strong>{c.influence}</strong>
          <Bar value={c.influence} kind="relation" />
        </div>
        <div>
          <span className="muted small">Tribute</span>
          <strong>{c.territories.length ? `${compact(tribute(c))}/yr` : 'No territory'}</strong>
        </div>
      </div>
      {c.territories.length > 0 && <p className="small">Your territories: {c.territories.join(', ')}.</p>}
      <div className="button-wrap">
        {c.rank < 2 && (
          <Btn {...props} action={{ type: 'council_seat' }} disabled={c.influence < seatNeed} title={`Needs ${seatNeed} influence`} primary>
            {c.rank === 0 ? 'Petition for a seat' : 'Seek the rank of Elder'} ({seatNeed} influence)
          </Btn>
        )}
        <Btn {...props} action={{ type: 'council_territory' }} disabled={c.rank < 1 || c.influence < 20} title="Costs 20 influence">
          Claim a territory
        </Btn>
      </div>
      <h4>The elders</h4>
      <ul className="biz-list">
        {c.elders.map((e) => (
          <li key={e.id} className="loan-row">
            <span className="small">
              <strong>{e.name}</strong>{' '}
              <span className="muted">
                · {COUNCIL_RANKS[e.rank]} · power {e.power}
                {e.circle ? ' · also in the Obsidian Circle' : ''}
              </span>
              {e.ally && <span className="chip new">ally</span>}
            </span>
            <span className="row-buttons">
              {!e.ally && e.rank < 3 && (
                <Btn {...props} action={{ type: 'council_ally', elderId: e.id }} disabled={c.rank < 1 || game.money < allyCost(e)}>
                  Win them over ({compact(allyCost(e))})
                </Btn>
              )}
              {!e.ally && (
                <Btn {...props} action={{ type: 'council_challenge', elderId: e.id }} disabled={c.rank < 1 || (e.rank === 3 && c.rank < 2)} danger>
                  Challenge ({pct(challengeOdds(game, e))})
                </Btn>
              )}
            </span>
          </li>
        ))}
      </ul>
      <p className="muted small">Allies vote with you and stand behind you in a challenge. Only an Elder can challenge the Prince. A lost challenge can end you.</p>
    </div>
  )
}

function VampirePanel(props: ScreenProps) {
  const { game } = props
  const v = vampireOf(game)!
  const [name, setName] = useState('')
  const years = game.character.age - v.identitySince
  const problem = reinventProblem(game)
  return (
    <>
      <p className="muted small">
        Turned at {v.turnedAt} by {v.sire}, {yearsText(yearsTurned(game))} ago. You still look {v.turnedAt}. You've been {game.character.firstName} for {yearsText(years)}
        {years > NOTICE_AFTER ? ', and people are starting to notice.' : '.'}
      </p>
      <div className="ratio-grid">
        <div>
          <span className="muted small">Power</span>
          <strong>{v.power}</strong>
          <Bar value={v.power} />
        </div>
        <div>
          <span className="muted small">Hunger</span>
          <strong className={v.hunger >= 70 ? 'negative' : ''}>{v.hunger}</strong>
          <Bar value={v.hunger} kind="fame" />
        </div>
        <div>
          <span className="muted small">Exposure</span>
          <strong className={v.exposure >= 60 ? 'negative' : ''}>{v.exposure}</strong>
          <Bar value={v.exposure} kind="fame" />
        </div>
      </div>
      <h4>Feed</h4>
      <div className="button-wrap">
        {(Object.keys(FEEDING) as Feeding[]).map((k) => (
          <Btn key={k} {...props} action={{ type: 'vampire_feed', how: k }} disabled={game.money < FEEDING[k].cost} title={FEEDING[k].blurb}>
            {FEEDING[k].label}
            {FEEDING[k].cost ? ` (${compact(FEEDING[k].cost)})` : ''}
          </Btn>
        ))}
      </div>
      <p className="muted small">Hunger rises every year. Past 100 you lose control. Hunting makes you stronger; exposure past 60 brings hunters to your door.</p>
      <h4>Powers</h4>
      <ul className="biz-list">
        {(Object.keys(POWERS) as Power[]).map((p) => (
          <li key={p} className="loan-row">
            <span className="small">
              <strong>{POWERS[p].label}</strong> <span className="muted">· power {POWERS[p].at}</span>
              <br />
              {POWERS[p].blurb}
            </span>
            {hasPower(v, p) && p === 'thrall' && !v.thrall && (
              <Btn {...props} action={{ type: 'take_thrall' }} primary>
                Take a thrall
              </Btn>
            )}
            {p === 'thrall' && v.thrall && <span className="chip new">{v.thrall}</span>}
            {hasPower(v, p) && p === 'compel' && (
              <span className="row-buttons">
                <Btn {...props} action={{ type: 'compel', target: 'banker' }}>
                  A banker
                </Btn>
                <Btn {...props} action={{ type: 'compel', target: 'rival' }}>
                  A rival
                </Btn>
                <Btn {...props} action={{ type: 'compel', target: 'witness' }}>
                  The witnesses
                </Btn>
              </span>
            )}
            {!hasPower(v, p) && <span className="muted small">Locked</span>}
            {hasPower(v, p) && (p === 'charm' || p === 'strength') && <span className="chip new">Yours</span>}
          </li>
        ))}
      </ul>
      <h4>Start a new life</h4>
      <p className="muted small">Fake your death and inherit everything as your own long-lost heir. Exposure resets, but your spouse and friends lose you. Costs 10% of your cash.</p>
      <div className="button-wrap">
        <input className="input small" placeholder="New first name" value={name} onChange={(e) => setName(e.target.value)} />
        <Dice onPick={() => setName(randomFirst(game.character.gender))} />
        <Btn {...props} action={{ type: 'reinvent', name }} disabled={!!problem} title={problem ?? undefined} danger>
          Fake your death
        </Btn>
      </div>
      {problem && <p className="small muted">{problem}</p>}
      <Council {...props} />
    </>
  )
}

export function Night(props: ScreenProps) {
  const { game } = props
  if (vampireOf(game)) return <VampirePanel {...props} />
  const h = hunterOf(game)
  if (!h) return null
  return (
    <>
      <p className="muted small">
        You've hunted vampires since you were {h.since}. {h.kills ? `${h.kills} destroyed so far.` : 'None destroyed yet.'} Their hoards are rich, but if one gets its teeth in you, you become what you
        hunt.
      </p>
      <Btn {...props} action={{ type: 'hunt_vampire' }} disabled={game.character.age < 18} primary>
        Go hunting this year
      </Btn>
    </>
  )
}

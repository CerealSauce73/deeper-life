import { DUES, PERKS, PROMOTION_STANDING, RANKS, circleOf, perkProblem, promotionProblem, rankName, type Perk } from '../game/society'
import { compact, type ScreenProps } from './format'
import { Bar, Btn, ConfirmBtn } from './ui'

const STATUS_TEXT = {
  invited: 'An invitation is waiting.',
  refused: 'You turned the Circle down.',
  expelled: 'The Circle expelled you. Watch your back.',
  left: 'You walked away from the Circle.',
  leaked: 'You exposed the Circle to the world. They have not forgotten.',
}

export function CirclePanel(props: ScreenProps) {
  const { game } = props
  const c = circleOf(game)
  if (!c) return null
  if (c.status !== 'member') return <p className="muted">{STATUS_TEXT[c.status]}</p>
  const promo = promotionProblem(game)
  const top = c.rank >= RANKS.length - 1
  return (
    <>
      <p className="muted small">
        The Obsidian Circle quietly runs boards, courts and governments. Do its favors to raise your standing, then spend standing on what members can do for you. Never speak of it.
      </p>
      <div className="ratio-grid">
        <div>
          <span className="muted small">Rank</span>
          <strong>{rankName(c)}</strong>
        </div>
        <div>
          <span className="muted small">Standing</span>
          <strong>{c.standing}</strong>
          <Bar value={c.standing} kind="relation" />
        </div>
        <div>
          <span className="muted small">{top ? 'Your share of dues' : 'Yearly dues'}</span>
          <strong>{top ? '+$10.0M' : compact(DUES[c.rank])}</strong>
        </div>
        <div>
          <span className="muted small">Favors done</span>
          <strong>{c.favors}</strong>
        </div>
      </div>
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'circle_attend' }} primary>
          Attend the gathering
        </Btn>
        {!top && (
          <Btn {...props} action={{ type: 'circle_rank' }} disabled={!!promo} title={promo ?? undefined}>
            Seek the rank of {RANKS[c.rank + 1]} (standing {PROMOTION_STANDING[c.rank]})
          </Btn>
        )}
      </div>
      <h4>Ask the Circle</h4>
      <ul className="biz-list">
        {(Object.keys(PERKS) as Perk[]).map((k) => {
          const p = PERKS[k]
          const problem = perkProblem(game, k)
          return (
            <li key={k} className="loan-row">
              <span className="small">
                <strong>{p.label}</strong>{' '}
                <span className="muted">
                  · {RANKS[p.rank]}+ · {p.cost} standing
                </span>
                <br />
                {p.blurb}
              </span>
              <Btn {...props} action={{ type: 'circle_perk', perk: k }} disabled={!!problem} title={problem ?? undefined}>
                Ask
              </Btn>
            </li>
          )
        })}
      </ul>
      <p className="muted small">At {RANKS[3]} rank, members can even get you out of prison.</p>
      <h4>Members you know</h4>
      <ul className="biz-list">
        {c.members.map((m) => (
          <li key={m.id} className="loan-row">
            <span className="small">
              <strong>{m.name}</strong>{' '}
              <span className="muted">
                · {m.title} · {RANKS[m.rank]}
              </span>
            </span>
            {m.revealed && m.vampire && <span className="chip">vampire</span>}
          </li>
        ))}
      </ul>
      <p className="muted small">{c.rank >= 3 ? 'The Inner Circle knows what every member really is.' : 'Some members keep secrets even from the Circle. Rise high enough and you will learn them.'}</p>
      <div className="button-wrap">
        <ConfirmBtn {...props} action={{ type: 'circle_leave', leak: false }} confirm="Yes, leave the Circle">
          Leave the Circle
        </ConfirmBtn>
        <ConfirmBtn {...props} action={{ type: 'circle_leave', leak: true }} confirm="Yes, expose it to the world">
          Expose it to the world
        </ConfirmBtn>
      </div>
    </>
  )
}

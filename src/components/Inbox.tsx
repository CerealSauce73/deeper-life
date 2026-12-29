import { useState } from 'react'
import { ASKS, askProblem } from '../game/favors'
import { deleteMail, inboxOf, markRead } from '../game/inbox'
import { offerProblem, offerYesLabel } from '../game/world'
import type { PanelProps } from './Panels'

export function InboxPanel({ game, update, run, locked }: PanelProps) {
  const mails = [...inboxOf(game)].reverse()
  const [openId, setOpenId] = useState<string | null>(null)
  const open = mails.find((m) => m.id === openId)
  const unread = mails.filter((m) => !m.read).length
  if (!mails.length) return <p className="muted">No email yet. Statements, letters and offers will show up here.</p>
  return (
    <div className="inbox">
      <div className="inbox-list">
        <div className="row-buttons">
          <span className="muted small">
            {mails.length} email{mails.length === 1 ? '' : 's'} · {unread} unread
          </span>
          {unread > 0 && (
            <button className="link-button" onClick={() => update?.(markRead(game, 'all'))}>
              Mark all read
            </button>
          )}
        </div>
        <ul>
          {mails.map((m) => (
            <li key={m.id}>
              <button
                className={`mail-row ${m.read ? '' : 'unread'} ${m.id === openId ? 'active' : ''} ${m.tone}`}
                onClick={() => {
                  setOpenId(m.id)
                  if (!m.read) update?.(markRead(game, [m.id]))
                }}
              >
                <span className="mail-from">{m.from}</span>
                <span className="mail-subject">
                  {m.ask && !m.ask.answer && <span className="chip">Favor</span>}
                  {m.offer && !m.offer.answer && <span className="chip new">Offer</span>} {m.subject}
                </span>
                <span className="muted small">age {m.age}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="mail-view">
        {open ? (
          <>
            <h4>{open.subject}</h4>
            <p className="muted small">
              From {open.from} · age {open.age}
            </p>
            {open.body.split('\n').map((line, i) => (
              <p key={i} className="small">
                {line}
              </p>
            ))}
            {open.ask && <FavorReply game={game} mailId={open.id} run={run} locked={locked} />}
            {open.offer && <OfferReply game={game} mailId={open.id} run={run} locked={locked} />}
            <button
              className="btn small ghost"
              onClick={() => {
                update?.(deleteMail(game, open.id))
                setOpenId(null)
              }}
            >
              Delete
            </button>
          </>
        ) : (
          <p className="muted small">Pick an email to read it.</p>
        )}
      </div>
    </div>
  )
}

const ANSWERS = { yes: 'You helped.', no: 'You said no.', ignored: 'You never answered.' }

function FavorReply({ game, mailId, run, locked }: Pick<PanelProps, 'game' | 'run' | 'locked'> & { mailId: string }) {
  const m = inboxOf(game).find((x) => x.id === mailId)
  const a = m?.ask
  if (!a) return null
  if (a.answer) return <p className="small muted">{ANSWERS[a.answer]}</p>
  const def = ASKS[a.kind]
  const problem = askProblem(game, m)
  return (
    <div className="favor-reply">
      <p className="small muted">
        Helping: +{def.gain} closeness and they owe you {def.owes > 1 ? `${def.owes} favors` : 'a favor'}. Saying no: -{def.sting} closeness. Ignoring it until your next birthday costs half that.
      </p>
      <div className="row-buttons">
        <button className="btn small" disabled={locked || !!problem} onClick={() => run({ type: 'favor_reply', mailId, yes: true })}>
          {def.cost(a)}
        </button>
        <button className="btn small ghost" disabled={locked} onClick={() => run({ type: 'favor_reply', mailId, yes: false })}>
          Say no
        </button>
      </div>
      {problem && <p className="small negative">{problem}</p>}
    </div>
  )
}

const OFFER_ANSWERS = { yes: 'You said yes.', no: 'You passed.', ignored: 'The offer lapsed at your birthday.' }

function OfferReply({ game, mailId, run, locked }: Pick<PanelProps, 'game' | 'run' | 'locked'> & { mailId: string }) {
  const o = inboxOf(game).find((x) => x.id === mailId)?.offer
  if (!o) return null
  if (o.answer) return <p className="small muted">{OFFER_ANSWERS[o.answer]}</p>
  const problem = offerProblem(game, o)
  return (
    <div className="favor-reply">
      <p className="small muted">Good until your next birthday.</p>
      <div className="row-buttons">
        <button className="btn small primary" disabled={locked || !!problem} onClick={() => run({ type: 'co_offer', mailId, yes: true })}>
          {offerYesLabel(game, o)}
        </button>
        <button className="btn small ghost" disabled={locked} onClick={() => run({ type: 'co_offer', mailId, yes: false })}>
          No thanks
        </button>
      </div>
      {problem && <p className="small negative">{problem}</p>}
    </div>
  )
}

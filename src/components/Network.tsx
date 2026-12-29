import { useState } from 'react'
import { companyOf, knownOf, personOf, whereIs } from '../game/world'
import { CompanyView } from './Companies'
import { netWorth } from '../game/money'
import {
  CIRCLES,
  CIRCLE_IDS,
  CLUBS,
  CLUB_IDS,
  FAVORS,
  FAVOR_CLOSENESS,
  FRIEND_CLOSENESS,
  befriendProblem,
  catchUpAllCost,
  catchUpList,
  NET_EVENTS,
  OPEN_EVENTS,
  PARTIES,
  attendProblem,
  clubProblem,
  favorProblem,
  hostProblem,
  standingLabel,
  standingOf,
  standingParts,
  type Circle,
  type Contact,
  type Favor,
  type Network,
  type PartySize,
} from '../game/network'
import { fmtMoney } from '../game/util'
import { compact } from './format'
import type { PanelProps } from './Panels'
import { Bar, Btn } from './ui'
import { SocialCalendar } from './SocialCalendar'

const NEXT = [20, 40, 60, 80]
const EMPTY: Network = { contacts: [], invites: [], clubs: [], hostRep: 0, attended: 0, bets: [] }

export function NetworkPanel(props: PanelProps) {
  const { game } = props
  const worth = netWorth(game)
  const n = game.network ?? EMPTY
  const standing = standingOf(game, worth)
  const next = NEXT.find((x) => x > standing)
  const [circle, setCircle] = useState<Circle | 'all'>('all')
  const contacts = [...n.contacts].filter((c) => circle === 'all' || c.circle === circle).sort((a, b) => b.closeness - a.closeness)
  const reach = n.contacts.reduce((sum, c) => sum + (c.bust ? 0 : c.worth), 0)

  const [open, setOpen] = useState<string | null>(null)

  if (game.character.age < 18) return <p className="muted">Networking opens up at 18. Until then, your parents' friends are just grown-ups.</p>
  if (open && companyOf(game, open)) return <CompanyView {...props} companyId={open} onBack={() => setOpen(null)} onOpen={setOpen} />

  return (
    <div className="panel-grid">
      <div className="info-card">
        <h4>Social standing</h4>
        <p className="small">
          <strong>{standing}</strong>/100 · {standingLabel(standing)}
        </p>
        <Bar value={standing} />
        <ul className="small plain-list">
          {standingParts(game, worth).map((p) => (
            <li key={p.label}>
              {p.label}: <span className={p.points < 0 ? 'negative' : ''}>{p.points > 0 ? `+${p.points}` : p.points}</span>
            </li>
          ))}
        </ul>
        <p className="muted small">
          Standing decides which invitations you get.{' '}
          {next ? `At ${next} you'd be ${standingLabel(next).toLowerCase() === 'society a-list' ? 'on the society A-list' : `"${standingLabel(next)}"`}.` : ''} Money, fame, clubs, parties and close
          friends with money all raise it.
        </p>
      </div>

      <div className="info-card">
        <h4>Clubs</h4>
        <ul className="job-list">
          {CLUB_IDS.map((id) => {
            const c = CLUBS[id]
            const member = n.clubs.includes(id)
            const why = member ? null : clubProblem(game, id, worth, standing)
            return (
              <li key={id} className={why ? 'locked' : ''}>
                <div>
                  <strong>{c.label}</strong>
                  {member && <span className="chip">Member</span>}
                  <div className="muted small">
                    {c.blurb} · {c.initiation ? `${fmtMoney(c.initiation)} to join, ` : ''}
                    {fmtMoney(c.dues)} a year{why ? ` · ${why}` : ''}
                  </div>
                </div>
                <Btn {...props} action={{ type: 'net_club', club: id, join: !member }} disabled={!!why}>
                  {member ? 'Leave' : 'Join'}
                </Btn>
              </li>
            )
          })}
        </ul>
        <p className="muted small">Members see each other all year, so you meet people there and stay close to the ones you know.</p>
      </div>

      <SocialCalendar {...props} />

      <div className="info-card span-2">
        <h4>Invitations</h4>
        {!n.invites.length && <p className="muted small">No invitations this year. They arrive at your birthday, more of them as your standing grows.</p>}
        <ul className="job-list">
          {n.invites.map((inv) => {
            const e = NET_EVENTS[inv.event]
            const why = attendProblem(game, inv.event, worth)
            return (
              <li key={inv.event}>
                <div>
                  <strong>{e.label}</strong>
                  {inv.host && <span className="muted small"> · through {inv.host}</span>}
                  <div className="muted small">
                    {e.blurb} · {e.cost ? fmtMoney(e.cost) : 'free'} · {e.circles.map((c) => CIRCLES[c].label).join(', ')}
                  </div>
                </div>
                <span className="button-wrap">
                  <Btn {...props} action={{ type: 'net_attend', event: inv.event }} disabled={!!why} title={why ?? undefined} primary>
                    Go
                  </Btn>
                  <Btn {...props} action={{ type: 'net_decline', event: inv.event }}>
                    Decline
                  </Btn>
                </span>
              </li>
            )
          })}
        </ul>
        <h5>Open to anyone</h5>
        <ul className="job-list">
          {OPEN_EVENTS.map((id) => {
            const e = NET_EVENTS[id]
            const why = attendProblem(game, id, worth)
            return (
              <li key={id} className={why ? 'locked' : ''}>
                <div>
                  <strong>{e.label}</strong>
                  <div className="muted small">
                    {e.blurb} · {fmtMoney(e.cost)}
                    {why ? ` · ${why}` : ''}
                  </div>
                </div>
                <Btn {...props} action={{ type: 'net_attend', event: id }} disabled={!!why}>
                  Go
                </Btn>
              </li>
            )
          })}
        </ul>
        <h5>Host</h5>
        <ul className="job-list">
          {(Object.keys(PARTIES) as PartySize[]).map((size) => {
            const p = PARTIES[size]
            const why = hostProblem(game, size, standing)
            return (
              <li key={size} className={why ? 'locked' : ''}>
                <div>
                  <strong>{p.label}</strong>
                  <div className="muted small">
                    {p.blurb} · {fmtMoney(p.cost)}
                    {why ? ` · ${why}` : ''}
                  </div>
                </div>
                <Btn {...props} action={{ type: 'net_host', size }} disabled={!!why}>
                  Throw it
                </Btn>
              </li>
            )
          })}
        </ul>
        <p className="muted small">One party a year. Your closest contacts come, and a good party raises your standing for a few years.</p>
      </div>

      <div className="info-card span-2">
        <h4>Contacts ({n.contacts.filter((x) => !x.exec).length})</h4>
        <p className="muted small">
          Combined net worth of everyone you know: {compact(reach)}. Closeness fades a little every year, faster if you don't see them. At {FAVOR_CLOSENESS}+ you can ask a favor, once a year each.
          They'll ask you for things too. At {FRIEND_CLOSENESS}+ you can make them a real friend. There's no limit on how many people you know; someone only drops off when closeness fades to zero.
        </p>
        <div className="chip-row">
          {(['all', ...CIRCLE_IDS] as const).map((c) => (
            <button key={c} className={`filter-chip${circle === c ? ' active' : ''}`} onClick={() => setCircle(c)}>
              {c === 'all' ? 'Everyone' : CIRCLES[c].label} ({c === 'all' ? n.contacts.length : n.contacts.filter((x) => x.circle === c).length})
            </button>
          ))}
        </div>
        {n.contacts.length > 1 && (
          <div className="button-wrap">
            <Btn {...props} action={{ type: 'net_catch_up_all' }} disabled={!catchUpList(game).length || game.money < catchUpAllCost(game)} primary>
              Catch up with everyone ({catchUpList(game).length} people, {fmtMoney(catchUpAllCost(game))})
            </Btn>
            {!catchUpList(game).length && <span className="muted small">You've seen everyone this year.</span>}
          </div>
        )}
        {!contacts.length && <p className="muted small">Nobody yet. Go to a mixer or a conference, join a club, or say yes to an invitation.</p>}
        {contacts.map((c) => (
          <ContactRow key={c.id} {...props} c={c} onCompany={setOpen} />
        ))}
        {n.bets.length > 0 && (
          <p className="muted small">
            Money out with friends: {n.bets.map((b) => `${fmtMoney(b.amount)} ${b.kind === 'loan' ? 'lent to' : 'in a venture with'} ${b.name.split(' ')[0]} (due at ${b.due})`).join('; ')}
          </p>
        )}
      </div>
    </div>
  )
}

/** The real company behind someone you know, if they work at one. */
function companyIdOf(game: PanelProps['game'], c: Contact): string | undefined {
  if (!c.insider) return undefined
  const w = whereIs(game, c.insider)
  return w.kind === 'here' ? w.companyId : (knownOf(game, c.insider)?.moved?.companyId ?? personOf(game, c.insider)?.companyId)
}

function ContactRow(props: PanelProps & { c: Contact; onCompany: (id: string) => void }) {
  const { c, game, onCompany } = props
  const co = companyIdOf(game, c)
  const company = co ? companyOf(game, co) : undefined
  const options = (Object.keys(FAVORS) as Favor[]).filter((f) => FAVORS[f].circles.includes(c.circle))
  const [favor, setFavor] = useState<Favor>(options[0])
  const why = favorProblem(game, c, favor)
  const owes = c.owes > 0 ? `owes you ${c.owes === 1 ? 'a favor' : `${c.owes} favors`}` : c.owes < 0 ? `you owe ${c.owes === -1 ? 'a favor' : `${-c.owes} favors`}` : ''
  return (
    <div className="loan-row contact-row">
      <span className="small">
        <strong>{c.name}</strong> · {c.gender === 'male' ? 'Man' : 'Woman'} · {c.title} · {CIRCLES[c.circle].label} · age {c.age} · worth {compact(c.worth)}
        {c.bust && <span className="negative"> · lost it all</span>}
        {company && (
          <>
            {' · '}
            <button className="link-button" onClick={() => onCompany(company.id)} title={company.blurb}>
              {company.ticker ? `${company.short} (${company.ticker})` : company.short}
            </button>
          </>
        )}
        <br />
        <span className="muted">
          Met {c.met.startsWith('through') ? c.met : `at ${c.met}`}
          {owes ? ` · ${owes}` : ''}
        </span>
        <Bar value={c.closeness} />
      </span>
      <span className="button-wrap">
        <Btn {...props} action={{ type: 'net_catch_up', contactId: c.id }}>
          Catch up
        </Btn>
        {befriendProblem(game, c) === 'Already your friend' ? (
          <span className="muted small">Friend</span>
        ) : (
          <Btn {...props} action={{ type: 'net_befriend', contactId: c.id }} disabled={!!befriendProblem(game, c)} title={befriendProblem(game, c) ?? 'Add them to your friends list'}>
            Make a friend
          </Btn>
        )}
        <select className="select small" value={favor} onChange={(e) => setFavor(e.target.value as Favor)} title={FAVORS[favor].blurb}>
          {options.map((f) => (
            <option key={f} value={f} title={FAVORS[f].blurb}>
              {FAVORS[f].label}
            </option>
          ))}
        </select>
        <Btn {...props} action={{ type: 'net_favor', contactId: c.id, favor }} disabled={!!why} title={why ?? FAVORS[favor].blurb}>
          Ask
        </Btn>
      </span>
    </div>
  )
}

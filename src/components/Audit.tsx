import { useState } from 'react'
import { AUDITORS, auditFee, auditorName, auditorProblem, ownAuditor, type AuditorKind } from '../game/audit'
import { backlogOf } from '../game/perks'
import type { Business } from '../game/types'
import { compact, type ScreenProps } from './format'
import { Btn } from './ui'

type Props = ScreenProps & { b: Business }

/** Who audits the books: required once public, optional before. */
export function AuditorView(props: Props) {
  const { game, b } = props
  const kinds = (Object.keys(AUDITORS) as AuditorKind[]).filter((k) => k !== 'own' || ownAuditor(game, b))
  const [pick, setPick] = useState<AuditorKind>(b.audit?.kind ?? 'big4')
  const kind = kinds.includes(pick) ? pick : kinds[0]
  const why = auditorProblem(game, b, kind)
  const name = auditorName(game, b)
  return (
    <div className="sub-section">
      <h5>Auditor</h5>
      <p className="small">
        {name ? (
          <>
            <strong>{name}</strong> ({AUDITORS[b.audit!.kind].label.toLowerCase()}) audits the books for about {compact(auditFee(b, b.audit!.kind))} a year.
          </>
        ) : (
          'No auditor.'
        )}{' '}
        <span className="muted">
          {b.listing
            ? 'Public companies must be audited every year by an independent firm, so your own accounting firm cannot do it.'
            : 'Private companies don’t have to be audited, but an audit makes cooked books more likely to be caught and readies the company for an IPO.'}
        </span>
      </p>
      {b.ceo && (
        <div className="button-wrap">
          <select className="select small" value={kind} onChange={(e) => setPick(e.target.value as AuditorKind)}>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {k === 'own' ? (ownAuditor(game, b)?.name ?? AUDITORS.own.label) : `${AUDITORS[k].label} (${AUDITORS[k].firms.join(', ')})`} · {compact(auditFee(b, k))}/yr
              </option>
            ))}
          </select>
          <Btn {...props} action={{ type: 'biz_auditor', businessId: b.id, kind }} disabled={!!why || b.audit?.kind === kind} title={why ?? undefined}>
            Hire
          </Btn>
          {b.audit && !b.listing && (
            <Btn {...props} action={{ type: 'biz_auditor', businessId: b.id, kind: null }}>
              Stop audits
            </Btn>
          )}
        </div>
      )}
      {why && <p className="small negative">{why}</p>}
      <p className="muted small">
        The Big Four cost the most, catch the most and get the highest share price. A national firm is about a third cheaper; a regional firm is cheapest, can’t take on a company over $2B in sales,
        and the market discounts the shares about 8%.
        {kind === 'own' ? ' Your own firm books the fee as revenue.' : ''}
      </p>
    </div>
  )
}

/** Work from you and your other companies, last year and still to come. */
export function InHouseLine({ b }: { b: Business }) {
  const left = backlogOf(b)
  if (!b.inHouse && !left) return null
  const top = b.inHouse?.items.slice(0, 3) ?? []
  return (
    <p className="small">
      {b.inHouse ? (
        <>
          In-house work: <strong>{compact(b.inHouse.total)}</strong> of last year’s revenue came from you and your companies
          {top.length ? ` (${top.map((i) => `${i.label} ${compact(i.amount)}`).join(', ')}${b.inHouse.items.length > 3 ? ', …' : ''})` : ''}.
        </>
      ) : (
        'In-house work booked.'
      )}
      {left > 0 && <span className="muted"> {compact(left)} more booked for the years ahead.</span>}
    </p>
  )
}

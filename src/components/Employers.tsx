import { hireChance, CAREERS_BY_ID } from '../game/careers'
import { ENTRY_DIFFICULTY, TRACKS, ceoPackage, companyValue, employerOptions, entryPay, nextStep, pppOf, rungOf, rungTitle, rungsOf, seatHolder, seatPay, type Employer } from '../game/employers'
import type { Job } from '../game/types'
import { fmtMoney } from '../game/util'
import { compact, pct } from './format'
import { ActionButton, type PanelProps } from './Panels'

const KIND_LABEL = (e: Employer) =>
  e.kind === 'firm'
    ? e.companyId
      ? e.firm === 'law'
        ? 'Big law partnership'
        : 'Big Four partnership'
      : e.size === 'mid'
        ? `National ${e.firm === 'law' ? 'law' : 'accounting'} firm`
        : `Local ${e.firm === 'law' ? 'law' : 'accounting'} firm`
    : e.kind === 'public'
      ? `Listed company · ${e.size === 'large' ? 'large' : e.size === 'mid' ? 'mid-size' : 'small'}`
      : `Private company · ${e.size === 'mid' ? 'mid-size' : 'small'}`

/** Who's hiring for a career this year, each with what it pays and how high its ladder goes. */
export function EmployerPicker(props: PanelProps & { careerId: string }) {
  const { game, careerId } = props
  const c = CAREERS_BY_ID[careerId]
  const options = employerOptions(game, careerId)
  return (
    <ul className="job-list employer-list">
      {options.map((o, i) => {
        const rungs = rungsOf(o.track, o.employer.size)
        const top = rungTitle(rungs[rungs.length - 1], o.employer.size)
        const odds = Math.max(0.03, Math.min(0.95, hireChance(game, c) - ENTRY_DIFFICULTY[o.employer.size]))
        const value = o.employer.kind === 'firm' ? `partners make about ${compact(pppOf(o.employer))}` : `worth ${compact(companyValue(game, o.employer))}`
        return (
          <li key={i}>
            <div>
              <strong>{rungTitle(rungs[0], o.employer.size)}</strong> at <strong>{o.employer.name}</strong>
              <span className="muted small"> · {fmtMoney(entryPay(game, careerId, o.track, o.employer))}/yr</span>
              <div className="muted small">
                {KIND_LABEL(o.employer)} · {value} · {TRACKS[o.track].label} ladder, {rungs.length} steps up to {top} · {pct(odds)} chance
              </div>
            </div>
            <ActionButton {...props} action={{ type: 'apply_job', careerId, employer: i }} label="Apply" />
          </li>
        )
      })}
    </ul>
  )
}

/** Your employer, the ladder you're on, and what the year paid. */
export function EmployerCard(props: PanelProps & { job: Job }) {
  const { game, job } = props
  const e = job.employer!
  const rungs = rungsOf(job.track!, e.size)
  const r = rungOf(job)!
  const next = nextStep(job)
  const holder = !r.seat && !r.partner ? rungs.slice(job.level + 1).find((x) => x.seat) : undefined
  const boss = holder?.seat ? seatHolder(game, e, holder.seat) : undefined
  return (
    <>
      <p className="small">
        <strong>{e.name}</strong> <span className="muted">· {KIND_LABEL(e)}</span>
      </p>
      <ol className="ladder small">
        {rungs.map((x, i) => (
          <li key={i} className={i === job.level ? 'current' : i < job.level ? 'done muted' : 'muted'}>
            {rungTitle(x, e.size)}
            {i === job.level ? ' ← you' : ''}
          </li>
        ))}
      </ol>
      {r.partner === 'equity' && job.partner && (
        <p className="small">
          Partner since age {job.partner.since} · capital in the firm {fmtMoney(job.partner.capital)}
          {job.partner.owed > 0 ? ` (${fmtMoney(job.partner.owed)} still to pay in)` : ''} · draws {fmtMoney(job.salary)} a year
          {job.lastComp ? `, plus ${fmtMoney(job.lastComp.bonus)} profit share last year` : ''}
          {job.term ? ` · term ends at ${job.term}` : ''}
        </p>
      )}
      {r.seat && !job.businessId && (
        <p className="small">
          Package: {fmtMoney(seatPay(game, e, r.seat).salary)} salary, about {compact(seatPay(game, e, r.seat).bonus)} target bonus and {compact(seatPay(game, e, r.seat).stock)} in{' '}
          {e.kind === 'public' ? 'stock' : 'equity'} a year (a CEO here makes about {compact(ceoPackage(companyValue(game, e)))} in all).
        </p>
      )}
      {!r.partner && job.lastComp && (job.lastComp.bonus > 0 || job.lastComp.stock > 0) && (
        <p className="small muted">
          Last year: {fmtMoney(job.lastComp.bonus)} bonus
          {job.lastComp.stock ? `, ${fmtMoney(job.lastComp.stock)} in ${e.kind === 'public' ? 'shares (after tax they land in your portfolio)' : 'equity'}` : ''}.
        </p>
      )}
      {job.equity ? (
        <p className="small muted">
          Your equity: {pct(job.equity, 2)} of the company, about {compact(job.equity * companyValue(game, e))}. Paid out if you leave.
        </p>
      ) : null}
      {boss && (
        <p className="small muted">
          The {rungTitle(holder!, e.size)} seat: {boss.name}, in it since {boss.since}.
        </p>
      )}
      {job.businessId && <p className="small">You run the company. Find it under Empire → Business; the board sets your pay and can replace you.</p>}
      {next && <p className="small muted">{next}</p>}
    </>
  )
}

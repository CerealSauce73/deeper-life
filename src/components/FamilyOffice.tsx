import { bankLimit, bankLoan, lenderName } from '../game/credit'
import { OFFICES, dynastyOf, officeCost } from '../game/dynasty'
import { advisorFirmDef } from '../game/team'
import { firmOf, wealthOf, wealthValue } from '../game/wealth'
import { officeTrustee } from '../game/heirs'
import { PrivateBank } from './Bank'
import { Heirs, OfficeTiers } from './Family'
import { EstatePlanning } from './Estate'
import { TrustAndWill } from './Public'
import { compact, pct } from './format'
import type { PanelProps } from './Panels'
import { Managed } from './Team'
import { CioPolicyBox, WealthTeam } from './Wealth'

/** Everything that runs the family's money in one place: the office, its CIO, the managers and the bank that lends against it all. */
export function FamilyOfficePanel(props: PanelProps) {
  const { game } = props
  const office = dynastyOf(game).office
  const w = wealthOf(game)
  const adv = game.pros.advisor
  const bankFirm = advisorFirmDef(game)
  const loan = bankLoan(game)?.balance ?? 0
  const invested = game.managed.balance + wealthValue(game)
  const fees = (game.managed.fee ?? 0) + w.slices.reduce((a, x) => a + (x.firm === 'cio' ? 0 : x.fee || 0), 0)
  const cost = (office ? officeCost(game, office.tier) : 0) + (w.cio?.salary ?? 0) + fees
  const inhouse = w.slices.filter((x) => x.firm === 'cio').reduce((a, x) => a + x.balance, 0)
  const firms = new Set(w.slices.map((x) => firmOf(x.firm).name))
  return (
    <div className="panel-grid">
      <div className="info-card span-2">
        <h4>Family office</h4>
        <p className="muted small">How it fits together, the way the richest families run it:</p>
        <ol className="small">
          <li>
            <strong>The family office</strong> is your own staff for the family's money: taxes, trusts, the estate plan and bills.{' '}
            {office ? <span className="positive">You run a {OFFICES[office.tier].label.toLowerCase()}.</span> : <span className="muted">You don't have one yet.</span>}
          </li>
          <li>
            <strong>The CIO</strong> works inside it and oversees every manager, including your private bank. They compare each one to the market, move money between them and run some
            in-house. {w.cio ? <span className="positive">{w.cio.name} is your CIO.</span> : <span className="muted">Needs a single-family office or bigger.</span>}
          </li>
          <li>
            <strong>Your wealth manager</strong> runs your main account.{' '}
            {adv && bankFirm ? (
              <span className="positive">
                {adv.name} at {bankFirm.name}
                {w.cio ? ', reporting to your CIO' : ''}.
              </span>
            ) : (
              <span className="muted">None hired yet.</span>
            )}{' '}
            {w.slices.length > 0 && `Your CIO also uses ${[...firms].join(', ')}.`}
          </li>
          <li>
            <strong>Wills and trusts.</strong> Outside lawyers draft them; the office keeps them current and runs the trusts.{' '}
            {officeTrustee(game) ? (
              <span className="positive">Your office has its own trust company, so it can be trustee for the kids' trusts with no outside fee.</span>
            ) : (
              <span className="muted">A single-family office or bigger sets up its own trust company to act as trustee.</span>
            )}
          </li>
          <li>
            <strong>The private bank</strong> lends against all of it, so you can spend without selling. The bank that manages your money lends cheapest.{' '}
            <span className={loan ? '' : 'muted'}>
              {lenderName(game)}: {compact(loan)} borrowed of {compact(bankLimit(game))} available.
            </span>
          </li>
        </ol>
        <div className="ratio-grid">
          <div>
            <span className="muted small">Invested in all</span>
            <strong>{compact(invested)}</strong>
          </div>
          <div>
            <span className="muted small">Main account ({bankFirm?.name ?? 'wealth manager'})</span>
            <strong>{compact(game.managed.balance)}</strong>
          </div>
          <div>
            <span className="muted small">Run in-house by your CIO</span>
            <strong>{compact(inhouse)}</strong>
          </div>
          <div>
            <span className="muted small">With outside managers</span>
            <strong>{compact(wealthValue(game) - inhouse)}</strong>
          </div>
          <div>
            <span className="muted small">Borrowed from the bank</span>
            <strong>{compact(loan)}</strong>
          </div>
          <div>
            <span className="muted small">Yearly cost (office, CIO, fees)</span>
            <strong>
              {compact(cost)}
              {invested > 0 ? <span className="muted small"> · {pct(cost / invested, 2)}</span> : null}
            </strong>
          </div>
          <div>
            <span className="muted small">Estate tax cut</span>
            <strong>{office ? `-${pct(OFFICES[office.tier].estateCut)}` : '-'}</strong>
          </div>
        </div>
        <h5>Your office</h5>
        <OfficeTiers {...props} />
      </div>
      <div className="info-card span-2">
        <Managed {...props} />
        <CioPolicyBox {...props} />
        <WealthTeam {...props} />
      </div>
      <TrustAndWill {...props} />
      <EstatePlanning {...props} />
      <Heirs {...props} />
      <div className="info-card span-2">
        <PrivateBank {...props} />
      </div>
    </div>
  )
}

import {
  FIRM_TIERS,
  MAX_PARTNERS,
  PARTNERS_PER_OFFICE,
  RETAIN_LEVELS,
  admitProblem,
  askOf,
  capacity,
  equityOffer,
  equityPartners,
  mergeProblem,
  officeBill,
  partnerCount,
  pctText,
  salariedCap,
  salariedPartners,
  salariedPay,
  tierIndex,
  tierOf,
  NETWORK_FEE,
  NETWORK_MIN,
  networkPartners,
  networkRevenue,
} from '../game/practice'
import type { Business } from '../game/types'
import { compact, type ScreenProps } from './format'
import { Bar, Btn } from './ui'

type Props = ScreenProps & { b: Business }

const num = (n: number) => Math.round(n).toLocaleString('en-US')

/** Partners, clients and year-end payouts for a partnership firm. */
export function PartnersView(props: Props) {
  const { b, run, locked } = props
  const p = b.practice
  const n = partnerCount(b)
  const t = tierOf(b)
  const next = FIRM_TIERS[tierIndex(n) + 1]
  const cap = capacity(b)
  const control = b.ceo && !locked
  const partners = b.shareholders.map((h, i) => ({ h, i })).filter(({ h }) => h.kind === 'firm_partner')
  const others = 1 - b.ownership - partners.reduce((sum, { h }) => sum + h.share, 0)

  if (!p) return <p className="muted small">Partners, clients and payouts show up after the firm's first year.</p>

  return (
    <div className="partners-view">
      <div className="biz-stats">
        <div>
          <span className="muted small">Size</span>
          <strong>{t.name}</strong>
        </div>
        <div>
          <span className="muted small">Partners</span>
          <strong>{num(n)}</strong>
        </div>
        <div>
          <span className="muted small">Clients</span>
          <strong>
            {num(p.clients)} / {num(cap)}
          </strong>
        </div>
        <div>
          <span className="muted small">Average fee</span>
          <strong>{compact(p.fee)}</strong>
        </div>
        <div>
          <span className="muted small">Offices</span>
          <strong>{num(b.locations)}</strong>
        </div>
      </div>

      <div className="condition">
        <span className="muted small">
          Client load {Math.round((p.clients / Math.max(1, cap)) * 100)}%
          {p.turnedAway > 0 ? ` · turned away ${num(p.turnedAway)} clients last year. More partners would take them on.` : ''}
        </span>
        <Bar value={(p.clients / Math.max(1, cap)) * 100} kind={p.turnedAway > 0 ? 'low' : undefined} />
      </div>
      <p className="muted small">
        Each partner and their team looks after about {Math.round(t.clientsPer)} clients. {b.ceo ? 'You count as one while you run the firm. ' : ''}
        {next ? `At ${num(next.min)} partners the firm becomes ${next.name === 'Global network' ? 'a global network' : `a ${next.name.toLowerCase()}`}, with bigger clients and bigger fees.` : 'The firm is as big as the Big Four.'}{' '}
        New offices open on their own, one for every {PARTNERS_PER_OFFICE} partners.
      </p>

      <div className="sub-section">
        <h5>Year-end payouts</h5>
        {p.payout && p.payout.pot > 0 ? (
          <p className="small">
            Last year the partners shared <strong>{compact(p.payout.pot)}</strong>. Your {pctText(b.ownership)} came to <strong>{compact(p.payout.mine)}</strong>
            {!!p.payout.draw && (
              <>
                {' '}
                ({compact(p.payout.draw)} in monthly draws, {p.payout.mine >= p.payout.draw ? `${compact(p.payout.mine - p.payout.draw)} true-up at year end` : `${compact(p.payout.draw - p.payout.mine)} paid back`})
              </>
            )}
            {p.payout.perPartner > 0 && <> · other equity partners averaged {compact(p.payout.perPartner)} each (partners at a firm this size expect about {compact(t.comp)})</>}.
          </p>
        ) : (
          <p className="muted small">No payout last year. The profit went to keeping the firm's cash reserve topped up.</p>
        )}
        <label className="small">
          At year end{' '}
          <select className="select small" value={p.retain} disabled={!control} onChange={(e) => run({ type: 'firm_retain', businessId: b.id, retain: Number(e.target.value) })}>
            {RETAIN_LEVELS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        {!!p.draw && b.ownership < 0.999 && <p className="small">This year you draw {compact(p.draw / 12)} a month ({compact(p.draw)} in all), settled against your real share at year end.</p>}
        <p className="muted small">Payouts go to every owner by their share. Partners paid well below the going rate for two years may leave and take clients with them.</p>
      </div>

      <div className="sub-section">
        <h5>Partner candidates</h5>
        {!b.ceo && <p className="muted small">Only the managing partner can bring in new partners.</p>}
        {b.ceo && n >= MAX_PARTNERS && <p className="muted small">The firm is at its limit of {num(MAX_PARTNERS)} partners.</p>}
        {b.ceo && !p.candidates.length && n < MAX_PARTNERS && <p className="muted small">Nobody is ready this year. New candidates come up every year.</p>}
        {p.candidates.map((c, i) => {
          const ask = askOf(b, c)
          const bill = officeBill(b, c.count)
          const eqProblem = admitProblem(b, c, false)
          const salProblem = admitProblem(b, c, true)
          return (
            <div key={i} className="loan-row">
              <span className="small">
                <strong>{c.name}</strong> · {c.lateral ? 'from another firm' : c.count > 1 ? 'promoted from senior managers' : 'senior manager'} · skill {c.skill} · age {c.age}
                {c.book > 0 && <> · brings {num(c.book)} clients</>}
                <br />
                <span className="muted">
                  Pays in {compact(c.buyIn * c.count)} for {pctText(ask)} of the firm
                  {bill.offices > 0 && <> · needs {bill.offices} new office{bill.offices > 1 ? 's' : ''} ({compact(bill.cost)})</>}
                </span>
              </span>
              <span className="button-wrap">
                <Btn {...props} action={{ type: 'firm_admit', businessId: b.id, index: i, salaried: false }} disabled={!!eqProblem} title={eqProblem ?? 'They pay in capital and share the profits'} primary>
                  Make {c.count > 1 ? 'partners' : 'partner'}
                </Btn>
                {!c.lateral && (
                  <Btn
                    {...props}
                    action={{ type: 'firm_admit', businessId: b.id, index: i, salaried: true }}
                    disabled={!!salProblem}
                    title={salProblem ?? `No stake: they draw about ${compact(t.comp * 0.5)} a year each instead`}
                  >
                    Salaried
                  </Btn>
                )}
              </span>
            </div>
          )
        })}
      </div>

      <NetworkView {...props} />

      {p.merger && (
        <div className="sub-section">
          <h5>Merger offer</h5>
          <p className="small">
            <strong>{p.merger.name}</strong> wants to merge: {p.merger.partners === 1 ? p.merger.lead ?? 'one partner' : `${num(p.merger.partners)} partners`} and {num(p.merger.clients)} clients. Their side would own{' '}
            {pctText(p.merger.share)} of the combined firm.
          </p>
          <div className="button-wrap">
            <Btn {...props} action={{ type: 'firm_merge', businessId: b.id, accept: true }} disabled={!!mergeProblem(b)} title={mergeProblem(b) ?? undefined} primary>
              Merge
            </Btn>
            <Btn {...props} action={{ type: 'firm_merge', businessId: b.id, accept: false }} disabled={!b.ceo}>
              Turn down
            </Btn>
          </div>
        </div>
      )}

      <div className="sub-section">
        <h5>
          Partners ({num(equityPartners(b) + (b.ceo ? 1 : 0))} owners{salariedPartners(b) ? `, ${num(salariedPartners(b))} salaried` : ''})
        </h5>
        <div className="loan-row">
          <span className="small">
            <strong>You</strong> {b.ceo ? '(managing partner)' : ''} · {pctText(b.ownership)}
          </span>
        </div>
        {partners.map(({ h, i }) => {
          const offer = h.salaried ? equityOffer(b, h) : null
          return (
            <div key={i} className="loan-row">
              <span className="small">
                <strong>{h.name}</strong>
                {(h.count ?? 1) > 1 && <> · {num(h.count ?? 1)} partners</>} · {h.salaried ? 'salaried' : pctText(h.share)} · age {h.age}
                {!h.salaried && h.lastPayout !== undefined && <> · last payout {compact(h.lastPayout)}{(h.count ?? 1) > 1 ? ' each' : ''}</>}
                {(h.unhappy ?? 0) > 0 && <span className="negative"> · unhappy with pay</span>}
              </span>
              {offer && (
                <Btn {...props} action={{ type: 'firm_equity', businessId: b.id, holder: i }} disabled={!b.ceo} title={`They pay in ${compact(offer.capital)} for ${pctText(offer.ask)}`}>
                  Make equity partner{(h.count ?? 1) > 1 ? 's' : ''}
                </Btn>
              )}
            </div>
          )
        })}
        {others > 0.0001 && <p className="muted small">Other owners (investors and co-founders) hold {pctText(others)}. See Ownership & money.</p>}
        {salariedPartners(b) > 0 && (
          <p className="muted small">
            Salaried partners cost {compact(salariedPay(b))} a year, take on a bit less work, and drift off after about five years without equity. The firm can keep {num(salariedCap(b))} at most.
          </p>
        )}
      </div>
    </div>
  )
}

/** Member firms abroad that practice under your name. */
function NetworkView(props: Props) {
  const { b } = props
  const net = b.practice?.network
  const n = partnerCount(b)
  if (n < NETWORK_MIN && !net?.members.length) return null
  const members = net?.members ?? []
  return (
    <div className="sub-section">
      <h5>Global network</h5>
      <p className="muted small">
        The Big Four are networks: each country has its own partnership that shares the brand, standards and technology, and pays the network {NETWORK_FEE * 100}% of
        its revenue. Member firms stay owned by their own partners. One member's scandal hurts every firm with your name.
      </p>
      {members.length > 0 && (
        <p className="small">
          {members.length} member firm{members.length > 1 ? 's' : ''} · {num(networkPartners(b))} partners · {compact(networkRevenue(b))} in revenue · network fees{' '}
          {compact(networkRevenue(b) * NETWORK_FEE)} a year · whole network {num(n + networkPartners(b))} partners and {compact(networkRevenue(b) + b.lastYear.revenue)}
        </p>
      )}
      {members.map((m) => (
        <div key={m.country} className="loan-row">
          <span className="small">
            <strong>{m.name}</strong> · {m.country} · {num(m.partners)} partners · {compact(m.revenue)} revenue · joined {m.joined}
          </span>
        </div>
      ))}
      {net?.offer ? (
        <div className="loan-row">
          <span className="small">
            <strong>{net.offer.name}</strong> in {net.offer.country} wants to join: {num(net.offer.partners)} partners, {compact(net.offer.revenue)} revenue. Fees would be about{' '}
            {compact(net.offer.revenue * NETWORK_FEE)} a year.
          </span>
          <span className="button-wrap">
            <Btn {...props} action={{ type: 'firm_network', businessId: b.id, accept: true }} disabled={!b.ceo} primary>
              Welcome them
            </Btn>
            <Btn {...props} action={{ type: 'firm_network', businessId: b.id, accept: false }} disabled={!b.ceo}>
              Turn down
            </Btn>
          </span>
        </div>
      ) : (
        <p className="muted small">Firms abroad ask to join now and then, more often when your name is strong.</p>
      )}
    </div>
  )
}

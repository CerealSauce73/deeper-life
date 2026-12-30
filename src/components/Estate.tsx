import { useState } from 'react'
import { AmountPick } from './AmountPick'
import {
  CRT_PAYOUT,
  DYNASTY_PAYOUT,
  DYNASTY_RETURN,
  GRAT_SHARES,
  GRAT_YEARS,
  HURDLE,
  ILIT_SIZES,
  attorney,
  crtDeduction,
  crtProblem,
  dynastyProblem,
  estateOf,
  flpBase,
  flpDiscount,
  flpProblem,
  flpRisk,
  gratProblem,
  ilitProblem,
  premiumFor,
  toolSavings,
} from '../game/estate'
import { giftTax } from '../game/heirs'
import { PRO_FIRMS } from '../game/team'
import { compact, pct } from './format'
import { Btn } from './ui'
import type { PanelProps } from './Panels'

const AMOUNTS = [1e6, 5e6, 10e6, 25e6, 100e6, 500e6, 1e9, 5e9]

/** The estate planning attorney's tools, with what each saves your heirs. */
export function EstatePlanning(props: PanelProps) {
  const { game } = props
  const e = estateOf(game)
  const [dyn, setDyn] = useState(10e6)
  const [gratOn, setGratOn] = useState<string>(game.businesses.find((b) => !b.parentId)?.id ?? 'cash')
  const [gratShare, setGratShare] = useState(0.25)
  const [gratCash, setGratCash] = useState(10e6)
  const [ilit, setIlit] = useState(ILIT_SIZES[1])
  const [crt, setCrt] = useState(10e6)
  if (game.character.age < 25) return null
  const lawyer = game.pros.estate
  const firm = lawyer?.firm ? PRO_FIRMS[lawyer.firm] : undefined
  const save = toolSavings(game)
  const cash = gratOn === 'cash'
  const gratArgs = cash ? { amount: gratCash } : { businessId: gratOn, amount: gratShare }
  const gWhy = gratProblem(game, cash ? undefined : gratOn, gratArgs.amount)
  const dWhy = dynastyProblem(game, dyn)
  const iWhy = ilitProblem(game, ilit)
  const fWhy = flpProblem(game)
  const cWhy = crtProblem(game, crt)
  return (
    <div className="info-card span-2">
      <h4>Estate planning</h4>
      <p className="muted small">
        How the richest families pass fortunes down without losing {pct(0.4)} to estate tax. Each tool needs an estate planning attorney (hire one under Team & boards, in the Empire tab). Better firms
        cost more, win bigger discounts and hold up better when the IRS audits the estate.
      </p>
      <p className="small">
        {lawyer ? (
          <>
            Your attorney: <strong>{lawyer.name}</strong>
            {firm ? ` at ${firm.name}` : ''} · level {attorney(game).toFixed(1)}
          </>
        ) : (
          <span className="negative">No estate attorney yet. Hire one under Team & boards, in the Empire tab.</span>
        )}
        {(save.flp || save.dynasty || save.passed || save.ilit) > 0 && (
          <span className="muted">
            {' '}
            · estate tax saved so far: about {compact(save.flp + save.dynasty + save.passed)}
            {save.ilit ? `, plus ${compact(save.ilit)} of tax-free insurance to pay what's left` : ''}
          </span>
        )}
      </p>

      <h5>Dynasty trust</h5>
      <p className="muted small">
        Money in a dynasty trust is out of your estate, and never taxed again when your children or grandchildren die. It grows about {pct(DYNASTY_RETURN, 1)} a year. After you die it pays your heir{' '}
        {pct(DYNASTY_PAYOUT)} a year. Uses your lifetime gift exemption; past that, gift tax applies.
        {e.dynasty ? ` Yours holds ${compact(e.dynasty.balance)} (you put in ${compact(e.dynasty.funded)}).` : ''}
      </p>
      <div className="button-wrap">
        <AmountPick amounts={AMOUNTS} value={dyn} onChange={setDyn} />
        <Btn {...props} action={{ type: 'estate_dynasty', amount: dyn }} disabled={!!dWhy} title={dWhy ?? undefined}>
          {e.dynasty ? 'Add to it' : 'Set it up'}
        </Btn>
        <span className="muted small">{dWhy ?? (giftTax(game, dyn) ? `Gift tax: ${compact(giftTax(game, dyn))}` : 'No gift tax: under your exemption.')}</span>
      </div>

      <h5>GRATs</h5>
      <p className="muted small">
        Put a company stake (or cash) in for {GRAT_YEARS} years. You get it all back plus {pct(HURDLE)} a year; anything it grew beyond that goes to your children tax-free, as shares or into their
        trusts. If it grows less, it all comes back and you only lose the legal fees. Best on a company about to take off.
      </p>
      {e.grats.length > 0 && (
        <ul className="small">
          {e.grats.map((t) => {
            const b = t.businessId ? game.businesses.find((x) => x.id === t.businessId) : undefined
            return (
              <li key={t.id}>
                {b ? `${pct(t.amount, 1)} of ${b.name}` : `${compact(t.amount)} cash`}, worth {compact(t.start)} going in · needs to beat {compact(t.start * (1 + t.hurdle) ** GRAT_YEARS)} · ends at{' '}
                {t.ends}
                {b ? ` (now ${compact(b.value * t.amount)})` : ''}
              </li>
            )
          })}
        </ul>
      )}
      <div className="button-wrap">
        <select className="select small" value={gratOn} onChange={(ev) => setGratOn(ev.target.value)}>
          {game.businesses
            .filter((b) => !b.parentId)
            .map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({pct(b.ownership)} yours)
              </option>
            ))}
          <option value="cash">Cash in the market</option>
        </select>
        {cash ? (
          <AmountPick amounts={AMOUNTS} value={gratCash} onChange={setGratCash} />
        ) : (
          <select className="select small" value={gratShare} onChange={(ev) => setGratShare(Number(ev.target.value))}>
            {GRAT_SHARES.map((a) => (
              <option key={a} value={a}>
                {pct(a)} of your stake
              </option>
            ))}
          </select>
        )}
        <Btn {...props} action={{ type: 'estate_grat', ...gratArgs }} disabled={!!gWhy} title={gWhy ?? undefined}>
          Start a GRAT
        </Btn>
        {gWhy && <span className="muted small">{gWhy}</span>}
      </div>
      {e.passed > 0 && <p className="muted small">GRATs have passed {compact(e.passed)} to your children so far, tax-free.</p>}

      <h5>Life insurance trust (ILIT)</h5>
      <p className="muted small">
        A policy owned by a trust pays out tax-free when you die, outside your estate, so your heirs can pay the estate tax without selling the companies. Premiums rise with age and fall with good
        health.
        {e.ilit ? ` Yours pays ${compact(e.ilit.benefit)} for ${compact(e.ilit.premium)} a year.` : ''}
      </p>
      <div className="button-wrap">
        {e.ilit ? (
          <Btn {...props} action={{ type: 'estate_ilit_cancel' }} danger>
            Let the policy lapse
          </Btn>
        ) : (
          <>
            <select className="select small" value={ilit} onChange={(ev) => setIlit(Number(ev.target.value))}>
              {ILIT_SIZES.map((a) => (
                <option key={a} value={a}>
                  {compact(a)} payout · {compact(premiumFor(game, a))}/yr
                </option>
              ))}
            </select>
            <Btn {...props} action={{ type: 'estate_ilit', benefit: ilit }} disabled={!!iWhy} title={iWhy ?? undefined}>
              Buy the policy
            </Btn>
            {iWhy && <span className="muted small">{iWhy}</span>}
          </>
        )}
      </div>

      <h5>Family limited partnership</h5>
      <p className="muted small">
        Your investments, rentals and private company stakes (about {compact(flpBase(game))} today) go into a family partnership. Shares in it are hard to sell and carry no control, so the IRS values
        them about {pct(flpDiscount(game))} lower. There's a {pct(flpRisk(game))} chance an audit throws the discount out.
        {e.flp ? ` Set up at ${e.flp.since}; expected estate tax saved: ${compact(save.flp)}.` : ''}
      </p>
      {!e.flp && (
        <div className="button-wrap">
          <Btn {...props} action={{ type: 'estate_flp' }} disabled={!!fWhy} title={fWhy ?? undefined}>
            Form the partnership
          </Btn>
          {fWhy && <span className="muted small">{fWhy}</span>}
        </div>
      )}

      <h5>Charitable remainder trust</h5>
      <p className="muted small">
        Give money to a trust that pays you {pct(CRT_PAYOUT)} of its value a year for life. What's left goes to charity when you die, so it's out of your estate, and you get an income tax deduction
        now.
        {e.crt ? ` Yours holds ${compact(e.crt.balance)}.` : ''}
      </p>
      <div className="button-wrap">
        <AmountPick amounts={AMOUNTS} value={crt} onChange={setCrt} />
        <Btn {...props} action={{ type: 'estate_crt', amount: crt }} disabled={!!cWhy} title={cWhy ?? undefined}>
          Give it
        </Btn>
        <span className="muted small">{cWhy ?? `Tax deduction worth about ${compact(crtDeduction(game, crt))}.`}</span>
      </div>
    </div>
  )
}

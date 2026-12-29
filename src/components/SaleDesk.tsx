import { useState } from 'react'
import { BANKERS, STYLES, buyersFor, fairValue, needsReview, priceFor, saleProblem, type Banker, type NcGeo, type NcScope, type Offer, type SaleStyle } from '../game/sale'
import type { Business } from '../game/types'
import { compact, pct, type ScreenProps } from './format'
import { Btn } from './ui'

const termsLine = (o: Offer) =>
  [
    `${pct(o.cash)} cash at closing`,
    o.stock ? `${pct(o.stock)} in ${o.buyer} stock` : '',
    o.earnout ? `${pct(o.earnout)} earnout over 3 years` : '',
    o.rollover ? `${pct(o.rollover)} rolled into the new company` : '',
    `${pct(o.escrow)} held in escrow`,
    o.stay ? `you stay ${o.stay} yr` : 'you can leave at closing',
  ]
    .filter(Boolean)
    .join(' · ')

/** Selling a company like it really happens: banker, first-round bids, final offers, terms and non-compete, diligence, closing. */
export function SaleDesk(props: ScreenProps & { b: Business }) {
  const { game, b } = props
  const p = b.sale
  const [banker, setBanker] = useState<Banker>(fairValue(b) >= 500e6 ? 'bulge' : fairValue(b) >= 10e6 ? 'boutique' : 'broker')
  const [style, setStyle] = useState<SaleStyle>('targeted')
  const [keep, setKeep] = useState<string[]>([])
  const [pick, setPick] = useState('')
  const [ncYears, setNcYears] = useState(5)
  const [ncScope, setNcScope] = useState<NcScope>('industry')
  const [ncGeo, setNcGeo] = useState<NcGeo>('world')
  const [stay, setStay] = useState<number | null>(null)

  if (!p) {
    const why = saleProblem(game, b, banker)
    const v = fairValue(b)
    const bk = BANKERS[banker]
    const buyers = v >= 25e6 ? buyersFor(game, b) : []
    return (
      <div className="info-card">
        <h5>Sell the company</h5>
        <p className="muted small">
          Worth about {compact(v)}
          {b.listing ? ' with a takeover premium' : ''}. A banker finds buyers, the accountants check the books, buyers bid twice, then you negotiate terms, go exclusive and survive due diligence
          before it closes.
          {v >= 25e6 &&
            ` ${buyers.length} buyer${buyers.length === 1 ? '' : 's'} could afford it${
              buyers.length
                ? `, like ${buyers
                    .slice(0, 3)
                    .map((x) => x.name)
                    .join(', ')}`
                : ''
            }.`}
        </p>
        <div className="button-wrap">
          <select className="select small" value={banker} onChange={(e) => setBanker(e.target.value as Banker)}>
            {(Object.keys(BANKERS) as Banker[]).map((k) => (
              <option key={k} value={k}>
                {BANKERS[k].label}: {(BANKERS[k].fee * 100).toFixed(1)}% fee
              </option>
            ))}
          </select>
          <select className="select small" value={style} onChange={(e) => setStyle(e.target.value as SaleStyle)}>
            {(Object.keys(STYLES) as SaleStyle[]).map((k) => (
              <option key={k} value={k}>
                {STYLES[k].label}
              </option>
            ))}
          </select>
          <Btn {...props} action={{ type: 'sale_start', businessId: b.id, banker, style }} disabled={!!why} title={why ?? undefined} primary>
            Hire the banker ({compact(bk.retainer)})
          </Btn>
          <Btn
            {...props}
            action={{ type: 'biz_sell', businessId: b.id }}
            disabled={!!b.listing && b.ownership < 0.5}
            title="Take the first buyer who can close fast: about 20% under what a proper sale would get, but no non-compete"
          >
            Quick sale ({compact(Math.round(v * 0.8 * b.ownership))})
          </Btn>
        </div>
        <p className="muted small">
          {bk.blurb} {STYLES[style].blurb}
        </p>
        {why && <p className="small negative">{why}</p>}
      </div>
    )
  }

  const bk = BANKERS[p.banker]
  return (
    <div className="info-card">
      <h5>
        Selling {b.name} · {bk.label}, {STYLES[p.style].label.toLowerCase()}
      </h5>
      <p className="muted small">
        Quality of earnings: {p.issues.join('; ')}. Buyers believe {pct(p.qoe)} of the profit in your books.{p.leaked ? ' Word of the sale is out.' : ''}
      </p>

      {p.stage === 'bids' && (
        <>
          <p className="small">First-round bids. Pick who goes to the final round: more bidders push prices up.</p>
          <ul className="small plain-list">
            {p.bids.map((x) => (
              <li key={x.id}>
                <label>
                  <input type="checkbox" checked={keep.includes(x.id)} onChange={(e) => setKeep(e.target.checked ? [...keep, x.id] : keep.filter((k) => k !== x.id))} /> <strong>{x.buyer}</strong>{' '}
                  {x.ticker ? `(${x.ticker})` : ''} · {x.kind === 'pe' ? 'buyout firm' : 'strategic buyer'} · {compact(x.low)} to {compact(x.high)}
                </label>
              </li>
            ))}
          </ul>
          <Btn {...props} action={{ type: 'sale_shortlist', businessId: b.id, keep: keep.length ? keep : p.bids.map((x) => x.id) }} primary>
            {keep.length ? `Invite ${keep.length} to the final round` : 'Invite them all'}
          </Btn>
        </>
      )}

      {p.stage === 'final' && (
        <>
          <p className="small">
            Final offers. Buyout firms want you to roll part of your stake and stay; strategic buyers pay more cash. Every buyer asks for a 5-year worldwide non-compete over the whole industry: give
            less and the price drops.
          </p>
          <ul className="small plain-list">
            {p.offers.map((o) => (
              <li key={o.id}>
                <label>
                  <input type="radio" name={`offer-${b.id}`} checked={pick === o.id} onChange={() => (setPick(o.id), setStay(o.stay))} /> <strong>{o.buyer}</strong> · {compact(o.price)} ·{' '}
                  {termsLine(o)}
                  {needsReview(b, o) ? ' · needs antitrust review' : ''}
                </label>
              </li>
            ))}
          </ul>
          {(() => {
            const o = p.offers.find((x) => x.id === pick)
            if (!o) return <p className="muted small">Pick an offer to negotiate its terms.</p>
            const st = stay ?? o.stay
            const price = priceFor(o, { ncYears, ncScope, ncGeo, stay: st })
            return (
              <>
                <div className="button-wrap">
                  <span className="small">Non-compete</span>
                  <select className="select small" value={ncYears} onChange={(e) => setNcYears(Number(e.target.value))}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} year{n === 1 ? '' : 's'}
                      </option>
                    ))}
                  </select>
                  <select className="select small" value={ncScope} onChange={(e) => setNcScope(e.target.value as NcScope)}>
                    <option value="industry">The whole industry</option>
                    <option value="products">Only what it sells</option>
                  </select>
                  <select className="select small" value={ncGeo} onChange={(e) => setNcGeo(e.target.value as NcGeo)}>
                    <option value="world">Worldwide</option>
                    <option value="country">This country only</option>
                  </select>
                  <span className="small">Stay on</span>
                  <select className="select small" value={st} onChange={(e) => setStay(Number(e.target.value))}>
                    {[0, 1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        {n ? `${n} yr` : 'Leave at closing'}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="small">
                  Price with these terms: <strong>{compact(price)}</strong>
                  {price !== o.price ? ` (${price > o.price ? '+' : ''}${compact(price - o.price)})` : ''}. About {pct(0.01 * ncYears)} of your share is put on the non-compete, which is taxed as
                  income, not as a capital gain. While it lasts, starting a company it covers means a lawsuit and paying back a quarter of what you got.
                </p>
                <Btn {...props} action={{ type: 'sale_sign', businessId: b.id, offerId: o.id, ncYears, ncScope, ncGeo, stay: st }} primary>
                  Sign the letter of intent and go exclusive
                </Btn>
              </>
            )
          })()}
        </>
      )}

      {p.stage === 'signed' && p.signed && (
        <>
          <p className="small">
            Signed with <strong>{p.signed.buyer}</strong> at {compact(p.signed.price)}
            {p.retraded ? ` (cut from ${compact(p.retraded)} after diligence)` : ''}. {termsLine(p.signed)}. Non-compete: {p.signed.ncYears} yr,{' '}
            {p.signed.ncScope === 'products' ? 'only what it sells' : 'the whole industry'}, {p.signed.ncGeo === 'world' ? 'worldwide' : 'this country'}. Banker's fee{' '}
            {compact(Math.max(bk.minFee, Math.round(p.signed.price * bk.fee)))}.
          </p>
          <Btn {...props} action={{ type: 'sale_close', businessId: b.id }} primary>
            {needsReview(b, p.signed) ? 'File with the regulators' : b.listing && b.ownership < 0.5 ? 'Put it to a shareholder vote' : 'Close the sale'}
          </Btn>
        </>
      )}

      {p.stage === 'review' && p.signed && <p className="small">The antitrust regulators are reviewing the sale to {p.signed.buyer}. You'll hear at year end.</p>}

      {p.stage !== 'review' && (
        <div className="button-wrap">
          <Btn {...props} action={{ type: 'sale_cancel', businessId: b.id }} danger>
            {p.stage === 'signed' ? 'Walk away' : 'Take it off the market'}
          </Btn>
        </div>
      )}
    </div>
  )
}

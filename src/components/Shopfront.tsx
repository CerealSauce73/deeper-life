import { BUSINESSES } from '../game/business'
import {
  FRANCHISE_SETUP,
  LOCAL_MAX,
  REFRANCHISE_SHARES,
  ROYALTIES,
  SUPPORT,
  brandOf,
  buildingPrice,
  franchiseProblem,
  leaveBrandCost,
  rampRate,
  refranchisePrice,
  stageOf,
  systemSize,
  type Royalty,
  type Support,
} from '../game/shopfront'
import type { Business } from '../game/types'
import { compact, pct, type ScreenProps } from './format'
import { Bar, Btn } from './ui'

type Props = ScreenProps & { b: Business }

/** What kind of shop this is, and the levers that come with it. */
export function ShopView(props: Props) {
  const { b, game, run, locked } = props
  const st = stageOf(b)
  const sh = b.shop ?? { regulars: st === 'local' ? 35 : 40 }
  const def = BUSINESSES[b.type]
  const ctl = b.ceo && !locked
  const owned = Math.min(b.locations, sh.owned ?? 0)
  const brand = brandOf(b)
  const fr = sh.fr
  const chains = (b.ops?.rivals ?? []).filter((r) => r.companyId)
  return (
    <div className="industry-view">
      {st === 'local' && (
        <>
          <p className="small">
            <strong>An independent {def.name.toLowerCase()}.</strong> Up to {LOCAL_MAX} locations under your own name, it lives on its regulars: people who come every week because they know you, your
            staff and what you make. Regulars take years to build, protect you when a chain moves in nearby, and let you charge more. Past {LOCAL_MAX} locations it becomes a chain.
          </p>
          <div className="condition">
            <span className="muted small">Regulars {Math.round(sh.regulars)}</span>
            <Bar value={sh.regulars} />
          </div>
          <p className="muted small">
            Each point of regulars over 35 adds sales
            {b.price === 'premium' ? ', and they make your premium prices stick' : '; with premium prices they also soften the drop in customers'}.{' '}
            {chains.length
              ? `${chains.length} chain${chains.length === 1 ? '' : 's'} nearby (${chains.map((r) => r.name).join(', ')}): ${sh.regulars >= 60 ? 'your regulars keep you safe' : 'they take your walk-ins'}.`
              : 'No big chains nearby yet.'}{' '}
            New shops make about {pct(rampRate(b))} of normal sales their first year while they find a crowd.
          </p>

          <h5>Behind the counter</h5>
          <p className="small">
            {sh.floor
              ? 'You work shifts most days. Regulars grow faster, sales are a little higher and you save a wage, but it costs you time and some happiness.'
              : 'You leave the counter to your staff. Working it yourself builds regulars fastest, but takes time away from everything else.'}
          </p>
          <div className="button-wrap">
            <Btn
              {...props}
              action={{ type: 'shop_floor', businessId: b.id, on: !sh.floor }}
              disabled={!ctl || (!sh.floor && !!game.job)}
              title={!sh.floor && game.job ? 'You have a job: no time for shifts' : undefined}
            >
              {sh.floor ? 'Stop working shifts' : 'Work the counter yourself'}
            </Btn>
          </div>

          <h5>Your building</h5>
          <p className="small">
            {owned
              ? `You own ${owned === b.locations ? (b.locations === 1 ? 'the building' : 'all your buildings') : `${owned} of ${b.locations} buildings`}: no rent there, just property tax and upkeep (about 2.5% of the price a year).`
              : `You rent. The lease comes up every five years and the landlord raises it${sh.rentHike && sh.rentHike > 1 ? `: rent is ${pct(sh.rentHike - 1)} above where you started` : ''}. Next renewal in ${sh.lease ?? 5} year${(sh.lease ?? 5) === 1 ? '' : 's'}.`}
          </p>
          <div className="button-wrap">
            {owned < b.locations && (
              <Btn {...props} action={{ type: 'shop_buy_building', businessId: b.id }} disabled={!ctl || b.cash < buildingPrice(b)} title="Paid from business cash">
                Buy {owned ? 'another' : 'the'} building ({compact(buildingPrice(b))})
              </Btn>
            )}
            {owned > 0 && (
              <Btn {...props} action={{ type: 'shop_sell_building', businessId: b.id }} disabled={!ctl}>
                Sell a building and lease it back
              </Btn>
            )}
          </div>
        </>
      )}

      {st === 'chain' && (
        <>
          <p className="small">
            <strong>A chain of {systemSize(b).toLocaleString('en-US')} stores</strong>
            {fr ? ` (${b.locations.toLocaleString('en-US')} your own, ${fr.units.toLocaleString('en-US')} franchised)` : ''}. The corner-shop charm is gone, but you buy supplies cheaper, your ads go
            further, people know the name so new stores open busy (about {pct(rampRate(b))} of normal sales the first year), and every store runs the same playbook. Big chains need a COO past 50
            stores and a CFO past 500.
          </p>
          {owned > 0 && (
            <p className="muted small">
              You still own {owned} building{owned === 1 ? '' : 's'} from the early days.
            </p>
          )}

          <h5>Franchising</h5>
          {!fr ? (
            <>
              <p className="small">
                Let other people open your stores with their own money. They pay a fee for each new store and a royalty on every sale; you train and support them. It's how most big food, fitness and
                convenience chains got big. The risk is your name in someone else's hands.
              </p>
              <div className="button-wrap">
                <Btn {...props} action={{ type: 'shop_franchise', businessId: b.id }} disabled={!ctl || !!franchiseProblem(b)}>
                  Start franchising ({compact(FRANCHISE_SETUP)})
                </Btn>
              </div>
              {franchiseProblem(b) && <p className="muted small">{franchiseProblem(b)}</p>}
            </>
          ) : (
            <>
              <div className="biz-stats">
                <div>
                  <span className="muted small">Franchised stores</span>
                  <strong>{fr.units.toLocaleString('en-US')}</strong>
                  {fr.last && (
                    <span className="muted small">
                      +{fr.last.opened} / -{fr.last.closed} last year
                    </span>
                  )}
                </div>
                <div>
                  <span className="muted small">Royalties</span>
                  <strong>{compact(fr.last?.royalties ?? 0)}</strong>
                </div>
                <div>
                  <span className="muted small">Franchise fees</span>
                  <strong>{compact(fr.last?.fees ?? 0)}</strong>
                </div>
                <div>
                  <span className="muted small">Support costs</span>
                  <strong>{compact(fr.last?.support ?? 0)}</strong>
                </div>
              </div>
              <div className="condition">
                <span className="muted small">How well franchisees run your stores {fr.quality}</span>
                <Bar value={fr.quality} />
              </div>
              <div className="settings-grid">
                <label>
                  Royalty
                  <select
                    className="select small"
                    value={fr.royalty}
                    disabled={!ctl}
                    onChange={(e) =>
                      run({
                        type: 'shop_terms',
                        businessId: b.id,
                        royalty: Number(e.target.value) as Royalty,
                      })
                    }
                  >
                    {ROYALTIES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Support
                  <select
                    className="select small"
                    value={fr.support}
                    disabled={!ctl}
                    onChange={(e) =>
                      run({
                        type: 'shop_terms',
                        businessId: b.id,
                        support: e.target.value as Support,
                      })
                    }
                  >
                    {(Object.keys(SUPPORT) as Support[]).map((k) => (
                      <option key={k} value={k}>
                        {SUPPORT[k].label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="muted small">
                {SUPPORT[fr.support].blurb} New franchisees sign up faster with a better name, happy franchisees and a lower royalty. Badly run franchised stores drag down your reputation.
              </p>
              <h5>Sell company stores to franchisees</h5>
              <p className="small">About {compact(refranchisePrice(b))} a store. You stop paying their rent and staff and collect royalties instead: less revenue, steadier profit.</p>
              <div className="button-wrap">
                {REFRANCHISE_SHARES.map((share) => {
                  const n = Math.floor(b.locations * share)
                  return (
                    <Btn
                      key={share}
                      {...props}
                      action={{
                        type: 'shop_refranchise',
                        businessId: b.id,
                        share,
                      }}
                      disabled={!ctl || n < 1 || b.locations - n < 1}
                    >
                      Sell {n.toLocaleString('en-US')} ({compact(refranchisePrice(b) * n)})
                    </Btn>
                  )
                })}
              </div>
            </>
          )}
        </>
      )}

      {st === 'franchisee' && brand && (
        <>
          <p className="small">
            <strong>A {brand.name} franchise.</strong> {brand.blurb} People know the name from day one and new units open busy (about {pct(rampRate(b))} of normal sales the first year). In return the
            brand runs the show:
          </p>
          <ul className="small">
            <li>
              {pct(brand.royalty)} of every sale in royalties and {pct(brand.adFund)} to the national ad fund ({compact(b.lastYear.revenue * (brand.royalty + brand.adFund))} last year).
            </li>
            <li>The brand sets the menu, the prices and the suppliers, and runs the ads. Those settings are locked.</li>
            <li>Your reputation follows the brand's ({brand.rep}): you can't sink it much, or lift it much.</li>
            <li>
              Inspectors visit every year. Three failed inspections in a row and you're in default and pay a penalty.
              {sh.strikes ? <strong className="negative"> Failed {sh.strikes} so far.</strong> : ' None failed right now.'}
            </li>
            <li>Each new unit costs {compact(brand.fee)} in franchise fees on top of the build-out.</li>
          </ul>
          {sh.brand && (
            <>
              <h5>Go independent</h5>
              <p className="small">
                Buy out the contract and take the signs down. No more royalties or rules, but you start over with customers who came for the brand: reputation drops and you have no regulars.
              </p>
              <div className="button-wrap">
                <Btn {...props} action={{ type: 'shop_leave_brand', businessId: b.id }} disabled={!ctl || b.cash < leaveBrandCost(b)}>
                  Leave {brand.name} ({compact(leaveBrandCost(b))})
                </Btn>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}

import { RichList } from './Rivals'
import { Rename } from './Rename'
import { YachtYard } from './YachtYard'
import { SportsTeams } from './Sports'
import { MediaEmpire } from './Media'
import { CirclePanel } from './Circle'
import { Night } from './Night'
import { ChiefOfStaff } from './ChiefOfStaff'
import { Fleet } from './Fleet'
import { useState } from 'react'
import { busyPenalty } from '../game/business'
import { fameLabel, imageLabel } from '../game/fame'
import {
  AUTO_DOWN,
  AUTO_RATE,
  AUTO_YEARS,
  DEPOSIT,
  canFinance,
  dealerPrice,
  dealerPriceFor,
  directProblem,
  leadFor,
  fullName,
  preownedName,
  salesTerms,
  CATEGORY_NAMES,
  LUXURY,
  STAFF,
  staffWage,
  itemsValue,
  lifestyleCosts,
  relief,
  richRank,
  status,
  SECURITY,
  securityOf,
  DRINK_TYPE,
  type Drink,
} from '../game/luxury'
import { netWorth } from '../game/money'
import { MAKER } from '../game/companies'
import { comingProblem, isGenKind, makerPerks, productOf, relOfMake, tierLabel, yearOf } from '../game/world'
import type { SecurityTier, LuxuryCategory, OfficeId, StaffRole } from '../game/types'
import { fmtMoney } from '../game/util'
import { compact, pct, type ScreenProps } from './format'
import { Estates } from './Estates'
import { Passions } from './Passions'
import { Philanthropy } from './Philanthropy'
import { ItemEarners, MuseumPanel } from './Toys'
import { Garage } from './Garage'
import { Bar, Btn } from './ui'
import { OFFICES, hasRealOffice, leavingCost, workplace } from '../game/offices'

export type LifestyleView = 'showroom' | 'garage' | 'auction' | 'passions' | 'staff' | 'chief' | 'fleet' | 'mine' | 'islands' | 'sports' | 'media' | 'circle' | 'night' | 'rivals' | 'giving' | 'nonprofits'

/** Wine, whiskey or other spirits, for bottles in the Wine & spirits category. */
const drinkLabel = (kind: string) => (kind === 'own_spirit' ? 'spirits' : kind === 'own_wine' ? 'wine' : (DRINK_TYPE[kind] ?? 'wine'))
const SINGULAR: Record<LuxuryCategory, string> = { car: 'car', boat: 'boat', plane: 'aircraft', watch: 'watch', jewelry: 'jewelry', wine: 'wine', art: 'art' }

const SHOP_CATEGORIES: Exclude<LuxuryCategory, 'art'>[] = ['car', 'boat', 'plane', 'watch', 'jewelry', 'wine']

const brandId = (make: string) => make.toLowerCase().replace(/[^a-z0-9]+/g, '-')

/** Models grouped by maker, cheapest maker first, each maker's models in price order. */
function byBrand(cat: Exclude<LuxuryCategory, 'art'>): [string, [string, (typeof LUXURY)[string]][]][] {
  const groups = new Map<string, [string, (typeof LUXURY)[string]][]>()
  for (const [kind, d] of Object.entries(LUXURY)) if (d.category === cat && !kind.startsWith('cy_')) groups.set(d.make, [...(groups.get(d.make) ?? []), [kind, d]])
  for (const list of groups.values()) list.sort(([, a], [, b]) => a.price - b.price)
  return [...groups.entries()].sort(([, a], [, b]) => a[0][1].price - b[0][1].price)
}

const CAR_ERAS = { all: 'All cars', new: 'On sale now', classic: 'No longer made' }
const DRINKS: Record<'all' | Drink, string> = { all: 'Everything', wine: 'Wine', whiskey: 'Whiskey', spirits: 'Cognac, tequila & rum' }

function Showroom(props: ScreenProps) {
  const { game } = props
  const [cat, setCat] = useState<Exclude<LuxuryCategory, 'art'> | 'used'>('car')
  const [era, setEra] = useState<keyof typeof CAR_ERAS>('all')
  const [drink, setDrink] = useState<'all' | Drink>('all')
  const young = game.character.age < 16
  const keep = ([kind]: [string, unknown]) =>
    cat === 'car' ? era === 'all' || (era === 'classic') === !!salesTerms(kind).classic : cat === 'wine' ? drink === 'all' || (DRINK_TYPE[kind] ?? 'wine') === drink : true
  const brands =
    cat === 'used'
      ? []
      : byBrand(cat)
          .map(([make, models]) => [make, models.filter(keep)] as const)
          .filter(([, models]) => models.length > 0)
  return (
    <>
      <nav className="tabs sub-tabs">
        {SHOP_CATEGORIES.map((c) => (
          <button key={c} className={cat === c ? 'active' : ''} onClick={() => setCat(c)}>
            {CATEGORY_NAMES[c]}
          </button>
        ))}
        <button className={cat === 'used' ? 'active' : ''} onClick={() => setCat('used')}>
          Pre-owned
        </button>
      </nav>
      {young && <p className="muted">You can window shop, but you need to be 16 to buy.</p>}
      {cat === 'used' && <Preowned {...props} />}
      {cat !== 'used' && (
        <div className="button-wrap">
          {cat === 'car' && (
            <select className="select small" value={era} onChange={(e) => setEra(e.target.value as keyof typeof CAR_ERAS)}>
              {Object.entries(CAR_ERAS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          )}
          {cat === 'wine' && (
            <select className="select small" value={drink} onChange={(e) => setDrink(e.target.value as 'all' | Drink)}>
              {Object.entries(DRINKS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          )}
          <span className="small muted">Jump to</span>
          <select className="select small" value="" onChange={(e) => document.getElementById(`brand-${e.target.value}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
            <option value="">Brand…</option>
            {brands.map(([make]) => (
              <option key={make} value={brandId(make)}>
                {make}
              </option>
            ))}
          </select>
        </div>
      )}
      {brands.map(([make, models]) => (
        <section key={make} id={`brand-${brandId(make)}`} className="brand-group">
          <h4 className="brand-head">
            {make}{' '}
            {MAKER[make] && relOfMake(game, make) >= 15 && (
              <span className="chip" title="Your relationship with the maker. See People > Companies.">
                {tierLabel(relOfMake(game, make))} · {relOfMake(game, make)}
              </span>
            )}{' '}
            <span className="muted small">
              · {models.length} model{models.length > 1 ? 's' : ''}, {compact(models[0][1].price)}
              {models.length > 1 ? ` to ${compact(models[models.length - 1][1].price)}` : ''}
            </span>
          </h4>
          <ul className="lux-grid">
            {models.map(([kind, d]) => {
              const yearly = Math.round(d.price * d.upkeep) + d.crew
              const owned = game.lifestyle.items.filter((i) => i.kind === kind).length
              return (
                <li key={kind} className="re-card">
                  <span className="make">{d.make}</span>
                  <h4>
                    {d.name} {owned > 0 && <span className="chip">owned ×{owned}</span>}
                    {isGenKind(kind) && <GenChip {...props} kind={kind} />}
                  </h4>
                  <p className="small specs">{d.specs}</p>
                  <p className="muted small">{d.blurb}</p>
                  <p className="small">
                    <strong>{fmtMoney(d.price)}</strong>{' '}
                    {/^\d{4} /.test(d.name) || salesTerms(kind).classic || d.category === 'wine'
                      ? 'market price'
                      : d.category === 'car' || d.category === 'boat' || d.category === 'plane'
                        ? 'MSRP'
                        : 'retail'}{' '}
                    · {compact(yearly)}/yr to keep{d.crew ? ' (with crew)' : ''}
                    <br />
                    <span className="muted">
                      Value {d.drift >= 0 ? `tends to rise ~${pct(d.drift)}` : `drops ~${pct(-d.drift)}`} a year · status +{d.status}
                    </span>
                  </p>
                  <BuyOptions {...props} kind={kind} />
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </>
  )
}

/** Dealership, factory order, or both, depending on the model. */
function BuyOptions(props: ScreenProps & { kind: string }) {
  const { game, kind } = props
  const d = LUXURY[kind]
  const t = salesTerms(kind)
  const young = game.character.age < 16
  const dealer = dealerPriceFor(game, kind)
  const problem = directProblem(game, kind)
  const lead = leadFor(game, kind)
  const deposit = lead ? Math.round(d.price * DEPOSIT) : d.price
  const shop = d.category === 'watch' || d.category === 'jewelry' ? 'boutique' : d.category === 'wine' ? 'merchant' : 'dealer'
  if (t.classic) return <p className="muted small">No longer made. Look for one on the pre-owned market.</p>
  // Buying from the maker at the same price the shop asks is the same button twice; show it only when it gets you something.
  const direct = t.direct && (!t.dealer || !!lead || dealer > d.price)
  const coming = comingProblem(game, kind)
  if (coming) {
    const promised = makerPerks(game, kind).access
    return promised ? (
      <div className="buy-options">
        <Btn {...props} action={{ type: 'order_direct', kind }} disabled={game.character.age < 18 || game.money < Math.round(d.price * DEPOSIT)} primary>
          Reserve yours: {compact(Math.round(d.price * DEPOSIT))} deposit
        </Btn>
        <span className="small muted">{d.make} promised you one. Delivered when it comes out.</span>
      </div>
    ) : (
      <p className="muted small">
        {coming}. Friends at {d.make} can get you an early allocation (People &gt; Companies).
      </p>
    )
  }
  return (
    <div className="buy-options">
      {t.dealer && (
        <div className="button-wrap">
          <Btn {...props} action={{ type: 'buy_luxury', kind }} disabled={young || game.money < dealer} primary>
            Buy from a {shop}: {compact(dealer)}
          </Btn>
          {canFinance(kind) && (
            <Btn
              {...props}
              action={{ type: 'buy_luxury', kind, finance: true }}
              disabled={game.character.age < 18 || game.money < dealer * AUTO_DOWN}
              title={`${pct(AUTO_DOWN)} down, the rest over ${AUTO_YEARS} years at ${pct(AUTO_RATE)}`}
            >
              Finance ({compact(dealer * AUTO_DOWN)} down)
            </Btn>
          )}
        </div>
      )}
      {t.dealer && dealer > d.price && <span className="muted small">Dealers add {pct(dealer / d.price - 1)} over MSRP on this hot model.</span>}
      {t.dealer && dealer < dealerPrice(kind) && <span className="small positive">VIP: you pay list price, not the dealer markup.</span>}
      {direct && (
        <div className="button-wrap">
          <Btn {...props} action={{ type: 'order_direct', kind }} disabled={game.character.age < 18 || !!problem || game.money < deposit}>
            {lead ? `Order from ${d.make}: ${compact(deposit)} deposit` : `Buy online from ${d.make}: ${compact(d.price)}`}
          </Btn>
        </div>
      )}
      {direct && (
        <span className={`small ${problem ? 'negative' : 'muted'}`}>
          {problem ?? (lead ? `MSRP, delivered in ${lead} year${lead > 1 ? 's' : ''}; the rest is due on delivery.` : 'MSRP, ships right away.')}
        </span>
      )}
    </div>
  )
}

function Preowned(props: ScreenProps) {
  const { game } = props
  // Grouped by maker, cheapest first within each.
  const list = [...(game.lifestyle.preowned ?? [])].sort((a, b) => LUXURY[a.kind].make.localeCompare(LUXURY[b.kind].make) || a.price - b.price)
  return (
    <>
      <p className="muted small">
        Used cars, boats, planes and watches for sale this year. Most are cheaper than new. Rare and limited models sell above list price, but you skip the waiting list and the invitation. New
        listings every birthday.
      </p>
      {!list.length && <p className="muted">The used market refreshes at your next birthday.</p>}
      <ul className="lux-grid">
        {list.map((l) => {
          const d = LUXURY[l.kind]
          return (
            <li key={l.id} className="re-card">
              <span className="make">
                {d.make} · {CATEGORY_NAMES[d.category]}
              </span>
              <h4>{preownedName(game, l)}</h4>
              <p className="small specs">{d.specs}</p>
              <p className="small">
                <strong>{fmtMoney(l.price)}</strong>{' '}
                <span className="muted">
                  · new {compact(d.price)}
                  {l.miles ? ` · ${l.miles}` : ''}
                </span>
              </p>
              <Btn {...props} action={{ type: 'buy_preowned', listingId: l.id }} disabled={game.character.age < 16 || game.money < l.price} primary>
                Buy
              </Btn>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Auction(props: ScreenProps) {
  const { game } = props
  const lots = game.lifestyle.auction
  return (
    <>
      <p className="muted small">
        A new auction is held every year. Art can soar if an artist becomes a sensation, or crash if they fall out of fashion. When you sell, it goes back under the hammer and the price can surprise
        you either way.
      </p>
      {!lots.length && <p className="muted">The next auction opens at your next birthday{game.character.age < 18 ? ' after you turn 18' : ''}.</p>}
      <ul className="lux-grid">
        {lots.map((lot) => (
          <li key={lot.id} className="re-card">
            <h4>"{lot.title}"</h4>
            <p className="muted small">{lot.artist}</p>
            <p className="small">
              <strong>{fmtMoney(lot.price)}</strong> reserve
            </p>
            <Btn {...props} action={{ type: 'buy_art', lotId: lot.id }} disabled={game.money < lot.price} primary>
              Bid and win
            </Btn>
          </li>
        ))}
      </ul>
    </>
  )
}

function StaffAndOffice(props: ScreenProps & { openOffice?: () => void }) {
  const { game } = props
  const l = game.lifestyle
  const adult = game.character.age >= 18
  const w = workplace(game)
  const noDesk = !hasRealOffice(game)
  return (
    <>
      <h4>Your office</h4>
      <p className="muted small">
        A real office helps you run several companies at once and impresses investors and boards. Right now: <strong>{w.name}</strong>
        {w.sqft ? ` (${w.sqft.toLocaleString('en-US')} sq ft${w.rent ? `, ${compact(w.rent)}/yr` : ''})` : ''} · prestige {w.prestige}.
        {busyPenalty(game) > 0 && ` You're stretched thin (−${busyPenalty(game)} to your management skill).`}
        {relief(game) > 0 && ` Your office and staff take ${relief(game)} points of strain off.`}
      </p>
      <ul className="lux-grid">
        {(Object.keys(OFFICES) as OfficeId[]).map((id) => {
          const o = OFFICES[id]
          const here = w.kind === id
          return (
            <li key={id} className={`re-card${here ? ' owned' : ''}`}>
              <h4>
                {o.name} {here && <span className="chip new">yours</span>}
              </h4>
              <p className="muted small">{o.blurb}</p>
              <p className="small">
                {o.setup ? `${compact(o.setup)} to move in · ` : ''}
                {o.rent ? `${compact(o.rent)}/yr rent` : 'no rent'} · prestige {o.prestige}
              </p>
              {here ? (
                <Btn {...props} action={{ type: 'set_office', office: null }}>
                  Give it up
                </Btn>
              ) : (
                <Btn {...props} action={{ type: 'set_office', office: id }} disabled={!adult || game.money < o.setup + leavingCost(game)} primary>
                  Move in
                </Btn>
              )}
            </li>
          )
        })}
        <li className={`re-card${w.kind === 'lease' || w.kind === 'owned' ? ' owned' : ''}`}>
          <h4>Office space {(w.kind === 'lease' || w.kind === 'owned') && <span className="chip new">yours</span>}</h4>
          <p className="muted small">Lease a suite, a floor or several floors in your city, or move into an office building you own. Bigger and better addresses help more.</p>
          {props.openOffice && (
            <button className="btn small primary" onClick={props.openOffice} disabled={!adult}>
              Find office space in Real estate
            </button>
          )}
        </li>
      </ul>
      <h4>Personal staff</h4>
      <ul className="lux-grid">
        {(Object.keys(STAFF) as StaffRole[]).map((role) => {
          const d = STAFF[role]
          const who = l.staff[role]
          return (
            <li key={role} className="re-card">
              <h4>
                {d.title} {who && <span className="chip new">{who}</span>}
              </h4>
              <p className="muted small">{d.blurb}</p>
              <ul className="small duties">
                {d.duties.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              <p className="small">
                <strong>In the game:</strong> {d.effect}
              </p>
              <p className="small">
                {role === 'chief_of_staff' ? `${fmtMoney(staffWage(game, role))}/yr · three levels up to $2.5M, and their errands, in the Chief of staff tab` : `${fmtMoney(d.wage)}/yr`}
              </p>
              {who ? (
                <Btn {...props} action={{ type: 'fire_staff', role }}>
                  Let {who} go
                </Btn>
              ) : (
                <Btn
                  {...props}
                  action={{ type: 'hire_staff', role }}
                  disabled={!adult || (d.needsOffice && noDesk)}
                  title={d.needsOffice && noDesk ? 'Needs an office with a front desk' : undefined}
                  primary
                >
                  Hire
                </Btn>
              )}
              {d.needsOffice && noDesk && !who && <span className="muted small"> Needs a real office first.</span>}
            </li>
          )
        })}
      </ul>
      <Security {...props} />
    </>
  )
}

function Security(props: ScreenProps) {
  const { game } = props
  const sec = securityOf(game)
  return (
    <>
      <h4>Security</h4>
      <p className="muted small">
        Protection against thieves, kidnappers and anyone else who comes after the rich. The bigger the team, the better the odds they stop trouble.
        {sec ? ` Right now: ${SECURITY[sec.tier].title.toLowerCase()}, led by ${sec.lead}.` : ' Right now you have none.'}
      </p>
      <ul className="lux-grid">
        {(Object.keys(SECURITY) as SecurityTier[]).map((t) => {
          const d = SECURITY[t]
          const here = sec?.tier === t
          return (
            <li key={t} className={`re-card${here ? ' owned' : ''}`}>
              <h4>
                {d.title} {here && <span className="chip new">yours</span>}
              </h4>
              <p className="muted small">{d.blurb}</p>
              <p className="small">
                {d.people} {d.people === 1 ? 'person' : 'people'} · {compact(d.cost)}/yr · stops {pct(d.protection)} of threats
              </p>
              {here ? (
                <Btn {...props} action={{ type: 'set_security', tier: null }}>
                  Let them go
                </Btn>
              ) : (
                <Btn {...props} action={{ type: 'set_security', tier: t }} disabled={game.character.age < 18} primary>
                  {sec ? 'Switch to this' : 'Hire'}
                </Btn>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}

function MyThings(props: ScreenProps) {
  const { game } = props
  const [kind, setKind] = useState<LuxuryCategory | 'all'>('all')
  const all = game.lifestyle.items
  const kinds = (Object.keys(CATEGORY_NAMES) as LuxuryCategory[]).filter((c) => all.some((i) => i.category === c))
  const shown = kind !== 'all' && kinds.includes(kind) ? kind : 'all'
  const items = shown === 'all' ? all : all.filter((i) => i.category === shown)
  const costs = lifestyleCosts(game)
  const rank = richRank(netWorth(game))
  return (
    <>
      <div className="ratio-grid">
        <div>
          <span className="muted small">Collection value</span>
          <strong>{fmtMoney(itemsValue(game))}</strong>
        </div>
        <div>
          <span className="muted small">Yearly costs</span>
          <strong>{fmtMoney(costs.total)}</strong>
        </div>
        <div>
          <span className="muted small">Status</span>
          <strong>{status(game)}</strong>
        </div>
        <div>
          <span className="muted small">Rich list</span>
          <strong>{rank ? `#${rank}` : 'Not yet'}</strong>
        </div>
      </div>
      <p className="muted small">
        Costs: {compact(costs.items)} upkeep and crews · {compact(costs.staff)} staff · {compact(costs.office)} office. The Fortune Ledger 400 starts at about $2.9B.
      </p>
      {(game.lifestyle.orders ?? []).length > 0 && (
        <>
          <h4>On order</h4>
          <ul className="biz-list">
            {game.lifestyle.orders!.map((o) => (
              <li key={o.id} className="loan-row">
                <span className="small">
                  <strong>{fullName(LUXURY[o.kind])}</strong> <span className="muted">· arrives at age {o.readyAt}</span>
                  <br />
                  {fmtMoney(o.paid)} paid, {fmtMoney(o.balance)} due on delivery
                </span>
                <Btn {...props} action={{ type: 'cancel_order', orderId: o.id }} danger>
                  Cancel (lose deposit)
                </Btn>
              </li>
            ))}
          </ul>
        </>
      )}
      <MuseumPanel {...props} />
      {!all.length && <p className="muted">You don't own anything fancy yet.</p>}
      {kinds.length > 1 && (
        <div className="chip-row">
          {(['all', ...kinds] as const).map((c) => {
            const list = c === 'all' ? all : all.filter((i) => i.category === c)
            return (
              <button key={c} className={`filter-chip${shown === c ? ' active' : ''}`} onClick={() => setKind(c)}>
                {c === 'all' ? 'Everything' : CATEGORY_NAMES[c]} ({list.length}) · {compact(list.reduce((sum, i) => sum + i.value, 0))}
              </button>
            )
          })}
        </div>
      )}
      <ul className="biz-list">
        {[...items]
          .sort((x, y) => (shown === 'all' ? 0 : y.value - x.value))
          .map((i) => {
            const gain = i.value - i.boughtFor
            return (
              <li key={i.id} className="loan-row">
                <span className="small">
                  <strong>{i.name}</strong>{' '}
                  {(i.category === 'boat' || i.category === 'plane') && <Rename {...props} kind="item" id={i.id} current={i.name} idea={i.category === 'boat' ? 'yacht' : 'plane'} />}{' '}
                  <span className="muted">
                    · {i.category === 'wine' ? drinkLabel(i.kind) : SINGULAR[i.category]} · since age {i.since}
                    {i.charter ? ' · on charter' : ''}
                  </span>
                  <br />
                  Worth {fmtMoney(i.value)}{' '}
                  <span className={gain >= 0 ? 'positive' : 'negative'}>
                    ({gain >= 0 ? '+' : ''}
                    {compact(gain)})
                  </span>
                </span>
                <span className="row-buttons">
                  <ItemEarners {...props} i={i} />
                  {i.category === 'wine' && (
                    <Btn {...props} action={{ type: 'drink_wine', itemId: i.id }}>
                      Open it
                    </Btn>
                  )}
                  <Btn {...props} action={{ type: 'sell_luxury', itemId: i.id }}>
                    {i.category === 'art' ? 'Send to auction' : 'Sell'}
                  </Btn>
                </span>
              </li>
            )
          })}
      </ul>
    </>
  )
}

export function Lifestyle(props: ScreenProps & { initialView?: LifestyleView; onClose: () => void; openOffice?: () => void }) {
  const { game, onClose } = props
  const [view, setView] = useState<LifestyleView>(props.initialView ?? 'showroom')
  const r = game.renown
  return (
    <div className="overlay" onClick={onClose}>
      <div className="panel dialog real-estate" onClick={(e) => e.stopPropagation()}>
        <div className="re-top">
          <div>
            <h2>Lifestyle & Influence</h2>
            <p className="muted small">
              Cash {fmtMoney(game.money)} · Fame {r.fame} ({fameLabel(r.fame).toLowerCase()}) · Image {r.image} ({imageLabel(r.image).toLowerCase()})
            </p>
          </div>
          <button className="btn small ghost" onClick={onClose}>
            Close
          </button>
        </div>
        <nav className="tabs">
          {(
            [
              ['showroom', 'Showroom'],
              ['garage', 'Garage'],
              ['auction', 'Art auction'],
              ['passions', 'Horses, shows & space'],
              ['staff', 'Staff & office'],
              ['chief', 'Chief of staff'],
              ['fleet', 'Yachts & jets'],
              ['mine', `My things (${game.lifestyle.items.length})`],
              ['islands', 'Islands'],
              ['sports', 'Sports teams'],
              ['media', 'Media'],
              ...(game.circle ? ([['circle', 'The Circle']] as [LifestyleView, string][]) : []),
              ...(game.vampire || game.hunter ? ([['night', game.vampire ? 'Vampire' : 'The hunt']] as [LifestyleView, string][]) : []),
              ['rivals', 'Rich list'],
              ['giving', 'Philanthropy'],
            ] as [LifestyleView, string][]
          ).map(([id, label]) => (
            <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="scroll-area">
          {view === 'showroom' && <Showroom {...props} />}
          {view === 'auction' && <Auction {...props} />}
          {view === 'garage' && <Garage {...props} />}
          {view === 'passions' && <Passions {...props} />}
          {view === 'staff' && <StaffAndOffice {...props} />}
          {view === 'chief' && <ChiefOfStaff {...props} />}
          {view === 'fleet' && (
            <>
              <YachtYard {...props} />
              <Fleet {...props} />
            </>
          )}
          {view === 'mine' && <MyThings {...props} />}
          {view === 'islands' && <Estates {...props} />}
          {view === 'sports' && <SportsTeams {...props} />}
          {view === 'media' && <MediaEmpire {...props} />}
          {view === 'circle' && <CirclePanel {...props} />}
          {view === 'night' && <Night {...props} />}
          {view === 'rivals' && <RichList {...props} />}
          {(view === 'giving' || view === 'nonprofits') && <Philanthropy {...props} initial={view === 'nonprofits' ? 'nonprofits' : 'gifts'} />}
        </div>
      </div>
    </div>
  )
}

/** Fame and image meters for the sidebar. */
export function RenownBars({ fame, image }: { fame: number; image: number }) {
  return (
    <div className="renown">
      <div className="stat-head small">
        <span>Fame</span>
        <span className="muted">{fameLabel(fame)}</span>
      </div>
      <Bar value={fame} kind="fame" />
      <div className="stat-head small">
        <span>Public image</span>
        <span className="muted">{imageLabel(image)}</span>
      </div>
      <Bar value={image} />
    </div>
  )
}

/** New, coming soon, or a hit, for models the makers came up with during your life. */
function GenChip(props: ScreenProps & { kind: string }) {
  const p = productOf(props.game, props.kind)
  if (!p) return null
  const year = yearOf(props.game)
  if (year < p.release) return <span className="chip new">Coming</span>
  if (year - p.release <= 1) return <span className={`chip new${p.verdict === 'hit' ? ' good' : ''}`}>{p.verdict === 'hit' ? 'New · a hit' : 'New'}</span>
  return null
}

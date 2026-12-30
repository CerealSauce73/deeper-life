import { ShopView } from './Shopfront'
import { BRANDS, brandFor, brandOf, franchiseStartup, isShop, shopTabLabel } from '../game/shopfront'
import { cityOf } from '../game/places'
import { netIncomeOf } from '../game/accounting'
import { Rename } from './Rename'
import { MoneyInput } from './AmountPick'
import { FinancialsPop } from './FinancialsPop'
import { businessNameIdea } from '../game/bizNames'
import { Angel } from './Angel'
import { useState } from 'react'
import {
  BUSINESSES,
  expandCost,
  openingsCap,
  CATEGORY_LABELS,
  MARKETING_LABELS,
  fairOwnerPay,
  overpaid,
  ownerPayOptions,
  PRICE_LABELS,
  STAFFING_LABELS,
  STRUCTURES,
  buyOutPrice,
  collateralLimit,
  fundAssets,
  heirCandidates,
  investorRep,
  ipoProblem,
  requirementProblem,
  reserve,
  staffCount,
  startProblem,
  type BusinessCategory,
} from '../game/business'
import { COOKING_LEVELS, fraudOdds, inPrison } from '../game/crime'
import type { Business, BusinessStructure, BusinessType, Marketing, PriceTier, Staffing } from '../game/types'
import { fmtMoney } from '../game/util'
import { Financials } from './Financials'
import { CompanyAssets } from './CompanyAssets'
import { SaleDesk } from './SaleDesk'
import { CapTableView } from './CapTable'
import { SPIN_SHARES, roadshowCost, roadshowProblem, spinProblem } from '../game/corp'
import { IPO_PRICING, UNDERWRITERS, type IpoPricing, type Underwriter } from '../game/business'
import { compact, pct, type ScreenProps } from './format'
import { Markets } from './Markets'
import { Team } from './Team'
import { Bar, Btn, ConfirmBtn, Dice } from './ui'
import { TeamPanel } from './F1'
import { nameCtx, nameIdea } from '../game/nameIdeas'
import { ExecsView, OperationsView, PerformanceView } from './BizOps'
import { health } from '../game/ops'
import { isPractice, partnerCount } from '../game/practice'
import { PartnersView } from './Partners'
import { DealsView, LpFunds } from './PrivateEquity'
import { FundView } from './HedgeFund'
import { CompanyOutlets } from './Media'
import { MediaCarriage, MediaShows, MediaSports } from './MediaCo'
import { AuditorView, InHouseLine } from './Audit'
import { DealsBox } from './Deals'
import { outletsValue } from '../game/media'
import { IndustryView } from './Industry'
import { GroupList } from './Groups'
import { isPe } from '../game/pe'
import { REGIONS, bestRegions, hasRegions, regionsFor } from '../game/hq'
import { HqView } from './HqView'
import { GolfScreen } from './Golf'
import { WineScreen } from './Wine'
import { SpiritsScreen } from './Spirits'
import { VendorsView } from './Vendors'
import { DivisionsView } from './Divisions'
import { CloudFleetView, DataCenterView } from './DataCenter'
import { GpuView } from './Gpu'
import { CampusesView } from './Campuses'
import { catsOf } from '../game/vendors'
import { hasVendors } from '../game/vendors'
import { RealtyCompany } from './Holdings'
import { estatesOf } from '../game/estates'

/** Divisions are listed right after their parent. */
const rank = (all: Business[], b: Business) => {
  const top = b.parentId ? all.findIndex((x) => x.id === b.parentId) : all.indexOf(b)
  return top * 1000 + (b.parentId ? 1 + all.indexOf(b) / 1000 : 0)
}

type View = 'mine' | 'start' | 'stocks' | 'angel' | 'funds' | 'team' | 'bank' | 'golf' | 'realty' | 'wine' | 'spirits'
/** Angel and buyout funds share one tab, and so do the team and the bank. */
const merged = (v: View): View => (v === 'funds' ? 'angel' : v === 'bank' ? 'team' : v)

type Props = ScreenProps & {
  onClose: () => void
  initialView?: View
}

function BusinessCard(props: Props & { b: Business }) {
  const { b, game, run, locked } = props
  const [pop, setPop] = useState(false)
  const def = BUSINESSES[b.type]
  const [collateral, setCollateral] = useState('')
  const [tab, setTab] = useState<
    | 'overview'
    | 'partners'
    | 'deals'
    | 'fund'
    | 'outlets'
    | 'shows'
    | 'sports'
    | 'shop'
    | 'industry'
    | 'performance'
    | 'operations'
    | 'vendors'
    | 'divisions'
    | 'execs'
    | 'hq'
    | 'financials'
    | 'ownership'
  >('overview')
  const grade = b.lastYear.revenue || b.lastYear.costs ? health(b).grade : null
  const set = (settings: Partial<Pick<Business, 'price' | 'staffing' | 'marketing' | 'ownerPay' | 'cooking'>>) => run({ type: 'biz_settings', businessId: b.id, settings })
  const odds = fraudOdds(game, b)
  const fundReturn = game.flags[`fund_return_${b.id}`]
  const ipo = ipoProblem(game, b)
  const outsideFloat = b.listing ? 1 - b.ownership - b.shareholders.reduce((sum, h) => sum + h.share, 0) : 0
  const homes = game.properties.filter((p) => collateralLimit(game, p.id) >= 10_000)
  const control = b.ceo && !locked
  const lossy = netIncomeOf(b) < 0
  const firm = isPractice(b)
  // An F1 team is run from its own team screen; the generic business tabs don't apply.
  const f1 = b.type === 'f1_team' && !!b.f1

  return (
    <li className="re-card biz-card">
      <div className="card-head">
        <div>
          <h4>
            {b.name} {b.listing && <span className="ticker">{b.listing.ticker}</span>} <Rename {...props} kind="business" id={b.id} current={b.name} idea="company" extra={b.type} />
          </h4>
          <p className="muted small">
            {b.parentId && <span className="chip">Division of {game.businesses.find((x) => x.id === b.parentId)?.name}</span>} {def.name} ·{' '}
            {b.hired ? `Corporation · you've been CEO since ${b.hired.since}` : `${STRUCTURES[b.structure].name} · founded at ${b.founded}`} ·{' '}
            {firm ? `${partnerCount(b).toLocaleString('en-US')} partner${partnerCount(b) === 1 ? '' : 's'} · ` : ''}
            {b.type === 'media_company'
              ? `${(b.outlets ?? []).length} outlet${(b.outlets ?? []).length === 1 ? '' : 's'}`
              : def.maxLocations > 1 || firm
                ? `${b.locations.toLocaleString('en-US')} ${firm ? 'office' : 'location'}${b.locations > 1 ? 's' : ''}`
                : ''}
            {b.type === 'media_company' || def.maxLocations > 1 || firm ? ' · ' : ''}
            {staffCount(b).toLocaleString('en-US')} staff
          </p>
        </div>
        {grade && (
          <button className={`grade-badge${grade <= 'B' ? ' positive' : grade >= 'D' ? ' negative' : ''}`} title="Business health. See Performance." onClick={() => setTab('performance')}>
            {grade}
          </button>
        )}
      </div>

      <nav className="tabs small-tabs biz-tabs">
        {(
          (f1
            ? [['overview', 'Team'], ...(b.parentId ? ([['divisions', 'Parent company']] as const) : []), ['financials', 'Financials'], ['ownership', 'Ownership & money']]
            : [
                ['overview', 'Overview'],
                ...(firm ? ([['partners', 'Partners']] as const) : []),
                ...(isPe(b) ? ([['deals', 'Funds & deals']] as const) : []),
                ...(b.type === 'hedge_fund' ? ([['fund', 'Fund & PMs']] as const) : []),
                ...(b.type === 'media_company'
                  ? ([
                      ['outlets', 'Outlets'],
                      ['shows', 'Shows & library'],
                      ['sports', 'Sports'],
                    ] as const)
                  : []),
                ...(isShop(b) ? ([['shop', shopTabLabel(b)]] as [typeof tab, string][]) : []),
                ['industry', 'How it works'],
                ['performance', 'Performance'],
                ['operations', 'Operations'],
                ...(hasVendors(b) ? ([['vendors', 'Vendors & costs']] as const) : []),
                ...(b.parentId ? ([['divisions', 'Division']] as const) : hasVendors(b) ? ([['divisions', 'Divisions']] as const) : []),
                ['execs', 'Executives'],
                ['hq', hasRegions(b) ? 'HQ & locations' : 'Head office'],
                ['financials', 'Financials'],
                ['ownership', 'Ownership & money'],
              ]) as [typeof tab, string][]
        ).map(([k, label]) => (
          <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </nav>

      {tab === 'partners' && <PartnersView {...props} />}
      {tab === 'deals' && <DealsView {...props} />}
      {tab === 'fund' && <FundView {...props} />}
      {tab === 'outlets' && (
        <>
          <CompanyOutlets {...props} bizId={b.id} />
          <MediaCarriage {...props} b={b} />
        </>
      )}
      {tab === 'shows' && <MediaShows {...props} b={b} />}
      {tab === 'sports' && <MediaSports {...props} b={b} />}
      {tab === 'shop' && <ShopView {...props} b={b} />}
      {tab === 'industry' && <IndustryView {...props} b={b} onExecs={() => setTab('execs')} />}
      {tab === 'performance' && <PerformanceView {...props} />}
      {tab === 'operations' && <OperationsView {...props} />}
      {tab === 'vendors' && (
        <>
          <VendorsView {...props} b={b} />
          {catsOf(b).includes('cloud') && <DataCenterView {...props} b={b} />}
          {b.type === 'cloud' && <CampusesView {...props} b={b} />}
          {b.type === 'cloud' && <CloudFleetView {...props} b={b} />}
          {b.type === 'cloud' && <GpuView {...props} b={b} />}
        </>
      )}
      {tab === 'divisions' && <DivisionsView {...props} b={b} />}
      {tab === 'execs' && <ExecsView {...props} onFund={() => setTab('fund')} />}
      {tab === 'hq' && <HqView {...props} b={b} />}

      {tab === 'overview' && f1 && (
        <>
          <TeamPanel {...props} b={b} />
          {!b.parentId && !b.hired && <SaleDesk {...props} b={b} />}
          <div className="button-wrap">
            <ConfirmBtn {...props} action={{ type: 'biz_close', businessId: b.id }} confirm={`Yes, shut down ${b.name} for good`}>
              Shut the team down
            </ConfirmBtn>
          </div>
        </>
      )}
      {tab === 'overview' && !f1 && (
        <>
          <div className="biz-stats">
            <div>
              <span className="muted small">Revenue</span>
              <strong>{compact(b.lastYear.revenue)}</strong>
            </div>
            <div>
              <span className="muted small" title="Net income from the income statement, after depreciation. Cash profit is what the business actually brought in.">
                Net income
              </span>
              <strong className={lossy ? 'negative' : ''}>{compact(netIncomeOf(b))}</strong>
              {b.books.length > 0 && <span className="muted small">cash profit {compact(b.lastYear.profit)}</span>}
            </div>
            <div>
              <span className="muted small">Cash</span>
              <strong className={b.cash < 0 ? 'negative' : ''}>{compact(b.cash)}</strong>
            </div>
            <div>
              <span className="muted small">{b.listing ? 'Market cap' : 'Value'}</span>
              <strong>{compact(b.value)}</strong>
            </div>
            <div>
              <span className="muted small">You own</span>
              <strong>
                {b.ownership > 0 && b.ownership < 0.01 ? `${(b.ownership * 100).toFixed(2)}%` : pct(b.ownership)} · {compact(b.value * b.ownership)}
              </strong>
            </div>
          </div>

          <div className="condition">
            <span className="muted small">Reputation {Math.round(b.reputation)}</span>
            <Bar value={b.reputation} />
          </div>
          {b.board && (
            <div className="condition">
              <span className="muted small">
                Board confidence {b.board.confidence} ({b.board.seats} seats)
                {b.ownership < 0.5 && b.board.confidence < 30 ? ' · they may replace you' : ''}
              </span>
              <Bar value={b.board.confidence} />
            </div>
          )}
          {b.listing && (
            <p className="small">
              {b.listing.ticker} trades at <strong>{fmtMoney(b.listing.price)}</strong> (IPO {fmtMoney(b.listing.ipoPrice)}) · public float {pct(outsideFloat)}
            </p>
          )}
          {!b.ceo && (
            <p className="status">
              {b.execs.ceo?.name} is CEO. You're the chairman
              {b.ownership >= 0.5 ? ' with a controlling stake' : ''}.
            </p>
          )}
          {def.kind === 'fund' && (
            <p className="small">
              Manages <strong>{compact(fundAssets(b))}</strong>
              {typeof fundReturn === 'number' && <> · returned {pct(fundReturn, 1)} after fees last year</>} ·{' '}
              <button className="link-button" onClick={() => setTab('fund')}>
                books, PMs and investors
              </button>
            </p>
          )}
          {def.kind === 'media' && (
            <p className="small">
              {(b.outlets ?? []).length ? (
                <>
                  Owns <strong>{(b.outlets ?? []).length}</strong> outlet
                  {(b.outlets ?? []).length === 1 ? '' : 's'} worth <strong>{compact(outletsValue(b))}</strong> ·{' '}
                </>
              ) : (
                'No outlets yet · '
              )}
              <button className="link-button" onClick={() => setTab('outlets')}>
                buy, launch and run outlets
              </button>
            </p>
          )}
          <InHouseLine b={b} />
          {def.perk && <p className="muted small">Perk: {def.perk}</p>}

          <div className="settings-grid">
            {def.kind !== 'fund' && def.kind !== 'pe' && def.kind !== 'media' && (
              <>
                {brandOf(b) && (
                  <p className="muted small">
                    {brandOf(b)!.name} sets your prices and runs your ads. See{' '}
                    <button className="link-button" onClick={() => setTab('shop')}>
                      Franchise rules
                    </button>
                    .
                  </p>
                )}
                {!brandOf(b) && (
                  <label>
                    Prices
                    <select className="select small" value={b.price} disabled={!control} onChange={(e) => set({ price: e.target.value as PriceTier })}>
                      {Object.entries(PRICE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Staffing
                  <select className="select small" value={b.staffing} disabled={!control} onChange={(e) => set({ staffing: e.target.value as Staffing })}>
                    {Object.entries(STAFFING_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                {!brandOf(b) && (
                  <label>
                    Marketing
                    <select className="select small" value={b.marketing} disabled={!control} onChange={(e) => set({ marketing: e.target.value as Marketing })}>
                      {Object.entries(MARKETING_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
            {!b.parentId && (
              <label>
                {b.hired ? 'Your salary (set by the board)' : 'Your salary'}
                <select className="select small" value={b.ownerPay} disabled={!control || !!b.hired} onChange={(e) => set({ ownerPay: Number(e.target.value) })}>
                  {ownerPayOptions(b).map((v) => (
                    <option key={v} value={v}>
                      {v ? `${fmtMoney(v)}/yr` : 'None'}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <p className="muted small" style={b.parentId ? { display: 'none' } : undefined}>
            A hired CEO would make about {fmtMoney(fairOwnerPay(b))} here. Your salary is a cost to the company and taxed as income
            {b.board ? '. Pay yourself more than 1.5 times that and the board loses patience' : ''}.{b.board && overpaid(b) ? ' The board thinks you are overpaid.' : ''}
          </p>

          <div className="button-wrap">
            {b.parentId && <span className="muted small">Its cash goes to its parent each year, and the parent covers its losses. Open the Division tab to spin it off or sell it.</span>}
            {b.hired && <span className="muted small">You were hired to run {b.name}. Its cash belongs to its shareholders, so you can't put money in or take profits out.</span>}
            {!b.parentId &&
              !b.hired &&
              putInSteps(b).map((amt) => (
                <Btn key={amt} {...props} action={{ type: 'biz_invest', businessId: b.id, amount: amt }} disabled={game.money < amt}>
                  Put in {compact(amt)}
                </Btn>
              ))}
            {!b.parentId && !b.hired && <PutInCustom {...props} b={b} />}
            {!b.parentId && !b.hired && (
              <Btn {...props} action={{ type: 'biz_profits', businessId: b.id }} disabled={b.cash - reserve(b) < 1000} title={`Keeps ${fmtMoney(reserve(b))} in the bank`}>
                Take profits
              </Btn>
            )}
            {def.expand > 0 && b.locations < def.maxLocations && !firm && <ExpandPicker {...props} b={b} />}
            {!b.listing && !b.parentId && !b.hired && b.ownership >= 0.3 && (
              <Btn {...props} action={{ type: 'biz_pitch', businessId: b.id }} title="Sell 20% for cash in the business">
                Pitch investors
              </Btn>
            )}
          </div>

          <div className="sub-section">
            <button className="link-button" onClick={() => setTab('financials')}>
              ▸ Financial statements
            </button>
          </div>
        </>
      )}

      {tab === 'financials' && <Financials b={b} birthYear={game.character.birthYear} subs={game.businesses.filter((x) => x.parentId === b.id)} onPop={() => setPop(true)} />}
      {pop && <FinancialsPop {...props} b={b} onClose={() => setPop(false)} />}

      {tab === 'ownership' && b.hired && <HiredView {...props} b={b} />}
      {tab === 'ownership' && !b.hired && (
        <>
          <CapTableView {...props} b={b} />
          <CompanyAssets {...props} b={b} />
          <AuditorView {...props} b={b} />
          <DealsBox {...props} b={b} />
          {firm && partnerCount(b) > (b.ceo ? 1 : 0) && <p className="muted small">The firm's partners are on the Partners tab.</p>}
          {b.shareholders.some((h) => h.kind !== 'firm_partner') && (
            <div className="sub-section">
              <h5>Co-owners</h5>
              {b.shareholders.map((h, i) =>
                h.kind === 'firm_partner' ? null : (
                  <div key={i} className="loan-row">
                    <span className="small">
                      {h.name} ({h.kind}) · {pct(h.share)} · put in {compact(h.invested)}
                    </span>
                    <Btn
                      {...props}
                      action={{
                        type: 'biz_buyout',
                        businessId: b.id,
                        holder: i,
                      }}
                      disabled={game.money < buyOutPrice(b, i)}
                    >
                      Buy out ({compact(buyOutPrice(b, i))})
                    </Btn>
                  </div>
                ),
              )}
            </div>
          )}

          <div className="sub-section">
            <h5>{b.listing ? 'Your shares' : 'Going public'}</h5>
            {b.listing ? (
              <div className="button-wrap">
                {[0.01, 0.05, 0.1].map((sl) => (
                  <Btn key={sl} {...props} action={{ type: 'biz_trade', businessId: b.id, slice: -sl }} disabled={b.ownership < sl}>
                    Sell {pct(sl)} ({compact(b.listing!.price * b.listing!.shares * sl * 0.96)})
                  </Btn>
                ))}
                <Btn {...props} action={{ type: 'biz_trade', businessId: b.id, slice: 0.01 }} disabled={outsideFloat < 0.01 || game.money < b.listing.price * b.listing.shares * 0.0104}>
                  Buy 1% ({compact(b.listing.price * b.listing.shares * 0.0104)})
                </Btn>
              </div>
            ) : (
              <IpoPanel {...props} b={b} ipo={ipo} />
            )}
          </div>
          <SpinOff {...props} b={b} />

          <div className="sub-section back-office">
            <h5>Back office</h5>
            <div className="button-wrap">
              <select className="select small" value={b.cooking} disabled={!control} onChange={(e) => set({ cooking: Number(e.target.value) })}>
                {COOKING_LEVELS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              <Btn {...props} action={{ type: 'biz_skim', businessId: b.id }} disabled={b.cash * 0.1 < 5_000} title="Hidden in the books as consulting fees" danger>
                Skim {compact(Math.max(0, b.cash * 0.1))} for yourself
              </Btn>
              {(b.fakeProfit > 0 || b.skimmed > 0) && (
                <Btn {...props} action={{ type: 'biz_restate', businessId: b.id }}>
                  Come clean
                </Btn>
              )}
            </div>
            {(b.cooking > 0 || b.fakeProfit > 0 || b.skimmed > 0) && (
              <p className="fraud-note small">
                {b.fakeProfit > 0 && <>Fake profit in the books: {fmtMoney(b.fakeProfit)}. </>}
                {b.skimmed > 0 && <>Money you've taken: {fmtMoney(b.skimmed)}. </>}
                {(odds.books || odds.skim) > 0 && <>Chance of getting caught next year: about {pct(Math.max(odds.books, odds.skim))}.</>}
                {b.cooking > 0 && !b.fakeProfit && <>Padded numbers make the company look more valuable to investors, the board and the stock market.</>}
              </p>
            )}
          </div>

          <div className="sub-section">
            <h5>Money and the future</h5>
            <div className="button-wrap">
              <select
                className="select small"
                value={b.heirId ?? ''}
                disabled={locked}
                onChange={(e) =>
                  run({
                    type: 'biz_heir',
                    businessId: b.id,
                    personId: e.target.value || null,
                  })
                }
              >
                <option value="">No heir named</option>
                {heirCandidates(game).map((p) => (
                  <option key={p.id} value={p.id}>
                    Heir: {p.firstName} ({p.relation})
                  </option>
                ))}
              </select>
              {homes.length > 0 && (
                <>
                  <select className="select small" value={collateral} onChange={(e) => setCollateral(e.target.value)}>
                    <option value="">Borrow against a property…</option>
                    {homes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.address} (up to {compact(collateralLimit(game, p.id))})
                      </option>
                    ))}
                  </select>
                  {collateral && (
                    <Btn
                      {...props}
                      action={{
                        type: 'biz_collateral',
                        businessId: b.id,
                        propertyId: collateral,
                      }}
                      title="8% over 10 years. Miss payments and the bank takes the property."
                    >
                      Borrow
                    </Btn>
                  )}
                </>
              )}
            </div>
            {!b.parentId && <SaleDesk {...props} b={b} />}
            <div className="button-wrap">
              <ConfirmBtn {...props} action={{ type: 'biz_close', businessId: b.id }} confirm={`Yes, close ${b.name} for good`}>
                Close it down
              </ConfirmBtn>
            </div>
          </div>
        </>
      )}
    </li>
  )
}

/** A company you were hired to run: your stake and pay, and what the board thinks. */
function HiredView(props: Props & { b: Business }) {
  const { game, b } = props
  const job = game.job?.businessId === b.id ? game.job : undefined
  const conf = b.board?.confidence ?? 50
  return (
    <div className="sub-section">
      <h5>Your deal as CEO</h5>
      <p className="small">
        You own {pct(b.ownership, 3)} of {b.name}, worth about {compact(b.ownership * b.value)}. The rest belongs to {b.listing ? 'public shareholders' : 'its owners'}.
      </p>
      <p className="small">
        Salary {fmtMoney(b.ownerPay)} a year, set by the board
        {job?.lastComp ? `. Last year: ${fmtMoney(job.lastComp.bonus)} bonus and ${fmtMoney(job.lastComp.stock)} in ${b.listing ? 'stock' : 'equity'}, added to your stake` : ''}.
      </p>
      <p className={`small ${conf < 30 ? 'negative' : 'muted'}`}>
        Board confidence {conf}/100. {conf < 30 ? 'They are close to replacing you.' : conf >= 70 ? 'They back you.' : 'Results this year matter.'} Bonuses follow the board's view of your results.
      </p>
      <p className="muted small">
        As a hired CEO you run the company day to day: prices, staff, expansion, executives, deals and loans. You can't sell it, close it, take its profits or set your own pay. Leaving (Work tab →
        Quit, or retiring) hands it back, and your stake comes with you as {b.listing ? 'shares' : 'cash'}.
      </p>
    </div>
  )
}

function StartForm(props: Props) {
  const { game, run, locked } = props
  const [type, setType] = useState<BusinessType>('food_truck')
  const [structure, setStructure] = useState<BusinessStructure>('llc')
  const [partnerId, setPartnerId] = useState('')
  const [name, setName] = useState('')
  const [asFranchise, setAsFranchise] = useState(false)
  const brand = brandFor(type)
  const franchise = asFranchise && !!brand
  const partners = game.family.filter((r) => r.alive && r.age >= 18 && ['friend', 'sibling', 'spouse', 'partner'].includes(r.relation))
  const problem = startProblem(game, type, structure, partnerId || undefined, franchise)
  return (
    <div className="start-form">
      {(Object.keys(CATEGORY_LABELS) as BusinessCategory[]).map((cat) => (
        <section key={cat} className="type-section">
          <h5>{CATEGORY_LABELS[cat]}</h5>
          <ul className="re-grid type-grid">
            {(Object.keys(BUSINESSES) as BusinessType[])
              .filter((t) => BUSINESSES[t].category === cat && !BUSINESSES[t].buyOnly)
              .map((t) => {
                const d = BUSINESSES[t]
                const missing = requirementProblem(game, t)
                return (
                  <li key={t}>
                    <button className={`type-card${type === t ? ' active' : ''}${missing ? ' locked' : ''}`} onClick={() => setType(t)}>
                      <strong>{d.name}</strong>
                      <span className="muted small">{d.blurb}</span>
                      <span className="small">
                        Startup {compact(d.startup)}
                        {missing && <span className="negative"> · {missing}</span>}
                      </span>
                    </button>
                  </li>
                )
              })}
          </ul>
        </section>
      ))}
      {brand && (
        <div className="structure-row">
          <button className={`type-card${!franchise ? ' active' : ''}`} onClick={() => setAsFranchise(false)}>
            <strong>Your own shop</strong>
            <span className="muted small">Your name, your menu, your prices. Starts unknown and lives on the regulars you build. Startup {compact(BUSINESSES[type].startup)}.</span>
          </button>
          <button className={`type-card${franchise ? ' active' : ''}`} onClick={() => setAsFranchise(true)}>
            <strong>A {brand.name} franchise</strong>
            <span className="muted small">
              {brand.blurb} Known from day one (reputation {brand.rep}), but the brand sets the menu and prices and takes {Math.round(brand.royalty * 100)}% royalties plus{' '}
              {Math.round(brand.adFund * 100)}% for ads. Startup {compact(franchiseStartup(type))} with the fee.
            </span>
          </button>
        </div>
      )}
      <div className="structure-row">
        {(Object.keys(STRUCTURES) as BusinessStructure[]).map((k) => (
          <button key={k} className={`type-card${structure === k ? ' active' : ''}`} onClick={() => setStructure(k)}>
            <strong>{STRUCTURES[k].name}</strong>
            <span className="muted small">{STRUCTURES[k].blurb}</span>
          </button>
        ))}
      </div>
      <div className="button-wrap">
        <input
          className="name-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={type === 'franchise' ? `${BRANDS.franchise!.name} #` : franchise ? `${brand!.name} #` : `${game.character.lastName} ${BUSINESSES[type].name}`}
          maxLength={30}
        />
        <button className="btn small" title="Suggest a name that fits this kind of business" onClick={() => setName(businessNameIdea(type, game.character.lastName, cityOf(game).name))}>
          🎲 Random name
        </button>
        {structure === 'partnership' && (
          <select className="select small" value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
            <option value="">Choose a partner…</option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.firstName} {p.lastName} ({p.relation}, {p.closeness}% close)
              </option>
            ))}
          </select>
        )}
        <button
          className="btn primary"
          disabled={locked || !!problem}
          onClick={() =>
            run({
              type: 'start_business',
              bizType: type,
              structure,
              name,
              partnerId: partnerId || undefined,
              franchise: franchise || undefined,
            })
          }
        >
          Start {franchise ? `${brand!.name} franchise` : BUSINESSES[type].name}
        </button>
      </div>
      {problem && <p className="muted small">{problem}</p>}
    </div>
  )
}

const OPEN_STEPS = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000]

/** Opens one location, or a batch of them, up to about 30% growth a year. */
function ExpandPicker(props: Props & { b: Business }) {
  const { b } = props
  const def = BUSINESSES[b.type]
  const cap = openingsCap(b)
  const steps = [...new Set([...OPEN_STEPS.filter((n) => n < cap), cap])]
  const [count, setCount] = useState(1)
  const [region, setRegion] = useState('')
  const n = steps.includes(count) ? count : steps[0]
  const cost = expandCost(b) * n
  const places = hasRegions(b) ? regionsFor(props.game, b).sort((x, y) => (x.country === y.country ? x.name.localeCompare(y.name) : x.country === 'us' ? -1 : 1)) : []
  const best = hasRegions(b) ? bestRegions(props.game, b, 1)[0] : undefined
  return (
    <span className="button-wrap">
      {places.length > 0 && (
        <select className="select small" value={region} onChange={(e) => setRegion(e.target.value)}>
          <option value="">Best spots{best ? ` (now ${REGIONS[best.region.key].name})` : ''}</option>
          {places.map((r) => (
            <option key={r.key} value={r.key}>
              {r.name}
            </option>
          ))}
        </select>
      )}
      {steps.length > 1 && (
        <select className="select small" value={n} onChange={(e) => setCount(Number(e.target.value))}>
          {steps.map((x) => (
            <option key={x} value={x}>
              {x.toLocaleString('en-US')} location{x === 1 ? '' : 's'}
            </option>
          ))}
        </select>
      )}
      <Btn
        {...props}
        action={{
          type: 'biz_expand',
          businessId: b.id,
          count: n,
          region: region || undefined,
        }}
        disabled={!b.ceo || b.cash < cost}
        title={`Paid from business cash. Up to ${cap.toLocaleString('en-US')} this year; the most a ${def.name.toLowerCase()} business can have is ${def.maxLocations.toLocaleString('en-US')}.${b.locations >= 40 && !b.execs.coo ? ' Past 50 locations you will want a COO.' : ''}`}
      >
        {n === 1 ? `Open location #${(b.locations + 1).toLocaleString('en-US')}` : `Open ${n.toLocaleString('en-US')}`} ({compact(cost)})
      </Btn>
    </span>
  )
}

export function BusinessScreen(props: Props) {
  const { game, onClose } = props
  const [view, setView] = useState<View>(merged(props.initialView ?? (game.businesses.length ? 'mine' : 'start')))
  return (
    <div className="overlay" onClick={onClose}>
      <div className="panel dialog real-estate" onClick={(e) => e.stopPropagation()}>
        <div className="re-top">
          <div>
            <h2>Business & Investing</h2>
            <p className="muted small">
              Cash {fmtMoney(game.money)} · Investor reputation {investorRep(game)}/100
            </p>
          </div>
          <button className="btn small ghost" onClick={onClose}>
            Close
          </button>
        </div>
        <nav className="tabs">
          {(
            [
              ['mine', `My businesses (${game.businesses.length})`],
              ['golf', `Golf (${estatesOf(game).golf.length})`],
              ['wine', `Wine (${game.wine?.vineyards.length ?? 0})`],
              ['spirits', `Spirits (${game.spirits?.distilleries.length ?? 0})`],
              ['realty', game.holdings?.realty?.name ?? 'Real estate company'],
              ['start', 'Start a business'],
              ['stocks', 'Markets'],
              ['angel', `Private investing (${game.angel.stakes.length + (game.lp?.stakes.length ?? 0)})`],
              ['team', 'Team & boards'],
            ] as [View, string][]
          ).map(([id, label]) => (
            <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="scroll-area">
          {game.character.age < 18 && <p className="muted">You can look around, but you need to be 18 to start a business or trade.</p>}
          {inPrison(game) && <p className="status">You're in prison until age {String(game.flags.prison_until)}. Your companies are being run without you.</p>}
          {view === 'mine' && (
            <>
              <ul className="biz-list">
                {[...game.businesses]
                  .sort((x, y) => rank(game.businesses, x) - rank(game.businesses, y))
                  .map((b) => (
                    <BusinessCard key={b.id} {...props} b={b} />
                  ))}
              </ul>
              {!game.businesses.length && <p className="muted">You don't own a business yet.</p>}
              <GroupList {...props} onOpen={(k) => setView(k)} />
            </>
          )}
          {view === 'golf' && <GolfScreen {...props} />}
          {view === 'realty' && <RealtyCompany {...props} />}
          {view === 'wine' && <WineScreen {...props} />}
          {view === 'spirits' && <SpiritsScreen {...props} />}
          {view === 'start' && <StartForm {...props} />}
          {view === 'stocks' && <Markets {...props} />}
          {view === 'angel' && (
            <>
              <h3 className="merged-head">Startups</h3>
              <Angel {...props} />
              <h3 className="merged-head">Buyout funds</h3>
              <LpFunds {...props} />
            </>
          )}
          {view === 'team' && (
            <>
              <h3 className="merged-head">Team & boards</h3>
              <Team {...props} />
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function IpoPanel(props: ScreenProps & { b: Business; ipo: string | null }) {
  const { game, b, ipo } = props
  const [bank, setBank] = useState<Underwriter>('bulge')
  const [pricing, setPricing] = useState<IpoPricing>('mid')
  const road = b.roadshow?.age === game.character.age ? b.roadshow : undefined
  const why = roadshowProblem(game, b.id)
  return (
    <>
      {!road ? (
        <div className="finance-row">
          <select className="select small" value={bank} onChange={(e) => setBank(e.target.value as Underwriter)}>
            {(Object.keys(UNDERWRITERS) as Underwriter[]).map((k) => (
              <option key={k} value={k}>
                {UNDERWRITERS[k].label} ({pct(UNDERWRITERS[k].fee)} fee)
              </option>
            ))}
          </select>
          <Btn {...props} action={{ type: 'ipo_roadshow', businessId: b.id, bank }} disabled={!!why} primary>
            Start a roadshow ({compact(roadshowCost(b))})
          </Btn>
          <Btn {...props} action={{ type: 'biz_ipo', businessId: b.id }} disabled={!!ipo}>
            List without one
          </Btn>
        </div>
      ) : (
        <div className="finance-row">
          <span className="small">
            Book <strong>{road.demand}x</strong> covered.
          </span>
          <select className="select small" value={pricing} onChange={(e) => setPricing(e.target.value as IpoPricing)}>
            {(Object.keys(IPO_PRICING) as IpoPricing[]).map((k) => (
              <option key={k} value={k}>
                {IPO_PRICING[k].label}
              </option>
            ))}
          </select>
          <Btn {...props} action={{ type: 'biz_ipo', businessId: b.id, pricing }} disabled={!!ipo} primary>
            Price and list
          </Btn>
        </div>
      )}
      <p className="muted small">
        {ipo ??
          why ??
          'Sell 20% of the company on the stock market. A board comes with it. A roadshow tells you how hot demand is before you set the price; priced low it pops on day one, priced high you raise more but it can break issue.'}
      </p>
    </>
  )
}

function SpinOff(props: ScreenProps & { b: Business }) {
  const { game, b } = props
  const [share, setShare] = useState(SPIN_SHARES[0])
  const [name, setName] = useState('')
  if (b.locations < 20 || b.practice || b.pe) return null
  const why = spinProblem(game, b.id)
  return (
    <div className="sub-section">
      <h5>Spin off a division</h5>
      <div className="button-wrap">
        <select className="select small" value={share} onChange={(e) => setShare(Number(e.target.value))}>
          {SPIN_SHARES.map((x) => (
            <option key={x} value={x}>
              {pct(x)} of the locations ({Math.round(b.locations * x).toLocaleString('en-US')})
            </option>
          ))}
        </select>
        <input className="input small" placeholder="New company name" value={name} onChange={(e) => setName(e.target.value)} />
        <Dice onPick={() => setName(nameIdea('company', nameCtx(game, b.type), Math.random, 30))} />
        <Btn {...props} action={{ type: 'spin_off', businessId: b.id, share, name }} disabled={!!why} title={why ?? undefined}>
          Spin it off
        </Btn>
      </div>
      <p className="muted small">{why ?? 'A new company with its own CEO. You own the same share of both, tax-free; public companies list the new one too.'}</p>
    </div>
  )
}

/** Any amount you type, for when the three steps don't fit. */
function PutInCustom(props: ScreenProps & { b: Business }) {
  const { b, game } = props
  const [amt, setAmt] = useState(putInSteps(b)[0])
  return (
    <span className="button-wrap" style={{ display: 'inline-flex' }}>
      <MoneyInput value={amt} onChange={setAmt} max={Math.max(1, Math.floor(game.money))} />
      <Btn {...props} action={{ type: 'biz_invest', businessId: b.id, amount: amt }} disabled={game.money < amt || amt <= 0}>
        Put in {compact(amt)}
      </Btn>
    </span>
  )
}

/** Three sensible amounts to put in, from about 1% to 20% of what the company is worth or spends. */
const LADDER = [25_000, 100_000, 500_000, 1e6, 5e6, 25e6, 100e6, 500e6, 1e9, 5e9]
function putInSteps(b: Business) {
  const base = Math.max(b.value, b.lastYear.costs, 2_500_000)
  const near = (x: number) => LADDER.reduce((best, v) => (Math.abs(Math.log(v / x)) < Math.abs(Math.log(best / x)) ? v : best))
  return [...new Set([near(base * 0.01), near(base * 0.05), near(base * 0.2)])]
}

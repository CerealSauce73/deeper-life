import { useState } from 'react'
import {
  BUILDS,
  REGIONS,
  SEARCH_FEE,
  SIZES,
  buildProblem,
  cheapestIsland,
  estatesOf,
  freeAcres,
  islandSearchProblem,
  islandValue,
  type Island,
  type IslandBuild,
  type IslandSize,
  type RegionId,
} from '../game/estates'
import { fmtMoney } from '../game/util'
import { compact, type ScreenProps } from './format'
import { IslandEarners } from './Toys'
import { Bar, Btn } from './ui'

function IslandCard(props: ScreenProps & { i: Island }) {
  const { game, i } = props
  const [pick, setPick] = useState<IslandBuild>(() => (Object.keys(BUILDS) as IslandBuild[]).find((k) => !buildProblem(game, i, k)) ?? 'dock')
  const free = freeAcres(i)
  const problem = buildProblem(game, i, pick)
  return (
    <li className="biz-card">
      <div className="loan-row">
        <span>
          <strong>{i.name}</strong>{' '}
          <span className="muted small">
            · {SIZES[i.size].label} · {i.acres.toLocaleString('en-US')} acres ({free.toLocaleString('en-US')} free) · {REGIONS[i.region].name} · since age {i.since}
          </span>
          <br />
          <span className="small">Worth {fmtMoney(islandValue(i))}</span>
        </span>
        <span className="row-buttons">
          <Btn {...props} action={{ type: 'visit_island', islandId: i.id }} primary>
            Visit
          </Btn>
          <Btn {...props} action={{ type: 'sell_island', islandId: i.id }}>
            Sell
          </Btn>
        </span>
      </div>
      <Bar value={((i.acres - free) / i.acres) * 100} kind="fame" />
      {i.builds.length > 0 && (
        <div className="chips">
          {i.builds.map((b, n) => (
            <span key={n} className={`chip${b.yearsLeft ? '' : ' new'}`}>
              {BUILDS[b.kind].name}
              {b.yearsLeft ? ` (${b.yearsLeft} yr left)` : ''}
            </span>
          ))}
        </div>
      )}
      <div className="button-wrap">
        <select className="select small" value={pick} onChange={(e) => setPick(e.target.value as IslandBuild)}>
          {(Object.keys(BUILDS) as IslandBuild[]).map((k) => (
            <option key={k} value={k}>
              {BUILDS[k].name} · {compact(BUILDS[k].cost)} · {BUILDS[k].acres} acres{buildProblem(game, i, k) ? ' ✗' : ''}
            </option>
          ))}
        </select>
        <Btn {...props} action={{ type: 'build_island', islandId: i.id, build: pick }} disabled={!!problem} primary>
          Build
        </Btn>
      </div>
      <p className={`small ${problem ? 'negative' : 'muted'}`}>
        {BUILDS[pick].blurb}
        {BUILDS[pick].revenue ? ` Brings in about ${compact(BUILDS[pick].revenue)} a year against ${compact(BUILDS[pick].upkeep)} in costs.` : ''} Takes {BUILDS[pick].years} year
        {BUILDS[pick].years > 1 ? 's' : ''}.{problem ? ` ${problem}.` : ''}
      </p>
      <IslandEarners {...props} i={i} />
    </li>
  )
}

const REGION_IDS = Object.keys(REGIONS) as RegionId[]
const SIZE_IDS = Object.keys(SIZES) as IslandSize[]
const BUDGETS = [2e6, 5e6, 10e6, 25e6, 50e6, 100e6, 250e6, 500e6, 1e9, 2.5e9, 5e9]

/** Ask your real estate advisor to hunt for the island you want. */
function IslandSearch(props: ScreenProps) {
  const { game } = props
  const [region, setRegion] = useState<RegionId>('bahamas')
  const [size, setSize] = useState<IslandSize>('small')
  const [budget, setBudget] = useState(50e6)
  const pro = game.pros.broker
  const why = islandSearchProblem(game, region, size, budget)
  return (
    <div className="info-card">
      <h5>Have your advisor find one</h5>
      <div className="button-wrap">
        <select className="select small" value={region} onChange={(e) => setRegion(e.target.value as RegionId)}>
          {REGION_IDS.map((r) => (
            <option key={r} value={r}>
              {REGIONS[r].name}
            </option>
          ))}
        </select>
        <select className="select small" value={size} onChange={(e) => setSize(e.target.value as IslandSize)}>
          {SIZE_IDS.map((x) => (
            <option key={x} value={x}>
              {SIZES[x].label} ({SIZES[x].acres[0].toLocaleString('en-US')}-{SIZES[x].acres[1].toLocaleString('en-US')} acres)
            </option>
          ))}
        </select>
        <select className="select small" value={budget} onChange={(e) => setBudget(Number(e.target.value))}>
          {BUDGETS.map((b) => (
            <option key={b} value={b}>
              Up to {compact(b)}
            </option>
          ))}
        </select>
        <Btn {...props} action={{ type: 'island_search', region, size, budget }} disabled={!!why} primary>
          Search{pro ? ` (${compact(SEARCH_FEE[pro.tier])})` : ''}
        </Btn>
      </div>
      <p className="muted small">
        {why ??
          `${pro!.name} looks for ${SIZES[size].label.toLowerCase()}s in ${REGIONS[region].name} (from about ${compact(cheapestIsland(game, region, size))}). ${pro!.tier === 'elite' ? 'A top firm finds three, often off the market below value.' : 'A local broker finds one or two at asking. A top firm finds more, below value.'} One search per region and size a year.`}
      </p>
    </div>
  )
}

export function Estates(props: ScreenProps) {
  const { game } = props
  const e = estatesOf(game)
  return (
    <>
      <h4>Islands for sale</h4>
      <p className="muted small">
        A cay fits a dock and a villa. Small islands can take a boutique resort; medium islands a golf course and airstrip; large ones a mega resort and casino; huge ones a whole town. Resorts,
        marinas and clubs earn money; storms can hit the Caribbean. New listings every birthday.
      </p>
      <IslandSearch {...props} />
      {!e.listings.length && (
        <p className="muted">
          Island brokers will call you at your next birthday
          {game.character.age < 21 ? ' after you turn 21' : ''}.
        </p>
      )}
      <ul className="lux-grid">
        {e.listings.map((l) => (
          <li key={l.id} className="re-card">
            <span className="make">
              {SIZES[l.size].label}
              {l.found ? ' · found for you' : ''}
            </span>
            <h4>{l.name}</h4>
            <p className="small specs">
              {l.acres.toLocaleString('en-US')} acres · {REGIONS[l.region].name}
            </p>
            <p className="muted small">{REGIONS[l.region].blurb}</p>
            <p className="small">
              <strong>{fmtMoney(l.price)}</strong>
            </p>
            <Btn {...props} action={{ type: 'buy_island', listingId: l.id }} disabled={game.character.age < 21 || game.money < l.price} primary>
              Buy
            </Btn>
          </li>
        ))}
      </ul>
      {e.islands.length > 0 && (
        <>
          <h4>Your islands</h4>
          <ul className="biz-list">
            {e.islands.map((i) => (
              <IslandCard key={i.id} {...props} i={i} />
            ))}
          </ul>
        </>
      )}

      <h4>Golf</h4>
      <p className="muted small">Golf courses and clubs you own are run from Business → Golf.</p>
      <Btn {...props} action={{ type: 'play_golf' }}>
        Play a round of golf
      </Btn>
    </>
  )
}

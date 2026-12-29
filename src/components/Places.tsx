import { useState } from 'react'
import { netWorth } from '../game/money'
import {
  CITIES,
  COUNTRIES,
  SIZE_NAMES,
  capitalGainsRate,
  citiesIn,
  cityOf,
  costFactor,
  countryOf,
  estateRate,
  exitTax,
  flatTaxOn,
  incomeTaxRate,
  isCitizen,
  longName,
  moveCost,
  moveProblem,
  naturalizeProblem,
  renounceProblem,
  residenceOf,
  stateOf,
  usTaxed,
  visaRoute,
  yearsIn,
  type City,
} from '../game/places'
import type { GameState } from '../game/types'
import { fmtMoney, yearsText } from '../game/util'
import { compact, pct, type ScreenProps } from './format'
import { Btn, ConfirmBtn } from './ui'

const level = (n: number) => (n >= 2.5 ? 'Very high' : n >= 1.4 ? 'High' : n >= 0.85 ? 'Average' : n >= 0.5 ? 'Low' : 'Very low')

/** Tax and prices you'd face living in a city, with your passports. */
function facts(game: GameState, city: City) {
  const there: GameState = { ...game, place: { ...residenceOf(game), city: city.id, flatTax: undefined } }
  return { tax: incomeTaxRate(there), gains: capitalGainsRate(there), estate: estateRate(there), cost: costFactor(there) }
}

function Facts({ game, city }: { game: GameState; city: City }) {
  const f = facts(game, city)
  return (
    <div className="ratio-grid">
      <div>
        <span className="muted small">Income tax</span>
        <strong>{pct(f.tax, 1)}</strong>
      </div>
      <div>
        <span className="muted small">Capital gains tax</span>
        <strong>{pct(f.gains, 1)}</strong>
      </div>
      <div>
        <span className="muted small">Home prices</span>
        <strong>{level(city.price)}</strong>
      </div>
      <div>
        <span className="muted small">Pay</span>
        <strong>{level(city.wage)}</strong>
      </div>
      <div>
        <span className="muted small">Cost of living</span>
        <strong>{level(f.cost)}</strong>
      </div>
      <div>
        <span className="muted small">Estate tax</span>
        <strong>{pct(f.estate)}</strong>
      </div>
    </div>
  )
}

function Mover(props: ScreenProps) {
  const { game } = props
  const here = cityOf(game)
  const [country, setCountry] = useState(here.country)
  const [state, setState] = useState(here.state ?? 'CA')
  const states = COUNTRIES[country].states
  const list = citiesIn(country, states ? state : undefined)
  const [cityId, setCityId] = useState(list.find((c) => c.id !== here.id)?.id ?? list[0].id)
  const city = CITIES[cityId] && list.some((c) => c.id === cityId) ? CITIES[cityId] : list[0]
  const worth = netWorth(game)
  const problem = moveProblem(game, city.id, worth)
  const route = visaRoute(game, city.id, worth)
  const pickCountry = (id: string) => {
    setCountry(id)
    const st = COUNTRIES[id].states?.[0].abbr
    if (st) setState(st)
    setCityId(citiesIn(id, st)[0].id)
  }
  const pickState = (abbr: string) => {
    setState(abbr)
    setCityId(citiesIn(country, abbr)[0].id)
  }
  return (
    <div className="sub-section">
      <h5>Move somewhere new</h5>
      <div className="button-wrap">
        <select className="select small" value={country} onChange={(e) => pickCountry(e.target.value)}>
          {Object.entries(COUNTRIES)
            .sort((a, b) => (a[0] === 'us' ? -1 : b[0] === 'us' ? 1 : a[1].name.localeCompare(b[1].name)))
            .map(([id, c]) => (
              <option key={id} value={id}>
                {c.name}
              </option>
            ))}
        </select>
        {states && (
          <select className="select small" value={state} onChange={(e) => pickState(e.target.value)}>
            {states.map((s) => (
              <option key={s.abbr} value={s.abbr}>
                {s.name}
              </option>
            ))}
          </select>
        )}
        <select className="select small" value={city.id} onChange={(e) => setCityId(e.target.value)}>
          {list.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({SIZE_NAMES[c.size].toLowerCase()})
            </option>
          ))}
        </select>
      </div>
      <Facts game={game} city={city} />
      <p className="small">
        {typeof route === 'string'
          ? route
          : route.via === 'citizen'
            ? `You can live in ${countryOf(city).name} freely.`
            : route.via === 'work'
              ? `Your degree gets you a skilled-worker visa (${compact(route.fee)}).`
              : `You qualify for a residence visa for the wealthy (${compact(route.fee)}).`}{' '}
        {!problem && `Moving costs ${fmtMoney(moveCost(game, city.id) + (typeof route === 'string' ? 0 : route.fee))} in all.`}
      </p>
      <Btn {...props} action={{ type: 'move', cityId: city.id }} disabled={!!problem} title={problem ?? undefined} primary>
        Move to {city.name}
      </Btn>
      {problem && <p className="small negative">{problem}</p>}
      <p className="muted small">You'll leave your job, rent a place when you arrive, and see less of friends and family. A home you own stays yours to sell or rent out.</p>
    </div>
  )
}

export function Places(props: ScreenProps & { onClose: () => void }) {
  const { game, onClose } = props
  const r = residenceOf(game)
  const here = cityOf(game)
  const country = countryOf(here)
  const nat = naturalizeProblem(game)
  const ren = renounceProblem(game)
  return (
    <div className="overlay" onClick={onClose}>
      <div className="panel dialog real-estate" onClick={(e) => e.stopPropagation()}>
        <div className="re-top">
          <div>
            <h2>Where you live</h2>
            <p className="muted small">
              {longName(here)}
              {here.country !== 'us' ? '' : `, United States`} · {SIZE_NAMES[here.size]} · since age {r.since} · born in {longName(CITIES[r.born])}
            </p>
          </div>
          <button className="btn small ghost" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="scroll-area">
          <Facts game={game} city={here} />
          <p className="muted small">
            {here.country === 'us'
              ? `${stateOf(here)!.name} ${stateOf(here)!.tax ? `adds ${pct(stateOf(here)!.tax, 2)} state income tax on top of the federal 24%, on pay and investment gains alike.` : 'has no state income tax.'}`
              : usTaxed(game)
                ? `As an American you still owe the US whatever ${country.name}'s tax doesn't cover.`
                : `${country.name} sets your taxes now.`}
            {flatTaxOn(game) ? ` You pay ${country.name}'s flat tax of ${compact(country.flatTax!)} a year instead of income tax.` : ''}
          </p>
          <h4>Passports</h4>
          <p className="small">
            Citizen of {r.citizen.map((c) => COUNTRIES[c].name).join(' and ')}.{!isCitizen(game, here.country) && ` You've lived in ${country.name} for ${yearsText(yearsIn(game, here.country))}.`}
          </p>
          <div className="button-wrap">
            {!isCitizen(game, here.country) && (
              <Btn {...props} action={{ type: 'naturalize' }} disabled={!!nat} title={nat ?? undefined} primary>
                Become a citizen of {country.name}
              </Btn>
            )}
            {isCitizen(game, 'us') && here.country !== 'us' && (
              <ConfirmBtn {...props} action={{ type: 'renounce_us' }} disabled={!!ren} title={ren ?? undefined} confirm="Yes, give up US citizenship">
                Give up US citizenship (exit tax {compact(exitTax(game))})
              </ConfirmBtn>
            )}
            {country.flatTax && !usTaxed(game) && (
              <Btn {...props} action={{ type: 'flat_tax', on: !r.flatTax }}>
                {r.flatTax ? 'Go back to normal income tax' : `Pay the flat tax (${compact(country.flatTax)}/yr)`}
              </Btn>
            )}
          </div>
          {!isCitizen(game, here.country) && nat && <p className="muted small">{nat}</p>}
          {isCitizen(game, here.country) && here.country !== 'us' && isCitizen(game, 'us') && ren && <p className="muted small">{ren}</p>}
          <Mover {...props} />
        </div>
      </div>
    </div>
  )
}

/** Country, state and city dropdowns. */
export function CityPicker({ value, onChange }: { value: string; onChange: (cityId: string) => void }) {
  const city = CITIES[value]
  const states = COUNTRIES[city.country].states
  const list = citiesIn(city.country, states ? city.state : undefined)
  return (
    <>
      <select className="select small" value={city.country} onChange={(e) => onChange(citiesIn(e.target.value, COUNTRIES[e.target.value].states?.[0].abbr)[0].id)}>
        {Object.entries(COUNTRIES)
          .sort((a, b) => (a[0] === 'us' ? -1 : b[0] === 'us' ? 1 : a[1].name.localeCompare(b[1].name)))
          .map(([id, c]) => (
            <option key={id} value={id}>
              {c.name}
            </option>
          ))}
      </select>
      {states && (
        <select className="select small" value={city.state} onChange={(e) => onChange(citiesIn(city.country, e.target.value)[0].id)}>
          {states.map((s) => (
            <option key={s.abbr} value={s.abbr}>
              {s.name}
            </option>
          ))}
        </select>
      )}
      <select className="select small" value={value} onChange={(e) => onChange(e.target.value)}>
        {list.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </>
  )
}

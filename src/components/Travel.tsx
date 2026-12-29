import { useState } from 'react'
import { DRIVE_STYLES, commute, dailyCar, drivingOf, type DriveStyle } from '../game/driving'
import { hasLicense } from '../game/licenses'
import { COUNTRIES, cityOf, isCitizen } from '../game/places'
import { DESTINATIONS, DEST_IDS, LANGUAGE_CLASS, LANGUAGE_LIST, LANGUAGE_OF, PASSPORT_COST, defaultHow, fluency, getBy, planOf, tripProblem, type Company, type TripLength, type TripStyle } from '../game/travel'
import { LENGTHS, STYLES, countryName, travelOptions, tripNm, type TravelOption } from '../game/vacations'
import { aOrAn, fmtMoney } from '../game/util'
import { Btn } from './ui'
import type { PanelProps } from './Panels'

const COMPANY: Record<Company, string> = { alone: 'Solo', partner: 'With partner', family: 'With family', friends: 'With friends' }

export function TravelPanel(props: PanelProps) {
  const { game } = props
  const t = game.travel ?? { passport: false, stamps: [], trips: 0, souvenirs: [] }
  const [lang, setLang] = useState(LANGUAGE_LIST.find((l) => fluency(game, l) < 100) ?? 'Spanish')
  const here = cityOf(game).country
  const abroad = !isCitizen(game, here)
  return (
    <div className="panel-grid">
      <div className="info-card">
        <h4>Passport</h4>
        {t.passport ? (
          <p className="small">
            {t.stamps.length ? `Stamps: ${t.stamps.map((c) => countryName(c)).join(', ')}` : 'No stamps yet.'}
          </p>
        ) : (
          <div className="button-wrap">
            <Btn {...props} action={{ type: 'get_passport' }} disabled={game.money < PASSPORT_COST || game.character.age < 16}>
              Get a passport ({fmtMoney(PASSPORT_COST)})
            </Btn>
          </div>
        )}
        <p className="muted small">
          {t.trips} trip{t.trips === 1 ? '' : 's'} taken{t.souvenirs.length ? ` · souvenirs: ${t.souvenirs.slice(-5).join(', ')}` : ''}
        </p>
      </div>
      <div className="info-card">
        <h4>Languages</h4>
        <ul className="small plain-list">
          {LANGUAGE_LIST.filter((l) => fluency(game, l) > 0).map((l) => (
            <li key={l}>
              {l}: {fluency(game, l) >= 100 ? 'native' : fluency(game, l) >= 70 ? 'fluent' : fluency(game, l) >= 40 ? 'conversational' : 'beginner'} <span className="muted">({fluency(game, l)})</span>
            </li>
          ))}
        </ul>
        {abroad && (
          <p className="small">
            Living in {COUNTRIES[here].name}: you get by {getBy(game) >= 70 ? 'easily' : getBy(game) >= 40 ? 'okay' : 'poorly'} in {LANGUAGE_OF[here]}.
            {game.flags.visa === 'work' ? ' You are on a work visa: keep a job or you will have to leave.' : ''}
          </p>
        )}
        <div className="button-wrap">
          <select className="select small" value={lang} onChange={(e) => setLang(e.target.value)}>
            {LANGUAGE_LIST.filter((l) => fluency(game, l) < 100).map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <Btn {...props} action={{ type: 'learn_language', lang }} disabled={game.money < LANGUAGE_CLASS || fluency(game, lang) >= 100 || game.character.age < 8}>
            Take a class ({fmtMoney(LANGUAGE_CLASS)})
          </Btn>
        </div>
        <p className="muted small">Living somewhere teaches you its language. Citizenship tests abroad need 50+.</p>
      </div>
      <Vacations {...props} />
    </div>
  )
}

function Vacations(props: PanelProps) {
  const { game } = props
  const [company, setCompany] = useState<Company>('alone')
  const [dest, setDest] = useState('paris')
  const [style, setStyle] = useState<TripStyle>(game.money > 5_000_000 ? 'luxury' : 'comfort')
  const [length, setLength] = useState<TripLength>(7)
  const [pick, setPick] = useState('')
  const d = DESTINATIONS[dest]
  const options = travelOptions(game, dest, company)
  const key = (o: TravelOption) => `${o.id}:${o.itemId ?? ''}`
  const how = options.find((o) => key(o) === pick) ?? options.find((o) => !o.problem && o.id === defaultHow(game, dest, company)) ?? options[0]
  const choice = { dest, company, style, length, how: how?.id, itemId: how?.itemId }
  const plan = planOf(game, choice)
  const why = tripProblem(game, choice)
  const nm = tripNm(game, dest)
  return (
    <div className="info-card span-2">
      <h4>Vacations</h4>
      <div className="chip-row">
        {(Object.keys(COMPANY) as Company[]).map((c) => (
          <button key={c} className={`filter-chip${company === c ? ' active' : ''}`} onClick={() => setCompany(c)}>
            {COMPANY[c]}
          </button>
        ))}
      </div>
      <div className="button-wrap">
        <select className="select small" value={dest} onChange={(e) => setDest(e.target.value)}>
          {DEST_IDS.map((id) => (
            <option key={id} value={id}>
              {DESTINATIONS[id].label}
              {DESTINATIONS[id].country && DESTINATIONS[id].country !== cityOf(game).country ? ` (${countryName(DESTINATIONS[id].country!)})` : ''}
            </option>
          ))}
        </select>
        {!d.nights && (
          <select className="select small" value={length} onChange={(e) => setLength(Number(e.target.value) as TripLength)}>
            {([3, 7, 14] as TripLength[]).map((n) => (
              <option key={n} value={n}>
                {LENGTHS[n].label}
              </option>
            ))}
          </select>
        )}
        <select className="select small" value={style} onChange={(e) => setStyle(e.target.value as TripStyle)}>
          {(Object.keys(STYLES) as TripStyle[]).map((st) => (
            <option key={st} value={st}>
              {STYLES[st].label}
            </option>
          ))}
        </select>
      </div>
      <p className="muted small">
        {d.blurb} Best: {d.season}. {d.local ? '' : `About ${nm.toLocaleString('en-US')} nautical miles from home. `}
        {STYLES[style].blurb}
      </p>
      <h5>Getting there</h5>
      <ul className="job-list">
        {options.map((o) => (
          <li key={key(o)} className={o.problem ? 'locked' : ''}>
            <label className="small">
              <input type="radio" name="how" checked={how && key(how) === key(o)} disabled={!!o.problem} onChange={() => setPick(key(o))} /> <strong>{o.label}</strong>
              <span className="muted"> · {o.problem ?? `${fmtMoney(o.cost)} · ${o.note}`}</span>
            </label>
          </li>
        ))}
      </ul>
      {plan && (
        <p className="small">
          {plan.people} {plan.people === 1 ? 'person' : 'people'}, {plan.nights} nights: {fmtMoney(plan.travel.cost)} getting there + {fmtMoney(plan.lodging)} {plan.travel.id === 'own_yacht' ? 'berths' : 'rooms'} +{' '}
          {fmtMoney(plan.daily)} food and fun = <strong>{fmtMoney(plan.total)}</strong>
        </p>
      )}
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'vacation', ...choice }} disabled={!!why} primary>
          Go
        </Btn>
        {why && <span className="muted small">{why}</span>}
      </div>
      <p className="muted small">One big trip a year. Trips on your own jet or yacht keep it off the charter market for that time. To live abroad, use Money &amp; Property → Move.</p>
    </div>
  )
}

export function DrivingCard(props: PanelProps) {
  const { game, run, locked } = props
  if (!hasLicense(game, 'drivers')) return null
  const d = drivingOf(game)
  const car = dailyCar(game)
  const c = commute(game)
  return (
    <div className="info-card">
      <h4>Driving</h4>
      <p className="small">
        {car ? `You drive ${aOrAn(car.name)}.` : 'You have a license but no car. Buy one in Lifestyle.'} {c ? c.label : ''}
      </p>
      <div className="loan-row">
        <span className="small">Style</span>
        <select className="select small" value={d.style} disabled={locked} onChange={(e) => run({ type: 'drive_style', style: e.target.value as DriveStyle })}>
          {(Object.keys(DRIVE_STYLES) as DriveStyle[]).map((st) => (
            <option key={st} value={st}>
              {DRIVE_STYLES[st].label}
            </option>
          ))}
        </select>
      </div>
      <p className="muted small">
        {DRIVE_STYLES[d.style].blurb} Points: {d.points}/6 · tickets {d.tickets} · crashes {d.crashes}
      </p>
      {d.points > 0 && (
        <div className="button-wrap">
          <Btn {...props} action={{ type: 'traffic_school' }} disabled={game.money < 300}>
            Traffic school ($300, −2 points)
          </Btn>
        </div>
      )}
    </div>
  )
}

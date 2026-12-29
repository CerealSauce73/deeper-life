import { COUNTRIES, citiesIn } from '../game/places'
import { randomFirst, randomLast } from '../game/nameIdeas'
import { Dice } from './ui'
import { useState } from 'react'
import { newGame } from '../game/engine'
import { randomFirstName, randomLastName } from '../game/names'
import { Rng, randomSeed } from '../game/rng'
import type { GameState, Gender } from '../game/types'

type Dates = 'male' | 'female' | 'any'

interface Props {
  onStart: (s: GameState) => void
  onBack: () => void
}

export function NewLife({ onStart, onBack }: Props) {
  const [gender, setGender] = useState<Gender>('male')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [dates, setDates] = useState<Dates | null>(null)
  const [sandbox, setSandbox] = useState(false)
  const [country, setCountry] = useState('')
  const [region, setRegion] = useState('')
  const [city, setCity] = useState('')
  const states = country ? COUNTRIES[country].states : undefined
  const cities = country && (!states || region) ? citiesIn(country, states ? region : undefined) : []
  const datesValue: Dates = dates ?? (gender === 'male' ? 'female' : 'male')

  /** A random city within whatever you've narrowed it down to. */
  const randomIn = () => {
    if (!country) return undefined
    const pool = citiesIn(country, states ? region || undefined : undefined)
    return pool[Math.floor(Math.random() * pool.length)].id
  }

  const randomize = () => {
    const rng = new Rng(randomSeed())
    const g = rng.pick<Gender>(['male', 'female'])
    setGender(g)
    setFirstName(randomFirstName(rng, g))
    setLastName(randomLastName(rng))
  }

  return (
    <div className="center-screen">
      <form
        className="panel menu"
        onSubmit={(e) => {
          e.preventDefault()
          onStart(newGame({ firstName, lastName, gender, dates: datesValue, sandbox, city: city || randomIn() }))
        }}
      >
        <h2>New Life</h2>
        <div className="segmented">
          {(['male', 'female'] as const).map((g) => (
            <button type="button" key={g} className={gender === g ? 'active' : ''} onClick={() => setGender(g)}>
              {g === 'male' ? 'Male' : 'Female'}
            </button>
          ))}
        </div>
        <label>
          Interested in
          <div className="segmented three">
            {(['male', 'female', 'any'] as const).map((d) => (
              <button type="button" key={d} className={datesValue === d ? 'active' : ''} onClick={() => setDates(d)}>
                {d === 'male' ? 'Men' : d === 'female' ? 'Women' : 'Anyone'}
              </button>
            ))}
          </div>
        </label>
        <label>
          First name
          <span className="name-row">
            <input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Random" maxLength={20} />
            <Dice onPick={() => setFirstName(randomFirst(gender))} />
          </span>
        </label>
        <label>
          Last name
          <span className="name-row">
            <input value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Random" maxLength={20} />
            <Dice onPick={() => setLastName(randomLast())} />
          </span>
        </label>
        <label>
          Born in
          <select
            value={country}
            onChange={(e) => {
              setCountry(e.target.value)
              setRegion('')
              setCity('')
            }}
          >
            <option value="">Anywhere (random)</option>
            {Object.entries(COUNTRIES)
              .sort((a, b) => (a[0] === 'us' ? -1 : b[0] === 'us' ? 1 : a[1].name.localeCompare(b[1].name)))
              .map(([id, c]) => (
                <option key={id} value={id}>
                  {c.name}
                </option>
              ))}
          </select>
        </label>
        {states && (
          <label>
            State
            <select
              value={region}
              onChange={(e) => {
                setRegion(e.target.value)
                setCity('')
              }}
            >
              <option value="">Any state (random)</option>
              {states.map((s) => (
                <option key={s.abbr} value={s.abbr}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {cities.length > 0 && (
          <label>
            City or town
            <select value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">Any (random)</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="sb-toggle">
          <input type="checkbox" checked={sandbox} onChange={(e) => setSandbox(e.target.checked)} />
          <span>
            <strong>Sandbox mode</strong>
            <span className="muted small"> Cheats on: free cash, any job, forced events and more.</span>
          </span>
        </label>
        <div className="menu-buttons">
          <button type="submit" className="btn primary">
            Be born
          </button>
          <button type="button" className="btn" onClick={randomize}>
            Randomize
          </button>
          <button type="button" className="btn ghost" onClick={onBack}>
            Back
          </button>
        </div>
      </form>
    </div>
  )
}

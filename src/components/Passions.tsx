import { useState } from 'react'
import { Rename } from './Rename'
import { FLIGHTS, PREPS, SHOWS, TRAINERS, flightProblem, horseAge, passionsOf, retireProblem, showCars, showProblem, studFeeFor, type Prep, type ShowId, type Trainer } from '../game/passions'
import { fmtMoney } from '../game/util'
import { compact, type ScreenProps } from './format'
import { Btn } from './ui'

/** Racehorses, elite car shows and rallies, and space flights. */
export function Passions(props: ScreenProps) {
  return (
    <>
      <Stable {...props} />
      <CarShows {...props} />
      <Space {...props} />
    </>
  )
}

function Stable(props: ScreenProps) {
  const { game } = props
  const p = passionsOf(game)
  const age = game.character.age
  return (
    <div className="info-card">
      <h4>Racing stable</h4>
      <p className="muted small">
        Buy yearlings at Keeneland or Saratoga, or 2-year-olds ready to race. Pedigree sets the price, but talent only shows once they run. A great 3-year-old runs the Triple Crown. Colts with big
        wins retire to stud for fees; fillies become broodmares. Most horses never pay for their training.
      </p>
      {p.horses.length > 0 && (
        <ul className="job-list">
          {p.horses.map((h) => {
            const why = retireProblem(game, h)
            return (
              <li key={h.id}>
                <div className="small">
                  <strong>{h.name}</strong> <Rename {...props} kind="horse" id={h.id} current={h.name} idea="horse" />{' '}
                  <span className="muted">
                    ({h.sex}, {horseAge(game, h)}, by {h.sire})
                  </span>
                  <div className="muted">
                    {h.status === 'racing'
                      ? `${h.hurt ? 'Injured · ' : ''}${h.rating !== undefined ? `rating ${h.rating}` : `pedigree ${h.pedigree}, hasn't raced`} · ${h.wins}/${h.starts} wins · ${compact(h.earnings)} earned`
                      : h.status === 'stud'
                        ? `At stud for ${fmtMoney(h.studFee ?? 0)} a mare`
                        : 'Broodmare: a foal a year for the sales'}
                    {` · worth ${compact(h.value)}`}
                    {h.lastProfit !== undefined ? ` · last year ${h.lastProfit >= 0 ? '+' : '-'}${compact(Math.abs(h.lastProfit))}` : ''}
                  </div>
                  {h.titles.length > 0 && <div className="positive">{h.titles.join(' · ')}</div>}
                </div>
                <div className="button-wrap">
                  {h.status === 'racing' && !h.hurt && (
                    <select
                      className="select small"
                      value={h.trainer}
                      onChange={(e) => props.run({ type: 'horse_trainer', horseId: h.id, trainer: e.target.value as Trainer })}
                      disabled={props.locked}
                    >
                      {(Object.keys(TRAINERS) as Trainer[]).map((t) => (
                        <option key={t} value={t}>
                          {TRAINERS[t].label} ({compact(TRAINERS[t].cost)}/yr)
                        </option>
                      ))}
                    </select>
                  )}
                  {h.status === 'racing' && (
                    <Btn {...props} action={{ type: 'horse_retire', horseId: h.id }} disabled={!!why} title={why ?? undefined}>
                      {h.sex === 'colt' ? `Retire to stud (${compact(studFeeFor(h))})` : 'Retire to breed'}
                    </Btn>
                  )}
                  <Btn {...props} action={{ type: 'horse_sell', horseId: h.id }}>
                    Sell
                  </Btn>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <h5>This year's sales</h5>
      {age < 21 ? (
        <p className="muted small">You can buy horses from 21.</p>
      ) : (
        <ul className="job-list">
          {p.lots.map((l) => (
            <li key={l.id}>
              <div className="small">
                <strong>{l.name}</strong>{' '}
                <span className="muted">
                  · {l.age === 1 ? 'yearling' : '2-year-old'} {l.sex} by {l.sire} · pedigree {l.pedigree}
                </span>
                <div className="muted">{l.sale}</div>
              </div>
              <Btn {...props} action={{ type: 'horse_buy', lotId: l.id }} disabled={game.money < l.price}>
                Buy {compact(l.price)}
              </Btn>
            </li>
          ))}
          {!p.lots.length && <li className="muted small">The catalogs come out next year (once you have about $1M).</li>}
        </ul>
      )}
    </div>
  )
}

function CarShows(props: ScreenProps) {
  const { game } = props
  const cars = showCars(game)
  const [car, setCar] = useState(cars[0]?.id ?? '')
  const [prep, setPrep] = useState<Prep>('detail')
  const item = cars.find((c) => c.id === car) ?? cars[0]
  const trophies = passionsOf(game).trophies
  return (
    <div className="info-card">
      <h4>Concours and rallies</h4>
      <p className="muted small">The world's top car shows and rallies are invitation only. A full restoration is expensive but wins more, and a Best of Show adds real value to the car.</p>
      {!cars.length ? (
        <p className="muted small">You need a collector car: a classic, or a modern car that gains value.</p>
      ) : (
        <>
          <div className="button-wrap">
            <select className="select small" value={item?.id} onChange={(e) => setCar(e.target.value)}>
              {cars.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({compact(c.value)})
                </option>
              ))}
            </select>
            <select className="select small" value={prep} onChange={(e) => setPrep(e.target.value as Prep)}>
              {(Object.keys(PREPS) as Prep[]).map((x) => (
                <option key={x} value={x}>
                  {PREPS[x].label}
                  {PREPS[x].cost && item ? ` (${compact(item.value * PREPS[x].cost)})` : ''}
                </option>
              ))}
            </select>
          </div>
          <ul className="job-list">
            {SHOWS.map((e) => {
              const why = showProblem(game, item, e.id as ShowId, prep)
              return (
                <li key={e.id}>
                  <div className="small">
                    <strong>{e.label}</strong>{' '}
                    <span className="muted">
                      · {e.kind} · cars worth {compact(e.min)}+ · entry {compact(e.fee)}
                    </span>
                  </div>
                  <Btn {...props} action={{ type: 'car_show', itemId: item?.id ?? '', show: e.id as ShowId, prep }} disabled={!!why} title={why ?? undefined}>
                    Enter
                  </Btn>
                </li>
              )
            })}
          </ul>
        </>
      )}
      {trophies.length > 0 && <p className="small positive">Trophies: {trophies.join(' · ')}</p>}
    </div>
  )
}

function Space(props: ScreenProps) {
  const { game } = props
  const flown = passionsOf(game).flights
  return (
    <div className="info-card">
      <h4>Space</h4>
      <p className="muted small">Real tickets at roughly today's prices. Orbital flights need months of training and a clean medical.</p>
      <ul className="job-list">
        {FLIGHTS.map((f) => {
          const why = flightProblem(game, f.id)
          const times = flown.filter((x) => x === f.id).length
          return (
            <li key={f.id}>
              <div className="small">
                <strong>{f.label}</strong> <span className="muted">· {compact(f.price)}</span>
                {times > 0 && <span className="chip new">flown{times > 1 ? ` ×${times}` : ''}</span>}
                <div className="muted">{f.blurb}</div>
              </div>
              <Btn {...props} action={{ type: 'space_flight', flight: f.id }} disabled={!!why} title={why ?? undefined}>
                Book it
              </Btn>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

import { useState } from 'react'
import type { Island } from '../game/estates'
import {
  MUSEUM,
  PLOTS,
  festivalCost,
  festivalCrowd,
  festivalProblem,
  festivalRisk,
  festivalTicket,
  museumProblem,
  museumValue,
  plotAcres,
  plotPrice,
  plotProblem,
} from '../game/toys'
import { compact, pct, type ScreenProps } from './format'
import { Btn, ConfirmBtn, Dice } from './ui'
import { nameCtx, nameIdea } from '../game/nameIdeas'

export function MuseumPanel(props: ScreenProps) {
  const { game } = props
  const m = game.lifestyle.museum
  const [name, setName] = useState('')
  const cars = game.lifestyle.items.filter((i) => i.category === 'car').length
  if (m)
    return (
      <div className="sub-section">
        <h5>{m.name}</h5>
        <p className="small">
          Open since age {m.since} · {m.visitors ? `${m.visitors.toLocaleString('en-US')} visitors last year` : 'first year coming up'} · building worth {compact(museumValue(game))}. Every car in it
          gains {pct(MUSEUM.appreciation)} a year from the attention.
        </p>
        <div className="button-wrap">
          <ConfirmBtn {...props} action={{ type: 'close_museum' }} confirm="Yes, close and sell the building">
            Close and sell the building
          </ConfirmBtn>
        </div>
      </div>
    )
  if (cars < 3) return null
  const problem = museumProblem(game)
  return (
    <div className="sub-section">
      <h5>Open a car museum</h5>
      <p className="muted small">
        Put your {cars} cars on show. Visitors buy tickets, the collection gains value, and your name goes on the door. Costs {compact(MUSEUM.cost)} to build and {compact(MUSEUM.upkeep)} a year to
        run.
      </p>
      <div className="button-wrap">
        <input className="input small" placeholder={`The ${game.character.lastName} Collection`} value={name} onChange={(e) => setName(e.target.value)} />
        <Dice onPick={() => setName(nameIdea('museum', nameCtx(game)))} />
        <Btn {...props} action={{ type: 'open_museum', name }} disabled={!!problem} title={problem ?? undefined} primary>
          Build it
        </Btn>
      </div>
      {problem && <p className="small negative">{problem}</p>}
    </div>
  )
}

/** Festivals and villa plots on one island. */
export function IslandEarners(props: ScreenProps & { i: Island }) {
  const { game, i } = props
  const fest = festivalProblem(game, i)
  const plots = plotProblem(game, i)
  return (
    <>
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'island_festival', islandId: i.id }} disabled={!!fest} title={fest ?? undefined}>
          Throw a festival ({compact(festivalCost(i))})
        </Btn>
        <Btn {...props} action={{ type: 'sell_plots', islandId: i.id }} disabled={!!plots} title={plots ?? undefined}>
          Sell {plotAcres(i)} acres as villa plots ({compact(plotPrice(i))})
        </Btn>
      </div>
      <p className="muted small">
        A festival draws up to {festivalCrowd(i).toLocaleString('en-US')} people at about ${festivalTicket(game)} a ticket, with a {pct(festivalRisk(i))} chance it goes badly wrong (utilities, staff
        quarters and a marina or helipad make it safer).
        {i.festivals ? ` ${i.festivals} thrown so far.` : ''} {i.plotsSold ? `${i.plotsSold} neighbors pay ${compact(PLOTS.fee)} a year each.` : plots ? ` ${plots}` : ''}
      </p>
    </>
  )
}

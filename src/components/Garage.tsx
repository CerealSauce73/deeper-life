import { useState } from 'react'
import {
  ENGINES,
  OUTINGS,
  PARTS,
  RESTOS,
  SHOWS,
  SLOTS,
  TOOLS,
  TOOL_ORDER,
  buildOf,
  condLabel,
  dragClass,
  installProblem,
  outingProblem,
  ownShop,
  partFits,
  partQuote,
  perfOf,
  repairQuote,
  restoProblem,
  restoQuote,
  serviceProblem,
  serviceQuote,
  shopShowProblem,
  specOf,
  swapProblemFor,
  swapQuote,
  type Outing,
  type Part,
  type Quote,
  type Resto,
  type ShopShow,
  type Slot,
} from '../game/garage'
import { LUXURY, fullName } from '../game/luxury'
import type { LuxuryItem } from '../game/types'
import { compact, pct, type ScreenProps } from './format'
import { Bar, Btn } from './ui'
import { fmtMoney } from '../game/util'

const DRIVE = { fwd: 'Front-wheel drive', rwd: 'Rear-wheel drive', awd: 'All-wheel drive' }
const ASP = { na: 'Naturally aspirated', turbo: 'Turbocharged', super: 'Supercharged', hybrid: 'Hybrid', ev: 'Electric', diesel: 'Diesel' }

const quoteText = (q: Quote) => (q.diy ? `${fmtMoney(q.total)} in parts${q.risk > 0 ? ` · ${pct(q.risk)} chance it goes wrong` : ''}` : `${fmtMoney(q.parts)} parts + ${fmtMoney(q.labor)} labor = ${fmtMoney(q.total)}`)

function effects(p: Part): string {
  const out: string[] = []
  const pw = p.power ? Math.max(...Object.values(p.power)) : 0
  if (pw) out.push(`up to +${Math.round(pw * 100)}% power`)
  if (p.handling) out.push(`${p.handling > 0 ? '+' : ''}${p.handling} handling`)
  if (p.lb) out.push(`${p.lb > 0 ? '+' : ''}${p.lb} lb`)
  if (p.launch) out.push('quicker launches')
  if (p.looks) out.push('looks')
  if (p.wear && p.wear > 0) out.push('more wear')
  if (p.wear && p.wear < 0) out.push('less wear')
  if (p.hit) out.push('hurts resale')
  if (p.loud) out.push('tickets')
  if (p.protect) out.push('protects the paint')
  if (p.holds) out.push(`internals hold ${p.holds.toLocaleString('en-US')} hp`)
  if (p.feeds) out.push(`feeds ${p.feeds.toLocaleString('en-US')} hp`)
  if (p.carries) out.push(`takes ${p.carries.toLocaleString('en-US')} hp`)
  if (p.needsEcu) out.push('needs a standalone ECU')
  if (p.refresh) out.push(`about ${compact(p.refresh)}/yr in rebuilds`)
  if (p.raceOnly) out.push('race only')
  return out.join(' · ')
}

function SlotRow(props: ScreenProps & { car: LuxuryItem; slot: Slot; diy: boolean }) {
  const { game, car, slot, diy } = props
  const current = buildOf(car).mods[slot]
  const options = Object.entries(PARTS).filter(([id, p]) => p.slot === slot && partFits(car.kind, id))
  const [pick, setPick] = useState(options.find(([id]) => id !== current)?.[0] ?? '')
  if (!options.length) return null
  const part = PARTS[pick]
  const q = part ? partQuote(game, car, pick, diy) : null
  const problem = part ? installProblem(game, car, pick, diy) : 'Pick a part'
  return (
    <li className="loan-row">
      <span className="small">
        <strong>{SLOTS[slot]}</strong> <span className="muted">· {current ? PARTS[current].name : 'Stock'}</span>
        <br />
        <select className="select small" value={pick} onChange={(e) => setPick(e.target.value)}>
          {options.map(([id, p]) => (
            <option key={id} value={id}>
              {p.name}
              {id === current ? ' (fitted)' : ''}
            </option>
          ))}
        </select>
        {part && (
          <>
            <br />
            <span className="muted">
              {part.blurb} {effects(part) && `(${effects(part)})`}
            </span>
            <br />
            {q && quoteText(q)}
          </>
        )}
      </span>
      <span className="row-buttons">
        <Btn {...props} action={{ type: 'car_part', itemId: car.id, part: pick, diy }} disabled={!!problem} title={problem ?? undefined}>
          {diy ? 'Fit it myself' : 'Have it fitted'}
        </Btn>
        {current && (
          <Btn {...props} action={{ type: 'car_unpart', itemId: car.id, slot }} title="Back to stock: the part sells used for a quarter of its price">
            Back to stock
          </Btn>
        )}
      </span>
    </li>
  )
}

function EngineBay(props: ScreenProps & { car: LuxuryItem; diy: boolean }) {
  const { game, car, diy } = props
  const b = buildOf(car)
  const options = Object.entries(ENGINES).filter(([id]) => id !== b.swap)
  const [pick, setPick] = useState(options[0][0])
  const [keep, setKeep] = useState(true)
  const e = ENGINES[pick]
  const problem = swapProblemFor(game, car, pick, diy)
  const q = swapQuote(game, car, pick, diy)
  return (
    <div className="sub-section">
      <h5>Engine swap</h5>
      <p className="small">
        {b.swap ? (
          <>
            Running a <strong>{ENGINES[b.swap].name}</strong>
            {b.keptOriginal ? '. The original engine is on a stand in the garage.' : '.'}
          </>
        ) : (
          'Original engine.'
        )}
      </p>
      <div className="button-wrap">
        <select className="select small" value={pick} onChange={(ev) => setPick(ev.target.value)}>
          {options.map(([id, x]) => (
            <option key={id} value={id}>
              {x.name} · {x.hp} hp
            </option>
          ))}
        </select>
        {!b.swap && (
          <label className="small">
            <input type="checkbox" style={{ width: 'auto', marginRight: 6 }} checked={keep} onChange={(ev) => setKeep(ev.target.checked)} /> Keep the original engine
          </label>
        )}
        <Btn {...props} action={{ type: 'car_swap', itemId: car.id, engine: pick, diy, keep }} disabled={!!problem} title={problem ?? undefined}>
          Swap it in
        </Btn>
        {b.swap && b.keptOriginal && (
          <Btn {...props} action={{ type: 'car_unswap', itemId: car.id, diy }}>
            Put the original back
          </Btn>
        )}
      </div>
      <p className="muted small">
        {e.blurb} {fmtMoney(e.cost)} for the engine. {problem ? problem : quoteText(q)}.
      </p>
    </div>
  )
}

function CarCard(props: ScreenProps & { car: LuxuryItem; diy: boolean }) {
  const { game, car, diy } = props
  const b = buildOf(car)
  const p = perfOf(car)!
  const sp = specOf(car.kind)!
  const busyText = b.busyUntil !== undefined && game.character.age < b.busyUntil ? `In the shop for a ${b.busyWhat} until age ${b.busyUntil}.` : null
  const svc = serviceQuote(game, car, diy)
  const svcProblem = serviceProblem(game, car, diy)
  return (
    <>
      <div className="ratio-grid">
        <div>
          <span className="muted small">Power</span>
          <strong>{p.hp.toLocaleString('en-US')} hp</strong>
        </div>
        <div>
          <span className="muted small">Weight</span>
          <strong>{p.lb.toLocaleString('en-US')} lb</strong>
        </div>
        <div>
          <span className="muted small">0-60 mph</span>
          <strong>{p.zeroSixty.toFixed(1)}s</strong>
        </div>
        <div>
          <span className="muted small">Quarter mile</span>
          <strong>
            {p.quarter.toFixed(2)}s @ {p.trap}
          </strong>
        </div>
        <div>
          <span className="muted small">Handling</span>
          <strong>{p.handling}</strong>
        </div>
        <div>
          <span className="muted small">Track pace</span>
          <strong>{p.track}</strong>
        </div>
        <div>
          <span className="muted small">Condition</span>
          <strong>
            {Math.round(b.cond)} · {condLabel(b.cond, sp.collector)}
          </strong>
        </div>
        <div>
          <span className="muted small">Odometer</span>
          <strong>{Math.round(b.miles).toLocaleString('en-US')} mi</strong>
        </div>
        <div>
          <span className="muted small">Worth</span>
          <strong>{fmtMoney(car.value)}</strong>
        </div>
      </div>
      <Bar value={b.cond} />
      <p className="muted small">
        {DRIVE[p.drive]} · {ASP[p.asp]} · {sp.collector ? 'Collector car: originality and condition drive its value' : 'Everyday car: mods rarely pay back at resale'}
        {b.resto ? ` · ${RESTOS[b.resto].label}` : ''}
        {b.project ? ' · Project car' : ''}
      </p>
      {(p.limitedBy || p.hp > p.carries || p.refresh > 0) && (
        <p className="small">
          {p.limitedBy && (
            <>
              <strong>Held back by {p.limitedBy}:</strong> the parts could make {p.potential.toLocaleString('en-US')} hp.{' '}
            </>
          )}
          Internals hold {p.holds.toLocaleString('en-US')} hp, the fuel system feeds {p.feeds.toLocaleString('en-US')} hp, the drivetrain takes {p.carries.toLocaleString('en-US')} hp.
          {p.hp > p.carries && ' Too much power for the drivetrain: expect broken axles and gearboxes.'}
          {p.refresh > 0 && ` Race parts need about ${fmtMoney(p.refresh)} a year in rebuilds.`}
          {p.raceOnly && ' Race-only parts: it goes to the track on a trailer.'}
        </p>
      )}
      {busyText && <p className="small">{busyText}</p>}
      {b.broken && (
        <div className="info-card">
          <p className="small">
            <strong>Broken down: {b.broken.what}.</strong> It sits until it's fixed. {quoteText(repairQuote(game, car, diy))}.
          </p>
          <Btn {...props} action={{ type: 'car_repair', itemId: car.id, diy }} disabled={!!repairQuote(game, car, diy).problem} title={repairQuote(game, car, diy).problem ?? undefined} primary>
            {diy ? 'Fix it myself' : 'Have it fixed'}
          </Btn>
        </div>
      )}
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'car_service', itemId: car.id, diy }} disabled={!!svcProblem} title={svcProblem ?? quoteText(svc)}>
          Full service{svcProblem ? '' : ` (${compact(svc.total)})`}
        </Btn>
        {(Object.keys(OUTINGS) as Outing[]).map((k) => {
          const problem = outingProblem(game, car, k)
          return (
            <Btn
              key={k}
              {...props}
              action={{ type: 'car_outing', itemId: car.id, kind: k }}
              disabled={!!problem}
              title={problem ?? (k === 'drag_race' ? `${dragClass(p.quarter).name}: ${fmtMoney(dragClass(p.quarter).purse)} to win, ${fmtMoney(dragClass(p.quarter).fee)} entry.` : `${OUTINGS[k].blurb}${OUTINGS[k].fee ? ` ${fmtMoney(OUTINGS[k].fee)}.` : ''}`)}
            >
              {k === 'drag_race' ? `Race: ${dragClass(p.quarter).name}` : OUTINGS[k].label}
            </Btn>
          )
        })}
      </div>
      <h4>Build sheet</h4>
      <ul className="biz-list">
        {(Object.keys(SLOTS) as Slot[]).map((slot) => (
          <SlotRow key={`${car.id}-${slot}`} {...props} slot={slot} />
        ))}
      </ul>
      <EngineBay key={`eng-${car.id}`} {...props} />
      <div className="sub-section">
        <h5>Restoration</h5>
        <ul className="biz-list">
          {(Object.keys(RESTOS) as Resto[]).map((level) => {
            const r = RESTOS[level]
            const problem = restoProblem(game, car, level, diy)
            const q = restoQuote(game, car, level, diy)
            return (
              <li key={level} className="loan-row">
                <span className="small">
                  <strong>{r.label}</strong> <span className="muted">· to {r.target} condition · {r.years + (diy ? 1 : 0)} yr</span>
                  <br />
                  <span className="muted">{r.blurb}</span>
                  <br />
                  {quoteText(q)}
                </span>
                <Btn {...props} action={{ type: 'car_restore', itemId: car.id, level, diy }} disabled={!!problem} title={problem ?? undefined}>
                  Start
                </Btn>
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}

function ShopPanel(props: ScreenProps) {
  const { game } = props
  const shop = ownShop(game)
  const g = game.garage ?? { skill: 0, tools: 'none' as const, projects: [] }
  if (!shop)
    return (
      <p className="muted small">
        Own a Tuning & Restoration Shop (Business, start a company) and it does your car work: parts 15% off, labor at half price, and it books the bill as revenue. Famous clients and show wins grow it.
      </p>
    )
  return (
    <div className="sub-section">
      <h5>{shop.name}</h5>
      <p className="small">
        Reputation {shop.reputation} · {g.builds ?? 0} celebrity builds{g.awards?.length ? ` · awards: ${g.awards.join('; ')}` : ''}. Your car work here gets parts 15% off and labor at half price.
      </p>
      <div className="button-wrap">
        {(Object.keys(SHOWS) as ShopShow[]).map((k) => {
          const problem = shopShowProblem(game, shop.id, k)
          return (
            <Btn key={k} {...props} action={{ type: 'shop_show', businessId: shop.id, show: k }} disabled={!!problem} title={problem ?? `Build a feature car for ${fmtMoney(SHOWS[k].cost)}. ${pct(SHOWS[k].odds)}+ to win.`}>
              Show a build at {SHOWS[k].label.split(' (')[0]}
            </Btn>
          )
        })}
      </div>
    </div>
  )
}

export function Garage(props: ScreenProps) {
  const { game } = props
  const g = game.garage ?? { skill: 0, tools: 'none' as const, projects: [] }
  const cars = game.lifestyle.items.filter((i) => i.category === 'car' && specOf(i.kind))
  const [pick, setPick] = useState(cars[0]?.id ?? '')
  const [diy, setDiy] = useState(false)
  const car = cars.find((c) => c.id === pick) ?? cars[0]
  const next = TOOL_ORDER.filter((t) => TOOL_ORDER.indexOf(t) > TOOL_ORDER.indexOf(g.tools))
  return (
    <>
      <div className="ratio-grid">
        <div>
          <span className="muted small">Wrenching skill</span>
          <strong>{Math.round(g.skill)}</strong>
        </div>
        <div>
          <span className="muted small">Tools</span>
          <strong>{TOOLS[g.tools].label}</strong>
        </div>
        <div>
          <span className="muted small">Cars</span>
          <strong>{cars.length}</strong>
        </div>
      </div>
      <p className="muted small">
        Skill grows with every job you do yourself, and by working as a mechanic. Tools set the hardest job you can do at home: {TOOLS[g.tools].blurb}
      </p>
      {next.length > 0 && (
        <div className="button-wrap">
          {next.map((t) => (
            <Btn key={t} {...props} action={{ type: 'garage_tools', tier: t }} disabled={game.money < TOOLS[t].cost} title={TOOLS[t].blurb}>
              Buy {TOOLS[t].label} ({compact(TOOLS[t].cost)})
            </Btn>
          ))}
        </div>
      )}
      <ShopPanel {...props} />
      {!ownShop(game) && (g.awards?.length ?? 0) > 0 && <p className="small">Trophies: {g.awards!.join('; ')}</p>}
      {!car && <p className="muted">No cars yet. Buy one in the Showroom, or pick up a project car below.</p>}
      {car && (
        <>
          <div className="button-wrap">
            <select className="select small" value={car.id} onChange={(e) => setPick(e.target.value)}>
              {cars.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {buildOf(c).broken ? ' (broken)' : ''}
                </option>
              ))}
            </select>
            <label className="small">
              <input type="checkbox" style={{ width: 'auto', marginRight: 6 }} checked={diy} onChange={(e) => setDiy(e.target.checked)} /> Do the work myself
            </label>
          </div>
          <CarCard key={car.id} {...props} car={car} diy={diy} />
        </>
      )}
      <h4>Project cars for sale</h4>
      {game.character.age < 16 && <p className="muted small">You can buy from 16.</p>}
      <ul className="biz-list">
        {g.projects.map((l) => {
          const d = LUXURY[l.kind]
          if (!d) return null
          return (
            <li key={l.id} className="loan-row">
              <span className="small">
                <strong>{fullName(d)}</strong> <span className="muted">· {l.label} · condition {l.cond} ({condLabel(l.cond).toLowerCase()})</span>
                <br />
                <span className="muted">{l.story}</span>
                <br />
                {fmtMoney(l.price)} · a good one sells for about {compact(specOf(l.kind)?.collector ? d.price : d.price * 0.35)}
              </span>
              <Btn {...props} action={{ type: 'car_project', listingId: l.id }} disabled={game.money < l.price || game.character.age < 16}>
                Buy it
              </Btn>
            </li>
          )
        })}
        {!g.projects.length && <li className="muted small">New project cars turn up each birthday.</li>}
      </ul>
    </>
  )
}

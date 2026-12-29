import { useState } from 'react'
import { netIncomeOf } from '../game/accounting'
import { BUSINESSES } from '../game/business'
import {
  BACKING_CAPS,
  BACKING_SHARES,
  CARVE_SHARE,
  backingOf,
  MAX_DIVISIONS,
  conglomerateDiscount,
  divisionTypes,
  divisionsOf,
  entryCost,
  fitLabel,
  fitOf,
  openProblem,
  parentOf,
  saleOffer,
  spinFees,
  spinProblem,
  type Entry,
} from '../game/divisions'
import { nameCtx, nameIdea } from '../game/nameIdeas'
import type { Business, BusinessType } from '../game/types'
import { compact, ledger, pct, type ScreenProps } from './format'
import { Btn, ConfirmBtn, Dice } from './ui'

/** A parent's divisions and opening new ones, or for a division, its parent and the ways out. */
export function DivisionsView(props: ScreenProps & { b: Business }) {
  const { b, game } = props
  const parent = parentOf(game, b)
  if (parent) return <DivisionOf {...props} parent={parent} />
  return <ParentView {...props} />
}

function ParentView(props: ScreenProps & { b: Business }) {
  const { b, game } = props
  const divs = divisionsOf(game, b.id)
  const types = divisionTypes().filter((t) => t !== b.type)
  const [type, setType] = useState<BusinessType>(types.includes('cloud') ? 'cloud' : types[0])
  const [how, setHow] = useState<Entry>('build')
  const [name, setName] = useState('')
  const why = openProblem(game, b, type, how)
  const fit = fitOf(b, type)
  const discount = conglomerateDiscount(game, b)
  return (
    <>
      <div className="info-card">
        <h4>Divisions</h4>
        <p className="muted small">
          Branch into another industry the way Amazon built AWS. A division is a full company with its own screen and executives, but {b.name} pays to start it, covers its losses and takes its profits
          each year. You own it through your {pct(b.ownership)} of {b.name}. Its value rolls into {b.name}'s, less a discount if the fields are unrelated. A good fit gets a head start from shared
          customers and know-how. Divisions don't count as separate companies.
        </p>
        {!divs.length && <p className="muted small">No divisions yet.</p>}
        {divs.length > 0 && (
          <table className="metric-table small">
            <thead>
              <tr>
                <th>Division</th>
                <th>Revenue</th>
                <th>Net income</th>
                <th>Value</th>
                <th>Fit</th>
                <th>{b.name} pays</th>
              </tr>
            </thead>
            <tbody>
              {divs.map((d) => (
                <tr key={d.id}>
                  <td>
                    {d.name} <span className="muted">· {BUSINESSES[d.type].name}</span>
                  </td>
                  <td>{compact(d.lastYear.revenue)}</td>
                  <td className={netIncomeOf(d) < 0 ? 'negative' : ''}>{ledger(netIncomeOf(d))}</td>
                  <td>{compact(d.value)}</td>
                  <td>{fitLabel(d.fit ?? 0)}</td>
                  <td>
                    <Backing {...props} d={d} parent={b} compactView />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {divs.length > 0 && (
          <p className="muted small">
            Divisions add {compact(b.divValue ?? 0)} to {b.name}'s value
            {discount ? `, after a ${pct(discount)} conglomerate discount because some are in unrelated fields` : ''}. Each division's card is in your company list, under {b.name}.
          </p>
        )}
      </div>
      <div className="info-card">
        <h4>Open a division</h4>
        <div className="button-wrap">
          <select className="select small" value={type} onChange={(e) => setType(e.target.value as BusinessType)}>
            {types.map((t) => (
              <option key={t} value={t}>
                {BUSINESSES[t].name} ({fitLabel(fitOf(b, t)).toLowerCase()})
              </option>
            ))}
          </select>
          <select className="select small" value={how} onChange={(e) => setHow(e.target.value as Entry)}>
            <option value="build">Build from scratch ({compact(entryCost(type, 'build'))})</option>
            <option value="buy">Buy an existing player ({compact(entryCost(type, 'buy'))})</option>
          </select>
          <input className="input small" placeholder="Division name" value={name} onChange={(e) => setName(e.target.value)} />
          <Dice onPick={() => setName(nameIdea('company', nameCtx(game, type), Math.random, 30))} />
          <Btn {...props} action={{ type: 'div_open', parentId: b.id, bizType: type, how, name }} disabled={!!why} title={why ?? undefined} primary>
            Open it
          </Btn>
        </div>
        <p className="muted small">
          {why ??
            `${fitLabel(fit)}: ${fit >= 1 ? 'shared customers and skills give it up to 10% more sales in its first years' : fit >= 0.5 ? 'a big parent helps a little' : 'little help from the parent, and the market will value it at a discount'}. Buying in starts bigger, with an established name.`}{' '}
          Up to {MAX_DIVISIONS} divisions.
        </p>
      </div>
    </>
  )
}

function DivisionOf(props: ScreenProps & { b: Business; parent: Business }) {
  const { b, game, parent } = props
  const spinWhy = spinProblem(game, b, false)
  const carveWhy = spinProblem(game, b, true)
  return (
    <div className="info-card">
      <h4>A division of {parent.name}</h4>
      <p className="muted small">
        {parent.name} covers {b.name}'s losses and takes its profits each year, and its value counts in {parent.name}'s. You own it through your {pct(parent.ownership)} of {parent.name}.
      </p>
      <Backing {...props} d={b} parent={parent} />
      <ul className="job-list">
        <li>
          <div className="small">
            <strong>Spin it off</strong>
            <div className="muted">
              It becomes a company of its own. Its shares go out like {parent.name}'s, so you own {pct(parent.ownership)} of it{parent.listing ? ', and it lists on the market the same day' : ''}. Fees
              about {compact(spinFees(b))}, paid by {parent.name}.
            </div>
          </div>
          <Btn {...props} action={{ type: 'div_spin', businessId: b.id, carve: false }} disabled={!!spinWhy} title={spinWhy ?? undefined}>
            Spin off
          </Btn>
        </li>
        <li>
          <div className="small">
            <strong>Carve-out IPO</strong>
            <div className="muted">
              Spin it off and sell {pct(CARVE_SHARE)} to the public at the same time. The cash (about {compact(b.value * CARVE_SHARE * 0.93)}) goes to {parent.name}, and you own{' '}
              {pct(parent.ownership * (1 - CARVE_SHARE))} of the new company.
            </div>
          </div>
          <Btn {...props} action={{ type: 'div_spin', businessId: b.id, carve: true }} disabled={!!carveWhy} title={carveWhy ?? undefined}>
            Carve out
          </Btn>
        </li>
        <li>
          <div className="small">
            <strong>Sell it</strong>
            <div className="muted">
              A buyer pays about {compact(saleOffer(b))}, into {parent.name}'s account.
            </div>
          </div>
          <ConfirmBtn {...props} action={{ type: 'div_sell', businessId: b.id }} confirm={`Sell ${b.name}`}>
            Sell
          </ConfirmBtn>
        </li>
      </ul>
      {(spinWhy || carveWhy) && <p className="muted small">{spinWhy ?? carveWhy}</p>}
    </div>
  )
}

const capLabel = (c: number | null) => (c === null ? 'no limit' : `up to ${compact(c)} a year`)

/** How much of a division's bills its parent pays: equipment, builds, contract fees and deals. */
function Backing(props: ScreenProps & { d: Business; parent: Business; compactView?: boolean }) {
  const { d, parent, compactView } = props
  const k = backingOf(d)
  const set = (share: number, cap: number | null) => props.run({ type: 'div_backing', businessId: d.id, share, cap })
  const controls = (
    <span className="button-wrap">
      <select value={k.share} disabled={props.locked} onChange={(e) => set(Number(e.target.value), k.cap)}>
        {BACKING_SHARES.map((x) => (
          <option key={x} value={x}>
            {pct(x)} of each bill
          </option>
        ))}
      </select>
      {k.share > 0 && (
        <select value={k.cap ?? ''} disabled={props.locked} onChange={(e) => set(k.share, e.target.value === '' ? null : Number(e.target.value))}>
          {BACKING_CAPS.map((c) => (
            <option key={c ?? 'none'} value={c ?? ''}>
              {capLabel(c)}
            </option>
          ))}
        </select>
      )}
    </span>
  )
  if (compactView) return controls
  return (
    <div className="small">
      <p>
        <strong>What {parent.name} pays for</strong>
      </p>
      <p className="muted">
        When {d.name} buys equipment, builds, signs or breaks contracts or makes a deal, {parent.name} pays its share of the bill out of its own cash and {d.name} pays the rest. This year{' '}
        {parent.name} has paid {compact(k.used)}
        {k.cap !== null ? ` of ${compact(k.cap)}` : ''}, and has {compact(Math.max(0, parent.cash))} in the bank.
      </p>
      {controls}
    </div>
  )
}

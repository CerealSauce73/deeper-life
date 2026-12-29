import { useState } from 'react'
import {
  COMPANY_ONLY,
  KINDS,
  SLANTS,
  buyProblem,
  investCost,
  investProblem,
  launchProblem,
  mediaCompanies,
  mediaOf,
  moveProblem,
  outletsOf,
  slantProblem,
  type Outlet,
  type OutletKind,
  type Slant,
} from '../game/media'
import { rivalsOf } from '../game/rivals'
import { fmtMoney } from '../game/util'
import { compact, type ScreenProps } from './format'
import { Bar, Btn, ConfirmBtn, Dice } from './ui'
import { nameCtx, nameIdea } from '../game/nameIdeas'

function OutletCard(props: ScreenProps & { o: Outlet; bizId?: string }) {
  const { game, o, bizId } = props
  const steer = slantProblem(game, o.id)
  const invest = investProblem(game, o.id)
  const companies = bizId ? [] : mediaCompanies(game)
  const [into, setInto] = useState(companies[0]?.id ?? '')
  const move = into ? moveProblem(game, o.id, into) : 'Pick a company'
  const rivals = rivalsOf(game)
  const p = o.lastYear.profit
  const setSlant = (slant: Slant, target?: string) => props.run({ type: 'outlet_slant', outletId: o.id, slant, target })
  return (
    <li className="re-card">
      <h4>
        {o.name} <span className="muted small">· {KINDS[o.kind].name}</span>
      </h4>
      <p className="small">
        Worth <strong>{fmtMoney(o.value)}</strong> (paid {compact(o.boughtFor)}){' '}
        {o.lastYear.revenue > 0 && (
          <span className={p >= 0 ? 'positive' : 'negative'}>
            · {p >= 0 ? 'profit' : 'loss'} {compact(Math.abs(p))} last year
          </span>
        )}
      </p>
      <div className="ratio-grid">
        <div>
          <span className="muted small">Audience</span>
          <strong>{o.audience}</strong>
          <Bar value={o.audience} kind="fame" />
        </div>
        <div>
          <span className="muted small">Quality</span>
          <strong>{o.quality}</strong>
          <Bar value={o.quality} />
        </div>
      </div>
      <div className="button-wrap">
        <span className="small">Editorial line</span>
        <select
          className="select small"
          value={o.slant === 'attack' ? `attack:${o.target}` : o.slant}
          disabled={props.locked || !!steer}
          title={steer ?? undefined}
          onChange={(e) => {
            const [slant, target] = e.target.value.split(':')
            setSlant(slant as Slant, target)
          }}
        >
          <option value="straight">{SLANTS.straight.label}</option>
          <option value="friendly">{SLANTS.friendly.label}</option>
          {rivals.map((r) => (
            <option key={r.id} value={`attack:${r.id}`}>
              Go after {r.name}
            </option>
          ))}
        </select>
      </div>
      <p className="muted small">{steer ?? SLANTS[o.slant].blurb}</p>
      <div className="button-wrap">
        <Btn {...props} action={{ type: 'invest_outlet', outletId: o.id }} disabled={!!invest} title={invest ?? undefined} primary>
          Invest in talent ({compact(investCost(o))})
        </Btn>
        <ConfirmBtn {...props} action={{ type: 'sell_outlet', outletId: o.id }} confirm="Yes, sell">
          Sell for {compact(Math.round(o.value * 0.97))}
        </ConfirmBtn>
      </div>
      {companies.length > 0 && (
        <div className="button-wrap">
          <select className="select small" value={into} onChange={(e) => setInto(e.target.value)}>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <Btn {...props} action={{ type: 'move_outlet', outletId: o.id, businessId: into }} disabled={!!move} title={move ?? 'Put it in the company as capital. No cash changes hands.'}>
            Move into company
          </Btn>
        </div>
      )}
    </li>
  )
}

function Launch(props: ScreenProps & { bizId?: string }) {
  const { game, bizId } = props
  const kinds = (Object.keys(KINDS) as OutletKind[]).filter((k) => KINDS[k].launch && (bizId || !COMPANY_ONLY.includes(k)))
  const [kind, setKind] = useState<OutletKind>('podcast')
  const [name, setName] = useState('')
  const problem = launchProblem(game, kind, bizId)
  return (
    <div className="sub-section">
      <h5>Start your own</h5>
      <div className="button-wrap">
        <select className="select small" value={kind} onChange={(e) => setKind(e.target.value as OutletKind)}>
          {kinds.map((k) => (
            <option key={k} value={k}>
              {KINDS[k].name} · {compact(KINDS[k].launch!)}
            </option>
          ))}
        </select>
        <input className="input small" placeholder="Name it" value={name} onChange={(e) => setName(e.target.value)} />
        <Dice onPick={() => setName(nameIdea('outlet', nameCtx(game, kind)))} />
        <Btn {...props} action={{ type: 'launch_outlet', kind, name, businessId: bizId }} disabled={!!problem} title={problem ?? undefined} primary>
          Launch
        </Btn>
      </div>
      {problem && <p className="small negative">{problem}</p>}
    </div>
  )
}

export function MediaEmpire(props: ScreenProps) {
  const companies = mediaCompanies(props.game)
  return (
    <>
      <p className="muted small">
        Own the news and you shape what people think. Outlets earn ad money; a friendly newsroom polishes your image and helps you win elections, and an angry one can go after a rival. Print is
        shrinking, streaming is growing. In your own name you can own newspapers, magazines, radio and podcasts; TV networks and streaming services are bought through a Media Company (Business → Start
        a business). Your own posts and followers are on Fame → Social & Fame.
      </p>
      {companies.length > 0 && (
        <p className="muted small">
          Outlets owned by {companies.map((c) => c.name).join(', ')} are on {companies.length === 1 ? 'its' : 'their'} company card. Outlets you own yourself can move in as capital.
        </p>
      )}
      <Outlets {...props} />
    </>
  )
}

/** A media company's outlets and the market, run with the company's cash. */
export function CompanyOutlets(props: ScreenProps & { bizId: string }) {
  return (
    <>
      <p className="muted small">
        The company buys and launches outlets with its own cash, and their ad money and costs run through its books, so they count toward its value, IPO and financials. You set the editorial line only
        while you run it and own more than half.
      </p>
      <Outlets {...props} />
    </>
  )
}

function Outlets(props: ScreenProps & { bizId?: string }) {
  const { game, bizId } = props
  const m = mediaOf(game)
  const mine = outletsOf(game, bizId)
  return (
    <>
      {mine.length > 0 && (
        <>
          <h4>{bizId ? 'Its outlets' : 'Your media'}</h4>
          <ul className="lux-grid">
            {mine.map((o) => (
              <OutletCard key={o.id} {...props} o={o} />
            ))}
          </ul>
        </>
      )}
      <Launch {...props} />
      <h4>For sale this year</h4>
      {game.character.age < 21 ? (
        <p className="muted small">You can buy media companies from 21.</p>
      ) : (
        <ul className="lux-grid">
          {m.listings
            .filter((l) => bizId || !COMPANY_ONLY.includes(l.kind))
            .map((l) => {
              const problem = buyProblem(game, l, bizId)
              return (
                <li key={l.id} className="re-card">
                  <h4>{l.name}</h4>
                  <p className="muted small">{KINDS[l.kind].name}</p>
                  <p className="small">
                    Audience {l.audience} · quality {l.quality}
                  </p>
                  <Btn {...props} action={{ type: 'buy_outlet', listingId: l.id, businessId: bizId }} disabled={!!problem} title={problem ?? undefined} primary>
                    Buy for {compact(l.price)}
                  </Btn>
                </li>
              )
            })}
          {!m.listings.some((l) => bizId || !COMPANY_ONLY.includes(l.kind)) && <p className="muted small">Nothing is for sale right now. Check back next year.</p>}
        </ul>
      )}
    </>
  )
}

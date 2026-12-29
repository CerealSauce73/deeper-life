import { useState } from 'react'
import { nameCtx, nameIdea } from '../game/nameIdeas'
import { DESIGNERS, FEATURES, WORLD_RECORD_M, YARDS, builds, quoteYacht, yachtProblem, type DesignerId, type YachtFeature, type YardId } from '../game/yachtyard'
import { fmtMoney } from '../game/util'
import { compact, type ScreenProps } from './format'
import { Btn, Dice } from './ui'

const YARD_IDS = Object.keys(YARDS) as YardId[]
const DESIGNER_IDS = Object.keys(DESIGNERS) as DesignerId[]
const FEATURE_IDS = Object.keys(FEATURES) as YachtFeature[]

/** Yachts being built for you, and the form to commission a new one. */
export function YachtYard(props: ScreenProps) {
  const { game } = props
  const going = builds(game).filter((b) => b.yearsLeft > 0)
  const [yard, setYard] = useState<YardId>('lurssen')
  const y = YARDS[yard]
  const [raw, setMeters] = useState(100)
  const meters = Math.max(y.minM, Math.min(y.maxM, Math.round(raw)))
  const [designer, setDesigner] = useState<DesignerId>('oino')
  const [features, setFeatures] = useState<YachtFeature[]>(['helipad', 'beach_club', 'pool'])
  const [name, setName] = useState(() => nameIdea('yacht', nameCtx(game)))
  const allowed = (f: YachtFeature) => meters >= FEATURES[f].minM && !(y.sail && ['helipad', 'two_helipads', 'pool'].includes(f)) && (f !== 'two_helipads' || features.includes('helipad'))
  const plan = { name, yard, meters, designer, features: features.filter(allowed) }
  const q = quoteYacht(plan)
  const why = yachtProblem(game, plan)
  return (
    <>
      {going.length > 0 && (
        <div className="sub-section">
          <h5>In the yard</h5>
          <ul className="plain-list small">
            {going.map((b) => (
              <li key={b.id} className="loan-row">
                <span>
                  <strong>{b.name}</strong> · {b.meters} m {YARDS[b.yard].name} · {b.yearsLeft} year{b.yearsLeft === 1 ? '' : 's'} to go · paid {compact(b.paid)} of {compact(b.price)}
                </span>
                <Btn {...props} action={{ type: 'yacht_cancel', id: b.id }} title="The yard keeps what you've paid">
                  Cancel
                </Btn>
              </li>
            ))}
          </ul>
        </div>
      )}
      <details className="sky-planner">
        <summary>
          <strong>Commission a custom yacht</strong> <span className="muted small">· pick a yard, a length, a designer and what goes on board</span>
        </summary>
        <div className="button-wrap">
          <select className="select small" value={yard} onChange={(e) => setYard(e.target.value as YardId)}>
            {YARD_IDS.map((k) => (
              <option key={k} value={k}>
                {YARDS[k].name} ({YARDS[k].minM}-{YARDS[k].maxM} m{YARDS[k].sail ? ', sail' : ''})
              </option>
            ))}
          </select>
          <label className="small">
            Length <input className="input small" type="number" min={y.minM} max={y.maxM} step={1} value={raw} onChange={(e) => setMeters(Number(e.target.value))} style={{ width: 70 }} /> m (
            {Math.round(meters * 3.28)} ft)
          </label>
          <select className="select small" value={designer} onChange={(e) => setDesigner(e.target.value as DesignerId)}>
            {DESIGNER_IDS.map((k) => (
              <option key={k} value={k} title={DESIGNERS[k].blurb}>
                {DESIGNERS[k].name}
                {DESIGNERS[k].cost ? ` (+${Math.round(DESIGNERS[k].cost * 100)}%)` : ''}
              </option>
            ))}
          </select>
          <label className="small">
            Name <input className="input small" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} style={{ width: 150 }} />
          </label>
          <Dice onPick={() => setName(nameIdea('yacht', nameCtx(game)))} />
        </div>
        <p className="muted small">
          {y.blurb} {DESIGNERS[designer].blurb}
        </p>
        <div className="button-wrap">
          {FEATURE_IDS.map((f) => (
            <label key={f} className="small sky-check" title={FEATURES[f].blurb}>
              <input type="checkbox" disabled={!allowed(f)} checked={plan.features.includes(f)} onChange={(e) => setFeatures(e.target.checked ? [...features, f] : features.filter((x) => x !== f))} />{' '}
              {FEATURES[f].name} ({FEATURES[f].cost ? compact(FEATURES[f].cost) : `+${Math.round(FEATURES[f].share * 1000) / 10}%`})
              {meters < FEATURES[f].minM && <span className="muted"> · {FEATURES[f].minM} m+</span>}
            </label>
          ))}
        </div>
        <p className="small">
          <strong>{fmtMoney(q.price)}</strong>, about {q.years} years to build. {fmtMoney(q.deposit)} down, then about {fmtMoney(q.yearly)} a year until delivery. Crew of about{' '}
          {Math.max(6, Math.round(meters * 0.38))}, running costs around {compact(q.price * 0.06 + Math.max(6, Math.round(meters * 0.38)) * 300_000)} a year.
          {meters > WORLD_RECORD_M && <strong> She would be the largest private yacht in the world (Azzam is 180 m).</strong>}
        </p>
        <div className="button-wrap">
          <Btn {...props} action={{ type: 'yacht_commission', ...plan }} disabled={!!why} primary>
            Sign the contract
          </Btn>
          {why && <span className="muted small">{why}</span>}
        </div>
      </details>
    </>
  )
}

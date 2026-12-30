import { execTitle, staffCount } from '../game/business'
import { INDUSTRIES, kpis, leverOf, orgChart, phaseLabel, DRUG_PRICES, drugPatients, drugRevenue, type DrugPrice } from '../game/industry'
import type { Business } from '../game/types'
import { compact, type ScreenProps } from './format'
import { MoonshotView } from './Moonshot'

type Props = ScreenProps & { b: Business; onExecs: () => void }

/** How this kind of company really works: who you manage, how it makes money, the numbers that matter and its one special lever. */
export function IndustryView(props: Props) {
  const { b, game, run, locked, onExecs } = props
  const def = INDUSTRIES[b.type]
  const lever = def.lever
  const value = leverOf(b)
  const stats = kpis(game, b)
  const lead = b.execs.lead
  const m = b.model ?? {}
  return (
    <div className="industry-view">
      <p className="small">
        <strong>How it makes money:</strong> {def.money}
      </p>
      {stats.length > 0 && (
        <div className="biz-stats">
          {stats.map((k) => (
            <div key={k.label} title={k.hint}>
              <span className="muted small">{k.label}</span>
              <strong>{k.value}</strong>
              {k.hint && <span className="muted small">{k.hint}</span>}
            </div>
          ))}
        </div>
      )}
      {!b.lastYear.revenue && <p className="muted small">The numbers fill in after the first year.</p>}
      <MoonshotView {...props} b={b} />

      {lever && value && !b.shop?.brand && (
        <div className="sub-section">
          <h5>{lever.label}</h5>
          <select
            className="select small"
            value={value}
            disabled={!b.ceo || locked}
            onChange={(e) =>
              run({
                type: 'biz_lever',
                businessId: b.id,
                value: e.target.value,
              })
            }
          >
            {Object.entries(lever.options).map(([k, o]) => (
              <option key={k} value={k}>
                {o.label}
              </option>
            ))}
          </select>
          <p className="muted small">{lever.options[value].blurb}</p>
        </div>
      )}

      {b.type === 'pharma' && (
        <div className="sub-section">
          <h5>Drugs on the market</h5>
          {!(m.drugs ?? []).length && <p className="muted small">Nothing approved yet. A drug takes about six years to get through trials.</p>}
          {(m.drugs ?? []).map((d) => (
            <div key={d.name} className="loan-row">
              <span className="small">
                <strong>{d.name}</strong>
                {d.area ? ` (${d.area.toLowerCase()})` : ''} · sells about {compact(drugRevenue(d) * 3_000_000)} a year
                {d.sales < d.peak && d.patent >= 0 ? `, heading for ${compact((drugRevenue(d) / Math.max(0.01, d.sales)) * d.peak * 3_000_000)}` : ''} · {drugPatients(d).toLocaleString('en-US')} patients a year
                {d.helped ? ` (${d.helped.toLocaleString('en-US')} so far)` : ''} ·{' '}
                {d.patent > 0 ? `patent runs ${d.patent} more year${d.patent === 1 ? '' : 's'}` : <span className="negative">off patent, generics are taking over</span>}
              </span>
              {d.patent >= 0 && (
                <select
                  className="select small"
                  value={d.price ?? 'list'}
                  disabled={props.locked || !b.ceo}
                  title={DRUG_PRICES[d.price ?? 'list'].blurb}
                  onChange={(e) => props.run({ type: 'drug_price', businessId: b.id, drug: d.name, price: e.target.value as DrugPrice })}
                >
                  {(Object.keys(DRUG_PRICES) as DrugPrice[]).map((k) => (
                    <option key={k} value={k}>
                      {DRUG_PRICES[k].label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
          {(m.drugs ?? []).length > 0 && (
            <p className="muted small">
              Pricing a drug at cost plus 15% (like Cost Plus Drugs) gets it to far more patients and lifts your public image every year it's on patent, most of all for cancer, rare disease and
              Alzheimer's drugs. It costs most of the profit, rival drug makers hate it, and raising the price back later is a scandal.
            </p>
          )}
          <h5>Pipeline</h5>
          {!(m.pipeline ?? []).length && <p className="muted small">No drugs in trials right now.</p>}
          <p className="small">
            {[4, 3, 2, 1].map((p) => {
              const list = (m.pipeline ?? []).filter((x) => x.phase === p)
              return list.length ? (
                <span key={p}>
                  <strong>{phaseLabel(p)}:</strong> {list.map((x) => x.name).join(', ')}
                  <br />
                </span>
              ) : null
            })}
          </p>
          <p className="muted small">
            Real odds: about half of drugs pass Phase 1, under a third pass Phase 2, and most that are filed get approved. Patents last about ten years on the market. Spend more on research
            (Operations) to start more programs.
          </p>
        </div>
      )}

      <div className="sub-section">
        <h5>Who you manage</h5>
        <div className="org-chart">
          {orgChart(b, staffCount(b)).map((r) => (
            <div key={r.role} className="loan-row">
              <span className="small">{r.role}</span>
              <strong className="small">{r.count.toLocaleString('en-US')}</strong>
            </div>
          ))}
        </div>
      </div>

      <div className="sub-section">
        <h5>The key hire: {def.lead.title}</h5>
        <p className="small">
          {lead ? (
            <>
              {lead.name} has the job
              {lead.grade ? ` (grade ${lead.grade})` : ''}. {def.lead.blurb}
            </>
          ) : (
            <>Nobody yet. {def.lead.blurb}</>
          )}{' '}
          <button className="link-button" onClick={onExecs}>
            {lead ? `See the ${execTitle(b, 'lead')}` : 'Hire one on the Executives tab'}
          </button>
        </p>
      </div>
    </div>
  )
}

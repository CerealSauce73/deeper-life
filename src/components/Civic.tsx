import { useState } from 'react'
import { CASE_NAMES, LAWYERS, caseLine, casesOf, openCases, retainedTier, settleAmount, sueOptions, type LawyerTier } from '../game/courts'
import { BRANCHES, CONTRACT_YEARS, PENSION_YEARS, basePay, enlistProblem, giBill, isVeteran, rankTitle, type Branch } from '../game/military'
import { LAWS, approvalOf, governOf, lawOptions, passChance } from '../game/politics'
import { fmtMoney } from '../game/util'
import { pct } from './format'
import { Politics } from './Public'
import { Lobbying } from './Lobbying'
import { Bar, Btn } from './ui'
import type { PanelProps } from './Panels'

// ---------- Politics ----------

export function PoliticsPanel(props: PanelProps) {
  const { game } = props
  const office = game.politics.office
  const gv = governOf(game)
  const options = lawOptions(game)
  return (
    <div className="panel-grid">
      <div className="info-card span-2">
        <Politics {...props} />
      </div>
      {game.character.age >= 21 && <Lobbying {...props} />}
      {office && (
        <div className="info-card">
          <h4>Governing</h4>
          <div className="stat-head small">
            <span>Approval rating</span>
            <span className="muted">{approvalOf(game)}%</span>
          </div>
          <Bar value={approvalOf(game)} />
          <p className="muted small">Approval decides whether you're re-elected. Disasters, scandals and protests will test you. One bill a year.</p>
          {options.length === 0 && <p className="muted small">Nothing left to pass at your level.</p>}
          <div className="button-wrap">
            {options.map((id) => (
              <Btn key={id} {...props} action={{ type: 'pass_law', law: id }} title={`${LAWS[id].blurb} Chance to pass: ${pct(passChance(game, id))}.`}>
                {LAWS[id].label} ({pct(passChance(game, id))})
              </Btn>
            ))}
          </div>
        </div>
      )}
      <div className="info-card">
        <h4>Laws in force</h4>
        {gv.laws.length === 0 ? (
          <p className="muted small">No special laws on the books.</p>
        ) : (
          <ul className="small plain-list">
            {gv.laws.map((id) => (
              <li key={id}>
                <strong>{LAWS[id].label}.</strong> <span className="muted">{LAWS[id].blurb}</span>
              </li>
            ))}
          </ul>
        )}
        {game.flags.at_war && <p className="small negative">The country is at war.</p>}
      </div>
    </div>
  )
}

// ---------- Legal ----------

export function LegalPanel(props: PanelProps) {
  const { game } = props
  const open = openCases(game)
  const closed = casesOf(game)
    .filter((c) => c.stage === 'closed')
    .slice(-6)
    .reverse()
  const options = sueOptions(game)
  const retained = retainedTier(game)
  return (
    <div className="panel-grid">
      <div className="info-card span-2">
        <h4>Open cases</h4>
        {open.length === 0 && <p className="muted small">No lawsuits right now.</p>}
        {open.map((c) => {
          const tiers = (Object.keys(LAWYERS) as LawyerTier[]).filter((t) => t !== 'contingency' || c.side === 'plaintiff')
          const offer = settleAmount(game, c)
          return (
            <div key={c.id} className="sub-section">
              <p className="small">
                <strong>
                  {c.side === 'plaintiff' ? 'You' : c.other} v. {c.side === 'plaintiff' ? c.other : 'you'}
                </strong>{' '}
                <span className="muted">
                  · {CASE_NAMES[c.kind]} · {fmtMoney(c.claim)}
                  {c.famous ? ' · in the papers' : ''}
                </span>
              </p>
              <p className="muted small">{caseLine(game, c)}</p>
              {c.offer && <p className="small positive">On the table: {c.side === 'defendant' ? `pay ${fmtMoney(c.offer)} to end it` : `they'll pay you ${fmtMoney(c.offer)}`}.</p>}
              <div className="button-wrap">
                <select className="select small" value={c.lawyer} disabled={props.locked} onChange={(e) => props.run({ type: 'case_lawyer', caseId: c.id, tier: e.target.value as LawyerTier })}>
                  {tiers.map((t) => (
                    <option key={t} value={t}>
                      {LAWYERS[t].label}
                      {retained && (t === retained || (t === 'firm' && retained === 'elite')) ? ' (your lawyer, free)' : LAWYERS[t].fee ? ` (${fmtMoney(LAWYERS[t].fee)}/yr)` : ''}
                    </option>
                  ))}
                </select>
                <Btn {...props} action={{ type: 'case_settle', caseId: c.id }} disabled={c.side === 'defendant' && game.money < offer}>
                  {c.side === 'defendant' ? `Settle (pay ${fmtMoney(offer)})` : `Settle (get ${fmtMoney(offer)})`}
                </Btn>
                {c.side === 'plaintiff' && (
                  <Btn {...props} action={{ type: 'case_drop', caseId: c.id }}>
                    Drop it
                  </Btn>
                )}
              </div>
              <p className="muted small">{LAWYERS[c.lawyer].blurb} Cases go to trial after about two years.</p>
            </div>
          )
        })}
      </div>
      <div className="info-card">
        <h4>Sue someone</h4>
        {game.character.age < 18 ? (
          <p className="muted small">You can file lawsuits at 18.</p>
        ) : options.length === 0 ? (
          <p className="muted small">Nobody to sue right now. Unpaid loans, bad neighbors, injuries, unfair firings and tabloid lies all give you a case.</p>
        ) : (
          <div className="button-wrap">
            {options.map((o) => (
              <Btn key={`${o.kind}${o.personId ?? ''}`} {...props} action={{ type: 'sue', kind: o.kind, personId: o.personId }} title={`Asks for ${fmtMoney(o.claim)}. Filing costs $400.`}>
                {o.label}
              </Btn>
            ))}
          </div>
        )}
      </div>
      <div className="info-card">
        <h4>Past cases</h4>
        {closed.length === 0 ? (
          <p className="muted small">None yet.</p>
        ) : (
          <ul className="small plain-list">
            {closed.map((c) => (
              <li key={c.id}>
                <strong>{CASE_NAMES[c.kind]}</strong>{' '}
                <span className="muted">
                  (age {c.opened}): {c.result}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

// ---------- Military ----------

export function MilitaryPanel(props: PanelProps) {
  const { game } = props
  const m = game.military
  const [branch, setBranch] = useState<Branch>('army')
  const officer = game.education.degrees.includes('bachelor')
  const problem = enlistProblem(game, officer)
  if (m?.status === 'active') {
    return (
      <div className="panel-grid">
        <div className="info-card">
          <h4>
            {rankTitle(m)}, {BRANCHES[m.branch].name}
          </h4>
          <p className="small">
            {m.years} year{m.years === 1 ? '' : 's'} served · {m.contract > 0 ? `${m.contract} left on your contract` : 'contract up'} · pay {fmtMoney(basePay(m))}/yr
          </p>
          <div className="stat-head small">
            <span>Standing with your commanders</span>
            <span className="muted">{m.standing}/100</span>
          </div>
          <Bar value={m.standing} />
          <p className="muted small">
            {m.years < PENSION_YEARS ? `${PENSION_YEARS - m.years} more years for a military pension.` : 'You have earned a military pension.'} Health care is free while you serve.
          </p>
          <div className="button-wrap">
            <Btn {...props} action={{ type: 'mil_train' }}>
              Extra training
            </Btn>
            <Btn {...props} action={{ type: 'mil_promotion' }} primary>
              Go before the promotion board
            </Btn>
            <Btn {...props} action={{ type: 'mil_leave' }} danger>
              {m.contract > 0 ? 'Leave early' : 'Leave the service'}
            </Btn>
          </div>
        </div>
        <div className="info-card">
          <h4>Service record</h4>
          <p className="small">
            {m.deployments} deployment{m.deployments === 1 ? '' : 's'}
          </p>
          {m.medals.length ? <p className="small">Medals: {m.medals.join(', ')}</p> : <p className="muted small">No medals yet.</p>}
        </div>
      </div>
    )
  }
  return (
    <div className="panel-grid">
      <div className="info-card">
        <h4>{isVeteran(game) ? 'Veteran' : 'Join the military'}</h4>
        {m && (
          <p className="small">
            You served {m.years} years in the {BRANCHES[m.branch].name}, leaving as a {rankTitle(m)} with a {m.discharge} discharge.
            {m.medals.length ? ` Medals: ${m.medals.join(', ')}.` : ''}
          </p>
        )}
        {giBill(game) && <p className="small positive">The GI Bill pays your tuition and a living stipend if you go to college.</p>}
        {isVeteran(game) && <p className="muted small">The VA covers 60% of your medical bills.</p>}
        {m?.discharge !== 'dishonorable' && (
          <>
            <p className="muted small">
              {officer ? 'With your degree you would join as an officer.' : 'You would enlist at the bottom and work your way up.'} Contracts last {CONTRACT_YEARS} years. Pay, housing and health care
              are covered, and {PENSION_YEARS} years earns a pension.
            </p>
            <div className="button-wrap">
              <select className="select small" value={branch} onChange={(e) => setBranch(e.target.value as Branch)}>
                {(Object.keys(BRANCHES) as Branch[]).map((b) => (
                  <option key={b} value={b}>
                    {BRANCHES[b].name}
                  </option>
                ))}
              </select>
              <Btn {...props} action={{ type: 'enlist', branch, officer }} disabled={!!problem} primary>
                {officer ? 'Join as an officer' : 'Enlist'}
              </Btn>
            </div>
            <p className="muted small">{problem ?? BRANCHES[branch].blurb}</p>
          </>
        )}
      </div>
      {game.education.stage === 'university' && !m && (
        <div className="info-card">
          <h4>ROTC</h4>
          <p className="muted small">The Army pays for college. In return you serve {CONTRACT_YEARS} years as an officer after you graduate.</p>
          {game.flags.rotc ? (
            <p className="small positive">You're in ROTC.</p>
          ) : (
            <Btn {...props} action={{ type: 'rotc' }}>
              Join ROTC
            </Btn>
          )}
        </div>
      )}
    </div>
  )
}

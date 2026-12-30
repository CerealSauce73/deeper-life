import { useState } from 'react'
import { groupLabel, groups, type GroupKind, type GroupRow } from '../game/groups'
import { perkRows } from '../game/perks'
import { Btn } from './ui'
import { BUSINESSES } from '../game/business'
import { CasinoPanel } from './Casino'
import { compact, type ScreenProps } from './format'
import { HoldcoStock } from './HoldcoStock'
import { MOVE_COST, unitsOf } from '../game/holdings'
import { corpAllowed } from '../game/sports'

const SCREEN: Record<GroupKind, string> = {
  golf: 'Courses',
  realty: 'Properties',
  wine: 'Vineyards',
  spirits: 'Distilleries',
  casino: 'Casinos',
  sports: 'Teams',
  media: 'Outlets',
}
const PERK: Record<GroupKind, string> = {
  golf: 'Courses under the company share buying and crews, and private clubs let each other’s members play.',
  realty: 'Its management arm runs your buildings at cost and takes outside clients for fees.',
  wine: 'Vineyards under the company share caves and sell through your venues.',
  spirits: 'Distilleries under the company share warehouses and sell through your venues.',
  casino: 'Hosting people at your casinos makes catching up with your network go further.',
  sports: 'One company for your teams, like Fenway Sports Group or MSG Sports: combined books and it can go public. The NFL bars corporate owners, so NFL teams stay in your own name.',
  media:
    'These are outlets you own in your own name, not a company. They can make you look good, push causes or go after rivals. To run media like a real company (shows, a library, sports rights, team networks, carriage deals, an IPO), start a Media Company and move these outlets into it.',
}

/** Your sports group: which teams sit under it. */
function SportsGroup(props: ScreenProps) {
  const units = unitsOf(props.game, 'sports')
  const nfl = (props.game.sports?.teams ?? []).filter((t) => !corpAllowed(t))
  return (
    <>
      {units.map((u) => (
        <div key={u.id} className="loan-row">
          <span className="small">
            {u.llc} {u.held ? '· under the group' : '· in your own name'}
          </span>
          {u.held ? (
            <Btn {...props} action={{ type: 'hold_out', kind: 'sports', id: u.id }}>
              Take it out
            </Btn>
          ) : (
            <Btn {...props} action={{ type: 'hold_move', kind: 'sports', id: u.id }}>
              Move it under ({compact(MOVE_COST)})
            </Btn>
          )}
        </div>
      ))}
      {!units.length && <p className="muted small">Buy an NBA, MLB, NHL or soccer team on Lifestyle › Sports teams, then move it here.</p>}
      {nfl.length > 0 && <p className="muted small">{nfl.map((t) => t.name).join(', ')}: NFL rules keep {nfl.length === 1 ? 'it' : 'them'} in your own name.</p>}
    </>
  )
}

/** Holding companies, casinos and media, shown with your businesses for one view of everything. */
export function GroupList(props: ScreenProps & { onOpen?: (kind: 'golf' | 'realty' | 'wine' | 'spirits') => void }) {
  const rows = groups(props.game)
  const perks = perkRows(props.game)
  return (
    <>
      {perks.length > 0 && (
        <div className="sub-section">
          <h5>What your companies do for each other</h5>
          {perks.map((p) => (
            <div key={p.type} className="loan-row">
              <span className={`small${p.active && !p.off ? '' : ' muted'}`}>
                {p.active && !p.off ? '✓' : '○'} <strong>{BUSINESSES[p.type].name}:</strong> {p.label}
                {!p.active ? ' (needs more than 50% ownership)' : p.off ? ' (off: you hire outside firms)' : ''}
              </span>
              {p.active && p.optional && (
                <Btn {...props} action={{ type: 'in_house', bizType: p.type, on: p.off }}>
                  {p.off ? 'Use it' : 'Hire outsiders'}
                </Btn>
              )}
            </div>
          ))}
        </div>
      )}
      {rows.length > 0 && (
        <>
          <h3 className="merged-head">Holding companies and other ventures</h3>
          <ul className="biz-list">
            {rows.map((r) => (
              <GroupCard key={r.kind} {...props} r={r} />
            ))}
          </ul>
        </>
      )}
    </>
  )
}

/** Golf, real estate, wine and spirits have their own tabs in this dialog; media is on Lifestyle › Media. Only casinos and sports groups are run from the card. */
const OWN_TAB = (k: GroupKind): k is 'golf' | 'realty' | 'wine' | 'spirits' => k === 'golf' || k === 'realty' || k === 'wine' || k === 'spirits'

function GroupCard(props: ScreenProps & { r: GroupRow; onOpen?: (kind: 'golf' | 'realty' | 'wine' | 'spirits') => void }) {
  const { r, game } = props
  const [tab, setTab] = useState<'overview' | 'screen' | 'financials' | 'stock'>('overview')
  const listing = r.kind !== 'media' ? game.holdings?.[r.kind]?.listing : undefined
  const years = game.groupBooks?.[r.kind] ?? []
  const plural = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? r.unit : r.unit.endsWith('y') ? `${r.unit.slice(0, -1)}ies` : `${r.unit}s`}`
  return (
    <li className="re-card biz-card">
      <div className="card-head">
        <div>
          <h4>{r.name}</h4>
          <p className="muted small">
            {groupLabel(r.kind)} ·{' '}
            {listing
              ? `public company (${listing.ticker}) · you own ${Math.round(listing.ownership * 100)}% · ${r.held} of ${r.count} are subsidiaries`
              : r.kind === 'media' || (r.kind === 'casino' && !game.holdings?.casino)
                ? 'owned by you'
                : r.formed
                  ? `holding company · ${r.held} of ${r.count} under it`
                  : 'no holding company yet'}{' '}
            · {plural(r.count)}
          </p>
        </div>
      </div>
      <nav className="tabs small-tabs biz-tabs">
        {(
          [
            ['overview', 'Overview'],
            ...(r.kind === 'casino' || r.kind === 'sports' ? ([['screen', SCREEN[r.kind]]] as const) : []),
            ['financials', 'Financials'],
            ...(r.kind !== 'media' ? ([['stock', listing ? `Stock (${listing.ticker})` : 'Go public']] as const) : []),
          ] as const
        ).map(([k, label]) => (
          <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </nav>
      {tab === 'overview' && (
        <>
          <div className="biz-stats">
            <div>
              <span className="muted small">Revenue</span>
              <strong>{compact(r.revenue)}</strong>
            </div>
            <div>
              <span className="muted small">{r.kind === 'realty' ? 'Cash flow' : 'Profit'}</span>
              <strong className={r.profit < 0 ? 'negative' : ''}>{compact(r.profit)}</strong>
            </div>
            <div>
              <span className="muted small">{r.kind === 'realty' ? 'Your equity' : 'Value'}</span>
              <strong>{compact(r.value)}</strong>
            </div>
            <div>
              <span className="muted small">{SCREEN[r.kind]}</span>
              <strong>{r.count}</strong>
            </div>
          </div>
          <p className="muted small">Perk: {PERK[r.kind]}</p>
          {r.kind !== 'casino' && r.kind !== 'media' && !r.formed && <p className="muted small">Form the holding company and move each LLC under it on the {SCREEN[r.kind]} tab.</p>}
          {r.kind === 'media' ? (
            <p className="muted small">Your outlets are run from Lifestyle › Media.</p>
          ) : OWN_TAB(r.kind) ? (
            props.onOpen && (
              <button className="link-button" onClick={() => props.onOpen?.(r.kind as 'golf' | 'realty' | 'wine' | 'spirits')}>
                ▸ Manage {SCREEN[r.kind].toLowerCase()}
              </button>
            )
          ) : (
            <button className="link-button" onClick={() => setTab('screen')}>
              ▸ Manage {SCREEN[r.kind].toLowerCase()}
            </button>
          )}
        </>
      )}
      {tab === 'screen' && (
        <div className="group-screen">
          {r.kind === 'casino' && <CasinoPanel {...props} />}
          {r.kind === 'sports' && <SportsGroup {...props} />}
        </div>
      )}
      {tab === 'stock' && r.kind !== 'media' && <HoldcoStock {...props} kind={r.kind} />}
      {tab === 'financials' && (
        <>
          {!years.length && <p className="muted small">Yearly totals start at your next birthday.</p>}
          {years.length > 0 && (
            <table className="metric-table small">
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Revenue</th>
                  <th>{r.kind === 'realty' ? 'Cash flow' : 'Profit'}</th>
                  <th>Margin</th>
                  <th>{r.kind === 'realty' ? 'Equity' : 'Value'}</th>
                </tr>
              </thead>
              <tbody>
                {[...years].reverse().map((y) => (
                  <tr key={y.year}>
                    <td>{y.year}</td>
                    <td>{compact(y.revenue)}</td>
                    <td className={y.profit < 0 ? 'negative' : ''}>{compact(y.profit)}</td>
                    <td>{y.revenue ? `${Math.round((y.profit / y.revenue) * 100)}%` : '-'}</td>
                    <td>{compact(y.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </li>
  )
}

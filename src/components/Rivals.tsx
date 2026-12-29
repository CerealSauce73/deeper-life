import { useState } from 'react'
import { netWorth } from '../game/money'
import { feudLabel, richList, rivalsOf } from '../game/rivals'
import { ordinal } from '../game/sports'
import { closenessOf, companyOf, knownOf } from '../game/world'
import { CompanyView } from './Companies'
import { compact, type ScreenProps } from './format'
import { Bar, Btn } from './ui'

export function RichList(props: ScreenProps) {
  const { game } = props
  const rivals = rivalsOf(game)
  const [open, setOpen] = useState<string | null>(null)
  if (open && companyOf(game, open)) return <CompanyView {...props} companyId={open} onBack={() => setOpen(null)} onOpen={setOpen} />
  if (!rivals.length) return <p className="muted">The rich list appears when you turn 18.</p>
  const list = richList(game, netWorth(game))
  return (
    <>
      <p className="muted small">
        The richest people in the world: founders, owning families and the bosses of the biggest companies. Their fortunes rise and fall with their
        companies, and when a founder or family head dies, an heir takes over. Click a company to meet the people who run it. Make an enemy and they'll
        outbid you for islands and art, poach your executives, mock you on TV and try to take over your public companies. Stay friendly and they'll bring
        you into their deals.
      </p>
      <div className="table-wrap">
        <table className="stock-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Name</th>
              <th>Net worth</th>
              <th>Made it in</th>
              <th>Feelings about you</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((row, i) => {
              const r = rivals.find((x) => x.id === row.id)
              return (
                <tr key={row.id} className={row.you ? 'you-row' : ''}>
                  <td>{i + 1}</td>
                  <td>
                    <strong>{row.name}</strong>
                    {r && (
                      <span className="muted small">
                        {' '}
                        · {r.age}
                        {r.generation > 1 ? ` · ${ordinal(r.generation)}-generation heir` : r.title?.startsWith('Founder') ? ' · self-made founder' : ''}
                        {r.personId && knownOf(game, r.personId) ? ` · you know them (closeness ${closenessOf(game, r.personId)})` : ''}
                      </span>
                    )}
                    {row.title && (
                      <div className="small">
                        {row.companyId && companyOf(game, row.companyId) ? (
                          <button className="link-button" onClick={() => setOpen(row.companyId!)}>
                            {row.title}
                          </button>
                        ) : (
                          row.title
                        )}
                      </div>
                    )}
                  </td>
                  <td>{compact(row.worth)}</td>
                  <td>{row.industry}</td>
                  <td>
                    {r ? (
                      <>
                        <span className="small">{feudLabel(r.feud)}</span>
                        <Bar value={r.feud} kind={r.feud >= 50 ? 'low' : r.feud >= 25 ? 'mid' : 'high'} />
                      </>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td>
                    {r && (
                      <div className="button-wrap">
                        <Btn {...props} action={{ type: 'rival_peace', rivalId: r.id }}>
                          Make nice
                        </Btn>
                        <Btn {...props} action={{ type: 'rival_taunt', rivalId: r.id }}>
                          Taunt
                        </Btn>
                      </div>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}

import { useState } from 'react'
import { Nonprofits } from './Nonprofits'
import { Giving } from './Public'
import { GiftsCard, LeagueCard } from './YouthPrograms'
import type { ScreenProps } from './format'

export type PhilanthropyView = 'gifts' | 'nonprofits' | 'youth'

/** Every kind of giving in one place: gifts and naming gifts, your foundation and pledge, nonprofits you chair, and youth sports. */
export function Philanthropy(props: ScreenProps & { initial?: PhilanthropyView }) {
  const [view, setView] = useState<PhilanthropyView>(props.initial ?? 'gifts')
  return (
    <>
      <nav className="tabs sub-tabs">
        {(
          [
            ['gifts', 'Gifts, naming & foundation'],
            ['nonprofits', 'Nonprofits & research'],
            ['youth', 'Youth sports giving'],
          ] as [PhilanthropyView, string][]
        ).map(([id, label]) => (
          <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}>
            {label}
          </button>
        ))}
      </nav>
      {view === 'gifts' && <Giving {...props} />}
      {view === 'nonprofits' && <Nonprofits {...props} />}
      {view === 'youth' && (
        <div className="panel-grid">
          <p className="muted small span-2">The free community league and gifts to school and college programs. Your clubs, academies and events are on Fame › Youth sports.</p>
          <LeagueCard {...props} />
          <GiftsCard {...props} />
        </div>
      )}
    </>
  )
}

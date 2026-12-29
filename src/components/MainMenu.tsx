import { useState } from 'react'
import { listSlots, loadSlot } from '../game/save'
import type { GameState } from '../game/types'
import { ImportLife } from './Transfer'

interface Props {
  hasAutosave: boolean
  onContinue: () => void
  onNew: () => void
  onLoad: (s: GameState) => void
}

export function MainMenu({ hasAutosave, onContinue, onNew, onLoad }: Props) {
  const [showSlots, setShowSlots] = useState(false)
  const slots = listSlots()

  return (
    <div className="center-screen">
      <div className="panel menu">
        <h1 className="logo">Deeper Life</h1>
        <p className="muted">Every choice echoes.</p>
        <div className="menu-buttons">
          {hasAutosave && (
            <button className="btn primary" onClick={onContinue}>
              Continue
            </button>
          )}
          <button className={hasAutosave ? 'btn' : 'btn primary'} onClick={onNew}>
            New Life
          </button>
          <button className="btn" onClick={() => setShowSlots((v) => !v)}>
            Load Game
          </button>
          <ImportLife onLoad={onLoad} />
        </div>
        {showSlots && (
          <ul className="slot-list">
            {slots.map((s, i) => (
              <li key={i}>
                {s ? (
                  <button
                    className="btn slot"
                    onClick={() => {
                      const state = loadSlot(i)
                      if (state) onLoad(state)
                    }}
                  >
                    <strong>Slot {i + 1}:</strong> {s.name}, age {s.age}
                    {s.dead ? ' (deceased)' : ''}
                  </button>
                ) : (
                  <span className="muted">Slot {i + 1}: empty</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

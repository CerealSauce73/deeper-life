import { useState } from 'react'
import { usedThisYear, type Action } from '../game/engine'
import type { ScreenProps } from './format'

/** A small action button that shows a tick once its yearly action is used. */
export function Btn({
  game,
  locked,
  run,
  action,
  children,
  disabled,
  title,
  primary,
  danger,
}: ScreenProps & { action: Action; children: React.ReactNode; disabled?: boolean; title?: string; primary?: boolean; danger?: boolean }) {
  const used = usedThisYear(game, action)
  return (
    <button className={`btn small${primary ? ' primary' : ''}${danger ? ' danger' : ''}`} disabled={locked || used || disabled} title={title} onClick={() => run(action)}>
      {children}
      {used && <span className="tick"> ✓</span>}
    </button>
  )
}

export function Bar({ value, kind }: { value: number; kind?: string }) {
  const level = kind ?? (value >= 60 ? 'high' : value >= 30 ? 'mid' : 'low')
  return (
    <div className="bar thin">
      <div className={`bar-fill ${level}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

export function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <svg className="spark" />
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 60},${18 - ((v - lo) / (hi - lo || 1)) * 16}`).join(' ')
  const up = values[values.length - 1] >= values[0]
  return (
    <svg className="spark" viewBox="0 0 60 20" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={up ? 'var(--good)' : 'var(--bad)'} strokeWidth="1.5" />
    </svg>
  )
}

/** The 🎲 next to a name box: fills in a random name idea. */
export function Dice({ onPick, title = 'Random name' }: { onPick: () => void; title?: string }) {
  return (
    <button type="button" className="btn small" title={title} onClick={onPick}>
      🎲
    </button>
  )
}

/** A button for something you can't undo: the first click asks, the second does it. */
export function ConfirmBtn(props: ScreenProps & { action: Action; children: React.ReactNode; confirm: string; disabled?: boolean; title?: string }) {
  const [asking, setAsking] = useState(false)
  if (!asking)
    return (
      <button className="btn small danger" disabled={props.locked || props.disabled} title={props.title} onClick={() => setAsking(true)}>
        {props.children}
      </button>
    )
  return (
    <>
      <button
        className="btn small danger"
        disabled={props.locked}
        onClick={() => {
          setAsking(false)
          props.run(props.action)
        }}
      >
        {props.confirm}
      </button>
      <button className="btn small" onClick={() => setAsking(false)}>
        Cancel
      </button>
    </>
  )
}

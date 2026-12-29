import { useState } from 'react'
import { nameCtx, nameIdea, type NameKind } from '../game/nameIdeas'
import { renameProblem, type RenameKind } from '../game/rename'
import type { ScreenProps } from './format'
import { Btn, Dice } from './ui'

/** A small ✎ link that opens a name box (with 🎲 ideas) to rename something you own. */
export function Rename(props: ScreenProps & { kind: RenameKind; id: string; current: string; idea?: NameKind; extra?: string }) {
  const { game, kind, id, current, idea, extra } = props
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(current)
  const why = renameProblem(game, kind, id, name)
  if (!open)
    return (
      <button className="link-button small" title="Rename" onClick={() => (setName(current), setOpen(true))}>
        ✎ Rename
      </button>
    )
  return (
    <span className="button-wrap" style={{ display: 'inline-flex' }}>
      <input className="input small" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} style={{ width: '16em' }} />
      {idea && <Dice onPick={() => setName(nameIdea(idea, nameCtx(game, extra), Math.random, 40))} />}
      <Btn {...props} action={{ type: 'rename', kind, id, name }} disabled={!!why} title={why ?? undefined}>
        Save
      </Btn>
      <button className="link-button small" onClick={() => setOpen(false)}>
        Cancel
      </button>
    </span>
  )
}

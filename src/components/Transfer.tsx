import { useRef, useState } from 'react'
import { exportLife, exportName, importLife } from '../game/save'
import type { GameState } from '../game/types'

/** Saves this life as a file you can move to another device (AirDrop, Files, email, a cloud drive). */
export function ExportLife({ game }: { game: GameState }) {
  const [note, setNote] = useState('')
  const go = async () => {
    setNote('Packing…')
    try {
      const blob = await exportLife(game)
      const name = exportName(game)
      const file = new File([blob], name, { type: 'application/octet-stream' })
      // Phones: the share sheet (Save to Files, AirDrop, Messages). Computers: a normal download.
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }
      if (nav.canShare?.({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
        await navigator.share({ files: [file], title: 'Deeper Life save' })
      } else {
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = name
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
      }
      setNote(`Saved as ${name} (${(blob.size / 1e6).toFixed(1)} MB). Open it with "Import a save file" on the other device.`)
    } catch (e) {
      setNote((e as Error)?.name === 'AbortError' ? '' : "Couldn't export that life. Try again.")
    }
  }
  return (
    <div>
      <button className="btn small" onClick={() => void go()}>
        ⇪ Export this life to a file
      </button>
      {note && <p className="muted small">{note}</p>}
    </div>
  )
}

/** Opens a life exported from another device. */
export function ImportLife({ onLoad }: { onLoad: (s: GameState) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [note, setNote] = useState('')
  return (
    <>
      <button className="btn" onClick={() => ref.current?.click()}>
        Import a save file
      </button>
      <input
        ref={ref}
        type="file"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          setNote('Opening…')
          const s = await importLife(f)
          if (s) onLoad(s)
          else setNote("That file isn't a Deeper Life save.")
        }}
      />
      {note && <p className="muted small">{note}</p>}
    </>
  )
}

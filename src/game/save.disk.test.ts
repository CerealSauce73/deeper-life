import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { newGame } from './engine'

describe('saving to disk', () => {
  it('keeps saving after a flush with nothing waiting, and overlapping saves all land', async () => {
    const m = await import('./save')
    await m.initSaves()
    // The old bug: a flush with nothing to write left the save queue stuck for good.
    await m.savesSettled()
    const s = newGame({ seed: 7, firstName: 'Steve' })
    for (let age = 42; age <= 46; age++) {
      s.character.age = age
      m.autosave({ ...s, character: { ...s.character } })
      m.saveToSlot(0, { ...s, character: { ...s.character } })
      if (age === 44) await m.savesSettled()
    }
    await m.savesSettled()
    await new Promise((ok) => setTimeout(ok, 400))
    await m.savesSettled()
    // A fresh start reads only what reached the disk.
    vi.resetModules()
    const again = await import('./save')
    await again.initSaves()
    expect(again.loadAutosave()!.character.age).toBe(46)
    expect(again.loadSlot(0)!.character.age).toBe(46)
  }, 60_000)
})

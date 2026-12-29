import { beforeEach, describe, expect, it } from 'vitest'
import { newGame } from './engine'
import { autosave, deleteSlot, listSlots, loadAutosave, loadSlot, saveToSlot } from './save'

/** A tiny localStorage with a size limit, like a browser's. */
function fakeStorage(limit: number) {
  const data = new Map<string, string>()
  const used = () => [...data.values()].reduce((a, v) => a + v.length, 0)
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (used() - (data.get(k)?.length ?? 0) + v.length > limit) throw new Error('QuotaExceededError')
      data.set(k, v)
    },
    removeItem: (k: string) => void data.delete(k),
  }
}

describe('saving', () => {
  beforeEach(() => {
    ;(globalThis as { localStorage?: unknown }).localStorage = fakeStorage(400_000)
  })

  it('drops Age Down history before it gives up on a save that is too big', () => {
    const s = newGame({ seed: 3 })
    const snap = { ...s, logLength: 0 } as never
    s.past = Array.from({ length: 10 }, () => snap)
    expect(autosave(s)).toBe(true)
    const back = loadAutosave()!
    expect(back.character.firstName).toBe(s.character.firstName)
    expect(back.past.length).toBeLessThan(10)
  })

  it('keeps each slot on its own and lists them from a small index', () => {
    const a = newGame({ seed: 4, firstName: 'Ann' })
    const b = newGame({ seed: 5, firstName: 'Ben' })
    expect(saveToSlot(0, a)).toBe(true)
    expect(saveToSlot(2, b)).toBe(true)
    expect(listSlots().map((x) => x?.name.split(' ')[0] ?? null)).toEqual(['Ann', null, 'Ben'])
    expect(loadSlot(2)!.character.firstName).toBe('Ben')
    deleteSlot(0)
    expect(listSlots()[0]).toBeNull()
  })

  it('moves slots from the old single-key format', () => {
    const a = newGame({ seed: 6, firstName: 'Cleo' })
    localStorage.setItem('deeperlife.slots', JSON.stringify([null, { savedAt: 'x', state: a }]))
    expect(listSlots()[1]?.name.startsWith('Cleo')).toBe(true)
    expect(loadSlot(1)!.character.firstName).toBe('Cleo')
    expect(localStorage.getItem('deeperlife.slots')).toBeNull()
  })

  it('still reads an autosave in the old format', () => {
    const a = newGame({ seed: 7, firstName: 'Dora' })
    localStorage.setItem('deeperlife.autosave', JSON.stringify(a))
    expect(loadAutosave()!.character.firstName).toBe('Dora')
  })
})

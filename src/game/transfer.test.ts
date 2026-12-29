import { describe, expect, it } from 'vitest'
import { newGame } from './engine'
import { exportLife, exportName, importLife } from './save'

describe('moving a life between devices', () => {
  it('exports a life to a file and imports it back', async () => {
    const s = newGame({ seed: 5, firstName: 'Max', gender: 'male' })
    const blob = await exportLife(s)
    expect(blob.size).toBeGreaterThan(100)
    const back = await importLife(blob)
    expect(back?.character.firstName).toBe('Max')
    expect(back?.character.age).toBe(s.character.age)
    expect(exportName(s)).toMatch(/^deeper-life-Max-.*\.dlsave$/)
    expect(await importLife(new Blob(['not a save']))).toBeNull()
  })
})

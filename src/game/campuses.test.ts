import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { hallState, landQuote, MW_PER_ACRE, powerFiled, spareAcres } from './campuses'
import { liveMw } from './gpu'
import { balanceSheet } from './accounting'
import type { GameState } from './types'

const quiet = (s: GameState): GameState => {
  const n = ageUp({ ...s, pending: [] })
  return { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
}
const setup = () => {
  let s = newGame({ seed: 4, firstName: 'Kai', gender: 'male' })
  s.character.age = 35
  s.money = 1e10
  s.education.degrees = ['high_school', 'bachelor']
  s.education.major = 'computer_science'
  s = act(s, { type: 'start_business', bizType: 'cloud', structure: 'llc', name: 'Kai Cloud' })
  s.businesses[0].cash = 1e10
  return s
}

describe('Cloud campuses', () => {
  it('land first, then power, then halls; halls wait for the power queue', () => {
    let s = setup()
    const id = s.businesses[0].id
    const cash0 = s.businesses[0].cash
    s = act(s, { type: 'camp_land', id, market: 'abilene', acres: 400, name: 'Mesa Ridge' })
    const c0 = s.businesses[0].campuses![0]
    expect(c0.name).toBe('Mesa Ridge')
    expect(s.businesses[0].cash).toBe(cash0 - landQuote('abilene', 400))
    // No power yet: no hall.
    const before = s.businesses[0].campuses![0].halls.length
    s = act(s, { type: 'camp_hall', id, campus: c0.id, kind: 'gpu', mw: 50 })
    expect(s.businesses[0].campuses![0].halls.length).toBe(before)
    // More power than the land holds is refused.
    s = act(s, { type: 'camp_power', id, campus: c0.id, kind: 'grid', mw: Math.ceil(400 * MW_PER_ACRE) + 50 })
    expect(powerFiled(s.businesses[0].campuses![0])).toBe(0)
    s = act(s, { type: 'camp_power', id, campus: c0.id, kind: 'grid', mw: 200 })
    s = act(s, { type: 'camp_hall', id, campus: c0.id, kind: 'gpu', mw: 100 })
    s = act(s, { type: 'camp_hall', id, campus: c0.id, kind: 'cloud', mw: 50 })
    const c = s.businesses[0].campuses![0]
    expect(c.halls.length).toBe(2)
    expect(spareAcres(c)).toBe(400 - Math.ceil(150 / MW_PER_ACRE))
    // The GPU halls run as a site on the GPU side.
    expect(s.businesses[0].gpu!.sites.some((x) => x.campus === c.id)).toBe(true)
    expect(hallState(c, c.halls[0], s.character.age).state).toBe('building')
    s = quiet(s)
    s = quiet(s)
    s = quiet(s)
    const b = s.businesses.find((x) => x.id === id)!
    expect(liveMw(s, b.gpu!)).toBeGreaterThanOrEqual(100)
    expect(b.campuses![0].halls.find((h) => h.kind === 'cloud')!.counted).toBe(true)
    // Land sits on the balance sheet, not depreciated.
    const y = b.books[b.books.length - 1]
    expect(y.land).toBeGreaterThan(0)
    expect(balanceSheet(y).some((l) => l.key === 'land' && l.value > 0)).toBe(true)
  })

  it('a market without nuclear or gas refuses them, and spare land can be sold', () => {
    let s = setup()
    const id = s.businesses[0].id
    s = act(s, { type: 'camp_land', id, market: 'dublin', acres: 50 })
    const c = s.businesses[0].campuses![0]
    s = act(s, { type: 'camp_power', id, campus: c.id, kind: 'gas', mw: 20 })
    expect(powerFiled(s.businesses[0].campuses![0])).toBe(0)
    s = act(s, { type: 'camp_power', id, campus: c.id, kind: 'grid', mw: 20 })
    expect(s.businesses[0].campuses![0].power[0].ready).toBe(s.character.age + 8)
    const cash = s.businesses[0].cash
    s = act(s, { type: 'camp_sell', id, campus: c.id, acres: 50 })
    expect(s.businesses[0].campuses!.length).toBe(0)
    expect(s.businesses[0].cash).toBeGreaterThan(cash)
  })

  it('older GPU campuses move onto campuses', () => {
    let s = setup()
    const id = s.businesses[0].id
    s = act(s, { type: 'gpu_site', id, kind: 'build', mw: 250, power: 'nuclear' })
    s = quiet(s)
    const b = s.businesses.find((x) => x.id === id)!
    expect(b.campuses!.length).toBe(1)
    expect(b.campuses![0].market).toBe('pennsylvania')
    expect(b.gpu!.sites[0].campus).toBe(b.campuses![0].id)
  })
})

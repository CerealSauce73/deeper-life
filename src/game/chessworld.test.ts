import { describe, expect, it } from 'vitest'
import { Rng } from './rng'
import { chessListYear, chessYearOf, fedTable, listRows, newChessList, viewRows } from './chessworld'
import { ratingsOf } from './chess'

describe('chess world', () => {
  it('a FIDE-style list: real top players, women, kids by age, history kept', () => {
    const rng = new Rng(7)
    let list = newChessList(2026, rng)
    const rows = listRows(list)
    expect(rows.length).toBeGreaterThan(1500)
    const open = viewRows(rows, 'open')
    expect(open[0].name).toBe('Magnus Carlsen')
    expect(open[99].classical).toBeGreaterThan(2620)
    expect(open[99].classical).toBeLessThan(2700)
    expect(viewRows(rows, 'women')[0].name).toBe('Hou Yifan')
    const tens = viewRows(rows, 'age10')
    expect(tens[0].classical).toBeGreaterThan(2050)
    expect(tens[0].classical).toBeLessThan(2400)
    for (let y = 2027; y <= 2046; y++) list = chessListYear(list, y, rng)
    const later = viewRows(listRows(list), 'open')
    expect(later.length).toBeGreaterThan(800)
    expect(later[0].classical).toBeGreaterThan(2720)
    expect(later[0].classical).toBeLessThan(2950)
    expect(list.hist.length).toBe(21)
    expect(fedTable(listRows(list))[0].avg).toBeGreaterThan(2600)
  })

  it('your rating moves game by game toward how well you really play', () => {
    const rng = new Rng(3)
    let me = chessYearOf(rng, undefined, ratingsOf(60), 12, 2026, 'USA', 5)
    expect(me.log.length).toBe(5)
    for (let i = 0; i < 6; i++) me = chessYearOf(rng, me, ratingsOf(60), 13 + i, 2027 + i, 'USA', 5)
    expect(Math.abs(me.c - ratingsOf(60).classical)).toBeLessThan(150)
    expect(me.hist.length).toBe(7)
  })
})

import { ageUp, newGame } from './engine'
import { encodeShared } from './sharedjson'
describe('chess world in a life', () => {
  it('the list runs every year, world events happen, saves stay small', () => {
    let s = newGame({ seed: 9, firstName: 'Ann', gender: 'female' })
    s.character.age = 30
    s.character.birthYear = 1996
    for (let i = 0; i < 6; i++) {
      const n = ageUp({ ...s, pending: [] })
      s = { ...n, pending: [], dead: false, character: { ...n.character, alive: true }, stats: { ...n.stats, health: 90 } }
    }
    const w = s.sportsWorld!
    expect(w.chessList!.hist.length).toBe(6)
    expect(w.results.chess!.some((r) => r.event === 'US Championship')).toBe(true)
    expect(w.history['chess:World Youth Championship (Under 12)']?.length).toBe(6)
    expect(w.tours.chess[0].name).toBeTruthy()
    const plain = JSON.stringify({ state: s }).length
    const shared = JSON.stringify(encodeShared({ state: s })).length
    // The list is stored once, not once per Age Down year.
    expect(plain - shared).toBeGreaterThan(500_000)
  })
})

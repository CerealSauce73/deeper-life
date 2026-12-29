import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { EVENTS_BY_ID } from './events'
import { protection } from './luxury'
import { Rng } from './rng'
import { newCircle } from './society'
import type { GameState } from './types'
import { councilOf, turn, vampireOf, vampireTick } from './vampire'

function adult(tweak: (s: GameState) => void = () => {}, seed = 21): GameState {
  const s = newGame({ seed, firstName: 'Vlad', gender: 'male' })
  s.character.age = 30
  s.log = []
  s.money = 100_000_000
  s.stats = { health: 90, happiness: 70, smarts: 70, looks: 60 }
  tweak(s)
  return s
}
const next = (s: GameState) => {
  const n = ageUp({ ...s, pending: [], scheduled: [] })
  return { ...n, pending: [], scheduled: [] }
}
const fresh = (s: GameState) => ({ ...s, actionsThisYear: [] })

describe('vampires', () => {
  it('never age or die of old age', () => {
    let s = adult((x) => turn(x, 'a stranger'))
    s.money = 1e12
    for (let i = 0; i < 150; i++) {
      s = act(fresh(s), { type: 'vampire_feed', how: 'bank' })
      s = next(s)
      expect(s.dead, `age ${s.character.age}`).toBe(false)
    }
    expect(s.character.age).toBe(180)
    expect(s.stats.health).toBeGreaterThanOrEqual(90)
  })

  it('go hungry without feeding and lose control past 100', () => {
    const s = adult((x) => turn(x, 'a stranger'))
    s.vampire!.hunger = 80
    vampireTick(s)
    expect(vampireOf(s)!.hunger).toBe(40)
    expect(vampireOf(s)!.exposure).toBeGreaterThanOrEqual(25)
    expect(s.log[s.log.length - 1].text).toContain('hunger')
  })

  it('hunting raises power and exposure; exposure brings hunters', () => {
    let s = adult((x) => turn(x, 'a stranger'))
    s = act(s, { type: 'vampire_feed', how: 'hunt' })
    expect(vampireOf(s)!.power).toBeGreaterThan(10)
    s.vampire!.exposure = 70
    vampireTick(s)
    expect(s.scheduled.some((x) => x.eventId === 'vampire_hunters')).toBe(true)
  })

  it('powers unlock with age: thrall, strength protection, compel', () => {
    let s = adult((x) => turn(x, 'a stranger', 70))
    expect(protection(s)).toBeGreaterThan(0.3)
    s = act(s, { type: 'take_thrall' })
    expect(vampireOf(s)!.thrall).toBeTruthy()
    const cash = s.money
    s = act(s, { type: 'compel', target: 'banker' })
    expect(s.money).toBeGreaterThan(cash)
    const weak = adult((x) => turn(x, 'a stranger'))
    expect(act(weak, { type: 'take_thrall' })).toBe(weak)
  })

  it('fakes a death and comes back as the heir with a new name', () => {
    let s = adult((x) => turn(x, 'a stranger'))
    expect(act(s, { type: 'reinvent', name: 'Adrian' })).toBe(s)
    s.character.age = 60
    s.vampire!.exposure = 70
    s = act(s, { type: 'reinvent', name: 'Adrian' })
    expect(s.character.firstName).toBe('Adrian')
    expect(vampireOf(s)!.exposure).toBe(0)
    expect(vampireOf(s)!.identities).toBe(2)
    expect(s.dead).toBe(false)
  })

  it('the Council of Night seats old vampires, with Circle vampires among its elders', () => {
    const s = adult((x) => turn(x, 'a stranger', 40))
    s.circle = { ...newCircle(s, new Rng(2)), status: 'member', rank: 3, standing: 50, since: 20 }
    s.character.age += 25
    vampireTick(s)
    const c = councilOf(s)!
    expect(c).toBeTruthy()
    expect(c.elders.some((e) => e.circle)).toBe(true)
    expect(c.elders.filter((e) => e.rank === 3)).toHaveLength(1)
    let g: GameState = s
    g.vampire!.council!.influence = 100
    g = act(g, { type: 'council_seat' })
    expect(councilOf(g)!.rank).toBe(1)
    g = act(g, { type: 'council_territory' })
    expect(councilOf(g)!.territories).toHaveLength(1)
    expect(vampireTick(g)).toBeGreaterThan(0)
    const e = councilOf(g)!.elders.find((x) => x.rank < 3)!
    g = act(g, { type: 'council_ally', elderId: e.id })
    expect(councilOf(g)!.elders.find((x) => x.id === e.id)!.ally).toBe(true)
  })

  it('a won challenge takes the seat; only an Elder may challenge the Prince', () => {
    const s = adult((x) => turn(x, 'a stranger', 100))
    s.character.age += 25
    vampireTick(s)
    s.vampire!.council!.rank = 1
    const p = councilOf(s)!.elders.find((x) => x.rank === 3)!
    expect(act(s, { type: 'council_challenge', elderId: p.id })).toBe(s)
    s.vampire!.council!.rank = 2
    let won = false
    for (let i = 0; i < 10 && !won; i++) {
      const t = act(fresh(structuredClone(s)), { type: 'council_challenge', elderId: p.id })
      t.rngState = s.rngState + i
      won = councilOf(t)!.rank === 3
      s.rngState += 7
    }
    expect(won).toBe(true)
  })

  it('hunters can win hoards, or be turned', () => {
    let s = adult((x) => (x.hunter = { since: 25, kills: 0 }))
    let rich = 0
    let turned = false
    for (let i = 0; i < 40; i++) {
      const before = s.money
      const t = act(fresh(s), { type: 'hunt_vampire' })
      if (t.money > before) rich++
      if (t.vampire) turned = true
      s = { ...s, rngState: t.rngState }
    }
    expect(rich).toBeGreaterThan(0)
    expect(turned).toBe(true)
  })

  it('every vampire event can run', () => {
    const s = adult((x) => turn(x, 'a stranger', 50))
    s.character.age += 25
    vampireTick(s)
    s.vampire!.council!.rank = 1
    s.flags.vampire_offer = 'Isolde Thorne'
    const human = adult()
    for (const [id, st] of [
      ['vampire_party', human],
      ['vampire_turning', human],
      ['council_vote', s],
      ['council_judgment', s],
    ] as [string, GameState][]) {
      const e = EVENTS_BY_ID[id]
      if (e.when) expect(e.when(st), id).toBe(true)
      e.text(st)
      for (const c of e.choices!) c.resolve(st, new Rng(4)).apply?.(structuredClone(st))
    }
    for (let i = 0; i < 4; i++) EVENTS_BY_ID.vampire_hunters.resolve!(s, new Rng(i))
  })
})

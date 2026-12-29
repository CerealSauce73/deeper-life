import { describe, expect, it } from 'vitest'
import { act, ageUp, continueAs, newGame } from './engine'
import { EVENTS_BY_ID } from './events'
import { mediaFame, mediaOf, mediaPull, refreshMedia, type OutletListing } from './media'
import { netWorth } from './money'
import { winChance } from './politics'
import { Rng } from './rng'
import { rivalsOf, rivalsTick } from './rivals'
import type { GameState } from './types'
import { createPerson } from './util'

function mogul(tweak: (s: GameState) => void = () => {}, seed = 6): GameState {
  const s = newGame({ seed, firstName: 'Rupert', gender: 'male' })
  s.character.age = 45
  s.log = []
  s.money = 20_000_000_000
  s.stats = { health: 90, happiness: 70, smarts: 70, looks: 60 }
  tweak(s)
  return s
}
const quiet = (s: GameState) => {
  const next = ageUp({ ...s, pending: [] })
  return { ...next, pending: [], dead: false, character: { ...next.character, alive: true } }
}
function listing(s: GameState, l: Partial<OutletListing> = {}) {
  s.media = { outlets: [], followers: 0, growth: 0, listings: [{ id: 'm1', name: 'Atlas Herald', kind: 'newspaper', price: 300_000_000, audience: 60, quality: 60, ...l }] }
}

describe('media empire', () => {
  it('lists outlets for sale from 21', () => {
    const s = mogul()
    refreshMedia(s, new Rng(3))
    expect(mediaOf(s).listings).toHaveLength(4)
  })

  it('leaves TV networks to companies', () => {
    const s = mogul((x) => listing(x, { kind: 'tv', price: 2_000_000_000 }))
    expect(act(s, { type: 'buy_outlet', listingId: 'm1' })).toBe(s)
  })

  it('buys a newspaper that earns and counts in net worth and fame', () => {
    let s = mogul((x) => listing(x))
    const worth = netWorth(s)
    s = act(s, { type: 'buy_outlet', listingId: 'm1' })
    expect(mediaOf(s).outlets).toHaveLength(1)
    expect(netWorth(s)).toBe(worth)
    expect(mediaFame(s)).toBeGreaterThanOrEqual(5)
    s = quiet(s)
    expect(mediaOf(s).outlets[0].lastYear.profit).toBeGreaterThan(0)
  })

  it('a friendly newsroom polishes your image and helps in elections', () => {
    let s = mogul((x) => listing(x))
    s = act(s, { type: 'buy_outlet', listingId: 'm1' })
    const before = winChance(s, 'mayor', 1_000_000)
    s = act(s, { type: 'outlet_slant', outletId: mediaOf(s).outlets[0].id, slant: 'friendly' })
    expect(mediaPull(s)).toBeGreaterThan(0)
    expect(winChance(s, 'mayor', 1_000_000)).toBeGreaterThan(before)
    s.renown.image = 50
    s = quiet(s)
    expect(s.renown.image).toBeGreaterThan(50)
  })

  it('an attack line hurts a rival and feeds the feud', () => {
    let s = mogul((x) => listing(x))
    rivalsTick(s)
    s = act(s, { type: 'buy_outlet', listingId: 'm1' })
    const r = rivalsOf(s)[0]
    s = act(s, { type: 'outlet_slant', outletId: mediaOf(s).outlets[0].id, slant: 'attack', target: r.id })
    expect(mediaOf(s).outlets[0].target).toBe(r.id)
    s = quiet(s)
    expect(rivalsOf(s).find((x) => x.id === r.id)!.feud).toBeGreaterThan(r.feud)
    expect(act(s, { type: 'outlet_slant', outletId: mediaOf(s).outlets[0].id, slant: 'attack', target: 'nobody' })).toBe(s)
  })

  it('grows a social following that pays brand deals, and fades if you go quiet', () => {
    let s = mogul((x) => (x.renown.fame = 60))
    s = act(s, { type: 'social_post', style: 'business' })
    const f = mediaOf(s).followers
    expect(f).toBeGreaterThan(50_000)
    expect(act(s, { type: 'social_post', style: 'business' })).toBe(s)
    s = quiet(s)
    expect(mediaOf(s).followers).toBeLessThan(f * 1.1)
    expect(s.lastYear.income).toBeGreaterThan(0)
  })

  it('launches a podcast, and outlets pass to the main heir', () => {
    let s = mogul()
    s = act(s, { type: 'launch_outlet', kind: 'podcast', name: '' })
    expect(mediaOf(s).outlets[0].name).toContain('Show')
    expect(act(s, { type: 'launch_outlet', kind: 'tv', name: 'Nope' })).toBe(s)
    createPerson(s, new Rng(1), 'child', { age: 22, lastName: s.character.lastName })
    const kid = s.family.find((r) => r.relation === 'child')!
    const next = continueAs({ ...s, dead: true, causeOfDeath: 'old age' }, kid.id)
    expect(mediaOf(next).outlets).toHaveLength(1)
  })

  it('every media event can run', () => {
    let s = mogul((x) => listing(x))
    rivalsTick(s)
    s = act(s, { type: 'buy_outlet', listingId: 'm1' })
    s = act(s, { type: 'outlet_slant', outletId: mediaOf(s).outlets[0].id, slant: 'attack', target: rivalsOf(s)[0].id })
    s.media!.followers = 200_000
    for (const id of ['hacking_scandal', 'defamation_suit', 'viral_moment', 'candidate_courts_you']) {
      const e = EVENTS_BY_ID[id]
      expect(e.when!(s), id).toBe(true)
      e.text(s)
      for (const c of e.choices!) c.resolve(s, new Rng(2)).apply?.(structuredClone(s))
    }
  })
})

describe('media company', () => {
  function withCompany(): GameState {
    let s = mogul((x) => {
      listing(x, { name: 'Atlas Network', kind: 'tv', price: 2_000_000_000 })
      x.education.degrees = ['high_school', 'bachelor']
    })
    s = act(s, { type: 'start_business', bizType: 'media_company', structure: 'llc', name: 'Atlas Media' })
    s.businesses[0].cash = 3_000_000_000
    return s
  }

  it('buys outlets with company cash and runs them through its books', () => {
    let s = withCompany()
    const money = s.money
    s = act(s, { type: 'buy_outlet', listingId: 'm1', businessId: s.businesses[0].id })
    const b = s.businesses[0]
    expect(s.money).toBe(money)
    expect(b.outlets).toHaveLength(1)
    expect(b.cash).toBe(1_000_000_000)
    expect(mediaOf(s).outlets).toHaveLength(0)
    s = quiet(s)
    const c = s.businesses[0]
    expect(c.lastYear.revenue).toBeGreaterThan(100_000_000)
    expect(c.value).toBeGreaterThan(1_500_000_000)
    expect(c.books[c.books.length - 1].outlets).toBeGreaterThan(0)
    expect(mediaFame(s)).toBeGreaterThan(10)
  })

  it('takes in outlets you own as capital, and only steers them while you control it', () => {
    let s = withCompany()
    mediaOf(s).listings[0].kind = 'newspaper'
    s = act(s, { type: 'buy_outlet', listingId: 'm1' })
    const id = mediaOf(s).outlets[0].id
    const bid = s.businesses[0].id
    s = act(s, { type: 'move_outlet', outletId: id, businessId: bid })
    expect(mediaOf(s).outlets).toHaveLength(0)
    expect(s.businesses[0].outlets![0].id).toBe(id)
    s = act(s, { type: 'outlet_slant', outletId: id, slant: 'friendly' })
    expect(s.businesses[0].outlets![0].slant).toBe('friendly')
    s.businesses[0].ownership = 0.4
    s = quiet(s)
    expect(s.businesses[0].outlets![0].slant).toBe('straight')
  })
})

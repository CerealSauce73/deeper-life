import { describe, expect, it } from 'vitest'
import { act, ageUp, newGame } from './engine'
import { fullName, LUXURY } from './luxury'
import { buildOf, condFactor, dragClass, ENGINES, garageOf, garageTick, partFits, partQuote, perfOf, projectListings, RESTOS, restomodPremium, specOf, swapProblem } from './garage'
import { canRace, raceOdds } from './toys'
import { Rng } from './rng'
import type { GameState, LuxuryItem } from './types'

function rich(seed = 5): GameState {
  const s = newGame({ seed, firstName: 'Rex', gender: 'male' })
  s.character.age = 30
  s.log = []
  s.pending = []
  s.money = 50_000_000
  return s
}
const give = (s: GameState, kind: string, car?: LuxuryItem['car']) => {
  const d = LUXURY[kind]
  const i: LuxuryItem = { id: `car${s.lifestyle.items.length}`, kind, name: fullName(d), category: d.category, value: d.price, boughtFor: d.price, since: s.character.age, ...(car ? { car } : {}) }
  s.lifestyle.items.push(i)
  return i
}
const item = (s: GameState, id: string) => s.lifestyle.items.find((x) => x.id === id)!

describe('car specs', () => {
  it('reads power, drive and engine type from the catalog', () => {
    expect(specOf('toyota_gr86')).toMatchObject({ hp: 228, drive: 'rwd', asp: 'na', body: 'car' })
    expect(specOf('model_s_plaid')).toMatchObject({ asp: 'ev', drive: 'awd' })
    expect(specOf('ford_f150')?.body).toBe('truck')
    expect(specOf('hemi_cuda')?.collector).toBe(true)
  })
  it('gives sensible 0-60 times', () => {
    const s = rich()
    const civic = perfOf(give(s, 'honda_civic'))!
    const vette = perfOf(give(s, 'corvette_z06'))!
    expect(civic.zeroSixty).toBeGreaterThan(6.5)
    expect(vette.zeroSixty).toBeLessThan(3.6)
    expect(vette.track).toBeGreaterThan(civic.track)
  })
})

describe('mods', () => {
  it('fits parts only where they make sense', () => {
    expect(partFits('toyota_supra', 'stage2')).toBe(true)
    expect(partFits('toyota_supra', 'supercharger')).toBe(false)
    expect(partFits('mazda_mx5', 'supercharger')).toBe(true)
    expect(partFits('model_s_plaid', 'catback')).toBe(false)
    expect(partFits('mazda_mx5', 'lift')).toBe(false)
    expect(partFits('ford_f150', 'lift')).toBe(true)
  })
  it('a tune adds power, costs money and leaves some resale', () => {
    let s = rich()
    const car = give(s, 'toyota_supra')
    const before = perfOf(car)!
    const cash = s.money
    s = act(s, { type: 'car_part', itemId: car.id, part: 'stage2' })
    const after = perfOf(item(s, car.id))!
    expect(after.hp).toBeGreaterThan(before.hp * 1.2)
    expect(after.zeroSixty).toBeLessThan(before.zeroSixty)
    expect(s.money).toBeLessThan(cash)
    expect(item(s, car.id).value).toBeGreaterThan(car.value)
    expect(buildOf(item(s, car.id)).mods.power).toBe('stage2')
  })
  it('taking a value-killing part off brings the value back', () => {
    let s = rich()
    const car = give(s, 'hemi_cuda')
    s = act(s, { type: 'car_part', itemId: car.id, part: 'widebody' })
    expect(item(s, car.id).value).toBeLessThan(car.value * 0.8)
    s = act(s, { type: 'car_unpart', itemId: car.id, slot: 'aero' })
    expect(Math.abs(item(s, car.id).value - car.value)).toBeLessThan(car.value * 0.01)
  })
  it('doing it yourself needs tools, then saves the labor', () => {
    let s = rich()
    const car = give(s, 'vw_gti')
    expect(partQuote(s, car, 'coilovers', true).problem).toBe('Buy tools first')
    s = act(s, { type: 'garage_tools', tier: 'pro' })
    expect(garageOf(s).tools).toBe('pro')
    const diy = partQuote(s, car, 'coilovers', true)
    const shop = partQuote(s, car, 'coilovers', false)
    expect(diy.problem).toBeNull()
    expect(diy.labor).toBe(0)
    expect(shop.labor).toBeGreaterThan(0)
    const skill = garageOf(s).skill
    s = act(s, { type: 'car_part', itemId: car.id, part: 'coilovers', diy: true })
    expect(garageOf(s).skill).toBeGreaterThan(skill)
  })
})

describe('engine swaps', () => {
  it('an LS Miata is much faster', () => {
    let s = rich()
    const car = give(s, 'mazda_mx5')
    const before = perfOf(car)!
    s = act(s, { type: 'car_swap', itemId: car.id, engine: 'ls3' })
    const after = perfOf(item(s, car.id))!
    expect(buildOf(item(s, car.id)).swap).toBe('ls3')
    expect(after.hp).toBeGreaterThan(400)
    expect(after.zeroSixty).toBeLessThan(before.zeroSixty - 1.5)
  })
  it('big blocks need a big bay and EVs cannot go back to gas', () => {
    expect(swapProblem('mazda_mx5', 'zz632')).toBeTruthy()
    expect(swapProblem('ford_f150', 'cummins')).toBeNull()
    expect(swapProblem('model_s_plaid', 'ls3')).toBeTruthy()
    expect(swapProblem('hemi_cuda', 'tesla')).toBeNull()
  })
  it('a collector loses value to a swap and gets it back with the original engine', () => {
    let s = rich()
    const car = give(s, 'shelby_gt500')
    s = act(s, { type: 'car_swap', itemId: car.id, engine: 'coyote' })
    const swapped = item(s, car.id).value
    expect(swapped).toBeLessThan(car.value * 0.85)
    s = act(s, { type: 'car_unswap', itemId: car.id })
    expect(buildOf(item(s, car.id)).swap).toBeUndefined()
    expect(item(s, car.id).value).toBeGreaterThan(swapped)
  })
  it('a swap engine list with real prices', () => {
    expect(ENGINES.ls3.hp).toBe(430)
    expect(ENGINES.hellephant.hp).toBe(1000)
  })
})

describe('wear, repairs and restoration', () => {
  it('condition drops with use, and service brings it back', () => {
    const s = rich()
    const car = give(s, 'honda_accord')
    for (let k = 0; k < 4; k++) garageTick(s, new Rng(k + 1))
    const worn = item(s, car.id)
    expect(buildOf(worn).cond).toBeLessThan(95)
    const value = worn.value
    delete worn.car!.broken
    const next = act(s, { type: 'car_service', itemId: car.id })
    expect(buildOf(item(next, car.id)).cond).toBeGreaterThan(buildOf(worn).cond)
    expect(item(next, car.id).value).toBeGreaterThan(value)
  })
  it('broken cars cannot race until repaired', () => {
    let s = rich()
    const car = give(s, 'corvette_z06', { cond: 70, miles: 20_000, mods: {}, broken: { what: 'blown head gasket', bill: 9_000 } })
    expect(act(s, { type: 'race_car', itemId: car.id, mode: 'race' })).toBe(s)
    s = act(s, { type: 'car_repair', itemId: car.id })
    expect(buildOf(item(s, car.id)).broken).toBeUndefined()
  })
  it('a project classic restored to show quality is worth far more', () => {
    let s = rich()
    const ref = LUXURY.hemi_cuda.price
    const car = give(s, 'hemi_cuda', { cond: 25, miles: 90_000, mods: {}, project: true })
    car.value = Math.round(ref * condFactor(25, true))
    s = act(s, { type: 'car_restore', itemId: car.id, level: 'show' })
    expect(buildOf(item(s, car.id)).busyUntil).toBe(31)
    for (let y = 0; y < 2; y++) {
      s = ageUp({ ...s, pending: [] })
      s = { ...s, pending: [], dead: false, character: { ...s.character, alive: true } }
    }
    const done = item(s, car.id)
    expect(buildOf(done).busyUntil).toBeUndefined()
    expect(buildOf(done).cond).toBeGreaterThanOrEqual(80)
    expect(done.value).toBeGreaterThan(car.value * 2)
  })
  it('restomods pay off on old classics only', () => {
    expect(restomodPremium('hemi_cuda')).toBeGreaterThan(1.2)
    expect(restomodPremium('corvette_z06')).toBeLessThan(1)
    expect(RESTOS.concours.target).toBeGreaterThan(RESTOS.show.target)
  })
  it('lists cheap project cars every year', () => {
    const s = rich()
    const list = projectListings(s, new Rng(9))
    expect(list.length).toBeGreaterThan(3)
    for (const l of list) expect(l.cond).toBeLessThan(60)
    garageOf(s).projects = list
    const next = act(s, { type: 'car_project', listingId: list[0].id })
    const bought = next.lifestyle.items[next.lifestyle.items.length - 1]
    expect(bought.car?.project).toBe(true)
    expect(bought.value).toBe(list[0].price)
  })
})

describe('racing and the shop', () => {
  it('a built GR86 can race and has better odds than stock', () => {
    let s = rich()
    const car = give(s, 'toyota_gr86')
    expect(canRace(car)).toBe(true)
    const stock = raceOdds(s, car, 'race')
    for (const part of ['turbo_kit', 'ohlins', 'cup2', 'wing', 'lsd', 'bbk', 'strip']) s = act(s, { type: 'car_part', itemId: car.id, part })
    expect(raceOdds(s, item(s, car.id), 'race')).toBeGreaterThan(stock)
  })
  it('your own shop does the work cheaper and books it', () => {
    let s = rich()
    const car = give(s, 'bmw_m3')
    const outside = partQuote(s, car, 'big_turbo', false)
    s = act(s, { type: 'start_business', bizType: 'auto_shop', structure: 'llc', name: 'Redline Motorworks' })
    const shop = s.businesses.find((b) => b.type === 'auto_shop')!
    expect(shop).toBeTruthy()
    const own = partQuote(s, item(s, car.id), 'big_turbo', false)
    expect(own.total).toBeLessThan(outside.total)
    s = act(s, { type: 'car_part', itemId: car.id, part: 'big_turbo' })
    expect(s.businesses.find((b) => b.id === shop.id)!.jobs?.length).toBeGreaterThan(0)
  })
  it('a shop can show a build once a year', () => {
    let s = rich()
    s = act(s, { type: 'start_business', bizType: 'auto_shop', structure: 'llc', name: 'Boost Customs' })
    const shop = s.businesses.find((b) => b.type === 'auto_shop')!
    const once = act(s, { type: 'shop_show', businessId: shop.id, show: 'sema' })
    expect(once).not.toBe(s)
    expect(act(once, { type: 'shop_show', businessId: shop.id, show: 'sema' })).toBe(once)
  })
  it('years go by with a garage full of cars', () => {
    let s = rich()
    give(s, 'toyota_supra')
    give(s, 'hemi_cuda')
    s = act(s, { type: 'car_part', itemId: 'car0', part: 'straight' })
    for (let y = 0; y < 5; y++) {
      s = ageUp({ ...s, pending: [] })
      s = { ...s, pending: [], dead: false, character: { ...s.character, alive: true } }
    }
    expect(garageOf(s).projects.length).toBeGreaterThan(0)
    for (const i of s.lifestyle.items.filter((x) => x.category === 'car')) expect(Number.isFinite(i.value)).toBe(true)
  })
})

describe('built engines and drag racing', () => {
  it('big turbos need a standalone ECU, and the stock fuel system and internals hold them back', () => {
    let s = rich()
    const car = give(s, 'toyota_supra')
    expect(act(s, { type: 'car_part', itemId: car.id, part: 'twin_race' })).toBe(s)
    s = act(s, { type: 'car_part', itemId: car.id, part: 'haltech' })
    s = act(s, { type: 'car_part', itemId: car.id, part: 'twin_race' })
    const stock = perfOf(item(s, car.id))!
    expect(stock.limitedBy).toBe('the fuel system')
    expect(stock.hp).toBeLessThan(700)
    s = act(s, { type: 'car_part', itemId: car.id, part: 'e85' })
    expect(perfOf(item(s, car.id))!.limitedBy).toBe('the engine internals')
    s = act(s, { type: 'car_part', itemId: car.id, part: 'forged' })
    expect(perfOf(item(s, car.id))!.hp).toBeGreaterThan(1_100)
    s = act(s, { type: 'car_part', itemId: car.id, part: 'methanol' })
    s = act(s, { type: 'car_part', itemId: car.id, part: 'billet' })
    const built = perfOf(item(s, car.id))!
    expect(built.hp).toBeGreaterThan(1_500)
    expect(built.refresh).toBeGreaterThan(0)
    // The factory ECU can't come back while the race turbos are on.
    expect(act(s, { type: 'car_unpart', itemId: car.id, slot: 'ecu' })).toBe(s)
  })
  it('a 3,000 hp Pro Mod build runs in the sixes and races for big money', () => {
    let s = rich()
    const car = give(s, 'mustang_gt')
    s = act(s, { type: 'car_swap', itemId: car.id, engine: 'promod_hemi' })
    expect(perfOf(item(s, car.id))!.hp).toBeLessThanOrEqual(1_000)
    for (const part of ['motec', 'methanol', 'race_trans', 'slicks', 'strip']) s = act(s, { type: 'car_part', itemId: car.id, part })
    const p = perfOf(item(s, car.id))!
    expect(p.hp).toBeGreaterThan(2_700)
    expect(p.hp).toBeLessThanOrEqual(p.carries)
    expect(p.quarter).toBeLessThan(7)
    expect(p.zeroSixty).toBeLessThan(1.6)
    expect(p.raceOnly).toBe(true)
    expect(dragClass(p.quarter).purse).toBeGreaterThanOrEqual(25_000)
    const before = s.money
    s = act(s, { type: 'car_outing', itemId: car.id, kind: 'drag_race' })
    expect(s.money).not.toBe(before)
  })
  it('too much power for the drivetrain breaks things', () => {
    const s = rich()
    const car = give(s, 'mustang_gt')
    s.lifestyle.items[0].car = { cond: 95, miles: 1_000, mods: { ecu: 'haltech', power: 'twin_race', internals: 'billet', fuel: 'methanol' } }
    const p = perfOf(item(s, car.id))!
    expect(p.hp).toBeGreaterThan(p.carries)
    expect(p.wear).toBeGreaterThan(5)
  })
  it('race-engine rebuilds are billed every year', () => {
    const s = rich()
    give(s, 'mustang_gt', { cond: 95, miles: 1_000, mods: { ecu: 'motec', internals: 'full_race', fuel: 'methanol' } })
    expect(garageTick(s, new Rng(4))).toBeGreaterThan(25_000)
  })
})

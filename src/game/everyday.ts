import { notify } from './health'
import type { Rng } from './rng'
import type { GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney, people } from './util'

// ---------- Pets ----------
// Pets live their own lives: they age, get sick, bond with you (or don't), learn tricks and win shows.
// A loved pet lifts your mood every year, and a dog gets you walking. Losing one hurts.

export type PetKind = 'dog' | 'cat' | 'rabbit' | 'parrot' | 'hamster' | 'fish' | 'turtle' | 'snake' | 'horse'
export type PetSource = 'shelter' | 'breeder'

export interface Pet {
  id: string
  name: string
  kind: PetKind
  breed: string
  /** Your age when it was born (pets come home young). */
  born: number
  lifespan: number
  health: number
  /** How close you are, 0-100. */
  bond: number
  /** Tricks, manners, riding: 0-100. Only trainable pets use it. */
  trained: number
  source: PetSource
  /** A vet bill waiting: what's wrong and what it costs. */
  sick?: { what: string; cost: number; since: number }
  ribbons?: number
  /** Your age the last time you spent time with it. */
  care?: number
}

export const PET_KINDS: Record<PetKind, { label: string; icon: string; life: [number, number]; shelter: number; breeder: number; yearly: number; happy: number; health: number; trainable: boolean; minAge: number; breeds: string[]; mutt: string; shows?: string }> = {
  dog: { label: 'Dog', icon: '🐕', life: [10, 15], shelter: 250, breeder: 2_500, yearly: 1_800, happy: 4, health: 2, trainable: true, minAge: 4, breeds: ['Labrador', 'Golden Retriever', 'German Shepherd', 'French Bulldog', 'Poodle', 'Beagle', 'Husky', 'Dachshund', 'Corgi', 'Border Collie'], mutt: 'mixed breed', shows: 'dog show' },
  cat: { label: 'Cat', icon: '🐈', life: [12, 20], shelter: 150, breeder: 1_500, yearly: 1_100, happy: 3, health: 0, trainable: false, minAge: 4, breeds: ['Maine Coon', 'Siamese', 'Ragdoll', 'Persian', 'Bengal', 'Sphynx', 'British Shorthair'], mutt: 'tabby', shows: 'cat show' },
  rabbit: { label: 'Rabbit', icon: '🐇', life: [8, 12], shelter: 80, breeder: 300, yearly: 700, happy: 2, health: 0, trainable: false, minAge: 4, breeds: ['Holland Lop', 'Netherland Dwarf', 'Flemish Giant', 'Lionhead'], mutt: 'mixed' },
  parrot: { label: 'Parrot', icon: '🦜', life: [25, 60], shelter: 300, breeder: 3_000, yearly: 700, happy: 2, health: 0, trainable: true, minAge: 8, breeds: ['African Grey', 'Macaw', 'Cockatoo', 'Amazon'], mutt: 'budgie' },
  hamster: { label: 'Hamster', icon: '🐹', life: [2, 3], shelter: 25, breeder: 50, yearly: 250, happy: 1, health: 0, trainable: false, minAge: 4, breeds: ['Syrian', 'Dwarf'], mutt: 'pet store' },
  fish: { label: 'Fish tank', icon: '🐠', life: [4, 10], shelter: 120, breeder: 1_500, yearly: 300, happy: 1, health: 0, trainable: false, minAge: 4, breeds: ['reef tank', 'koi', 'discus'], mutt: 'goldfish' },
  turtle: { label: 'Turtle', icon: '🐢', life: [30, 60], shelter: 50, breeder: 250, yearly: 300, happy: 1, health: 0, trainable: false, minAge: 6, breeds: ['Box Turtle', 'Red-eared Slider', 'Tortoise'], mutt: 'pond' },
  snake: { label: 'Snake', icon: '🐍', life: [15, 25], shelter: 100, breeder: 400, yearly: 400, happy: 1, health: 0, trainable: false, minAge: 10, breeds: ['Ball Python', 'Corn Snake', 'Boa'], mutt: 'garter' },
  horse: { label: 'Horse', icon: '🐎', life: [25, 32], shelter: 1_500, breeder: 25_000, yearly: 12_000, happy: 4, health: 2, trainable: true, minAge: 8, breeds: ['Thoroughbred', 'Quarter Horse', 'Arabian', 'Warmblood', 'Friesian'], mutt: 'rescue mare', shows: 'horse show' },
}

const PET_NAMES = ['Bella', 'Max', 'Luna', 'Charlie', 'Daisy', 'Milo', 'Coco', 'Rocky', 'Bailey', 'Lola', 'Cooper', 'Sadie', 'Buddy', 'Pepper', 'Oreo', 'Biscuit', 'Ziggy', 'Mochi', 'Gizmo', 'Nala', 'Tucker', 'Penny', 'Bruno', 'Willow', 'Scout', 'Maple', 'Duke', 'Hazel', 'Rufus', 'Olive', 'Pickles', 'Waffles', 'Sir Fluffington', 'Captain', 'Noodle', 'Juniper']
const ILLS = ['an ear infection', 'a stomach bug', 'a torn ligament', 'a tumor that needs surgery', 'bad teeth', 'a swallowed sock', 'kidney trouble', 'an infected paw']
export const MAX_PETS = 6

export const petsOf = (s: GameState): Pet[] => s.pets ?? []
export const petAge = (s: GameState, p: Pet) => s.character.age - p.born
export const petName = (p: Pet) => `${PET_KINDS[p.kind].icon} ${p.name}`
/** Yearly food, vets and supplies. Parents pay while you're a kid. */
export const petCosts = (s: GameState) => (s.character.age < 18 ? 0 : petsOf(s).reduce((a, p) => a + PET_KINDS[p.kind].yearly, 0))
export const adoptCost = (k: PetKind, src: PetSource) => PET_KINDS[k][src]
export const randomPetName = (rng: { pick: <T>(x: readonly T[]) => T }) => rng.pick(PET_NAMES)

export function adoptPet(s: GameState, rng: Rng, kind: PetKind, source: PetSource, name?: string): Outcome | null {
  const k = PET_KINDS[kind]
  const age = s.character.age
  if (petsOf(s).length >= MAX_PETS || age < k.minAge) return null
  const cost = adoptCost(kind, source)
  const nm = (name ?? '').trim().slice(0, 30) || rng.pick(PET_NAMES)
  const breed = source === 'breeder' ? rng.pick(k.breeds) : k.mutt
  const pet: Pet = { id: `pet${s.nextId}`, name: nm, kind, breed, born: age - (source === 'shelter' ? rng.int(0, Math.max(1, Math.round(k.life[0] / 4))) : 0), lifespan: rng.int(k.life[0], k.life[1]), health: rng.int(70, 95), bond: 35, trained: 0, source, care: age }
  // Kids have to talk a parent into it.
  if (age < 18) {
    const parents = people(s, 'mother', 'father', 'guardian')
    if (!parents.length) return null
    const best = Math.max(...parents.map((p) => p.closeness))
    const yes = rng.chance(Math.min(0.85, 0.15 + best / 200 + (kind === 'fish' || kind === 'hamster' ? 0.25 : 0) - (kind === 'horse' ? 0.35 : 0)))
    if (!yes) return { text: `You begged for a ${k.label.toLowerCase()}. Your parents said no.`, tone: 'bad', stats: { happiness: -3 } }
    return { text: `Your parents said yes! Meet ${nm}, your new ${breed === k.mutt ? '' : breed + ' '}${k.label.toLowerCase()}.`, tone: 'good', stats: { happiness: 8 }, apply: (g) => void (g.pets ??= []).push({ ...pet, id: `pet${g.nextId++}` }) }
  }
  if (cost > 0 && s.money < cost) return null
  return {
    text: source === 'shelter' ? `You adopted ${nm}, a ${breed} ${k.label.toLowerCase()}, from a shelter for ${fmtMoney(cost)}.` : `You bought ${nm}, a ${breed} ${k.label.toLowerCase()}, from a breeder for ${fmtMoney(cost)}.`,
    tone: 'good',
    money: -cost,
    stats: { happiness: 6 },
    apply: (g) => void (g.pets ??= []).push({ ...pet, id: `pet${g.nextId++}` }),
  }
}

export type PetCare = 'play' | 'train' | 'vet' | 'checkup' | 'show' | 'rehome'

export function petCare(s: GameState, rng: Rng, petId: string, what: PetCare): Outcome | null {
  const p = petsOf(s).find((x) => x.id === petId)
  if (!p) return null
  const k = PET_KINDS[p.kind]
  const upd = (f: (x: Pet) => void) => (g: GameState) => {
    const x = petsOf(g).find((y) => y.id === petId)
    if (x) f(x)
  }
  switch (what) {
    case 'play': {
      const line = p.kind === 'dog' ? `You took ${p.name} on long walks and to the dog park.` : p.kind === 'horse' ? `You rode ${p.name} every weekend.` : p.kind === 'fish' ? 'You cleaned the tank and watched the fish for an hour.' : `You spent a lot of time with ${p.name}.`
      return { text: line, tone: 'good', stats: { happiness: rng.int(2, 5), health: k.health ? 2 : 0 }, apply: upd((x) => ((x.bond = clamp(x.bond + rng.int(10, 18))), (x.care = s.character.age))) }
    }
    case 'train': {
      if (!k.trainable) return null
      const gain = rng.int(8, 16) * (p.bond >= 50 ? 1.3 : 1)
      const trick = p.kind === 'parrot' ? 'learned a few new words' : p.kind === 'horse' ? 'got better over jumps' : rng.pick(['learned to roll over', 'finally heels on a walk', 'learned to play dead', 'stopped chewing shoes'])
      return { text: `You worked with ${p.name}, who ${trick}.`, tone: 'good', stats: { happiness: 1 }, apply: upd((x) => ((x.trained = clamp(Math.round(x.trained + gain))), (x.bond = clamp(x.bond + 4)), (x.care = s.character.age))) }
    }
    case 'vet': {
      const cost = s.character.age < 18 ? 0 : p.sick?.cost ?? 0
      if (cost > 0 && s.money < cost) return null
      if (!p.sick) return null
      {
        const ok = rng.chance(p.sick.cost > 3_000 ? 0.85 : 0.97)
        return ok
          ? { text: `The vet treated ${p.name} for ${p.sick.what}.${cost ? ` The bill was ${fmtMoney(cost)}.` : ''} ${p.name} is back to normal.`, tone: 'good', money: -cost, stats: { happiness: 3 }, apply: upd((x) => ((x.health = clamp(x.health + 25)), delete x.sick)) }
          : { text: `The vet did everything possible for ${p.name}'s ${p.sick.what}, but it didn't work.`, tone: 'bad', money: -cost, apply: (g) => petDies(g, petId, 'after a long illness') }
      }
    }
    case 'checkup': {
      const cost = s.character.age < 18 ? 0 : p.kind === 'horse' ? 800 : 250
      if (cost > 0 && s.money < cost) return null
      return { text: `${p.name} had a checkup and shots.${cost ? ` (${fmtMoney(cost)})` : ''}`, tone: 'good', money: -cost, apply: upd((x) => (x.health = clamp(x.health + 8))) }
    }
    case 'show': {
      if (!k.shows || p.trained < 40) return null
      const fee = s.character.age < 18 ? 0 : p.kind === 'horse' ? 2_500 : 300
      if (fee > 0 && s.money < fee) return null
      const score = p.trained + (p.source === 'breeder' ? 15 : 0) + p.health / 5 + rng.int(-25, 25)
      if (score >= 115 && p.source === 'breeder')
        return { text: `${p.name} won Best in Show at the national ${k.shows}! Your phone hasn't stopped ringing.`, tone: 'good', money: 20_000 - fee, stats: { happiness: 12 }, apply: (g) => { upd((x) => (x.ribbons = (x.ribbons ?? 0) + 1))(g); g.renown.fame = clamp(g.renown.fame + 3) } }
      if (score >= 85) return { text: `${p.name} took a blue ribbon at the ${k.shows}.`, tone: 'good', money: -fee + 250, stats: { happiness: 6 }, apply: upd((x) => (x.ribbons = (x.ribbons ?? 0) + 1)) }
      return { text: `${p.name} didn't place at the ${k.shows}. ${p.kind === 'dog' ? 'Too busy sniffing the judge.' : 'Next year.'}`, tone: 'neutral', money: -fee, stats: { happiness: -1 } }
    }
    case 'rehome':
      return { text: `You found ${p.name} a new home.${p.bond >= 60 ? ' It broke your heart.' : ''}`, tone: 'neutral', stats: { happiness: p.bond >= 60 ? -8 : -2 }, apply: (g) => void (g.pets = petsOf(g).filter((x) => x.id !== petId)) }
  }
}

function petDies(s: GameState, id: string, how: string) {
  const p = petsOf(s).find((x) => x.id === id)
  if (!p) return
  s.pets = petsOf(s).filter((x) => x.id !== id)
  const age = petAge(s, p)
  addLog(s, `Your ${PET_KINDS[p.kind].label.toLowerCase()} ${p.name} died ${how}, at ${age}.`, 'bad')
  if (p.bond >= 50) notify(s, `Goodbye, ${p.name}`, `${p.name} died ${how}, at ${age}. ${p.bond >= 80 ? 'You were inseparable.' : 'You will miss them.'}`, 'bad')
  s.stats.happiness = clamp(s.stats.happiness - Math.round(2 + p.bond / 9))
  ;(s.petMemorial ??= []).push(`${p.name} (${PET_KINDS[p.kind].label.toLowerCase()}, ${age})`)
  if (s.petMemorial.length > 12) s.petMemorial.splice(0, s.petMemorial.length - 12)
}

/** A year in your pets' lives. */
export function petsTick(s: GameState, rng: Rng) {
  if (!s.pets?.length) return
  const age = s.character.age
  for (const p of [...s.pets]) {
    const k = PET_KINDS[p.kind]
    const old = petAge(s, p)
    if (p.sick && age - p.sick.since >= 1) {
      p.health = clamp(p.health - rng.int(20, 35))
      if (p.health <= 0 || rng.chance(0.3)) {
        petDies(s, p.id, `of ${p.sick.what} that never got treated`)
        continue
      }
    }
    if (old >= p.lifespan - 2) p.health = clamp(p.health - rng.int(8, 22))
    if (old >= p.lifespan + 2 || p.health <= 0 || (old >= p.lifespan && rng.chance(0.5))) {
      petDies(s, p.id, old >= p.lifespan - 2 ? 'peacefully of old age' : 'suddenly')
      continue
    }
    if (!p.sick && rng.chance(0.1 + (old >= p.lifespan * 0.7 ? 0.12 : 0))) {
      const what = rng.pick(ILLS)
      const cost = Math.round((what.includes('surgery') || what.includes('ligament') || what.includes('sock') ? rng.int(2_500, 7_000) : rng.int(300, 1_500)) * (p.kind === 'horse' ? 3 : p.kind === 'hamster' || p.kind === 'fish' ? 0.2 : 1))
      p.sick = { what, cost, since: age }
      notify(s, `${p.name} is sick`, `${p.name} has ${what}. The vet says treatment costs about ${fmtMoney(cost)}. Untreated, it could be fatal (Life > Pets).`, 'bad')
    }
    // Pets you ignore drift away; ones you love make every year better.
    if ((p.care ?? 0) < age - 1) p.bond = clamp(p.bond - 6)
    s.stats.happiness = clamp(s.stats.happiness + Math.round((k.happy * p.bond) / 100))
    if (k.health && p.bond >= 50 && old < p.lifespan - 1) s.stats.health = clamp(s.stats.health + 1)
  }
}

// ---------- Hobbies ----------
// Hobbies you get better at: practice each year (free, or faster with lessons), hit milestones,
// and at expert level sell what you make. Neglect one for two years and you get rusty.

export type HobbyId = 'guitar' | 'piano' | 'painting' | 'photography' | 'cooking' | 'baking' | 'gardening' | 'woodworking' | 'running' | 'yoga' | 'climbing' | 'fishing' | 'writing' | 'dancing' | 'gaming' | 'knitting'

export interface Hobby {
  id: HobbyId
  skill: number
  since: number
  /** Your age the last time you practiced. */
  last: number
  /** Milestones reached, by index. */
  done: number[]
  /** Money made from it over the years. */
  earned?: number
}

interface HobbyDef {
  label: string
  icon: string
  minAge: number
  lessons: number
  /** Stats from a year of practice. */
  fx: { happiness: number; health?: number; smarts?: number; looks?: number }
  milestones: { at: number; text: string; money?: [number, number]; fame?: number }[]
  /** Selling your work at expert level: what you sell and the base price. */
  sell?: { what: string; base: number }
}

export const HOBBIES: Record<HobbyId, HobbyDef> = {
  guitar: { label: 'Guitar', icon: '🎸', minAge: 7, lessons: 1_800, fx: { happiness: 3, looks: 1 }, milestones: [{ at: 25, text: 'You can play a whole song without stopping.' }, { at: 50, text: 'You played your first open mic night. People clapped.' }, { at: 75, text: 'A local bar hired you for weekend gigs.', money: [2_000, 6_000] }, { at: 92, text: 'A producer heard you and booked you for studio sessions.', money: [20_000, 60_000], fame: 2 }], sell: { what: 'gigs', base: 8_000 } },
  piano: { label: 'Piano', icon: '🎹', minAge: 5, lessons: 2_200, fx: { happiness: 2, smarts: 1 }, milestones: [{ at: 25, text: 'You played your first recital.' }, { at: 55, text: 'You passed a grade 8 piano exam.' }, { at: 78, text: 'You started teaching piano on weekends.', money: [3_000, 8_000] }, { at: 93, text: 'You played a concert hall solo. Standing ovation.', money: [10_000, 30_000], fame: 2 }], sell: { what: 'lessons and gigs', base: 9_000 } },
  painting: { label: 'Painting', icon: '🎨', minAge: 5, lessons: 1_500, fx: { happiness: 3 }, milestones: [{ at: 30, text: 'A painting of yours hangs in a coffee shop.' }, { at: 55, text: 'You sold your first painting.', money: [200, 800] }, { at: 78, text: 'A gallery gave you a show. Half the wall sold.', money: [8_000, 30_000], fame: 1 }, { at: 94, text: 'A museum bought one of your paintings.', money: [50_000, 200_000], fame: 4 }], sell: { what: 'paintings', base: 12_000 } },
  photography: { label: 'Photography', icon: '📷', minAge: 10, lessons: 1_200, fx: { happiness: 2 }, milestones: [{ at: 30, text: 'One of your photos went viral online.' }, { at: 55, text: 'You shot a friend\'s wedding and got paid.', money: [1_000, 3_000] }, { at: 78, text: 'A magazine ran your photos.', money: [3_000, 10_000], fame: 1 }, { at: 93, text: 'You won a big photography prize.', money: [10_000, 50_000], fame: 3 }], sell: { what: 'shoots and prints', base: 10_000 } },
  cooking: { label: 'Cooking', icon: '🍳', minAge: 8, lessons: 1_500, fx: { happiness: 3, health: 1 }, milestones: [{ at: 25, text: 'You can cook a real dinner without burning anything.' }, { at: 50, text: 'Your dinner parties are now the talk of your friends.' }, { at: 75, text: 'You won a local cook-off.', money: [500, 2_500] }, { at: 92, text: 'A TV cooking show invited you on.', money: [10_000, 40_000], fame: 3 }], sell: { what: 'catering', base: 9_000 } },
  baking: { label: 'Baking', icon: '🧁', minAge: 6, lessons: 900, fx: { happiness: 3 }, milestones: [{ at: 25, text: 'Your cookies vanish at every bake sale.' }, { at: 55, text: 'You won a blue ribbon at the county fair.', money: [100, 500] }, { at: 80, text: 'People order your cakes for weddings.', money: [2_000, 8_000] }, { at: 93, text: 'You made the final of a national baking show.', money: [5_000, 25_000], fame: 3 }], sell: { what: 'cakes', base: 7_000 } },
  gardening: { label: 'Gardening', icon: '🌻', minAge: 6, lessons: 500, fx: { happiness: 3, health: 1 }, milestones: [{ at: 25, text: 'You grew enough tomatoes to give away.' }, { at: 55, text: 'Your roses won a ribbon at the flower show.' }, { at: 80, text: 'Your garden was on the local garden tour.', fame: 1 }, { at: 94, text: 'A magazine photographed your garden.', fame: 2 }] },
  woodworking: { label: 'Woodworking', icon: '🪚', minAge: 12, lessons: 1_500, fx: { happiness: 3 }, milestones: [{ at: 25, text: 'You built a bookshelf that stands up straight.' }, { at: 55, text: 'You sold a dining table you built.', money: [1_000, 3_000] }, { at: 80, text: 'People pay to commission your furniture.', money: [5_000, 15_000] }, { at: 94, text: 'A design shop sells your pieces.', money: [20_000, 60_000], fame: 1 }], sell: { what: 'furniture', base: 12_000 } },
  running: { label: 'Running', icon: '🏃', minAge: 8, lessons: 800, fx: { happiness: 2, health: 3, looks: 1 }, milestones: [{ at: 20, text: 'You ran a 5K without stopping.' }, { at: 45, text: 'You finished a half marathon.' }, { at: 65, text: 'You finished a marathon!' }, { at: 88, text: 'You qualified for the Boston Marathon.', fame: 1 }] },
  yoga: { label: 'Yoga', icon: '🧘', minAge: 10, lessons: 1_200, fx: { happiness: 3, health: 2 }, milestones: [{ at: 30, text: 'You can finally touch your toes.' }, { at: 60, text: 'You held a headstand for a full minute.' }, { at: 80, text: 'You got certified to teach yoga.', money: [2_000, 5_000] }, { at: 94, text: 'You led a retreat in Bali.', money: [8_000, 20_000] }], sell: { what: 'classes', base: 7_000 } },
  climbing: { label: 'Rock climbing', icon: '🧗', minAge: 10, lessons: 1_500, fx: { happiness: 3, health: 3, looks: 1 }, milestones: [{ at: 30, text: 'You led your first outdoor route.' }, { at: 60, text: 'You climbed a big wall over three days.' }, { at: 82, text: 'You climbed El Capitan.', fame: 1 }, { at: 95, text: 'You put up a first ascent; the route has your name.', fame: 2 }] },
  fishing: { label: 'Fishing', icon: '🎣', minAge: 5, lessons: 600, fx: { happiness: 4 }, milestones: [{ at: 25, text: 'You caught your first big fish.' }, { at: 55, text: 'You won a local fishing tournament.', money: [500, 3_000] }, { at: 85, text: 'You landed a state record fish.', fame: 1 }] },
  writing: { label: 'Writing', icon: '✍️', minAge: 10, lessons: 1_500, fx: { happiness: 2, smarts: 2 }, milestones: [{ at: 30, text: 'You finished your first short story.' }, { at: 55, text: 'A magazine published one of your stories.', money: [200, 1_000] }, { at: 78, text: 'You sold a novel to a publisher.', money: [15_000, 100_000], fame: 2 }, { at: 94, text: 'Your novel became a bestseller.', money: [300_000, 1_500_000], fame: 6 }], sell: { what: 'articles and books', base: 15_000 } },
  dancing: { label: 'Dancing', icon: '💃', minAge: 5, lessons: 1_500, fx: { happiness: 3, health: 2, looks: 2 }, milestones: [{ at: 30, text: 'You stopped stepping on toes.' }, { at: 60, text: 'You placed at a ballroom competition.' }, { at: 85, text: 'You won a regional dance championship.', money: [1_000, 5_000], fame: 1 }], sell: { what: 'lessons', base: 6_000 } },
  gaming: { label: 'Video games', icon: '🎮', minAge: 6, lessons: 600, fx: { happiness: 4, health: -1 }, milestones: [{ at: 30, text: 'You hit the top rank in your favorite game.' }, { at: 60, text: 'You won an online tournament.', money: [200, 2_000] }, { at: 85, text: 'You won a big esports event.', money: [20_000, 120_000], fame: 2 }], sell: { what: 'streams', base: 8_000 } },
  knitting: { label: 'Knitting', icon: '🧶', minAge: 7, lessons: 300, fx: { happiness: 3 }, milestones: [{ at: 25, text: 'You knitted a scarf someone actually wears.' }, { at: 55, text: 'Your sweaters are everyone\'s favorite gift.' }, { at: 80, text: 'Your online shop sells out.', money: [1_000, 5_000] }], sell: { what: 'handmade pieces', base: 4_000 } },
}

export const MAX_HOBBIES = 6
export const hobbiesOf = (s: GameState): Hobby[] => s.hobbies ?? []
export const LEVELS: [number, string][] = [[90, 'Master'], [75, 'Expert'], [55, 'Advanced'], [35, 'Intermediate'], [15, 'Novice'], [0, 'Beginner']]
export const hobbyLevel = (skill: number) => LEVELS.find(([at]) => skill >= at)![1]
export const lessonCost = (s: GameState, id: HobbyId) => (s.character.age < 18 ? 0 : HOBBIES[id].lessons)

export function startHobby(s: GameState, id: HobbyId): Outcome | null {
  const h = HOBBIES[id]
  if (s.character.age < h.minAge || hobbiesOf(s).some((x) => x.id === id) || hobbiesOf(s).length >= MAX_HOBBIES) return null
  return { text: `You took up ${h.label.toLowerCase()}.`, tone: 'good', stats: { happiness: 3 }, apply: (g) => void (g.hobbies ??= []).push({ id, skill: 0, since: g.character.age, last: g.character.age - 1, done: [] }) }
}

export function practiceHobby(s: GameState, rng: Rng, id: HobbyId, lessons: boolean): Outcome | null {
  const h = hobbiesOf(s).find((x) => x.id === id)
  if (!h) return null
  const d = HOBBIES[id]
  const cost = lessons ? lessonCost(s, id) : 0
  if (cost > 0 && s.money < cost) return null
  const age = s.character.age
  // Kids pick things up fast; older hands learn slower. Talent (smarts) helps, and so does a teacher.
  const ageF = age < 18 ? 1.3 : age >= 65 ? 0.75 : 1
  const gain = Math.max(1, Math.round((7 + rng.int(0, 6) + (s.stats.smarts - 50) / 15) * ageF * (lessons ? 1.7 : 1) * (1 - h.skill / 115)))
  const skill = clamp(h.skill + gain)
  const hits = d.milestones.map((m, i) => ({ m, i })).filter(({ m, i }) => skill >= m.at && !h.done.includes(i))
  let money = -cost
  let fame = 0
  const lines: string[] = []
  for (const { m } of hits) {
    lines.push(m.text)
    if (m.money) money += rng.int(m.money[0], m.money[1])
    fame += m.fame ?? 0
  }
  const lvl = hobbyLevel(skill)
  const up = lvl !== hobbyLevel(h.skill)
  const text = `${lessons ? `You took ${d.label.toLowerCase()} lessons` : `You practiced ${d.label.toLowerCase()}`} all year${up ? ` and reached ${lvl} level` : ''}.${lines.length ? ' ' + lines.join(' ') : ''}`
  return {
    text,
    tone: 'good',
    money,
    stats: { happiness: d.fx.happiness + (hits.length ? 3 : 0), health: d.fx.health ?? 0, smarts: d.fx.smarts ?? 0, looks: d.fx.looks ?? 0 },
    apply: (g) => {
      const x = hobbiesOf(g).find((y) => y.id === id)
      if (!x) return
      x.skill = skill
      x.last = g.character.age
      x.done.push(...hits.map((t) => t.i))
      if (money + cost > 0) x.earned = (x.earned ?? 0) + money + cost
      if (fame) g.renown.fame = clamp(g.renown.fame + fame)
    },
  }
}

/** At expert level, sell what you make. */
export function sellHobby(s: GameState, rng: Rng, id: HobbyId): Outcome | null {
  const h = hobbiesOf(s).find((x) => x.id === id)
  const d = HOBBIES[id]
  if (!h || !d.sell || h.skill < 75 || s.character.age < 14) return null
  const pay = Math.round(d.sell.base * Math.pow(h.skill / 75, 3) * rng.float(0.6, 1.4) * (1 + s.renown.fame / 100))
  return { text: `You made ${fmtMoney(pay)} from your ${d.sell.what} this year.`, tone: 'good', money: pay, stats: { happiness: 2 }, apply: (g) => { const x = hobbiesOf(g).find((y) => y.id === id); if (x) x.earned = (x.earned ?? 0) + pay } }
}

export function quitHobby(s: GameState, id: HobbyId): Outcome | null {
  if (!hobbiesOf(s).some((x) => x.id === id)) return null
  return { text: `You gave up ${HOBBIES[id].label.toLowerCase()}.`, tone: 'neutral', apply: (g) => void (g.hobbies = hobbiesOf(g).filter((x) => x.id !== id)) }
}

/** Skills fade when you stop practicing. */
export function hobbiesTick(s: GameState) {
  for (const h of hobbiesOf(s)) if (s.character.age - h.last >= 2) h.skill = Math.max(0, h.skill - 2)
}

// ---------- Actions ----------

export type EverydayAction =
  | { type: 'pet_adopt'; kind: PetKind; source: PetSource; name?: string }
  | { type: 'pet_care'; petId: string; what: PetCare }
  | { type: 'hobby_start'; id: HobbyId }
  | { type: 'hobby_practice'; id: HobbyId; lessons?: boolean }
  | { type: 'hobby_sell'; id: HobbyId }
  | { type: 'hobby_quit'; id: HobbyId }
  | { type: 'recovery_plan'; plan: import('./health').RecoveryPlan }

export const EVERYDAY_TYPES: string[] = ['pet_adopt', 'pet_care', 'hobby_start', 'hobby_practice', 'hobby_sell', 'hobby_quit', 'recovery_plan']

export function everydayKey(a: EverydayAction): string | null {
  switch (a.type) {
    case 'pet_adopt':
      return 'pet_adopt'
    case 'pet_care':
      return a.what === 'rehome' || a.what === 'vet' ? null : `pet:${a.petId}:${a.what}`
    case 'hobby_practice':
    case 'hobby_sell':
      return `${a.type}:${a.id}`
    default:
      return null
  }
}

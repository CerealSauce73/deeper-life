import type { GameEvent } from './events'
import { mixSeed, Rng } from './rng'
import { circleOf } from './society'
import type { GameState, Outcome } from './types'
import { notify } from './health'
import { addLog, clamp, fmtMoney, yearsText } from './util'

// Vampires: no aging, a yearly thirst, powers that grow with the centuries, hunters, and the Council of Night.

// ---------- Types ----------

export type Feeding = 'bank' | 'donors' | 'hunt'
export type Power = 'charm' | 'thrall' | 'strength' | 'compel'

export interface Elder {
  id: string
  name: string
  /** 0-100. */
  power: number
  /** Council rank: 1 member, 2 elder, 3 Prince. */
  rank: number
  ally: boolean
  /** Sits in the Obsidian Circle too. */
  circle?: boolean
}

export interface Council {
  /** 0 petitioner, 1 member, 2 elder, 3 Prince of the council. */
  rank: number
  /** 0-100: your sway over the other vampires. */
  influence: number
  territories: string[]
  elders: Elder[]
}

export interface Vampire {
  /** Age you were turned at: the age you still look. */
  turnedAt: number
  sire: string
  /** 0-100: grows with the years and with the hunt. */
  power: number
  /** 0-100: past 100 you lose control. */
  hunger: number
  /** 0-100: how close people are to working out what you are. */
  exposure: number
  /** Age you took on your current name. */
  identitySince: number
  identities: number
  thrall: string | null
  council: Council | null
  /** Fed this year. */
  fed?: boolean
}

export interface Hunter {
  since: number
  kills: number
}

// ---------- Catalog ----------

export const FEEDING: Record<Feeding, { label: string; blurb: string; cost: number; hunger: number; exposure: number; power: number }> = {
  bank: { label: 'Blood bank', blurb: 'Bought quietly from a hospital. Safe, but it keeps you weak.', cost: 250_000, hunger: -70, exposure: 1, power: 0 },
  donors: { label: 'Willing donors', blurb: 'Admirers who want to be bitten. Pleasant, a little risky.', cost: 50_000, hunger: -60, exposure: 4, power: 2 },
  hunt: { label: 'The hunt', blurb: 'Fresh blood makes you stronger, and gets people talking.', cost: 0, hunger: -100, exposure: 12, power: 6 },
}

export const POWERS: Record<Power, { label: string; at: number; blurb: string }> = {
  charm: { label: 'Charm', at: 15, blurb: 'People find you irresistible: your looks never fade.' },
  thrall: { label: 'Thrall', at: 30, blurb: 'A human servant bound to you, who covers your tracks.' },
  strength: { label: 'Strength', at: 45, blurb: 'Attackers and hunters rarely survive you.' },
  compel: { label: 'Compel', at: 65, blurb: 'Bend a mind to your will once a year.' },
}

/** Years under one name before people notice you never age. */
export const NOTICE_AFTER = 25
export const REINVENT = { minYears: 15, cost: 0.1 }
export const COUNCIL = { power: 35, years: 20 }

const ELDER_NAMES = ['Mircea', 'Lady Anwen', 'Bathory', 'Count Orlok', 'Seraphine', 'Old Tomas', 'Ysolde', 'Lucius', 'The Widow Vane', 'Casimir', 'Nerys', 'Aurelio']
const THRALLS = ['Renfield', 'Igor', 'Mrs. Grimsby', 'Bertrand', 'Ulla', 'Silent Jack']
const TERRITORIES = [
  'the docks of Baltimore',
  'the French Quarter of New Orleans',
  'the Washington underground',
  'the Las Vegas Strip',
  'the Miami night clubs',
  'the catacombs of Paris',
  'the Seattle waterfront',
  'Old Town Edinburgh',
]
const FIRST_NAMES = ['Adrian', 'Valentina', 'Julian', 'Marguerite', 'Sebastian', 'Elena', 'Victor', 'Lilith', 'Dorian', 'Carmilla']

// ---------- State ----------

export const vampireOf = (s: GameState): Vampire | null => s.vampire ?? null
export const isVampire = (s: GameState) => !!s.vampire
export const hunterOf = (s: GameState): Hunter | null => s.hunter ?? null
export const hasPower = (v: Vampire, p: Power) => v.power >= POWERS[p].at
export const yearsTurned = (s: GameState) => (s.vampire ? s.character.age - s.vampire.turnedAt : 0)
export const COUNCIL_RANKS = ['Petitioner', 'Member', 'Elder', 'Prince']

/** Protection a vampire's own strength gives. */
export const vampireProtection = (s: GameState) => (s.vampire && hasPower(s.vampire, 'strength') ? Math.min(0.8, 0.3 + s.vampire.power / 200) : 0)

/** Turn the player. */
export function turn(g: GameState, sire: string, power = 10) {
  g.vampire = { turnedAt: g.character.age, sire, power, hunger: 20, exposure: 0, identitySince: g.character.age, identities: 1, thrall: null, council: null }
  delete g.hunter
  delete g.flags.vampire_offer
  g.stats.health = 100
  g.stats.looks = clamp(g.stats.looks + 15)
}

// ---------- Actions ----------

export function feed(s: GameState, rng: Rng, how: Feeding): Outcome | null {
  const v = vampireOf(s)
  if (!v || s.money < FEEDING[how].cost) return null
  const f = FEEDING[how]
  const caught = how === 'hunt' && rng.chance(0.08)
  return {
    text: caught
      ? 'You fed in an alley and someone filmed it. The video is blurry, but people are talking.'
      : how === 'bank'
        ? 'A courier left a cooler of blood bags at your door, as always.'
        : how === 'donors'
          ? 'A circle of admirers offered their necks. Nobody remembers much in the morning.'
          : 'You hunted under the full moon. You feel stronger than you have in years.',
    tone: caught ? 'bad' : 'neutral',
    money: -f.cost,
    stats: { happiness: how === 'hunt' ? 4 : 2, health: 10 },
    apply: (g) => {
      const x = g.vampire!
      x.hunger = clamp(x.hunger + f.hunger)
      x.exposure = clamp(x.exposure + f.exposure + (caught ? 20 : 0))
      x.power = clamp(x.power + f.power)
      x.fed = true
    },
  }
}

export function takeThrall(s: GameState, rng: Rng): Outcome | null {
  const v = vampireOf(s)
  if (!v || v.thrall || !hasPower(v, 'thrall')) return null
  const name = rng.pick(THRALLS)
  return { text: `${name} looked into your eyes and has served you ever since. Day or night, your secrets are safe.`, tone: 'good', apply: (g) => void (g.vampire!.thrall = name) }
}

export type CompelTarget = 'banker' | 'rival' | 'witness'
export function compel(s: GameState, target: CompelTarget): Outcome | null {
  const v = vampireOf(s)
  if (!v || !hasPower(v, 'compel')) return null
  if (target === 'banker') {
    const take = Math.round(2_000_000 + v.power * 200_000)
    return { text: `A bank president approved a ${fmtMoney(take)} "grant" to you, then forgot ever meeting you.`, tone: 'good', money: take }
  }
  if (target === 'rival') {
    if (!s.rivals?.length) return null
    const r = [...s.rivals].sort((a, b) => b.feud - a.feud)[0]
    return {
      text: `You stared into ${r.name}'s eyes across a dinner table. Your feud is over; they don't remember why it began.`,
      tone: 'good',
      apply: (g) => void (g.rivals!.find((x) => x.id === r.id)!.feud = 0),
    }
  }
  return { text: 'You visited everyone who had seen something strange. They no longer have.', tone: 'good', apply: (g) => void (g.vampire!.exposure = clamp(g.vampire!.exposure - 40)) }
}

export function reinventProblem(s: GameState): string | null {
  const v = vampireOf(s)
  if (!v) return null
  const years = s.character.age - v.identitySince
  if (years < REINVENT.minYears) return `You've only been ${s.character.firstName} for ${yearsText(years)}. Wait at least ${REINVENT.minYears}.`
  return null
}

/** Fake your death and come back as your own heir, with a new name and a fresh start. */
export function reinvent(s: GameState, rng: Rng, firstName: string): Outcome | null {
  const v = vampireOf(s)
  if (!v || reinventProblem(s)) return null
  const name = firstName.trim() || rng.pick(FIRST_NAMES.filter((n) => n !== s.character.firstName))
  const cost = Math.round(Math.max(0, s.money) * REINVENT.cost)
  const old = s.character.firstName
  return {
    text: `${old} ${s.character.lastName} "died" in a fire, and a long-lost heir, ${name}, inherited everything. Forged papers, bribed coroners and new faces cost ${fmtMoney(cost)}. Your old friends mourned you.`,
    tone: 'neutral',
    money: -cost,
    stats: { happiness: -6 },
    apply: (g) => {
      const x = g.vampire!
      x.exposure = 0
      x.identitySince = g.character.age
      x.identities += 1
      g.character.firstName = name
      g.renown.fame = Math.round(g.renown.fame * 0.2)
      g.renown.image = 50
      g.job = null
      g.politics.office = null
      g.boardSeats = []
      // Only your children know the truth.
      g.family = g.family.filter((r) => r.relation !== 'spouse' && r.relation !== 'partner' && r.relation !== 'friend')
    },
  }
}

// ---------- Hunters ----------

export function hunt(s: GameState, rng: Rng): Outcome | null {
  const h = hunterOf(s)
  if (!h || s.character.age < 18) return null
  const odds = Math.min(0.75, 0.35 + h.kills * 0.05 + s.stats.health / 500)
  if (rng.chance(odds)) {
    const hoard = Math.round(rng.float(0.5, 20) * 1_000_000)
    return {
      text: `You tracked a vampire to a crypt beneath an old bank and drove a stake through its heart. Its hoard of gold and old bonds was worth ${fmtMoney(hoard)}.`,
      tone: 'good',
      money: hoard,
      stats: { happiness: 8 },
      apply: (g) => void (g.hunter!.kills += 1),
    }
  }
  if (rng.chance(0.3)) {
    return {
      text: 'The vampire was faster. You woke up in an alley, cold and hungry, with two marks on your neck. You are one of them now.',
      tone: 'bad',
      apply: (g) => turn(g, 'a nameless vampire', 5),
    }
  }
  if (rng.chance(0.15)) return { text: 'The hunt went wrong.', tone: 'bad', death: 'a vampire attack' }
  return { text: 'The vampire got away, and left you with deep claw marks.', tone: 'bad', stats: { health: -30, happiness: -8 } }
}

// ---------- The Council of Night ----------

function newCouncil(s: GameState, rng: Rng): Council {
  const fromCircle = (circleOf(s)?.members ?? []).filter((m) => m.vampire)
  const elders: Elder[] = fromCircle.slice(0, 3).map((m, i) => ({ id: `el_c${i}`, name: m.name, power: rng.int(50, 85), rank: rng.int(1, 2), ally: false, circle: true }))
  const names = ELDER_NAMES.filter(() => rng.chance(0.7))
  for (const [i, n] of names.slice(0, 7 - elders.length).entries()) elders.push({ id: `el${i}`, name: n, power: rng.int(40, 90), rank: rng.int(1, 2), ally: false })
  elders.sort((a, b) => b.power - a.power)
  elders[0].rank = 3
  elders[0].power = Math.max(elders[0].power, 90)
  return { rank: 0, influence: 10, territories: [], elders }
}

export const councilOf = (s: GameState) => s.vampire?.council ?? null
const prince = (c: Council) => c.elders.find((e) => e.rank === 3)

export function councilProblem(s: GameState, need: number): string | null {
  const c = councilOf(s)
  if (!c) return 'You have no seat on the council.'
  if (c.rank < need) return `Needs the rank of ${COUNCIL_RANKS[need]}.`
  return null
}

export function seekSeat(s: GameState): Outcome | null {
  const c = councilOf(s)
  if (!c || c.rank >= 2) return null
  const need = c.rank === 0 ? 30 : 60
  if (c.influence < need) return null
  const next = c.rank + 1
  return {
    text:
      next === 1
        ? 'The council voted you a seat at the long table beneath the cathedral. You are a member of the Council of Night.'
        : 'The council named you an Elder. Lesser vampires bow when you pass.',
    tone: 'good',
    stats: { happiness: 8 },
    apply: (g) => {
      const x = g.vampire!.council!
      x.rank = next
      x.influence = clamp(x.influence - 15)
    },
  }
}

export const allyCost = (e: Elder) => Math.round(e.power * 200_000)

export function seekAlly(s: GameState, elderId: string): Outcome | null {
  const c = councilOf(s)
  const e = c?.elders.find((x) => x.id === elderId)
  if (!c || !e || e.ally || e.rank === 3 || c.rank < 1 || s.money < allyCost(e)) return null
  return {
    text: `You gave ${e.name} a gift worthy of an elder (a lost Vermeer, a castle, ${fmtMoney(allyCost(e))} in all). They will stand with you.`,
    tone: 'good',
    money: -allyCost(e),
    apply: (g) => void (g.vampire!.council!.elders.find((x) => x.id === elderId)!.ally = true),
  }
}

export function claimTerritory(s: GameState, rng: Rng): Outcome | null {
  const c = councilOf(s)
  if (!c || c.rank < 1 || c.influence < 20) return null
  const free = TERRITORIES.filter((t) => !c.territories.includes(t))
  if (!free.length) return null
  const t = rng.pick(free)
  return {
    text: `The council granted you ${t}. Every vampire who feeds there now pays you tribute.`,
    tone: 'good',
    apply: (g) => {
      const x = g.vampire!.council!
      x.territories.push(t)
      x.influence = clamp(x.influence - 20)
    },
  }
}

/** Your strength against theirs, with allies at your side. */
export function challengeOdds(s: GameState, e: Elder): number {
  const v = vampireOf(s)!
  const allies = councilOf(s)!.elders.filter((x) => x.ally && x.id !== e.id).length
  return Math.max(0.05, Math.min(0.9, 0.5 + (v.power - e.power) / 80 + allies * 0.08 - (e.rank === 3 ? 0.1 : 0)))
}

export function challenge(s: GameState, rng: Rng, elderId: string): Outcome | null {
  const c = councilOf(s)
  const e = c?.elders.find((x) => x.id === elderId)
  if (!c || !e || c.rank < 1 || e.ally) return null
  if (e.rank === 3 && c.rank < 2) return null
  if (rng.chance(challengeOdds(s, e))) {
    const crown = e.rank === 3
    return {
      text: crown
        ? `You faced ${e.name} in the crypt before the whole council and left nothing but ash. You are Prince of the Council of Night.`
        : `You challenged ${e.name} and won. Their seat, their territories and their fear are yours.`,
      tone: 'good',
      stats: { happiness: 12 },
      apply: (g) => {
        const x = g.vampire!.council!
        x.elders = x.elders.filter((y) => y.id !== elderId)
        x.rank = crown ? 3 : Math.max(x.rank, 2)
        x.influence = clamp(x.influence + 25)
        g.vampire!.power = clamp(g.vampire!.power + 10)
        if (!crown) for (const t of TERRITORIES.filter((t) => !x.territories.includes(t)).slice(0, 1)) x.territories.push(t)
      },
    }
  }
  if (rng.chance(0.2)) return { text: `${e.name} was older and stronger.`, tone: 'bad', death: `destruction at the hands of ${e.name}` }
  return {
    text: `${e.name} threw you across the crypt. You crawled away, and the council laughed.`,
    tone: 'bad',
    stats: { health: -50, happiness: -10 },
    apply: (g) => {
      const x = g.vampire!.council!
      x.influence = clamp(x.influence - 30)
    },
  }
}

// ---------- Yearly ----------

export const tribute = (c: Council) => c.territories.length * 3_000_000 * (1 + c.rank * 0.5)

/** Hunger, exposure, power and the council. Returns tribute paid to you. */
export function vampireTick(s: GameState): number {
  const v = s.vampire
  if (!v) return 0
  // No aging: the body stays as it was.
  s.stats.health = Math.max(s.stats.health, 90)
  if (hasPower(v, 'charm')) s.stats.looks = Math.max(s.stats.looks, 75)
  if (!v.fed) v.hunger = clamp(v.hunger + 35)
  else v.hunger = clamp(v.hunger + 20)
  delete v.fed
  v.power = clamp(v.power + 2)
  const years = s.character.age - v.identitySince
  v.exposure = clamp(v.exposure + 1 + (years > NOTICE_AFTER ? 6 : 0) + Math.floor(s.renown.fame / 30) - (v.thrall ? 4 : 0))
  if (v.hunger >= 100) {
    v.hunger = 40
    v.exposure = clamp(v.exposure + 25)
    s.stats.happiness = clamp(s.stats.happiness - 15)
    addLog(s, 'The hunger took you. You woke at dawn with blood on your hands and no memory of the night. The police are asking questions.', 'bad')
  }
  if (years === NOTICE_AFTER) addLog(s, `People keep remarking that you haven't aged a day in ${years} years.`, 'neutral')
  // Warn before it goes wrong: a vampire left alone gets hungry, then hunted.
  if (v.hunger >= 70) notify(s, 'You are starving', 'Feed this year (Lifestyle > Vampire) or the hunger will take you, and the police will start asking questions.')
  // Exposure brings hunters.
  if (v.exposure >= 60 && !s.scheduled.some((x) => x.eventId === 'vampire_hunters')) {
    s.scheduled.push({ eventId: 'vampire_hunters', atAge: s.character.age + 1 })
    notify(
      s,
      'Hunters are coming',
      `Too many people have noticed you (exposure ${v.exposure}). Hunters will come next year. Silence the witnesses, take a thrall or start a new identity (Lifestyle > Vampire), or get protection.`,
    )
  }
  const c = v.council
  if (c) {
    c.influence = clamp(c.influence + 2 + c.territories.length)
    for (const e of c.elders) e.power = clamp(e.power + (e.power < 95 ? 1 : 0))
    if (v.exposure >= 80 && !s.scheduled.some((x) => x.eventId === 'council_judgment')) s.scheduled.push({ eventId: 'council_judgment', atAge: s.character.age + 1 })
    return tribute(c)
  }
  // The council notices old and powerful vampires.
  if (v.power >= COUNCIL.power && s.character.age - v.turnedAt >= COUNCIL.years) {
    v.council = newCouncil(s, new Rng(mixSeed(s.worldSeed, s.character.birthYear, 91)))
    addLog(s, 'A messenger with a sealed scroll found you at midnight: the Council of Night has noticed you. You may petition for a seat.', 'good')
  }
  return 0
}

// ---------- Events ----------

const ISSUES = [
  { text: 'A young vampire fed in public in Las Vegas and was caught on camera. The council must decide its punishment.', yes: 'Destroy the rogue', no: 'Show mercy' },
  { text: 'The eastern territories are without a master since the old lord fell. Elders want them split.', yes: 'Split them among the elders', no: 'Give them to the young' },
  { text: 'A society of hunters has been burning nests along the coast. The Prince proposes war.', yes: 'Declare war', no: 'Hide and wait' },
  { text: 'An elder wants to turn a famous movie star. Some say it will expose them all.', yes: 'Allow it', no: 'Forbid it' },
]

const issue = (s: GameState) => ISSUES[(s.character.age + (s.vampire?.identities ?? 0)) % ISSUES.length]

export const VAMPIRE_EVENTS: GameEvent[] = [
  {
    id: 'vampire_party',
    minAge: 18,
    once: true,
    weight: 0.03,
    when: (s) => !s.vampire && !s.hunter,
    text: () =>
      "At a party that ran until 4am you met someone pale and beautiful who didn't eat, didn't drink and didn't show up in anyone's photos. On the balcony they whispered: \"I could give you forever.\"",
    choices: [
      {
        label: 'Let them bite you',
        resolve: () => ({
          text: 'A sting, then darkness. You woke the next night hungry, strong and unchanged. You will never grow old.',
          tone: 'neutral',
          apply: (g) => turn(g, 'a stranger at a party'),
        }),
      },
      { label: 'Run', resolve: () => ({ text: 'You ran and never looked back. Some nights you still wonder.', tone: 'neutral' }) },
      {
        label: 'Grab a stake',
        resolve: (_s, rng) =>
          rng.chance(0.5)
            ? {
                text: 'You drove a broken chair leg through its heart. It turned to ash. Your life as a vampire hunter has begun.',
                tone: 'good',
                apply: (g) => void (g.hunter = { since: g.character.age, kills: 1 }),
              }
            : { text: 'It was too fast. It threw you off the balcony and vanished.', tone: 'bad', stats: { health: -30 }, apply: (g) => void (g.hunter = { since: g.character.age, kills: 0 }) },
      },
    ],
  },
  {
    id: 'vampire_turning',
    scheduledOnly: true,
    text: (s) => `${String(s.flags.vampire_offer ?? 'Your sire')} came for you at midnight, as promised. "Last chance to stay mortal."`,
    choices: [
      {
        label: 'Accept the gift',
        resolve: (s) => ({
          text: `${String(s.flags.vampire_offer ?? 'They')} bit you beneath the Circle's estate. You woke with the elders standing over you, smiling. You will never grow old.`,
          tone: 'neutral',
          apply: (g) => turn(g, String(s.flags.vampire_offer ?? 'an elder of the Circle'), 25),
        }),
      },
      { label: 'Stay human', resolve: () => ({ text: 'You said no. They nodded and let you go. The offer will not come again.', tone: 'neutral', apply: (g) => void delete g.flags.vampire_offer }) },
    ],
  },
  {
    id: 'vampire_hunters',
    scheduledOnly: true,
    text: () => '',
    resolve: (s, rng) => {
      const v = s.vampire
      if (!v) return { text: 'Strangers with crossbows came looking for someone else.', tone: 'neutral' }
      if (s.sandbox?.noStaking)
        return {
          text: 'Hunters came for you with stakes and holy water. Every stake splintered against you. They fled into the night.',
          tone: 'neutral',
          apply: (g) => void (g.vampire!.exposure = clamp(g.vampire!.exposure - 20)),
        }
      const guard = Math.max(vampireProtection(s), 0)
      if (new Rng(mixSeed(s.worldSeed, s.character.age, s.rewinds, 41)).next() < guard)
        return {
          text: 'Hunters broke into your home at noon with stakes and holy water. None of them left.',
          tone: 'neutral',
          apply: (g) => void (g.vampire!.exposure = clamp(g.vampire!.exposure - 20)),
        }
      if (rng.chance(0.25)) return { text: 'The hunters found your resting place.', tone: 'bad', death: 'a stake through the heart' }
      return {
        text: 'Hunters burned your house to the ground. You escaped through the cellar, badly hurt.',
        tone: 'bad',
        stats: { health: -45, happiness: -15 },
        apply: (g) => void (g.vampire!.exposure = clamp(g.vampire!.exposure - 30)),
      }
    },
  },
  {
    id: 'council_vote',
    minAge: 18,
    cooldown: 2,
    weight: 1.2,
    when: (s) => (councilOf(s)?.rank ?? 0) >= 1,
    text: (s) => issue(s).text,
    choices: [
      {
        label: 'Vote with the Prince',
        resolve: (s) => ({
          text: `You voted with ${prince(councilOf(s)!)?.name ?? 'the Prince'}. The motion carried and you were thanked.`,
          tone: 'neutral',
          apply: (g) => void (g.vampire!.council!.influence = clamp(g.vampire!.council!.influence + 8)),
        }),
      },
      {
        label: 'Vote against',
        resolve: (s, rng) => {
          const allies = councilOf(s)!.elders.filter((e) => e.ally).length
          return rng.chance(0.25 + allies * 0.15)
            ? { text: 'Your side won the vote. The council remembers who led it.', tone: 'good', apply: (g) => void (g.vampire!.council!.influence = clamp(g.vampire!.council!.influence + 15)) }
            : { text: 'You lost the vote, and the Prince took note of your defiance.', tone: 'bad', apply: (g) => void (g.vampire!.council!.influence = clamp(g.vampire!.council!.influence - 10)) }
        },
      },
      { label: 'Abstain', resolve: () => ({ text: 'You kept your counsel. Nobody can hold it against you.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'council_judgment',
    scheduledOnly: true,
    text: () => 'Too many people have seen too much. The Council of Night summoned you to answer for breaking the first law: never be seen.',
    choices: [
      {
        label: 'Submit to judgment',
        resolve: (s) => ({
          text: 'You knelt. The council took a territory and a heavy fine, and your thrall cleaned up the mess.',
          tone: 'bad',
          money: -Math.min(Math.max(0, s.money), 20_000_000),
          apply: (g) => {
            const v = g.vampire!
            v.exposure = 30
            if (v.council) {
              v.council.territories.pop()
              v.council.influence = clamp(v.council.influence - 20)
            }
          },
        }),
      },
      {
        label: 'Defy them',
        resolve: (_s, rng) =>
          rng.chance(0.4)
            ? {
                text: 'You walked out. Nobody dared stop you, and the council looks weaker for it.',
                tone: 'good',
                apply: (g) => void (g.vampire!.council && (g.vampire!.council.influence = clamp(g.vampire!.council.influence + 10))),
              }
            : _s.sandbox?.noStaking
              ? { text: 'The council sent its enforcers after you. Their stakes splintered against you, and they went back empty-handed.', tone: 'neutral' }
              : { text: 'The council sent its enforcers after you.', tone: 'bad', death: 'the judgment of the Council of Night' },
      },
    ],
  },
]

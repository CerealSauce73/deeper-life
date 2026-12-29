import { CAREERS } from './careers'
import type { GameEvent } from './events'
import { mail } from './inbox'
import { CITIES, cityOf } from './places'
import type { Rng } from './rng'
import { TRAITS } from './social'
import type { GameState, Outcome, Relative, RelationType, Trait } from './types'
import { aOrAn, addLog, clamp, fmtMoney, hisHer, people, spouseOrPartner } from './util'

// ---------- Memories ----------

/** Something big between you and a person. Positive warms them, negative is a grudge. */
export interface Memory {
  text: string
  /** -5 to +5. Fades toward 0 over the years, grudges more slowly. */
  weight: number
  age: number
}

const MAX_MEMORIES = 5

/** Records a memory on someone (from their side: "You skipped my wedding"). */
export function remember(s: GameState, personId: string | undefined, text: string, weight: number) {
  const p = s.family.find((r) => r.id === personId)
  if (!p || !p.alive) return
  const list = (p.memories ??= [])
  // Doing the same thing again deepens the memory instead of adding a copy.
  const same = list.find((m) => m.text === text)
  if (same) {
    same.weight = Math.max(-3, Math.min(3, same.weight + weight * 0.5))
    same.age = s.character.age
    return
  }
  list.push({ text, weight, age: s.character.age })
  // Keep the biggest ones.
  list.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight))
  if (list.length > MAX_MEMORIES) list.length = MAX_MEMORIES
}

/** How the things you've been through together color everything else. */
export const memoryScore = (p: Relative) => (p.memories ?? []).reduce((sum, m) => sum + m.weight, 0)

/** The memories worth showing on someone's row. */
export const topMemories = (p: Relative, n = 2) => [...(p.memories ?? [])].sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight)).slice(0, n)

function fadeMemories(p: Relative) {
  if (!p.memories) return
  for (const m of p.memories) m.weight = m.weight > 0 ? m.weight - 0.34 : m.weight + 0.2
  p.memories = p.memories.filter((m) => Math.abs(m.weight) >= 0.5)
  if (!p.memories.length) delete p.memories
}

// ---------- Romance phases and love languages ----------

export type Phase = 'honeymoon' | 'steady' | 'rocky' | 'on_the_rocks'
export const PHASE_LABELS: Record<Phase, string> = { honeymoon: 'Honeymoon phase', steady: 'Steady', rocky: 'Rocky', on_the_rocks: 'On the rocks' }

export function phaseOf(s: GameState, p: Relative): Phase | null {
  if (p.relation !== 'partner' && p.relation !== 'spouse') return null
  const years = s.character.age - (p.since ?? s.character.age)
  const c = p.closeness + memoryScore(p) * 2
  if (c >= 70 && years <= 2) return 'honeymoon'
  if (c >= 50) return 'steady'
  if (c >= 28) return 'rocky'
  return 'on_the_rocks'
}

export type LoveLanguage = 'words' | 'time' | 'gifts' | 'touch' | 'acts'
export const LOVE_LANGUAGES: Record<LoveLanguage, string> = {
  words: 'Words of affirmation',
  time: 'Quality time',
  gifts: 'Gifts',
  touch: 'Physical touch',
  acts: 'Acts of service',
}
const LANG_IDS = Object.keys(LOVE_LANGUAGES) as LoveLanguage[]

/** Love languages are fixed per person; picked from their id so they never change. */
export function loveLanguage(p: Relative): LoveLanguage {
  const n = [...p.id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0)
  return LANG_IDS[n % LANG_IDS.length]
}

const romantic = (p: Relative) => p.relation === 'partner' || p.relation === 'spouse'
/** Bonus when what you do matches how they feel loved. */
const speaks = (p: Relative, lang: LoveLanguage) => (romantic(p) && loveLanguage(p) === lang ? 1.6 : 1)

// ---------- Conversations ----------

export type Topic = 'chat' | 'deep_talk' | 'joke' | 'compliment' | 'vent' | 'argue' | 'apologize' | 'flirt' | 'advice' | 'past' | 'ask_favor' | 'help_out' | 'date_night' | 'couples_therapy'

export const TOPICS: Record<Topic, { label: string; blurb: string; cost?: number }> = {
  chat: { label: 'Chat', blurb: 'Small talk about nothing much.' },
  deep_talk: { label: 'Deep talk', blurb: 'Life, fears and dreams. Risky with people you barely know.' },
  joke: { label: 'Tell a joke', blurb: 'Funny people love it. Others, maybe.' },
  compliment: { label: 'Compliment', blurb: 'Say something nice.' },
  vent: { label: 'Vent to them', blurb: 'Unload your problems. Good friends help; others get tired of it.' },
  argue: { label: 'Argue', blurb: 'Say what you really think.' },
  apologize: { label: 'Apologize', blurb: 'Try to make up for something.' },
  flirt: { label: 'Flirt', blurb: 'Turn on the charm.' },
  advice: { label: 'Ask for advice', blurb: 'People who have lived more might help.' },
  past: { label: 'Bring up the past', blurb: 'Talk about what happened between you, good or bad.' },
  ask_favor: { label: 'Ask a favor', blurb: 'A job lead or a hand when you need it.' },
  help_out: { label: 'Help out', blurb: 'Do chores, fix things, run errands for them.' },
  date_night: { label: 'Date night ($200)', blurb: 'Dinner and a show, just the two of you.', cost: 200 },
  couples_therapy: { label: 'Couples therapy ($2,500)', blurb: 'For when things are rocky.', cost: 2_500 },
}

/** How each personality takes each topic: added to the odds it goes well. */
const LIKES: Partial<Record<Trait, Partial<Record<Topic, number>>>> = {
  funny: { joke: 0.3, deep_talk: -0.05 },
  kind: { vent: 0.25, apologize: 0.25, argue: -0.1 },
  mean: { compliment: -0.2, joke: -0.15, apologize: -0.2, argue: 0.1 },
  nerdy: { deep_talk: 0.2, advice: 0.15, flirt: -0.1 },
  shy: { flirt: -0.2, deep_talk: 0.1, joke: -0.05 },
  popular: { compliment: 0.25, chat: 0.1, vent: -0.15 },
  rebellious: { argue: 0.15, advice: -0.15 },
  ambitious: { advice: 0.2, ask_favor: 0.1, vent: -0.15 },
  artsy: { deep_talk: 0.2, compliment: 0.1 },
  gossip: { chat: 0.25, past: 0.1 },
  loyal: { past: 0.25, apologize: 0.15, ask_favor: 0.15 },
  athletic: { chat: 0.1, help_out: 0.15 },
}

const TALKABLE: RelationType[] = ['mother', 'father', 'guardian', 'sibling', 'friend', 'partner', 'spouse', 'child', 'grandparent', 'aunt_uncle', 'classmate', 'coworker', 'neighbor', 'grandchild']

/** What you can talk about with this person right now. */
export function topicsFor(s: GameState, p: Relative): Topic[] {
  const me = s.character.age
  if (!p.alive || p.blocked || !TALKABLE.includes(p.relation) || me < 4 || p.age < 3) return []
  const list: Topic[] = ['chat', 'joke', 'compliment']
  if (me >= 10 && p.age >= 10 && p.closeness >= 25) list.push('deep_talk')
  if (me >= 10 && p.closeness >= 35) list.push('vent')
  list.push('argue')
  if ((p.memories ?? []).some((m) => m.weight < 0) || p.closeness < 30) list.push('apologize')
  if (me >= 14 && p.age >= 14 && (romantic(p) || ((p.relation === 'friend' || p.relation === 'classmate' || p.relation === 'coworker' || p.relation === 'neighbor') && !spouseOrPartner(s))))
    list.push('flirt')
  if (p.age >= me + 8 && p.age >= 25) list.push('advice')
  if (p.memories?.length) list.push('past')
  if (me >= 18 && p.age >= 21 && p.closeness >= 50) list.push('ask_favor')
  if (me >= 8 && (romantic(p) || p.relation === 'mother' || p.relation === 'father' || p.relation === 'grandparent')) list.push('help_out')
  if (romantic(p) && me >= 16) {
    list.push('date_night')
    const ph = phaseOf(s, p)
    if (me >= 18 && (ph === 'rocky' || ph === 'on_the_rocks')) list.push('couples_therapy')
  }
  return list
}

/** The odds a topic goes well with someone. */
export function talkOdds(p: Relative, topic: Topic): number {
  const like = (p.trait && LIKES[p.trait]?.[topic]) ?? 0
  const warmth = p.trait ? TRAITS[p.trait].warmth : 0
  return Math.max(0.05, Math.min(0.95, 0.3 + p.closeness / 180 + memoryScore(p) / 40 + like + warmth))
}

const ARGUMENTS = ['money', 'chores', 'politics', 'who forgot whose birthday', 'the in-laws', 'how to raise the kids', 'screen time', 'where to spend the holidays']

export function talk(s: GameState, rng: Rng, personId: string, topic: Topic): Outcome | null {
  const p = s.family.find((r) => r.id === personId)
  if (!p || !topicsFor(s, p).includes(topic)) return null
  const cost = TOPICS[topic].cost ?? 0
  if (cost && s.money < cost) return null
  const name = p.firstName
  const close = (d: number) => ({ [p.id]: Math.round(d) })
  const ok = rng.chance(talkOdds(p, topic))
  switch (topic) {
    case 'chat': {
      if (!ok) return { text: `You made small talk with ${name}. It was a little awkward.`, tone: 'neutral', closenessById: close(1) }
      // Gossips share news about someone else you know.
      const other = p.trait === 'gossip' ? rng.pick(s.family.filter((r) => r.alive && r.id !== p.id && r.relation !== 'child')) : undefined
      if (other) return { text: `${name} told you some juicy gossip about ${other.firstName}. You'll never look at them the same way.`, tone: 'good', closenessById: close(5), stats: { happiness: 2 } }
      return { text: `You and ${name} caught up about ${rng.pick(['work', 'TV shows', 'the weather', 'old friends', 'food', 'sports'])}.`, tone: 'good', closenessById: close(rng.int(3, 6)) }
    }
    case 'deep_talk': {
      if (!ok) return { text: `You tried to open up to ${name}. They changed the subject.`, tone: 'bad', closenessById: close(-3), stats: { happiness: -2 } }
      const reveal = romantic(p) && !p.knowsLanguage
      return {
        text: reveal
          ? `You and ${name} talked until 2am. You learned that what makes them feel loved is ${LOVE_LANGUAGES[loveLanguage(p)].toLowerCase()}.`
          : `You and ${name} had a long, honest talk. You feel closer than ever.`,
        tone: 'good',
        closenessById: close(rng.int(8, 13)),
        stats: { happiness: 3 },
        apply: (g) => {
          const q = g.family.find((r) => r.id === p.id)!
          if (reveal) q.knowsLanguage = true
          if (rng.chance(0.3)) remember(g, p.id, 'That long talk we had', 1.5)
        },
      }
    }
    case 'joke':
      return ok
        ? { text: `${name} laughed so hard at your joke they snorted.`, tone: 'good', closenessById: close(rng.int(4, 8)), stats: { happiness: 2 } }
        : { text: `You told ${name} a joke. Crickets.`, tone: 'neutral', closenessById: close(-2) }
    case 'compliment':
      return ok
        ? {
            text: `You told ${name} ${rng.pick(['they have great taste', 'they look great', "they're really good at what they do", "you're lucky to know them"])}. They lit up.`,
            tone: 'good',
            closenessById: close(rng.int(4, 8) * speaks(p, 'words')),
          }
        : { text: `You complimented ${name}. They asked what you want.`, tone: 'neutral', closenessById: close(0) }
    case 'vent':
      return ok
        ? { text: `You vented to ${name} for an hour. They listened and actually helped.`, tone: 'good', stats: { happiness: 6 }, closenessById: close(3) }
        : { text: `You vented to ${name}. They seemed tired of hearing about it.`, tone: 'bad', stats: { happiness: 1 }, closenessById: close(-5) }
    case 'argue': {
      const about = rng.pick(ARGUMENTS)
      if (ok && rng.chance(0.4)) return { text: `You and ${name} argued about ${about}. You actually changed their mind.`, tone: 'good', closenessById: close(2), stats: { happiness: 3 } }
      const big = rng.chance(0.3)
      return {
        text: big ? `You and ${name} had a screaming match about ${about}.` : `You and ${name} argued about ${about}. Neither of you budged.`,
        tone: 'bad',
        closenessById: close(big ? -12 : -5),
        stats: { happiness: -3 },
        apply: big ? (g) => remember(g, p.id, `The big fight about ${about}`, -2) : undefined,
      }
    }
    case 'apologize': {
      const worst = [...(p.memories ?? [])].filter((m) => m.weight < 0).sort((a, b) => a.weight - b.weight)[0]
      if (!ok)
        return {
          text: worst ? `You apologized to ${name} for "${worst.text.toLowerCase()}". They're not ready to forgive you.` : `You apologized to ${name}. They shrugged.`,
          tone: 'bad',
          closenessById: close(1),
        }
      return {
        text: worst ? `You apologized to ${name} for "${worst.text.toLowerCase()}". They forgave you.` : `You apologized to ${name}. They hugged it out with you.`,
        tone: 'good',
        closenessById: close(rng.int(6, 12)),
        stats: { happiness: 3 },
        apply: (g) => {
          const q = g.family.find((r) => r.id === p.id)!
          if (worst && q.memories) q.memories = q.memories.filter((m) => m.text !== worst.text)
        },
      }
    }
    case 'flirt':
      if (romantic(p)) {
        return ok
          ? { text: `You flirted with ${name} like you just met. They blushed.`, tone: 'good', closenessById: close(rng.int(4, 8) * speaks(p, 'touch')), stats: { happiness: 3 } }
          : { text: `You flirted with ${name}. "Not now, I'm tired."`, tone: 'neutral', closenessById: close(-1) }
      }
      return ok
        ? { text: `You flirted with ${name}, and they flirted right back. You could ask them out.`, tone: 'good', closenessById: close(rng.int(6, 10)), stats: { happiness: 3 } }
        : { text: `You flirted with ${name}. They got weird about it.`, tone: 'bad', closenessById: close(-6), stats: { happiness: -3 } }
    case 'advice': {
      if (!ok) return { text: `${name}'s advice was "back in my day we just dealt with it."`, tone: 'neutral', closenessById: close(2) }
      const work = !!s.job && rng.chance(0.5)
      return {
        text: work ? `${name} gave you great advice about handling your boss.` : `${name} gave you advice you'll remember for years.`,
        tone: 'good',
        closenessById: close(5),
        stats: work ? { happiness: 2 } : { smarts: 2, happiness: 2 },
        performance: work ? 6 : undefined,
      }
    }
    case 'past': {
      const m = topMemories(p, 1)[0]
      if (!m) return null
      if (m.weight > 0) return { text: `You and ${name} laughed about "${m.text.toLowerCase()}". Good times.`, tone: 'good', closenessById: close(rng.int(5, 9)), stats: { happiness: 3 } }
      return ok
        ? {
            text: `You finally talked about "${m.text.toLowerCase()}" with ${name}. It cleared the air.`,
            tone: 'good',
            closenessById: close(8),
            apply: (g) => void (g.family.find((r) => r.id === p.id)!.memories = (g.family.find((r) => r.id === p.id)!.memories ?? []).filter((x) => x.text !== m.text)),
          }
        : { text: `Bringing up "${m.text.toLowerCase()}" with ${name} reopened old wounds.`, tone: 'bad', closenessById: close(-8), stats: { happiness: -4 } }
    }
    case 'ask_favor': {
      const job = p.life?.job
      if (!ok) return { text: `You asked ${name} for a favor. They said they're stretched thin right now.`, tone: 'neutral', closenessById: close(-3) }
      if (job && rng.chance(0.6)) {
        const career = CAREERS.find((c) => c.ladder.some((l) => l.title === job))
        return {
          text: career ? `${name} put in a good word for you where they work. Apply to ${career.name} soon.` : `${name} introduced you to a few people from work.`,
          tone: 'good',
          closenessById: close(-1),
          flags: career ? { [`referral_${career.id}`]: s.character.age } : undefined,
        }
      }
      const amount = Math.min(5_000, Math.max(300, Math.round(((p.life?.wealth ?? 20_000) * 0.05) / 100) * 100))
      return {
        text: `${name} lent you ${fmtMoney(amount)}, no questions asked.`,
        tone: 'good',
        money: amount,
        closenessById: close(-2),
        apply: (g) => remember(g, p.id, `I lent you ${fmtMoney(amount)}`, -0.5),
      }
    }
    case 'help_out':
      return {
        text: `You ${rng.pick(['cleaned the whole house for', 'fixed the leaky sink for', 'did the grocery run for', 'cooked dinner for'])} ${name}.`,
        tone: 'good',
        closenessById: close(rng.int(4, 8) * speaks(p, 'acts')),
        stats: { happiness: 1 },
      }
    case 'date_night':
      return ok
        ? { text: `You and ${name} had a perfect date night.`, tone: 'good', money: -cost, closenessById: close(rng.int(6, 10) * speaks(p, 'time')), stats: { happiness: 5 } }
        : { text: `Date night with ${name} was fine. You both checked your phones a lot.`, tone: 'neutral', money: -cost, closenessById: close(2) }
    case 'couples_therapy': {
      const works = rng.chance(0.55 + p.closeness / 200)
      return works
        ? {
            text: `Couples therapy with ${name} helped. You're both trying again.`,
            tone: 'good',
            money: -cost,
            closenessById: close(rng.int(12, 20)),
            stats: { happiness: 4 },
            apply: (g) => {
              const q = g.family.find((r) => r.id === p.id)!
              // Therapy softens the worst grudges.
              for (const m of q.memories ?? []) if (m.weight < 0) m.weight = m.weight / 2
            },
          }
        : { text: `Couples therapy with ${name} turned into a fight in the parking lot.`, tone: 'bad', money: -cost, closenessById: close(-6), stats: { happiness: -4 } }
    }
  }
}

// ---------- NPCs with their own lives ----------

/** What's going on in someone else's life, as far as you know. */
export interface NpcLife {
  job?: string
  /** Rough savings. */
  wealth?: number
  married?: string
  kids?: number
  city?: string
  /** Retired from work. */
  retired?: boolean
}

const NOTABLE: RelationType[] = ['mother', 'father', 'sibling', 'friend', 'child', 'aunt_uncle', 'grandparent']
const NEWS_ODDS = 0.14
const SPOUSE_NAMES = ['Sam', 'Alex', 'Jordan', 'Taylor', 'Morgan', 'Riley', 'Casey', 'Jamie', 'Avery', 'Quinn', 'Drew', 'Reese']
const ILLNESSES = ['a heart condition', 'cancer', 'diabetes', 'a bad back', 'pneumonia']

const lifeOf = (p: Relative): NpcLife => (p.life ??= {})
const label = (p: Relative) =>
  p.relation === 'mother'
    ? 'Your mom'
    : p.relation === 'father'
      ? 'Your dad'
      : p.relation === 'child'
        ? `Your ${p.gender === 'male' ? 'son' : 'daughter'} ${p.firstName}`
        : p.relation === 'sibling'
          ? `Your ${p.gender === 'male' ? 'brother' : 'sister'} ${p.firstName}`
          : p.firstName

/** Start adults off with a life that makes sense for their age. */
function seedLife(p: Relative, rng: Rng) {
  if (p.life || p.age < 18) return
  const l = lifeOf(p)
  if (p.age >= 22 && p.age < 67 && rng.chance(0.8)) l.job = rng.pick(CAREERS.filter((c) => !c.hidden && !c.partTime)).ladder[0].title
  if (p.age >= 67) l.retired = true
  l.wealth = Math.round(rng.int(0, 40) * 1000 * Math.max(1, (p.age - 18) / 8))
}

/** Yearly news from the people you know: jobs, weddings, babies, moves, illnesses, luck. */
export function npcTick(s: GameState, rng: Rng) {
  if (s.character.age < 8) return
  for (const p of s.family) {
    if (!p.alive || !NOTABLE.includes(p.relation)) continue
    if (p.relation === 'child' && p.age < 18) continue
    fadeMemories(p)
    seedLife(p, rng)
    if (p.age < 18 || !rng.chance(NEWS_ODDS * (p.closeness >= 50 ? 1.3 : 0.8))) continue
    const l = lifeOf(p)
    const who = label(p)
    const career = CAREERS.find((c) => c.ladder.some((x) => x.title === l.job))
    const options: { weight: number; run: () => void }[] = []
    if (!l.job && !l.retired && p.age >= 18 && p.age < 65) {
      options.push({
        weight: 3,
        run: () => {
          const c = rng.pick(CAREERS.filter((x) => !x.hidden && !x.partTime))
          l.job = c.ladder[0].title
          news(s, p, `${who} got a job`, `${who} just started as ${aOrAn(l.job)}.`, 'good')
        },
      })
    }
    if (career && l.job) {
      const i = career.ladder.findIndex((x) => x.title === l.job)
      if (i < career.ladder.length - 1)
        options.push({
          weight: 2,
          run: () => {
            l.job = career.ladder[i + 1].title
            l.wealth = (l.wealth ?? 0) + rng.int(5, 30) * 1000
            news(s, p, `${who} got promoted`, `${who} was promoted to ${l.job}!`, 'good')
          },
        })
      options.push({
        weight: 0.8,
        run: () => {
          news(s, p, `${who} lost ${hisHer(p)} job`, `${who} was laid off from ${hisHer(p)} job as ${aOrAn(l.job ?? 'worker')}.`, 'bad')
          delete l.job
          if (p.closeness >= 40 && s.money >= 2_000) s.scheduled.push({ eventId: 'npc_needs_help', atAge: s.character.age })
          s.flags.npc_focus = p.id
        },
      })
    }
    if (l.job && p.age >= 62 && !l.retired)
      options.push({
        weight: 3,
        run: () => {
          l.retired = true
          news(s, p, `${who} retired`, `${who} retired after years as ${aOrAn(l.job ?? 'worker')}. There was cake.`, 'good')
          delete l.job
        },
      })
    if (!l.married && p.age >= 21 && p.age <= 55 && p.relation !== 'mother' && p.relation !== 'father')
      options.push({
        weight: 1.5,
        run: () => {
          l.married = rng.pick(SPOUSE_NAMES)
          news(s, p, `${who} got married`, `${who} married ${l.married}. ${p.closeness >= 50 ? 'You were there to see it.' : "You weren't invited."}`, 'good')
          if (p.closeness < 50) remember(s, p.id, "I didn't invite you to my wedding", -0.5)
        },
      })
    if (l.married && p.age >= 23 && p.age <= 44 && (l.kids ?? 0) < 4 && p.relation !== 'child')
      options.push({
        weight: 1.5,
        run: () => {
          l.kids = (l.kids ?? 0) + 1
          news(s, p, `${who} had a baby`, `${who} and ${l.married} had a ${rng.pick(['baby boy', 'baby girl'])}!`, 'good')
        },
      })
    options.push({
      weight: 1,
      run: () => {
        // Most people stay in their own country.
        const home = cityOf(s).country
        const all = Object.values(CITIES)
        const local = all.filter((c) => c.country === home)
        const cities = local.length && rng.chance(0.85) ? local : all
        const c = cities.length ? rng.pick(cities).name : 'another city'
        if (l.city === c) return
        l.city = c
        news(s, p, `${who} moved`, p.relation === 'mother' || p.relation === 'father' ? `${who} is selling the house and moving to ${c}.` : `${who} packed up and moved to ${c}.`, 'neutral')
      },
    })
    if (p.age >= 50)
      options.push({
        weight: 0.8 + (p.age - 50) / 20,
        run: () => {
          const ill = rng.pick(ILLNESSES)
          news(s, p, `${who} is sick`, `${who} was diagnosed with ${ill}.`, 'bad')
          s.flags.npc_focus = p.id
          s.flags.npc_illness = ill
          if (p.closeness >= 30) s.scheduled.push({ eventId: 'npc_sick', atAge: s.character.age })
        },
      })
    options.push({
      weight: 0.4,
      run: () => {
        const amount = rng.int(1, 40) * 5_000
        l.wealth = (l.wealth ?? 0) + amount
        news(
          s,
          p,
          `Good news from ${p.firstName}`,
          `${who} ${rng.pick(['won a radio contest', `sold ${hisHer(p)} side business`, 'got a big bonus', 'won a small lottery prize'])}: ${fmtMoney(amount)}.`,
          'good',
        )
      },
    })
    const pick = rng.weighted(options.map((o) => ({ item: o, weight: o.weight })))
    pick?.run()
  }
}

function news(s: GameState, p: Relative, subject: string, body: string, tone: 'good' | 'bad' | 'neutral') {
  mail(s, `${p.firstName} ${p.lastName}`, subject, body, tone)
  if (p.closeness >= 60 || p.relation === 'mother' || p.relation === 'father' || p.relation === 'child' || p.relation === 'sibling') addLog(s, body, tone)
}

/** A short line about someone's own life, for their row. */
export function lifeLine(p: Relative, skipJob = false): string {
  const l = p.life
  if (!l) return ''
  return [!skipJob && l.job, !skipJob && l.retired && 'retired', l.married && `married to ${l.married}`, l.kids && `${l.kids} kid${l.kids > 1 ? 's' : ''}`, l.city && `lives in ${l.city}`]
    .filter(Boolean)
    .join(' · ')
}

/** Built on first use: careers.ts and this file import each other. */
let jobs: string[] | undefined
const JOBS = () => (jobs ??= CAREERS.filter((c) => !c.hidden && !c.partTime).map((c) => c.ladder[Math.min(1, c.ladder.length - 1)].title))
const hashOf = (t: string) => [...t].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 100_000, 7)

/** What someone does for a living, as far as you know. Adults with no news yet get a steady job. */
export function jobLabel(s: GameState, p: Relative): string {
  if (!p.alive) return ''
  if (p.workAt) {
    const b = s.businesses.find((x) => x.id === p.workAt!.businessId)
    return `${p.workAt.role.toUpperCase()} of ${b?.name ?? 'your company'}`
  }
  if (p.life?.job) return p.life.job
  if (p.life?.retired || p.age >= 67) return 'Retired'
  if (p.age < 5) return ''
  if (p.age < 18) return 'In school'
  if (p.relation === 'partner' || p.relation === 'spouse' ? !p.income : p.life && p.age < 65) return p.age < 22 ? 'College student' : 'Out of work'
  if (p.age < 22) return 'College student'
  return JOBS()[hashOf(p.id) % JOBS().length]
}

export const genderLabel = (p: Relative) => (p.age < 18 ? (p.gender === 'male' ? 'Boy' : 'Girl') : p.gender === 'male' ? 'Man' : 'Woman')

// ---------- Aging parents ----------

export type Care = 'with_you' | 'home'
export const CARE_HOME_COST = 60_000

/** Yearly cost and strain of caring for parents. */
export function careTick(s: GameState): number {
  let cost = 0
  for (const p of people(s, 'mother', 'father')) {
    if (p.care === 'home') cost += CARE_HOME_COST
    if (p.care === 'with_you') {
      s.stats.happiness = clamp(s.stats.happiness - 1)
      p.closeness = clamp(p.closeness + 2)
    }
  }
  return cost
}

// ---------- Events ----------

const focusPerson = (s: GameState) => s.family.find((r) => r.id === (s.flags.focus ?? s.flags.npc_focus))
const fname = (s: GameState) => focusPerson(s)?.firstName ?? 'They'
const fid = (s: GameState) => focusPerson(s)?.id ?? ''
const teen = (min: number, max: number) => (s: GameState) => people(s, 'child').some((c) => c.age >= min && c.age <= max && c.kid?.custody !== 'ex')
const pickTeen = (min: number, max: number) => (s: GameState, rng: Rng) => {
  const list = people(s, 'child').filter((c) => c.age >= min && c.age <= max && c.kid?.custody !== 'ex')
  return list.length ? rng.pick(list).id : undefined
}
const partnerFocus = (s: GameState) => spouseOrPartner(s)?.id
const kidGrades = (id: string, d: number) => (g: GameState) => {
  const c = g.family.find((r) => r.id === id)
  if (c?.kid) c.kid.grades = clamp(c.kid.grades + d)
}

export const BOND_EVENTS: GameEvent[] = [
  {
    id: 'npc_needs_help',
    scheduledOnly: true,
    checkWhen: true,
    when: (s) => !!focusPerson(s) && s.money >= 2_000,
    focus: (s) => s.flags.npc_focus as string,
    text: (s) =>
      `${fname(s)} lost ${focusPerson(s) ? hisHer(focusPerson(s)!) : 'their'} job and is behind on rent. ${focusPerson(s)?.gender === 'male' ? 'He asks' : focusPerson(s)?.gender === 'female' ? 'She asks' : 'They ask'} if you can help with $2,000.`,
    choices: [
      {
        label: 'Send the money',
        resolve: (s) => ({ text: `You sent ${fname(s)} $2,000.`, tone: 'good', money: -2_000, closenessById: { [fid(s)]: 10 }, apply: (g) => remember(g, fid(s), 'You helped when I lost my job', 3) }),
      },
      {
        label: 'Offer your couch instead',
        resolve: (s) => ({
          text: `${fname(s)} slept on your couch for a month.`,
          tone: 'neutral',
          stats: { happiness: -2 },
          closenessById: { [fid(s)]: 6 },
          apply: (g) => remember(g, fid(s), 'You let me stay with you', 2),
        }),
      },
      {
        label: 'Say no',
        resolve: (s) => ({ text: `You told ${fname(s)} you can't help.`, tone: 'bad', closenessById: { [fid(s)]: -8 }, apply: (g) => remember(g, fid(s), "You didn't help when I lost my job", -2) }),
      },
    ],
  },
  {
    id: 'npc_sick',
    scheduledOnly: true,
    checkWhen: true,
    when: (s) => !!focusPerson(s),
    focus: (s) => s.flags.npc_focus as string,
    text: (s) => `${fname(s)} was diagnosed with ${s.flags.npc_illness ?? 'an illness'}. What do you do?`,
    choices: [
      {
        label: 'Visit them often',
        resolve: (s) => ({
          text: `You were by ${fname(s)}'s side through treatment.`,
          tone: 'good',
          stats: { happiness: -2 },
          closenessById: { [fid(s)]: 12 },
          apply: (g) => remember(g, fid(s), 'You were there when I was sick', 3),
        }),
      },
      {
        label: 'Help pay the bills ($10,000)',
        resolve: (s) =>
          s.money < 10_000
            ? { text: "You wanted to help with the bills, but you couldn't afford it.", tone: 'bad', closenessById: { [fid(s)]: 2 } }
            : {
                text: `You paid $10,000 toward ${fname(s)}'s medical bills.`,
                tone: 'good',
                money: -10_000,
                closenessById: { [fid(s)]: 10 },
                apply: (g) => remember(g, fid(s), 'You paid my hospital bills', 3),
              },
      },
      { label: 'Send a card', resolve: (s) => ({ text: `You sent ${fname(s)} a get-well card.`, tone: 'neutral', closenessById: { [fid(s)]: 1 } }) },
    ],
  },
  {
    id: 'friend_asks_favor',
    minAge: 18,
    cooldown: 4,
    weight: 0.6,
    when: (s) => people(s, 'friend', 'sibling').some((p) => p.closeness >= 40),
    focus: (s, rng) => rng.pick(people(s, 'friend', 'sibling').filter((p) => p.closeness >= 40)).id,
    text: (s) => `${fname(s)} asks you to help them move this weekend. You had plans.`,
    choices: [
      {
        label: 'Help them move',
        resolve: (s) => ({
          text: `You carried ${fname(s)}'s couch up four flights of stairs.`,
          tone: 'good',
          stats: { health: -1 },
          closenessById: { [fid(s)]: 8 },
          apply: (g) => remember(g, fid(s), 'You helped me move', 1.5),
        }),
      },
      { label: 'Pay for movers ($800)', resolve: (s) => ({ text: `You hired movers for ${fname(s)}.`, tone: 'good', money: -800, closenessById: { [fid(s)]: 5 } }) },
      {
        label: 'Make an excuse',
        resolve: (s) => ({ text: `You told ${fname(s)} you were sick.`, tone: 'neutral', closenessById: { [fid(s)]: -5 }, apply: (g) => remember(g, fid(s), 'You bailed when I moved', -1) }),
      },
    ],
  },
  {
    id: 'partner_jealous',
    minAge: 16,
    cooldown: 4,
    weight: 0.6,
    when: (s) => !!spouseOrPartner(s) && people(s, 'friend', 'coworker').some((p) => p.closeness >= 50),
    focus: partnerFocus,
    text: (s) => `${fname(s)} is jealous of how much time you spend with ${people(s, 'friend', 'coworker').filter((p) => p.closeness >= 50)[0]?.firstName ?? 'your friends'}.`,
    choices: [
      {
        label: 'Reassure them',
        resolve: (s, rng) =>
          rng.chance(0.65)
            ? { text: `You reassured ${fname(s)}. They calmed down.`, tone: 'good', closenessById: { [fid(s)]: 4 } }
            : { text: `${fname(s)} didn't believe you.`, tone: 'bad', closenessById: { [fid(s)]: -6 } },
      },
      { label: 'Spend less time with friends', resolve: (s) => ({ text: 'You pulled back from your friends.', tone: 'neutral', closenessById: { [fid(s)]: 6 }, closeness: { friend: -8 } }) },
      {
        label: '"That\'s your problem"',
        resolve: (s) => ({ text: `You told ${fname(s)} to get over it.`, tone: 'bad', closenessById: { [fid(s)]: -12 }, apply: (g) => remember(g, fid(s), 'You brushed off my feelings', -2) }),
      },
    ],
  },
  {
    id: 'couple_fight',
    minAge: 18,
    cooldown: 2,
    weight: 1.2,
    when: (s) => {
      const p = spouseOrPartner(s)
      const ph = p && phaseOf(s, p)
      return ph === 'rocky' || ph === 'on_the_rocks'
    },
    focus: partnerFocus,
    text: (s) => `You and ${fname(s)} are fighting about ${people(s, 'child').length ? 'how to raise the kids' : s.money < 5_000 ? 'money' : 'the in-laws'} again.`,
    choices: [
      {
        label: 'Hear them out',
        resolve: (s, rng) =>
          rng.chance(0.6)
            ? { text: `You listened. ${fname(s)} felt heard for the first time in a while.`, tone: 'good', closenessById: { [fid(s)]: 8 } }
            : { text: 'You listened, but it turned into round two.', tone: 'bad', closenessById: { [fid(s)]: -3 } },
      },
      { label: 'Suggest couples therapy', resolve: (s) => ({ text: `${fname(s)} agreed to try therapy. You can book it from the People tab.`, tone: 'neutral', closenessById: { [fid(s)]: 3 } }) },
      {
        label: 'Storm out',
        resolve: (s) => ({
          text: "You slammed the door and stayed at a friend's.",
          tone: 'bad',
          stats: { happiness: -4 },
          closenessById: { [fid(s)]: -10 },
          apply: (g) => remember(g, fid(s), 'The night you walked out', -2),
        }),
      },
    ],
  },
  {
    id: 'honeymoon_glow',
    minAge: 16,
    cooldown: 3,
    weight: 0.5,
    when: (s) => {
      const p = spouseOrPartner(s)
      return !!p && phaseOf(s, p) === 'honeymoon'
    },
    focus: partnerFocus,
    text: () => '',
    resolve: (s) => ({ text: `You and ${fname(s)} can't keep your hands off each other. Your friends are sick of it.`, tone: 'good', stats: { happiness: 4 }, closenessById: { [fid(s)]: 3 } }),
  },

  // ---------- Teen drama ----------
  {
    id: 'kid_sneaks_out',
    minAge: 30,
    cooldown: 3,
    when: teen(14, 17),
    focus: pickTeen(14, 17),
    text: (s) => `You caught ${fname(s)} sneaking back in through the window at 3am.`,
    choices: [
      {
        label: 'Ground them for a month',
        resolve: (s) => ({
          text: `${fname(s)} is grounded. They're furious.`,
          tone: 'neutral',
          closenessById: { [fid(s)]: -8 },
          apply: (g) => {
            const c = g.family.find((r) => r.id === fid(s))
            if (c?.kid) c.kid.spoiled = clamp(c.kid.spoiled - 10)
          },
        }),
      },
      {
        label: 'Have a calm talk',
        resolve: (s, rng) =>
          rng.chance(0.6)
            ? { text: `${fname(s)} admitted they were at a party. You worked out a curfew together.`, tone: 'good', closenessById: { [fid(s)]: 6 } }
            : { text: `${fname(s)} rolled their eyes through the whole talk.`, tone: 'neutral', closenessById: { [fid(s)]: -2 } },
      },
      {
        label: "Pretend you didn't see",
        resolve: (s) => ({
          text: 'You went back to bed.',
          tone: 'neutral',
          apply: (g) => {
            const c = g.family.find((r) => r.id === fid(s))
            if (c?.kid) c.kid.spoiled = clamp(c.kid.spoiled + 10)
          },
        }),
      },
    ],
  },
  {
    id: 'kid_first_car',
    minAge: 32,
    cooldown: 2,
    when: (s) => teen(16, 17)(s) && !people(s, 'child').every((c) => s.flags[`kid_car_${c.id}`]),
    focus: (s, rng) => {
      const list = people(s, 'child').filter((c) => c.age >= 16 && c.age <= 17 && !s.flags[`kid_car_${c.id}`])
      return list.length ? rng.pick(list).id : undefined
    },
    text: (s) => `${fname(s)} just got their license and wants a car.`,
    choices: [
      {
        label: 'A new car ($28,000)',
        resolve: (s) => ({
          text: `You bought ${fname(s)} a brand new car. They screamed.`,
          tone: 'good',
          money: -28_000,
          closenessById: { [fid(s)]: 12 },
          flags: { [`kid_car_${fid(s)}`]: true },
          apply: (g) => {
            const c = g.family.find((r) => r.id === fid(s))
            if (c?.kid) c.kid.spoiled = clamp(c.kid.spoiled + 12)
          },
        }),
      },
      {
        label: 'A used beater ($4,000)',
        resolve: (s) => ({ text: `${fname(s)} got a 15-year-old sedan. It runs.`, tone: 'good', money: -4_000, closenessById: { [fid(s)]: 5 }, flags: { [`kid_car_${fid(s)}`]: true } }),
      },
      {
        label: 'They can save up',
        resolve: (s) => ({
          text: `You told ${fname(s)} to get a job and save.`,
          tone: 'neutral',
          closenessById: { [fid(s)]: -4 },
          flags: { [`kid_car_${fid(s)}`]: true },
          apply: (g) => {
            const c = g.family.find((r) => r.id === fid(s))
            if (c?.kid) c.kid.spoiled = clamp(c.kid.spoiled - 8)
          },
        }),
      },
    ],
  },
  {
    id: 'kid_first_date',
    minAge: 28,
    cooldown: 3,
    weight: 0.7,
    when: teen(14, 17),
    focus: pickTeen(14, 17),
    text: (s) => `${fname(s)} has a first date this weekend and is nervous.`,
    choices: [
      { label: 'Give them advice', resolve: (s) => ({ text: `You gave ${fname(s)} your best dating advice. They said it was "cringe" but used it.`, tone: 'good', closenessById: { [fid(s)]: 5 } }) },
      {
        label: 'Embarrass them',
        resolve: (s) => ({
          text: `You showed ${fname(s)}'s date their baby photos.`,
          tone: 'neutral',
          stats: { happiness: 3 },
          closenessById: { [fid(s)]: -6 },
          apply: (g) => remember(g, fid(s), 'You showed my date my baby pictures', -1),
        }),
      },
      { label: 'Forbid it', resolve: (s) => ({ text: `You said no dating until 18. ${fname(s)} slammed their door.`, tone: 'bad', closenessById: { [fid(s)]: -10 } }) },
    ],
  },
  {
    id: 'kid_college_choice',
    minAge: 34,
    cooldown: 1,
    when: (s) => people(s, 'child').some((c) => c.age === 17 && !s.flags[`kid_college_${c.id}`]),
    focus: (s) => people(s, 'child').find((c) => c.age === 17 && !s.flags[`kid_college_${c.id}`])?.id,
    text: (s) => {
      const c = focusPerson(s)
      const g = c?.kid?.grades ?? 60
      return `${fname(s)} is a senior. ${g >= 80 ? 'With grades like theirs, they got into a top university.' : g >= 55 ? 'They got into the state university.' : 'Their grades are shaky, but the community college said yes.'} They want your take.`
    },
    choices: [
      { label: 'Go for it', resolve: (s) => ({ text: `${fname(s)} is off to college in the fall.`, tone: 'good', closenessById: { [fid(s)]: 5 }, flags: { [`kid_college_${fid(s)}`]: 'college' } }) },
      {
        label: 'Take a gap year',
        resolve: (s) => ({ text: `${fname(s)} is taking a year to travel and work.`, tone: 'neutral', closenessById: { [fid(s)]: 3 }, flags: { [`kid_college_${fid(s)}`]: 'gap' } }),
      },
      {
        label: 'Push the family business or trade',
        resolve: (s) => ({
          text: `You talked ${fname(s)} into learning a trade. They're not thrilled.`,
          tone: 'neutral',
          closenessById: { [fid(s)]: -5 },
          flags: { [`kid_college_${fid(s)}`]: 'trade' },
        }),
      },
    ],
  },
  {
    id: 'kid_test_cheat',
    minAge: 28,
    cooldown: 4,
    weight: 0.5,
    when: teen(10, 17),
    focus: pickTeen(10, 17),
    text: (s) => `${fname(s)}'s teacher called: they were caught cheating on a test.`,
    choices: [
      {
        label: 'Back the teacher',
        resolve: (s) => ({ text: `You backed the teacher. ${fname(s)} retook the test and passed honestly.`, tone: 'good', closenessById: { [fid(s)]: -4 }, apply: kidGrades(fid(s), 3) }),
      },
      {
        label: 'Defend your kid',
        resolve: (s) => ({
          text: `You stormed the principal's office. ${fname(s)} got off.`,
          tone: 'neutral',
          closenessById: { [fid(s)]: 6 },
          apply: (g) => {
            const c = g.family.find((r) => r.id === fid(s))
            if (c?.kid) c.kid.spoiled = clamp(c.kid.spoiled + 10)
          },
        }),
      },
    ],
  },

  // ---------- Aging parents ----------
  {
    id: 'parent_care_strain',
    minAge: 35,
    cooldown: 4,
    weight: 0.8,
    when: (s) => people(s, 'mother', 'father').some((p) => p.care === 'with_you'),
    focus: (s) => people(s, 'mother', 'father').find((p) => p.care === 'with_you')?.id,
    text: (s) => `Caring for ${fname(s)} at home is wearing you down. ${spouseOrPartner(s) ? `${spouseOrPartner(s)!.firstName} is struggling too.` : ''}`,
    choices: [
      {
        label: 'Keep going',
        resolve: (s) => ({
          text: `You kept caring for ${fname(s)}. It's hard, but it matters.`,
          tone: 'neutral',
          stats: { happiness: -4, health: -2 },
          closenessById: { [fid(s)]: 6 },
          apply: (g) => remember(g, fid(s), 'You took care of me at home', 2),
        }),
      },
      {
        label: `Move them to a care home (${fmtMoney(CARE_HOME_COST)}/yr)`,
        resolve: (s) => ({
          text: `You moved ${fname(s)} into a care home.`,
          tone: 'neutral',
          closenessById: { [fid(s)]: -4 },
          apply: (g) => void (g.family.find((r) => r.id === fid(s))!.care = 'home'),
        }),
      },
      {
        label: 'Hire a home nurse ($30,000)',
        resolve: (s) =>
          s.money < 30_000
            ? { text: "You couldn't afford a nurse.", tone: 'bad', stats: { happiness: -2 } }
            : { text: 'A nurse comes by every day now. Everyone can breathe.', tone: 'good', money: -30_000, stats: { happiness: 4 } },
      },
    ],
  },
]

// ---------- Actions ----------

export type BondAction = { type: 'talk'; personId: string; topic: Topic } | { type: 'parent_care'; personId: string; care: Care | 'none' }
export const BOND_TYPES = ['talk', 'parent_care']

export function bondAction(s: GameState, rng: Rng, a: BondAction): Outcome | null {
  if (a.type === 'talk') return talk(s, rng, a.personId, a.topic)
  const p = s.family.find((r) => r.id === a.personId && (r.relation === 'mother' || r.relation === 'father') && r.alive)
  if (!p || p.age < 70 || (p.care ?? 'none') === a.care) return null
  const name = p.firstName
  if (a.care === 'home')
    return {
      text: `You moved ${name} into a care home (${fmtMoney(CARE_HOME_COST)} a year).`,
      tone: 'neutral',
      closenessById: { [p.id]: -2 },
      apply: (g) => void (g.family.find((r) => r.id === p.id)!.care = 'home'),
    }
  if (a.care === 'with_you')
    return {
      text: `${name} moved in with you.`,
      tone: 'good',
      closenessById: { [p.id]: 10 },
      closeness: { spouse: -3 },
      apply: (g) => {
        g.family.find((r) => r.id === p.id)!.care = 'with_you'
        remember(g, p.id, 'You took me in', 2.5)
      },
    }
  return {
    text: `${name} is on their own again.`,
    tone: 'neutral',
    closenessById: { [p.id]: -10 },
    apply: (g) => {
      delete g.family.find((r) => r.id === p.id)!.care
      remember(g, p.id, 'You left me to manage alone', -2)
    },
  }
}

export const bondKey = (a: BondAction): string | null => (a.type === 'talk' ? `talk:${a.topic}:${a.personId}` : `care:${a.personId}`)

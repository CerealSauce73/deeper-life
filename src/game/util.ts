import { randomFirstName, randomLastName } from './names'
import type { Rng } from './rng'
import type { GameState, Gender, Relative, RelationType, Tone } from './types'

export const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(n)))

export const fmtMoney = (n: number) => (n < 0 ? '-' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('en-US')

/** "a plumber", "an EMT": the article for a job title or noun. */
export const aOrAn = (word: string) => `${/^([aeiou]|[AEIOU]|(EMT|MBA|RN|LPN|HR|FBI|MRI|SAT|LLC|NFL|NBA|NHL|MLB|F|S|X|M|N|R|L|H)\b)/.test(word) && !/^(Uni|Use|Usu|Eu|One)/i.test(word) ? 'an' : 'a'} ${word}`

/** His, her or their, from someone's gender. */
export const hisHer = (p: { gender: string }) => (p.gender === 'male' ? 'his' : p.gender === 'female' ? 'her' : 'their')

/** "1 year", "3 years". */
export const yearsText = (n: number) => `${n} year${n === 1 ? '' : 's'}`

export function addLog(s: GameState, text: string, tone: Tone = 'neutral') {
  s.log.push({ age: s.character.age, text, tone })
}

export function newId(s: GameState, prefix: string): string {
  s.nextId += 1
  return `${prefix}${s.nextId}`
}

/** Yearly payment that pays off `principal` over `years` at `rate`. */
export function annuityPayment(principal: number, rate: number, years: number): number {
  if (rate === 0) return Math.ceil(principal / years)
  return Math.ceil((principal * rate) / (1 - Math.pow(1 + rate, -years)))
}

export function people(s: GameState, ...relations: RelationType[]): Relative[] {
  return s.family.filter((r) => r.alive && relations.includes(r.relation))
}

export const spouseOrPartner = (s: GameState) => people(s, 'spouse', 'partner')[0]

export interface PersonOptions {
  gender?: Gender
  age?: number
  lastName?: string
  closeness?: number
  income?: number
}

/** Creates someone new in the player's life and adds them to `family`. */
export function createPerson(s: GameState, rng: Rng, relation: RelationType, o: PersonOptions = {}): Relative {
  const gender = o.gender ?? rng.pick<Gender>(['male', 'female'])
  const p: Relative = {
    id: newId(s, 'p'),
    firstName: randomFirstName(rng, gender),
    lastName: o.lastName ?? randomLastName(rng),
    gender,
    age: o.age ?? s.character.age,
    alive: true,
    relation,
    closeness: o.closeness ?? rng.int(45, 75),
    since: s.character.age,
  }
  if (o.income !== undefined) p.income = o.income
  s.family.push(p)
  return p
}

/** Who a character dates unless the player picks otherwise. */
export const datingDefault = (g: Gender): Gender => (g === 'male' ? 'female' : 'male')

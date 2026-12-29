import { Rng } from './rng'
import { randomFirst, randomLast } from './nameIdeas'
import { REAL_OPEN, REAL_WOMEN, expected, newStyle, worldRank, type ChessRatings, type ChessStyle, type ChessTitle } from './chess'

// ---------- The chess world: a FIDE-style list of real and made-up players, rated game by game ----------
// About 1,700 players: the top of the open list, the top women, and the best kids at every age from 7 to 17.
// The list is stored by column (ids and ratings) so years that didn't change a player share him, and every
// year's ratings are kept as history.

export interface ChessPerson {
  id: number
  name: string
  fed: string
  born: number
  female?: boolean
  /** How strong they'll become at their best, and when. */
  pk: number
  pa: number
  st: ChessStyle
  real?: boolean
}

export interface ChessList {
  year: number
  people: Record<number, ChessPerson>
  /** Active players and their classical ratings, side by side. */
  ids: number[]
  cl: number[]
  /** Best classical rating each active player ever reached (titles follow it). */
  best: number[]
  /** Every past year's list. */
  hist: { year: number; ids: number[]; cl: number[] }[]
  /** Notable players who stopped playing. */
  retired: number[]
  next: number
}

export const FEDS: Record<string, string> = {
  USA: 'United States', IND: 'India', CHN: 'China', RUS: 'Russia', UKR: 'Ukraine', GER: 'Germany', FRA: 'France', ESP: 'Spain', POL: 'Poland', NED: 'Netherlands',
  HUN: 'Hungary', AZE: 'Azerbaijan', ARM: 'Armenia', IRI: 'Iran', UZB: 'Uzbekistan', ENG: 'England', CZE: 'Czechia', ISR: 'Israel', SRB: 'Serbia', NOR: 'Norway',
  VIE: 'Vietnam', ARG: 'Argentina', PER: 'Peru', KAZ: 'Kazakhstan', GEO: 'Georgia', ROU: 'Romania', CRO: 'Croatia', SWE: 'Sweden', CAN: 'Canada', TUR: 'Türkiye',
  CUB: 'Cuba', ITA: 'Italy', BRA: 'Brazil', SUI: 'Switzerland',
}
const FED_WEIGHT: [string, number][] = [
  ['RUS', 12], ['IND', 11], ['USA', 8], ['CHN', 6], ['UKR', 5], ['GER', 6], ['FRA', 4], ['ESP', 4], ['POL', 4], ['NED', 3], ['HUN', 3], ['AZE', 3], ['ARM', 3], ['IRI', 3], ['UZB', 3],
  ['ENG', 3], ['CZE', 3], ['ISR', 2], ['SRB', 2], ['NOR', 1], ['VIE', 2], ['ARG', 2], ['PER', 2], ['KAZ', 2], ['GEO', 2], ['ROU', 2], ['CRO', 1], ['SWE', 1], ['CAN', 2], ['TUR', 2],
  ['CUB', 1], ['ITA', 2], ['BRA', 1],
]
const REAL_FED: Record<string, string> = {
  'Magnus Carlsen': 'NOR', 'Hikaru Nakamura': 'USA', 'Fabiano Caruana': 'USA', 'Arjun Erigaisi': 'IND', 'R Praggnanandhaa': 'IND', 'Vincent Keymer': 'GER', 'Gukesh Dommaraju': 'IND',
  'Alireza Firouzja': 'FRA', 'Nodirbek Abdusattorov': 'UZB', 'Wei Yi': 'CHN', 'Anish Giri': 'NED', 'Wesley So': 'USA', 'Maxime Vachier-Lagrave': 'FRA', 'Ian Nepomniachtchi': 'RUS',
  'Hans Niemann': 'USA', 'Ding Liren': 'CHN', 'Hou Yifan': 'CHN', 'Ju Wenjun': 'CHN', 'Lei Tingjie': 'CHN', 'Zhu Jiner': 'CHN', 'Aleksandra Goryachkina': 'RUS', 'Koneru Humpy': 'IND',
  'Tan Zhongyi': 'CHN', 'Kateryna Lagno': 'RUS', 'Anna Muzychuk': 'UKR', 'Nana Dzagnidze': 'GEO', 'Polina Shuvalova': 'RUS', 'Divya Deshmukh': 'IND', 'Alexandra Kosteniuk': 'SUI',
  'Harika Dronavalli': 'IND', 'Vaishali Rameshbabu': 'IND', 'Bibisara Assaubayeva': 'KAZ',
}

type Names = { m: string[]; f: string[]; last: string[]; familyFirst?: boolean; slavic?: boolean }
const SLAV: Names = {
  m: ['Alexander', 'Dmitry', 'Sergey', 'Andrey', 'Maxim', 'Daniil', 'Kirill', 'Vladimir', 'Artem', 'Nikita', 'Pavel', 'Ivan'],
  f: ['Anastasia', 'Polina', 'Ekaterina', 'Alina', 'Valentina', 'Olga', 'Daria', 'Maria', 'Irina'],
  last: ['Ivanov', 'Petrov', 'Smirnov', 'Volkov', 'Kuznetsov', 'Morozov', 'Sokolov', 'Lebedev', 'Kozlov', 'Novikov', 'Orlov', 'Belyaev', 'Zaitsev', 'Galkin'],
  slavic: true,
}
const NAMES: Record<string, Names> = {
  RUS: SLAV,
  KAZ: { ...SLAV, m: [...SLAV.m, 'Rinat', 'Arman', 'Kazybek'], last: [...SLAV.last, 'Nurgaliyev', 'Zhunusov'] },
  UKR: { m: ['Oleksandr', 'Andriy', 'Vasyl', 'Yuriy', 'Mykola', 'Bohdan', 'Ihor'], f: ['Kateryna', 'Mariya', 'Anna', 'Iryna', 'Natalia'], last: ['Kovalenko', 'Shevchenko', 'Bondarenko', 'Tkachenko', 'Kravchenko', 'Melnyk', 'Boyko', 'Oliynyk'] },
  IND: { m: ['Aditya', 'Arjun', 'Rohan', 'Vidit', 'Nihal', 'Raunak', 'Karthik', 'Pranav', 'Sriram', 'Aravindh', 'Abhimanyu', 'Leon'], f: ['Priya', 'Ananya', 'Divya', 'Savitha', 'Vantika', 'Rakshitta', 'Padmini'], last: ['Kumar', 'Iyer', 'Narayanan', 'Krishnan', 'Rao', 'Venkatesh', 'Sethuraman', 'Murali', 'Reddy', 'Pillai'] },
  CHN: { m: ['Hao', 'Yi', 'Chao', 'Jun', 'Peng', 'Yu', 'Ruifeng', 'Xiangzhi', 'Zhe'], f: ['Jiner', 'Tingjie', 'Yixin', 'Xue', 'Qian', 'Jieni'], last: ['Wang', 'Li', 'Zhang', 'Liu', 'Chen', 'Yang', 'Zhao', 'Huang', 'Xu', 'Lu'], familyFirst: true },
  VIE: { m: ['Anh Khoi', 'Quang Liem', 'Truong Son', 'Duc Hoa', 'Tuan Minh'], f: ['Thi Mai Hung', 'Thanh An', 'Hoang Yen'], last: ['Nguyen', 'Tran', 'Le', 'Pham', 'Dao', 'Vo'], familyFirst: true },
  GER: { m: ['Lukas', 'Matthias', 'Jonas', 'Daniel', 'Felix', 'Niclas', 'Rasmus', 'Dmitrij'], f: ['Elisabeth', 'Hanna', 'Josefine', 'Dinara'], last: ['Müller', 'Schmidt', 'Fischer', 'Wagner', 'Becker', 'Hoffmann', 'Keller', 'Bluebaum', 'Svane'] },
  POL: { m: ['Jan', 'Paweł', 'Mateusz', 'Kacper', 'Radosław', 'Bartosz'], f: ['Monika', 'Klaudia', 'Alicja'], last: ['Nowak', 'Kowalski', 'Wiśniewski', 'Wójcik', 'Kamiński', 'Lewandowski', 'Zieliński'] },
  HUN: { m: ['Péter', 'Richárd', 'Benjamin', 'Zoltán', 'Gábor'], f: ['Zsuzsa', 'Hoang', 'Anna'], last: ['Nagy', 'Kovács', 'Tóth', 'Szabó', 'Horváth', 'Varga', 'Berkes'] },
  CZE: { m: ['Tomáš', 'David', 'Jan', 'Vojtěch', 'Thai'], f: ['Kateřina', 'Julia'], last: ['Novák', 'Svoboda', 'Dvořák', 'Černý', 'Procházka', 'Navara'] },
  NED: { m: ['Jorden', 'Erwin', 'Max', 'Benjamin', 'Lucas'], f: ['Eline', 'Machteld'], last: ['de Vries', 'Jansen', 'van Dijk', 'Bakker', 'Visser', 'Smit', 'Warmerdam'] },
  FRA: { m: ['Pierre', 'Maxime', 'Etienne', 'Jules', 'Laurent', 'Romain', 'Marc'], f: ['Marie', 'Pauline', 'Sophie'], last: ['Bernard', 'Dubois', 'Moreau', 'Lefebvre', 'Fontaine', 'Girard', 'Bauduin'] },
  ESP: { m: ['Javier', 'Alejandro', 'Pablo', 'Diego', 'Carlos', 'Jaime', 'David'], f: ['Sabrina', 'Lucía', 'Carmen', 'Marta'], last: ['García', 'Fernández', 'López', 'Martínez', 'Sánchez', 'Pérez', 'Gómez', 'Díaz'] },
  ARG: { m: ['Diego', 'Sandro', 'Federico', 'Faustino', 'Martín'], f: ['Candela', 'Ayelén'], last: ['Pérez', 'González', 'Rodríguez', 'Mareco', 'Flores', 'Romero'] },
  PER: { m: ['José', 'Jorge', 'Cristhian', 'Emilio'], f: ['Deysi', 'Ingrid'], last: ['Quispe', 'Flores', 'Cori', 'Huamán', 'Rojas'] },
  CUB: { m: ['Lázaro', 'Yuri', 'Carlos', 'Omar'], f: ['Lisandra', 'Yaniet'], last: ['Bruzón', 'Hernández', 'Quesada', 'Almeida'] },
  ITA: { m: ['Lorenzo', 'Francesco', 'Luca', 'Marco', 'Daniele'], f: ['Elena', 'Marina'], last: ['Rossi', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Moroni'] },
  BRA: { m: ['Luis', 'Rafael', 'Diego', 'Alexandr'], f: ['Juliana', 'Kathiê'], last: ['Silva', 'Santos', 'Oliveira', 'Souza', 'Leitão'] },
  AZE: { m: ['Ramil', 'Elvin', 'Nijat', 'Vasif', 'Aydin', 'Rauf'], f: ['Gunay', 'Ulviyya', 'Khanim'], last: ['Mammadov', 'Aliyev', 'Huseynov', 'Guliyev', 'Abasov', 'Durarbayli'] },
  ARM: { m: ['Gabriel', 'Hrant', 'Haik', 'Tigran', 'Levon', 'Arman', 'Robert'], f: ['Elina', 'Lilit', 'Anna'], last: ['Petrosyan', 'Sargsyan', 'Hovhannisyan', 'Grigoryan', 'Martirosyan', 'Melkumyan'] },
  GEO: { m: ['Levan', 'Giorgi', 'Nikoloz', 'Mikheil', 'Luka'], f: ['Nino', 'Lela', 'Bella', 'Meri'], last: ['Beridze', 'Kapanadze', 'Gelashvili', 'Pantsulaia', 'Tsereteli', 'Jobava'] },
  IRI: { m: ['Parham', 'Amin', 'Pouya', 'Bardiya', 'Arash', 'Aryan'], f: ['Sara', 'Mitra', 'Atousa'], last: ['Ahmadi', 'Hosseini', 'Karimi', 'Rezaei', 'Moradi', 'Daneshvar'] },
  UZB: { m: ['Javokhir', 'Shamsiddin', 'Nodir', 'Jakhongir', 'Ortik'], f: ['Afruza', 'Umida', 'Gulrukhbegim'], last: ['Tursunov', 'Karimov', 'Rakhimov', 'Yusupov', 'Saidov', 'Vokhidov'] },
  TUR: { m: ['Emre', 'Mustafa', 'Yağız', 'Burak', 'Ediz'], f: ['Ekaterina', 'Elif', 'Zeynep'], last: ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Gürel'] },
  ISR: { m: ['Ilya', 'Boris', 'Maxim', 'Tal', 'Victor'], f: ['Marsel', 'Yuliya'], last: ['Cohen', 'Levi', 'Mizrahi', 'Friedman', 'Avital', 'Smirin'] },
  SRB: { m: ['Aleksandar', 'Nikola', 'Ivan', 'Luka', 'Velimir'], f: ['Jovana', 'Teodora'], last: ['Jovanović', 'Petrović', 'Nikolić', 'Marković', 'Đukić', 'Indjić'] },
  CRO: { m: ['Ivan', 'Ante', 'Marin', 'Josip'], f: ['Mirjana', 'Ana'], last: ['Horvat', 'Kovačević', 'Babić', 'Šarić'] },
  ROU: { m: ['Andrei', 'Mihai', 'Bogdan', 'Constantin'], f: ['Irina', 'Alina'], last: ['Popescu', 'Ionescu', 'Lupu', 'Constantinescu', 'Parligras'] },
  NOR: { m: ['Aryan', 'Johan', 'Frode', 'Sebastian'], f: ['Sheila', 'Ingrid'], last: ['Hansen', 'Olsen', 'Berg', 'Tari', 'Urkedal'] },
  SWE: { m: ['Erik', 'Nils', 'Jonny', 'Axel'], f: ['Pia', 'Ellinor'], last: ['Andersson', 'Johansson', 'Grandelius', 'Blomqvist'] },
  SUI: { m: ['Nico', 'Yannick', 'Noël'], f: ['Lena', 'Gundula'], last: ['Meier', 'Studer', 'Georgiadis', 'Pelletier'] },
}
const ENGLISH = new Set(['USA', 'ENG', 'CAN'])

function makeName(rng: Rng, fed: string, female: boolean): string {
  if (ENGLISH.has(fed)) return `${randomFirst(female ? 'female' : 'male', () => rng.next())} ${randomLast(() => rng.next())}`
  const n = NAMES[fed] ?? SLAV
  const first = rng.pick(female ? n.f : n.m)
  let last = rng.pick(n.last)
  if (female && n.slavic && /(ov|ev|in)$/.test(last)) last += 'a'
  return n.familyFirst ? `${last} ${first}` : `${first} ${last}`
}

const pickFed = (rng: Rng) => rng.weighted(FED_WEIGHT.map(([item, weight]) => ({ item, weight })))!

/** How far below their best a player is at an age: kids climb fast, everyone fades slowly after 35. */
export function targetOf(p: ChessPerson, age: number): number {
  // Nobody in history has held much above 2880: the generated world tops out near there too.
  const pk = Math.min(PEAK_CAP, p.pk)
  if (age < p.pa) return pk - Math.max(0, p.pa - age) ** 1.8 * 4
  if (age > 35) return pk - (age - 35) * 9 - Math.max(0, age - 55) * 8
  return pk
}
const PEAK_CAP = 2885

/** The rating at a world rank on the open list (inverse of worldRank). */
function ratingAtRank(rank: number): number {
  let lo = 1400
  let hi = 2900
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2
    if (worldRank(mid) > rank) lo = mid
    else hi = mid
  }
  return Math.round(hi)
}
const WOMEN_CURVE: [number, number][] = [
  [1, 2630],
  [10, 2500],
  [30, 2430],
  [100, 2350],
  [300, 2250],
]
const curve = (pts: [number, number][], x: number) => {
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i]
    if (x <= x1) return Math.round(y0 + ((Math.log(x) - Math.log(x0)) / (Math.log(x1) - Math.log(x0))) * (y1 - y0))
  }
  return pts[pts.length - 1][1]
}
/** The best rating for a kid of each age (the world's top prodigies). */
export const TOP_AT_AGE: Record<number, number> = { 7: 1750, 8: 1950, 9: 2100, 10: 2250, 11: 2350, 12: 2430, 13: 2490, 14: 2540, 15: 2570, 16: 2600, 17: 2620 }
const YOUTH_PER_AGE = 40

export function newChessList(year: number, rng: Rng): ChessList {
  const people: Record<number, ChessPerson> = {}
  const ids: number[] = []
  const cl: number[] = []
  let next = 1
  const add = (p: Omit<ChessPerson, 'id'>, rating: number) => {
    const id = next++
    people[id] = { ...p, id }
    ids.push(id)
    cl.push(Math.round(rating))
  }
  const realRow = (row: [string, number, number, number, number], female: boolean) => {
    const [name, born, c, r, b] = row
    const age = year - born
    if (age < 12 || age > 70) return
    const pa = 28 + rng.int(-2, 4)
    const pk = age < pa ? c + rng.int(20, 70) : c + (age > 35 ? (age - 35) * 9 : 0)
    add({ name, fed: REAL_FED[name] ?? 'FID', born, female: female || undefined, pk, pa, st: { rapid: r - c, blitz: b - c }, real: true }, c)
  }
  for (const row of REAL_OPEN) realRow(row, false)
  for (const row of REAL_WOMEN) realRow(row, true)
  const adult = (rating: number, female: boolean) => {
    const age = rng.weighted([18, 22, 26, 30, 34, 38, 44, 50, 58].map((a, i) => ({ item: a + rng.int(0, 3), weight: [3, 6, 7, 7, 6, 5, 4, 3, 2][i] })))!
    // Adults on the list are near their best already: a little growth left for the youngest.
    const pa = age < 30 ? age + rng.int(0, 4) : 26 + rng.int(-2, 6)
    const shell = { pk: 0, pa } as ChessPerson
    const gap = rating - targetOf({ ...shell, pk: 0 }, age)
    const fed = pickFed(rng)
    add({ name: makeName(rng, fed, female), fed, born: year - age, female: female || undefined, pk: Math.round(gap + rng.int(-20, 20)), pa, st: newStyle(() => rng.next()) }, rating)
  }
  for (let rank = 17; rank <= 1000; rank++) adult(ratingAtRank(rank) + rng.int(-8, 8), rank > 400 && rng.chance(0.015))
  for (let rank = 17; rank <= 300; rank++) adult(curve(WOMEN_CURVE, rank) + rng.int(-8, 8), true)
  for (let age = 7; age <= 17; age++) for (let i = 0; i < YOUTH_PER_AGE; i++) youth(age, i)
  function youth(age: number, i: number) {
    const female = i % 3 === 2
    const top = TOP_AT_AGE[age] - (female ? 150 : 0)
    const rating = top - 260 * Math.log10(1 + i / (female ? 1 : 2)) + rng.int(-30, 30)
    const pa = 24 + rng.int(-1, 3)
    const pk = Math.round(rating + Math.max(0, pa - age) ** 1.8 * 4 + rng.int(-120, 120))
    const fed = pickFed(rng)
    add({ name: makeName(rng, fed, female), fed, born: year - age, female: female || undefined, pk, pa, st: newStyle(() => rng.next()) }, rating)
  }
  const best = cl.slice()
  return { year, people, ids, cl, best, hist: [{ year, ids, cl }], retired: [], next }
}

/** A year of chess: everyone's rating moves toward where their age and talent put them, old players retire and new kids arrive. */
export function chessListYear(prev: ChessList, year: number, rng: Rng): ChessList {
  const people = { ...prev.people }
  const ids: number[] = []
  const cl: number[] = []
  const best: number[] = []
  const retired = prev.retired.slice()
  prev.ids.forEach((id, i) => {
    const p = people[id]
    const age = year - p.born
    const was = prev.cl[i]
    const swing = age < 18 ? 40 : age < 25 ? 22 : 14
    const r = Math.round(was + (targetOf(p, age) - was) * 0.45 + (rng.next() + rng.next() - 1) * swing)
    const gone = age >= 68 || (age >= 45 && rng.chance(0.05)) || (age >= 23 && r < 2150 && !p.female) || (age >= 23 && r < 2050)
    if (gone) {
      if (p.real || prev.best[i] >= 2650) retired.push(id)
      else delete people[id]
      return
    }
    ids.push(id)
    cl.push(r)
    best.push(Math.max(prev.best[i], r))
  })
  let next = prev.next
  // A new crop of seven-year-olds, and a few strong players arriving from outside the list.
  for (let i = 0; i < YOUTH_PER_AGE; i++) {
    const female = i % 3 === 2
    const top = TOP_AT_AGE[7] - (female ? 150 : 0)
    const rating = Math.round(top - 260 * Math.log10(1 + i / (female ? 1 : 2)) + rng.int(-30, 30))
    const pa = 24 + rng.int(-1, 3)
    const fed = pickFed(rng)
    const id = next++
    people[id] = { id, name: makeName(rng, fed, female), fed, born: year - 7, female: female || undefined, pk: Math.round(rating + (pa - 7) ** 1.8 * 4 + rng.int(-120, 120)), pa, st: newStyle(() => rng.next()) }
    ids.push(id)
    cl.push(rating)
    best.push(rating)
  }
  const adults = cl.filter((r, i) => r >= 2480 && year - people[ids[i]].born >= 18).length
  for (let k = adults; k < 1000 && k < adults + 25; k++) {
    const age = rng.int(18, 26)
    const rating = rng.int(2480, 2560)
    const fed = pickFed(rng)
    const id = next++
    people[id] = { id, name: makeName(rng, fed, false), fed, born: year - age, pk: rating + rng.int(0, 80), pa: age + rng.int(2, 6), st: newStyle(() => rng.next()) }
    ids.push(id)
    cl.push(rating)
    best.push(rating)
  }
  return { year, people, ids, cl, best, hist: [...prev.hist, { year, ids, cl }], retired, next }
}

// ---------- Titles and views ----------

/** FIDE titles follow a player's best rating (norms are assumed for players on the list). */
export function titleFor(best: number, female?: boolean): ChessTitle | undefined {
  if (best >= 2500) return 'GM'
  if (best >= 2400) return 'IM'
  if (female && best >= 2300) return 'WGM'
  if (best >= 2300) return 'FM'
  if (female && best >= 2200) return 'WIM'
  if (best >= 2200) return 'CM'
  if (female && best >= 2100) return 'WFM'
  if (female && best >= 2000) return 'WCM'
  return undefined
}

export interface ListRow {
  id: number
  name: string
  fed: string
  age: number
  female?: boolean
  title?: ChessTitle
  classical: number
  rapid: number
  blitz: number
  best: number
  change?: number
  real?: boolean
  /** You or one of your kids. */
  you?: string
}

const fast = (c: number, off: number) => Math.round(c + off * Math.min(1, Math.max(0.2, (c - 1200) / 1300)))

const rowCache = new WeakMap<ChessList, ListRow[]>()
/** Every active player as a row. Cached: a year's list never changes once made. */
export function listRows(list: ChessList): ListRow[] {
  const hit = rowCache.get(list)
  if (hit) return hit
  const rows = buildRows(list)
  rowCache.set(list, rows)
  return rows
}
function buildRows(list: ChessList): ListRow[] {
  const last = list.hist.length > 1 ? list.hist[list.hist.length - 2] : undefined
  const before = new Map<number, number>()
  if (last) last.ids.forEach((id, i) => before.set(id, last.cl[i]))
  return list.ids.map((id, i) => {
    const p = list.people[id]
    const c = list.cl[i]
    return {
      id,
      name: p.name,
      fed: p.fed,
      age: list.year - p.born,
      female: p.female,
      title: titleFor(list.best[i], p.female),
      classical: c,
      rapid: fast(c, p.st.rapid),
      blitz: fast(c, p.st.blitz),
      best: list.best[i],
      change: before.has(id) ? c - before.get(id)! : undefined,
      real: p.real,
    }
  })
}

export type ListView = 'open' | 'women' | 'juniors' | 'girls' | `age${number}` | `fed${string}`
const sortedCache = new WeakMap<ListRow[], Partial<Record<string, ListRow[]>>>()
/** One view of the list, best first. Sorting happens once per list and rating type; views filter that. */
export function viewRows(rows: ListRow[], view: ListView, key: 'classical' | 'rapid' | 'blitz' = 'classical'): ListRow[] {
  const cache = sortedCache.get(rows) ?? {}
  sortedCache.set(rows, cache)
  const sorted = (cache[key] ??= [...rows].sort((a, b) => b[key] - a[key]))
  if (view === 'open') return sorted.slice()
  if (view === 'women') return sorted.filter((r) => r.female)
  if (view === 'juniors') return sorted.filter((r) => r.age <= 20)
  if (view === 'girls') return sorted.filter((r) => r.age <= 20 && r.female)
  if (view.startsWith('age')) {
    const n = Number(view.slice(3))
    return sorted.filter((r) => r.age <= n && r.age > n - 2)
  }
  if (view.startsWith('fed')) {
    const f = view.slice(3)
    return sorted.filter((r) => r.fed === f)
  }
  return sorted.slice()
}

/** Your place on this year's live list: everyone rated higher, plus one. */
export function liveRank(list: ChessList, classical: number, women?: boolean): number {
  const rows = viewRows(listRows(list), women ? 'women' : 'open')
  let lo = 0
  let hi = rows.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (rows[mid].classical > classical) lo = mid + 1
    else hi = mid
  }
  return lo + 1
}

/** The chess record book: real history plus everything that happens in your world. */
export interface ChessRecords {
  /** Youngest grandmasters: age in years (and months for the real ones). */
  gms: { name: string; age: number; months?: number; year: number; real?: boolean }[]
  /** Highest peak classical rating per player. */
  peaks: Record<string, { r: number; year: number; female?: boolean }>
}
/** Real youngest grandmasters (age when the title was earned). */
export const REAL_YOUNG_GMS: ChessRecords['gms'] = [
  { name: 'Abhimanyu Mishra', age: 12, months: 4, year: 2021, real: true },
  { name: 'Sergey Karjakin', age: 12, months: 7, year: 2002, real: true },
  { name: 'Gukesh Dommaraju', age: 12, months: 7, year: 2019, real: true },
  { name: 'Javokhir Sindarov', age: 12, months: 10, year: 2018, real: true },
  { name: 'R Praggnanandhaa', age: 12, months: 10, year: 2018, real: true },
  { name: 'Nodirbek Abdusattorov', age: 13, months: 1, year: 2017, real: true },
  { name: 'Parimarjan Negi', age: 13, months: 4, year: 2006, real: true },
  { name: 'Magnus Carlsen', age: 13, months: 4, year: 2004, real: true },
  { name: 'Wei Yi', age: 13, months: 8, year: 2013, real: true },
  { name: 'Bu Xiangzhi', age: 13, months: 10, year: 1999, real: true },
  { name: 'Judit Polgar', age: 15, months: 4, year: 1991, real: true },
  { name: 'Bobby Fischer', age: 15, months: 6, year: 1958, real: true },
]
/** Real peak classical ratings. */
export const REAL_PEAKS: ChessRecords['peaks'] = {
  'Magnus Carlsen': { r: 2882, year: 2014 },
  'Garry Kasparov': { r: 2851, year: 1999 },
  'Fabiano Caruana': { r: 2844, year: 2014 },
  'Levon Aronian': { r: 2830, year: 2014 },
  'Wesley So': { r: 2822, year: 2017 },
  'Viswanathan Anand': { r: 2817, year: 2011 },
  'Vladimir Kramnik': { r: 2817, year: 2013 },
  'Hikaru Nakamura': { r: 2816, year: 2015 },
  'Ding Liren': { r: 2816, year: 2018 },
  'Veselin Topalov': { r: 2816, year: 2015 },
  'Alireza Firouzja': { r: 2804, year: 2021 },
  'Arjun Erigaisi': { r: 2801, year: 2024 },
  'Judit Polgar': { r: 2735, year: 2005, female: true },
  'Hou Yifan': { r: 2686, year: 2015, female: true },
}
/** Real years as undisputed (or FIDE/classical) World Champion through 2025. */
export const REAL_REIGNS: Record<string, number> = {
  'Emanuel Lasker': 27,
  'Alexander Alekhine': 17,
  'Garry Kasparov': 15,
  'Mikhail Botvinnik': 13,
  'Anatoly Karpov': 10,
  'Magnus Carlsen': 10,
  'Wilhelm Steinitz': 8,
  'Vladimir Kramnik': 7,
  'José Raúl Capablanca': 6,
  'Viswanathan Anand': 6,
  'Ding Liren': 1,
  'Gukesh Dommaraju': 1,
}

/** Federations by the average of their top ten: the Olympiad favorites. */
export function fedTable(rows: ListRow[]) {
  const by: Record<string, number[]> = {}
  for (const r of rows) (by[r.fed] ??= []).push(r.classical)
  return Object.entries(by)
    .map(([fed, list]) => {
      const top = list.sort((a, b) => b - a).slice(0, 10)
      return { fed, avg: Math.round(top.reduce((a, b) => a + b, 0) / Math.max(1, top.length)), gms: list.filter((x) => x >= 2500).length, players: list.length }
    })
    .filter((x) => x.players >= 4)
    .sort((a, b) => b.avg - a.avg)
}

// ---------- Your own rating, game by game ----------

export interface MyChess {
  c: number
  r: number
  b: number
  games: number
  /** Year-end classical rating, every year. */
  hist: { year: number; c: number }[]
  /** Every event played. */
  log: EventLine[]
}
export interface EventLine {
  year: number
  event: string
  games: number
  score: number
  perf: number
  change: number
}

/** FIDE's K-factor: 40 for new players and juniors under 2300, 20 under 2400, then 10. */
export const kFactor = (rating: number, games: number, age: number) => (games < 30 || (age < 18 && rating < 2300) ? 40 : rating < 2400 ? 20 : 10)

export interface Slot {
  event: string
  rounds: number
  /** Average opponent against your rating, and how spread out the field is. */
  field: number
  spread: number
  kind?: 'rapid' | 'blitz'
}

/** The events a player of this age and rating plays in a year. */
export function calendar(age: number, rating: number, fed: string, count: number, even: boolean, rng: Rng, inList?: { fedRank: number; ageRank?: number }): Slot[] {
  const us = fed === 'USA'
  const pool: Slot[] = []
  if (age < 19) {
    if (rating < 2250) pool.push({ event: us ? 'State scholastic championship' : 'National youth championship', rounds: 7, field: -60, spread: 220 })
    if (us && rating < 2350) pool.push({ event: age <= 14 ? 'SuperNationals (K-12)' : 'National High School Championship', rounds: 7, field: -40, spread: 250 })
    const group = Math.max(8, Math.min(18, age + (age % 2)))
    if (rating >= (TOP_AT_AGE[Math.min(17, Math.max(7, age))] ?? 2000) - 450) pool.push({ event: `World Youth Championship (Under ${group})`, rounds: 11, field: -80, spread: 180 })
  }
  if (age <= 20 && rating >= 2300) pool.push({ event: 'World Junior Championship', rounds: 11, field: -60, spread: 140 })
  if (rating < 1900) pool.push({ event: 'Local weekend open', rounds: 5, field: -20, spread: 250 }, { event: us ? 'State open' : 'Regional open', rounds: 6, field: 0, spread: 250 })
  else if (rating < 2350) pool.push({ event: us ? 'US Open' : 'National open', rounds: 9, field: -30, spread: 220 }, { event: 'World Open (Philadelphia)', rounds: 9, field: 0, spread: 200 }, { event: 'Chicago Open', rounds: 9, field: 0, spread: 200 })
  else pool.push({ event: 'Reykjavik Open', rounds: 9, field: -40, spread: 170 }, { event: 'Sunway Sitges Open', rounds: 9, field: -40, spread: 170 }, { event: 'Gibraltar Masters', rounds: 10, field: -20, spread: 160 }, { event: 'GM norm round robin', rounds: 9, field: 20, spread: 80 })
  if (rating >= 2550) pool.push({ event: 'FIDE Grand Swiss', rounds: 11, field: 40, spread: 70 })
  if (inList && inList.fedRank <= 12 && rating >= 2350) pool.push({ event: us ? 'US Championship' : `${FEDS[fed] ?? fed} Championship`, rounds: 11, field: 0, spread: 90 })
  if (inList && inList.fedRank <= 5 && even && rating >= 2300) pool.push({ event: 'Chess Olympiad', rounds: 11, field: 10, spread: 150 })
  const out: Slot[] = []
  // Championships and invitations first, then fill with opens.
  const must = pool.filter((x) => /Championship|Olympiad|Grand Swiss/.test(x.event))
  for (const x of must) if (out.length < count) out.push(x)
  const opens = pool.filter((x) => !must.includes(x))
  while (out.length < count && opens.length) out.push(rng.pick(opens))
  return out
}

/** Plays one event game by game. `strength` is how well you really play; `rating` is what FIDE has you at. */
export function playEvent(rng: Rng, slot: Slot, strength: number, rating: number, k: number): { score: number; change: number; perf: number; opp: number } {
  let score = 0
  let change = 0
  let oppSum = 0
  const draw = Math.min(0.6, Math.max(0.08, (strength - 1000) / 3000))
  for (let g = 0; g < slot.rounds; g++) {
    const opp = Math.round(rating + slot.field + (rng.next() + rng.next() + rng.next() - 1.5) * slot.spread)
    oppSum += opp
    const e = expected(strength, opp)
    const d = Math.min(draw, 2 * Math.min(e, 1 - e))
    const x = rng.next()
    const res = x < e - d / 2 ? 1 : x < e + d / 2 ? 0.5 : 0
    score += res
    change += k * (res - expected(rating, opp))
  }
  const avg = oppSum / slot.rounds
  const p = score / slot.rounds
  // Performance rating: the FIDE table, roughly.
  const perf = Math.round(avg + (p >= 1 ? 800 : p <= 0 ? -800 : -400 * Math.log10(1 / p - 1)))
  return { score, change: Math.round(change), perf, opp: Math.round(avg) }
}

/**
 * A chess player's year over the board: events by age and rating, played game by game. Rapid and blitz move
 * with classical, offset by style. Returns the new ratings and the events.
 */
export function chessYearOf(
  rng: Rng,
  me: MyChess | undefined,
  truth: ChessRatings,
  age: number,
  year: number,
  fed: string,
  count: number,
  list?: ChessList,
): MyChess {
  const cur: MyChess = me ? { ...me, hist: me.hist.slice(), log: me.log.slice() } : { c: Math.max(800, truth.classical - 100), r: truth.rapid - 100, b: truth.blitz - 100, games: 0, hist: [], log: [] }
  let fedRank: number | undefined
  if (list) {
    const mine = list.ids.map((id, i) => ({ fed: list.people[id].fed, c: list.cl[i] })).filter((x) => x.fed === fed && x.c > cur.c).length
    fedRank = mine + 1
  }
  for (const slot of calendar(age, cur.c, fed, count, year % 2 === 0, rng, fedRank ? { fedRank } : undefined)) {
    const k = kFactor(cur.c, cur.games, age)
    const res = playEvent(rng, slot, truth.classical, cur.c, k)
    cur.c = Math.max(400, cur.c + res.change)
    cur.games += slot.rounds
    cur.log.push({ year, event: slot.event, games: slot.rounds, score: res.score, perf: res.perf, change: res.change })
  }
  // Rapid and blitz: fewer rated games, so they drift toward the truth.
  cur.r = Math.round(cur.r + (truth.rapid - cur.r) * 0.5)
  cur.b = Math.round(cur.b + (truth.blitz - cur.b) * 0.5)
  cur.hist.push({ year, c: cur.c })
  return cur
}

export const myRatings = (m: MyChess): ChessRatings => ({ classical: m.c, rapid: m.r, blitz: m.b, online: Math.round(m.b + 150 + Math.max(0, m.b - 1500) * 0.2) })

const ISO: Record<string, string> = {
  us: 'USA', gb: 'ENG', in: 'IND', cn: 'CHN', ru: 'RUS', ua: 'UKR', de: 'GER', fr: 'FRA', es: 'ESP', pl: 'POL', nl: 'NED', hu: 'HUN', az: 'AZE', am: 'ARM', ir: 'IRI',
  uz: 'UZB', cz: 'CZE', il: 'ISR', rs: 'SRB', no: 'NOR', vn: 'VIE', ar: 'ARG', pe: 'PER', kz: 'KAZ', ge: 'GEO', ro: 'ROU', hr: 'CRO', se: 'SWE', ca: 'CAN', tr: 'TUR',
  cu: 'CUB', it: 'ITA', br: 'BRA', ch: 'SUI', mx: 'MEX', jp: 'JPN', au: 'AUS', ae: 'UAE', pt: 'POR', gr: 'GRE', za: 'RSA', nz: 'NZL', ie: 'IRL', at: 'AUT', be: 'BEL', dk: 'DEN', fi: 'FIN',
}
/** Your chess federation: the country you live in. */
export const fedFor = (country: string | undefined) => ISO[(country ?? 'us').toLowerCase()] ?? (country ?? 'USA').toUpperCase()
export const fedName = (fed: string) => FEDS[fed] ?? fed

// Real college names for applications, so the game says "Stanford University" instead of "an elite university".
import { cityOf } from './places'
import type { CollegeTier, GameState } from './types'

/** Highly selective universities. */
export const ELITE_US = [
  'Harvard University',
  'Yale University',
  'Princeton University',
  'Stanford University',
  'MIT',
  'Columbia University',
  'University of Chicago',
  'University of Pennsylvania',
  'Duke University',
  'Brown University',
  'Dartmouth College',
  'Cornell University',
  'Northwestern University',
  'Johns Hopkins University',
  'Caltech',
  'Rice University',
  'Vanderbilt University',
  'University of Notre Dame',
  'Georgetown University',
  'Washington University in St. Louis',
]

/** Flagship public universities by state. */
export const FLAGSHIPS: Record<string, string[]> = {
  AL: ['University of Alabama', 'Auburn University'],
  AK: ['University of Alaska Fairbanks'],
  AZ: ['Arizona State University', 'University of Arizona'],
  AR: ['University of Arkansas'],
  CA: ['UC Davis', 'UC San Diego', 'San Diego State University', 'Cal Poly'],
  CO: ['University of Colorado Boulder', 'Colorado State University'],
  CT: ['University of Connecticut'],
  DE: ['University of Delaware'],
  DC: ['George Mason University', 'University of Maryland'],
  FL: ['University of Florida', 'Florida State University', 'University of Central Florida'],
  GA: ['University of Georgia', 'Georgia State University'],
  HI: ['University of Hawaii'],
  ID: ['Boise State University', 'University of Idaho'],
  IL: ['University of Illinois', 'Illinois State University'],
  IN: ['Indiana University', 'Purdue University'],
  IA: ['University of Iowa', 'Iowa State University'],
  KS: ['University of Kansas', 'Kansas State University'],
  KY: ['University of Kentucky', 'University of Louisville'],
  LA: ['LSU', 'Tulane University'],
  ME: ['University of Maine'],
  MD: ['University of Maryland', 'UMBC'],
  MA: ['UMass Amherst', 'Boston University'],
  MI: ['Michigan State University', 'University of Michigan'],
  MN: ['University of Minnesota'],
  MS: ['Ole Miss', 'Mississippi State University'],
  MO: ['University of Missouri', 'Saint Louis University'],
  MT: ['University of Montana', 'Montana State University'],
  NE: ['University of Nebraska'],
  NV: ['UNLV', 'University of Nevada, Reno'],
  NH: ['University of New Hampshire'],
  NJ: ['Rutgers University'],
  NM: ['University of New Mexico'],
  NY: ['SUNY Binghamton', 'University at Buffalo', 'Stony Brook University'],
  NC: ['UNC Chapel Hill', 'NC State University', 'Appalachian State University'],
  ND: ['University of North Dakota'],
  OH: ['Ohio State University', 'University of Cincinnati', 'Miami University'],
  OK: ['University of Oklahoma', 'Oklahoma State University'],
  OR: ['University of Oregon', 'Oregon State University'],
  PA: ['Penn State', 'University of Pittsburgh', 'Temple University'],
  RI: ['University of Rhode Island'],
  SC: ['University of South Carolina', 'Clemson University'],
  SD: ['University of South Dakota'],
  TN: ['University of Tennessee', 'University of Memphis'],
  TX: ['Texas A&M University', 'Texas Tech University', 'UT Dallas', 'University of Houston'],
  UT: ['University of Utah', 'Utah State University'],
  VT: ['University of Vermont'],
  VA: ['Virginia Tech', 'James Madison University', 'George Mason University'],
  WA: ['University of Washington', 'Washington State University'],
  WV: ['West Virginia University'],
  WI: ['University of Wisconsin', 'UW Milwaukee'],
  WY: ['University of Wyoming'],
}
const STATE_ANY = ['Ohio State University', 'Penn State', 'Arizona State University', 'University of Florida', 'Indiana University', 'Texas A&M University', 'University of Iowa']

const ABROAD: Record<string, { elite: string[]; state: string[] }> = {
  gb: {
    elite: ['University of Oxford', 'University of Cambridge', 'Imperial College London', 'London School of Economics'],
    state: ['University of Manchester', 'University of Leeds', 'University of Bristol', "King's College London"],
  },
  ca: {
    elite: ['University of Toronto', 'McGill University', 'University of British Columbia'],
    state: ['University of Ottawa', 'University of Calgary', 'Western University', "Queen's University"],
  },
  au: {
    elite: ['University of Melbourne', 'University of Sydney', 'Australian National University'],
    state: ['Monash University', 'University of Queensland', 'UNSW Sydney'],
  },
  fr: {
    elite: ['Sciences Po', 'École Polytechnique', 'HEC Paris'],
    state: ['Sorbonne University', 'Université Paris Cité', 'University of Lyon'],
  },
  de: {
    elite: ['LMU Munich', 'TU Munich', 'Heidelberg University'],
    state: ['Humboldt University of Berlin', 'University of Hamburg', 'University of Cologne'],
  },
  jp: {
    elite: ['University of Tokyo', 'Kyoto University'],
    state: ['Osaka University', 'Waseda University', 'Keio University'],
  },
}
const ELITE_WORLD = ['University of Oxford', 'University of Cambridge', 'ETH Zurich', 'Harvard University', 'Stanford University', 'MIT']

export const ONLINE_SCHOOLS = ['Southern New Hampshire University', 'Western Governors University', 'Arizona State University Online', 'Purdue Global']

const hash = (str: string) => {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Every school you could apply to at this tier from where you live. */
export function schoolsFor(s: GameState, tier: CollegeTier): string[] {
  const city = cityOf(s)
  if (tier === 'online') return ONLINE_SCHOOLS
  if (tier === 'community') return [`${city.label.split(',')[0]} Community College`]
  if (city.country === 'us') return tier === 'elite' ? ELITE_US : (FLAGSHIPS[city.state ?? ''] ?? STATE_ANY)
  const abroad = ABROAD[city.country]
  if (abroad) return abroad[tier]
  return tier === 'elite' ? ELITE_WORLD : [`University of ${city.label.split(',')[0]}`]
}

/** The school at this tier this life would apply to this year. Stable within a year, so the label and the result agree. */
export function schoolFor(s: GameState, tier: CollegeTier, salt = 0): string {
  const list = schoolsFor(s, tier)
  return list[hash(`${s.character.firstName}${s.character.lastName}${s.character.birthYear}${s.character.age}${tier}${salt}`) % list.length]
}

/** Two different schools at a tier, for the choice after high school. */
export function twoSchools(s: GameState, tier: CollegeTier): [string, string] {
  const list = schoolsFor(s, tier)
  const a = schoolFor(s, tier)
  if (list.length < 2) return [a, a]
  const i = list.indexOf(a)
  const b = list[(i + 1 + (hash(`${a}${s.character.birthYear}`) % (list.length - 1))) % list.length]
  return [a, b]
}

/** A name for a school an older save never named: the same one every year. */
export function stableSchool(s: GameState, tier: CollegeTier): string {
  const list = schoolsFor(s, tier)
  return list[hash(`${s.character.firstName}${s.character.lastName}${s.character.birthYear}${tier}`) % list.length]
}

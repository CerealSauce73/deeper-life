import type { GameState } from './types'

// Languages by country. Kept apart from places.ts and travel.ts so both can use it without an import cycle.

export const LANGUAGE_OF: Record<string, string> = {
  us: 'English', ca: 'English', gb: 'English', ie: 'English', au: 'English', nz: 'English', bs: 'English', ky: 'English', sg: 'English', za: 'English', in: 'Hindi',
  mx: 'Spanish', es: 'Spanish', ar: 'Spanish', fr: 'French', mc: 'French', de: 'German', ch: 'German', it: 'Italian', pt: 'Portuguese', br: 'Portuguese',
  nl: 'Dutch', se: 'Swedish', no: 'Norwegian', gr: 'Greek', ae: 'Arabic', hk: 'Chinese', cn: 'Chinese', jp: 'Japanese', kr: 'Korean', th: 'Thai',
}
/** Places where you can get by in English. */
export const ENGLISH_OK = ['in', 'ae', 'sg', 'nl', 'se', 'no', 'hk']

export const languages = (s: GameState): Record<string, number> => (s.languages ??= { [nativeLanguage(s)]: 100 })
function nativeLanguage(s: GameState): string {
  const born = s.place?.citizen[0] ?? 'us'
  return LANGUAGE_OF[born] ?? 'English'
}
/** Reading only: doesn't create the record, so it's safe while drawing the screen. */
export const fluency = (s: GameState, lang: string) => (s.languages ?? { [nativeLanguage(s)]: 100 })[lang] ?? 0
export const LANGUAGE_LIST = [...new Set(Object.values(LANGUAGE_OF))].sort()


/** Citizenship tests in a country that doesn't speak your language. */
export function languageTestProblem(s: GameState, country: string): string | null {
  const lang = LANGUAGE_OF[country]
  if (!lang || fluency(s, lang) >= 50) return null
  return `The citizenship test is in ${lang}. You need to speak it better (${fluency(s, lang)}/50).`
}

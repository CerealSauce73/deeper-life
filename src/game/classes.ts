import type { GameEvent } from './events'
import { randomLastName } from './names'
import type { Rng } from './rng'
import { trainSkill } from './showbiz'
import type { GameState, Outcome } from './types'
import { clamp } from './util'

// ---------- Subjects and teachers, for kids in school (ages 5-17) ----------

export type Subject = 'math' | 'science' | 'english' | 'history' | 'art' | 'gym'
export type Elective = 'coding' | 'band' | 'drama' | 'shop' | 'journalism'

export const SUBJECTS: Record<Subject, { label: string; stat: 'smarts' | 'looks' | 'health' | 'happiness' }> = {
  math: { label: 'Math', stat: 'smarts' },
  science: { label: 'Science', stat: 'smarts' },
  english: { label: 'English', stat: 'smarts' },
  history: { label: 'History', stat: 'smarts' },
  art: { label: 'Art', stat: 'happiness' },
  gym: { label: 'Gym', stat: 'health' },
}
export const SUBJECT_IDS = Object.keys(SUBJECTS) as Subject[]

export const ELECTIVES: Record<Elective, { label: string; blurb: string }> = {
  coding: { label: 'Coding', blurb: 'Better odds at tech jobs later.' },
  band: { label: 'Band', blurb: 'Music practice that counts toward a music career.' },
  drama: { label: 'Drama club', blurb: 'Acting practice that counts toward an acting career.' },
  shop: { label: 'Shop class', blurb: 'Better odds at skilled trades later.' },
  journalism: { label: 'School paper', blurb: 'Writing practice; English grades go up.' },
}

export interface Teacher {
  name: string
  /** 0-100: how they feel about you. */
  mood: number
}

export interface Classes {
  /** The school these classes belong to; a new school means new teachers. */
  stage?: string
  grades: Record<Subject, number>
  teachers: Record<Subject, Teacher>
  elective?: Elective
  /** Years taken in each elective. */
  electiveYears?: Partial<Record<Elective, number>>
}

const inK12 = (s: GameState) => s.education.stage === 'elementary' || s.education.stage === 'middle' || s.education.stage === 'high'
export const classesOf = (s: GameState): Classes | undefined => (inK12(s) ? s.classes : undefined)

/** A natural knack for each subject, fixed for the life. */
function knack(s: GameState, subject: Subject): number {
  const n = [...`${s.character.firstName}${s.character.birthYear}${subject}`].reduce((sum, ch) => sum + ch.charCodeAt(0), 0)
  return (n % 21) - 10
}

function newTeacher(rng: Rng, subject: Subject): Teacher {
  const title = rng.pick(['Mr.', 'Ms.', 'Mrs.', 'Dr.'])
  return { name: `${subject === 'gym' ? 'Coach' : title} ${randomLastName(rng)}`, mood: rng.int(40, 65) }
}

/** New teachers each time you change schools. */
export function startClasses(s: GameState, rng: Rng) {
  const old = s.classes
  const grades = {} as Record<Subject, number>
  const teachers = {} as Record<Subject, Teacher>
  for (const id of SUBJECT_IDS) {
    grades[id] = clamp(old?.grades[id] ?? s.education.grades + knack(s, id))
    teachers[id] = newTeacher(rng, id)
  }
  s.classes = { stage: s.education.stage ?? undefined, grades, teachers, elective: s.education.stage === 'high' ? old?.elective : undefined, electiveYears: old?.electiveYears }
}

/** Yearly: each subject moves with your stats, your knack, your teacher and luck. */
export function classesTick(s: GameState, rng: Rng) {
  if (!inK12(s)) {
    if (s.classes && !inK12(s)) {
      // Electives still count after you graduate.
      for (const [e, y] of Object.entries(s.classes.electiveYears ?? {})) s.flags[`elective_${e}`] = y
      delete s.classes
    }
    return
  }
  if (!s.classes || s.classes.stage !== s.education.stage) startClasses(s, rng)
  const c = s.classes!
  for (const id of SUBJECT_IDS) {
    const stat = s.stats[SUBJECTS[id].stat]
    const target = stat * 0.75 + 15 + knack(s, id) + (c.teachers[id].mood - 50) / 5
    c.grades[id] = clamp(Math.round(c.grades[id] + (target - c.grades[id]) * 0.35 + rng.int(-6, 6)))
    c.teachers[id].mood = clamp(c.teachers[id].mood + (c.grades[id] - 60) / 15 + rng.int(-4, 4))
  }
  // Electives.
  if (c.elective) {
    const years = (c.electiveYears ??= {})
    years[c.elective] = (years[c.elective] ?? 0) + 1
    if (c.elective === 'band') trainSkill(s, 'music', 4)
    if (c.elective === 'drama') trainSkill(s, 'acting', 4)
    if (c.elective === 'journalism') c.grades.english = clamp(c.grades.english + 3)
    if (c.elective === 'coding') c.grades.math = clamp(c.grades.math + 2)
  }
  // Your overall grades follow your classes.
  const avg = SUBJECT_IDS.reduce((sum, id) => sum + c.grades[id], 0) / SUBJECT_IDS.length
  s.education.grades = clamp(Math.round(s.education.grades * 0.4 + avg * 0.6))
}

const letter = (g: number) => (g >= 90 ? 'A' : g >= 80 ? 'B' : g >= 70 ? 'C' : g >= 60 ? 'D' : 'F')

/** Lines for the report card. */
export function subjectLines(s: GameState): string[] {
  const c = classesOf(s)
  if (!c) return []
  const best = SUBJECT_IDS.reduce((a, b) => (c.grades[a] >= c.grades[b] ? a : b))
  const worst = SUBJECT_IDS.reduce((a, b) => (c.grades[a] <= c.grades[b] ? a : b))
  return [
    SUBJECT_IDS.map((id) => `${SUBJECTS[id].label} ${letter(c.grades[id])}`).join(' · '),
    `${c.teachers[best].name} (${SUBJECTS[best].label}): "A pleasure to have in class."`,
    c.grades[worst] < 70 ? `${c.teachers[worst].name} (${SUBJECTS[worst].label}): "Needs to apply themselves."` : null,
    c.elective ? `Elective: ${ELECTIVES[c.elective].label}` : null,
  ].filter((x): x is string => !!x)
}

/** Years of an elective, for hiring bonuses later. */
export const electiveYears = (s: GameState, e: Elective) => s.classes?.electiveYears?.[e] ?? Number(s.flags[`elective_${e}`] ?? 0)

// ---------- Actions ----------

export type ClassAction = { type: 'study_subject'; subject: Subject } | { type: 'suck_up'; subject: Subject } | { type: 'pick_elective'; elective: Elective | null }
export const CLASS_TYPES = ['study_subject', 'suck_up', 'pick_elective']

export function classAction(s: GameState, rng: Rng, a: ClassAction): Outcome | null {
  const c = classesOf(s)
  if (!c) return null
  switch (a.type) {
    case 'study_subject':
      return {
        text: `You hit the books for ${SUBJECTS[a.subject].label.toLowerCase()}.`,
        tone: 'good',
        stats: { happiness: -1, ...(SUBJECTS[a.subject].stat === 'smarts' ? { smarts: 1 } : SUBJECTS[a.subject].stat === 'health' ? { health: 1 } : {}) },
        apply: (g) => {
          const x = g.classes!
          x.grades[a.subject] = clamp(x.grades[a.subject] + rng.int(6, 11))
          g.flags[`studied_${a.subject}`] = g.character.age
        },
      }
    case 'suck_up': {
      const t = c.teachers[a.subject]
      const ok = rng.chance(0.65)
      return ok
        ? { text: `You stayed after class to help ${t.name}. Teacher's pet.`, tone: 'good', apply: (g) => void (g.classes!.teachers[a.subject].mood = clamp(g.classes!.teachers[a.subject].mood + 12)), stats: { happiness: -1 } }
        : { text: `${t.name} saw right through your sucking up.`, tone: 'bad', apply: (g) => void (g.classes!.teachers[a.subject].mood = clamp(g.classes!.teachers[a.subject].mood - 4)) }
    }
    case 'pick_elective':
      if (s.education.stage !== 'high' || c.elective === (a.elective ?? undefined)) return null
      return {
        text: a.elective ? `You signed up for ${ELECTIVES[a.elective].label.toLowerCase()} as your elective.` : 'You dropped your elective.',
        tone: 'neutral',
        apply: (g) => {
          if (a.elective) g.classes!.elective = a.elective
          else delete g.classes!.elective
        },
      }
  }
}

export const classKey = (a: ClassAction): string | null => (a.type === 'pick_elective' ? 'elective' : `${a.type}:${a.subject}`)

// ---------- Events ----------

const pickSubject = (rng: Rng) => rng.pick(SUBJECT_IDS.filter((x) => x !== 'gym'))

export const CLASS_EVENTS: GameEvent[] = [
  {
    id: 'pop_quiz',
    minAge: 8,
    maxAge: 17,
    cooldown: 2,
    when: (s) => !!classesOf(s),
    focus: (_s, rng) => pickSubject(rng),
    text: (s) => `Pop quiz in ${['English'].includes(SUBJECTS[(s.flags.focus as Subject) ?? 'math'].label) ? 'English' : SUBJECTS[(s.flags.focus as Subject) ?? 'math'].label.toLowerCase()}! ${s.flags[`studied_${s.flags.focus}`] === s.character.age ? 'Good thing you studied.' : "You didn't study."}`,
    choices: [
      {
        label: 'Do your best',
        resolve: (s, rng) => {
          const sub = (s.flags.focus as Subject) ?? 'math'
          const studied = s.flags[`studied_${sub}`] === s.character.age
          const pass = rng.chance((studied ? 0.85 : 0.4) + (s.classes!.grades[sub] - 60) / 200)
          return pass
            ? { text: `You aced the ${SUBJECTS[sub].label.toLowerCase()} quiz.`, tone: 'good', stats: { happiness: 2 }, apply: (g) => void (g.classes!.grades[sub] = clamp(g.classes!.grades[sub] + 4)) }
            : { text: `You bombed the ${SUBJECTS[sub].label.toLowerCase()} quiz.`, tone: 'bad', stats: { happiness: -3 }, apply: (g) => void (g.classes!.grades[sub] = clamp(g.classes!.grades[sub] - 5)) }
        },
      },
      {
        label: "Copy your neighbor's answers",
        resolve: (s, rng) => {
          const sub = (s.flags.focus as Subject) ?? 'math'
          return rng.chance(0.7)
            ? { text: 'You copied your neighbor and got a B.', tone: 'neutral', apply: (g) => void (g.classes!.grades[sub] = clamp(g.classes!.grades[sub] + 2)) }
            : { text: `${s.classes!.teachers[sub].name} caught you cheating. Zero, and a call home.`, tone: 'bad', stats: { happiness: -6 }, flags: { cheated_on_test: true }, apply: (g) => { g.classes!.grades[sub] = clamp(g.classes!.grades[sub] - 8); g.classes!.teachers[sub].mood = clamp(g.classes!.teachers[sub].mood - 20) } }
        },
      },
    ],
  },
  {
    id: 'teacher_clash',
    minAge: 9,
    maxAge: 17,
    cooldown: 3,
    weight: 0.6,
    when: (s) => !!classesOf(s) && SUBJECT_IDS.some((x) => s.classes!.teachers[x].mood < 35),
    focus: (s) => SUBJECT_IDS.find((x) => s.classes!.teachers[x].mood < 35),
    text: (s) => `${s.classes?.teachers[(s.flags.focus as Subject) ?? 'math'].name ?? 'Your teacher'} singled you out in front of the whole class again.`,
    choices: [
      { label: 'Talk to them after class', resolve: (s) => ({ text: 'You cleared the air with your teacher.', tone: 'good', apply: (g) => void (g.classes!.teachers[s.flags.focus as Subject].mood = clamp(g.classes!.teachers[s.flags.focus as Subject].mood + 15)) }) },
      { label: 'Talk back', resolve: (s) => ({ text: 'You talked back. The class loved it. Detention.', tone: 'neutral', stats: { happiness: 3 }, apply: (g) => void (g.classes!.teachers[s.flags.focus as Subject].mood = clamp(g.classes!.teachers[s.flags.focus as Subject].mood - 10)) }) },
      { label: 'Ask your parents to call the school', resolve: (s) => ({ text: 'Your parents called the principal. Things got better, slowly.', tone: 'neutral', apply: (g) => void (g.classes!.teachers[s.flags.focus as Subject].mood = clamp(g.classes!.teachers[s.flags.focus as Subject].mood + 8)) }) },
    ],
  },
  {
    id: 'science_fair',
    minAge: 10,
    maxAge: 17,
    cooldown: 4,
    weight: 0.5,
    when: (s) => !!classesOf(s),
    text: () => 'The science fair is coming up.',
    choices: [
      { label: 'Build a volcano', resolve: (_s, rng) => (rng.chance(0.5) ? { text: 'Your volcano erupted perfectly. Honorable mention.', tone: 'good', apply: (g) => void (g.classes!.grades.science = clamp(g.classes!.grades.science + 4)) } : { text: 'Your volcano fizzled. Everyone had a volcano.', tone: 'neutral' }) },
      { label: 'Go big: a robot', resolve: (s, rng) => (rng.chance(0.25 + s.stats.smarts / 250) ? { text: 'Your robot won first place!', tone: 'good', stats: { happiness: 8, smarts: 2 }, apply: (g) => void (g.classes!.grades.science = clamp(g.classes!.grades.science + 10)) } : { text: 'Your robot caught fire in front of the judges.', tone: 'bad', stats: { happiness: -5 } }) },
      { label: 'Have your parents do it', resolve: () => ({ text: 'Your dad built a working hovercraft. The judges were suspicious.', tone: 'neutral', apply: (g) => void (g.classes!.grades.science = clamp(g.classes!.grades.science + 2)) }) },
    ],
  },
]

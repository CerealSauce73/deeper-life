import { CAREERS_BY_ID, jobTitle, payCap, promote, type Field } from './careers'
import type { GameEvent } from './events'
import { mail } from './inbox'
import { canApplyUniversity } from './school'
import type { GameState } from './types'
import { aOrAn, clamp, fmtMoney } from './util'

const working = (s: GameState) => !!s.job && !CAREERS_BY_ID[s.job.careerId]?.partTime
const inField =
  (...fields: Field[]) =>
  (s: GameState) =>
    !!s.job && fields.includes(CAREERS_BY_ID[s.job.careerId]?.field ?? 'business')
const inJob =
  (...ids: string[]) =>
  (s: GameState) =>
    ids.includes(s.job?.careerId ?? '')
const title = (s: GameState) => (s.job ? jobTitle(s.job) : 'worker')
/** A raise, but never far past the pay band for the job. */
const raise = (pct: number) => (g: GameState) => void (g.job && (g.job.salary = Math.max(g.job.salary, Math.min(Math.round(payCap(g, g.job) * 1.15), Math.round(g.job.salary * (1 + pct))))))

export const WORK_EVENTS: GameEvent[] = [
  {
    id: 'credit_thief',
    minAge: 18,
    cooldown: 5,
    when: working,
    text: () => 'A coworker presented your project to the boss as their own idea.',
    choices: [
      {
        label: 'Call them out in the meeting',
        resolve: (_s, rng) =>
          rng.chance(0.5)
            ? { text: 'You had the receipts. Your boss saw who really did the work.', tone: 'good', performance: 12 }
            : { text: 'It turned into a shouting match. Nobody looked good.', tone: 'bad', performance: -6 },
      },
      { label: 'Quietly show your boss the emails', resolve: () => ({ text: 'Your boss quietly fixed the record. The thief got a talking-to.', tone: 'good', performance: 8 }) },
      { label: 'Let it go', resolve: () => ({ text: 'You let it slide. It still bugs you.', tone: 'neutral', stats: { happiness: -4 } }) },
    ],
  },
  {
    id: 'bad_boss',
    minAge: 18,
    cooldown: 6,
    when: working,
    text: () => 'Your new boss micromanages everything, yells in meetings and texts you at midnight.',
    choices: [
      { label: 'Put your head down and survive', resolve: () => ({ text: 'You endured it. It took a toll.', tone: 'neutral', stats: { happiness: -8, health: -2 }, performance: 4 }) },
      {
        label: 'Complain to HR',
        resolve: (_s, rng) =>
          rng.chance(0.5)
            ? { text: 'HR stepped in. Your boss was moved to another team.', tone: 'good', stats: { happiness: 6 } }
            : { text: 'HR did nothing, and your boss found out you complained.', tone: 'bad', performance: -12 },
      },
      { label: 'Start job hunting', resolve: () => ({ text: 'You polished your resume. Recruiters are calling.', tone: 'neutral', schedule: [{ eventId: 'headhunter', inYears: 1 }] }) },
    ],
  },
  {
    id: 'raise_talk',
    minAge: 18,
    cooldown: 4,
    when: (s) => working(s) && !s.job!.businessId && !s.job!.partner && !s.job!.seat && (s.job?.performance ?? 0) >= 55,
    text: (s) => `It's review season and you're doing well as ${aOrAn(title(s))}. How do you ask for a raise?`,
    choices: [
      {
        label: 'Ask for 5%',
        resolve: (_s, rng) => (rng.chance(0.8) ? { text: 'Your boss agreed to a 5% raise.', tone: 'good', apply: raise(0.05) } : { text: 'Budgets are tight. No raise this year.', tone: 'neutral' }),
      },
      {
        label: 'Ask for 15% with market data',
        resolve: (s, rng) =>
          rng.chance(0.25 + (s.job!.performance - 55) / 100)
            ? { text: 'You made a great case and got 15%!', tone: 'good', stats: { happiness: 6 }, apply: raise(0.15) }
            : { text: 'They countered with 4%. You took it.', tone: 'neutral', apply: raise(0.04) },
      },
      {
        label: 'Say you have another offer',
        resolve: (_s, rng) =>
          rng.chance(0.5)
            ? { text: 'They matched it with a 20% raise.', tone: 'good', apply: raise(0.2) }
            : { text: '"Then you should take it." You were let go.', tone: 'bad', stats: { happiness: -12 }, apply: (g) => void (g.job = null) },
      },
    ],
  },
  {
    id: 'headhunter',
    minAge: 21,
    cooldown: 5,
    when: (s) => working(s) && !s.job!.employer && (s.job?.performance ?? 0) >= 50 && s.job!.salary < payCap(s, s.job!),
    text: (s) => `A recruiter offers you the same job at a rival company for ${fmtMoney(Math.round((s.job?.salary ?? 0) * 1.25))} a year.`,
    choices: [
      {
        label: 'Take it',
        resolve: () => ({
          text: `You jumped ship for a 25% raise.`,
          tone: 'good',
          stats: { happiness: 5 },
          apply: (g) => {
            if (g.job) {
              raise(0.25)(g)
              g.job.performance = 50
              g.job.yearsAtLevel = 0
            }
          },
        }),
      },
      {
        label: 'Use it to get a raise',
        resolve: (_s, rng) =>
          rng.chance(0.6)
            ? { text: 'Your company matched part of it with a 12% raise.', tone: 'good', apply: raise(0.12) }
            : { text: 'They told you to go. You took the new job instead.', tone: 'neutral', apply: raise(0.25) },
      },
      { label: 'Stay loyal', resolve: () => ({ text: 'You turned the recruiter down.', tone: 'neutral', performance: 3 }) },
    ],
  },
  {
    id: 'crunch_time',
    minAge: 18,
    cooldown: 3,
    when: inField('tech', 'business', 'law', 'creative'),
    text: () => 'A huge deadline is coming and the whole team is working weekends.',
    choices: [
      {
        label: 'Pull all-nighters',
        resolve: () => ({ text: 'You crushed the deadline. You also forgot what sleep feels like.', tone: 'good', performance: 14, stats: { health: -4, happiness: -4 } }),
      },
      {
        label: 'Work smart and go home at six',
        resolve: (_s, rng) =>
          rng.chance(0.6) ? { text: 'Your focused work was plenty.', tone: 'good', performance: 5 } : { text: 'You fell behind and your boss noticed.', tone: 'bad', performance: -8 },
      },
    ],
  },
  {
    id: 'work_injury',
    minAge: 18,
    cooldown: 6,
    weight: 0.8,
    when: inField('trades', 'public'),
    text: () => 'A ladder gave way on the job and you fell hard.',
    choices: [
      { label: "File for workers' comp", resolve: () => ({ text: "Workers' comp paid your bills while you healed.", tone: 'neutral', stats: { health: -10 }, money: 4_000 }) },
      {
        label: 'Tough it out and keep working',
        resolve: () => ({ text: 'You kept working through the pain. Your back has never been the same.', tone: 'bad', stats: { health: -15 }, performance: 6 }),
      },
    ],
  },
  {
    id: 'customer_meltdown',
    minAge: 14,
    cooldown: 3,
    when: inField('service', 'part_time'),
    text: () => 'A customer is screaming at you over a mistake that was not yours.',
    choices: [
      { label: 'Stay calm and fix it', resolve: () => ({ text: 'You kept your cool. Your manager was impressed.', tone: 'good', performance: 6 }) },
      { label: 'Get the manager', resolve: () => ({ text: 'The manager handled it.', tone: 'neutral' }) },
      {
        label: 'Yell back',
        resolve: (_s, rng) =>
          rng.chance(0.5) ? { text: 'The video went viral. People were on your side!', tone: 'good', stats: { happiness: 5 } } : { text: 'You were written up.', tone: 'bad', performance: -15 },
      },
    ],
  },
  {
    id: 'union_vote',
    minAge: 18,
    cooldown: 12,
    weight: 0.6,
    when: inField('trades', 'public', 'service', 'health'),
    text: () => 'Your coworkers are voting on whether to join a union.',
    choices: [
      {
        label: 'Vote yes and organize',
        resolve: (_s, rng) =>
          rng.chance(0.6)
            ? { text: 'The union won. Your next contract came with a raise.', tone: 'good', apply: raise(0.08) }
            : { text: 'The vote failed, and management remembers who organized.', tone: 'bad', performance: -10 },
      },
      { label: 'Vote no', resolve: () => ({ text: 'You voted against the union.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'remote_offer',
    minAge: 21,
    cooldown: 10,
    when: inField('tech', 'business', 'creative', 'science'),
    text: () => 'Your company says you can work from home full time if you want.',
    choices: [
      { label: 'Work from home', resolve: () => ({ text: 'No more commute. You work in sweatpants now.', tone: 'good', stats: { happiness: 6 }, performance: -2 }) },
      { label: 'Keep going to the office', resolve: () => ({ text: 'You kept showing up in person. The boss notices.', tone: 'neutral', performance: 5 }) },
    ],
  },
  {
    id: 'big_promotion_offer',
    minAge: 25,
    cooldown: 8,
    when: (s) => working(s) && !!s.job && !s.job.employer && s.job.performance >= 70 && s.job.level < CAREERS_BY_ID[s.job.careerId].ladder.length - 1,
    text: (s) => `Your boss offers you a promotion to ${CAREERS_BY_ID[s.job!.careerId].ladder[s.job!.level + 1].title}, but you'd have to move to another city.`,
    choices: [
      {
        label: 'Take it and move',
        resolve: () => ({ text: 'You took the promotion and packed your life into boxes.', tone: 'good', stats: { happiness: 4 }, closeness: { friend: -10 }, apply: (g) => promote(g.job!) }),
      },
      { label: 'Stay where your life is', resolve: () => ({ text: 'You turned it down to stay close to your people.', tone: 'neutral', closeness: { friend: 3, mother: 3, father: 3 } }) },
    ],
  },
  // ---------- Job-specific ----------
  {
    id: 'fire_rescue',
    minAge: 18,
    cooldown: 4,
    when: inJob('firefighter'),
    text: () => 'A house is fully on fire. A neighbor screams that a child is still inside.',
    choices: [
      {
        label: 'Go in',
        resolve: (_s, rng) =>
          rng.chance(0.75)
            ? { text: 'You carried the child out. The city gave you a medal.', tone: 'good', performance: 20, stats: { happiness: 12 }, apply: (g) => void (g.renown.fame = clamp(g.renown.fame + 3)) }
            : { text: 'You got the child out but were badly burned.', tone: 'neutral', stats: { health: -25 }, performance: 15 },
      },
      { label: 'Wait for the ladder truck', resolve: () => ({ text: 'The ladder crew got the child out. You did it by the book.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'pilot_emergency',
    minAge: 21,
    cooldown: 8,
    when: inJob('pilot'),
    text: () => 'Both engines lost power after a bird strike. You have seconds to decide.',
    choices: [
      {
        label: 'Land on the river',
        resolve: (s, rng) =>
          rng.chance(0.6 + s.stats.smarts / 400)
            ? {
                text: 'You landed on the river and everyone walked away. You are a national hero.',
                tone: 'good',
                performance: 30,
                stats: { happiness: 15 },
                apply: (g) => {
                  g.renown.fame = clamp(g.renown.fame + 20)
                  g.renown.image = clamp(g.renown.image + 15)
                },
              }
            : { text: 'The landing was rough. Several people were hurt.', tone: 'bad', stats: { happiness: -15 } },
      },
      {
        label: 'Try for the airport',
        resolve: (_s, rng) =>
          rng.chance(0.45)
            ? { text: 'You glided onto the runway with nothing to spare.', tone: 'good', performance: 20, apply: (g) => void (g.renown.fame = clamp(g.renown.fame + 8)) }
            : { text: 'You came down short of the runway. The crash made world news.', tone: 'bad', stats: { health: -30, happiness: -20 }, apply: (g) => void (g.job = null) },
      },
    ],
  },
  {
    id: 'food_critic',
    minAge: 18,
    cooldown: 4,
    when: inJob('chef'),
    text: () => 'A famous food critic just sat down in your restaurant.',
    choices: [
      {
        label: 'Cook your signature dish',
        resolve: (_s, rng) =>
          rng.chance(0.6)
            ? { text: 'Four stars. Reservations are booked for months.', tone: 'good', performance: 15, apply: raise(0.1) }
            : { text: 'The review called your food "aggressively fine."', tone: 'bad', performance: -6 },
      },
      {
        label: 'Try something bold',
        resolve: (_s, rng) =>
          rng.chance(0.4)
            ? {
                text: 'The critic called it "the dish of the decade."',
                tone: 'good',
                performance: 25,
                apply: (g) => {
                  raise(0.2)(g)
                  g.renown.fame = clamp(g.renown.fame + 4)
                },
              }
            : { text: 'The critic sent it back.', tone: 'bad', performance: -12 },
      },
    ],
  },
  {
    id: 'journalist_scoop',
    minAge: 21,
    cooldown: 5,
    when: inJob('journalist'),
    text: () => 'A source hands you documents showing a senator took bribes.',
    choices: [
      {
        label: 'Verify everything, then publish',
        resolve: (_s, rng) =>
          rng.chance(0.7)
            ? { text: 'Your story brought down a senator. You won a major journalism prize.', tone: 'good', performance: 25, apply: (g) => void (g.renown.fame = clamp(g.renown.fame + 6)) }
            : { text: 'The documents turned out to be fakes. Good thing you checked.', tone: 'neutral' },
      },
      {
        label: 'Rush it out first',
        resolve: (_s, rng) =>
          rng.chance(0.4)
            ? { text: 'You beat every other paper. Huge scoop.', tone: 'good', performance: 20 }
            : { text: 'The documents were fake. You had to retract the story.', tone: 'bad', performance: -25, apply: (g) => void (g.renown.image = clamp(g.renown.image - 6)) },
      },
      { label: 'Sit on it', resolve: () => ({ text: 'You held the story. Another paper ran it a week later.', tone: 'neutral', performance: -5 }) },
    ],
  },
  {
    id: 'teacher_student',
    minAge: 22,
    cooldown: 5,
    when: inJob('teacher', 'professor', 'tutor_job'),
    text: () => 'One of your students is failing and seems to be having a hard time at home.',
    choices: [
      {
        label: 'Stay after class to help',
        resolve: () => ({ text: 'You tutored them all year. They passed, and wrote you a letter you will keep forever.', tone: 'good', stats: { happiness: 8 }, performance: 6 }),
      },
      { label: 'Report it to the counselor', resolve: () => ({ text: 'The counselor got the family help.', tone: 'good', stats: { happiness: 3 } }) },
      { label: "It's not your job", resolve: () => ({ text: 'You stuck to the lesson plan.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'tenure_review',
    minAge: 30,
    once: true,
    when: (s) => s.job?.careerId === 'professor' && s.job.level === 1 && s.job.yearsAtLevel >= 4,
    text: () => 'Your tenure review is this year. Publish or perish.',
    choices: [
      {
        label: 'Publish like crazy',
        resolve: (s, rng) =>
          rng.chance(0.4 + s.stats.smarts / 250)
            ? { text: 'You got tenure. You can never be fired now.', tone: 'good', stats: { happiness: 12 }, apply: (g) => promote(g.job!) }
            : { text: 'Tenure denied. You have a year to find a new job.', tone: 'bad', stats: { happiness: -15 }, apply: (g) => void (g.job = null) },
      },
      {
        label: 'Focus on teaching',
        resolve: (_s, rng) =>
          rng.chance(0.3)
            ? { text: 'Your students lobbied for you. You got tenure!', tone: 'good', apply: (g) => promote(g.job!) }
            : { text: 'Tenure denied.', tone: 'bad', stats: { happiness: -15 }, apply: (g) => void (g.job = null) },
      },
    ],
  },
  {
    id: 'big_trial',
    minAge: 25,
    cooldown: 5,
    when: inJob('lawyer', 'judge'),
    text: (s) => (s.job?.careerId === 'judge' ? 'A famous murder trial lands in your courtroom. The whole country is watching.' : 'You land a famous client in a case the whole country is watching.'),
    choices: [
      {
        label: 'Give it everything',
        resolve: (_s, rng) =>
          rng.chance(0.55)
            ? {
                text: 'You handled it brilliantly. Everyone knows your name now.',
                tone: 'good',
                performance: 20,
                apply: (g) => {
                  g.renown.fame = clamp(g.renown.fame + 6)
                  raise(0.1)(g)
                },
              }
            : { text: 'It went badly, on live TV.', tone: 'bad', performance: -10 },
      },
      { label: 'Play it safe', resolve: () => ({ text: 'You kept it by the book.', tone: 'neutral', performance: 5 }) },
    ],
  },
  {
    id: 'honorary_degree',
    minAge: 30,
    once: true,
    when: (s) => s.renown.fame >= 50 && s.renown.image >= 55,
    text: () => '',
    resolve: () => ({
      text: 'A university gave you an honorary doctorate and asked you to give the commencement speech.',
      tone: 'good',
      stats: { happiness: 8 },
      apply: (g) => {
        g.flags.honorary_degree = true
        mail(g, 'Office of the President', 'Honorary doctorate', 'It is our honor to confer upon you the degree of Doctor of Humane Letters, honoris causa.', 'good')
      },
    }),
  },
  {
    id: 'go_back_to_school',
    minAge: 26,
    cooldown: 10,
    weight: 0.5,
    when: (s) => working(s) && canApplyUniversity(s),
    text: () => 'Your boss says you would be promoted faster with a degree. The company will pay half of an online program.',
    choices: [
      {
        label: 'Enroll online at night',
        resolve: () => ({ text: 'You signed up for online classes.', tone: 'good', apply: (g) => void (g.flags.college_offer = 'online'), money: 4_500, next: 'pick_major' }),
      },
      { label: 'Not now', resolve: () => ({ text: 'You passed on going back to school.', tone: 'neutral' }) },
    ],
  },
]

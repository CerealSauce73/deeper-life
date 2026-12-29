import { BUSINESSES, buyOutPrice, changeInvestorRep, payDamages } from './business'
import { legalShield } from './team'
import { CAREERS_BY_ID, jobTitle, payCap } from './careers'
import { remember } from './bonds'
import { protection } from './luxury'
import type { GameEvent } from './events'
import { mortgage } from './money'
import { LOCATIONS, askingRent, propertyTitle } from './realestate'
import { collegeName, FIELDS, MAJORS, applyToUniversity, collegeOf, parentsWillPay, popularityOf, setTuition, startUniversity, tuitionOf } from './school'
import type { Business, GameState, Major } from './types'
import type { Rng } from './rng'
import { twoSchools } from './schoolnames'
import { accepted, closeSeason, enroll, enrollLabel, holdOut, waitlisted } from './admissions'
import { openOffer, offerLabel, recruitOf, signOffer } from './youth'
import { addLog, aOrAn, clamp, fmtMoney, people, spouseOrPartner } from './util'

const majorChoice = (major: Major, label: string) => ({
  label,
  resolve: (s: GameState) =>
    // A committed recruit on an athletic scholarship skips the tuition question.
    s.athlete?.scholarship && s.athlete.youth?.college && s.flags.college_offer !== 'community' && s.flags.college_offer !== 'online'
      ? {
          text: `You declared a major in ${label}. Your athletic scholarship covers everything. Time to play!`,
          tone: 'good' as const,
          apply: (st: GameState) => {
            startUniversity(st, major)
            setTuition(st, 'scholarship', tuitionOf(st))
          },
        }
      : s.flags.college_net === 0 && s.flags.college_offer !== 'community' && s.flags.college_offer !== 'online'
        ? {
            text: `You declared a major in ${label}. Your financial aid covers all of tuition.`,
            tone: 'good' as const,
            apply: (st: GameState) => {
              startUniversity(st, major)
              setTuition(st, 'scholarship', 0)
            },
          }
        : { text: `You declared a major in ${label}.`, tone: 'neutral' as const, apply: (st: GameState) => startUniversity(st, major), next: 'pay_tuition' },
})

/** A rented-out property with tenants in it. */
const rental = (s: GameState) => s.properties.find((p) => p.use === 'rental' && p.occupied > 0)
/** A property you own but don't live in. */
const investment = (s: GameState) => s.properties.find((p) => p.use !== 'residence' && !p.build)
/** Developers offer a premium, rounded to a nice number (deterministic so the text and result agree). */
const offer = (value: number) => Math.round((value * 1.25) / 1000) * 1000

const firstBiz = (s: GameState, f: (b: Business) => boolean = () => true) => s.businesses.find(f)
function tweakBiz(s: GameState, id: string, f: (b: Business) => unknown) {
  const b = s.businesses.find((x) => x.id === id)
  if (b) f(b)
}
/** Pays damages and logs who ended up paying them. */
function damagesText(s: GameState, id: string, amount: number) {
  const b = s.businesses.find((x) => x.id === id)
  if (b) addLog(s, payDamages(s, b, amount), 'bad')
}
/** A partner's stake passes to an outside investor. */
function toInvestor(s: GameState, id: string) {
  tweakBiz(s, id, (x) => {
    const h = x.shareholders.find((y) => y.kind === 'partner')
    if (h) Object.assign(h, { kind: 'investor', name: 'Ridgeway Capital', personId: undefined })
  })
}
const sharkLoan = (s: GameState) => s.loans.find((l) => l.kind === 'shark')

/** You heard back from colleges this year and got in (or onto a waitlist) somewhere. */
const decided = (s: GameState) => accepted(s).length + waitlisted(s).length > 0

function decisionChoices() {
  return [
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({
      label: `Enroll at accepted school ${i + 1}`,
      text: (s: GameState) => enrollLabel(s, i),
      hidden: (s: GameState) => !accepted(s)[i],
      top: true,
      resolve: (s: GameState, rng: Rng) => enroll(s, rng, accepted(s)[i].school)!,
    })),
    ...[0, 1].map((i) => ({
      label: `Hold out for waitlist ${i + 1}`,
      text: (s: GameState) => (waitlisted(s)[i] ? `Wait on ${waitlisted(s)[i].school}'s waitlist${accepted(s).length ? '' : ' (no other offers)'}` : ''),
      hidden: (s: GameState) => !waitlisted(s)[i],
      top: true,
      resolve: (s: GameState, rng: Rng) => holdOut(s, rng, waitlisted(s)[i].school)!,
    })),
  ]
}

const spouse = (s: GameState) => people(s, 'spouse')[0]
const kid = (s: GameState) => people(s, 'child').find((c) => c.age >= 13 && c.age <= 17)

/** Events for school, work, money and relationships (step 2 life systems). */
export const LIFE_EVENTS: GameEvent[] = [
  // ---------- School ----------
  {
    id: 'after_high_school',
    scheduledOnly: true,
    text: () => "You've finished high school. What's next?",
    choices: [
      {
        label: 'Apply to an elite university',
        text: (s) => (recruitOf(s) ? `Enroll at ${recruitOf(s)} as a recruited ${s.athlete!.sport === 'chess' ? 'chess player' : 'athlete'}` : `Apply to ${twoSchools(s, 'elite')[0]} (elite)`),
        hidden: (s) => decided(s) && !recruitOf(s),
        resolve: (s, rng) => applyToUniversity(s, rng, 'elite', recruitOf(s) ? undefined : twoSchools(s, 'elite')[0])!,
      },
      {
        label: 'Apply to another elite university',
        text: (s) => `Apply to ${twoSchools(s, 'elite')[1]} (elite)`,
        hidden: (s) => decided(s) || !!recruitOf(s) || twoSchools(s, 'elite')[0] === twoSchools(s, 'elite')[1],
        resolve: (s, rng) => applyToUniversity(s, rng, 'elite', twoSchools(s, 'elite')[1])!,
      },
      {
        label: 'Apply to a state university',
        text: (s) => `Apply to ${twoSchools(s, 'state')[0]} (state school)`,
        hidden: (s) => decided(s) || !!recruitOf(s),
        resolve: (s, rng) => applyToUniversity(s, rng, 'state', twoSchools(s, 'state')[0])!,
      },
      {
        label: 'Apply to another state university',
        text: (s) => `Apply to ${twoSchools(s, 'state')[1]} (state school)`,
        hidden: (s) => decided(s) || !!recruitOf(s) || twoSchools(s, 'state')[0] === twoSchools(s, 'state')[1],
        resolve: (s, rng) => applyToUniversity(s, rng, 'state', twoSchools(s, 'state')[1])!,
      },
      { label: 'Go to community college', resolve: (s, rng) => applyToUniversity(s, rng, 'community')! },
      { label: 'Start working', resolve: () => ({ text: 'You decided to skip college and start working. Check the Work tab for jobs.', tone: 'neutral' }) },
      { label: 'Take a gap year', resolve: (_s, rng) => ({ text: 'You took a gap year to travel and figure things out.', tone: 'good', stats: { happiness: rng.int(6, 12) }, money: -1500 }) },
      // Uncommitted scholarship offers can be signed right here (listed first, kept last so choice 0 is always there).
      ...[0, 1, 2].map((i) => ({
        label: `Sign scholarship offer ${i + 1}`,
        text: (s: GameState) => offerLabel(s, i),
        hidden: (s: GameState) => !openOffer(s, i),
        top: true,
        resolve: (s: GameState, rng: Rng) => signOffer(s, rng, openOffer(s, i)!.school)!,
      })),
      // Where you got in this spring, best first (listed first, kept last so choice 0 is always there).
      ...decisionChoices(),
    ],
  },
  {
    id: 'college_decision',
    scheduledOnly: true,
    text: (s) =>
      s.education.stage === 'university'
        ? `Transfer decisions are in. Stay at ${collegeName(s)}, or move?`
        : `Your college decisions are in. ${accepted(s).length ? `You got into ${accepted(s).length} school${accepted(s).length === 1 ? '' : 's'}.` : 'You are on a waitlist.'} Where will you go?`,
    choices: [
      {
        label: 'Not this year',
        text: (s) => (s.education.stage === 'university' ? `Stay at ${collegeName(s)}` : 'Turn them all down for now'),
        resolve: (s) => ({
          text: s.education.stage === 'university' ? `You decided to stay at ${collegeName(s)}.` : 'You turned down your offers. You can apply again next year.',
          tone: 'neutral',
          apply: (g) => closeSeason(g),
        }),
      },
      ...decisionChoices(),
    ],
  },
  {
    id: 'pick_major',
    scheduledOnly: true,
    text: (s) =>
      `What do you want to study at ${typeof s.flags.college_school === 'string' ? s.flags.college_school : s.flags.college_offer === 'community' ? 'community college' : s.flags.college_offer === 'online' ? 'your online university' : 'university'}?`,
    choices: FIELDS.map((f) => ({ label: f.label, resolve: () => ({ text: '', next: `pick_major_${f.id}` }) })),
  },
  ...FIELDS.map((f) => ({
    id: `pick_major_${f.id}`,
    scheduledOnly: true,
    text: () => `${f.label}: which major?`,
    choices: f.majors.map((m) => majorChoice(m, MAJORS[m])),
  })),
  {
    id: 'pay_tuition',
    scheduledOnly: true,
    text: (s) => `${collegeName(s)} costs ${fmtMoney(tuitionOf(s))} a year. How will you pay for it?`,
    choices: [
      {
        label: 'Ask your parents',
        resolve: (s, rng) =>
          parentsWillPay(s, rng)
            ? {
                text: 'Your parents agreed to pay for your degree!',
                tone: 'good',
                stats: { happiness: 6 },
                closeness: { mother: 5, father: 5 },
                apply: (st) => setTuition(st, 'parents', tuitionOf(st)),
              }
            : s.money >= tuitionOf(s) * 2
              ? { text: "Your parents said they couldn't help, so you're paying it yourself.", tone: 'neutral', apply: (st) => setTuition(st, 'self', tuitionOf(st)) }
              : { text: "Your parents said they couldn't help. You took out student loans.", tone: 'bad', apply: (st) => setTuition(st, 'loans', tuitionOf(st)) },
      },
      {
        label: 'Apply for a scholarship',
        resolve: (s, rng) =>
          s.athlete?.scholarship && collegeOf(s) !== 'community'
            ? { text: 'Your athletic scholarship covers everything. Time to play!', tone: 'good', stats: { happiness: 12 }, apply: (st) => setTuition(st, 'scholarship', tuitionOf(st)) }
            : rng.chance(Math.max(0.03, (s.education.grades - 70) / 30 + ((s.education.sat ?? 1000) - 1300) / 1000))
              ? { text: 'You won a full scholarship!', tone: 'good', stats: { happiness: 12 }, apply: (st) => setTuition(st, 'scholarship', tuitionOf(st)) }
              : { text: "You didn't get the scholarship. You took out student loans.", tone: 'bad', apply: (st) => setTuition(st, 'loans', tuitionOf(st)) },
      },
      { label: 'Take out student loans', resolve: () => ({ text: 'You signed up for student loans.', tone: 'neutral', apply: (st) => setTuition(st, 'loans', tuitionOf(st)) }) },
      {
        label: 'Pay with savings',
        resolve: (s) =>
          s.money >= tuitionOf(s)
            ? { text: 'You paid tuition out of your savings.', tone: 'neutral', apply: (st) => setTuition(st, 'self', tuitionOf(st)) }
            : { text: "You didn't have enough saved, so you took out student loans.", tone: 'bad', apply: (st) => setTuition(st, 'loans', tuitionOf(st)) },
      },
    ],
  },
  {
    id: 'school_play',
    minAge: 8,
    maxAge: 17,
    once: true,
    when: (s) => !!s.education.stage,
    text: () => 'Your school is holding auditions for the school play.',
    choices: [
      {
        label: 'Audition for the lead',
        resolve: (s, rng) =>
          rng.chance(0.2 + s.stats.looks / 200)
            ? { text: 'You landed the lead role and stole the show!', tone: 'good', stats: { happiness: 10, looks: 2 }, flags: { stage_presence: true } }
            : { text: 'You got cast as "Tree #3".', tone: 'neutral', stats: { happiness: -2 } },
      },
      { label: 'Work backstage', resolve: () => ({ text: 'You built the sets and made friends with the crew.', tone: 'good', addPerson: 'friend' }) },
      { label: 'Pass', resolve: () => ({ text: 'You skipped the school play.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'skip_school_temptation',
    minAge: 13,
    maxAge: 17,
    cooldown: 3,
    when: (s) => s.education.stage === 'high' || s.education.stage === 'middle',
    text: () => 'Your friends are skipping school to go to the beach.',
    choices: [
      {
        label: 'Go with them',
        resolve: (_s, rng) =>
          rng.chance(0.35)
            ? { text: 'The school called your parents. You were grounded for a month.', tone: 'bad', grades: -5, closeness: { mother: -5, father: -5 }, stats: { happiness: -3 } }
            : { text: 'Best day of the year. Nobody found out.', tone: 'good', stats: { happiness: 7 }, grades: -2 },
      },
      { label: 'Stay in class', resolve: () => ({ text: 'You stayed in class.', tone: 'neutral', grades: 2 }) },
    ],
  },
  {
    id: 'college_party',
    minAge: 18,
    maxAge: 26,
    cooldown: 2,
    when: (s) => s.education.stage === 'university',
    text: () => 'Your roommate is throwing a huge party the night before your midterm.',
    choices: [
      {
        label: 'Party all night',
        resolve: (_s, rng) =>
          rng.chance(0.5)
            ? { text: 'You partied all night and bombed your midterm.', tone: 'bad', grades: -10, stats: { happiness: 6, health: -3 } }
            : { text: 'You partied all night and still passed. Legendary.', tone: 'good', stats: { happiness: 8 } },
      },
      { label: 'Study in the library', resolve: () => ({ text: 'You studied in the library and crushed the midterm.', tone: 'good', grades: 8 }) },
    ],
  },
  {
    id: 'professor_mentor',
    minAge: 19,
    once: true,
    weight: 0.6,
    when: (s) => (s.education.stage === 'university' || s.education.stage === 'grad_school') && s.education.grades >= 75,
    text: () => '',
    resolve: () => ({ text: 'A professor noticed your work and took you under their wing.', tone: 'good', stats: { smarts: 5 }, grades: 6, flags: { mentor: true } }),
  },

  {
    id: 'school_bully',
    minAge: 7,
    maxAge: 16,
    cooldown: 4,
    when: (s) => s.education.stage === 'elementary' || s.education.stage === 'middle' || s.education.stage === 'high',
    text: () => 'A bully has been picking on you at school.',
    choices: [
      {
        label: 'Fight back',
        resolve: (s, rng) =>
          rng.chance(0.3 + s.stats.health / 200)
            ? { text: 'You knocked the bully down. Nobody bothers you anymore.', tone: 'good', stats: { happiness: 6 }, apply: (g) => void (g.education.popularity = clamp(popularityOf(g) + 6)) }
            : { text: 'You lost the fight and got a black eye.', tone: 'bad', stats: { health: -5, happiness: -6 } },
      },
      {
        label: 'Tell a teacher',
        resolve: () => ({ text: 'The teacher stepped in. Some kids called you a snitch.', tone: 'neutral', apply: (g) => void (g.education.popularity = clamp(popularityOf(g) - 3)) }),
      },
      { label: 'Ignore them', resolve: () => ({ text: 'You ignored the bully. It still hurt.', tone: 'bad', stats: { happiness: -4 } }) },
    ],
  },
  {
    id: 'science_fair',
    minAge: 9,
    maxAge: 17,
    cooldown: 3,
    weight: 0.7,
    when: (s) => s.education.stage === 'elementary' || s.education.stage === 'middle' || s.education.stage === 'high',
    text: () => "It's science fair season.",
    choices: [
      {
        label: 'Build something ambitious',
        resolve: (s, rng) =>
          rng.chance(s.stats.smarts / 140 + (s.education.clubs?.includes('robotics') ? 0.2 : 0))
            ? { text: 'Your project won first place at the state science fair!', tone: 'good', stats: { smarts: 3, happiness: 8 }, grades: 6, flags: { science_fair: true } }
            : { text: 'Your volcano exploded all over the judges.', tone: 'bad', stats: { happiness: -4 } },
      },
      { label: 'Do something simple', resolve: () => ({ text: 'You made a solid, simple project and got a B.', tone: 'neutral', grades: 2 }) },
    ],
  },
  {
    id: 'school_crush',
    minAge: 12,
    maxAge: 17,
    cooldown: 3,
    when: (s) => !!s.education.stage && !s.family.some((r) => r.alive && (r.relation === 'partner' || r.relation === 'spouse')),
    text: () => 'You have a huge crush on someone in your class.',
    choices: [
      {
        label: 'Ask them out',
        resolve: (s, rng) =>
          rng.chance(0.25 + popularityOf(s) / 200 + s.stats.looks / 300)
            ? { text: 'They said yes!', tone: 'good', stats: { happiness: 10 }, addPerson: 'partner' }
            : { text: 'They laughed and said no. In front of everyone.', tone: 'bad', stats: { happiness: -8 } },
      },
      { label: 'Keep it to yourself', resolve: () => ({ text: 'You kept your crush a secret.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'teachers_pet',
    minAge: 8,
    maxAge: 18,
    once: true,
    weight: 0.5,
    when: (s) => !!s.education.stage && s.education.grades >= 85,
    text: () => '',
    resolve: () => ({ text: 'Your favorite teacher wrote you a glowing recommendation for the future.', tone: 'good', flags: { recommendation: true }, grades: 3 }),
  },
  {
    id: 'senioritis',
    minAge: 17,
    maxAge: 18,
    once: true,
    when: (s) => s.education.stage === 'high',
    text: () => "It's senior year and you can't bring yourself to care about school anymore.",
    choices: [
      { label: 'Coast to graduation', resolve: () => ({ text: 'You coasted. Your grades slipped a little.', tone: 'neutral', grades: -6, stats: { happiness: 6 } }) },
      { label: 'Finish strong', resolve: () => ({ text: 'You pushed through and finished strong.', tone: 'good', grades: 5 }) },
    ],
  },
  {
    id: 'college_roommate',
    minAge: 18,
    maxAge: 24,
    once: true,
    when: (s) => s.education.stage === 'university' && s.education.yearsInStage === 0,
    text: () => 'Your new roommate is a slob who blasts music at 3 a.m.',
    choices: [
      {
        label: 'Talk it out',
        resolve: (_s, rng) =>
          rng.chance(0.6)
            ? { text: 'You worked it out and became close friends.', tone: 'good', addPerson: 'friend' }
            : { text: "They didn't change. It was a long year.", tone: 'bad', stats: { happiness: -5 } },
      },
      { label: 'Request a new room', resolve: () => ({ text: 'Housing moved you to a quieter dorm.', tone: 'neutral' }) },
    ],
  },

  // ---------- Work ----------
  {
    id: 'coworker_credit',
    minAge: 18,
    cooldown: 6,
    when: (s) => !!s.job && !CAREERS_BY_ID[s.job.careerId]?.partTime,
    text: () => 'A coworker took credit for your project in a meeting with the boss.',
    choices: [
      {
        label: 'Call them out',
        resolve: (_s, rng) =>
          rng.chance(0.5)
            ? { text: 'You showed the boss your emails. Your coworker was put on notice.', tone: 'good', performance: 10, stats: { happiness: 5 } }
            : { text: 'It turned into an ugly fight. The boss was annoyed with you both.', tone: 'bad', performance: -8 },
      },
      { label: 'Let it go', resolve: () => ({ text: 'You let it go, but it ate at you.', tone: 'neutral', stats: { happiness: -5 } }) },
      { label: 'Talk to them privately', resolve: () => ({ text: 'Your coworker apologized and owned up to it.', tone: 'good', performance: 4, addPerson: 'friend' }) },
    ],
  },
  {
    id: 'big_project',
    minAge: 18,
    cooldown: 5,
    when: (s) => !!s.job,
    text: (s) => `Your boss offers you the lead on a big project. As ${aOrAn(jobTitle(s.job!))}, it's a stretch.`,
    choices: [
      {
        label: 'Take it on',
        resolve: (s, rng) =>
          rng.chance(0.3 + s.stats.smarts / 160)
            ? { text: 'The project was a hit. Everyone knows your name now.', tone: 'good', performance: 20, stats: { happiness: 6 }, money: 2000 }
            : { text: 'The project fell apart and you took the blame.', tone: 'bad', performance: -15, stats: { happiness: -6 } },
      },
      { label: 'Pass on it', resolve: () => ({ text: 'You passed on the project.', tone: 'neutral', performance: -3 }) },
    ],
  },
  {
    id: 'year_end_bonus',
    minAge: 18,
    cooldown: 3,
    weight: 0.7,
    when: (s) => !!s.job && s.job.performance >= 65,
    text: () => '',
    resolve: (s, rng) => {
      const bonus = Math.round((s.job!.salary * rng.int(5, 15)) / 100)
      return { text: `Your strong year earned you a ${fmtMoney(bonus)} bonus.`, tone: 'good', money: bonus, stats: { happiness: 5 } }
    },
  },
  {
    id: 'poached',
    minAge: 22,
    cooldown: 8,
    weight: 0.5,
    when: (s) => !!s.job && s.job.performance >= 70 && s.job.yearsInCareer >= 3,
    text: (s) => `A rival company wants to hire you away as ${aOrAn(jobTitle(s.job!))} with a 25% raise.`,
    choices: [
      {
        label: 'Take the offer',
        resolve: () => ({
          text: 'You jumped ship for more money.',
          tone: 'good',
          stats: { happiness: 4 },
          apply: (st) => {
            const j = st.job
            if (!j) return
            j.salary = Math.max(j.salary, Math.min(Math.round(payCap(st, j) * 1.15), Math.round(j.salary * 1.25)))
            j.performance = 50
            j.yearsAtLevel = 0
          },
        }),
      },
      { label: 'Stay loyal', resolve: () => ({ text: 'You stayed. Your boss noticed your loyalty.', tone: 'good', performance: 8 }) },
    ],
  },

  // ---------- Money & home ----------
  {
    id: 'burst_pipe',
    minAge: 18,
    cooldown: 6,
    weight: 0.7,
    when: (s) => s.home.kind === 'owned',
    text: () => '',
    resolve: (_s, rng) => {
      const cost = rng.int(3, 15) * 1000
      return { text: `A pipe burst in your home. Repairs cost ${fmtMoney(cost)}.`, tone: 'bad', money: -cost, stats: { happiness: -4 } }
    },
  },
  {
    id: 'noisy_neighbors',
    minAge: 18,
    cooldown: 5,
    when: (s) => s.home.kind === 'renting',
    text: () => 'Your upstairs neighbors party every night until 3am.',
    choices: [
      {
        label: 'Complain to the landlord',
        resolve: (_s, rng) => (rng.chance(0.5) ? { text: 'The landlord warned them and it got quieter.', tone: 'good' } : { text: 'The landlord did nothing.', tone: 'bad', stats: { happiness: -3 } }),
      },
      { label: 'Join the party', resolve: () => ({ text: 'You joined the party and made a new friend.', tone: 'good', stats: { happiness: 4, health: -2 }, addPerson: 'friend' }) },
      { label: 'Buy earplugs', resolve: () => ({ text: 'You learned to sleep through it.', tone: 'neutral', money: -20 }) },
    ],
  },
  {
    id: 'refinance',
    minAge: 25,
    once: true,
    weight: 0.6,
    when: (s) => (mortgage(s)?.balance ?? 0) > 50_000,
    text: () => 'Interest rates dropped. Your bank offers to refinance your mortgage for a $3,000 fee.',
    choices: [
      {
        label: 'Refinance',
        resolve: () => ({
          text: 'You refinanced. Your mortgage payment went down.',
          tone: 'good',
          money: -3000,
          apply: (st) => {
            const m = mortgage(st)!
            m.rate = 0.04
            m.payment = Math.round(m.payment * 0.85)
          },
        }),
      },
      { label: 'Keep it as is', resolve: () => ({ text: 'You kept your current mortgage.', tone: 'neutral' }) },
    ],
  },

  // ---------- Landlord & developer ----------
  {
    id: 'tenant_damage',
    minAge: 18,
    cooldown: 4,
    when: (s) => !!rental(s),
    text: () => '',
    resolve: (s, rng) => {
      const p = rental(s)!
      const cost = Math.round((rng.int(2, 8) * 1000 * Math.sqrt(p.units)) / 100) * 100
      return {
        text: `Tenants at ${p.address} left the place trashed. Repairs cost ${fmtMoney(cost)}.`,
        tone: 'bad',
        money: -cost,
        stats: { happiness: -3 },
        apply: (st) => {
          const q = st.properties.find((x) => x.id === p.id)!
          q.condition = Math.max(0, q.condition - 12)
        },
      }
    },
  },
  {
    id: 'tenant_late',
    minAge: 18,
    cooldown: 4,
    when: (s) => !!rental(s),
    text: (s) => `Your tenant at ${rental(s)!.address} lost their job and is three months behind on rent.`,
    choices: [
      {
        label: 'Evict them',
        resolve: (s) => ({ text: `You evicted the tenant at ${rental(s)!.address}. Lawyers cost $3,000.`, tone: 'bad', money: -3000, stats: { happiness: -3 }, flags: { evicted_tenant: true } }),
      },
      {
        label: 'Offer a payment plan',
        resolve: (s, rng) => {
          const rent = askingRent(rental(s)!)
          return rng.chance(0.6)
            ? { text: 'Your tenant got back on their feet and paid you every cent.', tone: 'good', stats: { happiness: 4 } }
            : { text: 'The payment plan fell apart. You never saw that rent.', tone: 'bad', money: -Math.round(rent / 4) }
        },
      },
      {
        label: 'Forgive the back rent',
        resolve: (s) => ({
          text: 'You forgave the back rent. Your tenant cried with relief.',
          tone: 'good',
          money: -Math.round(askingRent(rental(s)!) / 4),
          stats: { happiness: 6 },
          flags: { kind_landlord: true },
        }),
      },
    ],
  },
  {
    id: 'buyout_offer',
    minAge: 20,
    cooldown: 6,
    weight: 0.6,
    when: (s) => !!investment(s),
    text: (s) => {
      const p = investment(s)!
      return `A developer wants to buy your ${propertyTitle(p).toLowerCase()} at ${p.address} for ${fmtMoney(offer(p.value))}. It's worth about ${fmtMoney(p.value)}.`
    },
    choices: [
      {
        label: 'Sell it',
        resolve: (s) => {
          const p = investment(s)!
          const price = offer(p.value)
          return {
            text: `You sold ${p.address} to the developer for ${fmtMoney(price)}.`,
            tone: 'good',
            stats: { happiness: 6 },
            apply: (st) => {
              const owe = st.loans.filter((l) => l.propertyId === p.id).reduce((sum, l) => sum + l.balance, 0)
              st.money += Math.round(price * 0.97) - owe
              st.loans = st.loans.filter((l) => l.propertyId !== p.id)
              st.properties = st.properties.filter((x) => x.id !== p.id)
            },
          }
        },
      },
      { label: 'Turn it down', resolve: () => ({ text: 'You turned down the offer. Some things are worth holding onto.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'rezoned',
    minAge: 18,
    once: true,
    weight: 0.5,
    when: (s) => s.properties.some((p) => p.kind === 'land' && p.zoning === 'residential' && !p.build),
    text: () => '',
    resolve: (s) => {
      const p = s.properties.find((x) => x.kind === 'land' && x.zoning === 'residential' && !x.build)!
      return {
        text: `The city rezoned your land at ${p.address} for commercial use. Its value jumped.`,
        tone: 'good',
        stats: { happiness: 5 },
        apply: (st) => {
          const q = st.properties.find((x) => x.id === p.id)!
          q.zoning = 'commercial'
          q.value = Math.round((q.value * LOCATIONS[q.location].land.commercial) / LOCATIONS[q.location].land.residential)
        },
      }
    },
  },

  // ---------- Business ----------
  {
    id: 'health_inspection',
    minAge: 18,
    cooldown: 3,
    when: (s) => !!firstBiz(s, (b) => b.type === 'restaurant' || b.type === 'food_truck'),
    text: () => '',
    resolve: (s, rng) => {
      const b = firstBiz(s, (x) => x.type === 'restaurant' || x.type === 'food_truck')!
      return rng.chance(0.3 + (b.staffing === 'lean' ? 0.25 : 0) + (b.ops?.quality === 'cheap' ? 0.2 : b.ops?.quality === 'top' ? -0.15 : 0))
        ? {
            text: `${b.name} failed a health inspection. It made the local news.`,
            tone: 'bad',
            stats: { happiness: -5 },
            apply: (st) => tweakBiz(st, b.id, (x) => ((x.reputation = Math.max(0, x.reputation - 15)), (x.cash -= 5000))),
          }
        : { text: `${b.name} passed its health inspection with flying colors.`, tone: 'good', apply: (st) => tweakBiz(st, b.id, (x) => (x.reputation = Math.min(100, x.reputation + 3))) }
    },
  },
  {
    id: 'slip_and_fall',
    minAge: 18,
    cooldown: 6,
    weight: 0.7,
    when: (s) => !!firstBiz(s),
    text: (s) => `A customer slipped at ${firstBiz(s)!.name} and is suing for $150,000.`,
    choices: [
      {
        label: 'Settle for $40,000',
        resolve: (s) => {
          const b = firstBiz(s)!
          return { text: 'You settled the lawsuit for $40,000.', tone: 'neutral', apply: (st) => damagesText(st, b.id, 40_000) }
        },
      },
      {
        label: 'Fight it in court',
        resolve: (s, rng) => {
          const b = firstBiz(s)!
          return rng.chance(0.35 + s.stats.smarts / 300 + legalShield(s).odds)
            ? { text: 'You won in court. The case was thrown out.', tone: 'good', stats: { happiness: 6 }, apply: (st) => tweakBiz(st, b.id, (x) => (x.cash -= 15_000)) }
            : { text: 'You lost in court. The jury awarded $150,000 plus legal fees.', tone: 'bad', stats: { happiness: -8 }, apply: (st) => damagesText(st, b.id, 175_000) }
        },
      },
    ],
  },
  {
    id: 'partner_dispute',
    minAge: 20,
    cooldown: 5,
    weight: 0.8,
    when: (s) => !!firstBiz(s, (b) => b.shareholders.some((h) => h.kind === 'partner')),
    text: (s) => {
      const b = firstBiz(s, (x) => x.shareholders.some((h) => h.kind === 'partner'))!
      const h = b.shareholders.find((x) => x.kind === 'partner')!
      return `${h.name} says you're running ${b.name} into the ground and wants out.`
    },
    choices: [
      {
        label: 'Buy them out',
        resolve: (s) => {
          const b = firstBiz(s, (x) => x.shareholders.some((h) => h.kind === 'partner'))!
          const i = b.shareholders.findIndex((h) => h.kind === 'partner')
          const price = buyOutPrice(b, i)
          if (s.money < price)
            return { text: `You couldn't afford the ${fmtMoney(price)} to buy them out. They sold their stake to an outside investor instead.`, tone: 'bad', apply: (st) => toInvestor(st, b.id) }
          return {
            text: `You bought out your partner for ${fmtMoney(price)}.`,
            tone: 'neutral',
            money: -price,
            apply: (st) =>
              tweakBiz(st, b.id, (x) => {
                x.ownership += x.shareholders[i].share
                x.shareholders.splice(i, 1)
                x.structure = x.structure === 'partnership' ? 'sole' : x.structure
              }),
          }
        },
      },
      {
        label: 'Let them sell to an investor',
        resolve: (s) => {
          const b = firstBiz(s, (x) => x.shareholders.some((h) => h.kind === 'partner'))!
          return { text: 'Your partner sold their stake to an outside investor. You have a new co-owner you never met.', tone: 'neutral', apply: (st) => toInvestor(st, b.id) }
        },
      },
      {
        label: 'Sue them',
        resolve: (s, rng) => {
          const b = firstBiz(s, (x) => x.shareholders.some((h) => h.kind === 'partner'))!
          const h = b.shareholders.find((x) => x.kind === 'partner')!
          const friend = h.personId ? { [h.personId]: -40 } : undefined
          return rng.chance(0.45)
            ? {
                text: `You sued ${h.name} and won. The court gave you their stake.`,
                tone: 'good',
                money: -30_000,
                closenessById: friend,
                apply: (st) =>
                  tweakBiz(st, b.id, (x) => {
                    const j = x.shareholders.findIndex((y) => y.kind === 'partner')
                    x.ownership += x.shareholders[j].share
                    x.shareholders.splice(j, 1)
                  }),
              }
            : { text: `You sued ${h.name} and lost. You paid both sides' lawyers.`, tone: 'bad', money: -60_000, closenessById: friend, stats: { happiness: -8 } }
        },
      },
    ],
  },
  {
    id: 'embezzlement',
    minAge: 20,
    cooldown: 8,
    weight: 0.5,
    when: (s) => !!firstBiz(s, (b) => b.cash > 20_000),
    text: (s) => `Your bookkeeper at ${firstBiz(s, (b) => b.cash > 20_000)!.name} has been quietly stealing from the company.`,
    choices: [
      {
        label: 'Press charges',
        resolve: (s) => ({
          text: 'The bookkeeper was arrested. You got some of the money back.',
          tone: 'neutral',
          apply: (st) => tweakBiz(st, firstBiz(s, (b) => b.cash > 20_000)!.id, (x) => (x.cash -= Math.round(x.cash * 0.05))),
        }),
      },
      {
        label: 'Fire them quietly',
        resolve: (s) => ({
          text: 'You fired the bookkeeper and kept it quiet. The money is gone.',
          tone: 'bad',
          apply: (st) => tweakBiz(st, firstBiz(s, (b) => b.cash > 20_000)!.id, (x) => (x.cash -= Math.round(x.cash * 0.15))),
        }),
      },
    ],
  },
  {
    id: 'viral_moment',
    minAge: 18,
    cooldown: 5,
    weight: 0.6,
    when: (s) => !!firstBiz(s),
    text: () => '',
    resolve: (s, rng) => {
      const b = rng.pick(s.businesses)
      const pro = BUSINESSES[b.type].sector === 'finance'
      return {
        text: pro ? `A glowing profile of ${b.name} ran in the business press. New clients are calling.` : `A video about ${b.name} went viral. Customers are lining up.`,
        tone: 'good',
        stats: { happiness: 6 },
        apply: (st) => tweakBiz(st, b.id, (x) => (x.reputation = Math.min(100, x.reputation + 18))),
      }
    },
  },
  {
    id: 'competitor_opens',
    minAge: 18,
    cooldown: 4,
    when: (s) => !!firstBiz(s, (b) => b.type !== 'tech_startup'),
    text: (s) => `A slick competitor just opened across the street from ${firstBiz(s, (b) => b.type !== 'tech_startup')!.name}.`,
    choices: [
      {
        label: 'Start a price war',
        resolve: (s) => ({
          text: 'You slashed prices to keep your customers.',
          tone: 'neutral',
          apply: (st) => tweakBiz(st, firstBiz(s, (b) => b.type !== 'tech_startup')!.id, (x) => (x.price = 'budget')),
        }),
      },
      {
        label: 'Double down on quality',
        resolve: (s) => ({
          text: 'You invested in quality and service.',
          tone: 'good',
          apply: (st) => tweakBiz(st, firstBiz(s, (b) => b.type !== 'tech_startup')!.id, (x) => ((x.cash -= 20_000), (x.reputation = Math.min(100, x.reputation + 5)))),
        }),
      },
      {
        label: 'Ignore them',
        resolve: (s) => ({
          text: 'You ignored the competition. Some customers drifted over.',
          tone: 'bad',
          apply: (st) => tweakBiz(st, firstBiz(s, (b) => b.type !== 'tech_startup')!.id, (x) => (x.reputation = Math.max(0, x.reputation - 8))),
        }),
      },
    ],
  },
  {
    id: 'acquisition_offer',
    minAge: 20,
    cooldown: 6,
    weight: 0.6,
    when: (s) => !!firstBiz(s, (b) => !b.listing && b.value >= 1_000_000 && b.ownership >= 0.5),
    text: (s) => {
      const b = firstBiz(s, (x) => !x.listing && x.value >= 1_000_000 && x.ownership >= 0.5)!
      return `A larger company offers ${fmtMoney(b.value * 1.5)} to buy ${b.name}. Your ${Math.round(b.ownership * 100)}% would be ${fmtMoney(b.value * 1.5 * b.ownership)}.`
    },
    choices: [
      {
        label: 'Sell',
        resolve: (s) => {
          const b = firstBiz(s, (x) => !x.listing && x.value >= 1_000_000 && x.ownership >= 0.5)!
          const mine = Math.round(b.value * 1.5 * b.ownership)
          return {
            text: `You sold ${b.name} for ${fmtMoney(b.value * 1.5)}. You walked away with ${fmtMoney(mine)}.`,
            tone: 'good',
            money: mine,
            capitalGain: mine - b.invested,
            stats: { happiness: 15 },
            flags: { sold_company: true },
            apply: (st) => {
              if (b.shareholders.some((h) => h.kind === 'investor')) changeInvestorRep(st, 15)
              st.businesses = st.businesses.filter((x) => x.id !== b.id)
            },
          }
        },
      },
      { label: 'Turn it down', resolve: () => ({ text: "You turned down the offer. You're building something bigger.", tone: 'neutral' }) },
    ],
  },
  {
    id: 'board_layoffs',
    minAge: 20,
    cooldown: 4,
    when: (s) => !!firstBiz(s, (b) => !!b.board && b.ceo && b.lastYear.profit < 0),
    text: (s) => `The board of ${firstBiz(s, (b) => !!b.board && b.ceo && b.lastYear.profit < 0)!.name} demands layoffs to stop the losses.`,
    choices: [
      {
        label: 'Cut staff',
        resolve: (s) => ({
          text: 'You laid off a chunk of the staff. The board was pleased; the staff was not.',
          tone: 'neutral',
          apply: (st) =>
            tweakBiz(st, firstBiz(s, (b) => !!b.board && b.ceo && b.lastYear.profit < 0)!.id, (x) => {
              x.staffing = 'lean'
              x.board!.confidence = Math.min(100, x.board!.confidence + 12)
              x.reputation = Math.max(0, x.reputation - 5)
            }),
        }),
      },
      {
        label: 'Refuse',
        resolve: (s) => ({
          text: 'You refused. The board is losing patience with you.',
          tone: 'bad',
          apply: (st) => tweakBiz(st, firstBiz(s, (b) => !!b.board && b.ceo && b.lastYear.profit < 0)!.id, (x) => (x.board!.confidence = Math.max(0, x.board!.confidence - 15))),
        }),
      },
    ],
  },
  {
    id: 'activist_investor',
    minAge: 25,
    cooldown: 8,
    weight: 0.5,
    when: (s) => !!firstBiz(s, (b) => !!b.listing && b.ownership < 0.5),
    text: () => '',
    resolve: (s) => {
      const b = firstBiz(s, (x) => !!x.listing && x.ownership < 0.5)!
      return {
        text: `An activist hedge fund bought a big stake in ${b.name} and is attacking your leadership in the press.`,
        tone: 'bad',
        stats: { happiness: -5 },
        apply: (st) => tweakBiz(st, b.id, (x) => (x.board!.confidence = Math.max(0, x.board!.confidence - 15))),
      }
    },
  },
  {
    id: 'shark_visit',
    scheduledOnly: true,
    text: (s) => `Two large men from Vinnie came by. You owe ${fmtMoney(sharkLoan(s)?.balance ?? 0)} and they want it now.`,
    choices: [
      {
        label: 'Pay everything you have',
        resolve: (s) => {
          const loan = sharkLoan(s)
          const pay = Math.max(0, Math.min(s.money, loan?.balance ?? 0))
          return {
            text: pay ? `You handed over ${fmtMoney(pay)}.` : 'You had nothing to give. They broke two of your fingers.',
            tone: 'bad',
            money: -pay,
            stats: pay ? { happiness: -5 } : { health: -15, happiness: -10 },
            apply: (st) => {
              const l = sharkLoan(st)
              if (l) l.balance -= pay
              st.loans = st.loans.filter((x) => x.balance > 0)
            },
          }
        },
      },
      {
        label: 'Beg for more time',
        resolve: (s, rng) =>
          rng.chance(0.5)
            ? {
                text: 'Vinnie gave you another year, with extra interest.',
                tone: 'bad',
                apply: (st) => {
                  const l = sharkLoan(st)
                  if (l) l.balance = Math.round(l.balance * 1.2)
                },
              }
            : rng.chance(protection(s))
              ? { text: `They tried to rough you up, but your security sent them away. They'll be back next year.`, tone: 'neutral', stats: { happiness: -4 } }
              : { text: 'They gave you a beating to remember the deadline.', tone: 'bad', stats: { health: -25, happiness: -10 } },
      },
      {
        label: 'Go to the police',
        resolve: (_s, rng) =>
          rng.chance(0.6)
            ? { text: 'The police arrested Vinnie. Your debt vanished with him.', tone: 'good', apply: (st) => void (st.loans = st.loans.filter((x) => x.kind !== 'shark')) }
            : { text: "The police didn't help. Vinnie found out you talked.", tone: 'bad', stats: { health: -30, happiness: -15 } },
      },
    ],
  },

  // ---------- Relationships ----------
  {
    id: 'wedding',
    scheduledOnly: true,
    text: (s) => `You and ${spouse(s)?.firstName ?? 'your fiancé'} are getting married. What kind of wedding?`,
    choices: [
      {
        label: 'A big wedding ($30,000)',
        resolve: (s) =>
          s.money >= 30_000
            ? { text: 'You threw a huge wedding. Everyone you love was there.', tone: 'good', money: -30_000, stats: { happiness: 15 }, closeness: { spouse: 10, mother: 5, father: 5 } }
            : { text: "You put a big wedding on credit. It was beautiful, but now you're paying for it.", tone: 'neutral', money: -30_000, stats: { happiness: 10 }, closeness: { spouse: 8 } },
      },
      {
        label: 'A destination wedding ($60,000)',
        resolve: () => ({
          text: 'You got married on a cliff above the sea in Santorini. Only your closest people came, and nobody will ever forget it.',
          tone: 'good',
          money: -60_000,
          stats: { happiness: 18 },
          closeness: { spouse: 12, mother: 3, father: 3 },
        }),
      },
      {
        label: 'A lavish celebrity wedding ($750,000)',
        resolve: () => ({
          text: 'You threw the wedding of the year: a castle, a famous band and a magazine cover.',
          tone: 'good',
          money: -750_000,
          stats: { happiness: 15 },
          closeness: { spouse: 8 },
          apply: (g) => void (g.renown.fame = Math.min(100, g.renown.fame + 6)),
        }),
      },
      {
        label: 'A small wedding ($5,000)',
        resolve: () => ({ text: 'You had a small, lovely wedding with close friends and family.', tone: 'good', money: -5000, stats: { happiness: 10 }, closeness: { spouse: 6 } }),
      },
      { label: 'The courthouse', resolve: () => ({ text: 'You got married at the courthouse and went out for tacos.', tone: 'good', money: -100, stats: { happiness: 6 }, closeness: { spouse: 2 } }) },
    ],
  },
  {
    id: 'cheating_temptation',
    minAge: 20,
    cooldown: 10,
    weight: 0.6,
    when: (s) => !!spouseOrPartner(s),
    text: (s) => `Someone attractive at the gym keeps flirting with you. ${spouseOrPartner(s)?.firstName} would never know.`,
    choices: [
      {
        label: 'Have an affair',
        resolve: (_s, rng) => ({
          text: 'You started a secret affair.',
          tone: 'neutral',
          stats: { happiness: 6 },
          flags: { cheated_on_partner: true },
          schedule: rng.chance(0.7) ? [{ eventId: 'affair_discovered', inYears: [1, 5] }] : [],
        }),
      },
      { label: 'Shut it down', resolve: () => ({ text: "You made it clear you're taken.", tone: 'good', closeness: { spouse: 3, partner: 3 } }) },
    ],
  },
  {
    id: 'affair_discovered',
    scheduledOnly: true,
    text: () => '',
    resolve: (s) =>
      spouseOrPartner(s)
        ? {
            text: `${spouseOrPartner(s)!.firstName} found out about your affair. They're devastated.`,
            tone: 'bad',
            stats: { happiness: -15 },
            closeness: { spouse: -50, partner: -60 },
            apply: (g) => remember(g, spouseOrPartner(s)!.id, 'You cheated on me', -5),
          }
        : { text: 'Word of your old affair got around. People look at you differently now.', tone: 'bad', stats: { happiness: -5 } },
  },
  {
    id: 'partner_move_in',
    minAge: 18,
    once: true,
    when: (s) => people(s, 'partner').some((p) => p.age >= 18 && p.closeness >= 60) && s.home.kind !== 'parents',
    text: (s) => `${people(s, 'partner')[0].firstName} wants to move in together.`,
    choices: [
      { label: 'Move in together', resolve: () => ({ text: 'You moved in together. It feels like home.', tone: 'good', stats: { happiness: 6 }, closeness: { partner: 10 }, money: 2000 }) },
      { label: 'Not yet', resolve: () => ({ text: 'You said you need more time. They were hurt.', tone: 'bad', closeness: { partner: -12 } }) },
    ],
  },
  {
    id: 'kid_in_trouble',
    minAge: 30,
    cooldown: 4,
    when: (s) => !!kid(s),
    text: (s) => `${kid(s)!.firstName} got caught shoplifting at the mall.`,
    choices: [
      { label: 'Ground them', resolve: (s) => ({ text: `You grounded ${kid(s)!.firstName} for a month.`, tone: 'neutral', closenessById: { [kid(s)!.id]: -6 } }) },
      {
        label: 'Have a heart-to-heart',
        resolve: (s) => ({ text: `You had a long talk with ${kid(s)!.firstName}. They promised it won't happen again.`, tone: 'good', closenessById: { [kid(s)!.id]: 6 } }),
      },
      {
        label: 'Laugh it off',
        resolve: (s) => ({ text: `You laughed it off. ${kid(s)!.firstName} learned nothing.`, tone: 'neutral', closenessById: { [kid(s)!.id]: 3 }, flags: { lenient_parent: true } }),
      },
    ],
  },
  {
    id: 'sibling_loan',
    minAge: 22,
    once: true,
    weight: 0.6,
    when: (s) => people(s, 'sibling').length > 0 && s.money >= 3000,
    text: (s) => `Your sibling ${people(s, 'sibling')[0].firstName} is behind on rent and asks to borrow $3,000.`,
    choices: [
      {
        label: 'Lend it',
        resolve: (s, rng) => ({
          text: `You lent ${people(s, 'sibling')[0].firstName} $3,000.`,
          tone: 'good',
          money: -3000,
          closenessById: { [people(s, 'sibling')[0].id]: 15 },
          schedule: [{ eventId: rng.chance(0.6) ? 'sibling_repays' : 'sibling_never_repays', inYears: [1, 4] }],
        }),
      },
      { label: 'Say no', resolve: (s) => ({ text: 'You said no. Things have been tense since.', tone: 'bad', closenessById: { [people(s, 'sibling')[0].id]: -15 } }) },
    ],
  },
  {
    id: 'sibling_repays',
    scheduledOnly: true,
    text: () => '',
    resolve: () => ({ text: 'Your sibling paid back the $3,000 with a thank-you card.', tone: 'good', money: 3000, stats: { happiness: 4 } }),
  },
  {
    id: 'sibling_never_repays',
    scheduledOnly: true,
    text: () => '',
    resolve: () => ({ text: 'Your sibling never paid back the $3,000. Holidays are awkward now.', tone: 'bad', stats: { happiness: -4 }, closeness: { sibling: -10 } }),
  },
]

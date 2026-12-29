import { hiringShift, layoffFactor, phaseOf, yearlyRaise } from './economy'
import { BRANCHES, rankTitle } from './military'
import { isInfluencer } from './feed'
import { athleteOccupation } from './athlete'
import { mail } from './inbox'
import { wageFactor } from './places'
import { electiveYears } from './classes'
import { getBy } from './travel'
import { showOccupation } from './showbiz'
import { OFFICES } from './politics'
import type { Rng } from './rng'
import { MAJORS, STAGE_LABELS, hasDegree, hasMajor, studyingPartTime } from './school'
import type { Degree, GameState, Job, Major, Outcome, StatKey } from './types'
import { LICENSES, LICENSE_FOR_JOB, hasLicense, type LicenseId } from './licenses'
import { addLog, aOrAn, clamp, fmtMoney } from './util'
import { employerTick, employerTitle, leaveCeo, nextStep, rungOf, rungSalary, topRung } from './employers'

export interface Career {
  id: string
  name: string
  /** Job titles and starting salaries, from entry level up. */
  ladder: { title: string; salary: number }[]
  degree?: Degree
  majors?: Major[]
  minStats?: Partial<Record<StatKey, number>>
  /** Teens can work it while in school. */
  partTime?: boolean
  minAge?: number
  /** 0-1 how hard it is to get hired. */
  difficulty: number
  /** Kept for older saves; new players use the Showbiz tab instead. */
  hidden?: boolean
  /** A license you must hold to be hired. */
  license?: LicenseId
  /** Which group it's listed under. */
  field?: Field
  /** Grad degrees that also count, for careers open to several (a PhD or a master's). */
  anyDegree?: Degree[]
}

export type Field = 'part_time' | 'trades' | 'public' | 'health' | 'business' | 'tech' | 'creative' | 'law' | 'science' | 'service'
export const FIELD_LABELS: Record<Field, string> = {
  part_time: 'Part-time and gigs',
  service: 'Service and hospitality',
  trades: 'Skilled trades and driving',
  public: 'Public service',
  health: 'Health care',
  business: 'Business and finance',
  tech: 'Tech and engineering',
  creative: 'Creative and media',
  law: 'Law and government',
  science: 'Science and academia',
}

export const CAREERS: Career[] = [
  // Part-time, for students
  {
    id: 'fast_food',
    name: 'Fast Food',
    field: 'part_time',
    partTime: true,
    minAge: 14,
    difficulty: 0.05,
    ladder: [
      { title: 'Crew Member', salary: 11_000 },
      { title: 'Shift Leader', salary: 15_000 },
    ],
  },
  {
    id: 'retail',
    name: 'Retail',
    field: 'part_time',
    partTime: true,
    minAge: 15,
    difficulty: 0.1,
    ladder: [
      { title: 'Sales Associate', salary: 13_000 },
      { title: 'Key Holder', salary: 17_000 },
    ],
  },

  // No degree needed
  {
    id: 'warehouse',
    name: 'Warehouse',
    field: 'trades',
    minAge: 18,
    difficulty: 0.1,
    minStats: { health: 30 },
    ladder: [
      { title: 'Warehouse Worker', salary: 32_000 },
      { title: 'Forklift Operator', salary: 39_000 },
      { title: 'Shift Supervisor', salary: 48_000 },
      { title: 'Warehouse Manager', salary: 68_000 },
    ],
  },
  {
    id: 'construction',
    name: 'Construction',
    field: 'trades',
    minAge: 18,
    difficulty: 0.15,
    minStats: { health: 45 },
    ladder: [
      { title: 'Laborer', salary: 36_000 },
      { title: 'Carpenter', salary: 50_000 },
      { title: 'Foreman', salary: 70_000 },
      { title: 'General Contractor', salary: 105_000 },
    ],
  },
  {
    id: 'acting',
    field: 'creative',
    name: 'Acting',
    hidden: true,
    minAge: 16,
    difficulty: 0.55,
    minStats: { looks: 60 },
    ladder: [
      { title: 'Extra', salary: 18_000 },
      { title: 'Supporting Actor', salary: 75_000 },
      { title: 'Lead Actor', salary: 400_000 },
      { title: 'Movie Star', salary: 3_000_000 },
    ],
  },

  // High school diploma
  {
    id: 'police',
    name: 'Police',
    field: 'public',
    degree: 'high_school',
    minAge: 21,
    difficulty: 0.25,
    minStats: { health: 50 },
    ladder: [
      { title: 'Police Officer', salary: 52_000 },
      { title: 'Detective', salary: 72_000 },
      { title: 'Lieutenant', salary: 95_000 },
      { title: 'Police Chief', salary: 150_000 },
    ],
  },
  {
    id: 'electrician',
    name: 'Electrician',
    field: 'trades',
    degree: 'high_school',
    minAge: 18,
    difficulty: 0.2,
    minStats: { smarts: 35 },
    ladder: [
      { title: 'Apprentice Electrician', salary: 38_000 },
      { title: 'Journeyman Electrician', salary: 60_000 },
      { title: 'Master Electrician', salary: 85_000 },
    ],
  },

  // Bachelor's degree
  {
    id: 'software',
    name: 'Software',
    field: 'tech',
    degree: 'bachelor',
    majors: ['computer_science', 'engineering', 'mathematics'],
    difficulty: 0.35,
    minStats: { smarts: 55 },
    ladder: [
      { title: 'Junior Developer', salary: 78_000 },
      { title: 'Software Engineer', salary: 110_000 },
      { title: 'Senior Engineer', salary: 155_000 },
      { title: 'Engineering Director', salary: 220_000 },
      { title: 'Chief Technology Officer', salary: 340_000 },
    ],
  },
  {
    id: 'engineer',
    name: 'Engineering',
    field: 'tech',
    degree: 'bachelor',
    majors: ['engineering'],
    difficulty: 0.3,
    minStats: { smarts: 55 },
    ladder: [
      { title: 'Junior Engineer', salary: 72_000 },
      { title: 'Engineer', salary: 95_000 },
      { title: 'Senior Engineer', salary: 125_000 },
      { title: 'Principal Engineer', salary: 170_000 },
    ],
  },
  {
    id: 'finance',
    name: 'Finance',
    field: 'business',
    degree: 'bachelor',
    majors: ['business', 'economics', 'accounting', 'mathematics'],
    difficulty: 0.35,
    minStats: { smarts: 50 },
    ladder: [
      { title: 'Financial Analyst', salary: 70_000 },
      { title: 'Associate', salary: 105_000 },
      { title: 'Vice President', salary: 170_000 },
      { title: 'Managing Director', salary: 350_000 },
    ],
  },
  {
    id: 'nurse',
    name: 'Nursing',
    field: 'health',
    degree: 'bachelor',
    majors: ['nursing', 'biology'],
    license: 'nursing',
    difficulty: 0.2,
    ladder: [
      { title: 'Registered Nurse', salary: 68_000 },
      { title: 'Charge Nurse', salary: 85_000 },
      { title: 'Nurse Manager', salary: 110_000 },
    ],
  },
  {
    id: 'teacher',
    name: 'Teaching',
    field: 'public',
    degree: 'bachelor',
    license: 'teaching',
    difficulty: 0.15,
    ladder: [
      { title: 'Substitute Teacher', salary: 34_000 },
      { title: 'Teacher', salary: 52_000 },
      { title: 'Department Head', salary: 68_000 },
      { title: 'Principal', salary: 105_000 },
    ],
  },
  {
    id: 'design',
    name: 'Design',
    field: 'creative',
    degree: 'bachelor',
    majors: ['arts', 'computer_science', 'architecture', 'communications'],
    difficulty: 0.3,
    ladder: [
      { title: 'Junior Designer', salary: 50_000 },
      { title: 'Designer', salary: 72_000 },
      { title: 'Art Director', salary: 110_000 },
      { title: 'Creative Director', salary: 170_000 },
    ],
  },

  // ---------- Part-time and gigs ----------
  {
    id: 'babysitter',
    name: 'Babysitting',
    field: 'part_time',
    partTime: true,
    minAge: 13,
    difficulty: 0.1,
    ladder: [
      { title: 'Babysitter', salary: 4_000 },
      { title: 'Nanny', salary: 9_000 },
    ],
  },
  {
    id: 'dog_walker',
    name: 'Dog Walking',
    field: 'part_time',
    partTime: true,
    minAge: 12,
    difficulty: 0.05,
    ladder: [
      { title: 'Dog Walker', salary: 3_000 },
      { title: 'Pet Sitter', salary: 7_000 },
    ],
  },
  {
    id: 'lifeguard',
    name: 'Lifeguard',
    field: 'part_time',
    partTime: true,
    minAge: 15,
    difficulty: 0.15,
    minStats: { health: 55 },
    ladder: [
      { title: 'Lifeguard', salary: 9_000 },
      { title: 'Head Lifeguard', salary: 13_000 },
    ],
  },
  {
    id: 'tutor_job',
    name: 'Tutoring',
    field: 'part_time',
    partTime: true,
    minAge: 16,
    difficulty: 0.2,
    minStats: { smarts: 65 },
    ladder: [
      { title: 'Tutor', salary: 8_000 },
      { title: 'Lead Tutor', salary: 14_000 },
    ],
  },
  {
    id: 'food_delivery',
    name: 'Food Delivery',
    field: 'part_time',
    partTime: true,
    minAge: 18,
    difficulty: 0.05,
    license: 'drivers',
    ladder: [
      { title: 'Delivery Driver', salary: 18_000 },
      { title: 'Top-Rated Driver', salary: 24_000 },
    ],
  },
  {
    id: 'rideshare',
    name: 'Rideshare',
    field: 'part_time',
    partTime: true,
    minAge: 21,
    difficulty: 0.05,
    license: 'drivers',
    ladder: [
      { title: 'Rideshare Driver', salary: 26_000 },
      { title: 'Five-Star Driver', salary: 34_000 },
    ],
  },
  // ---------- Service and hospitality ----------
  {
    id: 'barista',
    name: 'Coffee Shop',
    field: 'service',
    minAge: 16,
    partTime: true,
    difficulty: 0.1,
    ladder: [
      { title: 'Barista', salary: 24_000 },
      { title: 'Shift Lead', salary: 30_000 },
      { title: 'Cafe Manager', salary: 45_000 },
    ],
  },
  {
    id: 'bartender',
    name: 'Bartending',
    field: 'service',
    minAge: 21,
    difficulty: 0.15,
    minStats: { looks: 40 },
    ladder: [
      { title: 'Barback', salary: 22_000 },
      { title: 'Bartender', salary: 38_000 },
      { title: 'Head Bartender', salary: 52_000 },
      { title: 'Bar Manager', salary: 65_000 },
    ],
  },
  {
    id: 'chef',
    name: 'Cooking',
    field: 'service',
    difficulty: 0.2,
    license: 'culinary',
    ladder: [
      { title: 'Line Cook', salary: 32_000 },
      { title: 'Sous Chef', salary: 48_000 },
      { title: 'Head Chef', salary: 70_000 },
      { title: 'Executive Chef', salary: 110_000 },
    ],
  },
  {
    id: 'stylist',
    name: 'Hair Styling',
    field: 'service',
    difficulty: 0.15,
    license: 'cosmetology',
    ladder: [
      { title: 'Junior Stylist', salary: 28_000 },
      { title: 'Stylist', salary: 42_000 },
      { title: 'Senior Stylist', salary: 60_000 },
      { title: 'Salon Director', salary: 80_000 },
    ],
  },
  {
    id: 'flight_attendant',
    name: 'Flight Attendant',
    field: 'service',
    degree: 'high_school',
    difficulty: 0.35,
    minStats: { looks: 50, health: 45 },
    ladder: [
      { title: 'Flight Attendant', salary: 38_000 },
      { title: 'Senior Flight Attendant', salary: 55_000 },
      { title: 'Purser', salary: 72_000 },
    ],
  },
  {
    id: 'security_guard',
    name: 'Security',
    field: 'service',
    difficulty: 0.1,
    minStats: { health: 45 },
    ladder: [
      { title: 'Security Guard', salary: 31_000 },
      { title: 'Security Supervisor', salary: 42_000 },
      { title: 'Head of Security', salary: 65_000 },
    ],
  },
  {
    id: 'bank_teller',
    name: 'Banking',
    field: 'service',
    degree: 'high_school',
    difficulty: 0.15,
    ladder: [
      { title: 'Bank Teller', salary: 33_000 },
      { title: 'Head Teller', salary: 40_000 },
      { title: 'Branch Manager', salary: 72_000 },
    ],
  },
  {
    id: 'receptionist',
    name: 'Office Support',
    field: 'service',
    degree: 'high_school',
    difficulty: 0.15,
    ladder: [
      { title: 'Receptionist', salary: 32_000 },
      { title: 'Office Manager', salary: 52_000 },
      { title: 'Executive Assistant', salary: 70_000 },
    ],
  },
  // ---------- Skilled trades and driving ----------
  {
    id: 'truck_driver',
    name: 'Trucking',
    field: 'trades',
    minAge: 21,
    difficulty: 0.1,
    license: 'cdl',
    ladder: [
      { title: 'Truck Driver', salary: 52_000 },
      { title: 'Long-Haul Driver', salary: 65_000 },
      { title: 'Owner-Operator', salary: 90_000 },
    ],
  },
  {
    id: 'mechanic',
    name: 'Auto Repair',
    field: 'trades',
    difficulty: 0.15,
    license: 'auto_mechanic',
    ladder: [
      { title: 'Lube Tech', salary: 32_000 },
      { title: 'Mechanic', salary: 50_000 },
      { title: 'ASE Master Technician', salary: 72_000 },
      { title: 'Performance Tuner', salary: 85_000 },
      { title: 'Shop Foreman', salary: 98_000 },
    ],
  },
  {
    id: 'race_mechanic',
    name: 'Motorsport Mechanic',
    field: 'trades',
    difficulty: 0.4,
    license: 'auto_mechanic',
    ladder: [
      { title: 'Race Shop Technician', salary: 55_000 },
      { title: 'Race Mechanic', salary: 80_000 },
      { title: 'Number One Mechanic', salary: 115_000 },
      { title: 'Crew Chief', salary: 175_000 },
    ],
  },
  {
    id: 'plumber',
    name: 'Plumbing',
    field: 'trades',
    degree: 'high_school',
    difficulty: 0.2,
    minStats: { smarts: 35 },
    ladder: [
      { title: 'Apprentice Plumber', salary: 38_000 },
      { title: 'Journeyman Plumber', salary: 62_000 },
      { title: 'Master Plumber', salary: 90_000 },
    ],
  },
  {
    id: 'welder',
    name: 'Welding',
    field: 'trades',
    difficulty: 0.15,
    license: 'welding',
    minStats: { health: 45 },
    ladder: [
      { title: 'Welder', salary: 45_000 },
      { title: 'Pipe Welder', salary: 65_000 },
      { title: 'Underwater Welder', salary: 95_000 },
    ],
  },
  {
    id: 'hvac',
    name: 'HVAC',
    field: 'trades',
    difficulty: 0.15,
    license: 'hvac',
    ladder: [
      { title: 'HVAC Technician', salary: 45_000 },
      { title: 'Senior Technician', salary: 60_000 },
      { title: 'Service Manager', salary: 80_000 },
    ],
  },
  {
    id: 'pilot',
    name: 'Aviation',
    field: 'trades',
    minAge: 21,
    difficulty: 0.4,
    license: 'pilot',
    minStats: { health: 55, smarts: 55 },
    ladder: [
      { title: 'Flight Instructor', salary: 45_000 },
      { title: 'First Officer', salary: 95_000 },
      { title: 'Captain', salary: 230_000 },
      { title: 'Chief Pilot', salary: 320_000 },
    ],
  },
  {
    id: 'real_estate_agent',
    name: 'Real Estate',
    field: 'business',
    difficulty: 0.15,
    license: 'real_estate',
    minStats: { looks: 35 },
    ladder: [
      { title: 'Real Estate Agent', salary: 45_000 },
      { title: 'Top Producer', salary: 110_000 },
      { title: 'Broker', salary: 180_000 },
    ],
  },
  // ---------- Public service ----------
  {
    id: 'mail_carrier',
    name: 'Postal Service',
    field: 'public',
    degree: 'high_school',
    difficulty: 0.2,
    license: 'drivers',
    ladder: [
      { title: 'Mail Carrier', salary: 45_000 },
      { title: 'Senior Carrier', salary: 55_000 },
      { title: 'Postmaster', salary: 85_000 },
    ],
  },
  {
    id: 'firefighter',
    name: 'Fire Department',
    field: 'public',
    degree: 'high_school',
    minAge: 18,
    difficulty: 0.35,
    license: 'firefighter',
    minStats: { health: 60 },
    ladder: [
      { title: 'Firefighter', salary: 52_000 },
      { title: 'Engineer', salary: 65_000 },
      { title: 'Captain', salary: 85_000 },
      { title: 'Fire Chief', salary: 140_000 },
    ],
  },
  {
    id: 'paramedic',
    name: 'Emergency Medicine',
    field: 'health',
    degree: 'high_school',
    difficulty: 0.2,
    license: 'emt',
    minStats: { health: 45 },
    ladder: [
      { title: 'EMT', salary: 36_000 },
      { title: 'Paramedic', salary: 52_000 },
      { title: 'Lead Paramedic', salary: 68_000 },
    ],
  },
  {
    id: 'social_worker',
    name: 'Social Work',
    field: 'public',
    degree: 'bachelor',
    majors: ['psychology', 'education', 'criminal_justice', 'english', 'history'],
    difficulty: 0.15,
    ladder: [
      { title: 'Caseworker', salary: 44_000 },
      { title: 'Social Worker', salary: 58_000 },
      { title: 'Clinical Supervisor', salary: 78_000 },
    ],
  },
  {
    id: 'fbi',
    name: 'FBI',
    field: 'law',
    degree: 'bachelor',
    minAge: 23,
    difficulty: 0.55,
    minStats: { health: 60, smarts: 60 },
    ladder: [
      { title: 'Special Agent', salary: 75_000 },
      { title: 'Senior Agent', salary: 110_000 },
      { title: 'Supervisory Agent', salary: 150_000 },
      { title: 'Special Agent in Charge', salary: 190_000 },
    ],
  },
  {
    id: 'detective',
    name: 'Private Investigation',
    field: 'law',
    degree: 'high_school',
    minAge: 21,
    difficulty: 0.25,
    minStats: { smarts: 50 },
    ladder: [
      { title: 'Private Investigator', salary: 45_000 },
      { title: 'Senior Investigator', salary: 70_000 },
      { title: 'Agency Owner', salary: 110_000 },
    ],
  },
  {
    id: 'diplomat',
    name: 'Foreign Service',
    field: 'law',
    degree: 'bachelor',
    difficulty: 0.35,
    license: 'foreign_service',
    minStats: { smarts: 60 },
    ladder: [
      { title: 'Foreign Service Officer', salary: 68_000 },
      { title: 'Consul', salary: 105_000 },
      { title: 'Deputy Chief of Mission', salary: 150_000 },
      { title: 'Ambassador', salary: 200_000 },
    ],
  },
  {
    id: 'judge',
    name: 'Judiciary',
    field: 'law',
    degree: 'law',
    minAge: 35,
    difficulty: 0.6,
    license: 'bar',
    minStats: { smarts: 65 },
    ladder: [
      { title: 'Magistrate', salary: 140_000 },
      { title: 'Trial Judge', salary: 190_000 },
      { title: 'Appellate Judge', salary: 230_000 },
      { title: 'Supreme Court Justice', salary: 290_000 },
    ],
  },
  // ---------- Health care ----------
  {
    id: 'pharmacist',
    name: 'Pharmacy',
    field: 'health',
    degree: 'pharmacy',
    difficulty: 0.2,
    license: 'pharmacist',
    ladder: [
      { title: 'Staff Pharmacist', salary: 125_000 },
      { title: 'Pharmacy Manager', salary: 145_000 },
      { title: 'Director of Pharmacy', salary: 170_000 },
    ],
  },
  {
    id: 'dentist',
    name: 'Dentistry',
    field: 'health',
    degree: 'dentistry',
    difficulty: 0.2,
    license: 'dental',
    ladder: [
      { title: 'Associate Dentist', salary: 140_000 },
      { title: 'Dentist', salary: 185_000 },
      { title: 'Practice Owner', salary: 280_000 },
    ],
  },
  {
    id: 'vet',
    name: 'Veterinary Medicine',
    field: 'health',
    degree: 'veterinary',
    difficulty: 0.2,
    license: 'vet',
    ladder: [
      { title: 'Veterinarian', salary: 100_000 },
      { title: 'Senior Vet', salary: 125_000 },
      { title: 'Clinic Owner', salary: 170_000 },
    ],
  },
  {
    id: 'physical_therapist',
    name: 'Physical Therapy',
    field: 'health',
    degree: 'physical_therapy',
    difficulty: 0.2,
    license: 'pt',
    ladder: [
      { title: 'Physical Therapist', salary: 85_000 },
      { title: 'Senior PT', salary: 100_000 },
      { title: 'Clinic Director', salary: 125_000 },
    ],
  },
  {
    id: 'therapist',
    name: 'Counseling',
    field: 'health',
    degree: 'masters',
    majors: ['psychology'],
    difficulty: 0.2,
    license: 'counselor',
    ladder: [
      { title: 'Counselor', salary: 55_000 },
      { title: 'Therapist', salary: 75_000 },
      { title: 'Clinical Director', salary: 100_000 },
    ],
  },
  {
    id: 'surgeon',
    name: 'Surgery',
    field: 'health',
    degree: 'medicine',
    difficulty: 0.45,
    license: 'medical',
    minStats: { smarts: 70, health: 50 },
    ladder: [
      { title: 'Surgical Resident', salary: 68_000 },
      { title: 'Attending Surgeon', salary: 420_000 },
      { title: 'Chief of Surgery', salary: 650_000 },
    ],
  },
  // ---------- Business and finance ----------
  {
    id: 'accountant',
    name: 'Accounting',
    field: 'business',
    degree: 'bachelor',
    majors: ['accounting', 'business', 'economics'],
    difficulty: 0.25,
    license: 'cpa',
    ladder: [
      { title: 'Staff Accountant', salary: 62_000 },
      { title: 'Senior Accountant', salary: 82_000 },
      { title: 'Audit Manager', salary: 115_000 },
      { title: 'Accounting Partner', salary: 260_000 },
    ],
  },
  {
    id: 'stockbroker',
    name: 'Brokerage',
    field: 'business',
    degree: 'bachelor',
    difficulty: 0.3,
    license: 'series7',
    ladder: [
      { title: 'Broker Trainee', salary: 50_000 },
      { title: 'Financial Advisor', salary: 90_000 },
      { title: 'Senior Advisor', salary: 160_000 },
      { title: 'Branch Director', salary: 250_000 },
    ],
  },
  {
    id: 'insurance_agent',
    name: 'Insurance',
    field: 'business',
    difficulty: 0.15,
    license: 'insurance',
    ladder: [
      { title: 'Insurance Agent', salary: 42_000 },
      { title: 'Senior Agent', salary: 65_000 },
      { title: 'Agency Owner', salary: 110_000 },
    ],
  },
  {
    id: 'marketing',
    name: 'Marketing',
    field: 'business',
    degree: 'bachelor',
    majors: ['business', 'communications', 'journalism', 'psychology', 'economics'],
    difficulty: 0.3,
    ladder: [
      { title: 'Marketing Coordinator', salary: 50_000 },
      { title: 'Marketing Manager', salary: 85_000 },
      { title: 'Marketing Director', salary: 140_000 },
      { title: 'Chief Marketing Officer', salary: 260_000 },
    ],
  },
  {
    id: 'economist',
    name: 'Economics',
    field: 'science',
    degree: 'bachelor',
    majors: ['economics', 'mathematics'],
    anyDegree: ['masters', 'phd'],
    difficulty: 0.4,
    minStats: { smarts: 65 },
    ladder: [
      { title: 'Research Analyst', salary: 72_000 },
      { title: 'Economist', salary: 110_000 },
      { title: 'Chief Economist', salary: 220_000 },
    ],
  },
  // ---------- Tech ----------
  {
    id: 'data_scientist',
    name: 'Data Science',
    field: 'tech',
    degree: 'bachelor',
    majors: ['computer_science', 'mathematics', 'economics', 'engineering'],
    difficulty: 0.35,
    minStats: { smarts: 60 },
    ladder: [
      { title: 'Data Analyst', salary: 75_000 },
      { title: 'Data Scientist', salary: 120_000 },
      { title: 'Senior Data Scientist', salary: 165_000 },
      { title: 'Head of Data', salary: 230_000 },
    ],
  },
  {
    id: 'game_dev',
    name: 'Game Development',
    field: 'tech',
    degree: 'bachelor',
    majors: ['computer_science', 'arts', 'engineering'],
    difficulty: 0.4,
    ladder: [
      { title: 'Junior Game Developer', salary: 62_000 },
      { title: 'Game Developer', salary: 90_000 },
      { title: 'Lead Developer', salary: 130_000 },
      { title: 'Studio Director', salary: 190_000 },
    ],
  },
  {
    id: 'it_support',
    name: 'IT',
    field: 'tech',
    degree: 'high_school',
    difficulty: 0.2,
    minStats: { smarts: 45 },
    ladder: [
      { title: 'Help Desk Tech', salary: 40_000 },
      { title: 'Systems Administrator', salary: 68_000 },
      { title: 'IT Manager', salary: 105_000 },
    ],
  },
  {
    id: 'architect',
    name: 'Architecture',
    field: 'tech',
    degree: 'bachelor',
    majors: ['architecture'],
    difficulty: 0.3,
    license: 'architect',
    ladder: [
      { title: 'Architectural Designer', salary: 58_000 },
      { title: 'Architect', salary: 88_000 },
      { title: 'Senior Architect', salary: 120_000 },
      { title: 'Firm Principal', salary: 200_000 },
    ],
  },
  // ---------- Creative and media ----------
  {
    id: 'journalist',
    name: 'Journalism',
    field: 'creative',
    degree: 'bachelor',
    majors: ['journalism', 'communications', 'english', 'political_science', 'history'],
    difficulty: 0.35,
    ladder: [
      { title: 'Staff Writer', salary: 42_000 },
      { title: 'Reporter', salary: 58_000 },
      { title: 'Senior Correspondent', salary: 85_000 },
      { title: 'Editor in Chief', salary: 160_000 },
    ],
  },
  {
    id: 'photographer',
    name: 'Photography',
    field: 'creative',
    minAge: 18,
    difficulty: 0.3,
    minStats: { looks: 30 },
    ladder: [
      { title: 'Photo Assistant', salary: 30_000 },
      { title: 'Photographer', salary: 50_000 },
      { title: 'Celebrity Photographer', salary: 110_000 },
    ],
  },
  {
    id: 'video_editor',
    name: 'Film and Video',
    field: 'creative',
    degree: 'bachelor',
    majors: ['arts', 'communications', 'theater', 'computer_science'],
    difficulty: 0.3,
    ladder: [
      { title: 'Assistant Editor', salary: 42_000 },
      { title: 'Video Editor', salary: 65_000 },
      { title: 'Film Editor', salary: 100_000 },
    ],
  },
  {
    id: 'writer',
    name: 'Publishing',
    field: 'creative',
    degree: 'bachelor',
    majors: ['english', 'journalism', 'communications', 'history'],
    difficulty: 0.4,
    minStats: { smarts: 55 },
    ladder: [
      { title: 'Copywriter', salary: 45_000 },
      { title: 'Author', salary: 60_000 },
      { title: 'Bestselling Author', salary: 250_000 },
    ],
  },
  // ---------- Science and academia ----------
  {
    id: 'scientist',
    name: 'Research',
    field: 'science',
    degree: 'phd',
    difficulty: 0.35,
    minStats: { smarts: 70 },
    ladder: [
      { title: 'Research Scientist', salary: 85_000 },
      { title: 'Senior Scientist', salary: 120_000 },
      { title: 'Lab Director', salary: 170_000 },
    ],
  },
  {
    id: 'professor',
    name: 'Academia',
    field: 'science',
    degree: 'phd',
    difficulty: 0.5,
    minStats: { smarts: 65 },
    ladder: [
      { title: 'Adjunct Professor', salary: 40_000 },
      { title: 'Assistant Professor', salary: 80_000 },
      { title: 'Associate Professor (tenured)', salary: 105_000 },
      { title: 'Full Professor', salary: 145_000 },
      { title: 'Dean', salary: 230_000 },
    ],
  },
  {
    id: 'lab_tech',
    name: 'Lab Work',
    field: 'science',
    degree: 'bachelor',
    majors: ['biology', 'chemistry', 'nursing'],
    difficulty: 0.2,
    ladder: [
      { title: 'Lab Technician', salary: 42_000 },
      { title: 'Senior Lab Tech', salary: 55_000 },
      { title: 'Lab Manager', salary: 75_000 },
    ],
  },

  // Graduate degrees
  {
    id: 'lawyer',
    name: 'Law',
    field: 'law',
    degree: 'law',
    license: 'bar',
    difficulty: 0.35,
    ladder: [
      { title: 'Associate Attorney', salary: 95_000 },
      { title: 'Senior Associate', salary: 160_000 },
      { title: 'Partner', salary: 420_000 },
    ],
  },
  {
    id: 'doctor',
    name: 'Medicine',
    field: 'health',
    degree: 'medicine',
    license: 'medical',
    difficulty: 0.25,
    ladder: [
      { title: 'Resident', salary: 62_000 },
      { title: 'Physician', salary: 230_000 },
      { title: 'Surgeon', salary: 420_000 },
      { title: 'Chief of Medicine', salary: 520_000 },
    ],
  },
  {
    id: 'executive',
    name: 'Management',
    field: 'business',
    degree: 'mba',
    difficulty: 0.4,
    ladder: [
      { title: 'Manager', salary: 115_000 },
      { title: 'Director', salary: 170_000 },
      { title: 'Vice President', salary: 260_000 },
      { title: 'Chief Executive Officer', salary: 900_000 },
    ],
  },
]

export const CAREERS_BY_ID: Record<string, Career> = Object.fromEntries(CAREERS.map((c) => [c.id, c]))
for (const c of CAREERS) if (c.license) LICENSE_FOR_JOB[c.id] = c.license

export const RETIREMENT_AGE = 60

export const jobTitle = (job: Job) => `${job.freelance ? 'Freelance ' : ''}${employerTitle(job) ?? CAREERS_BY_ID[job.careerId]?.ladder[job.level]?.title ?? 'Worker'}`

const STAT_NAMES: Record<StatKey, string> = { health: 'health', happiness: 'happiness', smarts: 'smarts', looks: 'looks' }

/** Why the player can't apply for this career right now, or null if they can. */
export function missingRequirement(s: GameState, c: Career): string | null {
  const age = s.character.age
  const stage = s.education.stage
  if (age < (c.minAge ?? 18)) return `Must be ${c.minAge ?? 18}+`
  if (!c.partTime && stage && stage !== 'grad_school' && age < 18) return 'Finish school first'
  if (!c.partTime && (stage === 'university' || stage === 'grad_school') && !studyingPartTime(s)) return 'Full-time student'
  if (c.degree && !hasDegree(s, c.degree) && !(c.anyDegree ?? []).some((d) => hasDegree(s, d)))
    return `Needs ${c.degree === 'high_school' ? 'a diploma' : c.degree === 'bachelor' ? 'a degree' : `${aOrAn(c.degree)} degree`}`
  if (c.majors && c.degree === 'bachelor' && !c.majors.some((m) => hasMajor(s, m))) {
    return `Needs ${aOrAn(c.majors.map((m) => MAJORS[m]).join(' or '))} degree`
  }
  if (c.license && !hasLicense(s, c.license)) return `Needs: ${LICENSES[c.license].label}`
  for (const [k, v] of Object.entries(c.minStats ?? {}) as [StatKey, number][]) {
    if (s.stats[k] < v) return `Needs ${v}+ ${STAT_NAMES[k]}`
  }
  if (s.job?.careerId === c.id) return 'Current job'
  // Most chess pros hold a day job (coaching, finance, software); only the elite play full time.
  if (s.athlete?.stage === 'pro' && s.athlete.sport !== 'chess' && !c.partTime) return 'Playing pro sports'
  if (s.pension > 0 && !c.partTime) return 'Retired'
  return null
}

export function hireChance(s: GameState, c: Career): number {
  const skill = (s.stats.smarts + s.stats.looks / 2 + s.stats.happiness / 2) / 2
  let p = 0.75 - c.difficulty + (skill - 50) / 120
  if (s.flags.criminal_record || s.flags.convicted) p -= 0.25
  // Halfway houses help people coming out of prison find work.
  if (typeof s.flags.halfway_house === 'number' && s.character.age - Number(s.flags.halfway_house) <= 2) p += 0.15
  if (s.flags.work_ethic) p += 0.05
  // Booms make hiring easy; recessions make it hard.
  p += hiringShift(s)
  // Abroad, not speaking the language closes most doors.
  if (s.place && getBy(s) < 30) p -= 0.2
  // School electives give you a head start in some fields.
  if (c.field === 'tech') p += Math.min(0.08, electiveYears(s, 'coding') * 0.02)
  if (c.field === 'trades') p += Math.min(0.08, electiveYears(s, 'shop') * 0.02)
  // Someone you know put in a word for you in the last couple of years.
  if (typeof s.flags[`referral_${c.id}`] === 'number' && s.character.age - Number(s.flags[`referral_${c.id}`]) <= 2) p += 0.2
  // A good school, internships and honors open doors.
  if (!c.partTime && hasDegree(s, 'bachelor')) {
    if (s.education.college === 'elite') p += 0.12
    if (s.education.college === 'online') p -= 0.05
    if (hasDegree(s, 'masters') || hasDegree(s, 'phd')) p += 0.06
    p += Math.min(0.12, (s.education.internships ?? 0) * 0.04)
    if (s.education.honors?.some((h) => h.includes('cum laude'))) p += 0.05
    // Law review, a clerkship, a top residency match, a Nature paper, a firm's offer.
    p += Math.min(0.12, (s.education.grad?.honors.length ?? 0) * 0.04)
  }
  return Math.min(0.95, Math.max(0.05, p))
}

/** First-year pay: the entry rung, where you live, and a bump for an elite degree. */
export const startingPay = (s: GameState, c: Career) => Math.round(c.ladder[0].salary * wageFactor(s) * (s.education.college === 'elite' && c.degree && c.degree !== 'high_school' ? 1.12 : 1))

export function applyForJob(s: GameState, rng: Rng, careerId: string): Outcome | null {
  const c = CAREERS_BY_ID[careerId]
  if (!c || missingRequirement(s, c) || s.military?.status === 'active') return null
  const title = c.ladder[0].title
  const start = startingPay(s, c)
  if (!rng.chance(hireChance(s, c))) {
    return { text: `You applied to be ${aOrAn(title)} but didn't get the job.`, tone: 'bad', stats: { happiness: -3 } }
  }
  return {
    text: `You were hired as ${aOrAn(title)}, earning ${fmtMoney(start)} a year.`,
    tone: 'good',
    stats: { happiness: 6 },
    apply: (st) => {
      st.job = { careerId, level: 0, salary: start, performance: 50, yearsAtLevel: 0, yearsInCareer: 0 }
      mail(st, 'Human Resources', `Offer letter: ${title}`, `We're pleased to offer you the position of ${title} at a starting salary of ${fmtMoney(start)} a year. Welcome aboard!`, 'good')
    },
  }
}

export function quitJob(s: GameState): Outcome | null {
  if (!s.job) return null
  const where = s.job.employer ? ` at ${s.job.employer.name}` : ''
  return { text: `You quit your job as ${aOrAn(jobTitle(s.job))}${where}.`, tone: 'neutral', apply: (st) => leaveJob(st) }
}

/** Ends your job, settling what an employer owes you: a partner's capital, or your stake as a hired CEO. */
export function leaveJob(s: GameState) {
  const job = s.job
  if (!job) return
  if (job.businessId) return leaveCeo(s, `You stepped down as CEO of ${job.employer?.name ?? 'your company'}.`)
  if (job.partner?.capital) {
    s.money += job.partner.capital
    addLog(s, `${job.employer?.name ?? 'The firm'} paid back your ${fmtMoney(job.partner.capital)} partner capital.`, 'neutral')
  }
  if (job.equity && job.employer?.value) {
    const out = Math.round(job.equity * job.employer.value)
    s.money += out
    addLog(s, `${job.employer.name} bought back your vested equity for ${fmtMoney(out)}.`, 'good')
  }
  s.job = null
}

export function workHard(s: GameState, rng: Rng): Outcome | null {
  if (!s.job) return null
  return { text: 'You put in long hours at work this year.', tone: 'good', performance: rng.int(8, 15), stats: { happiness: -2, health: -1 } }
}

export function slackOff(s: GameState, rng: Rng): Outcome | null {
  if (!s.job) return null
  return rng.chance(0.25)
    ? { text: 'Your boss caught you slacking off.', tone: 'bad', performance: -20, stats: { happiness: 2 } }
    : { text: 'You coasted at work and nobody noticed.', tone: 'neutral', performance: -6, stats: { happiness: 5 } }
}

/** The most a job pays at its current rung. Raises stop there; the top rung of
 * business and finance has more room for bonuses and commission. */
export function payCap(s: GameState, job: Job): number {
  const r = rungOf(job)
  if (r) return r.seat || r.partner === 'equity' ? job.salary : Math.round(rungSalary(s, job) * 1.3)
  const c = CAREERS_BY_ID[job.careerId]
  const top = job.level >= c.ladder.length - 1
  const room = top ? (c.field === 'business' ? 2 : 1.5) : 1.3
  return Math.round(c.ladder[job.level].salary * wageFactor(s) * room)
}

export function promote(job: Job, wage = 1) {
  const c = CAREERS_BY_ID[job.careerId]
  job.level += 1
  job.salary = Math.max(job.salary, Math.round(c.ladder[job.level].salary * wage))
  job.yearsAtLevel = 0
  job.performance = clamp(job.performance - 15)
}

export function askForPromotion(s: GameState, rng: Rng): Outcome | null {
  const job = s.job
  if (!job) return null
  const c = CAREERS_BY_ID[job.careerId]
  if (job.employer) {
    // At a real employer, promotions come at review time, when there's an opening.
    if (job.businessId) return { text: "You're the CEO. The board sets your pay.", tone: 'neutral' }
    if (topRung(job)) return { text: `You're at the top of ${job.employer.name}.`, tone: 'neutral' }
    return { text: `Your boss said promotions are decided at review time. ${nextStep(job)}`, tone: 'neutral' }
  }
  if (job.level >= c.ladder.length - 1) {
    const cap = payCap(s, job)
    if (job.salary >= cap) return { text: "You're already at the top, and at the top of the pay band too. Your boss said there's no more room.", tone: 'neutral', stats: { happiness: -2 } }
    return { text: "You're already at the top. Your boss gave you a 5% raise instead.", tone: 'good', apply: (st) => void (st.job!.salary = Math.min(cap, Math.round(st.job!.salary * 1.05))) }
  }
  const p = (job.performance - 40) / 60 + Math.min(job.yearsAtLevel, 4) * 0.05
  if (rng.chance(Math.max(0.03, Math.min(0.9, p)))) {
    return {
      text: `You asked for a promotion and became ${aOrAn(c.ladder[job.level + 1].title)}!`,
      tone: 'good',
      stats: { happiness: 10 },
      apply: (st) => promote(st.job!, wageFactor(st)),
    }
  }
  return { text: 'You asked for a promotion. Your boss said "not yet."', tone: 'bad', stats: { happiness: -4 }, performance: -5 }
}

export function retire(s: GameState): Outcome | null {
  if (!s.job || s.character.age < RETIREMENT_AGE || s.job.yearsInCareer < 5) return null
  const pension = Math.round(Math.min(s.job.employer ? 250_000 : Infinity, Math.max(s.job.salary, s.job.lastComp ? s.job.salary + s.job.lastComp.bonus : 0) * (s.job.employer ? 0.25 : 0.4)))
  return {
    text: `You retired from your job as ${aOrAn(jobTitle(s.job))}. Your pension pays ${fmtMoney(pension)} a year.`,
    tone: 'good',
    stats: { happiness: 12 },
    apply: (st) => {
      st.pension = pension
      leaveJob(st)
    },
  }
}

/** Yearly work life: performance drifts, raises, automatic promotions, layoffs and firings. */
export function careerTick(s: GameState, rng: Rng) {
  const job = s.job
  if (!job) return
  const c = CAREERS_BY_ID[job.careerId]
  const stage = s.education.stage
  if (!c.partTime && (stage === 'university' || stage === 'grad_school') && !studyingPartTime(s)) {
    addLog(s, `You left your job as ${aOrAn(jobTitle(job))} to study full time.`, 'neutral')
    leaveJob(s)
    return
  }
  job.yearsAtLevel += 1
  job.yearsInCareer += 1
  // Freelancers have no boss to promote or fire them; a CEO answers to the board instead.
  if (job.freelance || job.businessId) return
  job.performance = clamp(job.performance + (s.stats.smarts - 50) / 15 + (s.stats.happiness - 50) / 20 + rng.int(-7, 5))

  if (job.performance < 15 && rng.chance(0.6)) {
    addLog(s, `You were fired from your job as ${aOrAn(jobTitle(job))} for poor performance.`, 'bad')
    mail(s, 'Human Resources', 'Termination of employment', `This letter confirms that your employment as ${aOrAn(jobTitle(job))} has ended, effective immediately. Please return your badge.`, 'bad')
    s.stats.happiness = clamp(s.stats.happiness - 12)
    s.flags.fired = ((s.flags.fired as number) || 0) + 1
    leaveJob(s)
    return
  }
  const top = rungOf(job)
  if (rng.chance(top?.seat || top?.partner === 'equity' ? 0 : (job.performance > 80 ? 0.008 : 0.02) * layoffFactor(s))) {
    const why = phaseOf(s) === 'recession' ? ' as the recession bit' : ''
    addLog(s, `${job.employer ? job.employer.name : 'Your company'} had layoffs${why}. You lost your job as ${aOrAn(jobTitle(job))}.`, 'bad')
    s.stats.happiness = clamp(s.stats.happiness - 10)
    leaveJob(s)
    return
  }
  if (job.employer) {
    employerTick(s, rng)
    if (s.job !== job || job.salary === 0 || rungOf(job)?.seat || rungOf(job)?.partner === 'equity') {
      // Seats and partners are paid by the company's size and the firm's profits, not a pay band.
      if (s.job === job && job.salary > 0 && (rungOf(job)?.seat || rungOf(job)?.partner === 'equity')) job.salary = rungSalary(s, job)
      return
    }
  } else if (job.level < c.ladder.length - 1 && job.yearsAtLevel >= 3 && job.performance >= 70 && rng.chance(0.4)) {
    promote(job, wageFactor(s))
    addLog(s, `You were promoted to ${jobTitle(job)}!`, 'good')
    mail(s, 'Human Resources', `Promotion: ${jobTitle(job)}`, `Congratulations! Your new salary is ${fmtMoney(job.salary)} a year.`, 'good')
    s.stats.happiness = clamp(s.stats.happiness + 8)
    return
  }
  // A cost-of-living raise, plus a little merit when you're doing well, up to
  // the top of the pay band for your rung. Past it, pay only moves with a promotion.
  const cap = payCap(s, job)
  if (job.salary < cap) job.salary = Math.min(cap, Math.round(job.salary * (1 + yearlyRaise(s) + (job.performance >= 70 ? rng.int(0, 2) / 100 : 0))))
}

/** One-line summary of what the character does, for the sidebar. */
export function occupation(game: GameState): string {
  const ed = game.education
  if (game.politics?.office) return OFFICES[game.politics.office.kind].title
  if (game.military?.status === 'active') return `${rankTitle(game.military)}, ${BRANCHES[game.military.branch].name}`
  const pro = athleteOccupation(game)
  if (pro && game.job && game.athlete?.sport === 'chess') return `${jobTitle(game.job)} · ${pro}`
  if (pro) return pro
  if (game.job) return `${jobTitle(game.job)}${game.job.employer ? `, ${game.job.employer.name}` : ''}${ed.stage ? ` · ${STAGE_LABELS[ed.stage]}` : ''}`
  const show = showOccupation(game)
  if (show) return ed.stage ? `${show} · ${STAGE_LABELS[ed.stage]}` : show
  if (ed.stage) return STAGE_LABELS[ed.stage]
  if (game.pension) return 'Retired'
  if (isInfluencer(game)) return 'Influencer'
  return game.character.age < 5 ? 'Toddler' : game.character.age < 18 ? 'Not in school' : 'Unemployed'
}

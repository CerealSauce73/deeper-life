import type { Residence } from './places'
import type { Hunter, Vampire } from './vampire'
import type { Circle } from './society'
import type { Media } from './media'
import type { Museum } from './toys'
import type { Estates } from './estates'
import type { Underworld } from './underworld'
import type { Sports } from './sports'
import type { Credit } from './credit'
import type { Rival } from './rivals'
import type { Mail } from './inbox'
import type { Condition, Notice } from './health'
import type { Casinos } from './casino'
import type { Showbiz } from './showbiz'
import type { Athlete } from './athlete'
import type { Feed } from './feed'
import type { Case } from './courts'
import type { Military } from './military'
import type { KidLife, Support } from './family'
import type { AppSeason, KidCollegePlan } from './admissions'
import type { GradLife } from './gradschool'
import type { Retirement } from './retirement'
import type { Govern } from './politics'
import type { Licenses } from './licenses'
import type { Care, Memory, NpcLife } from './bonds'
import type { Street } from './streetcrime'
import type { Boss, Focus, Hours, Hustle } from './worklife'
import type { Classes } from './classes'
import type { Travel } from './travel'
import type { Driving } from './driving'

export type StatKey = 'health' | 'happiness' | 'smarts' | 'looks'

export type Stats = Record<StatKey, number>

export type Gender = 'male' | 'female'

export interface Person {
  id: string
  firstName: string
  lastName: string
  gender: Gender
  age: number
  alive: boolean
}

export type RelationType =
  | 'mother'
  | 'father'
  | 'sibling'
  | 'friend'
  | 'partner'
  | 'spouse'
  | 'ex'
  | 'child'
  | 'grandparent'
  | 'aunt_uncle'
  | 'guardian'
  | 'classmate'
  | 'coworker'
  | 'neighbor'
  | 'enemy'
  | 'grandchild'
export type Trait = 'kind' | 'funny' | 'popular' | 'nerdy' | 'athletic' | 'shy' | 'rebellious' | 'mean' | 'ambitious' | 'artsy' | 'gossip' | 'loyal'

export interface Relative extends Person {
  relation: RelationType
  /** 0-100: how close this person is to the player. */
  closeness: number
  /** Yearly salary, for partners and spouses (shared once married). */
  income?: number
  /** Player's age when this relationship started. */
  since?: number
  /** Personality, for people met outside the family. */
  trait?: Trait
  /** Where you met: "school", "work", "the gym"... */
  met?: string
  /** Your best friend. */
  best?: boolean
  /** How you're raising them, for your kids under 18. */
  kid?: KidLife
  /** For grandchildren: which of your kids is the parent. */
  parentId?: string
  /** For exes: what they were to you. */
  exWas?: 'partner' | 'spouse'
  /** You blocked them: they can't reach you. */
  blocked?: boolean
  /** For your kids: the college they went to. */
  college?: string
  /** For your kids in high school: their dream school, essay help and your gifts. */
  collegePlan?: KidCollegePlan
  /** The biggest things between you, from their side. */
  memories?: Memory[]
  /** You've learned their love language (partners and spouses). */
  knowsLanguage?: boolean
  /** Their own life: job, marriage, kids, where they live. */
  life?: NpcLife
  /** For aging parents: who looks after them. */
  care?: Care
  /** Grown kids: 0-100 how hard they push themselves. */
  drive?: number
  /** The last dozen gifts you gave them. */
  gifts?: { name: string; value: number; age: number }[]
  /** Grown kids: 0-100 how ready they are to run the family business. */
  groom?: number
  /** Grown kids working at one of your companies. */
  workAt?: { businessId: string; role: ExecRole }
}

export type Tone = 'good' | 'bad' | 'neutral'

export interface LogEntry {
  age: number
  text: string
  tone: Tone
}

/** A flag value remembered about the life (e.g. "cheated_on_test": true). */
export type FlagValue = boolean | number | string

/**
 * A consequence that will force an event to happen later in life.
 * This is the seed of the "consequences" system planned for step 3.
 */
export interface Scheduled {
  eventId: string
  atAge: number
}

/** An event waiting for the player to pick a choice. */
export interface PendingChoice {
  eventId: string
  text: string
  /** The person the event is about. */
  focus?: string
}

// ---------- School ----------

export type SchoolStage = 'elementary' | 'middle' | 'high' | 'university' | 'grad_school'
export type Degree = 'high_school' | 'associate' | 'bachelor' | 'law' | 'medicine' | 'mba' | 'masters' | 'phd' | 'dentistry' | 'pharmacy' | 'veterinary' | 'physical_therapy'
export type Major =
  | 'computer_science'
  | 'business'
  | 'biology'
  | 'engineering'
  | 'arts'
  | 'education'
  | 'theater'
  | 'music'
  | 'communications'
  | 'political_science'
  | 'psychology'
  | 'kinesiology'
  | 'nursing'
  | 'accounting'
  | 'economics'
  | 'architecture'
  | 'journalism'
  | 'criminal_justice'
  | 'aviation'
  | 'chemistry'
  | 'mathematics'
  | 'english'
  | 'history'
/** Community college, a state school or an elite one. */
export type CollegeTier = 'community' | 'state' | 'elite' | 'online'
export type Club = 'drama' | 'choir' | 'band' | 'debate' | 'robotics' | 'chess' | 'council' | 'newspaper' | 'art'
export type GradProgram = 'law' | 'medicine' | 'mba' | 'masters' | 'phd' | 'dentistry' | 'pharmacy' | 'veterinary' | 'physical_therapy'
export type TuitionPlan = 'parents' | 'scholarship' | 'loans' | 'self'

export interface Education {
  stage: SchoolStage | null
  /** 0-100 performance in the current stage. */
  grades: number
  yearsInStage: number
  degrees: Degree[]
  major?: Major
  /** Every major you hold a bachelor's in, for a second degree. Missing in older saves: just `major`. */
  majors?: Major[]
  gradProgram?: GradProgram
  tuitionPlan?: TuitionPlan
  /** The kind of college you go to (or went to). Missing in older saves, which count as a state school. */
  college?: CollegeTier
  /** The college's real name, like "Stanford University". Missing in older saves. */
  school?: string
  /** 0-100: how well liked you are at school. */
  popularity?: number
  clubs?: Club[]
  /** Best SAT score, 400-1600. */
  sat?: number
  /** Times suspended in the current school. Three and you're expelled. */
  suspensions?: number
  /** Graduation honors, like "summa cum laude". */
  honors?: string[]
  /** University extras. */
  greek?: boolean
  internships?: number
  /** This year's college application season (see admissions.ts). */
  apps?: AppSeason
  /** How each past application season went, one line per season. */
  admits?: string[]
  /** What you pay a year at your college after aid. Missing: the tier's usual price. */
  tuition?: number
  /** A redshirt year pushes graduation back a year. */
  extraYear?: number
  /** Graduate school at a real school: milestones and what it led to (kept after you finish). */
  grad?: GradLife
}

// ---------- Work & money ----------

export interface Job {
  careerId: string
  level: number
  salary: number
  /** 0-100 how well you're doing; drives raises, promotions and firings. */
  performance: number
  yearsAtLevel: number
  yearsInCareer: number
  hours?: Hours
  focus?: Focus
  remote?: boolean
  /** Working for yourself: pay swings around freelanceBase each year. */
  freelance?: boolean
  freelanceBase?: number
  boss?: Boss
  /** Who you work for, and which ladder you're climbing there. See employers.ts. */
  employer?: import('./employers').Employer
  track?: import('./employers').TrackId
  /** Firm partners: when you made partner, capital in the firm, and buy-in still owed. */
  partner?: { since: number; capital: number; owed: number }
  /** Elected firm leaders: age the term ends. */
  term?: number
  /** Private companies: your equity, as a share of the company. */
  equity?: number
  /** Hired CEOs: the company you run. */
  businessId?: string
  /** The top seat you hold at a listed company, as the world's leadership lists it (ceo, cfo, coo, product, sales). */
  seat?: string
  lastComp?: { bonus: number; stock: number }
}

export type LoanKind = 'student' | 'mortgage' | 'construction' | 'equity' | 'business' | 'shark' | 'auto' | 'estate' | 'pledged' | 'collections' | 'team'

export interface Loan {
  id: string
  kind: LoanKind
  /** The property this loan is secured by; selling it pays the loan off. */
  propertyId?: string
  /** The vehicle this loan financed; selling it pays the loan off. */
  itemId?: string
  /** The sports team this acquisition loan is secured by; selling it pays the loan off. */
  teamId?: string
  balance: number
  /** Yearly interest rate, e.g. 0.05. */
  rate: number
  /** Yearly payment once repayment has started. */
  payment: number
  /** Age repayment started (student loans are forgiven 25 years later). */
  since?: number
}

// ---------- Real estate ----------

export type LocationId = 'downtown' | 'suburbs' | 'beach' | 'mountains' | 'countryside' | 'small_town'
export type StyleId =
  | 'studio'
  | 'loft'
  | 'condo'
  | 'penthouse'
  | 'townhouse'
  | 'bungalow'
  | 'ranch'
  | 'craftsman'
  | 'colonial'
  | 'victorian'
  | 'modern'
  | 'farmhouse'
  | 'beach_house'
  | 'cabin'
  | 'mansion'
  | 'estate'
  | 'palace'
  | 'sky_mansion'
export type AmenityId =
  | 'garage'
  | 'pool'
  | 'garden'
  | 'fireplace'
  | 'home_gym'
  | 'hot_tub'
  | 'home_theater'
  | 'wine_cellar'
  | 'smart_home'
  | 'solar'
  | 'guest_house'
  | 'view'
  | 'doorman'
  | 'rooftop_deck'
  | 'helipad'
  | 'staff_wing'
  | 'ballroom'
export type PropertyKind = 'home' | 'land' | 'multifamily' | 'retail' | 'office'
export type Zoning = 'residential' | 'commercial'
export type ProjectId =
  | 'custom_home'
  | 'luxury_estate'
  | 'grand_estate'
  | 'palace'
  | 'grand_palace'
  | 'royal_palace'
  | 'imperial_palace'
  | 'sky_mansion'
  | 'duplex'
  | 'townhomes'
  | 'apartment_complex'
  | 'luxury_tower'
  | 'strip_mall'
  | 'office_building'
  | 'shopping_center'
export type RentLevel = 'low' | 'market' | 'high'

export interface Property {
  id: string
  /** Street address, e.g. "14 Maple Street". */
  address: string
  kind: PropertyKind
  style?: StyleId
  /** Display name for developed buildings, e.g. "Apartment Complex". */
  label?: string
  location: LocationId
  /** The city it's in. Missing on older properties. */
  city?: string
  beds: number
  baths: number
  sqft: number
  acres: number
  /** Rentable units: 1 for a house, more for complexes and retail centers. */
  units: number
  amenities: AmenityId[]
  /** 0-100; drops every year, renovations restore it. */
  condition: number
  yearBuilt: number
  zoning?: Zoning
  value: number
  boughtFor: number
  use: 'residence' | 'rental' | 'vacant' | 'construction'
  /** A second home you use for holidays. Only on vacant homes. */
  vacation?: boolean
  rentLevel: RentLevel
  /** Units with tenants last year. */
  occupied: number
  /** Months a single-unit rental sat empty this year. */
  emptyMonths?: number
  /** Set while something is being built on this land. */
  build?: { project: ProjectId; yearsLeft: number; cost: number; /** Paid to rush: no permit delays this year. */ rushed?: boolean }
  /** An investor or joint-venture partner who owns part of this property. */
  partner?: PropertyPartner
  /** Tenants signed before construction, so the bank lends more and units fill on day one. */
  preLeased?: boolean
  /** Luxury buildings rent and sell for more and cost more to run. */
  grade?: 'luxury'
  /** Office suites you use yourself, so they aren't rented out. */
  selfUse?: number
  /** A skyscraper going up, or open, on this land. */
  sky?: import('./skyscraper').Skyscraper
  /** A corporate campus going up, or open, for one of your companies. */
  campus?: import('./campus').Campus
  /** The LLC that holds it, so a lawsuit can only reach this property. */
  /** held: moved under your real estate company. */
  llc?: { name: string; formed: number; held?: boolean }
  /** Your companies with their head office here, renting at market rent. */
  companies?: import('./tenancy').CompanyUse[]
  /** For apartments: the tower it's in. Missing means an ordinary building. */
  tower?: { name: string; tier: TowerTier; floor: number; floors: number; /** The top floors of a supertall: the most expensive homes in the city. */ crown?: boolean }
}

export interface PropertyPartner {
  name: string
  kind: 'investor' | 'joint_venture'
  /** Their share of rent and sale proceeds, 0-1. */
  share: number
  /** What they put in. */
  invested: number
}

// ---------- Business ----------

export type BusinessType =
  | 'food_truck'
  | 'coffee_shop'
  | 'restaurant'
  | 'bar'
  | 'retail_store'
  | 'salon'
  | 'gym'
  | 'franchise'
  | 'construction'
  | 'real_estate_firm'
  | 'farm'
  | 'trucking'
  | 'car_dealership'
  | 'auto_shop'
  | 'hotel'
  | 'factory'
  | 'tech_startup'
  | 'film_studio'
  | 'record_label'
  | 'law_firm'
  | 'accounting_firm'
  | 'medical_clinic'
  | 'hedge_fund'
  | 'private_equity'
  | 'bank'
  | 'airline'
  | 'pharma'
  | 'media_company'
  | 'insurance'
  | 'logistics'
  | 'oil_gas'
  | 'game_studio'
  | 'automaker'
  | 'telecom'
  | 'brewery'
  | 'defense'
  | 'cloud'
  | 'space'
  | 'fusion'
  | 'ai_lab'
  | 'quantum'
  | 'biotech'
  | 'f1_team'
export type BusinessStructure = 'sole' | 'llc' | 'partnership'
export type PriceTier = 'budget' | 'standard' | 'premium'
export type Staffing = 'lean' | 'normal' | 'generous'
export type Marketing = 'none' | 'some' | 'heavy'

export interface Shareholder {
  name: string
  /** firm_partner: a partner (or a group of them) in a professional firm. See practice.ts. */
  kind: 'partner' | 'investor' | 'firm_partner'
  /** For partners who are people in your life. */
  personId?: string
  share: number
  invested: number
  /** Firm partners only: how many people this group is. */
  count?: number
  skill?: number
  /** Average age of the group. */
  age?: number
  /** Clients they brought with them. */
  book?: number
  /** Salaried (income) partners draw a salary instead of a share of the profits. */
  salaried?: boolean
  /** Years in a row their payout fell well short of what partners elsewhere make. */
  unhappy?: number
  /** Calendar year they made partner. */
  joined?: number
  /** Last year-end payout per head. */
  lastPayout?: number
}

export interface Business {
  id: string
  name: string
  type: BusinessType
  structure: BusinessStructure
  /** Player's age when it was founded. */
  founded: number
  /** Player's ownership, 0-1. Everyone else is in `shareholders`. */
  ownership: number
  shareholders: Shareholder[]
  /** Money in the business account. */
  cash: number
  /** How much the player has put in over the years. */
  invested: number
  locations: number
  /** Size multiplier on top of locations (tech startups grow this way). */
  scale: number
  /** 0-100 how customers see the business. */
  reputation: number
  price: PriceTier
  staffing: Staffing
  marketing: Marketing
  ownerPay: number
  lastYear: { revenue: number; costs: number; profit: number }
  value: number
  /** Who gets your share when you die (a child, spouse or sibling). */
  heirId?: string
  /** Set once the company has gone public. */
  listing?: { ticker: string; shares: number; price: number; ipoPrice: number; ipoAge: number }
  /** A board forms when outsiders own a big stake or the company is public. */
  board?: { seats: number; confidence: number }
  /** False once the board has removed you as CEO. */
  ceo: boolean
  execs: Partial<Record<ExecRole, Exec>>
  /** Profit history, newest last, for growth and IPO checks. */
  history: number[]
  /** Book value of equipment, fit-outs and vehicles. */
  equipment: number
  /** Price paid for companies bought, above the plant and equipment that came with them. Not depreciated. */
  goodwill?: number
  /** Money committed to funds (a PE firm's own stake in its funds), at cost. Not depreciated. */
  fundInvest?: number
  /** Its plant and equipment was set to what its industry carries (once, for older saves and new companies). */
  ppeSeeded?: boolean
  /** Jets, yachts, cars and art the company owns. See fleetco.ts. */
  fleet?: import('./fleetco').CompanyAsset[]
  /** Last year's personal use of the company's assets, taxed as your income. */
  perkIncome?: number
  /** This year's personal trips on the company's jets and yachts: a company cost and taxed income to you. */
  tripUse?: number
  /** Everything owners have ever put in: founders, partners, investors, the IPO. */
  paidIn: number
  /** Money moving in and out of the business since the books last closed. */
  period: BookPeriod
  /** Closed years, newest last. */
  books: FinancialYear[]
  /** Share of revenue faked in the reported numbers. 0 means honest books. */
  cooking: number
  /** Profit that has been reported but never existed, still hidden in the books. */
  fakeProfit: number
  /** Cash quietly taken out of the business and not yet found. */
  skimmed: number
  /** The chain you bought into, for a franchise. */
  franchiseOf?: string
  /** Local shop, chain or franchise: regulars, buildings, brand rules, franchising. See shopfront.ts. */
  shop?: import('./shopfront').Shop
  /** Day-to-day operations, customers, staff and rivals. Created on the first Age Up. */
  ops?: import('./ops').Ops
  /** Clients, partner candidates and payouts for partnership firms. Created on the first Age Up. */
  practice?: import('./practice').Practice
  /** Funds and portfolio companies for a private equity firm. */
  pe?: import('./pe').PeFirm
  /** Books, PMs, risk limits, fees and investors for a hedge fund. */
  hedge?: import('./hedge').HedgeFund
  /** The industry's lever and running numbers (bank lending, backlog, pipeline...). See industry.ts. */
  model?: import('./industry').Model
  /** Head office city and its lease. Missing means a back room in the first location. */
  hq?: { city: string; lease?: OfficeLease }
  /** Locations by US state abbreviation or country code. Kept in step with `locations`. */
  regions?: Record<string, number>
  /** Regional offices, distribution centers, offices in other cities and labs. */
  sites?: import('./sites').Sites
  /** Campuses and towers the company built and owns itself. */
  buildings?: import('./cobuild').CoBuilding[]
  /** A company it bought, still being merged in. */
  integration?: import('./mergers').Integration
  vendors?: import('./vendors').Vendors
  /** Who audits the books. Public companies must have one. */
  audit?: { kind: import('./audit').AuditorKind; firm: string }
  /** Work your other companies (and you) gave this one, still to be done: see perks.ts. */
  jobs?: import('./perks').Job[]
  /** Last year's revenue from your own companies and you, by job. */
  inHouse?: { total: number; items: { label: string; amount: number }[] }
  /** Newspapers, TV networks and the rest, for a media company. */
  outlets?: import('./media').Outlet[]
  /** Shows, library, sports rights for a media company. */
  mediaco?: import('./mediaco').MediaCo
  /** An IPO roadshow this year: the bank and how oversubscribed the book is. */
  roadshow?: { age: number; bank: 'boutique' | 'bulge'; demand: number }
  /** An activist fund holding shares, and the year it showed up. */
  activist?: { name: string; stake: number; since: number }
  /** A state's offer of incentives to move the head office. */
  hqOffer?: { city: string; amount: number; until: number }
  /** Its own data center, instead of renting from a cloud vendor. See datacenter.ts. */
  dc?: import('./datacenter').DataCenter
  /** A division of another of your companies: its cash and value roll up into the parent. See divisions.ts. */
  parentId?: string
  /** For a division: how much of its spending the parent pays. See divisions.ts. */
  backing?: { share: number; cap: number | null; used: number; lent?: number }
  /** How well a division fits its parent, 0-1: a head start from shared customers and know-how. */
  fit?: number
  /** For a parent: what its divisions add to its value, after any conglomerate discount. */
  divValue?: number
  /** Moonshots: milestones, spending and business lines. See moonshot.ts. */
  moon?: import('./moonshot').Moon
  /** GPU clusters, powered halls, contracts and GPU-backed loans, for a cloud company. See gpu.ts. */
  gpu?: import('./gpu').GpuFleet
  /** A cloud company's own campuses: land and power rights bought by market, then halls built on them. See campuses.ts. */
  campuses?: import('./campuses').Campus[]
  /** AI compute your own cloud hosted last year, for an AI lab or any company with AI products (a related-party discount). */
  gpuHosted?: { by: string; amount: number }
  /** An F1 team: car, drivers, engine, staff and results. See f1.ts. */
  f1?: import('./f1').F1State
  /** Up for sale: the banker, bids, offers and terms. See sale.ts. */
  sale?: import('./sale').SaleProcess
  /** You were hired to run it: the board sets your pay and can replace you, and you can't sell or strip it. */
  hired?: { since: number; sector?: Sector; value: number }
}

export interface BookPeriod {
  startCash: number
  contributions: number
  distributions: number
  capex: number
  skimmed: number
  /** Business loans taken (+) or repaid (-). */
  borrowed?: number
  /** A subsidiary's money from its parent, and cash it sent up. */
  fromParent?: number
  toParent?: number
  /** A parent's funding of its subsidiaries, and cash they sent up. */
  toSubs?: number
  fromSubs?: number
  /** Change in value of the company's jets, yachts, cars and art. */
  fleetGain?: number
  /** This year's vendor bills by statement line, for the sub-accounts. */
  vendors?: { line: string; label: string; value: number; cat?: string }[]
  /** Straight-line depreciation on company aircraft, boats and cars this year. */
  fleetDep?: number
  /** Data center wear this year (book value lost). */
  dcDep?: number
  depItems?: { label: string; value: number }[]
}

export interface FinancialYear {
  age: number
  /** Buildings and land the company owns, at year end. */
  buildings?: number
  /** Campus land and grid/nuclear power rights, at cost (not depreciated). */
  land?: number
  /** A media company's outlets, at what they're worth at year end. */
  outlets?: number
  revenue: number
  cogs: number
  wages: number
  rent: number
  marketing: number
  insurance?: number
  software?: number
  royalties: number
  execPay: number
  ownerPay: number
  /** Embezzled cash, which the books disguise as consulting fees. */
  consulting: number
  benefits?: number
  rnd?: number
  interest?: number
  overhead?: number
  audit?: number
  /** Business loan balance at year end. */
  debt?: number
  borrowed?: number
  depreciation: number
  /** Lawsuits, fines, theft, windfalls: cash that moved outside normal trading. */
  other: number
  netIncome: number
  cash: number
  goodwill?: number
  fundInvest?: number
  /** Plant and equipment set up from what the industry carries, the first year books closed with it. */
  openingPpe?: number
  equipment: number
  paidIn: number
  startCash: number
  contributions: number
  distributions: number
  capex: number
  /** What the company told investors, when the books were cooked. */
  reported?: { revenue: number; netIncome: number }
  // Balance sheet detail, at year end. Missing in books closed before the statements rework.
  /** Data centers and GPU clusters, at book value. */
  dc?: number
  gpu?: number
  /** Company jets, yachts, cars and art. */
  fleet?: number
  /** Running them: a cost line on the income statement. */
  fleetCost?: number
  /** What the company's subsidiaries are worth on their own books. */
  subs?: number
  /** Office leases: the right to use the space (an asset) and the rent still owed (a liability). */
  leases?: number
  /** Money customers owe and bills the company owes, about a month's worth. */
  receivables?: number
  payables?: number
  gpuDebt?: number
  fromParent?: number
  toParent?: number
  toSubs?: number
  fromSubs?: number
  /** The subsidiaries' net income this year (the parent's share of it). */
  subsIncome?: number
  /** Company aircraft, boats, cars and art: original cost and depreciation taken so far. */
  fleetGross?: number
  fleetAccDep?: number
  /** Sub-accounts under a statement line (by line key): vendors, each subsidiary, each aircraft... */
  detail?: Record<string, { label: string; value: number }[]>
  /** Kept as a subsidiary's books: equity came from the parent. */
  sub?: boolean
  fleetGain?: number
}

/** lead: the one hire that matters most in this industry (see industry.ts for the title). */
export type ExecRole = 'ceo' | 'cfo' | 'coo' | 'cto' | 'cmo' | 'lead'

export interface Exec {
  name: string
  /** 0-100 how good they are. */
  skill: number
  salary: number
  trait?: import('./ops').ExecTrait
  /** Player's age when they were hired. */
  since?: number
  /** Last year's grade (A-F), the score behind it and a one-line review. */
  grade?: string
  score?: number
  review?: string
  /** Change in skill over the last year. */
  trend?: number
  /** Put on notice at their last review. */
  notice?: boolean
}

// ---------- Stock market ----------

export type Sector =
  | 'tech'
  | 'retail'
  | 'energy'
  | 'finance'
  | 'health'
  | 'food'
  | 'industrial'
  | 'media'
  | 'auto'
  | 'luxury'
  | 'aerospace'
  | 'leisure'
  | 'telecom'
  | 'transport'
  | 'utilities'
  | 'realty'
  | 'services'
  | 'index'
  | 'crypto'

export interface Stock {
  ticker: string
  name: string
  sector: Sector
  price: number
  /** Last 10 year-end prices, oldest first. */
  history: number[]
  /** Yearly dividend as a share of price. */
  dividend: number
  /** How hard it swings with the market. */
  beta: number
  /** Business id, for your own company once it's public. */
  businessId?: string
  /** Shares in existence, for market cap and takeovers. */
  shares: number
  /** Last year's headline about the company, if any. */
  news?: string
  /** Your age when it listed, for companies that IPO during your life. */
  listedAt?: number
}

export type BondKind = 'treasury_2' | 'treasury_10' | 'corporate' | 'junk'

export interface Bond {
  id: string
  kind: BondKind
  /** What it pays back at maturity. */
  face: number
  /** Yearly interest as a share of face. */
  coupon: number
  yearsLeft: number
  /** What you paid. */
  cost: number
}

export interface ShortPosition {
  shares: number
  /** Price you sold the borrowed shares at, on average. */
  entry: number
}

export interface OptionContract {
  id: string
  ticker: string
  kind: 'call' | 'put'
  strike: number
  /** Number of shares the contracts cover. */
  shares: number
  premium: number
  /** Settles at this age's Age Up. */
  expiresAt: number
}

export interface StockMarket {
  stocks: Stock[]
  /** Shares held, by ticker. Your own company's shares live in its `ownership`. */
  holdings: Record<string, number>
  /** What you paid in total, by ticker, for gain/loss display. */
  costBasis: Record<string, number>
  /** Last year's market return, e.g. 0.08. */
  change: number
  /** Benchmark interest rate, e.g. 0.04. */
  rate: number
  bonds: Bond[]
  shorts: Record<string, ShortPosition>
  options: OptionContract[]
  /** Money borrowed from your broker against your stocks. */
  marginDebt: number
}

// ---------- Luxury ----------

export type LuxuryCategory = 'car' | 'boat' | 'plane' | 'watch' | 'jewelry' | 'wine' | 'art'

export interface LuxuryItem {
  id: string
  /** Catalog id, or 'art' for a one-of-a-kind piece. */
  kind: string
  name: string
  category: LuxuryCategory
  value: number
  boughtFor: number
  since: number
  /** Bought stolen on the black market: the police take it in a raid. */
  hot?: boolean
  /** Rented out through a charter agency. */
  charter?: boolean
  /** How you staff a yacht or jet. Missing means a standard crew. */
  crewLevel?: 'lean' | 'standard' | 'elite'
  /** Your age at its last refit. */
  refitAt?: number
  /** Weeks you used it yourself this year, which it can't spend on charter. */
  usedWeeks?: number
  /** Your own wine or spirits: the score, which decides how it ages. */
  score?: number
  /** Your own spirits: years in the barrel before bottling. */
  aged?: number
  /** Cars: condition, miles, parts, engine swap and restoration. Missing until first looked at. */
  car?: import('./garage').CarBuild
}

export interface ArtLot {
  id: string
  title: string
  artist: string
  price: number
}

export type StaffRole = 'receptionist' | 'assistant' | 'chauffeur' | 'chef' | 'trainer' | 'butler' | 'nanny' | 'chief_of_staff'
export type SecurityTier = 'bodyguard' | 'detail' | 'team' | 'firm'
/** Starter workplaces. Real offices are leases or space in a building you own. */
export type OfficeId = 'home' | 'coworking'
/** Apartment buildings: ordinary, luxury, or a landmark supertall on the best street in town. */
export type TowerTier = 'classic' | 'luxury' | 'landmark'
export type OfficeGrade = 'class_b' | 'class_a' | 'trophy'

/** Office space you rent from a landlord. */
export interface OfficeLease {
  address: string
  location: LocationId
  city: string
  sqft: number
  grade: OfficeGrade
  /** Yearly rent per square foot, fixed for the term. */
  rentPerSqft: number
  /** Length of the lease in years; it renews for the same length at the going rate. */
  term: number
  yearsLeft: number
}

export interface Lifestyle {
  items: LuxuryItem[]
  /** People you employ personally, by role, with their names. */
  staff: Partial<Record<StaffRole, string>>
  office: OfficeId | null
  /** Leased office space. Missing in older saves. */
  lease?: OfficeLease | null
  /** Offices in other cities besides your main one. Missing in older saves. */
  branches?: OfficeLease[]
  /** This year's pieces up for auction. */
  auction: ArtLot[]
  /** Factory orders waiting for delivery. Missing in older saves. */
  orders?: FactoryOrder[]
  /** Your chief of staff's tier, skill and deals. Missing in older saves. */
  chief?: import('./chief').ChiefState
  /** Your protection, from one bodyguard to a private security firm. Missing in older saves. */
  security?: { tier: SecurityTier; lead: string } | null
  /** This year's used listings. Missing in older saves. */
  preowned?: PreownedListing[]
  /** Your car museum, if you built one. Missing in older saves. */
  museum?: Museum | null
  /** Custom yachts you commissioned, building or delivered. */
  yachtBuilds?: import('./yachtyard').YachtBuild[]
}

export interface FactoryOrder {
  id: string
  kind: string
  /** Deposit already paid. */
  paid: number
  /** Due on delivery. */
  balance: number
  /** Age at which it's delivered. */
  readyAt: number
}

export interface PreownedListing {
  id: string
  kind: string
  /** Model year age: how many years old it is. */
  years: number
  miles?: string
  price: number
}

// ---------- Your team and board seats ----------

export type ProRole = 'lawyer' | 'accountant' | 'advisor' | 'broker' | 'estate'
export type ProTier = 'standard' | 'elite'

export interface Professional {
  name: string
  tier: ProTier
  /** Yearly retainer. Advisors also take a share of what they manage. */
  fee: number
  /** 0-100 how good they are. */
  skill: number
  /** The firm they work at, from PRO_FIRMS. */
  firm?: string
}

export type AdvisorStrategy = 'conservative' | 'balanced' | 'aggressive'

/** Money your financial advisor invests for you. */
export interface ManagedAccount {
  balance: number
  strategy: AdvisorStrategy
  /** Each year, move cash you don't need into the account. */
  sweep: boolean
  /** Cash to always leave in the bank when sweeping. */
  keep: number
  lastReturn: number
  /** Money put in minus money taken out, for showing gains. */
  contributed: number
  /** Real shares your advisor holds for you, by ticker. Kept apart from the shares you trade yourself. */
  positions?: Record<string, number>
  /** The bond side of the account, in dollars. */
  bonds?: number
  /** Price of each holding when it was last bought or rebalanced, for showing how each one did. */
  basis?: Record<string, number>
  /** Dollars in private equity, hedge funds and private credit. Part of the balance; only a quarter can come out a year. */
  alts?: number
  /** Share of the account to keep in alternatives: 0 to 0.3. */
  altShare?: number
  /** Sell losers to offset gains, so less of the return goes to tax. */
  harvest?: boolean
  /** Yearly returns after fees, and the market's, oldest first, up to ten. */
  history?: number[]
  bench?: number[]
  /** Fee paid last year. */
  fee?: number
}

/** A seat on the board of a company you don't run. */
export interface BoardSeat {
  ticker: string
  company: string
  fee: number
  since: number
}

export interface Listing {
  id: string
  type: 'sale' | 'rent' | 'land'
  property: Property
  /** Sale price, or yearly rent for rentals. */
  price: number
  /** Brought to you privately by your real estate advisor. */
  offMarket?: boolean
}

export interface Home {
  kind: 'parents' | 'renting' | 'owned'
  /** The owned property you live in. */
  propertyId?: string
  /** The place you rent, and its yearly rent. */
  rental?: Property
  rent?: number
}

export interface Market {
  listings: Listing[]
  /** Housing price index, 100 at the start of the game. */
  index: number
  /** Last year's change in the index, e.g. 0.04. */
  change: number
  /** Listings in another city you're looking at. */
  away?: { city: string; listings: Listing[] }
  /** Off-market deals from your real estate advisor this year. Missing in older saves. */
  deals?: Listing[]
}

export interface YearSummary {
  income: number
  expenses: number
  /** Income, capital gains and other taxes paid. */
  taxes?: number
}

// ---------- Fame, giving, taxes, politics ----------

export interface Renown {
  /** 0-100: how many people know your name. */
  fame: number
  /** 0-100: what they think of you. 50 is neutral. */
  image: number
}

export interface Foundation {
  name: string
  /** Money the foundation holds and invests. */
  endowment: number
  /** Everything it has given away. */
  granted: number
  focus?: import('./giving').Focus
  staff?: import('./giving').FoundationStaff
  /** Share of the endowment given away each year. */
  payout?: number
  /** Good done so far, in the focus area's units. */
  impact?: number
  /** Family members on its board. */
  board?: string[]
}

export interface Offshore {
  balance: number
  /** Routing income through shell companies to dodge tax. */
  routing: boolean
}

export type Party = 'unity' | 'liberty'
export type OfficeKind = 'city_council' | 'state_rep' | 'mayor' | 'congress' | 'governor' | 'senator' | 'president'

export interface Politics {
  party: Party | null
  /** 0-100: how much politicians owe you. */
  influence: number
  lobbying: boolean
  office: { kind: OfficeKind; until: number; terms: number } | null
  campaign: { kind: OfficeKind; budget: number } | null
  /** Offices you've held, for the record and for climbing the ladder. */
  held: OfficeKind[]
}

/** Cheats for a sandbox life. */
export interface Sandbox {
  /** Free money added every Age Up. */
  yearlyCash: number
  /** Stats held at these values after every year and choice. */
  lockedStats: Stats | null
  /** Death can't happen. */
  immortal: boolean
  /** Vampire hunters never get a stake into you. Optional for older saves. */
  noStaking?: boolean
  /** Only scheduled and queued events happen. */
  noRandomEvents: boolean
  /** Applications, promotions, dates, pitches and elections always go your way. */
  alwaysSucceed: boolean
  /** Forced stock market return for the next Age Up, e.g. -0.3. */
  stockMove: number | null
  /** Forced housing market change for the next Age Up. */
  housingMove: number | null
  /** Forced economy phase for the next Age Up. Optional for older saves. */
  econMove?: import('./economy').EconPhase | null
  /** Events that will happen at the next Age Up. */
  queued: string[]
}

/** Who gets what when you die. */
export interface Will {
  /** Gets the homes, islands, collections and any company without its own named heir. */
  mainHeir: string | null
  /** How cash and investments are split: equally among your kids, all to the main heir, or half to your spouse first. */
  split: 'equal' | 'main' | 'spouse'
  /** Share of the estate left to charity (or your foundation), which is also free of estate tax. */
  charity: number
  /** Your age when you wrote it. */
  written: number
}

/** Someone who came before you in the family line. */
export interface Ancestor {
  name: string
  gender: Gender
  born: number
  died: number
  age: number
  cause: string
  occupation: string
  netWorth: number
  fame: number
  /** The college they went to, for legacy admissions. */
  school?: string
}

/** The family line across lives. */
export interface Legacy {
  /** 1 for the first life, 2 for their child, and so on. */
  generation: number
  ancestors: Ancestor[]
  /** Wealth handed down from earlier generations, all told. */
  inherited: number
}

export interface GameState {
  version: 10
  rngState: number
  character: Person & { birthYear: number }
  stats: Stats
  money: number
  /** Everyone the player knows: parents, siblings, friends, partners, kids. */
  family: Relative[]
  flags: Record<string, FlagValue>
  log: LogEntry[]
  scheduled: Scheduled[]
  /** Events waiting for a choice, oldest first. Age Up is blocked while non-empty. */
  pending: PendingChoice[]
  /** eventId -> age it last happened, for once-only events and cooldowns. */
  seen: Record<string, number>
  /** Action keys used this year (activities, applications, interactions). Cleared on Age Up. */
  actionsThisYear: string[]
  education: Education
  job: Job | null
  /** Yearly pension after retiring. */
  pension: number
  home: Home
  /** Everything you own: homes, rentals, land, developments. */
  properties: Property[]
  businesses: Business[]
  stocks: StockMarket
  /** Lawyer, accountant and financial advisor on retainer. */
  pros: Partial<Record<ProRole, Professional>>
  managed: ManagedAccount
  boardSeats: BoardSeat[]
  lifestyle: Lifestyle
  renown: Renown
  foundation: Foundation | null
  /** Companies, the people who run them, and how they know you. Missing until it first matters. */
  world?: import('./world').World
  /** Trust funds for your children. */
  trusts?: import('./heirs').Trust[]
  /** The child who takes over when you die. */
  successor?: string
  dynasty?: import('./dynasty').Dynasty
  /** Your wealth managers, each running a slice. */
  wealth?: import('./wealth').Wealth
  /** Dynasty trust, GRATs, life insurance trust, family partnership, charitable trust. */
  estateTools?: import('./estate').EstateTools
  passions?: import('./passions').Passions
  /** Your garage: wrenching skill, tools and this year's project cars. */
  garage?: import('./garage').Garage
  /** Going rates for vendor categories, as an index from 1. */
  vendorMarket?: Partial<Record<import('./vendors').VendorCat, number>>
  regulation?: import('./regulation').Regulation
  calendar?: import('./calendar').Calendar
  /** Where things stood at the start of this year, and last year in review. */
  yearStart?: import('./recap').YearMark
  recap?: import('./recap').Recap
  /** Naming gifts being paid over several years. */
  pledges?: import('./giving').Pledge[]
  /** Everything you've given to charity in this life. */
  givenTotal?: number
  /** Nonprofits you founded, prizes you put up. See nonprofit.ts. */
  nonprofits?: import('./nonprofit').Nonprofits
  /** Your kids' sports, your youth clubs and community league. See youth.ts. */
  youth?: import('./youth').Youth
  /** Deals you and your companies have with teams, athletes and events. */
  sponsorships?: import('./sponsor').Sponsorship[]
  /** Escrow, earnouts, rolled equity and consulting pay still coming from companies you sold. */
  saleTail?: import('./sale').SaleTail[]
  /** The year GPU generations are counted from (see gpu.ts). */
  gpuEpoch?: number
  /** The F1 grid: the other teams' cars and values, and last season's standings. */
  f1World?: import('./f1').F1World
  sportsWorld?: import('./sportsworld').SportsWorld
  /** Minority stakes in F1 teams. */
  f1Stakes?: import('./f1').F1Stake[]
  /** LIV Golf, TGL and SailGP teams you own. See tourteams.ts. */
  tourTeams?: import('./tourteams').TourTeam[]
  /** Non-competes you signed when selling companies. */
  nonCompetes?: import('./sale').NonCompete[]
  /** Signed the Giving Pledge: when, and your net worth then. */
  givingPledge?: { age: number; worth: number }
  /** Lifetime gifts counted against the estate tax exemption. */
  giftsGiven?: number
  /** Buildings, wings and scholarships named after you. */
  named: string[]
  offshore: Offshore
  /** A trust set up to pass your wealth on with less estate tax. */
  trust: boolean
  politics: Politics
  market: Market
  loans: Loan[]
  /** Money in and out during the last Age Up. */
  lastYear: YearSummary
  /** Counter for unique person and loan ids. */
  nextId: number
  dead: boolean
  causeOfDeath?: string
  /** What happened to your money when you died. */
  estate?: { gross: number; tax: number; heirs: number; charity: number }
  angel: Angel
  /** Stakes in other firms' buyout funds. Missing in older saves. */
  lp?: import('./pe').LpBook
  /** Contacts, invitations and clubs. Missing until you start networking. */
  network?: import('./network').Network
  /** Islands and golf courses. Missing in older saves. */
  estates?: Estates
  /** Parent companies that own your LLCs. */
  holdings?: import('./holdings').Holdings
  /** Company types you chose not to hire for your own work (see perks.ts). */
  inHouseOff?: BusinessType[]
  /** Yearly totals for holding companies, casinos and media, for the Businesses page. */
  groupBooks?: Partial<Record<import('./groups').GroupKind, import('./groups').GroupYear[]>>
  /** Vineyards and your own wine. Missing until you buy one. */
  wine?: import('./vineyards').WineBook
  /** Distilleries. Missing until you build one. */
  spirits?: import('./distilleries').SpiritBook
  /** Seeds the world's luck (markets, elections, deal flow) so it replays the same after an Age Down. */
  worldSeed: number
  /** Earlier years you can go back to, newest last. Logs are left out: the log only grows, so it's trimmed instead. */
  past: Snapshot[]
  /** How many times you've aged down; rerolls your personal luck each time. */
  rewinds: number
  /** Sandbox cheats, or null for a normal life. */
  sandbox: Sandbox | null
  will: Will | null
  legacy: Legacy
  /** Crime: gangs, the black market, crews and a militia. Missing until you first get involved. */
  underworld?: Underworld
  /** The business cycle: booms, recessions, rates. Missing in older saves until the next Age Up. */
  economy?: import('./economy').Economy
  /** Sports teams you own. Missing in older saves. */
  sports?: Sports
  /** Credit history. Missing in older saves. */
  credit?: Credit
  /** Other billionaires on the rich list. */
  rivals?: Rival[]
  /** Newspapers, TV and your social media following. Missing in older saves. */
  media?: Media
  /** National sports rights that changed hands: who holds each package now, and the fee. */
  mediaRights?: Record<string, { holder: string; fee: number; from: number }>
  /** The Obsidian Circle, once it has noticed you. Missing in older saves. */
  circle?: Circle
  /** You were turned. Missing for the living. */
  /** Where you live and which passports you hold. Missing in older saves. */
  place?: Residence
  vampire?: Vampire
  /** You hunt vampires. */
  hunter?: Hunter
  /** Email: statements, letters and offers. Missing in older saves. */
  inbox?: Mail[]
  /** Gambling habits and the casinos you own. */
  casinos?: Casinos
  /** Singing and acting careers. */
  showbiz?: Showbiz
  /** Playing sports, from the school team to the pros. */
  athlete?: Athlete
  /** Illnesses and injuries you have right now. */
  conditions?: Condition[]
  pets?: import('./everyday').Pet[]
  /** Pets you've lost, newest last. */
  petMemorial?: string[]
  hobbies?: import('./everyday').Hobby[]
  /** Getting better after a big treatment. */
  recovery?: import('./health').Recovery
  /** Cancer treated: five years of watching for it to come back. */
  remission?: { since: number }
  /** Popups waiting to be seen. */
  notices?: Notice[]
  /** Someone you just met, waiting for you to decide what to do. */
  meeting?: Meeting
  /** Your personal books: one closed year per Age Up, oldest first. */
  books?: PersonalYear[]
  /** Your social media accounts. */
  feed?: Feed
  /** Lawsuits and trials, open and closed. */
  cases?: Case[]
  /** Serving in the armed forces. */
  military?: Military
  /** Divorce settlements still being paid, or paid to you. */
  support?: Support[]
  /** Savings, Social Security and later-life plans. */
  retirement?: Retirement
  /** Approval rating and laws you passed in office. */
  govern?: Govern
  /** Licenses, certificates and exams. */
  licenses?: Licenses
  /** Street crime, prison life and parole. */
  street?: Street
  /** Side hustles, up to two. */
  hustles?: Hustle[]
  /** School subjects, teachers and electives while in K-12. */
  classes?: Classes
  travel?: Travel
  /** Fluency 0-100 by language name. */
  languages?: Record<string, number>
  driving?: Driving
}

export interface PersonalYear {
  age: number
  /** Money in (positive) and out (negative) by line. */
  lines: Record<string, number>
  /** What some lines are made of: each property, team, company, staff role or loan. */
  detail?: Record<string, Record<string, number>>
  /** Bank balance once the year closed. */
  endCash: number
  worth: number
}

export interface Meeting {
  firstName: string
  lastName: string
  gender: Gender
  age: number
  trait: Trait
  where: string
  purpose: 'friend' | 'date'
  job?: string
  income?: number
}

export type Snapshot = Omit<GameState, 'past' | 'log'> & { logLength: number }

export type StartupStage = 'pre_seed' | 'seed' | 'series_a' | 'series_b' | 'series_c' | 'late'

/** A startup raising money this year. `quality` is hidden; `read` is what you think of it. */
export interface AngelDeal {
  id: string
  name: string
  sector: Sector
  pitch: string
  stage: StartupStage
  /** Post-money valuation of this round. */
  valuation: number
  /** Most they'll take from you. */
  maxCheck: number
  minCheck: number
  quality: number
  read: number
  /** Due diligence you've paid for on this deal, and what the team found. */
  checked?: 'quick' | 'full'
  findings?: string[]
}

export interface AngelStake {
  id: string
  name: string
  sector: Sector
  pitch: string
  stage: StartupStage
  /** Share of the company you own. Shrinks when it raises more. */
  stake: number
  /** Latest round's valuation. */
  valuation: number
  invested: number
  since: number
  quality: number
}

export interface Angel {
  deals: AngelDeal[]
  stakes: AngelStake[]
  /** Lifetime totals. */
  invested: number
  returned: number
  exits: number
  failures: number
}

export interface Outcome {
  text: string
  tone?: Tone
  stats?: Partial<Stats>
  money?: number
  flags?: Record<string, FlagValue>
  /** Consequences to fire later: `inYears` may be a [min, max] range. */
  schedule?: { eventId: string; inYears: number | [number, number] }[]
  closeness?: Partial<Record<RelationType, number>>
  /** Closeness change for specific people, by id. */
  closenessById?: Record<string, number>
  /** Change to school grades, while enrolled. */
  grades?: number
  /** Change to job performance, while employed. */
  performance?: number
  /** Someone new enters your life. */
  addPerson?: 'friend' | 'partner'
  /** Structural changes (enrolling, hiring...) that the fields above don't cover. */
  apply?: (s: GameState) => void
  /** Profit on a sale. Capital gains tax is taken from `money`. */
  capitalGain?: number
  /** An event to run right after this one, for multi-step decisions. */
  next?: string
  death?: string
}

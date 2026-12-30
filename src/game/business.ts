import { companyFleetYear } from './fleetco'
import { demandSwing } from './economy'
import { vendorCosts, vendorMarketTick, vendorTick } from './vendors'
import { bankDiscount, bookJob, controls, jobsYear, supplyCut, supplyJobs, uses } from './perks'
import { integrationYear } from './mergers'
import { AUDITORS, assignAuditor, auditTrust, auditYear } from './audit'
import { hqRent, hqRevenue, hqTick, openIn, regionFactors, syncRegions, talentBonus } from './hq'
import { dcSaving, labBoost, officeLift, regionalLift, sitesTick, sitesYearly } from './sites'
import { coTick, coValue } from './cobuild'
import { contactBoost } from './network'
import { creditPremium } from './credit'
import { capitalSpend, closeBooks, contribute, distribute, openPeriod, type CostLines } from './accounting'
import { fraudTick, inPrison } from './crime'
import { bookkeeping, legalShield } from './team'
import { prestige, relief } from './luxury'
import { regulationCut } from './politics'
import { regulationYear } from './regulation'
import { dcValue } from './datacenter'
import { divisionLift, cashFor } from './divisions'
import { OPS_EVENTS, execName, forcedGrowth, onFire, opsCosts, opsRevenue, opsTick, randomTrait } from './ops'
import type { Rng } from './rng'
import { delistCompany, listCompany, marketCap, stockOf } from './stocks'
import type { Business, BusinessStructure, BusinessType, Degree, ExecRole, GameState, Major, Marketing, Outcome, PriceTier, Sector, Staffing, StatKey } from './types'
import { addLog, aOrAn, clamp, fmtMoney, newId } from './util'
import { exclusiveBoost } from './venues'
import { gpStakeValue, isPe, peYear } from './pe'
import { isMoon, moonBurn, moonValue, moonshotYear } from './moonshot'
import { sponsorCost, sponsorLift, sponsorRep } from './sponsor'
import { clawback, nonCompeteFor } from './sale'
import { ENTRY_BUILD, ENTRY_FEE, f1Lift, f1Year } from './f1'
import { hasMajor } from './school'
import { INDUSTRIES, industryCosts, leverOf, industryRevenue, industryTick, hitSpread, modelGrowth, pharmaYear, recordHit, bankCapitalNeed } from './industry'
import { mediaStaff, mediaYear, outletsValue, sellToCover } from './media'
import { libraryValue } from './mediaco'
import { chargeCosts, hedgeOf, hedgeStaff, hedgeYear, payroll as hedgePayroll, releaseOwn } from './hedge'
import { brandFor, brandOf, BRANDS, isFranchisee, floorLoad, franchiseStartup, noteOpened, shopCosts, shopLift, shopTick } from './shopfront'
import { isPractice, officeCost, officeRent, practiceRevenue, practiceStaff, practiceYearEnd, salariedPay, tierOf } from './practice'

// ---------- Catalog ----------

export type BusinessKind = 'steady' | 'growth' | 'hits' | 'farm' | 'fund' | 'bank' | 'rnd' | 'pe' | 'media' | 'race'
export type BusinessCategory = 'main_street' | 'industry' | 'professional' | 'big'

export const CATEGORY_LABELS: Record<BusinessCategory, string> = {
  main_street: 'Main street',
  industry: 'Industry',
  professional: 'Professional firms',
  big: 'Big money',
}

export interface BusinessDef {
  name: string
  blurb: string
  category: BusinessCategory
  /** How the business makes money: steady trade, hits and flops, a fund, and so on. */
  kind: BusinessKind
  sector: Sector
  startup: number
  /** Yearly revenue per location at average reputation and standard prices. */
  revenue: number
  /** Share of revenue spent on goods and supplies. */
  cogs: number
  /** Staff needed per location at normal staffing. */
  staff: number
  wage: number
  /** Yearly rent per location. */
  rent: number
  /** Cost to open another location. */
  expand: number
  maxLocations: number
  /** Stats that make you better at running this kind of business. */
  skill: StatKey[]
  /** Valuation as a multiple of yearly profit (or revenue for startups). */
  multiple: number
  /** Operating margin real companies of this kind settle near once they're big. */
  bigMargin?: number
  /** How swingy a year can be, 0-1. */
  volatility: number
  /** How hard the economy hits it: 1 is average, airlines are 2.5. */
  cyclical?: number
  /** Share of revenue paid to a franchisor. */
  royalty?: number
  requires?: { degree?: Degree; anyOf?: (Degree | Major)[]; minAge?: number; note?: string }
  perk?: string
  /** Can't be started from scratch: bought or entered some other way (shown instead of a start button). */
  buyOnly?: string
}

export const BUSINESSES: Record<BusinessType, BusinessDef> = {
  food_truck: {
    name: 'Food Truck',
    blurb: 'Cheap to start, small but steady.',
    category: 'main_street',
    kind: 'steady',
    sector: 'food',
    startup: 60_000,
    revenue: 190_000,
    cogs: 0.33,
    staff: 2,
    wage: 32_000,
    rent: 8_000,
    expand: 55_000,
    maxLocations: 60,
    skill: ['happiness', 'looks'],
    multiple: 2.5,
    bigMargin: 0.1,
    volatility: 0.15,
  },
  coffee_shop: {
    name: 'Coffee Shop',
    blurb: 'Regulars every morning. Margins live and die on rent.',
    category: 'main_street',
    kind: 'steady',
    sector: 'food',
    startup: 120_000,
    revenue: 420_000,
    cogs: 0.3,
    staff: 5,
    wage: 28_000,
    rent: 45_000,
    expand: 110_000,
    maxLocations: 40_000,
    skill: ['happiness', 'looks'],
    multiple: 3,
    bigMargin: 0.16,
    volatility: 0.12,
  },
  restaurant: {
    name: 'Restaurant',
    blurb: 'Big revenue, thin margins, lots can go wrong.',
    category: 'main_street',
    kind: 'steady',
    sector: 'food',
    startup: 300_000,
    revenue: 820_000,
    cogs: 0.32,
    staff: 12,
    wage: 32_000,
    rent: 60_000,
    expand: 280_000,
    maxLocations: 3_000,
    skill: ['happiness', 'smarts'],
    multiple: 3,
    bigMargin: 0.1,
    volatility: 0.2,
  },
  bar: {
    name: 'Bar & Nightclub',
    blurb: 'Great money on a hot night. Fights, fines and fickle crowds.',
    category: 'main_street',
    kind: 'steady',
    sector: 'food',
    startup: 200_000,
    revenue: 650_000,
    cogs: 0.28,
    staff: 9,
    wage: 30_000,
    rent: 60_000,
    expand: 190_000,
    maxLocations: 300,
    skill: ['looks', 'happiness'],
    multiple: 3,
    bigMargin: 0.12,
    volatility: 0.22,
  },
  retail_store: {
    name: 'Retail Store',
    blurb: 'Sell goods from a storefront.',
    category: 'main_street',
    kind: 'steady',
    sector: 'retail',
    startup: 160_000,
    revenue: 620_000,
    cogs: 0.55,
    staff: 5,
    wage: 30_000,
    rent: 48_000,
    expand: 150_000,
    maxLocations: 10_000,
    skill: ['looks', 'smarts'],
    multiple: 3,
    bigMargin: 0.07,
    volatility: 0.15,
  },
  salon: {
    name: 'Salon & Spa',
    blurb: 'Loyal regulars, modest profits.',
    category: 'main_street',
    kind: 'steady',
    sector: 'retail',
    startup: 85_000,
    revenue: 270_000,
    cogs: 0.1,
    staff: 4,
    wage: 34_000,
    rent: 40_000,
    expand: 80_000,
    maxLocations: 5_000,
    skill: ['looks', 'happiness'],
    multiple: 3,
    bigMargin: 0.12,
    volatility: 0.1,
  },
  gym: {
    name: 'Gym',
    blurb: 'Memberships bring steady income once you have a following.',
    category: 'main_street',
    kind: 'steady',
    sector: 'retail',
    startup: 220_000,
    revenue: 440_000,
    cogs: 0.05,
    staff: 6,
    wage: 34_000,
    rent: 90_000,
    expand: 200_000,
    maxLocations: 3_000,
    skill: ['health', 'looks'],
    multiple: 3.5,
    bigMargin: 0.22,
    volatility: 0.12,
  },
  franchise: {
    name: 'Big Burger Franchise',
    blurb: 'A proven brand from day one. You pay the chain 6% of every sale.',
    category: 'main_street',
    kind: 'steady',
    sector: 'food',
    startup: 450_000,
    revenue: 1_100_000,
    cogs: 0.33,
    royalty: 0.06,
    staff: 14,
    wage: 29_000,
    rent: 70_000,
    expand: 400_000,
    maxLocations: 3_000,
    skill: ['happiness', 'smarts'],
    multiple: 4,
    bigMargin: 0.12,
    volatility: 0.08,
    perk: 'Starts with a famous name: reputation 65 instead of 40.',
  },
  construction: {
    name: 'Construction Company',
    blurb: 'Contracts for builders, and your own developments cost 15% less.',
    category: 'industry',
    kind: 'steady',
    sector: 'industrial',
    startup: 150_000,
    revenue: 1_200_000,
    cogs: 0.58,
    staff: 8,
    wage: 48_000,
    rent: 24_000,
    expand: 200_000,
    maxLocations: 15_000,
    skill: ['health', 'smarts'],
    multiple: 3.5,
    bigMargin: 0.06,
    volatility: 0.25,
    cyclical: 1.5,
    perk: 'Your land developments cost 15% less to build.',
  },
  real_estate_firm: {
    name: 'Real Estate Brokerage',
    blurb: 'Agents earn commissions, and you pay half the usual fee when you sell property.',
    category: 'professional',
    kind: 'steady',
    sector: 'finance',
    startup: 45_000,
    revenue: 380_000,
    cogs: 0.1,
    staff: 4,
    wage: 52_000,
    rent: 36_000,
    expand: 60_000,
    maxLocations: 10_000,
    skill: ['looks', 'happiness'],
    multiple: 3,
    bigMargin: 0.08,
    volatility: 0.25,
    cyclical: 1.5,
    perk: 'You pay a 3% fee instead of 6% when you sell property.',
  },
  farm: {
    name: 'Farm',
    blurb: 'Land, tractors and the weather. Some years are a bumper crop, some are a drought.',
    category: 'industry',
    kind: 'farm',
    sector: 'food',
    startup: 600_000,
    revenue: 520_000,
    cogs: 0.4,
    staff: 4,
    wage: 38_000,
    rent: 10_000,
    expand: 500_000,
    maxLocations: 600,
    skill: ['health'],
    multiple: 4,
    bigMargin: 0.15,
    volatility: 0.12,
    cyclical: 0.3,
  },
  trucking: {
    name: 'Trucking Company',
    blurb: 'Haul freight across the country. Fuel prices and the economy decide your year.',
    category: 'industry',
    kind: 'steady',
    sector: 'industrial',
    startup: 350_000,
    revenue: 1_400_000,
    cogs: 0.5,
    staff: 10,
    wage: 52_000,
    rent: 30_000,
    expand: 300_000,
    maxLocations: 10_000,
    skill: ['health', 'smarts'],
    multiple: 3.5,
    bigMargin: 0.09,
    volatility: 0.15,
    cyclical: 1.6,
  },
  car_dealership: {
    name: 'Car Dealership',
    blurb: 'Millions in sales on thin margins. Recessions empty the lot.',
    category: 'industry',
    kind: 'steady',
    sector: 'retail',
    startup: 1_500_000,
    revenue: 8_000_000,
    cogs: 0.83,
    staff: 18,
    wage: 45_000,
    rent: 150_000,
    expand: 1_300_000,
    maxLocations: 350,
    skill: ['looks', 'smarts'],
    multiple: 4,
    bigMargin: 0.05,
    volatility: 0.12,
    cyclical: 2,
  },
  auto_shop: {
    name: 'Tuning & Restoration Shop',
    blurb: 'Tunes, engine swaps, restorations and big customer builds. Your own cars get done at cost.',
    category: 'industry',
    kind: 'steady',
    sector: 'auto',
    startup: 250_000,
    revenue: 1_300_000,
    cogs: 0.42,
    staff: 7,
    wage: 60_000,
    rent: 70_000,
    expand: 220_000,
    maxLocations: 60,
    skill: ['smarts', 'health'],
    multiple: 3.5,
    bigMargin: 0.12,
    volatility: 0.14,
    cyclical: 1.3,
    perk: 'Does your own car work: parts 15% off and labor at cost',
  },
  hotel: {
    name: 'Hotel',
    blurb: 'Rooms, a restaurant and a pool. Lives on tourism and reviews.',
    category: 'industry',
    kind: 'steady',
    sector: 'retail',
    startup: 4_000_000,
    revenue: 3_200_000,
    cogs: 0.2,
    staff: 45,
    wage: 34_000,
    rent: 200_000,
    expand: 3_500_000,
    maxLocations: 1_500,
    skill: ['looks', 'happiness'],
    multiple: 5,
    bigMargin: 0.22,
    volatility: 0.15,
    cyclical: 1.4,
  },
  factory: {
    name: 'Factory',
    blurb: 'Make things at scale. Big payroll, big machines, steady contracts.',
    category: 'industry',
    kind: 'steady',
    sector: 'industrial',
    startup: 2_500_000,
    revenue: 6_000_000,
    cogs: 0.6,
    staff: 40,
    wage: 44_000,
    rent: 150_000,
    expand: 2_000_000,
    maxLocations: 1_500,
    skill: ['smarts', 'health'],
    multiple: 5,
    bigMargin: 0.13,
    volatility: 0.12,
    cyclical: 1.4,
  },
  tech_startup: {
    name: 'Tech Startup',
    blurb: 'Loses money for years, then maybe becomes huge.',
    category: 'big',
    kind: 'growth',
    sector: 'tech',
    startup: 200_000,
    revenue: 300_000,
    cogs: 0.15,
    staff: 3,
    wage: 85_000,
    rent: 40_000,
    expand: 0,
    maxLocations: 1,
    skill: ['smarts'],
    multiple: 6,
    bigMargin: 0.3,
    volatility: 0.35,
  },
  film_studio: {
    name: 'Film Studio',
    blurb: 'Most films lose money. One blockbuster pays for ten flops.',
    category: 'big',
    kind: 'hits',
    sector: 'media',
    startup: 3_000_000,
    revenue: 4_000_000,
    cogs: 0.45,
    staff: 25,
    wage: 70_000,
    rent: 150_000,
    expand: 3_000_000,
    maxLocations: 300,
    skill: ['looks', 'smarts'],
    multiple: 5,
    bigMargin: 0.12,
    volatility: 0.3,
  },
  record_label: {
    name: 'Record Label',
    blurb: 'Sign artists and hope one of them blows up.',
    category: 'main_street',
    kind: 'hits',
    sector: 'media',
    startup: 500_000,
    revenue: 900_000,
    cogs: 0.35,
    staff: 8,
    wage: 55_000,
    rent: 60_000,
    expand: 450_000,
    maxLocations: 3_000,
    skill: ['looks', 'happiness'],
    multiple: 4,
    bigMargin: 0.18,
    volatility: 0.3,
  },
  law_firm: {
    name: 'Law Firm',
    blurb: 'Bill by the hour. Your name goes on the door.',
    category: 'professional',
    kind: 'steady',
    sector: 'finance',
    startup: 150_000,
    revenue: 900_000,
    cogs: 0.05,
    staff: 6,
    wage: 95_000,
    rent: 80_000,
    expand: 140_000,
    maxLocations: 5_000,
    skill: ['smarts'],
    multiple: 2.5,
    bigMargin: 0.35,
    volatility: 0.12,
    requires: { degree: 'law', note: 'Needs a law degree' },
    perk: 'Lawsuits against your other businesses are cheaper to fight.',
  },
  accounting_firm: {
    name: 'Accounting Firm',
    blurb: 'Taxes, audits and bookkeeping. Bring in partners to take on more clients, all the way to Big Four size.',
    category: 'professional',
    kind: 'steady',
    sector: 'finance',
    startup: 80_000,
    revenue: 520_000,
    cogs: 0.05,
    staff: 5,
    wage: 65_000,
    rent: 45_000,
    expand: 75_000,
    maxLocations: 800,
    skill: ['smarts'],
    multiple: 2.5,
    volatility: 0.08,
    requires: { anyOf: ['business', 'mba'], note: 'Needs a business major or an MBA' },
    perk: 'Your other businesses cost 3% less to run.',
  },
  medical_clinic: {
    name: 'Medical Clinic',
    blurb: 'Patients, insurance paperwork and good, steady money.',
    category: 'professional',
    kind: 'steady',
    sector: 'health',
    startup: 600_000,
    revenue: 1_600_000,
    cogs: 0.15,
    staff: 12,
    wage: 70_000,
    rent: 90_000,
    expand: 550_000,
    maxLocations: 5_000,
    skill: ['smarts', 'health'],
    multiple: 3.5,
    bigMargin: 0.15,
    volatility: 0.08,
    cyclical: 0.3,
    requires: { degree: 'medicine', note: 'Needs a medical degree' },
  },
  hedge_fund: {
    name: 'Hedge Fund',
    blurb: "Invest other people's money for 2% a year and 20% of the gains.",
    category: 'big',
    kind: 'fund',
    sector: 'finance',
    startup: 2_000_000,
    revenue: 0,
    cogs: 0,
    staff: 4,
    wage: 150_000,
    rent: 120_000,
    expand: 0,
    maxLocations: 1,
    skill: ['smarts'],
    multiple: 8,
    volatility: 0,
    requires: { anyOf: ['business', 'mba', 'computer_science'], note: 'Needs a business, MBA or computer science degree' },
  },
  media_company: {
    name: 'Media Company',
    blurb: 'Own newspapers, TV networks, radio, magazines, streaming and podcasts under one company.',
    category: 'big',
    kind: 'media',
    sector: 'media',
    startup: 5_000_000,
    revenue: 0,
    cogs: 0,
    staff: 5,
    wage: 90_000,
    rent: 120_000,
    expand: 0,
    maxLocations: 1,
    skill: ['smarts'],
    multiple: 9,
    volatility: 0,
  },
  private_equity: {
    name: 'Private Equity Firm',
    blurb: 'Raise funds, buy companies with borrowed money, sell them for more. Earn 2% a year and 20% of the profits.',
    category: 'big',
    kind: 'pe',
    sector: 'finance',
    startup: 5_000_000,
    revenue: 0,
    cogs: 0,
    staff: 3,
    wage: 300_000,
    rent: 150_000,
    expand: 0,
    maxLocations: 1,
    skill: ['smarts'],
    multiple: 10,
    volatility: 0,
    requires: { anyOf: ['business', 'mba'], note: 'Needs a business major or an MBA' },
  },
  bank: {
    name: 'Bank',
    blurb: 'Take deposits, make loans, earn the spread. Crashes bring bad loans.',
    category: 'big',
    kind: 'bank',
    sector: 'finance',
    startup: 20_000_000,
    revenue: 6_000_000,
    cogs: 0.35,
    staff: 30,
    wage: 60_000,
    rent: 200_000,
    expand: 25_000_000,
    maxLocations: 400,
    skill: ['smarts'],
    multiple: 10,
    bigMargin: 0.35,
    volatility: 0.05,
    requires: { minAge: 25, note: 'Needs a banking charter: you must be 25 or older' },
  },
  airline: {
    name: 'Airline',
    blurb: 'Glamorous, hugely expensive, and brutal when fuel spikes or the economy dips.',
    category: 'big',
    kind: 'steady',
    sector: 'industrial',
    startup: 60_000_000,
    revenue: 60_000_000,
    cogs: 0.55,
    staff: 250,
    wage: 70_000,
    rent: 3_000_000,
    expand: 45_000_000,
    maxLocations: 600,
    skill: ['smarts', 'health'],
    multiple: 6,
    bigMargin: 0.09,
    volatility: 0.15,
    cyclical: 2.5,
  },
  pharma: {
    name: 'Drug Company',
    blurb: 'Burns millions on research. An approved drug can be worth billions.',
    category: 'big',
    kind: 'rnd',
    sector: 'health',
    startup: 15_000_000,
    revenue: 3_000_000,
    cogs: 0.2,
    staff: 40,
    wage: 110_000,
    rent: 600_000,
    expand: 0,
    maxLocations: 1,
    skill: ['smarts'],
    multiple: 6,
    bigMargin: 0.28,
    volatility: 0.1,
    requires: { anyOf: ['biology', 'medicine'], note: 'Needs a biology or medical degree' },
  },
  insurance: {
    name: 'Insurance Company',
    blurb: 'Collect premiums now, pay claims later, and invest the float in between. One hurricane can wipe out a year.',
    category: 'big',
    kind: 'steady',
    sector: 'finance',
    startup: 25_000_000,
    revenue: 40_000_000,
    cogs: 0.64,
    staff: 110,
    wage: 85_000,
    rent: 1_200_000,
    expand: 15_000_000,
    maxLocations: 300,
    skill: ['smarts'],
    multiple: 10,
    bigMargin: 0.1,
    volatility: 0.06,
    cyclical: 0.5,
    requires: { anyOf: ['business', 'mba'], minAge: 25, note: 'Needs a business major or an MBA, and regulators want you 25+' },
  },
  logistics: {
    name: 'Shipping & Logistics',
    blurb: 'Warehouses, hubs and delivery routes. E-commerce keeps it growing; recessions hit volumes fast.',
    category: 'big',
    kind: 'steady',
    sector: 'transport',
    startup: 8_000_000,
    revenue: 25_000_000,
    cogs: 0.5,
    staff: 140,
    wage: 52_000,
    rent: 2_000_000,
    expand: 10_000_000,
    maxLocations: 800,
    skill: ['smarts', 'health'],
    multiple: 9,
    bigMargin: 0.08,
    volatility: 0.08,
    cyclical: 1.6,
  },
  oil_gas: {
    name: 'Oil & Gas Producer',
    blurb: 'Drill wells and sell what comes out at whatever oil is worth this year. Booms make fortunes; busts break companies.',
    category: 'big',
    kind: 'steady',
    sector: 'energy',
    startup: 50_000_000,
    revenue: 40_000_000,
    cogs: 0.45,
    staff: 55,
    wage: 115_000,
    rent: 800_000,
    expand: 35_000_000,
    maxLocations: 400,
    skill: ['smarts', 'health'],
    multiple: 6,
    bigMargin: 0.25,
    volatility: 0.1,
    cyclical: 1.2,
    requires: { anyOf: ['engineering', 'business', 'mba'], note: 'Needs an engineering or business degree, or an MBA' },
  },
  game_studio: {
    name: 'Video Game Studio',
    blurb: 'Years of work on each game, a 30% cut to the platforms, and a few hits that sell for a decade.',
    category: 'big',
    kind: 'hits',
    sector: 'tech',
    startup: 4_000_000,
    revenue: 16_000_000,
    cogs: 0.08,
    staff: 35,
    wage: 115_000,
    rent: 500_000,
    expand: 5_000_000,
    maxLocations: 80,
    skill: ['smarts'],
    multiple: 6,
    bigMargin: 0.2,
    volatility: 0.3,
    royalty: 0.3,
  },
  automaker: {
    name: 'Automaker',
    blurb: 'Huge factories, thin margins, unions and recalls. Get a hit model right and it prints money for years.',
    category: 'big',
    kind: 'steady',
    sector: 'auto',
    startup: 150_000_000,
    revenue: 1_200_000_000,
    cogs: 0.7,
    staff: 2_500,
    wage: 72_000,
    rent: 15_000_000,
    expand: 900_000_000,
    maxLocations: 60,
    skill: ['smarts', 'health'],
    multiple: 7,
    bigMargin: 0.07,
    volatility: 0.1,
    cyclical: 1.8,
    requires: { anyOf: ['engineering', 'business', 'mba'], minAge: 25, note: 'Needs an engineering or business degree or an MBA, and you must be 25+' },
  },
  telecom: {
    name: 'Telecom Carrier',
    blurb: 'Build towers and fiber, then sell phone and internet plans every month. Slow, steady and very expensive to build.',
    category: 'big',
    kind: 'steady',
    sector: 'telecom',
    startup: 100_000_000,
    revenue: 300_000_000,
    cogs: 0.5,
    staff: 550,
    wage: 75_000,
    rent: 8_000_000,
    expand: 250_000_000,
    maxLocations: 80,
    skill: ['smarts'],
    multiple: 8,
    bigMargin: 0.2,
    volatility: 0.04,
    cyclical: 0.3,
    requires: { minAge: 25, note: 'Needs spectrum licenses: you must be 25 or older' },
  },
  brewery: {
    name: 'Brewery',
    blurb: 'Brew beer, can it and fight for shelf space. Craft beer wins on taste and price; the giants win on scale.',
    category: 'industry',
    kind: 'steady',
    sector: 'food',
    startup: 2_000_000,
    revenue: 6_000_000,
    cogs: 0.5,
    staff: 30,
    wage: 50_000,
    rent: 300_000,
    expand: 4_000_000,
    maxLocations: 200,
    skill: ['happiness', 'smarts'],
    multiple: 8,
    bigMargin: 0.18,
    volatility: 0.08,
    cyclical: 0.4,
    requires: { minAge: 21, note: 'You must be 21 to get a brewer’s license' },
  },
  defense: {
    name: 'Defense Contractor',
    blurb: 'Build weapons, vehicles and electronics for governments. Long contracts, big backlogs, and every sale needs Washington’s approval.',
    category: 'big',
    kind: 'steady',
    sector: 'aerospace',
    startup: 75_000_000,
    revenue: 400_000_000,
    cogs: 0.54,
    staff: 1_200,
    wage: 95_000,
    rent: 6_000_000,
    expand: 300_000_000,
    maxLocations: 60,
    skill: ['smarts'],
    multiple: 12,
    bigMargin: 0.11,
    volatility: 0.05,
    cyclical: 0.1,
    requires: { anyOf: ['engineering', 'business', 'mba'], minAge: 25, note: 'Needs an engineering or business degree or an MBA, and a security clearance (25+)' },
  },
  cloud: {
    name: 'Cloud Hosting',
    blurb: 'Build data centers and rent out computing power by the hour. Huge up-front costs, then fat margins once the servers fill up.',
    category: 'big',
    kind: 'growth',
    sector: 'tech',
    startup: 5_000_000,
    revenue: 3_000_000,
    cogs: 0.42,
    staff: 7,
    wage: 150_000,
    rent: 250_000,
    expand: 0,
    maxLocations: 1,
    skill: ['smarts'],
    multiple: 9,
    bigMargin: 0.3,
    volatility: 0.08,
    cyclical: 0.4,
    requires: { anyOf: ['computer_science', 'engineering', 'mba'], minAge: 21, note: 'Needs a computer science or engineering degree or an MBA, and you must be 21+' },
  },
  space: {
    name: 'Space Company',
    blurb: 'Build rockets and chase orbit, NASA contracts and Mars. Burns hundreds of millions before it earns a dollar.',
    category: 'big',
    kind: 'rnd',
    sector: 'aerospace',
    startup: 50_000_000,
    revenue: 1_000_000,
    cogs: 0.35,
    staff: 60,
    wage: 140000,
    rent: 400_000,
    expand: 0,
    maxLocations: 1,
    skill: ['smarts'],
    multiple: 10,
    bigMargin: 0.2,
    volatility: 0.15,
    requires: { anyOf: ['engineering', 'mathematics', 'computer_science'], minAge: 21, note: 'Needs an engineering, math or computer science degree, and you must be 21+' },
  },
  fusion: {
    name: 'Fusion Energy',
    blurb: 'Try to bottle a star. If it works, it powers the world; most never get there.',
    category: 'big',
    kind: 'rnd',
    sector: 'energy',
    startup: 30_000_000,
    revenue: 1_000_000,
    cogs: 0.35,
    staff: 35,
    wage: 140000,
    rent: 400_000,
    expand: 0,
    maxLocations: 1,
    skill: ['smarts'],
    multiple: 10,
    bigMargin: 0.2,
    volatility: 0.15,
    requires: { anyOf: ['engineering', 'chemistry', 'mathematics'], minAge: 21, note: 'Needs an engineering, chemistry or math degree, and you must be 21+' },
  },
  ai_lab: {
    name: 'AI Lab',
    blurb: 'Train frontier AI models. Chips cost billions, researchers are paid like athletes.',
    category: 'big',
    kind: 'rnd',
    sector: 'tech',
    startup: 20_000_000,
    revenue: 1_000_000,
    cogs: 0.35,
    staff: 25,
    wage: 250000,
    rent: 400_000,
    expand: 0,
    maxLocations: 1,
    skill: ['smarts'],
    multiple: 10,
    bigMargin: 0.2,
    volatility: 0.15,
    requires: { anyOf: ['computer_science', 'mathematics', 'engineering'], minAge: 21, note: 'Needs a computer science, math or engineering degree, and you must be 21+' },
  },
  quantum: {
    name: 'Quantum Computing',
    blurb: 'Build a quantum computer. Decades of physics, a few customers, and a huge prize at the end.',
    category: 'big',
    kind: 'rnd',
    sector: 'tech',
    startup: 15_000_000,
    revenue: 1_000_000,
    cogs: 0.35,
    staff: 25,
    wage: 160000,
    rent: 400_000,
    expand: 0,
    maxLocations: 1,
    skill: ['smarts'],
    multiple: 10,
    bigMargin: 0.2,
    volatility: 0.15,
    requires: { anyOf: ['computer_science', 'mathematics', 'engineering', 'chemistry'], minAge: 21, note: 'Needs a computer science, math, engineering or chemistry degree, and you must be 21+' },
  },
  biotech: {
    name: 'Biotech Platform',
    blurb: 'A new way to make medicines, like mRNA or gene editing. One technology, many possible drugs.',
    category: 'big',
    kind: 'rnd',
    sector: 'health',
    startup: 20_000_000,
    revenue: 1_000_000,
    cogs: 0.35,
    staff: 30,
    wage: 130000,
    rent: 400_000,
    expand: 0,
    maxLocations: 1,
    skill: ['smarts'],
    multiple: 10,
    bigMargin: 0.2,
    volatility: 0.15,
    requires: { anyOf: ['biology', 'chemistry', 'medicine'], minAge: 21, note: 'Needs a biology, chemistry or medical degree, and you must be 21+' },
  },
  f1_team: {
    name: 'Formula 1 Team',
    blurb: 'Race in Formula 1: prize money, sponsors and a team value that has grown fast, against a budget cap and ten rivals.',
    category: 'big',
    kind: 'race',
    sector: 'leisure',
    startup: ENTRY_FEE + ENTRY_BUILD,
    revenue: 0,
    cogs: 0,
    staff: 0,
    wage: 0,
    rent: 0,
    expand: 0,
    maxLocations: 1,
    skill: ['smarts'],
    multiple: 0,
    volatility: 0,
    buyOnly: 'Buy a team or apply for a new entry in Sports teams › Formula 1',
  },
}

export const STRUCTURES: Record<BusinessStructure, { name: string; fee: number; blurb: string }> = {
  sole: { name: 'Sole proprietor', fee: 0, blurb: 'Free to set up, but if it goes under, its debts become yours.' },
  llc: { name: 'LLC', fee: 1_500, blurb: '$1,500 to form. If it fails, you only lose what you put in.' },
  partnership: { name: 'Partnership', fee: 500, blurb: 'A partner puts in half the money and owns half. You share the debts too.' },
}

const PRICE: Record<PriceTier, { revenue: number; demand: number; reputation: number; label: string }> = {
  budget: { revenue: 0.82, demand: 1.15, reputation: -1, label: 'Budget' },
  standard: { revenue: 1, demand: 1, reputation: 0, label: 'Standard' },
  premium: { revenue: 1.3, demand: 0.82, reputation: 1, label: 'Premium' },
}
const STAFFING: Record<Staffing, { mult: number; reputation: number; label: string }> = {
  lean: { mult: 0.75, reputation: -4, label: 'Lean' },
  normal: { mult: 1, reputation: 0, label: 'Normal' },
  generous: { mult: 1.25, reputation: 3, label: 'Generous' },
}
const MARKETING: Record<Marketing, { share: number; demand: number; reputation: number; label: string }> = {
  none: { share: 0, demand: 1, reputation: -1, label: 'None' },
  some: { share: 0.03, demand: 1.06, reputation: 2, label: 'Some' },
  heavy: { share: 0.08, demand: 1.14, reputation: 4, label: 'Heavy' },
}
export const PRICE_LABELS = Object.fromEntries(Object.entries(PRICE).map(([k, v]) => [k, v.label])) as Record<PriceTier, string>
export const STAFFING_LABELS = Object.fromEntries(Object.entries(STAFFING).map(([k, v]) => [k, v.label])) as Record<Staffing, string>
export const MARKETING_LABELS = Object.fromEntries(Object.entries(MARKETING).map(([k, v]) => [k, v.label])) as Record<Marketing, string>
export const OWNER_PAY = [0, 40_000, 90_000, 200_000, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000, 15_000_000, 20_000_000]
/** What a hired CEO would get to run it: the going rate for your own salary. */
export const fairOwnerPay = (b: Business) => execSalary(b, 70)
/** You can pay yourself up to about twice the going rate; past that even your own accountant won't sign off. */
export const maxOwnerPay = (b: Business) => Math.max(200_000, fairOwnerPay(b) * 2)
export const ownerPayOptions = (b: Business) => OWNER_PAY.filter((v) => v <= maxOwnerPay(b) || v === b.ownerPay)
/** A board puts up with a founder paid well, not one paid far over the going rate. */
export const overpaid = (b: Business) => b.ownerPay > Math.max(200_000, fairOwnerPay(b) * 1.5)

/** No cap on how many companies you own: your time and your executives are the real limit. */
export const MAX_BUSINESSES = Infinity

// ---------- Reputation with investors ----------

/** 0-100: how investors see you. Starts at 50; paying them back raises it, losing their money drops it. */
export const investorRep = (s: GameState) => (typeof s.flags.investor_rep === 'number' ? s.flags.investor_rep : 50)

export function changeInvestorRep(s: GameState, delta: number) {
  s.flags.investor_rep = clamp(investorRep(s) + delta)
}

export const hasBusiness = (s: GameState, type: BusinessType) => s.businesses.some((b) => b.type === type)

// ---------- Numbers ----------

/** Funds, banks and drug companies grow revenue much faster than headcount. */
const staffScale = (b: Business) => {
  const kind = BUSINESSES[b.type].kind
  if (kind === 'fund' || kind === 'bank' || kind === 'rnd') return Math.sqrt(b.scale)
  // Software sells the same code to more customers, so headcount grows slower than sales.
  if (kind === 'growth') return Math.pow(Math.max(0.01, b.scale), 0.88)
  return b.scale
}

/** Businesses that grow by opening locations: shops, restaurants, studios' slates, airline fleets. */
export const isChain = (b: Business) => !isPractice(b) && BUSINESSES[b.type].expand > 0 && BUSINESSES[b.type].kind !== 'bank'
/** Buying power: a big chain pays less for its supplies. */
const bulkBuying = (b: Business) => (isChain(b) && b.locations > 1 ? 1 - 0.035 * Math.log10(b.locations) : 1)
/**
 * Head office and national competition. Past ten locations, a chain needs regional managers, IT and
 * lawyers, and it starts fighting big rivals on price, so margins drift toward what real companies of
 * that kind earn. Running it well still keeps some of the extra.
 */
function overheadCost(b: Business, lines: CostLines): number {
  const target = BUSINESSES[b.type].bigMargin
  if (target === undefined || lines.revenue <= 0) return 0
  const size = isChain(b) || BUSINESSES[b.type].kind === 'bank' ? b.locations * (BUSINESSES[b.type].kind === 'bank' ? b.scale : 1) : b.scale
  if (size <= 10) return 0
  const weight = Math.min(1, Math.log10(size / 10) / 2.5)
  const costs = lines.cogs + lines.wages + lines.rent + lines.marketing + lines.royalties + lines.execPay + lines.ownerPay + (lines.benefits ?? 0) + (lines.rnd ?? 0)
  const excess = lines.revenue - costs - target * lines.revenue
  return excess > 0 ? Math.round(excess * weight * 0.9) : 0
}
/** A big chain without a COO (and, past 500 locations, a CFO) runs loose. */
export const spanPenalty = (b: Business) => (isChain(b) ? (b.locations > 50 && !b.execs.coo ? 0.93 : 1) * (b.locations > 500 && !b.execs.cfo ? 0.93 : 1) : 1)
/** How many locations a chain can open in a year: about 30% growth, the pace of the fastest real chains. */
export const openingsCap = (b: Business) => Math.max(1, Math.min(BUSINESSES[b.type].maxLocations - b.locations, Math.ceil(b.locations * 0.3)))

export const staffCount = (b: Business) =>
  b.hedge
    ? Math.max(1, hedgeStaff(b.hedge))
    : b.type === 'media_company'
      ? mediaStaff(b)
      : Math.max(1, Math.round((isPractice(b) ? practiceStaff(b) * b.scale : BUSINESSES[b.type].staff * b.locations * staffScale(b)) * STAFFING[b.staffing].mult))

/** Average wage, which rises as a partnership firm moves up a tier. */
const wageOf = (b: Business) => (b.hedge ? hedgePayroll(b.hedge) / staffCount(b) : BUSINESSES[b.type].wage * (isPractice(b) ? tierOf(b).wage : 1))
const rentOf = (b: Business) => (isPractice(b) ? officeRent(b, BUSINESSES[b.type].rent) : BUSINESSES[b.type].rent)
/** What it costs to open one more location or office. */
/** A franchisee also pays the brand its fee for every new unit. */
export const expandCost = (b: Business) => (isPractice(b) ? officeCost(b, BUSINESSES[b.type].expand) : BUSINESSES[b.type].expand + (brandOf(b)?.fee ?? 0))

/** Valued on sales rather than profit: young companies that lose money on purpose. */
export const salesValued = (b: Business) => ['growth', 'rnd'].includes(BUSINESSES[b.type].kind)

/** How well the person running it runs it, 0-100 give or take. */
export const runSkill = (s: GameState, b: Business) => skill(s, b)

function skill(s: GameState, b: Business): number {
  if (!b.ceo && b.execs.ceo) return b.execs.ceo.skill
  const keys = BUSINESSES[b.type].skill
  return keys.reduce((sum, k) => sum + s.stats[k], 0) / keys.length - busyPenalty(s)
}

/** Running several companies, holding a job, sitting on boards and holding office all split your attention. A good office and staff help. */
export function busyPenalty(s: GameState): number {
  const running = s.businesses.filter((b) => b.ceo).length
  const load = Math.max(0, running - 2) * 4 + floorLoad(s) + (s.job ? 8 : 0) + s.boardSeats.length * 2 + (s.politics.office ? 20 : 0)
  return Math.max(0, load - (running ? relief(s) : 0))
}

/** Yearly running costs that don't depend on sales. */
export function fixedCosts(b: Business): number {
  return staffCount(b) * wageOf(b) + rentOf(b) * b.locations * Math.sqrt(b.scale) + b.ownerPay + (isPractice(b) ? salariedPay(b) : 0)
}

export function valuation(b: Business): number {
  if (b.listing) return Math.round(b.listing.price * b.listing.shares)
  return privateValue(b)
}

/** What the business is worth on fundamentals, before the stock market's mood. */
export function privateValue(b: Business): number {
  const def = BUSINESSES[b.type]
  // Startups sell on growth, everyone else on profit. Cooked books inflate both.
  const fake = b.lastYear.revenue * b.cooking
  const earnings = b.type === 'media_company' ? 0 : salesValued(b) ? b.lastYear.revenue + fake : Math.max(0, b.lastYear.profit + fake)
  const brand = 0.7 + b.reputation / 170
  // Moonshots sell on the story until sales catch up with it.
  const story = Math.max(0, moonValue(b) - earnings * def.multiple * brand)
  // A media company is worth at least what its outlets would sell for, and more once they earn like a going concern.
  const recent = b.history.slice(-3)
  const mediaPremium = b.type === 'media_company' && recent.length ? Math.max(0, (recent.reduce((x, y) => x + y, 0) / recent.length) * def.multiple * brand - outletsValue(b)) : 0
  return Math.max(
    0,
    Math.round(
      story +
        earnings * def.multiple * brand +
        Math.max(0, b.cash) +
        (b.f1?.value ?? 0) +
        b.locations * def.expand * 0.3 +
        (isPe(b) ? gpStakeValue(b) : 0) +
        coValue(b) +
        outletsValue(b) +
        mediaPremium +
        libraryValue(b) +
        dcValue(b) +
        (b.divValue ?? 0),
    ),
  )
}

// ---------- Actions ----------

export function startProblem(s: GameState, type: BusinessType, structure: BusinessStructure, partnerId?: string, franchise?: boolean): string | null {
  const def = BUSINESSES[type]
  if (franchise && !brandFor(type)) return 'No franchise to buy into for this kind of business'
  const startup = franchise ? franchiseStartup(type) : def.startup
  if (s.character.age < 18) return 'Must be 18+'
  if (inPrison(s)) return "You can't start a business from prison"
  if (def.buyOnly) return def.buyOnly
  const missing = requirementProblem(s, type)
  if (missing) return missing
  if (s.businesses.length >= MAX_BUSINESSES) return `You can run ${MAX_BUSINESSES} businesses at most`
  const myShare = structure === 'partnership' ? startup / 2 : startup
  if (s.money < myShare + STRUCTURES[structure].fee) return `Need ${fmtMoney(myShare + STRUCTURES[structure].fee)}`
  if (structure === 'partnership') {
    const p = s.family.find((r) => r.id === partnerId && r.alive)
    if (!p) return 'Pick a partner'
    if (p.age < 18) return 'Partner must be an adult'
    if (p.closeness < 50) return `${p.firstName} doesn't trust you enough`
  }
  return null
}

/** Degrees and licenses some businesses need. */
export function requirementProblem(s: GameState, type: BusinessType): string | null {
  const req = BUSINESSES[type].requires
  if (!req) return null
  const ed = s.education
  const has = (x: Degree | Major) => ed.degrees.includes(x as Degree) || hasMajor(s, x as Major)
  if (req.degree && !ed.degrees.includes(req.degree)) return req.note ?? 'Missing a degree'
  if (req.anyOf && !req.anyOf.some(has)) return req.note ?? 'Missing a degree'
  if (req.minAge && s.character.age < req.minAge) return req.note ?? `Must be ${req.minAge}+`
  return null
}

export function startBusiness(s: GameState, rng: Rng, type: BusinessType, structure: BusinessStructure, name: string, partnerId?: string, franchise?: boolean): Outcome | null {
  if (startProblem(s, type, structure, partnerId, franchise)) return null
  const def = BUSINESSES[type]
  const brand = franchise ? brandFor(type) : type === 'franchise' ? BRANDS.franchise : undefined
  const startup = franchise ? franchiseStartup(type) : def.startup
  const partner = s.family.find((r) => r.id === partnerId)
  const mine = structure === 'partnership' ? startup / 2 : startup
  const title = name.trim() || (brand ? `${brand.name} #${rng.int(100, 999)}` : `${s.character.lastName} ${def.name}`)
  // Partners may say no even when they like you.
  if (partner && !rng.chance(0.4 + partner.closeness / 200)) {
    return { text: `${partner.firstName} turned down your offer to start ${aOrAn(def.name.toLowerCase())} together.`, tone: 'bad', closenessById: { [partner.id]: -3 } }
  }
  // Starting a rival to a company you sold breaks your non-compete: the buyer sues and wins part of the price back.
  const nc = nonCompeteFor(s, type)
  const back = nc ? clawback(nc) : 0
  return {
    text:
      `You founded ${title}, ${franchise && brand ? `a ${brand.name} franchise` : aOrAn(def.name.toLowerCase())}${partner ? ` with ${partner.firstName} as your 50/50 partner` : ''}, as ${structure === 'llc' ? 'an LLC' : structure === 'sole' ? 'a sole proprietor' : 'a partnership'}.` +
      (nc ? ` The buyer of ${nc.name} sued you for breaking your non-compete and won: you paid back ${fmtMoney(back)}.` : ''),
    tone: nc ? 'bad' : 'good',
    stats: { happiness: nc ? 0 : 8 },
    money: -(mine + STRUCTURES[structure].fee + back),
    closenessById: partner ? { [partner.id]: 5 } : undefined,
    apply: (st) => {
      if (nc) st.nonCompetes = (st.nonCompetes ?? []).filter((x) => x.name !== nc.name)
      const b: Business = {
        id: newId(st, 'biz'),
        name: title,
        type,
        structure,
        founded: st.character.age,
        ownership: partner ? 0.5 : 1,
        shareholders: partner ? [{ name: `${partner.firstName} ${partner.lastName}`, kind: 'partner', personId: partner.id, share: 0.5, invested: startup / 2 }] : [],
        // Half the startup money goes into fitting out the place; half stays as working cash.
        cash: startup,
        invested: mine,
        locations: 1,
        scale: 1,
        reputation: brand ? brand.rep : 40,
        price: 'standard',
        staffing: 'normal',
        marketing: 'some',
        ownerPay: 0,
        lastYear: { revenue: 0, costs: 0, profit: 0 },
        value: 0,
        ceo: true,
        execs: {},
        history: [],
        equipment: 0,
        paidIn: startup,
        period: { ...openPeriod(0), contributions: startup },
        books: [],
        cooking: 0,
        fakeProfit: 0,
        skimmed: 0,
        franchiseOf: type === 'franchise' ? 'BRGR' : undefined,
        shop: franchise ? { regulars: 40, brand: type, lease: 5, rentHike: 1 } : undefined,
      }
      capitalSpend(b, Math.round(startup * 0.5))
      b.value = Math.round(startup * 0.6)
      if (type === 'hedge_fund') {
        // A seed investor and friends back a new fund with about $50M.
        b.scale = 2.5
        hedgeOf(st, b)
      }
      st.businesses.push(b)
    },
  }
}

const biz = (s: GameState, id: string) => s.businesses.find((b) => b.id === id)

export interface BusinessSettings {
  price?: PriceTier
  staffing?: Staffing
  marketing?: Marketing
  ownerPay?: number
  cooking?: number
}

export function changeSettings(s: GameState, id: string, set: BusinessSettings): Outcome | null {
  const b = biz(s, id)
  if (!b || !b.ceo || inPrison(s)) return null
  // The board sets a hired CEO's pay.
  if (b.hired && set.ownerPay !== undefined && set.ownerPay !== b.ownerPay) return null
  if (set.ownerPay !== undefined && set.ownerPay !== b.ownerPay && (set.ownerPay < 0 || set.ownerPay > maxOwnerPay(b))) return null
  // You're paid by the parent, not its divisions.
  if (b.parentId && set.ownerPay) return null
  // The brand sets a franchisee's prices and runs its ads.
  if (isFranchisee(b) && ((set.price && set.price !== b.price) || (set.marketing && set.marketing !== b.marketing))) return null
  return {
    text: '',
    apply: (st) => Object.assign(biz(st, id)!, set),
  }
}

export function investIn(s: GameState, id: string, amount: number): Outcome | null {
  const b = biz(s, id)
  if (!b || amount <= 0 || s.money < amount) return null
  return {
    text: `You put ${fmtMoney(amount)} of your own money into ${b.name}.`,
    tone: 'neutral',
    money: -amount,
    apply: (st) => {
      const x = biz(st, id)!
      contribute(x, amount)
      x.invested += amount
    },
  }
}

/** Cash the business keeps for a rainy day: a quarter of a year's costs. */
export const reserve = (b: Business) => Math.max(Math.round((fixedCosts(b) + b.lastYear.revenue * BUSINESSES[b.type].cogs) / 4), b.type === 'bank' ? bankCapitalNeed(b) : 0)

export function takeProfits(s: GameState, id: string): Outcome | null {
  const b = biz(s, id)
  if (!b) return null
  const pot = b.cash - reserve(b)
  if (pot < 1000) return null
  const mine = Math.round(pot * b.ownership)
  return {
    text: `${b.name} paid out ${fmtMoney(pot)} in profits. Your share was ${fmtMoney(mine)}.`,
    tone: 'good',
    stats: { happiness: 3 },
    money: mine,
    apply: (st) => distribute(biz(st, id)!, pot),
  }
}

export function expand(s: GameState, id: string, count = 1, region?: string): Outcome | null {
  const b = biz(s, id)
  if (!b || !b.ceo) return null
  const def = BUSINESSES[b.type]
  if (b.locations >= def.maxLocations || !def.expand) return null
  const n = isPractice(b) ? 1 : Math.max(1, Math.min(Math.floor(count), openingsCap(b)))
  const cost = expandCost(b) * n
  if (cashFor(s, b) < cost) return null
  // Regulators won't let a bank grow without the capital to back new loans.
  if (b.type === 'bank' && b.cash - cost < bankCapitalNeed(b)) return null
  return {
    text: isPractice(b)
      ? `${b.name} opened office #${b.locations + 1}.`
      : n === 1
        ? `${b.name} opened location #${b.locations + 1}.`
        : `${b.name} opened ${n.toLocaleString('en-US')} new locations for ${fmtMoney(cost)}, for ${(b.locations + n).toLocaleString('en-US')} in all.`,
    tone: 'good',
    stats: { happiness: 4 },
    apply: (st) => {
      const x = biz(st, id)!
      capitalSpend(x, cost)
      buildOut(st, x, cost, n)
      x.locations += n
      noteOpened(x, n)
      if (region) openIn(x, region, n)
      syncRegions(st, x)
    },
  }
}

/** Fitting out new locations is construction work: your builder gets most of it, whoever runs the company. */
function buildOut(s: GameState, b: Business, cost: number, n: number) {
  if (b.type === 'construction' || isPractice(b)) return
  bookJob(s, 'construction', cost * 0.6, `${n === 1 ? 'A new location' : `${n.toLocaleString('en-US')} new locations`} for ${b.name}`, 1, b.id)
}

/** A hired CEO keeps opening locations while the company grows, as long as the cash is there. */
function autoExpand(s: GameState, b: Business) {
  const ceo = b.execs.ceo
  if (b.ceo || !ceo || !isChain(b) || b.ops?.focus === 'profit' || b.locations >= BUSINESSES[b.type].maxLocations) return
  const cost = expandCost(b)
  const room = Math.floor((b.cash - reserve(b) * 2) / cost)
  const n = Math.min(room, Math.floor(openingsCap(b) * (0.2 + ceo.skill / 250)))
  if (n < 1) return
  capitalSpend(b, cost * n)
  buildOut(s, b, cost * n, n)
  b.locations += n
  noteOpened(b, n)
  addLog(s, `${ceo.name}, your CEO at ${b.name}, opened ${n === 1 ? 'a new location' : `${n.toLocaleString('en-US')} new locations`}.`, 'good')
}

export function pitchInvestors(s: GameState, rng: Rng, id: string): Outcome | null {
  const b = biz(s, id)
  if (!b || b.ownership < 0.3) return null
  const rep = investorRep(s)
  const odds = Math.min(0.9, (b.reputation + rep) / 200 + (b.type === 'tech_startup' ? 0.15 : 0) + prestige(s) * 0.015)
  if (!rng.chance(odds)) return { text: `You pitched ${b.name} to investors. Nobody bit.`, tone: 'bad', stats: { happiness: -3 } }
  const value = Math.max(valuation(b), BUSINESSES[b.type].startup)
  const stake = 0.2
  const cash = Math.round((value * stake) / 1000) * 1000
  return {
    text: `An investor put ${fmtMoney(cash)} into ${b.name} for a ${stake * 100}% stake.`,
    tone: 'good',
    stats: { happiness: 5 },
    apply: (st) => {
      const x = biz(st, id)!
      // Everyone is diluted equally to make room for the new investor.
      x.ownership *= 1 - stake
      for (const h of x.shareholders) h.share *= 1 - stake
      x.shareholders.push({ name: rng.pick(['Ridgeway Capital', 'Northstar Ventures', 'Blue Harbor Partners', 'Atlas Angels', 'Summit Growth Fund']), kind: 'investor', share: stake, invested: cash })
      contribute(x, cash)
    },
  }
}

function payout(b: Business): number {
  return Math.max(0, Math.round(valuation(b) * (b.listing ? 1.25 : 1)))
}

/** A quick sale to the first buyer who'll close fast, at a discount (quick = 0.8). The real process lives in sale.ts. */
export function sellBusiness(s: GameState, id: string, quick = 1): Outcome | null {
  const b = biz(s, id)
  // Selling the whole company takes control; a public company sells at a takeover premium.
  if (!b || b.parentId || b.sale || (b.listing && b.ownership < 0.5)) return null
  const price = Math.round(payout(b) * quick)
  const mine = Math.round(price * b.ownership)
  const gain = mine - b.invested
  return {
    text: `You sold ${b.name} for ${fmtMoney(price)}${quick < 1 ? ', a quick-sale discount to the first buyer who could close fast' : ''}. Your ${Math.round(b.ownership * 100)}% came to ${fmtMoney(mine)}${gain >= 0 ? `, ${fmtMoney(gain)} more than you put in` : ''}.`,
    tone: gain >= 0 ? 'good' : 'neutral',
    stats: { happiness: gain > 0 ? 10 : 0 },
    money: mine,
    capitalGain: gain,
    apply: (st) => {
      const hadInvestors = b.shareholders.some((h) => h.kind === 'investor')
      if (hadInvestors) changeInvestorRep(st, b.shareholders.every((h) => price * h.share >= h.invested) ? 12 : -8)
      const sold = st.businesses.find((x) => x.id === id)
      if (sold) releaseOwn(st, sold)
      // Its divisions go to the buyer with it.
      st.businesses = st.businesses.filter((x) => x.id !== id && x.parentId !== id)
      delistCompany(st, id)
    },
  }
}

/** Shuts the business down. Leftover cash is split; leftover debt follows the structure's rules. */
export function closeBusiness(s: GameState, id: string): Outcome | null {
  const b = biz(s, id)
  if (!b) return null
  return {
    text: `You closed ${b.name}.`,
    tone: 'neutral',
    stats: { happiness: -4 },
    apply: (st) => wind(st, biz(st, id)!),
  }
}

/** Settles a business that is closing or failed, and removes it. */
function wind(s: GameState, b: Business) {
  // Drop any popup this year about the business that's going away.
  if (s.flags.ops_biz === b.id) s.scheduled = s.scheduled.filter((x) => !(x.atAge === s.character.age && OPS_EVENTS.some((e) => e.id === x.eventId)))
  const parent = b.parentId ? biz(s, b.parentId) : undefined
  if (parent) {
    // A closed division's cash, or its debts, go back to its parent.
    parent.cash += b.cash
  } else if (b.cash >= 0) {
    s.money += Math.round(b.cash * b.ownership)
  } else if (b.structure !== 'llc') {
    // No LLC shield: the owners cover the debts.
    const owed = Math.round(-b.cash * (b.structure === 'partnership' ? Math.max(b.ownership, 0.5) : 1))
    s.money -= owed
    addLog(s, `You were personally on the hook for ${fmtMoney(owed)} of ${b.name}'s debts.`, 'bad')
  }
  if (b.shareholders.some((h) => h.kind === 'investor') || b.listing) changeInvestorRep(s, -20)
  // Divisions of a company that closes carry on as companies of their own.
  for (const d of s.businesses.filter((x) => x.parentId === b.id)) {
    delete d.parentId
    delete d.fit
    addLog(s, `${d.name} carries on as a company of its own.`, 'neutral')
  }
  releaseOwn(s, b)
  s.businesses = s.businesses.filter((x) => x.id !== b.id)
  delistCompany(s, b.id)
}

export function buyOut(s: GameState, id: string, holderIndex: number): Outcome | null {
  const b = biz(s, id)
  const h = b?.shareholders[holderIndex]
  if (!b || !h) return null
  const price = Math.max(h.invested, Math.round(payout(b) * h.share * 1.1))
  if (s.money < price) return null
  return {
    text: `You bought out ${h.name}'s ${Math.round(h.share * 100)}% of ${b.name} for ${fmtMoney(price)}.`,
    tone: 'good',
    money: -price,
    apply: (st) => {
      const x = biz(st, id)!
      x.ownership += h.share
      x.shareholders.splice(holderIndex, 1)
      if (h.kind === 'investor') changeInvestorRep(st, price >= h.invested ? 8 : 0)
      if (x.structure === 'partnership' && !x.shareholders.some((y) => y.kind === 'partner')) x.structure = 'sole'
    },
  }
}

export const buyOutPrice = (b: Business, i: number) => Math.max(b.shareholders[i].invested, Math.round(payout(b) * b.shareholders[i].share * 1.1))

// ---------- Yearly ----------

/** Runs every business for a year. Owner pay is returned as income for the player; `paid` gets each company's salary and payouts. */
export function businessTick(s: GameState, rng: Rng, paid?: { salary: Record<string, number>; payouts: Record<string, number> }): number {
  let ownerIncome = 0
  // Owning an accounting firm trims the running costs of your other companies.
  vendorMarketTick(s)
  const accountants = (b: Business) => (controls(s, 'accounting_firm', b.id) ? 0.97 : 1) * bookkeeping(s) * (1 - regulationCut(s))
  for (const b of [...s.businesses]) {
    const def = BUSINESSES[b.type]
    const sk = skill(s, b)
    const price = PRICE[b.price]
    const mk = MARKETING[b.marketing]
    const staff = STAFFING[b.staffing]
    const ex = execEffects(b)

    const race = def.kind === 'race' && b.f1 ? f1Year(s, b, rng) : null
    if (!race) {
      growScale(s, b, rng, sk, ex.growth)
      forcedGrowth(b)
      syncRegions(s, b)
      sitesTick(s, b)
      coTick(s, b, rng)
    }
    const where = regionFactors(s, b)
    let revenue: number
    let fund: ReturnType<typeof hedgeYear> | null = null
    let media: ReturnType<typeof mediaYear> | null = null
    if (race) {
      revenue = race.revenue
    } else if (def.kind === 'media') {
      media = mediaYear(s, b, rng, leverOf(b))
      revenue = media.revenue
    } else if (def.kind === 'fund') {
      fund = hedgeYear(s, b, rng, sk)
      revenue = fund.revenue
    } else if (def.kind === 'pe') {
      revenue = peYear(s, b, rng, sk)
    } else if (isPractice(b)) {
      const swing = 1 + (rng.next() - 0.5) * 2 * def.volatility
      revenue = practiceRevenue(s, b, rng, {
        rep: b.reputation,
        skill: sk,
        priceRevenue: price.revenue,
        demand: price.demand * mk.demand,
        economy: 1 + demandSwing(s) * (def.cyclical ?? 0.4),
        swing,
        exRevenue: ex.revenue,
      })
    } else {
      const brand = 0.55 + (b.reputation / 100) * 0.7
      const economy = 1 + demandSwing(s) * (def.cyclical ?? 1)
      // A big slate of films or albums averages out: one flop doesn't sink three hundred releases.
      const raw = luck(s, b, rng, sk)
      const lucky = def.kind === 'hits' ? 1 + (raw - 1) / Math.sqrt(b.locations) : raw
      const swing = (1 + (rng.next() - 0.5) * 2 * def.volatility) * lucky
      const understaffed = b.staffing === 'lean' ? 0.92 : 1
      revenue = Math.round(def.revenue * b.locations * b.scale * brand * price.revenue * price.demand * mk.demand * economy * swing * understaffed * ex.revenue * where.revenue)
    }
    // A fund's fees are set by its returns and assets, not by footfall.
    const lift =
      opsRevenue(b, rng) *
      (def.kind === 'fund' || def.kind === 'pe' ? 1 : contactBoost(s, b)) *
      spanPenalty(b) *
      hqRevenue(s, b) *
      regionalLift(b) *
      officeLift(s, b) *
      divisionLift(s, b) *
      sponsorLift(s, b) *
      f1Lift(s, b) *
      shopLift(b)
    if (race) revenue = race.revenue
    else if (media) revenue = Math.round(revenue * industryRevenue(s, b, rng) * hqRevenue(s, b))
    else if (!fund) revenue = Math.round(revenue * lift * (def.kind === 'pe' ? 1 : industryRevenue(s, b, rng)))
    const cut = ex.costs * accountants(b) * integrationYear(s, b, rng)
    const lines: CostLines = {
      revenue,
      cogs: Math.round(revenue * def.cogs * cut * bulkBuying(b) * dcSaving(b) * supplyCut(s, b.type, b.id)),
      wages: Math.round((staffCount(b) * wageOf(b) * where.wage + (isPractice(b) ? salariedPay(b) : 0)) * cut),
      rent: Math.round(rentOf(b) * b.locations * Math.sqrt(b.scale) * where.rent * cut + hqRent(s, b) + sitesYearly(s, b)),
      marketing: Math.round(revenue * mk.share) + sponsorCost(s, b),
      royalties: Math.round(revenue * (def.royalty ?? 0)),
      execPay: execPayroll(b),
      ownerPay: b.ownerPay,
    }
    // Outlets cost what they cost: about half people, the rest shows, stories, printing and transmission.
    // About 8% of that is buildings: newsrooms, studios and broadcast centers, booked as rent.
    if (media) {
      const studios = Math.round(media.costs * 0.08 * cut)
      lines.rent += studios
      lines.cogs = Math.round(Math.max(0, media.costs * cut - lines.wages - studios))
    }
    if (race) Object.assign(lines, { cogs: race.car, wages: race.people, rent: race.facility, marketing: race.marketing + sponsorCost(s, b), royalties: 0 })
    if (!race) opsCosts(b, lines)
    if (!race) shopCosts(s, b, rng, lines)
    // Your own bank lends to your companies a point cheaper.
    if (lines.interest && b.type !== 'bank' && bankDiscount(s)) {
      lines.interest = Math.round(lines.interest * 0.875)
      bookJob(s, 'bank', lines.interest, `Loans to ${b.name}`, 1, b.id)
    }
    if (!race) supplyJobs(s, b, lines.cogs)
    if (!fund && !race && def.kind !== 'pe') industryCosts(s, b, rng, lines)
    if (!fund && !race) vendorCosts(s, b, rng, lines)
    const compliance = fund || race || def.kind === 'pe' ? 0 : regulationYear(s, b, lines)
    revenue = lines.revenue
    if (fund) {
      // A fund's people: PMs, analysts, traders, risk and operations, plus PM payouts and data.
      // The COO runs the back office leaner; the head of data negotiates the data bill.
      const k = (r: ExecRole) => b.execs[r]?.skill ?? 0
      lines.wages = Math.round(fund.payroll * (1 - k('coo') / 2500)) + fund.payouts
      lines.benefits = Math.round(fund.payroll * 0.12)
      lines.rnd = Math.round(fund.tech * (1 - k('cto') / 400))
    }
    // Founder money in a hedge fund pays its share of rent and the rest; with pass-through, investors pay all of it.
    if (fund) {
      const back = chargeCosts(b, fund, lines.rent + (lines.benefits ?? 0) + lines.marketing + lines.execPay + (lines.interest ?? 0))
      lines.revenue += back
      revenue += back
    }
    // Work from you and your other companies: your builder's jobs, your bank's loans, your farm's food.
    const work = jobsYear(b)
    if (work.revenue) {
      for (const it of b.inHouse?.items ?? []) (b.period.vendors ??= []).push({ line: 'revenue', label: `In-house: ${it.label}`, value: Math.round(it.amount) })
      revenue += work.revenue
      lines.revenue += work.revenue
      lines.cogs += work.cost
    }
    if (isMoon(b.type)) lines.rnd = (lines.rnd ?? 0) + moonBurn(b)
    // AI compute on your own cloud's GPUs comes 8% under market: R&D for labs and product builders, cost of sales otherwise.
    if (b.gpuHosted) {
      const save = Math.round(b.gpuHosted.amount * 0.08)
      if ((lines.rnd ?? 0) >= save) lines.rnd = lines.rnd! - save
      else lines.cogs = Math.max(0, lines.cogs - save)
      delete b.gpuHosted
    }
    lines.overhead = overheadCost(b, lines) + compliance
    const fleetCost = companyFleetYear(s, b, rng)
    if (fleetCost) lines.fleetCost = fleetCost
    const audit = auditYear(s, b)
    if (audit) lines.audit = audit
    const costs =
      lines.cogs +
      lines.wages +
      lines.rent +
      lines.marketing +
      lines.royalties +
      lines.execPay +
      lines.ownerPay +
      (lines.benefits ?? 0) +
      (lines.rnd ?? 0) +
      (lines.interest ?? 0) +
      lines.overhead +
      fleetCost +
      audit
    const profit = revenue - costs
    b.cash += profit
    b.lastYear = { revenue, costs, profit }
    if (b.ownerPay) ownerIncome += b.ownerPay
    if (paid && b.ownerPay) paid.salary[b.name] = (paid.salary[b.name] ?? 0) + b.ownerPay
    const before = ownerIncome
    closeBooks(b, s.character.age, lines)

    // Wine and spirits poured only at your places give guests one more reason to come.
    const only = exclusiveBoost(s, `biz:${b.id}`) / 6
    // A fund's name rests on its returns alone (see hedge.ts).
    if (!fund && !media) b.reputation = clamp(b.reputation + price.reputation + staff.reputation + mk.reputation + (sk - 50) / 20 + ex.reputation + only + sponsorRep(s, b) + rng.int(-4, 4))
    b.history = [...b.history, profit].slice(-6)
    b.value = valuation(b)
    corporateTick(s, b, rng)
    industryTick(s, b, rng)
    vendorTick(s, b)
    autoExpand(s, b)
    hqTick(s, b, rng)
    fraudTick(s, b, rng)
    if (!race) ownerIncome += opsTick(s, b, rng)
    shopTick(s, b, rng)
    // Partnerships pay their partners at year end.
    if (isPractice(b) && s.businesses.includes(b)) ownerIncome += practiceYearEnd(s, b, rng)
    if (paid && ownerIncome !== before) paid.payouts[b.name] = (paid.payouts[b.name] ?? 0) + ownerIncome - before

    if (media && b.cash < 0) sellToCover(s, b)
    // F1 owners cover the losses (or sell): a team doesn't just fold.
    if (race && b.cash < 0 && !b.parentId) {
      const need = Math.round(-b.cash + 20e6) * b.ownership
      if (s.money >= need) {
        s.money -= need
        contribute(b, Math.round(-b.cash + 20e6))
        b.invested += need
        addLog(s, `You put ${fmtMoney(need)} into ${b.name} to cover the season's losses${b.ownership < 1 ? ' (your share; the co-investors put in theirs)' : ''}, as F1 owners do.`, 'neutral')
      } else {
        const price = Math.round((b.f1?.value ?? 0) * 0.8)
        const mine = Math.max(0, Math.round((price + b.cash) * b.ownership))
        s.money += mine
        addLog(s, `You couldn't cover ${b.name}'s losses, so you sold the team in a hurry for ${fmtMoney(price)}. Your share after its debts: ${fmtMoney(mine)}.`, 'bad')
        s.businesses = s.businesses.filter((x) => x.id !== b.id)
      }
      continue
    }
    // A business that burns through its cash folds.
    // Lenders and suppliers give bigger companies a longer leash.
    // A division's losses are covered by its parent (see divisions.ts).
    if (!b.parentId && b.cash < -(def.startup * 0.5 + costs * 0.25)) {
      addLog(s, `${b.name} ran out of money and went under.`, 'bad')
      s.stats.happiness = clamp(s.stats.happiness - 12)
      if (b.structure === 'llc') addLog(s, 'Because it was an LLC, its debts died with it.', 'neutral')
      s.flags.failed_business = ((s.flags.failed_business as number) || 0) + 1
      wind(s, b)
    } else if (b.cash < 0 && !b.parentId) {
      addLog(s, `${b.name} lost ${fmtMoney(-profit)} and is ${fmtMoney(-b.cash)} in the red. Put money in or it may fold.`, 'bad')
    }
  }
  return ownerIncome
}

/** Growth for startups, banks and drug companies. Everyone else grows by opening locations. */
function growScale(s: GameState, b: Business, rng: Rng, sk: number, execGrowth: number) {
  const kind = BUSINESSES[b.type].kind
  if (kind === 'growth') {
    // Startups grow (or shrink) on talent and luck.
    // Big companies swing less: doubling a $10M business is easier than doubling a $10B one.
    const damp = 1 + Math.max(0, Math.log10(b.scale)) / 4
    const growth = (execGrowth + labBoost(b) + modelGrowth(b) + (sk - 60) / 250 + (b.reputation - 50) / 300 + (rng.next() - 0.48) * 0.5) / damp
    b.scale = Math.max(0.5, Math.min(Math.max(200_000, b.scale), b.scale * (1 + growth)))
  } else if (kind === 'bank') {
    // Deposits follow trust.
    b.scale = Math.max(0.5, Math.min(Math.max(60, b.scale), b.scale * (1.02 + (b.reputation - 50) / 800 + (rng.next() - 0.5) * 0.04)))
  } else if (kind === 'rnd') {
    // Drug programs move through trial phases; approved drugs sell until their patents run out. See industry.ts.
    if (isMoon(b.type)) moonshotYear(s, b, rng, sk, execGrowth / 2 + labBoost(b))
    else pharmaYear(s, b, rng, sk, execGrowth / 2 + labBoost(b))
  }
}

/** Hits and flops for studios and labels, weather for farms. Returns a revenue multiplier. */
function luck(s: GameState, b: Business, rng: Rng, sk: number): number {
  const kind = BUSINESSES[b.type].kind
  if (kind === 'hits') {
    const roll = rng.next()
    const hit = 0.12 + (sk - 50) / 400 + b.reputation / 1000
    const what = b.type === 'film_studio' ? 'movie' : b.type === 'game_studio' ? 'game' : 'album'
    // Bigger budgets mean bigger hits and bigger flops.
    const spread = hitSpread(b)
    if (roll < hit) {
      const mult = 1 + (rng.float(2.5, 5) - 1) * spread
      addLog(s, `${b.name} had a smash hit ${what} this year.`, 'good')
      b.reputation = clamp(b.reputation + 8)
      recordHit(b, true)
      return mult
    }
    if (roll < hit + 0.3) {
      addLog(s, `${b.name}'s big ${what} flopped.`, 'bad')
      recordHit(b, false)
      return Math.max(0.1, 1 - 0.65 * spread)
    }
  } else if (kind === 'farm') {
    const roll = rng.next()
    if (roll < 0.12) {
      addLog(s, `A drought ruined half the harvest at ${b.name}.`, 'bad')
      return 0.5
    }
    if (roll < 0.24) {
      addLog(s, `${b.name} had a bumper crop.`, 'good')
      return 1.4
    }
  }
  return 1
}

/** A hedge fund's assets: see hedge.ts. Old saves sized funds in units of $20M. */
export const FUND_UNIT = 20_000_000
export const fundAssets = (b: Business) => (b.hedge ? b.hedge.aum : Math.round(b.scale * FUND_UNIT))

// ---------- Heirs & financing ----------

export function setHeir(s: GameState, id: string, personId: string | null): Outcome | null {
  const b = biz(s, id)
  if (!b) return null
  const p = personId ? s.family.find((r) => r.id === personId && r.alive) : undefined
  if (personId && !p) return null
  return {
    text: p ? `You named ${p.firstName} as the heir to your share of ${b.name}.` : `${b.name} no longer has a named heir.`,
    tone: 'neutral',
    closenessById: p ? { [p.id]: 5 } : undefined,
    apply: (st) => void (biz(st, id)!.heirId = p?.id),
  }
}

/** Who can inherit a business: family who will outlive you. */
export const heirCandidates = (s: GameState) => s.family.filter((r) => r.alive && (r.relation === 'child' || r.relation === 'spouse' || r.relation === 'sibling'))

export const LOAN_SHARK = { rate: 0.35, amounts: [10_000, 50_000] }
export const COLLATERAL_LOAN = { ltv: 0.7, rate: 0.08, years: 10 }

export function loanShark(s: GameState, amount: number): Outcome | null {
  if (s.character.age < 18 || !LOAN_SHARK.amounts.includes(amount)) return null
  if (s.loans.some((l) => l.kind === 'shark')) return null
  return {
    text: `A man named Vinnie lent you ${fmtMoney(amount)}. He wants it back with 35% interest, and he doesn't do paperwork.`,
    tone: 'neutral',
    money: amount,
    flags: { used_loan_shark: true },
    apply: (st) => void st.loans.push({ id: newId(st, 'loan'), kind: 'shark', balance: amount, rate: LOAN_SHARK.rate, payment: Math.round(amount * 0.6) }),
  }
}

/** Borrow against a home you own and put the money into a business. If the business sinks, the house is on the line. */
export function collateralLimit(s: GameState, propertyId: string): number {
  const p = s.properties.find((x) => x.id === propertyId)
  if (!p || p.use === 'construction') return 0
  const owed = s.loans.filter((l) => l.propertyId === propertyId).reduce((sum, l) => sum + l.balance, 0)
  const share = 1 - (p.partner?.share ?? 0)
  return Math.max(0, Math.round((p.value * share * COLLATERAL_LOAN.ltv - owed) / 1000) * 1000)
}

export function collateralLoan(s: GameState, id: string, propertyId: string): Outcome | null {
  const b = biz(s, id)
  const p = s.properties.find((x) => x.id === propertyId)
  const amount = collateralLimit(s, propertyId)
  if (!b || !p || amount < 10_000) return null
  return {
    text: `You put ${p.address} up as collateral and borrowed ${fmtMoney(amount)} for ${b.name}. If you can't pay, the bank takes it.`,
    tone: 'neutral',
    apply: (st) => {
      contribute(biz(st, id)!, amount)
      st.loans.push({ id: newId(st, 'loan'), kind: 'business', propertyId, balance: amount, rate: COLLATERAL_LOAN.rate + creditPremium(st), payment: annuity(amount) })
    },
  }
}

function annuity(principal: number) {
  const r = COLLATERAL_LOAN.rate
  return Math.ceil((principal * r) / (1 - Math.pow(1 + r, -COLLATERAL_LOAN.years)))
}

/** A business that's sued pays from its own cash first; without an LLC, you pay what it can't. */
export function payDamages(s: GameState, b: Business, raw: number): string {
  // Your own lawyers get better settlements.
  const firm = uses(s, 'law_firm', b.id) ? 0.75 : 1
  // Your own firm defends it, and bills for the work.
  const fees = firm < 1 ? Math.round(raw * 0.08) : 0
  if (fees) bookJob(s, 'law_firm', fees, `Defending ${b.name}`, 1, b.id)
  const amount = Math.round(raw * firm * legalShield(s).damages) + fees
  const fromBiz = Math.min(Math.max(0, b.cash), amount)
  b.cash -= amount
  if (b.structure === 'llc' || fromBiz === amount) return `${b.name} paid ${fmtMoney(amount)}.`
  const personal = amount - fromBiz
  b.cash += personal
  s.money -= personal
  return `${b.name} could only cover ${fmtMoney(fromBiz)}, so ${fmtMoney(personal)} came out of your own pocket.`
}

// ---------- Corporate: execs, board, IPO ----------

export const EXEC_ROLES: Record<ExecRole, { title: string; blurb: string }> = {
  ceo: { title: 'CEO', blurb: 'Runs the company in your place.' },
  cfo: { title: 'CFO', blurb: 'Cuts costs.' },
  coo: { title: 'COO', blurb: 'Smoother operations, happier customers.' },
  cto: { title: 'CTO', blurb: 'Faster growth for tech, a small boost for everyone else.' },
  cmo: { title: 'CMO', blurb: 'More customers through the door.' },
  lead: { title: 'Industry lead', blurb: 'The hire that matters most in this industry.' },
}

/** A hedge fund's C-suite goes by different names, and it has no use for a CMO (investor relations raises the money). */
const FUND_EXECS: Partial<Record<ExecRole, { title: string; blurb: string }>> = {
  ceo: { title: 'President', blurb: 'Runs the firm in your place. The CIO office keeps allocating money to PMs.' },
  cfo: { title: 'CFO', blurb: 'Fund accounting, audits and costs: trims what the firm and its investors pay.' },
  coo: { title: 'COO', blurb: 'Trading operations, compliance and back office: cheaper to run as the fund grows.' },
  cto: { title: 'Head of data and technology', blurb: 'Market data, models and systems: cuts the data bill and sharpens every book a little.' },
}
/** Exec seats this company has. */
export const execRoles = (b: Business): ExecRole[] => (Object.keys(EXEC_ROLES) as ExecRole[]).filter((r) => !(b.type === 'hedge_fund' && r === 'cmo') || !!b.execs[r])
/** An exec's title at this company: the lead's depends on the industry. */
export const execTitle = (b: Business, role: ExecRole) => (role === 'lead' ? INDUSTRIES[b.type].lead.title : ((b.type === 'hedge_fund' && FUND_EXECS[role]) || EXEC_ROLES[role]).title)
export const execBlurb = (b: Business, role: ExecRole) => (role === 'lead' ? INDUSTRIES[b.type].lead.blurb : ((b.type === 'hedge_fund' && FUND_EXECS[role]) || EXEC_ROLES[role]).blurb)

function execEffects(b: Business) {
  const k = (r: ExecRole) => b.execs[r]?.skill ?? 0
  return {
    costs: 1 - k('cfo') / 1500,
    revenue: (1 + k('coo') / 2000) * (1 + k('cmo') / 1300) * (b.type === 'tech_startup' ? 1 : 1 + k('cto') / 3000),
    reputation: k('coo') / 40,
    growth: b.type === 'tech_startup' ? k('cto') / 400 : 0,
  }
}

export const execPayroll = (b: Business) => Object.values(b.execs).reduce((sum, e) => sum + (e?.salary ?? 0), 0)

/** What an executive asks for, scaled to the company's size and their talent. */
export function execSalary(b: Business, skill: number): number {
  // A small shop's "executive" is a manager; a big company's is a star.
  const rev = Math.max(0, b.lastYear.revenue)
  // Pay keeps climbing with size: a billion in revenue pays about $4-5M, the biggest companies cap near $8M in salary.
  const base = Math.min(8_000_000, 40_000 + Math.min(rev, 5e6) * 0.03 + Math.min(Math.max(0, rev - 5e6), 995e6) * 0.0045 + Math.max(0, rev - 1e9) * 0.0004)
  return Math.round((base * (0.6 + skill / 100)) / 1000) * 1000
}

const FIRST = ['Alex', 'Jordan', 'Morgan', 'Priya', 'Victor', 'Dana', 'Rafael', 'Mei', 'Grant', 'Imani', 'Hugo', 'Sasha']
const LAST = ['Whitfield', 'Okoro', 'Lindqvist', 'Castillo', 'Tanaka', 'Brennan', 'Adeyemi', 'Kowalski', 'Sterling', 'Moreau']

export function hireExec(s: GameState, rng: Rng, id: string, role: ExecRole): Outcome | null {
  const b = biz(s, id)
  if (!b || !b.ceo || b.execs[role]) return null
  const skill = Math.min(99, rng.int(35, 95) + talentBonus(s, b))
  const exec = { name: execName(rng), skill, salary: execSalary(b, skill), trait: randomTrait(rng), since: s.character.age }
  return {
    text: `${b.name} hired ${exec.name} as ${execTitle(b, role)} for ${fmtMoney(exec.salary)} a year. Their track record is ${skill >= 80 ? 'excellent' : skill >= 60 ? 'solid' : 'shaky'}.`,
    tone: 'neutral',
    apply: (st) => {
      const x = biz(st, id)!
      x.execs[role] = exec
      // Hiring a CEO means you step back to chairman.
      if (role === 'ceo') {
        x.ceo = false
        x.ownerPay = 0
      }
    },
  }
}

export function fireExec(s: GameState, id: string, role: ExecRole): Outcome | null {
  const b = biz(s, id)
  const e = b?.execs[role]
  if (!b || !e) return null
  // Firing the CEO you were replaced with takes control of the board.
  if (role === 'ceo' && !canRetakeCeo(b)) return null
  if (role !== 'ceo' && !b.ceo) return null
  return {
    text: `${role === 'ceo' ? `You fired ${e.name} and took back the CEO job at ${b.name}.` : `You fired ${e.name}, the ${execTitle(b, role)} of ${b.name}.`} Severance: ${fmtMoney(Math.round(e.salary * 0.5))}.`,
    tone: 'neutral',
    apply: (st) => {
      const x = biz(st, id)!
      onFire(x, x.execs[role]!)
      delete x.execs[role]
      if (role === 'ceo') x.ceo = true
    },
  }
}

/** You can return as CEO if you control the company or the board likes you. */
export const canRetakeCeo = (b: Business) => b.ownership >= 0.5 || !b.board || b.board.confidence >= 60

export const IPO_MIN_VALUE = 20_000_000

export function ipoProblem(s: GameState, b: Business): string | null {
  if (b.listing) return 'Already public'
  if (b.parentId) return 'A division goes public through a spinoff or carve-out'
  if (b.structure === 'sole') return 'Must be an LLC or partnership first'
  if (s.character.age - b.founded < 3) return 'Must be 3+ years old'
  const v = privateValue(b)
  if (v < IPO_MIN_VALUE) return `Must be worth ${fmtMoney(IPO_MIN_VALUE)} (now ${fmtMoney(v)})`
  if (b.lastYear.profit <= 0 && !(b.type === 'tech_startup' && b.lastYear.revenue >= 5_000_000)) return 'Needs a profitable year'
  return null
}

const IPO_FLOAT = 0.2
export const SHARE_COUNT = 10_000_000

/** After a roadshow you choose where to price the shares: low for a first-day pop, high to raise the most. */
export type IpoPricing = 'low' | 'mid' | 'high'
export const IPO_PRICING: Record<IpoPricing, { label: string; mult: number }> = {
  low: { label: 'Price it low for a first-day pop', mult: 0.88 },
  mid: { label: 'Price it at the middle of the range', mult: 1 },
  high: { label: 'Price it high to raise the most', mult: 1.14 },
}
export const UNDERWRITERS = {
  boutique: { label: 'A boutique bank', fee: 0.04, pull: 0.8 },
  bulge: { label: 'Goldman Sachs and Morgan Stanley', fee: 0.07, pull: 1.3 },
} as const
export type Underwriter = keyof typeof UNDERWRITERS

/** How many times over investors want the shares, after a roadshow. */
export function ipoDemand(s: GameState, rng: Rng, b: Business, bank: Underwriter) {
  const h = b.history
  const growth = h.length >= 2 && h[h.length - 2] > 0 ? Math.max(-0.5, Math.min(1, h[h.length - 1] / h[h.length - 2] - 1)) : 0
  const raw = UNDERWRITERS[bank].pull * (0.6 + b.reputation / 100 + growth * 1.5 + s.stocks.change * 3 + rng.float(-0.3, 0.6)) * 3
  return Math.round(Math.max(0.4, Math.min(20, raw)) * 10) / 10
}

export function goPublic(s: GameState, rng: Rng, id: string, pricing: IpoPricing = 'mid'): Outcome | null {
  const b = biz(s, id)
  if (!b || ipoProblem(s, b)) return null
  const value = privateValue(b)
  const road = b.roadshow && b.roadshow.age === s.character.age ? b.roadshow : undefined
  let mult: number
  let pop = 0
  let fee = 0
  if (road) {
    // The book sets the range; where you price inside it decides who wins on day one.
    mult = IPO_PRICING[pricing].mult * (1 + Math.min(0.25, (road.demand - 1) * 0.04))
    pop = Math.max(-0.35, Math.min(1.2, (road.demand - 1) * 0.06 - (IPO_PRICING[pricing].mult - 1) * 1.6 + rng.float(-0.12, 0.12)))
    fee = UNDERWRITERS[road.bank].fee
  } else {
    // Investors pay up for hot companies on good market days.
    mult = Math.max(0.7, 0.9 + b.reputation / 250 + s.stocks.change + (rng.next() - 0.5) * 0.4)
    fee = 0.07
  }
  const price = Math.round(((value * mult) / SHARE_COUNT) * 100) / 100
  const gross = Math.round(price * SHARE_COUNT * IPO_FLOAT)
  const raised = Math.round(gross * (1 - fee))
  const close = Math.max(0.5, Math.round(price * (1 + pop) * 100) / 100)
  const ticker = tickerFor(s, b.name)
  const day1 = road
    ? ` The book was ${road.demand}x covered. ${pop >= 0.25 ? `It soared ${Math.round(pop * 100)}% on day one to ${fmtMoney(close)}: a hot IPO, though you left money on the table.` : pop >= 0 ? `It closed day one at ${fmtMoney(close)}, up ${Math.round(pop * 100)}%.` : `It broke issue and closed day one at ${fmtMoney(close)}, down ${Math.round(-pop * 100)}%. The board is not happy.`}`
    : ''
  return {
    text: `${b.name} went public as ${ticker} at ${fmtMoney(price)} a share, raising ${fmtMoney(gross)} (${fmtMoney(gross - raised)} to the bankers).${day1} Your stake is worth ${fmtMoney(close * SHARE_COUNT * b.ownership * (1 - IPO_FLOAT))}.`,
    tone: pop < 0 ? 'neutral' : 'good',
    stats: { happiness: pop < 0 ? 10 : 20 },
    flags: { ipo: true },
    apply: (st) => {
      const x = biz(st, id)!
      x.ownership *= 1 - IPO_FLOAT
      for (const h of x.shareholders) h.share *= 1 - IPO_FLOAT
      contribute(x, raised)
      x.listing = { ticker, shares: SHARE_COUNT, price: close, ipoPrice: price, ipoAge: st.character.age }
      // Going public means an independent audit every year: the bankers bring their usual firm.
      assignAuditor(x, x.roadshow?.bank === 'boutique' && x.lastYear.revenue <= AUDITORS.national.maxRevenue ? 'national' : 'big4')
      x.board = { seats: 7, confidence: clamp((x.board?.confidence ?? 65) + (pop < 0 ? -15 : pop > 0.2 ? 5 : 0)) }
      x.structure = 'llc'
      delete x.roadshow
      listCompany(st, id, BUSINESSES[x.type].sector)
      if (pop > 0.3) st.renown.fame = clamp(st.renown.fame + 3)
      if (x.shareholders.some((h) => h.kind === 'investor')) changeInvestorRep(st, 15)
    },
  }
}

export function tickerFor(s: GameState, name: string): string {
  const letters = name.toUpperCase().replace(/[^A-Z]/g, '')
  const taken = new Set(s.stocks.stocks.map((x) => x.ticker))
  for (const len of [4, 3, 5]) {
    const t = letters.slice(0, len)
    if (t.length >= 3 && !taken.has(t)) return t
  }
  let i = 1
  while (taken.has(`${letters.slice(0, 3)}${i}`)) i++
  return `${letters.slice(0, 3) || 'BIZ'}${i}`
}

/** Sell (negative) or buy (positive) a slice of your own public company on the market. */
export function tradeOwnShares(s: GameState, id: string, slice: number): Outcome | null {
  const b = biz(s, id)
  if (!b?.listing || slice === 0) return null
  const outsideFloat = 1 - b.ownership - b.shareholders.reduce((sum, h) => sum + h.share, 0)
  if (slice < 0 && b.ownership < -slice) return null
  if (slice > 0 && outsideFloat < slice) return null
  const shares = Math.round(Math.abs(slice) * b.listing.shares)
  // Big trades move the price against you.
  const price = b.listing.price * (slice < 0 ? 0.96 : 1.04)
  const total = Math.round(shares * price)
  if (slice > 0 && s.money < total) return null
  return {
    text:
      slice < 0
        ? `You sold ${shares.toLocaleString('en-US')} shares of ${b.listing.ticker} for ${fmtMoney(total)}.`
        : `You bought ${shares.toLocaleString('en-US')} more shares of ${b.listing.ticker} for ${fmtMoney(total)}.`,
    tone: 'neutral',
    money: slice < 0 ? total : -total,
    apply: (st) => {
      const x = biz(st, id)!
      x.ownership = Math.round((x.ownership + slice) * 1000) / 1000
      // Selling a lot spooks the board; buying in reassures it.
      if (x.board) x.board.confidence = clamp(x.board.confidence + (slice < 0 ? -6 : 4))
    },
  }
}

function corporateTick(s: GameState, b: Business, rng: Rng) {
  // Partners in a partnership firm govern it themselves, so they don't bring a board.
  const outside = b.shareholders.reduce((sum, h) => sum + (h.kind === 'firm_partner' ? 0 : h.share), 0) + (b.listing ? IPO_FLOAT : 0)
  if (!b.board && outside >= 0.25) {
    b.board = { seats: 5, confidence: 60 }
    addLog(s, `With outside investors owning ${Math.round(outside * 100)}%, ${b.name} now has a board of directors.`, 'neutral')
  }

  if (b.listing) {
    const prev = b.listing.price
    const mood = 1 + s.stocks.change * 0.8 + (rng.next() - 0.5) * 0.2
    b.listing.price = Math.max(0.5, Math.round(((privateValue(b) * mood * auditTrust(b)) / b.listing.shares) * 100) / 100)
    b.value = valuation(b)
    listCompany(s, b.id, BUSINESSES[b.type].sector)
    if (b.board) b.board.confidence = clamp(b.board.confidence + (b.listing.price >= prev ? 4 : -6))
  }

  if (b.board) {
    const h = b.history
    const growing = h.length >= 2 && h[h.length - 1] > h[h.length - 2]
    b.board.confidence = clamp(b.board.confidence + (growing ? 5 : -5) + (b.lastYear.profit < 0 ? -6 : 0) + rng.int(-4, 4))
    if (b.ceo && !b.hired && overpaid(b)) {
      b.board.confidence = clamp(b.board.confidence - 6)
      addLog(s, `The board of ${b.name} complained that your ${fmtMoney(b.ownerPay)} salary is far above what a CEO there should make.`, 'bad')
    }
    // A board that's lost faith removes a CEO who doesn't control the votes.
    if (b.ops?.boardLocked) b.board.confidence = Math.max(b.board.confidence, 80)
    if (b.ceo && b.ownership < 0.5 && b.board.confidence < 20 && rng.chance(0.6)) {
      const skill = rng.int(50, 85)
      b.execs.ceo = { name: `${rng.pick(FIRST)} ${rng.pick(LAST)}`, skill, salary: execSalary(b, skill) }
      b.ceo = false
      b.ownerPay = 0
      b.board.confidence = 55
      addLog(s, `The board of ${b.name} voted to remove you as CEO and brought in ${b.execs.ceo.name}. You still own ${Math.round(b.ownership * 100)}%.`, 'bad')
      s.stats.happiness = clamp(s.stats.happiness - 15)
      s.flags.ousted = true
    }
  }
}

// ---------- Takeovers ----------

export const SECTOR_BUSINESS: Partial<Record<Sector, BusinessType>> = {
  tech: 'tech_startup',
  food: 'restaurant',
  retail: 'retail_store',
  energy: 'oil_gas',
  finance: 'bank',
  health: 'pharma',
  industrial: 'factory',
  media: 'film_studio',
  auto: 'automaker',
  telecom: 'telecom',
  transport: 'logistics',
  aerospace: 'factory',
  leisure: 'factory',
  luxury: 'retail_store',
}

/** Share of a listed company you hold, 0-1. */
export function stakeIn(s: GameState, ticker: string): number {
  const st = stockOf(s, ticker)
  if (!st?.shares || !SECTOR_BUSINESS[st.sector] || st.businessId) return 0
  return (s.stocks.holdings[ticker] ?? 0) / st.shares
}

export const TAKEOVER_STAKE = 0.5

/** A typical year's numbers at a given size, with no luck either way. */
export function steadyYear(b: Business): Business['lastYear'] {
  const def = BUSINESSES[b.type]
  const brand = 0.55 + (b.reputation / 100) * 0.7
  const revenue = Math.round(def.revenue * b.locations * b.scale * brand * MARKETING[b.marketing].demand)
  const costs = Math.round(revenue * (def.cogs + MARKETING[b.marketing].share) + staffCount(b) * def.wage + def.rent * Math.sqrt(b.scale))
  return { revenue, costs, profit: revenue - costs }
}

/** With a controlling stake, the company becomes yours to run. */
export function takeOver(s: GameState, ticker: string): Outcome | null {
  const st = stockOf(s, ticker)
  const stake = stakeIn(s, ticker)
  if (!st || stake < TAKEOVER_STAKE || inPrison(s) || s.businesses.length >= MAX_BUSINESSES) return null
  const type = SECTOR_BUSINESS[st.sector]!
  const cap = marketCap(st)
  return {
    text: `You own ${Math.round(stake * 100)}% of ${st.name}. You took control, replaced the board and named yourself CEO.`,
    tone: 'good',
    stats: { happiness: 15 },
    flags: { takeover: true },
    apply: (g) => {
      const b: Business = {
        id: newId(g, 'biz'),
        name: st.name,
        type,
        structure: 'llc',
        founded: g.character.age,
        ownership: Math.round(stake * 1000) / 1000,
        shareholders: [],
        cash: Math.round(cap * 0.05),
        invested: Math.round(g.stocks.costBasis[ticker] ?? 0),
        locations: 1,
        scale: 1,
        reputation: 60,
        price: 'standard',
        staffing: 'normal',
        marketing: 'some',
        ownerPay: 0,
        lastYear: { revenue: 0, costs: 0, profit: 0 },
        value: cap,
        ceo: true,
        execs: {},
        history: [],
        equipment: 0, // set from its sales when the first books close (assets.ts)
        paidIn: Math.round(cap * 0.15),
        period: openPeriod(Math.round(cap * 0.05)),
        books: [],
        cooking: 0,
        fakeProfit: 0,
        skimmed: 0,
        listing: { ticker, shares: st.shares, price: st.price, ipoPrice: st.price, ipoAge: g.character.age },
        board: { seats: 7, confidence: 55 },
      }
      // Size the company so its fundamentals match what the market paid.
      let lo = 0.05
      let hi = 100_000
      for (let i = 0; i < 60; i++) {
        b.scale = Math.sqrt(lo * hi)
        b.lastYear = steadyYear(b)
        if (privateValue(b) < cap) lo = b.scale
        else hi = b.scale
      }
      b.history = [b.lastYear.profit]
      delete g.stocks.holdings[ticker]
      delete g.stocks.costBasis[ticker]
      delete g.stocks.shorts[ticker]
      g.stocks.stocks.find((x) => x.ticker === ticker)!.businessId = b.id
      g.businesses.push(b)
    },
  }
}

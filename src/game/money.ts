import { medsCost, recoveryCost } from './health'
import { bookJob, inHouse } from './perks'
import { petCosts } from './everyday'
import { holdcoTick, listedAdjustments } from './holdco'
import { horsesValue, passionsTick } from './passions'
import { groupsTick } from './groups'
import { hedgeOwnValue } from './hedge'
import { distilleryTick, spiritsValue } from './distilleries'
import { vineyardTick, wineValue } from './vineyards'
import { clubDues } from './network'
import { CITIES, costFactor, flatTaxDue, incomeTaxRate } from './places'
import { branchOffices, leaseRent, workplace } from './offices'
import { vampireTick } from './vampire'
import { estatesTick, estatesValue } from './estates'
import { holdingsTick, mgmtValue } from './holdings'
import { campusTick } from './campus'
import { WORLD, worldRng } from './rng'
import { angelTick, angelValue } from './angel'
import { lpTick, lpValue } from './pe'
import type { Rng } from './rng'
import type { GameState, LoanKind, PersonalYear } from './types'
import { feedTick } from './feed'
import { courtsTick } from './courts'
import { militaryPay } from './military'
import { kidCosts, supportTick } from './family'
import { retirementContribution, retirementHomeCost, retirementTick, retirementValue, socialSecurity } from './retirement'
import { businessTick } from './business'
import { managerShare, rentCollected, fallbackHome, foreclose, homeComfort, myShare, operatingShare, propertyTitle, realEstateTick, rentStarter, upkeep, vacationJoy } from './realestate'
import { llcFees } from './llc'
import { CATEGORY_NAMES, LUXURY, SECURITY, STAFF, itemCrew, securityOf, staffWage } from './luxury'
import { bondsValue, marginCall, optionPayoff, securitiesTick, shortLiability } from './securities'
import { portfolioValue, stockOf, stockTick } from './stocks'
import { fameTick } from './fame'
import { itemsValue, lifestyleTick } from './luxury'
import { yachtYardTick } from './yachtyard'
import { museumValue, toysTick } from './toys'
import { garageTick } from './garage'
import { mediaTick, mediaValue } from './media'
import { politicsTick } from './politics'
import { regulationTick } from './regulation'
import { divisionTick } from './divisions'
import { linkGroupBooks } from './accounting'
import { personalUseIncome } from './fleetco'
import { incomeTaxSaving, offshoreTick } from './tax'
import { boardTick, managedTick, proFees, sweepCash } from './team'
import { wealthTick, wealthValue } from './wealth'
import { estateTick } from './estate'
import { underworldTick, underworldValue } from './underworld'
import { shareOf, sportsTick, teamsValue } from './sports'
import { saleTick } from './sale'
import { f1Season, stakeValue, stakesOf } from './f1'
import { tourTick, tourValue } from './tourteams'
import { sponsorTick } from './sponsor'
import { bankTick, creditTick } from './credit'
import { givingTick } from './giving'
import { rivalsTick } from './rivals'
import { syncTeamOwners } from './teamOwners'
import { circleInvite, circleTick } from './society'
import { showbizTick } from './showbiz'
import { athleteTick } from './athlete'
import { sportsWorldTick } from './sportsworld'
import { casinoTick, casinoValue } from './casino'
import { nonprofitTick } from './nonprofit'
import { youthCosts, youthTick } from './youth'
import { programsTick } from './programs'
import { mail } from './inbox'
import { careTick } from './bonds'
import { hustleTick, paidSalary } from './worklife'
import { compTick, hiredCeoTick } from './employers'
import { drivingTick } from './driving'
import { addLog, annuityPayment, clamp, fmtMoney, people } from './util'

export { homeName, payOffLoan } from './realestate'

/** Food, transport, bills: the basics everyone pays once they leave home. */
export const LIVING_COST = 9_000
/** Share of take-home pay that goes to lifestyle spending: the more you earn, the more you spend. */
export const LIFESTYLE_SHARE = 0.3
export const CHILD_COST = 8_000
/** Years of personal statements kept. */
export const BOOK_YEARS = 80

export const booksOf = (s: GameState): PersonalYear[] => s.books ?? []
const INCOME_TAX = 0.24
const OVERDRAFT_RATE = 0.08
/** How far the bank lets your account go negative. Past it, the debt goes to collections. */
export const OVERDRAFT_LIMIT = 5_000
const STUDENT_FORGIVEN_AFTER = 25
const BANKRUPTCY_COOLDOWN = 10

export const afterTaxAt = (gross: number, rate: number) => Math.round(gross > 15_000 ? 15_000 + (gross - 15_000) * (1 - rate) : gross)
export const afterTax = (gross: number) => afterTaxAt(gross, INCOME_TAX)
export const mortgage = (s: GameState) => s.loans.find((l) => l.kind === 'mortgage')

export interface SheetLine {
  label: string
  value: number
}

/** What you own and what you owe, line by line. Net worth is the difference. */
export function balanceSheet(s: GameState): { assets: SheetLine[]; debts: SheetLine[] } {
  const options = s.stocks.options.reduce((sum, o) => sum + optionPayoff(o, stockOf(s, o.ticker)?.price ?? 0), 0)
  const assets: SheetLine[] = [
    { label: 'Cash in the bank', value: Math.max(0, s.money) },
    { label: 'Real estate', value: s.properties.reduce((sum, p) => sum + p.value * myShare(p), 0) },
    { label: 'Shares in your public companies', value: s.businesses.filter((b) => b.listing && !b.parentId).reduce((sum, b) => sum + b.value * b.ownership, 0) },
    { label: 'Private businesses', value: s.businesses.filter((b) => !b.listing && !b.parentId).reduce((sum, b) => sum + b.value * b.ownership, 0) },
    { label: 'Stocks', value: portfolioValue(s) },
    { label: 'Bonds', value: bondsValue(s) },
    { label: 'Options', value: options },
    { label: 'Managed account', value: s.managed.balance },
    { label: 'Wealth managers', value: wealthValue(s) },
    { label: 'Retirement savings', value: retirementValue(s) },
    { label: 'Startup stakes', value: angelValue(s) },
    { label: 'Private equity funds', value: lpValue(s) },
    { label: 'Your money in your hedge funds', value: hedgeOwnValue(s) },
    { label: 'Cars, boats, art and toys', value: itemsValue(s) + museumValue(s) },
    { label: 'Offshore accounts', value: s.offshore.balance },
    { label: 'Islands and golf courses', value: estatesValue(s) },
    { label: 'Property management company', value: mgmtValue(s) },
    { label: 'Vineyards and wineries', value: wineValue(s) },
    { label: 'Distilleries and barrels', value: spiritsValue(s) },
    { label: 'Racehorses', value: horsesValue(s) },
    { label: 'Sports teams', value: teamsValue(s) + tourValue(s) + stakesOf(s).reduce((sum, k) => sum + stakeValue(s, k), 0) },
    { label: 'Media outlets', value: mediaValue(s) },
    { label: 'Casinos', value: casinoValue(s) },
    { label: 'Underworld holdings', value: underworldValue(s) },
  ]
  const debts: SheetLine[] = []
  if (s.money < 0) debts.push({ label: 'Overdraft', value: -s.money })
  for (const kind of Object.keys(LOAN_NAMES) as LoanKind[]) {
    const v = s.loans.filter((l) => l.kind === kind).reduce((sum, l) => sum + l.balance, 0)
    if (v) debts.push({ label: LOAN_NAMES[kind], value: v })
  }
  if (s.stocks.marginDebt) debts.push({ label: 'Margin loan', value: s.stocks.marginDebt })
  const shorts = shortLiability(s)
  if (shorts) debts.push({ label: 'Short positions', value: shorts })
  for (const x of listedAdjustments(s))
    if (x.value > 0) assets.push(x)
    else if (x.value < 0) debts.push({ label: x.label, value: -x.value })
  return { assets: assets.map((a) => ({ ...a, value: Math.round(a.value) })), debts: debts.map((d) => ({ ...d, value: Math.round(d.value) })) }
}

export function netWorth(s: GameState): number {
  const b = balanceSheet(s)
  return b.assets.reduce((sum, a) => sum + a.value, 0) - b.debts.reduce((sum, d) => sum + d.value, 0)
}

export const LOAN_NAMES: Record<LoanKind, string> = {
  student: 'Student loan',
  mortgage: 'Mortgage',
  construction: 'Construction loan',
  equity: 'Equity loan',
  business: 'Business loan',
  shark: 'Loan shark',
  auto: 'Vehicle loan',
  estate: 'Estate tax plan',
  pledged: 'Private bank line',
  collections: 'Debt in collections',
  team: 'Team acquisition loan',
}

export const isAdult = (s: GameState) => s.character.age >= 18

/** The bank takes property to cover everything you owe, collections included. */
function foreclosure(s: GameState): boolean {
  const debt = collectionsOf(s)
  if (debt) {
    s.money -= debt.balance
    s.loans = s.loans.filter((l) => l !== debt)
  }
  const took = foreclose(s)
  toCollections(s)
  return took
}

const collectionsOf = (s: GameState) => s.loans.find((l) => l.kind === 'collections')

/** Past the overdraft limit, the bank sells the debt to a collection agency. */
function toCollections(s: GameState) {
  if (s.money >= -OVERDRAFT_LIMIT) return
  const excess = -OVERDRAFT_LIMIT - s.money
  s.money = -OVERDRAFT_LIMIT
  const debt = collectionsOf(s)
  if (debt) debt.balance += excess
  else s.loans.push({ id: `loan-collections-${s.character.age}`, kind: 'collections', balance: excess, rate: 0, payment: 0 })
  mail(s, 'Apex Recovery Services', 'Your account has been sent to collections', `Your bank sold ${fmtMoney(excess)} of overdue debt to us. We will take part of your wages until it is paid.`, 'bad')
}

// ---------- Yearly finances ----------

/** Pay day and bills, once per Age Up. Records the totals in `lastYear` and the line items in `books`. */
const LOAN_LABEL: Partial<Record<LoanKind, string>> = {
  student: 'Student loans',
  mortgage: 'Mortgage',
  construction: 'Construction loan',
  equity: 'Home equity loan',
  business: 'Business loan',
  shark: 'Loan shark',
  auto: 'Auto loan',
  estate: 'Estate debt',
  pledged: 'Private bank loan',
  collections: 'Collections',
  team: 'Team acquisition loan',
}

export function financeTick(s: GameState, rng: Rng) {
  const sum = s.lastYear
  let income = 0
  let expenses = 0
  const lines: Record<string, number> = {}
  const detail: Record<string, Record<string, number>> = {}
  /** One part of a line, for the statement's drop-downs. Positive is money in. */
  const part = (label: string, sub: string, amount: number) => {
    if (!amount) return
    const d = (detail[label] ??= {})
    d[sub] = (d[sub] ?? 0) + amount
  }
  const books = booksOf(s)
  const prior = books[books.length - 1]
  // Whatever moved your bank balance since last year's close: purchases, gifts, choices, events.
  if (prior) {
    const other = s.money - prior.endCash
    if (other) lines[other > 0 ? 'Windfalls, sales and gifts' : 'Purchases and spending'] = other
  }
  /** Money in, net of tax when `taxed`. */
  const earn = (label: string, gross: number, taxed = true) => {
    if (!gross) return
    lines[label] = (lines[label] ?? 0) + gross
    income += taxed ? pay(gross) : gross
  }
  const spend = (label: string, amount: number) => {
    if (!amount) return
    lines[label] = (lines[label] ?? 0) - amount
    expenses += amount
  }
  /** A side of life that can earn or cost money in a year. */
  const net = (label: string, r: { income: number; expenses: number }) => {
    const n = r.income - r.expenses
    if (n > 0) earn(label, n)
    else spend(label, -n)
  }

  // Your accountant (and any offshore shells) claw back part of the tax on your own pay.
  let taxes = 0
  const rate = incomeTaxRate(s)
  const pay = (gross: number) => {
    const tax = Math.round((gross - afterTaxAt(gross, rate)) * (1 - incomeTaxSaving(s)))
    taxes += tax
    return gross - tax
  }
  if (s.job) {
    // Part of your pay goes into a retirement account before tax.
    const saved = retirementContribution(s)
    earn('Salary', paidSalary(s) - saved)
    if (saved) lines['Saved for retirement'] = -saved
  }
  earn('Pension', s.pension)
  earn('Side hustles', hustleTick(s, rng))
  earn('Retirement account withdrawals', retirementTick(s, rng))
  earn('Social Security', socialSecurity(s))
  earn('Military pay', militaryPay(s))
  const spouse = people(s, 'spouse')[0]
  if (spouse?.income) {
    const take = afterTaxAt(spouse.income, rate)
    lines["Spouse's pay"] = take
    income += take
  }
  // Alimony and child support from a divorce.
  const support = supportTick(s)
  if (support > 0) earn('Alimony and child support', support, false)
  else spend('Alimony and child support', -support)
  // Some countries let rich newcomers pay a fixed sum instead.
  const flat = flatTaxDue(s)
  if (flat) {
    spend('Flat tax', flat)
    taxes += flat
  }
  // The market moves first, then your companies trade, then bonds and options pay out.
  const dividends = stockTick(s, worldRng(s, WORLD.stocks))
  if (dividends > 0) earn('Dividends', dividends, false)
  else spend('Short dividends owed', -dividends)
  if (dividends > 0) {
    // Dividends are taxed at a flat 15%.
    const t = Math.round(dividends * 0.15)
    income -= t
    taxes += t
  }
  // What your companies pay you: the salary you set is known, payouts and partner draws are not.
  const paid = { salary: {} as Record<string, number>, payouts: {} as Record<string, number> }
  // Last year's bills get their votes first, so new laws count for this year's results.
  regulationTick(s, rng)
  // The F1 season runs before the teams' books close.
  f1Season(s, rng)
  const bizPay = businessTick(s, rng, paid)
  // Parents' books pick up what their subsidiaries are worth and earned.
  linkGroupBooks(s)
  // Your personal use of company jets, yachts and cars is a taxable perk.
  const perk = personalUseIncome(s)
  if (perk > 0) spend('Tax on personal use of company jets, yachts and cars', perk - pay(perk))
  // Divisions send their cash up to their parents, and their value rolls into the parent's.
  divisionTick(s)
  const bizSalary = Object.values(paid.salary).reduce((a, b) => a + b, 0)
  earn('Salary from your companies', bizSalary)
  earn('Payouts from your companies', bizPay - bizSalary)
  // An employer's bonus, a partner's share of the profits, and a hired CEO's bonus. Stock arrives as shares.
  const ceo = hiredCeoTick(s, rng)
  const comp = compTick(s, rng)
  earn('Bonus', comp.bonus + ceo.bonus)
  earn('Partner profit share', comp.profits)
  if (s.job?.employer) part('Bonus', s.job.employer.name, comp.bonus + ceo.bonus)
  for (const [name, n] of Object.entries(paid.salary)) part('Salary from your companies', name, n)
  for (const [name, n] of Object.entries(paid.payouts)) part('Payouts from your companies', name, n)
  const sec = securitiesTick(s, rng)
  if (sec > 0) earn('Bonds and options', sec, false)
  else spend('Bonds and options', -sec)
  angelTick(s, rng)
  const lp = lpTick(s, rng)
  earn('Private equity fund payouts', lp.paid, false)
  spend('Private equity capital calls', lp.calls)
  earn("Directors' fees", boardTick(s))
  managedTick(s, rng)
  spend('Family office investment team', wealthTick(s, rng))
  const est = estateTick(s)
  earn('Dynasty and charitable trust payouts', est.income)
  spend('Life insurance premiums', est.premium)
  const np = nonprofitTick(s, rng)
  spend('Prize purses paid', np.purses)
  spend('IRS self-dealing penalties', np.fines)
  // Your clubs and academies run first, so your kids play for them this season.
  const prog = programsTick(s, rng)
  if (prog.programs >= 0) earn('Youth clubs and academies', prog.programs)
  else spend('Youth clubs and academies', -prog.programs)
  spend('Community league, after the tax deduction', prog.league)
  spend("Kids' sports, coaches and travel teams", youthTick(s, rng))
  spend('Your coach and club team', youthCosts(s))
  // If the market fell, the private bank may sell stocks to cover its loan.
  bankTick(s)
  spend('Lawyer, accountant and advisor', proFees(s))
  // Toys, staff and the office, then politics and the money hidden abroad.
  spend('Toys, staff, security and offices', lifestyleTick(s, rng))
  spend('Car tickets and race-engine rebuilds', garageTick(s, rng))
  spend('Yacht builds', yachtYardTick(s, rng))
  {
    const label = 'Toys, staff, security and offices'
    for (const i of s.lifestyle.items) {
      const d = LUXURY[i.kind]
      part(label, d ? `${CATEGORY_NAMES[d.category]}: ${i.name}` : `Art: ${i.name}`, -(Math.round(i.value * (d?.upkeep ?? 0.01)) + itemCrew(i)))
    }
    for (const [role, who] of Object.entries(s.lifestyle.staff)) if (who) part(label, `Staff: ${STAFF[role as keyof typeof STAFF]?.title ?? role}`, -staffWage(s, role as keyof typeof STAFF))
    const sec = securityOf(s)
    if (sec) part(label, `Security: ${SECURITY[sec.tier].title}`, -SECURITY[sec.tier].cost)
    const main = workplace(s)
    if (main.rent) part(label, `Main office: ${main.lease?.address ?? main.name}`, -main.rent)
    for (const b of branchOffices(s)) part(label, `Office: ${b.address}, ${CITIES[b.city]?.label ?? ''}`, -leaseRent(b))
  }
  spend('Club dues', clubDues(s))
  // Charters, the car museum and island neighbors.
  net('Charters, racing and museum', toysTick(s, rng))
  // Newspapers, networks and brand deals.
  net('Media and brand deals', mediaTick(s, rng))
  net('Social media', feedTick(s, rng))
  // Islands and golf courses: resorts and members pay, crews and greenkeepers cost.
  net('Islands and golf courses', estatesTick(s, rng))
  // Your property management company: fees from outside owners against its staff.
  net('Property management', holdingsTick(s, rng))
  // Vineyards: the harvest and the bottles against farming and the winemaker.
  net('Vineyards and wine', vineyardTick(s, rng))
  for (const v of s.wine?.vineyards ?? []) part('Vineyards and wine', v.name, v.lastProfit)
  // Distilleries: bottles sold against grain, barrels and staff.
  net('Racehorses', passionsTick(s, rng))
  for (const h of s.passions?.horses ?? []) if (h.lastProfit) part('Racehorses', h.name, h.lastProfit)
  net('Distilleries', distilleryTick(s, rng))
  for (const d of s.spirits?.distilleries ?? []) part('Distilleries', d.name, d.lastProfit)
  // Sports teams: TV money, tickets and merch against payroll.
  net('Sports teams', sportsTick(s, rng))
  net('LIV, TGL and SailGP teams', tourTick(s, rng))
  for (const t of s.sports?.teams ?? []) part('Sports teams', t.name, Math.round(t.lastYear.profit * shareOf(t)))
  const pol = politicsTick(s, rng)
  earn('Government salary', pol.salary)
  spend('Lobbying', pol.costs)
  spend('Legal fees and settlements', courtsTick(s, rng))
  offshoreTick(s, rng)
  // Tribute from your territories, if you're on the Council of Night.
  earn('Vampire tribute', vampireTick(s), false)
  // The Circle's dues (the Grand Master collects instead).
  const dues = circleTick(s)
  if (dues > 0) spend('Circle dues', dues)
  else earn('Circle tribute', -dues)
  // Crews, rackets and the militia. Dirty money stays out of the bank.
  const crime = underworldTick(s, rng)
  earn('Underworld', crime.income, false)
  spend('Underworld costs', crime.expenses)
  // Royalties, TV seasons, sports contracts, prize money and sponsors.
  earn('Music and acting', showbizTick(s, rng))
  earn('Sports contracts and sponsors', athleteTick(s, rng))
  sportsWorldTick(s)
  spend('Agent, coaches and travel', s.athlete?.costs ?? 0)
  const sp = sponsorTick(s, rng)
  spend('Sponsorships you pay yourself', sp.cost)
  earn('Winnings from athletes you back', sp.income)
  const sold = saleTick(s, rng)
  earn('Running a company you sold', sold.income)
  earn('Money from companies you sold', sold.proceeds, false)
  net('Casinos', casinoTick(s, rng))
  // Public holding companies: outside shareholders' part, corporate tax and listing costs.
  net('Public holding companies', holdcoTick(s, rng))
  groupsTick(s)

  if (s.home.kind === 'parents' && isAdult(s) && !people(s, 'mother', 'father').length) {
    fallbackHome(s)
    addLog(s, 'With your parents gone, you moved into a studio apartment of your own.', 'neutral')
  }
  if (isAdult(s)) spend('Lifestyle spending', Math.round(income * (s.home.kind === 'parents' ? LIFESTYLE_SHARE / 2 : LIFESTYLE_SHARE)))
  if (s.home.kind !== 'parents') spend('Food, bills and transport', Math.round(LIVING_COST * costFactor(s)))
  spend('Retirement home', retirementHomeCost(s))
  // Rent you pay, rent you collect, and upkeep on everything you own.
  // Bills are set on what each place was worth coming into the year, so they can be listed first.
  for (const p of s.properties)
    if (p.sky?.stage !== 'open') part('Housing and property costs', `${propertyTitle(p)}, ${p.address}`, -(p.build ? Math.round(p.value * 0.006) : Math.round(upkeep(p) * myShare(p))))
  if (s.home.kind === 'renting') part('Housing and property costs', 'Rent on your home', -(s.home.rent ?? 0))
  part('Housing and property costs', 'LLC fees', -llcFees(s))
  campusTick(s, rng)
  const re = realEstateTick(s, rng)
  earn('Rent collected', re.income, false)
  spend('Housing and property costs', re.expenses)
  spend('Running your rentals', re.operating)
  for (const p of s.properties) {
    if (p.use !== 'rental' || p.sky?.stage === 'open') continue
    const rent = Math.round(rentCollected(p))
    part('Rent collected', `${propertyTitle(p)}, ${p.address}`, rent)
    part('Running your rentals', `${propertyTitle(p)}, ${p.address}`, -Math.round(rent * (managerShare(p) + operatingShare(p))))
  }
  spend('Raising kids', kidCosts(s))
  spend('Pledged gifts, after the deduction', givingTick(s, rng))
  spend('Parent care', careTick(s))
  spend('Bus and train fares', drivingTick(s, rng))
  spend('Ongoing medical care', medsCost(s) + recoveryCost(s))
  spend('Pets', petCosts(s))

  const gross = (s.job?.salary ?? 0) + s.pension
  // Debt collectors and income-based student plans take a share of pay above a floor.
  const garnish = (floor: number, share: number) => Math.max(0, Math.round((gross - floor) * share))
  for (const loan of s.loans) {
    let due = loan.payment
    if (loan.kind === 'student') {
      // Interest builds while you're in school. After that you get a 10-year plan,
      // capped at 10% of what you earn above $20k. Interest the capped payment
      // doesn't cover is waived, so the balance can't snowball, and whatever is
      // left after 25 years is forgiven.
      if (s.education.stage) {
        loan.balance = Math.round(loan.balance * (1 + loan.rate))
        continue
      }
      loan.since ??= s.character.age
      if (s.character.age - loan.since >= STUDENT_FORGIVEN_AFTER) {
        addLog(s, `After ${STUDENT_FORGIVEN_AFTER} years of payments, the last ${fmtMoney(loan.balance)} of your student loans was forgiven.`, 'good')
        loan.balance = 0
        continue
      }
      if (!loan.payment) loan.payment = annuityPayment(loan.balance, loan.rate, 10)
      due = Math.min(loan.payment, garnish(20_000, 0.1))
      const interest = Math.round(loan.balance * loan.rate)
      loan.balance += Math.min(interest, due)
    } else if (loan.kind === 'collections') {
      // Collectors can't squeeze money out of nothing: no interest, just garnished pay.
      due = garnish(15_000, 0.15)
    } else {
      // Your own bank holds your mortgages and credit line: half a point off, and it earns the interest.
      const own = loan.kind !== 'shark' ? inHouse(s, 'bank') : undefined
      const rate = own ? Math.max(0.01, loan.rate - 0.005) : loan.rate
      const interest = Math.round(loan.balance * rate)
      loan.balance += interest
      if (own) bookJob(s, 'bank', interest, 'Your personal loans')
    }
    spend('Loan payments', Math.min(due, loan.balance))
    const on = loan.propertyId ? s.properties.find((p) => p.id === loan.propertyId)?.address : undefined
    part('Loan payments', `${LOAN_LABEL[loan.kind] ?? loan.kind}${on ? `, ${on}` : ''}`, -Math.min(due, loan.balance))
    loan.balance -= Math.min(due, loan.balance)
  }
  s.loans = s.loans.filter((l) => l.balance > 0)

  // A safety net: adults with almost no income get help with the basics.
  const earned = income - (lines['Public assistance'] ?? 0)
  if (isAdult(s) && !(Number(s.flags.prison_until) > s.character.age) && earned < 15_000 && s.money + income - expenses < 0) {
    earn('Public assistance', Math.min(Math.round(20_000 * costFactor(s)), expenses - income - Math.max(0, s.money)), false)
  }
  if (s.money < 0) spend('Overdraft interest', Math.round(Math.min(-s.money, OVERDRAFT_LIMIT) * OVERDRAFT_RATE))
  if (taxes) lines['Income tax'] = -taxes
  // Whatever a line's parts don't cover (solar savings, towers, one-offs) shows as "Other".
  for (const [label, parts] of Object.entries(detail)) {
    const rest = (lines[label] ?? 0) - Object.values(parts).reduce((a, b) => a + b, 0)
    if (!lines[label]) delete detail[label]
    else if (Math.abs(rest) >= 1) parts.Other = (parts.Other ?? 0) + rest
  }
  s.money += income - expenses
  toCollections(s)
  marginCall(s)
  sweepCash(s)
  sum.income += income
  sum.expenses += expenses
  sum.taxes = (sum.taxes ?? 0) + taxes
  const worth = netWorth(s)
  books.push({ age: s.character.age, lines, ...(Object.keys(detail).length ? { detail } : {}), endCash: s.money, worth })
  s.books = books.slice(-BOOK_YEARS)
  if (isAdult(s) && (income || expenses))
    mail(
      s,
      'Your Bank',
      `Year-end statement, age ${s.character.age}`,
      [`Money in: ${fmtMoney(income)}`, `Money out: ${fmtMoney(expenses)}`, taxes ? `Income tax paid: ${fmtMoney(taxes)}` : null, `Balance: ${fmtMoney(s.money)}`, `Net worth: ${fmtMoney(worth)}`]
        .filter(Boolean)
        .join('\n'),
      s.money < 0 ? 'bad' : 'neutral',
    )
  fameTick(s, rng, worth)
  creditTick(s, worth)
  rivalsTick(s)
  // Owners only matter to someone who could buy in; once handed out, they're kept up to date.
  if (s.character.age >= 18 && (s.sports?.owners || s.money >= 25e6 || (s.sports?.teams.length ?? 0) > 0)) syncTeamOwners(s)
  circleInvite(s, worth)

  const comfort = homeComfort(s) + vacationJoy(s)
  if (comfort) s.stats.happiness = clamp(s.stats.happiness + comfort)

  if (s.money < 0 && s.loans.some((l) => l.kind === 'shark') && !s.scheduled.some((x) => x.eventId === 'shark_visit')) {
    s.scheduled.push({ eventId: 'shark_visit', atAge: s.character.age })
  }
  const owed = Math.max(0, -s.money) + (collectionsOf(s)?.balance ?? 0)
  if (owed > 0 && isAdult(s)) {
    s.stats.happiness = clamp(s.stats.happiness - 4)
    if (s.properties.length && owed > 25_000 && foreclosure(s)) {
      addLog(s, "You couldn't keep up with the bills, so the bank took property to cover your debts.", 'bad')
      s.stats.happiness = clamp(s.stats.happiness - 15)
      s.flags.foreclosed = true
    } else if (owed > 50_000 && (s.flags.bankrupt === undefined || s.character.age - Number(s.flags.bankrupt) >= BANKRUPTCY_COOLDOWN)) {
      addLog(s, `You declared bankruptcy. Your ${fmtMoney(owed)} of debt was wiped out, but your credit is ruined.`, 'bad')
      s.money = 0
      s.loans = s.loans.filter((l) => l.kind !== 'collections')
      s.flags.bankrupt = s.character.age
      s.stats.happiness = clamp(s.stats.happiness - 10)
    } else if (owed > 20_000 && s.home.kind === 'renting' && s.home.rental?.id !== 'rental-studio') {
      rentStarter(s)
      addLog(s, `You were evicted for unpaid bills and moved into a cheap studio. You owe ${fmtMoney(owed)}.`, 'bad')
      s.stats.happiness = clamp(s.stats.happiness - 8)
    } else if (owed >= 1_000) {
      addLog(s, `You're ${fmtMoney(owed)} in debt.`, 'bad')
    }
  }
}

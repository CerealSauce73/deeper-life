import type { CostLines } from './accounting'
import { staffCount } from './business'
import { cloudYear } from './datacenter'
import { gpuYear } from './gpu'
import { campusAuto, campusPowerDelta, syncCampuses } from './campuses'
import { moonBurn } from './moonshot'
import { aum, dryPowder, trackRecord } from './pe'
import type { Rng } from './rng'
import type { Business, BusinessType, GameState, Outcome } from './types'
import { addLog, clamp, fmtMoney } from './util'

// How each industry really works: who you manage, how the money comes in, the numbers that
// decide whether it makes money, one lever that only this industry has, and the one hire that
// matters most (the "lead"). Most numbers are worked out from the books, so they always agree
// with revenue; a few industries carry real state (a bank's lending, a builder's backlog, a
// farm's crop prices, an airline's fuel, a drug company's pipeline, a label's catalog).

export interface LeverOption {
  label: string
  blurb: string
  /** Multiplies revenue. */
  revenue?: number
  /** Multiplies cost of goods. */
  cogs?: number
  /** Multiplies wages. */
  wages?: number
  /** Reputation change a year. */
  rep?: number
}

export interface Lever {
  label: string
  options: Record<string, LeverOption>
  def: string
}

export interface IndustryDef {
  /** Who you manage, in the order of the org chart, with their share of staff. */
  roles: [string, number][]
  money: string
  lead: { title: string; blurb: string }
  lever?: Lever
}

const opt = (label: string, blurb: string, o: Omit<LeverOption, 'label' | 'blurb'> = {}): LeverOption => ({ label, blurb, ...o })

const FOOD_LEVER: Lever = {
  label: 'Menu',
  def: 'normal',
  options: {
    tight: opt('Tight menu', 'Fewer dishes: less waste and faster tickets, a few guests go elsewhere.', { revenue: 0.97, cogs: 0.91 }),
    normal: opt('Normal menu', 'The usual spread.'),
    large: opt('Big menu', 'Something for everyone: more guests, more waste.', {
      revenue: 1.04,
      cogs: 1.09,
    }),
  },
}

export const INDUSTRIES: Record<BusinessType, IndustryDef> = {
  food_truck: {
    roles: [
      ['Cooks', 0.6],
      ['Cashiers', 0.4],
    ],
    money: 'Covers times the average check.',
    lead: { title: 'Head cook', blurb: 'Faster line, less waste.' },
    lever: FOOD_LEVER,
  },
  coffee_shop: {
    roles: [
      ['Store managers', 0.12],
      ['Shift leads', 0.18],
      ['Baristas', 0.7],
    ],
    money: 'Covers times the average check, mostly regulars every morning.',
    lead: {
      title: 'Head of coffee',
      blurb: 'Better drinks bring regulars back.',
    },
    lever: FOOD_LEVER,
  },
  restaurant: {
    roles: [
      ['General managers', 0.06],
      ['Chefs and cooks', 0.34],
      ['Servers and bartenders', 0.45],
      ['Dishwashers and hosts', 0.15],
    ],
    money: 'Covers times the average check.',
    lead: {
      title: 'Executive chef',
      blurb: 'Better food and lower food cost.',
    },
    lever: FOOD_LEVER,
  },
  bar: {
    roles: [
      ['Managers', 0.08],
      ['Bartenders', 0.42],
      ['Security', 0.2],
      ['Servers and barbacks', 0.3],
    ],
    money: 'Drinks, cover charges and bottle service.',
    lead: {
      title: 'Bar director',
      blurb: 'Better drinks and fewer free pours.',
    },
    lever: FOOD_LEVER,
  },
  retail_store: {
    roles: [
      ['Store managers', 0.08],
      ['Buyers', 0.04],
      ['Sales associates', 0.68],
      ['Stockroom', 0.2],
    ],
    money: 'Markup on goods.',
    lead: {
      title: 'Head buyer',
      blurb: 'Buys better, so goods cost less and sell faster.',
    },
    lever: {
      label: 'Inventory',
      def: 'normal',
      options: {
        lean: opt('Lean stock', 'Less money tied up and fewer markdowns, but empty shelves lose sales.', { revenue: 0.95, cogs: 0.97 }),
        normal: opt('Normal stock', 'The usual.'),
        deep: opt('Deep stock', 'Everything in every size. More sales, more markdowns.', { revenue: 1.05, cogs: 1.04 }),
      },
    },
  },
  salon: {
    roles: [
      ['Manager', 0.1],
      ['Stylists', 0.75],
      ['Front desk', 0.15],
    ],
    money: 'Services by appointment, plus product sales.',
    lead: {
      title: 'Lead stylist',
      blurb: 'Keeps the chairs full and clients loyal.',
    },
    lever: {
      label: 'Bookings',
      def: 'walkins',
      options: {
        walkins: opt('Walk-ins and bookings', 'Anyone, anytime.'),
        members: opt('Monthly memberships', 'Clients pay monthly for set visits: steady money, a little less per visit.', { revenue: 0.97, rep: 1 }),
        premium: opt('Appointments only', 'Fewer, richer clients.', {
          revenue: 1.03,
          wages: 1.05,
          rep: 1,
        }),
      },
    },
  },
  gym: {
    roles: [
      ['Manager', 0.08],
      ['Trainers', 0.5],
      ['Front desk', 0.22],
      ['Cleaners', 0.2],
    ],
    money: 'Monthly memberships plus personal training.',
    lead: {
      title: 'Head trainer',
      blurb: 'Classes people keep coming back for.',
    },
    lever: {
      label: 'Memberships',
      def: 'standard',
      options: {
        budget: opt('$10 a month, no frills', 'Lots of members who rarely come.', { revenue: 0.95, wages: 0.85, rep: -1 }),
        standard: opt('Standard', 'The usual mix.'),
        boutique: opt('Boutique classes', 'Fewer members paying a lot, trainers cost more.', { revenue: 1.12, wages: 1.15, rep: 1 }),
      },
    },
  },
  franchise: {
    roles: [
      ['Restaurant managers', 0.1],
      ['Shift leads', 0.15],
      ['Crew', 0.75],
    ],
    money: 'Sales at your restaurants, minus royalties and ad fund fees paid to the brand.',
    lead: {
      title: 'Area director',
      blurb: 'Runs your restaurants by the book.',
    },
    lever: {
      label: 'National promos',
      def: 'join',
      options: {
        join: opt('Join every promo', 'More traffic, thinner margins on the deals.', { revenue: 1.05, cogs: 1.05 }),
        some: opt('Pick and choose', 'Only the promos that pay.'),
        skip: opt('Skip promos', 'Full prices; the brand grumbles.', {
          revenue: 0.96,
          cogs: 0.98,
          rep: -1,
        }),
      },
    },
  },
  construction: {
    roles: [
      ['Project managers', 0.08],
      ['Superintendents', 0.07],
      ['Estimators', 0.03],
      ['Crews', 0.82],
    ],
    money: 'Fixed-price and cost-plus contracts. Revenue follows the backlog of work you have won.',
    lead: {
      title: 'Chief estimator',
      blurb: 'Sharper bids and fewer cost overruns.',
    },
    lever: {
      label: 'Bidding',
      def: 'normal',
      options: {
        selective: opt('Selective', 'Only bid jobs you know well: fewer wins, better margins, few overruns.', { cogs: 0.96 }),
        normal: opt('Normal', 'Bid what fits.'),
        aggressive: opt('Aggressive', 'Bid low to win more work: a bigger backlog, thinner margins, more overruns.', { cogs: 1.04 }),
      },
    },
  },
  real_estate_firm: {
    roles: [
      ['Managing brokers', 0.05],
      ['Agents', 0.8],
      ['Transaction staff', 0.15],
    ],
    money: 'Commissions on sales and leases, split with the agents who close them.',
    lead: {
      title: 'Managing broker',
      blurb: 'Recruits and coaches top agents.',
    },
    lever: {
      label: 'Agent split',
      def: 'mid',
      options: {
        low: opt('60/40 to agents', 'The firm keeps more of each deal, but top agents leave.', { revenue: 0.9, cogs: 0.85 }),
        mid: opt('70/30 to agents', 'The usual split.'),
        high: opt('90/10 to agents', 'Top agents flock in and close more, the firm keeps less.', { revenue: 1.15, cogs: 1.2 }),
      },
    },
  },
  farm: {
    roles: [
      ['Farm manager', 0.06],
      ['Equipment operators', 0.34],
      ['Farm hands', 0.6],
    ],
    money: 'Crops and livestock sold at whatever the market pays at harvest.',
    lead: { title: 'Farm manager', blurb: 'Better yields year after year.' },
    lever: {
      label: 'Selling the harvest',
      def: 'spot',
      options: {
        spot: opt('Sell at harvest', 'Take the market price, good or bad.'),
        forward: opt('Forward contracts', 'Lock in prices before planting: half the price swing, a small discount.', { revenue: 0.98 }),
        insured: opt('Forward plus crop insurance', 'Barely any swing from prices or weather, for a premium.', { revenue: 0.96 }),
      },
    },
  },
  trucking: {
    roles: [
      ['Dispatchers', 0.07],
      ['Drivers', 0.8],
      ['Mechanics', 0.13],
    ],
    money: 'Freight charged by the mile.',
    lead: {
      title: 'Head of dispatch',
      blurb: 'Fewer empty miles between loads.',
    },
    lever: {
      label: 'Freight',
      def: 'mixed',
      options: {
        contract: opt('Contract freight', 'Steady shippers on yearly rates. Less upside in a hot market.', { revenue: 0.97 }),
        mixed: opt('Mixed', 'Contracts plus some spot loads.'),
        spot: opt('Spot market', "Take the best load each day: great when freight is tight, awful when it isn't."),
      },
    },
  },
  car_dealership: {
    roles: [
      ['General manager', 0.04],
      ['Salespeople', 0.4],
      ['Finance office', 0.06],
      ['Service techs', 0.4],
      ['Parts and admin', 0.1],
    ],
    money: 'Thin margins on cars, fat ones on financing and service.',
    lead: {
      title: 'Service director',
      blurb: 'A busy service department pays the rent.',
    },
    lever: {
      label: 'Finance office',
      def: 'normal',
      options: {
        soft: opt('Soft sell', 'Fair loans, happy customers, less profit per car.', { revenue: 0.96, rep: 2 }),
        normal: opt('Normal', 'Warranties and loans on offer.'),
        hard: opt('Hard sell', 'Pushes extended warranties and pricey loans: more profit, angry reviews.', { revenue: 1.06, rep: -3 }),
      },
    },
  },
  auto_shop: {
    roles: [
      ['Shop foreman', 0.06],
      ['Master technicians', 0.3],
      ['Fabricators and welders', 0.16],
      ['Tuners and calibrators', 0.1],
      ['Paint and body', 0.2],
      ['Service writers and parts', 0.18],
    ],
    money: 'Labor hours are the business: a full shop at $160 an hour, plus a markup on parts. Big builds pay best but tie up bays for months.',
    lead: {
      title: 'Shop foreman',
      blurb: 'Keeps the bays full and the comebacks rare.',
    },
    lever: {
      label: 'Focus',
      def: 'mixed',
      options: {
        tuning: opt('Tuning and service', 'Quick jobs: tunes, bolt-ons and repairs. Steady cash, thinner name.', { revenue: 1.03, rep: -1 }),
        mixed: opt('Mixed', 'Some of everything.'),
        builds: opt('Restorations and builds', 'Long, pricey builds for collectors. Slower cash, a bigger name.', { revenue: 0.95, cogs: 1.05, rep: 3 }),
      },
    },
  },
  hotel: {
    roles: [
      ['General manager', 0.02],
      ['Front office', 0.18],
      ['Housekeeping', 0.42],
      ['Food and drink', 0.3],
      ['Maintenance', 0.08],
    ],
    money: 'Rooms plus food and drink.',
    lead: {
      title: 'Director of revenue',
      blurb: 'Prices rooms by the night to fill them at the best rate.',
    },
    lever: {
      label: 'Food and drink',
      def: 'restaurant',
      options: {
        rooms: opt('Rooms only', 'A breakfast room and a vending machine. Lean and simple.', { revenue: 0.85, wages: 0.8, cogs: 0.8 }),
        restaurant: opt('Restaurant and bar', 'The usual.'),
        resort: opt('Full resort', 'Spa, pools, three restaurants. More money per guest, much more staff.', { revenue: 1.2, wages: 1.25, rep: 1 }),
      },
    },
  },
  factory: {
    roles: [
      ['Plant managers', 0.03],
      ['Engineers', 0.07],
      ['Line workers', 0.8],
      ['Quality inspectors', 0.1],
    ],
    money: 'Goods made at volume and sold to stores and other companies.',
    lead: {
      title: 'Plant manager',
      blurb: 'More output from the same lines, fewer defects.',
    },
    lever: {
      label: 'Shifts',
      def: 'two',
      options: {
        one: opt('One shift', 'Machines sit idle at night. Low output, few defects.', { revenue: 0.8, wages: 0.75 }),
        two: opt('Two shifts', 'The usual.'),
        three: opt('Around the clock', 'Every machine running 24/7: more output, tired workers, more defects.', { revenue: 1.18, wages: 1.25, cogs: 1.03, rep: -1 }),
      },
    },
  },
  tech_startup: {
    roles: [
      ['Engineers', 0.45],
      ['Product and design', 0.12],
      ['Sales', 0.22],
      ['Support', 0.13],
      ['Admin', 0.08],
    ],
    money: 'Subscriptions or sales, mostly recurring.',
    lead: {
      title: 'Head of sales',
      blurb: 'Bigger deals and fewer customers leaving.',
    },
    lever: {
      label: 'Business model',
      def: 'subscription',
      options: {
        subscription: opt('Subscriptions', 'People pay monthly.'),
        enterprise: opt('Enterprise sales', 'Big contracts with companies: slower growth, high margins, a big sales team.', { cogs: 0.8, wages: 1.08 }),
        ads: opt('Free with ads', 'Huge user numbers and swingy ad money: fast growth, thin money per user.', { cogs: 1.1 }),
      },
    },
  },
  film_studio: {
    roles: [
      ['Studio executives', 0.05],
      ['Producers', 0.15],
      ['Production crews', 0.6],
      ['Marketing and distribution', 0.2],
    ],
    money: 'Box office, then streaming and TV deals for years.',
    lead: {
      title: 'Head of production',
      blurb: 'Picks the scripts. More hits, fewer flops.',
    },
    lever: {
      label: 'Budgets',
      def: 'mid',
      options: {
        indie: opt('Indie films', 'Cheap films: small wins, small losses.', {
          revenue: 0.85,
          cogs: 0.8,
        }),
        mid: opt('Mid-budget', 'The usual slate.'),
        tentpole: opt('Tentpoles', 'Huge budgets and franchises: giant hits and painful flops.', { revenue: 1.15, cogs: 1.12 }),
      },
    },
  },
  record_label: {
    roles: [
      ['A&R scouts', 0.12],
      ['Marketing', 0.3],
      ['Producers and studio', 0.28],
      ['Royalties and admin', 0.3],
    ],
    money: 'Royalties and streams on new releases and the back catalog.',
    lead: {
      title: 'Head of A&R',
      blurb: 'Signs the next big thing before anyone else.',
    },
    lever: {
      label: 'Artist deals',
      def: 'standard',
      options: {
        distribution: opt('Distribution deals', 'Artists keep most rights: low cost, low share.', { revenue: 0.8, cogs: 0.7, rep: 1 }),
        standard: opt('Standard record deals', 'The label owns the masters.'),
        three60: opt('360 deals', 'A cut of touring and merch too: more money, artists resent it.', { revenue: 1.12, cogs: 1.05, rep: -1 }),
      },
    },
  },
  law_firm: {
    roles: [
      ['Equity partners', 0.1],
      ['Salaried partners', 0.06],
      ['Associates', 0.38],
      ['Paralegals', 0.24],
      ['Secretaries and staff', 0.22],
    ],
    money: 'Billable hours times hourly rates.',
    lead: {
      title: 'Managing partner',
      blurb: 'Brings in the big clients and keeps partners from leaving.',
    },
    lever: {
      label: 'Billable hours target',
      def: 'h1900',
      options: {
        h1700: opt('1,700 hours', 'A sane life: happier associates, less revenue.', { revenue: 0.9, rep: 1 }),
        h1900: opt('1,900 hours', 'Big-firm normal.'),
        h2200: opt('2,200 hours', 'Associates live at the office: more revenue, burnout and turnover.', { revenue: 1.12, wages: 1.04, rep: -1 }),
      },
    },
  },
  accounting_firm: {
    roles: [
      ['Partners', 0.1],
      ['Managers', 0.15],
      ['Seniors', 0.3],
      ['Staff accountants', 0.45],
    ],
    money: 'Audit, tax and advisory fees.',
    lead: {
      title: 'Head of audit quality',
      blurb: 'Catches problems before regulators do.',
    },
    lever: {
      label: 'Audit rigor',
      def: 'standard',
      options: {
        light: opt('Light touch', 'Clients love fast, painless audits. One day a client blows up and regulators come for you.', { revenue: 1.05 }),
        standard: opt('Standard', 'By the book.'),
        strict: opt('Strict', 'Slow and thorough: fewer clients, a spotless name.', { revenue: 0.95, rep: 2 }),
      },
    },
  },
  medical_clinic: {
    roles: [
      ['Medical director', 0.03],
      ['Doctors', 0.22],
      ['Nurses', 0.35],
      ['Medical assistants', 0.2],
      ['Billing and front desk', 0.2],
    ],
    money: 'Visits paid by insurers, government plans and patients.',
    lead: {
      title: 'Medical director',
      blurb: 'Better care and fewer malpractice claims.',
    },
    lever: {
      label: 'Patients',
      def: 'balanced',
      options: {
        medicaid: opt('Mostly Medicaid and Medicare', 'Full waiting rooms, low payments per visit.', { revenue: 0.85, rep: 2 }),
        balanced: opt('Balanced payer mix', 'The usual.'),
        commercial: opt('Private insurance only', 'Fewer patients paying more.', { revenue: 1.08 }),
        concierge: opt('Concierge, cash only', 'A small list of rich patients on yearly fees.', { revenue: 1.15, wages: 1.08, rep: -1 }),
      },
    },
  },
  hedge_fund: {
    roles: [
      ['Portfolio managers', 0.2],
      ['Analysts', 0.45],
      ['Traders', 0.12],
      ['Risk, operations and investor relations', 0.23],
    ],
    money: '2% of assets plus 20% of gains; PMs keep a cut of their book.',
    lead: {
      title: 'Head of investor relations',
      blurb: 'Keeps investors calm and brings in new money.',
    },
  },
  private_equity: {
    roles: [
      ['Managing partners', 0.1],
      ['Deal team', 0.6],
      ['Operating partners', 0.15],
      ['Investor relations and finance', 0.15],
    ],
    money: '2% fees, 20% carry over an 8% hurdle, and selling companies for more than you paid.',
    lead: {
      title: 'Head of portfolio operations',
      blurb: 'Operating partners who make your companies earn more.',
    },
  },
  bank: {
    roles: [
      ['Branch managers', 0.1],
      ['Tellers and bankers', 0.45],
      ['Loan officers', 0.25],
      ['Risk and compliance', 0.1],
      ['Operations', 0.1],
    ],
    money: 'Interest on loans minus interest on deposits, plus fees.',
    lead: {
      title: 'Chief risk officer',
      blurb: 'Fewer bad loans, especially in a downturn.',
    },
    lever: {
      label: 'Lending standards',
      def: 'normal',
      options: {
        tight: opt('Tight', 'Lend only to safe borrowers: smaller loan book, few bad loans.', { revenue: 0.9 }),
        normal: opt('Normal', 'The usual.'),
        loose: opt('Loose', 'Lend to almost anyone: a big loan book and lots of bad loans when the economy turns.', { revenue: 1.12 }),
      },
    },
  },
  airline: {
    roles: [
      ['Pilots', 0.12],
      ['Cabin crew', 0.3],
      ['Mechanics', 0.18],
      ['Airport and ground staff', 0.3],
      ['Network and admin', 0.1],
    ],
    money: 'Tickets and cargo.',
    lead: {
      title: 'Head of network planning',
      blurb: 'Flies the right routes, so planes fly fuller.',
    },
    lever: {
      label: 'Fuel hedging',
      def: 'half',
      options: {
        none: opt('No hedging', 'Pay whatever jet fuel costs this year.'),
        half: opt('Hedge half', 'Lock in half your fuel a year ahead.'),
        full: opt('Hedge almost all', 'Barely feel fuel spikes, but miss out when prices fall. Hedges cost a little.'),
      },
    },
  },
  pharma: {
    roles: [
      ['Scientists', 0.4],
      ['Clinical trial staff', 0.2],
      ['Manufacturing', 0.15],
      ['Sales reps', 0.2],
      ['Regulatory', 0.05],
    ],
    money: 'Drugs sold under patent. When a patent runs out, generics take most of the sales.',
    lead: {
      title: 'Chief scientific officer',
      blurb: 'More drugs make it through each trial phase.',
    },
  },
  media_company: {
    roles: [
      ['Journalists, hosts and producers', 0.45],
      ['Ad sales', 0.18],
      ['Production and engineering', 0.2],
      ['Distribution and subscriptions', 0.09],
      ['Admin', 0.08],
    ],
    money:
      'Advertising sold against the audience, plus carriage fees that cable and streaming bundles pay per subscriber. Shows you make earn while they air and then sit in a library that earns licensing money for years. Sports rights cost a fortune, but they pull viewers and make a channel hard to drop. Print is shrinking, streaming is growing.',
    lead: {
      title: 'Head of ad sales',
      blurb: 'Sells the audience for more: higher ad rates across every outlet.',
    },
    lever: {
      label: 'Content spending',
      def: 'normal',
      options: {
        lean: opt('Lean newsroom', 'Fewer reporters and cheaper shows. Cheaper to run, but quality slips every year.', { cogs: 0.85, wages: 0.9 }),
        normal: opt('Normal budget', 'Enough to keep quality where it is, give or take.'),
        prestige: opt('Prestige content', 'Star hosts, big investigations, expensive shows. Costs more and quality climbs.', { cogs: 1.2, wages: 1.1, rep: 1 }),
      },
    },
  },
  insurance: {
    roles: [
      ['Underwriters', 0.2],
      ['Claims adjusters', 0.3],
      ['Actuaries', 0.06],
      ['Agents and broker relations', 0.24],
      ['Investments', 0.04],
      ['Admin and IT', 0.16],
    ],
    money: 'Premiums up front, claims paid later. In between it invests the float, the way Berkshire Hathaway does. Profit is premiums minus claims and costs, plus investment income.',
    lead: {
      title: 'Chief actuary',
      blurb: 'Prices risk better: fewer claims for the premiums you take in.',
    },
    lever: {
      label: 'Underwriting',
      def: 'balanced',
      options: {
        cautious: opt('Cautious', 'Turn down risky customers. Fewer policies, but a lower loss ratio.', { revenue: 0.9, cogs: 0.9 }),
        balanced: opt('Balanced', 'Write a normal book of business.'),
        aggressive: opt('Aggressive', 'Grow fast by underpricing rivals. More premiums now, more claims later.', { revenue: 1.12, cogs: 1.12, rep: -1 }),
      },
    },
  },
  logistics: {
    roles: [
      ['Drivers', 0.38],
      ['Warehouse workers', 0.38],
      ['Dispatch and network planning', 0.08],
      ['Mechanics', 0.06],
      ['Sales and customer service', 0.05],
      ['Admin', 0.05],
    ],
    money: 'Shippers pay per package and per pallet. Volume follows the economy and online shopping; peak season makes the year.',
    lead: {
      title: 'Head of network operations',
      blurb: 'Routes everything through the right hubs: fewer empty trucks and late packages.',
    },
    lever: {
      label: 'Network',
      def: 'mixed',
      options: {
        light: opt('Asset-light', 'Broker loads to partner carriers. Fewer staff and trucks, but you pay their margin.', { cogs: 1.08, wages: 0.8 }),
        mixed: opt('Mixed', 'Own the hubs and some trucks, hire the rest.'),
        owned: opt('Own the network', 'Your own trucks, planes and hubs. Cheaper per package, more staff and more on time.', { cogs: 0.93, wages: 1.07, rep: 1 }),
      },
    },
  },
  oil_gas: {
    roles: [
      ['Field crews and roughnecks', 0.5],
      ['Engineers and geologists', 0.2],
      ['Land and royalties', 0.06],
      ['Safety and environment', 0.08],
      ['Trading and marketing', 0.04],
      ['Admin', 0.12],
    ],
    money: 'Barrels sold at whatever oil is worth this year, minus lifting costs and royalties to landowners. Wells deplete, so you keep drilling to stand still.',
    lead: {
      title: 'Head of exploration',
      blurb: 'Finds better rock: more oil per well for the same money.',
    },
    lever: {
      label: 'Price hedging',
      def: 'half',
      options: {
        none: opt('No hedging', 'Sell at whatever oil fetches this year: booms and busts in full.'),
        half: opt('Hedge half', 'Lock in a price for half next year’s output.'),
        full: opt('Hedge almost all', 'Barely feel price swings, but miss out on spikes. Hedges cost a little.'),
      },
    },
  },
  game_studio: {
    roles: [
      ['Programmers', 0.35],
      ['Artists and animators', 0.28],
      ['Designers and writers', 0.12],
      ['QA testers', 0.12],
      ['Producers', 0.06],
      ['Marketing and community', 0.07],
    ],
    money: 'Game sales and in-game purchases. Steam, PlayStation, Xbox, Apple and Google keep 30% of every sale. A hit keeps selling for years.',
    lead: {
      title: 'Creative director',
      blurb: 'Picks and shapes the games: more hits, fewer flops.',
    },
    lever: {
      label: 'What you make',
      def: 'mid',
      options: {
        indie: opt('Small indie games', 'Small teams and small budgets: smaller hits and smaller flops.', { revenue: 0.85, cogs: 0.8, wages: 0.9 }),
        mid: opt('Mid-size games', 'A steady slate of solid releases.'),
        aaa: opt('AAA blockbusters', 'Five-year, nine-figure games: giant hits and painful flops.', { revenue: 1.15, cogs: 1.2, wages: 1.08 }),
        live: opt('Live service', 'One game you keep updating and selling skins in. Steadier, and a hit keeps paying.', { revenue: 0.95 }),
      },
    },
  },
  automaker: {
    roles: [
      ['Assembly line workers', 0.62],
      ['Engineers and designers', 0.14],
      ['Quality and testing', 0.07],
      ['Supply chain and purchasing', 0.06],
      ['Dealer relations and sales', 0.05],
      ['Admin', 0.06],
    ],
    money: 'Cars and trucks sold to dealers. Trucks and SUVs carry the profit; small cars barely break even. Parts and financing add steady money.',
    lead: {
      title: 'Head of manufacturing',
      blurb: 'Runs the plants: fewer defects and less waste per car.',
    },
    lever: {
      label: 'Lineup',
      def: 'balanced',
      options: {
        trucks: opt('Trucks and SUVs', 'Big margins on big vehicles. Hurt when gas prices spike.', { revenue: 1.08, cogs: 0.97 }),
        balanced: opt('Balanced', 'A bit of everything.'),
        ev: opt('Go electric', 'Battery costs eat the margin now; the brand gets a lift.', { cogs: 1.08, rep: 1 }),
      },
    },
  },
  telecom: {
    roles: [
      ['Network engineers and technicians', 0.34],
      ['Store and sales staff', 0.26],
      ['Customer care', 0.24],
      ['IT and billing', 0.08],
      ['Admin', 0.08],
    ],
    money: 'Monthly phone and internet plans: millions of subscribers paying about $50 a month. Losing customers (churn) is the enemy; the network is the moat.',
    lead: {
      title: 'Chief network officer',
      blurb: 'Better coverage for the money: fewer customers leave.',
    },
    lever: {
      label: 'Network spending',
      def: 'normal',
      options: {
        harvest: opt('Harvest', 'Spend the minimum on the network. Cheaper, but more customers leave each year.', { cogs: 0.9, rep: -1 }),
        normal: opt('Normal', 'Keep up with traffic.'),
        build: opt('Build out 5G and fiber', 'Spend ahead of demand. Costs more now; customers stay and pay more.', { revenue: 1.03, cogs: 1.12, rep: 1 }),
      },
    },
  },
  brewery: {
    roles: [
      ['Brewers and cellar staff', 0.3],
      ['Packaging line', 0.25],
      ['Taproom staff', 0.15],
      ['Sales reps and distribution', 0.18],
      ['Admin', 0.12],
    ],
    money: 'Beer sold to distributors (who sell to stores and bars) plus pints in the taproom. Federal and state excise taxes, malt, hops and aluminum cans eat a big slice.',
    lead: {
      title: 'Brewmaster',
      blurb: 'Better recipes and consistency: more awards, fewer dumped batches.',
    },
    lever: {
      label: 'Lineup',
      def: 'core',
      options: {
        craft: opt('Craft and small batch', 'IPAs, sours and seasonals. Higher prices and a loyal following, but smaller volume.', { revenue: 0.92, cogs: 1.05, rep: 1 }),
        core: opt('Core lineup', 'A few flagship beers in every store.'),
        lager: opt('Mass-market lager', 'Cheap, light and everywhere. Huge volume, thin margins, no awards.', { revenue: 1.12, cogs: 0.94, rep: -1 }),
      },
    },
  },
  defense: {
    roles: [
      ['Engineers', 0.32],
      ['Production and assembly', 0.38],
      ['Program managers', 0.08],
      ['Test and quality', 0.08],
      ['Security and compliance', 0.06],
      ['Admin and government relations', 0.08],
    ],
    money: 'Long government contracts for weapons, vehicles, ships and electronics, plus spare parts and upgrades for decades. Exports need State Department approval. Backlog is years deep.',
    lead: {
      title: 'Head of government programs',
      blurb: 'Wins more competitions and keeps programs on schedule.',
    },
    lever: {
      label: 'Contract mix',
      def: 'mixed',
      options: {
        cost_plus: opt('Cost-plus', 'The government pays your costs plus a fee. Safe, but margins are capped.', { cogs: 1.03 }),
        mixed: opt('Mixed', 'Some cost-plus, some fixed-price.'),
        fixed: opt('Fixed-price', 'Bid a set price. Fat margins when you deliver on budget, big losses when you don’t.', { cogs: 0.95 }),
      },
    },
  },
  cloud: {
    roles: [
      ['Software engineers', 0.38],
      ['Data center technicians', 0.24],
      ['Network and security', 0.12],
      ['Sales and solutions architects', 0.16],
      ['Admin', 0.1],
    ],
    money:
      'Customers rent servers, storage and AI chips by the hour. The data centers cost billions up front; once they fill up, each extra customer is mostly profit. Power and chips are the big costs.',
    lead: {
      title: 'Head of infrastructure',
      blurb: 'Packs more customers onto the same hardware and keeps outages rare.',
    },
    lever: {
      label: 'Pricing',
      def: 'balanced',
      options: {
        undercut: opt('Undercut the giants', 'Cheaper than the big clouds. Customers pour in, margins are thin.', { cogs: 1.06 }),
        balanced: opt('Balanced', 'Market prices.'),
        enterprise: opt('Enterprise contracts', 'Big multi-year deals with banks and governments. Higher prices, slower growth.', { revenue: 1.05 }),
      },
    },
  },
  space: {
    roles: [
      ['Engineers', 0.45],
      ['Technicians and production', 0.3],
      ['Launch and mission operations', 0.1],
      ['Admin', 0.15],
    ],
    money: 'Almost nothing until a rocket works. Then launch contracts, NASA and the Pentagon, and later satellite internet.',
    lead: { title: 'Chief engineer', blurb: 'Better odds on every milestone.' },
  },
  fusion: {
    roles: [
      ['Physicists', 0.35],
      ['Engineers', 0.35],
      ['Technicians', 0.2],
      ['Admin', 0.1],
    ],
    money: 'No sales for years. Government research deals once you show net energy, then power plants sold to utilities.',
    lead: { title: 'Chief scientist', blurb: 'Better odds on every milestone.' },
  },
  ai_lab: {
    roles: [
      ['Research scientists', 0.35],
      ['Engineers', 0.35],
      ['Product and sales', 0.18],
      ['Admin', 0.12],
    ],
    money: 'API customers, enterprise deals and subscriptions. Training runs and chips cost far more than they bring in for years.',
    lead: { title: 'Chief scientist', blurb: 'Better odds on every milestone.' },
  },
  quantum: {
    roles: [
      ['Physicists', 0.4],
      ['Engineers', 0.35],
      ['Admin', 0.25],
    ],
    money: 'Cloud access sold to labs and government contracts, until a machine solves real problems.',
    lead: { title: 'Chief scientist', blurb: 'Better odds on every milestone.' },
  },
  biotech: {
    roles: [
      ['Scientists', 0.45],
      ['Clinical staff', 0.25],
      ['Manufacturing', 0.15],
      ['Admin', 0.15],
    ],
    money: 'Partnerships with big pharma while trials run, then drug sales once the FDA approves.',
    lead: { title: 'Chief scientific officer', blurb: 'More drugs make it through trials.' },
  },
  f1_team: {
    roles: [
      ['Engineers and designers', 0.45],
      ['Factory and composites', 0.25],
      ['Race team and pit crew', 0.1],
      ['Commercial and marketing', 0.1],
      ['Admin', 0.1],
    ],
    money: 'Prize money by constructors’ position, a title sponsor and partners, and a team value that grows with the sport.',
    lead: { title: 'Team principal', blurb: 'Runs race weekends and the factory; set in the F1 panel.' },
  },
}

// ---------- Helpers ----------

export const leverOf = (b: Business): string | undefined => {
  const lv = INDUSTRIES[b.type].lever
  if (!lv) return undefined
  const v = b.model?.lever
  return v && lv.options[v] ? v : lv.def
}
const option = (b: Business): Partial<LeverOption> => {
  const lv = INDUSTRIES[b.type].lever
  return lv ? lv.options[leverOf(b)!] : {}
}
const lead = (b: Business) => b.execs.lead?.skill ?? 0

/** What a business carries for its industry: the lever and any running numbers. */
export interface Model {
  lever?: string
  /** Bank: loans written off last year. */
  badLoans?: number
  /** Construction: years of work already won. */
  backlog?: number
  overrun?: number
  /** Farm: crop prices against normal. */
  crop?: number
  /** Airline: jet fuel against normal. */
  fuel?: number
  /** Record label: steady yearly income from old hits, against one location's revenue. */
  catalog?: number
  /** Accounting: a client's collapse on your watch. */
  scandal?: number
  /** Clinic: malpractice paid last year. */
  malpractice?: number
  pipeline?: Program[]
  drugs?: Drug[]
  /** Film/label: last few releases, true for a hit. */
  hits?: boolean[]
  /** Staff are unionized: about 5% higher pay. */
  union?: boolean
  /** Barred from buying competitors until this age (antitrust settlement). */
  noDeals?: number
  /** Oil & gas: oil price against normal. */
  oil?: number
  /** Insurance: catastrophe claims last year. */
  cat?: number
  /** Oil & gas: spill cleanup last year. */
  spill?: number
  /** Automaker: recall cost last year. */
  recall?: number
  /** Defense: government spending against normal. */
  budget?: number
  /** Brewery/defense: a lost program or bad batch last year. */
  setback?: number
}

export interface Program {
  name: string
  phase: 1 | 2 | 3 | 4
  years: number
  /** What it treats, e.g. "Cancer immunotherapy". */
  area?: string
}
export interface Drug {
  name: string
  /** Sales at list price, in $3M units. */
  peak: number
  sales: number
  years: number
  patent: number
  area?: string
  /** How you price it. List price is what the industry charges. */
  price?: DrugPrice
  /** Patients treated since launch. */
  helped?: number
}

export type DrugPrice = 'list' | 'fair' | 'cost'
/**
 * Pricing a drug. Cost-plus works like Mark Cuban's Cost Plus Drugs: what it costs to make plus 15%.
 * rev = revenue against list price (more patients can afford it, so it's not as low as the price cut);
 * reach = patients treated against list price.
 */
export const DRUG_PRICES: Record<DrugPrice, { label: string; rev: number; reach: number; blurb: string }> = {
  list: { label: 'List price', rev: 1, reach: 1, blurb: 'What the industry charges. Insurers ration it and some patients go without.' },
  fair: { label: 'Fair price (about half)', rev: 0.65, reach: 1.3, blurb: 'Half the list price. More insurers cover it and more patients get it.' },
  cost: { label: 'At cost plus 15%', rev: 0.25, reach: 1.7, blurb: 'Like Cost Plus Drugs: manufacturing cost plus 15%. Little profit, almost everyone who needs it gets it.' },
}
const AREAS = ['Cancer immunotherapy', 'Targeted cancer therapy', 'Diabetes', 'Heart disease', 'Rare disease', 'Autoimmune', 'Infectious disease', "Alzheimer's", 'Obesity', 'Mental health']
/** Lifesaving areas count for more with the public. */
const areaWeight = (area?: string) => (area && /cancer|rare|alzheimer/i.test(area) ? 1.5 : 1)
/** Patients a year per $3M of list-price sales: specialty drugs cost far more per patient. */
const perUnit = (area?: string) => (area && /cancer|rare|alzheimer/i.test(area) ? 25 : 400)
export const drugRevenue = (d: Drug) => d.sales * DRUG_PRICES[d.price ?? 'list'].rev
export const drugPatients = (d: Drug) => Math.round(d.sales * DRUG_PRICES[d.price ?? 'list'].reach * perUnit(d.area))

export const modelOf = (b: Business): Model => (b.model ??= {})

// ---------- The year's numbers ----------

/** Multiplies revenue for the industry's lever, running numbers and lead. */
export function industryRevenue(s: GameState, b: Business, rng: Rng): number {
  const m = modelOf(b)
  let r = (option(b).revenue ?? 1) * (1 + lead(b) / 2500)
  switch (b.type) {
    case 'construction':
      m.backlog ??= 1
      r *= 0.6 + 0.4 * Math.min(1.25, m.backlog)
      break
    case 'farm': {
      m.crop ??= 1
      const hedge = leverOf(b) === 'spot' ? 1 : leverOf(b) === 'forward' ? 0.5 : 0.15
      r *= 1 + (m.crop - 1) * hedge
      break
    }
    case 'trucking': {
      // Freight rates follow the economy; the spot market feels it most.
      const swing = leverOf(b) === 'spot' ? 2.2 : leverOf(b) === 'mixed' ? 1 : 0.3
      r *= Math.max(0.6, 1 + s.market.change * swing)
      break
    }
    case 'record_label':
      m.catalog ??= 0
      r *= 1 + m.catalog / Math.max(1, b.locations)
      break
    case 'tech_startup':
      if (leverOf(b) === 'ads') r *= rng.float(0.88, 1.15)
      break
    case 'insurance':
      // Investment income on the float: about 80% of a year's premiums, earning bond yields plus the market.
      r *= 1 + 0.8 * Math.max(-0.05, 0.04 + s.market.change * 0.3)
      break
    case 'logistics':
      r *= Math.max(0.7, 1 + s.market.change * 0.6)
      break
    case 'oil_gas': {
      m.oil ??= 1
      const lv = leverOf(b)
      const exposure = lv === 'none' ? 1 : lv === 'half' ? 0.5 : 0.15
      r *= 1 + (m.oil - 1) * exposure
      break
    }
    case 'game_studio':
      m.catalog ??= 0
      r *= 1 + m.catalog / Math.max(1, b.locations)
      break
    case 'defense':
      // Defense budgets move slowly, with wars and tensions pushing them up.
      m.budget ??= 1
      r *= m.budget
      break
    case 'telecom':
      // Churn: harvesting the network loses customers every year, building keeps them.
      r *= leverOf(b) === 'harvest' ? 0.98 : 1
      break
  }
  return r
}

/** Adjusts the year's costs for the industry. */
export function industryCosts(s: GameState, b: Business, rng: Rng, lines: CostLines) {
  const o = option(b)
  const m = modelOf(b)
  const k = lead(b)
  lines.cogs = Math.round(lines.cogs * (o.cogs ?? 1) * (1 - k / 4000))
  lines.wages = Math.round(lines.wages * (o.wages ?? 1) * (m.union ? 1.05 : 1))
  const extra = (n: number) => (lines.cogs += Math.max(0, Math.round(n)))
  switch (b.type) {
    case 'bank': {
      // Bad loans: a share of the loan book written off each year, many more when the economy shrinks.
      const rate = (leverOf(b) === 'tight' ? 0.002 : leverOf(b) === 'loose' ? 0.009 : 0.004) * Math.max(0.5, 1 - s.market.change * 6) * (1 - k / 200)
      m.badLoans = Math.round(bankLoans(b, lines.revenue) * rate)
      extra(m.badLoans)
      break
    }
    case 'airline': {
      // Fuel is about a quarter of revenue at normal prices.
      m.fuel ??= 1
      const lv = leverOf(b)
      const exposure = lv === 'none' ? 1 : lv === 'half' ? 0.5 : 0.15
      extra(lines.revenue * 0.25 * (m.fuel - 1) * exposure + (lv === 'full' ? lines.revenue * 0.004 : 0))
      break
    }
    case 'construction': {
      const odds = (leverOf(b) === 'aggressive' ? 0.25 : leverOf(b) === 'selective' ? 0.06 : 0.12) * (1 - k / 150)
      m.overrun = rng.chance(odds) ? Math.round(lines.revenue * rng.float(0.02, 0.07)) : 0
      extra(m.overrun)
      break
    }
    case 'medical_clinic': {
      m.malpractice = rng.chance(0.15 * (1 - k / 150) * (b.staffing === 'lean' ? 1.5 : 1)) ? Math.round(lines.revenue * rng.float(0.02, 0.08)) : 0
      extra(m.malpractice + lines.revenue * 0.02)
      break
    }
    case 'accounting_firm': {
      const odds = leverOf(b) === 'light' ? 0.06 : leverOf(b) === 'strict' ? 0 : 0.015
      m.scandal = rng.chance(odds * (1 - k / 150)) ? Math.round(lines.revenue * rng.float(0.05, 0.15)) : 0
      extra(m.scandal)
      break
    }
    case 'insurance': {
      // Hurricanes, wildfires and floods: a bad year can wipe out the underwriting profit.
      const hit = rng.chance(0.14) ? rng.float(0.08, 0.3) : 0
      m.cat = Math.round(lines.revenue * hit * (leverOf(b) === 'cautious' ? 0.7 : leverOf(b) === 'aggressive' ? 1.25 : 1) * (1 - k / 300))
      extra(m.cat)
      break
    }
    case 'oil_gas': {
      if (leverOf(b) === 'full') extra(lines.revenue * 0.006)
      m.spill = rng.chance(0.03 * (b.staffing === 'lean' ? 1.6 : 1)) ? Math.round(lines.revenue * rng.float(0.05, 0.2)) : 0
      extra(m.spill)
      break
    }
    case 'brewery': {
      // A contaminated batch dumped, or a barley and aluminum price spike.
      m.setback = rng.chance(0.1 * (1 - k / 200)) ? Math.round(lines.revenue * rng.float(0.02, 0.06)) : 0
      extra(m.setback)
      break
    }
    case 'cloud': {
      // Its data centers cap what it can sell, and empty halls still cost money.
      // Campuses first: halls that finished and got power add capacity and GPU room.
      syncCampuses(s, b)
      cloudYear(s, b, lines)
      // Regular cloud halls pay their campus's electricity: cheap hydro saves, Singapore costs.
      lines.cogs += campusPowerDelta(s, b)
      campusAuto(s, b)
      // GPU clusters: contracts, your AI lab and hourly rental, limited by power.
      const g = gpuYear(s, b, rng, moonBurn)
      lines.revenue += g.revenue
      lines.cogs += g.cogs
      if (g.interest) lines.interest = (lines.interest ?? 0) + g.interest
      // An outage means service credits to customers.
      m.setback = rng.chance(0.07 * (1 - k / 200)) ? Math.round(lines.revenue * rng.float(0.01, 0.04)) : 0
      extra(m.setback)
      break
    }
    case 'defense': {
      // Fixed-price programs overrun more often; cost-plus barely ever.
      const odds = leverOf(b) === 'fixed' ? 0.18 : leverOf(b) === 'cost_plus' ? 0.02 : 0.08
      m.setback = rng.chance(odds * (1 - k / 200)) ? Math.round(lines.revenue * rng.float(0.03, 0.1)) : 0
      extra(m.setback)
      break
    }
    case 'automaker': {
      // Trucks and SUVs sell less when fuel spikes.
      m.recall = rng.chance(0.1 * (1 - k / 200)) ? Math.round(lines.revenue * rng.float(0.005, 0.03)) : 0
      extra(m.recall)
      break
    }
    case 'retail_store':
      // Shrink: theft and damage. Thin staff and no loss-prevention lead mean more of it.
      extra(lines.revenue * (0.016 + (b.staffing === 'lean' ? 0.005 : 0) - k / 20000))
      break
  }
}

/** After the books close: prices move, backlogs change, hits add to the catalog. */
export function industryTick(s: GameState, b: Business, rng: Rng) {
  const m = modelOf(b)
  const o = option(b)
  if (o.rep) b.reputation = clamp(b.reputation + o.rep)
  switch (b.type) {
    case 'construction': {
      const won =
        (leverOf(b) === 'aggressive' ? 1.25 : leverOf(b) === 'selective' ? 0.85 : 1.05) *
        (0.7 + b.reputation / 170) *
        Math.max(0.5, 1 + s.market.change * 1.5) *
        rng.float(0.75, 1.25) *
        (1 + lead(b) / 500)
      // A builder with a full order book bids less.
      const was = m.backlog ?? 1
      m.backlog = Math.max(0.1, Math.min(3, was - 1 + won * Math.max(0.3, 1.4 - 0.4 * was)))
      if (m.overrun) addLog(s, `A job at ${b.name} ran over budget by ${fmtMoney(m.overrun)}.`, 'bad')
      break
    }
    case 'farm':
      m.crop = Math.max(0.6, Math.min(1.6, 1 + ((m.crop ?? 1) - 1) * 0.5 + rng.float(-0.18, 0.2)))
      break
    case 'airline':
      m.fuel = Math.max(0.6, Math.min(1.8, 1 + ((m.fuel ?? 1) - 1) * 0.6 + rng.float(-0.18, 0.2)))
      break
    case 'oil_gas':
      // Oil swings hard and drifts back toward normal: 2014 and 2020 were busts, 2008 and 2022 booms.
      m.oil = Math.max(0.45, Math.min(1.9, 1 + ((m.oil ?? 1) - 1) * 0.55 + rng.float(-0.28, 0.3)))
      if (m.spill) {
        b.reputation = clamp(b.reputation - 10)
        addLog(s, `A well blowout at ${b.name} spilled oil. Cleanup and fines cost ${fmtMoney(m.spill)}.`, 'bad')
      }
      break
    case 'insurance':
      if (m.cat) addLog(s, `A major catastrophe hit ${b.name}'s policyholders: ${fmtMoney(m.cat)} in extra claims.`, 'bad')
      break
    case 'automaker':
      if (m.recall) {
        b.reputation = clamp(b.reputation - 4)
        addLog(s, `${b.name} recalled a model over a safety defect. Fixes cost ${fmtMoney(m.recall)}.`, 'bad')
      }
      if (leverOf(b) === 'trucks' && (s.market.change ?? 0) < -0.1) b.reputation = clamp(b.reputation - 1)
      break
    case 'cloud':
      if (m.setback) {
        b.reputation = clamp(b.reputation - 3)
        addLog(s, `${b.name} had a major outage. Service credits to customers cost ${fmtMoney(m.setback)}.`, 'bad')
      }
      break
    case 'brewery':
      if (m.setback) addLog(s, `${b.name} dumped a contaminated batch and paid up for barley and cans: ${fmtMoney(m.setback)}.`, 'bad')
      break
    case 'defense': {
      // Budgets drift and occasionally jump when conflicts break out.
      const shock = rng.chance(0.08) ? rng.float(0.08, 0.2) : 0
      m.budget = Math.max(0.8, Math.min(1.5, 1 + ((m.budget ?? 1) - 1) * 0.85 + rng.float(-0.03, 0.04) + shock))
      if (shock) addLog(s, `A new conflict abroad pushed defense budgets up. Orders at ${b.name} are climbing.`, 'good')
      if (m.setback) {
        b.reputation = clamp(b.reputation - 4)
        addLog(s, `A ${leverOf(b) === 'fixed' ? 'fixed-price' : ''} program at ${b.name} ran over budget by ${fmtMoney(m.setback)}. Congress wants answers.`.replace('A  ', 'A '), 'bad')
      }
      break
    }
    case 'game_studio':
      // Old games keep selling, slower every year; live-service games hold up better.
      m.catalog = Math.max(0, (m.catalog ?? 0) * (leverOf(b) === 'live' ? 0.96 : 0.88))
      break
    case 'record_label':
      // Old hits keep streaming but fade.
      m.catalog = Math.max(0, (m.catalog ?? 0) * 0.93)
      break
    case 'accounting_firm':
      if (m.scandal) {
        b.reputation = clamp(b.reputation - 12)
        addLog(s, `A client audited by ${b.name} turned out to be a fraud. Regulators fined the firm and some clients left.`, 'bad')
      }
      break
    case 'medical_clinic':
      if (m.malpractice) addLog(s, `${b.name} settled a malpractice claim for ${fmtMoney(m.malpractice)}.`, 'bad')
      break
  }
}

/** A hit album keeps paying as part of the label's back catalog. */
export function recordHit(b: Business, hit: boolean) {
  const m = modelOf(b)
  m.hits = [...(m.hits ?? []), hit].slice(-8)
  if (hit && b.type === 'record_label') m.catalog = (m.catalog ?? 0) + 0.15 * Math.sqrt(b.locations)
  if (hit && b.type === 'game_studio') m.catalog = (m.catalog ?? 0) + (leverOf(b) === 'live' ? 0.3 : 0.12) * Math.sqrt(b.locations)
}

/** Film and label budgets change how big a hit or flop is. */
export function hitSpread(b: Business): number {
  const v = leverOf(b)
  return v === 'tentpole' || v === 'three60' || v === 'aaa' ? 1.4 : v === 'indie' || v === 'distribution' ? 0.6 : v === 'live' ? 0.8 : 1
}

/** Startups grow faster or slower by business model. */
export function modelGrowth(b: Business): number {
  if (b.type === 'cloud') return leverOf(b) === 'undercut' ? 0.05 : leverOf(b) === 'enterprise' ? -0.02 : 0.02
  if (b.type !== 'tech_startup') return 0
  const v = leverOf(b)
  return v === 'ads' ? 0.04 : v === 'enterprise' ? -0.03 : 0
}

// ---------- Bank ----------

const LDR: Record<string, number> = { tight: 0.7, normal: 0.82, loose: 0.95 }
/** Loans earn about 5% after paying depositors; fees are a fifth of revenue. */
export const bankLoans = (b: Business, revenue = b.lastYear.revenue) => Math.round((Math.max(0, revenue) * 0.8) / 0.05)
export const bankDeposits = (b: Business) => Math.round(bankLoans(b) / (LDR[leverOf(b) ?? 'normal'] ?? 0.82))
/** Most of the loan book is mortgages, which count for less than business loans. */
const RISK_WEIGHT = 0.4
/** Regulators want capital of at least 8% of risk-weighted loans. */
export const bankCapitalNeed = (b: Business) => Math.round(bankLoans(b) * RISK_WEIGHT * 0.08)
export const capitalRatio = (b: Business) => {
  const rwa = bankLoans(b) * RISK_WEIGHT
  return rwa > 0 ? Math.max(0, b.cash) / rwa : 1
}

// ---------- Pharma ----------

const PHASE: Record<number, { label: string; years: number; odds: number }> = {
  1: { label: 'Phase 1', years: 1, odds: 0.52 },
  2: { label: 'Phase 2', years: 2, odds: 0.29 },
  3: { label: 'Phase 3', years: 2, odds: 0.58 },
  4: { label: 'Filed', years: 1, odds: 0.9 },
}
export const phaseLabel = (p: number) => PHASE[p].label
const PATENT = 10
const SYL1 = ['Zor', 'Vel', 'Lum', 'Cal', 'Ner', 'Trav', 'Oxa', 'Bri', 'Fen', 'Dap', 'Rix', 'Sel', 'Myr', 'Quin', 'Pral']
const SYL2 = ['ivir', 'umab', 'axin', 'oprin', 'etide', 'oxil', 'astat', 'imod', 'afen', 'ozide', 'icor', 'enza']
const drugName = (rng: Rng) => `${rng.pick(SYL1)}${rng.pick(SYL2)}`

/** Sets up the pipeline the first time. An old company's drugs become one older product line. */
export function pharmaModel(b: Business): Model {
  const m = modelOf(b)
  if (!m.drugs) {
    m.drugs =
      b.scale > 1.5
        ? [
            {
              name: 'Existing products',
              peak: b.scale - 1,
              sales: b.scale - 1,
              years: 5,
              patent: 6,
            },
          ]
        : []
    // A new company starts with a few compounds licensed from universities.
    m.pipeline =
      b.scale > 1.5
        ? []
        : [
            { name: 'Licensed compound A', phase: 2, years: 0 },
            { name: 'Licensed compound B', phase: 1, years: 0 },
            { name: 'Licensed compound C', phase: 1, years: 0 },
          ]
  }
  return m
}

/** Runs trials, launches drugs, and lets patents run out. Sets the company's size from what it sells. */
export function pharmaYear(s: GameState, b: Business, rng: Rng, sk: number, boost: number) {
  const m = pharmaModel(b)
  const age = s.character.age - b.founded
  const rnd = b.ops?.rnd ?? 0.05
  // Bigger companies and bigger research budgets start more programs.
  const starts = (2 + Math.sqrt(b.scale) / 3 + rnd * 20) * (age >= 1 ? 1 : 0.5)
  for (let i = 0; i < Math.floor(starts) + (rng.chance(starts % 1) ? 1 : 0); i++) m.pipeline!.push({ name: drugName(rng), phase: 1, years: 0, area: rng.pick(AREAS) })
  m.pipeline = m.pipeline!.slice(-60)
  const edge = (sk - 50) / 400 + lead(b) / 1000 + boost
  let approved = 0
  let failed = 0
  let blockbuster = false
  for (const p of [...m.pipeline!]) {
    p.years += 1
    if (p.years < PHASE[p.phase].years) continue
    if (!rng.chance(Math.min(0.95, PHASE[p.phase].odds + edge))) {
      m.pipeline = m.pipeline!.filter((x) => x !== p)
      if (p.phase >= 3) failed += 1
      continue
    }
    if (p.phase < 4) {
      p.phase = (p.phase + 1) as Program['phase']
      p.years = 0
      continue
    }
    m.pipeline = m.pipeline!.filter((x) => x !== p)
    const peak = rng.weighted([
      { item: 30, weight: 60 },
      { item: 80, weight: 30 },
      { item: 300, weight: 10 },
    ])!
    m.drugs!.push({
      name: p.name,
      peak,
      sales: peak * 0.3,
      years: 0,
      patent: PATENT,
      area: p.area,
    })
    approved += 1
    if (peak >= 300) {
      blockbuster = true
      addLog(s, `${b.name} has a blockbuster: regulators approved ${p.name}, which could sell over $1 billion a year.`, 'good')
    }
  }
  // Sales ramp up to peak over a few years, then generics take them once the patent runs out.
  for (const d of m.drugs!) {
    d.years += 1
    d.patent -= 1
    if (d.patent >= 0) d.sales = Math.min(d.peak, d.sales + d.peak * 0.25)
    else d.sales *= d.patent === -1 ? 0.2 : 0.5
    if (d.patent === 0 && d.sales > 20) addLog(s, `${d.name}'s patent at ${b.name} runs out this year. Generics will take most of its sales.`, 'bad')
  }
  m.drugs = m.drugs!.filter((d) => d.sales >= 0.5)
  b.scale = Math.min(Math.max(20_000, b.scale), 1 + m.drugs.reduce((sum, d) => sum + drugRevenue(d), 0))
  // Patients reached, and what the public thinks of how you price.
  let lift = 0
  for (const d of m.drugs) {
    d.helped = (d.helped ?? 0) + drugPatients(d)
    if (d.patent < 0) continue
    if (d.price === 'cost') lift += Math.min(3, 1 + d.sales / 100) * areaWeight(d.area)
    else if (d.price === 'fair') lift += 0.5 * areaWeight(d.area)
  }
  if (lift && b.ceo) {
    s.renown.image = clamp(s.renown.image + Math.min(6, Math.round(lift)))
    b.reputation = clamp(b.reputation + Math.min(4, Math.round(lift / 2)))
  }
  if (approved) {
    b.reputation = clamp(b.reputation + 10 + approved * 3)
    if (!blockbuster)
      addLog(s, approved === 1 ? `Regulators approved a new drug from ${b.name}. Sales are about to take off.` : `Regulators approved ${approved} new drugs from ${b.name} this year.`, 'good')
    s.stats.happiness = clamp(s.stats.happiness + 6)
  } else if (failed) {
    b.reputation = clamp(b.reputation - 5 * failed)
    addLog(s, `${failed === 1 ? 'A late-stage trial' : `${failed} late-stage trials`} at ${b.name} failed. Years of research went in the bin.`, 'bad')
  }
}

// ---------- The numbers that matter ----------

export interface Kpi {
  label: string
  value: string
  hint?: string
}

const n0 = (n: number) => Math.round(n).toLocaleString('en-US')
const money = (n: number) => (Math.abs(n) >= 1e12 ? `$${(n / 1e12).toFixed(1)}T` : Math.abs(n) >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : fmtMoney(n))
const pc = (n: number, d = 0) => `${(n * 100).toFixed(d)}%`
const PRICE_MULT: Record<string, number> = {
  budget: 0.8,
  standard: 1,
  premium: 1.35,
}

export function kpis(s: GameState, b: Business): Kpi[] {
  const y = b.books[b.books.length - 1]
  const rev = Math.max(0, b.lastYear.revenue)
  const share = (x?: number) => (rev > 0 && x !== undefined ? x / rev : 0)
  const price = PRICE_MULT[b.price] ?? 1
  const m = b.model ?? {}
  const sat = b.ops?.satisfaction ?? 55
  const food = (check: number, seats: number) => {
    const c = check * price
    const covers = rev / c / 360 / Math.max(1, b.locations)
    return [
      { label: 'Average check', value: fmtMoney(c) },
      { label: 'Covers a day per location', value: n0(covers) },
      ...(seats
        ? [
            {
              label: 'Table turns a day',
              value: (covers / seats).toFixed(1),
              hint: `${seats} seats`,
            },
          ]
        : []),
      {
        label: 'Food and drink cost',
        value: pc(share(y?.cogs)),
        hint: 'Healthy is 28-32%',
      },
      { label: 'Labor', value: pc(share(y?.wages)), hint: 'Healthy is 25-35%' },
    ]
  }
  switch (b.type) {
    case 'food_truck':
      return food(12, 0)
    case 'coffee_shop':
      return food(7, 0)
    case 'restaurant':
      return food(38, 50)
    case 'bar':
      return food(28, 80)
    case 'retail_store': {
      const sqft = 10_000 * b.locations
      const turns = leverOf(b) === 'lean' ? 8 : leverOf(b) === 'deep' ? 4 : 6
      return [
        {
          label: 'Sales per sq ft',
          value: fmtMoney(rev / sqft),
          hint: '10,000 sq ft a store',
        },
        {
          label: 'Inventory',
          value: money((y?.cogs ?? 0) / turns),
          hint: `turns ${turns} times a year`,
        },
        {
          label: 'Shrink (theft and damage)',
          value: pc(0.016 + (b.staffing === 'lean' ? 0.005 : 0) - lead(b) / 20000, 1),
        },
        { label: 'Gross margin', value: pc(1 - share(y?.cogs)) },
      ]
    }
    case 'salon': {
      const visit = 65 * price
      const chairs = 10 * b.locations
      const visits = rev / visit
      return [
        { label: 'Clients a day', value: n0(visits / 300) },
        { label: 'Average ticket', value: fmtMoney(visit) },
        {
          label: 'Chair use',
          value: pc(Math.min(1, visits / 300 / (chairs * 8)), 0),
          hint: `${chairs} chairs, 8 slots a day`,
        },
        {
          label: 'Clients who come back',
          value: pc(Math.min(0.95, 0.6 + (sat - 50) / 200 + (leverOf(b) === 'members' ? 0.1 : 0))),
        },
      ]
    }
    case 'gym': {
      const fee = (leverOf(b) === 'budget' ? 15 : leverOf(b) === 'boutique' ? 180 : 55) * 12 * price
      return [
        { label: 'Members', value: n0(rev / fee) },
        { label: 'Monthly fee', value: fmtMoney(fee / 12) },
        {
          label: 'Members kept a year',
          value: pc(Math.min(0.92, 0.65 + (sat - 50) / 200)),
        },
        { label: 'Members per location', value: n0(rev / fee / b.locations) },
      ]
    }
    case 'franchise': {
      const [a, c] = b.books.slice(-2)
      const sss = a && c && a.revenue > 0 ? c.revenue / a.revenue - 1 : 0
      return [
        { label: 'Units', value: n0(b.locations) },
        { label: 'Sales per unit', value: money(rev / b.locations) },
        {
          label: 'Same-store sales',
          value: `${sss >= 0 ? '+' : ''}${pc(sss, 1)}`,
          hint: 'Last year against the year before',
        },
        {
          label: 'Royalties and ad fund paid',
          value: money(y?.royalties ?? 0),
        },
      ]
    }
    case 'construction':
      return [
        {
          label: 'Backlog',
          value: `${(m.backlog ?? 1).toFixed(1)} years`,
          hint: 'Work won and not yet built',
        },
        {
          label: 'Bid win rate',
          value: leverOf(b) === 'aggressive' ? '35%' : leverOf(b) === 'selective' ? '15%' : '25%',
        },
        { label: 'Cost overruns last year', value: money(m.overrun ?? 0) },
        { label: 'Margin', value: pc(share(b.lastYear.profit)) },
      ]
    case 'real_estate_firm': {
      const split = leverOf(b) === 'low' ? 0.6 : leverOf(b) === 'high' ? 0.9 : 0.7
      const deals = rev / 9_000
      return [
        { label: 'Agents', value: n0(staffOf(b) * 0.8) },
        {
          label: 'Deals closed',
          value: n0(deals),
          hint: 'About $9,000 commission each',
        },
        { label: 'Listings', value: n0(deals * 0.6) },
        { label: 'Agent split', value: `${pc(split)} / ${pc(1 - split)}` },
      ]
    }
    case 'farm': {
      const acres = 800 * b.locations * Math.max(1, b.scale)
      return [
        { label: 'Acres', value: n0(acres) },
        {
          label: 'Crop prices',
          value: `${(m.crop ?? 1) >= 1 ? '+' : ''}${pc((m.crop ?? 1) - 1)} vs normal`,
        },
        { label: 'Revenue per acre', value: fmtMoney(rev / acres) },
        {
          label: 'Price swing you take',
          value: leverOf(b) === 'spot' ? 'All of it' : leverOf(b) === 'forward' ? 'Half' : 'Very little',
        },
      ]
    }
    case 'trucking': {
      const trucks = Math.max(1, staffOf(b) * 0.8)
      const miles = trucks * 100_000
      const empty = Math.max(0.08, 0.2 - lead(b) / 800)
      return [
        { label: 'Trucks', value: n0(trucks) },
        { label: 'Miles a year', value: n0(miles) },
        {
          label: 'Rate per loaded mile',
          value: `$${(rev / (miles * (1 - empty))).toFixed(2)}`,
        },
        { label: 'Empty miles', value: pc(empty) },
      ]
    }
    case 'car_dealership': {
      const units = (rev * 0.8) / 45_000
      return [
        { label: 'Cars sold', value: n0(units) },
        { label: 'Service bays', value: n0(20 * b.locations) },
        {
          label: 'Finance profit per car',
          value: fmtMoney(leverOf(b) === 'hard' ? 2_600 : leverOf(b) === 'soft' ? 1_200 : 1_900),
        },
        {
          label: 'Maker allocation',
          value: b.reputation >= 70 ? 'Generous' : b.reputation >= 45 ? 'Normal' : 'Short',
        },
      ]
    }
    case 'auto_shop': {
      const bays = 6 * b.locations
      const lever = leverOf(b)
      const hours = (rev * 0.6) / 160
      return [
        { label: 'Service bays', value: n0(bays) },
        { label: 'Labor hours billed', value: n0(hours) },
        { label: 'Labor rate', value: '$160/hr' },
        { label: lever === 'builds' ? 'Builds a year' : 'Cars a year', value: n0(lever === 'builds' ? Math.max(1, rev / 180_000) : rev / 2_400) },
        { label: 'Waiting list', value: b.reputation >= 75 ? 'Over a year' : b.reputation >= 50 ? 'A few months' : 'Walk-ins welcome' },
      ]
    }
    case 'hotel': {
      const rooms = 150 * b.locations
      const roomRev = rev * (leverOf(b) === 'rooms' ? 0.9 : leverOf(b) === 'resort' ? 0.55 : 0.7)
      const occ = Math.max(0.45, Math.min(0.92, 0.68 + (b.reputation - 50) / 300 + s.market.change * 0.5 + lead(b) / 1000 - (b.price === 'premium' ? 0.04 : b.price === 'budget' ? -0.05 : 0)))
      const adr = roomRev / (rooms * 365 * occ)
      return [
        { label: 'Rooms', value: n0(rooms) },
        { label: 'Occupancy', value: pc(occ) },
        { label: 'Average room rate', value: fmtMoney(adr) },
        { label: 'Revenue per available room', value: fmtMoney(adr * occ) },
      ]
    }
    case 'factory': {
      const used = Math.max(0.4, Math.min(0.98, (leverOf(b) === 'three' ? 0.9 : leverOf(b) === 'one' ? 0.55 : 0.75) + s.market.change * 0.5))
      return [
        { label: 'Capacity used', value: pc(used) },
        {
          label: 'Unit cost',
          value: pc(share(y?.cogs) + share(y?.wages), 0),
          hint: 'of the selling price',
        },
        {
          label: 'Defects',
          value: pc(Math.max(0.005, (leverOf(b) === 'three' ? 0.035 : 0.02) - lead(b) / 5000), 1),
        },
        { label: 'Lines', value: n0(b.locations * 2) },
      ]
    }
    case 'tech_startup': {
      const v = leverOf(b)
      const arpu = (v === 'enterprise' ? 25_000 : v === 'ads' ? 12 : 120) * price
      const churn = Math.max(0.03, (v === 'enterprise' ? 0.08 : v === 'ads' ? 0.35 : 0.18) - (sat - 55) / 400 - lead(b) / 2000)
      return [
        {
          label: v === 'enterprise' ? 'Customers' : 'Users',
          value: n0(rev / arpu),
        },
        {
          label: 'Recurring revenue (ARR)',
          value: money(rev * (v === 'ads' ? 0.3 : 0.85)),
        },
        { label: 'Customers lost a year', value: pc(churn) },
        {
          label: 'R&D share',
          value: pc(share(y?.rnd) + share(y?.wages) * 0.45),
          hint: 'Research plus engineers',
        },
      ]
    }
    case 'film_studio':
    case 'record_label': {
      const hits = m.hits ?? []
      const film = b.type === 'film_studio'
      const out: Kpi[] = [
        {
          label: film ? 'Films a year' : 'Artists on the roster',
          value: n0(film ? b.locations : b.locations * 8),
        },
        {
          label: film ? 'Average budget' : 'Streams a year',
          value: film ? money((y?.cogs ?? 0) / Math.max(1, b.locations)) : n0((rev * 0.6) / 0.004),
        },
        {
          label: 'Hits in recent years',
          value: hits.length ? `${hits.filter(Boolean).length} of ${hits.length}` : 'None yet',
        },
      ]
      if (!film)
        out.push({
          label: 'Back catalog',
          value: pc((m.catalog ?? 0) / Math.max(1, b.locations) / (1 + (m.catalog ?? 0) / Math.max(1, b.locations))),
          hint: 'share of revenue from old hits',
        })
      return out
    }
    case 'insurance': {
      const claims = (y?.cogs ?? 0) - (m.cat ?? 0)
      const premiums = rev / (1 + 0.8 * 0.04)
      const loss = premiums > 0 ? (y?.cogs ?? 0) / premiums : 0
      const expense = premiums > 0 ? ((y?.wages ?? 0) + (y?.rent ?? 0) + (y?.marketing ?? 0) + (y?.overhead ?? 0)) / premiums : 0
      return [
        { label: 'Premiums written', value: money(premiums) },
        { label: 'Loss ratio', value: pc(loss), hint: 'Claims as a share of premiums; 60-70% is normal' },
        { label: 'Combined ratio', value: pc(loss + expense), hint: 'Under 100% means underwriting makes money' },
        { label: 'Float invested', value: money(premiums * 0.8) },
        { label: 'Catastrophe claims', value: m.cat ? money(m.cat) : 'None last year', hint: claims > 0 ? `normal claims ${money(claims)}` : undefined },
      ]
    }
    case 'logistics': {
      const packages = rev / 9 / 360
      return [
        { label: 'Hubs and warehouses', value: n0(b.locations) },
        { label: 'Packages a day', value: n0(packages) },
        { label: 'Revenue per package', value: fmtMoney(9 * price) },
        { label: 'On time', value: pc(Math.min(0.99, 0.9 + (b.reputation - 50) / 600 + lead(b) / 2000 + (leverOf(b) === 'owned' ? 0.02 : leverOf(b) === 'light' ? -0.02 : 0))) },
      ]
    }
    case 'oil_gas': {
      const oil = 75 * (m.oil ?? 1)
      const barrels = rev / Math.max(20, oil) / 365
      return [
        { label: 'Oil price', value: `$${oil.toFixed(0)} a barrel`, hint: `${(m.oil ?? 1) >= 1 ? '+' : ''}${pc((m.oil ?? 1) - 1)} vs normal` },
        { label: 'Production', value: `${n0(barrels)} barrels a day` },
        { label: 'Fields', value: n0(b.locations) },
        { label: 'Breakeven', value: `$${Math.round(75 * (1 - 0.25))} a barrel`, hint: 'Price where the wells stop making money' },
        { label: 'Spill last year', value: m.spill ? money(m.spill) : 'None' },
      ]
    }
    case 'game_studio': {
      const hits = m.hits ?? []
      return [
        { label: 'Games in development', value: n0(Math.max(1, Math.round(b.locations / 3))) },
        { label: 'Hits in recent years', value: hits.length ? `${hits.filter(Boolean).length} of ${hits.length}` : 'None yet' },
        { label: 'Platform fees (30%)', value: money(y?.royalties ?? 0) },
        { label: 'Back catalog', value: pc((m.catalog ?? 0) / Math.max(1, b.locations) / (1 + (m.catalog ?? 0) / Math.max(1, b.locations))), hint: 'share of revenue from older games' },
      ]
    }
    case 'automaker': {
      const cars = rev / (42_000 * price)
      return [
        { label: 'Plants', value: n0(b.locations) },
        { label: 'Vehicles built', value: n0(cars) },
        { label: 'Average price', value: fmtMoney(42_000 * price) },
        { label: 'Profit per vehicle', value: fmtMoney(cars ? b.lastYear.profit / cars : 0) },
        { label: 'Recall last year', value: m.recall ? money(m.recall) : 'None' },
      ]
    }
    case 'telecom': {
      const subs = rev / (50 * 12 * price)
      const churn = Math.max(0.006, 0.012 - (b.reputation - 50) / 5000 - lead(b) / 10000 + (leverOf(b) === 'harvest' ? 0.004 : leverOf(b) === 'build' ? -0.002 : 0))
      return [
        { label: 'Subscribers', value: n0(subs) },
        { label: 'Average bill (ARPU)', value: `${fmtMoney(50 * price)}/month` },
        { label: 'Monthly churn', value: pc(churn, 1), hint: 'Share of customers leaving each month; under 1% is good' },
        { label: 'Regional networks', value: n0(b.locations) },
      ]
    }
    case 'cloud': {
      const regions = Math.max(1, Math.round(Math.sqrt((b.dc?.capacity ?? rev) / 150e6) * 3))
      const d = b.dc
      return [
        ...(d
          ? [
              { label: 'Server capacity', value: `${money(d.capacity)}/yr`, hint: 'A year of computing at what customers pay: what it can sell at most' },
              { label: 'Servers in use', value: pc((d.last?.served ?? 0) / Math.max(1, d.capacity)), hint: 'Over 85% and it should build; under 60% and empty halls eat the margin' },
            ]
          : []),
        { label: 'Data center regions', value: n0(regions) },
        { label: 'Customers', value: n0(rev / 40_000) },
        { label: 'Gross margin', value: pc(1 - share(y?.cogs)), hint: 'Revenue left after power, chips and hardware wear' },
        { label: 'Outage credits last year', value: m.setback ? money(m.setback) : 'None' },
      ]
    }
    case 'brewery': {
      const barrels = rev / (leverOf(b) === 'craft' ? 380 : leverOf(b) === 'lager' ? 220 : 300) / price
      return [
        { label: 'Breweries', value: n0(b.locations) },
        { label: 'Barrels a year', value: n0(barrels), hint: 'A barrel is 31 gallons, about 330 cans' },
        { label: 'Excise and ingredients', value: pc(share(y?.cogs)), hint: 'Share of revenue' },
        { label: 'Lost batches last year', value: m.setback ? money(m.setback) : 'None' },
      ]
    }
    case 'defense': {
      return [
        { label: 'Plants', value: n0(b.locations) },
        { label: 'Backlog', value: money(rev * 2.6), hint: 'About 2-3 years of orders, like the big primes' },
        { label: 'Defense budgets', value: `${(m.budget ?? 1) >= 1 ? '+' : ''}${pc((m.budget ?? 1) - 1)} vs normal` },
        { label: 'Overruns last year', value: m.setback ? money(m.setback) : 'None' },
      ]
    }
    case 'law_firm': {
      const lawyers = staffOf(b) * 0.54
      const partners = Math.max(1, staffOf(b) * 0.1)
      const hours = leverOf(b) === 'h1700' ? 1_700 : leverOf(b) === 'h2200' ? 2_200 : 1_900
      return [
        { label: 'Lawyers', value: n0(lawyers) },
        {
          label: 'Billing rate',
          value: `${fmtMoney(rev / (lawyers * hours))}/hr`,
        },
        { label: 'Associates per partner', value: (0.38 / 0.16).toFixed(1) },
        {
          label: 'Profit per equity partner',
          value: money((b.lastYear.profit + b.ownerPay) / partners),
        },
      ]
    }
    case 'accounting_firm':
      return [
        {
          label: 'Utilization',
          value: pc(Math.min(0.92, 0.7 + (b.staffing === 'lean' ? 0.12 : b.staffing === 'generous' ? -0.08 : 0))),
          hint: 'Share of hours billed',
        },
        { label: 'Revenue per head', value: money(rev / staffOf(b)) },
        {
          label: 'Audit quality',
          value: leverOf(b) === 'light' ? 'Risky' : leverOf(b) === 'strict' ? 'Spotless' : 'Sound',
        },
        { label: 'Fines last year', value: money(m.scandal ?? 0) },
      ]
    case 'medical_clinic': {
      const visit = (leverOf(b) === 'medicaid' ? 110 : leverOf(b) === 'commercial' ? 230 : leverOf(b) === 'concierge' ? 600 : 170) * price
      return [
        { label: 'Patients a day', value: n0(rev / visit / 250) },
        { label: 'Paid per visit', value: fmtMoney(visit) },
        { label: 'Doctors', value: n0(staffOf(b) * 0.22) },
        {
          label: 'Malpractice last year',
          value: money((m.malpractice ?? 0) + rev * 0.02),
          hint: 'Insurance plus claims',
        },
      ]
    }
    case 'bank':
      return [
        { label: 'Deposits', value: money(bankDeposits(b)) },
        { label: 'Loan book', value: money(bankLoans(b)) },
        { label: 'Bad loans written off', value: money(m.badLoans ?? 0) },
        {
          label: 'Capital ratio',
          value: pc(capitalRatio(b), 1),
          hint: 'Regulators want 8% or more',
        },
      ]
    case 'airline': {
      const planes = b.locations * 2
      const load = Math.max(0.6, Math.min(0.92, 0.8 + (b.reputation - 50) / 500 + lead(b) / 1500 - (b.price === 'premium' ? 0.04 : b.price === 'budget' ? -0.04 : 0) + s.market.change * 0.3))
      return [
        { label: 'Planes', value: n0(planes) },
        { label: 'Routes', value: n0(planes * 1.5) },
        { label: 'Seats filled (load factor)', value: pc(load) },
        {
          label: 'Jet fuel',
          value: `${(m.fuel ?? 1) >= 1 ? '+' : ''}${pc((m.fuel ?? 1) - 1)} vs normal`,
        },
      ]
    }
    case 'pharma': {
      const pipe = m.pipeline ?? []
      const drugs = m.drugs ?? []
      const cliff = drugs.filter((d) => d.patent >= 0 && d.patent <= 3).reduce((sum, d) => sum + d.sales, 0)
      return [
        {
          label: 'Pipeline',
          value: [1, 2, 3, 4].map((p) => `${pipe.filter((x) => x.phase === p).length} ${p === 4 ? 'filed' : `P${p}`}`).join(' · '),
        },
        { label: 'Drugs on the market', value: n0(drugs.length) },
        {
          label: 'Sales losing patents within 3 years',
          value: pc(cliff / Math.max(1, b.scale)),
        },
        {
          label: 'Chance a Phase 1 drug is approved',
          value: '8%',
          hint: 'Real industry odds',
        },
      ]
    }
    case 'private_equity': {
      const pe = b.pe
      if (!pe || !pe.funds.length)
        return [
          {
            label: 'Funds',
            value: 'None yet',
            hint: 'Raise one on Funds & deals',
          },
        ]
      const rec = trackRecord(s, b)
      const now = s.character.birthYear + s.character.age
      const live = pe.funds.filter((f) => !f.closed)
      const ageYrs = Math.max(1, now - (pe.funds[0]?.vintage ?? now))
      const irr = rec ? Math.pow(rec, 1 / Math.min(ageYrs, 6)) - 1 : 0
      return [
        { label: 'Fund size (all live funds)', value: money(aum(b)) },
        { label: 'Multiple on money', value: rec ? `${rec.toFixed(2)}x` : '-' },
        {
          label: 'IRR (rough)',
          value: rec ? pc(irr, 0) : '-',
          hint: 'Top funds earn 20%+',
        },
        {
          label: 'Dry powder',
          value: money(live.reduce((sum, f) => sum + dryPowder(f), 0)),
          hint: 'Raised and not yet invested',
        },
      ]
    }
    case 'media_company': {
      const os = b.outlets ?? []
      const top = [...os].sort((x, z) => z.audience - x.audience)[0]
      return [
        { label: 'Outlets', value: n0(os.length) },
        { label: 'Average audience', value: os.length ? `${Math.round(os.reduce((a, o) => a + o.audience, 0) / os.length)}/100` : '-', hint: top ? `biggest: ${top.name}` : undefined },
        { label: 'Average quality', value: os.length ? `${Math.round(os.reduce((a, o) => a + o.quality, 0) / os.length)}/100` : '-' },
        { label: 'Content and production', value: pc(share(y?.cogs)), hint: 'Share of revenue spent making shows and stories' },
        { label: 'Outlets worth', value: money(os.reduce((a, o) => a + o.value, 0)) },
        { label: 'Library', value: money(b.mediaco?.library ?? 0), hint: 'Finished shows and films; earns about 9% a year in licensing' },
        { label: 'Shows on air', value: n0((b.mediaco?.shows ?? []).filter((x) => x.result).length), hint: `${(b.mediaco?.shows ?? []).filter((x) => x.result === 'hit').length} hits` },
        { label: 'Sports rights', value: n0(b.mediaco?.rights.length ?? 0), hint: b.mediaco?.rights.length ? `${money(b.mediaco.rights.reduce((a, r) => a + r.fee, 0))}/yr in fees` : undefined },
      ]
    }
    case 'hedge_fund': {
      const h = b.hedge
      const last = h?.history[h.history.length - 1]
      if (!h) return []
      return [
        { label: 'Assets managed', value: money(h.aum) },
        {
          label: 'Return after fees',
          value: last ? `${last.net >= 0 ? '+' : ''}${pc(last.net, 1)}` : '-',
          hint: last ? `hedge funds ${pc(last.peers, 1)}` : undefined,
        },
        { label: 'PMs', value: n0(h.pms.filter((p) => !p.self).length) },
        {
          label: 'Below high-water mark',
          value: h.hwm > h.nav ? pc(1 - h.nav / h.hwm, 1) : 'At the high',
        },
      ]
    }
  }
  return []
}

const staffOf = (b: Business) => staffCount(b)

/** Splits the headcount into the industry's real roles. */
export function orgChart(b: Business, total: number): { role: string; count: number }[] {
  const h = b.hedge
  if (h) {
    const pms = h.pms.filter((p) => !p.self).length
    const sum = (k: 'analysts' | 'traders') => h.pms.reduce((n, p) => n + p[k], 0)
    return [
      { role: 'Portfolio managers (plus your own book)', count: pms },
      { role: 'Analysts', count: sum('analysts') },
      { role: 'Traders', count: sum('traders') },
      {
        role: 'Risk, operations and investor relations',
        count: Math.max(0, total - pms - sum('analysts') - sum('traders')),
      },
    ]
  }
  return INDUSTRIES[b.type].roles.map(([role, share]) => ({
    role,
    count: Math.max(share > 0.05 || total > 20 ? 1 : 0, Math.round(total * share)),
  }))
}

// ---------- Actions ----------

/** Sets one drug's price. Going to cost makes headlines; hiking it back up is a scandal. */
export function setDrugPrice(s: GameState, id: string, drug: string, price: DrugPrice): Outcome | null {
  const b = s.businesses.find((x) => x.id === id)
  if (!b || b.type !== 'pharma' || !b.ceo || !DRUG_PRICES[price]) return null
  const d = (modelOf(b).drugs ?? []).find((x) => x.name === drug)
  const was = d?.price ?? 'list'
  if (!d || was === price) return null
  const rank = { list: 0, fair: 1, cost: 2 }
  const w = areaWeight(d.area)
  const what = `${d.name}${d.area ? ` (${d.area.toLowerCase()})` : ''}`
  const lost = Math.round((drugRevenue(d) - d.sales * DRUG_PRICES[price].rev) * 3_000_000)
  if (rank[price] > rank[was]) {
    const image = Math.round((price === 'cost' ? 10 : 4) * w)
    return {
      text:
        price === 'cost'
          ? `${b.name} will sell ${what} at cost plus 15%. "No one should go bankrupt over a cure," you told reporters. It's front-page news, patient groups are calling it historic, and rival drug makers are furious.${b.listing ? ' Some shareholders are not happy about the lost profit.' : ''}`
          : `${b.name} cut the price of ${what} in half. Patient groups praised the move.`,
      tone: 'good',
      stats: { happiness: price === 'cost' ? 6 : 2 },
      apply: (g) => {
        const x = g.businesses.find((y) => y.id === id)!
        modelOf(x).drugs!.find((y) => y.name === drug)!.price = price
        g.renown.image = clamp(g.renown.image + image)
        g.renown.fame = clamp(g.renown.fame + (price === 'cost' ? Math.round(3 * w) : 1))
        x.reputation = clamp(x.reputation + (price === 'cost' ? 8 : 3))
        if (x.board && lost > 0) x.board.confidence = clamp(x.board.confidence - (price === 'cost' ? 8 : 3))
        if (lost > 0) addLog(g, `${x.name} gives up about ${fmtMoney(lost)} a year in sales on ${d.name} at today's volume.`, 'neutral')
      },
    }
  }
  return {
    text: `${b.name} raised the price of ${what} back up. The backlash was brutal: patients who could finally afford it lost it, and the hearings started.`,
    tone: 'bad',
    stats: { happiness: -4 },
    apply: (g) => {
      const x = g.businesses.find((y) => y.id === id)!
      modelOf(x).drugs!.find((y) => y.name === drug)!.price = price
      g.renown.image = clamp(g.renown.image - Math.round(15 * w))
      x.reputation = clamp(x.reputation - 12)
    },
  }
}

export function setLever(s: GameState, id: string, value: string): Outcome | null {
  const b = s.businesses.find((x) => x.id === id)
  if (!b || !b.ceo) return null
  const lv = INDUSTRIES[b.type].lever
  if (!lv || !lv.options[value] || leverOf(b) === value) return null
  // A franchise of a brand serves the brand's menu.
  if (b.shop?.brand) return null
  return {
    text: `${b.name}: ${lv.label.toLowerCase()} set to ${lv.options[value].label.toLowerCase()}.`,
    tone: 'neutral',
    apply: (st) => void (modelOf(st.businesses.find((x) => x.id === id)!).lever = value),
  }
}

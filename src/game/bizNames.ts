import type { BusinessType } from './types'

/**
 * Name ideas by business type. Patterns fill in {a} and {b} from the word lists, {last} with your
 * last name and {city} with where you live. The name generator in the start form uses these.
 */
interface NameKit {
  patterns: string[]
  a: string[]
  b: string[]
}

const GRAND = ['Golden', 'Silver', 'Blue', 'Red', 'Iron', 'Summit', 'Harbor', 'Pioneer', 'Liberty', 'Evergreen', 'Atlas', 'North Star', 'Granite', 'Crown', 'Keystone', 'Cornerstone', 'Bedrock', 'Ironclad', 'Patriot', 'Frontier', 'Heritage', 'Landmark', 'Sterling', 'Meridian', 'Beacon', 'Vanguard', 'Titan', 'Monarch', 'Eagle', 'Lone Star', 'Blue Ridge', 'Redwood', 'Cascade', 'Coastal', 'Prairie', 'Highland', 'Union', 'Empire', 'Allied', 'Premier']

const KITS: Record<BusinessType, NameKit> = {
  food_truck: {
    patterns: ['{a} {b}', "{last}'s {b}", 'The {a} {b}', '{a} on Wheels', 'Rolling {b}'],
    a: ['Taco', 'Smoky', 'Seoul', 'Curbside', 'Big Cheese', 'Fry', 'Bao', 'Street', 'Hot Rod', 'Nacho', 'Grill', 'Lucky'],
    b: ['Truck', 'Wagon', 'Kitchen', 'Eats', 'Shack', 'Cart', 'Grub', 'Bites'],
  },
  coffee_shop: {
    patterns: ['{a} {b}', '{a} & {a2}', 'The {a} {b}', "{last}'s {b}", '{city} {b} Co.'],
    a: ['Daily', 'Copper', 'Morning', 'Black Bear', 'Bean', 'Velvet', 'Ember', 'Little', 'Third Wave', 'Moonlight', 'Drip', 'Cozy'],
    b: ['Grind', 'Roasters', 'Coffee', 'Brew', 'Espresso Bar', 'Cup', 'Café', 'Beanery'],
  },
  restaurant: {
    patterns: ["{last}'s", 'The {a} {b}', '{a} {b}', 'Chez {last}', '{a} & {a2}'],
    a: ['Olive', 'Copper', 'Rustic', 'Salt', 'Juniper', 'Fig', 'Hearth', 'Saffron', 'Oak', 'Wild Thyme', 'Blue Plate', 'Harvest'],
    b: ['Table', 'Kitchen', 'Bistro', 'Trattoria', 'Grill', 'Tavern', 'Room', 'House'],
  },
  bar: {
    patterns: ['The {a} {b}', '{a} {b}', "{last}'s {b}", 'The {a}'],
    a: ['Rusty', 'Velvet', 'Last Call', 'Brass', 'Crooked', 'Night Owl', 'Black Cat', 'Whiskey', 'Neon', 'Speakeasy', 'Dive', 'Hidden'],
    b: ['Tap', 'Lounge', 'Saloon', 'Pub', 'Taproom', 'Bar', 'Cellar', 'Room'],
  },
  retail_store: {
    patterns: ['{a} {b}', '{last} & Co.', 'The {a} {b}', '{city} {b}', '{a}'],
    a: ['Corner', 'Main Street', 'Thread', 'Modern', 'Urban', 'Maple', 'Everyday', 'Bright', 'Haven', 'Market'],
    b: ['Goods', 'Supply', 'Mercantile', 'Outfitters', 'Emporium', 'Boutique', 'General Store', 'Market'],
  },
  salon: {
    patterns: ['{a} {b}', 'Studio {last}', 'The {a} {b}', '{a} & {a2}'],
    a: ['Glow', 'Luxe', 'Shear', 'Silk', 'Mane', 'Bella', 'Blush', 'Velvet', 'Polished', 'Aura'],
    b: ['Salon', 'Studio', 'Beauty Bar', 'Hair Co.', 'Spa', 'Lounge'],
  },
  gym: {
    patterns: ['{a} {b}', '{last} {b}', '{a} Athletics', '{city} {b}'],
    a: ['Iron', 'Titan', 'Peak', 'Forge', 'Pulse', 'Apex', 'Grit', 'Core', 'Barbell', 'Momentum'],
    b: ['Fitness', 'Gym', 'Strength Club', 'Athletic Club', 'Performance', 'Training'],
  },
  franchise: {
    patterns: ['{a} {b} #{n}', '{a} {b} of {city}'],
    a: ['Big', 'Happy', 'Golden', 'Super', 'Crispy', 'Mega', 'Sunny', 'Quick'],
    b: ['Burger', 'Chicken', 'Pizza', 'Donuts', 'Subs', 'Tacos', 'Shakes'],
  },
  construction: {
    patterns: ['{last} {b}', '{a} {b}', '{last} & Sons {b}', '{city} {b}'],
    a: GRAND,
    b: ['Construction', 'Builders', 'Contracting', 'Building Group', 'Development', 'Constructors'],
  },
  real_estate_firm: {
    patterns: ['{last} {b}', '{a} {b}', '{last} & {last2} {b}', '{city} {b}'],
    a: ['Keystone', 'Landmark', 'Hearthstone', 'Prime', 'Cornerstone', 'Skyline', ...GRAND],
    b: ['Realty', 'Properties', 'Real Estate', 'Property Group', 'Homes', 'Realty Partners'],
  },
  farm: {
    patterns: ['{last} {b}', '{a} {b}', '{a} Acres', '{last} Family {b}'],
    a: ['Green Valley', 'Sunny Meadow', 'Willow Creek', 'Red Barn', 'Prairie', 'Oak Hill', 'Clover', 'River Bend', 'Big Sky'],
    b: ['Farms', 'Ranch', 'Orchards', 'Homestead', 'Dairy', 'Growers'],
  },
  trucking: {
    patterns: ['{last} {b}', '{a} {b}', '{a} Freight Lines', '{city} {b}'],
    a: ['Interstate', 'Roadrunner', 'Big Rig', 'Coast to Coast', 'Highway', 'Diesel', ...GRAND],
    b: ['Trucking', 'Freight', 'Logistics', 'Transport', 'Hauling', 'Express'],
  },
  car_dealership: {
    patterns: ['{last} {b}', '{city} {b}', '{a} {b}', '{last} Auto Group'],
    a: ['Premier', 'Elite', 'Prestige', 'Victory', 'Champion', 'Liberty'],
    b: ['Motors', 'Auto Sales', 'Cars', 'Automotive', 'Auto Group', 'Motor Company'],
  },
  auto_shop: {
    patterns: ['{last} {b}', '{a} {b}', '{city} {b}', '{last} Motorsports'],
    a: ['Redline', 'Boost', 'Apex', 'Torque', 'Iron', 'Garage', 'Southside', 'Heritage', 'Ignition', 'Gearhead'],
    b: ['Performance', 'Motorworks', 'Customs', 'Restorations', 'Speed Shop', 'Autosport', 'Garage'],
  },
  hotel: {
    patterns: ['The {a}', 'The {last} {b}', '{a} {b}', 'The {city} {b}'],
    a: ['Grand', 'Regent', 'Majestic', 'Belmont', 'Ashby', 'Harborview', 'Palisade', 'Royal', 'Astor'],
    b: ['Hotel', 'Inn', 'Resort', 'Suites', 'Lodge', 'Hotels & Resorts'],
  },
  factory: {
    patterns: ['{last} {b}', '{a} {b}', '{a} Industries', '{city} {b}'],
    a: ['Precision', 'Allied', 'United', 'Consolidated', 'Standard', 'Dynamic', ...GRAND],
    b: ['Manufacturing', 'Industries', 'Works', 'Fabrication', 'Mills', 'Products'],
  },
  tech_startup: {
    patterns: ['{a}{b}', '{a}{b}', '{a}.ai', '{a}ly', 'Get{a}', '{a} Labs'],
    a: ['Quant', 'Byte', 'Nimbus', 'Pixel', 'Nova', 'Zen', 'Hyper', 'Flux', 'Spark', 'Cloud', 'Loop', 'Vector', 'Kite', 'Orbit'],
    b: ['ify', 'ly', 'Hub', 'Stack', 'Base', 'Wise', 'io', 'Mind', 'Forge', 'Grid'],
  },
  film_studio: {
    patterns: ['{a} {b}', '{last} {b}', '{a} Pictures', '{a} {b}'],
    a: ['Silver Screen', 'Lionheart', 'Hollow Hill', 'Twilight', 'Starlight', 'Golden Reel', 'Blue Moon', 'Neon', 'Echo', 'Marquee'],
    b: ['Pictures', 'Studios', 'Films', 'Entertainment', 'Productions', 'Media'],
  },
  media_company: {
    patterns: ['{a} {b}', '{last} {b}', '{a} {b}'],
    a: ['Atlas', 'Horizon', 'Meridian', 'Liberty', 'Summit', 'Crown', 'Beacon', 'Pinnacle', 'Paramount Hill', 'Northstar'],
    b: ['Media', 'Media Group', 'Broadcasting', 'Communications', 'Networks', 'Holdings'],
  },
  record_label: {
    patterns: ['{a} {b}', '{last} {b}', '{a} Sound', '{a} {b}'],
    a: ['Vinyl', 'Midnight', 'Echo', 'Gold Chain', 'Bassline', 'Velvet', 'Platinum', 'Rebel', 'Groove', 'Static'],
    b: ['Records', 'Music', 'Recordings', 'Sound', 'Music Group', 'Entertainment'],
  },
  law_firm: {
    patterns: ['{last} & {last2}', '{last}, {last2} & {last3}', '{last} {b}', '{last} & {last2} {b}'],
    a: [],
    b: ['LLP', 'Law Group', 'Legal', 'Attorneys at Law', 'PLLC'],
  },
  accounting_firm: {
    patterns: ['{last} & {last2}', '{last} {b}', '{last}, {last2} & Co.', '{a} {b}'],
    a: ['Ledger', 'Summit', 'Keystone', 'Balance', 'Meridian', 'Sterling'],
    b: ['CPAs', 'Accounting', 'Advisors', 'Tax & Advisory', 'Associates', 'LLP'],
  },
  medical_clinic: {
    patterns: ['{a} {b}', '{city} {b}', '{last} {b}', '{a} Health'],
    a: ['Riverside', 'Lakeside', 'Wellspring', 'Harmony', 'Cedar', 'Bright Path', 'Mercy', 'Northside', 'Valley', 'Hope'],
    b: ['Medical Group', 'Clinic', 'Health Partners', 'Family Medicine', 'Medical Center', 'Urgent Care'],
  },
  hedge_fund: {
    patterns: ['{a} {b}', '{last} {b}', '{a} {b}', '{a} Point {b}'],
    a: ['Redwood', 'Northwater', 'Ironclad', 'Silver Fox', 'Sapphire', 'Kestrel', 'Tidewater', 'Obsidian', 'Halcyon', 'Oak', 'Granite', 'Falcon', 'Eagle', 'Meridian', 'Polaris'],
    b: ['Capital', 'Partners', 'Capital Management', 'Asset Management', 'Advisors', 'Investments'],
  },
  private_equity: {
    patterns: ['{a} {b}', '{last} {b}', '{a} {b}', '{last} & {last2} {b}'],
    a: ['Stonegate', 'Summit', 'Ridgeline', 'Ironbridge', 'Cobalt', 'Sentinel', 'Blue Harbor', 'Westbrook', 'Ashford', 'Granite Peak', 'Lakeshore'],
    b: ['Capital', 'Partners', 'Equity Partners', 'Group', 'Capital Partners', 'Holdings'],
  },
  bank: {
    patterns: ['{city} {b}', 'First {city} {b}', '{a} {b}', '{last} {b}', 'First {a} {b}'],
    a: ['Fidelity', 'Heritage', 'Commerce', 'Peoples', 'Citizens', 'Union', 'Sterling', 'Pacific', 'Atlantic', 'Republic', ...GRAND],
    b: ['Bank', 'Savings Bank', 'Trust', 'Bancorp', 'National Bank', 'Bank & Trust'],
  },
  airline: {
    patterns: ['{a} {b}', '{city} {b}', '{last} {b}', '{a}{b2}'],
    a: ['Sky', 'Blue', 'Jet', 'Sun', 'Spirit', 'Horizon', 'Frontier', 'Pacific', 'Atlantic', 'Aurora', 'Eagle', 'Falcon'],
    b: ['Airlines', 'Airways', 'Air', 'Aviation', 'Air Lines'],
  },
  pharma: {
    patterns: ['{a}{b}', '{a} {b2}', '{last} {b2}', '{a}{b} Therapeutics'],
    a: ['Gen', 'Nova', 'Vita', 'Medi', 'Cura', 'Thera', 'Bio', 'Zyn', 'Axi', 'Lumi', 'Ortho', 'Vero'],
    b: ['tech', 'gen', 'cor', 'lix', 'vant', 'pharm', 'gene', 'mune'],
  },
  insurance: {
    patterns: ['{a} {b}', '{last} {b}', '{a} {b}'],
    a: ['Guardian', 'Keystone', 'Shield', 'Heritage', 'Anchor', 'Liberty', 'Bastion', 'Harbor', 'Granite', 'Sentinel', 'Evergreen', 'Fidelis'],
    b: ['Insurance', 'Mutual', 'Assurance', 'Casualty', 'Insurance Group', 'Re', 'Underwriters'],
  },
  logistics: {
    patterns: ['{a} {b}', '{last} {b}', '{a} {b}'],
    a: ['Swift', 'Atlas', 'Relay', 'Meridian', 'Vector', 'Crossdock', 'Northbound', 'Express', 'Keystone', 'Pacific', 'Interstate', 'Arrow'],
    b: ['Logistics', 'Freight', 'Supply Chain', 'Shipping', 'Delivery', 'Distribution', 'Parcel'],
  },
  oil_gas: {
    patterns: ['{a} {b}', '{last} {b}', '{a} {b}'],
    a: ['Permian', 'Eagle Ford', 'Pioneer', 'Bluestem', 'Lone Star', 'Red Rock', 'Basin', 'Caprock', 'Black Mesa', 'Gulf Coast', 'Bakken', 'Sandhill'],
    b: ['Energy', 'Resources', 'Petroleum', 'Oil & Gas', 'Exploration', 'Operating'],
  },
  game_studio: {
    patterns: ['{a} {b}', '{last} {b}', '{a} {b}'],
    a: ['Pixel', 'Ember', 'Nightfall', 'Arcade', 'Rogue', 'Quantum', 'Lantern', 'Iron Fox', 'Moonshot', 'Glitch', 'Crimson', 'Polygon'],
    b: ['Games', 'Studios', 'Interactive', 'Entertainment', 'Works', 'Labs'],
  },
  automaker: {
    patterns: ['{last} {b}', '{a} {b}', '{a}', '{last}'],
    a: ['Vanguard', 'Apex', 'Stratus', 'Ridgeline', 'Falcon', 'Meridian', 'Volt', 'Sterling', 'Halcyon', 'Aurora', 'Titan', 'Corsa'],
    b: ['Motors', 'Motor Company', 'Automotive', 'Motor Works', 'Cars'],
  },
  brewery: {
    patterns: ['{a} {b}', '{last} {b}', '{city} {b}', '{a} {b}'],
    a: ['Hop Valley', 'Iron Kettle', 'Black Bear', 'Copper Still', 'Two Rivers', 'Wild Oak', 'Stone Bridge', 'Barn Owl', 'Red Fox', 'Lost Anchor', 'Tall Pines', 'Old Mill'],
    b: ['Brewing Co.', 'Brewery', 'Beer Company', 'Brewing', 'Ales', 'Brewworks'],
  },
  defense: {
    patterns: ['{a} {b}', '{last} {b}', '{a} {b}'],
    a: ['Aegis', 'Sentinel', 'Ironclad', 'Valor', 'Bastion', 'Paladin', 'Vanguard', 'Trident', 'Phalanx', 'Spartan', 'Halberd', 'Citadel'],
    b: ['Defense', 'Dynamics', 'Systems', 'Technologies', 'Industries', 'Aerospace & Defense'],
  },
  cloud: {
    patterns: ['{a} {b}', '{last} {b}', '{a} {b}'],
    a: ['Nimbus', 'Stratus', 'Cirrus', 'Apex', 'Vertex', 'Bastion', 'Lattice', 'Helix', 'Quantum', 'Meridian', 'Polar', 'Atlas'],
    b: ['Cloud', 'Compute', 'Data', 'Hosting', 'Systems', 'Infrastructure'],
  },
  space: {
    patterns: ['{a} {b}', '{a}', '{last} {b}'],
    a: ['Orbital', 'Apogee', 'Vanguard', 'Stellar', 'Ascent', 'Relativity', 'Horizon', 'Zenith', 'Polaris', 'Astra', 'Corvid', 'Halcyon'],
    b: ['Space', 'Aerospace', 'Launch', 'Rocket Lab', 'Orbital'],
  },
  fusion: {
    patterns: ['{a} {b}', '{last} {b}'],
    a: ['Helion', 'Tokamak', 'Prometheus', 'Sunfire', 'Stellarator', 'Plasma', 'Zap', 'Corona', 'Tri Alpha', 'Starforge'],
    b: ['Fusion', 'Energy', 'Fusion Systems', 'Power'],
  },
  ai_lab: {
    patterns: ['{a} {b}', '{a}', '{a} {b}'],
    a: ['Cortex', 'Synapse', 'Inflection', 'Mistral', 'Aleph', 'Gradient', 'Latent', 'Sentient', 'Noesis', 'Cognition', 'Reka', 'Prism'],
    b: ['AI', 'Labs', 'Intelligence', 'Research'],
  },
  quantum: {
    patterns: ['{a} {b}', '{last} {b}'],
    a: ['Qubit', 'Entangle', 'Coherent', 'Superposition', 'Photon', 'Rigetti', 'Ion', 'Spin', 'Lattice', 'Braid'],
    b: ['Quantum', 'Computing', 'Quantum Systems', 'Q'],
  },
  biotech: {
    patterns: ['{a}{b}', '{a} {b2}', '{last} {b2}'],
    a: ['Moder', 'Edit', 'Cris', 'Base', 'Prime', 'Cell', 'Geno', 'Arc', 'Vira', 'Nucle'],
    b: ['na', 'gen', 'tas', 'ix', 'ome', 'ia'],
  },
  telecom: {
    patterns: ['{a} {b}', '{last} {b}', '{a} {b}'],
    a: ['Spectrum', 'Signal', 'Beacon', 'Horizon', 'Summit', 'Nova', 'Clearwave', 'Lumen', 'Vertex', 'Pinnacle', 'Skyline', 'Unity'],
    b: ['Wireless', 'Telecom', 'Communications', 'Mobile', 'Networks', 'Fiber'],
  },
  f1_team: {
    patterns: ['{last} {b}', '{a} {b}'],
    a: ['Apex', 'Vanguard', 'Meridian', 'Falcon', 'Silverline', 'Velocity', 'Northstar', 'Aurora'],
    b: ['Racing', 'F1 Team', 'Grand Prix', 'Motorsport'],
  },
}
/** Second word lists for patterns that need them. */
const B2: Partial<Record<BusinessType, string[]>> = {
  airline: ['Air', 'Jet'],
  pharma: ['Pharmaceuticals', 'Therapeutics', 'Biosciences', 'Labs', 'Biotech'],
  biotech: ['Therapeutics', 'Bio', 'Biosciences', 'Medicines'],
}

const SURNAMES = ['Sterling', 'Hayes', 'Whitman', 'Caldwell', 'Brooks', 'Morgan', 'Pierce', 'Reyes', 'Kim', 'Patel', 'Goldberg', 'Okafor', 'Novak', 'Bennett', 'Shah', 'Lindqvist', 'Langley', 'Whitaker', 'Montgomery', 'Delacroix', 'Nakamura', 'Petrov', 'Albright', 'Thornton', 'Kowalski', 'Haddad', 'Esposito', 'Larsen', 'Sullivan', 'Ortega', 'Brennan', 'Calloway', 'Devereaux', 'Fischer', 'Mendoza', 'Vasquez', 'Abernathy', 'Holt', 'Quinn', 'Rhodes']

// Made-up brand names, the way Accenture, Zillow or Novartis were coined: a start, a middle and an ending.
const COIN_A = ['Ver', 'Nov', 'Cor', 'Zen', 'Lum', 'Ax', 'Vel', 'Quan', 'Sol', 'Tri', 'Om', 'Ary', 'Kai', 'Lux', 'Neo', 'Ori', 'Pax', 'Syn', 'Tal', 'Vor', 'Zy', 'Ev', 'Il', 'Mar', 'Cal', 'Dav', 'Fen', 'Gal', 'Hal', 'Jun']
const COIN_B = ['', '', 'a', 'i', 'o', 'e', 'ar', 'el', 'en', 'is', 'or', 'u']
const COIN_C = ['ix', 'ra', 'on', 'ia', 'ex', 'is', 'ova', 'ara', 'ent', 'ica', 'ium', 'yn', 'ly', 'io', 'ant', 'ure', 'eo', 'ance', 'ity', 'os']
const coined = (pick: <T>(xs: T[]) => T) => {
  const w = pick(COIN_A) + pick(COIN_B) + pick(COIN_C)
  return w[0].toUpperCase() + w.slice(1).toLowerCase()
}
/** Patterns any company can use, on top of its own kit's. */
const EXTRA = ['{coin}', '{coin} {b}', '{a} {b}', '{last} {b}', '{city} {b}', '{last} & {last2} {b}', '{coin} {b}', '{a} {b} Co.', 'The {last} {b}', '{a} {last} {b}']

/** A name idea for a new business, short enough for the name box. `rand` returns 0-1; the UI passes Math.random. */
export function businessNameIdea(type: BusinessType, lastName: string, city: string, rand: () => number = Math.random): string {
  for (let i = 0; i < 20; i++) {
    const name = oneIdea(type, lastName, city, rand)
    if (name.length <= 30) return name
  }
  return `${lastName} ${type === 'bank' ? 'Bank' : 'Group'}`.slice(0, 30)
}

function oneIdea(type: BusinessType, lastName: string, city: string, rand: () => number): string {
  const kit = KITS[type]
  const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)]
  const others = SURNAMES.filter((n) => n !== lastName)
  const last2 = pick(others)
  const last3 = pick(others.filter((n) => n !== last2))
  const a = kit.a.length ? pick(kit.a) : lastName
  const a2 = kit.a.length > 1 ? pick(kit.a.filter((x) => x !== a)) : a
  // Two times in five, use a pattern any company could have, a coined name included.
  const name = (rand() < 0.4 ? pick(EXTRA) : pick(kit.patterns))
    .replace('{coin}', coined(pick))
    .replace('{a2}', a2)
    .replace('{a}', a)
    .replace('{b2}', pick(B2[type] ?? kit.b))
    .replace('{b}', pick(kit.b))
    .replace('{last3}', last3)
    .replace('{last2}', last2)
    .replace('{last}', lastName)
    .replace('{city}', city)
    .replace('{n}', String(Math.floor(rand() * 900) + 100))
  return name
}

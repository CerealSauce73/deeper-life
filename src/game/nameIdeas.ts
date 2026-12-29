import { businessNameIdea } from './bizNames'
import { cityOf } from './places'
import type { BusinessType, GameState, Gender } from './types'

// Name ideas for the 🎲 buttons next to every name box: clubs, companies, wine labels, casinos,
// outlets, museums and people. Each kind fills a few patterns from its own word lists.

export type NameKind = 'golf_club' | 'golf_group' | 'sports_group' | 'realty' | 'wine_group' | 'wine_label' | 'casino' | 'museum' | 'outlet' | 'company' | 'distillery' | 'spirits_group' | 'yacht' | 'venue' | 'team' | 'nonprofit' | 'pet' | 'horse' | 'plane' | 'program' | 'league' | 'holding'

export interface NameContext {
  /** Your last name. */
  last: string
  /** The city it's in, or where you live. */
  city: string
  /** For wine labels: the country, which decides Château vs Tenuta vs Estate. For outlets: the kind of outlet. For companies: the business type. */
  extra?: string
}

interface Kit {
  patterns: string[]
  a: string[]
  b: string[]
}
/** Third word lists for kits whose patterns use {c}. */
const C: Partial<Record<NameKind, string[]>> = {
  venue: PLACE_C(),
  nonprofit: ['Children', 'Education', 'the Arts', 'Medical Research', 'Clean Water', 'Veterans', 'Wildlife', 'Literacy', 'Public Health', 'the Ocean', 'Cancer Research', 'Housing', 'Science', 'Music', 'Mental Health'],
  horse: ['Bay', 'Storm', 'Star', 'Song', 'Dream', 'Fire', 'Wind', 'Gold'],
}
function PLACE_C() {
  return ['Park', 'Yards', 'Landing', 'Commons', 'Plaza', 'Point']
}

const NATURE = ['Oak', 'Cedar', 'Willow', 'Heron', 'Falcon', 'Pine', 'Stone', 'Eagle', 'Fox', 'Hawk', 'Magnolia', 'Cypress', 'Juniper', 'Laurel', 'Raven', 'Sable', 'Aspen', 'Birch', 'Elm', 'Hickory', 'Sycamore', 'Osprey', 'Kestrel', 'Wren', 'Bramble', 'Thistle', 'Heather', 'Fern', 'Ivy', 'Sparrow', 'Bison', 'Elk', 'Wolf', 'Bear', 'Lynx', 'Otter', 'Quail', 'Pheasant', 'Saltmarsh', 'Sandpiper', 'Larkspur', 'Briar', 'Alder', 'Hemlock', 'Sequoia', 'Redwood', 'Mesquite', 'Sagebrush', 'Coyote', 'Condor']
const PLACE = ['Hollow', 'Ridge', 'Creek', 'Point', 'Bluff', 'Meadow', 'Dunes', 'Valley', 'Springs', 'Glen', 'Harbor', 'Crossing', 'Bay', 'Hills', 'Pines', 'Shores', 'Landing', 'Run', 'Brook', 'Falls', 'Canyon', 'Mesa', 'Heights', 'Knoll', 'Island', 'Cove', 'Marsh', 'Lake', 'Pond', 'Woods', 'Grove', 'Downs', 'Moor', 'Heath', 'Ranch', 'Farms', 'Estate', 'Park', 'Reserve', 'Highlands', 'Narrows', 'Bend', 'Ford', 'Prairie', 'Basin', 'Summit', 'Trail', 'Gap', 'Sound', 'Inlet']
const GRAND = ['Summit', 'Crown', 'Sterling', 'Pinnacle', 'Meridian', 'Keystone', 'Landmark', 'Granite', 'Beacon', 'Heritage', 'Paramount', 'Vanguard', 'Monarch', 'Atlas', 'Cornerstone', 'Bedrock', 'Ironwood', 'Blackstone', 'Silverline', 'Northgate', 'Westbrook', 'Eastwind', 'Southport', 'Highland', 'Regent', 'Sovereign', 'Imperial', 'Citadel', 'Bastion', 'Lodestar', 'Polaris', 'Zenith', 'Apex', 'Horizon', 'Evergreen', 'Liberty', 'Patriot', 'Frontier', 'Pioneer', 'Ascent', 'Covenant', 'Concord', 'Bridgewater', 'Kingsbridge', 'Oakmont', 'Stonebridge', 'Harborview', 'Lakeshore', 'Ridgeline', 'Crestview']

const KITS: Record<Exclude<NameKind, 'wine_label' | 'outlet' | 'company' | 'distillery'>, Kit> = {
  golf_club: {
    patterns: ['{a} {b} Golf Club', '{a} {b} Country Club', 'The Club at {a} {b}', '{city} Golf Club', '{last} National', '{a} {b} Links', 'The {b} at {city}'],
    a: NATURE,
    b: PLACE,
  },
  golf_group: {
    patterns: ['{last} Golf Group', '{a} Golf Holdings', '{a} Clubs', '{last} {b}', '{a} Golf & Leisure'],
    a: GRAND,
    b: ['Golf Group', 'Club Company', 'Golf Properties', 'Links Holdings', 'Fairway Partners'],
  },
  sports_group: {
    patterns: ['{last} Sports Group', '{a} Sports & Entertainment', '{city} Sports Group', '{last} {b}'],
    a: GRAND,
    b: ['Sports Group', 'Sports Holdings', 'Sports & Entertainment', 'Sports Ventures'],
  },
  realty: {
    patterns: ['{last} {b}', '{a} {b}', '{last} & {last2} {b}', '{city} {b}', '{a} {last} {b}'],
    a: GRAND,
    b: ['Properties', 'Realty', 'Holdings', 'Real Estate', 'Development', 'Capital Partners', 'Land Company'],
  },
  wine_group: {
    patterns: ['{last} Wine Estates', '{a} Wine Group', '{last} Family Vineyards', '{a} {b}', '{last} & {last2} Wines'],
    a: ['Vintner', 'Cellar Door', 'Old Vine', 'Terroir', 'Harvest', 'Crush', 'Barrel', 'Stonegate', 'Ironvine', 'Silver Cork'],
    b: ['Wine Estates', 'Vineyards', 'Wine Company', 'Family Wines', 'Cellars'],
  },
  yacht: {
    patterns: ['{a}', '{a}', 'Lady {first}', '{a} {b}', 'Sea {a}', '{a} of the {b}', 'Miss {last}', '{b} {a}'],
    a: [
      'Serenity',
      'Aurora',
      'Solaris',
      'Odyssey',
      'Eclipse',
      'Kismet',
      'Nirvana',
      'Lionheart',
      'Phoenix',
      'Halcyon',
      'Valkyrie',
      'Infinity',
      'Seven Seas',
      'Majesty',
      'Radiance',
      'Tranquility',
      'Pegasus',
      'Atlantis',
      'Leviathan',
      'Sirocco',
      'Mistral',
      'Endeavour',
      'Calypso',
      'Polaris',
      'Destiny',
      'Vendetta',
      'Moonlight',
      'Northern Star',
    ],
    b: ['Blue', 'Golden', 'Silver', 'Wild', 'Royal', 'Ocean', 'Midnight', 'Morning', 'Silent', 'Sea'],
  },
  casino: {
    patterns: ['The {city} {b}', 'The {a}', '{a} {b}', '{last} {b}', 'The {a} {b} & Casino', '{a} Palace'],
    a: ['Golden Nugget', 'Royal Flush', 'Diamond', 'Lucky Seven', 'Silver Star', 'Monte', 'Grand Ace', 'Emerald', 'High Roller', 'Black Pearl', 'Sapphire', 'Gilded'],
    b: ['Grand', 'Palace', 'Resort', 'Casino', 'Club', 'Royale', 'Tower', 'Hotel'],
  },
  spirits_group: {
    patterns: ['{last} Spirits', '{a} Spirits Co.', '{last} & {last2} Distillers', '{a} {b}', '{last} Beverage Group'],
    a: ['Copper', 'Oak Barrel', 'Stillhouse', 'Grain & Barrel', 'Rickhouse', 'Cask', 'High Proof', 'Iron Still'],
    b: ['Spirits', 'Distillers', 'Brands', 'Spirits Group', 'Drinks Co.'],
  },
  venue: {
    patterns: ['{last} {b}', '{a} {b}', '{city} {b}', '{a} Field at {last} Park', 'The {a}', '{last} Family {b}', '{a} {b} at {city}', '{city} Memorial {b}', 'The {b} at {a} {c}'],
    a: [...GRAND, 'Victory', 'Champions', 'Founders', 'Legacy', 'Thunder', 'Liberty Bell', 'Riverfront', 'Harbor', 'Lakefront', 'Union', 'Centennial', 'Jubilee'],
    b: ['Stadium', 'Field', 'Park', 'Arena', 'Center', 'Coliseum', 'Dome', 'Garden', 'Pavilion', 'Bowl', 'Grounds', 'Fieldhouse', 'Ballpark', 'Forum'],
  },
  team: {
    patterns: ['{city} {b}', '{city} {a} {b}', '{a} {b}', '{city} {b} FC', 'FC {city}', '{city} United', 'Real {city}', '{city} City', 'Athletic {city}'],
    a: ['Royal', 'Iron', 'Golden', 'Midnight', 'Thunder', 'Storm', 'Steel', 'Crimson', 'Silver', 'Black', 'River', 'Mountain', 'Coastal', 'Desert', 'Northern', 'Atlantic', 'Pacific'],
    b: ['Hawks', 'Wolves', 'Lions', 'Titans', 'Knights', 'Kings', 'Rockets', 'Bolts', 'Raptors', 'Stallions', 'Mustangs', 'Pioneers', 'Rangers', 'Outlaws', 'Admirals', 'Sentinels', 'Vipers', 'Cyclones', 'Comets', 'Grizzlies', 'Barons', 'Monarchs', 'Pilots', 'Owls', 'Sharks', 'Phantoms', 'Generals', 'Captains', 'Foxes', 'Hornets'],
  },
  nonprofit: {
    patterns: ['The {last} Foundation', '{last} Family Foundation', 'The {a} {b}', '{a} {b}', '{city} {a} {b}', 'The {last} Institute for {c}', '{a} Fund for {c}', 'Friends of {city} {c}', 'The {last}–{last2} {b}'],
    a: ['Open Door', 'Bright Futures', 'New Horizons', 'Common Ground', 'First Light', 'Hope', 'Harbor', 'Second Chance', 'Lifeline', 'Stepping Stone', 'Kindred', 'Rising Tide', 'Evergreen', 'Beacon', 'Lantern', 'Compass'],
    b: ['Foundation', 'Trust', 'Fund', 'Institute', 'Initiative', 'Alliance', 'Project', 'Collective', 'Society', 'Endowment', 'Center'],
  },
  pet: {
    patterns: ['{a}', '{a}', '{a}', '{b}', 'Sir {a}', 'Little {a}', 'Big {a}', '{a} {last}'],
    a: ['Max', 'Bella', 'Luna', 'Charlie', 'Cooper', 'Daisy', 'Milo', 'Bailey', 'Rocky', 'Sadie', 'Teddy', 'Biscuit', 'Waffles', 'Pickles', 'Mochi', 'Nala', 'Ziggy', 'Bear', 'Duke', 'Rosie', 'Oreo', 'Pepper', 'Gizmo', 'Scout', 'Hazel', 'Winston', 'Olive', 'Murphy', 'Juniper', 'Tank', 'Peanut', 'Clover', 'Bentley', 'Coco', 'Rufus', 'Penny'],
    b: ['Captain Fluff', 'Professor Paws', 'Meatball', 'Noodle', 'Chewbacca', 'Gatsby', 'Sherlock', 'Pumpkin', 'Tater Tot', 'Sprinkles', 'Thor', 'Zeus', 'Cleo', 'Banjo', 'Dumpling'],
  },
  horse: {
    patterns: ['{a} {b}', '{a}', "{last}'s {b}", '{a} {c}', 'Dancing {b}', 'Midnight {b}', '{a} Express'],
    a: ['Secretariat', 'Thunder', 'Royal', 'Golden', 'Silent', 'Wild', 'Storm', 'Flying', 'Lucky', 'Bold', 'Majestic', 'Swift', 'Crimson', 'Silver', 'Noble', 'Blazing', 'Brave', 'Daring', 'Grand', 'Mighty'],
    b: ['Ruler', 'Dancer', 'Spirit', 'Legend', 'Charger', 'Runner', 'Prospect', 'Command', 'Victory', 'Gambler', 'Courage', 'Destiny', 'Fortune', 'Promise', 'Rhythm', 'Tempest', 'Jewel', 'Monarch', 'Arrow', 'Comet'],
  },
  plane: {
    patterns: ['{a}', '{a} One', '{last} {a}', 'Spirit of {city}', '{b} {a}', 'N{n}{last2initial}'],
    a: ['Skyhawk', 'Air {last}', 'Cloud Nine', 'Stratus', 'Jetstream', 'Tailwind', 'Altitude', 'Horizon', 'Zephyr', 'Falcon', 'Nimbus', 'Aurora', 'Contrail', 'Starlight', 'Firebird'],
    b: ['Silver', 'Midnight', 'Golden', 'Blue', 'Swift', 'High'],
  },
  program: {
    patterns: ['{city} {a} {b}', '{a} {b}', '{last} {b}', '{city} {b}', 'Team {city}', '{a} Elite {b}', '{city} Select'],
    a: ['Elite', 'Premier', 'United', 'Rising Stars', 'Future', 'Lightning', 'Thunder', 'Storm', 'Blaze', 'Velocity', 'Edge', 'Prime', 'Legacy', 'Pathway', 'Next Level'],
    b: ['Academy', 'Club', 'Athletics', 'Sports Club', 'Select', 'Youth Club', 'Training Center', 'Prep', 'Development Program'],
  },
  league: {
    patterns: ['{city} {a} {b}', '{a} {b}', '{last} {b}', '{city} Community {b}', '{city} Youth {b}', 'Play {city}'],
    a: ['Community', 'Youth', 'Neighborhood', 'All-Star', 'Kids', 'Hometown', 'Unity', 'Everyone Plays', 'Field Day'],
    b: ['League', 'Sports League', 'Athletic Association', 'Rec League', 'Sports Alliance', 'Play Association'],
  },
  holding: {
    patterns: ['{last} Holdings', '{a} Holdings', '{last} {b}', '{a} {b}', '{last} & {last2} {b}', '{a} {last} {b}', '{city} {b}'],
    a: GRAND,
    b: ['Holdings', 'Group', 'Capital', 'Partners', 'Enterprises', 'Industries', 'Ventures', 'Investments', 'Company', 'Family Office'],
  },
  museum: {
    patterns: ['The {last} Collection', '{last} {a} {b}', 'The {a} {b}', '{city} {a} {b}', 'The {last} {a} {b}'],
    a: ['Motor', 'Automotive', 'Classic Car', 'Speed', 'Heritage', 'Grand Touring'],
    b: ['Museum', 'Collection', 'Gallery', 'Hall', 'Motor House'],
  },
}

const OUTLET: Record<string, Kit> = {
  newspaper: {
    patterns: ['The {city} {b}', 'The {a} {b}', '{city} {a} {b}'],
    a: ['Daily', 'Morning', 'Evening', 'Sunday', 'Free'],
    b: ['Times', 'Herald', 'Tribune', 'Ledger', 'Post', 'Courier', 'Gazette', 'Observer', 'Chronicle', 'Sentinel'],
  },
  magazine: {
    patterns: ['{a}', '{a} {b}', 'The {a} {b}'],
    a: ['Vantage', 'Gilded', 'Atlas', 'Modern', 'Velvet', 'Prestige', 'Bold', 'Current', 'Vogue Street', 'Sterling'],
    b: ['Magazine', 'Monthly', 'Quarterly', 'Review', 'Weekly', 'Life'],
  },
  radio: { patterns: ['{a} {n} FM', '{city} {b}', 'The {a} {b}'], a: ['Hits', 'Talk', 'Classic', 'Kiss', 'Power', 'Wave', 'Rock', 'Jazz'], b: ['Radio', 'Talk Radio', 'Sound', 'Air', 'Broadcasting'] },
  tv: {
    patterns: ['{a} {b}', '{city} {b}', '{last} {b}', 'Channel {n}'],
    a: ['Liberty', 'Summit', 'Prime', 'Spectrum', 'Horizon', 'Eagle', 'Metro', 'Apex'],
    b: ['Network', 'Broadcasting', 'News', 'TV', 'Media Group'],
  },
  streaming: {
    patterns: ['{a}{b}', '{a} {b}', '{a}+'],
    a: ['Stream', 'Flix', 'View', 'Binge', 'Nova', 'Pulse', 'Glow', 'Vivid', 'Orbit', 'Ember'],
    b: ['Box', 'Play', 'Now', 'Max', 'Hub', 'TV', 'Go'],
  },
  podcast: {
    patterns: ['The {a} {b}', '{a} {b}', 'The {last} {b}', '{a} with {first}'],
    a: ['Deep', 'Honest', 'Unfiltered', 'Late Night', 'Off the Record', 'Big Money', 'Real', 'Inside'],
    b: ['Show', 'Hour', 'Podcast', 'Talks', 'Takes', 'Sessions'],
  },
}

/** Famous-sounding wine words for labels, by country style. */
const WINE = {
  France: {
    patterns: ['Château {last}', 'Château {a}', 'Domaine {last}', 'Domaine du {a}', 'Clos {a}', 'Maison {last}'],
    a: ['Belair', 'Montrose', 'Haut-Lieu', 'Beauvent', 'Les Pierres', 'Roche-Blanche', 'Saint-Clair', 'Bellevue', 'Grand Chêne', 'La Fontaine'],
  },
  Italy: {
    patterns: ['Tenuta {last}', 'Tenuta {a}', 'Castello {a}', 'Podere {a}', 'Villa {a}', 'Cantina {last}'],
    a: ['San Lorenzo', 'Montebello', 'Il Poggio', 'Le Colline', 'Sant’Elena', 'Bellavista', 'La Rocca', 'Monteverde', 'Il Cipresso'],
  },
  Spain: { patterns: ['Bodegas {last}', 'Bodegas {a}', 'Viña {a}', 'Finca {a}'], a: ['El Roble', 'La Cruz', 'Los Olivos', 'Santa Rosa', 'Valdeluna', 'El Castillo'] },
  Germany: { patterns: ['Weingut {last}', 'Weingut {a}', 'Schloss {a}'], a: ['Sonnenberg', 'Rosenhang', 'Steinberg', 'Goldtröpfchen', 'Himmelreich'] },
  Argentina: { patterns: ['Bodega {last}', 'Finca {a}', 'Viña {a}'], a: ['Los Andes', 'Alto Sol', 'La Piedra', 'Cielo Alto', 'El Cóndor'] },
  other: {
    patterns: ['{last} Estate', '{last} Family Vineyards', '{a} {b}', '{a} {b} Estate', '{last} {b}', 'House of {last}'],
    a: NATURE,
    b: ['Ridge', 'Hill', 'Creek', 'Rock', 'Ranch', 'Cellars', 'Vineyards', 'Bench', 'Run'],
  },
}

/** Distillery and brand names by spirit, the way each tradition names them. */
const STILL: Record<string, Kit> = {
  bourbon: {
    patterns: ['Old {last}', '{a} {b}', '{last} Distilling Co.', '{a} {b} Bourbon', 'Colonel {last}'],
    a: ['Buffalo', 'Copper', 'Elk', 'Iron Horse', 'Bluegrass', 'Wild Turkey Run', 'Barrel House', 'Limestone', 'Rebel'],
    b: ['Creek', 'Trace', 'Hollow', 'Ridge', 'Fork', 'Springs', 'Mill'],
  },
  scotch: {
    patterns: ['Glen{a}', 'Loch {b}', 'Ben {b}', 'Strath{a}', 'Glen {b}'],
    a: ['dornoch', 'cairn', 'morven', 'avon', 'lossie', 'tarran', 'fiddich', 'brae'],
    b: ['Morven', 'Ardoch', 'Dhu', 'Tarn', 'Eilean', 'Rannoch', 'Kinlochy'],
  },
  japanese: {
    patterns: ['{a}', '{a} {b}', 'The {a} Distillery'],
    a: ['Kirin-yama', 'Hoshizora', 'Akatsuki', 'Mizunara', 'Shiranui', 'Kagami', 'Tsukiyo', 'Hibana'],
    b: ['Whisky', 'Distillery', 'Single Malt'],
  },
  irish: {
    patterns: ["{last}'s", 'The {a} {b}', '{a} {b}', 'Old {a}'],
    a: ['Cork', 'Shamrock', 'Green Spot', 'Kilbeggan', 'Emerald', 'Bushmill', 'Liffey'],
    b: ['Whiskey', 'Distillery', 'Pot Still'],
  },
  tequila: { patterns: ['Casa {last}', 'Tequila {a}', 'Casa {a}', '{a}'], a: ['Azul', 'Dos Lunas', 'El Agave', 'Sol de Jalisco', 'Siete Leguas', 'La Piedra', 'Fuego', 'Corazón'], b: [] },
  mezcal: { patterns: ['Mezcal {a}', '{a}', 'Casa {a}'], a: ['del Maguey', 'Humo', 'Tierra Roja', 'Espíritu', 'Oaxaqueño', 'Montelobos'], b: [] },
  rum: {
    patterns: ['{a} Rum', '{last} Rum Co.', 'Captain {last}', '{a} {b}'],
    a: ['Mount', 'Black Tot', 'Coral', 'Trade Wind', 'Sugar Mill', 'Sea Breeze', 'Old Harbour'],
    b: ['Estate', 'Bay', 'Reserve', 'Rum Co.'],
  },
  gin: {
    patterns: ['{a} Gin', '{last} Dry Gin', 'The {a} Gin Co.', '{a} {b}'],
    a: ['Juniper', 'Botanist', 'Citadel', 'Fern', 'Monkey Tree', 'Garden', 'Old Tom', 'Thistle'],
    b: ['Gin', 'Distillery', 'Dry'],
  },
  vodka: { patterns: ['{a}', '{a} Vodka', '{last} Vodka'], a: ['Polar', 'Crystal', 'Belvar', 'Silverline', 'Arktika', 'Grey Wolf', 'Zubra', 'Frost'], b: [] },
  cognac: { patterns: ['Maison {last}', '{last} Cognac', 'Domaine {a}', 'Château {a}'], a: ['de Jarnac', 'Saint-Brice', 'Bellevue', 'du Fresne', 'Montmorin'], b: [] },
}

const FIRST: Record<Gender, string[]> = {
  male: [
    'James',
    'Liam',
    'Noah',
    'Mateo',
    'Elijah',
    'Lucas',
    'Henry',
    'Theo',
    'Marcus',
    'Diego',
    'Owen',
    'Caleb',
    'Isaac',
    'Andre',
    'Kai',
    'Samuel',
    'Julian',
    'Miles',
    'Rafael',
    'Felix',
    'Jasper',
    'Omar',
    'Dante',
    'Hugo',
    'Leo',
    'Ezra',
    'Malik',
    'Nico',
    'Rowan',
    'Victor',
  ],
  female: [
    'Olivia',
    'Emma',
    'Ava',
    'Sofia',
    'Mia',
    'Isabella',
    'Amara',
    'Chloe',
    'Layla',
    'Nora',
    'Zoe',
    'Grace',
    'Maya',
    'Elena',
    'Hazel',
    'Leah',
    'Aria',
    'Camila',
    'Iris',
    'Naomi',
    'Stella',
    'Vivian',
    'Priya',
    'Lucia',
    'Ruby',
    'Ivy',
    'Jade',
    'Freya',
    'Simone',
    'Talia',
  ],
}
const LAST = [
  'Langley',
  'Whitaker',
  'Montgomery',
  'Delacroix',
  'Okonkwo',
  'Nakamura',
  'Petrov',
  'Albright',
  'Thornton',
  'Kowalski',
  'Haddad',
  'Esposito',
  'Larsen',
  'Mbeki',
  'Sullivan',
  'Ortega',
  'Brennan',
  'Ainsley',
  'Calloway',
  'Devereaux',
  'Silva',
  'Johnson',
  'Garcia',
  'Nguyen',
  'Brown',
  'Okafor',
  'Miller',
  'Patel',
  'Rossi',
  'Kim',
  'Walker',
  'Lopez',
  'Bennett',
  'Murphy',
  'Reyes',
  'Hughes',
  'Sterling',
  'Hayes',
  'Whitman',
  'Caldwell',
  'Brooks',
  'Morgan',
  'Pierce',
  'Novak',
  'Shah',
  'Lindqvist',
  'Moreau',
  'Castillo',
  'Becker',
  'Tanaka',
  'Adeyemi',
  'Fitzgerald',
  'Vance',
  'Romero',
  'Hale',
  'Ashford',
]

/** Your last name and city, which most ideas use. */
export const nameCtx = (s: GameState, extra?: string, city?: string): NameContext => ({ last: s.character.lastName, city: city ?? cityOf(s).name, extra })

const pickOf =
  (rand: () => number) =>
  <T>(xs: T[]) =>
    xs[Math.floor(rand() * xs.length)]

export const randomFirst = (gender: Gender, rand: () => number = Math.random) => pickOf(rand)(FIRST[gender])
export const randomLast = (rand: () => number = Math.random) => pickOf(rand)(LAST)

/** A name idea for something you're about to name. Stays within `max` characters. */
export function nameIdea(kind: NameKind, ctx: NameContext, rand: () => number = Math.random, max = 40): string {
  for (let i = 0; i < 20; i++) {
    const n = oneIdea(kind, ctx, rand)
    if (n.length <= max) return n
  }
  return `${ctx.last} ${kind === 'casino' ? 'Casino' : 'Group'}`.slice(0, max)
}

function oneIdea(kind: NameKind, ctx: NameContext, rand: () => number): string {
  if (kind === 'company') return businessNameIdea((ctx.extra ?? 'consulting') as BusinessType, ctx.last, ctx.city, rand)
  const pick = pickOf(rand)
  const kit: Kit =
    kind === 'wine_label'
      ? { b: [], ...(WINE[(ctx.extra ?? 'other') as keyof typeof WINE] ?? WINE.other) }
      : kind === 'outlet'
        ? (OUTLET[ctx.extra ?? 'newspaper'] ?? OUTLET.newspaper)
        : kind === 'distillery'
          ? (STILL[ctx.extra ?? 'bourbon'] ?? STILL.bourbon)
          : KITS[kind]
  const last2 = pick(LAST.filter((n) => n !== ctx.last))
  return pick(kit.patterns)
    .replace('{a}', kit.a.length ? pick(kit.a) : ctx.last)
    .replace('{b}', kit.b.length ? pick(kit.b) : '')
    .replace('{last2}', last2)
    .replace('{last}', ctx.last)
    .replace('{city}', ctx.city)
    .replace('{first}', pick([...FIRST.male, ...FIRST.female]))
    .replace('{n}', String(Math.floor(rand() * 90) + 10))
    .replace('{c}', pick(C[kind] ?? kit.b))
    .replace('{last2initial}', last2[0])
    .replace('{last}', ctx.last)
    .replace(/\s+/g, ' ')
    .trim()
}

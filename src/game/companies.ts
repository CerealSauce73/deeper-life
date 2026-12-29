import type { Sector } from './types'

// The real companies behind the brands you can buy: who owns which make, where they're based,
// and, for listed ones, a rough starting share price. The people who run them are made up.

export type Region = 'us' | 'gb' | 'it' | 'de' | 'fr' | 'jp' | 'kr' | 'se' | 'ch' | 'cn' | 'br' | 'ca' | 'nl' | 'hr' | 'in' | 'dk' | 'za' | 'es' | 'tw' | 'au' | 'be' | 'sa' | 'mx'

/** How a maker names new models. */
export type NameStyle = 'italian' | 'number' | 'letter' | 'word' | 'british' | 'watch' | 'jet' | 'yacht' | 'bottle' | 'jewel'

export interface CompanyDef {
  name: string
  short: string
  region: Region
  hq: string
  founded: number
  sector: Sector
  /** Makes in the luxury catalog this company sells. */
  makes: string[]
  blurb: string
  /** Listed companies trade on the market; the rest are private. */
  ticker?: string
  price?: number
  /** Millions of shares. */
  shares?: number
  dividend?: number
  beta?: number
  /** Who owns a private company. */
  owner?: string
  style: NameStyle
  /** Run by a founder or family, who sits at the top instead of a board chair. */
  family?: boolean
  /** Investment and professional firms, which aren't run like ordinary companies. */
  firm?: Firm
  /** Partnerships: about how many partners own the firm. */
  partners?: number
  /** Investment firms: money managed, in billions. */
  aum?: number
  /** Made up for the game, to fill out the market next to the real companies. */
  fictional?: boolean
}

/** pe: buyouts, hedge: hedge funds, asset: fund managers, accounting and law: partnerships owned by their partners. */
export type Firm = 'pe' | 'hedge' | 'asset' | 'accounting' | 'law'
export const isPartnership = (c: { firm?: Firm }) => c.firm === 'accounting' || c.firm === 'law'

type Row = [name: string, short: string, region: Region, hq: string, founded: number, sector: Sector, makes: string[], style: NameStyle, blurb: string]
type Listed = [ticker: string, price: number, shares: number, dividend: number, beta: number]

const pub = (r: Row, l: Listed, family = false): CompanyDef => ({
  name: r[0],
  short: r[1],
  region: r[2],
  hq: r[3],
  founded: r[4],
  sector: r[5],
  makes: r[6],
  style: r[7],
  blurb: r[8],
  ticker: l[0],
  price: l[1],
  shares: l[2],
  dividend: l[3],
  beta: l[4],
  family,
})
const priv = (r: Row, owner: string, family = true): CompanyDef => ({
  name: r[0],
  short: r[1],
  region: r[2],
  hq: r[3],
  founded: r[4],
  sector: r[5],
  makes: r[6],
  style: r[7],
  blurb: r[8],
  owner,
  family,
})

/** Marks an investment or professional firm. Partnerships give a partner count instead of money managed. */
const firm = (c: CompanyDef, kind: Firm, aum: number, partners?: number): CompanyDef => ({ ...c, firm: kind, ...(aum ? { aum } : {}), ...(partners ? { partners } : {}) })

export const COMPANIES: Record<string, CompanyDef> = {
  // Cars
  toyota: pub(
    ['Toyota Motor', 'Toyota', 'jp', 'Toyota City', 1937, 'auto', ['Toyota', 'Lexus'], 'word', 'The biggest carmaker in the world, famous for building things that never break.'],
    ['TM', 190, 1300, 0.03, 0.8],
    true,
  ),
  ford: pub(
    ['Ford Motor Company', 'Ford', 'us', 'Dearborn', 1903, 'auto', ['Ford', 'Lincoln'], 'word', 'Trucks, Mustangs and the GT. Still part family-run after 120 years.'],
    ['F', 11, 4000, 0.05, 1.2],
    true,
  ),
  gm: pub(
    ['General Motors', 'GM', 'us', 'Detroit', 1908, 'auto', ['Chevrolet', 'Cadillac', 'GMC', 'Buick', 'Pontiac'], 'word', "Detroit's giant: Corvettes, Escalades and a lot of pickups."],
    ['GM', 50, 1000, 0.01, 1.2],
  ),
  tesla: pub(['Tesla', 'Tesla', 'us', 'Austin', 2003, 'auto', ['Tesla'], 'letter', 'Electric cars, batteries and a stock that does whatever it wants.'], ['TSLA', 330, 3200, 0, 2]),
  bmw: pub(['BMW Group', 'BMW', 'de', 'Munich', 1916, 'auto', ['BMW', 'Rolls-Royce'], 'letter', 'Bavarian sports sedans, plus Rolls-Royce at the very top.'], ['BMW', 95, 620, 0.05, 1], true),
  mercedes: pub(
    [
      'Mercedes-Benz Group',
      'Mercedes-Benz',
      'de',
      'Stuttgart',
      1926,
      'auto',
      ['Mercedes-Benz', 'Mercedes-AMG', 'Mercedes-Maybach'],
      'letter',
      'The three-pointed star: S-Classes, G-Wagens, AMG and Maybach.',
    ],
    ['MBG', 65, 960, 0.07, 1],
  ),
  vw: pub(
    ['Volkswagen Group', 'Volkswagen', 'de', 'Wolfsburg', 1937, 'auto', ['Volkswagen', 'Audi', 'Lamborghini', 'Bentley'], 'word', 'A family of brands from the Golf to Lamborghini and Bentley.'],
    ['VOW', 110, 500, 0.05, 1.1],
    true,
  ),
  porsche: pub(
    ['Porsche AG', 'Porsche', 'de', 'Stuttgart', 1931, 'auto', ['Porsche'], 'number', 'The 911 and everything that grew from it. Still guided by the Porsche and Piëch families.'],
    ['P911', 50, 911, 0.04, 1],
    true,
  ),
  ferrari: pub(
    ['Ferrari', 'Ferrari', 'it', 'Maranello', 1939, 'auto', ['Ferrari'], 'italian', 'Prancing horse, racing first. Picks its buyers as carefully as they pick it.'],
    ['RACE', 450, 180, 0.007, 0.9],
  ),
  stellantis: pub(
    [
      'Stellantis',
      'Stellantis',
      'nl',
      'Amsterdam',
      2021,
      'auto',
      ['Jeep', 'Dodge', 'Ram', 'Alfa Romeo', 'Maserati', 'Lancia', 'Plymouth'],
      'italian',
      'Jeep, Ram, Dodge, Alfa Romeo and Maserati under one roof.',
    ],
    ['STLA', 10, 2900, 0.06, 1.3],
  ),
  honda: pub(
    ['Honda Motor', 'Honda', 'jp', 'Tokyo', 1948, 'auto', ['Honda', 'Acura'], 'letter', 'Engines for everything: cars, bikes, the NSX and even a business jet.'],
    ['HMC', 30, 1500, 0.04, 0.8],
  ),
  nissan: pub(['Nissan Motor', 'Nissan', 'jp', 'Yokohama', 1933, 'auto', ['Nissan', 'Datsun'], 'letter', 'The GT-R, the Z, and a long climb back from hard times.'], ['NSANY', 6, 1900, 0.01, 1.4]),
  hyundai: pub(
    ['Hyundai Motor Group', 'Hyundai', 'kr', 'Seoul', 1967, 'auto', ['Hyundai', 'Kia', 'Genesis'], 'word', 'Hyundai, Kia and Genesis: the fastest climber in the business.'],
    ['HYMTF', 60, 700, 0.04, 1],
    true,
  ),
  subaru: pub(['Subaru Corporation', 'Subaru', 'jp', 'Tokyo', 1953, 'auto', ['Subaru'], 'word', 'Boxer engines, all-wheel drive and rally blue.'], ['FUJHY', 18, 730, 0.04, 0.9]),
  mazda: pub(['Mazda Motor', 'Mazda', 'jp', 'Hiroshima', 1920, 'auto', ['Mazda'], 'word', 'The Miata, the rotary and a stubborn love of driving.'], ['MZDAY', 7, 630, 0.04, 1]),
  mitsubishi: pub(['Mitsubishi Motors', 'Mitsubishi', 'jp', 'Tokyo', 1970, 'auto', ['Mitsubishi'], 'word', 'Evo legends and sensible crossovers.'], ['MMTOF', 3, 1490, 0.03, 1.2]),
  geely: pub(
    ['Geely Holding', 'Geely', 'cn', 'Hangzhou', 1986, 'auto', ['Volvo', 'Polestar', 'Lotus'], 'word', 'Owner of Volvo, Polestar and Lotus, and growing fast.'],
    ['GELYY', 40, 1000, 0.02, 1.4],
    true,
  ),
  tata: pub(['Tata Motors', 'Tata', 'in', 'Mumbai', 1945, 'auto', ['Jaguar', 'Land Rover'], 'british', 'The Indian giant that owns Jaguar and Land Rover.'], ['TTM', 9, 3700, 0.02, 1.2]),
  rivian: pub(['Rivian', 'Rivian', 'us', 'Irvine', 2009, 'auto', ['Rivian'], 'letter', 'Electric trucks for people who actually go outside.'], ['RIVN', 13, 1200, 0, 2]),
  lucid: pub(['Lucid Group', 'Lucid', 'us', 'Newark, California', 2007, 'auto', ['Lucid'], 'word', 'Long-range electric luxury, backed by a sovereign fund.'], ['LCID', 20, 300, 0, 2.2]),
  aston: pub(
    ['Aston Martin Lagonda', 'Aston Martin', 'gb', 'Gaydon', 1913, 'auto', ['Aston Martin'], 'british', "James Bond's carmaker, forever one rescue away from greatness."],
    ['AML', 12, 100, 0, 1.8],
  ),
  mclaren: priv(['McLaren Group', 'McLaren', 'gb', 'Woking', 1985, 'auto', ['McLaren'], 'number', 'Formula 1 engineering in road cars.'], 'a Gulf investment fund', false),
  bugatti: priv(
    ['Bugatti Rimac', 'Bugatti Rimac', 'hr', 'Zagreb', 2021, 'auto', ['Bugatti', 'Rimac'], 'word', 'Bugatti hypercars and Rimac electric hypercars, run out of Croatia.'],
    'its founder, Porsche and investors',
  ),
  pagani: priv(['Pagani Automobili', 'Pagani', 'it', 'San Cesario sul Panaro', 1992, 'auto', ['Pagani'], 'italian', 'Hand-built hypercars, a few dozen a year.'], 'the Pagani family'),
  koenigsegg: priv(['Koenigsegg Automotive', 'Koenigsegg', 'se', 'Ängelholm', 1994, 'auto', ['Koenigsegg'], 'word', 'Swedish hypercars that keep breaking speed records.'], 'its founder'),
  hennessey: priv(['Hennessey Special Vehicles', 'Hennessey', 'us', 'Sealy, Texas', 1991, 'auto', ['Hennessey'], 'word', 'Texas tuners who built their own hypercar.'], 'the Hennessey family'),
  gma: priv(
    ['Gordon Murray Automotive', 'Gordon Murray', 'gb', 'Windlesham', 2017, 'auto', ['Gordon Murray'], 'letter', 'Featherweight analog supercars from the man behind the McLaren F1.'],
    'its founder',
  ),
  shelby: priv(['Shelby American', 'Shelby', 'us', 'Las Vegas', 1962, 'auto', ['Shelby'], 'word', 'Cobras and GT500s from the house Carroll Shelby built.'], 'Shelby family interests'),
  delorean: priv(['DeLorean Motor Company', 'DeLorean', 'us', 'Humble, Texas', 1995, 'auto', ['DeLorean'], 'letter', 'Keeps the stainless-steel DMC-12 on the road.'], 'a small Texas outfit', false),
  // Boats
  ferretti: pub(['Ferretti Group', 'Ferretti', 'it', 'Forlì', 1968, 'leisure', ['Riva'], 'yacht', 'Riva runabouts and big Italian motor yachts.'], ['YACHT', 3.2, 340, 0.03, 1.3]),
  sanlorenzo: pub(['Sanlorenzo', 'Sanlorenzo', 'it', 'Ameglia', 1958, 'leisure', ['Sanlorenzo'], 'yacht', 'Made-to-measure yachts and superyachts.'], ['SL', 35, 35, 0.02, 1.3], true),
  brunswick: pub(['Brunswick Corporation', 'Brunswick', 'us', 'Mettawa, Illinois', 1845, 'leisure', ['Boston Whaler'], 'yacht', 'The biggest boat company in America.'], ['BC', 60, 66, 0.025, 1.4]),
  mastercraft: pub(['MasterCraft Boat Holdings', 'MasterCraft', 'us', 'Vonore, Tennessee', 1968, 'leisure', ['MasterCraft'], 'yacht', 'Wake and ski boats.'], ['MCFT', 20, 17, 0, 1.5]),
  beneteau: pub(
    ['Groupe Beneteau', 'Beneteau', 'fr', 'Saint-Gilles-Croix-de-Vie', 1884, 'leisure', ['Beneteau', 'Lagoon'], 'yacht', 'Sailboats and Lagoon catamarans by the thousand.'],
    ['BEN', 10, 80, 0.03, 1.3],
    true,
  ),
  yamaha: pub(['Yamaha Motor', 'Yamaha', 'jp', 'Iwata', 1955, 'leisure', ['Yamaha'], 'word', 'Motorbikes, outboards and jet boats.'], ['YAMHF', 8, 1000, 0.03, 1]),
  brp: pub(['BRP', 'BRP', 'ca', 'Valcourt, Quebec', 2003, 'leisure', ['Sea-Doo'], 'word', 'Sea-Doo, Ski-Doo and other ways to get wet or cold fast.'], ['DOOO', 50, 73, 0.01, 1.5], true),
  polaris: pub(['Polaris', 'Polaris', 'us', 'Medina, Minnesota', 1954, 'leisure', ['Bennington'], 'yacht', 'Off-road vehicles and Bennington pontoon boats.'], ['PII', 45, 56, 0.05, 1.4]),
  azimut: priv(
    ['Azimut Benetti', 'Azimut Benetti', 'it', 'Avigliana', 1969, 'leisure', ['Azimut', 'Benetti'], 'yacht', 'The biggest yacht builder in the world, still family-run.'],
    'the Vitelli family',
  ),
  feadship: priv(['Feadship', 'Feadship', 'nl', 'Aalsmeer', 1949, 'leisure', ['Feadship'], 'yacht', 'Dutch superyachts, built only to order.'], 'two Dutch shipbuilding families'),
  lurssen: priv(['Lürssen', 'Lürssen', 'de', 'Bremen', 1875, 'leisure', ['Lürssen'], 'yacht', 'Builder of the biggest private yachts afloat.'], 'the Lürssen family'),
  oceanco: priv(['Oceanco', 'Oceanco', 'nl', 'Alblasserdam', 1987, 'leisure', ['Oceanco'], 'yacht', 'Gigayachts with their own submarines.'], 'a private owner', false),
  sunseeker: priv(['Sunseeker International', 'Sunseeker', 'gb', 'Poole', 1969, 'leisure', ['Sunseeker'], 'yacht', 'British performance yachts, as seen in Bond films.'], 'an investment group', false),
  princess: priv(['Princess Yachts', 'Princess', 'gb', 'Plymouth', 1965, 'leisure', ['Princess'], 'yacht', 'Plymouth-built flybridge yachts.'], 'a private equity firm', false),
  swan: priv(['Nautor Swan', 'Nautor Swan', 'it', 'Jakobstad', 1966, 'leisure', ['Nautor Swan'], 'yacht', 'Blue-water sailing yachts with a cult following.'], 'the Ferragamo family'),
  // Aircraft
  gd: pub(['General Dynamics', 'General Dynamics', 'us', 'Reston, Virginia', 1952, 'aerospace', ['Gulfstream'], 'jet', 'Defense giant that also builds Gulfstream jets.'], ['GD', 280, 270, 0.02, 0.8]),
  bombardier: pub(['Bombardier', 'Bombardier', 'ca', 'Montreal', 1942, 'aerospace', ['Bombardier'], 'jet', 'Challenger and Global business jets.'], ['BBD', 110, 100, 0, 1.6], true),
  embraer: pub(['Embraer', 'Embraer', 'br', 'São José dos Campos', 1969, 'aerospace', ['Embraer'], 'jet', 'Phenom and Praetor jets from Brazil.'], ['ERJ', 40, 185, 0.01, 1.3]),
  textron: pub(['Textron', 'Textron', 'us', 'Providence', 1923, 'aerospace', ['Cessna', 'Bell'], 'jet', 'Cessna planes, Citation jets and Bell helicopters.'], ['TXT', 75, 185, 0.001, 1.1]),
  boeing: pub(['Boeing', 'Boeing', 'us', 'Arlington, Virginia', 1916, 'aerospace', ['Boeing'], 'jet', 'Airliners, and the BBJ for buyers who want one of their own.'], ['BA', 220, 760, 0, 1.4]),
  airbus: pub(['Airbus', 'Airbus', 'fr', 'Toulouse', 1970, 'aerospace', ['Airbus'], 'jet', 'Airliners and helicopters.'], ['AIR', 210, 790, 0.01, 1.1]),
  dassault: pub(['Dassault Aviation', 'Dassault', 'fr', 'Paris', 1929, 'aerospace', ['Dassault'], 'jet', 'Rafale fighters and Falcon business jets.'], ['AM', 330, 78, 0.01, 0.9], true),
  leonardo: pub(['Leonardo', 'Leonardo', 'it', 'Rome', 1948, 'aerospace', ['Leonardo'], 'jet', 'Helicopters, defense and space.'], ['LDO', 55, 578, 0.01, 1]),
  pilatus: priv(['Pilatus Aircraft', 'Pilatus', 'ch', 'Stans', 1939, 'aerospace', ['Pilatus'], 'jet', 'Swiss turboprops that land anywhere.'], 'Swiss investors', false),
  cirrus: priv(['Cirrus Aircraft', 'Cirrus', 'us', 'Duluth', 1984, 'aerospace', ['Cirrus'], 'jet', 'Small planes with a parachute for the whole airplane.'], 'a state-backed aviation group', false),
  robinson: priv(['Robinson Helicopter', 'Robinson', 'us', 'Torrance', 1973, 'aerospace', ['Robinson'], 'jet', 'The most popular light helicopters in the world.'], 'its founding family'),
  piper: priv(['Piper Aircraft', 'Piper', 'us', 'Vero Beach', 1927, 'aerospace', ['Piper'], 'jet', 'Trainers and the M-series.'], 'a foreign government fund', false),
  daher: priv(['Daher', 'Daher', 'fr', 'Paris', 1863, 'aerospace', ['Daher'], 'jet', 'The very fast TBM turboprops.'], 'the Daher family'),
  // Watches and jewelry
  lvmh: pub(
    [
      'LVMH',
      'LVMH',
      'fr',
      'Paris',
      1987,
      'luxury',
      ['TAG Heuer', 'Hublot', 'Bulgari', 'Tiffany & Co.', 'Chaumet', 'Dom Pérignon', 'Krug', 'Hennessy', "Château d'Yquem"],
      'watch',
      'The biggest luxury group on earth, controlled by one family.',
    ],
    ['MC', 650, 500, 0.02, 1.1],
    true,
  ),
  richemont: pub(
    [
      'Richemont',
      'Richemont',
      'ch',
      'Geneva',
      1988,
      'luxury',
      ['Cartier', 'Van Cleef & Arpels', 'Vacheron Constantin', 'A. Lange & Söhne', 'Jaeger-LeCoultre', 'IWC', 'Panerai'],
      'watch',
      'Cartier, Van Cleef and a cabinet of great watchmakers.',
    ],
    ['CFR', 180, 590, 0.02, 1],
    true,
  ),
  swatch: pub(
    ['Swatch Group', 'Swatch Group', 'ch', 'Biel', 1983, 'luxury', ['Omega', 'Tissot', 'Harry Winston'], 'watch', 'Omega, Tissot and Harry Winston, still run by the Hayek family.'],
    ['UHR', 190, 52, 0.03, 1],
    true,
  ),
  kering: pub(['Kering', 'Kering', 'fr', 'Paris', 1963, 'luxury', ['Boucheron'], 'jewel', 'Gucci, Saint Laurent and the jeweler Boucheron.'], ['KER', 230, 123, 0.03, 1.2], true),
  pandora: pub(['Pandora', 'Pandora', 'dk', 'Copenhagen', 1982, 'luxury', ['Pandora'], 'jewel', 'Charm bracelets sold everywhere.'], ['PNDRY', 175, 80, 0.02, 1.1]),
  seiko: pub(['Seiko Group', 'Seiko', 'jp', 'Tokyo', 1881, 'luxury', ['Seiko', 'Grand Seiko'], 'watch', 'From cheap divers to Grand Seiko.'], ['SEIKO', 35, 41, 0.02, 0.9], true),
  anglo: pub(['Anglo American', 'Anglo American', 'gb', 'London', 1917, 'industrial', ['De Beers'], 'jewel', 'Mining giant and owner of De Beers diamonds.'], ['AAL', 30, 1200, 0.04, 1.3]),
  rolex: priv(
    ['Rolex', 'Rolex', 'ch', 'Geneva', 1905, 'luxury', ['Rolex', 'Tudor'], 'watch', 'Owned by a foundation, never sold a share, and decides who gets a Daytona.'],
    'the Hans Wilsdorf Foundation',
    false,
  ),
  patek: priv(['Patek Philippe', 'Patek Philippe', 'ch', 'Geneva', 1839, 'luxury', ['Patek Philippe'], 'watch', 'You never actually own a Patek, apparently.'], 'the Stern family'),
  ap: priv(
    ['Audemars Piguet', 'Audemars Piguet', 'ch', 'Le Brassus', 1875, 'luxury', ['Audemars Piguet'], 'watch', 'The Royal Oak and the founding families who still own it.'],
    'the founding families',
  ),
  rm: priv(['Richard Mille', 'Richard Mille', 'ch', 'Les Breuleux', 2001, 'luxury', ['Richard Mille'], 'watch', 'Featherlight watches at supercar prices.'], 'its founders'),
  breitling: priv(['Breitling', 'Breitling', 'ch', 'Grenchen', 1884, 'luxury', ['Breitling'], 'watch', 'Pilot watches with a lot going on.'], 'a private equity group', false),
  journe: priv(['F.P. Journe', 'F.P. Journe', 'ch', 'Geneva', 1999, 'luxury', ['F.P. Journe'], 'watch', 'An independent whose watches have waiting lists for the waiting list.'], 'its founder'),
  jacob: priv(['Jacob & Co.', 'Jacob & Co.', 'us', 'New York', 1986, 'luxury', ['Jacob & Co.'], 'watch', 'Diamond-encrusted everything.'], 'its founder'),
  graff: priv(['Graff', 'Graff', 'gb', 'London', 1960, 'luxury', ['Graff'], 'jewel', 'The great diamond house of London.'], 'the Graff family'),
  chopard: priv(['Chopard', 'Chopard', 'ch', 'Geneva', 1860, 'luxury', ['Chopard'], 'jewel', 'Watches, jewelry and the Cannes Palme d’Or.'], 'the Scheufele family'),
  messika: priv(['Messika', 'Messika', 'fr', 'Paris', 2005, 'luxury', ['Messika'], 'jewel', 'Modern Parisian diamonds.'], 'its founder'),
  yurman: priv(['David Yurman', 'David Yurman', 'us', 'New York', 1980, 'luxury', ['David Yurman'], 'jewel', 'The cable bracelet.'], 'the Yurman family'),
  mikimoto: priv(['Mikimoto', 'Mikimoto', 'jp', 'Tokyo', 1893, 'luxury', ['Mikimoto'], 'jewel', 'Inventors of the cultured pearl.'], 'the Mikimoto family'),
  // Drinks
  diageo: pub(['Diageo', 'Diageo', 'gb', 'London', 1997, 'food', ['Port Ellen'], 'bottle', 'Johnnie Walker, Guinness, and the ghost distillery Port Ellen.'], ['DEO', 110, 560, 0.035, 0.7]),
  remy: pub(['Rémy Cointreau', 'Rémy Cointreau', 'fr', 'Paris', 1990, 'food', ['Rémy Martin'], 'bottle', 'Cognac houses, family-controlled.'], ['RCO', 60, 52, 0.03, 0.9], true),
  edrington: priv(['Edrington', 'Edrington', 'gb', 'Glasgow', 1961, 'food', ['The Macallan'], 'bottle', 'Owner of The Macallan, run for a charitable trust.'], 'a charitable trust', false),
  suntory: priv(['Suntory Holdings', 'Suntory', 'jp', 'Osaka', 1899, 'food', ['Suntory', 'Bowmore'], 'bottle', 'Japanese whisky and Islay malts.'], 'the Torii family'),
  sazerac: priv(
    ['Sazerac Company', 'Sazerac', 'us', 'New Orleans', 1850, 'food', ['Buffalo Trace', 'Pappy Van Winkle', "Blanton's"], 'bottle', 'The bourbon everyone fights over.'],
    'the Goldring family',
  ),
  // The rest of the market: big real companies across every sector. Some are run by founders or families, who sit at the top.
  // Tech
  apple: pub(['Apple', 'Apple', 'us', 'Cupertino', 1976, 'tech', [], 'word', 'iPhones, Macs and the most valuable brand on earth.'], ['AAPL', 230, 14900, 0.004, 1.1]),
  microsoft: pub(['Microsoft', 'Microsoft', 'us', 'Redmond', 1975, 'tech', [], 'word', 'Windows, Office, Xbox and a giant cloud.'], ['MSFT', 450, 7430, 0.007, 1]),
  nvidia: pub(['Nvidia', 'Nvidia', 'us', 'Santa Clara', 1993, 'tech', [], 'word', 'The chips the AI boom runs on, still led by a founder.'], ['NVDA', 170, 24400, 0.0002, 1.8], true),
  alphabet: pub(['Alphabet', 'Alphabet', 'us', 'Mountain View', 1998, 'tech', [], 'word', 'Google, YouTube and Waymo. The founders still hold the votes.'], ['GOOGL', 190, 12200, 0.004, 1.1], true),
  amazon: pub(['Amazon', 'Amazon', 'us', 'Seattle', 1994, 'retail', [], 'word', 'The everything store and the cloud the internet runs on.'], ['AMZN', 220, 10600, 0, 1.2], true),
  meta: pub(['Meta Platforms', 'Meta', 'us', 'Menlo Park', 2004, 'tech', [], 'word', 'Facebook, Instagram and WhatsApp, run by its founder.'], ['META', 700, 2520, 0.003, 1.3], true),
  oracle: pub(['Oracle', 'Oracle', 'us', 'Austin', 1977, 'tech', [], 'word', 'Databases, cloud and a founder who owns a Hawaiian island.'], ['ORCL', 230, 2800, 0.008, 1.1], true),
  coreweave: pub(['CoreWeave', 'CoreWeave', 'us', 'Livingston', 2017, 'tech', [], 'word', 'A crypto miner turned AI cloud, renting out Nvidia chips by the hour.'], ['CRWV', 100, 490, 0, 2]),
  digitalocean: pub(['DigitalOcean', 'DigitalOcean', 'us', 'New York', 2011, 'tech', [], 'word', 'Simple, cheap cloud servers for developers and small companies.'], ['DOCN', 35, 92, 0, 1.4]),
  akamai: pub(['Akamai Technologies', 'Akamai', 'us', 'Cambridge', 1998, 'tech', [], 'word', 'The network that delivers a big slice of the web, now selling cloud too.'], ['AKAM', 80, 150, 0, 0.8]),
  broadcom: pub(['Broadcom', 'Broadcom', 'us', 'Palo Alto', 1991, 'tech', [], 'word', 'Chips and software in nearly everything with a plug.'], ['AVGO', 290, 4700, 0.008, 1.3]),
  tsmc: pub(['Taiwan Semiconductor', 'TSMC', 'tw', 'Hsinchu', 1987, 'tech', [], 'word', 'Makes the most advanced chips in the world for everyone else.'], ['TSM', 230, 5190, 0.012, 1.2]),
  samsung: pub(['Samsung Electronics', 'Samsung', 'kr', 'Suwon', 1969, 'tech', [], 'word', 'Phones, memory chips and TVs, steered by the Lee family.'], ['SSNLF', 45, 5900, 0.025, 1], true),
  intel: pub(['Intel', 'Intel', 'us', 'Santa Clara', 1968, 'tech', [], 'word', 'The old king of chips, fighting to get back on top.'], ['INTC', 22, 4370, 0, 1.2]),
  amd: pub(['Advanced Micro Devices', 'AMD', 'us', 'Santa Clara', 1969, 'tech', [], 'word', 'Processors and AI chips, the comeback story of the decade.'], ['AMD', 160, 1620, 0, 1.8]),
  salesforce: pub(['Salesforce', 'Salesforce', 'us', 'San Francisco', 1999, 'tech', [], 'word', 'Business software, led by its founder.'], ['CRM', 260, 960, 0.006, 1.2], true),
  adobe: pub(['Adobe', 'Adobe', 'us', 'San Jose', 1982, 'tech', [], 'word', 'Photoshop, PDFs and the tools every designer uses.'], ['ADBE', 380, 425, 0, 1.2]),
  ibm: pub(['IBM', 'IBM', 'us', 'Armonk', 1911, 'tech', [], 'word', 'Big Blue: mainframes, consulting and quantum computers.'], ['IBM', 260, 930, 0.026, 0.8]),
  cisco: pub(['Cisco Systems', 'Cisco', 'us', 'San Jose', 1984, 'tech', [], 'word', 'The routers and switches behind the internet.'], ['CSCO', 68, 3960, 0.024, 0.9]),
  qualcomm: pub(['Qualcomm', 'Qualcomm', 'us', 'San Diego', 1985, 'tech', [], 'word', 'The chips inside most of the phones on earth.'], ['QCOM', 155, 1100, 0.022, 1.3]),
  asml: pub(['ASML', 'ASML', 'nl', 'Veldhoven', 1984, 'tech', [], 'word', 'The only company that makes the machines for the best chips.'], ['ASML', 750, 393, 0.009, 1.3]),
  sap: pub(['SAP', 'SAP', 'de', 'Walldorf', 1972, 'tech', [], 'word', 'The software big companies run their books on.'], ['SAP', 290, 1170, 0.009, 1]),
  dell: pub(['Dell Technologies', 'Dell', 'us', 'Round Rock', 1984, 'tech', [], 'word', 'PCs and AI servers, still run by the man who started it in a dorm.'], ['DELL', 125, 680, 0.015, 1.3], true),
  palantir: pub(['Palantir Technologies', 'Palantir', 'us', 'Denver', 2003, 'tech', [], 'word', 'Data software for spies, soldiers and big companies.'], ['PLTR', 150, 2360, 0, 2.2], true),
  shopify: pub(['Shopify', 'Shopify', 'ca', 'Ottawa', 2006, 'tech', [], 'word', 'The online stores behind millions of brands, founder-led.'], ['SHOP', 110, 1300, 0, 1.9], true),
  alibaba: pub(['Alibaba Group', 'Alibaba', 'cn', 'Hangzhou', 1999, 'tech', [], 'word', "China's biggest online marketplace and cloud."], ['BABA', 120, 2300, 0.01, 1.2]),
  tencent: pub(['Tencent', 'Tencent', 'cn', 'Shenzhen', 1998, 'tech', [], 'word', 'WeChat and the biggest video game company in the world.'], ['TCEHY', 65, 9200, 0.008, 1.1], true),
  tcs: pub(['Tata Consultancy Services', 'TCS', 'in', 'Mumbai', 1968, 'tech', [], 'word', 'The giant of Indian IT, part of the Tata empire.'], ['TCS', 40, 3620, 0.03, 0.8], true),
  infosys: pub(['Infosys', 'Infosys', 'in', 'Bangalore', 1981, 'tech', [], 'word', 'Software and consulting from Bangalore.'], ['INFY', 18, 4140, 0.025, 0.9]),
  roblox: pub(['Roblox', 'Roblox', 'us', 'San Mateo', 2004, 'tech', [], 'word', 'The game where kids build the games, founder-run.'], ['RBLX', 100, 680, 0, 1.9], true),
  // Finance
  jpm: pub(['JPMorgan Chase', 'JPMorgan', 'us', 'New York', 1799, 'finance', [], 'word', 'The biggest bank in America.'], ['JPM', 280, 2780, 0.02, 1.1]),
  bofa: pub(['Bank of America', 'Bank of America', 'us', 'Charlotte', 1904, 'finance', [], 'word', 'Branches in every town and Merrill Lynch on top.'], ['BAC', 46, 7600, 0.023, 1.2]),
  wells: pub(['Wells Fargo', 'Wells Fargo', 'us', 'San Francisco', 1852, 'finance', [], 'word', 'The stagecoach bank.'], ['WFC', 78, 3250, 0.021, 1.1]),
  citi: pub(['Citigroup', 'Citi', 'us', 'New York', 1812, 'finance', [], 'word', 'The most global of the big American banks.'], ['C', 85, 1870, 0.027, 1.3]),
  goldman: pub(['Goldman Sachs', 'Goldman Sachs', 'us', 'New York', 1869, 'finance', [], 'word', 'The investment bank everyone loves to hate and wants to work at.'], ['GS', 650, 310, 0.019, 1.3]),
  morganstanley: pub(['Morgan Stanley', 'Morgan Stanley', 'us', 'New York', 1935, 'finance', [], 'word', 'Investment banking and money for the rich.'], ['MS', 135, 1600, 0.028, 1.3]),
  berkshire: pub(['Berkshire Hathaway', 'Berkshire', 'us', 'Omaha', 1839, 'finance', [], 'word', 'Insurance, railroads, candy and a pile of cash, run from Omaha.'], ['BRK', 480, 2160, 0, 0.8], true),
  blackrock: firm(pub(['BlackRock', 'BlackRock', 'us', 'New York', 1988, 'finance', [], 'word', 'The biggest money manager in the world.'], ['BLK', 1050, 155, 0.02, 1.2], true), 'asset', 12000),
  blackstone: firm(
    pub(['Blackstone', 'Blackstone', 'us', 'New York', 1985, 'finance', [], 'word', 'Private equity and the biggest landlord on earth, founder-run.'], ['BX', 160, 1230, 0.03, 1.5], true),
    'pe',
    1200,
  ),
  kkr: firm(pub(['KKR', 'KKR', 'us', 'New York', 1976, 'finance', [], 'word', 'The buyout firm that wrote the book on leveraged deals.'], ['KKR', 130, 890, 0.005, 1.6], true), 'pe', 650),
  visa: pub(['Visa', 'Visa', 'us', 'San Francisco', 1958, 'finance', [], 'word', 'A slice of almost every card swipe.'], ['V', 350, 1950, 0.007, 0.9]),
  mastercard: pub(['Mastercard', 'Mastercard', 'us', 'Purchase, New York', 1966, 'finance', [], 'word', 'The other slice of every card swipe.'], ['MA', 570, 910, 0.005, 1]),
  amex: pub(['American Express', 'Amex', 'us', 'New York', 1850, 'finance', [], 'word', 'Platinum and Centurion cards for big spenders.'], ['AXP', 300, 700, 0.01, 1.2]),
  schwab: pub(['Charles Schwab', 'Schwab', 'us', 'Westlake, Texas', 1971, 'finance', [], 'word', 'The discount broker that grew into a giant.'], ['SCHW', 90, 1820, 0.012, 1], true),
  paypal: pub(['PayPal', 'PayPal', 'us', 'San Jose', 1998, 'finance', [], 'word', 'Online payments and Venmo.'], ['PYPL', 70, 980, 0, 1.4]),
  coinbase: pub(['Coinbase', 'Coinbase', 'us', 'New York', 2012, 'finance', [], 'word', 'The biggest crypto exchange in America, founder-led.'], ['COIN', 300, 255, 0, 2.5], true),
  hsbc: pub(['HSBC Holdings', 'HSBC', 'gb', 'London', 1865, 'finance', [], 'word', 'The bank that grew up in Hong Kong.'], ['HSBC', 60, 3500, 0.055, 1]),
  ubs: pub(['UBS Group', 'UBS', 'ch', 'Zurich', 1862, 'finance', [], 'word', 'The private bank of the world’s rich.'], ['UBS', 32, 3200, 0.02, 1.2]),
  mufg: pub(['Mitsubishi UFJ Financial', 'MUFG', 'jp', 'Tokyo', 2005, 'finance', [], 'word', "Japan's biggest bank."], ['MUFG', 13, 12000, 0.03, 1]),
  brookfield: pub(
    ['Brookfield Corporation', 'Brookfield', 'ca', 'Toronto', 1899, 'finance', [], 'word', 'Owns office towers, power plants and pipelines on every continent.'],
    ['BN', 60, 1650, 0.006, 1.4],
  ),
  softbank: pub(['SoftBank Group', 'SoftBank', 'jp', 'Tokyo', 1981, 'finance', [], 'word', 'Giant tech bets, made by its founder.'], ['SFTB', 70, 1470, 0.005, 1.6], true),
  // Health
  unitedhealth: pub(['UnitedHealth Group', 'UnitedHealth', 'us', 'Minnetonka', 1977, 'health', [], 'word', 'The biggest health insurer in America.'], ['UNH', 300, 905, 0.028, 0.7]),
  lilly: pub(['Eli Lilly', 'Lilly', 'us', 'Indianapolis', 1876, 'health', [], 'word', 'Insulin, and the weight-loss drugs everyone wants.'], ['LLY', 780, 900, 0.008, 0.6]),
  jnj: pub(['Johnson & Johnson', 'J&J', 'us', 'New Brunswick', 1886, 'health', [], 'word', 'Medicines and medical devices.'], ['JNJ', 160, 2410, 0.032, 0.5]),
  pfizer: pub(['Pfizer', 'Pfizer', 'us', 'New York', 1849, 'health', [], 'word', 'One of the oldest and biggest drugmakers.'], ['PFE', 25, 5680, 0.068, 0.7]),
  merck: pub(['Merck & Co.', 'Merck', 'us', 'Rahway', 1891, 'health', [], 'word', 'Keytruda and a long line of vaccines.'], ['MRK', 82, 2510, 0.039, 0.5]),
  abbvie: pub(['AbbVie', 'AbbVie', 'us', 'North Chicago', 2013, 'health', [], 'word', 'Humira, Botox and immunology drugs.'], ['ABBV', 190, 1770, 0.034, 0.6]),
  novo: pub(['Novo Nordisk', 'Novo Nordisk', 'dk', 'Bagsværd', 1923, 'health', [], 'word', 'Diabetes and Ozempic, controlled by a foundation.'], ['NVO', 70, 4440, 0.02, 0.8]),
  roche: pub(['Roche Holding', 'Roche', 'ch', 'Basel', 1896, 'health', [], 'word', 'Cancer drugs and diagnostics, still controlled by the founding families.'], ['ROG', 280, 800, 0.035, 0.5], true),
  astrazeneca: pub(['AstraZeneca', 'AstraZeneca', 'gb', 'Cambridge', 1999, 'health', [], 'word', 'Cancer and heart medicines.'], ['AZN', 72, 3100, 0.022, 0.6]),
  thermo: pub(['Thermo Fisher Scientific', 'Thermo Fisher', 'us', 'Waltham', 2006, 'health', [], 'word', 'The supplier to every lab in the world.'], ['TMO', 420, 380, 0.004, 0.9]),
  intuitive: pub(['Intuitive Surgical', 'Intuitive', 'us', 'Sunnyvale', 1995, 'health', [], 'word', 'The da Vinci surgical robots.'], ['ISRG', 520, 358, 0, 1.1]),
  hca: pub(['HCA Healthcare', 'HCA', 'us', 'Nashville', 1968, 'health', [], 'word', 'The biggest hospital chain in America, cofounded by the Frists.'], ['HCA', 380, 245, 0.008, 1], true),
  cvs: pub(['CVS Health', 'CVS', 'us', 'Woonsocket', 1963, 'health', [], 'word', 'Pharmacies, Aetna insurance and MinuteClinics.'], ['CVS', 65, 1270, 0.04, 0.7]),
  regeneron: pub(['Regeneron', 'Regeneron', 'us', 'Tarrytown', 1988, 'health', [], 'word', 'Biotech run by the scientists who founded it.'], ['REGN', 560, 108, 0.006, 0.8], true),
  moderna: pub(['Moderna', 'Moderna', 'us', 'Cambridge, Massachusetts', 2010, 'health', [], 'word', 'mRNA vaccines and a stock that swings hard.'], ['MRNA', 28, 386, 0, 1.6]),
  // Retail and consumer
  walmart: pub(['Walmart', 'Walmart', 'us', 'Bentonville', 1962, 'retail', [], 'word', 'The biggest retailer in the world, still controlled by the Waltons.'], ['WMT', 98, 8000, 0.009, 0.5], true),
  costco: pub(['Costco Wholesale', 'Costco', 'us', 'Issaquah', 1983, 'retail', [], 'word', 'Warehouse clubs and the $1.50 hot dog.'], ['COST', 980, 443, 0.005, 0.8]),
  homedepot: pub(['The Home Depot', 'Home Depot', 'us', 'Atlanta', 1978, 'retail', [], 'word', 'Lumber, tools and orange aprons.'], ['HD', 370, 995, 0.025, 1]),
  lowes: pub(["Lowe's", "Lowe's", 'us', 'Mooresville', 1921, 'retail', [], 'word', 'The other big home improvement chain.'], ['LOW', 230, 560, 0.02, 1]),
  target: pub(['Target', 'Target', 'us', 'Minneapolis', 1902, 'retail', [], 'word', 'Cheap chic and a red bullseye.'], ['TGT', 100, 455, 0.045, 1]),
  tjx: pub(['TJX Companies', 'TJX', 'us', 'Framingham', 1987, 'retail', [], 'word', 'T.J. Maxx, Marshalls and HomeGoods.'], ['TJX', 125, 1120, 0.013, 0.8]),
  kroger: pub(['Kroger', 'Kroger', 'us', 'Cincinnati', 1883, 'retail', [], 'word', 'The biggest supermarket chain in America.'], ['KR', 68, 660, 0.019, 0.5]),
  ebay: pub(['eBay', 'eBay', 'us', 'San Jose', 1995, 'retail', [], 'word', 'The online auction house.'], ['EBAY', 75, 470, 0.016, 1.2]),
  nike: pub(['Nike', 'Nike', 'us', 'Beaverton', 1964, 'retail', [], 'word', 'Just do it. The Knight family still holds the votes.'], ['NKE', 70, 1480, 0.023, 1.1], true),
  lululemon: pub(['Lululemon Athletica', 'Lululemon', 'ca', 'Vancouver', 1998, 'retail', [], 'word', 'Yoga pants that cost what jeans used to.'], ['LULU', 240, 120, 0, 1.3]),
  inditex: pub(['Inditex', 'Inditex', 'es', 'Arteixo', 1985, 'retail', [], 'word', 'Zara and its sisters, built by a founder from Galicia.'], ['ITX', 48, 3110, 0.035, 0.9], true),
  hermes: pub(['Hermès', 'Hermès', 'fr', 'Paris', 1837, 'luxury', [], 'word', 'Birkin bags and silk scarves, owned by the family for six generations.'], ['RMS', 2400, 105, 0.008, 0.9], true),
  loreal: pub(["L'Oréal", "L'Oréal", 'fr', 'Clichy', 1909, 'luxury', [], 'word', 'The biggest beauty company in the world, controlled by its founding family.'], ['OR', 400, 535, 0.018, 0.9], true),
  esteelauder: pub(
    ['Estée Lauder Companies', 'Estée Lauder', 'us', 'New York', 1946, 'luxury', [], 'word', 'Skincare and fragrance, still led by the Lauder family.'],
    ['EL', 85, 360, 0.03, 1.2],
    true,
  ),
  // Food and drink
  coke: pub(['The Coca-Cola Company', 'Coca-Cola', 'us', 'Atlanta', 1892, 'food', [], 'word', 'The most famous drink on earth.'], ['KO', 70, 4300, 0.029, 0.6]),
  pepsico: pub(['PepsiCo', 'PepsiCo', 'us', 'Purchase, New York', 1965, 'food', [], 'word', 'Pepsi, Doritos, Gatorade and Quaker.'], ['PEP', 140, 1370, 0.04, 0.6]),
  mcdonalds: pub(["McDonald's", "McDonald's", 'us', 'Chicago', 1955, 'food', [], 'word', 'Golden arches on every corner of the planet.'], ['MCD', 300, 715, 0.024, 0.7]),
  starbucks: pub(['Starbucks', 'Starbucks', 'us', 'Seattle', 1971, 'food', [], 'word', 'Coffee shops everywhere.'], ['SBUX', 90, 1140, 0.027, 1]),
  chipotle: pub(['Chipotle Mexican Grill', 'Chipotle', 'us', 'Newport Beach', 1993, 'food', [], 'word', 'Burritos with a line out the door.'], ['CMG', 50, 1340, 0, 1.1]),
  yum: pub(['Yum! Brands', 'Yum!', 'us', 'Louisville', 1997, 'food', [], 'word', 'KFC, Taco Bell and Pizza Hut.'], ['YUM', 145, 278, 0.019, 0.8]),
  nestle: pub(['Nestlé', 'Nestlé', 'ch', 'Vevey', 1866, 'food', [], 'word', 'The biggest food company in the world.'], ['NSRGY', 100, 2580, 0.035, 0.5]),
  mondelez: pub(['Mondelez International', 'Mondelez', 'us', 'Chicago', 2012, 'food', [], 'word', 'Oreos, Cadbury and Toblerone.'], ['MDLZ', 65, 1300, 0.029, 0.6]),
  krafth: pub(['Kraft Heinz', 'Kraft Heinz', 'us', 'Pittsburgh', 2015, 'food', [], 'word', 'Ketchup, mac and cheese, and a lot of brands in the pantry.'], ['KHC', 27, 1185, 0.059, 0.7]),
  tyson: pub(['Tyson Foods', 'Tyson', 'us', 'Springdale', 1935, 'food', [], 'word', 'Chicken, beef and pork, controlled by the Tyson family.'], ['TSN', 56, 356, 0.035, 0.8], true),
  abinbev: pub(['Anheuser-Busch InBev', 'AB InBev', 'be', 'Leuven', 2008, 'food', [], 'word', 'Budweiser, Stella and Corona: a quarter of the world’s beer.'], ['BUD', 65, 2010, 0.015, 0.9]),
  constellation: pub(
    ['Constellation Brands', 'Constellation', 'us', 'Victor, New York', 1945, 'food', [], 'word', 'Modelo and Corona in America, plus wine and spirits. The Sands family steers it.'],
    ['STZ', 170, 178, 0.024, 0.9],
    true,
  ),
  brownforman: pub(
    ['Brown-Forman', 'Brown-Forman', 'us', 'Louisville', 1870, 'food', [], 'word', "Jack Daniel's and Woodford Reserve, run by the Brown family for 150 years."],
    ['BF', 30, 473, 0.03, 0.8],
    true,
  ),
  pernod: pub(
    ['Pernod Ricard', 'Pernod Ricard', 'fr', 'Paris', 1975, 'food', [], 'word', 'Absolut, Jameson and Martell. The Ricard family still holds a big stake.'],
    ['RI', 95, 252, 0.05, 0.8],
    true,
  ),
  // Energy and utilities
  exxon: pub(['ExxonMobil', 'ExxonMobil', 'us', 'Spring, Texas', 1870, 'energy', [], 'word', "The biggest of America's oil majors."], ['XOM', 110, 4300, 0.035, 0.9]),
  chevron: pub(['Chevron', 'Chevron', 'us', 'Houston', 1879, 'energy', [], 'word', 'Oil, gas and a big dividend.'], ['CVX', 150, 1750, 0.045, 0.9]),
  conoco: pub(['ConocoPhillips', 'ConocoPhillips', 'us', 'Houston', 2002, 'energy', [], 'word', 'The biggest pure oil and gas producer in America.'], ['COP', 95, 1270, 0.032, 1]),
  shell: pub(['Shell', 'Shell', 'gb', 'London', 1907, 'energy', [], 'word', 'Oil, gas and a filling station on every highway.'], ['SHEL', 70, 3000, 0.04, 0.8]),
  bp: pub(['BP', 'BP', 'gb', 'London', 1909, 'energy', [], 'word', 'British oil, back to basics.'], ['BP', 32, 2650, 0.06, 0.9]),
  total: pub(['TotalEnergies', 'TotalEnergies', 'fr', 'Courbevoie', 1924, 'energy', [], 'word', 'The French oil major, growing in power too.'], ['TTE', 60, 2240, 0.055, 0.8]),
  aramco: pub(['Saudi Aramco', 'Aramco', 'sa', 'Dhahran', 1933, 'energy', [], 'word', 'The biggest oil company on earth, owned mostly by the Saudi state.'], ['2222', 6.5, 242000, 0.06, 0.6]),
  reliance: pub(
    ['Reliance Industries', 'Reliance', 'in', 'Mumbai', 1966, 'energy', [], 'word', 'Refineries, phones and shops, controlled by the Ambani family.'],
    ['RELIANCE', 17, 13500, 0.005, 1],
    true,
  ),
  slb: pub(['SLB', 'SLB', 'us', 'Houston', 1926, 'energy', [], 'word', 'The oil field services giant once called Schlumberger.'], ['SLB', 35, 1360, 0.033, 1.2]),
  enbridge: pub(['Enbridge', 'Enbridge', 'ca', 'Calgary', 1949, 'energy', [], 'word', 'The pipelines that move North America’s oil and gas.'], ['ENB', 45, 2180, 0.06, 0.7]),
  firstsolar: pub(['First Solar', 'First Solar', 'us', 'Tempe', 1999, 'energy', [], 'word', 'The biggest American solar panel maker.'], ['FSLR', 170, 107, 0, 1.6]),
  nextera: pub(['NextEra Energy', 'NextEra', 'us', 'Juno Beach', 1925, 'utilities', [], 'word', 'Florida Power & Light and the most wind and solar in the world.'], ['NEE', 72, 2060, 0.03, 0.6]),
  duke: pub(['Duke Energy', 'Duke Energy', 'us', 'Charlotte', 1904, 'utilities', [], 'word', 'Power for the Carolinas, Florida and the Midwest.'], ['DUK', 118, 777, 0.035, 0.4]),
  southern: pub(['Southern Company', 'Southern Co.', 'us', 'Atlanta', 1945, 'utilities', [], 'word', 'Lights across the Southeast, and a steady dividend.'], ['SO', 90, 1100, 0.032, 0.4]),
  // Industrial, materials and defense
  caterpillar: pub(['Caterpillar', 'Caterpillar', 'us', 'Irving, Texas', 1925, 'industrial', [], 'word', 'Yellow bulldozers on every building site.'], ['CAT', 380, 470, 0.015, 1.1]),
  deere: pub(['Deere & Company', 'John Deere', 'us', 'Moline', 1837, 'industrial', [], 'word', 'Green tractors since 1837.'], ['DE', 500, 270, 0.013, 0.9]),
  honeywell: pub(['Honeywell', 'Honeywell', 'us', 'Charlotte', 1906, 'industrial', [], 'word', 'Thermostats, jet engines parts and factory software.'], ['HON', 225, 640, 0.02, 1]),
  threem: pub(['3M', '3M', 'us', 'Saint Paul', 1902, 'industrial', [], 'word', 'Post-it notes, tape and thousands of other things.'], ['MMM', 150, 535, 0.019, 1]),
  siemens: pub(['Siemens', 'Siemens', 'de', 'Munich', 1847, 'industrial', [], 'word', 'Trains, factory automation and medical scanners.'], ['SIE', 230, 790, 0.024, 1.1]),
  linde: pub(['Linde', 'Linde', 'gb', 'Woking', 1879, 'industrial', [], 'word', 'The biggest industrial gas company in the world.'], ['LIN', 460, 470, 0.013, 0.8]),
  nucor: pub(['Nucor', 'Nucor', 'us', 'Charlotte', 1940, 'industrial', [], 'word', 'The biggest steelmaker in America.'], ['NUE', 130, 230, 0.017, 1.3]),
  bhp: pub(['BHP Group', 'BHP', 'au', 'Melbourne', 1885, 'industrial', [], 'word', 'The biggest mining company in the world.'], ['BHP', 50, 2540, 0.05, 1.1]),
  riotinto: pub(['Rio Tinto', 'Rio Tinto', 'gb', 'London', 1873, 'industrial', [], 'word', 'Iron ore, copper and aluminum.'], ['RIO', 60, 1620, 0.065, 1]),
  vale: pub(['Vale', 'Vale', 'br', 'Rio de Janeiro', 1942, 'industrial', [], 'word', 'Brazilian iron ore and nickel.'], ['VALE', 10, 4270, 0.07, 1.2]),
  wm: pub(['Waste Management', 'WM', 'us', 'Houston', 1968, 'industrial', [], 'word', 'The trash trucks of America.'], ['WM', 230, 402, 0.014, 0.6]),
  geaero: pub(['GE Aerospace', 'GE Aerospace', 'us', 'Cincinnati', 1892, 'aerospace', [], 'jet', 'The jet engines on most of the world’s airliners.'], ['GE', 240, 1060, 0.006, 1.2]),
  lockheed: pub(['Lockheed Martin', 'Lockheed Martin', 'us', 'Bethesda', 1995, 'aerospace', [], 'jet', 'F-35 fighters and missiles.'], ['LMT', 460, 234, 0.028, 0.5]),
  rtx: pub(['RTX', 'RTX', 'us', 'Arlington, Virginia', 2020, 'aerospace', [], 'jet', 'Pratt & Whitney engines and Raytheon missiles.'], ['RTX', 145, 1340, 0.018, 0.7]),
  northrop: pub(['Northrop Grumman', 'Northrop Grumman', 'us', 'Falls Church', 1994, 'aerospace', [], 'jet', 'Stealth bombers and space hardware.'], ['NOC', 500, 144, 0.017, 0.4]),
  // Transport
  unionpacific: pub(['Union Pacific', 'Union Pacific', 'us', 'Omaha', 1862, 'transport', [], 'word', 'The biggest railroad in the West.'], ['UNP', 230, 600, 0.023, 0.9]),
  ups: pub(['United Parcel Service', 'UPS', 'us', 'Atlanta', 1907, 'transport', [], 'word', 'Brown trucks and packages everywhere.'], ['UPS', 100, 850, 0.065, 0.9]),
  fedex: pub(['FedEx', 'FedEx', 'us', 'Memphis', 1971, 'transport', [], 'word', 'Overnight shipping, invented here.'], ['FDX', 230, 240, 0.024, 1.1]),
  delta: pub(['Delta Air Lines', 'Delta', 'us', 'Atlanta', 1925, 'transport', [], 'word', 'The most profitable airline in America.'], ['DAL', 50, 650, 0.012, 1.4]),
  united: pub(['United Airlines', 'United', 'us', 'Chicago', 1926, 'transport', [], 'word', 'Hubs from Newark to San Francisco.'], ['UAL', 80, 325, 0, 1.6]),
  southwest: pub(['Southwest Airlines', 'Southwest', 'us', 'Dallas', 1967, 'transport', [], 'word', 'Cheap flights and bags fly free, mostly.'], ['LUV', 33, 570, 0.022, 1.2]),
  uber: pub(['Uber Technologies', 'Uber', 'us', 'San Francisco', 2009, 'transport', [], 'word', 'Rides and food delivery in a tap.'], ['UBER', 90, 2090, 0, 1.4]),
  maersk: pub(
    ['A.P. Moller-Maersk', 'Maersk', 'dk', 'Copenhagen', 1904, 'transport', [], 'word', 'Container ships, controlled by the Mærsk McKinney Møller family.'],
    ['MAERSK', 1900, 15.7, 0.05, 1.2],
    true,
  ),
  // Media and entertainment
  disney: pub(['The Walt Disney Company', 'Disney', 'us', 'Burbank', 1923, 'media', [], 'word', 'Mickey, Marvel, Star Wars, ESPN and the parks.'], ['DIS', 115, 1800, 0.009, 1.1]),
  netflix: pub(['Netflix', 'Netflix', 'us', 'Los Gatos', 1997, 'media', [], 'word', 'The streaming service everyone else copied.'], ['NFLX', 1200, 425, 0, 1.3]),
  comcast: pub(
    ['Comcast', 'Comcast', 'us', 'Philadelphia', 1963, 'media', [], 'word', 'Cable, NBC, Universal and its theme parks. The Roberts family holds control.'],
    ['CMCSA', 35, 3740, 0.037, 1],
    true,
  ),
  wbd: pub(['Warner Bros. Discovery', 'Warner Bros.', 'us', 'New York', 2022, 'media', [], 'word', 'HBO, Warner Bros. studios and CNN.'], ['WBD', 12, 2450, 0, 1.5]),
  paramount: pub(['Paramount Skydance', 'Paramount', 'us', 'New York', 1912, 'media', [], 'word', 'Paramount Pictures, CBS and MTV, now run by the Ellisons.'], ['PSKY', 12, 1070, 0.02, 1.3], true),
  fox: pub(['Fox Corporation', 'Fox', 'us', 'New York', 2019, 'media', [], 'word', 'Fox News and Fox Sports, controlled by the Murdochs.'], ['FOXA', 55, 440, 0.01, 0.8], true),
  newscorp: pub(['News Corp', 'News Corp', 'us', 'New York', 2013, 'media', [], 'word', 'The Wall Street Journal, The Times and HarperCollins.'], ['NWSA', 29, 570, 0.007, 1], true),
  sony: pub(['Sony Group', 'Sony', 'jp', 'Tokyo', 1946, 'media', [], 'word', 'PlayStation, movies, music and camera sensors.'], ['SONY', 25, 6000, 0.005, 0.9]),
  nintendo: pub(['Nintendo', 'Nintendo', 'jp', 'Kyoto', 1889, 'media', [], 'word', 'Mario, Zelda and the Switch.'], ['NTDOY', 80, 1300, 0.02, 0.8]),
  ea: pub(['Electronic Arts', 'EA', 'us', 'Redwood City', 1982, 'media', [], 'word', 'Madden, FIFA and The Sims.'], ['EA', 170, 250, 0.004, 0.8]),
  spotify: pub(['Spotify', 'Spotify', 'se', 'Stockholm', 2006, 'media', [], 'word', 'The world’s music in your pocket, still founder-run.'], ['SPOT', 650, 205, 0, 1.4], true),
  umg: pub(['Universal Music Group', 'Universal Music', 'nl', 'Hilversum', 1934, 'media', [], 'word', 'The biggest record label in the world.'], ['UMG', 27, 1830, 0.02, 0.9]),
  livenation: pub(['Live Nation Entertainment', 'Live Nation', 'us', 'Beverly Hills', 2005, 'media', [], 'word', 'Concerts and Ticketmaster.'], ['LYV', 145, 233, 0, 1.3]),
  tko: pub(['TKO Group', 'TKO', 'us', 'New York', 2023, 'media', [], 'word', 'The UFC and WWE.'], ['TKO', 170, 196, 0.009, 1]),
  // Telecom
  att: pub(['AT&T', 'AT&T', 'us', 'Dallas', 1983, 'telecom', [], 'word', 'Phones, fiber and a very old name.'], ['T', 28, 7150, 0.04, 0.6]),
  verizon: pub(['Verizon', 'Verizon', 'us', 'New York', 1983, 'telecom', [], 'word', 'The biggest wireless network in America.'], ['VZ', 42, 4210, 0.065, 0.4]),
  tmobile: pub(['T-Mobile US', 'T-Mobile', 'us', 'Bellevue', 1994, 'telecom', [], 'word', 'The magenta upstart that caught the big two.'], ['TMUS', 240, 1130, 0.015, 0.6]),
  charter: pub(['Charter Communications', 'Charter', 'us', 'Stamford', 1993, 'telecom', [], 'word', 'Spectrum cable and internet.'], ['CHTR', 380, 140, 0, 1]),
  dtelekom: pub(['Deutsche Telekom', 'Deutsche Telekom', 'de', 'Bonn', 1995, 'telecom', [], 'word', 'Germany’s phone company and the owner of most of T-Mobile US.'], ['DTE', 35, 4990, 0.03, 0.6]),
  vodafone: pub(['Vodafone Group', 'Vodafone', 'gb', 'Newbury', 1991, 'telecom', [], 'word', 'Mobile networks across Europe and Africa.'], ['VOD', 10, 2500, 0.05, 0.7]),
  americamovil: pub(
    ['América Móvil', 'América Móvil', 'mx', 'Mexico City', 2000, 'telecom', [], 'word', 'Phones across Latin America, controlled by the Slim family.'],
    ['AMX', 18, 3060, 0.03, 0.8],
    true,
  ),
  // Real estate
  prologis: pub(['Prologis', 'Prologis', 'us', 'San Francisco', 1983, 'realty', [], 'word', 'The warehouses behind online shopping.'], ['PLD', 110, 925, 0.035, 1]),
  simon: pub(['Simon Property Group', 'Simon', 'us', 'Indianapolis', 1960, 'realty', [], 'word', 'The biggest mall owner in America.'], ['SPG', 165, 326, 0.05, 1.2], true),
  amtower: pub(['American Tower', 'American Tower', 'us', 'Boston', 1995, 'realty', [], 'word', 'Owns the cell towers the phone companies rent.'], ['AMT', 210, 468, 0.032, 0.8]),
  equinix: pub(['Equinix', 'Equinix', 'us', 'Redwood City', 1998, 'realty', [], 'word', 'The data centers where the internet meets.'], ['EQIX', 800, 98, 0.022, 0.8]),
  vornado: pub(['Vornado Realty Trust', 'Vornado', 'us', 'New York', 1982, 'realty', [], 'word', 'Manhattan office towers.'], ['VNO', 38, 190, 0.02, 1.4]),
  // Travel, hotels and casinos
  marriott: pub(
    ['Marriott International', 'Marriott', 'us', 'Bethesda', 1927, 'leisure', [], 'word', 'The biggest hotel company in the world, the Marriott family still in charge.'],
    ['MAR', 270, 275, 0.01, 1.2],
    true,
  ),
  hilton: pub(['Hilton Worldwide', 'Hilton', 'us', 'McLean', 1919, 'leisure', [], 'word', 'Hotels from Hampton Inn to the Waldorf Astoria.'], ['HLT', 260, 237, 0.002, 1.1]),
  booking: pub(['Booking Holdings', 'Booking', 'us', 'Norwalk', 1997, 'leisure', [], 'word', 'Booking.com, Priceline and Kayak.'], ['BKNG', 5500, 32.5, 0.007, 1.2]),
  airbnb: pub(['Airbnb', 'Airbnb', 'us', 'San Francisco', 2008, 'leisure', [], 'word', 'Stay in someone else’s home, founder-run.'], ['ABNB', 130, 610, 0, 1.4], true),
  sands: pub(
    ['Las Vegas Sands', 'Las Vegas Sands', 'us', 'Las Vegas', 1988, 'leisure', [], 'word', 'Mega-casinos in Macau and Singapore, controlled by the Adelson family.'],
    ['LVS', 50, 690, 0.02, 1.3],
    true,
  ),
  mgm: pub(['MGM Resorts', 'MGM', 'us', 'Las Vegas', 1986, 'leisure', [], 'word', 'Half the Las Vegas Strip.'], ['MGM', 35, 270, 0, 1.6]),
  wynn: pub(['Wynn Resorts', 'Wynn', 'us', 'Las Vegas', 2002, 'leisure', [], 'word', 'The fanciest casinos in Vegas and Macau.'], ['WYNN', 100, 104, 0.01, 1.6]),
  royalcaribbean: pub(['Royal Caribbean Group', 'Royal Caribbean', 'us', 'Miami', 1968, 'leisure', [], 'word', 'The biggest cruise ships ever built.'], ['RCL', 300, 272, 0.01, 1.8]),
  carnival: pub(['Carnival Corporation', 'Carnival', 'us', 'Miami', 1972, 'leisure', [], 'word', 'The biggest cruise company, built by the Arisons.'], ['CCL', 28, 1310, 0, 2], true),
  // Private equity and hedge funds
  apollo: firm(
    pub(
      ['Apollo Global Management', 'Apollo', 'us', 'New York', 1990, 'finance', [], 'word', 'Buyouts, private credit and an insurance arm, still steered by its cofounders.'],
      ['APO', 140, 570, 0.014, 1.6],
      true,
    ),
    'pe',
    900,
  ),
  carlyle: firm(
    pub(['The Carlyle Group', 'Carlyle', 'us', 'Washington', 1987, 'finance', [], 'word', 'Washington buyout firm famous for its well-connected partners.'], ['CG', 55, 360, 0.025, 1.5], true),
    'pe',
    450,
  ),
  tpg: firm(pub(['TPG', 'TPG', 'us', 'Fort Worth', 1992, 'finance', [], 'word', 'Texas buyouts and impact investing.'], ['TPG', 55, 370, 0.03, 1.5], true), 'pe', 250),
  ares: firm(pub(['Ares Management', 'Ares', 'us', 'Los Angeles', 1997, 'finance', [], 'word', 'The giant of private credit.'], ['ARES', 175, 320, 0.025, 1.4], true), 'pe', 550),
  bain: firm(priv(['Bain Capital', 'Bain Capital', 'us', 'Boston', 1984, 'finance', [], 'word', 'The Boston buyout firm spun out of the consultants.'], 'its partners', false), 'pe', 185),
  warburg: firm(priv(['Warburg Pincus', 'Warburg Pincus', 'us', 'New York', 1966, 'finance', [], 'word', 'Growth investing since before private equity had a name.'], 'its partners', false), 'pe', 85),
  thomabravo: firm(priv(['Thoma Bravo', 'Thoma Bravo', 'us', 'Chicago', 2008, 'finance', [], 'word', 'Buys software companies, and only software companies.'], 'its founding partners'), 'pe', 180),
  silverlake: firm(priv(['Silver Lake', 'Silver Lake', 'us', 'Menlo Park', 1999, 'finance', [], 'word', 'The tech buyout specialists.'], 'its founding partners'), 'pe', 100),
  hf: firm(priv(['Hellman & Friedman', 'Hellman & Friedman', 'us', 'San Francisco', 1984, 'finance', [], 'word', 'Few deals, very big ones.'], 'its partners', false), 'pe', 110),
  advent: firm(priv(['Advent International', 'Advent', 'us', 'Boston', 1984, 'finance', [], 'word', 'Global buyouts from Boston.'], 'its partners', false), 'pe', 95),
  bridgewater: firm(
    priv(
      ['Bridgewater Associates', 'Bridgewater', 'us', 'Westport', 1975, 'finance', [], 'word', 'The biggest hedge fund in the world, with a famous culture of radical honesty.'],
      'its founder and partners',
    ),
    'hedge',
    110,
  ),
  millennium: firm(priv(['Millennium Management', 'Millennium', 'us', 'New York', 1989, 'finance', [], 'word', 'Hundreds of trading teams under one founder.'], 'its founder'), 'hedge', 75),
  point72: firm(priv(['Point72', 'Point72', 'us', 'Stamford', 2014, 'finance', [], 'word', 'A family office turned hedge fund, run by its founder.'], 'its founder'), 'hedge', 40),
  deshaw: firm(priv(['D. E. Shaw', 'D. E. Shaw', 'us', 'New York', 1988, 'finance', [], 'word', 'Computer scientists who trade.'], 'its founder and partners'), 'hedge', 70),
  twosigma: firm(priv(['Two Sigma', 'Two Sigma', 'us', 'New York', 2001, 'finance', [], 'word', 'Data science applied to markets.'], 'its founders'), 'hedge', 60),
  renaissance: firm(
    priv(['Renaissance Technologies', 'Renaissance', 'us', 'East Setauket', 1978, 'finance', [], 'word', 'Mathematicians with the best track record in history.'], 'its founding family and employees'),
    'hedge',
    70,
  ),
  elliott: firm(priv(['Elliott Management', 'Elliott', 'us', 'West Palm Beach', 1977, 'finance', [], 'word', 'The activist that boards fear most.'], 'its founder'), 'hedge', 70),
  vanguard: firm(
    priv(['The Vanguard Group', 'Vanguard', 'us', 'Malvern', 1975, 'finance', [], 'word', 'Index funds, owned by the funds themselves and so by their investors.'], 'its own funds', false),
    'asset',
    10000,
  ),
  // The Big Four: partnerships owned by their partners
  deloitte: firm(
    priv(['Deloitte', 'Deloitte', 'gb', 'London', 1845, 'services', [], 'word', 'The biggest of the Big Four: audit, tax and consulting.'], 'its partners', false),
    'accounting',
    0,
    14000,
  ),
  pwc: firm(
    priv(['PricewaterhouseCoopers', 'PwC', 'gb', 'London', 1998, 'services', [], 'word', 'Audit, tax and the people who carry the Oscar envelopes.'], 'its partners', false),
    'accounting',
    0,
    12000,
  ),
  ey: firm(priv(['Ernst & Young', 'EY', 'gb', 'London', 1989, 'services', [], 'word', 'Audit, tax and consulting in 150 countries.'], 'its partners', false), 'accounting', 0, 13000),
  kpmg: firm(priv(['KPMG', 'KPMG', 'nl', 'Amstelveen', 1987, 'services', [], 'word', 'The smallest of the Big Four, still enormous.'], 'its partners', false), 'accounting', 0, 11000),
  // Big law: partnerships too
  kirkland: firm(
    priv(['Kirkland & Ellis', 'Kirkland', 'us', 'Chicago', 1909, 'services', [], 'word', 'The highest-grossing law firm in the world, lawyer to private equity.'], 'its partners', false),
    'law',
    0,
    1100,
  ),
  latham: firm(priv(['Latham & Watkins', 'Latham', 'us', 'Los Angeles', 1934, 'services', [], 'word', 'Deals and disputes in every big market.'], 'its partners', false), 'law', 0, 800),
  skadden: firm(
    priv(['Skadden, Arps, Slate, Meagher & Flom', 'Skadden', 'us', 'New York', 1948, 'services', [], 'word', 'The firm that made hostile takeovers its specialty.'], 'its partners', false),
    'law',
    0,
    400,
  ),
  wachtell: firm(
    priv(
      ['Wachtell, Lipton, Rosen & Katz', 'Wachtell', 'us', 'New York', 1965, 'services', [], 'word', 'Small, one office, and the best-paid partners anywhere. Invented the poison pill.'],
      'its partners',
      false,
    ),
    'law',
    0,
    85,
  ),
  sullcrom: firm(priv(['Sullivan & Cromwell', 'Sullivan & Cromwell', 'us', 'New York', 1879, 'services', [], 'word', 'Wall Street’s lawyers since the 1800s.'], 'its partners', false), 'law', 0, 180),
  cravath: firm(priv(['Cravath, Swaine & Moore', 'Cravath', 'us', 'New York', 1819, 'services', [], 'word', 'Sets the pay scale every other big firm follows.'], 'its partners', false), 'law', 0, 100),
  davispolk: firm(priv(['Davis Polk & Wardwell', 'Davis Polk', 'us', 'New York', 1849, 'services', [], 'word', 'Banks, IPOs and big-ticket finance.'], 'its partners', false), 'law', 0, 170),
  baker: firm(priv(['Baker McKenzie', 'Baker McKenzie', 'us', 'Chicago', 1949, 'services', [], 'word', 'Offices in more countries than almost any firm.'], 'its partners', false), 'law', 0, 1600),
  clifford: firm(priv(['Clifford Chance', 'Clifford Chance', 'gb', 'London', 1987, 'services', [], 'word', 'One of London’s Magic Circle.'], 'its partners', false), 'law', 0, 650),
  freshfields: firm(
    priv(['Freshfields', 'Freshfields', 'gb', 'London', 1743, 'services', [], 'word', 'The oldest of the Magic Circle, lawyers to the Bank of England since 1743.'], 'its partners', false),
    'law',
    0,
    600,
  ),
  // Big private companies
  spacex: priv(['SpaceX', 'SpaceX', 'us', 'Starbase, Texas', 2002, 'aerospace', [], 'jet', 'Reusable rockets and Starlink, run by its founder.'], 'its founder and investors'),
  openai: priv(['OpenAI', 'OpenAI', 'us', 'San Francisco', 2015, 'tech', [], 'word', 'ChatGPT, owned by a nonprofit and its investors.'], 'a nonprofit and investors', false),
  bytedance: priv(['ByteDance', 'ByteDance', 'cn', 'Beijing', 2012, 'tech', [], 'word', 'TikTok and Douyin.'], 'its founders and investors'),
  stripe: priv(['Stripe', 'Stripe', 'us', 'San Francisco', 2010, 'finance', [], 'word', 'Payments for the internet, run by two brothers.'], 'its founders'),
  cargill: priv(['Cargill', 'Cargill', 'us', 'Minnetonka', 1865, 'food', [], 'word', 'The biggest private company in America: grain, meat and salt.'], 'the Cargill and MacMillan families'),
  koch: priv(['Koch Inc.', 'Koch', 'us', 'Wichita', 1940, 'industrial', [], 'word', 'Refineries, paper towels and pipelines, owned by the Koch family.'], 'the Koch family'),
  mars: priv(['Mars, Incorporated', 'Mars', 'us', 'McLean', 1911, 'food', [], 'word', 'M&Ms, Snickers and pet food, owned by the Mars family.'], 'the Mars family'),
  fidelity: firm(priv(['Fidelity Investments', 'Fidelity', 'us', 'Boston', 1946, 'finance', [], 'word', 'Mutual funds and 401(k)s, run by the Johnson family.'], 'the Johnson family'), 'asset', 5900),
  citadel: firm(priv(['Citadel', 'Citadel', 'us', 'Miami', 1990, 'finance', [], 'word', 'One of the biggest hedge funds, run by its founder.'], 'its founder'), 'hedge', 65),
  bloomberg: priv(['Bloomberg L.P.', 'Bloomberg', 'us', 'New York', 1981, 'media', [], 'word', 'The terminal on every trader’s desk.'], 'its founder'),
  bechtel: priv(['Bechtel', 'Bechtel', 'us', 'Reston, Virginia', 1898, 'industrial', [], 'word', 'Builds dams, airports and power plants, five generations of Bechtels.'], 'the Bechtel family'),
  related: priv(['Related Companies', 'Related', 'us', 'New York', 1972, 'realty', [], 'word', 'Hudson Yards and luxury towers, run by its founder.'], 'its founder'),
  chickfila: priv(['Chick-fil-A', 'Chick-fil-A', 'us', 'Atlanta', 1946, 'food', [], 'word', 'Chicken sandwiches, closed on Sundays, owned by the Cathy family.'], 'the Cathy family'),
  enterprise: priv(['Enterprise Mobility', 'Enterprise', 'us', 'Clayton, Missouri', 1957, 'transport', [], 'word', 'The biggest rental car company, owned by the Taylor family.'], 'the Taylor family'),
  // Insurers
  progressive: pub(['Progressive', 'Progressive', 'us', 'Mayfield, Ohio', 1937, 'finance', [], 'word', 'Car insurance sold on price, and Flo.'], ['PGR', 250, 586, 0.004, 0.4]),
  chubb: pub(['Chubb', 'Chubb', 'ch', 'Zurich', 1985, 'finance', [], 'word', 'Insurance for big companies and rich families. Berkshire owns a stake.'], ['CB', 280, 400, 0.013, 0.6]),
  allstate: pub(['Allstate', 'Allstate', 'us', 'Northbrook, Illinois', 1931, 'finance', [], 'word', '"You\u2019re in good hands": home and auto insurance.'], ['ALL', 200, 265, 0.019, 0.5]),
  aig: pub(['American International Group', 'AIG', 'us', 'New York', 1919, 'finance', [], 'word', 'Commercial insurance, bailed out in 2008 and rebuilt since.'], ['AIG', 80, 590, 0.02, 1]),
  metlife: pub(['MetLife', 'MetLife', 'us', 'New York', 1868, 'finance', [], 'word', 'Life insurance and employee benefits.'], ['MET', 80, 680, 0.028, 1]),
  travelers: pub(['The Travelers Companies', 'Travelers', 'us', 'New York', 1864, 'finance', [], 'word', 'The red umbrella: business, home and auto insurance.'], ['TRV', 260, 225, 0.016, 0.6]),
  munichre: pub(['Munich Re', 'Munich Re', 'de', 'Munich', 1880, 'finance', [], 'word', 'The biggest reinsurer: it insures the insurers.'], ['MUV2', 550, 130, 0.03, 0.6]),
  allianz: pub(['Allianz', 'Allianz', 'de', 'Munich', 1890, 'finance', [], 'word', 'Europe\u2019s biggest insurer, and the owner of PIMCO.'], ['ALV', 380, 390, 0.045, 0.9]),
  statefarm: priv(
    ['State Farm', 'State Farm', 'us', 'Bloomington, Illinois', 1922, 'finance', [], 'word', 'The biggest home and auto insurer in America, owned by its policyholders.'],
    'its policyholders',
    false,
  ),
  // Game studios
  taketwo: pub(['Take-Two Interactive', 'Take-Two', 'us', 'New York', 1993, 'media', [], 'word', 'Grand Theft Auto, Red Dead and NBA 2K.'], ['TTWO', 230, 180, 0, 0.9]),
  ubisoft: pub(['Ubisoft', 'Ubisoft', 'fr', 'Saint-Mandé', 1986, 'media', [], 'word', 'Assassin\u2019s Creed and Far Cry, run by the Guillemot brothers.'], ['UBI', 13, 130, 0, 1.3], true),
  capcom: pub(['Capcom', 'Capcom', 'jp', 'Osaka', 1979, 'media', [], 'word', 'Resident Evil, Street Fighter and Monster Hunter.'], ['CCOEY', 25, 530, 0.01, 0.8]),
  valve: priv(['Valve', 'Valve', 'us', 'Bellevue', 1996, 'media', [], 'word', 'Steam, Half-Life and Counter-Strike, owned and run by Gabe Newell.'], 'Gabe Newell'),
  epicgames: priv(['Epic Games', 'Epic', 'us', 'Cary, North Carolina', 1991, 'media', [], 'word', 'Fortnite and the Unreal Engine, controlled by Tim Sweeney.'], 'Tim Sweeney'),
  // Logistics
  dhl: pub(['DHL Group', 'DHL', 'de', 'Bonn', 1969, 'transport', [], 'word', 'The biggest logistics company in the world, once the German post office.'], ['DHL', 45, 1150, 0.045, 0.9]),
  xpo: pub(['XPO', 'XPO', 'us', 'Greenwich', 1989, 'transport', [], 'word', 'Less-than-truckload freight, run lean.'], ['XPO', 130, 117, 0, 1.6]),
  jbhunt: pub(['J.B. Hunt Transport', 'J.B. Hunt', 'us', 'Lowell, Arkansas', 1961, 'transport', [], 'word', 'Trucks that ride the rails: intermodal freight.'], ['JBHT', 160, 100, 0.011, 1.1]),
  chrobinson: pub(['C.H. Robinson', 'C.H. Robinson', 'us', 'Eden Prairie', 1905, 'transport', [], 'word', 'The biggest freight broker: owns almost no trucks.'], ['CHRW', 100, 120, 0.025, 0.8]),
  olddominion: pub(
    ['Old Dominion Freight Line', 'Old Dominion', 'us', 'Thomasville, North Carolina', 1934, 'transport', [], 'word', 'The best-run trucking company in America, by most measures.'],
    ['ODFL', 170, 212, 0.006, 1.1],
  ),
  kuehne: pub(
    ['Kuehne+Nagel', 'Kuehne+Nagel', 'ch', 'Schindellegi', 1890, 'transport', [], 'word', 'Sea and air freight forwarding, controlled by Klaus-Michael Kühne.'],
    ['KNIN', 230, 120, 0.04, 0.8],
    true,
  ),
  // Oil and gas
  oxy: pub(['Occidental Petroleum', 'Occidental', 'us', 'Houston', 1920, 'energy', [], 'word', 'Permian oil, with Berkshire Hathaway as its biggest shareholder.'], ['OXY', 45, 990, 0.02, 1.4]),
  eog: pub(['EOG Resources', 'EOG', 'us', 'Houston', 1999, 'energy', [], 'word', 'Shale drilling done cheaper than almost anyone.'], ['EOG', 125, 550, 0.03, 1.1]),
  devon: pub(['Devon Energy', 'Devon', 'us', 'Oklahoma City', 1971, 'energy', [], 'word', 'Shale oil with a variable dividend.'], ['DVN', 35, 640, 0.03, 1.5]),
  diamondback: pub(['Diamondback Energy', 'Diamondback', 'us', 'Midland', 2007, 'energy', [], 'word', 'A pure Permian Basin driller.'], ['FANG', 150, 290, 0.025, 1.4]),
  halliburton: pub(['Halliburton', 'Halliburton', 'us', 'Houston', 1919, 'energy', [], 'word', 'Fracking crews and oilfield services.'], ['HAL', 25, 860, 0.027, 1.4]),
  bakerhughes: pub(['Baker Hughes', 'Baker Hughes', 'us', 'Houston', 1907, 'energy', [], 'word', 'Oilfield equipment and LNG turbines.'], ['BKR', 40, 990, 0.022, 1.2]),
  petrobras: pub(['Petrobras', 'Petrobras', 'br', 'Rio de Janeiro', 1953, 'energy', [], 'word', 'Brazil\u2019s state-controlled oil giant, drilling deep offshore.'], ['PBR', 13, 6450, 0.12, 1.2]),
  // Telecom
  ntt: pub(['Nippon Telegraph and Telephone', 'NTT', 'jp', 'Tokyo', 1985, 'telecom', [], 'word', 'Japan\u2019s phone company and the owner of NTT Docomo.'], ['NTTYY', 25, 3400, 0.035, 0.4]),
  telefonica: pub(['Telefónica', 'Telefónica', 'es', 'Madrid', 1924, 'telecom', [], 'word', 'Movistar and O2 across Spain, Germany and Latin America.'], ['TEF', 4.5, 5670, 0.07, 0.7]),
  lumen: pub(['Lumen Technologies', 'Lumen', 'us', 'Denver', 1968, 'telecom', [], 'word', 'Fiber networks for businesses, betting on AI data traffic.'], ['LUMN', 5, 1010, 0, 1.5]),
  byd: pub(['BYD', 'BYD', 'cn', 'Shenzhen', 1995, 'auto', [], 'word', 'Batteries and the best-selling electric cars in the world.'], ['BYDDY', 70, 1460, 0.01, 1.2]),
  // Brewers
  heineken: pub(
    ['Heineken', 'Heineken', 'nl', 'Amsterdam', 1864, 'food', [], 'word', 'The green bottle in 190 countries, still controlled by the Heineken family.'],
    ['HEINY', 45, 1150, 0.025, 0.6],
    true,
  ),
  molson: pub(['Molson Coors', 'Molson Coors', 'us', 'Chicago', 1873, 'food', [], 'word', 'Coors Light, Miller Lite and Blue Moon.'], ['TAP', 55, 200, 0.033, 0.7], true),
  bostonbeer: pub(['Boston Beer Company', 'Boston Beer', 'us', 'Boston', 1984, 'food', [], 'word', 'Samuel Adams and Twisted Tea, controlled by founder Jim Koch.'], ['SAM', 230, 12, 0, 0.9], true),
  carlsberg: pub(['Carlsberg', 'Carlsberg', 'dk', 'Copenhagen', 1847, 'food', [], 'word', 'Danish lager, controlled by a charitable foundation.'], ['CABGY', 25, 670, 0.03, 0.6]),
  asahi: pub(['Asahi Group', 'Asahi', 'jp', 'Tokyo', 1889, 'food', [], 'word', 'Asahi Super Dry, plus Peroni and Pilsner Urquell.'], ['ASBRF', 13, 1520, 0.02, 0.5]),
  sierranevada: priv(
    ['Sierra Nevada Brewing', 'Sierra Nevada', 'us', 'Chico, California', 1980, 'food', [], 'word', 'The pale ale that started American craft beer, still owned by the Grossman family.'],
    'the Grossman family',
  ),
  // Defense
  l3harris: pub(['L3Harris Technologies', 'L3Harris', 'us', 'Melbourne, Florida', 2019, 'aerospace', [], 'word', 'Radios, sensors, satellites and rocket motors.'], ['LHX', 230, 190, 0.02, 0.7]),
  bae: pub(['BAE Systems', 'BAE', 'gb', 'Farnborough', 1999, 'aerospace', [], 'word', 'Britain’s defense giant: warships, submarines, tanks and F-35 parts.'], ['BAESY', 90, 760, 0.022, 0.5]),
  huntington: pub(['Huntington Ingalls', 'HII', 'us', 'Newport News', 2011, 'aerospace', [], 'word', 'The only builder of America’s aircraft carriers.'], ['HII', 250, 39, 0.02, 0.6]),
  rheinmetall: pub(['Rheinmetall', 'Rheinmetall', 'de', 'Düsseldorf', 1889, 'aerospace', [], 'word', 'Tanks, artillery and Europe’s biggest ammunition maker.'], ['RNMBY', 300, 46, 0.008, 0.9]),
  anduril: priv(['Anduril Industries', 'Anduril', 'us', 'Costa Mesa', 2017, 'aerospace', [], 'word', 'Drones and autonomous weapons, founded by Palmer Luckey.'], 'Palmer Luckey and investors'),
  smithwesson: pub(['Smith & Wesson Brands', 'Smith & Wesson', 'us', 'Maryville, Tennessee', 1852, 'industrial', [], 'word', 'Handguns and rifles since 1852.'], ['SWBI', 10, 44, 0.05, 0.6]),
  ruger: pub(['Sturm, Ruger & Co.', 'Ruger', 'us', 'Southport, Connecticut', 1949, 'industrial', [], 'word', 'America’s biggest gun maker by units.'], ['RGR', 38, 17, 0.03, 0.5]),
}

export const COMPANY_IDS = Object.keys(COMPANIES)

/** Which company sells each make. */
export const MAKER: Record<string, string> = Object.fromEntries(Object.entries(COMPANIES).flatMap(([id, c]) => c.makes.map((m) => [m, id])))

const BY_TICKER: Record<string, string> = Object.fromEntries(COMPANY_IDS.filter((id) => COMPANIES[id].ticker).map((id) => [COMPANIES[id].ticker!, id]))
export const companyByTicker = (ticker: string): string | undefined => BY_TICKER[ticker]

export const REGION_NAMES: Record<Region, { male: string[]; female: string[]; last: string[] }> = {
  us: {
    male: ['James', 'Michael', 'Robert', 'David', 'Brian', 'Kevin', 'Marcus', 'Tyler', 'Grant', 'Doug', 'Wesley', 'Craig'],
    female: ['Jennifer', 'Karen', 'Lauren', 'Megan', 'Rachel', 'Tamara', 'Dana', 'Allison', 'Nicole', 'Whitney', 'Erin', 'Paige'],
    last: ['Whitaker', 'Hollis', 'Barrett', 'Caldwell', 'Monroe', 'Fletcher', 'Kendall', 'Prescott', 'Doyle', 'Harmon', 'Sutton', 'Rhodes', 'Vance', 'Keller'],
  },
  gb: {
    male: ['Oliver', 'Charles', 'Hugo', 'Rupert', 'Simon', 'Alistair', 'Nigel', 'Toby', 'Graham', 'Edward'],
    female: ['Charlotte', 'Harriet', 'Imogen', 'Fiona', 'Philippa', 'Victoria', 'Helen', 'Sophie', 'Clare', 'Rosalind'],
    last: ['Ashworth', 'Pemberton', 'Hargreaves', 'Whitmore', 'Fairfax', 'Cartwright', 'Lindsay', 'Thorne', 'Blackwood', 'Ellison', 'Crowley'],
  },
  it: {
    male: ['Marco', 'Alessandro', 'Luca', 'Matteo', 'Giovanni', 'Stefano', 'Federico', 'Paolo', 'Enrico', 'Lorenzo'],
    female: ['Giulia', 'Francesca', 'Chiara', 'Elena', 'Valentina', 'Alessia', 'Martina', 'Silvia', 'Beatrice', 'Lucia'],
    last: ['Bianchi', 'Romano', 'Colombo', 'Ferrara', 'Galli', 'Conti', 'Marchetti', 'Bellini', 'Moretti', 'Fontana', 'Rinaldi', 'Caruso'],
  },
  de: {
    male: ['Matthias', 'Stefan', 'Jürgen', 'Klaus', 'Tobias', 'Florian', 'Markus', 'Andreas', 'Dieter', 'Lukas'],
    female: ['Katrin', 'Sabine', 'Anja', 'Julia', 'Claudia', 'Petra', 'Miriam', 'Franziska', 'Heike', 'Lena'],
    last: ['Hoffmann', 'Bauer', 'Wagner', 'Keller', 'Schröder', 'Brandt', 'Lehmann', 'Krüger', 'Vogel', 'Hartmann', 'Engel', 'Seidel'],
  },
  fr: {
    male: ['Philippe', 'Antoine', 'Laurent', 'Julien', 'Olivier', 'Thierry', 'Mathieu', 'Benoît', 'Arnaud', 'Rémi'],
    female: ['Camille', 'Sophie', 'Isabelle', 'Claire', 'Amélie', 'Hélène', 'Céline', 'Margaux', 'Delphine', 'Élise'],
    last: ['Dubois', 'Lefèvre', 'Moreau', 'Girard', 'Fournier', 'Mercier', 'Blanchard', 'Rousseau', 'Lambert', 'Chevalier', 'Garnier'],
  },
  jp: {
    male: ['Hiroshi', 'Takeshi', 'Kenji', 'Satoshi', 'Yuki', 'Daisuke', 'Akira', 'Kazuo', 'Ryo', 'Shinji'],
    female: ['Yumiko', 'Keiko', 'Naoko', 'Aiko', 'Haruka', 'Emi', 'Sakura', 'Mariko', 'Rina', 'Yoko'],
    last: ['Tanaka', 'Suzuki', 'Takahashi', 'Watanabe', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Sato', 'Ito', 'Mori', 'Inoue', 'Kimura'],
  },
  kr: {
    male: ['Min-jun', 'Ji-hoon', 'Sung-ho', 'Dong-hyun', 'Jae-won', 'Hyun-woo'],
    female: ['Seo-yeon', 'Ji-woo', 'Hye-jin', 'Min-seo', 'Eun-ji', 'Soo-ah'],
    last: ['Kim', 'Lee', 'Park', 'Choi', 'Jung', 'Kang', 'Yoon', 'Han'],
  },
  se: {
    male: ['Erik', 'Lars', 'Johan', 'Anders', 'Magnus', 'Nils', 'Oskar'],
    female: ['Astrid', 'Ingrid', 'Karin', 'Elin', 'Sofia', 'Maja', 'Linnea'],
    last: ['Lindqvist', 'Berg', 'Holm', 'Sandberg', 'Ekström', 'Nyström', 'Lund'],
  },
  ch: {
    male: ['Reto', 'Urs', 'Beat', 'Thomas', 'Christophe', 'Daniel', 'Patrick', 'Marc'],
    female: ['Corinne', 'Nadine', 'Simone', 'Andrea', 'Manuela', 'Céline', 'Barbara'],
    last: ['Meier', 'Müller', 'Favre', 'Brunner', 'Steiner', 'Rochat', 'Baumann', 'Gerber', 'Perret'],
  },
  cn: {
    male: ['Wei', 'Jun', 'Hao', 'Lei', 'Ming', 'Tao', 'Jian'],
    female: ['Li', 'Mei', 'Xiu', 'Yan', 'Ling', 'Fang', 'Hui'],
    last: ['Wang', 'Zhang', 'Liu', 'Chen', 'Yang', 'Zhao', 'Huang', 'Zhou'],
  },
  br: {
    male: ['João', 'Rafael', 'Gustavo', 'Thiago', 'Rodrigo', 'Felipe'],
    female: ['Ana', 'Mariana', 'Camila', 'Beatriz', 'Fernanda', 'Larissa'],
    last: ['Souza', 'Oliveira', 'Costa', 'Almeida', 'Pereira', 'Ribeiro', 'Carvalho'],
  },
  ca: {
    male: ['Pierre', 'Mathieu', 'Ryan', 'Connor', 'Étienne', 'Scott'],
    female: ['Geneviève', 'Chantal', 'Melissa', 'Brooke', 'Isabelle', 'Kara'],
    last: ['Tremblay', 'Gagnon', 'Roy', 'Côté', 'MacDonald', 'Bouchard', 'Fraser'],
  },
  nl: {
    male: ['Jeroen', 'Pieter', 'Bas', 'Maarten', 'Willem', 'Sander'],
    female: ['Anouk', 'Femke', 'Marieke', 'Sanne', 'Lotte', 'Eva'],
    last: ['de Vries', 'Jansen', 'van Dijk', 'Bakker', 'Visser', 'Smit', 'Mulder'],
  },
  hr: {
    male: ['Ivan', 'Marko', 'Luka', 'Tomislav', 'Ante', 'Josip'],
    female: ['Ana', 'Petra', 'Ivana', 'Maja', 'Katarina', 'Lucija'],
    last: ['Horvat', 'Kovačević', 'Babić', 'Marić', 'Novak', 'Jurić'],
  },
  in: {
    male: ['Rajesh', 'Vikram', 'Arjun', 'Sanjay', 'Rohan', 'Anil'],
    female: ['Priya', 'Ananya', 'Kavita', 'Neha', 'Meera', 'Sunita'],
    last: ['Sharma', 'Mehta', 'Iyer', 'Kapoor', 'Reddy', 'Desai', 'Nair'],
  },
  dk: {
    male: ['Mads', 'Søren', 'Rasmus', 'Henrik', 'Jesper'],
    female: ['Mette', 'Camilla', 'Freja', 'Louise', 'Trine'],
    last: ['Nielsen', 'Jensen', 'Hansen', 'Pedersen', 'Kristensen', 'Larsen'],
  },
  za: {
    male: ['Pieter', 'Thabo', 'Johan', 'Sipho', 'Willem'],
    female: ['Naledi', 'Annelie', 'Lerato', 'Marike', 'Zanele'],
    last: ['van der Merwe', 'Botha', 'Nkosi', 'Dlamini', 'Pretorius', 'Mokoena'],
  },
  es: {
    male: ['Javier', 'Carlos', 'Pablo', 'Álvaro', 'Miguel', 'Sergio'],
    female: ['Lucía', 'Carmen', 'Marta', 'Elena', 'Paula', 'Inés'],
    last: ['García', 'Fernández', 'López', 'Martínez', 'Sánchez', 'Ortega', 'Navarro'],
  },
  tw: {
    male: ['Wei', 'Chen-Hao', 'Jun', 'Ming', 'Kuo'],
    female: ['Ya-Ting', 'Hsin', 'Mei-Ling', 'Shu-Fen', 'Yi-Chen'],
    last: ['Chen', 'Lin', 'Huang', 'Chang', 'Lee', 'Wu', 'Tsai'],
  },
  au: {
    male: ['Lachlan', 'Mitchell', 'Hamish', 'Brett', 'Callum', 'Jack'],
    female: ['Sienna', 'Kylie', 'Matilda', 'Georgia', 'Tess', 'Brooke'],
    last: ['Mitchell', 'Kelly', 'Murray', 'Walsh', 'Gibson', 'Ryan'],
  },
  be: {
    male: ['Luc', 'Pieter', 'Mathieu', 'Wouter', 'Olivier'],
    female: ['Sofie', 'Elise', 'Anouk', 'Marie', 'Lotte'],
    last: ['Peeters', 'Janssens', 'Dubois', 'Maes', 'Claes', 'Lambert'],
  },
  sa: {
    male: ['Khalid', 'Faisal', 'Abdullah', 'Saud', 'Nasser', 'Turki'],
    female: ['Noura', 'Reem', 'Lama', 'Sara', 'Hessa'],
    last: ['Al-Ghamdi', 'Al-Rashid', 'Al-Qahtani', 'Al-Harbi', 'Al-Otaibi', 'Al-Faisal'],
  },
  mx: {
    male: ['Alejandro', 'Diego', 'Fernando', 'Rodrigo', 'Arturo'],
    female: ['Valeria', 'Ximena', 'Daniela', 'Mariana', 'Regina'],
    last: ['Hernández', 'Ramírez', 'Torres', 'Morales', 'Garza', 'Villarreal'],
  },
}

/** Words makers like to put on new models. */
export const MODEL_WORDS: Record<NameStyle, { words: string[]; suffix: string[] }> = {
  italian: {
    words: ['Aurora', 'Vento', 'Fulmine', 'Tempesta', 'Sogno', 'Stella', 'Leggera', 'Corsa', 'Furia', 'Monza', 'Imola', 'Modena', 'Notte', 'Vittoria', 'Spettro', 'Alba'],
    suffix: ['', '', 'GT', 'Competizione', 'Stradale', 'Spider', 'Aperta', 'Speciale'],
  },
  number: { words: ['718', '820', '904', '963', '777', '730', '859', '905', '976', '881', '642', '918'], suffix: ['', 'S', 'GTS', 'RS', 'Turbo', 'Spyder', 'LT', 'Sport'] },
  letter: { words: ['X9', 'Z5', 'i9', 'Q8', 'R1', 'EV7', 'M7', 'S9', 'T1', 'E5', 'GT1', 'XR'], suffix: ['', 'Performance', 'Sport', 'Limited', 'Long Range', 'Track Edition'] },
  word: {
    words: ['Apex', 'Vanguard', 'Horizon', 'Solstice', 'Meridian', 'Equinox', 'Zenith', 'Aether', 'Atlas', 'Summit', 'Ranger', 'Tempest', 'Voyager', 'Halo', 'Sabre', 'Comet'],
    suffix: ['', '', 'GT', 'Sport', 'Limited', 'Edition', 'Platinum', 'Track'],
  },
  british: {
    words: ['Valiant', 'Sovereign', 'Regent', 'Monarch', 'Vanquish', 'Kestrel', 'Highgate', 'Windsor', 'Belgrave', 'Ascot', 'Mayfair'],
    suffix: ['', 'Volante', 'GT', 'Black Badge', 'Shadow', 'S'],
  },
  watch: {
    words: ['Celestia', 'Lumière', 'Meridian', 'Orbis', 'Nocturne', 'Aquila', 'Horizon', 'Polaris', 'Solaris', 'Equinoxe', 'Tidal', 'Grand Complication'],
    suffix: ['Chronograph', 'Perpetual Calendar', 'Tourbillon', 'GMT', 'Diver', 'Minute Repeater', 'Moonphase'],
  },
  jet: { words: ['G900', 'Global 9500', 'Praetor 800', 'Citation Apex', '10X LR', 'AW200', 'Phenom 400', 'Falcon 12X', 'M700', 'SF60'], suffix: ['', 'ER', 'Ultra', 'LR'] },
  yacht: {
    words: ['Aurora', 'Leviathan', 'Serenity', 'Poseidon', 'Calypso', 'Nautilus', 'Solace', 'Odyssey', 'Tranquility', 'Triton', 'Halcyon'],
    suffix: ['', 'Explorer', 'Flybridge', 'Sport', 'GT'],
  },
  bottle: { words: ['Rare Cask', 'Heritage', 'Founders Reserve', 'Single Cask', 'Anniversary', 'Prestige'], suffix: ['25 Year', '30 Year', '40 Year', '50 Year', 'Limited Release'] },
  jewel: { words: ['Étoile', 'Serpenti', 'Constellation', 'Aurora', 'Celeste', 'Infinity', 'Lumina', 'Bloom'], suffix: ['Necklace', 'Bracelet', 'High Jewelry Collar', 'Ring', 'Earrings', 'Tiara'] },
}

/** Rough value of private companies, in billions. */
export const PRIVATE_VALUE: Record<string, number> = {
  mclaren: 3,
  bugatti: 2.5,
  pagani: 1.5,
  koenigsegg: 2,
  hennessey: 0.3,
  gma: 0.5,
  shelby: 0.3,
  delorean: 0.05,
  azimut: 1.5,
  feadship: 1.5,
  lurssen: 2,
  oceanco: 0.8,
  sunseeker: 0.5,
  princess: 0.5,
  swan: 0.3,
  pilatus: 3,
  cirrus: 2,
  robinson: 0.6,
  piper: 0.4,
  daher: 1.5,
  rolex: 50,
  patek: 15,
  ap: 10,
  rm: 8,
  breitling: 5,
  journe: 1,
  jacob: 0.5,
  graff: 5,
  chopard: 3,
  messika: 0.7,
  yurman: 1.5,
  mikimoto: 1,
  edrington: 12,
  suntory: 40,
  sazerac: 10,
  bain: 20,
  warburg: 15,
  thomabravo: 25,
  silverlake: 15,
  hf: 12,
  advent: 10,
  bridgewater: 20,
  millennium: 30,
  point72: 25,
  deshaw: 25,
  twosigma: 15,
  renaissance: 40,
  elliott: 15,
  vanguard: 100,
  deloitte: 70,
  pwc: 56,
  ey: 51,
  kpmg: 38,
  kirkland: 8.8,
  latham: 6.5,
  skadden: 3.9,
  wachtell: 1.4,
  sullcrom: 2.5,
  cravath: 1.6,
  davispolk: 2.5,
  baker: 3.7,
  clifford: 3,
  freshfields: 3,
  spacex: 400,
  openai: 300,
  bytedance: 330,
  stripe: 90,
  cargill: 160,
  statefarm: 140,
  sierranevada: 1.5,
  anduril: 30.5,
  valve: 20,
  epicgames: 22.5,
  koch: 125,
  mars: 110,
  fidelity: 60,
  citadel: 70,
  bloomberg: 70,
  bechtel: 25,
  related: 15,
  chickfila: 40,
  enterprise: 35,
}

/** Surnames for the families that found and own companies, kept apart from the hired executives' names so a dynasty is easy to spot. */
export const FAMILY_NAMES: Record<Region, string[]> = {
  us: [
    'Ashby', 'Beaumont', 'Bradford', 'Carrington', 'Chandler', 'Colfax', 'Dalton', 'Danforth', 'Eastwood', 'Ellsworth', 'Fairbanks', 'Garrison', 'Goodwin',
    'Halstead', 'Hawthorne', 'Holloway', 'Huntington', 'Kingsley', 'Langford', 'Lockwood', 'Mercer', 'Merriweather', 'Northcott', 'Oakley', 'Pierce', 'Radcliffe',
    'Remington', 'Sinclair', 'Stanton', 'Sterling', 'Thornton', 'Van Dyke', 'Wainwright', 'Wexford', 'Whitfield', 'Winslow', 'Wolcott', 'Abernathy', 'Blackburn',
    'Calloway', 'Crawford', 'Delancey', 'Everett', 'Granger', 'Harrington', 'Kessler', 'Lancaster', 'Montgomery', 'Pembrook', 'Rutherford', 'Sheffield', 'Talbot',
    'Underwood', 'Westbrook', 'Ainsley', 'Boone', 'Cabot', 'Driscoll', 'Emerson', 'Forsythe', 'Gallagher', 'Hale', 'Irving', 'Lowell', 'Maddox', 'Nash',
    'Ogden', 'Prentice', 'Quincy', 'Rockwell', 'Slade', 'Tate', 'Vandermeer', 'Wyatt',
    'Alcott', 'Bancroft', 'Barlow', 'Bingham', 'Blaine', 'Brewster', 'Buckley', 'Burnham', 'Carver', 'Chadwick', 'Cleary', 'Coburn', 'Conley', 'Corbett',
    'Cortland', 'Dawson', 'Delaney', 'Denton', 'Easton', 'Eldridge', 'Fairchild', 'Farrow', 'Fitzgerald', 'Gilmore', 'Gresham', 'Hadley', 'Hammond',
    'Harlan', 'Hastings', 'Hayward', 'Holcomb', 'Hollister', 'Holt', 'Kimball', 'Kirkland', 'Larkin', 'Lathrop', 'Lyman', 'Mallory', 'Marlowe', 'McAllister',
    'Morrow', 'Newcomb', 'Norwood', 'Osgood', 'Paxton', 'Peabody', 'Pendleton', 'Pratt', 'Ramsey', 'Redfield', 'Ridley', 'Ritter', 'Rowland', 'Sackett',
    'Sargent', 'Sawyer', 'Saxon', 'Sherwood', 'Stoddard', 'Strickland', 'Thayer', 'Tolliver', 'Townsend', 'Truman', 'Tremont', 'Vaughn', 'Wadsworth',
    'Walcott', 'Warrington', 'Waverly', 'Webster', 'Wells', 'Wendell', 'Whitcomb', 'Whitley', 'Wilder', 'Winthrop', 'Woodward', 'Yardley', 'York', 'Ashford',
    'Belmont', 'Briggs', 'Calder', 'Dorsey', 'Fenton', 'Gatlin', 'Hendrick', 'Jameson', 'Kirby', 'Langley', 'Mayhew', 'Nolan',
  ],
  gb: ['Ravensworth', 'Fenwick', 'Aldridge', 'Montague', 'Beresford', 'Calthorpe', 'Kingswood', 'Pendleton', 'Stratton', 'Wetherby', 'Holbrook', 'Ainsworth'],
  it: ['Ferraresi', 'Morandi', 'Sforzini', 'Benedetti', 'Lombardi', 'Castellani', 'Orsini', 'Zanetti', 'Valsecchi', 'Pellegrini', 'Montanari', 'Gualtieri'],
  de: ['von Albrecht', 'Reimann', 'Stollberg', 'Hohenfeld', 'Kühnert', 'Ebersberg', 'Lindemann', 'Falkenrath', 'Wendlinger', 'Brückner'],
  fr: ['Dassier', 'Hermand', 'Michelot', 'de Valmont', 'Castagnet', 'Rochefort', 'Delorme', 'Lafargue', 'Beaulieu', 'Montclair', 'Duvernay', 'Saint-Clair', 'Marchand', 'Villeneuve', 'Fontenay', 'Chastain'],
  jp: ['Matsuda', 'Yanase', 'Sakurai', 'Kashiwagi', 'Takahara', 'Iwamura', 'Fukuhara', 'Kikkawa', 'Hirose', 'Ozaki', 'Kanemoto', 'Shibata'],
  kr: ['Koo', 'Shin', 'Huh', 'Bang', 'Ryu', 'Seo', 'Yoon', 'Hwang'],
  se: ['Wallenberg-Lind', 'Ekberg', 'Lindqvist', 'Söderström', 'Hallgren', 'Norberg'],
  ch: ['Landolt', 'Oeri-Vogel', 'Brunnhofer', 'Zellweger', 'Sprüngli-Haas', 'Imhof', 'Steinmann', 'Vonrufs', 'Gerber-Kunz', 'Ammann', 'Bühler', 'Frischknecht'],
  cn: ['Zhao', 'Sun', 'Gao', 'Tang', 'Xu', 'Feng', 'Pan', 'Ye'],
  br: ['Moreira', 'Vasconcelos', 'Albuquerque', 'Teixeira', 'Bragança', 'Cavalcanti'],
  ca: ['Thibodeau', 'MacAllister', 'Beaulac', 'Lachance', 'Fraserton', 'Gauthier'],
  nl: ['van den Berg', 'de Witt', 'van Houten', 'Verbeek', 'Hoogland', 'van Rijn', 'Brinkman'],
  hr: ['Kovačević', 'Pavić', 'Horvat', 'Babić'],
  in: ['Kapadia', 'Mehra', 'Khanna', 'Sabharwal', 'Oberoi', 'Malhotra', 'Bhandari', 'Chopra'],
  dk: ['Holch', 'Fiil', 'Lindholm', 'Kjærgaard'],
  za: ['van der Merwe', 'Botha', 'Mokoena', 'Pretorius'],
  es: ['Castellanos', 'Urquijo', 'Montalbán', 'Iturralde', 'Echeverría'],
  tw: ['Kuo', 'Hsu', 'Chang', 'Lin', 'Wu', 'Tseng'],
  au: ['Hawkesbury', 'Montrose', 'Kingsford', 'Ashcroft', 'Bellamy'],
  be: ['de Meulenaere', 'Vandamme', 'Peeters', 'Claessens'],
  sa: ['Al Harbi', 'Al Qahtani', 'Al Otaibi', 'Al Zahrani'],
  mx: ['Larrañaga', 'Villaseñor', 'Arriaga', 'Echeverri', 'Montemayor'],
}

// Made-up listed companies that fill out the market next to the real ones. They're run by the same kind of
// made-up founders, families and hired executives, and compete in their industries like everyone else.
type Fake = [ticker: string, name: string, short: string, sector: Sector, price: number, shares: number, dividend: number, beta: number, region: Region, hq: string, founded: number, family: boolean, blurb: string]
const FAKES: Fake[] = [
  ['NOVA', 'Nova Systems', 'Nova', 'tech', 180, 50, 0, 1.5, 'us', 'San Jose', 1984, true, 'Chips and enterprise software. Its founder still chairs the board.'],
  ['PIXL', 'Pixelworks Games', 'Pixelworks', 'tech', 45, 20, 0, 1.8, 'us', 'Seattle', 1996, false, 'Video game publisher behind a few huge online franchises.'],
  ['CRWN', 'Crown Grocers', 'Crown', 'food', 60, 40, 0.03, 0.6, 'us', 'Cincinnati', 1921, true, 'Supermarket chain in 30 states, still controlled by the founding family.'],
  ['BRGR', 'Big Burger Co.', 'Big Burger', 'food', 95, 30, 0.025, 0.8, 'us', 'Dallas', 1958, false, 'Fast-food burgers in 40 countries, mostly franchised.'],
  ['MRKT', 'MegaMart', 'MegaMart', 'retail', 140, 60, 0.02, 0.9, 'us', 'Little Rock', 1965, true, 'Discount superstores and warehouse clubs.'],
  ['VOLT', 'Voltline Energy', 'Voltline', 'energy', 70, 30, 0.04, 1.1, 'us', 'Houston', 1937, false, 'Power plants, pipelines and a growing wind business.'],
  ['SUNR', 'Sunrise Solar', 'Sunrise', 'energy', 25, 16, 0, 1.9, 'us', 'Phoenix', 2006, false, 'Solar panels and rooftop leasing. Volatile, and loved by growth funds.'],
  ['FIRM', 'Firmstone Bank', 'Firmstone', 'finance', 55, 40, 0.035, 1.2, 'us', 'Charlotte', 1874, false, 'Regional bank turned national lender.'],
  ['HELX', 'Helix Pharma', 'Helix', 'health', 120, 25, 0.015, 1, 'ch', 'Basel', 1931, true, 'Drugmaker with a big oncology pipeline. The founding family still holds the voting shares.'],
  ['CARE', 'CarePoint Health', 'CarePoint', 'health', 80, 15, 0.02, 0.7, 'us', 'Nashville', 1979, false, 'Hospitals and urgent-care clinics.'],
  ['IRON', 'Ironbridge Industrial', 'Ironbridge', 'industrial', 65, 20, 0.025, 1.1, 'us', 'Pittsburgh', 1902, false, 'Steel, heavy equipment and bridges.'],
  ['REEL', 'Silver Reel Pictures', 'Silver Reel', 'media', 38, 18, 0.01, 1.3, 'us', 'Los Angeles', 1927, false, 'Old Hollywood studio with a big film library.'],
  ['SKYW', 'Skyward Airlines', 'Skyward', 'transport', 42, 30, 0.01, 1.4, 'us', 'Denver', 1971, false, 'Low-cost airline with a big western network.'],
  ['MRDN', 'Meridian Freight', 'Meridian', 'transport', 88, 12, 0.02, 1, 'us', 'Memphis', 1952, true, 'Trucking and warehouses, run by the third generation of the family.'],
  ['KYST', 'Keystone Power & Light', 'Keystone', 'utilities', 54, 35, 0.045, 0.5, 'us', 'Philadelphia', 1908, false, 'Electric and gas utility for eight million homes.'],
  ['BCNT', 'Beacon Towers', 'Beacon', 'realty', 72, 20, 0.04, 0.8, 'us', 'Chicago', 1988, true, 'Office towers and apartment blocks in big American cities.'],
  ['SGNL', 'Signalpoint Wireless', 'Signalpoint', 'telecom', 33, 45, 0.05, 0.7, 'us', 'Kansas City', 1983, false, 'Fourth-biggest wireless carrier, fighting the big three on price.'],
  ['ORBT', 'Orbital Dynamics', 'Orbital', 'aerospace', 150, 10, 0, 1.6, 'us', 'Huntsville', 2004, true, 'Rockets, satellites and launch contracts. The founder runs it.'],
  ['RDGE', 'Ridgeline Motors', 'Ridgeline', 'auto', 36, 25, 0.02, 1.3, 'us', 'Detroit', 1919, true, 'Pickups and SUVs from an old Detroit family.'],
  ['VLMT', 'Maison Valmont', 'Valmont', 'luxury', 410, 8, 0.015, 1, 'fr', 'Paris', 1854, true, 'Leather goods, scarves and perfume. Six generations of one family.'],
  ['CORL', 'Coral Bay Resorts', 'Coral Bay', 'leisure', 64, 14, 0.02, 1.2, 'us', 'Miami', 1968, false, 'Beach resorts and cruise ports across the Caribbean.'],
  ['LDGR', 'Ledgerline Payments', 'Ledgerline', 'finance', 96, 22, 0, 1.4, 'us', 'San Francisco', 2009, false, 'Card processing and small-business payments.'],
  ['SHLD', 'Shieldmark Insurance', 'Shieldmark', 'finance', 58, 30, 0.03, 0.8, 'us', 'Hartford', 1890, false, 'Home, auto and commercial insurance.'],
  ['ATLM', 'Atlas Minerals', 'Atlas', 'industrial', 48, 28, 0.04, 1.3, 'au', 'Perth', 1961, true, 'Iron ore, copper and lithium mines.'],
  ['GNMR', 'Genomira', 'Genomira', 'health', 70, 9, 0, 1.7, 'us', 'Boston', 2012, false, 'Gene-editing biotech with two approved therapies.'],
  ['CRRS', 'Cirrus Cloud', 'Cirrus', 'tech', 130, 15, 0, 1.5, 'us', 'Austin', 2010, true, 'Cloud hosting and data centers. Founder-led.'],
  ['HRTL', 'Heartland Agri', 'Heartland', 'food', 44, 18, 0.03, 0.8, 'us', 'Omaha', 1936, true, 'Grain, meat processing and farm supplies.'],
  ['STHS', 'Streamhouse Media', 'Streamhouse', 'media', 52, 24, 0, 1.5, 'us', 'New York', 2007, false, 'Streaming service and cable channels.'],
  ['SNTL', 'Sentinel Defense', 'Sentinel', 'aerospace', 210, 9, 0.02, 0.8, 'us', 'Arlington', 1949, false, 'Missiles, drones and military electronics.'],
  ['PRMR', 'Permian Ridge Oil', 'Permian Ridge', 'energy', 61, 20, 0.035, 1.3, 'us', 'Midland', 1978, true, 'Shale oil and gas, still run by its wildcatter founder’s family.'],
]

export const FICTIONAL: Record<string, CompanyDef> = Object.fromEntries(
  FAKES.map(([ticker, name, short, sector, price, shares, dividend, beta, region, hq, founded, family, blurb]) => [
    ticker,
    { name, short, sector, region, hq, founded, family, blurb, makes: [], style: 'word' as NameStyle, ticker, price, shares, dividend, beta, fictional: true },
  ]),
)

// Real places. Prices and wages are rough multipliers against a typical US city (1.0);
// tax rates are simplified effective rates for a well-paid resident.

export type CitySize = 'town' | 'city' | 'metro'

export interface CityDef {
  name: string
  size: CitySize
  /** Home prices against a typical US city. */
  price: number
  /** Pay against a typical US city. */
  wage: number
  coast?: boolean
  mountain?: boolean
}

export interface StateDef {
  name: string
  abbr: string
  /** State income tax, also charged on capital gains. */
  tax: number
  cities: CityDef[]
}

export interface CountryDef {
  name: string
  /** Income tax for a resident, all levels together. The US uses the federal rate plus the state's. */
  tax: number
  capitalGains: number
  /** Estate or inheritance tax on large fortunes. */
  estate: number
  /** Everyday costs against the US. */
  cost: number
  /** Residency for the wealthy: the net worth you need, and the fee or investment it takes. 0 means it's not offered. */
  visa: { worth: number; fee: number }
  /** Skilled workers with a degree can get a work visa. */
  workVisa: boolean
  /** Years of residence before you can become a citizen. null means it's practically impossible. */
  citizenship: number | null
  /** A flat yearly tax the very rich can choose instead of income tax (Italy, Greece, Switzerland). */
  flatTax?: number
  cities: CityDef[]
  states?: StateDef[]
}

type Flags = { coast?: boolean; mountain?: boolean }
const c = (name: string, size: CitySize, price: number, wage: number, f: Flags = {}): CityDef => ({ name, size, price, wage, ...f })
const C = { coast: true }
const M = { mountain: true }
const CM = { coast: true, mountain: true }

export const US_STATES: StateDef[] = [
  { name: 'Alabama', abbr: 'AL', tax: 0.05, cities: [c('Birmingham', 'city', 0.6, 0.9), c('Huntsville', 'city', 0.75, 1.0), c('Mobile', 'city', 0.55, 0.85, C), c('Gulf Shores', 'town', 0.9, 0.75, C)] },
  { name: 'Alaska', abbr: 'AK', tax: 0, cities: [c('Anchorage', 'city', 0.9, 1.1, CM), c('Juneau', 'town', 1.0, 1.05, CM), c('Fairbanks', 'town', 0.65, 1.0)] },
  { name: 'Arizona', abbr: 'AZ', tax: 0.025, cities: [c('Phoenix', 'metro', 1.05, 1.0), c('Scottsdale', 'city', 1.8, 1.1), c('Tucson', 'city', 0.8, 0.9, M), c('Sedona', 'town', 1.8, 0.8, M)] },
  { name: 'Arkansas', abbr: 'AR', tax: 0.044, cities: [c('Little Rock', 'city', 0.55, 0.85), c('Fayetteville', 'city', 0.75, 0.9, M), c('Hot Springs', 'town', 0.5, 0.75, M)] },
  {
    name: 'California',
    abbr: 'CA',
    tax: 0.093,
    cities: [
      c('Los Angeles', 'metro', 2.4, 1.3, C),
      c('San Francisco', 'metro', 3.0, 1.6, C),
      c('San Diego', 'metro', 2.2, 1.25, C),
      c('San Jose', 'metro', 3.2, 1.65),
      c('Sacramento', 'city', 1.3, 1.1),
      c('Malibu', 'town', 6.0, 1.2, C),
      c('Lake Tahoe', 'town', 2.0, 0.95, M),
      c('Fresno', 'city', 0.95, 0.9),
    ],
  },
  { name: 'Colorado', abbr: 'CO', tax: 0.044, cities: [c('Denver', 'metro', 1.5, 1.15, M), c('Boulder', 'city', 2.2, 1.2, M), c('Colorado Springs', 'city', 1.15, 1.0, M), c('Aspen', 'town', 9.0, 1.0, M)] },
  { name: 'Connecticut', abbr: 'CT', tax: 0.065, cities: [c('Hartford', 'city', 0.8, 1.1), c('Stamford', 'city', 1.7, 1.35, C), c('Greenwich', 'town', 4.5, 1.5, C), c('New Haven', 'city', 0.9, 1.05, C)] },
  { name: 'Delaware', abbr: 'DE', tax: 0.066, cities: [c('Wilmington', 'city', 0.85, 1.05), c('Dover', 'town', 0.7, 0.9), c('Rehoboth Beach', 'town', 1.6, 0.8, C)] },
  { name: 'District of Columbia', abbr: 'DC', tax: 0.085, cities: [c('Washington', 'metro', 1.75, 1.4)] },
  {
    name: 'Florida',
    abbr: 'FL',
    tax: 0,
    cities: [c('Miami', 'metro', 1.7, 1.05, C), c('Orlando', 'metro', 1.05, 0.95), c('Tampa', 'metro', 1.1, 0.95, C), c('Jacksonville', 'metro', 0.9, 0.95, C), c('Palm Beach', 'town', 5.5, 1.1, C), c('Key West', 'town', 2.8, 0.85, C)],
  },
  { name: 'Georgia', abbr: 'GA', tax: 0.054, cities: [c('Atlanta', 'metro', 1.1, 1.1), c('Savannah', 'city', 0.95, 0.85, C), c('Athens', 'town', 0.8, 0.85)] },
  { name: 'Hawaii', abbr: 'HI', tax: 0.0825, cities: [c('Honolulu', 'metro', 2.3, 1.1, CM), c('Maui', 'town', 2.8, 0.95, CM), c('Hilo', 'town', 1.1, 0.85, CM)] },
  { name: 'Idaho', abbr: 'ID', tax: 0.058, cities: [c('Boise', 'city', 1.15, 0.95, M), c('Coeur d’Alene', 'town', 1.3, 0.85, M), c('Sun Valley', 'town', 3.5, 0.85, M)] },
  { name: 'Illinois', abbr: 'IL', tax: 0.0495, cities: [c('Chicago', 'metro', 0.95, 1.2), c('Naperville', 'city', 1.2, 1.2), c('Springfield', 'city', 0.45, 0.9), c('Galena', 'town', 0.6, 0.75)] },
  { name: 'Indiana', abbr: 'IN', tax: 0.0305, cities: [c('Indianapolis', 'metro', 0.7, 1.0), c('Bloomington', 'town', 0.75, 0.85), c('Fort Wayne', 'city', 0.6, 0.9)] },
  { name: 'Iowa', abbr: 'IA', tax: 0.038, cities: [c('Des Moines', 'city', 0.65, 1.0), c('Iowa City', 'town', 0.75, 0.9), c('Cedar Rapids', 'city', 0.55, 0.9)] },
  { name: 'Kansas', abbr: 'KS', tax: 0.056, cities: [c('Wichita', 'city', 0.55, 0.9), c('Overland Park', 'city', 0.95, 1.1), c('Lawrence', 'town', 0.75, 0.85)] },
  { name: 'Kentucky', abbr: 'KY', tax: 0.04, cities: [c('Louisville', 'metro', 0.65, 0.95), c('Lexington', 'city', 0.75, 0.95), c('Bowling Green', 'town', 0.6, 0.8)] },
  { name: 'Louisiana', abbr: 'LA', tax: 0.0425, cities: [c('New Orleans', 'metro', 0.75, 0.95, C), c('Baton Rouge', 'city', 0.6, 0.95), c('Lafayette', 'town', 0.55, 0.85)] },
  { name: 'Maine', abbr: 'ME', tax: 0.0715, cities: [c('Portland', 'city', 1.2, 1.0, C), c('Bar Harbor', 'town', 1.4, 0.75, CM), c('Bangor', 'town', 0.6, 0.85)] },
  { name: 'Maryland', abbr: 'MD', tax: 0.0575, cities: [c('Baltimore', 'metro', 0.7, 1.15, C), c('Bethesda', 'city', 2.4, 1.45), c('Annapolis', 'town', 1.45, 1.15, C)] },
  { name: 'Massachusetts', abbr: 'MA', tax: 0.05, cities: [c('Boston', 'metro', 2.0, 1.45, C), c('Cambridge', 'city', 2.4, 1.5, C), c('Worcester', 'city', 1.0, 1.05), c('Nantucket', 'town', 7.0, 1.0, C), c('Martha’s Vineyard', 'town', 3.5, 0.9, C)] },
  { name: 'Michigan', abbr: 'MI', tax: 0.0425, cities: [c('Detroit', 'metro', 0.3, 0.95), c('Grand Rapids', 'city', 0.7, 0.95), c('Ann Arbor', 'city', 1.1, 1.1), c('Traverse City', 'town', 1.0, 0.85, C)] },
  { name: 'Minnesota', abbr: 'MN', tax: 0.0785, cities: [c('Minneapolis', 'metro', 0.9, 1.15), c('St. Paul', 'city', 0.75, 1.1), c('Duluth', 'town', 0.6, 0.9, C)] },
  { name: 'Mississippi', abbr: 'MS', tax: 0.047, cities: [c('Jackson', 'city', 0.35, 0.8), c('Biloxi', 'town', 0.5, 0.75, C), c('Oxford', 'town', 0.85, 0.8)] },
  { name: 'Missouri', abbr: 'MO', tax: 0.048, cities: [c('Kansas City', 'metro', 0.75, 1.0), c('St. Louis', 'metro', 0.6, 1.0), c('Branson', 'town', 0.6, 0.75, M)] },
  { name: 'Montana', abbr: 'MT', tax: 0.059, cities: [c('Billings', 'city', 0.95, 0.9, M), c('Missoula', 'town', 1.2, 0.85, M), c('Big Sky', 'town', 6.0, 0.9, M)] },
  { name: 'Nebraska', abbr: 'NE', tax: 0.0584, cities: [c('Omaha', 'city', 0.7, 1.0), c('Lincoln', 'city', 0.7, 0.9)] },
  { name: 'Nevada', abbr: 'NV', tax: 0, cities: [c('Las Vegas', 'metro', 1.1, 0.95), c('Reno', 'city', 1.3, 1.0, M), c('Incline Village', 'town', 4.0, 1.0, M)] },
  { name: 'New Hampshire', abbr: 'NH', tax: 0, cities: [c('Manchester', 'city', 1.0, 1.0), c('Portsmouth', 'town', 1.6, 1.05, C), c('North Conway', 'town', 1.0, 0.8, M)] },
  { name: 'New Jersey', abbr: 'NJ', tax: 0.0637, cities: [c('Newark', 'city', 1.0, 1.15), c('Atlantic City', 'city', 0.55, 0.85, C), c('Jersey City', 'city', 1.6, 1.3, C), c('Princeton', 'town', 2.4, 1.35), c('Cape May', 'town', 2.0, 0.85, C)] },
  { name: 'New Mexico', abbr: 'NM', tax: 0.049, cities: [c('Albuquerque', 'city', 0.8, 0.9, M), c('Santa Fe', 'town', 1.5, 0.9, M), c('Taos', 'town', 1.2, 0.75, M)] },
  {
    name: 'New York',
    abbr: 'NY',
    tax: 0.0685,
    cities: [c('New York City', 'metro', 2.4, 1.55, C), c('Buffalo', 'city', 0.55, 0.95), c('Albany', 'city', 0.75, 1.0), c('The Hamptons', 'town', 5.0, 1.0, C), c('Lake Placid', 'town', 1.1, 0.8, M)],
  },
  { name: 'North Carolina', abbr: 'NC', tax: 0.045, cities: [c('Charlotte', 'metro', 1.0, 1.05), c('Raleigh', 'city', 1.1, 1.1), c('Asheville', 'town', 1.1, 0.85, M), c('Outer Banks', 'town', 1.3, 0.75, C)] },
  { name: 'North Dakota', abbr: 'ND', tax: 0.025, cities: [c('Fargo', 'city', 0.7, 1.0), c('Bismarck', 'town', 0.7, 0.95)] },
  { name: 'Ohio', abbr: 'OH', tax: 0.035, cities: [c('Columbus', 'metro', 0.75, 1.0), c('Cleveland', 'metro', 0.5, 0.95, C), c('Cincinnati', 'metro', 0.7, 1.0), c('Yellow Springs', 'town', 0.7, 0.8)] },
  { name: 'Oklahoma', abbr: 'OK', tax: 0.0475, cities: [c('Oklahoma City', 'metro', 0.6, 0.95), c('Tulsa', 'city', 0.6, 0.95), c('Norman', 'town', 0.65, 0.85)] },
  { name: 'Oregon', abbr: 'OR', tax: 0.0875, cities: [c('Portland', 'metro', 1.35, 1.1, M), c('Bend', 'town', 1.7, 0.95, M), c('Eugene', 'city', 1.1, 0.9), c('Cannon Beach', 'town', 1.8, 0.75, C)] },
  { name: 'Pennsylvania', abbr: 'PA', tax: 0.0307, cities: [c('Philadelphia', 'metro', 0.75, 1.1), c('Pittsburgh', 'metro', 0.55, 1.0, M), c('Lancaster', 'town', 0.75, 0.9), c('Jim Thorpe', 'town', 0.55, 0.75, M)] },
  { name: 'Rhode Island', abbr: 'RI', tax: 0.0599, cities: [c('Providence', 'city', 1.1, 1.05, C), c('Newport', 'town', 2.2, 1.0, C)] },
  { name: 'South Carolina', abbr: 'SC', tax: 0.062, cities: [c('Charleston', 'city', 1.3, 0.95, C), c('Columbia', 'city', 0.65, 0.9), c('Greenville', 'city', 0.8, 0.9, M), c('Hilton Head', 'town', 1.8, 0.85, C)] },
  { name: 'South Dakota', abbr: 'SD', tax: 0, cities: [c('Sioux Falls', 'city', 0.8, 0.95), c('Rapid City', 'town', 0.8, 0.85, M)] },
  { name: 'Tennessee', abbr: 'TN', tax: 0, cities: [c('Nashville', 'metro', 1.2, 1.05), c('Memphis', 'metro', 0.5, 0.9), c('Knoxville', 'city', 0.8, 0.9, M), c('Gatlinburg', 'town', 0.95, 0.7, M)] },
  {
    name: 'Texas',
    abbr: 'TX',
    tax: 0,
    cities: [c('Houston', 'metro', 0.85, 1.1, C), c('Dallas', 'metro', 1.0, 1.1), c('Austin', 'metro', 1.35, 1.2), c('San Antonio', 'metro', 0.75, 0.95), c('El Paso', 'city', 0.55, 0.8, M), c('Marfa', 'town', 0.9, 0.7)],
  },
  { name: 'Utah', abbr: 'UT', tax: 0.0465, cities: [c('Salt Lake City', 'metro', 1.35, 1.05, M), c('Provo', 'city', 1.15, 0.95, M), c('Park City', 'town', 4.0, 1.0, M), c('Moab', 'town', 1.2, 0.75)] },
  { name: 'Vermont', abbr: 'VT', tax: 0.066, cities: [c('Burlington', 'city', 1.1, 0.95, M), c('Stowe', 'town', 2.0, 0.85, M), c('Montpelier', 'town', 0.85, 0.9, M)] },
  { name: 'Virginia', abbr: 'VA', tax: 0.0575, cities: [c('Virginia Beach', 'city', 0.95, 1.0, C), c('Arlington', 'city', 2.0, 1.45), c('Richmond', 'city', 0.95, 1.0), c('Charlottesville', 'town', 1.2, 0.95, M)] },
  { name: 'Washington', abbr: 'WA', tax: 0, cities: [c('Seattle', 'metro', 2.1, 1.5, CM), c('Spokane', 'city', 1.0, 0.95), c('Tacoma', 'city', 1.3, 1.1, C), c('San Juan Islands', 'town', 2.2, 0.8, C)] },
  { name: 'West Virginia', abbr: 'WV', tax: 0.0512, cities: [c('Charleston', 'city', 0.45, 0.85, M), c('Morgantown', 'town', 0.6, 0.85, M)] },
  { name: 'Wisconsin', abbr: 'WI', tax: 0.053, cities: [c('Milwaukee', 'metro', 0.6, 1.0, C), c('Madison', 'city', 1.0, 1.05), c('Door County', 'town', 0.95, 0.75, C)] },
  { name: 'Wyoming', abbr: 'WY', tax: 0, cities: [c('Cheyenne', 'city', 0.85, 0.95), c('Jackson Hole', 'town', 7.5, 1.0, M), c('Casper', 'town', 0.7, 0.95)] },
]


export const COUNTRIES: Record<string, CountryDef> = {
  us: { name: 'United States', tax: 0.24, capitalGains: 0.2, estate: 0.4, cost: 1, visa: { worth: 1_000_000, fee: 1_050_000 }, workVisa: true, citizenship: 5, cities: [], states: US_STATES },
  ca: {
    name: 'Canada',
    tax: 0.33,
    capitalGains: 0.13,
    estate: 0.13,
    cost: 1.0,
    visa: { worth: 1_500_000, fee: 200_000 },
    workVisa: true,
    citizenship: 3,
    cities: [c('Toronto', 'metro', 1.6, 1.0, C), c('Vancouver', 'metro', 2.0, 1.0, CM), c('Montreal', 'metro', 0.95, 0.85), c('Calgary', 'city', 0.95, 1.0, M), c('Banff', 'town', 1.7, 0.75, M)],
  },
  mx: {
    name: 'Mexico',
    tax: 0.3,
    capitalGains: 0.1,
    estate: 0,
    cost: 0.5,
    visa: { worth: 100_000, fee: 2_000 },
    workVisa: true,
    citizenship: 5,
    cities: [c('Mexico City', 'metro', 0.6, 0.4, M), c('Cancún', 'city', 0.6, 0.35, C), c('Guadalajara', 'metro', 0.45, 0.35), c('Tulum', 'town', 0.8, 0.3, C), c('San Miguel de Allende', 'town', 0.6, 0.3, M)],
  },
  gb: {
    name: 'United Kingdom',
    tax: 0.38,
    capitalGains: 0.24,
    estate: 0.4,
    cost: 1.1,
    visa: { worth: 3_000_000, fee: 50_000 },
    workVisa: true,
    citizenship: 6,
    cities: [c('London', 'metro', 2.3, 1.1), c('Manchester', 'metro', 0.8, 0.8), c('Edinburgh', 'city', 0.95, 0.85, C), c('Oxford', 'town', 1.5, 0.95), c('The Cotswolds', 'town', 1.5, 0.75)],
  },
  ie: { name: 'Ireland', tax: 0.4, capitalGains: 0.33, estate: 0.33, cost: 1.1, visa: { worth: 2_000_000, fee: 1_000_000 }, workVisa: true, citizenship: 5, cities: [c('Dublin', 'metro', 1.6, 1.0, C), c('Cork', 'city', 1.0, 0.85, C), c('Galway', 'town', 1.0, 0.75, C)] },
  fr: {
    name: 'France',
    tax: 0.41,
    capitalGains: 0.3,
    estate: 0.45,
    cost: 1.0,
    visa: { worth: 1_000_000, fee: 30_000 },
    workVisa: true,
    citizenship: 5,
    cities: [c('Paris', 'metro', 2.2, 1.0), c('Lyon', 'metro', 1.0, 0.8), c('Nice', 'city', 1.4, 0.75, C), c('Saint-Tropez', 'town', 5.0, 0.7, C), c('Chamonix', 'town', 2.0, 0.7, M), c('Bordeaux', 'city', 1.0, 0.75)],
  },
  de: { name: 'Germany', tax: 0.42, capitalGains: 0.26, estate: 0.3, cost: 0.95, visa: { worth: 2_000_000, fee: 30_000 }, workVisa: true, citizenship: 5, cities: [c('Berlin', 'metro', 1.2, 0.85), c('Munich', 'metro', 2.0, 1.0, M), c('Hamburg', 'metro', 1.4, 0.9, C), c('Frankfurt', 'metro', 1.4, 1.0)] },
  it: {
    name: 'Italy',
    tax: 0.43,
    capitalGains: 0.26,
    estate: 0.04,
    cost: 0.9,
    visa: { worth: 1_000_000, fee: 250_000 },
    workVisa: true,
    citizenship: 10,
    flatTax: 220_000,
    cities: [c('Milan', 'metro', 1.4, 0.8, M), c('Rome', 'metro', 1.2, 0.7), c('Florence', 'city', 1.3, 0.65), c('Lake Como', 'town', 2.5, 0.6, M), c('Amalfi Coast', 'town', 2.2, 0.55, C), c('Portofino', 'town', 4.5, 0.6, C)],
  },
  es: {
    name: 'Spain',
    tax: 0.45,
    capitalGains: 0.26,
    estate: 0.3,
    cost: 0.8,
    visa: { worth: 1_000_000, fee: 30_000 },
    workVisa: true,
    citizenship: 10,
    cities: [c('Madrid', 'metro', 1.0, 0.65, M), c('Barcelona', 'metro', 1.2, 0.65, C), c('Marbella', 'town', 1.8, 0.55, C), c('Ibiza', 'town', 2.5, 0.55, C), c('Seville', 'city', 0.7, 0.55)],
  },
  pt: { name: 'Portugal', tax: 0.45, capitalGains: 0.28, estate: 0.1, cost: 0.7, visa: { worth: 600_000, fee: 500_000 }, workVisa: true, citizenship: 5, cities: [c('Lisbon', 'metro', 1.2, 0.55, C), c('Porto', 'city', 0.85, 0.5, C), c('The Algarve', 'town', 1.1, 0.45, C)] },
  ch: {
    name: 'Switzerland',
    tax: 0.35,
    capitalGains: 0,
    estate: 0.05,
    cost: 1.6,
    visa: { worth: 20_000_000, fee: 100_000 },
    workVisa: true,
    citizenship: 10,
    flatTax: 400_000,
    cities: [c('Zurich', 'metro', 3.0, 1.5, M), c('Geneva', 'metro', 3.0, 1.45, M), c('Gstaad', 'town', 6.0, 1.1, M), c('St. Moritz', 'town', 6.5, 1.1, M), c('Lugano', 'city', 2.2, 1.2, M)],
  },
  mc: { name: 'Monaco', tax: 0, capitalGains: 0, estate: 0, cost: 1.8, visa: { worth: 10_000_000, fee: 550_000 }, workVisa: false, citizenship: null, cities: [c('Monte Carlo', 'city', 9.0, 1.2, CM)] },
  nl: { name: 'Netherlands', tax: 0.45, capitalGains: 0.32, estate: 0.2, cost: 1.05, visa: { worth: 2_000_000, fee: 1_250_000 }, workVisa: true, citizenship: 5, cities: [c('Amsterdam', 'metro', 1.8, 1.0, C), c('Rotterdam', 'metro', 1.1, 0.9, C), c('The Hague', 'city', 1.2, 0.95, C)] },
  se: { name: 'Sweden', tax: 0.52, capitalGains: 0.3, estate: 0, cost: 1.0, visa: { worth: 0, fee: 0 }, workVisa: true, citizenship: 5, cities: [c('Stockholm', 'metro', 1.5, 0.9, C), c('Gothenburg', 'city', 1.0, 0.85, C)] },
  no: { name: 'Norway', tax: 0.47, capitalGains: 0.38, estate: 0, cost: 1.3, visa: { worth: 0, fee: 0 }, workVisa: true, citizenship: 8, cities: [c('Oslo', 'metro', 1.6, 1.1, C), c('Bergen', 'city', 1.1, 1.0, CM)] },
  gr: {
    name: 'Greece',
    tax: 0.44,
    capitalGains: 0.15,
    estate: 0.1,
    cost: 0.75,
    visa: { worth: 400_000, fee: 400_000 },
    workVisa: true,
    citizenship: 7,
    flatTax: 100_000,
    cities: [c('Athens', 'metro', 0.8, 0.45, C), c('Thessaloniki', 'city', 0.55, 0.4, C), c('Mykonos', 'town', 3.0, 0.45, C), c('Santorini', 'town', 2.5, 0.45, C)],
  },
  ae: { name: 'United Arab Emirates', tax: 0, capitalGains: 0, estate: 0, cost: 1.2, visa: { worth: 600_000, fee: 550_000 }, workVisa: true, citizenship: null, cities: [c('Dubai', 'metro', 1.4, 1.1, C), c('Abu Dhabi', 'metro', 1.2, 1.1, C)] },
  sg: { name: 'Singapore', tax: 0.22, capitalGains: 0, estate: 0, cost: 1.5, visa: { worth: 50_000_000, fee: 18_000_000 }, workVisa: true, citizenship: 10, cities: [c('Singapore', 'metro', 2.5, 1.2, C)] },
  hk: { name: 'Hong Kong', tax: 0.15, capitalGains: 0, estate: 0, cost: 1.4, visa: { worth: 4_000_000, fee: 3_900_000 }, workVisa: true, citizenship: 7, cities: [c('Hong Kong', 'metro', 3.0, 1.1, CM)] },
  jp: {
    name: 'Japan',
    tax: 0.5,
    capitalGains: 0.2,
    estate: 0.55,
    cost: 0.9,
    visa: { worth: 0, fee: 0 },
    workVisa: true,
    citizenship: 5,
    cities: [c('Tokyo', 'metro', 1.5, 0.8, C), c('Osaka', 'metro', 0.9, 0.7, C), c('Kyoto', 'city', 1.0, 0.65, M), c('Niseko', 'town', 1.6, 0.5, M)],
  },
  kr: { name: 'South Korea', tax: 0.45, capitalGains: 0.22, estate: 0.5, cost: 0.9, visa: { worth: 1_000_000, fee: 500_000 }, workVisa: true, citizenship: 5, cities: [c('Seoul', 'metro', 1.6, 0.75), c('Busan', 'metro', 0.9, 0.65, C), c('Jeju', 'town', 0.9, 0.55, C)] },
  cn: { name: 'China', tax: 0.45, capitalGains: 0.2, estate: 0, cost: 0.6, visa: { worth: 0, fee: 0 }, workVisa: true, citizenship: null, cities: [c('Shanghai', 'metro', 2.0, 0.6, C), c('Beijing', 'metro', 2.0, 0.6), c('Shenzhen', 'metro', 2.2, 0.65, C)] },
  in: { name: 'India', tax: 0.39, capitalGains: 0.125, estate: 0, cost: 0.35, visa: { worth: 0, fee: 0 }, workVisa: true, citizenship: 11, cities: [c('Mumbai', 'metro', 1.0, 0.25, C), c('Bangalore', 'metro', 0.55, 0.3), c('New Delhi', 'metro', 0.6, 0.25), c('Goa', 'town', 0.45, 0.15, C)] },
  th: { name: 'Thailand', tax: 0.35, capitalGains: 0, estate: 0.1, cost: 0.45, visa: { worth: 0, fee: 25_000 }, workVisa: true, citizenship: null, cities: [c('Bangkok', 'metro', 0.6, 0.3), c('Phuket', 'town', 0.8, 0.25, C), c('Chiang Mai', 'city', 0.35, 0.2, M)] },
  au: {
    name: 'Australia',
    tax: 0.45,
    capitalGains: 0.225,
    estate: 0,
    cost: 1.15,
    visa: { worth: 5_000_000, fee: 3_500_000 },
    workVisa: true,
    citizenship: 4,
    cities: [c('Sydney', 'metro', 2.4, 1.05, C), c('Melbourne', 'metro', 1.6, 1.0, C), c('Brisbane', 'metro', 1.3, 0.95, C), c('Gold Coast', 'city', 1.4, 0.85, C), c('Perth', 'metro', 1.2, 1.0, C)],
  },
  nz: { name: 'New Zealand', tax: 0.39, capitalGains: 0, estate: 0, cost: 1.1, visa: { worth: 5_000_000, fee: 3_000_000 }, workVisa: true, citizenship: 5, cities: [c('Auckland', 'metro', 1.7, 0.85, C), c('Wellington', 'city', 1.2, 0.85, C), c('Queenstown', 'town', 2.2, 0.75, M)] },
  br: { name: 'Brazil', tax: 0.275, capitalGains: 0.15, estate: 0.08, cost: 0.5, visa: { worth: 200_000, fee: 100_000 }, workVisa: true, citizenship: 4, cities: [c('São Paulo', 'metro', 0.6, 0.35), c('Rio de Janeiro', 'metro', 0.7, 0.3, CM), c('Florianópolis', 'city', 0.6, 0.3, C)] },
  ar: { name: 'Argentina', tax: 0.35, capitalGains: 0.15, estate: 0, cost: 0.45, visa: { worth: 0, fee: 0 }, workVisa: true, citizenship: 2, cities: [c('Buenos Aires', 'metro', 0.45, 0.25, C), c('Mendoza', 'city', 0.3, 0.2, M), c('Bariloche', 'town', 0.4, 0.2, M)] },
  za: { name: 'South Africa', tax: 0.45, capitalGains: 0.18, estate: 0.2, cost: 0.5, visa: { worth: 1_000_000, fee: 0 }, workVisa: true, citizenship: 10, cities: [c('Cape Town', 'metro', 0.65, 0.35, CM), c('Johannesburg', 'metro', 0.45, 0.4)] },
  bs: { name: 'The Bahamas', tax: 0, capitalGains: 0, estate: 0, cost: 1.4, visa: { worth: 1_000_000, fee: 750_000 }, workVisa: false, citizenship: 10, cities: [c('Nassau', 'city', 1.6, 0.6, C), c('Harbour Island', 'town', 3.0, 0.5, C)] },
  ky: { name: 'Cayman Islands', tax: 0, capitalGains: 0, estate: 0, cost: 1.5, visa: { worth: 2_000_000, fee: 1_200_000 }, workVisa: true, citizenship: 15, cities: [c('George Town', 'city', 2.0, 0.9, C)] },
}


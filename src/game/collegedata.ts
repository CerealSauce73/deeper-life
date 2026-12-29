// Real colleges for admissions: acceptance rates, sticker tuition and the middle SAT of admitted students.
// Numbers are rounded from recent Common Data Sets (classes entering 2023-2025). Tuition is tuition and fees only.

export interface SchoolInfo {
  name: string
  /** Names the sports pages use: "Duke", "Ohio State", "Johns Hopkins (D3)". */
  aka: string[]
  /** Percent of applicants admitted. */
  rate: number
  /** Yearly tuition: in-state for public schools. */
  tuition: number
  /** Out-of-state tuition (public schools only). */
  outState?: number
  /** Middle SAT of admitted students. 0 abroad, where admissions run on grades and exams. */
  sat: number
  /** US state code, or a country code abroad. */
  where: string
  country: string
  private: boolean
}

// name | aka (comma list) | rate | tuition | out-of-state | sat | state | p (private) or u (public)
const US = `
Harvard University|Harvard|3.6|59000||1550|MA|p
Yale University|Yale|3.7|64700||1550|CT|p
Princeton University|Princeton|4.6|62400||1550|NJ|p
Stanford University|Stanford|3.7|65100||1545|CA|p
MIT|Massachusetts Institute of Technology|4.5|62400||1560|MA|p
Columbia University|Columbia|3.9|69000||1545|NY|p
University of Chicago|UChicago|5.4|67500||1550|IL|p
University of Pennsylvania|Penn,UPenn|5.4|66100||1540|PA|p
Duke University|Duke|5.1|66200||1540|NC|p
Brown University|Brown|5.2|68300||1540|RI|p
Dartmouth College|Dartmouth|5.4|66000||1540|NH|p
Cornell University|Cornell|8.4|67000||1520|NY|p
Northwestern University|Northwestern|7.2|66000||1535|IL|p
Johns Hopkins University|Johns Hopkins,Johns Hopkins (D3)|6.4|63300||1550|MD|p
Caltech|California Institute of Technology|2.6|63300||1560|CA|p
Rice University|Rice|7.9|60700||1535|TX|p
Vanderbilt University|Vanderbilt|5.6|65000||1535|TN|p
University of Notre Dame|Notre Dame|11.3|65000||1515|IN|p
Georgetown University|Georgetown|12.9|66000||1500|DC|p
Washington University in St. Louis|WashU|12|65800||1530|MO|p
UC Berkeley|Cal,California|11.6|15900|48500|1440|CA|u
UCLA||8.6|14500|48000|1420|CA|u
University of Michigan|Michigan|17.9|18000|60000|1480|MI|u
University of Virginia|Virginia,UVA|16.3|22000|60000|1470|VA|u
UNC Chapel Hill|North Carolina,UNC|16.8|9000|40000|1440|NC|u
Georgia Tech|Georgia Institute of Technology|16|12000|34000|1470|GA|u
University of Texas at Austin|Texas,UT Austin|27|11700|42000|1420|TX|u
University of Florida|Florida|24|6400|28700|1420|FL|u
University of Southern California|USC|9.8|69900||1500|CA|p
New York University|NYU|8|62800||1510|NY|p
Carnegie Mellon University|Carnegie Mellon|11|65000||1540|PA|p
Tufts University|Tufts,Tufts (D3)|9.7|69000||1510|MA|p
Emory University|Emory,Emory (D3)|11|61000||1500|GA|p
Boston College||15.6|68000||1480|MA|p
Wake Forest University|Wake Forest|21.5|66000||1450|NC|p
Northeastern University|Northeastern|5.6|63000||1510|MA|p
Boston University||11|65000||1470|MA|p
Tulane University|Tulane|13.6|66000||1470|LA|p
University of Miami|Miami|19|59000||1410|FL|p
Claremont McKenna College|Claremont-Mudd-Scripps (D3)|11|66000||1500|CA|p
Colorado College||21|68000||1400|CO|p
Villanova University|Villanova|21|64000||1440|PA|p
Trinity University|Trinity (D3)|34|52000||1380|TX|p
SMU|Southern Methodist University|52|62000||1380|TX|p
Pepperdine University|Pepperdine|49|66000||1350|CA|p
Syracuse University|Syracuse|42|64000||1320|NY|p
Baylor University|Baylor|49|56000||1300|TX|p
TCU|Texas Christian University|50|58000||1290|TX|p
University of Denver|Denver|78|59000||1300|CO|p
University of Tulsa|Tulsa|45|48000||1250|OK|p
Providence College|Providence|48|62000||1260|RI|p
Saint Louis University|Saint Louis|77|53000||1250|MO|p
Gonzaga University|Gonzaga|75|52000||1290|WA|p
Creighton University|Creighton|76|46000||1270|NE|p
Quinnipiac University|Quinnipiac|79|52000||1200|CT|p
University of Dayton|Dayton|80|48000||1200|OH|p
Saint Mary's College of California|Saint Mary's|85|54000||1150|CA|p
Drake University|Drake|75|50000||1200|IA|p
Belmont University|Belmont|84|42000||1210|TN|p
Hobart and William Smith Colleges|Hobart (D3)|72|66000||1250|NY|p
Dallas Baptist University|Dallas Baptist|50|36000||1150|TX|p
Webster University|Webster|54|31000||1150|MO|p
University of Tampa|Tampa (D2)|43|33000||1180|FL|p
Nova Southeastern University|Nova Southeastern (D2)|80|36000||1180|FL|p
Messiah University|Messiah (D3)|78|41000||1170|PA|p
Liberty University|Liberty|99|24000||1100|VA|p
Maryville University|Maryville|95|30000||1100|MO|p
Lindenwood University|Lindenwood|92|20000||1050|MO|p
University of Mount Union|Mount Union (D3)|75|33000||1080|OH|p
Wartburg College|Wartburg (D3)|75|49000||1050|IA|p
Adrian College|Adrian (D3)|70|40000||1050|MI|p
Norwich University|Norwich (D3)|82|44000||1080|VT|p
Utica University|Utica (D3)|86|24000||1050|NY|p
Lynn University|Lynn (D2)|82|41000||1050|FL|p
University of Charleston|Charleston (D2)|60|35000||1050|WV|p
Barry University|Barry (D2)|90|32000||1000|FL|p
Methodist University|Methodist (D3)|74|39000||1000|NC|p
Ohio State University|Ohio State|51|12900|38000|1380|OH|u
Penn State|Penn State University|55|19800|39000|1290|PA|u
University of Wisconsin|Wisconsin|43|11200|40600|1400|WI|u
University of Washington|Washington|43|12900|42000|1380|WA|u
University of Illinois|Illinois|44|17000|36000|1430|IL|u
University of Maryland|Maryland|45|11500|40000|1430|MD|u
University of Georgia|Georgia|37|12000|31000|1370|GA|u
NC State University|NC State|40|9100|32000|1350|NC|u
Purdue University|Purdue|50|10000|28800|1360|IN|u
UC San Diego||25|15000|48000|1390|CA|u
UC Davis||42|15000|48000|1320|CA|u
SUNY Binghamton|Binghamton|42|10900|29000|1400|NY|u
Stony Brook University|Stony Brook|49|10900|29000|1370|NY|u
UT Dallas|UT Dallas|63|15000|40000|1370|TX|u
University of Minnesota|Minnesota|77|16000|36000|1360|MN|u
Florida State University|Florida State|25|6500|21700|1340|FL|u
Rutgers University|Rutgers|65|17000|35000|1340|NJ|u
University of Connecticut|UConn|55|18000|40000|1340|CT|u
UMass Amherst|UMass|58|17000|39000|1340|MA|u
University of Pittsburgh|Pitt|50|20000|38000|1340|PA|u
Clemson University|Clemson|38|15500|40000|1330|SC|u
Cal Poly||30|11000|25000|1330|CA|u
Virginia Tech||57|15000|36000|1300|VA|u
University of Vermont|Vermont|60|19000|46000|1300|VT|u
Auburn University|Auburn|47|12500|33000|1300|AL|u
University of South Carolina|South Carolina|61|12700|34000|1290|SC|u
University of Tennessee|Tennessee|46|13200|32000|1290|TN|u
University of Central Florida|UCF|41|6400|22500|1290|FL|u
Indiana University|Indiana|80|11400|40000|1290|IN|u
Texas A&M University|Texas A&M|63|13000|40000|1270|TX|u
Miami University|Miami (OH)|80|17000|39000|1270|OH|u
UMBC||72|13000|31000|1270|MD|u
University of Colorado Boulder|Colorado|81|13000|41000|1260|CO|u
University of Delaware|Delaware|70|16000|40000|1280|DE|u
University of Oregon|Oregon|86|15000|42000|1250|OR|u
University of Alabama|Alabama|76|12200|33000|1250|AL|u
University of Cincinnati|Cincinnati|87|12500|28000|1250|OH|u
University at Buffalo|Buffalo|69|10900|29000|1250|NY|u
University of Missouri|Missouri|77|12000|31000|1240|MO|u
Arizona State University|Arizona State|90|12000|33000|1240|AZ|u
University of Oklahoma|Oklahoma|77|12000|29000|1240|OK|u
University of Utah|Utah|87|9800|31000|1240|UT|u
University of Arizona|Arizona|86|13000|39000|1230|AZ|u
Michigan State University|Michigan State|84|16000|42000|1230|MI|u
University of Iowa|Iowa|85|10000|32000|1230|IA|u
University of Kansas|Kansas|91|11700|29000|1220|KS|u
University of Houston|Houston|70|11600|27000|1220|TX|u
George Mason University|George Mason|90|13000|38000|1220|VA|u
Temple University|Temple|80|19000|33000|1220|PA|u
San Diego State University|San Diego State|39|8500|20000|1220|CA|u
University of Kentucky|Kentucky|94|13500|33000|1210|KY|u
LSU|Louisiana State University|73|12000|29000|1200|LA|u
University of Nebraska|Nebraska|78|9500|27000|1200|NE|u
Iowa State University|Iowa State|90|9300|26000|1200|IA|u
University of Arkansas|Arkansas|79|9900|28000|1200|AR|u
Oregon State University|Oregon State|80|13000|34000|1200|OR|u
Colorado State University|Colorado State|90|12000|31000|1190|CO|u
Ole Miss|University of Mississippi|98|9400|27000|1180|MS|u
Texas Tech University|Texas Tech|70|11500|23000|1180|TX|u
University of Louisville|Louisville|80|13000|30000|1180|KY|u
James Madison University|James Madison|77|13000|30000|1180|VA|u
University of New Hampshire|New Hampshire|87|18500|37000|1180|NH|u
University of Rhode Island|Rhode Island|76|15000|33000|1180|RI|u
Oklahoma State University|Oklahoma State|70|11000|27000|1180|OK|u
Mississippi State University|Mississippi State|75|9700|27000|1170|MS|u
Appalachian State University|App State|89|7800|23000|1170|NC|u
Montana State University|Montana State|75|8000|29000|1170|MT|u
Florida Atlantic University|Florida Atlantic|76|6000|21000|1170|FL|u
University of West Florida|West Florida (D2)|64|6400|19000|1170|FL|u
Utah State University|Utah State|94|9000|26000|1160|UT|u
Boise State University|Boise State|79|8800|27000|1150|ID|u
University of Hawaii|Hawaii|76|12000|35000|1150|HI|u
University of Maine|Maine|96|12000|34000|1150|ME|u
University of Montana|Montana,Montana (FCS)|95|8000|31000|1150|MT|u
University of North Dakota|North Dakota|89|11000|16000|1150|ND|u
University of Nevada, Reno|Nevada|86|9000|26000|1150|NV|u
Kansas State University|Kansas State|95|10500|27000|1150|KS|u
Wichita State University|Wichita State|96|9000|20000|1150|KS|u
Long Beach State||40|7000|19000|1150|CA|u
VCU|Virginia Commonwealth University|92|15000|37000|1150|VA|u
University of Minnesota Duluth|Minnesota Duluth|76|14000|19000|1150|MN|u
North Dakota State University|North Dakota State (FCS),North Dakota State|95|10000|14500|1130|ND|u
West Virginia University|West Virginia|86|10000|27000|1130|WV|u
University of Wyoming|Wyoming|97|6600|22000|1130|WY|u
University of Idaho|Idaho|77|8800|28000|1120|ID|u
Washington State University|Washington State|84|12000|28000|1120|WA|u
Illinois State University|Illinois State|90|15000|27000|1120|IL|u
Grand Valley State University|Grand Valley State (D2)|89|14000|20000|1120|MI|u
University of Alaska Fairbanks|Alaska|77|10000|30000|1100|AK|u
University of New Mexico|New Mexico|96|9000|25000|1100|NM|u
University of South Dakota|South Dakota|99|9900|13000|1100|SD|u
University of Memphis|Memphis|90|10000|15000|1100|TN|u
UNLV|Nevada Las Vegas|85|9000|26000|1100|NV|u
Georgia State University|Georgia State|99|11000|30000|1100|GA|u
Western Michigan University|Western Michigan|85|15000|19000|1100|MI|u
East Carolina University|East Carolina|91|7200|23500|1100|NC|u
Cal State Fullerton||83|7000|19000|1100|CA|u
University of Akron|Akron|87|12500|17000|1100|OH|u
Kent State University|Kent State|87|12500|21000|1100|OH|u
Augusta University||80|9000|26000|1100|GA|u
Marshall University|Marshall|95|9000|20000|1080|WV|u
Coastal Carolina University|Coastal Carolina|77|11000|28000|1080|SC|u
University of Southern Mississippi|Southern Miss|99|9500|11500|1080|MS|u
UW Milwaukee||89|10000|22000|1080|WI|u
Ferris State University|Ferris State (D2)|85|13000|13000|1050|MI|u
Northwest Missouri State University|Northwest Missouri State (D2)|75|9500|9500|1050|MO|u
Angelo State University|Angelo State (D2)|85|9000|21000|1050|TX|u
UT Rio Grande Valley|UTRGV|96|9000|20000|1020|TX|u
`

// Abroad: tuition is the home-student fee in US dollars; admissions are on grades and national exams.
const WORLD = `
University of Oxford|Oxford|15|12000||0|gb|u
University of Cambridge|Cambridge|18|12000||0|gb|u
Imperial College London|Imperial|14|12000||0|gb|u
London School of Economics|LSE|9|12000||0|gb|u
King's College London|KCL|13|12000||0|gb|u
University of Bristol|Bristol|60|12000||0|gb|u
University of Manchester|Manchester|56|12000||0|gb|u
University of Leeds|Leeds|65|12000||0|gb|u
University of Toronto|Toronto|43|5000||0|ca|u
McGill University|McGill|46|4000||0|ca|u
University of British Columbia|UBC|52|5000||0|ca|u
Queen's University|Queen's|42|5000||0|ca|u
Western University|Western|58|5000||0|ca|u
University of Calgary|Calgary|70|5000||0|ca|u
University of Ottawa|Ottawa|80|5000||0|ca|u
University of Sydney|Sydney|30|8000||0|au|u
Australian National University|ANU|35|8000||0|au|u
University of Melbourne|Melbourne|70|8000||0|au|u
UNSW Sydney|UNSW|40|8000||0|au|u
Monash University|Monash|40|8000||0|au|u
University of Queensland|Queensland|45|8000||0|au|u
École Polytechnique|Polytechnique|6|0||0|fr|u
HEC Paris|HEC|6|20000||0|fr|u
Sciences Po||10|12000||0|fr|u
Sorbonne University|Sorbonne|50|200||0|fr|u
Université Paris Cité|Paris Cité|50|200||0|fr|u
University of Lyon|Lyon|50|200||0|fr|u
TU Munich|Technical University of Munich|40|300||0|de|u
LMU Munich||50|300||0|de|u
Heidelberg University|Heidelberg|50|400||0|de|u
Humboldt University of Berlin|Humboldt|40|350||0|de|u
University of Hamburg|Hamburg|50|350||0|de|u
University of Cologne|Cologne|60|350||0|de|u
University of Tokyo|Todai|33|5000||0|jp|u
Kyoto University|Kyoto|35|5000||0|jp|u
Osaka University|Osaka|40|5000||0|jp|u
Waseda University|Waseda|25|10000||0|jp|p
Keio University|Keio|25|10000||0|jp|p
ETH Zurich|ETH|27|1500||0|ch|u
`

function parse(text: string, country?: string): SchoolInfo[] {
  return text
    .trim()
    .split('\n')
    .map((row) => {
      const [name, aka, rate, tuition, outState, sat, where, kind] = row.split('|')
      return {
        name,
        aka: aka ? aka.split(',') : [],
        rate: Number(rate),
        tuition: Number(tuition),
        outState: outState ? Number(outState) : undefined,
        sat: Number(sat),
        where,
        country: country ?? where,
        private: kind === 'p',
      }
    })
}

export const SCHOOLS: SchoolInfo[] = [...parse(US, 'us'), ...parse(WORLD)]

const norm = (x: string) =>
  x
    .toLowerCase()
    .replace(/\((d2|d3|fcs)\)/g, '')
    .replace(/^the /, '')
    .replace(/ university$| college$|^university of /g, '')
    .replace(/[^a-z0-9&]+/g, ' ')
    .trim()

const EXACT = new Map<string, SchoolInfo>()
const BY = new Map<string, SchoolInfo>()
for (const s of SCHOOLS) for (const n of [s.name, ...s.aka]) if (!EXACT.has(n.toLowerCase())) EXACT.set(n.toLowerCase(), s)
for (const s of SCHOOLS) for (const n of [s.name, ...s.aka]) if (!BY.has(norm(n))) BY.set(norm(n), s)

/** The real school behind a name, whether it's "Duke", "Duke University" or "Johns Hopkins (D3)". */
export const schoolInfo = (name: string | undefined): SchoolInfo | undefined =>
  name ? (EXACT.get(name.toLowerCase()) ?? EXACT.get(name.replace(/ \((D2|D3|FCS)\)$/, '').toLowerCase()) ?? BY.get(norm(name))) : undefined

/** Two names for the same school. */
export const sameSchool = (a: string | undefined, b: string | undefined) => {
  if (!a || !b) return false
  const x = schoolInfo(a)
  const y = schoolInfo(b)
  return x || y ? x === y : norm(a) === norm(b)
}

/** A school's full name, for one the sports pages call "Duke". */
export const fullName = (name: string) => schoolInfo(name)?.name ?? name.replace(/ \((D2|D3|FCS)\)$/, '')

/** Ivy League schools give no athletic scholarships: aid there is need-based only. */
export const IVY = ['Harvard University', 'Yale University', 'Princeton University', 'Columbia University', 'University of Pennsylvania', 'Brown University', 'Dartmouth College', 'Cornell University']

// dex279: a same-city directory label keeps the store's place name as whole
// tokens. Stripping the brand or the city must not leave a dangling "&", "N."
// or a lone letter, and must not drop I-880, 580, or Hwy 680. A locator name
// cut at 40 characters, or one whose label ends in "&" or in "&" plus a stray
// letter, falls back to the address. A letter after a designator (Terminal A,
// Avenue E) stays, as does the street letter of the row's own address
// (10th & L) and a finished name such as Jay C. When two rows in one city
// would still match, the street number is added. A label that is already
// unique stays as it is. Fixture: Starbucks in Alameda County, CA (06001)
// and Montgomery County, AL (01101), plus the keep-cases below.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
assert.match(app, /Qo="dex300"/);
const start = app.indexOf("function Ku(");
const end = app.indexOf("function udxLocNm(");
const src = app.slice(start, end);
assert.ok(src.includes("function udxLocPlan("), "the directory descriptor is udxLocPlan");

const alameda = [
  ["Starbucks Target Albany 1926", "1057 Eastshore Hwy, Albany, CA, 94710"],
  ["Starbucks San Pablo Ave & Monroe", "1080 Monroe Street, Albany, CA, 94706"],
  ["Starbucks Christie & Shellmound - Emeryv", "5767 Christie Ave, Emeryville, CA, 94608"],
  ["Starbucks Hollis & 65th", "1405 65th St, Emeryville, CA, 94608"],
  ["Starbucks Target Emeryville 2767", "1555 40th St, Emeryville, CA, 94608"],
  ["Starbucks Target Berkeley Univ Ave 3267", "1414 University Ave, Berkeley, CA, 94702"],
  ["Starbucks Safeway Alameda 3281", "2600 5th Street, Alameda, CA, 94501"],
  ["Starbucks Target Alameda 2829", "2700 Fifth St, Alameda, CA, 94501"],
  ["Starbucks Webster & Atlantic - Alameda", "720 Atlantic Ave, Alameda, CA, 94501"],
  ["Starbucks Safeway Berkeley 691", "1444 Shattuck Place, Berkeley, CA, 94709"],
  ["Starbucks Telegraph & 28th", "2800 Telegraph Ave, Oakland, CA, 94609"],
  ["Starbucks Alameda South Shore Center", "2210-J South Shore Drive, Alameda, CA, 94501"],
  ["Starbucks Safeway Oakland 2870", "6130 College Avenue, Oakland, CA, 94618"],
  ["Starbucks Estuary Cove - Oakland", "1211 E Embarcadero Cove, Estuary Cove, Oakland, CA, 94606"],
  ["Starbucks Safeway Alameda 2708", "2227 South Shore Center, Alameda, CA, 94501"],
  ["Starbucks Rockridge & Broadway", "1982 Pleasant Valley Blvd, Oakland, CA, 94611"],
  ["Starbucks Park & Central Alameda", "1364 Park St, Alameda, CA, 94501"],
  ["Starbucks Island & Mecartney", "980 Island Dr, Alameda, CA, 94502"],
  ["Starbucks Tilden & Blanding", "2671 Blanding Avene, D, Alameda, CA, 94501"],
  ["Starbucks Fruitvale & I-880", "3060A E 9th St, Fruitvale Station, Oakland, CA, 94601"],
  ["Starbucks Safeway Oakland 908", "3550 Fruitvale Ave, Oakland, CA, 94602"],
  ["Starbucks 2080 Mountain Blvd. - Montclai", "2080 Mountain Blvd, Oakland, CA, 94611"],
  ["Starbucks International & Tucker", "1401 Tucker St, Oakland, CA, 94603"],
  ["Starbucks Marina & I-880", "1209 Marina Boulevard, Suite 1209, San Leandro, CA, 94577"],
  ["Starbucks Safeway San Leandro 994", "1499 Washington Ave, San Leandro, CA, 94577"],
  ["Starbucks E 14th & 136th", "13808 E 14th St., Palma Plaza, A, San Leandro, CA, 94578"],
  ["Starbucks MacArthur & Estudillo", "1057 A MacArthur Blvd, San Leandro, CA, 94577"],
  ["Starbucks Safeway San Leandro 2315", "699 Lewelling Blvd, San Leandro, CA, 94579"],
  ["Starbucks Hesperian & Leweling", "15600 Hesperian Blvd, San Lorenzo, CA, 94580"],
  ["Starbucks Target San Leandro Bayfair T-1", "15555 E 14th St, Ste 400, San Leandro, CA, 94578"],
  ["Starbucks Bayfair Center - San Leandro", "15555 E. 14th St, Bayfair Center, Suite 365, San Leandro, CA, 94578"],
  ["Starbucks Target Hayward 2185", "19661 Hesperian Blvd, Hayward, CA, 94541"],
  ["Starbucks Hesperian & A", "20523 Hesperian Blvd, Hayward, CA, 94541"],
  ["Starbucks Industrial & Hwy 92", "25945 Industrial Blvd, Hayward, CA, 94545"],
  ["Starbucks Hesperian & Winton", "23948 Hesperain Blvd., Hayward, CA, 94541"],
  ["Starbucks Jackson & Amador", "245 West Jackson, Hayward, CA, 94544"],
  ["Starbucks Eden Shores", "28517 Hesperian Blvd, Hayward, CA, 94545"],
  ["Starbucks Castro Valley & Lake Chabot", "2720 Castro Valley Blvd, Castro Valley, CA, 94546"],
  ["Starbucks Safeway Hayward 971", "22280 Foothill Blvd., Hayward, CA, 94541"],
  ["Starbucks Foothill & City Center", "22288 Foothill Blvd, Hayward, CA, 94541"],
  ["Starbucks 20663 Rustic Drive", "20663 Rustic Dr, Castro Valley, CA, 94546"],
  ["Starbucks Safeway Castro Valley 768", "20629 Redwood Rd., Castro Valley, CA, 94546"],
  ["Starbucks Industrial & Stratford", "1695 Industrial Pkwy W, Stratford Corners, Hayward, CA, 94544"],
  ["Starbucks Union Landing", "32240 Dyer St, Union Landing, Union City, CA, 94587"],
  ["Starbucks Mission & Harder", "26201 Mission Blvd, Suite 110, Hayward, CA, 94544"],
  ["Starbucks Alvarado & Dyer", "32340 Alvarado Blvd, Union City, CA, 94587"],
  ["Starbucks Grove & Center", "22095 Center Street, Castro Valley, CA, 94546"],
  ["Starbucks Target Hayward 1472", "2499 Whipple Rd, Hayward, CA, 94544"],
  ["Starbucks CSU East Bay Library", "25800 Carlos Bee Blvd, Hayward, CA, 94542"],
  ["Starbucks Safeway Newark 1224", "5877 Jarvis Ave, Newark, CA, 94560"],
  ["Starbucks Newark & Jarvis", "35040 Newark Blvd, Newark, CA, 94560"],
  ["Starbucks Mission & Industrial", "29705 Mission Blvd, Hayward, CA, 94544"],
  ["Starbucks Thornton & Sycamore", "7324 Thorton Av, Carter Station, Newark, CA, 94560"],
  ["Starbucks Fremont Blvd & Nicolet", "35674 Fremont Blvd, Fremont, CA, 94536"],
  ["Starbucks Mission & Tamarack", "33115 Mission Blvd, A, Union City, CA, 94587"],
  ["Starbucks Safeway Union City 1197", "1790 Decoto Rd, Union City, CA, 94587"],
  ["Starbucks Mowry and Cedar", "39201 Cedar Blvd, Newark, CA, 94560"],
  ["Starbucks Mowry & I880", "5387 Mowry Ave, Fremont, CA, 94538"],
  ["Starbucks Mowry & Blacow", "5034 Mowry Ave, H, Fremont, CA, 94538"],
  ["Starbucks Stevenson & Balentine", "5741 Stevenson, Stevenson Station, Newark, CA, 94560"],
  ["Starbucks Safeway Fremont 309", "39100 Argonaut Way, Fremont, CA, 94538"],
  ["Starbucks Mowry & Fremont Blvd", "3950 Mowry Ave, Fremont, CA, 94538"],
  ["Starbucks Target Fremont 1422", "39201 Fremont Blvd, Fremont, CA, 94538"],
  ["Starbucks Boscell & Auto Mall Pkwy", "5605 Automall Parkway, Fremont, CA, 94538"],
  ["Starbucks Civic Center & Stevenson", "39370 Civic Center Drive, The Benton, H, Fremont, CA, 94538"],
  ["Starbucks Target Fremont 2615", "43950 Pacific Commons Blvd, Fremont, CA, 94538"],
  ["Starbucks Mission & Las Palmas", "39981 Mission Blvd, Fremont, CA, 94539"],
  ["Starbucks Auto Mall Pkwy & Hugo Terrace", "43902 Hugo Terrace, Fremont, CA, 94538"],
  ["Starbucks Dublin & San Ramon", "7940 Dublin Blvd, Dublin, CA, 94568"],
  ["Starbucks Target Dublin 0328", "7200 Amador Plaza Rd, Dublin, CA, 94568"],
  ["Starbucks Mission & Warm Springs Blvd", "46655 Mission Blvd, Warm Springs Plaza, 100, Fremont, CA, 94539"],
  ["Starbucks Safeway Fremont 1931", "Mission Blvd. & Warm Springs Blvd., Fremont, CA, 94539"],
  ["Starbucks Safeway Dublin 1953", "7499 Dublin Blvd, Dublin, CA, 94568"],
  ["Starbucks OHLONE COLLEGE 19", "43600 MISSION BLVD., FREMONT, CA, 94539"],
  ["Starbucks Owens & Chabot", "5900 Owens Dr, Pleasanton, CA, 94588"],
  ["Starbucks Hopyard Rd & Stoneridge Dr", "4555 Hopyard Rd, Ste C-15, Pleasanton, CA, 94588"],
  ["Starbucks Hwy 680 & Bernal", "6786 Bernal Avenue, Pleasanton Gateway, Suite 810, Pleasanton, CA, 94566"],
  ["Starbucks Safeway Pleasanton 2856", "6790 Bernal Ave, Pleasanton, CA, 94566"],
  ["Starbucks Martinelli", "5138 Dublin Blvd, Dublin, CA, 94568"],
  ["Starbucks Safeway Pleasanton 1502", "1701 Santa Rita Rd, Pleasanton, CA, 94566"],
  ["Starbucks Safeway Dublin 1932", "4440 Tassajara, Dublin, CA, 94568"],
  ["Starbucks Rose Pavilion", "4283 Rosewood Dr, Pleasanton, CA, 94588"],
  ["Starbucks Bernal & Stanley - Pleasanton", "3040 Bernal Ave, 320, Pleasanton, CA, 94566"],
  ["Starbucks Target Dublin 2771", "2800 Dublin Blvd, Dublin, CA, 94588"],
  ["Starbucks Fallon & 580", "2710 Dublin Blvd, Dublin, CA, 94568"],
  ["Starbucks San Francisco Premium Outlet M", "2764 Livermore Outlets, 755, Livermore, CA, 94551"],
  ["Starbucks Airway & Kitty Hawk", "883 Airway Blvd, Airway Plaza, Livermore, CA, 94551"],
  ["Starbucks Isabel & Vineyard", "101 East Vineyard Avenue, 135, Livermore, CA, 94550"],
  ["Starbucks Vintner Square", "1472 1st St, Livermore, CA, 94550"],
  ["Starbucks N. Livermore & Portola", "2050 Portola Ave, Suite J, Livermore, CA, 94551"],
  ["Starbucks Target Livermore 828", "4300 Las Positas Rd, Livermore, CA, 94551"],
  ["Starbucks Safeway Livermore 1257", "4495 1st St, Livermore, CA, 94551"],
  ["Starbucks First Street and Las Positas", "4341 1st St, Livermore, CA, 94551"],
  ["Starbucks Vasco Ave & Scenic", "1550 N Vasco Ave, Livermore, CA, 94551"],
  ["Starbucks Southfront & 580", "7200 Southfront Road, Livermore, CA, 94551"],
];
const montgomery = [
  ["Starbucks I-65 & Mobile Hwy", "7612 Wasden Ct, Hope Hull, AL, 36043"],
  ["Starbucks Trilogy Downtown Montgomery", "124 Coosa Street, Montgomery, AL, 36104"],
  ["Starbucks Zelda Rd at Carter Hill Rd", "3110 Zelda Rd, Montgomery, AL, 36106"],
  ["Starbucks Atlanta Hwy & Hunter Lane", "4081 Atlanta Hwy, Montgomery, AL, 36109"],
  ["Starbucks 1601 East Blvd", "1601 Eastern Blvd, Montgomery, AL, 36117"],
  ["Starbucks Taylor & Vaughn", "7790 Vaughn, Montgomery, AL, 36116"],
  ["Starbucks I-85 & Taylor Rd", "6911 East Chase Parkway, Montgomery, AL, 36117"],
  ["Starbucks Target Montgomery 1825", "2576 Berryhill Rd, Montgomery, AL, 36117"],
  ["Starbucks Chantilly & Ryan Rd", "10779 Chantilly Pkwy, Montgomery, AL, 36117"],
];
const keptCa = [
  ["Starbucks 10th & L", "1003 L St, Sacramento, CA, 95814"],
  ["Starbucks SMF Pre-Sec Terminal A", "6900 AIRPORT BLVD, Sacramento, CA, 95837"],
  ["Starbucks Yucaipa & Avenue E", "31515 Yucaipa Boulevard, Yucaipa, CA, 92399"],
  ["Starbucks Vons Yucaipa 1796", "33644 YUCAIPA BLVD, Yucaipa, CA, 92399"],
];
const keptIn = [
  ["Jay C", "1400 Washington Ave, Vincennes, IN, 47591"],
  ["Starbucks US-41 & Hart St", "2250 Hart St, Vincennes, IN, 47591"],
];

function run(st, rows) {
  const name = rows.map((r) => r[0]);
  const address = rows.map((r) => r[1]);
  const dup = new Set();
  const ix = rows.map((_, i) => i);
  const O = { segs: [{ st, ix }], r: { n: "Starbucks" } };
  const fl = new Map([[st, { name, address, dup }]]);
  const labs = new Function("O", "fl", src + "\nreturn udxLocPlan();")(O, fl);
  return rows.map((r, i) => ({
    official: r[0],
    address: r[1],
    label: labs.get(st + ":" + i) || "",
  }));
}

function cityOf(address) {
  const m = /^(.*?),\s*([^,]+),\s*([A-Za-z]{2})/.exec(address);
  return m ? m[2].trim() : "";
}

function loneAmp(label) {
  if (/^\s*&|&\s*$/.test(label)) return true;
  const toks = label.replace(/,\s*[A-Z]{2}$/, "").split(/\s+/);
  for (let i = 0; i < toks.length; i++) {
    if (toks[i] !== "&") continue;
    const prev = toks[i - 1] || "";
    const next = toks[i + 1] || "";
    if (!prev || !next) return true;
    if (/^[A-Za-z]\.?$/.test(prev) || /^[A-Za-z]\.?$/.test(next)) return true;
  }
  return false;
}

const rows = [...run("06", alameda), ...run("01", montgomery), ...run("06", keptCa), ...run("18", keptIn)];
const byName = new Map(rows.map((r) => [r.official, r]));

const expect = {
  "Starbucks Marina & I-880": "Marina & I-880 San Leandro, CA",
  "Starbucks Fruitvale & I-880": "Fruitvale & I-880 Oakland, CA",
  "Starbucks Dublin & San Ramon": "Dublin & San Ramon Dublin, CA",
  "Starbucks Castro Valley & Lake Chabot": "Castro Valley & Lake Chabot Castro Valley, CA",
  "Starbucks Newark & Jarvis": "Newark & Jarvis Newark, CA",
  "Starbucks N. Livermore & Portola": "N. Livermore & Portola Livermore, CA",
  "Starbucks Fremont Blvd & Nicolet": "Fremont Blvd & Nicolet Fremont, CA",
  "Starbucks Mowry & Fremont Blvd": "Mowry & Fremont Blvd Fremont, CA",
  "Starbucks Hwy 680 & Bernal": "Hwy 680 & Bernal Pleasanton, CA",
  "Starbucks Southfront & 580": "Southfront & 580 Livermore, CA",
  "Starbucks Fallon & 580": "Fallon & 580 Dublin, CA",
  "Starbucks Hopyard Rd & Stoneridge Dr": "Hopyard Rd & Stoneridge Dr Pleasanton, CA",
  "Starbucks Boscell & Auto Mall Pkwy": "Boscell & Auto Mall Pkwy Fremont, CA",
  "Starbucks Atlanta Hwy & Hunter Lane": "Atlanta Hwy & Hunter Lane Montgomery, AL",
  "Starbucks I-85 & Taylor Rd": "I-85 & Taylor Rd Montgomery, AL",
  "Starbucks Chantilly & Ryan Rd": "Chantilly & Ryan Rd Montgomery, AL",
};

assert.equal(Object.keys(expect).length, 16);
for (const [official, label] of Object.entries(expect)) {
  const row = byName.get(official);
  assert.ok(row, official);
  assert.equal(row.label, label, official);
  assert.equal(loneAmp(row.label), false, official + " " + row.label);
  for (const token of ["I-880", "580", "680"]) {
    if (official.includes(token)) assert.ok(row.label.includes(token), official + " drops " + token);
  }
}

const safeway = byName.get("Starbucks Safeway Dublin 1953");
const target = byName.get("Starbucks Target Dublin 2771");
assert.equal(safeway.label, "7499 Dublin Blvd Dublin, CA");
assert.equal(target.label, "2800 Dublin Blvd Dublin, CA");
assert.notEqual(safeway.label, target.label);

const hayward = byName.get("Starbucks Hesperian & A");
const targetHayward = byName.get("Starbucks Target Hayward 2185");
const livermore = byName.get("Starbucks San Francisco Premium Outlet M");
const tenth = byName.get("Starbucks 10th & L");
const terminal = byName.get("Starbucks SMF Pre-Sec Terminal A");
const avenue = byName.get("Starbucks Yucaipa & Avenue E");
const jay = byName.get("Jay C");
assert.equal(hayward.label, "20523 Hesperian Blvd Hayward, CA");
assert.equal(targetHayward.label, "19661 Hesperian Blvd Hayward, CA");
assert.equal(livermore.label, "Livermore Outlets Livermore, CA");
assert.equal(tenth.label, "10th & L Sacramento, CA");
assert.equal(terminal.label, "SMF Pre-Sec Terminal A Sacramento, CA");
assert.equal(avenue.label, "Yucaipa & Avenue E Yucaipa, CA");
assert.equal(jay.label, "Jay C Vincennes, IN");

const unique = byName.get("Starbucks Martinelli");
assert.equal(unique.label, "Martinelli Dublin, CA");
assert.equal(/\d/.test(unique.label), false, "an already-unique label does not gain a street number");

const byCity = new Map();
for (const row of rows) {
  const city = cityOf(row.address).toLowerCase();
  if (!byCity.has(city)) byCity.set(city, []);
  byCity.get(city).push(row.label);
}
for (const [city, labels] of byCity) {
  assert.equal(new Set(labels).size, labels.length, city + " labels are not unique");
}

console.log("dex279 location labels: " + Object.keys(expect).length + " place names kept whole; Dublin Blvd is " + safeway.label + " and " + target.label);
console.log("Hayward " + hayward.label);
console.log("Target Hayward " + targetHayward.label);
console.log("Livermore " + livermore.label);
console.log("kept " + tenth.label + " | " + terminal.label + " | " + avenue.label + " | " + jay.label);

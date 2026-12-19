// Számok kimondott magyar alakja. A szótagszámhoz és a felismert szöveg összevetéséhez kell.

const EGYES = ['', 'egy', 'kettő', 'három', 'négy', 'öt', 'hat', 'hét', 'nyolc', 'kilenc'];
const TIZES = ['', 'tíz', 'húsz', 'harminc', 'negyven', 'ötven', 'hatvan', 'hetven', 'nyolcvan', 'kilencven'];

/** @param {number} n 0–999 @param {boolean} elotag igaz, ha utána „ezer” vagy „millió” jön */
function szazAlatt(n, elotag) {
  let ki = '';
  const sz = Math.floor(n / 100);
  const t = Math.floor((n % 100) / 10);
  const e = n % 10;
  if (sz) ki += (sz === 1 ? '' : sz === 2 ? 'két' : EGYES[sz]) + 'száz';
  if (t === 1) ki += e ? 'tizen' : 'tíz';
  else if (t === 2) ki += e ? 'huszon' : 'húsz';
  else ki += TIZES[t];
  if (e) ki += e === 2 && elotag ? 'két' : EGYES[e];
  return ki;
}

/**
 * Tőszámnév: 2026 → „kétezerhuszonhat”. Kötőjel nélkül adja, mert csak hangzásra használjuk.
 * @param {number} n
 * @returns {string}
 */
export function szamSzoveg(n) {
  if (!Number.isFinite(n)) return '';
  if (n < 0) return 'mínusz' + szamSzoveg(-n);
  n = Math.floor(n);
  if (n === 0) return 'nulla';
  if (n >= 1e12) return String(n).split('').map((c) => szamSzoveg(Number(c))).join('');
  const reszek = [
    [1e9, 'milliárd'],
    [1e6, 'millió'],
    [1e3, 'ezer'],
  ];
  let ki = '';
  for (const [ertek, nev] of reszek) {
    const db = Math.floor(n / ertek);
    if (!db) continue;
    ki += (db === 1 && ertek === 1e3 ? '' : szazAlatt(db, true)) + nev;
    n %= ertek;
  }
  return ki + szazAlatt(n, false);
}

const SORSZAM_VEG = [
  ['nulla', 'nulladik'],
  ['egy', 'egyedik'],
  ['kettő', 'kettedik'],
  ['három', 'harmadik'],
  ['négy', 'negyedik'],
  ['öt', 'ötödik'],
  ['hat', 'hatodik'],
  ['hét', 'hetedik'],
  ['nyolc', 'nyolcadik'],
  ['kilenc', 'kilencedik'],
  ['tíz', 'tizedik'],
  ['húsz', 'huszadik'],
  ['harminc', 'harmincadik'],
  ['ven', 'venedik'],
  ['van', 'vanadik'],
  ['száz', 'századik'],
  ['ezer', 'ezredik'],
  ['millió', 'milliomodik'],
  ['milliárd', 'milliárdodik'],
];

/**
 * Sorszámnév: 19 → „tizenkilencedik”.
 * @param {number} n
 */
export function sorszamSzoveg(n) {
  if (n === 1) return 'első';
  if (n === 2) return 'második';
  const alap = szamSzoveg(n);
  for (const [veg, uj] of SORSZAM_VEG) {
    if (alap.endsWith(veg)) return alap.slice(0, -veg.length) + uj;
  }
  return alap + 'dik';
}

/**
 * Tizedes tört: („3”, „5”) → [„három”, „egész”, „öt”, „tized”].
 * @param {string} egesz
 * @param {string} tort
 */
export function tizedesSzavak(egesz, tort) {
  const nev = ['', 'tized', 'század', 'ezred'][tort.length];
  const ki = [szamSzoveg(Number(egesz)), 'egész'];
  if (nev) ki.push(szamSzoveg(Number(tort)), nev);
  else ki.push(...tort.split('').map((c) => szamSzoveg(Number(c))));
  return ki;
}

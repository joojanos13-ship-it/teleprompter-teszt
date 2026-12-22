// Melyik tempóprofil tartozik most a szöveghez?
import { feldolgoz } from '../script/words.js';
import { atlagProfil } from './profile.js';
import { atultet, javitott } from './correct.js';

/** Ennél hosszabb csend a próbában már gyanús: lehet, hogy a beszélő megakadt vagy újrakezdte a mondatot. */
export const GYANUS_CSEND = 1.8;

/**
 * Mit érdemes tudni a próbáról? A helyeket az ott kezdődő első néhány szó jelöli.
 * @param {import('./profile.js').Profil} profil @param {import('../script/words.js').Szo[]} szavak
 * @returns {{ujra: string[], csend: string[]}} ujra: innen kezdte újra; csend: ez előtt hallgatott sokáig
 */
export function probaJegyzet(profil, szavak) {
  const innen = (/** @type {number} */ i) => szavak.slice(i, i + 4).map((s) => s.nyers).join(' ') + (i + 4 < szavak.length ? '…' : '');
  /** @type {number[]} */ const kezdett = [...new Set(/** @type {any} */ (profil.meres)?.ujrakezdesek?.map((/** @type {{i:number}} */ u) => u.i) ?? [])];
  const csend = [];
  for (let i = 1; i < Math.min(szavak.length, profil.szavak.length); i++) {
    if (profil.szavak[i].start - profil.szavak[i - 1].end >= GYANUS_CSEND && !kezdett.includes(i)) csend.push(innen(i));
  }
  return { ujra: kezdett.sort((a, b) => a - b).map(innen), csend };
}

/**
 * @param {Pick<import('../storage/db.js').Iras, 'szoveg'|'proba'>} iras
 * @param {number} szotagMp tempó, ha még nem volt próba
 * @returns {{szoveg: import('../script/words.js').Szoveg, profil: import('./profile.js').Profil, allapot: 'nincs'|'friss'|'atirt'}}
 */
export function tempoterv(iras, szotagMp) {
  const szoveg = feldolgoz(iras.szoveg);
  if (!iras.proba) return { szoveg, profil: atlagProfil(szoveg.szavak, szotagMp), allapot: 'nincs' };
  const kesz = javitott(iras.proba.profil, iras.proba.javitas);
  const regi = feldolgoz(iras.proba.szoveg).szavak;
  const mond = (/** @type {import('../script/words.js').Szo[]} */ sz) => sz.map((s) => s.kimondott.join(' ')).join(' ');
  // Ha csak írásjel vagy jelzés változott, a próba továbbra is szóról szóra érvényes.
  if (regi.length === szoveg.szavak.length && mond(regi) === mond(szoveg.szavak)) return { szoveg, profil: kesz, allapot: 'friss' };
  if (!szoveg.szavak.length) return { szoveg, profil: { ...kesz, hossz: 0, szavak: [] }, allapot: 'atirt' };
  return { szoveg, profil: atultet(kesz, regi, szoveg.szavak), allapot: 'atirt' };
}

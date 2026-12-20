// Melyik tempóprofil tartozik most a szöveghez?
import { feldolgoz } from '../script/words.js';
import { atlagProfil } from './profile.js';
import { atultet, javitott } from './correct.js';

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

// Szöveg átvitele egy másik készülékre, szerver nélkül: egyetlen szövegfájlban, amelyet e-mailben,
// Messengeren vagy a Drive-on lehet átküldeni. A fájl eleje olvasható szöveg, így app nélkül is használható.
// A végén, egy jelölősor után jön a próba tempója. A próba hangja nem megy át, mert túl nagy lenne.
// Tiszta logika, képernyő nélkül.
import { feldolgoz } from '../script/words.js';

export const JELOLO = '### teleprompter-adat ###';
const VALTOZAT = 1;

/**
 * @typedef {Object} Atvitt
 * @property {string} [id]          az eredeti készüléken használt azonosító
 * @property {string} cim
 * @property {string} szoveg
 * @property {number} [modositva]
 * @property {import('./db.js').Proba} [proba]
 * @property {number} [tempo]
 */

/** @param {Pick<import('./db.js').Iras, 'id'|'cim'|'szoveg'|'modositva'|'proba'|'tempo'>} i @returns {string} a fájl tartalma */
export function csomag(i) {
  /** @type {Record<string, any>} */
  const adat = { app: 'teleprompter', v: VALTOZAT, id: i.id, cim: i.cim, szoveg: i.szoveg, modositva: i.modositva };
  if (i.proba) adat.proba = { profil: { forras: i.proba.profil.forras, hossz: i.proba.profil.hossz, szavak: i.proba.profil.szavak }, szoveg: i.proba.szoveg, mikor: i.proba.mikor, javitas: i.proba.javitas };
  if (i.tempo !== undefined && i.tempo !== 1) adat.tempo = i.tempo;
  const fej = i.cim.trim() ? i.cim.trim() + '\n\n' : '';
  return (
    fej + i.szoveg.trim() + '\n\n' +
    '-----\nEz a fájl a Teleprompter appból jött. Az appban a „Szöveg betöltése fájlból” gombbal lehet megnyitni.\n' +
    JELOLO + '\n' + JSON.stringify(adat) + '\n'
  );
}

/** A fájl neve a címből vagy az első szavakból. @param {string} cimke @returns {string} */
export function atvitelNev(cimke) {
  const alap = cimke
    .replace(/…$/, '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
    .trim();
  return (alap || 'szoveg') + '.txt';
}

const szam = (/** @type {any} */ x) => typeof x === 'number' && Number.isFinite(x);

/**
 * A próba csak akkor jön át, ha minden része rendben van, és a szavak száma egyezik a profiléval.
 * @param {any} p @returns {import('./db.js').Proba|undefined}
 */
function probaEllenorzes(p) {
  if (!p || typeof p.szoveg !== 'string' || !p.profil || !Array.isArray(p.profil.szavak)) return undefined;
  const sz = p.profil.szavak;
  if (!sz.every((/** @type {any} */ s) => s && szam(s.start) && szam(s.end) && s.end >= s.start)) return undefined;
  if (feldolgoz(p.szoveg).szavak.length !== sz.length || !szam(p.profil.hossz)) return undefined;
  const javitas = Array.isArray(p.javitas) ? p.javitas.filter((/** @type {any} */ j) => j && Number.isInteger(j.i) && j.i >= 0 && j.i < sz.length && szam(j.t)) : [];
  return {
    profil: { forras: ['hang', 'felismero', 'atlag'].includes(p.profil.forras) ? p.profil.forras : 'hang', hossz: p.profil.hossz, szavak: sz.map((/** @type {any} */ s) => ({ start: s.start, end: s.end })) },
    szoveg: p.szoveg,
    mikor: typeof p.mikor === 'string' ? p.mikor : new Date().toISOString(),
    javitas: javitas.map((/** @type {any} */ j) => ({ i: j.i, t: j.t })),
  };
}

/**
 * Egy betöltött fájl tartalma. Ha nem az appból jött, a teljes fájl lesz a szöveg, a fájl neve a cím.
 * @param {string} tartalom @param {string} [nev] a fájl neve
 * @returns {{adat: Atvitt, probaVolt: boolean, probaJo: boolean}|null} null, ha nincs benne szöveg
 */
export function kibont(tartalom, nev = '') {
  const t = tartalom.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const hol = t.lastIndexOf('\n' + JELOLO + '\n');
  if (hol >= 0) {
    /** @type {any} */ let a = null;
    try {
      // Az adat egyetlen sor. Ami utána jön (például egy e-mail aláírása), az nem számít.
      a = JSON.parse(t.slice(hol + JELOLO.length + 2).split('\n')[0]);
    } catch {
      a = null;
    }
    if (a && a.app === 'teleprompter' && typeof a.szoveg === 'string' && a.szoveg.trim()) {
      const proba = probaEllenorzes(a.proba);
      /** @type {Atvitt} */
      const adat = { cim: typeof a.cim === 'string' ? a.cim : '', szoveg: a.szoveg };
      if (typeof a.id === 'string' && /^[0-9a-z]{1,40}$/.test(a.id)) adat.id = a.id;
      if (szam(a.modositva)) adat.modositva = a.modositva;
      if (proba) adat.proba = proba;
      if (szam(a.tempo) && a.tempo >= 0.5 && a.tempo <= 2) adat.tempo = a.tempo;
      return { adat, probaVolt: !!a.proba, probaJo: !!proba };
    }
  }
  // Közönséges szövegfájl: ha az appból jött, de az adat sérült, a jelölősor előtti rész a szöveg.
  const szoveg = (hol >= 0 ? t.slice(0, hol).replace(/\n-----\n[^\n]*\n?$/, '') : t).trim();
  if (!szoveg) return null;
  const cim = nev.replace(/\.[^.]*$/, '').replace(/[_]+/g, ' ').trim();
  return { adat: { cim, szoveg }, probaVolt: false, probaJo: false };
}

/**
 * Milyen azonosítóval kerüljön a készülékre? Ha ugyanez a szöveg itt már megvan, az átküldött felülírja,
 * kivéve ha az itteni újabb: akkor külön szöveg lesz belőle, hogy semmi ne vesszen el.
 * @param {Atvitt} adat @param {{modositva:number}|undefined} itteni @param {() => string} ujId
 * @returns {{id: string, felulir: boolean}}
 */
export function hova(adat, itteni, ujId) {
  if (!adat.id) return { id: ujId(), felulir: false };
  if (!itteni) return { id: adat.id, felulir: false };
  if ((adat.modositva ?? 0) >= itteni.modositva) return { id: adat.id, felulir: true };
  return { id: ujId(), felulir: false };
}

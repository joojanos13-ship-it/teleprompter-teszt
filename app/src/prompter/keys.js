// Billentyűk és bluetooth-os lapozók. A lapozó a gép szemében billentyűzet: típustól függően
// PageDown/PageUp vagy nyíl, a vetítés indítása F5, a képernyő elsötétítése B vagy pont.

/** @typedef {'valt'|'elore'|'vissza'|'eleje'|'gyorsit'|'lassit'|'kilep'} Muvelet */

/** @type {Record<string, Muvelet>} */
const BILLENTYUK = {
  ' ': 'valt',
  enter: 'valt',
  b: 'valt',
  '.': 'valt',
  f5: 'valt',
  pagedown: 'elore',
  arrowright: 'elore',
  arrowdown: 'elore',
  pageup: 'vissza',
  arrowleft: 'vissza',
  arrowup: 'vissza',
  home: 'eleje',
  '+': 'gyorsit',
  '-': 'lassit',
  escape: 'kilep',
};

/** Nyomva tartva csak a lépkedés és a tempó ismétlődik. */
const ISMETELHETO = new Set(['elore', 'vissza', 'gyorsit', 'lassit']);

/** @param {{key:string, repeat?:boolean, ctrlKey?:boolean, altKey?:boolean, metaKey?:boolean}} e @returns {Muvelet|'semmi'|null}
 *  null: nem a prompter billentyűje; 'semmi': az, de most nincs teendő vele (nyomva tartják) */
export function billentyu(e) {
  if (e.ctrlKey || e.altKey || e.metaKey) return null;
  const m = BILLENTYUK[e.key.toLowerCase()] ?? null;
  return m && e.repeat && !ISMETELHETO.has(m) ? 'semmi' : m;
}

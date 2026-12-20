// Ítéletek és a másolható eredménylap. Képernyő nélküli, tesztelhető kód.

/** @typedef {import('../storage/store.js').Eredmeny} Eredmeny */

export const NEVEK = /** @type {const} */ ([
  ['t1a', 'T1 Videófelvétel, álló'],
  ['t1f', 'T1 Videófelvétel, fekvő'],
  ['t2', 'T2 Feltöltés Facebookra és Instagramra'],
  ['t3', 'T3 Tempóprofil hangfelvételből'],
  ['t4', 'T4 Tempóprofil beszédfelismerőből'],
  ['t5', 'T5 Szünetfigyelés felvétel közben'],
  ['t6', 'T6 Élő szókövetés'],
  ['t7', 'T7 Felvétel és felismerés egyszerre'],
  ['nez', 'Nézéspróba'],
]);

const KELL = {
  t1a: ['szinkron', 'irany', 'minoseg'],
  t1f: ['szinkron', 'irany', 'minoseg'],
  t2: ['facebook', 'instagram'],
  t3: ['sor'],
  t4: ['sor'],
  t5: ['megall', 'nemteves'],
  t6: ['lemarad', 'visszatalal'],
};

/**
 * @param {string} id
 * @param {Record<string, Eredmeny>} mind
 * @returns {['jo'|'rossz'|'hianyos'|'ures'|'info', string]}
 */
export function itelet(id, mind) {
  const e = mind[id];
  if (!e || (!e.sorok.length && !Object.keys(e.valaszok).length)) return ['ures', 'Még nincs kész'];
  if (id === 't7') return ['info', e.kov || 'Lefutott'];
  if (id === 'nez') {
    const n = [['Álló', e.valaszok.nezallo], ['Fekvő', e.valaszok.nezfekvo]].filter(([, x]) => x && x !== 'kihagyva');
    if (!n.length) return ['hianyos', 'Válaszolj a kérdésekre'];
    return ['info', n.map(([a, x]) => `${a}: ${/** @type {any} */ (VALASZ)[x]}`).join(', ')];
  }
  const v = /** @type {any} */ (KELL)[id].map((/** @type {string} */ k) => e.valaszok[k]);
  if (v.some((/** @type {string} */ x) => x === 'nem' || x === 'atalakitas')) return ['rossz', 'Nem felelt meg'];
  if (v.every((/** @type {string} */ x) => x === 'igen')) return ['jo', 'Megfelelt'];
  return ['hianyos', 'Válaszolj a kérdésekre'];
}

/** A terv döntési szabályai szerinti javaslat. @param {Record<string, Eredmeny>} mind @returns {string[]} */
export function javaslat(mind) {
  const a = (/** @type {string} */ id) => itelet(id, mind)[0];
  const t1 = a('t1a') === 'rossz' || a('t1f') === 'rossz' ? 'rossz' : a('t1a') === 'jo' && a('t1f') === 'jo' ? 'jo' : 'hianyos';
  const ki = [];
  if (t1 === 'rossz' || a('t2') === 'rossz') {
    ki.push('T1 vagy T2 nem elég jó: megállunk, és választani kell (elfogadható / csak két képernyős mód / androidos app).');
  } else if (t1 === 'jo' && a('t2') === 'jo' && a('t5') === 'jo' && (a('t3') === 'jo' || a('t4') === 'jo')) {
    ki.push('T1, T2, T5 és a tempóprofil megfelelt: jöhet az 1. fázis.');
  }
  if (a('t3') === 'rossz' && a('t4') === 'rossz') ki.push('T3 és T4 is gyenge: a soronkénti koppintás lesz az alap tempóbeállítás.');
  if (a('t5') === 'rossz') ki.push('T5 nem felelt meg: a szünetfigyelésről az 1. fázis előtt dönteni kell.');
  if (a('t6') === 'rossz') ki.push('T6 nem elég jó: a két képernyős mód is tempóprofillal megy.');
  if (!ki.length) ki.push('Még nincs elég eredmény a döntéshez.');
  return ki;
}

const VALASZ = {
  igen: 'igen',
  nem: 'NEM',
  atalakitas: 'ÁTALAKÍTÁST KÉRT',
  kihagyva: 'nem próbálta',
  nemzavaro: 'nem zavaró',
  kicsit: 'kicsit látszik',
  nagyon: 'nagyon látszik',
};
const KERDES = {
  szinkron: 'Hang és kép szinkronban',
  irany: 'Jó irányban áll, nem torz, nem vágott',
  minoseg: 'Posztolható minőség',
  facebook: 'Facebook elfogadta',
  instagram: 'Instagram elfogadta',
  sor: 'Legfeljebb 1 sor eltérés',
  megall: '1 mp-en belül megállt',
  nemteves: 'Beszéd közben nem állt le',
  lemarad: 'Legfeljebb 1 sor lemaradás',
  visszatalal: 'Improvizáció után visszatalált',
  nezallo: 'Álló videón látszik az olvasás',
  nezfekvo: 'Fekvő videón látszik az olvasás',
  olvashato: 'Kényelmesen olvasható volt',
};

/**
 * @param {Record<string, Eredmeny>} mind
 * @param {[string, string][]} eszkoz
 * @param {string} mikor
 */
export function eredmenylap(mind, eszkoz, mikor) {
  const ki = ['TELEPROMPTER – 0. FÁZIS EREDMÉNYLAP', 'Készült: ' + mikor, '', '== Készülék =='];
  for (const [k, v] of eszkoz) ki.push(`${k}: ${v}`);
  for (const [id, nev] of NEVEK) {
    const e = mind[id];
    const [allapot, szoveg] = itelet(id, mind);
    ki.push('', `== ${nev}: ${allapot === 'ures' ? 'nem futott' : szoveg.toUpperCase()} ==`);
    if (!e) continue;
    if (e.mikor) ki.push('Mérés ideje: ' + e.mikor);
    for (const [k, v] of e.sorok) ki.push(`${k}: ${v}`);
    for (const [k, v] of Object.entries(e.valaszok)) {
      ki.push(`Válasz – ${/** @type {any} */ (KERDES)[k] || k}: ${/** @type {any} */ (VALASZ)[v] || v}`);
    }
    if (e.megj) ki.push('Megjegyzés: ' + e.megj);
  }
  ki.push('', '== Javaslat a terv szabályai szerint ==', ...javaslat(mind), '', '(Eredménylap vége)');
  return ki.join('\n');
}

// A tempóprofil kézi javítása, és átvitele egy később átírt szövegre.
import { szoIndex } from './profile.js';

/**
 * @typedef {import('./profile.js').Profil} Profil
 * @typedef {import('../script/words.js').Szo} Szo
 * @typedef {{i:number, t:number}} Pont  az i. szó a hangban a t időpontban kezdődik
 */

/** Ennyivel a hallás után koppintunk. */
export const REAKCIO = 0.3;

/**
 * A megadott szavakat a megadott időre teszi, a környezetüket pedig arányosan utánuk húzza.
 * A javítástól távolabbi részek a helyükön maradnak, mert ott a profil valószínűleg jó volt.
 * @param {Profil} profil az eredeti, javítatlan profil
 * @param {Pont[]} pontok
 * @returns {Profil}
 */
export function javitott(profil, pontok) {
  const sz = profil.szavak;
  const n = sz.length;
  // Azonos vagy ellentmondó javításból a későbbi érvényes.
  /** @type {Pont[]} */ let jo = [];
  for (const p of pontok) {
    jo = jo.filter((x) => (x.i < p.i && x.t < p.t) || (x.i > p.i && x.t > p.t));
    jo.push(p);
  }
  if (!jo.length) return profil;
  jo.sort((a, b) => a.i - b.i);

  // Töréspontok: régi idő → új idő. A javítás hatása a két oldalán, néhány másodperc alatt fut ki.
  /** @type {[number, number][]} */ const torve = [];
  const hatas = jo.map((p) => {
    const regi = sz[p.i].start;
    const tav = Math.max(3, Math.abs(p.t - regi) * 3);
    return { regi, uj: p.t, eleje: Math.max(0, regi - tav), vege: regi + tav };
  });
  hatas.forEach((h, k) => {
    // Két közeli javítás között nincs érintetlen rész, ott egyenesen megy át egyikből a másikba.
    if (h.eleje < h.regi && (!k || h.eleje > hatas[k - 1].vege)) torve.push([h.eleje, h.eleje]);
    torve.push([h.regi, h.uj]);
    if (k === hatas.length - 1 || h.vege < hatas[k + 1].eleje) torve.push([h.vege, h.vege]);
  });
  const at = (/** @type {number} */ t) => {
    const e = torve[0];
    const v = torve[torve.length - 1];
    if (t <= e[0]) return t + (e[1] - e[0]);
    if (t >= v[0]) return t + (v[1] - v[0]);
    let k = 0;
    while (torve[k + 1][0] < t) k++;
    const [a, aa] = torve[k];
    const [b, bb] = torve[k + 1];
    return aa + ((t - a) / (b - a)) * (bb - aa);
  };
  let elozo = 0;
  const szavak = sz.map((s) => {
    const start = Math.max(elozo, at(s.start));
    const end = Math.max(start + 0.01, at(s.end));
    elozo = end;
    return { start, end };
  });
  return { ...profil, hossz: Math.max(profil.hossz, szavak[n - 1].end), szavak };
}

/**
 * Jó helyen járt-e a kiemelés, amikor a t időpontban az i. szóra koppintott? A reakcióidő miatt a nemrég
 * kiemelt szavak is jók, és egy szó eltérés nem számít.
 * @param {Profil} p @param {number} i @param {number} t
 */
export const helyenVan = (p, i, t) => i >= szoIndex(p, t - 2 * REAKCIO) - 1 && i <= szoIndex(p, t) + 1;

/**
 * Ha a szöveget a próba után átírták: a változatlan eleje és vége megtartja a próba tempóját és szüneteit,
 * a közte lévő új rész a próba átlagos tempóját kapja.
 * @param {Profil} profil
 * @param {Szo[]} regi a próbakor érvényes szavak
 * @param {Szo[]} uj
 * @returns {Profil}
 */
export function atultet(profil, regi, uj) {
  const azonos = (/** @type {Szo} */ a, /** @type {Szo} */ b) => a.kimondott.join() === b.kimondott.join();
  const min = Math.min(regi.length, uj.length);
  let eleje = 0;
  while (eleje < min && azonos(regi[eleje], uj[eleje])) eleje++;
  let vege = 0;
  while (vege < min - eleje && azonos(regi[regi.length - 1 - vege], uj[uj.length - 1 - vege])) vege++;

  const SZUNET = [0, 0.2, 0.5, 0.8];
  const p = profil.szavak;
  const szotag = regi.reduce((o, s) => o + s.szotag, 0);
  const beszed = p.reduce((o, s) => o + s.end - s.start, 0);
  const egySzotag = beszed / szotag;

  /** @type {{start:number, end:number}[]} */ const ki = p.slice(0, eleje).map((s) => ({ ...s }));
  let t = eleje ? p[eleje - 1].end + SZUNET[uj[eleje - 1].szunet] : p[0].start;
  for (let i = eleje; i < uj.length - vege; i++) {
    const end = t + uj[i].szotag * egySzotag;
    ki.push({ start: t, end });
    t = end + SZUNET[uj[i].szunet];
  }
  if (vege) {
    const tol = t - p[p.length - vege].start;
    for (const s of p.slice(-vege)) ki.push({ start: s.start + tol, end: s.end + tol });
  }
  return { ...profil, hossz: ki[ki.length - 1].end + 0.5, szavak: ki };
}

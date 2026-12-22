// Tempóprofil: minden szóhoz kezdő és záró idő.

/**
 * @typedef {{start:number, end:number}} SzoIdo
 * @typedef {Object} Profil
 * @property {'hang'|'felismero'|'atlag'} forras
 * @property {number} hossz       másodperc
 * @property {SzoIdo[]} szavak
 * @property {Object} [meres]     kiegészítő számok az eredménylaphoz
 */

/**
 * Próba nélküli profil átlagos tempóval.
 * @param {import('../script/words.js').Szo[]} szavak
 * @param {number} [szotagMp] szótag másodpercenként
 * @returns {Profil}
 */
export function atlagProfil(szavak, szotagMp = 5.2) {
  const SZUNET = [0, 0.2, 0.5, 0.8];
  let t = 0.3;
  const idok = szavak.map((s) => {
    const start = t;
    const end = start + s.szotag / szotagMp;
    t = end + SZUNET[s.szunet];
    return { start, end };
  });
  return { forras: 'atlag', hossz: t, szavak: idok };
}

/**
 * Hol tart a profil a t időpontban? Az egész rész a szó sorszáma, a tört a szón belüli hely.
 * Szünetben az előző szó végén áll (i + 1, de a következő szó még nem kezdődött el).
 * @param {Profil} p
 * @param {number} t
 */
export function helyzet(p, t) {
  const sz = p.szavak;
  if (!sz.length || t <= sz[0].start) return 0;
  let a = 0;
  let b = sz.length - 1;
  while (a < b) {
    const k = (a + b + 1) >> 1;
    if (sz[k].start <= t) a = k;
    else b = k - 1;
  }
  const { start, end } = sz[a];
  return a + (end > start ? Math.min(1, (t - start) / (end - start)) : 1);
}

/** A t időpontban kiemelendő szó sorszáma. @param {Profil} p @param {number} t */
export function szoIndex(p, t) {
  const h = helyzet(p, t);
  const i = Math.floor(h);
  return Math.max(0, Math.min(p.szavak.length - 1, h === i && i > 0 && t < (p.szavak[i]?.start ?? Infinity) ? i - 1 : i));
}

/**
 * A t időpont szünetbe esik-e? Ha igen, melyik szó következik utána.
 * @param {Profil} p @param {number} t @param {number} [minSzunet]
 */
export function szunetben(p, t, minSzunet = 0.25) {
  const i = szoIndex(p, t);
  const kov = p.szavak[i + 1];
  const e = p.szavak[i];
  if (!e || !kov || t < e.end || t >= kov.start || kov.start - e.end < minSzunet) return null;
  return { vege: kov.start, hossz: kov.start - e.end, kov: i + 1 };
}

/**
 * Felvételhez: a próba túl hosszú szünetei (elakadás, kihagyott baki) lerövidülnek. Ha a beszélő tényleg
 * hosszan hallgat, a szünetfigyelés úgyis megvárja. A visszajátszáshoz az eredeti profil kell, mert az a hanghoz tartozik.
 * @param {Profil} p @param {number} [max] a leghosszabb megmaradó szünet (mp)
 * @returns {Profil}
 */
export function rovidSzunetekkel(p, max = 1.2) {
  if (!p.szavak.length) return p;
  let tol = Math.max(0, p.szavak[0].start - max);
  let elozo = p.szavak[0].start;
  const szavak = p.szavak.map((s) => {
    tol += Math.max(0, s.start - elozo - max);
    elozo = s.end;
    return { start: s.start - tol, end: s.end - tol };
  });
  const vege = szavak[szavak.length - 1].end;
  return { ...p, hossz: vege + Math.min(max, Math.max(0, p.hossz - elozo)), szavak };
}

/** Egyenes arányban másik hanghoz nyújtja a profilt (az első szó elejétől az utolsó szó végéig).
 * @param {Profil} p @param {number} ujEleje @param {number} ujVege @returns {Profil} */
export function nyujtott(p, ujEleje, ujVege) {
  const e = p.szavak[0].start;
  const v = p.szavak[p.szavak.length - 1].end;
  const ar = (ujVege - ujEleje) / Math.max(0.001, v - e);
  const at = (/** @type {number} */ t) => ujEleje + (t - e) * ar;
  return { ...p, hossz: ujVege, szavak: p.szavak.map((s) => ({ start: at(s.start), end: at(s.end) })) };
}

/** Két profil eltérése szavanként (mp): átlag és legnagyobb. @param {Profil} a @param {Profil} b */
export function profilElteres(a, b) {
  const d = a.szavak.map((s, i) => Math.abs(s.start - b.szavak[i].start));
  return { atlag: d.reduce((o, x) => o + x, 0) / d.length, legnagyobb: Math.max(...d) };
}

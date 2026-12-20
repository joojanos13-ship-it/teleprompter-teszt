// A Chrome darabokban írja az MP4-et (moof + mdat párok), és a fájl elején nem a valódi hossz áll. Emiatt a Galéria
// 1 mp-esnek mutatja a videót. Itt rendes, egybefüggő MP4 lesz belőle: elöl a teljes tartalomjegyzék, utána a kép és a hang
// változatlanul. Nincs újratömörítés, és a videót nem kell a memóriába olvasni.

/**
 * @typedef {{tipus:string, kezd:number, adat:number, veg:number}} Doboz  a kezd a fejléc, az adat a tartalom helye
 * @typedef {Object} Sav
 * @property {number} id
 * @property {Doboz} trak
 * @property {number} egyseg          időegység másodpercenként
 * @property {number|null} kezdet     az első minta ideje
 * @property {number} ido             az eddigi minták vége
 * @property {number[]} hosszak
 * @property {number[]} meretek
 * @property {number[]} kulcsok       kulcskockák sorszáma, 1-től
 * @property {{resz:number, db:number}[]} tombok  összefüggő mintasorok
 */

const nev = (/** @type {DataView} */ d, /** @type {number} */ o) =>
  String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3));

/** @param {DataView} d @param {number} o @returns {{tipus:string, fej:number, meret:number}} */
function fejlec(d, o) {
  const m = d.getUint32(o);
  return m === 1 ? { tipus: nev(d, o + 4), fej: 16, meret: Number(d.getBigUint64(o + 8)) } : { tipus: nev(d, o + 4), fej: 8, meret: m };
}

/** @param {DataView} d @param {number} tol @param {number} ig @returns {Doboz[]} */
export function dobozok(d, tol = 0, ig = d.byteLength) {
  const ki = [];
  for (let o = tol; o + 8 <= ig; ) {
    const { tipus, fej, meret } = fejlec(d, o);
    if (meret < fej || o + meret > ig) throw new Error('hibás doboz: ' + tipus);
    ki.push({ tipus, kezd: o, adat: o + fej, veg: o + meret });
    o += meret;
  }
  return ki;
}

const gyerek = (/** @type {DataView} */ d, /** @type {Doboz} */ b, /** @type {string} */ tipus) => {
  const t = dobozok(d, b.adat, b.veg).find((x) => x.tipus === tipus);
  if (!t) throw new Error('hiányzik: ' + tipus);
  return t;
};

/** @param {string} tipus @param {...(Uint8Array|number[])} tartalom  a számtömb 32 bites számokat jelent */
export function doboz(tipus, ...tartalom) {
  const r = tartalom.map((t) => {
    if (t instanceof Uint8Array) return t;
    const b = new Uint8Array(t.length * 4);
    const d = new DataView(b.buffer);
    t.forEach((x, i) => d.setUint32(i * 4, x));
    return b;
  });
  const ki = new Uint8Array(8 + r.reduce((o, x) => o + x.length, 0));
  new DataView(ki.buffer).setUint32(0, ki.length);
  for (let i = 0; i < 4; i++) ki[4 + i] = tipus.charCodeAt(i);
  let o = 8;
  for (const x of r) {
    ki.set(x, o);
    o += x.length;
  }
  return ki;
}

/** Egymás utáni azonos értékek összevonása: [db, érték] párok. @param {number[]} t */
function sorozat(t) {
  /** @type {[number, number][]} */ const ki = [];
  for (const x of t) {
    const u = ki[ki.length - 1];
    if (u && u[1] === x) u[0]++;
    else ki.push([1, x]);
  }
  return ki;
}

/**
 * Egy moof mintáinak felvétele a sávokhoz.
 * @param {DataView} d @param {number} eltolas  a moof helye a fájlban
 * @param {Map<number, Sav>} savok @param {Map<number, number[]>} trex @param {{tol:number, ig:number}[]} reszek
 */
function moofOlvas(d, eltolas, savok, trex, reszek) {
  for (const traf of dobozok(d, 8).filter((b) => b.tipus === 'traf')) {
    const tfhd = gyerek(d, traf, 'tfhd');
    const jel = d.getUint32(tfhd.adat) & 0xffffff;
    const sav = savok.get(d.getUint32(tfhd.adat + 4));
    if (!sav) throw new Error('ismeretlen sáv');
    const alap = trex.get(sav.id) || [1, 0, 0, 0];
    let o = tfhd.adat + 8;
    const kov = () => d.getUint32((o += 4) - 4);
    let bazis = eltolas;
    if (jel & 1) {
      bazis = Number(d.getBigUint64(o));
      o += 8;
    } else if (!(jel & 0x20000)) throw new Error('ismeretlen kezdőpont');
    if ((jel & 2 ? kov() : alap[0]) !== 1) throw new Error('változó formátum');
    const alapHossz = jel & 8 ? kov() : alap[1];
    const alapMeret = jel & 16 ? kov() : alap[2];
    const alapJel = jel & 32 ? kov() : alap[3];

    // Ha a darabban ennek a sávnak nincs mintája, az ideje sem érvényes.
    const trunok = dobozok(d, traf.adat, traf.veg).filter((b) => b.tipus === 'trun');
    if (!trunok.some((b) => d.getUint32(b.adat + 4))) continue;

    const tfdt = gyerek(d, traf, 'tfdt');
    const ido = d.getUint8(tfdt.adat) ? Number(d.getBigUint64(tfdt.adat + 4)) : d.getUint32(tfdt.adat + 4);
    if (sav.kezdet === null) sav.kezdet = sav.ido = ido;
    else if (ido !== sav.ido) {
      // Az előző darab utolsó mintájának hossza csak becslés volt: a következő darab kezdete a pontos.
      const u = sav.hosszak.length - 1;
      const uj = Math.max(0, sav.hosszak[u] + ido - sav.ido);
      sav.ido += uj - sav.hosszak[u];
      sav.hosszak[u] = uj;
    }

    for (const trun of trunok) {
      const tj = d.getUint32(trun.adat) & 0xffffff;
      const db = d.getUint32(trun.adat + 4);
      if (!(tj & 1) || tj & 0x800) throw new Error('nem támogatott mintasor');
      o = trun.adat + 8;
      const tol = bazis + d.getInt32(o);
      o += 4;
      const elsoJel = tj & 4 ? kov() : null;
      let ig = tol;
      for (let i = 0; i < db; i++) {
        const hossz = tj & 0x100 ? kov() : alapHossz;
        const meret = tj & 0x200 ? kov() : alapMeret;
        const sajat = tj & 0x400 ? kov() : alapJel;
        sav.hosszak.push(hossz);
        sav.meretek.push(meret);
        sav.ido += hossz;
        ig += meret;
        if (!((i === 0 && elsoJel !== null ? elsoJel : sajat) & 0x10000)) sav.kulcsok.push(sav.meretek.length);
      }
      if (db) {
        sav.tombok.push({ resz: reszek.length, db });
        reszek.push({ tol, ig });
      }
    }
  }
}

/** Fejlécdoboz másolata a valódi hosszal. @param {DataView} d @param {Doboz} b @param {number} hely0 @param {number} hely1 a hossz helye a 0-s és az 1-es változatban @param {number} hossz */
function hosszal(d, b, hely0, hely1, hossz) {
  const m = new Uint8Array(d.buffer.slice(d.byteOffset + b.kezd, d.byteOffset + b.veg));
  const v = new DataView(m.buffer);
  hosszIr(v, b.adat - b.kezd, hely0, hely1, hossz);
  return m;
}

/** @param {DataView} v @param {number} a a tartalom kezdete @param {number} hely0 @param {number} hely1 @param {number} hossz */
function hosszIr(v, a, hely0, hely1, hossz) {
  if (v.getUint8(a)) v.setBigUint64(a + hely1, BigInt(hossz));
  else v.setUint32(a + hely0, hossz);
}

/**
 * @param {Blob} blob @param {number} hossz  a felvétel mért hossza (mp), tartaléknak
 * @returns {Promise<{fajl: Blob, jelentes: string}>} a jelentés a videó oldalán látszik, hogy telefonon is kiderüljön, mi történt
 */
export async function egybeMp4(blob, hossz) {
  try {
    return (await epit(blob)) || { fajl: blob, jelentes: 'eredeti, nem kellett átrendezni' };
  } catch (/** @type {any} */ h) {
    console.warn('Az MP4 átrendezése nem sikerült.', h);
    const ok = h?.message || String(h);
    const fajl = await hosszJavit(blob, hossz).catch(() => null);
    return fajl ? { fajl, jelentes: `csak a hossz javítva (${ok})` } : { fajl: blob, jelentes: `eredeti (${ok})` };
  }
}

/** Tartalék: a darabolt fájl elejére beírja a hosszt. @param {Blob} blob @param {number} hossz @returns {Promise<Blob|null>} */
async function hosszJavit(blob, hossz) {
  for (let o = 0; o + 8 <= blob.size; ) {
    const f = fejlec(new DataView(await blob.slice(o, o + 16).arrayBuffer()), 0);
    if (f.meret < f.fej || o + f.meret > blob.size) return null;
    if (f.tipus === 'moov') {
      const d = new DataView(await blob.slice(o, o + f.meret).arrayBuffer());
      const egyseg = (/** @type {Doboz} */ b) => d.getUint32(b.adat + (d.getUint8(b.adat) ? 20 : 12));
      const benne = dobozok(d, f.fej);
      const mvhd = benne.find((b) => b.tipus === 'mvhd');
      if (!mvhd) return null;
      const film = Math.round(hossz * egyseg(mvhd));
      hosszIr(d, mvhd.adat, 16, 24, film);
      for (const trak of benne.filter((b) => b.tipus === 'trak')) {
        hosszIr(d, gyerek(d, trak, 'tkhd').adat, 20, 28, film);
        const mdhd = gyerek(d, gyerek(d, trak, 'mdia'), 'mdhd');
        hosszIr(d, mdhd.adat, 16, 24, Math.round(hossz * egyseg(mdhd)));
      }
      return new Blob([blob.slice(0, o), d, blob.slice(o + f.meret)], { type: blob.type });
    }
    o += f.meret;
  }
  return null;
}

/** @param {Blob} blob @returns {Promise<{fajl: Blob, jelentes: string}|null>} */
async function epit(blob) {
  const olvas = async (/** @type {number} */ tol, /** @type {number} */ ig) => new DataView(await blob.slice(tol, ig).arrayBuffer());
  /** @type {DataView|null} */ let ftyp = null;
  /** @type {DataView|null} */ let moov = null;
  /** @type {Map<number, Sav>} */ const savok = new Map();
  /** @type {Map<number, number[]>} */ const trex = new Map();
  /** @type {{tol:number, ig:number}[]} */ const reszek = [];
  /** @type {{d:DataView, o:number}|null} */ let moof = null;

  for (let o = 0; o + 8 <= blob.size; ) {
    const f = fejlec(await olvas(o, Math.min(blob.size, o + 16)), 0);
    // Megszakadt felvétel: a befejezetlen darab kimarad.
    if (f.meret < f.fej || o + f.meret > blob.size) break;
    if (f.tipus === 'ftyp') ftyp = await olvas(o, o + f.meret);
    else if (f.tipus === 'moov') {
      moov = await olvas(o, o + f.meret);
      const d = moov;
      for (const b of dobozok(d, 8)) {
        if (b.tipus === 'trak') {
          const tkhd = gyerek(d, b, 'tkhd');
          const mdhd = gyerek(d, gyerek(d, b, 'mdia'), 'mdhd');
          const id = d.getUint32(tkhd.adat + (d.getUint8(tkhd.adat) ? 20 : 12));
          const egyseg = d.getUint32(mdhd.adat + (d.getUint8(mdhd.adat) ? 20 : 12));
          savok.set(id, { id, trak: b, egyseg, kezdet: null, ido: 0, hosszak: [], meretek: [], kulcsok: [], tombok: [] });
        } else if (b.tipus === 'mvex') {
          for (const t of dobozok(d, b.adat, b.veg)) {
            if (t.tipus === 'trex') trex.set(d.getUint32(t.adat + 4), [8, 12, 16, 20].map((h) => d.getUint32(t.adat + h)));
          }
        }
      }
    } else if (f.tipus === 'moof') moof = { d: await olvas(o, o + f.meret), o };
    else if (f.tipus === 'mdat' && moof) {
      moofOlvas(moof.d, moof.o, savok, trex, reszek);
      moof = null;
    }
    o += f.meret;
  }
  if (!ftyp || !moov || !reszek.length) return null;

  const d = moov;
  const bajt = (/** @type {Doboz} */ b) => new Uint8Array(d.buffer, b.kezd, b.veg - b.kezd);
  const moovDobozok = dobozok(d, 8);
  const mvhd = moovDobozok.find((b) => b.tipus === 'mvhd');
  if (!mvhd) return null;
  const filmEgyseg = d.getUint32(mvhd.adat + (d.getUint8(mvhd.adat) ? 20 : 12));
  const filmIdo = (/** @type {number} */ t, /** @type {Sav} */ s) => Math.round((t / s.egyseg) * filmEgyseg);
  const vannak = [...savok.values()].filter((s) => s.meretek.length);
  const elsoKezdet = Math.min(...vannak.map((s) => /** @type {number} */ (s.kezdet) / s.egyseg));
  const keses = (/** @type {Sav} */ s) => Math.round((/** @type {number} */ (s.kezdet) / s.egyseg - elsoKezdet) * filmEgyseg);
  const media = (/** @type {Sav} */ s) => s.ido - /** @type {number} */ (s.kezdet);

  /** @param {Sav} s @param {number[]} helyek a részek helye az új fájlban */
  const trakEpit = (s, helyek) => {
    const mdia = gyerek(d, s.trak, 'mdia');
    const minf = gyerek(d, mdia, 'minf');
    const stbl = gyerek(d, minf, 'stbl');
    const hosszak = sorozat(s.hosszak);
    /** @type {number[]} */ const stsc = [];
    s.tombok.forEach((t, i) => {
      if (!i || s.tombok[i - 1].db !== t.db) stsc.push(i + 1, t.db, 1);
    });
    const filmHossz = filmIdo(media(s), s);
    const k = keses(s);
    const tablak = doboz(
      'stbl',
      bajt(gyerek(d, stbl, 'stsd')),
      doboz('stts', [0, hosszak.length, ...hosszak.flat()]),
      ...(s.kulcsok.length < s.meretek.length ? [doboz('stss', [0, s.kulcsok.length, ...s.kulcsok])] : []),
      doboz('stsc', [0, stsc.length / 3, ...stsc]),
      doboz('stsz', [0, 0, s.meretek.length, ...s.meretek]),
      doboz('stco', [0, s.tombok.length, ...s.tombok.map((t) => helyek[t.resz])]),
    );
    const ujMinf = doboz('minf', ...dobozok(d, minf.adat, minf.veg).map((b) => (b.tipus === 'stbl' ? tablak : bajt(b))));
    const ujMdia = doboz(
      'mdia',
      ...dobozok(d, mdia.adat, mdia.veg).map((b) =>
        b.tipus === 'minf' ? ujMinf : b.tipus === 'mdhd' ? hosszal(d, b, 16, 24, media(s)) : bajt(b),
      ),
    );
    return doboz(
      'trak',
      hosszal(d, gyerek(d, s.trak, 'tkhd'), 20, 28, filmHossz + k),
      // Ha az egyik sáv később indul, azt üres kezdéssel kell jelezni, különben elcsúszna a hang.
      ...(k ? [doboz('edts', doboz('elst', [0, 2, k, 0xffffffff, 0x10000, filmHossz, 0, 0x10000]))] : []),
      ujMdia,
    );
  };
  const teljes = Math.max(...vannak.map((s) => keses(s) + filmIdo(media(s), s)));
  const moovEpit = (/** @type {number[]} */ helyek) =>
    doboz(
      'moov',
      hosszal(d, mvhd, 16, 24, teljes),
      ...vannak.map((s) => trakEpit(s, helyek)),
      ...moovDobozok.filter((b) => !['mvhd', 'trak', 'mvex'].includes(b.tipus)).map(bajt),
    );

  // A tartalomjegyzék mérete nem függ a helyektől, ezért előbb nullákkal építjük fel.
  const ossz = reszek.reduce((x, r) => x + r.ig - r.tol, 0);
  let hely = ftyp.byteLength + moovEpit(reszek.map(() => 0)).length + 8;
  if (hely + ossz >= 2 ** 32) return null;
  const helyek = reszek.map((r) => (hely += r.ig - r.tol) - (r.ig - r.tol));
  const mdat = doboz('mdat');
  new DataView(mdat.buffer).setUint32(0, 8 + ossz);
  const savHosszak = vannak.map((s) => (media(s) / s.egyseg).toFixed(1)).join(' és ');
  return {
    fajl: new Blob([ftyp, moovEpit(helyek), mdat, ...reszek.map((r) => blob.slice(r.tol, r.ig))], { type: blob.type }),
    jelentes: `átrendezve, ${(teljes / filmEgyseg).toFixed(1)} mp (a sávok ${savHosszak} mp)`,
  };
}

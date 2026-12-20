// Minden a készüléken marad, az IndexedDB-ben: szövegek, próbák hangja, videók.
// A videó másodpercenként, darabokban kerül ide, ezért megszakadásnál sem vész el.
import { egybeMp4 } from '../recorder/mp4.js';

/**
 * @typedef {Object} Proba
 * @property {import('../tempo/profile.js').Profil} profil
 * @property {string} szoveg    a próbakor érvényes szöveg
 * @property {string} mikor     ISO időpont
 * @property {{i:number, t:number}[]} javitas  kézi javítások a profilhoz képest
 *
 * @typedef {Object} Iras
 * @property {string} id
 * @property {string} cim
 * @property {string} szoveg
 * @property {number} modositva
 * @property {Proba} [proba]
 * @property {number} [tempo]   a felvételnél kézzel beállított tempó (1 = a próba tempója)
 *
 * @typedef {Object} Video
 * @property {string} id
 * @property {string} irasId
 * @property {string} cim
 * @property {number} kezdet
 * @property {'allo'|'fekvo'} allas
 * @property {string} tipus     MIME-típus
 * @property {'folyamatban'|'kesz'|'megszakadt'} allapot
 * @property {number} hossz     másodperc
 * @property {number} meret     bájt
 * @property {string} [ok]      miért ért véget
 * @property {boolean} [mentve] elindította-e már a mentést vagy a megosztást
 * @property {import('../tempo/subtitles.js').FeliratAdat} [felirat] a felirathoz mért hangerő
 */

/** @type {Promise<IDBDatabase>|null} */ let nyitva = null;

function adatbazis() {
  nyitva ??= new Promise((ok, hiba) => {
    const ny = indexedDB.open('teleprompter', 1);
    ny.onupgradeneeded = () => {
      const db = ny.result;
      db.createObjectStore('irasok', { keyPath: 'id' });
      db.createObjectStore('hangok');
      db.createObjectStore('videok', { keyPath: 'id' });
      db.createObjectStore('darabok');
    };
    ny.onsuccess = () => {
      const db = ny.result;
      db.onversionchange = () => db.close();
      db.onclose = () => (nyitva = null);
      ok(db);
    };
    ny.onerror = () => {
      nyitva = null;
      hiba(ny.error);
    };
  });
  return nyitva;
}

/**
 * @template T
 * @param {string|string[]} tarak @param {IDBTransactionMode} mod
 * @param {(t: (nev:string) => IDBObjectStore) => IDBRequest<T>|void} fn
 * @returns {Promise<T>}
 */
async function muvelet(tarak, mod, fn) {
  const db = await adatbazis();
  return new Promise((ok, hiba) => {
    const tr = db.transaction(tarak, mod);
    const k = fn((nev) => tr.objectStore(nev));
    tr.oncomplete = () => ok(/** @type {any} */ (k ? k.result : undefined));
    tr.onabort = () => hiba(tr.error || new Error('A mentés megszakadt.'));
  });
}

export const ujId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---- Szövegek ----

/** @returns {Promise<Iras[]>} a legutóbb módosított elöl */
export async function irasok() {
  const mind = await muvelet('irasok', 'readonly', (t) => t('irasok').getAll());
  return mind.sort((a, b) => b.modositva - a.modositva);
}
/** @param {string} id @returns {Promise<Iras|undefined>} */
export const iras = (id) => muvelet('irasok', 'readonly', (t) => t('irasok').get(id));

/**
 * Csak a megadott mezőket írja felül, egyetlen műveletben: így két mentés nem törli egymás adatát.
 * @param {string} id @param {Partial<Iras>} valtozas
 */
export const irasMentes = (id, valtozas) =>
  muvelet('irasok', 'readwrite', (t) => {
    const k = t('irasok').get(id);
    k.onsuccess = () => t('irasok').put({ id, cim: '', szoveg: '', modositva: Date.now(), ...k.result, ...valtozas });
  });

/** @param {string} id */
export const irasTorles = (id) =>
  muvelet(['irasok', 'hangok'], 'readwrite', (t) => {
    t('irasok').delete(id);
    t('hangok').delete(id);
  });

/** A próba hangja. @param {string} id @param {Blob} blob */
export const hangMentes = (id, blob) => muvelet('hangok', 'readwrite', (t) => t('hangok').put(blob, id));
/** @param {string} id */
export const hangTorles = (id) => muvelet('hangok', 'readwrite', (t) => t('hangok').delete(id));
/** @param {string} id @returns {Promise<Blob|undefined>} */
export const hang = (id) => muvelet('hangok', 'readonly', (t) => t('hangok').get(id));

// ---- Videók ----

const darabjai = (/** @type {string} */ id) => IDBKeyRange.bound([id, 0], [id, Infinity]);
const zar = (/** @type {string} */ id) => 'felvetel-' + id;

/** @returns {Promise<Video[]>} a legújabb elöl */
export async function videok() {
  const mind = await muvelet('videok', 'readonly', (t) => t('videok').getAll());
  return mind.sort((a, b) => b.kezdet - a.kezdet);
}
/** @param {string} id @returns {Promise<Video|undefined>} */
export const video = (id) => muvelet('videok', 'readonly', (t) => t('videok').get(id));

/** @param {string} id @param {Partial<Video>} valtozas */
export const videoModositas = (id, valtozas) =>
  muvelet('videok', 'readwrite', (t) => {
    const k = t('videok').get(id);
    k.onsuccess = () => k.result && t('videok').put({ ...k.result, ...valtozas });
  });

/** @param {string} id */
export const videoTorles = (id) =>
  muvelet(['videok', 'darabok'], 'readwrite', (t) => {
    t('videok').delete(id);
    t('darabok').delete(darabjai(id));
  });

/** A videó egyetlen fájlként. @param {Video} v @returns {Promise<{fajl: Blob, jelentes: string}>} */
export async function videoFajl(v) {
  const d = await muvelet('darabok', 'readonly', (t) => t('darabok').getAll(darabjai(v.id)));
  const fajl = new Blob(d, { type: v.tipus.split(';')[0] });
  return fajl.type === 'video/mp4' ? egybeMp4(fajl, v.hossz) : { fajl, jelentes: 'eredeti ' + fajl.type };
}

/** Folyamatos mentés felvétel közben. */
export class VideoIro {
  /** @param {Pick<Video, 'irasId'|'cim'|'allas'|'tipus'>} adat @param {(h: any) => void} onHiba */
  constructor(adat, onHiba) {
    /** @type {Video} */
    this.video = { ...adat, id: ujId(), kezdet: Date.now(), allapot: 'folyamatban', hossz: 0, meret: 0 };
    this.onHiba = onHiba;
    this.n = 0;
    /** @type {Promise<any>} */ this.sor = muvelet('videok', 'readwrite', (t) => t('videok').put(this.video));
    this.sor.catch(onHiba);
    // A zár jelzi a többi lapnak, hogy ez a felvétel él, nem pedig megszakadt. Bezáráskor magától feloldódik.
    navigator.locks?.request(zar(this.video.id), () => new Promise((elenged) => (this.elenged = elenged)));
  }

  /** @param {Blob} blob */
  darab(blob) {
    const kulcs = [this.video.id, this.n++];
    this.video.meret += blob.size;
    this.video.hossz = (Date.now() - this.video.kezdet) / 1000;
    const iras = muvelet(['videok', 'darabok'], 'readwrite', (t) => {
      t('darabok').put(blob, kulcs);
      t('videok').put(this.video);
    });
    iras.catch(this.onHiba);
    this.sor = Promise.allSettled([this.sor, iras]);
  }

  /** @param {number} hossz @param {string} ok @returns {Promise<string|null>} az azonosító, vagy null, ha nem készült kép */
  async vege(hossz, ok) {
    await this.sor;
    const { id } = this.video;
    if (this.video.meret) await videoModositas(id, { allapot: 'kesz', hossz, ok, meret: this.video.meret });
    else await videoTorles(id);
    this.elenged?.(null);
    return this.video.meret ? id : null;
  }
}

/**
 * Indításkor: ami „folyamatban” maradt, de már senki sem írja, az megszakadt (lemerült a telefon,
 * bezárult a böngésző). Ami megvan belőle, azt megtartjuk.
 * @returns {Promise<number>} hány videót mentett meg
 */
export async function megszakadtak() {
  let db = 0;
  for (const v of await videok()) {
    if (v.allapot !== 'folyamatban') continue;
    const el = await new Promise((ok) => {
      if (!navigator.locks) ok(false);
      else navigator.locks.request(zar(v.id), { ifAvailable: true }, (z) => ok(!z));
    });
    if (el) continue;
    // Az első pár kilobájt csak a fájl fejléce, abban még nincs kép.
    if (v.meret < 20_000) {
      await videoTorles(v.id);
      continue;
    }
    await videoModositas(v.id, { allapot: 'megszakadt', ok: 'a felvétel váratlanul megszakadt' });
    db++;
  }
  return db;
}

/** Szabad hely a böngésző szerint, bájtban. @returns {Promise<number>} */
export async function szabadHely() {
  const e = await navigator.storage?.estimate?.().catch(() => null);
  return e?.quota ? e.quota - (e.usage || 0) : Infinity;
}

/** Megkéri a böngészőt, hogy helyhiány esetén se törölje az adatokat. */
export const maradjonMeg = () => navigator.storage?.persist?.().catch(() => false);

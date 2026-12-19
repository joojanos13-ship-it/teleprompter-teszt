// Minden a készüléken marad: eredmények localStorage-ban, a próba hangja IndexedDB-ben.

const KULCS = 'teleprompter-teszt-v1';

/** @typedef {{mikor:string, sorok:[string,string][], valaszok:Record<string,string>, megj?:string, profil?:any, kov?:string}} Eredmeny */

/** @returns {Record<string, Eredmeny>} */
export function eredmenyek() {
  try {
    return JSON.parse(localStorage.getItem(KULCS) || '{}');
  } catch {
    return {};
  }
}

/** @param {string} id @param {(e: Eredmeny) => void} fn */
export function modosit(id, fn) {
  const mind = eredmenyek();
  const e = mind[id] || { mikor: '', sorok: [], valaszok: {} };
  fn(e);
  mind[id] = e;
  localStorage.setItem(KULCS, JSON.stringify(mind));
  dispatchEvent(new CustomEvent('eredmeny-valtozott', { detail: id }));
}

/** Új mérés: a régi mérést és a hozzá adott válaszokat felülírja.
 * @param {string} id @param {[string, string][]} sorok @param {Partial<Eredmeny>} [tobbi] */
export function ujMeres(id, sorok, tobbi = {}) {
  modosit(id, (e) => {
    const megj = e.megj;
    for (const k of Object.keys(e)) delete (/** @type {any} */ (e)[k]);
    Object.assign(e, { mikor: new Date().toLocaleString('hu-HU'), sorok, valaszok: {}, megj }, tobbi);
  });
}

export async function mindentTorol() {
  localStorage.removeItem(KULCS);
  await muvelet('readwrite', (t) => t.clear());
}

/** @param {IDBTransactionMode} mod @param {(t: IDBObjectStore) => IDBRequest} fn @returns {Promise<any>} */
function muvelet(mod, fn) {
  return new Promise((ok, hiba) => {
    const ny = indexedDB.open('teleprompter-teszt', 1);
    ny.onupgradeneeded = () => ny.result.createObjectStore('hang');
    ny.onerror = () => hiba(ny.error);
    ny.onsuccess = () => {
      const tr = ny.result.transaction('hang', mod);
      const k = fn(tr.objectStore('hang'));
      tr.oncomplete = () => {
        ny.result.close();
        ok(k.result);
      };
      tr.onerror = () => hiba(tr.error);
    };
  });
}

/** @param {Blob} blob */
export const hangMentes = (blob) => muvelet('readwrite', (t) => t.put(blob, 'proba'));
/** @returns {Promise<Blob|undefined>} */
export const hangBetoltes = () => muvelet('readonly', (t) => t.get('proba')).catch(() => undefined);

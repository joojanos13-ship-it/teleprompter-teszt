// Cserélhető beszédfelismerő. Más szolgáltatás bekötéséhez elég ugyanezt a felületet megvalósítani.
import { osszefuz } from './transcript.js';

/**
 * @typedef {Object} Recognizer
 * @property {() => void} indul
 * @property {() => void} leall
 * @property {(szoveg: string) => void} onSzoveg   az eddigi teljes szöveg, minden változáskor
 * @property {(kod: string, vegzetes: boolean) => void} onHiba
 * @property {{esemeny:number, ujrainditas:number, hibak:Record<string,number>}} szamlalo
 */

const Alap = /** @type {any} */ (globalThis).SpeechRecognition || /** @type {any} */ (globalThis).webkitSpeechRecognition;

export const vanFelismero = !!Alap;

const VEGZETES = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported']);

/** A böngésző saját felismerője. Csend után magától leállhat, ezért újraindítjuk. @implements {Recognizer} */
export class BongeszoFelismero {
  constructor(nyelv = 'hu-HU') {
    this.nyelv = nyelv;
    this.fut = false;
    this.korabbi = '';
    this.mostani = '';
    /** @type {{esemeny:number, ujrainditas:number, hibak:Record<string,number>}} */
    this.szamlalo = { esemeny: 0, ujrainditas: 0, hibak: {} };
    this.onSzoveg = (/** @type {string} */ _s) => {};
    this.onHiba = (/** @type {string} */ _k, /** @type {boolean} */ _v) => {};
    this.onElso = () => {};
  }

  indul() {
    if (!Alap) throw new Error('Ebben a böngészőben nincs beszédfelismerő.');
    this.fut = true;
    this._nyit();
  }

  _nyit() {
    if (!this.fut) return;
    const r = new Alap();
    this.r = r;
    r.lang = this.nyelv;
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onstart = () => this.onElso();
    r.onresult = (/** @type {any} */ e) => {
      if (this.r !== r) return;
      this.szamlalo.esemeny++;
      this.mostani = osszefuz(Array.from(e.results, (/** @type {any} */ x) => x[0].transcript));
      this.onSzoveg((this.korabbi + ' ' + this.mostani).trim());
    };
    r.onerror = (/** @type {any} */ e) => {
      const kod = e.error || 'ismeretlen';
      this.szamlalo.hibak[kod] = (this.szamlalo.hibak[kod] || 0) + 1;
      if (VEGZETES.has(kod)) this.fut = false;
      if (kod !== 'aborted' || this.fut) this.onHiba(kod, VEGZETES.has(kod));
    };
    r.onend = () => {
      if (this.r !== r) return;
      // Elég az utolsó néhány szó, hogy az új szakasz elején is legyen miből keresni.
      this.korabbi = (this.korabbi + ' ' + this.mostani).trim().split(/\s+/).slice(-12).join(' ');
      this.mostani = '';
      if (!this.fut) return;
      this.szamlalo.ujrainditas++;
      setTimeout(() => this._nyit(), 150);
    };
    try {
      r.start();
    } catch (h) {
      this.onHiba(String(h), false);
    }
  }

  leall() {
    this.fut = false;
    try {
      this.r?.abort();
    } catch {}
  }
}

/**
 * Elfogad-e a felismerő kész hangsávot? Ahol támogatott, ott a hibás paraméter TypeError-t ad.
 * Ahol nem, ott a böngésző figyelmen kívül hagyja, ezért rögtön le is állítjuk.
 */
export function hangsavTamogatas() {
  if (!Alap) return 'nincs felismerő';
  const r = new Alap();
  try {
    r.start({});
    r.abort();
    return 'nem támogatott';
  } catch (h) {
    return h instanceof TypeError ? 'támogatott' : 'nem eldönthető (' + /** @type {Error} */ (h).name + ')';
  }
}

// Cserélhető beszédfelismerő. Más szolgáltatás bekötéséhez elég ugyanezt a felületet megvalósítani.
// Csak a két képernyős prompter használja: felvétel közben tilos elindítani (a terv 2. pontja).
import { osszefuz } from './transcript.js';

/**
 * @typedef {Object} Recognizer
 * @property {() => void} indul
 * @property {() => void} leall
 * @property {() => void} felejt    az eddig mondottak ne számítsanak (kézi ugrás után)
 * @property {(szoveg: string) => void} onSzoveg   a legutóbbi szöveg, minden változáskor
 * @property {(kod: string, vegzetes: boolean) => void} onHiba
 */

const bongeszoe = () => /** @type {any} */ (globalThis).SpeechRecognition || /** @type {any} */ (globalThis).webkitSpeechRecognition;

export const vanFelismero = () => !!bongeszoe();

const VEGZETES = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported']);

const szavai = (/** @type {string} */ s) => s.split(/\s+/).filter(Boolean);

/** A böngésző saját felismerője. Csend után magától leállhat, ezért újraindítjuk. @implements {Recognizer} */
export class BongeszoFelismero {
  constructor(nyelv = 'hu-HU') {
    this.nyelv = nyelv;
    this.fut = false;
    this.korabbi = '';
    this.mostani = '';
    this.szavakSzama = 0; // a mostani szakaszban eddig felismert szavak
    this.atugrott = 0; // ebből ennyit kell elfelejteni
    this.onSzoveg = (/** @type {string} */ _s) => {};
    this.onHiba = (/** @type {string} */ _k, /** @type {boolean} */ _v) => {};
  }

  indul() {
    if (!bongeszoe()) throw new Error('Ebben a böngészőben nincs beszédfelismerő.');
    this.fut = true;
    this._nyit();
  }

  _nyit() {
    if (!this.fut) return;
    const r = new (bongeszoe())();
    this.r = r;
    this.szavakSzama = this.atugrott = 0;
    r.lang = this.nyelv;
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onresult = (/** @type {any} */ e) => {
      if (this.r !== r || !this.fut) return;
      const mind = szavai(osszefuz(Array.from(e.results, (/** @type {any} */ x) => x[0].transcript)));
      this.szavakSzama = mind.length;
      this.mostani = mind.slice(this.atugrott).join(' ');
      this.onSzoveg((this.korabbi + ' ' + this.mostani).trim());
    };
    r.onerror = (/** @type {any} */ e) => {
      if (this.r !== r || !this.fut) return;
      const kod = e.error || 'ismeretlen';
      const vegzetes = VEGZETES.has(kod);
      if (vegzetes) this.fut = false;
      this.onHiba(kod, vegzetes);
    };
    r.onend = () => {
      if (this.r !== r) return;
      this.r = null;
      this._megjegyez();
      if (this.fut) setTimeout(() => !this.r && this._nyit(), 150);
    };
    try {
      r.start();
    } catch (h) {
      console.warn(h);
      this.r = null;
      setTimeout(() => !this.r && this._nyit(), 1000);
    }
  }

  /** Elég az utolsó néhány szó, hogy az új szakasz elején is legyen miből keresni. */
  _megjegyez() {
    this.korabbi = szavai(this.korabbi + ' ' + this.mostani).slice(-12).join(' ');
    this.mostani = '';
  }

  felejt() {
    this.korabbi = this.mostani = '';
    this.atugrott = this.szavakSzama;
  }

  leall() {
    this.fut = false;
    const r = this.r;
    this.r = null;
    this._megjegyez();
    try {
      r?.abort();
    } catch {}
  }
}

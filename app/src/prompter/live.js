// Élő szókövetés: a felismert szövegből a prompter helye. Tiszta logika, képernyő és mikrofon nélkül.
import { Szokoveto } from '../recognizer/follower.js';

/** Két találat között becsült tempóval megy tovább, aztán megvár. */
export class EloOra {
  /** @param {import('../script/words.js').Szo[]} szavak */
  constructor(szavak) {
    this.szotag = [0];
    for (const s of szavak) this.szotag.push(this.szotag[this.szotag.length - 1] + s.szotag);
    this.tempo = 5; // szótag/mp
    this.kesleltetes = 0.5; // a felismerő becsült késése
    this.alap = 0; // itt áll, amíg nincs találat
    /** @type {{t:number, i:number}[]} */ this.tal = [];
  }

  /** Kézi ugrás: az i. szónál megáll, és vár. @param {number} i */
  ide(i) {
    this.alap = i;
    this.tal = [];
  }

  /** @param {number} t @param {number} i az utoljára kimondott szó */
  talalat(t, i) {
    const u = this.tal[this.tal.length - 1];
    if (u && i < u.i) this.tal = [];
    this.tal.push({ t, i });
    while (this.tal.length > 2 && t - this.tal[0].t > 8) this.tal.shift();
    const e = this.tal[0];
    const ido = t - e.t;
    if (ido > 1.5) {
      const mert = (this.szotag[i + 1] - this.szotag[e.i + 1]) / ido;
      this.tempo += 0.4 * (Math.min(8, Math.max(2.5, mert)) - this.tempo);
    }
  }

  /** Hely törtrésszel a t időpontban. @param {number} t */
  hely(t) {
    const u = this.tal[this.tal.length - 1];
    if (!u) return this.alap;
    const elore = Math.min(9, this.tempo * Math.min(1.8, t - u.t + this.kesleltetes));
    const cel = Math.min(this.szotag[this.szotag.length - 1], this.szotag[u.i + 1] + elore);
    let i = u.i;
    while (i < this.szotag.length - 2 && this.szotag[i + 1] <= cel) i++;
    const h = (cel - this.szotag[i]) / (this.szotag[i + 1] - this.szotag[i]);
    return Math.min(this.szotag.length - 1, i + h);
  }
}

/** A szókereső és a simító óra együtt, kézi ugrással. */
export class EloKovetes {
  /** @param {import('../script/words.js').Szo[]} szavak */
  constructor(szavak) {
    this.koveto = new Szokoveto(szavak);
    this.ora = new EloOra(szavak);
    this.utolso = -Infinity; // az utolsó találat ideje
    this.hallott = false; // jött-e már szöveg a legutóbbi ugrás óta
  }

  /** @param {string} s a felismerő szövege @param {number} t */
  szoveg(s, t) {
    if (!s) return;
    this.hallott = true;
    if (!this.koveto.frissit(s, t)) return;
    this.utolso = t;
    this.ora.talalat(t, this.koveto.szo);
  }

  /** @param {number} i innen folytatja @param {number} t */
  ide(i, t) {
    this.koveto.ide(i, t);
    this.ora.ide(i);
    this.utolso = -Infinity;
    this.hallott = false;
  }

  /** A következő, még ki nem mondott szó. */
  get itt() {
    return this.koveto.szo + 1;
  }

  /** @param {number} t @returns {'kezdheted'|'keresem'|'kovetem'|'varok'} */
  allapot(t) {
    if (t - this.utolso < 3) return 'kovetem';
    if (this.utolso > -Infinity) return 'varok';
    return this.hallott ? 'keresem' : 'kezdheted';
  }
}

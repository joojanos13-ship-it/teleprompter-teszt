// Élő szünetfigyelés a felvétel hangerejéből.
import { percentilis } from './vad.js';

export class Szunetfigyelo {
  /** @param {{csend?:number}} [b] csend: ennyi másodperc után áll meg */
  constructor(b = {}) {
    this.csend = b.csend ?? 0.5;
    this.alapKuszob = -45;
    this.csucs = -Infinity;
    /** Beszél-e (a csend-ráhagyással együtt)? */
    this.beszel = true;
    /** Éppen most szól-e hang? */
    this.hang = false;
    this.utolsoHang = 0;
    this.hangKezdete = 0;
    this.elozoT = 0;
  }

  /** Zajmérés kb. 2 másodperc csendből. @param {number[]} szintek dB */
  kalibral(szintek) {
    this.zaj = percentilis(szintek, 0.5);
    // A felső érték is számít: ha a csendmérésbe zaj csúszott, ne legyen túl érzékeny.
    this.alapKuszob = Math.min(-20, Math.max(-62, this.zaj + 9, percentilis(szintek, 0.9) + 4));
    return this.alapKuszob;
  }

  /** Az érvényes küszöb: a zajszint felett, de a hangos beszédhez képest sem túl mélyen. */
  get kuszob() {
    return Math.max(this.alapKuszob, this.csucs - 32);
  }

  /** @param {number} t @param {number} db */
  indul(t, db = -100) {
    this.utolsoHang = this.hangKezdete = this.elozoT = t;
    this.beszel = true;
    this.hang = db >= this.kuszob;
  }

  /**
   * Új hangerőmérés.
   * @param {number} t másodperc
   * @param {number} db
   * @returns {'megall'|'indul'|null} változás, ha volt
   */
  mer(t, db) {
    const dt = Math.max(0, t - this.elozoT);
    this.elozoT = t;
    this.csucs = Math.max(db, this.csucs - dt * 1.5); // a hangos részek emléke lassan halványul
    const most = db >= this.kuszob;
    if (most) {
      // Rövid kihagyás (zárhang) nem szakítja meg a hangot.
      if (!this.hang && t - this.utolsoHang > 0.15) this.hangKezdete = t;
      this.utolsoHang = t;
    }
    this.hang = most || (this.hang && t - this.utolsoHang <= 0.15);
    if (this.beszel && t - this.utolsoHang >= this.csend) {
      this.beszel = false;
      return 'megall';
    }
    if (!this.beszel && most && t - this.hangKezdete >= 0.06) {
      this.beszel = true;
      return 'indul';
    }
    return null;
  }

  /** Mióta szól megszakítás nélkül a hang (mp)? 0, ha éppen csend van. @param {number} t */
  hangHossz(t) {
    return this.hang ? t - this.hangKezdete : 0;
  }
}

/**
 * Utólagos ellenőrzés: a teljes hangerőgörbéből számolt szünetek és az élő megállások összevetése.
 * @param {{start:number,end:number}[]} beszed   utólag meghatározott beszédszakaszok
 * @param {{t:number, tipus:'megall'|'indul'}[]} naplo
 * @param {number} hossz
 */
export function szunetErtekeles(beszed, naplo, hossz) {
  /** @type {{start:number,end:number}[]} */ const szunetek = [];
  for (let k = 0; k < beszed.length; k++) {
    const vege = k + 1 < beszed.length ? beszed[k + 1].start : hossz;
    if (vege - beszed[k].end >= 1) szunetek.push({ start: beszed[k].end, end: vege });
  }
  const megallasok = naplo.filter((x) => x.tipus === 'megall');
  /** @type {number[]} */ const kesesek = [];
  let elmaradt = 0;
  for (const sz of szunetek) {
    const m = megallasok.find((x) => x.t >= sz.start - 0.15 && x.t <= sz.end + 0.1);
    if (m) kesesek.push(Math.max(0, m.t - sz.start));
    else elmaradt++;
  }
  // Téves: a megálláskor az utólagos elemzés szerint beszéd szólt, vagy alig volt előtte csend.
  const teves = megallasok.filter((m) => beszed.some((b) => m.t > b.start + 0.1 && m.t < b.end - 0.1)).length;
  return {
    szunetek: szunetek.length,
    eszrevett: kesesek.length,
    elmaradt,
    teves,
    atlagKeses: kesesek.length ? kesesek.reduce((a, b) => a + b, 0) / kesesek.length : null,
    maxKeses: kesesek.length ? Math.max(...kesesek) : null,
  };
}

// Élő szókövetés: a legutóbb felismert szavakat keresi az aktuális hely körüli ablakban.
import { kimondottLista } from '../script/words.js';
import { hasonlosag, EGYEZIK } from './similarity.js';

const GYAKORI = new Set(
  ('a az és is hogy de nem ha egy ez azt ezt vagy mint meg már csak van volt el ki be fel le itt ott most akkor ' +
    'mert még majd amit aki ami pedig').split(' '),
);

/** Mennyit ér egy szó találata? @param {string} s */
function suly(s) {
  if (s.length <= 2 || GYAKORI.has(s)) return 0.4;
  if (s.length <= 4) return 0.9;
  return s.length < 8 ? 1.2 : 1.5;
}

const FAROK = 8; // ennyi utolsó szót nézünk
const HEZAG = 0.4;

export class Szokoveto {
  /** @param {import('../script/words.js').Szo[]} szavak */
  constructor(szavak) {
    /** @type {{s:string, w:number, suly:number}[]} */
    this.egysegek = szavak.flatMap((sz) => sz.kimondott.map((s) => ({ s, w: sz.i, suly: suly(s) })));
    /** Az utoljára megtalált egység; -1: még semmi. */
    this.hely = -1;
    this.utolsoTalalat = 0;
    this.sikertelen = 0;
    this.elozoSzoveg = '';
    /** @type {{t:number, i:number}[]} */
    this.talalatok = [];
    this.vizsgalt = 0;
    this.kozelIg = -Infinity;
  }

  /**
   * Kézi ugrás: a következő szó az i. lesz. Amit még az ugrás előtt mondott, késve is megérkezhet,
   * ezért egy ideig csak a közvetlen folytatást fogadja el, különben visszarántaná a szöveget.
   * @param {number} i @param {number} t
   */
  ide(i, t) {
    const k = this.egysegek.findIndex((e) => e.w >= i);
    this.hely = (k < 0 ? this.egysegek.length : k) - 1;
    this.sikertelen = 0;
    this.utolsoTalalat = t;
    this.kozelIg = t + 1.5;
  }

  /** Az utoljára kimondott szó sorszáma a szövegben (-1, ha még nincs). */
  get szo() {
    return this.hely < 0 ? -1 : this.egysegek[this.hely].w;
  }

  /**
   * @param {string} szoveg a felismerő eddigi szövege (elég a vége)
   * @param {number} t másodperc
   * @returns {boolean} talált-e egyezést
   */
  frissit(szoveg, t) {
    const vege = szoveg.trim().split(/\s+/).slice(-FAROK - 4).join(' ');
    if (!vege || vege === this.elozoSzoveg) return false;
    this.elozoSzoveg = vege;
    this.vizsgalt++;
    const farok = kimondottLista(vege).slice(-FAROK);
    const elveszett = this.sikertelen >= 6 && t - this.utolsoTalalat > 4;
    const tal = t < this.kozelIg ? this.keres(farok, 1, 5) : this.keres(farok, elveszett ? 45 : 12, elveszett ? 90 : 30);
    if (!tal) {
      this.sikertelen++;
      return false;
    }
    // A közben elhangzó, szövegtől idegen szavak nem számítanak új találatnak.
    if (tal.j === this.hely) {
      if (tal.maradek) this.sikertelen++;
      return false;
    }
    this.sikertelen = 0;
    this.utolsoTalalat = t;
    this.hely = tal.j;
    this.talalatok.push({ t, i: this.szo });
    return true;
  }

  /**
   * Helyi illesztés (Smith–Waterman) a farok és a szövegablak között.
   * @param {string[]} farok @param {number} hatra @param {number} elore
   */
  keres(farok, hatra, elore) {
    const tol = Math.max(0, this.hely + 1 - hatra);
    const ig = Math.min(this.egysegek.length, this.hely + 1 + elore);
    const m = farok.length;
    const n = ig - tol;
    if (!m || n <= 0) return null;

    const ures = () => ({ p: 0, db: 0 });
    let elozo = Array.from({ length: n + 1 }, ures);
    /** @type {{j:number, ertek:number, p:number, db:number, maradek:number}|null} */ let legjobb = null;
    for (let x = 1; x <= m; x++) {
      const sor = [ures()];
      for (let y = 1; y <= n; y++) {
        const e = this.egysegek[tol + y - 1];
        const h = hasonlosag(farok[x - 1], e.s);
        const egyezik = h >= EGYEZIK;
        const atlo = elozo[y - 1];
        let c = ures();
        if (egyezik) c = { p: atlo.p + e.suly * h, db: atlo.db + 1 };
        else if (atlo.p - HEZAG > 0) c = { p: atlo.p - HEZAG, db: atlo.db };
        if (elozo[y].p - HEZAG > c.p) c = { p: elozo[y].p - HEZAG, db: elozo[y].db };
        if (sor[y - 1].p - HEZAG > c.p) c = { p: sor[y - 1].p - HEZAG, db: sor[y - 1].db };
        sor.push(c);

        if (egyezik) {
          const j = tol + y - 1;
          const d = j - (this.hely + 1);
          const maradek = m - x;
          const ertek = c.p - 0.3 * maradek - (d >= 0 ? 0.03 * d : 0.08 * -d);
          if (elfogad(d, c.p - 0.3 * maradek, c.db) && (!legjobb || ertek > legjobb.ertek)) {
            legjobb = { j, ertek, p: c.p, db: c.db, maradek };
          }
        }
      }
      elozo = sor;
    }
    return legjobb;
  }
}

/** Minél messzebb van a találat, annál több bizonyíték kell. @param {number} d @param {number} p @param {number} db */
function elfogad(d, p, db) {
  if (d === -1) return p >= 0.4;
  if (d >= 0 && d <= 4) return p >= 1.1;
  if (d > 4 && d <= 12) return p >= 1.7 && db >= 2;
  if (d > 12) return p >= 2.8 && db >= 3;
  return p >= 3 && db >= 3 && d < -3; // visszaugrás: csak ha tényleg újraolvassa
}

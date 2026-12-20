// Hol tartson a prompter? Tiszta logika, képernyő nélkül.
import { helyzet, szoIndex, szunetben } from '../tempo/profile.js';

/** Hangolható értékek, másodpercben. Szimulált felolvasásokon ez adta a legkisebb átlagos csúszást. */
export const ORA = {
  frissHang: 0.5, // ennél rövidebb ideje szóló hang már a következő mondat
  turelem: 0.6, // ennyit vár a mondat végén, ha az előző mondat még tart
  igazitas: 1.8, // ennél messzebbi szünethez nem ugrik
};

/** Profil szerinti haladás, szünetfigyeléssel. */
export class ProfilOra {
  /**
   * @param {import('../tempo/profile.js').Profil} profil
   * @param {import('../script/words.js').Szo[]} szavak az írásjelek miatt: a mondatvég biztosabb megállóhely
   */
  constructor(profil, szavak) {
    this.profil = profil;
    this.szavak = szavak;
    this.t = 0;
    this.tempo = 1; // 0,7–1,3
    this.all = false; // kézi megállítás
    this.szunetbenVolt = false;
    this.szunetKezd = 0;
    this.beszelt = true;
  }

  /**
   * Amikor a beszélő megáll, az szinte mindig egy írásjelnél történik. Ha a közelben van ilyen hely a
   * profilban, odaigazítja a szöveget: így a kis tempóeltérések nem adódnak össze.
   */
  igazit() {
    const sz = this.profil.szavak;
    const i = szoIndex(this.profil, this.t);
    let legjobb = Infinity;
    let cel = null;
    for (let j = Math.max(0, i - 12); j < Math.min(sz.length - 1, i + 12); j++) {
      if (this.szavak[j].szunet < 2) continue;
      const tav = this.t > sz[j + 1].start ? this.t - sz[j + 1].start : Math.max(0, sz[j].end - this.t);
      if (tav <= ORA.igazitas && tav < legjobb) {
        legjobb = tav;
        cel = sz[j + 1].start - 0.001;
      }
    }
    // A szöveg vége is megállóhely: különben visszaugrana az utolsó mondat elejére.
    const veg = sz[sz.length - 1].end;
    if (veg - this.t <= ORA.igazitas && veg - this.t < legjobb) cel = veg;
    if (cel !== null) this.t = cel;
  }

  /**
   * @param {number} dt eltelt másodperc
   * @param {{beszel:boolean, hangHossz:number}|null} hang null: a szünetfigyelés ki van kapcsolva
   */
  lep(dt, hang) {
    if (this.all) return;
    if (hang) {
      if (this.beszelt && !hang.beszel) this.igazit();
      this.beszelt = hang.beszel;
    }
    const sz = szunetben(this.profil, this.t);
    if (!sz) {
      this.szunetbenVolt = false;
      if (hang && !hang.beszel) return; // a profil szerint beszélne, de csend van
      this.t += dt * this.tempo;
      return;
    }
    if (!this.szunetbenVolt) {
      this.szunetbenVolt = true;
      this.szunetKezd = 0;
    }
    this.szunetKezd += dt;
    const uj = this.t + dt * this.tempo;
    if (!hang) {
      this.t = uj;
      return;
    }
    // Nem kell kivárni a profil szünetét: ha a hang nemrég kezdődött, az már a következő mondat.
    const ujMondat = hang.hangHossz >= 0.08 && hang.hangHossz < Math.max(ORA.frissHang, this.szunetKezd);
    // Ha az előző mondat még tart, a szöveg jár előrébb: megvárja, de nem örökké, mert a beszélő
    // szünet nélkül is átmehetett a mondatvégen.
    const turelem = this.szavak[sz.kov - 1].szunet >= 2 ? ORA.turelem : 0;
    const atment = hang.hangHossz > 0 && this.szunetKezd > sz.hossz + turelem;
    if (ujMondat || atment) this.t = sz.vege;
    else this.t = Math.min(uj, sz.vege - 0.001);
  }

  /** A szó sorszáma, törtrésszel. */
  get hely() {
    return helyzet(this.profil, this.t);
  }

  get kesz() {
    const sz = this.profil.szavak;
    return this.t >= sz[sz.length - 1].end;
  }
}

/** Élő szókövetés kisimítása: két találat között becsült tempóval megy tovább, aztán megvár. */
export class EloOra {
  /** @param {import('../script/words.js').Szo[]} szavak */
  constructor(szavak) {
    this.szotag = [0];
    for (const s of szavak) this.szotag.push(this.szotag[this.szotag.length - 1] + s.szotag);
    this.tempo = 5; // szótag/mp
    this.kesleltetes = 0.5; // a felismerő becsült késése
    /** @type {{t:number, i:number}[]} */ this.tal = [];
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
    if (!u) return 0;
    const elore = Math.min(9, this.tempo * Math.min(1.8, t - u.t + this.kesleltetes));
    const cel = Math.min(this.szotag[this.szotag.length - 1], this.szotag[u.i + 1] + elore);
    let i = u.i;
    while (i < this.szotag.length - 2 && this.szotag[i + 1] <= cel) i++;
    const h = (cel - this.szotag[i]) / (this.szotag[i + 1] - this.szotag[i]);
    return Math.min(this.szotag.length - 1, i + h);
  }
}

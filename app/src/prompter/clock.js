// Hol tartson a prompter felvétel közben? Tiszta logika, képernyő nélkül.
import { helyzet, szoIndex, szunetben } from '../tempo/profile.js';
import { elozoMondat } from './sentences.js';

/** Hangolható értékek, másodpercben. Szimulált felolvasásokon ez adta a legkisebb átlagos csúszást. */
export const ORA = {
  frissHang: 0.5, // ennél rövidebb ideje szóló hang már a következő mondat
  turelem: 0.6, // ennyit vár a mondat végén, ha az előző mondat még tart
  igazitas: 1.8, // ennél messzebbi szünethez nem ugrik
};
// Kipróbálva és elvetve (2026. 12.): hosszú csendnél a legközelebbi bekezdésvégre ugrani. Megakadás nélküli
// szimulációban javított, de ha a beszélő a mondatvégek 15%-ánál megakad, az átlagos csúszás 6,7 szóról 10,5-re nőtt.

export const TEMPO = { min: 0.7, max: 1.3 };

/** Profil szerinti haladás, szünetfigyeléssel. */
export class ProfilOra {
  /**
   * @param {import('../tempo/profile.js').Profil} profil
   * @param {import('../script/words.js').Szo[]} szavak az írásjelek miatt: a mondatvég biztosabb megállóhely
   * @param {number} [tempo] a felhasználó kézi tempója
   */
  constructor(profil, szavak, tempo = 1) {
    this.profil = profil;
    this.szavak = szavak;
    this.t = 0;
    /** Ameddig a képernyőn eljutott. Magától nem ugrik ennél hátrébb: ha előreszaladt, megvárja a beszélőt. */
    this.elol = 0;
    this.tempo = 1;
    this.allitTempo(tempo);
    this.all = false; // kézi megállítás
    this.szunetbenVolt = false;
    this.szunetKezd = 0;
    this.beszelt = true;
  }

  /** @param {number} ertek 0,7–1,3 */
  allitTempo(ertek) {
    this.tempo = Math.min(TEMPO.max, Math.max(TEMPO.min, ertek));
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
    this.halad(dt, hang);
    this.elol = Math.max(this.elol, this.t);
  }

  /** @param {number} dt @param {{beszel:boolean, hangHossz:number}|null} hang */
  halad(dt, hang) {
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

  /**
   * Dupla koppintás: vissza a mondat elejére. Ha még csak az első egy-két szónál tart, akkor az előzőére.
   * @returns {number} a szó sorszáma, ahonnan folytatja
   */
  mondatVissza() {
    const i = elozoMondat(this.szavak, this.itt);
    this.ide(i);
    return i;
  }

  /** Az i. szó elejére áll. @param {number} i */
  ide(i) {
    this.t = Math.max(0, this.profil.szavak[i].start - 0.001);
    this.elol = this.t;
    this.szunetbenVolt = false;
  }

  /** A soron lévő szó. A ráhagyás azért kell, mert ugrás után egy hajszállal a szó eleje előtt áll. */
  get itt() {
    return Math.floor(this.hely + 0.02);
  }

  /** A szó sorszáma, törtrésszel. */
  get hely() {
    return helyzet(this.profil, Math.max(this.t, this.elol));
  }

  /** Legfeljebb ennyi szó van hátra. */
  get hatra() {
    return this.szavak.length - this.hely;
  }
}

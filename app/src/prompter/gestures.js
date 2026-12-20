// Érintések értelmezése felvétel közben: koppintás, dupla koppintás, fel-le húzás. Tiszta logika.

export const KOPPINTAS = {
  duplaMp: 0.32, // ennyin belül a második koppintás dupla
  hosszuMp: 0.6, // ennél tovább nyomva már nem koppintás
  mozgas: 14, // ennyi képpont elmozdulástól húzás
  szazalekPx: 10, // ennyi képpont húzás 1% tempó
};

export class Mozdulat {
  constructor() {
    /** @type {{t:number, y:number, huz:boolean}|null} */ this.ujj = null;
    /** @type {number|null} */ this.varakozo = null;
  }

  /** @param {number} t másodperc @param {number} y képpont */
  le(t, y) {
    this.ujj = { t, y, huz: false };
  }

  /**
   * @param {number} y
   * @returns {number|null} ha húzás: a tempó változása a húzás kezdetéhez képest (0,1 = 10%); felfelé gyorsít
   */
  mozog(y) {
    if (!this.ujj) return null;
    const d = this.ujj.y - y;
    if (!this.ujj.huz && Math.abs(d) < KOPPINTAS.mozgas) return null;
    this.ujj.huz = true;
    return Math.round(d / KOPPINTAS.szazalekPx) / 100;
  }

  /** @param {number} t @returns {'dupla'|null} */
  fel(t) {
    const u = this.ujj;
    this.ujj = null;
    if (!u || u.huz || t - u.t > KOPPINTAS.hosszuMp) return null;
    if (this.varakozo !== null && t - this.varakozo <= KOPPINTAS.duplaMp) {
      this.varakozo = null;
      return 'dupla';
    }
    this.varakozo = t;
    return null;
  }

  megse() {
    this.ujj = null;
  }

  /** Képkockánként hívandó: az egyszeres koppintás akkor derül ki, ha nem jött második. @param {number} t */
  lejart(t) {
    // Amíg az ujj lent van, a második koppintás még lehet dupla.
    if (this.varakozo === null || this.ujj || t - this.varakozo <= KOPPINTAS.duplaMp) return false;
    this.varakozo = null;
    return true;
  }
}

// Koppintásos mérés: mennyire tér el a kiemelés attól a szótól, ami éppen elhangzik?

export class Koppintasmero {
  constructor() {
    /** @type {{sor:number, mp:number|null}[]} */ this.lista = [];
  }

  /** @param {number} sor eltérés sorokban @param {number|null} mp a koppintás ideje mínusz a szó profil szerinti ideje; pozitív: a kiemelés siet */
  rogzit(sor, mp = null) {
    this.lista.push({ sor, mp });
  }

  /** @returns {[string, string][]} */
  sorok() {
    const n = this.lista.length;
    if (!n) return [['Koppintásos mérés', 'nem történt koppintás']];
    const max = Math.max(...this.lista.map((x) => x.sor));
    const belul = this.lista.filter((x) => x.sor <= 1).length;
    /** @type {[string, string][]} */ const ki = [
      ['Koppintásos mérés', `${n} koppintás, ebből ${belul} legfeljebb 1 sor eltéréssel, legnagyobb eltérés ${max} sor`],
    ];
    const mp = this.lista.filter((x) => x.mp !== null).map((x) => /** @type {number} */ (x.mp));
    if (mp.length) {
      const atl = mp.reduce((a, b) => a + b, 0) / mp.length;
      const absz = mp.reduce((a, b) => a + Math.abs(b), 0) / mp.length;
      ki.push([
        'Időeltérés (a koppintás reakcióidejével együtt)',
        `átlagosan ${absz.toFixed(2)} mp, a kiemelés ${atl > 0 ? 'siet' : 'késik'}: ${Math.abs(atl).toFixed(2)} mp`,
      ]);
    }
    return ki;
  }
}

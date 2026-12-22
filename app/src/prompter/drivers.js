// Mi vigye a szöveget a két képernyős módban? Két egyforma felületű „hajtó”: élő követés vagy tempó.
// Egyszerre mindig csak az egyik használja a mikrofont (a terv 2. pontja).
import { EloKovetes } from './live.js';
import { ProfilOra } from './clock.js';
import { BongeszoFelismero } from '../recognizer/recognizer.js';
import { Hangmero } from '../tempo/audio.js';
import { Szunetfigyelo } from '../tempo/pause.js';
import { rovidSzunetekkel } from '../tempo/profile.js';

const MERES_MP = 0.04;
const HALOZATI_MAX = 3; // ennyi egymás utáni hálózati hiba után feladja az élő követést

const most = () => performance.now() / 1000;

/**
 * @typedef {Object} Hajto
 * @property {boolean} all          áll-e (kézi megállítás)
 * @property {number} hely          szósorszám törtrésszel
 * @property {number} itt           a következő szó, a mondatlépésekhez
 * @property {() => void} folytat
 * @property {() => void} megall
 * @property {(i: number) => void} ide
 * @property {(dt: number) => void} lep
 * @property {() => [string, string]} jelzes   felirat és szín
 * @property {() => void} bezar
 */

const ELO_JELZES = /** @type {Record<string, [string, string]>} */ ({
  kezdheted: ['Figyelek, kezdheted', ''],
  keresem: ['Hallak, keresem a helyet', 'sarga'],
  kovetem: ['● Követem', 'zold'],
  varok: ['Várok rád', 'sarga'],
});

/** Élő szókövetés a böngésző felismerőjével. Megállítva nem küld hangot. @implements {Hajto} */
export class EloHajto {
  /**
   * @param {import('../script/words.js').Szo[]} szavak
   * @param {(kod: string) => void} onBaj az élő követés nem megy tovább
   * @param {import('../recognizer/recognizer.js').Recognizer} [felismero]
   */
  constructor(szavak, onBaj, felismero = new BongeszoFelismero()) {
    this.kovetes = new EloKovetes(szavak);
    this.f = felismero;
    this.all = true;
    let halozati = 0;
    felismero.onSzoveg = (s) => {
      halozati = 0;
      if (!this.all) this.kovetes.szoveg(s, most());
    };
    felismero.onHiba = (kod, vegzetes) => {
      if (this.all) return;
      if (kod === 'network') halozati++;
      if (vegzetes || halozati >= HALOZATI_MAX) onBaj(kod);
    };
  }

  get hely() {
    return this.kovetes.ora.hely(most());
  }
  get itt() {
    return this.kovetes.itt;
  }
  folytat() {
    if (!this.all) return;
    this.all = false;
    this.f.indul();
  }
  megall() {
    // Megállítva pontosan ott marad, ahol látszik, nem fut tovább a becsült tempóval.
    if (this.all) return;
    this.all = true;
    this.f.leall();
    this.kovetes.ora.ide(this.hely);
  }
  /** @param {number} i */
  ide(i) {
    this.f.felejt();
    this.kovetes.ide(i, most());
  }
  lep() {}
  jelzes() {
    return this.all ? /** @type {[string, string]} */ (['❚❚ Megállítva', 'sarga']) : ELO_JELZES[this.kovetes.allapot(most())];
  }
  bezar() {
    this.all = true;
    this.f.leall();
  }
}

/** A próba tempója szerint halad. Ha van mikrofon, elhallgatáskor megáll; a hang a készüléken marad. @implements {Hajto} */
export class TempoHajto {
  /**
   * @param {import('../tempo/profile.js').Profil} profil
   * @param {import('../script/words.js').Szo[]} szavak
   * @param {number} tempo
   * @param {MediaStream|null} stream null: mikrofon nélkül, a csendre nem áll meg
   */
  constructor(profil, szavak, tempo, stream) {
    this.ora = new ProfilOra(stream ? rovidSzunetekkel(profil) : profil, szavak, tempo);
    this.ora.all = true;
    this.stream = stream;
    this.figyelo = new Szunetfigyelo();
    if (stream) {
      const mero = new Hangmero(stream);
      this.mero = mero;
      this.figyelo.indul(most(), mero.szint());
      this.meres = setInterval(() => this.figyelo.mer(most(), mero.szint()), MERES_MP * 1000);
    }
  }

  /** Zajmérés a visszaszámlálás alatt. Az első másodperc kimarad: abban még ott a kattintás zaja. @param {() => Promise<void>} kozben */
  async zajmeres(kozben) {
    const { mero } = this;
    /** @type {number[]} */ const csend = [];
    const t0 = most();
    const ora = mero && setInterval(() => most() - t0 > 1 && csend.push(mero.szint()), MERES_MP * 1000);
    try {
      await kozben();
    } finally {
      clearInterval(ora);
    }
    if (csend.length) this.figyelo.kalibral(csend);
  }

  get all() {
    return this.ora.all;
  }
  get hely() {
    return this.ora.hely;
  }
  get itt() {
    return this.ora.itt;
  }
  folytat() {
    this.ora.all = false;
    // Még nem szólalt meg: a csend ne számítson mondatvégi megállásnak.
    if (this.mero) this.ora.beszelt = this.figyelo.beszel = false;
  }
  megall() {
    this.ora.all = true;
  }
  /** @param {number} i */
  ide(i) {
    this.ora.ide(i);
    if (this.mero) this.ora.beszelt = this.figyelo.beszel = false;
  }
  /** @param {number} dt */
  lep(dt) {
    const { figyelo } = this;
    this.ora.lep(dt, this.mero ? { beszel: figyelo.beszel, hangHossz: figyelo.hangHossz(most()) } : null);
  }
  /** @returns {[string, string]} */
  jelzes() {
    const tempo = ` · ${Math.round(this.ora.tempo * 100)}%`;
    if (this.all) return ['❚❚ Megállítva' + tempo, 'sarga'];
    return !this.mero || this.figyelo.beszel ? ['● Tempó szerint' + tempo, 'zold'] : ['Várok rád' + tempo, 'sarga'];
  }
  bezar() {
    this.ora.all = true;
    clearInterval(this.meres);
    this.mero?.bezar();
    this.stream?.getTracks().forEach((s) => s.stop());
  }
}

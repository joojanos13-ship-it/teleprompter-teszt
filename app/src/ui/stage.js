// Teljes képernyős „színpad” a próbához, a visszajátszáshoz és a felvételhez.
import { el, perc, var_ } from './dom.js';

/** A felhasználó a telefon Vissza gombjával kilépett. */
export class Kilepett extends Error {
  constructor() {
    super('');
    this.name = 'Kilepett';
  }
}

/** A telefon a teljes képernyő vagy az elforgatás kérésére néha nem válaszol. Ezért egyikre sem várunk sokáig. @param {() => Promise<any>} fn */
const lepes = (fn) => Promise.race([(async () => fn())().catch(() => {}), var_(2000)]);

/** @type {Szinpad|null} */ let nyitott = null;

/** A Vissza gombnál az útvonalkezelő hívja. */
export const szinpadElhagyas = () => nyitott?.elhagy();

export class Szinpad {
  /** @param {{video?:boolean, sugo?:string}} [b] */
  constructor(b = {}) {
    this.video = /** @type {HTMLVideoElement|null} */ (
      b.video ? el('video', { className: 'elonezet', muted: true, playsInline: true, autoplay: true }) : null
    );
    this.doboz = el('div', { className: 'szoveg-doboz' });
    this.jelzo = el('span', { className: 'jelzo' });
    this.ora = el('span', { className: 'ora' });
    this.sugo = el('div', { className: 'sugo', role: 'status' }, b.sugo || '');
    this.gombok = el('div', { className: 'gombsor' });
    this.takaro = el('div', { className: 'takaro', hidden: true });
    this.gyoker = el(
      'div',
      { className: 'szinpad' },
      this.video,
      el('div', { className: 'felso' }, this.jelzo, this.ora),
      this.sugo,
      this.doboz,
      this.gombok,
      this.takaro,
    );
    /** @type {((h: Error) => void)|undefined} */ this.dob = undefined;
    this.elhagyva = new Promise((_, nem) => (this.dob = nem));
    this.elhagyva.catch(() => {});
    nyitott = this;
    document.body.append(this.gyoker);
    document.body.classList.add('szinpad-nyitva');
  }

  elhagy() {
    this.dob?.(new Kilepett());
  }

  /** Vár valamire, de ha közben kilépnek, Kilepett hibával megszakad. @template T @param {Promise<T>} mire @returns {Promise<T>} */
  kell(mire) {
    return Promise.race([mire, this.elhagyva]);
  }

  /** @param {string} felirat @param {string} osztaly @param {() => void} fn */
  gomb(felirat, osztaly, fn) {
    const g = el('button', { className: 'gomb ' + osztaly, type: 'button', onclick: fn }, felirat);
    this.gombok.append(g);
    return g;
  }

  /** @param {string} s @param {string} [osztaly] */
  jelez(s, osztaly = '') {
    if (this.jelzo.textContent !== s) this.jelzo.textContent = s;
    this.jelzo.className = 'jelzo ' + osztaly;
  }

  /** @param {number} mp @param {number} [max] */
  ido(mp, max) {
    const s = perc(mp) + (max ? ' / ' + perc(max) : '');
    if (this.ora.textContent !== s) this.ora.textContent = s;
  }

  /** Nagy felirat a képernyő közepén; null: eltűnik. @param {string|null} s @param {...Node} tobbi */
  nagy(s, ...tobbi) {
    this.takaro.hidden = s === null;
    this.takaro.replaceChildren(el('div', {}, s || ''), ...tobbi);
  }

  /** @param {number} tol @param {string} [felirat] */
  async visszaszamlal(tol = 3, felirat = '') {
    for (let n = tol; n > 0; n--) {
      this.nagy(String(n), el('p', { className: 'takaro-sugo' }, felirat));
      await this.kell(var_(1000));
    }
    this.nagy(null);
  }

  /** Teljes képernyő, ha a böngésző engedi. */
  teljesKepernyo() {
    return lepes(() => this.gyoker.requestFullscreen({ navigationUI: 'hide' }));
  }

  /** Teljes képernyő és rögzített állás. Ha a telefon nem engedi, megkéri a felhasználót. @param {'allo'|'fekvo'} allas */
  async allas(allas) {
    this.nagy('Képernyő beállítása…');
    await this.teljesKepernyo();
    await lepes(() => /** @type {any} */ (screen.orientation).lock(allas === 'allo' ? 'portrait' : 'landscape'));
    const jo = () => (allas === 'allo' ? innerHeight >= innerWidth : innerWidth >= innerHeight);
    let megis = false;
    for (let k = 0; k < 10 && !jo(); k++) await var_(100);
    if (!jo() && this.gyoker.isConnected) {
      this.nagy(
        allas === 'allo' ? 'Fordítsd álló helyzetbe a telefont!' : 'Fordítsd fekvő helyzetbe a telefont!',
        el('button', { className: 'gomb', type: 'button', onclick: () => (megis = true) }, 'Indítás így is'),
      );
      while (!jo() && !megis && this.gyoker.isConnected) await var_(150);
    }
    await var_(400);
  }

  bezar() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (this.video) this.video.srcObject = null;
    this.gyoker.remove();
    document.body.classList.remove('szinpad-nyitva');
    if (nyitott === this) nyitott = null;
  }
}

/** Képkockánként hívja fn-t az eltelt idővel, amíg le nem állítják. @param {(dt:number) => void} fn */
export function animal(fn) {
  let elozo = performance.now();
  let fut = true;
  const lep = (/** @type {number} */ most) => {
    if (!fut) return;
    fn(Math.min(0.25, Math.max(0, (most - elozo) / 1000)));
    elozo = most;
    requestAnimationFrame(lep);
  };
  requestAnimationFrame(lep);
  return () => {
    fut = false;
  };
}

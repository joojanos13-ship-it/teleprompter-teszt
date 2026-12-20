// Teljes képernyős „színpad” a felvételhez, visszajátszáshoz és élő követéshez.
import { el, var_ } from './dom.js';

export class Szinpad {
  /** @param {{video?:boolean, sugo?:string}} [b] */
  constructor(b = {}) {
    this.video = /** @type {HTMLVideoElement|null} */ (
      b.video ? el('video', { className: 'elonezet', muted: true, playsInline: true, autoplay: true }) : null
    );
    this.doboz = el('div', { className: 'szoveg-doboz' });
    this.jelzo = el('span', { className: 'jelzo' });
    this.ora = el('span', { className: 'ora' });
    this.sugo = el('div', { className: 'sugo' }, b.sugo || '');
    this.gombok = el('div', { className: 'gombsor' });
    this.takaro = el('div', { className: 'takaro', hidden: true });
    this.gyoker = el(
      'div',
      { className: 'szinpad' + (b.video ? ' videos' : '') },
      this.video,
      el('div', { className: 'felso' }, this.jelzo, this.ora),
      this.sugo,
      this.doboz,
      this.gombok,
      this.takaro,
    );
    document.body.append(this.gyoker);
    document.body.classList.add('szinpad-nyitva');
  }

  /** @param {string} felirat @param {string} osztaly @param {() => void} fn */
  gomb(felirat, osztaly, fn) {
    const g = el('button', { className: 'gomb ' + osztaly, onclick: fn }, felirat);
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
    const f = (/** @type {number} */ x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
    this.ora.textContent = f(mp) + (max ? ' / ' + f(max) : '');
  }

  /** Nagy felirat a képernyő közepén; null: eltűnik. @param {string|null} s @param {...Node} tobbi */
  nagy(s, ...tobbi) {
    this.takaro.hidden = s === null;
    this.takaro.replaceChildren(el('div', {}, s || ''), ...tobbi);
  }

  async visszaszamlal() {
    for (const n of ['3', '2', '1']) {
      this.nagy(n);
      await var_(1000);
    }
    this.nagy(null);
  }

  /** Teljes képernyő és rögzített állás. Ha a telefon nem engedi, megkéri a felhasználót. @param {'allo'|'fekvo'} allas */
  async allas(allas) {
    // A telefon a teljes képernyő vagy az elforgatás kérésére néha nem válaszol. Ezért egyikre sem várunk sokáig.
    this.nagy('Képernyő beállítása…');
    /** @type {string[]} */ const naplo = [];
    /** @param {string} nev @param {() => Promise<any>} fn */
    const lepes = async (nev, fn) => {
      const valasz = await Promise.race([
        (async () => fn())().then(() => 'rendben', (h) => h?.name || 'hiba'),
        var_(2000).then(() => 'nem válaszolt'),
      ]);
      naplo.push(`${nev}: ${valasz}`);
    };
    await lepes('teljes képernyő', () => this.gyoker.requestFullscreen({ navigationUI: 'hide' }));
    await lepes('elforgatás', () => /** @type {any} */ (screen.orientation).lock(allas === 'allo' ? 'portrait' : 'landscape'));
    const jo = () => (allas === 'allo' ? innerHeight >= innerWidth : innerWidth >= innerHeight);
    let megis = false;
    for (let k = 0; k < 10 && !jo(); k++) await var_(100);
    if (!jo()) {
      this.nagy(
        allas === 'allo' ? 'Fordítsd álló helyzetbe a telefont!' : 'Fordítsd fekvő helyzetbe a telefont!',
        el('button', { className: 'gomb', onclick: () => (megis = true) }, 'Indítás így is'),
      );
      while (!jo() && !megis) await var_(150);
    }
    this.nagy(null);
    await var_(500);
    naplo.push(`képernyő: ${innerWidth}×${innerHeight}${megis ? ' (indítás így is)' : ''}`);
    return naplo.join('; ');
  }

  bezar() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (this.video) this.video.srcObject = null;
    this.gyoker.remove();
    document.body.classList.remove('szinpad-nyitva');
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

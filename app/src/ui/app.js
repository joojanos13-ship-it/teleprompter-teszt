// Útvonalak: a cím # utáni része dönti el, melyik oldal látszik. Így a telefon Vissza gombja is működik.
import { megszakadtak } from '../storage/db.js';
import { el, hibaSzoveg } from './dom.js';
import { fejlec } from './header.js';
import { probaOldal } from './rehearsal.js';
import { szinpadElhagyas } from './stage.js';
import { listaOldal, szovegOldal } from './texts.js';
import { felvetelOldal, videoOldal, videokOldal } from './videos.js';

/** @typedef {{elem: HTMLElement, elhagy?: () => any}} Oldal */

/** @type {Record<string, (id: string) => Promise<Oldal|null>>} */
const UTAK = {
  '': listaOldal,
  szoveg: szovegOldal,
  proba: probaOldal,
  felvetel: felvetelOldal,
  videok: videokOldal,
  video: videoOldal,
};

const fo = /** @type {HTMLElement} */ (document.getElementById('fo'));
/** @type {Oldal|null} */ let most = null;
let sorszam = 0;

async function mutat() {
  const en = ++sorszam;
  szinpadElhagyas();
  const [, nev = '', id = ''] = location.hash.split('/');
  try {
    // Előbb ment az elhagyott oldal, hogy az új már a friss adatot lássa.
    const regi = most;
    most = null;
    await regi?.elhagy?.();
    const oldal = await (UTAK[nev] || listaOldal)(id);
    if (en !== sorszam) {
      oldal?.elhagy?.();
      return;
    }
    if (!oldal) {
      location.replace('#/');
      return;
    }
    most = oldal;
    fo.replaceChildren(oldal.elem);
    scrollTo(0, 0);
  } catch (h) {
    console.error(h);
    if (en === sorszam) fo.replaceChildren(fejlec('Hiba történt', '#/'), el('p', { className: 'uzenet baj', role: 'alert' }, hibaSzoveg(h)));
  }
}

/** @type {string[]} */ const bajok = [];
if (!isSecureContext) bajok.push('Ez az oldal nem biztonságos (https) címen fut, ezért a kamera és a mikrofon nem fog működni.');
if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
  bajok.push('Ez a böngésző nem tud felvenni. Nyisd meg az oldalt a Google Chrome-ban.');
}
if (/FBAN|FBAV|Instagram|; wv\)/i.test(navigator.userAgent)) {
  bajok.push('Az oldal egy másik app beépített böngészőjében nyílt meg. Másold ki a címet, és nyisd meg a Google Chrome-ban.');
}
for (const b of bajok) fo.before(el('p', { className: 'uzenet baj', role: 'alert' }, b));

addEventListener('hashchange', mutat);
const mentett = await megszakadtak().catch(() => 0);
if (mentett) {
  const sav = el(
    'p',
    { className: 'uzenet', role: 'status' },
    mentett === 1 ? 'Egy felvételed megszakadt, de ami elkészült belőle, megvan. ' : `${mentett} felvételed megszakadt, de ami elkészült belőlük, megvan. `,
    el('a', { href: '#/videok', onclick: () => sav.remove() }, 'Megnézem'),
  );
  fo.before(sav);
}
mutat();

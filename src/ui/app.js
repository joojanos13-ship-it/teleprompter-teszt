// A tesztoldal összeállítása.
import { el } from './dom.js';
import { t1, t2, hangKapcsolo } from './t1-t2.js';
import { t3, t4 } from './t3-t4.js';
import { t5 } from './t5.js';
import { t6 } from './t6.js';
import { t7 } from './t7.js';
import { nezesproba } from './gaze.js';
import { eredmenylap, itelet, NEVEK } from './report.js';
import { eszkozAdatok } from './device.js';
import { eredmenyek, mindentTorol } from '../storage/store.js';

const fo = /** @type {HTMLElement} */ (document.getElementById('fo'));

/** @type {string[]} */ const bajok = [];
if (!isSecureContext) bajok.push('Ez az oldal nem biztonságos (https) címen fut, ezért a kamera és a mikrofon nem fog működni.');
if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
  bajok.push('Ez a böngésző nem tud felvenni. Nyisd meg az oldalt a Google Chrome-ban.');
}
if (/FBAN|FBAV|Instagram|; wv\)/i.test(navigator.userAgent)) {
  bajok.push('Az oldal egy másik app beépített böngészőjében nyílt meg. Másold ki a címet, és nyisd meg a Google Chrome-ban.');
}

const osszegzes = el('nav', { className: 'osszegzes', 'aria-label': 'Tesztek állapota' });
const lap = el('textarea', { readOnly: true, rows: 14, 'aria-label': 'Eredménylap' });
const masolva = el('p', { className: 'uzenet', hidden: true, role: 'status' });

const kapcsolo = hangKapcsolo();

fo.append(
  ...bajok.map((b) => el('p', { className: 'baj', role: 'alert' }, b)),
  osszegzes,
  kapcsolo.elem,
  t1('allo', kapcsolo.be),
  t1('fekvo', kapcsolo.be),
  t2(),
  t3(kapcsolo.be),
  t4(),
  t5(kapcsolo.be),
  t6(),
  t7(),
  nezesproba(kapcsolo.be),
  el(
    'section',
    { className: 'kartya', id: 'eredmenylap' },
    el('h2', {}, 'Eredménylap'),
    el('p', {}, 'Ha végeztél, másold ki, és illeszd be a Claude Code-ba. A telefon és a laptop külön lapot ad, mindkettő kell.'),
    lap,
    el('button', { className: 'gomb fo', onclick: masol }, 'Eredménylap másolása'),
    masolva,
    el(
      'button',
      {
        className: 'gomb halk',
        onclick: async () => {
          if (!confirm('Törlöd az összes eredményt és a próba hangját erről a készülékről?')) return;
          await mindentTorol().catch(() => {});
          location.reload();
        },
      },
      'Minden eredmény törlése',
    ),
  ),
);

async function masol() {
  await frissit();
  try {
    await navigator.clipboard.writeText(lap.value);
  } catch {
    lap.focus();
    lap.select();
    document.execCommand('copy');
  }
  masolva.hidden = false;
  masolva.textContent = 'Kimásolva. Most illeszd be a Claude Code-ba.';
}

const eszkoz = eszkozAdatok();

async function frissit() {
  const mind = eredmenyek();
  osszegzes.replaceChildren(
    ...NEVEK.map(([id, nev]) => {
      const [allapot, szoveg] = itelet(id, mind);
      return el('a', { href: '#' + id, className: 'pont ' + allapot }, el('b', {}, nev), el('span', {}, szoveg));
    }),
  );
  lap.value = eredmenylap(mind, await eszkoz, new Date().toLocaleString('hu-HU'));
}
addEventListener('eredmeny-valtozott', frissit);
frissit();

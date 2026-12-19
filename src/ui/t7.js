// T7: felvétel és beszédfelismerés egyszerre. Az egyetlen hely, ahol a kettő szándékosan együtt fut.
import { BongeszoFelismero, hangsavTamogatas } from '../recognizer/recognizer.js';
import { Felvevo, hangKeres, lezar } from '../recorder/camera.js';
import { Hangmero } from '../tempo/audio.js';
import { percentilis } from '../tempo/vad.js';
import { ujMeres } from '../storage/store.js';
import { t7Kovetkeztetes } from './t7-result.js';
import { Szinpad } from './stage.js';
import { kartya } from './card.js';
import { hibaLista } from './t3-t4.js';
import { ebren, felismeroEngedely, var_ } from './dom.js';

const HOSSZ = 10;

/** @param {Szinpad} sz @param {{felvetel:boolean, felismeres:boolean, elobb:'felvetel'|'felismeres'}} b */
async function futam(sz, b) {
  /** @type {MediaStream|null} */ let stream = null;
  /** @type {Hangmero|null} */ let mero = null;
  /** @type {Felvevo|null} */ let fel = null;
  const r = { db: null, szavak: null, hiba: '', bajt: 0 };
  /** @type {any} */ const ki = r;
  const f = b.felismeres ? new BongeszoFelismero() : null;
  /** @type {number[]} */ const szintek = [];
  const felvetelIndul = async () => {
    stream = await navigator.mediaDevices.getUserMedia({ audio: hangKeres(false) });
    mero = new Hangmero(stream);
    fel = new Felvevo(stream, false);
    fel.indul();
  };
  let szoveg = '';
  if (f) f.onSzoveg = (s) => s.length > szoveg.length && (szoveg = s);
  try {
    if (b.felismeres && b.elobb === 'felismeres') {
      f?.indul();
      await var_(1200);
    }
    if (b.felvetel) await felvetelIndul();
    if (b.felismeres && b.elobb === 'felvetel') {
      if (b.felvetel) await var_(1200);
      f?.indul();
    }
    const t0 = performance.now();
    while (performance.now() - t0 < HOSSZ * 1000) {
      sz.ido((performance.now() - t0) / 1000, HOSSZ);
      if (mero) szintek.push(/** @type {Hangmero} */ (mero).szint());
      await var_(50);
    }
    if (f) await var_(1000);
  } catch (h) {
    ki.hiba = /** @type {Error} */ (h).name || String(h);
  } finally {
    f?.leall();
    if (fel) ki.bajt = (await /** @type {Felvevo} */ (fel).leall()).blob.size;
    /** @type {Hangmero|null} */ (mero)?.bezar();
    lezar(stream);
  }
  if (b.felvetel) ki.db = szintek.length ? percentilis(szintek, 0.85) : -100;
  if (f) {
    ki.szavak = szoveg ? szoveg.split(/\s+/).length : 0;
    if (Object.keys(f.szamlalo.hibak).length) ki.hiba = [ki.hiba, hibaLista(f.szamlalo.hibak)].filter(Boolean).join('; ');
  }
  return ki;
}

export function t7() {
  const k = kartya({
    id: 't7',
    cim: 'T7 · Felvétel és felismerés egyszerre (telefonon)',
    mire: 'Csak igazoljuk, hogy a telefonod nem tudja egyszerre a kettőt. Nem baj, ha nem sikerül, erre számítunk.',
    lepesek: [
      'Négy rövid próba fut le magától, összesen kb. 1 perc.',
      'Közben végig beszélj folyamatosan, például meséld el a mai napodat.',
    ],
    kerdesek: [],
  });
  k.vezerles(
    k.gomb('● Indítás', async () => {
      if (!felismeroEngedely()) return;
      const sz = new Szinpad({ sugo: 'Beszélj folyamatosan, normál hangerővel, amíg le nem telik!' });
      sz.doboz.classList.add('nagybetus');
      const alvas = await ebren();
      const PROBAK = /** @type {const} */ ([
        ['Csak felvétel', { felvetel: true, felismeres: false, elobb: 'felvetel' }],
        ['Csak felismerés', { felvetel: false, felismeres: true, elobb: 'felismeres' }],
        ['Felvétel, majd felismerés', { felvetel: true, felismeres: true, elobb: 'felvetel' }],
        ['Felismerés, majd felvétel', { felvetel: true, felismeres: true, elobb: 'felismeres' }],
      ]);
      const er = [];
      try {
        const hangsav = hangsavTamogatas();
        await var_(800);
        await sz.visszaszamlal();
        for (const [n, [nev, b]] of PROBAK.entries()) {
          sz.jelez(`${n + 1}. próba a 4-ből`, 'zold');
          sz.doboz.textContent = `Beszélj folyamatosan!\n\n${nev}`;
          er.push(await futam(sz, b));
          await var_(800); // a mikrofon elengedéséhez
        }
        const ir = (/** @type {any} */ x) =>
          [
            x.db !== null ? `felvett hangerő ${x.db.toFixed(0)} dB` : '',
            x.szavak !== null ? `${x.szavak} felismert szó` : '',
            x.hiba ? `hiba: ${x.hiba}` : '',
          ].filter(Boolean).join(', ');
        const kov = t7Kovetkeztetes(er);
        ujMeres(
          't7',
          [
            ...PROBAK.map(([nev], n) => /** @type {[string, string]} */ ([nev, ir(er[n])])),
            ['Felismerő kész hangsávból', hangsav],
            ['Következtetés', kov.reszletes],
          ],
          { kov: kov.rovid },
        );
      } finally {
        alvas();
        sz.bezar();
      }
    }),
  );
  return k.elem;
}

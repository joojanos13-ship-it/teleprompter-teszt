// T6: élő szókövetés.
import { feldolgoz } from '../script/words.js';
import { ELO } from '../script/samples.js';
import { Szokoveto } from '../recognizer/follower.js';
import { BongeszoFelismero } from '../recognizer/recognizer.js';
import { EloOra } from '../prompter/clock.js';
import { PrompterNezet } from '../prompter/view.js';
import { Koppintasmero } from '../prompter/taps.js';
import { ujMeres } from '../storage/store.js';
import { Szinpad, animal } from './stage.js';
import { kartya } from './card.js';
import { hibaLista } from './t3-t4.js';
import { androidos } from './device.js';
import { ebren, felismeroEngedely, felismeroHiba } from './dom.js';

export function t6() {
  const k = kartya({
    id: 't6',
    cim: 'T6 · Élő szókövetés (laptopon)',
    mire: 'Veled tart-e a szöveg, ha élőben figyeli, mit mondasz? Ezt a laptopodon, Chrome-ban csináld. Internet kell hozzá, és a hangod külső kiszolgálóra mehet.',
    lepesek: [
      'Nyisd meg ugyanezt a címet a laptopodon, Chrome-ban.',
      'Olvasd a szöveget. Közben néha kattints arra a szóra, amit éppen mondasz.',
      'Az IMPROVIZÁLJ jelzésnél nyomd meg a sárga gombot vagy a szóközt, mondj valami mást 10 másodpercig, nyomd meg újra, és olvass tovább.',
      'A laptopon külön eredménylap készül. Azt is másold ki.',
    ],
    kerdesek: [
      { kulcs: 'lemarad', kerdes: 'Végig legfeljebb 1 sorral maradt le rólad a kiemelés?' },
      { kulcs: 'visszatalal', kerdes: 'Improvizáció és kihagyott mondat után visszatalált?' },
    ],
  });

  k.vezerles(
    k.gomb('● Indítás', async () => {
      if (!felismeroEngedely()) return;
      const szoveg = feldolgoz(ELO);
      const f = new BongeszoFelismero();
      const kov = new Szokoveto(szoveg.szavak);
      const ora = new EloOra(szoveg.szavak);
      const mero = new Koppintasmero();
      const sz = new Szinpad({ sugo: 'Olvass hangosan. Néha kattints arra a szóra, amit éppen mondasz.' });
      let mutatott = 0;
      const nezet = new PrompterNezet(sz.doboz, szoveg, {
        onKoppintas: (i) => mero.rogzit(nezet.sorElteres(i, mutatott)),
      });
      const alvas = await ebren();

      /** @type {{kezd:number, vege:number, hely:number, csuszas:number, vissza:number|null}[]} */ const improk = [];
      /** @type {any} */ let impro = null;
      let hiba = '';
      let leghosszabb = 0;
      let utolso = 0;
      /** @type {(e: KeyboardEvent) => void} */ let billentyu = () => {};
      const t0 = performance.now();
      const most = () => (performance.now() - t0) / 1000;
      try {
        await new Promise((kesz) => {
          f.onSzoveg = (s) => {
            const t = most();
            if (!kov.frissit(s, t)) return;
            if (!impro) {
              if (utolso) leghosszabb = Math.max(leghosszabb, t - utolso);
              const u = improk[improk.length - 1];
              if (u && u.vissza === null) u.vissza = t - u.vege;
            }
            utolso = t;
            ora.talalat(t, kov.szo);
          };
          f.onHiba = (kod, vegzetes) => {
            sz.jelez(felismeroHiba(kod), 'voros');
            if (vegzetes) {
              hiba = felismeroHiba(kod);
              kesz(null);
            }
          };
          const valt = () => {
            const t = most();
            if (!impro) {
              impro = { kezd: t, hely: Math.max(0, kov.szo) };
              gomb.textContent = 'Vissza a szöveghez';
            } else {
              const csuszas = nezet.sorElteres(impro.hely, Math.max(0, kov.szo));
              improk.push({ ...impro, vege: t, csuszas, vissza: null });
              impro = null;
              utolso = 0; // az improvizáció nem számít lemaradásnak
              gomb.textContent = 'Improvizálok';
            }
          };
          const gomb = sz.gomb('Improvizálok', 'sarga', () => {
            valt();
            gomb.blur(); // a szóköz ne nyomja meg még egyszer
          });
          sz.gomb('■ Leállítás', 'piros', () => kesz(null));
          billentyu = (e) => {
            if (e.code === 'Space' && !e.repeat) {
              e.preventDefault();
              valt();
            }
          };
          addEventListener('keydown', billentyu);
          const stop = animal((dt) => {
            const t = most();
            const hely = ora.hely(t);
            mutatott = Math.min(szoveg.szavak.length - 1, Math.floor(hely));
            nezet.mutat(hely, mutatott, dt);
            sz.ido(t);
            if (impro) sz.jelez('Improvizáció', 'sarga');
            else if (!kov.talalatok.length) sz.jelez(f.szamlalo.esemeny ? 'Hallak, keresem a helyet' : 'Figyelek…');
            else sz.jelez(t - utolso < 3 ? '● Követem' : 'Várok rád', t - utolso < 3 ? 'zold' : 'sarga');
            if (!sz.gyoker.isConnected) stop();
          });
          f.indul();
        });
      } finally {
        removeEventListener('keydown', billentyu);
        f.leall();
        alvas();
        nezet.bezar();
        sz.bezar();
      }
      if (hiba) throw new Error(hiba);
      ujMeres('t6', [
        ['Hol futott', androidos ? 'androidos készüléken' : 'asztali gépen vagy laptopon'],
        ['Idő és végpont', `${most().toFixed(0)} mp, a(z) ${kov.szo + 1}. szónál ért véget (összesen ${szoveg.szavak.length})`],
        ['Találatok', `${kov.talalatok.length} a(z) ${kov.vizsgalt} felismert szövegváltozatból`],
        ['Leghosszabb idő két találat között', `${leghosszabb.toFixed(1)} mp`],
        ['Becsült tempó', `${ora.tempo.toFixed(2)} szótag/mp`],
        ...improk.map((x, n) => /** @type {[string, string]} */ ([
          `Improvizáció ${n + 1}.`,
          `${(x.vege - x.kezd).toFixed(0)} mp, közben ${x.csuszas} sort csúszott, ${x.vissza === null ? 'nem talált vissza' : 'visszatalált ' + x.vissza.toFixed(1) + ' mp alatt'}`,
        ])),
        ...mero.sorok(),
        ['Felismerő', `${f.szamlalo.esemeny} esemény, ${f.szamlalo.ujrainditas} újraindulás, hibák: ${hibaLista(f.szamlalo.hibak)}`],
      ]);
    }),
  );
  return k.elem;
}

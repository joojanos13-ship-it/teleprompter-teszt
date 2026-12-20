// Nézéspróba: keskeny szövegsáv közvetlenül a kamera mellett. Látszik-e így is, hogy olvasol?
import { feldolgoz } from '../script/words.js';
import { NEZO } from '../script/samples.js';
import { atlagProfil } from '../tempo/profile.js';
import { modosit } from '../storage/store.js';
import { kartya } from './card.js';
import { mertTempo } from './t5.js';
import { videoFelvetel, videoEredmeny, kepMeret } from './video-record.js';
import { el, var_ } from './dom.js';

const BETU = { min: 22, max: 46, lepes: 4, alap: 30 };

/** Fekvő telefonnál melyik szélen van a szelfikamera? 90 fok: a telefon teteje balra néz. @param {number} fok */
export const kameraOldal = (fok) => (fok === 270 ? 'jobb' : 'bal');

/** @param {() => boolean} javitas */
export function nezesproba(javitas) {
  /** @type {[string, string][]} */ const valaszok = [
    ['nemzavaro', 'Nem zavaró'],
    ['kicsit', 'Kicsit látszik'],
    ['nagyon', 'Nagyon látszik'],
    ['kihagyva', 'Nem próbáltam'],
  ];
  const k = kartya({
    id: 'nez',
    cim: 'Nézéspróba (telefonon)',
    mire: 'Látszik-e, hogy olvasol, ha a szöveg keskeny sávban, közvetlenül a kamera mellett fut? Kb. fél perces felvétel.',
    lepesek: [
      'Állítsd a telefont szemmagasságba, támaszd meg, és nyomd meg az indítást. Fekvőnél előbb fordítsd el.',
      'Állítsd be a betűméretet úgy, hogy kb. 1 méterről is kényelmesen olvasd.',
      'Nyomd meg az Indulhat gombot, és lépj hátra kb. 1 méterre. Erre 8 másodperced van.',
      'Maradj csendben, amíg kéri, aztán olvasd a szöveget. A végén magától leáll.',
      'Nézd vissza, és a szemedet figyeld. Elég az egyik állás, de jó, ha mindkettőt kipróbálod.',
    ],
    kerdesek: [
      { kulcs: 'nezallo', kerdes: 'ÁLLÓ videó: látszik, hogy olvasol?', valaszok },
      { kulcs: 'nezfekvo', kerdes: 'FEKVŐ videó: látszik, hogy olvasol?', valaszok },
      { kulcs: 'olvashato', kerdes: 'Kényelmesen el tudtad olvasni a szöveget?' },
    ],
  });

  let betu = BETU.alap;
  const helyek = { allo: el('div'), fekvo: el('div') };
  k.eredmenyHely.append(helyek.allo, helyek.fekvo);

  /** @param {'allo'|'fekvo'} allas */
  const felvesz = async (allas) => {
    const szoveg = feldolgoz(NEZO);
    const { tempo } = mertTempo();
    let oldal = kameraOldal(screen.orientation?.angle ?? 90);
    let sav = '';
    const e = await videoFelvetel({
      allas,
      javitas: javitas(),
      szoveg,
      profil: atlagProfil(szoveg.szavak, tempo),
      szunet: true,
      max: 75,
      vonal: allas === 'allo' ? 0.14 : 0.5,
      osztaly: `sav sav-${allas}`,
      vegenLeall: true,
      elokeszit: async (sz, nezet) => {
        oldal = kameraOldal(screen.orientation?.angle ?? 90);
        const rajzol = () => {
          sz.gyoker.style.setProperty('--betu', betu + 'px');
          sz.gyoker.classList.toggle('sav-jobb', allas === 'fekvo' && oldal === 'jobb');
          nezet.meretez();
          nezet.mutat(0, 0, 1);
        };
        rajzol();
        sz.nagy(null);
        await new Promise((kesz) => {
          sz.gomb('A−', 'halk', () => ((betu = Math.max(BETU.min, betu - BETU.lepes)), rajzol())).setAttribute('aria-label', 'Kisebb betű');
          sz.gomb('A+', 'halk', () => ((betu = Math.min(BETU.max, betu + BETU.lepes)), rajzol())).setAttribute('aria-label', 'Nagyobb betű');
          if (allas === 'fekvo') {
            sz.gomb('Szöveg a másik oldalra', 'halk', () => ((oldal = oldal === 'bal' ? 'jobb' : 'bal'), rajzol()));
          }
          sz.gomb('Indulhat', 'fo', () => kesz(null));
        });
        sz.gombok.replaceChildren();
        sav = `${sz.doboz.clientWidth} képpont széles, ${betu}-es betű${allas === 'fekvo' ? `, ${oldal} oldalon (elforgatás: ${screen.orientation?.angle ?? '?'} fok)` : ''}`;
        for (let n = 8; n > 0; n--) {
          sz.nagy(String(n), el('p', { className: 'takaro-sugo' }, 'Lépj hátra kb. 1 méterre.'));
          await var_(1000);
        }
        sz.gyoker.classList.add('felveszi');
      },
    });
    const nev = allas === 'allo' ? 'Álló' : 'Fekvő';
    const ki = videoEredmeny(e.felvetel.blob, `teleprompter-nezesproba-${allas}`);
    const regi = /** @type {HTMLVideoElement|null} */ (helyek[allas].querySelector('video'));
    if (regi) URL.revokeObjectURL(regi.src);
    helyek[allas].replaceChildren(el('h3', {}, `${nev} nézéspróba`), ki.elem);
    const kep = await kepMeret(ki.url);
    modosit('nez', (x) => {
      x.mikor = new Date().toLocaleString('hu-HU');
      // A másik állás mérése és válasza megmarad.
      x.sorok = [
        ...x.sorok.filter(([c]) => !c.startsWith(nev)),
        [`${nev}, szövegsáv`, sav],
        [`${nev}, felvétel`, `${kep}, ${e.felvetel.hossz.toFixed(0)} mp, ${(e.felvetel.blob.size / 1e6).toFixed(0)} MB, ${e.vege}`],
        [`${nev}, indítás`, e.inditas],
      ];
      delete x.valaszok['nez' + allas];
    });
  };

  k.vezerles(
    k.gomb('● Nézéspróba, álló', () => felvesz('allo')),
    k.gomb('● Nézéspróba, fekvő', () => felvesz('fekvo')),
  );
  return k.elem;
}

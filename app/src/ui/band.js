// A szövegsáv beállítása élő képen: betűméret, szélesség, olvasási vonal, háttér.
import { beallit, beallitas } from '../storage/settings.js';
import { el } from './dom.js';

/** Fekvő telefonnál melyik szélen van a szelfikamera? 90 fok: a telefon teteje balra néz. @param {number} fok */
export const kameraOldal = (fok) => (fok === 270 ? 'jobb' : 'bal');

/** Feliratos csúszka. @param {string} nev @param {number} ertek @param {number} min @param {number} max @param {number} lepes @param {(ertek:number) => void} fn */
export const csuszka = (nev, ertek, min, max, lepes, fn) =>
  el(
    'label',
    { className: 'csuszka' },
    el('span', {}, nev),
    el('input', { type: 'range', min, max, step: lepes, value: ertek, oninput: (/** @type {any} */ e) => fn(Number(e.target.value)) }),
  );

/**
 * @param {import('./stage.js').Szinpad} sz
 * @param {import('../prompter/view.js').PrompterNezet} nezet
 * @param {'allo'|'fekvo'} allas
 */
export function szovegsav(sz, nezet, allas) {
  const sav = beallitas()[allas];
  let oldal = kameraOldal(screen.orientation?.angle ?? 90);

  const rajzol = () => {
    const s = sz.gyoker.style;
    s.setProperty('--betu', sav.betu + 'px');
    s.setProperty('--szelesseg', String(sav.szelesseg));
    s.setProperty('--hatter', String(sav.hatter));
    sz.gyoker.classList.toggle('sav-jobb', allas === 'fekvo' && oldal === 'jobb');
    nezet.vonalHely(sav.vonal);
    nezet.meretez();
    nezet.mutat(0, 0, 1);
  };

  /** @param {string} nev @param {'betu'|'szelesseg'|'vonal'|'hatter'} kulcs @param {number} min @param {number} max @param {number} lepes */
  const cs = (nev, kulcs, min, max, lepes) =>
    csuszka(nev, sav[kulcs], min, max, lepes, (ertek) => {
      sav[kulcs] = ertek;
      rajzol();
      beallit({ [allas]: sav });
    });

  const panel = el(
    'div',
    { className: 'panel', hidden: true },
    cs('Betűméret', 'betu', 20, 60, 2),
    cs('Sáv szélessége', 'szelesseg', 6, 16, 0.4),
    cs('Olvasási vonal helye', 'vonal', 0.1, 0.9, 0.05),
    cs('Háttér sötétsége', 'hatter', 0, 1, 0.05),
  );
  sz.gyoker.append(panel);
  rajzol();

  return {
    nyitCsuk: () => (panel.hidden = !panel.hidden),
    masikOldal: () => {
      oldal = oldal === 'bal' ? 'jobb' : 'bal';
      rajzol();
    },
    kesz: () => panel.remove(),
  };
}

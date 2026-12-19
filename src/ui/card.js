// Egy teszt kártyája: leírás, gombok, mért értékek, kérdések, megjegyzés.
import { el, hibaSzoveg } from './dom.js';
import { eredmenyek, modosit } from '../storage/store.js';
import { itelet } from './report.js';

/**
 * @param {Object} b
 * @param {string} b.id
 * @param {string} b.cim
 * @param {string} b.mire
 * @param {(string|Node)[]} b.lepesek
 * @param {Node[]} [b.vezerles]
 * @param {{kulcs:string, kerdes:string, valaszok?:[string,string][]}[]} b.kerdesek
 * @param {boolean} [b.mindigKerdez] a kérdések mérés nélkül is megválaszolhatók
 */
export function kartya(b) {
  const meres = el('dl', { className: 'meres' });
  const kerdes = el('div', { className: 'kerdesek' });
  const cimke = el('span', { className: 'cimke' });
  const uzenet = el('p', { className: 'uzenet', hidden: true, role: 'alert' });
  const eredmenyHely = el('div');
  const megj = el('textarea', {
    rows: 2,
    placeholder: 'Megjegyzés (nem kötelező)',
    'aria-label': 'Megjegyzés',
    onchange: () => modosit(b.id, (e) => (e.megj = megj.value.trim())),
  });

  const kartyaElem = el(
    'section',
    { className: 'kartya', id: b.id },
    el('h2', {}, b.cim, cimke),
    el('p', {}, b.mire),
    el('ol', {}, ...b.lepesek.map((l) => el('li', {}, l))),
    ...(b.vezerles || []),
    uzenet,
    eredmenyHely,
    meres,
    kerdes,
    megj,
  );

  function frissit() {
    const e = eredmenyek()[b.id];
    const [allapot, szoveg] = itelet(b.id, eredmenyek());
    cimke.textContent = szoveg;
    cimke.className = 'cimke ' + allapot;
    meres.replaceChildren(...(e?.sorok || []).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]));
    const lehet = b.mindigKerdez || !!e?.sorok.length;
    kerdes.replaceChildren(
      ...(lehet ? b.kerdesek : []).map((k) =>
        el(
          'fieldset',
          {},
          el('legend', {}, k.kerdes),
          ...(k.valaszok || [['igen', 'Igen'], ['nem', 'Nem']]).map(([ertek, felirat]) =>
            el(
              'button',
              {
                className: 'valasz' + (e?.valaszok[k.kulcs] === ertek ? ' kivalasztva' : ''),
                'aria-pressed': String(e?.valaszok[k.kulcs] === ertek),
                onclick: () => modosit(b.id, (x) => (x.valaszok[k.kulcs] = ertek)),
              },
              felirat,
            ),
          ),
        ),
      ),
    );
    megj.hidden = !lehet;
    if (document.activeElement !== megj) megj.value = e?.megj || '';
  }
  addEventListener('eredmeny-valtozott', frissit);
  frissit();

  return {
    elem: kartyaElem,
    eredmenyHely,
    /** @param {string} s */
    uzen(s) {
      uzenet.textContent = s;
      uzenet.hidden = !s;
    },
    /** Gomb, amely közben tiltva van, és a hibát a kártyán írja ki. @param {string} felirat @param {() => any} fn @param {string} [osztaly] */
    gomb(felirat, fn, osztaly = 'fo') {
      const g = el(
        'button',
        {
          className: 'gomb ' + osztaly,
          onclick: async () => {
            g.disabled = true;
            this.uzen('');
            try {
              await fn();
            } catch (h) {
              console.error(h);
              this.uzen(hibaSzoveg(h));
            } finally {
              g.disabled = false;
            }
          },
        },
        felirat,
      );
      return g;
    },
    /** @param {...Node} n */
    vezerles(...n) {
      uzenet.before(...n);
    },
  };
}

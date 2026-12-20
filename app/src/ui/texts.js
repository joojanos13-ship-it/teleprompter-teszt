// Szövegek: lista és szerkesztő.
import { iras, irasMentes, irasok, irasTorles, ujId, videok } from '../storage/db.js';
import { szotagMp } from '../storage/settings.js';
import { tempoterv } from '../tempo/plan.js';
import { el, gomb, perc, torloGomb, uzenosav } from './dom.js';
import { fejlec } from './header.js';
import { VALTOZAT } from '../valtozat.js';

/** Cím híján a szöveg első szavai. @param {{cim:string, szoveg:string}} i */
export function cimke(i) {
  if (i.cim.trim()) return i.cim.trim();
  const szavak = i.szoveg.replace(/\[[^\]]*\]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!szavak.length) return 'Névtelen szöveg';
  return szavak.slice(0, 5).join(' ') + (szavak.length > 5 ? '…' : '');
}

const ALLAPOT = { nincs: 'nincs próba', friss: 'próba kész', atirt: 'próba óta átírva' };

/** @param {import('../storage/db.js').Iras} i */
function tenyek(i) {
  const t = tempoterv(i, szotagMp());
  const n = t.szoveg.szavak.length;
  return n ? `${n} szó, kb. ${perc(t.profil.hossz)}, ${ALLAPOT[t.allapot]}` : 'még üres';
}

export async function listaOldal() {
  const [mind, felvetelek] = await Promise.all([irasok(), videok()]);
  return {
    elem: el(
      'div',
      {},
      fejlec('Teleprompter'),
      mind.length
        ? el(
            'ul',
            { className: 'lista' },
            ...mind.map((i) => el('li', {}, el('a', { href: '#/szoveg/' + i.id }, el('b', {}, cimke(i)), el('span', {}, tenyek(i))))),
          )
        : el('p', { className: 'ures' }, 'Még nincs szöveged. Illeszd be az első posztodat, olvasd fel egyszer próbaképp, és már veheted is fel. A szövegek azon a készüléken maradnak, ahol beírtad őket.'),
      el('a', { className: 'gomb fo', href: '#/szoveg/uj' }, 'Új szöveg'),
      felvetelek.length > 0 && el('a', { className: 'gomb', href: '#/videok' }, `Videóim (${felvetelek.length})`),
      el('p', { className: 'sugo-szoveg' }, `Az app változata: ${VALTOZAT}`),
    ),
  };
}

/** @param {string} id */
export async function szovegOldal(id) {
  if (id === 'uj') {
    // Azonnal saját címet kap, hogy a Vissza gomb és az újratöltés is ugyanide hozzon.
    id = ujId();
    history.replaceState(null, '', '#/szoveg/' + id);
  }
  const i = (await iras(id)) || { id, cim: '', szoveg: '', modositva: Date.now() };
  const { elem: sav, uzen } = uzenosav();
  const cim = el('input', { type: 'text', value: i.cim, placeholder: 'Cím (nem kötelező)', 'aria-label': 'Cím', autocomplete: 'off' });
  const szoveg = el('textarea', { value: i.szoveg, rows: 12, placeholder: 'Ide írd vagy illeszd be a szöveget…', 'aria-label': 'Szöveg' });
  const adat = el('p', { className: 'tenyek' });
  const proba = el('a', { className: 'gomb', href: '#/proba/' + id }, 'Próba');
  const felvetel = el('a', { className: 'gomb', href: '#/felvetel/' + id }, 'Felvétel');
  const prompter = el('a', { className: 'gomb', href: '#/prompter/' + id }, 'Prompter külön kamerához');

  let torolve = false;
  let idozito = 0;
  let valtozott = false;
  const mentes = async () => {
    clearTimeout(idozito);
    if (!valtozott || torolve) return;
    valtozott = false;
    await irasMentes(id, { cim: cim.value, szoveg: szoveg.value, modositva: Date.now() });
  };
  const kiir = () => {
    const most = { ...i, szoveg: szoveg.value };
    const t = tempoterv(most, szotagMp());
    const ures = !t.szoveg.szavak.length;
    adat.textContent = ures ? '' : tenyek(most);
    // A következő lépés a kiemelt: próba nélkül a próba, utána a felvétel.
    for (const g of [proba, felvetel, prompter]) g.hidden = ures;
    proba.classList.toggle('fo', t.allapot === 'nincs');
    felvetel.classList.toggle('fo', t.allapot !== 'nincs');
    felvetel.textContent = t.allapot === 'nincs' ? 'Felvétel próba nélkül' : 'Felvétel';
  };
  const valtozas = () => {
    valtozott = true;
    clearTimeout(idozito);
    idozito = setTimeout(() => {
      kiir();
      mentes().catch((h) => uzen('A szöveget nem sikerült elmenteni: ' + h.message, true));
    }, 400);
  };
  cim.oninput = valtozas;
  szoveg.oninput = valtozas;
  const hatter = () => document.hidden && mentes().catch(() => {});
  document.addEventListener('visibilitychange', hatter);

  const jelzes = gomb('[nézz el] beszúrása', 'kicsi', () => {
    const { selectionStart: a, selectionEnd: b } = szoveg;
    const elott = szoveg.value.slice(0, a);
    szoveg.setRangeText((/\S$/.test(elott) ? ' ' : '') + '[nézz el] ', a, b, 'end');
    szoveg.focus();
    valtozas();
  }, uzen);

  kiir();
  return {
    elem: el(
      'div',
      {},
      fejlec('Szöveg', '#/'),
      sav,
      cim,
      szoveg,
      adat,
      jelzes,
      el('p', { className: 'sugo-szoveg' }, 'A szögletes zárójelbe írt utasítás látszik felvételkor, de nem kell kimondani.'),
      proba,
      felvetel,
      prompter,
      torloGomb('Szöveg törlése', 'Biztosan törlöd a szöveget és a próbáját?', async () => {
        torolve = true;
        await irasTorles(id);
        location.replace('#/');
      }, uzen),
    ),
    elhagy: async () => {
      document.removeEventListener('visibilitychange', hatter);
      await mentes();
    },
  };
}

// Szövegek: lista és szerkesztő.
import { hang, hangMentes, hangTorles, iras, irasMentes, irasok, irasTorles, ujId, videok } from '../storage/db.js';
import { szotagMp } from '../storage/settings.js';
import { atvitelNev, csomag, hova, kibont } from '../storage/transfer.js';
import { wavReszlet } from '../tempo/audio.js';
import { bekezdesek, reszCim, reszekre, reszProfil } from '../tempo/parts.js';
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

/** A következő szövegoldalon megjelenő üzenet (például betöltés után). */
let kovUzenet = '';

/**
 * Az átküldött fájl betöltése. @param {File} fajl
 * @returns {Promise<string|null>} a szöveg azonosítója, vagy null, ha nincs benne szöveg
 */
async function betolt(fajl) {
  if (fajl.size > 5e6) throw new Error('Ez a fájl túl nagy egy szöveghez. Az appból átküldött szöveg legfeljebb pár száz kilobájt.');
  const k = kibont(await fajl.text(), fajl.name);
  if (!k) return null;
  const itteni = k.adat.id ? await iras(k.adat.id) : undefined;
  const { id, felulir } = hova(k.adat, itteni, ujId);
  const { adat } = k;
  await irasMentes(id, { cim: adat.cim, szoveg: adat.szoveg, proba: adat.proba, tempo: adat.tempo, modositva: adat.modositva ?? Date.now() });
  // Az itteni próba hangja csak akkor marad, ha ugyanahhoz a próbához tartozik.
  if (felulir && itteni?.proba?.mikor !== adat.proba?.mikor) await hangTorles(id);
  const proba = k.probaJo
    ? ' a próba tempójával együtt. A próba hangja nem jön át, ezért itt nem lehet visszahallgatni, de a felvétel és a prompter a próbád tempójával megy.'
    : k.probaVolt
      ? ', de a próbája sérült volt, ezért az nem jött át. Itt újra fel kell olvasnod.'
      : '. Ehhez még nem tartozik próba.';
  kovUzenet = (felulir
    ? 'Ez a szöveg már megvolt ezen a készüléken. Frissítettem az átküldött változatra'
    : itteni
      ? 'Ez a szöveg itt már megvolt, és az itteni újabb, ezért külön szövegként töltöttem be'
      : 'Betöltöttem a szöveget') + proba;
  return id;
}

export async function listaOldal() {
  const [mind, felvetelek] = await Promise.all([irasok(), videok()]);
  const { elem: sav, uzen } = uzenosav();
  if (kovUzenet) {
    uzen(kovUzenet);
    kovUzenet = '';
  }
  const valaszto = el('input', {
    type: 'file',
    accept: '.txt,text/plain',
    hidden: true,
    onchange: async () => {
      const fajl = valaszto.files?.[0];
      valaszto.value = '';
      if (!fajl) return;
      uzen('');
      try {
        const id = await betolt(fajl);
        if (id) location.hash = '#/szoveg/' + id;
        else uzen('Ebben a fájlban nincs szöveg.', true);
      } catch (/** @type {any} */ h) {
        uzen(h?.message || String(h), true);
      }
    },
  });
  return {
    elem: el(
      'div',
      {},
      fejlec('Teleprompter'),
      sav,
      mind.length
        ? el(
            'ul',
            { className: 'lista' },
            ...mind.map((i) => el('li', {}, el('a', { href: '#/szoveg/' + i.id }, el('b', {}, cimke(i)), el('span', {}, tenyek(i))))),
          )
        : el('p', { className: 'ures' }, 'Még nincs szöveged. Illeszd be az első posztodat, olvasd fel egyszer próbaképp, és már veheted is fel. A szövegek azon a készüléken maradnak, ahol beírtad őket, de bármikor átküldheted őket egy másikra.'),
      el('a', { className: 'gomb fo', href: '#/szoveg/uj' }, 'Új szöveg'),
      felvetelek.length > 0 && el('a', { className: 'gomb', href: '#/videok' }, `Videóim (${felvetelek.length})`),
      valaszto,
      el('button', { className: 'gomb', type: 'button', onclick: () => valaszto.click() }, 'Szöveg betöltése fájlból'),
      el('p', { className: 'sugo-szoveg' }, 'Egy másik készülékről átküldött szöveget, vagy bármilyen szövegfájlt (.txt) betölthetsz.'),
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
  if (kovUzenet) {
    uzen(kovUzenet);
    kovUzenet = '';
  }
  const cim = el('input', { type: 'text', value: i.cim, placeholder: 'Cím (nem kötelező)', 'aria-label': 'Cím', autocomplete: 'off' });
  const szoveg = el('textarea', { value: i.szoveg, rows: 12, placeholder: 'Ide írd vagy illeszd be a szöveget…', 'aria-label': 'Szöveg' });
  const adat = el('p', { className: 'tenyek' });
  const proba = el('a', { className: 'gomb', href: '#/proba/' + id }, 'Próba');
  const felvetel = el('a', { className: 'gomb', href: '#/felvetel/' + id }, 'Felvétel');
  const prompter = el('a', { className: 'gomb', href: '#/prompter/' + id }, 'Prompter külön kamerához');
  const atkuld = gomb('Átküldés másik készülékre', '', async () => {
    await mentes();
    const most = await iras(id);
    if (!most) return;
    const nev = atvitelNev(cimke(most));
    const fajl = new File([csomag(most)], nev, { type: 'text/plain' });
    const utana = 'A másik készüléken nyisd meg az appot, és a kezdőoldalon nyomd meg a „Szöveg betöltése fájlból” gombot.';
    // Telefonon a megosztás a kényelmes (e-mail, Messenger, Drive), laptopon a letöltés.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [fajl] })) {
      try {
        await navigator.share({ files: [fajl], title: cimke(most) });
      } catch (/** @type {any} */ h) {
        if (h?.name === 'AbortError') return;
        throw h;
      }
      uzen('Elküldted. Ha magadnak küldted, a másik készüléken mentsd le a fájlt. ' + utana);
      return;
    }
    const url = URL.createObjectURL(fajl);
    el('a', { href: url, download: nev }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    uzen(`Elmentettem a Letöltések mappába: ${nev}. Küldd át a másik készülékre (például e-mailben vagy a Drive-on). ` + utana);
  }, uzen);

  // Részekre bontás: előnézet, aztán külön szövegek.
  let celMp = 45;
  const celValaszto = el(
    'fieldset',
    {},
    el('legend', {}, 'Részek hossza'),
    ...[[30, 'kb. 30 mp'], [45, 'kb. 45 mp'], [60, 'kb. 1 perc']].map(([mp, nev]) =>
      el(
        'label',
        { className: 'valaszto' },
        el('input', { type: 'radio', name: 'reszhossz', checked: mp === celMp, onchange: () => ((celMp = Number(mp)), elonezet()) }),
        el('span', {}, nev),
      ),
    ),
  );
  const reszLista = el('ol', { className: 'lepesek' });
  const reszMegj = el('p', { className: 'sugo-szoveg' });
  const bontoGomb = gomb('Bontás', 'fo', async () => {
    await mentes();
    const most = { ...i, cim: cim.value, szoveg: szoveg.value };
    const t = tempoterv(most, szotagMp());
    const reszek = reszekre(most.szoveg, t.profil, celMp);
    if (reszek.length < 2) return;
    const friss = t.allapot === 'friss' && most.proba;
    const hangja = friss ? await hang(id) : undefined;
    const alap = cimke(most);
    const ido = Date.now();
    for (let k = 0; k < reszek.length; k++) {
      const r = reszek[k];
      const uj = ujId();
      /** @type {Partial<import('../storage/db.js').Iras>} */
      const adat = { cim: reszCim(alap, k, reszek.length), szoveg: r.szoveg, modositva: ido + reszek.length - k };
      if (friss) {
        // A próba megfelelő szakasza: a részt nem kell újra felolvasni.
        const rp = reszProfil(t.profil, r.tol, r.ig);
        adat.proba = { profil: rp.profil, szoveg: r.szoveg, mikor: most.proba.mikor, javitas: [] };
        adat.tempo = most.tempo;
        const w = hangja && (await wavReszlet(hangja, rp.hangTol, rp.hangIg));
        if (w) await hangMentes(uj, w);
      }
      await irasMentes(uj, adat);
    }
    kovUzenet = `Elkészült ${reszek.length} rész, mindegyik külön szövegként, saját felvétellel. ` +
      (friss ? 'Mindegyik megkapta a próbád megfelelő szakaszát. ' : '') +
      'Az eredeti szöveg is megmaradt: ha már nem kell, törölheted.';
    location.hash = '#/';
  }, uzen);
  const bonto = el(
    'details',
    { className: 'bonto', ontoggle: () => elonezet() },
    el('summary', {}, 'Részekre bontás'),
    el('p', {}, 'A hosszú szöveg bekezdéshatárokon több rövidebb szövegre válik. Mindegyiket külön veheted fel, így a tempó sem csúszik el annyira.'),
    celValaszto,
    reszLista,
    reszMegj,
    bontoGomb,
  );
  function elonezet() {
    if (!bonto.open) return;
    const most = { ...i, szoveg: szoveg.value };
    const t = tempoterv(most, szotagMp());
    const reszek = t.szoveg.szavak.length ? reszekre(most.szoveg, t.profil, celMp) : [];
    reszLista.replaceChildren(
      ...reszek.map((r) => el('li', {}, `${perc(r.hossz)} · ${cimke({ cim: '', szoveg: r.szoveg })}`)),
    );
    bontoGomb.hidden = reszek.length < 2;
    bontoGomb.textContent = `Bontás ${reszek.length} részre`;
    reszMegj.textContent =
      reszek.length < 2
        ? 'Ebből a beállításból egy rész lenne. Válassz rövidebb részeket, vagy tagold a szöveget üres sorokkal.'
        : t.allapot === 'friss'
          ? 'A részek megkapják a próbád megfelelő szakaszát, nem kell újra felolvasni őket.'
          : t.allapot === 'atirt'
            ? 'A próba óta átírtad a szöveget, ezért a részeket egyenként újra kell próbálni.'
            : 'A részeket egyenként próbálhatod, vagy próba nélkül is felveheted.';
  }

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
    for (const g of [proba, felvetel, prompter, atkuld]) g.hidden = ures;
    proba.classList.toggle('fo', t.allapot === 'nincs');
    felvetel.classList.toggle('fo', t.allapot !== 'nincs');
    felvetel.textContent = t.allapot === 'nincs' ? 'Felvétel próba nélkül' : 'Felvétel';
    // Csak a legalább kb. 50 mp-es, több bekezdésből álló szövegnél van értelme bontani.
    bonto.hidden = ures || t.profil.hossz < 50 || bekezdesek(szoveg.value).length < 2;
    elonezet();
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
      atkuld,
      bonto,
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

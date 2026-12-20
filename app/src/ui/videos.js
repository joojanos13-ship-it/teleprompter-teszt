// Felvétel előtti oldal, videók listája, visszanézés, mentés és megosztás.
import { iras, irasMentes, szabadHely, video, videoFajl, videok, videoModositas, videoTorles } from '../storage/db.js';
import { beallit, beallitas, szotagMp } from '../storage/settings.js';
import { tempoterv } from '../tempo/plan.js';
import { blokkok, srt, szoIdok, vtt } from '../tempo/subtitles.js';
import { feldolgoz } from '../script/words.js';
import { datum, el, gomb, megabajt, perc, torloGomb, uzenosav } from './dom.js';
import { fejlec } from './header.js';
import { videoFelvetel } from './record.js';
import { cimke } from './texts.js';
import { VALTOZAT } from '../valtozat.js';

/** 10 Mbit/mp videó és hang, bájt/mp. */
const BAJT_MP = 1.6e6;
/** A Chrome ennél nagyobb fájlt nem ad át más appnak (a Chromium forrása szerint 50 MB). */
const MEGOSZTAS_MAX = 50 * 1024 * 1024;

/** @param {string} id */
export async function felvetelOldal(id) {
  const i = await iras(id);
  if (!i) return null;
  const { elem: sav, uzen } = uzenosav();
  const terv = tempoterv(i, szotagMp());
  if (!terv.szoveg.szavak.length) return null;
  const b = beallitas();

  /** @param {string} cim @param {[any, string][]} lehet @param {'allas'|'varakozas'} kulcs */
  const valaszto = (cim, lehet, kulcs) =>
    el(
      'fieldset',
      {},
      el('legend', {}, cim),
      ...lehet.map(([ertek, nev]) =>
        el(
          'label',
          { className: 'valaszto' },
          el('input', { type: 'radio', name: kulcs, checked: b[kulcs] === ertek, onchange: () => beallit({ [kulcs]: ertek }) }),
          el('span', {}, nev),
        ),
      ),
    );
  /** @param {'szunet'|'vegen'|'javitas'} kulcs @param {string} nev */
  const kapcsolo = (kulcs, nev) =>
    el(
      'label',
      { className: 'kapcsolo' },
      el('input', { type: 'checkbox', checked: b[kulcs], onchange: (/** @type {any} */ e) => beallit({ [kulcs]: e.target.checked }) }),
      el('span', {}, nev),
    );

  const hely = await szabadHely();
  const kell = Math.max(60, terv.profil.hossz * 1.5) * BAJT_MP;

  return {
    elem: el(
      'div',
      {},
      fejlec('Felvétel', '#/szoveg/' + id),
      el('p', { className: 'tenyek' }, `${cimke(i)}, kb. ${perc(terv.profil.hossz)}`),
      sav,
      terv.allapot === 'nincs' && el('p', { className: 'uzenet' }, 'Ehhez a szöveghez még nincs próba, ezért átlagos tempóval megy. Pontosabb, ha előbb egyszer felolvasod.'),
      hely < kell && el('p', { className: 'uzenet baj' }, `Kevés a hely: kb. ${megabajt(hely)} van, ehhez kb. ${megabajt(kell)} kellhet. Törölj régi videókat.`),
      valaszto('Telefon állása', [['allo', 'Álló'], ['fekvo', 'Fekvő']], 'allas'),
      valaszto('Idő, hogy elhelyezkedj', [[0, 'Nem kell'], [5, '5 mp'], [10, '10 mp']], 'varakozas'),
      gomb('Kamera indítása', 'fo', async () => {
        const e = await videoFelvetel({ iras: i, cim: cimke(i), ...terv, beall: beallitas() });
        if (!e) return;
        i.tempo = e.tempo;
        await irasMentes(id, { tempo: e.tempo });
        location.hash = '#/video/' + e.id;
      }, uzen),
      el('h2', {}, 'Felvétel közben'),
      el(
        'dl',
        { className: 'mozdulatok' },
        el('dt', {}, 'Koppintás'), el('dd', {}, 'megállítja vagy elindítja a szöveget'),
        el('dt', {}, 'Dupla koppintás'), el('dd', {}, 'egy mondatot vissza'),
        el('dt', {}, 'Húzás fel vagy le'), el('dd', {}, 'gyorsítja vagy lassítja a szöveget'),
      ),
      el(
        'details',
        {},
        el('summary', {}, 'További beállítások'),
        kapcsolo('szunet', 'A szöveg álljon meg, ha elhallgatok'),
        kapcsolo('vegen', 'A felvétel magától álljon le a szöveg végén, 4 mp csend után'),
        kapcsolo('javitas', 'Zajszűrés és hangerő-kiegyenlítés'),
      ),
    ),
  };
}

/** @param {import('../storage/db.js').Video} v */
const videoTenyek = (v) =>
  [datum(v.kezdet), v.allas === 'allo' ? 'álló' : 'fekvő', perc(v.hossz), megabajt(v.meret), v.mentve ? 'mentve' : 'még nincs mentve'].join(', ');

export async function videokOldal() {
  const mind = (await videok()).filter((v) => v.allapot !== 'folyamatban');
  const ossz = mind.reduce((o, v) => o + v.meret, 0);
  return {
    elem: el(
      'div',
      {},
      fejlec('Videóim', '#/'),
      mind.length
        ? el('p', { className: 'tenyek' }, `Összesen ${megabajt(ossz)} az app tárhelyén. Amit már a telefonra mentettél, innen törölheted.`)
        : el('p', { className: 'ures' }, 'Itt lesznek a felvételeid. Válassz egy szöveget, és indítsd el a felvételt.'),
      el(
        'ul',
        { className: 'lista' },
        ...mind.map((v) => el('li', {}, el('a', { href: '#/video/' + v.id }, el('b', {}, v.cim), el('span', {}, videoTenyek(v))))),
      ),
    ),
  };
}

/** Fájlnévben használható cím. @param {string} cim */
export const fajlnev = (cim) =>
  cim
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '') || 'video';

/** @param {string} id */
export async function videoOldal(id) {
  const v = await video(id);
  if (!v || v.allapot === 'folyamatban') return null;
  const { elem: sav, uzen } = uzenosav();
  const { fajl: blob, jelentes } = await videoFajl(v);
  const url = URL.createObjectURL(blob);
  const d = new Date(v.kezdet);
  const ket = (/** @type {number} */ x) => String(x).padStart(2, '0');
  const nev = `${fajlnev(v.cim)}-${d.getFullYear()}${ket(d.getMonth() + 1)}${ket(d.getDate())}-${ket(d.getHours())}${ket(d.getMinutes())}.${v.tipus.includes('mp4') ? 'mp4' : 'webm'}`;
  const nagy = blob.size > MEGOSZTAS_MAX;
  const adat = el('p', { className: 'tenyek' }, videoTenyek(v));
  const mentve = async () => {
    v.mentve = true;
    adat.textContent = videoTenyek(v);
    await videoModositas(id, { mentve: true });
  };
  const vanIras = !!(await iras(v.irasId));

  // Felirat a felvétel hangjából. A lejátszóban is látszik, így rögtön kiderül, jó helyen jár-e.
  /** @type {import('../tempo/subtitles.js').Blokk[]|null} */ let feliratok = null;
  let feliratHiba = '';
  if (v.felirat) {
    try {
      const szavak = feldolgoz(v.felirat.szoveg).szavak;
      feliratok = blokkok(szavak, szoIdok(szavak, v.felirat, v.hossz));
    } catch (/** @type {any} */ h) {
      feliratHiba = h?.message || String(h);
    }
  }
  const vttUrl = feliratok ? URL.createObjectURL(new Blob([vtt(feliratok)], { type: 'text/vtt' })) : '';
  const srtUrl = feliratok ? URL.createObjectURL(new Blob([srt(feliratok)], { type: 'application/x-subrip' })) : '';

  // Ha a telefon elveszi a hangot a Chrome-tól, a lejátszó indítás után azonnal megállhat. Egyszer lehet véletlen koppintás is.
  const lejatszo = el(
    'video',
    { src: url, controls: true, playsInline: true, preload: 'metadata' },
    feliratok && el('track', { kind: 'subtitles', srclang: 'hu', label: 'Magyar', src: vttUrl, default: true }),
  );
  let indult = 0;
  let azonnal = 0;
  lejatszo.addEventListener('play', () => (indult = performance.now()));
  lejatszo.addEventListener('pause', () => {
    azonnal = !lejatszo.ended && performance.now() - indult < 1500 ? azonnal + 1 : 0;
    if (azonnal >= 2) {
      uzen('A telefon rögtön megállítja a lejátszást, valószínűleg egy másik app vagy a Bluetooth miatt. A felvétel ettől még ép: mentsd a telefonra, és nézd meg a Galériában.');
    }
  });

  return {
    elem: el(
      'div',
      {},
      fejlec(v.cim, '#/videok'),
      v.allapot === 'megszakadt' && el('p', { className: 'uzenet' }, 'Ez a felvétel váratlanul megszakadt. Ami elkészült belőle, azt megőriztem. Nézd meg, meddig jó.'),
      v.allapot === 'kesz' && v.ok && el('p', { className: 'uzenet' }, `A felvétel leállt: ${v.ok}. Ami addig elkészült, megvan.`),
      lejatszo,
      sav,
      adat,
      el(
        'a',
        {
          className: 'gomb fo',
          href: url,
          download: nev,
          onclick: () => {
            mentve().catch(() => {});
            uzen('A videó a telefon Letöltések mappájába kerül, a Galériában is megtalálod.');
          },
        },
        'Mentés a telefonra',
      ),
      !nagy &&
        gomb('Megosztás', '', async () => {
          const fajl = new File([blob], nev, { type: blob.type });
          if (!navigator.canShare?.({ files: [fajl] })) {
            uzen('A közvetlen megosztás itt nem megy. Mentsd a telefonra, és a Galériából oszd meg.');
            return;
          }
          try {
            await navigator.share({ files: [fajl] });
            await mentve();
          } catch (/** @type {any} */ h) {
            if (h.name !== 'AbortError') uzen('A közvetlen megosztás nem ment. Mentsd a telefonra, és a Galériából oszd meg.');
          }
        }, uzen),
      nagy && el('p', { className: 'sugo-szoveg' }, 'A böngésző kb. 50 MB-ig tud közvetlenül megosztani, ez nagyobb. Mentsd a telefonra, és a Galériából oszd meg.'),
      feliratok &&
        el(
          'a',
          {
            className: 'gomb',
            href: srtUrl,
            download: nev.replace(/\.[^.]+$/, '') + '.hu_HU.srt',
            onclick: () => uzen('A feliratfájl a Letöltések mappába kerül. A Facebookon a videó feltöltésekor a Feliratok résznél töltheted fel.'),
          },
          'Felirat mentése',
        ),
      feliratok && el('p', { className: 'sugo-szoveg' }, 'A felirat a szövegedből készül, a felvétel hangjához igazítva: ami nincs a szövegben, az nem kerül bele. Fájlból a Facebook és a YouTube tölt be feliratot, az Instagram nem.'),
      feliratHiba && el('p', { className: 'sugo-szoveg' }, feliratHiba),
      vanIras && el('a', { className: 'gomb', href: '#/felvetel/' + v.irasId }, 'Újra felveszem'),
      torloGomb('Videó törlése', 'Biztosan törlöd ezt a videót?', async () => {
        await videoTorles(id);
        location.replace('#/videok');
      }, uzen),
      el('p', { className: 'sugo-szoveg' }, `A fájl: ${jelentes}. Az app változata: ${VALTOZAT}`),
    ),
    elhagy: () => {
      URL.revokeObjectURL(url);
      if (feliratok) {
        URL.revokeObjectURL(vttUrl);
        URL.revokeObjectURL(srtUrl);
      }
    },
  };
}

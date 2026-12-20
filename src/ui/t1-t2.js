// T1: videófelvétel, T2: feltöltés.
import { feldolgoz } from '../script/words.js';
import { KETPERCES } from '../script/samples.js';
import { atlagProfil } from '../tempo/profile.js';
import { ujMeres } from '../storage/store.js';
import { kartya } from './card.js';
import { videoFelvetel, videoEredmeny, kepMeret } from './video-record.js';
import { el } from './dom.js';

/** @param {'allo'|'fekvo'} allas @param {() => boolean} javitas */
export function t1(allas, javitas) {
  const id = allas === 'allo' ? 't1a' : 't1f';
  const nev = allas === 'allo' ? 'álló' : 'fekvő';
  const k = kartya({
    id,
    cim: `T1 · Videófelvétel, ${nev}`,
    mire: 'Elég jó-e a böngésző felvétele ahhoz, hogy posztold? Ezt a telefonodon csináld. A szöveg nem kerül bele a videóba.',
    lepesek: [
      allas === 'allo' ? 'Tartsd a telefont állítva.' : 'Kapcsold be a telefon elforgatását, fordítsd fekvőbe, és csak utána indítsd el. Végig tartsd fektetve.',
      'Az elején és a végén tapsolj egyet, ebből látszik, hogy a hang és a kép együtt van-e.',
      'Beszélj 2 percig. A felvétel 2 percnél magától leáll.',
      'Nézd vissza, mentsd a telefonra (a T2-höz kell), és válaszolj a kérdésekre.',
    ],
    kerdesek: [
      { kulcs: 'szinkron', kerdes: 'A tapsnál és végig együtt van a hang és a kép?' },
      { kulcs: 'irany', kerdes: 'Jó irányban áll, nem torz, és nincs levágva?' },
      { kulcs: 'minoseg', kerdes: 'Ilyen minőségben kitennéd?' },
    ],
  });
  let regiUrl = '';
  k.vezerles(
    k.gomb(`● Felvétel indítása (${nev})`, async () => {
      const szoveg = feldolgoz(KETPERCES);
      const e = await videoFelvetel({ allas, javitas: javitas(), szoveg, profil: atlagProfil(szoveg.szavak), szunet: false, max: 120 });
      const { felvetel: f, kam } = e;
      const ki = videoEredmeny(f.blob, `teleprompter-teszt-${id}`);
      if (regiUrl) URL.revokeObjectURL(regiUrl);
      regiUrl = ki.url;
      k.eredmenyHely.replaceChildren(ki.elem);
      const kep = await kepMeret(ki.url);
      if (!/^[1-9]/.test(kep)) {
        k.uzen('A kész fájlban nem találtam képet. Ez fontos eredmény: nézd vissza, és másold be az eredménylapot így is.');
      } else if (f.hossz < 100) {
        k.uzen(`Ez a felvétel csak ${f.hossz.toFixed(0)} mp lett. Az értékeléshez vedd fel újra, 2 percig.`);
      }
      ujMeres(id, [
        ['Kép a kész fájlban', kep],
        ['Indítás', e.inditas],
        ['Kamera', kam.kiserletek.join('; ')],
        ['Kamera beállítása', `${kam.beallitas.width}×${kam.beallitas.height}, ${Math.round(kam.beallitas.frameRate || 0)} kép/mp, ${/** @type {any} */ (kam.beallitas).resizeMode || '?'}`],
        ['Kép a kamerából', e.kep.fekete ? 'FEKETE' : `rendben (fényerő ${e.kep.atlag.toFixed(0)}/255)`],
        ['Mért képkocka', e.fps ? e.fps.toFixed(1) + ' kép/mp' : 'nem mérhető'],
        ['Formátum', `${f.nev} (${f.mime})`],
        ['Hossz és méret', `${f.hossz.toFixed(0)} mp, ${(f.blob.size / 1e6).toFixed(1)} MB, ${((f.blob.size * 8) / f.hossz / 1e6).toFixed(1)} Mbit/s`],
        ['Hangjavítás', javitas() ? 'bekapcsolva' : 'kikapcsolva'],
        ['Befejezés', e.vege],
        ...(f.hibak.length ? [/** @type {[string,string]} */ (['Hibák', f.hibak.join('; ')])] : []),
      ]);
    }),
  );
  return k.elem;
}

export function t2() {
  /** @type {[string, string][]} */ const valaszok = [
    ['igen', 'Elfogadta'],
    ['atalakitas', 'Átalakítást kért'],
    ['nem', 'Nem fogadta el'],
    ['kihagyva', 'Nem próbáltam'],
  ];
  return kartya({
    id: 't2',
    cim: 'T2 · Feltöltés Facebookra és Instagramra',
    mire: 'A kész fájlt elfogadja-e a két app? Csak piszkozatként mentsd, ne tedd ki!',
    lepesek: [
      'A T1-ben mentett videó a Letöltések mappában van, a Galéria vagy a Fotók app is mutatja.',
      'Facebook: új bejegyzés vagy reel, válaszd ki a videót, várd meg, míg betölti, aztán lépj vissza, és válaszd a piszkozat mentését.',
      'Instagram: új reel, válaszd ki a videót, menj végig a szerkesztőn, majd mentsd piszkozatként.',
      'Ha nem fogadta el, írd a megjegyzésbe a hibaüzenetet.',
    ],
    kerdesek: [
      { kulcs: 'facebook', kerdes: 'Facebook', valaszok },
      { kulcs: 'instagram', kerdes: 'Instagram', valaszok },
    ],
    mindigKerdez: true,
  }).elem;
}

/** Közös kapcsoló a T1, T3 és T5 felvételeihez. */
export function hangKapcsolo() {
  const be = el('input', { type: 'checkbox', checked: true, id: 'javitas' });
  return {
    elem: el(
      'label',
      { className: 'kapcsolo' },
      be,
      el('span', {}, 'Hangjavítás (zajszűrés, hangerő-kiegyenlítés). Ha a hangod furcsa vagy vágott, kapcsold ki, és vedd fel újra.'),
    ),
    be: () => be.checked,
  };
}

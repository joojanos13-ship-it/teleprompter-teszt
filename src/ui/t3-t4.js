// T3: tempóprofil hangfelvételből, T4: tempóprofil beszédfelismerőből.
import { feldolgoz } from '../script/words.js';
import { EGYPERCES } from '../script/samples.js';
import { hangFeldolgozas, Hangmero } from '../tempo/audio.js';
import { beszedSzakaszok } from '../tempo/vad.js';
import { illesztHanghoz, illesztTalalatokhoz } from '../tempo/align.js';
import { helyzet, szoIndex, nyujtott, profilElteres } from '../tempo/profile.js';
import { Szokoveto } from '../recognizer/follower.js';
import { BongeszoFelismero } from '../recognizer/recognizer.js';
import { Felvevo, hangKeres, lezar } from '../recorder/camera.js';
import { PrompterNezet } from '../prompter/view.js';
import { Koppintasmero } from '../prompter/taps.js';
import { eredmenyek, modosit, ujMeres, hangMentes, hangBetoltes } from '../storage/store.js';
import { Szinpad, animal } from './stage.js';
import { kartya } from './card.js';
import { el, ebren, felismeroEngedely, felismeroHiba, var_ } from './dom.js';

const szoveg = feldolgoz(EGYPERCES);

/**
 * Visszajátszás kiemeléssel és koppintásos méréssel.
 * @param {import('../tempo/profile.js').Profil} profil
 * @param {Blob|undefined} hang ha nincs, némán fut, és a felhasználó vele együtt olvas
 */
async function visszajatszas(profil, hang) {
  const sz = new Szinpad({
    sugo: hang
      ? 'A füledre figyelj, ne a kiemelésre! Legalább 8-szor koppints arra a szóra, amit éppen hallasz.'
      : 'Nincs hozzá hang. Olvasd hangosan a próbával azonos tempóban, és koppints arra a szóra, amit éppen mondasz.',
  });
  const mero = new Koppintasmero();
  const url = hang ? URL.createObjectURL(hang) : '';
  const audio = hang ? new Audio(url) : null;
  let nema = 0;
  let all = false;
  const most = () => (audio ? audio.currentTime : nema);
  const nezet = new PrompterNezet(sz.doboz, szoveg, {
    onKoppintas: (i) => {
      mero.rogzit(nezet.sorElteres(i, szoIndex(profil, most())), most() - profil.szavak[i].start);
      sz.jelez(`Koppintás: ${mero.lista.length}`, mero.lista.length >= 8 ? 'zold' : '');
    },
  });
  sz.jelez('Koppintás: 0');
  const vege = profil.szavak[profil.szavak.length - 1].end;
  try {
    await new Promise((kesz) => {
      const ugras = (/** @type {number} */ d) => {
        if (audio) audio.currentTime = Math.max(0, audio.currentTime + d);
        else nema = Math.max(0, nema + d);
      };
      sz.gomb('−5 mp', 'halk', () => ugras(-5));
      const all_ = sz.gomb('Szünet', 'halk', () => {
        all = !all;
        if (audio) all ? audio.pause() : audio.play();
        all_.textContent = all ? 'Folytatás' : 'Szünet';
      });
      sz.gomb('Kész', 'fo', () => kesz(null));
      const stop = animal((dt) => {
        if (!audio && !all) nema = Math.min(vege + 0.5, nema + dt);
        const t = most();
        sz.ido(t, audio?.duration || profil.hossz);
        nezet.mutat(helyzet(profil, t), szoIndex(profil, t), dt);
        if (!sz.gyoker.isConnected) stop();
      });
      audio?.play().catch(kesz);
    });
  } finally {
    audio?.pause();
    if (url) URL.revokeObjectURL(url);
    nezet.bezar();
    sz.bezar();
  }
  return mero;
}

/** A koppintásos mérés sorai az előző ellenőrzés helyére kerülnek. @param {string} id @param {[string,string][]} sorok */
function meresBe(id, sorok) {
  modosit(id, (e) => {
    e.sorok = [...e.sorok.filter(([k]) => !/^(Koppintásos|Időeltérés|Ellenőrzés)/.test(k)), ...sorok];
  });
}

/** @param {() => boolean} javitas */
export function t3(javitas) {
  const fajl = el('input', { type: 'file', accept: 'audio/*,video/*', hidden: true });
  const k = kartya({
    id: 't3',
    cim: 'T3 · Tempóprofil hangfelvételből',
    mire: 'Kitalálja-e a program a hangodból, hogy mikor melyik szónál tartottál? Minden a készülékeden marad.',
    lepesek: [
      'Csendes helyen olvasd fel az 1 perces szöveget a megszokott tempódban, pontosan úgy, ahogy le van írva.',
      'Utána indítsd el a visszajátszást, és koppintással jelezd, melyik szót hallod.',
      'Válaszolj a kérdésre.',
    ],
    kerdesek: [{ kulcs: 'sor', kerdes: 'Visszajátszásnál végig legfeljebb 1 sornyit tért el a kiemelés a hangtól?' }],
  });

  const feldolgozo = async (/** @type {Blob} */ blob, /** @type {string} */ forras) => {
    k.uzen('Feldolgozás…');
    const { gorbe, hossz, wav } = await hangFeldolgozas(blob);
    const t0 = performance.now();
    const profil = illesztHanghoz(szoveg.szavak, beszedSzakaszok(gorbe), hossz);
    const ms = performance.now() - t0;
    await hangMentes(wav).catch(() => {});
    const m = /** @type {any} */ (profil.meres);
    ujMeres(
      't3',
      [
        ['Forrás', forras],
        ['Hang hossza', `${hossz.toFixed(1)} mp`],
        ['Beszédszakaszok', `${m.szakaszok}, ebből zajnak vett: ${m.kihagyottZaj}`],
        ['Beszédtempó', `${m.szotagMp.toFixed(2)} szótag/mp, ${((szoveg.szavak.length / (profil.szavak[profil.szavak.length - 1].end - profil.szavak[0].start)) * 60).toFixed(0)} szó/perc`],
        ['Illesztés ideje', `${ms.toFixed(0)} ms`],
      ],
      { profil },
    );
    k.uzen('Kész a tempóprofil. Indítsd el a visszajátszást!');
  };

  fajl.onchange = async () => {
    const f = fajl.files[0];
    fajl.value = '';
    if (!f) return;
    try {
      await feldolgozo(f, 'betöltött fájl');
    } catch (h) {
      k.uzen('Nem sikerült a feldolgozás: ' + /** @type {Error} */ (h).message);
    }
  };

  k.vezerles(
    k.gomb('● Próba felvétele', async () => {
      const blob = await hangproba(javitas());
      if (blob) await feldolgozo(blob, 'itt felvett próba, hangjavítás: ' + (javitas() ? 'be' : 'ki'));
    }),
    k.gomb('Kész hangfájl betöltése', () => fajl.click(), ''),
    fajl,
    k.gomb('▶ Visszajátszás és mérés', async () => {
      const p = eredmenyek().t3?.profil;
      const hang = await hangBetoltes();
      if (!p || !hang) throw new Error('Előbb vedd fel a próbát.');
      meresBe('t3', (await visszajatszas(p, hang)).sorok());
    }),
  );
  return k.elem;
}

/** Hangfelvétel kézzel görgethető szöveggel. @param {boolean} javitas @returns {Promise<Blob|null>} */
async function hangproba(javitas) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: hangKeres(javitas) });
  const sz = new Szinpad({ sugo: 'Olvasd fel hangosan. A szöveget ujjal görgetheted.' });
  const nezet = new PrompterNezet(sz.doboz, szoveg, { kezi: true });
  const alvas = await ebren();
  const mero = new Hangmero(stream);
  try {
    await sz.visszaszamlal();
    const f = new Felvevo(stream, false);
    f.indul();
    const t0 = performance.now();
    const jo = await new Promise((kesz) => {
      sz.gomb('■ Kész, végigolvastam', 'piros', () => kesz(true));
      sz.gomb('Mégse', 'halk', () => kesz(false));
      const stop = animal(() => {
        const t = (performance.now() - t0) / 1000;
        sz.ido(t);
        const db = mero.szint();
        sz.jelez(db > -50 ? '● HANG' : '○ csend', db > -50 ? 'zold' : '');
        if (!sz.gyoker.isConnected) stop();
        else if (t > 300) kesz(true);
      });
    });
    sz.nagy('Feldolgozás…');
    const e = await f.leall();
    return jo ? e.blob : null;
  } finally {
    mero.bezar();
    lezar(stream);
    alvas();
    nezet.bezar();
    sz.bezar();
  }
}

export function t4() {
  const k = kartya({
    id: 't4',
    cim: 'T4 · Tempóprofil beszédfelismerőből',
    mire: 'Ugyanaz, mint a T3, de a böngésző beszédfelismerőjével. Internet kell hozzá, és a hangod külső kiszolgálóra mehet.',
    lepesek: [
      'A T3-at csináld meg előbb, mert az ellenőrzés annak a hangjával megy.',
      'Olvasd fel ugyanazt a szöveget, ugyanúgy. A felismert szavak közben beszínesednek.',
      'A felismerés közben nem készülhet hangfelvétel, ezért a visszajátszás a T3 hangjára igazítva fut. Ha a két felolvasásod eltért, abból is adódhat kis csúszás.',
    ],
    kerdesek: [{ kulcs: 'sor', kerdes: 'Visszajátszásnál végig legfeljebb 1 sornyit tért el a kiemelés a hangtól?' }],
  });

  k.vezerles(
    k.gomb('● Próba felismerővel', async () => {
      if (!felismeroEngedely()) return;
      const f = new BongeszoFelismero();
      const kov = new Szokoveto(szoveg.szavak);
      const sz = new Szinpad({ sugo: 'Olvasd fel hangosan. A szöveget ujjal görgetheted.' });
      const nezet = new PrompterNezet(sz.doboz, szoveg, { kezi: true });
      const alvas = await ebren();
      let hiba = '';
      let hossz = 0;
      try {
        await sz.visszaszamlal();
        const t0 = performance.now();
        const jo = await new Promise((kesz) => {
          const most = () => (performance.now() - t0) / 1000;
          f.onSzoveg = (s) => {
            if (kov.frissit(s, most())) nezet.mutat(0, kov.szo, 0);
          };
          f.onHiba = (kod, vegzetes) => {
            if (vegzetes) {
              hiba = felismeroHiba(kod);
              kesz(false);
            }
          };
          sz.gomb('■ Kész, végigolvastam', 'piros', async () => {
            hossz = most();
            sz.nagy('Egy pillanat…');
            await var_(1500); // az utolsó szavak késve érkeznek
            kesz(true);
          });
          sz.gomb('Mégse', 'halk', () => kesz(false));
          const stop = animal(() => {
            sz.ido(most());
            sz.jelez(`Felismert hely: ${kov.szo + 1} / ${szoveg.szavak.length}`, kov.szo >= 0 ? 'zold' : '');
            if (!sz.gyoker.isConnected) stop();
          });
          f.indul();
        });
        if (hiba) throw new Error(hiba);
        if (!jo) return;
      } finally {
        f.leall();
        alvas();
        nezet.bezar();
        sz.bezar();
      }
      const profil = illesztTalalatokhoz(szoveg.szavak, kov.talalatok, { hossz });
      const m = /** @type {any} */ (profil.meres);
      const t3p = eredmenyek().t3?.profil;
      const sorok = /** @type {[string, string][]} */ ([
        ['Felismert pontok', `${m.talalatok}, az első a(z) ${m.elsoSzo + 1}., az utolsó a(z) ${m.utolsoSzo + 1}. szónál (összesen ${szoveg.szavak.length} szó)`],
        ['Beszédtempó', `${m.szotagMp.toFixed(2)} szótag/mp (szünetekkel)`],
        ['Felismerő', `${f.szamlalo.esemeny} esemény, ${f.szamlalo.ujrainditas} újraindulás, hibák: ${hibaLista(f.szamlalo.hibak)}`],
      ]);
      if (t3p) {
        const e = profilElteres(t3p, hanghozIgazit(profil, t3p));
        sorok.push(['Eltérés a T3 profiljától', `átlag ${e.atlag.toFixed(2)} mp, legnagyobb ${e.legnagyobb.toFixed(2)} mp`]);
      }
      ujMeres('t4', sorok, { profil });
      k.uzen('Kész a tempóprofil. Indítsd el a visszajátszást!');
    }),
    k.gomb('▶ Visszajátszás és mérés', async () => {
      const e = eredmenyek();
      const p = e.t4?.profil;
      if (!p) throw new Error('Előbb csináld meg a próbát a felismerővel.');
      const hang = e.t3?.profil ? await hangBetoltes() : undefined;
      const m = await visszajatszas(hang ? hanghozIgazit(p, e.t3.profil) : p, hang);
      meresBe('t4', [['Ellenőrzés módja', hang ? 'a T3 hangjára igazítva' : 'hang nélkül, együtt olvasva'], ...m.sorok()]);
    }),
  );
  return k.elem;
}

/** @param {any} p @param {any} t3p */
const hanghozIgazit = (p, t3p) => {
  const r = nyujtott(p, t3p.szavak[0].start, t3p.szavak[t3p.szavak.length - 1].end);
  return { ...r, hossz: t3p.hossz };
};

/** @param {Record<string, number>} h */
export const hibaLista = (h) => Object.entries(h).map(([k, n]) => `${k} ×${n}`).join(', ') || 'nincs';

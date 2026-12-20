// Közös videófelvétel a T1 és a T5 teszthez.
import { kamera, Felvevo, lezar } from '../recorder/camera.js';
import { kepEllenorzes } from '../recorder/brightness.js';
import { Hangmero } from '../tempo/audio.js';
import { Szunetfigyelo } from '../tempo/pause.js';
import { ProfilOra } from '../prompter/clock.js';
import { PrompterNezet } from '../prompter/view.js';
import { Szinpad, animal } from './stage.js';
import { el, ebren, var_ } from './dom.js';

const MERES_MP = 0.04;

/**
 * @param {Object} b
 * @param {'allo'|'fekvo'} b.allas
 * @param {boolean} b.javitas
 * @param {import('../script/words.js').Szoveg} b.szoveg
 * @param {import('../tempo/profile.js').Profil} b.profil
 * @param {boolean} b.szunet figyelje-e a szüneteket
 * @param {number} b.max leghosszabb felvétel (mp)
 * @param {number} [b.vonal] az olvasási vonal helye a szövegdobozban (0–1)
 * @param {string} [b.osztaly] a színpad további osztályai
 * @param {boolean} [b.vegenLeall] a szöveg végén magától leáll
 * @param {(sz: Szinpad, nezet: PrompterNezet) => Promise<void>} [b.elokeszit] a kamera indulása után, a felvétel előtt fut
 */
export async function videoFelvetel(b) {
  const sz = new Szinpad({ video: true });
  if (b.osztaly) sz.gyoker.className += ' ' + b.osztaly;
  const video = /** @type {HTMLVideoElement} */ (sz.video);
  /** @type {MediaStream|null} */ let stream = null;
  /** @type {Hangmero|null} */ let mero = null;
  /** @type {(() => void)[]} */ const takarit = [];
  try {
    const nezet = new PrompterNezet(sz.doboz, b.szoveg, { vonal: b.vonal ?? 0.28 });
    takarit.push(() => nezet.bezar());
    const ora = new ProfilOra(b.profil, b.szoveg.szavak);
    nezet.mutat(0, 0, 1);
    const inditas = await sz.allas(b.allas);
    sz.nagy('Kamera indul…');
    const kam = await kamera(video, b.allas, b.javitas);
    stream = kam.stream;
    nezet.meretez();
    nezet.mutat(0, 0, 1);
    takarit.push(await ebren());

    const kep = await kepEllenorzes(video);
    if (kep.fekete) {
      const megis = await new Promise((kesz) => {
        sz.nagy(
          'A kamera fekete képet ad.',
          el('p', { className: 'takaro-sugo' }, 'Nézd meg, nincs-e letakarva a lencse, nincs-e elhúzva a kis kameratakaró, és nincs-e letiltva a kamera a billentyűzeten.'),
          el('button', { className: 'gomb fo', onclick: () => kesz(false) }, 'Vissza, megnézem'),
          el('button', { className: 'gomb', onclick: () => kesz(true) }, 'Felvétel így is'),
        );
      });
      if (!megis) throw new Error('A kamera fekete képet adott, ezért nem indult el a felvétel. Vedd le a takarót a kameráról, és próbáld újra.');
    }
    if (b.elokeszit) await b.elokeszit(sz, nezet);
    mero = new Hangmero(stream);
    const figyelo = new Szunetfigyelo();

    if (b.szunet) {
      sz.nagy('Maradj csendben 2 másodpercig!');
      await var_(700); // a koppintás zaja ne számítson bele
      const csend = [];
      for (let k = 0; k < 50; k++) {
        csend.push(mero.szint());
        await var_(MERES_MP * 1000);
      }
      figyelo.kalibral(csend);
    }
    await sz.visszaszamlal();

    const felvevo = new Felvevo(stream, true);
    felvevo.indul();
    const t0 = performance.now();
    const most = () => (performance.now() - t0) / 1000;

    /** @type {number[]} */ const gorbe = [];
    /** @type {{t:number, tipus:'megall'|'indul'}[]} */ const naplo = [];
    figyelo.indul(0, mero.szint());
    const m = mero;
    const meres = setInterval(() => {
      const t = most();
      const db = m.szint();
      // Egyenletes időlépésű görbe akkor is, ha a böngésző ritkábban hívja az időzítőt.
      while (gorbe.length * MERES_MP <= t) gorbe.push(db);
      const v = figyelo.mer(t, db);
      if (v) naplo.push({ t, tipus: v });
    }, MERES_MP * 1000);
    takarit.push(() => clearInterval(meres));

    let kockak = 0;
    let elsoKocka = 0;
    let utolsoKocka = 0;
    const kocka = (/** @type {number} */ t, /** @type {any} */ adat) => {
      if (!elsoKocka) {
        elsoKocka = t;
        kockak = -adat.presentedFrames;
      }
      utolsoKocka = t;
      kockakVege = adat.presentedFrames;
      video.requestVideoFrameCallback(kocka);
    };
    let kockakVege = 0;
    if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(kocka);

    let vegenOta = 0;
    let ok = '';
    await new Promise((kesz) => {
      const vege = (/** @type {string} */ miert) => {
        if (ok) return;
        ok = miert;
        kesz(null);
      };
      sz.gomb('■ Leállítás', 'piros', () => vege('kézzel leállítva'));
      const allito = sz.gomb('Szöveg megállítása', 'halk', () => {
        ora.all = !ora.all;
        allito.textContent = ora.all ? 'Szöveg indítása' : 'Szöveg megállítása';
      });
      const hatter = () => document.hidden && vege('megszakadt: az oldal a háttérbe került');
      document.addEventListener('visibilitychange', hatter);
      takarit.push(() => document.removeEventListener('visibilitychange', hatter));
      takarit.push(
        animal((dt) => {
          const t = most();
          sz.ido(t, b.max);
          if (b.szunet) sz.jelez(figyelo.beszel ? '● BESZÉD' : '❚❚ SZÜNET', figyelo.beszel ? 'zold' : 'sarga');
          else sz.jelez('● FELVÉTEL', 'voros');
          ora.lep(dt, b.szunet ? { beszel: figyelo.beszel, hangHossz: figyelo.hangHossz(t) } : null);
          nezet.mutat(ora.hely, Math.min(b.szoveg.szavak.length - 1, Math.floor(ora.hely)), dt);
          if (felvevo.r?.state === 'inactive') vege('a felvevő magától leállt');
          // Vége van, ha a szöveg elfogyott, vagy az utolsó mondatnál tartósan csend van.
          const hatra = b.szoveg.szavak.length - ora.hely;
          vegenOta = hatra <= 1.5 || (hatra <= 8 && b.szunet && !figyelo.beszel) ? vegenOta + dt : 0;
          if (b.vegenLeall && vegenOta > 3.5) vege('véget ért a szöveg');
          if (t >= b.max) vege('letelt az idő');
        }),
      );
    });

    const fps = utolsoKocka > elsoKocka ? ((kockakVege + kockak) / (utolsoKocka - elsoKocka)) * 1000 : 0;
    sz.nagy('Mentés…');
    const felvetel = await felvevo.leall();
    if (!felvetel.blob.size) throw new Error('A felvétel üres lett. ' + felvetel.hibak.join('; '));
    return { felvetel, kam, kep, inditas, fps, gorbe, naplo, figyelo, lepes: MERES_MP, vege: ok };
  } finally {
    takarit.forEach((f) => f());
    mero?.bezar();
    lezar(stream);
    sz.bezar();
  }
}

/** A kész fájl tényleges képmérete. @param {string} url @returns {Promise<string>} */
export function kepMeret(url) {
  return new Promise((ok) => {
    const v = el('video', { preload: 'metadata', muted: true });
    v.onloadedmetadata = () => ok(`${v.videoWidth}×${v.videoHeight}`);
    v.onerror = () => ok('nem olvasható');
    setTimeout(() => ok('nem olvasható'), 8000);
    v.src = url;
  });
}

/** A Chrome ennél nagyobb fájlt nem ad át más appnak (a Chromium forrása szerint 50 MB). */
const MEGOSZTAS_MAX = 50 * 1024 * 1024;

/** Lejátszó, mentés és megosztás. @param {Blob} blob @param {string} nev */
export function videoEredmeny(blob, nev) {
  const nagy = blob.size > MEGOSZTAS_MAX;
  const uzenet = el('p', { className: 'uzenet', hidden: !nagy, role: 'status' });
  if (nagy) {
    uzenet.textContent = `Ez a videó ${(blob.size / 1e6).toFixed(0)} MB, a böngésző csak kb. 50 MB-ig tud közvetlenül megosztani. Mentsd a telefonra, és a Galériából oszd meg.`;
  }
  const url = URL.createObjectURL(blob);
  const kiterj = blob.type.includes('mp4') ? 'mp4' : 'webm';
  const d = new Date();
  const ket = (/** @type {number} */ x) => String(x).padStart(2, '0');
  const fajlnev = `${nev}-${d.getFullYear()}${ket(d.getMonth() + 1)}${ket(d.getDate())}-${ket(d.getHours())}${ket(d.getMinutes())}.${kiterj}`;
  const elem = el(
    'div',
    { className: 'video-eredmeny' },
    el('video', { src: url, controls: true, playsInline: true }),
    el('a', { className: 'gomb fo', href: url, download: fajlnev }, 'Mentés a telefonra'),
    !nagy && el(
      'button',
      {
        className: 'gomb',
        onclick: async () => {
          uzenet.hidden = true;
          try {
            const fajl = new File([blob], fajlnev, { type: blob.type });
            if (!navigator.canShare?.({ files: [fajl] })) throw new Error('nem támogatott');
            await navigator.share({ files: [fajl] });
          } catch (h) {
            if (/** @type {any} */ (h).name === 'AbortError') return;
            uzenet.textContent = 'A közvetlen megosztás nem ment. Mentsd a telefonra, és a Galériából oszd meg.';
            uzenet.hidden = false;
          }
        },
      },
      'Megosztás',
    ),
    uzenet,
  );
  return { elem, url, fajlnev };
}

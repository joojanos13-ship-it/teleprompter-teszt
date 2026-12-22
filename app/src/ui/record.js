// Videófelvétel a prompterrel. A hangot csak a szünetfigyeléshez mérjük, beszédfelismerő nem fut.
import { kamera, Felvevo, lezar } from '../recorder/camera.js';
import { kepEllenorzes } from '../recorder/brightness.js';
import { Hangmero } from '../tempo/audio.js';
import { Szunetfigyelo } from '../tempo/pause.js';
import { ProfilOra } from '../prompter/clock.js';
import { PrompterNezet } from '../prompter/view.js';
import { Mozdulat } from '../prompter/gestures.js';
import { VideoIro, maradjonMeg, videoModositas } from '../storage/db.js';
import { NEMA_DB } from '../tempo/vad.js';
import { rovidSzunetekkel } from '../tempo/profile.js';
import { profilTempo } from '../tempo/subtitles.js';
import { Kilepett, Szinpad, animal } from './stage.js';
import { szovegsav } from './band.js';
import { ebren, el, var_ } from './dom.js';

const MERES_MP = 0.04;
const VEGE_CSEND = 4; // ennyi csend után áll le magától a szöveg végén

/**
 * @param {Object} b
 * @param {import('../storage/db.js').Iras} b.iras
 * @param {string} b.cim
 * @param {import('../script/words.js').Szoveg} b.szoveg
 * @param {import('../tempo/profile.js').Profil} b.profil
 * @param {import('../storage/settings.js').Beallitas} b.beall
 * @returns {Promise<{id:string, tempo:number}|null>} null: a felvétel előtt kilépett
 */
export async function videoFelvetel(b) {
  const { allas } = b.beall;
  const sz = new Szinpad({ video: true });
  sz.gyoker.classList.add('sav', 'sav-' + allas);
  const video = /** @type {HTMLVideoElement} */ (sz.video);
  /** @type {(() => void)[]} */ const takarit = [];
  maradjonMeg();
  try {
    const nezet = new PrompterNezet(sz.doboz, b.szoveg);
    takarit.push(() => nezet.bezar());
    nezet.mutat(0, 0, 1);
    await sz.kell(sz.allas(allas));

    sz.nagy('Kamera indul…');
    const nyitas = kamera(video, allas, b.beall.javitas);
    // Ha nyitás közben lépnek ki, a később megérkező kamerát is be kell zárni.
    takarit.push(() => void nyitas.then((k) => lezar(k.stream), () => {}));
    const { stream } = await sz.kell(nyitas);
    const alvas = await ebren();
    takarit.push(alvas);

    if ((await sz.kell(kepEllenorzes(video))).fekete) {
      const megis = await sz.kell(
        new Promise((kesz) => {
          sz.nagy(
            'A kamera fekete képet ad.',
            el('p', { className: 'takaro-sugo' }, 'Nézd meg, nincs-e letakarva a lencse.'),
            el('button', { className: 'gomb fo', type: 'button', onclick: () => kesz(false) }, 'Vissza'),
            el('button', { className: 'gomb', type: 'button', onclick: () => kesz(true) }, 'Felvétel így is'),
          );
        }),
      );
      if (!megis) return null;
    }

    // Előkészítés: élő kép, beállítható szövegsáv.
    const sav = szovegsav(sz, nezet, allas);
    sz.nagy(null);
    const indulhat = await sz.kell(
      new Promise((kesz) => {
        sz.gomb('Mégse', 'halk', () => kesz(false));
        if (allas === 'fekvo') sz.gomb('Másik oldal', 'halk', sav.masikOldal);
        sz.gomb('Szöveg beállítása', 'halk', sav.nyitCsuk);
        sz.gomb('Felvétel', 'piros', () => kesz(true));
      }),
    );
    if (!indulhat) return null;
    sav.kesz();
    sz.gombok.replaceChildren();

    if (b.beall.varakozas) await sz.visszaszamlal(b.beall.varakozas, 'Helyezkedj el!');

    const mero = new Hangmero(stream);
    takarit.push(() => mero.bezar());
    const figyelo = new Szunetfigyelo();
    const szunet = b.beall.szunet;
    if (szunet) {
      // A visszaszámlálás alatt méri a háttérzajt. Az első másodperc kimarad: abban még ott a koppintás zaja.
      /** @type {number[]} */ const csend = [];
      const t0 = performance.now();
      const meres = setInterval(() => performance.now() - t0 > 1000 && csend.push(mero.szint()), MERES_MP * 1000);
      try {
        await sz.visszaszamlal(3, 'Maradj csendben, a háttérzajt mérem.');
      } finally {
        clearInterval(meres);
      }
      if (csend.length) figyelo.kalibral(csend);
    } else {
      await sz.visszaszamlal(3);
    }

    /** @type {VideoIro|null} */ let iro = null;
    /** @type {(ok: string) => void} */ let vege = () => {};
    const felvevo = new Felvevo(stream, true, (d) => iro?.darab(d));
    felvevo.indul();
    iro = new VideoIro(
      { irasId: b.iras.id, cim: b.cim, allas, tipus: felvevo.r?.mimeType || 'video/mp4' },
      (h) => vege(h?.name === 'QuotaExceededError' ? 'elfogyott a hely a telefonon' : 'a mentés nem sikerült: ' + (h?.message || h)),
    );
    sz.gyoker.classList.add('felveszi');

    const t0 = performance.now();
    const most = () => (performance.now() - t0) / 1000;
    const ora = new ProfilOra(szunet ? rovidSzunetekkel(b.profil) : b.profil, b.szoveg.szavak, b.iras.tempo ?? 1);
    figyelo.indul(0, mero.szint());
    // A hangerőt a felirathoz is megőrzi: ebből derül ki utólag, mikor hangzottak el a szavak.
    /** @type {number[]} */ const gorbe = [];
    const meres = setInterval(() => {
      const t = most();
      const s = mero.szint();
      figyelo.mer(t, s);
      gorbe[Math.round(t / MERES_MP)] = Math.round(s * 10) / 10;
    }, MERES_MP * 1000);
    takarit.push(() => clearInterval(meres));

    const ok = await new Promise((kesz) => {
      vege = kesz;
      sz.elhagyva.catch(() => kesz('kiléptél a felvételből'));
      sz.gomb('Leállítás', 'piros', () => kesz(''));

      const hatter = () => document.hidden && kesz('az app a háttérbe került');
      document.addEventListener('visibilitychange', hatter);
      takarit.push(() => document.removeEventListener('visibilitychange', hatter));
      for (const s of stream.getTracks()) {
        s.addEventListener('ended', () => kesz(s.kind === 'audio' ? 'a telefon elvette a mikrofont' : 'a telefon elvette a kamerát'));
      }
      // Hívásnál a mikrofon elnémul. Egy pillanatnyi kihagyás még nem baj.
      const hangsav = stream.getAudioTracks()[0];
      hangsav?.addEventListener('mute', () => setTimeout(() => hangsav.muted && kesz('elnémult a mikrofon, például hívás miatt'), 1500));

      takarit.push(vezerles(sz, ora, most));
      let vegenOta = 0;
      takarit.push(
        animal((dt) => {
          const t = most();
          sz.ido(t);
          const beszel = !szunet || figyelo.beszel;
          const tempo = ora.tempo === 1 ? '' : ` · ${Math.round(ora.tempo * 100)}%`;
          if (ora.all) sz.jelez('❚❚ Megállítva' + tempo, 'sarga');
          else sz.jelez((beszel ? '● Felvétel' : '● Szünet') + tempo, beszel ? 'voros' : 'sarga');
          ora.lep(dt, szunet ? { beszel: figyelo.beszel, hangHossz: figyelo.hangHossz(t) } : null);
          nezet.mutat(ora.hely, Math.min(b.szoveg.szavak.length - 1, Math.floor(ora.hely)), dt);
          if (felvevo.r?.state === 'inactive') kesz('a felvevő magától leállt');
          // Csak csendben áll le magától, hogy a szövegen túl mondott zárszó se vágódjon le.
          const csendben = szunet && !figyelo.beszel && !ora.all && ora.hatra <= Math.min(8, b.szoveg.szavak.length * 0.3);
          vegenOta = csendben ? vegenOta + dt : 0;
          if (b.beall.vegen && vegenOta > VEGE_CSEND) kesz('');
        }),
      );
    });

    sz.gombok.replaceChildren();
    sz.nagy('Mentés…');
    const hossz = await felvevo.leall();
    const id = await iro.vege(hossz, ok);
    if (!id) throw new Error('A felvétel üres lett. ' + [ok, ...felvevo.hibak].filter(Boolean).join('; '));
    // A kimaradt mérések (például egy akadás) helyére az előző érték kerül.
    for (let k = 0; k < gorbe.length; k++) gorbe[k] ??= k ? gorbe[k - 1] : NEMA_DB;
    const mpSzotag = profilTempo(b.profil, b.szoveg.szavak) / ora.tempo;
    await videoModositas(id, { felirat: { gorbe, lepes: MERES_MP, szoveg: b.iras.szoveg, meddig: ora.hely, mpSzotag } }).catch(() => {});
    return { id, tempo: ora.tempo };
  } catch (h) {
    if (h instanceof Kilepett) return null;
    throw h;
  } finally {
    takarit.reverse().forEach((f) => f());
    sz.bezar();
    await var_(0);
  }
}

/**
 * Érintések a képernyőn: koppintás megállít és folytat, dupla koppintás egy mondatot vissza, húzás tempót állít.
 * @param {Szinpad} sz @param {ProfilOra} ora @param {() => number} most
 * @returns {() => void}
 */
function vezerles(sz, ora, most) {
  const m = new Mozdulat();
  let alap = ora.tempo;
  const gombon = (/** @type {Event} */ e) => /** @type {HTMLElement} */ (e.target).closest('button');
  const le = (/** @type {PointerEvent} */ e) => {
    if (gombon(e) || !e.isPrimary) return;
    alap = ora.tempo;
    m.le(most(), e.clientY);
  };
  const mozog = (/** @type {PointerEvent} */ e) => {
    const d = e.isPrimary ? m.mozog(e.clientY) : null;
    if (d !== null) ora.allitTempo(Math.round((alap + d) * 100) / 100);
  };
  const fel = (/** @type {PointerEvent} */ e) => {
    if (!e.isPrimary || m.fel(most()) !== 'dupla') return;
    ora.mondatVissza();
    ora.all = false;
  };
  const megse = () => m.megse();
  sz.gyoker.addEventListener('pointerdown', le);
  sz.gyoker.addEventListener('pointermove', mozog);
  sz.gyoker.addEventListener('pointerup', fel);
  sz.gyoker.addEventListener('pointercancel', megse);
  // A színpaddal együtt az eseményfigyelők is eltűnnek, csak az időzítőt kell leállítani.
  return animal(() => {
    if (m.lejart(most())) ora.all = !ora.all;
  });
}

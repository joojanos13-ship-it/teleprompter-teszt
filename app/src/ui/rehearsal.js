// Próba: hangfelvétel → tempóprofil → visszajátszás és javítás.
import { feldolgoz } from '../script/words.js';
import { hangFeldolgozas, HangLejatszo, Hangmero } from '../tempo/audio.js';
import { beszedSzakaszok } from '../tempo/vad.js';
import { illesztHanghoz } from '../tempo/align.js';
import { helyzet, szoIndex } from '../tempo/profile.js';
import { helyenVan, javitott, REAKCIO } from '../tempo/correct.js';
import { probaJegyzet, tempoterv } from '../tempo/plan.js';
import { Felvevo, hangKeres, lezar } from '../recorder/camera.js';
import { PrompterNezet } from '../prompter/view.js';
import { hang, hangMentes, iras, irasMentes } from '../storage/db.js';
import { beallit, beallitas, szotagMp } from '../storage/settings.js';
import { Szinpad, animal } from './stage.js';
import { datum, ebren, el, gomb, perc, uzenosav } from './dom.js';
import { fejlec } from './header.js';
import { cimke } from './texts.js';

const MAX_PROBA = 15 * 60;

/** @param {string} id */
export async function probaOldal(id) {
  const i = await iras(id);
  if (!i) return null;
  const { elem: sav, uzen } = uzenosav();
  const allapot = el('div', {});
  const fajl = el('input', { type: 'file', accept: 'audio/*,video/*', hidden: true });

  const frissit = async () => {
    const most = await iras(id);
    if (!most) return;
    const t = tempoterv(most, szotagMp());
    const lejatszhato = t.allapot === 'friss' && (await hang(id));
    const j = most.proba && t.allapot === 'friss' ? probaJegyzet(t.profil, t.szoveg.szavak) : { ujra: [], csend: [] };
    const helyek = (/** @type {string[]} */ h) => h.map((x) => `„${x}”`).join(', ');
    allapot.replaceChildren(
      ...(most.proba
        ? [
            el('p', { className: 'tenyek' }, `Legutóbbi próba: ${datum(most.proba.mikor)}, ${perc(most.proba.profil.hossz)}`),
            t.allapot === 'atirt' &&
              el('p', { className: 'uzenet' }, 'A próba óta átírtad a szöveget. A változatlan részek tempója megmaradt, az új részt megbecsültem. Ha sokat változott, csinálj új próbát.'),
            j.ujra.length > 0 &&
              el('p', { className: 'uzenet' }, `Úgy hallottam, hogy itt újrakezdted: ${helyek(j.ujra)}. A félbehagyott részt kihagytam, az utolsó elmondás számít.`),
            j.csend.length > 0 &&
              el('p', { className: 'uzenet' }, `Itt sokáig csend volt, mielőtt folytattad: ${helyek(j.csend)}. A várakozást a felvételnél lerövidítem. Ha ott bakiztál, hallgasd vissza, és ha elcsúszik a kiemelés, csinálj új próbát.`),
            lejatszhato && gomb('Visszajátszás és javítás', '', async () => (await visszajatszas(most, /** @type {Blob} */ (lejatszhato)), frissit()), uzen),
            el('a', { className: 'gomb fo', href: '#/felvetel/' + id }, 'Tovább a felvételhez'),
          ].filter((x) => !!x)
        : []),
    );
    indito.textContent = most.proba ? 'Új próba' : 'Próba indítása';
    indito.classList.toggle('fo', !most.proba);
  };

  /** @param {Blob} blob */
  const feldolgozo = async (blob) => {
    uzen('Feldolgozás…');
    const eredmeny = await probaFeldolgozas(i.szoveg, blob);
    await hangMentes(id, eredmeny.wav);
    // Új próba, új alaptempó: a korábbi kézi állítás már nem érvényes rá.
    await irasMentes(id, { proba: { profil: eredmeny.profil, szoveg: i.szoveg, mikor: new Date().toISOString(), javitas: [] }, tempo: 1 });
    beallit({ szotagMp: eredmeny.tempo });
    await frissit();
    uzen(
      eredmeny.gyanus
        ? 'Kész, de a tempó szokatlan. Valószínűleg nem a teljes szöveget olvastad fel, vagy erős volt a zaj. Hallgasd vissza, mielőtt felveszel.'
        : 'Kész a próba. Hallgasd vissza, vagy mehetsz a felvételre.',
    );
  };

  const indito = gomb('Próba indítása', 'fo', async () => {
    const blob = await hangproba(feldolgoz(i.szoveg));
    if (blob) await feldolgozo(blob);
  }, uzen);
  const betolto = gomb('Kész hangfájl betöltése', '', () => fajl.click(), uzen);
  fajl.onchange = async () => {
    const f = fajl.files[0];
    fajl.value = '';
    if (!f) return;
    try {
      await feldolgozo(f);
    } catch (h) {
      console.error(h);
      uzen('Ebből a fájlból nem sikerült tempót készíteni. ' + /** @type {Error} */ (h).message, true);
    }
  };

  await frissit();
  return {
    elem: el(
      'div',
      {},
      fejlec('Próba', '#/szoveg/' + id),
      el('p', { className: 'tenyek' }, cimke(i)),
      el('p', {}, 'Olvasd fel egyszer hangosan a teljes szöveget, úgy, ahogy a videóban mondanád. Ebből tanulja meg az app a tempódat és a szüneteidet. Kép nem készül. Ha belebakizol, várj egy kicsit, és kezdd újra a mondatot az elejétől: az app az utolsó elmondást veszi figyelembe.'),
      sav,
      allapot,
      indito,
      betolto,
      fajl,
    ),
  };
}

/**
 * Hang → tempóprofil.
 * @param {string} szoveg @param {Blob} blob
 */
async function probaFeldolgozas(szoveg, blob) {
  const { gorbe, hossz, wav } = await hangFeldolgozas(blob);
  const profil = illesztHanghoz(feldolgoz(szoveg).szavak, beszedSzakaszok(gorbe), hossz);
  const tempo = /** @type {any} */ (profil.meres).szotagMp;
  return { profil, wav, tempo, gyanus: tempo < 3 || tempo > 8.5 };
}

/** Hangfelvétel kézzel görgethető szöveggel. @param {import('../script/words.js').Szoveg} szoveg @returns {Promise<Blob|null>} */
async function hangproba(szoveg) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: hangKeres(beallitas().javitas) });
  const sz = new Szinpad({ sugo: 'Olvasd fel hangosan. A szöveget ujjal görgetheted.' });
  const nezet = new PrompterNezet(sz.doboz, szoveg, { kezi: true });
  const alvas = await ebren();
  const mero = new Hangmero(stream);
  /** @type {Blob[]} */ const darabok = [];
  let stop = () => {};
  try {
    await sz.visszaszamlal(3);
    const f = new Felvevo(stream, false, (b) => darabok.push(b));
    f.indul();
    const t0 = performance.now();
    const jo = await sz.kell(
      new Promise((kesz) => {
        sz.gomb('Mégse', 'halk', () => kesz(false));
        sz.gomb('Kész, végigolvastam', 'fo', () => kesz(true));
        stop = animal(() => {
          const t = (performance.now() - t0) / 1000;
          sz.ido(t);
          const db = mero.szint();
          sz.jelez(db > -50 ? '● Hallak' : '○ Csend', db > -50 ? 'zold' : '');
          if (t > MAX_PROBA || f.r?.state === 'inactive') kesz(true);
        });
      }),
    );
    await f.leall();
    return jo ? new Blob(darabok, { type: f.r?.mimeType.split(';')[0] }) : null;
  } finally {
    stop();
    mero.bezar();
    lezar(stream);
    alvas();
    nezet.bezar();
    sz.bezar();
  }
}

/**
 * Visszajátszás kiemeléssel. Ha a kiemelés nem ott jár, ahol a hang, a hallott szóra koppintva javítható.
 * @param {import('../storage/db.js').Iras} i @param {Blob} blob
 */
async function visszajatszas(i, blob) {
  const proba = /** @type {import('../storage/db.js').Proba} */ (i.proba);
  const szoveg = feldolgoz(i.szoveg);
  let javitas = [...proba.javitas];
  let profil = javitott(proba.profil, javitas);
  const ALAP = 'Ha a kiemelés elcsúszik, koppints arra a szóra, amit éppen hallasz.';
  const sz = new Szinpad({ sugo: ALAP });
  const lejatszo = new HangLejatszo(blob);
  const mentes = async () => {
    profil = javitott(proba.profil, javitas);
    vissza.disabled = !javitas.length;
    await irasMentes(i.id, { proba: { ...proba, javitas } });
  };
  const nezet = new PrompterNezet(sz.doboz, szoveg, {
    vonal: 0.4,
    onKoppintas: (n) => {
      const most = lejatszo.most;
      const t = Math.max(0, most - (lejatszo.szol ? REAKCIO : 0));
      if (!most) return; // még nem indult el, nincs mihez igazítani
      if (helyenVan(profil, n, most)) {
        sz.sugo.textContent = 'Ez a szó a helyén van, nem kell javítani.';
        return;
      }
      javitas = [...javitas, { i: n, t }];
      sz.sugo.textContent = `Javítva: „${szoveg.szavak[n].nyers}”`;
      mentes();
    },
  });
  let stop = () => {};
  const vissza = sz.gomb('Javítás vissza', 'halk', () => {
    javitas = javitas.slice(0, -1);
    sz.sugo.textContent = 'Az utolsó javítást visszavontam.';
    mentes();
  });
  vissza.disabled = !javitas.length;
  try {
    sz.sugo.textContent = 'Hang betöltése…';
    await sz.kell(lejatszo.betolt());
    sz.sugo.textContent = ALAP;
    await sz.kell(
      new Promise((kesz) => {
        sz.gomb('−5 mp', 'halk', () => lejatszo.ugrik(lejatszo.most - 5));
        const indito = sz.gomb('Szünet', 'halk', () => {
          if (lejatszo.szol) return lejatszo.megall();
          sz.sugo.textContent = ALAP;
          lejatszo.indul();
        });
        sz.gomb('Kész', 'fo', () => kesz(null));
        let elozo = -1;
        let all = 0; // mióta nem halad a hang, pedig szólnia kellene (mp)
        stop = animal((dt) => {
          const t = lejatszo.most;
          all = lejatszo.szol && t === elozo ? all + dt : 0;
          elozo = t;
          if (all > 2) {
            lejatszo.megall();
            all = 0;
            sz.sugo.textContent = 'A telefon nem engedi a hangot. Zárd be a többi hangot használó appot, vagy kapcsold ki a Bluetooth-t, aztán nyomd meg a Lejátszás gombot.';
          }
          const felirat = lejatszo.szol ? 'Szünet' : 'Lejátszás';
          if (indito.textContent !== felirat) indito.textContent = felirat;
          sz.ido(t, lejatszo.hossz);
          nezet.mutat(helyzet(profil, t), szoIndex(profil, t), dt);
        });
        lejatszo.indul();
      }),
    );
  } finally {
    stop();
    lejatszo.bezar();
    nezet.bezar();
    sz.bezar();
  }
}

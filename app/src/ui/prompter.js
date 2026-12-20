// Két képernyős mód: teljes képernyős prompter laptopon vagy tableten. Videót nem vesz fel,
// azt egy másik telefon gyári kameraappja készíti.
import { iras, irasMentes } from '../storage/db.js';
import { beallit, beallitas, szotagMp } from '../storage/settings.js';
import { tempoterv } from '../tempo/plan.js';
import { hangKeres, lezar } from '../recorder/camera.js';
import { vanFelismero } from '../recognizer/recognizer.js';
import { EloHajto, TempoHajto } from '../prompter/drivers.js';
import { billentyu } from '../prompter/keys.js';
import { elozoMondat, kovMondat } from '../prompter/sentences.js';
import { PrompterNezet } from '../prompter/view.js';
import { csuszka } from './band.js';
import { ebren, el, gomb, perc, uzenosav } from './dom.js';
import { fejlec } from './header.js';
import { Kilepett, Szinpad, animal } from './stage.js';
import { cimke } from './texts.js';

const REJTES_MP = 3; // ennyi mozdulatlanság után eltűnnek a gombok

const HIBA = /** @type {Record<string, string>} */ ({
  network: 'Nincs internet, ezért az élő követés nem megy.',
  'audio-capture': 'Az élő követés nem kap hangot a mikrofontól.',
  'not-allowed': 'A böngésző nem engedi az élő követést.',
  'service-not-allowed': 'A böngésző nem engedi az élő követést.',
  'language-not-supported': 'A felismerő itt nem tud magyarul.',
});

/** @param {string} id */
export async function prompterOldal(id) {
  const i = await iras(id);
  if (!i) return null;
  const terv = tempoterv(i, szotagMp());
  if (!terv.szoveg.szavak.length) return null;
  const { elem: sav, uzen } = uzenosav();
  const elo = vanFelismero();
  const mentett = beallitas().prompter;
  let kovetes = elo ? mentett.kovetes : 'tempo';

  const magyarazat = el('p', { className: 'uzenet' });
  const kiir = () => {
    magyarazat.textContent =
      kovetes === 'elo'
        ? 'Internet kell hozzá. Amíg a szöveg fut, a Chrome a hangodat külső kiszolgálóra (jellemzően a Google-höz) küldi, hogy szöveggé alakítsa. Megállítva nem küld semmit.'
        : (terv.allapot === 'nincs' ? 'Ehhez a szöveghez itt még nincs próba, ezért átlagos tempóval megy, és megáll, ha elhallgatsz. ' : 'A próbád tempójával megy, és megáll, ha elhallgatsz. ') +
          'Internet nem kell hozzá, a hangod a készüléken marad.';
  };
  const valaszto = (/** @type {'elo'|'tempo'} */ ertek, /** @type {string} */ nev) =>
    el(
      'label',
      { className: 'valaszto' },
      el('input', {
        type: 'radio',
        name: 'kovetes',
        checked: kovetes === ertek,
        disabled: ertek === 'elo' && !elo,
        onchange: () => {
          kovetes = ertek;
          beallit({ prompter: { ...beallitas().prompter, kovetes } });
          kiir();
        },
      }),
      el('span', {}, nev),
    );
  kiir();

  return {
    elem: el(
      'div',
      {},
      fejlec('Prompter', '#/szoveg/' + id),
      el('p', { className: 'tenyek' }, `${cimke(i)}, kb. ${perc(terv.profil.hossz)}`),
      el('p', {}, 'Ezen a képernyőn csak a szöveg fut. A videót egy másik telefon veszi fel, a saját kameraappjával.'),
      sav,
      !elo && el('p', { className: 'uzenet baj' }, 'Ebben a böngészőben nincs beszédfelismerő. Az élő követéshez nyisd meg az oldalt a Google Chrome-ban.'),
      el('fieldset', {}, el('legend', {}, 'Mi vigye a szöveget?'), valaszto('elo', 'Élő követés'), valaszto('tempo', 'Tempó szerint')),
      magyarazat,
      gomb('Prompter indítása', 'fo', async () => {
        const tempo = await prompter({ ...terv, tempo: i.tempo ?? 1, kovetes });
        if (tempo === (i.tempo ?? 1)) return;
        i.tempo = tempo;
        await irasMentes(id, { tempo });
      }, uzen),
      el('h2', {}, 'Így készülj elő'),
      el(
        'ol',
        { className: 'lepesek' },
        el('li', {}, 'Állítsd a telefont a hátsó kamerájával magad felé, közvetlenül a képernyő fölé vagy mellé.'),
        el('li', {}, 'Indítsd el a promptert, és a „Szöveg beállítása” gombbal tedd a sárga jelet a lencse magasságába.'),
        el('li', {}, 'Nyomd meg az Indítást, majd a telefonon a felvételt. A szöveg áll, amíg meg nem szólalsz.'),
      ),
      el('h2', {}, 'Billentyűk és lapozó'),
      el(
        'dl',
        { className: 'mozdulatok' },
        el('dt', {}, 'Szóköz vagy Enter'), el('dd', {}, 'megállítja vagy elindítja a szöveget'),
        el('dt', {}, 'Nyilak vagy a lapozó gombjai'), el('dd', {}, 'egy mondatot előre vagy vissza'),
        el('dt', {}, 'Home'), el('dd', {}, 'a szöveg elejére'),
        el('dt', {}, 'Plusz és mínusz'), el('dd', {}, 'gyorsít vagy lassít, ha a szöveg tempó szerint megy'),
        el('dt', {}, 'Kattintás egy szóra'), el('dd', {}, 'onnan folytatja'),
      ),
    ),
  };
}

/**
 * A prompter a kilépésig fut.
 * @param {Object} b
 * @param {import('../script/words.js').Szoveg} b.szoveg
 * @param {import('../tempo/profile.js').Profil} b.profil
 * @param {number} b.tempo
 * @param {'elo'|'tempo'} b.kovetes
 * @returns {Promise<number>} a kézzel beállított tempó
 */
async function prompter(b) {
  const { szavak } = b.szoveg;
  const { javitas } = beallitas();
  const sz = new Szinpad();
  sz.gyoker.classList.add('nagy');
  /** @type {(() => void)[]} */ const takarit = [];
  let { tempo } = b;
  /** @type {import('../prompter/drivers.js').Hajto|null} */ let hajto = null;
  let bezarva = false;
  try {
    let voltRejtve = false;
    const nezet = new PrompterNezet(sz.doboz, b.szoveg, { onKoppintas: (i) => !voltRejtve && ugrik(i) });
    takarit.push(() => nezet.bezar());
    const panel = beallitoPanel(sz, nezet);
    await sz.kell(sz.teljesKepernyo());
    takarit.push(await ebren());

    // Az engedélyt most kéri, nem akkor, amikor már a kamera előtt áll.
    const nyitMikrofon = () => navigator.mediaDevices.getUserMedia({ audio: hangKeres(javitas) });
    const elsoNyitas = nyitMikrofon();
    let atvett = false;
    takarit.push(() => void elsoNyitas.then((s) => atvett || lezar(s), () => {}));
    /** @type {MediaStream|null} */ let stream = null;
    try {
      stream = await sz.kell(elsoNyitas);
    } catch (h) {
      if (h instanceof Kilepett || b.kovetes === 'elo') throw h;
      sz.sugo.textContent = 'Nincs mikrofon, ezért a szöveg nem áll meg, ha elhallgatsz.';
    }

    /** @type {(m: import('../prompter/keys.js').Muvelet) => void} */ let vegrehajt = () => {};
    const gombnyomas = (/** @type {KeyboardEvent} */ e) => {
      const m = billentyu(e);
      const cel = e.target instanceof Element ? e.target : null;
      // A csúszka a nyilakat, a kijelölt gomb a szóközt és az Entert magának kapja.
      if (!m || cel?.closest('input') || (cel?.closest('button') && (e.key === ' ' || e.key === 'Enter'))) return;
      e.preventDefault();
      if (m !== 'semmi') vegrehajt(m);
    };
    addEventListener('keydown', gombnyomas);
    takarit.push(() => removeEventListener('keydown', gombnyomas));
    // Egérrel megnyomott gomb ne maradjon kijelölve, különben a szóköz azt nyomná meg újra.
    sz.gombok.addEventListener('click', (e) => e.detail && /** @type {HTMLElement} */ (document.activeElement)?.blur());

    // ---- Előkészítés ----
    const indulhat = await sz.kell(
      new Promise((kesz) => {
        vegrehajt = (m) => (m === 'valt' || m === 'elore' ? kesz(true) : m === 'kilep' && kesz(false));
        sz.gomb('Mégse', 'halk', () => kesz(false));
        sz.gomb('Szöveg beállítása', 'halk', panel.nyitCsuk);
        sz.gomb('Indítás', 'fo', () => kesz(true));
      }),
    );
    vegrehajt = () => {};
    sz.gombok.replaceChildren();
    panel.csuk();
    if (!indulhat) return tempo;

    takarit.push(() => hajto?.bezar());
    /** @param {MediaStream|null} s */
    const tempoHajto = (s) => {
      const h = new TempoHajto(b.profil, szavak, tempo, s);
      hajto = h;
      return h;
    };
    if (b.kovetes === 'elo') {
      lezar(stream); // a felismerő egyedül használja a mikrofont
      hajto = new EloHajto(szavak, (kod) => void tartalek(kod));
    } else {
      atvett = true;
      const h = tempoHajto(stream);
      await h.zajmeres(() => sz.visszaszamlal(3, stream ? 'Maradj csendben, a háttérzajt mérem.' : ''));
    }

    // ---- Futás ----
    let mozdult = performance.now();
    const ebreszt = () => (mozdult = performance.now());
    let valt = false;
    /** Ha az élő követés elakad, a próba tempójával megy tovább onnan, ahol tart. @param {string} kod */
    async function tartalek(kod) {
      if (valt || !hajto) return;
      valt = true;
      const i = Math.min(szavak.length - 1, hajto.itt);
      hajto.bezar();
      const s = await nyitMikrofon().catch(() => null);
      if (bezarva) return lezar(s);
      const uj = tempoHajto(s);
      uj.ide(i);
      // Mikrofon nélkül nem tudná, beszél-e, ezért nem indul el magától.
      if (s) uj.folytat();
      sz.sugo.textContent =
        (HIBA[kod] || 'Az élő követés leállt.') + (s ? ' A tempód szerint megyek tovább.' : ' A tempód szerint mehet tovább: nyomd meg a szóközt.');
      ebreszt();
    }
    /** @param {number} i */
    function ugrik(i) {
      hajto?.ide(i);
      ebreszt();
    }
    const valto = () => {
      if (!hajto) return;
      if (hajto.all) hajto.folytat();
      else hajto.megall();
      ebreszt();
    };

    await sz.kell(
      new Promise((kesz) => {
        sz.gomb('Kilépés', 'halk', () => kesz(null));
        sz.gomb('Elejére', 'halk', () => ugrik(0));
        sz.gomb('‹ Mondat', 'halk', () => hajto && ugrik(elozoMondat(szavak, hajto.itt))).ariaLabel = 'Egy mondatot vissza';
        sz.gomb('Mondat ›', 'halk', () => elore()).ariaLabel = 'Egy mondatot előre';
        sz.gomb('Szöveg beállítása', 'halk', panel.nyitCsuk);
        const indito = sz.gomb('Megállítás', 'fo', valto);
        const elore = () => {
          const i = hajto && kovMondat(szavak, hajto.itt);
          if (i !== null) ugrik(i);
        };
        const tempoz = (/** @type {number} */ d) => {
          if (!(hajto instanceof TempoHajto)) return;
          hajto.ora.allitTempo(Math.round((hajto.ora.tempo + d) * 100) / 100);
          tempo = hajto.ora.tempo;
          ebreszt();
        };
        vegrehajt = (m) => {
          if (m === 'valt') valto();
          else if (m === 'elore') elore();
          else if (m === 'vissza') hajto && ugrik(elozoMondat(szavak, hajto.itt));
          else if (m === 'eleje') ugrik(0);
          else if (m === 'gyorsit') tempoz(0.05);
          else if (m === 'lassit') tempoz(-0.05);
          // Teljes képernyőből az Escape előbb csak kilép onnan, futó szöveget pedig csak megállít.
          else if (m === 'kilep') hajto?.all ? kesz(null) : valto();
        };

        // Rejtett gomboknál az első érintés csak előhozza őket. A helyben álló egér alatt görgő szöveg nem mozdulat.
        let hol = '';
        const mutato = (/** @type {PointerEvent} */ e) => {
          const itt = `${e.clientX},${e.clientY}`;
          if (e.type === 'pointerdown') voltRejtve = sz.gyoker.classList.contains('rejtve');
          if (e.type === 'pointerdown' || itt !== hol) ebreszt();
          hol = itt;
        };
        sz.gyoker.addEventListener('pointerdown', mutato, true);
        sz.gyoker.addEventListener('pointermove', mutato);
        // Érintésnél a kattintás már az épp előbukkanó gombra esne, például a Kilépésre.
        sz.gyoker.addEventListener('click', (e) => voltRejtve && e.detail && e.stopPropagation(), true);
        const hatter = () => document.hidden && hajto?.megall();
        document.addEventListener('visibilitychange', hatter);
        takarit.push(() => document.removeEventListener('visibilitychange', hatter));

        hajto?.folytat();
        let ido = 0;
        takarit.push(
          animal((dt) => {
            if (!hajto) return;
            hajto.lep(dt);
            if (!hajto.all) ido += dt;
            sz.ido(ido);
            const { hely } = hajto;
            const vege = hely >= szavak.length - 0.01;
            sz.jelez(...(vege ? /** @type {[string, string]} */ (['A szöveg végére értél', 'zold']) : hajto.jelzes()));
            const felirat = hajto.all ? 'Folytatás' : 'Megállítás';
            if (indito.textContent !== felirat) indito.textContent = felirat;
            nezet.mutat(hely, Math.min(szavak.length - 1, Math.floor(hely)), dt);
            const rejt = !hajto.all && !vege && !panel.nyitva && performance.now() - mozdult > REJTES_MP * 1000;
            sz.gyoker.classList.toggle('rejtve', rejt);
          }),
        );
      }),
    );
    return tempo;
  } catch (h) {
    if (h instanceof Kilepett) return tempo;
    throw h;
  } finally {
    bezarva = true;
    takarit.reverse().forEach((f) => f());
    sz.bezar();
  }
}

/** Betűméret, hasáb, olvasási vonal, tükrözés. @param {Szinpad} sz @param {PrompterNezet} nezet */
function beallitoPanel(sz, nezet) {
  const p = beallitas().prompter;
  const rajzol = () => {
    sz.gyoker.style.setProperty('--betu', p.betu + 'px');
    sz.gyoker.style.setProperty('--szelesseg', String(p.szelesseg));
    sz.gyoker.classList.toggle('tukros', p.tukor);
    nezet.vonalHely(p.vonal);
    nezet.meretez();
    // Futás közben a következő képkocka úgyis a helyére teszi.
    nezet.mutat(Math.max(0, nezet.kiemelt), Math.max(0, nezet.kiemelt), 1);
  };
  const valtozas = () => {
    rajzol();
    const { kovetes } = beallitas().prompter;
    beallit({ prompter: { ...p, kovetes } });
  };
  /** @param {string} nev @param {'betu'|'szelesseg'|'vonal'} kulcs @param {number} min @param {number} max @param {number} lepes */
  const cs = (nev, kulcs, min, max, lepes) =>
    csuszka(nev, p[kulcs], min, max, lepes, (ertek) => {
      p[kulcs] = ertek;
      valtozas();
    });
  const panel = el(
    'div',
    { className: 'panel', hidden: true },
    cs('Betűméret', 'betu', 28, 160, 4),
    cs('Szöveg szélessége', 'szelesseg', 30, 100, 2),
    cs('Olvasási vonal helye', 'vonal', 0.1, 0.9, 0.02),
    el(
      'label',
      { className: 'kapcsolo' },
      el('input', {
        type: 'checkbox',
        checked: p.tukor,
        onchange: (/** @type {any} */ e) => {
          p.tukor = e.target.checked;
          valtozas();
        },
      }),
      el('span', {}, 'Tükrözött szöveg prompterüveghez'),
    ),
  );
  sz.gyoker.append(panel);
  rajzol();
  const allit = (/** @type {boolean} */ nyit) => {
    panel.hidden = !nyit;
    panel.style.bottom = sz.gombok.offsetHeight + 8 + 'px'; // a gombsor keskeny képernyőn kétsoros
    if (!nyit && panel.contains(document.activeElement)) /** @type {HTMLElement} */ (document.activeElement).blur();
  };
  return {
    nyitCsuk: () => allit(panel.hidden),
    csuk: () => allit(false),
    get nyitva() {
      return !panel.hidden;
    },
  };
}

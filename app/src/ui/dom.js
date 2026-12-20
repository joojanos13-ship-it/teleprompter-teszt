// Apró segédek a felülethez.

/**
 * @param {string} tag
 * @param {Record<string, any>} [t] tulajdonságok; „on…” = esemény
 * @param {...(Node|string|null|false|undefined)} gyerek
 * @returns {any}
 */
export function el(tag, t = {}, ...gyerek) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(t)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e) /** @type {any} */ (e)[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...gyerek.filter((g) => g !== null && g !== false && g !== undefined).map((g) => /** @type {any} */ (g)));
  return e;
}

export const var_ = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

/** Érthető hibaüzenet. @param {any} h */
export function hibaSzoveg(h) {
  const t = {
    NotAllowedError: 'Nincs engedély a kamerához vagy a mikrofonhoz. A címsor bal szélén lévő ikonnál engedélyezd, majd próbáld újra.',
    NotFoundError: 'Nem találok kamerát vagy mikrofont ezen a készüléken.',
    NotReadableError: 'A kamerát vagy a mikrofont egy másik app használja. Zárd be azt, és próbáld újra.',
    OverconstrainedError: 'A kamera nem tudja a kért beállítást.',
    EncodingError: 'Ezt a hangfájlt a böngésző nem tudja beolvasni.',
    QuotaExceededError: 'Elfogyott a hely a telefonon. Törölj régi videókat, és próbáld újra.',
  };
  return /** @type {any} */ (t)[h?.name] || h?.message || String(h);
}

/** Ébren tartja a képernyőt. Ha az app a háttérbe kerül, a böngésző elengedi, ezért visszatéréskor újra kéri. @returns {Promise<() => void>} */
export async function ebren() {
  /** @type {any} */ let zar = null;
  let kell = true;
  const ker = async () => {
    if (document.hidden) return;
    const z = await navigator.wakeLock?.request('screen').catch(() => null);
    if (kell) zar = z;
    else z?.release();
  };
  document.addEventListener('visibilitychange', ker);
  await ker();
  return () => {
    kell = false;
    document.removeEventListener('visibilitychange', ker);
    zar?.release();
  };
}

/** 95 → „1:35” @param {number} mp */
export const perc = (mp) => `${Math.floor(mp / 60)}:${String(Math.floor(mp % 60)).padStart(2, '0')}`;

/** @param {number|string} ido */
export const datum = (ido) => new Date(ido).toLocaleString('hu-HU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

/** @param {number} bajt */
export const megabajt = (bajt) => `${Math.max(1, Math.round(bajt / 1e6))} MB`;

/** Üzenetsáv: üresen nem látszik. */
export function uzenosav() {
  const elem = el('p', { className: 'uzenet', role: 'status', hidden: true });
  return {
    elem,
    /** @param {string} s @param {boolean} [baj] */
    uzen(s, baj = false) {
      elem.hidden = !s;
      elem.textContent = s;
      elem.classList.toggle('baj', baj);
    },
  };
}

/**
 * Gomb, amely munka közben le van tiltva, és a hibát kiírja.
 * @param {string} felirat @param {string} osztaly @param {() => any} fn @param {(s:string, baj?:boolean) => void} uzen
 */
export function gomb(felirat, osztaly, fn, uzen) {
  const g = el(
    'button',
    {
      className: 'gomb ' + osztaly,
      type: 'button',
      onclick: async () => {
        g.disabled = true;
        uzen('');
        try {
          await fn();
        } catch (/** @type {any} */ h) {
          if (h?.name === 'Kilepett') return; // a telefon Vissza gombja, nem hiba
          console.error(h);
          uzen(hibaSzoveg(h), true);
        } finally {
          g.disabled = false;
        }
      },
    },
    felirat,
  );
  return g;
}

/** Törlés két koppintással: az első rákérdez, pár másodperc múlva magától visszaáll.
 * @param {string} felirat @param {string} kerdes @param {() => any} fn @param {(s:string, baj?:boolean) => void} uzen */
export function torloGomb(felirat, kerdes, fn, uzen) {
  let biztos = false;
  const g = gomb(felirat, 'torles', async () => {
    if (biztos) return fn();
    biztos = true;
    g.textContent = kerdes;
    g.classList.add('piros');
    setTimeout(() => {
      biztos = false;
      g.textContent = felirat;
      g.classList.remove('piros');
    }, 5000);
  }, uzen);
  return g;
}

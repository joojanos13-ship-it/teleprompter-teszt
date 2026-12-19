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
  };
  return /** @type {any} */ (t)[h?.name] || h?.message || String(h);
}

const FELISMERO_HIBA = {
  'not-allowed': 'Nincs engedély a mikrofonhoz.',
  'service-not-allowed': 'A böngésző letiltotta a beszédfelismerőt.',
  'audio-capture': 'A beszédfelismerő nem kap hangot a mikrofontól.',
  'language-not-supported': 'A magyar nyelv nem érhető el a felismerőben.',
  network: 'A felismerőhöz internet kell, és most nem éri el a kiszolgálót.',
};
export const felismeroHiba = (/** @type {string} */ k) => /** @type {any} */ (FELISMERO_HIBA)[k] || 'A felismerő hibát jelzett: ' + k;

let elfogadva = false;
/** A felismerő a hangot külső kiszolgálóra küldheti: erről előtte szólni kell. */
export function felismeroEngedely() {
  elfogadva ||= confirm(
    'A böngésző beszédfelismerője a hangodat külső kiszolgálóra (jellemzően a Google-höz) küldheti.\n\nMehet a teszt?',
  );
  return elfogadva;
}

/** Ébren tartja a képernyőt. @returns {Promise<() => void>} */
export async function ebren() {
  try {
    const z = await navigator.wakeLock.request('screen');
    return () => void z.release();
  } catch {
    return () => {};
  }
}

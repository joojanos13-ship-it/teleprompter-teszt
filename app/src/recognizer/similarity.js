// Laza szóegyezés: ékezet, elharapott szóvég és más rag nem akasztja meg.

/** Ekkora hasonlóságtól tekintjük ugyanannak a szónak. */
export const EGYEZIK = 0.72;

/** @param {string} s */
function ekezetNelkul(s) {
  return s.normalize('NFD').replace(/\p{M}/gu, '');
}

/**
 * Hasonlóság 0 és 1 között, súlyozott betűtávolság alapján. A szó vége kisebb súllyal számít.
 * @param {string} a
 * @param {string} b
 */
export function hasonlosag(a, b) {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const a0 = ekezetNelkul(a);
  const b0 = ekezetNelkul(b);
  if (a0 === b0) return 0.95;
  const hossz = Math.max(a.length, b.length);
  if (Math.min(a.length, b.length) <= 2) return 0;

  // A szó első 60%-a teljes, a vége fél súllyal számít.
  const suly = (/** @type {number} */ k) => (k < hossz * 0.6 ? 1 : 0.5);
  let ossz = 0;
  for (let k = 0; k < hossz; k++) ossz += suly(k);

  let sor = [0];
  for (let j = 1; j <= b.length; j++) sor[j] = sor[j - 1] + suly(j - 1);
  for (let i = 1; i <= a.length; i++) {
    const uj = [sor[0] + suly(i - 1)];
    for (let j = 1; j <= b.length; j++) {
      const s = suly(Math.max(i, j) - 1);
      const csere = a[i - 1] === b[j - 1] ? 0 : a0[i - 1] === b0[j - 1] && a0.length === a.length && b0.length === b.length ? 0.2 * s : s;
      uj[j] = Math.min(sor[j - 1] + csere, sor[j] + s, uj[j - 1] + s);
    }
    sor = uj;
  }
  return Math.max(0, 1 - sor[b.length] / ossz);
}

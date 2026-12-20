// Lépés mondatonként a szövegben. Mondatvég: ahol az írásjel legalább mondatnyi szünetet jelent.

/** @typedef {import('../script/words.js').Szo} Szo */

/** @param {Szo[]} szavak @param {number} i @returns {number} az i. szó mondatának első szava */
export function mondatEleje(szavak, i) {
  while (i > 0 && szavak[i - 1].szunet < 2) i--;
  return i;
}

/**
 * Vissza a mondat elejére. Ha még csak az első egy-két szónál tart, akkor az előzőére.
 * @param {Szo[]} szavak @param {number} itt
 */
export function elozoMondat(szavak, itt) {
  const i = mondatEleje(szavak, Math.max(0, Math.min(szavak.length - 1, itt)));
  return i > 0 && itt - i < 2 ? mondatEleje(szavak, i - 1) : i;
}

/** A következő mondat első szava, vagy null, ha ez az utolsó. @param {Szo[]} szavak @param {number} itt */
export function kovMondat(szavak, itt) {
  let i = Math.max(0, itt);
  while (i < szavak.length && szavak[i].szunet < 2) i++;
  return i + 1 < szavak.length ? i + 1 : null;
}

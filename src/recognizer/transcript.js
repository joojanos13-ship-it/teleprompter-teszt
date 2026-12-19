// A böngésző felismerőjének eredménylistájából egyetlen szöveg.

const egyszeru = (/** @type {string} */ s) => s.toLocaleLowerCase('hu').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Androidos Chrome-ban előfordul, hogy a lista elemei nem egymás folytatásai, hanem egyre hosszabb
 * változatai („ma” / „ma egy” / „ma egy olyan”). Ilyenkor csak a leghosszabb számít.
 * @param {string[]} darabok
 */
export function osszefuz(darabok) {
  /** @type {string[]} */ const ki = [];
  for (const d of darabok) {
    const uj = egyszeru(d);
    if (!uj) continue;
    const utolso = ki.length ? egyszeru(ki[ki.length - 1]) : null;
    if (utolso !== null && (uj === utolso || uj.startsWith(utolso + ' '))) ki[ki.length - 1] = d.trim();
    else ki.push(d.trim());
  }
  return ki.join(' ');
}

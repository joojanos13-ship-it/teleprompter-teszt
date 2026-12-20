// Beszédszakaszok és szünetek meghatározása a hangerőből (utólag, kész hangból).

/** @typedef {{start:number, end:number}} Szakasz */

export const NEMA_DB = -100;

/** @param {number} rms */
export function dB(rms) {
  return rms > 1e-5 ? 20 * Math.log10(rms) : NEMA_DB;
}

/**
 * Hangminták → hangerőgörbe (dB), lépésenként egy érték.
 * @param {Float32Array} mintak
 * @param {number} mintavetel
 * @param {number} [lepes] másodperc
 */
export function hangeroGorbe(mintak, mintavetel, lepes = 0.01) {
  const ugras = Math.round(mintavetel * lepes);
  const ablak = Math.round(mintavetel * 0.025);
  const ki = new Float32Array(Math.max(0, Math.floor(mintak.length / ugras)));
  for (let k = 0; k < ki.length; k++) {
    const eleje = k * ugras;
    const vege = Math.min(mintak.length, eleje + ablak);
    let osszeg = 0;
    for (let j = eleje; j < vege; j++) osszeg += mintak[j] * mintak[j];
    ki[k] = dB(Math.sqrt(osszeg / Math.max(1, vege - eleje)));
  }
  return ki;
}

/** @param {ArrayLike<number>} tomb @param {number} p 0–1 */
export function percentilis(tomb, p) {
  if (!tomb.length) return NaN;
  const r = Array.from(tomb).sort((a, b) => a - b);
  return r[Math.min(r.length - 1, Math.max(0, Math.round(p * (r.length - 1))))];
}

/** Hangküszöb a zaj és a beszéd szintje között. @param {ArrayLike<number>} gorbe */
export function kuszob(gorbe) {
  const beszed = percentilis(gorbe, 0.92);
  const zaj = Math.max(percentilis(gorbe, 0.08), beszed - 45);
  return { zaj, beszed, kuszob: zaj + Math.max(4, 0.35 * (beszed - zaj)) };
}

/**
 * @param {ArrayLike<number>} gorbe hangerő dB-ben
 * @param {{lepes?:number, minSzunet?:number, minBeszed?:number, kuszob?:number}} [b]
 * @returns {Szakasz[]}
 */
export function beszedSzakaszok(gorbe, b = {}) {
  const { lepes = 0.01, minSzunet = 0.22, minBeszed = 0.12 } = b;
  const szint = kuszob(gorbe);
  // Ha a hang egyenletes (néma vagy csupa zaj), nincs benne megkülönböztethető beszéd.
  if (b.kuszob === undefined && (!(szint.beszed > -70) || szint.beszed - percentilis(gorbe, 0.02) < 6)) return [];
  const be = b.kuszob ?? szint.kuszob;
  const ki = be - 3;

  /** @type {Szakasz[]} */ let szakaszok = [];
  let eleje = -1;
  for (let k = 0; k <= gorbe.length; k++) {
    const v = k < gorbe.length ? gorbe[k] : -Infinity;
    if (eleje < 0 && v >= be) eleje = k;
    else if (eleje >= 0 && v < ki) {
      szakaszok.push({ start: eleje * lepes, end: k * lepes });
      eleje = -1;
    }
  }
  // A túl rövid szünetek (zárhangok) nem számítanak, utána a túl rövid zajok esnek ki.
  /** @type {Szakasz[]} */ const egybe = [];
  for (const sz of szakaszok) {
    const e = egybe[egybe.length - 1];
    if (e && sz.start - e.end < minSzunet) e.end = sz.end;
    else egybe.push({ ...sz });
  }
  return egybe.filter((sz) => sz.end - sz.start >= minBeszed);
}

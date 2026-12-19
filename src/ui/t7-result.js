// A T7 négy próbájának kiértékelése. Képernyő nélküli, tesztelhető kód.

/**
 * @param {{db:number|null, szavak:number|null, hiba?:string}[]} er
 *   sorrend: csak felvétel, csak felismerés, felvétel→felismerés, felismerés→felvétel
 * @returns {{rovid:string, reszletes:string}}
 */
export function t7Kovetkeztetes([felvetel, felismeres, egyutt1, egyutt2]) {
  const alapDb = felvetel.db ?? -100;
  const alapSzo = felismeres.szavak ?? 0;
  if (alapDb < -55) return { rovid: 'Nem értékelhető', reszletes: 'Már az önálló felvétel is szinte néma volt. Ismételd meg, végig beszélve.' };
  if (alapSzo < 4) return { rovid: 'Nem értékelhető', reszletes: 'Már az önálló felismerés sem működött. Van internet? Ismételd meg, végig beszélve.' };

  const nezd = (/** @type {{db:number|null, szavak:number|null}} */ x) => ({
    hang: (x.db ?? -100) > Math.max(-55, alapDb - 15),
    szo: (x.szavak ?? 0) >= Math.max(3, alapSzo * 0.35),
  });
  const a = nezd(egyutt1);
  const b = nezd(egyutt2);
  const mondat = (/** @type {{hang:boolean, szo:boolean}} */ x) =>
    x.hang && x.szo ? 'mindkettő működött' : x.hang ? 'csak a felvétel működött' : x.szo ? 'csak a felismerés működött' : 'egyik sem működött';
  const reszletes = `ha a felvétel indul előbb: ${mondat(a)}; ha a felismerés indul előbb: ${mondat(b)}.`;
  const jo = [a, b].filter((x) => x.hang && x.szo).length;
  if (jo === 2) return { rovid: 'Egyszerre is működött', reszletes: 'Ezen a készüléken a korlát nem jelentkezett: ' + reszletes };
  if (jo === 1) return { rovid: 'Részben működött', reszletes: 'Csak az egyik sorrendben ment, erre nem lehet építeni: ' + reszletes };
  return { rovid: 'Korlát igazolva', reszletes: 'A terv 2. pontja érvényes: ' + reszletes };
}

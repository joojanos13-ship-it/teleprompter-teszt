// Fekete-e a kamera képe? Letakart vagy letiltott kamera hiba nélkül, sötét képpel „működik”.

/**
 * Fényerő (0–255) és szórás a képpontokból (RGBA).
 * @param {ArrayLike<number>} rgba
 */
export function fenyero(rgba) {
  let s = 0;
  let q = 0;
  const n = rgba.length / 4;
  for (let i = 0; i < rgba.length; i += 4) {
    const l = 0.3 * rgba[i] + 0.59 * rgba[i + 1] + 0.11 * rgba[i + 2];
    s += l;
    q += l * l;
  }
  return { atlag: s / n, szoras: Math.sqrt(Math.max(0, q / n - (s / n) ** 2)) };
}

/** Sötét és egyenletes: egy félhomályos szobában is van ennél több részlet. @param {{atlag:number, szoras:number}} f */
export const fekete = (f) => f.atlag < 40 && f.szoras < 3;

/**
 * Megnézi a kamera képét. A kamera az első pillanatokban még sötét lehet, ezért legfeljebb 3 mp-ig vár.
 * @param {HTMLVideoElement} video
 */
export async function kepEllenorzes(video) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true }));
  let f = { atlag: 0, szoras: 0 };
  for (let k = 0; k < 15; k++) {
    g.drawImage(video, 0, 0, c.width, c.height);
    f = fenyero(g.getImageData(0, 0, c.width, c.height).data);
    if (!fekete(f)) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  return { ...f, fekete: fekete(f) };
}

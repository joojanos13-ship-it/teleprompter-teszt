// Hosszú szöveg részekre bontása bekezdéshatárokon. Minden rész önálló szöveg lesz, saját felvétellel.
// Ha a szövegnek van érvényes próbája, a részek megkapják belőle a saját szakaszukat, így nem kell újra
// felolvasni őket. Tiszta logika, képernyő nélkül.
import { feldolgoz } from '../script/words.js';

/** Ennyi idő marad a rész első szava előtt és az utolsó után a próba hangjából. */
const RAHAGYAS = 0.5;

/**
 * Bekezdések: üres sorral elválasztott részek. Ha nincs üres sor, akkor soronként.
 * @param {string} szoveg @returns {string[]}
 */
export function bekezdesek(szoveg) {
  const t = szoveg.replace(/\r\n?/g, '\n').trim();
  const resz = (/\n[ \t]*\n/.test(t) ? t.split(/\n[ \t]*\n+/) : t.split('\n')).map((r) => r.trim()).filter(Boolean);
  // A csak utasításból álló bekezdés (például egy külön sorban álló [nézz el]) a következőhöz tartozik.
  /** @type {string[]} */ const ki = [];
  let fuggo = '';
  for (const r of resz) {
    if (!feldolgoz(r).szavak.length) fuggo += (fuggo ? '\n' : '') + r;
    else {
      ki.push(fuggo ? fuggo + '\n' + r : r);
      fuggo = '';
    }
  }
  if (fuggo && ki.length) ki[ki.length - 1] += '\n' + fuggo;
  return ki;
}

/**
 * @typedef {Object} Resz
 * @property {string} szoveg
 * @property {number} tol   az első szó sorszáma az eredeti szövegben
 * @property {number} ig    az utolsó utáni szó sorszáma
 * @property {number} hossz becsült hossz másodpercben
 */

/**
 * Bekezdéseket fűz össze kb. cel másodperces részekké. Bekezdést sosem vág ketté.
 * @param {string} szoveg @param {import('./profile.js').Profil} profil az egész szöveg profilja
 * @param {number} cel másodperc
 * @returns {Resz[]} egy elem, ha nincs mit bontani
 */
export function reszekre(szoveg, profil, cel) {
  const bek = bekezdesek(szoveg);
  /** @type {{szoveg:string, tol:number, ig:number}[]} */ const b = [];
  let i = 0;
  for (const s of bek) {
    const n = feldolgoz(s).szavak.length;
    b.push({ szoveg: s, tol: i, ig: i + n });
    i += n;
  }
  const sz = profil.szavak;
  if (i !== sz.length) throw new Error('A bekezdések szavai nem egyeznek a szöveg szavaival.');
  const ido = (/** @type {number} */ tol, /** @type {number} */ ig) => sz[ig - 1].end - sz[tol].start;

  /** @type {Resz[]} */ const ki = [];
  let most = /** @type {typeof b} */ ([]);
  const lezar = () => {
    if (!most.length) return;
    const tol = most[0].tol;
    const ig = most[most.length - 1].ig;
    ki.push({ szoveg: most.map((x) => x.szoveg).join('\n\n'), tol, ig, hossz: ido(tol, ig) });
    most = [];
  };
  for (const x of b) {
    if (most.length) {
      const eddig = ido(most[0].tol, most[most.length - 1].ig);
      const vele = ido(most[0].tol, x.ig);
      // Akkor zár, ha a következő bekezdéssel messzebb kerülne a céltól, mint nélküle.
      if (vele > cel && Math.abs(vele - cel) > Math.abs(eddig - cel)) lezar();
    }
    most.push(x);
  }
  lezar();
  // A túl rövid utolsó rész az előzőhöz kerül.
  if (ki.length > 1 && ki[ki.length - 1].hossz < cel * 0.35) {
    const u = /** @type {Resz} */ (ki.pop());
    const e = ki[ki.length - 1];
    ki[ki.length - 1] = { szoveg: e.szoveg + '\n\n' + u.szoveg, tol: e.tol, ig: u.ig, hossz: ido(e.tol, u.ig) };
  }
  return ki;
}

/**
 * Egy rész saját profilja: a próba szakasza, az elejére tolva.
 * @param {import('./profile.js').Profil} profil @param {number} tol @param {number} ig
 * @returns {{profil: import('./profile.js').Profil, hangTol: number, hangIg: number}} a hangból kivágandó szakasz
 */
export function reszProfil(profil, tol, ig) {
  const sz = profil.szavak;
  const hangTol = Math.max(0, sz[tol].start - RAHAGYAS);
  const hangIg = Math.min(Math.max(profil.hossz, sz[sz.length - 1].end), sz[ig - 1].end + RAHAGYAS);
  return {
    profil: {
      forras: profil.forras,
      hossz: hangIg - hangTol,
      szavak: sz.slice(tol, ig).map((s) => ({ start: s.start - hangTol, end: s.end - hangTol })),
    },
    hangTol,
    hangIg,
  };
}

/** A részek címe: „Cím (2/3)”. @param {string} cim @param {number} k 0-tól @param {number} n */
export const reszCim = (cim, k, n) => `${cim.replace(/\s*\(\d+\/\d+\)$/, '')} (${k + 1}/${n})`;

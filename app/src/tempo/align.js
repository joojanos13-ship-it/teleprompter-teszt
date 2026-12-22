// A szöveg illesztése a próba hangjához.

/**
 * @typedef {import('../script/words.js').Szo} Szo
 * @typedef {import('./vad.js').Szakasz} Szakasz
 * @typedef {import('./profile.js').Profil} Profil
 */

// Mennyire „drága” szünetet tartani az adott írásjelnél (nincs, vessző, mondatvég, bekezdésvég).
const SZUNET_AR = [2.2, 0.35, 0, 0];
// Mennyire „drága” szünet nélkül átmenni az írásjelen.
const ATMENET_AR = [0, 0.05, 0.5, 1];

/** Újrakezdés: a beszélő belebakizik, vár egy kicsit, és visszamegy a mondat (vagy a tagmondat) elejére. */
export const UJRA = {
  ar: 3, // mondat elejére visszamenni ennyibe kerül
  vesszo: 1, // tagmondat elejére ennyivel többe
  felbe: 3, // ennyivel olcsóbb, ha mondat közben hagyta abba, és utána hosszan hallgatott
  hosszuCsend: 0.8,
  minSzunet: 0.45, // ennél rövidebb szünet után nem kezdi újra
  maxSzo: 45, // ennél messzebbre nem megy vissza
};

/**
 * 1. út: beszédszakaszok → tempóprofil, dinamikus programozással.
 * Minden beszédszakaszhoz egymás utáni szavakat rendel úgy, hogy a szótagszám a szakasz hosszához,
 * a szakaszhatár pedig az írásjelekhez igazodjon. Egy szakasz üres is maradhat (köhögés, zaj).
 * Ha a beszélő újrakezd egy mondatot, az utolsó elmondás számít, a félbehagyott kimarad.
 *
 * @param {Szo[]} szavak
 * @param {Szakasz[]} szakaszok
 * @param {number} hossz a hang teljes hossza
 * @returns {Profil}
 */
export function illesztHanghoz(szavak, szakaszok, hossz) {
  const n = szavak.length;
  const K = szakaszok.length;
  if (!n) throw new Error('Üres a szöveg.');
  if (!K) throw new Error('Nem találtam beszédet a hangban.');

  const szotag = new Float64Array(n + 1);
  const atmenet = new Float64Array(n + 1); // az i. szó utáni írásjel átlépésének ára, összegezve
  for (let i = 0; i < n; i++) {
    szotag[i + 1] = szotag[i] + szavak[i].szotag;
    atmenet[i + 1] = atmenet[i] + ATMENET_AR[szavak[i].szunet];
  }
  const ido = szakaszok.map((s) => s.end - s.start);
  const osszIdo = ido.reduce((a, b) => a + b, 0);

  let tempo = osszIdo / szotag[n]; // mp / szótag
  /** Szakaszonként az első és az utolsó utáni szó. @type {[number, number][]} */ let hatarok = [];
  for (let kor = 0; kor < 4; kor++) {
    const uj = dp(tempo);
    const kesz = hatarok.length && uj.every((h, k) => h[0] === hatarok[k][0] && h[1] === hatarok[k][1]);
    hatarok = uj;
    if (kesz) break;
    let i = 0;
    let sz = 0;
    for (let k = 0; k < K; k++) {
      const [a, b] = hatarok[k];
      if (b > a) {
        i += ido[k];
        sz += szotag[b] - szotag[a];
      }
    }
    if (sz) tempo = i / sz;
  }

  /** @type {{start:number,end:number}[]} */ const idok = [];
  let uresek = 0;
  /** @type {{i:number, t:number}[]} */ const ujrakezdesek = [];
  for (let k = 0; k < K; k++) {
    const [a, b] = hatarok[k];
    if (a === b) {
      uresek++;
      continue;
    }
    if (a < idok.length) {
      ujrakezdesek.push({ i: a, t: szakaszok[k].start });
      idok.length = a; // a félbehagyott elmondás kimarad
    }
    const egyseg = ido[k] / (szotag[b] - szotag[a]);
    for (let i = a; i < b; i++) {
      idok.push({
        start: szakaszok[k].start + (szotag[i] - szotag[a]) * egyseg,
        end: szakaszok[k].start + (szotag[i + 1] - szotag[a]) * egyseg,
      });
    }
  }
  return {
    forras: 'hang',
    hossz,
    szavak: idok,
    meres: { szakaszok: K, kihagyottZaj: uresek, szotagMp: 1 / tempo, ujrakezdesek },
  };

  /** @param {number} r mp / szótag @returns {[number, number][]} */
  function dp(r) {
    let elozo = new Float64Array(n + 1).fill(Infinity);
    elozo[0] = 0;
    /** @type {Int32Array[]} */ const honnan = [];
    /** @type {Int32Array[]} */ const visszalepes = []; // a k. szakasz előtt a c. szóra honnan lépett vissza (-1: nem)
    for (let k = 0; k < K; k++) {
      const vl = new Int32Array(n + 1).fill(-1);
      const csend = k ? szakaszok[k].start - szakaszok[k - 1].end : 0;
      if (csend >= UJRA.minSzunet) {
        const felbe = csend >= UJRA.hosszuCsend ? UJRA.felbe : 0;
        const alap = elozo;
        elozo = alap.slice();
        for (let c = 0; c < n; c++) {
          const jel = c ? szavak[c - 1].szunet : 3;
          if (!jel) continue;
          const ar = UJRA.ar + (jel === 1 ? UJRA.vesszo : 0);
          for (let a = c + 1; a <= Math.min(n, c + UJRA.maxSzo); a++) {
            const uj = alap[a] + ar - (szavak[a - 1].szunet ? 0 : felbe);
            if (uj < elozo[c]) {
              elozo[c] = uj;
              vl[c] = a;
            }
          }
        }
      }
      visszalepes.push(vl);
      const most = new Float64Array(n + 1).fill(Infinity);
      const h = new Int32Array(n + 1).fill(-1);
      const d = ido[k];
      const szoras = 0.12 + 0.13 * d; // a rövid szakaszokat is mérjük, a hosszúaknál arányosan engedékenyebb
      const uresAr = 1.5 + 4 * d;
      const maxSzotag = (d + 0.4) / r * 2.2;
      for (let a = 0; a <= n; a++) {
        if (elozo[a] === Infinity) continue;
        if (elozo[a] + uresAr < most[a]) {
          most[a] = elozo[a] + uresAr;
          h[a] = a;
        }
        for (let b = a + 1; b <= n; b++) {
          const sz = szotag[b] - szotag[a];
          if (sz > maxSzotag && b > a + 1) break;
          const z = (d - sz * r) / szoras;
          let ar = elozo[a] + Math.min(z * z, 6 + Math.abs(z) * 3) + (atmenet[b - 1] - atmenet[a]);
          if (b < n) ar += SZUNET_AR[szavak[b - 1].szunet];
          if (ar < most[b]) {
            most[b] = ar;
            h[b] = a;
          }
        }
      }
      elozo = most;
      honnan.push(h);
    }
    if (elozo[n] === Infinity) return aranyosan();
    /** @type {[number, number][]} */ const ki = new Array(K);
    let b = n;
    for (let k = K - 1; k >= 0; k--) {
      const a = honnan[k][b];
      ki[k] = [a, b];
      b = visszalepes[k][a] >= 0 ? visszalepes[k][a] : a;
    }
    return ki;
  }

  /** Végső tartalék: tisztán időarányos kiosztás. */
  function aranyosan() {
    /** @type {[number, number][]} */ const ki = [];
    let t = 0;
    let i = 0;
    for (let k = 0; k < K; k++) {
      t += ido[k];
      const a = i;
      while (i < n && szotag[i + 1] <= (t / osszIdo) * szotag[n] + 0.5) i++;
      ki.push([a, k === K - 1 ? n : i]);
    }
    return ki;
  }
}

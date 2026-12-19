// A szöveg illesztése a hanghoz (1. út) és a felismerő találataihoz (2. út).

/**
 * @typedef {import('../script/words.js').Szo} Szo
 * @typedef {import('./vad.js').Szakasz} Szakasz
 * @typedef {import('./profile.js').Profil} Profil
 */

// Mennyire „drága” szünetet tartani az adott írásjelnél (nincs, vessző, mondatvég, bekezdésvég).
const SZUNET_AR = [2.2, 0.35, 0, 0];
// Mennyire „drága” szünet nélkül átmenni az írásjelen.
const ATMENET_AR = [0, 0.05, 0.5, 1];

/**
 * 1. út: beszédszakaszok → tempóprofil, dinamikus programozással.
 * Minden beszédszakaszhoz egymás utáni szavakat rendel úgy, hogy a szótagszám a szakasz hosszához,
 * a szakaszhatár pedig az írásjelekhez igazodjon. Egy szakasz üres is maradhat (köhögés, zaj).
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
  let hatarok = /** @type {number[]} */ ([]);
  for (let kor = 0; kor < 4; kor++) {
    const uj = dp(tempo);
    const kesz = hatarok.length && uj.every((h, k) => h === hatarok[k]);
    hatarok = uj;
    if (kesz) break;
    let i = 0;
    let sz = 0;
    for (let k = 0; k < K; k++) {
      if (hatarok[k + 1] > hatarok[k]) {
        i += ido[k];
        sz += szotag[hatarok[k + 1]] - szotag[hatarok[k]];
      }
    }
    if (sz) tempo = i / sz;
  }

  /** @type {{start:number,end:number}[]} */ const idok = [];
  let uresek = 0;
  for (let k = 0; k < K; k++) {
    const a = hatarok[k];
    const b = hatarok[k + 1];
    if (a === b) {
      uresek++;
      continue;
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
    meres: { szakaszok: K, kihagyottZaj: uresek, szotagMp: 1 / tempo },
  };

  /** @param {number} r mp / szótag @returns {number[]} */
  function dp(r) {
    let elozo = new Float64Array(n + 1).fill(Infinity);
    elozo[0] = 0;
    /** @type {Int32Array[]} */ const honnan = [];
    for (let k = 0; k < K; k++) {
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
    const ki = new Array(K + 1).fill(0);
    ki[K] = n;
    for (let k = K - 1; k >= 0; k--) ki[k] = honnan[k][ki[k + 1]];
    return ki;
  }

  /** Végső tartalék: tisztán időarányos kiosztás. */
  function aranyosan() {
    const ki = [0];
    let t = 0;
    let i = 0;
    for (let k = 0; k < K; k++) {
      t += ido[k];
      while (i < n && szotag[i + 1] <= (t / osszIdo) * szotag[n] + 0.5) i++;
      ki.push(k === K - 1 ? n : i);
    }
    return ki;
  }
}

/**
 * 2. út: a felismerő találataiból (idő, az utoljára kimondott szó sorszáma) készít profilt.
 * A találatok között szótagszám szerint oszt. Visszaugrást nem vesz figyelembe.
 *
 * @param {Szo[]} szavak
 * @param {{t:number, i:number}[]} talalatok  az i. szó kimondása a t időpontban ért véget
 * @param {{kesleltetes?:number, hossz?:number}} [b]
 * @returns {Profil}
 */
export function illesztTalalatokhoz(szavak, talalatok, b = {}) {
  const { kesleltetes = 0.6 } = b;
  const n = szavak.length;
  /** @type {{t:number, i:number}[]} */ const jo = [];
  for (const x of talalatok) {
    const t = Math.max(0, x.t - kesleltetes);
    const u = jo[jo.length - 1];
    if (u && x.i <= u.i) continue;
    // Ugyanabban a pillanatban érkező találatból a legtávolabbi számít.
    if (u && t - u.t < 0.05) u.i = x.i;
    else jo.push({ t, i: x.i });
  }
  if (jo.length < 2) throw new Error('Túl kevés felismert szó, ebből nem készülhet tempóprofil.');

  const szotag = [0];
  for (const s of szavak) szotag.push(szotag[szotag.length - 1] + s.szotag);
  const e = jo[0];
  const u = jo[jo.length - 1];
  const tempo = Math.min(0.5, Math.max(0.1, (u.t - e.t) / Math.max(1, szotag[u.i + 1] - szotag[e.i + 1])));

  // Horgonyok a szótagtengelyen: (szótag, idő). Az eleje és a vége becsült.
  const h = [{ s: 0, t: Math.max(0, e.t - szotag[e.i + 1] * tempo) }];
  for (const x of jo) h.push({ s: szotag[x.i + 1], t: Math.max(x.t, h[h.length - 1].t + 0.01) });
  if (u.i < n - 1) h.push({ s: szotag[n], t: h[h.length - 1].t + (szotag[n] - szotag[u.i + 1]) * tempo });

  /** @type {{start:number,end:number}[]} */ const idok = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    while (k < h.length - 2 && h[k + 1].s <= szotag[i]) k++;
    const ab = h[k];
    const bb = h[k + 1];
    const kozSzotag = bb.s - ab.s;
    // Ha a két horgony között jóval több idő telt el, mint amennyi a szavakhoz kell, a többlet szünet:
    // az első szó előtt volt, vagyis a szavak a köz végére kerülnek.
    const beszed = Math.min(bb.t - ab.t, kozSzotag * tempo * 1.5);
    const kezd = bb.t - beszed;
    const at = (/** @type {number} */ s) => kezd + ((Math.min(s, bb.s) - ab.s) / kozSzotag) * beszed;
    idok.push({ start: at(szotag[i]), end: at(szotag[i + 1]) });
  }
  for (let i = 1; i < n; i++) {
    idok[i].start = Math.max(idok[i].start, idok[i - 1].end);
    idok[i].end = Math.max(idok[i].end, idok[i].start + 0.01);
  }
  return {
    forras: 'felismero',
    hossz: Math.max(b.hossz || 0, idok[n - 1].end),
    szavak: idok,
    meres: { talalatok: jo.length, elsoSzo: e.i, utolsoSzo: u.i, szotagMp: 1 / tempo },
  };
}

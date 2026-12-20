// Felirat a felvételhez. Felvétel közben a szünetfigyelés úgyis méri a hangerőt: ebből utólag, a próbánál
// használt illesztéssel kijön, mikor hangzott el a szöveg egyes szavai. Beszédfelismerő nem kell hozzá,
// ezért csak az hangozhat el a feliratban, ami a szövegben áll. Tiszta logika, képernyő nélkül.
import { beszedSzakaszok } from './vad.js';
import { illesztHanghoz } from './align.js';

/** Mobilon, álló videón olvasható méret. */
export const FELIRAT = {
  sorHossz: 32, // betű egy sorban
  sorok: 2,
  maxMp: 5.5, // egy felirat legfeljebb ennyi ideig látszik
  minMp: 1, // és legalább ennyi ideig, ha van hely
  utana: 0.4, // az utolsó szó után még ennyit látszik
  szunet: 0.7, // ekkora csendnél mindenképp új felirat kezdődik
};

/**
 * @typedef {{start:number, end:number, szoveg:string}} Blokk
 * @typedef {{gorbe:number[], lepes:number, szoveg:string, meddig:number, mpSzotag?:number}} FeliratAdat
 *   gorbe: hangerő dB-ben, lépésenként; meddig: hány szóig jutott el a prompter;
 *   mpSzotag: a próba (vagy az átlag) tempója, másodperc szótagonként, a beszéd tiszta idejére számolva
 */

/**
 * A szavak ideje a felvételben.
 * @param {import('../script/words.js').Szo[]} szavak a felvételkor érvényes szöveg szavai
 * @param {FeliratAdat} adat @param {number} hossz a videó hossza
 * @returns {{start:number, end:number}[]} csak az elhangzott szavaké (a felvétel félbe is maradhatott)
 */
export function szoIdok(szavak, adat, hossz) {
  const szakaszok = beszedSzakaszok(adat.gorbe, { lepes: adat.lepes });
  if (!szakaszok.length) throw new Error('A felvétel hangjában nem találtam beszédet, ezért nem tudok feliratot készíteni.');
  // Meddig jutott a beszélő? A prompter helyzete mellett a beszéd hosszából is becsül, mert a prompter
  // le is maradhatott. A végén az egész szöveg számít, félbehagyott felvételnél két szó ráhagyással.
  let becsles = 0;
  if (adat.mpSzotag) {
    const szotag = szakaszok.reduce((o, s) => o + s.end - s.start, 0) / adat.mpSzotag;
    for (let o = 0; becsles < szavak.length && o + szavak[becsles].szotag / 2 <= szotag; becsles++) o += szavak[becsles].szotag;
  }
  const meddig = Math.max(adat.meddig, becsles);
  const n = meddig >= szavak.length - 5 ? szavak.length : Math.max(1, Math.min(szavak.length, Math.ceil(meddig) + 2));
  return illesztHanghoz(szavak.slice(0, n), szakaszok, hossz).szavak.map((s) => ({ start: s.start, end: s.end }));
}

/**
 * A profil tempója: másodperc szótagonként, a szavak tiszta idejére (szünetek nélkül).
 * @param {import('./profile.js').Profil} profil @param {import('../script/words.js').Szo[]} szavak
 */
export function profilTempo(profil, szavak) {
  let ido = 0;
  let szotag = 0;
  profil.szavak.forEach((s, i) => {
    ido += s.end - s.start;
    szotag += szavak[i]?.szotag ?? 0;
  });
  return szotag && ido > 0 ? ido / szotag : 0;
}

/**
 * Szavak → feliratblokkok. Lehetőleg írásjelnél vág, és sosem visz át egy blokkba hosszú csendet.
 * @param {import('../script/words.js').Szo[]} szavak @param {{start:number, end:number}[]} idok
 * @param {Partial<typeof FELIRAT>} [b]
 * @returns {Blokk[]}
 */
export function blokkok(szavak, idok, b = {}) {
  const f = { ...FELIRAT, ...b };
  const maxBetu = f.sorHossz * f.sorok;
  /** @type {{szavak:number[]}[]} */ const csoportok = [];
  let most = /** @type {number[]} */ ([]);
  const hossz = (/** @type {number[]} */ cs) => cs.reduce((o, i) => o + szavak[i].nyers.length + 1, -1);
  for (let i = 0; i < idok.length; i++) {
    if (most.length) {
      const elso = idok[most[0]];
      const kesz = idok[i - 1];
      const tul = hossz([...most, i]) > maxBetu || idok[i].end - elso.start > f.maxMp;
      const csend = idok[i].start - kesz.end >= f.szunet;
      if (tul || csend) {
        // Túl hosszú lett: az utolsó írásjelnél vág, ha az nem túl korán van.
        let vag = most.length;
        if (tul && !csend) {
          for (let k = most.length - 1; k > 0; k--) {
            if (szavak[most[k - 1]].szunet >= 1 && hossz(most.slice(0, k)) >= maxBetu * 0.4) {
              vag = k;
              break;
            }
          }
        }
        csoportok.push({ szavak: most.slice(0, vag) });
        most = most.slice(vag);
      }
    }
    most.push(i);
    // Mondatvégen mindig vége, ha már elég hosszú.
    if (szavak[i].szunet >= 2 && hossz(most) >= maxBetu * 0.35) {
      csoportok.push({ szavak: most });
      most = [];
    }
  }
  if (most.length) csoportok.push({ szavak: most });

  /** @type {Blokk[]} */ const ki = [];
  for (let k = 0; k < csoportok.length; k++) {
    const cs = csoportok[k].szavak;
    const start = idok[cs[0]].start;
    const kov = k + 1 < csoportok.length ? idok[csoportok[k + 1].szavak[0]].start : Infinity;
    let end = idok[cs[cs.length - 1]].end + f.utana;
    end = Math.max(end, start + f.minMp);
    end = Math.min(end, kov - 0.05);
    ki.push({ start, end: Math.max(end, start + 0.3), szoveg: sorokra(cs.map((i) => szavak[i].nyers), f.sorHossz) });
  }
  return ki;
}

/** Két sorra tördel, a lehető legegyenletesebben. @param {string[]} szavak @param {number} sorHossz */
export function sorokra(szavak, sorHossz) {
  const egy = szavak.join(' ');
  if (egy.length <= sorHossz || szavak.length < 2) return egy;
  let legjobb = 1;
  let legjobbAr = Infinity;
  for (let k = 1; k < szavak.length; k++) {
    const a = szavak.slice(0, k).join(' ').length;
    const b = szavak.slice(k).join(' ').length;
    const ar = Math.max(a, b) + (a > sorHossz || b > sorHossz ? 100 : 0);
    if (ar < legjobbAr) {
      legjobbAr = ar;
      legjobb = k;
    }
  }
  return szavak.slice(0, legjobb).join(' ') + '\n' + szavak.slice(legjobb).join(' ');
}

/** @param {number} mp @param {string} tized vessző (SRT) vagy pont (VTT) */
function ido(mp, tized) {
  const ms = Math.max(0, Math.round(mp * 1000));
  const k = (/** @type {number} */ x, n = 2) => String(x).padStart(n, '0');
  return `${k(Math.floor(ms / 3600000))}:${k(Math.floor(ms / 60000) % 60)}:${k(Math.floor(ms / 1000) % 60)}${tized}${k(ms % 1000, 3)}`;
}

/** SubRip (.srt): ezt fogadja a Facebook és a YouTube. @param {Blokk[]} b */
export const srt = (b) => b.map((x, k) => `${k + 1}\r\n${ido(x.start, ',')} --> ${ido(x.end, ',')}\r\n${x.szoveg.replace(/\n/g, '\r\n')}\r\n`).join('\r\n');

/** WebVTT: ezzel mutatja a böngésző a feliratot a lejátszóban. @param {Blokk[]} b */
export const vtt = (b) => 'WEBVTT\n\n' + b.map((x) => `${ido(x.start, '.')} --> ${ido(x.end, '.')}\n${x.szoveg}\n`).join('\n');

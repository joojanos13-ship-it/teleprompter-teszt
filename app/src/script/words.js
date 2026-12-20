// A szöveg feldolgozása: szavak, szótagok, írásjelek, számok, rövidítések.
import { szamSzoveg, sorszamSzoveg, tizedesSzavak } from './numbers.js';

/**
 * @typedef {Object} Szo
 * @property {number} i          sorszám a szövegben
 * @property {string} nyers      ahogy a szövegben áll
 * @property {string[]} kimondott kisbetűs, írásjel nélküli, kimondott alak (egy vagy több szó)
 * @property {number} szotag     szótagszám
 * @property {0|1|2|3} szunet    várható szünet utána: 0 nincs, 1 vessző, 2 mondatvég, 3 bekezdésvég
 *
 * @typedef {{tipus:'szo', i:number}|{tipus:'jelzes', szoveg:string}|{tipus:'sor'}} Elem
 * @typedef {{szavak: Szo[], elemek: Elem[]}} Szoveg
 */

const HONAPOK = new Set([
  'január', 'február', 'március', 'április', 'május', 'június',
  'július', 'augusztus', 'szeptember', 'október', 'november', 'december',
]);

// Ponttal írt rövidítések: itt a pont nem mondatvég.
const ROVIDITES = {
  kb: 'körülbelül', pl: 'például', stb: 'satöbbi', dr: 'doktor', ill: 'illetve', ún: 'úgynevezett',
  vö: 'vesd össze', old: 'oldal', tel: 'telefon', max: 'maximum', min: 'minimum', ford: 'fordította',
};

// Pont nélkül is rövidítés.
const MERTEK = {
  ft: 'forint', km: 'kilométer', kg: 'kiló', cm: 'centi', mm: 'milliméter', db: 'darab', mp: 'másodperc',
  gb: 'gigabájt', mb: 'megabájt', kft: 'káefté', bt: 'bété', zrt: 'zéerté', '%': 'százalék', '€': 'euró', $: 'dollár',
};

// Idegen szavak: csak a szótagszám számít, az írott alak marad az egyeztetéshez.
const IDEGEN = {
  facebook: 2, instagram: 3, youtube: 2, google: 2, chrome: 1, tiktok: 2, online: 2, offline: 2, email: 2,
  live: 1, laptop: 2, tablet: 2, like: 1, smoothie: 2, iphone: 2, messenger: 3, business: 2,
};

const BETUNEV = { w: 3, y: 3, q: 1, x: 1 };
const MAGANHANGZO = /[aáeéiíoóöőuúüű]/g;

/** @param {string} s */
export function kisbetus(s) {
  return s.toLocaleLowerCase('hu').normalize('NFC').replace(/[^\p{L}\p{N}]/gu, '');
}

/** Szótagszám: a magánhangzók száma. @param {string} szo */
export function szotagszam(szo) {
  const s = kisbetus(szo);
  if (!s) return 0;
  for (const kulcs in IDEGEN) {
    if (s.startsWith(kulcs)) return IDEGEN[kulcs] + (s.slice(kulcs.length).match(MAGANHANGZO) || []).length;
  }
  const db = (s.match(MAGANHANGZO) || []).length + (s.match(/[bcdfhjkmprsvz]y/g) || []).length;
  if (db) return db;
  // Magánhangzó nélkül: betűzve mondjuk (LR → el-er), kivéve az „s” kötőszót.
  if (s === 's') return 0;
  return s.split('').reduce((ossz, c) => ossz + (BETUNEV[c] || 1), 0);
}

/**
 * Egy írásjelektől megtisztított szövegdarab kimondott alakja.
 * @param {string} mag
 * @param {{sorszam?:boolean, datumnap?:boolean, pont?:boolean}} [k]
 * @returns {string[]}
 */
export function kimondott(mag, k = {}) {
  const kis = mag.toLocaleLowerCase('hu');
  if (k.pont && Object.hasOwn(ROVIDITES, kis)) return ROVIDITES[kis].split(' ');
  if (Object.hasOwn(MERTEK, kis)) return [MERTEK[kis]];

  // 15:30
  let m = kis.match(/^(\d{1,2}):(\d{2})(?:-?(\p{L}+))?$/u);
  if (m) {
    const ki = [szamSzoveg(+m[1]), 'óra'];
    if (+m[2]) ki.push(szamSzoveg(+m[2]));
    if (m[3]) ki[ki.length - 1] += m[3];
    return ki;
  }
  // 3-4, 24/7
  m = kis.match(/^(\d+)[-–/](\d.*)$/);
  if (m) return [...kimondott(m[1]), ...kimondott(m[2])];

  // 2026, 10 000, 3,5, 70%, 2026-ban, 30mp, 1080p
  m = kis.match(/^(\d[\d \u00a0]*)(?:,(\d+))?([%€$]?)(-?)(\p{L}*)$/u);
  if (m) {
    const n = Number(m[1].replace(/\D/g, ''));
    const rag = m[5];
    if (k.datumnap && m[4] && rag) {
      const nap = n === 1 ? 'else' + (rag.startsWith('j') ? '' : 'j') : sorszamSzoveg(n);
      return [nap + rag];
    }
    if (k.sorszam) return [sorszamSzoveg(n)];
    const ki = m[2] ? tizedesSzavak(m[1].replace(/\D/g, ''), m[2]) : [szamSzoveg(n)];
    if (m[3]) ki.push(MERTEK[m[3]]);
    if (rag) {
      if (!m[4] && Object.hasOwn(MERTEK, rag)) ki.push(MERTEK[rag]);
      else if (!m[4] && rag.length === 1) ki.push(rag + 'é');
      else ki[ki.length - 1] += rag;
    }
    return ki;
  }
  const s = kisbetus(mag);
  return s ? [s] : [];
}

/**
 * Teljes szöveg feldolgozása. A [szögletes zárójeles] rész utasítás: látszik, de nem kimondandó.
 * @param {string} szoveg
 * @returns {Szoveg}
 */
export function feldolgoz(szoveg) {
  /** @type {Szo[]} */ const szavak = [];
  /** @type {Elem[]} */ const elemek = [];
  const sorok = szoveg.normalize('NFC').split(/\r?\n/);

  for (const sor of sorok) {
    const elotte = szavak.length;
    for (const resz of sor.split(/(\[[^\]]*\])/)) {
      if (/^\[.*\]$/.test(resz)) {
        elemek.push({ tipus: 'jelzes', szoveg: resz.slice(1, -1) });
        if (szavak.length) szavak[szavak.length - 1].szunet = 3;
        continue;
      }
      // A szóközzel tagolt ezres számok egy darabban maradnak: „10 000”.
      const darabok = resz.match(/\d{1,3}(?:[ \u00a0]\d{3})+(?!\d)\S*|\S+/g) || [];
      darabok.forEach((nyers, d) => {
        const [, eleje, mag, vege] = nyers.match(/^([^\p{L}\p{N}%€$]*)(.*?)([^\p{L}\p{N}%€$]*)$/u);
        const elozo = szavak[szavak.length - 1];
        if (!mag) {
          // Önálló gondolatjel: az előző szóhoz tartozik.
          if (elozo && szavak.length > elotte) {
            elozo.nyers += ' ' + nyers;
            if (!elozo.szunet) elozo.szunet = 1;
          }
          return;
        }
        const kov = darabok[d + 1] || '';
        const pont = vege.startsWith('.') && !vege.startsWith('..');
        const kovKisVagySzam = /^[^\p{L}\p{N}]*[\p{Ll}\p{N}]/u.test(kov);
        const honapJon = HONAPOK.has(kisbetus(kov)) || [...HONAPOK].some((h) => kisbetus(kov).startsWith(h));
        const szam = /^\d+$/.test(mag);
        const evszam = szam && mag.length === 4 && pont && kovKisVagySzam;
        const sorszam = szam && pont && kovKisVagySzam && !evszam;
        const rovid = pont && Object.hasOwn(ROVIDITES, mag.toLocaleLowerCase('hu'));
        const datumnap = !!elozo && [...HONAPOK].some((h) => kisbetus(elozo.nyers) === h);
        const szavai = kimondott(mag, { sorszam, datumnap, pont });

        /** @type {0|1|2|3} */ let szunet = 0;
        if (/[.!?…]/.test(vege)) szunet = 2;
        else if (/[,;:–—]/.test(vege)) szunet = 1;
        if (pont && (evszam || sorszam || honapJon)) szunet = 0;
        if (rovid && kov && (kovKisVagySzam || mag.toLowerCase() !== 'stb')) szunet = /,/.test(vege) ? 1 : 0;

        szavak.push({
          i: szavak.length,
          nyers: eleje + mag + vege,
          kimondott: szavai,
          szotag: Math.max(1, szavai.reduce((o, s) => o + szotagszam(s), 0)),
          szunet,
        });
        elemek.push({ tipus: 'szo', i: szavak.length - 1 });
      });
    }
    if (szavak.length > elotte) szavak[szavak.length - 1].szunet = 3;
    elemek.push({ tipus: 'sor' });
  }
  return { szavak, elemek };
}

/** A felismerő szövegéből kimondott szavak listája. @param {string} szoveg */
export function kimondottLista(szoveg) {
  return feldolgoz(szoveg.replace(/[[\]]/g, ' ')).szavak.flatMap((s) => s.kimondott);
}

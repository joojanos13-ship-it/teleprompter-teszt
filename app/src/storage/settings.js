// Beállítások a készüléken. Álló és fekvő felvételhez külön szövegsáv tartozik.

const KULCS = 'teleprompter-beallitas-v1';

/**
 * @typedef {Object} Sav
 * @property {number} betu       képpont
 * @property {number} szelesseg  a sáv szélessége a betűmérethez képest
 * @property {number} vonal      az olvasási vonal helye a sávban, 0–1
 * @property {number} hatter     a sáv hátterének sötétsége, 0–1
 *
 * @typedef {Object} PrompterBeallitas  a két képernyős módé
 * @property {'elo'|'tempo'} kovetes
 * @property {number} betu       képpont
 * @property {number} szelesseg  a szöveg szélessége a képernyő százalékában
 * @property {number} vonal      az olvasási vonal helye, 0–1
 * @property {boolean} tukor     tükrözött szöveg prompterüveghez
 *
 * @typedef {Object} Beallitas
 * @property {'allo'|'fekvo'} allas
 * @property {Sav} allo
 * @property {Sav} fekvo
 * @property {boolean} szunet    megáll-e a szöveg, ha elhallgat
 * @property {boolean} vegen     magától leáll-e a szöveg végén
 * @property {boolean} javitas   zajszűrés és hangerő-kiegyenlítés
 * @property {number} varakozas  ennyi másodperc van hátralépni az indítás után
 * @property {PrompterBeallitas} prompter
 * @property {number} [szotagMp] a legutóbbi próba tempója
 */

/** A nézéspróbán bevált értékek. @type {Beallitas} */
export const ALAP = {
  allas: 'allo',
  allo: { betu: 30, szelesseg: 8.4, vonal: 0.14, hatter: 0.6 },
  fekvo: { betu: 30, szelesseg: 8.4, vonal: 0.5, hatter: 0.6 },
  szunet: true,
  vegen: true,
  javitas: true,
  varakozas: 0,
  prompter: { kovetes: 'elo', betu: 64, szelesseg: 70, vonal: 0.3, tukor: false },
};

/** @returns {Beallitas} */
export function beallitas() {
  /** @type {any} */ let m = {};
  try {
    m = JSON.parse(localStorage.getItem(KULCS) || '{}');
  } catch {
    // sérült adat: marad az alap
  }
  return { ...ALAP, ...m, allo: { ...ALAP.allo, ...m.allo }, fekvo: { ...ALAP.fekvo, ...m.fekvo }, prompter: { ...ALAP.prompter, ...m.prompter } };
}

/** @param {Partial<Beallitas>} valtozas */
export function beallit(valtozas) {
  localStorage.setItem(KULCS, JSON.stringify({ ...beallitas(), ...valtozas }));
}

/** Próba nélküli szöveghez: a legutóbbi próba tempója, annak híján a tesztoldal T3 mérése, végül az átlag. */
export function szotagMp() {
  let mert = beallitas().szotagMp;
  if (!mert) {
    try {
      mert = JSON.parse(localStorage.getItem('teleprompter-teszt-v1') || '{}').t3?.profil?.meres?.szotagMp;
    } catch {
      // nincs tesztoldali mérés
    }
  }
  return mert ? Math.min(7, Math.max(3.5, mert)) : 5.2;
}

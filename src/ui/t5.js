// T5: szünetfigyelés videófelvétel közben.
import { feldolgoz } from '../script/words.js';
import { SZUNETES } from '../script/samples.js';
import { atlagProfil } from '../tempo/profile.js';
import { beszedSzakaszok } from '../tempo/vad.js';
import { szunetErtekeles } from '../tempo/pause.js';
import { eredmenyek, ujMeres } from '../storage/store.js';
import { kartya } from './card.js';
import { videoFelvetel } from './video-record.js';

/** A görgetés tempója a T3 mérése szerint, ha van ilyen. */
export function mertTempo() {
  const mert = eredmenyek().t3?.profil?.meres?.szotagMp;
  return { mert, tempo: mert ? Math.min(7, Math.max(3.5, mert)) : 5.2 };
}

/** @param {() => boolean} javitas */
export function t5(javitas) {
  const k = kartya({
    id: 't5',
    cim: 'T5 · Szünetfigyelés felvétel közben',
    mire: 'Megáll-e a szöveg, ha elhallgatsz, és megy-e tovább, ha beszélsz? Közben videófelvétel fut, de ezt a videót nem őrizzük meg.',
    lepesek: [
      'Indítás után maradj 2 másodpercig csendben, ekkor méri a háttérzajt.',
      'Olvasd a szöveget. Ahol azt látod, hogy HALLGASS, ott tényleg hallgass el.',
      'Figyeld a bal felső jelzést: BESZÉD vagy SZÜNET.',
      'A végén nyomd meg a leállítást, és válaszolj.',
    ],
    kerdesek: [
      { kulcs: 'megall', kerdes: 'Elhallgatás után 1 másodpercen belül megállt a szöveg?' },
      { kulcs: 'nemteves', kerdes: 'Igaz, hogy beszéd közben egyszer sem állt le?' },
    ],
  });
  k.vezerles(
    k.gomb('● Indítás', async () => {
      const szoveg = feldolgoz(SZUNETES);
      const { mert, tempo } = mertTempo();
      const e = await videoFelvetel({
        allas: 'allo',
        javitas: javitas(),
        szoveg,
        profil: atlagProfil(szoveg.szavak, tempo),
        szunet: true,
        max: 180,
      });
      const r = szunetErtekeles(beszedSzakaszok(e.gorbe, { lepes: e.lepes }), e.naplo, e.gorbe.length * e.lepes);
      ujMeres('t5', [
        ['Valódi szünetek (1 mp felett)', `${r.szunetek}, ebből észrevett ${r.eszrevett}, elmaradt ${r.elmaradt}`],
        ['Megállás késése', r.atlagKeses === null ? 'nem mérhető' : `átlag ${r.atlagKeses.toFixed(2)} mp, legnagyobb ${/** @type {number} */ (r.maxKeses).toFixed(2)} mp`],
        ['Téves megállás beszéd közben', String(r.teves)],
        ['Háttérzaj és küszöb', `${e.figyelo.zaj?.toFixed(0)} dB, ${e.figyelo.kuszob.toFixed(0)} dB`],
        ['Görgetés tempója', `${tempo.toFixed(2)} szótag/mp (${mert ? 'a T3-ból' : 'átlagos'})`],
        ['Felvétel', `${e.felvetel.hossz.toFixed(0)} mp, ${e.felvetel.nev}, hangjavítás: ${javitas() ? 'be' : 'ki'}`],
        ['Befejezés', e.vege],
      ]);
    }),
  );
  return k.elem;
}

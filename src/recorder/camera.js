// Kamera megnyitása és felvétel.
import { tamogatottVideo, hangFormatum } from './formats.js';

/** A visszhangszűrő mindig ki van kapcsolva: telefonos hangminőségre válthatna. @param {boolean} javitas */
export function hangKeres(javitas) {
  return { echoCancellation: false, noiseSuppression: javitas, autoGainControl: javitas, channelCount: { ideal: 1 } };
}

/** @param {MediaStream|null|undefined} s */
export function lezar(s) {
  s?.getTracks().forEach((t) => t.stop());
}

/**
 * Szelfikamera megnyitása. Androidon nem egyértelmű, hogy álló képhez fekvő vagy álló méretet kell-e kérni,
 * ezért a ténylegesen kapott képet nézzük, és ha kell, fordított kéréssel is megpróbáljuk.
 * @param {HTMLVideoElement} video
 * @param {'allo'|'fekvo'} allas
 * @param {boolean} javitas
 */
export async function kamera(video, allas, javitas) {
  const keresek = [
    [1920, 1080],
    [1080, 1920],
  ];
  /** @type {string[]} */ const kiserletek = [];
  /** @type {{stream:MediaStream, w:number, h:number, jo:boolean, keres:number[]}|null} */ let eredmeny = null;

  const nyit = async (/** @type {number[]} */ [w, h]) => {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: 30 } },
      audio: hangKeres(javitas),
    });
    video.srcObject = stream;
    await video.play();
    for (let k = 0; k < 40 && !video.videoWidth; k++) await new Promise((r) => setTimeout(r, 50));
    const kw = video.videoWidth;
    const kh = video.videoHeight;
    kiserletek.push(`kért ${w}×${h} → kapott ${kw}×${kh}`);
    return { stream, w: kw, h: kh, jo: allas === 'allo' ? kh > kw : kw > kh, keres: [w, h] };
  };

  eredmeny = await nyit(keresek[0]);
  if (!eredmeny.jo || Math.min(eredmeny.w, eredmeny.h) < 1080) {
    const elso = eredmeny;
    lezar(elso.stream);
    try {
      eredmeny = await nyit(keresek[1]);
      const jobb = eredmeny.jo !== elso.jo ? eredmeny.jo : eredmeny.w * eredmeny.h > elso.w * elso.h;
      if (!jobb) {
        lezar(eredmeny.stream);
        eredmeny = await nyit(keresek[0]);
      }
    } catch {
      eredmeny = await nyit(keresek[0]);
    }
  }
  const s = eredmeny.stream.getVideoTracks()[0].getSettings();
  return { ...eredmeny, kiserletek, beallitas: s };
}

/** Felvevő videóhoz és hanghoz. Másodpercenként ad darabot, mert az éles app is így ment majd. */
export class Felvevo {
  /** @param {MediaStream} stream @param {boolean} video */
  constructor(stream, video) {
    this.stream = stream;
    this.video = video;
    /** @type {Blob[]} */ this.darabok = [];
    /** @type {string[]} */ this.hibak = [];
    this.nev = '';
  }

  indul() {
    const f = /** @type {[string, string][]} */ (
      this.video ? tamogatottVideo() : [['hang', hangFormatum() || '']]
    );
    for (const [nev, tipus] of f) {
      try {
        const r = new MediaRecorder(this.stream, {
          ...(tipus ? { mimeType: tipus } : {}),
          ...(this.video ? { videoBitsPerSecond: 10_000_000, audioBitsPerSecond: 192_000 } : {}),
        });
        r.ondataavailable = (e) => e.data.size && this.darabok.push(e.data);
        r.onerror = (/** @type {any} */ e) => this.hibak.push(`${e.error?.name || 'hiba'}: ${e.error?.message || ''}`);
        r.start(1000);
        this.r = r;
        this.nev = nev;
        this.kezdet = performance.now();
        return;
      } catch (h) {
        this.hibak.push(`${nev}: ${/** @type {Error} */ (h).name}`);
      }
    }
    throw new Error('Egyik felvételi formátum sem indult el ezen a készüléken.');
  }

  /** @returns {Promise<{blob:Blob, hossz:number, mime:string, nev:string, hibak:string[]}>} */
  async leall() {
    const r = /** @type {MediaRecorder} */ (this.r);
    const hossz = (performance.now() - /** @type {number} */ (this.kezdet)) / 1000;
    if (r.state !== 'inactive') {
      await new Promise((kesz) => {
        r.onstop = kesz;
        r.stop();
        setTimeout(kesz, 8000);
      });
    }
    const mime = r.mimeType || this.darabok[0]?.type || '';
    return { blob: new Blob(this.darabok, { type: mime.split(';')[0] }), hossz, mime, nev: this.nev, hibak: this.hibak };
  }
}

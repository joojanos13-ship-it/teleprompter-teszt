// Hangerő mérése élő hangból, illetve kész hangfájl feldolgozása.
import { dB, hangeroGorbe } from './vad.js';

/** Élő hangerőmérő. A hangot nem játssza le és nem menti. */
export class Hangmero {
  /** @param {MediaStream} stream */
  constructor(stream) {
    this.ctx = new AudioContext();
    this.ctx.resume();
    this.forras = this.ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
    this.elemzo = this.ctx.createAnalyser();
    this.elemzo.fftSize = 2048;
    this.forras.connect(this.elemzo);
    this.puffer = new Float32Array(this.elemzo.fftSize);
  }

  /** Pillanatnyi hangerő dB-ben (kb. 40 ms-os ablak). */
  szint() {
    this.elemzo.getFloatTimeDomainData(this.puffer);
    let o = 0;
    for (const x of this.puffer) o += x * x;
    return dB(Math.sqrt(o / this.puffer.length));
  }

  bezar() {
    this.forras.disconnect();
    this.ctx.close();
  }
}

const MINTAVETEL = 24000;

/**
 * Felvett vagy betöltött hang feldolgozása.
 * @param {Blob} blob
 * @returns {Promise<{gorbe: Float32Array, hossz: number, wav: Blob}>}
 */
export async function hangFeldolgozas(blob) {
  const ctx = new OfflineAudioContext(1, 1, MINTAVETEL);
  const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  const mono = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let k = 0; k < d.length; k++) mono[k] += d[k] / buf.numberOfChannels;
  }
  return { gorbe: hangeroGorbe(mono, MINTAVETEL), hossz: buf.duration, wav: wavba(mono, MINTAVETEL) };
}

/** A felvett webm-ben nem lehet megbízhatóan tekerni, a WAV-ban igen. @param {Float32Array} m @param {number} sr */
function wavba(m, sr) {
  const b = new ArrayBuffer(44 + m.length * 2);
  const v = new DataView(b);
  const ir = (/** @type {number} */ o, /** @type {string} */ s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  ir(0, 'RIFF');
  v.setUint32(4, 36 + m.length * 2, true);
  ir(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  ir(36, 'data');
  v.setUint32(40, m.length * 2, true);
  for (let i = 0; i < m.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, m[i])) * 32767, true);
  return new Blob([b], { type: 'audio/wav' });
}

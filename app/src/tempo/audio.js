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
 * A próba hangjának lejátszása. Nem <audio> elemmel, mert azt a telefon megállíthatja, ha egy másik app
 * vagy az autó Bluetooth-a elkéri a hangot.
 */
export class HangLejatszo {
  /** @param {Blob} blob */
  constructor(blob) {
    this.ctx = new AudioContext({ sampleRate: MINTAVETEL });
    this.blob = blob;
    this.hely = 0; // innen indult a lejátszás
    this.kezdet = 0;
    this.hossz = 0;
    /** @type {AudioBuffer|null} */ this.buf = null;
    /** @type {AudioBufferSourceNode|null} */ this.forras = null;
  }

  async betolt() {
    this.buf = await this.ctx.decodeAudioData(await this.blob.arrayBuffer());
    this.hossz = this.buf.duration;
  }

  get szol() {
    return !!this.forras;
  }

  /** Amit éppen hallani lehet (mp): a Bluetooth késését is levonja. */
  get most() {
    if (!this.forras) return this.hely;
    const eltelt = this.ctx.currentTime - this.kezdet - (this.ctx.outputLatency || 0);
    return Math.min(this.hossz, this.hely + Math.max(0, eltelt));
  }

  indul() {
    if (!this.buf || this.forras) return;
    if (this.hely >= this.hossz - 0.05) this.hely = 0;
    this.ctx.resume();
    const f = this.ctx.createBufferSource();
    f.buffer = this.buf;
    f.connect(this.ctx.destination);
    f.onended = () => {
      if (this.forras !== f) return;
      this.forras = null;
      this.hely = this.hossz;
    };
    this.kezdet = this.ctx.currentTime;
    f.start(0, this.hely);
    this.forras = f;
  }

  megall() {
    const f = this.forras;
    if (!f) return;
    this.hely = this.most;
    this.forras = null;
    f.stop();
  }

  /** @param {number} mp */
  ugrik(mp) {
    const ment = this.szol;
    this.megall();
    this.hely = Math.max(0, Math.min(this.hossz, mp));
    if (ment) this.indul();
  }

  bezar() {
    this.megall();
    this.ctx.close();
  }
}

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

/**
 * Egy szakasz a próba WAV-hangjából, újrakódolás nélkül (részekre bontáshoz).
 * @param {Blob} wav @param {number} tol @param {number} ig másodperc
 * @returns {Promise<Blob|null>} null, ha nem az app által írt WAV
 */
export async function wavReszlet(wav, tol, ig) {
  const fej = new DataView(await wav.slice(0, 44).arrayBuffer());
  const szoveg = (/** @type {number} */ o) => String.fromCharCode(fej.getUint8(o), fej.getUint8(o + 1), fej.getUint8(o + 2), fej.getUint8(o + 3));
  if (fej.byteLength < 44 || szoveg(0) !== 'RIFF' || szoveg(8) !== 'WAVE' || szoveg(36) !== 'data') return null;
  if (fej.getUint16(20, true) !== 1 || fej.getUint16(22, true) !== 1 || fej.getUint16(34, true) !== 16) return null;
  const sr = fej.getUint32(24, true);
  const minta = (wav.size - 44) / 2;
  const a = Math.max(0, Math.min(minta, Math.floor(tol * sr)));
  const b = Math.max(a, Math.min(minta, Math.ceil(ig * sr)));
  const uj = new DataView(await wav.slice(0, 44).arrayBuffer());
  uj.setUint32(4, 36 + (b - a) * 2, true);
  uj.setUint32(40, (b - a) * 2, true);
  return new Blob([uj.buffer, wav.slice(44 + a * 2, 44 + b * 2)], { type: 'audio/wav' });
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

// Felvételi formátumok, a legkívánatosabb elöl.

/** H.264 + AAC az MP4-ben: ezt várja a Facebook és az Instagram. A 28-as szint (4.0) kell az 1080p-hez. */
export const VIDEO_FORMATUMOK = [
  ['MP4 H.264 High + AAC', 'video/mp4;codecs=avc1.640028,mp4a.40.2'],
  ['MP4 H.264 Main + AAC', 'video/mp4;codecs=avc1.4D0028,mp4a.40.2'],
  ['MP4 H.264 Baseline 4.0 + AAC', 'video/mp4;codecs=avc1.42E028,mp4a.40.2'],
  ['MP4 H.264 Baseline + AAC', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2'],
  ['MP4 H.264 (avc3) + AAC', 'video/mp4;codecs=avc3.640028,mp4a.40.2'],
  ['MP4 H.264 + Opus', 'video/mp4;codecs=avc1.42E01E,opus'],
  ['WebM H.264 + Opus', 'video/webm;codecs=h264,opus'],
  ['WebM VP9 + Opus', 'video/webm;codecs=vp9,opus'],
  ['WebM VP8 + Opus', 'video/webm;codecs=vp8,opus'],
  ['MP4 (a böngésző választ)', 'video/mp4'],
  ['WebM (a böngésző választ)', 'video/webm'],
];

export const HANG_FORMATUMOK = ['audio/webm;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/webm', 'audio/mp4'];

const tud = (/** @type {string} */ t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t);

export const tamogatottVideo = () => VIDEO_FORMATUMOK.filter(([, t]) => tud(t));
export const hangFormatum = () => HANG_FORMATUMOK.find(tud);

// A készülék adatai az eredménylaphoz.
import { tamogatottVideo } from '../recorder/formats.js';
import { vanFelismero } from '../recognizer/recognizer.js';

export const VERZIO = '0.3 (2026. 12. 20.)';

/** @returns {Promise<[string, string][]>} */
export async function eszkozAdatok() {
  /** @type {[string, string][]} */ const ki = [['Tesztoldal verziója', VERZIO]];
  const uad = /** @type {any} */ (navigator).userAgentData;
  try {
    const h = await uad.getHighEntropyValues(['model', 'platformVersion', 'fullVersionList']);
    const b = h.fullVersionList?.find((/** @type {any} */ x) => /Google Chrome/.test(x.brand)) ||
      h.fullVersionList?.find((/** @type {any} */ x) => !/Not/.test(x.brand));
    ki.push(['Készülék', h.model || '(a böngésző nem árulja el)']);
    ki.push(['Rendszer', `${uad.platform} ${h.platformVersion}`]);
    ki.push(['Böngésző', b ? `${b.brand} ${b.version}` : 'ismeretlen']);
  } catch {
    ki.push(['Böngésző', navigator.userAgent]);
  }
  ki.push(['Képernyő', `${screen.width}×${screen.height} képpont, ${devicePixelRatio.toFixed(2)}× sűrűség`]);
  const mem = /** @type {any} */ (navigator).deviceMemory;
  ki.push(['Memória / magok', `${mem ? 'kb. ' + mem + ' GB' : '?'} / ${navigator.hardwareConcurrency || '?'}`]);
  try {
    const t = await navigator.storage.estimate();
    ki.push(['Böngészőnek szabad tárhely', `kb. ${(((t.quota || 0) - (t.usage || 0)) / 1e9).toFixed(1)} GB`]);
  } catch {}
  ki.push(['Támogatott videóformátumok', tamogatottVideo().map(([n]) => n).join('; ') || 'egyik sem']);
  ki.push(['Beszédfelismerő a böngészőben', vanFelismero ? 'van' : 'nincs']);
  return ki;
}

export const androidos = /Android/i.test(navigator.userAgent);

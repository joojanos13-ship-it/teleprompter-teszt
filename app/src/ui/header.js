// Oldalfejléc visszalépő nyíllal.
import { el } from './dom.js';

/** @param {string} cim @param {string} [vissza] hova vigyen a nyíl */
export const fejlec = (cim, vissza) =>
  el('header', {}, vissza && el('a', { className: 'vissza', href: vissza, 'aria-label': 'Vissza' }, '‹'), el('h1', {}, cim));

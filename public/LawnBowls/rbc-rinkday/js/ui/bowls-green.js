import { el } from '../dom.js';
import { icon } from '../icons.js';

// A green seen from above. Three bowls curve in and come to rest around the jack, once.
// The outer part of each bowl moves along the green and the inner part across it, which makes the curve.
export const bowlsGreen = () => el('div', { class: 'green-head', 'aria-hidden': 'true' },
  el('div', { class: 'green-jack' }),
  ...['first', 'second', 'third'].map((name) => el('div', { class: `green-bowl green-${name}` }, el('div', {}, icon('bowl')))));

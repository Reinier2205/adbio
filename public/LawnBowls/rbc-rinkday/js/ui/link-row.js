import { el } from '../dom.js';
import { icon } from '../icons.js';

// One line of a list that opens another screen.
export const linkRow = (href, title, details) => el('a', { class: 'row', href },
  el('div', { class: 'row-main' }, el('p', { class: 'row-title' }, title), el('p', { class: 'soft' }, details)), icon('forward'));

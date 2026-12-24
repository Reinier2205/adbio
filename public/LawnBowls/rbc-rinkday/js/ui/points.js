import { el } from '../dom.js';
import { icon } from '../icons.js';

// Short points together on one card: a few words in bold, a line under them, and perhaps an icon.
export const pointList = (points) => el('ul', { class: 'points' }, ...points.map(([title, text, picture]) => el('li', {},
  picture && icon(picture),
  el('div', {}, el('p', { class: 'strong' }, title), el('p', { class: 'soft' }, text)))));

import { el } from '../dom.js';

// Short points, each with a few words in bold and one line under it.
export const pointList = (points) => el('ul', { class: 'points' }, ...points.map(([title, text]) => el('li', {},
  el('p', { class: 'strong' }, title), el('p', { class: 'soft' }, text))));

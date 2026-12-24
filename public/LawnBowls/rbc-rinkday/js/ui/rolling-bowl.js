import { el } from '../dom.js';
import { icon } from '../icons.js';

// A bowl that rolls up to the jack, once.
export const rollingBowl = () => el('div', { class: 'moment-green', 'aria-hidden': 'true' },
  el('div', { class: 'moment-bowl' }, icon('bowl')), el('div', { class: 'moment-jack' }));

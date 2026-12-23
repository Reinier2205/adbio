import { el } from '../dom.js';
import { icon } from '../icons.js';

const SHOWN_FOR = 3500;
const place = el('div', { class: 'saved-place', role: 'status' });
document.body.append(place);
let timer;

// A short "it worked" message that stays while the next screen opens, and goes at the next tap or key.
export function showSaved(text) {
  clearTimeout(timer);
  place.replaceChildren(el('p', { class: 'saved' }, icon('tick'), text));
  timer = setTimeout(hide, SHOWN_FOR);
}

const hide = () => place.replaceChildren();
addEventListener('pointerdown', hide);
addEventListener('keydown', hide);

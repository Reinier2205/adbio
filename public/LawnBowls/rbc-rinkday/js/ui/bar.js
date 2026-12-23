import { el } from '../dom.js';
import { icon } from '../icons.js';

// The top bar. Home is always there; "back" adds a step in between, such as { href, label: 'Session' }.
export function bar({ back, extra } = {}) {
  const home = el('a', { class: 'back', href: '#/' }, !back && icon('back'), 'Home');
  if (!back) return el('div', { class: 'bar' }, home, extra);
  return el('div', { class: 'bar bar-deep' }, el('a', { class: 'back', href: back.href }, icon('back'), back.label), home);
}

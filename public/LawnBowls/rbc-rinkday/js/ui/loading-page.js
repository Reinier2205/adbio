import { el } from '../dom.js';
import { bar } from './bar.js';
import { loadingMessage, problem } from './states.js';

// A screen of its own under Reports and settings: top bar, heading, and what load() brings.
// draw(result) returns what goes under the heading.
export function loadingPage({ title, about, back = { href: '#/club', label: 'Reports' }, load, draw, expired }) {
  const body = el('div', { class: 'page-body' });

  async function start() {
    body.replaceChildren(loadingMessage('Loading…'));
    try {
      body.replaceChildren(...draw(await load()).filter(Boolean));
    } catch (error) {
      if (error.signedOut) expired(error);
      else body.replaceChildren(problem(error, start));
    }
  }

  start();
  return {
    title,
    node: el('div', { class: 'page page-under-bar' },
      bar({ back }),
      el('div', {}, el('h1', { tabindex: '-1' }, title), about && el('p', { class: 'soft' }, about)),
      body),
  };
}

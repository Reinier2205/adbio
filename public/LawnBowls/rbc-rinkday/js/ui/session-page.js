import { el } from '../dom.js';
import { heldSession, loadSession } from '../sessions.js';
import { sessionKind, sessionName } from '../words.js';
import { bar } from './bar.js';
import { loadingMessage, problem } from './states.js';

// The frame every session screen shares: top bar, heading, and loading the session.
// draw(session, show) returns what goes under the heading; show(newer, ...) draws it again. It also runs when newer details arrive,
// unless keepHeld is set for a screen where someone may already be typing.
// The overview is headed by the date itself instead of a title.
export function sessionPage({ id, title, overview = false, wide = false, back = { href: `#/sessions/${id}`, label: 'Session' }, keepHeld = false, draw, expired }) {
  const body = el('div', { class: 'page-body' });
  const heading = el('h1', { tabindex: '-1' }, title);
  const about = el('p', { class: 'soft' });

  function show(session, ...extra) {
    if (overview) heading.textContent = sessionName(session);
    about.textContent = overview ? sessionKind(session) : sessionName(session);
    body.replaceChildren(...draw(session, show, ...extra).filter(Boolean));
  }

  async function load() {
    const held = heldSession(id);
    if (held) show(held);
    else body.replaceChildren(loadingMessage('Loading the session…'));
    if (held && keepHeld) return;
    try {
      const session = await loadSession(id);
      if (JSON.stringify(session) !== JSON.stringify(held)) show(session);
    } catch (error) {
      if (error.signedOut) expired(error);
      else body.replaceChildren(problem(error, error.refused ? undefined : load));
    }
  }

  load();
  return {
    title,
    node: el('div', { class: `page page-under-bar${wide ? ' page-wide' : ''}` },
      bar({ back }),
      el('div', {}, heading, about),
      body),
  };
}

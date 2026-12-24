import { testAs } from '../account.js';
import { el } from '../dom.js';
import { icon } from '../icons.js';
import { bar } from '../ui/bar.js';
import { problem } from '../ui/states.js';

// Only for the accounts on the test list in the database, while the app is being tried out.
export function testRoleScreen({ person, startOver, expired }) {
  const message = el('div');
  const status = el('p', { class: 'soft', role: 'status' });
  const now = person.approved ? person.role : 'new';
  let busy = false;

  async function choose(role) {
    if (busy) return;
    busy = true;
    message.replaceChildren();
    status.textContent = 'Switching…';
    try {
      await testAs(role);
      await startOver();
    } catch (error) {
      if (error.signedOut) expired(error);
      else message.replaceChildren(problem(error));
    } finally {
      busy = false;
      status.textContent = '';
    }
  }

  const row = (role, title, details) => el('li', {}, el('button', { class: 'row', type: 'button', onclick: () => choose(role) },
    el('span', { class: 'row-main' },
      el('span', { class: 'row-title' }, title), el('span', { class: 'soft' }, `${details}${role === now ? ' This is you now.' : ''}`)), icon('forward')));

  return {
    title: 'Test role',
    node: el('div', { class: 'page page-under-bar' },
      bar(),
      el('div', {},
        el('h1', { tabindex: '-1' }, 'Who do you want to be?'),
        el('p', { class: 'soft' }, 'Only test accounts see this. You are using the real app, so what you save is kept.')),
      el('ul', { class: 'group' },
        row('admin', 'Admin', 'Sets up sessions, submits and releases.'),
        row('member', `Member, as ${person.test_player}`, 'Sees their own rink. As skip, enters the score and a photo.'),
        row('new', 'New person', 'Gives a name and waits for an admin.')),
      status,
      message),
  };
}

import { config } from '../config.js';
import { el } from '../dom.js';
import { icon } from '../icons.js';
import { loadPlayers } from '../players.js';
import { setTextSize, textSize } from '../text-size.js';
import { segmented } from '../ui/segmented.js';

export function homeScreen({ person, leave }) {
  const count = el('p', { class: 'soft' }, 'The club list');
  loadPlayers().then(
    (players) => { count.textContent = `${players.length} on the club list`; },
    () => {}, // The Players screen explains the problem and offers Try again.
  );

  return {
    title: 'Home',
    node: el('div', { class: 'page' },
      el('div', { class: 'app-title' }, icon('mark'), el('h1', { tabindex: '-1' }, config.appName)),
      el('nav', { class: 'group', 'aria-label': 'Main' },
        el('a', { class: 'row', href: '#/players' },
          el('div', { class: 'row-main' }, el('p', { class: 'row-title' }, 'Players'), count),
          icon('forward'))),
      segmented({
        label: 'Text size', name: 'text-size', showLabel: true,
        options: [{ value: 'standard', label: 'Standard' }, { value: 'larger', label: 'Larger' }],
        value: textSize(), onchange: setTextSize,
      }),
      el('section', { class: 'stack' },
        el('h2', {}, person.role === 'admin' ? 'Signed in as an admin' : 'Signed in'),
        el('div', { class: 'account' },
          el('p', { class: 'soft' }, person.email),
          el('button', { class: 'button button-plain', type: 'button', onclick: leave }, 'Sign out')))),
  };
}

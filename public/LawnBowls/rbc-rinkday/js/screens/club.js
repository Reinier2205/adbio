import { el } from '../dom.js';
import { bar } from '../ui/bar.js';
import { linkRow } from '../ui/link-row.js';

export function clubScreen() {
  const row = (name, title, details) => el('li', {}, linkRow(`#/club/${name}`, title, details));
  return {
    title: 'Reports and settings',
    node: el('div', { class: 'page page-under-bar' },
      bar(),
      el('h1', { tabindex: '-1' }, 'Reports and settings'),
      el('section', { class: 'stack' },
        el('h2', {}, 'Reports'),
        el('ul', { class: 'group' },
          row('fairness', 'Fairness', 'Do the bonus shots make games even?'),
          row('downloads', 'Downloads', 'Players, sessions and handicaps for Excel'),
          row('changes', 'What changed', 'Who did what, and when'))),
      el('section', { class: 'stack' },
        el('h2', {}, 'Settings'),
        el('ul', { class: 'group' },
          row('rules', 'Rules', 'Bonus shots and handicap moves'),
          row('greens', 'Greens and teams', 'Rinks on each green, and team names')))),
  };
}

import { el } from '../dom.js';
import { icon } from '../icons.js';
import { bar } from '../ui/bar.js';

export function clubScreen() {
  const row = (name, title, details) => el('li', {}, el('a', { class: 'row', href: `#/club/${name}` },
    el('div', { class: 'row-main' }, el('p', { class: 'row-title' }, title), el('p', { class: 'soft' }, details)), icon('forward')));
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

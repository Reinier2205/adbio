import { el } from '../dom.js';
import { coming, guides } from '../guides.js';
import { bar } from '../ui/bar.js';
import { linkRow } from '../ui/link-row.js';
import { rinkOutcome, teamPair } from '../ui/score-form.js';

// Open to everyone, also before signing in, because signing in is the first thing people need help with.
export function helpScreen({ params: [id] }) {
  const guide = [...guides, coming].find((one) => one.id === id);
  if (guide) return guidePage(guide);

  const list = (heading, all) => el('section', { class: 'stack' }, el('h2', {}, heading),
    el('ul', { class: 'group' }, ...all.map(({ id: name, title, about }) => el('li', {}, linkRow(`#/help/${name}`, title, about)))));
  return {
    title: 'How to use the app',
    node: el('div', { class: 'page page-under-bar' },
      bar(),
      el('div', { class: 'stack' },
        el('h1', { tabindex: '-1' }, 'How to use the app'),
        el('p', { class: 'soft' }, 'Choose what you want to do. Each guide is short.')),
      list('For everyone', guides.filter(({ convenor }) => !convenor)),
      list('For the convenor', guides.filter(({ convenor }) => convenor)),
      list('For later', [coming]),
      el('p', { class: 'soft' }, 'Still stuck? Ask the convenor. You cannot break anything by looking around.')),
  };
}

function guidePage({ id, title, intro, numbered, parts }) {
  return {
    title,
    node: el('div', { class: 'page page-under-bar' },
      bar({ back: { href: '#/help', label: 'All guides' } }),
      el('div', { class: 'stack' }, el('h1', { tabindex: '-1' }, title), el('p', { class: 'soft' }, intro)),
      el(numbered ? 'ol' : 'ul', { class: 'guide' }, ...parts.map((part, i) => el('li', { class: 'stack' },
        el('h2', {}, numbered && el('span', { class: 'guide-number' }, String(i + 1)), part.title),
        ...part.text.map((text) => el('p', {}, ...withNames(text))),
        part.picture && picture(part.picture))))),
  };
}

// "Tap **Save score**." with the name of the button in bold.
const withNames = (text) => text.split('**').map((piece, i) => (i % 2 ? el('strong', { class: 'strong' }, piece) : piece));

const names = { teal: 'Teal', gold: 'Gold' };
const example = {
  status: 'counted', score_teal: 17, score_gold: 21, bonus_shots: 6, bonus_team: 'teal', adjusted_teal: 23, adjusted_gold: 21, winner: 'teal', margin: 2,
};
const drawings = {
  row: (title, details) => [el('div', { class: 'group' }, linkRow(null, title, details))],
  button: (label) => [el('span', { class: 'button' }, label)],
  plain: (label) => [el('span', { class: 'button button-plain' }, label)],
  typed: () => [teamPair(names, (team) => [el('span', { class: 'input score-input' }, String(example[`score_${team}`]))])],
  result: () => rinkOutcome(example, names, '', true),
};

// Drawn with the app’s own parts, so it always looks like the real thing. It cannot be tapped.
const picture = ([kind, ...words]) => el('figure', { class: 'picture' },
  el('figcaption', { class: 'soft' }, 'It looks like this'),
  el('div', { class: 'page-body', inert: true }, ...drawings[kind](...words)));

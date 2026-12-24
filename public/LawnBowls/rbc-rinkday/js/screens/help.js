import { config } from '../config.js';
import { el } from '../dom.js';
import { coming, guides } from '../guides.js';
import { icon } from '../icons.js';
import { bar } from '../ui/bar.js';
import { linkRow } from '../ui/link-row.js';
import { pointList } from '../ui/points.js';
import { rinkOutcome, teamPair, teamPositions } from '../ui/score-form.js';

const everyone = guides.filter(({ convenor }) => !convenor);
const forConvenor = guides.filter(({ convenor }) => convenor);
const all = [...guides, coming];

// Open to everyone, also before signing in, because signing in is the first thing people need help with.
// "other" is the page someone jumped from, or the guide they are coming back from.
export function helpScreen({ person, params: [id, other] }) {
  const guide = all.find((one) => one.id === id);
  if (guide) return guidePage(guide, other, person);

  const list = (heading, some) => el('section', { class: 'stack' }, el('h2', {}, heading),
    el('ul', { class: 'group' }, ...some.map(({ id: name, title, about }) => el('li', {}, linkRow(`#/help/${name}`, title, about)))));
  return {
    title: 'How to use the app',
    node: el('div', { class: 'page page-under-bar' },
      bar(),
      el('div', { class: 'stack' },
        el('h1', { tabindex: '-1' }, 'How to use the app'),
        el('p', { class: 'soft' }, 'Choose what you want to do. Each guide is short.')),
      list('For everyone', everyone),
      list('For the convenor', forConvenor),
      list('For later', [coming]),
      stillStuck()),
  };
}

function guidePage(guide, other, person) {
  const { id, title, intro, overview, stepsTitle, numbered, parts } = guide;
  const jumpedFrom = placeBefore(id, other, person);
  return {
    title,
    node: el('div', { class: 'page page-under-bar' },
      bar({ back: jumpedFrom ?? { href: '#/help', label: 'All guides' } }),
      el('div', { class: 'stack' }, el('h1', { tabindex: '-1' }, title), el('p', { class: 'soft' }, intro)),
      overview && el('section', { class: 'stack' }, el('h2', { class: 'guide-heading' }, overview.title), pointList(overview.points)),
      stepsTitle && el('h2', { class: 'guide-heading' }, stepsTitle),
      el(numbered ? 'ol' : 'ul', { class: 'guide' }, ...parts.map((part, i) => el('li', { class: 'stack', 'data-start': other && part.more?.id === other },
        el(stepsTitle ? 'h3' : 'h2', {}, numbered && el('span', { class: 'guide-number' }, String(i + 1)), part.title),
        ...part.text.map((text) => el('p', {}, ...withNames(text))),
        part.picture && picture(part.picture),
        part.more && el('a', { class: 'text-link', href: `#/help/${part.more.id}/${id}` }, part.more.label)))),
      whatNext(guide, jumpedFrom),
      stillStuck()),
  };
}

// Where someone jumped from to read this guide, so they can go straight back.
function placeBefore(id, other, person) {
  if (other === 'mine' && person?.player_id) return { href: `#/players/${person.player_id}/history`, label: 'My handicap' };
  const from = all.find((guide) => guide.id === other && guide.parts.some(({ more }) => more?.id === id));
  return from && { href: `#/help/${from.id}/${id}`, label: from.title };
}

function whatNext(guide, jumpedFrom) {
  if (jumpedFrom) return el('a', { class: 'button', href: jumpedFrom.href }, `Back to ${jumpedFrom.label}`);
  if (guide === coming) return el('a', { class: 'button', href: '#/help' }, 'See all guides');
  const group = guide.convenor ? forConvenor : everyone;
  const next = group[group.indexOf(guide) + 1] ?? coming;
  return el('a', { class: 'button', href: `#/help/${next.id}` }, `Next: ${next.title}`);
}

const stillStuck = () => el('section', { class: 'stack' },
  el('h2', {}, 'Still stuck?'),
  el('p', { class: 'soft' }, 'Send us a WhatsApp message and we will help you. No question is too small.'),
  el('a', {
    class: 'button button-plain', target: '_blank', rel: 'noopener',
    href: `https://wa.me/${config.helpWhatsApp}?text=${encodeURIComponent(`Hello, I have a question about the ${config.appName} app.`)}`,
  }, 'Ask on WhatsApp'));

// "Tap **Save score**." with the name of the button in bold.
const withNames = (text) => text.split('**').map((piece, i) => (i % 2 ? el('strong', { class: 'strong' }, piece) : piece));

const names = { teal: 'Teal', gold: 'Gold' };
const example = {
  status: 'counted', score_teal: 17, score_gold: 21, bonus_shots: 6, bonus_team: 'teal', adjusted_teal: 23, adjusted_gold: 21, winner: 'teal', margin: 2,
  players: ['Jane', 'Peter', 'Mary', 'John', 'Susan', 'David', 'Anne', 'Paul'].map((name, i) => ({ name, team: i < 4 ? 'teal' : 'gold', slot: (i % 4) + 1 })),
};
const drawings = {
  row: (title, details) => [el('div', { class: 'group' }, linkRow(null, title, details))],
  button: (label) => [el('span', { class: 'button' }, label)],
  plain: (label) => [el('span', { class: 'button button-plain' }, label)],
  google: (label) => [el('span', { class: 'button button-plain button-google' }, icon('google'), label)],
  teams: () => [teamPair(names, (team) => [teamPositions(example, team, 'fours', { team: 'teal', slot: 1 })])],
  typed: () => [teamPair(names, (team) => [el('span', { class: 'input score-input' }, String(example[`score_${team}`]))])],
  result: () => rinkOutcome(example, names, '', true),
};

// Drawn with the app’s own parts, so it always looks like the real thing. It cannot be tapped.
const picture = ([kind, ...words]) => el('figure', { class: 'picture' },
  el('figcaption', { class: 'soft' }, 'It looks like this'),
  el('div', { class: 'page-body', inert: true }, ...drawings[kind](...words)));

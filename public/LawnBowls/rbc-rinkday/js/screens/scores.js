import { el } from '../dom.js';
import { icon } from '../icons.js';
import { sessionPage } from '../ui/session-page.js';
import { isCounted, resultText, whyNotCounted } from '../words.js';

// Every rink with its score. Tapping one opens the big score fields.
export function scoresScreen({ params: [id], expired }) {
  return sessionPage({ id, title: 'Scores', wide: true, expired, draw });
}

function draw(session) {
  const names = session.team_names;
  const greens = [...new Set(session.rinks.map(({ green }) => green))];
  const toDo = session.rinks.filter((rink) => rink.players.length && (rink.score_teal === null || rink.score_gold === null));
  const [first] = toDo;

  return [
    first && el('a', { class: 'button button-fit', href: `#/sessions/${session.id}/scores/${first.code}` }, `Enter the score for rink ${first.code}`),
    !first && session.rinks.some(isCounted) && el('a', { class: 'button button-fit', href: `#/sessions/${session.id}/results` }, 'See the results'),
    el('div', { class: 'columns' }, ...greens.map((green) => el('section', { class: 'stack' },
      el('h2', {}, `Green ${green}`),
      el('ul', { class: 'group' }, ...session.rinks.filter((rink) => rink.green === green).map((rink) => el('li', {}, row(rink))))))),
  ];

  function row(rink) {
    const scored = rink.score_teal !== null || rink.score_gold !== null;
    return el('a', { class: 'row', href: `#/sessions/${session.id}/scores/${rink.code}` },
      el('p', { class: 'row-title row-code' }, rink.code),
      el('div', { class: 'row-main' },
        scored && el('p', { class: 'strong' }, `${names.teal} ${rink.score_teal ?? '–'}, ${names.gold} ${rink.score_gold ?? '–'}`),
        el('p', { class: 'soft' }, isCounted(rink) ? resultText(rink, names) : whyNotCounted(rink, names))),
      icon('forward'));
  }
}

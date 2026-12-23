import { el } from '../dom.js';
import { icon } from '../icons.js';
import { deleteSession } from '../sessions.js';
import { showSaved } from '../ui/saved.js';
import { openSheet } from '../ui/sheet.js';
import { sessionPage } from '../ui/session-page.js';
import { isCounted, placedIn, plural, positionsIn } from '../words.js';

// The overview of one session: what is done, and one button for what comes next.
export function sessionScreen({ params: [id], expired }) {
  return sessionPage({ id, title: 'Session', overview: true, back: null, expired, draw: overview });
}

function overview(session) {
  const path = (step) => `#/sessions/${session.id}/${step}`;
  const places = session.rinks.length * positionsIn(session.game_type).length * 2;
  const placed = placedIn(session);
  const counted = session.rinks.filter(isCounted).length;
  const scored = `${counted} of ${plural(session.rinks.length, 'rink')} with a result`;

  function nextStep() {
    if (session.released_at) return ['results', 'See the results'];
    if (session.submitted_at) return ['results', 'Release the results'];
    if (!placed) return ['draw', 'Make the draw'];
    if (counted < session.rinks.length) return placed < places && !counted ? ['draw', 'Finish the draw'] : ['scores', 'Enter the scores'];
    return ['handicaps', 'Check and submit'];
  }
  const [step, action] = nextStep();

  const row = (name, title, details) => el('li', {}, el('a', { class: 'row', href: path(name) },
    el('div', { class: 'row-main' }, el('p', { class: 'row-title' }, title), el('p', { class: 'soft' }, details)), icon('forward')));

  const remove = () => openSheet({
    title: 'Delete this session?',
    content: [el('p', {}, session.submitted_at
      ? 'The draw and scores disappear from the app, and every handicap change from this session is taken back.'
      : 'The draw and scores disappear from the app.')],
    action: 'Delete session', busyText: 'Deleting…',
    run: async () => {
      await deleteSession(session.id);
      showSaved('Session deleted');
      location.replace('#/');
    },
  });

  return [
    el('a', { class: 'button', href: path(step) }, action),
    el('ul', { class: 'group' },
      row('draw', 'Draw', placed === places ? 'Everyone is placed' : `${placed} of ${places} places filled`),
      placed > 0 && row('share', 'Share the draw', 'A message for the club’s WhatsApp group'),
      row('scores', 'Scores', scored),
      row('results', 'Results', session.released_at ? 'Members can see them' : 'Only admins can see them'),
      row('handicaps', 'Handicaps', session.submitted_at ? 'Updated' : 'Change when you submit')),
    el('div', { class: 'stack' },
      el('a', { class: 'button button-plain', href: path('details') }, 'Change date, ends or rinks'),
      el('button', { class: 'button button-quiet', type: 'button', onclick: remove }, 'Delete this session')),
  ];
}

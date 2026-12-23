import { config } from '../config.js';
import { el } from '../dom.js';
import { icon } from '../icons.js';
import { loadPlayers } from '../players.js';
import { listSessions } from '../sessions.js';
import { setTextSize, textSize } from '../text-size.js';
import { segmented } from '../ui/segmented.js';
import { loadingMessage, problem } from '../ui/states.js';
import { PERIODS, sessionKind, sessionName } from '../words.js';

const SHOWN_AT_FIRST = 6;

export function homeScreen({ person, leave, expired }) {
  const count = el('p', { class: 'soft' }, 'The club list');
  loadPlayers().then(
    (players) => { count.textContent = `${players.filter(({ active }) => active).length} on the club list`; },
    () => {}, // The Players screen explains the problem and offers Try again.
  );

  return {
    title: 'Home',
    node: el('div', { class: 'page' },
      el('div', { class: 'app-title' }, icon('mark'), el('h1', { tabindex: '-1' }, config.appName)),
      person.role === 'admin' && el('a', { class: 'button', href: '#/sessions/new' }, 'New session'),
      person.role === 'admin' && sessionList(expired),
      el('nav', { class: 'group', 'aria-label': 'Club' }, link('#/players', 'Players', count)),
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

function sessionList(expired) {
  const list = el('div');

  async function load() {
    list.replaceChildren(loadingMessage('Loading sessions…'));
    try {
      show((await listSessions()).sort(newestFirst));
    } catch (error) {
      if (error.signedOut) expired(error);
      else list.replaceChildren(problem(error, load));
    }
  }

  function show(sessions, limit = SHOWN_AT_FIRST) {
    if (!sessions.length) {
      list.replaceChildren(el('p', { class: 'soft' }, 'No sessions yet. Tap New session to set up the first one.'));
      return;
    }
    list.replaceChildren(
      el('ul', { class: 'group' }, ...sessions.slice(0, limit).map((session) => el('li', {},
        link(`#/sessions/${session.id}`, sessionName(session), el('p', { class: 'soft' }, `${sessionKind(session)}. ${stage(session)}`))))),
      ...(sessions.length > limit ? [el('button', {
        class: 'button button-quiet', type: 'button', onclick: () => show(sessions, sessions.length),
      }, `Show all ${sessions.length} sessions`)] : []));
  }

  load();
  return el('section', { class: 'stack' }, el('h2', {}, 'Sessions'), list);
}

const link = (href, title, details) => el('a', { class: 'row', href },
  el('div', { class: 'row-main' }, el('p', { class: 'row-title' }, title), details), icon('forward'));

const timeOfDay = ({ period }) => PERIODS.findIndex(({ value }) => value === period);
const newestFirst = (a, b) => b.date.localeCompare(a.date) || timeOfDay(b) - timeOfDay(a);

function stage({ submitted_at: submitted, released_at: released }) {
  if (released) return 'Results released';
  return submitted ? 'Submitted, not released' : 'Not submitted yet';
}

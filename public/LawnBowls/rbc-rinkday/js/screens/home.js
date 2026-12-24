import { config } from '../config.js';
import { el } from '../dom.js';
import { coming } from '../guides.js';
import { icon } from '../icons.js';
import { listMembers } from '../members.js';
import { loadMyRinks } from '../my-rinks.js';
import { loadPlayers } from '../players.js';
import { listSessions } from '../sessions.js';
import { setTextSize, textSize } from '../text-size.js';
import { linkRow } from '../ui/link-row.js';
import { segmented } from '../ui/segmented.js';
import { loadingMessage, problem } from '../ui/states.js';
import { byTime, oneDecimal, sessionKind, sessionName, whereYouPlay } from '../words.js';

const SHOWN_AT_FIRST = 6;

export function homeScreen({ person, leave, expired }) {
  const isAdmin = person.role === 'admin';
  return {
    title: 'Home',
    node: el('div', { class: 'page' },
      el('div', { class: 'app-title' }, icon('mark'), el('h1', { tabindex: '-1' }, config.appName)),
      isAdmin && el('a', { class: 'button', href: '#/sessions/new' }, 'New session'),
      sessions(isAdmin, expired),
      clubLinks(person, isAdmin),
      el('nav', { class: 'group links', 'aria-label': 'Help' },
        linkRow('#/help', 'How to use the app', 'Short guides, step by step'),
        linkRow('#/help/coming', coming.title, coming.about)),
      segmented({
        label: 'Text size', name: 'text-size', showLabel: true,
        options: [{ value: 'standard', label: 'Standard' }, { value: 'larger', label: 'Larger' }],
        value: textSize(), onchange: setTextSize,
      }),
      person.test_player && el('a', { class: 'button button-plain', href: '#/test' }, 'Switch test role'),
      el('section', { class: 'stack' },
        el('h2', {}, isAdmin ? 'Signed in as an admin' : 'Signed in'),
        el('div', { class: 'account' },
          el('p', { class: 'soft' }, person.email),
          el('button', { class: 'button button-plain', type: 'button', onclick: leave }, 'Sign out')))),
  };
}

// The person's own rinks first, then every session for an admin or the released results for a member.
function sessions(isAdmin, expired) {
  const box = el('div', { class: 'page-body' });

  async function load() {
    box.replaceChildren(loadingMessage('Loading sessions…'));
    try {
      const [mine, all] = await Promise.all([loadMyRinks(), listSessions()]);
      const past = el('section', { class: 'stack' });
      showPast(past, all.sort((a, b) => byTime(b, a)));
      box.replaceChildren(...(mine.length ? [myRinks(mine)] : []), past);
    } catch (error) {
      if (error.signedOut) expired(error);
      else box.replaceChildren(problem(error, load));
    }
  }

  function showPast(section, all, limit = SHOWN_AT_FIRST) {
    const row = (session) => (isAdmin
      ? linkRow(`#/sessions/${session.id}`, sessionName(session), `${sessionKind(session)}. ${stage(session)}`)
      : linkRow(`#/sessions/${session.id}/results`, sessionName(session), sessionKind(session)));
    section.replaceChildren(
      el('h2', {}, isAdmin ? 'Sessions' : 'Results'),
      all.length ? el('ul', { class: 'group' }, ...all.slice(0, limit).map((session) => el('li', {}, row(session))))
        : el('p', { class: 'soft' }, isAdmin ? 'No sessions yet. Tap New session to set up the first one.'
          : 'No results yet. They appear here when the convenor releases them.'),
      ...(all.length > limit ? [el('button', {
        class: 'button button-quiet', type: 'button', onclick: () => showPast(section, all, all.length),
      }, `Show all ${all.length} sessions`)] : []));
  }

  load();
  return box;
}

const myRinks = (mine) => el('section', { class: 'stack' },
  el('h2', {}, mine.length > 1 ? 'Your rinks' : 'Your rink'),
  el('ul', { class: 'group' }, ...mine.map((session) => el('li', {}, linkRow(
    `#/my-rink/${session.id}`, `Rink ${session.rink.code}, ${whereYouPlay(session)}`,
    `${sessionName(session)}${session.can_score && session.rink.status.endsWith('_score') ? '. Enter the score here' : ''}`)))));

// A failed count leaves the plain words. The screen behind each link explains the problem and offers Try again.
function clubLinks(person, isAdmin) {
  const count = el('span', {}, 'The club list');
  const mine = el('span', {}, 'Your games and changes');
  const waiting = el('span', {}, 'Who can use the app');
  loadPlayers().then((players) => {
    count.textContent = `${players.filter(({ active }) => active).length} on the club list`;
    const me = players.find(({ id }) => id === person.player_id);
    if (me) mine.textContent = `Now ${oneDecimal(me.handicap)}`;
  }, () => {});
  if (isAdmin) {
    listMembers().then((members) => {
      const number = members.filter(({ approved }) => !approved).length;
      if (number) waiting.replaceChildren(el('span', { class: 'strong waiting-count' }, `${number} waiting for you`));
    }, () => {});
  }
  return el('nav', { class: 'group links', 'aria-label': 'Club' },
    person.player_id && linkRow(`#/players/${person.player_id}/history`, 'My handicap', mine),
    isAdmin && linkRow('#/members', 'Members', waiting),
    linkRow('#/players', 'Players', count),
    isAdmin && linkRow('#/club', 'Reports and settings', 'Fairness, rules, downloads, changes'));
}

function stage({ submitted_at: submitted, released_at: released }) {
  if (released) return 'Results released';
  return submitted ? 'Submitted, not released' : 'Not submitted yet';
}

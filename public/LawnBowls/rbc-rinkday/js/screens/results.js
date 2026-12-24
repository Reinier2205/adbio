import { el } from '../dom.js';
import { icon } from '../icons.js';
import { releaseSession } from '../sessions.js';
import { photoBox } from '../ui/photo-box.js';
import { showReleaseMoment } from '../ui/release-moment.js';
import { teamPair, teamPositions } from '../ui/score-form.js';
import { sessionPage } from '../ui/session-page.js';
import { problem, whileBusy } from '../ui/states.js';
import { bonusText, fixAddress, isCounted, playersIn, resultText, waitsForDraw, whyNotCounted, winningRinks } from '../words.js';

// The convenor sees this as soon as scores are in. Members see it once it is released.
export function resultsScreen({ params: [id], person, expired }) {
  const isAdmin = person.role === 'admin';
  return sessionPage({ id, title: 'Results', back: isAdmin ? undefined : null, expired, draw: (session, show) => draw(session, show, isAdmin) });
}

function draw(session, show, isAdmin) {
  const names = session.team_names;
  const ranked = session.rinks.filter(isCounted).sort((a, b) => a.session_rank - b.session_rank);
  const left = session.rinks.filter((rink) => !isCounted(rink));
  const path = (step) => `#/sessions/${session.id}/${step}`;
  if (!ranked.length) {
    const stuck = left.find(waitsForDraw);
    return [
      el('p', {}, stuck ? 'The scores are saved, but no rink counts yet. The list shows what is missing.'
        : 'There are no results yet. A rink appears here as soon as both its scores are in.'),
      isAdmin && (stuck ? el('a', { class: 'button', href: fixAddress(session, stuck) }, `Complete the draw for rink ${stuck.code}`)
        : el('a', { class: 'button', href: path('scores') }, 'Enter the scores')),
      stuck && notCounted(),
    ];
  }

  const message = el('div');
  const setReleased = (released) => async ({ currentTarget }) => {
    message.replaceChildren();
    try {
      let latest;
      await whileBusy(currentTarget, 'Saving…', async () => { latest = await releaseSession(session.id, released); });
      if (released) showReleaseMoment(latest);
      show(latest);
    } catch (error) {
      message.replaceChildren(problem(error));
    }
  };

  return [
    winner(session),
    message,
    isAdmin && nextAction(),
    el('section', { class: 'stack' },
      el('h2', {}, 'All rinks, biggest margin first'),
      el('ol', { class: 'ranking' }, ...ranked.map((rink) => el('li', { class: 'rank' },
        el('p', { class: 'rank-number' }, el('span', { class: 'visually-hidden' }, 'Place '), String(rink.session_rank)),
        el('details', { class: 'row-main', ontoggle: ({ target }) => showPhoto(target, rink) },
          el('summary', {},
            el('span', { class: 'row-main' },
              el('span', { class: 'strong' }, `Rink ${rink.code}. ${resultText(rink, names)}`),
              el('span', {}, `${names.teal} ${rink.adjusted_teal}, ${names.gold} ${rink.adjusted_gold}`),
              rink.bonus_shots > 0 && el('span', { class: 'soft' }, `Includes ${bonusText(rink, names)}`)),
            icon('forward')),
          teamPair(names, (team) => [teamPositions(rink, team, session.game_type)])))))),
    left.length > 0 && notCounted(),
  ];

  // The database only hands a photo to an admin or a skip of that rink. For anyone else nothing appears.
  function showPhoto(details, rink) {
    if (details.open && !details.querySelector('.rank-photo')) details.append(el('div', { class: 'rank-photo' }, photoBox(rink, false).node));
  }

  function notCounted() {
    return el('section', { class: 'stack' },
      el('h2', {}, 'Not counted'),
      el('ul', { class: 'group' }, ...left.map((rink) => el('li', {}, el(isAdmin ? 'a' : 'div', { class: 'row', href: isAdmin && fixAddress(session, rink) },
        el('p', { class: 'row-title row-code' }, rink.code), el('p', { class: 'row-main' }, whyNotCounted(rink, names)))))));
  }

  function nextAction() {
    if (!session.submitted_at) return el('a', { class: 'button', href: path('handicaps') }, 'Check handicaps and submit');
    if (!session.released_at) return el('button', { class: 'button', type: 'button', onclick: setReleased(true) }, 'Release the results');
    return el('div', { class: 'stack' },
      el('p', { class: 'note' }, 'Released. Members can see the results and the new handicaps.'),
      el('a', { class: 'button', href: path('results/share') }, 'Share the results'),
      el('button', { class: 'button button-quiet', type: 'button', onclick: setReleased(false) }, 'Hide the results again'));
  }
}

function winner(session) {
  const rinks = winningRinks(session);
  if (!rinks.length) return el('p', { class: 'outcome' }, 'No winner. Every rink was a draw.');
  return el('section', { class: 'winner' },
    el('h2', {}, rinks.length > 1 ? 'Joint winners' : 'Session winner'),
    ...rinks.map((rink) => el('div', {},
      el('p', { class: 'outcome' }, `${session.team_names[rink.winner]}, rink ${rink.code}`),
      el('p', {}, playersIn(rink, rink.winner).map(({ name }) => name).join(', ')),
      el('p', { class: 'soft' }, `Won by ${rink.margin}`))));
}

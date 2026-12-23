import { el } from '../dom.js';
import { releaseSession } from '../sessions.js';
import { showReleaseMoment } from '../ui/release-moment.js';
import { sessionPage } from '../ui/session-page.js';
import { problem, whileBusy } from '../ui/states.js';
import { bonusText, fixAddress, isCounted, playersIn, resultText, whyNotCounted, winningRinks } from '../words.js';

export function resultsScreen({ params: [id], expired }) {
  return sessionPage({ id, title: 'Results', expired, draw });
}

function draw(session, show) {
  const names = session.team_names;
  const ranked = session.rinks.filter(isCounted).sort((a, b) => a.session_rank - b.session_rank);
  const left = session.rinks.filter((rink) => !isCounted(rink));
  const path = (step) => `#/sessions/${session.id}/${step}`;
  if (!ranked.length) {
    return [
      el('p', {}, 'There are no results yet. A rink appears here as soon as both its scores are in.'),
      el('a', { class: 'button', href: path('scores') }, 'Enter the scores'),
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
    nextAction(),
    el('section', { class: 'stack' },
      el('h2', {}, 'All rinks, biggest margin first'),
      el('ol', { class: 'ranking' }, ...ranked.map((rink) => el('li', { class: 'rank' },
        el('p', { class: 'rank-number' }, el('span', { class: 'visually-hidden' }, 'Place '), String(rink.session_rank)),
        el('div', { class: 'row-main' },
          el('p', { class: 'strong' }, `Rink ${rink.code}. ${resultText(rink, names)}`),
          el('p', {}, `${names.teal} ${rink.adjusted_teal}, ${names.gold} ${rink.adjusted_gold}`),
          rink.bonus_shots > 0 && el('p', { class: 'soft' }, `Includes ${bonusText(rink, names)}`)))))),
    left.length > 0 && el('section', { class: 'stack' },
      el('h2', {}, 'Not counted'),
      el('ul', { class: 'group' }, ...left.map((rink) => el('li', {}, el('a', { class: 'row', href: fixAddress(session, rink) },
        el('p', { class: 'row-title row-code' }, rink.code), el('p', { class: 'row-main' }, whyNotCounted(rink, names))))))),
  ];

  function nextAction() {
    if (!session.submitted_at) return el('a', { class: 'button', href: path('handicaps') }, 'Check handicaps and submit');
    if (!session.released_at) return el('button', { class: 'button', type: 'button', onclick: setReleased(true) }, 'Release the results');
    return el('div', { class: 'stack' },
      el('p', { class: 'note' }, 'Released. Members can see the results and the new handicaps.'),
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

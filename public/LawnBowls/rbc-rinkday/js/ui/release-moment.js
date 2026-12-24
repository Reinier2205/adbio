import { el } from '../dom.js';
import { icon } from '../icons.js';
import { playersIn, winningRinks } from '../words.js';

// The winning bowl rolls up to the jack, then the names appear. A tap skips to the end.
export function showReleaseMoment(session) {
  const winners = winningRinks(session);
  if (!winners.length) return;
  const close = () => moment.close();
  const skip = () => moment.getAnimations({ subtree: true }).forEach((animation) => animation.finish());

  const moment = el('dialog', { class: 'moment', 'aria-label': 'Session winner', onclose: () => moment.remove(), onclick: skip },
    el('div', { class: 'moment-green', 'aria-hidden': 'true' },
      el('div', { class: 'moment-bowl' }, icon('bowl')), el('div', { class: 'moment-jack' })),
    el('div', { class: 'moment-words stack' },
      el('p', { class: 'strong' }, winners.length > 1 ? 'Joint session winners' : 'Session winner'),
      ...winners.map((rink) => el('div', {},
        el('p', { class: 'moment-team' }, `${session.team_names[rink.winner]}, rink ${rink.code}`),
        el('p', {}, playersIn(rink, rink.winner).map(({ name }) => name).join(', ')))),
      el('p', { class: 'soft' }, 'Members can now see the results.')),
    el('button', { class: 'button', type: 'button', onclick: close }, 'Done'));
  document.body.append(moment);
  moment.showModal();
}

import { signInWithGoogle } from '../account.js';
import { config } from '../config.js';
import { el } from '../dom.js';
import { features } from '../guides.js';
import { icon } from '../icons.js';
import { pointList } from '../ui/points.js';
import { rollingBowl } from '../ui/rolling-bowl.js';
import { problem, whileBusy } from '../ui/states.js';

export function signInScreen({ error }) {
  const message = el('div', {}, ...(error ? [problem(error)] : []));

  async function signIn({ currentTarget }) {
    message.replaceChildren();
    try {
      await whileBusy(currentTarget, 'Opening Google…', signInWithGoogle);
    } catch (failure) {
      message.replaceChildren(problem(failure));
    }
  }

  return {
    title: 'Sign in',
    node: el('div', { class: 'page' },
      rollingBowl(),
      el('div', { class: 'stack' },
        el('h1', { tabindex: '-1' }, config.appName),
        el('p', { class: 'lead' }, 'Our bowls club’s app for rink days.')),
      pointList(features),
      message,
      el('button', { class: 'button button-plain button-google', type: 'button', onclick: signIn },
        icon('google'), 'Sign in with Google'),
      el('p', { class: 'soft' }, 'For club members. The first time you sign in, the convenor checks your name before you can see anything.'),
      el('div', {},
        el('a', { class: 'button button-quiet', href: '#/help' }, 'See how it works'),
        el('a', { class: 'button button-quiet', href: 'privacy.html' }, 'What we keep about you'))),
  };
}

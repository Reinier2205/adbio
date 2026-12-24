import { claimName } from '../account.js';
import { el } from '../dom.js';
import { icon } from '../icons.js';
import { segmented } from '../ui/segmented.js';
import { problem, whileBusy } from '../ui/states.js';

export function waitingScreen({ person, reload, leave }) {
  const page = el('div', { class: 'page page-centred' });
  const otherWays = () => el('div', { class: 'stack' },
    person.test_player && el('a', { class: 'button button-plain', href: '#/test' }, 'Switch test role'),
    el('a', { class: 'button button-quiet', href: '#/help' }, 'How to use the app'),
    el('button', { class: 'button button-quiet', type: 'button', onclick: leave }, 'Sign out'));

  function askForName() {
    let isPlayer = person.claims_player ?? true;
    const message = el('div');
    const name = el('input', {
      class: 'input', type: 'text', autocomplete: 'name', autocapitalize: 'words', maxlength: '80',
      value: person.claimed_name ?? person.display_name ?? '',
    });
    const send = el('button', { class: 'button', type: 'submit' }, 'Send to the convenor');

    async function submit(event) {
      event.preventDefault();
      message.replaceChildren();
      if (name.value.trim().length < 2) {
        message.replaceChildren(problem({ message: 'Please type your name and surname.' }));
        name.focus();
        return;
      }
      try {
        await whileBusy(send, 'Sending…', () => claimName(name.value, isPlayer));
        person.claimed_name = name.value.trim();
        person.claims_player = isPlayer;
        confirmSent();
      } catch (error) {
        message.replaceChildren(problem(error));
      }
    }

    page.replaceChildren(
      el('div', { class: 'stack' },
        el('h1', { tabindex: '-1' }, 'Tell us who you are'),
        el('p', { class: 'soft' }, `You are signed in as ${person.email}. The convenor needs your name to let you in.`)),
      el('form', { class: 'form', novalidate: true, onsubmit: submit },
        el('label', { class: 'field' }, el('span', {}, 'Your name and surname'), name),
        segmented({
          label: 'Are you on the club’s player list?', name: 'on-list', showLabel: true,
          options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }],
          value: isPlayer ? 'yes' : 'no',
          onchange: (value) => { isPlayer = value === 'yes'; },
        }),
        message,
        send),
      otherWays());
  }

  function confirmSent() {
    const status = el('p', { class: 'soft', role: 'status' });
    async function checkAgain({ currentTarget }) {
      status.replaceChildren();
      try {
        await whileBusy(currentTarget, 'Checking…', reload);
        status.textContent = 'Not yet. The convenor still has to approve you.';
      } catch (error) {
        status.textContent = error.message;
      }
    }
    const heading = el('h1', { tabindex: '-1' }, 'Your name has been sent');
    page.replaceChildren(
      icon('tick'),
      el('div', { class: 'stack' },
        heading,
        el('p', {}, `The convenor will look for ${person.claimed_name} and let you in. You can close the app and come back later.`)),
      el('button', { class: 'button', type: 'button', onclick: checkAgain }, 'Check again'),
      status,
      el('button', { class: 'button button-plain', type: 'button', onclick: askForName }, 'Change my name'),
      otherWays());
    heading.focus();
  }

  if (person.claimed_name) confirmSent();
  else askForName();
  return { title: 'Waiting for approval', node: page };
}

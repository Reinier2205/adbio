import { el } from '../dom.js';
import { problem, whileBusy } from './states.js';

// A panel over the page: from the bottom on a phone, in the middle on a laptop.
// "action" is the main button. The sheet closes when run() succeeds and explains itself when it fails.
export function openSheet({ title, content = [], action, busyText = 'Saving…', run, others = [] }) {
  const message = el('div');
  const main = el('button', { class: 'button', type: 'submit' }, action);
  const close = () => sheet.close();

  async function attempt(button, task) {
    message.replaceChildren();
    try {
      await whileBusy(button, busyText, task);
      close();
    } catch (error) {
      message.replaceChildren(problem(error));
    }
  }

  const sheet = el('dialog', { class: 'sheet', 'aria-label': title, onclose: () => sheet.remove() },
    el('form', { class: 'form', novalidate: true, onsubmit: (event) => { event.preventDefault(); attempt(main, run); } },
      el('h2', { class: 'sheet-title' }, title),
      ...content,
      message,
      el('div', { class: 'stack' },
        main,
        ...others.map(({ label, run: task }) => el('button', {
          class: 'button button-plain', type: 'button', onclick: ({ currentTarget }) => attempt(currentTarget, task),
        }, label)),
        el('button', { class: 'button button-quiet', type: 'button', onclick: close }, 'Cancel'))));
  document.body.append(sheet);
  sheet.showModal();
}

import { el } from '../dom.js';

export const loadingMessage = (text) => el('p', { class: 'loading', role: 'status' }, text);

// Scrolls itself into view, because it often appears below what someone just tapped.
export function problem(error, retry) {
  const box = el('div', { class: 'problem', role: 'alert' },
    el('p', {}, error.message),
    retry && el('button', { class: 'button button-plain', type: 'button', onclick: retry }, 'Try again'));
  requestAnimationFrame(() => box.scrollIntoView({ block: 'nearest' }));
  return box;
}

// Runs a task from a button: shows it is busy, ignores extra taps, and restores it if the task fails.
export async function whileBusy(button, busyText, task) {
  if (button.getAttribute('aria-disabled') === 'true') return;
  const content = [...button.childNodes];
  button.setAttribute('aria-disabled', 'true');
  button.replaceChildren(busyText);
  try {
    await task();
  } finally {
    button.removeAttribute('aria-disabled');
    button.replaceChildren(...content);
  }
}

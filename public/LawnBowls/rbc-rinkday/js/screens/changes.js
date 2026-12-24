import { momentsOf } from '../change-words.js';
import { el } from '../dom.js';
import { icon } from '../icons.js';
import { loadChanges } from '../reports.js';
import { loadSettings } from '../settings.js';
import { loadingPage } from '../ui/loading-page.js';
import { problem, whileBusy } from '../ui/states.js';
import { momentOf } from '../words.js';

const SHOWN_AT_FIRST = 3;

export function changesScreen({ expired }) {
  return loadingPage({
    title: 'What changed', about: 'Newest first', expired,
    load: () => Promise.all([loadChanges(), loadSettings()]),
    draw: ([entries, { team_names: names }]) => log(entries, names),
  });
}

function log(entries, names) {
  if (!entries.length) return [el('p', {}, 'Nothing has changed yet.')];
  const list = el('ol', { class: 'changes' }, ...rows(entries));
  const message = el('div');
  let oldest = entries.at(-1).at;
  const older = el('button', { class: 'button button-plain', type: 'button', onclick: showOlder }, 'Show older changes');

  function rows(some) {
    return momentsOf(some, names).map(({ at, who, lines }) => el('li', { class: 'moment-row' },
      el('p', { class: 'soft' }, `${who ?? 'The app'}, ${momentOf(at)}`),
      ...lines.slice(0, SHOWN_AT_FIRST).map((line) => el('p', {}, line)),
      lines.length > SHOWN_AT_FIRST && el('details', {},
        el('summary', {}, `${lines.length - SHOWN_AT_FIRST} more`, icon('forward')),
        ...lines.slice(SHOWN_AT_FIRST).map((line) => el('p', {}, line)))));
  }

  async function showOlder() {
    message.replaceChildren();
    try {
      await whileBusy(older, 'Loading…', async () => {
        const more = await loadChanges(oldest);
        if (more.length) {
          list.append(...rows(more));
          oldest = more.at(-1).at;
        } else older.replaceWith(el('p', { class: 'soft' }, 'That is everything.'));
      });
    } catch (error) {
      message.replaceChildren(problem(error));
    }
  }

  return [list, message, older];
}

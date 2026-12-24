import { el } from '../dom.js';
import { forgetSession } from '../sessions.js';
import { loadSettings, saveClub } from '../settings.js';
import { dropdown, field, textInput } from '../ui/fields.js';
import { loadingPage } from '../ui/loading-page.js';
import { showSaved } from '../ui/saved.js';
import { problem, whileBusy } from '../ui/states.js';

const MOST_RINKS = 12;

export function greensScreen({ expired }) {
  return loadingPage({ title: 'Greens and teams', expired, load: loadSettings, draw: (settings) => [form(settings)] });
}

function form({ greens, team_names: names }) {
  const choices = Array.from({ length: MOST_RINKS }, (_, i) => ({ value: i + 1, label: String(i + 1) }));
  const rinks = new Map(greens.map((green) => [green.code, dropdown({ options: choices, value: green.rinks })]));
  const teal = textInput({ maxlength: '12', value: names.teal });
  const gold = textInput({ maxlength: '12', value: names.gold });
  const message = el('div');
  const save = el('button', { class: 'button', type: 'submit' }, 'Save');

  async function submit(event) {
    event.preventDefault();
    message.replaceChildren();
    try {
      await whileBusy(save, 'Saving…', () => saveClub({
        teal: teal.value, gold: gold.value, rinks: Object.fromEntries([...rinks].map(([code, choice]) => [code, Number(choice.value)])),
      }));
      forgetSession(); // It holds the old team names.
      showSaved('Saved');
      location.replace('#/club');
    } catch (error) {
      message.replaceChildren(problem({ message: `The changes are not saved. ${error.message}` }, error.refused ? undefined : () => save.click()));
    }
  }

  return el('form', { class: 'form', novalidate: true, onsubmit: submit },
    ...[...rinks].map(([code, choice]) => field(`Rinks on green ${code}`, choice)),
    field('Name of the team shown in teal', teal),
    field('Name of the team shown in gold', gold, 'Old results show the new names too.'),
    message,
    save);
}

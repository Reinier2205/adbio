import { el } from '../dom.js';
import { loadRules, saveRules } from '../settings.js';
import { loadingPage } from '../ui/loading-page.js';
import { readRules, ruleInputs } from '../ui/rule-fields.js';
import { showSaved } from '../ui/saved.js';
import { segmented } from '../ui/segmented.js';
import { problem, whileBusy } from '../ui/states.js';

export function rulesScreen({ expired }) {
  return loadingPage({ title: 'Rules', about: 'Bonus shots and handicap moves', expired, load: loadRules, draw: (rules) => [form(rules)] });
}

function form(rules) {
  const inputs = ruleInputs(rules, ['divisor', 'mostBonus', 'step', 'mostMove']);
  const chosen = { newPlayersFaster: rules.new_player_on, slowerRise: rules.rise_multiplier < 1 };
  const message = el('div');
  const save = el('button', { class: 'button', type: 'submit' }, 'Save the rules');

  const onOff = (label, name) => segmented({
    label, name, showLabel: true, options: [{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }], value: chosen[name] ? 'on' : 'off',
    onchange: (value) => { chosen[name] = value === 'on'; },
  });

  async function submit(event) {
    event.preventDefault();
    message.replaceChildren();
    const { numbers, wrong } = readRules(inputs);
    if (wrong) {
      message.replaceChildren(problem(wrong));
      return;
    }
    try {
      await whileBusy(save, 'Saving…', () => saveRules({ ...numbers, ...chosen }));
      showSaved('Rules saved');
      location.replace('#/club');
    } catch (error) {
      message.replaceChildren(problem({ message: `The rules are not saved. ${error.message}` }, error.refused ? undefined : () => save.click()));
    }
  }

  return el('form', { class: 'form', novalidate: true, onsubmit: submit },
    el('p', { class: 'note' }, 'New rules count for sessions you make from now on. Sessions that exist keep the rules they were made with.'),
    ...Object.values(inputs).map(({ node }) => node),
    onOff(`New players move faster: ${rules.new_player_step} for each shot in their first ${rules.new_player_games} games`, 'newPlayersFaster'),
    onOff('Handicaps go up at half the speed they go down', 'slowerRise'),
    message,
    save);
}

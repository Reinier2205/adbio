import { field, readNumber, textInput } from './fields.js';

// The numbers in the rules that can be changed. "column" is where the database keeps each one.
const NUMBERS = {
  divisor: { column: 'bonus_divisor', label: 'Divide the gap in team handicaps by', hint: 'A gap of 12 divided by 2 gives 6 bonus shots.' },
  mostBonus: { column: 'bonus_cap', label: 'Most bonus shots in a game', whole: true },
  step: { column: 'step_per_shot', label: 'Handicap move for each shot', hint: 'With 0.1, winning by 3 moves a handicap by 0.3.' },
  mostMove: { column: 'session_cap', label: 'Biggest handicap move in one session' },
};

export function ruleInputs(rules, names) {
  return Object.fromEntries(names.map((name) => {
    const { column, label, hint } = NUMBERS[name];
    const input = textInput({ inputmode: 'decimal', maxlength: '5', value: String(rules[column]) });
    return [name, { input, label, node: field(label, input, hint) }];
  }));
}

// Returns { numbers }, or { wrong } with a message when one is not a number. The database checks the limits.
export function readRules(inputs) {
  const numbers = {};
  for (const [name, { input, label }] of Object.entries(inputs)) {
    numbers[name] = readNumber(input);
    const { whole } = NUMBERS[name];
    if (whole ? !Number.isInteger(numbers[name]) : !Number.isFinite(numbers[name])) {
      input.focus();
      return { wrong: { message: `Please type a ${whole ? 'whole number' : 'number'} for “${label}”.` } };
    }
  }
  return { numbers };
}

import { el } from '../dom.js';

export function field(label, control, hint) {
  return el('label', { class: 'field' }, el('span', {}, label), control, hint && el('span', { class: 'hint' }, hint));
}

export const textInput = (props) => el('input', { class: 'input', type: 'text', autocomplete: 'off', ...props });

export function dropdown({ options, value, ...props }) {
  return el('select', { class: 'input', ...props }, ...options.map((option) => el('option', {
    value: option.value, selected: option.value === value,
  }, option.label)));
}

// "7,5" and "7.5" both mean seven and a half. Returns null for an empty box and NaN for anything else.
export function readNumber(input) {
  const typed = input.value.trim().replace(',', '.');
  if (!typed) return null;
  return /^\d+(\.\d+)?$/.test(typed) ? Number(typed) : NaN;
}

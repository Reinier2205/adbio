import { el } from '../dom.js';

// A row of choices where one is always picked. Built on radio buttons, so arrow keys work.
export function segmented({ label, name, options, value, onchange, showLabel = false }) {
  return el('fieldset', {},
    el('legend', { class: showLabel ? undefined : 'visually-hidden' }, label),
    el('div', { class: 'segmented' }, ...options.map((option) => el('label', {},
      el('input', {
        type: 'radio', name, value: option.value, checked: option.value === value,
        onchange: () => onchange(option.value),
      }),
      el('span', {}, option.label),
    ))));
}

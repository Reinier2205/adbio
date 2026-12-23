import { el } from '../dom.js';
import { icon } from '../icons.js';
import { bestMatches } from '../players.js';
import { oneDecimal } from '../words.js';

let made = 0;

// Type to search, Enter or tap to choose.
// candidates() lists every player as { ...player, taken } where taken says why they cannot be chosen, such as "On rink A3".
// visitors: false leaves out the offer to add a typed name as a visitor.
// onpick gets { player }, { visitor: 'typed name' } or null when the box was emptied.
// onnext runs when Enter is pressed without changing anything.
export function picker({ label, candidates, visitors = true, onpick, onnext }) {
  const listId = `picker-${++made}`;
  let chosen = '';
  let options = [];
  let active = -1;

  const list = el('ul', { class: 'picker-list', id: listId, role: 'listbox', 'aria-label': label, hidden: true });
  const input = el('input', {
    class: 'input', type: 'text', role: 'combobox', 'aria-label': label, 'aria-controls': listId, 'aria-expanded': 'false',
    'aria-autocomplete': 'list', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'next',
    onfocus: () => input.select(), onclick: open, oninput: open, onkeydown: press, onblur: () => { close(); input.value = chosen; },
  });
  const clear = el('button', {
    class: 'picker-clear', type: 'button', tabindex: '-1', 'aria-label': `Clear ${label}`, hidden: true, onclick: () => choose(null),
  }, icon('clear'));

  function open() {
    const typed = input.value === chosen ? '' : input.value.trim();
    const found = bestMatches(candidates(), typed);
    options = [
      ...found.filter(({ taken }) => !taken).map((player) => ({ player })),
      ...(typed ? found.filter(({ taken }) => taken).map((player) => ({ player, taken: player.taken })) : []),
      ...(visitors && typed.length > 1 ? [{ visitor: typed }] : []),
    ];
    list.replaceChildren(...options.map((option, i) => el('li', {
      class: 'picker-option', id: `${listId}-${i}`, role: 'option', 'aria-selected': 'false', 'aria-disabled': option.taken ? 'true' : undefined,
      // Keeps the cursor in the box, so the tap is not lost when it would otherwise close the list.
      onmousedown: (event) => event.preventDefault(),
      onclick: () => pick(i),
    }, ...describe(option))));
    list.hidden = !options.length;
    input.setAttribute('aria-expanded', String(!list.hidden));
    // A visitor is never the ready choice, or a spelling mistake plus Enter would create one.
    highlight(typed && options[0]?.player && !options[0].taken ? 0 : -1);
    list.scrollTop = 0;
  }

  function close() {
    list.hidden = true;
    options = [];
    active = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function highlight(index) {
    list.children[active]?.setAttribute('aria-selected', 'false');
    active = index;
    const node = list.children[active];
    if (!node) return input.removeAttribute('aria-activedescendant');
    node.setAttribute('aria-selected', 'true');
    node.scrollIntoView({ block: 'nearest' });
    input.setAttribute('aria-activedescendant', node.id);
  }

  function press(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (list.hidden) return open();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      highlight((active + step + options.length) % options.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (active >= 0) pick(active);
      else if (!input.value.trim() && chosen) choose(null);
      else if (input.value === chosen) onnext();
    } else if (event.key === 'Escape' && !list.hidden) {
      close();
      input.value = chosen;
      input.select();
    }
  }

  function pick(index) {
    const { taken, ...choice } = options[index];
    if (!taken) choose(choice);
  }

  function choose(choice) {
    close();
    onpick(choice);
  }

  return {
    node: el('div', { class: 'picker' }, input, clear, list),
    input,
    show(name) {
      const typing = document.activeElement === input && input.value !== chosen;
      chosen = name;
      if (!typing) input.value = name;
      input.title = name; // A long name can be cut short in a narrow column.
      clear.hidden = !name;
    },
  };
}

function describe({ player, visitor, taken }) {
  if (visitor) return [el('span', {}, `Add “${visitor}” as a visitor`)];
  return [
    el('span', { class: 'picker-name' }, player.name),
    el('span', { class: 'soft' }, taken ?? `${player.grade}, ${oneDecimal(player.handicap)}`),
  ];
}

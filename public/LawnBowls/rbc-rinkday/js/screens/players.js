import { el } from '../dom.js';
import { icon } from '../icons.js';
import { byName, findPlayers, loadPlayers } from '../players.js';
import { bar } from '../ui/bar.js';
import { segmented } from '../ui/segmented.js';
import { loadingMessage, problem } from '../ui/states.js';
import { oneDecimal, plural } from '../words.js';

export function playersScreen({ person, expired }) {
  const isAdmin = person.role === 'admin';
  let players = [];
  let removed = [];
  let order = 'name';

  const search = el('input', {
    class: 'input', type: 'search', placeholder: 'Find a name', 'aria-label': 'Find a player',
    autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search', oninput: showPlayers,
  });
  const clear = el('button', { class: 'search-clear', type: 'button', 'aria-label': 'Clear the search', onclick: clearSearch, hidden: true }, icon('clear'));
  const count = el('p', { class: 'soft', role: 'status' });
  const list = el('div');

  function clearSearch() {
    search.value = '';
    showPlayers();
    search.focus();
  }

  function showPlayers() {
    const typed = search.value.trim();
    const found = findPlayers(players, typed);
    clear.hidden = !typed;
    count.textContent = found.length ? `${plural(found.length, 'player')}. The number is the handicap.` : '';
    if (!found.length) {
      list.replaceChildren(el('p', { class: 'loading' }, `Nobody found for “${typed}”. Check the spelling or try part of the name.`));
    } else if (order === 'handicap') {
      list.replaceChildren(playerList(found.sort((a, b) => a.handicap - b.handicap || byName(a, b)), isAdmin));
    } else {
      const letters = [...new Set(found.map(({ name }) => name[0]))];
      list.replaceChildren(...letters.map((letter) => el('section', { class: 'register-group' },
        el('h2', { class: 'register-letter' }, letter),
        playerList(found.filter(({ name }) => name[0] === letter), isAdmin))));
    }
    const gone = findPlayers(removed, typed);
    if (gone.length) {
      list.append(el('section', { class: 'register-group' },
        el('h2', { class: 'register-letter' }, 'Removed players'), playerList(gone, isAdmin)));
    }
  }

  async function load() {
    count.textContent = '';
    list.replaceChildren(loadingMessage('Loading players…'));
    try {
      const everyone = await loadPlayers();
      players = everyone.filter(({ active }) => active);
      removed = everyone.filter(({ active }) => !active);
      showPlayers();
    } catch (error) {
      if (error.signedOut) expired(error);
      else list.replaceChildren(problem(error, load));
    }
  }

  load();
  return {
    title: 'Players',
    node: el('div', { class: 'page page-wide' },
      bar({ extra: el('div', { class: 'search', role: 'search' }, icon('search'), search, clear) }),
      el('div', { class: 'register-head' },
        el('div', {}, el('h1', { tabindex: '-1' }, 'Players'), count),
        segmented({
          label: 'Order', name: 'order',
          options: [{ value: 'name', label: 'By name' }, { value: 'handicap', label: 'By handicap' }],
          value: order, onchange: (value) => { order = value; showPlayers(); },
        }),
        isAdmin && el('a', { class: 'button button-plain', href: '#/players/new' }, 'Add a player')),
      list),
  };
}

function playerList(players, isAdmin) {
  return el('ul', { class: 'players' }, ...players.map((player) => {
    const details = [
      el('div', {}, el('p', { class: 'player-name' }, player.name), el('p', { class: 'soft' }, player.grade)),
      el('p', { class: 'player-handicap' }, el('span', { class: 'visually-hidden' }, 'Handicap '), oneDecimal(player.handicap)),
    ];
    return el('li', { class: isAdmin ? undefined : 'player' },
      ...(isAdmin ? [el('a', { class: 'player', href: `#/players/${player.id}` }, ...details)] : details));
  }));
}

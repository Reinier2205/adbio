import { request } from './backend.js';

let loading;

// Loaded once and shared, so opening the list after the home screen is instant.
export function loadPlayers() {
  loading ??= request((db) => db
    .from('rbc_players')
    .select('id, name, grade, handicap')
    .eq('active', true))
    .then((players) => players.sort(byName))
    .catch((error) => { loading = undefined; throw error; });
  return loading;
}

export const byName = (a, b) => a.name.localeCompare(b.name);

export function forgetPlayers() {
  loading = undefined;
}

// "oconnell" finds O’Connell, "morne" finds Mornè, and words can be in any order.
export function findPlayers(players, typed) {
  const words = typed.split(/\s+/).map(simplify).filter(Boolean);
  return players.filter(({ name }) => words.every((word) => simplify(name).includes(word)));
}

function simplify(text) {
  return text.normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

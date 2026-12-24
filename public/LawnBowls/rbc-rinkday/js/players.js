import { request } from './backend.js';

export const GRADES = ['Lead', 'Lead+', '2nd', '2nd+', '3rd', '3rd+', 'Skip'];

const FRESH_FOR = 60_000;
let loading;
let loadedAt = 0;

// Shared for a minute, so opening the list after the home screen is instant.
// After that it is loaded again, because an app can stay open for days while someone else changes the list.
// Admins also get players who were removed, with active set to false.
export function loadPlayers() {
  if (Date.now() - loadedAt > FRESH_FOR) {
    loading = undefined;
    loadedAt = Date.now();
  }
  loading ??= request((db) => db.rpc('rbc_list_players'))
    .then((players) => players.sort(byName))
    .catch((error) => { loading = undefined; throw error; });
  return loading;
}

export const byName = (a, b) => a.name.localeCompare(b.name);

export function forgetPlayers() {
  loading = undefined;
}

export async function savePlayer({ id, name, grade, handicap, reason }) {
  await request((db) => db.rpc('rbc_save_player', {
    at_player: id ?? null, new_name: name, new_grade: grade, new_handicap: handicap ?? null, change_reason: reason ?? null,
  }));
  forgetPlayers();
}

export async function setPlayerActive(id, active) {
  await request((db) => db.rpc('rbc_set_player_active', { at_player: id, is_active: active }));
  forgetPlayers();
}

export async function deletePlayer(id) {
  await request((db) => db.rpc('rbc_delete_player', { at_player: id }));
  forgetPlayers();
}

// One player's games and handicap changes, or null when the player is gone.
export const loadProfile = (id) => request((db) => db.rpc('rbc_player_profile', { at_player: id }));

export const sameName = (a, b) => simplify(a) === simplify(b);

// "oconnell" finds O’Connell, "morne" finds Mornè, and words can be in any order.
export function findPlayers(players, typed) {
  const words = typed.split(/\s+/).map(simplify).filter(Boolean);
  return players.filter(({ name }) => words.every((word) => simplify(name).includes(word)));
}

// The same search with the likeliest name first, because Enter picks the first one.
// Each group keeps the order the players came in.
export function bestMatches(players, typed) {
  const wanted = simplify(typed);
  const distance = ({ name }) => {
    if (simplify(name).startsWith(wanted)) return 0;
    return name.split(/\s+/).some((word) => simplify(word).startsWith(wanted)) ? 1 : 2;
  };
  const likely = [[], [], []];
  for (const player of findPlayers(players, typed)) likely[distance(player)].push(player);
  return likely.flat();
}

const simplified = new Map(); // Every keystroke compares every name, so each is worked out once.

function simplify(text) {
  if (!simplified.has(text)) simplified.set(text, text.normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''));
  return simplified.get(text);
}

// Loading and changing sessions. Every change returns the whole session as the database now sees it,
// so the screens never calculate a total, a bonus or a handicap themselves.
import { request } from './backend.js';
import { forgetPlayers } from './players.js';
import { settled } from './save-queue.js';

let held = null;

export const heldSession = (id) => (held?.id === id ? held : null);

export function forgetSession() {
  held = null;
}

export function listSessions() {
  return request((db) => db
    .from('rbc_sessions')
    .select('id, date, period, title, game_type, ends, submitted_at, released_at')
    .is('deleted_at', null));
}

export async function loadGreens() {
  const [{ value }] = await request((db) => db.from('rbc_settings').select('value').eq('key', 'greens'));
  return value;
}

export async function loadSession(id) {
  await settled();
  return keep(await request((db) => db.rpc('rbc_get_session', { at_session: id })));
}

export const saveSession = (id, { date, period, title, gameType, ends, rinks }) => change('rbc_save_session', {
  at_session: id, play_date: date, play_period: period, session_title: title,
  kind: gameType, end_count: ends, rink_codes: rinks,
});
export const setSlot = (rinkId, team, slot, { playerId = null, visitor = null, visitorPlaysOff = null }) => change('rbc_set_slot', {
  at_rink: rinkId, at_team: team, at_slot: slot, new_player: playerId, visitor, visitor_plays_off: visitorPlaysOff,
});
export const refreshHandicaps = (id) => change('rbc_refresh_handicaps', { at_session: id });
export const setCountAnyway = (rinkId, count) => change('rbc_set_count_anyway', { at_rink: rinkId, should_count: count });
export const setScores = (rinkId, teal, gold) => change('rbc_set_scores', { at_rink: rinkId, teal, gold });
export const setMove = (id, playerId, move, reason) => change('rbc_set_move', {
  at_session: id, at_player: playerId, new_move: move, move_reason: reason,
});
export const submitSession = (id) => change('rbc_submit_session', { at_session: id });
export const releaseSession = (id, released) => change('rbc_release_session', { at_session: id, is_released: released });

export async function deleteSession(id) {
  await request((db) => db.rpc('rbc_delete_session', { at_session: id }));
  forgetSession();
  forgetPlayers();
}

async function change(name, args) {
  return keep(await request((db) => db.rpc(name, args)));
}

function keep(session) {
  held = session;
  if (session.submitted_at) forgetPlayers(); // Their handicaps may just have moved.
  return session;
}

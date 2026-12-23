// The signed-in person's own rink in each session that is not released yet.
import { request } from './backend.js';
import { byTime } from './words.js';

let held = [];

export const heldRink = (sessionId) => held.find(({ id }) => id === sessionId) ?? null;

export function forgetMyRinks() {
  held = [];
}

export async function loadMyRinks() {
  held = (await request((db) => db.rpc('rbc_my_rinks'))).sort(byTime);
  return held;
}

export async function setMyScore(rinkId, teal, gold) {
  const latest = await request((db) => db.rpc('rbc_set_my_score', { at_rink: rinkId, teal, gold }));
  held = held.map((session) => (session.id === latest.id ? latest : session));
  return latest;
}

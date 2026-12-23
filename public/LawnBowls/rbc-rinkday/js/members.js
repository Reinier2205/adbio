// People who sign in: who is waiting, who is approved, and which player each one is.
import { request } from './backend.js';
import { findPlayers, sameName } from './players.js';

export function listMembers() {
  return request((db) => db
    .from('rbc_profiles')
    .select('user_id, email, display_name, role, approved, player_id, claimed_name, claims_player, created_at'));
}

export const saveMember = (userId, playerId, role) => request((db) => db.rpc('rbc_save_member', {
  at_user: userId, link_player: playerId, new_role: role,
}));

export const removeMember = (userId) => request((db) => db.rpc('rbc_remove_member', { at_user: userId }));

export const nameOf = (member) => member.claimed_name ?? member.display_name ?? member.email;

// The one player with exactly the name this person typed, if nobody else is linked to them.
export function likelyPlayer(member, players, members) {
  if (!member.claimed_name || !member.claims_player) return null;
  const matches = findPlayers(players, member.claimed_name)
    .filter((player) => player.active && sameName(player.name, member.claimed_name));
  const [player] = matches;
  return matches.length === 1 && !members.some(({ player_id: id }) => id === player.id) ? player : null;
}

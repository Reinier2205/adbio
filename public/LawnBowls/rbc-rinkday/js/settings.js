// The club's settings, and the rules for new sessions.
import { request } from './backend.js';

// { team_names: { teal, gold }, greens: [{ code, rinks }] }
export async function loadSettings() {
  const rows = await request((db) => db.from('rbc_settings').select('key, value'));
  return Object.fromEntries(rows.map(({ key, value }) => [key, value]));
}

export const saveClub = ({ teal, gold, rinks }) => request((db) => db.rpc('rbc_save_club', {
  teal_name: teal, gold_name: gold, rinks,
}));

export async function loadRules() {
  const all = await request((db) => db.from('rbc_rule_sets')
    .select('effective_from, bonus_divisor, bonus_cap, step_per_shot, session_cap, new_player_on, new_player_games, new_player_step, rise_multiplier'));
  return all.reduce((latest, rules) => (new Date(rules.effective_from) > new Date(latest.effective_from) ? rules : latest));
}

export const saveRules = ({ divisor, mostBonus, step, mostMove, newPlayersFaster, slowerRise }) => request((db) => db.rpc('rbc_save_rules', {
  divisor, most_bonus: mostBonus, step, most_move: mostMove, new_players_faster: newPlayersFaster, slower_rise: slowerRise,
}));

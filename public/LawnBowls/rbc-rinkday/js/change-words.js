// The change log in plain words. An entry comes from the database: who, action, entity, and what differs as old and new.
import { moveText, oneDecimal, positionsIn, sessionName } from './words.js';

const FIELDS = { date: 'date', period: 'time of day', title: 'title', game_type: 'game type', ends: 'number of ends' };
const SETTINGS = { team_names: 'team names', greens: 'rinks on each green' };
const has = (entry, field) => field in entry.new;

const SENTENCES = {
  rbc_sessions(entry) {
    const session = `the session of ${sessionName(entry.row)}`;
    if (entry.action === 'insert') return `Made ${session}`;
    if (has(entry, 'deleted_at')) return `Deleted ${session}`;
    if (has(entry, 'submitted_at')) return `Submitted ${session}`;
    if (has(entry, 'released_at')) return `${entry.new.released_at ? 'Released' : 'Hid'} the results of ${session}`;
    return `Changed the ${Object.keys(FIELDS).filter((field) => has(entry, field)).map((field) => FIELDS[field]).join(' and ')} of ${session}`;
  },
  rbc_rinks(entry, names) {
    const rink = `rink ${entry.row.green_code}${entry.row.rink_number}`;
    if (entry.action !== 'update') return `${entry.action === 'insert' ? 'Added' : 'Took out'} ${rink}`;
    const score = (row) => `${names.teal} ${row.score_teal ?? '–'}, ${names.gold} ${row.score_gold ?? '–'}`;
    if (has(entry, 'score_teal') || has(entry, 'score_gold')) {
      const before = { ...entry.row, ...entry.old };
      const isFirst = before.score_teal === null && before.score_gold === null;
      return `Score of ${rink}: ${score(entry.row)}${isFirst ? '' : `. It was ${score(before)}`}`;
    }
    if (has(entry, 'photo_path')) return `${entry.new.photo_path ? 'Added a photo for' : 'Removed the photo of'} ${rink}`;
    if (has(entry, 'count_anyway')) return entry.new.count_anyway ? `Counts ${rink} although the teams are uneven` : `No longer counts ${rink} with uneven teams`;
    return null;
  },
  rbc_rink_players(entry, names) {
    const { row } = entry;
    const name = entry.player ?? `${row.visitor_name}, a visitor,`;
    const rink = entry.rink ? `rink ${entry.rink}` : 'a rink that was taken out';
    if (entry.action === 'insert') {
      return `Put ${name} on ${rink}, ${names[row.team]} ${entry.game_type ? positionsIn(entry.game_type)[row.slot - 1].toLowerCase() : ''}`.trim();
    }
    if (entry.action === 'delete') return `Took ${name} off ${rink}`;
    if (has(entry, 'manual_move')) {
      return row.manual_move === null ? `Went back to the calculated move for ${name}` : `Set the move of ${name} to ${moveText(row.manual_move)}. ${row.manual_reason}`;
    }
    return has(entry, 'handicap_in_draw') ? `Copied the latest handicap of ${name} into the draw` : null;
  },
  rbc_handicap_history({ action, row, player }) {
    if (action !== 'insert' || row.old_value === null) return null; // Told by "Added to the club list".
    const change = `${player}: ${oneDecimal(row.old_value)} to ${oneDecimal(row.new_value)}`;
    return row.reason === 'manual' ? `Handicap of ${change}. ${row.note}` : change;
  },
  rbc_players(entry) {
    const { action, row } = entry;
    if (action === 'insert') return `Added ${row.name} to the club list`;
    if (action === 'delete') return `Deleted ${row.name}`;
    if (has(entry, 'active')) return row.active ? `Brought ${row.name} back to the club list` : `Removed ${row.name} from the club list`;
    if (has(entry, 'name')) return `Renamed ${entry.old.name} to ${row.name}`;
    return has(entry, 'grade') ? `Grade of ${row.name}: ${entry.old.grade} to ${row.grade}` : null;
  },
  rbc_profiles(entry) {
    const { action, row } = entry;
    const name = entry.person ?? row.claimed_name ?? row.email;
    if (action === 'insert') return `${name} signed in for the first time`;
    if (action === 'delete') return `Removed the access of ${name}`;
    if (has(entry, 'approved')) return `Approved ${name}`;
    if (has(entry, 'role')) return row.role === 'admin' ? `Made ${name} an admin` : `${name} is no longer an admin`;
    if (has(entry, 'player_id')) return row.player_id ? `Linked ${row.email} to ${name}` : `${name} is no longer linked to a player`;
    return has(entry, 'claimed_name') ? `${name} asked to be let in` : null;
  },
  rbc_rule_sets: () => 'Changed the rules for new sessions',
  rbc_settings: ({ row }) => `Changed the ${SETTINGS[row.key] ?? 'settings'}`,
};
const ORDER = ['rbc_sessions', 'rbc_players', 'rbc_profiles', 'rbc_rule_sets', 'rbc_settings', 'rbc_rinks', 'rbc_rink_players', 'rbc_handicap_history'];

// Groups what one tap did: [{ at, who, lines }], in the order the entries came. Moments with nothing to tell are left out.
export function momentsOf(entries, names) {
  const moments = new Map();
  for (const entry of entries) {
    if (!moments.has(entry.at)) moments.set(entry.at, []);
    moments.get(entry.at).push(entry);
  }
  return [...moments].map(([at, group]) => ({
    at,
    who: group[0].who,
    lines: group.sort((a, b) => ORDER.indexOf(a.entity) - ORDER.indexOf(b.entity)).map((entry) => SENTENCES[entry.entity](entry, names)).filter(Boolean),
  })).filter(({ lines }) => lines.length);
}

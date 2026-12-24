// The tables behind the downloads. Each is { name, columns, rows } for csv.js and xlsx.js.
import { TEAMS, byTime, isCounted, positionsIn, whyNotCounted } from './words.js';

const text = (title, width) => ({ title, width, type: 'text' });
const number = (title, width = 11) => ({ title, width, type: 'number' });
const decimal = (title, width = 11) => ({ title, width, type: 'decimal' });
const date = (title) => ({ title, width: 13, type: 'date' });
const yes = (value) => (value ? 'Yes' : '');
const capital = (word) => word[0].toUpperCase() + word.slice(1);

export const playersTable = (players) => ({
  name: 'Players',
  columns: [text('Name', 28), text('Grade', 8), decimal('Handicap'), text('Removed', 10)],
  rows: players.map((player) => [player.name, player.grade, player.handicap, yes(!player.active)]),
});

const REASONS = { session: 'Session', correction: 'Correction', manual: 'By hand', import: 'Starting list' };

export const historyTable = (history) => ({
  name: 'Handicap changes',
  columns: [date('Changed on'), text('Player', 28), decimal('From'), decimal('To'), decimal('Change'), text('Why', 14),
    date('Session'), text('Time of day', 12), text('Note', 40), text('By', 28)],
  rows: history.map((entry) => [localDay(entry.at), entry.player, entry.old_value, entry.new_value, entry.change, REASONS[entry.reason],
    entry.date, entry.period && capital(entry.period), entry.note, entry.by]),
});

// en-CA writes 2027-01-09.
const localDay = (moment) => new Date(moment).toLocaleDateString('en-CA', { timeZone: 'Africa/Johannesburg' });

const SESSION = [date('Date'), text('Time of day', 12), text('Title', 18), text('Game type', 10), number('Ends', 7), text('Rink', 7)];
const aboutRink = (session, rink) => [session.date, capital(session.period), session.title, capital(session.game_type), session.ends, rink.code];
const everyRink = (sessions) => [...sessions].sort(byTime).flatMap((session) => session.rinks.map((rink) => ({ session, rink })));

export const rinksTable = (sessions, names) => ({
  name: 'Rinks',
  columns: [...SESSION, number('Place', 7), text('Winner', 10), number('Margin', 8),
    ...TEAMS.flatMap((team) => [number(`${names[team]} score`), number(`${names[team]} handicaps`, 15), number(`${names[team]} bonus`), number(`${names[team]} final`)]),
    text('Counted', 28)],
  rows: everyRink(sessions).map(({ session, rink }) => [
    ...aboutRink(session, rink), rink.session_rank, rink.winner && (names[rink.winner] ?? 'Draw'), rink.margin,
    ...TEAMS.flatMap((team) => [rink[`score_${team}`], rink[`${team}_total`], rink.bonus_team === team ? rink.bonus_shots : null, rink[`adjusted_${team}`]]),
    isCounted(rink) ? 'Yes' : whyNotCounted(rink, names),
  ]),
});

// One row per person, with everything needed to make the session again. A rink with nobody on it keeps one row.
export const teamsTable = (sessions, names) => ({
  name: 'Players and moves',
  columns: [...SESSION, text('Team', 8), text('Position', 10), text('Name', 28), text('Visitor', 9), decimal('Handicap'), number('Plays off', 10),
    number('Typed for visitor', 17), ...TEAMS.map((team) => number(`${names[team]} score`)), text('Counted although uneven', 23), text('Result', 9), number('Margin', 8),
    decimal('Move'), text('Move by hand', 13), text('Why by hand', 30), decimal('New handicap', 13)],
  rows: everyRink(sessions).flatMap(({ session, rink }) => (rink.players.length ? rink.players : [null]).map((person) => [
    ...aboutRink(session, rink),
    ...(person ? [names[person.team], positionsIn(session.game_type)[person.slot - 1], person.name, yes(!person.player_id),
      person.handicap_in_draw, person.plays_off, person.visitor_handicap] : Array(7).fill(null)),
    rink.score_teal, rink.score_gold, yes(rink.count_anyway),
    person && resultFor(rink, person.team), rink.margin, person?.move, yes(typeof person?.manual_move === 'number'), person?.manual_reason,
    session.submitted_at ? person?.new_handicap : null,
  ])),
});

function resultFor({ winner }, team) {
  if (!winner) return null;
  if (winner === 'draw') return 'Draw';
  return winner === team ? 'Won' : 'Lost';
}

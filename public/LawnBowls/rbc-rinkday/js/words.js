// How the app says things: dates, positions, results and handicap moves.
const POSITIONS = {
  fours: ['Lead', '2nd', '3rd', 'Skip'],
  triples: ['Lead', '2nd', 'Skip'],
  pairs: ['Lead', 'Skip'],
  singles: ['Single'],
};
export const GAME_TYPES = [
  { value: 'fours', label: 'Fours' }, { value: 'triples', label: 'Triples' },
  { value: 'pairs', label: 'Pairs' }, { value: 'singles', label: 'Singles' },
];
export const PERIODS = [
  { value: 'morning', label: 'Morning' }, { value: 'afternoon', label: 'Afternoon' }, { value: 'evening', label: 'Evening' },
];
export const TEAMS = ['teal', 'gold'];

export const positionsIn = (gameType) => POSITIONS[gameType];
export const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

const dayName = (date) => new Date(`${date}T00:00Z`)
  .toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const sessionName = ({ date, period }) => `${dayName(date)}, ${period}`;
export const sessionKind = ({ title, game_type: type, ends }) =>
  `${title ? `${title}. ` : ''}${GAME_TYPES.find(({ value }) => value === type).label}, ${plural(ends, 'end')}`;

const timeOfDay = ({ period }) => PERIODS.findIndex(({ value }) => value === period);
export const byTime = (a, b) => a.date.localeCompare(b.date) || timeOfDay(a) - timeOfDay(b);
export const dayOf = (moment) => new Date(moment)
  .toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Johannesburg' });

export const momentOf = (moment) => new Date(moment).toLocaleString('en-GB', {
  day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Johannesburg',
});

export const oneDecimal = (number) => number.toFixed(1);
export const moveText = (move) => (move === 0 ? 'No change' : `${move < 0 ? '−' : '+'}${oneDecimal(Math.abs(move))}`);

// "skip for Teal", or "for Teal" in singles where there is only one position.
export function whereYouPlay({ game_type: type, my_slot: slot, my_team: team, team_names: names }) {
  const position = positionsIn(type).length > 1 ? `${positionsIn(type)[slot - 1].toLowerCase()} ` : '';
  return `${position}for ${names[team]}`;
}

export const playersIn = (rink, team) => rink.players.filter((player) => player.team === team);
export const placedIn = (session) => session.rinks.reduce((sum, rink) => sum + rink.players.length, 0);
export const isCounted = (rink) => rink.status === 'counted';

export function resultText(rink, names) {
  return rink.winner === 'draw' ? 'A draw' : `${names[rink.winner]} won by ${rink.margin}`;
}

export function bonusText(rink, names) {
  if (rink.bonus_shots === null) return '';
  return rink.bonus_shots ? `${plural(rink.bonus_shots, 'bonus shot')} for ${names[rink.bonus_team]}` : 'No bonus shots';
}

export function whyNotCounted(rink, names) {
  const [teal, gold] = TEAMS.map((team) => playersIn(rink, team).length);
  const missing = TEAMS.find((team) => !playersIn(rink, team).length);
  return {
    empty: 'Nobody is drawn here',
    unequal: missing ? `${names[missing]} has nobody in the draw` : `${names.teal} has ${plural(teal, 'player')} and ${names.gold} has ${gold}`,
    handicap_needed: 'A visitor needs a handicap',
    no_score: 'No score yet',
    one_score: 'Only one score is in',
  }[rink.status];
}

// The score is in and saved, but the draw still stops it from counting.
export const waitsForDraw = (rink) => !isCounted(rink) && rink.score_teal !== null && rink.score_gold !== null;

// Where the convenor can put right a rink that is not counted.
export const fixAddress = (session, rink) =>
  `#/sessions/${session.id}/${rink.status.endsWith('_score') ? 'scores' : 'draw'}/${rink.code}`;

// The rinks that share first place. Nobody wins a session where every rink was a draw.
export const winningRinks = (session) => session.rinks.filter((rink) => rink.session_rank === 1 && rink.winner !== 'draw');

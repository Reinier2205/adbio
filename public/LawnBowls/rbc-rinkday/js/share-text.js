// The WhatsApp messages. They hold names, positions, rinks and results, and never a handicap.
// WhatsApp shows *words between stars* in bold.
import { config } from './config.js';
import { TEAMS, isCounted, playersIn, positionsIn, sessionKind, sessionName, winningRinks } from './words.js';

const bold = (text) => `*${text}*`;

// Pass a rink code for one rink, or nothing for the whole draw. Rinks without players are left out.
export function drawText(session, code) {
  const positions = positionsIn(session.game_type);
  const rinks = session.rinks.filter((rink) => rink.players.length && (!code || rink.code === code));
  const teamLines = (rink, team) => [
    `${session.team_names[team]}:`,
    ...positions.map((position, i) => {
      const player = playersIn(rink, team).find(({ slot }) => slot === i + 1);
      return positions.length > 1 ? `${position}: ${player?.name ?? 'still open'}` : player?.name ?? 'Still open';
    }),
  ];
  return [
    heading(session, 'draw'),
    ...rinks.map((rink) => [bold(`Rink ${rink.code}`), ...teamLines(rink, 'teal'), '', ...teamLines(rink, 'gold')].join('\n')),
  ].join('\n\n');
}

export function resultsText(session) {
  const names = session.team_names;
  const winners = winningRinks(session);
  const ranked = session.rinks.filter(isCounted).sort((a, b) => a.session_rank - b.session_rank);
  const score = (rink) => TEAMS.map((team) => `${names[team]} ${rink[`adjusted_${team}`]}`).join(', ');
  return [
    heading(session, 'results'),
    winners.length ? [
      bold(winners.length > 1 ? 'Joint winners' : 'Session winner'),
      ...winners.flatMap((rink) => [
        `${names[rink.winner]}, rink ${rink.code}, won by ${rink.margin}`,
        playersIn(rink, rink.winner).map(({ name }) => name).join(', '),
      ]),
    ].join('\n') : 'No winner. Every rink was a draw.',
    [
      bold('All rinks'),
      ...ranked.map((rink) => `${rink.session_rank}. Rink ${rink.code}: ${rink.winner === 'draw' ? 'a draw' : `${names[rink.winner]} by ${rink.margin}`} (${score(rink)})`),
    ].join('\n'),
    ranked.some((rink) => rink.bonus_shots) && 'Scores include the bonus shots.',
  ].filter(Boolean).join('\n\n');
}

const heading = (session, what) => [bold(`${config.appName}: ${what}`), sessionName(session), sessionKind(session)].join('\n');

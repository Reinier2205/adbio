import { el } from '../dom.js';
import { loadFairness } from '../reports.js';
import { loadRules } from '../settings.js';
import { evenMeter } from '../ui/even-meter.js';
import { dropdown, field } from '../ui/fields.js';
import { loadingPage } from '../ui/loading-page.js';
import { readRules, ruleInputs } from '../ui/rule-fields.js';
import { problem, whileBusy } from '../ui/states.js';
import { GAME_TYPES, oneDecimal, plural } from '../words.js';

const ENOUGH_GAMES = 30; // With fewer, luck decides most of the difference.

// How often the weaker team won, and how that would change with other numbers.
export function fairnessScreen({ expired }) {
  return loadingPage({
    title: 'Fairness', about: 'All submitted sessions. The weaker team is the one with the higher handicap total.', expired,
    load: () => Promise.all([loadFairness(), loadRules()]),
    draw: ([report, rules]) => (report.played.games ? fairness(report, rules)
      : [el('p', {}, 'There is nothing to compare yet. This report fills up as you submit sessions.')]),
  });
}

function fairness({ played }, rules) {
  const inputs = ruleInputs(rules, ['divisor', 'mostBonus', 'step']);
  const kind = dropdown({ options: [{ value: '', label: 'All games' }, ...GAME_TYPES], value: '', onchange: () => compare(null) });
  const asPlayed = el('div', {}, summary('As played', played));
  const tried = el('div', { role: 'status' });
  const message = el('div');
  const button = el('button', { class: 'button', type: 'submit' }, 'Try these numbers');

  // The latest question wins when someone changes the choice before the answer is in.
  let asked = 0;
  async function compare(numbers) {
    const mine = ++asked;
    message.replaceChildren();
    try {
      const report = await loadFairness(kind.value, numbers ?? {});
      if (mine !== asked) return;
      asPlayed.replaceChildren(summary('As played', report.played));
      tried.replaceChildren(...(numbers ? [summary('With your numbers', report.tried)] : []));
      if (numbers) tried.scrollIntoView({ block: 'nearest' });
    } catch (error) {
      if (mine === asked) message.replaceChildren(problem(error, () => compare(numbers)));
    }
  }

  function submit(event) {
    event.preventDefault();
    const { numbers, wrong } = readRules(inputs);
    if (wrong) {
      message.replaceChildren(problem(wrong));
      return;
    }
    whileBusy(button, 'Working it out…', () => compare(numbers));
  }

  return [
    field('Games', kind),
    asPlayed,
    tried,
    el('section', { class: 'stack' },
      el('h2', {}, 'What if?'),
      el('p', { class: 'soft' }, 'Score the same games again with other numbers. Nothing is saved.'),
      el('form', { class: 'form', novalidate: true, onsubmit: submit }, ...Object.values(inputs).map((rule) => rule.node), message, button)),
    el('a', { class: 'button button-quiet', href: '#/club/rules' }, 'Change the rules for new sessions'),
  ];
}

function summary(title, { games, weaker_won: weaker, stronger_won: stronger, uneven_draws: draws, even_teams: even, ...rest }) {
  const uneven = weaker + stronger + draws;
  const heading = el('h2', {}, title);
  if (!games) return el('section', { class: 'fairness stack' }, heading, el('p', {}, 'No games of this kind yet.'));

  const fact = (name, value) => el('div', {}, el('dt', { class: 'soft' }, name), el('dd', {}, value));
  return el('section', { class: 'fairness stack' },
    heading,
    uneven > 0 && el('p', { class: 'outcome' }, `The weaker team won ${weaker} of ${plural(uneven, 'game')}`),
    uneven > 0 && evenMeter(weaker / uneven),
    el('p', {}, [
      uneven > 0 && `The stronger team won ${stronger}${draws ? `, and ${plural(draws, 'was a draw', 'were draws')}` : ''}.`,
      even > 0 && `${plural(even, 'more game')} had equal teams.`,
    ].filter(Boolean).join(' ')),
    uneven > 0 && el('p', { class: 'note' }, advice(weaker, stronger, uneven)),
    el('dl', { class: 'facts' },
      fact('Average margin', oneDecimal(rest.average_margin)),
      fact('Average handicap move', rest.average_move === null ? '–' : rest.average_move.toFixed(2)),
      fact('Moves at the limit', `${rest.biggest_moves} of ${rest.players}`)));
}

function advice(weaker, stronger, uneven) {
  if (uneven < ENOUGH_GAMES) return `This is still mostly luck. Wait for about ${ENOUGH_GAMES} games before you change a rule.`;
  if (Math.abs(weaker - stronger) <= uneven / 10) return 'That is close to even, so the bonus shots do their work.';
  return weaker < stronger ? 'Stronger teams win more. Dividing the gap by a smaller number gives weaker teams more bonus shots.'
    : 'Weaker teams win more. Dividing the gap by a bigger number gives them fewer bonus shots.';
}

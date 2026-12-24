import { el } from '../dom.js';
import { loadProfile } from '../players.js';
import { bar } from '../ui/bar.js';
import { handicapChart } from '../ui/handicap-chart.js';
import { loadingMessage, problem } from '../ui/states.js';
import { dayOf, moveText, oneDecimal, sessionName } from '../words.js';

// One player's games and how their handicap moved. Members only ever open their own.
export function historyScreen({ params: [id], person, expired }) {
  const isMe = person.player_id === id;
  const title = isMe ? 'My handicap' : 'Player history';
  const heading = el('h1', { tabindex: '-1' }, title);
  const about = el('p', { class: 'soft' });
  const body = el('div', { class: 'page-body' }, loadingMessage('Loading the history…'));

  async function load() {
    try {
      const profile = await loadProfile(id);
      if (!profile) return body.replaceChildren(problem({ message: 'That player no longer exists.' }));
      if (!isMe) heading.textContent = profile.name;
      about.textContent = isMe ? `${profile.name}, ${profile.grade}` : profile.grade;
      body.replaceChildren(...history(profile, isMe));
    } catch (error) {
      if (error.signedOut) expired(error);
      else body.replaceChildren(problem(error, error.refused ? undefined : load));
    }
  }

  load();
  return {
    title,
    node: el('div', { class: 'page page-under-bar' },
      bar(isMe ? {} : { back: { href: `#/players/${id}`, label: 'Player' } }), el('div', {}, heading, about), body),
  };
}

function history({ entries, games, won, lost, average_margin: margin }, isMe) {
  const fact = (name, value) => el('div', {}, el('dt', { class: 'soft' }, name), el('dd', {}, value));
  const values = entries.map(({ handicap }) => handicap);
  const drawn = games - won - lost;
  return [
    el('p', { class: 'handicap-now' }, el('span', { class: 'score-final' }, oneDecimal(entries.at(-1).handicap)),
      el('span', { class: 'soft' }, 'Handicap now. Down is better.')),
    isMe && el('a', { class: 'text-link', href: '#/help/numbers/mine' }, 'How is my handicap worked out?'),
    new Set(values).size > 1 && handicapChart(values),
    games > 0 ? el('dl', { class: 'facts' },
      fact('Games', String(games)), fact('Won', String(won)), fact('Lost', String(lost)),
      drawn > 0 && fact('Drawn', String(drawn)), fact('Average margin', signed(margin)))
      : el('p', {}, 'No games yet. Each game appears here once its results are released.'),
    el('section', { class: 'stack' },
      el('h2', {}, 'Every change, newest first'),
      el('ul', { class: 'changes' }, ...[...entries].reverse().map(entryRow))),
  ].filter(Boolean);
}

function entryRow(entry) {
  const [title, details] = describe(entry);
  return el('li', { class: 'move' },
    el('div', { class: 'row-main' }, el('p', { class: 'strong' }, title), el('p', { class: 'soft' }, details)),
    el('div', { class: 'change' },
      el('p', { class: 'move-size' }, el('span', { class: 'visually-hidden' }, 'Handicap '), oneDecimal(entry.handicap)),
      !entry.is_start && el('p', { class: 'soft' }, moveText(entry.change))));
}

function describe({ rink, outcome, margin, date, period, at, note, is_start: isStart }) {
  if (rink) {
    const result = outcome === 'draw' ? 'A draw' : `${outcome === 'won' ? 'Won' : 'Lost'} by ${margin}`;
    return [result, `${sessionName({ date, period })}, rink ${rink}`];
  }
  if (isStart) return ['Starting handicap', dayOf(at)];
  return ['Changed by the convenor', [note, dayOf(at)].filter(Boolean).join('. ')];
}

const signed = (number) => (number > 0 ? `+${oneDecimal(number)}` : oneDecimal(number).replace('-', '−'));

import { el } from '../dom.js';
import { icon } from '../icons.js';
import { TEAMS, bonusText, isCounted, playersIn, plural, positionsIn, resultText, waitsForDraw, whyNotCounted } from '../words.js';
import { readNumber } from './fields.js';
import { problem, whileBusy } from './states.js';

// Two big fields, then the result with the bonus shots added.
// save(teal, gold) returns { rink, next } as they now stand, where next is a link to show under the result.
// people(team) returns what to show under each field. fix is how to complete a draw that stops the score from counting.
export function scoreForm({ rink: start, next: startNext, names, people, fix, save }) {
  let rink = start;
  const message = el('div');
  const outcome = el('div', { class: 'page-body', role: 'status' });
  const button = el('button', { class: 'button', type: 'submit' }, 'Save score');
  const fields = Object.fromEntries(TEAMS.map((team) => [team, el('input', {
    class: 'input score-input', type: 'text', inputmode: 'numeric', maxlength: '3', autocomplete: 'off', enterkeyhint: team === 'teal' ? 'next' : 'done',
    'aria-label': `${names[team]} score`, value: rink[`score_${team}`] ?? undefined, onfocus: ({ target }) => target.select(), oninput: scoreChanged,
  })]));
  fields.teal.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    fields.gold.focus();
  });

  function scoreChanged() {
    outcome.replaceChildren();
    button.classList.remove('button-plain');
  }

  async function submit(event) {
    event.preventDefault();
    message.replaceChildren();
    const [teal, gold] = TEAMS.map((team) => readNumber(fields[team]));
    const wrong = TEAMS.find((team, i) => [teal, gold][i] !== null && !Number.isInteger([teal, gold][i]));
    if (wrong) {
      message.replaceChildren(problem({ message: 'A score is a whole number, such as 17.' }));
      fields[wrong].focus();
      return;
    }
    try {
      let next;
      await whileBusy(button, 'Saving…', async () => { ({ rink, next } = await save(teal, gold)); });
      document.activeElement?.blur();
      showOutcome(next, true);
    } catch (error) {
      message.replaceChildren(problem({ message: `The score is not saved. ${error.message}` }, error.refused ? undefined : () => button.click()));
    }
  }

  function showOutcome(next, justSaved) {
    button.classList.add('button-plain');
    outcome.replaceChildren(...rinkOutcome(rink, names, fix, justSaved), ...(next ? [next] : []));
    if (justSaved) outcome.scrollIntoView({ block: 'nearest' });
  }

  if (rink.score_teal !== null || rink.score_gold !== null) showOutcome(startNext, false);
  return [
    el('form', { class: 'form', novalidate: true, onsubmit: submit },
      teamPair(names, (team) => [fields[team], people(team)], 'label'),
      message, button),
    outcome,
  ];
}

// The two teams side by side, each under its own colour and name.
export function teamPair(names, content, tag = 'div') {
  return el('div', { class: 'score-pair' }, ...TEAMS.map((team) => el(tag, { class: `score-team team-${team}` },
    el('span', { class: 'strong' }, names[team]), ...content(team))));
}

// Who won, and the sum behind it once both scores are in.
export function rinkOutcome(rink, names, fix, justSaved = false) {
  const headline = isCounted(rink) ? resultText(rink, names) : `Score saved: ${names.teal} ${rink.score_teal ?? '–'}, ${names.gold} ${rink.score_gold ?? '–'}`;
  return [
    el('div', { class: 'outcome-line' }, justSaved && icon('tick'), el('p', { class: 'outcome' }, headline)),
    isCounted(rink) ? scoreSum(rink, names, justSaved)
      : el('p', { class: 'note' }, `It does not count yet. ${whyNotCounted(rink, names)}. `, waitsForDraw(rink) && fix),
  ];
}

export const teamNames = (rink, team) => el('span', { class: 'soft score-names' }, ...playersIn(rink, team).map(({ name }) => el('span', {}, name)));

// Each position with its player. "mine" is the person looking, as { team, slot }.
export function teamPositions(rink, team, gameType, mine = {}) {
  const positions = positionsIn(gameType);
  return el('span', { class: 'score-names team-positions' }, ...positions.map((position, i) => {
    const slot = i + 1;
    const player = playersIn(rink, team).find((p) => p.slot === slot);
    const isMe = mine.team === team && mine.slot === slot;
    return el('span', {}, el('span', { class: 'soft' }, isMe ? `${position}, you` : position),
      el('span', { class: isMe ? 'strong' : undefined }, player?.name ?? 'Still open'));
  }));
}

// 17 + 6 bonus = 23, shown as two big numbers. The bonus slides onto the weaker team's score.
function scoreSum(rink, names, animate) {
  const big = {};
  const chip = rink.bonus_shots > 0 && el('span', { class: 'bonus-chip', 'aria-hidden': 'true' }, `+${rink.bonus_shots}`);
  const sum = teamPair(names, (team) => {
    const bonus = rink.bonus_team === team ? rink.bonus_shots : 0;
    big[team] = el('p', { class: 'score-final' }, String(rink[`adjusted_${team}`]));
    return [
      el('div', { class: 'score-stack' }, big[team], bonus > 0 && chip),
      el('p', { class: 'soft' }, bonus ? `${rink[`score_${team}`]} and ${plural(bonus, 'bonus shot')}` : 'No bonus'),
    ];
  });
  if (animate && chip && !matchMedia('(prefers-reduced-motion: reduce)').matches) slideBonus(chip, big[rink.bonus_team], rink);
  return el('div', { class: 'stack' }, sum, el('p', { class: 'visually-hidden' }, bonusText(rink, names)));
}

function slideBonus(chip, number, rink) {
  const team = rink.bonus_team;
  number.textContent = rink[`score_${team}`];
  const from = team === 'teal' ? '120%' : '-120%';
  chip.animate([
    { opacity: 0, transform: `translateX(${from}) scale(0.8)` },
    { opacity: 1, transform: `translateX(${from})`, offset: 0.3 },
    { opacity: 1, transform: 'translateX(0)', offset: 0.8 },
    { opacity: 0, transform: 'translateX(0) scale(0.6)' },
  ], { duration: 700, easing: 'ease-in-out' }).finished.then(() => {
    number.textContent = rink[`adjusted_${team}`];
    number.animate([{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
  });
}

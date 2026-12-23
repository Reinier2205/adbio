import { el } from '../dom.js';
import { icon } from '../icons.js';
import { setScores } from '../sessions.js';
import { readNumber } from '../ui/fields.js';
import { sessionPage } from '../ui/session-page.js';
import { problem, whileBusy } from '../ui/states.js';
import { TEAMS, bonusText, isCounted, playersIn, plural, resultText, whyNotCounted } from '../words.js';

// One rink: two big fields, then the result with the bonus shots added.
export function scoreScreen({ params: [id, code], expired }) {
  return sessionPage({
    id, title: `Rink ${code}`, back: { href: `#/sessions/${id}/scores`, label: 'Scores' }, keepHeld: true, expired,
    draw: (session) => scoreForm(session, code),
  });
}

function scoreForm(start, code) {
  let rink = start.rinks.find((r) => r.code === code);
  if (!rink) return [problem({ message: `Rink ${code} is not in play in this session.` })];
  const names = start.team_names;
  const message = el('div');
  const outcome = el('div', { class: 'page-body', role: 'status' });
  const save = el('button', { class: 'button', type: 'submit' }, 'Save score');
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
    save.classList.remove('button-plain');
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
      let session;
      await whileBusy(save, 'Saving…', async () => { session = await setScores(rink.id, teal, gold); });
      document.activeElement?.blur();
      rink = session.rinks.find((r) => r.code === code);
      showOutcome(session, true);
    } catch (error) {
      message.replaceChildren(problem({ message: `The score is not saved. ${error.message}` }, error.refused ? undefined : () => save.click()));
    }
  }

  function showOutcome(session, justSaved) {
    const next = session.rinks.find((r) => r.players.length && r.code !== code && (r.score_teal === null || r.score_gold === null));
    save.classList.add('button-plain');
    outcome.replaceChildren(
      el('div', { class: 'outcome-line' }, justSaved && icon('tick'),
        el('p', { class: 'outcome' }, isCounted(rink) ? resultText(rink, names) : `Saved. ${whyNotCounted(rink, names)}.`)),
      ...(isCounted(rink) ? [scoreSum(rink, names, justSaved)] : []),
      next ? el('a', { class: 'button', href: `#/sessions/${session.id}/scores/${next.code}` }, `Next rink, ${next.code}`, icon('forward'))
        : el('a', { class: 'button', href: `#/sessions/${session.id}/results` }, 'See the results', icon('forward')));
    if (justSaved) outcome.scrollIntoView({ block: 'nearest' });
  }

  if (isCounted(rink)) showOutcome(start, false);
  return [
    start.submitted_at && el('p', { class: 'note' }, 'This session is submitted. Saving a new score also corrects the handicaps.'),
    el('form', { class: 'form', novalidate: true, onsubmit: submit },
      el('div', { class: 'score-pair' }, ...TEAMS.map((team) => el('label', { class: `score-team team-${team}` },
        el('span', { class: 'strong' }, names[team]),
        fields[team],
        el('span', { class: 'soft score-names' }, ...namesOf(playersIn(rink, team)))))),
      message, save),
    outcome,
  ];
}

const namesOf = (players) => players.map(({ name }) => el('span', {}, name));

// 17 + 6 bonus = 23, shown as two big numbers. The bonus slides onto the weaker team's score.
function scoreSum(rink, names, animate) {
  const big = {};
  const chip = rink.bonus_shots > 0 && el('span', { class: 'bonus-chip', 'aria-hidden': 'true' }, `+${rink.bonus_shots}`);
  const sum = el('div', { class: 'score-pair' }, ...TEAMS.map((team) => {
    const bonus = rink.bonus_team === team ? rink.bonus_shots : 0;
    big[team] = el('p', { class: 'score-final' }, String(rink[`adjusted_${team}`]));
    return el('div', { class: `score-team team-${team}` },
      el('p', { class: 'strong' }, names[team]),
      el('div', { class: 'score-stack' }, big[team], bonus > 0 && chip),
      el('p', { class: 'soft' }, bonus ? `${rink[`score_${team}`]} and ${plural(bonus, 'bonus shot')}` : 'No bonus'));
  }));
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

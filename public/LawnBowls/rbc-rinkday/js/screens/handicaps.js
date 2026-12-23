import { el } from '../dom.js';
import { icon } from '../icons.js';
import { setMove, submitSession } from '../sessions.js';
import { dropdown, field, textInput } from '../ui/fields.js';
import { showSaved } from '../ui/saved.js';
import { sessionPage } from '../ui/session-page.js';
import { openSheet } from '../ui/sheet.js';
import { problem, whileBusy } from '../ui/states.js';
import { fixAddress, isCounted, moveText, oneDecimal, plural, resultText, waitsForDraw, whyNotCounted } from '../words.js';

const LISTED_AT_MOST = 3;

// What each player's handicap does, before and after Submit.
export function handicapsScreen({ params: [id], expired }) {
  return sessionPage({ id, title: 'Handicaps', wide: true, expired, draw });
}

function draw(session, show, justSubmitted) {
  const names = session.team_names;
  const path = (step) => `#/sessions/${session.id}/${step}`;
  const counted = session.rinks.filter(isCounted);
  const left = session.rinks.filter((rink) => !isCounted(rink) && rink.players.length);
  if (!counted.length && !session.submitted_at) {
    const stuck = left.find(waitsForDraw);
    return [
      el('p', {}, stuck ? `The score of rink ${stuck.code} is saved, but it does not count yet. ${whyNotCounted(stuck, names)}.`
        : 'No rink has a result yet, so no handicap changes.'),
      stuck ? el('a', { class: 'button', href: fixAddress(session, stuck) }, 'Complete the draw')
        : el('a', { class: 'button', href: path('scores') }, 'Enter the scores'),
    ];
  }

  const message = el('div');
  const drawn = counted.flatMap(({ players }) => players).filter(({ player_id: id }) => id);
  const moving = drawn.filter(({ move }) => move !== 0).length;
  const stale = drawn.filter((p) => p.handicap_changed_to !== null).length;

  async function submit({ currentTarget }) {
    message.replaceChildren();
    try {
      let latest;
      await whileBusy(currentTarget, 'Submitting…', async () => { latest = await submitSession(session.id); });
      show(latest, true);
      scrollTo(0, 0);
    } catch (error) {
      message.replaceChildren(problem({ message: `Not submitted. ${error.message}` }));
    }
  }

  return [
    el('div', { class: 'stack' },
      session.submitted_at && el('div', { class: 'outcome-line', role: 'status' }, justSubmitted && icon('tick'),
        el('p', { class: 'outcome' }, `Submitted. ${plural(moving, 'handicap')} changed.`)),
      el('p', {}, `${session.submitted_at ? '' : `${plural(moving, 'handicap')} will change when you submit. `}Tap a player to change their move by hand.`),
      stale > 0 && el('p', { class: 'note' }, `${plural(stale, 'player')} got a new handicap after this draw was made. `,
        el('a', { class: 'text-link', href: path('draw') }, 'Check the draw')),
      left.length > 0 && el('div', { class: 'note' },
        ...(left.length > LISTED_AT_MOST
          ? [el('p', {}, `${left.length} rinks do not count yet, so their players do not move.`), el('a', { class: 'text-link', href: path('scores') }, 'See the rinks')]
          : left.map((rink) => el('p', {},
            el('a', { class: 'text-link', href: fixAddress(session, rink) }, `Rink ${rink.code}`), ` does not count. ${whyNotCounted(rink, names)}.`))))),
    message,
    el('div', { class: 'rinks' }, ...counted.map((rink) => el('section', { class: 'moves' },
      el('h2', {}, `Rink ${rink.code}. ${resultText(rink, names)}`),
      el('ul', {}, ...rink.players.map((player) => el('li', {}, player.player_id ? moveRow(player) : visitorRow(player))))))),
    el('div', { class: 'actions' }, session.submitted_at
      ? el('a', { class: 'button', href: path('results') }, session.released_at ? 'See the results' : 'Go to the results and release them')
      : el('button', { class: 'button', type: 'button', onclick: submit }, 'Submit and update handicaps')),
  ];

  function moveRow(player) {
    return el('button', { class: 'move', type: 'button', onclick: () => changeMove(player) },
      el('span', { class: 'row-main' },
        el('span', { class: 'strong' }, player.name),
        el('span', { class: 'soft' }, journey(player)),
        player.manual_reason && el('span', { class: player.look_again ? 'warning' : 'soft' },
          player.look_again
            ? `Look again: typed by hand, but the result now gives ${moveText(player.calculated_move)}`
            : `By hand: ${player.manual_reason}`)),
      el('span', { class: 'move-size' }, moveText(player.move)),
      icon('forward'));
  }

  function visitorRow(player) {
    return el('div', { class: 'move' }, el('span', { class: 'row-main' }, el('span', { class: 'strong' }, player.name)), el('span', { class: 'soft' }, 'Visitor'));
  }

  function changeMove(player) {
    const steps = Math.round(session.biggest_move * 10);
    const options = Array.from({ length: steps * 2 + 1 }, (_, i) => (i - steps) / 10).map((value) => ({ value, label: moveChoice(value) }));
    const move = dropdown({ options, value: player.move });
    const reason = textInput({ maxlength: '200', value: player.manual_reason });
    const save = (value, why) => async () => {
      show(await setMove(session.id, player.player_id, value, why?.()));
      showSaved('Move saved');
    };
    openSheet({
      title: player.name,
      content: [
        el('p', {}, `From the result: ${moveChoice(player.calculated_move).toLowerCase()}. Down is better.`),
        field('Move', move),
        field('Why?', reason, 'Kept with the session.'),
      ],
      action: 'Save move',
      run: () => save(Number(move.value), () => reason.value)(),
      others: player.manual_move === null ? [] : [{ label: 'Use the calculated move', run: save(null) }],
    });
  }
}

// "6.0 to 5.8", with a note when the limit cut the move short.
function journey({ old_handicap: from, new_handicap: to, move }) {
  if (from === null || to === null || move === 0) return from === null ? '' : `Stays on ${oneDecimal(from)}`;
  const stopped = Math.abs(to - from - move) > 0.01;
  if (stopped && to === from) return `Stays on ${oneDecimal(from)}, the limit`;
  return `${oneDecimal(from)} to ${oneDecimal(to)}${stopped ? ', the limit' : ''}`;
}

function moveChoice(value) {
  if (value === 0) return 'No change';
  return `${value < 0 ? 'Down' : 'Up'} ${oneDecimal(Math.abs(value))}`;
}

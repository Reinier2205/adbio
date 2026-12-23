import { el } from '../dom.js';
import { icon } from '../icons.js';
import { loadPlayers } from '../players.js';
import { hasStopped, queueSave } from '../save-queue.js';
import { heldSession, refreshHandicaps, setCountAnyway, setSlot } from '../sessions.js';
import { dropdown, readNumber } from '../ui/fields.js';
import { picker } from '../ui/picker.js';
import { sessionPage } from '../ui/session-page.js';
import { loadingMessage, problem, whileBusy } from '../ui/states.js';
import { TEAMS, bonusText, playersIn, plural, positionsIn, whyNotCounted } from '../words.js';

const WIDE = matchMedia('(min-width: 60rem)');

// A laptop shows every rink. A phone shows one at a time.
export function drawScreen({ params: [id, startAt], expired }) {
  let players = null;

  function draw(session) {
    const board = el('div', { class: 'page-body' }, loadingMessage('Loading players…'));
    async function load() {
      try {
        players ??= (await loadPlayers()).filter(({ active }) => active);
        board.replaceChildren(...drawBoard(session, players, startAt));
      } catch (error) {
        if (error.signedOut) expired(error);
        else board.replaceChildren(problem(error, load));
      }
    }
    if (players) board.replaceChildren(...drawBoard(session, players, startAt));
    else load();
    return [board];
  }

  return sessionPage({ id, title: 'Draw', wide: true, keepHeld: true, draw, expired });
}

function drawBoard(start, players, startAt) {
  let session = start;
  const unsaved = new Map(); // What has been typed but not confirmed by the database yet, by position.
  const names = session.team_names;
  const positions = positionsIn(session.game_type);
  const slots = [];
  const cards = session.rinks.map(rinkCard);

  // Saving ----------------------------------------------------------------

  function save(slot, person) {
    const { rink, team, number } = slot;
    unsaved.set(slot, person);
    updateAll();
    queueSave({
      send: async () => {
        const reply = await setSlot(rink.id, team, number, {
          playerId: person?.player_id, visitor: person && !person.player_id ? person.name : null, visitorPlaysOff: person?.visitor_handicap,
        });
        settle(slot, person, reply);
      },
      changed: updateAll,
      refused: (error) => {
        settle(slot, person, session);
        slot.explain(error.message);
      },
    });
  }

  function settle(slot, person, reply) {
    if (unsaved.get(slot) === person) unsaved.delete(slot);
    session = reply;
    updateAll();
  }

  function updateAll() {
    cards.forEach((card) => card.update());
    updateNotice();
    chooser.update();
  }

  // Looking things up -----------------------------------------------------

  const latest = (rink) => session.rinks.find(({ id }) => id === rink.id);
  const personIn = (slot) => (unsaved.has(slot) ? unsaved.get(slot)
    : latest(slot.rink).players.find((p) => p.team === slot.team && p.slot === slot.number) ?? null);

  function candidatesFor(slot) {
    const taken = new Map();
    for (const other of slots) {
      const person = other === slot ? null : personIn(other);
      if (person?.player_id) taken.set(person.player_id, other.rink.code);
    }
    return players.map((player) => ({ ...player, taken: taken.has(player.id) ? `On rink ${taken.get(player.id)}` : undefined }));
  }

  function moveOn(slot) {
    const next = slots.slice(slots.indexOf(slot) + 1).find((other) => !personIn(other) && (WIDE.matches || other.rink === slot.rink));
    if (next) next.focus();
    else slot.blur();
  }

  // One position ----------------------------------------------------------

  function position(rink, team, number) {
    const name = positions[number - 1];
    const slot = { rink, team, number };
    const message = el('p', { class: 'slot-message', role: 'alert', hidden: true });
    const grade = el('span', { class: 'slot-grade' });
    const playsOff = el('span', { class: 'slot-number' });
    const visitorNumber = el('input', {
      class: 'input slot-visitor', type: 'text', inputmode: 'numeric', maxlength: '2', autocomplete: 'off',
      'aria-label': `Handicap for the visitor, ${name}, ${names[team]}, rink ${rink.code}`, onchange: changeVisitorNumber,
    });
    const box = picker({
      label: `${name}, ${names[team]}, rink ${rink.code}`,
      candidates: () => candidatesFor(slot),
      onnext: () => moveOn(slot),
      onpick: (choice) => {
        slot.explain('');
        if (!choice) return save(slot, null);
        const { player, visitor } = choice;
        save(slot, player ? { player_id: player.id, name: player.name, grade: player.grade } : { name: visitor });
        moveOn(slot);
      },
    });

    function changeVisitorNumber() {
      const typed = readNumber(visitorNumber);
      if (typed !== null && !(Number.isInteger(typed) && typed >= 1 && typed <= 10)) {
        return slot.explain('A visitor’s handicap is a whole number from 1 to 10.');
      }
      slot.explain('');
      save(slot, { ...personIn(slot), visitor_handicap: typed });
    }

    slot.focus = () => {
      box.input.focus({ preventScroll: true });
      box.input.scrollIntoView({ block: WIDE.matches ? 'nearest' : 'start' });
    };
    slot.blur = () => box.input.blur();
    slot.explain = (text) => { message.textContent = text; message.hidden = !text; };
    slot.update = () => {
      const person = personIn(slot);
      const isVisitor = Boolean(person && !person.player_id);
      const usually = person?.grade?.replace('+', '');
      box.show(person?.name ?? '');
      grade.textContent = isVisitor ? 'Visitor' : usually && positions.length > 1 && usually !== name ? person.grade : '';
      slot.node.classList.toggle('slot-tagged', Boolean(grade.textContent));
      playsOff.textContent = isVisitor ? '' : person?.plays_off ?? '';
      visitorNumber.hidden = !isVisitor;
      if (isVisitor && document.activeElement !== visitorNumber) {
        visitorNumber.value = person.visitor_handicap ?? '';
        visitorNumber.placeholder = person.plays_off ?? '?';
      }
    };
    slots.push(slot);
    slot.node = el('div', { class: 'slot' },
      el('span', { class: 'slot-position' }, name), el('div', { class: 'slot-person' }, box.node, grade), playsOff, visitorNumber, message);
    return slot;
  }

  // One rink --------------------------------------------------------------

  function rinkCard(rink) {
    const totals = {};
    const teams = TEAMS.map((team) => {
      totals[team] = el('span', { class: 'team-total' });
      const own = positions.map((_, i) => position(rink, team, i + 1));
      return { own, node: el('section', { class: `team team-${team}` },
        el('div', { class: 'split' }, el('h4', {}, names[team]), totals[team]), ...own.map(({ node }) => node)) };
    });
    const status = el('p', { class: 'soft' });
    const countAnyway = el('button', { class: 'button button-plain button-small', type: 'button', onclick: toggleCount });

    async function toggleCount() {
      const { count_anyway: counting } = latest(rink);
      try {
        await whileBusy(countAnyway, 'Saving…', async () => { session = await setCountAnyway(rink.id, !counting); });
        updateAll();
      } catch (error) {
        status.textContent = error.message;
      }
    }

    return {
      rink,
      node: el('article', { class: 'rink', id: `rink-${rink.code}` },
        el('h3', {}, `Rink ${rink.code}`),
        el('div', { class: 'teams' }, ...teams.map(({ node }) => node)),
        el('div', { class: 'rink-foot' }, status, countAnyway)),
      update() {
        const now = latest(rink);
        const saving = slots.some((slot) => slot.rink === rink && unsaved.has(slot));
        teams.forEach(({ own }) => own.forEach((slot) => slot.update()));
        TEAMS.forEach((team) => {
          totals[team].textContent = playersIn(now, team).length ? `Total ${now[`${team}_total`]}` : '';
        });
        status.textContent = saving ? (hasStopped() ? 'Not saved yet' : 'Saving…') : now.bonus_shots === null ? whyNotCounted(now, names) : bonusText(now, names);
        const uneven = TEAMS.every((team) => playersIn(now, team).length) && playersIn(now, 'teal').length !== playersIn(now, 'gold').length;
        countAnyway.hidden = !uneven;
        countAnyway.textContent = now.count_anyway ? 'Stop counting this rink' : 'Count it anyway';
      },
    };
  }

  // Handicaps that changed after the draw was made ------------------------

  const notice = el('div', { class: 'notice', hidden: true });
  function updateNotice() {
    const changed = session.rinks.flatMap(({ players: drawn }) => drawn).filter((p) => p.handicap_changed_to !== null);
    notice.hidden = !changed.length;
    if (!changed.length) return;
    const button = el('button', { class: 'button button-plain button-small', type: 'button', onclick: refresh }, 'Use the new handicaps');
    notice.replaceChildren(
      el('p', {}, `The handicap of ${changed.length > 3 ? plural(changed.length, 'player') : changed.map(({ name }) => name).join(', ')} changed after this draw was made.`),
      button);
    async function refresh() {
      try {
        await whileBusy(button, 'Saving…', async () => { session = await refreshHandicaps(session.id); });
        updateAll();
      } catch (error) {
        notice.append(problem(error));
      }
    }
  }

  // Choosing a rink on a phone --------------------------------------------

  const chooser = rinkChooser(cards, session, (card) => {
    cards.forEach((other) => { other.node.classList.toggle('rink-current', other === card); });
  });
  const wanted = cards.find(({ rink }) => rink.code === startAt);
  chooser.go(wanted ?? cards.find(({ rink }) => rink.players.length < positions.length * 2) ?? cards[0]);
  if (wanted && WIDE.matches) setTimeout(() => wanted.node.scrollIntoView({ block: 'center' }));

  updateAll();
  const greens = [...new Set(session.rinks.map(({ green }) => green))];
  return [
    el('p', { class: 'soft draw-help' }, 'Type part of a name and press Enter. A grade beside a name means that player usually plays another position.'),
    session.submitted_at && el('p', { class: 'note' }, 'This session is submitted. Every change here also corrects the handicaps.'),
    notice,
    chooser.top,
    ...greens.map((green) => el('section', { class: 'green' },
      el('h2', { class: 'green-name' }, `Green ${green}`),
      el('div', { class: 'rinks' }, ...cards.filter(({ rink }) => rink.green === green).map(({ node }) => node)))),
    chooser.bottom,
  ].filter(Boolean);
}

function rinkChooser(cards, session, onchange) {
  let current = cards[0];
  const places = positionsIn(session.game_type).length * 2;
  const select = dropdown({
    'aria-label': 'Rink', options: cards.map(({ rink }) => ({ value: rink.code, label: rink.code })),
    onchange: () => go(cards.find(({ rink }) => rink.code === select.value)),
  });
  const next = el('button', { class: 'button', type: 'button', onclick: () => { go(cards[cards.indexOf(current) + 1]); scrollTo(0, 0); } });
  const finish = el('a', { class: 'button draw-done', href: `#/sessions/${session.id}` }, 'Done');

  function go(card) {
    current = card;
    select.value = card.rink.code;
    const following = cards[cards.indexOf(card) + 1];
    next.hidden = !following;
    finish.classList.toggle('draw-last', !following);
    if (following) next.replaceChildren(`Next rink, ${following.rink.code}`, icon('forward'));
    onchange(card);
  }

  return {
    go,
    top: el('div', { class: 'rink-chooser' }, select),
    bottom: el('div', { class: 'draw-foot' }, el('div', { class: 'rink-chooser' }, next), finish),
    update() {
      const now = heldSession(session.id) ?? session;
      now.rinks.forEach((rink, i) => { select.options[i].textContent = `Rink ${rink.code}, ${rink.players.length} of ${places} placed`; });
    },
  };
}

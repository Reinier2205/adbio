import { el } from '../dom.js';
import { GRADES, deletePlayer, loadPlayers, savePlayer, setPlayerActive } from '../players.js';
import { bar } from '../ui/bar.js';
import { dropdown, field, readNumber, textInput } from '../ui/fields.js';
import { showSaved } from '../ui/saved.js';
import { openSheet } from '../ui/sheet.js';
import { loadingMessage, problem, whileBusy } from '../ui/states.js';
import { oneDecimal } from '../words.js';

const STARTING_HANDICAP = 10;

export function playerScreen({ params: [id], expired }) {
  const isNew = id === 'new';
  const heading = el('h1', { tabindex: '-1' }, isNew ? 'New player' : 'Player');
  const body = el('div', { class: 'page-body' }, loadingMessage('Loading the player…'));

  async function load() {
    try {
      const player = (await loadPlayers()).find((p) => p.id === id);
      if (!player) return body.replaceChildren(problem({ message: 'That player no longer exists.' }));
      heading.textContent = player.name;
      body.replaceChildren(...(player.active ? editForm(player) : removedPlayer(player)));
    } catch (error) {
      if (error.signedOut) expired(error);
      else body.replaceChildren(problem(error, load));
    }
  }

  if (isNew) body.replaceChildren(...editForm(null));
  else load();
  return {
    title: isNew ? 'New player' : 'Player',
    node: el('div', { class: 'page page-under-bar' }, bar({ back: { href: '#/players', label: 'Players' } }), heading, body),
  };
}

function editForm(player) {
  const message = el('div');
  const name = textInput({ autocapitalize: 'words', maxlength: '80', value: player?.name });
  const grade = dropdown({
    options: [...(player ? [] : [{ value: '', label: 'Choose a grade' }]), ...GRADES.map((value) => ({ value, label: value }))],
    value: player?.grade ?? '',
  });
  const handicap = textInput({ inputmode: 'decimal', maxlength: '4', value: oneDecimal(player?.handicap ?? STARTING_HANDICAP), oninput: showReason });
  const reason = textInput({ maxlength: '200' });
  const reasonField = field('Why does the handicap change?', reason, 'Kept in the player’s history, where they can read it.');
  reasonField.hidden = true;
  const save = el('button', { class: 'button', type: 'submit' }, player ? 'Save' : 'Add player');

  function showReason() {
    reasonField.hidden = !player || readNumber(handicap) === player.handicap;
  }

  function check() {
    if (name.value.trim().length < 2) return [name, 'Please type the player’s name and surname.'];
    if (!grade.value) return [grade, 'Please choose a grade.'];
    const typed = readNumber(handicap);
    if (typed === null || !(typed >= 1 && typed <= 10) || typed !== Number(typed.toFixed(1))) {
      return [handicap, 'A handicap is from 1.0 to 10.0, with one decimal.'];
    }
    if (!reasonField.hidden && !reason.value.trim()) return [reason, 'Please say why the handicap changes.'];
    return null;
  }

  async function submit(event) {
    event.preventDefault();
    message.replaceChildren();
    const fault = check();
    if (fault) {
      message.replaceChildren(problem({ message: fault[1] }));
      fault[0].focus();
      return;
    }
    const typed = readNumber(handicap);
    try {
      await whileBusy(save, 'Saving…', () => savePlayer({
        id: player?.id, name: name.value, grade: grade.value,
        handicap: typed === player?.handicap ? null : typed, reason: reason.value,
      }));
      done(player ? 'Player saved' : `${name.value.trim()} added`);
    } catch (error) {
      message.replaceChildren(problem(error));
    }
  }

  const remove = () => openSheet({
    title: `Remove ${player.name}?`,
    content: [el('p', {}, 'They disappear from the club list and from the draw. Their history is kept, and you can bring them back.')],
    action: 'Remove player', busyText: 'Removing…',
    run: async () => { await setPlayerActive(player.id, false); done(`${player.name} removed`); },
  });

  return [
    el('form', { class: 'form', novalidate: true, onsubmit: submit },
      field('Name and surname', name),
      field('Grade', grade),
      field('Handicap', handicap, player ? undefined : 'New players start at 10. The strongest players are 1.'),
      reasonField, message, save),
    ...(player ? [el('a', { class: 'button button-plain', href: `#/players/${player.id}/history` }, 'Games and handicap history'),
      el('button', { class: 'button button-quiet', type: 'button', onclick: remove }, 'Remove from the club list')] : []),
  ];
}

function removedPlayer(player) {
  const message = el('div');

  async function bringBack({ currentTarget }) {
    message.replaceChildren();
    try {
      await whileBusy(currentTarget, 'Saving…', () => setPlayerActive(player.id, true));
      done(`${player.name} is back on the list`);
    } catch (error) {
      message.replaceChildren(problem(error));
    }
  }

  const deleteForGood = () => openSheet({
    title: `Delete ${player.name} for good?`,
    content: [el('p', {}, 'This cannot be undone. It only works for someone who has never been in a draw.')],
    action: 'Delete for good', busyText: 'Deleting…',
    run: async () => { await deletePlayer(player.id); done(`${player.name} deleted`); },
  });

  return [
    el('p', {}, `Removed from the club list. Their handicap was ${oneDecimal(player.handicap)}.`),
    message,
    el('button', { class: 'button', type: 'button', onclick: bringBack }, 'Bring back'),
    el('button', { class: 'button button-quiet', type: 'button', onclick: deleteForGood }, 'Delete for good'),
  ];
}

function done(text) {
  showSaved(text);
  location.hash = '#/players';
}

import { el } from '../dom.js';
import { listSessions, loadGreens, loadSession, saveSession } from '../sessions.js';
import { bar } from '../ui/bar.js';
import { dropdown, field, readNumber, textInput } from '../ui/fields.js';
import { showSaved } from '../ui/saved.js';
import { segmented } from '../ui/segmented.js';
import { loadingMessage, problem, whileBusy } from '../ui/states.js';
import { GAME_TYPES, PERIODS } from '../words.js';

// Sets up a new session, or changes the details of one that exists.
export function sessionFormScreen({ params: [id], expired }) {
  const title = id ? 'Session details' : 'New session';
  const body = el('div', { class: 'page-body' });

  async function load() {
    body.replaceChildren(loadingMessage('Loading…'));
    try {
      const [greens, sessions, session] = await Promise.all([loadGreens(), listSessions(), id && loadSession(id)]);
      body.replaceChildren(form(greens, sessions, session || null));
    } catch (error) {
      if (error.signedOut) expired(error);
      else body.replaceChildren(problem(error, load));
    }
  }

  load();
  return {
    title,
    node: el('div', { class: 'page page-under-bar' },
      bar(id ? { back: { href: `#/sessions/${id}`, label: 'Session' } } : {}),
      el('h1', { tabindex: '-1' }, title),
      body),
  };
}

function form(greens, sessions, session) {
  // Picked once, so trying again after a lost signal never makes a second session.
  const id = session?.id ?? crypto.randomUUID();
  const now = new Date();
  let period = session?.period ?? PERIODS[now.getHours() < 12 ? 0 : now.getHours() < 17 ? 1 : 2].value;

  const message = el('div');
  const sameTime = el('p', { class: 'note', role: 'status' });
  const date = textInput({ type: 'date', value: session?.date ?? localDate(now), onchange: checkSameTime });
  const gameType = dropdown({ options: GAME_TYPES, value: session?.game_type ?? 'fours' });
  const ends = textInput({ inputmode: 'numeric', maxlength: '2', value: session?.ends });
  const name = textInput({ maxlength: '80', value: session?.title });
  const save = el('button', { class: 'button', type: 'submit' }, session ? 'Save' : 'Continue to the draw');
  const inPlay = session ? session.rinks.map(({ code }) => code) : null;
  const boxes = greens.flatMap(({ code, rinks }) => {
    const names = Array.from({ length: rinks }, (_, i) => `${code}${i + 1}`);
    // A rink that was taken out of the settings later still belongs to this session.
    const older = session?.rinks.filter((rink) => rink.green === code && !names.includes(rink.code)).map((rink) => rink.code) ?? [];
    return [...names, ...older].map((value) => el('input', {
      type: 'checkbox', name: code, value, checked: inPlay ? inPlay.includes(value) : true,
    }));
  });

  function checkSameTime() {
    const clash = sessions.some((other) => other.id !== id && other.date === date.value && other.period === period);
    sameTime.textContent = clash ? `There is already a session on this date in the ${period}. This will be another one.` : '';
  }

  async function submit(event) {
    event.preventDefault();
    message.replaceChildren();
    const count = readNumber(ends);
    if (!Number.isInteger(count) || count < 1) {
      message.replaceChildren(problem({ message: 'Please type the number of ends.' }));
      ends.focus();
      return;
    }
    try {
      await whileBusy(save, 'Saving…', () => saveSession(id, {
        date: date.value || null, period, title: name.value, gameType: gameType.value, ends: count,
        rinks: boxes.filter(({ checked }) => checked).map(({ value }) => value),
      }));
      if (session) showSaved('Session saved');
      location.replace(session ? `#/sessions/${id}` : `#/sessions/${id}/draw`);
    } catch (error) {
      message.replaceChildren(problem(error));
    }
  }

  checkSameTime();
  return el('form', { class: 'form', novalidate: true, onsubmit: submit },
    field('Date', date),
    segmented({
      label: 'Time of day', name: 'period', showLabel: true, options: PERIODS, value: period,
      onchange: (value) => { period = value; checkSameTime(); },
    }),
    sameTime,
    field('Game type', gameType),
    field('Number of ends', ends),
    field('Title', name, 'Only if you want one, such as Club Day.'),
    ...greens.map(({ code }) => rinkChoice(code, boxes.filter((box) => box.name === code))),
    message,
    save);
}

function rinkChoice(green, boxes) {
  const allOrNone = el('button', { class: 'button button-quiet button-small', type: 'button', onclick: toggleAll });
  const nameButton = () => { allOrNone.textContent = boxes.some(({ checked }) => checked) ? 'Use none' : 'Use all'; };

  function toggleAll() {
    const use = !boxes.some(({ checked }) => checked);
    boxes.forEach((box) => { box.checked = use; });
    nameButton();
  }

  nameButton();
  return el('fieldset', { onchange: nameButton },
    el('legend', { class: 'visually-hidden' }, `Rinks in play on green ${green}`),
    el('div', { class: 'split' }, el('p', { class: 'strong', 'aria-hidden': 'true' }, `Rinks on green ${green}`), allOrNone),
    el('div', { class: 'choices' }, ...boxes.map((box) => el('label', { class: 'choice' }, box, el('span', {}, box.value)))));
}

const localDate = (now) => [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

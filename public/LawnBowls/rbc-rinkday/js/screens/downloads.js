import { csv } from '../csv.js';
import { el } from '../dom.js';
import { icon } from '../icons.js';
import { loadPlayers } from '../players.js';
import { loadAllHistory, loadAllSessions } from '../reports.js';
import { saveFile } from '../save-file.js';
import { loadSettings } from '../settings.js';
import { historyTable, playersTable, rinksTable, teamsTable } from '../tables.js';
import { dropdown, field } from '../ui/fields.js';
import { loadingPage } from '../ui/loading-page.js';
import { showSaved } from '../ui/saved.js';
import { byTime, plural, sessionName } from '../words.js';
import { xlsx } from '../xlsx.js';

// Everything is loaded before the first tap, because a phone only opens its share sheet straight after one.
export function downloadsScreen({ expired }) {
  return loadingPage({
    title: 'Downloads', expired,
    load: () => Promise.all([loadPlayers(), loadAllSessions(), loadAllHistory(), loadSettings()]),
    draw: ([players, sessions, history, { team_names: names }]) => downloads({ players, sessions: sessions.sort((a, b) => byTime(b, a)), history, names }),
  });
}

function downloads({ players, sessions, history, names }) {
  const which = dropdown({
    options: [{ value: '', label: 'Everything' }, ...sessions.map((session) => ({ value: session.id, label: sessionName(session) }))],
    value: '', onchange: showTables,
  });
  const list = el('ul', { class: 'group' });

  function tables() {
    const chosen = sessions.filter(({ id }) => !which.value || id === which.value);
    const played = [rinksTable(chosen, names), teamsTable(chosen, names)];
    return which.value ? played : [playersTable(players), ...played, historyTable(history)];
  }

  async function save(label, extension, blob) {
    const session = sessions.find(({ id }) => id === which.value);
    const about = session ? `${session.date} ${session.period}` : new Date().toLocaleDateString('en-CA');
    if (await saveFile(`Rink day ${about}${label}.${extension}`, blob)) showSaved('File ready');
  }

  function showTables() {
    list.replaceChildren(...tables().map((table) => el('li', {}, el('button', {
      class: 'row', type: 'button', onclick: () => save(`, ${table.name.toLowerCase()}`, 'csv', csv(table)),
    }, el('span', { class: 'row-main' },
      el('span', { class: 'row-title' }, table.name), el('span', { class: 'soft' }, plural(table.rows.length, 'row'))), icon('download')))));
  }

  showTables();
  return [
    el('p', { class: 'note' }, 'These files hold members’ names and handicaps. Share them only with people who need them.'),
    field('What to download', which),
    el('button', { class: 'button', type: 'button', onclick: () => save('', 'xlsx', xlsx(tables())) }, 'Download for Excel'),
    el('section', { class: 'stack' },
      el('h2', {}, 'Or one table as CSV'),
      list),
  ];
}

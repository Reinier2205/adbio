// Starts the app, decides which screen a person may see, and moves between screens.
import { loadPerson, signOut } from './account.js';
import { config } from './config.js';
import { el } from './dom.js';
import { forgetMyRinks } from './my-rinks.js';
import { tidyPhotos } from './photos.js';
import { forgetPlayers } from './players.js';
import { forgetUnsaved } from './save-queue.js';
import { changesScreen } from './screens/changes.js';
import { clubScreen } from './screens/club.js';
import { downloadsScreen } from './screens/downloads.js';
import { drawScreen } from './screens/draw.js';
import { fairnessScreen } from './screens/fairness.js';
import { greensScreen } from './screens/greens.js';
import { handicapsScreen } from './screens/handicaps.js';
import { helpScreen } from './screens/help.js';
import { historyScreen } from './screens/history.js';
import { homeScreen } from './screens/home.js';
import { memberScreen } from './screens/member.js';
import { membersScreen } from './screens/members.js';
import { myRinkScreen } from './screens/my-rink.js';
import { playerScreen } from './screens/player.js';
import { playersScreen } from './screens/players.js';
import { resultsScreen } from './screens/results.js';
import { rulesScreen } from './screens/rules.js';
import { scoreScreen } from './screens/score.js';
import { scoresScreen } from './screens/scores.js';
import { sessionFormScreen } from './screens/session-form.js';
import { sessionScreen } from './screens/session.js';
import { shareDrawScreen, shareResultsScreen } from './screens/share.js';
import { signInScreen } from './screens/sign-in.js';
import { testRoleScreen } from './screens/test-role.js';
import { waitingScreen } from './screens/waiting.js';
import { forgetSession } from './sessions.js';
import { loadingMessage, problem } from './ui/states.js';

// The database decides what each person gets. This only decides which screens are offered.
const everyone = [
  [/^#\/players$/, playersScreen],
  [/^#\/players\/([\w-]+)\/history$/, historyScreen],
  [/^#\/my-rink\/([\w-]+)$/, myRinkScreen],
  [/^#\/sessions\/([\w-]+)\/results$/, resultsScreen],
];
const adminsOnly = [
  [/^#\/players\/([\w-]+)$/, playerScreen],
  [/^#\/sessions\/new$/, sessionFormScreen],
  [/^#\/sessions\/([\w-]+)$/, sessionScreen],
  [/^#\/sessions\/([\w-]+)\/details$/, sessionFormScreen],
  [/^#\/sessions\/([\w-]+)\/draw(?:\/(\w+))?$/, drawScreen],
  [/^#\/sessions\/([\w-]+)\/scores$/, scoresScreen],
  [/^#\/sessions\/([\w-]+)\/scores\/(\w+)$/, scoreScreen],
  [/^#\/sessions\/([\w-]+)\/share$/, shareDrawScreen],
  [/^#\/sessions\/([\w-]+)\/results\/share$/, shareResultsScreen],
  [/^#\/members$/, membersScreen],
  [/^#\/members\/([\w-]+)$/, memberScreen],
  [/^#\/sessions\/([\w-]+)\/handicaps$/, handicapsScreen],
  [/^#\/club$/, clubScreen],
  [/^#\/club\/fairness$/, fairnessScreen],
  [/^#\/club\/rules$/, rulesScreen],
  [/^#\/club\/greens$/, greensScreen],
  [/^#\/club\/downloads$/, downloadsScreen],
  [/^#\/club\/changes$/, changesScreen],
];
const container = document.getElementById('screen');
let person = null;
let shown = null; // The address on show, and how deep it is: Home is 0, a rink's score is 4.
let swiped = false;

function find() {
  const help = location.hash.match(/^#\/help(?:\/(\w+))?(?:\/(\w+))?$/);
  if (help) return { address: help[0], depth: help[0].split('/').length - 1, screen: helpScreen, params: help.slice(1) };
  if (!person) return { address: 'sign-in', depth: 0, screen: signInScreen };
  if (person.test_player && location.hash === '#/test') return { address: '#/test', depth: 1, screen: testRoleScreen };
  if (!person.approved) return { address: 'waiting', depth: 0, screen: waitingScreen };
  const address = location.hash;
  for (const [pattern, screen] of person.role === 'admin' ? [...everyone, ...adminsOnly] : everyone) {
    const match = address.match(pattern);
    if (match) return { address, depth: address.split('/').length - 1, screen, params: match.slice(1) };
  }
  return { address: '#/', depth: 0, screen: homeScreen };
}

function show(next = find(), details = {}) {
  const { title, node } = next.screen({ person, params: next.params, reload, leave, expired, startOver, ...details });
  const move = shown && next.depth < shown.depth ? 'back' : 'forward';
  const first = !shown;
  const draw = () => {
    container.replaceChildren(node);
    document.title = title === 'Home' ? config.appName : `${title} · ${config.appName}`;
    scrollTo(0, 0);
    node.querySelector('[data-start]')?.scrollIntoView();
    if (!first) node.querySelector('h1').focus({ preventScroll: true });
  };
  shown = next;
  // Safari already slides the page when someone swipes back, so do not slide it twice.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (first || swiped || still || !document.startViewTransition) draw();
  else {
    document.documentElement.dataset.move = move;
    document.startViewTransition(draw);
  }
  swiped = false;
}

async function start() {
  container.replaceChildren(loadingMessage('Opening…'));
  try {
    person = await loadPerson();
    if (person?.test_player && person.just_signed_in) history.replaceState(null, '', '#/test');
    show();
    if (person?.role === 'admin') tidyPhotos();
  } catch (error) {
    if (error.signedOut) expired(error);
    else container.replaceChildren(el('div', { class: 'page page-centred' }, problem(error, start)));
  }
}

async function reload() {
  person = await loadPerson();
  if (find().address !== shown.address) show();
}

// The same sign-in with another role, so nothing that was loaded before may stay.
async function startOver() {
  const latest = await loadPerson();
  forgetEverything();
  person = latest;
  history.replaceState(null, '', '#/');
  show();
}

async function leave() {
  await signOut();
  expired();
}

function forgetEverything() {
  forgetPlayers();
  forgetSession();
  forgetMyRinks();
  forgetUnsaved();
}

function expired(error) {
  person = null;
  forgetEverything();
  history.replaceState(null, '', location.pathname);
  show(find(), { error });
}

addEventListener('popstate', (event) => { swiped = event.hasUAVisualTransition === true; });
addEventListener('hashchange', () => { if (shown && find().address !== shown.address) show(); });

document.title = config.appName;
start();

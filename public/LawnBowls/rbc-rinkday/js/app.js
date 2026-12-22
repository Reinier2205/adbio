// Starts the app, decides which screen a person may see, and moves between screens.
import { loadPerson, signOut } from './account.js';
import { config } from './config.js';
import { el } from './dom.js';
import { forgetPlayers } from './players.js';
import { homeScreen } from './screens/home.js';
import { playersScreen } from './screens/players.js';
import { signInScreen } from './screens/sign-in.js';
import { waitingScreen } from './screens/waiting.js';
import { loadingMessage, problem } from './ui/states.js';

const screens = { '#/': homeScreen, '#/players': playersScreen };
const container = document.getElementById('screen');
let person = null;
let shown = null;
let swiped = false;

function currentScreen() {
  if (!person) return signInScreen;
  if (!person.approved) return waitingScreen;
  return screens[location.hash] ?? homeScreen;
}

function show(screen, details = {}) {
  const { title, node } = screen({ person, reload, leave, expired, ...details });
  const move = screen === homeScreen ? 'back' : 'forward';
  const draw = () => {
    container.replaceChildren(node);
    document.title = title === 'Home' ? config.appName : `${title} · ${config.appName}`;
    scrollTo(0, 0);
    if (shown) node.querySelector('h1').focus({ preventScroll: true });
    shown = screen;
  };
  // Safari already slides the page when someone swipes back, so do not slide it twice.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!shown || shown === screen || swiped || still || !document.startViewTransition) draw();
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
    show(currentScreen());
  } catch (error) {
    if (error.signedOut) expired(error);
    else container.replaceChildren(el('div', { class: 'page page-centred' }, problem(error, start)));
  }
}

async function reload() {
  person = await loadPerson();
  if (currentScreen() !== shown) show(currentScreen());
}

async function leave() {
  await signOut();
  expired();
}

function expired(error) {
  person = null;
  forgetPlayers();
  history.replaceState(null, '', location.pathname);
  show(signInScreen, { error });
}

addEventListener('popstate', (event) => { swiped = event.hasUAVisualTransition === true; });
addEventListener('hashchange', () => { if (person && currentScreen() !== shown) show(currentScreen()); });

document.title = config.appName;
start();

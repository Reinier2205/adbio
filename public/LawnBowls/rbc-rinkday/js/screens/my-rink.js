import { el } from '../dom.js';
import { heldRink, loadMyRinks, setMyScore } from '../my-rinks.js';
import { bar } from '../ui/bar.js';
import { photoBox } from '../ui/photo-box.js';
import { rinkOutcome, scoreForm, teamPair, teamPositions } from '../ui/score-form.js';
import { loadingMessage, problem } from '../ui/states.js';
import { bonusText, isCounted, positionsIn, sessionKind, sessionName, whereYouPlay } from '../words.js';

// Who you play with and against. A skip also enters the score here, until the convenor submits.
export function myRinkScreen({ params: [id], expired }) {
  const heading = el('h1', { tabindex: '-1' }, 'My rink');
  const about = el('div', { class: 'soft' });
  const body = el('div', { class: 'page-body' });
  let shown = null;
  let photo = null; // Kept while the rest is drawn again, because someone may be adding one.

  function show(session) {
    if (JSON.stringify(session) === JSON.stringify(shown)) return;
    shown = session;
    heading.textContent = `Rink ${session.rink.code}`;
    about.replaceChildren(el('p', {}, sessionName(session)), el('p', {}, sessionKind(session)));
    if (session.my_slot === positionsIn(session.game_type).length) {
      photo ??= photoBox(session.rink, session.can_score);
      photo.allow(session.can_score);
    } else photo = null;
    body.replaceChildren(...rinkDetails(session, (latest) => { shown = latest; }), ...(photo ? [photo.node] : []));
  }

  async function load() {
    if (!shown) body.replaceChildren(loadingMessage('Loading your rink…'));
    try {
      await loadMyRinks();
      const session = heldRink(id);
      if (session) show(session);
      else {
        about.replaceChildren();
        body.replaceChildren(el('p', {}, 'You are not in this draw any more, or its results are out.'),
          el('a', { class: 'button', href: '#/' }, 'Go to Home'));
      }
    } catch (error) {
      if (error.signedOut) expired(error);
      else if (!shown) body.replaceChildren(problem(error, load));
    }
  }

  // The other skip may have entered the score while this phone was in a pocket. Never replaces a score being typed.
  function lookAgain() {
    if (!body.isConnected) document.removeEventListener('visibilitychange', lookAgain);
    else if (!document.hidden && !isTyping()) load();
  }
  const isTyping = () => [...body.querySelectorAll('.score-input')].some((input) => input.value !== input.defaultValue);

  if (heldRink(id)) show(heldRink(id));
  load();
  document.addEventListener('visibilitychange', lookAgain);
  return {
    title: 'My rink',
    node: el('div', { class: 'page page-under-bar' }, bar(), el('div', {}, heading, about), body),
  };
}

const ASK = 'Please ask the convenor to complete the draw.';

function rinkDetails(session, onsave) {
  const { rink, team_names: names } = session;
  const people = (team) => teamPositions(rink, team, session.game_type, { team: session.my_team, slot: session.my_slot });
  const bonus = !isCounted(rink) && bonusText(rink, names);
  const you = el('p', {}, `You play ${whereYouPlay(session)}.${bonus ? ` ${bonus}.` : ''}`);

  if (session.can_score) {
    return [you, ...scoreForm({
      rink, names, people, fix: ASK,
      save: async (teal, gold) => {
        const latest = await setMyScore(rink.id, teal, gold);
        onsave(latest);
        return { rink: latest.rink };
      },
    })];
  }
  const played = rink.score_teal !== null || rink.score_gold !== null;
  return [
    you,
    teamPair(names, (team) => [people(team)]),
    ...(played ? rinkOutcome(rink, names, ASK) : [el('p', { class: 'soft' }, 'The skips enter the score here after the game.')]),
    session.submitted_at && el('p', { class: 'note' }, 'The convenor has closed the scores. You will see the full results on Home when they are released.'),
  ].filter(Boolean);
}

import { el } from '../dom.js';
import { icon } from '../icons.js';
import { setScores } from '../sessions.js';
import { photoBox } from '../ui/photo-box.js';
import { scoreForm, teamNames } from '../ui/score-form.js';
import { sessionPage } from '../ui/session-page.js';
import { problem } from '../ui/states.js';

// The convenor's score entry: one rink after the other.
export function scoreScreen({ params: [id, code], expired }) {
  return sessionPage({
    id, title: `Rink ${code}`, back: { href: `#/sessions/${id}/scores`, label: 'Scores' }, keepHeld: true, expired,
    draw: (session) => enterScore(session, code),
  });
}

function enterScore(session, code) {
  const find = ({ rinks }) => rinks.find((rink) => rink.code === code);
  const rink = find(session);
  if (!rink) return [problem({ message: `Rink ${code} is not in play in this session.` })];
  return [
    session.submitted_at && el('p', { class: 'note' }, 'This session is submitted. Saving a new score also corrects the handicaps.'),
    ...scoreForm({
      rink, next: nextStep(session, code), names: session.team_names,
      people: (team) => teamNames(rink, team),
      fix: el('a', { class: 'text-link', href: `#/sessions/${session.id}/draw/${code}` }, 'Complete the draw'),
      save: async (teal, gold) => {
        const latest = await setScores(rink.id, teal, gold);
        return { rink: find(latest), next: nextStep(latest, code) };
      },
    }),
    photoBox(rink, true).node,
  ];
}

function nextStep(session, code) {
  const next = session.rinks.find((rink) => rink.players.length && rink.code !== code && (rink.score_teal === null || rink.score_gold === null));
  return next ? el('a', { class: 'button', href: `#/sessions/${session.id}/scores/${next.code}` }, `Next rink, ${next.code}`, icon('forward'))
    : el('a', { class: 'button', href: `#/sessions/${session.id}/results` }, 'See the results', icon('forward'));
}

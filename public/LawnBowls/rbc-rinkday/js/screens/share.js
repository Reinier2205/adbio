import { el } from '../dom.js';
import { drawText, resultsText } from '../share-text.js';
import { dropdown, field } from '../ui/fields.js';
import { showSaved } from '../ui/saved.js';
import { sessionPage } from '../ui/session-page.js';
import { problem } from '../ui/states.js';
import { placedIn, plural, positionsIn } from '../words.js';

// A phone has its own share sheet with WhatsApp in it. On a laptop, copying is quicker.
const ON_PHONE = Boolean(navigator.share) && matchMedia('(pointer: coarse)').matches;

export function shareDrawScreen({ params: [id], expired }) {
  return sessionPage({ id, title: 'Share the draw', expired, draw: shareDraw });
}

export function shareResultsScreen({ params: [id], expired }) {
  return sessionPage({
    id, title: 'Share the results', back: { href: `#/sessions/${id}/results`, label: 'Results' }, expired,
    draw: (session) => (session.released_at ? shareBox(() => resultsText(session)).nodes
      : [el('p', {}, 'Release the results first. Then you can share them here.')]),
  });
}

function shareDraw(session) {
  const rinks = session.rinks.filter(({ players }) => players.length);
  if (!rinks.length) {
    return [el('p', {}, 'Nobody is in the draw yet.'), el('a', { class: 'button', href: `#/sessions/${session.id}/draw` }, 'Make the draw')];
  }
  const open = rinks.length * positionsIn(session.game_type).length * 2 - placedIn(session);
  const choice = dropdown({
    options: [{ value: '', label: 'The whole draw' }, ...rinks.map(({ code }) => ({ value: code, label: `Only rink ${code}` }))],
    onchange: () => box.update(),
  });
  const box = shareBox(() => drawText(session, choice.value));
  return [
    open > 0 && el('p', { class: 'note' }, `${plural(open, 'place is', 'places are')} still open on these rinks.`),
    field('What to share', choice),
    ...box.nodes,
  ];
}

function shareBox(text) {
  const message = el('div');
  const preview = el('p', { class: 'share-text', tabindex: '0', 'aria-label': 'The message' });
  const whatsApp = el('a', { class: 'button button-plain', target: '_blank', rel: 'noopener' }, 'Open WhatsApp');
  const button = (label, style, onclick) => el('button', { class: `button ${style}`, type: 'button', onclick }, label);

  function update() {
    preview.textContent = text();
    whatsApp.href = `https://wa.me/?text=${encodeURIComponent(text())}`;
  }

  async function share() {
    message.replaceChildren();
    try {
      await navigator.share({ text: text() });
    } catch (error) {
      if (error.name !== 'AbortError') message.replaceChildren(problem({ message: 'Sharing did not open. Copy the message and paste it in WhatsApp.' }));
    }
  }

  async function copy() {
    message.replaceChildren();
    try {
      await navigator.clipboard.writeText(text());
      showSaved('Copied. Paste it in WhatsApp');
    } catch {
      getSelection().selectAllChildren(preview);
      message.replaceChildren(problem({ message: 'Your browser did not allow copying. The message is selected, so copy it by hand.' }));
    }
  }

  update();
  return {
    update,
    nodes: [
      message,
      el('div', { class: 'stack' }, ...(ON_PHONE
        ? [button('Share', '', share), button('Copy the message', 'button-plain', copy)]
        : [button('Copy the message', '', copy), whatsApp])),
      el('section', { class: 'stack' }, el('h2', {}, 'The message'), preview),
    ],
  };
}

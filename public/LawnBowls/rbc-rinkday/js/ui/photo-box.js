import { el } from '../dom.js';
import { loadPhoto, removePhoto, savePhoto, shrink } from '../photos.js';
import { showSaved } from './saved.js';
import { openSheet } from './sheet.js';
import { problem } from './states.js';

// The scoreboard photo of one rink: add it, look at it, replace it or remove it.
// For someone who may only look, nothing shows until there is a photo.
export function photoBox({ id, code }, mayChange) {
  const body = el('div', { class: 'stack' });
  const box = el('section', { class: 'stack', hidden: !mayChange }, el('h2', {}, 'Scoreboard photo'), body);
  let photo = null;
  let address = null;

  const view = (picture) => {
    URL.revokeObjectURL(address);
    address = URL.createObjectURL(picture);
    return el('img', { class: 'photo', src: address, alt: `The scoreboard of rink ${code}` });
  };

  const choose = (label) => el('label', { class: 'button button-plain' }, label, el('input', {
    class: 'visually-hidden', type: 'file', accept: 'image/*',
    onchange: ({ target }) => { if (target.files[0]) add(target.files[0]); },
  }));

  function show() {
    box.hidden = !photo && !mayChange;
    if (photo) {
      body.replaceChildren(view(photo.picture), ...(mayChange ? [
        choose('Replace the photo'),
        el('button', { class: 'button button-quiet', type: 'button', onclick: askToRemove }, 'Remove the photo'),
      ] : []));
    } else {
      body.replaceChildren(
        el('p', { class: 'soft' }, 'Optional. The photo is proof if someone asks about the score later. The score you type is what counts.'),
        choose('Add a photo'),
        el('p', { class: 'soft' }, 'Only the scoreboard, please. No people.'));
    }
  }

  async function add(file) {
    let picture;
    try {
      picture = await shrink(file);
    } catch (error) {
      show();
      body.append(problem(error));
      return;
    }
    send(picture);
  }

  async function send(picture) {
    const status = el('p', { class: 'soft', role: 'status' }, 'Saving the photo…');
    body.replaceChildren(view(picture), status);
    try {
      photo = await savePhoto(id, picture, photo);
      show();
      showSaved('Photo saved');
    } catch (error) {
      if (error.refused) show();
      else status.remove();
      body.append(problem({ message: `The photo is not saved. ${error.message}` }, error.refused ? undefined : () => send(picture)));
    }
  }

  const askToRemove = () => openSheet({
    title: 'Remove this photo?', content: [el('p', {}, 'The photo is deleted. The score stays.')], action: 'Remove the photo', busyText: 'Removing…',
    run: async () => {
      await removePhoto(id, photo);
      photo = null;
      show();
    },
  });

  async function load() {
    body.replaceChildren(el('p', { class: 'soft', role: 'status' }, 'Looking for a photo…'));
    try {
      photo = await loadPhoto(id);
      show();
    } catch (error) {
      box.hidden = false;
      body.replaceChildren(problem({ message: `We could not check for a photo. ${error.message}` }, load));
    }
  }

  load();
  return {
    node: box,
    allow(change) {
      if (change === mayChange) return;
      mayChange = change;
      if (body.querySelector('label') || photo) show();
    },
  };
}

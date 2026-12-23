import { el } from '../dom.js';
import { listMembers, nameOf, removeMember, saveMember } from '../members.js';
import { loadPlayers } from '../players.js';
import { bar } from '../ui/bar.js';
import { picker } from '../ui/picker.js';
import { showSaved } from '../ui/saved.js';
import { segmented } from '../ui/segmented.js';
import { openSheet } from '../ui/sheet.js';
import { loadingMessage, problem, whileBusy } from '../ui/states.js';

// One person: which player they are, whether they are an admin, and taking their access away.
export function memberScreen({ params: [id], person, reload, expired }) {
  const heading = el('h1', { tabindex: '-1' }, 'Member');
  const email = el('p', { class: 'soft' });
  const body = el('div', { class: 'page-body' }, loadingMessage('Loading…'));

  async function load() {
    try {
      const [members, players] = await Promise.all([listMembers(), loadPlayers()]);
      const member = members.find(({ user_id: userId }) => userId === id);
      if (!member) return body.replaceChildren(problem({ message: 'That person’s sign-in no longer exists.' }));
      heading.textContent = players.find((player) => player.id === member.player_id)?.name ?? nameOf(member);
      email.textContent = member.email;
      body.replaceChildren(...memberForm(member, members, players, member.email === person.email ? reload : null));
    } catch (error) {
      if (error.signedOut) expired(error);
      else body.replaceChildren(problem(error, load));
    }
  }

  load();
  return {
    title: 'Member',
    node: el('div', { class: 'page page-under-bar' },
      bar({ back: { href: '#/members', label: 'Members' } }), el('div', {}, heading, email), body),
  };
}

// reloadMe is only there when an admin opens their own page.
function memberForm(member, members, players, reloadMe) {
  let role = member.role;
  let playerId = member.player_id;
  const message = el('div');
  const save = el('button', { class: 'button', type: 'submit' }, member.approved ? 'Save' : 'Approve');
  const linkedTo = new Map(members.filter((other) => other.player_id && other !== member).map((other) => [other.player_id, other.email]));
  const showPlayer = () => box.show(players.find(({ id }) => id === playerId)?.name ?? '');
  const box = picker({
    label: 'Player',
    visitors: false,
    candidates: () => players.filter(({ active }) => active).map((player) => ({
      ...player, taken: linkedTo.has(player.id) ? `Linked to ${linkedTo.get(player.id)}` : undefined,
    })),
    onnext: () => save.focus(),
    onpick: (choice) => {
      playerId = choice?.player.id ?? null;
      showPlayer();
      if (choice) save.focus();
    },
  });
  showPlayer();

  async function submit(event) {
    event.preventDefault();
    message.replaceChildren();
    try {
      await whileBusy(save, 'Saving…', () => saveMember(member.user_id, playerId, role));
      if (reloadMe) await reloadMe();
      done(member.approved ? 'Member saved' : `${nameOf(member)} is approved`);
    } catch (error) {
      message.replaceChildren(problem(error));
    }
  }

  const remove = () => openSheet({
    title: `Remove ${nameOf(member)}?`,
    content: [el('p', {}, 'They can no longer see anything in the app. The player and their history stay. If they sign in again, they wait for approval like a new person.')],
    action: 'Remove their access', busyText: 'Removing…',
    run: async () => { await removeMember(member.user_id); done('Access removed'); },
  });

  return [
    !member.approved && el('p', { class: 'note' }, member.claimed_name
      ? `They typed “${member.claimed_name}”${member.claims_player ? '' : ' and say they are not on the player list'}.`
      : 'They have not sent a name yet. Check the email address before you approve them.'),
    el('form', { class: 'form', novalidate: true, onsubmit: submit },
      el('div', { class: 'field' }, el('span', {}, 'Player'), box.node,
        el('span', { class: 'hint' }, 'Type part of a name. Leave it empty for someone who is not on the player list.')),
      reloadMe ? el('p', { class: 'soft' }, 'You are an admin. Only another admin can change that.') : el('div', { class: 'stack' },
        segmented({
          label: 'What they can do', name: 'role', showLabel: true, value: role,
          options: [{ value: 'member', label: 'Member' }, { value: 'admin', label: 'Admin' }],
          onchange: (value) => { role = value; },
        }),
        el('p', { class: 'soft' }, 'An admin can change everything, including handicaps, and approve other people.')),
      message, save),
    !reloadMe && el('button', { class: 'button button-quiet', type: 'button', onclick: remove }, member.approved ? 'Remove their access' : 'Turn this person away'),
  ].filter(Boolean);
}

function done(text) {
  showSaved(text);
  location.hash = '#/members';
}

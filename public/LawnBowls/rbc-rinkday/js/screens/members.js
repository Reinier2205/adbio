import { el } from '../dom.js';
import { icon } from '../icons.js';
import { likelyPlayer, listMembers, nameOf, saveMember } from '../members.js';
import { loadPlayers } from '../players.js';
import { bar } from '../ui/bar.js';
import { showSaved } from '../ui/saved.js';
import { loadingMessage, problem, whileBusy } from '../ui/states.js';

// Who is waiting to be let in, and everyone who already is.
export function membersScreen({ expired }) {
  const body = el('div', { class: 'page-body' }, loadingMessage('Loading members…'));

  async function load() {
    try {
      const [members, players] = await Promise.all([listMembers(), loadPlayers()]);
      body.replaceChildren(...memberLists(members, players, load));
    } catch (error) {
      if (error.signedOut) expired(error);
      else body.replaceChildren(problem(error, load));
    }
  }

  load();
  return {
    title: 'Members',
    node: el('div', { class: 'page page-under-bar' }, bar(), el('h1', { tabindex: '-1' }, 'Members'), body),
  };
}

function memberLists(members, players, reload) {
  const playerNamed = new Map(players.map((player) => [player.id, player]));
  const waiting = members.filter(({ approved }) => !approved).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const approved = members.filter((member) => member.approved)
    .map((member) => ({ ...member, name: playerNamed.get(member.player_id)?.name ?? nameOf(member) }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return [
    el('section', { class: 'stack' },
      el('h2', {}, waiting.length ? `Waiting for you (${waiting.length})` : 'Waiting for you'),
      waiting.length ? el('ul', { class: 'group' }, ...waiting.map(waitingPerson))
        : el('p', { class: 'soft' }, 'Nobody is waiting. When someone new signs in, they appear here.')),
    el('section', { class: 'stack' },
      el('h2', {}, `Members (${approved.length})`),
      el('ul', { class: 'group' }, ...approved.map((member) => el('li', {}, el('a', { class: 'row', href: `#/members/${member.user_id}` },
        el('div', { class: 'row-main' },
          el('p', { class: 'row-title' }, member.name),
          el('p', { class: 'soft' }, [member.role === 'admin' && 'Admin', !member.player_id && 'Not linked to a player', member.email].filter(Boolean).join('. '))),
        icon('forward')))))),
  ];

  function waitingPerson(member) {
    const message = el('div');
    const match = likelyPlayer(member, players, members);
    const isGuest = member.claimed_name && !member.claims_player;
    const choose = (label, style) => el('a', { class: `button ${style}`, href: `#/members/${member.user_id}` }, label);

    async function approve({ currentTarget }) {
      message.replaceChildren();
      try {
        await whileBusy(currentTarget, 'Approving…', () => saveMember(member.user_id, match?.id ?? null, 'member'));
        showSaved(`${match?.name ?? nameOf(member)} is approved`);
        reload();
      } catch (error) {
        message.replaceChildren(problem(error));
      }
    }

    return el('li', { class: 'waiting stack' },
      el('p', { class: 'row-title' }, nameOf(member)),
      el('p', { class: 'soft' }, member.email),
      el('p', {}, explain()),
      message,
      ...(match || isGuest
        ? [el('button', { class: 'button', type: 'button', onclick: approve }, match ? `Approve as ${match.name}` : 'Approve without a player'),
          choose('Choose another player', 'button-quiet')]
        : [choose('Find their player', 'button-plain')]));

    function explain() {
      if (!member.claimed_name) return 'Signed in, but has not sent a name yet.';
      if (match) return `Matches ${match.name}, ${match.grade}, on the player list.`;
      return isGuest ? 'Says they are not on the player list.' : 'No free player has exactly this name.';
    }
  }
}

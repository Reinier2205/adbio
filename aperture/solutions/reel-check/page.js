import { bindInternalLinks, bindSteps, escapeHtml, layout, peek, stepsHtml } from '../../src/ui.js';
import { startWaiting, WAITING_STYLES } from './waiting.js';
import { THEME_STYLES } from './theme.js';
import { AIS, VERDICT_LABELS, buildHandover, findRepos, linksInPost, safeUrl } from './logic.js';

// The prompt people copy into Meta AI on the Instagram post.
const META_AI_PROMPT = `Paste the FULL CONTEXT of this post so I can copy it for another AI.

Include everything available:
- Caption text
- Video summary/overview 
- Video transcript if available
- On-screen text / OCR
- Top comments
- Creator bio + follower count + verification status
- Links in the bio, and any GitHub repos, tools or websites mentioned
- AI label if present

Put everything in one single block that I can copy. Don't summarise it, and don't add anything before or after the block.`;

// Opened by the iPhone shortcut: #paste goes straight to step 2.
const PASTE_HASH = '#paste';

// Reinier's shared copy. It has the Meta AI message inside, so share a new one if META_AI_PROMPT changes.
const SHORTCUT_URL = 'https://www.icloud.com/shortcuts/5856962139d540c59928eff60e67f52d';

/** One-time setup for people who want to start from Instagram or Facebook. */
const shortcutHtml = () => `
  <p>Then you can start from any post, without coming here first. You only do this once.</p>
  <h3>1. Add the shortcut</h3>
  <div class="actions"><a class="button primary" href="${SHORTCUT_URL}" target="_blank" rel="noopener noreferrer">Add the shortcut</a></div>
  <p class="rc-note">This opens Apple's Shortcuts page. Add it from there, then come back here.</p>
  ${peek('Or build it yourself', `<ol class="step-list">
    <li>Open the <strong>Shortcuts</strong> app and tap <strong>+</strong>. Name it <strong>Reel Check</strong>.</li>
    <li>Search for <strong>Choose from Menu</strong> and add it. Name the two choices <strong>Copy message</strong> and <strong>Check the answer</strong>.</li>
    <li>Add <strong>Text</strong> and drag it under Copy message. Paste the message in it.
      <div class="actions"><button class="button secondary" type="button" data-copy-message>Copy the message</button></div></li>
    <li>Add <strong>Copy to Clipboard</strong> and drag it under that Text.</li>
    <li>Add <strong>Open URLs</strong> and drag it under Check the answer. Paste the link in it.
      <div class="actions"><button class="button secondary" type="button" data-copy-link>Copy the link</button></div></li>
  </ol>`)}
  <h3>2. Choose how to start it</h3>
  <ul class="step-list">
    <li><strong>Double-tap the back of your phone:</strong> Settings, Accessibility, Touch, Back Tap, Double Tap, then Reel Check.</li>
    <li><strong>Action button</strong> (iPhone 15 Pro and later): Settings, Action Button, swipe to Shortcut, then Reel Check.</li>
    <li><strong>Your voice:</strong> say "Siri, Reel Check".</li>
  </ul>
  <h3>3. Use it</h3>
  <ol class="step-list">
    <li>See a post? Start the shortcut and tap <strong>Copy message</strong>.</li>
    <li>Paste it to Meta AI on that post, then copy the answer.</li>
    <li>Start the shortcut again, tap <strong>Check the answer</strong>, then <strong>Paste and check</strong>.</li>
  </ol>`;

const STYLES = `
  .rc-prompt { margin: 0; white-space: pre-wrap; font: 13px/1.5 ui-monospace, Consolas, monospace; background: #f6f1e8; border: 1px solid var(--line); border-radius: 10px; padding: 14px; }
  .step-panel p { margin: 0 0 10px; line-height: 1.55; font-size: 15px; }
  .step-panel .eyebrow { font-size: 10px; margin-bottom: 8px; }
  .step-panel h3 { margin: 18px 0 6px; font-size: 16px; }
  .rc-row { padding: 14px 0; border-top: 1px solid var(--line); }
  .rc-row:first-child { border-top: 0; padding-top: 0; }
  .step-panel .rc-row p { margin: 6px 0 0; }
  .step-panel .rc-note { color: var(--muted); font-size: 13px; }
  .rc-tag { display: inline-block; border-radius: 6px; padding: 3px 8px; font-size: 12px; font-weight: 700; background: #ece6db; color: #4d483f; }
  .rc-tag.good { background: #dcebdc; color: #1f5130; }
  .rc-tag.warn { background: #f7e6c4; color: #6b4604; }
  .rc-tag.bad { background: #f6d9d2; color: #83261a; }
  .rc-link { color: var(--accent); font-weight: 650; }
  .rc-notice { border-left: 4px solid var(--gold); background: #faf3e4; padding: 12px 14px; border-radius: 6px; font-size: 14px; line-height: 1.5; }
  .rc-handover { min-height: 260px; }
  .step-list .actions { margin: 8px 0 10px; }
  .step-panel .actions + .rc-note { margin-top: 8px; }
  @media (max-width: 700px) { .rc-apps .button { flex: 1 1 40%; } }
  .rc-apps .button { text-align: center; }
  .rc-saved { display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; padding: 12px 14px; }
`;

const VERDICT_TONE = { no_dm_needed: 'good', partly: 'warn' };

const tag = (label, tone = '') => `<span class="rc-tag ${tone}">${escapeHtml(label)}</span>`;
const bullets = (items) => `<ul class="step-list">${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
const link = (url, label) => `<a class="rc-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Some in-app browsers block the clipboard API.
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

/** Ask GitHub directly whether a repository exists. Runs in the browser, needs no key. */
async function checkRepo({ repo, inPost }) {
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}`, { signal: AbortSignal.timeout(10_000) });
    if (res.status === 404) return { repo, inPost, state: 'missing' };
    if (!res.ok) return { repo, inPost, state: 'unknown' };
    const data = await res.json();
    return {
      repo: data.full_name,
      inPost,
      state: 'found',
      description: data.description || '',
      stars: data.stargazers_count,
      created: data.created_at.slice(0, 10),
      pushed: data.pushed_at.slice(0, 10),
      license: data.license?.name || '',
      archived: data.archived,
    };
  } catch {
    return { repo, inPost, state: 'unknown' };
  }
}

function repoRow(item) {
  const label = { found: "It's there", missing: 'Not there' }[item.state] || "Couldn't check";
  const tone = { found: item.archived ? 'warn' : 'good', missing: 'bad' }[item.state] || '';
  const note = {
    found: `${item.stars?.toLocaleString('en-US')} people have starred it. Last updated ${item.pushed}.${item.archived ? ' The owner has stopped looking after it.' : ''}`,
    missing: "This page doesn't exist, or it's private.",
  }[item.state] || 'GitHub did not answer. Tap the link to look for yourself.';
  return `<div class="rc-row">
    ${tag(label, tone)} ${link(`https://github.com/${item.repo}`, item.repo)}
    ${item.description ? `<p>${escapeHtml(item.description)}</p>` : ''}
    <p class="rc-note">${escapeHtml(note)}</p>
    ${item.inPost ? '' : '<p class="rc-note">The reel didn\'t name this one exactly, so make sure it\'s the right one.</p>'}
  </div>`;
}

const orderedSteps = (items) => `<ol class="step-list">${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ol>`;

/** Step 3: the short answer first, details behind toggles. */
function resultsHtml({ context, analysis, repos, error }) {
  const github = repos.length ? peek(`Free code they mention (${repos.filter((item) => item.state === 'found').length} of ${repos.length} found)`, `
    <p class="rc-note">GitHub is a website where people share code for free. I looked these up for you. Only use code from people you trust.</p>
    ${repos.map(repoRow).join('')}`) : '';

  if (!analysis) {
    return `<p class="rc-notice">Sorry, I couldn't read this one right now.</p>
      <p>It's not you. Trying again often does the trick, or you can carry on without me.</p>
      <p><button class="button secondary" type="button" data-retry>Try again</button></p>${github}
      ${peek('What went wrong', `<p>${escapeHtml(error)}</p>`)}`;
  }

  const route = analysis.free_route || {};
  const claims = analysis.claims || [];
  const links = linksInPost(route.links, context);
  const howTo = [
    route.steps?.length ? orderedSteps(route.steps) : '',
    links.length ? `<ul class="step-list">${links.map((item) => `<li>${link(safeUrl(item.url), item.label || item.url)}</li>`).join('')}</ul>` : '',
  ].join('');

  return `
    <h3>${escapeHtml(analysis.title)}</h3>
    <p>${escapeHtml(analysis.what_it_is)}</p>
    <h3>Do you need to message them?</h3>
    <p>${tag(VERDICT_LABELS[route.verdict] || 'Unclear', VERDICT_TONE[route.verdict])}</p>
    <p>${escapeHtml(route.explanation)}</p>
    ${analysis.red_flags?.length ? `<h3>Watch out for</h3>${bullets(analysis.red_flags)}` : ''}
    <h3>Want to know more?</h3>
    ${howTo ? peek('How to do it yourself', howTo) : ''}
    ${claims.length ? peek(`Things to double-check (${claims.length})`, `
      <p class="rc-note">I haven't checked these yet. The next step helps you find out.</p>
      ${claims.map((item) => `<div class="rc-row">
        <p><strong>${escapeHtml(item.claim)}</strong></p>
        ${item.how_to_check ? `<p class="rc-note">${escapeHtml(item.how_to_check)}</p>` : ''}
      </div>`).join('')}`) : ''}
    ${github}
    ${analysis.creator_notes ? peek(`About the creator${analysis.creator_handle ? `: ${analysis.creator_handle}` : ''}`, `<p>${escapeHtml(analysis.creator_notes)}</p>`) : ''}
    ${analysis.missing_info?.length ? peek("What they didn't say", bullets(analysis.missing_info)) : ''}`;
}

/** Step 4: where to take it, with the prompt itself tucked away. */
function nextAiHtml({ analysis }) {
  const best = AIS[analysis?.best_ai?.id];
  const second = AIS[analysis?.runner_up?.id];
  const apps = new Map([best, second, ...Object.values(AIS).filter((ai) => ai.app !== 'Claude Code')]
    .filter(Boolean).map((ai) => [ai.app, ai]));
  const buttons = [...apps.values()].map((ai, index) => `<a class="button ${index === 0 ? 'primary' : 'secondary'}" data-open-ai href="${ai.url}" target="_blank" rel="noopener noreferrer">Ask ${escapeHtml(ai.app)}</a>`);

  return `
    <p>I wrote a message that asks an AI helper to check the facts and find the free version for you.</p>
    <p>Tap a button below. It copies the message and opens the app, so you just paste and send.</p>
    ${best ? `<p><strong>I'd ask ${escapeHtml(best.app)}.</strong> ${escapeHtml(analysis.best_ai.reason)} ${best.tip}</p>` : ''}
    ${second && second.app !== best?.app ? `<p><strong>${escapeHtml(second.app)} is good too.</strong> ${escapeHtml(analysis.runner_up.reason)} ${second.tip}</p>` : ''}
    <div class="actions rc-apps">${buttons.slice(0, 2).join('')}</div>
    ${peek('Ask a different one', `<div class="actions rc-apps" style="margin-top:0;">${buttons.slice(2).join('')}</div>`)}
    ${peek('See or change the message', `<label class="field">Your message
      <textarea class="rc-handover" id="handover"></textarea></label>
      <div class="actions"><button class="button secondary" type="button" id="copyHandover">Copy message</button></div>`)}
    ${analysis ? '<div class="actions"><button class="button secondary" type="button" id="saveBtn">Save this one</button></div>' : ''}`;
}

export function render(root, { api, toast, navigate, solution }) {
  root.innerHTML = layout({
    title: escapeHtml(solution.title),
    subtitle: escapeHtml(solution.description),
    showBack: true,
    body: `
      <style>${STYLES}${WAITING_STYLES}${THEME_STYLES}</style>
      <div class="stack">
        ${stepsHtml([
    {
      label: 'Get details',
      title: "First, let's get the details",
      body: `
        <ol class="step-list">
          <li>Tap <strong>Copy message</strong>.</li>
          <li>Open the post on Instagram or Facebook, tap Meta AI, and paste the message.</li>
          <li>Copy everything it says, then come back here.</li>
        </ol>
        <div class="actions">
          <button class="button primary" type="button" id="copyMeta">Copy message</button>
          <button class="button secondary" type="button" data-go="2">Done, next</button>
        </div>
        ${peek("See what you're copying", `<pre class="rc-prompt">${escapeHtml(META_AI_PROMPT)}</pre>`)}
        ${peek('Make it quicker on iPhone', shortcutHtml())}`,
    },
    {
      label: 'Paste it',
      title: 'Now paste it here',
      body: `
        <div id="waiting"></div>
        <div id="pasteForm">
        <p>Paste the whole thing, even if it looks long and messy. Saw a website or link in the reel? Add it at the end.</p>
        <label class="field">What Meta AI said
          <textarea id="context" placeholder="Paste it here…"></textarea>
        </label>
        <label class="field" style="margin-top:14px;">What are you hoping to do with it? (optional)
          <input type="text" id="goal" placeholder="e.g. Make one myself, for free">
        </label>
        <div class="actions">
          <button class="button secondary" type="button" data-go="1">Back</button>
          <button class="button primary" type="button" id="checkBtn">Paste and check</button>
        </div>
        </div>`,
    },
    {
      label: 'What I found',
      title: "Here's what I found",
      body: `
        <div id="results"></div>
        <div class="actions">
          <button class="button secondary" type="button" data-go="2">Back</button>
          <button class="button primary" type="button" data-go="4">Next: dig deeper</button>
        </div>`,
    },
    {
      label: 'Dig deeper',
      title: 'Want to dig deeper?',
      body: `
        <div id="nextAi"></div>
        <div class="actions">
          <button class="button secondary" type="button" data-go="3">Back</button>
          <button class="button secondary" type="button" id="restartBtn">Check another reel</button>
        </div>`,
    },
  ])}
        ${peek('Saved reels', `<p class="history-meta">Everyone who uses this page can see and delete these.</p>
          <div class="history" id="history"></div>`)}
      </div>`,
  });
  bindInternalLinks(root, navigate);

  const $ = (selector) => root.querySelector(selector);
  const contextEl = $('#context');
  const goalEl = $('#goal');
  const resultsEl = $('#results');
  const nextAiEl = $('#nextAi');
  const historyEl = $('#history');
  const steps = bindSteps(root, { unlocked: 2 });
  let current = null;
  let saved = [];

  async function copy(text, message) {
    toast(await copyText(text) ? message : "That didn't copy. Open the message and copy it by hand.");
  }

  function show(check) {
    current = check;
    resultsEl.innerHTML = resultsHtml(check);
    nextAiEl.innerHTML = nextAiHtml(check);
    $('#handover').value = buildHandover(check);
    steps.unlock(4);
    steps.go(3);
  }

  async function loadHistory() {
    try {
      saved = await api.listRecords(solution.id);
      historyEl.innerHTML = saved.map((row) => `<article class="history-item rc-saved">
        <div><strong>${escapeHtml(row.title || 'Untitled')}</strong><div class="history-meta">${escapeHtml(row.createdAt.slice(0, 10))}</div></div>
        <div>
          <button class="button secondary" type="button" data-open="${row.id}">Open</button>
          <button class="button ghost-danger" type="button" data-delete="${row.id}">Delete</button>
        </div>
      </article>`).join('') || '<p class="empty">Nothing saved yet.</p>';
    } catch (err) {
      historyEl.innerHTML = `<p class="empty">${escapeHtml(err.message)}</p>`;
    }
  }

  $('#copyMeta').addEventListener('click', () => copy(META_AI_PROMPT, 'Copied! Now paste it to Meta AI.'));

  $('[data-copy-message]').addEventListener('click', () => copy(META_AI_PROMPT, 'Copied! Now paste it in the Text box.'));
  $('[data-copy-link]').addEventListener('click', () => copy(`${location.origin}/s/${solution.id}${PASTE_HASH}`, 'Copied! Now paste it in Open URLs.'));

  // With an empty box, the button pastes for you first.
  const labelCheck = () => { $('#checkBtn').textContent = contextEl.value.trim() ? 'Check it for me' : 'Paste and check'; };

  // Changed input makes the old results stale, so close the later steps again.
  [contextEl, goalEl].forEach((el) => el.addEventListener('input', () => { steps.unlock(2); labelCheck(); }));

  /** Fill the box from the clipboard. Returns false, with a hint, when there is nothing useful to paste. */
  async function pasteAnswer() {
    let text = '';
    try {
      text = (await navigator.clipboard.readText()).trim();
    } catch {
      toast('Tap in the box and paste it there.');
      return false;
    }
    if (!text) {
      toast('Nothing to paste yet. Copy what Meta AI said first.');
      return false;
    }
    if (text.startsWith(META_AI_PROMPT.slice(0, 40))) {
      toast("That's the message for Meta AI. Copy its answer first.");
      return false;
    }
    contextEl.value = text;
    steps.unlock(2);
    return true;
  }

  $('#restartBtn').addEventListener('click', () => {
    contextEl.value = '';
    goalEl.value = '';
    labelCheck();
    steps.go(1);
    steps.unlock(2);
  });

  $('#checkBtn').addEventListener('click', async () => {
    if (!contextEl.value.trim() && !(await pasteAnswer())) return;
    const context = contextEl.value.trim();
    const goal = goalEl.value.trim();
    const button = $('#checkBtn');
    const form = $('#pasteForm');
    const heading = form.closest('[data-step]').querySelector('h2');
    const title = heading.textContent;
    button.disabled = true;
    form.hidden = true;
    heading.textContent = 'Unpacking your post';
    window.scrollTo({ top: 0 });
    const stopWaiting = startWaiting($('#waiting'), context);
    let analysis = null;
    let error = '';
    try {
      analysis = (await api.generate({ solutionId: solution.id, text: `MY GOAL: ${goal || '(none given)'}\n\n${context}` })).output;
    } catch (err) {
      error = err.message;
    }
    const repos = await Promise.all(findRepos(context, analysis?.github_repos).map(checkRepo));
    stopWaiting();
    form.hidden = false;
    heading.textContent = title;
    button.disabled = false;
    labelCheck();
    if (root.contains(resultsEl)) show({ context, goal, analysis, repos, error });
  });

  resultsEl.addEventListener('click', (event) => {
    if (!event.target.closest('[data-retry]')) return;
    steps.go(2);
    $('#checkBtn').click();
  });

  nextAiEl.addEventListener('click', async (event) => {
    const target = event.target.closest('a, button');
    if (!target) return;
    // The link itself opens the app; this only copies first.
    if (target.hasAttribute('data-open-ai')) copy($('#handover').value, 'Copied! Now paste it in the app.');
    if (target.id === 'copyHandover') copy($('#handover').value, 'Copied!');
    if (target.id === 'saveBtn') {
      target.disabled = true;
      try {
        const { error, ...payload } = current;
        await api.saveRecord({ solutionId: solution.id, title: current.analysis.title || 'Untitled reel', payload });
        toast('Saved.');
        await loadHistory();
      } catch (err) {
        target.disabled = false;
        toast(err.message);
      }
    }
  });

  historyEl.addEventListener('click', async (event) => {
    const { open, delete: remove } = event.target.dataset || {};
    if (open) {
      const { payload } = saved.find((row) => String(row.id) === open);
      contextEl.value = payload.context || '';
      goalEl.value = payload.goal || '';
      labelCheck();
      show({ ...payload, repos: payload.repos || [] });
    }
    if (remove && confirm('Delete this for everyone?')) {
      try {
        await api.deleteRecord(remove);
        toast('Deleted.');
        await loadHistory();
      } catch (err) {
        toast(err.message);
      }
    }
  });

  if (location.hash === PASTE_HASH) steps.go(2);
  loadHistory();
}

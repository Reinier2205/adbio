import { bindInternalLinks, bindSteps, escapeHtml, layout, peek, stepsHtml } from '../../src/ui.js';
import { AIS, VERDICT_LABELS, buildHandover, findRepos, linksInPost, repoSummary, safeUrl } from './logic.js';

// The prompt people copy into Meta AI on the Instagram post.
const META_AI_PROMPT = `Paste the FULL CONTEXT of this Instagram post so I can copy it for another AI.

Include everything available:
- Caption text
- Video summary/overview 
- Video transcript if available
- On-screen text / OCR
- Top comments
- Creator bio + follower count + verification status
- Links in the bio, and any GitHub repos, tools or websites mentioned
- AI label if present

Then format it into a single block that I can copy.

After that, create a new prompt for the destination AI that:
1. Summarizes what this post actually is and what the creator is doing/claiming
2. States what format the data is in
3. Ends with: "What would you like to do with this information? I can help you analyze it, explain it, reverse-engineer it, write code based on it, or create a tutorial from it."

Make it ready for me to copy and paste into Claude, Gemini, ChatGPT, or the Meta AI app.`;

const STYLES = `
  .rc-prompt { margin: 0; white-space: pre-wrap; font: 13px/1.5 ui-monospace, Consolas, monospace; background: #f6f1e8; border: 1px solid var(--line); border-radius: 10px; padding: 14px; }
  .step-panel p { margin: 0 0 10px; line-height: 1.55; font-size: 15px; }
  .step-panel .eyebrow { font-size: 10px; margin-bottom: 8px; }
  .step-panel h3 { margin: 18px 0 6px; font-size: 16px; }
  .rc-list { margin: 0; padding-left: 20px; line-height: 1.55; font-size: 15px; }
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
  #context, #goal, #handover { font-weight: 400; }
  @media (max-width: 700px) { .rc-apps .button { flex: 1 1 40%; } }
  .rc-apps .button { text-align: center; }
  .rc-saved { display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; padding: 12px 14px; }
`;

const VERDICT_TONE = { no_dm_needed: 'good', partly: 'warn' };

const tag = (label, tone = '') => `<span class="rc-tag ${tone}">${escapeHtml(label)}</span>`;
const bullets = (items) => `<ul class="rc-list">${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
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
  const label = { found: 'Exists', missing: 'Not found' }[item.state] || 'Could not check';
  const tone = { found: item.archived ? 'warn' : 'good', missing: 'bad' }[item.state] || '';
  return `<div class="rc-row">
    ${tag(label, tone)} ${link(`https://github.com/${item.repo}`, item.repo)}
    ${item.description ? `<p>${escapeHtml(item.description)}</p>` : ''}
    <p class="rc-note">${escapeHtml(repoSummary(item))}</p>
    ${item.inPost ? '' : '<p class="rc-note">Gemini\'s guess, not named like this in the post. Check that it is the same project.</p>'}
  </div>`;
}

const orderedSteps = (items) => `<ol class="rc-list">${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ol>`;

/** Step 3: the short answer first, details behind toggles. */
function resultsHtml({ context, analysis, repos, error }) {
  const github = repos.length ? peek(`GitHub check: ${repos.filter((item) => item.state === 'found').length} of ${repos.length} found`, `
    <p class="rc-note">Looked up directly on GitHub. A repository that exists is not automatically safe to run.</p>
    ${repos.map(repoRow).join('')}`) : '';

  if (!analysis) {
    return `<p class="rc-notice">Gemini could not unpack this post. The error was: ${escapeHtml(error.replace(/\.+$/, ''))}.</p>
      <p>You can still go on. The next AI gets the whole post and is asked to verify the claims.</p>${github}`;
  }

  const route = analysis.free_route || {};
  const claims = analysis.claims || [];
  const links = linksInPost(route.links, context);
  const howTo = [
    route.steps?.length ? orderedSteps(route.steps) : '',
    links.length ? `<ul class="rc-list">${links.map((item) => `<li>${link(safeUrl(item.url), item.label || item.url)}</li>`).join('')}</ul>` : '',
  ].join('');

  return `
    <h3>${escapeHtml(analysis.title)}</h3>
    <p>${escapeHtml(analysis.what_it_is)}</p>
    <h3>Can you skip the DM?</h3>
    <p>${tag(VERDICT_LABELS[route.verdict] || 'Unclear', VERDICT_TONE[route.verdict])}</p>
    <p>${escapeHtml(route.explanation)}</p>
    ${analysis.red_flags?.length ? `<h3>Warning signs</h3>${bullets(analysis.red_flags)}` : ''}
    <h3>Details</h3>
    ${howTo ? peek('How to start without the creator', howTo) : ''}
    ${claims.length ? peek(`Claims to verify (${claims.length})`, `
      <p class="rc-note">Not checked yet. The next AI is asked to verify these with a web search.</p>
      ${claims.map((item) => `<div class="rc-row">
        <p><strong>${escapeHtml(item.claim)}</strong></p>
        ${item.how_to_check ? `<p class="rc-note">${escapeHtml(item.how_to_check)}</p>` : ''}
      </div>`).join('')}`) : ''}
    ${github}
    ${analysis.creator_notes ? peek(`About the creator${analysis.creator_handle ? `: ${analysis.creator_handle}` : ''}`, `<p>${escapeHtml(analysis.creator_notes)}</p>`) : ''}
    ${analysis.missing_info?.length ? peek('What the post leaves out', bullets(analysis.missing_info)) : ''}`;
}

/** Step 4: where to take it, with the prompt itself tucked away. */
function nextAiHtml({ analysis }) {
  const best = AIS[analysis?.best_ai?.id];
  const second = AIS[analysis?.runner_up?.id];
  const apps = new Map([best, second, ...Object.values(AIS).filter((ai) => ai.app !== 'Claude Code')]
    .filter(Boolean).map((ai) => [ai.app, ai]));
  const buttons = [...apps.values()].map((ai, index) => `<a class="button ${index === 0 ? 'primary' : 'secondary'}" data-open-ai href="${ai.url}" target="_blank" rel="noopener noreferrer">${index === 0 ? 'Copy and open ' : ''}${escapeHtml(ai.app)}</a>`);

  return `
    ${best ? `<p><strong>Best fit: ${escapeHtml(best.name)}.</strong> ${escapeHtml(analysis.best_ai.reason)}</p>` : ''}
    ${second ? `<p><strong>Or: ${escapeHtml(second.name)}.</strong> ${escapeHtml(analysis.runner_up.reason)}</p>` : ''}
    <p>Each button copies a ready-made prompt and opens the app. Paste it there and send.</p>
    <div class="actions rc-apps">${buttons.slice(0, 2).join('')}</div>
    ${peek('Use a different AI', `<div class="actions rc-apps" style="margin-top:0;">${buttons.slice(2).join('')}</div>`)}
    ${peek('See or edit the prompt', `<label class="field">Prompt for the next AI
      <textarea class="rc-handover" id="handover"></textarea></label>
      <div class="actions"><button class="button secondary" type="button" id="copyHandover">Copy prompt</button></div>`)}
    ${analysis ? '<div class="actions"><button class="button secondary" type="button" id="saveBtn">Save this check</button></div>' : ''}`;
}

export function render(root, { api, toast, navigate, solution }) {
  root.innerHTML = layout({
    title: escapeHtml(solution.title),
    subtitle: escapeHtml(solution.description),
    showBack: true,
    body: `
      <style>${STYLES}</style>
      <div class="stack">
        ${stepsHtml([
    {
      label: 'Copy prompt',
      title: 'Ask Meta AI about the post',
      body: `
        <ol class="rc-list">
          <li>Copy the prompt with the button below.</li>
          <li>Open the Instagram post, ask Meta AI about it, and paste the prompt.</li>
          <li>Copy Meta AI's whole answer and come back here.</li>
        </ol>
        <div class="actions">
          <button class="button primary" type="button" id="copyMeta">Copy prompt</button>
          <button class="button secondary" type="button" data-go="2">Next: paste the answer</button>
        </div>
        ${peek('See the prompt', `<pre class="rc-prompt">${escapeHtml(META_AI_PROMPT)}</pre>`)}`,
    },
    {
      label: 'Paste answer',
      title: "Paste Meta AI's answer",
      body: `
        <p>Paste all of it. If a bio or GitHub link is missing, add it at the end.</p>
        <label class="field">Meta AI's answer
          <textarea id="context" placeholder="Caption, transcript, comments, creator bio…"></textarea>
        </label>
        <label class="field" style="margin-top:14px;">What do you want from it? (optional)
          <input type="text" id="goal" placeholder="e.g. Build the same thing myself, for free">
        </label>
        <div class="actions">
          <button class="button secondary" type="button" data-go="1">Back</button>
          <button class="button primary" type="button" id="checkBtn">Check this post</button>
        </div>`,
    },
    {
      label: 'See results',
      title: 'What the post really is',
      body: `
        <div id="results"></div>
        <div class="actions">
          <button class="button secondary" type="button" data-go="2">Back</button>
          <button class="button primary" type="button" data-go="4">Next: verify it with an AI</button>
        </div>`,
    },
    {
      label: 'Ask an AI',
      title: 'Verify it and explore further',
      body: `
        <div id="nextAi"></div>
        <div class="actions">
          <button class="button secondary" type="button" data-go="3">Back</button>
          <button class="button secondary" type="button" id="restartBtn">Check another post</button>
        </div>`,
    },
  ])}
        ${peek('Saved checks', `<p class="history-meta">Shared: everyone who uses this page can see and delete these.</p>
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
    toast(await copyText(text) ? message : 'Could not copy. Select the text and copy it yourself.');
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

  $('#copyMeta').addEventListener('click', () => copy(META_AI_PROMPT, 'Copied. Paste it into Meta AI on the post.'));

  // Changed input makes the old results stale, so close the later steps again.
  [contextEl, goalEl].forEach((el) => el.addEventListener('input', () => steps.unlock(2)));

  $('#restartBtn').addEventListener('click', () => {
    contextEl.value = '';
    goalEl.value = '';
    steps.go(1);
    steps.unlock(2);
  });

  $('#checkBtn').addEventListener('click', async () => {
    const context = contextEl.value.trim();
    const goal = goalEl.value.trim();
    if (!context) return toast("Paste Meta AI's answer first.");
    const button = $('#checkBtn');
    button.disabled = true;
    button.textContent = 'Checking… this can take a moment';
    let analysis = null;
    let error = '';
    try {
      analysis = (await api.generate({ solutionId: solution.id, text: `MY GOAL: ${goal || '(none given)'}\n\n${context}` })).output;
    } catch (err) {
      error = err.message;
    }
    const repos = await Promise.all(findRepos(context, analysis?.github_repos).map(checkRepo));
    button.disabled = false;
    button.textContent = 'Check this post';
    if (root.contains(resultsEl)) show({ context, goal, analysis, repos, error });
  });

  nextAiEl.addEventListener('click', async (event) => {
    const target = event.target.closest('a, button');
    if (!target) return;
    // The link itself opens the app; this only copies first.
    if (target.hasAttribute('data-open-ai')) copy($('#handover').value, 'Prompt copied. Paste it in the app.');
    if (target.id === 'copyHandover') copy($('#handover').value, 'Prompt copied.');
    if (target.id === 'saveBtn') {
      target.disabled = true;
      try {
        const { error, ...payload } = current;
        await api.saveRecord({ solutionId: solution.id, title: current.analysis.title || 'Untitled post', payload });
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
      show({ ...payload, repos: payload.repos || [] });
    }
    if (remove && confirm('Delete this saved check for everyone?')) {
      try {
        await api.deleteRecord(remove);
        toast('Deleted.');
        await loadHistory();
      } catch (err) {
        toast(err.message);
      }
    }
  });

  loadHistory();
}

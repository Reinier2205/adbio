import { bindInternalLinks, escapeHtml, layout } from '../../src/ui.js';
import { AIS, STATUS_LABELS, VERDICT_LABELS, buildHandover, claimsFor, findRepos, repoSummary, safeUrl } from './logic.js';

// The prompt people copy into Meta AI on the Instagram post.
const META_AI_PROMPT = `Paste the FULL CONTEXT of this Instagram post so I can copy it for another AI.

Include everything available:
- Caption text
- Video summary/overview 
- Video transcript if available
- On-screen text / OCR
- Top comments
- Creator bio + follower count + verification status
- AI label if present

Then format it into a single block that I can copy.

After that, create a new prompt for the destination AI that:
1. Summarizes what this post actually is and what the creator is doing/claiming
2. States what format the data is in
3. Ends with: "What would you like to do with this information? I can help you analyze it, explain it, reverse-engineer it, write code based on it, or create a tutorial from it."

Make it ready for me to copy and paste into Claude, Gemini, ChatGPT, or the Meta AI app.`;

const STYLES = `
  .rc-prompt { margin: 0; max-height: 220px; overflow: auto; white-space: pre-wrap; font: 13px/1.5 ui-monospace, Consolas, monospace; background: #f6f1e8; border: 1px solid var(--line); border-radius: 10px; padding: 14px; }
  .rc-steps { margin: 0 0 16px; padding-left: 20px; color: var(--muted); font-size: 14px; line-height: 1.6; }
  .rc-results { display: grid; gap: 16px; min-width: 0; }
  .rc-results[hidden] { display: none; }
  .rc-results p { margin: 0 0 10px; line-height: 1.55; font-size: 15px; }
  .rc-results h3 { margin: 18px 0 6px; font-size: 14px; }
  .rc-list { margin: 0; padding-left: 20px; line-height: 1.55; font-size: 15px; }
  .rc-row { padding: 14px 0; border-top: 1px solid var(--line); }
  .rc-row:first-of-type { border-top: 0; }
  .rc-row p { margin: 6px 0 0; }
  .rc-row .rc-note, .rc-results .rc-note { color: var(--muted); font-size: 13px; }
  .rc-tag { display: inline-block; border-radius: 6px; padding: 3px 8px; font-size: 12px; font-weight: 700; background: #ece6db; color: #4d483f; }
  .rc-tag.good { background: #dcebdc; color: #1f5130; }
  .rc-tag.warn { background: #f7e6c4; color: #6b4604; }
  .rc-tag.bad { background: #f6d9d2; color: #83261a; }
  .rc-link { color: var(--accent); font-weight: 650; }
  .rc-notice { border-left: 4px solid var(--gold); background: #faf3e4; padding: 12px 14px; border-radius: 6px; font-size: 14px; line-height: 1.5; }
  .rc-handover { min-height: 260px; }
  #context, #goal, #handover { font-weight: 400; }
  @media (max-width: 700px) { .rc-apps .button { flex: 1 1 40%; } }
  .rc-saved { display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; padding: 12px 14px; }
`;

const STATUS_TONE = { supported: 'good', partly: 'warn', contradicted: 'bad' };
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
    ${item.inPost ? '' : '<p class="rc-note">Suggested by Gemini, not named in the post. Check that it is the same project.</p>'}
  </div>`;
}

function resultsHtml({ analysis, repos, searches, error }) {
  const searched = searches.length > 0;
  const cards = [];

  if (!analysis) {
    cards.push(`<section class="card panel"><h2>The claims were not checked</h2>
      <p class="rc-notice">Gemini could not check this post (${escapeHtml(error.replace(/\.+$/, ''))}). You can still take the post to another AI with the prompt below.</p></section>`);
  } else {
    cards.push(`<section class="card panel"><h2>${escapeHtml(analysis.title)}</h2>
      <p>${escapeHtml(analysis.what_it_is)}</p>
      ${analysis.creator_notes ? `<h3>The creator${analysis.creator_handle ? `: ${escapeHtml(analysis.creator_handle)}` : ''}</h3><p>${escapeHtml(analysis.creator_notes)}</p>` : ''}
      ${analysis.red_flags?.length ? `<h3>Warning signs</h3>${bullets(analysis.red_flags)}` : ''}
      ${analysis.missing_info?.length ? `<h3>What the post leaves out</h3>${bullets(analysis.missing_info)}` : ''}
    </section>`);

    const route = analysis.free_route || {};
    const links = (route.links || []).filter((item) => safeUrl(item.url));
    cards.push(`<section class="card panel"><h2>Can you skip the DM?</h2>
      <p>${tag(VERDICT_LABELS[route.verdict] || 'Unclear', VERDICT_TONE[route.verdict])}</p>
      <p>${escapeHtml(route.explanation)}</p>
      ${route.steps?.length ? `<ol class="rc-list">${route.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}</ol>` : ''}
      ${links.length ? `<h3>Links</h3><ul class="rc-list">${links.map((item) => `<li>${link(safeUrl(item.url), item.label || item.url)}</li>`).join('')}</ul>` : ''}
    </section>`);

    const claims = claimsFor(analysis, searched);
    cards.push(`<section class="card panel"><h2>What they claim</h2>
      ${searched
        ? '<p class="hint">Gemini checked these with Google Search. It can be wrong, so open the source for anything that matters.</p>'
        : '<p class="rc-notice">Gemini answered without searching the web, so none of these claims have been checked.</p>'}
      ${claims.map((item) => `<div class="rc-row">
        ${tag(STATUS_LABELS[item.status], STATUS_TONE[item.status])}
        <p><strong>${escapeHtml(item.claim)}</strong></p>
        ${searched && item.evidence ? `<p>${escapeHtml(item.evidence)}</p>` : ''}
        ${safeUrl(item.source_url) ? `<p>${link(safeUrl(item.source_url), `Source: ${new URL(safeUrl(item.source_url)).hostname}`)}</p>` : ''}
      </div>`).join('') || '<p class="empty">No checkable claims found.</p>'}
      ${searched ? `<h3>Google searches used</h3><p class="rc-note">${searches.map((query) => link(`https://www.google.com/search?q=${encodeURIComponent(query)}`, query)).join(' &nbsp; ')}</p>` : ''}
    </section>`);
  }

  if (repos.length) {
    cards.push(`<section class="card panel"><h2>GitHub check</h2>
      <p class="hint">Looked up directly on GitHub. A repository that exists is not automatically safe to run.</p>
      ${repos.map(repoRow).join('')}</section>`);
  }

  const best = AIS[analysis?.best_ai?.id];
  const second = AIS[analysis?.runner_up?.id];
  const targets = [best, second].filter(Boolean);
  const others = Object.values(AIS).filter((ai) => ai.app !== 'Claude Code');
  const apps = new Map([...targets, ...others].map((ai) => [ai.app, ai]));
  cards.push(`<section class="card panel"><h2>Take it further</h2>
    ${best ? `<p><strong>Best fit: ${escapeHtml(best.name)}.</strong> ${escapeHtml(analysis.best_ai.reason)}</p>` : ''}
    ${second ? `<p><strong>Or: ${escapeHtml(second.name)}.</strong> ${escapeHtml(analysis.runner_up.reason)}</p>` : ''}
    <label class="field">Prompt for the next AI (edit it if you like)
      <textarea class="rc-handover" id="handover"></textarea>
    </label>
    <p class="rc-note" style="margin-top:12px;">These buttons copy the prompt and open the app. Paste it there.</p>
    <div class="actions rc-apps">
      ${[...apps.values()].map((ai, index) => `<a class="button ${index === 0 ? 'primary' : 'secondary'}" data-open-ai href="${ai.url}" target="_blank" rel="noopener noreferrer">${escapeHtml(ai.app)}</a>`).join('')}
    </div>
    <div class="actions">
      <button class="button secondary" type="button" id="copyHandover">Copy prompt only</button>
      ${analysis ? '<button class="button secondary" type="button" id="saveBtn">Save this check</button>' : ''}
    </div>
  </section>`);

  return cards.join('');
}

export function render(root, { api, toast, navigate, solution }) {
  root.innerHTML = layout({
    title: escapeHtml(solution.title),
    subtitle: escapeHtml(solution.description),
    showBack: true,
    body: `
      <style>${STYLES}</style>
      <div class="stack">
        <section class="card panel">
          <h2>1. Get the post from Meta AI</h2>
          <ol class="rc-steps">
            <li>Copy this prompt.</li>
            <li>Open the Instagram post, ask Meta AI about it, and paste the prompt.</li>
            <li>Copy Meta AI's whole answer.</li>
          </ol>
          <pre class="rc-prompt" tabindex="0" aria-label="Prompt for Meta AI">${escapeHtml(META_AI_PROMPT)}</pre>
          <div class="actions"><button class="button primary" type="button" id="copyMeta">Copy prompt</button></div>
        </section>

        <section class="card panel">
          <h2>2. Paste Meta AI's answer</h2>
          <p class="hint">Paste all of it. If the bio link or a GitHub link is missing, add it at the end.</p>
          <label class="field">Meta AI's answer
            <textarea id="context" placeholder="Caption, transcript, comments, creator bio…"></textarea>
          </label>
          <label class="field" style="margin-top:14px;">What do you want from it? (optional)
            <input type="text" id="goal" placeholder="e.g. Build the same thing myself, for free">
          </label>
          <div class="actions"><button class="button primary" type="button" id="checkBtn">Check this post</button></div>
        </section>

        <div class="rc-results" id="results" aria-live="polite" hidden></div>

        <section class="card panel">
          <h2>Saved checks</h2>
          <p class="hint">Shared: everyone who uses this page can see and delete these.</p>
          <div class="history" id="history"></div>
        </section>
      </div>`,
  });
  bindInternalLinks(root, navigate);

  const $ = (selector) => root.querySelector(selector);
  const contextEl = $('#context');
  const goalEl = $('#goal');
  const resultsEl = $('#results');
  const historyEl = $('#history');
  let current = null;
  let saved = [];

  async function copy(text, message) {
    toast(await copyText(text) ? message : 'Could not copy. Select the text and copy it yourself.');
  }

  function show(check) {
    current = check;
    resultsEl.innerHTML = resultsHtml(check);
    resultsEl.hidden = false;
    $('#handover').value = buildHandover({ ...check, searched: check.searches.length > 0 });
    resultsEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  $('#checkBtn').addEventListener('click', async () => {
    const context = contextEl.value.trim();
    const goal = goalEl.value.trim();
    if (!context) return toast("Paste Meta AI's answer first.");
    const button = $('#checkBtn');
    button.disabled = true;
    button.textContent = 'Checking… this can take a minute';
    let analysis = null;
    let searches = [];
    let error = '';
    try {
      const result = await api.generate({ solutionId: solution.id, text: `MY GOAL: ${goal || '(none given)'}\n\n${context}` });
      analysis = result.output;
      searches = result.searches || [];
    } catch (err) {
      error = err.message;
    }
    const repos = await Promise.all(findRepos(context, analysis?.github_repos).map(checkRepo));
    button.disabled = false;
    button.textContent = 'Check this post';
    if (root.contains(resultsEl)) show({ context, goal, analysis, repos, searches, error });
  });

  resultsEl.addEventListener('click', async (event) => {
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
      show({ ...payload, repos: payload.repos || [], searches: payload.searches || [] });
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

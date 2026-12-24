import { bindInternalLinks, bindSteps, escapeHtml, layout, peek, stepsHtml } from '../../src/ui.js';

// The command the user copies and pastes into Meta AI on a Reel. Meta AI then returns
// ONE block = the app link at the top + the Suno design JSON (Block 1) + the plain
// source link (Block 2), which the user pastes straight into Song Creator.
// TODO: Replace with a Meta AI API call when available. Current implementation is a manual paste flow.
const META_AI_SETUP_COMMAND =
`Analyze this Instagram post and create a Suno soundtrack design for it.

Output in this format:

1. Clickable link to my app at the top: https://aperture.reinier-olivier.workers.dev/s/song-creator

2. Block 1: Suno soundtrack design JSON with genre, mood, emotion, tempo_bpm, rhythm, instruments, vocal_style, energy, song_structure, production_style, suno_style_tags

3. Block 2: Plain source link string only, no JSON wrapper

Base the soundtrack on the visual style, mood, and pacing of the post content.`;

// Mirror of the server-side prompt template — kept in sync with solutions/song-creator/prompt.md.
// Also includes explicit JSON output format instructions (Gemini gets these via responseSchema;
// other LLMs need them spelled out in the prompt).
const SYSTEM_PROMPT = `You are a professional songwriter and Suno AI expert. The user has analysed an existing song with Meta AI and received a Suno soundtrack design JSON. Your job is to write complete, ready-to-use lyrics for a new original song inspired by it.

The input contains up to four parts:
1. A Suno soundtrack design JSON from Meta AI (genre, mood, emotion, tempo, instruments, etc., including a suno_style_tags field)
2. The Suno style tags to use verbatim (extracted from that JSON, provided explicitly)
3. The user's creative direction for their own new song
4. The song structure the user wants (e.g. intro, 2 verses, chorus, bridge, outro)

Rules:
- new_style: copy the provided Suno style tags EXACTLY. Do NOT alter them. Do NOT let the creative direction change the genre, mood, instruments, tempo, or any other style element. The style must stay true to the original song's vibe.
- new_title: suggest a catchy, original title that fits the user's creative direction.
- new_lyrics: write COMPLETE song lyrics — not a prompt, not a description, actual words the singer will sing. Follow the song structure the user requested. Use Suno section tags exactly as follows on their own line before each section:
  [Intro], [Verse 1], [Verse 2], [Verse 3], [Pre-Chorus], [Chorus], [Bridge], [Hook], [Outro], [Break], [Instrumental]
  Write 4–8 lines per section. Make the lyrics vivid, personal, and emotionally resonant. The chorus should be catchy and memorable. Rhyme scheme should feel natural, not forced.

OUTPUT FORMAT — respond with a single valid JSON object, no markdown fences, no explanation:

{
  "new_title": "Your suggested title for the new song",
  "new_style": "the provided Suno style tags, copied verbatim",
  "new_lyrics": "[Intro]\\nLine one\\nLine two\\n\\n[Verse 1]\\nLine one\\nLine two\\nLine three\\nLine four\\n\\n[Chorus]\\nLine one\\nLine two\\nLine three\\nLine four\\n\\n[Outro]\\nLine one\\nLine two"
}

CRITICAL RULES FOR new_lyrics:
- Each section tag ([Intro], [Verse 1], [Chorus], etc.) must be on its own line, with a blank line before and after it — exactly as Suno expects.
- Write actual sung words — not descriptions, not placeholders.
- Do NOT write anything like "verse about..." or "(optional)". Write the real lyrics.
- The entire lyrics field is a single JSON string. Use \\n for line breaks inside it.
- Only include the sections the user requested in the song structure part of the input.

CRITICAL RULE FOR new_style:
- Copy the Suno style tags from the input EXACTLY. Do not paraphrase, add, remove, or adjust them based on the creative direction. The creative direction shapes only the title and the lyrics.`;

const STRUCTURE_BLOCKS = [
  { id: 'intro',        label: 'Intro',        tag: '[Intro]',        default: true  },
  { id: 'verse1',       label: 'Verse 1',      tag: '[Verse 1]',      default: true  },
  { id: 'prechorus',    label: 'Pre-Chorus',   tag: '[Pre-Chorus]',   default: false },
  { id: 'chorus',       label: 'Chorus',       tag: '[Chorus]',       default: true  },
  { id: 'verse2',       label: 'Verse 2',      tag: '[Verse 2]',      default: true  },
  { id: 'prechorus2',   label: 'Pre-Chorus 2', tag: '[Pre-Chorus]',   default: false },
  { id: 'chorus2',      label: 'Chorus 2',     tag: '[Chorus]',       default: false },
  { id: 'verse3',       label: 'Verse 3',      tag: '[Verse 3]',      default: false },
  { id: 'bridge',       label: 'Bridge',       tag: '[Bridge]',       default: true  },
  { id: 'hook',         label: 'Hook',         tag: '[Hook]',         default: false },
  { id: 'break',        label: 'Break',        tag: '[Break]',        default: false },
  { id: 'instrumental', label: 'Instrumental', tag: '[Instrumental]', default: false },
  { id: 'chorus3',      label: 'Final Chorus', tag: '[Chorus]',       default: true  },
  { id: 'outro',        label: 'Outro',        tag: '[Outro]',        default: true  },
];

const APP_HOST = 'aperture.reinier-olivier.workers.dev';

/** Find and parse the first balanced { ... } JSON object in text. Returns { obj, text } or { null, null }. */
function extractFirstJsonObject(text) {
  const start = text.indexOf('{');
  if (start === -1) return { obj: null, text: null };
  let depth = 0, inStr = false, esc = false, end = -1;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end === -1) return { obj: null, text: null };
  const candidate = text.slice(start, end + 1);
  try { return { obj: JSON.parse(candidate), text: candidate }; } catch { return { obj: null, text: null }; }
}

/**
 * Parse Meta AI's response. It contains:
 *   - the app link (our own worker URL) — ignored
 *   - Block 1: a Suno soundtrack design JSON (10 fields incl. suno_style_tags and sometimes source_link)
 *   - Block 2: a plain source link string (may be inside the JSON instead, depending on Meta AI's output)
 * Returns { json, sourceLink }. json is the parsed object (or null), with source_link removed from it.
 */
function parseMetaAiResponse(text) {
  const { obj: rawJson, text: jsonText } = extractFirstJsonObject(text);

  // Pull source_link out of the JSON if Meta AI put it in there (common), then remove it from
  // the object so it doesn't clutter the analysis field shown to the user.
  let sourceLink = null;
  let json = rawJson;
  if (json && json.source_link) {
    sourceLink = json.source_link;
    json = { ...json };
    delete json.source_link;
  }

  // Also check outside the JSON block for a plain URL (Block 2 as originally spec'd).
  if (!sourceLink) {
    const outside = jsonText ? text.replace(jsonText, ' ') : text;
    const urls = (outside.match(/https?:\/\/[^\s"'<>\]]+/g) || [])
      .map((u) => u.replace(/[)\].,;!?]+$/, ''));
    for (const u of urls) {
      if (u && !u.includes(APP_HOST)) { sourceLink = u; break; }
    }
  }

  return { json, sourceLink };
}

function buildStructureHTML() {
  return STRUCTURE_BLOCKS.map((b) => `
    <label class="structure-block ${b.default ? 'active' : ''}" data-id="${b.id}">
      <input type="checkbox" class="structure-cb" data-id="${b.id}" ${b.default ? 'checked' : ''} hidden>
      <span class="structure-tag">${escapeHtml(b.label)}</span>
    </label>
  `).join('');
}

function getSelectedStructure(root) {
  const checked = [...root.querySelectorAll('.structure-cb:checked')].map((cb) => cb.dataset.id);
  return STRUCTURE_BLOCKS
    .filter((b) => checked.includes(b.id))
    .map((b) => b.tag)
    .join(', ');
}

export function render(root, { api, toast, navigate, solution }) {
  root.innerHTML = layout({
    title: escapeHtml(solution.title),
    subtitle: escapeHtml(solution.description),
    showBack: true,
    body: `
      <div class="stack">

        ${stepsHtml([
    {
      label: 'Get the sound',
      title: "First, let's get the sound",
      body: `
        <ol class="step-list">
          <li>Tap <strong>Copy message</strong>.</li>
          <li>Open the reel on Instagram, tap Meta AI in the comment box, and paste the message.</li>
          <li>Copy everything it says, then come back here.</li>
        </ol>
        <div class="actions">
          <button class="button primary" type="button" id="copyCommandBtn">Copy message</button>
          <button class="button secondary" type="button" data-go="2">Done, next</button>
        </div>
        ${peek("See what you're copying", `<div class="meta-prompt-box"><code id="setupCommand" class="meta-prompt-text">${escapeHtml(META_AI_SETUP_COMMAND)}</code></div>`)}`,
    },
    {
      label: 'Paste it',
      title: 'Now paste it here',
      body: `
        <p>Paste the whole thing, even if it looks like gibberish. It describes the sound.</p>
        <label class="field">What Meta AI said
          <textarea id="songAnalysis" rows="7" placeholder="Paste it here…"></textarea>
        </label>
        ${peek('Link to the reel', `<p class="hint">This usually fills itself in. If not, paste the link here so you can find the reel again.</p>
          <label class="field">Reel link
            <input type="url" id="sourceUrl" placeholder="https://…">
          </label>
          <div class="actions"><button class="button secondary" type="button" id="splitBtn">Find the link for me</button></div>`)}
        <div class="actions">
          <button class="button secondary" type="button" data-go="1">Back</button>
          <button class="button primary" type="button" data-go="3">Next: your idea</button>
        </div>`,
    },
    {
      label: 'Your idea',
      title: "What's your song about?",
      body: `
        <label class="field">Tell me in your own words
          <textarea id="myIdea" rows="3" placeholder="e.g. A late-night drive through the city, feeling free…"></textarea>
        </label>
        ${peek('Change the parts of the song', `<p class="hint">Tap to add or remove a part. If you're not sure, leave it as it is.</p>
          <div class="structure-grid" id="structureGrid">${buildStructureHTML()}</div>`)}
        <div class="actions">
          <button class="button secondary" type="button" data-go="2">Back</button>
          <button class="button primary" type="button" id="generateBtn">
            <span id="generateLabel">Write my song</span>
            <span id="spinner" class="spinner" style="display:none"></span>
          </button>
        </div>
        <div class="actions"><button class="button secondary" type="button" id="saveInputsBtn">Save for later</button></div>

        <div class="card panel fallback-panel" id="fallbackSection" style="display:none;margin-top:18px;">
          <div class="fallback-header">
            <h2 class="fallback-title">I couldn't write it just now</h2>
            <button class="button secondary" type="button" id="dismissFallbackBtn" aria-label="Close">✕</button>
          </div>
          <p class="hint">Another AI can do it. Here's how:</p>
          <ol class="step-list">
            <li>Tap <strong>Copy message</strong> and paste it into ChatGPT, Claude or Gemini.</li>
            <li>Copy its whole answer and paste it below.</li>
          </ol>
          <div class="actions"><button class="button primary" type="button" id="copyFallbackBtn">Copy message</button></div>
          ${peek("See what you're copying", `<textarea id="fallbackPrompt" class="fallback-textarea" aria-label="Message" readonly rows="10"></textarea>`)}
          <label class="field" style="margin-top:14px;">Its answer
            <textarea id="fallbackResponse" class="fallback-textarea" rows="6" placeholder="Paste it here…"></textarea>
          </label>
          <div class="actions"><button class="button primary" type="button" id="useResponseBtn">Use this answer</button></div>
        </div>`,
    },
    {
      label: 'Your song',
      title: 'Your song is ready',
      body: `
        <p>Open Suno, choose Custom, and copy each part across. Change anything you like first.</p>
        <label class="field" style="margin-bottom:12px;">Title
          <input type="text" id="newTitle">
        </label>
        <label class="field">The sound (goes in Suno's Style box)
          <input type="text" id="newStyle">
        </label>
        <div class="actions" style="margin:8px 0 16px;"><button class="button secondary" type="button" id="copyStyleBtn">Copy the sound</button></div>
        <label class="field">The words (go in Suno's Lyrics box)
          <textarea id="newLyrics" rows="14" style="font-size:13px;"></textarea>
        </label>
        <div class="actions" style="margin-top:8px;"><button class="button primary" type="button" id="copyLyricsBtn">Copy the words</button></div>
        <p style="margin-top:16px;">Made your song? Save its link in <strong>Saved songs</strong> below, so you can play it again.</p>
        <div class="actions"><button class="button secondary" type="button" data-go="3">Back</button></div>`,
    },
  ])}
        ${peek('Saved songs', `<p class="history-meta">Everyone who uses this page can see and delete these.</p>
          <div class="history" id="history"></div>`)}

      </div>

      <style>
        /* Meta AI prompt / command box */
        .meta-prompt-box { display:flex; flex-direction:column; background:#f6f1e8; border-radius:10px; padding:12px 14px; margin-bottom:12px; overflow:hidden; }
        .meta-prompt-text { white-space:pre-wrap; font-size:12px; word-break:break-word; overflow-wrap:anywhere; display:block; background:transparent; padding:0; border-radius:0; }

        /* Structure pill grid */
        .structure-grid { display:flex; flex-wrap:wrap; gap:8px; margin-top:4px; }
        .structure-block { padding:9px 14px; border-radius:20px; border:1.5px solid var(--line); font-size:13px; font-weight:600; cursor:pointer; user-select:none; background:#fff; color:var(--muted); transition:0.15s; touch-action:manipulation; -webkit-tap-highlight-color:transparent; min-height:44px; display:inline-flex; align-items:center; }
        .structure-block.active { border-color:var(--accent); background:#fdf0ea; color:var(--accent); }

        /* Spinner */
        .spinner { width:16px; height:16px; border:2px solid rgba(255,255,255,0.4); border-top-color:#fff; border-radius:50%; animation:spin 0.7s linear infinite; display:inline-block; }
        @keyframes spin { to { transform:rotate(360deg); } }

        /* Jukebox card */
        .jukebox-card { padding:14px 16px; min-width:0; overflow:hidden; }
        .jukebox-top { display:flex; justify-content:space-between; align-items:flex-start; gap:10px; }
        .jukebox-info { flex:1; min-width:0; overflow:hidden; }
        .jukebox-title { font-size:15px; display:block; margin-bottom:3px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .jukebox-desc { margin:0 0 3px; font-size:13px; color:var(--text); opacity:0.8; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .jukebox-style { margin:0 0 8px; font-size:11px; color:var(--muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .jukebox-actions { display:flex; gap:6px; flex-shrink:0; align-items:flex-start; flex-wrap:wrap; }
        .jukebox-actions .button { font-size:12px; min-height:38px; padding:0 12px; }

        /* Jukebox link row */
        .jukebox-link-row { display:flex; gap:6px; align-items:center; margin-top:10px; }
        .jukebox-link-row input[type=url] { flex:1; min-width:0; font-size:13px; min-height:44px; padding:0 10px; border:1.5px solid var(--line); border-radius:8px; outline:none; }
        .jukebox-link-row .button { font-size:12px; min-height:38px; padding:0 12px; flex-shrink:0; }

        /* Danger button */
        .btn-danger { color:#c0392b !important; border-color:#e8c4c0 !important; }
        .btn-danger:hover { background:#fdf0ea !important; border-color:#c0392b !important; }

        /* Fallback / manual prompt panel */
        .fallback-panel { border-color:#e8c4c0 !important; background:#fff9f8 !important; }
        .fallback-header { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; }
        .fallback-title { margin:0; font-size:16px; color:#c0392b; }
        .fallback-textarea { font-family:ui-monospace,Consolas,monospace; font-size:12px; color:var(--ink); background:#f6f1e8; border-color:var(--line); resize:vertical; min-height:180px; cursor:text; }


        @media (max-width: 430px) {
          .jukebox-top { flex-direction:column; gap:8px; }
          .jukebox-actions { width:100%; justify-content:flex-end; }
          .jukebox-link-row { flex-wrap:wrap; }
          .jukebox-link-row input[type=url] { width:100%; }
          .jukebox-link-row .button { flex:1; }
        }
      </style>
    `,
  });

  bindInternalLinks(root, navigate);

  const songAnalysis  = root.querySelector('#songAnalysis');
  const sourceUrl     = root.querySelector('#sourceUrl');
  const myIdea        = root.querySelector('#myIdea');
  const steps         = bindSteps(root, { unlocked: 3 });
  const newTitle      = root.querySelector('#newTitle');
  const newStyle      = root.querySelector('#newStyle');
  const newLyrics     = root.querySelector('#newLyrics');
  const historyEl     = root.querySelector('#history');
  const generateBtn   = root.querySelector('#generateBtn');
  const generateLabel = root.querySelector('#generateLabel');
  const spinner       = root.querySelector('#spinner');
  const fallbackSection = root.querySelector('#fallbackSection');
  const fallbackPrompt  = root.querySelector('#fallbackPrompt');
  const fallbackResponse = root.querySelector('#fallbackResponse');

  // Structure toggles
  root.querySelector('#structureGrid').addEventListener('click', (e) => {
    const block = e.target.closest('.structure-block');
    if (!block) return;
    const cb = block.querySelector('.structure-cb');
    cb.checked = !cb.checked;
    block.classList.toggle('active', cb.checked);
  });

  root.querySelector('#copyCommandBtn').addEventListener('click', () => {
    navigator.clipboard.writeText(META_AI_SETUP_COMMAND).then(() => toast('Copied! Now paste it to Meta AI.'));
  });

  root.querySelector('#dismissFallbackBtn').addEventListener('click', () => {
    fallbackSection.style.display = 'none';
  });

  root.querySelector('#copyFallbackBtn').addEventListener('click', () => {
    navigator.clipboard.writeText(fallbackPrompt.value).then(() => toast('Copied! Now paste it to the other AI.'));
  });
  root.querySelector('#copyStyleBtn').addEventListener('click', () => {
    navigator.clipboard.writeText(newStyle.value).then(() => toast('Copied! Paste it in the Style box.'));
  });
  root.querySelector('#copyLyricsBtn').addEventListener('click', () => {
    navigator.clipboard.writeText(newLyrics.value).then(() => toast('Copied! Paste it in the Lyrics box.'));
  });

  // Split Meta AI's response: Suno JSON into the analysis field, source link into Source URL.
  // Returns 'split' | 'json-only' | 'source-only' | 'none'. Only overwrites Source URL when a
  // source link is found, so a manually-entered URL is preserved.
  function splitResponse(text) {
    const { json, sourceLink } = parseMetaAiResponse(text);
    if (json) {
      songAnalysis.value = JSON.stringify(json, null, 2);
      if (sourceLink) { sourceUrl.value = sourceLink; return 'split'; }
      return 'json-only';
    }
    if (sourceLink) { sourceUrl.value = sourceLink; return 'source-only'; }
    songAnalysis.value = text;
    return 'none';
  }

  // One-paste split: paste Meta AI's whole response → splits automatically.
  songAnalysis.addEventListener('paste', (e) => {
    const text = (e.clipboardData || window.clipboardData).getData('text');
    if (!text) return;
    e.preventDefault();
    const res = splitResponse(text);
    if (res === 'split') toast('Got the sound and the reel link.');
    else if (res === 'json-only') toast('Got the sound.');
    else if (res === 'source-only') toast('Got the reel link, but not the sound. Try copying the whole answer again.');
    else toast('Pasted.');
  });

  // Manual split (in case the paste didn't auto-split, e.g. mobile paste quirks).
  root.querySelector('#splitBtn').addEventListener('click', () => {
    const text = songAnalysis.value.trim();
    if (!text) { toast('Paste what Meta AI said first.'); return; }
    const res = splitResponse(text);
    if (res === 'split') toast('Found it.');
    else if (res === 'json-only') toast('No reel link in there. You can paste it yourself.');
    else if (res === 'source-only') toast('Found the link, but not the sound. Try copying the whole answer again.');
    else toast('No reel link in there. You can paste it yourself.');
  });

  function setLoading(loading) {
    generateBtn.disabled = loading;
    generateLabel.textContent = loading ? 'Writing…' : 'Write my song';
    spinner.style.display = loading ? 'inline-block' : 'none';
  }

  // Apply a parsed { new_title, new_style, new_lyrics } object to the output fields and save it.
  function applyResult(obj) {
    newTitle.value = obj.new_title || '';
    newStyle.value = obj.new_style || '';
    newLyrics.value = obj.new_lyrics || '';
    steps.unlock(4);
    steps.go(4);
    return api.saveRecord({
      solutionId: solution.id,
      title: obj.new_title || 'Untitled',
      payload: { new_title: obj.new_title, new_style: obj.new_style, new_lyrics: obj.new_lyrics, source_url: sourceUrl.value.trim() },
    }).then(() => loadHistory());
  }

  // Save inputs only (Gemini busy / failed fallback)
  root.querySelector('#saveInputsBtn').addEventListener('click', async () => {
    const analysis = songAnalysis.value.trim();
    const idea = myIdea.value.trim();
    if (!analysis && !idea) { toast('Nothing to save yet.'); return; }
    const structure = getSelectedStructure(root);
    const payload = { saved_analysis: analysis, saved_idea: idea, saved_structure: structure, source_url: sourceUrl.value.trim(), status: 'inputs-only' };
    const title = idea ? idea.slice(0, 60) : 'Saved inputs';
    try {
      await api.saveRecord({ solutionId: solution.id, title, payload });
      toast('Saved. Find it in Saved songs when you come back.');
      await loadHistory();
    } catch (err) { toast(err.message); }
  });

  // Generate + auto-save on success
  root.querySelector('#generateBtn').addEventListener('click', async () => {
    const analysis = songAnalysis.value.trim();
    const idea = myIdea.value.trim();
    const structure = getSelectedStructure(root);
    if (!analysis) { steps.go(2); toast('Paste what Meta AI said first.'); return; }
    if (!idea) { toast('Tell me what your new song should be about.'); return; }
    if (!structure) { toast('Pick at least one part of the song.'); return; }

    // Pull the suno_style_tags out of the pasted JSON so we can hand them to Gemini verbatim.
    const { json } = parseMetaAiResponse(analysis);
    const sunoStyleTags = (json && json.suno_style_tags) || '';
    const analysisForGemini = json ? JSON.stringify(json, null, 2) : analysis;

    const parts = [
      `--- SONG ANALYSIS FROM META AI (Suno soundtrack design JSON) ---\n${analysisForGemini}`,
    ];
    if (sunoStyleTags) {
      parts.push(`--- SUNO STYLE TAGS (use these EXACTLY as new_style — do NOT alter, do NOT let creative direction change them) ---\n${sunoStyleTags}`);
    }
    parts.push(
      `--- MY CREATIVE DIRECTION (shapes the title and lyrics only, NOT the style) ---\n${idea}`,
      `--- SONG STRUCTURE (write these sections in this order) ---\n${structure}`
    );
    const combinedText = parts.join('\n\n');

    setLoading(true);
    try {
      const result = await api.generate({ solutionId: solution.id, text: combinedText });
      const out = result.output;
      await applyResult(out);
      toast('Your song is ready!');
    } catch (err) {
      // Show the fallback panel with the full prompt so the user can copy it to another AI,
      // paste the response back, and tap "Use this response".
      const fullPrompt = `${SYSTEM_PROMPT}\n\n${combinedText}`;
      fallbackPrompt.value = fullPrompt;
      fallbackResponse.value = '';
      fallbackSection.style.display = '';
      fallbackSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      toast(`I couldn't write it: ${err.message}`);
    } finally {
      setLoading(false);
    }
  });

  // Paste-back: take a manual AI's response, parse it, and populate the output fields.
  root.querySelector('#useResponseBtn').addEventListener('click', async () => {
    const raw = fallbackResponse.value.trim();
    if (!raw) { toast('Paste its answer first.'); return; }
    let obj = null;
    // Strip markdown fences first.
    const stripped = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    try { obj = JSON.parse(stripped); } catch {
      // Otherwise grab the first JSON object in the text.
      obj = extractFirstJsonObject(stripped).obj;
    }
    if (obj && (obj.new_title || obj.new_style || obj.new_lyrics)) {
      try {
        await applyResult(obj);
        fallbackSection.style.display = 'none';
        toast('Your song is ready!');
      } catch (err) { toast(err.message); }
    } else {
      toast('I couldn\'t find a song in that. Copy the whole answer and try again.');
    }
  });

  async function loadHistory() {
    try {
      const rows = await api.listRecords(solution.id);
      if (!rows.length) { historyEl.innerHTML = '<p class="empty">No saved songs yet.</p>'; return; }

      historyEl.innerHTML = rows.map((row) => {
        const p = row.payload;
        const isInputOnly = p.status === 'inputs-only';
        const themes = Array.isArray(p.original_lyrics_themes) && p.original_lyrics_themes.length
          ? p.original_lyrics_themes.slice(0, 2).join(' · ')
          : (p.saved_idea ? p.saved_idea.slice(0, 80) : '');
        const style = (p.new_style || p.original_style || '').slice(0, 100);
        const sunoHref = p.suno_link || '';
        const sourceHref = p.source_url || '';

        const sourceLink = sourceHref
          ? `<a class="button secondary" href="${escapeHtml(sourceHref)}" target="_blank" rel="noopener" title="${escapeHtml(sourceHref)}">🔗 Reel</a>`
          : '';

        const linkRow = isInputOnly
          ? (sourceHref ? `<div class="jukebox-link-row">${sourceLink}</div>` : '')
          : sunoHref
          ? `<div class="jukebox-link-row">
               ${sourceLink}
               <a class="button secondary" href="${escapeHtml(sunoHref)}" target="_blank" rel="noopener">▶️ Play on Suno</a>
               <button class="button secondary btn-danger clear-link-btn" type="button" data-id="${row.id}">Remove</button>
             </div>`
          : `<div class="jukebox-link-row">
               ${sourceLink}
               <input type="url" class="suno-link-input" data-id="${row.id}" placeholder="Paste Suno link…">
               <button class="button secondary save-link-btn" type="button" data-id="${row.id}">Save</button>
             </div>`;

        return `<article class="history-item jukebox-card" data-id="${row.id}">
          <div class="jukebox-top">
            <div class="jukebox-info">
              <strong class="jukebox-title">${escapeHtml(row.title)}</strong>
              ${themes ? `<p class="jukebox-desc">${escapeHtml(themes)}</p>` : ''}
              ${style ? `<p class="jukebox-style">${escapeHtml(style)}</p>` : ''}
            </div>
            <div class="jukebox-actions">
              <button class="button secondary load-btn" type="button" data-id="${row.id}">Open</button>
              <button class="button secondary btn-danger delete-btn" type="button" data-id="${row.id}">Delete</button>
            </div>
          </div>
          ${linkRow}
        </article>`;
      }).join('');

      // Load
      historyEl.querySelectorAll('.load-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const row = rows.find((r) => String(r.id) === btn.dataset.id);
          if (!row) return;
          const p = row.payload;
          if (p.status === 'inputs-only') {
            if (p.saved_analysis) songAnalysis.value = p.saved_analysis;
            if (p.saved_idea) myIdea.value = p.saved_idea;
            if (p.source_url) sourceUrl.value = p.source_url;
            if (p.saved_structure) {
              const tags = p.saved_structure.split(',').map((s) => s.trim());
              root.querySelectorAll('.structure-cb').forEach((cb) => {
                const block = STRUCTURE_BLOCKS.find((b) => b.id === cb.dataset.id);
                const active = block && tags.includes(block.tag);
                cb.checked = active;
                cb.closest('.structure-block').classList.toggle('active', active);
              });
            }
            steps.go(3);
            toast('Here it is again, ready when you are.');
          } else {
            newTitle.value = p.new_title || '';
            newStyle.value = p.new_style || '';
            newLyrics.value = p.new_lyrics || '';
            sourceUrl.value = p.source_url || '';
            steps.unlock(4);
            steps.go(4);
            toast('Here it is again.');
          }
        });
      });

      // Delete
      historyEl.querySelectorAll('.delete-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!confirm('Delete this song for everyone?')) return;
          try { await api.deleteRecord(btn.dataset.id); toast('Deleted.'); await loadHistory(); }
          catch (err) { toast(err.message); }
        });
      });

      // Save Suno link
      historyEl.querySelectorAll('.save-link-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const input = historyEl.querySelector(`.suno-link-input[data-id="${btn.dataset.id}"]`);
          const link = input ? input.value.trim() : '';
          if (!link) { toast('Paste a Suno link first.'); return; }
          const row = rows.find((r) => String(r.id) === btn.dataset.id);
          if (!row) return;
          try {
            await api.updateRecord(btn.dataset.id, { title: row.title, payload: { ...row.payload, suno_link: link } });
            toast('Saved! You can play it from here now.');
            await loadHistory();
          } catch (err) { toast(err.message); }
        });
      });

      // Remove Suno link
      historyEl.querySelectorAll('.clear-link-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const row = rows.find((r) => String(r.id) === btn.dataset.id);
          if (!row) return;
          try {
            const updated = { ...row.payload };
            delete updated.suno_link;
            await api.updateRecord(btn.dataset.id, { title: row.title, payload: updated });
            toast('Link removed.');
            await loadHistory();
          } catch (err) { toast(err.message); }
        });
      });

    } catch (err) {
      historyEl.innerHTML = `<p class="empty">${escapeHtml(err.message)}</p>`;
    }
  }

  loadHistory();
}

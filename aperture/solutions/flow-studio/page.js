import { bindInternalLinks, bindSteps, escapeHtml, layout, peek, stepsHtml } from '../../src/ui.js';

const META_AI_PROMPT =
  `Analyze the audio and overall vibe of this Instagram/Facebook post and return ONLY a valid, compact JSON object describing the musical style so I can recreate a sound-alike track in Google Flow Music (Lyria). Ignore all lyrics, spoken words, captions, and song/artist names. Focus strictly on musical and sonic attributes.

Use this exact JSON schema:

{
  "primary_genre": "",
  "sub_genres_and_fusion": [],
  "mood_and_emotion": [],
  "tempo_bpm": "",
  "groove_and_rhythm": "",
  "tonality_and_harmony": "",
  "instrumentation": {
    "drums_and_percussion": [],
    "bass": "",
    "chords_and_harmony": [],
    "lead_and_melody": []
  },
  "vocals": {
    "present": true,
    "gender_and_register": "",
    "delivery_and_texture": "",
    "backing_or_harmonies": ""
  },
  "arrangement_and_structure": "",
  "production_and_mix": "",
  "energy_arc": "",
  "flow_style_tags": [],
  "flow_ready_prompt": ""
}

Rules:
- Describe sound concretely (timbre, playing technique, groove feel, warmth/brightness, dry vs. roomy/reverberant mix) rather than vague adjectives.
- Never mention copyrighted artist names, band names, or song titles; translate their sound into genre, era, instrumentation, and production traits instead.
- If the post has no vocals or is purely instrumental, set "vocals.present": false and describe instrumental focus.
- Keep "flow_style_tags" to 8–14 concise, comma-friendly musical tags.
- Make "flow_ready_prompt" a natural, vivid 1–2 sentence producer brief combining genre, BPM/groove, key instruments, vocal style, and mix/energy—ready to paste straight into Google Flow Music with no lyrics.`;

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

// ── Vocal select options ────────────────────────────────────────────────────
const VOCAL_OPTIONS = [
  { value: 'auto',         label: 'Auto (follow song analysis)' },
  { value: 'female',       label: 'Female vocals' },
  { value: 'male',         label: 'Male vocals' },
  { value: 'duet',         label: 'Duet (male + female)' },
  { value: 'choir',        label: 'Choir / group harmonies' },
  { value: 'instrumental', label: 'Instrumental only' },
  { value: 'custom',       label: 'Custom\u2026' },
];

// ── Holiday / seasonal terms to filter when not in creative direction ───────
const HOLIDAY_TERMS = [
  'christmas', 'xmas', 'holiday', 'festive', 'sleigh', 'carol', 'carols',
  'winter wonderland', 'jingle', 'santa', 'noel', 'advent', 'yuletide',
];

function hasHolidayKeyword(text) {
  const lower = text.toLowerCase();
  return HOLIDAY_TERMS.some((t) => lower.includes(t));
}

function filterHoliday(value) {
  if (!value) return value;
  if (typeof value === 'string') {
    let s = value;
    HOLIDAY_TERMS.forEach((t) => {
      s = s.replace(new RegExp(t + '[,\\s]*', 'gi'), '').trim();
    });
    return s.replace(/,\s*,/g, ',').replace(/^,\s*|,\s*$/g, '').trim();
  }
  if (Array.isArray(value)) {
    return value.filter((item) => !HOLIDAY_TERMS.some((t) => item.toLowerCase().includes(t)));
  }
  return value;
}

function joinList(arr) {
  if (!arr || !arr.length) return '';
  return arr.join(', ');
}

// ── Main assembler ───────────────────────────────────────────────────────────
function buildFlowPasteBlock({ rawAnalysis, idea, vocalMode, customVocal, structure }) {
  // 1. Parse JSON (strip optional markdown fences)
  let j = null;
  try {
    const cleaned = rawAnalysis.trim()
      .replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
    j = JSON.parse(cleaned);
  } catch (_) {
    return buildFallbackBlock({ rawAnalysis, idea, vocalMode, customVocal, structure });
  }

  // 2. Holiday sanitization — only strip if creative direction has no holiday keywords
  const keepHoliday = hasHolidayKeyword(idea);
  const sanitize = (v) => keepHoliday ? v : filterHoliday(v);

  // 3. Genre line
  const genre     = sanitize(j.primary_genre || '');
  const subGenres = sanitize(j.sub_genres_and_fusion || []);
  const genreLine = [genre, ...(Array.isArray(subGenres) ? subGenres : [subGenres])].filter(Boolean).join(' / ');

  // 4. Instrumentation
  const inst       = j.instrumentation || {};
  const drumsList  = joinList(inst.drums_and_percussion) || '\u2014';
  const bass       = inst.bass                           || '\u2014';
  const chordsList = joinList(inst.chords_and_harmony)   || '\u2014';
  const leadList   = joinList(inst.lead_and_melody)      || '\u2014';

  // 5. Style tags
  const rawTags  = sanitize(j.flow_style_tags || []);
  const styleTags = Array.isArray(rawTags) ? rawTags.join(', ') : rawTags;

  // 6. Vocal direction
  const vocals = j.vocals || {};
  let resolvedVocal;
  if (vocalMode === 'instrumental' || vocals.present === false) {
    resolvedVocal = 'Instrumental only \u2014 do not generate singing or lyrics.';
  } else if (vocalMode === 'custom' && customVocal) {
    const texture = vocals.delivery_and_texture ? `, ${vocals.delivery_and_texture}` : '';
    const backing = vocals.backing_or_harmonies  ? `; backing: ${vocals.backing_or_harmonies}` : '';
    resolvedVocal = `${customVocal}${texture}${backing}`;
  } else if (vocalMode === 'female') {
    const texture = vocals.delivery_and_texture ? `, ${vocals.delivery_and_texture}` : '';
    const backing = vocals.backing_or_harmonies  ? `; backing: ${vocals.backing_or_harmonies}` : '';
    resolvedVocal = `Female lead vocals${texture}${backing}`;
  } else if (vocalMode === 'male') {
    const texture = vocals.delivery_and_texture ? `, ${vocals.delivery_and_texture}` : '';
    const backing = vocals.backing_or_harmonies  ? `; backing: ${vocals.backing_or_harmonies}` : '';
    resolvedVocal = `Male lead vocals${texture}${backing}`;
  } else if (vocalMode === 'duet') {
    const texture = vocals.delivery_and_texture ? `, ${vocals.delivery_and_texture}` : '';
    const backing = vocals.backing_or_harmonies  ? `; backing: ${vocals.backing_or_harmonies}` : '';
    resolvedVocal = `Duet (male + female)${texture}${backing}`;
  } else if (vocalMode === 'choir') {
    const backing = vocals.backing_or_harmonies  ? `, ${vocals.backing_or_harmonies}` : '';
    resolvedVocal = `Choir / group harmonies${backing}`;
  } else {
    // Auto
    const parts = [vocals.gender_and_register, vocals.delivery_and_texture, vocals.backing_or_harmonies].filter(Boolean);
    resolvedVocal = parts.join('; ') || 'Follow the song analysis.';
  }

  // 7. Arrangement + energy arc
  const arrangeLine = [j.arrangement_and_structure, j.energy_arc].filter(Boolean).join(' \u2014 ');

  // 8. Structure tags stacked one per line
  const structureStacked = structure.split(',').map((s) => s.trim()).join('\n');

  // 9. Assembled prompt
  return [
    'Write complete, singable song lyrics following the exact story and section order below, and immediately generate the full song in the musical style and production specified.',
    '',
    '=== MUSICAL STYLE & PRODUCTION ===',
    `Genre & Feel: ${genreLine || '\u2014'}, adapted naturally to the mood and story of the lyrics.`,
    `Tempo & Groove: ${j.tempo_bpm || '\u2014'} BPM. ${j.groove_and_rhythm || ''}`.trimEnd(),
    `Tonality & Harmony: ${j.tonality_and_harmony || '\u2014'}`,
    'Instrumentation:',
    `  - Drums & Percussion: ${drumsList}`,
    `  - Bass: ${bass}`,
    `  - Chords & Harmony: ${chordsList}`,
    `  - Lead & Melody: ${leadList}`,
    `Vocals: ${resolvedVocal}`,
    `Arrangement & Energy Arc: ${arrangeLine || '\u2014'}`,
    `Mix & Acoustics: ${j.production_and_mix || '\u2014'}`,
    `Style Tags: ${styleTags || '\u2014'}`,
    '',
    '=== SONG DIRECTION & STORY ===',
    idea,
    '',
    '=== REQUIRED SONG STRUCTURE ===',
    'Write lyrics ONLY for these sections in this exact order, with each tag on its own line:',
    '',
    structureStacked,
    '',
    '=== SONGWRITING & GENERATION RULES ===',
    `- Write natural, rhythmic, singable lyrics that fit the ${j.tempo_bpm || 'given'} BPM groove and stress patterns effortlessly.`,
    '- Keep imagery vivid, grounded, and cohesive with SONG DIRECTION & STORY; do not introduce unrequested holiday or outside themes.',
    '- Make the chorus memorable and emotionally resonant, building energy naturally into the chorus and easing or resolving cleanly as directed by the arrangement arc.',
    '- Output the section-tagged lyrics and generate the song directly without extra commentary or explanations.',
  ].join('\n');
}

// Fallback when JSON parse fails — raw analysis passed through as free text
function buildFallbackBlock({ rawAnalysis, idea, vocalMode, customVocal, structure }) {
  const vocalLine = vocalMode === 'instrumental'
    ? 'Instrumental only \u2014 do not generate singing or lyrics.'
    : vocalMode === 'custom' && customVocal
      ? customVocal
      : vocalMode === 'auto'
        ? 'Follow the song analysis.'
        : vocalMode.charAt(0).toUpperCase() + vocalMode.slice(1) + ' lead vocals.';

  const structureStacked = structure.split(',').map((s) => s.trim()).join('\n');

  return [
    'Write complete, singable song lyrics following the exact story and section order below, and immediately generate the full song in the musical style and production specified.',
    '',
    '=== MUSICAL STYLE & PRODUCTION ===',
    rawAnalysis,
    '',
    `Vocals: ${vocalLine}`,
    '',
    '=== SONG DIRECTION & STORY ===',
    idea,
    '',
    '=== REQUIRED SONG STRUCTURE ===',
    'Write lyrics ONLY for these sections in this exact order, with each tag on its own line:',
    '',
    structureStacked,
    '',
    '=== SONGWRITING & GENERATION RULES ===',
    '- Write natural, rhythmic, singable lyrics that fit the groove and stress patterns effortlessly.',
    '- Keep imagery vivid, grounded, and cohesive with SONG DIRECTION & STORY; do not introduce unrequested holiday or outside themes.',
    '- Make the chorus memorable and emotionally resonant, building energy naturally into the chorus.',
    '- Output the section-tagged lyrics and generate the song directly without extra commentary or explanations.',
  ].join('\n');
}

async function copyText(text, onSuccess, onFail) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      onSuccess();
      return;
    }
  } catch (_) { /* fall through */ }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:0;left:-9999px';
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, ta.value.length);
  const ok = document.execCommand('copy');
  document.body.removeChild(ta);
  if (ok) onSuccess();
  else if (onFail) onFail();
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
          <li>Open the reel on Instagram, tap Meta AI, and paste the message.</li>
          <li>Copy everything it says, then come back here.</li>
        </ol>
        <div class="actions">
          <button class="button primary" type="button" id="copyMetaPromptBtn">Copy message</button>
          <button class="button secondary" type="button" data-go="2">Done, next</button>
        </div>
        ${peek("See what you're copying", `<div class="meta-prompt-box"><code id="metaPrompt" class="meta-prompt-text">${escapeHtml(META_AI_PROMPT)}</code></div>`)}`,
    },
    {
      label: 'Paste it',
      title: 'Now paste it here',
      body: `
        <p>Paste the whole thing, even if it looks like gibberish. It describes the sound.</p>
        <label class="field">What Meta AI said
          <textarea id="songAnalysis" rows="6" placeholder="Paste it here\u2026"></textarea>
        </label>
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
          <textarea id="myIdea" rows="3" placeholder="e.g. A late-night drive through the city, feeling free\u2026"></textarea>
        </label>
        <label class="field" style="margin-top:12px;">Who should sing it?
          <select id="vocalMode">
            <option value="auto" selected>Same as the reel</option>
            <option value="female">A woman</option>
            <option value="male">A man</option>
            <option value="duet">A man and a woman</option>
            <option value="choir">A choir or group</option>
            <option value="instrumental">Nobody, just music</option>
            <option value="custom">Something else\u2026</option>
          </select>
        </label>
        <label class="field" id="customVocalField" style="margin-top:8px;display:none;">Describe the voice
          <input type="text" id="customVocal" placeholder="e.g. Deep and raspy, a bit like gospel\u2026">
        </label>
        ${peek('Change the parts of the song', `<p class="hint">Tap to add or remove a part. If you're not sure, leave it as it is.</p>
          <div class="structure-grid" id="structureGrid">${buildStructureHTML()}</div>`)}
        <div class="actions">
          <button class="button secondary" type="button" data-go="2">Back</button>
          <button class="button primary" type="button" id="generateBtn">Make my song</button>
        </div>`,
    },
    {
      label: 'Your song',
      title: 'Your song is ready to make',
      body: `
        <ol class="step-list">
          <li>Tap <strong>Copy for Flow</strong>.</li>
          <li>Open Google Flow Music and paste it in. Flow writes the words and makes the song.</li>
          <li>Come back and save the link in <strong>Saved songs</strong> below, so you can play it again.</li>
        </ol>
        <div class="actions">
          <button class="button secondary" type="button" data-go="3">Back</button>
          <button class="button primary" type="button" id="copyFlowBtn">Copy for Flow</button>
        </div>
        ${peek("See what you're copying", `<textarea id="flowPasteBlock" rows="14" aria-label="Message for Flow" style="font-family:ui-monospace,Consolas,monospace;font-size:12.5px;" readonly></textarea>`)}`,
    },
  ])}
        ${peek('Saved songs', `<p class="history-meta">Everyone who uses this page can see and delete these.</p>
          <div class="history" id="history"></div>`)}

      </div>

      <style>
        .meta-prompt-box { display:flex; flex-direction:column; background:#f6f1e8; border-radius:10px; padding:12px 14px; margin-bottom:12px; overflow:hidden; }
        .meta-prompt-text { white-space:pre-wrap; font-size:12px; word-break:break-word; overflow-wrap:anywhere; display:block; background:transparent; padding:0; border-radius:0; }
        .structure-grid { display:flex; flex-wrap:wrap; gap:8px; margin-top:4px; }
        .structure-block { padding:9px 14px; border-radius:20px; border:1.5px solid var(--line); font-size:13px; font-weight:600; cursor:pointer; user-select:none; background:#fff; color:var(--muted); transition:0.15s; touch-action:manipulation; -webkit-tap-highlight-color:transparent; min-height:44px; display:inline-flex; align-items:center; }
        .structure-block.active { border-color:var(--accent); background:#fdf0ea; color:var(--accent); }
        .jukebox-card { padding:14px 16px; min-width:0; overflow:hidden; }
        .jukebox-top { display:flex; justify-content:space-between; align-items:flex-start; gap:10px; }
        .jukebox-info { flex:1; min-width:0; overflow:hidden; }
        .jukebox-title { font-size:15px; display:block; margin-bottom:3px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .jukebox-desc { margin:0 0 6px; font-size:13px; color:var(--text); opacity:0.8; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .jukebox-actions { display:flex; gap:6px; flex-shrink:0; align-items:flex-start; flex-wrap:wrap; }
        .jukebox-actions .button { font-size:12px; min-height:38px; padding:0 12px; }
        .jukebox-link-row { display:flex; gap:6px; align-items:center; margin-top:10px; flex-wrap:wrap; }
        .jukebox-link-row input[type=url] { flex:1; min-width:0; font-size:13px; min-height:44px; padding:0 10px; border:1.5px solid var(--line); border-radius:8px; outline:none; }
        .jukebox-link-row .button { font-size:12px; min-height:38px; padding:0 12px; flex-shrink:0; }
        .btn-danger { color:#c0392b !important; border-color:#e8c4c0 !important; }
        .btn-danger:hover { background:#fdf0ea !important; border-color:#c0392b !important; }
        @media (max-width: 430px) {
          .jukebox-top { flex-direction:column; gap:8px; }
          .jukebox-actions { width:100%; justify-content:flex-end; }
          .jukebox-link-row input[type=url] { width:100%; }
          .jukebox-link-row .button { flex:1; }
        }
      </style>
    `,
  });

  bindInternalLinks(root, navigate);

  const songAnalysis   = root.querySelector('#songAnalysis');
  const myIdea         = root.querySelector('#myIdea');
  const vocalMode      = root.querySelector('#vocalMode');
  const customVocalField = root.querySelector('#customVocalField');
  const customVocalInput = root.querySelector('#customVocal');
  const steps          = bindSteps(root, { unlocked: 3 });
  const flowPasteBlock = root.querySelector('#flowPasteBlock');
  const historyEl      = root.querySelector('#history');
  const generateBtn    = root.querySelector('#generateBtn');

  // Structure toggles
  root.querySelector('#structureGrid').addEventListener('click', (e) => {
    const block = e.target.closest('.structure-block');
    if (!block) return;
    const cb = block.querySelector('.structure-cb');
    cb.checked = !cb.checked;
    block.classList.toggle('active', cb.checked);
  });

  root.querySelector('#copyMetaPromptBtn').addEventListener('click', () => {
    copyText(META_AI_PROMPT, () => toast('Copied! Now paste it to Meta AI.'));
  });

  // Show / hide custom vocal input
  vocalMode.addEventListener('change', () => {
    customVocalField.style.display = vocalMode.value === 'custom' ? '' : 'none';
  });

  root.querySelector('#copyFlowBtn').addEventListener('click', () => {
    copyText(flowPasteBlock.value, () => toast('Copied! Now paste it into Google Flow Music.'));
  });

  // Generate: build paste block locally, save to Jukebox, show output
  generateBtn.addEventListener('click', async () => {
    const analysis  = songAnalysis.value.trim();
    const idea      = myIdea.value.trim();
    const structure = getSelectedStructure(root);
    if (!analysis)  { steps.go(2); toast('Paste what Meta AI said first.'); return; }
    if (!idea)      { toast('Tell me what your new song should be about.'); return; }
    if (!structure) { toast('Pick at least one part of the song.'); return; }

    const block = buildFlowPasteBlock({
      rawAnalysis: analysis,
      idea,
      vocalMode: vocalMode.value,
      customVocal: customVocalInput.value.trim(),
      structure,
    });

    flowPasteBlock.value = block;
    steps.unlock(4);
    steps.go(4);

    // Save to Jukebox immediately with pending-link status
    const title = idea.slice(0, 60);
    try {
      await api.saveRecord({
        solutionId: solution.id,
        title,
        payload: {
          saved_analysis:   analysis,
          saved_idea:       idea,
          saved_vocal_mode: vocalMode.value,
          saved_custom_vocal: customVocalInput.value.trim(),
          saved_structure:  structure,
          flow_paste_block: block,
          status: 'pending-link',
        },
      });
      toast('Saved to Saved songs.');
      await loadHistory();
    } catch (err) {
      toast(`Your song is ready, but it couldn\u2019t be saved: ${err.message}`);
    }
  });

  async function loadHistory() {
    try {
      const rows = await api.listRecords(solution.id);
      if (!rows.length) { historyEl.innerHTML = '<p class="empty">No saved songs yet.</p>'; return; }

      historyEl.innerHTML = rows.map((row) => {
        const p = row.payload || {};
        const desc  = (p.saved_idea || '').slice(0, 90);
        const savedLink = p.flow_link || '';

        // Link row: input + Save when no link; Play + Copy prompt + Remove when link saved
        const linkRow = savedLink
          ? `<div class="jukebox-link-row">
               <a class="button primary" href="${escapeHtml(savedLink)}" target="_blank" rel="noopener">\u25b6\ufe0f Play</a>
               <button class="button secondary copy-prompt-btn" type="button" data-id="${row.id}">Copy for Flow</button>
               <button class="button secondary btn-danger clear-link-btn" type="button" data-id="${row.id}">Remove link</button>
             </div>`
          : `<div class="jukebox-link-row">
               <input type="url" class="flow-link-input" data-id="${row.id}" placeholder="Paste Flow Music link\u2026">
               <button class="button secondary save-link-btn" type="button" data-id="${row.id}">Save</button>
             </div>`;

        return `<article class="history-item jukebox-card" data-id="${row.id}">
          <div class="jukebox-top">
            <div class="jukebox-info">
              <strong class="jukebox-title">${escapeHtml(row.title)}</strong>
              ${desc ? `<p class="jukebox-desc">${escapeHtml(desc)}</p>` : ''}
            </div>
            <div class="jukebox-actions">
              <button class="button secondary load-btn" type="button" data-id="${row.id}">Open</button>
              <button class="button secondary btn-danger delete-btn" type="button" data-id="${row.id}">Delete</button>
            </div>
          </div>
          ${linkRow}
        </article>`;
      }).join('');

      // Load — restores inputs and paste block
      historyEl.querySelectorAll('.load-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const row = rows.find((r) => String(r.id) === btn.dataset.id);
          if (!row) return;
          const p = row.payload || {};
          if (p.saved_analysis)    songAnalysis.value  = p.saved_analysis;
          if (p.saved_idea)        myIdea.value        = p.saved_idea;
          if (p.saved_vocal_mode)  vocalMode.value     = p.saved_vocal_mode;
          if (p.saved_custom_vocal) {
            customVocalInput.value = p.saved_custom_vocal;
            customVocalField.style.display = p.saved_vocal_mode === 'custom' ? '' : 'none';
          }
          if (p.saved_structure) {
            const tags = p.saved_structure.split(',').map((s) => s.trim());
            root.querySelectorAll('.structure-cb').forEach((cb) => {
              const block  = STRUCTURE_BLOCKS.find((b) => b.id === cb.dataset.id);
              const active = block && tags.includes(block.tag);
              cb.checked = active;
              cb.closest('.structure-block').classList.toggle('active', active);
            });
          }
          if (p.flow_paste_block) {
            flowPasteBlock.value = p.flow_paste_block;
            steps.unlock(4);
            steps.go(4);
          } else {
            steps.go(2);
          }
          toast('Here it is again.');
        });
      });

      // Copy prompt from Jukebox card
      historyEl.querySelectorAll('.copy-prompt-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const row = rows.find((r) => String(r.id) === btn.dataset.id);
          if (!row) return;
          const block = (row.payload || {}).flow_paste_block || '';
          if (!block) { toast('There is nothing saved to copy for this one.'); return; }
          copyText(block, () => toast('Copied! Now paste it into Google Flow Music.'));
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

      // Save Flow link
      historyEl.querySelectorAll('.save-link-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const input = historyEl.querySelector(`.flow-link-input[data-id="${btn.dataset.id}"]`);
          const link  = input ? input.value.trim() : '';
          if (!link) { toast('Paste a Flow Music link first.'); return; }
          const row = rows.find((r) => String(r.id) === btn.dataset.id);
          if (!row) return;
          try {
            await api.updateRecord(btn.dataset.id, {
              title: row.title,
              payload: { ...row.payload, flow_link: link, status: 'linked' },
            });
            toast('Saved! You can play it from here now.');
            await loadHistory();
          } catch (err) { toast(err.message); }
        });
      });

      // Remove Flow link
      historyEl.querySelectorAll('.clear-link-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const row = rows.find((r) => String(r.id) === btn.dataset.id);
          if (!row) return;
          try {
            const updated = { ...row.payload };
            delete updated.flow_link;
            updated.status = 'pending-link';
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

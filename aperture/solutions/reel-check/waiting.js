/** The "unpacking" screen shown while a post is being checked. */

// The topic is guessed from words in the pasted text, so the fun starts at once and costs nothing.
// Words that appear in every Meta AI answer (post, video, AI, GitHub, bio...) must stay out of `words`.
const THEMES = [
  { id: 'crafts', words: /\b(crochet\w*|knit\w*|yarns?|amigurumi|sew(?:ing|n)?|embroider\w*|macrame|quilt\w*|handmade|crafts?|stitch\w*)\b/gi,
    bits: ['🧶', '🪡', '🧵'], lines: ['Untangling the yarn', 'Counting the stitches', 'Following the thread', 'Picking up a dropped stitch'] },
  { id: 'food', words: /\b(recipes?|cook(?:ing|ed)?|bak(?:e|ed|ing)|ingredients?|oven|meals?|dinner|breakfast|chicken|pasta|cakes?|bread|sourdough|dessert|air ?fryer|kitchen)\b/gi,
    bits: ['🍅', '🧄', '🌿'], lines: ['Preheating the oven', 'Tasting for salt', 'Checking the recipe', 'Letting it simmer'] },
  { id: 'tech', words: /\b(n8n|automat\w*|workflows?|agents?|coding|coders?|code|software|apps?|chatgpt|claude|prompts?|saas|python|no-code|open[- ]source|templates?)\b/gi,
    bits: ['🤖', '⚙️', '💡'], lines: ['Popping the hood', 'Following the wires', 'Tightening a few screws', 'Seeing what makes it tick'] },
  { id: 'money', words: /\b(invest\w*|stocks?|crypto|bitcoin|income|passive|profits?|budget\w*|savings?|side hustle|dropshipping|trading|per month|a month|wealth)\b/gi,
    bits: ['💰', '🪙', '🧾'], lines: ['Counting the coins', 'Reading the small print', 'Checking the receipts', 'Shaking the piggy bank'] },
  { id: 'fitness', words: /\b(workouts?|gym|fitness|exercis\w*|squats?|protein|muscles?|abs|cardio|yoga|pilates|running|weight loss|reps|calories)\b/gi,
    bits: ['💪', '🏋️', '👟'], lines: ['Warming up', 'Doing a few stretches', 'One more rep', 'Catching my breath'] },
  { id: 'travel', words: /\b(travel\w*|trips?|flights?|hotels?|beach(?:es)?|itinerary|destinations?|airbnb|visa|passport|safari|hik(?:e|ing)|island|road ?trip)\b/gi,
    bits: ['✈️', '🧳', '🗺️'], lines: ['Unfolding the map', 'Packing a bag', 'Asking the locals', 'Checking the route'] },
  { id: 'home', words: /\b(diy|renovat\w*|furniture|decor|woodwork\w*|paint(?:ing|ed)?|drill|shelf|shelves|interior|declutter\w*|clean(?:ing)?|organi[sz](?:e|ing))\b/gi,
    bits: ['🔨', '🪚', '🎨'], lines: ['Measuring twice', 'Looking for the right screw', 'Reading the instructions', 'Sanding the edges'] },
  { id: 'garden', words: /\b(garden\w*|plants?|seeds?|soil|compost|vegetables?|flowers?|herbs?|succulents?|harvest|lawn)\b/gi,
    bits: ['🌱', '🪴', '🌻'], lines: ['Digging a little deeper', 'Watering the seedlings', 'Pulling a few weeds', 'Turning the soil'] },
  { id: 'beauty', words: /\b(skincare|skin|serum|make-?up|hair|nails?|beauty|moisturi[sz]er|sunscreen|retinol|lipstick|collagen|outfits?|fashion)\b/gi,
    bits: ['💄', '🪞', '✨'], lines: ['Reading the label', 'Checking the mirror', 'Looking past the filter', 'Testing a small patch'] },
  { id: 'pets', words: /\b(dogs?|pupp(?:y|ies)|cats?|kittens?|pets?|vets?|leash|treats)\b/gi,
    bits: ['🐾', '🦴', '🐶'], lines: ['Sniffing around', 'Following the paw prints', 'Digging up a bone', 'Fetching the facts'] },
  { id: 'music', words: /\b(songs?|music|guitar|piano|lyrics|suno|melody|producer|spotify|singer|singing|playlist|vinyl)\b/gi,
    bits: ['🎵', '🎸', '🎧'], lines: ['Tuning up', 'Listening closely', 'Finding the rhythm', 'Playing it back'] },
  { id: 'photo', words: /\b(photograph\w*|cameras?|lens(?:es)?|lightroom|photoshop|editing|presets?|filmmaking|drone)\b/gi,
    bits: ['📷', '🎞️', '🔍'], lines: ['Bringing it into focus', 'Zooming in', 'Checking the lighting', 'Developing the picture'] },
];
const GENERAL = { id: 'general', bits: ['🔍', '✨', '💬'], lines: ['Having a good look', 'Joining the dots', 'Asking the right questions', 'Taking a closer look'] };
const UNPACKING = ['Lifting the lid', 'Unpacking the details', 'Peeling back the layers', 'Checking what is inside', 'Laying out the pieces'];

/** The topic mentioned most, as long as it comes up at least twice. */
export function pickTheme(text) {
  let best = GENERAL;
  let most = 1;
  THEMES.forEach((theme) => {
    const count = (text.match(theme.words) || []).length;
    if (count > most) { best = theme; most = count; }
  });
  return best;
}

/** Topic lines and unpacking lines, taking turns. */
export function waitingLines(text) {
  const { lines } = pickTheme(text);
  const handle = text.match(/(?<![\w.])@[a-z0-9_](?:[\w.]{0,28}\w)?/i)?.[0];
  // A long name would wrap and make the screen jump.
  const topic = handle && handle.length <= 18 ? [lines[0], `Reading ${handle}'s post`, ...lines.slice(1)] : lines;
  return topic.flatMap((line, i) => (UNPACKING[i] ? [line, UNPACKING[i]] : [line]));
}

export const WAITING_STYLES = `
  .rc-wait { text-align: center; padding: 8px 0 14px; }
  .rc-box { display: block; width: 100%; max-width: 300px; margin: 0 auto; overflow: visible; }
  .rc-card, .rc-guide, .rc-star { animation: 6s cubic-bezier(.2, .7, .2, 1) infinite both; }
  .rc-card { animation-name: rc-rise; }
  .rc-card text { font-size: 19px; text-anchor: middle; dominant-baseline: central; }
  .rc-guide { stroke-dasharray: 2 5; animation-name: rc-guide; }
  .rc-star { animation: rc-star 2.4s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
  .rc-glow { animation: rc-glow 3s ease-in-out infinite; }
  .step-panel .rc-line { margin: 16px 0 6px; min-height: 28px; font-size: 18px; font-weight: 700; color: var(--accent); }
  .rc-line span { display: inline-block; animation: rc-in .35s ease-out; }
  .rc-line i { font-style: normal; animation: rc-dot 1.2s infinite; }
  .rc-line i:nth-of-type(2) { animation-delay: .2s; }
  .rc-line i:nth-of-type(3) { animation-delay: .4s; }
  .step-panel .rc-wait .rc-note { margin: 0; min-height: 40px; }
  @keyframes rc-rise {
    0% { opacity: 0; transform: translate(var(--dx), var(--dy)) scale(.3); }
    8% { opacity: 1; }
    30% { transform: none; }
    55% { transform: translateY(-4px); }
    80% { opacity: 1; transform: none; }
    90%, 100% { opacity: 0; transform: translateY(-10px); }
  }
  @keyframes rc-guide { 0%, 14% { opacity: 0; } 32%, 78% { opacity: .8; } 88%, 100% { opacity: 0; } }
  @keyframes rc-star { 0%, 100% { opacity: 0; transform: scale(.3) rotate(0); } 50% { opacity: 1; transform: scale(1) rotate(45deg); } }
  @keyframes rc-glow { 0%, 100% { opacity: .65; } 50% { opacity: 1; } }
  @keyframes rc-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
  @keyframes rc-dot { 0%, 100% { opacity: .2; } 50% { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) {
    .rc-wait * { animation: none !important; }
  }
`;

// Where each piece ends up, around the open box. The pieces start inside it, at 120, 150.
const SPOTS = [[34, 78], [70, 38], [120, 22], [170, 38], [206, 78]];
const PLAY = '<path d="M-5-7v14L7 0z" fill="#b4532a" stroke="#b4532a" stroke-width="2" stroke-linejoin="round"/>';
const CHAT = '<path d="M-9-7H9V5H0l-5 5V5h-4z" fill="none" stroke="#b4532a" stroke-width="2" stroke-linejoin="round"/><path d="M-4-1h8" stroke="#b4532a" stroke-width="2" stroke-linecap="round"/>';

/** An open box with the pieces of the post rising out of it: things from its topic, the video and the comments. */
function boxHtml([a, b, c]) {
  const emoji = (bit) => `<text y="1">${bit}</text>`;
  const pieces = [emoji(a), PLAY, emoji(b), CHAT, emoji(c)];
  const delay = (i) => `animation-delay:${[0.4, 0, 0.8, 0.2, 0.6][i]}s`;
  return `<svg class="rc-box" viewBox="0 0 240 222" aria-hidden="true">
    <defs>
      <linearGradient id="rcBeam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#e9b75c" stop-opacity=".75"/><stop offset="1" stop-color="#e9b75c" stop-opacity="0"/></linearGradient>
      <linearGradient id="rcInside" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a5a22"/><stop offset="1" stop-color="#ffdf94"/></linearGradient>
    </defs>
    <g stroke="#c4a574" stroke-width="1.5" stroke-linejoin="round">
      <path d="M62 142l58-26-16-24-60 25z" fill="#3a342a"/><path d="M178 142l-58-26 16-24 60 25z" fill="#2f2a22"/>
      <path d="M62 142l58-26 58 26-58 26z" fill="url(#rcInside)"/>
    </g>
    <path class="rc-glow" d="M64 142l56 25 56-25L214 12H26z" fill="url(#rcBeam)"/>
    <g fill="none" stroke="#c4a574" stroke-width="1.3" stroke-linecap="round">
      ${SPOTS.map(([x, y], i) => `<path class="rc-guide" style="${delay(i)}" d="M120 142L${x} ${y}"/>`).join('')}
    </g>
    ${SPOTS.map(([x, y], i) => `<g transform="translate(${x} ${y})"><g class="rc-card" style="--dx:${120 - x}px;--dy:${150 - y}px;${delay(i)}"><rect x="-18" y="-18" width="36" height="36" rx="10" fill="#fffcf7" stroke="#c4a574" stroke-width="1.5"/>${pieces[i]}</g></g>`).join('')}
    <g stroke="#c4a574" stroke-width="1.5" stroke-linejoin="round">
      <path d="M62 142l58 26v48l-58-26z" fill="#2b2720"/><path d="M178 142l-58 26v48l58-26z" fill="#1a1814"/>
      <path d="M62 142l58 26-20 13-59-26z" fill="#3a342a"/><path d="M178 142l-58 26 20 13 59-26z" fill="#2f2a22"/>
    </g>
    <g fill="#d9a441">
      ${[[96, 76, 0], [146, 88, 0.8], [120, 60, 1.5], [18, 122, 1.1], [224, 126, 0.4]].map(([x, y, d]) => `<path class="rc-star" style="animation-delay:${d}s" d="M${x} ${y - 6}l1.6 4.4L${x + 6} ${y}l-4.4 1.6L${x} ${y + 6}l-1.6-4.4L${x - 6} ${y}l4.4-1.6z"/>`).join('')}
    </g>
  </svg>`;
}

/** Start the show inside `el`. Returns a function that stops it. */
export function startWaiting(el, text) {
  const theme = pickTheme(text);
  const lines = waitingLines(text);
  el.innerHTML = `<div class="rc-wait" data-theme="${theme.id}">
    ${boxHtml(theme.bits)}
    <p class="rc-line" aria-hidden="true"><span></span><i>.</i><i>.</i><i>.</i></p>
    <p class="rc-note" role="status">This usually takes less than a minute. Please keep this page open.</p>
  </div>`;
  const line = el.querySelector('.rc-line');
  const note = el.querySelector('.rc-note');
  let turn = 0;
  const next = () => {
    const words = document.createElement('span');
    words.textContent = lines[turn % lines.length];
    line.querySelector('span').replaceWith(words);
    turn += 1;
  };
  next();
  const timer = setInterval(next, 3200);
  const slow = setTimeout(() => {
    note.textContent = "It's a bit slow today, but I'm still on it. Please keep this page open.";
  }, 30_000);
  return () => {
    clearInterval(timer);
    clearTimeout(slow);
    el.innerHTML = '';
  };
}

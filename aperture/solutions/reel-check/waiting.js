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
const UNPACKING = ['Warming up the hologram', 'Scanning the layers', 'Pulling the pieces apart', 'Decoding the small print', 'Putting it in plain words'];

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

/** One lap around the hologram, as an ellipse: bigger and in front at the bottom, smaller and behind at the top. */
const ORBIT = Array.from({ length: 25 }, (_, i) => {
  const angle = (i / 24) * 2 * Math.PI;
  const depth = Math.sin(angle);
  return `${((i / 24) * 100).toFixed(2)}% { transform: translate(${(Math.cos(angle) * 122).toFixed(1)}px, ${(depth * 34).toFixed(1)}px) scale(${(0.88 + depth * 0.18).toFixed(2)}); opacity: ${(0.88 + depth * 0.12).toFixed(2)}; z-index: ${depth > 0 ? 3 : 1}; }`;
}).join(' ');

export const WAITING_STYLES = `
  .rc-wait { text-align: center; padding: 8px 0 14px; }
  .rc-stage { position: relative; height: 300px; overflow: hidden; border-radius: 18px; perspective: 900px; background: radial-gradient(ellipse 75% 55% at 50% 48%, #2a2f5e 0, #15172f 55%, #0b0c1b 100%); }
  .rc-stage > * { position: absolute; left: 50%; }
  .rc-cone { bottom: 34px; width: 250px; height: 215px; margin-left: -125px; clip-path: polygon(0 0, 100% 0, 66% 100%, 34% 100%); background: linear-gradient(to top, rgba(125, 227, 255, .42), rgba(183, 156, 255, .1) 60%, transparent); animation: rc-glow 3s ease-in-out infinite; }
  .rc-ring { bottom: 14px; width: 150px; height: 40px; margin-left: -75px; border: 1.5px solid #7de3ff; border-radius: 50%; box-shadow: 0 0 16px rgba(125, 227, 255, .6), inset 0 0 16px rgba(125, 227, 255, .5); }
  .rc-ring + .rc-ring { bottom: 22px; width: 88px; height: 23px; margin-left: -44px; background: radial-gradient(ellipse, #fff 0, #7de3ff 45%, rgba(125, 227, 255, .2) 100%); }
  .rc-ring.rc-pulse { background: none; box-shadow: none; animation: rc-pulse 2.6s ease-out infinite; }
  .rc-holo { top: 74px; width: 92px; height: 132px; margin-left: -46px; z-index: 2; transform-style: preserve-3d; transform: rotateX(62deg) rotateZ(-34deg); animation: rc-sway 7s ease-in-out infinite; }
  .rc-layer { position: absolute; inset: 0; display: grid; place-items: center; border-radius: 14px; border: 1.5px solid rgb(var(--c)); background: linear-gradient(140deg, rgba(var(--c), .42), rgba(var(--c), .1)); box-shadow: 0 0 18px rgba(var(--c), .45); transform: translateZ(var(--z)); animation: rc-split 7s cubic-bezier(.6, 0, .2, 1) infinite; }
  .rc-layer svg { width: 62px; height: 92px; overflow: visible; }
  .rc-layer:not(:first-child) svg { animation: rc-show 7s ease infinite; }
  .rc-scan { position: absolute; inset: -12px; border-radius: 20px; border: 2px solid #fff; background: rgba(125, 227, 255, .16); box-shadow: 0 0 22px #7de3ff; transform: translateZ(100px); animation: rc-scan 3.5s ease-in-out infinite alternate; }
  .rc-orb { top: 134px; width: 48px; height: 48px; margin-left: -24px; display: grid; place-items: center; border-radius: 50%; font-size: 25px; line-height: 1; border: 1px solid rgba(255, 255, 255, .55); background: radial-gradient(circle at 32% 26%, rgba(255, 255, 255, .55), rgba(183, 156, 255, .22) 45%, rgba(125, 227, 255, .2)); box-shadow: 0 0 16px rgba(183, 156, 255, .6); animation: rc-orbit 9s linear infinite; }
  .rc-spark { bottom: 46px; width: 3px; height: 3px; border-radius: 50%; background: #fff; box-shadow: 0 0 7px 1px #7de3ff; opacity: 0; animation: rc-spark 3.4s linear infinite; }
  .step-panel .rc-line { margin: 18px 0 6px; min-height: 28px; font-size: 18px; font-weight: 700; color: var(--accent); }
  .rc-line span { display: inline-block; animation: rc-in .35s ease-out; }
  .rc-line i { font-style: normal; animation: rc-dot 1.2s infinite; }
  .rc-line i:nth-of-type(2) { animation-delay: .2s; }
  .rc-line i:nth-of-type(3) { animation-delay: .4s; }
  .step-panel .rc-wait .rc-note { margin: 0; min-height: 40px; }
  @keyframes rc-split { 0%, 8% { transform: translateZ(0); } 38%, 78% { transform: translateZ(var(--z)); } 100% { transform: translateZ(0); } }
  @keyframes rc-show { 0%, 12% { opacity: 0; } 32%, 82% { opacity: 1; } 95%, 100% { opacity: 0; } }
  @keyframes rc-sway { 0%, 100% { transform: rotateX(62deg) rotateZ(-46deg); } 50% { transform: rotateX(58deg) rotateZ(-22deg); } }
  @keyframes rc-scan { from { transform: translateZ(-84px); opacity: .25; } 50% { opacity: .9; } to { transform: translateZ(104px); opacity: .25; } }
  @keyframes rc-orbit { ${ORBIT} }
  @keyframes rc-spark { 0% { opacity: 0; transform: translate(0, 0); } 20% { opacity: 1; } 100% { opacity: 0; transform: translate(var(--x), -200px); } }
  @keyframes rc-pulse { from { transform: scale(.6); opacity: .9; } to { transform: scale(1.7); opacity: 0; } }
  @keyframes rc-glow { 0%, 100% { opacity: .6; } 50% { opacity: 1; } }
  @keyframes rc-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
  @keyframes rc-dot { 0%, 100% { opacity: .2; } 50% { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) {
    .rc-wait * { animation: none !important; }
    .rc-orb { transform: translate(var(--x), var(--y)); }
  }
`;

// The post, layer by layer from the bottom up: the video, the caption, the comments and the link.
const LAYERS = [
  ['183, 156, 255', '<path d="M20 28v36l30-18z" fill="#fff"/>'],
  ['125, 227, 255', '<path d="M4 20h54M4 36h46M4 52h54M4 68h30" stroke="#fff" stroke-width="5" stroke-linecap="round"/>'],
  ['138, 255, 201', '<path d="M4 14h40v22H20l-8 8v-8H4zM18 52h40v22H50v8l-8-8H18z" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>'],
  ['255, 201, 138', '<path d="M27 40l8-8a11 11 0 0 1 16 16l-9 9M35 52l-8 8a11 11 0 0 1-16-16l9-9M24 53l14-14" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>'],
];

/** The post as a hologram that glides apart into glass layers, with things from its topic circling around it. */
function hologramHtml(bits) {
  return `<div class="rc-stage" aria-hidden="true">
    <div class="rc-cone"></div>
    <div class="rc-ring"></div><div class="rc-ring"></div><div class="rc-ring rc-pulse"></div>
    ${Array.from({ length: 12 }, (_, i) => `<i class="rc-spark" style="margin-left:${((i * 37) % 90) - 45}px;--x:${((i * 53) % 110) - 55}px;animation-delay:-${(i * 0.61).toFixed(2)}s"></i>`).join('')}
    <div class="rc-holo">
      ${LAYERS.map(([colour, shape], i) => `<div class="rc-layer" style="--c:${colour};--z:${-66 + i * 48}px"><svg viewBox="0 0 62 92">${shape}</svg></div>`).join('')}
      <div class="rc-scan"></div>
    </div>
    ${bits.map((bit, i) => `<div class="rc-orb" style="--x:${[-118, 118, 96][i]}px;--y:${[20, -40, 66][i]}px;animation-delay:-${i * 3}s">${bit}</div>`).join('')}
  </div>`;
}

/** Start the show inside `el`. Returns a function that stops it. */
export function startWaiting(el, text) {
  const theme = pickTheme(text);
  const lines = waitingLines(text);
  el.innerHTML = `<div class="rc-wait" data-theme="${theme.id}">
    ${hologramHtml(theme.bits)}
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

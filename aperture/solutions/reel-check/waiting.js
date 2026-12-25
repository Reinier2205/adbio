/** The "something's cooking" screen shown while a post is being checked. */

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
const COOKING = ['Brewing', 'Stirring the pot', 'Letting it bubble', 'Adding a pinch of doubt', 'Reading between the lines'];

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

/** Topic lines and cooking lines, taking turns. */
export function waitingLines(text) {
  const { lines } = pickTheme(text);
  const handle = text.match(/(?<![\w.])@[a-z0-9_](?:[\w.]{0,28}\w)?/i)?.[0];
  // A long name would wrap and make the screen jump.
  const topic = handle && handle.length <= 18 ? [lines[0], `Reading ${handle}'s post`, ...lines.slice(1)] : lines;
  return topic.flatMap((line, i) => (COOKING[i] ? [line, COOKING[i]] : [line]));
}

export const WAITING_STYLES = `
  .rc-wait { text-align: center; padding: 8px 0 14px; }
  .rc-pot { position: relative; width: 190px; height: 196px; margin: 0 auto; }
  .rc-pot svg { position: absolute; left: 0; bottom: 0; width: 100%; }
  .rc-spoon { transform-origin: 150px 60px; animation: rc-spoon 1.5s ease-in-out infinite; }
  .rc-bubble { animation: rc-bubble 1.8s ease-in infinite; transform-box: fill-box; transform-origin: center; }
  .rc-flame { animation: rc-flame .7s ease-in-out infinite alternate; transform-box: fill-box; transform-origin: 50% 100%; }
  .rc-bit { position: absolute; left: 50%; bottom: 100px; font-size: 27px; line-height: 1; opacity: 0; animation: rc-rise 3.6s ease-out infinite; }
  .step-panel .rc-line { margin: 16px 0 6px; min-height: 28px; font-size: 18px; font-weight: 700; color: var(--accent); }
  .rc-line span { display: inline-block; animation: rc-in .35s ease-out; }
  .rc-line i { font-style: normal; animation: rc-dot 1.2s infinite; }
  .rc-line i:nth-of-type(2) { animation-delay: .2s; }
  .rc-line i:nth-of-type(3) { animation-delay: .4s; }
  .step-panel .rc-wait .rc-note { margin: 0; min-height: 40px; }
  @keyframes rc-rise { 0% { opacity: 0; transform: translate(-50%, 24px) scale(.5); } 20% { opacity: 1; } 70% { opacity: 1; } 100% { opacity: 0; transform: translate(calc(-50% + var(--x)), -84px) rotate(var(--r)); } }
  @keyframes rc-spoon { 0%, 100% { transform: rotate(0); } 50% { transform: rotate(5deg); } }
  @keyframes rc-bubble { 0% { transform: scale(.3); opacity: 0; } 50% { opacity: 1; } 100% { transform: translateY(-9px) scale(1.1); opacity: 0; } }
  @keyframes rc-flame { from { transform: scaleY(.8); } to { transform: scaleY(1.15); } }
  @keyframes rc-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
  @keyframes rc-dot { 0%, 100% { opacity: .2; } 50% { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) {
    .rc-wait * { animation: none !important; }
    .rc-bit { opacity: 1; transform: translate(calc(-50% + var(--x)), -30px); }
    .rc-bit:nth-child(n+4) { display: none; }
  }
`;

const POT = `<svg viewBox="0 0 200 150" aria-hidden="true">
  <g fill="#e08a3c"><path class="rc-flame" d="M70 148c-9-9-3-17 2-23 5 7 12 14 3 23z"/><path class="rc-flame" style="animation-delay:-.3s" d="M98 148c-11-10-3-20 3-27 6 8 13 17 3 27z"/><path class="rc-flame" style="animation-delay:-.5s" d="M127 148c-9-9-3-17 2-23 5 7 12 14 3 23z"/></g>
  <path d="M38 66h124v30a28 28 0 0 1-28 28H66a28 28 0 0 1-28-28z" fill="#b4532a"/>
  <path d="M38 76H26a8 8 0 0 0 0 16h12M162 76h12a8 8 0 0 1 0 16h-12" fill="none" stroke="#8f3f1e" stroke-width="7" stroke-linecap="round"/>
  <ellipse cx="100" cy="66" rx="62" ry="11" fill="#8f3f1e"/><ellipse cx="100" cy="67" rx="54" ry="7.5" fill="#f0b45f"/>
  <g fill="#fff3d9"><circle class="rc-bubble" cx="72" cy="66" r="5"/><circle class="rc-bubble" style="animation-delay:.6s" cx="102" cy="68" r="6"/><circle class="rc-bubble" style="animation-delay:1.1s" cx="128" cy="65" r="4.5"/></g>
  <g class="rc-spoon"><path d="M150 60l34-30" stroke="#6f6a62" stroke-width="6" stroke-linecap="round"/><path d="M150 60l-14 9" stroke="#6f6a62" stroke-width="9" stroke-linecap="round"/></g>
</svg>`;

/** Start the show inside `el`. Returns a function that stops it. */
export function startWaiting(el, text, { backupAfterMs = Infinity } = {}) {
  const theme = pickTheme(text);
  const lines = waitingLines(text);
  el.innerHTML = `<div class="rc-wait" data-theme="${theme.id}">
    <div class="rc-pot" aria-hidden="true">
      ${[...theme.bits, ...theme.bits].slice(0, 5).map((bit, i) => `<span class="rc-bit" style="--x:${[-58, 42, -14, 64, -38][i]}px;--r:${[-30, 24, 12, 40, -18][i]}deg;animation-delay:${i * 0.72}s">${bit}</span>`).join('')}
      ${POT}
    </div>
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
  const slow = Number.isFinite(backupAfterMs) && setTimeout(() => {
    note.textContent = "It's a bit slow today, so I've asked a second helper too.";
  }, backupAfterMs + 1000);
  return () => {
    clearInterval(timer);
    clearTimeout(slow);
    el.innerHTML = '';
  };
}

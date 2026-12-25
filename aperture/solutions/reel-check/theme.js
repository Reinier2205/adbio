/**
 * Reel Check's futuristic look. It sits in a <style> inside the page, so it overrides the
 * shared colours only while Reel Check is open. The other tools keep src/styles.css.
 */
export const THEME_STYLES = `
  :root {
    color-scheme: dark;
    --ink: #eef1ff; --muted: #aeb5dc; --line: rgba(125, 227, 255, .2); --paper: #15182f; --bg: #0a0b1a;
    --accent: #7de3ff; --accent-dark: #1c2044; --gold: #b79cff; --shadow: 0 18px 50px rgba(0, 0, 0, .45);
    --glass: rgba(125, 227, 255, .06); --night: #0a0b1a; --beam: linear-gradient(100deg, #7de3ff, #b79cff);
  }
  body { background: transparent; }
  /* Stars stay at the edges, so none lands on the text. */
  body::before { content: ""; position: fixed; inset: 0; z-index: -1; pointer-events: none; background:
    radial-gradient(1.5px 1.5px at 1.5% 24%, #fff, transparent), radial-gradient(1px 1px at 71% 9%, #cfe9ff, transparent), radial-gradient(1.5px 1.5px at 98% 36%, #d9ccff, transparent),
    radial-gradient(1px 1px at 1% 61%, #fff, transparent), radial-gradient(1px 1px at 98.5% 77%, #cfe9ff, transparent), radial-gradient(1.5px 1.5px at 2% 91%, #fff, transparent),
    radial-gradient(ellipse 80% 45% at 12% 0, rgba(125, 227, 255, .2), transparent), radial-gradient(ellipse 80% 50% at 100% 22%, rgba(151, 110, 255, .24), transparent), radial-gradient(ellipse 90% 40% at 40% 105%, rgba(74, 120, 255, .2), transparent), var(--night); }

  .topbar { background: rgba(10, 11, 26, .78); }
  .brand-mark { color: var(--accent); box-shadow: 0 0 14px rgba(125, 227, 255, .4); }
  .welcome h1 { width: fit-content; font-size: 34px; background: linear-gradient(100deg, #fff 15%, #7de3ff 60%, #b79cff); -webkit-background-clip: text; background-clip: text; color: transparent; }

  .card { position: relative; border: 1px solid var(--line); border-radius: 22px; background: linear-gradient(160deg, rgba(40, 46, 92, .78), rgba(18, 20, 44, .88)); }
  .card::before { content: ""; position: absolute; top: 0; left: 24px; right: 24px; height: 1px; background: linear-gradient(90deg, transparent, #7de3ff, #b79cff, transparent); }
  .step-panel { animation: rc-in .4s ease-out; }
  .step-panel strong, .step-panel h3 { color: #fff; }

  .button { border-radius: 14px; transition: box-shadow .2s, border-color .2s, transform .1s; }
  .button:active { transform: scale(.98); }
  .button.primary { color: var(--night); background: var(--beam); box-shadow: 0 0 22px rgba(125, 227, 255, .32); }
  .button.primary:hover { background: var(--beam); box-shadow: 0 0 32px rgba(125, 227, 255, .55); }
  .button.secondary, .peek summary { background: var(--glass); border: 1px solid rgba(125, 227, 255, .3); color: var(--ink); }
  .button.ghost-danger { color: #ffa99e; }
  .peek summary { border-radius: 14px; }
  .button:focus-visible, .nav-link:focus-visible, .brand:focus-visible, .steps button:focus-visible, .peek summary:focus-visible { outline-color: #fff; }

  .steps li + li::before { height: 1px; background: rgba(125, 227, 255, .35); }
  .step-dot { border: 1px solid rgba(125, 227, 255, .4); background: #12142b; }
  .steps .done .step-dot { border-color: #7de3ff; background: #17304a; color: #7de3ff; }
  .steps [aria-current] .step-dot { border-color: transparent; background: var(--beam); color: var(--night); box-shadow: 0 0 18px rgba(125, 227, 255, .65); }

  textarea, input[type="text"] { border-radius: 14px; background: rgba(6, 7, 20, .6); }
  textarea::placeholder, input::placeholder { color: #8f97c4; opacity: 1; }
  textarea:focus, input:focus { box-shadow: 0 0 0 3px rgba(125, 227, 255, .18), 0 0 22px rgba(125, 227, 255, .2); }
  .history-item { border-radius: 14px; background: var(--glass); }
  .toast { border: 1px solid rgba(125, 227, 255, .45); box-shadow: 0 0 24px rgba(125, 227, 255, .3); }

  .rc-prompt { border-radius: 14px; background: rgba(6, 7, 20, .6); }
  .rc-tag { border: 1px solid rgba(174, 181, 220, .4); border-radius: 99px; padding: 3px 11px; background: rgba(174, 181, 220, .12); color: #d5daf5; }
  .rc-tag.good { border-color: rgba(138, 255, 201, .5); background: rgba(138, 255, 201, .12); color: #8affc9; }
  .rc-tag.warn { border-color: rgba(255, 201, 138, .5); background: rgba(255, 201, 138, .12); color: #ffc98a; }
  .rc-tag.bad { border-color: rgba(255, 169, 158, .5); background: rgba(255, 169, 158, .12); color: #ffa99e; }
  .rc-notice { border: 1px solid rgba(183, 156, 255, .4); border-left: 3px solid #b79cff; border-radius: 12px; background: rgba(183, 156, 255, .1); }
  .rc-stage { border: 1px solid var(--line); }
  @media (max-width: 700px) { .welcome h1 { font-size: 30px; } }
  @media (prefers-reduced-motion: reduce) { .step-panel { animation: none; } }
`;

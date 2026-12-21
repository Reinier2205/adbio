/* ADBio home button
   Adds a small "go back" button so every page has a way out, including when the
   site is opened from a phone home-screen shortcut (no browser back button there).

   Usage, just before </body>:
     <script src="/assets/home-nav.js" defer></script>

   Options, as data- attributes on that script tag:
     data-href   where the button goes            default "/"
     data-label  name read out by screen readers  default "Back to ADBio"
     data-theme  "aura" or "casino"               default "aura"
     data-pos    "tl" (top-left, the site standard), "tr", "bl", "br"
     data-only   "standalone" = show only when opened as a home-screen app
*/
(() => {
  const s = document.currentScript;
  if (!s) return;
  const o = s.dataset;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (o.only === 'standalone' && !standalone) return;

  const theme = o.theme === 'casino' ? 'casino' : 'aura';
  const pos = ['tl', 'tr', 'bl', 'br'].includes(o.pos) ? o.pos : 'tl';

  const css = `
.adbio-home{position:fixed;z-index:2147483000;width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;text-decoration:none;-webkit-tap-highlight-color:transparent;transition:transform .15s ease,box-shadow .15s ease,opacity .2s ease;box-sizing:border-box}
.adbio-home:active{transform:scale(.92)}
.adbio-home:focus-visible{outline:2px solid #3D9BE9;outline-offset:3px}
.adbio-home--tl{top:calc(env(safe-area-inset-top,0px) + 10px);left:calc(env(safe-area-inset-left,0px) + 10px)}
.adbio-home--tr{top:calc(env(safe-area-inset-top,0px) + 10px);right:calc(env(safe-area-inset-right,0px) + 10px)}
.adbio-home--bl{bottom:calc(env(safe-area-inset-bottom,0px) + 14px);left:calc(env(safe-area-inset-left,0px) + 12px)}
.adbio-home--br{bottom:calc(env(safe-area-inset-bottom,0px) + 14px);right:calc(env(safe-area-inset-right,0px) + 12px)}
.adbio-home--aura{background:rgba(18,26,42,.86);border:1px solid rgba(205,187,148,.45);color:#F7C948;box-shadow:0 6px 18px rgba(0,0,0,.45);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
.adbio-home--aura:hover{border-color:#3D9BE9;color:#6DB8F2}
.adbio-home--casino{border:2px solid #111;background:radial-gradient(circle at 30% 30%,#ffd700,#b8860b);color:#111;font-size:20px;line-height:1;box-shadow:0 3px 0 #111,0 5px 10px rgba(0,0,0,.5)}
.adbio-home--casino:active{transform:translateY(2px);box-shadow:0 1px 0 #111}
.adbio-home svg{width:22px;height:22px}
@media print{.adbio-home{display:none!important}}`;

  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  const a = document.createElement('a');
  a.href = o.href || '/';
  a.className = `adbio-home adbio-home--${theme} adbio-home--${pos}`;
  a.setAttribute('aria-label', o.label || 'Back to ADBio');
  a.title = o.label || 'Back to ADBio';
  if (theme === 'casino') {
    a.textContent = '\u{1F3E0}'; // house emoji, escaped so any page encoding shows it
  } else {
    a.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/></svg>';
  }
  document.body.appendChild(a);
  // lets a page move anything the button would cover: .adbio-home-on .logo { margin-left: 52px }
  document.documentElement.classList.add('adbio-home-on');
})();

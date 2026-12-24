export function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;',
  }[char]));
}

export function apertureMark() {
  return `<span class="brand-mark" aria-hidden="true">
    <svg viewBox="0 0 32 32" fill="none">
      <circle cx="16" cy="16" r="13" stroke="currentColor" stroke-width="2"/>
      <circle cx="16" cy="16" r="5" stroke="currentColor" stroke-width="1.6"/>
      <path d="M16 3v5M16 24v5M3 16h5M24 16h5M7.2 7.2l3.5 3.5M21.3 21.3l3.5 3.5M7.2 24.8l3.5-3.5M21.3 10.7l3.5-3.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
    </svg>
  </span>`;
}

export function layout({ title, subtitle, actions = '', body, showBack = false }) {
  return `
    <div class="shell">
      <header class="topbar">
        <a class="brand" href="/">${apertureMark()}<span>Aperture</span></a>
        ${showBack ? '<a class="nav-link" href="/">All solutions</a>' : ''}
      </header>
      <main class="content">
        <section class="welcome">
          <div>
            <p class="eyebrow">Reusable pipeline</p>
            <h1>${title}</h1>
            ${subtitle ? `<p>${subtitle}</p>` : ''}
          </div>
          ${actions ? `<div class="welcome-actions">${actions}</div>` : ''}
        </section>
        ${body}
      </main>
    </div>
    <div class="toast" id="toast" role="status"></div>`;
}

export function showToast(message) {
  const toast = document.querySelector('#toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('show'), 3500);
}

export function bindInternalLinks(root, navigate) {
  root.querySelectorAll('a[href^="/"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      navigate(link.getAttribute('href'));
    });
  });
}

export function pretty(value) {
  try {
    return JSON.stringify(typeof value === 'string' ? JSON.parse(value) : value, null, 2);
  } catch {
    return String(value ?? '');
  }
}

/** A small "look under the hood" toggle: closed until the person opens it. */
export function peek(label, body, { open = false } = {}) {
  return `<details class="peek"${open ? ' open' : ''}><summary>${escapeHtml(label)}</summary><div class="peek-body">${body}</div></details>`;
}

/**
 * Guided workflow: a row of numbered steps with only the current one open.
 * `steps` is [{ label, title, body }]. Any element with data-go="2" inside moves to step 2.
 * Put the HTML on the page, then call bindSteps().
 */
export function stepsHtml(steps) {
  return `
    <nav class="steps" aria-label="Steps"><ol>
      ${steps.map((step, i) => `<li><button type="button" data-go="${i + 1}"><span class="step-dot" aria-hidden="true"></span><span>${escapeHtml(step.label)}</span></button></li>`).join('')}
    </ol></nav>
    ${steps.map((step, i) => `<section class="card panel step-panel" data-step="${i + 1}" hidden>
      <p class="eyebrow">Step ${i + 1} of ${steps.length}</p>
      <h2 tabindex="-1">${escapeHtml(step.title)}</h2>
      ${step.body}
    </section>`).join('')}`;
}

/** `unlocked` is the last step that can be opened. Returns { go(step), unlock(step) }. */
export function bindSteps(root, { unlocked = 1 } = {}) {
  const panels = [...root.querySelectorAll('[data-step]')];
  const buttons = [...root.querySelectorAll('.steps [data-go]')];
  let current = 1;

  function draw() {
    panels.forEach((panel, i) => { panel.hidden = i + 1 !== current; });
    buttons.forEach((button, i) => {
      const step = i + 1;
      const done = step < current;
      button.disabled = step > unlocked;
      button.classList.toggle('done', done);
      button.querySelector('.step-dot').textContent = done ? '\u2713' : step;
      if (step === current) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
  }

  function go(step) {
    if (step > unlocked) return;
    current = step;
    draw();
    panels[step - 1].querySelector('h2').focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  root.querySelector('.steps').parentElement.addEventListener('click', (event) => {
    const target = event.target.closest('[data-go]');
    if (target) go(Number(target.dataset.go));
  });
  draw();
  return { go, unlock(step) { unlocked = step; draw(); } };
}

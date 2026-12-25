import './styles.css';
import { solutions } from './catalog.js';
import * as api from './api.js';
import { bindInternalLinks, escapeHtml, icon, layout, peek, showToast } from './ui.js';

function navigate(path) {
  if (location.pathname !== path) history.pushState({}, '', path);
  window.scrollTo(0, 0);
  route();
}

function toolCard(solution) {
  return `
    <a class="card solution-card" href="/s/${escapeHtml(solution.id)}">
      ${icon(solution.icon)}
      <h2>${escapeHtml(solution.title)}</h2>
      <p>${escapeHtml(solution.description)}</p>
      <span class="card-cta">${escapeHtml(solution.action || 'Open')} <span aria-hidden="true">→</span></span>
    </a>`;
}

function renderHub(app) {
  const main = solutions.filter((solution) => !solution.more);
  const more = solutions.filter((solution) => solution.more);
  app.innerHTML = layout({
    title: 'What would you like to do?',
    subtitle: "Pick one and I'll take you through it, one step at a time.",
    body: `<section class="card-grid hub-grid">${main.map(toolCard).join('')}</section>
      ${more.length ? peek('More tools', `<div class="card-grid hub-grid">${more.map(toolCard).join('')}</div>`) : ''}`,
  });
  bindInternalLinks(app, navigate);
}

function renderMissing(app) {
  app.innerHTML = layout({
    title: "Sorry, I can't find that page",
    subtitle: 'The link may be old, or have a typo in it.',
    body: '<a class="button primary" href="/">See all tools</a>',
  });
  bindInternalLinks(app, navigate);
}

/** The picture an iPhone uses when someone adds this page to their Home Screen. */
function setHomeIcon(href) {
  document.querySelector('link[rel="apple-touch-icon"]')?.remove();
  if (!href) return;
  const link = document.createElement('link');
  link.rel = 'apple-touch-icon';
  link.href = href;
  document.head.append(link);
}

function route() {
  const app = document.querySelector('#app');
  const path = location.pathname.replace(/\/$/, '') || '/';
  if (path === '/') {
    document.title = 'Aperture';
    setHomeIcon();
    renderHub(app);
    return;
  }
  const match = path.match(/^\/s\/([^/]+)$/);
  const solution = match && solutions.find((item) => item.id === match[1]);
  document.title = `${solution ? solution.title : 'Page not found'} | Aperture`;
  setHomeIcon(solution?.homeIcon);
  if (!solution) {
    renderMissing(app);
    return;
  }
  solution.render(app, { api, toast: showToast, navigate, solution });
}

window.addEventListener('popstate', route);
route();

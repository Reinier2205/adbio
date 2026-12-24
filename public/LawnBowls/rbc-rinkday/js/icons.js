const line = (paths) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;

const drawings = {
  back: line('<path d="M15 5l-7 7 7 7"/>'),
  forward: line('<path d="M9 5l7 7-7 7"/>'),
  search: line('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>'),
  clear: line('<path d="M6 6l12 12M18 6L6 18"/>'),
  download: line('<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>'),
  place: line('<path d="M12 21c4.5-4.6 7-8.2 7-11.2A7 7 0 0 0 5 9.8C5 12.8 7.5 16.4 12 21z"/><circle cx="12" cy="9.8" r="2.4"/>'),
  cup: line('<path d="M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0zM7.5 5.5H4.5c0 3 1 4.7 3.3 5M16.5 5.5h3c0 3-1 4.7-3.3 5M12 14v5M8.5 20h7"/>'),
  scales: line('<path d="M12 4v16M8 20h8M5 7h14M5 7l-2.5 6.5h5zM19 7l-2.5 6.5h5z"/>'),
  tick: '<svg class="icon tick" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M4 12.5l5.5 5.5L20 6.5"/></svg>',
  // A bowl resting beside the jack.
  mark: `<svg class="mark" viewBox="4 12 59 44" aria-hidden="true">
    <circle cx="26" cy="34" r="22" fill="#0b5450"/>
    <circle cx="26" cy="34" r="11.5" fill="none" stroke="#fff" stroke-width="2.5"/>
    <circle cx="26" cy="34" r="3.5" fill="#fff"/>
    <circle cx="55.5" cy="48.5" r="6.5" fill="#fff" stroke="#0b5450" stroke-width="2.5"/>
  </svg>`,
  bowl: `<svg viewBox="4 12 44 44" aria-hidden="true">
    <circle cx="26" cy="34" r="22" fill="#0b5450"/>
    <circle cx="26" cy="34" r="11.5" fill="none" stroke="#fff" stroke-width="2.5"/>
    <circle cx="26" cy="29" r="3.5" fill="#fff"/>
  </svg>`,
  google: `<svg viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
  </svg>`,
};

export function icon(name) {
  const template = document.createElement('template');
  template.innerHTML = drawings[name];
  return template.content.firstElementChild;
}

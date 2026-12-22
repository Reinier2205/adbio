const KEY = 'rbc-text-size';

export const textSize = () => localStorage.getItem(KEY) ?? 'standard';

export function setTextSize(size) {
  localStorage.setItem(KEY, size);
  apply();
}

function apply() {
  document.documentElement.dataset.text = textSize();
}

apply();

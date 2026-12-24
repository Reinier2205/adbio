// How far the bar reaches from one side to the other, with a line at half, where games are even. The words beside it say the same.
export function evenMeter(share) {
  const template = document.createElement('template');
  template.innerHTML = `<svg class="meter" viewBox="0 0 340 50" aria-hidden="true">
    <rect class="meter-track" x="0" y="6" width="340" height="14" rx="4"/>
    <rect class="meter-fill" x="0" y="6" width="${340 * share}" height="14" rx="4"/>
    <line class="meter-half" x1="170" x2="170" y1="0" y2="26"/>
    <text class="meter-label" x="170" y="45">Even</text>
  </svg>`;
  return template.content.firstElementChild;
}

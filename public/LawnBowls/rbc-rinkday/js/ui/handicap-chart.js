import { plural } from '../words.js';

const WIDTH = 340;
const HEIGHT = 150;
const EDGE = { left: 30, right: 14, top: 14, bottom: 14 };

// A handicap after each change, oldest first. The list under the chart holds every value in words,
// so the chart itself only carries the shape. All text in it comes from numbers.
export function handicapChart(values) {
  const low = Math.max(1, Math.floor(Math.min(...values)) - 1);
  const high = Math.min(10, Math.ceil(Math.max(...values)) + 1);
  const x = (i) => EDGE.left + (i / (values.length - 1)) * (WIDTH - EDGE.left - EDGE.right);
  const y = (value) => EDGE.top + ((high - value) / (high - low)) * (HEIGHT - EDGE.top - EDGE.bottom);
  const lines = [low, (low + high) / 2, high].filter(Number.isInteger);
  const points = values.map((value, i) => `${x(i).toFixed(1)},${y(value).toFixed(1)}`);
  const last = values.length - 1;

  const template = document.createElement('template');
  template.innerHTML = `<svg class="chart" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img"
    aria-label="Handicap from ${values[0]} to ${values[last]} over ${plural(last, 'change')}">
    ${lines.map((value) => `<line class="chart-grid" x1="${EDGE.left}" x2="${WIDTH - EDGE.right}" y1="${y(value)}" y2="${y(value)}"/>
      <text class="chart-label" x="${EDGE.left - 8}" y="${y(value)}" dy="0.35em">${value}</text>`).join('')}
    <polyline class="chart-line" pathLength="1" points="${points.join(' ')}"/>
    <circle class="chart-point" cx="${x(last)}" cy="${y(values[last])}" r="6"/>
  </svg>`;
  return template.content.firstElementChild;
}

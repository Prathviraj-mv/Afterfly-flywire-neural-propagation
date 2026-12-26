import { CUES, STEPS } from './model.mjs';
const paths = {
  stars: 'M10 3Q10 12 2 13Q10 14 10 22Q11 14 19 13Q11 12 10 3ZM19 2v6M16 5h6',
  next: 'M19 5v14M5 5v14l11-7z',
  panel: 'M3 4h18v16H3zM14 4v16',
  upload: 'M12 15V3M6 9l6-6 6 6M4 15v5h16v-5',
  iris: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M12 10Q6 10 8 4M14 12q0-6 6-4M12 14q6 0 4 6M10 12q0 6-6 4',
  pulse: 'M2 12h5l3-9 4 18 3-9h5',
  bars: 'M4 20v-6m6 6V4m6 16V9m5 11v-8',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  reset: 'M4 10a8.5 8.5 0 1 1 1.2 7M4 4v6h6',
  expand: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  shrink: 'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5',
  minus: 'M5 12h14',
  plus: 'M12 5v14M5 12h14',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  orbit: 'M7 9C-7 14 12 24 21 14q3-5-4-5M9 17l-4 2 1-4M12 4v16',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.4',
  shuffle: 'M3 6h2c6 0 7 12 13 12h3l-3 3m0-6 3 3M3 18h2q3 0 5-4M14 9q2-3 4-3h3l-3-3m0 6 3-3',
  dice: 'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3M8 8v.75m8 7v.75M12 12v.75m-4 3v.75M16 8v.75',
  play: 'M6 4v16l13-8z',
  pause: 'M7 5h3v14H7zM14 5h3v14h-3z',
  back: 'M5 5v14m14-14L8 12l11 7z',
  moon: 'M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z',
  sun: 'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2m0-16-2 2M6 18l-2 2',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  camera:
    'M4 7h3l2-3h6l2 3h3q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2M16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0',
  file: 'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h6',
  link: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 6a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  x: 'M6 6l12 12M18 6 6 18',
  DM1: 'M12 8C6 4 1 10 5 18c3 6 5 2 7 2s5 4 8-4C23 8 17 5 12 8ZM12 8q0-6 5-6-1 5-5 5m-1 0L8 3M7 14q0-2 2-3',
  DA2: 'M3 13C1 8 7 3 12 3s11 5 9 10Q12 16 3 13Zm7 2-1 5q3 2 6 0l-1-5M7 10l1-1m4-2v1m4 2 .5 1',
  DA1: 'M10 10C-1 5 1 20 10 14m4-4c11-5 9 10 0 4M12 5a2.4 2.4 0 1 0 .01 0M12 10c-4 0-2 11 0 11s4-11 0-11M11 5 9 2m4 3 2-3',
};
export function setSeek(input, value) {
  input.value = value;
  input.style.setProperty('--pct', (100 * value) / input.max + '%');
}
export const icon = (k) =>
  '<svg class="glyph" aria-hidden="true" fill="' +
  (['play', 'pause'].includes(k) ? 'currentColor' : 'none') +
  '" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="' +
  paths[k] +
  '"/></svg>';
export const cueLegend = () =>
  CUES.map(
    (c) => '<span><i style="color:' + c.color + '">' + c.symbol + '</i>' + c.name + '</span>'
  ).join('');
export function renderSequence(el, order) {
  el.innerHTML = Array.from(order, (i, k) => {
    const c = CUES[i];
    const button = (direction, disabled) =>
      '<button type="button" data-index="' +
      k +
      '" data-move="' +
      direction +
      '" aria-label="Move ' +
      c.name +
      ' ' +
      direction +
      '" ' +
      (disabled ? 'disabled' : '') +
      '>' +
      icon(direction) +
      '</button>';
    return (
      '<div class="cue" style="--tint:' +
      c.color +
      '"><span class="idx">0' +
      (k + 1) +
      '</span>' +
      '<i aria-hidden="true">' +
      c.symbol +
      '</i>' +
      '<b>' +
      c.name +
      '</b><small>' +
      c.type +
      '</small><div class="order">' +
      button('up', !k) +
      button('down', k === 2) +
      '</div></div>'
    );
  }).join('');
}
export function paintTrace(canvas, report, compare = false) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const d = Math.min(2, devicePixelRatio || 1);
  canvas.width = w * d;
  canvas.height = h * d;
  const c = canvas.getContext('2d');
  c.scale(d, d);
  const left = compare ? 0 : w * 0.2,
    dx = (w - left) / STEPS;
  const gap = Math.min(3, dx * 0.22);
  for (let a = 0; a < 2; a++) {
    const arm = a ? report.control : report.learned;
    const bottom = ((a + 1) * h) / 2 - 3,
      max = h / 2 - 9;
    if (!compare)
      Array.from(report.options.order, (k, j) => {
        c.fillStyle = CUES[k].color;
        c.globalAlpha = 0.7;
        c.fillRect((j * left) / 3, bottom - max, left / 3 - gap, max);
      });
    c.globalAlpha = 1;
    for (let i = 0; i < STEPS; i++) {
      const x = left + i * dx;
      const height = max * Math.max(...arm.scores[i]);
      c.fillStyle = '#32332f';
      c.fillRect(x, bottom - max, 1, max);
      c.fillStyle = CUES[arm.labels[i]]?.color || '#787971';
      c.fillRect(x, bottom - Math.max(2, height), dx - gap, Math.max(2, height));
    }
    for (const t of arm.events) {
      c.fillStyle = '#eae5fc';
      c.fillRect(left + t * dx, bottom - max - 4, dx * 3 - gap, 2);
    }
  }
}

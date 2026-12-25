// An abstract score: angle maps to rest step, thread height to cosine similarity.
// The small outer nodes encode discrete matches, white arcs are full replays.
import { CUES, STEPS, random } from './model.mjs';

const TAU = Math.PI * 2,
  step = TAU / STEPS,
  start = -Math.PI / 2;
const xy = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
const polar = (t, r) => xy(start + step * t, r);

export function drawPrint(canvas, report, arm, resolution = 1100) {
  canvas.width = canvas.height = resolution;
  const c = canvas.getContext('2d'),
    { scores, labels, events } = report[arm];
  const rng = random(report.options.seed);
  const scale = resolution / 1000;
  c.setTransform(scale, 0, 0, scale, resolution / 2, resolution / 2);
  c.fillStyle = '#080811';
  c.fillRect(-500, -500, 1000, 1000);
  function mist(x, y, r, color, opacity) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color + '00');
    c.fillStyle = g;
    c.globalAlpha = opacity;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function ring(r, color, width = 0.8, from = 0, to = TAU) {
    c.beginPath();
    c.arc(0, 0, r, from, to);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function dot(a, radius, size, color) {
    const [x, y] = xy(a, radius);
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, size, 0, TAU);
    c.fill();
  }
  function line(x, y, X, Y, color, width = 1) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.stroke();
  }
  mist(0, 0, 493, '#25164a', 0.42);
  for (let i = 0; i < 4800; i++) {
    const x = rng() * 1000 - 500,
      y = rng() * 1000 - 500;
    c.globalAlpha = rng() ** 3 * 0.65;
    c.fillStyle = '#c4c7ef';
    c.fillRect(x, y, 0.6 + rng(), 0.6 + rng());
  }
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < STEPS; i++) {
    const label = labels[i],
      s = Math.max(...scores[i]);
    const [x, y] = polar(i + 0.5, 287);
    if (label >= 0) mist(x, y, 120, CUES[label].color, s * 0.11);
  }
  c.globalAlpha = 1;
  for (const r of [86, 117, 174, 244, 310, 377, 409]) ring(r, '#9a89f21a');
  const array = (i, k) => scores[(i + STEPS) % STEPS][k];
  // Local cosine interpolation keeps maxima centered within their sectors.
  function sample(t, k) {
    const f = Math.floor(t),
      x = 0.5 - 0.5 * Math.cos(Math.PI * (t - f));
    return (1 - x) * array(f, k) + x * array(f + 1, k);
  }
  const knots = STEPS * 14;
  const waves = Array.from({ length: 3 }, (_, k) =>
    Array.from({ length: knots }, (_, i) => {
      const t = i / 14 - 0.5;
      return 0.62 * sample(t, k) + 0.19 * (sample(t - 0.58, k) + sample(t + 0.58, k));
    })
  );
  for (let k = 0; k < 3; k++) {
    const color = CUES[k].color,
      phi = rng() * TAU;
    // Fine orbit lines share one underlying signal but vary in phase and extent.
    c.strokeStyle = color;
    for (let j = 0; j < 96; j++) {
      const q = j / 95;
      c.globalAlpha = (j % 17 === 0 ? 0.26 : 0.048) + rng() * 0.024;
      c.lineWidth = j % 17 === 0 ? 0.92 : 0.55;
      c.beginPath();
      for (let i = 0; i < knots; i++) {
        const a = (i * TAU) / knots,
          s = waves[k][i];
        const r =
          113 +
          126 * q +
          31 * k +
          Math.sin(5 * a + phi + q * 5) * 25 +
          Math.cos(a * 3 - phi - q * 7) * 16 +
          s * (110 + 39 * Math.sin(q * TAU + phi + a * 4)) +
          7 * Math.cos(12 * a + q * 9);
        const [x, y] = xy(start + a, r);
        if (i) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
      c.closePath();
      c.stroke();
    }
    for (let i = 0; i < 9200; i++) {
      const a = rng() * TAU,
        q = rng(),
        s = waves[k][Math.floor((a / TAU) * knots)];
      const rim = 202 + 33 * k + Math.sin(a * 5 + phi) * 18 + Math.sin(a * 2 + phi) * 20 + s * 128;
      const radius = rim + (rng() + rng() + rng() - 1.5) * (q < 0.8 ? 34 : 116);
      c.globalAlpha = (0.05 + rng() ** 3 * 0.76) * (0.55 + s);
      dot(a + start, radius, 0.26 + rng() * 0.99, color);
    }
  }
  for (let i = 0; i < STEPS; i++) {
    const label = labels[i],
      color = CUES[label]?.color || '#9690db';
    const amp = Math.max(...scores[i]);
    for (let j = 0; j < 58; j++) {
      const f = rng(),
        a = start + step * (i + f);
      const len = 219 + amp * 140 + rng() * 51;
      const dir = Math.sin(i * 0.43 + f * 2) * 0.09;
      c.globalAlpha = (0.018 + amp * 0.115) * rng();
      c.beginPath();
      c.moveTo(...xy(a - 0.37, 82 + rng() * 18));
      c.bezierCurveTo(...xy(a - 0.26 + dir, 135), ...xy(a + 0.13, 196), ...xy(a, len));
      c.lineWidth = 0.8;
      c.strokeStyle = color;
      c.stroke();
      c.globalAlpha = 0.15 + amp * 0.63;
      dot(a, len, rng() * 1.3, color);
    }
    const a = start + step * (i + 0.5);
    c.globalAlpha = 0.67;
    line(...xy(a, 386), ...xy(a, 387 + amp * 20), color, 1.7);
    c.globalAlpha = 1;
    dot(a, 416, label < 0 ? 1.75 : 4.3, color);
    if (label >= 0) mist(...xy(a, 416), 16, color, 0.55);
  }
  c.globalAlpha = 1;
  for (const i of events)
    ring(429, '#eeeaff', 2, start + i * step + 0.008, start + (i + 3) * step - 0.008);
  for (let j = 0; j < STEPS * 5; j++) {
    const a = start + (j * step) / 5;
    line(...xy(a, 441), ...xy(a, j % 5 ? 444 : 451), '#b2abc484');
  }
  c.globalCompositeOperation = 'source-over';
  mist(0, 0, 135, '#070710', 0.92);
  c.globalAlpha = 1;
  ring(79, '#a8a3ce36');
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#bcb6d6';
  c.font = '15px IBM, monospace';
  for (let i = 0; i < STEPS; i += 6)
    c.fillText(String(i + 1).padStart(2, '0'), ...polar(i + 0.5, 470));
  c.fillStyle = '#ebe6ff';
  c.font = '500 36px Space, sans-serif';
  c.fillText(String(events.length).padStart(2, '0'), 0, -9);
  c.font = '12px IBM, monospace';
  c.fillStyle = '#bcb6d6';
  c.fillText('REPLAY' + (events.length === 1 ? '' : 'S'), 0, 21);
  c.textAlign = 'left';
  c.font = '600 26px Space, sans-serif';
  c.fillStyle = '#e6dafa';
  c.fillText('Afterfly', -458, -450);
  c.font = '15px IBM, monospace';
  c.fillStyle = '#bbb5d4';
  c.fillText('#' + report.options.seed, -458, -420);
  c.fillText('FAFB v783', -458, 447);
  c.fillText('CC BY-NC 4.0', -458, 469);
  c.textAlign = 'right';
  c.fillText(arm === 'control' ? report.options.control.toUpperCase() : 'LEARNED', 458, -450);
  c.fillText(report.options.gain + '% FEEDBACK', 458, -427);
  c.fillText('FLYWIRE', 458, 469);
  Array.from(report.options.order, (v, i) => {
    const k = +v;
    c.fillStyle = CUES[k].color;
    c.fillText(CUES[k].type, 458, 387 + i * 22);
  });
}

export function stepAt(x, y) {
  const phase = ((Math.atan2(y, x) - start + TAU) % TAU) / step;
  return Math.min(STEPS - 1, Math.floor(phase));
}

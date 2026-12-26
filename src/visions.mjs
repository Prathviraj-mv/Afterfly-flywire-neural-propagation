import { random } from './model.mjs';

// Original point sculptures in camera space. Positive y points down, positive z
// points towards the viewer. Each point stores xyz followed by linear RGB energy.
const tau = Math.PI * 2;
const { sin, cos, sqrt, abs, pow } = Math;
const amber = [255, 160, 51],
  ivory = [255, 229, 157],
  mint = [77, 244, 201];

function line(a, b, t, width, rng) {
  return a.map((v, i) => v + (b[i] - v) * t + width * (rng() - 0.5));
}

function orchard(r, t, a, rng) {
  if (r < 0.04) {
    return [[0.08 * t * t + 0.028 * cos(a), -0.39 - 0.48 * t, 0.028 * sin(a)], ivory, 0.46];
  }
  if (r < 0.17) {
    const u = r < 0.14 ? 2 * rng() - 1 : Math.sign(sin(a));
    const w = sin(Math.PI * t) * u;
    return [
      [
        0.05 + 0.52 * t + 0.06 * w,
        -0.68 - 0.25 * t - 0.08 * sin(4 * t) + 0.13 * w,
        0.14 * t + 0.11 * w * w,
      ],
      [197, 222, 101],
      abs(u) === 1 || abs(u) < 0.04 ? 1 : 0.45,
    ];
  }
  const v = t * Math.PI,
    k = sin(v);
  const radius = 0.76 * k * (1 + 0.15 * cos(v) + 0.034 * cos(5 * a));
  const y =
    0.11 -
    0.71 * cos(v) +
    0.24 * Math.exp(-24 * v * v) -
    0.09 * Math.exp(-22 * (Math.PI - v) ** 2) -
    0.022 * cos(5 * a);
  const shine =
    Math.exp(-13 * ((radius * cos(a) + 0.36) ** 2 + (y + 0.25) ** 2)) * Math.max(0, sin(a));
  return [
    [radius * cos(a), y, radius * sin(a)],
    [255, 66 + 122 * shine, 31 + 69 * shine],
    0.52 + 0.45 * pow(cos(a), 8) + 1.8 * shine + (sin(a * 43 + 3 * v) > 0.91 ? 0.42 : 0),
  ];
}

function mycelium(r, t, a, rng) {
  // A tilted cap with radially pleated gills, on a curved, tapering stipe.
  const [x, y, z, s, tilt] =
    r < 0.52
      ? [-0.15, 0.79, 0, 1, -0.14]
      : r < 0.8
        ? [0.62, 0.8, 0.22, 0.65, 0.26]
        : [-0.83, 0.78, 0.14, 0.46, -0.28];
  const part = rng();
  let u, v, w, color, power;
  if (part < 0.26) {
    const radius = 0.067 + 0.06 * (1 - t) ** 3 + 0.009 * cos(12 * a);
    u = radius * cos(a) + 0.085 * sin(Math.PI * t);
    v = -1.17 * t;
    w = radius * sin(a);
    color = [131, 197, 244];
    power = 0.36;
  } else {
    const gill = part < 0.56;
    if (gill) a = (Math.round((a * 68) / tau) * tau) / 68;
    const d = part > 0.95 ? 1 : sqrt(t);
    const radius = d * (0.67 + 0.016 * sin(7 * a) + 0.01 * cos(13 * a));
    u = radius * cos(a);
    w = radius * sin(a);
    v =
      -1.12 -
      (gill ? 0.035 * (1 - d) : 0.49 * pow(1 - d * d, 0.75)) +
      0.04 * d * sin(a * 4) -
      w * 0.33;
    color = gill ? [70, 149, 255] : mint;
    power = part > 0.95 ? 1.2 : gill ? 0.54 : 0.46 + 0.5 * d;
  }
  return [
    [x + s * (u * cos(tilt) - v * sin(tilt)), y + s * (u * sin(tilt) + v * cos(tilt)), z + s * w],
    color,
    power * s,
  ];
}

function imago(r, t, a, rng) {
  const side = rng() < 0.5 ? 1 : -1;
  if (r < 0.37) {
    // Two translucent wings with a leading edge, longitudinal veins and cross veins.
    let across = rng() * 2 - 1;
    if (r < 0.105) across = Math.sign(across);
    else if (r < 0.19)
      across = [-0.69, -0.36, 0.14, 0.56][Math.floor(rng() * 4)] + 0.12 * sin(4 * t);
    else if (r < 0.202) t = across < 0 ? 0.55 : 0.72;
    const q = across * 0.29 * pow(sin(t * Math.PI), 0.69) * (0.68 + 0.6 * t);
    return [
      [side * (0.14 + 1.22 * t - 0.53 * q), -0.3 + 0.69 * t + q, 0.15 + 0.16 * t + 0.11 * q],
      r < 0.202 ? ivory : [137, 198, 255],
      r < 0.202 ? 0.53 : 0.44,
    ];
  }
  if (r < 0.5) {
    const legs = [
      [
        [0.12, -0.36, 0],
        [0.45, -0.58, -0.2],
        [0.55, -0.86, -0.26],
        [0.63, -0.96, -0.33],
      ],
      [
        [0.15, -0.2, 0],
        [0.57, -0.17, -0.3],
        [0.92, -0.34, -0.36],
        [1.08, -0.4, -0.4],
      ],
      [
        [0.18, -0.07, 0],
        [0.5, 0.22, -0.21],
        [0.6, 0.66, -0.36],
        [0.75, 0.88, -0.39],
      ],
    ];
    const leg = legs[Math.floor(rng() * 3)],
      j = Math.floor(t * 3);
    const p = line(leg[j], leg[j + 1], t * 3 - j, 0.032 - j * 0.009, rng);
    p[0] *= side;
    return [p, amber, 0.51];
  }
  if (r < 0.515) {
    return [[side * (0.04 + 0.12 * t), -0.7 - 0.19 * t, 0.08 + 0.06 * t], ivory, 1];
  }
  const [x, y, z, width, height, color] =
    r < 0.62
      ? [0.169 * side, -0.58, 0.055, 0.112, 0.163, [255, 33, 9]]
      : r < 0.68
        ? [0, -0.59, 0, 0.224, 0.17, ivory]
        : r < 0.81
          ? [0, -0.21, 0, 0.247, 0.273, amber]
          : [0, 0.405, -0.035, 0.233, 0.47, amber];
  const v = 2 * t - 1,
    radius = width * sqrt(1 - v * v) * (r >= 0.81 ? 1 - 0.33 * v : 1);
  const band = r >= 0.81 && sin(31 * t + 1.2 * sin(a)) < -0.46;
  return [
    [x + radius * cos(a), y + height * v, z + radius * sin(a)],
    color,
    band ? 0.024 : r < 0.68 ? 0.28 : 0.49,
  ];
}

export function sculpture(label, count, seed) {
  const rng = random(seed);
  const shape = [orchard, mycelium, imago][label];
  const out = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const [p, color, power] = shape(rng(), rng(), rng() * tau, rng);
    const grain = (0.29 + rng() ** 4 * 1.88) * power;
    const fuzz = i % 11 ? 0.009 : 0.19;
    for (let k = 0; k < 3; k++) {
      out[i * 6 + k] = p[k] + (rng() - 0.5) * fuzz;
      out[i * 6 + 3 + k] = grain * color[k];
    }
  }
  return out;
}

export function dreamRenderer(canvas, graph) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const layer = document.createElement('canvas'),
    lc = layer.getContext('2d');
  const bloom = document.createElement('canvas'),
    bc = bloom.getContext('2d');
  const count = 42000,
    rng = random(84);
  const forms = [0, 1, 2].map((i) => sculpture(i, count, 301 + i));
  const brain = new Float32Array(count * 6);
  const dust = new Float32Array(count * 3);
  const at = (i, k) => (graph.xyz[3 * i + k] * 0.02 - [497, 246, 154][k]) / 265;
  for (let i = 0; i < count; i++) {
    const cell = Math.floor((i * graph.n) / count);
    const energy = 0.18 + 1.25 * rng() ** 5;
    for (let k = 0; k < 3; k++) {
      brain[i * 6 + k] = at(cell, k);
      brain[i * 6 + k + 3] = [131, 164, 225][k] * energy;
      dust[i * 3 + k] = (rng() - 0.5) * 2;
    }
  }
  let image,
    pixels,
    w,
    h,
    scale,
    yaw = 0,
    pitch = 0,
    hand;
  function resize() {
    const d = Math.min(2, devicePixelRatio, 1600 / canvas.clientWidth, 1150 / canvas.clientHeight);
    w = canvas.width = layer.width = Math.max(1, Math.round(canvas.clientWidth * d));
    h = canvas.height = layer.height = Math.max(1, Math.round(canvas.clientHeight * d));
    bloom.width = Math.max(1, w >> 2);
    bloom.height = Math.max(1, h >> 2);
    scale = Math.min(w / 3.25, h / 2.65);
    image = lc.createImageData(w, h);
    pixels = image.data;
    new Uint32Array(pixels.buffer).fill(0xff000000);
  }
  function add(p, r, g, b, k) {
    pixels[p] += r * k;
    pixels[p + 1] += g * k;
    pixels[p + 2] += b * k;
  }
  function light(x, y, r, g, b, k) {
    if (x < 0 || y < 0 || x >= w - 1 || y >= h - 1) return;
    const u = x - (x | 0),
      v = y - (y | 0),
      p = ((x | 0) + (y | 0) * w) * 4;
    add(p, r, g, b, k * (1 - u) * (1 - v));
    add(p + 4, r, g, b, k * u * (1 - v));
    add(p + w * 4, r, g, b, k * (1 - u) * v);
    add(p + w * 4 + 4, r, g, b, k * u * v);
  }
  function draw({ frame, previous, label, blend, seconds, score }) {
    const from = forms[previous] || brain,
      to = forms[label] || brain;
    const a = blend,
      b = 1 - a,
      fog = from === to ? 0 : a * b;
    const angle = yaw + 0.32 * sin(seconds * 0.31);
    const tilt = pitch + 0.13 * cos(seconds * 0.42);
    const cy = cos(angle),
      sy = sin(angle),
      cx = cos(tilt),
      sx = sin(tilt);
    const size = scale * (1 + 0.034 * sin(seconds * 1.1));
    const intensity = Math.min(2.8, Math.max(0.24, (scale * scale) / 53000));
    const presence = (from === brain ? 0 : b) + (to === brain ? 0 : a);
    const wing = (from === forms[2] ? b : 0) + (to === forms[2] ? a : 0);
    const flap = 0.27 * sin(seconds * 7.2) + 0.1;
    const lift = wing * sin(flap),
      fold = wing * (cos(flap) - 1);
    const breathe = sin(seconds * 0.49) * 0.045;
    function project(x, y, z, r, g, blue, k) {
      const depth = cy * z - sy * x;
      const v = cx * y - sx * depth;
      const d = 1 / (1.14 - (cx * depth + sx * y) * 0.19);
      const px = w / 2 + (cy * x + sy * z) * size * d,
        py = h * 0.48 + v * size * d;
      light(px, py, r, g, blue, k * d * d);
    }
    // Keep the anatomical cloud in the distance as the foreground comes into focus.
    new Uint32Array(pixels.buffer).fill(0xff000000);
    for (let i = 0; i < count; i++) {
      const j = i * 6,
        k = i * 3;
      const mist = (i % 13 === 0 ? 0.32 + breathe : 0.013) + fog * 1.35;
      const span = wing && forms[2][j + 2] > 0.12 ? Math.max(0, abs(forms[2][j]) - 0.16) : 0;
      const x = b * from[j] + a * to[j] + dust[k] * mist + Math.sign(forms[2][j]) * span * fold;
      const y = b * from[j + 1] + a * to[j + 1] + dust[k + 1] * mist;
      const z = b * from[j + 2] + a * to[j + 2] + dust[k + 2] * mist + span * lift;
      project(
        x,
        y,
        z,
        b * from[j + 3] + a * to[j + 3],
        b * from[j + 4] + a * to[j + 4],
        b * from[j + 5] + a * to[j + 5],
        intensity * (1 + score * 0.48) * (1 - fog * 1.6)
      );
      if (presence && i % 3 === 0)
        project(
          brain[j] * 1.34,
          brain[j + 1] * 1.34,
          brain[j + 2] - 0.48,
          98,
          146,
          226,
          presence * 0.32 * intensity
        );
      if (i < 1800) {
        const px = (dust[k] * 0.5 + 0.5 + seconds * 0.0015 * dust[k + 1]) % 1;
        const py = (dust[k + 1] * 0.5 + 0.5 - seconds * 0.004 * (1.1 + dust[k + 2])) % 1;
        light(
          (px < 0 ? px + 1 : px) * w,
          (py < 0 ? py + 1 : py) * h,
          174,
          196,
          239,
          (0.1 + 0.6 * dust[k + 2] ** 4) * intensity
        );
      }
    }
    // Locations of the strongest displayed connections, separate from the sculptures.
    const strength = (1 - presence * 0.91) * intensity;
    for (const [start, end, power, hop] of frame.paths) {
      const t = (seconds * 0.53 + hop * 0.31 + start * 0.23) % 1;
      const x = at(start, 0),
        y = at(start, 1),
        z = at(start, 2);
      const dx = at(end, 0) - x,
        dy = at(end, 1) - y,
        dz = at(end, 2) - z;
      for (let j = 0; j < 24; j++) {
        const f = j / 24;
        project(
          x + dx * f,
          y + dy * f,
          z + dz * f,
          130,
          213,
          255,
          strength * (0.085 + Math.max(0, 1 - abs(f - t) * 8) * sqrt(power) * 8)
        );
      }
    }
    lc.putImageData(image, 0, 0);
    bc.drawImage(layer, 0, 0, bloom.width, bloom.height);
    ctx.fillStyle = '#04060d';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(layer, 0, 0);
    ctx.globalAlpha = 0.75;
    ctx.drawImage(layer, 0.65, 0.6);
    // Blur on a small surface to keep large screens responsive.
    bc.save();
    bc.globalCompositeOperation = 'lighter';
    bc.filter = 'blur(2px)';
    bc.drawImage(bloom, 0, 0);
    bc.restore();
    ctx.globalAlpha = 0.76;
    ctx.drawImage(bloom, 0, 0, w, h);
    bc.filter = 'blur(9px)';
    bc.drawImage(bloom, 0, 0);
    bc.filter = 'none';
    ctx.globalAlpha = 0.58;
    ctx.drawImage(bloom, 0, 0, w, h);
    ctx.restore();
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    hand = { x: e.clientX, y: e.clientY, yaw, pitch, id: e.pointerId };
  };
  canvas.onpointermove = (e) => {
    if (hand?.id !== e.pointerId) return;
    yaw = hand.yaw + (e.clientX - hand.x) * 0.006;
    pitch = Math.max(-1.2, Math.min(1.2, hand.pitch + (hand.y - e.clientY) * 0.006));
    canvas.dispatchEvent(new Event('rotate'));
  };
  canvas.onlostpointercapture = () => {
    hand = null;
  };
  canvas.ondblclick = () => {
    yaw = pitch = 0;
    canvas.dispatchEvent(new Event('rotate'));
  };
  return { draw, resize };
}

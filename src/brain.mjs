import { MASK, TYPES, random } from './model.mjs';

const TAU = 2 * Math.PI;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
function buffer(w, h, d) {
  const el = document.createElement('canvas');
  el.width = Math.round(w * d);
  el.height = Math.round(h * d);
  const c = el.getContext('2d');
  c.scale(d, d);
  return c;
}

function arc(x, y, a, b, offset) {
  const dx = x[b] - x[a],
    dy = y[b] - y[a];
  return [x[a], y[a], x[a] + dx * 0.5 - dy * offset, y[a] + dy * 0.5 + dx * offset, x[b], y[b]];
}
function path(ctx, [x, y, p, q, u, v]) {
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(p, q, u, v);
}
function glow(c, x, y, r, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color + '70');
  g.addColorStop(0.28, color + '25');
  g.addColorStop(1, color + '00');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}

export class Brain {
  constructor(canvas, graph, pick) {
    this.el = canvas;
    this.g = graph;
    this.pick = pick;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.x = new Float32Array(graph.n);
    this.y = this.x.slice();
    this.depth = this.x.slice();
    this.camera = { yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0 };
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.wires = [];
    this.trails = [];
    const rand = random(777);
    for (let i = 0; i < graph.n; i++) {
      if (rand() > 0.16) continue;
      let strongest = 0,
        target = 0;
      for (let j = graph.start[i]; j < graph.start[i + 1]; j++) {
        const e = graph.edges[j];
        if (e >>> 18 > strongest) {
          strongest = e >>> 18;
          target = e & MASK;
        }
      }
      if (strongest >= 8) this.wires.push([i, target, (rand() - 0.5) * 0.82]);
    }
    this.setupEvents();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.el);
    this.resize();
  }

  resize() {
    const { width: w, height: h } = this.el.getBoundingClientRect();
    if (!w || !h) return;
    this.w = w;
    this.h = h;
    this.d = clamp(window.devicePixelRatio || 1, 1, 2);
    this.el.width = Math.round(w * this.d);
    this.el.height = Math.round(h * this.d);
    this.project();
  }

  project(fast = false) {
    if (!this.w) return;
    const { w, h, d, g, x, y, depth } = this,
      { yaw, pitch, zoom, panX, panY } = this.camera;
    const bg = buffer(w, h, d);
    const sy = Math.sin(yaw),
      cy = Math.cos(yaw),
      sx = Math.sin(pitch),
      cx = Math.cos(pitch);
    // On tall displays turn the projection a quarter turn to use the long axis.
    this.vertical = h > w * 1.4;
    const fit = this.vertical
      ? Math.min((h - 236) / 835, (w - 32) / 420)
      : Math.min((w - 30) / 883, (h - 95) / 420);
    const scale = Math.max(0.1, fit) * zoom;
    const measure = this.el.parentNode?.querySelector('.measure');
    if (measure) {
      const units = scale * 100 <= w * 0.24 ? 100 : scale * 50 <= w * 0.24 ? 50 : 20;
      measure.style.width = scale * units + 'px';
      measure.firstElementChild.textContent = units + ' μm';
    }
    const rgb = ['#646661', '#92938e', '#bfbbb0', '#f7f5e9'];
    const buckets = [[], [], [], []];
    bg.fillStyle = '#10110f';
    bg.fillRect(0, 0, w, h);
    bg.fillStyle = '#e5e4d716';
    for (let u = (w * 0.5) % 40; u < w; u += 40) {
      for (let v = (h * 0.5) % 40; v < h; v += 40) bg.fillRect(u, v, 1, 1);
    }
    // Axis ticks stay fixed while the 3-D cloud rotates.
    bg.fillStyle = '#c2c4b840';
    for (let i = -12; i <= 12; i++) {
      const len = i % 4 ? 4 : 9;
      bg.fillRect(0, h * 0.5 + i * 12, len, 1);
      bg.fillRect(w - len, h * 0.5 + i * 12, len, 1);
    }
    for (let i = 0; i < g.n; i++) {
      const a = g.xyz[i * 3] * 0.02 - 497,
        b = g.xyz[i * 3 + 1] * 0.02 - 246,
        c = g.xyz[i * 3 + 2] * 0.02 - 154;
      const z = cy * c - sy * a;
      depth[i] = sx * b + cx * z;
      const u = (cy * a + sy * c) * scale;
      const v = (cx * b - sx * z) * scale;
      x[i] = w * (0.5 + panX) + (this.vertical ? -v : u);
      y[i] = h * ((this.vertical ? 0.48 : 0.508) + panY) + (this.vertical ? u : v);
      if (fast && i % 6) continue;
      const idx = clamp(Math.floor((depth[i] + 150) / 75), 0, 3);
      if (x[i] > 0 && x[i] < w && y[i] > 0 && y[i] < h) buckets[idx].push(i);
    }
    const exposure = clamp(scale, 0.32, 1.25);
    bg.globalCompositeOperation = 'screen';
    // Layer fine anatomical threads under the point cloud.
    if (!fast) {
      bg.globalAlpha = 0.68 * exposure;
      bg.lineWidth = 0.52;
      bg.strokeStyle = '#a7a79b13';
      for (let i = 0; i < this.wires.length; i += 100) {
        bg.beginPath();
        for (let j = i; j < Math.min(i + 100, this.wires.length); j++) {
          const [a, b, k] = this.wires[j];
          path(bg, arc(x, y, a, b, k));
        }
        bg.stroke();
      }
    }
    const s = clamp(Math.sqrt(scale), 0.58, 1.85);
    for (let b = 0; b < 4; b++) {
      bg.fillStyle = rgb[b];
      bg.globalAlpha = fast ? 0.5 * exposure : (0.08 + 0.045 * b) * exposure;
      const r = s * (fast ? 1.55 : 0.69 + b * 0.12);
      for (const i of buckets[b]) {
        const size = i % 23 ? r : r * 1.85;
        bg.fillRect(x[i], y[i], size, size);
      }
    }
    bg.globalAlpha = 1;
    if (!fast) {
      const blur = buffer(w, h, 1);
      blur.filter = 'blur(6px)';
      blur.drawImage(bg.canvas, 0, 0, w, h);
      bg.globalAlpha = 0.12;
      bg.drawImage(blur.canvas, 0, 0, w, h);
      bg.globalAlpha = 1;
      for (let i = 1; i < g.n; i += 119) {
        const px = x[i],
          py = y[i];
        glow(bg, px, py, 3 * s, '#a5a599');
        bg.fillStyle = '#fbf8efd0';
        bg.fillRect(px, py, 1.15 * s, 1.15 * s);
      }
    }
    this.base = bg.canvas;
    this.paintSignal(fast);
  }

  set(frame, color, trails = []) {
    if (this.frame === frame && this.color === color && !trails.length && !this.trails.length)
      return;
    this.frame = frame;
    this.color = color;
    this.trails = trails;
    this.paintSignal();
  }

  paintSignal(fast = false) {
    if (!this.base) return;
    const { w, h, d, frame, color } = this;
    const c = buffer(w, h, d);
    c.drawImage(this.base, 0, 0, w, h);
    this.arcs = [];
    if (frame) {
      // Reproject older steps with the current camera. Only the live step emits moving particles.
      const layers = fast ? [] : this.trails;
      for (const [i, layer] of layers.entries()) {
        this.drawLayer(c, layer.frame, layer.color, 0.68 ** (layers.length - i), false);
      }
      this.drawLayer(c, frame, color, 1, fast);
    }
    this.still = c.canvas;
    this.draw(0);
  }

  drawLayer(c, frame, color, opacity, fast) {
    const { x, y, w, h } = this;
    c.globalCompositeOperation = opacity === 1 ? 'source-over' : 'screen';
    const { ids, values, paths } = frame;
    const size = clamp((this.vertical ? h - 236 : w) / 930, 0.6, 1.4);
    c.lineWidth = 0.85 * size;
    if (!fast)
      for (let j = 0; j < paths.length; j++) {
        const [a, b, power, hop] = paths[j];
        const curve = arc(x, y, a, b, ((a % 37) / 37 - 0.5) * 0.92);
        c.strokeStyle = color;
        c.globalAlpha = clamp(Math.sqrt(power) * 0.98, 0.08, 0.52) * size * opacity;
        c.beginPath();
        path(c, curve);
        c.stroke();
        if (opacity === 1 && j % 4 === 0) this.arcs.push([curve, hop]);
      }
    for (let j = 0; j < ids.length; j++) {
      const i = ids[j],
        k = Math.min(1, Math.sqrt(values[j] * 3));
      const r = (0.85 + 1.25 * k) * size;
      if (j % 2 === 0 && !fast) {
        c.globalAlpha = (0.15 + 0.28 * k) * size * opacity;
        glow(c, x[i], y[i], (5 + 9 * k) * size, color);
      }
      c.globalAlpha = (0.4 + 0.6 * k) * Math.min(1, size) * opacity;
      c.fillStyle = color;
      c.beginPath();
      c.arc(x[i], y[i], r, 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  draw(time) {
    if (!this.still) return;
    const { ctx: c, d, arcs } = this;
    c.globalCompositeOperation = 'source-over';
    c.drawImage(this.still, 0, 0);
    if (this.reduced || this.drag || !arcs.length) return;
    c.save();
    c.scale(d, d);
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = this.color;
    for (let j = 0; j < arcs.length; j++) {
      const [[a, b, p, q, u, v], hop] = arcs[j];
      const t = (time * 0.00048 + hop * 0.82 + j * 0.113) % 1,
        s = 1 - t;
      const px = a * s * s + 2 * s * t * p + t * t * u,
        py = b * s * s + 2 * s * t * q + t * t * v;
      c.globalAlpha = Math.sin(t * Math.PI) * 0.85;
      c.beginPath();
      c.arc(px, py, 1.45, 0, TAU);
      c.fill();
      c.globalAlpha *= 0.19;
      c.beginPath();
      c.arc(px, py, 3.8, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  inspect(px, py) {
    let best = 64,
      id = -1;
    for (let i = 0; i < this.g.n; i++) {
      const dist = (this.x[i] - px) ** 2 + (this.y[i] - py) ** 2;
      if (dist < best) {
        best = dist;
        id = i;
      }
    }
    if (id < 0) {
      this.pick.hidden = true;
      return;
    }
    const { ids, meta, start } = this.g;
    const root = ids[id].toString();
    this.pick.innerHTML =
      '<b>' +
      TYPES[meta[id] & 31] +
      '</b> · ' +
      (start[id + 1] - start[id]) +
      ' outputs<a rel="noopener noreferrer" target="_blank" href="https://codex.flywire.ai/app/cell_details?cell_names_or_id=' +
      root +
      '&data_version=783">' +
      root +
      ' ↗</a>';
    this.pick.hidden = false;
    this.pick.style.left = clamp(px + 12, 6, this.w - this.pick.offsetWidth - 6) + 'px';
    this.pick.style.top = clamp(py + 12, 6, this.h - this.pick.offsetHeight - 6) + 'px';
  }

  cameraChange(zoom = 1, dx = 0, dy = 0) {
    this.pick.hidden = true;
    this.camera.yaw += this.vertical ? -dy : dx;
    this.camera.pitch = clamp(this.camera.pitch + (this.vertical ? dx : dy), -1.57, 1.57);
    this.camera.zoom = clamp(this.camera.zoom * zoom, 0.5, 4);
    if (this.camera.zoom <= 1) {
      this.camera.panX = 0;
      this.camera.panY = 0;
    }
    this.project();
  }

  setupEvents() {
    const el = this.el;
    const points = new Map();
    const preview = () => {
      if (!this.queued)
        this.queued = requestAnimationFrame(() => {
          this.queued = 0;
          this.project(true);
        });
    };
    const finish = () => {
      cancelAnimationFrame(this.queued);
      this.queued = 0;
      this.project();
    };
    const pinch = () => {
      const [a, b] = points.values();
      return {
        x: (a.clientX + b.clientX) / 2,
        y: (a.clientY + b.clientY) / 2,
        span: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
      };
    };
    // Preserve the point under the cursor or the midpoint of the fingers.
    const zoomAt = (from, to, factor) => {
      const next = clamp(from.zoom * factor, 0.5, 4);
      const ratio = next / from.zoom;
      const limit = next <= 1 ? 0 : next * 0.42;
      const centerY = this.vertical ? 0.48 : 0.508;
      this.camera.zoom = next;
      this.camera.panX = clamp(
        to.x / this.w - 0.5 - (from.x / this.w - 0.5 - from.panX) * ratio,
        -limit,
        limit
      );
      this.camera.panY = clamp(
        to.y / this.h - centerY - (from.y / this.h - centerY - from.panY) * ratio,
        -limit,
        limit
      );
      preview();
    };
    let settle;
    el.addEventListener(
      'wheel',
      (e) => {
        if (e.ctrlKey || e.metaKey || this.drag) return;
        e.preventDefault();
        this.pick.hidden = true;
        const point = { ...this.camera, x: e.offsetX, y: e.offsetY };
        const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.h : 1);
        zoomAt(point, point, Math.exp(-clamp(delta, -240, 240) * 0.0018));
        clearTimeout(settle);
        settle = setTimeout(finish, 140);
      },
      { passive: false }
    );
    el.onpointerdown = (e) => {
      if (e.button !== 0 || points.size >= 2) return;
      el.setPointerCapture(e.pointerId);
      points.set(e.pointerId, e);
      this.pick.hidden = true;
      if (points.size === 2) {
        this.drag = { ...pinch(), ...this.camera, moved: true };
        return;
      }
      this.drag = {
        x: e.clientX,
        y: e.clientY,
        ...this.camera,
        pointer: e.pointerId,
        pan: e.shiftKey || (e.pointerType === 'touch' && this.camera.zoom > 1),
      };
    };
    el.onpointermove = (e) => {
      const v = this.drag;
      if (!points.has(e.pointerId)) return;
      points.set(e.pointerId, e);
      if (points.size === 2) {
        const pos = pinch();
        zoomAt(v, pos, pos.span / v.span);
        return;
      }
      if (!v || v.pointer !== e.pointerId) return;
      if (Math.hypot(e.clientX - v.x, e.clientY - v.y) < 4 && !v.moved) return;
      v.moved = true;
      if (v.pan) {
        const limit = v.zoom * 0.42;
        this.camera.panX = clamp(v.panX + (e.clientX - v.x) / this.w, -limit, limit);
        this.camera.panY = clamp(v.panY + (e.clientY - v.y) / this.h, -limit, limit);
      } else {
        const dx = (e.clientX - v.x) * 0.008,
          dy = (v.y - e.clientY) * 0.008;
        this.camera.yaw = v.yaw + (this.vertical ? -dy : dx);
        this.camera.pitch = clamp(v.pitch + (this.vertical ? dx : dy), -1.57, 1.57);
      }
      preview();
    };
    el.onlostpointercapture =
      el.onpointercancel =
      el.onpointerup =
        (e) => {
          const v = this.drag;
          if (!points.delete(e.pointerId)) return;
          if (points.size) {
            const [p] = points.values();
            this.drag = {
              ...this.camera,
              x: p.clientX,
              y: p.clientY,
              pointer: p.pointerId,
              moved: true,
              pan: true,
            };
            return;
          }
          this.drag = null;
          if (v.moved) finish();
          else if (e.type === 'pointerup') this.inspect(e.offsetX, e.offsetY);
        };
    el.onkeydown = (e) => {
      const change = {
        ArrowLeft: [1, -0.12],
        ArrowRight: [1, 0.12],
        ArrowUp: [1, 0, 0.12],
        ArrowDown: [1, 0, -0.12],
        '+': [1.2],
        '=': [1.2],
        '-': [1 / 1.2],
      }[e.key];
      if (change) {
        e.preventDefault();
        this.cameraChange(...change);
      }
    };
  }
}

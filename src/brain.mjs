import { TYPES } from './model.mjs';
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

export class Brain {
  constructor(canvas, graph, pick, region = null) {
    this.el = canvas;
    this.g = graph;
    this.pick = pick;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.x = new Float32Array(graph.n);
    this.y = this.x.slice();
    this.region = region;
    this.camera = { yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0 };
    this.links = [];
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

  project() {
    if (!this.w) return;
    const { w, h, d, g, x, y } = this,
      { yaw, pitch, zoom, panX, panY } = this.camera;
    const sy = Math.sin(yaw),
      cy = Math.cos(yaw),
      sx = Math.sin(pitch),
      cx = Math.cos(pitch);
    // On tall displays turn the projection a quarter turn to use the long axis.
    this.vertical = h > w * 1.4;
    const region = this.region;
    const top = h <= 490 ? 50 : Math.max(72, h * 0.03 + 48);
    const bottom = h <= 490 ? 145 : Math.max(226, Math.min(300, h * 0.1 + 155));
    const padding = top + bottom;
    const fit = region
      ? Math.min(
          (this.vertical ? h - padding : w - 50) / region.width,
          (this.vertical ? w - 42 : h - padding) / region.height
        )
      : this.vertical
        ? Math.min((h - 236) / 835, (w - 32) / 420)
        : Math.min((w - 30) / 883, (h - 95) / 420);
    const scale = Math.max(0.1, fit) * zoom;
    const measure = this.el.parentNode?.querySelector('.measure');
    if (measure) {
      const units = scale * 100 <= w * 0.24 ? 100 : scale * 50 <= w * 0.24 ? 50 : 20;
      measure.style.width = scale * units + 'px';
      measure.firstElementChild.textContent = units + ' μm';
    }
    const bg = region ? null : buffer(w, h, d);
    if (bg) {
      bg.fillStyle = '#10110f';
      bg.fillRect(0, 0, w, h);
      bg.fillStyle = '#cccfc638';
    }
    const r = clamp(Math.sqrt(scale), 0.75, 2);
    const center = region?.center ?? [497, 246, 154];
    this.centerY = region ? 0.5 + (top - bottom) / (2 * h) : this.vertical ? 0.48 : 0.508;
    for (let i = 0; i < g.n; i++) {
      const a = g.xyz[i * 3] * 0.02 - center[0],
        b = g.xyz[i * 3 + 1] * 0.02 - center[1],
        c = g.xyz[i * 3 + 2] * 0.02 - center[2];
      const z = cy * c - sy * a;
      const u = (cy * a + sy * c) * scale;
      const v = (cx * b - sx * z) * scale;
      x[i] = w * (0.5 + panX) + (this.vertical ? -v : u);
      y[i] = h * (this.centerY + panY) + (this.vertical ? u : v);
      if (bg && x[i] > 0 && x[i] < w && y[i] > 0 && y[i] < h)
        bg.fillRect(x[i] - r / 2, y[i] - r / 2, r, r);
    }
    this.base = bg?.canvas;
    this.paintSignal();
  }

  set(frame, color, links = []) {
    this.frame = frame;
    this.color = color;
    this.links = links;
    this.pick.hidden = true;
    this.selected = null;
    this.focusLinks = null;
    this.paintSignal();
  }

  paintSignal() {
    if (!this.w) return;
    const { ctx: c, w, h, d, x, y, frame, links, selected } = this;
    c.setTransform(d, 0, 0, d, 0, 0);
    c.globalAlpha = 1;
    if (this.base) c.drawImage(this.base, 0, 0, w, h);
    else {
      c.fillStyle = '#04060d';
      c.fillRect(0, 0, w, h);
    }
    if (!frame) return;
    const size = clamp((Math.sqrt(this.camera.zoom) * Math.min(w, h)) / 680, 0.78, 1.55);
    const sources = new Set();
    c.lineWidth = selected === null ? 0.8 : 1.4;
    for (const { source, target, signal } of this.focusLinks ?? links) {
      sources.add(source);
      c.strokeStyle = signal > 0 ? '#62c9ff' : '#ff966a';
      c.globalAlpha = selected !== null ? 0.9 : Math.min(1, 0.04 + Math.sqrt(Math.abs(signal)) * 2);
      c.beginPath();
      c.moveTo(x[source], y[source]);
      c.lineTo(x[target], y[target]);
      c.stroke();
    }
    c.globalAlpha = 1;
    c.lineWidth = 0.8;
    c.strokeStyle = '#9ab0c8';
    for (const i of sources) {
      c.beginPath();
      c.arc(x[i], y[i], 2 * size, 0, TAU);
      c.stroke();
    }
    c.fillStyle = this.color;
    for (const [p, i] of frame.ids.entries()) {
      const level = Math.log1p(frame.values[p] * 1000) / Math.log1p(1000);
      const radius = size * (0.8 + level * 2.5);
      c.globalAlpha = selected !== null && i !== selected ? 0.12 : Math.min(1, 0.4 + level);
      c.beginPath();
      c.arc(x[i], y[i], radius, 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  clearPick() {
    this.pick.hidden = true;
    if (this.selected !== null) {
      this.selected = null;
      this.focusLinks = null;
      this.paintSignal();
    }
  }

  inspect(px, py) {
    let best = 64,
      id = -1;
    if (!this.frame) return;
    for (const i of this.onInspect ? this.frame.ids : this.x.keys()) {
      const dist = (this.x[i] - px) ** 2 + (this.y[i] - py) ** 2;
      if (dist < best) {
        best = dist;
        id = i;
      }
    }
    if (id < 0) {
      this.clearPick();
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
    if (this.onInspect) {
      this.onInspect();
      this.selected = id;
      this.focusLinks = this.inputsFor?.(id) ?? this.links.filter((link) => link.target === id);
      this.paintSignal();
      const active = this.frame.values[this.frame.ids.indexOf(id)];
      const inputs = this.focusLinks;
      const net = inputs.reduce((sum, link) => sum + link.signal, 0);
      this.pick.innerHTML +=
        '<div>Activation ' +
        active.toPrecision(6) +
        '</div>' +
        (inputs.length
          ? '<div>' + inputs.length + ' inputs · net ' + net.toPrecision(6) + '</div>'
          : '');
    }
    this.pick.hidden = false;
    this.pick.style.left = clamp(px + 12, 6, this.w - this.pick.offsetWidth - 6) + 'px';
    this.pick.style.top = clamp(py + 12, 6, this.h - this.pick.offsetHeight - 6) + 'px';
  }

  cameraChange(zoom = 1, dx = 0, dy = 0) {
    this.clearPick();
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
          this.project();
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
      const centerY = this.centerY;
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
        this.clearPick();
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
      this.clearPick();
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
      if (this.region && ['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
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

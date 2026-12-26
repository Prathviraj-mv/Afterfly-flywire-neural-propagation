/*
 * Dream is a streamline drawing of one simulated frame. There is deliberately
 * no classifier, random generator, image asset or frame number in this module.
 * Coordinates are centered and scaled into a grid before tracing.
 */
const { sin, cos, sqrt, abs } = Math;
const N = 25,
  stride = N * N,
  mid = (N - 1) / 2;

function sources(xyz, ids, values) {
  let mass = 0,
    x = 0,
    y = 0,
    z = 0;
  for (let j = 0; j < ids.length; j++) {
    const k = 3 * ids[j],
      v = values[j];
    mass += v;
    x += xyz[k] * v;
    y += xyz[k + 1] * v;
    z += xyz[k + 2] * v;
  }
  if (!mass) return null;
  x /= mass;
  y /= mass;
  z /= mass;
  const points = new Float32Array(3 * ids.length);
  let variance = 0;
  for (let j = 0; j < ids.length; j++) {
    for (let k = 0; k < 3; k++) {
      const delta = xyz[3 * ids[j] + k] - [x, y, z][k];
      points[3 * j + k] = delta;
      variance += delta * delta * values[j];
    }
  }
  const unit = Math.max(1, sqrt(variance / mass) / 5);
  for (let i = 0; i < points.length; i++) points[i] = mid + points[i] / unit;
  return { points, center: [x, y, z], unit };
}

// Each recorded connection contributes a local current along the edge and
// circulation around it. The circulation is a drawing rule, not an electrical
// model. The field is a sum, so changing one connection can redirect many lines.
function currents(xyz, paths, { center, unit }) {
  const field = new Float32Array(3 * N * stride);
  for (const [src, dst, power] of paths) {
    const u = 3 * src,
      v = 3 * dst;
    const dx = (xyz[v] - xyz[u]) / unit,
      dy = (xyz[v + 1] - xyz[u + 1]) / unit,
      dz = (xyz[v + 2] - xyz[u + 2]) / unit;
    const length = sqrt(dx * dx + dy * dy + dz * dz);
    if (!length || power <= 0) continue;
    const x = mid + ((xyz[u] + xyz[v]) * 0.5 - center[0]) / unit,
      y = mid + ((xyz[u + 1] + xyz[v + 1]) * 0.5 - center[1]) / unit,
      z = mid + ((xyz[u + 2] + xyz[v + 2]) * 0.5 - center[2]) / unit;
    const strength = power / length;
    let i = 0;
    for (let k = 0; k < N; k++) {
      const c = k - z;
      for (let j = 0; j < N; j++) {
        const b = j - y;
        const r0 = 1.5 + c * c + b * b;
        for (let l = 0; l < N; l++) {
          const a = l - x,
            r = r0 + a * a;
          const f = strength / (r * r);
          field[i++] += f * (0.44 * dx + dy * c - dz * b);
          field[i++] += f * (0.44 * dy + dz * a - dx * c);
          field[i++] += f * (0.44 * dz + dx * b - dy * a);
        }
      }
    }
  }
  return field;
}

// Trilinear sampling keeps paths continuous across voxel boundaries.
function sample(field, x, y, z, out) {
  const i = x | 0,
    j = y | 0,
    k = z | 0;
  const a = x - i,
    b = y - j,
    c = z - k;
  const p = 3 * (i + j * N + k * stride);
  for (let axis = 0; axis < 3; axis++) {
    const q = p + axis,
      r = q + N * 3,
      s = q + stride * 3,
      t = s + N * 3;
    out[axis] =
      (1 - c) *
        ((1 - b) * ((1 - a) * field[q] + a * field[q + 3]) +
          b * ((1 - a) * field[r] + a * field[r + 3])) +
      c *
        ((1 - b) * ((1 - a) * field[s] + a * field[s + 3]) +
          b * ((1 - a) * field[t] + a * field[t + 3]));
  }
}

export function activityTraces(xyz, { ids, values, paths }) {
  const origin = sources(xyz, ids, values);
  if (!origin) return new Float32Array();
  const field = currents(xyz, paths, origin);
  const out = new Float32Array(ids.length * 65 * 7);
  let cursor = 0;
  const vel = [0, 0, 0];
  for (let i = 0; i < ids.length; i++) {
    if (!(values[i] > 0)) continue;
    const amp = values[i] ** 0.38;
    for (const sign of [1, -1]) {
      let x = origin.points[i * 3],
        y = origin.points[i * 3 + 1],
        z = origin.points[i * 3 + 2];
      for (let n = 0; n <= 32; n++) {
        if (x < 0 || x >= N - 1 || y < 0 || y >= N - 1 || z < 0 || z >= N - 1) {
          if (n) break;
          vel.fill(0);
        } else sample(field, x, y, z, vel);
        const vx = vel[0],
          vy = vel[1],
          vz = vel[2];
        const speed = sqrt(vx * vx + vy * vy + vz * vz);
        if (n && speed < 0.00001) break;
        const inv = 1 / (speed + 1e-9);
        if (n || sign === 1) {
          const gain = n === 0 ? amp : (1 - n / 33) * amp;
          out[cursor++] = (x - mid) / 7;
          out[cursor++] = (y - mid) / 7;
          out[cursor++] = (z - mid) / 7;
          out[cursor++] = gain * (n ? 0.07 + abs(vx) * inv + 0.32 * abs(vz) * inv : 0.65);
          out[cursor++] = gain * (n ? 0.15 + abs(vy) * inv : 0.83);
          out[cursor++] = gain * (n ? 0.16 + abs(vz) * inv + 0.51 * abs(vy) * inv : 1);
          out[cursor++] = (sign * n) / 32;
        }
        if (!speed) break;
        const dt = sign * 0.22 * inv;
        x += vx * dt;
        y += vy * dt;
        z += vz * dt;
      }
    }
  }
  return out.subarray(0, cursor);
}

// Upload a frame only when the underlying activity changes. Each vertex is
// xyz, rgb and signed distance. A zero distance marks the cell itself.
function acceleratedLayer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, depth: false, antialias: false });
  if (!gl) return null;
  const program = gl.createProgram();
  function shader(type, source) {
    const part = gl.createShader(type);
    gl.shaderSource(part, source);
    gl.compileShader(part);
    gl.attachShader(program, part);
    gl.deleteShader(part);
  }
  shader(
    gl.VERTEX_SHADER,
    `#version 300 es
  layout(location=0) in vec3 position;
  layout(location=1) in vec3 rgb;
  layout(location=2) in float along;
  uniform vec4 rotation;
  uniform vec2 scale;
  uniform float clock, exposure, radius;
  out vec3 color;
  void main(){
    float depth = rotation.x*position.z - rotation.y*position.x;
    vec2 xy=vec2(rotation.x*position.x+rotation.y*position.z,
                 rotation.z*position.y-rotation.w*depth);
    float d=1./max(0.45,1.14-(rotation.z*depth+rotation.w*position.y)*0.12);
    gl_Position=vec4(xy*scale*d + vec2(0.,0.1),0.,1.);
    gl_PointSize=radius;
    float t=along*0.5-clock*0.32;
    float pulse=0.7+1.8*max(0.,1.-abs(t-round(t))*12.);
    color=exposure*d*d*rgb*(radius>3. ? 1.8 : pulse);
  }`
  );
  shader(
    gl.FRAGMENT_SHADER,
    `#version 300 es
  precision highp float;
  in vec3 color;
  uniform float radius;
  out vec4 fragment;
  void main(){
    vec2 v=abs(gl_PointCoord-0.5)*2.;
    float coverage=radius<=1. ? 1. : (1.-v.x)*(1.-v.y);
    fragment=vec4(color*coverage,1.);
  }`
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  const loc = (name) => gl.getUniformLocation(program, name);
  const rotation = loc('rotation'),
    scale = loc('scale'),
    clock = loc('clock'),
    exposure = loc('exposure'),
    radius = loc('radius');
  const slots = [0, 1].map(() => ({
    vertices: gl.createBuffer(),
    edges: gl.createBuffer(),
    starts: gl.createBuffer(),
  }));
  function upload(data) {
    const slot = slots.find((s) => s.data === data);
    if (slot) return slot;
    const dst = slots.shift();
    slots.push(dst);
    dst.data = data;
    const edges = new Uint32Array((2 * data.length) / 7),
      starts = [];
    let cursor = 0,
      root = 0;
    for (let i = 0; i < data.length / 7; i++) {
      const t = data[7 * i + 6];
      if (t === 0) {
        root = i;
        starts.push(i);
      } else {
        edges[cursor++] = t === -1 / 32 ? root : i - 1;
        edges[cursor++] = i;
      }
    }
    dst.edgeCount = cursor;
    dst.cellCount = starts.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, dst.vertices);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dst.edges);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, edges.subarray(0, cursor), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dst.starts);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(starts), gl.STATIC_DRAW);
    return dst;
  }
  return {
    begin(cy, sy, cx, sx, size, seconds) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(rotation, cy, sy, cx, sx);
      gl.uniform2f(scale, (2 * size) / canvas.width, (-2 * size) / canvas.height);
      gl.uniform1f(clock, seconds);
    },
    draw(data, power, pointsOnly) {
      const dst = upload(data);
      gl.bindBuffer(gl.ARRAY_BUFFER, dst.vertices);
      for (let i = 0; i < 3; i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, i === 2 ? 1 : 3, gl.FLOAT, false, 28, i * 12);
      }
      if (pointsOnly) {
        gl.uniform1f(radius, 4);
        gl.uniform1f(exposure, power / 255);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dst.starts);
        gl.drawElements(gl.POINTS, dst.cellCount, gl.UNSIGNED_INT, 0);
      } else {
        gl.uniform1f(radius, 1);
        gl.uniform1f(exposure, (power * 0.31) / 255);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dst.edges);
        gl.drawElements(gl.LINES, dst.edgeCount, gl.UNSIGNED_INT, 0);
        gl.uniform1f(radius, 2);
        gl.uniform1f(exposure, power / 255);
        gl.drawArrays(gl.POINTS, 0, data.length / 7);
      }
    },
  };
}

export function dreamRenderer(canvas, graph) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let layer = document.createElement('canvas'),
    gpu = acceleratedLayer(layer),
    lc;
  function useCanvas() {
    gpu = null;
    layer = document.createElement('canvas');
    lc = layer.getContext('2d');
  }
  if (!gpu) useCanvas();
  else
    layer.addEventListener('webglcontextlost', () => {
      useCanvas();
      resize();
      canvas.dispatchEvent(new Event('rotate'));
    });
  const bloom = document.createElement('canvas'),
    bc = bloom.getContext('2d');
  let current, lines, prior, oldLines;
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
    scale = Math.min(w / 3.2, h / 2.22);
    if (!gpu) {
      image = lc.createImageData(w, h);
      pixels = image.data;
    }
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
  function draw({ frame, previous, blend, seconds, pointsOnly }) {
    if (frame !== current) {
      prior = current;
      oldLines = lines;
      current = frame;
      lines = activityTraces(graph.xyz, frame);
    }
    const angle = yaw + 0.46 * sin(seconds * 0.27);
    const tilt = pitch + 0.29 * cos(seconds * 0.34);
    const cy = cos(angle),
      sy = sin(angle),
      cx = cos(tilt),
      sx = sin(tilt);
    const size = scale;
    const intensity = Math.min(1.85, Math.max(0.22, scale / 285));
    function paint(data, alpha) {
      if (!data || alpha <= 0) return;
      const power = (pointsOnly ? 340 : 124) * intensity * alpha;
      if (gpu) return gpu.draw(data, power, pointsOnly);
      let lastX, lastY, rootX, rootY;
      for (let i = 0; i < data.length; i += 7) {
        const along = data[i + 6];
        if (pointsOnly && along !== 0) continue;
        const x = data[i],
          y = data[i + 1],
          z = data[i + 2];
        const depth = cy * z - sy * x;
        const v = cx * y - sx * depth;
        const d = 1 / Math.max(0.45, 1.14 - (cx * depth + sx * y) * 0.12);
        const px = w / 2 + (cy * x + sy * z) * size * d,
          py = h * 0.45 + v * size * d;
        const signal = along * 0.5 - seconds * 0.32;
        const k =
          power *
          d *
          d *
          (pointsOnly ? 1.8 : 0.7 + 1.8 * Math.max(0, 1 - abs(signal - Math.round(signal)) * 12));
        const r = data[i + 3],
          g = data[i + 4],
          blue = data[i + 5];
        if (pointsOnly) {
          light(px, py, r, g, blue, k * 2);
          for (let q = -2; q <= 2; q++) {
            light(px + q, py, r, g, blue, k * 0.3);
            light(px, py + q, r, g, blue, k * 0.3);
          }
        } else {
          light(px, py, r, g, blue, k);
          if (along === 0) {
            rootX = px;
            rootY = py;
          } else {
            if (along === -1 / 32) {
              lastX = rootX;
              lastY = rootY;
            }
            const dx = lastX - px,
              dy = lastY - py;
            const steps = Math.min(12, Math.max(abs(dx), abs(dy)) | 0);
            for (let j = 1; j < steps; j++) {
              const xx = (px + (dx * j) / steps) | 0,
                yy = (py + (dy * j) / steps) | 0;
              if (xx >= 0 && xx < w && yy >= 0 && yy < h)
                add((yy * w + xx) * 4, r, g, blue, k * 0.38);
            }
          }
          lastX = px;
          lastY = py;
        }
      }
    }
    if (gpu) gpu.begin(cy, sy, cx, sx, size, seconds);
    else new Uint32Array(pixels.buffer).fill(0xff000000);
    if (previous && previous === prior && previous !== frame) {
      paint(oldLines, 1 - blend);
      paint(lines, blend);
    } else paint(lines, 1);
    if (!gpu) lc.putImageData(image, 0, 0);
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

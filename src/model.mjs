// Afterfly | Pure simulation functions shared by the worker, CLI and tests.
export const VERSION = '1.0.0';
export const CUES = [
  { name: 'Vinegar', type: 'DM1', color: '#ff5529', symbol: '◆' },
  { name: 'Geosmin', type: 'DA2', color: '#66cdb1', symbol: '●' },
  { name: 'Pheromone', type: 'DA1', color: '#ecbc4d', symbol: '▲' },
];
export const TYPES = [
  'Other',
  'Olfactory',
  'Projection',
  'Kenyon cell',
  'Mushroom body output',
  'Dopaminergic',
  'Local interneuron',
  'Central complex',
  'Visual',
  'Optic lobe',
  'Mechanosensory',
  'Taste',
];
export const DEFAULTS = Object.freeze({ seed: 42, order: '012', gain: 70, control: 'off' });
export const STEPS = 48,
  THRESHOLD = 0.35,
  MASK = 0x3ffff;
export const DIGEST = 'eb04a94bfd3463b99b7b74dddb8e14b12664ef9f360b0c749857278830387e18';

export function config(raw = {}) {
  const c = { ...DEFAULTS, ...raw };
  if (
    !Number.isInteger(c.seed) ||
    c.seed < 0 ||
    c.seed > 4294967295 ||
    !Number.isInteger(c.gain) ||
    c.gain < 0 ||
    c.gain > 100 ||
    typeof c.order !== 'string' ||
    [...c.order].sort().join('') !== '012' ||
    !['off', 'reverse', 'scramble'].includes(c.control)
  )
    throw Error('Invalid experiment settings');
  return { seed: c.seed, order: c.order, gain: c.gain, control: c.control };
}

export function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function unpack(buffer) {
  const header = new Uint32Array(buffer, 0, 4);
  const [magic, n, m, synapses] = header;
  const offset = (16 + n * 15 + 3) & ~3;
  if (
    magic !== 0x31304641 ||
    n !== 139255 ||
    m !== 2700513 ||
    buffer.byteLength !== offset + (n + 1 + m) * 4
  )
    throw Error('Unrecognized or truncated FlyWire file');
  const ids = new BigUint64Array(buffer, 16, n);
  const xyz = new Uint16Array(buffer, 16 + n * 8, 3 * n);
  const meta = new Uint8Array(buffer, 16 + n * 14, n);
  const start = new Uint32Array(buffer, offset, n + 1);
  const edges = new Uint32Array(buffer, offset + 4 * (n + 1), m);
  const kc = [],
    inputs = [[], [], []];
  for (let i = 0; i < n; i++) {
    if ((meta[i] & 31) === 3) kc.push(i);
    const channel = (meta[i] >> 5) & 3;
    if (channel) inputs[channel - 1].push(i);
  }
  return { n, m, synapses, ids, xyz, meta, start, edges, kc, inputs };
}

export function outgoingScale({ start, edges, meta }, i) {
  let sum = 0;
  for (let j = start[i]; j < start[i + 1]; j++) sum += edges[j] >>> 18;
  return (meta[i] & 128 ? -1 : 1) / Math.max(1, sum);
}

// Row-normalized signed spreading activation. Each wave uses only the
// previous wave. Sparse frontiers keep all edges available without a GPU.
export function projector(graph) {
  const { n, start, edges } = graph;
  const weight = new Float32Array(edges.length);
  const drive = new Float64Array(n),
    seen = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const scale = outgoingScale(graph, i);
    for (let j = start[i]; j < start[i + 1]; j++) weight[j] = (edges[j] >>> 18) * scale;
  }
  return (cells, values, hops = 4, record = false) => {
    const activity = new Float32Array(n);
    const waves = [];
    let front = Array.from(cells),
      amp = values || front.map(() => 1);
    for (let h = 0; h <= hops; h++) {
      if (record) waves.push({ ids: Uint32Array.from(front), values: Float64Array.from(amp) });
      const touched = [];
      for (let p = 0; p < front.length; p++) {
        const i = front[p],
          a = amp[p];
        activity[i] += a;
        if (h === hops) continue;
        for (let j = start[i]; j < start[i + 1]; j++) {
          const k = edges[j] & MASK,
            signal = a * weight[j];
          if (!seen[k]) {
            seen[k] = 1;
            touched.push(k);
          }
          drive[k] += signal;
        }
      }
      front = [];
      amp = [];
      for (const k of touched) {
        const a = drive[k] * 1.52;
        if (a > 0.0008) {
          front.push(k);
          amp.push(Math.min(1, a));
        }
        drive[k] = 0;
        seen[k] = 0;
      }
    }
    return { activity, waves };
  };
}

// Reconstruct only the selected hop. Use the projector's Float32 edge weights
// and its original summation order, including negative contributions.
export function incomingLinks(graph, previous, current, continuous = false) {
  const links = [];
  if (!previous || !current.ids.length) return links;
  const active = new Set(current.ids);
  const { start, edges } = graph;
  for (const [p, source] of previous.ids.entries()) {
    const scale = outgoingScale(graph, source);
    for (let j = start[source]; j < start[source + 1]; j++) {
      const target = edges[j] & MASK;
      if (!active.has(target)) continue;
      const count = edges[j] >>> 18;
      // Lights out uses a Float64 row factor before multiplying by synapse count.
      const signal = continuous
        ? previous.values[p] * scale * count
        : previous.values[p] * Math.fround(count * scale);
      if (signal) links.push({ source, target, signal, count });
    }
  }
  return links;
}

export function restProjection(graph, propagate, state) {
  const ids = [],
    amps = [];
  for (let k = 0; k < state.length; k++)
    if (state[k] > 0.002) {
      ids.push(graph.kc[k]);
      amps.push(state[k] * 4);
    }
  return propagate(ids, amps, 3, true);
}

function unit(values) {
  let norm = 0;
  for (const v of values) norm += v * v;
  norm = Math.sqrt(norm);
  if (norm) for (let i = 0; i < values.length; i++) values[i] /= norm;
  return values;
}

function dot(x, y) {
  let value = 0;
  for (let i = 0; i < x.length; i++) value += x[i] * y[i];
  return value;
}

// A template is the normalized response of the strongest 160 Kenyon cells.
// No channel labels, coordinates or root IDs enter the decoder.
export function template(graph, activity) {
  const v = Float64Array.from(graph.kc, (i) => activity[i]);
  const cut = v.slice().sort()[Math.max(0, v.length - 160)];
  for (let i = 0; i < v.length; i++) v[i] = v[i] >= cut ? Math.sqrt(v[i]) : 0;
  if (!v.some((x) => x > 0)) throw Error('No Kenyon response');
  return unit(v);
}

export function encode(graph) {
  const propagate = projector(graph);
  const signals = graph.inputs.map((roots) => propagate(roots, null, 5, true));
  const templates = signals.map(({ activity }) => template(graph, activity));
  return { templates, signals, propagate };
}

// Synthetic, low-rank associative feedback. It is NOT part of FlyWire.
// Permuting all three vectors together preserves their mutual geometry.
function feedbackBank(templates, mode, seed) {
  if (mode !== 'scramble') return templates;
  const rng = random(seed ^ 0xa4b3),
    perm = templates[0].map((_, i) => i);
  for (let i = perm.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  return templates.map((v) => perm.map((k) => v[k]));
}

export function detect(labels, order) {
  const events = [];
  for (let i = 2; i < labels.length; i++) {
    if (labels[i - 2] === +order[0] && labels[i - 1] === +order[1] && labels[i] === +order[2])
      events.push(i - 2);
  }
  return events;
}

export function rest(templates, settings, mode = 'learned', onStep) {
  const { seed, order, gain } = settings;
  const bank = feedbackBank(templates, mode, seed);
  const seq = Array.from(order, Number);
  if (mode === 'reverse') seq.reverse();
  const strength = mode === 'off' ? 0 : gain / 100;
  const size = bank[0].length,
    rng = random(seed),
    scores = [],
    labels = [];
  let prev = [0, 0, 0];
  const state = new Float64Array(size);
  for (let t = 0; t < STEPS; t++) {
    state.fill(0);
    // Matched, sparse, independent background bursts. No sensory drive.
    for (let j = 0; j < 96; j++) state[Math.floor(rng() * size)] += rng();
    unit(state);
    const overlap = bank.map((v) => dot(v, state));
    const activation = overlap.map((x) => Math.max(0, x - 0.032) * strength * 30);
    for (let j = 1; j < seq.length; j++)
      activation[seq[j]] += strength * 2.8 * Math.max(0, prev[seq[j - 1]] - 0.12);
    for (let j = 0; j < 3; j++) {
      const v = bank[j],
        a = activation[j];
      for (let i = 0; i < size; i++) state[i] += a * v[i];
    }
    unit(state);
    prev = bank.map((v) => dot(v, state));
    const decoded = bank === templates ? prev : templates.map((v) => dot(v, state));
    const peak = Math.max(...decoded);
    labels.push(peak >= THRESHOLD ? decoded.indexOf(peak) : -1);
    scores.push(decoded);
    onStep?.(state, t);
  }
  return {
    labels,
    scores,
    events: detect(labels, order),
    reverse: detect(labels, [...order].reverse()),
  };
}

export function run(templates, settings, onLearned, onControl) {
  const options = config(settings);
  return {
    version: VERSION,
    dataset: DIGEST,
    options,
    threshold: THRESHOLD,
    learned: rest(templates, options, 'learned', onLearned),
    control: rest(templates, options, options.control, onControl),
  };
}

export function sweep(templates, settings, count = 32) {
  const c = config(settings),
    trials = [];
  for (let i = 0; i < count; i++) {
    const seed = (c.seed + i) >>> 0;
    const { learned, control } = run(templates, { ...c, seed });
    trials.push({
      seed,
      learned: learned.events.length,
      control: control.events.length,
      learnedReverse: learned.reverse.length,
      controlReverse: control.reverse.length,
    });
  }
  return trials;
}
